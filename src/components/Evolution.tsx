import { useCallback, useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { ArrowRight, BookOpen, RotateCcw, Volume2, VolumeX, X } from 'lucide-react'
import type { GenreId } from '../lib/data'
import type { EchoStage, EvolvedEchoStage } from '../lib/echo'
import type { EchoRebelTypeId } from '../lib/echo-art'
import { echoAppearance, echoName } from '../lib/echo'
import { useEchoText } from '../lib/echo-name'
import { startBirthScore, startEvolutionScore } from '../lib/sound'

type EvolutionProps = {
  stage: EchoStage
  form: GenreId
  rebelType?: EchoRebelTypeId | null
  soundOn: boolean
  reduced: boolean
  bgmVolume: number
  variant?: 'evolution' | 'birth'
  autoStart?: boolean
  closeLabel?: string
  onToggleSound: () => void
  onEvolved: (stage: EvolvedEchoStage) => void
  onClose: () => void
  onMemories?: () => void
}

const RITUAL_COPY = {
  evolution: {
    aria: 'エコーの進化',
    title: 'しんかの詩',
    titleEnglish: 'A SONG OF LIGHT',
    intro: 'その いのちは、まだ ちいさな ひかり。',
    gathering: 'ひかりが、あつまっていく……',
    orb: 'その いのちを、そらへ。',
    whiteFirst: 'そして、いのちは',
    whiteSecond: 'あたらしい かたちへ。',
    nameSmall: '— あたらしい かたち —',
    topbar: 'エコーの進化',
  },
  birth: {
    aria: 'エコーの誕生',
    title: 'たんじょうの詩',
    titleEnglish: '',
    intro: 'たまごの なかで、ちいさな いのちが めざめる。',
    gathering: 'あたたかな ひかりが、たまごへ あつまっていく……',
    orb: 'その いのちを、やさしく つつんで。',
    whiteFirst: 'そして、たまごの なかから',
    whiteSecond: 'あたらしい いのちが うまれる。',
    nameSmall: '',
    topbar: 'エコーの誕生',
  },
} as const

type Phase = 'ready' | 'heartbeat' | 'gathering' | 'orb' | 'whiteout' | 'white-poem' | 'revealing' | 'named' | 'complete'

type Star = { x: number; y: number; r: number; p: number; s: number }
type Mote = { x: number; y: number; r: number; vy: number; vx: number; p: number; a: number }
type ConvergingParticle = { x: number; y: number; size: number; a: number; tw: number; hue: number; flare: boolean; speed: number; absorbed?: boolean }
type Petal = { x: number; y: number; vy: number; vx: number; p: number; size: number; a: number; burst?: boolean }

function useEvolutionCanvas(
  phase: Phase,
  reduced: boolean,
  rootRef: RefObject<HTMLDivElement | null>,
  starsRef: RefObject<HTMLCanvasElement | null>,
  fxRef: RefObject<HTMLCanvasElement | null>,
) {
  const phaseRef = useRef(phase)

  useEffect(() => {
    phaseRef.current = phase
  }, [phase])

  useEffect(() => {
    const root = rootRef.current
    const starCanvas = starsRef.current
    const fxCanvas = fxRef.current
    const starContext = starCanvas?.getContext('2d')
    const fxContext = fxCanvas?.getContext('2d')
    if (!root || !starCanvas || !fxCanvas || !starContext || !fxContext) return

    let width = 0
    let height = 0
    let dpr = 1
    let mobile = false
    let stars: Star[] = []
    let motes: Mote[] = []
    let convergence: ConvergingParticle[] = []
    let petals: Petal[] = []
    let animationFrame = 0
    let previousFrame = performance.now()
    let previousPhase = phaseRef.current
    let time = 0
    let gatheringTime = 0
    let spawnCredit = 0

    const makeSprite = (core: string, middle: string, edge: string) => {
      const canvas = document.createElement('canvas')
      canvas.width = 64
      canvas.height = 64
      const context = canvas.getContext('2d')
      if (context) {
        const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32)
        gradient.addColorStop(0, core)
        gradient.addColorStop(0.25, middle)
        gradient.addColorStop(0.6, edge)
        gradient.addColorStop(1, 'rgba(0,0,0,0)')
        context.fillStyle = gradient
        context.fillRect(0, 0, 64, 64)
      }
      return canvas
    }

    const sprite = makeSprite('rgba(255,248,228,1)', 'rgba(255,236,190,.85)', 'rgba(245,215,142,.25)')
    const convergenceSprites = [
      sprite,
      makeSprite('rgba(240,255,255,1)', 'rgba(151,236,229,.85)', 'rgba(94,190,206,.22)'),
      makeSprite('rgba(255,246,255,1)', 'rgba(218,190,255,.82)', 'rgba(158,137,232,.2)'),
    ]

    const centerX = () => width / 2
    const centerY = () => height * 0.45

    const resize = () => {
      mobile = root.clientWidth < 640
      dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1 : 1.75)
      width = Math.max(1, Math.round(root.clientWidth * dpr))
      height = Math.max(1, Math.round(root.clientHeight * dpr))
      starCanvas.width = width
      starCanvas.height = height
      fxCanvas.width = width
      fxCanvas.height = height
      stars = Array.from({ length: mobile ? 64 : 120 }, () => ({
        x: Math.random() * width,
        y: Math.random() * height * 0.75,
        r: (Math.random() * 1.3 + 0.3) * dpr,
        p: Math.random() * Math.PI * 2,
        s: 0.3 + Math.random() * 0.8,
      }))
      motes = Array.from({ length: mobile ? 34 : 70 }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: (2 + Math.random() * 9) * dpr,
        vy: (0.08 + Math.random() * 0.3) * dpr,
        vx: (Math.random() - 0.5) * 0.12 * dpr,
        p: Math.random() * Math.PI * 2,
        a: 0.15 + Math.random() * 0.4,
      }))
    }

    const spawnConvergence = (intensity: number) => {
      const maximum = mobile ? 300 : 850
      if (convergence.length >= maximum) return
      let x = Math.random() * width
      let y = Math.random() * height
      if (Math.random() < 0.72) {
        const edge = Math.floor(Math.random() * 4)
        if (edge === 0) y = -12 * dpr
        if (edge === 1) x = width + 12 * dpr
        if (edge === 2) y = height + 12 * dpr
        if (edge === 3) x = -12 * dpr
      }
      if (Math.hypot(x - centerX(), y - centerY()) < Math.min(width, height) * 0.22) return
      const colorRoll = Math.random()
      const hue = intensity < 0.22 ? 0 : colorRoll < 0.16 ? 1 : colorRoll < 0.3 ? 2 : 0
      convergence.push({
        x,
        y,
        size: (3.5 + Math.random() * 8.5) * dpr * (1 + intensity * 0.35),
        a: 0,
        tw: Math.random() * 6,
        hue,
        flare: Math.random() < 0.08 + intensity * 0.22,
        speed: 0.78 + Math.random() * 0.42 + intensity * 0.35,
      })
    }

    const spawnPetal = () => {
      petals.push({
        x: Math.random() * width,
        y: -20 * dpr,
        vy: (0.3 + Math.random() * 0.7) * dpr,
        vx: (Math.random() - 0.5) * 0.3 * dpr,
        p: Math.random() * Math.PI * 2,
        size: (4 + Math.random() * 8) * dpr,
        a: 0.5 + Math.random() * 0.5,
      })
    }

    const burst = () => {
      for (let index = 0; index < (mobile ? 64 : 130); index += 1) {
        const angle = Math.random() * Math.PI * 2
        const speed = (0.4 + Math.random() * 2.2) * dpr
        petals.push({
          x: centerX(),
          y: centerY(),
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.6 * dpr,
          p: Math.random() * Math.PI * 2,
          size: (5 + Math.random() * 12) * dpr,
          a: 0.9,
          burst: true,
        })
      }
    }

    const drawGatheringCrescendo = (intensity: number) => {
      if (intensity <= 0) return
      const cx = centerX()
      const cy = centerY()
      const glowSize = (55 + intensity * 175) * dpr
      fxContext.globalAlpha = 0.07 + intensity * 0.23
      fxContext.drawImage(sprite, cx - glowSize, cy - glowSize, glowSize * 2, glowSize * 2)
      if (intensity > 0.45) {
        const coreSize = (26 + intensity * 64) * dpr
        fxContext.globalAlpha = (intensity - 0.45) * 0.32
        fxContext.drawImage(sprite, cx - coreSize, cy - coreSize, coreSize * 2, coreSize * 2)
      }
      fxContext.globalAlpha = 1
    }

    const render = (now: number) => {
      const delta = Math.min(2, Math.max(0.25, (now - previousFrame) / 16.667))
      previousFrame = now
      time += 0.016 * delta
      const currentPhase = phaseRef.current
      if (currentPhase !== previousPhase) {
        if (currentPhase === 'whiteout') burst()
        if (currentPhase === 'ready') {
          convergence = []
          petals = []
          gatheringTime = 0
          spawnCredit = 0
        }
        previousPhase = currentPhase
      }
      const converging = currentPhase === 'gathering' || currentPhase === 'orb'
      if (converging) gatheringTime += 0.016 * delta
      const gatheringProgress = currentPhase === 'orb' ? 1 : Math.min(1, gatheringTime / 7)
      const convergeBoost = currentPhase === 'orb' ? 1.65 : 0.85 + gatheringProgress * 0.55
      const blooming = currentPhase === 'revealing' || currentPhase === 'named' || currentPhase === 'complete'

      starContext.clearRect(0, 0, width, height)
      starContext.fillStyle = '#e8eefc'
      for (const star of stars) {
        starContext.globalAlpha = (0.25 + 0.6 * Math.abs(Math.sin(time * star.s + star.p))) * 0.8
        starContext.beginPath()
        starContext.arc(star.x, star.y, star.r, 0, Math.PI * 2)
        starContext.fill()
      }
      starContext.globalAlpha = 1

      fxContext.clearRect(0, 0, width, height)
      fxContext.globalCompositeOperation = 'lighter'
      if (converging) {
        const spawnRate = mobile ? 1.1 + gatheringProgress * 2.3 : 3 + gatheringProgress * 5.5
        spawnCredit = Math.min(12, spawnCredit + spawnRate * delta)
        while (spawnCredit >= 1) {
          spawnConvergence(gatheringProgress)
          spawnCredit -= 1
        }
      }
      if (blooming && petals.length < (mobile ? 90 : 170) && Math.random() < 0.3 * delta) spawnPetal()

      for (const mote of motes) {
        mote.y -= mote.vy * delta
        mote.x += (mote.vx + Math.sin(time + mote.p) * 0.1 * dpr) * delta
        if (mote.y < -20) {
          mote.y = height + 20
          mote.x = Math.random() * width
        }
        fxContext.globalAlpha = mote.a * (0.5 + 0.5 * Math.sin(time * 0.7 + mote.p)) * (converging ? 0.35 : 1)
        fxContext.drawImage(sprite, mote.x - mote.r, mote.y - mote.r, mote.r * 2, mote.r * 2)
      }

      if (converging) drawGatheringCrescendo(gatheringProgress)

      convergence = convergence.filter((particle) => !particle.absorbed)
      for (const particle of convergence) {
        const dx = centerX() - particle.x
        const dy = centerY() - particle.y
        const distance = Math.hypot(dx, dy) || 1
        const ease = (0.028 + 0.12 * (1 - Math.min(distance / (height * 0.75), 1))) * convergeBoost * particle.speed * delta
        const nextX = particle.x + dx * ease
        const nextY = particle.y + dy * ease
        particle.a = Math.min(particle.a + 0.03 * delta, 0.95)
        if (distance < 14 * dpr) {
          particle.absorbed = true
          continue
        }
        const size = particle.size * (0.45 + 0.55 * Math.min(distance / (height * 0.3), 1))
        const movementX = nextX - particle.x
        const movementY = nextY - particle.y
        const movementLength = Math.hypot(movementX, movementY) || 1
        const trailLength = Math.min(Math.max(movementLength * (8 + gatheringProgress * 5), 5 * dpr), 125 * dpr)
        const particleColor = particle.hue === 1 ? 'rgba(151,236,229,.9)' : particle.hue === 2 ? 'rgba(218,190,255,.88)' : 'rgba(255,232,170,.9)'
        fxContext.globalAlpha = particle.a * (0.38 + gatheringProgress * 0.2)
        fxContext.strokeStyle = particleColor
        fxContext.lineWidth = Math.max(1, size * 0.28)
        fxContext.beginPath()
        fxContext.moveTo(nextX - (movementX / movementLength) * trailLength, nextY - (movementY / movementLength) * trailLength)
        fxContext.lineTo(nextX, nextY)
        fxContext.stroke()
        fxContext.globalAlpha = particle.a * (0.75 + 0.25 * Math.sin(time * 3 + particle.tw))
        fxContext.drawImage(convergenceSprites[particle.hue], nextX - size, nextY - size, size * 2, size * 2)
        if (particle.flare && gatheringProgress > 0.35) {
          const flareSize = size * (1.8 + gatheringProgress)
          fxContext.globalAlpha = particle.a * gatheringProgress * 0.48
          fxContext.lineWidth = Math.max(0.65, dpr * 0.75)
          fxContext.beginPath()
          fxContext.moveTo(nextX - flareSize, nextY)
          fxContext.lineTo(nextX + flareSize, nextY)
          fxContext.moveTo(nextX, nextY - flareSize)
          fxContext.lineTo(nextX, nextY + flareSize)
          fxContext.stroke()
        }
        particle.x = nextX
        particle.y = nextY
      }

      petals = petals.filter((petal) => petal.y < height + 30 && petal.a > 0)
      for (const petal of petals) {
        petal.x += (petal.vx + Math.sin(time + petal.p) * 0.25 * dpr) * delta
        petal.y += petal.vy * delta
        if (petal.burst) {
          petal.vx *= Math.pow(0.985, delta)
          petal.vy *= Math.pow(0.985, delta)
          petal.a -= 0.004 * delta
        }
        fxContext.globalAlpha = petal.a * (0.6 + 0.4 * Math.sin(time * 2 + petal.p))
        fxContext.drawImage(sprite, petal.x - petal.size, petal.y - petal.size, petal.size * 2, petal.size * 2)
      }
      fxContext.globalAlpha = 1
      fxContext.globalCompositeOperation = 'source-over'

      if (!reduced) animationFrame = requestAnimationFrame(render)
    }

    const observer = new ResizeObserver(resize)
    observer.observe(root)
    resize()
    animationFrame = requestAnimationFrame(render)

    return () => {
      cancelAnimationFrame(animationFrame)
      observer.disconnect()
      convergence = []
      petals = []
      starContext.clearRect(0, 0, width, height)
      fxContext.clearRect(0, 0, width, height)
    }
  }, [reduced, rootRef, starsRef, fxRef])
}

