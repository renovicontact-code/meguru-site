import { siteUrl } from '@/lib/site-root'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { ArrowRight, ChevronLeft, Home, RotateCcw, Volume2, VolumeX, X } from 'lucide-react'
import { useEchoText } from '../lib/echo-name'
import { startLearningScore } from '../lib/sound'
import './LearningPrelude.css'

type LearningPreludeProps = {
  mode: 'evolution' | 'replay'
  soundOn: boolean
  reduced: boolean
  bgmVolume: number
  onToggleSound: () => void
  onComplete: () => void
  onClose: () => void
}

type SceneId = 'meeting' | 'learning' | 'sharing' | 'realizing'
type Phase = SceneId | 'handoff' | 'complete'

type StoryScene = {
  id: SceneId
  src: string
  alt: string
  duration: number
}

const STORY_SCENES: StoryScene[] = [
  {
    id: 'meeting',
    src: siteUrl('learning-story/01-meeting.webp'),
    alt: '一人称の手元で学びの書を持ち、少し元気のないEchoがその本を見つめている',
    duration: 9000,
  },
  {
    id: 'learning',
    src: siteUrl('learning-story/02-learning.webp'),
    alt: '一人称の手元に開いた本と書き留めたノート。スマホでは学習動画を再生し、Echoはまだ元気がない',
    duration: 11000,
  },
  {
    id: 'sharing',
    src: siteUrl('learning-story/03-sharing.webp'),
    alt: '一人称の膝の上に座ったEchoが同じ開いた本を見ながら、金色の光をまとって成長していく',
    duration: 11000,
  },
  {
    id: 'realizing',
    src: siteUrl('learning-story/04-realizing.webp'),
    alt: '一人称の手元の本の向こうで、元気を取り戻したEchoが自分の手と体を確かめている',
    duration: 8000,
  },
]

const STORY_SPARKS = Array.from({ length: 18 }, (_, index) => ({
  left: `${46 + ((index * 7) % 13)}%`,
  top: `${42 + ((index * 5) % 13)}%`,
  delay: `${1.8 + (index % 7) * 0.42}s`,
  duration: `${3.4 + (index % 4) * 0.45}s`,
  x: `${-54 + ((index * 31) % 112)}px`,
  y: `${-72 - ((index * 23) % 104)}px`,
  size: `${2 + (index % 3)}px`,
}))

function preloadImage(src: string) {
  return new Promise<void>((resolve) => {
    const image = new Image()
    const done = () => resolve()
    image.onload = () => {
      if (!image.decode) return done()
      void image.decode().catch(() => undefined).finally(done)
    }
    image.onerror = done
    image.src = src
  })
}

