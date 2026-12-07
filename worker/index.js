// めぐるマネーサロンの Worker。
//
// 1. 会員だけが入れるようにする
//    ページ（HTML）・スクリプト（JS）・動画と音声は、ログインしている会員にだけ返す。
//    ログインしていない人がページを開くと、ログイン画面（/login/）へ案内する。
//    ログインは「パスキー」（Face ID・指紋・画面ロック）。会員の記録は member-store.js（Durable Object）にある。
//    画像と CSS は wrangler.jsonc の assets.run_worker_first で Worker を通さず直接配信する（無料・無制限）。
//
// 2. 動画・音声ファイルの「部分読み込み（Range リクエスト）」に 206 で応える
//    Cloudflare の静的アセット配信は Range に対応しておらず、常に 200 でファイル全体を返す。
//    iPhone などの Safari は、部分読み込みできない動画・音声を再生できないことがある
//    （Cloudflare 公式ドキュメント「Static Assets: Billing and limitations」の Range requests を参照）。

import { MemberStore, STORE_ERROR_MARK } from './member-store.js'
import { WebAuthnError, b64urlEncode, randomBytes, sha256, verifyAuthentication, verifyRegistration } from './webauthn.js'

export { MemberStore }

const SESSION_COOKIE = '__Host-meguru_session'
const COOKIE_MAX_AGE = 400 * 24 * 60 * 60 // クッキー自体は長く持たせ、有効期限はサーバー側（最後に使ってから 60 日）で決める
const CHALLENGE_TTL = 5 * 60 * 1000
const DAY = 24 * 60 * 60 * 1000
const INVITE_DAYS = [7, 14, 30]
const DEVICE_CODE_TTL_SELF = 30 * 60 * 1000 // 本人が別の端末を追加するとき
const DEVICE_CODE_TTL_ADMIN = 3 * DAY // 端末をなくした会員に、管理者が出すとき
const SESSION_CACHE_TTL = 5 * 60 * 1000 // 同じ Worker の中では、ログインの確認結果を 5 分覚えておく
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // 0/O・1/I を除いた 32 文字
const RANGE_PATTERN = /^bytes=(\d*)-(\d*)$/
const MEDIA_PATTERN = /\.(mp4|webm|mp3)$/i
const RP_NAME = 'めぐるマネーサロン'

const sessionCache = new Map()

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    try {
      if (url.pathname.startsWith('/api/')) return await handleApi(request, env, url)
      if (isPublicPath(url.pathname)) {
        // ログイン済みの人がログイン画面を開いたら、元のページへ戻す（端末追加のコード付きのときは、そのまま表示）
        if (isLoginPage(url.pathname) && !url.searchParams.has('code') && await currentMember(request, env)) {
          return redirect(safeNext(url.searchParams.get('next')))
        }
        return serveAsset(request, env, url, { gated: false })
      }
      if (!await currentMember(request, env)) return unauthorized(request, url)
      return serveAsset(request, env, url, { gated: true })
    } catch (error) {
      console.error(error)
      return new Response('サーバーで問題が起きました。時間をおいてもう一度お試しください。', { status: 500, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } })
    }
  },
}

// ─── 会員かどうか ───

const isPublicPath = (path) => path === '/login' || path.startsWith('/login/')
const isLoginPage = (path) => path === '/login' || path === '/login/' || path === '/login/index.html'

function memberStore(env) {
  return env.MEMBERS.get(env.MEMBERS.idFromName('members'))
}

function readCookie(request, name) {
  const header = request.headers.get('Cookie') || ''
  for (const part of header.split(';')) {
    const index = part.indexOf('=')
    if (index > 0 && part.slice(0, index).trim() === name) return part.slice(index + 1).trim()
  }
  return ''
}

async function hashToken(token) {
  return b64urlEncode(await sha256(`session:${token}`))
}

