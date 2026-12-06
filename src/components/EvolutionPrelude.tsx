import { siteUrl } from '@/lib/site-root'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { ArrowRight, ChevronLeft, Volume2, VolumeX, X } from 'lucide-react'
import { useEchoText } from '../lib/echo-name'
import './LearningPrelude.css'
import './EvolutionPrelude.css'

type EvolutionPreludeProps = {
  soundOn: boolean
  reduced: boolean
  bgmVolume: number
  onToggleSound: () => void
  onComplete: () => void
  onClose: () => void
}

type SceneId = 'concern' | 'awakening' | 'radiance'
type Phase = SceneId | 'handoff'

type StoryScene = {
  id: SceneId
  src: string
  alt: string
  speaker: 'player' | 'echo'
  title: string
  detail: string
  duration: number
}

const STORY_SCENES: StoryScene[] = [
  {
    id: 'concern',
    src: siteUrl('evolution-prelude/01-unwell.webp'),
    alt: '夜のすみかで、葉や耳を少ししおらせてうつむくエコーへ、一人称の両手を心配そうに伸ばしている',
    speaker: 'player',
    title: 'え、どうしたの？　体調悪いの？',
    detail: 'いつもより元気のないエコー。「様子が変だよ」と、そっと手を伸ばす。',
    duration: 8500,
  },
  {
    id: 'awakening',
    src: siteUrl('evolution-prelude/02-learning-power.webp'),
    alt: '一人称の手元の開いた学びの書から金色の光が立ちのぼり、エコーの胸に満ちて葉が持ち上がっていく',
    speaker: 'echo',
    title: 'ううん、だいじょうぶ。……ねえ、不思議なんだ。',
    detail: 'あなたに教えてもらった学びが、胸の中であたたかく光って、すごく力が湧いてくるの。',
    duration: 10000,
  },
  {
    id: 'radiance',
    src: siteUrl('evolution-prelude/03-growing-radiance.webp'),
    alt: '教えてもらった学びの光を胸に満たしたエコーが、葉を開き、少し大きくなりながら金色に輝いている',
    speaker: 'echo',
    title: 'もっと、成長できそうな気がする。',
    detail: '教えてもらった一つひとつが、いまのエコーを満たしていく。この光の先で、新しい姿に――。',
    duration: 9000,
  },
]

const STORY_SPARKS = Array.from({ length: 22 }, (_, index) => ({
  left: `${36 + ((index * 11) % 31)}%`,
  top: `${34 + ((index * 7) % 27)}%`,
  delay: `${1.4 + (index % 7) * 0.38}s`,
  duration: `${3.1 + (index % 4) * 0.5}s`,
  x: `${-72 + ((index * 37) % 148)}px`,
  y: `${-86 - ((index * 29) % 128)}px`,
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

export default function EvolutionPrelude({ soundOn, reduced, onToggleSound, onComplete, onClose }: EvolutionPreludeProps) {
  const [phase, setPhase] = useState<Phase>('concern')
  const [previousSceneIndex, setPreviousSceneIndex] = useState<number | null>(null)
  const [ready, setReady] = useState(false)
  const echoText = useEchoText()
  const rootRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const completedRef = useRef(false)
  const onCompleteRef = useRef(onComplete)
  const sceneIndex = phase === 'handoff' ? STORY_SCENES.length - 1 : STORY_SCENES.findIndex((scene) => scene.id === phase)
  const scene = STORY_SCENES[Math.max(0, sceneIndex)]
  const isStoryPlaying = phase !== 'handoff'

  const changePhase = useCallback((next: Phase) => {
    setPreviousSceneIndex(sceneIndex)
    setPhase(next)
  }, [sceneIndex])

  const finish = useCallback(() => {
    if (completedRef.current) return
    completedRef.current = true
    onCompleteRef.current()
  }, [])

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
  }, [previousSceneIndex, reduced, sceneIndex])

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

  useEffect(() => {
    if (!ready || reduced) return
    if (phase === 'handoff') {
      const timer = window.setTimeout(finish, 2000)
      return () => window.clearTimeout(timer)
    }
    const timer = window.setTimeout(() => {
      if (sceneIndex < STORY_SCENES.length - 1) changePhase(STORY_SCENES[sceneIndex + 1].id)
      else changePhase('handoff')
    }, scene.duration)
    return () => window.clearTimeout(timer)
  }, [changePhase, finish, phase, ready, reduced, scene.duration, sceneIndex])

  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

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
      className={`evolution-overlay learning-prelude evolution-prelude story-movie is-${phase}`}
      role="dialog"
      aria-modal="true"
      aria-label={echoText('教えた学びが力となり、エコーの進化へつながる三場面の水彩ストーリー')}
      aria-busy={!ready}
      data-phase={phase}
      data-evolution-prelude="true"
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
        <>
          <div className="story-title" aria-hidden={phase === 'handoff'}>
            <span>A SONG OF BECOMING</span>
            <h1>成長の予感</h1>
          </div>
          <div className="story-chapter" aria-hidden="true">
            <span>{String(sceneIndex + 1).padStart(2, '0')}</span>
            <i />
            <span>03</span>
          </div>

          <footer className="story-caption" aria-live="polite" aria-atomic="true">
            <div className="story-caption-copy" key={scene.id}>
              <small>{scene.speaker === 'player' ? 'あなた' : echoText('エコー')}</small>
              <p>{echoText(scene.title)}</p>
              <span>{echoText(scene.detail)}</span>
            </div>
            <div className="story-progress" aria-label={`三場面中、${sceneIndex + 1}場面目`}>
              {STORY_SCENES.map((item, index) => <i key={item.id} className={sceneIndex >= index ? 'is-lit' : ''} />)}
            </div>
          </footer>
        </>
      )}

      {!ready && (
        <div className="story-loading" role="status">
          <span>進化の物語を、そっと開いています</span>
          <i aria-hidden="true" />
        </div>
      )}

      <header className="evolution-topbar story-topbar">
        <div>
          <span className="evolution-index">{echoText('エコーの進化の物語')}</span>
          <span className="evolution-english">THE LIGHT WITHIN</span>
        </div>
        <div className="evolution-controls">
          <button type="button" className="icon-text-button" onClick={onToggleSound} aria-label={soundOn ? '音を消す' : '音をつける'} aria-pressed={soundOn}>
            {soundOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
            <span>{soundOn ? '音あり' : '音なし'}</span>
          </button>
          <button ref={closeRef} type="button" className="round-icon-button" onClick={onClose} aria-label="進化の物語を閉じる">
            <X size={20} />
          </button>
        </div>
      </header>

      {ready && isStoryPlaying && (
        <button type="button" className="story-skip" onClick={finish} aria-label="進化の物語をスキップして進化演出へ">
          スキップ <ArrowRight size={15} />
        </button>
      )}

      {ready && reduced && isStoryPlaying && (
        <div className="story-manual-nav" aria-label="静止モードの場面操作">
          <button type="button" onClick={goBack} disabled={sceneIndex === 0}><ChevronLeft size={15} /> 前の場面</button>
          <button type="button" onClick={goForward}>{sceneIndex === STORY_SCENES.length - 1 ? '進化演出へ' : '次の場面'} <ArrowRight size={15} /></button>
        </div>
      )}

      <div className="story-handoff-night" aria-hidden="true" />
      <div className="story-handoff-light" aria-hidden="true" />
      <span className="sr-only" aria-live="polite">{phase === 'handoff' ? '進化演出へ移ります。' : ''}</span>
    </div>
  )
}
