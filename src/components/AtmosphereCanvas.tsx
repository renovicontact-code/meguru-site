import { useEffect, useRef } from 'react'
import type { MutableRefObject } from 'react'
import type { SanctuaryTheme } from '../lib/sanctuary'

type AtmosphereCanvasProps = {
  variant?: 'sanctuary' | 'evolution'
  timeRef?: MutableRefObject<number>
  reduced?: boolean
  theme?: SanctuaryTheme
}

const TAU = Math.PI * 2
const clamp = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value))
const smooth = (from: number, to: number, value: number) => {
  const x = clamp((value - from) / (to - from))
  return x * x * (3 - 2 * x)
}

function hexToRgb(hex: string) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]
}
function mix(a: string, b: string, amount: number) {
  const ca = hexToRgb(a)
  const cb = hexToRgb(b)
  return `rgb(${ca.map((value, index) => Math.round(value + (cb[index] - value) * amount)).join(',')})`
}

const SANCTUARY_SKIES: Record<SanctuaryTheme, { top: string; middle: string; bottom: string; daylight: number; stars: number; vignette: number }> = {
  dawn: { top: '#31566D', middle: '#78969B', bottom: '#D2B889', daylight: 0.68, stars: 0.12, vignette: 0.58 },
  day: { top: '#31566D', middle: '#7395d7', bottom: '#afd2eb', daylight: 1, stars: 0, vignette: 0.4 },
  dusk: { top: '#223e86', middle: '#8b729b', bottom: '#e66b00', daylight: 0.42, stars: 0.24, vignette: 0.72 },
  night: { top: '#08152C', middle: '#02274F', bottom: '#174C62', daylight: 0, stars: 1, vignette: 1 },
  rainbow: { top: '#31566D', middle: '#7395d7', bottom: '#bfd9ff', daylight: 1, stars: 0, vignette: 0.42 },
  meteors: { top: '#08152C', middle: '#02274F', bottom: '#174C62', daylight: 0, stars: 1.2, vignette: 1 },
  eclipse: { top: '#050f20', middle: '#102238', bottom: '#31566D', daylight: 0.08, stars: 0.5, vignette: 1.15 },
}

