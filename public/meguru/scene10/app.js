(() => {
  'use strict'

  const STORAGE_KEY = 'meguru-scene10-progress-v1'
  const MAIN_STORAGE_KEY = 'meguru-echo-prototype-v1'
  const ARCHIVE_STORAGE_KEY = 'meguru-echo-archive-v1'
  const PREVIEW_MODE = new URLSearchParams(window.location.search).get('preview') === '1'
  const RESTART_MODE = new URLSearchParams(window.location.search).get('restart') === '1'

  const GENRES = {
    financial: { label: '金融資産', name: '黄金環のエコー', stage1: ((window.__SITE_ROOT__||'/')+'echo-base.webp'), stage2: ((window.__SITE_ROOT__||'/')+'echo-evolved.webp') },
    human: { label: '人的資産', name: '新芽冠のエコー', stage1: ((window.__SITE_ROOT__||'/')+'echo-animal.webp'), stage2: ((window.__SITE_ROOT__||'/')+'echo-animal.webp') },
    relationship: { label: '関係資産', name: '絆星のエコー', stage1: ((window.__SITE_ROOT__||'/')+'echo-dragon.webp'), stage2: ((window.__SITE_ROOT__||'/')+'echo-dragon.webp') },
    experience: { label: '経験資産', name: '星巡りのエコー', stage1: ((window.__SITE_ROOT__||'/')+'echo-spirit.webp'), stage2: ((window.__SITE_ROOT__||'/')+'echo-spirit.webp') },
  }
  const ECHO = { x: 300, y: 570, width: 600, height: 600 }
  const BOOK = { x: 390, y: 680, width: 420, height: 330 }
  const BUNDLE = { x: 700, y: 820, width: 230, height: 307 }
  const GLOW = { x: 250, y: 480, width: 700, height: 780 }

  const STAGES = Object.freeze([
    { id: 's1', next: 1, choices: true, lines: ['エコーが、次の成長を迎えようとしている。'] },
    { id: 's2', next: 2, lines: ['君から受け取った学び、ここに残っているよ。', '教えてきた学びが、エコーの中に重なっている。'] },
    { id: 's3', next: 3, action: '新しい姿を見る', lines: ['光の中で、姿が変わる。'] },
    { id: 's4', next: 4, action: 'この姿になった理由を見る', lines: ['……姿が、変わったみたい。', '君と重ねた学びが、今の僕の姿になったんだね。'] },
    { id: 's5', record: 'reason', next: 5, lines: ['この学びも、力になっていたんだね。'] },
    { id: 's6', record: 'book', next: 6, lines: ['本の姿にも、変化が表れている。', '姿が変わっても、君の言葉はここにあるよ。'] },
    { id: 's7', final: true, action: '一緒に学びを続ける', lines: ['これから、どんなことを学んでいこうか。', '試してみて気づいたことも、また教えてね。', '次の学びも、あなたの暮らしにつなげていこう。'] },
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
  const evolutionGlow = document.getElementById('evolution-glow')
  const echoLayer = document.getElementById('echo-layer')
  const echoBookPlaceholder = document.getElementById('echo-book-placeholder')
  const pageBundle = document.getElementById('page-bundle')
  const recordEditor = document.getElementById('record-editor')
  const reasonTitle = document.getElementById('reason-title')
  const reasonText = document.getElementById('reason-text')
  const reasonBooks = document.getElementById('reason-books')
  const reasonNext = document.getElementById('reason-next')
  const pageDetails = document.getElementById('page-details')
  const recordTitle = document.getElementById('record-title')
  const recordBody = document.getElementById('record-body')
  const recordNote = document.getElementById('record-note')
  const recordDate = document.getElementById('record-date')
  const recordStory = document.getElementById('record-story')
  const recordReturn = document.getElementById('record-return')

  function readJSON(key) { try { return JSON.parse(localStorage.getItem(key) || '{}') } catch { return {} } }
  function mainState() { return readJSON(MAIN_STORAGE_KEY) }
  let main = mainState()
  let progress = PREVIEW_MODE ? { stage: 's1', lineIndex: 0 } : readJSON(STORAGE_KEY)
  let typing = false
  let typeController = null
  let advancing = false
  let transitioning = false
  let effectRunning = false
  let evolutionTimers = []

  function dominantGenre(stats) {
    const ids = Object.keys(GENRES)
    return ids.reduce((best, id) => (stats?.[id] ?? 0) > (stats?.[best] ?? 0) ? id : best, ids[0])
  }
  function currentForm() { return main.evolutionForm || dominantGenre(main.stats || {}) }
  function writeProgress(patch) {
    progress = { ...progress, ...patch, updatedAt: new Date().toISOString() }
    if (PREVIEW_MODE) return true
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(progress)); return true } catch { return false }
  }
  function persistMain(next) {
    if (PREVIEW_MODE) { main = next; return true }
    try { localStorage.setItem(MAIN_STORAGE_KEY, JSON.stringify(next)); main = next; return true } catch { return false }
  }
  function persistProgress(next) {
    if (PREVIEW_MODE) { progress = next; return true }
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); progress = next; return true } catch { return false }
  }

  if (!PREVIEW_MODE) {
    if (main.evolutionStage !== 1 && !progress.evolutionSaved) {
      window.location.replace((window.__SITE_ROOT__||'/'))
      return
    }
    if (progress.completed) {
      window.location.replace((window.__SITE_ROOT__||'/'))
      return
    }
  }

  let stageIndex = RESTART_MODE ? 0 : Math.max(0, STAGES.findIndex((item) => item.id === progress.stage))
  if (!RESTART_MODE) {
    if (progress.bookViewed) stageIndex = 6
    else if (progress.reasonViewed) stageIndex = 5
    else if (progress.evolutionViewed) stageIndex = 4
    else if (progress.evolutionSaved) stageIndex = 2
  }
  let lineIndex = Math.max(0, Math.min(Number(progress.lineIndex) || 0, STAGES[stageIndex].lines.length - 1))
  if (!progress.form) writeProgress({ form: currentForm(), previousStage: main.evolutionStage })

  function currentStage() { return STAGES[stageIndex] }
  function currentLines() { return currentStage().lines }
  function isEchoDialogue() {
    const id = currentStage().id
    if (id === 's2' || id === 's4' || id === 's5' || id === 's7') return true
    if (id === 's6') return lineIndex === 1
    return false
  }
  function isLastLine() { return lineIndex === currentLines().length - 1 }
  function canAct() {
    if (currentStage().id === 's3') return progress.evolutionSaved && !typing && !effectRunning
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
    if (currentStage().id !== 's1') return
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
    const actionReady = canAct()
    const choicesReady = Boolean(current.choices) && last && !typing && !transitioning
    narration.hidden = Boolean(current.record)
    narration.disabled = typing || transitioning || effectRunning || (current.action && last) || (current.choices && last)
    nextLabel.hidden = typing || transitioning || effectRunning || current.record || (current.action && last) || (current.choices && last)
    nextLabel.textContent = '次へ'
    narration.setAttribute('aria-label', '次のセリフを表示する')
    const echoDialogue = isEchoDialogue()
    speaker.hidden = !echoDialogue
    scene.dataset.echoDialogue = String(echoDialogue)
    actionButton.textContent = current.action || ''
    actionButton.hidden = !current.action || !last || typing || current.record
    actionButton.disabled = !actionReady
    choiceGroup.hidden = !choicesReady
    contextNote.hidden = current.id !== 's1'
    contextNote.textContent = current.id === 's1' ? `成長の条件を満たしました\n現在段階：初期のエコー（stage ${main.evolutionStage}）\n次の段階：stage 2\n次の成長条件：未接続` : ''
    scene.dataset.stage = current.id
    scene.dataset.preview = String(PREVIEW_MODE)
    scene.dataset.line = String(lineIndex + 1)
    scene.dataset.typing = String(typing)
    scene.dataset.transitioning = String(transitioning)
    scene.dataset.effectRunning = String(effectRunning)
    scene.dataset.evolutionSaved = String(progress.evolutionSaved === true)
    scene.dataset.evolutionViewed = String(progress.evolutionViewed === true)
    scene.dataset.reasonViewed = String(progress.reasonViewed === true)
    scene.dataset.bookViewed = String(progress.bookViewed === true)
    scene.dataset.completed = String(progress.completed === true)
    scene.dataset.evolutionStep = String(progress.evolutionStep ?? 0)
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
  function layoutImageControls() {
    const rects = []
    if (!echoBookPlaceholder.hidden) rects.push(BOOK)
    if (!echoLayer.hidden) rects.push(ECHO)
    if (!pageBundle.hidden) rects.push(BUNDLE)
    const transform = sceneTransform(rects)
    placeRect(evolutionGlow, GLOW, transform)
    if (!echoBookPlaceholder.hidden) window.MeguruSceneLayout.placeGroundBook(echoBookPlaceholder, visualStage, document.querySelector('.story-panel'))
    if (!echoLayer.hidden) placeRect(echoLayer, ECHO, transform)
    if (!pageBundle.hidden) placeRect(pageBundle, BUNDLE, transform)
  }

  function currentEchoSource() {
    const form = currentStage().id === 's3' || currentStage().id === 's4' || currentStage().id === 's5' || currentStage().id === 's6' || currentStage().id === 's7' ? GENRES[currentForm()].stage2 : GENRES[currentForm()].stage1
    return form
  }

  function fillTextBlock(element, text) {
    element.replaceChildren()
    for (const value of String(text || '').split(/\n\s*\n/).map((item) => item.trim()).filter(Boolean)) {
      const paragraph = document.createElement('p')
      paragraph.textContent = value
      element.appendChild(paragraph)
    }
  }
  function inheritedPage() {
    try {
      const archive = readJSON(ARCHIVE_STORAGE_KEY)
      const book = (archive.books || []).find((item) => (item.taughtStage ?? (item.sharedAt ? 1 : 0)) > 0)
      const stage = book?.taughtStage ?? 1
      const volume = book?.volumes?.find((item) => item.stage === stage)
      return {
        title: book?.title || '学びの記録',
        body: volume?.body ?? (book?.paragraphs || []).join('\n\n'),
        note: book?.note || '',
        date: book?.sharedAt || book?.discoveredAt,
      }
    } catch { return null }
  }

  function renderReason() {
    const form = currentForm()
    const meta = GENRES[form]
    reasonTitle.textContent = '今回の成長に関わった学び'
    reasonText.textContent = form === 'financial'
      ? '金融資産のページを多く綴ってきたことが、今回の姿につながっています。'
      : `${meta.label}の学びを重ねてきたことが、今回の姿につながっています。`
    reasonBooks.replaceChildren()
    const archive = readJSON(ARCHIVE_STORAGE_KEY)
    const books = (archive.books || []).filter((book) => book.genre === form && (book.taughtStage ?? (book.sharedAt ? 1 : 0)) > 0)
    const sourceBooks = books.length ? books : (main.books || []).filter((book) => book.genre === form)
    for (const book of sourceBooks.slice(0, 2)) {
      const article = document.createElement('article')
      const heading = document.createElement('h3')
      heading.textContent = book.title
      const note = document.createElement('p')
      note.textContent = book.note || '本人の一言は、まだ入力されていません。'
      article.append(heading, note)
      reasonBooks.appendChild(article)
    }
    recordEditor.hidden = false
    scene.inert = true
    startTypewriter(`${reasonText.textContent}\nこの学びも、力になっていたんだね。`, reasonText, () => { reasonNext.disabled = false })
    reasonNext.hidden = false
    reasonNext.disabled = true
    pageDetails.hidden = true
    recordReturn.hidden = true
  }

  function renderBookRecord() {
    const page = inheritedPage()
    recordEditor.hidden = false
    scene.inert = true
    recordTitle.textContent = page?.title || '学びの記録'
    fillTextBlock(recordBody, page?.body || '通常の記録画面から確認できます。')
    recordNote.textContent = page?.note || 'まだ入力されていません。'
    recordDate.textContent = page?.date ? `学びを保存した日：${new Intl.DateTimeFormat('ja-JP', { dateStyle: 'long' }).format(new Date(page.date))}` : ''
    recordStory.textContent = page?.note ? '姿が変わっても、君の言葉はここにあるよ。' : '学びの記録が、そのまま残っている。'
    startTypewriter(recordStory.textContent, recordStory, () => { recordReturn.disabled = false })
    recordReturn.hidden = false
    recordReturn.disabled = true
    reasonNext.hidden = true
    pageDetails.hidden = false
  }

  function renderStage() {
    const current = currentStage()
    sceneImage.src = ((window.__SITE_ROOT__||'/')+'meguru/assets/morning-garden.webp')
    const step = progress.evolutionStep ?? 0
    echoLayer.src = currentEchoSource()
    echoLayer.classList.toggle('is-before', current.id === 's3' && step === 3)
    echoLayer.classList.toggle('is-silhouette', current.id === 's3' && step === 3)
    echoLayer.hidden = current.id === 's6'
    echoBookPlaceholder.hidden = current.id !== 's3' && current.id !== 's6'
    pageBundle.hidden = current.id !== 's6'
    evolutionGlow.hidden = current.id !== 's3' && current.id !== 's6'
    recordEditor.hidden = !current.record
    scene.inert = Boolean(current.record)
    renderChoices()
    updateControls()
    layoutImageControls()
    if (current.record === 'reason') renderReason()
    else if (current.record === 'book') renderBookRecord()
    else if (current.id !== 's3' || step >= 4) startTypewriter(currentLines()[lineIndex])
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
      renderStage()
      window.requestAnimationFrame(() => visualStage.classList.remove('is-changing'))
      window.setTimeout(() => { transitioning = false; updateControls(); layoutImageControls() }, duration)
    }, duration)
  }

  function advanceNarration() {
    if (transitioning || effectRunning || currentStage().record) return
    if (advancing) return
    if (!isLastLine()) {
      advancing = true
      lineIndex += 1
      writeProgress({ stage: currentStage().id, lineIndex })
      startTypewriter(currentLines()[lineIndex])
      window.setTimeout(() => { advancing = false }, 180)
      return
    }
    if (currentStage().id === 's2') { startEvolution(); return }
    if (typeof currentStage().next === 'number') goToStage(currentStage().next)
  }

  function saveEvolutionResult() {
    if (progress.evolutionSaved) return true
    const previousRaw = PREVIEW_MODE ? null : localStorage.getItem(MAIN_STORAGE_KEY)
    if (!persistMain({ ...main, evolved: true, evolutionStage: 2, evolutionForm: currentForm() })) {
      actionError.textContent = '進化結果を保存できませんでした。もう一度お試しください。'
      return false
    }
    if (!persistProgress({ ...progress, evolutionSaved: true, evolutionSavedAt: new Date().toISOString() })) {
      if (!PREVIEW_MODE) {
        if (previousRaw === null) localStorage.removeItem(MAIN_STORAGE_KEY)
        else localStorage.setItem(MAIN_STORAGE_KEY, previousRaw)
        main = mainState()
      }
      actionError.textContent = '進化結果を保存できませんでした。もう一度お試しください。'
      return false
    }
    return true
  }

  function startEvolution() {
    if (effectRunning) return
    stageIndex = 2
    lineIndex = 0
    writeProgress({ stage: 's3', lineIndex: 0, evolutionStep: progress.evolutionStep ?? 0 })
    effectRunning = true
    renderStage()
    const nextStep = Math.min(4, (progress.evolutionStep ?? 0) + 1)
    const run = (step) => {
      if (step === 3 && !saveEvolutionResult()) { effectRunning = false; return }
      writeProgress({ evolutionStep: step })
      if (step === 4) {
        writeProgress({ evolutionViewed: true })
        effectRunning = false
      }
      renderStage()
      if (step < 4) evolutionTimers.push(window.setTimeout(() => run(step + 1), window.MeguruMotion.reduced() ? 0 : 550))
    }
    if (window.MeguruMotion.reduced()) {
      if (!saveEvolutionResult()) { effectRunning = false; return }
      writeProgress({ evolutionStep: 4, evolutionViewed: true })
      effectRunning = false
      renderStage()
    } else {
      evolutionTimers.push(window.setTimeout(() => run(nextStep), 550))
    }
  }

  function completeScene10() {
    if (!canAct() || currentStage().id !== 's7') return
    if (!writeProgress({ completed: true, completedAt: new Date().toISOString(), homeReturned: true })) {
      actionError.textContent = '保存できませんでした。もう一度お試しください。'
      return
    }
    window.location.assign((window.__SITE_ROOT__||'/'))
  }

  function performAction() {
    if (!canAct()) return
    if (currentStage().id === 's3') goToStage(3)
    else if (currentStage().id === 's4') goToStage(4)
    else if (currentStage().id === 's7') completeScene10()
  }

  function chooseInteraction(id) {
    if (transitioning || typing) return
    if (id === 'grow') goToStage(1)
    else if (id === 'later') {
      writeProgress({ deferred: true, stage: 's1', lineIndex: 0 })
      window.location.assign((window.__SITE_ROOT__||'/'))
    }
  }

  narration.addEventListener('click', advanceNarration)
  actionButton.addEventListener('click', performAction)
  reasonNext.addEventListener('click', () => { writeProgress({ reasonViewed: true }); goToStage(5) })
  recordReturn.addEventListener('click', () => { writeProgress({ bookViewed: true }); goToStage(6) })
  sceneImage.addEventListener('load', layoutImageControls)
  window.addEventListener('resize', layoutImageControls, { passive: true })
  window.addEventListener('orientationchange', layoutImageControls, { passive: true })
  if ('ResizeObserver' in window) new ResizeObserver(layoutImageControls).observe(visualStage)

  window.MeguruStory.bindClickSound(document)
  renderStage()
})()
