// 会員ログインの画面。
//   ・登録済みの端末：「Face ID・指紋でログイン」
//   ・はじめての方：招待コード → この端末を登録（パスキーを作る）
//   ・新しい端末：会員情報の画面で出した「端末追加コード」→ この端末を登録
//   ・最初の管理者：Cloudflare に設定した ADMIN_SETUP_CODE → お名前 → この端末を登録
(() => {
  'use strict'

  const passkey = window.MeguruPasskey
  const $ = (id) => document.getElementById(id)
  const params = new URLSearchParams(window.location.search)
  const next = passkey.safeNext(params.get('next'))

  const loginButton = $('login-button')
  const loginError = $('login-error')
  const codeForm = $('code-form')
  const codeInput = $('code-input')
  const codeButton = $('code-button')
  const registerStep = $('register-step')
  const registerLead = $('register-lead')
  const nameField = $('name-field')
  const nameInput = $('name-input')
  const registerButton = $('register-button')
  const registerError = $('register-error')
  const notice = $('browser-notice')

  let pending = null // 確認済みのコード { code, kind, name }

  function busy(button, isBusy, label) {
    button.disabled = isBusy
    const text = button.querySelector('span') || button
    if (isBusy) {
      button.dataset.label = text.textContent
      text.textContent = label
    } else if (button.dataset.label) {
      text.textContent = button.dataset.label
    }
  }

  const finish = () => window.location.replace(next)

  if (!passkey.supported()) {
    notice.textContent = 'このブラウザでは、Face ID・指紋でのログインを使えません。Safari または Chrome で開いてください。'
    notice.hidden = false
    loginButton.disabled = true
    codeButton.disabled = true
  } else if (passkey.inAppBrowser()) {
    notice.textContent = 'LINE などアプリの中で開いた画面では、ログインできないことがあります。うまくいかないときは、メニューから「ブラウザで開く」を選んでください。'
    notice.hidden = false
  }

  loginButton.addEventListener('click', async () => {
    loginError.textContent = ''
    busy(loginButton, true, '確認しています…')
    try {
      await passkey.login()
      finish()
    } catch (error) {
      loginError.textContent = passkey.errorMessage(error)
      busy(loginButton, false)
    }
  })

  function showStep(result) {
    pending = result
    codeForm.hidden = true
    registerStep.hidden = false
    nameField.hidden = result.kind !== 'setup'
    registerLead.replaceChildren()
    if (result.kind === 'setup') {
      registerLead.textContent = '最初の管理者として、この端末を登録します。'
      nameInput.focus()
    } else {
      const name = document.createElement('b')
      name.textContent = result.name
      registerLead.append(name, result.kind === 'device' ? 'さんの新しい端末として登録します。' : 'さんとして、この端末を登録します。')
      registerButton.focus()
    }
  }

  function resetStep() {
    pending = null
    registerStep.hidden = true
    codeForm.hidden = false
    registerError.textContent = ''
    codeInput.focus()
  }

  async function checkCode() {
    const code = codeInput.value.trim()
    registerError.textContent = ''
    if (!code) {
      registerError.textContent = '招待コードを入力してください。'
      codeInput.focus()
      return
    }
    busy(codeButton, true, '確認しています…')
    try {
      const result = await passkey.api('/api/auth/code/check', { body: { code } })
      showStep({ code, kind: result.kind, name: result.name })
    } catch (error) {
      registerError.textContent = passkey.errorMessage(error)
    } finally {
      busy(codeButton, false)
    }
  }

  codeForm.addEventListener('submit', (event) => {
    event.preventDefault()
    void checkCode()
  })

  $('register-back').addEventListener('click', resetStep)

  registerButton.addEventListener('click', async () => {
    if (!pending) return
    registerError.textContent = ''
    const name = nameInput.value.trim()
    if (pending.kind === 'setup' && !name) {
      registerError.textContent = 'お名前を入力してください。'
      nameInput.focus()
      return
    }
    busy(registerButton, true, '登録しています…')
    try {
      await passkey.register(pending.code, name)
      finish()
    } catch (error) {
      registerError.textContent = passkey.errorMessage(error)
      busy(registerButton, false)
    }
  })

  // 招待リンク（/login/?code=XXXX-XXXX-XXXX）から開いたときは、コードを入れて確認まで進める
  const linked = params.get('code')
  if (linked && passkey.supported()) {
    codeInput.value = linked
    void checkCode()
  }
})()
