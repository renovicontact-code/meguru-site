// シーン2のあと、動画学習のサイトを開いたときに、どの動画を再生すればよいかを
// シーン2と同じAIアシスタントのテロップと、光る印（シグニファイア）で、再生まで順に案内する。
//   資産を選ぶ（学びの庭） → 一覧で届いた動画を選ぶ → 「再生する」を押す
// 最初の動画を学習するまで（シーン3より前）だけ出し、動画の再生が始まったら閉じる。
// 一度読んだ段階は、次からは操作の案内（最後の1行）だけを出す。
//
// 中級・上級が解放されたあと（物語のシーン5で学びのページの一覧の案内を終えたあと）は、同じテロップで
// 中級・上級の獲得のしかたを案内する（tier）。初級（または中級）まで獲得した動画を開いてもらい、
// 学びのページの獲得条件と「中級（上級）のクイズに答える」を順に示す。最後まで読むと、次からは出さない。
// 中級・上級の案内のあいだは、案内に関係のないボタン（ヘッダー・ほかの資産や動画など）を押せないようにして、
// 途中で切れないようにする（2026-12-31 の依頼）。押せるのは、テロップと、光っている「押してほしい場所」だけ。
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
  // 中級・上級の案内のあいだ、画面をおおう透明の幕。押してほしい場所にだけ穴をあける（スクロールはできる）
  const shield = document.createElement('div')
  shield.className = 'meguru-guide-shield'
  shield.dataset.sfx = 'none'
  shield.hidden = true
  shield.setAttribute('aria-hidden', 'true')
  document.body.append(shield, focusFrame, cue, telop)
  const ownElements = [telop, focusFrame, cue, shield]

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
  let introTargets = []
  // 中級・上級の案内：読み終えた記録（ページを開いたときの値。読み終えたページ表示のあいだは案内を続ける）
  let tierDone = Boolean(readSeen()['tier-done'])
  let tierExplained = false
  // AIアシスタントの声（../meguru/ai-voice/ai-voice.js）。オープニングと同じく、声が終わるまで「次へ」を出さない
  // （最後の行（押す場所を示す行）は「次へ」がないので、声を待たずに印を出す）
  let voice = null
  let voiceDone = true
  let voiceToken = 0
  // 最後の行が「動画を準備しています」のような、待ってもらうための行か（hold）。
  // この行は、準備ができても途中で切らず、声（音を消しているときは文字）が最後まで流れてから次の行へ替える
  let finalHold = false
  let lineVoiced = false
  let lineShownAt = 0
  let holdTimer = 0
  const SILENT_HOLD_MS = 1500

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
  const isTier = (info) => info?.kind === 'tier'
  const storyRow = () => menuRoot.querySelector('.vs-task-row[data-story-open]')
  const tierRow = (info) => menuRoot.querySelector(`.vs-task-row[data-task-id="${CSS.escape(info.taskId)}"]`)
  const guideRow = (info) => isTier(info) ? tierRow(info) : storyRow()
  const taskOpen = () => Boolean(taskSection && !taskSection.hidden)
  // 中級・上級の案内で押してもらうボタン（動画の画面の「学びのページ」の欄の、案内している級のクイズに答えるボタン）。
  // 初級のボタンが並んでいても、案内している級（獲得済みの段階 + 1）のボタンを指す
  const tierButton = (root, info) => root?.querySelector(`.vs-quiz-button[data-quiz-stage="${Math.min(3, (Number(info?.stage) || 1) + 1)}"]`) || null
  const pageLink = (current = info) => tierButton(taskSection?.querySelector('#vs-task-dynamic .vs-page-actions'), current)
  const frontIsTarget = (info) => stage.dataset.activeGenre === info.asset
  const homeBusy = () => home.classList.contains('is-intro-pending') || home.classList.contains('is-intro-playing') || home.classList.contains('is-asset-activating')

  function currentStep(info) {
    if (ceremony && !ceremony.hidden) return null
    // 完了の演出や、実践プランニングのフォームを開いているあいだは、案内を出さない
    // （完了の演出は、はじめて完了したときに作られるので、毎回さがす）
    if (visible(document.getElementById('vs-celebrate')) || visible(document.getElementById('vs-quiz')) || document.body.classList.contains('is-embed-open')) return null
    if (document.body.classList.contains('is-video-player-open')) return lesson.hidden || isTier(info) ? null : 'lesson'
    if (!menuSection.hidden) {
      if (menuSection.dataset.asset !== info.asset) return 'other-asset'
      return guideRow(info) ? 'menu' : 'filtered'
    }
    if (taskOpen()) {
      if (!isTier(info)) return null
      // 中級・上級の案内は、案内する動画の画面でだけ出す（ほかの動画を学んでいるときは、じゃまをしない）
      return taskSection.dataset.taskId === info.taskId && pageLink(info) ? 'task' : null
    }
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

  // 中級・上級の獲得のしかたの案内。intro の各行には、説明する場所（枠だけを光らせる）を添える
  function tierScript(id, info) {
    const name = playerName()
    const asset = info.assetLabel
    const owned = info.stage >= 2 ? '中級' : '初級'
    if (id === 'home') {
      return {
        intro: [`${name}様、学びのページの中級・上級が解放されました。`, '中級・上級の学びのページは、クイズに答えて獲得します。', `${owned}まで獲得した動画が「${asset}」の中にあります。`],
        final: frontIsTarget(info) ? `「${asset}の動画へ進む」を押してください。` : `光っている「${asset}」を押して、手前に回してください。`,
      }
    }
    if (id === 'other-asset') {
      return { intro: [], final: `ここには、ご案内する動画がありません。「資産を選びなおす」を押して、「${asset}」を選んでください。` }
    }
    if (id === 'filtered') {
      return { intro: [], final: '検索の条件で、ご案内する動画が隠れています。「条件をクリア」を押してください。' }
    }
    if (id === 'menu') {
      const row = tierRow(info)
      return {
        intro: ['動画ごとの「ページ」の印は、学びのページの段階です。', '左から初級・中級・上級。獲得した段階に色がつきます。', `動画の下の「${info.stage >= 2 ? '上級' : '中級'}のクイズに答える」からも、クイズを始められます。`],
        targets: [null, () => tierRow(info)?.querySelector('.vs-page-level'), () => tierButton(tierRow(info)?.closest('.vs-task-item'), info)],
        final: row && collapsedHeadFor(row) ? '光っている見出しを押して、一覧を開いてください。' : `${owned}まで獲得した、光っている動画を押してください。`,
      }
    }
    // task：開いた動画の「学びのページ」の欄で、獲得条件を順に示す
    const steps = () => taskSection.querySelector('#vs-task-dynamic .vs-page-steps')
    const tier = (number) => () => taskSection.querySelector(`#vs-task-dynamic .vs-page-steps li.tier-${number}`)
    const intro = ['「学びのページ」の欄で、この動画の学びのページの獲得条件を確かめられます。']
    const targets = [steps]
    if (info.stage < 2) {
      intro.push('中級は、中級のクイズ（選択式3問・記述式1問）に答えると獲得できます。', '上級は、中級のあと、上級のクイズに答えると獲得できます。')
      targets.push(tier(2), tier(3))
    } else {
      intro.push('中級は獲得済みです。上級は、上級のクイズ（選択式3問・記述式1問）に答えると獲得できます。')
      targets.push(tier(3))
    }
    intro.push('正解の数は、獲得の条件ではありません。4問すべてに答えて提出すると、獲得できます。')
    targets.push(null)
    const label = pageLink(info)?.querySelector('span')?.textContent.trim() || `${info.stage >= 2 ? '上級' : '中級'}のクイズに答える`
    return { intro, targets, final: `「${label}」を押すと、クイズが始まります。` }
  }

  function script(id, info) {
    if (isTier(info)) return tierScript(id, info)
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
    const ready = playReady()
    return {
      intro: [`これが、${name}様に届いた動画です。`],
      final: ready ? `「${playToggle.textContent.trim() || '再生する'}」を押して、動画を再生してください。` : '動画を準備しています。少しお待ちください。',
      hold: !ready,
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
      const row = guideRow(info)
      if (!row) return null
      const head = collapsedHeadFor(row)
      if (head) return { element: head, cue: head.querySelector('.ic') || head }
      return { element: row, cue: row.querySelector('.vs-task-status') || row }
    }
    if (id === 'task') {
      const link = pageLink()
      return link ? { element: link, cue: link, end: true } : null
    }
    if (id === 'lesson') return playReady() ? { element: playToggle, cue: playToggle, end: true } : null
    return null
  }

  // 説明の途中の行で、説明している場所（押す場所ではないので、枠だけを光らせる）
  function introTargetFor(index) {
    const element = introTargets[index]?.() || null
    return element ? { element, cue: element, frameOnly: true } : null
  }

  // ─── テロップの文字送り ───
  function cancelDecode() {
    decoder?.cancel?.()
    decoder = null
    textElement.classList.remove('is-decoding')
  }

  function lineShown() {
    lineReady = true
    lineShownAt = performance.now()
    decoder = null
    delete telop.dataset.typing
    const last = lineIndex === lines.length - 1
    // 中級・上級の案内を最後まで読んだら、次にページを開いたときからは出さない（このページ表示のあいだは続ける）
    if (last && step === 'task' && isTier(info)) {
      tierExplained = true
      markSeen('tier-done')
    }
    nextLabel.hidden = last || !voiceDone
    telop.classList.toggle('is-final', last)
    holdSilently()
    scheduleSync()
  }

  // 声のない待ちの行は、文字を読めるだけ置いてから、準備ができていれば次の行へ替える
  function holdSilently() {
    window.clearTimeout(holdTimer)
    if (lineIndex === lines.length - 1 && finalHold && !lineVoiced) holdTimer = window.setTimeout(scheduleSync, SILENT_HOLD_MS)
  }

  // 待ちの行（hold）を、最後まで流しおえたか
  function holdLineDone() {
    return lineReady && voiceDone && (lineVoiced || performance.now() - lineShownAt >= SILENT_HOLD_MS)
  }

  // 案内ごとの声のファイル（最初の動画への案内と、中級・上級の案内）
  const voiceGroup = (current) => isTier(current) ? 'tier' : 'first'

  function stopVoice() {
    voiceToken += 1
    voice?.stop()
    voice = null
    voiceDone = true
  }

  function startVoice(text) {
    stopVoice()
    if (!info) return
    const token = voiceToken
    voice = window.MeguruAiVoice?.play(voiceGroup(info), text, { name: playerName(), title: info.title || '' }, {
      // 準備ができるのを待つ行（「動画を準備しています」）は、画面に触れるのを待たない（声が出せなければ、文字だけで置いて先へ進める）
      waitForTap: !(finalHold && lineIndex === lines.length - 1),
      onEnd: (result) => {
        if (token !== voiceToken) return
        voice = null
        voiceDone = true
        // 声を鳴らせなかった（読みこめない・間に合わない）ときは、声のない行として、ここから文字を読めるだけ置く
        if (result && result.played === false) {
          lineVoiced = false
          if (lineReady) {
            lineShownAt = performance.now()
            holdSilently()
          }
        }
        if (lineReady) nextLabel.hidden = lineIndex === lines.length - 1
        // 待ちの行の声が終わったら、準備ができていれば次の行へ（refreshFinal）
        scheduleSync()
      },
    }) || null
    voiceDone = !voice
    lineVoiced = Boolean(voice)
  }

  function showLine() {
    cancelDecode()
    const text = lines[lineIndex]
    const last = lineIndex === lines.length - 1
    if (last) markSeen(seenId(step))
    lineReady = false
    scrolledTo = null
    telop.dataset.typing = 'true'
    telop.classList.toggle('is-final', last)
    nextLabel.hidden = true
    telop.setAttribute('aria-label', last ? `AIアシスタント。${text}` : `AIアシスタント。${text} 次へ`)
    hideMarks()
    startVoice(text)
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
      // 声が終わるまでは、次の行へ進まない
      if (!voiceDone) return
      lineIndex += 1
      showLine()
      return
    }
    // 最後の行を押したときは、印をもう一度目立たせる
    nudge()
  })

  // 押してほしい場所の印をもう一度目立たせる。説明の途中では、テロップを小さく弾ませる
  function nudge() {
    if (lineIndex === lines.length - 1) {
      scrolledTo = null
      cue.classList.remove('is-nudged')
      void cue.offsetWidth
      cue.classList.add('is-nudged')
      scheduleSync()
    } else if (!reduced()) {
      telop.animate([
        { transform: 'translate(-50%, 0)' },
        { transform: 'translate(-50%, -7px)' },
        { transform: 'translate(-50%, 0)' },
      ], { duration: 320, easing: 'cubic-bezier(.22, 1, .36, 1)' })
    }
  }

  // ─── 案内に関係のないボタンを押せないようにする（中級・上級の案内のあいだだけ） ───
  let locked = false
  let allowed = null
  let lostAt = 0
  // 押してほしい場所が、この時間見つからないときは、動けなくならないように幕を外す
  const LOST_MS = 5000

  function releaseLock() {
    locked = false
    allowed = null
    lostAt = 0
    if (!shield.hidden) shield.hidden = true
  }

  function updateLock() {
    if (!step || !isTier(info)) { releaseLock(); return }
    const last = lineIndex === lines.length - 1
    const element = last ? targetFor(step, info)?.element : null
    const rect = element?.getBoundingClientRect()
    const found = Boolean(rect && rect.width && rect.height)
    if (last && !found) {
      if (!lostAt) lostAt = performance.now()
      if (performance.now() - lostAt > LOST_MS) {
        locked = false
        allowed = null
        if (!shield.hidden) shield.hidden = true
        return
      }
    } else {
      lostAt = 0
    }
    if (!locked) {
      // 検索の欄などに文字を入れている途中なら、いったん離れる
      const active = document.activeElement
      if (active instanceof HTMLElement && active.matches('input, textarea, select')) active.blur()
    }
    locked = true
    allowed = found ? element.closest('button, a, [role="button"]') || element : null
    if (shield.hidden) shield.hidden = false
    let hole = 'none'
    if (found) {
      const left = rect.left - 2
      const right = rect.right + 2
      const top = Math.max(rect.top - 2, visibleTop(element))
      const bottom = rect.bottom + 2
      if (bottom > top) hole = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${left.toFixed(1)}px ${top.toFixed(1)}px, ${right.toFixed(1)}px ${top.toFixed(1)}px, ${right.toFixed(1)}px ${bottom.toFixed(1)}px, ${left.toFixed(1)}px ${bottom.toFixed(1)}px, ${left.toFixed(1)}px ${top.toFixed(1)}px)`
    }
    if (shield.style.clipPath !== hole) shield.style.clipPath = hole
  }

  // 押してよい相手か（テロップ・押してほしい場所・先に開いていた小窓）。チャットは、案内が出ると自分で閉じて隠れる（floating-chat.js）
  function mayPress(target) {
    if (!(target instanceof Element)) return true
    return telop.contains(target) || Boolean(allowed?.contains(target)) || Boolean(target.closest('dialog[open]'))
  }

  // 幕を押したとき、または幕より前に出ているボタンを押したとき
  window.addEventListener('click', (event) => {
    if (!locked || mayPress(event.target)) return
    if (event.target !== shield) {
      event.preventDefault()
      event.stopImmediatePropagation()
    }
    nudge()
  }, true)
  // キーボードで、ほかのボタンや入力の欄を使ったとき（Tab での移動と、ページのスクロールはできる）
  window.addEventListener('keydown', (event) => {
    if (!locked || event.ctrlKey || event.metaKey || event.altKey || mayPress(event.target)) return
    if (event.target === document.body || event.target === document.documentElement) return
    const field = event.target.matches('input, textarea, select')
    if (event.key !== 'Enter' && event.key !== ' ' && !(field && event.key !== 'Tab')) return
    event.preventDefault()
    event.stopImmediatePropagation()
    ;(allowed?.matches('button, a') ? allowed : telop).focus({ preventScroll: true })
    nudge()
  }, true)

  // ─── 表示と位置 ───
  // 変わったときだけ書き換える（同じ値を書くだけでも、ページを見張る仕組みが反応して、毎フレーム同期が続いてしまうため）
  function setSpace() {
    const body = document.body
    if (telop.hidden) {
      if (body.classList.contains('has-meguru-guide')) body.classList.remove('has-meguru-guide')
      if (body.style.getPropertyValue('--meguru-guide-space')) body.style.removeProperty('--meguru-guide-space')
      return
    }
    const rect = telop.getBoundingClientRect()
    const space = `${Math.max(120, Math.ceil(window.innerHeight - rect.top + 18))}px`
    if (body.style.getPropertyValue('--meguru-guide-space') !== space) body.style.setProperty('--meguru-guide-space', space)
    if (!body.classList.contains('has-meguru-guide')) body.classList.add('has-meguru-guide')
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
    stopVoice()
    hideMarks()
    releaseLock()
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

  // 画面の上に貼りついているもの（ヘッダー、スマホで動画の画面の上に残る動画）の下端
  function visibleTop(target) {
    let top = 0
    if (header) {
      const position = window.getComputedStyle(header).position
      if (position === 'sticky' || position === 'fixed') top = Math.max(top, header.getBoundingClientRect().bottom)
    }
    // スマホでは、動画が画面の上に貼りつく。まだ貼りつく前（ページの上のほう）でも、下へスクロールすると貼りつく位置で数える
    const video = taskOpen() ? taskSection.querySelector('.vs-video-block') : null
    const style = video ? window.getComputedStyle(video) : null
    // ページの中で動画より前にあるもの（「一覧へ戻る」など）は、動画に隠れないので数えない（画面の位置ではなく、ページの中の順番で決める）
    const beforeVideo = Boolean(video && target && !video.contains(target) && (video.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_PRECEDING))
    if (video && style.position === 'sticky' && !beforeVideo) {
      const rect = video.getBoundingClientRect()
      top = Math.max(top, Math.min(rect.bottom, (parseFloat(style.top) || 0) + rect.height))
    }
    return top
  }
  function visibleBottom() {
    return telop.hidden ? window.innerHeight : telop.getBoundingClientRect().top
  }

  // 印を付けた場所が、ヘッダーやテロップに隠れないところまでスクロールする（一度だけ）
  function bringIntoView(element, rect) {
    if (scrolledTo === element) return
    scrolledTo = element
    const top = visibleTop(element) + 12
    const bottom = visibleBottom() - 12
    if (rect.top >= top && rect.bottom <= bottom) return
    // 見える範囲より背の高いもの（スマホでの獲得条件の一覧など）は、上端をそろえる
    const delta = rect.height > bottom - top ? rect.top - top : rect.top + rect.height / 2 - (top + bottom) / 2
    window.scrollBy({ top: delta, behavior: reduced() ? 'instant' : 'smooth' })
  }

  function place() {
    const last = lineIndex === lines.length - 1
    // 待ちの行（「動画を準備しています」）を流しているあいだは、準備ができても、次の行に替わるまで印を出さない
    const target = info && step && lineReady && !(last && finalHold) ? (last ? targetFor(step, info) : introTargetFor(lineIndex)) : null
    const rect = target?.element.getBoundingClientRect()
    if (!target || !rect || !rect.width || !rect.height) {
      hideMarks()
      return
    }
    bringIntoView(target.element, rect)
    const top = visibleTop(target.element)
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
    cue.classList.toggle('is-visible', shown && !target.frameOnly)
  }

  // 回る資産やスクロールに印を合わせる
  function loop() {
    window.cancelAnimationFrame(frame)
    const tick = () => {
      if (!step || telop.hidden) {
        frame = 0
        return
      }
      updateLock()
      place()
      frame = window.requestAnimationFrame(tick)
    }
    frame = window.requestAnimationFrame(tick)
  }

  // ─── 段階の切り替え ───
  // 案内ごとに、読んだ段階を分けて覚える（中級・上級の案内は tier- を付ける）
  function seenId(id) {
    return isTier(info) ? `tier-${id}` : id
  }

  function enterStep(id) {
    // 中級・上級の案内を読み終えたあと、動画の画面から離れたら、案内を閉じる
    // （実践プランニングのフォームや完了の演出で一時的に隠れるだけのときは、閉じない。隠れているあいだに離れたときは閉じる）
    if (tierExplained && id !== 'task' && (id !== null || !taskOpen())) {
      tierExplained = false
      tierDone = true
      finish()
      return
    }
    step = id
    cancelDecode()
    scrolledTo = null
    if (!id) {
      introTargets = []
      hideTelop()
      return
    }
    const { intro, final, targets, hold } = script(id, info)
    lines = [...intro, final]
    finalHold = Boolean(hold)
    introTargets = targets || []
    lineIndex = readSeen()[seenId(id)] ? lines.length - 1 : 0
    showTelop()
    showLine()
    setSpace()
  }

  // 同じ段階の中で、案内の内容が変わったとき（資産を回した、再生の準備ができた など）
  function refreshFinal() {
    // 資産を選んで一覧へ移る途中：押してくださいと案内した行は済んだので、声を止める（鳴りおわっていない・触れるのを待っている声も）
    if (step === 'home' && home.classList.contains('is-asset-activating')) {
      if (voice) stopVoice()
      return
    }
    const { final, hold } = script(step, info)
    const last = lines.length - 1
    if (lines[last] === final) return
    // いま流している待ちの行（「動画を準備しています」）は、最後まで流れてから替える（声の終わりと文字の表示で、もう一度ここへ来る）
    if (finalHold && lineIndex === last && !holdLineDone()) return
    lines[last] = final
    finalHold = Boolean(hold)
    if (lineIndex === last) showLine()
  }

  function sync() {
    syncQueued = false
    if (!started) return
    info = finished ? null : (ui.storyGuide() || (tierDone || typeof ui.tierGuide !== 'function' ? null : ui.tierGuide()))
    if (info) window.MeguruAiVoice?.preload(voiceGroup(info), info.assetLabel)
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
    tierExplained = false
    info = null
    enterStep(null)
  }

  // 「再生する」を押した時点で閉じる（動画の中の再生ボタンで再生したときは、再生の通知で閉じる）
  playToggle.addEventListener('click', () => {
    if (step === 'lesson' && playReady()) finish()
  }, true)
  window.addEventListener('meguru:lesson-video-play', () => { if (!isTier(info)) finish() })
  // 中級・上級の案内：「中級（上級）のクイズに答える」を押したら、案内を終える
  document.addEventListener('click', (event) => {
    if (!isTier(info) || step !== 'task') return
    const link = pageLink()
    if (!link || !(event.target instanceof Element) || !link.contains(event.target)) return
    markSeen('tier-done')
    tierDone = true
    finish()
  }, true)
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

  // 声のファイルは、読み込み画面のあいだに読みこみはじめる（話しはじめに間に合うように）
  try {
    const early = ui.storyGuide() || (tierDone || typeof ui.tierGuide !== 'function' ? null : ui.tierGuide())
    if (early) window.MeguruAiVoice?.preload(voiceGroup(early), early.assetLabel)
  } catch { /* 話しはじめるときに読みこむ */ }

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
