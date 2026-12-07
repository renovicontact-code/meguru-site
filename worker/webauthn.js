// パスキー（WebAuthn）の検証。外部のライブラリは使わず、Workers の WebCrypto だけで行う。
//
// 登録：ブラウザが作った公開鍵と「認証器データ」を受け取り、
//   ・このサイト向けの依頼（challenge・origin・rpId）への応答か
//   ・本人確認（顔・指紋・画面ロック = UV）が済んでいるか
//   を確かめてから、公開鍵を保存できる形（JWK）にする。
// ログイン：保存した公開鍵で、認証器の署名を確かめる。
// 顔や指紋のデータは端末の中だけで照合され、ここには届かない。

const encoder = new TextEncoder()
const decoder = new TextDecoder()

// 受け付ける署名方式（COSE の番号）。ES256 = 多くの端末、EdDSA = 一部のセキュリティキー、RS256 = Windows Hello の一部
export const SUPPORTED_ALGORITHMS = [-7, -8, -257]

export function b64urlEncode(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  let binary = ''
  for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index])
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function b64urlDecode(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]*$/.test(value)) throw new WebAuthnError('形式が正しくありません')
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((value.length + 3) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

export function randomBytes(length) {
  const bytes = new Uint8Array(length)
  crypto.getRandomValues(bytes)
  return bytes
}

export async function sha256(data) {
  const bytes = typeof data === 'string' ? encoder.encode(data) : data
  return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
}

export class WebAuthnError extends Error {}

function equalBytes(a, b) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let index = 0; index < a.length; index += 1) diff |= a[index] ^ b[index]
  return diff === 0
}

// ─── CBOR（認証器が返すデータの形式）を読む。WebAuthn で使う範囲だけ ───

export function decodeCbor(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 0
  const need = (count) => {
    if (offset + count > bytes.length) throw new WebAuthnError('データが途中で切れています')
  }
  const readLength = (info) => {
    if (info < 24) return info
    if (info === 24) { need(1); return view.getUint8(offset++) }
    if (info === 25) { need(2); const value = view.getUint16(offset); offset += 2; return value }
    if (info === 26) { need(4); const value = view.getUint32(offset); offset += 4; return value }
    if (info === 27) {
      need(8)
      const value = view.getBigUint64(offset)
      offset += 8
      if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw new WebAuthnError('数値が大きすぎます')
      return Number(value)
    }
    throw new WebAuthnError('対応していない形式です')
  }
  const readItem = (depth) => {
    if (depth > 16) throw new WebAuthnError('入れ子が深すぎます')
    need(1)
    const initial = view.getUint8(offset++)
    const major = initial >> 5
    const info = initial & 31
    if (major === 7) {
      if (info === 20) return false
      if (info === 21) return true
      if (info === 22) return null
      if (info === 23) return undefined
      if (info === 25) { need(2); const half = view.getUint16(offset); offset += 2; return half }
      if (info === 26) { need(4); const value = view.getFloat32(offset); offset += 4; return value }
      if (info === 27) { need(8); const value = view.getFloat64(offset); offset += 8; return value }
      throw new WebAuthnError('対応していない形式です')
    }
    const length = readLength(info)
    switch (major) {
      case 0: return length
      case 1: return -1 - length
      case 2: { need(length); const value = bytes.slice(offset, offset + length); offset += length; return value }
      case 3: { need(length); const value = decoder.decode(bytes.subarray(offset, offset + length)); offset += length; return value }
      case 4: { const list = []; for (let index = 0; index < length; index += 1) list.push(readItem(depth + 1)); return list }
      case 5: {
        const map = new Map()
        for (let index = 0; index < length; index += 1) {
          const key = readItem(depth + 1)
          map.set(key, readItem(depth + 1))
        }
        return map
      }
      case 6: return readItem(depth + 1)
      default: throw new WebAuthnError('対応していない形式です')
    }
  }
  const value = readItem(0)
  return { value, length: offset }
}

// ─── 認証器データ ───

