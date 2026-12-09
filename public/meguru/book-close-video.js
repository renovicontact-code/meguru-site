// 本を閉じる映像（動画で学んだあと、学びのページを本に綴じる映像）を、エコーの生命力で選ぶ。
//   生命力51以上：きれいな本の映像（scene3/assets/book-close-clean.*）
//   生命力50以下：これまでの映像（scene3/assets/book-close.*）
// 生命力は、孵化する前はドラゴンのエコー（dragonVitality）、孵化したあとは今のエコー（financialEchoVitality）。
// どちらの映像も真っ黒な画面から始まる。読み込み中に絵（ポスター）を出さず、黒い画面のまま始めて、
// スマホで映像の上下に出す背景（ぼかした絵）も、映像が明るくなるのに合わせて出し、終わりの暗転に合わせて消す。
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

  window.MeguruBookClose = Object.freeze({ CLEAN_MIN, vitality, isClean, media, apply })
})()
