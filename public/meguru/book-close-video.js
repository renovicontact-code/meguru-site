// 本を閉じる映像（動画で学んだあと、学びのページを本に綴じる映像）を、エコーの生命力で選ぶ。
//   生命力51以上：きれいな本の映像（scene3/assets/book-close-clean.*）
//   生命力50以下：これまでの映像（scene3/assets/book-close.*）
// 生命力は、孵化する前はドラゴンのエコー（dragonVitality）、孵化したあとは今のエコー（financialEchoVitality）。
// どちらの映像も真っ黒な画面から始まる。読み込み中に絵（ポスター）を出さず、黒い画面のまま始めて、
// スマホで映像の上下に出す背景（ぼかした絵）も、映像が明るくなるのに合わせて出し、終わりの暗転に合わせて消す。
// シーン8で本の姿（12種）を選んだあとは、生命力にかかわらず、選んだ本の映像（echo-books/binding/<本の id>.mp4）を流す。
(() => {
  'use strict'
  if (window.MeguruBookClose) return

  const script = document.currentScript
  const ASSET_ROOT = (() => {
    try { return new URL('./scene3/assets/', script?.src || window.location.href).href } catch { return `${window.__SITE_ROOT__ || '/'}meguru/scene3/assets/` }
  })()
  const CLEAN_MIN = 51
  // 映像の最初と最後の黒い部分（秒）。背景はこの間だけ出す
  const LIGHT_AFTER = 0.55
  const DARK_BEFORE_END = 0.9

  function readMain() {
    try { return JSON.parse(localStorage.getItem('meguru-echo-prototype-v1') || '{}') || {} } catch { return {} }
  }

  // options.dragonVitality：ページを与える前の値など、保存済みの値の代わりに使う生命力（孵化の前後どちらのエコーでも）
  function vitality(main = readMain(), options = {}) {
    const hatched = Number(main.evolutionStage) > 0
    const raw = Number.isFinite(options.dragonVitality)
      ? options.dragonVitality
      : hatched ? main.financialEchoVitality : main.dragonVitality
    const value = Number(raw)
    return Number.isFinite(value) ? value : 0
  }

  function isClean(main, options) {
    return vitality(main, options) >= CLEAN_MIN
  }

  function media(clean) {
    const name = clean ? 'book-close-clean' : 'book-close'
    return {
      clean: Boolean(clean),
      webm: `${ASSET_ROOT}${name}.webm`,
      mp4: `${ASSET_ROOT}${name}.mp4`,
      audio: `${ASSET_ROOT}${clean ? 'book-close-clean-audio.mp3' : 'book-close-audio.mp3'}`,
      backdrop: `${ASSET_ROOT}${clean ? 'book-close-clean-backdrop.webp' : 'book-close-poster.webp'}`,
    }
  }

  // <video> に映像を入れる（ポスターは付けない）。container には背景の絵を CSS 変数で渡す
  function apply(video, { clean = isClean(), container = null } = {}) {
    const chosen = media(clean)
    video.removeAttribute('poster')
    video.setAttribute('data-inline-audio', chosen.audio)
    video.dataset.bookClose = chosen.clean ? 'clean' : 'worn'
    let webm = video.querySelector('source[type="video/webm"]')
    let mp4 = video.querySelector('source[type="video/mp4"]')
    const changed = webm?.getAttribute('src') !== chosen.webm || mp4?.getAttribute('src') !== chosen.mp4
    if (!webm) { webm = document.createElement('source'); webm.type = 'video/webm'; video.prepend(webm) }
    if (!mp4) { mp4 = document.createElement('source'); mp4.type = 'video/mp4'; video.append(mp4) }
    if (changed) {
      webm.src = chosen.webm
      mp4.src = chosen.mp4
      try { video.load() } catch { /* 次の再生で読み込む */ }
    }
    if (container) {
      container.style.setProperty('--book-close-backdrop', `url("${chosen.backdrop}")`)
      syncBackdrop(container, video)
    }
    return chosen
  }

  const synced = new WeakSet()
  function syncBackdrop(container, video) {
    container.classList.remove('is-lit')
    if (synced.has(video)) return
    synced.add(video)
    const update = () => {
      const time = Number(video.currentTime) || 0
      const duration = Number(video.duration) || 0
      const nearEnd = duration > 0 && (video.ended || duration - time < DARK_BEFORE_END)
      container.classList.toggle('is-lit', time >= LIGHT_AFTER && !nearEnd)
    }
    for (const type of ['timeupdate', 'playing', 'seeked', 'ended', 'emptied']) video.addEventListener(type, update)
  }

  // ── 選んだ本の綴じる演出 ─────────────────────────────────────────
  // シーン8で卵から生まれたエコーの本の姿を選んだあとは、ドラゴンの本が映る映像の代わりに、
  // 選んだ本の映像（12種。tools/learning-book/binding-videos.sh で書き出したもの）を流す（src/lib/echo-book.ts と同じ選び方）。
  // 映像を流せないとき（読み込めない・再生が始まらない）だけ、選んだ本の絵で描く演出で代わりに見せる。
  const SITE_ROOT = (() => {
    try { return new URL('../../../', ASSET_ROOT).href } catch { return window.__SITE_ROOT__ || '/' }
  })()
  // 名前と、光や粒の色（本の地の色）
  const BOOKS = Object.freeze({
    'financial-1': ['若葉', '195,229,138'], 'financial-2': ['苔緑', '140,196,100'], 'financial-3': ['花のアイボリー', '214,236,170'],
    'human-1': ['バニラクリーム', '250,214,190'], 'human-2': ['アプリコット', '248,184,130'], 'human-3': ['琥珀', '236,156,84'],
    'relationship-1': ['朱赤', '255,132,100'], 'relationship-2': ['深紅', '236,100,104'], 'relationship-3': ['角の金', '255,208,96'],
    'experience-1': ['氷水色', '170,214,255'], 'experience-2': ['藤紫', '196,168,248'], 'experience-3': ['真珠白', '232,226,255'],
  })

  function readJson(key) {
    try { return JSON.parse(localStorage.getItem(key) || '{}') || {} } catch { return {} }
  }

  // 選んだ本。孵化していないときや、まだ選んでいないときは null（ドラゴンの本の映像のまま）
  function chosenBook(main = readMain()) {
    if (!(Number(main.evolutionStage) > 0)) return null
    let id = main.echoBook
    if (!Object.prototype.hasOwnProperty.call(BOOKS, id)) {
      const scene8 = readJson('meguru-scene8-progress-v1')
      id = scene8.bookFormSelected === true ? scene8.bookForm : ''
    }
    return bookById(id)
  }

  function bookById(id) {
    if (!Object.prototype.hasOwnProperty.call(BOOKS, id)) return null
    const [name, rgb] = BOOKS[id]
    return {
      id, name, rgb,
      cover: `${SITE_ROOT}echo-books/${id}.webp`,
      wornCover: `${SITE_ROOT}echo-books/${id}-worn.webp`,
      video: `${SITE_ROOT}echo-books/binding/${id}.mp4`,
      audio: `${SITE_ROOT}echo-books/binding/${id}.mp3`,
      backdrop: `${SITE_ROOT}echo-books/binding/${id}.webp?v=1`,
    }
  }

  const EFFECT_MS = 10400
  const STYLE_ID = 'meguru-chosen-binding-style'
  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return
    const style = document.createElement('style')
    style.id = STYLE_ID
    style.textContent = `
.meguru-chosen-binding { position: absolute; z-index: 1; inset: 0; overflow: hidden; background: #000; pointer-events: none; }
.meguru-chosen-binding > * { position: absolute; }
.mcb-garden { inset: -5%; background: var(--mcb-garden) 50% 76% / cover no-repeat; }
.meguru-chosen-binding.is-worn .mcb-garden { filter: saturate(.62) brightness(.7); }
.mcb-veil { inset: 0; background: radial-gradient(ellipse 62% 56% at 50% 58%, rgba(0,0,0,0) 0, rgba(0,0,0,.26) 68%, rgba(0,0,0,.6) 100%); }
.mcb-stage { left: 50%; top: 58%; width: min(64vw, 46vh, 400px); aspect-ratio: 640 / 736; transform: translate(-50%, -50%); }
.mcb-stage > * { position: absolute; }
.mcb-ground { left: 6%; right: 6%; bottom: -4%; height: 15%; border-radius: 50%; background: radial-gradient(closest-side, rgba(0,0,0,.52), rgba(0,0,0,0)); }
.mcb-halo { inset: -42% -52%; border-radius: 50%; opacity: 0; mix-blend-mode: screen;
  background: radial-gradient(closest-side, rgba(255,250,235,.85) 0, rgba(var(--mcb-rgb),.55) 30%, rgba(var(--mcb-rgb),0) 72%); }
.meguru-chosen-binding.is-worn .mcb-halo { background: radial-gradient(closest-side, rgba(255,246,225,.45) 0, rgba(var(--mcb-rgb),.28) 30%, rgba(var(--mcb-rgb),0) 70%); }
.mcb-book { inset: 0; width: 100%; height: 100%; object-fit: contain; opacity: 0; filter: drop-shadow(0 16px 16px rgba(0,0,0,.4)); }
.mcb-shine { inset: 0; opacity: 0; mix-blend-mode: screen;
  -webkit-mask: var(--mcb-cover) 50% 50% / contain no-repeat; mask: var(--mcb-cover) 50% 50% / contain no-repeat;
  background: linear-gradient(105deg, rgba(255,255,255,0) 34%, rgba(255,255,255,.78) 47%, rgba(var(--mcb-rgb),.7) 53%, rgba(255,255,255,0) 66%) 100% 0 / 320% 100% no-repeat; }
.mcb-page { left: 26%; top: 4%; width: 48%; height: auto; opacity: 0; filter: drop-shadow(0 8px 10px rgba(0,0,0,.32)); }
.mcb-motes { inset: 0; }
.mcb-mote { position: absolute; display: block; left: 50%; top: 46%; width: var(--s); height: var(--s); margin: calc(var(--s) / -2) 0 0 calc(var(--s) / -2); border-radius: 50%; opacity: 0;
  background: radial-gradient(circle, rgba(255,255,255,.98) 0, rgba(var(--mcb-c),.9) 34%, rgba(var(--mcb-c),0) 70%); }
.mcb-mote.is-petal { width: calc(var(--s) * 1.5); border-radius: 80% 0 80% 0; background: linear-gradient(135deg, rgba(255,255,255,.95), rgba(var(--mcb-c),.85)); }
.mcb-flash { inset: 0; opacity: 0; mix-blend-mode: screen; background: radial-gradient(circle at 50% 55%, rgba(255,255,255,.95) 0, rgba(var(--mcb-rgb),.55) 24%, rgba(var(--mcb-rgb),0) 62%); }
.meguru-chosen-binding.is-worn .mcb-flash { background: radial-gradient(circle at 50% 55%, rgba(255,250,236,.6) 0, rgba(var(--mcb-rgb),.3) 22%, rgba(var(--mcb-rgb),0) 56%); }
.mcb-dark { inset: 0; background: #000; }
.mcb-backdrop { inset: -30px; background: var(--mcb-backdrop) 50% / cover no-repeat; filter: blur(26px) brightness(.6); opacity: 0; transition: opacity 700ms ease-in-out; }
.meguru-chosen-binding.is-lit .mcb-backdrop { opacity: 1; transition-duration: 800ms; }
html.motion-reduced .mcb-backdrop { transition: none; }
.meguru-chosen-binding .mcb-video { position: absolute; z-index: 1; inset: 0; display: block; width: 100%; height: 100%; object-fit: contain; object-position: 50% 50%; opacity: 1; background: transparent; }
`
    document.head.appendChild(style)
  }

  // 秒で書いたキーフレームを、演出全体（EFFECT_MS）の中の位置に直して動かす。
  // Web Animations API で動かすので、サイトの「動きを減らす」用の CSS（animation を止める指定）に消されない。
  function play(el, frames, extra = {}) {
    if (!el || typeof el.animate !== 'function') return null
    const keyframes = frames.map(({ at, ...rest }) => ({ ...rest, offset: Math.min(1, Math.max(0, (at * 1000) / EFFECT_MS)) }))
    try { return el.animate(keyframes, { duration: EFFECT_MS, fill: 'both', easing: 'linear', ...extra }) } catch { return null }
  }

  // 演出に切り替えたとき、使わない <video> の読み込みを止める（スマホで重い映像を無駄に読まない）。
  // あとで apply() を呼べば、映像の入れ物を作り直して読み込む。
  function release(video) {
    if (!video) return
    try { video.pause() } catch { /* 止まっていれば何もしない */ }
    video.querySelectorAll('source').forEach((source) => source.remove())
    video.removeAttribute('src')
    try { video.load() } catch { /* 読み込みが始まっていなければ何もしない */ }
  }

  const GOLD = '255,214,120'
  const active = new WeakMap()

  // ── 選んだ本の映像 ──
  // 先に読み込んでおいた映像（本の id → <video>）。流すときに一度だけ使う
  const prepared = new Map()
  // 映像がこの時間で始まらなければ、絵で描く演出に切り替える。途中で止まったままなら、先へ進む
  const START_LIMIT_MS = 8000
  const STALL_LIMIT_MS = 10000
  const WATCH_MS = 100
  // 12本の映像は、始めの約0.8秒で明るくなり、終わりの約0.85秒で暗くなる。上下のぼかした背景も同じ速さで変える
  const CHOSEN_LIGHT_AFTER = 0.05
  const CHOSEN_DARK_BEFORE_END = 1

  function createChosenVideo(book) {
    const video = document.createElement('video')
    for (const name of ['playsinline', 'webkit-playsinline', 'disablepictureinpicture', 'disableremoteplayback']) video.setAttribute(name, '')
    video.className = 'mcb-video'
    video.preload = 'auto'
    video.tabIndex = -1
    video.setAttribute('aria-label', '学びのページを本に綴じて閉じる動画')
    video.setAttribute('data-inline-story-video', 'true')
    // アプリの中のブラウザでは、映像の音を消して、この音声を別に鳴らす（inline-video.js）
    video.setAttribute('data-inline-audio', book.audio)
    video.src = book.video
    return video
  }

  // まもなく流す映像を、先に読み込んでおく（「与える」ボタンが出たときや、本の姿を選んだとき）
  function prepareChosen(book = chosenBook()) {
    if (!book || prepared.has(book.id)) return
    for (const video of prepared.values()) release(video)
    prepared.clear()
    const video = createChosenVideo(book)
    try { video.load() } catch { /* 流すときに読み込む */ }
    prepared.set(book.id, video)
    new Image().src = book.backdrop
  }

  // container の中に、選んだ本の映像を重ねて流す。返り値の unmute() で、途中から音を出せる（画面にふれたときなど）。
  //   押した操作の中で呼ぶこと（iPhone で音を出すため）。映像を流せないときは、絵で描く演出（playDrawn）に替わる。
  function playChosen({ container, book = chosenBook(), clean = isClean(), muted = false, onEnd = () => {} } = {}) {
    if (!container || !book) return null
    active.get(container)?.stop()
    injectStyles()
    const ready = prepared.get(book.id)
    prepared.delete(book.id)
    const video = ready && !ready.error ? ready : createChosenVideo(book)
    const layer = document.createElement('div')
    layer.className = 'meguru-chosen-binding is-video'
    layer.dataset.book = book.id
    layer.style.setProperty('--mcb-backdrop', `url("${book.backdrop}")`)
    layer.innerHTML = '<span class="mcb-backdrop" aria-hidden="true"></span>'
    layer.append(video)
    container.appendChild(layer)

    let drawn = null
    let finished = false
    let mutedBySystem = false
    let lastTime = 0
    let waited = 0
    let watchTimer = 0

    function closeVideo() {
      window.clearInterval(watchTimer)
      document.removeEventListener('visibilitychange', resumeOnReturn)
      video.removeEventListener('ended', finish)
      video.removeEventListener('error', fail)
      try { video.pause() } catch { /* 止まっていれば何もしない */ }
    }
    function finish() {
      if (finished) return
      finished = true
      closeVideo()
      try { onEnd() } catch (error) { console.error(error) }
    }
    // 始まる前に止まったら絵で描く演出へ、途中で止まったらそのまま先へ進む
    function fail() {
      if (finished || drawn) return
      if (video.currentTime > 0.5) { finish(); return }
      closeVideo()
      release(video)
      layer.remove()
      drawn = playDrawn({ container, book, clean, muted, onEnd: finish })
      if (!drawn) finish()
    }
    function start() {
      const attempt = video.play()
      if (!attempt?.catch) return
      attempt.catch(() => {
        if (finished || drawn || !layer.isConnected) return
        if (video.error || video.muted) { fail(); return }
        // 音つきで始められない環境では、音を消して映像だけ流す（画面にふれると音が出る）
        video.muted = true
        mutedBySystem = true
        const quiet = video.play()
        if (quiet?.catch) quiet.catch(() => { if (layer.isConnected) fail() })
      })
    }
    // 別のアプリやタブへ移って映像が止められたときは、戻ってきたら続きから流す
    function resumeOnReturn() {
      if (!document.hidden && !finished && !drawn && video.paused && !video.ended) start()
    }
    function watch() {
      // 画面を見ていない間と、読み込み画面が出ている間は数えない
      if (document.hidden || document.documentElement.classList.contains('meguru-content-waiting')) return
      const time = Number(video.currentTime) || 0
      const duration = Number(video.duration) || 0
      layer.classList.toggle('is-lit', time >= CHOSEN_LIGHT_AFTER && !(duration > 0 && (video.ended || duration - time < CHOSEN_DARK_BEFORE_END)))
      waited = time > lastTime ? 0 : waited + WATCH_MS
      lastTime = time
      if (waited >= (time > 0 ? STALL_LIMIT_MS : START_LIMIT_MS)) fail()
    }

    video.muted = Boolean(muted)
    video.addEventListener('ended', finish)
    video.addEventListener('error', fail)
    document.addEventListener('visibilitychange', resumeOnReturn)
    watchTimer = window.setInterval(watch, WATCH_MS)
    if (video.currentTime > 0) { try { video.currentTime = 0 } catch { /* 最初から始まる */ } }

    const controller = {
      get layer() { return drawn ? drawn.layer : layer },
      book,
      get mutedBySystem() { return drawn ? drawn.mutedBySystem : mutedBySystem },
      unmute() {
        if (drawn) { drawn.unmute(); return }
        if (finished) return
        mutedBySystem = false
        video.muted = false
        const attempt = video.play()
        if (attempt?.catch) attempt.catch(() => {
          if (finished || drawn || !layer.isConnected) return
          video.muted = true
          video.play().catch(() => {})
        })
      },
      stop() {
        finished = true
        closeVideo()
        drawn?.stop()
        release(video)
        layer.remove()
        if (active.get(container) === controller) active.delete(container)
      },
    }
    active.set(container, controller)
    start()
    return controller
  }

  // 映像を流せないときの代わり：選んだ本の絵で、ページを綴じる演出を描く。
  //   音はドラゴンの本の映像と同じ音（いったん無音で始めた場合も、経過時間に合わせて途中から鳴らす）。
  function playDrawn({ container, book, clean, muted, onEnd }) {
    injectStyles()
    const reduced = document.documentElement.classList.contains('motion-reduced')
    const cover = clean ? book.cover : book.wornCover
    const layer = document.createElement('div')
    layer.className = `meguru-chosen-binding ${clean ? 'is-clean' : 'is-worn'}`
    layer.setAttribute('aria-hidden', 'true')
    layer.dataset.book = book.id
    layer.style.setProperty('--mcb-rgb', book.rgb)
    layer.style.setProperty('--mcb-garden', `url("${SITE_ROOT}echo-books/binding-garden.webp")`)
    layer.style.setProperty('--mcb-cover', `url("${cover}")`)
    const moteCount = reduced ? 0 : clean ? 22 : 10
    let motes = ''
    for (let i = 0; i < moteCount; i += 1) {
      const color = i % 3 === 0 ? GOLD : book.rgb
      const size = 7 + Math.round(Math.random() * (i % 4 === 0 ? 10 : 6))
      motes += `<i class="mcb-mote${i % 5 === 2 ? ' is-petal' : ''}" style="--s:${size}px;--mcb-c:${color}"></i>`
    }
    layer.innerHTML = `
      <span class="mcb-garden"></span><span class="mcb-veil"></span>
      <span class="mcb-stage">
        <span class="mcb-ground"></span><span class="mcb-halo"></span>
        <img class="mcb-book" src="${cover}" alt="" width="640" height="736" decoding="async">
        <span class="mcb-shine"></span>
        <img class="mcb-page" src="${SITE_ROOT}meguru/scene3/assets/learning-page.webp" alt="" width="600" height="800" decoding="async">
        <span class="mcb-motes">${motes}</span>
      </span>
      <span class="mcb-flash"></span><span class="mcb-dark"></span>`
    container.appendChild(layer)
    const $ = (selector) => layer.querySelector(selector)
    const animations = []
    const add = (animation) => { if (animation) animations.push(animation) }
    const glow = clean ? 1 : 0.55

    // 暗転から明るくなり（0.55〜1.3秒）、終わりにまた暗くなる（9.4〜10.3秒）
    add(play($('.mcb-dark'), [{ at: 0, opacity: 1 }, { at: 0.55, opacity: 1, easing: 'ease-out' }, { at: 1.35, opacity: 0 }, { at: 9.4, opacity: 0, easing: 'ease-in' }, { at: 10.3, opacity: 1 }]))
    if (!reduced) add(play($('.mcb-garden'), [{ at: 0, transform: 'scale(1.06)' }, { at: 10.4, transform: 'scale(1)' }]))
    // 本：芝生の上にそっと現れ、ページが入った瞬間（5.85秒）にふくらんで光る
    const bookShadow = 'drop-shadow(0 16px 16px rgba(0,0,0,.4))'
    const bookGlow = (alpha, blur) => `drop-shadow(0 0 ${blur}px rgba(${book.rgb},${(alpha * glow).toFixed(2)})) ${bookShadow}`
    add(play($('.mcb-book'), reduced ? [
      { at: 0, opacity: 0, filter: bookGlow(0, 1) }, { at: 0.55, opacity: 0 }, { at: 1.35, opacity: 1 },
      { at: 4.2, filter: bookGlow(0, 1) }, { at: 5.85, filter: bookGlow(0.9, 26) }, { at: 8.6, filter: bookGlow(0.35, 14) }, { at: 10.4, opacity: 1, filter: bookGlow(0.35, 14) },
    ] : [
      { at: 0, opacity: 0, transform: 'translateY(14px) scale(.97)', filter: bookGlow(0, 1) },
      { at: 0.55, opacity: 0, transform: 'translateY(14px) scale(.97)', easing: 'cubic-bezier(.2,.7,.2,1)' },
      { at: 1.6, opacity: 1, transform: 'translateY(0) scale(1)' },
      { at: 3.25, transform: 'translateY(0) scale(1)', filter: bookGlow(0, 1) },
      { at: 4.25, filter: bookGlow(0.35, 12) },
      { at: 5.75, transform: 'translateY(0) scale(1)', filter: bookGlow(0.55, 16), easing: 'cubic-bezier(.2,.9,.3,1.4)' },
      { at: 6.05, transform: 'translateY(-4px) scale(1.075)', filter: bookGlow(1, 32), easing: 'ease-out' },
      { at: 6.7, transform: 'translateY(0) scale(1)', filter: bookGlow(0.6, 20) },
      { at: 7.25, filter: bookGlow(0.45, 16) }, { at: 8.0, filter: bookGlow(0.7, 22) }, { at: 8.6, filter: bookGlow(0.4, 16) },
      { at: 10.4, opacity: 1, transform: 'translateY(0) scale(1)', filter: bookGlow(0.3, 12) },
    ]))
    add(play($('.mcb-ground'), [{ at: 0, opacity: 0 }, { at: 0.55, opacity: 0 }, { at: 1.6, opacity: 1 }, { at: 10.4, opacity: 1 }]))
    // 本のうしろの光
    add(play($('.mcb-halo'), [
      { at: 0, opacity: 0, transform: 'scale(.82)' }, { at: 1.35, opacity: 0.18, transform: 'scale(.86)' },
      { at: 3.25, opacity: 0.25 }, { at: 4.25, opacity: 0.5, transform: 'scale(.92)' },
      { at: 5.8, opacity: 0.62, transform: 'scale(.95)', easing: 'ease-out' }, { at: 6.05, opacity: 1, transform: 'scale(1.08)' },
      { at: 7.0, opacity: 0.55, transform: 'scale(1)' }, { at: 8.0, opacity: 0.75 }, { at: 9.2, opacity: 0.45 }, { at: 10.4, opacity: 0.35, transform: 'scale(1)' },
    ]))
    // 学びのページ：上からふわりと舞い降り（1.2〜3.2秒）、光ってから（〜4.2秒）、本の中へ吸い込まれる（〜5.8秒）
    const pageGlow = (alpha, blur) => `drop-shadow(0 0 ${blur}px rgba(255,236,180,${alpha})) drop-shadow(0 8px 10px rgba(0,0,0,.3))`
    add(play($('.mcb-page'), reduced ? [
      { at: 0, opacity: 0, transform: 'translateY(-46%)', filter: pageGlow(0, 1) }, { at: 1.2, opacity: 0 }, { at: 2.0, opacity: 1 },
      { at: 3.25, filter: pageGlow(0, 1) }, { at: 4.2, opacity: 1, filter: pageGlow(0.9, 18) }, { at: 5.6, opacity: 0, transform: 'translateY(-46%)' }, { at: 10.4, opacity: 0, transform: 'translateY(-46%)' },
    ] : [
      { at: 0, opacity: 0, transform: 'translate(-8%, -170%) rotate(-10deg)', filter: pageGlow(0, 1) },
      { at: 1.2, opacity: 0, transform: 'translate(-8%, -170%) rotate(-10deg)', easing: 'ease-out' },
      { at: 1.7, opacity: 1, transform: 'translate(-4%, -150%) rotate(-6deg)', easing: 'ease-in-out' },
      { at: 2.45, transform: 'translate(7%, -110%) rotate(5deg)', easing: 'ease-in-out' },
      { at: 3.2, transform: 'translate(0, -64%) rotate(-1.5deg)', filter: pageGlow(0.2, 6), easing: 'ease-in-out' },
      { at: 3.75, transform: 'translate(0, -70%) rotate(0deg)', filter: pageGlow(0.9, 20), easing: 'ease-in-out' },
      { at: 4.25, opacity: 1, transform: 'translate(0, -66%) rotate(0deg) scale(1)', filter: pageGlow(1, 24), easing: 'cubic-bezier(.5,0,.75,0)' },
      { at: 5.8, opacity: 0, transform: 'translate(0, 12%) rotate(0deg) scale(.5)', filter: pageGlow(1, 30) },
      { at: 10.4, opacity: 0, transform: 'translate(0, 12%) rotate(0deg) scale(.5)', filter: pageGlow(1, 30) },
    ]))
    // 表紙をなでる光（ページが入る直前と、ふたたび音がふくらむところ）
    add(play($('.mcb-shine'), [
      { at: 0, opacity: 0, backgroundPosition: '100% 0' }, { at: 4.4, opacity: 0, backgroundPosition: '100% 0' },
      { at: 4.7, opacity: 0.85 * glow }, { at: 5.7, opacity: 0, backgroundPosition: '0% 0' },
      { at: 7.25, opacity: 0, backgroundPosition: '100% 0' }, { at: 7.6, opacity: 0.9 * glow }, { at: 8.6, opacity: 0, backgroundPosition: '0% 0' },
      { at: 10.4, opacity: 0, backgroundPosition: '0% 0' },
    ]))
    // ページが入った瞬間の光
    add(play($('.mcb-flash'), [
      { at: 0, opacity: 0 }, { at: 5.8, opacity: 0, easing: 'ease-out' }, { at: 6.0, opacity: reduced ? 0.5 : 0.92 }, { at: 6.9, opacity: 0 }, { at: 10.4, opacity: 0 },
    ]))
    // 本からあふれる光の粒（本の地の色と金色）
    const stageWidth = $('.mcb-stage').getBoundingClientRect().width || 300
    layer.querySelectorAll('.mcb-mote').forEach((mote, index) => {
      const angle = (index / moteCount) * Math.PI * 2 + Math.random() * 0.5
      const distance = stageWidth * (0.32 + Math.random() * 0.4)
      const dx = (Math.cos(angle) * distance).toFixed(1)
      const dy = (Math.sin(angle) * distance * 0.75 - stageWidth * (0.12 + Math.random() * 0.18)).toFixed(1)
      const start = 5.9 + (index % 7) * 0.12 + Math.random() * 0.35
      const end = Math.min(9.3, start + 1.9 + Math.random() * 1.0)
      const spin = Math.round((Math.random() - 0.5) * 300)
      const from = 'translate(0px, 0px) scale(.4) rotate(0deg)'
      const to = `translate(${dx}px, ${dy}px) scale(1) rotate(${spin}deg)`
      add(play(mote, [
        { at: 0, opacity: 0, transform: from },
        { at: start, opacity: 0, transform: from, easing: 'cubic-bezier(.15,.7,.3,1)' },
        { at: start + 0.18, opacity: 1 },
        { at: end, opacity: 0, transform: to },
        { at: 10.4, opacity: 0, transform: to },
      ]))
    })

    // 音：映像と同じ音を、演出の経過時間に合わせて鳴らす
    const audio = new Audio(media(clean).audio)
    audio.preload = 'auto'
    audio.muted = Boolean(muted)
    let finished = false
    let mutedBySystem = false
    const startedAt = performance.now()
    const elapsed = () => Math.max(0, performance.now() - startedAt) / 1000
    const attempt = muted ? null : audio.play()
    if (attempt?.catch) attempt.catch(() => { mutedBySystem = true })
    const endTimer = window.setTimeout(() => finish(), EFFECT_MS + 60)
    function finish() {
      if (finished) return
      finished = true
      window.clearTimeout(endTimer)
      try { audio.pause() } catch { /* 止まっていれば何もしない */ }
      try { onEnd() } catch (error) { console.error(error) }
    }
    return {
      layer,
      get mutedBySystem() { return mutedBySystem },
      unmute() {
        if (finished) return
        mutedBySystem = false
        audio.muted = false
        const at = elapsed()
        if (at >= 9.9) return
        try { audio.currentTime = at } catch { /* 頭から鳴らす */ }
        audio.play().catch(() => {})
      },
      stop() {
        finished = true
        window.clearTimeout(endTimer)
        try { audio.pause() } catch { /* 止まっていれば何もしない */ }
        animations.forEach((animation) => { try { animation.cancel() } catch { /* 何もしない */ } })
        layer.remove()
      },
    }
  }

  window.MeguruBookClose = Object.freeze({ CLEAN_MIN, vitality, isClean, media, apply, release, chosenBook, bookById, prepareChosen, playChosen })
})()
