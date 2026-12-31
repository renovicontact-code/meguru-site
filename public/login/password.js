// 会員のページ（会員登録・会員ログイン・管理者ログイン・アカウント・会員管理）で共通に使う道具。window.MeguruAuth
//   ・パスワードから「鍵」を作る（PBKDF2-SHA256・60万回）。パスワードそのものはサーバーへ送らない。
//     無料プランの Worker は 1 リクエストの CPU が 10 ms までで、サーバーでは重い計算ができないため、ブラウザで行う。
//     サーバーはこの鍵に HMAC を 1 回かけて照合するだけ（worker/accounts.js）。
//     salt・回数・長さを変えると、登録済みの全員がログインできなくなるので変えないこと。
//   ・API を呼ぶ（JSON。失敗したときはサーバーの日本語のメッセージと status を持つ Error を投げる）
//   ・ログイン後に戻る先の確認（このサイトの中のパスだけ。worker/index.js の safeNext と同じ決まり）
//   ・画面づくりの小さな道具（MeguruAuth.ui）。データは必ず textContent で入れる（innerHTML は使わない）
// ログイン画面は誰でも開けるので、古めの端末やアプリ内ブラウザでも動くよう ES2019 までの書き方にする（?. や ?? は使わない）。
(() => {
  'use strict'
  if (window.MeguruAuth) return

  const SALT_PREFIX = 'meguru-site/pw/v1/'
  const ITERATIONS = 600000
  const LOGIN_ID_PATTERN = /^[a-z0-9][a-z0-9._-]{2,31}$/
  // メールアドレスの形（サーバーの worker/accounts.js の EMAIL_PATTERN と同じ）
  const EMAIL_PATTERN = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/
  const PASSWORD_MIN = 8
  const PASSWORD_MAX = 128
  const encoder = new TextEncoder()

  // ─── ログインIDとパスワード ───

  // ログインIDは前後の空白を除き、小文字にそろえる（サーバーと同じ。鍵の salt にも使う）
  // 全角で打った英数字も半角と同じに扱う（NFKC）。サーバー（worker/accounts.js）と同じ手順にそろえる
  const normalizeLoginId = (value) => (typeof value === 'string' ? value.normalize('NFKC').trim().toLowerCase() : '')
  const validLoginId = (value) => LOGIN_ID_PATTERN.test(normalizeLoginId(value))
  const LOGIN_ID_RULE = '半角英数字と . _ - の3〜32文字'

  const normalizeEmail = (value) => (typeof value === 'string' ? value.normalize('NFKC').trim().toLowerCase() : '')
  // メールアドレスの確認。問題がなければ空文字
  function emailProblem(value) {
    const email = normalizeEmail(value)
    if (!email) return 'メールアドレスを入力してください。'
    return email.length <= 200 && EMAIL_PATTERN.test(email) ? '' : 'メールアドレスの形が正しくありません。もう一度確かめてください。'
  }

  // 新しく決めるパスワードの確認。問題がなければ空文字
  function passwordProblem(password, confirmation) {
    const length = Array.from(String(password || '')).length
    if (!length) return 'パスワードを入力してください。'
    if (length < PASSWORD_MIN) return `パスワードは${PASSWORD_MIN}文字以上にしてください。`
    if (length > PASSWORD_MAX) return `パスワードは${PASSWORD_MAX}文字以内にしてください。`
    if (confirmation !== undefined && password !== confirmation) return 'パスワード（確認）が一致しません。同じものを2回入力してください。'
    return ''
  }

  function b64url(bytes) {
    let binary = ''
    for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index])
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  }

  // 鍵 = base64url(PBKDF2-SHA256(パスワード, SHA-256("meguru-site/pw/v1/" + ログインID), 60万回, 256 ビット))
  // スマートフォンでは 1 秒ほどかかる。画面には「確認しています…」を出しておく
  async function deriveKey(loginId, password) {
    const subtle = window.crypto && window.crypto.subtle
    if (!subtle) {
      throw Object.assign(new Error('このブラウザではログインできません。Safari・Chrome などの新しいブラウザでお試しください。'), { status: 0 })
    }
    const salt = await subtle.digest('SHA-256', encoder.encode(SALT_PREFIX + normalizeLoginId(loginId)))
    // 全角・半角の打ち分けで別のパスワードにならないよう、NFKC でそろえてから鍵にする
    const material = await subtle.importKey('raw', encoder.encode(String(password).normalize('NFKC')), 'PBKDF2', false, ['deriveBits'])
    const bits = await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS }, material, 256)
    return b64url(new Uint8Array(bits))
  }

  // ─── API ───

  const NETWORK_ERROR = '通信できませんでした。接続を確かめて、もう一度お試しください。'
  const SERVER_ERROR = 'サーバーで問題が起きました。時間をおいてもう一度お試しください。'

  // body があれば POST（method で変えられる）。書き込みは JSON だけ（サーバーはほかの形を断る）
  async function api(path, options) {
    const opts = options || {}
    const method = String(opts.method || (opts.body !== undefined ? 'POST' : 'GET')).toUpperCase()
    const init = { method, credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } }
    if (method !== 'GET' && method !== 'HEAD') {
      init.headers['Content-Type'] = 'application/json'
      init.body = JSON.stringify(opts.body === undefined ? {} : opts.body)
    }
    let response
    try {
      response = await fetch(path, init)
    } catch (error) {
      throw Object.assign(new Error(NETWORK_ERROR), { status: 0 })
    }
    let data = null
    try { data = await response.json() } catch (error) { data = null }
    if (response.ok) return data || {}
    const message = data && typeof data.error === 'string' && data.error ? data.error
      : response.status === 401 ? 'ログインが切れました。もう一度ログインしてください。' : SERVER_ERROR
    throw Object.assign(new Error(message), { status: response.status })
  }

  // ログイン後に戻る先。このサイトの中のパスだけ（//example.com や /\example.com、ログイン画面自体は不可）。使えなければ空文字
  function safeNext(value) {
    if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return ''
    if (!/^[\x21-\x7e]+$/.test(value) || value.indexOf('\\') >= 0) return ''
    if (/^\/(?:login|register|admin\/login)(?:[/?#]|$)/i.test(value)) return ''
    return value.slice(0, 1000)
  }

  // ─── 画面づくりの道具 ───

  // el('button', { className: 'x', type: 'button', onClick() {} }, '文字', 子要素…)。文字はすべてテキストとして入る
  function el(tag, props) {
    const node = document.createElement(tag)
    const attrs = props || {}
    for (const key of Object.keys(attrs)) {
      const value = attrs[key]
      if (value === undefined || value === null || value === false) continue
      if (key === 'className') node.className = value
      else if (key === 'text') node.textContent = String(value)
      else if (key === 'value') node.value = String(value)
      else if (/^on[A-Z]/.test(key) && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value)
      else node.setAttribute(key, value === true ? '' : String(value))
    }
    append(node, Array.prototype.slice.call(arguments, 2))
    return node
  }

  function append(node, children) {
    for (const child of children) {
      if (child === null || child === undefined || child === false) continue
      if (Array.isArray(child)) append(node, child)
      else node.append(child instanceof Node ? child : String(child))
    }
    return node
  }

  // 線の絵（アイコン）。中身は下の決まった形だけ（データは入らない）
  const ICONS = {
    back: ['M9 5 2 12l7 7', 'M3 12h13a5 5 0 0 0 5-5V4'],
    copy: ['M8 8h11v11H8z', 'M5 16H4V4h12v1'],
    share: ['M12 15V3', 'm7 8 5-5 5 5', 'M5 13v7h14v-7'],
    chevron: ['m6 9 6 6 6-6'],
    check: ['m5 12 5 5 9-10'],
    user: ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z', 'M4 21a8 8 0 0 1 16 0'],
    users: ['M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z', 'M2 21a7 7 0 0 1 14 0', 'M16 4a4 4 0 0 1 0 7', 'M18 14a6 6 0 0 1 4 7'],
    device: ['M7 3h10v18H7z', 'M11 18h2'],
    link: ['M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1', 'M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1'],
    search: ['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z', 'm20 20-4-4'],
    refresh: ['M20 11a8 8 0 1 0-2 6', 'M20 4v7h-7'],
    logout: ['M15 4h4v16h-4', 'M10 8l-4 4 4 4', 'M6 12h10'],
  }

  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('class', 'ic')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('aria-hidden', 'true')
    svg.setAttribute('focusable', 'false')
    for (const d of ICONS[name] || []) {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      path.setAttribute('d', d)
      svg.append(path)
    }
    return svg
  }

  // 画面の読み上げ用（見えない）。処理中の表示などを伝える
  function announce(text) {
    let region = document.getElementById('member-sr-status')
    if (!region) {
      region = el('div', { id: 'member-sr-status', className: 'sr-only', role: 'status', 'aria-live': 'polite' })
      document.body.append(region)
    }
    region.textContent = ''
    window.setTimeout(() => { region.textContent = text }, 30)
  }

  // ボタンを「処理中」にする（二度押しを防ぎ、文言を変える）。form を渡すと、その入力欄も一時的に止める
  function busy(button, label, form) {
    const labelNode = button.querySelector('[data-label]') || button
    const original = labelNode.textContent
    const locked = []
    if (form) {
      for (const field of Array.from(form.elements)) {
        if (field !== button && !field.disabled) { field.disabled = true; locked.push(field) }
      }
    }
    button.disabled = true
    button.classList.add('is-busy')
    button.setAttribute('aria-busy', 'true')
    labelNode.textContent = label
    announce(label)
    let finished = false
    return {
      set(text) { if (!finished) { labelNode.textContent = text; announce(text) } },
      done() {
        if (finished) return
        finished = true
        for (const field of locked) field.disabled = false
        button.disabled = false
        button.classList.remove('is-busy')
        button.removeAttribute('aria-busy')
        labelNode.textContent = original
      },
    }
  }

  // 入力欄のまちがいを示す（読み上げにも伝わるよう aria-invalid を付け、その欄へ移る）
  function invalid(field, errorNode, message) {
    if (errorNode) errorNode.textContent = message
    if (field) {
      field.setAttribute('aria-invalid', 'true')
      field.focus()
      const clear = () => { field.removeAttribute('aria-invalid'); field.removeEventListener('input', clear) }
      field.addEventListener('input', clear)
    }
    return false
  }

  // パスワード欄の「表示・隠す」ボタン（HTML の .member-eye[aria-controls]）
  function setupPasswordToggles(root) {
    for (const button of Array.from((root || document).querySelectorAll('.member-eye[aria-controls]'))) {
      if (button.dataset.ready) continue
      button.dataset.ready = '1'
      const input = document.getElementById(button.getAttribute('aria-controls'))
      if (!input) continue
      button.addEventListener('click', () => {
        const show = input.type === 'password'
        input.type = show ? 'text' : 'password'
        button.setAttribute('aria-pressed', show ? 'true' : 'false')
        button.setAttribute('aria-label', show ? 'パスワードを隠す' : 'パスワードを表示')
        button.classList.toggle('is-shown', show)
      })
    }
  }

  // 画面の下に短く出るお知らせ。成功は数秒で消え、失敗は少し長く残す（role=alert で読み上げる）
  function toast(message, kind) {
    let host = document.getElementById('member-toasts')
    if (!host) {
      host = el('div', { id: 'member-toasts', className: 'member-toasts', 'aria-live': 'polite' })
      document.body.append(host)
    }
    const isError = kind === 'error'
    const close = el('button', { type: 'button', className: 'member-toast-close', 'aria-label': 'お知らせを閉じる' }, '×')
    const item = el('div', { className: `member-toast${isError ? ' is-error' : ' is-ok'}`, role: isError ? 'alert' : 'status' },
      el('span', { className: 'member-toast-mark', 'aria-hidden': 'true' }, isError ? '!' : icon('check')),
      el('span', { className: 'member-toast-text' }, message),
      close)
    const remove = () => {
      item.classList.add('is-leaving')
      window.setTimeout(() => item.remove(), 220)
    }
    close.addEventListener('click', remove)
    host.append(item)
    while (host.children.length > 2) host.firstElementChild.remove()
    window.setTimeout(remove, isError ? 8000 : 4200)
  }

  // 確認の画面（<dialog>）。requireText を渡すと、その文字を入力するまで実行できない（削除など）。
  // 結果は Promise<boolean>。古いブラウザでは window.confirm / prompt で代用する
  let dialogCount = 0
  function confirmDialog(options) {
    const o = options || {}
    const opener = document.activeElement
    const probe = document.createElement('dialog')
    if (typeof probe.showModal !== 'function') {
      if (o.requireText) {
        const typed = window.prompt(`${o.title || ''}\n${o.message || ''}\n${o.requireLabel || ''}`, '')
        return Promise.resolve(typeof typed === 'string' && normalizeLoginId(typed) === o.requireText)
      }
      return Promise.resolve(window.confirm(`${o.title || ''}\n${o.message || ''}`))
    }
    dialogCount += 1
    const titleId = `member-dialog-title-${dialogCount}`
    const textId = `member-dialog-text-${dialogCount}`
    return new Promise((resolve) => {
      const confirm = el('button', { type: 'submit', value: 'ok', className: `member-primary${o.danger ? ' is-danger' : ''}` }, o.confirmLabel || 'OK')
      const cancel = el('button', { type: 'button', className: 'member-secondary' }, o.cancelLabel || 'キャンセル')
      let input = null
      let field = null
      if (o.requireText) {
        const inputId = `member-dialog-input-${dialogCount}`
        input = el('input', {
          id: inputId, className: 'member-input', type: 'text', autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false',
        })
        field = el('div', { className: 'member-field' }, el('label', { for: inputId }, o.requireLabel || '確認のため入力してください'), input)
        confirm.disabled = true
        input.addEventListener('input', () => { confirm.disabled = normalizeLoginId(input.value) !== o.requireText })
      }
      const form = el('form', { method: 'dialog', className: 'member-dialog-body' },
        el('h2', { id: titleId, className: 'member-dialog-title' }, o.title || '確認'),
        o.message ? el('p', { id: textId, className: 'member-dialog-text' }, o.message) : null,
        field,
        el('div', { className: 'member-dialog-actions' }, cancel, confirm))
      const dialog = el('dialog', { className: 'member-dialog', 'aria-labelledby': titleId, 'aria-describedby': o.message ? textId : null }, form)
      cancel.addEventListener('click', () => dialog.close('cancel'))
      dialog.addEventListener('close', () => {
        resolve(dialog.returnValue === 'ok')
        dialog.remove()
        if (opener && typeof opener.focus === 'function' && document.contains(opener)) opener.focus()
      })
      document.body.append(dialog)
      dialog.showModal()
      // 取り返しのつかない操作は「キャンセル」に、入力が必要なときは入力欄に、最初に移る
      if (input) input.focus()
      else if (o.danger) cancel.focus()
      else confirm.focus()
    })
  }

  // ─── メールの確認コード（ログイン・登録・会員管理の 2 段階認証に共通） ───
  // nodes … { emailForm, emailInput, emailError, emailButton, codeForm, codeInput, codeError, codeButton, to, resend, edit }
  // options.verify(id, code) … コードを送って確かめる（失敗したら Error を投げる）。options.gone() … 時間切れのとき
  function codeStep(nodes, options) {
    let current = null
    let sentAt = 0
    let timer = 0
    const RESEND_WAIT = 30 * 1000
    const resendLabel = nodes.resend.textContent

    function tick() {
      window.clearTimeout(timer)
      const left = Math.ceil((sentAt + RESEND_WAIT - Date.now()) / 1000)
      nodes.resend.disabled = left > 0
      nodes.resend.textContent = left > 0 ? `${resendLabel}（あと${left}秒）` : resendLabel
      if (left > 0) timer = window.setTimeout(tick, 500)
    }

    // データは、サーバーの返事 { verify: { id, to, needEmail, editable }, mailError }
    function show(reply) {
      current = reply.verify
      const asking = Boolean(current.needEmail)
      nodes.emailForm.hidden = !asking
      nodes.codeForm.hidden = asking
      nodes.edit.hidden = !current.editable
      nodes.emailError.textContent = ''
      nodes.codeError.textContent = reply.mailError || ''
      nodes.to.textContent = current.to
      nodes.to.parentNode.hidden = Boolean(reply.mailError) // 送れなかったときに「送りました」とは出さない
      nodes.codeInput.value = ''
      if (options.onShow) options.onShow(current)
      if (asking) {
        nodes.emailInput.focus()
        return
      }
      sentAt = Date.now()
      tick()
      nodes.codeInput.focus()
    }

    function failed(error, errorNode) {
      if (error.status === 410 && options.gone) options.gone(error)
      else errorNode.textContent = error.message
    }

    nodes.edit.addEventListener('click', () => {
      nodes.emailForm.hidden = false
      nodes.codeForm.hidden = true
      nodes.emailInput.focus()
    })

    nodes.emailForm.addEventListener('submit', async (event) => {
      event.preventDefault()
      if (!current) return
      nodes.emailError.textContent = ''
      const email = normalizeEmail(nodes.emailInput.value)
      nodes.emailInput.value = email
      const problem = emailProblem(email)
      if (problem) { invalid(nodes.emailInput, nodes.emailError, problem); return }
      const state = busy(nodes.emailButton, '送っています…', nodes.emailForm)
      try {
        const reply = await api('/api/auth/code/send', { body: { id: current.id, email } })
        state.done()
        show(reply)
      } catch (error) {
        state.done()
        failed(error, nodes.emailError)
      }
    })

    nodes.resend.addEventListener('click', async () => {
      if (!current) return
      nodes.codeError.textContent = ''
      const state = busy(nodes.resend, '送っています…')
      try {
        const reply = await api('/api/auth/code/send', { body: { id: current.id } })
        state.done()
        show(reply)
        if (!reply.mailError) toast('確認コードをもう一度送りました。')
      } catch (error) {
        state.done()
        failed(error, nodes.codeError)
      }
    })

    async function submit() {
      if (!current || nodes.codeButton.disabled) return
      nodes.codeError.textContent = ''
      const code = nodes.codeInput.value.normalize('NFKC').replace(/[^0-9]/g, '')
      if (code.length !== 6) { invalid(nodes.codeInput, nodes.codeError, 'メールに書かれている6けたの数字を入力してください。'); return }
      const state = busy(nodes.codeButton, '確認しています…', nodes.codeForm)
      try {
        await options.verify(current.id, code, state)
      } catch (error) {
        state.done()
        tick()
        failed(error, nodes.codeError)
        nodes.codeInput.focus()
        nodes.codeInput.select()
      }
    }
    nodes.codeForm.addEventListener('submit', (event) => { event.preventDefault(); void submit() })
    // 6 けたそろったら、ボタンを押さなくても確かめる（メールからの自動入力・貼り付けも）
    nodes.codeInput.addEventListener('input', () => {
      if (nodes.codeInput.value.normalize('NFKC').replace(/[^0-9]/g, '').length === 6) void submit()
    })

    return { show, stop() { current = null; window.clearTimeout(timer) } }
  }

  // 文字をコピーする（使えないブラウザでは、選んだ状態にして手でコピーしてもらう）
  async function copyText(text, fallbackInput) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text)
        return true
      }
    } catch (error) { /* 下の方法を試す */ }
    if (fallbackInput) {
      fallbackInput.focus()
      fallbackInput.select()
      try { if (document.execCommand('copy')) return true } catch (error) { /* 手でコピーしてもらう */ }
    }
    return false
  }

  // ─── 日付の表示（端末の時間帯） ───

  const DAY = 24 * 60 * 60 * 1000
  const pad = (value) => String(value).padStart(2, '0')
  function day(ms, withYear) {
    if (!ms) return ''
    const date = new Date(ms)
    const year = withYear || date.getFullYear() !== new Date().getFullYear() ? `${date.getFullYear()}年` : ''
    return `${year}${date.getMonth() + 1}月${date.getDate()}日`
  }
  const time = (ms) => { const date = new Date(ms); return `${date.getHours()}:${pad(date.getMinutes())}` }
  const dayTime = (ms) => (ms ? `${day(ms)} ${time(ms)}` : '')
  const startOfDay = (ms) => { const date = new Date(ms); date.setHours(0, 0, 0, 0); return date.getTime() }

  // 「たった今」「3分前」「5時間前」「昨日」「3日前」「12月1日」
  function relative(ms, now) {
    if (!ms) return ''
    const current = now || Date.now()
    const diff = current - ms
    if (diff < 60 * 1000) return 'たった今'
    if (diff < 60 * 60 * 1000) return `${Math.floor(diff / 60000)}分前`
    const days = Math.round((startOfDay(current) - startOfDay(ms)) / DAY)
    if (days <= 0) return `${Math.floor(diff / 3600000)}時間前`
    if (days === 1) return '昨日'
    if (days < 7) return `${days}日前`
    return day(ms)
  }

  window.MeguruAuth = Object.freeze({
    normalizeLoginId,
    validLoginId,
    normalizeEmail,
    emailProblem,
    deriveKey,
    api,
    safeNext,
    LOGIN_ID_RULE,
    passwordProblem,
    ui: Object.freeze({ el, icon, busy, invalid, announce, toast, confirmDialog, copyText, codeStep, setupPasswordToggles, day, dayTime, relative }),
  })
})()
