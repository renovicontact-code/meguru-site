(() => {
  'use strict'

  // シーン5：学びのページの一覧（学びの書）のチュートリアル。
  // 庭でエコーが「学びの書」の姿になり、本をひらくと、実際の一覧画面でエコーが見方を案内する。
  // シーン5の完了は、一覧の案内を最後まで見たとき（学びの書の側で記録する）。
  const STORAGE_KEY = 'meguru-scene5-progress-v1'
  const SCENE4_STORAGE_KEY = 'meguru-scene4-progress-v1'
  const LOOP_STORAGE_KEY = 'meguru-learning-loop-v1'
  const MAIN_STORAGE_KEY = 'meguru-echo-prototype-v1'
  const SITE_ROOT = window.__SITE_ROOT__ || '/'
  const PREVIEW_MODE = new URLSearchParams(window.location.search).get('preview') === '1'

  const ASSETS = Object.freeze({
    desk: `${SITE_ROOT}meguru/assets/morning-garden.webp`,
    // シーン5は生命力51％以上で開くので、生命力51〜75％のエコーの絵（翼を開き、瞳に光が戻った姿）にする
    recoveredDragon: `${SITE_ROOT}meguru/assets/illustrations/dragon-vitality-51-75.webp`,
  })
  const RECOVERED_DRAGON = { width: 1351, height: 1164 }
  const BOOK = { x: 452, y: 650, width: 295, height: 400 }
  const GLOW = { x: 260, y: 480, width: 680, height: 760 }

  const STAGES = Object.freeze([
    {
      id: 's1', dragon: true, echoTouch: true, echo: true,
      lines: [
        '君が届けてくれたページのおかげで、体に力が戻ってきたよ。',
        'ねえ、知ってた？ 君が学んだページは、全部僕の中に挟まれているんだ。',
        '僕が本の姿になると、それを一緒に見られるよ。',
      ],
    },
    {
      id: 's2', book: true, glow: true, echo: false,
      lines: [
        'エコーの体が、やわらかな光に包まれていく。',
        '光がおさまると、そこには一冊の本があった。',
      ],
    },
    {
      id: 's3', book: true, glow: true, echo: true, action: '学びの書をひらく',
      lines: [
        'これが「学びの書」。僕の、もう一つの姿だよ。',
        '君が動画で学ぶたびに、学びのページが一枚ずつ、この本に挟まれていくんだ。',
        'さあ、ひらいてみよう。中の見方は、僕が案内するね。',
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
  const echoGuide = document.getElementById('echo-guide')
  const objectHotspot = document.getElementById('object-hotspot')
  const bindingGlow = document.getElementById('binding-glow')
  const dragonLayer = document.getElementById('dragon-layer')
  const bookLayer = document.getElementById('book-layer')

  function readJson(key) {
    try { return JSON.parse(localStorage.getItem(key) || '{}') || {} } catch { return {} }
  }

  let progress = PREVIEW_MODE ? { stage: 's1', lineIndex: 0 } : readJson(STORAGE_KEY)
  function writeProgress(patch) {
    // 学びの書の案内を終えた記録（中級・上級の解放）は、古い画面（戻るで表示した画面など）から上書きしない
    const stored = PREVIEW_MODE ? {} : readJson(STORAGE_KEY)
    const finished = stored.completed === true || typeof stored.tutorialCompletedAt === 'string'
      ? { completed: true, completedAt: stored.completedAt, tutorialCompletedAt: stored.tutorialCompletedAt }
      : {}
    progress = { ...progress, ...patch, ...finished, version: 1, updatedAt: new Date().toISOString() }
    if (PREVIEW_MODE) return
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(progress)) } catch { /* 現在の画面は継続 */ }
  }

  // シーン4を見終え、エコーにページを与えて生命力が51％以上になってから開く。
  if (!PREVIEW_MODE) {
    let allowed = false
    let destination = `${SITE_ROOT}meguru/scene4/index.html`
    try {
      const previous = readJson(SCENE4_STORAGE_KEY)
      const loop = readJson(LOOP_STORAGE_KEY)
      const main = readJson(MAIN_STORAGE_KEY)
      const scene4Completed = previous.completed === true && previous.bound === true
      const scene5Completed = readJson(STORAGE_KEY).completed === true
      const resultAfter = Number.isFinite(loop.resultAfter) ? loop.resultAfter : main.dragonVitality
      const giftCompleted = loop.stage === 'result' && typeof loop.confirmedAt === 'string' && Boolean(loop.confirmedAt) && resultAfter >= 51
      const vitalityReady = Number(main.dragonVitality) >= 51
      allowed = scene4Completed && (scene5Completed || giftCompleted || vitalityReady)
      if (scene4Completed) destination = `${SITE_ROOT}learning-loop/index.html`
    } catch { allowed = false }
    if (!allowed) {
      window.location.replace(destination)
      return
    }
  }

  function initialStageIndex() {
    const index = STAGES.findIndex((item) => item.id === progress.stage)
    return index < 0 ? 0 : index
  }

  let stageIndex = initialStageIndex()
  let lineIndex = Math.max(0, Math.min(Number(progress.lineIndex) || 0, STAGES[stageIndex].lines.length - 1))
  let typing = false
  let typeController = null
  let advancing = false
  let transitioning = false
  let leaving = false

  const currentStage = () => STAGES[stageIndex]
  const isLastLine = () => lineIndex === currentStage().lines.length - 1

  function startTypewriter(text) {
    typeController?.cancel()
    typing = true
    updateControls()
    typeController = window.MeguruStory.typeText(narrationText, text, {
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
    const waiting = typing || transitioning
    const echoTouchReady = Boolean(current.echoTouch) && lastLine && !waiting
    const actionReady = Boolean(current.action) && lastLine && !waiting

    narration.disabled = waiting || (lastLine && (current.echoTouch || current.action))
    nextLabel.hidden = narration.disabled
    nextLabel.textContent = '次へ'
    narration.setAttribute('aria-label', '次のセリフを表示する')
    speaker.hidden = !current.echo
    scene.dataset.echoDialogue = String(Boolean(current.echo))

    actionButton.textContent = current.action || ''
    actionButton.hidden = !actionReady
    actionButton.disabled = !actionReady || leaving

    echoGuide.hidden = !echoTouchReady
    objectHotspot.hidden = !echoTouchReady
    objectHotspot.disabled = !echoTouchReady

    scene.dataset.stage = current.id
    scene.dataset.preview = String(PREVIEW_MODE)
    scene.dataset.dragon = String(Boolean(current.dragon))
    scene.dataset.line = String(lineIndex + 1)
    scene.dataset.typing = String(typing)
    scene.dataset.transitioning = String(transitioning)
  }

  function sceneTransform(rects) {
    const width = visualStage.clientWidth
    const height = visualStage.clientHeight
    return window.MeguruSceneLayout.fit({
      width,
      height,
      imageWidth: sceneImage.naturalWidth || 1200,
      imageHeight: sceneImage.naturalHeight || 1600,
      // エコーが本になる場面でも庭の位置を動かさず、同じ芝生の上で姿だけを変える。
      positionY: 0.9,
      rects,
      enabled: width >= 900 || width / height >= 1.2,
    })
  }
  function placeRect(element, rect, transform) {
    element.style.left = `${transform.left + rect.x * transform.scale}px`
    element.style.top = `${transform.top + rect.y * transform.scale}px`
    element.style.width = `${rect.width * transform.scale}px`
    element.style.height = `${rect.height * transform.scale}px`
  }
  function layoutImageControls() {
    const current = currentStage()
    const width = visualStage.clientWidth
    const height = visualStage.clientHeight
    const wideView = width >= 900 || width / height >= 1.2
    const transform = sceneTransform(current.book ? [BOOK] : [])
    placeRect(bindingGlow, GLOW, transform)
    window.MeguruSceneLayout.placeGroundBook(bookLayer, visualStage, document.querySelector('.story-panel'))
    if (current.dragon) {
      const screenRect = window.MeguruSceneLayout.dragonRect({
        width,
        height,
        aspectRatio: dragonLayer.naturalWidth && dragonLayer.naturalHeight
          ? dragonLayer.naturalWidth / dragonLayer.naturalHeight
          : RECOVERED_DRAGON.width / RECOVERED_DRAGON.height,
        enabled: wideView,
      })
      const box = { left: `${screenRect.left}px`, top: `${screenRect.top}px`, width: `${screenRect.width}px`, height: `${screenRect.height}px` }
      Object.assign(dragonLayer.style, box)
      if (current.echoTouch) Object.assign(objectHotspot.style, box)
    }
  }

  function renderStage() {
    const current = currentStage()
    sceneImage.src = ASSETS.desk
    sceneImage.alt = current.book ? '庭の芝生の上に、エコーが姿を変えた本が置かれている' : '庭の机の前で、少し元気になったエコーがこちらを見ている'
    dragonLayer.src = ASSETS.recoveredDragon
    dragonLayer.hidden = !current.dragon
    bookLayer.hidden = !current.book
    bindingGlow.hidden = !current.glow
    updateControls()
    startTypewriter(current.lines[lineIndex])
    window.requestAnimationFrame(layoutImageControls)
  }

  function goToStage(nextIndex) {
    if (transitioning) return
    typeController?.cancel()
    typing = false
    transitioning = true
    updateControls()
    // シーン5はずっと同じ庭のため、背景は暗くせず、イラストとセリフだけを切り替える。
    const duration = window.MeguruMotion.reduced() ? 0 : 180
    window.setTimeout(() => {
      stageIndex = nextIndex
      lineIndex = 0
      writeProgress({ stage: currentStage().id, lineIndex: 0 })
      renderStage()
      window.setTimeout(() => {
        transitioning = false
        updateControls()
        layoutImageControls()
      }, duration)
    }, duration)
  }

  function advanceNarration() {
    if (transitioning || advancing) return
    if (!isLastLine()) {
      advancing = true
      lineIndex += 1
      writeProgress({ stage: currentStage().id, lineIndex })
      startTypewriter(currentStage().lines[lineIndex])
      window.setTimeout(() => { advancing = false }, 180)
      return
    }
    // 本になる場面（地の文）を読み終えたら、本の姿のエコーのセリフへ
    if (currentStage().id === 's2') goToStage(2)
  }

  // 学びの書をひらく：一覧の画面で、本がひらく演出のあとにエコーが案内する。
  function openLearningBook() {
    if (leaving || currentStage().id !== 's3' || !isLastLine() || typing) return
    leaving = true
    updateControls()
    writeProgress({ stage: 's3', lineIndex, bookOpenedAt: new Date().toISOString() })
    const params = new URLSearchParams({ collection: '1', tutorial: 'scene5' })
    if (PREVIEW_MODE) params.set('preview', '1')
    window.location.assign(`${SITE_ROOT}echo-archive/index.html?${params}`)
  }

  // エコーが本の姿になる：光に包まれて小さくなり、光の中から学びの書が現れる。
  function transformToBook() {
    if (transitioning || leaving) return
    if (window.MeguruMotion.reduced()) { goToStage(1); return }
    typeController?.cancel()
    typing = false
    transitioning = true
    updateControls()
    window.MeguruStory.playGlowReveal?.()
    layoutImageControls()
    visualStage.dataset.entityDissolveSkip = 'true'
    bindingGlow.hidden = false
    bindingGlow.classList.add('is-transforming')
    dragonLayer.classList.add('is-becoming-book')
    window.setTimeout(() => {
      stageIndex = 1
      lineIndex = 0
      writeProgress({ stage: currentStage().id, lineIndex: 0 })
      bookLayer.classList.add('is-appearing')
      renderStage()
      window.setTimeout(() => {
        // 消えたエコーが一瞬戻らないよう、本が現れ終わってから外す
        dragonLayer.classList.remove('is-becoming-book')
        bindingGlow.classList.remove('is-transforming')
        bookLayer.classList.remove('is-appearing')
        delete visualStage.dataset.entityDissolveSkip
        transitioning = false
        updateControls()
        layoutImageControls()
      }, 950)
    }, 820)
  }

  narration.addEventListener('click', advanceNarration)
  actionButton.addEventListener('click', openLearningBook)
  objectHotspot.addEventListener('click', () => {
    if (currentStage().echoTouch && !objectHotspot.disabled) transformToBook()
  })
  // ブラウザの「戻る」でこのページに戻ったときは、もう一度押せるようにする
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return
    leaving = false
    updateControls()
  })
  window.addEventListener('resize', layoutImageControls, { passive: true })
  window.addEventListener('orientationchange', layoutImageControls, { passive: true })
  if ('ResizeObserver' in window) new ResizeObserver(layoutImageControls).observe(visualStage)

  window.MeguruStory.bindClickSound(document)
  renderStage()
})()
