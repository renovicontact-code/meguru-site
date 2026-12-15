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
  // 動画を最後まで見たとみなして、タスクを自動で完了にする割合（終わりの数秒を切らないよう、ほぼ最後）
  const AUTO_COMPLETE_RATIO = 0.995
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
  // 一覧で「次はここ」と示す動画（物語を終えたあと、開けるカテゴリーで最初の未完了の動画）
  let nextUpId = null
  // 「次のタスクへ」を、完了したあとに横から出すための記録
  let nextShown = { id: null, shown: false }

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
  // 画面の切り替え・登場・折りたたみなどの動き（video-site-motion.js）。読み込めなくても表示はそのまま動く
  const motion = window.MeguruVideoSiteMotion || null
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
    if (motion) { motion.enter(root); return }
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
    if (celebration) closeCelebration()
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
    delete taskSection.dataset.taskId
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

  // 学びの書（会員の記録）を読む。読めなければ空
  function readArchive() {
    const api = window.MeguruLearningPages
    try { return api.migrateArchive(JSON.parse(localStorage.getItem('meguru-echo-archive-v1') || '{}')) } catch { return {} }
  }

  // タスクで受け取れる「学びのページ」（1つの動画に複数あることもある）。
  // 物語の途中（動画を1つしか見られないあいだ）は、物語で使う最初のページだけ。ほかのページは、物語を進めたあとに受け取れる
  function pagesFor(task, archive) {
    const pages = site.learningBooksFor(data, task, archive)
    return storyLocked() ? pages.slice(0, 1) : pages
  }

  // ページごとの獲得段階と、タスク全体の段階（いちばん低いページの段階。まだ受け取っていないページがあれば 0）
  function pageStates(task, archive = readArchive()) {
    const api = window.MeguruLearningPages
    const owned = archive.books || []
    const pages = pagesFor(task, archive).map((page) => {
      // page.book は、動画の概要から作るページ（自動ページ）の中身。受け取ったページの写しは owned に分けて持つ（上書きしない）
      const ownedBook = owned.find((item) => item.id === page.id)
      const known = ownedBook || [...(archive.catalogBooks || [])].find((item) => item.id === page.id)
      return { ...page, owned: ownedBook, stage: ownedBook ? api.acquiredStage(ownedBook) : 0, title: known?.title || page.entry?.title || page.book?.title || '' }
    })
    // 段階は、受け取ったページのうちいちばん低い段階（まだ受け取っていないページは「残りを受け取る」で示すので、ここには数えない）
    const received = pages.filter((page) => page.stage >= 1)
    const stage = received.length ? Math.min(...received.map((page) => page.stage)) : 0
    // 学びの書で開くページ：いちばん段階の低い、受け取ったページ（再復習で次に進めるページ）
    const target = received.find((page) => page.stage === stage)?.id || ''
    return { pages, stage, target, missing: pages.filter((page) => page.stage < 1) }
  }

  // 一覧を描くあいだだけ、学びの書の記録を一度だけ読む（動画ごとに読み直さない）
  let ownedBooksCache = null
  function ownedPageStage(task) {
    const api = window.MeguruLearningPages
    if (!api) return 0
    if (!ownedBooksCache) ownedBooksCache = readArchive()
    return pageStates(task, ownedBooksCache).stage
  }

  // 学びのページを、初級・中級・上級のどこまで獲得しているかを、3つの印で見せる
  const STAGE_NAMES = ['初級', '中級', '上級']
  function pageLevelHtml(stage) {
    const label = stage > 0 ? `学びのページ：${STAGE_NAMES[stage - 1]}まで獲得` : '学びのページ：まだ獲得していません'
    return `<span class="vs-page-level${stage > 0 ? ' is-owned' : ''}" role="img" aria-label="${label}" title="${label}">
      <span class="vs-page-level-label">ページ</span>${STAGE_NAMES.map((name, index) => `<i class="stage-${index + 1}${stage > index ? ' is-on' : ''}">${name}</i>`).join('')}
    </span>`
  }

  function taskRowHtml(task, number, category) {
    const done = site.isCompleted(task.id)
    const estimate = site.estimatedDisplay(data, task)
    const color = category?.iconColor || assetInfo(currentAsset).color
    const locked = !isPlayable(task)
    const story = opensStory(task)
    const playableNow = storyLocked() && !locked
    const upNext = !playableNow && !done && !locked && nextUpId !== null && site.sameId(task.id, nextUpId)
    return `<a class="vs-task-row${done ? ' is-complete' : ''}${locked ? ' is-locked' : ''}${playableNow ? ' is-now' : ''}${upNext ? ' is-next' : ''}" href="#task=${encodeURIComponent(task.id)}" data-task-id="${esc(task.id)}"${locked ? ' data-locked="true" aria-disabled="true"' : ''}${story ? ' data-story-open' : ''} style="--vs-icon:${esc(color)}">
      <span class="vs-task-status" aria-hidden="true">${locked ? icon.lock : done ? icon.check : icon.play}</span>
      <span class="vs-task-main">
        <span class="vs-task-titleline"><span class="vs-task-number">${String(number).padStart(2, '0')}</span><span class="vs-task-title">${esc(task.title)}</span></span>
        <span class="vs-task-meta">${playableNow ? `<span class="vs-now-chip">${story ? '今回の動画' : '再生できます'}</span>` : ''}${upNext ? '<span class="vs-now-chip is-next">次はここ</span>' : ''}${locked ? `<span class="vs-lock-reason">${icon.lock}物語を進めると見られます</span>` : ''}${done ? `<span class="vs-done-chip is-solid">${icon.check}完了</span>` : locked ? '' : '<span class="vs-todo-chip">未完了</span>'}${locked ? '' : pageLevelHtml(ownedPageStage(task))}<span class="vs-estimate" data-estimate-for="${esc(task.id)}" title="目安の所要時間"${estimate ? '' : ' hidden'}>${icon.clock}${esc(estimate)}</span></span>
      </span>
      <span class="vs-task-arrow" aria-hidden="true">${locked ? '' : icon.right}</span>
      <span class="sr-only">${done ? '（完了）' : ''}${locked ? '（まだ見れません）' : ''}</span>
    </a>`
  }

  // 物語の続きの動画（シーン4へ進む動画）は一覧にないため、物語の途中だけ一覧の上に「今回の動画」を出して、ここから開く。
  // シーン2のあと（最初の動画）は出さない。どの動画を再生するかは、AIアシスタントの案内（story-guide.js）で一覧の中の動画へ導く
  function storyPanelHtml() {
    if (!storyInProgress() || catalog.currentKey === 'scene2') return ''
    const title = storyEntry()?.title
    if (!title) return ''
    const copy = '物語の続きの動画です。'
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
    return `<span class="${className}${percent === 100 ? ' is-done' : ''}" title="完了率"><span class="sr-only">完了率</span><span data-count="${percent}">${percent}</span>%</span>`
  }

  function percentBlock(done, total) {
    const percent = completionRate(done, total)
    return `<div class="vs-progress-row">
      <span class="vs-count${percent === 100 ? ' is-done' : ''}">${percent === 100 ? icon.check : ''}完了率 <b><span data-count="${percent}">${percent}</span>%</b></span>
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
          <span class="vs-topic-titleline">${all ? `<span class="vs-topic-check" aria-hidden="true">${icon.check}</span>` : ''}<span class="vs-topic-title">${esc(group.topic.name)}</span>${all ? `<span class="vs-done-chip is-solid">${icon.check}すべて完了</span>` : `<span class="vs-topic-tally">${done}/${total} 完了</span>`}${rateHtml(done, total, 'vs-topic-count')}</span>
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
    ownedBooksCache = null
    const asset = assetInfo(currentAsset)
    const categories = site.categoriesForAsset(data, asset.id)
    const single = categories.length === 1 && categoryOpenable(categories[0]) ? categories[0] : null
    const openCategories = categories.filter(categoryOpenable)
    const tasks = categories.flatMap((category) => site.orderedTasks(data, category.id))
    const openTasks = openCategories.flatMap((category) => site.orderedTasks(data, category.id))
    const done = tasks.filter((task) => site.isCompleted(task.id)).length
    const topics = openCategories.flatMap((category) => site.topicsForCategory(data, category.id))
    const restore = restoring ? readRestore() : null
    nextUpId = null
    if (!storyLocked()) {
      const upNext = openTasks.find((task) => !site.isCompleted(task.id) && isPlayable(task))
      nextUpId = upNext ? upNext.id : null
    }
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
        const upNext = nextUpId !== null ? openTasks.find((task) => site.sameId(task.id, nextUpId)) : null
        const target = (upNext && openCategories.find((category) => site.sameId(category.id, upNext.categoryId))) || openCategories.find((category) => site.orderedTasks(data, category.id).some((task) => !site.isCompleted(task.id))) || openCategories[0]
        if (target) collapsed.set(`cat:${target.id}`, false)
        // 「次はここ」の動画が入っているトピックも開いておく
        if (upNext && target && site.sameId(target.id, upNext.categoryId)) {
          const topicKnown = upNext.topicId !== null && site.findTopic(data, upNext.topicId)
          collapsed.set(`${upNext.categoryId}:${topicKnown ? upNext.topicId : 'other'}`, false)
        }
      }
    }
    menuSection.dataset.asset = asset.id
    document.querySelectorAll('[data-vs-asset-name]').forEach((element) => { element.textContent = asset.label })
    const searching = Boolean(search.query.trim()) || search.status !== 'all' || search.topic !== 'all'
    menuRoot.innerHTML = `
      <header class="vs-menu-head" data-motion-item>
        <span class="vs-head-glints" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>
        <a class="vs-back" href="#garden-home">${icon.left}<span>資産を選びなおす</span></a>
        <div class="vs-menu-titleline">
          <img class="vs-menu-asset-art" src="./assets/asset-${esc(asset.id)}.webp" alt="" width="132" height="132" decoding="async">
          <h1 id="vs-menu-title" tabindex="-1">${esc(single ? single.name : asset.label)}</h1>
        </div>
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
        if (motion) { motion.toggle(panel, !nowCollapsed); return }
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
        if (motion) { motion.toggle(panel, !nowCollapsed); return }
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

  // 学びのページの獲得条件。中級・上級は、学びの書で元の動画を再復習して、復習の問いに答えると獲得する。
  const PAGE_STAGES = [
    ['初級', 'このタスクを完了すると獲得'],
    ['中級', '初級の獲得後、学びの書でこの動画を再復習し、復習の問い（Q4）に答えると獲得'],
    ['上級', '中級の獲得後、学びの書でこの動画をさらに再復習し、復習の問い（Q5）に答えると獲得'],
  ]
  // 中級・上級は、物語のシーン5で「学びの書」の案内を最後まで終えると解放される（それまでは獲得できない）
  function stagesOpen() {
    const api = window.MeguruLearningPages
    return typeof api?.stagesUnlocked === 'function' ? api.stagesUnlocked() : true
  }
  function pageSteps(stage) {
    const open = stagesOpen()
    return `<ol class="vs-page-steps" aria-label="学びのページの獲得条件">${PAGE_STAGES.map(([label, text], index) => {
      const sealed = !open && index > 0 && stage <= index
      const status = stage > index ? 'is-done' : sealed ? 'is-sealed' : stage === index ? 'is-next' : ''
      return `<li class="${status} tier-${index + 1}"><b>${label}</b><span>${text}</span><small>${stage > index ? '獲得済み' : sealed ? `${icon.lock}未解放` : stage === index ? '次はここ' : ''}</small></li>`
    }).join('')}</ol>${open || stage >= 3 ? '' : `<p class="vs-page-sealed">${icon.lock}<span>${esc(stage === 2 ? window.MeguruLearningPages.STAGES_LOCKED_MESSAGE.replace('中級・上級', '上級') : window.MeguruLearningPages.STAGES_LOCKED_MESSAGE)}</span></p>`}`
  }

  // owned … このタスクのページをすべて受け取った / some … 1枚以上受け取った / stage … 受け取ったページのいちばん低い段階
  function bookState(task) {
    const api = window.MeguruLearningPages
    if (!api) return { owned: false, some: false, id: '', target: '', stage: 0, pages: [], missing: [] }
    const state = pageStates(task)
    return {
      owned: state.pages.length > 0 && !state.missing.length,
      some: state.pages.some((page) => page.stage >= 1),
      stage: state.stage,
      id: state.pages[0]?.id || '',
      target: state.target,
      pages: state.pages,
      missing: state.missing,
    }
  }

  function pageCopy(page, done) {
    const count = page.pages.length
    if (page.owned) return count > 1 ? `この動画の学びのページ${count}枚が、エコーの本に加わっています。` : 'エコーの本に加わっています。'
    if (done && page.some) return `まだ受け取っていないページが${page.missing.length}枚あります。受け取ると、エコーの本に加わります。`
    if (done) return count > 1 ? `この動画の学びのページ${count}枚を、まだ受け取っていません。受け取ると、エコーの本に加わります。` : 'まだ受け取っていません。受け取ると、エコーの本に加わります。'
    if (page.some) return `「タスクを完了する」を押すと、まだ受け取っていない${page.missing.length}枚がエコーの本に加わります。`
    return count > 1 ? `「タスクを完了する」を押すと、この動画の学びのページ${count}枚がエコーの本に加わります。` : '「タスクを完了する」を押すと、エコーの本に加わります。'
  }

  // 「学びのページ」の欄：複数のページがあるときは、ページごとの段階と、学びの書で読むリンクを並べる
  function pageListHtml(page) {
    if (page.pages.length < 2) return ''
    const href = (id) => `../echo-archive/index.html?collection=1&amp;page=${encodeURIComponent(id)}`
    return `<ol class="vs-page-list" aria-label="この動画の学びのページ（${page.pages.length}枚）">${page.pages.map((item) => {
      const label = item.stage > 0 ? `${PAGE_STAGES[Math.min(3, item.stage) - 1][0]}まで獲得` : '未獲得'
      const title = esc(item.title || item.id)
      return `<li class="${item.stage > 0 ? 'is-owned' : ''}">${item.stage > 0 ? `<a href="${href(item.id)}">${icon.book}<span>${title}</span></a>` : `<span class="vs-page-list-title">${icon.lock}<span>${title}</span></span>`}<small class="tier-${Math.max(1, Math.min(3, item.stage))}">${label}</small></li>`
    }).join('')}</ol>`
  }

  // 学びのページの中身を先に読み込んでおく（完了したとき、すぐに受け取れるように）。失敗しても、完了するときにもう一度読む
  function prefetchPages(task) {
    if (!window.MeguruLearningPages) return
    for (const page of pageStates(task).missing) if (page.entry) site.loadCatalogPage(page.entry).catch(() => {})
  }

  function renderTask(task) {
    const category = site.findCategory(data, task.categoryId)
    const asset = assetInfo(category?.asset || currentAsset)
    const video = site.vimeo(task.vimeoEmbedCode)
    const watched = Boolean(site.taskProgress(task.id).videoWatchedAt)
    const topic = task.topicId !== null ? site.findTopic(data, task.topicId) : null
    taskSection.dataset.asset = asset.id
    taskSection.dataset.taskId = String(task.id)
    document.querySelectorAll('[data-vs-asset-name]').forEach((element) => { element.textContent = asset.label })
    document.querySelectorAll('[data-vs-asset-link]').forEach((element) => { element.href = `#asset=${asset.id}` })
    document.querySelector('[data-vs-task-name]').textContent = task.title
    taskRoot.innerHTML = `
      <div class="vs-task-toolbar" data-motion-item>
        <a class="vs-back" href="#asset=${asset.id}" data-vs-back>${icon.left}<span>一覧へ戻る</span></a>
        <span id="vs-toolbar-state"></span>
      </div>
      <div class="lesson-head vs-task-head" data-motion-item>
        <span class="vs-head-glints" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
        ${category ? `<p class="vs-task-category">${esc(category.name)}${topic ? ` ／ ${esc(topic.name)}` : ''}</p>` : ''}
        <h1 id="vs-task-title" tabindex="-1">${esc(task.title)}</h1>
      </div>
      ${video ? `<section class="lesson-media vs-video-block" aria-labelledby="vs-video-heading" data-motion-item>
        <h2 id="vs-video-heading" class="sr-only">動画</h2>
        <div class="vs-video-sticky">
          <div class="video-panel video-learning-frame vs-video-frame">
            <div class="vs-player" id="vs-player"></div>
            <span class="vs-video-stamp" id="vs-video-stamp"${site.isCompleted(task.id) ? '' : ' hidden'}>${icon.check}<span>完了</span></span>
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
    nextShown = { id: null, shown: false }
    renderTaskDynamic(task)
    prefetchPages(task)
    window.scrollTo({ top: 0, behavior: 'instant' })
    revealItems(taskRoot)
    motion?.videoEntrance(taskRoot.querySelector('.vs-video-frame'))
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
    // 動画の上の完了印。完了の演出中は、演出の印が動画に着いたときに出す
    const stamp = document.getElementById('vs-video-stamp')
    if (stamp && !celebration) stamp.hidden = !done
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
        ${formTarget ? '' : '<p class="vs-planning-note">実践プランニングのフォームを表示できませんでした。管理者にお問い合わせください。</p>'}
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
          <button type="button" class="secondary vs-complete-toggle${!done && watched ? ' is-ready' : ''}" id="vs-complete-toggle">${done ? `${icon.circle}未完了に戻す` : `${icon.check}タスクを完了する`}</button>
        </div>
      </section>
      <section class="panel vs-page${page.owned ? ' is-owned' : ''}${page.pages.length > 1 ? ' has-list' : ''}" aria-labelledby="vs-page-title" data-motion-item>
        <div class="vs-page-copy">
          <h2 id="vs-page-title">${icon.sparkle}<span>「学びのページ」</span></h2>
          <p>${pageCopy(page, done)}</p>
          ${pageSteps(page.stage || 0)}
          ${pageListHtml(page)}
        </div>
        <div class="vs-page-actions">
          ${page.owned ? `<span class="vs-page-owned">${icon.check}${page.pages.length > 1 ? `${page.pages.length}枚とも` : ''}${PAGE_STAGES[Math.min(3, page.stage || 1) - 1][0]}まで獲得済み</span>` : ''}
          ${!page.owned && done ? `<button type="button" class="primary" id="vs-acquire">${page.some ? `残りの「学びのページ」を受け取る（${page.missing.length}枚）` : '「学びのページ」を受け取る'}</button>` : ''}
          ${page.some ? `<a class="secondary" href="../echo-archive/index.html?collection=1&amp;page=${encodeURIComponent(page.target || page.id)}">${icon.book}${(page.stage || 1) < 3 && stagesOpen() ? '学びの書で読む・再復習する' : '学びの書で読む'}</a>` : ''}
        </div>
        <p class="video-learning-error" id="vs-acquire-error" role="alert"></p>
      </section>
      ${next && done && isPlayable(next) ? `<div class="vs-next" data-motion-item><a class="secondary vs-next-button" href="#task=${encodeURIComponent(next.id)}">次のタスクへ${icon.right}</a></div>` : ''}`
    // 「次のタスクへ」：完了して新しく出たときだけ、横から滑り込ませる（完了の演出中は、演出を閉じたあと）
    const nextRow = root.querySelector('.vs-next')
    const sameTask = nextShown.id === String(task.id)
    if (nextRow) {
      if (!celebration && sameTask && !nextShown.shown) motion?.slideIn(nextRow, 220)
      nextShown = { id: String(task.id), shown: !celebration }
    } else {
      nextShown = { id: String(task.id), shown: false }
    }
    bindTask(task)
  }

  function bindTask(task) {
    document.getElementById('vs-complete-toggle')?.addEventListener('click', () => {
      if (!site.isCompleted(task.id)) {
        completeTask(task)
        return
      }
      try {
        site.updateTaskProgress(task.id, { completedAt: undefined })
      } catch {
        showToast('完了の記録を保存できませんでした。もう一度お試しください。')
        return
      }
      showToast('タスクを未完了に戻しました')
      renderTaskDynamic(task)
      document.getElementById('vs-complete-toggle')?.focus({ preventScroll: true })
    })
    document.getElementById('vs-planning-open')?.addEventListener('click', () => openPlanning(task))
    document.getElementById('vs-acquire')?.addEventListener('click', () => completeTask(task))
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

  // ─── タスクの完了と「学びのページ」の獲得 ───
  // 「タスクを完了する」を押すと、完了を記録し、まだ受け取っていなければ「学びのページ」も獲得する。
  // そのあと、動画の画面の上（少し透ける幕）で、完了の印 → 動画に完了印がつく → 学びのページの獲得、と演出する。
  // 次の一歩は物語の進み具合で変わる：シーン3のあとに最初に獲得したページはシーン4で届け、
  // シーン4のあとは、獲得したページをエコーに与える（learning-loop で本にページを綴じる映像を再生し、すみかへ戻る）。
  const ARCHIVE_KEY = 'meguru-echo-archive-v1'
  const SCENE3_KEY = 'meguru-scene3-progress-v1'
  const SCENE4_KEY = 'meguru-scene4-progress-v1'
  const siteRoot = () => window.__SITE_ROOT__ || '../'
  const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms))
  let celebration = null

  function readStore(key) {
    try { return JSON.parse(localStorage.getItem(key) || '{}') || {} } catch { return {} }
  }

  // 'echo'：シーン4のあと（エコーにページを与える）／'scene4'：シーン3のあと、シーン4の前／'none'：それ以外
  function storyNextStep() {
    const scene4 = readStore(SCENE4_KEY)
    if (scene4.completed === true && scene4.bound === true) return 'echo'
    const scene3 = readStore(SCENE3_KEY)
    if (scene3.completed === true && scene3.bound === true) return 'scene4'
    return 'none'
  }

  // 獲得した「学びのページ」の内容（シーン4で、届けるページの本文として使う）
  function pageContentFor(id, task) {
    const api = window.MeguruLearningPages
    let archive = {}
    try { archive = api.migrateArchive(JSON.parse(localStorage.getItem(ARCHIVE_KEY) || '{}')) } catch { archive = {} }
    const book = [...(archive.books || []), ...(archive.catalogBooks || [])].find((item) => item.id === id)
    if (!book) return null
    const volume = book.volumes?.find((item) => item.stage === 1)
    const body = volume?.body ?? (book.paragraphs || []).join('\n\n')
    if (!book.title || !String(body || '').trim()) return null
    return {
      id: book.id,
      title: book.title,
      displayTitle: volume?.displayTitle ?? book.title,
      summary: volume?.keyPoint ?? book.summary ?? '',
      body,
      clozePhrases: volume?.clozePhrases,
      videoTitle: book.videoTitle || task.title,
      videoUrl: book.videoUrl || '',
    }
  }

  // タスクを完了し、まだ受け取っていない「学びのページ」を受け取る。
  // 学びのページの一覧のページは、中身をまず読み込む（読み込めなければ、完了も受け取りもしない）
  // 読み込み中の動画（ほかの動画は、そのあいだも完了できる）
  const completing = new Set()
  function completeTask(task) {
    const id = String(task.id)
    if (celebration || completing.has(id)) return
    const api = window.MeguruLearningPages
    // 学びのページの一覧（learning-books/index.js）を読み込めていないときは、どのページを渡すか分からないので、完了しない
    if (api && !site.catalogLoaded()) {
      const message = '「学びのページ」の一覧を読み込めませんでした。ページを読み込み直してから、もう一度お試しください。'
      const target = document.getElementById('vs-acquire-error')
      if (target) target.textContent = message
      showToast(message)
      return
    }
    const pending = api ? pageStates(task).missing : []
    const loads = pending.filter((page) => page.entry)
    const errorText = document.getElementById('vs-acquire-error')
    if (errorText) errorText.textContent = ''
    if (!loads.length) {
      finishTask(task, pending, new Map())
      return
    }
    completing.add(id)
    setPageBusy(true)
    Promise.all(loads.map((page) => site.loadCatalogPage(page.entry).then((book) => [page.id, book])))
      .then((loaded) => {
        completing.delete(id)
        // 読み込んでいるあいだに別の画面へ移ったときは、何もしない（戻ってからもう一度完了できる）
        if (!currentTask || String(currentTask.id) !== id) return
        setPageBusy(false)
        finishTask(task, pending, new Map(loaded))
      }, () => {
        completing.delete(id)
        if (!currentTask || String(currentTask.id) !== id) return
        setPageBusy(false)
        const message = '「学びのページ」を読み込めませんでした。通信の状態を確かめて、もう一度お試しください。'
        const target = document.getElementById('vs-acquire-error')
        if (target) target.textContent = message
        showToast(message)
      })
  }

  // 学びのページを読み込んでいるあいだは、完了・受け取りのボタンを押せないようにする
  function setPageBusy(busy) {
    for (const id of ['vs-complete-toggle', 'vs-acquire']) {
      const button = document.getElementById(id)
      if (!button) continue
      button.disabled = busy
      button.setAttribute('aria-busy', String(busy))
      if (busy && !button.dataset.label) {
        button.dataset.label = button.innerHTML
        button.textContent = '「学びのページ」を読み込んでいます…'
      } else if (!busy && button.dataset.label) {
        button.innerHTML = button.dataset.label
        delete button.dataset.label
      }
    }
  }

  function finishTask(task, pending, loaded) {
    const api = window.MeguruLearningPages
    const acquire = Boolean(api) && pending.length > 0
    const step = storyNextStep()
    const archiveRaw = localStorage.getItem(ARCHIVE_KEY)
    const progressRaw = localStorage.getItem(site.PROGRESS_KEY)
    const scene4Raw = localStorage.getItem(SCENE4_KEY)
    const errorText = document.getElementById('vs-acquire-error')
    if (errorText) errorText.textContent = ''
    let bookId = ''
    let content = null
    let firstStoryPage = false
    let acquiredCount = 0
    try {
      const now = new Date()
      const iso = now.toISOString()
      if (acquire) {
        let archive = api.migrateArchive(JSON.parse(archiveRaw || '{}'))
        const acquiredIds = []
        for (const page of pending) {
          // 動画の概要から作ったページは、これまでどおり学びの書の一覧（catalogBooks）にも入れる
          if (page.book && !(archive.catalogBooks || []).some((item) => item.id === page.id)) {
            archive = { ...archive, catalogBooks: [{ ...page.book, discoveredAt: iso }, ...(archive.catalogBooks || [])] }
          }
          const acquired = api.acquireInitialPage(archive, now, page.id, { sourceBook: loaded.get(page.id) })
          if (acquired.error || !acquired.book) throw new Error(acquired.error || '学びのページを保存できません')
          archive = acquired.state
          acquiredIds.push(page.id)
        }
        localStorage.setItem(ARCHIVE_KEY, JSON.stringify(archive))
        const saved = api.migrateArchive(JSON.parse(localStorage.getItem(ARCHIVE_KEY) || '{}')).books || []
        if (acquiredIds.some((id) => !saved.some((item) => item.id === id && api.acquiredStage(item) >= 1))) throw new Error('学びのページの保存確認に失敗')
        bookId = acquiredIds[0]
        acquiredCount = acquiredIds.length
        content = pageContentFor(bookId, task)
        // シーン3のあと、最初に獲得したページを、シーン4で届けるページにする
        const scene4 = readStore(SCENE4_KEY)
        if (step === 'scene4' && scene4.learningCompleted !== true) {
          localStorage.setItem(SCENE4_KEY, JSON.stringify({
            ...scene4,
            version: 1,
            contentId: bookId,
            learningCompleted: true,
            learningCompletedAt: iso,
            pageReceived: true,
            pageId: `learning-page-${bookId}`,
            pageReceivedAt: iso,
            fromVideoSiteTask: String(task.id),
            ...(content ? { learningContent: content } : {}),
          }))
          if (readStore(SCENE4_KEY).learningCompleted !== true) throw new Error('物語の保存確認に失敗')
          firstStoryPage = true
        }
      }
      const progress = site.taskProgress(task.id)
      site.updateTaskProgress(task.id, { completedAt: progress.completedAt || iso, ...(acquire ? { learningPageAt: iso } : {}) })
    } catch (caught) {
      try {
        for (const [key, raw] of [[ARCHIVE_KEY, archiveRaw], [site.PROGRESS_KEY, progressRaw], [SCENE4_KEY, scene4Raw]]) {
          if (raw === null) localStorage.removeItem(key)
          else localStorage.setItem(key, raw)
        }
      } catch { /* 元の表示のまま、もう一度試せるようにする */ }
      const message = caught instanceof Error && caught.message.includes('公開') ? caught.message : 'タスクの完了と「学びのページ」を保存できませんでした。もう一度お試しください。'
      if (errorText) errorText.textContent = message
      showToast(message)
      return
    }
    ownedBooksCache = null
    void savePosition(true)
    const state = { task, acquired: acquire, acquiredCount, step, bookId, firstStoryPage, content, animations: [], done: false }
    celebration = state
    renderTaskDynamic(task)
    // 動画を止めてから、完了の印と「学びのページ」の演出を始める
    void stopVideoThen(() => player?.pause?.(), () => { if (celebration === state) void playCelebration(state) })
  }

  // 動画の一時停止を待ってから（止まったことが見えるよう、ひと呼吸おいて）次へ進む。止まらなくても長くは待たない
  async function stopVideoThen(pause, next) {
    try {
      if (document.fullscreenElement) await document.exitFullscreen?.().catch?.(() => {})
    } catch { /* 全画面でなければそのまま */ }
    let paused = null
    try { paused = pause?.() } catch { paused = null }
    if (paused && typeof paused.then === 'function') {
      await Promise.race([Promise.resolve(paused).catch(() => {}), wait(900)])
      await wait(reduced() ? 0 : 240)
    }
    next()
  }

  // 物語の動画の画面（app.js）で学習を完了したときも、動画の上に完了の印がつき、「学びのページ」が浮かび上がる同じ演出を使う
  // エコーにページを与えたら、本にページを挟む映像を、押したこの画面のまま音つきで再生する。
  // 別の画面へ移ってから再生すると、iPhone では音を出せない（画面の操作が必要になる）ため。
  // 映像のあとは、学びの循環の画面で生命力と記録を保存し（映像は省く）、すみかへ戻る。
  // 映像はエコーの生命力で選ぶ（51以上はきれいな本の映像。../meguru/book-close-video.js）。
  // 画面はまず真っ黒にして、映像の黒い始まりからそのまま明るくする（読み込み中の絵や効果音は出さない）。
  function playGiftBinding(bookId) {
    if (document.querySelector('.vs-gift-binding')) return
    const root = siteRoot()
    const book = encodeURIComponent(bookId || '')
    const afterUrl = `${root}learning-loop/index.html?from=video-site&give=1&played=1&book=${book}&content=${book}`
    let soundOn = true
    try { soundOn = JSON.parse(localStorage.getItem('meguru-echo-prototype-v1') || '{}').soundOn !== false } catch { /* 音ありで再生する */ }
    const overlay = document.createElement('div')
    overlay.className = 'vs-gift-binding'
    overlay.setAttribute('role', 'dialog')
    overlay.setAttribute('aria-modal', 'true')
    overlay.setAttribute('aria-label', '学びのページを本に綴じる映像')
    const bookClose = window.MeguruBookClose
    // 卵から生まれたエコーの本の姿を選んだあとは、ドラゴンの本の映像ではなく、選んだ本でページを綴じる演出を流す
    const chosenBook = bookClose?.chosenBook?.()
    if (chosenBook && bookClose.playChosen) {
      document.body.appendChild(overlay)
      let left = false
      const leave = () => {
        if (left) return
        left = true
        window.MeguruVideoBgm?.videoStopped?.('gift-binding')
        window.location.assign(afterUrl)
      }
      window.MeguruVideoBgm?.videoStarted?.('gift-binding', overlay)
      // 押した操作の中で音を鳴らし始める（ここで始めると、iPhone でも音が出る）
      const effect = bookClose.playChosen({ container: overlay, book: chosenBook, clean: bookClose.isClean(), muted: !soundOn, onEnd: leave })
      if (!effect) { leave(); return }
      overlay.addEventListener('pointerup', () => { if (effect.mutedBySystem) effect.unmute() })
      window.requestAnimationFrame(() => overlay.classList.add('is-open'))
      return
    }
    const chosen = bookClose ? bookClose.media(bookClose.isClean()) : {
      webm: `${root}meguru/scene3/assets/book-close.webm`,
      mp4: `${root}meguru/scene3/assets/book-close.mp4`,
      audio: `${root}meguru/scene3/assets/book-close-audio.mp3`,
      backdrop: `${root}meguru/scene3/assets/book-close-poster.webp`,
    }
    overlay.innerHTML = `<video class="vs-gift-binding-video" playsinline disablepictureinpicture disableremoteplayback preload="auto" tabindex="-1" aria-label="学びのページを本に綴じて閉じる動画" data-inline-story-video="true" data-inline-audio="${chosen.audio}">
        <source src="${chosen.webm}" type="video/webm">
        <source src="${chosen.mp4}" type="video/mp4">
      </video>`
    document.body.appendChild(overlay)
    const video = overlay.querySelector('video')
    if (bookClose) bookClose.apply(video, { clean: chosen.clean, container: overlay })
    else overlay.classList.add('is-lit')
    let left = false
    const leave = () => {
      if (left) return
      left = true
      window.MeguruVideoBgm?.videoStopped?.('gift-binding')
      window.location.assign(afterUrl)
    }
    video.muted = !soundOn
    video.addEventListener('ended', leave)
    video.addEventListener('error', leave)
    overlay.querySelector('source:last-of-type')?.addEventListener('error', leave)
    window.MeguruVideoBgm?.videoStarted?.('gift-binding', video)
    // 押した操作の中で再生を始める（ここで始めると、iPhone でも音が出る）
    const attempt = video.play()
    if (attempt?.catch) {
      attempt.catch(() => {
        if (video.muted) { leave(); return }
        // それでも音つきで始められない環境では、音を消して映像だけ流す
        video.muted = true
        video.play().catch(leave)
      })
    }
    window.requestAnimationFrame(() => overlay.classList.add('is-open'))
    // 映像がまったく始まらないときは、映像を省いて先へ進む
    window.setTimeout(() => { if (!left && !(video.currentTime > 0)) leave() }, 15000)
  }

  function celebrateStory({ frame, stamp, title, nextLabel, note, onNext } = {}) {
    if (celebration || !frame) return false
    const state = {
      story: true, frame, stamp: stamp || null, title: title || '', nextLabel: nextLabel || '次へ進む', note: note || '', onNext,
      task: null, acquired: true, step: 'story', animations: [], done: false,
    }
    celebration = state
    void playCelebration(state)
    return true
  }

  function celebrateRoot() {
    let root = document.getElementById('vs-celebrate')
    if (root) return root
    root = document.createElement('div')
    root.id = 'vs-celebrate'
    root.className = 'vs-celebrate'
    root.setAttribute('role', 'dialog')
    root.setAttribute('aria-modal', 'true')
    root.setAttribute('aria-labelledby', 'vs-celebrate-title')
    root.hidden = true
    root.innerHTML = `
      <div class="vs-celebrate-veil" aria-hidden="true"></div>
      <div class="vs-celebrate-check" aria-hidden="true">
        <span class="vs-celebrate-ring"></span><span class="vs-celebrate-ring"></span>
        <svg viewBox="0 0 120 120"><circle class="vs-check-disc" cx="60" cy="60" r="50"/><circle class="vs-check-circle" cx="60" cy="60" r="50" pathLength="1"/><path class="vs-check-mark" d="M37 62.5 52.5 78 84 45" pathLength="1"/></svg>
        ${Array.from({ length: 12 }, () => '<i class="vs-celebrate-spark"></i>').join('')}
      </div>
      <p class="vs-celebrate-done" aria-hidden="true">${icon.check}タスク完了</p>
      <div class="vs-celebrate-reward">
        <div class="vs-celebrate-page" aria-hidden="true">
          <span class="vs-celebrate-rays"></span>
          <img src="../meguru/scene3/assets/learning-page.webp" alt="" width="600" height="800" draggable="false">
          <b class="vs-tier-seal tier-1">初級</b>
          <span class="vs-celebrate-glint"></span>
        </div>
        <div class="vs-celebrate-text">
          <span class="vs-celebrate-kicker">タスク完了・動画学習お疲れ様でした</span>
          <h2 id="vs-celebrate-title" tabindex="-1"><span class="learning-page-term">「学びのページ」</span><span class="vs-tier-chip tier-1">初級</span><span>を獲得しました！</span></h2>
          <p class="vs-celebrate-book" data-celebrate-book></p>
          <p class="vs-celebrate-note" data-celebrate-note></p>
        </div>
        <div class="vs-celebrate-actions">
          <button type="button" class="primary" data-celebrate-next></button>
          <button type="button" class="secondary" data-celebrate-stay>この動画の画面へ戻る</button>
        </div>
      </div>
      <button type="button" class="vs-celebrate-skip" data-celebrate-skip>演出をスキップ</button>`
    // 演出の間は、うしろの画面がスクロールで動かないようにする（完了印の着地点がずれないように）
    root.addEventListener('wheel', (event) => event.preventDefault(), { passive: false })
    root.addEventListener('touchmove', (event) => event.preventDefault(), { passive: false })
    root.querySelector('[data-celebrate-skip]').addEventListener('click', () => { if (celebration) finishCelebration(celebration) })
    root.querySelector('[data-celebrate-stay]').addEventListener('click', () => closeCelebration())
    root.querySelector('[data-celebrate-next]').addEventListener('click', () => celebration?.next?.())
    root.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || !celebration) return
      event.preventDefault()
      if (!root.classList.contains('is-ready')) finishCelebration(celebration)
      else if (!celebration.story) closeCelebration()
    })
    document.body.appendChild(root)
    return root
  }

  function setCelebrationActions(root, state) {
    const bookTitle = state.story ? state.title : state.content?.title || state.task.title
    const book = root.querySelector('[data-celebrate-book]')
    book.textContent = !state.story && state.acquiredCount > 1 ? `${bookTitle}　ほか${state.acquiredCount - 1}枚` : bookTitle
    // 題名を出さない画面（最初に貰う「学びのページ」）では、行ごと出さない（余白も残さない）
    book.hidden = !book.textContent
    root.querySelector('.vs-celebrate-kicker').textContent = state.story ? '動画学習お疲れ様でした' : 'タスク完了・動画学習お疲れ様でした'
    root.querySelector('.vs-celebrate-done').innerHTML = `${icon.check}${state.story ? '学習完了' : 'タスク完了'}`
    const note = root.querySelector('[data-celebrate-note]')
    const next = root.querySelector('[data-celebrate-next]')
    // 物語の動画では、獲得のあとは物語の続きへ進む（動画の画面へは戻らない）
    root.querySelector('[data-celebrate-stay]').style.display = state.story ? 'none' : ''
    if (state.story) {
      next.textContent = state.nextLabel
      note.textContent = state.note
      state.next = () => state.onNext?.()
    } else if (state.step === 'scene4') {
      next.textContent = 'シーン4へ進む'
      // 見出しで「獲得しました」と言っているので、ここでは次にすることだけを短く添える
      note.textContent = 'シーン4で、このページを届けましょう。'
      state.next = () => window.location.assign(`${siteRoot()}meguru/scene4/index.html`)
    } else if (state.step === 'echo') {
      next.innerHTML = 'エコーに<span class="learning-page-term">「学びのページ」</span>を与える'
      note.textContent = ''
      state.next = () => playGiftBinding(state.bookId)
    } else {
      next.textContent = '学びの書で読む'
      note.textContent = 'いつでも読み返せます。'
      state.next = () => window.location.assign(`${siteRoot()}echo-archive/index.html?collection=1`)
    }
    // 説明のない場合は、行ごと出さない（余白も残さない）
    note.hidden = !note.textContent
  }

  // 完了の印を出す動画（物語の動画の画面では、その動画）
  const celebrationFrame = (state) => state?.frame || document.querySelector('.vs-video-frame')
  const celebrationStamp = (state) => state?.stamp || document.getElementById('vs-video-stamp')

  // 動画の中央（見えていなければ画面の中央）
  function celebrationOrigin(state) {
    const rect = celebrationFrame(state)?.getBoundingClientRect()
    if (rect && rect.width && rect.bottom > 0 && rect.top < window.innerHeight) {
      return { x: rect.left + rect.width / 2, y: Math.max(rect.top, 0) / 2 + Math.min(rect.bottom, window.innerHeight) / 2, rect }
    }
    return { x: window.innerWidth / 2, y: window.innerHeight * 0.42, rect: null }
  }

  async function playCelebration(state) {
    const root = celebrateRoot()
    const still = reduced()
    const alive = () => celebration === state && !state.done
    const run = (element, keyframes, options) => {
      if (!element || still || typeof element.animate !== 'function') return null
      const animation = element.animate(keyframes, { fill: 'backwards', ...options })
      state.animations.push(animation)
      return animation
    }
    setCelebrationActions(root, state)
    root.style.setProperty('--vs-rgb', (state.story ? '' : getComputedStyle(taskSection).getPropertyValue('--vs-rgb').trim()) || '242, 210, 138')
    root.className = 'vs-celebrate'
    root.hidden = false
    document.getElementById('video-main').inert = true
    document.querySelector('.video-site-header').inert = true
    const stamp = celebrationStamp(state)
    if (stamp) stamp.hidden = true
    void root.offsetWidth
    root.classList.add('is-open')
    root.querySelector('[data-celebrate-skip]').focus({ preventScroll: true })
    try { window.MeguruStory?.activateAudio?.() } catch { /* 音が使えなくても演出は続ける */ }

    // 動画が画面から外れていれば、動画の位置まで戻す（スマートフォンでは動画が上に固定されている）
    const frameRect = celebrationFrame(state)?.getBoundingClientRect()
    if (frameRect && frameRect.height && (frameRect.top < -frameRect.height * 0.2 || frameRect.bottom > window.innerHeight + frameRect.height * 0.2)) {
      window.scrollTo({ top: Math.max(0, window.scrollY + frameRect.top - Math.max(16, (window.innerHeight - frameRect.height) / 2.4)), behavior: still ? 'auto' : 'smooth' })
      await wait(still ? 30 : 460)
      if (!alive()) return
    }

    // ① 完了の印：円が描かれ、チェックが入り、光の輪と粒が広がる
    const origin = celebrationOrigin(state)
    const size = Math.round(Math.max(92, Math.min(148, (origin.rect?.height || 320) * 0.46)))
    root.style.setProperty('--check-x', `${origin.x.toFixed(1)}px`)
    root.style.setProperty('--check-y', `${origin.y.toFixed(1)}px`)
    root.style.setProperty('--check-size', `${size}px`)
    const check = root.querySelector('.vs-celebrate-check')
    const doneText = root.querySelector('.vs-celebrate-done')
    root.classList.add('is-check')
    run(check, [
      { opacity: 0, transform: 'translate(-50%, -50%) scale(.5)' },
      { opacity: 1, transform: 'translate(-50%, -50%) scale(1.07)', offset: 0.68 },
      { opacity: 1, transform: 'translate(-50%, -50%) scale(1)' },
    ], { duration: 520, easing: 'cubic-bezier(.22, 1, .36, 1)' })
    run(root.querySelector('.vs-check-circle'), [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 560, delay: 80, easing: 'cubic-bezier(.65, 0, .35, 1)' })
    run(root.querySelector('.vs-check-mark'), [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 360, delay: 520, easing: 'cubic-bezier(.65, 0, .35, 1)' })
    root.querySelectorAll('.vs-celebrate-ring').forEach((ring, index) => run(ring, [
      { opacity: 0.95, transform: 'scale(1)' },
      { opacity: 0, transform: `scale(${index ? 2.6 : 1.9})` },
    ], { duration: index ? 1100 : 860, delay: 820 + index * 150, easing: 'cubic-bezier(.2, .7, .3, 1)' }))
    root.querySelectorAll('.vs-celebrate-spark').forEach((spark, index) => {
      const angle = index * 30 + (index % 2 ? 9 : -6)
      const distance = size * (0.78 + (index % 3) * 0.16)
      run(spark, [
        { opacity: 0, transform: `rotate(${angle}deg) translateY(${-size * 0.42}px) scale(.4)` },
        { opacity: 1, transform: `rotate(${angle}deg) translateY(${-size * 0.55}px) scale(1)`, offset: 0.25 },
        { opacity: 0, transform: `rotate(${angle}deg) translateY(${-distance}px) scale(.6)` },
      ], { duration: 820, delay: 840 + (index % 4) * 30, easing: 'cubic-bezier(.2, .7, .3, 1)' })
    })
    run(doneText, [{ opacity: 0, transform: 'translate(-50%, 8px)' }, { opacity: 1, transform: 'translate(-50%, 0)' }], { duration: 420, delay: 760, easing: 'cubic-bezier(.22, 1, .36, 1)' })
    window.setTimeout(() => {
      if (!alive()) return
      try { window.MeguruStory?.playOrbitDecide?.({ genre: (state.story ? '' : taskSection.dataset.asset) || 'financial' }) } catch { /* 音なしで続ける */ }
    }, still ? 0 : 520)
    await wait(still ? 650 : 1500)
    if (!alive()) return

    // ② 完了の印が小さくなって動画の左上へ飛び、動画に「完了」の印がつく
    const target = stamp && origin.rect ? stamp : null
    if (target) {
      target.hidden = false
      target.style.visibility = 'hidden'
      const box = (target.querySelector('.ic') || target).getBoundingClientRect()
      const dx = box.left + box.width / 2 - origin.x
      const dy = box.top + box.height / 2 - origin.y
      const scale = Math.max(0.1, box.width / size)
      const flight = run(check, [
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
        { transform: `translate(calc(-50% + ${(dx * 0.5).toFixed(1)}px), calc(-50% + ${(dy * 0.5 - 26).toFixed(1)}px)) scale(${((1 + scale) / 2).toFixed(3)})`, opacity: 1, offset: 0.5 },
        { transform: `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px)) scale(${scale.toFixed(3)})`, opacity: 0.85 },
      ], { duration: 560, easing: 'cubic-bezier(.55, 0, .25, 1)', fill: 'forwards' })
      run(doneText, [{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' })
      if (flight) await flight.finished.catch(() => {})
      if (!alive()) return
      root.classList.add('is-stamped')
      flight?.cancel()
      target.style.visibility = ''
      run(target, [
        { opacity: 0, transform: 'scale(1.7)' },
        { opacity: 1, transform: 'scale(.92)', offset: 0.6 },
        { opacity: 1, transform: 'scale(1)' },
      ], { duration: 460, easing: 'cubic-bezier(.22, 1, .36, 1)' })
      run(target, [
        { boxShadow: '0 0 0 0 rgba(211, 224, 185, .75), 0 6px 18px rgba(0, 0, 0, .35)' },
        { boxShadow: '0 0 0 16px rgba(211, 224, 185, 0), 0 6px 18px rgba(0, 0, 0, .35)' },
      ], { duration: 700, delay: 180, easing: 'ease-out' })
    } else {
      root.classList.add('is-stamped')
      if (stamp) stamp.hidden = false
    }

    if (!state.acquired) {
      // すでに受け取っていたページなら、完了の印だけで閉じる
      await wait(still ? 250 : 520)
      if (!alive()) return
      closeCelebration()
      showToast('タスクを完了しました')
      return
    }

    // ③ 動画から「学びのページ」が浮かび上がり、画面の中央で獲得を知らせる
    await wait(still ? 120 : 300)
    if (!alive()) return
    root.classList.add('is-reward')
    try { window.MeguruStory?.playGlowReveal?.() } catch { /* 音なしで続ける */ }
    const page = root.querySelector('.vs-celebrate-page')
    const pageBox = page.getBoundingClientRect()
    const from = origin.rect ? origin : { x: window.innerWidth / 2, y: window.innerHeight * 0.72 }
    const px = from.x - (pageBox.left + pageBox.width / 2)
    const py = from.y - (pageBox.top + pageBox.height / 2)
    run(page, [
      { opacity: 0, transform: `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) scale(.16) rotate(-10deg)`, filter: 'brightness(2.4)' },
      { opacity: 1, transform: `translate(${(px * 0.3).toFixed(1)}px, ${(py * 0.3 - 34).toFixed(1)}px) scale(.86) rotate(4deg)`, filter: 'brightness(1.6)', offset: 0.56 },
      { opacity: 1, transform: 'translate(0, 0) scale(1) rotate(0deg)', filter: 'brightness(1)' },
    ], { duration: 1080, easing: 'cubic-bezier(.22, 1, .36, 1)' })
    run(root.querySelector('.vs-celebrate-text'), [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 560, delay: 760, easing: 'cubic-bezier(.22, 1, .36, 1)' })
    run(root.querySelector('.vs-celebrate-actions'), [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 480, delay: 1120, easing: 'cubic-bezier(.22, 1, .36, 1)' })
    await wait(still ? 0 : 1250)
    if (!alive()) return
    showCelebrationReady(root, state)
  }

  function showCelebrationReady(root, state) {
    state.done = true
    root.classList.add('is-ready')
    root.querySelector('[data-celebrate-next]')?.focus({ preventScroll: true })
  }

  // 「演出をスキップ」：最後の状態（完了印つき・獲得の画面）をすぐに出す
  function finishCelebration(state) {
    if (state.done) return
    state.done = true
    state.animations.forEach((animation) => { try { animation.cancel() } catch { /* 終わった演出 */ } })
    state.animations = []
    const root = celebrateRoot()
    const stamp = celebrationStamp(state)
    if (stamp) {
      stamp.hidden = false
      stamp.style.visibility = ''
    }
    if (!state.acquired) {
      closeCelebration()
      showToast('タスクを完了しました')
      return
    }
    root.classList.add('is-open', 'is-check', 'is-stamped', 'is-reward')
    showCelebrationReady(root, state)
  }

  function closeCelebration() {
    const state = celebration
    celebration = null
    const root = document.getElementById('vs-celebrate')
    state?.animations.forEach((animation) => { try { animation.cancel() } catch { /* 終わった演出 */ } })
    document.getElementById('video-main').inert = false
    document.querySelector('.video-site-header').inert = false
    const stamp = celebrationStamp(state)
    if (stamp) stamp.style.visibility = ''
    if (currentTask) renderTaskDynamic(currentTask)
    if (root && !root.hidden) {
      root.classList.add('is-closing')
      window.setTimeout(() => {
        if (celebration) return
        root.hidden = true
        root.className = 'vs-celebrate'
      }, reduced() ? 0 : 280)
    }
    if (!state?.story) document.getElementById('vs-complete-toggle')?.focus({ preventScroll: true })
  }

  // ─── 動画プレイヤー（再生位置の保存・続きから再生・98％で視聴完了・最後まで見たらタスク完了） ───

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
      motion?.pop(badge)
    })
    // 動画を見終えたら、「タスクを完了する」をやさしく光らせて、次にやることを示す
    const toggleButton = document.getElementById('vs-complete-toggle')
    if (toggleButton && !site.isCompleted(active.taskId)) toggleButton.classList.add('is-ready')
  }

  // 動画を最後まで見たら、自動でタスクを完了にして「学びのページ」を獲得する（獲得の演出も流す）。
  // 1回の再生につき一度だけ。すでに完了済みのタスクや、演出の途中では何もしない。
  function autoCompleteAfterWatching(active) {
    markWatched(active)
    if (active.autoCompleted || player !== active || celebration) return
    if (!currentTask || String(currentTask.id) !== active.taskId || site.isCompleted(active.taskId)) return
    active.autoCompleted = true
    completeTask(currentTask)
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
      pause: () => { try { return Promise.resolve(active.api?.pause?.()).catch(() => {}) } catch { return Promise.resolve() } },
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
      // 「再生終了」の通知が届かない場合も、ほぼ最後まで見たら完了にする
      if (ratio >= AUTO_COMPLETE_RATIO) autoCompleteAfterWatching(active)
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
        autoCompleteAfterWatching(active)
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
  // 画面の切り替えは、奥へ進むときは右から、戻るときは左から（video-site-motion.js）
  function viewAsset(next) {
    if (next.view === 'menu') return next.asset
    if (next.view === 'task') {
      const task = site.findTask(site.read(), next.id)
      return (task && site.findCategory(site.read(), task.categoryId)?.asset) || currentAsset || ''
    }
    return ''
  }
  function navigateRoute() {
    const next = parseHash()
    if (motion) motion.navigate(next.view, route, { asset: viewAsset(next) })
    else route()
  }
  window.addEventListener('hashchange', navigateRoute)
  menuRoot.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target.closest('.vs-task-row[data-locked], [data-category-locked], [data-story-open]') : null
    if (!target) return
    event.preventDefault()
    if (target.matches('[data-category-locked]')) {
      motion?.shake(target.closest('.vs-category') || target)
      showToast(CATEGORY_LOCKED_MESSAGE)
      return
    }
    if (target.matches('[data-locked]')) {
      motion?.shake(target)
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

  // シーン2のあと、最初の動画を学習するまでだけ、AIアシスタントの案内（story-guide.js）に、再生する動画を伝える
  function storyGuide() {
    if (!storyAtFirst() || storyEntry()?.completed) return null
    const first = firstTask()
    if (!first) return null
    const asset = site.findCategory(data, first.categoryId)?.asset || ASSET_IDS[0]
    return { asset, assetLabel: assetInfo(asset).label, taskId: String(first.id), title: first.title || storyEntry()?.title || '' }
  }

  // 中級・上級が解放されたあと（物語のシーン5で学びのページの一覧の案内を終えたあと）だけ、AIアシスタント（story-guide.js）が
  // 初級（または中級）まで獲得した動画へ案内し、中級・上級の獲得のしかたを説明する。
  // 案内する動画：開いている動画 → 開いている資産の一覧の動画 → 物語の最初の動画 → 一覧の順（獲得した段階が初級か中級のもの）
  let tierCache = null
  function tierGuide() {
    const api = window.MeguruLearningPages
    if (storyInProgress() || typeof api?.stagesUnlocked !== 'function' || !api.stagesUnlocked()) return null
    let raw = ''
    try { raw = window.localStorage.getItem('meguru-echo-archive-v1') || '' } catch { raw = '' }
    const hash = window.location.hash
    if (tierCache && tierCache.raw === raw && tierCache.hash === hash && tierCache.data === data) return tierCache.value
    let archive = {}
    try { archive = api.migrateArchive(JSON.parse(raw || '{}')) } catch { archive = {} }
    const books = archive.books || []
    // 動画のページのうち、初級か中級まで獲得していて、次の段階の復習問題（Q4・Q5）があるもののいちばん低い段階
    // （復習問題のないページ（動画の概要から自動で作ったページなど）は案内しない）
    const stageOf = (task) => {
      if (!task || !isPlayable(task)) return 0
      const stages = site.learningBooksFor(data, task, archive).map((page) => {
        const owned = books.find((book) => book.id === page.id)
        const stage = owned ? api.acquiredStage(owned) : 0
        if (stage < 1 || stage > 2) return 0
        return (owned.questions || []).some((question) => Number(question.number) === stage + 3) ? stage : 0
      }).filter(Boolean)
      return stages.length ? Math.min(...stages) : 0
    }
    const route = parseHash()
    const ordered = ASSET_IDS.flatMap((asset) => site.categoriesForAsset(data, asset).flatMap((category) => site.orderedTasks(data, category.id)))
    const candidates = []
    if (route.view === 'task') candidates.push(site.findTask(data, route.id))
    if (route.view === 'menu') candidates.push(...ordered.filter((task) => site.findCategory(data, task.categoryId)?.asset === route.asset))
    candidates.push(firstTask(), ...ordered)
    let value = null
    for (const task of candidates) {
      const stage = stageOf(task)
      if (!stage) continue
      const asset = site.findCategory(data, task.categoryId)?.asset || ASSET_IDS[0]
      value = { kind: 'tier', asset, assetLabel: assetInfo(asset).label, taskId: String(task.id), title: task.title || '', stage }
      break
    }
    tierCache = { raw, hash, data, value }
    return value
  }

  // 学びのページの一覧の中身が新しくなっていたら（rev が変わったら）、獲得済みのページの写しを新しい中身にする。
  // 画面を開いたときに一度だけ、裏で読み込む。読み込めなかったページは、次に開いたときにもう一度試す
  async function refreshOwnedPages() {
    const api = window.MeguruLearningPages
    if (!api?.refreshCatalogPages || typeof site.catalogEntry !== 'function') return
    const stale = (readArchive().books || []).filter((book) => {
      if (book.catalog !== 'drive') return false
      const entry = site.catalogEntry(book.id)
      return entry && !entry.builtIn && entry.rev !== book.catalogRev
    })
    if (!stale.length) return
    const results = await Promise.allSettled(stale.slice(0, 40).map((book) => site.loadCatalogPage(site.catalogEntry(book.id))))
    const fresh = results.filter((result) => result.status === 'fulfilled').map((result) => result.value)
    if (!fresh.length || celebration || completing.size) return
    try {
      // 読み込んでいるあいだの変更を消さないよう、書く直前に読み直す
      const { state, changed } = api.refreshCatalogPages(JSON.parse(localStorage.getItem(ARCHIVE_KEY) || '{}'), fresh)
      if (!changed) return
      localStorage.setItem(ARCHIVE_KEY, JSON.stringify(state))
      ownedBooksCache = null
    } catch { /* 古い中身のまま表示を続ける */ }
  }

  window.MeguruVideoSiteUI = Object.freeze({ openAsset, route, storyGuide, tierGuide, celebrate: celebrateStory, stopVideoThen })
  syncStoryProgress()
  navigateRoute()
  void refreshOwnedPages()
})()
