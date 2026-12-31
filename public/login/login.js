// 会員ログイン（/login/）・会員登録（/register/）・管理者ログイン（/admin/login/）の画面。どれも、ログインしていなくても開ける。
// どの画面かは <body> の data-realm（member / admin）と data-page（login / register）で分かる。
//   ・ログイン … ログインIDとパスワード →（2 段階認証が働いていれば）メールの確認コード → 元のページ（?next=）か、入口ごとの行き先へ
//     管理者のIDは会員ログインでは使えず、一般のIDは管理者ログインでは使えない（サーバーが断る）
//   ・会員登録 … お名前・メールアドレス・ログインID・パスワードを決めて、一般の会員になる
//   ・?invite=コード … 管理者から届いた招待リンク。/  ?reset=コード … パスワード再設定リンク（種類の違う入口なら、正しい入口へ移る）
//   ・管理者がまだいないとき … 管理者ログインで、初期設定コード（Cloudflare に設定した ADMIN_SETUP_CODE）を使って最初の管理者を登録する
// パスワードはこの端末で「鍵」に変えてから送る（password.js の deriveKey）。パスワードそのものは送らない。
(() => {
  'use strict'

  const auth = window.MeguruAuth
  const ui = auth.ui
  const $ = (id) => document.getElementById(id)
  const params = new URLSearchParams(window.location.search)
  const next = auth.safeNext(params.get('next') || '')
  const isAdminDoor = document.body.dataset.realm === 'admin'
  const realm = isAdminDoor ? 'admin' : 'member'
  const isRegister = document.body.dataset.page === 'register'
  const home = isAdminDoor ? '/admin/' : '/'
  const door = (role) => (role === 'admin' ? '/admin/login/' : '/login/')
  const cards = ['loading-card', 'unavailable-card', 'no-admin-card', 'setup-card', 'setup-guide', 'login-card', 'verify-card', 'signup-card', 'code-card',
    'invite-card', 'reset-card', 'link-problem', 'register-card', 'closed-card', 'signin-card'].map($).filter(Boolean)

  // 表示するカードだけを出す
  function show(...ids) {
    for (const card of cards) card.hidden = !ids.includes(card.id)
  }

  const go = (path) => window.location.replace(path)
  // LINE・Instagram・Facebook などアプリの中のブラウザ（ログインの状態が Safari・Chrome と別になる）
  const inAppBrowser = () => /\bLine\/|FBAN|FBAV|Instagram|MicroMessenger|KAKAOTALK/i.test(navigator.userAgent)
  const on = (id, type, handler) => { const node = $(id); if (node) node.addEventListener(type, handler) }

  ui.setupPasswordToggles(document)

  // ログインIDは、入力欄を離れたときに小文字・空白なしにそろえて見せる（実際に使うIDと同じ形にする）
  for (const id of ['login-id', 'setup-id', 'invite-id', 'register-id']) on(id, 'blur', (event) => { event.target.value = auth.normalizeLoginId(event.target.value) })
  for (const id of ['setup-email', 'invite-email', 'register-email']) on(id, 'blur', (event) => { event.target.value = auth.normalizeEmail(event.target.value) })

  // ─── メールの確認コード ───

  let destination = home
  const verify = ui.codeStep({
    emailForm: $('verify-email-form'), emailInput: $('verify-email'), emailError: $('verify-email-error'), emailButton: $('verify-email-button'),
    codeForm: $('verify-form'), codeInput: $('verify-code'), codeError: $('verify-error'), codeButton: $('verify-button'),
    to: $('verify-to'), resend: $('verify-resend'), edit: $('verify-edit'),
  }, {
    async verify(id, code, state) {
      await auth.api('/api/auth/code/verify', { body: { id, code } })
      state.set('移動しています…')
      go(destination)
    },
    gone(error) {
      ui.toast(error.message, 'error')
      restart()
    },
  })

  // ログイン・登録の返事。確認コードを待つなら入力の画面へ、済んでいれば行き先へ
  function finish(result, state, options) {
    const opts = options || {}
    destination = opts.to || home
    if (!result.verify) {
      state.set('移動しています…')
      go(destination)
      return
    }
    state.done()
    // リンクから登録・再設定した途中で読み込み直しても、使い終わったリンクの画面に戻らないように
    if (opts.used) try { window.history.replaceState(null, '', door(realm)) } catch (error) { /* そのままでも続けられる */ }
    $('verify-eyebrow').textContent = opts.registering ? (isAdminDoor ? '管理者の登録' : '会員登録') : '2段階認証'
    $('verify-email-lead').textContent = opts.registering ? '正しいメールアドレスを入力してください。' : '確認コードを受け取るメールアドレスを入力してください。次のログインからも、このアドレスに届きます。'
    show('verify-card')
    verify.show(result)
  }

  function restart() {
    verify.stop()
    window.location.reload()
  }
  $('verify-restart').addEventListener('click', restart)

  // ─── 新しいアカウントの入力の確認（会員登録・招待・初期設定に共通） ───

  const accountFields = (prefix) => ({ name: $(`${prefix}-name`), email: $(`${prefix}-email`), id: $(`${prefix}-id`), password: $(`${prefix}-password`), password2: $(`${prefix}-password2`) })

  function checkNewAccount(fields, errorNode) {
    const name = fields.name.value.trim()
    const email = auth.normalizeEmail(fields.email.value)
    const loginId = auth.normalizeLoginId(fields.id.value)
    fields.email.value = email
    fields.id.value = loginId
    if (!name) return ui.invalid(fields.name, errorNode, 'お名前を入力してください。')
    if (Array.from(name).length > 40) return ui.invalid(fields.name, errorNode, 'お名前は40文字以内で入力してください。')
    const emailProblem = auth.emailProblem(email)
    if (emailProblem) return ui.invalid(fields.email, errorNode, emailProblem)
    if (!loginId) return ui.invalid(fields.id, errorNode, 'ログインIDを入力してください。')
    if (!auth.validLoginId(loginId)) return ui.invalid(fields.id, errorNode, `ログインIDは${auth.LOGIN_ID_RULE}で入力してください（最初の1文字は英数字です）。`)
    const problem = auth.passwordProblem(fields.password.value, fields.password2.value)
    if (problem) return ui.invalid(problem.includes('確認') ? fields.password2 : fields.password, errorNode, problem)
    return { name, email, loginId, password: fields.password.value }
  }

  // 登録の失敗の見せ方。ログインIDが使われているときは、ID の欄へ
  function showFailure(error, errorNode, fields) {
    errorNode.textContent = error.message
    if (error.status === 409 && error.message.includes('ログインID')) {
      fields.id.setAttribute('aria-invalid', 'true')
      fields.id.focus()
      fields.id.select()
    }
  }

  // 新しいアカウントを送る。extra … いっしょに送るもの（招待のコードなど）
  async function sendNewAccount({ prefix, path, extra, to, used, failed }) {
    const errorNode = $(`${prefix}-error`)
    const fields = accountFields(prefix)
    errorNode.textContent = ''
    const input = checkNewAccount(fields, errorNode)
    if (!input) return
    const state = ui.busy($(`${prefix}-button`), '確認しています…', $(`${prefix}-form`))
    try {
      const key = await auth.deriveKey(input.loginId, input.password)
      state.set('登録しています…')
      const result = await auth.api(path, { body: Object.assign({ name: input.name, email: input.email, loginId: input.loginId, key }, extra) })
      finish(result, state, { to, used, registering: true })
    } catch (error) {
      state.done()
      if (!failed || !failed(error, errorNode)) showFailure(error, errorNode, fields)
    }
  }

  // ─── ふだんのログイン ───

  on('login-form', 'submit', async (event) => {
    event.preventDefault()
    const form = event.currentTarget
    const errorNode = $('login-error')
    const idInput = $('login-id')
    const passwordInput = $('login-password')
    errorNode.textContent = ''
    $('login-wrong-door').hidden = true
    const loginId = auth.normalizeLoginId(idInput.value)
    idInput.value = loginId
    const password = passwordInput.value
    if (!loginId) return ui.invalid(idInput, errorNode, 'ログインIDを入力してください。')
    if (!password) return ui.invalid(passwordInput, errorNode, 'パスワードを入力してください。')
    const state = ui.busy($('login-button'), '確認しています…', form)
    try {
      const key = await auth.deriveKey(loginId, password)
      const result = await auth.api('/api/auth/login', { body: { loginId, key, realm } })
      finish(result, state, { to: next || home })
    } catch (error) {
      state.done()
      errorNode.textContent = error.message
      // パスワードは合っているが、入口が違う（管理者のIDを会員ログインに入れた、またはその逆）
      if (error.status === 403) {
        $('login-wrong-door').hidden = false
        return
      }
      passwordInput.focus()
      passwordInput.select()
    }
  })

  // ─── 会員登録 ───

  on('register-form', 'submit', (event) => {
    event.preventDefault()
    void sendNewAccount({ prefix: 'register', path: '/api/auth/register', extra: { website: $('register-website').value }, to: '/' })
  })

  // ─── 最初の管理者の登録 ───

  on('setup-form', 'submit', (event) => {
    event.preventDefault()
    const codeInput = $('setup-code')
    const setupCode = codeInput.value.trim()
    if (!setupCode) return ui.invalid(codeInput, $('setup-error'), '初期設定コードを入力してください。')
    void sendNewAccount({
      prefix: 'setup',
      path: '/api/auth/setup',
      extra: { setupCode },
      to: next || home,
      failed(error, errorNode) {
        if (error.status !== 403 || !/初期設定コード/.test(error.message)) return false
        ui.invalid(codeInput, errorNode, error.message)
        codeInput.select()
        return true
      },
    })
  })

  // ─── 招待・再設定のコード ───

  const linkUrl = (link, code) => `${door(link.role)}?${link.kind === 'reset' ? 'reset' : 'invite'}=${encodeURIComponent(code)}`

  // コードを確かめ、招待なら登録の画面、再設定なら新しいパスワードの画面を出す。種類の違う入口なら、正しい入口へ移る
  function openLink(code, link, current) {
    if (link.role !== realm) return go(linkUrl(link, code))
    if (link.kind === 'reset') return openReset(code, link)
    return openInvite(code, link, current)
  }

  on('code-form', 'submit', async (event) => {
    event.preventDefault()
    const form = event.currentTarget
    const errorNode = $('code-error')
    const input = $('code-input')
    errorNode.textContent = ''
    const code = input.value.trim()
    if (!code) return ui.invalid(input, errorNode, 'コードを入力してください。')
    const state = ui.busy($('code-button'), '確認しています…', form)
    try {
      const link = await auth.api('/api/auth/link', { body: { code } })
      state.done()
      // アドレスにもコードを入れておく（読み込み直しても同じ画面になるように）
      if (link.role === realm) try { window.history.replaceState(null, '', linkUrl(link, code)) } catch (error) { /* そのままでも登録できる */ }
      openLink(code, link, null)
    } catch (error) {
      state.done()
      ui.invalid(input, errorNode, error.message)
    }
  })

  // ─── 招待から登録 ───

  let inviteCode = ''

  // すでにこの入口でログインしている人への案内（登録すると、この端末のログインが切り替わる）
  function noteSwitch(node, current) {
    node.textContent = current ? `いま${current.name}さんとしてログインしています。登録すると、この端末は新しいアカウントでのログインに切り替わります。` : ''
    node.hidden = !current
  }

  function openInvite(code, link, current) {
    inviteCode = code
    const name = String(link.name || '')
    $('invite-greeting-name').textContent = name || '新しい会員'
    $('invite-name').value = name
    noteSwitch($('invite-signed-in'), current)
    $('invite-inapp').hidden = !inAppBrowser()
    document.title = `${isAdminDoor ? '管理者の登録' : '会員登録'}｜めぐるマネーサロン`
    show('invite-card')
    $(name ? 'invite-email' : 'invite-name').focus()
  }

  on('invite-form', 'submit', (event) => {
    event.preventDefault()
    void sendNewAccount({ prefix: 'invite', path: '/api/auth/invite', extra: { code: inviteCode }, to: home })
  })

  // ─── パスワードの再設定 ───

  let reset = null

  function openReset(code, link) {
    reset = { code, loginId: auth.normalizeLoginId(link.loginId) }
    $('reset-name').textContent = String(link.name || '')
    $('reset-id').value = reset.loginId
    document.title = 'パスワードの再設定｜めぐるマネーサロン'
    show('reset-card')
    $('reset-password').focus()
  }

  on('reset-form', 'submit', async (event) => {
    event.preventDefault()
    if (!reset) return
    const form = event.currentTarget
    const errorNode = $('reset-error')
    const password = $('reset-password')
    const password2 = $('reset-password2')
    errorNode.textContent = ''
    const problem = auth.passwordProblem(password.value, password2.value)
    if (problem) return ui.invalid(problem.includes('確認') ? password2 : password, errorNode, problem)
    const state = ui.busy($('reset-button'), '確認しています…', form)
    try {
      const key = await auth.deriveKey(reset.loginId, password.value)
      state.set('保存しています…')
      const result = await auth.api('/api/auth/reset', { body: { code: reset.code, key } })
      finish(result, state, { to: home, used: true })
      if (result.verify) ui.toast('新しいパスワードを保存しました。')
    } catch (error) {
      state.done()
      errorNode.textContent = error.message
    }
  })

  // ─── 読み込み ───

  function linkProblem(message) {
    $('link-problem-text').textContent = message
    show('link-problem')
  }

  function unavailable(message) {
    $('unavailable-text').textContent = message
    show('unavailable-card')
  }

  for (const id of ['unavailable-retry', 'setup-guide-retry']) on(id, 'click', () => window.location.reload())

  async function session() {
    try {
      const status = await auth.api('/api/auth/session')
      // まだ2段階認証を使っていないあいだは、確認コードが届くと思わせない
      if (!status.twoStep) for (const note of document.querySelectorAll('[id$="-email-note"]')) note.textContent = '2段階認証が始まったあとに、確認コードを受け取るアドレスです'
      return status
    } catch (error) {
      return { error }
    }
  }

  async function start() {
    const code = (params.get('invite') || params.get('reset') || '').trim()

    if (code && !isRegister) {
      // リンクから開いたとき。ログイン中かどうか（切り替わる案内のため）も一緒に調べる
      const [status, link] = await Promise.all([
        session(),
        auth.api('/api/auth/link', { body: { code } }).catch((error) => ({ error })),
      ])
      if (link.error) return linkProblem(link.error.message)
      return openLink(code, link, status.error ? null : status[realm])
    }

    const status = await session()
    if (status.error && status.error.status === 503) return unavailable(status.error.message)

    if (isRegister) {
      if (status.error) {
        show('register-card', 'signin-card')
        $('register-error').textContent = status.error.message
        return
      }
      if (!status.signupOpen) return show('closed-card', 'signin-card')
      noteSwitch($('register-signed-in'), status.member)
      return show('register-card', 'signin-card')
    }

    if (status.error) {
      // 状態が分からなくても、ログインはできるようにしておく
      show('login-card', 'code-card')
      $('login-error').textContent = status.error.message
      return
    }
    // すでにこの入口でログインしている（初期設定の案内を開いたとき以外は、元のページへ）
    if (status[realm] && !params.has('setup')) return go(next || home)
    if (status.hasAdmin === false) {
      // まだだれも登録していない。最初の管理者の登録だけを出す
      if (!isAdminDoor) return show('no-admin-card')
      show(status.setupAvailable ? 'setup-card' : 'setup-guide')
      if (status.setupAvailable) $('setup-code').focus()
      return
    }
    if (!isAdminDoor && status.admin) {
      // 管理者ログインだけが残っている。サイトはそのまま見られる
      const note = $('login-other')
      note.replaceChildren(
        `このブラウザは、管理者（${status.admin.name}さん）としてログインしたままです。`,
        ui.el('a', { href: next || '/' }, '管理者のままサイトを見る'),
      )
      note.hidden = false
    }
    show('login-card', 'code-card', status.signupOpen ? 'signup-card' : '')
    $('login-id').focus()
  }

  void start()
})()
