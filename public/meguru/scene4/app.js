(() => {
  'use strict'

  const STORAGE_KEY = 'meguru-scene4-progress-v1'
  const SCENE3_STORAGE_KEY = 'meguru-scene3-progress-v1'
  const ARCHIVE_STORAGE_KEY = 'meguru-echo-archive-v1'
  const MAIN_STORAGE_KEY = 'meguru-echo-prototype-v1'
  const INITIAL_BOOK_ID = 'ECHO-V1201818908-01'
  const NEXT_TASK_ID = 'ECHO-V1201818908-01-V02'
  const PAGE_ID = `learning-page-${NEXT_TASK_ID}`
  const PREVIEW_MODE = new URLSearchParams(window.location.search).get('preview') === '1'

  const ASSETS = Object.freeze({
    deskEmpty: ((window.__SITE_ROOT__||'/')+'meguru/assets/morning-garden.webp'),
    deskWithMonitor: ((window.__SITE_ROOT__||'/')+'meguru/assets/wall-emblem-monitor.webp'),
    weakDragon: '../scene3/assets/dragon-weak.webp',
    recoveredDragon: './assets/dragon-recovered.webp',
    book: '../scene2/assets/learning-book-ground.png',
    page: '../scene3/assets/learning-page.webp',
  })
  const WEAK_DRAGON_RECT = Object.freeze({ x: 170, y: 900, width: 680, height: 478 })
  const RECOVERED_DRAGON_RECT = Object.freeze({ x: 200, y: 900, width: 620, height: 503 })
  const WEAK_DRAGON_EMBLEM_RECT = Object.freeze({ x: 510, y: 1194, width: 85, height: 85 })
  const RECOVERED_DRAGON_EMBLEM_RECT = Object.freeze({ x: 510, y: 1209, width: 90, height: 90 })
  const BOOK_RECT = Object.freeze({ x: 452, y: 650, width: 295, height: 400 })

  // 全動画共通の仮教材。個別設定までは初級ページを再学習に使う。
  const DEFAULT_BOOK = window.MeguruLearningPages.cloneDefaultBook()
  const FIRST_PAGE = DEFAULT_BOOK.volumes.find((volume) => volume.stage === 1)
  const NEXT_CONTENT = Object.freeze({
    id: NEXT_TASK_ID,
    title: DEFAULT_BOOK.title,
    displayTitle: FIRST_PAGE.displayTitle,
    summary: FIRST_PAGE.keyPoint,
    body: FIRST_PAGE.body,
    clozePhrases: FIRST_PAGE.clozePhrases,
    videoTitle: DEFAULT_BOOK.videoTitle,
    videoUrl: 'https://vimeo.com/1247914285/12bb5e3da8?share=copy&fl=sv&fe=ci',
  })

  const STAGES = Object.freeze([
    {
      id: 's1', dragon: 'weak', choices: true,
      alt: '机の前の草地で、弱ったドラゴンが横たわり、かすかに呼吸している',
      lines: ['ドラゴンは、草の上に体を預けている。', '胸が、ゆっくりと上下している。'],
    },
    {
      id: 's2', dragon: 'weak', reaction: true, action: 'そばに戻る',
      alt: '弱ったドラゴンが、触れ合いにわずかな反応を返している',
      lines: [],
    },
    {
      id: 's3', image: ASSETS.deskWithMonitor, positionX: 0.42, positionY: 0.5,
      dragon: 'weak', memoryLine: true, action: '机を調べる',
      alt: 'モニターが置かれた机の前に弱ったドラゴンが横たわり、壁の紋章が淡く光っている',
      lines: ['ページを綴ったあと、本はこの姿になった。', '机のしるしが、同じように淡く光っている。'],
      hotspot: { x: 600, y: 400, width: 240, height: 180, label: '机を調べる' },
    },
    {
      id: 's4', dragon: 'weak', taskTitle: true, action: '次の学びのページを開く',
      alt: 'ドラゴンのいる庭の学習机に、まだ読んでいない学びのページが残されている',
      lines: ['机には、まだ読んでいない「学びのページ」が残されている。'],
    },
    {
      id: 's5', dragon: 'weak', action: '学びのページを確認する',
      alt: '机の前の草地で、弱ったドラゴンが横たわっている',
      lines: ['初級の「学びのページ」が、エコーの本に加わりました。'],
    },
    {
      id: 's6', editor: true, alt: '新しい学びのページを手前に表示している',
      lines: ['この「学びのページ」を確認したら、このまま進めます。'],
    },
    {
      id: 's7', dragon: 'weak', action: 'エコーの様子を見る',
      alt: '新しいページと草地のドラゴンの胸元が、同じリズムで光っている',
      lines: ['ページの光に、ドラゴンが反応している。'],
      page: { x: 650, y: 250, width: 260, height: 346 },
      pageGlow: { x: 710, y: 250, width: 140, height: 130 },
      dragonGlow: { x: 110, y: 840, width: 800, height: 600 }, floating: true,
    },
    {
      id: 's8', book: true, action: 'エコーの本を開く', actionLine: 0,
      alt: 'ドラゴンと同じ存在の本が草地に置かれ、自動で綴じられたページが上に浮かんでいる',
      lines: ['ドラゴンの姿が、また本へと変わった。', 'ページはすでに、エコーの本に綴じられています。'],
      page: { x: 500, y: 380, width: 220, height: 293 },
      aura: { x: 440, y: 320, width: 340, height: 390 },
      bindingGlow: { x: 360, y: 560, width: 480, height: 580 },
      hotspot: { x: 400, y: 600, width: 400, height: 500, label: 'エコーの本を開く' }, floating: true,
    },
    {
      id: 's8-reveal', dragon: 'weak', recoveryNarration: true,
      alt: '本から再び姿を現した、頭を上げたドラゴンが草地にいる',
      lines: ['またページが本の中に取り込まれた。', 'その後、本がまたドラゴンの姿になった。'],
    },
    {
      id: 's9', dragon: 'recovered',
      alt: 'ページを綴ったあと、ドラゴンが少し頭を上げ、目に力が戻っている',
      lines: [
        '今は顔を上げて、こちらを見ている。',
        'さっきより、呼吸が落ち着いているようだ。',
        '……ありがとう。',
        '少し、体を動かせるよ。',
        '君が「学びのページ」を与えてくれたおかげで、僕の力が戻ってきた。',
        '僕の名前は、エコー。',
      ],
    },
    {
      id: 's10', dragon: 'recovered', final: true,
      alt: '少し回復したドラゴンが、思い出せない出来事について静かに話している',
      lines: [
        'でも……ここへ来る前のことが、うまく思い出せない。',
        '君が「学びのページ」を与えてくれたおかげで、僕も元気になっているみたい。',
        'また体力が戻れば、何か思い出すかもしれない。',
        'だから、さっきみたいに、「学びのページ」を僕に与えてくれないかな？',
      ],
    },
  ])

  const scene = document.getElementById('scene')
  const visualStage = document.getElementById('visual-stage')
  const sceneImage = document.getElementById('scene-image')
  const narration = document.getElementById('narration')
  const narrationText = document.getElementById('narration-text')
  const nextLabel = document.getElementById('next-label')
  const speaker = document.getElementById('speaker')
  const actionButton = document.getElementById('action-button')
  const choiceGroup = document.getElementById('choice-group')
  const finalActions = document.getElementById('final-actions')
  const taskTitle = document.getElementById('task-title')
  const objectHotspot = document.getElementById('object-hotspot')
  const pageLayer = document.getElementById('page-layer')
  const pageAura = document.getElementById('page-aura')
  const pageGlow = document.getElementById('page-glow')
  const dragonGlow = document.getElementById('dragon-glow')
  const bindingGlow = document.getElementById('binding-glow')
  const dragonLayer = document.getElementById('dragon-layer')
  const recoveryLayer = document.getElementById('dragon-recovery-layer')
  const dragonEmblem = document.getElementById('dragon-emblem')
  const bookLayer = document.getElementById('book-layer')
  const deskMonitor = document.getElementById('desk-monitor')
  const memoryLine = document.getElementById('memory-line')
  const pageEditor = document.getElementById('page-editor')
  const pageTitle = document.getElementById('page-title')
  const pageTitleText = document.getElementById('page-title-text')
  const pageBody = document.getElementById('page-body')
  const insightInput = document.getElementById('insight-input')
  const savedInsight = document.getElementById('saved-insight')
  const insightError = document.getElementById('insight-error')
  const saveInsight = document.getElementById('save-insight')
  const nextLearning = document.getElementById('next-learning')
  const bookCloseOverlay = document.getElementById('book-close-transition')
  const bookCloseVideo = document.getElementById('book-close-video')
  const bookCloseError = document.getElementById('book-close-error')
  const bookCloseErrorText = document.getElementById('book-close-error-text')
  const bookClosePlay = document.getElementById('book-close-play')
  const bookCloseContinue = document.getElementById('book-close-continue')

  function readProgress() {
    try { return { ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') } } catch { return {} }
  }

  let progress = PREVIEW_MODE
    ? { version: 1, stage: 's6', lineIndex: 0, noteDraft: '', learningCompleted: true, pageReceived: true, noteSaved: false, vitality: 0 }
    : readProgress()

  function writeProgress(patch) {
    progress = { ...progress, ...patch, updatedAt: new Date().toISOString() }
    if (PREVIEW_MODE) return
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(progress)) } catch { /* 現在の画面は継続 */ }
  }

  // 初級ページは動画の学習完了時に獲得済み。旧保存データに不足していた獲得印を補い、
  // 本を開く操作だけが進行条件に阻まれて止まらないようにする。
  if (progress.learningCompleted === true && progress.pageReceived !== true) {
    writeProgress({
      pageReceived: true,
      pageId: PAGE_ID,
      pageReceivedAt: progress.learningCompletedAt || new Date().toISOString(),
    })
  }

  function resolveLearningContent() {
    // 物語の最初のページの写しなら、付箋の言葉はいまのもの（写したときの古い言葉のままにしない）
    if (progress.learningContent?.title && progress.learningContent?.body) {
      const content = progress.learningContent
      return content.body === FIRST_PAGE.body ? { ...content, clozePhrases: window.MeguruLearningPages.storyClozePhrases(1) } : content
    }
    try {
      const archive = JSON.parse(localStorage.getItem(ARCHIVE_STORAGE_KEY) || '{}')
      const saved = [...(archive.books || []), ...(archive.catalogBooks || [])].find((item) => item.id === INITIAL_BOOK_ID)
      // 古い版の写し（付箋の言葉が文のまま）は、いまの版の中身にしてから読む
      const book = window.MeguruLearningPages?.currentBuiltInBook ? window.MeguruLearningPages.currentBuiltInBook(saved) : saved
      const volume = book?.volumes?.find((item) => item.stage === 1)
      if (volume?.body) {
        return {
          id: NEXT_TASK_ID,
          title: book.title,
          displayTitle: volume.displayTitle ?? book.title,
          summary: volume.keyPoint,
          body: volume.body,
          clozePhrases: volume.clozePhrases,
          videoTitle: book.videoTitle ?? book.title,
          videoUrl: book.videoUrl ?? '',
        }
      }
    } catch { /* フォールバックを使用 */ }
    return NEXT_CONTENT
  }

  const learningContent = resolveLearningContent()
  if (!PREVIEW_MODE) {
    let previousComplete = false
    try {
      const previous = JSON.parse(localStorage.getItem(SCENE3_STORAGE_KEY) || '{}')
      previousComplete = previous.completed === true && previous.bound === true
    } catch { previousComplete = false }
    if (!previousComplete) {
      window.location.replace(((window.__SITE_ROOT__||'/')+'meguru/scene3/index.html'))
      return
    }
  }

  function stageIndexById(id) {
    return Math.max(0, STAGES.findIndex((item) => item.id === id))
  }

  function normalizedStageIndex() {
    let index = STAGES.findIndex((item) => item.id === progress.stage)
    // 新規再生と学習完了後の復帰は、初級ページの本文を開く場面から開始する。
    if (index < 0) index = stageIndexById('s6')
    if (progress.learningCompleted) index = Math.max(index, stageIndexById('s6'))
    if (progress.pageReceived) index = Math.max(index, stageIndexById('s6'))
    if (progress.noteSaved) index = Math.max(index, stageIndexById('s7'))
    if (progress.bound) index = Math.max(index, stageIndexById('s8'))
    if (progress.completed) index = stageIndexById('s10')
    // 旧保存データの獲得メッセージ場面も再生せず、本文画面へ移す。
    if (index === stageIndexById('s5')) index = stageIndexById('s6')
    return Math.min(index, STAGES.length - 1)
  }

  let stageIndex = normalizedStageIndex()
  const initialLineIndex = Number(progress.lineIndex)
  const lineIndexFloor = STAGES[stageIndex].id === 's9' ? -1 : 0
  let lineIndex = Math.max(lineIndexFloor, Math.min(Number.isFinite(initialLineIndex) ? initialLineIndex : 0, STAGES[stageIndex].lines.length - 1))
  if (progress.completed) lineIndex = STAGES[stageIndex].lines.length - 1
  if (progress.bound && STAGES[stageIndex].id === 's8') lineIndex = 1
  if (STAGES[stageIndex].id === 's2' && !progress.reaction) stageIndex = 0

  let advancing = false
  let transitioning = false
  let effectRunning = false
  let typeController = null
  let typing = false
  let leaving = false
  let bookCloseFinished = false
  let bookClosePlaybackTimer = 0
  let recoveryTimer = 0
  let bookRecoveryTimer = 0
  let scene4BgmStarted = false

  function startScene4BgmAfterRecoveryLine() {
    if (scene4BgmStarted) return
    scene4BgmStarted = true
    window.MeguruStory.registerBgm('./assets/scene4-bgm.mp3')
  }

  function currentStage() { return STAGES[stageIndex] }
  function currentLines() {
    if (currentStage().id === 's2') {
      return progress.reaction === 'voice'
        ? ['呼びかけると、ドラゴンがこちらを見た。', '声は返ってこない。']
        : ['そっと触れると、ドラゴンがわずかに目を細めた。', 'けれど、体を起こす力はまだなさそうだ。']
    }
    return currentStage().lines
  }
  function actionLine() { return currentStage().actionLine ?? currentLines().length - 1 }
  function isLastLine() { return lineIndex === currentLines().length - 1 }
  function canAct() {
    return Boolean(currentStage().action) && lineIndex === actionLine() && !typing && !transitioning && !effectRunning && !progress.completed && !(currentStage().id === 's8' && progress.bound)
  }
  function isSpeaking() {
    return currentStage().id === 's10' || (currentStage().id === 's9' && lineIndex >= 2)
  }

  function startTypewriter(text) {
    typeController?.cancel()
    typing = true
    updateControls()
    typeController = window.MeguruStory.typeText(narrationText, text, {
      onComplete: () => {
        typing = false
        typeController = null
        // 「ドラゴンが、ゆっくりと頭を上げた。」の場面に到達するまではBGMを開始しない。
        // 途中再開でs9の後半やs10に入った場合も、最初に表示した行の完了後に開始する。
        if (currentStage().id === 's9' || currentStage().id === 's10') startScene4BgmAfterRecoveryLine()
        if (currentStage().id === 's2' && isLastLine()) {
          showInteractionChoices()
          return
        }
        if (currentStage().id === 's8-reveal' && isLastLine()) {
          startRecoveryDissolve()
          return
        }
        updateControls()
      },
    })
  }

  function updateControls() {
    const current = currentStage()
    const lastLine = isLastLine()
    const onActionLine = lineIndex === actionLine()
    const actionReady = canAct()
    const choicesReady = Boolean(current.choices) && lastLine && !typing && !transitioning && !effectRunning
    const finalReady = Boolean(current.final) && lastLine && !typing && !transitioning && !effectRunning
    const editorOpen = Boolean(current.editor)
    const narrationOnly = current.id === 's5'
    const moveFocusToChoices = choicesReady && document.activeElement === narration

    narration.hidden = choicesReady
    narration.disabled = typing || transitioning || effectRunning || editorOpen || (!narrationOnly && onActionLine && current.action) || (lastLine && (current.choices || current.final || current.recoveryNarration))
    nextLabel.hidden = typing || transitioning || effectRunning || editorOpen || (!narrationOnly && onActionLine && current.action) || (lastLine && (current.choices || current.final || current.recoveryNarration))
    nextLabel.textContent = '次へ'
    narration.setAttribute('aria-label', '次のセリフを表示する')
    const dragonDialogue = isSpeaking()
    speaker.hidden = !dragonDialogue
    speaker.textContent = current.id === 's10' || (current.id === 's9' && lineIndex >= 5) ? 'エコー' : 'ドラゴン'
    scene.dataset.dragonDialogue = String(dragonDialogue)

    actionButton.textContent = current.action || ''
    actionButton.dataset.targetSelector = current.id === 's8' ? '#book-layer' : ''
    bookLayer.dataset.signifierSize = current.id === 's8' ? '160' : ''
    actionButton.hidden = narrationOnly || !current.action || !onActionLine || typing || transitioning || effectRunning || editorOpen || (current.id === 's8' && progress.bound)
    actionButton.disabled = !actionReady
    choiceGroup.hidden = !choicesReady
    finalActions.hidden = !finalReady
    for (const button of choiceGroup.querySelectorAll('button')) button.disabled = !choicesReady
    for (const button of finalActions.querySelectorAll('button')) button.disabled = !finalReady
    if (moveFocusToChoices) choiceGroup.querySelector('button')?.focus({ preventScroll: true })

    const showHotspot = actionReady && Boolean(current.hotspot)
    objectHotspot.hidden = !showHotspot
    objectHotspot.disabled = !showHotspot
    objectHotspot.tabIndex = showHotspot ? 0 : -1
    objectHotspot.setAttribute('aria-hidden', String(!showHotspot))
    objectHotspot.setAttribute('aria-label', current.hotspot?.label || current.action || '')

    taskTitle.hidden = !current.taskTitle
    taskTitle.textContent = current.taskTitle ? learningContent?.title || '' : ''

    scene.dataset.stage = current.id
    scene.dataset.preview = String(PREVIEW_MODE)
    scene.dataset.dragon = String(Boolean(current.dragon))
    scene.dataset.reaction = progress.reaction || ''
    scene.dataset.line = String(lineIndex + 1)
    scene.dataset.typing = String(typing)
    scene.dataset.transitioning = String(transitioning)
    scene.dataset.effectRunning = String(effectRunning)
    scene.dataset.actionReady = String(actionReady)
    scene.dataset.choicesVisible = String(choicesReady)
    scene.dataset.narrationOnly = String(narrationOnly)
    scene.dataset.pageReceived = String(progress.pageReceived === true)
    scene.dataset.noteSaved = String(progress.noteSaved === true)
    scene.dataset.bound = String(progress.bound === true)
    scene.dataset.vitalityApplied = String(progress.vitalityApplied === true)
    scene.dataset.completed = String(progress.completed === true)
  }

  function getImageTransform(rects = []) {
    const width = visualStage.clientWidth
    const height = visualStage.clientHeight
    if (!width || !height) return null
    const imageWidth = sceneImage.naturalWidth || 1200
    const imageHeight = sceneImage.naturalHeight || 1600
    return window.MeguruSceneLayout.fit({
      width,
      height,
      imageWidth,
      imageHeight,
      positionX: currentStage().positionX ?? 0.5,
      positionY: currentStage().positionY ?? (currentStage().dragon ? 0.9 : 0.4),
      rects,
      enabled: true,
      preserveWhenInside: width < 900 && width / height < 1.2,
      bottomMargin: width < 900 && width / height < 1.2 ? 160 : undefined,
    })
  }

  function placeRect(element, sourceRect, minimumSize = 0, layout = null) {
    const transform = layout || getImageTransform()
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

  function placeScreenRect(element, rect) {
    element.style.left = `${rect.left}px`
    element.style.top = `${rect.top}px`
    element.style.width = `${rect.width}px`
    element.style.height = `${rect.height}px`
  }

  function applyImageView(transform) {
    if (!transform || currentStage().id !== 's3' || transform.zoom === 1) {
      sceneImage.style.transform = 'none'
      return
    }
    // 机の背景と操作範囲が同じ拡大・移動量になるよう、必要な場面だけへ適用する。
    sceneImage.style.transformOrigin = '0 0'
    const offsetX = transform.left - transform.zoom * transform.baseLeft
    const offsetY = transform.top - transform.zoom * transform.baseTop
    sceneImage.style.transform = `translate(${offsetX}px, ${offsetY}px) scale(${transform.zoom})`
  }

  function layoutImageControls() {
    const current = currentStage()
    const width = visualStage.clientWidth
    const height = visualStage.clientHeight
    const wideView = width >= 900 || width / height >= 1.2
    const dragonRect = current.dragon === 'recovered' ? RECOVERED_DRAGON_RECT : WEAK_DRAGON_RECT
    const recoveryBook = current.id === 's8-reveal' && lineIndex === 0
    // ページはドラゴンの直上へ配置し、ドラゴンはシーン3と同じ基準で個別に配置する。
    const compactPage = Boolean(wideView && current.dragon && current.page)
    const pageRect = compactPage ? { ...current.page, y: dragonRect.y - current.page.height - 40 } : current.page
    const pageOffsetY = current.page ? pageRect.y - current.page.y : 0
    const shiftWithPage = (rect) => rect && pageOffsetY ? { ...rect, y: rect.y + pageOffsetY } : rect
    const hotspotRect = shiftWithPage(current.hotspot)
    const layoutRects = []
    if (pageRect) layoutRects.push(pageRect)
    if (current.book || recoveryBook) layoutRects.push(BOOK_RECT)
    if (hotspotRect) layoutRects.push(hotspotRect)
    const transform = getImageTransform(layoutRects)
    applyImageView(transform)

    if (pageRect) {
      placeRect(pageLayer, pageRect, 0, transform)
      if (transform) pageLayer.style.setProperty('--bind-y', `${(900 - (pageRect.y + pageRect.height / 2)) * transform.scale}px`)
    }
    placeRect(pageAura, shiftWithPage(current.aura), 0, transform)
    placeRect(pageGlow, shiftWithPage(current.pageGlow), 0, transform)
    placeRect(dragonGlow, current.dragonGlow, 0, transform)
    placeRect(bindingGlow, current.bindingGlow, 0, transform)
    if (hotspotRect) placeRect(objectHotspot, hotspotRect, 44, transform)
    if (current.dragon) {
      const screenRect = window.MeguruSceneLayout.dragonRect({
        width,
        height,
        aspectRatio: dragonLayer.naturalWidth && dragonLayer.naturalHeight
          ? dragonLayer.naturalWidth / dragonLayer.naturalHeight
          : dragonRect.width / dragonRect.height,
        enabled: wideView,
      })
      placeScreenRect(dragonLayer, screenRect)
      if (!recoveryLayer.hidden) {
        const recoveryRect = window.MeguruSceneLayout.dragonRect({
          width,
          height,
          aspectRatio: recoveryLayer.naturalWidth && recoveryLayer.naturalHeight
            ? recoveryLayer.naturalWidth / recoveryLayer.naturalHeight
            : RECOVERED_DRAGON_RECT.width / RECOVERED_DRAGON_RECT.height,
          enabled: wideView,
        })
        placeScreenRect(recoveryLayer, recoveryRect)
      }
      placeRect(dragonEmblem, current.dragon === 'recovered' ? RECOVERED_DRAGON_EMBLEM_RECT : WEAK_DRAGON_EMBLEM_RECT, 0, transform)
    }
    if (current.book || recoveryBook) window.MeguruSceneLayout.placeGroundBook(bookLayer, visualStage, document.querySelector('.story-panel'))
    bookLayer.style.visibility = bookLayer.hidden ? '' : 'visible'
  }

  function populatePageEditor() {
    if (!learningContent) return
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

  function renderStage() {
    const current = currentStage()
    const recoveryBook = current.id === 's8-reveal' && lineIndex === 0
    const recoveredReveal = current.id === 's8-reveal' && lineIndex === 1
    sceneImage.src = current.image || ASSETS.deskEmpty
    sceneImage.alt = current.alt
    sceneImage.style.objectPosition = current.positionX !== undefined || current.positionY !== undefined
      ? `${(current.positionX ?? 0.5) * 100}% ${(current.positionY ?? (current.dragon ? 0.9 : 0.4)) * 100}%`
      : ''
    dragonLayer.src = current.dragon === 'recovered' ? ASSETS.recoveredDragon : ASSETS.weakDragon
    dragonLayer.hidden = recoveryBook || !current.dragon || recoveredReveal
    dragonLayer.classList.remove('is-recovery-leaving')
    recoveryLayer.hidden = !recoveredReveal
    recoveryLayer.style.opacity = recoveredReveal ? '1' : ''
    recoveryLayer.classList.remove('is-recovering')
    dragonEmblem.hidden = true
    bookLayer.hidden = recoveryBook ? false : !current.book
    bookLayer.style.visibility = bookLayer.hidden ? '' : 'hidden'
    pageLayer.hidden = !current.page
    pageLayer.classList.toggle('is-floating', Boolean(current.floating))
    pageLayer.classList.remove('is-binding')
    pageAura.hidden = !current.aura
    pageGlow.hidden = !current.pageGlow
    dragonGlow.hidden = !current.dragonGlow
    bindingGlow.hidden = !current.bindingGlow
    // s3は机とモニターが一体になった背景を使い、別素材のモニターを重ねない。
    deskMonitor.hidden = current.id !== 's4'
    memoryLine.hidden = !current.memoryLine

    pageEditor.hidden = !current.editor
    scene.inert = Boolean(current.editor)
    if (current.editor) {
      typeController?.cancel()
      typing = false
      narrationText.textContent = currentLines()[lineIndex]
      renderInsightEditor()
      updateControls()
    } else if (morphing) {
      // ドラゴンが本へ変わる演出のあいだは文を出さず、本が現れてから打ち始める
      typeController?.cancel()
      typeController = null
      typing = false
      narrationText.textContent = ''
    } else if (current.id === 's9' && lineIndex < 0) {
      // 回復後の姿を先に見せるだけに留め、最初の一文は「次へ」を押すまで表示しない。
      typeController?.cancel()
      typeController = null
      typing = false
      narrationText.textContent = ''
      updateControls()
    } else {
      startTypewriter(currentLines()[lineIndex])
    }
    // 画像を表示するのと同じフレームで寸法を確定し、原寸の本が一瞬表示されるのを防ぐ。
    layoutImageControls()
    window.requestAnimationFrame(layoutImageControls)
  }

  function goToStage(nextIndex) {
    if (transitioning || progress.completed) return
    window.clearTimeout(recoveryTimer)
    window.clearTimeout(bookRecoveryTimer)
    recoveryTimer = 0
    bookRecoveryTimer = 0
    typeController?.cancel()
    typing = false
    transitioning = true
    updateControls()
    const nextStage = STAGES[nextIndex]
    const sameBackground = (currentStage().image || ASSETS.deskEmpty) === (nextStage.image || ASSETS.deskEmpty)
    // 同じ庭が続く場面では、画像を透明にせず、回復後の景色を保ったまま進める。
    visualStage.classList.toggle('is-changing', !sameBackground)
    const duration = window.MeguruMotion.reduced() ? 0 : 180
    window.setTimeout(() => {
      stageIndex = nextIndex
      lineIndex = nextStage.id === 's9' ? -1 : 0
      writeProgress({ stage: currentStage().id, lineIndex })
      renderStage()
      if (!sameBackground) window.requestAnimationFrame(() => visualStage.classList.remove('is-changing'))
      window.setTimeout(() => {
        transitioning = false
        updateControls()
        layoutImageControls()
        if (currentStage().editor) {
          pageTitle.tabIndex = -1
          pageTitle.focus({ preventScroll: true })
        }
      }, duration)
    }, duration)
  }

  function showInteractionChoices() {
    typeController?.cancel()
    typeController = null
    stageIndex = 0
    lineIndex = STAGES[0].lines.length - 1
    typing = false
    transitioning = false
    effectRunning = false
    narrationText.textContent = currentLines()[lineIndex]
    writeProgress({ stage: 's1', lineIndex })
    updateControls()
    layoutImageControls()
  }

  function chooseInteraction(choice) {
    if (choiceGroup.hidden || transitioning) return
    if (choice === 'look') {
      goToStage(stageIndexById('s3'))
      return
    }
    writeProgress({ reaction: choice })
    goToStage(stageIndexById('s2'))
  }

  function receivePage() {
    if (!canAct() || currentStage().id !== 's5') return
    if (!progress.pageReceived) writeProgress({ pageReceived: true, pageId: PAGE_ID, pageReceivedAt: new Date().toISOString() })
    goToStage(stageIndexById('s6'))
  }

  function saveInsightAndContinue() {
    if (transitioning || currentStage().id !== 's6') return
    const note = String(progress.noteDraft || '').trim()
    transitioning = true
    writeProgress({ noteDraft: note, noteSaved: true, noteSavedAt: new Date().toISOString() })
    pageEditor.hidden = true
    scene.inert = false
    transitioning = false
    goToStage(stageIndexById('s7'))
  }

  function applyRecovery() {
    if (progress.vitalityApplied) return progress.vitality ?? 0
    if (PREVIEW_MODE) return 26
    try {
      const main = JSON.parse(localStorage.getItem(MAIN_STORAGE_KEY) || '{}')
      const given = Array.isArray(main.dragonGivenBookIds) ? main.dragonGivenBookIds : []
      const alreadyGiven = given.includes(PAGE_ID)
      const currentVitality = typeof main.dragonVitality === 'number' && Number.isFinite(main.dragonVitality)
        ? Math.max(0, Math.min(100, Math.round(main.dragonVitality))) : 0
      const nextVitality = alreadyGiven ? Math.max(26, currentVitality) : Math.min(100, currentVitality + 26)
      main.dragonVitality = nextVitality
      main.dragonCompanion = true
      main.dragonAct2Stage = 'complete'
      main.dragonPendingBookId = null
      main.dragonGivenBookIds = alreadyGiven ? given : [...given, PAGE_ID]
      localStorage.setItem(MAIN_STORAGE_KEY, JSON.stringify(main))

      // 初級は学習完了時と同じ項目へ冪等に反映し、Q4なしで中級へは進めない。
      const api = window.MeguruLearningPages
      const archive = api.migrateArchive(JSON.parse(localStorage.getItem(ARCHIVE_STORAGE_KEY) || '{}'))
      const acquired = api.acquireInitialPage(archive)
      const note = String(progress.boundNote || '')
      const nextArchive = {
        ...acquired.state,
        books: (acquired.state.books || []).map((book) => book.id === INITIAL_BOOK_ID ? { ...book, note: note || book.note || '' } : book),
      }
      localStorage.setItem(ARCHIVE_STORAGE_KEY, JSON.stringify(nextArchive))
      return nextVitality
    } catch {
      return 26
    }
  }

  function showBookCloseFallback(message) {
    if (bookCloseFinished) return
    bookCloseErrorText.textContent = message
    bookCloseError.hidden = false
  }

  function startBookCloseVideo() {
    bookCloseVideo.play().catch(() => {
      showBookCloseFallback('自動再生できませんでした。「動画を再生する」をタップするか、このまま進んでください。')
    })
  }

  function playBookCloseTransition() {
    if (bookCloseFinished || transitioning || effectRunning) return
    transitioning = true
    effectRunning = true
    bookCloseError.hidden = true
    bookCloseOverlay.hidden = false
    scene.dataset.bookCloseTransition = 'playing'
    try {
      const saved = JSON.parse(localStorage.getItem(MAIN_STORAGE_KEY) || '{}')
      bookCloseVideo.muted = saved.soundOn === false
    } catch {
      bookCloseVideo.muted = false
    }
    bookCloseVideo.currentTime = 0
    updateControls()
    bookCloseVideo.focus({ preventScroll: true })
    startBookCloseVideo()
    // スマホの回線では読み込みに数秒かかることがあるため、すぐには案内を出さない。
    // しばらくして始まっていなければ、もう一度だけ静かに再生を試す。
    // それでも始まらないときだけ、そのまま進める案内を出す。
    window.clearTimeout(bookClosePlaybackTimer)
    bookClosePlaybackTimer = window.setTimeout(() => {
      if (bookCloseFinished || bookCloseOverlay.hidden || bookCloseStarted()) return
      startBookCloseVideo()
      bookClosePlaybackTimer = window.setTimeout(() => {
        if (bookCloseFinished || bookCloseOverlay.hidden || bookCloseStarted()) return
        showBookCloseFallback('映像を再生できませんでした。このままドラゴンの場面へ進めます。')
      }, 11000)
    }, 4000)
  }

  function bookCloseStarted() {
    return bookCloseVideo.currentTime > 0 || (!bookCloseVideo.paused && bookCloseVideo.readyState >= 3)
  }

  function finishBookCloseTransition() {
    if (bookCloseFinished) return
    window.clearTimeout(bookClosePlaybackTimer)
    bookClosePlaybackTimer = 0
    bookCloseFinished = true
    bookCloseVideo.pause()
    bookCloseError.hidden = true
    scene.dataset.bookCloseTransition = 'complete'
    transitioning = false
    effectRunning = false
    runBinding()
    bookCloseOverlay.classList.add('is-finished')
    window.setTimeout(() => {
      bookCloseOverlay.hidden = true
      bookCloseOverlay.classList.remove('is-finished')
    }, window.MeguruMotion.reduced() ? 0 : 240)
  }

  function runBinding() {
    if (!canAct() || currentStage().id !== 's8' || progress.bound || !progress.pageReceived) return
    // ページは学習完了時に自動保存済み。ここでは物語の回復を一度だけ適用する。
    writeProgress({
      stage: 's8-reveal', lineIndex: 0,
      bound: true, boundAt: new Date().toISOString(),
      boundNote: String(progress.noteDraft || '').trim(),
    })
    const vitality = applyRecovery()
    writeProgress({ vitalityApplied: true, vitality })
    window.MeguruStory.playPaper()
    pageLayer.hidden = true
    pageLayer.classList.remove('is-floating', 'is-binding')
    pageAura.hidden = true
    pageGlow.hidden = true
    dragonGlow.hidden = true
    bindingGlow.hidden = true
    stageIndex = stageIndexById('s8-reveal')
    lineIndex = 0
    effectRunning = false
    transitioning = false
    renderStage()
    layoutImageControls()
  }

  function finishRecoveryDissolve() {
    window.clearTimeout(recoveryTimer)
    recoveryTimer = 0
    scene.dataset.recoveryDissolve = 'complete'
    effectRunning = false
    goToStage(stageIndexById('s9'))
  }

  function startBookToRecoveryDissolve() {
    window.clearTimeout(bookRecoveryTimer)
    bookRecoveryTimer = 0
    const complete = () => {
      recoveryLayer.style.opacity = '1'
      recoveryLayer.classList.remove('is-recovering')
      bookLayer.classList.remove('is-recovery-book-leaving')
      bookLayer.hidden = true
      layoutImageControls()
    }
    if (window.MeguruMotion.reduced()) {
      complete()
      return
    }
    dragonLayer.hidden = true
    bookLayer.hidden = false
    recoveryLayer.hidden = true
    recoveryLayer.style.opacity = '0'
    recoveryLayer.classList.remove('is-recovering')
    bookLayer.classList.remove('is-recovery-book-leaving')
    let started = false
    const begin = () => {
      if (started || currentStage().id !== 's8-reveal' || lineIndex !== 1) return
      started = true
      recoveryLayer.hidden = false
      layoutImageControls()
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
        if (currentStage().id !== 's8-reveal' || lineIndex !== 1) return
        scene.dataset.recoveryDissolve = 'running'
        recoveryLayer.classList.add('is-recovering')
        bookLayer.classList.add('is-recovery-book-leaving')
        bookRecoveryTimer = window.setTimeout(complete, 1600)
      }))
    }
    if (typeof recoveryLayer.decode === 'function') {
      try {
        const decoded = recoveryLayer.decode()
        if (decoded?.then) decoded.then(begin, begin)
        else begin()
      } catch { begin() }
    } else if (recoveryLayer.complete && recoveryLayer.naturalWidth) begin()
    else {
      recoveryLayer.addEventListener('load', begin, { once: true })
      recoveryLayer.addEventListener('error', begin, { once: true })
    }
    window.setTimeout(begin, 1800)
  }

  function startRecoveryDissolve() {
    if (effectRunning || transitioning || currentStage().id !== 's8-reveal') return
    effectRunning = true
    scene.dataset.recoveryDissolve = 'starting'
    updateControls()
    if (window.MeguruMotion.reduced()) {
      finishRecoveryDissolve()
      return
    }
    if (lineIndex === 1) {
      // 回復後の姿が表示中、または本からのディゾルブを開始済みのため、弱った姿へのディゾルブは再生しない。
      scene.dataset.recoveryDissolve = 'running'
      recoveryTimer = window.setTimeout(finishRecoveryDissolve, 1600)
      return
    }
    // 最後の地の文を読めるようにしてから、同じ位置で二つの姿を重ねる。
    recoveryTimer = window.setTimeout(() => {
      let started = false
      const begin = () => {
        if (started || currentStage().id !== 's8-reveal') return
        started = true
        // デコードと配置を完了するまで画像を出さず、透明な矩形の一瞬表示を防ぐ。
        recoveryLayer.hidden = false
        layoutImageControls()
        window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
          if (currentStage().id !== 's8-reveal') return
          recoveryLayer.classList.add('is-recovering')
          dragonLayer.classList.add('is-recovery-leaving')
          scene.dataset.recoveryDissolve = 'running'
          recoveryTimer = window.setTimeout(finishRecoveryDissolve, 1600)
        }))
      }
      if (typeof recoveryLayer.decode === 'function') {
        try {
          const decoded = recoveryLayer.decode()
          if (decoded?.then) decoded.then(begin, begin)
          else begin()
        } catch { begin() }
      } else if (recoveryLayer.complete && recoveryLayer.naturalWidth) begin()
      else {
        recoveryLayer.addEventListener('load', begin, { once: true })
        recoveryLayer.addEventListener('error', begin, { once: true })
      }
      // decodeがブラウザ側で完了しない場合も、読み込み済み画像で進行を継続する。
      window.setTimeout(begin, 1800)
    }, 450)
  }

  function startBinding() {
    if (!canAct() || currentStage().id !== 's8' || progress.bound || !progress.pageReceived) return
    if (!bookCloseFinished) {
      playBookCloseTransition()
      return
    }
    runBinding()
  }

  function openLearning() {
    if (!canAct() || currentStage().id !== 's4') return
    if (PREVIEW_MODE) {
      writeProgress({ learningCompleted: true, learningCompletedAt: new Date().toISOString(), learningContent: learningContent || NEXT_CONTENT })
      goToStage(stageIndexById('s5'))
      return
    }
    writeProgress({ stage: 's4', lineIndex: 0 })
    leaving = true
    window.location.assign(((window.__SITE_ROOT__||'/')+'echo-archive/index.html?story-learning=1&story-task=next'))
  }

  /* ---------- ドラゴンが光になって、本の姿へ変わる（s7 → s8） ---------- */
  // 0〜0.9秒：ドラゴンが光を帯びて白く輝き、光の粒がのぼる
  // 0.9〜1.5秒：光になった姿が、本の置かれる場所へぎゅっと縮んで吸いこまれる
  // 1.5秒：光がはじけ、白い光の形から本が現れる（2.5秒で落ち着き、文が始まる）
  const MORPH = Object.freeze({ collapse: 900, emerge: 1500, settle: 2500 })
  let morphing = false
  const morph = (() => {
    const layer = document.createElement('div')
    layer.className = 'morph-layer'
    layer.setAttribute('aria-hidden', 'true')
    layer.hidden = true
    const dragonLight = document.createElement('img')
    const bookLight = document.createElement('img')
    dragonLight.className = 'morph-light'
    bookLight.className = 'morph-light'
    for (const img of [dragonLight, bookLight]) { img.alt = ''; img.draggable = false }
    const flash = document.createElement('div')
    flash.className = 'morph-flash'
    const ring = document.createElement('div')
    ring.className = 'morph-ring'
    const canvas = document.createElement('canvas')
    canvas.className = 'morph-canvas'
    layer.append(canvas, flash, ring, dragonLight, bookLight)
    visualStage.appendChild(layer)
    return { layer, dragonLight, bookLight, flash, ring, canvas, ctx: canvas.getContext('2d') }
  })()
  const morphAnimations = []
  const morphPlay = (element, keyframes, options) => {
    const animation = element.animate(keyframes, { fill: 'forwards', ...options })
    morphAnimations.push(animation)
    return animation
  }
  const stageRectOf = (element) => {
    const stage = visualStage.getBoundingClientRect()
    const rect = element.getBoundingClientRect()
    return { left: rect.left - stage.left, top: rect.top - stage.top, width: rect.width, height: rect.height }
  }
  const placeAt = (element, rect) => Object.assign(element.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` })

  // 光の粒（キャンバス）
  const morphParticles = []
  let morphFrame = 0
  let morphLast = 0
  const rand = (min, max) => min + Math.random() * (max - min)
  function sizeMorphCanvas() {
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const { width, height } = visualStage.getBoundingClientRect()
    morph.canvas.width = Math.round(width * dpr)
    morph.canvas.height = Math.round(height * dpr)
    morph.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
  function drawSparkle(ctx, x, y, r, rotation) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(rotation)
    ctx.beginPath()
    for (let i = 0; i < 8; i += 1) {
      const radius = i % 2 === 0 ? r : r * 0.24
      const angle = (i / 8) * Math.PI * 2
      ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius)
    }
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }
  function morphTick(now) {
    const dt = Math.min(0.05, (now - morphLast) / 1000)
    morphLast = now
    const ctx = morph.ctx
    const { width, height } = visualStage.getBoundingClientRect()
    ctx.clearRect(0, 0, width, height)
    ctx.globalCompositeOperation = 'lighter'
    for (let i = morphParticles.length - 1; i >= 0; i -= 1) {
      const p = morphParticles[i]
      p.life += dt
      if (p.life < 0) continue
      const k = p.life / p.max
      if (k >= 1) { morphParticles.splice(i, 1); continue }
      if (p.kind === 'rise') {
        p.x += p.vx * dt
        p.y += p.vy * dt
        const alpha = Math.sin(k * Math.PI) * 0.85
        ctx.fillStyle = `rgba(255, 236, 180, ${alpha})`
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill()
        ctx.fillStyle = `rgba(255, 214, 140, ${alpha * 0.18})`
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 4, 0, Math.PI * 2); ctx.fill()
      } else if (p.kind === 'swirl') {
        // 本の置かれる場所のまわりを回りながら、吸いこまれていく
        const px = p.cx + Math.cos(p.a) * p.r
        const py = p.cy + Math.sin(p.a) * p.r * 0.55
        p.a += p.spin * dt * (1.5 + 60 / Math.max(14, p.r))
        p.r *= Math.exp(-p.pull * dt)
        const x = p.cx + Math.cos(p.a) * p.r
        const y = p.cy + Math.sin(p.a) * p.r * 0.55
        if (p.r < 4) { morphParticles.splice(i, 1); continue }
        ctx.strokeStyle = `rgba(255, 232, 170, ${Math.min(1, p.life * 4) * 0.85})`
        ctx.lineWidth = p.size
        ctx.lineCap = 'round'
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke()
      } else if (p.kind === 'burst') {
        const drag = Math.pow(0.14, dt)
        p.vx *= drag
        p.vy = p.vy * drag + 30 * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        const alpha = (1 - k) * 0.95
        ctx.fillStyle = `rgba(255, 240, 200, ${alpha})`
        if (p.star) drawSparkle(ctx, p.x, p.y, p.size * 2.4, p.rot + k * 2)
        else { ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill() }
      } else if (p.kind === 'twinkle') {
        const alpha = Math.sin(k * Math.PI)
        ctx.fillStyle = `rgba(255, 248, 226, ${alpha * 0.95})`
        drawSparkle(ctx, p.x, p.y, p.size * Math.sin(k * Math.PI), p.rot + k)
      }
    }
    ctx.globalCompositeOperation = 'source-over'
    if (morphParticles.length || morphing) morphFrame = window.requestAnimationFrame(morphTick)
    else morphFrame = 0
  }
  function startMorphParticles() {
    if (morphFrame) return
    morphLast = performance.now()
    morphFrame = window.requestAnimationFrame(morphTick)
  }

  function transformDragonToBook() {
    if (!canAct() || currentStage().id !== 's7') return
    if (window.MeguruMotion.reduced()) {
      goToStage(stageIndexById('s8'))
      return
    }
    effectRunning = true
    morphing = true
    // 共通の「姿の入れ替わり」（ふわっと重ねて替える演出、scene-light.js）は、この変身の演出と重ねない
    visualStage.dataset.entityDissolveSkip = 'true'
    typeController?.cancel()
    typeController = null
    typing = false
    narrationText.textContent = ''
    updateControls()
    window.MeguruStory.playMorph?.()

    const dragonRect = stageRectOf(dragonLayer)
    const bookTarget = window.MeguruSceneLayout.placeGroundBook({ style: {} }, visualStage, document.querySelector('.story-panel'))
    const bookCenter = { x: bookTarget.left + bookTarget.width / 2, y: bookTarget.top + bookTarget.height / 2 }
    const dragonCenter = { x: dragonRect.left + dragonRect.width / 2, y: dragonRect.top + dragonRect.height * 0.55 }
    sizeMorphCanvas()
    morph.layer.hidden = false
    morph.dragonLight.src = dragonLayer.currentSrc || dragonLayer.src
    placeAt(morph.dragonLight, dragonRect)
    morph.bookLight.style.opacity = '0'
    const orb = Math.max(80, bookTarget.width * 0.55)
    placeAt(morph.flash, { left: bookCenter.x - orb / 2, top: bookCenter.y - orb / 2, width: orb, height: orb })
    placeAt(morph.ring, { left: bookCenter.x - orb / 2, top: bookCenter.y - orb / 2, width: orb, height: orb })

    // 1. ドラゴンが光を帯び、白く輝いていく。光の粒がのぼり、まわりから光が集まりはじめる
    morphPlay(dragonLayer, [
      { transform: 'translateY(0) scale(1)', filter: 'brightness(1.1) drop-shadow(0 0 14px rgba(255, 226, 145, .55))' },
      { transform: 'translateY(-3%) scale(.985)', filter: 'brightness(1.7) drop-shadow(0 0 34px rgba(255, 230, 160, .95))' },
    ], { duration: MORPH.collapse, easing: 'ease-in' })
    morphPlay(morph.dragonLight, [
      { opacity: 0, transform: 'translateY(0) scale(1)' },
      { opacity: 0.15, offset: 0.35 },
      { opacity: 0.92, transform: 'translateY(-3%) scale(.985)' },
    ], { duration: MORPH.collapse, easing: 'ease-in' })
    if (!dragonGlow.hidden) morphPlay(dragonGlow, [{ opacity: 0.8, transform: 'scale(1)' }, { opacity: 1, transform: 'scale(1.12)' }], { duration: MORPH.collapse, easing: 'ease-in' })
    for (let i = 0; i < 46; i += 1) {
      morphParticles.push({
        kind: 'rise', life: -rand(0, 0.8), max: rand(0.9, 1.5),
        x: dragonRect.left + dragonRect.width * rand(0.15, 0.85), y: dragonRect.top + dragonRect.height * rand(0.35, 0.95),
        vx: rand(-14, 14), vy: rand(-70, -25), size: rand(0.8, 2),
      })
    }
    for (let i = 0; i < 70; i += 1) {
      morphParticles.push({
        kind: 'swirl', life: -rand(0.2, 1.3), max: 3,
        cx: bookCenter.x, cy: bookCenter.y, a: rand(0, Math.PI * 2), r: Math.max(dragonRect.width, 160) * rand(0.45, 0.75),
        spin: Math.random() < 0.8 ? 1 : -1, pull: rand(1.6, 2.6), size: rand(0.8, 1.8),
      })
    }
    startMorphParticles()

    // 2. 光になった姿が、本の置かれる場所へ縮みながら吸いこまれていく
    window.setTimeout(() => {
      const dx = bookCenter.x - dragonCenter.x
      const dy = bookCenter.y - dragonCenter.y
      morphPlay(dragonLayer, [{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'ease-out' })
      morphPlay(morph.dragonLight, [
        { opacity: 0.92, transform: 'translate(0, -3%) scale(.985, .985)' },
        { opacity: 1, transform: `translate(${dx * 0.55}px, ${dy * 0.55}px) scale(.55, .42)`, offset: 0.55 },
        { opacity: 0.9, transform: `translate(${dx}px, ${dy}px) scale(.08, .06)` },
      ], { duration: MORPH.emerge - MORPH.collapse, easing: 'cubic-bezier(.5, 0, .75, .2)' })
      morphPlay(morph.flash, [
        { opacity: 0, transform: 'scale(.15)' },
        { opacity: 0.85, transform: 'scale(.55)' },
      ], { duration: MORPH.emerge - MORPH.collapse, easing: 'ease-in' })
    }, MORPH.collapse)

    // 3. 光がはじけ、白い光の形から本が現れる
    window.setTimeout(() => {
      stageIndex = stageIndexById('s8')
      lineIndex = 0
      writeProgress({ stage: 's8', lineIndex: 0 })
      renderStage()
      layoutImageControls()
      const bookRect = stageRectOf(bookLayer)
      morph.bookLight.src = bookLayer.currentSrc || bookLayer.src
      placeAt(morph.bookLight, bookRect)
      // 吸いこまれた光の姿は、はじける光の中で消える
      morphAnimations.filter((animation) => animation.effect?.target === morph.dragonLight).forEach((animation) => animation.cancel())
      const grow = [
        { transform: 'scale(.62)' },
        { transform: 'scale(1.05)', offset: 0.55 },
        { transform: 'scale(1)' },
      ]
      morphPlay(bookLayer, [{ opacity: 0 }, { opacity: 0, offset: 0.2 }, { opacity: 1 }], { duration: 900, easing: 'ease-out', fill: 'none' })
      morphPlay(bookLayer, grow, { duration: 900, easing: 'cubic-bezier(.2, .8, .3, 1)', fill: 'none' })
      morphPlay(morph.bookLight, [{ opacity: 1 }, { opacity: 0.95, offset: 0.3 }, { opacity: 0 }], { duration: 1000, easing: 'ease-in-out' })
      morphPlay(morph.bookLight, grow, { duration: 900, easing: 'cubic-bezier(.2, .8, .3, 1)' })
      morphPlay(morph.flash, [
        { opacity: 0.85, transform: 'scale(.55)' },
        { opacity: 1, transform: 'scale(1.5)', offset: 0.18 },
        { opacity: 0, transform: 'scale(2.6)' },
      ], { duration: 900, easing: 'ease-out' })
      morphPlay(morph.ring, [
        { opacity: 0, transform: 'scale(.3)' },
        { opacity: 1, transform: 'scale(.8)', offset: 0.15 },
        { opacity: 0, transform: 'scale(3.4)' },
      ], { duration: 1100, easing: 'cubic-bezier(.2, .7, .3, 1)' })
      // 浮かんでいるページや光も、本と一緒にふわりと現れる
      for (const element of [pageLayer, pageAura, bindingGlow]) {
        if (!element.hidden) morphPlay(element, [{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1 }], { duration: 900, easing: 'ease-out', fill: 'none' })
      }
      for (let i = 0; i < 64; i += 1) {
        const angle = rand(0, Math.PI * 2)
        const speed = rand(110, 420)
        morphParticles.push({ kind: 'burst', life: 0, max: rand(0.8, 1.5), x: bookCenter.x, y: bookCenter.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.7, size: rand(0.9, 2.2), star: i % 6 === 0, rot: rand(0, Math.PI) })
      }
      for (let i = 0; i < 14; i += 1) {
        morphParticles.push({ kind: 'twinkle', life: -rand(0.2, 0.9), max: rand(0.7, 1.2), x: bookRect.left + bookRect.width * rand(0.15, 0.85), y: bookRect.top + bookRect.height * rand(0.15, 0.8), size: rand(4, 9), rot: rand(0, Math.PI) })
      }
    }, MORPH.emerge)

    // 4. 落ち着いたら、文を打ち始める（光の粒の余韻は、そのあと少しだけ残す）
    window.setTimeout(() => {
      morphing = false
      effectRunning = false
      delete visualStage.dataset.entityDissolveSkip
      if (currentStage().id === 's8') startTypewriter(currentLines()[lineIndex])
      else updateControls()
    }, MORPH.settle)
    window.setTimeout(() => {
      if (morphing) return
      morphAnimations.splice(0).forEach((animation) => animation.cancel())
      morph.layer.hidden = true
      morph.bookLight.style.opacity = '0'
    }, MORPH.settle + 700)
  }

  function performAction() {
    if (!canAct()) return
    const id = currentStage().id
    if (id === 's2') goToStage(stageIndexById('s1'))
    else if (id === 's3') goToStage(stageIndexById('s4'))
    else if (id === 's4') openLearning()
    else if (id === 's5') receivePage()
    else if (id === 's7') transformDragonToBook()
    else if (id === 's8') startBinding()
  }

  function advanceNarration() {
    if (transitioning || effectRunning || progress.completed || currentStage().editor) return
    if (advancing) return
    if (!isLastLine()) {
      advancing = true
      lineIndex = lineIndex < 0 ? 0 : lineIndex + 1
      writeProgress({ stage: currentStage().id, lineIndex })
      if (currentStage().id === 's8-reveal' && lineIndex === 1) {
        // 最初の文では本を保ち、2つ目の文で本から回復後のドラゴンへゆっくり移行する。
        startBookToRecoveryDissolve()
      }
      startTypewriter(currentLines()[lineIndex])
      window.setTimeout(() => { advancing = false }, 180)
      return
    }
    if (currentStage().id === 's5') receivePage()
    else if (currentStage().id === 's8' && progress.bound) goToStage(stageIndexById('s8-reveal'))
    else if (currentStage().id === 's9') goToStage(stageIndexById('s10'))
  }

  function completeScene4() {
    if (progress.completed) return
    writeProgress({ completed: true, completedAt: new Date().toISOString() })
    if (!PREVIEW_MODE) {
      window.dispatchEvent(new CustomEvent('meguru:scene4-complete', {
        detail: { completedScene: 4, pageId: PAGE_ID, vitality: progress.vitality ?? 0 },
      }))
    }
  }

  bookClosePlay.addEventListener('click', startBookCloseVideo)
  bookCloseVideo.addEventListener('play', () => { bookCloseError.hidden = true })
  bookCloseVideo.addEventListener('ended', finishBookCloseTransition)
  bookCloseVideo.addEventListener('error', () => {
    showBookCloseFallback('映像を再生できませんでした。このままドラゴンの場面へ進めます。')
  })
  // 読み込みの一時停止（stalled）では案内を出さない。iPhone では再生中でも起きるため。
  bookCloseVideo.addEventListener('playing', () => { bookCloseError.hidden = true })
  bookCloseVideo.addEventListener('timeupdate', () => {
    if (bookCloseVideo.currentTime > 0) bookCloseError.hidden = true
  })
  bookCloseContinue.addEventListener('click', finishBookCloseTransition)
  insightInput.addEventListener('input', () => {
    insightError.textContent = ''
    writeProgress({ noteDraft: insightInput.value })
  })
  saveInsight.addEventListener('click', saveInsightAndContinue)
  narration.addEventListener('click', advanceNarration)
  actionButton.addEventListener('click', performAction)
  objectHotspot.addEventListener('click', performAction)
  for (const button of choiceGroup.querySelectorAll('button')) button.addEventListener('click', () => chooseInteraction(button.dataset.choice))
  nextLearning.addEventListener('click', () => {
    if (leaving) return
    leaving = true
    completeScene4()
    if (PREVIEW_MODE) {
      try { sessionStorage.setItem('meguru-salon-learning-ready-v1', 'true') } catch { /* タブ内の解禁が使えない場合も、すみかへ戻れる。 */ }
    }
    window.location.assign((window.__SITE_ROOT__||'/'))
  })
  sceneImage.addEventListener('load', layoutImageControls)
  window.addEventListener('resize', layoutImageControls, { passive: true })
  window.addEventListener('orientationchange', layoutImageControls, { passive: true })

  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(layoutImageControls)
    observer.observe(visualStage)
  }

  for (const source of [ASSETS.deskWithMonitor, ASSETS.recoveredDragon, ASSETS.book, ASSETS.page]) {
    const preload = new Image()
    preload.src = source
  }

  // 回復のト書きより前に、前の場面のBGMを持ち越さない。
  window.MeguruStory.stopBgm(0)
  window.MeguruStory.bindClickSound(document)
  populatePageEditor()
  renderStage()
})()
