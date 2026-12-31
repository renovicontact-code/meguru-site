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
    echo: ((window.__SITE_ROOT__||'/')+'echo-art/infant/forest-1.webp'),
  })
  const ECHO_FORMS = Object.freeze({
    financial: { src: ((window.__SITE_ROOT__||'/')+'echo-art/infant/forest-1.webp'), label: '森系エコー', genre: '森系' },
    human: { src: ((window.__SITE_ROOT__||'/')+'echo-art/infant/animal-1.webp'), label: '獣系エコー', genre: '獣系' },
    relationship: { src: ((window.__SITE_ROOT__||'/')+'echo-art/infant/dragon-1.webp'), label: 'ドラゴン系エコー', genre: 'ドラゴン系' },
    experience: { src: ((window.__SITE_ROOT__||'/')+'echo-art/infant/spirit-1.webp'), label: '精霊系エコー', genre: '精霊系' },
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
  // 庭の芝生に立たせる大きさ（画面の高さに対する割合）と、絵の縦横比。
  // 卵の絵は 768×990、エコーと本の姿は正方形の枠に、足もと（下端）をそろえて入れる。
  const EGG_ASPECT = 768 / 990
  const EGG_HEIGHT = 0.27
  const EGG_CLOSE_HEIGHT = 0.38
  const ECHO_HEIGHT = 0.5
  // すみかで生命力 99% のときと同じ、虹色の翼を広げたドラゴンの絵（1351×1164）。エコーの左上を飛ぶ。
  const MENTOR_ASPECT = 1351 / 1164
  const MENTOR_SCALE = 0.45
  // ドラゴンが取り出すページ束（230×307）は、ドラゴンの幅の6割ほどの大きさで手もとに浮かべる。
  const BUNDLE_ASPECT = 307 / 230
  const BUNDLE_SCALE = 0.6
  // ドラゴンが取り出したページを、本の姿のエコーへ綴じるまで手もとに浮かべておく場面
  const PAGE_HOLD_STAGES = Object.freeze(['s4-gift', 's4-page', 's5', 's5r', 's6'])
  // 以前の流れで保存された場面は、近い場面に読み替える
  const STAGE_ALIASES = Object.freeze({ 's4-tucked': 's4-page', s8: 's9' })

  const STAGES = Object.freeze([
    { id: 's1', egg: true, action: '自己分析ワークを開く', lines: ['庭には、託された卵と、これまでの学びが残っている。'] },
    { id: 's3', egg: true, action: '卵の様子を見る', nextLabel: '卵の様子を見る', lines: ['自己分析ワークを完了しました。', '卵が、小さく揺れている。'] },
    { id: 's4', hatch: true, next: 's4-meeting', lines: ['卵から、小さなエコーが生まれた。'] },
    { id: 's4-meeting', echo: true, speaker: true, next: 's4-dragon', lines: ['……君が、待っていてくれたの？'] },
    // 孵化のあと、ドラゴンが自分の学びのページを取り出す。エコーが本の姿を選んだあとに、そこへ綴じる。
    { id: 's4-dragon', echo: true, speaker: true, dragonSpeaker: true, next: 's4-gift', lines: ['よく、生まれてきてくれたね。', 'この子に、君から教えてもらった学びのページを渡そうと思う。'] },
    { id: 's4-gift', echo: true, speaker: true, dragonSpeaker: true, pageGift: true, next: 's4-page', lines: ['君が教えてくれたことは、全部このページに残っているよ。', 'この子が本の姿になったら、そこに綴じてあげよう。'] },
    { id: 's4-page', echo: true, speaker: true, next: 's5', lines: ['それ、君が学んできたこと？', '私にも、教えてくれる？'] },
    { id: 's5', echo: true, speaker: true, choices: true, lines: ['……こんにちは。'] },
    { id: 's5r', echo: true, next: 's6', lines: [] },
    { id: 's6', echo: true, speaker: true, action: 'ページを綴じる', lines: ['この姿なら、そのページをしっかり綴じておけるね。', 'ドラゴン、ここに綴じて。'] },
    { id: 's7', book: true, next: 's9', lines: ['ドラゴンの学びのページが、エコーの本に綴じられた。'] },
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
  const groundShadow = document.getElementById('echo-ground-shadow')
  const bindingOverlay = document.getElementById('scene8-binding-overlay')
  const bindingVideo = document.getElementById('scene8-binding-video')
  const bindingError = document.getElementById('scene8-binding-error')
  const bindingErrorText = document.getElementById('scene8-binding-error-text')
  const bindingPlay = document.getElementById('scene8-binding-play')
  const bindingContinue = document.getElementById('scene8-binding-continue')
  const farewellOverlay = document.getElementById('scene8-farewell-overlay')
  const farewellVideo = document.getElementById('scene8-farewell-video')
  const farewellLoading = document.getElementById('scene8-farewell-loading')
  const farewellError = document.getElementById('scene8-farewell-error')
  const farewellErrorText = document.getElementById('scene8-farewell-error-text')
  const farewellPlay = document.getElementById('scene8-farewell-play')
  const farewellContinue = document.getElementById('scene8-farewell-continue')
  // 画面の形（縦長・横長）に合う映像を選ぶ（../farewell-film.js）
  const farewellFilm = window.MeguruFarewellFilm.create({
    overlay: farewellOverlay,
    video: farewellVideo,
    poster: document.getElementById('scene8-farewell-poster'),
    ambient: document.getElementById('scene8-farewell-ambient'),
  })
  const hatchAnimationOverlay = document.getElementById('hatch-animation-overlay')
  const hatchAnimationFrame = document.getElementById('hatch-animation-frame')
  const hatchAnimationLoading = document.getElementById('hatch-animation-loading')

  function readProgress() { try { return { ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') } } catch { return {} } }
  function workState() { try { return JSON.parse(localStorage.getItem(WORK_STORAGE_KEY) || '{}') } catch { return {} } }
  function mainState() { try { return JSON.parse(localStorage.getItem(MAIN_STORAGE_KEY) || '{}') } catch { return {} } }
  // 孵化した瞬間から、エコーの生命力が1時間に 1 ずつ減り始める（すでに孵化していたときは数え直さない）
  function startEchoVitalityClock(main, now) {
    if (Number(main.evolutionStage) >= 1) return
    main.financialEchoLastLearningAt = now
    main.financialEchoAppliedDecayHours = 0
    delete main.financialEchoAppliedDecayDays
  }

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
  let bindingFinished = false
  let bindingMutedBySystem = false
  // 選んだ本でページを綴じる映像（../book-close-video.js の playChosen）
  let bindingEffect = null
  let farewellVideoRequested = false
  let farewellVideoStarting = false
  let farewellVideoFinished = false
  let farewellFramePresented = false
  let farewellDeparting = false
  let farewellLoadTimer = 0
  let farewellNoticeTimer = 0
  // 最後まで見たあと、映像の終わりの深い緑を残しておく時間（ミリ秒）
  const FAREWELL_AFTERGLOW = 1300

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
      const ready = previous.selfAnalysisReady === true || previous.homeReturned === true
      // シーン7で卵を受け取っているのに、すみか側の記録だけが抜けているときは、ここで書き足す
      // （シーン7へ戻すと、卵を取り出す映像がもう一度流れて、先へ進めなくなる）
      const main = mainState()
      if (ready && previous.eggReceived === true && main.eggReceived !== true) {
        localStorage.setItem(MAIN_STORAGE_KEY, JSON.stringify({ ...main, eggReceived: true }))
      }
      allowed = ready && mainState().eggReceived === true
      // シーン7の途中まで見ているなら、映像は省いて続きの場面から
      if (!allowed && previous.stage) {
        window.location.replace(((window.__SITE_ROOT__||'/')+'meguru/scene7/index.html?intro=done'))
        return
      }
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

  const savedStage = STAGE_ALIASES[progress.stage] || progress.stage
  let stageIndex = RESTART_MODE ? 0 : Math.max(0, STAGES.findIndex((item) => item.id === savedStage))
  if (!RESTART_MODE) {
    if (progress.hatched && !progress.hatchViewed) stageIndex = stageIndexById('s4')
    else {
      // 保存済みの進み具合より前へは戻さない。ページを綴じる場面は、綴じる映像を見終えるまで飛ばさない。
      const floors = []
      if (progress.workCompleted) floors.push('s3')
      if (progress.hatchViewed) floors.push('s4-meeting')
      if (progress.firstMeetingSeen) floors.push('s5r')
      if (progress.pagesBound) floors.push('s7')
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
    narration.hidden = desireWorkOpen || selectionReady || namingReady || bookSelectionReady || bookTransformAnimating
    narration.disabled = typing || transitioning || effectRunning || (current.action && last) || (current.choices && last)
    nextLabel.hidden = typing || transitioning || effectRunning || desireWorkOpen || selectionReady || namingReady || bookSelectionReady || bookTransformAnimating || (current.action && last) || (current.choices && last)
    nextLabel.textContent = '次へ'
    narration.setAttribute('aria-label', '次のセリフを表示する')
    speaker.hidden = !current.speaker || desireWorkOpen || selectionReady || namingReady || bookSelectionReady || bookTransformAnimating
    speaker.textContent = current.dragonSpeaker ? 'ドラゴン' : progress.echoName || mainState().echoCustomName || 'エコー'
    scene.dataset.echoDialogue = String(!speaker.hidden)
    // セリフ枠の色は話し手で変える（ドラゴンは淡い藤色、生まれたエコーは姿に合わせた色）
    scene.dataset.speakerRole = speaker.hidden ? '' : current.dragonSpeaker ? 'dragon' : 'echo'
    actionButton.textContent = current.id === 's1' && progress.workCompleted ? '卵の様子を見る' : current.action || ''
    actionButton.hidden = !current.action || !last || typing || desireWorkOpen || bookSelectionReady || bookTransformAnimating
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

  // 卵・エコー・本の姿は、庭の芝生の上に立たせる。
  // 足もとは字幕の少し上の、画面の大きさだけで決まる位置にそろえる（選択肢が開いても動かない）。
  function groundBox(aspect, heightRatio) {
    const width = visualStage.clientWidth
    const height = visualStage.clientHeight
    const reserve = Math.max(150, Math.min(240, height * 0.2))
    const ground = height - reserve - height * 0.02
    const maxHeight = Math.max(96, ground - Math.max(56, height * 0.1))
    let boxHeight = Math.min(height * heightRatio, maxHeight)
    let boxWidth = boxHeight * aspect
    const maxWidth = width * (width < 700 ? 0.66 : 0.42)
    if (boxWidth > maxWidth) {
      boxWidth = maxWidth
      boxHeight = boxWidth / aspect
    }
    return { left: (width - boxWidth) / 2, top: ground - boxHeight, width: boxWidth, height: boxHeight }
  }
  function placeBox(element, box) {
    element.style.left = `${box.left}px`
    element.style.top = `${box.top}px`
    element.style.width = `${box.width}px`
    element.style.height = `${box.height}px`
  }
  function layoutImageControls() {
    const hatchClose = Boolean(currentStage().hatch)
    const eggBox = groundBox(EGG_ASPECT, hatchClose ? EGG_CLOSE_HEIGHT : EGG_HEIGHT)
    const echoBox = groundBox(1, ECHO_HEIGHT)
    // 光は、いま芝生の上にいるもの（卵か、エコー・本の姿）を包む
    const glowTarget = !eggLayer.hidden && echoLayer.hidden ? eggBox : echoBox
    placeBox(hatchGlow, {
      left: glowTarget.left - glowTarget.width * 0.07,
      top: glowTarget.top - glowTarget.height * 0.15,
      width: glowTarget.width * 1.14,
      height: glowTarget.height * 1.2,
    })
    if (!eggLayer.hidden) placeBox(eggLayer, eggBox)
    if (!eggCrack.hidden) placeBox(eggCrack, eggBox)
    if (!echoLayer.hidden) placeBox(echoLayer, echoBox)
    if (!bookTransformLayer.hidden) placeBox(bookTransformLayer, echoBox)
    if (!echoBookPlaceholder.hidden) placeBox(echoBookPlaceholder, echoBox)
    // 芝生に落ちる影：足もとに小さく敷いて、浮いて見えないようにする
    const shadowTarget = !echoLayer.hidden || !echoBookPlaceholder.hidden ? echoBox : !eggLayer.hidden ? eggBox : null
    groundShadow.hidden = !shadowTarget
    if (shadowTarget) {
      const shadowWidth = shadowTarget.width * 0.66
      const shadowHeight = Math.max(10, shadowTarget.width * 0.1)
      placeBox(groundShadow, {
        left: shadowTarget.left + (shadowTarget.width - shadowWidth) / 2,
        top: shadowTarget.top + shadowTarget.height - shadowHeight * 0.62,
        width: shadowWidth,
        height: shadowHeight,
      })
    }
    // ドラゴンは、エコーの左上の空を飛ぶ（スマホでは画面の左端で切れないよう寄せる）
    const mentorHeight = echoBox.height * MENTOR_SCALE
    const mentorWidth = mentorHeight * MENTOR_ASPECT
    const mentorBox = {
      left: Math.max(6, echoBox.left - mentorWidth * 1.02),
      top: Math.max(56, echoBox.top - mentorHeight * 0.1),
      width: mentorWidth,
      height: mentorHeight,
    }
    if (!mentorLayer.hidden) placeBox(mentorLayer, mentorBox)
    if (!pageBundle.hidden) placeGiftBundle(mentorBox, echoBox)
  }

  // ドラゴンの胸元から取り出したページ束を、ドラゴンの右上に浮かべる。
  // 挟む動きの行き先（エコーの胸元）も、ここで画面上の位置として渡す。
  function placeGiftBundle(mentor, echoBox) {
    const width = mentor.width * BUNDLE_SCALE
    const height = width * BUNDLE_ASPECT
    const centerX = mentor.left + mentor.width * 0.98
    const centerY = mentor.top + mentor.height * 0.18
    Object.assign(pageBundle.style, {
      left: `${centerX - width / 2}px`, top: `${centerY - height / 2}px`,
      width: `${width}px`, height: `${height}px`,
    })
    pageBundle.style.setProperty('--page-gift-from-x', `${mentor.left + mentor.width * 0.5 - centerX}px`)
    pageBundle.style.setProperty('--page-gift-from-y', `${mentor.top + mentor.height * 0.55 - centerY}px`)
    // 綴じる先：本の姿のエコーの中ほど
    const echoCenterX = echoBox.left + echoBox.width * 0.5
    const echoChestY = echoBox.top + echoBox.height * (progress.bookFormSelected ? 0.52 : 0.7)
    pageBundle.style.setProperty('--page-tuck-x', `${echoCenterX - centerX}px`)
    pageBundle.style.setProperty('--page-tuck-y', `${echoChestY - centerY}px`)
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
    // エコーが生まれたら、旅立ちの映像を読み込み始める
    if (current.echo || current.book || current.departure) farewellFilm.warm()
    mentorLayer.hidden = !['s4-meeting', 's4-dragon', 's4-gift', 's4-page', 's5', 's5r', 's6', 's7', 's9', 's10'].includes(current.id)
    echoLayer.classList.toggle('is-welcoming', current.id === 's4-meeting')
    echoLayer.classList.remove('is-receiving-pages')
    scene.dataset.echoForm = echoForm
    scene.dataset.bookForm = showBook ? book.id : ''
    bookTransformLayer.hidden = true
    bookTransformLayer.classList.remove('is-emerging-book')
    echoLayer.classList.remove('is-becoming-book')
    echoBookPlaceholder.src = showBook ? book.src : '../scene2/assets/learning-book-clean.webp'
    echoBookPlaceholder.hidden = !current.book
    // 学びのページは、孵化のあとにドラゴンが取り出し、本の姿のエコーへ綴じるまで手もとに浮かべておく。
    const holdingPages = PAGE_HOLD_STAGES.includes(current.id) && !progress.pagesBound
    pageBundle.hidden = !holdingPages
    pageBundle.classList.remove('is-tucking')
    pageBundle.classList.toggle('is-emerging-from-dragon', Boolean(current.pageGift))
    if (holdingPages) {
      pageBundle.setAttribute('role', 'img')
      pageBundle.setAttribute('aria-label', 'ドラゴンが取り出した学びのページ')
    } else {
      pageBundle.removeAttribute('role')
      pageBundle.removeAttribute('aria-label')
    }
    hatchGlow.hidden = !(current.hatch || current.book)
    scene.inert = false
    if (current.id === 's6' && !progress.bookFormSelected) renderBookFormChoices()
    renderChoices()
    updateControls()
    layoutImageControls()
    if (current.id === 's5' && progress.formSelected && !progress.echoNamed) {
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
    if (transitioning || effectRunning || currentStage().hatch && !progress.hatchViewed) return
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
        startEchoVitalityClock(main, now)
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

  // 孵化の演出（/hatch/ の演出を埋め込む）。卵をかえすボタンは演出の中で押してもらう（iPhone でも音が鳴るように）。
  function revealHatchAnimation() {
    if (!hatchAnimating || progress.hatchViewed) return
    hatchAnimationLoading.classList.add('is-leaving')
    window.setTimeout(() => {
      if (hatchAnimationLoading.classList.contains('is-leaving')) hatchAnimationLoading.hidden = true
    }, 260)
  }

  function scheduleHatchAnimation() {
    if (!hatchAnimating || hatchReady || progress.hatchViewed) return
    hatchReady = true
    // 読み込めたので、読み込みの失敗に備えた待ち時間は解除する
    window.clearTimeout(hatchAnimationTimer)
    hatchAnimationTimer = 0
    const elapsed = performance.now() - hatchLoadingStartedAt
    // ロード画面の視認時間を確保してから、演出を見せる。
    hatchStartTimer = window.setTimeout(revealHatchAnimation, Math.max(0, 700 - elapsed))
  }

  function onHatchStarted() {
    if (!hatchAnimating || progress.hatchViewed) return
    // 演出が止まってしまったときも、物語が先へ進めるようにする（演出と曲は約23秒。終われば「次へ」を待つ）
    window.clearTimeout(hatchAnimationTimer)
    hatchAnimationTimer = window.setTimeout(completeHatchView, 45000)
  }

  // 演出が最後まで終わり、曲も鳴りやんだ。あとは演出の中の「次へ」が押されるのを待つ
  function onHatchFinished() {
    if (!hatchAnimating || progress.hatchViewed) return
    window.clearTimeout(hatchAnimationTimer)
    hatchAnimationTimer = 0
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
    hatchReady = false
    hatchLoadingStartedAt = performance.now()
    hatchAnimationLoading.classList.remove('is-leaving')
    hatchAnimationLoading.hidden = false
    hatchAnimationOverlay.hidden = false
    hatchAnimationOverlay.setAttribute('aria-hidden', 'false')
    const form = currentEchoForm()
    hatchAnimationFrame.src = `${window.__SITE_ROOT__ || '/'}hatch/index.html?embed=1&form=${encodeURIComponent(form)}`
    // 読み込みの失敗だけで物語が止まらないよう、読み込めないときは完了へ進める。
    window.clearTimeout(hatchAnimationTimer)
    hatchAnimationTimer = window.setTimeout(completeHatchView, 20000)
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
      startEchoVitalityClock(main, new Date().toISOString())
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
    // 選んだ本は、これからの学びの書の姿になる（学びのページ、本を開く演出、ページを綴じる演出など）。
    // シーンを選び直してシーン8の進み具合が変わっても残るよう、エコーの記録にも保存する（src/lib/echo-book.ts）。
    if (!PREVIEW_MODE) {
      try {
        const main = mainState()
        main.echoBook = id
        main.echoBookSelectedAt = now
        localStorage.setItem(MAIN_STORAGE_KEY, JSON.stringify(main))
      } catch { /* シーン8の進み具合に残っている選択で代わりに表示する */ }
    }
    actionError.textContent = ''
    // このあとすぐに流す「ページを綴じる映像」を、選んだ本のものに決めて、先に読み込んでおく
    window.MeguruBookClose?.prepareChosen?.(window.MeguruBookClose.bookById(id))
    startBookTransform(book)
  }

  async function finishBookTransform() {
    window.clearTimeout(bookTransformTimer)
    bookTransformTimer = 0
    // 消えていったエコーの絵を、先に本の絵へ差し替えて描ける状態にしてから重ねを外す。
    // （先に外すと、元のエコーが一瞬だけ映ってから本に変わってしまう）
    const book = selectedBook(currentEchoForm())
    if (book) {
      const target = new URL(book.src, document.baseURI).href
      if (echoLayer.src !== target) echoLayer.src = target
      try { if (typeof echoLayer.decode === 'function') await echoLayer.decode() } catch { /* 読み込み済みの絵で続ける */ }
    }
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
      void finishBookTransform()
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
    bookTransformTimer = window.setTimeout(() => { void finishBookTransform() }, 1500)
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

  // 本の姿になったエコーへ、ドラゴンが手もとのページを綴じる。綴じる映像を最後まで流してから先へ進む。
  function bindPagesIntoBook() {
    if (!canAct() || currentStage().id !== 's6' || !progress.bookFormSelected) return
    if (!applyInheritance()) return
    actionError.textContent = ''
    effectRunning = true
    updateControls()
    const reduced = window.MeguruMotion.reduced()
    layoutImageControls()
    pageBundle.classList.remove('is-emerging-from-dragon')
    void pageBundle.offsetWidth
    pageBundle.classList.add('is-tucking')
    window.MeguruStory.playPaper()
    window.setTimeout(() => {
      // ページが届いた瞬間に、本の姿のエコーがやわらかく光る。
      hatchGlow.hidden = false
      echoLayer.classList.add('is-receiving-pages')
      layoutImageControls()
    }, reduced ? 0 : 880)
    window.setTimeout(openBindingVideo, reduced ? 0 : 1500)
  }

  function openBindingVideo() {
    bindingFinished = false
    bindingOverlay.hidden = false
    bindingOverlay.setAttribute('aria-hidden', 'false')
    scene.inert = true
    startBindingVideo()
  }

  function startBindingVideo() {
    if (bindingFinished || bindingOverlay.hidden) return
    bindingError.hidden = true
    bindingVideo.muted = mainState().soundOn === false
    // 選んだ本の姿で、ページを綴じる映像を流す（ドラゴンの本の映像の代わり。../book-close-video.js）
    const bookClose = window.MeguruBookClose
    const chosenBook = bookClose?.bookById?.(progress.bookForm)
    if (chosenBook && bookClose.playChosen) {
      bindingVideo.hidden = true
      bookClose.release?.(bindingVideo)
      bindingEffect = bookClose.playChosen({
        container: bindingOverlay,
        book: chosenBook,
        clean: bookClose.isClean(),
        muted: mainState().soundOn === false,
        onEnd: finishBindingVideo,
      })
      if (bindingEffect) return
      bindingVideo.hidden = false
    }
    // 映像はエコーの生命力で選ぶ（51以上はきれいな本の映像）。真っ黒な画面から始める（../book-close-video.js）
    window.MeguruBookClose?.apply(bindingVideo, { container: bindingOverlay })
    try { bindingVideo.currentTime = 0 } catch { /* 最初から再生する。 */ }
    const fail = () => {
      bindingErrorText.textContent = '自動で再生できませんでした。「動画を再生する」を押すか、このまま進んでください。'
      bindingError.hidden = false
    }
    bindingVideo.play().catch(() => {
      // 音つきで始められない環境では、音を消して映像だけ流す（画面にふれると音が出る）。
      if (bindingVideo.muted) { fail(); return }
      bindingVideo.muted = true
      bindingMutedBySystem = true
      bindingVideo.play().catch(fail)
    })
  }

  function finishBindingVideo() {
    if (bindingFinished) return
    bindingFinished = true
    bindingMutedBySystem = false
    try { bindingVideo.pause() } catch { /* 止まっていれば何もしない */ }
    bindingEffect?.stop()
    bindingEffect = null
    bindingVideo.hidden = false
    writeProgress({ pagesBound: true, pagesBoundAt: new Date().toISOString() })
    bindingOverlay.hidden = true
    bindingOverlay.setAttribute('aria-hidden', 'true')
    scene.inert = false
    effectRunning = false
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

  // すぐに始まるときは「読み込んでいます」を出さない（一瞬だけ見えると、映像の始まりのじゃまになる）
  function showFarewellLoadingLater() {
    window.clearTimeout(farewellNoticeTimer)
    farewellLoading.hidden = true
    farewellNoticeTimer = window.setTimeout(() => { farewellLoading.hidden = false }, 900)
  }
  function hideFarewellLoading() {
    window.clearTimeout(farewellNoticeTimer)
    farewellLoading.hidden = true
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
    if (farewellVideoFinished || !canAct() || !['s9', 's10'].includes(currentStage().id)) return
    farewellVideoRequested = true
    effectRunning = true
    transitioning = true
    farewellError.hidden = true
    actionError.textContent = ''
    showFarewellLoadingLater()
    farewellFilm.fit()
    farewellFilm.warm()
    // いまの場面から、映像の最初のコマへ溶けるように移る
    if (farewellOverlay.hidden) {
      farewellOverlay.classList.add('is-arriving')
      farewellOverlay.hidden = false
      void farewellOverlay.offsetWidth
      farewellOverlay.classList.remove('is-arriving')
    }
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

  // 映像を流せなかったときだけ、場面の中でドラゴンが飛び立つ動きを見せる
  function beginDeparture() {
    if (farewellDeparting) return
    farewellDeparting = true
    effectRunning = true
    mentorLayer.hidden = false
    mentorLayer.classList.add('is-departing')
    window.setTimeout(completeScene8, window.MeguruMotion.reduced() ? 0 : 1500)
  }

  function closeFarewellVideo() {
    farewellOverlay.hidden = true
    farewellOverlay.setAttribute('aria-hidden', 'true')
    farewellOverlay.classList.remove('is-frame-ready')
  }

  // 最後まで見たときは、旅立ちはもう映像の中で終わっている。
  // 余韻を切らないよう、映像の終わり（サイトの深い緑）を画面に残したまま、トップページへ移る。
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
    if (watched) {
      completeScene8(true)
      return
    }
    closeFarewellVideo()
    effectRunning = false
    transitioning = false
    beginDeparture()
  }

  // watched：旅立ちの映像を最後まで見たとき
  function completeScene8(watched = false) {
    if (progress.completed) return
    const now = new Date().toISOString()
    if (!persistProgress({ ...progress, completed: true, completedAt: now, homeReturned: true, homeReturnedAt: now, updatedAt: now })) {
      // 「動画を見る」から、もう一度進めるようにして戻す
      closeFarewellVideo()
      farewellVideoFinished = false
      farewellFramePresented = false
      farewellDeparting = false
      mentorLayer.classList.remove('is-departing')
      try { farewellVideo.currentTime = 0 } catch { /* 次に再生するときは、最初から始まる */ }
      effectRunning = false
      transitioning = false
      updateControls()
      actionError.textContent = '保存できませんでした。もう一度お試しください。'
      return
    }
    // 保存はもうすんでいる。映像の終わりの深い緑を、ひと呼吸だけ残してから、トップページへ移る
    window.setTimeout(() => window.location.assign((window.__SITE_ROOT__||'/')), watched ? FAREWELL_AFTERGLOW : 0)
  }

  function performAction() {
    if (currentStage().id === 's1') {
      if (progress.workCompleted) goToStage(stageIndexById('s3'))
      else openDesireWork()
      return
    }
    if (!canAct()) return
    if (currentStage().id === 's3') startHatch()
    else if (currentStage().id === 's6') bindPagesIntoBook()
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
  bindingPlay.addEventListener('click', startBindingVideo)
  bindingContinue.addEventListener('click', finishBindingVideo)
  bindingVideo.addEventListener('ended', finishBindingVideo)
  bindingVideo.addEventListener('error', () => {
    bindingErrorText.textContent = '映像を読み込めませんでした。「動画を再生する」で再試行するか、このまま進んでください。'
    bindingError.hidden = false
  })
  // 音を消して流し始めたときは、画面にふれたところで音を出す
  bindingOverlay.addEventListener('pointerup', () => {
    if (bindingEffect?.mutedBySystem) { bindingEffect.unmute(); return }
    if (!bindingMutedBySystem || bindingVideo.paused) return
    bindingMutedBySystem = false
    bindingVideo.muted = false
    bindingVideo.play().catch(() => {})
  })
  farewellPlay.addEventListener('click', startFarewellVideo)
  farewellContinue.addEventListener('click', () => finishFarewellVideo(false))
  farewellVideo.addEventListener('canplay', () => {
    if (farewellVideoRequested && !farewellVideoFinished) void playFarewellWhenReady()
  })
  farewellVideo.addEventListener('play', () => { farewellError.hidden = true })
  farewellVideo.addEventListener('ended', () => finishFarewellVideo(true))
  farewellVideo.addEventListener('error', () => {
    // 先に読み込んでいる途中の失敗では、いまの場面を止めない（「動画を見る」を押したときに読み込みなおす）
    if (!farewellVideoRequested) return
    showFarewellError('映像を読み込めませんでした。「動画を再生する」で再試行するか、このまま進んでください。')
  })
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
    else if (type === 'meguru-hatch-started') onHatchStarted()
    else if (type === 'meguru-hatch-finished') onHatchFinished()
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
