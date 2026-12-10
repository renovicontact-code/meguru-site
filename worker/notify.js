// 通知（Web Push）の送り先を覚え、朝と夜にエコーからのひとことを届けるしくみ。
//
// ・送り先（ブラウザが発行する購読情報）は Durable Object「NotifyHub」の SQLite に保存する（無料プランで利用可）。
// ・通知に署名する鍵（VAPID）は、NotifyHub が最初に必要になったときに自分で作り、自分の保存領域にだけ置く。
//   秘密鍵は外に出さないので、ダッシュボードへの入力やチャットへの貼り付けは不要。
// ・届ける内容は暗号化（aes128gcm, RFC 8291）して、各ブラウザの通知サービスへ送る。
//   エコーの名前や生命力はサーバーに送らず、端末の Service Worker（public/sw.js）が端末の記録から文面を作る。
// ・外部サービスの契約は不要（通知サービスは各ブラウザの提供元のもの）。

import { DurableObject } from 'cloudflare:workers'
import { encryptPayload, validSubscription, vapidHeader, b64u } from './webpush.js'

const encoder = new TextEncoder()

const MAX_SUBSCRIPTIONS = 20000
// 1回の処理で送る数（無料プランの「1回の処理で外部へ送れるのは 50 件まで」に収める）
const BATCH_SIZE = 40
const TEST_INTERVAL_MS = 20 * 1000
const TTL_SECONDS = 6 * 60 * 60

export class NotifyHub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    this.sql = ctx.storage.sql
    this.sql.exec(`CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)`)
    this.sql.exec(`CREATE TABLE IF NOT EXISTS subs (
      endpoint TEXT PRIMARY KEY,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      created INTEGER NOT NULL,
      updated INTEGER NOT NULL,
      last_test INTEGER NOT NULL DEFAULT 0,
      fails INTEGER NOT NULL DEFAULT 0
    )`)
    this.keys = null
  }

  getValue(key) {
    const row = this.sql.exec('SELECT v FROM kv WHERE k = ?', key).toArray()[0]
    return row ? row.v : null
  }

  setValue(key, value) {
    this.sql.exec('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', key, value)
  }

  async vapidKeys() {
    if (this.keys) return this.keys
    let saved = this.getValue('vapid')
    if (!saved) {
      const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
      const publicKey = b64u(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)))
      const privateJwk = await crypto.subtle.exportKey('jwk', pair.privateKey)
      saved = JSON.stringify({ publicKey, privateJwk })
      this.setValue('vapid', saved)
    }
    const { publicKey, privateJwk } = JSON.parse(saved)
    const privateKey = await crypto.subtle.importKey('jwk', privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
    this.keys = { publicKey, privateKey }
    return this.keys
  }

  async publicKey() {
    return (await this.vapidKeys()).publicKey
  }

  async subscribe(input, subject) {
    const sub = validSubscription(input)
    if (!sub) return { ok: false, error: 'invalid-subscription' }
    const now = Date.now()
    const exists = this.sql.exec('SELECT 1 FROM subs WHERE endpoint = ?', sub.endpoint).toArray().length > 0
    if (!exists) {
      const count = this.sql.exec('SELECT COUNT(*) AS n FROM subs').one().n
      if (count >= MAX_SUBSCRIPTIONS) return { ok: false, error: 'full' }
    }
    this.sql.exec(
      `INSERT INTO subs (endpoint, p256dh, auth, created, updated) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, updated = excluded.updated, fails = 0`,
      sub.endpoint, sub.p256dh, sub.auth, now, now,
    )
    if (subject) this.setValue('subject', subject)
    return { ok: true }
  }

  async unsubscribe(endpoint) {
    if (typeof endpoint === 'string') this.sql.exec('DELETE FROM subs WHERE endpoint = ?', endpoint)
    return { ok: true }
  }

  async isSubscribed(endpoint) {
    if (typeof endpoint !== 'string') return { ok: true, subscribed: false }
    return { ok: true, subscribed: this.sql.exec('SELECT 1 FROM subs WHERE endpoint = ?', endpoint).toArray().length > 0 }
  }

  async sendOne(row, payload) {
    const keys = await this.vapidKeys()
    const subject = this.getValue('subject') || 'https://meguru-site-test.meguru-salon.workers.dev'
    const body = await encryptPayload(row.p256dh, row.auth, encoder.encode(JSON.stringify(payload)))
    let response
    try {
      response = await fetch(row.endpoint, {
        method: 'POST',
        headers: {
          Authorization: await vapidHeader(row.endpoint, keys, subject),
          TTL: String(TTL_SECONDS),
          Urgency: 'normal',
          'Content-Encoding': 'aes128gcm',
          'Content-Type': 'application/octet-stream',
        },
        body,
      })
    } catch {
      // 通知サービスにつながらないときは失敗として数え、次の回にまた送る
      response = { status: 0, ok: false }
    }
    if (response.status === 404 || response.status === 410) {
      this.sql.exec('DELETE FROM subs WHERE endpoint = ?', row.endpoint)
    } else if (!response.ok) {
      this.sql.exec('UPDATE subs SET fails = fails + 1 WHERE endpoint = ?', row.endpoint)
      // 何度も届かない送り先（30回続けて失敗）は外す
      this.sql.exec('DELETE FROM subs WHERE endpoint = ? AND fails >= 30', row.endpoint)
    } else {
      this.sql.exec('UPDATE subs SET fails = 0 WHERE endpoint = ?', row.endpoint)
    }
    return response.status
  }

  // 設定画面の「テスト通知を送る」：この端末にだけ、いますぐ送る
  async sendTest(endpoint) {
    const row = this.sql.exec('SELECT * FROM subs WHERE endpoint = ?', endpoint).toArray()[0]
    if (!row) return { ok: false, error: 'not-subscribed' }
    const now = Date.now()
    if (now - row.last_test < TEST_INTERVAL_MS) return { ok: false, error: 'too-soon' }
    this.sql.exec('UPDATE subs SET last_test = ? WHERE endpoint = ?', now, endpoint)
    const status = await this.sendOne(row, { kind: 'test', at: new Date(now).toISOString() })
    return { ok: status >= 200 && status < 300, status }
  }

  // 朝・夜の定時：送り先を少しずつ（BATCH_SIZE 件ずつ）順に送る。続きはアラームで1秒後に送る
  async broadcast(payload) {
    this.setValue('queue', JSON.stringify({ payload, cursor: '', started: Date.now() }))
    await this.ctx.storage.setAlarm(Date.now() + 100)
    return { ok: true }
  }

  async alarm() {
    const saved = this.getValue('queue')
    if (!saved) return
    const queue = JSON.parse(saved)
    const rows = this.sql.exec('SELECT * FROM subs WHERE endpoint > ? ORDER BY endpoint LIMIT ?', queue.cursor, BATCH_SIZE).toArray()
    if (!rows.length) {
      this.sql.exec('DELETE FROM kv WHERE k = ?', 'queue')
      return
    }
    await Promise.allSettled(rows.map((row) => this.sendOne(row, queue.payload)))
    queue.cursor = rows[rows.length - 1].endpoint
    this.setValue('queue', JSON.stringify(queue))
    if (rows.length === BATCH_SIZE) await this.ctx.storage.setAlarm(Date.now() + 1000)
    else this.sql.exec('DELETE FROM kv WHERE k = ?', 'queue')
  }

  async stats() {
    return { ok: true, subscriptions: this.sql.exec('SELECT COUNT(*) AS n FROM subs').one().n }
  }
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  })
}

