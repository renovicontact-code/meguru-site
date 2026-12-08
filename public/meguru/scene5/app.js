(() => {
  'use strict'

  const STORAGE_KEY = 'meguru-scene5-progress-v1'
  const SCENE4_STORAGE_KEY = 'meguru-scene4-progress-v1'
  const LOOP_STORAGE_KEY = 'meguru-learning-loop-v1'
  const ARCHIVE_STORAGE_KEY = 'meguru-echo-archive-v1'
  const MAIN_STORAGE_KEY = 'meguru-echo-prototype-v1'
  const BOOK_ID = 'ECHO-V1201818908-01'
  const PREVIEW_MODE = new URLSearchParams(window.location.search).get('preview') === '1'
  const GENRES = { financial: '金融資産', human: '人的資産', relationship: '関係資産', experience: '経験資産' }
  const VOLUMES = { 1: '初級', 2: '中級', 3: '上級' }

  const ASSETS = Object.freeze({
    desk: ((window.__SITE_ROOT__||'/')+'meguru/assets/morning-garden.webp'),
    oldPages: '../scene2/assets/04-open-smudged-pages.webp',
    weakDragon: '../scene3/assets/dragon-weak.webp',
    recoveredDragon: '../scene4/assets/dragon-recovered.webp',
    book: '../scene2/assets/learning-book.png',
  })
  const WEAK_DRAGON = { x: 80, y: 610, width: 1040, height: 731 }
  const RECOVERED_DRAGON = { x: 200, y: 900, width: 620, height: 503 }
  const DRAGON_EMBLEM = { x: 510, y: 1209, width: 90, height: 90 }
  const BOOK = { x: 452, y: 650, width: 295, height: 400 }
  const GLOW = { x: 260, y: 480, width: 680, height: 760 }

  const STAGES = Object.freeze([
    { id: 's1', dragon: true, choices: true, lines: ['君が教えてくれたことは、ここに綴られている。', '君が添えてくれた言葉も、ちゃんと残っているよ。', '一緒に、開いてみよう。'] },
    { id: 's2', book: true, glow: true, choices: true, lines: ['ドラゴンは、あの本の姿になった。', '綴じられたページに、見覚えのある言葉が並んでいる。'] },
    { id: 's3', book: true, record: true, lines: ['この言葉は、君が書いてくれたものだね。', 'また確かめたくなったら、一緒に開こう。'] },
    { id: 's4', book: true, action: '自分のページに戻る', lines: ['こちらにも、何か書いてあるはずなんだけれど……。', 'まだ、うまく読み取れないんだ。'] },
    { id: 's5', dragon: true, choices: true, lines: ['君が綴ってくれた学びを、ときどき一緒に思い出してみよう。', 'ページを開く前に、君の言葉で聞かせてほしい。'] },
    { id: 's6', dragon: true, choices: true, lines: ['まだ、一緒に思い出せるページがありません。', '初めての学習を終えると、ここで問いかけができるようになります。'] },
    { id: 's7', dragon: true, choices: true, action: '問いに答える', lines: [] },
    { id: 's8a', dragon: true, review: 'recall', lines: ['今の答えと、このページの要点を照らし合わせてみよう。'] },
    { id: 's8b', dragon: true, review: 'reflection', lines: ['君が考えたことも、このページに残しておこう。'] },
    { id: 's9', dragon: true, lines: ['君の振り返りも、ここに綴っておいたよ。', 'また、一緒に開こう。'] },
    { id: 's10', dragon: true, final: true, lines: ['新しく学んだことも、また聞かせてね。'] },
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
  const finalActions = document.getElementById('final-actions')
  const contextNote = document.getElementById('context-note')
  const echoGuide = document.getElementById('echo-guide')
  const objectHotspot = document.getElementById('object-hotspot')
  const bindingGlow = document.getElementById('binding-glow')
  const dragonLayer = document.getElementById('dragon-layer')
  const dragonEmblem = document.getElementById('dragon-emblem')
  const bookLayer = document.getElementById('book-layer')
  const recordEditor = document.getElementById('record-editor')
  const recordTitle = document.getElementById('record-title')
  const recordBody = document.getElementById('record-body')
  const recordNote = document.getElementById('record-note')
  const recordDate = document.getElementById('record-date')
  const recordSource = document.getElementById('record-source')
  const recordSourceAction = document.getElementById('record-source-action')
  const recordNarrationText = document.getElementById('record-narration-text')
  const recordNext = document.getElementById('record-next')
  const recordActions = document.getElementById('record-actions')
  const recallEditor = document.getElementById('recall-editor')
  const questionTheme = document.getElementById('question-theme')
  const questionKind = document.getElementById('question-kind')
  const questionPrompt = document.getElementById('question-prompt')
  const answerInput = document.getElementById('answer-input')
  const answerError = document.getElementById('answer-error')
  const reviewEditor = document.getElementById('review-editor')
  const reviewAnswer = document.getElementById('review-answer')
  const reviewKnowledge = document.getElementById('review-knowledge')
  const reviewReflection = document.getElementById('review-reflection')
  const memoEditor = document.getElementById('memo-editor')
  const memoInput = document.getElementById('memo-input')

  let previewArchive = null
  function readArchive() {
    if (PREVIEW_MODE) {
      if (!previewArchive) {
        try { previewArchive = JSON.parse(localStorage.getItem(ARCHIVE_STORAGE_KEY) || 'null') } catch { previewArchive = null }
        if (!previewArchive?.books?.some((book) => book.id === BOOK_ID)) {
          const previewBook = window.MeguruLearningPages.cloneDefaultBook()
          previewArchive = {
            books: [{ ...previewBook, discoveredAt: '', sharedAt: 'preview', note: '', taughtStage: 2, acquiredStage: 2 }],
            catalogBooks: [], answers: [], dailyAssignments: [], reviewSessions: [],
          }
        }
      }
      return previewArchive
    }
    try { return window.MeguruLearningPages.migrateArchive(JSON.parse(localStorage.getItem(ARCHIVE_STORAGE_KEY) || '{}')) } catch { return {} }
  }
  function writeArchive(next) {
    if (PREVIEW_MODE) { previewArchive = next; return true }
    try {
      const raw = JSON.stringify(next)
      localStorage.setItem(ARCHIVE_STORAGE_KEY, raw)
      return localStorage.getItem(ARCHIVE_STORAGE_KEY) === raw
    } catch { return false }
  }

  function readProgress() {
    try { return { ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') } } catch { return {} }
  }
  let progress = PREVIEW_MODE ? { stage: 's1', lineIndex: 0 } : readProgress()
  function writeProgress(patch) {
    progress = { ...progress, ...patch, updatedAt: new Date().toISOString() }
    if (PREVIEW_MODE) return
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(progress)) } catch { /* 現在の画面は継続 */ }
  }

  if (!PREVIEW_MODE) {
    let allowed = false
    let destination = ((window.__SITE_ROOT__||'/')+'meguru/scene4/index.html')
    try {
      const previous = JSON.parse(localStorage.getItem(SCENE4_STORAGE_KEY) || '{}')
      const loop = JSON.parse(localStorage.getItem(LOOP_STORAGE_KEY) || '{}')
      const main = JSON.parse(localStorage.getItem(MAIN_STORAGE_KEY) || '{}')
      const scene4Completed = previous.completed === true && previous.bound === true
      const scene5Completed = readProgress().completed === true
      const resultAfter = Number.isFinite(loop.resultAfter) ? loop.resultAfter : main.dragonVitality
      // ページ獲得だけでは開放せず、エコーへページを与え終えて生命力が51％以上になってから開放する。
      // （映像のあとはすみかへ戻るので、学習ループの記録だけでなく、すみかの生命力も見る。学びの書からの一括付与も含む）
      const giftCompleted = loop.stage === 'result' && typeof loop.confirmedAt === 'string' && Boolean(loop.confirmedAt) && resultAfter >= 51
      const vitalityReady = Number(main.dragonVitality) >= 51
      allowed = scene4Completed && (scene5Completed || giftCompleted || vitalityReady)
      if (scene4Completed) destination = ((window.__SITE_ROOT__||'/')+'learning-loop/index.html')
    } catch { allowed = false }
    if (!allowed) {
      window.location.replace(destination)
      return
    }
  }

  function taughtStage(book) { return book.acquiredStage ?? 0 }
  function questionsThrough(book) {
    const stage = taughtStage(book)
    return (book.questions || []).filter((question) => question.number <= stage + 2).sort((a, b) => a.number - b.number)
  }
  function getPages() {
    const archive = readArchive()
    const pages = (archive.books || []).filter((book) => taughtStage(book) > 0).map((book) => {
      const stage = taughtStage(book)
      const volume = book.volumes?.find((item) => item.stage === stage)
      return {
        id: `${book.id}-stage-${stage}`,
        bookId: book.id,
        title: `${book.title}${VOLUMES[stage] ? ` ${VOLUMES[stage]}` : ''}`,
        summary: volume?.keyPoint ?? book.summary,
        body: volume?.body ?? (book.paragraphs || []).join('\n\n'),
        note: book.note || '',
        date: book.sharedAt || book.discoveredAt,
        videoUrl: book.videoUrl || '',
        preview: book.sharedAt === 'preview',
      }
    }).sort((a, b) => String(b.date).localeCompare(String(a.date)))
    if (pages.length || !PREVIEW_MODE) return pages
    return []
  }

  function selectedTheme() {
    return (readArchive().books || []).some((book) => book.publicationStatus !== 'draft' && taughtStage(book) > 0 && questionsThrough(book).length > 0) ? 'all' : null
  }

  function createAssignment() {
    const result = window.MeguruLearningPages.ensureDailyAssignment(readArchive())
    if (result.changed && !writeArchive(result.state)) return null
    return result.assignment
  }

  function currentQuestion() {
    const archive = readArchive()
    const assignment = (archive.dailyAssignments || []).find((item) => item.id === progress.assignmentId)
    const book = (archive.books || []).find((item) => item.id === assignment?.bookId)
    return book?.questions?.find((item) => item.id === (progress.questionId || assignment?.questionId))
  }
  function activeAnswer() {
    return (readArchive().answers || []).find((answer) => answer.id === progress.activeAnswerId)
  }

  function prepareRecall() {
    if (!selectedTheme()) {
      writeProgress({ recallBranch: 'no-question', assignmentId: undefined, questionId: undefined })
      return
    }
    const assignment = createAssignment()
    if (!assignment) {
      writeProgress({ recallBranch: 'no-question', assignmentId: undefined, questionId: undefined })
      return
    }
    const archive = readArchive()
    const active = (archive.answers || []).find((answer) => answer.id === progress.activeAnswerId)
    const activeInSlot = active?.assignmentId === assignment.id
    const used = (archive.answers || []).some((answer) => answer.assignmentId === assignment.id && answer.id !== active?.id)
      || (activeInSlot && progress.reflectionSaved === true)
    writeProgress({
      recallBranch: used ? 'used' : 'question',
      assignmentId: assignment.id,
      questionId: assignment.questionId,
      activeAnswerId: activeInSlot ? active.id : undefined,
      reflectionSaved: activeInSlot ? progress.reflectionSaved : false,
    })
  }

  function normalizedStageIndex() {
    let index = STAGES.findIndex((item) => item.id === progress.stage)
    if (index < 0) index = 0
    if (progress.activeAnswerId && activeAnswer() && progress.reflectionSaved) index = Math.max(index, 9)
    if (progress.completed) index = 4
    if ((index === 7 || index === 8) && !activeAnswer()) index = 6
    return Math.min(index, STAGES.length - 1)
  }

  let stageIndex = normalizedStageIndex()
  let lineIndex = Math.max(0, Math.min(Number(progress.lineIndex) || 0, STAGES[stageIndex].lines.length - 1))
  if (progress.completed) lineIndex = 1
  let typing = false
  let typeController = null
  let advancing = false
  let transitioning = false
  let leaving = false

  function currentStage() { return STAGES[stageIndex] }
  function currentLines() {
    if (currentStage().id !== 's7') return currentStage().lines
    if (progress.recallBranch === 'used') return ['この時間帯の振り返りは、すでに記録されています。', '綴ったページを、一緒に見返すこともできるよ。']
    if (progress.recallBranch === 'no-question') return ['今は、振り返れる問いがありません。']
    return ['君が獲得したページから、全分類をまたいで一問を選んだよ。', 'この時間枠の問いを、僕から聞かせて。']
  }
  function isEchoDialogue() {
    const id = currentStage().id
    if (id === 's2') return false
    if (id === 's7') {
      if (progress.recallBranch === 'used') return lineIndex === 1
      if (progress.recallBranch === 'no-question') return false
    }
    return true
  }
  function isLastLine() { return lineIndex === currentLines().length - 1 }
  function canAct() { return Boolean(currentStage().action) && isLastLine() && !typing && !transitioning && !(currentStage().id === 's7' && progress.recallBranch !== 'question') }

  function updateRecordControls() {
    const last = isLastLine()
    recordNext.disabled = false
    recordNext.hidden = last
    recordActions.hidden = !last || typing
  }

  function startTypewriter(text, target = narrationText) {
    typeController?.cancel()
    typing = true
    updateControls()
    if (target === recordNarrationText) updateRecordControls()
    typeController = window.MeguruStory.typeText(target, text, {
      onComplete: () => {
        typing = false
        typeController = null
        updateControls()
        if (target === recordNarrationText) updateRecordControls()
      },
    })
  }

  function renderChoiceButtons(items) {
    choiceGroup.replaceChildren()
    for (const item of items) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'action-button'
      button.textContent = item.label
      button.disabled = Boolean(item.disabled)
      if (item.title) button.title = item.title
      button.addEventListener('click', () => chooseInteraction(item.id))
      choiceGroup.appendChild(button)
    }
  }

  function updateControls() {
    const current = currentStage()
    const lastLine = isLastLine()
    const actionReady = canAct()
    const questionBranch = current.id === 's7' && progress.recallBranch === 'question'
    const choicesReady = Boolean(current.choices) && lastLine && !typing && !transitioning && !questionBranch
    const finalReady = Boolean(current.final) && lastLine && !typing && !transitioning
    const blockingOverlay = current.record || current.review || (current.id === 's9' && !progress.reflectionSaved)

    narration.disabled = typing || transitioning || blockingOverlay || (current.action && lastLine) || (current.choices && lastLine) || current.final
    nextLabel.hidden = typing || transitioning || blockingOverlay || (current.action && lastLine) || (current.choices && lastLine) || current.final
    nextLabel.textContent = '次へ'
    narration.setAttribute('aria-label', '次のセリフを表示する')
    const echoDialogue = isEchoDialogue()
    speaker.hidden = !echoDialogue
    scene.dataset.echoDialogue = String(echoDialogue)

    actionButton.textContent = current.action || ''
    actionButton.hidden = !current.action || !lastLine || typing || blockingOverlay
    actionButton.disabled = !actionReady
    const echoTouchReady = current.id === 's1' && choicesReady
    choiceGroup.hidden = !choicesReady || echoTouchReady
    finalActions.hidden = !finalReady

    contextNote.hidden = current.id !== 's6'
    contextNote.textContent = current.id === 's6' ? '初回学習を完了すると、Q1〜Q3が日々の問いかけの候補に加わります。' : ''
    echoGuide.hidden = !echoTouchReady
    objectHotspot.hidden = !echoTouchReady
    objectHotspot.disabled = !echoTouchReady
    objectHotspot.setAttribute('aria-label', 'エコーに触れて、記録を開く')

    scene.dataset.stage = current.id
    scene.dataset.preview = String(PREVIEW_MODE)
    scene.dataset.dragon = String(Boolean(current.dragon))
    scene.dataset.line = String(lineIndex + 1)
    scene.dataset.typing = String(typing)
    scene.dataset.transitioning = String(transitioning)
    scene.dataset.recallBranch = progress.recallBranch || ''
    scene.dataset.answerSaved = String(Boolean(progress.activeAnswerId && activeAnswer()))
    scene.dataset.reflectionSaved = String(progress.reflectionSaved === true)
    scene.dataset.completed = String(progress.completed === true)
  }

  function sceneTransform(rects) {
    const width = visualStage.clientWidth
    const height = visualStage.clientHeight
    return window.MeguruSceneLayout.fit({
      width,
      height,
      imageWidth: sceneImage.naturalWidth || 1200,
      imageHeight: sceneImage.naturalHeight || 1600,
      // ドラゴンが本になる場面でも庭の位置を動かさず、同じ芝生の上で姿だけを変える。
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
    const rects = current.book ? [BOOK] : []
    const transform = sceneTransform(rects)
    placeRect(bindingGlow, GLOW, transform)
    placeRect(dragonEmblem, DRAGON_EMBLEM, transform)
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
      Object.assign(dragonLayer.style, {
        left: `${screenRect.left}px`, top: `${screenRect.top}px`,
        width: `${screenRect.width}px`, height: `${screenRect.height}px`,
      })
      if (current.id === 's1') {
        Object.assign(objectHotspot.style, {
          left: `${screenRect.left}px`, top: `${screenRect.top}px`,
          width: `${screenRect.width}px`, height: `${screenRect.height}px`,
        })
      }
    }
  }

  function selectedPage() {
    return getPages().find((page) => page.id === progress.selectedPageId) || getPages()[0]
  }
  function fillTextBlock(element, text) {
    element.replaceChildren()
    for (const item of String(text || '').split(/\n\s*\n/).map((value) => value.trim()).filter(Boolean)) {
      const paragraph = document.createElement('p')
      paragraph.textContent = item
      element.appendChild(paragraph)
    }
  }

  function renderRecord() {
    const page = selectedPage()
    if (!page) return
    recordTitle.textContent = page.title
    fillTextBlock(recordBody, page.body)
    recordNote.textContent = page.note || 'まだ入力されていません。'
    recordDate.textContent = page.preview || !page.date ? '保存日：個別再生のため未記録' : `学びを保存した日：${new Intl.DateTimeFormat('ja-JP', { dateStyle: 'long' }).format(new Date(page.date))}`
    // 元動画（外部サイト）へのリンクは出さない。ページの移動はすみかの「＋」からに統一する。
    for (const link of [recordSource, recordSourceAction]) link.hidden = true
    recordEditor.hidden = false
    scene.inert = true
    startTypewriter(currentLines()[lineIndex], recordNarrationText)
    updateRecordControls()
  }

  function renderReview() {
    const answer = activeAnswer()
    const question = currentQuestion()
    if (!answer || !question) return
    reviewAnswer.textContent = answer.answer
    reviewEditor.hidden = false
    scene.inert = true
    const knowledge = currentStage().review === 'recall'
    reviewKnowledge.hidden = !knowledge
    reviewReflection.hidden = knowledge
    if (knowledge) {
      document.getElementById('review-answer-example').textContent = question.answerExample || ''
      document.getElementById('review-confirmation').textContent = question.confirmation || ''
      const labels = window.MeguruLearningPages.ratingLabels(question)
      for (const button of document.querySelectorAll('#rating-options button')) button.textContent = labels[button.dataset.rating] || button.textContent
      const page = getPages().find((item) => item.bookId === question.id.split('-Q')[0])
      fillTextBlock(document.getElementById('review-explanation'), page?.body || '')
    } else {
      document.getElementById('review-response').textContent = question.echoResponse || question.confirmation || ''
    }
  }

  function renderStage() {
    const current = currentStage()
    sceneImage.src = ASSETS.desk
    sceneImage.alt = '庭の机の前で、現在の生命力に対応したドラゴンがいる'
    const mainVitality = (() => {
      try { return JSON.parse(localStorage.getItem(MAIN_STORAGE_KEY) || '{}').dragonVitality ?? 20 } catch { return 20 }
    })()
    dragonLayer.src = mainVitality > 20 ? ASSETS.recoveredDragon : ASSETS.recoveredDragon
    dragonLayer.hidden = !current.dragon
    dragonEmblem.hidden = true
    bookLayer.hidden = !current.book
    bindingGlow.hidden = !current.glow
    recordEditor.hidden = !current.record
    recallEditor.hidden = true
    reviewEditor.hidden = true
    memoEditor.hidden = true
    scene.inert = false
    updateControls()

    if (current.record) renderRecord()
    else if (current.review) renderReview()
    else if (current.id === 's9' && !progress.reflectionSaved) {
      memoInput.value = activeAnswer()?.memo || ''
      memoEditor.hidden = false
      scene.inert = true
    } else {
      startTypewriter(currentLines()[lineIndex])
    }
    refreshChoices()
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
      const patch = { stage: currentStage().id, lineIndex: 0 }
      if (currentStage().id === 's5') patch.guideSeen = true
      writeProgress(patch)
      renderStage()
      window.setTimeout(() => {
        transitioning = false
        updateControls()
        layoutImageControls()
      }, duration)
    }, duration)
  }

  function startRecall() {
    writeProgress({ guideSeen: true })
    if (selectedTheme()) prepareRecall()
    goToStage(selectedTheme() ? 6 : 5)
  }



  function chooseInteraction(id) {
    if (transitioning || typing) return
    if (id === 'open') goToStage(1)
    else if (id === 'later' || id === 'home') window.location.assign((window.__SITE_ROOT__||'/'))
    else if (id === 'records') goToStage(1)
    else if (id === 'recall') startRecall()
    else if (id === 'next') window.location.assign(((window.__SITE_ROOT__||'/')+'echo-archive/index.html'))
    else if (id === 'pages') goToStage(1)
    else if (id === 'old') goToStage(3)
    else if (id.startsWith('page:')) {
      writeProgress({ selectedPageId: id.slice(5), recordViewed: true })
      goToStage(2)
    }
  }

  function refreshChoices() {
    const id = currentStage().id
    if (id === 's1') return renderChoiceButtons([{ id: 'open', label: '記録を開く' }, { id: 'later', label: 'あとで見る' }])
    if (id === 's2') {
      const pages = getPages().map((page) => ({ id: `page:${page.id}`, label: page.title }))
      return renderChoiceButtons([...pages, { id: 'old', label: '古いページ' }])
    }
    if (id === 's5') {
      return renderChoiceButtons(progress.completed
        ? [{ id: 'records', label: '記録を開く' }, { id: 'recall', label: '一緒に思い出す' }, { id: 'home', label: 'ホームに戻る' }]
        : [{ id: 'recall', label: '一緒に思い出してみる' }, { id: 'later', label: 'あとで' }])
    }
    if (id === 's6') {
      return renderChoiceButtons([{ id: 'next', label: '初めての学びへ' }, { id: 'home', label: 'ホームに戻る' }])
    }
    if (id === 's7' && progress.recallBranch === 'used') return renderChoiceButtons([{ id: 'records', label: '記録を開く' }, { id: 'next', label: '次の学びへ' }, { id: 'home', label: 'ホームに戻る' }])
    if (id === 's7') return renderChoiceButtons([{ id: 'pages', label: '学びのページを確認する' }, { id: 'next', label: '次の学びへ' }, { id: 'home', label: 'ホームに戻る' }])
  }

  function advanceNarration() {
    if (transitioning || currentStage().record || currentStage().review || (currentStage().id === 's9' && !progress.reflectionSaved)) return
    if (advancing) return
    if (!isLastLine()) {
      advancing = true
      lineIndex += 1
      writeProgress({ stage: currentStage().id, lineIndex })
      startTypewriter(currentLines()[lineIndex])
      window.setTimeout(() => { advancing = false }, 180)
      return
    }
    if (currentStage().id === 's9') goToStage(10)
  }

  function advanceRecord() {
    if (!isLastLine()) {
      lineIndex += 1
      writeProgress({ stage: 's3', lineIndex })
      startTypewriter(currentLines()[lineIndex], recordNarrationText)
    }
  }

  function performAction() {
    if (!canAct()) return
    if (currentStage().id === 's4') goToStage(2)
    else if (currentStage().id === 's7') {
      const question = currentQuestion()
      if (!question) return
      questionTheme.textContent = '全分類から一問・この時間枠の問い'
      questionKind.textContent = question.kindLabel || (question.evaluationKind === 'recall' ? '知識の想起' : '実践・振り返り')
      questionPrompt.textContent = question.prompt
      answerInput.value = progress.draftAnswer || ''
      answerError.textContent = ''
      recallEditor.hidden = false
      scene.inert = true
    }
  }

  function submitAnswer() {
    if (transitioning || currentStage().id !== 's7' || !currentQuestion()) return
    const answerText = answerInput.value.trim()
    if (!answerText) {
      answerError.textContent = '思い出せる範囲で、自分の言葉を入力してください。'
      answerInput.focus()
      return
    }
    const archive = readArchive()
    let answer = activeAnswer()
    if (!answer) {
      const question = currentQuestion()
      const assignment = (archive.dailyAssignments || []).find((item) => item.id === progress.assignmentId)
      const result = window.MeguruLearningPages.submitAnswer(archive, {
        bookId: assignment?.bookId ?? BOOK_ID,
        questionId: question.id,
        purpose: 'daily',
        assignmentId: progress.assignmentId,
        answer: answerText,
      })
      if (!result.record || (result.changed && !writeArchive(result.state))) {
        answerError.textContent = '回答を保存できませんでした。入力内容を保持しています。もう一度お試しください。'
        return
      }
      answer = result.record
      writeProgress({ activeAnswerId: answer.id, draftAnswer: answerText })
    }
    recallEditor.hidden = true
    scene.inert = false
    goToStage(7)
  }

  function rateAnswer(button) {
    const answer = activeAnswer()
    if (!answer || currentStage().id !== 's8a') return
    const archive = readArchive()
    const ratingCode = button.dataset.rating
    const saved = writeArchive({
      ...archive,
      answers: (archive.answers || []).map((item) => item.id === answer.id ? { ...item, ratingCode, ratingSchema: '4-point', updatedAt: new Date().toISOString() } : item),
    })
    if (!saved) return
    writeProgress({ reviewConfirmed: true, reflectionSaved: false })
    goToStage(9)
  }

  function saveMemo() {
    const answer = activeAnswer()
    if (!answer || transitioning) return
    const archive = readArchive()
    writeArchive({
      ...archive,
      answers: (archive.answers || []).map((item) => item.id === answer.id ? { ...item, memo: memoInput.value, updatedAt: new Date().toISOString() } : item),
    })
    writeProgress({ reflectionSaved: true })
    memoEditor.hidden = true
    scene.inert = false
    goToStage(9)
  }

  function completeScene5() {
    if (progress.completed) return
    writeProgress({ completed: true, completedAt: new Date().toISOString() })
    if (!PREVIEW_MODE) window.dispatchEvent(new CustomEvent('meguru:scene5-complete', { detail: { completedScene: 5 } }))
  }

  narration.addEventListener('click', advanceNarration)
  actionButton.addEventListener('click', performAction)
  objectHotspot.addEventListener('click', () => {
    if (currentStage().id === 's1' && !objectHotspot.disabled) goToStage(1)
  })
  recordNext.addEventListener('click', advanceRecord)
  document.getElementById('record-another').addEventListener('click', () => { recordEditor.hidden = true; scene.inert = false; goToStage(1) })
  document.getElementById('record-close').addEventListener('click', () => { recordEditor.hidden = true; scene.inert = false; goToStage(4) })
  document.getElementById('answer-submit').addEventListener('click', submitAnswer)
  answerInput.addEventListener('input', () => writeProgress({ draftAnswer: answerInput.value }))
  document.getElementById('review-continue').addEventListener('click', () => { writeProgress({ reviewConfirmed: true, reflectionSaved: false }); goToStage(9) })
  for (const button of document.querySelectorAll('#rating-options button')) button.addEventListener('click', () => rateAnswer(button))
  document.getElementById('memo-save').addEventListener('click', saveMemo)
  document.getElementById('next-learning').addEventListener('click', () => { if (leaving) return; leaving = true; completeScene5(); window.location.assign(((window.__SITE_ROOT__||'/')+'learning-loop/index.html')) })
  document.getElementById('home-return').addEventListener('click', () => { if (leaving) return; leaving = true; completeScene5(); window.location.assign((window.__SITE_ROOT__||'/')) })
  window.addEventListener('resize', layoutImageControls, { passive: true })
  window.addEventListener('orientationchange', layoutImageControls, { passive: true })
  if ('ResizeObserver' in window) new ResizeObserver(layoutImageControls).observe(visualStage)

  window.MeguruStory.bindClickSound(document)
  // 選択肢の中身は場面ごとに用意し、セリフの表示完了後に有効にする。
  renderStage()
})()
