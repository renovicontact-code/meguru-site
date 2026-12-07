// 会員の記録を持つ Durable Object（SQLite）。Cloudflare の無料プランで使える。
// サイト全体で 1 つだけ（名前 "members"）を使い、すべての読み書きをここで順番に処理する。
//
// 持つもの：
//   members      会員（名前・管理者か・利用停止か）
//   credentials  会員ごとのパスキー（公開鍵だけ。顔や指紋のデータは端末の外に出ない）
//   invites      招待コード・端末追加コード（コードそのものは保存せず、ハッシュだけ）
//   sessions     ログイン中の端末（クッキーの値そのものは保存せず、ハッシュだけ）
//   challenges   登録・ログインのときの 1 回限りの確認値（5 分で無効）
//   failures     コードの入力ミスの記録（総当たり対策）

import { DurableObject } from 'cloudflare:workers'

const DAY = 24 * 60 * 60 * 1000
export const SESSION_TTL = 60 * DAY // 最後に使ってから 60 日でログアウト
const SESSION_EXTEND_AFTER = DAY // 有効期限の延長は 1 日 1 回まで
const FAILURE_WINDOW = 15 * 60 * 1000
const FAILURE_LIMIT = 10

const SCHEMA = `
CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  is_admin INTEGER NOT NULL DEFAULT 0,
  disabled INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  last_login_at INTEGER
);
CREATE TABLE IF NOT EXISTS credentials (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL,
  public_key TEXT NOT NULL,
  alg INTEGER NOT NULL,
  sign_count INTEGER NOT NULL DEFAULT 0,
  transports TEXT NOT NULL DEFAULT '[]',
  label TEXT NOT NULL DEFAULT '',
  backed_up INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  last_used_at INTEGER
);
CREATE INDEX IF NOT EXISTS credentials_member ON credentials(member_id);
CREATE TABLE IF NOT EXISTS invites (
  id TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL UNIQUE,
  hint TEXT NOT NULL,
  kind TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  member_id TEXT,
  created_by TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER,
  used_by TEXT,
  revoked_at INTEGER
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  member_id TEXT NOT NULL,
  credential_id TEXT,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_member ON sessions(member_id);
CREATE TABLE IF NOT EXISTS challenges (
  id TEXT PRIMARY KEY,
  challenge TEXT NOT NULL,
  kind TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}',
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS failures (
  key TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS failures_key ON failures(key, at);
`

// 利用者に見せてよい失敗。RPC で Worker に戻るときは独自のクラスが消えるので、文面の先頭に印を付ける
export const STORE_ERROR_MARK = 'STORE:'
export class StoreError extends Error {
  constructor(message) {
    super(STORE_ERROR_MARK + message)
  }
}