export default function LearningPrelude({ mode, soundOn, reduced, bgmVolume, onToggleSound, onComplete, onClose }: LearningPreludeProps) {
  const [phase, setPhase] = useState<Phase>('meeting')
  const [previousSceneIndex, setPreviousSceneIndex] = useState<number | null>(null)
  const [ready, setReady] = useState(false)
  const [run, setRun] = useState(0)
  const echoText = useEchoText()
  const rootRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const completedRef = useRef(false)
  const onCompleteRef = useRef(onComplete)
  const stopScoreRef = useRef<(() => void) | null>(null)
  const startedAtRef = useRef(0)
  const sceneIndex = phase === 'handoff' || phase === 'complete' ? STORY_SCENES.length - 1 : STORY_SCENES.findIndex((scene) => scene.id === phase)
  const scene = STORY_SCENES[Math.max(0, sceneIndex)]
  const isStoryPlaying = phase !== 'handoff' && phase !== 'complete'
  const changePhase = useCallback((next: Phase) => {
    setPreviousSceneIndex(sceneIndex)
    setPhase(next)
  }, [sceneIndex])

  useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])

  useLayoutEffect(() => {
    if (reduced || previousSceneIndex === null || previousSceneIndex === sceneIndex) return
    const pages = rootRef.current?.querySelectorAll<HTMLElement>('.story-page')
    const nextPage = pages?.[sceneIndex]
    const previousPage = pages?.[previousSceneIndex]
    if (!nextPage || !previousPage) return

    let frame = 0
    const startedAt = performance.now()
    const duration = 1800
    nextPage.style.opacity = '0'
    previousPage.style.opacity = '1'

    const draw = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / duration)
      const eased = progress * progress * (3 - 2 * progress)
      nextPage.style.opacity = String(eased)
      previousPage.style.opacity = String(1 - eased)
      if (progress < 1) {
        frame = window.requestAnimationFrame(draw)
      } else {
        nextPage.style.removeProperty('opacity')
        previousPage.style.removeProperty('opacity')
      }
    }
    frame = window.requestAnimationFrame(draw)

    return () => {
      window.cancelAnimationFrame(frame)
      nextPage.style.removeProperty('opacity')
      previousPage.style.removeProperty('opacity')
    }
  }, [previousSceneIndex, reduced, run, sceneIndex])

  useEffect(() => {
    let cancelled = false
    let timeoutId = 0
    const timeout = new Promise<void>((resolve) => {
      timeoutId = window.setTimeout(resolve, 8000)
    })
    void Promise.race([Promise.all(STORY_SCENES.map((item) => preloadImage(item.src))).then(() => undefined), timeout]).then(() => {
      window.clearTimeout(timeoutId)
      if (!cancelled) setReady(true)
    })
    return () => {
      cancelled = true
      window.clearTimeout(timeoutId)
    }
  }, [])

  const finish = useCallback(() => {
    if (completedRef.current) return
    completedRef.current = true
    if (mode === 'evolution') onCompleteRef.current()
    else setPhase('complete')
  }, [mode])

  useEffect(() => {
    if (!ready || reduced || phase === 'complete') return
    if (phase === 'handoff') {
      const timer = window.setTimeout(finish, 2000)
      return () => window.clearTimeout(timer)
    }
    const timer = window.setTimeout(() => {
      if (sceneIndex < STORY_SCENES.length - 1) changePhase(STORY_SCENES[sceneIndex + 1].id)
      else if (mode === 'evolution') changePhase('handoff')
      else finish()
    }, scene.duration)
    return () => window.clearTimeout(timer)
  }, [changePhase, finish, mode, phase, ready, reduced, run, scene.duration, sceneIndex])

  useEffect(() => {
    if (ready) startedAtRef.current = performance.now()
  }, [ready, run])

  useEffect(() => {
    stopScoreRef.current?.()
    stopScoreRef.current = null
    if (!ready || !soundOn) return
    const offset = Math.max(0, (performance.now() - startedAtRef.current) / 1000)
    const stop = startLearningScore(true, offset, bgmVolume)
    stopScoreRef.current = stop
    return () => {
      stop()
      if (stopScoreRef.current === stop) stopScoreRef.current = null
    }
  }, [soundOn, bgmVolume, ready, run])

  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const replay = () => {
    completedRef.current = false
    setPreviousSceneIndex(sceneIndex)
    setPhase('meeting')
    setRun((current) => current + 1)
  }

  const goBack = () => {
    if (sceneIndex <= 0 || !isStoryPlaying) return
    changePhase(STORY_SCENES[sceneIndex - 1].id)
  }

  const goForward = () => {
    if (!isStoryPlaying) return
    if (sceneIndex < STORY_SCENES.length - 1) changePhase(STORY_SCENES[sceneIndex + 1].id)
    else finish()
  }

  return (
    <div
      ref={rootRef}
      className={`evolution-overlay learning-prelude story-movie is-${phase} mode-${mode}`}
      role="dialog"
      aria-modal="true"
      aria-label={echoText('エコーに学びを伝えると生命力が届く、四場面の水彩ストーリー')}
      aria-busy={!ready}
      data-phase={phase}
      data-mode={mode}
    >
      <div className="story-pages">
        {STORY_SCENES.map((item, index) => (
          <figure
            key={item.id}
            className={`story-page ${sceneIndex === index ? 'is-active' : ''} ${previousSceneIndex === index && sceneIndex !== index ? 'is-leaving' : ''}`}
            aria-hidden={sceneIndex !== index}
          >
            <img src={item.src} alt={echoText(item.alt)} draggable="false" />
          </figure>
        ))}
      </div>
      <div className="story-paper-grain" aria-hidden="true" />
      <div className="story-vitality-light" aria-hidden="true" />
      <div className="story-sparks" aria-hidden="true">
        {STORY_SPARKS.map((spark, index) => (
          <i key={index} style={{
            '--story-spark-left': spark.left,
            '--story-spark-top': spark.top,
            '--story-spark-delay': spark.delay,
            '--story-spark-duration': spark.duration,
            '--story-spark-x': spark.x,
            '--story-spark-y': spark.y,
            '--story-spark-size': spark.size,
          } as CSSProperties} />
        ))}
      </div>

      {ready && (
        <div className="story-progress" aria-label={`四場面中、${sceneIndex + 1}場面目`}>
          {STORY_SCENES.map((item, index) => <i key={item.id} className={sceneIndex >= index ? 'is-lit' : ''} />)}
        </div>
      )}

      {!ready && (
        <div className="story-loading" role="status" aria-label="物語を読み込んでいます">
          <i aria-hidden="true" />
        </div>
      )}

      <header className="evolution-topbar story-topbar">
        <div className="evolution-controls">
          <button type="button" className="round-icon-button" onClick={onToggleSound} aria-label={soundOn ? '音を消す' : '音をつける'} aria-pressed={soundOn}>
            {soundOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
          </button>
          <button ref={closeRef} type="button" className="round-icon-button" onClick={onClose} aria-label="学びの物語を閉じる">
            <X size={20} />
          </button>
        </div>
      </header>

      {ready && isStoryPlaying && (
        <button
          type="button"
          className="story-skip"
          onClick={finish}
          aria-label={mode === 'evolution' ? '学びの物語をスキップして進化演出へ' : '学びの物語をスキップして最後の場面へ'}
        >
          <ArrowRight size={16} />
        </button>
      )}

      {ready && reduced && isStoryPlaying && (
        <div className="story-manual-nav" aria-label="静止モードの場面操作">
          <button type="button" onClick={goBack} disabled={sceneIndex === 0} aria-label="前の場面"><ChevronLeft size={16} /></button>
          <button type="button" onClick={goForward} aria-label={sceneIndex === STORY_SCENES.length - 1 ? (mode === 'evolution' ? '進化演出へ' : '物語をおえる') : '次の場面'}><ArrowRight size={16} /></button>
        </div>
      )}

      {phase === 'complete' && mode === 'replay' && (
        <div className="story-aftercare">
          <button type="button" className="story-replay-button" onClick={replay} aria-label="もう一度見る"><RotateCcw size={16} /></button>
          <button type="button" className="story-home-button" onClick={onClose} aria-label="すみかにもどる"><Home size={16} /></button>
        </div>
      )}

      <div className="story-handoff-night" aria-hidden="true" />
      <div className="story-handoff-light" aria-hidden="true" />
      <span className="sr-only" aria-live="polite">{phase === 'handoff' ? '進化演出へ移ります。' : ''}</span>
    </div>
  )
}
