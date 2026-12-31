// アカウントの画面（/account/。ログインした会員だけ。Worker がほかのページと同じく会員情報を埋め込む）。
//   ・お名前の変更、ログインID・種類・登録日の確認
//   ・パスワードの変更（今のパスワードと新しいパスワードを、どちらもこの端末で「鍵」に変えて送る）
//   ・ログイン中の端末の一覧と「ほかの端末からログアウト」
//   ・ログアウト（account-sync.js の MeguruAccount.logout。未送信の記録を送り、この端末の記録を消す）
(() => {
  'use strict'

  const auth = window.MeguruAuth
  const ui = auth.ui
  const el = ui.el
  const $ = (id) => document.getElementById(id)
  const account = window.MeguruAccount || null
  let me = null

  // 管理者ログインで見ていた人は、管理者ログインの画面へ
  const door = () => ((me || (account && account.member) || {}).role === 'admin' ? '/admin/login/' : '/login/')
  const goLogin = () => window.location.replace(`${door()}?next=${encodeURIComponent('/account/')}`)
  const roleLabel = (role) => (role === 'admin' ? '管理者' : '一般')
  const initial = (name) => Array.from(String(name || '').trim())[0] || '?'

  ui.setupPasswordToggles(document)

  // ログインが切れたらログイン画面へ。ほかの失敗は画面の上に出す
  function failed(error, node) {
    if (error.status === 401) {
      goLogin()
      return
    }
    const target = node || $('page-error')
    target.textContent = error.message
  }

  // ─── 表示 ───

  function renderMe(data) {
    me = data
    $('me-name').textContent = me.name
    $('me-initial').textContent = initial(me.name)
    $('me-login-short').textContent = `ID: ${me.loginId}`
    $('me-login').textContent = me.loginId
    const role = $('me-role')
    role.textContent = roleLabel(me.role)
    role.className = `member-badge${me.role === 'admin' ? '' : ' is-sky'}`
    role.hidden = false
    $('me-role-text').textContent = me.role === 'admin' ? '管理者（会員管理・全体管理を使えます）' : '一般'
    $('me-created').textContent = me.createdAt ? ui.day(me.createdAt, true) : '―'
    $('me-email').textContent = me.email ? `${me.email}${me.emailVerified ? '（確認済み）' : ''}` : '未登録'
    $('admin-link').hidden = me.role !== 'admin'
    $('password-username').value = me.loginId
    const input = $('name-input')
    if (document.activeElement !== input) input.value = me.name
    updateNameButton()
  }

  function renderSessions(sessions) {
    const list = $('session-list')
    list.removeAttribute('aria-busy')
    const items = Array.isArray(sessions) ? sessions : []
    if (!items.length) {
      list.replaceChildren(el('li', { className: 'member-empty' }, 'ログイン中の端末はありません。'))
    } else {
      list.replaceChildren(...items.map((item) => el('li', {},
        el('div', { className: 'member-device' },
          ui.icon('device'),
          el('div', { className: 'member-item-main' },
            el('span', { className: 'member-item-title' }, item.ua || '不明な端末', item.current ? el('span', { className: 'member-badge is-ok' }, 'この端末') : null),
            el('span', { className: 'member-item-meta' },
              `最近の利用 ${item.current ? '今' : ui.relative(item.lastSeenAt)}・ログイン ${ui.day(item.createdAt)}`))))))
    }
    $('others-button').disabled = items.filter((item) => !item.current).length === 0
  }

  async function load() {
    try {
      const data = await auth.api('/api/account')
      $('page-error').textContent = ''
      renderMe(data.me)
      renderSessions(data.sessions)
    } catch (error) {
      failed(error)
    }
  }

  // 埋め込まれた会員情報で先に表示しておく（通信を待たずに名前が出る）
  if (account && account.member) {
    $('me-name').textContent = account.member.name
    $('me-initial').textContent = initial(account.member.name)
    $('me-login-short').textContent = `ID: ${account.member.loginId}`
    $('admin-link').hidden = !account.isAdmin
  }

  // ─── お名前 ───

  function updateNameButton() {
    const value = $('name-input').value.trim()
    $('name-button').disabled = !me || !value || value === me.name
  }
  $('name-input').addEventListener('input', () => {
    $('name-error').textContent = ''
    updateNameButton()
  })

  $('name-form').addEventListener('submit', async (event) => {
    event.preventDefault()
    const input = $('name-input')
    const errorNode = $('name-error')
    errorNode.textContent = ''
    const name = input.value.trim()
    if (!name) return ui.invalid(input, errorNode, 'お名前を入力してください。')
    if (Array.from(name).length > 40) return ui.invalid(input, errorNode, 'お名前は40文字以内で入力してください。')
    if (me && name === me.name) return
    const state = ui.busy($('name-button'), '保存中…')
    try {
      const data = await auth.api('/api/account', { method: 'PATCH', body: { name } })
      state.done()
      input.value = data.me.name
      renderMe(data.me)
      ui.toast('お名前を保存しました。')
    } catch (error) {
      state.done()
      updateNameButton()
      failed(error, errorNode)
    }
  })

  // ─── パスワードの変更 ───

  $('password-form').addEventListener('submit', async (event) => {
    event.preventDefault()
    if (!me) return
    const form = event.currentTarget
    const errorNode = $('password-error')
    const success = $('password-success')
    const current = $('current-password')
    const next = $('new-password')
    const next2 = $('new-password2')
    errorNode.textContent = ''
    success.textContent = ''
    if (!current.value) return ui.invalid(current, errorNode, '今のパスワードを入力してください。')
    const problem = auth.passwordProblem(next.value, next2.value)
    if (problem) return ui.invalid(problem.includes('確認') ? next2 : next, errorNode, problem)
    if (next.value === current.value) return ui.invalid(next, errorNode, '今と同じパスワードです。新しいパスワードを入力してください。')
    const state = ui.busy($('password-button'), '確認しています…', form)
    try {
      // 2 つの鍵を同時に作る（どちらも同じログインIDを salt に使う）
      const [currentKey, newKey] = await Promise.all([auth.deriveKey(me.loginId, current.value), auth.deriveKey(me.loginId, next.value)])
      state.set('変更しています…')
      await auth.api('/api/account/password', { body: { currentKey, newKey } })
      state.done()
      form.reset()
      $('password-username').value = me.loginId
      success.textContent = '変更しました。ほかの端末ではログインし直しになります。'
      ui.toast('パスワードを変更しました。')
      await load()
    } catch (error) {
      state.done()
      if (error.status === 400 && error.message.includes('今のパスワード')) {
        ui.invalid(current, errorNode, error.message)
        current.select()
      } else {
        failed(error, errorNode)
      }
    }
  })

  // ─── ほかの端末からログアウト ───

  $('others-button').addEventListener('click', async (event) => {
    const button = event.currentTarget
    const ok = await ui.confirmDialog({
      title: 'ほかの端末からログアウトしますか？',
      message: 'この端末以外は、すべてログアウトします。ほかの端末で使うときは、もう一度ログインしてください。',
      confirmLabel: 'ログアウトする',
    })
    if (!ok) return
    const state = ui.busy(button, 'ログアウトしています…')
    try {
      await auth.api('/api/account/logout-others', { body: {} })
      state.done()
      ui.toast('ほかの端末からログアウトしました。')
      await load()
    } catch (error) {
      state.done()
      failed(error)
      ui.toast(error.message, 'error')
    }
  })

  // ─── ログアウト ───

  $('logout-button').addEventListener('click', async (event) => {
    const button = event.currentTarget
    const state = ui.busy(button, 'ログアウトしています…')
    if (account && typeof account.logout === 'function') {
      // サーバーでログアウトできなかったときは、この端末の記録を消さずに知らせる（もう一度押せるように戻す）
      try { await account.logout() } catch (error) {
        state.done()
        ui.toast(error && error.message ? error.message : 'ログアウトできませんでした。もう一度お試しください。', 'error')
      }
      return
    }
    // 会員情報の埋め込みがない場合（ふつうは起きない）
    try { await auth.api('/api/auth/logout', { body: {} }) } catch (error) { /* クッキーが残っていても、ログイン画面へ移る */ }
    window.location.replace(door())
  })

  // ほかのタブでログアウトした・ログインが切れたとき（account-sync.js から）
  window.addEventListener('meguru:account-signed-out', () => {
    $('page-error').textContent = 'ログインが切れました。もう一度ログインしてください。'
  })

  void load()
})()