// ログイン中の会員。fresh は、会員情報や管理の画面のように、最新の状態が必要なとき
async function currentMember(request, env, { fresh = false } = {}) {
  const token = readCookie(request, SESSION_COOKIE)
  if (!token || !/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null
  const tokenHash = await hashToken(token)
  const now = Date.now()
  const cached = sessionCache.get(tokenHash)
  if (!fresh && cached && cached.until > now) return cached.member
  const found = await memberStore(env).validateSession(tokenHash)
  if (!found) {
    sessionCache.delete(tokenHash)
    return null
  }
  const member = { ...found, tokenHash }
  sessionCache.set(tokenHash, { member, until: now + SESSION_CACHE_TTL })
  if (sessionCache.size > 2000) {
    for (const [key, value] of sessionCache) if (value.until <= now || sessionCache.size > 1500) sessionCache.delete(key)
  }
  return member
}

function forgetSessions(tokenHashes) {
  for (const hash of tokenHashes || []) sessionCache.delete(hash)
}

function sessionCookie(token) {
  return `${SESSION_COOKIE}=${token}; Path=/; Max-Age=${COOKIE_MAX_AGE}; HttpOnly; Secure; SameSite=Lax`
}

function clearedCookie() {
  return `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`
}

function safeNext(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\') || isPublicPath(value.split(/[?#]/)[0])) return '/'
  return value.slice(0, 1000)
}

function redirect(location) {
  return new Response(null, { status: 302, headers: { Location: location, 'Cache-Control': 'no-store' } })
}

// ログインしていない人：ページならログイン画面へ。スクリプトや動画なら 401
function unauthorized(request, url) {
  const dest = request.headers.get('Sec-Fetch-Dest')
  const accept = request.headers.get('Accept') || ''
  const isPage = request.method === 'GET' && (
    dest === 'document' || dest === 'iframe' || dest === 'frame'
    || (!dest && (accept.includes('text/html') || url.pathname.endsWith('/') || url.pathname.endsWith('.html')))
  )
  if (isPage) return redirect(`/login/?next=${encodeURIComponent(url.pathname + url.search)}`)
  const response = new Response('ログインが必要です。', { status: 401, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } })
  addCommonHeaders(response.headers, request)
  return response
}

// ─── ファイルの配信 ───

async function serveAsset(request, env, url, { gated }) {
  const response = MEDIA_PATTERN.test(url.pathname) ? await mediaResponse(request, env) : await env.ASSETS.fetch(request)
  const copy = new Response(response.body, response)
  addCommonHeaders(copy.headers, request)
  // 会員向けのファイルは、共有のキャッシュに残さない（ブラウザでは毎回、更新を確認する）
  if (gated && copy.status < 400) copy.headers.set('Cache-Control', 'private, no-cache')
  if (!gated && isLoginPage(url.pathname)) {
    copy.headers.set('X-Frame-Options', 'DENY')
    copy.headers.set('Cache-Control', 'no-store')
  }
  return copy
}

async function mediaResponse(request, env) {
  const range = request.headers.get('Range')
  if (request.method !== 'GET' || !range) {
    const response = await env.ASSETS.fetch(request)
    const copy = new Response(response.body, response)
    if (response.status === 200) copy.headers.set('Accept-Ranges', 'bytes')
    return copy
  }

  // 静的アセットには Range を外したリクエストでファイル全体を取りに行く
  const headers = new Headers(request.headers)
  headers.delete('Range')
  const asset = await env.ASSETS.fetch(new Request(request.url, { method: 'GET', headers }))
  const match = RANGE_PATTERN.exec(range.trim())
  if (!match || asset.status !== 200 || asset.headers.has('Content-Encoding')) {
    // 複数範囲の指定など対応しない形式は、全体を 200 で返す（HTTP の仕様上も許される）
    const copy = new Response(asset.body, asset)
    if (asset.status === 200) copy.headers.set('Accept-Ranges', 'bytes')
    return copy
  }

  // Worker からは静的アセットのサイズ（Content-Length）が見えないので、いったん読み込んで切り出す。
  // 対象の動画・音声は最大でも 10 MB 程度なので、メモリ（128 MB）に十分収まる。
  const data = await asset.arrayBuffer()
  const size = data.byteLength
  let start
  let end
  if (match[1] === '') {
    // bytes=-500 … 末尾の 500 バイト
    const suffix = Number(match[2])
    start = suffix ? Math.max(0, size - suffix) : size
    end = size - 1
  } else {
    start = Number(match[1])
    end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1)
  }
  if (start >= size || end < start) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } })
  }

  const out = new Headers(asset.headers)
  out.set('Content-Range', `bytes ${start}-${end}/${size}`)
  out.set('Accept-Ranges', 'bytes')
  out.delete('Content-Length')
  return new Response(data.slice(start, end + 1), { status: 206, headers: out })
}

