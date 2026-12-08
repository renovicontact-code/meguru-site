(() => {
  'use strict'

  const STORAGE_KEY = 'meguru-scene8-progress-v1'
  const SCENE7_STORAGE_KEY = 'meguru-scene7-progress-v1'
  const MAIN_STORAGE_KEY = 'meguru-echo-prototype-v1'
  const WORK_STORAGE_KEY = 'meguru-self-analysis-v1'
  const INHERITANCE_STORAGE_KEY = 'meguru-echo-inheritance-v1'
  const ARCHIVE_STORAGE_KEY = 'meguru-echo-archive-v1'
  const APPLIED_STORAGE_KEY = 'meguru-echo-inheritance-applied-v1'
  const PREVIEW_MODE = new URLSearchParams(window.location.search).get('preview') === '1'
  const RESTART_MODE = new URLSearchParams(window.location.search).get('restart') === '1'

  const ASSETS = Object.freeze({
    desk: ((window.__SITE_ROOT__||'/')+'meguru/assets/morning-garden.webp'),
    egg: '../scene6/assets/egg.webp',
    echo: ((window.__SITE_ROOT__||'/')+'echo-base.webp'),
  })
  const ECHO_FORMS = Object.freeze({
    financial: { src: ((window.__SITE_ROOT__||'/')+'echo-base.webp'), label: '森系エコー', genre: '森系' },
    human: { src: ((window.__SITE_ROOT__||'/')+'echo-animal.webp'), label: '獣系エコー', genre: '獣系' },
    relationship: { src: ((window.__SITE_ROOT__||'/')+'echo-dragon.webp'), label: 'ドラゴン系エコー', genre: 'ドラゴン系' },
    experience: { src: ((window.__SITE_ROOT__||'/')+'echo-spirit.webp'), label: '精霊系エコー', genre: '精霊系' },
  })
  const ECHO_BOOKS = Object.freeze({
    financial: [
      { id: 'financial-1', name: '若葉', src: './assets/books/financial-1.webp' },
      { id: 'financial-2', name: '苔緑', src: './assets/books/financial-2.webp' },
      { id: 'financial-3', name: '花のアイボリー', src: './assets/books/financial-3.webp' },
    ],
    human: [
      { id: 'human-1', name: 'バニラクリーム', src: './assets/books/human-1.webp' },
      { id: 'human-2', name: 'アプリコット', src: './assets/books/human-2.webp' },
      { id: 'human-3', name: '琥珀', src: './assets/books/human-3.webp' },
    ],
    relationship: [
      { id: 'relationship-1', name: '朱赤', src: './assets/books/relationship-1.webp' },
      { id: 'relationship-2', name: '深紅', src: './assets/books/relationship-2.webp' },
      { id: 'relationship-3', name: '角の金', src: './assets/books/relationship-3.webp' },
    ],
    experience: [
      { id: 'experience-1', name: '氷水色', src: './assets/books/experience-1.webp' },
      { id: 'experience-2', name: '藤紫', src: './assets/books/experience-2.webp' },
      { id: 'experience-3', name: '真珠白', src: './assets/books/experience-3.webp' },
    ],
  })
  const EGG = { x: 450, y: 700, width: 300, height: 388 }
  const EGG_CLOSE = { x: 390, y: 540, width: 420, height: 543 }
  const ECHO = { x: 300, y: 570, width: 600, height: 600 }
  const MENTOR = { x: 60, y: 720, width: 250, height: 203 }
  const BOOK = { x: 390, y: 680, width: 420, height: 330 }
  const BUNDLE = { x: 700, y: 820, width: 230, height: 307 }
  // ドラゴンが取り出すページ束の幅（背景画像の座標系）。位置はドラゴンの見えている位置から決める。
  const GIFT_BUNDLE_WIDTH = 150
  const GLOW = { x: 260, y: 480, width: 680, height: 720 }

  const STAGES = Object.freeze([
    { id: 's1', egg: true, action: '自己分析ワークを開く', lines: ['庭には、託された卵と、これまでの学びが残っている。'] },
    { id: 's3', egg: true, action: '卵の様子を見る', nextLabel: '卵の様子を見る', lines: ['自己分析ワークを完了しました。', '卵が、小さく揺れている。'] },
    { id: 's4', hatch: true, next: 's4-meeting', lines: ['卵から、小さなエコーが生まれた。'] },
    { id: 's4-meeting', echo: true, speaker: true, next: 's4-dragon', lines: ['……君が、待っていてくれたの？'] },
    // 孵化のあと、ドラゴンが自分の学びのページを取り出し、その場でエコーに挟む。
    { id: 's4-dragon', echo: true, speaker: true, dragonSpeaker: true, next: 's4-gift', lines: ['よく、生まれてきてくれたね。', 'この子に、君から教えてもらった学びのページを渡そうと思う。'] },
    { id: 's4-gift', echo: true, speaker: true, dragonSpeaker: true, pageGift: true, lines: ['君が教えてくれたことは、全部このページに残っているよ。', 'さっそく、この子に挟んであげよう。'] },
    { id: 's4-tucked', echo: true, next: 's4-page', lines: ['ドラゴンは、学びのページをエコーにそっと挟んだ。'] },
    { id: 's4-page', echo: true, speaker: true, next: 's5', lines: ['……あったかい。', 'これ、君が学んできたこと？', '私にも、教えてくれる？'] },
    { id: 's5', echo: true, speaker: true, choices: true, lines: ['……こんにちは。'] },
    { id: 's5r', echo: true, next: 's6', lines: [] },
    { id: 's6', echo: true, speaker: true, action: 'ページをひらく', lines: ['この姿なら、挟んでもらったページをしっかり綴じておけるね。', '一緒に、ひらいてみよう。'] },
    { id: 's7', book: true, next: 's8', lines: ['本になったエコーの中に、学びのページが綴じられていた。'] },
    { id: 's8', record: true, lines: ['ドラゴンに教えた、あのページ。', 'あなたが添えた言葉も、そのまま残っている。'] },
    { id: 's9', echo: true, speaker: true, action: '動画を見る', lines: ['君が学んできたこと、ここに綴ったよ。', 'これからも、いろいろ教えてね。', 'ここから、あなたとエコーの学びが続いていく。'] },
    { id: 's10', departure: true, action: '動画を見る', lines: [] },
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
  const echoNaming = document.getElementById('echo-naming')
  const echoNameInput = document.getElementById('echo-name-input')
  const echoNameError = document.getElementById('echo-name-error')
  const echoNameSave = document.getElementById('echo-name-save')
  const desireWork = document.getElementById('desire-work')
  const desirePrimaryOptions = document.getElementById('desire-primary-options')
  const desireSecondaryOptions = document.getElementById('desire-secondary-options')
  const desireResult = document.getElementById('desire-result')
  const desireResultImage = document.getElementById('desire-result-image')
  const desireResultPair = document.getElementById('desire-result-pair')
  const desireResultName = document.getElementById('desire-result-name')
  const desireConfirm = document.getElementById('desire-confirm')
  const echoFormSelection = document.getElementById('echo-form-selection')
  const echoFormOptions = document.getElementById('echo-form-options')
  const bookFormSelection = document.getElementById('book-form-selection')
  const bookFormContext = document.getElementById('book-form-context')
  const bookFormOptions = document.getElementById('book-form-options')
  const contextNote = document.getElementById('context-note')
  const actionError = document.getElementById('action-error')
  const hatchGlow = document.getElementById('hatch-glow')
  const eggLayer = document.getElementById('egg-layer')
  const eggCrack = document.getElementById('egg-crack')
  const echoLayer = document.getElementById('echo-layer')
  const mentorLayer = document.getElementById('mentor-dragon-layer')
  const bookTransformLayer = document.getElementById('book-transform-layer')
  const echoBookPlaceholder = document.getElementById('echo-book-placeholder')
  const pageBundle = document.getElementById('page-bundle')
  const recordEditor = document.getElementById('record-editor')
  const recordTitle = document.getElementById('record-title')
  const recordBody = document.getElementById('record-body')
  const recordNote = document.getElementById('record-note')
  const recordDate = document.getElementById('record-date')
  const recordStory = document.getElementById('record-story')
  const recordReturn = document.getElementById('record-return')
  const farewellOverlay = document.getElementById('scene8-farewell-overlay')
  const farewellVideo = document.getElementById('scene8-farewell-video')
  const farewellLoading = document.getElementById('scene8-farewell-loading')
  const farewellError = document.getElementById('scene8-farewell-error')
  const farewellErrorText = document.getElementById('scene8-farewell-error-text')
  const farewellPlay = document.getElementById('scene8-farewell-play')
  const farewellContinue = document.getElementById('scene8-farewell-continue')
  const hatchAnimationOverlay = document.getElementById('hatch-animation-overlay')
  const hatchAnimationFrame = document.getElementById('hatch-animation-frame')
  const hatchAnimationSkip = document.getElementById('hatch-animation-skip')
  const hatchAnimationLoading = document.getElementById('hatch-animation-loading')

  function readProgress() { try { return { ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') } } catch { return {} } }
  function workState() { try { return JSON.parse(localStorage.getItem(WORK_STORAGE_KEY) || '{}') } catch { return {} } }
  function mainState() { try { return JSON.parse(localStorage.getItem(MAIN_STORAGE_KEY) || '{}') } catch { return {} } }

  let progress = PREVIEW_MODE ? { stage: 's1', lineIndex: 0 } : readProgress()
  if (!PREVIEW_MODE && workState().completed === true) progress.workCompleted = true
  if (!PREVIEW_MODE && mainState().echoCustomName && !progress.echoNamed) progress.echoNamed = true
  let typing = false
  let typeController = null
  let advancing = false
  let transitioning = false
  let effectRunning = false
  let hatchAnimating = false
  let hatchAnimationTimer = 0
  let hatchStartTimer = 0
  let hatchLoadingStartedAt = 0
  let hatchReady = false
  let bookTransformAnimating = false
  let bookTransformTimer = 0
  let desireWorkOpen = false
  let desirePrimary = ''
  let desireSecondary = ''
  let farewellVideoRequested = false
  let farewellVideoStarting = false
  let farewellVideoFinished = false
  let farewellFramePresented = false
  let farewellDeparting = false

  function writeProgress(patch) {
    progress = { ...progress, ...patch, updatedAt: new Date().toISOString() }
    if (PREVIEW_MODE) return true
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(progress)); return true } catch { return false }
  }
  function persistProgress(next) {
    if (PREVIEW_MODE) { progress = next; return true }
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); progress = next; return true } catch { return false }
  }

  if (!PREVIEW_MODE) {
    let allowed = false
    try {
      const previous = JSON.parse(localStorage.getItem(SCENE7_STORAGE_KEY) || '{}')
      allowed = (previous.selfAnalysisReady === true || previous.homeReturned === true) && mainState().eggReceived === true
    } catch { allowed = false }
    if (!allowed) {
      window.location.replace(((window.__SITE_ROOT__||'/')+'meguru/scene7/index.html'))
      return
    }
    if (progress.completed) {
      window.location.replace((window.__SITE_ROOT__||'/'))
      return
    }
  }

  let stageIndex = RESTART_MODE ? 0 : Math.max(0, STAGES.findIndex((item) => item.id === progress.stage))
  if (!RESTART_MODE) {
    if (progress.hatched && !progress.hatchViewed) stageIndex = stageIndexById('s4')
    else {
      // 保存済みの進み具合より前へは戻さない。ページを挟む場面は、挟み終えるまで飛ばさない。
      const floors = []
      if (progress.workCompleted) floors.push('s3')
      if (progress.hatchViewed) floors.push('s4-meeting')
      if (progress.inherited) floors.push('s4-tucked')
      if (progress.firstMeetingSeen) floors.push('s5r')
      for (const id of floors) stageIndex = Math.max(stageIndex, stageIndexById(id))
    }
  }
  let lineIndex = Math.max(0, Math.min(Number(progress.lineIndex) || 0, STAGES[stageIndex].lines.length - 1))

  function stageIndexById(id) {
    return Math.max(0, STAGES.findIndex((item) => item.id === id))
  }
  function currentStage() { return STAGES[stageIndex] }
  function currentLines() {
    if (currentStage().id !== 's5r') return currentStage().lines
    return [progress.firstMeetingChoice === 'watch' ? 'エコーが、少しずつ近づいてきた。' : 'エコーが、そっと顔を近づけた。']
  }
  function isLastLine() { return lineIndex === currentLines().length - 1 }
  function canAct() {
    if (currentStage().id === 's1') return !typing && !transitioning
    return Boolean(currentStage().action) && isLastLine() && !typing && !transitioning && !effectRunning
  }

  function startTypewriter(text, target = narrationText, onDone = () => {}) {
    typeController?.cancel()
    typing = true
    updateControls()
    typeController = window.MeguruStory.typeText(target, text, {
      onComplete: () => { typing = false; typeController = null; updateControls(); onDone() },
    })
  }

  function renderChoices() {
    choiceGroup.replaceChildren()
    if (currentStage().id !== 's5') return
    for (const item of [{ id: 'approach', label: 'そっと手を近づける' }, { id: 'watch', label: '少し離れて見守る' }]) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'action-button'
      button.textContent = item.label
      button.dataset.choice = item.id
      button.addEventListener('click', () => chooseInteraction(item.id))
      choiceGroup.appendChild(button)
    }
  }

  function desireDefinition(id) {
    return window.MeguruDesireEvolution.desires.find((item) => item.id === id) || null
  }

  function desireEchoForm(primary = progress.desirePrimary, secondary = progress.desireSecondary) {
    const work = workState()
    return window.MeguruDesireEvolution.resolve(primary || work.primary, secondary || work.secondary)
  }

  function currentEchoForm() {
    const requested = progress.echoForm || desireEchoForm() || mainState().evolutionForm
    return ECHO_FORMS[requested] ? requested : 'financial'
  }

  function renderDesireOptions(container, rank) {
    container.replaceChildren()
    const selected = rank === 'primary' ? desirePrimary : desireSecondary
    for (const desire of window.MeguruDesireEvolution.desires) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = `desire-option${selected === desire.id ? ' is-selected' : ''}`
      button.dataset.rank = rank
      button.dataset.desire = desire.id
      button.textContent = desire.label
      button.setAttribute('aria-pressed', String(selected === desire.id))
      button.disabled = rank === 'secondary' && desirePrimary === desire.id
      button.addEventListener('click', () => chooseDesire(rank, desire.id))
      container.appendChild(button)
    }
  }

  function renderDesireWork() {
    renderDesireOptions(desirePrimaryOptions, 'primary')
    renderDesireOptions(desireSecondaryOptions, 'secondary')
    const form = window.MeguruDesireEvolution.resolve(desirePrimary, desireSecondary)
    desireResult.hidden = !form
    desireConfirm.disabled = !form
    if (!form) {
      desireResultPair.textContent = ''
      desireResultName.textContent = ''
      return
    }
    const formData = window.MeguruDesireEvolution.forms[form]
    desireResultImage.src = formData.src
    desireResultImage.alt = `${formData.label}のエコー`
    desireResultPair.textContent = `1位 ${desireDefinition(desirePrimary).label} ／ 2位 ${desireDefinition(desireSecondary).label}`
    desireResultName.textContent = `${formData.label}のエコーが生まれます`
  }

  function openDesireWork() {
    if (currentStage().id !== 's1' || !canAct()) return
    const work = workState()
    desirePrimary = progress.desirePrimary || work.primary || ''
    desireSecondary = progress.desireSecondary || work.secondary || ''
    desireWorkOpen = true
    actionError.textContent = ''
    renderDesireWork()
    updateControls()
    desirePrimaryOptions.querySelector('button')?.focus({ preventScroll: true })
  }

  function chooseDesire(rank, id) {
    if (!desireWorkOpen || !desireDefinition(id)) return
    if (rank === 'primary') {
      desirePrimary = id
      if (desireSecondary === id) desireSecondary = ''
    } else {
      if (desirePrimary === id) return
      desireSecondary = id
    }
    renderDesireWork()
    const container = rank === 'primary' ? desirePrimaryOptions : desireSecondaryOptions
    container.querySelector(`[data-desire="${id}"]`)?.focus({ preventScroll: true })
    if (window.MeguruDesireEvolution.resolve(desirePrimary, desireSecondary)) {
      desireConfirm.scrollIntoView({ block: 'nearest', behavior: window.MeguruMotion.reduced() ? 'auto' : 'smooth' })
    }
  }

  function completeDesireWork() {
    if (!desireWorkOpen || currentStage().id !== 's1') return
    const form = window.MeguruDesireEvolution.resolve(desirePrimary, desireSecondary)
    if (!form) return
    const now = new Date().toISOString()
    const nextWork = {
      version: 1, completed: true,
      primary: desirePrimary, secondary: desireSecondary,
      evolutionForm: form, completedAt: now, updatedAt: now,
    }
    const next = {
      ...progress,
      stage: 's3', lineIndex: 0,
      workCompleted: true, workCompletedAt: now,
      desirePrimary, desireSecondary, echoForm: form, formSelected: true,
      updatedAt: now,
    }
    if (PREVIEW_MODE) {
      progress = next
      desireWorkOpen = false
      goToStage(stageIndexById('s3'))
      return
    }

    const previousWorkRaw = localStorage.getItem(WORK_STORAGE_KEY)
    const previousProgressRaw = localStorage.getItem(STORAGE_KEY)
    const restore = (key, raw) => {
      try {
        if (raw === null) localStorage.removeItem(key)
        else localStorage.setItem(key, raw)
      } catch { /* 元の保存状態の復旧も試みる。 */ }
    }
    try {
      localStorage.setItem(WORK_STORAGE_KEY, JSON.stringify(nextWork))
      if (!persistProgress(next)) throw new Error('save')
      const savedWork = JSON.parse(localStorage.getItem(WORK_STORAGE_KEY) || '{}')
      const savedProgress = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
      if (savedWork.completed !== true || savedWork.evolutionForm !== form || savedProgress.workCompleted !== true || savedProgress.echoForm !== form) throw new Error('verify')
    } catch {
      restore(WORK_STORAGE_KEY, previousWorkRaw)
      restore(STORAGE_KEY, previousProgressRaw)
      progress = readProgress()
      actionError.textContent = '自己分析を保存できませんでした。選択は残っています。もう一度お試しください。'
      return
    }
    desireWorkOpen = false
    actionError.textContent = ''
    goToStage(stageIndexById('s3'))
  }

  function renderEchoFormChoices() {
    echoFormOptions.replaceChildren()
    for (const [id, form] of Object.entries(ECHO_FORMS)) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'echo-form-option'
      button.dataset.echoForm = id
      button.setAttribute('aria-label', `初期の${form.label}を選ぶ`)
      const image = document.createElement('img')
      image.src = form.src
      image.alt = ''
      image.draggable = false
      const name = document.createElement('strong')
      name.textContent = form.label
      const genre = document.createElement('small')
      genre.textContent = form.genre
      button.append(image, name, genre)
      button.addEventListener('click', () => selectEchoForm(id))
      echoFormOptions.appendChild(button)
    }
  }

  function selectedBook(form = currentEchoForm()) {
    return ECHO_BOOKS[form].find((book) => book.id === progress.bookForm) || null
  }

  function renderBookFormChoices() {
    const form = currentEchoForm()
    bookFormContext.textContent = `${ECHO_FORMS[form].label}に合う、3冊の本です。`
    bookFormOptions.replaceChildren()
    for (const book of ECHO_BOOKS[form]) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'echo-form-option book-form-option'
      button.dataset.bookForm = book.id
      button.setAttribute('aria-label', `${book.name}の本を選ぶ`)
      const image = document.createElement('img')
      image.src = book.src
      image.alt = ''
      image.draggable = false
      const name = document.createElement('strong')
      name.textContent = book.name
      button.append(image, name)
      button.addEventListener('click', () => selectBookForm(book.id))
      bookFormOptions.appendChild(button)
    }
  }

  function updateControls() {
    const current = currentStage()
    const last = isLastLine()
    const actionReady = canAct()
    const choicesReady = Boolean(current.choices) && last && !typing && !transitioning
    const selectionReady = current.id === 's5' && !progress.formSelected && !typing && !transitioning && !effectRunning
    const namingReady = current.id === 's5' && progress.formSelected === true && !progress.echoNamed && !typing && !transitioning && !effectRunning
    const bookSelectionReady = current.id === 's6' && progress.formSelected === true && !progress.bookFormSelected && !typing && !transitioning && !effectRunning
    const moveFocusToEchoSelection = selectionReady && document.activeElement === narration
    const moveFocusToNaming = namingReady && document.activeElement === narration
    const moveFocusToBookSelection = bookSelectionReady && document.activeElement === narration
    narration.hidden = Boolean(current.record) || desireWorkOpen || selectionReady || namingReady || bookSelectionReady || bookTransformAnimating
    narration.disabled = typing || transitioning || effectRunning || (current.action && last) || (current.choices && last)
    nextLabel.hidden = typing || transitioning || effectRunning || current.record || desireWorkOpen || selectionReady || namingReady || bookSelectionReady || bookTransformAnimating || (current.action && last) || (current.choices && last)
    nextLabel.textContent = '次へ'
    narration.setAttribute('aria-label', '次のセリフを表示する')
    speaker.hidden = !current.speaker || current.record || desireWorkOpen || selectionReady || namingReady || bookSelectionReady || bookTransformAnimating
    speaker.textContent = current.dragonSpeaker ? 'ドラゴン' : progress.echoName || mainState().echoCustomName || 'エコー'
    scene.dataset.echoDialogue = String(!speaker.hidden)
    actionButton.textContent = current.id === 's1' && progress.workCompleted ? '卵の様子を見る' : current.action || ''
    actionButton.hidden = !current.action || !last || typing || current.record || desireWorkOpen || bookSelectionReady || bookTransformAnimating
    actionButton.disabled = !actionReady
    choiceGroup.hidden = !choicesReady || selectionReady || namingReady
    desireWork.hidden = !desireWorkOpen || current.id !== 's1'
    echoNaming.hidden = !namingReady
    echoNameSave.disabled = !namingReady
    echoFormSelection.hidden = !selectionReady
    bookFormSelection.hidden = !bookSelectionReady
    for (const button of echoFormOptions.querySelectorAll('button')) button.disabled = !selectionReady
    for (const button of bookFormOptions.querySelectorAll('button')) button.disabled = !bookSelectionReady
    if (moveFocusToEchoSelection) echoFormOptions.querySelector('button')?.focus({ preventScroll: true })
    if (moveFocusToNaming) echoNameInput.focus({ preventScroll: true })
    if (moveFocusToBookSelection) bookFormOptions.querySelector('button')?.focus({ preventScroll: true })
    contextNote.hidden = current.id !== 's1' || desireWorkOpen
    contextNote.textContent = current.id === 's1'
      ? PREVIEW_MODE
        ? '自己分析ワーク\n個別再生では、選択と孵化を試せます。本編の保存やエコーの姿は変更しません。'
        : progress.workCompleted
          ? '自己分析ワークは完了済みです。\nこのまま卵の様子を確認できます。'
          : '自己分析ワーク\n5つの基本的欲求から、1位と2位を選びます。\n組み合わせに応じたエコーが生まれます。'
      : ''
    scene.dataset.stage = current.id
    scene.dataset.desireWork = String(desireWorkOpen && current.id === 's1')
    scene.dataset.echoNaming = String(namingReady)
    scene.dataset.echoSelection = String(selectionReady)
    scene.dataset.bookSelection = String(bookSelectionReady)
    scene.dataset.bookTransforming = String(bookTransformAnimating)
    scene.dataset.preview = String(PREVIEW_MODE)
    scene.dataset.line = String(lineIndex + 1)
    scene.dataset.typing = String(typing)
    scene.dataset.transitioning = String(transitioning)
    scene.dataset.effectRunning = String(effectRunning)
    scene.dataset.hatchStep = String(progress.hatchStep ?? 0)
    scene.dataset.hatched = String(progress.hatched === true)
    scene.dataset.hatchViewed = String(progress.hatchViewed === true)
    scene.dataset.firstMeetingSeen = String(progress.firstMeetingSeen === true)
    scene.dataset.inherited = String(progress.inherited === true)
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
    if (!eggLayer.hidden) rects.push(currentStage().hatch ? EGG_CLOSE : EGG)
    if (!eggCrack.hidden) rects.push(EGG_CLOSE)
    if (!echoLayer.hidden) rects.push(ECHO)
    if (!echoBookPlaceholder.hidden) rects.push(BOOK)
    if (!pageBundle.hidden && !currentStage().pageGift) rects.push(BUNDLE)
    const transform = sceneTransform(rects)
    placeRect(hatchGlow, GLOW, transform)
    if (!eggLayer.hidden) placeRect(eggLayer, currentStage().hatch ? EGG_CLOSE : EGG, transform)
    if (!eggCrack.hidden) placeRect(eggCrack, EGG_CLOSE, transform)
    if (!echoLayer.hidden) placeRect(echoLayer, ECHO, transform)
    if (!mentorLayer.hidden) {
      placeRect(mentorLayer, MENTOR, transform)
      // スマホの縦長画面では、ドラゴンが左端で切れないよう画面内へ寄せる。
      if (parseFloat(mentorLayer.style.left) < 6) mentorLayer.style.left = '6px'
    }
    if (!bookTransformLayer.hidden) placeRect(bookTransformLayer, ECHO, transform)
    if (!echoBookPlaceholder.hidden) placeRect(echoBookPlaceholder, BOOK, transform)
    if (!pageBundle.hidden) {
      if (currentStage().pageGift) placeGiftBundle(transform)
      else placeRect(pageBundle, BUNDLE, transform)
    }
  }

  // ドラゴンの胸元から取り出したページ束を、ドラゴンの右上に浮かべる。
  // 挟む動きの行き先（エコーの胸元）も、ここで画面上の位置として渡す。
  function placeGiftBundle(transform) {
    const mentor = {
      left: parseFloat(mentorLayer.style.left) || transform.left + MENTOR.x * transform.scale,
      top: parseFloat(mentorLayer.style.top) || transform.top + MENTOR.y * transform.scale,
      width: parseFloat(mentorLayer.style.width) || MENTOR.width * transform.scale,
      height: parseFloat(mentorLayer.style.height) || MENTOR.height * transform.scale,
    }
    const width = GIFT_BUNDLE_WIDTH * transform.scale
    const height = width * BUNDLE.height / BUNDLE.width
    const centerX = mentor.left + mentor.width * 0.98
    const centerY = mentor.top + mentor.height * 0.18
    Object.assign(pageBundle.style, {
      left: `${centerX - width / 2}px`, top: `${centerY - height / 2}px`,
      width: `${width}px`, height: `${height}px`,
    })
    pageBundle.style.setProperty('--page-gift-from-x', `${mentor.left + mentor.width * 0.5 - centerX}px`)
    pageBundle.style.setProperty('--page-gift-from-y', `${mentor.top + mentor.height * 0.55 - centerY}px`)
    const echoCenterX = transform.left + (ECHO.x + ECHO.width * 0.5) * transform.scale
    const echoChestY = transform.top + (ECHO.y + ECHO.height * 0.7) * transform.scale
    pageBundle.style.setProperty('--page-tuck-x', `${echoCenterX - centerX}px`)
    pageBundle.style.setProperty('--page-tuck-y', `${echoChestY - centerY}px`)
  }

  function inheritedPage() {
    try {
      const inheritance = JSON.parse(localStorage.getItem(INHERITANCE_STORAGE_KEY) || '{}')
      const book = inheritance.pages?.[0]
      if (!book) return null
      const stage = book.taughtStage ?? 1
      const volume = book.volumes?.find((item) => item.stage === stage)
      return {
        title: book.title,
        body: volume?.body ?? (book.paragraphs || []).join('\n\n'),
        note: book.note || '',
        date: book.sharedAt || book.discoveredAt,
      }
    } catch { return null }
  }
  function fillTextBlock(element, text) {
    element.replaceChildren()
    for (const value of String(text || '').split(/\n\s*\n/).map((item) => item.trim()).filter(Boolean)) {
      const paragraph = document.createElement('p')
      paragraph.textContent = value
      element.appendChild(paragraph)
    }
  }
  function renderRecord() {
    const page = inheritedPage()
    recordEditor.hidden = false
    scene.inert = true
    recordReturn.textContent = progress.bookFormSelected ? 'エコーの本の姿に戻る' : 'エコーの姿に戻る'
    recordTitle.textContent = page?.title || '学びの記録'
    fillTextBlock(recordBody, page?.body || '引き継いだ記録は、通常の記録画面から確認できます。')
    recordNote.textContent = page?.note || 'まだ入力されていません。'
    recordDate.textContent = page?.date ? `学びを保存した日：${new Intl.DateTimeFormat('ja-JP', { dateStyle: 'long' }).format(new Date(page.date))}` : ''
    const story = page?.note
      ? 'ドラゴンに教えた、あのページ。\nあなたが添えた言葉も、そのまま残っている。'
      : 'ドラゴンに教えた、あのページ。\n学びの記録が、そのまま残っている。'
    recordReturn.disabled = true
    startTypewriter(story, recordStory, () => { recordReturn.disabled = false })
  }

  function renderStage() {
    const current = currentStage()
    sceneImage.src = ASSETS.desk
    const hatchStep = progress.hatchStep ?? 0
    eggLayer.hidden = !(current.egg || (current.hatch && hatchStep < 3 && !progress.hatchViewed))
    eggCrack.hidden = !(current.hatch && hatchStep >= 2 && hatchStep < 3 && !progress.hatchViewed)
    echoLayer.hidden = !(current.echo || (current.hatch && (hatchStep >= 3 || progress.hatchViewed)))
    const echoForm = currentEchoForm()
    const book = selectedBook(echoForm)
    const showBook = progress.bookFormSelected === true && Boolean(book)
    echoLayer.src = showBook ? book.src : ECHO_FORMS[echoForm].src
    echoLayer.alt = showBook ? `${ECHO_FORMS[echoForm].label}が変わった、${book.name}の本` : `初期の${ECHO_FORMS[echoForm].label}`
    mentorLayer.hidden = !['s4-meeting', 's4-dragon', 's4-gift', 's4-tucked', 's4-page', 's5', 's5r', 's6', 's7', 's9', 's10'].includes(current.id)
    echoLayer.classList.toggle('is-welcoming', current.id === 's4-meeting')
    echoLayer.classList.toggle('is-receiving-pages', current.id === 's4-tucked')
    scene.dataset.echoForm = echoForm
    scene.dataset.bookForm = showBook ? book.id : ''
    bookTransformLayer.hidden = true
    bookTransformLayer.classList.remove('is-emerging-book')
    echoLayer.classList.remove('is-becoming-book')
    echoBookPlaceholder.src = showBook ? book.src : '../scene2/assets/learning-book.png'
    echoBookPlaceholder.hidden = !current.book
    // 学びのページは、孵化のあとにドラゴンが取り出してエコーへ挟む。挟んだあとは束として出さない。
    pageBundle.hidden = !(current.pageGift && !progress.inherited)
    pageBundle.classList.remove('is-tucking')
    pageBundle.classList.toggle('is-emerging-from-dragon', Boolean(current.pageGift))
    if (current.pageGift) {
      pageBundle.setAttribute('role', 'img')
      pageBundle.setAttribute('aria-label', 'ドラゴンが取り出した学びのページ')
    } else {
      pageBundle.removeAttribute('role')
      pageBundle.removeAttribute('aria-label')
    }
    hatchGlow.hidden = !(current.hatch || current.book || current.id === 's4-tucked')
    recordEditor.hidden = !current.record
    scene.inert = false
    if (current.id === 's6' && !progress.bookFormSelected) renderBookFormChoices()
    renderChoices()
    updateControls()
    layoutImageControls()
    if (current.record) renderRecord()
    else if (current.id === 's5' && progress.formSelected && !progress.echoNamed) {
      typeController?.cancel()
      typing = false
      narrationText.textContent = ''
      updateControls()
    } else if (current.id === 's5' && !progress.formSelected) {
      typeController?.cancel()
      typing = false
      narrationText.textContent = ''
      updateControls()
    } else if (current.id === 's6' && !progress.bookFormSelected) {
      typeController?.cancel()
      typing = false
      narrationText.textContent = ''
      updateControls()
    } else if (!current.hatch || progress.hatchViewed) startTypewriter(currentLines()[lineIndex])
  }

  function goToStage(nextIndex) {
    if (transitioning) return
    typeController?.cancel()
    typing = false
    transitioning = true
    updateControls()
    // シーン8はずっと同じ庭なので、セリフの切り替わりで背景を暗くしない。
    const duration = window.MeguruMotion.reduced() ? 0 : 180
    window.setTimeout(() => {
      stageIndex = nextIndex
      lineIndex = 0
      writeProgress({ stage: currentStage().id, lineIndex: 0 })
      renderStage()
      window.setTimeout(() => { transitioning = false; updateControls(); layoutImageControls() }, duration)
    }, duration)
  }

  function advanceNarration() {
    if (transitioning || effectRunning || currentStage().record || currentStage().hatch && !progress.hatchViewed) return
    if (advancing) return
    if (!isLastLine()) {
      advancing = true
      lineIndex += 1
      writeProgress({ stage: currentStage().id, lineIndex })
      startTypewriter(currentLines()[lineIndex])
      window.setTimeout(() => { advancing = false }, 180)
      return
    }
    if (currentStage().pageGift) {
      tuckPagesIntoEcho()
      return
    }
    if (typeof currentStage().next === 'string') goToStage(stageIndexById(currentStage().next))
  }

  function saveGeneratedEntity() {
    if (progress.hatched) return true
    const now = new Date().toISOString()
    const work = workState()
    const echoForm = currentEchoForm()
    const selection = {
      echoForm,
      formSelected: true,
      desirePrimary: progress.desirePrimary || work.primary || '',
      desireSecondary: progress.desireSecondary || work.secondary || '',
    }
    if (!PREVIEW_MODE) {
      const previousRaw = localStorage.getItem(MAIN_STORAGE_KEY)
      try {
        const main = mainState()
        main.evolved = true
        main.evolutionStage = 1
        main.evolutionForm = echoForm
        main.desirePrimary = selection.desirePrimary
        main.desireSecondary = selection.desireSecondary
        main.dragonCompanion = false
        localStorage.setItem(MAIN_STORAGE_KEY, JSON.stringify(main))
        if (!persistProgress({ ...progress, ...selection, hatched: true, entityGenerated: true, entityId: 'echo-primary-v1', hatchedAt: now, hatchStep: 0, updatedAt: now })) {
          if (previousRaw === null) localStorage.removeItem(MAIN_STORAGE_KEY)
          else localStorage.setItem(MAIN_STORAGE_KEY, previousRaw)
          throw new Error('save')
        }
      } catch {
        actionError.textContent = '保存できませんでした。もう一度お試しください。'
        return false
      }
    } else {
      progress = { ...progress, ...selection, hatched: true, entityGenerated: true, entityId: 'echo-primary-v1', hatchedAt: now, hatchStep: 0 }
    }
    return true
  }

  function stopHatchAnimation() {
    window.clearTimeout(hatchAnimationTimer)
    window.clearTimeout(hatchStartTimer)
    hatchAnimationTimer = 0
    hatchStartTimer = 0
    hatchReady = false
    hatchAnimationLoading.classList.remove('is-leaving')
    hatchAnimationLoading.hidden = true
    hatchAnimationOverlay.hidden = true
    hatchAnimationOverlay.setAttribute('aria-hidden', 'true')
    if (hatchAnimationFrame.getAttribute('src') !== 'about:blank') hatchAnimationFrame.src = 'about:blank'
  }

  function completeHatchView() {
    if (progress.hatchViewed) {
      stopHatchAnimation()
      hatchAnimating = false
      effectRunning = false
      return
    }
    progress = { ...progress, hatchStep: 4, hatchViewed: true }
    writeProgress({ hatchStep: 4, hatchViewed: true, hatchViewedAt: new Date().toISOString() })
    hatchAnimating = false
    effectRunning = false
    stopHatchAnimation()
    renderStage()
  }

  function beginHatchAnimation() {
    if (!hatchAnimating || progress.hatchViewed) return
    const start = hatchAnimationFrame.contentWindow?.__startEvolution
    if (typeof start !== 'function') {
      completeHatchView()
      return
    }
    window.clearTimeout(hatchAnimationTimer)
    try { start() } catch {
      completeHatchView()
      return
    }
    // 再生開始後の時間を確保し、読み込み時間が演出の完了判定を短くしないようにする。
    hatchAnimationTimer = window.setTimeout(completeHatchView, 22000)
    hatchAnimationLoading.classList.remove('is-leaving')
    hatchAnimationLoading.hidden = true
  }

  function scheduleHatchAnimation() {
    if (!hatchAnimating || hatchReady || progress.hatchViewed) return
    hatchReady = true
    const elapsed = performance.now() - hatchLoadingStartedAt
    // 準備完了を確認してから開始し、ロード画面の視認時間も確保する。
    hatchStartTimer = window.setTimeout(beginHatchAnimation, Math.max(0, 700 - elapsed))
  }

  function startHatch(resume = false) {
    if (hatchAnimating || progress.hatchViewed) return
    if (!resume && (!canAct() || !progress.workCompleted)) return
    if (!saveGeneratedEntity()) return
    stageIndex = stageIndexById('s4')
    lineIndex = 0
    writeProgress({ stage: 's4', lineIndex: 0 })
    hatchAnimating = true
    effectRunning = true
    renderStage()
    if (window.MeguruMotion.reduced()) {
      completeHatchView()
      return
    }
    hatchReady = false
    hatchLoadingStartedAt = performance.now()
    hatchAnimationLoading.classList.remove('is-leaving')
    hatchAnimationLoading.hidden = false
    hatchAnimationOverlay.hidden = false
    hatchAnimationOverlay.setAttribute('aria-hidden', 'false')
    const form = currentEchoForm()
    hatchAnimationFrame.src = `./hatch/index.html?embed=1&sound=off&form=${encodeURIComponent(form)}${window.MeguruMotion?.reduced() ? '&static=1' : ''}`
    // 読み込みやWebGLの失敗だけで物語が止まらないよう、必ず完了へ進める。
    window.clearTimeout(hatchAnimationTimer)
    hatchAnimationTimer = window.setTimeout(completeHatchView, 22000)
  }

  function saveEchoName() {
    if (currentStage().id !== 's5' || progress.echoNamed || transitioning) return
    const name = echoNameInput.value.trim().slice(0, 12)
    if (!name) {
      echoNameError.textContent = '名前を入力してください。'
      echoNameInput.focus()
      return
    }
    const now = new Date().toISOString()
    const next = { ...progress, echoNamed: true, echoName: name, echoNamedAt: now, updatedAt: now }
    if (PREVIEW_MODE) {
      progress = next
      renderStage()
      return
    }
    const previousMainRaw = localStorage.getItem(MAIN_STORAGE_KEY)
    const previousProgressRaw = localStorage.getItem(STORAGE_KEY)
    const restore = (key, raw) => {
      try {
        if (raw === null) localStorage.removeItem(key)
        else localStorage.setItem(key, raw)
      } catch { /* 元の保存状態の復旧も試みる。 */ }
    }
    try {
      const main = mainState()
      main.echoCustomName = name
      localStorage.setItem(MAIN_STORAGE_KEY, JSON.stringify(main))
      if (!persistProgress(next)) throw new Error('save')
      if (mainState().echoCustomName !== name || !readProgress().echoNamed) throw new Error('verify')
    } catch {
      restore(MAIN_STORAGE_KEY, previousMainRaw)
      restore(STORAGE_KEY, previousProgressRaw)
      progress = readProgress()
      echoNameError.textContent = '名前を保存できませんでした。入力した名前は残っています。もう一度お試しください。'
      return
    }
    echoNameError.textContent = ''
    renderStage()
  }

  function selectEchoForm(id) {
    if (!ECHO_FORMS[id] || currentStage().id !== 's5' || progress.formSelected || transitioning) return
    actionError.textContent = ''
    const now = new Date().toISOString()
    const next = { ...progress, echoForm: id, formSelected: true, echoSelectedAt: now, updatedAt: now }
    if (PREVIEW_MODE) {
      progress = next
      renderStage()
      return
    }
    const previousRaw = localStorage.getItem(MAIN_STORAGE_KEY)
    try {
      const main = mainState()
      main.evolved = true
      main.evolutionStage = 1
      main.evolutionForm = id
      main.dragonCompanion = false
      localStorage.setItem(MAIN_STORAGE_KEY, JSON.stringify(main))
      if (!persistProgress(next)) throw new Error('save')
    } catch {
      if (previousRaw === null) localStorage.removeItem(MAIN_STORAGE_KEY)
      else localStorage.setItem(MAIN_STORAGE_KEY, previousRaw)
      actionError.textContent = 'エコーの姿を保存できませんでした。もう一度お試しください。'
      return
    }
    renderStage()
  }

  function selectBookForm(id) {
    if (currentStage().id !== 's6' || progress.bookFormSelected || effectRunning || transitioning) return
    const book = ECHO_BOOKS[currentEchoForm()].find((item) => item.id === id)
    if (!book) return
    const now = new Date().toISOString()
    const next = { ...progress, bookForm: id, bookFormSelected: true, bookSelectedAt: now, updatedAt: now }
    if (!persistProgress(next)) {
      actionError.textContent = '本の姿を保存できませんでした。もう一度お試しください。'
      return
    }
    actionError.textContent = ''
    startBookTransform(book)
  }

  function finishBookTransform() {
    window.clearTimeout(bookTransformTimer)
    bookTransformTimer = 0
    bookTransformLayer.hidden = true
    bookTransformLayer.classList.remove('is-emerging-book')
    echoLayer.classList.remove('is-becoming-book')
    bookTransformAnimating = false
    effectRunning = false
    renderStage()
  }

  function startBookTransform(book) {
    bookTransformAnimating = true
    effectRunning = true
    updateControls()
    if (window.MeguruMotion.reduced()) {
      finishBookTransform()
      return
    }
    bookTransformLayer.src = book.src
    bookTransformLayer.hidden = false
    bookTransformLayer.classList.remove('is-emerging-book')
    echoLayer.classList.remove('is-becoming-book')
    void bookTransformLayer.offsetWidth
    bookTransformLayer.classList.add('is-emerging-book')
    echoLayer.classList.add('is-becoming-book')
    layoutImageControls()
    bookTransformTimer = window.setTimeout(finishBookTransform, 1500)
  }

  // ドラゴンに教えた学びのページ（シェア済みのもの）を、新しいエコーへ渡す記録として写す。
  function inheritanceSnapshot() {
    const empty = { id: 'intro-learning-inheritance-v1', receivedAt: new Date().toISOString(), pages: [], answers: [], dailyAssignments: [], fsrsMigration: 'not-connected' }
    try {
      const archive = JSON.parse(localStorage.getItem(ARCHIVE_STORAGE_KEY) || '{}')
      const pages = (archive.books || []).filter((book) => (book.taughtStage ?? (book.sharedAt ? 1 : 0)) > 0)
      const ids = new Set(pages.map((book) => book.id))
      return {
        ...empty,
        pages,
        answers: (archive.answers || []).filter((answer) => ids.has(answer.bookId)),
        dailyAssignments: (archive.dailyAssignments || []).filter((item) => ids.has(item.bookId)),
        weeklyGenre: archive.weeklyGenre,
        weeklyGenreWeek: archive.weeklyGenreWeek,
      }
    } catch { return empty }
  }

  function applyInheritance() {
    if (progress.inherited) return true
    try {
      const appliedAt = new Date().toISOString()
      if (!PREVIEW_MODE) {
        // 以前の流れでシーン7が保存した写しがあれば、それをそのまま使う。
        if (!localStorage.getItem(INHERITANCE_STORAGE_KEY)) localStorage.setItem(INHERITANCE_STORAGE_KEY, JSON.stringify(inheritanceSnapshot()))
        if (!localStorage.getItem(APPLIED_STORAGE_KEY)) {
          localStorage.setItem(APPLIED_STORAGE_KEY, JSON.stringify({ inheritanceId: 'intro-learning-inheritance-v1', appliedAt, entityId: 'echo-primary-v1', fsrsMigration: 'not-connected' }))
        }
      }
      const next = { ...progress, inherited: true, inheritedAt: appliedAt, updatedAt: appliedAt }
      if (!persistProgress(next)) throw new Error('save')
      return true
    } catch {
      actionError.textContent = '学びのページを渡せませんでした。元の記録は保持されています。もう一度お試しください。'
      return false
    }
  }

  // ドラゴンが取り出したページ束を、そのままエコーの胸元へ挟む。
  function tuckPagesIntoEcho() {
    if (currentStage().id !== 's4-gift' || effectRunning || transitioning || typing) return
    if (!applyInheritance()) return
    actionError.textContent = ''
    effectRunning = true
    updateControls()
    const reduced = window.MeguruMotion.reduced()
    pageBundle.classList.remove('is-emerging-from-dragon')
    void pageBundle.offsetWidth
    pageBundle.classList.add('is-tucking')
    window.MeguruStory.playPaper()
    window.setTimeout(() => {
      // ページが届いた瞬間に、エコーがやわらかく光る。
      hatchGlow.hidden = false
      echoLayer.classList.add('is-receiving-pages')
      layoutImageControls()
    }, reduced ? 0 : 880)
    window.setTimeout(() => {
      effectRunning = false
      goToStage(stageIndexById('s4-tucked'))
    }, reduced ? 0 : 1350)
  }

  // 本の姿になったエコーが、挟んでもらったページをひらく。
  function openInheritedPages() {
    if (!canAct() || currentStage().id !== 's6') return
    if (!applyInheritance()) return
    window.MeguruStory.playPaper()
    goToStage(stageIndexById('s7'))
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
      farewellOverlay.classList.add('is-frame-ready')
      farewellLoading.hidden = true
      farewellError.hidden = true
      scene.dataset.farewellVideo = 'playing'
      farewellVideo.muted = mainState().soundOn === false
    } catch {
      showFarewellError('自動再生できませんでした。「動画を再生する」を使うか、このまま進んでください。')
    } finally {
      farewellVideoStarting = false
    }
  }

  function showFarewellError(message) {
    farewellVideoRequested = false
    farewellVideoStarting = false
    farewellVideo.pause()
    farewellLoading.hidden = true
    farewellErrorText.textContent = message
    farewellError.hidden = false
    scene.dataset.farewellVideo = 'error'
    effectRunning = false
    transitioning = false
    updateControls()
  }

  function startFarewellVideo() {
    if (farewellVideoFinished || !canAct() || !['s9', 's10'].includes(currentStage().id)) return
    farewellVideoRequested = true
    effectRunning = true
    transitioning = true
    farewellError.hidden = true
    farewellLoading.hidden = false
    farewellOverlay.hidden = false
    farewellOverlay.setAttribute('aria-hidden', 'false')
    scene.dataset.farewellVideo = 'loading'
    updateControls()
    if (farewellVideo.readyState >= 3) {
      void playFarewellWhenReady()
      return
    }
    farewellVideo.muted = true
    if (farewellVideo.error || farewellVideo.readyState === 0) farewellVideo.load()
  }

  function beginDeparture() {
    if (farewellDeparting) return
    farewellDeparting = true
    effectRunning = true
    mentorLayer.hidden = false
    mentorLayer.classList.add('is-departing')
    window.setTimeout(completeScene8, window.MeguruMotion.reduced() ? 0 : 1500)
  }

  function finishFarewellVideo() {
    if (farewellVideoFinished) return
    farewellVideoFinished = true
    farewellVideoRequested = false
    farewellVideoStarting = false
    farewellVideo.pause()
    farewellLoading.hidden = true
    farewellError.hidden = true
    farewellOverlay.hidden = true
    farewellOverlay.setAttribute('aria-hidden', 'true')
    scene.dataset.farewellVideo = 'complete'
    effectRunning = false
    transitioning = false
    beginDeparture()
  }

  function completeScene8() {
    if (progress.completed) return
    const now = new Date().toISOString()
    if (!writeProgress({ completed: true, completedAt: now, homeReturned: true, homeReturnedAt: now })) {
      actionError.textContent = '保存できませんでした。もう一度お試しください。'
      return
    }
    window.location.assign((window.__SITE_ROOT__||'/'))
  }

  function performAction() {
    if (currentStage().id === 's1') {
      if (progress.workCompleted) goToStage(stageIndexById('s3'))
      else openDesireWork()
      return
    }
    if (!canAct()) return
    if (currentStage().id === 's3') startHatch()
    else if (currentStage().id === 's6') openInheritedPages()
    else if (['s9', 's10'].includes(currentStage().id)) startFarewellVideo()
  }

  function chooseInteraction(id) {
    if (transitioning || typing || currentStage().id !== 's5' || !progress.formSelected) return
    writeProgress({ firstMeetingChoice: id, firstMeetingSeen: true, firstMeetingSeenAt: new Date().toISOString() })
    goToStage(stageIndexById('s5r'))
  }

  narration.addEventListener('click', advanceNarration)
  actionButton.addEventListener('click', performAction)
  desireConfirm.addEventListener('click', completeDesireWork)
  echoNameSave.addEventListener('click', saveEchoName)
  echoNameInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      saveEchoName()
    }
  })
  echoNameInput.addEventListener('input', () => { echoNameError.textContent = '' })
  recordReturn.addEventListener('click', () => { recordEditor.hidden = true; scene.inert = false; goToStage(stageIndexById('s9')) })
  farewellPlay.addEventListener('click', startFarewellVideo)
  farewellContinue.addEventListener('click', finishFarewellVideo)
  farewellVideo.addEventListener('canplay', () => {
    if (farewellVideoRequested && !farewellVideoFinished) void playFarewellWhenReady()
  })
  farewellVideo.addEventListener('play', () => { farewellError.hidden = true })
  farewellVideo.addEventListener('ended', finishFarewellVideo)
  farewellVideo.addEventListener('error', () => {
    showFarewellError('映像を読み込めませんでした。「動画を再生する」で再試行するか、このまま進んでください。')
  })
  hatchAnimationSkip.addEventListener('click', completeHatchView)
  hatchAnimationFrame.addEventListener('load', () => {
    const startWhenReady = () => {
      if (!hatchAnimating || hatchReady || progress.hatchViewed) return
      if (hatchAnimationFrame.contentWindow?.__SCENE_READY__ === true) {
        scheduleHatchAnimation()
        return
      }
      hatchStartTimer = window.setTimeout(startWhenReady, 100)
    }
    startWhenReady()
  })
  window.addEventListener('message', (event) => {
    if (event.origin !== window.location.origin || event.source !== hatchAnimationFrame.contentWindow) return
    const type = event.data?.type
    if (type === 'meguru-hatch-ready') scheduleHatchAnimation()
    else if (type === 'meguru-hatch-complete' || type === 'meguru-hatch-error') completeHatchView()
  })
  sceneImage.addEventListener('load', layoutImageControls)
  window.addEventListener('resize', layoutImageControls, { passive: true })
  window.addEventListener('orientationchange', layoutImageControls, { passive: true })
  if ('ResizeObserver' in window) new ResizeObserver(layoutImageControls).observe(visualStage)

  window.MeguruStory.bindClickSound(document)
  renderEchoFormChoices()
  renderStage()
  if (currentStage().id === 's4' && !progress.hatchViewed) startHatch(true)
})()
