(() => {
  'use strict'

  const LOOP_STORAGE_KEY = 'meguru-learning-loop-v1'
  const MAIN_STORAGE_KEY = 'meguru-echo-prototype-v1'
  const ARCHIVE_STORAGE_KEY = 'meguru-echo-archive-v1'
  const SCENE4_STORAGE_KEY = 'meguru-scene4-progress-v1'
  // 映像のあとにすみかへ戻ったとき、エコーの生命力が上がる様子を見せるための記録（すみか側で一度だけ読む）
  const VITALITY_RISE_KEY = 'meguru-vitality-rise-v1'
  const INITIAL_BOOK_ID = 'ECHO-V1201818908-01'
  const NEXT_CONTENT_ID = `${INITIAL_BOOK_ID}-V02`
  const DEFAULT_LOOP_VIDEO_URL = 'https://vimeo.com/1247914285/12bb5e3da8?share=copy&fl=sv&fe=ci'
  const pageParams = new URLSearchParams(window.location.search)
  const PREVIEW_MODE = pageParams.get('preview') === '1'
  const ACTIVE_BOOK_ID = pageParams.get('book') || INITIAL_BOOK_ID
  const ACTIVE_CONTENT_ID = pageParams.get('content') || ACTIVE_BOOK_ID

  const screens = [...document.querySelectorAll('.loop-screen')]
  const videoScreen = document.getElementById('loop-video')
  const sequenceText = document.getElementById('loop-sequence')
  const contentTitle = document.getElementById('loop-content-title')
  const vimeoFrame = document.getElementById('loop-vimeo')
  const vimeoOriginal = document.getElementById('loop-vimeo-original')
  const nativeVideo = document.getElementById('loop-native-video')
  const playToggle = document.getElementById('loop-play')
  const playbackStatus = document.getElementById('loop-playback-status')
  const videoError = document.getElementById('loop-video-error')
  const acquireButton = document.getElementById('loop-acquire')
  const rewardTitle = document.getElementById('loop-reward-content-title')
  const rewardSummary = document.getElementById('loop-reward-summary')
  const rewardError = document.getElementById('loop-reward-error')
  const giveButton = document.getElementById('loop-give')
  const giftEchoImage = document.getElementById('loop-gift-echo-image')
  const giftVitality = document.getElementById('loop-gift-vitality')
  const bindingVideo = document.getElementById('loop-binding-video')
  const bindingError = document.getElementById('loop-binding-error')
  const bindingErrorText = document.getElementById('loop-binding-error-text')
  const bindingPlay = document.getElementById('loop-binding-play')
  const bindingContinue = document.getElementById('loop-binding-continue')
  let bindingMutedBySystem = false
  // 獲得済みの動画で出す、動画会員サイトのクイズ（中級・上級の獲得）へのリンク
  const quizLink = document.getElementById('loop-quiz-link')

  let vimeoPlayer = null
  let vimeoSdkLoading = null
  let activeVideoKey = ''
  let videoSetupToken = 0
  let bindingStarted = false
  // 選んだ本でページを綴じる映像（../meguru/book-close-video.js の playChosen）
  let bindingEffect = null
  let videoCompletionFallback = false
  let previewVitality = 25

  function initialProgress() {
    return { version: 1, sequence: 3, stage: 'video', videoEnded: false, currentPageId: null, activeContentId: ACTIVE_CONTENT_ID }
  }

  function readJson(key, fallback = {}) {
    try { return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback)) } catch { return fallback }
  }

  function readProgress() {
    const saved = readJson(LOOP_STORAGE_KEY)
    const differentContent = saved.activeContentId
      ? saved.activeContentId !== ACTIVE_CONTENT_ID
      : Boolean(saved.currentPageId && saved.currentPageId !== ACTIVE_BOOK_ID)
    if (differentContent) return initialProgress()
    return {
      ...initialProgress(),
      ...saved,
      activeContentId: ACTIVE_CONTENT_ID,
      sequence: Number.isInteger(saved.sequence) && saved.sequence >= 3 ? saved.sequence : 3,
      // 'review'（以前の再復習の途中）は、再視聴の画面へ戻す。中級・上級は動画会員サイトのクイズで獲得する
      stage: ['video', 'reward', 'binding', 'result'].includes(saved.stage) ? saved.stage : 'video',
    }
  }

  let progress = PREVIEW_MODE ? initialProgress() : readProgress()
  if (!PREVIEW_MODE && pageParams.get('from') === 'garden' && progress.stage === 'result') {
    // 結果を確認済みの動画を一覧から選び直した場合は、同じ教材を再視聴できるようにする。
    progress = { ...initialProgress(), sequence: progress.sequence }
  }

  function persistProgress(patch) {
    const next = { ...progress, ...patch, updatedAt: new Date().toISOString() }
    if (PREVIEW_MODE) {
      progress = next
      return true
    }
    try {
      localStorage.setItem(LOOP_STORAGE_KEY, JSON.stringify(next))
      const saved = readJson(LOOP_STORAGE_KEY)
      if (saved.updatedAt !== next.updatedAt) throw new Error('verify')
      progress = next
      return true
    } catch {
      return false
    }
  }

  function mainState() { return readJson(MAIN_STORAGE_KEY) }
  function archiveState() { return window.MeguruLearningPages.migrateArchive(readJson(ARCHIVE_STORAGE_KEY)) }
  // この動画のページを、どの段階まで獲得しているか（下見では、いつも未獲得として扱う）
  function ownedStageOf() {
    if (PREVIEW_MODE) return 0
    return Number(archiveState().books?.find((item) => item.id === ACTIVE_BOOK_ID)?.acquiredStage) || 0
  }
  // このページをエコーにすでに与えているか（学びの書からの一括付与など、ほかの経路で与えた分も含める）
  function pageAlreadyGiven(given, eventId, stage) {
    const scene4BookId = readJson(SCENE4_STORAGE_KEY).learningContent?.id || INITIAL_BOOK_ID
    return given.includes(eventId) || window.MeguruLearningPages.isPageGiven(given, ACTIVE_BOOK_ID, stage, scene4BookId)
  }

  // 卵から孵化したあとか。孵化したあとは、ページを与える相手が今のエコーになる。
  function isHatched(main = mainState()) {
    return Number(main.evolutionStage) > 0
  }

  // 生命力は、孵化する前はドラゴンのエコー（dragonVitality）、孵化したあとは今のエコー（financialEchoVitality）。
  // どちらも、学びのページ1枚で +25（最大100）。ドラゴンと同じ上がり方にそろえる。
  function savedVitality(main) {
    if (isHatched(main)) {
      const value = main.financialEchoVitality
      return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value))) : 100
    }
    return main.dragonVitality
  }

  function currentVitality() {
    const value = PREVIEW_MODE ? previewVitality : savedVitality(mainState())
    return Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value))) : 0
  }

  // 与えたページの分の生命力を記録する（与えたページの一覧は、どちらのエコーでも同じ記録を使う）。
  function writeVitality(main, after, now) {
    if (isHatched(main)) {
      main.financialEchoVitality = after
      // 学んだ時刻として記録し、ここから1時間ごとに 1 ずつ減る時間を数え直す
      main.financialEchoLastLearningAt = now
      main.financialEchoAppliedDecayHours = 0
      delete main.financialEchoAppliedDecayDays
      return
    }
    main.dragonVitality = after
    main.dragonCompanion = true
    main.dragonAct2Stage = 'complete'
    main.dragonPendingBookId = null
  }

  function echoAppearance(vitality) {
    const main = mainState()
    if (!PREVIEW_MODE && isHatched(main) && window.MeguruEchoArt) {
      const art = window.MeguruEchoArt.art({ stage: main.evolutionStage, form: main.evolutionForm, type: main.echoRebelType, asset: main.echoAdolescentAsset, vitality })
      return { src: art.src, alt: art.alt }
    }
    if (vitality <= 25) return { src: ((window.__SITE_ROOT__||'/')+'meguru/assets/illustrations/dragon-vitality-0-25.webp'), alt: '翼を畳み、うずくまって浅く眠る幼いドラゴン' }
    if (vitality <= 50) return { src: ((window.__SITE_ROOT__||'/')+'meguru/assets/illustrations/dragon-vitality-26-50.webp'), alt: '翼を広げ、座って回復を待つ幼いドラゴン' }
    if (vitality <= 75) return { src: ((window.__SITE_ROOT__||'/')+'meguru/assets/illustrations/dragon-vitality-51-75.webp'), alt: '翼を開き、瞳に光が戻った幼いドラゴン' }
    if (vitality < 100) return { src: ((window.__SITE_ROOT__||'/')+'meguru/assets/illustrations/dragon-vitality-76-99.webp'), alt: '大きな虹色の翼を広げて微笑む幼いドラゴン' }
    return { src: ((window.__SITE_ROOT__||'/')+'meguru/assets/illustrations/dragon-vitality-100-egg.webp'), alt: '虹色の卵を両手で抱える、虹色の翼を持つ幼いドラゴン' }
  }

  function pageId() { return `${ACTIVE_BOOK_ID}-LOOP-${String(progress.sequence).padStart(2, '0')}` }

  function learningContent() {
    const archive = archiveState()
    const api = window.MeguruLearningPages
    const source = [...(archive.books || []), ...(archive.catalogBooks || [])].find((book) => book.id === ACTIVE_BOOK_ID) || api.DEFAULT_BOOK
    const volume = source.volumes?.find((item) => item.stage === 1)
    const isNextStoryVideo = ACTIVE_CONTENT_ID === NEXT_CONTENT_ID
    const fallback = isNextStoryVideo ? readJson(SCENE4_STORAGE_KEY).learningContent || null : null
    const body = (volume?.body ?? (source?.paragraphs || []).join('\n\n')) || fallback?.body || ''
    const baseTitle = source?.title || fallback?.title || ''
    const videoUrl = isNextStoryVideo
      ? fallback?.videoUrl?.trim() || DEFAULT_LOOP_VIDEO_URL
      : source?.videoUrl?.trim() || api.DEFAULT_VIDEO_URL
    return {
      id: pageId(),
      sourceId: ACTIVE_BOOK_ID,
      contentId: ACTIVE_CONTENT_ID,
      genre: source?.genre || 'financial',
      title: baseTitle,
      summary: volume?.keyPoint ?? source?.summary ?? fallback?.summary ?? '',
      body,
      videoTitle: source?.videoTitle || fallback?.videoTitle || baseTitle,
      videoUrl,
    }
  }

  function showScreen(id) {
    for (const screen of screens) screen.hidden = screen.id !== id
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  function vimeoEmbedUrl(value) {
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
        const index = parts[0] === 'video' ? 1 : 0
        id = parts[index] || ''
        if (!/^\d+$/.test(id)) return null
        hash = parts[index + 1]?.trim() || url.searchParams.get('h')?.trim() || ''
      } else return null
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

  function loadVimeoSdk() {
    if (window.Vimeo?.Player) return Promise.resolve(window.Vimeo.Player)
    if (vimeoSdkLoading) return vimeoSdkLoading
    vimeoSdkLoading = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://player.vimeo.com/api/player.js'
      script.async = true
      script.onload = () => window.Vimeo?.Player ? resolve(window.Vimeo.Player) : reject(new Error('Vimeo SDK'))
      script.onerror = () => reject(new Error('Vimeo SDK'))
      document.head.appendChild(script)
    })
    return vimeoSdkLoading
  }

  function enableAcquisition() {
    acquireButton.disabled = false
    playbackStatus.textContent = ownedStageOf() > 0
      ? '動画の再生完了を確認しました。'
      : '動画の再生完了を確認しました。学習を完了すると、ページと生命力を自動保存します。'
  }

  function handleVideoEnded() {
    if (progress.videoEnded) {
      enableAcquisition()
      return
    }
    if (!persistProgress({ videoEnded: true })) {
      videoError.textContent = '再生完了を保存できませんでした。もう一度お試しください。'
      return
    }
    enableAcquisition()
  }

  function destroyVimeoPlayer() {
    if (!vimeoPlayer) return
    try { vimeoPlayer.destroy().catch(() => {}) } catch { /* 次の動画を初期化する。 */ }
    vimeoPlayer = null
  }

  async function setupVideo() {
    const content = learningContent()
    // 元動画への外部リンクは置かない（ページの移動はすみかの「＋」からに統一）
    if (vimeoOriginal) vimeoOriginal.href = content.videoUrl
    const key = `${progress.sequence}:${content.videoUrl}`
    if (key === activeVideoKey) return
    activeVideoKey = key
    const token = ++videoSetupToken
    destroyVimeoPlayer()
    videoError.textContent = ''
    videoCompletionFallback = false
    acquireButton.disabled = false
    playToggle.disabled = true
    playToggle.textContent = '再生する'
    playbackStatus.textContent = '動画を読み込んでいます…'
    // 同梱の MP4 がある動画は、Vimeo の埋め込みではなく <video> で再生する
    const localVideo = window.MeguruLocalVideo?.localUrl(content.videoUrl) || null
    const embed = localVideo ? null : vimeoEmbedUrl(content.videoUrl)
    vimeoFrame.hidden = Boolean(!embed)
    nativeVideo.hidden = Boolean(embed)
    if (!embed) {
      vimeoFrame.removeAttribute('src')
      nativeVideo.src = localVideo || content.videoUrl
      playToggle.disabled = false
      if (progress.videoEnded) enableAcquisition()
      return
    }
    vimeoFrame.src = embed
    try {
      const Player = await loadVimeoSdk()
      if (token !== videoSetupToken) return
      vimeoPlayer = new Player(vimeoFrame)
      vimeoPlayer.on('ended', handleVideoEnded)
      vimeoPlayer.on('play', () => { playToggle.textContent = '一時停止' })
      vimeoPlayer.on('pause', () => { playToggle.textContent = '再生を再開' })
      await vimeoPlayer.ready()
      if (token !== videoSetupToken) return
      playToggle.disabled = false
      playbackStatus.textContent = progress.videoEnded ? '動画の再生完了を確認しています。' : '動画は再生せずに、学習を完了することもできます。'
      if (progress.videoEnded) enableAcquisition()
    } catch {
      if (token !== videoSetupToken) return
      playToggle.disabled = true
      playbackStatus.textContent = 'Vimeoの画面にある再生ボタンも使えます。'
      videoError.textContent = '再生状態を自動確認できない場合は、Vimeoで視聴してから「学習を完了する」を押してください。'
      videoCompletionFallback = true
      acquireButton.disabled = false
    }
  }


  function restoreKey(key, raw) {
    try {
      if (raw === null) localStorage.removeItem(key)
      else localStorage.setItem(key, raw)
    } catch { /* ほかの復旧と検証を続ける。 */ }
  }

  // 中級・上級は、物語のシーン5で学びのページの一覧の案内を終えるまで獲得できない（初級を持つ動画は、それまで再視聴だけ）
  function stagesLocked(ownedStage) {
    const api = window.MeguruLearningPages
    return !PREVIEW_MODE && ownedStage > 0 && ownedStage < 3 && typeof api?.stagesUnlocked === 'function' && !api.stagesUnlocked()
  }

  // 中級・上級は、動画会員サイトでその級の「学びのページ獲得前クイズ」に答えて獲得する（この画面の再学習では獲得しない）。
  // 次の級のクイズに答えられるときは、その級（2 か 3）を返す。答えられないとき（未獲得・上級まで獲得済み・未解放）は 0
  function availableQuizStage(ownedStage) {
    if (PREVIEW_MODE || ownedStage < 1 || ownedStage >= 3 || stagesLocked(ownedStage)) return 0
    const api = window.MeguruLearningPages
    const stage = ownedStage + 1
    // クイズのないページ（動画の説明から作ったページ・管理者が作ったページ）は、初級だけ
    const owned = (archiveState().books || []).find((book) => book.id === ACTIVE_BOOK_ID)
    if (typeof api?.hasQuiz === 'function' && !api.hasQuiz(owned)) return 0
    if (typeof api?.quizAvailable === 'function' && !api.quizAvailable(archiveState(), ACTIVE_BOOK_ID, stage).ok) return 0
    return stage
  }

  function quizUrl(stage) {
    return `${window.__SITE_ROOT__ || '/'}video-learning/index.html#quiz=${encodeURIComponent(ACTIVE_BOOK_ID)}&stage=${stage}`
  }

  function acquirePage() {
    if (progress.stage !== 'video') return
    const content = learningContent()
    if (!content.body.trim()) {
      videoError.textContent = '教材の本文を確認できませんでした。管理者にお問い合わせください。'
      return
    }
    if (ownedStageOf() > 0) {
      // 獲得済みの動画は再視聴だけに留め、ページと生命力を重複付与しない。
      // 中級・上級は、動画会員サイトでその級のクイズに答えて獲得する（画面の案内とリンクは render で出す）
      window.location.assign(((window.__SITE_ROOT__||'/')+'video-learning/index.html?mode=loop'))
      return
    }
    acquireButton.disabled = true
    const now = new Date().toISOString()
    const eventId = pageId()
    const before = currentVitality()
    if (PREVIEW_MODE) {
      const after = Math.min(100, before + 25)
      previewVitality = after
      progress = { ...progress, stage: 'reward', currentPageId: ACTIVE_BOOK_ID, learningEventId: eventId, acquiredAt: now, resultBefore: before, resultAfter: after, givenAt: now }
      destroyVimeoPlayer()
      activeVideoKey = ''
      render()
      return
    }
    const mainRaw = localStorage.getItem(MAIN_STORAGE_KEY)
    const archiveRaw = localStorage.getItem(ARCHIVE_STORAGE_KEY)
    const loopRaw = localStorage.getItem(LOOP_STORAGE_KEY)
    try {
      const api = window.MeguruLearningPages
      const acquired = api.acquireInitialPage(archiveState(), new Date(now), ACTIVE_BOOK_ID)
      if (acquired.error || !acquired.book) throw new Error(acquired.error || 'missing learning page')
      localStorage.setItem(ARCHIVE_STORAGE_KEY, JSON.stringify(acquired.state))

      const main = mainState()
      const given = Array.isArray(main.dragonGivenBookIds) ? [...main.dragonGivenBookIds] : []
      const alreadyGiven = pageAlreadyGiven(given, eventId, 1)
      const after = alreadyGiven ? before : Math.min(100, before + 25)
      writeVitality(main, after, now)
      main.dragonGivenBookIds = given.includes(eventId) ? given : [...given, eventId]
      localStorage.setItem(MAIN_STORAGE_KEY, JSON.stringify(main))

      const next = { ...progress, stage: 'reward', currentPageId: ACTIVE_BOOK_ID, learningEventId: eventId, acquiredAt: now, resultBefore: before, resultAfter: after, alreadyGiven, givenAt: now, updatedAt: now }
      localStorage.setItem(LOOP_STORAGE_KEY, JSON.stringify(next))
      const savedMain = mainState()
      const savedArchive = archiveState()
      const savedLoop = readJson(LOOP_STORAGE_KEY)
      const savedBook = savedArchive.books?.find((book) => book.id === ACTIVE_BOOK_ID)
      if (savedVitality(savedMain) !== after || !savedMain.dragonGivenBookIds?.includes(eventId) || !savedBook || savedBook.acquiredStage < 1 || savedBook.taughtStage < 1 || api.questionsThrough(savedBook, 1).length !== 3 || savedLoop.stage !== 'reward' || savedLoop.learningEventId !== eventId) throw new Error('verify')
      progress = next
    } catch {
      restoreKey(MAIN_STORAGE_KEY, mainRaw)
      restoreKey(ARCHIVE_STORAGE_KEY, archiveRaw)
      restoreKey(LOOP_STORAGE_KEY, loopRaw)
      progress = readProgress()
      acquireButton.disabled = false
      videoError.textContent = '学習完了・ページ・生命力を保存できませんでした。元の状態を維持しています。もう一度お試しください。'
      return
    }
    destroyVimeoPlayer()
    activeVideoKey = ''
    render()
  }

  // 動画会員サイトのタスクで獲得したページを、エコーに与える（?from=video-site&give=1）。
  // 動画の視聴とページの獲得、「与える」ボタンは動画会員サイトで済んでいるので、ここでは生命力を記録して、
  // すぐに本へページを綴じる映像（binding）を再生する。生命力は、同じページで二重に増えないようにする。
  // &stage=2|3 … クイズで獲得した中級・上級のページを与える（省略すると初級）。記録IDは「本のID-LOOP-連番-STAGE-段階」
  function prepareGiftFromVideoSite() {
    // 前に与えたページの記録（結果・与える前・映像の途中）が残っていても、その分の生命力は記録済みなので、
    // 新しいページのために次の学習へ進めてから与える。
    if (['reward', 'binding', 'result'].includes(progress.stage)) {
      progress = { ...initialProgress(), sequence: progress.sequence + 1 }
    }
    if (progress.stage !== 'video') return
    const requested = Number(pageParams.get('stage'))
    const stage = requested === 2 || requested === 3 ? requested : 1
    const book = archiveState().books?.find((item) => item.id === ACTIVE_BOOK_ID)
    if (!book || !(Number(book.acquiredStage) >= stage)) return
    const now = new Date().toISOString()
    const eventId = stage === 1 ? pageId() : `${pageId()}-STAGE-${stage}`
    const before = currentVitality()
    const mainRaw = localStorage.getItem(MAIN_STORAGE_KEY)
    const loopRaw = localStorage.getItem(LOOP_STORAGE_KEY)
    try {
      const main = mainState()
      const given = Array.isArray(main.dragonGivenBookIds) ? [...main.dragonGivenBookIds] : []
      const alreadyGiven = pageAlreadyGiven(given, eventId, stage)
      const after = alreadyGiven ? before : Math.min(100, before + 25)
      writeVitality(main, after, now)
      main.dragonGivenBookIds = given.includes(eventId) ? given : [...given, eventId]
      localStorage.setItem(MAIN_STORAGE_KEY, JSON.stringify(main))
      const next = { ...progress, stage: 'binding', videoEnded: true, currentPageId: ACTIVE_BOOK_ID, learningEventId: eventId, acquiredAt: now, resultBefore: before, resultAfter: after, alreadyGiven, givenAt: now, fromVideoSite: true, updatedAt: now }
      localStorage.setItem(LOOP_STORAGE_KEY, JSON.stringify(next))
      const savedMain = mainState()
      const savedLoop = readJson(LOOP_STORAGE_KEY)
      if (savedVitality(savedMain) !== after || !savedMain.dragonGivenBookIds?.includes(eventId) || savedLoop.stage !== 'binding' || savedLoop.learningEventId !== eventId) throw new Error('verify')
      progress = next
    } catch {
      restoreKey(MAIN_STORAGE_KEY, mainRaw)
      restoreKey(LOOP_STORAGE_KEY, loopRaw)
      progress = readProgress()
    }
  }

  function startBinding() {
    if (progress.stage !== 'reward' || !progress.currentPageId) return
    if (!persistProgress({ stage: 'binding' })) {
      rewardError.textContent = '確認画面の準備を保存できませんでした。もう一度お試しください。'
      return
    }
    render()
  }

  // 映像を見終えたら、すみか（トップページ）へ戻る。生命力の上がり方は、すみかのエコーの横で見せる。
  function completeGift({ replace = false } = {}) {
    if (progress.stage !== 'binding' || !progress.currentPageId) return
    const now = new Date().toISOString()
    if (!persistProgress({ stage: 'result', confirmedAt: now })) {
      bindingErrorText.textContent = 'すみかへ戻る準備を保存できませんでした。ページと生命力は保存済みです。もう一度お試しください。'
      bindingError.hidden = false
      return
    }
    bindingStarted = false
    const after = Number.isFinite(progress.resultAfter) ? progress.resultAfter : currentVitality()
    const before = Number.isFinite(progress.resultBefore) ? progress.resultBefore : after
    // 生命力がもう100％で増えないときも、すみかでは上がっていく演出を見せる（前に与えたページを、もう一度流したときは見せない）
    if (!PREVIEW_MODE && (after > before || (after >= 100 && progress.alreadyGiven !== true))) {
      try { localStorage.setItem(VITALITY_RISE_KEY, JSON.stringify({ before, after, at: now, bookId: ACTIVE_BOOK_ID })) } catch { /* 演出なしでも、すみかへは戻る */ }
    }
    // 動画会員サイトで映像を流し終えてから来たときは、この画面を履歴に残さない（戻るで動画会員サイトへ戻る）
    if (replace) window.location.replace((window.__SITE_ROOT__ || '/'))
    else window.location.assign((window.__SITE_ROOT__ || '/'))
  }

  function startBindingVideo() {
    if (progress.stage !== 'binding' || bindingStarted) return
    bindingStarted = true
    bindingError.hidden = true
    bindingVideo.muted = mainState().soundOn === false
    // 映像は、ページを与える前の生命力で選ぶ（51以上はきれいな本の映像）。真っ黒な画面から始める
    const before = Number.isFinite(progress.resultBefore) ? progress.resultBefore : currentVitality()
    // 卵から生まれたエコーの本の姿を選んだあとは、選んだ本の映像を流す（../meguru/book-close-video.js）
    const bookClose = window.MeguruBookClose
    const chosenBook = bookClose?.chosenBook?.(mainState())
    if (chosenBook && bookClose.playChosen) {
      bindingVideo.hidden = true
      bookClose.release?.(bindingVideo)
      bindingEffect = bookClose.playChosen({
        container: document.getElementById('loop-binding'),
        book: chosenBook,
        clean: bookClose.isClean(mainState(), { dragonVitality: before }),
        muted: mainState().soundOn === false,
        onEnd: () => completeGift(),
      })
      if (bindingEffect) return
      bindingVideo.hidden = false
    }
    window.MeguruBookClose?.apply(bindingVideo, { clean: window.MeguruBookClose.isClean(mainState(), { dragonVitality: before }), container: document.getElementById('loop-binding') })
    try { bindingVideo.currentTime = 0 } catch { /* 最初から再生する。 */ }
    const fail = () => {
      bindingStarted = false
      bindingErrorText.textContent = '自動再生できませんでした。「動画を再生する」を使うか、すみかで生命力を確かめてください。'
      bindingError.hidden = false
    }
    bindingVideo.play().catch(() => {
      // 音つきで始められない環境では、音を消して映像だけ流す（ボタンは出さない。画面にふれると音が出る）。
      if (bindingVideo.muted) { fail(); return }
      bindingVideo.muted = true
      bindingMutedBySystem = true
      bindingVideo.play().catch(fail)
    })
  }

  function render() {
    const content = learningContent()
    const api = window.MeguruLearningPages
    const ownedStage = ownedStageOf()
    const quizzable = typeof api?.hasQuiz !== 'function' || api.hasQuiz((archiveState().books || []).find((book) => book.id === ACTIVE_BOOK_ID))
    const locked = quizzable && stagesLocked(ownedStage)
    const quizStage = availableQuizStage(ownedStage)
    const ownedLabel = ownedStage === 2 ? '中級' : '初級'
    sequenceText.textContent = ownedStage > 0
      ? `動画 ${progress.sequence}・この動画は再視聴できます`
      : `動画 ${progress.sequence}・学習完了後に学びのページを獲得できます`
    acquireButton.textContent = ownedStage > 0 ? '学びの庭にもどる' : '学習を完了する'
    document.querySelector('.unified-video-note').textContent = ownedStage >= 3
      ? '学びのページはすべて獲得済みです。再視聴しても、ページと生命力が重複して増えることはありません。'
      : locked
        ? `${ownedLabel}まで学びのページを獲得済みです。${ownedStage === 2 ? api.STAGES_LOCKED_MESSAGE.replace('中級・上級', '上級') : api.STAGES_LOCKED_MESSAGE}それまでは、再視聴だけできます。`
      : ownedStage > 0 && !quizzable
        ? '初級の学びのページを獲得済みです。このページは初級だけのページで、中級・上級のクイズはありません。再視聴しても、ページと生命力が重複して増えることはありません。'
      : ownedStage > 0
        ? `${ownedLabel}まで学びのページを獲得済みです。${api.REVIEW_RETIRED_MESSAGE || '中級・上級の学びのページは、動画会員サイトでその級のクイズに答えると獲得できます。'}再視聴しても、ページと生命力が重複して増えることはありません。`
        : '動画を最後まで再生しなくても、学習を完了できます。完了すると、初級ページ・質問候補・生命力を自動で保存します。'
    if (quizLink) {
      quizLink.hidden = !quizStage
      if (quizStage) {
        quizLink.href = quizUrl(quizStage)
        quizLink.textContent = `動画会員サイトで${quizStage === 2 ? '中級' : '上級'}のクイズに答える`
      }
    }
    contentTitle.textContent = content.title
    rewardTitle.textContent = content.title
    rewardSummary.textContent = content.summary
    videoError.textContent = ''
    rewardError.textContent = ''

    if (progress.stage === 'reward') {
      // 贈与前の生命力を表示し、獲得画面で先に回復したように見せない。
      const before = Number.isFinite(progress.resultBefore) ? progress.resultBefore : currentVitality()
      const appearance = echoAppearance(before)
      giftEchoImage.src = appearance.src
      giftEchoImage.alt = appearance.alt
      giftVitality.textContent = `現在の生命力 ${before}％`
      // 動画会員サイトで獲得を知らせたあとなので、ここでは「与える」ことを見出しにする
      if (progress.fromVideoSite) document.getElementById('loop-reward-title').innerHTML = 'エコーに<span class="learning-page-term">「学びのページ」</span>を与えよう'
      // 「与える」を押したらすぐに流せるよう、選んだ本の映像を先に読み込む（使わないドラゴンの本の映像は読み込まない）
      const bookClose = window.MeguruBookClose
      const chosenBook = bookClose?.chosenBook?.(mainState())
      if (chosenBook) {
        bookClose.release?.(bindingVideo)
        bookClose.prepareChosen?.(chosenBook)
      } else {
        bindingVideo.preload = 'auto'
      }
      showScreen('loop-reward')
      return
    }
    if (progress.stage === 'binding') {
      showScreen('loop-binding')
      startBindingVideo()
      return
    }
    if (progress.stage === 'result') {
      // 生命力の結果画面はなくした。ページを与え終えたあとにこの画面を開いたときは、次の動画の学習へ進む。
      startNext()
      return
    }
    showScreen('loop-video')
    void setupVideo()
  }

  function startNext() {
    const next = progress.sequence + 1
    destroyVimeoPlayer()
    activeVideoKey = ''
    if (!persistProgress({ sequence: next, stage: 'video', videoEnded: false, currentPageId: null, learningEventId: undefined, resultBefore: undefined, resultAfter: undefined, alreadyGiven: undefined, acquiredAt: undefined, givenAt: undefined, confirmedAt: undefined, reviewSessionId: undefined, reviewDraft: undefined, earnedStage: undefined, fromVideoSite: undefined })) {
      // 保存できなくても、動画の一覧へは進める（次に開いたときに、もう一度保存を試す）
    }
    // 次の動画を開ける状態を保存してから、学びの庭の動画一覧へ戻る。
    window.location.assign(((window.__SITE_ROOT__||'/')+'video-learning/index.html?mode=loop'))
  }

  playToggle.addEventListener('click', async () => {
    if (!nativeVideo.hidden) {
      if (nativeVideo.paused) await nativeVideo.play().catch(() => {})
      else nativeVideo.pause()
      return
    }
    if (!vimeoPlayer) return
    playToggle.disabled = true
    try {
      const paused = await vimeoPlayer.getPaused()
      if (paused) await vimeoPlayer.play()
      else await vimeoPlayer.pause()
    } catch {
      videoError.textContent = '再生できませんでした。Vimeoの画面にある再生ボタンもお試しください。'
    } finally {
      playToggle.disabled = false
    }
  })
  nativeVideo.addEventListener('play', () => { playToggle.textContent = '一時停止' })
  nativeVideo.addEventListener('pause', () => { playToggle.textContent = '再生を再開' })
  nativeVideo.addEventListener('ended', handleVideoEnded)
  nativeVideo.addEventListener('error', () => { videoError.textContent = '動画を再生できませんでした。URLを確認してください。' })
  acquireButton.addEventListener('click', acquirePage)
  giveButton.addEventListener('click', startBinding)
  bindingPlay.addEventListener('click', startBindingVideo)
  bindingContinue.addEventListener('click', completeGift)
  bindingVideo.addEventListener('ended', completeGift)
  bindingVideo.addEventListener('error', () => {
    bindingStarted = false
    bindingErrorText.textContent = '映像を再生できませんでした。このまますみかで生命力を確かめられます。'
    bindingError.hidden = false
  })
  // 音を消して流し始めたときは、画面にふれたところで音を出す
  document.getElementById('loop-binding').addEventListener('pointerup', () => {
    if (bindingEffect?.mutedBySystem) { bindingEffect.unmute(); return }
    if (!bindingMutedBySystem || bindingVideo.paused) return
    bindingMutedBySystem = false
    bindingVideo.muted = false
    bindingVideo.play().catch(() => {})
  })

  window.MeguruStory.bindClickSound(document)
  if (!PREVIEW_MODE) {
    const scene4 = readJson(SCENE4_STORAGE_KEY)
    if (scene4.completed !== true || scene4.bound !== true) {
      showScreen('loop-unavailable')
      return
    }
    if (pageParams.get('from') === 'video-site' && pageParams.get('give') === '1') {
      prepareGiftFromVideoSite()
      // 本にページを挟む映像は、動画会員サイトで音つきで流し終えている。保存だけしてすみかへ戻る。
      if (pageParams.get('played') === '1' && progress.stage === 'binding') {
        completeGift({ replace: true })
        return
      }
      // 再読み込みで準備を繰り返さないよう、URL から give（と、与える段階）を外す
      pageParams.delete('give')
      pageParams.delete('stage')
      try { window.history.replaceState(null, '', `${window.location.pathname}?${pageParams.toString()}`) } catch { /* 表示は続ける */ }
    }
  }
  render()
})()
