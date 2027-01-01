import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CompanionArt } from '@/lib/companion-art'
import { holdPicture } from '@/lib/held-picture'
import { bookShadow, distances, drawShape, glowSprite, melted, raySprite, ringSprite, tinted } from './echoLight'
import type { LightPose, ShapeCanvas } from './echoLight'
import './echo-to-book.css'

// 学びの書のはじまり：いまの相棒が、いまの生命力の姿であらわれ、目を閉じて光りかがやき、立体の学びの書に変わる。
//   立つ … 絵を見せる。このあいだに立体の本を用意する（重い読みこみは、絵が止まっているうちに済ませる）
//   目を閉じる → 光が集まる … 光の粒が右回りに吸いこまれ、胸からからだじゅうへ光がひろがる
//   変わる … 光のからだの形が、そのまま本の形へうつる（形のふちからの距離をまぜる）
//   本 … 光の本が手前にあらわれ、光が下から上へぬけて、表紙の色がもどる（光る本は BookTurntable.tsx と book3d が描く）
// 画面にふれると、すぐ次へ進む。「動きを減らす」では、絵から本へ、ゆっくり入れかわるだけ。

export type EchoToBookProps = {
  companion: CompanionArt
  /** 本の置き場所（.bt-root の左上から） */
  book: { width: number; height: number; x: number; y: number } | null
  /** 本があらわれるときの向き */
  pose: LightPose
  /** 本の厚み（表紙の幅に対する割合。bookHeft.ts） */
  thickness: number
  /** 本の用意ができたか */
  ready: boolean
  reduced: boolean
  leaving: boolean
  /** 相棒が見えたとき */
  onShown: () => void
  /** 相棒が止まっていて、本の用意のつづきを進めてもよいのは、いつまでか（performance.now() の時刻） */
  onCalm: (until: number) => void
  onSound: (part: 'gather' | 'become') => void
  /** 本を出すとき（絵を読みこめなかったときも、ここへ進む） */
  onBook: () => void
  onDone: () => void
}

const STAND = 1500          // 相棒を見せる長さ
const STAND_REDUCED = 1300
const CLOSE = 420           // 目を閉じてから、光りはじめるまで
const GATHER = 1150         // 光が集まる
const MORPH = 900           // 光の形が本へうつる
const AFTER = 1000          // 本になったあと、光の粒が散る
const ART_WAIT = 2500       // 本の用意ができたあと、まだ来ない絵を待つ長さ（こえたら、本から始める）
const MOTES = [84, 70, 52, 38]        // 光の粒の数（生命力が低いほど、少ない）
const SHINE = [1, 0.92, 0.8, 0.7]     // 光の強さ

const clamp = (value: number) => Math.min(1, Math.max(0, value))
const inOut = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2)
const out = (p: number) => 1 - (1 - p) ** 3

type Mote = { angle: number; far: number; delay: number; size: number; warm: number; fly: number; drop: number }
type Body = { left: number; top: number; width: number; height: number; natural: HTMLImageElement; box: { x: number; y: number; right: number; bottom: number } }

/** 絵の中で、からだが描いてある範囲（0〜1） */
function bodyBox(image: HTMLImageElement) {
  const n = 120
  const canvas = document.createElement('canvas')
  canvas.width = n
  canvas.height = n
  const context = canvas.getContext('2d', { willReadFrequently: true })
  const box = { x: 0, y: 0, right: 1, bottom: 1 }
  if (!context) return box
  context.drawImage(image, 0, 0, n, n)
  const { data } = context.getImageData(0, 0, n, n)
  let [x0, y0, x1, y1] = [n, n, 0, 0]
  for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) if (data[(y * n + x) * 4 + 3] > 60) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1) }
  return x1 > x0 ? { x: x0 / n, y: y0 / n, right: x1 / n, bottom: y1 / n } : box
}

