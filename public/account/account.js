// 会員情報の画面。
//   ・会員本人：登録している端末の確認・削除、別の端末の追加（端末追加コード）、ログアウト
//   ・管理者：招待コードの発行・取り消し、会員の利用停止・再開、端末をなくした会員への端末追加コード
(() => {
  'use strict'

  const passkey = window.MeguruPasskey
  const $ = (id) => document.getElementById(id)
  const pageError = $('page-error')
  let account = null
  let overview = null

  const dateFormat = new Intl.DateTimeFormat('ja-JP', { month: 'numeric', day: 'numeric' })
  const fullDateFormat = new Intl.DateTimeFormat('ja-JP', { year: 'numeric', month: 'numeric', day: 'numeric' })
  const timeFormat = new Intl.DateTimeFormat('ja-JP', { hour: 'numeric', minute: '2-digit' })
  function day(value) {
    if (!value) return ''
    const date = new Date(value)
    return date.getFullYear() === new Date().getFullYear() ? dateFormat.format(date) : fullDateFormat.format(date)
  }

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag)
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue
      if (key === 'className') node.className = value
      else if (key === 'onClick') node.addEventListener('click', value)
      else node.setAttribute(key, value === true ? '' : String(value))
    }
    for (const child of children.flat()) if (child !== null && child !== undefined && child !== false) node.append(child)
    return node
  }

  const badge = (text, tone = '') => el('span', { className: `member-badge${tone ? ` is-${tone}` : ''}` }, text)
  const smallButton = (text, onClick, extra = '') => el('button', { type: 'button', className: `member-secondary member-small${extra ? ` ${extra}` : ''}`, onClick }, text)

  async function copyText(text, button) {
    try {
      await navigator.clipboard.writeText(text)
      const label = button.textContent
      button.textContent = 'コピーしました'
      setTimeout(() => { button.textContent = label }, 1800)
    } catch {
      window.prompt('コピーしてお使いください', text)
    }
  }

  // 発行したコードの表示（コードは、このときだけ表示される）
  function codeBox(result, message) {
    const copyLink = el('button', { type: 'button', className: 'member-secondary member-small' }, 'リンクをコピー')
    const copyCode = el('button', { type: 'button', className: 'member-secondary member-small' }, 'コードをコピー')
    copyLink.addEventListener('click', () => copyText(result.url, copyLink))
    copyCode.addEventListener('click', () => copyText(result.code, copyCode))
    return el('div', { className: 'member-code', role: 'status' },
      el('p', { className: 'member-code-value' }, result.code),
      el('p', { className: 'member-hint' }, message),
      el('div', { className: 'member-code-actions' }, copyLink, copyCode))
  }

  function untilText(expiresAt) {
    const date = new Date(expiresAt)
    const sameDay = date.toDateString() === new Date().toDateString()
    return sameDay ? `${timeFormat.format(date)}まで` : `${day(expiresAt)} ${timeFormat.format(date)}まで`
  }

  // ─── 本人 ───

  function renderAccount() {
    $('me-name').textContent = account.name
    $('me-admin').hidden = !account.isAdmin
    const list = $('device-list')
    const many = account.credentials.length > 1
    list.replaceChildren(...account.credentials.map((item) => el('li', {},
      el('div', { className: 'member-item-main' },
        el('span', { className: 'member-item-title' }, item.label || '端末', item.current ? badge('この端末', 'ok') : null),
        el('span', { className: 'member-item-meta' }, `登録 ${day(item.createdAt)}${item.lastUsedAt ? `・最後の利用 ${day(item.lastUsedAt)}` : ''}`)),
      many ? el('div', { className: 'member-item-actions' }, smallButton('削除', () => removeDevice(item), 'member-danger')) : null)))
  }

  async function loadAccount() {
    try {
      const data = await passkey.api('/api/account', { method: 'GET' })
      account = data.account
      renderAccount()
      if (account.isAdmin) {
        $('admin').hidden = false
        await loadOverview()
      }
    } catch (error) {
      if (error.status === 401) {
        window.location.replace(`/login/?next=${encodeURIComponent('/account/')}`)
        return
      }
      pageError.textContent = passkey.errorMessage(error)
    }
  }

  async function removeDevice(item) {
    if (!window.confirm(`「${item.label || '端末'}」を削除しますか？\nこの端末のパスキーでは、ログインできなくなります。`)) return
    pageError.textContent = ''
    try {
      await passkey.api(`/api/account/credentials/${encodeURIComponent(item.id)}`, { method: 'DELETE' })
      if (item.current) {
        window.location.replace('/login/')
        return
      }
      await loadAccount()
    } catch (error) {
      pageError.textContent = passkey.errorMessage(error)
    }
  }

  $('device-code-button').addEventListener('click', async (event) => {
    const button = event.currentTarget
    button.disabled = true
    pageError.textContent = ''
    try {
      const result = await passkey.api('/api/account/device-code')
      $('device-code').replaceChildren(codeBox(result, `${untilText(result.expiresAt)}有効です。追加したい端末でこのリンクを開くか、ログイン画面の「招待コード」にこのコードを入れてください。`))
    } catch (error) {
      pageError.textContent = passkey.errorMessage(error)
    } finally {
      button.disabled = false
    }
  })

  $('logout-button').addEventListener('click', async (event) => {
    event.currentTarget.disabled = true
    try { await passkey.api('/api/auth/logout') } catch { /* クッキーが残っていても、ログイン画面へ移る */ }
    window.location.replace('/login/')
  })

  // ─── 管理者 ───

  function inviteStatus(item) {
    if (item.usedAt) return badge(`使用済み ${day(item.usedAt)}`, 'ok')
    if (item.revokedAt) return badge('取り消し済み', 'muted')
    if (item.expiresAt < Date.now()) return badge('期限切れ', 'muted')
    return badge(`未使用・${day(item.expiresAt)}まで`)
  }

  function renderOverview() {
    const me = overview.me
    $('member-list').replaceChildren(...overview.members.map((member) => {
      const actions = []
      if (!member.disabled) actions.push(smallButton('端末追加コード', () => recoveryCode(member)))
      if (member.id !== me) {
        if (!member.disabled) actions.push(smallButton(member.isAdmin ? '管理者を外す' : '管理者にする', () => updateMember(member, { isAdmin: !member.isAdmin }, member.isAdmin ? `${member.name}さんを管理者から外しますか？` : `${member.name}さんを管理者にしますか？\n招待コードの発行や、会員の利用停止ができるようになります。`)))
        actions.push(member.disabled
          ? smallButton('利用を再開する', () => updateMember(member, { disabled: false }))
          : smallButton('利用を止める', () => updateMember(member, { disabled: true }, `${member.name}さんの利用を止めますか？\nログイン中の端末も、数分以内にログアウトされます。`), 'member-danger'))
      }
      return el('li', {},
        el('div', { className: 'member-item-main' },
          el('span', { className: 'member-item-title' }, `${member.name}`, member.id === me ? badge('あなた', 'ok') : null, member.isAdmin ? badge('管理者') : null, member.disabled ? badge('停止中', 'off') : null),
          el('span', { className: 'member-item-meta' }, `端末 ${member.devices}台・登録 ${day(member.createdAt)}${member.lastLoginAt ? `・最終ログイン ${day(member.lastLoginAt)}` : ''}`)),
        el('div', { className: 'member-item-actions' }, actions))
    }))
    $('invite-list').replaceChildren(...overview.invites.map((item) => {
      const usable = !item.usedAt && !item.revokedAt && item.expiresAt >= Date.now()
      return el('li', {},
        el('div', { className: 'member-item-main' },
          el('span', { className: 'member-item-title' }, `${item.name}さん`, inviteStatus(item)),
          el('span', { className: 'member-item-meta' }, `${item.kind === 'device' ? '端末追加コード' : '招待コード'}（…${item.hint}）・発行 ${day(item.createdAt)}`)),
        usable ? el('div', { className: 'member-item-actions' }, smallButton('取り消す', () => revokeInvite(item), 'member-danger')) : null)
    }))
  }

  async function loadOverview() {
    try {
      overview = await passkey.api('/api/admin/overview', { method: 'GET' })
      renderOverview()
    } catch (error) {
      $('members-error').textContent = passkey.errorMessage(error)
    }
  }

  async function updateMember(member, changes, question) {
    if (question && !window.confirm(question)) return
    $('members-error').textContent = ''
    try {
      await passkey.api(`/api/admin/members/${encodeURIComponent(member.id)}`, { method: 'PATCH', body: changes })
      await loadOverview()
    } catch (error) {
      $('members-error').textContent = passkey.errorMessage(error)
    }
  }

  async function recoveryCode(member) {
    if (!window.confirm(`${member.name}さんの新しい端末用のコードを発行しますか？\n端末をなくしたときや、機種変更でログインできなくなったときに使います。`)) return
    $('members-error').textContent = ''
    try {
      const result = await passkey.api(`/api/admin/members/${encodeURIComponent(member.id)}/device-code`)
      $('recovery-code').replaceChildren(codeBox(result, `${member.name}さんの新しい端末用です（${untilText(result.expiresAt)}有効）。その端末でリンクを開いてもらってください。`))
      await loadOverview()
    } catch (error) {
      $('members-error').textContent = passkey.errorMessage(error)
    }
  }

  async function revokeInvite(item) {
    if (!window.confirm(`${item.name}さんのコード（…${item.hint}）を取り消しますか？`)) return
    try {
      await passkey.api(`/api/admin/invites/${encodeURIComponent(item.id)}`, { method: 'DELETE' })
      await loadOverview()
    } catch (error) {
      $('members-error').textContent = passkey.errorMessage(error)
    }
  }

  $('invite-form').addEventListener('submit', async (event) => {
    event.preventDefault()
    const name = $('invite-name').value.trim()
    const errorText = $('invite-error')
    errorText.textContent = ''
    if (!name) {
      errorText.textContent = 'お名前を入力してください。'
      $('invite-name').focus()
      return
    }
    const button = $('invite-button')
    button.disabled = true
    try {
      const result = await passkey.api('/api/admin/invites', { body: { name, days: Number($('invite-days').value) } })
      $('invite-code').replaceChildren(codeBox(result, `${name}さんに、このリンクかコードを送ってください（${untilText(result.expiresAt)}有効・1回だけ使えます）。コードはこの画面を閉じると、もう表示されません。`))
      $('invite-name').value = ''
      await loadOverview()
    } catch (error) {
      errorText.textContent = passkey.errorMessage(error)
    } finally {
      button.disabled = false
    }
  })

  void loadAccount()
})()
