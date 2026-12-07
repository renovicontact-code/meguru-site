// 動画会員サイトのデータと進み具合。学びの庭（会員の画面）と全体管理（管理画面）の両方から使う。
//   データ … video-site-data.js の公開データ。管理画面で編集すると、そのブラウザでは編集内容（下書き）を優先して表示する
//   進み具合 … タスクの完了・動画の視聴完了・実践プランニング・再生位置。このブラウザに保存する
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

  function readJson(key) {
    try { return JSON.parse(storage()?.getItem(key) || 'null') } catch { return null }
  }

  function published() {
    return normalize(clone(window.MEGURU_VIDEO_SITE_DATA || {}))
  }

  function hasDraft() {
    const saved = readJson(DRAFT_KEY)
    return Boolean(saved && saved.format === FORMAT)
  }

  // 会員の画面にも管理画面にも、そのブラウザの下書きがあれば下書きを、なければ公開データを使う
  function read() {
    const saved = readJson(DRAFT_KEY)
    if (saved && saved.format === FORMAT) {
      const data = normalize(saved)
      data.durations = { ...published().durations, ...data.durations }
      return data
    }
    return published()
  }

  function write(input) {
    const next = normalize({ ...input, updatedAt: new Date().toISOString() })
    const raw = JSON.stringify(next)
    storage().setItem(DRAFT_KEY, raw)
    if (storage().getItem(DRAFT_KEY) !== raw) throw new Error('保存内容を確認できませんでした')
    window.dispatchEvent(new CustomEvent('meguru:video-site-updated'))
    return next
  }

  function discardDraft() {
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

  // タスクで獲得する「学びのページ」。管理画面で既存の学びのページを選んでいればそれを、なければ動画の概要から作る
  function learningBookFor(data, task) {
    const api = window.MeguruLearningPages
    const category = findCategory(data, task.categoryId)
    const linkedId = String(task.learningBookId || '').trim()
    if (linkedId && api) {
      let archive = {}
      try { archive = api.migrateArchive(JSON.parse(storage()?.getItem('meguru-echo-archive-v1') || '{}')) } catch { archive = {} }
      const linked = [...(archive.catalogBooks || []), ...(archive.books || [])].find((book) => book.id === linkedId)
        || (linkedId === INITIAL_BOOK_ID ? api.cloneDefaultBook() : null)
      if (linked && linked.publicationStatus !== 'draft') return { id: linked.id, book: null }
    }
    const video = vimeo(task.vimeoEmbedCode)
    const body = plainText(task.description) || `${task.title}の動画で学んだ内容です。`
    const summary = body.split(/\n+/)[0].slice(0, 140)
    const id = `VIDEO-TASK-${String(task.id).replace(/[^A-Za-z0-9_-]/g, '')}`
    return {
      id,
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
    }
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
    read,
    write,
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
    parseCsv,
    importFiles,
    exportJson,
    exportPublishedScript,
  })
})()
