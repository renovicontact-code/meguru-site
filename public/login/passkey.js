// パスキー（Face ID・指紋・画面ロック）での登録とログインを、ログイン画面と会員情報の画面で共通に使う。
// サーバーとのやり取りは JSON。バイト列は base64url の文字列にして送る。
(() => {
  'use strict'

  function toBytes(value) {
    const padded = String(value).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(value).length + 3) % 4)
    const binary = atob(padded)
    const bytes = new Uint8Array(binary.length)
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
    return bytes
  }

  function toText(buffer) {
    const bytes = new Uint8Array(buffer)
    let binary = ''
    for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index])
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  }

  function creationOptions(json) {
    return {
      ...json,
      challenge: toBytes(json.challenge),
      user: { ...json.user, id: toBytes(json.user.id) },
      excludeCredentials: (json.excludeCredentials || []).map((item) => ({ ...item, id: toBytes(item.id) })),
    }
  }

  function requestOptions(json) {
    return {
      ...json,
      challenge: toBytes(json.challenge),
      allowCredentials: (json.allowCredentials || []).map((item) => ({ ...item, id: toBytes(item.id) })),
    }
  }

  function credentialToJSON(credential) {
    const response = credential.response
    const out = {
      id: credential.id,
      rawId: toText(credential.rawId),
      type: credential.type,
      response: { clientDataJSON: toText(response.clientDataJSON) },
    }
    if (response.attestationObject) {
      out.response.attestationObject = toText(response.attestationObject)
      try { out.response.transports = typeof response.getTransports === 'function' ? response.getTransports() : [] } catch { out.response.transports = [] }
    }
    if (response.authenticatorData) {
      out.response.authenticatorData = toText(response.authenticatorData)
      out.response.signature = toText(response.signature)
      out.response.userHandle = response.userHandle ? toText(response.userHandle) : null
    }
    return out
  }

  async function api(path, { method = 'POST', body } = {}) {
    let response
    try {
      response = await fetch(path, {
        method,
        credentials: 'same-origin',
        headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    } catch {
      throw new Error('通信できませんでした。電波の状態を確かめて、もう一度お試しください。')
    }
    let data = {}
    try { data = await response.json() } catch { data = {} }
    if (!response.ok) {
      const error = new Error(data.error || '処理できませんでした。もう一度お試しください。')
      error.status = response.status
      throw error
    }
    return data
  }

  function errorMessage(error) {
    switch (error?.name) {
      case 'NotAllowedError': return 'キャンセルされたか、時間切れになりました。もう一度お試しください。'
      case 'InvalidStateError': return 'この端末はすでに登録されています。「Face ID・指紋でログイン」からログインしてください。'
      case 'SecurityError': return 'このアドレスではパスキーを使えません。'
      case 'NotSupportedError': return 'この端末・ブラウザはパスキーに対応していません。'
      case 'AbortError': return 'キャンセルされました。'
      default: return error?.message || '処理できませんでした。もう一度お試しください。'
    }
  }

  const supported = () => Boolean(window.PublicKeyCredential && navigator.credentials && typeof navigator.credentials.create === 'function')
  // LINE・Instagram・Facebook などアプリの中のブラウザ
  const inAppBrowser = () => /\bLine\/|FBAN|FBAV|Instagram|MicroMessenger|KAKAOTALK/i.test(navigator.userAgent)

  async function login() {
    const options = await api('/api/auth/login/options')
    const credential = await navigator.credentials.get({ publicKey: requestOptions(options.publicKey) })
    if (!credential) throw new Error('キャンセルされました。')
    return api('/api/auth/login/verify', { body: { challengeId: options.challengeId, credential: credentialToJSON(credential) } })
  }

  async function register(code, name) {
    const options = await api('/api/auth/register/options', { body: { code, name } })
    const credential = await navigator.credentials.create({ publicKey: creationOptions(options.publicKey) })
    if (!credential) throw new Error('キャンセルされました。')
    return api('/api/auth/register/verify', { body: { challengeId: options.challengeId, credential: credentialToJSON(credential) } })
  }

  function safeNext(value) {
    if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\') || value.startsWith('/login')) return '/'
    return value
  }

  window.MeguruPasskey = Object.freeze({ api, login, register, errorMessage, supported, inAppBrowser, safeNext })
})()
