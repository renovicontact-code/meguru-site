// 動画会員サイトのデータと進み具合。学びの庭（会員の画面）と全体管理（管理画面）の両方から使う。
//   データ … video-site-data.js の公開データ。
//            会員機能があるとき（Worker を通したページ。window.MeguruAccount がある）は、Worker が全体管理で保存した最新の内容を
//            このファイルの代わりに返す。管理画面で編集すると、すぐにサーバーへ保存し（PUT /api/admin/content）、全員の画面に反映する。
//            会員機能のない開発環境（npm run dev）では、これまでどおり、そのブラウザでは編集内容（下書き）を優先して表示する
//   進み具合 … タスクの完了・動画の視聴完了・実践プランニング・再生位置。このブラウザに保存する（会員機能があるときは account-sync.js が会員ごとに同期する）
// 既存の動画会員サイトのデータベース（categories / topics / tasks）を CSV や JSON で書き出したものも読み込める。
(() => {
  'use strict'
  if (window.MeguruVideoSite) return

  const DRAFT_KEY = 'meguru-video-site-admin-v1'
  const PROGRESS_KEY = 'meguru-video-site-progress-v1'
  const DURATION_KEY = 'meguru-video-site-durations-v1'
  const FORMAT = 'meguru-video-site'
  const INITIAL_BOOK_ID = 'ECHO-V1201818908-01'

  const ASSETS = Object.freeze([
    Object.freeze({ id: 'financial', label: '金融資産', english: 'FINANCIAL', color: '#dfc58b' }),
    Object.freeze({ id: 'human', label: '人的資産', english: 'HUMAN', color: '#8bddbb' }),
    Object.freeze({ id: 'relationship', label: '関係資産', english: 'RELATIONSHIP', color: '#86d8ff' }),
    Object.freeze({ id: 'experience', label: '経験資産', english: 'EXPERIENCE', color: '#b2aef0' }),
  ])
  const ASSET_IDS = ASSETS.map((asset) => asset.id)

  // 既存の動画会員サイトと同じ既定の文言（空欄のときに使う）。Discord の案内は使わないので外している。
  const DEFAULTS = Object.freeze({
    planningTitle: '実践プランニング',
    planningSubtitle: '動画を視聴したら、実践プランニングでアウトプットをしましょう',
    planningButtonLabel: '実践プランニングを行う',
    nextGuideText: '実践プランニングを完了したら、次のタスクに進もう！',
  })

  const clone = (value) => JSON.parse(JSON.stringify(value))
  const text = (value, max = 20000) => (typeof value === 'string' ? value : value == null ? '' : String(value)).slice(0, max)
  const bool = (value, fallback) => {
    if (typeof value === 'boolean') return value
    if (value === 1 || value === '1' || /^(true|yes|on)$/i.test(String(value ?? '').trim())) return true
    if (value === 0 || value === '0' || /^(false|no|off)$/i.test(String(value ?? '').trim())) return false
    return fallback
  }
  const int = (value, fallback = 0) => {
    const number = Number(String(value ?? '').trim())
    return Number.isFinite(number) && String(value ?? '').trim() !== '' ? Math.trunc(number) : fallback
  }
  const idOf = (value) => {
    if (value === null || value === undefined || value === '') return null
    const number = Number(value)
    if (Number.isInteger(number)) return number
    const string = String(value).trim()
    return string ? string.slice(0, 64) : null
  }
  const sameId = (a, b) => a !== null && a !== undefined && b !== null && b !== undefined && String(a) === String(b)

  // カテゴリ名から、四つの資産のどれかを推測する（読み込んだデータに asset がないとき）
  function guessAsset(name) {
    const value = String(name || '')
    if (/人的資産|健康|スキル|AI活用|効率化/.test(value)) return 'human'
    if (/関係資産|つながり|仲間|コミュニティ/.test(value)) return 'relationship'
    if (/経験資産|経験|挑戦|旅/.test(value)) return 'experience'
    return 'financial'
  }

  function normalizeCategory(row, index) {
    const name = text(row?.name, 128).trim()
    const asset = ASSET_IDS.includes(row?.asset) ? row.asset : guessAsset(name)
    const color = /^#[0-9a-f]{3,8}$/i.test(String(row?.iconColor || '').trim()) ? String(row.iconColor).trim() : ASSETS.find((item) => item.id === asset).color
    return {
      id: idOf(row?.id) ?? index + 1,
      name: name || '名称未設定のカテゴリ',
      asset,
      description: text(row?.description),
      headerText: text(row?.headerText),
      iconColor: color,
      sortOrder: int(row?.sortOrder, (index + 1) * 10),
    }
  }

  function normalizeTopic(row, index) {
    return {
      id: idOf(row?.id) ?? index + 1,
      categoryId: idOf(row?.categoryId),
      name: text(row?.name, 256).trim() || '名称未設定のトピック',
      description: text(row?.description),
      sortOrder: int(row?.sortOrder, (index + 1) * 10),
    }
  }

  function normalizeTask(row, index) {
    return {
      id: idOf(row?.id) ?? index + 1,
      categoryId: idOf(row?.categoryId),
      topicId: idOf(row?.topicId),
      title: text(row?.title, 256).trim() || '無題のタスク',
      description: text(row?.description),
      vimeoEmbedCode: text(row?.vimeoEmbedCode, 4000).trim(),
      estimatedTimeLabel: text(row?.estimatedTimeLabel, 64).trim() || (int(row?.estimatedMinutesOverride, 0) > 0 ? `${int(row.estimatedMinutesOverride)}分` : ''),
      googleFormEmbedCode: text(row?.googleFormEmbedCode, 4000).trim(),
      planningTitle: text(row?.planningTitle, 256),
      planningSubtitle: text(row?.planningSubtitle),
      planningButtonLabel: text(row?.planningButtonLabel, 256),
      showPlanningTitle: bool(row?.showPlanningTitle, true),
      showPlanningSubtitle: bool(row?.showPlanningSubtitle, true),
      showPlanningButton: bool(row?.showPlanningButton, true),
      showNextGuide: bool(row?.showNextGuide, true),
      nextGuideText: text(row?.nextGuideText),
      showVideoBadge: bool(row?.showVideoBadge, false),
      showPlanningBadge: bool(row?.showPlanningBadge, false),
      showCompletionBadge: bool(row?.showCompletionBadge, false),
      learningBookId: text(row?.learningBookId, 80).trim(),
      sortOrder: int(row?.sortOrder, (index + 1) * 10),
    }
  }

  function normalize(input) {
    const source = input && typeof input === 'object' ? input : {}
    const categories = (Array.isArray(source.categories) ? source.categories : []).map(normalizeCategory)
    const topics = (Array.isArray(source.topics) ? source.topics : []).map(normalizeTopic)
    const tasks = (Array.isArray(source.tasks) ? source.tasks : []).map(normalizeTask)
    const durations = {}
    for (const [key, value] of Object.entries(source.durations && typeof source.durations === 'object' ? source.durations : {})) {
      const seconds = Number(value)
      if (/^\d+$/.test(key) && Number.isFinite(seconds) && seconds > 0) durations[key] = seconds
    }
    return {
      format: FORMAT,
      version: 1,
      updatedAt: typeof source.updatedAt === 'string' ? source.updatedAt : undefined,
      categories,
      topics,
      tasks,
      durations,
    }
  }

  function storage() {
    try { return window.localStorage } catch { return null }
  }

  // 会員機能があるか（account-sync.js はこのファイルより先に <head> で動く）
  const shared = Boolean(window.MeguruAccount)
  if (shared) {
    // 以前このブラウザに残した下書きは、サーバーの内容と食い違うので黙って消す（1回だけ。同期する記録ではない）
    try { storage()?.removeItem(DRAFT_KEY) } catch { /* 消せなくても、下書きは読まない */ }
  }

  function readJson(key) {
    try { return JSON.parse(storage()?.getItem(key) || 'null') } catch { return null }
  }

  function published() {
    return normalize(clone(window.MEGURU_VIDEO_SITE_DATA || {}))
  }

  function hasDraft() {
    if (shared) return false
    const saved = readJson(DRAFT_KEY)
    return Boolean(saved && saved.format === FORMAT)
  }

  // 会員の画面にも管理画面にも、そのブラウザの下書きがあれば下書きを、なければ公開データを使う。
  // 会員機能があるときは下書きを使わず、いつもサーバーの内容（全員と同じもの）を使う
  function read() {
    if (shared) return published()
    const saved = readJson(DRAFT_KEY)
    if (saved && saved.format === FORMAT) {
      const data = normalize(saved)
      data.durations = { ...published().durations, ...data.durations }
      return data
    }
    return published()
  }

  // ─── サーバーへの保存（会員機能があるときの write） ───
  // 編集が続いても、送るのは同時に 1 回だけ。送っているあいだに変わった分は、終わってから最新の内容だけを送る
  // （古い内容が後から届いて、新しい内容を上書きしないように）。
  let saving = null // 送信中の Promise
  let queued = null // 次に送る内容（{ data, waiters }）
  let lastSavePromise = Promise.resolve(null)
  // 最後の保存の状態。管理画面を閉じて開き直しても、保存中・保存できなかったことが分かるように、ここで覚えておく
  let saveState = { status: 'idle', message: '', conflict: false }

  function sendLatest() {
    const job = queued
    queued = null
    saveState = { status: 'saving', message: '', conflict: false }
    const account = window.MeguruAccount
    // saveContent … この画面がもとにした版を添えて保存する（ほかの管理者・別のタブが先に保存していれば、サーバーが断る）
    saving = (typeof account.saveContent === 'function'
      ? account.saveContent('video-site', job.data)
      : account.api('/api/admin/content', { method: 'PUT', body: { name: 'video-site', body: job.data } }))
      .then((result) => {
        if (!queued) saveState = { status: 'saved', message: '', conflict: false }
        window.dispatchEvent(new CustomEvent('meguru:video-site-saved', { detail: { rev: result && result.rev } }))
        for (const waiter of job.waiters) waiter.resolve(result)
      }, (error) => {
        const message = error && error.message ? error.message : '保存できませんでした。時間をおいてもう一度お試しください。'
        // conflict … ほかの管理者・別のタブが先に保存していた（409）。保存し直しても通らないので、読み込み直してもらう
        if (!queued) saveState = { status: 'failed', message, conflict: Boolean(error && error.status === 409) }
        window.dispatchEvent(new CustomEvent('meguru:video-site-save-failed', { detail: { message } }))
        for (const waiter of job.waiters) waiter.reject(error instanceof Error ? error : new Error(message))
      })
      .then(() => {
        saving = null
        if (queued) sendLatest()
        // 保存できなかった内容は、この画面にしか残っていない。保存できるまでは、離れる前に確認を出したままにする
        // （先に保存された内容とぶつかったときは、読み込み直すしかないので確認を出さない）
        else if (saveState.status !== 'failed' || saveState.conflict) window.removeEventListener('beforeunload', confirmLeave)
      })
  }

  // 保存が終わる前・保存できなかった内容があるうちにページを離れようとしたら、ブラウザの確認を出す
  // （そのあいだだけ。ふだんは戻る・進むのキャッシュを妨げない）
  function confirmLeave(event) {
    event.preventDefault()
    event.returnValue = ''
  }

  function saveToServer(data) {
    let waiter
    const promise = new Promise((resolve, reject) => { waiter = { resolve, reject } })
    // まだ送っていない古い内容は送らず、その待ち手もこの内容の結果を受け取る
    queued = { data, waiters: queued ? queued.waiters.concat(waiter) : [waiter] }
    saveState = { status: 'saving', message: '', conflict: false }
    window.addEventListener('beforeunload', confirmLeave)
    if (!saving) sendLatest()
    lastSavePromise = promise
    return promise
  }

  function write(input) {
    const next = normalize({ ...input, updatedAt: new Date().toISOString() })
    if (shared) {
      // すぐに画面へ反映し（read() がこの内容を返す）、サーバーへの保存を始める。結果は lastSave() かイベントで受け取る
      window.MEGURU_VIDEO_SITE_DATA = clone(next)
      window.dispatchEvent(new CustomEvent('meguru:video-site-updated'))
      saveToServer(clone(next)).catch(() => { /* 失敗は lastSave() とイベントで伝える */ })
      return next
    }
    const raw = JSON.stringify(next)
    storage().setItem(DRAFT_KEY, raw)
    if (storage().getItem(DRAFT_KEY) !== raw) throw new Error('保存内容を確認できませんでした')
    window.dispatchEvent(new CustomEvent('meguru:video-site-updated'))
    return next
  }

  // 最後の write() の保存結果（会員機能がないときは、すぐに null で終わる）
  function lastSave() {
    return lastSavePromise
  }

  function isSaving() {
    return Boolean(saving || queued)
  }

  // 最後の保存の状態（{ status: 'idle' | 'saving' | 'saved' | 'failed', message, conflict }）
  function saveStatus() {
    return { status: saveState.status, message: saveState.message, conflict: saveState.conflict }
  }

  function discardDraft() {
    if (shared) return published()
    storage()?.removeItem(DRAFT_KEY)
    window.dispatchEvent(new CustomEvent('meguru:video-site-updated'))
    return published()
  }

  function nextId(rows) {
    return rows.reduce((max, row) => (typeof row.id === 'number' && row.id > max ? row.id : max), 0) + 1
  }

  const bySort = (a, b) => (a.sortOrder - b.sortOrder) || String(a.id).localeCompare(String(b.id), 'ja', { numeric: true })

  function categoriesForAsset(data, asset) {
    return data.categories.filter((category) => category.asset === asset).sort(bySort)
  }

  function topicsForCategory(data, categoryId) {
    return data.topics.filter((topic) => sameId(topic.categoryId, categoryId)).sort(bySort)
  }

  // 既存の動画会員サイトと同じ「トピック順 → トピック内のタスク順」。トピックなしのタスクは最後に「その他」として並べる
  function groupsForCategory(data, categoryId) {
    const topics = topicsForCategory(data, categoryId)
    const tasks = data.tasks.filter((task) => sameId(task.categoryId, categoryId))
    const groups = topics.map((topic) => ({
      topic,
      tasks: tasks.filter((task) => sameId(task.topicId, topic.id)).sort(bySort),
    })).filter((group) => group.tasks.length > 0)
    const known = new Set(topics.map((topic) => String(topic.id)))
    const rest = tasks.filter((task) => task.topicId === null || !known.has(String(task.topicId))).sort(bySort)
    if (rest.length) groups.push({ topic: topics.length ? { id: null, name: 'その他', description: '' } : null, tasks: rest })
    return groups
  }

  function orderedTasks(data, categoryId) {
    return groupsForCategory(data, categoryId).flatMap((group) => group.tasks)
  }

  function findTask(data, id) {
    return data.tasks.find((task) => sameId(task.id, id)) || null
  }

  function findCategory(data, id) {
    return data.categories.find((category) => sameId(category.id, id)) || null
  }

  function findTopic(data, id) {
    return data.topics.find((topic) => sameId(topic.id, id)) || null
  }

  // ─── 埋め込みコード ───

  function firstUrl(code) {
    const value = String(code || '').replace(/&amp;/g, '&').trim()
    const src = value.match(/src\s*=\s*["']([^"']+)["']/i)?.[1]
    return (src || value.match(/https?:\/\/[^\s"'<>]+/i)?.[0] || '').trim()
  }

  // Vimeo の iframe コード・動画ページの URL・プレイヤーの URL のどれからでも、動画 ID と限定公開用のハッシュを取り出す
  function vimeo(code) {
    const source = firstUrl(code)
    if (!source) return null
    try {
      const url = new URL(source)
      if (url.protocol !== 'https:') return null
      const host = url.hostname.toLowerCase()
      const parts = url.pathname.split('/').filter(Boolean)
      let id = ''
      let hash = ''
      if (host === 'player.vimeo.com') {
        if (parts[0] !== 'video') return null
        id = parts[1] || ''
        hash = url.searchParams.get('h') || ''
      } else if (host === 'vimeo.com' || host === 'www.vimeo.com') {
        const index = parts[0] === 'video' ? 1 : 0
        id = parts[index] || ''
        hash = (/^[a-z0-9]+$/i.test(parts[index + 1] || '') ? parts[index + 1] : '') || url.searchParams.get('h') || ''
      } else {
        return null
      }
      if (!/^\d+$/.test(id) || (hash && !/^[a-z0-9]+$/i.test(hash))) return null
      const params = new URLSearchParams({
        playsinline: '1',
        // Vimeo の再生・音量ボタンを表示する。Safari などでは動画の中を直接タップしないと
        // 音声つきで再生できず（自動で消音される）、ボタンがないと音を戻せないため。
        controls: '1',
        title: '0',
        byline: '0',
        portrait: '0',
        dnt: '1',
      })
      if (hash) params.set('h', hash)
      return {
        id,
        hash,
        pageUrl: `https://vimeo.com/${id}${hash ? `/${hash}` : ''}`,
        embedUrl: `https://player.vimeo.com/video/${id}?${params.toString()}`,
      }
    } catch {
      return null
    }
  }

  // Google フォームの iframe コードまたは URL から、別タブで開く回答画面の URL を取り出す
  function formUrl(code) {
    const source = firstUrl(code)
    if (!source) return null
    try {
      const url = new URL(source)
      const host = url.hostname.toLowerCase()
      if (url.protocol !== 'https:') return null
      if (host === 'forms.gle') return url.toString()
      if (host !== 'docs.google.com' || !url.pathname.startsWith('/forms/')) return null
      url.searchParams.delete('embedded')
      return url.toString()
    } catch {
      return null
    }
  }

  function formEmbedUrl(code) {
    const value = formUrl(code)
    if (!value) return null
    try {
      const url = new URL(value)
      if (url.hostname === 'docs.google.com') url.searchParams.set('embedded', 'true')
      return url.toString()
    } catch {
      return null
    }
  }

  // Google フォーム以外の埋め込みコードは、iframe の src（https のみ）を画面内で開く
  function embedSrc(code) {
    const source = firstUrl(code)
    try {
      const url = new URL(source)
      return url.protocol === 'https:' ? url.toString() : null
    } catch {
      return null
    }
  }

  // ─── 文章（太字・リンク対応） ───

  const ALLOWED = new Set(['P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'A', 'UL', 'OL', 'LI', 'H2', 'H3', 'H4', 'BLOCKQUOTE', 'SPAN', 'CODE', 'MARK', 'HR', 'DIV'])
  const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE', 'NOSCRIPT', 'SVG', 'MATH', 'FORM', 'INPUT', 'BUTTON', 'TEXTAREA', 'SELECT', 'LINK', 'META', 'IMG', 'VIDEO', 'AUDIO'])

  function looksLikeHtml(value) {
    return /<\/?[a-z][\s\S]*>/i.test(String(value || ''))
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))
  }

  // 管理画面で入力した文章を、許可したタグ（段落・太字・リンクなど）だけ残して表示用にする
  function sanitizeHtml(value) {
    const input = String(value || '').trim()
    if (!input || input === '<p></p>') return ''
    if (!looksLikeHtml(input)) {
      return input.split(/\n\s*\n/).map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, '<br>')}</p>`).join('')
    }
    const doc = new DOMParser().parseFromString(`<body>${input}</body>`, 'text/html')
    const clean = (node) => {
      for (const child of [...node.childNodes]) {
        if (child.nodeType === Node.COMMENT_NODE) { child.remove(); continue }
        if (child.nodeType !== Node.ELEMENT_NODE) continue
        const tag = child.tagName
        if (DROP.has(tag)) { child.remove(); continue }
        clean(child)
        if (!ALLOWED.has(tag)) {
          child.replaceWith(...child.childNodes)
          continue
        }
        const href = tag === 'A' ? child.getAttribute('href') : null
        for (const attribute of [...child.attributes]) child.removeAttribute(attribute.name)
        if (tag === 'A') {
          let safe = ''
          try {
            const url = new URL(href || '', window.location.href)
            if (['https:', 'http:', 'mailto:'].includes(url.protocol)) safe = url.toString()
          } catch { safe = '' }
          if (safe) {
            child.setAttribute('href', safe)
            child.setAttribute('target', '_blank')
            child.setAttribute('rel', 'noopener noreferrer')
          }
        }
      }
    }
    clean(doc.body)
    return doc.body.innerHTML.trim()
  }

  function plainText(value) {
    const input = String(value || '')
    if (!looksLikeHtml(input)) return input.trim()
    const doc = new DOMParser().parseFromString(`<body>${sanitizeHtml(input)}</body>`, 'text/html')
    doc.querySelectorAll('br').forEach((node) => node.replaceWith('\n'))
    doc.querySelectorAll('p, div, li, h2, h3, h4, blockquote').forEach((node) => node.append('\n\n'))
    return (doc.body.textContent || '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
  }

  // ─── 目安所要時間（既存サイトと同じく、手動の表記 → 動画時間×1.2倍 → 動画なしは1分） ───

  function readDurations() {
    const saved = readJson(DURATION_KEY)
    return saved && typeof saved === 'object' ? saved : {}
  }

  function durationFor(data, task) {
    const video = vimeo(task?.vimeoEmbedCode)
    if (!video) return null
    const known = Number(data?.durations?.[video.id] || readDurations()[video.id]?.seconds)
    return Number.isFinite(known) && known > 0 ? known : null
  }

  function estimatedDisplay(data, task) {
    const label = String(task?.estimatedTimeLabel || '').trim()
    if (label) return label
    if (!vimeo(task?.vimeoEmbedCode)) return '約1分'
    const seconds = durationFor(data, task)
    return seconds ? `約${Math.max(1, Math.ceil((seconds / 60) * 1.2))}分` : ''
  }

  const durationRequests = new Map()
  // Vimeo の公開情報（oEmbed）から再生時間を取得し、このブラウザに控えておく
  function fetchDuration(task) {
    const video = vimeo(task?.vimeoEmbedCode)
    if (!video) return Promise.resolve(null)
    const cached = readDurations()[video.id]
    if (cached && Date.now() - Number(cached.at || 0) < 7 * 86400000) return Promise.resolve(Number(cached.seconds) || null)
    if (durationRequests.has(video.id)) return durationRequests.get(video.id)
    const request = fetch(`https://vimeo.com/api/oembed.json?url=${encodeURIComponent(video.pageUrl)}`, { headers: { Accept: 'application/json' } })
      .then((response) => (response.ok ? response.json() : null))
      .then((body) => {
        const seconds = Number(body?.duration)
        if (!Number.isFinite(seconds) || seconds <= 0) return null
        try {
          const all = readDurations()
          all[video.id] = { seconds, at: Date.now() }
          storage()?.setItem(DURATION_KEY, JSON.stringify(all))
        } catch { /* 表示だけに使う控えなので、保存できなくても続ける */ }
        return seconds
      })
      .catch(() => null)
    durationRequests.set(video.id, request)
    return request
  }

  // ─── 進み具合（このブラウザに保存） ───

  function readProgress() {
    const saved = readJson(PROGRESS_KEY)
    return { version: 1, tasks: saved && typeof saved.tasks === 'object' && saved.tasks ? saved.tasks : {} }
  }

  function taskProgress(id) {
    return readProgress().tasks[String(id)] || {}
  }

  function updateTaskProgress(id, patch) {
    const progress = readProgress()
    const key = String(id)
    const next = { ...(progress.tasks[key] || {}), ...patch, updatedAt: new Date().toISOString() }
    for (const [name, value] of Object.entries(next)) if (value === undefined) delete next[name]
    progress.tasks[key] = next
    const raw = JSON.stringify(progress)
    storage().setItem(PROGRESS_KEY, raw)
    if (storage().getItem(PROGRESS_KEY) !== raw) throw new Error('進み具合を保存できませんでした')
    return next
  }

  function isCompleted(id) {
    return Boolean(taskProgress(id).completedAt)
  }

  function categoryPercent(data, categoryId) {
    const tasks = data.tasks.filter((task) => sameId(task.categoryId, categoryId))
    if (!tasks.length) return 0
    return Math.round(tasks.filter((task) => isCompleted(task.id)).length / tasks.length * 100)
  }

  // ─── 学びのページ ───

  // 学びのページの一覧（learning-books/index.js が入れる window.MEGURU_LEARNING_CATALOG）。
  // Googleドライブ「学びのページ｜修正版」から取り込んだページで、video（Vimeo の動画ID）でタスクと結び付く。
  // 中身は learning-books/pages/<id>.json にあり、獲得するときに読み込む（全ページを毎回読み込まない）
  const SCRIPT_URL = (document.currentScript && document.currentScript.src) || window.location.href
  const PAGE_ID = /^ECHO-V\d{6,}-\d{2}$/
  function catalogEntries() {
    const books = window.MEGURU_LEARNING_CATALOG?.books
    if (!Array.isArray(books)) return []
    return books.filter((entry) => entry && PAGE_ID.test(String(entry.id)) && /^\d{6,}$/.test(String(entry.video)) && typeof entry.rev === 'string')
  }
  function catalogEntry(id) {
    return catalogEntries().find((entry) => entry.id === id) || null
  }
  // 学びのページの一覧を読み込めたか（読み込めていないと、動画のページが分からない）
  function catalogLoaded() {
    return Array.isArray(window.MEGURU_LEARNING_CATALOG?.books)
  }

  // 学びの書（会員の記録）を読む。読めなければ空
  function readArchive() {
    const api = window.MeguruLearningPages
    try {
      const raw = JSON.parse(storage()?.getItem('meguru-echo-archive-v1') || '{}')
      return api ? api.migrateArchive(raw) : raw
    } catch {
      return {}
    }
  }

  // タスクで獲得する「学びのページ」（1つの動画に複数あることもある）。順番は、
  //   ① 管理画面でタスクに選んだ学びのページ（learningBookId）
  //   ② 学びのページの一覧で、その動画のページ（書IDの順）
  //   ③ どちらもなければ、動画の概要から作るページ（VIDEO-TASK-<タスクID>）
  // を並べる。戻り値の各要素 … { id, book, entry }
  //   book … ③のときだけ、作ったページ（獲得するときに学びの書へ入れる）
  //   entry … ②のページで、中身を読み込む必要があるもの（物語の最初のページは learning-pages.js にあるので null）
  function learningBooksFor(data, task, archive) {
    const api = window.MeguruLearningPages
    const pages = []
    const seen = new Set()
    const add = (item) => {
      if (!item || seen.has(item.id)) return
      seen.add(item.id)
      pages.push(item)
    }
    const known = () => {
      const state = archive || readArchive()
      return [...(state.catalogBooks || []), ...(state.books || [])]
    }
    const linkedId = String(task.learningBookId || '').trim()
    if (linkedId && api) {
      const entry = catalogEntry(linkedId)
      const linked = known().find((book) => book.id === linkedId)
      if (linked && linked.publicationStatus !== 'draft') add({ id: linked.id, book: null, entry: entry && !entry.builtIn && linked.catalog === 'drive' ? entry : null })
      else if (linkedId === INITIAL_BOOK_ID) add({ id: linkedId, book: null, entry: null })
      else if (entry) add({ id: entry.id, book: null, entry: entry.builtIn ? null : entry })
    }
    const video = vimeo(task.vimeoEmbedCode)
    if (video && api) {
      for (const entry of catalogEntries().filter((item) => item.video === video.id).sort((a, b) => a.id.localeCompare(b.id))) {
        add({ id: entry.id, book: null, entry: entry.builtIn ? null : entry })
      }
    }
    if (pages.length) return pages
    const category = findCategory(data, task.categoryId)
    const body = plainText(task.description) || `${task.title}の動画で学んだ内容です。`
    const summary = body.split(/\n+/)[0].slice(0, 140)
    const id = `VIDEO-TASK-${String(task.id).replace(/[^A-Za-z0-9_-]/g, '')}`
    return [{
      id,
      entry: null,
      book: {
        id,
        title: task.title,
        genre: category?.asset || 'financial',
        summary,
        paragraphs: body.split(/\n\s*\n/),
        source: `動画会員サイト「${category?.name || '学びの動画'}」`,
        origin: 'chest',
        discoveredAt: new Date().toISOString(),
        echoResponse: '',
        reflections: [],
        volumes: [{ stage: 1, displayTitle: task.title, keyPoint: summary, body, example: '', supplement: '', echoResponse: '', clozePhrases: [] }],
        questions: [],
        videoTitle: task.title,
        videoUrl: video?.pageUrl || '',
        publicationStatus: 'published',
        adminMemo: '動画会員サイトのタスクから自動で作成した学びのページ',
      },
    }]
  }

  // これまでの呼び出し方（1つだけ）。複数あるときは最初のページ
  function learningBookFor(data, task, archive) {
    return learningBooksFor(data, task, archive)[0]
  }

  // 学びのページの中身を読み込む（同じページは一度だけ）。読み込めなければ例外
  const loadedPages = new Map()
  function loadCatalogPage(entry) {
    if (!entry || entry.builtIn) return Promise.reject(new Error('読み込むページがありません'))
    const key = `${entry.id}@${entry.rev}`
    if (loadedPages.has(key)) return loadedPages.get(key)
    const url = new URL(`../learning-books/pages/${encodeURIComponent(entry.id)}.json?v=${encodeURIComponent(entry.rev)}`, SCRIPT_URL)
    // 通信が止まったままにならないよう、20秒で打ち切る（打ち切ったら、次に頼まれたとき読み込み直す）
    const controller = typeof AbortController === 'function' ? new AbortController() : null
    const timer = controller ? setTimeout(() => controller.abort(), 20000) : 0
    const request = fetch(url.href, { credentials: 'same-origin', headers: { Accept: 'application/json' }, ...(controller ? { signal: controller.signal } : {}) })
      .then((response) => {
        if (!response.ok) throw new Error(`学びのページを読み込めませんでした（${response.status}）`)
        return response.json()
      })
      .then((book) => {
        const valid = book && typeof book === 'object' && book.id === entry.id && book.catalog === 'drive'
          && Array.isArray(book.volumes) && book.volumes.length === 3 && Array.isArray(book.questions) && book.questions.length === 5
        if (!valid) throw new Error('学びのページの形式が正しくありません')
        return book
      })
      .finally(() => clearTimeout(timer))
    loadedPages.set(key, request)
    // 失敗したときは、次に頼まれたとき読み込み直す
    request.catch(() => { if (loadedPages.get(key) === request) loadedPages.delete(key) })
    return request
  }

  // 学びのページ獲得前クイズ（learning-books/quizzes/<id>.json）を読み込む（同じクイズは一度だけ）。
  // 一覧の quiz（クイズの版）がないページには、クイズがない。読み込めない・形が正しくなければ例外
  const loadedQuizzes = new Map()
  function hasQuiz(entry) {
    return Boolean(entry) && typeof entry.quiz === 'string' && /^[0-9a-f]{6,}$/.test(entry.quiz)
  }
  function loadQuiz(entry) {
    if (!hasQuiz(entry)) return Promise.reject(new Error('このページにはクイズがありません'))
    const key = `${entry.id}@${entry.quiz}`
    if (loadedQuizzes.has(key)) return loadedQuizzes.get(key)
    const url = new URL(`../learning-books/quizzes/${encodeURIComponent(entry.id)}.json?v=${encodeURIComponent(entry.quiz)}`, SCRIPT_URL)
    const controller = typeof AbortController === 'function' ? new AbortController() : null
    const timer = controller ? setTimeout(() => controller.abort(), 20000) : 0
    const request = fetch(url.href, { credentials: 'same-origin', headers: { Accept: 'application/json' }, ...(controller ? { signal: controller.signal } : {}) })
      .then((response) => {
        if (!response.ok) throw new Error(`クイズを読み込めませんでした（${response.status}）`)
        return response.json()
      })
      .then((quiz) => {
        const api = window.MeguruLearningPages
        if (!api?.validQuiz?.(quiz, entry.id)) throw new Error('クイズの形式が正しくありません')
        return quiz
      })
      .finally(() => clearTimeout(timer))
    loadedQuizzes.set(key, request)
    request.catch(() => { if (loadedQuizzes.get(key) === request) loadedQuizzes.delete(key) })
    return request
  }

  // ─── 読み込み（CSV / JSON）と書き出し ───

  function parseCsv(input) {
    const source = String(input || '').replace(/^﻿/, '')
    const rows = []
    let row = []
    let field = ''
    let quoted = false
    for (let index = 0; index < source.length; index += 1) {
      const char = source[index]
      if (quoted) {
        if (char === '"' && source[index + 1] === '"') { field += '"'; index += 1 } else if (char === '"') quoted = false
        else field += char
      } else if (char === '"' && field === '') quoted = true
      else if (char === ',') { row.push(field); field = '' } else if (char === '\n' || char === '\r') {
        if (char === '\r' && source[index + 1] === '\n') index += 1
        row.push(field); rows.push(row); row = []; field = ''
      } else field += char
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row) }
    const nonEmpty = rows.filter((cells) => cells.some((cell) => cell.trim() !== ''))
    if (nonEmpty.length < 1) return []
    const headers = nonEmpty[0].map((header) => header.trim())
    return nonEmpty.slice(1).map((cells) => Object.fromEntries(headers.map((header, index) => [header, cells[index] ?? ''])))
  }

  // vimeo_embed_code → vimeoEmbedCode のように、列名の書き方の違いをそろえる
  function camel(name) {
    const value = String(name || '').trim().replace(/^["'`]|["'`]$/g, '')
    if (!value.includes('_')) return value.charAt(0).toLowerCase() + value.slice(1)
    return value.toLowerCase().replace(/_([a-z0-9])/g, (_, char) => char.toUpperCase())
  }

  function camelRows(rows) {
    return rows.map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [camel(key), value === null ? '' : value])))
  }

  function tableKind(rows, fileName = '') {
    const name = String(fileName).toLowerCase()
    if (/task/.test(name)) return 'tasks'
    if (/topic/.test(name)) return 'topics'
    if (/categor/.test(name)) return 'categories'
    const keys = new Set(Object.keys(rows[0] || {}))
    if (keys.has('title') && (keys.has('vimeoEmbedCode') || keys.has('categoryId'))) return 'tasks'
    if (keys.has('name') && keys.has('categoryId')) return 'topics'
    if (keys.has('name')) return 'categories'
    return null
  }

  // files: [{ name, text }]。読み込んだ表で、現在のデータの同じ表を置き換える
  function importFiles(files, base = read()) {
    const tables = {}
    const notes = []
    for (const file of files) {
      const raw = String(file?.text || '').trim()
      if (!raw) continue
      if (raw.startsWith('{') || raw.startsWith('[')) {
        let parsed
        try { parsed = JSON.parse(raw) } catch { throw new Error(`「${file.name}」を JSON として読めませんでした`) }
        if (Array.isArray(parsed)) {
          const rows = camelRows(parsed)
          const kind = tableKind(rows, file.name)
          if (!kind) throw new Error(`「${file.name}」がカテゴリ・トピック・タスクのどの表か判断できませんでした`)
          tables[kind] = rows
        } else {
          for (const kind of ['categories', 'topics', 'tasks']) if (Array.isArray(parsed[kind])) tables[kind] = camelRows(parsed[kind])
          if (parsed.durations && typeof parsed.durations === 'object') tables.durations = parsed.durations
          if (!tables.categories && !tables.topics && !tables.tasks) throw new Error(`「${file.name}」にカテゴリ・トピック・タスクの表が見つかりませんでした`)
        }
      } else {
        const rows = camelRows(parseCsv(raw))
        if (!rows.length) throw new Error(`「${file.name}」に行がありませんでした`)
        const kind = tableKind(rows, file.name)
        if (!kind) throw new Error(`「${file.name}」がカテゴリ・トピック・タスクのどの表か判断できませんでした（1行目に列名が必要です）`)
        tables[kind] = rows
      }
    }
    if (!tables.categories && !tables.topics && !tables.tasks) throw new Error('読み込めるファイルがありませんでした')
    const next = normalize({
      categories: tables.categories || base.categories,
      topics: tables.topics || base.topics,
      tasks: tables.tasks || base.tasks,
      durations: { ...base.durations, ...(tables.durations || {}) },
    })
    const categoryIds = new Set(next.categories.map((category) => String(category.id)))
    const orphanTasks = next.tasks.filter((task) => !categoryIds.has(String(task.categoryId))).length
    const withoutVideo = next.tasks.filter((task) => !vimeo(task.vimeoEmbedCode)).length
    const orphanTopics = next.topics.filter((topic) => !categoryIds.has(String(topic.categoryId))).length
    if (orphanTasks) notes.push(`カテゴリが見つからないタスクが${orphanTasks}件あります（一覧には表示されません）`)
    if (orphanTopics) notes.push(`カテゴリが見つからないトピックが${orphanTopics}件あります（トピックの表も一緒に読み込むと揃います）`)
    if (withoutVideo) notes.push(`Vimeo動画が設定されていないタスクが${withoutVideo}件あります`)
    return {
      data: next,
      replaced: ['categories', 'topics', 'tasks'].filter((kind) => tables[kind]),
      counts: { categories: next.categories.length, topics: next.topics.length, tasks: next.tasks.length },
      notes,
    }
  }

  function exportJson(data = read()) {
    const { format, version, categories, topics, tasks, durations } = normalize(data)
    return JSON.stringify({ format, version, exportedAt: new Date().toISOString(), categories, topics, tasks, durations }, null, 2)
  }

  // video-site-data.js をこの内容に置き換えると、全員の画面に反映される
  function exportPublishedScript(data = read()) {
    const { format, version, categories, topics, tasks, durations } = normalize(data)
    const body = JSON.stringify({ format, version, updatedAt: new Date().toISOString(), categories, topics, tasks, durations }, null, 2)
    return `// 動画会員サイト（学びの庭の動画一覧）の公開データ。全体管理の「動画会員サイト管理」から書き出したもの。\nwindow.MEGURU_VIDEO_SITE_DATA = ${body}\n`
  }

  window.MeguruVideoSite = Object.freeze({
    DRAFT_KEY,
    PROGRESS_KEY,
    ASSETS,
    DEFAULTS,
    shared,
    read,
    write,
    lastSave,
    isSaving,
    saveStatus,
    published,
    hasDraft,
    discardDraft,
    normalize,
    nextId,
    guessAsset,
    categoriesForAsset,
    topicsForCategory,
    groupsForCategory,
    orderedTasks,
    findTask,
    findCategory,
    findTopic,
    sameId,
    vimeo,
    formUrl,
    formEmbedUrl,
    embedSrc,
    sanitizeHtml,
    plainText,
    escapeHtml,
    durationFor,
    estimatedDisplay,
    fetchDuration,
    readProgress,
    taskProgress,
    updateTaskProgress,
    isCompleted,
    categoryPercent,
    learningBookFor,
    learningBooksFor,
    catalogEntries,
    catalogLoaded,
    catalogEntry,
    loadCatalogPage,
    hasQuiz,
    loadQuiz,
    parseCsv,
    importFiles,
    exportJson,
    exportPublishedScript,
  })
})()
