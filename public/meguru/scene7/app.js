(() => {
  'use strict'

  const STORAGE_KEY = 'meguru-scene7-progress-v1'
  const SCENE6_STORAGE_KEY = 'meguru-scene6-progress-v1'
  const MAIN_STORAGE_KEY = 'meguru-echo-prototype-v1'
  const PREVIEW_MODE = new URLSearchParams(window.location.search).get('preview') === '1'
  const LOGO_SOURCE = '' // 正式ロゴが接続されたら、この値と画像要素を使用する。

  const ASSETS = Object.freeze({
    tree: './assets/tree-root.webp',
    desk: ((window.__SITE_ROOT__||'/')+'meguru/assets/morning-garden.webp'),
    dragon: '../scene6/assets/dragon-full.webp',
    afterEgg: './assets/dragon-after-egg.png',
    book: '../scene2/assets/learning-book-clean.webp',
    egg: '../scene6/assets/egg.webp',
  })
  const DRAGON = { x: 212, y: 900, width: 600, height: 518 }
  const TREE_DRAGON = { x: 80, y: 610, width: 1040, height: 897 }
  const DRAGON_BIG = { x: 40, y: 540, width: 1120, height: 966 }
  const BOOK = { x: 452, y: 650, width: 295, height: 400 }
  const EGG = { x: 330, y: 860, width: 240, height: 310 }
  const GLOW = { x: 240, y: 480, width: 720, height: 800 }

  const STAGES = Object.freeze([
    { id: 's1', dragon: true, tree: true, next: 's2', lines: ['ドラゴンは、身体の中から小さな卵を取り出した。', 'ずっと、外には出せないまま守ってきた。', 'この命を、育ててくれる人を探していたんだ。'] },
    { id: 's2', dragon: true, tree: true, next: 's3', lines: ['この子は、人の学びを力にして育つ。', '学ぶほどに、過ごす時間や考え方も変わっていく。', '君は、自分の暮らしを見つめ直し、学びを届けてくれた。', 'その歩みを、次はこの子に託したい。'] },
    { id: 's3', dragon: true, tree: true, big: true, choices: true, lines: ['卵は、教えた内容だけでなく、君の選択にも応じて育つ。', '時には翼を広げ、時には静かに本になる。同じ姿のままではいられない。', '進化の答えは一つじゃない。君と過ごす日々が、この子の形を決めるんだ。'] },
    { id: 's3q', dragon: true, tree: true, choices: true, lines: ['知りたいことは？'] },
    { id: 's3a', dragon: true, tree: true, action: '質問に戻る', lines: [] },
    { id: 's4', dragon: true, tree: true, next: 's5', lines: ['卵を、受け取った。', 'ありがとう。', 'この子と、君の時間を重ねていってほしい。'] },
    { id: 's5', dragon: true, tree: true, next: 's6', lines: ['この子は、エコーと呼ばれている。', 'まずは、君が大切にしたい暮らしを聞かせてほしい。'] },
    { id: 's6', dragon: true, task: true, choices: true, lines: ['卵から新しいエコーが生まれるのを、一緒に見届けてほしいんだけど、良いかな？', 'その前に、自己分析ワークで、君の想いを整理してみよう。'] },
    // ドラゴンが学びのページを渡す場面は、卵が孵ったあと（シーン8）で描く。
    { id: 's8', dragon: true, action: '自己分析ワークへ進む', lines: ['自己分析ワークで、君の想いを、この子に教えてあげて。'] },
    { id: 's9', dragon: true, next: 'farewell', lines: ['この子との日々を、君の暮らしにつなげていってほしい。'] },
    { id: 'farewell', dragon: true, action: '動画を見る', lines: ['さようなら。またね。'] },
    { id: 's10', departure: true, next: 's11', lines: ['僕に教えてくれたように、君の学びを、この子にもめぐらせてほしい。'] },
    { id: 's11', title: true, action: 'この子との学びを始める', lines: [''] },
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
  const contextNote = document.getElementById('context-note')
  const actionError = document.getElementById('action-error')
  const bindingGlow = document.getElementById('binding-glow')
  const dragonLayer = document.getElementById('dragon-layer')
  const bookLayer = document.getElementById('book-layer')
  const eggLayer = document.getElementById('egg-layer')
  const titleLogoWrap = document.getElementById('title-logo-wrap')
  const titleLogo = document.getElementById('title-logo')
  const titleFallback = document.getElementById('title-fallback')
  const eggCelebration = document.getElementById('egg-receive-celebration')
  const eggCelebrationImage = document.getElementById('egg-receive-image')
  const eggCelebrationNext = document.getElementById('egg-receive-next')
  const farewellOverlay = document.getElementById('farewell-video-overlay')
  const farewellVideo = document.getElementById('farewell-video')
  const farewellLoading = document.getElementById('farewell-video-loading')
  const farewellError = document.getElementById('farewell-video-error')
  const farewellErrorText = document.getElementById('farewell-video-error-text')
  const farewellPlay = document.getElementById('farewell-video-play')
  const farewellContinue = document.getElementById('farewell-video-continue')
  const introOverlay = document.getElementById('egg-intro-overlay')
  const introVideo = document.getElementById('egg-intro-video')
  const introLoading = document.getElementById('egg-intro-loading')
  const introError = document.getElementById('egg-intro-error')
  const introErrorText = document.getElementById('egg-intro-error-text')
  const introPlay = document.getElementById('egg-intro-play')
  const introContinue = document.getElementById('egg-intro-continue')
  const introAmbient = document.getElementById('egg-intro-ambient')
  // シーン6で「ドラゴンについていく」を押したときに、同じ映像を（音つきで）見終えている
  const introAlreadyPlayed = new URLSearchParams(window.location.search).get('intro') === 'done'

  function readProgress() {
    try { return { ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') } } catch { return {} }
  }
  let progress = PREVIEW_MODE ? { stage: 's1', lineIndex: 0 } : readProgress()
  let typing = false
  let typeController = null
  let advancing = false
  let transitioning = true
  let effectRunning = false
  let departureAnimating = false
  let eggCelebrationOpen = false
  let eggCelebrationTimers = []
  let farewellVideoRequested = false
  let farewellVideoStarting = false
  let farewellVideoFinished = false
  let farewellFramePresented = false
  let farewellLoadTimer = 0
  // 最後まで見たあと、映像の終わりの深い緑を残しておく時間（ミリ秒）
  const FAREWELL_AFTERGLOW = 1300
  // いまの物語では、旅立ちの映像はシーン8で流れる。ここで使うのは、シーン8ができる前の記録の続きから開いたときだけ。
  // そのため、映像の場面に着いてから読み込む
  let farewellFilm = null
  function prepareFarewellFilm() {
    farewellFilm ??= window.MeguruFarewellFilm.create({
      overlay: farewellOverlay,
      video: farewellVideo,
      poster: document.getElementById('farewell-video-poster'),
      ambient: document.getElementById('farewell-video-ambient'),
    })
    farewellFilm.fit()
    farewellFilm.warm()
  }
  let introVideoFinished = false
  let introPlayRequested = false
  let introStarting = false
  let introFramePresented = false
  let introLoadTimer = 0
  let scene7BgmStarted = false
  scene.dataset.introVideo = 'loading'

  // 「映像を読み込んでいます…」は、準備に時間がかかった時だけ出す。
  // すぐ再生できる時に出すと、動画の直前にセリフ欄のような枠が一瞬だけ映ってしまう。
  const LOADING_NOTICE_DELAY = 1200
  // 待ち時間は、ロード画面が消えて動画の画面が見えてから数える。
  function delayedNotice(element, isDone) {
    let timer = 0
    let token = 0
    return {
      show() {
        window.clearTimeout(timer)
        element.hidden = true
        const current = ++token
        const arm = () => {
          if (current !== token) return
          timer = window.setTimeout(() => {
            if (current === token && !isDone()) element.hidden = false
          }, LOADING_NOTICE_DELAY)
        }
        if (document.documentElement.classList.contains('meguru-content-waiting')) {
          window.addEventListener('meguru:site-loader-hidden', arm, { once: true })
        } else arm()
      },
      hide() {
        token += 1
        window.clearTimeout(timer)
        element.hidden = true
      },
    }
  }
  const introNotice = delayedNotice(introLoading, () => introVideoFinished || introFramePresented)
  const farewellNotice = delayedNotice(farewellLoading, () => farewellVideoFinished || farewellFramePresented)
  const showIntroLoadingLater = () => introNotice.show()
  const hideIntroLoading = () => introNotice.hide()
  const showFarewellLoadingLater = () => farewellNotice.show()
  const hideFarewellLoading = () => farewellNotice.hide()

  function writeProgress(patch) {
    progress = { ...progress, ...patch, updatedAt: new Date().toISOString() }
    if (PREVIEW_MODE) return true
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(progress)); return true } catch { return false }
  }
  function persistProgress(next) {
    if (PREVIEW_MODE) { progress = next; return true }
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); progress = next; return true } catch { return false }
  }
  function mainState() {
    try { return JSON.parse(localStorage.getItem(MAIN_STORAGE_KEY) || '{}') } catch { return {} }
  }

  if (!PREVIEW_MODE) {
    let allowed = Boolean(progress.stage)
    try {
      const previous = JSON.parse(localStorage.getItem(SCENE6_STORAGE_KEY) || '{}')
      allowed = allowed || previous.nextSceneReady === true
    } catch { /* allowedのまま */ }
    if (!allowed) {
      window.location.replace(((window.__SITE_ROOT__||'/')+'meguru/scene6/index.html'))
      return
    }
  }

  // 以前の「学びの記録を受け取る」場面（s7）で止まっていた場合は、自己分析ワークへの案内から再開する。
  const savedStage = progress.stage === 's7' ? 's8' : progress.stage
  let stageIndex = Math.max(0, STAGES.findIndex((item) => item.id === savedStage))
  let restoredLine = Number(progress.lineIndex) || 0
  if (progress.titleShown || progress.homeReturned) stageIndex = STAGES.findIndex((item) => item.id === 's11')
  else if (progress.dragonDeparted) stageIndex = Math.max(stageIndex, STAGES.findIndex((item) => item.id === 's10'))
  else if (progress.eggReceived && stageIndex < stageIndexById('s4')) {
    // 卵を受け取った直後にやめた場合は、受け取ったあとの場面の最初から
    stageIndex = stageIndexById('s4')
    restoredLine = 0
  }
  let lineIndex = Math.max(0, Math.min(restoredLine, STAGES[stageIndex].lines.length - 1))

  function stageIndexById(id) {
    return Math.max(0, STAGES.findIndex((item) => item.id === id))
  }
  function currentStage() { return STAGES[stageIndex] }
  function currentLines() {
    if (currentStage().id !== 's3a') return currentStage().lines
    if (progress.question === 'care') return ['まずは、君が気づいたことを教えてほしい。', '小さな発見も、立ち止まって考えた時間も、欠かさずにね。']
    if (progress.question === 'home') return ['僕には、帰りを待つ人がいる。', '力が戻ったら、僕はその人のもとへ帰るよ。']
    return ['君がくれたページの写しは、この子が生まれたら渡すよ。', '物語の途中で見失わないよう、僕のほうでも預かっておくよ。']
  }
  function isLastLine() { return lineIndex === currentLines().length - 1 }
  function actionLine() { return currentStage().actionLine ?? currentLines().length - 1 }
  function canAct() {
    return Boolean(currentStage().action) && lineIndex === actionLine() && !typing && !transitioning && !effectRunning
  }

  function startScene7Bgm() {
    if (scene7BgmStarted) return
    scene7BgmStarted = true
    window.MeguruStory.registerBgm('./assets/egg-receive-bgm.mp3')
  }

  function finishIntroVideo() {
    if (introVideoFinished) return
    introVideoFinished = true
    // 映像を見終えた位置を残す（トップページの「続きから見る」で映像を飛ばせるように）
    if (!PREVIEW_MODE && !progress.stage) writeProgress({ stage: currentStage().id, lineIndex })
    introPlayRequested = false
    introStarting = false
    window.clearTimeout(introLoadTimer)
    introLoadTimer = 0
    introVideo.pause()
    hideIntroLoading()
    introError.hidden = true
    document.removeEventListener('pointerdown', enableIntroSound)
    document.removeEventListener('keydown', enableIntroSound)
    scene.dataset.introVideo = 'complete'
    transitioning = false
    renderStage()
    startScene7Bgm()
    introOverlay.classList.add('is-finished')
    window.setTimeout(() => {
      introOverlay.hidden = true
      introOverlay.setAttribute('aria-hidden', 'true')
      introOverlay.classList.remove('is-finished')
    }, window.MeguruMotion.reduced() ? 0 : 240)
  }

  function showIntroError(message, canRetry = true) {
    hideIntroLoading()
    introPlay.hidden = !canRetry
    introErrorText.textContent = message
    introError.hidden = false
    scene.dataset.introVideo = 'error'
  }

  function waitForIntroFrame() {
    return new Promise((resolve) => {
      if (typeof introVideo.requestVideoFrameCallback === 'function') {
        introVideo.requestVideoFrameCallback(() => resolve())
        return
      }
      const afterPaint = () => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve))
      if (!introVideo.paused && introVideo.readyState >= 2) afterPaint()
      else introVideo.addEventListener('playing', afterPaint, { once: true })
    })
  }

  async function playIntroWhenReady() {
    if (introStarting || introVideoFinished || introFramePresented || !introPlayRequested) return
    introStarting = true
    scene.dataset.introVideo = 'starting'
    try {
      // 音つきで始められる環境では、最初から音を出す。断られたときだけ音を消して映像を流し、
      // 画面に触れたときに音を出す（iPhone では、ページを移った直後は触れるまで音を出せない）。
      introVideo.muted = mainState().soundOn === false
      try {
        await introVideo.play()
      } catch (error) {
        if (introVideo.muted || introVideoFinished || !introPlayRequested) throw error
        introVideo.muted = true
        await introVideo.play()
      }
      await waitForIntroFrame()
      if (introVideoFinished || !introPlayRequested) return
      if (!introVideo.videoWidth || !introVideo.videoHeight) throw new Error('映像フレームを確認できません')
      introFramePresented = true
      window.clearTimeout(introLoadTimer)
      introLoadTimer = 0
      introOverlay.classList.add('is-frame-ready')
      hideIntroLoading()
      introError.hidden = true
      introPlay.hidden = false
      scene.dataset.introVideo = 'playing'
    } catch {
      if (introVideoFinished) return
      introPlayRequested = false
      introVideo.pause()
      showIntroError('自動再生できませんでした。「動画を再生する」を使うか、物語を開始してください。')
    } finally {
      introStarting = false
    }
  }

  function startIntroVideo() {
    if (introVideoFinished) return
    introPlayRequested = true
    introError.hidden = true
    introPlay.hidden = false
    showIntroLoadingLater()
    scene.dataset.introVideo = 'loading'
    window.clearTimeout(introLoadTimer)
    introLoadTimer = window.setTimeout(() => {
      if (introVideoFinished || introFramePresented) return
      introErrorText.textContent = '映像の読み込みに時間がかかっています。このまま待つか、物語を開始できます。'
      introPlay.hidden = true
      introError.hidden = false
    }, 12000)

    if (introVideo.readyState >= 3) {
      void playIntroWhenReady()
      return
    }
    introVideo.muted = true
    if (introVideo.error || introVideo.readyState === 0) introVideo.load()
  }

  function enableIntroSound() {
    if (introVideoFinished || !introFramePresented || mainState().soundOn === false) return
    if (introVideo.dataset.inlineAudioSound === 'true') return // 音は、もう別に鳴っている（../inline-video.js）
    introVideo.muted = false
    if (introVideo.paused) {
      introVideo.play().catch(() => showIntroError('映像を再開できませんでした。「動画を再生する」を使うか、物語を開始してください。'))
    }
  }

  function startTypewriter(text) {
    typeController?.cancel()
    typing = true
    updateControls()
    typeController = window.MeguruStory.typeText(narrationText, text, {
      onComplete: () => { typing = false; typeController = null; updateControls() },
    })
  }

  function renderChoices() {
    choiceGroup.replaceChildren()
    const id = currentStage().id
    const items = id === 's3'
      ? [{ id: 'receive', label: '卵を受け取る' }, { id: 'more', label: 'もう少し話を聞く' }]
      : id === 's6'
        ? [{ id: 'witness-yes', label: 'はい' }, { id: 'witness-later', label: 'もう少し話を聞く' }]
        : [{ id: 'question:care', label: '育て方を聞く' }, { id: 'question:home', label: '帰る場所について聞く' }, { id: 'question:records', label: '学びの記録について聞く' }, { id: 'receive', label: '卵を受け取る' }]
    for (const item of items) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'action-button'
      button.textContent = item.label
      button.dataset.choice = item.id
      button.addEventListener('click', () => chooseInteraction(item.id))
      choiceGroup.appendChild(button)
    }
  }

  function updateControls() {
    const current = currentStage()
    const last = isLastLine()
    const onActionLine = lineIndex === actionLine()
    const actionReady = current.title ? !transitioning : canAct()
    const choicesReady = Boolean(current.choices) && last && !typing && !transitioning
    narration.hidden = Boolean(current.title)
    narration.disabled = typing || transitioning || effectRunning || (current.action && onActionLine) || (current.choices && last)
    nextLabel.hidden = typing || transitioning || effectRunning || current.title || (current.action && onActionLine) || (current.choices && last)
    nextLabel.textContent = '次へ'
    narration.setAttribute('aria-label', '次のセリフを表示する')
    const echoDialogue = !((current.id === 's1' && lineIndex === 0) || current.title || (current.id === 's4' && lineIndex === 0))
    speaker.hidden = !echoDialogue
    scene.dataset.echoDialogue = String(echoDialogue)
    actionButton.textContent = current.action || ''
    actionButton.hidden = !current.action || (!current.title && (!onActionLine || typing))
    actionButton.disabled = !actionReady
    choiceGroup.hidden = !choicesReady
    contextNote.hidden = !current.task
    contextNote.textContent = current.task ? '次のタスク：自己分析ワーク\n完了すると卵が孵化します' : ''
    scene.dataset.stage = current.id
    scene.dataset.dragon = String(Boolean(current.dragon || current.departure))
    scene.dataset.preview = String(PREVIEW_MODE)
    scene.dataset.line = String(lineIndex + 1)
    scene.dataset.typing = String(typing)
    scene.dataset.transitioning = String(transitioning)
    scene.dataset.effectRunning = String(effectRunning)
    scene.dataset.eggReceived = String(progress.eggReceived === true)
    scene.dataset.dragonDeparted = String(progress.dragonDeparted === true)
    scene.dataset.titleShown = String(progress.titleShown === true)
    scene.dataset.homeReturned = String(progress.homeReturned === true)
  }

  function sceneTransform(rects, positionY) {
    const width = visualStage.clientWidth
    const height = visualStage.clientHeight
    return window.MeguruSceneLayout.fit({
      width,
      height,
      imageWidth: sceneImage.naturalWidth || 1200,
      imageHeight: sceneImage.naturalHeight || 1600,
      positionY,
      rects,
      enabled: true,
      preserveWhenInside: width < 900 && width / height < 1.2,
      bottomMargin: width < 900 && width / height < 1.2 ? 160 : undefined,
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
    const positionY = current.dragon || current.departure ? 0.9 : 0.4
    const dragonRect = current.tree ? (current.big ? DRAGON_BIG : TREE_DRAGON) : DRAGON
    const rects = []
    if (!bookLayer.hidden) rects.push(BOOK)
    if (!eggLayer.hidden) rects.push(EGG)
    const transform = sceneTransform(rects, positionY)
    placeRect(bindingGlow, GLOW, transform)
    let visibleDragonRect = null
    if (!dragonLayer.hidden) {
      const screenRect = window.MeguruSceneLayout.dragonRect({
        width,
        height,
        aspectRatio: dragonLayer.naturalWidth && dragonLayer.naturalHeight
          ? dragonLayer.naturalWidth / dragonLayer.naturalHeight
          : dragonRect.width / dragonRect.height,
        enabled: wideView,
      })
      const desktopDragonOffsetY = width >= 900 ? Math.round(Math.min(64, Math.max(32, height * 0.045))) : 0
      visibleDragonRect = { ...screenRect, top: screenRect.top + desktopDragonOffsetY }
      Object.assign(dragonLayer.style, {
        left: `${visibleDragonRect.left}px`, top: `${visibleDragonRect.top}px`,
        width: `${visibleDragonRect.width}px`, height: `${visibleDragonRect.height}px`,
      })
    }
    if (!bookLayer.hidden) window.MeguruSceneLayout.placeGroundBook(bookLayer, visualStage, document.querySelector('.story-panel'))
    if (!eggLayer.hidden) placeRect(eggLayer, EGG, transform)
  }

  function renderStage() {
    const current = currentStage()
    sceneImage.src = ASSETS.desk
    sceneImage.alt = current.tree ? '庭の学び舎で、元気になったドラゴンが卵を見せている' : current.title ? 'ドラゴンを見送ったあとの穏やかな庭' : '庭の机の前で、卵と学びの記録を前にドラゴンが話している'
    if (current.id === 'farewell') prepareFarewellFilm()
    const dragonVisible = Boolean(current.dragon) || (current.departure && departureAnimating)
    dragonLayer.src = progress.eggReceived ? ASSETS.afterEgg : ASSETS.dragon
    dragonLayer.hidden = !dragonVisible
    bookLayer.hidden = current.eggOnly || !current.book
    eggLayer.hidden = current.eggOnly ? !progress.eggReceived : !((current.book && progress.eggReceived) || (current.departure && !departureAnimating) || current.title)
    bindingGlow.hidden = current.eggOnly || !(current.book || current.departure)
    titleLogoWrap.hidden = !current.title
    if (current.title && LOGO_SOURCE) {
      titleLogo.src = LOGO_SOURCE
      titleLogo.hidden = false
      titleFallback.hidden = true
    }
    renderChoices()
    updateControls()
    layoutImageControls()
    if (!introVideoFinished) {
      narrationText.textContent = ''
      return
    }
    if (current.title) return
    if (current.departure && departureAnimating) {
      dragonLayer.classList.add('is-departing')
      const duration = window.MeguruMotion.reduced() ? 0 : 1500
      window.setTimeout(() => {
        dragonLayer.classList.remove('is-departing')
        dragonLayer.hidden = true
        eggLayer.hidden = false
        departureAnimating = false
        effectRunning = false
        startTypewriter(current.lines[0])
        layoutImageControls()
      }, duration)
    } else {
      startTypewriter(currentLines()[lineIndex])
    }
  }

  function goToStage(nextIndex) {
    if (transitioning) return
    typeController?.cancel()
    typing = false
    transitioning = true
    updateControls()
    const nextStage = STAGES[nextIndex]
    const sameBackground = (currentStage().image || ASSETS.desk) === (nextStage.image || ASSETS.desk)
    // 同じ庭が続く場面では、セリフの途中で背景を暗くしない。
    visualStage.classList.toggle('is-changing', !sameBackground)
    const duration = window.MeguruMotion.reduced() ? 0 : 180
    window.setTimeout(() => {
      stageIndex = nextIndex
      lineIndex = 0
      writeProgress({ stage: currentStage().id, lineIndex: 0 })
      if (currentStage().title && !progress.titleShown) writeProgress({ titleShown: true, titleShownAt: new Date().toISOString() })
      renderStage()
      if (!sameBackground) window.requestAnimationFrame(() => visualStage.classList.remove('is-changing'))
      window.setTimeout(() => { transitioning = false; updateControls(); layoutImageControls() }, duration)
    }, duration)
  }

  function advanceNarration() {
    if (transitioning || effectRunning || currentStage().title) return
    if (advancing) return
    if (!isLastLine()) {
      advancing = true
      lineIndex += 1
      writeProgress({ stage: currentStage().id, lineIndex })
      startTypewriter(currentLines()[lineIndex])
      window.setTimeout(() => { advancing = false }, 180)
      return
    }
    if (typeof currentStage().next === 'string') goToStage(stageIndexById(currentStage().next))
  }

  function clearEggCelebrationTimers() {
    eggCelebrationTimers.forEach((timer) => window.clearTimeout(timer))
    eggCelebrationTimers = []
  }

  // 卵を受け取ったとき：画面が真っ白に満ちて（ホワイトアウト）、白の中から絵がゆっくり現れる。
  // 白くなり始めると同時に豪華な獲得音が鳴り、絵が現れ始める瞬間に和音が大きく広がる。
  const EGG_REVEAL = { whiteIn: 800, emerge: 1050, buttonReady: 3700, autoClose: 9200, close: 820 }

  // 卵を受け取ったあとのドラゴンは、もう卵を抱えていない
  function showDragonWithoutEgg() {
    if (!dragonLayer.src.endsWith(ASSETS.afterEgg.replace('./', '/'))) dragonLayer.src = ASSETS.afterEgg
  }

  function showEggCelebration() {
    if (eggCelebrationOpen) return
    eggCelebrationOpen = true
    transitioning = true
    clearEggCelebrationTimers()
    eggCelebration.classList.remove('is-whiteout', 'is-emerging', 'is-closing', 'is-reward-ready', 'is-button-ready')
    eggCelebration.hidden = false
    eggCelebration.setAttribute('aria-hidden', 'false')
    eggCelebrationNext.disabled = true
    const schedule = (delay, callback) => {
      eggCelebrationTimers.push(window.setTimeout(callback, delay))
    }
    if (window.MeguruMotion.reduced()) {
      window.MeguruStory.playEggReceive?.(0.3)
      showDragonWithoutEgg()
      eggCelebration.classList.add('is-reward-ready', 'is-button-ready')
      eggCelebrationNext.disabled = false
      eggCelebrationNext.focus({ preventScroll: true })
      updateControls()
      return
    }
    // 絵が現れる瞬間に和音が広がるよう、獲得音は白くなり始めるところから鳴らす
    if (!window.MeguruStory.playEggReceive?.(EGG_REVEAL.emerge / 1000)) window.MeguruStory.playGlowReveal()
    eggCelebration.classList.add('is-whiteout')
    schedule(EGG_REVEAL.emerge, () => {
      // 画面が真っ白に覆われている間に、後ろのドラゴンを卵を持っていない絵へ替えておく
      showDragonWithoutEgg()
      eggCelebration.classList.remove('is-whiteout')
      eggCelebration.classList.add('is-emerging')
    })
    schedule(EGG_REVEAL.buttonReady, () => {
      eggCelebration.classList.remove('is-emerging')
      eggCelebration.classList.add('is-reward-ready', 'is-button-ready')
      eggCelebrationNext.disabled = false
      eggCelebrationNext.focus({ preventScroll: true })
    })
    schedule(EGG_REVEAL.autoClose, closeEggCelebration)
    updateControls()
  }

  // 絵を閉じるときも、白く光ってから物語の画面へ戻る
  function closeEggCelebration() {
    if (!eggCelebrationOpen) return
    if (window.MeguruMotion.reduced() || eggCelebration.classList.contains('is-closing')) {
      finishEggCelebration()
      return
    }
    clearEggCelebrationTimers()
    eggCelebrationNext.disabled = true
    eggCelebration.classList.add('is-closing')
    eggCelebrationTimers.push(window.setTimeout(finishEggCelebration, EGG_REVEAL.close))
  }

  function finishEggCelebration() {
    if (!eggCelebrationOpen) return
    clearEggCelebrationTimers()
    eggCelebrationOpen = false
    eggCelebration.hidden = true
    eggCelebration.setAttribute('aria-hidden', 'true')
    eggCelebration.classList.remove('is-whiteout', 'is-emerging', 'is-closing', 'is-reward-ready', 'is-button-ready')
    transitioning = false
    goToStage(stageIndexById('s4'))
  }

  function receiveEgg() {
    if (transitioning || progress.eggReceived) { if (progress.eggReceived) goToStage(stageIndexById('s4')); return }
    const now = new Date().toISOString()
    if (!PREVIEW_MODE) {
      const previousRaw = localStorage.getItem(MAIN_STORAGE_KEY)
      try {
        const main = mainState()
        main.eggReceived = true
        localStorage.setItem(MAIN_STORAGE_KEY, JSON.stringify(main))
        if (!persistProgress({ ...progress, eggReceived: true, eggReceivedAt: now, updatedAt: now })) {
          if (previousRaw === null) localStorage.removeItem(MAIN_STORAGE_KEY)
          else localStorage.setItem(MAIN_STORAGE_KEY, previousRaw)
          throw new Error('save')
        }
      } catch {
        actionError.textContent = '保存できませんでした。もう一度お試しください。'
        return
      }
    } else {
      progress = { ...progress, eggReceived: true, eggReceivedAt: now }
    }
    actionError.textContent = ''
    showEggCelebration()
  }

  function waitForFarewellFrame() {
    return new Promise((resolve) => {
      if (typeof farewellVideo.requestVideoFrameCallback === 'function') {
        farewellVideo.requestVideoFrameCallback(() => resolve())
        return
      }
      const afterPaint = () => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve))
      if (!farewellVideo.paused && farewellVideo.readyState >= 2) afterPaint()
      else farewellVideo.addEventListener('playing', afterPaint, { once: true })
    })
  }

  async function playFarewellWhenReady() {
    if (farewellVideoStarting || farewellVideoFinished || farewellFramePresented || !farewellVideoRequested) return
    farewellVideoStarting = true
    scene.dataset.farewellVideo = 'starting'
    try {
      farewellVideo.muted = true
      await farewellVideo.play()
      await waitForFarewellFrame()
      if (farewellVideoFinished || !farewellVideoRequested) return
      if (!farewellVideo.videoWidth || !farewellVideo.videoHeight) throw new Error('映像フレームを確認できません')
      farewellFramePresented = true
      window.clearTimeout(farewellLoadTimer)
      farewellOverlay.classList.add('is-frame-ready')
      hideFarewellLoading()
      farewellError.hidden = true
      scene.dataset.farewellVideo = 'playing'
      farewellVideo.muted = mainState().soundOn === false
    } catch {
      // 読み込みの待ち時間切れで止めたときは、そちらの案内のまま残す
      if (farewellVideoFinished || !farewellVideoRequested) return
      showFarewellError('自動再生できませんでした。「動画を再生する」を使うか、このまま進んでください。')
    } finally {
      farewellVideoStarting = false
    }
  }

  function showFarewellError(message) {
    window.clearTimeout(farewellLoadTimer)
    farewellVideoRequested = false
    farewellVideoStarting = false
    farewellVideo.pause()
    hideFarewellLoading()
    farewellErrorText.textContent = message
    farewellError.hidden = false
    scene.dataset.farewellVideo = 'error'
    effectRunning = false
    transitioning = false
    updateControls()
  }

  function startFarewellVideo() {
    if (farewellVideoFinished || !canAct() || currentStage().id !== 'farewell') return
    farewellVideoRequested = true
    effectRunning = true
    transitioning = true
    farewellError.hidden = true
    showFarewellLoadingLater()
    prepareFarewellFilm()
    farewellOverlay.hidden = false
    farewellOverlay.setAttribute('aria-hidden', 'false')
    scene.dataset.farewellVideo = 'loading'
    updateControls()
    // 映像が出ないまま待ち続けないよう、時間がかかったら「動画を再生する／このまま進む」を出す
    window.clearTimeout(farewellLoadTimer)
    farewellLoadTimer = window.setTimeout(() => {
      if (farewellVideoFinished || farewellFramePresented || !farewellVideoRequested) return
      showFarewellError('映像の読み込みに時間がかかっています。「動画を再生する」で再試行するか、このまま進んでください。')
    }, 15000)
    // iPhone（とくにモバイル回線）では、再生を始めるまで映像を読み込まないため、
    // 「再生できる状態になるのを待つ」と、読み込み中の画面のまま止まってしまう。
    // ボタンを押した操作の中で、すぐに再生を始める（再生を始めると、読み込みも始まる）。
    if (farewellVideo.error) farewellVideo.load()
    void playFarewellWhenReady()
  }

  function finishFarewellVideo(watched) {
    if (farewellVideoFinished) return
    farewellVideoFinished = true
    window.clearTimeout(farewellLoadTimer)
    farewellVideoRequested = false
    farewellVideoStarting = false
    farewellVideo.pause()
    hideFarewellLoading()
    farewellError.hidden = true
    scene.dataset.farewellVideo = 'complete'
    effectRunning = false
    transitioning = false
    departDragon(true, watched)
  }

  function closeFarewellVideo() {
    farewellOverlay.hidden = true
    farewellOverlay.setAttribute('aria-hidden', 'true')
    farewellOverlay.classList.remove('is-arriving')
  }

  function goToScene8() {
    if (!canAct() || currentStage().id !== 's8') return
    const scene8 = (window.__SITE_ROOT__||'/')+'meguru/scene8/index.html'
    // 「シーンを選ぶ」から見ているときは、次のシーンも同じ見方で開く。
    // 印を外して開くと、シーン8が「まだ卵を受け取っていない」と見なしてシーン7へ戻し、卵を取り出す映像がもう一度流れてしまう
    if (PREVIEW_MODE) { window.location.assign(`${scene8}?preview=1`); return }
    if (!writeProgress({ eggReceived: true, selfAnalysisReady: true, selfAnalysisReadyAt: new Date().toISOString() })) {
      actionError.textContent = '保存できませんでした。もう一度お試しください。'
      return
    }
    window.location.assign(scene8)
  }

  // watched：旅立ちの映像を最後まで見たとき。映像の中でもう飛び立っているので、場面の中では飛び立たせない
  function departDragon(fromVideo = false, watched = false) {
    if ((!fromVideo && !canAct()) || !progress.eggReceived || progress.dragonDeparted) return
    const now = new Date().toISOString()
    if (!PREVIEW_MODE) {
      const previousRaw = localStorage.getItem(MAIN_STORAGE_KEY)
      try {
        const main = mainState()
        main.dragonCompanion = false
        main.dragonDeparted = true
        localStorage.setItem(MAIN_STORAGE_KEY, JSON.stringify(main))
        if (!persistProgress({ ...progress, dragonDeparted: true, dragonDepartedAt: now, updatedAt: now })) {
          if (previousRaw === null) localStorage.removeItem(MAIN_STORAGE_KEY)
          else localStorage.setItem(MAIN_STORAGE_KEY, previousRaw)
          throw new Error('save')
        }
      } catch {
        closeFarewellVideo()
        actionError.textContent = '保存できませんでした。もう一度お試しください。'
        return
      }
    } else {
      progress = { ...progress, dragonDeparted: true, dragonDepartedAt: now }
    }
    stageIndex = stageIndexById('s10')
    lineIndex = 0
    writeProgress({ stage: 's10', lineIndex: 0 })
    departureAnimating = !watched
    effectRunning = !watched
    if (!watched) {
      closeFarewellVideo()
      renderStage()
      return
    }
    // 保存はもうすんでいる。映像の終わりの深い緑を、ひと呼吸だけ残してから、場面へ溶けるように戻る
    transitioning = true
    window.setTimeout(() => {
      transitioning = false
      renderStage()
      farewellOverlay.classList.add('is-arriving')
      window.setTimeout(closeFarewellVideo, window.MeguruMotion.reduced() ? 0 : 700)
    }, FAREWELL_AFTERGLOW)
  }

  function returnHome() {
    if (!progress.titleShown) return
    const now = new Date().toISOString()
    if (!writeProgress({ homeReturned: true, homeReturnedAt: now })) {
      actionError.textContent = '保存できませんでした。もう一度お試しください。'
      return
    }
    window.MeguruSceneReturn?.clear()
    window.location.assign((window.__SITE_ROOT__||'/'))
  }

  function performAction() {
    if (currentStage().title) { returnHome(); return }
    if (!canAct()) return
    if (currentStage().id === 's3a') goToStage(stageIndexById('s3q'))
    else if (currentStage().id === 's8') goToScene8()
    else if (currentStage().id === 'farewell') startFarewellVideo()
    else if (currentStage().id === 's9') departDragon()
  }

  function chooseInteraction(id) {
    if (transitioning || typing) return
    if (id === 'receive') receiveEgg()
    else if (id === 'more') goToStage(stageIndexById('s3q'))
    else if (id === 'witness-yes') goToStage(stageIndexById('s8'))
    else if (id === 'witness-later') goToStage(stageIndexById('s3q'))
    else if (id.startsWith('question:')) {
      writeProgress({ question: id.slice(9) })
      goToStage(stageIndexById('s3a'))
    }
  }

  narration.addEventListener('click', advanceNarration)
  actionButton.addEventListener('click', performAction)
  eggCelebrationNext.addEventListener('click', closeEggCelebration)
  farewellPlay.addEventListener('click', startFarewellVideo)
  farewellContinue.addEventListener('click', () => finishFarewellVideo(false))
  farewellVideo.addEventListener('canplay', () => {
    if (farewellVideoRequested && !farewellVideoFinished) void playFarewellWhenReady()
  })
  farewellVideo.addEventListener('play', () => { farewellError.hidden = true })
  farewellVideo.addEventListener('ended', () => finishFarewellVideo(true))
  farewellVideo.addEventListener('error', () => {
    farewellVideoRequested = false
    hideFarewellLoading()
    farewellErrorText.textContent = '映像を読み込めませんでした。「動画を再生する」で再試行するか、このまま進んでください。'
    farewellError.hidden = false
    scene.dataset.farewellVideo = 'error'
    effectRunning = false
    transitioning = false
    updateControls()
  })
  introPlay.addEventListener('click', startIntroVideo)
  introContinue.addEventListener('click', finishIntroVideo)
  introVideo.addEventListener('canplay', () => {
    if (introPlayRequested && !introVideoFinished) void playIntroWhenReady()
  })
  introVideo.addEventListener('play', () => { introError.hidden = true })
  introVideo.addEventListener('ended', finishIntroVideo)
  introVideo.addEventListener('error', () => {
    introPlayRequested = false
    showIntroError('映像を読み込めませんでした。「動画を再生する」で再試行するか、物語を開始してください。')
  })
  document.addEventListener('pointerdown', enableIntroSound)
  document.addEventListener('keydown', enableIntroSound)
  sceneImage.addEventListener('load', layoutImageControls)
  window.addEventListener('resize', layoutImageControls, { passive: true })
  window.addEventListener('orientationchange', layoutImageControls, { passive: true })
  if ('ResizeObserver' in window) new ResizeObserver(layoutImageControls).observe(visualStage)

  const afterEggPreload = new Image()
  afterEggPreload.src = ASSETS.afterEgg

  window.MeguruStory.stopBgm(0)
  window.MeguruStory.bindClickSound(document)
  renderStage()
  if (introAlreadyPlayed) {
    // 再読み込みしたときは、もう一度映像から見られるように、印をアドレスから外しておく
    const url = new URL(window.location.href)
    url.searchParams.delete('intro')
    window.history.replaceState(window.history.state, '', url)
    introOverlay.hidden = true
    introOverlay.setAttribute('aria-hidden', 'true')
    finishIntroVideo()
    // もう流さない映像の読み込みは止める
    for (const source of introVideo.querySelectorAll('source')) source.remove()
    try { introVideo.load() } catch { /* 読み込みが続いても物語は進められる */ }
  } else {
    window.MeguruVideoAmbient?.attach(introVideo, introAmbient)
    introVideo.muted = true
    try { introVideo.currentTime = 0 } catch { /* メタデータの読み込み後も最初から再生する。 */ }
    startIntroVideo()
  }
})()
