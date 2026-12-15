(() => {
  'use strict'

  const STORAGE_KEY = 'meguru-scene6-progress-v1'
  const MAIN_STORAGE_KEY = 'meguru-echo-prototype-v1'
  const PREVIEW_MODE = new URLSearchParams(window.location.search).get('preview') === '1'

  const ASSETS = Object.freeze({
    desk: ((window.__SITE_ROOT__||'/')+'meguru/assets/morning-garden.webp'),
    fullDragon: './assets/dragon-scene6.png',
    book: '../scene2/assets/learning-book-clean.webp',
    valleyFlight: './assets/memory-valley-flight-wide.webp',
    flight: './assets/memory-flight-wide.webp',
    accident: './assets/memory-accident-wide.webp',
    shelter: './assets/memory-egg-shelter-wide.webp',
    time: './assets/memory-time-passing-wide.webp',
    discovery: './assets/memory-book-discovery-wide.webp',
  })
  const DRAGON = { x: 212, y: 900, width: 600, height: 518 }
  const EMBLEM = { x: 512, y: 1159, width: 75, height: 75 }
  const BOOK = { x: 452, y: 650, width: 295, height: 400 }
  const GLOW = { x: 250, y: 460, width: 700, height: 800 }

  const STAGES = Object.freeze([
    { id: 's1', dragon: true, status: true, next: 1, lines: ['ドラゴンが、ゆっくりと翼を広げた。', 'その目に、はっきりと力が戻っている。'] },
    { id: 's2', dragon: true, speaker: true, choices: true, lines: ['……もう、大丈夫。', '体が、こんなに軽い。', '君が何度も学んで、教えてくれたからだね。', '……それに、さっきまで読めなかった記憶も。', '今なら、開ける気がする。'] },
    { id: 's3', book: true, speaker: true, action: '記憶をたどる', nextLabel: '記憶をたどる', lines: ['前には読めなかったページが、はっきりと見える。', '……読める。', 'ここへ来る前のことも、思い出せる。'] },
    // 回想は、短い一文ずつ切り替えて見せる（一度に出す文は、おおよそ20字まで）。
    // 2026年12月：セリフの量を半分ほどに絞った（41文 → 18文）。
    { id: 's4-intro', image: ASSETS.valleyFlight, memory: true, speaker: true, next: 4, lines: [
      'あの時の僕は、広い空を飛んでいた。',
      'まだ知らない場所へ向かって。',
    ] },
    { id: 's4a', image: ASSETS.flight, memory: true, speaker: true, next: 5, lines: [
      '胸元には、大切な人へ届ける卵。',
      'そのとき、折れた枝が翼に当たった。',
      'とっさに、翼で卵を包んだ。',
      '卵だけは、落としたくなかった。',
    ] },
    { id: 's4b', image: ASSETS.accident, memory: true, speaker: true, next: 6, lines: [
      'そのまま、地面へ落ちた。',
      '強い衝撃。でも、卵は無事だった。',
    ] },
    { id: 's4c', image: ASSETS.shelter, memory: true, speaker: true, next: 7, lines: [
      'けれど、翼も足も動かなかった。',
      '学びを受け取りに行くことも、できない。',
      'だから卵を、体の中にそっと隠した。',
    ] },
    { id: 's4d', image: ASSETS.time, memory: true, speaker: true, next: 8, lines: [
      '長い、長い時間が流れた。',
      '力も、記憶の文字も、弱まっていった。',
      'それでも、卵のことは忘れなかった。',
    ] },
    { id: 's4e', image: ASSETS.discovery, memory: true, speaker: true, next: 9, lines: [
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
  const memoryBackdrop = document.getElementById('memory-artwork-backdrop')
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
  const memoryLabel = document.getElementById('memory-label')
  const recoveryStatus = document.getElementById('recovery-status')
  const memoryNoise = document.getElementById('memory-sequence-noise')
  const memoryNoiseContext = memoryNoise.getContext('2d')
  const memoryNoiseImage = memoryNoiseContext?.createImageData(memoryNoise.width, memoryNoise.height) ?? null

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
  let memoryAtmosphereActive = false
  let memoryNoiseFrame = 0
  let memoryNoiseLastFrame = 0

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
    memoryLabel.hidden = !current.memory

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
    // 庭の場面は、ドラゴンでも本でも同じ位置の芝生を映す（記憶の原画だけは別の構図）。
    const positionY = current.memory ? 0.4 : 0.9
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

  function renderMemoryNoise() {
    if (!memoryNoiseContext || !memoryNoiseImage) return
    const { width, height } = memoryNoise
    const pixels = memoryNoiseImage.data
    for (let y = 0; y < height; y += 1) {
      const rowBrightness = Math.random() < 0.06 ? 0.36 : 1
      for (let x = 0; x < width; x += 1) {
        const index = (y * width + x) * 4
        const value = Math.floor(Math.random() * 256 * rowBrightness)
        pixels[index] = value
        pixels[index + 1] = value
        pixels[index + 2] = value
        pixels[index + 3] = 255
      }
    }
    memoryNoiseContext.putImageData(memoryNoiseImage, 0, 0)
  }

  function stopMemoryNoise() {
    window.cancelAnimationFrame(memoryNoiseFrame)
    memoryNoiseFrame = 0
    memoryNoiseLastFrame = 0
  }

  function startMemoryNoise() {
    stopMemoryNoise()
    renderMemoryNoise()
    if (window.MeguruMotion.reduced()) return
    const animate = (timestamp) => {
      if (!memoryAtmosphereActive) {
        stopMemoryNoise()
        return
      }
      if (timestamp - memoryNoiseLastFrame >= 90) {
        renderMemoryNoise()
        memoryNoiseLastFrame = timestamp
      }
      memoryNoiseFrame = window.requestAnimationFrame(animate)
    }
    memoryNoiseFrame = window.requestAnimationFrame(animate)
  }

  function syncMemoryAtmosphere(active) {
    memoryNoise.hidden = !active
    if (active) visualStage.dataset.memoryAtmosphere = 'true'
    else delete visualStage.dataset.memoryAtmosphere
    if (memoryAtmosphereActive === active) return
    memoryAtmosphereActive = active
    if (active) {
      startMemoryNoise()
      window.MeguruStory.startSandstorm()
    } else {
      stopMemoryNoise()
      window.MeguruStory.stopSandstorm()
    }
  }

  function makeMemoryDissolveClone(source, kind, phase) {
    const clone = source.cloneNode(true)
    clone.removeAttribute('id')
    clone.hidden = false
    clone.setAttribute('aria-hidden', 'true')
    const cloneClass = kind === 'image'
      ? 'memory-image-dissolve-clone'
      : kind === 'backdrop' ? 'memory-backdrop-dissolve-clone' : 'memory-entity-dissolve-clone'
    clone.classList.add(cloneClass, `is-${phase}`)
    if (kind === 'image' && /memory-(?:valley-flight|flight|accident|egg-shelter|time-passing|book-discovery)(?:-wide)?\.(?:png|webp)/.test(source.currentSrc || source.src)) {
      clone.classList.add('is-memory-artwork')
    }
    clone.style.setProperty('visibility', 'visible', 'important')
    clone.style.transition = 'none'
    clone.style.pointerEvents = 'none'
    return clone
  }

  async function decodeImage(src) {
    const loader = new Image()
    loader.src = src
    try { if (typeof loader.decode === 'function') await loader.decode() } catch { /* 読み込み済み画像で続行 */ }
    return loader
  }

  async function runMemoryDissolve(nextIndex) {
    const nextStage = STAGES[nextIndex]
    // 次の背景と、一緒に現れるドラゴン・本も先に絵を用意しておく（溶け込む途中で抜けて見えないように）。
    const [loader] = await Promise.all([
      decodeImage(nextStage.image || ASSETS.desk),
      nextStage.dragon ? decodeImage(dragonLayer.currentSrc || dragonLayer.src) : null,
      nextStage.book ? decodeImage(bookLayer.currentSrc || bookLayer.src) : null,
    ])

    const commitWithoutDissolve = () => {
      stageIndex = nextIndex
      lineIndex = 0
      writeProgress({ stage: currentStage().id, lineIndex: 0 })
      renderStage()
      transitioning = false
      updateControls()
      layoutImageControls()
    }
    if (!loader.naturalWidth) {
      commitWithoutDissolve()
      return
    }

    const oldImage = makeMemoryDissolveClone(sceneImage, 'image', 'old')
    const oldBackdrop = !memoryBackdrop.hidden ? makeMemoryDissolveClone(memoryBackdrop, 'backdrop', 'old') : null
    const oldBook = !bookLayer.hidden ? makeMemoryDissolveClone(bookLayer, 'entity', 'old') : null
    const oldDragon = !dragonLayer.hidden ? makeMemoryDissolveClone(dragonLayer, 'entity', 'old') : null
    visualStage.dataset.memoryDissolve = 'preparing'
    stageIndex = nextIndex
    lineIndex = 0
    writeProgress({ stage: currentStage().id, lineIndex: 0 })
    renderStage()
    // 複製する前に、現れるドラゴンや本を今の画面の位置に合わせておく。
    layoutImageControls()

    const newImage = makeMemoryDissolveClone(sceneImage, 'image', 'new')
    const newBackdrop = nextStage.memory ? makeMemoryDissolveClone(memoryBackdrop, 'backdrop', 'new') : null
    const newBook = nextStage.book ? makeMemoryDissolveClone(bookLayer, 'entity', 'new') : null
    // 回想から庭へ戻るとき、ドラゴンも庭と一緒にゆっくり現れる（先にくっきり映って、庭に隠れ、また出る…を防ぐ）。
    const newDragon = nextStage.dragon ? makeMemoryDissolveClone(dragonLayer, 'entity', 'new') : null
    const glowShown = !bindingGlow.hidden
    const visibility = [
      sceneImage,
      ...(newBackdrop ? [memoryBackdrop] : []),
      ...(newBook ? [bookLayer] : []),
      ...(newDragon ? [dragonLayer] : []),
      ...(glowShown ? [bindingGlow] : []),
    ].map((element) => ({
      element,
      value: element.style.visibility,
      priority: element.style.getPropertyPriority('visibility'),
    }))
    for (const { element } of visibility) element.style.setProperty('visibility', 'hidden', 'important')
    const clones = [oldBackdrop, oldImage, oldBook, oldDragon, newBackdrop, newImage, newBook, newDragon].filter(Boolean)
    visualStage.append(...clones)
    syncMemoryAtmosphere(true)

    window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      visualStage.dataset.memoryDissolve = 'running'
      window.setTimeout(() => {
        for (const { element, value, priority } of visibility) {
          if (value) element.style.setProperty('visibility', value, priority)
          else element.style.removeProperty('visibility')
        }
        for (const clone of clones) clone.remove()
        // 庭に戻りきってから、ドラゴンのまわりの光をふわっと灯し直す。
        if (glowShown && !bindingGlow.hidden && !window.MeguruMotion.reduced()) {
          bindingGlow.style.animation = 'none'
          void bindingGlow.offsetWidth
          bindingGlow.style.removeProperty('animation')
        }
        delete visualStage.dataset.memoryDissolve
        transitioning = false
        syncMemoryAtmosphere(Boolean(currentStage().memory))
        updateControls()
        layoutImageControls()
      }, 1290)
    }))
  }

  function renderStage() {
    const current = currentStage()
    if (current.id === 's7' || current.id === 's8') prepareEggIntro()
    sceneImage.src = current.image || ASSETS.desk
    // 横長に描き広げた記憶の絵は、PCでは画面いっぱいに、縦長の画面では中央を切り抜いて見せる
    sceneImage.classList.toggle('is-wide-memory', Boolean(current.memory) && /-wide\.(?:png|webp)$/.test(sceneImage.src))
    sceneImage.alt = current.memory ? '庭の学び舎で、ドラゴンに残っていた旅の記憶をたどっている' : current.dragon ? '庭の机の前で、元気を取り戻したドラゴンがいる' : '現在の学びの書が開かれ、古い記憶が読める状態です'
    memoryBackdrop.hidden = !current.memory
    if (current.memory) memoryBackdrop.src = current.image
    dragonLayer.hidden = !current.dragon
    dragonEmblem.hidden = true
    bookLayer.hidden = !current.book
    bindingGlow.hidden = !current.dragon && !current.book
    syncMemoryAtmosphere(Boolean(current.memory) || Boolean(visualStage.dataset.memoryDissolve))
    renderChoices()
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
    const memoryDissolve = (currentStage().memory || STAGES[nextIndex].memory) && !window.MeguruMotion.reduced()
    if (memoryDissolve) {
      void runMemoryDissolve(nextIndex)
      return
    }
    const sameBackground = (currentStage().image || ASSETS.desk) === (STAGES[nextIndex].image || ASSETS.desk)
    // 同じ庭が続く場面では背景を暗くせず、イラストとセリフだけを切り替える。
    visualStage.classList.toggle('is-changing', !sameBackground)
    const duration = window.MeguruMotion.reduced() ? 0 : 180
    window.setTimeout(() => {
      stageIndex = nextIndex
      lineIndex = 0
      writeProgress({ stage: currentStage().id, lineIndex: 0 })
      renderStage()
      if (!sameBackground) window.requestAnimationFrame(() => visualStage.classList.remove('is-changing'))
      window.setTimeout(() => {
        transitioning = false
        updateControls()
        layoutImageControls()
      }, duration)
    }, duration)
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
    if (currentStage().id === 's3') goToStage(3)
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
  window.addEventListener('pagehide', () => {
    stopMemoryNoise()
    window.MeguruStory.stopSandstorm()
  }, { once: true })

  for (const source of [ASSETS.valleyFlight, ASSETS.flight, ASSETS.accident, ASSETS.shelter, ASSETS.time, ASSETS.discovery]) {
    const preload = new Image()
    preload.src = source
  }

  // BGMはシーンの最初から流す（ブラウザが自動再生を止めた場合は、最初のタップで始まる）。
  window.MeguruStory.registerBgm('./assets/scene6-bgm.mp3')
  window.MeguruStory.bindClickSound(document)
  renderStage()
})()
