// 動画を canvas に映す。時計と、描く広さと、字幕の出入りを受けもつ（1 コマずつ動くので、React の描きなおしには通さない）。
import { filmLetters } from './load'
import type { Film, FilmView } from './types'

/** canvas の点の数の上限。iPhone の記憶をとりすぎないように */
const MOST_DOTS = 2.6e6
/** 1 コマで進めるのは、ここまで（秒）。ほかの画面へ行って戻ったときに、話が飛ばないように */
const LONGEST_FRAME = 0.1
/** これより遅いコマ（秒）が、これだけつづいたら、絵を少しずつ、あらくする（点の細かさは COARSEST 倍まで）。力の弱い端末でも、なめらかに動くように */
const SLOW_FRAME = 0.045, SLOW_FRAMES = 10, COARSEST = 1.4

type Options = {
  canvas: HTMLCanvasElement
  /** 字幕やボタンに隠れない、あいているところ */
  stage: HTMLElement
  /** 字幕を、手順の順にならべた箱 */
  captions: HTMLElement
  film: Film
  from: number
  /** 動かさずに、手順ごとの 1 枚を見せる */
  still: boolean
  onStep: (step: number) => void
  onEnd: () => void
}

export type FilmScreen = {
  /** その手順へ飛んで、そこから見せる */
  go: (step: number) => void
  play: () => void
  pause: () => void
  close: () => void
}

export function openScreen({ canvas, stage, captions, film, from, still, onStep, onEnd }: Options): FilmScreen {
  const ctx = canvas.getContext('2d', { alpha: false })
  const lines = Array.from(captions.children) as HTMLElement[]
  let view: FilmView | null = null
  let t = 0
  let at = -1
  let frame = 0
  let before = -1
  let slow = 0
  let finest = 3

  /** 字幕の濃さ。次の手順の直前に消え、次の手順といっしょに現れる（いちばんはじめだけは、もう出ている）。止めているあいだは、いつでも読める */
  const level = (index: number) => {
    if (index !== at) return 0
    if (!frame) return 1
    const until = film.steps[index + 1]?.from ?? Infinity
    return Math.max(0, Math.min(1, index ? (t - film.steps[index].from) / 0.35 : 1, (until - t) / 0.2))
  }
  const paint = () => {
    let now = 0
    while (film.steps[now + 1]?.from <= t + 1e-4) now++
    if (now !== at) {
      at = now
      onStep(at)
    }
    if (ctx && view) film.draw(ctx, t, view)
    lines.forEach((line, index) => {
      const shown = level(index)
      line.style.visibility = shown ? 'visible' : 'hidden'
      line.style.opacity = String(shown)
      line.style.translate = `0 ${(1 - shown) * 8}px`
    })
  }
  const measure = () => {
    const whole = canvas.getBoundingClientRect(), free = stage.getBoundingClientRect()
    if (!whole.width || !whole.height) return
    const scale = Math.min(window.devicePixelRatio || 1, finest, Math.sqrt(MOST_DOTS / (whole.width * whole.height)))
    const width = Math.round(whole.width * scale), height = Math.round(whole.height * scale)
    // 大きさを入れなおすと、絵が消える。変わったときだけにして、すぐ描きなおす
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height })
    view = { width: whole.width, height: whole.height, scale, stage: { x: free.x - whole.x, y: free.y - whole.y, width: free.width, height: free.height } }
    paint()
  }

  const tick = (now: number) => {
    frame = requestAnimationFrame(tick)
    if (before >= 0) {
      const passed = Math.max(0, (now - before) / 1000)
      t += Math.min(LONGEST_FRAME, passed)
      slow = Math.max(0, slow + (passed > SLOW_FRAME ? 1 : -1))
      if (slow > SLOW_FRAMES && view && view.scale > COARSEST) {
        slow = 0
        finest = Math.max(COARSEST, view.scale * 0.7)
        measure()
      }
    }
    before = now
    if (t >= film.duration) {
      t = film.duration
      stop()
      onEnd()
    }
    paint()
  }
  const stop = () => {
    cancelAnimationFrame(frame)
    frame = 0
    before = -1
  }
  const play = () => { if (!frame && !still) frame = requestAnimationFrame(tick) }

  const size = new ResizeObserver(measure)
  size.observe(canvas)
  size.observe(stage)
  let open = true
  void filmLetters().then(() => { if (open) paint() })

  const go = (step: number) => {
    t = film.steps[step][still ? 'still' : 'from']
    play()
    paint()
  }
  t = film.steps[from][still ? 'still' : 'from']
  play()
  measure()

  return {
    go,
    play,
    pause: () => { stop(); paint() },
    close: () => {
      open = false
      stop()
      size.disconnect()
      // Safari は、しまった canvas の記憶も、しばらく持ちつづける。小さくして、すぐに返す
      canvas.width = canvas.height = 0
    },
  }
}