export class MemberStore extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    this.sql = ctx.storage.sql
    ctx.blockConcurrencyWhile(async () => {
      this.sql.exec(SCHEMA)
    })
  }

  one(query, ...params) {
    return this.sql.exec(query, ...params).toArray()[0] || null
  }

  all(query, ...params) {
    return this.sql.exec(query, ...params).toArray()
  }

  adminCount() {
    return Number(this.one('SELECT COUNT(*) AS n FROM members WHERE is_admin = 1 AND disabled = 0').n)
  }

  // ─── 総当たり対策 ───

  tooManyFailures(key) {
    const since = Date.now() - FAILURE_WINDOW
    this.sql.exec('DELETE FROM failures WHERE at < ?', since)
    return Number(this.one('SELECT COUNT(*) AS n FROM failures WHERE key = ? AND at >= ?', key, since).n) >= FAILURE_LIMIT
  }

  noteFailure(key) {
    this.sql.exec('INSERT INTO failures (key, at) VALUES (?, ?)', key, Date.now())
  }

  // ─── 1 回限りの確認値 ───

  putChallenge({ id, challenge, kind, data = {}, ttl }) {
    const now = Date.now()
    this.sql.exec('DELETE FROM challenges WHERE expires_at < ?', now)
    this.sql.exec('INSERT INTO challenges (id, challenge, kind, data, expires_at) VALUES (?, ?, ?, ?, ?)', id, challenge, kind, JSON.stringify(data), now + ttl)
  }

  takeChallenge(id, kind) {
    const row = this.one('SELECT * FROM challenges WHERE id = ?', id)
    if (!row) return null
    this.sql.exec('DELETE FROM challenges WHERE id = ?', id)
    if (row.kind !== kind || row.expires_at < Date.now()) return null
    return { challenge: row.challenge, data: JSON.parse(row.data) }
  }

  // ─── 招待コード・端末追加コード ───

  // 使えるコードなら、種類と名前を返す。setup（最初の管理者）は Worker 側で判定する
  findInvite(codeHash) {
    const row = this.one('SELECT * FROM invites WHERE code_hash = ?', codeHash)
    if (!row || row.used_at || row.revoked_at || row.expires_at < Date.now()) return null
    if (row.kind === 'device') {
      const member = this.one('SELECT id, name, disabled FROM members WHERE id = ?', row.member_id)
      if (!member || member.disabled) return null
      return { id: row.id, kind: 'device', name: member.name, memberId: member.id }
    }
    return { id: row.id, kind: 'new', name: row.name, memberId: null }
  }

  createInvite({ id, codeHash, hint, kind, name = '', memberId = null, createdBy = null, ttl }) {
    const now = Date.now()
    if (kind === 'device') {
      const member = this.one('SELECT id FROM members WHERE id = ? AND disabled = 0', memberId)
      if (!member) throw new StoreError('この会員には端末を追加できません')
      // 同じ会員の、まだ使っていない端末追加コードは無効にする（最新の 1 つだけ使える）
      this.sql.exec("UPDATE invites SET revoked_at = ? WHERE kind = 'device' AND member_id = ? AND used_at IS NULL AND revoked_at IS NULL", now, memberId)
    }
    this.sql.exec(
      'INSERT INTO invites (id, code_hash, hint, kind, name, member_id, created_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      id, codeHash, hint, kind, name, memberId, createdBy, now, now + ttl,
    )
    return { id, expiresAt: now + ttl }
  }

  revokeInvite(id) {
    const row = this.one('SELECT id, used_at FROM invites WHERE id = ?', id)
    if (!row) throw new StoreError('招待コードが見つかりません')
    if (row.used_at) throw new StoreError('使用済みのコードは取り消せません')
    this.sql.exec('UPDATE invites SET revoked_at = COALESCE(revoked_at, ?) WHERE id = ?', Date.now(), id)
  }

  listInvites() {
    return this.all(`
      SELECT i.id, i.hint, i.kind, i.name, i.created_at, i.expires_at, i.used_at, i.revoked_at,
             COALESCE(u.name, '') AS used_by_name, COALESCE(m.name, '') AS member_name
      FROM invites i
      LEFT JOIN members u ON u.id = i.used_by
      LEFT JOIN members m ON m.id = i.member_id
      ORDER BY i.created_at DESC
      LIMIT 200`).map((row) => ({
      id: row.id,
      hint: row.hint,
      kind: row.kind,
      name: row.kind === 'device' ? row.member_name : row.name,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      usedAt: row.used_at,
      usedByName: row.used_by_name,
      revokedAt: row.revoked_at,
    }))
  }

  // ─── 登録（会員の作成、または端末の追加）とログイン ───

  // setup: 最初の管理者の登録。invite: 招待コード・端末追加コード。どちらか一方
  register({ setup = false, inviteId = null, member, credential, session }) {
    const now = Date.now()
    return this.ctx.storage.transactionSync(() => {
      if (this.one('SELECT id FROM credentials WHERE id = ?', credential.credentialId)) {
        throw new StoreError('この端末のパスキーはすでに登録されています。ログインしてください')
      }
      let memberId
      let name
      let isAdmin = false
      if (setup) {
        if (this.adminCount() > 0) throw new StoreError('管理者はすでに登録されています')
        memberId = member.id
        name = member.name
        isAdmin = true
        this.sql.exec('INSERT INTO members (id, name, is_admin, created_at, last_login_at) VALUES (?, ?, 1, ?, ?)', memberId, name, now, now)
      } else {
        const invite = this.one('SELECT * FROM invites WHERE id = ?', inviteId)
        if (!invite || invite.used_at || invite.revoked_at || invite.expires_at < now) {
          throw new StoreError('コードの有効期限が切れたか、すでに使われています')
        }
        if (invite.kind === 'device') {
          const existing = this.one('SELECT * FROM members WHERE id = ?', invite.member_id)
          if (!existing || existing.disabled) throw new StoreError('このコードは使えません')
          memberId = existing.id
          name = existing.name
          isAdmin = Boolean(existing.is_admin)
          this.sql.exec('UPDATE members SET last_login_at = ? WHERE id = ?', now, memberId)
        } else {
          memberId = member.id
          name = invite.name
          this.sql.exec('INSERT INTO members (id, name, is_admin, created_at, last_login_at) VALUES (?, ?, 0, ?, ?)', memberId, name, now, now)
        }
        this.sql.exec('UPDATE invites SET used_at = ?, used_by = ? WHERE id = ?', now, memberId, inviteId)
      }
      this.sql.exec(
        'INSERT INTO credentials (id, member_id, public_key, alg, sign_count, transports, label, backed_up, created_at, last_used_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        credential.credentialId, memberId, credential.publicKey, credential.alg, credential.signCount,
        JSON.stringify(credential.transports || []), credential.label || '', credential.backedUp ? 1 : 0, now, now,
      )
      this.insertSession(session, memberId, credential.credentialId, now)
      return { id: memberId, name, isAdmin }
    })
  }

  // 同じ端末を二重に登録しないよう、登録画面に渡す
  credentialIds(memberId) {
    return this.all('SELECT id FROM credentials WHERE member_id = ?', memberId).map((row) => row.id)
  }

  // ログインの検証に使う、保存済みの公開鍵
  getCredential(credentialId) {
    const row = this.one(`
      SELECT c.id, c.member_id, c.public_key, c.alg, c.sign_count, m.disabled
      FROM credentials c JOIN members m ON m.id = c.member_id
      WHERE c.id = ?`, credentialId)
    if (!row) return null
    return { id: row.id, memberId: row.member_id, publicKey: row.public_key, alg: row.alg, signCount: row.sign_count, disabled: Boolean(row.disabled) }
  }

  login({ credentialId, signCount, backedUp, session }) {
    const now = Date.now()
    return this.ctx.storage.transactionSync(() => {
      const row = this.one('SELECT c.member_id, m.name, m.is_admin, m.disabled FROM credentials c JOIN members m ON m.id = c.member_id WHERE c.id = ?', credentialId)
      if (!row || row.disabled) throw new StoreError('この会員は現在ご利用いただけません。管理者に連絡してください')
      this.sql.exec('UPDATE credentials SET sign_count = ?, backed_up = ?, last_used_at = ? WHERE id = ?', signCount, backedUp ? 1 : 0, now, credentialId)
      this.sql.exec('UPDATE members SET last_login_at = ? WHERE id = ?', now, row.member_id)
      this.insertSession(session, row.member_id, credentialId, now)
      return { id: row.member_id, name: row.name, isAdmin: Boolean(row.is_admin) }
    })
  }

  insertSession(session, memberId, credentialId, now) {
    this.sql.exec('DELETE FROM sessions WHERE expires_at < ?', now)
    this.sql.exec(
      'INSERT INTO sessions (token_hash, member_id, credential_id, created_at, last_seen_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)',
      session.tokenHash, memberId, credentialId, now, now, now + SESSION_TTL,
    )
  }

  // ログイン中か。使われるたびに有効期限を延ばす（1 日 1 回まで）
  validateSession(tokenHash) {
    const now = Date.now()
    const row = this.one(`
      SELECT s.token_hash, s.member_id, s.credential_id, s.last_seen_at, s.expires_at, m.name, m.is_admin, m.disabled
      FROM sessions s JOIN members m ON m.id = s.member_id
      WHERE s.token_hash = ?`, tokenHash)
    if (!row) return null
    if (row.expires_at < now || row.disabled) {
      this.sql.exec('DELETE FROM sessions WHERE token_hash = ?', tokenHash)
      return null
    }
    if (now - row.last_seen_at > SESSION_EXTEND_AFTER) {
      this.sql.exec('UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE token_hash = ?', now, now + SESSION_TTL, tokenHash)
    }
    return { id: row.member_id, name: row.name, isAdmin: Boolean(row.is_admin), credentialId: row.credential_id }
  }

  deleteSession(tokenHash) {
    this.sql.exec('DELETE FROM sessions WHERE token_hash = ?', tokenHash)
  }

  // ─── 会員本人の画面 ───

  account(memberId) {
    const member = this.one('SELECT id, name, is_admin, created_at FROM members WHERE id = ? AND disabled = 0', memberId)
    if (!member) return null
    const credentials = this.all('SELECT id, label, backed_up, created_at, last_used_at FROM credentials WHERE member_id = ? ORDER BY created_at', memberId)
    return {
      id: member.id,
      name: member.name,
      isAdmin: Boolean(member.is_admin),
      createdAt: member.created_at,
      credentials: credentials.map((row) => ({ id: row.id, label: row.label, synced: Boolean(row.backed_up), createdAt: row.created_at, lastUsedAt: row.last_used_at })),
    }
  }

  deleteCredential(memberId, credentialId) {
    return this.ctx.storage.transactionSync(() => {
      const count = Number(this.one('SELECT COUNT(*) AS n FROM credentials WHERE member_id = ?', memberId).n)
      const row = this.one('SELECT id FROM credentials WHERE id = ? AND member_id = ?', credentialId, memberId)
      if (!row) throw new StoreError('端末が見つかりません')
      if (count <= 1) throw new StoreError('最後の 1 台は削除できません。先に別の端末を追加してください')
      this.sql.exec('DELETE FROM credentials WHERE id = ?', credentialId)
      // その端末でのログインも終わらせる
      const removed = this.all('SELECT token_hash FROM sessions WHERE credential_id = ?', credentialId).map((item) => item.token_hash)
      this.sql.exec('DELETE FROM sessions WHERE credential_id = ?', credentialId)
      return removed
    })
  }

  // ─── 管理者の画面 ───

  listMembers() {
    return this.all(`
      SELECT m.id, m.name, m.is_admin, m.disabled, m.created_at, m.last_login_at,
             (SELECT COUNT(*) FROM credentials c WHERE c.member_id = m.id) AS devices
      FROM members m
      ORDER BY m.created_at`).map((row) => ({
      id: row.id,
      name: row.name,
      isAdmin: Boolean(row.is_admin),
      disabled: Boolean(row.disabled),
      createdAt: row.created_at,
      lastLoginAt: row.last_login_at,
      devices: Number(row.devices),
    }))
  }

  updateMember(actorId, memberId, { disabled, isAdmin }) {
    return this.ctx.storage.transactionSync(() => {
      const member = this.one('SELECT * FROM members WHERE id = ?', memberId)
      if (!member) throw new StoreError('会員が見つかりません')
      if (memberId === actorId && (disabled === true || isAdmin === false)) {
        throw new StoreError('自分自身の利用停止・管理者の解除はできません')
      }
      let removed = []
      if (typeof disabled === 'boolean') {
        this.sql.exec('UPDATE members SET disabled = ? WHERE id = ?', disabled ? 1 : 0, memberId)
        if (disabled) {
          removed = this.all('SELECT token_hash FROM sessions WHERE member_id = ?', memberId).map((item) => item.token_hash)
          this.sql.exec('DELETE FROM sessions WHERE member_id = ?', memberId)
          this.sql.exec("UPDATE invites SET revoked_at = ? WHERE kind = 'device' AND member_id = ? AND used_at IS NULL AND revoked_at IS NULL", Date.now(), memberId)
        }
      }
      if (typeof isAdmin === 'boolean') {
        this.sql.exec('UPDATE members SET is_admin = ? WHERE id = ?', isAdmin ? 1 : 0, memberId)
      }
      if (this.adminCount() === 0) throw new StoreError('管理者が 1 人もいなくなるため、変更できません')
      return removed
    })
  }
}
