import { useEffect, useRef } from 'react'
import { sanctuaryArtRect } from '../lib/sanctuary-cover'

type SanctuaryLightCanvasProps = {
  reduced?: boolean
  /** 池の波紋。記念日の庭では、池の手前に立つ案内板に重なって見えるので描かない */
  pondRipples?: boolean
}

type Mote = { x: number; y: number; radius: number; phase: number; drift: number; lift: number }
type Patch = { x: number; y: number; radius: number; stretch: number; phase: number; alpha: number }
type Leaf = { y: number; size: number; phase: number; speed: number; offset: number }
type Sunbeam = { startX: number; endX: number; topWidth: number; bottomWidth: number; alpha: number; phase: number }

const TAU = Math.PI * 2
// 庭の絵（1024×1536）の中の、池の水面の中心と大きさ。
const POND_ART = { x: 352, y: 957, radiusX: 114, radiusY: 31 }
const clamp = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value))

function seeded(index: number, salt: number) {
  const value = Math.sin(index * 91.17 + salt * 37.31) * 43758.5453
  return value - Math.floor(value)
}

export default function SanctuaryLightCanvas({ reduced = false, pondRipples = true }: SanctuaryLightCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d', { alpha: true })
    if (!context) return

    let width = 1
    let height = 1
    let frame = 0
    let lastDraw = 0
    let drawCount = 0
    let start = performance.now()

    const motes: Mote[] = Array.from({ length: 26 }, (_, index) => ({
      x: seeded(index, 1),
      y: 0.16 + seeded(index, 2) * 0.7,
      radius: 0.65 + seeded(index, 3) * 1.25,
      phase: seeded(index, 4) * TAU,
      drift: 5 + seeded(index, 5) * 12,
      lift: 2 + seeded(index, 6) * 8,
    }))
    const patches: Patch[] = Array.from({ length: 10 }, (_, index) => ({
      x: 0.08 + seeded(index, 7) * 0.84,
      y: 0.12 + seeded(index, 8) * 0.72,
      radius: 34 + seeded(index, 9) * 94,
      stretch: 0.32 + seeded(index, 10) * 0.32,
      phase: seeded(index, 11) * TAU,
      alpha: 0.04 + seeded(index, 12) * 0.065,
    }))
    const leaves: Leaf[] = Array.from({ length: 8 }, (_, index) => ({
      y: 0.12 + seeded(index, 13) * 0.5,
      size: 2.4 + seeded(index, 14) * 3.2,
      phase: seeded(index, 15) * TAU,
      speed: 0.025 + seeded(index, 16) * 0.02,
      offset: seeded(index, 17),
    }))
    const sunbeams: Sunbeam[] = [
      { startX: 0.81, endX: 0.36, topWidth: 0.03, bottomWidth: 0.19, alpha: 0.13, phase: 0 },
      { startX: 0.88, endX: 0.62, topWidth: 0.018, bottomWidth: 0.13, alpha: 0.085, phase: 2.1 },
      { startX: 0.72, endX: 0.18, topWidth: 0.02, bottomWidth: 0.12, alpha: 0.075, phase: 4.2 },
    ]

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      width = Math.max(1, rect.width)
      height = Math.max(1, rect.height)
      const dpr = Math.min(window.devicePixelRatio || 1, 1.35)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      context.setTransform(dpr, 0, 0, dpr, 0, 0)
      if (reduced) draw(18)
    }

    const drawSunbeam = (beam: Sunbeam, t: number) => {
      const sway = Math.sin(t * 0.16 + beam.phase) * width * 0.024
      const startX = width * beam.startX + sway
      const startY = -height * 0.06
      const endX = width * beam.endX + sway * 1.4
      const endY = height * 0.88
      const dx = endX - startX
      const dy = endY - startY
      const length = Math.hypot(dx, dy)
      if (length < 1) return
      const normalX = -dy / length
      const normalY = dx / length
      const topHalf = width * beam.topWidth * 0.5
      const bottomHalf = width * beam.bottomWidth * 0.5
      const gradient = context.createLinearGradient(startX, startY, endX, endY)
      gradient.addColorStop(0, 'rgba(255,246,214,0)')
      gradient.addColorStop(0.18, `rgba(255,242,202,${beam.alpha * 0.65})`)
      gradient.addColorStop(0.55, `rgba(255,237,187,${beam.alpha})`)
      gradient.addColorStop(1, 'rgba(255,232,174,0)')
      context.save()
      context.filter = `blur(${Math.max(4, width * 0.008)}px)`
      context.fillStyle = gradient
      context.beginPath()
      context.moveTo(startX + normalX * topHalf, startY + normalY * topHalf)
      context.lineTo(endX + normalX * bottomHalf, endY + normalY * bottomHalf)
      context.lineTo(endX - normalX * bottomHalf, endY - normalY * bottomHalf)
      context.lineTo(startX - normalX * topHalf, startY - normalY * topHalf)
      context.closePath()
      context.fill()
      context.restore()
    }

    const drawPatch = (patch: Patch, t: number, wind: number) => {
      const base = Math.min(width, height)
      const radius = patch.radius * (0.68 + base / 1100)
      const x = patch.x * width + Math.sin(t * 0.32 + patch.phase) * 22 + wind * 13
      const y = patch.y * height + Math.cos(t * 0.26 + patch.phase) * 14
      const pulse = 0.68 + Math.sin(t * 0.46 + patch.phase) * 0.25
      context.save()
      context.translate(x, y)
      context.rotate(-0.28 + Math.sin(t * 0.11 + patch.phase) * 0.08)
      context.scale(1, patch.stretch)
      const gradient = context.createRadialGradient(0, 0, 0, 0, 0, radius)
      gradient.addColorStop(0, `rgba(255,235,178,${patch.alpha * pulse})`)
      gradient.addColorStop(0.48, `rgba(246,218,150,${patch.alpha * pulse * 0.55})`)
      gradient.addColorStop(1, 'rgba(242,210,138,0)')
      context.fillStyle = gradient
      context.fillRect(-radius, -radius, radius * 2, radius * 2)
      context.restore()
    }

    const drawMote = (mote: Mote, t: number, wind: number) => {
      const span = width + 60
      const x = ((mote.x * span + t * mote.drift * (0.6 + wind)) % span) - 30
      const y = mote.y * height + Math.sin(t * 0.34 + mote.phase) * 14 - (t * mote.lift) % 34
      const alpha = clamp(0.13 + Math.sin(t * 0.85 + mote.phase) * 0.1, 0.035, 0.24)
      context.beginPath()
      context.arc(x, y, mote.radius * 3.1, 0, TAU)
      context.fillStyle = `rgba(255,229,163,${alpha * 0.15})`
      context.fill()
      context.beginPath()
      context.arc(x, y, mote.radius, 0, TAU)
      context.fillStyle = `rgba(255,241,196,${alpha})`
      context.fill()
    }

    const drawLeaf = (leaf: Leaf, t: number, wind: number) => {
      const progress = (leaf.offset + t * leaf.speed * (0.7 + wind * 0.55)) % 1
      const x = -35 + progress * (width + 90)
      const y = leaf.y * height + Math.sin(progress * TAU + leaf.phase) * 24 + progress * 46
      context.save()
      context.translate(x, y)
      context.rotate(leaf.phase + t * 0.24 + wind * 0.35)
      context.beginPath()
      context.moveTo(-leaf.size, 0)
      context.quadraticCurveTo(0, -leaf.size * 0.72, leaf.size, 0)
      context.quadraticCurveTo(0, leaf.size * 0.72, -leaf.size, 0)
      context.fillStyle = 'rgba(225,220,148,0.25)'
      context.fill()
      context.beginPath()
      context.moveTo(-leaf.size * 0.75, 0)
      context.lineTo(leaf.size * 0.85, 0)
      context.strokeStyle = 'rgba(255,235,174,0.2)'
      context.lineWidth = 0.55
      context.stroke()
      context.restore()
    }

    const drawPondRipples = (t: number) => {
      // 共通の庭画像1024×1536内の池。背景の絵と同じ cover 位置（sanctuaryArtRect）で重ねる。
      // 水面は石の縁の内側（絵の x=240〜465、y=927〜987）なので、波紋はその楕円の中だけに描く。
      const { scale: imageScale, left: imageLeft, top: imageTop } = sanctuaryArtRect(width, height)
      const centerX = imageLeft + POND_ART.x * imageScale
      const centerY = imageTop + POND_ART.y * imageScale

      context.save()
      context.beginPath()
      context.ellipse(centerX, centerY, POND_ART.radiusX * imageScale, POND_ART.radiusY * imageScale, 0, 0, TAU)
      context.clip()
      for (let index = 0; index < 4; index += 1) {
        // 最初の描画では rAF の時刻が start よりわずかに前になることがあるため、
        // 負の経過時間でも半径が負にならないよう、常に 0〜1 へ正規化する。
        const progress = ((t * 0.18 + index / 4) % 1 + 1) % 1
        const radiusX = (8 + progress * 72) * imageScale
        const radiusY = radiusX * 0.3
        const x = centerX + Math.sin(t * 0.4 + index) * 3 * imageScale
        const y = centerY + progress * 3 * imageScale
        const alpha = Math.sin(progress * Math.PI) * 0.2
        context.beginPath()
        context.ellipse(x, y, radiusX, radiusY, 0, 0, TAU)
        context.strokeStyle = `rgba(199,233,235,${alpha})`
        context.lineWidth = Math.max(0.6, 1.1 * imageScale)
        context.stroke()
      }
      context.restore()
    }

    const draw = (now: number) => {
      const t = reduced ? 18 : (now - start) / 1000
      const wind = 0.5 + Math.sin(t * 0.13) * 0.5
      context.clearRect(0, 0, width, height)
      context.save()
      context.globalCompositeOperation = 'screen'

      // 木の枝の間から芝生へ、常時存在するやわらかな陽光を重ねる。
      sunbeams.forEach((beam) => drawSunbeam(beam, t))

      // 木漏れ日：木々の間と芝生の上で、やわらかな光斑がゆっくり揺れる。
      patches.forEach((patch) => drawPatch(patch, t, wind))

      // 池の水面上だけで、風による楕円形の波紋が静かに広がる。
      if (pondRipples) drawPondRipples(t)

      leaves.forEach((leaf) => drawLeaf(leaf, t, wind))
      motes.forEach((mote) => drawMote(mote, t, wind))
      context.restore()
      drawCount += 1
      canvas.dataset.frame = String(drawCount)
      canvas.dataset.sunbeams = String(sunbeams.length)
      canvas.dataset.ripples = pondRipples ? '4' : '0'
    }

    const tick = (now: number) => {
      if (document.hidden) {
        frame = 0
        return
      }
      if (now - lastDraw >= 1000 / 30) {
        draw(now)
        lastDraw = now
      }
      frame = requestAnimationFrame(tick)
    }

    const onVisibility = () => {
      if (!document.hidden && !reduced && !frame) {
        lastDraw = 0
        frame = requestAnimationFrame(tick)
      }
    }

    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    resize()
    document.addEventListener('visibilitychange', onVisibility)

    if (reduced) {
      draw(18)
    } else {
      start = performance.now()
      frame = requestAnimationFrame(tick)
    }

    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [reduced, pondRipples])

  return (
    <canvas
      ref={canvasRef}
      className="sanctuary-light-canvas"
      aria-hidden="true"
      data-effect="sunlight-wind-motes"
      data-animated={!reduced}
      data-frame="0"
    />
  )
}