export default function AtmosphereCanvas({ variant = 'sanctuary', timeRef, reduced = false, theme = 'night' }: AtmosphereCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d', { alpha: false })
    if (!context) return

    let width = 0
    let height = 0
    let frame = 0
    let lastDraw = 0
    let start = performance.now()
    let pointerX = 0
    let pointerY = 0
    const nightLayer = document.createElement('canvas')
    const dawnLayer = document.createElement('canvas')
    const vignetteLayer = document.createElement('canvas')
    const stars = Array.from({ length: 110 }, (_, index) => ({
      x: ((index * 73.37) % 100) / 100,
      y: ((index * 41.73) % 72) / 100,
      size: 0.45 + ((index * 19) % 12) / 10,
      phase: (index * 1.71) % TAU,
    }))
    const memoryStars = Array.from({ length: 12 }, (_, index) => ({
      angle: (index / 12) * TAU - Math.PI / 2,
      radius: 0.17 + (index % 3) * 0.032,
    }))

    const prepareLayer = (layer: HTMLCanvasElement, dpr: number, alpha = false) => {
      layer.width = Math.max(1, Math.round(width * dpr))
      layer.height = Math.max(1, Math.round(height * dpr))
      const layerContext = layer.getContext('2d', { alpha })
      if (!layerContext) return null
      layerContext.setTransform(dpr, 0, 0, dpr, 0, 0)
      return layerContext
    }

    const paintSky = (layerContext: CanvasRenderingContext2D, dawn: number) => {
      const sanctuarySky = SANCTUARY_SKIES[theme]
      const sky = layerContext.createLinearGradient(0, 0, 0, height)
      sky.addColorStop(0, variant === 'sanctuary' ? sanctuarySky.top : mix('#08152C', '#31566D', dawn))
      sky.addColorStop(0.52, variant === 'sanctuary' ? sanctuarySky.middle : mix('#02274F', '#78969B', dawn))
      sky.addColorStop(1, variant === 'sanctuary' ? sanctuarySky.bottom : mix('#174C62', '#D2B889', dawn))
      layerContext.fillStyle = sky
      layerContext.fillRect(0, 0, width, height)

      const horizon = layerContext.createRadialGradient(width * 0.52, height * 0.62, 0, width * 0.52, height * 0.62, Math.max(width, height) * 0.7)
      const warmth = variant === 'sanctuary' ? sanctuarySky.daylight : dawn
      horizon.addColorStop(0, `rgba(202,162,102,${0.12 + warmth * 0.36})`)
      horizon.addColorStop(0.35, `rgba(93,128,217,${0.06 + warmth * 0.06})`)
      horizon.addColorStop(1, 'rgba(2,18,38,0)')
      layerContext.fillStyle = horizon
      layerContext.fillRect(0, 0, width, height)
    }

    const paintLayers = (dpr: number) => {
      const night = prepareLayer(nightLayer, dpr)
      const dawn = prepareLayer(dawnLayer, dpr)
      const vignette = prepareLayer(vignetteLayer, dpr, true)
      if (night) paintSky(night, 0)
      if (dawn) paintSky(dawn, 1)
      if (vignette) {
        const gradient = vignette.createRadialGradient(width / 2, height * 0.46, Math.min(width, height) * 0.12, width / 2, height / 2, Math.max(width, height) * 0.72)
        gradient.addColorStop(0, 'rgba(5,12,26,0)')
        gradient.addColorStop(1, 'rgba(5,12,26,0.44)')
        vignette.fillStyle = gradient
        vignette.fillRect(0, 0, width, height)
      }
    }

    const drawLayer = (layer: HTMLCanvasElement, alpha = 1) => {
      if (alpha <= 0) return
      context.globalAlpha = alpha
      context.drawImage(layer, 0, 0, layer.width, layer.height, 0, 0, width, height)
      context.globalAlpha = 1
    }

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      width = rect.width
      height = rect.height
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5) * (width > 700 ? 0.6 : 0.8)
      canvas.width = Math.max(1, Math.round(width * dpr))
      canvas.height = Math.max(1, Math.round(height * dpr))
      context.setTransform(dpr, 0, 0, dpr, 0, 0)
      paintLayers(dpr)
      if (reduced) draw(15)
    }

    const onPointer = (event: PointerEvent) => {
      pointerX = event.clientX / window.innerWidth - 0.5
      pointerY = event.clientY / window.innerHeight - 0.5
    }

    const cloudBand = (y: number, amplitude: number, offset: number, color: string, alpha: number) => {
      context.beginPath()
      context.moveTo(-40, height + 20)
      context.lineTo(-40, y)
      for (let x = -40; x <= width + 60; x += 44) {
        const wave = Math.sin(x * 0.008 + offset) * amplitude + Math.sin(x * 0.021 - offset * 0.7) * amplitude * 0.28
        context.lineTo(x, y + wave)
      }
      context.lineTo(width + 60, height + 20)
      context.closePath()
      context.globalAlpha = alpha
      context.fillStyle = color
      context.fill()
      context.globalAlpha = 1
    }

    const draw = (time: number) => {
      const t = variant === 'evolution' ? time : (time - start) / 1000
      const dawn = variant === 'evolution' ? smooth(7, 12.5, t) : 0
      const ascent = variant === 'evolution' ? smooth(3, 9, t) : 0
      const sanctuarySky = SANCTUARY_SKIES[theme]
      const daylight = variant === 'evolution' ? dawn : sanctuarySky.daylight
      const starVisibility = variant === 'evolution' ? 1 - dawn * 0.82 : sanctuarySky.stars
      drawLayer(nightLayer, 1 - dawn)
      drawLayer(dawnLayer, dawn)

      stars.forEach((star, index) => {
        const twinkle = 0.45 + Math.sin(t * 0.8 + star.phase) * 0.28
        const appear = variant === 'evolution' && index > 60 ? smooth(1.5 + (index % 8) * 0.15, 4, t) : 1
        const alpha = clamp(twinkle * appear * starVisibility)
        if (alpha <= 0.01) return
        context.fillStyle = `rgba(240,235,214,${alpha})`
        context.fillRect(star.x * width + pointerX * (index % 4), star.y * height + pointerY * (index % 3), star.size, star.size)
      })

      if (variant === 'evolution') {
        const rayStrength = smooth(5.2, 8, t) * (1 - smooth(12, 15, t) * 0.45)
        if (rayStrength > 0) {
          context.save()
          context.translate(width / 2, height * 0.47)
          context.globalCompositeOperation = 'screen'
          for (let index = 0; index < 18; index += 1) {
            const angle = (index / 18) * TAU + t * 0.008
            const spread = 0.018 + (index % 4) * 0.008
            const length = Math.max(width, height) * (0.55 + (index % 5) * 0.08)
            context.beginPath()
            context.moveTo(0, 0)
            context.lineTo(Math.cos(angle - spread) * length, Math.sin(angle - spread) * length)
            context.lineTo(Math.cos(angle + spread) * length, Math.sin(angle + spread) * length)
            context.closePath()
            context.fillStyle = `rgba(232,211,158,${rayStrength * (0.018 + (index % 3) * 0.008)})`
            context.fill()
          }
          context.restore()
        }

        const constellation = smooth(1.8, 3.3, t) * (1 - smooth(7.5, 9, t))
        if (constellation > 0) {
          const centerX = width / 2
          const centerY = height * 0.46
          const base = Math.min(width, height)
          const points = memoryStars.map((star) => ({
            x: centerX + Math.cos(star.angle + t * 0.035) * base * star.radius * 1.5,
            y: centerY + Math.sin(star.angle + t * 0.035) * base * star.radius,
          }))
          context.save()
          context.globalCompositeOperation = 'screen'
          context.strokeStyle = `rgba(220,211,180,${constellation * 0.34})`
          context.lineWidth = 0.8
          context.beginPath()
          points.forEach((point, index) => {
            if (index === 0) context.moveTo(point.x, point.y)
            else context.lineTo(point.x, point.y)
          })
          context.closePath()
          context.stroke()
          points.forEach((point, index) => {
            const pulse = 1.6 + Math.sin(t * 2 + index) * 0.7
            context.beginPath()
            context.arc(point.x, point.y, pulse, 0, TAU)
            context.fillStyle = `rgba(246,225,166,${constellation * 0.85})`
            context.fill()
          })
          context.restore()
        }

        const ribbonStrength = smooth(4, 6, t) * (1 - smooth(10.8, 13, t))
        if (ribbonStrength > 0) {
          const colors = ['202,162,102', '170,187,135', '216,142,123', '93,128,217']
          context.save()
          context.globalCompositeOperation = 'screen'
          colors.forEach((color, index) => {
            for (let strand = 0; strand < 3; strand += 1) {
              const shift = (index - 1.5) * width * 0.075 + strand * 7
              context.beginPath()
              context.moveTo(width / 2 + shift * 2.2, height * 1.08)
              context.bezierCurveTo(
                width / 2 + shift * 3 + Math.sin(t * 0.7 + index) * 70,
                height * 0.75,
                width / 2 - shift * 1.4 + Math.cos(t * 0.5 + strand) * 55,
                height * 0.42,
                width / 2 + shift * 0.18,
                height * (0.32 - ascent * 0.08),
              )
              context.strokeStyle = `rgba(${color},${ribbonStrength * (0.12 + strand * 0.06)})`
              context.lineWidth = 1.2 + strand * 2.4
              context.stroke()
            }
          })
          context.restore()
        }

        const sparkStrength = smooth(2.5, 4, t) * (1 - smooth(12.5, 14.5, t))
        if (sparkStrength > 0) {
          context.save()
          context.globalCompositeOperation = 'screen'
          for (let index = 0; index < 42; index += 1) {
            const angle = index * 2.399 + t * (0.09 + (index % 4) * 0.012)
            const radius = (40 + (index % 15) * 10) * (1 - ascent * 0.32)
            const x = width / 2 + Math.cos(angle) * radius * 1.3
            const y = height * 0.48 + Math.sin(angle) * radius - ascent * (index % 7) * 8
            context.beginPath()
            context.arc(x, y, 0.7 + (index % 3) * 0.55, 0, TAU)
            context.fillStyle = `rgba(242,218,157,${sparkStrength * (0.25 + (index % 5) * 0.1)})`
            context.fill()
          }
          context.restore()
        }
      }

      const cloudOffset = variant === 'evolution' ? t * (0.055 + ascent * 0.11) : t * 0.025
      cloudBand(height * (0.72 - ascent * 0.05), 24, cloudOffset, mix('#426578', '#E0D5BC', daylight), 0.18 + daylight * 0.2)
      cloudBand(height * (0.82 - ascent * 0.08), 35, -cloudOffset * 0.8 + 2, mix('#668391', '#E8DFC9', daylight), 0.2 + daylight * 0.26)
      cloudBand(height * (0.94 - ascent * 0.12), 44, cloudOffset * 0.55 + 4, mix('#90A1A5', '#EEE5D1', daylight), 0.24 + daylight * 0.3)
      drawLayer(vignetteLayer, variant === 'evolution' ? 1 - dawn * 0.45 : sanctuarySky.vignette)
    }

    const tick = (now: number) => {
      if (now - lastDraw >= 1000 / 30) {
        draw(timeRef ? timeRef.current : now)
        lastDraw = now
      }
      frame = requestAnimationFrame(tick)
    }

    resize()
    window.addEventListener('resize', resize)
    if (!reduced) {
      window.addEventListener('pointermove', onPointer, { passive: true })
      start = performance.now()
      frame = requestAnimationFrame(tick)
    }

    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', onPointer)
    }
  }, [variant, timeRef, reduced, theme])

  return <canvas ref={canvasRef} className="atmosphere-canvas" aria-hidden="true" />
}
