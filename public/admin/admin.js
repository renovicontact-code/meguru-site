// 会員管理の画面（/admin/。管理者だけ。一般の会員は Worker がすみかへ戻す）。
//   1. 会員を招待する … 招待リンク（1回だけ使える）を作り、本人に送ってもらう
//   2. 会員一覧 … 種類・状態での絞り込みと検索。各会員の進み具合（account-sync.js が送る要約）と操作
//      （管理者にする・利用を止める・パスワード再設定リンク・進み具合のリセット・削除）
//   3. 発行したリンク … まだ使われていないリンクの取り消しと、使い終わったものの記録
// 操作のたびに一覧を読み直す（/api/admin/overview）。画面の文字はすべて textContent で入れる（ui.el）。
(() => {
  'use strict'

  const auth = window.MeguruAuth
  const ui = auth.ui
  const el = ui.el
  const $ = (id) => document.getElementById(id)

  const HOUR = 60 * 60 * 1000
  const SCENES = [2, 3, 4, 5, 6, 7, 8, 9, 10]
  // 四つの資産（public/meguru/video-site.js の ASSETS と同じ色）
  const ASSETS = [
    { id: 'financial', label: '金融', color: '#dfc58b' },
    { id: 'human', label: '人的', color: '#8bddbb' },
    { id: 'relationship', label: '関係', color: '#86d8ff' },
    { id: 'experience', label: '経験', color: '#b2aef0' },
  ]
  const ASSET_IDS = ASSETS.map((asset) => asset.id)
  // エコーの成長段階（src/lib/echo.ts の ECHO_GROWTH_STAGES。0 は卵より前）
  const STAGE_NAMES = { 1: '幼児期', 2: '反抗期', 3: '思春期' }

  const state = {
    overview: null,
    filter: 'all',
    query: '',
    open: new Set(), // 「くわしく」を開いている会員
    resetLinks: new Map(), // 会員ごとの、いま発行した再設定リンク（コードはこのときだけ見られる）
    keys: new Map(), // 会員ごとの「保存している記録」の内訳（開いたときだけ読む）
    loading: null,
    loadedAt: 0,
  }

  const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
  const roleLabel = (role) => (role === 'admin' ? '管理者' : '一般')
  const initial = (name) => Array.from(String(name || '').trim())[0] || '?'
  const badge = (text, tone) => el('span', { className: `member-badge${tone ? ` is-${tone}` : ''}` }, text)
  const count = (value) => (Number.isFinite(Number(value)) ? Math.max(0, Math.floor(Number(value))) : 0)
  const today = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}` }
  const fold = (value) => String(value || '').normalize('NFKC').toLowerCase()

  // ─── 失敗の扱い ───

  function handleError(error) {
    if (error.status === 401) {
      window.location.replace(`/login/?next=${encodeURIComponent('/admin/')}`)
      return
    }
    if (error.status === 403) $('page-error').textContent = `${error.message}（すみかへ戻ってください）`
    ui.toast(error.message, 'error')
  }

  // ─── 動画の課題 → 資産（/meguru/video-site-data.js） ───

  let catalog = null
  function videoCatalog() {
    if (catalog) return catalog
    const data = window.MEGURU_VIDEO_SITE_DATA
    const taskAsset = new Map()
    const totals = { financial: 0, human: 0, relationship: 0, experience: 0 }
    const ok = isObject(data) && Array.isArray(data.categories) && Array.isArray(data.tasks)
    if (ok) {
      const categoryAsset = new Map()
      for (const category of data.categories) {
        if (isObject(category) && category.id !== null && category.id !== undefined && ASSET_IDS.includes(category.asset)) categoryAsset.set(String(category.id), category.asset)
      }
      for (const task of data.tasks) {
        if (!isObject(task) || task.id === null || task.id === undefined) continue
        const asset = categoryAsset.get(String(task.categoryId))
        if (!asset) continue
        taskAsset.set(String(task.id), asset)
        totals[asset] += 1
      }
    }
    catalog = { ok, taskAsset, totals }
    return catalog
  }

  // ─── 要約の読み方（account-sync.js の summary） ───

  // エコーの段階と、いまの生命力。生命力は src/lib/echo.ts の financialEchoVitalityDecay（public/sw.js の currentVitality）と
  // 同じ計算を、表示するこの時点で行う（端末に保存された値は、トップページを開いたときにしか減らないため）
  function echoStatus(echo, now) {
    if (!isObject(echo)) return null
    const stage = [0, 1, 2, 3].includes(echo.stage) ? echo.stage : 0
    const percent = (value, fallback) => (Number.isFinite(Number(value)) && value !== null ? Math.max(0, Math.min(100, Math.round(Number(value)))) : fallback)
    if (stage > 0) {
      const saved = percent(echo.vitality, 100)
      const last = Date.parse(echo.lastLearningAt || '')
      let vitality = saved
      if (Number.isFinite(last)) {
        const due = Math.floor(Math.max(0, now - last) / HOUR)
        const applied = Math.max(0, Math.floor(Number(echo.appliedDecayHours) || 0))
        vitality = Math.max(0, Math.min(100, saved - Math.max(0, due - applied)))
      }
      return { stage: STAGE_NAMES[stage], vitality }
    }
    if (echo.eggReceived) return { stage: '卵', vitality: null }
    if (echo.dragonCompanion) return { stage: 'ドラゴン', vitality: percent(echo.dragonVitality, 100) }
    return { stage: 'まだ出会っていない', vitality: null }
  }

  // 生命力の帯（public/sw.js の band と同じ区切り）
  function vitalityBand(value) {
    if (value >= 76) return 'normal'
    if (value >= 51) return 'low'
    if (value >= 26) return 'tired'
    return 'curled'
  }

  function vitalityNode(value) {
    return el('span', { className: `member-vital is-${vitalityBand(value)}` }, `生命力${value}%`)
  }

  function scenesDone(summary) {
    const scenes = isObject(summary.scenes) ? summary.scenes : {}
    return SCENES.filter((scene) => scenes[scene] === true || scenes[String(scene)] === true).length
  }

  const activeScene = (summary) => (Number.isInteger(summary.activeScene) && summary.activeScene >= 2 && summary.activeScene <= 10 ? summary.activeScene : null)

  function completedVideos(summary) {
    const videos = isObject(summary.videos) ? summary.videos : {}
    return Array.isArray(videos.completed) ? videos.completed.map(String) : []
  }

  // 一覧のカードに出す 4 つの数字
  function statTiles(summary, now) {
    const pages = isObject(summary.pages) ? summary.pages : {}
    const echo = echoStatus(summary.echo, now)
    const current = activeScene(summary)
    const done = scenesDone(summary)
    const tile = (label, ...value) => el('div', { className: 'member-stat' }, el('dt', {}, label), el('dd', {}, value))
    return el('dl', { className: 'member-stats' },
      tile('物語', current ? [`シーン${current}`, el('small', {}, `（完了 ${done}/9）`)] : `完了 ${done}/9`),
      tile('エコー', echo ? [echo.stage, echo.vitality !== null ? [' ', vitalityNode(echo.vitality)] : null] : '―'),
      // 「初級0・中級0・上級0」が途中で折り返さないよう、段階ごとにまとめる
      tile('学びのページ', el('span', { className: 'member-nowrap' }, `初級${count(pages.beginner)}・`), el('span', { className: 'member-nowrap' }, `中級${count(pages.intermediate)}・`), el('span', { className: 'member-nowrap' }, `上級${count(pages.advanced)}`)),
      tile('動画', `${completedVideos(summary).length}本完了`))
  }

  // ─── 「くわしく」の中身 ───

  function kv(rows) {
    return el('dl', { className: 'member-kv' }, rows.filter(Boolean).map(([label, value]) => el('div', {}, el('dt', {}, label), el('dd', {}, value))))
  }

  function block(title, ...children) {
    return el('div', { className: 'member-detail-block' }, el('h4', { className: 'member-detail-title' }, title), children)
  }

  function storyBlock(summary) {
    const scenes = isObject(summary.scenes) ? summary.scenes : {}
    const current = activeScene(summary)
    const chips = SCENES.map((scene) => {
      const done = scenes[scene] === true || scenes[String(scene)] === true
      const later = scene === 9 && !done && summary.s9Deferred === true
      const now = !done && current === scene
      const tone = done ? ' is-done' : now ? ' is-now' : later ? ' is-later' : ''
      const note = done ? '完了' : now ? '進行中' : later ? 'あとで' : 'まだ'
      return el('li', { className: `member-scene${tone}`, title: `シーン${scene}：${note}` },
        done ? ui.icon('check') : null, `シーン${scene}`, now || later ? `（${note}）` : null,
        el('span', { className: 'sr-only' }, `：${note}`))
    })
    const story = isObject(summary.storyVideos) ? summary.storyVideos : {}
    return block('物語',
      el('ul', { className: 'member-scenes' }, chips),
      kv([
        ['物語の中の名前', summary.playerName ? String(summary.playerName) : '（まだ決めていない）'],
        ['はじまりの物語', summary.registered ? '見終わった' : 'まだ'],
        ['物語の動画', `1本目 ${story.first ? '視聴済み' : 'まだ'}・2本目 ${story.second ? '視聴済み' : 'まだ'}`],
      ]))
  }

  function echoBlock(summary, now) {
    const echo = isObject(summary.echo) ? summary.echo : null
    const status = echoStatus(echo, now)
    if (!echo || !status) return null
    return block('エコー', kv([
      ['名前', echo.name ? String(echo.name) : 'エコー'],
      ['段階', status.stage],
      status.vitality !== null ? ['いまの生命力', vitalityNode(status.vitality)] : null,
      ['与えたページ', `${count(echo.givenPages)}枚`],
    ]))
  }

  function videoBlock(summary) {
    const list = completedVideos(summary)
    const videos = isObject(summary.videos) ? summary.videos : {}
    const cat = videoCatalog()
    const done = { financial: 0, human: 0, relationship: 0, experience: 0 }
    let unknown = 0
    for (const id of list) {
      const asset = cat.taskAsset.get(id)
      if (asset) done[asset] += 1
      else unknown += 1
    }
    const tiles = ASSETS.map((asset) => {
      const total = cat.totals[asset.id]
      const ratio = total ? Math.min(1, done[asset.id] / total) : 0
      return el('div', { className: 'member-asset', style: `--asset: ${asset.color}` },
        el('dt', {}, `${asset.label}資産`),
        el('dd', {}, `${done[asset.id]}`, el('small', {}, cat.ok ? ` / ${total}本` : '本')),
        cat.ok ? el('div', { className: 'member-bar', 'aria-hidden': 'true' }, el('i', { style: `width: ${Math.round(ratio * 100)}%` })) : null)
    })
    return block('動画（資産ごとの完了）',
      el('dl', { className: 'member-assets' }, tiles),
      kv([
        ['完了した動画', `${list.length}本`],
        ['最後まで見た動画', `${count(videos.watched)}本`],
        unknown ? ['いまの一覧にない動画', `${unknown}本`] : null,
        cat.ok ? null : ['資産ごとの数', '動画の一覧を読み込めませんでした'],
      ]))
  }

  function pagesBlock(summary) {
    const pages = isObject(summary.pages) ? summary.pages : {}
    const byGenre = isObject(pages.byGenre) ? pages.byGenre : {}
    return block('学びのページ', kv([
      ['持っているページ', `${count(pages.owned)}枚`],
      ['段階', `初級${count(pages.beginner)}・中級${count(pages.intermediate)}・上級${count(pages.advanced)}`],
      ['資産ごと', ASSETS.map((asset) => `${asset.label}${count(byGenre[asset.id])}`).join('・')],
      ['答えた問い', `${count(pages.answers)}件`],
    ]))
  }

  function habitBlock(summary) {
    const q = isObject(summary.quadrant2) ? summary.quadrant2 : {}
    return block('第2象限', kv([
      ['続けている習慣', `${count(q.active)}件`],
      q.treeName ? ['木の名前', String(q.treeName)] : null,
    ]))
  }

  const dayText = (value) => {
    const [year, month, date] = String(value || '').split('-').map(Number)
    return year && month && date ? `${year}年${month}月${date}日` : '―'
  }

  // 入会した日。会員登録より前から入会していた会員は、ここで本当の日に直す
  function joinedField(member) {
    const input = el('input', { type: 'date', className: 'member-input member-date', value: member.joinedOn || '', min: '2000-01-01', max: today(), 'aria-label': `${member.name}さんの入会日` })
    const button = el('button', { type: 'button', className: 'member-secondary member-small', 'data-key': `${member.id}:joined`, disabled: true }, el('span', { 'data-label': true }, '保存'))
    input.addEventListener('input', () => { button.disabled = !input.value || input.value === member.joinedOn })
    button.addEventListener('click', () => act(button, {
      busy: '保存しています…',
      request: () => auth.api(memberPath(member), { method: 'PATCH', body: { joinedOn: input.value } }),
      success: `${member.name}さんの入会日を${dayText(input.value)}にしました。`,
    }))
    return el('span', { className: 'member-joined' }, input, button)
  }

  function accountBlock(member) {
    return block('アカウント', kv([
      ['入会日', joinedField(member)],
      ['登録日', `${ui.day(member.createdAt, true)}${member.createdBy ? `（${member.createdBy}さんの招待）` : ''}`],
      ['最終ログイン', member.lastLoginAt ? `${ui.dayTime(member.lastLoginAt)}（${ui.relative(member.lastLoginAt)}）` : '―'],
      ['ログイン中の端末', `${count(member.sessionCount)}台`],
      ['最終同期', member.summaryAt ? `${ui.dayTime(member.summaryAt)}（${ui.relative(member.summaryAt)}）` : 'まだ'],
    ]))
  }

  // 保存している記録の内訳（ボタンを押したときだけ読む）
  function keysBlock(member) {
    const detail = state.keys.get(member.id)
    if (!detail) {
      const button = el('button', { type: 'button', className: 'member-secondary member-small', 'data-key': `${member.id}:keys` }, el('span', { 'data-label': true }, '保存している記録の内訳を見る'))
      button.addEventListener('click', () => loadKeys(member, button))
      return block('保存している記録', button)
    }
    const keys = Array.isArray(detail.keys) ? detail.keys : []
    const total = keys.reduce((sum, item) => sum + count(item.size), 0)
    return block('保存している記録',
      el('p', { className: 'member-hint' }, `${keys.length}件・合計 約${formatSize(total)}`),
      keys.length ? el('ul', { className: 'member-keys' }, keys.map((item) => el('li', {}, el('code', {}, String(item.k)), el('span', {}, `約${formatSize(count(item.size))}・${ui.relative(item.updatedAt)}`)))) : null)
  }

  function formatSize(chars) {
    if (chars < 1024) return `${chars} B`
    if (chars < 1024 * 1024) return `${(chars / 1024).toFixed(chars < 10240 ? 1 : 0)} KB`
    return `${(chars / 1024 / 1024).toFixed(1)} MB`
  }

  async function loadKeys(member, button) {
    const busy = ui.busy(button, '読み込んでいます…')
    try {
      const detail = await auth.api(`/api/admin/members/${encodeURIComponent(member.id)}/progress`)
      busy.done()
      state.keys.set(member.id, detail)
      render()
    } catch (error) {
      busy.done()
      handleError(error)
    }
  }

  // ─── 操作 ───

  function opButton(member, key, label, handler, danger) {
    const button = el('button', { type: 'button', className: `member-secondary member-small${danger ? ' member-danger' : ''}`, 'data-key': `${member.id}:${key}` }, el('span', { 'data-label': true }, label))
    button.addEventListener('click', () => handler(member, button))
    return button
  }

  // 確認 → 送信 → 一覧の読み直し → お知らせ（お知らせの時点で、一覧が新しい内容になっているように）
  async function act(button, options) {
    if (options.confirm && !await ui.confirmDialog(options.confirm)) return
    // 処理中はボタンが押せなくなり、キーボードの位置が外れる。読み直したあと、同じ操作のボタンへ戻す
    const key = button.dataset.key || ''
    const busy = ui.busy(button, options.busy || '処理しています…')
    try {
      const result = await options.request()
      busy.done()
      if (options.after) options.after(result)
      await load()
      if (options.success) ui.toast(options.success)
    } catch (error) {
      busy.done()
      handleError(error)
    }
    restoreFocus(key)
  }

  function restoreFocus(key) {
    if (!key) return
    const active = document.activeElement
    if (active && active !== document.body && document.contains(active)) return
    const target = Array.from(document.querySelectorAll('[data-key]')).find((node) => node.dataset.key === key)
    if (target && !target.disabled) target.focus()
    else $('members-title').focus()
  }

  const memberPath = (member, tail) => `/api/admin/members/${encodeURIComponent(member.id)}${tail || ''}`

  function changeRole(member, button) {
    const toAdmin = member.role !== 'admin'
    return act(button, {
      confirm: toAdmin
        ? { title: `${member.name}さんを管理者にしますか？`, message: '会員管理（招待・利用停止・削除など）と全体管理（動画や学びのページの編集）を使えるようになります。', confirmLabel: '管理者にする' }
        : { title: `${member.name}さんを一般にしますか？`, message: '会員管理と全体管理は使えなくなります。学習の記録はそのまま残ります。', confirmLabel: '一般にする' },
      busy: '変更しています…',
      request: () => auth.api(memberPath(member), { method: 'PATCH', body: { role: toAdmin ? 'admin' : 'member' } }),
      success: `${member.name}さんを${toAdmin ? '管理者' : '一般'}にしました。`,
    })
  }

  function changeStatus(member, button) {
    const stop = member.status !== 'disabled'
    return act(button, {
      confirm: stop
        ? { title: `${member.name}さんの利用を止めますか？`, message: 'ログイン中の端末はすべてログアウトされ、再開するまでログインできなくなります。学習の記録は残ります。', confirmLabel: '利用を止める', danger: true }
        : null,
      busy: stop ? '止めています…' : '再開しています…',
      request: () => auth.api(memberPath(member), { method: 'PATCH', body: { status: stop ? 'disabled' : 'active' } }),
      success: stop ? `${member.name}さんの利用を止めました。` : `${member.name}さんの利用を再開しました。`,
    })
  }

  function createReset(member, button) {
    return act(button, {
      confirm: {
        title: `${member.name}さんのパスワード再設定リンクを発行しますか？`,
        message: '本人がリンクを開いて新しいパスワードを決めると、ほかの端末はログアウトになります。前に発行した、まだ使っていない再設定リンクは使えなくなります。',
        confirmLabel: '発行する',
      },
      busy: '発行しています…',
      request: () => auth.api(memberPath(member, '/reset-link'), { body: {} }),
      after: (result) => {
        state.open.add(member.id)
        state.resetLinks.set(member.id, {
          code: result.code,
          url: `${window.location.origin}/login/?reset=${encodeURIComponent(result.code)}`,
          expiresAt: result.expiresAt,
        })
      },
      success: '再設定リンクを発行しました。本人に送ってください。',
    })
  }

  function resetProgress(member, button) {
    return act(button, {
      confirm: {
        title: '進み具合をリセットしますか？',
        message: `${member.name}さんの学習の記録（物語・エコー・学びのページ・動画）をすべて消します。元に戻せません。`,
        confirmLabel: 'リセットする',
        danger: true,
      },
      busy: 'リセットしています…',
      request: () => auth.api(memberPath(member, '/reset-progress'), { body: {} }),
      after: () => state.keys.delete(member.id),
      success: `${member.name}さんの進み具合をリセットしました。`,
    })
  }

  function removeMember(member, button) {
    return act(button, {
      confirm: {
        title: `${member.name}さんを削除しますか？`,
        message: 'ログイン・学習の記録・この会員あての再設定リンクもすべて消え、元に戻せません。利用を一時的に止めたいだけなら「利用を止める」を使ってください。',
        requireText: auth.normalizeLoginId(member.loginId),
        requireLabel: `確認のため、ログインID「${member.loginId}」を入力してください`,
        confirmLabel: '削除する',
        danger: true,
      },
      busy: '削除しています…',
      request: () => auth.api(memberPath(member), { method: 'DELETE' }),
      after: () => {
        state.open.delete(member.id)
        state.resetLinks.delete(member.id)
        state.keys.delete(member.id)
      },
      success: `${member.name}さんを削除しました。`,
    })
  }

  // リンクの表示（コードはサーバーに残らないので、このときだけ見られる）。コピー・共有のボタン付き
  function linkBox(options) {
    const urlInput = el('input', { className: 'member-input member-code-url', type: 'text', readonly: true, value: options.url, 'aria-label': `${options.heading}（URL）` })
    urlInput.addEventListener('focus', () => urlInput.select())
    const copyButton = el('button', { type: 'button', className: 'member-primary member-small' }, ui.icon('copy'), el('span', { 'data-label': true }, 'リンクをコピー'))
    copyButton.addEventListener('click', async () => {
      const label = copyButton.querySelector('[data-label]')
      if (await ui.copyText(options.url, urlInput)) {
        label.textContent = 'コピーしました'
        ui.toast('リンクをコピーしました。')
        window.setTimeout(() => { label.textContent = 'リンクをコピー' }, 2000)
      } else {
        ui.toast('自動でコピーできませんでした。上のリンクを長押しして、手でコピーしてください。', 'error')
      }
    })
    let shareButton = null
    if (typeof navigator.share === 'function') {
      shareButton = el('button', { type: 'button', className: 'member-secondary member-small' }, ui.icon('share'), el('span', {}, 'LINEなどで送る'))
      shareButton.addEventListener('click', () => {
        navigator.share({ title: 'めぐるマネーサロン', text: options.shareText, url: options.url }).catch(() => { /* 閉じただけ */ })
      })
    }
    return el('div', { className: 'member-code', role: 'region', 'aria-label': options.heading, tabindex: '-1' },
      el('p', { className: 'member-code-head' }, ui.icon('link'), options.heading),
      urlInput,
      el('div', { className: 'member-code-actions' }, copyButton, shareButton),
      el('div', {},
        el('p', { className: 'member-code-label' }, 'コード（リンクを開けないときは、ログイン画面の「招待・再設定のコードをお持ちの方」に入力します）'),
        el('p', { className: 'member-code-value' }, options.code)),
      el('p', { className: 'member-hint' }, options.note))
  }

  function opsBlock(member, me) {
    const isMe = member.id === me.id
    const active = member.status !== 'disabled'
    const buttons = []
    // 自分の種類・状態の変更と、自分の削除はできない（サーバーも断る）ので出さない
    if (!isMe) buttons.push(opButton(member, 'role', member.role === 'admin' ? '一般にする' : '管理者にする', changeRole))
    if (!isMe) buttons.push(opButton(member, 'status', active ? '利用を止める' : '利用を再開する', changeStatus, active))
    if (active) buttons.push(opButton(member, 'reset-link', 'パスワード再設定リンクを発行', createReset))
    buttons.push(opButton(member, 'reset-progress', '進み具合をリセット', resetProgress, true))
    if (!isMe) buttons.push(opButton(member, 'delete', '削除', removeMember, true))
    const reset = state.resetLinks.get(member.id)
    return block('操作',
      reset ? linkBox({
        heading: `${member.name}さんのパスワード再設定リンク`,
        url: reset.url,
        code: reset.code,
        shareText: `${member.name}さん、めぐるマネーサロンのパスワード再設定リンクです。開いて新しいパスワードを決めてください。`,
        note: `3日間有効です（${ui.dayTime(reset.expiresAt)}まで）。1回だけ使えます。本人に送ってください。`,
      }) : null,
      isMe ? el('p', { className: 'member-hint' }, 'ご自身の種類・利用状態の変更と削除は、ほかの管理者に頼んでください。') : null,
      active ? null : el('p', { className: 'member-hint' }, '利用を止めているあいだは、パスワード再設定リンクを発行できません。'),
      el('div', { className: 'member-ops' }, buttons))
  }

  function detailPanel(member, me, now, panelId) {
    const summary = isObject(member.summary) ? member.summary : null
    const warning = summary && Array.isArray(summary.syncSkipped) && summary.syncSkipped.length
      ? el('p', { className: 'member-notice' }, `大きすぎてサーバーに保存できない記録があります（その端末にだけ残っています）：${summary.syncSkipped.map(String).join('、')}`)
      : null
    return el('div', { className: 'member-detail', id: panelId },
      warning,
      summary ? [storyBlock(summary), echoBlock(summary, now), videoBlock(summary), pagesBlock(summary), habitBlock(summary)]
        : el('p', { className: 'member-nodata' }, '進み具合はまだ届いていません。この会員がサイトを使うと、自動で届きます。'),
      accountBlock(member),
      keysBlock(member),
      opsBlock(member, me))
  }

  // ─── 会員のカード ───

  function memberCard(member, me, now, index) {
    const isMe = member.id === me.id
    const open = state.open.has(member.id)
    const disabled = member.status === 'disabled'
    const summary = isObject(member.summary) ? member.summary : null
    const panelId = `member-detail-${index}`
    const toggle = el('button', {
      type: 'button',
      className: 'member-toggle',
      'aria-expanded': open ? 'true' : 'false',
      'aria-controls': open ? panelId : null,
      'data-key': `${member.id}:toggle`,
    }, el('span', {}, open ? '閉じる' : 'くわしく'), el('span', { className: 'sr-only' }, `（${member.name}さん）`), ui.icon('chevron'))
    toggle.addEventListener('click', () => {
      if (state.open.has(member.id)) state.open.delete(member.id)
      else state.open.add(member.id)
      render()
    })
    const activity = member.lastSeenAt ? `最終利用 ${ui.relative(member.lastSeenAt, now)}` : 'まだ利用していません'
    return el('li', { className: `member-person${open ? ' is-open' : ''}${disabled ? ' is-disabled' : ''}` },
      el('div', { className: 'member-person-head' },
        el('div', { className: 'member-avatar', 'aria-hidden': 'true' }, initial(member.name)),
        el('div', { className: 'member-person-main' },
          el('h3', { className: 'member-person-name' },
            el('span', {}, member.name),
            isMe ? badge('あなた', 'ok') : null,
            badge(roleLabel(member.role), member.role === 'admin' ? '' : 'sky'),
            disabled ? badge('停止中', 'off') : badge('利用中', 'muted')),
          el('p', { className: 'member-person-meta' },
            el('span', { className: 'member-id' }, `ID: ${member.loginId}`),
            el('span', {}, activity)))),
      summary ? statTiles(summary, now) : el('p', { className: 'member-nodata' }, '進み具合はまだ届いていません'),
      toggle,
      open ? detailPanel(member, me, now, panelId) : null)
  }

  // ─── 発行したリンク ───

  function linkItem(link, now) {
    const kind = link.kind === 'reset' ? '再設定' : '招待'
    const name = link.name ? `${link.name}さん` : '（名前なし）'
    const title = el('span', { className: 'member-item-title' }, name, badge(kind, link.kind === 'reset' ? 'sky' : ''),
      link.kind === 'invite' ? badge(roleLabel(link.role), 'muted') : null)
    let status
    if (link.state === 'used') status = `使用済み（${link.usedBy ? `${link.usedBy}さん・` : ''}${ui.dayTime(link.usedAt)}）`
    else if (link.state === 'revoked') status = `取り消し済み（${ui.dayTime(link.revokedAt)}）`
    else if (link.state === 'expired') status = `期限切れ（${ui.dayTime(link.expiresAt)}）`
    else status = `${ui.dayTime(link.expiresAt)}まで有効`
    const meta = el('span', { className: 'member-item-meta' },
      `コード …${link.hint || '????'}・${status}・発行 ${link.createdBy ? `${link.createdBy}さん・` : ''}${ui.relative(link.createdAt, now)}`)
    const actions = link.state === 'active'
      ? el('div', { className: 'member-item-actions' }, revokeButton(link, name, kind))
      : null
    return el('li', {}, el('div', { className: 'member-item-main' }, title, meta), actions)
  }

  function revokeButton(link, name, kind) {
    const button = el('button', { type: 'button', className: 'member-secondary member-small member-danger', 'data-key': `link:${link.id}` }, el('span', { 'data-label': true }, '取り消す'))
    button.addEventListener('click', () => act(button, {
      confirm: {
        title: `${kind}リンクを取り消しますか？`,
        message: `${name}への${kind}リンク（コード …${link.hint}）は使えなくなります。`,
        confirmLabel: '取り消す',
        danger: true,
      },
      busy: '取り消しています…',
      request: () => auth.api(`/api/admin/links/${encodeURIComponent(link.id)}`, { method: 'DELETE' }),
      success: `${name}への${kind}リンクを取り消しました。`,
    }))
    return button
  }

  // ─── 描画 ───

  function matches(member) {
    if (state.filter === 'admin' && member.role !== 'admin') return false
    if (state.filter === 'member' && member.role !== 'member') return false
    if (state.filter === 'disabled' && member.status !== 'disabled') return false
    const query = fold(state.query).trim()
    return !query || fold(member.name).includes(query) || fold(member.loginId).includes(query)
  }

  function render() {
    const overview = state.overview
    if (!overview) return
    // 描き直しても、押したボタンの位置（キーボード操作の場所）を保つ
    const active = document.activeElement
    const focusKey = active && active.dataset ? active.dataset.key : ''
    const now = Date.now()
    const me = overview.me
    const members = (Array.isArray(overview.members) ? overview.members : []).slice()
      // 最近使った人を上に（まだ使っていない人は登録の新しい順で下に）
      .sort((a, b) => (count(b.lastSeenAt) - count(a.lastSeenAt)) || (count(b.createdAt) - count(a.createdAt)))

    $('count-all').textContent = String(members.length)
    $('count-admin').textContent = String(members.filter((m) => m.role === 'admin').length)
    $('count-member').textContent = String(members.filter((m) => m.role === 'member').length)
    $('count-disabled').textContent = String(members.filter((m) => m.status === 'disabled').length)
    for (const chip of Array.from(document.querySelectorAll('#filter-chips [data-filter]'))) {
      chip.setAttribute('aria-pressed', chip.dataset.filter === state.filter ? 'true' : 'false')
    }

    const shown = members.filter(matches)
    const list = $('member-list')
    list.removeAttribute('aria-busy')
    if (!members.length) list.replaceChildren(el('li', { className: 'member-empty' }, '会員はまだいません。上の「会員を招待する」から招待してください。'))
    else if (!shown.length) list.replaceChildren(el('li', { className: 'member-empty' }, '条件に合う会員はいません。'))
    else list.replaceChildren(...shown.map((member, index) => memberCard(member, me, now, index)))
    $('member-count').textContent = shown.length === members.length ? `${members.length}人` : `${members.length}人中 ${shown.length}人を表示`
    $('summary-note').textContent = `${members.length}人の会員・${ui.dayTime(state.loadedAt)}時点`

    const links = Array.isArray(overview.links) ? overview.links : []
    const pending = links.filter((link) => link.state === 'active')
    const past = links.filter((link) => link.state !== 'active')
    $('link-list').replaceChildren(...(pending.length ? pending.map((link) => linkItem(link, now)) : [el('li', { className: 'member-empty' }, 'まだ使われていないリンクはありません。')]))
    $('link-history').hidden = !past.length
    $('link-history-label').textContent = `使用済み・期限切れ・取り消し済み（${past.length}件・30日以内）`
    $('link-history-list').replaceChildren(...past.map((link) => linkItem(link, now)))

    if (focusKey) restoreFocus(focusKey)
  }

  function load() {
    if (state.loading) return state.loading
    state.loading = (async () => {
      try {
        state.overview = await auth.api('/api/admin/overview')
        state.loadedAt = Date.now()
        $('page-error').textContent = ''
        render()
        return true
      } catch (error) {
        handleError(error)
        if (!state.overview) {
          $('member-list').replaceChildren(el('li', { className: 'member-empty' }, '読み込めませんでした。「最新にする」で、もう一度お試しください。'))
          $('member-list').removeAttribute('aria-busy')
        }
        return false
      } finally {
        state.loading = null
      }
    })()
    return state.loading
  }

  // ─── 招待 ───

  $('invite-form').addEventListener('submit', async (event) => {
    event.preventDefault()
    const form = event.currentTarget
    const nameInput = $('invite-name')
    const errorNode = $('invite-error')
    errorNode.textContent = ''
    const name = nameInput.value.trim()
    if (!name) return ui.invalid(nameInput, errorNode, 'お名前を入力してください。')
    if (Array.from(name).length > 40) return ui.invalid(nameInput, errorNode, 'お名前は40文字以内で入力してください。')
    const role = form.elements.role.value === 'admin' ? 'admin' : 'member'
    const days = Number(form.elements.days.value) || 14
    const busy = ui.busy($('invite-button'), '作っています…', form)
    try {
      const result = await auth.api('/api/admin/invites', { body: { name, role, days } })
      busy.done()
      const url = `${window.location.origin}/login/?invite=${encodeURIComponent(result.code)}`
      const box = linkBox({
        heading: `${name}さんへの招待リンク（${roleLabel(role)}）`,
        url,
        code: result.code,
        shareText: `${name}さん、めぐるマネーサロンへの招待リンクです。開いてログインIDとパスワードを決めてください。`,
        note: `このリンクは1回だけ使えます。LINEなどで本人に送ってください。${ui.day(result.expiresAt)}まで有効`,
      })
      $('invite-result').replaceChildren(box)
      form.reset()
      // できたリンクの欄へ移る（読み上げでも伝わる。お知らせは重ねて出さない）
      box.focus()
      await load()
    } catch (error) {
      busy.done()
      if (error.status === 401 || error.status === 403) handleError(error)
      else errorNode.textContent = error.message
    }
  })

  // ─── 絞り込み・検索・読み直し ───

  $('filter-chips').addEventListener('click', (event) => {
    const chip = event.target.closest('[data-filter]')
    if (!chip) return
    state.filter = chip.dataset.filter
    render()
  })
  $('member-search').addEventListener('input', (event) => {
    state.query = event.target.value
    render()
  })
  $('refresh-button').addEventListener('click', async (event) => {
    const busy = ui.busy(event.currentTarget, '読み込んでいます…')
    const ok = await load()
    busy.done()
    if (ok) ui.toast('最新の情報にしました。')
  })
  // ほかのタブやアプリから戻ってきたとき、少し時間がたっていれば読み直す
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - state.loadedAt > 30 * 1000) void load()
  })

  void load()
})()
