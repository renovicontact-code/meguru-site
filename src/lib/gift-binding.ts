// トップページでエコーに学びのページを与えたとき、本にページを綴じる映像を画面いっぱいに流す。
// 動画会員サイト（public/video-learning/video-site-ui.js の playGiftBinding）と同じ映像・同じ見せ方：
// 本の姿を選んだあとは選んだ本の映像、選ぶ前はエコーの生命力で選ぶ（public/meguru/book-close-video.js）。

type ChosenBook = { id: string }
type BindingEffect = { readonly mutedBySystem: boolean; unmute: () => void; stop: () => void }
type BookCloseApi = {
  isClean: () => boolean
  chosenBook: () => ChosenBook | null
  prepareChosen: () => void
  apply: (video: HTMLVideoElement, options: { clean: boolean; container: HTMLElement }) => { audio: string }
  media: (clean: boolean) => { audio: string }
  playChosen: (options: { container: HTMLElement; book: ChosenBook; clean: boolean; muted: boolean; onEnd: () => void }) => BindingEffect | null
}

declare global {
  interface Window { MeguruBookClose?: BookCloseApi }
}

// 映像がまったく始まらないときは、この時間で先へ進む
const START_LIMIT_MS = 15000

/** 「まとめて与える」が押せるようになったら、選んだ本の映像を先に読み込んでおく */
export function prepareGiftBinding() {
  try { window.MeguruBookClose?.prepareChosen() } catch { /* 流すときに読み込む */ }
}

/** 映像を流す。押した操作の中で呼ぶこと（iPhone で音を出すため）。終わったとき・流せないときに onEnd を一度だけ呼ぶ */
export function playGiftBinding({ soundOn, onEnd }: { soundOn: boolean; onEnd: () => void }) {
  const api = window.MeguruBookClose
  if (!api) {
    onEnd()
    return
  }
  const overlay = document.createElement('div')
  overlay.className = 'gift-binding'
  overlay.tabIndex = -1
  overlay.setAttribute('role', 'dialog')
  overlay.setAttribute('aria-modal', 'true')
  overlay.setAttribute('aria-label', '学びのページを本に綴じる映像')
  document.body.appendChild(overlay)
  let startTimer = 0
  let left = false
  let effect: BindingEffect | null = null
  const leave = () => {
    if (left) return
    left = true
    window.clearTimeout(startTimer)
    onEnd()
    // 映像の終わりの黒い画面から、すみかへゆっくり戻る
    overlay.classList.add('is-leaving')
    window.setTimeout(() => {
      effect?.stop()
      overlay.remove()
    }, 560)
  }
  const book = api.chosenBook()
  if (book) {
    effect = api.playChosen({ container: overlay, book, clean: api.isClean(), muted: !soundOn, onEnd: leave })
    if (!effect) {
      leave()
      return
    }
    overlay.addEventListener('pointerup', () => { if (effect?.mutedBySystem) effect.unmute() })
  } else {
    const clean = api.isClean()
    const video = document.createElement('video')
    video.className = 'gift-binding-video'
    for (const name of ['playsinline', 'disablepictureinpicture', 'disableremoteplayback']) video.setAttribute(name, '')
    video.preload = 'auto'
    video.tabIndex = -1
    video.setAttribute('aria-label', '学びのページを本に綴じて閉じる動画')
    video.setAttribute('data-inline-story-video', 'true')
    // アプリの中のブラウザでは、映像の音を消して、この音声を別に鳴らす（inline-video.js）
    video.setAttribute('data-inline-audio', api.media(clean).audio)
    overlay.append(video)
    api.apply(video, { clean, container: overlay })
    video.muted = !soundOn
    video.addEventListener('ended', leave)
    video.addEventListener('error', leave)
    video.querySelector('source:last-of-type')?.addEventListener('error', leave)
    video.play().catch(() => {
      if (video.muted) {
        leave()
        return
      }
      // 音つきで始められない環境では、音を消して映像だけ流す
      video.muted = true
      video.play().catch(leave)
    })
    startTimer = window.setTimeout(() => { if (!(video.currentTime > 0)) leave() }, START_LIMIT_MS)
  }
  overlay.focus({ preventScroll: true })
  window.requestAnimationFrame(() => overlay.classList.add('is-open'))
}
