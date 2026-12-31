// はじめのドラゴンが旅立っていく映像（シーン8。以前の記録でシーン7から見る場合も同じ映像）。
// 縦長の画面用（1:2）と横長の画面用（16:9）を別々に作ってあるので、いまの画面の形で選ぶ。
// 見せ方（画面いっぱい・切り落とす上限・余白）は farewell-film.css。作り方は tools/farewell-film/README.md。
(() => {
  'use strict'

  const HOME = new URL('./scene8/assets/', document.currentScript.src).href
  const FILMS = Object.freeze({
    tall: Object.freeze({ ratio: 1 / 2, width: 720, height: 1440 }),
    wide: Object.freeze({ ratio: 16 / 9, width: 1280, height: 720 }),
  })
  // 縦長と横長のどちらを使っても、見える広さが同じになる画面の形（√(1/2 × 16/9)）
  const EVEN = Math.sqrt(FILMS.tall.ratio * FILMS.wide.ratio)

  function shapeOfScreen() {
    const width = window.innerWidth || 1
    const height = window.innerHeight || 1
    return width / height < EVEN ? 'tall' : 'wide'
  }

  // overlay の中の <video> と最初のコマの画像に、画面の形に合う映像を入れる
  function create({ overlay, video, poster, ambient }) {
    let shape = ''
    let started = false

    function use(next) {
      if (shape === next) return
      shape = next
      const film = FILMS[shape]
      const file = `${HOME}farewell-${shape}`
      overlay.dataset.film = shape
      if (poster) {
        poster.width = film.width
        poster.height = film.height
        poster.src = `${file}.webp`
      }
      if (ambient) {
        ambient.width = shape === 'tall' ? 54 : 96
        ambient.height = shape === 'tall' ? 96 : 54
      }
      // MP4（H.264）は、どのスマホでも専用の回路でなめらかに再生できる。使えない環境だけ WebM で流す。
      // <source> を並べず src に入れる（読み込めなかったことが、すぐに分かる）
      video.src = `${file}.${video.canPlayType('video/mp4; codecs="avc1.640032, mp4a.40.2"') ? 'mp4' : 'webm'}`
    }

    video.addEventListener('playing', () => { started = true })
    use(shapeOfScreen())
    if (ambient) window.MeguruVideoAmbient?.attach(video, ambient)

    return Object.freeze({
      // 再生を始める直前に呼ぶ。読み込んだあとに画面の向きが変わっていたら、合うほうへ入れ替える
      fit() { if (!started) use(shapeOfScreen()) },
      // 物語が映像に近づいたら呼ぶ。それまでは、場面の絵の読み込みを先にするため、映像は読み込まない
      warm() { if (video.preload !== 'auto') video.preload = 'auto' },
    })
  }

  window.MeguruFarewellFilm = Object.freeze({ create })
})()
