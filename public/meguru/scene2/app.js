(() => {
  'use strict'

  try { sessionStorage.removeItem('meguru-scene1-to-scene2-handoff-v1') } catch { /* 通常の開始表示と同じく進める。 */ }

  // 画像を差し替える場合は、この対応表と各場面の原画像内座標を変更する。
  const SCENE_ASSETS = Object.freeze({
    garden: ((window.__SITE_ROOT__||'/')+'meguru/assets/morning-garden.webp'),
    book: './assets/learning-book.png',
    groundBook: './assets/learning-book-ground.png',
    openBook: './assets/open-book-reference.png',
    wallClose: ((window.__SITE_ROOT__||'/')+'meguru/assets/wall-emblem-close.png'),
    wallWithMonitor: ((window.__SITE_ROOT__||'/')+'meguru/assets/wall-emblem-monitor.webp'),
  })
  const BOOK_PAGE_TEXT = '学べば、生きる。'
  const STORAGE_KEY = 'meguru-scene2-progress-v1'
  const IMAGE_OBJECT_POSITION = Object.freeze({ x: 0.5, y: 0.4 })
  const GARDEN_OBJECT_POSITION_Y = 0.52
  const OPEN_BOOK_RECT = Object.freeze({ x: 420, y: 610, width: 360, height: 283 })
  const PAGE_TEXT_RECT = Object.freeze({ x: 610, y: 650, width: 130, height: 170 })
  const GROUND_BOOK_RECT = Object.freeze({ x: 561, y: 866, width: 64, height: 43 })
  const DESK_BOOK_RECT = Object.freeze({ x: 548, y: 735, width: 110, height: 110 })

  const SCENES = Object.freeze([
    {
      image: SCENE_ASSETS.garden,
      alt: '朝の庭の学び舎で、木の机のあたりが淡く光っている',
      lines: ['机の下でなにか光っている'],
      action: '光っている机に触れる',
      hotspot: { x: 520, y: 810, width: 170, height: 85, label: '光っている机に触れる' },
      cue: { x: 555, y: 810, width: 90, height: 85 },
      deskGlow: true,
      book: GROUND_BOOK_RECT,
      bookPose: 'ground',
      imageWidth: 1024,
      imageHeight: 1536,
      positionY: GARDEN_OBJECT_POSITION_Y,
    },
    {
      image: SCENE_ASSETS.garden,
      alt: '机の下に、羽と金色の紋章を持つ一冊の本が落ちている',
      lines: ['光に近づくと、\n机の下に、一冊の本が落ちていた。'],
      action: '本を拾う',
      hotspot: { x: 535, y: 830, width: 135, height: 120, label: '机の下の本を拾う' },
      cue: { x: 560, y: 845, width: 85, height: 85 },
      book: GROUND_BOOK_RECT,
      bookPose: 'ground',
      imageWidth: 1024,
      imageHeight: 1536,
      positionY: GARDEN_OBJECT_POSITION_Y,
      zoom: { scale: 2.2, x: 585, y: 875, targetY: 0.42 },
    },
    {
      image: SCENE_ASSETS.garden,
      alt: '拾い上げた、羽と金色の紋章のある本が目の前に大きく見えている',
      lines: [
        '本をそっと拾い、手に取った。',
        '表紙には、\n亀をかたどった紋章が刻まれている。',
      ],
      action: '机の上の本を開く',
      hotspot: { x: 535, y: 720, width: 140, height: 140, label: '机の上の本を開く' },
      cue: { x: 565, y: 750, width: 90, height: 90 },
      spotlight: true,
      book: DESK_BOOK_RECT,
      bookPose: 'desk',
      // 手に取った本は、画面に大きく見せる（placeHeldBook）。触れる場所と光の輪も、その本に合わせる
      heldBook: true,
      imageWidth: 1024,
      imageHeight: 1536,
      positionY: GARDEN_OBJECT_POSITION_Y,
      zoom: { scale: 2.05, x: 600, y: 805, targetY: 0.42 },
    },
    {
      image: SCENE_ASSETS.garden,
      alt: '羽の装丁を持つ本が開かれ、右ページにだけ、はっきりと読める言葉が記されている',
      lines: ['本を開くと、一行だけ、\nはっきりと読める言葉があった。', BOOK_PAGE_TEXT, '一体どういう意味だろうか？'],
      action: 'ほかのページを見る',
      hotspot: { x: 420, y: 610, width: 360, height: 283, label: '開いた本のほかのページに触れる' },
      cue: { x: 650, y: 760, width: 70, height: 70 },
      spotlight: true,
      openBook: true,
      showPageText: true,
      imageWidth: 1024,
      imageHeight: 1536,
      positionY: GARDEN_OBJECT_POSITION_Y,
      zoom: { scale: 1.8, desktopScale: 1.25, x: 600, y: 805, targetY: 0.42 },
    },
    {
      image: SCENE_ASSETS.garden,
      alt: '羽の装丁を持つ開いた本の両ページに、汚れとかすれで読めない記録の跡が残っている',
      lines: [
        'ほかのページにも、\n何かが書き残されている。',
        'けれど、文字はかすれて、\n読み取ることができない。',
      ],
      action: '本を閉じる',
      hotspot: { x: 420, y: 610, width: 360, height: 283, label: '開いた本を閉じる' },
      cue: { x: 650, y: 760, width: 70, height: 70 },
      spotlight: true,
      openBook: true,
      smudged: true,
      imageWidth: 1024,
      imageHeight: 1536,
      positionY: GARDEN_OBJECT_POSITION_Y,
      zoom: { scale: 1.8, desktopScale: 1.25, x: 600, y: 805, targetY: 0.42 },
    },
    {
      image: SCENE_ASSETS.garden,
      alt: '閉じた本の紋章と、机のそばの壁にある同じ形の紋章が見える',
      lines: [
        '本を閉じたとき、\n机のそばの壁にも、小さな紋章があることに気づいた。',
        '表紙に刻まれていたものと、\n同じ形だ。',
      ],
      action: '壁の紋章に触れる',
      hotspot: { x: 560, y: 715, width: 105, height: 120, label: '机のそばの壁にある紋章に触れる' },
      cue: { x: 565, y: 725, width: 90, height: 100 },
      // 閉じた本を大きく見せ、壁の紋章（およそ x 557〜641, y 727〜816）の左に並べて、
      // 表紙の紋章と見比べられるようにする。本が紋章や触れる場所に重ならないよう、
      // 視点を少し左へ寄せて、本と紋章の両方が画面に収まるようにする。
      book: { x: 395, y: 690, width: 152, height: 152 },
      bookPose: 'desk',
      imageWidth: 1024,
      imageHeight: 1536,
      positionY: GARDEN_OBJECT_POSITION_Y,
      zoom: { scale: 2.1, x: 560, y: 770, targetY: 0.42 },
    },
    {
      image: SCENE_ASSETS.wallClose,
      alt: '机と壁の亀の円環印のクローズアップ。机の上に学習用の画面が表示される',
      lines: [
        '机の前に移動した。',
        'そして、壁の紋章に触れてみた。',
        '',
        'なんと、机の上に大きな画面が表示された。',
        '動画学習をしてみよう！',
      ],
      action: '動画を確認する',
      hotspot: { x: 300, y: 150, width: 400, height: 450, label: '動画学習を始める' },
      cue: { x: 440, y: 310, width: 120, height: 120 },
      imageWidth: 1671,
      imageHeight: 941,
      positionX: 0.22,
      positionY: 0.5,
      videoIntro: true,
    },
  ])

  const scene = document.getElementById('scene')
  const visualStage = document.getElementById('visual-stage')
  const sceneImage = document.getElementById('scene-image')
  const narration = document.getElementById('narration')
  const narrationText = document.getElementById('narration-text')
  const narrationSpeaker = document.getElementById('narration-speaker')
  const narrationQuote = document.getElementById('narration-quote')
  const nextLabel = document.getElementById('next-label')
  const objectHotspot = document.getElementById('object-hotspot')
  const deskGlow = document.getElementById('desk-glow')
  const bookSpotlight = document.getElementById('book-spotlight')
  const bookLayer = document.getElementById('book-layer')
  const openBookLayer = document.getElementById('open-book-layer')
  const digitalMonitor = document.getElementById('digital-monitor')
  const objectCue = document.getElementById('object-cue')
  const pageText = document.getElementById('page-text')
  const videoLearningButton = document.getElementById('video-learning-button')
  const monitorVideoOverlay = document.getElementById('monitor-video-transition')
  const monitorVideo = document.getElementById('monitor-video')
  const monitorVideoError = document.getElementById('monitor-video-error')
  const monitorVideoErrorText = document.getElementById('monitor-video-error-text')
  const monitorVideoPlay = document.getElementById('monitor-video-play')
  const monitorVideoContinue = document.getElementById('monitor-video-continue')

  let sceneIndex = 0
  let lineIndex = 0
  let advancing = false
  let transitioning = false
  let completed = false
  let typeController = null
  let typing = false
  // いま鳴っている AIアシスタントの声と、いまのセリフの番号（前のセリフの声の知らせを無視するため）
  let voice = null
  let lineToken = 0
  window.MeguruAiVoice?.preload('scene2')
  let monitorAnimating = false
  let monitorVideoStarted = false
  let monitorVideoFinished = false
  let monitorBackgroundReady = null
  // トップページの「続きから見る」（?resume=1）で開いたときは、途中でやめたところから始める
  const RESUME_MODE = new URLSearchParams(window.location.search).get('resume') === '1'
  let introActive = new URLSearchParams(window.location.search).get('start') !== 'scene2'
  let introLineIndex = 0
  let introPreludeIndex = -1
  let introEndingStep = 0
  let introAdvancing = false
  let introGlowStarted = false
  // シーン1のト書きは、言葉の途中で折り返さない。「｜」の位置（目に見えない区切りになる）と句読点のあとでだけ折り返す。
  // 最後の一文は1行に収める文字サイズを字数から決めるため、区切りを入れない。
  const phrases = (line) => line.split('｜').join('\u200B')
  const INTRO_LINES = Object.freeze([
    phrases('暖かい｜木漏れ日を｜感じた。'),
    phrases('目を開けると、｜本で見た｜あの庭にいた。'),
    phrases('……でも、｜誰がわたしを、｜ここへ｜招いたんだろう？'),
    phrases('ただ一つだけ、｜わかることがある。'),
    phrases('なぜ｜わたしが｜ここに｜来たのか？'),
    'それは...',
    '人生をもっと豊かにするためだ。',
  ])
  const INTRO_PRELUDES = Object.freeze(['...', '...', '...'])
  const INTRO_BGM_INTENSITY = Object.freeze([1, 1.25, 1.6])

  function updateIntroControls() {
    nextLabel.hidden = typing
    nextLabel.textContent = '次へ'
    narration.disabled = typing
    narration.classList.remove('is-video-cta', 'is-ai-assistant', 'is-quote-only')
    narrationSpeaker.hidden = true
    narrationQuote.hidden = true
    narrationText.hidden = false
    objectHotspot.hidden = true
    objectHotspot.disabled = true
    objectCue.hidden = true
    videoLearningButton.hidden = true
    deskGlow.hidden = !introGlowStarted
    scene.dataset.typing = String(typing)
    scene.dataset.actionReady = 'false'
    scene.dataset.deskGlow = String(!deskGlow.hidden)
    scene.dataset.cueVisible = 'false'
  }

  // 「人生をもっと豊かにするためだ。」のあいだはBGMを流したままにし、
  // 机が光る場面へ移るときに、少しずつ小さくして消す。
  const INTRO_BGM_FADE_OUT_MS = 3200

  // BGM が消えきったら解決する Promise を返す（万一終わらなくても、フェードの時間を少し過ぎたら解決する）
  function revealIntroDesk() {
    if (introGlowStarted) return Promise.resolve()
    introGlowStarted = true
    const fadeMs = window.MeguruMotion.reduced() ? 1200 : INTRO_BGM_FADE_OUT_MS
    const bgmFaded = Promise.race([
      Promise.resolve(window.MeguruStory.stopBgm(fadeMs)),
      new Promise((resolve) => window.setTimeout(resolve, fadeMs + 1500)),
    ])
    window.MeguruStory.playGlowReveal()
    deskGlow.hidden = false
    scene.dataset.deskGlow = 'true'
    narration.setAttribute('aria-label', '次へ進み、机のあたりの光を確認する')
    layoutImageControls()
    return bgmFaded
  }

  function renderIntroLine() {
    const finalLine = introEndingStep === 0 && introPreludeIndex < 0 && introLineIndex === INTRO_LINES.length - 1
    const text = introPreludeIndex >= 0 ? INTRO_PRELUDES[introPreludeIndex] : INTRO_LINES[introLineIndex]
    scene.dataset.phase = introPreludeIndex >= 0 ? 'ellipsis' : finalLine ? 'final' : 'story'
    scene.dataset.ellipsisBeat = introPreludeIndex >= 0 ? String(introPreludeIndex + 1) : ''
    scene.dataset.line = String(introLineIndex + 1)
    narrationText.dataset.wrap = 'phrase'
    saveResumePoint({ part: 'scene1', line: introLineIndex, prelude: introPreludeIndex })
    typeController?.cancel()
    typing = true
    updateIntroControls()
    typeController = window.MeguruStory.typeText(narrationText, text, {
      onComplete: () => {
        typing = false
        typeController = null
        updateIntroControls()
        narration.setAttribute('aria-label', finalLine ? '次へ進み、机のあたりの光を確認する' : '次のセリフを表示する')
        if (finalLine) introAdvancing = false
      },
    })
  }

  function startScene1Intro() {
    // 続きから見るときは、庭が見えたところから
    const awake = introLineIndex > 0 ? 'complete' : 'dark'
    scene.dataset.scene1Intro = awake
    scene.dataset.awakening = awake
    sceneImage.src = SCENE_ASSETS.garden
    sceneImage.alt = '朝の庭にたたずむ小さな学び舎'
    sceneImage.style.objectPosition = '50% 52%'
    bookLayer.src = SCENE_ASSETS.groundBook
    bookLayer.hidden = false
    bookLayer.dataset.pose = 'ground'
    openBookLayer.hidden = true
    digitalMonitor.hidden = true
    pageText.hidden = true
    deskGlow.hidden = true
    // 最後の一文を1行に収める文字サイズは、この文字数から決める（scene1/styles.css）。
    narration.style.setProperty('--final-line-chars', String(Array.from(INTRO_LINES[INTRO_LINES.length - 1]).length))
    renderIntroLine()
    layoutImageControls()
  }

  function finishScene1Intro() {
    if (!introActive || typing || introLineIndex !== INTRO_LINES.length - 1 || introPreludeIndex >= 0) return
    introActive = false
    scene.dataset.scene1Intro = 'complete'
    scene.dataset.awakening = 'complete'
    scene.dataset.phase = 'story'
    delete scene.dataset.ellipsisBeat
    delete narrationText.dataset.wrap
    sceneIndex = 0
    lineIndex = 0
    // HTML遷移を挟まず、同じ庭・同じ光のレイヤーで机のト書きへ進む。
    window.MeguruStory.registerBgm('./assets/scene2-bgm.mp3', true)
    renderScene()
  }

  // シーン1のト書きは、どの端末でもタップしたときだけ次へ進む（時間で勝手に進めない）。
  function advanceScene1Intro() {
    if (!introActive || typing || introAdvancing) return
    if (introLineIndex === INTRO_LINES.length - 1 && introPreludeIndex < 0) {
      if (introEndingStep === 0) {
        introAdvancing = true
        introEndingStep = 1
        // 別のト書きへ替えず、「人生をもっと豊かにするためだ。」を残したまま光を現す。
        const bgmFaded = revealIntroDesk()
        narration.disabled = true
        nextLabel.hidden = true
        const glowShown = new Promise((resolve) => window.setTimeout(resolve, window.MeguruMotion.reduced() ? 0 : 900))
        // BGM が消えきってから「次へ」を出す（スマホでも、曲が鳴ったまま次へ進まないように）
        Promise.all([bgmFaded, glowShown]).then(() => {
          if (!introActive) return
          introAdvancing = false
          updateIntroControls()
        })
      } else {
        finishScene1Intro()
      }
      return
    }
    introAdvancing = true
    const revealGarden = introLineIndex === 0 && scene.dataset.scene1Intro === 'dark'
    if (revealGarden) {
      const duration = window.MeguruMotion.reduced() ? 0 : 1500
      typeController?.cancel()
      typing = false
      scene.dataset.scene1Intro = duration ? 'revealing' : 'complete'
      scene.dataset.awakening = duration ? 'revealing' : 'complete'
      narrationText.textContent = ''
      nextLabel.hidden = true
      narration.disabled = true
      introLineIndex = 1
      window.setTimeout(() => {
        scene.dataset.scene1Intro = 'complete'
        scene.dataset.awakening = 'complete'
        introAdvancing = false
        renderIntroLine()
      }, duration || 180)
      return
    }
    if (introPreludeIndex >= 0) {
      window.MeguruStory.setBgmIntensity(INTRO_BGM_INTENSITY[introPreludeIndex])
      if (introPreludeIndex < INTRO_PRELUDES.length - 1) introPreludeIndex += 1
      else {
        introPreludeIndex = -1
        introLineIndex = INTRO_LINES.length - 1
      }
    } else if (introLineIndex === INTRO_LINES.length - 2) {
      introPreludeIndex = 0
    } else {
      introLineIndex += 1
    }
    renderIntroLine()
    window.setTimeout(() => { introAdvancing = false }, 180)
  }


  function savedProgress() {
    try { return JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}') || {} } catch { return {} }
  }

  // 物語の中での位置の前後（シーン1のト書き → 「...」 → シーン2の場面とセリフ）
  function resumeOrder(point) {
    if (!point || typeof point !== 'object') return -1
    if (point.part === 'scene2') return 1000 + (Number(point.sceneIndex) || 0) * 100 + (Number(point.lineIndex) || 0) + (point.monitorSeen === true ? 0.5 : 0)
    if (point.part === 'scene1') return (Number(point.line) || 0) + (Number(point.prelude) >= 0 ? (Number(point.prelude) + 1) / 10 : 0)
    return -1
  }

  // 途中でやめた場合に、トップページの「続きから見る」で戻る位置。見終えたあとに見直すときは残さない。
  // いちばん先まで見たところを残す（「シーン」から最初を見直しても、続きの位置は前に戻さない）
  function saveResumePoint(point) {
    const saved = savedProgress()
    if (saved.completedAt || resumeOrder(saved.resume) > resumeOrder(point)) return
    recordProgress({ resume: { ...point, savedAt: new Date().toISOString() } })
  }

  function recordProgress(patch) {
    try {
      const current = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}')
      const next = { ...current, ...patch }
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      return next
    } catch {
      return { ...patch }
    }
  }

  function playerDisplayName() {
    try {
      const profile = JSON.parse(localStorage.getItem('meguru-salon-profile-v1') || '{}')
      return typeof profile.displayName === 'string' && profile.displayName.trim() ? profile.displayName.trim() : 'あなた'
    } catch {
      return 'あなた'
    }
  }

  function videoIntroLines() {
    const current = SCENES[sceneIndex]
    if (!current.videoIntro) return current.lines
    const playerName = playerDisplayName()
    return [
      ...current.lines.slice(0, -1),
      '画面の中から声が聞こえる...',
      '...プレイヤー認証完了。',
      `ようこそ、${playerName}様`,
      `${playerName}様のためにある方から動画が届いています。`,
      '動画？',
      '一体何だろう？',
    ]
  }

  function isAiAssistantLine() {
    if (!SCENES[sceneIndex].videoIntro) return false
    const line = videoIntroLines()[lineIndex]
    return line === '...プレイヤー認証完了。'
      || line === `ようこそ、${playerDisplayName()}様`
      || line === `${playerDisplayName()}様のためにある方から動画が届いています。`
  }

  function isLastLine() {
    return lineIndex === videoIntroLines().length - 1
  }

  function canAct() {
    return isLastLine() && Boolean(SCENES[sceneIndex].hotspot) && !typing && !transitioning && !completed && !monitorAnimating
  }

  function isWallEmblemReady() {
    return Boolean(SCENES[sceneIndex].videoIntro && lineIndex === 1 && !typing && !transitioning && !completed && !monitorAnimating && !monitorVideoStarted)
  }

  function activateWallEmblem() {
    if (!isWallEmblemReady()) return
    // 「次へ」ではなく、壁の紋章への接触を動画開始の合図にする。
    objectHotspot.hidden = true
    objectCue.hidden = true
    lineIndex = 2
    startCurrentLine()
  }

  // AIアシスタントのセリフには声をつける（ai-voice.js）。オープニングと同じく、声が終わるまで「次へ」を出さない
  function startTypewriter(text) {
    typeController?.cancel()
    voice?.stop()
    voice = null
    const token = ++lineToken
    typing = true
    updateControls()
    const aiAssistant = isAiAssistantLine()
    let textShown = false
    let voiceDone = true
    const settle = () => {
      if (token !== lineToken || !textShown || !voiceDone) return
      typing = false
      updateControls()
      if (isWallEmblemReady()) layoutImageControls()
    }
    if (aiAssistant) {
      voice = window.MeguruAiVoice?.play('scene2', text, { name: playerDisplayName() }, {
        onEnd: () => {
          if (token !== lineToken) return
          voice = null
          voiceDone = true
          settle()
        },
      }) || null
      voiceDone = !voice
    }
    const displayText = aiAssistant ? window.MeguruStory.decodeText : window.MeguruStory.typeText
    typeController = displayText(narrationText, text, {
      onComplete: () => {
        typeController = null
        textShown = true
        settle()
      },
    })
  }

  function prepareMonitorBackground() {
    const ready = new Promise((resolve) => {
      const image = new Image()
      image.onload = () => {
        if (typeof image.decode === 'function') image.decode().then(resolve).catch(resolve)
        else resolve()
      }
      image.onerror = () => resolve()
      image.src = SCENE_ASSETS.wallWithMonitor
    })
    return Promise.race([
      ready,
      new Promise((resolve) => window.setTimeout(resolve, 3000)),
    ])
  }

  function startMonitorVideo() {
    if (monitorVideoStarted) return
    monitorVideoStarted = true
    monitorAnimating = true
    monitorBackgroundReady = prepareMonitorBackground()
    scene.dataset.monitorAnimating = 'true'
    scene.dataset.monitorVideo = 'playing'
    digitalMonitor.hidden = true
    digitalMonitor.classList.remove('is-emerging')
    monitorVideoOverlay.hidden = false
    monitorVideoOverlay.classList.remove('is-finished')
    monitorVideoError.hidden = true
    window.MeguruInlineVideo?.prepare(monitorVideo)
    monitorVideo.currentTime = 0
    try {
      const saved = JSON.parse(localStorage.getItem('meguru-echo-prototype-v1') || '{}')
      monitorVideo.muted = saved.soundOn === false
    } catch {
      monitorVideo.muted = false
    }
    const attempt = monitorVideo.play()
    if (attempt) {
      attempt.catch(async () => {
        if (monitorVideo.muted) {
          monitorVideoErrorText.textContent = '自動再生できませんでした。「動画を再生する」をタップするか、このまま進んでください。'
          monitorVideoError.hidden = false
          return
        }
        monitorVideo.muted = true
        try {
          await monitorVideo.play()
        } catch {
          monitorVideoErrorText.textContent = '自動再生できませんでした。「動画を再生する」をタップするか、このまま進んでください。'
          monitorVideoError.hidden = false
        }
      })
    }
  }

  async function finishMonitorVideo() {
    if (monitorVideoFinished) return
    monitorVideoFinished = true
    saveResumePoint({ part: 'scene2', sceneIndex, lineIndex, monitorSeen: true })
    monitorVideo.pause()
    window.MeguruInlineVideo?.leaveNativeFullscreen(monitorVideo)
    // 次の背景を準備するまで、動画の最終フレームのまま待機する。
    await (monitorBackgroundReady || prepareMonitorBackground())
    sceneImage.src = SCENE_ASSETS.wallWithMonitor
    sceneImage.alt = '机の上に青いガラスモニターが表示されている書斎と、壁の亀の円環印'
    digitalMonitor.hidden = false
    digitalMonitor.style.visibility = 'hidden'
    monitorAnimating = false
    scene.dataset.monitorAnimating = 'false'
    scene.dataset.monitorVideo = 'complete'
    monitorVideoOverlay.classList.add('is-finished')
    window.setTimeout(() => {
      monitorVideoOverlay.hidden = true
      monitorVideoOverlay.classList.remove('is-finished')
    }, window.MeguruMotion.reduced() ? 0 : 240)
    updateControls()
    layoutImageControls()
  }

  function syncDigitalMonitor() {
    const current = SCENES[sceneIndex]
    digitalMonitor.hidden = !current.videoIntro
    digitalMonitor.style.visibility = current.videoIntro ? 'hidden' : ''
    digitalMonitor.classList.remove('is-emerging')
    if (current.videoIntro && lineIndex === 2 && !monitorVideoFinished) {
      monitorAnimating = true
      startMonitorVideo()
    } else {
      monitorAnimating = false
    }
    scene.dataset.monitorAnimating = String(monitorAnimating)
  }

  function startCurrentLine() {
    const current = SCENES[sceneIndex]
    saveResumePoint({ part: 'scene2', sceneIndex, lineIndex, monitorSeen: monitorVideoFinished })
    syncDigitalMonitor()
    if (current.quoteAfterDescription && lineIndex === 1) {
      typeController?.cancel()
      voice?.stop()
      voice = null
      lineToken += 1
      typing = true
      narrationText.textContent = ''
      updateControls()
      typeController = window.MeguruStory.typeText(narrationQuote, BOOK_PAGE_TEXT, {
        onComplete: () => {
          typing = false
          typeController = null
          updateControls()
        },
      })
      return
    }
    startTypewriter(videoIntroLines()[lineIndex])
  }

  function updateControls() {
    const current = SCENES[sceneIndex]
    const lastLine = isLastLine()
    const actionReady = canAct()
    const wallEmblemReady = isWallEmblemReady()
    const videoCtaReady = Boolean(current.videoIntro && lastLine)

    nextLabel.hidden = typing || lastLine || monitorAnimating || wallEmblemReady
    nextLabel.textContent = '次へ'
    narration.disabled = typing || (lastLine && !videoCtaReady) || transitioning || completed || monitorAnimating
    narration.classList.toggle('is-video-cta', videoCtaReady)
    const aiAssistantSpeaking = isAiAssistantLine()
    narration.classList.toggle('is-ai-assistant', aiAssistantSpeaking)
    narrationText.classList.toggle('is-book-quote', videoIntroLines()[lineIndex] === BOOK_PAGE_TEXT)
    narrationSpeaker.hidden = !aiAssistantSpeaking
    scene.dataset.speaker = aiAssistantSpeaking ? 'ai-assistant' : 'narration'
    const accessibleLine = current.quoteAfterDescription && lastLine ? BOOK_PAGE_TEXT : videoIntroLines()[lineIndex]
    const spokenLine = aiAssistantSpeaking ? `AIアシスタント。${accessibleLine}` : accessibleLine
    narration.setAttribute('aria-label', videoCtaReady ? `${spokenLine} 動画ページを開く` : lastLine ? spokenLine : aiAssistantSpeaking ? spokenLine : '次のセリフを表示する')
    const quoteVisible = Boolean(current.quoteAfterDescription && lastLine && !transitioning)
    narrationText.hidden = quoteVisible
    narration.classList.toggle('is-quote-only', quoteVisible)
    narrationQuote.hidden = !quoteVisible
    narrationQuote.textContent = BOOK_PAGE_TEXT

    const showHotspot = (actionReady && Boolean(current.hotspot)) || wallEmblemReady
    objectHotspot.hidden = !showHotspot
    objectHotspot.disabled = !showHotspot
    objectHotspot.tabIndex = showHotspot ? 0 : -1
    objectHotspot.setAttribute('aria-hidden', String(!showHotspot))
    objectHotspot.setAttribute('aria-label', wallEmblemReady ? '壁の紋章に触れて、動画を再生する' : current.hotspot?.label || current.action)

    objectCue.hidden = !showHotspot || !current.cue
    deskGlow.hidden = !current.deskGlow || transitioning || completed
    const showVideoLearning = Boolean(current.videoIntro) && lastLine && monitorVideoFinished && !typing && !transitioning && !completed && !monitorAnimating
    videoLearningButton.hidden = !showVideoLearning
    videoLearningButton.disabled = !showVideoLearning
    scene.dataset.scene = String(sceneIndex + 1)
    scene.dataset.deskGlow = String(!deskGlow.hidden)
    scene.dataset.cueVisible = String(!objectCue.hidden)
    scene.dataset.wallEmblemReady = String(wallEmblemReady)
    scene.dataset.bookVisible = String(Boolean(current.book))
    scene.dataset.line = String(lineIndex + 1)
    scene.dataset.actionReady = String(actionReady)
    scene.dataset.transitioning = String(transitioning)
    scene.dataset.typing = String(typing)
  }

  function getImageTransform() {
    const stageWidth = visualStage.clientWidth
    const stageHeight = visualStage.clientHeight
    if (!stageWidth || !stageHeight) return null

    const current = SCENES[sceneIndex]
    const imageWidth = current.imageWidth || sceneImage.naturalWidth || 1200
    const imageHeight = current.imageHeight || sceneImage.naturalHeight || 1600
    const positionX = current.positionX ?? IMAGE_OBJECT_POSITION.x
    const positionY = current.positionY ?? IMAGE_OBJECT_POSITION.y
    const baseScale = Math.max(stageWidth / imageWidth, stageHeight / imageHeight)
    const baseLeft = (stageWidth - imageWidth * baseScale) * positionX
    const baseTop = (stageHeight - imageHeight * baseScale) * positionY
    const wideView = stageWidth >= 900 || stageWidth / stageHeight >= 1.2
    const zoom = current.zoom ? (wideView ? current.zoom.desktopScale ?? current.zoom.scale : current.zoom.scale) : 1
    if (current.openBook && wideView) {
      return window.MeguruSceneLayout.fit({
        width: stageWidth,
        height: stageHeight,
        imageWidth,
        imageHeight,
        positionX,
        positionY,
        scaleMultiplier: zoom,
        focalX: current.zoom.x,
        focalY: current.zoom.y,
        targetX: stageWidth * (current.zoom.targetX ?? 0.5),
        targetY: stageHeight * (current.zoom.targetY ?? 0.42),
        rects: [OPEN_BOOK_RECT, PAGE_TEXT_RECT, current.cue, current.hotspot].filter(Boolean),
        enabled: true,
        bottomMargin: stageHeight <= 500 ? 164 : 237,
      })
    }
    if (!current.zoom || zoom === 1) return { scale: baseScale, left: baseLeft, top: baseTop, baseScale, baseLeft, baseTop, zoom: 1 }

    const scale = baseScale * zoom
    const targetX = stageWidth * (current.zoom.targetX ?? 0.5)
    const compactLandscape = current.openBook && stageHeight < 500 && stageWidth > stageHeight
    const targetY = stageHeight * (compactLandscape ? 0.52 : current.zoom.targetY ?? 0.42)
    return {
      scale,
      left: targetX - current.zoom.x * scale,
      top: targetY - current.zoom.y * scale,
      baseScale,
      baseLeft,
      baseTop,
      zoom,
    }
  }

  function applyImageView() {
    const view = getImageTransform()
    if (!view) return
    sceneImage.style.transformOrigin = '0 0'
    if (view.zoom === 1) {
      sceneImage.style.transform = 'none'
      return
    }
    const offsetX = view.left - view.zoom * view.baseLeft
    const offsetY = view.top - view.zoom * view.baseTop
    sceneImage.style.transform = `translate(${offsetX}px, ${offsetY}px) scale(${view.zoom})`
  }

  function placeRect(element, sourceRect, minimumSize = 0) {
    const transform = getImageTransform()
    if (!transform) return null

    const targetWidth = sourceRect.width * transform.scale
    const targetHeight = sourceRect.height * transform.scale
    const width = Math.max(minimumSize, targetWidth)
    const height = Math.max(minimumSize, targetHeight)
    const left = transform.left + sourceRect.x * transform.scale + (targetWidth - width) / 2
    const top = transform.top + sourceRect.y * transform.scale + (targetHeight - height) / 2

    element.style.left = `${left}px`
    element.style.top = `${top}px`
    element.style.width = `${width}px`
    element.style.height = `${height}px`
    return { left, top, width, height }
  }

  function placeCircle(element, sourceRect, minimumSize = 44) {
    const transform = getImageTransform()
    if (!transform) return
    const centerX = transform.left + (sourceRect.x + sourceRect.width / 2) * transform.scale
    const centerY = transform.top + (sourceRect.y + sourceRect.height / 2) * transform.scale
    const size = Math.max(minimumSize, sourceRect.width * transform.scale, sourceRect.height * transform.scale)
    element.style.left = `${centerX - size / 2}px`
    element.style.top = `${centerY - size / 2}px`
    element.style.width = `${size}px`
    element.style.height = `${size}px`
  }

  // 本を拾ってから閉じるまでは、まわりを暗くして本に視線を集める（光の中心と大きさを本に合わせる）。
  function placeSpotlight(rect, open) {
    const centerX = rect.left + rect.width / 2
    const centerY = rect.top + rect.height / 2
    const radiusX = rect.width * (open ? 0.78 : 1.1)
    const radiusY = rect.height * (open ? 0.9 : 1.2)
    bookSpotlight.style.setProperty('--spot-x', `${Math.round(centerX)}px`)
    bookSpotlight.style.setProperty('--spot-y', `${Math.round(centerY)}px`)
    bookSpotlight.style.setProperty('--spot-rx', `${Math.round(Math.max(90, radiusX))}px`)
    bookSpotlight.style.setProperty('--spot-ry', `${Math.round(Math.max(90, radiusY))}px`)
  }

  function setBox(element, rect) {
    element.style.left = `${rect.left}px`
    element.style.top = `${rect.top}px`
    element.style.width = `${rect.width}px`
    element.style.height = `${rect.height}px`
  }

  // 本を拾って手に取った場面：本を画面に大きく見せる。上の「すみかにもどる」と下の文章の枠のあいだの高さの 9 割、
  // 画面の幅の 8 割までの正方形の箱に、本の絵を入れる（拾うときは、床の本の位置から大きくなりながら持ちあがる）
  function placeHeldBook() {
    const stageRect = visualStage.getBoundingClientRect()
    if (!stageRect.width || !stageRect.height) return null
    const narrationTop = narration.getBoundingClientRect().top - stageRect.top
    const top = 60
    const bottom = Math.min(stageRect.height, narrationTop > 0 ? narrationTop : stageRect.height) - 14
    const room = Math.max(0, bottom - top)
    const size = Math.max(120, Math.min(room * 0.9, stageRect.width * 0.8, 640))
    const rect = { left: (stageRect.width - size) / 2, top: top + room / 2 - size / 2, width: size, height: size }
    setBox(bookLayer, rect)
    return rect
  }

  function layoutImageControls() {
    const current = SCENES[sceneIndex]
    applyImageView()
    if (current.videoIntro && isWallEmblemReady()) {
      const rect = placeRect(objectHotspot, current.hotspot, 44)
      if (rect && current.cue) placeCircle(objectCue, current.cue)
    } else if (current.videoIntro) {
      const monitorRect = digitalMonitor.getBoundingClientRect()
      const stageRect = visualStage.getBoundingClientRect()
      if (monitorRect.width && monitorRect.height) {
        const left = monitorRect.left - stageRect.left
        const top = monitorRect.top - stageRect.top
        objectHotspot.style.left = `${left}px`
        objectHotspot.style.top = `${top}px`
        objectHotspot.style.width = `${monitorRect.width}px`
        objectHotspot.style.height = `${monitorRect.height}px`
        const cueSize = Math.max(44, Math.min(96, monitorRect.height * 0.36, monitorRect.width * 0.55))
        objectCue.style.left = `${left + (monitorRect.width - cueSize) / 2}px`
        objectCue.style.top = `${top + (monitorRect.height - cueSize) / 2}px`
        objectCue.style.width = `${cueSize}px`
        objectCue.style.height = `${cueSize}px`
      }
    } else if (current.hotspot && !current.heldBook) {
      const rect = placeRect(objectHotspot, current.hotspot, 44)
      if (rect && current.deskGlow) placeCircle(deskGlow, current.hotspot)
      if (rect && current.cue) placeCircle(objectCue, current.cue)
    }
    const bookRect = current.openBook
      ? placeRect(openBookLayer, OPEN_BOOK_RECT)
      : current.heldBook ? placeHeldBook()
      : current.book ? placeRect(bookLayer, current.book) : null
    if (current.spotlight && bookRect) placeSpotlight(bookRect, Boolean(current.openBook))
    if (current.heldBook && bookRect) {
      // 触れる場所は本そのもの（箱のふちの余白を少し除く）、光の輪は本の真ん中に
      const inset = bookRect.width * 0.08
      setBox(objectHotspot, { left: bookRect.left + inset, top: bookRect.top + inset, width: bookRect.width - inset * 2, height: bookRect.height - inset * 2 })
      const cue = Math.min(150, Math.max(64, bookRect.width * 0.5))
      setBox(objectCue, { left: bookRect.left + (bookRect.width - cue) / 2, top: bookRect.top + (bookRect.height - cue) / 2, width: cue, height: cue })
    }

    if (!current.showPageText) return
    placeRect(pageText, PAGE_TEXT_RECT)
  }

  function renderScene() {
    const current = SCENES[sceneIndex]
    sceneImage.src = current.image
    sceneImage.alt = current.alt
    sceneImage.style.objectPosition = `${(current.positionX ?? IMAGE_OBJECT_POSITION.x) * 100}% ${(current.positionY ?? IMAGE_OBJECT_POSITION.y) * 100}%`
    bookLayer.src = current.bookPose === 'ground' ? SCENE_ASSETS.groundBook : SCENE_ASSETS.book
    bookLayer.hidden = !current.book
    bookLayer.dataset.pose = current.bookPose || ''
    openBookLayer.hidden = !current.openBook
    openBookLayer.dataset.smudged = String(Boolean(current.smudged))
    scene.dataset.zoom = current.zoom ? 'true' : 'false'
    scene.dataset.openBookVisible = String(Boolean(current.openBook))
    scene.dataset.bookSpotlight = String(Boolean(current.spotlight))
    scene.dataset.videoIntro = String(Boolean(current.videoIntro))
    pageText.textContent = BOOK_PAGE_TEXT
    pageText.hidden = !current.showPageText
    applyImageView()
    startCurrentLine()
    window.requestAnimationFrame(layoutImageControls)
  }

  function advanceNarration() {
    if (transitioning || completed) return
    if (SCENES[sceneIndex].videoIntro && isLastLine()) {
      completeScene2()
      return
    }
    if (advancing || isLastLine()) return
    advancing = true
    lineIndex += 1
    startCurrentLine()
    window.setTimeout(() => {
      advancing = false
    }, 180)
  }

  function transitionToNextScene() {
    if (!canAct() || sceneIndex >= SCENES.length - 1) return
    const current = SCENES[sceneIndex]
    const next = SCENES[sceneIndex + 1]
    if ((next.openBook && !current.openBook) || (current.openBook && !next.openBook)) window.MeguruStory.playBookOpen()
    const zoomTransition = current.image === next.image && Boolean(next.zoom)
    const bookMoving = Boolean(current.book && next.book)
    transitioning = true
    if (bookMoving) visualStage.classList.add('is-book-moving')
    updateControls()
    if (!zoomTransition) visualStage.classList.add('is-changing')

    const reducedMotion = window.MeguruMotion.reduced()
    const fadeDuration = reducedMotion ? 0 : 180
    const leadDuration = zoomTransition ? 0 : fadeDuration
    const settleDuration = zoomTransition ? (reducedMotion ? 0 : 620) : fadeDuration
    window.setTimeout(() => {
      sceneIndex += 1
      lineIndex = 0
      if (sceneIndex === 1) recordProgress({ bookFound: true })
      if (sceneIndex === 2) recordProgress({ bookCollected: true, bookCollectedAt: new Date().toISOString() })
      if (SCENES[sceneIndex].videoIntro) recordProgress({ videoIntroViewed: true })
      renderScene()
      if (!zoomTransition) window.requestAnimationFrame(() => visualStage.classList.remove('is-changing'))

      window.setTimeout(() => {
        transitioning = false
        visualStage.classList.remove('is-book-moving')
        updateControls()
        layoutImageControls()
      }, settleDuration)
    }, leadDuration)
  }

  function completeScene2() {
    if (!canAct() || sceneIndex !== SCENES.length - 1) return
    completed = true
    scene.dataset.completed = 'true'
    objectHotspot.setAttribute('aria-label', 'シーン2を完了しました')
    updateControls()

    const progress = recordProgress({
      bookFound: true,
      bookCollected: true,
      deskExamined: true,
      videoIntroViewed: true,
      videoLearningStartedAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
    })

    // 学習は簡易動画ページで行い、完了後にシーン3へ接続する。
    window.dispatchEvent(new CustomEvent('meguru:video-learning-request', {
      detail: {
        completedScene: 2,
        bookFound: true,
        deskExamined: true,
        progress,
      },
    }))

    scene.dataset.leaving = 'true'
    const reducedMotion = window.MeguruMotion.reduced()
    window.setTimeout(() => {
      window.location.assign(((window.__SITE_ROOT__||'/')+'video-learning/index.html'))
    }, reducedMotion ? 0 : 180)
  }

  function performAction() {
    if (isWallEmblemReady()) {
      activateWallEmblem()
      return
    }
    if (!canAct()) return
    if (sceneIndex === SCENES.length - 1) {
      completeScene2()
    } else {
      transitionToNextScene()
    }
  }

  narration.addEventListener('click', () => {
    if (introActive) advanceScene1Intro()
    else advanceNarration()
  })
  objectHotspot.addEventListener('click', performAction)
  videoLearningButton.addEventListener('click', completeScene2)
  sceneImage.addEventListener('load', layoutImageControls)
  monitorVideo.addEventListener('ended', finishMonitorVideo)
  monitorVideo.addEventListener('play', () => { monitorVideoError.hidden = true })
  monitorVideo.addEventListener('error', () => {
    monitorVideoErrorText.textContent = '映像を再生できませんでした。このまま進めます。'
    monitorVideoError.hidden = false
  })
  monitorVideoPlay.addEventListener('click', () => {
    monitorVideoStarted = false
    startMonitorVideo()
  })
  monitorVideoContinue.addEventListener('click', finishMonitorVideo)
  window.addEventListener('resize', layoutImageControls, { passive: true })
  window.addEventListener('orientationchange', layoutImageControls, { passive: true })

  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(layoutImageControls)
    observer.observe(visualStage)
  }

  for (const item of SCENES.slice(1)) {
    const preload = new Image()
    preload.src = item.image
  }
  for (const source of [SCENE_ASSETS.book, SCENE_ASSETS.groundBook]) {
    const preload = new Image()
    preload.src = source
  }

  // 続きから見る：シーン1はト書きの位置、シーン2は場面とセリフの位置に戻す
  const resumePoint = (() => {
    if (!RESUME_MODE) return null
    const saved = savedProgress()
    if (saved.completedAt || !saved.resume || typeof saved.resume !== 'object') return null
    return saved.resume
  })()
  // シーン2へ進んだあとも、アドレスは ?start=scene1 のまま（再読み込みしたときもシーン2の続きから）
  if (resumePoint?.part === 'scene2') introActive = false
  if (introActive && resumePoint?.part === 'scene1') {
    const line = Math.floor(Number(resumePoint.line))
    if (Number.isFinite(line) && line > 0) {
      introLineIndex = Math.min(line, INTRO_LINES.length - 1)
      const prelude = Math.floor(Number(resumePoint.prelude))
      // 「...」は「それは...」の次に3回出る
      introPreludeIndex = introLineIndex === INTRO_LINES.length - 2 && prelude >= 0 && prelude < INTRO_PRELUDES.length ? prelude : -1
    }
  } else if (!introActive && resumePoint?.part === 'scene2') {
    const index = Math.floor(Number(resumePoint.sceneIndex))
    if (Number.isFinite(index) && index >= 0 && index < SCENES.length) {
      sceneIndex = index
      let line = Math.max(0, Math.min(Math.floor(Number(resumePoint.lineIndex)) || 0, videoIntroLines().length - 1))
      if (SCENES[sceneIndex].videoIntro) {
        // モニターの映像を見終えていれば、映像のあとの書斎から。見る前なら、壁の紋章に触れるところから
        if (resumePoint.monitorSeen === true && line >= 2) {
          monitorVideoStarted = true
          monitorVideoFinished = true
        } else if (line >= 2) line = 1
      }
      lineIndex = line
    }
  }

  // 見終える前は、再読み込みしても続きから見られるように、アドレスに印をつけておく
  if (!RESUME_MODE && !savedProgress().completedAt) {
    try {
      const url = new URL(window.location.href)
      url.searchParams.set('resume', '1')
      window.history.replaceState(window.history.state, '', url)
    } catch { /* 印がなくても、トップページから続きを見られる */ }
  }

  window.MeguruStory.registerBgm(introActive ? '../scene1/assets/scene1-bgm.mp3' : './assets/scene2-bgm.mp3')
  window.MeguruStory.bindClickSound(document)
  if (introActive) {
    // 「...」で少しずつ大きくしたBGMの強さも戻す
    const intensity = introPreludeIndex > 0 ? INTRO_BGM_INTENSITY[introPreludeIndex - 1]
      : introPreludeIndex < 0 && introLineIndex === INTRO_LINES.length - 1 ? INTRO_BGM_INTENSITY[INTRO_BGM_INTENSITY.length - 1]
      : 1
    if (intensity !== 1) window.MeguruStory.setBgmIntensity(intensity)
    startScene1Intro()
  } else {
    scene.dataset.scene1Intro = 'complete'
    scene.dataset.awakening = 'complete'
    renderScene()
    if (monitorVideoFinished) {
      sceneImage.src = SCENE_ASSETS.wallWithMonitor
      sceneImage.alt = '机の上に青いガラスモニターが表示されている書斎と、壁の亀の円環印'
      scene.dataset.monitorVideo = 'complete'
      updateControls()
    }
  }
})()