// public/_headers は Worker が返すレスポンスには適用されないので、同じものをここで付ける
function addCommonHeaders(headers, request) {
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  if (new URL(request.url).hostname.endsWith('.workers.dev')) headers.set('X-Robots-Tag', 'noindex')
}

// ─── API ───

class ApiError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extraHeaders },
  })
}

async function readBody(request) {
  const type = request.headers.get('Content-Type') || ''
  if (!type.startsWith('application/json')) throw new ApiError('送信の形式が正しくありません')
  const text = await request.text()
  if (text.length > 64 * 1024) throw new ApiError('送信の内容が大きすぎます')
  try {
    const body = JSON.parse(text || '{}')
    return body && typeof body === 'object' ? body : {}
  } catch {
    throw new ApiError('送信の形式が正しくありません')
  }
}

const clientIp = (request) => request.headers.get('CF-Connecting-IP') || 'local'

function normalizeCode(value) {
  return String(value || '').normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g, '')
}

function newCode() {
  const bytes = randomBytes(12)
  let code = ''
  for (const byte of bytes) code += CODE_ALPHABET[byte & 31]
  return code
}

const formatCode = (code) => code.match(/.{1,4}/g).join('-')

async function hashCode(normalized) {
  return b64urlEncode(await sha256(`invite:${normalized}`))
}

async function sameText(a, b) {
  const [x, y] = await Promise.all([sha256(`compare:${a}`), sha256(`compare:${b}`)])
  let diff = 0
  for (let index = 0; index < x.length; index += 1) diff |= x[index] ^ y[index]
  return diff === 0
}

function cleanName(value) {
  const name = String(value || '').normalize('NFKC').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim()
  if (!name) throw new ApiError('お名前を入力してください')
  if ([...name].length > 40) throw new ApiError('お名前は40文字以内で入力してください')
  return name
}

function deviceLabel(userAgent) {
  const ua = userAgent || ''
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
    : /Macintosh|Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : '端末'
  const browser = /Edg(e|A|iOS)?\//.test(ua) ? 'Edge' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /FxiOS|Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : ''
  return browser ? `${os}・${browser}` : os
}

// 招待コード・端末追加コード・最初の管理者用のコード（ADMIN_SETUP_CODE）のどれかを調べる
async function resolveCode(env, store, raw) {
  const normalized = normalizeCode(raw)
  if (normalized.length === 12) {
    const invite = await store.findInvite(await hashCode(normalized))
    if (invite) return invite
  }
  const setup = typeof env.ADMIN_SETUP_CODE === 'string' ? env.ADMIN_SETUP_CODE.trim() : ''
  const typed = String(raw || '').trim()
  if (setup.length >= 8 && typed && await store.adminCount() === 0 && await sameText(typed, setup)) {
    return { id: null, kind: 'setup', name: '', memberId: null }
  }
  return null
}

async function checkCode(request, env, store, raw) {
  const key = `code:${clientIp(request)}`
  if (await store.tooManyFailures(key)) throw new ApiError('入力の回数が多すぎます。15分ほど待ってからお試しください', 429)
  const resolved = await resolveCode(env, store, raw)
  if (resolved) return resolved
  await store.noteFailure(key)
  const setup = typeof env.ADMIN_SETUP_CODE === 'string' ? env.ADMIN_SETUP_CODE.trim() : ''
  if (setup.length < 8 && await store.adminCount() === 0) {
    throw new ApiError('管理者の初期設定がまだ済んでいません。サイトの管理者に連絡してください', 503)
  }
  throw new ApiError('コードが正しくないか、有効期限が切れています')
}

async function issueCode(store, url, { kind, name = '', memberId = null, createdBy, ttl }) {
  const code = newCode()
  const { expiresAt } = await store.createInvite({
    id: b64urlEncode(randomBytes(12)),
    codeHash: await hashCode(code),
    hint: code.slice(-4),
    kind,
    name,
    memberId,
    createdBy,
    ttl,
  })
  const formatted = formatCode(code)
  return { code: formatted, url: `${url.origin}/login/?code=${formatted}`, expiresAt }
}