export default function EchoToBook({ companion, book, pose, thickness, ready, reduced, leaving, onShown, onCalm, onSound, onBook, onDone }: EchoToBookProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const echoRef = useRef<HTMLDivElement>(null)
  const [art, setArt] = useState<{ url: string; image: HTMLImageElement; box: Body['box'] } | null>(null)
  const [shut, setShut] = useState<string | null>(null)       // 目を閉じた絵
  const [room, setRoom] = useState(0)
  const [step, setStep] = useState<'stand' | 'close' | 'light' | 'book'>('stand')
  const stepRef = useRef(step)
  const hurryRef = useRef(false)
  const calls = useRef({ onShown, onCalm, onSound, onBook, onDone })
  useEffect(() => { calls.current = { onShown, onCalm, onSound, onBook, onDone } })
  const go = useCallback((next: typeof step) => { stepRef.current = next; setStep(next) }, [])

  // 絵がないまま、本から始める
  const gaveUpRef = useRef(false)
  const giveUp = useCallback(() => {
    if (gaveUpRef.current) return
    gaveUpRef.current = true
    calls.current.onBook()
    calls.current.onDone()
  }, [])
  // 相棒の絵（目を閉じた絵も）を読んで、手もとに置く。画面にも、光の形にも、同じ絵を使う
  useEffect(() => {
    let live = true
    if (companion.blink) holdPicture(companion.blink, 'high').then(({ url }) => { if (live) setShut(url) }, () => undefined)
    holdPicture(companion.src, 'high').then(({ url, image }) => { if (live) setArt({ url, image, box: bodyBox(image) }) }, () => { if (live) giveUp() })
    return () => { live = false }
  }, [companion.src, companion.blink, giveUp])
  // 絵がおくれているあいだは、本の用意ができるまで待つ（本のほうが先にできるほどおくれたら、本から始める）
  useEffect(() => {
    if (art || !ready) return
    const timer = window.setTimeout(giveUp, ART_WAIT)
    return () => window.clearTimeout(timer)
  }, [art, ready, giveUp])

  useLayoutEffect(() => {
    const measure = () => setRoom(rootRef.current?.clientWidth ?? 0)
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])

  // からだの下のはしを本の下のはしに、左右のまん中を本のまん中に合わせる。大きさは、生命力が低い（うずくまった）絵でも同じ縮めかた
  let body: Body | null = null
  if (art && book && room) {
    const { image, box } = art
    const scale = Math.min((book.height * 1.1) / image.naturalHeight, (room * 0.95) / image.naturalWidth)
    const width = image.naturalWidth * scale
    const height = image.naturalHeight * scale
    body = { width, height, natural: image, box, left: book.x - ((box.x + box.right) / 2) * width, top: book.y + book.height * 0.5 - box.bottom * height }
  }
  const shown = Boolean(body)
  useEffect(() => { if (shown) calls.current.onShown() }, [shown])

  // 見せおわって、本の用意もできたら、次へ
  const [stood, setStood] = useState(false)
  useEffect(() => {
    if (!shown) return
    const stand = reduced ? STAND_REDUCED : STAND
    calls.current.onCalm(performance.now() + stand)
    const timer = window.setTimeout(() => setStood(true), stand)
    return () => window.clearTimeout(timer)
  }, [shown, reduced])
  useEffect(() => {
    if (!shown || !stood || !ready || leaving || stepRef.current !== 'stand') return
    if (reduced) {
      go('book')
      calls.current.onSound('become')
      calls.current.onBook()
      return
    }
    go('close')
  }, [shown, stood, ready, leaving, reduced, go])
  useEffect(() => {
    if (step === 'close') {
      const close = hurryRef.current ? 120 : CLOSE
      calls.current.onCalm(performance.now() + close)
      const timer = window.setTimeout(() => go('light'), close)
      return () => window.clearTimeout(timer)
    }
    if (step === 'book' && reduced) {
      const timer = window.setTimeout(() => calls.current.onDone(), 700)
      return () => window.clearTimeout(timer)
    }
  }, [step, reduced, go])

  // 光：集まる → 形がうつる → 散る（1 枚の canvas に描く）
  const latest = useRef({ body, book, pose, thickness })
  useEffect(() => { latest.current = { body, book, pose, thickness } })
  const lighting = step === 'light' || step === 'book'
  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    const { body: from, book: to, pose: end, thickness: deep } = latest.current
    const origin = rootRef.current?.getBoundingClientRect()
    if (!lighting || reduced || !canvas || !context || !from || !to || !origin) return
    const wide = window.innerWidth
    const tall = window.innerHeight
    const fine = Math.min(1.5, window.devicePixelRatio || 1)
    canvas.width = Math.round(wide * fine)
    canvas.height = Math.round(tall * fine)
    const cx = origin.x + to.x
    const cy = origin.y + to.y
    const h = to.height
    const strength = SHINE[companion.level - 1]
    // 形を計算する升目：本のまん中を中心にした、光がすっかり消えるところまでの正方形
    const span = h * 3
    const start = distances((c, scale) => c.drawImage(from.natural, (from.left - to.x + span / 2) * scale, (from.top - to.y + span / 2) * scale, from.width * scale, from.height * scale), span)
    const soft = melted(start)
    const goal = melted(distances((c, scale) => {
      c.beginPath()
      for (const p of bookShadow(to.width, h, deep, end)) c.lineTo((p.x + span / 2) * scale, (p.y + span / 2) * scale)
      c.fill()
    }, span), 2)
    const shape: ShapeCanvas = { canvas: document.createElement('canvas'), pixels: null }
    const bright = tinted(from.natural, '#fff7df')
    const veil = document.createElement('canvas')
    veil.width = bright.width
    veil.height = bright.height
    const veilContext = veil.getContext('2d')
    const mote = glowSprite()
    const rays = raySprite()
    const halo = ringSprite()
    // 胸のあたり（光がともるところ）
    const heart = { x: from.left + ((from.box.x + from.box.right) / 2) * from.width, y: from.top + (from.box.y + (from.box.bottom - from.box.y) * 0.58) * from.height }
    const hx = origin.x + heart.x
    const hy = origin.y + heart.y
    const motes: Mote[] = Array.from({ length: MOTES[companion.level - 1] }, () => ({
      angle: Math.random() * Math.PI * 2, far: 0.42 + Math.random() * 0.85, delay: Math.random() * 0.62, size: 0.5 + Math.random() ** 2 * 1.5, warm: Math.random(), fly: 0.35 + Math.random() * 0.9, drop: 0.05 + Math.random() * 0.3,
    }))
    let time = 0
    let last = performance.now()
    let frame = 0
    calls.current.onSound('gather')

    const dab = (x: number, y: number, size: number, alpha: number) => {
      if (alpha <= 0.004) return
      context.globalAlpha = Math.min(1, alpha)
      context.drawImage(mote, x - size / 2, y - size / 2, size, size)
    }
    const paint = () => {
      const gather = clamp(time / GATHER)
      const morph = clamp((time - GATHER) / MORPH)
      const after = clamp((time - GATHER - MORPH) / AFTER)
      const past = time >= GATHER + MORPH
      // 絵が光にすっかりおおわれたら、絵は消す
      if (echoRef.current) echoRef.current.style.opacity = morph > 0 ? '0' : '1'
      context.setTransform(fine, 0, 0, fine, 0, 0)
      context.clearRect(0, 0, wide, tall)
      context.globalCompositeOperation = 'lighter'
      // うしろの光と、ゆっくり右へ回る光の筋
      const swell = past ? (1 - after) ** 2 : 0.25 * gather + 0.75 * inOut(clamp((time - GATHER * 0.35) / (GATHER * 0.65 + MORPH)))
      dab(cx, cy, h * (1.7 + 1.1 * swell), 0.34 * swell * strength)
      context.save()
      context.translate(cx, cy)
      context.rotate(time / 5200)
      context.globalAlpha = 0.5 * swell * strength
      const long = h * (2 + 0.7 * swell)
      context.drawImage(rays, -long / 2, -long / 2, long, long)
      context.restore()
      context.globalCompositeOperation = 'source-over'
      if (!past && morph <= 0.22 && veilContext) {
        // 胸から、からだじゅうへ光がひろがる
        const spread = clamp((gather - 0.04) / 0.9) ** 1.25
        const reach = Math.hypot(bright.width, bright.height) * 0.86
        const px = ((heart.x - from.left) / from.width) * bright.width
        const py = ((heart.y - from.top) / from.height) * bright.height
        veilContext.globalCompositeOperation = 'copy'
        veilContext.drawImage(bright, 0, 0)
        veilContext.globalCompositeOperation = 'destination-in'
        const wash = veilContext.createRadialGradient(px, py, 0, px, py, Math.max(1, reach * spread))
        wash.addColorStop(0, `rgba(255,255,255,${clamp(spread * 1.9)})`)
        wash.addColorStop(0.5, `rgba(255,255,255,${clamp(spread * 1.35)})`)
        wash.addColorStop(1, `rgba(255,255,255,${clamp(spread * 1.9 - 0.9)})`)
        veilContext.fillStyle = wash
        veilContext.fillRect(0, 0, veil.width, veil.height)
        context.globalAlpha = 1 - clamp((morph - 0.09) / 0.13)
        context.drawImage(veil, origin.x + from.left, origin.y + from.top, from.width, from.height)
      }
      // 光の形：からだの形から、いちど小さくまとまって、本の形へ
      const mix = inOut(clamp(morph / 0.94))
      const alpha = past ? 1 - clamp(after / 0.3) : clamp((gather - 0.5) / 0.5) * 0.55 + 0.45 * clamp(morph / 0.09)
      if (alpha > 0) {
        drawShape(shape, start, soft, goal, mix, time / 1000, morph)
        context.globalAlpha = alpha * (0.86 + 0.14 * strength)
        context.imageSmoothingQuality = 'high'
        context.drawImage(shape.canvas, cx - span / 2, cy - span / 2, span, span)
      }
      context.globalCompositeOperation = 'lighter'
      const unit = Math.max(9, h * 0.034)
      if (!past) {
        // 光の粒が、右回りに吸いこまれる
        const pull = time / (GATHER + MORPH * 0.7)
        for (const m of motes) {
          const p = clamp((pull - m.delay) / 0.38)
          if (p <= 0 || p >= 1) continue
          const near = (1 - p) ** 1.5
          const angle = m.angle + p * 1.9
          const radius = h * m.far * near
          dab(hx + Math.cos(angle) * radius * 1.05, hy + Math.sin(angle) * radius, unit * m.size * (0.7 + 0.6 * p), Math.min(1, p * 5) * (1 - p ** 5) * 0.95 * strength)
        }
      } else {
        // 本になった瞬間：ひとつの輪がひろがり、粒がふわりと散る
        const ring = out(after)
        const flash = (1 - clamp(after / 0.45)) ** 2
        dab(cx, cy, h * 2.6, 0.5 * flash * strength)
        const wideRing = h * (1.05 + 1.5 * ring)
        context.globalAlpha = 0.85 * (1 - ring) ** 1.2 * strength
        context.drawImage(halo, cx - wideRing / 2, cy - wideRing / 2, wideRing, wideRing)
        for (const m of motes) {
          const angle = m.angle + ring * 0.5
          const radius = h * (0.3 + m.fly * 0.62 * ring)
          dab(cx + Math.cos(angle) * radius * 0.92, cy + Math.sin(angle) * radius + h * m.drop * after ** 2, unit * m.size * (1.15 - 0.5 * after), (1 - after) ** 1.3 * strength)
        }
      }
      context.globalAlpha = 1
      context.globalCompositeOperation = 'source-over'
    }
    const tick = (now: number) => {
      frame = window.requestAnimationFrame(tick)
      // 重い端末でも、途中を飛ばさない
      time += Math.min(50, now - last)
      last = now
      if (hurryRef.current && time < GATHER + MORPH - 320) time = Math.max(time, Math.min(time + 60, GATHER + MORPH - 320))
      const end2 = GATHER + MORPH
      if (time >= end2 && stepRef.current === 'light') {
        go('book')
        calls.current.onSound('become')
        calls.current.onBook()
      }
      paint()
      if (time >= end2 + AFTER) {
        window.cancelAnimationFrame(frame)
        calls.current.onDone()
      }
    }
    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
    // 途中で画面の大きさが変わっても、はじめた場所で終える
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lighting, reduced])

  // タップ・Enter・Space：すぐ次へ
  const hurry = useCallback(() => {
    hurryRef.current = true
    setStood(true)
  }, [])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (stepRef.current === 'book' || event.defaultPrevented || (event.key !== 'Enter' && event.key !== ' ')) return
      if (event.target instanceof Element && event.target.closest('button, a, input, textarea')) return
      event.preventDefault()
      event.stopImmediatePropagation()
      hurry()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [hurry])

  const frame = body && { left: body.left, top: body.top, width: body.width, height: body.height }
  return (
    <div ref={rootRef} className={`eb-root is-${step}${reduced ? ' is-reduced' : ''}${leaving ? ' is-leaving' : ''}`} onPointerDown={hurry}>
      <p className="eb-spoken" role="status">相棒が光につつまれて、学びの書に変わります</p>
      {body && book && (
        <div ref={echoRef} className="eb-echo">
          <i className="eb-ground" style={{ left: book.x, top: book.y + book.height * 0.5, width: (body.box.right - body.box.x) * body.width * 0.92, height: book.height * 0.085 }} />
          <img className="eb-body" src={art?.url} alt={companion.alt} draggable={false} decoding="sync" style={frame ?? undefined} />
          {shut && <img className="eb-blink" src={shut} alt="" draggable={false} decoding="sync" style={frame ?? undefined} />}
        </div>
      )}
      <canvas ref={canvasRef} className="eb-light" aria-hidden="true" />
    </div>
  )
}