function hub(env) {
  return env.NOTIFY.get(env.NOTIFY.idFromName('hub'))
}

// /api/push/... の窓口（同じサイトのページからだけ受け付ける）
export async function handlePushApi(request, env) {
  if (!env.NOTIFY) return json({ ok: false, error: 'unavailable' }, 503)
  const url = new URL(request.url)
  const action = url.pathname.replace(/^\/api\/push\/?/, '')
  if (request.method === 'GET' && action === 'key') return json({ ok: true, publicKey: await hub(env).publicKey() })
  if (request.method !== 'POST') return json({ ok: false, error: 'method' }, 405)
  const origin = request.headers.get('Origin')
  if (origin && origin !== url.origin) return json({ ok: false, error: 'origin' }, 403)
  const text = await request.text()
  if (text.length > 4096) return json({ ok: false, error: 'too-large' }, 413)
  let body
  try { body = JSON.parse(text || '{}') } catch { return json({ ok: false, error: 'json' }, 400) }
  const stub = hub(env)
  if (action === 'subscribe') {
    const result = await stub.subscribe(body.subscription, url.origin)
    return json(result, result.ok ? 200 : 400)
  }
  if (action === 'unsubscribe') return json(await stub.unsubscribe(body.endpoint))
  if (action === 'status') return json(await stub.isSubscribed(body.endpoint))
  if (action === 'test') {
    const result = await stub.sendTest(body.endpoint)
    return json(result, result.ok ? 200 : result.error === 'too-soon' ? 429 : 400)
  }
  return json({ ok: false, error: 'not-found' }, 404)
}

// 毎日 8:00 と 21:00（日本時間）に Cron で呼ばれる（wrangler.jsonc の triggers）
export async function sendScheduledEcho(event, env) {
  if (!env.NOTIFY) return
  const hourJst = (new Date(event.scheduledTime).getUTCHours() + 9) % 24
  const slot = hourJst < 15 ? 'morning' : 'night'
  await hub(env).broadcast({ kind: 'echo', slot, at: new Date(event.scheduledTime).toISOString() })
}
