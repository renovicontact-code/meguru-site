(() => {
  'use strict'

  const STORAGE_KEY = 'meguru-scene3-progress-v1'
  const ARCHIVE_STORAGE_KEY = 'meguru-echo-archive-v1'
  const INITIAL_CONTENT_ID = 'ECHO-V1201818908-01'
  const PREVIEW_MODE = new URLSearchParams(window.location.search).get('preview') === '1'
  const SCENE2_HANDOFF = new URLSearchParams(window.location.search).get('from') === 'scene2'
  const IMAGE_OBJECT_POSITION = Object.freeze({ x: 0.5, y: 0.52 })
  const DEFAULT_BOOK = window.MeguruLearningPages.cloneDefaultBook()
  const FIRST_PAGE = DEFAULT_BOOK.volumes.find((volume) => volume.stage === 1)
  const INITIAL_LEARNING_CONTENT = Object.freeze({
    id: INITIAL_CONTENT_ID,
    title: DEFAULT_BOOK.title,
    displayTitle: FIRST_PAGE.displayTitle,
    summary: FIRST_PAGE.keyPoint,
    body: FIRST_PAGE.body,
    clozePhrases: FIRST_PAGE.clozePhrases,
    videoTitle: DEFAULT_BOOK.videoTitle,
    videoUrl: DEFAULT_BOOK.videoUrl,
  })

  // 画像の差し替えと、対象物の原画像内座標をここにまとめる。
  const ASSETS = Object.freeze({
    book: '../scene2/assets/learning-book.png',
    openBookImage: '../scene2/assets/open-book-reference.png',
    deskEmpty: ((window.__SITE_ROOT__||'/')+'meguru/assets/morning-garden.webp'),
    page: './assets/learning-page.webp',
    dragon: './assets/dragon-weak.webp',
  })
  const DRAGON_RECT = Object.freeze({ x: 170, y: 900, width: 680, height: 478 })
  const DRAGON_EMBLEM_RECT = Object.freeze({ x: 510, y: 1194, width: 85, height: 85 })
  const CLOSED_BOOK_RECT = Object.freeze({ x: 548, y: 735, width: 110, height: 110 })
  const OPEN_BOOK_RECT = Object.freeze({ x: 390, y: 580, width: 420, height: 330 })
  const CLOSED_BOOK_REVEAL_RECT = Object.freeze({ x: 485, y: 630, width: 230, height: 230 })
  const CLOSED_BOOK_REVEAL_GLOW_RECT = Object.freeze({ x: 425, y: 570, width: 350, height: 350 })
  // s5の閉じた本は画面中央に置く（placeClosedBookReveal）。上の2つは光と本の大きさの比率だけに使う。
  const CLOSED_BOOK_REVEAL_GLOW_RATIO = CLOSED_BOOK_REVEAL_GLOW_RECT.width / CLOSED_BOOK_REVEAL_RECT.width
  // 「本がふわりと浮かび上がった」ときの、本のうしろの光（開いた本を中心に広げる）
  const BOOK_RISE_LIGHT_RECT = Object.freeze({ x: 150, y: 330, width: 900, height: 860 })

  const STAGES = Object.freeze([
    {
      id: 's1', image: ASSETS.deskEmpty, book: true,
      alt: '机の上に羽と金の装丁の閉じた本があり、そのそばに学びのページが浮かんでいる',
      lines: ['学びを終えると画面から1枚のページが出てきた', 'さっき学んだ内容が、\nページに記載されている。'],
      action: '学びのページを確認する',
      page: { x: 422, y: 560, width: 180, height: 240 },
      aura: { x: 372, y: 500, width: 280, height: 360 },
      hotspot: { x: 402, y: 530, width: 220, height: 300, label: '学びのページを確認する' },
      floating: true,
    },
    {
      id: 's2', image: ASSETS.deskEmpty, editor: true,
      alt: '受け取った学びのページを手前に大きく表示している',
      lines: ['この学びのページを確認したら、このまま進めます。'],
    },
    {
      id: 's3', image: ASSETS.deskEmpty, book: true,
      alt: '机の上の羽と金の装丁の本が金色に光っている',
      lines: [
        'ページを受け取ると、さっきの本が光り出した',
        '学べば、生きる。',
        'さっき本に書いていたあのセリフが\n頭に思い浮かんだ。',
        '本に近づけたら何か起こるのだろうか？',
      ],
      action: 'ページを本に近づける',
      page: { x: 630, y: 580, width: 210, height: 280 },
      bookGlow: { x: 548, y: 735, width: 130, height: 120 },
      floating: true,
    },
    {
      id: 's4', image: ASSETS.deskEmpty, openBook: true,
      alt: '机の前で羽と金の装丁の本が開き、学びのページが見開きの上に浮かんでいる',
      lines: ['ページを近づけると、\n本がふわりと浮かび上がった。', '本はページを受け止めようとしている'],
      action: 'エコーの本を開く',
      page: { x: 560, y: 460, width: 190, height: 253 },
      aura: { x: 510, y: 420, width: 270, height: 330 },
      hotspot: { x: 430, y: 580, width: 350, height: 300, label: 'エコーの本を開く' },
      floating: true,
    },
    {
      id: 's5', image: ASSETS.deskEmpty, openBook: true,
      alt: '学びのページが羽と金の装丁の開いた本に収まり、本の輪郭からやわらかな光が広がっている',
      lines: [
        'なんと、ページが本の中に\n吸い込まれて消えてしまった。',
        'ページは消え、\n本からは光が溢れている。',
        '本の様子が、おかしい。',
      ],
      bindingGlow: { x: 390, y: 570, width: 440, height: 400 },
    },
    {
      id: 's6', image: ASSETS.deskEmpty,
      alt: '机の前の草地に、胸元へ同じ紋章を持つ弱ったドラゴンが横たわり、かすかに呼吸している',
      lines: [
        'なんと、本が一体のドラゴンに\n姿を変えてしまった。',
        'かすかに呼吸をしている。',
        'けれど、体を起こす力はないようだ。',
      ],
      action: 'すみかで学びを続ける', dragon: true,
      hotspot: { ...DRAGON_RECT, label: 'エコーに触れて、すみかで次の動画学習へ進む' },
    },
  ])

  const scene = document.getElementById('scene')
  const visualStage = document.getElementById('visual-stage')
  const sceneImage = document.getElementById('scene-image')
  const narration = document.getElementById('narration')
  const narrationText = document.getElementById('narration-text')
  const nextLabel = document.getElementById('next-label')
  const actionButton = document.getElementById('action-button')
  const actionError = document.getElementById('action-error')
  const objectHotspot = document.getElementById('object-hotspot')
  const pageLayer = document.getElementById('page-layer')
  const bookLayer = document.getElementById('book-layer')
  const openBookLayer = document.getElementById('open-book-layer')
  const bookRiseLight = document.getElementById('book-rise-light')
  const pageAura = document.getElementById('page-aura')
  const pageGlow = document.getElementById('page-glow')
  const bookGlow = document.getElementById('book-glow')
  const bindingGlow = document.getElementById('binding-glow')
  const dragonLayer = document.getElementById('dragon-layer')
  const dragonEmblem = document.getElementById('dragon-emblem')
  const dragonArrivalTap = document.getElementById('dragon-arrival-tap')
  const pageEditor = document.getElementById('page-editor')
  const opening = document.getElementById('scene3-opening')
  const openingNarration = document.getElementById('scene3-opening-narration')
  const openingBackground = document.querySelector('.scene3-opening-background')
  const openingText = document.getElementById('scene3-opening-text')
  const openingNext = document.getElementById('scene3-opening-next')
  const openingPage = document.querySelector('.scene3-opening-page')
  const openingMonitor = document.querySelector('.scene3-opening-monitor')
  const memoryEcho = document.getElementById('memory-echo')
  const memoryEchoText = document.querySelector('.memory-echo-page-text')
  const transitionOverlay = document.getElementById('dragon-video-transition')
  const transitionVideo = document.getElementById('dragon-transition-video')
  const transitionError = document.getElementById('dragon-video-error')
  const transitionErrorText = document.getElementById('dragon-video-error-text')
  const transitionPlay = document.getElementById('dragon-video-play')
  const transitionContinue = document.getElementById('dragon-video-continue')
  const bookCloseOverlay = document.getElementById('book-close-transition')
  const bookCloseVideo = document.getElementById('book-close-video')
  const bookCloseError = document.getElementById('book-close-error')
  const bookCloseErrorText = document.getElementById('book-close-error-text')
  const bookClosePlay = document.getElementById('book-close-play')
  const bookCloseContinue = document.getElementById('book-close-continue')
  const pageTitle = document.getElementById('page-title')
  const pageTitleText = document.getElementById('page-title-text')
  const pageBody = document.getElementById('page-body')
  const insightInput = document.getElementById('insight-input')
  const savedInsight = document.getElementById('saved-insight')
  const insightError = document.getElementById('insight-error')
  const saveInsight = document.getElementById('save-insight')

  function readProgress() {
    try {
      return { ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') }
    } catch {
      return {}
    }
  }

  let progress = PREVIEW_MODE
    ? { version: 1, contentId: INITIAL_CONTENT_ID, learningCompleted: true, stage: 's1', lineIndex: 0, noteDraft: '' }
    : readProgress()

  function writeProgress(patch) {
    const next = { ...progress, ...patch, updatedAt: new Date().toISOString() }
    if (PREVIEW_MODE) {
      progress = next
      return true
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      progress = next
      return true
    } catch {
      return false
    }
  }

  function resolveLearningContent() {
    // 物語の最初のページの写しなら、付箋の言葉はいまのもの（写したときの古い言葉のままにしない）
    if (progress.learningContent?.title && progress.learningContent?.body) {
      const content = progress.learningContent
      return content.body === FIRST_PAGE.body ? { ...content, clozePhrases: window.MeguruLearningPages.storyClozePhrases(1) } : content
    }
    try {
      const archive = JSON.parse(localStorage.getItem(ARCHIVE_STORAGE_KEY) || '{}')
      const saved = [...(archive.books || []), ...(archive.catalogBooks || [])].find((item) => item.id === INITIAL_CONTENT_ID)
      // 古い版の写し（付箋の言葉が文のまま）は、いまの版の中身にしてから読む
      const book = window.MeguruLearningPages?.currentBuiltInBook ? window.MeguruLearningPages.currentBuiltInBook(saved) : saved
      if (!book) return PREVIEW_MODE || SCENE2_HANDOFF ? INITIAL_LEARNING_CONTENT : null
      const firstVolume = book.volumes?.find((volume) => volume.stage === 1)
      return {
        id: book.id,
        title: book.title,
        displayTitle: firstVolume?.displayTitle ?? book.title,
        summary: firstVolume?.keyPoint ?? book.summary,
        body: firstVolume?.body ?? (book.paragraphs || []).join('\n\n'),
        clozePhrases: firstVolume?.clozePhrases,
        videoTitle: book.videoTitle ?? book.title,
        videoUrl: book.videoUrl ?? '',
      }
    } catch {
      return PREVIEW_MODE || SCENE2_HANDOFF ? INITIAL_LEARNING_CONTENT : null
    }
  }

  const learningContent = resolveLearningContent()
  if (!PREVIEW_MODE && !SCENE2_HANDOFF && (progress.learningCompleted !== true || progress.contentId !== INITIAL_CONTENT_ID || !learningContent?.body?.trim())) {
    window.location.replace(((window.__SITE_ROOT__||'/')+'echo-archive/index.html?story-learning=1'))
    return
  }

  function stageIndexById(id) {
    return Math.max(0, STAGES.findIndex((item) => item.id === id))
  }

  function normalizedStageIndex() {
    let index = STAGES.findIndex((item) => item.id === progress.stage)
    if (index < 0) index = 0
    if (progress.pageReceived) index = Math.max(index, stageIndexById('s2'))
    if (progress.noteSaved) index = Math.max(index, stageIndexById('s3'))
    if (progress.bound) index = Math.max(index, stageIndexById('s5'))
    if (progress.dragonRevealStarted) index = Math.max(index, stageIndexById('s6'))
    if (progress.completed) index = stageIndexById('s6')
    return Math.min(index, STAGES.length - 1)
  }

  let stageIndex = normalizedStageIndex()
  const initialLineCount = STAGES[stageIndex].lines.length
  let lineIndex = progress.completed
    ? initialLineCount - 1
    : Math.max(0, Math.min(Number(progress.lineIndex) || 0, initialLineCount - 1))
  let advancing = false
  let transitioning = false
  let effectRunning = false
  let typeController = null
  let typing = false
  let openingPlayed = false
  let openingStage = 'idle'
  let openingTypeController = null
  let openingArrivalTimer = 0
  let openingGlowSoundPlayed = false
  let transitionFinished = false
  let bookCloseFinished = false
  let memoryEchoPlayed = false
  let memoryEchoFadeTimer = 0
  let awaitingDragonArrival = false
  let dragonArrivalReady = false
  let dragonArrivalTimer = 0

  function currentStage() {
    return STAGES[stageIndex]
  }

  function isLastLine() {
    return lineIndex === currentStage().lines.length - 1
  }

  function canAct() {
    return Boolean(currentStage().action) && isLastLine() && !typing && !transitioning && !effectRunning && !awaitingDragonArrival && !progress.completed
  }

  function hideMemoryEcho() {
    window.clearTimeout(memoryEchoFadeTimer)
    memoryEcho.setAttribute('aria-hidden', 'true')
    if (memoryEcho.hidden) {
      scene.dataset.memoryEcho = 'false'
      document.documentElement.dataset.memoryEcho = 'false'
      return
    }
    memoryEcho.classList.remove('is-active')
    memoryEcho.classList.add('is-leaving')
    memoryEchoFadeTimer = window.setTimeout(() => {
      memoryEcho.hidden = true
      memoryEcho.classList.remove('is-leaving')
      scene.dataset.memoryEcho = 'false'
      document.documentElement.dataset.memoryEcho = 'false'
    }, window.MeguruMotion.reduced() ? 0 : 240)
  }

  function showMemoryEcho() {
    window.clearTimeout(memoryEchoFadeTimer)
    memoryEcho.hidden = false
    memoryEcho.setAttribute('aria-hidden', 'false')
    memoryEcho.classList.remove('is-leaving', 'is-active')
    void memoryEcho.offsetWidth
    memoryEcho.classList.add('is-active')
    scene.dataset.memoryEcho = 'true'
    document.documentElement.dataset.memoryEcho = 'true'
    // 砂嵐ではなく、記憶の光が静かに開く音に合わせる。
    window.MeguruStory.playGlowReveal()
    memoryEchoText.textContent = '学べば、生きる。'
    // 自動では閉じず、回想の「次へ」で次のセリフへ進むまで保持する。
  }

  function isClosedBookReveal() {
    return currentStage().id === 's5'
  }

  let bookRiseTimer = 0
  function startBookRise() {
    window.clearTimeout(bookRiseTimer)
    bookRiseLight.hidden = false
    for (const element of [openBookLayer, bookRiseLight]) {
      element.classList.remove('is-rising')
      void element.offsetWidth
      element.classList.add('is-rising')
    }
    window.MeguruStory.playBookRise?.()
    const reduced = window.MeguruMotion.reduced()
    // 浮かび上がりきったら、そのまま宙でゆれる動きに引き継ぐ（光は少し遅れて消える）
    bookRiseTimer = window.setTimeout(() => {
      openBookLayer.classList.remove('is-rising')
      bookRiseTimer = window.setTimeout(() => {
        bookRiseLight.classList.remove('is-rising')
        bookRiseLight.hidden = true
      }, reduced ? 0 : 1200)
    }, reduced ? 900 : 2200)
  }
  function stopBookRise() {
    window.clearTimeout(bookRiseTimer)
    openBookLayer.classList.remove('is-rising')
    bookRiseLight.classList.remove('is-rising')
    bookRiseLight.hidden = true
  }

  function syncLineVisuals() {
    const current = currentStage()
    const closedBookReveal = isClosedBookReveal()
    bookLayer.hidden = !(current.book || closedBookReveal)
    bookLayer.dataset.pose = closedBookReveal ? 'reveal' : 'desk'
    openBookLayer.hidden = !current.openBook || closedBookReveal
    bindingGlow.classList.toggle('is-closed-book', closedBookReveal)
    sceneImage.alt = closedBookReveal
      ? '羽と金の装丁の閉じた本が、金色の光をまとって浮かんでいる'
      : current.alt
    if (closedBookReveal) {
      pageLayer.hidden = true
      pageAura.hidden = true
    }
    window.requestAnimationFrame(layoutImageControls)
  }

  // 1行に収まらない狭い画面（幅360px以下の端末など）では、「セリフ／が」のような
  // 泣き別れを避けて、意味の切れ目で3行に組み直す。広い画面では元の2行のまま。
  const NARROW_LINE_BREAKS = Object.freeze({
    'さっき本に書いていたあのセリフが\n頭に思い浮かんだ。': 'さっき本に書いていた\nあのセリフが\n頭に思い浮かんだ。',
  })

  function lineForWidth(text) {
    const narrowText = NARROW_LINE_BREAKS[text]
    if (!narrowText) return text
    const available = narrationText.clientWidth
    if (!available) return text
    const probe = document.createElement('span')
    probe.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;white-space:pre;pointer-events:none'
    probe.textContent = text.split('\n').reduce((longest, part) => (Array.from(part).length > Array.from(longest).length ? part : longest), '')
    narrationText.appendChild(probe)
    const fits = probe.getBoundingClientRect().width <= available
    probe.remove()
    return fits ? text : narrowText
  }

  function startTypewriter(text) {
    typeController?.cancel()
    syncLineVisuals()
    narrationText.classList.toggle('is-highlighted-line', currentStage().id === 's3' && lineIndex === 1)
    narrationText.classList.toggle('is-book-quote', currentStage().id === 's3' && lineIndex === 1)
    const memoryLine = currentStage().id === 's3' && (lineIndex === 1 || lineIndex === 2)
    if (memoryLine && !memoryEchoPlayed) {
      memoryEchoPlayed = true
      showMemoryEcho()
    } else if (!memoryLine) {
      hideMemoryEcho()
    }
    typing = true
    updateControls()
    // 回想中も、地の文は通常の緑のパネルで1文字ずつ表示する。
    typeController = window.MeguruStory.typeText(narrationText, lineForWidth(text), {
      onComplete: () => {
        typing = false
        typeController = null
        updateControls()
      },
    })
  }

  function updateControls() {
    const current = currentStage()
    const lastLine = isLastLine()
    const editorOpen = Boolean(current.editor)
    const actionReady = canAct()

    narration.disabled = typing || awaitingDragonArrival || transitioning || effectRunning || editorOpen || progress.completed || (lastLine && Boolean(current.action))
    nextLabel.hidden = typing || awaitingDragonArrival || transitioning || effectRunning || editorOpen || (lastLine && Boolean(current.action))
    nextLabel.textContent = '次へ'
    narration.setAttribute('aria-label', '次のセリフを表示する')

    actionButton.textContent = current.action || ''
    actionButton.hidden = !lastLine || !current.action || editorOpen || typing
    actionButton.disabled = !actionReady

    const showHotspot = actionReady && Boolean(current.hotspot)
    objectHotspot.hidden = !showHotspot
    objectHotspot.disabled = !showHotspot
    objectHotspot.tabIndex = showHotspot ? 0 : -1
    objectHotspot.setAttribute('aria-hidden', String(!showHotspot))
    objectHotspot.setAttribute('aria-label', current.hotspot?.label || current.action || '')
    // 最後のエコーは全身を操作領域にしつつ、光る輪だけは胸元の目印程度の大きさにする。
    objectHotspot.dataset.signifierSize = current.id === 's6' ? '96' : ''

    dragonArrivalTap.hidden = !awaitingDragonArrival
    dragonArrivalTap.disabled = !awaitingDragonArrival || !dragonArrivalReady
    dragonArrivalTap.tabIndex = awaitingDragonArrival && dragonArrivalReady ? 0 : -1
    dragonArrivalTap.classList.toggle('is-ready', awaitingDragonArrival && dragonArrivalReady)

    scene.dataset.stage = current.id
    scene.dataset.dragon = String(Boolean(current.dragon))
    scene.dataset.preview = String(PREVIEW_MODE)
    scene.dataset.line = String(lineIndex + 1)
    scene.dataset.actionReady = String(actionReady)
    scene.dataset.transitioning = String(transitioning)
    scene.dataset.awaitingDragon = String(awaitingDragonArrival)
    scene.dataset.dragonArrivalReady = String(dragonArrivalReady)
    scene.dataset.effectRunning = String(effectRunning)
    scene.dataset.typing = String(typing)
    scene.dataset.pageReceived = String(progress.pageReceived === true)
    scene.dataset.noteSaved = String(progress.noteSaved === true)
    scene.dataset.bound = String(progress.bound === true)
    scene.dataset.dragonRevealStarted = String(progress.dragonRevealStarted === true)
    scene.dataset.completed = String(progress.completed === true)
  }

  function prepareDragonArrival() {
    window.clearTimeout(dragonArrivalTimer)
    typeController?.cancel()
    typing = false
    awaitingDragonArrival = true
    dragonArrivalReady = false
    pageEditor.hidden = true
    scene.inert = false
    narrationText.textContent = ''
    dragonLayer.classList.remove('is-arriving')
    updateControls()
    window.requestAnimationFrame(layoutImageControls)

    if (window.MeguruMotion.reduced()) {
      dragonArrivalReady = true
      updateControls()
      return
    }

    void dragonLayer.offsetWidth
    layoutImageControls()
    dragonLayer.classList.add('is-arriving')
    dragonLayer.style.visibility = 'visible'
    // 動画のフェードと重なる180msを含め、ディゾルブ完了後にタップを受け付ける。
    dragonArrivalTimer = window.setTimeout(() => {
      if (!awaitingDragonArrival) return
      dragonArrivalReady = true
      updateControls()
    }, 1500)
  }

  function confirmDragonArrival() {
    if (!awaitingDragonArrival || !dragonArrivalReady) return
    window.clearTimeout(dragonArrivalTimer)
    awaitingDragonArrival = false
    dragonArrivalReady = false
    dragonLayer.classList.remove('is-arriving')
    writeProgress({ dragonArrivalConfirmed: true })
    startTypewriter(currentStage().lines[lineIndex])
  }

  function getImageTransform() {
    const width = visualStage.clientWidth
    const height = visualStage.clientHeight
    if (!width || !height) return null
    const imageWidth = sceneImage.naturalWidth || 1200
    const imageHeight = sceneImage.naturalHeight || 1600
    const scale = Math.max(width / imageWidth, height / imageHeight)
    if (currentStage().dragon) {
      return window.MeguruSceneLayout.fit({
        width,
        height,
        imageWidth,
        imageHeight,
        positionY: 0.9,
        rects: [DRAGON_RECT],
        enabled: width >= 900 || width / height >= 1.2,
      })
    }
    return {
      scale,
      left: (width - imageWidth * scale) * IMAGE_OBJECT_POSITION.x,
      top: (height - imageHeight * scale) * IMAGE_OBJECT_POSITION.y,
    }
  }

  function getPlacementTransform() {
    const base = getImageTransform()
    if (!base) return null
    const width = visualStage.clientWidth
    const height = visualStage.clientHeight
    const stageId = currentStage().id
    if ((stageId !== 's4' && stageId !== 's5') || width < 900 || width < height) return base

    // PCの横長画面では、開いた本と浮かぶページを一つの構図として画面内に収める。
    // 地の文の手前まで使える高さを残し、関連する光と操作領域も同じ変換を使う。
    const pageRect = STAGES[stageIndexById('s4')].page
    const groupLeft = Math.min(OPEN_BOOK_RECT.x, pageRect.x)
    const groupTop = Math.min(OPEN_BOOK_RECT.y, pageRect.y)
    const groupRight = Math.max(OPEN_BOOK_RECT.x + OPEN_BOOK_RECT.width, pageRect.x + pageRect.width)
    const groupBottom = Math.max(OPEN_BOOK_RECT.y + OPEN_BOOK_RECT.height, pageRect.y + pageRect.height)
    const groupWidth = groupRight - groupLeft
    const groupHeight = groupBottom - groupTop
    const topMargin = Math.max(22, height * 0.045)
    const bottomMargin = Math.max(148, height * 0.18)
    const availableHeight = Math.max(120, height - topMargin - bottomMargin)
    const maxWidth = Math.min(width * 0.68, 880)
    const fit = Math.min(1, maxWidth / (groupWidth * base.scale), availableHeight / (groupHeight * base.scale))
    const scale = base.scale * fit

    return {
      scale,
      left: (width - groupWidth * scale) / 2 - groupLeft * scale,
      top: topMargin - groupTop * scale,
    }
  }

  function placeRect(element, sourceRect, minimumSize = 0) {
    const transform = getPlacementTransform()
    if (!transform || !sourceRect) return
    const targetWidth = sourceRect.width * transform.scale
    const targetHeight = sourceRect.height * transform.scale
    const width = Math.max(minimumSize, targetWidth)
    const height = Math.max(minimumSize, targetHeight)
    element.style.left = `${transform.left + sourceRect.x * transform.scale + (targetWidth - width) / 2}px`
    element.style.top = `${transform.top + sourceRect.y * transform.scale + (targetHeight - height) / 2}px`
    element.style.width = `${width}px`
    element.style.height = `${height}px`
  }

  // 「本の様子が、おかしい。」までの閉じた本（s5）は、背景の机の位置ではなく、
  // 見えている画面（地の文の枠より上）の中央に大きく表示する。
  // まわりの光も、元と同じ比率（本の約1.5倍）で同じ中心に広げる。
  function placeCentered(element, centerX, centerY, size) {
    element.style.left = `${centerX - size / 2}px`
    element.style.top = `${centerY - size / 2}px`
    element.style.width = `${size}px`
    element.style.height = `${size}px`
  }

  function placeClosedBookReveal() {
    const width = visualStage.clientWidth
    const height = visualStage.clientHeight
    if (!width || !height) return
    const stageBox = visualStage.getBoundingClientRect()
    const panelBox = (narration.closest('.story-panel') || narration).getBoundingClientRect()
    // 地の文の枠は、セリフの行数で上端が動く。行ごとに本が動かないよう、
    // 動かない枠の下端から、2行分の枠の高さ（約100px）を引いた位置までを使う。
    const captionReserve = Math.min(100, height * 0.2)
    const panelBeside = panelBox.height > 0
      && (panelBox.left >= stageBox.right - 1 || panelBox.right <= stageBox.left + 1)
    const panelBottom = panelBox.height > 0
      ? Math.min(height, Math.max(height * 0.5, panelBox.bottom - stageBox.top))
      : height
    const bottom = panelBeside ? height : panelBottom - captionReserve
    // 上は「すみかにもどる」の下から使う。
    const top = Math.min(Math.max(56, height * 0.07), bottom * 0.25)
    const availableHeight = bottom - top
    const size = Math.max(120, Math.min(width * 0.62, availableHeight * 0.72, 520))
    const centerX = width / 2
    const centerY = top + availableHeight / 2
    placeCentered(bookLayer, centerX, centerY, size)
    placeCentered(bindingGlow, centerX, centerY, size * CLOSED_BOOK_REVEAL_GLOW_RATIO)
  }

  function layoutImageControls() {
    const current = currentStage()
    const closedBookReveal = isClosedBookReveal()
    const pageRect = current.page || (current.id === 's5' ? STAGES[stageIndexById('s4')].page : null)
    if (pageRect) placeRect(pageLayer, pageRect)
    placeRect(pageAura, current.aura)
    placeRect(pageGlow, current.pageGlow)
    placeRect(bookGlow, current.bookGlow)
    if (closedBookReveal) {
      placeClosedBookReveal()
    } else {
      placeRect(bindingGlow, current.bindingGlow)
      if (current.book) placeRect(bookLayer, CLOSED_BOOK_RECT)
    }
    if (current.openBook) placeRect(openBookLayer, OPEN_BOOK_RECT)
    if (!bookRiseLight.hidden) placeRect(bookRiseLight, BOOK_RISE_LIGHT_RECT)
    if (current.hotspot) placeRect(objectHotspot, current.hotspot, 44)
    if (current.dragon) {
      placeRect(dragonLayer, DRAGON_RECT)
      placeRect(dragonEmblem, DRAGON_EMBLEM_RECT)
    }
  }

  function populatePageEditor() {
    pageTitleText.textContent = learningContent.displayTitle || learningContent.title
    window.MeguruLearningPages.renderClozeBody(pageBody, learningContent.body, 1, learningContent.clozePhrases)
  }

  function renderInsightEditor() {
    const existing = String(progress.noteDraft || '').trim()
    insightError.textContent = ''
    insightInput.value = progress.noteDraft || ''
    insightInput.hidden = true
    savedInsight.hidden = true
    savedInsight.textContent = existing
  }

  function finishOpening() {
    if (openingStage === 'done') return
    window.clearTimeout(openingArrivalTimer)
    openingTypeController?.cancel()
    openingTypeController = null
    openingStage = 'done'
    openingNarration.disabled = true
    openingNext.hidden = true
    if (currentStage().id === 's1' && lineIndex === 0) {
      // 冒頭で読んだ「学び終えると……」を本編でも重複させない。
      lineIndex = 1
      writeProgress({ stage: 's1', lineIndex: 1 })
    }
    transitioning = false
    renderStage()
    opening.classList.add('is-leaving')
    window.setTimeout(() => {
      opening.hidden = true
      opening.classList.remove('is-leaving')
      opening.setAttribute('aria-hidden', 'true')
      scene.dataset.opening = 'false'
    }, window.MeguruMotion.reduced() ? 0 : 400)
  }

  function advanceOpening() {
    if (openingStage === 'awaiting-click') {
      openingStage = 'reading'
      openingNext.hidden = true
      openingNarration.disabled = true
      if (!openingGlowSoundPlayed) {
        openingGlowSoundPlayed = window.MeguruStory.playGlowReveal()
      }
      openingTypeController = window.MeguruStory.typeText(openingText, currentStage().lines[0], {
        onComplete: () => {
          openingTypeController = null
          openingStage = 'read'
          openingNarration.disabled = false
          openingNext.hidden = false
        },
      })
      return
    }
    if (openingStage === 'read') finishOpening()
  }

  function layoutOpening() {
    const width = opening.clientWidth
    const height = opening.clientHeight
    if (!width || !height) return
    const imageWidth = openingBackground.naturalWidth || 1671
    const imageHeight = openingBackground.naturalHeight || 941
    const scale = Math.max(width / imageWidth, height / imageHeight)
    const imageLeft = (width - imageWidth * scale) * 0.22
    const imageTop = (height - imageHeight * scale) * 0.5
    // 机の左寄りの天板上に、ページの下端が乗る位置を背景座標で指定する。
    const anchorX = 580
    const anchorY = 665
    const mobile = width < 640
    const pageWidth = mobile
      ? Math.min(150, Math.max(124, width * 0.34))
      : Math.min(210, Math.max(104, width * 0.18))
    const pageLeft = mobile ? width / 2 : imageLeft + anchorX * scale
    const pageTop = mobile
      ? Math.min(height * 0.66, imageTop + anchorY * scale)
      : imageTop + anchorY * scale
    openingPage.style.width = `${pageWidth}px`
    openingPage.style.left = `${pageLeft}px`
    openingPage.style.top = `${pageTop}px`
  }

  function playOpening() {
    openingPlayed = true
    openingStage = 'arriving'
    transitioning = true
    scene.dataset.opening = 'true'
    narrationText.textContent = ''
    openingText.textContent = ''
    openingNext.hidden = true
    openingNarration.disabled = true
    openingPage.classList.remove('is-glowing')
    openingMonitor.hidden = true
    opening.classList.remove('is-leaving')
    opening.hidden = false
    opening.setAttribute('aria-hidden', 'false')
    updateControls()
    layoutImageControls()
    layoutOpening()
    openingGlowSoundPlayed = window.MeguruStory.playGlowReveal()

    const ready = () => {
      openingStage = 'awaiting-click'
      openingPage.classList.add('is-glowing')
      if (window.MeguruMotion.reduced()) openingMonitor.hidden = true
      openingNarration.disabled = false
      openingNext.hidden = false
    }
    if (window.MeguruMotion.reduced()) ready()
    else openingArrivalTimer = window.setTimeout(ready, 2000)
  }

  function renderStage() {
    const current = currentStage()
    window.clearTimeout(dragonArrivalTimer)
    awaitingDragonArrival = false
    dragonArrivalReady = false
    dragonLayer.classList.remove('is-arriving')
    sceneImage.src = current.image
    sceneImage.alt = current.alt

    bookLayer.src = ASSETS.book
    bookLayer.hidden = !current.book
    bookLayer.dataset.pose = 'desk'
    openBookLayer.hidden = !current.openBook
    openBookLayer.dataset.smudged = 'false'
    // 本が浮かび上がる場面（s4）では、本を宙に浮かせたままにする。最初のセリフで、下から光とともに浮かび上がる。
    openBookLayer.classList.toggle('is-afloat', current.id === 's4')
    if (current.id === 's4' && lineIndex === 0) startBookRise()
    else stopBookRise()

    pageLayer.hidden = !current.page
    pageLayer.classList.toggle('is-floating', Boolean(current.floating))
    pageAura.hidden = !current.aura
    pageGlow.hidden = !current.pageGlow
    bookGlow.hidden = !current.bookGlow
    bindingGlow.hidden = !current.bindingGlow
    dragonLayer.hidden = !current.dragon
    // 初回の出現時は、原寸の画像が配置前に見えてしまわないよう、レイアウト確定まで隠す。
    dragonLayer.style.visibility = current.dragon && current.id === 's6' && lineIndex === 0 && !progress.dragonArrivalConfirmed ? 'hidden' : 'visible'
    dragonEmblem.hidden = true

    if (!openingPlayed && current.id === 's1' && lineIndex === 0) {
      playOpening()
      return
    }

    if (current.id === 's6' && lineIndex === 0 && !progress.dragonArrivalConfirmed) {
      prepareDragonArrival()
      return
    }

    pageEditor.hidden = !current.editor
    scene.inert = Boolean(current.editor)
    if (current.editor) {
      typeController?.cancel()
      typing = false
      narrationText.textContent = current.lines[lineIndex]
      renderInsightEditor()
      updateControls()
    } else {
      startTypewriter(current.lines[lineIndex])
    }
    window.requestAnimationFrame(layoutImageControls)
  }

  function goToStage(nextIndex, onReady = null) {
    if (transitioning || progress.completed) return
    typeController?.cancel()
    typing = false
    transitioning = true
    updateControls()
    visualStage.classList.add('is-changing')
    const reducedMotion = window.MeguruMotion.reduced()
    const duration = reducedMotion ? 0 : 180

    window.setTimeout(() => {
      stageIndex = nextIndex
      lineIndex = 0
      const patch = { stage: currentStage().id, lineIndex: 0 }
      if (currentStage().id === 's6' && !progress.dragonRevealStarted) {
        patch.dragonRevealStarted = true
        patch.dragonRevealStartedAt = new Date().toISOString()
      }
      writeProgress(patch)
      renderStage()
      window.requestAnimationFrame(() => visualStage.classList.remove('is-changing'))
      window.setTimeout(() => {
        transitioning = false
        updateControls()
        layoutImageControls()
        if (currentStage().editor) {
          pageTitle.tabIndex = -1
          pageTitle.focus({ preventScroll: true })
        }
        onReady?.()
      }, duration)
    }, duration)
  }

  function receivePage() {
    if (!canAct() || currentStage().id !== 's1') return
    if (!progress.pageReceived) {
      writeProgress({
        pageReceived: true,
        pageId: `learning-page-${INITIAL_CONTENT_ID}`,
        pageReceivedAt: new Date().toISOString(),
      })
    }
    goToStage(stageIndexById('s2'))
  }

  function saveInsightAndContinue() {
    if (transitioning || currentStage().id !== 's2') return
    const note = String(progress.noteDraft || '').trim()
    transitioning = true
    writeProgress({ noteDraft: note, noteSaved: true, noteSavedAt: new Date().toISOString() })
    pageEditor.hidden = true
    scene.inert = false
    transitioning = false
    goToStage(stageIndexById('s3'))
  }

  function startBookCloseVideo() {
    bookCloseVideo.play().catch(() => {
      bookCloseErrorText.textContent = '自動再生できませんでした。「動画を再生する」をタップするか、このまま進んでください。'
      bookCloseError.hidden = false
    })
  }

  function finishBookCloseTransition() {
    if (bookCloseFinished) return
    bookCloseFinished = true
    bookCloseVideo.pause()
    bookCloseError.hidden = true
    scene.dataset.bookCloseTransition = 'complete'
    bookCloseOverlay.classList.add('is-finished')
    transitioning = false
    effectRunning = false
    // 映像の最終フレームから、閉じた本の場面へ進める。
    runBinding()
    window.setTimeout(() => {
      bookCloseOverlay.hidden = true
      bookCloseOverlay.classList.remove('is-finished')
    }, window.MeguruMotion.reduced() ? 0 : 240)
  }

  function playBookCloseTransition() {
    if (bookCloseFinished || transitioning || effectRunning) return
    transitioning = true
    effectRunning = true
    bookCloseError.hidden = true
    bookCloseOverlay.hidden = false
    scene.dataset.bookCloseTransition = 'playing'
    try {
      const saved = JSON.parse(localStorage.getItem('meguru-echo-prototype-v1') || '{}')
      bookCloseVideo.muted = saved.soundOn === false
    } catch {
      bookCloseVideo.muted = false
    }
    bookCloseVideo.currentTime = 0
    updateControls()
    bookCloseVideo.focus({ preventScroll: true })
    startBookCloseVideo()
  }

  function startBinding() {
    if (!canAct() || currentStage().id !== 's4' || progress.bound || !progress.pageReceived) return
    if (!bookCloseFinished) {
      playBookCloseTransition()
      return
    }
    runBinding()
  }

  function runBinding() {
    if (!canAct() || currentStage().id !== 's4' || progress.bound || !progress.pageReceived) return
    stageIndex = stageIndexById('s5')
    lineIndex = 0
    writeProgress({
      stage: 's5', lineIndex: 0,
      bound: true,
      boundAt: new Date().toISOString(),
      boundNote: String(progress.noteDraft || '').trim(),
    })
    window.MeguruStory.playPaper()
    narrationText.textContent = ''
    pageAura.hidden = true
    pageGlow.hidden = true
    bookGlow.hidden = true
    pageLayer.hidden = true
    pageLayer.classList.remove('is-floating')
    bindingGlow.hidden = false
    effectRunning = false
    transitioning = false
    startTypewriter(currentStage().lines[0])
  }

  function completeScene3() {
    if (!canAct() || currentStage().id !== 's6' || progress.completed) return
    const completedAt = new Date().toISOString()
    const next = { ...progress, completed: true, completedAt, nextSceneReady: true, updatedAt: completedAt }
    if (!PREVIEW_MODE) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
        if (saved.completed !== true || saved.nextSceneReady !== true) throw new Error('verify')
      } catch {
        actionError.textContent = '物語を保存できませんでした。このページのまま、もう一度お試しください。'
        return
      }
    }
    progress = next
    actionError.textContent = ''
    updateControls()

    // 本編も個別再生もシーン4へ自動遷移せず、机の学習案内を示したすみかへ戻る。
    // 個別再生では完了状態を保存せず、復帰を示すURLだけを渡す。
    scene.dataset.leaving = 'true'
    window.setTimeout(() => {
      window.location.replace((window.__SITE_ROOT__||'/')+'?from=scene3')
    }, window.MeguruMotion.reduced() ? 0 : 180)
  }

  function performAction() {
    if (!canAct()) return
    const id = currentStage().id
    if (id === 's1') receivePage()
    else if (id === 's3') goToStage(stageIndexById('s4'))
    else if (id === 's4') startBinding()
    else if (id === 's6') completeScene3()
  }

  function finishDragonTransition() {
    if (transitionFinished) return
    transitionFinished = true
    transitionVideo.pause()
    window.MeguruStory.restartBgmFromStart()
    transitionError.hidden = true
    scene.dataset.videoTransition = 'complete'
    effectRunning = false
    transitioning = false
    transitionOverlay.classList.remove('is-finished')
    goToStage(stageIndexById('s6'), () => {
      // 次の場面の描画が完了するまで、動画の最終フレームを保持する。
      transitionOverlay.classList.add('is-finished')
      window.setTimeout(() => {
        transitionOverlay.hidden = true
        transitionOverlay.classList.remove('is-finished')
      }, window.MeguruMotion.reduced() ? 0 : 240)
    })
  }

  function startDragonVideo() {
    transitionVideo.play().catch(() => {
      transitionErrorText.textContent = '自動再生できませんでした。「動画を再生する」をタップするか、このまま進んでください。'
      transitionError.hidden = false
    })
  }

  function playDragonTransition() {
    if (transitioning || effectRunning) return
    transitionFinished = false
    window.MeguruStory.stopBgm(0)
    transitioning = true
    effectRunning = true
    transitionError.hidden = true
    transitionOverlay.hidden = false
    transitionOverlay.classList.add('is-fading-in')
    scene.dataset.videoTransition = 'playing'
    try {
      const saved = JSON.parse(localStorage.getItem('meguru-echo-prototype-v1') || '{}')
      transitionVideo.muted = saved.soundOn === false
    } catch {
      transitionVideo.muted = false
    }
    transitionVideo.currentTime = 0
    updateControls()
    transitionVideo.focus({ preventScroll: true })
    window.setTimeout(() => {
      transitionOverlay.classList.remove('is-fading-in')
      startDragonVideo()
    }, window.MeguruMotion.reduced() ? 0 : 650)
  }

  function advanceNarration() {
    if (awaitingDragonArrival || transitioning || effectRunning || progress.completed || currentStage().editor) return
    if (advancing) return
    if (!isLastLine()) {
      advancing = true
      lineIndex += 1
      writeProgress({ stage: currentStage().id, lineIndex })
      startTypewriter(currentStage().lines[lineIndex])
      window.setTimeout(() => { advancing = false }, 180)
      return
    }
    if (currentStage().id === 's5') playDragonTransition()
  }

  insightInput.addEventListener('input', () => {
    insightError.textContent = ''
    writeProgress({ noteDraft: insightInput.value })
  })
  saveInsight.addEventListener('click', saveInsightAndContinue)
  transitionPlay.addEventListener('click', startDragonVideo)
  transitionVideo.addEventListener('play', () => { transitionError.hidden = true })
  transitionVideo.addEventListener('ended', finishDragonTransition)
  transitionVideo.addEventListener('error', () => {
    transitionErrorText.textContent = '映像を再生できませんでした。このままドラゴンへ進めます。'
    transitionError.hidden = false
  })
  transitionContinue.addEventListener('click', finishDragonTransition)
  bookClosePlay.addEventListener('click', startBookCloseVideo)
  bookCloseVideo.addEventListener('play', () => { bookCloseError.hidden = true })
  bookCloseVideo.addEventListener('ended', finishBookCloseTransition)
  bookCloseVideo.addEventListener('error', () => {
    bookCloseErrorText.textContent = '映像を再生できませんでした。このまま進めます。'
    bookCloseError.hidden = false
  })
  bookCloseContinue.addEventListener('click', finishBookCloseTransition)
  openingNarration.addEventListener('click', advanceOpening)
  narration.addEventListener('click', advanceNarration)
  dragonArrivalTap.addEventListener('click', confirmDragonArrival)
  actionButton.addEventListener('click', performAction)
  objectHotspot.addEventListener('click', performAction)
  sceneImage.addEventListener('load', layoutImageControls)
  window.addEventListener('resize', layoutImageControls, { passive: true })
  window.addEventListener('orientationchange', layoutImageControls, { passive: true })
  openingBackground.addEventListener('load', layoutOpening)
  window.addEventListener('resize', layoutOpening, { passive: true })
  window.addEventListener('orientationchange', layoutOpening, { passive: true })

  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(layoutImageControls)
    observer.observe(visualStage)
  }

  for (const source of [ASSETS.openBookImage, ASSETS.deskEmpty, ASSETS.dragon]) {
    const preload = new Image()
    preload.src = source
  }

  visualStage.appendChild(memoryEcho)
  window.MeguruStory.registerBgm('./assets/scene3-bgm.mp3')
  window.MeguruStory.bindClickSound(document)
  populatePageEditor()
  renderStage()
})()