function parseAuthenticatorData(bytes) {
  if (bytes.length < 37) throw new WebAuthnError('認証器のデータが短すぎます')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const flags = bytes[32]
  const result = {
    rpIdHash: bytes.slice(0, 32),
    flags,
    userPresent: Boolean(flags & 0x01),
    userVerified: Boolean(flags & 0x04),
    backupEligible: Boolean(flags & 0x08),
    backedUp: Boolean(flags & 0x10),
    signCount: view.getUint32(33),
    credentialId: null,
    publicKey: null,
  }
  if (flags & 0x40) {
    if (bytes.length < 55) throw new WebAuthnError('認証器のデータが短すぎます')
    const idLength = view.getUint16(53)
    if (bytes.length < 55 + idLength) throw new WebAuthnError('認証器のデータが短すぎます')
    result.credentialId = bytes.slice(55, 55 + idLength)
    const { value } = decodeCbor(bytes.subarray(55 + idLength))
    if (!(value instanceof Map)) throw new WebAuthnError('公開鍵を読み取れません')
    result.publicKey = value
  }
  return result
}

// COSE 形式の公開鍵を、WebCrypto で読み込める JWK にする
function coseToJwk(cose) {
  const kty = cose.get(1)
  const alg = cose.get(3)
  if (kty === 2 && alg === -7) {
    if (cose.get(-1) !== 1) throw new WebAuthnError('対応していない鍵です')
    const x = cose.get(-2)
    const y = cose.get(-3)
    if (!(x instanceof Uint8Array) || !(y instanceof Uint8Array) || x.length !== 32 || y.length !== 32) throw new WebAuthnError('公開鍵を読み取れません')
    return { alg, jwk: { kty: 'EC', crv: 'P-256', x: b64urlEncode(x), y: b64urlEncode(y) } }
  }
  if (kty === 1 && alg === -8) {
    if (cose.get(-1) !== 6) throw new WebAuthnError('対応していない鍵です')
    const x = cose.get(-2)
    if (!(x instanceof Uint8Array) || x.length !== 32) throw new WebAuthnError('公開鍵を読み取れません')
    return { alg, jwk: { kty: 'OKP', crv: 'Ed25519', x: b64urlEncode(x) } }
  }
  if (kty === 3 && alg === -257) {
    const n = cose.get(-1)
    const e = cose.get(-2)
    if (!(n instanceof Uint8Array) || !(e instanceof Uint8Array) || n.length < 256) throw new WebAuthnError('公開鍵を読み取れません')
    return { alg, jwk: { kty: 'RSA', n: b64urlEncode(n), e: b64urlEncode(e) } }
  }
  throw new WebAuthnError('この端末の鍵の種類には対応していません')
}

function importPublicKey(jwk, alg) {
  if (alg === -7) return crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
  if (alg === -8) return crypto.subtle.importKey('jwk', jwk, { name: 'Ed25519' }, false, ['verify'])
  if (alg === -257) return crypto.subtle.importKey('jwk', { ...jwk, alg: 'RS256' }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'])
  throw new WebAuthnError('対応していない鍵です')
}

// ECDSA の署名（ASN.1 DER）を、WebCrypto が受け取る r‖s（64バイト）にする
function derToRawSignature(der) {
  let offset = 0
  const expect = (tag) => {
    if (der[offset++] !== tag) throw new WebAuthnError('署名を読み取れません')
  }
  const readLength = () => {
    let length = der[offset++]
    if (length & 0x80) {
      const count = length & 0x7f
      length = 0
      for (let index = 0; index < count; index += 1) length = (length << 8) | der[offset++]
    }
    return length
  }
  expect(0x30)
  readLength()
  const out = new Uint8Array(64)
  for (const position of [0, 32]) {
    expect(0x02)
    const length = readLength()
    let part = der.slice(offset, offset + length)
    offset += length
    while (part.length > 32 && part[0] === 0) part = part.slice(1)
    if (part.length > 32) throw new WebAuthnError('署名を読み取れません')
    out.set(part, position + 32 - part.length)
  }
  return out
}

async function verifySignature(jwk, alg, signature, data) {
  const key = await importPublicKey(jwk, alg)
  if (alg === -7) return crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, derToRawSignature(signature), data)
  if (alg === -8) return crypto.subtle.verify({ name: 'Ed25519' }, key, signature, data)
  return crypto.subtle.verify({ name: 'RSASSA-PKCS1-v1_5' }, key, signature, data)
}

