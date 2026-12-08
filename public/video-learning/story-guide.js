// シーン2のあと、動画学習のサイトを開いたときに、どの動画を再生すればよいかを
// シーン2と同じAIアシスタントのテロップと、光る印（シグニファイア）で、再生まで順に案内する。
//   資産を選ぶ（学びの庭） → 一覧で届いた動画を選ぶ → 「再生する」を押す
// 最初の動画を学習するまで（シーン3より前）だけ出し、動画の再生が始まったら閉じる。
// 一度読んだ段階は、次からは操作の案内（最後の1行）だけを出す。
(() => {
  'use strict'

  const ui = window.MeguruVideoSiteUI
  const home = document.getElementById('garden-home')
  const stage = document.getElementById('asset-stage')
  const openButton = document.getElementById('asset-open')
  const menuSection = document.getElementById('asset-menu')
  const menuRoot = document.getElementById('vs-menu')
  const taskSection = document.getElementById('task-detail')
  const lesson = document.getElementById('lesson')
  const playToggle = document.getElementById('play-toggle')
  const playbackControls = document.getElementById('playback-controls')
  const ceremony = document.getElementById('chest-ceremony')
  const header = document.querySelector('.video-site-header')
  if (typeof ui?.storyGuide !== 'function' || !home || !stage || !openButton || !menuSection || !menuRoot || !lesson || !playToggle) return

  const SEEN_KEY = 'meguru-video-story-guide-seen-v1'
  const reduced = () => Boolean(window.MeguruMotion?.reduced?.())

  // ─── テロップと印 ───
  const telop = document.createElement('button')
  telop.type = 'button'
  telop.className = 'meguru-guide'
  telop.hidden = true
  telop.innerHTML = '<span class="meguru-guide-speaker">AIアシスタント</span><span class="meguru-guide-text" aria-live="polite" aria-atomic="true"></span><span class="meguru-guide-next" aria-hidden="true">次へ</span>'
  const textElement = telop.querySelector('.meguru-guide-text')
  const nextLabel = telop.querySelector('.meguru-guide-next')
  const focusFrame = document.createElement('div')
  focusFrame.className = 'meguru-guide-focus'
  focusFrame.setAttribute('aria-hidden', 'true')
  const cue = document.createElement('div')
  cue.className = 'meguru-guide-cue'
  cue.setAttribute('aria-hidden', 'true')
  document.body.append(focusFrame, cue, telop)
  const ownElements = [telop, focusFrame, cue]

  let started = false
  let finished = false
  let step = null
  let info = null
  let leaving = null
  let lines = []
  let lineIndex = 0
  let decoder = null
  let lineReady = false
  let scrolledTo = null
  let frame = 0
  let syncQueued = false

  function readSeen() {
    try { return JSON.parse(window.localStorage.getItem(SEEN_KEY) || '{}') || {} } catch { return {} }
  }
  function markSeen(id) {
    const seen = readSeen()
    if (seen[id]) return
    seen[id] = true
    try { window.localStorage.setItem(SEEN_KEY, JSON.stringify(seen)) } catch { /* 次回も最初から案内するだけ */ }
  }

  function playerName() {
    try {
      const profile = JSON.parse(window.localStorage.getItem('meguru-salon-profile-v1') || '{}')
      return typeof profile.displayName === 'string' && profile.displayName.trim() ? profile.displayName.trim() : 'あなた'
    } catch {
      return 'あなた'
    }
  }

  // ─── いまの画面と、案内する相手 ───
  const visible = (element) => Boolean(element && !element.hidden && element.getClientRects().length)
  const storyRow = () => menuRoot.querySelector('.vs-task-row[data-story-open]')
  const frontIsTarget = (info) => stage.dataset.activeGenre === info.asset
  const homeBusy = () => home.classList.contains('is-intro-pending') || home.classList.contains('is-intro-playing') || home.classList.contains('is-asset-activating')

  function currentStep(info) {
    if (ceremony && !ceremony.hidden) return null
    if (document.body.classList.contains('is-video-player-open')) return lesson.hidden ? null : 'lesson'
    if (!menuSection.hidden) {
      if (menuSection.dataset.asset !== info.asset) return 'other-asset'
      return storyRow() ? 'menu' : 'filtered'
    }
    if (taskSection && !taskSection.hidden) return null
    if (document.body.classList.contains('is-video-site-open')) return null
    return 'home'
  }

  // 一覧で、届いた動画が閉じた見出しの中にあるときは、その見出しを開くよう案内する
  function collapsedHeadFor(row) {
    let panel = row.parentElement?.closest('[hidden]')
    let head = null
    while (panel && menuRoot.contains(panel)) {
      if (panel.id) head = menuRoot.querySelector(`[aria-controls="${CSS.escape(panel.id)}"]`) || head
      panel = panel.parentElement?.closest('[hidden]')
    }
    return head
  }

  function playReady() {
    return !(playbackControls?.hidden) && !playToggle.disabled
  }

  function script(id, info) {
    const name = playerName()
    const asset = info.assetLabel
    if (id === 'home') {
      return {
        intro: [`ようこそ、${name}様。届いた動画を再生するまで、ご案内します。`, `届いた動画は「${asset}」の中にあります。`],
        final: frontIsTarget(info) ? `「${asset}の動画へ進む」を押してください。` : `光っている「${asset}」を押して、手前に回してください。`,
      }
    }
    if (id === 'other-asset') {
      return { intro: [], final: `ここに、届いた動画はありません。「資産を選びなおす」を押して、「${asset}」を選んでください。` }
    }
    if (id === 'filtered') {
      return { intro: [], final: '検索の条件で、届いた動画が隠れています。「条件をクリア」を押してください。' }
    }
    if (id === 'menu') {
      const row = storyRow()
      return {
        intro: [`ここが「${asset}」の動画一覧です。`, info.title ? `いま再生できるのは「${info.title}」の1本だけです。` : 'いま再生できるのは、この中の1本だけです。'],
        final: row && collapsedHeadFor(row) ? '光っている見出しを押して、一覧を開いてください。' : '光っている動画を押してください。',
      }
    }
    return {
      intro: [`これが、${name}様に届いた動画です。`],
      final: playReady() ? `「${playToggle.textContent.trim() || '再生する'}」を押して、動画を再生してください。` : '動画を準備しています。少しお待ちください。',
    }
  }

  // 印を付ける場所。element は光る枠、cue は丸い印を重ねる場所。
  // end: 横に長いボタンでは、文字を隠さないよう、ボタンの右端の空いたところに印を置く（短いボタンは輪だけを重ねる）
  function targetFor(id, info) {
    if (id === 'home') {
      if (homeBusy()) return null
      if (frontIsTarget(info)) return { element: openButton, cue: openButton, end: true }
      const card = stage.querySelector(`.asset-orb-card[data-asset-genre="${CSS.escape(info.asset)}"] .asset-card-visual`)
      return card ? { element: card, cue: card, round: true } : null
    }
    if (id === 'other-asset') {
      const back = menuRoot.querySelector('.vs-back')
      return back ? { element: back, cue: back.querySelector('.ic') || back } : null
    }
    if (id === 'filtered') {
      const reset = menuRoot.querySelector('.vs-search-reset')
      return visible(reset) ? { element: reset, cue: reset, ringOnly: true } : null
    }
    if (id === 'menu') {
      const row = storyRow()
      if (!row) return null
      const head = collapsedHeadFor(row)
      if (head) return { element: head, cue: head.querySelector('.ic') || head }
      return { element: row, cue: row.querySelector('.vs-task-status') || row }
    }
    if (id === 'lesson') return playReady() ? { element: playToggle, cue: playToggle, end: true } : null
    return null
  }

  // ─── テロップの文字送り ───
  function cancelDecode() {
    decoder?.cancel?.()
    decoder = null
    textElement.classList.remove('is-decoding')
  }

  function lineShown() {
    lineReady = true
    decoder = null
    delete telop.dataset.typing
    const last = lineIndex === lines.length - 1
    nextLabel.hidden = last
    telop.classList.toggle('is-final', last)
    scheduleSync()
  }

  function showLine() {
    cancelDecode()
    const text = lines[lineIndex]
    const last = lineIndex === lines.length - 1
    if (last) markSeen(step)
    lineReady = false
    scrolledTo = null
    telop.dataset.typing = 'true'
    telop.classList.toggle('is-final', last)
    nextLabel.hidden = true
    telop.setAttribute('aria-label', last ? `AIアシスタント。${text}` : `AIアシスタント。${text} 次へ`)
    hideMarks()
    const decode = window.MeguruStory?.decodeText
    if (typeof decode !== 'function') {
      textElement.textContent = text
      lineShown()
      return
    }
    const controller = decode(textElement, text, { onComplete: lineShown })
    if (!lineReady) decoder = controller
  }

  function finishLine() {
    cancelDecode()
    textElement.textContent = lines[lineIndex]
    lineShown()
  }

  telop.addEventListener('click', () => {
    if (!step) return
    if (!lineReady) {
      finishLine()
      return
    }
    if (lineIndex < lines.length - 1) {
      lineIndex += 1
      showLine()
      return
    }
    // 最後の行を押したときは、印をもう一度目立たせる
    scrolledTo = null
    cue.classList.remove('is-nudged')
    void cue.offsetWidth
    cue.classList.add('is-nudged')
    scheduleSync()
  })

  // ─── 表示と位置 ───
  function setSpace() {
    if (telop.hidden) {
      document.body.classList.remove('has-meguru-guide')
      document.body.style.removeProperty('--meguru-guide-space')
      return
    }
    const rect = telop.getBoundingClientRect()
    const space = Math.ceil(window.innerHeight - rect.top + 18)
    document.body.style.setProperty('--meguru-guide-space', `${Math.max(120, space)}px`)
    document.body.classList.add('has-meguru-guide')
  }

  function showTelop() {
    loop()
    if (leaving) {
      leaving.cancel()
      leaving = null
      return
    }
    if (!telop.hidden) return
    telop.hidden = false
    if (!reduced()) {
      telop.animate([
        { opacity: 0, transform: 'translate(-50%, 14px)' },
        { opacity: 1, transform: 'translate(-50%, 0)' },
      ], { duration: 420, easing: 'cubic-bezier(.22, 1, .36, 1)' })
    }
  }

  function hideTelop() {
    cancelDecode()
    hideMarks()
    window.cancelAnimationFrame(frame)
    frame = 0
    if (telop.hidden) return
    if (reduced()) {
      telop.hidden = true
      setSpace()
      return
    }
    if (leaving) return
    const animation = telop.animate([
      { opacity: 1, transform: 'translate(-50%, 0)' },
      { opacity: 0, transform: 'translate(-50%, 12px)' },
    ], { duration: 260, easing: 'ease-in', fill: 'forwards' })
    leaving = animation
    animation.finished.then(() => {
      if (leaving !== animation) return
      leaving = null
      animation.cancel()
      telop.hidden = true
      setSpace()
    }).catch(() => {})
  }

  function hideMarks() {
    cue.classList.remove('is-visible')
    focusFrame.classList.remove('is-visible')
  }

  function visibleTop() {
    if (!header) return 0
    const position = window.getComputedStyle(header).position
    return position === 'sticky' || position === 'fixed' ? Math.max(0, header.getBoundingClientRect().bottom) : 0
  }
  function visibleBottom() {
    return telop.hidden ? window.innerHeight : telop.getBoundingClientRect().top
  }

  // 印を付けた場所が、ヘッダーやテロップに隠れないところまでスクロールする（一度だけ）
  function bringIntoView(element, rect) {
    if (scrolledTo === element) return
    scrolledTo = element
    const top = visibleTop() + 12
    const bottom = visibleBottom() - 12
    if (rect.top >= top && rect.bottom <= bottom) return
    const delta = rect.top + rect.height / 2 - (top + bottom) / 2
    window.scrollBy({ top: delta, behavior: reduced() ? 'instant' : 'smooth' })
  }

  function place() {
    const target = info && step && lineReady && lineIndex === lines.length - 1 ? targetFor(step, info) : null
    const rect = target?.element.getBoundingClientRect()
    if (!target || !rect || !rect.width || !rect.height) {
      hideMarks()
      return
    }
    bringIntoView(target.element, rect)
    const top = visibleTop()
    const bottom = visibleBottom()
    // ヘッダーやテロップの裏に回った印は出さない
    const shown = rect.bottom > top + 8 && rect.top < bottom - 8
    const pad = target.round ? 8 : 6
    focusFrame.style.width = `${(rect.width + pad * 2).toFixed(1)}px`
    focusFrame.style.height = `${(rect.height + pad * 2).toFixed(1)}px`
    focusFrame.style.transform = `translate3d(${(rect.left - pad).toFixed(1)}px, ${(rect.top - pad).toFixed(1)}px, 0)`
    focusFrame.classList.toggle('is-round', Boolean(target.round))
    if (!target.round) {
      const radius = parseFloat(window.getComputedStyle(target.element).borderTopLeftRadius) || 0
      focusFrame.style.borderRadius = `${Math.min(rect.height / 2 + pad, radius + pad)}px`
    } else {
      focusFrame.style.borderRadius = ''
    }
    const cueRect = target.cue.getBoundingClientRect()
    const atEnd = Boolean(target.end) && rect.width >= 240
    const ringOnly = Boolean(target.ringOnly) || (Boolean(target.end) && !atEnd)
    const size = target.round
      ? Math.max(64, Math.min(110, rect.width * .5))
      : atEnd
        ? Math.max(54, Math.min(70, rect.height + 8))
        : Math.max(58, Math.min(84, (ringOnly ? rect.height : cueRect.height) + 34))
    const centerX = atEnd ? rect.right - Math.max(30, size / 2 + 4) : cueRect.left + cueRect.width / 2
    const centerY = cueRect.top + cueRect.height / 2
    cue.style.width = `${size.toFixed(1)}px`
    cue.style.height = `${size.toFixed(1)}px`
    cue.style.transform = `translate3d(${(centerX - size / 2).toFixed(1)}px, ${(centerY - size / 2).toFixed(1)}px, 0)`
    cue.classList.toggle('is-ring-only', ringOnly)
    focusFrame.classList.toggle('is-visible', shown)
    cue.classList.toggle('is-visible', shown)
  }

  // 回る資産やスクロールに印を合わせる
  function loop() {
    window.cancelAnimationFrame(frame)
    const tick = () => {
      if (!step || telop.hidden) {
        frame = 0
        return
      }
      place()
      frame = window.requestAnimationFrame(tick)
    }
    frame = window.requestAnimationFrame(tick)
  }

  // ─── 段階の切り替え ───
  function enterStep(id) {
    step = id
    cancelDecode()
    scrolledTo = null
    if (!id) {
      hideTelop()
      return
    }
    const { intro, final } = script(id, info)
    lines = [...intro, final]
    lineIndex = readSeen()[id] ? lines.length - 1 : 0
    showTelop()
    showLine()
    setSpace()
  }

  // 同じ段階の中で、案内の内容が変わったとき（資産を回した、再生の準備ができた など）
  function refreshFinal() {
    if (step === 'home' && home.classList.contains('is-asset-activating')) return
    const { final } = script(step, info)
    const last = lines.length - 1
    if (lines[last] === final) return
    lines[last] = final
    if (lineIndex === last) showLine()
  }

  function sync() {
    syncQueued = false
    if (!started) return
    info = finished ? null : ui.storyGuide()
    const id = info ? currentStep(info) : null
    if (id !== step) enterStep(id)
    else if (id) refreshFinal()
    setSpace()
  }

  function scheduleSync() {
    if (syncQueued) return
    syncQueued = true
    window.requestAnimationFrame(sync)
  }

  function finish() {
    if (finished) return
    finished = true
    info = null
    enterStep(null)
  }

  // 「再生する」を押した時点で閉じる（動画の中の再生ボタンで再生したときは、再生の通知で閉じる）
  playToggle.addEventListener('click', () => {
    if (step === 'lesson' && playReady()) finish()
  }, true)
  window.addEventListener('meguru:lesson-video-play', finish)
  window.addEventListener('hashchange', scheduleSync)
  window.addEventListener('popstate', scheduleSync)
  window.addEventListener('meguru:video-catalog-updated', scheduleSync)
  window.addEventListener('resize', () => {
    scrolledTo = null
    setSpace()
    scheduleSync()
  }, { passive: true })

  if (typeof MutationObserver === 'function') {
    new MutationObserver((records) => {
      if (records.every((record) => ownElements.some((element) => element.contains(record.target)))) return
      scheduleSync()
    }).observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['class', 'hidden', 'disabled', 'data-active-genre', 'data-asset', 'aria-expanded'],
    })
  }

  // 読み込み画面が消えてから話し始める（学びの庭では、四つの資産が広がる演出を少し見せてから）
  function start() {
    if (started) return
    started = true
    window.setTimeout(sync, reduced() ? 0 : 700)
  }
  const root = document.documentElement
  if (!root.classList.contains('meguru-site-loading') && !root.classList.contains('meguru-content-waiting')) start()
  else {
    window.addEventListener('meguru:site-loader-hidden', start, { once: true })
    window.setTimeout(start, 6000)
  }
})()
