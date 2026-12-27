(() => {
  'use strict'

  const SETTINGS_KEY = 'meguru-video-learning-v1'
  const DEFAULT_VIDEO_URL = 'https://vimeo.com/1201818908/39b40b2d27?share=copy&fl=sv&fe=ci'
  const SCENE3_STORAGE_KEY = 'meguru-scene3-progress-v1'
  const SCENE4_STORAGE_KEY = 'meguru-scene4-progress-v1'
  const ARCHIVE_STORAGE_KEY = 'meguru-echo-archive-v1'
  const CONTENT_ID = 'ECHO-V1201818908-01'
  const NEXT_CONTENT_ID = 'ECHO-V1201818908-01-V02'
  const NEXT_STORY_VIDEO_URL = 'https://vimeo.com/1247914285/12bb5e3da8?share=copy&fl=sv&fe=ci'
  const empty = document.getElementById('video-empty')
  const loading = document.getElementById('video-loading')
  const frame = document.getElementById('vimeo-frame')
  const original = document.getElementById('vimeo-original')
  const complete = document.getElementById('complete-learning')
  const error = document.getElementById('video-learning-error')
  const soundHint = document.getElementById('video-sound-hint')
  const playbackControls = document.getElementById('playback-controls')
  const playToggle = document.getElementById('play-toggle')
  const videoProgress = document.getElementById('video-progress')
  const playbackStatus = document.getElementById('playback-status')
  const videoCover = document.getElementById('video-cover')
  const PLAYBACK_KEY = 'meguru-video-playback-v1'
  const chestCeremony = document.getElementById('chest-ceremony')
  const acquisitionNext = document.getElementById('acquisition-next')
  const chestCaption = document.getElementById('chest-caption')
  const chestSkip = document.getElementById('chest-skip')
  const chestComplete = document.getElementById('chest-complete')
  let ceremonyActive = false
  let ceremonyCompleted = false
  let ceremonyTimers = []
  // 動画会員サイトのタスクから演出を使うときの「次へ」の行き先。未設定なら物語のシーンへ進む
  let ceremonyNext = null
  let reducedFadeCancel = null
  let vimeoPlayer = null
  let sdkLoading = null
  let activeEmbed = ''
  let playing = false
  let resumeSeconds = null
  let lastPlaybackSave = 0
  // 動画の準備中（読みこみ中・再生を押してから映像が動きだすまで）を、AIアシスタントのテロップ（video-prep-telop.js）に知らせる。
  // motionBase：再生を待っているとき、最初に知らされた再生位置（ここから進んだら、映像が動きだしたとみなす）。待っていなければ undefined
  let motionBase
  const PLAY_WAIT_LIMIT_MS = 20000
  function setPreparing(preparing, timeout = 0) {
    window.dispatchEvent(new CustomEvent('meguru:video-preparing', { detail: { key: 'lesson', preparing, timeout } }))
  }
  function waitForMotion() {
    motionBase = null
    setPreparing(true, PLAY_WAIT_LIMIT_MS)
  }
  function motionStarted() {
    if (motionBase === undefined) return
    motionBase = undefined
    setPreparing(false)
  }

  function readJson(key) {
    try { return JSON.parse(localStorage.getItem(key) || '{}') } catch { return {} }
  }

  const scene3Progress = readJson(SCENE3_STORAGE_KEY)
  const scene4Progress = readJson(SCENE4_STORAGE_KEY)
  const requestedMode = new URLSearchParams(window.location.search).get('mode')
  const automaticMode = scene4Progress.completed === true && scene4Progress.bound === true
    ? 'loop'
    : scene3Progress.completed === true && scene3Progress.bound === true && scene4Progress.learningCompleted !== true
      ? 'next'
      : 'first'
  const mode = requestedMode === 'next' && scene3Progress.completed === true && scene3Progress.bound === true
    ? 'next'
    : requestedMode === 'loop' && scene4Progress.completed === true && scene4Progress.bound === true
      ? 'loop'
      : requestedMode === 'first' ? 'first' : automaticMode

  const allUnlocked = scene4Progress.completed === true && scene4Progress.bound === true
  // シーン3を終えたら、動画会員サイトのすべての動画（タスク）を見られるようにする。
  // 物語の続きの動画（シーン4へ進む動画）は、これまでどおり物語の画面から見る
  const videosUnlocked = allUnlocked || (scene3Progress.completed === true && scene3Progress.bound === true)

  function learningContentFor(book, videoUrl) {
    const volume = book.volumes?.find((item) => item.stage === 1)
    return {
      ...book,
      summary: volume?.keyPoint ?? book.summary,
      body: volume?.body ?? (book.paragraphs || []).join('\n\n'),
      videoUrl,
      videoTitle: book.videoTitle || book.title,
    }
  }

  function buildEntries() {
    const api = window.MeguruLearningPages
    const archive = api.migrateArchive(readJson(ARCHIVE_STORAGE_KEY))
    const defaultBook = [...(archive.catalogBooks || []), ...(archive.books || [])].find((book) => book.id === CONTENT_ID) || api.cloneDefaultBook()
    let firstUrl = defaultBook.videoUrl || DEFAULT_VIDEO_URL
    try {
      const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null')
      if (saved && typeof saved.vimeoUrl === 'string' && saved.vimeoUrl.trim()) firstUrl = saved.vimeoUrl.trim()
    } catch { /* 教材に設定されたURLを使用 */ }
    const result = [{
      key: 'scene2', flow: allUnlocked ? 'loop' : 'first', bookId: CONTENT_ID, contentId: CONTENT_ID,
      title: defaultBook.videoTitle || defaultBook.title,
      summary: defaultBook.volumes?.find((volume) => volume.stage === 1)?.keyPoint || defaultBook.summary,
      url: firstUrl,
      content: learningContentFor(defaultBook, firstUrl),
      completed: scene3Progress.learningCompleted === true,
      ownedStage: Number((archive.books || []).find((book) => book.id === CONTENT_ID)?.acquiredStage) || (scene3Progress.learningCompleted === true ? 1 : 0),
    }]
    const usedUrls = new Set([firstUrl])
    if (NEXT_STORY_VIDEO_URL && !usedUrls.has(NEXT_STORY_VIDEO_URL)) {
      result.push({
        key: 'scene4', flow: allUnlocked ? 'loop' : 'next', bookId: CONTENT_ID, contentId: NEXT_CONTENT_ID,
        title: defaultBook.videoTitle || defaultBook.title,
        summary: defaultBook.volumes?.find((volume) => volume.stage === 1)?.keyPoint || defaultBook.summary,
        url: NEXT_STORY_VIDEO_URL,
        content: learningContentFor(defaultBook, NEXT_STORY_VIDEO_URL),
        completed: scene4Progress.learningCompleted === true,
        ownedStage: Number((archive.books || []).find((book) => book.id === CONTENT_ID)?.acquiredStage) || (scene4Progress.learningCompleted === true ? 1 : 0),
      })
      usedUrls.add(NEXT_STORY_VIDEO_URL)
    }
    for (const book of archive.catalogBooks || []) {
      const url = typeof book.videoUrl === 'string' ? book.videoUrl.trim() : ''
      // 管理表で「未反映」のページは出さない（1つの動画に1枚）
      if (book.publicationStatus !== 'published' || !url || usedUrls.has(url) || api.isReflectedPage?.(book.id) === false) continue
      const owned = (archive.books || []).find((item) => item.id === book.id)
      result.push({
        key: `loop-${book.id}`, flow: 'loop', bookId: book.id, contentId: book.id,
        title: book.videoTitle || book.title,
        summary: book.volumes?.find((volume) => volume.stage === 1)?.keyPoint || book.summary,
        url,
        content: learningContentFor(book, url),
        completed: Boolean(owned && Number(owned.acquiredStage) > 0),
        ownedStage: Number(owned?.acquiredStage) || 0,
      })
      usedUrls.add(url)
    }
    return window.MeguruVideoLayout?.apply(result, allUnlocked) || result
  }

  const entries = buildEntries()
  const customEntries = entries.filter((entry) => entry.flow === 'loop')
  const desiredKey = mode === 'first'
    ? 'scene2'
    : mode === 'next'
      ? (entries.some((entry) => entry.key === 'scene4') ? 'scene4' : 'scene2')
      : (customEntries.find((entry) => !entry.completed) || customEntries[0] || entries.find((entry) => entry.key === 'scene4') || entries[0]).key
  let currentEntry = entries.find((entry) => entry.key === desiredKey) || entries[0]
  let currentIndex = entries.findIndex((entry) => entry.key === currentEntry.key)

  function storyStorageKey() { return currentEntry.flow === 'next' ? SCENE4_STORAGE_KEY : SCENE3_STORAGE_KEY }

  function openEntry(key) {
    const index = entries.findIndex((entry) => entry.key === key)
    if (index < 0) return false
    if (!allUnlocked && index !== currentIndex) {
      const message = index > currentIndex ? 'この動画はまだ見れないようだ' : `今回は「${currentEntry.title}」を学習してください`
      window.dispatchEvent(new CustomEvent('meguru:video-catalog-message', { detail: message }))
      return false
    }
    if (allUnlocked && index !== currentIndex) {
      currentEntry = entries[index]
      currentIndex = index
      window.MeguruVideoCatalog.currentKey = currentEntry.key
      renderOverview()
      window.dispatchEvent(new Event('meguru:video-catalog-updated'))
    }
    if (currentEntry.flow === 'loop') {
      window.location.assign(`${(window.__SITE_ROOT__||'/')}learning-loop/index.html?from=garden&book=${encodeURIComponent(currentEntry.bookId)}&content=${encodeURIComponent(currentEntry.contentId)}`)
      return true
    }
    openPlayer()
    return true
  }

  window.MeguruVideoCatalog = {
    entries,
    currentKey: currentEntry.key,
    allUnlocked,
    videosUnlocked,
    openEntry,
    openCurrent: () => openEntry(currentEntry.key),
    backToCatalog: () => backToCatalog(),
    // 動画会員サイトのタスクで「学びのページ」を獲得したときも、同じ獲得演出を使う
    playAcquisitionCeremony: ({ nextLabel, onNext, origin } = {}) => {
      resetCeremony()
      ceremonyNext = typeof onNext === 'function' ? onNext : null
      chestComplete.textContent = nextLabel || '学びの庭へ戻る'
      void startCeremony(origin || null).catch(() => showChestReward())
    },
    markCurrentComplete: () => {
      currentEntry.completed = true
      currentEntry.ownedStage = Number(readJson(ARCHIVE_STORAGE_KEY).books?.find((book) => book.id === currentEntry.bookId)?.acquiredStage) || currentEntry.ownedStage || 1
      window.dispatchEvent(new Event('meguru:video-catalog-updated'))
    },
  }

  function configuredUrl() {
    return currentEntry.url
  }

  function embedUrl(value) {
    try {
      const url = new URL(value)
      if (url.protocol !== 'https:') return null
      const host = url.hostname.toLowerCase()
      const parts = url.pathname.split('/').filter(Boolean)
      let id = ''
      let hash = ''
      if (host === 'player.vimeo.com') {
        if (parts[0] !== 'video' || !/^\d+$/.test(parts[1] || '')) return null
        id = parts[1]
        hash = url.searchParams.get('h')?.trim() || ''
      } else if (host === 'vimeo.com' || host === 'www.vimeo.com') {
        const idIndex = parts[0] === 'video' ? 1 : 0
        id = parts[idIndex] || ''
        if (!/^\d+$/.test(id)) return null
        hash = parts[idIndex + 1]?.trim() || url.searchParams.get('h')?.trim() || ''
      } else {
        return null
      }
      if (hash && !/^[a-z0-9]+$/i.test(hash)) return null
      const params = new URLSearchParams({
        playsinline: '1',
        // Vimeo の再生・音量ボタンを表示する。Safari などでは動画の中を直接タップしないと
        // 音声つきで再生できず（自動で消音される）、ボタンがないと音を戻せないため。
        controls: '1',
        title: '0',
        byline: '0',
        portrait: '0',
        keyboard: '0',
        fullscreen: '0',
        pip: '0',
      })
      if (hash) params.set('h', hash)
      return `https://player.vimeo.com/video/${id}?${params.toString()}`
    } catch {
      return null
    }
  }

  // 物語の最初の動画（まだ学習していないとき）は、動画を再生するまで「学習を完了する」を押せない（灰色にする）。
  // 再生したら押せる。前に再生したことがある（読み込み直したときなど）なら、はじめから押せる
  let playedUrl = ''
  function waitingForFirstPlay() {
    if (currentEntry.flow !== 'first' || currentEntry.completed) return false
    const url = configuredUrl()
    if (!url || playedUrl === url) return false
    const saved = readPlayback()
    return !(saved.url === url && (saved.currentTime > 0 || saved.status === 'ended'))
  }

  function lessonNoteText() {
    if (waitingForFirstPlay()) return '動画を再生すると、「学習を完了する」を押せるようになります。'
    return currentEntry.flow === 'first' && !currentEntry.completed ? '動画を最後まで見なくても、学習を完了できます。「学習を完了する」を押すと、動画の内容をふり返るクイズ（4問）に進みます。答えて提出すると、学習が完了します。' : '動画を最後まで見なくても、学習を完了できます。'
  }

  // 「学習を完了する」の、再生を待っているあいだの見た目（灰色）と説明を、いまの状態にそろえる
  function updatePlayGate() {
    const waiting = waitingForFirstPlay()
    complete.classList.toggle('is-waiting-play', waiting)
    if (waiting) complete.disabled = true
    const note = document.getElementById('video-learning-note')
    if (note) note.textContent = lessonNoteText()
  }

  // 再生した（または、動画の画面を読み込めず再生を待てない）ので、「学習を完了する」を押せるようにする
  function releasePlayGate() {
    if (!waitingForFirstPlay()) return
    playedUrl = configuredUrl()
    if (!storyQuizActive) complete.disabled = false
    updatePlayGate()
  }
  // 動画の画面がこの時間までに用意できないときも、灰色のまま進めなくならないようにする
  const PLAY_GATE_FALLBACK_MS = 20000

  // Vimeo の destroy() は、動画の枠（iframe）をページから取りのぞく。もとの場所に戻しておく
  // （戻さないと、同じ動画の画面をもう一度開いたとき、動画が出ず、再生もできない）
  const frameParent = frame.parentNode
  function keepFrameInPage() {
    if (!frame.isConnected && frameParent) frameParent.appendChild(frame)
  }

  function readPlayback() {
    try {
      const saved = JSON.parse(localStorage.getItem(PLAYBACK_KEY) || '{}')
      return {
        url: typeof saved.url === 'string' ? saved.url : '',
        currentTime: Number.isFinite(saved.currentTime) ? Math.max(0, saved.currentTime) : 0,
        duration: Number.isFinite(saved.duration) ? Math.max(0, saved.duration) : 0,
        status: saved.status === 'ended' ? 'ended' : 'in-progress',
      }
    } catch {
      return { url: '', currentTime: 0, duration: 0, status: 'in-progress' }
    }
  }

  function resumeFor(url) {
    const saved = readPlayback()
    if (saved.url !== url || saved.status === 'ended' || saved.currentTime <= 0) return null
    if (saved.duration > 0 && saved.currentTime >= saved.duration - 0.1) return null
    return saved
  }

  function savePlayback(patch) {
    try {
      const next = { ...readPlayback(), ...patch, url: configuredUrl(), updatedAt: new Date().toISOString() }
      localStorage.setItem(PLAYBACK_KEY, JSON.stringify(next))
      return true
    } catch {
      return false
    }
  }

  function formatTime(value) {
    const seconds = Math.max(0, Math.floor(Number(value) || 0))
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
  }

  function updatePlaybackProgress(seconds, duration = 0) {
    const currentTime = Math.max(0, Number(seconds) || 0)
    const total = Math.max(0, Number(duration) || 0)
    videoProgress.max = total || 1
    videoProgress.value = total ? Math.min(total, currentTime) : 0
    playbackStatus.textContent = total ? `${formatTime(currentTime)} / ${formatTime(total)}` : '動画の準備をしています…'
  }

  function resetVimeoPlayer() {
    activeEmbed = ''
    playing = false
    motionBase = undefined
    setPreparing(false)
    resumeSeconds = null
    playbackControls.hidden = true
    playToggle.disabled = true
    videoCover.hidden = true
    if (vimeoPlayer && typeof vimeoPlayer.destroy === 'function') {
      try { Promise.resolve(vimeoPlayer.destroy()).then(keepFrameInPage, keepFrameInPage) } catch { /* 既存の埋め込みはページ側で更新する。 */ }
    }
    vimeoPlayer = null
    // 前の動画の読み込み先を消し、枠をページに戻す（次に開いたとき、動画の画面を作り直せるように）
    frame.removeAttribute('src')
    delete frame.dataset.vimeoEmbed
    keepFrameInPage()
    window.MeguruVideoBgm?.videoStopped('lesson')
  }

  function loadVimeoSdk() {
    if (window.Vimeo?.Player) return Promise.resolve()
    if (sdkLoading) return sdkLoading
    sdkLoading = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://player.vimeo.com/api/player.js'
      script.async = true
      script.onload = () => resolve()
      script.onerror = () => reject(new Error('Vimeo SDK'))
      document.head.appendChild(script)
    })
    return sdkLoading
  }

  // ブラウザの自動再生の制限で、Vimeo が消音のまま再生を始めることがある（Safari など）。
  // そのときは、動画の中の音量ボタンで音を戻せることを案内する。
  async function updateSoundHint(player) {
    if (!soundHint) return
    try {
      const [muted, volume] = await Promise.all([player.getMuted(), player.getVolume()])
      soundHint.hidden = !(muted || volume === 0)
    } catch {
      soundHint.hidden = true
    }
  }

  async function setupVimeoPlayer(embed) {
    if (activeEmbed === embed && vimeoPlayer) return
    if (vimeoPlayer && typeof vimeoPlayer.destroy === 'function') {
      try { await vimeoPlayer.destroy() } catch { /* 次の動画を初期化する。 */ }
      vimeoPlayer = null
      keepFrameInPage()
    }
    window.MeguruVideoBgm?.videoStopped('lesson')
    activeEmbed = embed
    playing = false
    lastPlaybackSave = 0
    motionBase = undefined
    // 読みこみが終わらない（再生の準備の知らせが届かない）ときも、20秒で文字を下げる
    setPreparing(true, PLAY_WAIT_LIMIT_MS)
    playToggle.disabled = true
    playbackControls.hidden = false
    videoCover.hidden = false
    updatePlaybackProgress(0)
    try {
      // 同梱の MP4 がある動画は <video> で再生する（外部サイトの埋め込みが使えない配信先向け）
      const LocalPlayer = window.MeguruLocalVideo?.localUrl(embed) ? window.MeguruLocalVideo.Player : null
      if (!LocalPlayer) await loadVimeoSdk()
      if (activeEmbed !== embed) return
      const player = LocalPlayer ? new LocalPlayer(frame, embed) : new window.Vimeo.Player(frame)
      vimeoPlayer = player
      if (soundHint) soundHint.hidden = true
      player.on('volumechange', () => { void updateSoundHint(player) })
      player.on('play', async () => {
        playing = true
        // 映像が動きだすまでは「動画を準備しています」と知らせる（動画の中の再生ボタンで再生したときも）
        if (motionBase === undefined) waitForMotion()
        // はじめて再生したら「学習を完了する」を押せるようにする
        releasePlayGate()
        playedUrl = configuredUrl()
        // 動画の音と重ならないよう、再生中は背景BGMをフェードアウトする
        window.MeguruVideoBgm?.videoStarted('lesson', frame)
        videoCover.hidden = true
        // 再生まで導くAIアシスタントの案内（story-guide.js）を閉じる
        window.dispatchEvent(new Event('meguru:lesson-video-play'))
        void updateSoundHint(player)
        playToggle.textContent = '一時停止'
        const target = resumeSeconds
        resumeSeconds = null
        if (target !== null) {
          try { await player.setCurrentTime(target) } catch { /* 再生は保存位置へ可能な範囲で移動する。 */ }
        }
        savePlayback({ status: 'in-progress' })
      })
      player.on('pause', () => {
        playing = false
        motionStarted()
        window.MeguruVideoBgm?.videoStopped('lesson')
        playToggle.textContent = '再生を再開'
        player.getCurrentTime().then((seconds) => {
          updatePlaybackProgress(seconds, readPlayback().duration)
          savePlayback({ status: 'in-progress', currentTime: seconds })
        }).catch(() => {})
      })
      player.on('timeupdate', ({ seconds, duration }) => {
        if (motionBase === null) motionBase = seconds
        else if (motionBase !== undefined && seconds > motionBase + 0.05) motionStarted()
        updatePlaybackProgress(seconds, duration)
        const now = Date.now()
        if (now - lastPlaybackSave >= 500) {
          lastPlaybackSave = now
          savePlayback({ status: 'in-progress', currentTime: seconds, duration })
        }
      })
      player.on('playing', motionStarted)
      // とちゅうで読みこみ待ちになったとき
      player.on('bufferstart', () => { if (playing) waitForMotion() })
      player.on('bufferend', motionStarted)
      player.on('error', motionStarted)
      player.on('ended', () => {
        playing = false
        motionStarted()
        window.MeguruVideoBgm?.videoStopped('lesson')
        resumeSeconds = null
        videoCover.hidden = false
        playToggle.textContent = 'もう一度再生する'
        const duration = readPlayback().duration
        updatePlaybackProgress(duration, duration)
        savePlayback({ status: 'ended', currentTime: duration })
        // 最後まで視聴した場合も、完了ボタンと同じ保存・獲得演出へ進める。
        finishLearning()
      })
      const gateFallback = window.setTimeout(() => { if (activeEmbed === embed) releasePlayGate() }, PLAY_GATE_FALLBACK_MS)
      try {
        await player.ready()
      } finally {
        window.clearTimeout(gateFallback)
      }
      if (activeEmbed !== embed) return
      loading.hidden = true
      if (motionBase === undefined) setPreparing(false)
      const resume = resumeFor(configuredUrl())
      resumeSeconds = resume?.currentTime ?? null
      playToggle.textContent = resume ? '続きから再生する' : '再生する'
      updatePlaybackProgress(resume?.currentTime ?? 0, resume?.duration ?? 0)
      playToggle.disabled = false
    } catch {
      if (activeEmbed !== embed) return
      playing = false
      motionBase = undefined
      setPreparing(false)
      playToggle.disabled = true
      playbackStatus.textContent = 'Vimeoの画面にある再生ボタンも使えます。'
      // 動画の画面を読み込めず、再生したことを知らせてもらえないときは、「学習を完了する」を待たせない（押せないまま進めなくなるのを防ぐ）
      releasePlayGate()
    }
  }

  function render() {
    const url = configuredUrl()
    const embed = url ? embedUrl(url) : null
    const ready = Boolean(embed)
    const content = learningContent()
    document.getElementById('video-content-title').textContent = content?.title || ''
    document.querySelectorAll('[data-learning-title]').forEach((element) => { element.textContent = content?.title || '' })
    document.querySelectorAll('[data-learning-summary]').forEach((element) => { element.textContent = content?.summary || '' })
    empty.hidden = ready
    frame.hidden = !ready
    // 元動画（外部サイト）へのリンクは出さない。ページの移動はすみかの「＋」からに統一する。
    original.hidden = true
    complete.disabled = !ready
    updatePlayGate()
    error.textContent = ''
    if (!ready) {
      loading.hidden = true
      frame.removeAttribute('src')
      delete frame.dataset.vimeoEmbed
      original.removeAttribute('href')
      videoCover.hidden = true
      resetVimeoPlayer()
      return
    }
    original.href = url
    playbackControls.hidden = false
    keepFrameInPage()
    if ((frame.dataset.vimeoEmbed || frame.getAttribute('src')) !== embed) {
      loading.hidden = false
      if (window.MeguruLocalVideo?.localUrl(embed)) {
        frame.removeAttribute('src')
        frame.dataset.vimeoEmbed = embed
      } else {
        delete frame.dataset.vimeoEmbed
        frame.src = embed
      }
      void setupVimeoPlayer(embed)
    }
  }

  function startReducedPageFade() {
    const elements = ['.opening-book', '.opening-book-aura', '.reveal-light']
      .map((selector) => chestCeremony.querySelector(selector))
      .filter(Boolean)
    if (!elements.length) return null
    const started = performance.now()
    let frame = 0
    let cancelled = false
    // CSSアニメーションが端末側の静止設定で無効化される環境でも、透明度だけは実際に変化させる。
    for (const element of elements) {
      element.style.animation = 'none'
      element.style.opacity = '0'
    }
    const step = (now) => {
      if (cancelled) return
      const progress = Math.min(1, Math.max(0, (now - started) / 650))
      const eased = 1 - Math.pow(1 - progress, 2)
      for (const element of elements) element.style.opacity = String(eased)
      if (progress < 1) frame = window.requestAnimationFrame(step)
    }
    frame = window.requestAnimationFrame(step)
    return () => {
      cancelled = true
      window.cancelAnimationFrame(frame)
      for (const element of elements) {
        element.style.removeProperty('animation')
        element.style.removeProperty('opacity')
      }
    }
  }

  function stopReducedPageFade() {
    reducedFadeCancel?.()
    reducedFadeCancel = null
  }

  function showChestReward() {
    if (ceremonyCompleted) return
    ceremonyCompleted = true
    stopReducedPageFade()
    ceremonyTimers.forEach((timer) => window.clearTimeout(timer))
    chestSkip.hidden = true
    chestCaption.textContent = ''
    acquisitionNext.hidden = false
    chestCeremony.classList.remove('is-preparing', 'is-reduced-ceremony')
    chestCeremony.classList.add('is-reward-ready')
    // アニメーションと同じ画面にボタンを追加し、別の獲得画面へは移動しない。
    chestComplete.focus({ preventScroll: true })
  }

  function resetCeremony() {
    ceremonyActive = false
    ceremonyCompleted = false
    ceremonyTimers.forEach((timer) => window.clearTimeout(timer))
    ceremonyTimers = []
    stopReducedPageFade()
    chestCeremony.classList.remove('is-preparing', 'is-page-emerging', 'is-reward-ready', 'is-reduced-ceremony')
    acquisitionNext.hidden = true
    chestSkip.hidden = false
  }

  function closeCeremony() {
    resetCeremony()
    chestCeremony.hidden = true
    chestCeremony.setAttribute('aria-hidden', 'true')
    document.getElementById('video-main').inert = false
    document.querySelector('.video-site-header').inert = false
  }

  async function startCeremony(originElement = document.querySelector('.video-learning-frame')) {
    if (ceremonyActive || ceremonyCompleted) return
    ceremonyActive = true
    const reduced = window.MeguruMotion.reduced()
    chestCeremony.classList.add('is-preparing')
    chestCeremony.hidden = false
    chestCeremony.setAttribute('aria-hidden', 'false')
    document.getElementById('video-main').inert = true
    document.querySelector('.video-site-header').inert = true
    // 画像復号やアニメーションが止まっても、獲得結果へ必ず到達できるようにする。
    ceremonyTimers.push(window.setTimeout(showChestReward, 6500))
    try {
      window.MeguruStory?.activateAudio()
      window.MeguruStory?.playGlowReveal()
    } catch {
      // 音声が使えない環境でも、ページ獲得と次への進行を止めない。
    }
    chestCaption.innerHTML = '動画の光から、<span class="learning-page-term">「学びのページ」</span>が浮かび上がります'
    const image = chestCeremony.querySelector('.opening-book img')
    const decoded = image && !(image.complete && image.naturalWidth > 0)
      ? (typeof image.decode === 'function' ? image.decode().catch(() => {}) : new Promise((resolve) => {
        image.addEventListener('load', resolve, { once: true })
        image.addEventListener('error', resolve, { once: true })
      }))
      : Promise.resolve()
    await Promise.race([decoded, new Promise((resolve) => window.setTimeout(resolve, 2500))])
    if (ceremonyCompleted) return
    if (reduced) {
      // 静止条件でも獲得を見落とさないよう、移動を伴わない短いフェードだけを再生する。
      chestCeremony.classList.remove('is-preparing')
      chestCeremony.classList.add('is-page-emerging', 'is-reduced-ceremony')
      reducedFadeCancel = startReducedPageFade()
      ceremonyTimers.push(window.setTimeout(showChestReward, 700))
      return
    }

    try {
      const destinationElement = chestCeremony.querySelector('.opening-book')
      if (originElement && destinationElement && originElement.getClientRects().length) {
        const origin = originElement.getBoundingClientRect()
        const destination = destinationElement.getBoundingClientRect()
        chestCeremony.style.setProperty('--page-from-x', `${origin.left + origin.width / 2 - (destination.left + destination.width / 2)}px`)
        chestCeremony.style.setProperty('--page-from-y', `${origin.top + origin.height / 2 - (destination.top + destination.height / 2)}px`)
      } else {
        chestCeremony.style.setProperty('--page-from-x', '0px')
        chestCeremony.style.setProperty('--page-from-y', '80px')
      }
    } catch {
      // 移動元を計算できない場合は、画面中央から浮かび上がる演出を使用する。
      chestCeremony.style.setProperty('--page-from-x', '0px')
      chestCeremony.style.setProperty('--page-from-y', '80px')
    }
    chestCeremony.classList.remove('is-preparing')
    chestCeremony.classList.add('is-page-emerging')
    ceremonyTimers.push(window.setTimeout(showChestReward, 2800))
  }

  function learningContent() {
    const content = currentEntry.content
    if (!content?.title || !String(content.body || '').trim()) return null
    return {
      id: content.id,
      title: content.title,
      summary: content.summary || '',
      body: content.body,
      videoTitle: content.videoTitle || content.title,
      videoUrl: configuredUrl(),
      clozePhrases: content.clozePhrases || content.volumes?.find((volume) => volume.stage === 1)?.clozePhrases,
    }
  }

  // 物語の最初の動画では、学習を完了したら（最後まで見たら）、まず初級のクイズ（学びのページ獲得前クイズ）に答える。
  // 4問すべてに答えて提出すると、物語の記録と最初の「学びのページ」を保存し、結果のあと獲得の演出へ進む
  let storyQuizActive = false
  // 'quiz' … クイズに答える／'none' … クイズはない（そのまま保存する）／
  // 'unavailable' … 最初のページのクイズに答える番なのに、学びのページの一覧やクイズの画面を読み込めていない（クイズなしで保存しない）
  function storyQuizState() {
    if (currentEntry.flow !== 'first') return 'none'
    const api = window.MeguruLearningPages
    const site = window.MeguruVideoSite
    if (!api) return 'unavailable'
    let archive = {}
    try { archive = api.migrateArchive(JSON.parse(localStorage.getItem(ARCHIVE_STORAGE_KEY) || '{}')) } catch { archive = {} }
    const owned = (archive.books || []).find((book) => book.id === currentEntry.bookId)
    if (owned && api.acquiredStage(owned) >= 1) return 'none'
    if (typeof window.MeguruVideoSiteUI?.openStoryQuiz !== 'function' || typeof site?.hasQuiz !== 'function') return 'unavailable'
    if (typeof site.catalogLoaded === 'function' && !site.catalogLoaded()) return 'unavailable'
    return site.hasQuiz(site.catalogEntry?.(currentEntry.bookId)) ? 'quiz' : 'none'
  }

  async function openLearningQuiz() {
    storyQuizActive = true
    complete.disabled = true
    error.textContent = ''
    if (vimeoPlayer) {
      try { await Promise.race([Promise.resolve(vimeoPlayer.pause()).catch(() => {}), new Promise((resolve) => window.setTimeout(resolve, 900))]) } catch { /* 止められなくてもクイズへ進む */ }
    }
    const opened = window.MeguruVideoSiteUI.openStoryQuiz({
      bookId: currentEntry.bookId,
      onSubmit: () => { if (!saveLearning({ quiz: true })) throw new Error('学習の保存に失敗') },
      onDone: () => {
        storyQuizActive = false
        afterLearningSaved({ quiz: true })
      },
      onClose: () => {
        storyQuizActive = false
        complete.disabled = false
        // クイズを閉じたら「学習を完了する」に戻る（キーボードや読み上げで、いまの場所を見失わないように）
        complete.focus({ preventScroll: true })
      },
    })
    if (!opened) {
      storyQuizActive = false
      complete.disabled = false
      error.textContent = 'クイズを開けませんでした。もう一度「学習を完了する」を押してください。'
    }
  }

  function finishLearning() {
    if (storyQuizActive) return
    const url = configuredUrl()
    if (!url || !embedUrl(url)) {
      render()
      error.textContent = '動画がまだ設定されていません。管理者にお問い合わせください。'
      return
    }
    const quizState = storyQuizState()
    if (quizState === 'unavailable') {
      error.textContent = 'クイズを読み込めませんでした。ページを読み込み直してから、もう一度お試しください。'
      return
    }
    if (quizState === 'quiz') {
      void openLearningQuiz()
      return
    }
    if (saveLearning()) afterLearningSaved()
  }

  // 物語の記録と最初の「学びのページ」を保存する（保存を確かめられなければ、すべて元に戻して false）
  function saveLearning({ quiz = false } = {}) {
    complete.disabled = true
    error.textContent = ''
    const storyRaw = localStorage.getItem(storyStorageKey())
    const archiveRaw = localStorage.getItem(ARCHIVE_STORAGE_KEY)
    try {
      const now = new Date().toISOString()
      const current = JSON.parse(storyRaw || '{}')
      const content = learningContent()
      const next = {
        ...current,
        version: 1,
        contentId: currentEntry.contentId,
        learningCompleted: true,
        learningCompletedAt: now,
        ...(currentEntry.flow === 'next' ? {
          pageReceived: true,
          pageId: `learning-page-${NEXT_CONTENT_ID}`,
          pageReceivedAt: now,
        } : {}),
      }
      if (content) next.learningContent = content
      localStorage.setItem(storyStorageKey(), JSON.stringify(next))
      const saved = JSON.parse(localStorage.getItem(storyStorageKey()) || '{}')
      if (saved.learningCompleted !== true || saved.contentId !== currentEntry.contentId) throw new Error('物語の保存確認に失敗')

      const api = window.MeguruLearningPages
      const archive = api.migrateArchive(JSON.parse(archiveRaw || '{}'))
      const acquired = api.acquireInitialPage(archive, new Date(now), currentEntry.bookId, quiz ? { source: 'quiz' } : {})
      if (acquired.error || !acquired.book) throw new Error(acquired.error || '初級ページを保存できません')
      localStorage.setItem(ARCHIVE_STORAGE_KEY, JSON.stringify(acquired.state))
      const savedArchive = api.migrateArchive(JSON.parse(localStorage.getItem(ARCHIVE_STORAGE_KEY) || '{}'))
      const page = savedArchive.books?.find((book) => book.id === currentEntry.bookId)
      if (!page || page.acquiredStage < 1 || page.taughtStage < 1 || !page.pageAcquisitions?.some((item) => item.stage === 1) || api.questionsThrough(page, 1).length !== 3) throw new Error('ページの保存確認に失敗')
    } catch (caught) {
      try {
        if (storyRaw === null) localStorage.removeItem(storyStorageKey())
        else localStorage.setItem(storyStorageKey(), storyRaw)
        if (archiveRaw === null) localStorage.removeItem(ARCHIVE_STORAGE_KEY)
        else localStorage.setItem(ARCHIVE_STORAGE_KEY, archiveRaw)
      } catch { /* 元の表示を維持して再試行できるようにする。 */ }
      complete.disabled = false
      error.textContent = caught instanceof Error && caught.message.includes('公開') ? caught.message : '学習完了と初級ページを保存できませんでした。入力や再生位置を変えず、もう一度お試しください。'
      return false
    }
    return true
  }

  function afterLearningSaved({ quiz = false } = {}) {
    try { localStorage.removeItem(PLAYBACK_KEY) } catch { /* 学習とページの完了保存はすでに確認済み。 */ }
    complete.textContent = '初級ページを保存しました'
    window.MeguruVideoCatalog.markCurrentComplete()
    chestComplete.textContent = currentEntry.flow === 'next' ? '次へ進む' : '次に進む'
    void celebrateLearning(chestComplete.textContent, { quiz })
  }

  // 動画を止めてから、動画の上に完了の印がつき「学びのページ」が浮かび上がる演出を出す（動画会員サイトのタスクと同じ演出）
  async function celebrateLearning(nextLabel, { quiz = false } = {}) {
    const wasPlaying = playing
    if (vimeoPlayer) {
      try { await Promise.race([Promise.resolve(vimeoPlayer.pause()).catch(() => {}), new Promise((resolve) => window.setTimeout(resolve, 900))]) } catch { /* 止められなくても演出へ進む */ }
      if (wasPlaying && !window.MeguruMotion?.reduced?.()) await new Promise((resolve) => window.setTimeout(resolve, 240))
    }
    const nextUrl = currentEntry.flow === 'next' ? `${window.__SITE_ROOT__ || '/'}meguru/scene4/index.html` : `${window.__SITE_ROOT__ || '/'}meguru/scene3/index.html?from=scene2`
    const shown = window.MeguruVideoSiteUI?.celebrate?.({
      frame: lesson.querySelector('.video-learning-frame'),
      stamp: lessonStamp,
      // 最初に貰う「学びのページ」の画面では、見出し（「学びのページ」を獲得しました！）の下に文字を出さない。
      // シーン4の動画では、これまでどおり動画の題名を添える。
      title: currentEntry.flow === 'next' ? currentEntry.content?.title || currentEntry.title : '',
      nextLabel,
      // 見出しとボタン（次に進む／次へ進む）で伝わるので、説明の行は出さない
      note: '',
      onNext: () => window.location.assign(nextUrl),
      // クイズを提出したあとも、完了の印（学習完了）→ ページの獲得、の順に見せる
      quiz,
    })
    if (!shown) void startCeremony().catch(() => showChestReward())
  }

  const lesson = document.getElementById('lesson')
  const lessonStamp = document.getElementById('lesson-video-stamp')

  function renderOverview() {
    document.querySelectorAll('[data-learning-title]').forEach((element) => { element.textContent = currentEntry.title })
    document.querySelectorAll('[data-learning-summary]').forEach((element) => { element.textContent = currentEntry.summary })
  }

  function openPlayer() {
    renderOverview()
    const note = document.getElementById('video-learning-note')
    // 物語の最初の動画のクイズのはじめの声を、先に読みこんでおく（クイズを開いてから読みこむと、声が間に合わないことがある）。
    // 問4・結果の声は、クイズを開いたときに video-site-ui.js が読みこむ（動画の再生と取りあわないように）
    if (currentEntry.flow === 'first' && !currentEntry.completed) window.MeguruAiVoice?.preloadQuiz?.(['start-story'])
    if (note) note.textContent = lessonNoteText()
    if (lessonStamp) lessonStamp.hidden = !currentEntry.completed
    document.body.classList.add('is-video-player-open')
    lesson.hidden = false
    render()
    // パンくずリスト（video-site-ui.js）を、開いた動画の階層にする
    window.dispatchEvent(new CustomEvent('meguru:lesson-opened', { detail: { key: currentEntry.key } }))
    window.scrollTo({ top: 0, behavior: 'instant' })
    // 画面を移動したので、前の動画のために止めていたBGMを再開する。
    window.MeguruVideoBgm?.releaseVideoHold?.()
  }

  function backToCatalog() {
    resetVimeoPlayer()
    frame.removeAttribute('src')
    document.body.classList.remove('is-video-player-open')
    lesson.hidden = true
    renderOverview()
    window.scrollTo({ top: 0, behavior: 'instant' })
    // 動画の画面から一覧へ移動したので、止めていたBGMを再開する。
    window.MeguruVideoBgm?.releaseVideoHold?.()
  }

  document.getElementById('video-catalog-back').addEventListener('click', (event) => {
    event.preventDefault()
    backToCatalog()
  })
  document.getElementById('garden-nav-home')?.addEventListener('click', (event) => {
    if (document.body.classList.contains('is-video-player-open')) {
      event.preventDefault()
      backToCatalog()
    }
  })

  chestSkip.addEventListener('click', showChestReward)
  chestComplete.addEventListener('click', () => {
    if (ceremonyNext) {
      const next = ceremonyNext
      ceremonyNext = null
      closeCeremony()
      next()
      return
    }
    window.location.assign(currentEntry.flow === 'next' ? ((window.__SITE_ROOT__||'/')+'meguru/scene4/index.html') : ((window.__SITE_ROOT__||'/')+'meguru/scene3/index.html?from=scene2'))
  })
  frame.addEventListener('pointerdown', () => { videoCover.hidden = true })
  frame.addEventListener('load', () => { loading.hidden = true })
  playToggle.addEventListener('click', async () => {
    if (!vimeoPlayer) return
    playToggle.disabled = true
    error.textContent = ''
    const startingPlayback = !playing
    // 再生の通知を待たずにBGMを下げ始め、動画の冒頭とBGMが重ならないようにする
    if (startingPlayback) window.MeguruVideoBgm?.videoStarted('lesson', frame)
    // 押した時点から、映像が動きだすまで「動画を準備しています」と知らせる
    if (startingPlayback) waitForMotion()
    try {
      if (playing) await vimeoPlayer.pause()
      else await vimeoPlayer.play()
    } catch {
      if (startingPlayback) motionStarted()
      if (startingPlayback) window.MeguruVideoBgm?.videoStopped('lesson', { neverPlayed: true })
      error.textContent = '再生できませんでした。Vimeoの画面にある再生ボタンもお試しください。'
    } finally {
      playToggle.disabled = false
    }
  })
  complete.addEventListener('click', finishLearning)
  window.addEventListener('storage', (event) => {
    if (event.key === SETTINGS_KEY) window.location.reload()
  })
  renderOverview()
  if (window.location.hash === '#lesson') openEntry(currentEntry.key)
})()