async function handleApi(request, env, url) {
  const store = memberStore(env)
  const path = url.pathname
  const method = request.method
  try {
    if (method !== 'GET' && method !== 'HEAD') {
      // ほかのサイトからの送信を受け付けない
      if (request.headers.get('Origin') !== url.origin) throw new ApiError('このサイトの画面から操作してください', 403)
    }

    // ── ログイン・登録 ──
    if (path === '/api/auth/session' && method === 'GET') {
      const member = await currentMember(request, env, { fresh: true })
      if (!member) return json({ error: 'ログインしていません' }, 401)
      return json({ member: { name: member.name, isAdmin: member.isAdmin } })
    }

    if (path === '/api/auth/login/options' && method === 'POST') {
      const id = b64urlEncode(randomBytes(16))
      const challenge = b64urlEncode(randomBytes(32))
      await store.putChallenge({ id, challenge, kind: 'login', ttl: CHALLENGE_TTL })
      return json({
        challengeId: id,
        publicKey: { challenge, rpId: url.hostname, timeout: CHALLENGE_TTL, userVerification: 'required', allowCredentials: [] },
      })
    }

    if (path === '/api/auth/login/verify' && method === 'POST') {
      const body = await readBody(request)
      const saved = typeof body.challengeId === 'string' ? await store.takeChallenge(body.challengeId, 'login') : null
      if (!saved) throw new ApiError('時間切れになりました。もう一度お試しください')
      const credential = body.credential
      const credentialId = typeof credential?.rawId === 'string' ? credential.rawId : ''
      const stored = credentialId ? await store.getCredential(credentialId) : null
      if (!stored) throw new ApiError('この端末のパスキーは登録されていません。はじめての方は、招待コードから登録してください')
      if (stored.disabled) throw new ApiError('この会員は現在ご利用いただけません。管理者に連絡してください', 403)
      const handle = credential.response?.userHandle
      if (typeof handle === 'string' && handle && handle !== stored.memberId) throw new ApiError('このパスキーは使えません')
      const verified = await verifyAuthentication(credential, { challenge: saved.challenge, origin: url.origin, rpId: url.hostname }, stored)
      const token = b64urlEncode(randomBytes(32))
      const member = await store.login({ credentialId, signCount: verified.signCount, backedUp: verified.backedUp, session: { tokenHash: await hashToken(token) } })
      return json({ ok: true, member: { name: member.name, isAdmin: member.isAdmin } }, 200, { 'Set-Cookie': sessionCookie(token) })
    }

    if (path === '/api/auth/code/check' && method === 'POST') {
      const body = await readBody(request)
      const resolved = await checkCode(request, env, store, body.code)
      return json({ kind: resolved.kind, name: resolved.name })
    }

    if (path === '/api/auth/register/options' && method === 'POST') {
      const body = await readBody(request)
      const resolved = await checkCode(request, env, store, body.code)
      const name = resolved.kind === 'setup' ? cleanName(body.name) : resolved.name
      const memberId = resolved.kind === 'device' ? resolved.memberId : b64urlEncode(randomBytes(16))
      const exclude = resolved.kind === 'device' ? await store.credentialIds(memberId) : []
      const id = b64urlEncode(randomBytes(16))
      const challenge = b64urlEncode(randomBytes(32))
      await store.putChallenge({ id, challenge, kind: 'register', ttl: CHALLENGE_TTL, data: { kind: resolved.kind, inviteId: resolved.id, memberId, name } })
      return json({
        challengeId: id,
        publicKey: {
          challenge,
          rp: { id: url.hostname, name: RP_NAME },
          user: { id: memberId, name, displayName: name },
          pubKeyCredParams: [-7, -8, -257].map((alg) => ({ type: 'public-key', alg })),
          timeout: CHALLENGE_TTL,
          attestation: 'none',
          authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'required' },
          excludeCredentials: exclude.map((credentialId) => ({ type: 'public-key', id: credentialId })),
        },
      })
    }

    if (path === '/api/auth/register/verify' && method === 'POST') {
      const body = await readBody(request)
      const saved = typeof body.challengeId === 'string' ? await store.takeChallenge(body.challengeId, 'register') : null
      if (!saved) throw new ApiError('時間切れになりました。もう一度お試しください')
      const verified = await verifyRegistration(body.credential, { challenge: saved.challenge, origin: url.origin, rpId: url.hostname })
      verified.label = deviceLabel(request.headers.get('User-Agent'))
      const token = b64urlEncode(randomBytes(32))
      const setup = saved.data.kind === 'setup'
      if (setup && !(typeof env.ADMIN_SETUP_CODE === 'string' && env.ADMIN_SETUP_CODE.trim().length >= 8)) {
        throw new ApiError('管理者の初期設定のコードが無効になっています')
      }
      const member = await store.register({
        setup,
        inviteId: setup ? null : saved.data.inviteId,
        member: { id: saved.data.memberId, name: saved.data.name },
        credential: verified,
        session: { tokenHash: await hashToken(token) },
      })
      return json({ ok: true, member: { name: member.name, isAdmin: member.isAdmin } }, 200, { 'Set-Cookie': sessionCookie(token) })
    }

    if (path === '/api/auth/logout' && method === 'POST') {
      const token = readCookie(request, SESSION_COOKIE)
      if (token && /^[A-Za-z0-9_-]{20,100}$/.test(token)) {
        const tokenHash = await hashToken(token)
        await store.deleteSession(tokenHash)
        sessionCache.delete(tokenHash)
      }
      return json({ ok: true }, 200, { 'Set-Cookie': clearedCookie() })
    }

    // ── ここから先は、ログインしている会員だけ ──
    const member = await currentMember(request, env, { fresh: true })
    if (!member) throw new ApiError('ログインが必要です', 401)

    if (path === '/api/account' && method === 'GET') {
      const account = await store.account(member.id)
      if (!account) throw new ApiError('ログインが必要です', 401)
      account.credentials = account.credentials.map((item) => ({ ...item, current: item.id === member.credentialId }))
      return json({ account })
    }

    if (path === '/api/account/device-code' && method === 'POST') {
      return json(await issueCode(store, url, { kind: 'device', memberId: member.id, createdBy: member.id, ttl: DEVICE_CODE_TTL_SELF }))
    }

    const credentialMatch = path.match(/^\/api\/account\/credentials\/([A-Za-z0-9_-]{1,1400})$/)
    if (credentialMatch && method === 'DELETE') {
      forgetSessions(await store.deleteCredential(member.id, credentialMatch[1]))
      return json({ ok: true })
    }

    // ── 管理者だけ ──
    if (path.startsWith('/api/admin/')) {
      if (!member.isAdmin) throw new ApiError('管理者だけが使える機能です', 403)

      if (path === '/api/admin/overview' && method === 'GET') {
        const [members, invites] = await Promise.all([store.listMembers(), store.listInvites()])
        return json({ members, invites, me: member.id })
      }

      if (path === '/api/admin/invites' && method === 'POST') {
        const body = await readBody(request)
        const name = cleanName(body.name)
        const days = INVITE_DAYS.includes(Number(body.days)) ? Number(body.days) : 14
        return json(await issueCode(store, url, { kind: 'new', name, createdBy: member.id, ttl: days * DAY }))
      }

      const inviteMatch = path.match(/^\/api\/admin\/invites\/([A-Za-z0-9_-]{1,40})$/)
      if (inviteMatch && method === 'DELETE') {
        await store.revokeInvite(inviteMatch[1])
        return json({ ok: true })
      }

      const memberMatch = path.match(/^\/api\/admin\/members\/([A-Za-z0-9_-]{1,40})(\/device-code)?$/)
      if (memberMatch && !memberMatch[2] && method === 'PATCH') {
        const body = await readBody(request)
        const changes = {}
        if (typeof body.disabled === 'boolean') changes.disabled = body.disabled
        if (typeof body.isAdmin === 'boolean') changes.isAdmin = body.isAdmin
        forgetSessions(await store.updateMember(member.id, memberMatch[1], changes))
        return json({ ok: true })
      }
      if (memberMatch && memberMatch[2] && method === 'POST') {
        return json(await issueCode(store, url, { kind: 'device', memberId: memberMatch[1], createdBy: member.id, ttl: DEVICE_CODE_TTL_ADMIN }))
      }
    }

    throw new ApiError('見つかりません', 404)
  } catch (error) {
    if (error instanceof ApiError) return json({ error: error.message }, error.status)
    if (error instanceof WebAuthnError) return json({ error: error.message }, 400)
    const message = error instanceof Error ? error.message : ''
    const marked = message.indexOf(STORE_ERROR_MARK)
    if (marked >= 0) return json({ error: message.slice(marked + STORE_ERROR_MARK.length) }, 400)
    console.error(error)
    return json({ error: 'サーバーで問題が起きました。時間をおいてもう一度お試しください' }, 500)
  }
}
