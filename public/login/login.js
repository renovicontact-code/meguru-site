// ログインの画面（/login/。ログインしていなくても開ける）。
//   ・ふだん … ログインIDとパスワードでログイン → 元のページ（?next=）か、すみか（/）へ
//   ・?invite=コード … 管理者から届いた招待リンク。お名前・ログインID・パスワードを決めて会員になる
//   ・?reset=コード … パスワード再設定リンク。新しいパスワードを決める（ほかの端末はログアウトになる）
//   ・管理者がまだいないとき … 初期設定コード（Cloudflare に設定した ADMIN_SETUP_CODE）で最初の管理者を登録する
// パスワードはこの端末で「鍵」に変えてから送る（password.js の deriveKey）。パスワードそのものは送らない。
(() => {
  'use strict'

  const auth = window.MeguruAuth
  const ui = auth.ui
  const $ = (id) => document.getElementById(id)
  const params = new URLSearchParams(window.location.search)
  const next = auth.safeNext(params.get('next') || '')
  const cards = ['loading-card', 'unavailable-card', 'setup-card', 'setup-guide', 'login-card', 'code-card', 'invite-card', 'reset-card', 'link-problem']

  // 表示するカードだけを出す
  function show(...ids) {
    for (const id of cards) $(id).hidden = !ids.includes(id)
  }

  const go = (path) => window.location.replace(path)
  // ログアウトしたあと・ログインが切れたあとは、ホーム画面のアイコンの「今日の問い」の印を消す（src/lib/daily-reminder.ts）
  try { navigator.clearAppBadge?.().catch(() => {}) } catch { /* 印に対応していないブラウザでは何もしない */ }
  // LINE・Instagram・Facebook などアプリの中のブラウザ（ログインの状態が Safari・Chrome と別になる）
  const inAppBrowser = () => /\bLine\/|FBAN|FBAV|Instagram|MicroMessenger|KAKAOTALK/i.test(navigator.userAgent)

  ui.setupPasswordToggles(document)

  // ログインIDは、入力欄を離れたときに小文字・空白なしにそろえて見せる（実際に使うIDと同じ形にする）
  for (const id of ['login-id', 'setup-id', 'invite-id']) {
    const input = $(id)
    input.addEventListener('blur', () => { input.value = auth.normalizeLoginId(input.value) })
  }

  // ─── 新しいアカウントの入力の確認（初期設定・招待） ───

  function checkNewAccount(fields, errorNode) {
    const name = fields.name.value.trim()
    const loginId = auth.normalizeLoginId(fields.id.value)
    fields.id.value = loginId
    if (!name) return ui.invalid(fields.name, errorNode, 'お名前を入力してください。')
    if (Array.from(name).length > 40) return ui.invalid(fields.name, errorNode, 'お名前は40文字以内で入力してください。')
    if (!loginId) return ui.invalid(fields.id, errorNode, 'ログインIDを入力してください。')
    if (!auth.validLoginId(loginId)) return ui.invalid(fields.id, errorNode, `ログインIDは${auth.LOGIN_ID_RULE}で入力してください（最初の1文字は英数字です）。`)
    const problem = auth.passwordProblem(fields.password.value, fields.password2.value)
    if (problem) return ui.invalid(problem.includes('確認') ? fields.password2 : fields.password, errorNode, problem)
    return { name, loginId, password: fields.password.value }
  }

  // 登録・ログインのあとの失敗の見せ方。ログインIDが使われているときは、ID の欄へ
  function showFailure(error, errorNode, fields) {
    errorNode.textContent = error.message
    if (error.status === 409 && fields && fields.id) {
      fields.id.setAttribute('aria-invalid', 'true')
      fields.id.focus()
      fields.id.select()
    }
  }

  // ─── ふだんのログイン ───

  $('login-form').addEventListener('submit', async (event) => {
    event.preventDefault()
    const form = event.currentTarget
    const errorNode = $('login-error')
    const idInput = $('login-id')
    const passwordInput = $('login-password')
    errorNode.textContent = ''
    const loginId = auth.normalizeLoginId(idInput.value)
    idInput.value = loginId
    const password = passwordInput.value
    if (!loginId) return ui.invalid(idInput, errorNode, 'ログインIDを入力してください。')
    if (!password) return ui.invalid(passwordInput, errorNode, 'パスワードを入力してください。')
    const state = ui.busy($('login-button'), '確認しています…', form)
    try {
      const key = await auth.deriveKey(loginId, password)
      await auth.api('/api/auth/login', { body: { loginId, key } })
      state.set('移動しています…')
      go(next || '/')
    } catch (error) {
      state.done()
      errorNode.textContent = error.message
      passwordInput.focus()
      passwordInput.select()
    }
  })

  // ─── 最初の管理者の登録 ───

  const setupFields = { code: $('setup-code'), name: $('setup-name'), id: $('setup-id'), password: $('setup-password'), password2: $('setup-password2') }
  $('setup-form').addEventListener('submit', async (event) => {
    event.preventDefault()
    const form = event.currentTarget
    const errorNode = $('setup-error')
    errorNode.textContent = ''
    const setupCode = setupFields.code.value.trim()
    if (!setupCode) return ui.invalid(setupFields.code, errorNode, '初期設定コードを入力してください。')
    const input = checkNewAccount(setupFields, errorNode)
    if (!input) return
    const state = ui.busy($('setup-button'), '確認しています…', form)
    try {
      const key = await auth.deriveKey(input.loginId, input.password)
      state.set('登録しています…')
      await auth.api('/api/auth/setup', { body: { setupCode, name: input.name, loginId: input.loginId, key } })
      state.set('移動しています…')
      // 最初の管理者は、続けて会員を招待することが多いので会員管理へ
      go(next || '/admin/')
    } catch (error) {
      state.done()
      if (error.status === 403 && /初期設定コード/.test(error.message)) {
        ui.invalid(setupFields.code, errorNode, error.message)
        setupFields.code.select()
      } else {
        showFailure(error, errorNode, setupFields)
      }
    }
  })

  // ─── 招待・再設定のコード ───

  // コードを確かめ、招待なら登録の画面、再設定なら新しいパスワードの画面を出す
  function openLink(code, link, signedInMember) {
    if (link.kind === 'reset') return openReset(code, link)
    return openInvite(code, link, signedInMember)
  }

  function linkUrl(kind, code) {
    const query = new URLSearchParams()
    query.set(kind, code)
    return `/login/?${query.toString()}`
  }

  $('code-form').addEventListener('submit', async (event) => {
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
      try { window.history.replaceState(null, '', linkUrl(link.kind === 'reset' ? 'reset' : 'invite', code)) } catch (error) { /* そのままでも登録できる */ }
      openLink(code, link, null)
    } catch (error) {
      state.done()
      ui.invalid(input, errorNode, error.message)
    }
  })

  // ─── 招待から登録 ───

  let inviteCode = ''
  const inviteFields = { name: $('invite-name'), id: $('invite-id'), password: $('invite-password'), password2: $('invite-password2') }

  function openInvite(code, link, signedInMember) {
    inviteCode = code
    const name = String(link.name || '')
    $('invite-greeting-name').textContent = name || '新しい会員'
    $('invite-role').textContent = link.role === 'admin' ? '管理者' : '一般'
    $('invite-role').className = `member-badge${link.role === 'admin' ? '' : ' is-sky'}`
    inviteFields.name.value = name
    const signedIn = $('invite-signed-in')
    if (signedInMember) {
      signedIn.textContent = `いま${signedInMember.name}さんとしてログインしています。この招待で登録すると、この端末は新しいアカウントでのログインに切り替わります。`
      signedIn.hidden = false
    } else {
      signedIn.hidden = true
    }
    $('invite-inapp').hidden = !inAppBrowser()
    document.title = '会員登録｜めぐるマネーサロン'
    show('invite-card')
    ;(name ? inviteFields.id : inviteFields.name).focus()
  }

  $('invite-form').addEventListener('submit', async (event) => {
    event.preventDefault()
    const form = event.currentTarget
    const errorNode = $('invite-error')
    errorNode.textContent = ''
    const input = checkNewAccount(inviteFields, errorNode)
    if (!input) return
    const state = ui.busy($('invite-button'), '確認しています…', form)
    try {
      const key = await auth.deriveKey(input.loginId, input.password)
      state.set('登録しています…')
      await auth.api('/api/auth/invite', { body: { code: inviteCode, name: input.name, loginId: input.loginId, key } })
      state.set('移動しています…')
      go('/')
    } catch (error) {
      state.done()
      showFailure(error, errorNode, inviteFields)
    }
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

  $('reset-form').addEventListener('submit', async (event) => {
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
      await auth.api('/api/auth/reset', { body: { code: reset.code, key } })
      state.set('移動しています…')
      go('/')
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

  for (const id of ['unavailable-retry', 'setup-guide-retry']) $(id).addEventListener('click', () => window.location.reload())

  async function session() {
    try {
      return await auth.api('/api/auth/session')
    } catch (error) {
      return { error }
    }
  }

  async function start() {
    const inviteParam = params.get('invite')
    const resetParam = params.get('reset')
    const code = (inviteParam || resetParam || '').trim()

    if (code) {
      // リンクから開いたとき。ログイン中かどうか（切り替わる案内のため）も一緒に調べる
      const [status, link] = await Promise.all([
        session(),
        auth.api('/api/auth/link', { body: { code } }).catch((error) => ({ error })),
      ])
      if (link.error) return linkProblem(link.error.message)
      return openLink(code, link, status && !status.error ? status.member : null)
    }

    const status = await session()
    if (status.error) {
      if (status.error.status === 503) return unavailable(status.error.message)
      // 状態が分からなくても、ログインはできるようにしておく
      show('login-card', 'code-card')
      $('login-error').textContent = status.error.message
      return
    }
    // すでにログインしている（初期設定の案内を開いたとき以外は、元のページへ）
    if (status.member && !params.has('setup')) return go(next || '/')
    if (status.hasAdmin === false) {
      // まだだれも登録していない。最初の管理者の登録だけを出す
      if (status.setupAvailable) {
        show('setup-card')
        setupFields.code.focus()
      } else {
        show('setup-guide')
      }
      return
    }
    show('login-card', 'code-card')
    if (!params.has('setup')) $('login-id').focus()
  }

  void start()
})()
