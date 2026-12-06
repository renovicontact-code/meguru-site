(() => {
  'use strict'

  const STORAGE_KEY = 'meguru-scene9-progress-v1'
  const SCENE7_STORAGE_KEY = 'meguru-scene7-progress-v1'
  const ARCHIVE_STORAGE_KEY = 'meguru-echo-archive-v1'
  const MAIN_STORAGE_KEY = 'meguru-echo-prototype-v1'
  const CONFIG_STORAGE_KEY = 'meguru-layer0-invitation-v1'
  const PREVIEW_MODE = new URLSearchParams(window.location.search).get('preview') === '1'

  const EGG = { x: 420, y: 760, width: 240, height: 310 }
  const ECHO = { x: 300, y: 570, width: 600, height: 600 }
  const PAPER = { x: 730, y: 500, width: 230, height: 307 }
  const GLOW = { x: 610, y: 420, width: 450, height: 480 }

  const STAGES = Object.freeze([
    { id: 's1', next: 1, lines: ['学びの机に、一通の案内が届いている。'] },
    { id: 's2', choices: true, lines: ['学びのページと、同じ名前が記されている。'] },
    { id: 's3', letter: true, lines: [''] },
    { id: 's4', recording: true, next: 4, lines: ['こんにちは。Mr.Sこと、サワタクです。'] },
    { id: 's5', recording: true, choices: true, lines: ['ここで出会った学びを、皆さんの暮らしの中でも役立ててほしいと思っています。', '今も、サロン生の皆さんと一緒に、始め方や続け方を考える時間を開いています。', '開催内容を見て、参加できそうな機会があれば、一緒に考えてみましょう。'] },
    { id: 's6', workshop: true, lines: [''] },
    { id: 's7', choices: true, lines: ['案内は、ホームからいつでも確認できます。', 'このまま、次の学びへ進めます。'] },
  ])

  const scene = document.getElementById('scene')
  const visualStage = document.getElementById('visual-stage')
  const sceneImage = document.getElementById('scene-image')
  const narration = document.getElementById('narration')
  const narrationText = document.getElementById('narration-text')
  const nextLabel = document.getElementById('next-label')
  const speaker = document.getElementById('speaker')
  const choiceGroup = document.getElementById('choice-group')
  const actionButton = document.getElementById('action-button')
  const invitationPaper = document.getElementById('invitation-paper')
  const invitationGlow = document.getElementById('invitation-glow')
  const originNote = document.getElementById('origin-note')
  const eggLayer = document.getElementById('egg-layer')
  const echoLayer = document.getElementById('echo-layer')
  const recordingPanel = document.getElementById('recording-panel')
  const recordingVideo = document.getElementById('recording-video')
  const recordingTranscript = document.getElementById('recording-transcript')
  const recordingUnconnected = document.getElementById('recording-unconnected')
  const letterEditor = document.getElementById('letter-editor')
  const workshopEditor = document.getElementById('workshop-editor')
  const workshopTitle = document.getElementById('workshop-title')
  const workshopDetails = document.getElementById('workshop-details')
  const workshopUnconnected = document.getElementById('workshop-unconnected')
  const workshopExpanded = document.getElementById('workshop-expanded')
  const workshopDetailsButton = document.getElementById('workshop-details-button')
  const workshopApply = document.getElementById('workshop-apply')
  const workshopHome = document.getElementById('workshop-home')

  function readJSON(key) { try { return JSON.parse(localStorage.getItem(key) || '{}') } catch { return {} } }
  function readProgress() { return readJSON(STORAGE_KEY) }
  let progress = PREVIEW_MODE ? { stage: 's1', lineIndex: 0 } : readProgress()
  const config = readJSON(CONFIG_STORAGE_KEY)
  const archive = readJSON(ARCHIVE_STORAGE_KEY)
  const main = readJSON(MAIN_STORAGE_KEY)
  const scene7 = readJSON(SCENE7_STORAGE_KEY)
  let typing = false
  let typeController = null
  let advancing = false
  let transitioning = false

  function writeProgress(patch) {
    progress = { ...progress, ...patch, updatedAt: new Date().toISOString() }
    if (PREVIEW_MODE) return true
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(progress)); return true } catch { return false }
  }

  function invitationEligible() {
    if (!config.contentId || scene7.homeReturned !== true) return false
    const book = [...(archive.books || []), ...(archive.catalogBooks || [])].find((item) => item.id === config.contentId)
    if (!book) return false
    const learned = book.learningCompleted === true || Boolean(book.learningCompletedAt) || Boolean(book.sharedAt)
    const noteSaved = typeof book.note === 'string' && book.note.trim().length > 0
    return learned && noteSaved
  }

  if (!PREVIEW_MODE && !progress.stage && !invitationEligible()) {
    window.location.replace((window.__SITE_ROOT__||'/'))
    return
  }
  if (!PREVIEW_MODE && !progress.eligibleAt) writeProgress({ eligibleAt: new Date().toISOString() })

  let stageIndex = Math.max(0, STAGES.findIndex((item) => item.id === progress.stage))
  if (progress.introCompleted) stageIndex = 5
  else if (progress.workshopViewed) stageIndex = 6
  let lineIndex = Math.max(0, Math.min(Number(progress.lineIndex) || 0, currentLines().length - 1))

  function currentStage() { return STAGES[stageIndex] }
  function currentLines() {
    if (currentStage().id === 's2' && main.evolutionStage > 0) return ['学びのページと、同じ名前が記されている。', 'この名前、「学びのページ」にもあったね。']
    return currentStage().lines
  }
  function isLastLine() { return lineIndex === currentLines().length - 1 }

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
    let items = []
    if (id === 's2') items = [{ id: 'open', label: '案内を開く' }, { id: 'later', label: 'あとで見る' }]
    else if (id === 's5') items = [{ id: 'workshop', label: 'ワークショップの案内へ' }, { id: 'later', label: 'あとで見る' }]
    else if (id === 's7') {
      items = [{ id: 'layer0', label: 'Layer0の続きへ' }, { id: 'again', label: '招待をもう一度見る' }]
      if (config.selfAnalysisCompleted !== true) items.push({ id: 'work', label: '自己分析ワークを続ける' })
    }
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
    const blocking = current.letter || current.workshop
    const choicesReady = Boolean(current.choices) && last && !typing && !transitioning
    narration.hidden = Boolean(blocking)
    narration.disabled = typing || transitioning || (current.choices && last)
    nextLabel.hidden = typing || transitioning || blocking || (current.choices && last)
    nextLabel.textContent = '次へ'
    narration.setAttribute('aria-label', '次のセリフを表示する')
    speaker.hidden = !(current.id === 's2' && main.evolutionStage > 0 && lineIndex === 1)
    scene.dataset.echoDialogue = String(!speaker.hidden)
    actionButton.hidden = true
    choiceGroup.hidden = !choicesReady
    scene.dataset.stage = current.id
    scene.dataset.preview = String(PREVIEW_MODE)
    scene.dataset.line = String(lineIndex + 1)
    scene.dataset.typing = String(typing)
    scene.dataset.transitioning = String(transitioning)
    scene.dataset.workshopViewed = String(progress.workshopViewed === true)
    scene.dataset.introCompleted = String(progress.introCompleted === true)
    scene.dataset.deferred = String(progress.deferred === true)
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
    })
  }
  function placeRect(element, rect, transform) {
    element.style.left = `${transform.left + rect.x * transform.scale}px`
    element.style.top = `${transform.top + rect.y * transform.scale}px`
    element.style.width = `${rect.width * transform.scale}px`
    element.style.height = `${rect.height * transform.scale}px`
  }
  function layoutImageControls() {
    const rects = []
    if (!invitationPaper.hidden) rects.push(PAPER)
    if (!eggLayer.hidden) rects.push(EGG)
    if (!echoLayer.hidden) rects.push(ECHO)
    const transform = sceneTransform(rects)
    placeRect(invitationGlow, GLOW, transform)
    if (!invitationPaper.hidden) placeRect(invitationPaper, PAPER, transform)
    if (!eggLayer.hidden) placeRect(eggLayer, EGG, transform)
    if (!echoLayer.hidden) placeRect(echoLayer, ECHO, transform)
  }

  function currentEchoSource() {
    const form = main.evolutionForm || 'financial'
    if (main.evolutionStage === 2) {
      if (form === 'financial') return ((window.__SITE_ROOT__||'/')+'echo-evolved.webp')
      if (form === 'human') return ((window.__SITE_ROOT__||'/')+'echo-animal.webp')
      if (form === 'relationship') return ((window.__SITE_ROOT__||'/')+'echo-dragon.webp')
      return ((window.__SITE_ROOT__||'/')+'echo-spirit.webp')
    }
    if (form === 'human') return ((window.__SITE_ROOT__||'/')+'echo-animal.webp')
    if (form === 'relationship') return ((window.__SITE_ROOT__||'/')+'echo-dragon.webp')
    if (form === 'experience') return ((window.__SITE_ROOT__||'/')+'echo-spirit.webp')
    return ((window.__SITE_ROOT__||'/')+'echo-base.webp')
  }

  function renderRecording() {
    const current = currentStage()
    const hasVideo = typeof config.recordingUrl === 'string' && config.recordingUrl.trim().length > 0
    recordingVideo.hidden = !hasVideo
    recordingUnconnected.hidden = hasVideo
    if (hasVideo) recordingVideo.src = config.recordingUrl
    recordingTranscript.textContent = current.id === 's4'
      ? 'こんにちは。Mr.Sこと、サワタクです。'
      : 'ここで出会った学びを、皆さんの暮らしの中でも役立ててほしいと思っています。\n今も、サロン生の皆さんと一緒に、始め方や続け方を考える時間を開いています。\n開催内容を見て、参加できそうな機会があれば、一緒に考えてみましょう。'
  }

  function renderWorkshop() {
    const hasDetails = Boolean(config.title || config.content || config.date || config.registrationUrl)
    workshopTitle.textContent = config.title || '開催のご案内'
    workshopDetails.replaceChildren()
    const rows = [
      ['正式なワークショップ名', config.title],
      ['内容', config.content],
      ['主催', hasDetails ? 'Mr.S（サワタク）' : ''],
      ['形式', hasDetails ? 'オンラインのライブ開催' : ''],
      ['開催日時', config.date],
      ['所要時間', config.duration],
      ['参加方法', config.participation],
    ]
    for (const [label, value] of rows) {
      if (!value) continue
      const dt = document.createElement('dt')
      const dd = document.createElement('dd')
      dt.textContent = label
      dd.textContent = value
      workshopDetails.append(dt, dd)
    }
    workshopUnconnected.hidden = hasDetails
    workshopDetailsButton.hidden = !hasDetails && !PREVIEW_MODE
    workshopDetailsButton.disabled = false
    workshopApply.hidden = !(config.registrationOpen === true && config.registrationUrl && config.registrationStatus !== 'confirmed')
    if (!workshopApply.hidden) {
      workshopApply.href = config.registrationUrl
      workshopApply.textContent = '参加を申し込む（外部サイト）'
    }
    workshopHome.hidden = !progress.workshopViewed
    workshopExpanded.hidden = !progress.workshopViewed
    workshopExpanded.textContent = progress.workshopViewed
      ? config.registrationStatus === 'confirmed'
        ? '申込済みであることが確認されています。\n参加の結果は、この画面では変更しません。'
        : config.details || '次回の開催日程は、まだ公開されていません。内容の確認だけでは、申込や参加にはなりません。'
      : ''
  }

  function renderStage() {
    const current = currentStage()
    sceneImage.src = ((window.__SITE_ROOT__||'/')+'meguru/assets/morning-garden.webp')
    invitationPaper.hidden = current.id !== 's1' && current.id !== 's2'
    invitationGlow.hidden = invitationPaper.hidden
    originNote.hidden = current.id !== 's2'
    const hatched = main.evolutionStage > 0
    eggLayer.hidden = hatched
    echoLayer.hidden = !hatched
    echoLayer.src = currentEchoSource()
    recordingPanel.hidden = !current.recording
    letterEditor.hidden = !current.letter
    workshopEditor.hidden = !current.workshop
    scene.inert = Boolean(current.letter || current.workshop)
    renderChoices()
    updateControls()
    layoutImageControls()
    if (current.recording) renderRecording()
    if (current.workshop) renderWorkshop()
    if (current.letter || current.workshop) return
    startTypewriter(currentLines()[lineIndex])
  }

  function completeScene9() {
    if (progress.introCompleted || !progress.workshopViewed) return
    writeProgress({ introCompleted: true, introCompletedAt: new Date().toISOString() })
    updateControls()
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
      writeProgress({ stage: currentStage().id, lineIndex: 0, deferred: false })
      if (currentStage().id === 's7') completeScene9()
      renderStage()
      window.requestAnimationFrame(() => visualStage.classList.remove('is-changing'))
      window.setTimeout(() => { transitioning = false; updateControls() }, duration)
    }, duration)
  }

  function deferHome() {
    writeProgress({ deferred: true, stage: currentStage().id, lineIndex, deferredAt: new Date().toISOString() })
    window.location.assign((window.__SITE_ROOT__||'/'))
  }

  function advanceNarration() {
    if (transitioning || currentStage().letter || currentStage().workshop) return
    if (advancing) return
    if (!isLastLine()) {
      advancing = true
      lineIndex += 1
      writeProgress({ stage: currentStage().id, lineIndex, recordingPosition: lineIndex })
      startTypewriter(currentLines()[lineIndex])
      window.setTimeout(() => { advancing = false }, 180)
      return
    }
    if (typeof currentStage().next === 'number') goToStage(currentStage().next)
  }

  function chooseInteraction(id) {
    if (transitioning || typing) return
    if (id === 'open') goToStage(2)
    else if (id === 'later') deferHome()
    else if (id === 'workshop') goToStage(5)
    else if (id === 'layer0') window.location.assign(config.returnUrl === ((window.__SITE_ROOT__||'/')+'echo-archive') ? ((window.__SITE_ROOT__||'/')+'echo-archive/index.html') : config.returnUrl || ((window.__SITE_ROOT__||'/')+'echo-archive/index.html'))
    else if (id === 'again') goToStage(5)
    else if (id === 'work') window.location.assign(config.selfAnalysisUrl || ((window.__SITE_ROOT__||'/')+'meguru/scene8/index.html'))
  }

  function viewWorkshopDetails() {
    writeProgress({ workshopViewed: true, workshopViewedAt: new Date().toISOString() })
    updateControls()
    renderWorkshop()
  }

  narration.addEventListener('click', advanceNarration)
  sceneImage.addEventListener('load', layoutImageControls)
  window.addEventListener('resize', layoutImageControls, { passive: true })
  window.addEventListener('orientationchange', layoutImageControls, { passive: true })
  if ('ResizeObserver' in window) new ResizeObserver(layoutImageControls).observe(visualStage)

  for (const button of document.querySelectorAll('[data-letter]')) {
    button.addEventListener('click', () => {
      const action = button.dataset.letter
      if (action === 'later') deferHome()
      else {
        writeProgress({ textOnly: action === 'text' })
        goToStage(3)
      }
    })
  }
  workshopDetailsButton.addEventListener('click', viewWorkshopDetails)
  document.getElementById('workshop-later').addEventListener('click', deferHome)
  workshopHome.addEventListener('click', () => goToStage(6))
  document.getElementById('workshop-letter').addEventListener('click', () => goToStage(2))
  document.getElementById('workshop-recording').addEventListener('click', () => goToStage(3))

  window.MeguruStory.bindClickSound(document)
  renderStage()
})()
