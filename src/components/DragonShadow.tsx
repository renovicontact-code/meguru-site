import { useCallback, useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { createDragonShadowPainter, dragonShadowDue, DRAGON_SHADOW_SECONDS, DRAGON_SHADOW_STILL, DRAGON_SHADOW_TEST, loadDragonShadowArt, rememberDragonShadow } from '../lib/dragon-shadow'
import type { DragonShadowArt, DragonShadowPainter } from '../lib/dragon-shadow'
import { companionStand, sanctuaryArtRect } from '../lib/sanctuary-cover'
import { playDragonShadowSound } from '../lib/sound'
import './DragonShadow.css'

// 竜の影（src/lib/dragon-shadow.ts）を、トップページの庭に流す。
// 竜を見送った日と同じ日付に、1年に1度だけ。庭がほんとうに見えているときに、少し待ってから、だまって通りすぎる。
// 芝生の上の相棒と亀も、影が通るあいだだけ暗くなる。「動きを減らす」の設定では、動かない影が、すっとあらわれて消える。

// 相棒と亀の背の高さ（m）と、影の中での暗さ
const COMPANION_TALL = 0.8
const TURTLE_TALL = 0.11
const COMPANION_SHADE = 0.42
const STILL_SECONDS = 3.4

type Run = 'yearly' | 'test'

export default function DragonShadow({ reduced, paused, stir, soundOn, decoration, companion }: {
  reduced: boolean
  /** 庭が見えていない（スリープモード・オープニング・メニューなど） */
  paused: boolean
  /** 相棒にふれるたびに変わる値。変わったら、そこから待ちなおす */
  stir: string
  soundOn: boolean
  /** 庭に重ねている飾りの絵 */
  decoration: readonly string[] | null
  /** 相棒がのっているところ */
  companion: RefObject<HTMLElement | null>
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [run, setRun] = useState<Run | null>(null)
  const live = useRef({ reduced, paused, soundOn, decoration })
  useEffect(() => { live.current = { reduced, paused, soundOn, decoration } })

  // 影の絵は、待っているあいだに読みこんでおき、流しおわったら手ばなす。何度も読みこめないときは、この画面ではあきらめる
  const prepared = useRef<{ key: string; ready: boolean; art: Promise<DragonShadowArt> } | null>(null)
  const failures = useRef(0)
  const prepare = useCallback(() => {
    const pictures = live.current.decoration ?? []
    const key = pictures.join('|')
    if (prepared.current?.key === key) return prepared.current
    const next = { key, ready: false, art: loadDragonShadowArt(pictures) }
    next.art.then(() => { next.ready = true }, () => {
      failures.current += 1
      if (prepared.current === next) prepared.current = null
    })
    prepared.current = next
    return next
  }, [])

  // 今日がその日なら、庭が見えてから少し待って流す。1秒ごとに庭を見て、見えているあいだだけ数える。
  // 待っているあいだに何かがおおったら（設定・チャットなど）、また見えたところから。相棒にふれたら、ふれたところから、数えなおす
  const day = useRef(new Date(0))
  useEffect(() => {
    if (run || paused) return
    let timer = 0
    let rest = 0
    const quiet = () => 6000 + Math.random() * 8000
    const look = () => {
      const today = new Date()
      if (!dragonShadowDue(today) || failures.current > 2) return
      rest = gardenInSight() ? rest - 1000 : quiet()
      if (rest > 0 || !prepare().ready) timer = window.setTimeout(look, 1000)
      else { day.current = today; setRun('yearly') }
    }
    const start = () => {
      window.clearTimeout(timer)
      if (document.visibilityState !== 'visible' || !dragonShadowDue()) return
      prepare()
      rest = quiet()
      timer = window.setTimeout(look, 1000)
    }
    start()
    document.addEventListener('visibilitychange', start)
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', start) }
  }, [paused, run, stir, prepare])

  useEffect(() => {
    const start = () => setRun((now) => now ?? 'test')
    window.addEventListener(DRAGON_SHADOW_TEST, start)
    return () => window.removeEventListener(DRAGON_SHADOW_TEST, start)
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!run || !canvas) return
    let frame = 0
    let timer = 0
    let over = false
    // 暗くするのは相棒と亀の絵だけ（名前の札は、暗くしない）
    const stage = companion.current?.querySelector<HTMLElement>('.habitat-echo-stage')
    const turtle = canvas.parentElement?.querySelector<HTMLElement>('.garden-turtle-body')
    const dim = (element: HTMLElement | null | undefined, value: number) => {
      if (element) element.style.filter = value > 0.004 ? `brightness(${(1 - COMPANION_SHADE * value).toFixed(3)})` : ''
    }
    const shade = ({ painter, at }: { painter: DragonShadowPainter; at: readonly [x: number, feet: number] }, t: number, seen = 1) => {
      dim(stage, painter.cover(t, ...at, COMPANION_TALL) * seen)
      // 亀の足もとの、庭の絵の上での場所（GardenTurtle.tsx）。画面の大きさが変わると、亀の場所も変わる
      const [x, y] = (turtle?.dataset.ground ?? '').split(' ').map(Number)
      if (y) dim(turtle, painter.cover(t, x, y, TURTLE_TALL) * seen)
    }
    const bright = () => { dim(stage, 0); dim(turtle, 0) }
    const finish = () => { if (over) return; over = true; bright(); prepared.current = null; setRun(null) }
    void prepare().art.then((art) => {
      if (over) return
      const still = live.current.reduced
      const seconds = still ? STILL_SECONDS : DRAGON_SHADOW_SECONDS
      // 庭の絵は、画面ではなくページの枠に合わせて置かれている（低い画面では、枠のほうが高い）。大きさが変わったら合わせなおす
      let scene: { width: number; height: number; painter: DragonShadowPainter; at: readonly [x: number, feet: number] } | null = null
      const fit = () => {
        const { clientWidth: width, clientHeight: height } = canvas.parentElement ?? document.documentElement
        if (scene?.width === width && scene.height === height) return scene
        const painter = createDragonShadowPainter(canvas, art, width, height)
        if (!painter) return null
        for (const side of ['left', 'top', 'width', 'height'] as const) canvas.style[side] = `${painter.box[side]}px`
        if (still) painter.draw(DRAGON_SHADOW_STILL)
        // 相棒の足もとの、庭の絵の上での場所
        const { scale, left, top } = sanctuaryArtRect(width, height)
        const stand = companionStand(width, height)
        scene = { width, height, painter, at: [((stand.left + stand.right) / 2 - left) / scale, (stand.feetY - top) / scale] }
        return scene
      }
      let startedAt = 0
      let remembered = run !== 'yearly'
      let last = 0
      const tick = (now: number) => {
        if (!startedAt) {
          startedAt = now
          if (!still) playDragonShadowSound(live.current.soundOn)
        }
        // 画面を離れて止まっていたあとは、続きから（飛ばさない）
        if (last && now - last > 1200) startedAt += now - last - 16
        last = now
        const t = (now - startedAt) / 1000
        const shown = t < seconds ? fit() : null
        if (!shown) { finish(); return }
        if (!remembered && t > seconds / 2) { remembered = true; rememberDragonShadow(day.current) }
        if (still) {
          const seen = Math.sin(Math.PI * t / seconds) ** 2
          canvas.style.opacity = String(seen)
          shade(shown, DRAGON_SHADOW_STILL, seen)
        } else {
          shown.painter.draw(t)
          shade(shown, t)
        }
        frame = window.requestAnimationFrame(tick)
      }
      timer = window.setTimeout(() => { frame = window.requestAnimationFrame(tick) }, run === 'test' ? 700 : 0)
    }).catch(finish)
    return () => { over = true; window.clearTimeout(timer); window.cancelAnimationFrame(frame); bright() }
  }, [run, companion, prepare])

  return run ? <canvas ref={canvasRef} className="dragon-shadow" aria-hidden="true" /> : null
}

/** 芝生のまんなかあたりが、ほかの画面やダイアログにおおわれずに見えているか */
function gardenInSight() {
  if (document.visibilityState !== 'visible') return false
  return [[0.5, 0.62], [0.3, 0.72], [0.7, 0.72]].every(([x, y]) => {
    const top = document.elementFromPoint(window.innerWidth * x, window.innerHeight * y)
    return Boolean(top?.closest('.sanctuary-habitat')) && !top?.closest('[role="dialog"], [aria-modal="true"]')
  })
}
