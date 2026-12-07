// 動画会員サイトの会員画面。既存の動画会員サイトと同じ流れで、
//   資産を選ぶ → タスク一覧（トピックごとに折りたたみ）→ 動画の画面（動画・概要・実践プランニング・完了）
// と進む。表示する内容は meguru/video-site.js（公開データ＋管理画面の下書き）から読む。
// 画面の切り替えは URL の # で行う（#asset=financial / #task=12）。戻るボタンでも一覧へ戻れる。
(() => {
  'use strict'

  const site = window.MeguruVideoSite
  const menuSection = document.getElementById('asset-menu')
  const taskSection = document.getElementById('task-detail')
  const menuRoot = document.getElementById('vs-menu')
  const taskRoot = document.getElementById('vs-task')
  const toast = document.getElementById('vs-toast')
  const embedOverlay = document.getElementById('vs-embed')
  if (!site || !menuSection || !taskSection || !menuRoot || !taskRoot) return

  const RESTORE_KEY = 'meguru-video-site-list-restore-v1'
  const MIN_RESUME_SECONDS = 5
  const END_BUFFER_SECONDS = 10
  const SAVE_INTERVAL_SECONDS = 10
  const COMPLETION_RATIO = 0.98
  const ASSET_IDS = site.ASSETS.map((asset) => asset.id)

  const icon = {
    left: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>',
    right: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>',
    down: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 9 7 7 7-7"/></svg>',
    check: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.7 2.7L16.2 9"/></svg>',
    circle: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/></svg>',
    help: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.2a2.5 2.5 0 1 1 3.9 2c-.9.6-1.5 1.2-1.5 2.4M12 16.8h.01"/></svg>',
    clock: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    play: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M10 8.6v6.8l5.4-3.4z"/></svg>',
    clipboard: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4.5" width="12" height="16" rx="2"/><path d="M9.5 4.5h5v3h-5zM9 11.5h6M9 15h4"/></svg>',
    book: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6c-2.5-2-6.3-2-9-1v14c3-1.1 6.2-1 9 1 2.8-2 6-2.1 9-1V5c-2.7-1-6.5-1-9 1zM12 6v14"/></svg>',
    search: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>',
    close: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    external: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 5h5v5M19 5l-8 8M18 14v5H5V6h5"/></svg>',
    sparkle: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5 13.8 10l6.7 2-6.7 2L12 20.5 10.2 14l-6.7-2 6.7-2z"/></svg>',
    lock: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>',
  }

  let data = site.read()
  let currentAsset = null
  let currentTask = null
  let collapsed = new Map()
  let search = { query: '', status: 'all', topic: 'all' }
  let player = null
  let toastTimer = 0

  // 物語（シーン3）を終えるまでは、どの資産の動画一覧も見られるが、再生できるのは1つ目の動画だけにする。
  // 1つ目の動画は、シーン2のあとに見る物語の最初の動画と同じ。物語の途中では物語の動画の画面で再生し、
  // 学習を終えると、これまでどおり獲得の演出からシーン3へ進む。
  // シーン3を終えると、すべての動画を再生できる。物語の続きの動画（シーン4へ進む）は、シーン4を終えるまで一覧の上に出す。
  const catalog = window.MeguruVideoCatalog || null
  const LOCKED_MESSAGE = 'この動画はまだ見れません。物語を進めると見られるようになります。'
  // 物語の途中（シーン4を終えるまで）か
  const storyInProgress = () => Boolean(catalog && !catalog.allUnlocked)
  // 動画の再生とカテゴリーを制限している（シーン3を終えるまで）か
  const storyLocked = () => storyInProgress() && !catalog.videosUnlocked
  const storyEntry = () => catalog?.entries?.find((entry) => entry.key === catalog.currentKey) || null
  // シーン2のあと、最初の動画をまだ学習中（シーン3より前）か
  const storyAtFirst = () => storyLocked() && catalog.currentKey === 'scene2'

  // 1つ目の動画：物語の最初の動画と同じ Vimeo 動画のタスク。見つからなければ、一覧のいちばん最初のタスク
  function firstTask() {
    const story = site.vimeo(catalog?.entries?.find((entry) => entry.key === 'scene2')?.url || '')
    if (story) {
      const match = data.tasks.find((task) => site.vimeo(task.vimeoEmbedCode)?.id === story.id)
      if (match) return match
    }
    for (const asset of ASSET_IDS) {
      for (const category of site.categoriesForAsset(data, asset)) {
        const tasks = site.orderedTasks(data, category.id)
        if (tasks.length) return tasks[0]
      }
    }
    return null
  }
  const isFirstTask = (task) => Boolean(task) && site.sameId(task.id, firstTask()?.id)
  const isPlayable = (task) => !storyLocked() || isFirstTask(task)
  const opensStory = (task) => storyAtFirst() && isFirstTask(task)

  // 物語の途中は、1つ目の動画がある資産（金融資産）では、そのカテゴリー（初心者タスク）だけを開けるようにする。
  // ほかの資産は、これまでどおり一覧を見られる（再生できるのは1つ目の動画だけ）。
  const CATEGORY_LOCKED_MESSAGE = 'このカテゴリーはまだ開けません。物語を進めると開けるようになります。'
  function categoryOpenable(category) {
    if (!storyLocked()) return true
    const first = firstTask()
    const home = first ? site.findCategory(data, first.categoryId) : null
    if (!home || home.asset !== category.asset) return true
    return site.sameId(category.id, home.id)
  }

  // 物語の動画の画面を開く（ブラウザの「戻る」で、開く前の一覧へ戻れる）
  function openStoryLesson({ replace = false } = {}) {
    if (!catalog) return
    destroyPlayer()
    currentTask = null
    if (window.location.hash !== '#lesson') window.history[replace ? 'replaceState' : 'pushState'](null, '', '#lesson')
    setView('home')
    catalog.openEntry(catalog.currentKey)
  }

  // 物語の最初の動画を学習済みなら、一覧の1つ目の動画も完了にしておく（一度だけ。あとで未完了に戻すこともできる）
  function syncStoryProgress() {
    const scene2 = catalog?.entries?.find((entry) => entry.key === 'scene2')
    const first = firstTask()
    if (!scene2?.completed || !first) return
    const progress = site.taskProgress(first.id)
    if (progress.fromStoryAt) return
    const now = new Date().toISOString()
    try {
      site.updateTaskProgress(first.id, {
        completedAt: progress.completedAt || now,
        videoWatchedAt: progress.videoWatchedAt || now,
        fromStoryAt: now,
      })
    } catch { /* 表示の完了印だけなので、保存できなくても続ける */ }
  }

  const esc = site.escapeHtml
  const rich = (html) => site.sanitizeHtml(html)
  const assetInfo = (id) => site.ASSETS.find((asset) => asset.id === id) || site.ASSETS[0]
  const reduced = () => Boolean(window.MeguruMotion?.reduced?.())
  const normalizeText = (value) => String(value || '').normalize('NFKC').toLowerCase().trim()

  function showToast(message) {
    if (!toast) return
    window.clearTimeout(toastTimer)
    toast.textContent = message
    toast.hidden = false
    toast.classList.remove('is-visible')
    void toast.offsetWidth
    toast.classList.add('is-visible')
    toastTimer = window.setTimeout(() => {
      toast.classList.remove('is-visible')
      toastTimer = window.setTimeout(() => { toast.hidden = true }, 260)
    }, 3600)
  }

  function revealItems(root) {
    if (reduced()) return
    const items = [...root.querySelectorAll('[data-motion-item]')]
    items.forEach((element, index) => {
      element.animate([
        { opacity: 0, transform: 'translateY(10px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ], { duration: 420, delay: Math.min(index, 10) * 45, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' })
    })
  }

  // ─── 画面の切り替え ───

  function parseHash() {
    let value = ''
    try { value = decodeURIComponent(window.location.hash.slice(1)) } catch { value = '' }
    const asset = value.match(/^asset=([a-z]+)$/)
    if (asset && ASSET_IDS.includes(asset[1])) return { view: 'menu', asset: asset[1] }
    const task = value.match(/^task=([A-Za-z0-9_-]{1,64})$/)
    if (task) return { view: 'task', id: task[1] }
    return { view: 'home' }
  }

  function closeLessonIfOpen() {
    if (document.body.classList.contains('is-video-player-open')) window.MeguruVideoCatalog?.backToCatalog?.()
  }

  function setView(view) {
    const open = view === 'menu' || view === 'task'
    document.body.classList.toggle('is-video-site-open', open)
    menuSection.hidden = view !== 'menu'
    taskSection.hidden = view !== 'task'
    document.getElementById('garden-nav-home')?.setAttribute('aria-current', 'page')
  }

  function route() {
    const next = parseHash()
    if (next.view !== 'task') destroyPlayer()
    if (next.view === 'home') {
      currentTask = null
      setView('home')
      return
    }
    closeLessonIfOpen()
    data = site.read()
    if (next.view === 'menu') {
      const restoring = currentAsset === next.asset || readRestore()?.asset === next.asset
      currentAsset = next.asset
      currentTask = null
      setView('menu')
      renderMenu(restoring)
      return
    }
    const task = site.findTask(data, next.id)
    if (!task) {
      setView('task')
      taskRoot.innerHTML = `<div class="vs-missing panel" data-motion-item><h1 id="vs-task-title">タスクが見つかりません。</h1><p>削除されたか、まだ公開されていない動画です。</p><a class="secondary" href="#garden-home">学びの庭へ戻る</a></div>`
      document.querySelector('[data-vs-task-name]').textContent = 'タスクが見つかりません'
      return
    }
    const taskAsset = site.findCategory(data, task.categoryId)?.asset || currentAsset || 'financial'
    if (!isPlayable(task)) {
      showToast(LOCKED_MESSAGE)
      window.location.replace(`#asset=${taskAsset}`)
      return
    }
    if (opensStory(task)) {
      openStoryLesson({ replace: true })
      return
    }
    currentTask = task
    currentAsset = taskAsset
    setView('task')
    renderTask(task)
  }

  function openAsset(asset) {
    if (!ASSET_IDS.includes(asset)) return false
    const target = `#asset=${asset}`
    if (window.location.hash === target) route()
    else window.location.hash = target
    return true
  }

  // ─── タスク一覧 ───

  function readRestore() {
    try { return JSON.parse(window.sessionStorage.getItem(RESTORE_KEY) || 'null') } catch { return null }
  }

  function saveRestore() {
    if (!currentAsset) return
    try {
      window.sessionStorage.setItem(RESTORE_KEY, JSON.stringify({
        asset: currentAsset,
        scrollY: window.scrollY,
        open: [...collapsed.entries()].filter(([, isCollapsed]) => !isCollapsed).map(([key]) => key),
      }))
    } catch { /* 一覧の開閉を覚えておけないだけで、表示は続ける */ }
  }

  function taskRowHtml(task, number, category) {
    const done = site.isCompleted(task.id)
    const estimate = site.estimatedDisplay(data, task)
    const color = category?.iconColor || assetInfo(currentAsset).color
    const locked = !isPlayable(task)
    const story = opensStory(task)
    const playableNow = storyLocked() && !locked
    return `<a class="vs-task-row${done ? ' is-complete' : ''}${locked ? ' is-locked' : ''}${playableNow ? ' is-now' : ''}" href="#task=${encodeURIComponent(task.id)}" data-task-id="${esc(task.id)}"${locked ? ' data-locked="true" aria-disabled="true"' : ''}${story ? ' data-story-open' : ''} style="--vs-icon:${esc(color)}">
      <span class="vs-task-status" aria-hidden="true">${locked ? icon.lock : done ? icon.check : icon.play}</span>
      <span class="vs-task-main">
        <span class="vs-task-titleline"><span class="vs-task-number">${String(number).padStart(2, '0')}</span><span class="vs-task-title">${esc(task.title)}</span></span>
        <span class="vs-task-meta">${playableNow ? `<span class="vs-now-chip">${story ? '今回の動画' : '再生できます'}</span>` : ''}<span class="vs-estimate" data-estimate-for="${esc(task.id)}" title="目安の所要時間"${estimate ? '' : ' hidden'}>${icon.clock}${esc(estimate)}</span>${done ? '<span class="vs-done-chip">完了</span>' : ''}</span>
      </span>
      <span class="vs-task-arrow" aria-hidden="true">${locked ? '' : icon.right}</span>
      <span class="sr-only">${done ? '（完了）' : ''}${locked ? '（まだ見れません）' : ''}</span>
    </a>`
  }

  // 物語の途中だけ、一覧の上に「今回の動画」を出す（物語の続きの動画は一覧にないため、ここから開く）
  function storyPanelHtml() {
    if (!storyInProgress()) return ''
    // シーン3のあとは、最初の動画も一覧から見られるので、出すのは物語の続きの動画だけ
    if (!storyLocked() && catalog.currentKey === 'scene2') return ''
    const first = firstTask()
    const title = storyAtFirst() ? first?.title || storyEntry()?.title : storyEntry()?.title
    if (!title) return ''
    const copy = storyAtFirst() ? '今は、この動画だけ再生できます。' : '物語の続きの動画です。'
    return `<section class="panel vs-story-now" aria-labelledby="vs-story-now-title" data-motion-item>
      <p class="level">今回の動画</p>
      <h2 id="vs-story-now-title">${esc(title)}</h2>
      <p class="vs-story-now-copy">${copy}</p>
      <button type="button" class="primary vs-story-now-button" data-story-open>${icon.play}<span>動画を見る</span></button>
    </section>`
  }

  // 完了率（%）。1本でも完了していれば 1% 以上、すべて完了したときだけ 100% にする
  function completionRate(done, total) {
    if (!total || done <= 0) return 0
    if (done >= total) return 100
    return Math.min(99, Math.max(1, Math.round(done / total * 100)))
  }

  // カテゴリー・トピックの見出しに出す完了率
  function rateHtml(done, total, className) {
    const percent = completionRate(done, total)
    return `<span class="${className}${percent === 100 ? ' is-done' : ''}" title="完了率"><span class="sr-only">完了率</span>${percent}%</span>`
  }

  function percentBlock(done, total) {
    const percent = completionRate(done, total)
    return `<div class="vs-progress-row">
      <span class="vs-count${percent === 100 ? ' is-done' : ''}">${percent === 100 ? icon.check : ''}完了率 <b>${percent}%</b></span>
      <span class="vs-progress" role="progressbar" aria-label="完了率" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}"><i style="transform:scaleX(${percent / 100})"></i></span>
    </div>`
  }

  function miniBar(done, total) {
    const percent = completionRate(done, total)
    return `<span class="vs-mini-progress${percent === 100 ? ' is-done' : ''}" aria-hidden="true"><i style="transform:scaleX(${percent / 100})"></i></span>`
  }

  function groupHtml(category, group, offset) {
    const key = `${category.id}:${group.topic ? group.topic.id ?? 'other' : 'all'}`
    const done = group.tasks.filter((task) => site.isCompleted(task.id)).length
    const rows = group.tasks.map((task, index) => taskRowHtml(task, offset + index + 1, category)).join('')
    if (!group.topic) {
      return `<div class="vs-topic is-plain" data-motion-item><div class="vs-topic-tasks">${rows}</div></div>`
    }
    if (!collapsed.has(key)) collapsed.set(key, true)
    const isCollapsed = collapsed.get(key)
    const panelId = `vs-topic-${String(key).replace(/[^A-Za-z0-9_-]/g, '-')}`
    const total = group.tasks.length
    const all = Boolean(total) && done >= total
    return `<div class="vs-topic${all ? ' is-complete' : ''}" data-motion-item>
      <button type="button" class="vs-topic-head" aria-expanded="${String(!isCollapsed)}" aria-controls="${panelId}" data-topic-key="${esc(key)}">
        <span class="vs-topic-copy">
          <span class="vs-topic-titleline"><span class="vs-topic-title">${esc(group.topic.name)}</span>${rateHtml(done, total, 'vs-topic-count')}</span>
          ${group.topic.description ? `<span class="vs-topic-description">${rich(group.topic.description)}</span>` : ''}
        </span>
        <span class="vs-topic-chevron" aria-hidden="true">${icon.down}</span>
      </button>
      <div class="vs-topic-tasks" id="${panelId}"${isCollapsed ? ' hidden' : ''}>${rows}</div>
    </div>`
  }

  function categoryHtml(category, single) {
    const groups = site.groupsForCategory(data, category.id)
    const tasks = groups.flatMap((group) => group.tasks)
    const done = tasks.filter((task) => site.isCompleted(task.id)).length
    let offset = 0
    const body = groups.length
      ? groups.map((group) => {
        const html = groupHtml(category, group, offset)
        offset += group.tasks.length
        return html
      }).join('')
      : '<p class="vs-empty" data-motion-item>このカテゴリにはまだタスクがありません。</p>'
    if (single) return `<div class="vs-groups">${body}</div>`
    const headId = `vs-category-${String(category.id).replace(/[^A-Za-z0-9_-]/g, '-')}`
    const total = tasks.length
    const all = Boolean(total) && done >= total
    // 物語の途中で、まだ開けないカテゴリー：名前と完了率だけを出し、押すと案内を出す
    if (!categoryOpenable(category)) {
      return `<section class="vs-category is-locked" data-motion-item>
        <h2 class="vs-category-title"><button type="button" class="vs-category-head" id="${headId}" data-category-locked aria-disabled="true">
          <span class="vs-category-mark" aria-hidden="true">${icon.lock}</span>
          <span class="vs-category-copy"><span class="vs-category-name">${esc(category.name)}</span>${miniBar(done, total)}</span>
          ${rateHtml(done, total, 'vs-category-meta')}<span class="sr-only">（まだ開けません）</span>
        </button></h2>
      </section>`
    }
    const key = `cat:${category.id}`
    if (!collapsed.has(key)) collapsed.set(key, true)
    const isCollapsed = collapsed.get(key)
    return `<section class="vs-category${isCollapsed ? '' : ' is-open'}${all ? ' is-complete' : ''}" style="--vs-icon:${esc(category.iconColor)}" data-motion-item>
      <h2 class="vs-category-title"><button type="button" class="vs-category-head" id="${headId}" aria-expanded="${String(!isCollapsed)}" aria-controls="${headId}-body" data-category-key="${esc(key)}">
        <span class="vs-category-mark" aria-hidden="true">${all ? icon.check : icon.play}</span>
        <span class="vs-category-copy"><span class="vs-category-name">${esc(category.name)}</span>${miniBar(done, total)}</span>
        ${rateHtml(done, total, 'vs-category-meta')}
        <span class="vs-category-chevron" aria-hidden="true">${icon.down}</span>
      </button></h2>
      <div class="vs-category-body" id="${headId}-body"${isCollapsed ? ' hidden' : ''}>
        ${category.description ? `<div class="vs-rich vs-category-description">${rich(category.description)}</div>` : ''}
        ${category.headerText ? `<div class="vs-header-text vs-rich">${rich(category.headerText)}</div>` : ''}
        <div class="vs-groups">${body}</div>
      </div>
    </section>`
  }

  function searchResultsHtml(categories) {
    const query = normalizeText(search.query)
    const results = []
    for (const category of categories) {
      site.orderedTasks(data, category.id).forEach((task, index) => {
        const done = site.isCompleted(task.id)
        if (search.status === 'done' && !done) return
        if (search.status === 'todo' && done) return
        if (search.topic === 'none' && task.topicId !== null && site.findTopic(data, task.topicId)) return
        if (search.topic !== 'all' && search.topic !== 'none' && String(task.topicId) !== search.topic) return
        const topic = task.topicId === null ? null : site.findTopic(data, task.topicId)
        const haystack = normalizeText(`${task.title}\n${site.plainText(task.description)}\n${topic?.name || ''}\n${category.name}`)
        if (query && !haystack.includes(query)) return
        results.push(taskRowHtml(task, index + 1, category))
      })
    }
    if (!results.length) return '<div class="vs-search-empty" data-motion-item><strong>該当するタスクがありません。</strong><p>キーワードや絞り込み条件を変えてみてください。</p></div>'
    return `<p class="vs-search-count">${results.length}件のタスク</p><div class="vs-topic is-plain is-results" data-motion-item><div class="vs-topic-tasks">${results.join('')}</div></div>`
  }

  function renderMenu(restoring = false) {
    const asset = assetInfo(currentAsset)
    const categories = site.categoriesForAsset(data, asset.id)
    const single = categories.length === 1 && categoryOpenable(categories[0]) ? categories[0] : null
    const openCategories = categories.filter(categoryOpenable)
    const tasks = categories.flatMap((category) => site.orderedTasks(data, category.id))
    const openTasks = openCategories.flatMap((category) => site.orderedTasks(data, category.id))
    const done = tasks.filter((task) => site.isCompleted(task.id)).length
    const topics = openCategories.flatMap((category) => site.topicsForCategory(data, category.id))
    const restore = restoring ? readRestore() : null
    if (restore?.asset === asset.id) {
      collapsed = new Map()
      for (const key of restore.open || []) collapsed.set(key, false)
    } else if (!restoring) {
      collapsed = new Map()
      search = { query: '', status: 'all', topic: 'all' }
      // 最初に開いておく場所：物語の途中は1つ目の動画のカテゴリーとトピック。それ以外は、未完了の動画がある最初のカテゴリー
      const first = storyLocked() ? firstTask() : null
      if (first && categories.some((category) => site.sameId(category.id, first.categoryId))) {
        const topicKnown = first.topicId !== null && site.findTopic(data, first.topicId)
        collapsed.set(`cat:${first.categoryId}`, false)
        collapsed.set(`${first.categoryId}:${topicKnown ? first.topicId : 'other'}`, false)
      } else {
        const target = openCategories.find((category) => site.orderedTasks(data, category.id).some((task) => !site.isCompleted(task.id))) || openCategories[0]
        if (target) collapsed.set(`cat:${target.id}`, false)
      }
    }
    menuSection.dataset.asset = asset.id
    document.querySelectorAll('[data-vs-asset-name]').forEach((element) => { element.textContent = asset.label })
    const searching = Boolean(search.query.trim()) || search.status !== 'all' || search.topic !== 'all'
    menuRoot.innerHTML = `
      <header class="vs-menu-head" data-motion-item>
        <a class="vs-back" href="#garden-home">${icon.left}<span>資産を選びなおす</span></a>
        <h1 id="vs-menu-title" tabindex="-1">${esc(single ? single.name : asset.label)}</h1>
        ${single?.description ? `<div class="vs-rich vs-menu-description">${rich(single.description)}</div>` : ''}
        ${single?.headerText ? `<div class="vs-header-text vs-rich">${rich(single.headerText)}</div>` : ''}
        ${tasks.length ? percentBlock(done, tasks.length) : ''}
      </header>
      ${storyPanelHtml()}
      ${openTasks.length ? `<form class="vs-search panel" role="search" data-motion-item>
        <label class="vs-search-label sr-only" for="vs-search-input">動画を探す</label>
        <div class="vs-search-field">${icon.search}<input id="vs-search-input" type="search" value="${esc(search.query)}" placeholder="動画を探す" autocomplete="off"><button type="button" class="vs-search-clear" aria-label="検索文字を消す"${search.query ? '' : ' hidden'}>${icon.close}</button></div>
        <div class="vs-search-filters">
          ${topics.length ? `<label><span>トピック</span><select id="vs-search-topic" aria-label="トピックで絞り込む"><option value="all">すべてのトピック</option><option value="none">トピック未設定</option>${topics.map((topic) => `<option value="${esc(topic.id)}"${String(topic.id) === search.topic ? ' selected' : ''}>${esc(topic.name)}</option>`).join('')}</select></label>` : ''}
          <label><span>学習状況</span><select id="vs-search-status" aria-label="学習状況で絞り込む"><option value="all">すべての状況</option><option value="done"${search.status === 'done' ? ' selected' : ''}>完了</option><option value="todo"${search.status === 'todo' ? ' selected' : ''}>未完了</option></select></label>
          <button type="button" class="vs-search-reset"${searching ? '' : ' hidden'}>条件をクリア</button>
        </div>
      </form>` : ''}
      <div class="vs-menu-body" aria-live="polite">
        ${searching ? searchResultsHtml(openCategories) : categories.length ? categories.map((category) => categoryHtml(category, single === category)).join('') : '<p class="vs-empty" data-motion-item>この資産の動画はまだありません。</p>'}
      </div>`
    if (topics.length) document.getElementById('vs-search-topic').value = search.topic
    bindMenu()
    if (restore?.asset === asset.id && typeof restore.scrollY === 'number') {
      window.requestAnimationFrame(() => window.scrollTo({ top: restore.scrollY, behavior: 'instant' }))
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' })
      revealItems(menuRoot)
    }
    try { window.sessionStorage.removeItem(RESTORE_KEY) } catch { /* 次回は先頭から表示する */ }
    fillEstimates(openTasks)
  }

  // 目安所要時間が未取得の動画は、Vimeo から再生時間を取得してから表示する
  function fillEstimates(tasks) {
    for (const task of tasks) {
      if (site.estimatedDisplay(data, task)) continue
      void site.fetchDuration(task).then(() => {
        const label = site.estimatedDisplay(data, task)
        if (!label) return
        document.querySelectorAll(`[data-estimate-for="${CSS.escape(String(task.id))}"]`).forEach((element) => {
          element.innerHTML = `${icon.clock}${esc(label)}`
          element.hidden = false
        })
      })
    }
  }

  function bindMenu() {
    menuRoot.querySelectorAll('.vs-category-head[data-category-key]').forEach((button) => {
      button.addEventListener('click', () => {
        const key = button.dataset.categoryKey
        const panel = document.getElementById(button.getAttribute('aria-controls'))
        const nowCollapsed = !collapsed.get(key)
        collapsed.set(key, nowCollapsed)
        button.setAttribute('aria-expanded', String(!nowCollapsed))
        button.closest('.vs-category')?.classList.toggle('is-open', !nowCollapsed)
        if (!panel) return
        panel.hidden = nowCollapsed
        if (!nowCollapsed && !reduced()) {
          panel.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 260, easing: 'cubic-bezier(.22,1,.36,1)' })
        }
      })
    })
    menuRoot.querySelectorAll('.vs-topic-head').forEach((button) => {
      button.addEventListener('click', () => {
        const key = button.dataset.topicKey
        const panel = document.getElementById(button.getAttribute('aria-controls'))
        const nowCollapsed = !collapsed.get(key)
        collapsed.set(key, nowCollapsed)
        button.setAttribute('aria-expanded', String(!nowCollapsed))
        if (!panel) return
        panel.hidden = nowCollapsed
        if (!nowCollapsed && !reduced()) {
          panel.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 260, easing: 'cubic-bezier(.22,1,.36,1)' })
          revealRows(panel)
        }
      })
    })
    menuRoot.querySelectorAll('.vs-task-row').forEach((row) => {
      row.addEventListener('click', () => saveRestore())
    })
    const form = menuRoot.querySelector('.vs-search')
    if (!form) return
    const input = form.querySelector('#vs-search-input')
    const rerender = () => {
      const position = input.selectionStart
      const hadFocus = document.activeElement === input
      renderMenu(true)
      const nextInput = document.getElementById('vs-search-input')
      if (nextInput && hadFocus) {
        nextInput.focus({ preventScroll: true })
        try { nextInput.setSelectionRange(position, position) } catch { /* search 欄の種類によっては位置を戻せない */ }
      }
    }
    form.addEventListener('submit', (event) => event.preventDefault())
    input.addEventListener('input', () => {
      search.query = input.value
      rerender()
    })
    form.querySelector('.vs-search-clear')?.addEventListener('click', () => { search.query = ''; renderMenu(true); document.getElementById('vs-search-input')?.focus() })
    form.querySelector('#vs-search-status')?.addEventListener('change', (event) => { search.status = event.target.value; renderMenu(true) })
    form.querySelector('#vs-search-topic')?.addEventListener('change', (event) => { search.topic = event.target.value; renderMenu(true) })
    form.querySelector('.vs-search-reset')?.addEventListener('click', () => { search = { query: '', status: 'all', topic: 'all' }; renderMenu(true) })
  }

  function revealRows(panel) {
    [...panel.querySelectorAll('.vs-task-row')].forEach((row, index) => {
      row.animate([{ opacity: 0, transform: 'translateX(-6px)' }, { opacity: 1, transform: 'translateX(0)' }], { duration: 300, delay: Math.min(index, 8) * 35, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' })
    })
  }

  // ─── 動画の画面 ───

  function formatTime(value) {
    const seconds = Math.max(0, Math.floor(Number(value) || 0))
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
  }

  function resumePosition(saved, duration) {
    const position = Math.max(0, Math.floor(Number(saved) || 0))
    if (position < MIN_RESUME_SECONDS) return null
    if (!Number.isFinite(duration) || duration <= 0) return position
    if (position >= Math.max(0, Math.floor(duration) - END_BUFFER_SECONDS)) return null
    return Math.min(position, Math.floor(duration))
  }

  function nextTaskOf(task) {
    const ordered = site.orderedTasks(data, task.categoryId)
    const index = ordered.findIndex((item) => site.sameId(item.id, task.id))
    return index >= 0 ? ordered[index + 1] || null : null
  }

  function bookState(task) {
    const api = window.MeguruLearningPages
    if (!api) return { owned: false, id: '' }
    const { id } = site.learningBookFor(data, task)
    let archive = {}
    try { archive = api.migrateArchive(JSON.parse(localStorage.getItem('meguru-echo-archive-v1') || '{}')) } catch { archive = {} }
    const owned = (archive.books || []).find((book) => book.id === id)
    return { owned: Boolean(owned && api.acquiredStage(owned) >= 1), id }
  }

  function renderTask(task) {
    const category = site.findCategory(data, task.categoryId)
    const asset = assetInfo(category?.asset || currentAsset)
    const video = site.vimeo(task.vimeoEmbedCode)
    const watched = Boolean(site.taskProgress(task.id).videoWatchedAt)
    const topic = task.topicId !== null ? site.findTopic(data, task.topicId) : null
    taskSection.dataset.asset = asset.id
    document.querySelectorAll('[data-vs-asset-name]').forEach((element) => { element.textContent = asset.label })
    document.querySelectorAll('[data-vs-asset-link]').forEach((element) => { element.href = `#asset=${asset.id}` })
    document.querySelector('[data-vs-task-name]').textContent = task.title
    taskRoot.innerHTML = `
      <div class="vs-task-toolbar" data-motion-item>
        <a class="vs-back" href="#asset=${asset.id}" data-vs-back>${icon.left}<span>一覧へ戻る</span></a>
        <span id="vs-toolbar-state"></span>
      </div>
      <div class="lesson-head vs-task-head" data-motion-item>
        ${category ? `<p class="vs-task-category">${esc(category.name)}${topic ? ` ／ ${esc(topic.name)}` : ''}</p>` : ''}
        <h1 id="vs-task-title" tabindex="-1">${esc(task.title)}</h1>
      </div>
      ${video ? `<section class="lesson-media vs-video-block" aria-labelledby="vs-video-heading" data-motion-item>
        <h2 id="vs-video-heading" class="sr-only">動画</h2>
        <div class="vs-video-sticky">
          <div class="video-panel video-learning-frame vs-video-frame">
            <div class="vs-player" id="vs-player"></div>
            <div class="video-learning-loading" id="vs-video-loading" role="status">動画を読み込んでいます…</div>
          </div>
          <div class="vs-watch${watched ? ' is-watched' : ''}" id="vs-watch">
            <div class="vs-watch-bar"><i id="vs-watch-fill" style="transform:scaleX(${watched ? 1 : 0})"></i></div>
            <span id="vs-watch-label">${watched ? `${icon.check}視聴完了` : '視聴 0%'}</span>
          </div>
        </div>
        <p class="video-sound-hint" id="vs-sound-hint" role="status" hidden>音が出ないときは、動画の中の音量ボタン（スピーカーの印）をタップしてください。</p>
      </section>` : ''}
      ${task.description && rich(task.description) ? `<section class="panel vs-description vs-rich" aria-label="概要" data-motion-item>${rich(task.description)}</section>` : ''}
      <div id="vs-task-dynamic"></div>`
    document.querySelector('[data-vs-back]')?.addEventListener('click', () => { void savePosition(true) })
    renderTaskDynamic(task)
    window.scrollTo({ top: 0, behavior: 'instant' })
    revealItems(taskRoot)
    if (video) void setupPlayer(task, video)
  }

  // 動画より下（実践プランニング・達成状況・学びのページ・次のタスク）だけを描き直す。再生中の動画はそのまま
  function renderTaskDynamic(task) {
    const root = document.getElementById('vs-task-dynamic')
    if (!root) return
    const progress = site.taskProgress(task.id)
    const done = Boolean(progress.completedAt)
    const watched = Boolean(progress.videoWatchedAt) || Boolean(player?.watched && player.taskId === String(task.id))
    const planningDone = Boolean(progress.planningAt)
    const formLink = site.formUrl(task.googleFormEmbedCode)
    const formTarget = formLink || site.embedSrc(task.googleFormEmbedCode)
    const showPlanning = Boolean(task.googleFormEmbedCode) && (task.showPlanningTitle || task.showPlanningSubtitle || task.showPlanningButton)
    const badges = task.showVideoBadge || task.showPlanningBadge || task.showCompletionBadge
    const next = nextTaskOf(task)
    const page = bookState(task)
    const toolbarState = document.getElementById('vs-toolbar-state')
    if (toolbarState) toolbarState.innerHTML = done ? `<span class="vs-done-chip is-large">${icon.check}完了</span>` : ''
    root.innerHTML = `
      ${showPlanning ? `<section class="panel vs-planning${planningDone ? ' is-done' : ''}" aria-labelledby="vs-planning-title" data-motion-item>
        <div class="vs-planning-head">
          <span class="vs-planning-icon" aria-hidden="true">${icon.clipboard}</span>
          <div>
            ${task.showPlanningTitle ? `<h2 id="vs-planning-title">${esc(task.planningTitle || site.DEFAULTS.planningTitle)}</h2>` : '<h2 id="vs-planning-title" class="sr-only">実践プランニング</h2>'}
            ${task.showPlanningSubtitle ? `<div class="vs-rich vs-planning-copy">${rich(task.planningSubtitle || site.DEFAULTS.planningSubtitle)}</div>` : ''}
          </div>
        </div>
        ${task.showPlanningButton ? `<button type="button" class="primary vs-planning-button" id="vs-planning-open"${formTarget ? '' : ' disabled'}>${icon.clipboard}<span>${esc(task.planningButtonLabel || site.DEFAULTS.planningButtonLabel)}</span>${formLink ? icon.external : ''}</button>` : ''}
        ${formTarget ? '' : '<p class="vs-planning-note">フォームの埋め込みコードを確認できませんでした。管理画面で設定を確認してください。</p>'}
        ${planningDone && formTarget ? `<p class="vs-planning-note">${icon.check}実践プランニングを開きました。送信後は、このまま動画学習を続けられます。</p>` : ''}
      </section>` : ''}
      <section class="vs-complete" aria-label="タスクの完了" data-motion-item>
        ${badges ? `<div class="vs-badges">
          ${task.showVideoBadge ? `<span class="vs-badge${watched ? ' is-video' : ''}" data-badge="video"><b aria-hidden="true">${watched ? '🎥' : '○'}</b><span>動画視聴</span><small>${watched ? '完了' : '未完了'}</small></span>` : ''}
          ${task.showPlanningBadge ? `<span class="vs-badge${planningDone ? ' is-planning' : ''}" data-badge="planning"><b aria-hidden="true">${planningDone ? '📝' : '○'}</b><span>実践プランニング</span><small>${planningDone ? '完了' : '未完了'}</small></span>` : ''}
          ${task.showCompletionBadge ? `<span class="vs-badge${done ? ' is-complete' : ''}" data-badge="complete"><b aria-hidden="true">${done ? '✅' : '○'}</b><span>タスク完了</span><small>${done ? '完了' : '未完了'}</small></span>` : ''}
        </div>` : ''}
        ${task.showNextGuide ? `<div class="vs-next-guide vs-rich">${rich(task.nextGuideText || site.DEFAULTS.nextGuideText)}</div>` : ''}
        <div class="vs-complete-row">
          <button type="button" class="secondary vs-complete-toggle" id="vs-complete-toggle">${done ? `${icon.circle}未完了に戻す` : `${icon.check}タスクを完了する`}</button>
        </div>
      </section>
      <section class="panel vs-page${page.owned ? ' is-owned' : ''}" aria-labelledby="vs-page-title" data-motion-item>
        <div class="vs-page-copy">
          <h2 id="vs-page-title">${icon.sparkle}<span>「学びのページ」</span></h2>
          <p>${page.owned ? 'エコーの本に加わっています。' : '学習を完了すると、エコーの本に加わります。'}</p>
        </div>
        <div class="vs-page-actions">
          ${page.owned
            ? `<span class="vs-page-owned">${icon.check}獲得済み</span><a class="secondary" href="../echo-archive/index.html?collection=1">${icon.book}学びの書で読む</a>`
            : '<button type="button" class="primary" id="vs-acquire">学習を完了する</button>'}
        </div>
        <p class="video-learning-error" id="vs-acquire-error" role="alert"></p>
      </section>
      ${next && done && isPlayable(next) ? `<div class="vs-next" data-motion-item><a class="secondary vs-next-button" href="#task=${encodeURIComponent(next.id)}">次のタスクへ${icon.right}</a></div>` : ''}`
    bindTask(task)
  }

  function bindTask(task) {
    document.getElementById('vs-complete-toggle')?.addEventListener('click', () => {
      const done = site.isCompleted(task.id)
      try {
        site.updateTaskProgress(task.id, { completedAt: done ? undefined : new Date().toISOString() })
      } catch {
        showToast('完了の記録を保存できませんでした。もう一度お試しください。')
        return
      }
      showToast(done ? 'タスクを未完了に戻しました' : 'タスクを完了しました')
      renderTaskDynamic(task)
      document.getElementById('vs-complete-toggle')?.focus({ preventScroll: true })
    })
    document.getElementById('vs-planning-open')?.addEventListener('click', () => openPlanning(task))
    document.getElementById('vs-acquire')?.addEventListener('click', () => acquirePage(task))
  }

  function openPlanning(task) {
    const url = site.formUrl(task.googleFormEmbedCode)
    try { site.updateTaskProgress(task.id, { planningAt: site.taskProgress(task.id).planningAt || new Date().toISOString() }) } catch { /* フォームは開く */ }
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer')
      showToast('実践プランニングを別タブで開きました。送信後はこのタブで動画学習を続けられます。')
      renderTaskDynamic(task)
      return
    }
    const src = site.embedSrc(task.googleFormEmbedCode)
    if (!src || !embedOverlay) return
    void savePosition(true)
    player?.pause?.()
    embedOverlay.querySelector('[data-embed-title]').textContent = task.planningTitle || site.DEFAULTS.planningTitle
    const frame = document.createElement('iframe')
    frame.src = src
    frame.title = task.planningTitle || site.DEFAULTS.planningTitle
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups')
    frame.referrerPolicy = 'strict-origin-when-cross-origin'
    embedOverlay.querySelector('[data-embed-body]').replaceChildren(frame)
    embedOverlay.hidden = false
    document.body.classList.add('is-embed-open')
    embedOverlay.querySelector('[data-embed-close]')?.focus()
  }

  function closeEmbed() {
    if (!embedOverlay || embedOverlay.hidden) return
    embedOverlay.hidden = true
    embedOverlay.querySelector('[data-embed-body]').replaceChildren()
    document.body.classList.remove('is-embed-open')
    if (currentTask) renderTaskDynamic(currentTask)
  }

  function acquirePage(task) {
    const api = window.MeguruLearningPages
    const button = document.getElementById('vs-acquire')
    const errorText = document.getElementById('vs-acquire-error')
    if (!api || !button) return
    button.disabled = true
    errorText.textContent = ''
    const archiveRaw = localStorage.getItem('meguru-echo-archive-v1')
    const progressRaw = localStorage.getItem(site.PROGRESS_KEY)
    try {
      const now = new Date()
      const { id, book } = site.learningBookFor(data, task)
      let archive = api.migrateArchive(JSON.parse(archiveRaw || '{}'))
      if (book && !(archive.catalogBooks || []).some((item) => item.id === id)) {
        archive = { ...archive, catalogBooks: [{ ...book, discoveredAt: now.toISOString() }, ...(archive.catalogBooks || [])] }
      }
      const acquired = api.acquireInitialPage(archive, now, id)
      if (acquired.error || !acquired.book) throw new Error(acquired.error || '学びのページを保存できません')
      localStorage.setItem('meguru-echo-archive-v1', JSON.stringify(acquired.state))
      const saved = api.migrateArchive(JSON.parse(localStorage.getItem('meguru-echo-archive-v1') || '{}')).books?.find((item) => item.id === id)
      if (!saved || api.acquiredStage(saved) < 1) throw new Error('学びのページの保存確認に失敗')
      site.updateTaskProgress(task.id, { completedAt: site.taskProgress(task.id).completedAt || now.toISOString(), learningPageAt: now.toISOString() })
    } catch (caught) {
      try {
        if (archiveRaw === null) localStorage.removeItem('meguru-echo-archive-v1')
        else localStorage.setItem('meguru-echo-archive-v1', archiveRaw)
        if (progressRaw === null) localStorage.removeItem(site.PROGRESS_KEY)
        else localStorage.setItem(site.PROGRESS_KEY, progressRaw)
      } catch { /* 元の表示のまま、もう一度試せるようにする */ }
      button.disabled = false
      errorText.textContent = caught instanceof Error && caught.message.includes('公開') ? caught.message : '学習の完了と「学びのページ」を保存できませんでした。もう一度お試しください。'
      return
    }
    void savePosition(true)
    player?.pause?.()
    const ceremony = window.MeguruVideoCatalog?.playAcquisitionCeremony
    const afterCeremony = () => {
      if (currentTask && site.sameId(currentTask.id, task.id)) renderTaskDynamic(task)
      document.getElementById('vs-page-title')?.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' })
    }
    if (typeof ceremony === 'function') {
      ceremony({ nextLabel: 'この動画の画面へ戻る', onNext: afterCeremony, origin: document.querySelector('.vs-video-frame') })
    } else {
      afterCeremony()
      showToast('「学びのページ」を獲得しました')
    }
  }

  // ─── 動画プレイヤー（再生位置の保存・続きから再生・98％で視聴完了） ───

  let sdkLoading = null
  function loadVimeoSdk() {
    if (window.Vimeo?.Player) return Promise.resolve()
    if (sdkLoading) return sdkLoading
    sdkLoading = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://player.vimeo.com/api/player.js'
      script.async = true
      script.onload = () => resolve()
      script.onerror = () => { sdkLoading = null; reject(new Error('Vimeo SDK')) }
      document.head.appendChild(script)
    })
    return sdkLoading
  }

  function setWatch(percent, state = '') {
    const fill = document.getElementById('vs-watch-fill')
    const label = document.getElementById('vs-watch-label')
    if (!fill || !label) return
    if (state === 'watched') {
      fill.style.transform = 'scaleX(1)'
      label.innerHTML = `${icon.check}視聴完了`
      label.parentElement.classList.add('is-watched')
      return
    }
    fill.style.transform = `scaleX(${Math.max(0, Math.min(100, percent)) / 100})`
    label.textContent = state === 'error' ? '再生情報の接続を確認中' : `視聴 ${Math.max(0, Math.min(100, percent))}%`
  }

  async function savePosition(force = false) {
    const active = player
    if (!active?.api || active.watched && !force) return
    try {
      const seconds = await active.api.getCurrentTime()
      recordPosition(active, seconds, force)
    } catch { /* 取得できないときは、最後に確認できた位置を残す */ }
  }

  function recordPosition(active, seconds, force = false) {
    const position = Math.max(0, Math.floor(Number(seconds) || 0))
    if (position < MIN_RESUME_SECONDS) return
    if (!force && active.lastSaved !== null && Math.abs(position - active.lastSaved) < SAVE_INTERVAL_SECONDS) return
    try {
      site.updateTaskProgress(active.taskId, { position, duration: active.duration || undefined })
      active.lastSaved = position
    } catch { /* 保存できなくても再生は続ける */ }
  }

  function markWatched(active) {
    if (active.watched) return
    active.watched = true
    try { site.updateTaskProgress(active.taskId, { videoWatchedAt: site.taskProgress(active.taskId).videoWatchedAt || new Date().toISOString() }) } catch { /* 表示だけ完了にする */ }
    setWatch(100, 'watched')
    document.querySelectorAll('[data-badge="video"]').forEach((badge) => {
      badge.classList.add('is-video')
      badge.querySelector('b').textContent = '🎥'
      badge.querySelector('small').textContent = '完了'
    })
  }

  function destroyPlayer() {
    const active = player
    if (!active) return
    player = null
    window.MeguruVideoBgm?.videoStopped('task-video')
    window.clearInterval(active.poll)
    window.removeEventListener('pagehide', active.onHide)
    if (active.api) {
      if (active.lastSeconds !== null) recordPosition(active, active.lastSeconds, true)
      for (const [event, handler] of active.handlers) { try { active.api.off(event, handler) } catch { /* 破棄済み */ } }
      try { void active.api.destroy?.()?.catch?.(() => {}) } catch { /* 破棄済み */ }
    }
  }

  async function setupPlayer(task, video) {
    destroyPlayer()
    const container = document.getElementById('vs-player')
    const loading = document.getElementById('vs-video-loading')
    const soundHint = document.getElementById('vs-sound-hint')
    if (!container) return
    const saved = site.taskProgress(task.id)
    const active = {
      taskId: String(task.id),
      api: null,
      handlers: [],
      poll: 0,
      onHide: null,
      duration: Number(saved.duration) || 0,
      lastSaved: Number.isFinite(saved.position) ? saved.position : null,
      lastSeconds: null,
      watched: Boolean(saved.videoWatchedAt),
      pause: () => { try { void active.api?.pause?.()?.catch?.(() => {}) } catch { /* 停止済み */ } },
    }
    player = active
    const iframe = document.createElement('iframe')
    iframe.title = `${task.title}（Vimeo）`
    iframe.allow = 'autoplay; fullscreen; picture-in-picture'
    iframe.setAttribute('allowfullscreen', '')
    iframe.referrerPolicy = 'strict-origin-when-cross-origin'
    const local = window.MeguruLocalVideo?.localUrl(video.embedUrl)
    if (local) iframe.dataset.vimeoEmbed = video.embedUrl
    else iframe.src = video.embedUrl
    iframe.addEventListener('load', () => { if (loading) loading.hidden = true })
    container.replaceChildren(iframe)
    const isActive = () => player === active
    const observe = (seconds, percent) => {
      if (!isActive() || !Number.isFinite(seconds) || seconds < 0) return
      active.lastSeconds = seconds
      const ratio = Number.isFinite(percent) ? percent : active.duration > 0 ? seconds / active.duration : null
      if (ratio === null) return
      if (!active.watched) setWatch(Math.floor(ratio * 100))
      if (ratio >= COMPLETION_RATIO) markWatched(active)
      if (!active.watched) recordPosition(active, seconds)
    }
    try {
      const LocalPlayer = local ? window.MeguruLocalVideo.Player : null
      if (!LocalPlayer) await loadVimeoSdk()
      if (!isActive()) return
      const api = LocalPlayer ? new LocalPlayer(iframe, video.embedUrl) : new window.Vimeo.Player(iframe)
      active.api = api
      const listen = (event, handler) => {
        const guarded = (...args) => { if (isActive()) handler(...args) }
        active.handlers.push([event, guarded])
        api.on(event, guarded)
      }
      const updateSound = async () => {
        if (!soundHint) return
        try {
          const [muted, volume] = await Promise.all([api.getMuted(), api.getVolume()])
          soundHint.hidden = !(muted || volume === 0)
        } catch { soundHint.hidden = true }
      }
      listen('timeupdate', ({ seconds, percent, duration }) => {
        if (Number(duration) > 0) active.duration = Number(duration)
        observe(seconds, percent)
      })
      listen('play', () => {
        // 動画の音と重ならないよう、再生中は背景BGMをフェードアウトする
        window.MeguruVideoBgm?.videoStarted('task-video', iframe)
        void updateSound()
      })
      listen('volumechange', () => { void updateSound() })
      listen('pause', ({ seconds } = {}) => {
        window.MeguruVideoBgm?.videoStopped('task-video')
        if (typeof seconds === 'number') {
          active.lastSeconds = seconds
          if (!active.watched) recordPosition(active, seconds, true)
        }
      })
      listen('ended', () => {
        window.MeguruVideoBgm?.videoStopped('task-video')
        markWatched(active)
      })
      listen('error', () => {
        window.MeguruVideoBgm?.videoStopped('task-video')
        setWatch(0, 'error')
      })
      active.onHide = () => { if (active.lastSeconds !== null && !active.watched) recordPosition(active, active.lastSeconds, true) }
      window.addEventListener('pagehide', active.onHide)
      await api.ready()
      if (!isActive()) return
      if (loading) loading.hidden = true
      try {
        const length = Number(await api.getDuration())
        if (length > 0) active.duration = length
      } catch { /* 長さが分からなくても再生はできる */ }
      if (active.watched) setWatch(100, 'watched')
      else {
        const resume = resumePosition(saved.position, active.duration)
        if (resume !== null) {
          try {
            await api.setCurrentTime(resume)
            observe(resume)
            showToast(`動画を ${formatTime(resume)} から再開します`)
          } catch { /* 先頭から再生する */ }
        } else {
          setWatch(0)
        }
      }
      // timeupdate が届かない端末でも、表示中は3秒ごとに再生位置を確かめる
      active.poll = window.setInterval(async () => {
        if (!isActive() || document.visibilityState === 'hidden' || active.watched) return
        try { observe(await api.getCurrentTime()) } catch { /* 次の確認で取り直す */ }
      }, 3000)
    } catch {
      if (!isActive()) return
      if (loading) loading.hidden = true
      setWatch(0, 'error')
    }
  }

  // ─── 共通 ───

  embedOverlay?.querySelectorAll('[data-embed-close]').forEach((button) => button.addEventListener('click', closeEmbed))
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeEmbed() })
  window.addEventListener('hashchange', route)
  menuRoot.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target.closest('.vs-task-row[data-locked], [data-category-locked], [data-story-open]') : null
    if (!target) return
    event.preventDefault()
    if (target.matches('[data-category-locked]')) {
      showToast(CATEGORY_LOCKED_MESSAGE)
      return
    }
    if (target.matches('[data-locked]')) {
      showToast(LOCKED_MESSAGE)
      return
    }
    saveRestore()
    openStoryLesson()
  })
  window.addEventListener('storage', (event) => {
    if (event.key !== site.DRAFT_KEY) return
    data = site.read()
    if (!menuSection.hidden) renderMenu(true)
  })
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void savePosition(true) })

  window.MeguruVideoSiteUI = Object.freeze({ openAsset, route })
  syncStoryProgress()
  route()
})()
