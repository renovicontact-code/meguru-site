// どの画面からも開けるチャット：画面の右下の丸いボタン。押すと、いまの画面の上にチャットの小窓が開き、閉じると元の画面にすぐ戻る。
// - 小窓の中身は、トップページと同じアプリを ?embed=chat で開いたもの（src/components/ChatEmbed.tsx）。一度開いたら、閉じても残しておく
//   （書きかけの文や、開いていたルームがそのまま。2回目からはすぐ開く）。
// - 未読の数と、通知に出す1件は、トップページが書く「未読のまとめ」（meguru-salon-chat-summary-v1）を読む。
//   新しい未読が届いていたら、ボタンの上に通知を出す（同じ投稿は一度だけ）。通知を押すと、そのルームが開く。
// - ボタンを出すとき：トップページのアプリがある画面は、アプリが <html data-meguru-chat="on"> にしたときだけ
//   （チャットルームが開いていて、物語・オープニング・ほかの画面が重なっていないとき）。
//   アプリのない画面（動画の画面など）は、まとめの enabled（チャットルームが開いているか）にしたがう。
// - パソコンでは、小窓の右上の「全画面」で画面いっぱいに広げられる（「元のサイズ」で戻す）。選んだ大きさは、この端末で覚えておく。
//   全画面のあいだは、右下のボタンを隠し、後ろの画面は操作できないようにする（閉じるのは右上の「閉じる」か Esc）。
// - 小窓は、右から左へすべり込んで開き、右へ抜けて閉じる（右へスライドして消す動きと、向きをそろえる）。
// - スマホでは、小窓のルーム一覧で右へスライドしても閉じる。右へ抜ける動きは小窓の中でするので、ここでは後ろの画面を見せて、すぐ片づけるだけ。
// - 右下のボタンを押すと、効果音を鳴らす（音の設定がオフのときは鳴らさない）。通知から開くときは、小窓の中でルームを開く音が鳴る。
// - 小窓の中（iframe）では動かない。
(() => {
  'use strict'

  if (window.top !== window && !window.MeguruSoundPage?.top) return // 音の置き場（docs/sound-shell.md）のすぐ中は、ふつうの画面
  if (new URLSearchParams(window.location.search).get('embed') === 'chat') return
  if (window.MeguruFloatingChat) return

  const SUMMARY_KEY = 'meguru-salon-chat-summary-v1'
  const SUMMARY_EVENT = 'meguru-salon-chat-summary'
  const TOASTED_KEY = 'meguru-salon-chat-toasted-v1'
  const SETTINGS_KEY = 'meguru-echo-prototype-v1'
  const FULL_KEY = 'meguru-chat-full-v1' // パソコンで全画面にしておくか（この端末だけの好み）
  const script = document.currentScript
  const siteRoot = new URL('../', script && script.src ? script.src : window.location.href)
  const embedUrl = (room) => {
    const url = new URL('./', siteRoot)
    url.searchParams.set('embed', 'chat')
    if (room) url.searchParams.set('room', room)
    return url.href
  }

  const readJson = (key, fallback) => {
    try { return JSON.parse(window.localStorage.getItem(key) || 'null') ?? fallback } catch { return fallback }
  }
  const readSummary = () => {
    const saved = readJson(SUMMARY_KEY, null)
    return saved && typeof saved === 'object' && saved.version === 1 ? saved : null
  }
  const reducedMotion = () => document.documentElement.classList.contains('motion-reduced') || readJson(SETTINGS_KEY, {})?.motionPreference === 'reduced'
  const phone = () => window.matchMedia('(max-width: 640px)').matches

  const icon = {
    chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12.2c0 4-3.6 7.1-8 7.1-1.1 0-2.2-.2-3.2-.6L4.6 20l1.1-3.4C4.6 15.4 4 13.9 4 12.2 4 8.2 7.6 5 12 5s8 3.2 8 7.2Z"/><path d="M8.6 12.3h.01M12 12.3h.01M15.4 12.3h.01"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  }

  // ---------- 見た目 ----------
  const dock = document.createElement('div')
  dock.className = 'meguru-chat-dock'
  dock.hidden = true
  dock.innerHTML = `
    <div class="meguru-chat-toast" hidden>
      <button type="button" class="meguru-chat-toast-open">
        <span class="meguru-chat-toast-room"></span>
        <span class="meguru-chat-toast-body"><b class="meguru-chat-toast-author"></b><span class="meguru-chat-toast-text"></span></span>
      </button>
      <button type="button" class="meguru-chat-toast-close" aria-label="通知を閉じる">${icon.close}</button>
    </div>
    <section class="meguru-chat-panel" id="meguru-chat-panel" role="dialog" aria-label="めぐるマネーサロンのチャット" aria-hidden="true">
      <div class="meguru-chat-loading" role="status"><span class="meguru-chat-spinner" aria-hidden="true"></span><span>チャットを開いています…</span></div>
      <div class="meguru-chat-failed" role="alert" hidden><span>チャットを開けませんでした。</span><button type="button" class="meguru-chat-retry">もう一度開く</button></div>
    </section>
    <button type="button" class="meguru-chat-fab" aria-expanded="false" aria-controls="meguru-chat-panel" aria-label="チャットを開く">
      <span class="meguru-chat-fab-icon is-chat">${icon.chat}</span>
      <span class="meguru-chat-fab-icon is-close">${icon.close}</span>
      <span class="meguru-chat-badge" hidden></span>
    </button>`
  const fab = dock.querySelector('.meguru-chat-fab')
  const badge = dock.querySelector('.meguru-chat-badge')
  const panel = dock.querySelector('.meguru-chat-panel')
  const loading = dock.querySelector('.meguru-chat-loading')
  const toast = dock.querySelector('.meguru-chat-toast')
  const toastOpen = dock.querySelector('.meguru-chat-toast-open')
  const toastClose = dock.querySelector('.meguru-chat-toast-close')
  const failed = dock.querySelector('.meguru-chat-failed')
  const retry = dock.querySelector('.meguru-chat-retry')

  let frame = null
  let frameReady = false
  let open = false
  let pendingRoom = null
  let closeTimer = 0
  let toastTimer = 0
  let toastDelay = 0
  let toastMessage = null
  let summary = readSummary()
  let readyTimer = 0
  let frameRoom = null // 小窓を作ったときに開くよう頼んだルーム（開けずに「もう一度開く」を押したときに、また頼む）
  let inertOn = [] // スマホ・全画面で小窓を開いているあいだ、後ろの画面を操作できないようにした要素
  let fullPref = readJson(FULL_KEY, false) === true
  let resizeTimer = 0
  const fullNow = () => fullPref && !phone()

  // ---------- 効果音 ----------
  // チャットの中の音と同じもの（src/lib/sound.ts の playSalonRoomSound の open・back。変えるときは両方をそろえる）。
  // 開くとき … ルームを開く音（open）／閉じるとき … 小窓の「閉じる」と同じ音（back）
  // 動画の画面など、アプリのない画面でも鳴らせるよう、ここで合成する
  let audio = null
  // 高さは、流れている BGM に合わせる（sound-key.js）
  const tune = (frequency) => window.meguruSoundKey?.tune(frequency) ?? frequency
  function playSound(kind) {
    if (readJson(SETTINGS_KEY, {})?.soundOn === false) return
    const AudioContextClass = window.AudioContext || window.webkitAudioContext
    if (!AudioContextClass) return
    try {
      if (!audio) audio = new AudioContextClass()
      const ctx = audio
      // iPhone では、着信などのあとに 'interrupted'（中断）になることがある。止まっていれば再開する
      if (ctx.state !== 'running') void ctx.resume().catch(() => {})
      const now = ctx.currentTime + 0.01
      const master = ctx.createGain()
      master.gain.value = 1.7
      master.connect(ctx.destination)
      const envelope = (at, attack, length, volume) => {
        const gain = ctx.createGain()
        gain.gain.setValueAtTime(0.0001, at)
        gain.gain.exponentialRampToValueAtTime(volume, at + attack)
        gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
        gain.connect(master)
        return gain
      }
      // 空気が通る音
      const air = (at, length, from, to, volume) => {
        const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate)
        const samples = buffer.getChannelData(0)
        for (let index = 0; index < samples.length; index += 1) samples[index] = Math.random() * 2 - 1
        const noise = ctx.createBufferSource()
        noise.buffer = buffer
        const band = ctx.createBiquadFilter()
        band.type = 'bandpass'
        band.Q.value = 1.1
        band.frequency.setValueAtTime(from, at)
        band.frequency.exponentialRampToValueAtTime(to, at + length * 0.85)
        noise.connect(band)
        band.connect(envelope(at, length * 0.25, length, volume))
        noise.start(at)
        noise.stop(at + length + 0.02)
      }
      // やわらかい「とっ」
      const pop = (at, from, to, length, volume) => {
        const tone = ctx.createOscillator()
        const fit = tune(to) / to
        tone.frequency.setValueAtTime(from * fit, at)
        tone.frequency.exponentialRampToValueAtTime(to * fit, at + length * 0.6)
        tone.connect(envelope(at, 0.008, length, volume))
        tone.start(at)
        tone.stop(at + length + 0.03)
      }
      // 小さな鈴
      const bell = (at, frequency, length, volume) => {
        const gain = envelope(at, 0.025, length, volume)
        for (const [type, ratio, level] of [['sine', 1, 1], ['triangle', 2.01, 0.12]]) {
          const tone = ctx.createOscillator()
          const part = ctx.createGain()
          tone.type = type
          tone.frequency.setValueAtTime(tune(frequency) * ratio, at)
          part.gain.value = level
          tone.connect(part)
          part.connect(gain)
          tone.start(at)
          tone.stop(at + length + 0.05)
        }
      }
      if (kind === 'open') {
        air(now, 0.3, 700, 2600, 0.05)
        pop(now + 0.02, 300, 400, 0.1, 0.07)
      } else {
        air(now, 0.26, 2200, 600, 0.045)
        pop(now + 0.03, 660, 440, 0.13, 0.08)
        bell(now + 0.1, 587.33, 0.45, 0.026)
      }
      window.setTimeout(() => master.disconnect(), 1500)
    } catch { /* 音を鳴らせなくても、チャットは開く */ }
  }

  // ---------- 小窓 ----------
  // しばらく待っても開けなかったとき（ログインが切れていた・通信が止まったなど）は、もう一度開くボタンを出す
  const READY_WAIT = 20000
  function ensureFrame(room) {
    if (frame) return
    failed.hidden = true
    loading.hidden = false
    window.clearTimeout(readyTimer)
    readyTimer = window.setTimeout(() => {
      if (frameReady) return
      loading.hidden = true
      failed.hidden = false
    }, READY_WAIT)
    frame = document.createElement('iframe')
    frame.className = 'meguru-chat-frame'
    frame.title = 'めぐるマネーサロンのチャット'
    frame.setAttribute('allow', 'autoplay')
    frame.src = embedUrl(room)
    frameRoom = room || null
    pendingRoom = null
    panel.appendChild(frame)
  }

  function sendToFrame(message) {
    if (!frame || !frameReady || !frame.contentWindow) return
    try { frame.contentWindow.postMessage(message, window.location.origin) } catch { /* 小窓が閉じられていたら何もしない */ }
  }

  function setOpen(next, { room = null, slid = false } = {}) {
    if (next === open) {
      if (next && room) {
        if (frameReady) sendToFrame({ type: 'meguru-chat:show', room })
        else pendingRoom = room
      }
      return
    }
    open = next
    window.clearTimeout(closeTimer)
    if (next) {
      hideToast()
      if (frame) {
        if (room) pendingRoom = room
      } else {
        ensureFrame(room)
      }
      dock.classList.add('is-open')
      document.documentElement.classList.add('meguru-chat-open')
      applyLayout()
      panel.setAttribute('aria-hidden', 'false')
      fab.setAttribute('aria-expanded', 'true')
      fab.setAttribute('aria-label', 'チャットを閉じる')
      // 次の描画で開く動きを始める（閉じた形から）
      panel.classList.add('is-visible')
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => { if (open) panel.classList.add('is-shown') }))
      if (frameReady) {
        sendToFrame({ type: 'meguru-chat:show', room: pendingRoom })
        pendingRoom = null
        focusFrame()
      }
    } else {
      dock.classList.remove('is-open')
      document.documentElement.classList.remove('meguru-chat-open')
      document.documentElement.classList.remove('meguru-chat-full')
      setBehindInert(false)
      panel.setAttribute('aria-hidden', 'true')
      panel.classList.remove('is-shown')
      panel.classList.remove('is-sliding')
      fab.setAttribute('aria-expanded', 'false')
      updateBadge()
      if (slid) panel.classList.remove('is-visible') // もう右へ抜けているので、閉じる動きはくり返さない
      else closeTimer = window.setTimeout(() => panel.classList.remove('is-visible'), reducedMotion() ? 140 : 360)
      sendToFrame({ type: 'meguru-chat:hide' })
      if (panel.contains(document.activeElement) || document.activeElement === frame) fab.focus({ preventScroll: true })
    }
  }

  // スマホでは小窓が画面いっぱいなので、後ろの画面（とボタン）に Tab で移らないようにする。パソコンでは後ろも操作できる
  function setBehindInert(on) {
    for (const element of inertOn) element.inert = false
    inertOn = []
    if (!on || !document.body) return
    for (const element of document.body.children) {
      if (element === dock || element.inert || element.tagName === 'SCRIPT') continue
      element.inert = true
      inertOn.push(element)
    }
    fab.inert = true
    inertOn.push(fab)
  }
  window.matchMedia('(max-width: 640px)').addEventListener?.('change', applyLayout)

  // 小窓の大きさ（パソコン：右下の小窓／全画面。スマホ：いつも画面いっぱい）を画面と小窓の中に反映する
  function applyLayout() {
    const full = fullNow()
    dock.classList.toggle('is-full', full)
    document.documentElement.classList.toggle('meguru-chat-full', full && open)
    panel.setAttribute('aria-modal', open && (full || phone()) ? 'true' : 'false')
    if (open) setBehindInert(phone() || full)
    sendToFrame({ type: 'meguru-chat:layout', canFull: !phone(), full })
  }

  // 全画面にする・元に戻す（開いているあいだに切りかえるときだけ、大きさを動かす）
  function setFull(next) {
    if (phone() || next === fullPref) { applyLayout(); return }
    fullPref = next
    try { window.localStorage.setItem(FULL_KEY, JSON.stringify(next)) } catch { /* 覚えられなくても、この画面では切りかえる */ }
    window.clearTimeout(resizeTimer)
    if (open && !reducedMotion()) {
      panel.classList.add('is-resizing')
      resizeTimer = window.setTimeout(() => panel.classList.remove('is-resizing'), 460)
    }
    applyLayout()
  }

  function focusFrame() {
    window.setTimeout(() => {
      if (!open || !frame) return
      try { frame.contentWindow?.focus() } catch { frame.focus() }
    }, reducedMotion() ? 0 : 200)
  }

  window.addEventListener('message', (event) => {
    if (!frame || event.source !== frame.contentWindow || event.origin !== window.location.origin) return
    const type = event.data && event.data.type
    if (type === 'meguru-chat:ready') {
      frameReady = true
      window.clearTimeout(readyTimer)
      failed.hidden = true
      panel.classList.add('is-ready')
      applyLayout()
      if (open) {
        sendToFrame({ type: 'meguru-chat:show', room: pendingRoom })
        pendingRoom = null
        focusFrame()
      }
    } else if (type === 'meguru-chat:close') {
      setOpen(false, { slid: event.data.slid === true })
    } else if (type === 'meguru-chat:slide') {
      panel.classList.toggle('is-sliding', open && event.data.on === true)
    } else if (type === 'meguru-chat:full') {
      setFull(event.data.full === true)
    }
  })

  fab.addEventListener('click', () => {
    playSound(open ? 'back' : 'open')
    setOpen(!open)
  })
  retry.addEventListener('click', () => {
    const room = pendingRoom || frameRoom
    if (frame) frame.remove()
    frame = null
    frameReady = false
    panel.classList.remove('is-ready')
    ensureFrame(room)
  })
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && open && !event.defaultPrevented) setOpen(false)
  })

  // ---------- 未読の印 ----------
  function updateBadge() {
    const count = summary && summary.enabled ? Number(summary.count) || 0 : 0
    const mentions = summary && summary.enabled ? Number(summary.mentions) || 0 : 0
    const text = mentions > 0 ? `@${mentions > 99 ? '99+' : mentions}` : count > 99 ? '99+' : String(count)
    badge.hidden = count <= 0
    badge.textContent = count > 0 ? text : ''
    badge.classList.toggle('is-mention', mentions > 0)
    if (!open) fab.setAttribute('aria-label', count > 0 ? `チャットを開く（${mentions > 0 ? `あなたあてのメンションが${mentions}件、` : ''}未読が${count}件あります）` : 'チャットを開く')
  }

  // ---------- 通知 ----------
  function toastedIds() {
    const saved = readJson(TOASTED_KEY, [])
    return Array.isArray(saved) ? saved.filter((id) => typeof id === 'string') : []
  }
  function markToasted(id) {
    const ids = toastedIds().filter((item) => item !== id)
    ids.push(id)
    try { window.localStorage.setItem(TOASTED_KEY, JSON.stringify(ids.slice(-60))) } catch { /* 保存できなくても、この画面では一度だけ */ }
  }

  function showToast(message) {
    toastMessage = message
    dock.querySelector('.meguru-chat-toast-room').textContent = `${message.mentionsYou ? 'あなたあて・' : '新着・'}${message.roomName}`
    dock.querySelector('.meguru-chat-toast-author').textContent = message.author
    dock.querySelector('.meguru-chat-toast-text').textContent = message.text
    toastOpen.setAttribute('aria-label', `${message.roomName}の新着：${message.author}「${message.text}」。押すとチャットで開きます`)
    toast.classList.toggle('is-mention', Boolean(message.mentionsYou))
    toast.hidden = false
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => toast.classList.add('is-shown')))
    markToasted(message.messageId)
    window.clearTimeout(toastTimer)
    toastTimer = window.setTimeout(hideToast, 8000)
  }
  function hideToast() {
    window.clearTimeout(toastTimer)
    window.clearTimeout(toastDelay)
    pendingToastId = ''
    if (toast.hidden) return
    toast.classList.remove('is-shown')
    toastTimer = window.setTimeout(() => { toast.hidden = true }, reducedMotion() ? 0 : 260)
  }
  toastOpen.addEventListener('click', () => {
    const room = toastMessage && toastMessage.roomId
    hideToast()
    setOpen(true, { room })
  })
  toastClose.addEventListener('click', hideToast)
  toast.addEventListener('pointerenter', () => { if (toast.classList.contains('is-shown')) window.clearTimeout(toastTimer) })
  toast.addEventListener('pointerleave', () => { if (toast.classList.contains('is-shown')) toastTimer = window.setTimeout(hideToast, 4000) })

  // 学びの書をひらいているあいだは、本に重なるので、新着のお知らせだけを出さない（丸いボタンと数は、そのまま）：
  // 立体の本を回しているとき（src/archive/BookTurntable.tsx）と、本を読んでいるとき（src/archive/EchoArchiveApp.tsx）
  const onBook = () => document.body.classList.contains('has-turning-book') || document.body.classList.contains('has-open-book')

  let pendingToastId = ''
  function considerToast() {
    const latest = summary && summary.enabled ? summary.latest : null
    if (!latest || !latest.messageId || open || dock.hidden || toastedIds().includes(latest.messageId)) return
    if (!toast.hidden && toastMessage && toastMessage.messageId === latest.messageId) return
    // 同じ投稿を待っているあいだは、待ち時間をのばさない（画面の印が変わるたびに呼ばれるため）
    if (pendingToastId === latest.messageId) return
    window.clearTimeout(toastDelay)
    pendingToastId = latest.messageId
    const show = () => {
      // ほかの画面へ移るまで待つ
      if (onBook()) { toastDelay = window.setTimeout(show, 1000); return }
      pendingToastId = ''
      if (open || dock.hidden || toastedIds().includes(latest.messageId)) return
      showToast(latest)
    }
    toastDelay = window.setTimeout(show, 1600)
  }

  // ---------- 出す・隠す ----------
  function visibleNow() {
    const attr = document.documentElement.dataset.meguruChat
    if (attr === 'off') return false
    if (attr !== 'on' && !(summary && summary.enabled)) return false
    // 読み込み画面のあいだは出さない（通知が読み込み画面の下で出て、見えないまま「出した」ことにならないように）
    if (document.documentElement.classList.contains('meguru-content-waiting') || document.documentElement.classList.contains('meguru-site-loading')) return false
    // 動画の画面：AIアシスタントの案内が出ているあいだは、案内の文を隠さないよう出さない
    if (document.body && document.body.classList.contains('has-meguru-guide')) return false
    // 学びの書の一覧の案内（シーン5）のあいだも同じ。チャットを開くと、案内が途中で切れてしまうため
    if (document.body && document.body.classList.contains('has-archive-tutorial')) return false
    return true
  }

  function refresh() {
    summary = readSummary()
    const visible = visibleNow()
    if (!visible && open) setOpen(false)
    dock.hidden = !visible
    document.documentElement.classList.toggle('has-meguru-chat', visible)
    if (!visible || onBook()) hideToast()
    updateBadge()
    if (visible) considerToast()
  }

  window.addEventListener('storage', (event) => { if (!event.key || event.key === SUMMARY_KEY) refresh() })
  window.addEventListener(SUMMARY_EVENT, refresh)
  window.addEventListener('pageshow', refresh)
  window.addEventListener('meguru:site-loader-hidden', refresh)
  window.addEventListener('focus', refresh)
  new MutationObserver(refresh).observe(document.documentElement, { attributes: true, attributeFilter: ['data-meguru-chat'] })

  function mount() {
    document.body.appendChild(dock)
    new MutationObserver(refresh).observe(document.body, { attributes: true, attributeFilter: ['class'] })
    refresh()
  }
  if (document.body) mount()
  else document.addEventListener('DOMContentLoaded', mount, { once: true })

  window.MeguruFloatingChat = Object.freeze({
    open: (room) => { if (visibleNow()) setOpen(true, { room: room || null }) },
    close: () => setOpen(false),
    isOpen: () => open,
    isFull: () => open && fullNow(),
  })
})()
