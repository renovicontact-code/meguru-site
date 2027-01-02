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
    star: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/></svg>',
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
    // 物語の動画の画面へ移る（# が変わったことを知らせないので、ここで前の画面のお知らせを消す）
    dismissScreenToast({ view: 'lesson' })
    destroyPlayer()
    currentTask = null
    if (window.location.hash !== '#lesson') window.history[replace ? 'replaceState' : 'pushState'](null, '', '#lesson')
    setView('home')
    catalog.openEntry(catalog.currentKey)
    renderLessonCrumb()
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

  // 画面にひもづくお知らせ（「この動画はまだ見れません」など）は、その画面を離れたら消す。
  // screen：お知らせを出しておく画面（screenKey の値）。空なら、画面が変わっても時間まで出しておく
  let toastScreen = ''
  const screenKey = (next) => (next.view === 'menu' ? `menu:${next.asset}` : next.view === 'task' ? `task:${next.id}` : next.view)

  function hideToast() {
    toastScreen = ''
    if (!toast || toast.hidden) return
    window.clearTimeout(toastTimer)
    toast.classList.remove('is-visible')
    toast.hidden = true
  }

  // 次の画面へ移るとき：ほかの画面のお知らせなら、すぐ消す
  function dismissScreenToast(next) {
    if (toastScreen && toastScreen !== screenKey(next)) hideToast()
  }

  function showToast(message, { screen = '' } = {}) {
    if (!toast) return
    window.clearTimeout(toastTimer)
    toastScreen = screen
    toast.textContent = message
    toast.hidden = false
    toast.classList.remove('is-visible')
    void toast.offsetWidth
    toast.classList.add('is-visible')
    toastTimer = window.setTimeout(() => {
      toast.classList.remove('is-visible')
      toastTimer = window.setTimeout(() => {
        toast.hidden = true
        toastScreen = ''
      }, 260)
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
    // #asset=financial&category=3&topic=12 … パンくずリストのカテゴリー・トピック：一覧のその場所を開いて見せる
    const asset = value.match(/^asset=([a-z]+)(?:&category=([^&]{1,64})(?:&topic=([^&]{1,64}))?)?$/)
    if (asset && ASSET_IDS.includes(asset[1])) return { view: 'menu', asset: asset[1], category: asset[2] || '', topic: asset[3] || '' }
    // #task=12&quiz=2 … 動画の画面を開いて、その級のクイズを始める（動画の一覧のクイズのボタン）
    // #task=12&quiz=2&page=ECHO-V…-03 … そのページのクイズから始める（学びの書で選んだページ）
    const task = value.match(/^task=([A-Za-z0-9_-]{1,64})(?:&quiz=([123])(?:&page=(ECHO-V\d{6,}-\d{2}))?)?$/)
    if (task) return { view: 'task', id: task[1], quiz: task[2] ? Number(task[2]) : 0, page: task[3] || '' }
    // #quiz=ECHO-V…-01&stage=2 … 学びの書から、そのページのクイズへ（ページの動画を探して開く）
    const quiz = value.match(/^quiz=(ECHO-V\d{6,}-\d{2})&stage=([123])$/)
    if (quiz) return { view: 'quiz', bookId: quiz[1], stage: Number(quiz[2]) }
    if (value === 'lesson') return { view: 'home', lesson: true }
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
    dismissScreenToast(next)
    // 開いているクイズは、ほかの画面へ移るときに閉じる。同じ動画の画面のまま（クイズを開いたあとの描き直しや、
    // ボタンを続けて押したとき）は閉じない
    const keepQuiz = Boolean(quizSession && !quizSession.story && next.view === 'task' && quizSession.task && site.sameId(quizSession.task.id, next.id))
    if (quizSession && !quizSession.story && !keepQuiz) closeQuiz()
    if (next.view === 'quiz') {
      const target = taskForBook(next.bookId)
      if (target && isPlayable(target)) window.location.replace(`#task=${encodeURIComponent(target.id)}&quiz=${next.stage}&page=${encodeURIComponent(next.bookId)}`)
      else {
        // 移った先（学びの庭）で見せる
        showToast(target ? LOCKED_MESSAGE : 'このページの動画が見つかりませんでした。', { screen: 'home' })
        window.location.replace('#garden-home')
      }
      return
    }
    if (next.view !== 'task') destroyPlayer()
    if (next.view === 'home') {
      // ブラウザの「戻る」で物語の動画の画面（#lesson）へ戻ったとき：物語の途中なら、その動画の画面を開き直す
      // （パンくずリストで一覧へ移ったあとに戻ったときなど。はじめから #lesson で開いたときは app.js が開いている）
      if (next.lesson && storyInProgress() && document.getElementById('lesson')?.hidden) {
        openStoryLesson({ replace: true })
        return
      }
      currentTask = null
      setView('home')
      return
    }
    closeLessonIfOpen()
    data = site.read()
    if (next.view === 'menu') {
      const focus = next.category ? { category: next.category, topic: next.topic } : null
      const restoring = !focus && (currentAsset === next.asset || readRestore()?.asset === next.asset)
      currentAsset = next.asset
      currentTask = null
      setView('menu')
      renderMenu(restoring, focus)
      return
    }
    const task = site.findTask(data, next.id)
    delete taskSection.dataset.taskId
    if (!task) {
      // 前のタスクの動画（読みこみ中のものも）を片づける（「動画を準備しています」が残らないように）
      destroyPlayer()
      setView('task')
      taskRoot.innerHTML = `<div class="vs-missing panel" data-motion-item><h1 id="vs-task-title">タスクが見つかりません。</h1><p>削除されたか、まだ公開されていない動画です。</p><a class="secondary" href="#garden-home">学びの庭へ戻る</a></div>`
      setCrumb(taskSection, [{ label: 'タスクが見つかりません' }])
      return
    }
    const taskAsset = site.findCategory(data, task.categoryId)?.asset || currentAsset || 'financial'
    if (!isPlayable(task)) {
      // 移った先（その資産の一覧）で見せる
      showToast(LOCKED_MESSAGE, { screen: `menu:${taskAsset}` })
      window.location.replace(`#asset=${taskAsset}`)
      return
    }
    if (opensStory(task)) {
      openStoryLesson({ replace: true })
      return
    }
    // 同じ動画の画面のまま、クイズだけを開く（動画を読み込み直さない）
    const sameTask = currentTask && site.sameId(currentTask.id, task.id) && !taskSection.hidden && taskRoot.querySelector('#vs-task-dynamic')
    currentTask = task
    currentAsset = taskAsset
    setView('task')
    if (!sameTask || !(next.quiz || keepQuiz)) renderTask(task)
    if (next.quiz && !keepQuiz) {
      // 開いたあとは # からクイズの印を外す（読み込み直しや「戻る」で、もう一度開かないように）
      window.history.replaceState(null, '', `#task=${encodeURIComponent(task.id)}`)
      openQuizSession(task, next.quiz, { bookId: next.page })
    } else if (keepQuiz) window.history.replaceState(null, '', `#task=${encodeURIComponent(task.id)}`)
  }

  // 学びのページ（書ID）の動画のタスク。管理画面でそのページを選んだタスクを先に、なければ同じ Vimeo 動画のタスク
  function taskForBook(bookId) {
    const linked = data.tasks.find((task) => String(task.learningBookId || '').trim() === bookId)
    if (linked) return linked
    const entry = typeof site.catalogEntry === 'function' ? site.catalogEntry(bookId) : null
    if (!entry) return null
    return data.tasks.find((task) => site.vimeo(task.vimeoEmbedCode)?.id === String(entry.video)) || null
  }

  function openAsset(asset) {
    if (!ASSET_IDS.includes(asset)) return false
    const target = `#asset=${asset}`
    if (window.location.hash === target) route()
    else window.location.hash = target
    return true
  }

  // ─── パンくずリスト ───
  // 動画会員サイトの階層（学びの庭 / 資産 / カテゴリー / トピック / 動画）を、各画面の上に出す。
  // 先頭の「学びの庭」は index.html に置いたまま（物語の動画の画面では、app.js がこのリンクで資産を選ぶ画面へ戻す）、そのあとを描き直す
  function setCrumb(section, items) {
    const list = section?.querySelector('.video-breadcrumb ol')
    if (!list) return
    while (list.children.length > 1) list.lastElementChild.remove()
    for (const item of items) {
      const li = document.createElement('li')
      const node = document.createElement(item.href ? 'a' : 'span')
      if (item.href) node.href = item.href
      else node.setAttribute('aria-current', 'page')
      for (const [name, value] of Object.entries(item.attrs || {})) node.setAttribute(name, value)
      node.textContent = item.label
      if (!item.href) node.title = item.label
      li.append(node)
      list.append(li)
    }
  }

  // 動画の上の階層：資産 / カテゴリー / トピック（トピックのない動画は、一覧と同じく「その他」）
  function taskTrail(task) {
    const category = task ? site.findCategory(data, task.categoryId) : null
    const asset = assetInfo(category?.asset || currentAsset || ASSET_IDS[0])
    const items = [{ label: asset.label, href: `#asset=${asset.id}` }]
    if (!category) return items
    const base = `#asset=${asset.id}&category=${encodeURIComponent(category.id)}`
    items.push({ label: category.name, href: base })
    const topics = site.topicsForCategory(data, category.id)
    const topic = task.topicId !== null ? topics.find((item) => site.sameId(item.id, task.topicId)) : null
    if (topic) items.push({ label: topic.name, href: `${base}&topic=${encodeURIComponent(topic.id)}` })
    else if (topics.length) items.push({ label: 'その他', href: `${base}&topic=other` })
    return items
  }

  // 物語の動画の画面：一覧で同じ動画のタスクの階層を出す。一覧にない動画（物語の続きの動画）は、開く前に見ていた資産の一覧へ戻れるようにする
  function renderLessonCrumb() {
    const lessonSection = document.getElementById('lesson')
    const entry = storyEntry()
    if (!lessonSection || !entry) return
    const video = site.vimeo(entry.url || '')
    const task = video ? data.tasks.find((item) => site.vimeo(item.vimeoEmbedCode)?.id === video.id) : null
    const asset = currentAsset ? assetInfo(currentAsset) : null
    const trail = task ? taskTrail(task) : asset ? [{ label: asset.label, href: `#asset=${asset.id}` }] : []
    setCrumb(lessonSection, [...trail, { label: entry.title || '', attrs: { 'data-learning-title': '' } }])
  }

  // 一覧のカテゴリー・トピックの見出しを、ヘッダーの下に見えるところまで動かす。
  // 一覧が現れる動き（少し下からずれて出る）の途中でも同じ位置になるよう、動きの影響を受けない offsetTop で測る
  function scrollToItem(element) {
    const header = document.querySelector('.video-site-header')
    const offset = header && getComputedStyle(header).position === 'sticky' ? header.offsetHeight + 12 : 12
    let top = -offset
    for (let node = element; node; node = node.offsetParent) top += node.offsetTop
    window.scrollTo({ top: Math.max(0, top), behavior: reduced() ? 'instant' : 'smooth' })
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
      // クイズの版は一覧（learning-books/index.js）にある。物語の最初のページ（builtIn）は page.entry がないので、一覧から探す
      const quizEntry = page.entry || (typeof site.catalogEntry === 'function' ? site.catalogEntry(page.id) : null)
      const quiz = typeof site.hasQuiz === 'function' && site.hasQuiz(quizEntry) ? quizEntry : null
      return { ...page, owned: ownedBook, stage: ownedBook ? api.acquiredStage(ownedBook) : 0, title: known?.title || page.entry?.title || page.book?.title || '', quiz }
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

  // 初級・中級・上級の、いまの状態（一覧の行と、動画の画面の「学びのページ」の欄で同じものを使う）
  //   clear  … クリア（この動画の学びのページすべてで、その級を獲得した）
  //   open   … 未クリア（まだ獲得していないが、いま挑戦できる。初級は動画を見て「タスクを完了する」、中級・上級はクイズ）
  //   locked … 未解放（まだ挑戦できない。前の級がまだか、中級・上級が物語で解放されていない）
  // 戻り値 … null（学びのページのない動画。管理表で「0テーマ」と決めた動画）／
  //   { tiers: [{ stage, state, cleared, ready, total }], cleared: 初級から続けてクリアした級の数, row: 行の色 }
  //   ready … その級に、いま挑戦できるページの数（前の級を獲得していて、まだその級を獲得していないページ）
  //   row … ''（初級が未クリア）／'clear-1'・'clear-2'（その級までクリアし、次の級は未解放）／
  //         'open-2'・'open-3'（その級に挑戦できる＝未クリア）／'all'（上級までクリア）
  // クイズのないページだけの動画は、初級だけ（中級・上級はない）
  function tierStates(task, archive = readArchive()) {
    // 学びのページの一覧を読み込めていないときは、ページの枚数もクイズの有無も分からないので、印を出さない（動画の画面と同じ）
    if (!window.MeguruLearningPages || !site.catalogLoaded()) return null
    const pages = pageStates(task, archive).pages
    if (!pages.length) return null
    const quizPages = pages.filter((page) => page.quiz)
    const count = pages.length && !quizPages.length ? 1 : 3
    const playable = isPlayable(task)
    // 初級のクイズは、動画を再生すると解放（クイズのないページだけの動画は、これまでどおり「タスクを完了する」で受け取れる）
    const firstOpen = playable && (!quizPages.length || videoStarted(task))
    const tiers = []
    for (let stage = 1; stage <= count; stage += 1) {
      const scope = stage === 1 ? pages : quizPages
      const cleared = scope.filter((page) => page.stage >= stage).length
      const total = scope.length
      let state = 'locked'
      if (total && cleared >= total) state = 'clear'
      // 初級は、動画を再生すると挑戦できる。中級・上級は、前の級を獲得したページがあり、解放されていれば挑戦できる。
      // 一部のページでクリアした級は、ほかのページが前の級を待っていても、途中（未クリア）として見せる（未解放にはしない）
      else if (playable && (stage === 1 ? firstOpen || cleared > 0 : cleared > 0 || (stagesOpen() && quizPages.some((page) => page.stage === stage - 1)))) state = 'open'
      const ready = playable ? scope.filter((page) => page.stage === stage - 1 && (stage === 1 ? firstOpen : stagesOpen())).length : 0
      tiers.push({ stage, state, cleared, ready, total })
    }
    let cleared = 0
    while (cleared < tiers.length && tiers[cleared].state === 'clear') cleared += 1
    const next = tiers[cleared]
    const row = !cleared ? '' : !next ? (tiers.length === 3 ? 'all' : `clear-${cleared}`) : next.state === 'open' ? `open-${next.stage}` : `clear-${cleared}`
    return { tiers, cleared, row }
  }

  // この動画に「学びのページ」がないか（一覧を読み込めていないときは、ないとは言えないので false）
  function hasNoPages(page) {
    return Boolean(window.MeguruLearningPages) && site.catalogLoaded() && !page.pages.length
  }

  // その級のクイズに、いま答えられるページ（動画のページの順）。初級は動画を再生してから（quizOffers・openQuizSession で確かめる）
  function quizQueue(task, stage, archive = readArchive()) {
    const api = window.MeguruLearningPages
    if (!api?.quizAvailable || !isPlayable(task)) return []
    return pageStates(task, archive).pages.filter((page) => page.quiz && page.stage === stage - 1 && api.quizAvailable(archive, page.id, stage).ok)
  }

  // 一覧と動画の画面に出すクイズのボタン：いま答えられる級ごとに1つ（初級は、動画を再生したのに受け取っていないページがあるとき）。
  // 学びのページは1つの動画に1枚なので、クイズも級ごとに1つ（管理画面で別のページを選んだタスクだけ、級ごとに2つになる）
  function quizOffers(task, archive = readArchive()) {
    if (!window.MeguruLearningPages?.quizAvailable || !isPlayable(task) || opensStory(task)) return []
    const offers = []
    for (const stage of [1, 2, 3]) {
      if (stage === 1 && !videoStarted(task)) continue
      const queue = quizQueue(task, stage, archive)
      if (queue.length) offers.push({ stage, count: queue.length })
    }
    return offers
  }

  function quizButtonHtml(task, offers, extraClass = '') {
    return offers.map((offer) => {
      const name = STAGE_NAMES[offer.stage - 1]
      return `<button type="button" class="vs-quiz-button tier-${offer.stage}${extraClass}" data-quiz-task="${esc(task.id)}" data-quiz-stage="${offer.stage}">${icon.sparkle}<span>${name}のクイズに答える</span>${offer.count > 1 ? `<small>${offer.count}ページ</small>` : ''}</button>`
    }).join('')
  }

  // 学びのページの初級・中級・上級を、左から順に「クリア／未クリア／未解放」の3つの印で見せる。
  // 色がつくのは獲得した級だけ（AIアシスタントの案内「獲得した段階に色がつきます」のとおり）：
  // クリアは級の色で塗り、未クリア（いま挑戦できる）は白い枠、未解放は点線と鍵の印。
  // 何ページかあって一部だけクリアした級は「1/5」と出し、クリアした割合だけ級の色で塗る
  const STAGE_NAMES = ['初級', '中級', '上級']
  const TIER_STATE_TEXT = { clear: 'クリア', open: '未クリア', locked: '未解放' }
  function tierText(tier) {
    const partial = tier.state !== 'clear' && tier.cleared > 0 && tier.total > 1
    return { short: partial ? `${tier.cleared}/${tier.total}` : TIER_STATE_TEXT[tier.state], long: `${TIER_STATE_TEXT[tier.state]}${partial ? `（${tier.total}ページ中${tier.cleared}ページクリア）` : ''}` }
  }
  function tierTrackHtml(states) {
    if (!states) return ''
    const label = `学びのページ　${states.tiers.map((tier) => `${STAGE_NAMES[tier.stage - 1]}：${tierText(tier).long}`).join('、')}`
    return `<span class="vs-page-level vs-tier-track" role="img" aria-label="${label}" title="${label}">
      <span class="vs-page-level-label">ページ</span>${states.tiers.map((tier) => {
        const glyph = tier.state === 'clear' ? icon.check : tier.state === 'locked' ? icon.lock : icon.circle
        const partial = tier.state !== 'clear' && tier.cleared > 0 && tier.total > 1
        const fill = partial ? ` is-partial" style="--fill:${Math.round(tier.cleared / tier.total * 100)}%` : ''
        return `<i class="vs-tier stage-${tier.stage} is-${tier.state}${fill}">${glyph}<b>${STAGE_NAMES[tier.stage - 1]}</b><small>${tierText(tier).short}</small></i>`
      }).join('')}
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
    if (!ownedBooksCache) ownedBooksCache = readArchive()
    const offers = locked ? [] : quizOffers(task, ownedBooksCache)
    // 行の色：初級をクリアすると初級の色、次の級に挑戦できるとその級の色（未クリアの形）、上級までクリアすると特別な色
    const tiers = locked ? null : tierStates(task, ownedBooksCache)
    const tierRow = tiers?.row || ''
    const statusIcon = locked ? icon.lock : tierRow === 'all' ? icon.star : tierRow.startsWith('open-') ? icon.sparkle : tierRow ? icon.check : done ? icon.check : icon.play
    // 一覧のクイズのボタンから開くと、動画の画面とクイズが同時に開くので、その級の声を一覧を描くときに読みこんでおく
    if (offers.length) window.MeguruAiVoice?.preloadQuiz?.(offers.map((offer) => `start-${offer.stage}`))
    return `<div class="vs-task-item${offers.length ? ' has-quiz' : ''}"><a class="vs-task-row${done ? ' is-complete' : ''}${locked ? ' is-locked' : ''}${playableNow ? ' is-now' : ''}${upNext ? ' is-next' : ''}${tierRow ? ` has-tier tier-${tierRow}` : ''}" href="#task=${encodeURIComponent(task.id)}" data-task-id="${esc(task.id)}"${locked ? ' data-locked="true" aria-disabled="true"' : ''}${story ? ' data-story-open' : ''} style="--vs-icon:${esc(color)}">
      <span class="vs-task-status" aria-hidden="true">${statusIcon}</span>
      <span class="vs-task-main">
        <span class="vs-task-titleline"><span class="vs-task-number">${String(number).padStart(2, '0')}</span><span class="vs-task-title">${esc(task.title)}</span></span>
        <span class="vs-task-meta">${playableNow ? `<span class="vs-now-chip">${story ? '今回の動画' : '再生できます'}</span>` : ''}${upNext ? '<span class="vs-now-chip is-next">次はここ</span>' : ''}${locked ? `<span class="vs-lock-reason">${icon.lock}物語を進めると見られます</span>` : ''}${done ? `<span class="vs-done-chip is-solid">${icon.check}完了</span>` : locked ? '' : '<span class="vs-todo-chip">未完了</span>'}<span class="vs-estimate" data-estimate-for="${esc(task.id)}" title="目安の所要時間"${estimate ? '' : ' hidden'}>${icon.clock}${esc(estimate)}</span></span>
        ${tiers ? `<span class="vs-task-tiers">${tierTrackHtml(tiers)}</span>` : ''}
      </span>
      <span class="vs-task-arrow" aria-hidden="true">${locked ? '' : icon.right}</span>
      <span class="sr-only">${done ? '（完了）' : ''}${locked ? '（まだ見れません）' : ''}</span>
    </a>${offers.length ? `<div class="vs-task-quiz">${quizButtonHtml(task, offers)}</div>` : ''}</div>`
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

  function renderMenu(restoring = false, focus = null) {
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
    if (focus) {
      // パンくずリストのカテゴリー・トピックから来たとき：そのカテゴリー（とトピック）だけを開く
      collapsed = new Map()
      search = { query: '', status: 'all', topic: 'all' }
      collapsed.set(`cat:${focus.category}`, false)
      if (focus.topic) collapsed.set(`${focus.category}:${focus.topic}`, false)
    } else if (restore?.asset === asset.id) {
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
    setCrumb(menuSection, [{ label: asset.label }])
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
    if (focus) {
      // # から開く場所の印を外す（読み込み直しや「戻る」で、もう一度その場所へ飛ばないように）
      window.history.replaceState(null, '', `#asset=${asset.id}`)
      const target = (focus.topic && menuRoot.querySelector(`[data-topic-key="${CSS.escape(`${focus.category}:${focus.topic}`)}"]`))
        || menuRoot.querySelector(`[data-category-key="${CSS.escape(`cat:${focus.category}`)}"]`)
      window.scrollTo({ top: 0, behavior: 'instant' })
      revealItems(menuRoot)
      if (target) window.requestAnimationFrame(() => scrollToItem(target))
    } else if (restore?.asset === asset.id && typeof restore.scrollY === 'number') {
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
    [...panel.querySelectorAll('.vs-task-item')].forEach((row, index) => {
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

  // 学びのページの級。どの級も、その級のクイズ（選択式3問と記述式1問）をクリアすると獲得する（4問すべてに答えればクリア。正解の数は問わない）
  const PAGE_STAGES = [['初級'], ['中級'], ['上級']]
  // クイズの解放条件（箇条書きで一言ずつ）。初級は、その動画を再生すると解放。中級・上級は、前の級のクイズのクリアと、物語のシーン5（まだのときだけ出す）。
  // 条件を増やすとき（学んでから何日たったか など）は、ここに一行ずつ足す
  //（解放のしくみは、初級は videoStarted、中級・上級は learning-pages.js の quizAvailable）
  function unlockRules(stage, open) {
    if (stage === 1) return ['動画を再生する']
    const rules = [`${STAGE_NAMES[stage - 2]}のクイズをクリア`]
    if (!open) rules.push('物語のシーン5を終える')
    return rules
  }
  const bullets = (items) => items.map((item) => `・${esc(item)}`).join('<br>')
  // 吹き出しの見出し：何の条件かが分かるように「〇〇クイズの解放条件」と「〇〇ページの獲得条件」。
  // 色は級の色のまま、クイズの解放は枠だけ・ページの獲得は塗りにして、別の項目だと分かるようにする（CSS の .is-unlock / .is-gain）
  const unlockTip = (name, items) => ['unlock', `${name}クイズの解放条件`, bullets(items)]
  const gainTip = (name, items) => ['gain', `${name}ページの獲得条件`, bullets(items)]
  // その動画を再生したことがあるか（初級のクイズの解放条件）。再生した記録・見終えた記録・完了・途中の再生位置のどれかがあれば再生済み
  function videoStarted(task) {
    if (!task) return false
    if (player?.played && player.taskId === String(task.id)) return true
    const progress = site.taskProgress(task.id)
    return Boolean(progress.videoPlayedAt || progress.videoWatchedAt || progress.completedAt) || Number(progress.position) > 0
  }
  // 中級・上級は、物語のシーン5で「学びの書」の案内を最後まで終えると解放される（それまでは獲得できない）
  function stagesOpen() {
    const api = window.MeguruLearningPages
    return typeof api?.stagesUnlocked === 'function' ? api.stagesUnlocked() : true
  }
  // クイズのないページ（動画の概要から自動で作ったページなど）は、初級だけ。「タスクを完了する」で受け取る
  const PLAIN_PAGE_STAGES = [
    ['初級', 'タスクを完了する'],
    ['中級', 'なし'],
    ['上級', 'なし'],
  ]
  // states … tierStates() の結果。各級の右に、一覧と同じ「クリア／未クリア／未解放」を出す
  // done … タスクを完了済みか（未完了なら、初級は「タスクを完了する」から始めると案内する）
  function tierTagHtml(tier) {
    const glyph = tier.state === 'clear' ? icon.check : tier.state === 'locked' ? icon.lock : icon.circle
    // 何ページ獲得したかは、となりの印と数（1/4）で見せるので、札は状態だけ
    return `<small class="vs-tier-tag is-${tier.state}">${glyph}<span>${TIER_STATE_TEXT[tier.state]}</span></small>`
  }
  // 級ごとの印：ページ1枚につき1つ。獲得したページは級の色で塗り、いま挑戦できるページは級の色の枠、まだのページは点線
  //（左から獲得→挑戦できる→まだの順に並べるので、どこまで進んだかがひと目で分かる）
  function tierMeterHtml(tier) {
    if (!tier.total) return ''
    const locked = Math.max(0, tier.total - tier.cleared - tier.ready)
    const marks = tier.total > 10
      ? `<span class="vs-tier-bar" style="--clear:${Math.round(tier.cleared / tier.total * 100)}%;--ready:${Math.round((tier.cleared + tier.ready) / tier.total * 100)}%"></span>`
      : `${'<i class="is-clear"></i>'.repeat(tier.cleared)}${'<i class="is-ready"></i>'.repeat(tier.ready)}${'<i></i>'.repeat(locked)}`
    return `<span class="vs-tier-progress"><span class="vs-tier-meter" aria-hidden="true">${marks}</span><span class="vs-tier-count" aria-label="${tier.total}ページ中${tier.cleared}ページ獲得"><strong>${tier.cleared}</strong>/${tier.total}</span></span>`
  }
  // 各級の短いクイズの解放条件（行の中）と、クイズの解放条件・ページの獲得条件の箇条書き（押す・カーソルを合わせると出る吹き出し）
  function tierNotes(tier, prev, done, open) {
    const name = STAGE_NAMES[tier.stage - 1]
    const before = tier.stage > 1 ? STAGE_NAMES[tier.stage - 2] : ''
    const chip = '<em class="is-unlock">クイズ解放</em>'
    const short = tier.stage === 1 ? `${chip}動画を再生`
      : !open ? `${chip}シーン5を終える`
      : `${chip}${before}クリア <strong>${prev.cleared}/${prev.total}</strong>`
    return { short, tip: [unlockTip(name, unlockRules(tier.stage, open)), gainTip(name, [`${name}のクイズをクリア`])] }
  }
  function tierRowHtml(tier, label, notes, stateClass) {
    const id = `vs-tier-tip-${tier.stage}`
    return `<li class="${stateClass} tier-${tier.stage} has-tip">
      <button type="button" class="vs-tier-row" data-tier-tip aria-expanded="false" aria-controls="${id}" aria-describedby="${id}">
        <b>${label}</b><span class="vs-tier-cond">${notes.short}</span>${tierMeterHtml(tier)}${tierTagHtml(tier)}<span class="vs-tier-more" aria-hidden="true">${icon.help}</span>
      </button>
      <div class="vs-tier-tip" id="${id}" role="tooltip">${notes.tip.map(([kind, head, html]) => `<p class="is-${kind}"><b>${head}</b><span>${html}</span></p>`).join('')}</div>
    </li>`
  }
  function pageSteps(states, quizzable = true, done = true) {
    const tierAt = (index) => states?.tiers[index] || { stage: index + 1, state: index ? 'locked' : 'open', cleared: 0, ready: 0, total: 0 }
    const stateClass = (tier) => tier.state === 'clear' ? 'is-done' : tier.state === 'open' ? 'is-next' : 'is-sealed'
    if (!quizzable) {
      return `<ol class="vs-page-steps" aria-label="学びのページの級（押すと、ページの獲得条件が出ます）">${PLAIN_PAGE_STAGES.map(([label, text], index) => {
        if (index > 0) return `<li class="is-none tier-${index + 1}"><b>${label}</b><span>${text}</span><small>クイズなし</small></li>`
        const tier = tierAt(0)
        // クイズがないので、ページの獲得条件だけを出す
        const notes = { short: `<em class="is-gain">ページ獲得</em>${esc(text)}`, tip: [gainTip(label, [text])] }
        return tierRowHtml(tier, label, notes, stateClass(tier))
      }).join('')}</ol>`
    }
    const open = stagesOpen()
    return `<ol class="vs-page-steps" aria-label="学びのページの級（押すと、クイズの解放条件とページの獲得条件が出ます）">${PAGE_STAGES.map(([label], index) => {
      const tier = tierAt(index)
      return tierRowHtml(tier, label, tierNotes(tier, index ? tierAt(index - 1) : null, done, open), stateClass(tier))
    }).join('')}</ol>`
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

  function pageCopy(page, done, played = done) {
    const count = page.pages.length
    // 一覧を読み込めていないと、この動画のページが分からない
    if (window.MeguruLearningPages && !site.catalogLoaded()) return '「学びのページ」の一覧を読み込めませんでした。ページを読み込み直してください。'
    const quiz = page.missing.some((item) => item.quiz)
    if (page.owned) return count > 1 ? `この動画の学びのページ${count}枚が、エコーの本に加わっています。` : 'エコーの本に加わっています。'
    if (!quiz) {
      if (done && page.some) return `まだ受け取っていないページが${page.missing.length}枚あります。受け取ると、エコーの本に加わります。`
      if (done) return count > 1 ? `この動画の学びのページ${count}枚を、まだ受け取っていません。受け取ると、エコーの本に加わります。` : 'まだ受け取っていません。受け取ると、エコーの本に加わります。'
      if (page.some) return `「タスクを完了する」を押すと、まだ受け取っていない${page.missing.length}枚がエコーの本に加わります。`
      return count > 1 ? `「タスクを完了する」を押すと、この動画の学びのページ${count}枚がエコーの本に加わります。` : '「タスクを完了する」を押すと、エコーの本に加わります。'
    }
    // クイズのあるページは、1ページずつクイズに答えて受け取る
    if (done && page.some) return `まだ受け取っていないページが${page.missing.length}枚あります。クイズに答えると、1ページずつエコーの本に加わります。`
    if (done) return count > 1 ? `この動画の学びのページは${count}枚です。初級のクイズに答えると、1ページずつエコーの本に加わります。` : '初級のクイズに答えると、エコーの本に加わります。'
    // 初級のクイズは、動画を再生すると答えられる（答えて提出すると、タスクも完了する）
    if (!played) return '動画を再生すると、初級のクイズに答えられます。'
    if (page.some) return `まだ受け取っていないページが${page.missing.length}枚あります。クイズに答えると、1ページずつエコーの本に加わります。`
    return count > 1 ? `この動画の学びのページは${count}枚です。初級のクイズに答えると、1ページずつエコーの本に加わります。` : '初級のクイズに答えると、エコーの本に加わります。'
  }

  // 「学びのページ」の欄：複数のページがあるときは、獲得したページと、その段階・学びの書で読むリンクを並べる
  //（まだ獲得していないページは並べない。何枚獲得したかは、上の級ごとの印で分かる）
  function pageListHtml(page) {
    const owned = page.pages.filter((item) => item.stage > 0)
    if (page.pages.length < 2 || !owned.length) return ''
    const href = (id) => `../echo-archive/index.html?collection=1&amp;page=${encodeURIComponent(id)}`
    return `<ol class="vs-page-list" aria-label="獲得した学びのページ（${owned.length}枚）">${owned.map((item) => {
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
    // 描き直すと前の動画の枠は消えるので、ここで片づけておく（動画のないタスクへ移ったときも、前の動画の状態が残らないように）
    destroyPlayer()
    preloadQuizVoices(task)
    const category = site.findCategory(data, task.categoryId)
    const asset = assetInfo(category?.asset || currentAsset)
    const video = site.vimeo(task.vimeoEmbedCode)
    const watched = Boolean(site.taskProgress(task.id).videoWatchedAt)
    taskSection.dataset.asset = asset.id
    taskSection.dataset.taskId = String(task.id)
    document.querySelectorAll('[data-vs-asset-name]').forEach((element) => { element.textContent = asset.label })
    setCrumb(taskSection, [...taskTrail(task), { label: task.title }])
    taskRoot.innerHTML = `
      <div class="vs-task-toolbar" data-motion-item>
        <a class="vs-back" href="#asset=${asset.id}" data-vs-back>${icon.left}<span>一覧へ戻る</span></a>
        <span id="vs-toolbar-state"></span>
      </div>
      <div class="lesson-head vs-task-head" data-motion-item>
        <span class="vs-head-glints" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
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
    const offers = quizOffers(task)
    // 学びのページの一覧を読み込めていないときは、ページの段階や枚数が分からないので、読み込めなかったことだけを出す
    const catalogMissing = Boolean(window.MeguruLearningPages) && !site.catalogLoaded()
    // クイズのないページ（動画の概要から自動で作ったページなど）は、これまでどおり「受け取る」で受け取る
    const plainMissing = page.missing.filter((item) => !item.quiz)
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
      ${hasNoPages(page) ? `<section class="panel vs-page is-none" aria-labelledby="vs-page-title" data-motion-item>
        <div class="vs-page-copy">
          <h2 id="vs-page-title">${icon.sparkle}<span>「学びのページ」</span></h2>
          <p>この動画には、「学びのページ」はありません。</p>
        </div>
        <p class="video-learning-error" id="vs-acquire-error" role="alert"></p>
      </section>` : `<section class="panel vs-page${page.owned ? ' is-owned' : ''}${page.pages.length > 1 ? ' has-list' : ''}${catalogMissing ? '' : ' is-stacked'}" aria-labelledby="vs-page-title" data-motion-item>
        <div class="vs-page-copy">
          <h2 id="vs-page-title">${icon.sparkle}<span>「学びのページ」</span></h2>
          <p>${pageCopy(page, done, done || videoStarted(task))}</p>
          ${catalogMissing ? '' : pageSteps(tierStates(task), page.pages.some((item) => item.quiz), done)}
          ${catalogMissing ? '' : pageListHtml(page)}
        </div>
        <div class="vs-page-actions">
          ${page.owned && !catalogMissing ? `<span class="vs-page-owned">${icon.check}${page.pages.length > 1 ? `${page.pages.length}枚とも` : ''}${PAGE_STAGES[Math.min(3, page.stage || 1) - 1][0]}まで獲得済み</span>` : ''}
          ${quizButtonHtml(task, offers, ' primary')}
          ${done && plainMissing.length ? `<button type="button" class="primary" id="vs-acquire">${page.some ? `残りの「学びのページ」を受け取る（${plainMissing.length}枚）` : '「学びのページ」を受け取る'}</button>` : ''}
          ${page.some ? `<a class="secondary" href="../echo-archive/index.html?collection=1&amp;page=${encodeURIComponent(page.target || page.id)}">${icon.book}学びの書で読む</a>` : ''}
        </div>
        <p class="video-learning-error" id="vs-acquire-error" role="alert"></p>
      </section>`}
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
  // 「タスクを完了する」を押すと、クイズのあるページがあれば、まず初級のクイズを開く（提出したときに完了を記録し、ページを獲得する）。
  // クイズのないページだけなら、すぐに完了を記録してページを獲得する。
  // どちらも、動画の画面の上（少し透ける幕）で、完了の印 → 動画に完了印がつく → 学びのページの獲得、と演出する。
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
    const missing = api ? pageStates(task).missing : []
    // クイズのあるページは、まずクイズを開く。答えて提出したときにタスクを完了し、
    // 完了の印 → 「学びのページ」の獲得、の順に見せる（クイズを閉じたときは、タスクは未完了のまま）。
    // クイズのないページ（動画の概要から作ったページなど）だけ、これまでどおり完了と同時に受け取る
    const quizCount = missing.filter((page) => page.quiz).length
    const pending = missing.filter((page) => !page.quiz)
    const loads = pending.filter((page) => page.entry)
    const errorText = document.getElementById('vs-acquire-error')
    if (errorText) errorText.textContent = ''
    if (quizCount && !site.isCompleted(id)) {
      completing.add(id)
      // 動画を止め、全画面を解いてから、クイズを開く
      void stopVideoThen(() => player?.pause?.(), () => {
        completing.delete(id)
        if (!currentTask || String(currentTask.id) !== id || celebration || quizSession) return
        openQuizSession(task, 1, { afterVideo: true, completing: true })
      })
      return
    }
    if (!loads.length) {
      finishTask(task, pending, new Map(), quizCount)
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
        finishTask(task, pending, new Map(loaded), quizCount)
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

  function finishTask(task, pending, loaded, quizCount = 0) {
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
      const message = caught instanceof Error && caught.message.includes('公開') ? caught.message : acquire ? 'タスクの完了と「学びのページ」を保存できませんでした。もう一度お試しください。' : 'タスクの完了を保存できませんでした。もう一度お試しください。'
      if (errorText) errorText.textContent = message
      showToast(message)
      return
    }
    ownedBooksCache = null
    void savePosition(true)
    const state = { task, acquired: acquire, acquiredCount, step, bookId, firstStoryPage, content, quizCount: acquire ? 0 : quizCount, animations: [], done: false }
    celebration = state
    renderTaskDynamic(task)
    // 動画を止めてから、完了の印と「学びのページ」の演出を始める
    void stopVideoThen(() => player?.pause?.(), () => { if (celebration === state) void playCelebration(state) })
  }

  // 動画の一時停止を待ってから（止まったことが見えるよう、ひと呼吸おいて）次へ進む。止まらなくても長くは待たない
  async function stopVideoThen(pause, next, { limit = 900, breath = 240 } = {}) {
    try {
      if (document.fullscreenElement) await document.exitFullscreen?.().catch?.(() => {})
    } catch { /* 全画面でなければそのまま */ }
    let paused = null
    try { paused = pause?.() } catch { paused = null }
    if (paused && typeof paused.then === 'function') {
      await Promise.race([Promise.resolve(paused).catch(() => {}), wait(limit)])
      await wait(reduced() ? 0 : breath)
    }
    next()
  }

  // 物語の動画の画面（app.js）で学習を完了したときも、動画の上に完了の印がつき、「学びのページ」が浮かび上がる同じ演出を使う
  // エコーにページを与えたら、本にページを挟む映像を、押したこの画面のまま音つきで再生する。
  // 別の画面へ移ってから再生すると、iPhone では音を出せない（画面の操作が必要になる）ため。
  // 映像のあとは、学びの循環の画面で生命力と記録を保存し（映像は省く）、すみかへ戻る。
  // 本の姿を選んだあとは選んだ本の映像、選ぶ前はエコーの生命力で選ぶ（51以上はきれいな本の映像。../meguru/book-close-video.js）。
  // 画面はまず真っ黒にして、映像の黒い始まりからそのまま明るくする（読み込み中の絵や効果音は出さない）。
  function playGiftBinding(bookId, stage = 1) {
    if (document.querySelector('.vs-gift-binding')) return
    const root = siteRoot()
    const book = encodeURIComponent(bookId || '')
    // stage … 与えるページの級（中級・上級をクイズで獲得したときは 2・3）
    const tier = Math.max(1, Math.min(3, Number(stage) || 1))
    const afterUrl = `${root}learning-loop/index.html?from=video-site&give=1&played=1&book=${book}&content=${book}${tier > 1 ? `&stage=${tier}` : ''}`
    let soundOn = true
    try { soundOn = JSON.parse(localStorage.getItem('meguru-echo-prototype-v1') || '{}').soundOn !== false } catch { /* 音ありで再生する */ }
    const overlay = document.createElement('div')
    overlay.className = 'vs-gift-binding'
    overlay.setAttribute('role', 'dialog')
    overlay.setAttribute('aria-modal', 'true')
    overlay.setAttribute('aria-label', '学びのページを本に綴じる映像')
    const bookClose = window.MeguruBookClose
    // 卵から生まれたエコーの本の姿を選んだあとは、ドラゴンの本の映像ではなく、選んだ本の映像を流す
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

  function celebrateStory({ frame, stamp, title, nextLabel, note, onNext, quiz = false } = {}) {
    if (celebration || !frame) return false
    const state = {
      story: true, frame, stamp: stamp || null, title: title || '', nextLabel: nextLabel || '次へ進む', note: note || '', onNext,
      task: null, acquired: true, step: 'story', animations: [], done: false,
      // quiz … クイズを提出したあと（完了の印 → ページの獲得、の順に見せる）
      quiz: Boolean(quiz),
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
          <button type="button" class="vs-celebrate-back" data-celebrate-back hidden>この動画の画面へ戻る</button>
        </div>
      </div>
      <button type="button" class="vs-celebrate-skip" data-celebrate-skip>演出をスキップ</button>`
    // 演出の間は、うしろの画面がスクロールで動かないようにする（完了印の着地点がずれないように）。獲得の画面が長いときは、その中だけを動かせる
    const hold = (event) => { if (!root.classList.contains('is-tall')) event.preventDefault() }
    root.addEventListener('wheel', hold, { passive: false })
    root.addEventListener('touchmove', hold, { passive: false })
    window.addEventListener('resize', () => { if (celebration) fitCelebration(root) })
    root.querySelector('[data-celebrate-skip]').addEventListener('click', () => { if (celebration) finishCelebration(celebration) })
    root.querySelector('[data-celebrate-stay]').addEventListener('click', () => {
      if (celebration?.stay) celebration.stay()
      else closeCelebration()
    })
    root.querySelector('[data-celebrate-next]').addEventListener('click', () => celebration?.next?.())
    root.querySelector('[data-celebrate-back]').addEventListener('click', () => closeCelebration())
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
    // ページを受け取らない完了（学びのページのない動画など）は、ダイアログの名前を「タスク完了」にする（「獲得しました」と読み上げない）
    if (state.acquired === false) {
      root.removeAttribute('aria-labelledby')
      root.setAttribute('aria-label', 'タスク完了')
    } else {
      root.removeAttribute('aria-label')
      root.setAttribute('aria-labelledby', 'vs-celebrate-title')
    }
    const bookTitle = state.story ? state.title : state.content?.title || state.pageTitle || state.task.title
    const book = root.querySelector('[data-celebrate-book]')
    book.textContent = !state.story && state.acquiredCount > 1 ? `${bookTitle}　ほか${state.acquiredCount - 1}枚` : bookTitle
    // 題名を出さない画面（最初に貰う「学びのページ」）では、行ごと出さない（余白も残さない）
    book.hidden = !book.textContent
    // 獲得した級（初級・中級・上級）の印
    const tier = Math.max(1, Math.min(3, Number(state.stage) || 1))
    root.querySelectorAll('.vs-tier-seal, .vs-tier-chip').forEach((element) => {
      element.className = `${element.classList.contains('vs-tier-seal') ? 'vs-tier-seal' : 'vs-tier-chip'} tier-${tier}`
      element.textContent = STAGE_NAMES[tier - 1]
    })
    root.querySelector('.vs-celebrate-page')?.setAttribute('data-tier', String(tier))
    root.querySelector('.vs-celebrate-kicker').textContent = state.quiz ? 'クイズの提出お疲れ様でした' : state.story ? '動画学習お疲れ様でした' : 'タスク完了・動画学習お疲れ様でした'
    root.querySelector('.vs-celebrate-done').innerHTML = `${icon.check}${state.doneLabel || (state.story ? '学習完了' : 'タスク完了')}`
    const note = root.querySelector('[data-celebrate-note]')
    const next = root.querySelector('[data-celebrate-next]')
    const stay = root.querySelector('[data-celebrate-stay]')
    // 物語の動画では、獲得のあとは物語の続きへ進む（動画の画面へは戻らない）
    stay.style.display = state.story ? 'none' : ''
    stay.textContent = 'この動画の画面へ戻る'
    state.stay = null
    const back = root.querySelector('[data-celebrate-back]')
    back.hidden = true
    if (state.quiz && state.remaining > 0) {
      // 次のページのクイズへ（1ページずつ）。物語の続き（シーン4）へ進む印がついたときは、シーン4を先に案内する
      const label = `次のクイズへ（${state.nextNumber}/${state.total}）`
      const toNextQuiz = () => { closeCelebration(); openQuizSession(state.task, state.stage, { continued: true }) }
      if (state.firstStoryPage) {
        next.textContent = '次へ進む'
        note.textContent = 'シーン4で、このページを届けましょう。残りのクイズは、あとで動画の一覧から答えられます。'
        state.next = () => window.location.assign(`${siteRoot()}meguru/scene4/index.html`)
        stay.textContent = `先に${label}`
        state.stay = toNextQuiz
      } else if (state.step === 'echo') {
        // エコーに与えるか、続けて学習する（次のページのクイズへ進む）かを選べる
        offerGiftOrContinue({ next, stay, note, state, tier, onContinue: toNextQuiz, continueText: `次のクイズ ${state.nextNumber}/${state.total}` })
      } else {
        next.textContent = label
        note.textContent = '残りのクイズは、あとで動画の一覧から答えることもできます。'
        state.next = toNextQuiz
        stay.textContent = 'あとで答える'
      }
    } else if (state.story) {
      next.textContent = state.nextLabel
      note.textContent = state.note
      state.next = () => state.onNext?.()
    } else if (state.step === 'scene4') {
      next.textContent = '次へ進む'
      // 見出しで「獲得しました」と言っているので、ここでは次にすることだけを短く添える
      note.textContent = 'シーン4で、このページを届けましょう。'
      state.next = () => window.location.assign(`${siteRoot()}meguru/scene4/index.html`)
    } else if (state.step === 'echo') {
      // エコーに与えるか、続けて学習する（次の動画へ進む）かを選べる。この動画の画面へ戻る道も、小さく残す
      offerGiftOrContinue({ next, stay, note, state, tier, onContinue: () => continueLearning(state.task) })
      back.hidden = false
    } else {
      next.textContent = '学びの書で読む'
      note.textContent = 'いつでも読み返せます。'
      state.next = () => window.location.assign(`${siteRoot()}echo-archive/index.html?collection=1`)
    }
    // 説明のない場合は、行ごと出さない（余白も残さない）
    note.hidden = !note.textContent
  }

  // シーン4のあとに「学びのページ」を獲得したとき：「エコーに与える」か「続けて学習する」かの2つのボタンを出す。
  // 続けて学習するを選んだページは「まだ与えていないページ」として残り、トップページの「次の一歩」からまとめて与えられる（src/components/Sanctuary.tsx）
  function offerGiftOrContinue({ next, stay, note, state, tier, onContinue, continueText = '' }) {
    next.innerHTML = '<span>エコーに<span class="learning-page-term">「学びのページ」</span>を与える</span>'
    state.next = () => playGiftBinding(state.bookId, tier)
    stay.innerHTML = `続けて学習する${continueText ? `<small>${esc(continueText)}</small>` : ''}`
    state.stay = onContinue
    note.innerHTML = '<span>あとからトップページで、</span><span>まとめて与えることもできます。</span>'
    window.MeguruBookClose?.prepareChosen?.()
  }

  // 「続けて学習する」：まだ完了していない次の動画へ進む。
  // 同じカテゴリーのこのあとの動画 → 同じカテゴリーの前の動画 → 同じ資産のほかのカテゴリーの順に探し、なければその資産の動画の一覧を開く
  function nextToLearn(task) {
    const asset = site.findCategory(data, task.categoryId)?.asset || currentAsset
    const own = site.orderedTasks(data, task.categoryId)
    const at = own.findIndex((item) => site.sameId(item.id, task.id))
    const others = site.categoriesForAsset(data, asset)
      .filter((category) => !site.sameId(category.id, task.categoryId) && categoryOpenable(category))
      .flatMap((category) => site.orderedTasks(data, category.id))
    const next = [...own.slice(at + 1), ...own.slice(0, Math.max(0, at)), ...others].find((item) => !site.isCompleted(item.id) && isPlayable(item))
    return { asset, next: next || null }
  }
  function continueLearning(task) {
    const { asset, next } = nextToLearn(task)
    closeCelebration()
    window.location.hash = next ? `#task=${encodeURIComponent(next.id)}` : `#asset=${asset}`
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
      // クイズから来たときは、クイズの画面が消えるあいだに位置を合わせる（動きを見せないので、待たない）
      const jump = still || state.quiz
      window.scrollTo({ top: Math.max(0, window.scrollY + frameRect.top - Math.max(16, (window.innerHeight - frameRect.height) / 2.4)), behavior: jump ? 'instant' : 'smooth' })
      await wait(jump ? 30 : 460)
      if (!alive()) return
    }

    // ① 完了の印：円が描かれ、チェックが入り、光の輪と粒が広がる（全体で 0.85 秒）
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
    ], { duration: 340, easing: 'cubic-bezier(.22, 1, .36, 1)' })
    run(root.querySelector('.vs-check-circle'), [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 320, delay: 30, easing: 'cubic-bezier(.65, 0, .35, 1)' })
    run(root.querySelector('.vs-check-mark'), [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 220, delay: 270, easing: 'cubic-bezier(.65, 0, .35, 1)' })
    root.querySelectorAll('.vs-celebrate-ring').forEach((ring, index) => run(ring, [
      { opacity: 0.95, transform: 'scale(1)' },
      { opacity: 0, transform: `scale(${index ? 2.6 : 1.9})` },
    ], { duration: index ? 760 : 600, delay: 440 + index * 90, easing: 'cubic-bezier(.2, .7, .3, 1)' }))
    root.querySelectorAll('.vs-celebrate-spark').forEach((spark, index) => {
      const angle = index * 30 + (index % 2 ? 9 : -6)
      const distance = size * (0.78 + (index % 3) * 0.16)
      run(spark, [
        { opacity: 0, transform: `rotate(${angle}deg) translateY(${-size * 0.42}px) scale(.4)` },
        { opacity: 1, transform: `rotate(${angle}deg) translateY(${-size * 0.55}px) scale(1)`, offset: 0.25 },
        { opacity: 0, transform: `rotate(${angle}deg) translateY(${-distance}px) scale(.6)` },
      ], { duration: 580, delay: 450 + (index % 4) * 20, easing: 'cubic-bezier(.2, .7, .3, 1)' })
    })
    run(doneText, [{ opacity: 0, transform: 'translate(-50%, 8px)' }, { opacity: 1, transform: 'translate(-50%, 0)' }], { duration: 260, delay: 380, easing: 'cubic-bezier(.22, 1, .36, 1)' })
    window.setTimeout(() => {
      if (!alive()) return
      try { window.MeguruStory?.playOrbitDecide?.({ genre: (state.story ? '' : taskSection.dataset.asset) || 'financial' }) } catch { /* 音なしで続ける */ }
    }, still ? 0 : 270)
    await wait(still ? 650 : 850)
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
      ], { duration: 340, easing: 'cubic-bezier(.55, 0, .25, 1)', fill: 'forwards' })
      run(doneText, [{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' })
      const land = () => {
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
      }
      const landed = flight ? flight.finished.then(land, () => {}) : Promise.resolve(land())
      // ページを受け取るときは、印が着くのを待たずに、飛び立ってすぐページを出し始める（何もない画面をはさまない）
      if (state.acquired && flight) await wait(130)
      else await landed
      if (!alive()) return
    } else {
      root.classList.add('is-stamped')
      if (stamp) stamp.hidden = false
    }

    if (!state.acquired) {
      // すでに受け取っていたページなら、完了の印だけで閉じる（完了済みのタスクにクイズのページが残っていれば、続けてクイズへ）
      await wait(still ? 250 : 520)
      if (!alive()) return
      closeAfterCheck(state)
      return
    }

    // ③ 動画から「学びのページ」が浮かび上がり、画面の中央で獲得を知らせる
    if (still) await wait(120)
    if (!alive()) return
    await playReward(root, state, origin, run, still, alive)
  }

  // 完了の印だけで閉じる（ページは受け取っていない）。この動画にクイズのあるページがあれば、クイズの案内を開く
  function closeAfterCheck(state) {
    closeCelebration()
    if (state.quizCount && state.task) openQuizSession(state.task, 1, { afterVideo: true })
    else showToast('タスクを完了しました')
  }

  // 獲得の画面が画面より長いとき（小さなスマートフォン）は、上下が切れないように、その中だけをスクロールする
  function fitCelebration(root) {
    root.classList.remove('is-tall')
    root.classList.toggle('is-tall', root.querySelector('.vs-celebrate-reward').offsetHeight > root.clientHeight)
  }

  async function playReward(root, state, origin, run, still, alive) {
    root.classList.add('is-reward')
    fitCelebration(root)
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
    ], { duration: 720, easing: 'cubic-bezier(.22, 1, .36, 1)' })
    run(root.querySelector('.vs-celebrate-text'), [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 380, delay: 380, easing: 'cubic-bezier(.22, 1, .36, 1)' })
    run(root.querySelector('.vs-celebrate-actions'), [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 320, delay: 560, easing: 'cubic-bezier(.22, 1, .36, 1)' })
    await wait(still ? 0 : 680)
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
      closeAfterCheck(state)
      return
    }
    root.classList.add('is-open', 'is-check', 'is-stamped', 'is-reward')
    fitCelebration(root)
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

  // ─── 学びのページ獲得前クイズ ───
  // 「タスクを完了する」を押したら（動画を最後まで見たときも）、その動画の「学びのページ」ごとにクイズ（選択式3問・記述式1問）に答える。
  // 4問すべてに答えて提出すると、正解の数にかかわらず、その級のページを獲得する。複数のページがある動画は1ページずつ。
  // 中級・上級のクイズは、物語のシーン5のあと、動画の一覧と動画の画面の「中級（上級）のクイズに答える」から始める。
  // 答えは学びの書とは別の記録（MeguruLearningPages.QUIZ_KEY）に、ページと級ごとに残す
  let quizSession = null

  // ─── クイズの声（AIアシスタントの声。ai-voice.js の playQuiz が、場面ごとに録音した数本からランダムに選ぶ） ───
  // はじめ（初級・中級・上級／物語の最初の動画／続けて次のページ）、問4（記述式）、結果（選択式の正解が 全部／1〜2 問／0 問）で鳴らす。
  // 声は案内なので、ボタンは待たせない。問1〜3（選択式）には声を入れない（問題を読むじゃまをしない）。
  // 同じクイズの中では、同じ場面の声を 2 回鳴らさない（やめるかを確かめてから戻ったとき など）。声のない場面では、鳴っている声をそのままにする。
  // 問4 の声は、問4 を離れたら止める（前の問題へ戻ったとき・提出したとき）。結果の声は、提出の音（playOrbitDecide）が鳴りおえるころに始める。
  // 声のセリフは、AIアシスタントのテロップ（動画サイトの案内 story-guide と同じ見た目）で画面の下に出す。音を消していても、テロップは出す
  const QUIZ_RESULT_VOICE_DELAY_MS = 800
  let quizVoice = null
  let quizVoiceKind = ''
  let quizVoiceTimer = 0
  let quizVoiceToken = 0

  // はじめの声：その動画で開きそうなクイズの級の声だけを、動画の画面を出したときに先に読みこむ（クイズを開いてから読みこむと、声が間に合わないことがある）。
  // 問4・次のページの声は、クイズを開いたとき（showQuiz）に読みこむ（クイズを開かない人には読ませない。問4 までは問題を 3 つ答えるあいだがある）。
  // 結果の声（本数が多く、ファイルが大きい）は、「クイズをはじめる」を押したときに読みこむ（問4 の声の読みこみと取りあわないように）
  const QUIZ_SOON_VOICES = ['written', 'next']
  const QUIZ_RESULT_VOICES = ['result-all', 'result-some', 'result-none']
  function preloadQuizVoices(task) {
    const kinds = []
    if (!site.isCompleted(task.id)) kinds.push('start-1')
    for (const offer of quizOffers(task)) kinds.push(`start-${offer.stage}`)
    window.MeguruAiVoice?.preloadQuiz?.(kinds)
  }

  // 声とテロップを止める（クイズを閉じた・問4 を離れた・やめるかを確かめる など）
  function stopQuizVoice() {
    window.clearTimeout(quizVoiceTimer)
    quizVoiceToken += 1
    quizVoice?.stop?.()
    quizVoice = null
    quizVoiceKind = ''
    hideQuizTelop()
  }

  function playQuizVoice(session, kind, delay = 0) {
    if (!session || !kind || session.voiced.has(kind)) return
    session.voiced.add(kind)
    const voices = window.MeguruAiVoice
    if (!voices?.hasQuiz?.(kind)) return
    voices.preloadQuiz([kind])
    const start = () => {
      if (quizSession !== session) return
      window.clearTimeout(quizVoiceTimer)
      quizVoiceToken += 1
      quizVoice?.stop?.()
      const token = quizVoiceToken
      let ended = null
      let text = ''
      let shownAt = 0
      // 声が鳴りおえたら、テロップを少し置いてから消す。
      // 声を鳴らせなかった（読みこめない・間に合わない）ときは、文字だけで読めるだけの時間を置く
      const finish = (result) => {
        const wait = result?.played === false
          ? Math.max(QUIZ_TELOP_LINGER_MS, quizTelopReadMs(text) - (performance.now() - shownAt))
          : QUIZ_TELOP_LINGER_MS
        hideQuizTelopLater(wait)
      }
      const picked = voices.playQuiz(kind, {
        onEnd: (result) => {
          if (token !== quizVoiceToken) return
          ended = result || {}
          if (text) finish(ended)
        },
      })
      quizVoice = picked?.voice || null
      quizVoiceKind = kind
      if (!picked?.text) {
        hideQuizTelop()
        return
      }
      text = picked.text
      shownAt = performance.now()
      showQuizTelop(text)
      // 声が鳴らないとき（音を消している など）は、読めるだけの時間を置いてから消す
      if (!picked.voice) hideQuizTelopLater(quizTelopReadMs(text))
      else if (ended) finish(ended)
    }
    window.clearTimeout(quizVoiceTimer)
    if (delay > 0) quizVoiceTimer = window.setTimeout(start, delay)
    else start()
  }

  // ─── クイズのテロップ（AIアシスタント） ───
  // 声が鳴りおえてから QUIZ_TELOP_LINGER_MS 置いて消す。スマホなど、クイズのカードがテロップに重なる画面では、
  // テロップを出しているあいだ、カードをテロップの上へ寄せる（ボタンや選択肢を隠さない）
  const QUIZ_TELOP_LINGER_MS = 1800
  let quizTelopTimer = 0
  let quizTelopDecoder = null
  let quizTelopLeaving = null

  const quizTelopReadMs = (text) => 1200 + Math.max(2200, Array.from(text).length * 140)

  function showQuizTelop(text) {
    const root = quizRoot()
    const telop = root.querySelector('[data-quiz-telop]')
    const textElement = telop.querySelector('.meguru-guide-text')
    window.clearTimeout(quizTelopTimer)
    quizTelopDecoder?.cancel?.()
    quizTelopDecoder = null
    const wasShown = !telop.hidden && !quizTelopLeaving
    if (quizTelopLeaving) {
      quizTelopLeaving.cancel()
      quizTelopLeaving = null
    }
    telop.hidden = false
    textElement.textContent = text
    const decode = window.MeguruStory?.decodeText
    if (typeof decode === 'function') {
      let done = false
      const controller = decode(textElement, text, { onComplete: () => { done = true } })
      if (!done) quizTelopDecoder = controller
    }
    if (!wasShown && !reduced()) {
      telop.animate([
        { opacity: 0, transform: 'translate(-50%, 14px)' },
        { opacity: 1, transform: 'translate(-50%, 0)' },
      ], { duration: 420, easing: 'cubic-bezier(.22, 1, .36, 1)' })
    }
    fitQuizTelop()
  }

  function hideQuizTelop() {
    window.clearTimeout(quizTelopTimer)
    quizTelopDecoder?.cancel?.()
    quizTelopDecoder = null
    const root = document.getElementById('vs-quiz')
    const telop = root?.querySelector('[data-quiz-telop]')
    if (!telop || telop.hidden || quizTelopLeaving) return
    // カードは、テロップが消えはじめるのと同時に元の位置へ戻す
    root.classList.remove('has-telop')
    if (reduced() || root.hidden) {
      telop.hidden = true
      return
    }
    const animation = telop.animate([
      { opacity: 1, transform: 'translate(-50%, 0)' },
      { opacity: 0, transform: 'translate(-50%, 12px)' },
    ], { duration: 260, easing: 'ease-in', fill: 'forwards' })
    quizTelopLeaving = animation
    animation.finished.then(() => {
      if (quizTelopLeaving !== animation) return
      quizTelopLeaving = null
      animation.cancel()
      telop.hidden = true
    }).catch(() => {})
  }

  function hideQuizTelopLater(delay) {
    window.clearTimeout(quizTelopTimer)
    quizTelopTimer = window.setTimeout(hideQuizTelop, delay)
  }

  // テロップの高さの分だけカードを上へ寄せるか（カードがテロップに重なるときだけ。広い画面では動かさない）
  function fitQuizTelop() {
    const root = document.getElementById('vs-quiz')
    if (!root) return
    const telop = root.querySelector('[data-quiz-telop]')
    const card = root.querySelector('.vs-quiz-card')
    if (!telop || !card || telop.hidden || quizTelopLeaving || root.hidden) {
      root.classList.remove('has-telop')
      return
    }
    const space = Math.ceil(telop.offsetHeight + (parseFloat(window.getComputedStyle(telop).bottom) || 0) + 12)
    root.style.setProperty('--vs-quiz-telop-space', `${space}px`)
    // 寄せないときのカードの下端で、テロップに重なるかを決める（スマホではカードが画面の下につくので、いつも重なる）。
    // 位置は root の中の位置で測る（開くときの動きの transform は数えない）。測るあいだだけ、寄せる動きを止める
    const had = root.classList.contains('has-telop')
    root.style.transition = 'none'
    root.classList.remove('has-telop')
    const overlaps = card.offsetTop + card.offsetHeight > root.clientHeight - space
    if (had) {
      root.classList.add('has-telop')
      void root.offsetWidth
    }
    root.style.transition = ''
    root.classList.toggle('has-telop', overlaps)
  }
  window.addEventListener('resize', fitQuizTelop, { passive: true })

  function resultVoiceKind(result) {
    if (!result) return ''
    if (result.correct >= result.total) return 'result-all'
    return result.correct > 0 ? 'result-some' : 'result-none'
  }

  function quizRoot() {
    let root = document.getElementById('vs-quiz')
    if (root) return root
    root = document.createElement('div')
    root.id = 'vs-quiz'
    root.className = 'vs-quiz'
    root.setAttribute('role', 'dialog')
    root.setAttribute('aria-modal', 'true')
    root.setAttribute('aria-labelledby', 'vs-quiz-title')
    root.hidden = true
    root.innerHTML = `
      <div class="vs-quiz-veil" aria-hidden="true"></div>
      <section class="vs-quiz-card">
        <header class="vs-quiz-head">
          <p class="vs-quiz-kicker"><span class="vs-tier-chip tier-1" data-quiz-tier>初級</span><span>クイズ</span><span class="vs-quiz-count" data-quiz-count></span></p>
          <h2 id="vs-quiz-title" tabindex="-1" data-quiz-title></h2>
          <button type="button" class="vs-quiz-close" data-quiz-close aria-label="クイズを閉じる">${icon.close}</button>
        </header>
        <ol class="vs-quiz-dots" aria-hidden="true">${[1, 2, 3, 4].map((number) => `<li>${number}</li>`).join('')}</ol>
        <div class="vs-quiz-body" data-quiz-body></div>
      </section>
      <div class="meguru-guide vs-quiz-telop" data-quiz-telop hidden><span class="meguru-guide-speaker">AIアシスタント</span><span class="meguru-guide-text" aria-live="polite" aria-atomic="true"></span></div>`
    root.querySelector('[data-quiz-close]').addEventListener('click', () => requestQuizClose())
    root.addEventListener('keydown', (event) => {
      if (!quizSession) return
      // Tab はクイズの中だけを回る（クイズの外のリンクへ移って、答えの途中でクイズが閉じないように）
      if (event.key === 'Tab') {
        const items = quizFocusables(root)
        if (!items.length) return
        const first = items[0]
        const last = items[items.length - 1]
        const active = document.activeElement
        const inside = root.contains(active)
        if (event.shiftKey && (!inside || active === first || active === root.querySelector('[data-quiz-title]'))) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && (!inside || active === last)) {
          event.preventDefault()
          first.focus()
        }
        return
      }
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      if (quizSession.step === 'leave') showQuizStep(quizSession.back ?? 0)
      else requestQuizClose()
    })
    // クイズを開いているあいだに、クイズの外（ページの先頭へ移るリンクなど）へフォーカスが移ったら、クイズへ戻す
    document.addEventListener('focusin', (event) => {
      if (!quizSession || root.hidden || !(event.target instanceof Element) || root.contains(event.target)) return
      if (event.target.closest('#vs-celebrate, #vs-toast, dialog[open]')) return
      root.querySelector('[data-quiz-title]')?.focus({ preventScroll: true })
    })
    root.addEventListener('click', onQuizClick)
    root.addEventListener('change', onQuizChange)
    root.addEventListener('input', onQuizInput)
    document.body.appendChild(root)
    return root
  }

  // クイズの中で、Tab で移れる場所（見えていて、押せるもの）。ラジオボタンは、選んだもの（なければ最初のもの）だけ
  function quizFocusables(root) {
    const items = [...root.querySelectorAll('button, [href], input, textarea, select, [tabindex]:not([tabindex="-1"])')]
      .filter((element) => !element.disabled && !element.closest('[hidden]') && element.getClientRects().length > 0)
    return items.filter((element) => {
      if (element.type !== 'radio' || !element.name) return true
      const group = items.filter((item) => item.type === 'radio' && item.name === element.name)
      const checked = group.find((item) => item.checked)
      return element === (checked || group[0])
    })
  }

  // 動画の画面で、その級のクイズを始める。options … afterVideo（動画を見終えた直後）／bookId（このページから始める。学びの書で選んだページ）／
  // completing（「タスクを完了する」から開いた初級のクイズ。提出したときにタスクを完了する。動画を再生したあとに開いた未完了のタスクの初級も同じ）／continued（ページの獲得のあと「次のクイズへ」で続けて開いた）
  function openQuizSession(task, stage, options = {}) {
    const api = window.MeguruLearningPages
    if (!task || !api?.quizAvailable || ![1, 2, 3].includes(stage)) return false
    if (quizSession) return false
    if (celebration) closeCelebration()
    const name = STAGE_NAMES[stage - 1]
    if (stage > 1 && !stagesOpen()) {
      showToast(api.STAGES_LOCKED_MESSAGE)
      return false
    }
    // 初級のクイズは、動画を再生すると答えられる。タスクが未完了なら、提出したときにタスクも完了する（「タスクを完了する」から開いたときと同じ）
    const completesTask = stage === 1 && !site.isCompleted(task.id) && (Boolean(options.completing) || videoStarted(task))
    if (stage === 1 && !site.isCompleted(task.id) && !completesTask) {
      showToast('動画を再生すると、初級のクイズに答えられます。')
      return false
    }
    const archive = readArchive()
    const queue = quizQueue(task, stage, archive)
    if (!queue.length) {
      const states = pageStates(task, archive).pages.filter((page) => page.quiz)
      showToast(states.length && states.every((page) => page.stage >= stage) ? `この動画の${name}の学びのページは、すべて獲得済みです。` : `いま答えられる${name}のクイズはありません。`)
      return false
    }
    let page = queue[0]
    if (options.bookId) {
      page = queue.find((item) => item.id === options.bookId)
      if (!page) {
        const chosen = pageStates(task, archive).pages.find((item) => item.id === options.bookId)
        showToast(chosen && chosen.stage >= stage ? `このページの${name}は、獲得済みです。` : `このページの${name}のクイズには、いま答えられません。`)
        return false
      }
    }
    // 「k/nページ目」：n はこの動画の（クイズのある）ページの数、k はこの級を獲得済みのページの数 + 1
    const quizPages = pageStates(task, archive).pages.filter((item) => item.quiz)
    const done = quizPages.filter((item) => item.stage >= stage).length
    quizSession = {
      task, stage, page, title: page.title || page.id, total: Math.max(quizPages.length, done + 1), number: done + 1,
      afterVideo: Boolean(options.afterVideo), completing: completesTask, story: false, continued: Boolean(options.continued), voiced: new Set(),
      quiz: null, quizStage: null, sourceBook: null, loadError: '',
      step: 'intro', back: null, picks: [], written: '', result: null, returnFocus: document.activeElement,
    }
    try { player?.pause?.() } catch { /* 止められなくてもクイズは開く */ }
    void savePosition(true)
    showQuiz()
    void loadQuizFor(quizSession)
    return true
  }

  // 物語の最初の動画（app.js）を見終えたときのクイズ。ページの獲得（物語の記録）は onSubmit（app.js）が行う。
  // onSubmit() … 物語とページを保存する（失敗したら例外）／onDone() … 結果のあと「学びのページ」を受け取る
  function openStoryQuiz({ bookId, title = '', onSubmit, onDone, onClose } = {}) {
    const api = window.MeguruLearningPages
    const entry = typeof site.catalogEntry === 'function' ? site.catalogEntry(bookId) : null
    if (!api?.validQuiz || !site.hasQuiz?.(entry) || quizSession || celebration) return false
    quizSession = {
      task: null, stage: 1, page: { id: bookId, quiz: entry, entry: null }, title, total: 1, number: 1,
      afterVideo: true, story: true, continued: false, voiced: new Set(), onSubmit, onDone, onClose,
      quiz: null, quizStage: null, sourceBook: null, loadError: '',
      step: 'intro', back: null, picks: [], written: '', result: null, returnFocus: document.activeElement,
    }
    showQuiz()
    void loadQuizFor(quizSession)
    return true
  }

  // クイズの中身（と、初級ではページの中身）を読み込む
  async function loadQuizFor(session) {
    session.loadError = ''
    session.loading = true
    if (session.step === 'intro') renderQuiz()
    try {
      const [quiz, sourceBook] = await Promise.all([
        site.loadQuiz(session.page.quiz),
        session.stage === 1 && session.page.entry ? site.loadCatalogPage(session.page.entry) : Promise.resolve(null),
      ])
      if (quizSession !== session) return
      const quizStage = window.MeguruLearningPages.quizStageOf(quiz, session.stage)
      if (!quizStage) throw new Error('クイズの形式が正しくありません')
      session.quiz = quiz
      session.quizStage = quizStage
      session.sourceBook = sourceBook
    } catch {
      if (quizSession !== session) return
      session.loadError = 'クイズを読み込めませんでした。通信の状態を確かめて、もう一度お試しください。'
    }
    session.loading = false
    if (session.step === 'intro') renderQuiz()
  }

  function showQuiz() {
    const root = quizRoot()
    const session = quizSession
    const tier = session.stage
    root.className = `vs-quiz tier-${tier}${session.story ? ' is-story' : ''}`
    root.style.setProperty('--vs-rgb', (session.story ? '' : getComputedStyle(taskSection).getPropertyValue('--vs-rgb').trim()) || '242, 210, 138')
    const chip = root.querySelector('[data-quiz-tier]')
    chip.className = `vs-tier-chip tier-${tier}`
    chip.textContent = STAGE_NAMES[tier - 1]
    root.querySelector('[data-quiz-count]').textContent = session.total > 1 ? `${session.number}/${session.total}ページ目` : ''
    root.querySelector('[data-quiz-title]').textContent = session.title || '動画の内容をふり返りましょう'
    root.hidden = false
    document.body.classList.add('is-quiz-open')
    document.getElementById('video-main').inert = true
    const header = document.querySelector('.video-site-header')
    if (header) header.inert = true
    window.requestAnimationFrame(() => root.classList.add('is-open'))
    renderQuiz()
    root.querySelector('[data-quiz-title]').focus({ preventScroll: true })
    playQuizVoice(session, session.story ? 'start-story' : session.continued ? 'next' : `start-${tier}`)
    window.MeguruAiVoice?.preloadQuiz?.(QUIZ_SOON_VOICES)
  }

  function closeQuiz() {
    const session = quizSession
    stopQuizVoice()
    quizSession = null
    const root = document.getElementById('vs-quiz')
    document.body.classList.remove('is-quiz-open')
    if (!celebration) {
      document.getElementById('video-main').inert = false
      const header = document.querySelector('.video-site-header')
      if (header) header.inert = false
    }
    if (root && !root.hidden) {
      root.classList.remove('is-open')
      root.classList.add('is-closing')
      window.setTimeout(() => {
        if (quizSession) return
        root.hidden = true
        root.className = 'vs-quiz'
        root.querySelector('[data-quiz-body]').replaceChildren()
      }, reduced() ? 0 : 240)
    }
    if (session && !session.story && currentTask && !celebration) renderTaskDynamic(currentTask)
    const back = session?.returnFocus
    // 物語の最初の動画のクイズは、app.js が onClose で「学習を完了する」を押せるように戻してから、leaveQuiz で戻す
    if (session?.story) return session
    if (!celebration && back && back.isConnected && typeof back.focus === 'function') back.focus({ preventScroll: true })
    else if (!celebration && !session?.story) document.querySelector('#vs-task-dynamic .vs-quiz-button, #vs-complete-toggle')?.focus({ preventScroll: true })
    return session
  }

  // 閉じるボタン・Esc：答えている途中なら、やめてよいかを確かめる。提出したあとは、そのまま閉じる
  function requestQuizClose() {
    const session = quizSession
    if (!session || session.busy) return
    if (session.step === 'result') {
      // 提出したあとは、閉じても「学びのページを受け取る」と同じく、完了の印 → ページの獲得を見せる
      if (!session.story) receiveQuizPage()
      return
    }
    const answered = session.picks.some(Boolean) || window.MeguruLearningPages.quizWritten(session.written)
    if (typeof session.step === 'number' && answered) {
      session.back = session.step
      showQuizStep('leave')
      return
    }
    leaveQuiz()
  }

  function leaveQuiz() {
    const session = closeQuiz()
    if (session?.story) {
      session.onClose?.()
      const back = session.returnFocus
      if (document.activeElement === document.body && back && back !== document.body && back.isConnected && typeof back.focus === 'function') back.focus({ preventScroll: true })
    }
    else if (session?.completing) showToast('タスクはまだ完了していません。初級のクイズは、あとでもう一度はじめから答えられます。')
    else if (session) showToast(`${STAGE_NAMES[session.stage - 1]}のクイズは、あとで動画の一覧や動画の画面から答えられます。`)
  }

  function showQuizStep(step) {
    if (!quizSession) return
    quizSession.step = step
    // はじめの声は、問1〜3 に進んでも最後まで鳴らす（あいさつなので）。問4・結果では、その場面の声に替える。
    // 問4 の声は問4 を離れたら止める。やめるかを確かめるときは止める
    if (step === 'leave' || (step !== 3 && quizVoiceKind === 'written')) stopQuizVoice()
    if (step === 0) window.MeguruAiVoice?.preloadQuiz?.(QUIZ_RESULT_VOICES)
    if (step === 3) playQuizVoice(quizSession, 'written')
    else if (step === 'result') playQuizVoice(quizSession, resultVoiceKind(quizSession.result), QUIZ_RESULT_VOICE_DELAY_MS)
    renderQuiz(true)
    const root = quizRoot()
    root.querySelector('.vs-quiz-card')?.scrollTo?.({ top: 0, behavior: 'instant' })
    const focus = root.querySelector('[data-quiz-focus]') || root.querySelector('[data-quiz-title]')
    focus?.focus({ preventScroll: true })
  }

  const QUIZ_LETTERS = ['A', 'B', 'C']

  function renderQuiz(animate = false) {
    const session = quizSession
    if (!session) return
    const root = quizRoot()
    const body = root.querySelector('[data-quiz-body]')
    body.classList.remove('is-enter')
    const step = session.step
    const position = typeof step === 'number' ? step : step === 'result' ? 4 : step === 'leave' ? session.back : -1
    root.querySelectorAll('.vs-quiz-dots li').forEach((dot, index) => {
      dot.className = step === 'result' || index < position ? 'is-done' : index === position ? 'is-current' : ''
    })
    root.querySelector('.vs-quiz-dots').hidden = step === 'intro'
    // 提出したあとの結果の画面では、閉じるボタンを出さない（「学びのページを受け取る」で進む）
    root.querySelector('[data-quiz-close]').hidden = step === 'result'
    root.dataset.step = String(step)
    if (step === 'intro') body.innerHTML = quizIntroHtml(session)
    else if (step === 'leave') body.innerHTML = `
      <div class="vs-quiz-leave">
        <p class="vs-quiz-lead" data-quiz-focus tabindex="-1">クイズをやめますか？</p>
        <p>ここまでの答えは保存されません。${session.story ? 'もう一度「学習を完了する」を押すと、はじめから答えられます。' : session.completing ? 'タスクも未完了のままです。初級のクイズは、あとでもう一度はじめから答えられます。' : 'あとで動画の一覧や動画の画面から、はじめから答えられます。'}</p>
      </div>
      <div class="vs-quiz-actions"><button type="button" class="secondary" data-quiz-leave>やめる</button><button type="button" class="primary" data-quiz-resume>答えを続ける</button></div>`
    else if (typeof step === 'number' && step < 3) body.innerHTML = quizChoiceHtml(session, step)
    else if (step === 3) body.innerHTML = quizWrittenHtml(session)
    else if (step === 'result') body.innerHTML = quizResultHtml(session)
    // 問題を進めたときだけ、新しい中身をふわっと出す（読み込みの完了で描き直すときは動かさない）
    if (animate && !reduced()) {
      void body.offsetWidth
      body.classList.add('is-enter')
    }
    // 中身の高さが変わるので、テロップを出しているときは、カードを寄せるかを測りなおす
    fitQuizTelop()
  }

  // クイズのはじめの画面：5秒ほどで読めるように、問題の形と「答えればページが手に入る」ことだけを見せる
  // （「お疲れ様でした」などのあいさつは文字にしない。何ページ目かは上の見出しに出ている）
  function quizIntroHtml(session) {
    const ready = Boolean(session.quizStage)
    return `
      <div class="vs-quiz-intro">
        <ul class="vs-quiz-format">
          <li><b>選択式</b>3問</li>
          <li><b>記述式</b>1問</li>
        </ul>
        <p class="vs-quiz-rule">${icon.sparkle}<span>答えるだけで、<span class="learning-page-term">「学びのページ」</span>が手に入ります。</span></p>
        ${session.loadError ? `<p class="video-learning-error" role="alert">${esc(session.loadError)}</p>` : ''}
      </div>
      <div class="vs-quiz-actions">
        <button type="button" class="secondary" data-quiz-later>${session.story ? '動画に戻る' : 'あとで答える'}</button>
        ${session.loadError
          ? '<button type="button" class="primary" data-quiz-retry>もう一度読み込む</button>'
          : `<button type="button" class="primary" data-quiz-start${ready ? '' : ' disabled aria-busy="true"'}>${ready ? 'クイズをはじめる' : 'クイズを読み込んでいます…'}</button>`}
      </div>`
  }

  function quizChoiceHtml(session, index) {
    const choice = session.quizStage.choices[index]
    const picked = session.picks[index] || ''
    return `
      <fieldset class="vs-quiz-question">
        <legend><span class="vs-quiz-label">選択式　問${index + 1}<small>／全4問</small></span><span class="vs-quiz-prompt" data-quiz-focus tabindex="-1">${esc(choice.prompt)}</span></legend>
        <div class="vs-quiz-options">
          ${choice.options.map((option, optionIndex) => {
            const letter = QUIZ_LETTERS[optionIndex]
            return `<label class="vs-quiz-option${picked === letter ? ' is-picked' : ''}"><input type="radio" name="vs-quiz-pick" value="${letter}"${picked === letter ? ' checked' : ''}><b aria-hidden="true">${letter}</b><span><span class="sr-only">${letter}　</span>${esc(option)}</span></label>`
          }).join('')}
        </div>
      </fieldset>
      <div class="vs-quiz-actions">
        ${index > 0 ? `<button type="button" class="secondary" data-quiz-prev>${icon.left}前の問題</button>` : '<span></span>'}
        <button type="button" class="primary" data-quiz-next${picked ? '' : ' disabled'}>次の問題へ${icon.right}</button>
      </div>`
  }

  function quizWrittenHtml(session) {
    const api = window.MeguruLearningPages
    const written = session.quizStage.written
    const length = [...session.written].length
    const ready = api.quizComplete(session.picks, session.written)
    return `
      <div class="vs-quiz-question is-written">
        <span class="vs-quiz-label">記述式　問4<small>／全4問</small></span>
        <label class="vs-quiz-prompt" for="vs-quiz-written" data-quiz-focus tabindex="-1">${esc(written.prompt)}</label>
        <textarea id="vs-quiz-written" class="vs-quiz-textarea" rows="5" maxlength="${api.QUIZ_WRITTEN_MAX}" placeholder="思ったことを、自分の言葉で書いてみましょう。" aria-describedby="vs-quiz-written-count">${esc(session.written)}</textarea>
        <p class="vs-quiz-counter" id="vs-quiz-written-count"><span data-quiz-length>${length}</span> / ${api.QUIZ_WRITTEN_MAX}文字</p>
        <p class="vs-quiz-note">提出すると、答えは変えられません。正解と解説、回答例は提出のあとに表示します。</p>
      </div>
      <div class="vs-quiz-actions">
        <button type="button" class="secondary" data-quiz-prev>${icon.left}前の問題</button>
        <button type="button" class="primary" data-quiz-submit${ready ? '' : ' disabled'}>${icon.check}提出する</button>
      </div>
      <p class="video-learning-error" role="alert" data-quiz-error></p>`
  }

  function quizResultHtml(session) {
    const result = session.result
    const choices = session.quizStage.choices
    const written = session.quizStage.written
    const name = STAGE_NAMES[session.stage - 1]
    return `
      <div class="vs-quiz-score" data-quiz-focus tabindex="-1">
        <p class="vs-quiz-score-main"><span>選択式</span><b>${result.correct}</b><span>／${result.total}問 正解</span></p>
        <p class="vs-quiz-score-note">4問すべてに答えたので、${name}の「学びのページ」を獲得しました。正解と解説を確かめましょう。</p>
      </div>
      <ol class="vs-quiz-review">
        ${choices.map((choice, index) => {
          const pick = session.picks[index]
          const right = result.marks[index]
          const optionText = (letter) => esc(choice.options[QUIZ_LETTERS.indexOf(letter)] || '')
          // 問題・あなたの答え・正解・解説を、ラベルの色と枠でひと目で分ける（正解は緑、まちがいは赤、解説は生成り）
          return `<li class="${right ? 'is-right' : 'is-wrong'}">
            <p class="vs-quiz-review-head"><span class="vs-quiz-qno">問${index + 1}</span><span class="vs-quiz-verdict ${right ? 'is-right' : 'is-wrong'}">${right ? icon.circle : icon.close}${right ? '正解' : '不正解'}</span></p>
            <div class="vs-quiz-q"><span class="vs-quiz-tag">問題</span><p class="vs-quiz-review-prompt">${esc(choice.prompt)}</p></div>
            <div class="vs-quiz-box is-mine ${right ? 'is-right' : 'is-wrong'}"><p class="vs-quiz-box-head"><span class="vs-quiz-tag">あなたの答え</span></p><p class="vs-quiz-choice"><b>${pick}</b><span>${optionText(pick)}</span></p></div>
            ${right ? '' : `<div class="vs-quiz-box is-correct"><p class="vs-quiz-box-head"><span class="vs-quiz-tag">${icon.circle}正解</span></p><p class="vs-quiz-choice"><b>${choice.answer}</b><span>${optionText(choice.answer)}</span></p></div>`}
            ${choice.explanation ? `<div class="vs-quiz-box is-explain"><p class="vs-quiz-box-head"><span class="vs-quiz-tag">解説</span></p><p class="vs-quiz-box-text">${esc(choice.explanation)}</p></div>` : ''}
          </li>`
        }).join('')}
        <li class="is-written">
          <p class="vs-quiz-review-head"><span class="vs-quiz-qno">問4</span><span class="vs-quiz-verdict is-written">記述式</span></p>
          <div class="vs-quiz-q"><span class="vs-quiz-tag">問題</span><p class="vs-quiz-review-prompt">${esc(written.prompt)}</p></div>
          <div class="vs-quiz-box is-mine is-own"><p class="vs-quiz-box-head"><span class="vs-quiz-tag">あなたの答え</span></p><p class="vs-quiz-box-text is-written-text">${esc(window.MeguruLearningPages.quizWritten(session.written))}</p></div>
          ${written.examples.length ? `<div class="vs-quiz-box is-examples"><p class="vs-quiz-box-head"><span class="vs-quiz-tag">回答例</span><small>答えはひとつではありません</small></p><ul>${written.examples.map((example) => `<li>${esc(example)}</li>`).join('')}</ul></div>` : ''}
        </li>
      </ol>
      <div class="vs-quiz-actions is-single">
        <button type="button" class="primary" data-quiz-receive>${icon.sparkle}<span class="learning-page-term">「学びのページ」</span>を受け取る</button>
      </div>`
  }

  function onQuizClick(event) {
    const session = quizSession
    if (!session || session.busy) return
    const target = event.target.closest('button')
    if (!target || target.disabled) return
    if (target.matches('[data-quiz-later]')) leaveQuiz()
    else if (target.matches('[data-quiz-retry]')) void loadQuizFor(session)
    else if (target.matches('[data-quiz-start]') && session.quizStage) showQuizStep(0)
    else if (target.matches('[data-quiz-prev]') && typeof session.step === 'number' && session.step > 0) showQuizStep(session.step - 1)
    else if (target.matches('[data-quiz-next]') && typeof session.step === 'number' && session.picks[session.step]) showQuizStep(session.step + 1)
    else if (target.matches('[data-quiz-resume]')) showQuizStep(session.back ?? 0)
    else if (target.matches('[data-quiz-leave]')) leaveQuiz()
    else if (target.matches('[data-quiz-submit]')) submitQuiz()
    else if (target.matches('[data-quiz-receive]')) receiveQuizPage()
  }

  function onQuizChange(event) {
    const session = quizSession
    const input = event.target
    if (!session || typeof session.step !== 'number' || session.step > 2 || input.name !== 'vs-quiz-pick') return
    if (!QUIZ_LETTERS.includes(input.value)) return
    session.picks[session.step] = input.value
    quizRoot().querySelectorAll('.vs-quiz-option').forEach((label) => label.classList.toggle('is-picked', label.querySelector('input')?.checked === true))
    const next = quizRoot().querySelector('[data-quiz-next]')
    if (next) next.disabled = false
  }

  function onQuizInput(event) {
    const session = quizSession
    if (!session || session.step !== 3 || event.target.id !== 'vs-quiz-written') return
    session.written = event.target.value
    const root = quizRoot()
    const length = root.querySelector('[data-quiz-length]')
    if (length) length.textContent = String([...session.written].length)
    const submit = root.querySelector('[data-quiz-submit]')
    if (submit) submit.disabled = !window.MeguruLearningPages.quizComplete(session.picks, session.written)
  }

  // 提出：答えを記録し、その級のページを獲得する（保存できなければ、すべて元に戻して、もう一度提出できるようにする）
  function submitQuiz() {
    const session = quizSession
    const api = window.MeguruLearningPages
    if (!session || session.busy || !session.quizStage || !api.quizComplete(session.picks, session.written)) return
    session.busy = true
    const button = quizRoot().querySelector('[data-quiz-submit]')
    if (button) button.disabled = true
    const outcome = commitQuiz(session)
    session.busy = false
    if (outcome.error) {
      const target = quizRoot().querySelector('[data-quiz-error]')
      if (target) target.textContent = outcome.error
      if (button) button.disabled = false
      showToast(outcome.error)
      return
    }
    session.result = outcome.score
    session.outcome = outcome
    showQuizStep('result')
    try { window.MeguruStory?.playOrbitDecide?.({ genre: (session.story ? '' : taskSection.dataset.asset) || 'financial' }) } catch { /* 音なしで続ける */ }
  }

  function commitQuiz(session) {
    const api = window.MeguruLearningPages
    const score = api.scoreQuiz(session.quizStage, session.picks)
    const written = api.quizWritten(session.written)
    const now = new Date()
    const iso = now.toISOString()
    const bookId = session.page.id
    const stage = session.stage
    const keys = [ARCHIVE_KEY, api.QUIZ_KEY, site.PROGRESS_KEY, SCENE4_KEY]
    const snapshot = keys.map((key) => [key, localStorage.getItem(key)])
    let firstStoryPage = false
    let content = null
    let step = 'none'
    let completedNow = false
    let extraPages = 0
    try {
      const record = api.recordQuizResult(localStorage.getItem(api.QUIZ_KEY), { bookId, stage, quizRev: session.page.quiz?.quiz || '', picks: session.picks, correct: score.correct, written, submittedAt: iso })
      localStorage.setItem(api.QUIZ_KEY, JSON.stringify(record))
      if (!api.quizResult(localStorage.getItem(api.QUIZ_KEY), bookId, stage)) throw new Error('クイズの答えの保存確認に失敗')
      if (session.story) {
        // 物語の最初の動画：物語の記録とページの獲得は app.js が行う（失敗したら例外）
        session.onSubmit?.()
        return { score }
      }
      const archive = api.migrateArchive(JSON.parse(localStorage.getItem(ARCHIVE_KEY) || '{}'))
      const granted = api.grantQuizStage(archive, { bookId, stage, now, sourceBook: session.sourceBook })
      if (granted.error) throw new Error(granted.error)
      if (granted.changed) localStorage.setItem(ARCHIVE_KEY, JSON.stringify(granted.state))
      const saved = (api.migrateArchive(JSON.parse(localStorage.getItem(ARCHIVE_KEY) || '{}')).books || []).find((item) => item.id === bookId)
      if (!saved || api.acquiredStage(saved) < stage) throw new Error('学びのページの保存確認に失敗')
      step = storyNextStep()
      if (stage === 1) {
        content = pageContentFor(bookId, session.task)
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
            fromVideoSiteTask: String(session.task.id),
            ...(content ? { learningContent: content } : {}),
          }))
          if (readStore(SCENE4_KEY).learningCompleted !== true) throw new Error('物語の保存確認に失敗')
          firstStoryPage = true
        }
      }
      const progress = site.taskProgress(session.task.id)
      completedNow = !progress.completedAt
      if (completedNow) {
        // これまでどおり、タスクの完了と同時に、クイズのないページ（読み込みの要らないもの）も受け取る
        let current = api.migrateArchive(JSON.parse(localStorage.getItem(ARCHIVE_KEY) || '{}'))
        const plain = pageStates(session.task, current).missing.filter((page) => !page.quiz && !page.entry)
        for (const page of plain) {
          if (page.book && !(current.catalogBooks || []).some((item) => item.id === page.id)) {
            current = { ...current, catalogBooks: [{ ...page.book, discoveredAt: iso }, ...(current.catalogBooks || [])] }
          }
          const acquired = api.acquireInitialPage(current, now, page.id, {})
          if (acquired.error || !acquired.book) throw new Error(acquired.error || '学びのページを保存できません')
          current = acquired.state
        }
        if (plain.length) {
          localStorage.setItem(ARCHIVE_KEY, JSON.stringify(current))
          const books = api.migrateArchive(JSON.parse(localStorage.getItem(ARCHIVE_KEY) || '{}')).books || []
          if (plain.some((page) => !books.some((item) => item.id === page.id && api.acquiredStage(item) >= 1))) throw new Error('学びのページの保存確認に失敗')
          extraPages = plain.length
        }
      }
      site.updateTaskProgress(session.task.id, { learningPageAt: iso, ...(progress.completedAt ? {} : { completedAt: iso }) })
    } catch (caught) {
      try {
        for (const [key, raw] of snapshot) {
          if (raw === null) localStorage.removeItem(key)
          else localStorage.setItem(key, raw)
        }
      } catch { /* 元の表示のまま、もう一度提出できるようにする */ }
      const message = caught instanceof Error && caught.message.includes('公開') ? caught.message : '答えと「学びのページ」を保存できませんでした。答えはそのままです。もう一度「提出する」を押してください。'
      return { error: message }
    }
    ownedBooksCache = null
    return { score, step, firstStoryPage, content, completedNow, extraPages }
  }

  // 結果のあと「学びのページを受け取る」：クイズを閉じ、完了の印 → 「学びのページ」の獲得、の順に演出する。
  // 完了の印は、この提出でタスクを完了したときは「タスク完了」、それ以外（2枚目・中級・上級）は「クイズ完了」。
  // この動画に、同じ級で答えていないページが残っていれば、演出のあとに「次のクイズへ（k/n）」を出す
  function receiveQuizPage() {
    const session = quizSession
    if (!session || session.step !== 'result') return
    if (session.story) {
      closeQuiz()
      session.onDone?.()
      return
    }
    const outcome = session.outcome || {}
    const remaining = quizQueue(session.task, session.stage).length
    const state = {
      task: session.task, quiz: true, stage: session.stage, doneLabel: outcome.completedNow ? 'タスク完了' : 'クイズ完了',
      acquired: true, acquiredCount: 1 + (outcome.extraPages || 0), step: outcome.step || storyNextStep(), bookId: session.page.id,
      firstStoryPage: Boolean(outcome.firstStoryPage), content: outcome.content || null, pageTitle: session.title,
      remaining, total: Math.max(session.total, session.number + remaining), nextNumber: session.number + 1,
      animations: [], done: false,
    }
    // 演出を先に決めてからクイズを閉じる（「次のタスクへ」は、演出を閉じたあとに出す）
    celebration = state
    closeQuiz()
    if (currentTask && site.sameId(currentTask.id, session.task.id)) renderTaskDynamic(currentTask)
    // 全画面を解いてから演出を始める。動画はクイズを開く前に止めてあるので、ここでは待たない
    void stopVideoThen(() => player?.pause?.(), () => { if (celebration === state) void playCelebration(state) }, { limit: 160, breath: 0 })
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

  // 動画を再生したら、記録して、初級のクイズを解放する（動画の画面の「学びのページ」欄とクイズのボタンを描き直す）。1つの動画につき一度だけ
  function markPlayed(active) {
    if (active.played) return
    active.played = true
    try { site.updateTaskProgress(active.taskId, { videoPlayedAt: site.taskProgress(active.taskId).videoPlayedAt || new Date().toISOString() }) } catch { /* 保存できなくても、この画面では解放する */ }
    ownedBooksCache = null
    if (player === active && currentTask && String(currentTask.id) === active.taskId && !celebration && !quizSession) renderTaskDynamic(currentTask)
  }

  // 動画を最後まで見たら、自動で「タスクを完了する」を押したときと同じにする（クイズのあるページなら、クイズを開く）。
  // 1回の再生につき一度だけ。すでに完了済みのタスクや、演出の途中では何もしない。
  function autoCompleteAfterWatching(active) {
    markWatched(active)
    if (active.autoCompleted || player !== active || celebration) return
    if (!currentTask || String(currentTask.id) !== active.taskId || site.isCompleted(active.taskId)) return
    active.autoCompleted = true
    completeTask(currentTask)
  }

  // 動画の準備中（読みこみ中・再生を押してから映像が動きだすまで）を、AIアシスタントのテロップ（video-prep-telop.js）に知らせる
  const PLAY_WAIT_LIMIT_MS = 20000
  function setVideoPreparing(preparing, timeout = 0) {
    window.dispatchEvent(new CustomEvent('meguru:video-preparing', { detail: { key: 'task-video', preparing, timeout } }))
  }

  function destroyPlayer() {
    const active = player
    if (!active) return
    player = null
    setVideoPreparing(false)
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
      // 再生したことがあるか（初級のクイズの解放条件）
      played: Boolean(saved.videoPlayedAt || saved.videoWatchedAt),
      // 再生を待っているとき、最初に知らされた再生位置（ここから進んだら、映像が動きだしたとみなす）。待っていなければ undefined
      motionBase: undefined,
      playing: false,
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
    // 読みこみが終わらない（再生の準備の知らせが届かない）ときも、20秒で文字を下げる
    setVideoPreparing(true, PLAY_WAIT_LIMIT_MS)
    const waitForMotion = () => {
      active.motionBase = null
      setVideoPreparing(true, PLAY_WAIT_LIMIT_MS)
    }
    const motionStarted = () => {
      if (active.motionBase === undefined) return
      active.motionBase = undefined
      setVideoPreparing(false)
    }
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
        if (active.motionBase === null) active.motionBase = seconds
        else if (active.motionBase !== undefined && seconds > active.motionBase + 0.05) motionStarted()
        if (Number(duration) > 0) active.duration = Number(duration)
        if (active.playing && seconds > 0) markPlayed(active)
        observe(seconds, percent)
      })
      listen('play', () => {
        // 映像が動きだすまでは「動画を準備しています」と知らせる
        active.playing = true
        if (active.motionBase === undefined) waitForMotion()
        // 動画の音と重ならないよう、再生中は背景BGMをフェードアウトする
        window.MeguruVideoBgm?.videoStarted('task-video', iframe)
        void updateSound()
      })
      listen('playing', () => { motionStarted(); markPlayed(active) })
      // とちゅうで読みこみ待ちになったとき
      listen('bufferstart', () => { if (active.playing) waitForMotion() })
      listen('bufferend', motionStarted)
      listen('volumechange', () => { void updateSound() })
      listen('pause', ({ seconds } = {}) => {
        active.playing = false
        motionStarted()
        window.MeguruVideoBgm?.videoStopped('task-video')
        if (typeof seconds === 'number') {
          active.lastSeconds = seconds
          if (!active.watched) recordPosition(active, seconds, true)
        }
      })
      listen('ended', () => {
        active.playing = false
        motionStarted()
        window.MeguruVideoBgm?.videoStopped('task-video')
        autoCompleteAfterWatching(active)
      })
      listen('error', () => {
        motionStarted()
        window.MeguruVideoBgm?.videoStopped('task-video')
        setWatch(0, 'error')
      })
      active.onHide = () => { if (active.lastSeconds !== null && !active.watched) recordPosition(active, active.lastSeconds, true) }
      window.addEventListener('pagehide', active.onHide)
      await api.ready()
      if (!isActive()) return
      if (loading) loading.hidden = true
      if (active.motionBase === undefined) setVideoPreparing(false)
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
      active.motionBase = undefined
      setVideoPreparing(false)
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
    // 画面の切り替えの動きが始まる前に、前の画面のお知らせを消す
    dismissScreenToast(next)
    if (motion) motion.navigate(next.view, route, { asset: viewAsset(next) })
    else route()
  }
  window.addEventListener('hashchange', navigateRoute)
  // 一覧・動画の画面の「〇級のクイズに答える」：動画の画面を開いて、その級のクイズを始める
  document.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest('[data-quiz-task]') : null
    if (!button || !(menuRoot.contains(button) || taskRoot.contains(button))) return
    event.preventDefault()
    // クイズを開いているあいだ（続けて押したとき）は何もしない
    if (quizSession) return
    const stage = Number(button.dataset.quizStage)
    if (![1, 2, 3].includes(stage)) return
    // 開いている動画の画面のボタンは、その場でクイズを開く（# を変えない。履歴に同じ画面が重ならないように）
    if (taskRoot.contains(button) && currentTask && site.sameId(currentTask.id, button.dataset.quizTask) && !taskSection.hidden) {
      openQuizSession(currentTask, stage)
      return
    }
    if (menuRoot.contains(button)) saveRestore()
    const target = `#task=${encodeURIComponent(button.dataset.quizTask)}&quiz=${stage}`
    if (window.location.hash === target) route()
    else window.location.hash = target
  })
  menuRoot.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target.closest('.vs-task-row[data-locked], [data-category-locked], [data-story-open]') : null
    if (!target) return
    event.preventDefault()
    if (target.matches('[data-category-locked]')) {
      motion?.shake(target.closest('.vs-category') || target)
      showToast(CATEGORY_LOCKED_MESSAGE, { screen: screenKey(parseHash()) })
      return
    }
    if (target.matches('[data-locked]')) {
      motion?.shake(target)
      showToast(LOCKED_MESSAGE, { screen: screenKey(parseHash()) })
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
  // ほかのページへ移るとき（すみかへ戻る など）：画面にひもづくお知らせを消しておく（戻ったときに残って見えないように）
  window.addEventListener('pagehide', () => { if (toastScreen) hideToast() })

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
    // 動画のページのうち、いま中級か上級のクイズに答えられるもの（初級か中級まで獲得済み）のいちばん低い段階
    // （クイズのないページ（動画の概要から自動で作ったページなど）は案内しない）
    const stageOf = (task) => {
      if (!task || !isPlayable(task)) return 0
      const offer = quizOffers(task, archive).find((item) => item.stage > 1)
      return offer ? offer.stage - 1 : 0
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
    const archive = readArchive()
    const byHand = new Set((archive.catalogBooks || []).map((book) => book.id)) // 管理画面で直したページは、置き換えない（refreshCatalogPages）
    const stale = (archive.books || []).filter((book) => {
      if (book.catalog !== 'drive' || byHand.has(book.id)) return false
      const entry = site.catalogEntry(book.id)
      return entry && !entry.builtIn && entry.rev !== book.catalogRev
    })
    if (!stale.length) return
    const results = await Promise.allSettled(stale.slice(0, 40).map((book) => site.loadCatalogPage(site.catalogEntry(book.id))))
    const fresh = results.filter((result) => result.status === 'fulfilled').map((result) => result.value)
    if (!fresh.length || celebration || completing.size || quizSession?.busy) return
    try {
      // 読み込んでいるあいだの変更を消さないよう、書く直前に読み直す
      const { state, changed } = api.refreshCatalogPages(JSON.parse(localStorage.getItem(ARCHIVE_KEY) || '{}'), fresh)
      if (!changed) return
      localStorage.setItem(ARCHIVE_KEY, JSON.stringify(state))
      ownedBooksCache = null
    } catch { /* 古い中身のまま表示を続ける */ }
  }

  // 物語の動画の画面を開いたとき（app.js が知らせる）と、はじめから開いているとき：パンくずリストを描く
  window.addEventListener('meguru:lesson-opened', renderLessonCrumb)
  if (!document.getElementById('lesson')?.hidden) renderLessonCrumb()
  // 動画の画面からパンくずリストで移るときも、「一覧へ戻る」と同じく再生位置を残す
  taskSection.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('.video-breadcrumb a')) void savePosition(true)
  })
  // 学びのページの級の行：押すと、くわしい条件の吹き出しを開く・閉じる（パソコンでは、カーソルを合わせても出る）
  function closeTierTips(except) {
    for (const button of document.querySelectorAll('[data-tier-tip][aria-expanded="true"]')) {
      if (button === except) continue
      button.setAttribute('aria-expanded', 'false')
      button.closest('li')?.classList.remove('is-open')
    }
  }
  document.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest('[data-tier-tip]') : null
    if (!button) { if (!(event.target instanceof Element && event.target.closest('.vs-tier-tip'))) closeTierTips(); return }
    const opening = button.getAttribute('aria-expanded') !== 'true'
    closeTierTips(button)
    button.setAttribute('aria-expanded', String(opening))
    button.closest('li')?.classList.toggle('is-open', opening)
  })
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return
    const openButton = document.querySelector('[data-tier-tip][aria-expanded="true"]')
    if (!openButton) return
    closeTierTips()
    openButton.focus({ preventScroll: true })
  })

  window.MeguruVideoSiteUI = Object.freeze({ openAsset, route, storyGuide, tierGuide, celebrate: celebrateStory, stopVideoThen, openStoryQuiz, quizOpen: () => Boolean(quizSession) })
  syncStoryProgress()
  navigateRoute()
  void refreshOwnedPages()
})()