function readClientData(encoded, type, expected) {
  let clientData
  try {
    clientData = JSON.parse(decoder.decode(b64urlDecode(encoded)))
  } catch {
    throw new WebAuthnError('応答を読み取れません')
  }
  if (clientData?.type !== type) throw new WebAuthnError('応答の種類が違います')
  if (clientData.challenge !== expected.challenge) throw new WebAuthnError('確認の有効期限が切れたか、別の画面の応答です')
  if (clientData.origin !== expected.origin) throw new WebAuthnError('このサイトからの応答ではありません')
  if (clientData.crossOrigin === true) throw new WebAuthnError('このサイトからの応答ではありません')
}

async function checkAuthenticator(authData, rpId) {
  if (!equalBytes(authData.rpIdHash, await sha256(rpId))) throw new WebAuthnError('このサイト向けのパスキーではありません')
  if (!authData.userPresent) throw new WebAuthnError('本人の操作を確認できませんでした')
  if (!authData.userVerified) throw new WebAuthnError('顔認証・指紋認証・画面ロックでの本人確認が必要です')
}

// 登録の応答を確かめる。credential は、ブラウザの PublicKeyCredential を JSON にしたもの
export async function verifyRegistration(credential, expected) {
  const response = credential?.response
  if (credential?.type !== 'public-key' || typeof response?.clientDataJSON !== 'string' || typeof response?.attestationObject !== 'string') {
    throw new WebAuthnError('応答の形式が正しくありません')
  }
  readClientData(response.clientDataJSON, 'webauthn.create', expected)
  const { value: attestation } = decodeCbor(b64urlDecode(response.attestationObject))
  const authBytes = attestation instanceof Map ? attestation.get('authData') : null
  if (!(authBytes instanceof Uint8Array)) throw new WebAuthnError('認証器のデータがありません')
  const authData = parseAuthenticatorData(authBytes)
  await checkAuthenticator(authData, expected.rpId)
  if (!authData.credentialId || !authData.publicKey) throw new WebAuthnError('公開鍵がありません')
  const credentialId = b64urlEncode(authData.credentialId)
  if (credentialId !== credential.rawId && credentialId !== credential.id) throw new WebAuthnError('パスキーの番号が一致しません')
  if (credentialId.length > 1400) throw new WebAuthnError('パスキーの番号が長すぎます')
  const { jwk, alg } = coseToJwk(authData.publicKey)
  if (!SUPPORTED_ALGORITHMS.includes(alg)) throw new WebAuthnError('この端末の鍵の種類には対応していません')
  await importPublicKey(jwk, alg)
  const transports = Array.isArray(response.transports)
    ? response.transports.filter((item) => typeof item === 'string' && /^[a-z-]{2,20}$/.test(item)).slice(0, 8)
    : []
  return {
    credentialId,
    publicKey: JSON.stringify(jwk),
    alg,
    signCount: authData.signCount,
    transports,
    backedUp: authData.backedUp,
  }
}

// ログインの応答を確かめる。stored は保存済みの { publicKey, alg, signCount }
export async function verifyAuthentication(credential, expected, stored) {
  const response = credential?.response
  if (credential?.type !== 'public-key' || typeof response?.clientDataJSON !== 'string' || typeof response?.authenticatorData !== 'string' || typeof response?.signature !== 'string') {
    throw new WebAuthnError('応答の形式が正しくありません')
  }
  readClientData(response.clientDataJSON, 'webauthn.get', expected)
  const authBytes = b64urlDecode(response.authenticatorData)
  const authData = parseAuthenticatorData(authBytes)
  await checkAuthenticator(authData, expected.rpId)
  const clientHash = await sha256(b64urlDecode(response.clientDataJSON))
  const signed = new Uint8Array(authBytes.length + clientHash.length)
  signed.set(authBytes)
  signed.set(clientHash, authBytes.length)
  const valid = await verifySignature(JSON.parse(stored.publicKey), stored.alg, b64urlDecode(response.signature), signed)
  if (!valid) throw new WebAuthnError('署名を確認できませんでした')
  // 署名回数：どちらかが 0 でなければ、前回より増えているはず（増えていなければ、鍵が複製された疑い）
  const previous = Number(stored.signCount) || 0
  if ((authData.signCount !== 0 || previous !== 0) && authData.signCount <= previous) {
    throw new WebAuthnError('このパスキーは使えません。管理者に連絡してください')
  }
  return { signCount: authData.signCount, backedUp: authData.backedUp }
}
