// Web Push の暗号化（RFC 8291 / RFC 8188）と VAPID 署名（RFC 8292）。
// Cloudflare 固有の機能を使わないので、Node でもそのまま試せる。

// 通知サービスの送り先として受け付けるホスト（これ以外の URL へは送らない）
const PUSH_HOST_SUFFIXES = [
  'fcm.googleapis.com',
  'android.googleapis.com',
  'push.services.mozilla.com',
  'push.apple.com',
  'notify.windows.com',
]
const encoder = new TextEncoder()

export function b64u(bytes) {
  let text = ''
  for (const byte of bytes) text += String.fromCharCode(byte)
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function fromB64u(value) {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4)
  const text = atob(padded)
  const bytes = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i)
  return bytes
}

function concat(...parts) {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

async function hkdf(salt, ikm, info, length) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits'])
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8))
}

// RFC 8291（Web Push の暗号化）と RFC 8188（aes128gcm）に沿って、届ける内容を暗号化する
export async function encryptPayload(p256dh, auth, plaintext) {
  const uaPublic = fromB64u(p256dh)
  const authSecret = fromB64u(auth)
  const local = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey))
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256))
  const ikm = await hkdf(authSecret, ecdhSecret, concat(encoder.encode('WebPush: info\0'), uaPublic, asPublic), 32)
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const cek = await hkdf(salt, ikm, encoder.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, ikm, encoder.encode('Content-Encoding: nonce\0'), 12)
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce, tagLength: 128 }, key, concat(plaintext, new Uint8Array([2]))))
  const header = new Uint8Array(16 + 4 + 1 + asPublic.length)
  header.set(salt, 0)
  new DataView(header.buffer).setUint32(16, 4096)
  header[20] = asPublic.length
  header.set(asPublic, 21)
  return concat(header, cipher)
}

// VAPID（RFC 8292）：どのサイトから送った通知かを、通知サービスに署名で示す
export async function vapidHeader(endpoint, keys, subject) {
  const aud = new URL(endpoint).origin
  const head = b64u(encoder.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const claims = b64u(encoder.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60, sub: subject })))
  const input = `${head}.${claims}`
  const signature = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, keys.privateKey, encoder.encode(input)))
  return `vapid t=${input}.${b64u(signature)}, k=${keys.publicKey}`
}

export function validSubscription(input) {
  const endpoint = typeof input?.endpoint === 'string' ? input.endpoint : ''
  const p256dh = typeof input?.keys?.p256dh === 'string' ? input.keys.p256dh : ''
  const auth = typeof input?.keys?.auth === 'string' ? input.keys.auth : ''
  if (!endpoint || endpoint.length > 1024 || !p256dh || !auth) return null
  let url
  try { url = new URL(endpoint) } catch { return null }
  if (url.protocol !== 'https:') return null
  const host = url.hostname.toLowerCase()
  if (!PUSH_HOST_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`))) return null
  try {
    if (fromB64u(p256dh).length !== 65 || fromB64u(auth).length !== 16) return null
  } catch {
    return null
  }
  return { endpoint, p256dh, auth }
}