export default function Evolution({ stage, form, rebelType = null, soundOn, reduced, bgmVolume, variant = 'evolution', autoStart = false, closeLabel, onToggleSound, onEvolved, onClose, onMemories }: EvolutionProps) {
  const echoText = useEchoText()
  const birth = variant === 'birth'
  const copy = RITUAL_COPY[variant]
  const replayOnly = !birth && stage >= 2
  const [sequence] = useState<{ from: EchoStage; to: EvolvedEchoStage }>(() => ({
    from: replayOnly ? 1 : stage,
    to: stage === 0 ? 1 : 2,
  }))
  const startsWithHeartbeat = birth && autoStart && !reduced
  const [phase, setPhase] = useState<Phase>(startsWithHeartbeat ? 'heartbeat' : 'ready')
  const [poemText, setPoemText] = useState(startsWithHeartbeat ? copy.intro : '')
  const [poemVisible, setPoemVisible] = useState(startsWithHeartbeat)
  const [hasRun, setHasRun] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const starsRef = useRef<HTMLCanvasElement>(null)
  const fxRef = useRef<HTMLCanvasElement>(null)
  const timersRef = useRef<number[]>([])
  const stopScoreRef = useRef<(() => void) | null>(null)
  const stopHeartbeatScoreRef = useRef<(() => void) | null>(null)
  const notifiedRef = useRef(replayOnly)
  const onEvolvedRef = useRef(onEvolved)
  const closeRef = useRef<HTMLButtonElement>(null)
  const autoStartedRef = useRef(false)

  const nextName = echoText(echoName(sequence.to, form, rebelType))
  const fromAppearance = echoAppearance(sequence.from, form, { rebelType })
  const toAppearance = echoAppearance(sequence.to, form, { rebelType })
  const active = phase !== 'ready' && phase !== 'complete'
  const showingNext = phase === 'revealing' || phase === 'named' || phase === 'complete'

  useEvolutionCanvas(phase, reduced, rootRef, starsRef, fxRef)

  useEffect(() => {
    onEvolvedRef.current = onEvolved
  }, [onEvolved])

  const schedule = useCallback((callback: () => void, delay: number) => {
    const timer = window.setTimeout(callback, delay)
    timersRef.current.push(timer)
    return timer
  }, [])

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer))
    timersRef.current = []
  }, [])

  const stopScore = useCallback(() => {
    stopScoreRef.current?.()
    stopScoreRef.current = null
  }, [])

  const stopHeartbeatScore = useCallback(() => {
    stopHeartbeatScoreRef.current?.()
    stopHeartbeatScoreRef.current = null
  }, [])

  const clearSequence = useCallback(() => {
    clearTimers()
    stopHeartbeatScore()
    stopScore()
  }, [clearTimers, stopHeartbeatScore, stopScore])

  const changePoem = useCallback((text: string, delay = 0) => {
    schedule(() => {
      setPoemVisible(false)
      schedule(() => {
        setPoemText(text)
        setPoemVisible(Boolean(text))
      }, 1400)
    }, delay)
  }, [schedule])

  const finishProgress = useCallback(() => {
    clearTimers()
    setPoemVisible(false)
    setPhase('complete')
    if (!notifiedRef.current) {
      notifiedRef.current = true
      onEvolvedRef.current(sequence.to)
    }
  }, [clearTimers, sequence.to])

  const skip = useCallback(() => {
    stopScore()
    finishProgress()
  }, [finishProgress, stopScore])

  useEffect(() => clearSequence, [clearSequence])

  useEffect(() => {
    if (phase !== 'heartbeat' || !soundOn) {
      stopHeartbeatScore()
      return
    }
    if (!stopHeartbeatScoreRef.current) stopHeartbeatScoreRef.current = startBirthScore(true, 0, bgmVolume)
  }, [phase, soundOn, bgmVolume, stopHeartbeatScore])

  useEffect(() => {
    if (!hasRun) return
    if (!soundOn) {
      stopScore()
      return
    }
    if (!stopScoreRef.current) stopScoreRef.current = startEvolutionScore(true, 0, bgmVolume)
  }, [hasRun, soundOn, bgmVolume, stopScore])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    closeRef.current?.focus()
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    if (startsWithHeartbeat) return
    changePoem(copy.intro, 1200)
  }, [startsWithHeartbeat, changePoem, copy.intro])

  const start = useCallback(() => {
    if (phase !== 'ready' && phase !== 'heartbeat') return
    clearTimers()
    setHasRun(true)
    setPoemVisible(false)
    stopHeartbeatScore()
    stopScore()
    if (soundOn) stopScoreRef.current = startEvolutionScore(true, 0, bgmVolume)
    if (reduced) {
      finishProgress()
      return
    }
    setPhase('gathering')
    changePoem(copy.gathering)
    schedule(() => {
      setPhase('orb')
      changePoem(copy.orb)
    }, 7000)
    schedule(() => {
      setPoemVisible(false)
      setPhase('whiteout')
    }, 11800)
    schedule(() => setPhase('white-poem'), 15200)
    schedule(() => setPhase('revealing'), 18200)
    schedule(() => setPhase('named'), 20800)
    schedule(finishProgress, 23200)
  }, [phase, clearTimers, reduced, finishProgress, soundOn, bgmVolume, stopHeartbeatScore, stopScore, changePoem, copy.gathering, copy.orb, schedule])

  const startRef = useRef(start)

  useEffect(() => {
    startRef.current = start
  }, [start])

  useEffect(() => {
    if (!autoStart || autoStartedRef.current) return
    autoStartedRef.current = true
    const timer = window.setTimeout(() => startRef.current(), startsWithHeartbeat ? 3600 : 0)
    return () => window.clearTimeout(timer)
  }, [autoStart, startsWithHeartbeat])

  const replay = () => {
    clearSequence()
    setPhase('ready')
    setPoemText('')
    setPoemVisible(false)
    changePoem(copy.intro)
  }

  return (
    <div ref={rootRef} className={`evolution-overlay shinka-evolution is-${phase}${birth ? ' is-birth-ritual' : ''}`} role="dialog" aria-modal="true" aria-label={echoText(copy.aria)}>
      <div className="shinka-scene">
        <canvas ref={starsRef} className="shinka-stars" aria-hidden="true" />
        <div className="shinka-godrays" />
        <div className="shinka-pillar" />
        <div className="shinka-clouds">
          <i className="shinka-cloud shinka-cloud-1" />
          <i className="shinka-cloud shinka-cloud-2" />
          <i className="shinka-cloud shinka-cloud-3" />
          <i className="shinka-cloud shinka-cloud-4" />
        </div>
        <div className={`shinka-stage from-stage-${sequence.from} to-stage-${sequence.to}`}>
          <div className="shinka-base-glow" />
          <i className="shinka-halo shinka-halo-1" />
          <i className="shinka-halo shinka-halo-2" />
          <i className="shinka-halo shinka-halo-3" />
          <img
            className="shinka-mon shinka-mon-current"
            src={fromAppearance.src}
            alt={echoText(fromAppearance.alt)}
            aria-hidden={showingNext}
            draggable="false"
          />
          <img className="shinka-mon shinka-mon-white" src={fromAppearance.src} alt="" aria-hidden="true" draggable="false" />
          <div className="shinka-orb" />
          <img
            className="shinka-mon shinka-mon-next"
            src={toAppearance.src}
            alt={echoText(toAppearance.alt)}
            aria-hidden={!showingNext}
            draggable="false"
          />
        </div>
      </div>

      <canvas ref={fxRef} className="shinka-fx" aria-hidden="true" />
      <div className="shinka-vignette" aria-hidden="true" />

      <div className="shinka-title" aria-hidden={active}>
        <h1>{copy.title}</h1>
        {copy.titleEnglish && <p>{copy.titleEnglish}</p>}
      </div>

      <div className={`shinka-poem ${poemVisible ? 'is-visible' : ''}`} aria-live="polite">{poemText}</div>

      <div className="shinka-name">
        {copy.nameSmall && <div className="shinka-name-small">{copy.nameSmall}</div>}
        <div className="shinka-name-big">{nextName}</div>
      </div>

      <header className="evolution-topbar shinka-topbar">
        <div>
          <span className="evolution-index">{echoText(copy.topbar)}</span>
          <span className="evolution-english">{birth ? 'ECHO BIRTH · A NEW LIFE' : `ECHO EVOLUTION · STAGE ${sequence.to}`}</span>
        </div>
        <div className="evolution-controls">
          <button type="button" className="icon-text-button" onClick={onToggleSound} aria-label={soundOn ? '音を消す' : '音をつける'} aria-pressed={soundOn}>
            {soundOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
            <span>{soundOn ? '音あり' : '音なし'}</span>
          </button>
          <button ref={closeRef} type="button" className="round-icon-button" onClick={onClose} aria-label={birth ? '誕生画面を閉じる' : '進化演出を閉じる'}>
            <X size={20} />
          </button>
        </div>
      </header>

      {phase === 'ready' && !autoStart && (
        <div className="shinka-actions">
          <button type="button" className="shinka-button" onClick={start}>
            {hasRun || replayOnly ? 'もう一度' : '進化'}
            <span className="shinka-button-sub">{hasRun || replayOnly ? 'ONCE MORE' : 'BEGIN'}</span>
          </button>
        </div>
      )}
      {active && <button type="button" className="shinka-skip" onClick={skip}>スキップ <ArrowRight size={15} /></button>}
      {phase === 'complete' && (
        <div className="evolution-aftercare shinka-aftercare">
          <button type="button" className="shinka-action shinka-action-primary" onClick={onClose}>{closeLabel ?? echoText('エコーに会いにいく')} <ArrowRight size={17} /></button>
          {!birth && <button type="button" className="shinka-action" onClick={replay}><RotateCcw size={15} /> もう一度</button>}
          {!birth && onMemories && <button type="button" className="shinka-action shinka-memory-action" onClick={onMemories}><BookOpen size={15} /> 記憶を見返す</button>}
        </div>
      )}

      <div className="shinka-whiteout" aria-hidden={phase !== 'whiteout' && phase !== 'white-poem'}>
        <div className="shinka-white-poem">{copy.whiteFirst}<br />{copy.whiteSecond}</div>
      </div>
      <span className="sr-only" aria-live="polite">{phase === 'complete' ? (birth ? echoText('エコーが生まれました。') : `${nextName}に進化しました。`) : ''}</span>
    </div>
  )
}
