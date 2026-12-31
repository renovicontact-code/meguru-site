(() => {
  'use strict'

  // シーン10：学びを重ねたエコーが、幼児期から次の段階（反抗期）へ進化する。
  // 進化の演出は /evolution/ を埋め込んで見せる（「進化する」は演出の中で押してもらう。iPhone でも音が鳴るように）。
  const STORAGE_KEY = 'meguru-scene10-progress-v1'
  const MAIN_STORAGE_KEY = 'meguru-echo-prototype-v1'
  const SCENE8_STORAGE_KEY = 'meguru-scene8-progress-v1'
  const PREVIEW_MODE = new URLSearchParams(window.location.search).get('preview') === '1'
  const RESTART_MODE = new URLSearchParams(window.location.search).get('restart') === '1'
  const SITE_ROOT = window.__SITE_ROOT__ || '/'

  // 幼児期 → 反抗期の絵は echo-art/echo-art.js の対応表から選ぶ（docs/echo-evolution.md）。
  // 反抗期のタイプは、形態ごとの3タイプからランダムに1つ（一度決めたら、そのエコーではずっと同じ）。
  const EchoArt = window.MeguruEchoArt
  const FORMS = EchoArt.FORMS
  const ECHO = { x: 300, y: 570, width: 600, height: 600 }
  // 縦長の絵（翼の竜）は、足もとをそろえたまま縦に広い枠に置く
  const ECHO_TALL = { x: 330, y: 420, width: 540, height: 750 }
  const GLOW = { x: 250, y: 480, width: 700, height: 780 }

  // 進化の前は、エコーの体の様子がどこかおかしく、神秘的な光の兆しが少しずつ強まっていく
  // （stir：その行での兆しの強さ 1〜3。styles.css の .echo-layer.is-stirring と .echo-aura）。
  const STAGES = Object.freeze([
    { id: 's1', choices: true, stir: [1], lines: ['エコーの様子が、どこかおかしい。体の奥で、見たことのない光が静かに脈打っている。'] },
    {
      id: 's2',
      echoLines: [0, 2, 3],
      stir: [2, 2, 3, 3],
      lines: [
        '……あれ？ 体の奥が、じんわり熱いんだ。こんなの、はじめて。',
        // この行では、学びの書の回想（../memory-echo.js）が重なる
        'これまで受け取った学びのページが、エコーの体の奥で、光になって満ちていく。',
        '君が学びのページを与えてくれたおかげで、僕の体にも、大きな変化が起きそうなんだ。',
        '……こわくないよ。そばで、見ていてね。',
      ],
    },
    { id: 's3', evolution: true, lines: ['光の中で、姿が変わる。'] },
    { id: 's4', after: true, echoLines: [0, 1], lines: ['……姿が、変わったみたい。', '君がくれた学びのページが、新しい僕の姿になったんだね。'] },
    { id: 's7', after: true, final: true, echoLines: [0], action: '一緒に学びを続ける', lines: ['これからも、学んだことを教えてね。'] },
  ])
  // 以前の流れで保存された場面（成長の理由・本の記録の画面）は、最後の場面に読み替える
  const STAGE_ALIASES = Object.freeze({ s5: 's7', s6: 's7' })

  const scene = document.getElementById('scene')
  const visualStage = document.getElementById('visual-stage')
  const sceneImage = document.getElementById('scene-image')
  const narration = document.getElementById('narration')
  const narrationText = document.getElementById('narration-text')
  const nextLabel = document.getElementById('next-label')
  const speaker = document.getElementById('speaker')
  const actionButton = document.getElementById('action-button')
  const choiceGroup = document.getElementById('choice-group')
  const actionError = document.getElementById('action-error')
  const evolutionGlow = document.getElementById('evolution-glow')
  const echoLayer = document.getElementById('echo-layer')
  const echoAura = document.getElementById('echo-aura')
  const echoAuraMotes = echoAura.querySelector('.echo-aura-motes')
  const evolutionOverlay = document.getElementById('evolution-animation-overlay')
  const evolutionFrame = document.getElementById('evolution-animation-frame')
  const evolutionSkip = document.getElementById('evolution-animation-skip')
  const evolutionLoading = document.getElementById('evolution-animation-loading')

  function readJSON(key) { try { return JSON.parse(localStorage.getItem(key) || '{}') || {} } catch { return {} } }
  function mainState() { return readJSON(MAIN_STORAGE_KEY) }
  let main = mainState()
  let progress = PREVIEW_MODE ? { stage: 's1', lineIndex: 0 } : readJSON(STORAGE_KEY)
  let typing = false
  let typeController = null
  let advancing = false
  let transitioning = false
  let evolving = false
  let evolutionReady = false
  let evolutionTimer = 0
  let evolutionRevealTimer = 0
  let evolutionLoadingStartedAt = 0
  let shownStir = 0

  function writeProgress(patch) {
    progress = { ...progress, ...patch, updatedAt: new Date().toISOString() }
    if (PREVIEW_MODE) return true
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(progress)); return true } catch { return false }
  }

  if (!PREVIEW_MODE) {
    if (main.evolutionStage !== 1 && !progress.evolutionSaved) {
      window.location.replace(SITE_ROOT)
      return
    }
    if (progress.completed) {
      window.location.replace(SITE_ROOT)
      return
    }
  }

  function currentForm() {
    const form = main.evolutionForm || readJSON(SCENE8_STORAGE_KEY).echoForm
    return FORMS[form] ? form : 'financial'
  }
  // 反抗期のタイプ。保存済みならそれを使い、まだなら3つの中からランダムに決めて保存する
  // （プレビュー〈?preview=1〉では保存せず、開くたびに引き直す）。
  function decideRebelType() {
    const form = currentForm()
    const saved = PREVIEW_MODE ? null : EchoArt.rebelTypeFor(form, mainState().echoRebelType) || EchoArt.rebelTypeFor(form, progress.rebelType)
    if (saved) return saved
    const type = EchoArt.randomRebelType(form)
    if (!PREVIEW_MODE) {
      try {
        localStorage.setItem(MAIN_STORAGE_KEY, JSON.stringify({ ...mainState(), echoRebelType: type }))
        main = mainState()
      } catch { /* このシーンの中では決めたタイプで見せる */ }
    }
    return type
  }
  const rebelType = decideRebelType()
  if (progress.rebelType !== rebelType) writeProgress({ rebelType })
  function stageIndexById(id) { return STAGES.findIndex((item) => item.id === id) }

  const savedStage = STAGE_ALIASES[progress.stage] || progress.stage
  let stageIndex = RESTART_MODE ? 0 : Math.max(0, stageIndexById(savedStage))
  if (!RESTART_MODE && (progress.evolutionViewed || progress.evolutionSaved) && stageIndex < stageIndexById('s4')) stageIndex = stageIndexById('s4')
  // 演出の途中で離れたときは、演出の前から見直す
  if (!RESTART_MODE && STAGES[stageIndex].evolution && !progress.evolutionSaved) stageIndex = stageIndexById('s2')
  let lineIndex = Math.max(0, Math.min(Number(progress.lineIndex) || 0, STAGES[stageIndex].lines.length - 1))
  if (!progress.form) writeProgress({ form: currentForm(), previousStage: main.evolutionStage })

  function currentStage() { return STAGES[stageIndex] }
  function currentLines() { return currentStage().lines }
  function isLastLine() { return lineIndex === currentLines().length - 1 }
  function isEchoDialogue() { return (currentStage().echoLines || []).includes(lineIndex) }
  function echoDisplayName() {
    const name = mainState().echoCustomName || readJSON(SCENE8_STORAGE_KEY).echoName
    return typeof name === 'string' && name.trim() ? name.trim().slice(0, 12) : 'エコー'
  }
  function canAct() {
    return Boolean(currentStage().action) && isLastLine() && !typing && !transitioning && !evolving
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
    if (!currentStage().choices) return
    for (const item of [{ id: 'grow', label: '成長を見届ける' }, { id: 'later', label: 'あとで見る' }]) {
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
    const choicesReady = Boolean(current.choices) && last && !typing && !transitioning
    narration.hidden = Boolean(current.evolution && evolving)
    narration.disabled = typing || transitioning || evolving || (current.action && last) || (current.choices && last)
    nextLabel.hidden = typing || transitioning || evolving || (current.action && last) || (current.choices && last)
    nextLabel.textContent = '次へ'
    narration.setAttribute('aria-label', '次のセリフを表示する')
    const echoDialogue = isEchoDialogue()
    speaker.hidden = !echoDialogue
    speaker.textContent = echoDisplayName()
    scene.dataset.echoDialogue = String(echoDialogue)
    // 生まれたエコーのセリフ枠は、姿に合わせた色にする（../speaker-colors.css）
    scene.dataset.speakerRole = echoDialogue ? 'echo' : ''
    scene.dataset.echoForm = currentForm()
    actionButton.textContent = current.action || ''
    actionButton.hidden = !current.action || !last || typing
    actionButton.disabled = !canAct()
    choiceGroup.hidden = !choicesReady
    scene.dataset.stage = current.id
    scene.dataset.preview = String(PREVIEW_MODE)
    scene.dataset.line = String(lineIndex + 1)
    scene.dataset.typing = String(typing)
    scene.dataset.transitioning = String(transitioning)
    scene.dataset.effectRunning = String(evolving)
    scene.dataset.evolutionSaved = String(progress.evolutionSaved === true)
    scene.dataset.evolutionViewed = String(progress.evolutionViewed === true)
    scene.dataset.completed = String(progress.completed === true)
  }

  function sceneTransform(rects) {
    const width = visualStage.clientWidth
    const height = visualStage.clientHeight
    return window.MeguruSceneLayout.fit({
      width,
      height,
      imageWidth: 1200,
      imageHeight: 1600,
      positionY: 0.4,
      rects,
      enabled: width >= 900 || width / height >= 1.2,
      bottomMargin: height <= 500 ? 180 : 280,
    })
  }
  function placeRect(element, rect, transform) {
    element.style.left = `${transform.left + rect.x * transform.scale}px`
    element.style.top = `${transform.top + rect.y * transform.scale}px`
    element.style.width = `${rect.width * transform.scale}px`
    element.style.height = `${rect.height * transform.scale}px`
  }
  function echoRect() {
    return echoLayer.naturalWidth && echoLayer.naturalHeight / echoLayer.naturalWidth > 1.25 ? ECHO_TALL : ECHO
  }
  function layoutImageControls() {
    const rect = echoRect()
    const transform = sceneTransform(echoLayer.hidden ? [] : [rect])
    placeRect(evolutionGlow, GLOW, transform)
    if (!echoLayer.hidden) {
      placeRect(echoLayer, rect, transform)
      placeRect(echoAura, rect, transform)
      // 光の粒は、エコーの体のあたりから絵の高さの半分ほど立ちのぼる
      echoAura.style.setProperty('--rise', `${Math.round(rect.height * transform.scale * 0.55)}px`)
    }
  }

  /* ---------- 進化の前の、体の様子がおかしい神秘的な兆し ---------- */
  // 光の粒は、体の中ほど〜足もと寄りから、ゆっくり、ばらばらの間合いで立ちのぼる
  const MOTES = [
    [46, 34, 8, 0, 5.6, -10], [58, 26, 7, 1.4, 6.2, 12], [38, 20, 6, 2.6, 5.2, -16], [64, 42, 10, 0.8, 6.8, 8],
    [51, 14, 7, 3.4, 5.8, 4], [30, 36, 6, 4.2, 6.4, -6], [70, 22, 7, 2.0, 5.4, 18], [44, 48, 6, 5.0, 6.0, -12],
    [56, 50, 8, 3.0, 6.6, 10], [34, 28, 7, 1.0, 5.9, -20], [62, 16, 6, 4.6, 5.3, 14], [48, 40, 7, 2.2, 6.1, -4],
    [40, 12, 8, 5.6, 6.9, -14], [68, 34, 6, 0.4, 5.7, 20], [52, 30, 10, 3.8, 6.3, 6], [36, 44, 7, 6.2, 5.5, -8],
  ]
  for (const [x, y, size, delay, duration, drift] of MOTES) {
    const mote = document.createElement('i')
    mote.style.cssText = `--x:${x}%;--y:${y}%;--s:${size}px;--d:${delay}s;--t:${duration}s;--drift:${drift}px`
    echoAuraMotes.appendChild(mote)
  }
  function stirLevel() {
    const stir = currentStage().stir
    if (!stir || evolving) return 0
    return stir[Math.min(lineIndex, stir.length - 1)] || 0
  }
  function updateStir() {
    const level = stirLevel()
    echoLayer.classList.toggle('is-stirring', level > 0)
    echoLayer.dataset.stir = String(level)
    echoAura.dataset.stir = String(level)
    echoAura.hidden = level === 0
    scene.dataset.stir = String(level)
    if (level > 0) {
      // 光は、いま見えているエコーの絵の形の中だけに差す
      const source = echoLayer.currentSrc || echoLayer.src
      if (echoAura.dataset.mask !== source) {
        echoAura.dataset.mask = source
        echoAura.style.setProperty('--echo-mask', `url("${source}")`)
      }
    }
    // 「大きな変化が起きそう」のところで、光が強まる音をそっと鳴らす
    if (level >= 3 && shownStir < 3) window.MeguruStory.playGlowReveal?.()
    shownStir = level
  }

  function currentEchoArt() {
    return EchoArt.art({ stage: currentStage().after ? 2 : 1, form: currentForm(), type: rebelType })
  }
  function currentEchoSource() {
    return currentEchoArt().src
  }

  function renderStage() {
    const current = currentStage()
    sceneImage.src = `${SITE_ROOT}meguru/assets/morning-garden.webp`
    const source = currentEchoSource()
    if (echoLayer.getAttribute('src') !== source) echoLayer.src = source
    echoLayer.alt = current.after ? `進化して${currentEchoArt().name}の姿になったエコー` : '体の奥から淡い光があふれ、変化の兆しを見せるエコー'
    echoLayer.hidden = false
    evolutionGlow.hidden = !(current.evolution || (current.id === 's4' && lineIndex === 0))
    renderChoices()
    updateControls()
    updateStir()
    layoutImageControls()
    startTypewriter(currentLines()[lineIndex])
  }

  function goToStage(nextIndex) {
    if (transitioning) return
    typeController?.cancel()
    typing = false
    transitioning = true
    updateControls()
    visualStage.classList.add('is-changing')
    const duration = window.MeguruMotion.reduced() ? 0 : 180
    window.setTimeout(() => {
      stageIndex = nextIndex
      lineIndex = 0
      writeProgress({ stage: currentStage().id, lineIndex: 0 })
      resumeAfterDefer()
      renderStage()
      window.requestAnimationFrame(() => visualStage.classList.remove('is-changing'))
      window.setTimeout(() => { transitioning = false; updateControls(); layoutImageControls() }, duration)
    }, duration)
  }

  // 「あとで見る」のあとに続きを見始めたら、途中のシーンとして記録し直す（トップページの「続きから見る」に出す）
  function resumeAfterDefer() {
    if (PREVIEW_MODE || progress.deferred !== true) return
    writeProgress({ deferred: false })
    window.MeguruSceneReturn?.mark(10)
  }

  function advanceNarration() {
    if (transitioning || evolving) return
    if (advancing) return
    if (!isLastLine()) {
      advancing = true
      lineIndex += 1
      writeProgress({ stage: currentStage().id, lineIndex })
      resumeAfterDefer()
      evolutionGlow.hidden = !currentStage().evolution
      updateControls()
      updateStir()
      startTypewriter(currentLines()[lineIndex])
      window.setTimeout(() => { advancing = false }, 180)
      return
    }
    const id = currentStage().id
    if (id === 's2' || id === 's3') { startEvolution(); return }
    if (id === 's4') goToStage(stageIndexById('s7'))
  }

  /* ---------- 進化の結果を保存する ---------- */
  function saveEvolutionResult() {
    if (progress.evolutionSaved) return true
    if (PREVIEW_MODE) {
      progress = { ...progress, evolutionSaved: true }
      return true
    }
    const previousRaw = localStorage.getItem(MAIN_STORAGE_KEY)
    try {
      const latest = mainState()
      localStorage.setItem(MAIN_STORAGE_KEY, JSON.stringify({ ...latest, evolved: true, evolutionStage: 2, evolutionForm: currentForm(), echoRebelType: rebelType,
        // 進化した日時（学びの書の奥付の「第2刷」。src/lib/echo-printings.ts）
        ...(Number(latest.evolutionStage) >= 2 ? {} : { echoEvolvedAt: { ...(latest.echoEvolvedAt || {}), 2: new Date().toISOString() } }) }))
      main = mainState()
      if (!writeProgress({ evolutionSaved: true, evolutionSavedAt: new Date().toISOString() })) throw new Error('save')
      return true
    } catch {
      try {
        if (previousRaw === null) localStorage.removeItem(MAIN_STORAGE_KEY)
        else localStorage.setItem(MAIN_STORAGE_KEY, previousRaw)
      } catch { /* 元の保存状態の復旧も試みる */ }
      main = mainState()
      actionError.textContent = '進化の結果を保存できませんでした。もう一度お試しください。'
      return false
    }
  }

  /* ---------- 進化の演出（/evolution/ を埋め込む） ---------- */
  function stopEvolutionAnimation() {
    window.clearTimeout(evolutionTimer)
    window.clearTimeout(evolutionRevealTimer)
    evolutionTimer = 0
    evolutionRevealTimer = 0
    evolutionReady = false
    evolutionLoading.classList.remove('is-leaving')
    evolutionLoading.hidden = true
    evolutionOverlay.hidden = true
    evolutionOverlay.setAttribute('aria-hidden', 'true')
    if (evolutionFrame.getAttribute('src') !== 'about:blank') evolutionFrame.src = 'about:blank'
  }

  function completeEvolutionView() {
    if (!evolving) return
    if (!saveEvolutionResult()) {
      stopEvolutionAnimation()
      evolving = false
      updateControls()
      return
    }
    writeProgress({ evolutionViewed: true, evolutionViewedAt: new Date().toISOString() })
    evolving = false
    stopEvolutionAnimation()
    stageIndex = stageIndexById('s4')
    lineIndex = 0
    writeProgress({ stage: 's4', lineIndex: 0 })
    renderStage()
  }

  function revealEvolutionAnimation() {
    if (!evolving) return
    evolutionLoading.classList.add('is-leaving')
    window.setTimeout(() => {
      if (evolutionLoading.classList.contains('is-leaving')) evolutionLoading.hidden = true
    }, 260)
  }

  function scheduleEvolutionAnimation() {
    if (!evolving || evolutionReady) return
    evolutionReady = true
    // 読み込めたので、読み込みの失敗に備えた待ち時間は解除する
    window.clearTimeout(evolutionTimer)
    evolutionTimer = 0
    const elapsed = performance.now() - evolutionLoadingStartedAt
    // ロード画面の視認時間を確保してから、演出を見せる
    evolutionRevealTimer = window.setTimeout(revealEvolutionAnimation, Math.max(0, 700 - elapsed))
  }

  function onEvolutionStarted() {
    if (!evolving) return
    // 演出が止まってしまったときも、物語が先へ進めるようにする（演出は約17秒＋余韻3秒なので、それより長く待つ）
    window.clearTimeout(evolutionTimer)
    evolutionTimer = window.setTimeout(completeEvolutionView, 26000)
  }

  function startEvolution() {
    if (evolving) return
    // すでに進化を見届けているときは、演出を繰り返さずに新しい姿の場面へ進む
    if (progress.evolutionViewed || progress.evolutionSaved) {
      goToStage(stageIndexById('s4'))
      return
    }
    actionError.textContent = ''
    stageIndex = stageIndexById('s3')
    lineIndex = 0
    writeProgress({ stage: 's3', lineIndex: 0 })
    evolving = true
    renderStage()
    evolutionReady = false
    evolutionLoadingStartedAt = performance.now()
    evolutionLoading.classList.remove('is-leaving')
    evolutionLoading.hidden = false
    evolutionOverlay.hidden = false
    evolutionOverlay.setAttribute('aria-hidden', 'false')
    evolutionFrame.src = `${SITE_ROOT}evolution/index.html?embed=1&form=${encodeURIComponent(currentForm())}&type=${encodeURIComponent(rebelType)}`
    // 読み込みの失敗だけで物語が止まらないよう、読み込めないときは結果へ進める
    window.clearTimeout(evolutionTimer)
    evolutionTimer = window.setTimeout(completeEvolutionView, 20000)
  }

  function completeScene10() {
    if (!canAct() || !currentStage().final) return
    if (!writeProgress({ completed: true, completedAt: new Date().toISOString(), homeReturned: true })) {
      actionError.textContent = '保存できませんでした。もう一度お試しください。'
      return
    }
    window.location.assign(SITE_ROOT)
  }

  function chooseInteraction(id) {
    if (transitioning || typing) return
    if (id === 'grow') goToStage(stageIndexById('s2'))
    else if (id === 'later') {
      writeProgress({ deferred: true, stage: 's1', lineIndex: 0 })
      window.location.assign(SITE_ROOT)
    }
  }

  narration.addEventListener('click', advanceNarration)
  actionButton.addEventListener('click', completeScene10)
  evolutionSkip.addEventListener('click', completeEvolutionView)
  evolutionFrame.addEventListener('load', () => {
    const startWhenReady = () => {
      if (!evolving || evolutionReady) return
      if (evolutionFrame.contentWindow?.__SCENE_READY__ === true) {
        scheduleEvolutionAnimation()
        return
      }
      evolutionRevealTimer = window.setTimeout(startWhenReady, 100)
    }
    startWhenReady()
  })
  window.addEventListener('message', (event) => {
    if (event.origin !== window.location.origin || event.source !== evolutionFrame.contentWindow) return
    const type = event.data?.type
    if (type === 'meguru-evolution-ready') scheduleEvolutionAnimation()
    else if (type === 'meguru-evolution-started') onEvolutionStarted()
    else if (type === 'meguru-evolution-complete' || type === 'meguru-evolution-error') completeEvolutionView()
  })
  echoLayer.addEventListener('load', layoutImageControls)
  sceneImage.addEventListener('load', layoutImageControls)
  window.addEventListener('resize', layoutImageControls, { passive: true })
  window.addEventListener('orientationchange', layoutImageControls, { passive: true })
  if ('ResizeObserver' in window) new ResizeObserver(layoutImageControls).observe(visualStage)

  window.MeguruStory.bindClickSound(document)
  renderStage()
})()
