(() => {
  'use strict'

  const STORAGE_KEY = 'meguru-scene6-progress-v1'
  const MAIN_STORAGE_KEY = 'meguru-echo-prototype-v1'
  const PREVIEW_MODE = new URLSearchParams(window.location.search).get('preview') === '1'

  const ASSETS = Object.freeze({
    desk: ((window.__SITE_ROOT__||'/')+'meguru/assets/morning-garden.webp'),
    fullDragon: './assets/dragon-scene6.png',
    book: '../scene2/assets/learning-book-clean.webp',
  })
  const DRAGON = { x: 212, y: 900, width: 600, height: 518 }
  const EMBLEM = { x: 512, y: 1159, width: 75, height: 75 }
  const BOOK = { x: 452, y: 650, width: 295, height: 400 }
  const GLOW = { x: 250, y: 460, width: 700, height: 800 }

  const STAGES = Object.freeze([
    { id: 's1', dragon: true, status: true, next: 1, lines: ['ドラゴンが、ゆっくりと翼を広げた。', 'その目に、はっきりと力が戻っている。'] },
    { id: 's2', dragon: true, speaker: true, choices: true, lines: ['……もう、大丈夫。', '体が、こんなに軽い。', '君が何度も学んで、教えてくれたからだね。', '……それに、さっきまで読めなかった記憶も。', '今なら、開ける気がする。'] },
    { id: 's3', book: true, speaker: true, action: '記憶をたどる', nextLabel: '記憶をたどる', lines: ['前には読めなかったページが、はっきりと見える。', '……読める。', 'ここへ来る前のことも、思い出せる。'] },
    // 回想は、学びの書（エコーの本）がひらいて、絵本として見せる（memory-book.js）。一つの場面が見開き一枚、セリフは本の下に一文ずつ。
    // plate：見開きの絵（memory-book.js の PLATES）。2026年12月：セリフの量を半分ほどに絞った（41文 → 18文）。
    { id: 's4-intro', plate: 'sky', memory: true, speaker: true, next: 4, lines: [
      'あの時の僕は、広い空を飛んでいた。',
      'まだ知らない場所へ向かって。',
    ] },
    { id: 's4a', plate: 'branch', memory: true, speaker: true, next: 5, lines: [
      '胸元には、大切な人へ届ける卵。',
      'そのとき、折れた枝が翼に当たった。',
      'とっさに、翼で卵を包んだ。',
      '卵だけは、落としたくなかった。',
    ] },
    { id: 's4b', plate: 'fall', memory: true, speaker: true, next: 6, lines: [
      'そのまま、地面へ落ちた。',
      '強い衝撃。でも、卵は無事だった。',
    ] },
    { id: 's4c', plate: 'shelter', memory: true, speaker: true, next: 7, lines: [
      'けれど、翼も足も動かなかった。',
      '学びを受け取りに行くことも、できない。',
      'だから卵を、体の中にそっと隠した。',
    ] },
    { id: 's4d', plate: 'time', memory: true, speaker: true, next: 8, lines: [
      '長い、長い時間が流れた。',
      '力も、記憶の文字も、弱まっていった。',
      'それでも、卵のことは忘れなかった。',
    ] },
    { id: 's4e', plate: 'book', memory: true, speaker: true, next: 9, lines: [
      'いつの間にか、僕は本の姿で眠っていた。',
      'そこへ、君が来てくれた。',
      '君の学びが、僕をもう一度ひらいてくれた。',
      '忘れられない一日だよ。',
    ] },
    { id: 's5', dragon: true, speaker: true, next: 10, lines: [
      '……そうか。全部、思い出した。',
      'あの子の未来を、届けたかったんだ。',
    ] },
    { id: 's6', dragon: true, speaker: true, action: '記録を閉じる', lines: ['君が新しい学びを届けてくれたから、また、開けるようになったんだね。', '記憶はずっと、ここに残っていたんだ。', '君が教えてくれたことも、ちゃんと残っているよ。'] },
    { id: 's7', dragon: true, speaker: true, next: 12, lines: ['……そうだ。', '僕は……卵を届けに来たんだ。'] },
    { id: 's8', dragon: true, speaker: true, choices: true, lines: ['君に、見せたいものがある。'] },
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
  const bindingGlow = document.getElementById('binding-glow')
  const dragonLayer = document.getElementById('dragon-layer')
  const dragonEmblem = document.getElementById('dragon-emblem')
  const bookLayer = document.getElementById('book-layer')
  const recoveryStatus = document.getElementById('recovery-status')
  const BOOK_STAGE = STAGES.findIndex((stage) => stage.id === 's3')
  const AFTER_MEMORY = STAGES.findIndex((stage) => stage.id === 's5')
  const MEMORY_STAGES = STAGES.filter((stage) => stage.memory)

  function readProgress() {
    try { return { ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') } } catch { return {} }
  }
  let progress = PREVIEW_MODE ? { stage: 's1', lineIndex: 0 } : readProgress()
  function writeProgress(patch) {
    progress = { ...progress, ...patch, updatedAt: new Date().toISOString() }
    if (PREVIEW_MODE) return
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(progress)) } catch { /* 現在の画面は継続 */ }
  }

  function mainState() {
    try { return JSON.parse(localStorage.getItem(MAIN_STORAGE_KEY) || '{}') } catch { return {} }
  }
  if (!PREVIEW_MODE && mainState().dragonVitality !== 100 && progress.recoverySnapshot !== 100) {
    window.location.replace((window.__SITE_ROOT__||'/'))
    return
  }

  let stageIndex = Math.max(0, STAGES.findIndex((item) => item.id === progress.stage))
  if (progress.nextSceneReady) stageIndex = STAGES.length - 1
  let lineIndex = Math.max(0, Math.min(Number(progress.lineIndex) || 0, STAGES[stageIndex].lines.length - 1))
  let typing = false
  let typeController = null
  let advancing = false
  let transitioning = false
  let memoryBook = null
  let refocusNarration = false

  if (!PREVIEW_MODE && !progress.recoverySnapshot) {
    writeProgress({ recoverySnapshot: 100, recoveryAchievedAt: new Date().toISOString() })
  }

  function currentStage() { return STAGES[stageIndex] }
  function isLastLine() { return lineIndex === currentStage().lines.length - 1 }
  function canAct() { return Boolean(currentStage().action) && isLastLine() && !typing && !transitioning }

  function startTypewriter(text) {
    typeController?.cancel()
    typing = true
    updateControls()
    typeController = window.MeguruStory.typeText(narrationText, text, {
      onComplete: () => {
        typing = false
        typeController = null
        updateControls()
        if (refocusNarration) {
          refocusNarration = false
          const active = document.activeElement
          if ((!active || active === document.body) && !narration.disabled) narration.focus({ preventScroll: true })
        }
      },
    })
  }

  function renderChoices() {
    choiceGroup.replaceChildren()
    const id = currentStage().id
    const items = id === 's2'
      ? [{ id: 'open', label: '記録を開く' }, { id: 'later', label: 'あとで開く' }]
      : [{ id: 'follow', label: 'ドラゴンについていく' }, { id: 'later', label: 'あとで話を聞く' }]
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
    const actionReady = canAct()
    const choicesReady = Boolean(current.choices) && last && !typing && !transitioning
    narration.disabled = typing || transitioning || (current.action && last) || (current.choices && last)
    nextLabel.hidden = typing || transitioning || (current.action && last) || (current.choices && last)
    nextLabel.textContent = '次へ'
    narration.setAttribute('aria-label', '次のセリフを表示する')
    const echoDialogue = Boolean(current.speaker)
    speaker.hidden = !echoDialogue
    speaker.textContent = current.memory ? 'エコー' : 'ドラゴン'
    scene.dataset.echoDialogue = String(echoDialogue)
    actionButton.textContent = current.action || ''
    actionButton.hidden = !current.action || !last || typing
    actionButton.disabled = !actionReady
    choiceGroup.hidden = !choicesReady
    recoveryStatus.hidden = !current.status

    scene.dataset.stage = current.id
    scene.dataset.preview = String(PREVIEW_MODE)
    scene.dataset.line = String(lineIndex + 1)
    scene.dataset.typing = String(typing)
    scene.dataset.transitioning = String(transitioning)
    scene.dataset.dragon = String(Boolean(current.dragon))
    scene.dataset.memory = String(Boolean(current.memory))
    scene.dataset.completed = String(progress.completed === true)
    scene.dataset.nextSceneReady = String(progress.nextSceneReady === true)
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
    // 庭の場面は、ドラゴンでも本でも同じ位置の芝生を映す。
    const positionY = 0.9
    const rects = current.book ? [BOOK] : []
    const transform = sceneTransform(rects, positionY)
    placeRect(bindingGlow, GLOW, transform)
    if (current.dragon) {
      const screenRect = window.MeguruSceneLayout.dragonRect({
        width,
        height,
        aspectRatio: dragonLayer.naturalWidth && dragonLayer.naturalHeight
          ? dragonLayer.naturalWidth / dragonLayer.naturalHeight
          : DRAGON.width / DRAGON.height,
        enabled: wideView,
      })
      Object.assign(dragonLayer.style, {
        left: `${screenRect.left}px`, top: `${screenRect.top}px`,
        width: `${screenRect.width}px`, height: `${screenRect.height}px`,
      })
      placeRect(dragonEmblem, EMBLEM, transform)
    }
    // 本が表示される前から位置を決めておき、切り替えの瞬間に原寸の本が映らないようにする。
    window.MeguruSceneLayout.placeGroundBook(bookLayer, visualStage, document.querySelector('.story-panel'))
  }

  // quiet：セリフを打ちださずに場面だけ用意する（絵本が閉じて庭へ戻るとき、絵本が消えてから打ちはじめる）
  function renderStage(options = {}) {
    const current = currentStage()
    if (current.id === 's7' || current.id === 's8') prepareEggIntro()
    sceneImage.src = ASSETS.desk
    sceneImage.alt = current.dragon ? '庭の机の前で、元気を取り戻したドラゴンがいる' : '現在の学びの書が開かれ、古い記憶が読める状態です'
    dragonLayer.hidden = !current.dragon
    dragonEmblem.hidden = true
    bookLayer.hidden = !current.book
    bindingGlow.hidden = !current.dragon && !current.book
    renderChoices()
    if (options.quiet) {
      typeController?.cancel()
      typeController = null
      narrationText.textContent = ''
      typing = true
      updateControls()
    } else {
      updateControls()
      startTypewriter(current.lines[lineIndex])
    }
    window.requestAnimationFrame(layoutImageControls)
  }

  function goToStage(nextIndex) {
    if (transitioning) return
    typeController?.cancel()
    typing = false
    transitioning = true
    updateControls()
    // 庭の場面どうしなので背景は暗くせず、イラストとセリフだけを切り替える。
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

  // 回想：エコーの学びの書がひらいて、絵本になる（memory-book.js）。読み終えるか「スキップ」で本が閉じ、庭（s5）へ戻る。
  // intro：表紙がひらくところから。false なら、途中で離れた見開き・セリフから（ひらいた本で）始める。
  function openMemoryBook({ intro, spread = 0, line = 0 }) {
    if (memoryBook) return
    typeController?.cancel()
    typing = false
    transitioning = true
    updateControls()
    const returnToGarden = () => {
      stageIndex = AFTER_MEMORY
      lineIndex = 0
      writeProgress({ stage: currentStage().id, lineIndex: 0 })
      transitioning = false
      // 絵本の陰で本からドラゴンへ入れ替えるので、共通の入れ替えディゾルブ（scene-light.js）は重ねない
      // （重ねると、絵本が消えていくあいだドラゴンが隠れたままになる）。変化の知らせを受けたあとで印を外す
      visualStage.dataset.entityDissolveSkip = 'true'
      renderStage({ quiet: true })
      window.setTimeout(() => { delete visualStage.dataset.entityDissolveSkip }, 0)
    }
    if (!window.MeguruMemoryBook) {
      // 絵本の部品を読みこめなかったときは、回想を飛ばして物語を続ける
      returnToGarden()
      startTypewriter(currentStage().lines[lineIndex])
      return
    }
    memoryBook = window.MeguruMemoryBook.open({
      spreads: MEMORY_STAGES.map((stage) => ({ plate: stage.plate, lines: stage.lines })),
      spread,
      line,
      intro,
      reduced: window.MeguruMotion.reduced(),
      scene,
      onLine: (index, at) => writeProgress({ stage: MEMORY_STAGES[index].id, lineIndex: at }),
      onReturn: returnToGarden,
      onClosed: () => {
        memoryBook = null
        // 絵本へ移していた操作先を、庭のセリフ（読み進めるボタン）へ戻す（キーボードでも続けて読めるように）。
        // ボタンは文字を打ち終えるまで押せないので、打ち終えたところで戻す
        refocusNarration = true
        startTypewriter(currentStage().lines[lineIndex])
      },
    })
  }

  function advanceNarration() {
    if (transitioning) return
    if (advancing) return
    if (!isLastLine()) {
      advancing = true
      lineIndex += 1
      writeProgress({ stage: currentStage().id, lineIndex })
      startTypewriter(currentStage().lines[lineIndex])
      window.setTimeout(() => { advancing = false }, 180)
      return
    }
    if (typeof currentStage().next === 'number') goToStage(currentStage().next)
  }

  function performAction() {
    if (!canAct()) return
    if (currentStage().id === 's3') openMemoryBook({ intro: true })
    else if (currentStage().id === 's6') goToStage(11)
  }

  function chooseInteraction(id) {
    if (transitioning || typing) return
    if (id === 'open') goToStage(2)
    else if (id === 'later') {
      // 見終えたことにはしない（トップページの「次の一歩」から、この場面の続きを見られる）
      writeProgress({ stage: currentStage().id, lineIndex, deferred: true })
      window.location.assign((window.__SITE_ROOT__||'/'))
    } else if (id === 'follow') {
      if (!progress.completed) writeProgress({ completed: true, completedAt: new Date().toISOString() })
      if (!progress.nextSceneReady) writeProgress({ nextSceneReady: true, nextScene: 'egg-gift' })
      if (!PREVIEW_MODE) {
        window.dispatchEvent(new CustomEvent('meguru:scene7-request', {
          detail: { completedScene: 6, nextScene: 'egg-gift', recoverySnapshot: 100 },
        }))
      }
      const scene7 = (window.__SITE_ROOT__||'/')+'meguru/scene7/index.html'
      const destination = PREVIEW_MODE ? `${scene7}?preview=1` : scene7
      const afterIntro = PREVIEW_MODE ? `${scene7}?preview=1&intro=done` : `${scene7}?intro=done`
      // 卵を取り出す映像は、押したこのページで流す（押した操作の中で始めると、iPhone でも最初から音が出る）
      playEggIntroThen(afterIntro, destination)
    }
  }

  let eggIntro = null
  function prepareEggIntro() {
    if (eggIntro) return eggIntro
    const overlay = document.createElement('section')
    overlay.className = 'egg-intro-overlay'
    overlay.setAttribute('aria-label', '身体から卵を出すドラゴンの映像')
    overlay.hidden = true
    overlay.innerHTML = `<canvas class="video-ambient" width="96" height="54" aria-hidden="true"></canvas>
      <img class="egg-intro-poster" src="./assets/egg-intro-poster.webp" alt="" width="1280" height="720" draggable="false" aria-hidden="true">
      <video poster="./assets/egg-intro-poster.webp" playsinline disablepictureinpicture disableremoteplayback preload="auto" tabindex="-1" aria-label="身体から卵を出すドラゴンの動画" data-inline-story-video="true" data-inline-audio="./assets/egg-intro-audio.mp3">
        <source src="./assets/egg-intro.webm" type="video/webm">
        <source src="./assets/egg-intro.mp4" type="video/mp4">
      </video>`
    document.body.appendChild(overlay)
    const video = overlay.querySelector('video')
    window.MeguruVideoAmbient?.attach(video, overlay.querySelector('canvas'))
    eggIntro = { overlay, video }
    return eggIntro
  }

  function playEggIntroThen(afterUrl, fallbackUrl) {
    const { overlay, video } = prepareEggIntro()
    if (!overlay.hidden) return
    let left = false
    const leave = (url) => {
      if (left) return
      left = true
      scene.dataset.leaving = 'true'
      window.location.assign(url)
    }
    // 見終えたら、シーン7は映像を省いて物語から始める。流せなかったときは、シーン7で映像から見られる。
    const finished = () => leave(afterUrl)
    const failed = () => leave(fallbackUrl)
    const soundOn = mainState().soundOn !== false
    video.muted = !soundOn
    video.addEventListener('ended', finished, { once: true })
    video.addEventListener('error', failed, { once: true })
    video.querySelector('source:last-of-type')?.addEventListener('error', failed, { once: true })
    video.addEventListener('playing', () => {
      const ready = () => overlay.classList.add('is-frame-ready')
      if (typeof video.requestVideoFrameCallback === 'function') video.requestVideoFrameCallback(ready)
      else window.requestAnimationFrame(() => window.requestAnimationFrame(ready))
    }, { once: true })
    // 音を消して流れているときは、画面に触れると音が出る
    overlay.addEventListener('pointerdown', () => { if (soundOn && video.muted) video.muted = false })
    overlay.hidden = false
    window.MeguruStory.stopBgm(500)
    try { video.currentTime = 0 } catch { /* 読み込み後も最初から流れる */ }
    const attempt = video.play()
    if (attempt?.catch) {
      attempt.catch(() => {
        if (left) return
        if (video.muted) { failed(); return }
        // それでも音つきで始められない環境では、音を消して映像だけ流す
        video.muted = true
        video.play().catch(failed)
      })
    }
    // 映像がまったく始まらないときは、シーン7へ進んで、そちらで流す
    window.setTimeout(() => { if (!left && !(video.currentTime > 0)) failed() }, 15000)
  }

  narration.addEventListener('click', advanceNarration)
  actionButton.addEventListener('click', performAction)
  sceneImage.addEventListener('load', layoutImageControls)
  window.addEventListener('resize', layoutImageControls, { passive: true })
  window.addEventListener('orientationchange', layoutImageControls, { passive: true })
  if ('ResizeObserver' in window) new ResizeObserver(layoutImageControls).observe(visualStage)
  // 回想の絵本の絵と音は、ページを読みこみ終えてから先に取りよせておく（本をひらいたときに、白い紙が見えないように）。
  // 「記憶をたどる」の場面から始まるときは、すぐ本をひらけるので、待たずに取りよせる
  const preloadMemoryBook = () => window.setTimeout(() => window.MeguruMemoryBook?.preload(), currentStage().id === 's3' ? 0 : 1200)
  if (document.readyState === 'complete') preloadMemoryBook()
  else window.addEventListener('load', preloadMemoryBook, { once: true })

  // BGMはシーンの最初から流す（ブラウザが自動再生を止めた場合は、最初のタップで始まる）。
  window.MeguruStory.registerBgm('./assets/scene6-bgm.mp3')
  window.MeguruStory.bindClickSound(document)
  // 回想の途中で離れたときは、庭（本の場面）を後ろに置いて、絵本をその見開き・セリフからひらく
  const resumeMemory = currentStage().memory
    ? { spread: MEMORY_STAGES.indexOf(currentStage()), line: lineIndex }
    : null
  if (resumeMemory) {
    stageIndex = BOOK_STAGE
    lineIndex = STAGES[BOOK_STAGE].lines.length - 1
    renderStage({ quiet: true })
    openMemoryBook({ intro: false, ...resumeMemory })
  } else {
    renderStage()
  }
})()
