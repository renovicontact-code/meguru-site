import { siteUrl } from '@/lib/site-root'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { CSSProperties, MouseEvent as ReactMouseEvent } from 'react'
import { Archive, ArrowRight, BookOpen, CircleHelp, Compass, HeartPulse, LayoutDashboard, LockKeyhole, Menu, Play, Plus, Settings2, Sparkles, Sprout, X } from 'lucide-react'
import AtmosphereCanvas from './AtmosphereCanvas'
import SanctuaryLightCanvas from './SanctuaryLightCanvas'
import AssetInstruments from './AssetInstruments'
import BookVisual from './BookVisual'
import DragonVitalCard from './DragonVitalCard'
import type { GenreId, Memory } from '../lib/data'
import { genreOf } from '../lib/data'
import type { EchoStage, FinancialEchoVitalityReaction } from '../lib/echo'
import { echoAppearance, echoName as getEchoName, financialEchoVitalityState } from '../lib/echo'
import { useEchoText } from '../lib/echo-name'
import type { SanctuaryTheme } from '../lib/sanctuary'
import { dragonVitalityAppearance } from '../lib/sanctuary'

const PORTRAIT_SIZE = { width: 941, height: 1672 }
const LANDSCAPE_SIZE = { width: 1672, height: 941 }
// 単一画像のすみかでは、縦画面は従来の構図を保ち、横画面は空を多めに切って
// 学び舎だけでなく手前の池・花壇・広場まで視界に入れる。
const SINGLE_COVER_POSITION_Y = 48
const LANDSCAPE_COVER_POSITION_Y = 60

export function sanctuaryCoverPositionY(width: number, height: number) {
  return width >= height ? LANDSCAPE_COVER_POSITION_Y : SINGLE_COVER_POSITION_Y
}

type FluidArtworkRect = { left: number; top: number; width: number; height: number }
export type FluidArtworkLayout = FluidArtworkRect & { blend: number }

type FluidSceneArtworkProps = {
  landscapeSrc: string
  portraitSrc: string
  className?: string
  objectPositionX?: number
  objectPositionY?: number
  onLayout?: (layout: FluidArtworkLayout) => void
}

export function fluidBlend(aspect: number) {
  // 極端な縦・横では片方だけを使い、中間では2枚を連続的にクロスフェードする。
  const t = Math.max(0, Math.min(1, (aspect - 0.82) / (1.32 - 0.82)))
  return t * t * (3 - 2 * t)
}

function containRect(boxW: number, boxH: number, image: typeof PORTRAIT_SIZE, positionY: number): FluidArtworkRect {
  const scale = Math.min(boxW / image.width, boxH / image.height)
  const width = image.width * scale
  const height = image.height * scale
  return { left: (boxW - width) * 0.5, top: (boxH - height) * positionY / 100, width, height }
}

export function FluidSceneArtwork({ landscapeSrc, portraitSrc, className = '', objectPositionX = 50, objectPositionY = 50, onLayout }: FluidSceneArtworkProps) {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const layoutCallbackRef = useRef(onLayout)
  layoutCallbackRef.current = onLayout
  // 縦横が同じソース（単一画像）のすみかでは、ぼかし余白を使わず全画面 cover で表示する。
  // 画像の比率は保ち、余裕のある空・芝生・左右の端を画面比に応じてトリミングする。
  const singleImage = landscapeSrc === portraitSrc
  const [blend, setBlend] = useState(() => singleImage ? 0 : fluidBlend(window.innerWidth / Math.max(1, window.innerHeight)))
  const [coverMode, setCoverMode] = useState(singleImage)
  const [singlePositionY, setSinglePositionY] = useState(SINGLE_COVER_POSITION_Y)

  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root) return
    const update = () => {
      const bounds = root.getBoundingClientRect()
      if (!bounds.width || !bounds.height) return
      if (singleImage) {
        const nextPositionY = sanctuaryCoverPositionY(bounds.width, bounds.height)
        setCoverMode(true)
        setSinglePositionY((current) => current === nextPositionY ? current : nextPositionY)
        setBlend(0)
        layoutCallbackRef.current?.({ left: 0, top: 0, width: bounds.width, height: bounds.height, blend: 0 })
        return
      }
      setCoverMode(false)
      const nextBlend = fluidBlend(bounds.width / bounds.height)
      setBlend((current) => Math.abs(current - nextBlend) < 0.0005 ? current : nextBlend)
      const portrait = containRect(bounds.width, bounds.height, PORTRAIT_SIZE, objectPositionY)
      const landscape = containRect(bounds.width, bounds.height, LANDSCAPE_SIZE, objectPositionY)
      const mix = (from: number, to: number) => from + (to - from) * nextBlend
      layoutCallbackRef.current?.({
        left: mix(portrait.left, landscape.left),
        top: mix(portrait.top, landscape.top),
        width: mix(portrait.width, landscape.width),
        height: mix(portrait.height, landscape.height),
        blend: nextBlend,
      })
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(root)
    return () => observer.disconnect()
  }, [objectPositionY, singleImage])

  const position = singleImage ? `${objectPositionX}% ${singlePositionY}%` : `${objectPositionX}% ${objectPositionY}%`
  return (
    <div ref={rootRef} className={`fluid-scene-artwork${coverMode ? ' is-cover' : ''} ${className}`} data-fluid-blend={blend.toFixed(3)} aria-hidden="true">
      {!coverMode && (
        <div className="fluid-scene-ambient">
          <img src={portraitSrc} alt="" style={{ opacity: 1 - blend, objectPosition: position }} draggable="false" decoding="async" />
          <img src={landscapeSrc} alt="" style={{ opacity: blend, objectPosition: position }} draggable="false" decoding="async" />
        </div>
      )}
      <div className="fluid-scene-main">
        <img src={portraitSrc} alt="" style={{ opacity: 1 - blend, objectPosition: position }} draggable="false" decoding="async" loading="eager" fetchPriority={singleImage ? 'high' : 'auto'} />
        {!singleImage && <img src={landscapeSrc} alt="" style={{ opacity: blend, objectPosition: position }} draggable="false" decoding="async" />}
      </div>
    </div>
  )
}

type DragonAct2Stage = 'not-started' | 'awaiting-learning' | 'ready-to-resume' | 'complete'

type SanctuaryProps = {
  stats: Record<GenreId, number>
  memories: Memory[]
  stage: EchoStage
  eggReceived: boolean
  dragonCompanion: boolean
  dragonAct2Stage: DragonAct2Stage
  dragonVitality: number
  salonLearningReady: boolean
  videoLearningCompleted: boolean
  storyLearningStep: 'video' | 'continue' | 'loop' | null
  videoResumeAvailable: boolean
  scene6Available: boolean
  scene7Available: boolean
  scene7HomeReady: boolean
  inheritanceAvailable: boolean
  scene8Available: boolean
  selfAnalysisCompleted: boolean
  scene8HomeReady: boolean
  scene9Available: boolean
  scene10Available: boolean
  form: GenreId
  theme: SanctuaryTheme
  reduced: boolean
  customName: string | null
  financialVitality: number
  financialVitalityReaction: FinancialEchoVitalityReaction | null
  onFinancialVitalityReactionSeen: () => void
  onToggleMotion: () => void
  onSettings: () => void
  onSalonLearning: () => void
  onVideoLearning: () => void
  onQuadrant2: () => void
  onMemory: () => void
  onEvolution: () => void
  onLearningStory: () => void
  onArchive: () => void
  onOverallManagement: () => void
  onBirth: () => void
  onTutorial: () => void
}

const NODE_POSITIONS = [
  { left: '27%', top: '24%' },
  { left: '70%', top: '19%' },
  { left: '82%', top: '43%' },
  { left: '22%', top: '57%' },
  { left: '51%', top: '13%' },
]

const RAINBOW_COLORS = ['#d88f83', '#e8b77e', '#eddccf', '#a8c9b2', '#afd2eb', '#d5dcff']

const ECHO_REACTIONS = [
  '「……すう。あたたかいね」',
  '「あなたの手のひら、おひさまみたい」',
  '「もっと、あなたの話を聞かせて」',
]

const EGG_REACTIONS = [
  '卵が、かすかに揺れた。',
  '殻の内側で、小さな命が動いた気がする。',
  '卵の表面が、ほんのりとあたたかい。',
]

const DRAGON_TOUCH_LINES = {
  '0-25': [
    '……すう。まだ、体を起こす力がないみたい。',
    '翼を広げられない。もう少し、休ませて。',
    '……力が足りない。学びのページを、もっと届けてほしい。',
  ],
  '26-50': [
    '少しだけ、体を起こせそう。触れてくれてありがとう。',
    '胸が、ゆっくりと上下している。力が戻りつつある。',
    '翼を少しだけ開けるよ。君の学びが届いている。',
  ],
  '51-75': [
    '目が、少し開いたよ。君の学びが届いているよ。',
    'さっきより、呼吸が楽になった。もう少しだけ休もう。',
    '顔を上げられるようになった。次の学びも、聞かせて。',
  ],
  '76-99': [
    'だいぶ、力が戻ってきた。あともう少しだね。',
    '翼を大きく広げられるよ。君の学びが力になっている。',
    'もう少しで完全に目覚めるよ。最後の学びを届けて。',
  ],
  '100': [
    '僕、元気になったよ。次は、記憶を開いてみよう。',
    '卵を届ける約束を、まだ覚えているよ。',
    'ここまで学びを届けてくれてありがとう。次の物語へ進もう。',
  ],
} as const

// 旧第1幕〜第4幕の導線は、新しい物語へ差し替えるまで非公開にする。
const LEGACY_STORY_ACTS_VISIBLE = false

const STORY_SCENE_LINKS = Array.from({ length: 10 }, (_, index) => {
  const scene = index + 1
  return {
    scene,
    href: scene <= 2 ? siteUrl('meguru/scene2/index.html?start=scene1') : siteUrl(`meguru/scene${scene}/index.html?preview=1`),
  }
})

export default function Sanctuary({ stats, memories, stage, eggReceived, dragonCompanion, dragonAct2Stage, dragonVitality, salonLearningReady, videoLearningCompleted, storyLearningStep, videoResumeAvailable, scene6Available, scene7Available, scene7HomeReady, inheritanceAvailable, scene8Available, selfAnalysisCompleted, scene8HomeReady, scene9Available, scene10Available, form, theme, reduced, customName, financialVitality, financialVitalityReaction, onFinancialVitalityReactionSeen, onToggleMotion, onSettings, onVideoLearning, onQuadrant2, onMemory, onEvolution, onLearningStory, onArchive, onOverallManagement, onBirth, onTutorial }: SanctuaryProps) {
  const echoText = useEchoText()
  const evolved = stage > 0
  const weakDragonCompanion = dragonCompanion && !eggReceived && !evolved
  const [storyBookCollected] = useState(() => {
    try {
      const progress = JSON.parse(localStorage.getItem('meguru-scene2-progress-v1') || '{}')
      return progress.bookCollected === true || typeof progress.completedAt === 'string'
    } catch {
      return false
    }
  })
  const showStoryBook = storyBookCollected && !weakDragonCompanion && !eggReceived && !evolved
  const hasDragonControls = weakDragonCompanion && (
    dragonAct2Stage === 'awaiting-learning'
    || dragonAct2Stage === 'ready-to-resume'
    || (dragonAct2Stage === 'complete' && dragonVitality < 100)
  )
  const financialEcho = evolved && form === 'financial'
  const ambientVitality = weakDragonCompanion ? dragonVitality : financialVitality
  const ambientRatio = Math.max(0, Math.min(100, ambientVitality)) / 100
  const backgroundRecovered = ambientVitality > 25
  const habitatVitalityStyle = {
    // 弱った0〜25％だけを暗めにし、26％以上では庭の通常表示へ戻す。
    '--habitat-lakeside-brightness': backgroundRecovered ? '1' : (0.7 + ambientRatio * 0.3).toFixed(3),
    '--habitat-lakeside-saturation': backgroundRecovered ? '1' : (0.55 + ambientRatio * 0.45).toFixed(3),
    '--habitat-lakeside-contrast': backgroundRecovered ? '1' : (1.06 - ambientRatio * 0.06).toFixed(3),
    '--habitat-eerie-opacity': backgroundRecovered ? '0' : (Math.pow(1 - ambientRatio, 1.4) * 0.42).toFixed(3),
  } as CSSProperties
  const vitalityState = financialEchoVitalityState(financialVitality)
  const evolutionBlocked = evolved && vitalityState.id !== 'normal'
  const memoryVitalityLabel = vitalityState.id === 'normal'
    ? '記憶は守られています'
    : vitalityState.id === 'low'
      ? '頁に汚れが出ています'
      : vitalityState.id === 'tired'
        ? '記憶の一部が欠損しています'
        : '記憶がかすれています'
  const latest = memories[0]
  const [reactionIndex, setReactionIndex] = useState(-1)
  const [eggReactionIndex, setEggReactionIndex] = useState(-1)
  const [latchedVitalityText, setLatchedVitalityText] = useState<string | null>(null)
  const [evolutionHintPulse, setEvolutionHintPulse] = useState(0)
  const [responding, setResponding] = useState(false)
  const [dragonInfoVisible, setDragonInfoVisible] = useState(false)
  const [dragonTouchCount, setDragonTouchCount] = useState(-1)
  const [sceneMenuOpen, setSceneMenuOpen] = useState(false)
  const [placeMenuOpen, setPlaceMenuOpen] = useState(false)
  const [placeMenuMounted, setPlaceMenuMounted] = useState(false)
  const [artworkLayout, setArtworkLayout] = useState<FluidArtworkLayout | null>(null)
  const responseTimer = useRef<number | null>(null)
  const placeMenuTimer = useRef<number | null>(null)
  const eggImgRef = useRef<HTMLImageElement | null>(null)
  const rootRef = useRef<HTMLElement | null>(null)
  const deskLayerRef = useRef<HTMLDivElement | null>(null)
  const sceneMenuRef = useRef<HTMLDivElement | null>(null)
  const sceneMenuTriggerRef = useRef<HTMLButtonElement | null>(null)
  const placeMenuRef = useRef<HTMLElement | null>(null)
  const placeLauncherRef = useRef<HTMLDivElement | null>(null)
  const placeMenuTriggerRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => () => {
    if (responseTimer.current) window.clearTimeout(responseTimer.current)
    if (placeMenuTimer.current) window.clearTimeout(placeMenuTimer.current)
  }, [])

  const closePlaceMenu = useCallback((restoreFocus = false) => {
    if (placeMenuTimer.current) window.clearTimeout(placeMenuTimer.current)
    setPlaceMenuOpen(false)
    if (reduced) {
      setPlaceMenuMounted(false)
    } else {
      placeMenuTimer.current = window.setTimeout(() => setPlaceMenuMounted(false), 190)
    }
    if (restoreFocus) placeMenuTriggerRef.current?.focus({ preventScroll: true })
  }, [reduced])

  const openPlaceMenu = useCallback(() => {
    if (placeMenuTimer.current) window.clearTimeout(placeMenuTimer.current)
    setSceneMenuOpen(false)
    setPlaceMenuMounted(true)
    if (reduced) setPlaceMenuOpen(true)
    else window.requestAnimationFrame(() => setPlaceMenuOpen(true))
  }, [reduced])

  const togglePlaceMenu = () => {
    if (placeMenuOpen) closePlaceMenu(true)
    else openPlaceMenu()
  }
  const choosePlace = (action: () => void) => {
    closePlaceMenu(false)
    action()
  }

  useEffect(() => {
    if (!sceneMenuOpen) return
    sceneMenuRef.current?.querySelector<HTMLAnchorElement>('a')?.focus({ preventScroll: true })
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setSceneMenuOpen(false)
      sceneMenuTriggerRef.current?.focus({ preventScroll: true })
    }
    const closeOnOutsidePress = (event: PointerEvent) => {
      if (!sceneMenuRef.current?.contains(event.target as Node)) setSceneMenuOpen(false)
    }
    document.addEventListener('keydown', closeOnEscape)
    document.addEventListener('pointerdown', closeOnOutsidePress)
    return () => {
      document.removeEventListener('keydown', closeOnEscape)
      document.removeEventListener('pointerdown', closeOnOutsidePress)
    }
  }, [sceneMenuOpen])

  useEffect(() => {
    if (!placeMenuOpen) return
    placeMenuRef.current?.querySelector<HTMLElement>('button:not(:disabled), a[href]')?.focus({ preventScroll: true })
  }, [placeMenuOpen])

  useEffect(() => {
    if (!placeMenuMounted) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      closePlaceMenu(true)
    }
    const closeOnOutsidePress = (event: PointerEvent) => {
      if (!placeLauncherRef.current?.contains(event.target as Node)) closePlaceMenu(false)
    }
    document.addEventListener('keydown', closeOnEscape)
    document.addEventListener('pointerdown', closeOnOutsidePress)
    return () => {
      document.removeEventListener('keydown', closeOnEscape)
      document.removeEventListener('pointerdown', closeOnOutsidePress)
    }
  }, [placeMenuMounted, closePlaceMenu])

  // 背景の2つの構図がなめらかに変わるのに合わせ、エコーの配置領域も連続的に補間する。
  const handleArtworkLayout = useCallback((layout: FluidArtworkLayout) => {
    setArtworkLayout(layout)
    const layer = deskLayerRef.current
    if (!layer) return
    layer.style.width = `${layout.width}px`
    layer.style.height = `${layout.height}px`
    layer.style.left = `${layout.left}px`
    layer.style.top = `${layout.top}px`
  }, [])

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const reset = () => {
      root.style.setProperty('--ui-pointer-x', '0px')
      root.style.setProperty('--ui-pointer-y', '0px')
    }
    if (reduced || !window.matchMedia('(pointer: fine)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      reset()
      return
    }
    let frame = 0
    const follow = (event: PointerEvent) => {
      if (frame) return
      frame = window.requestAnimationFrame(() => {
        const bounds = root.getBoundingClientRect()
        const x = ((event.clientX - bounds.left) / bounds.width - 0.5) * 18
        const y = ((event.clientY - bounds.top) / bounds.height - 0.5) * 12
        root.style.setProperty('--ui-pointer-x', `${x}px`)
        root.style.setProperty('--ui-pointer-y', `${y}px`)
        frame = 0
      })
    }
    root.addEventListener('pointermove', follow, { passive: true })
    root.addEventListener('pointerleave', reset)
    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      root.removeEventListener('pointermove', follow)
      root.removeEventListener('pointerleave', reset)
      reset()
    }
  }, [reduced])

  const touchEgg = () => {
    setEggReactionIndex((current) => (current + 1) % EGG_REACTIONS.length)
    if (reduced) return
    const img = eggImgRef.current
    if (!img) return
    img.animate(
      [
        { transform: 'rotate(0deg) scale(1, 1)' },
        { transform: 'rotate(-5deg) scale(0.97, 1.03)', offset: 0.25 },
        { transform: 'rotate(4.5deg) scale(1.02, 0.98)', offset: 0.5 },
        { transform: 'rotate(-2.5deg) scale(0.995, 1.005)', offset: 0.75 },
        { transform: 'rotate(0deg) scale(1, 1)' },
      ],
      { duration: 720, easing: 'ease-in-out' }
    )
  }

  // 進化ボタンは、ひらけないときもタップに応答して理由を知らせる（無反応に見せない）。
  const touchEvolution = () => {
    if (evolutionBlocked) {
      setEvolutionHintPulse((current) => current + 1)
      return
    }
    onEvolution()
  }

  // タップのたびに順番に表示する一言。金融エコーは今の調子の一言から始まる。
  const echoLines = financialEcho ? [vitalityState.quote, ...ECHO_REACTIONS] : ECHO_REACTIONS

  const touchEcho = () => {
    if (financialEcho && financialVitality === 0) {
      // 生命力0では、触れた動きだけを返し、セリフは表示しない。
      setLatchedVitalityText(null)
      setReactionIndex(-1)
    } else if (financialEcho && financialVitalityReaction) {
      // 生命力の変化メッセージが届いているときは、最初のタップでそれを見せる
      setLatchedVitalityText(financialVitalityReaction.text)
      onFinancialVitalityReactionSeen()
    } else {
      setLatchedVitalityText(null)
      setReactionIndex((current) => (current + 1) % echoLines.length)
    }
    setResponding(true)
    if (responseTimer.current) window.clearTimeout(responseTimer.current)
    responseTimer.current = window.setTimeout(() => setResponding(false), 1600)
  }

  const touchWeakDragon = (event: ReactMouseEvent<HTMLButtonElement>) => {
    if (dragonVitality < 25) {
      // 最も弱った状態では、状態カードや通常のセリフを出さず「…」だけを返す。
      setDragonInfoVisible(false)
      setDragonTouchCount(0)
    } else {
      setDragonInfoVisible(true)
      setDragonTouchCount((current) => current + 1)
    }
    if (reduced) return
    const image = event.currentTarget.querySelector('img')
    image?.animate(
      [
        { transform: 'translateY(0) rotate(0deg)' },
        { transform: 'translateY(-7px) rotate(-1deg)', offset: 0.32 },
        { transform: 'translateY(-3px) rotate(1deg)', offset: 0.68 },
        { transform: 'translateY(0) rotate(0deg)' },
      ],
      { duration: 560, easing: 'ease-out' }
    )
  }

  const defaultEchoName = getEchoName(stage, form)
  const echoName = customName ?? defaultEchoName
  const currentEchoAppearance = scene8HomeReady && stage === 1
    ? echoAppearance(stage, form)
    : financialEcho
      ? { src: vitalityState.image, alt: `金融資産エコー（${vitalityState.label}）` }
      : echoAppearance(stage, form)
  const dragonAppearance = dragonVitalityAppearance(dragonVitality)
  const nextDragonAppearance = dragonVitalityAppearance(Math.min(100, dragonVitality + 20))
  const dragonImageClass = dragonAppearance.band === '0-25' ? 'is-crouched' : 'is-vitality-recovering'

  useEffect(() => {
    if (!weakDragonCompanion || nextDragonAppearance.src === dragonAppearance.src) return
    // 現在の表示を優先し、贈与後に必要になる次の姿だけを空き通信で先読みする。
    const image = new Image()
    image.decoding = 'async'
    image.setAttribute('fetchpriority', 'low')
    image.src = nextDragonAppearance.src
  }, [weakDragonCompanion, dragonAppearance.src, nextDragonAppearance.src])
  const dragonAct2Href = weakDragonCompanion && dragonAct2Stage === 'complete'
    ? siteUrl('meguru/act2/index.html?resume=recovery')
    : siteUrl('meguru/act2/index.html')
  // 現在の進行から、次に必要な一つの操作を案内する。
  const nextTask = (() => {
    if (storyLearningStep === 'video') return { kind: 'video', title: '次の動画を学んでみよう', body: '「場所を選ぶ」から「動画で学習する」を選んでください。次の動画学習が開きます。' } as const
    if (storyLearningStep === 'continue') return { kind: 'video', title: '学習の続きへ進もう', body: '「場所を選ぶ」から動画学習を開き、学びのページをドラゴンに届けましょう。' } as const
    if (storyLearningStep === 'loop') return { kind: 'video', title: '次の動画で、エコーに力を', body: '「場所を選ぶ」から次の動画を学び、学びのページを与えて生命力を高めましょう。' } as const
    if (scene7Available) return { kind: 'scene7', title: '物語の続きを見届けよう', body: '「場所を選ぶ」から「物語の続き」を開き、シーン7を再生してください。' } as const
    if (scene7HomeReady && scene8Available && !scene8HomeReady) return { kind: 'self-analysis', title: '自己分析ワークを始めよう', body: selfAnalysisCompleted ? '「場所を選ぶ」から「卵の様子を見る」を開き、孵化を見届けましょう。' : '「場所を選ぶ」から「自己分析ワークを開く」を選びましょう。' } as const
    if (scene9Available) return { kind: 'scene9', title: 'Mr.Sからの招待を確認しよう', body: '「場所を選ぶ」から「Mr.Sからの招待」を開いてください。' } as const
    if (scene10Available) return { kind: 'scene10', title: 'エコーの成長を見届けよう', body: '「場所を選ぶ」から「成長を見届ける」を開いてください。' } as const
    if (scene6Available) return { kind: 'scene6', title: '回復後の記憶を開こう', body: '「回復後の記憶」を押して、エコーの記憶を確認してください。' } as const
    if (eggReceived && !evolved) return { kind: 'birth', title: 'エコーの進化先を選ぼう', body: '「進化先を選ぶ」を押して、卵の様子を確認してください。' } as const
    if (weakDragonCompanion && dragonAct2Stage === 'ready-to-resume') return { kind: 'archive', title: '学びのページを確認しよう', body: '「学びのページを見る」を押して、獲得したページをエコーに届けましょう。' } as const
    if (videoLearningCompleted && !storyLearningStep && !videoResumeAvailable) return { kind: 'quadrant2', title: '第2象限リストを開いてみよう', body: '「場所を選ぶ」から、新しく開いた「第2象限リスト」を選んでください。' } as const
    if (salonLearningReady || videoResumeAvailable) return { kind: 'video', title: '次の動画を学んでみよう', body: '「場所を選ぶ」から「動画で学習する」を選んでください。' } as const
    return { kind: 'scenes', title: '物語を始めよう', body: '右上のメニューから「シーン1」を選び、庭の物語を始めてください。' } as const
  })()
  const nextTaskCue = <span className="habitat-learning-signifier" aria-hidden="true" />
  const weakDragonLayout = weakDragonCompanion && artworkLayout ? (() => {
    const { width, height } = artworkLayout
    const positionY = sanctuaryCoverPositionY(width, height) / 100
    // 原画像の芝生（x=170, y=900）を基準に、画面内へ収まるよう縮尺と位置を調整する。
    const scale = Math.min(Math.max(width / 1024, height / 1536), (width * 0.9) / 680, (height * 0.58) / 478)
    const left = (width - 1024 * scale) * 0.5
    const top = (height - 1536 * scale) * positionY
    const rectWidth = 680 * scale
    const rectHeight = 478 * scale
    const centerX = left + (170 + 340) * scale
    const rawTop = top + 900 * scale
    const topLimit = height - 16 - rectHeight
    return {
      left: centerX - rectWidth / 2,
      top: Math.max(height * 0.16, Math.min(rawTop, topLimit)),
      width: rectWidth,
      height: rectHeight,
      bottom: 'auto',
      transform: 'none',
    } as CSSProperties
  })() : undefined
  // セリフはふれるまで表示せず、ふれるたびに次の一言へ進む。
  // 銀灰のドラゴンは、名前と生命力だけをタップ表示に切り替える。
  const whisper = weakDragonCompanion
    ? dragonTouchCount < 0
      ? null
      : dragonVitality < 25
        ? '…'
        : DRAGON_TOUCH_LINES[dragonAppearance.band][dragonTouchCount % DRAGON_TOUCH_LINES[dragonAppearance.band].length]
    : !evolved
      ? eggReactionIndex >= 0
        ? EGG_REACTIONS[eggReactionIndex]
        : null
    : financialEcho
      ? latchedVitalityText ?? (reactionIndex >= 0 ? echoLines[reactionIndex] : null)
      : reactionIndex >= 0
        ? echoLines[reactionIndex]
        : null

  return (
    <main ref={rootRef} style={habitatVitalityStyle} className={`sanctuary sanctuary-habitat theme-${theme} ${eggReceived ? 'has-egg' : 'is-awaiting-egg'} ${weakDragonCompanion ? 'has-weak-dragon' : ''} ${showStoryBook ? 'has-story-book' : ''} ${hasDragonControls ? 'has-dragon-controls' : ''} ${weakDragonCompanion && dragonVitality >= 100 ? 'is-dragon-recovered' : ''} ${evolved ? 'has-evolved' : ''} ${stage === 2 ? 'is-fully-evolved' : ''} ${responding ? 'is-responding' : ''}`}>
      <AtmosphereCanvas reduced={reduced} theme={theme} />
      <FluidSceneArtwork
        className="habitat-lakeside"
        landscapeSrc={siteUrl('meguru/assets/morning-garden.webp')}
        portraitSrc={siteUrl('meguru/assets/morning-garden.webp')}
        objectPositionY={54}
        onLayout={handleArtworkLayout}
      />
      <SanctuaryLightCanvas reduced={reduced} />
      <div className="habitat-desk-layer" ref={deskLayerRef}>
        <div className="habitat-companion" style={weakDragonLayout}>
          {eggReceived && (
            <span className="habitat-echo-name">
              <i />{echoName}
            </span>
          )}
          {financialEcho && (
            <button type="button" className={`habitat-memory-vitality is-${vitalityState.id}`} onClick={onMemory} aria-label={`生命力${financialVitality}。${memoryVitalityLabel}。記憶を確認する`}>
              <HeartPulse size={13} aria-hidden="true" />
              <span>生命力 {financialVitality}</span><i aria-hidden="true" />
              <small>{memoryVitalityLabel}</small><ArrowRight size={12} aria-hidden="true" />
            </button>
          )}
          <div className="habitat-echo-stage">
            <div className="habitat-ground-light" aria-hidden="true" />
            {showStoryBook && (
              <img
                className="habitat-story-book"
                src={siteUrl('meguru/scene2/assets/learning-book.png')}
                alt="手に入れた学びの書"
                width="1254"
                height="1254"
                draggable="false"
              />
            )}
            {eggReceived ? (
              <button
                type="button"
                className="habitat-echo-button"
                onClick={evolved ? touchEcho : touchEgg}
                aria-label={evolved ? echoText('エコーにふれる') : '卵にふれる'}
              >
                <img
                  ref={eggImgRef}
                  className={`habitat-echo-image ${evolved ? '' : 'is-egg'}`}
                  src={currentEchoAppearance.src}
                  alt={echoText(currentEchoAppearance.alt)}
                  draggable="false"
                  data-vitality={financialEcho ? financialVitality : undefined}
                  data-vitality-state={financialEcho ? vitalityState.id : undefined}
                  onError={financialEcho ? (event) => {
                    // 生命力別画像が公開環境にまだ無い場合でも、進化後の姿が消えないようにする。
                    const fallback = echoAppearance(stage, form).src
                    const image = event.currentTarget
                    if (!image.src.endsWith(fallback)) image.src = fallback
                  } : undefined}
                />
              </button>
            ) : weakDragonCompanion ? (
              <button
                type="button"
                className={`habitat-weak-dragon ${dragonImageClass}${dragonVitality >= 100 ? ' is-recovered' : ''}`}
                data-vitality-band={dragonAppearance.band}
                onClick={touchWeakDragon}
                aria-expanded={dragonInfoVisible}
                aria-controls={dragonInfoVisible ? 'habitat-dragon-info' : undefined}
                aria-label={`銀灰のドラゴン、生命力${dragonVitality}％。触れて反応を見る`}
              >
                <img
                  className={`${dragonImageClass}${dragonVitality >= 100 ? ' is-recovered' : ''}`}
                  src={dragonAppearance.src}
                  alt={dragonAppearance.alt}
                  width={dragonAppearance.width}
                  height={dragonAppearance.height}
                  loading="eager"
                  decoding="async"
                  fetchPriority="high"
                  draggable="false"
                  onError={(event) => {
                    const image = event.currentTarget
                    if (!image.src.endsWith(dragonAppearance.fallbackSrc)) image.src = dragonAppearance.fallbackSrc
                  }}
                />
                {dragonInfoVisible && <DragonVitalCard name="銀灰のドラゴン" vitality={dragonVitality} band={dragonAppearance.band} reduced={reduced} />}
              </button>
            ) : null}
            {responding && eggReceived && (
              <div className="habitat-response-burst" key={reactionIndex} aria-hidden="true">
                {Array.from({ length: 9 }, (_, index) => <i key={index} style={{ '--response-index': index } as CSSProperties} />)}
              </div>
            )}
          </div>
          {eggReceived ? (
            !evolved && (
              <button type="button" className={`habitat-touch-button${nextTask.kind === 'birth' ? ' is-next-task' : ''}`} onClick={onBirth}><Sparkles size={16} /> 進化先を選ぶ{nextTask.kind === 'birth' && nextTaskCue}</button>
            )
          ) : weakDragonCompanion ? (
            <div className="habitat-dragon-controls">
              {scene6Available && (
                <a className={`habitat-touch-button habitat-scene6-entry${nextTask.kind === 'scene6' ? ' is-next-task' : ''}`} href={siteUrl('meguru/scene6/index.html')} aria-label="ドラゴンと回復後の記憶をひらく"><BookOpen size={16} /> 回復後の記憶{nextTask.kind === 'scene6' && nextTaskCue}</a>
              )}
              {dragonAct2Stage === 'awaiting-learning' && (
                <button type="button" className="habitat-touch-button" onClick={onVideoLearning}><BookOpen size={16} /> 書架で動画を学ぶ</button>
              )}
              {dragonAct2Stage === 'ready-to-resume' && (
                <button type="button" className={`habitat-touch-button${nextTask.kind === 'archive' ? ' is-next-task' : ''}`} onClick={onArchive}><BookOpen size={16} /> 学びのページを見る{nextTask.kind === 'archive' && nextTaskCue}</button>
              )}
              {dragonAct2Stage === 'complete' && dragonVitality < 100 && (
                <>
                  <button type="button" className="habitat-touch-button is-secondary" onClick={onArchive}><BookOpen size={16} /> 学びのページを見る</button>
                </>
              )}
            </div>
          ) : null}
          {eggReceived && whisper && (
            <p key={whisper} className="habitat-whisper" aria-live="polite">{whisper}</p>
          )}
        </div>
      </div>
      {weakDragonCompanion && whisper && createPortal(
        <p key={whisper} className="habitat-whisper habitat-weak-dragon-whisper" aria-live="polite">{whisper}</p>,
        document.body
      )}
      <div className="habitat-sky-wash" aria-hidden="true" />
      {theme === 'rainbow' && (
        <svg className="habitat-rainbow" viewBox="0 0 620 330" aria-hidden="true">
          {RAINBOW_COLORS.map((color, index) => (
            <path key={color} d={`M${42 + index * 9} 310 A${268 - index * 9} ${268 - index * 9} 0 0 1 ${578 - index * 9} 310`} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" />
          ))}
        </svg>
      )}
      {theme === 'meteors' && (
        <div className="habitat-meteors" aria-hidden="true">
          {Array.from({ length: 8 }, (_, index) => (
            <i key={index} style={{ left: `${12 + ((index * 23) % 82)}%`, top: `${4 + ((index * 17) % 48)}%`, animationDelay: `${index * -1.37}s` } as CSSProperties} />
          ))}
        </div>
      )}
      {theme === 'eclipse' && <div className="habitat-eclipse" aria-hidden="true"><i /><span /></div>}
      <div className="habitat-light-shaft" aria-hidden="true" data-sunlight="continuous" />
      <div className="habitat-mist mist-far" aria-hidden="true" />
      <div className="habitat-mist mist-near" aria-hidden="true" />
      <div className="habitat-motes" aria-hidden="true">
        {Array.from({ length: 14 }, (_, index) => (
          <i
            key={index}
            style={{
              left: `${8 + ((index * 37) % 86)}%`,
              top: `${15 + ((index * 29) % 62)}%`,
              animationDelay: `${index * -0.73}s`,
            } as CSSProperties}
          />
        ))}
      </div>

      <header className={`sanctuary-header habitat-header${sceneMenuOpen ? ' is-scene-menu-open' : ''}`}>
        <div className="brand-mark">
          <img className="brand-site-icon" src={siteUrl('meguru-salon-icon.png')} alt="めぐるマネーサロン" />
        </div>
        <div className="sanctuary-header-actions">
          {LEGACY_STORY_ACTS_VISIBLE && (
            <>
              <a className="icon-text-button habitat-act-link habitat-act1-link" href={siteUrl('meguru/act1/index.html')} aria-label="第1幕「朝靄の出会い」を再生する">
                <Play size={17} /><span>第1幕</span>
              </a>
              <a className="icon-text-button habitat-act-link habitat-act2-link" href={dragonAct2Href} aria-label="第2幕「触れた記憶」を再生する">
                <Play size={17} /><span>第2幕</span>
              </a>
              {weakDragonCompanion && dragonVitality < 100 ? (
                <button type="button" className="icon-text-button habitat-act-link habitat-act3-link is-locked" disabled aria-label="第3幕はドラゴンの生命力が100％になると再生できます">
                  <LockKeyhole size={16} /><span>第3幕</span>
                </button>
              ) : (
                <a className="icon-text-button habitat-act-link habitat-act3-link" href={siteUrl('meguru/act3/index.html')} aria-label="第3幕「事故の記憶」を再生する">
                  <Play size={17} /><span>第3幕</span>
                </a>
              )}
              <a className="icon-text-button habitat-act-link habitat-act4-link" href={siteUrl('meguru/act4/index.html')} aria-label="第4幕「卵を託され、竜を見送る」を再生する">
                <Play size={17} /><span>第4幕</span>
              </a>
            </>
          )}
          <div className="scene-playback" ref={sceneMenuRef}>
            <button
              ref={sceneMenuTriggerRef}
              type="button"
              className={`round-icon-button scene-playback-trigger${nextTask.kind === 'scenes' ? ' is-next-task' : ''}`}
              aria-label={sceneMenuOpen ? 'シーンの個別再生メニューを閉じる' : 'シーン1〜10の個別再生メニューを開く'}
              aria-expanded={sceneMenuOpen}
              aria-controls="scene-playback-menu"
              onClick={() => setSceneMenuOpen((current) => !current)}
            >
              {sceneMenuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
              {nextTask.kind === 'scenes' && nextTaskCue}
            </button>
            {sceneMenuOpen && (
              <nav id="scene-playback-menu" className="scene-playback-menu" aria-label="シーン1〜10の個別再生">
                <span className="scene-playback-menu-title">シーンを個別再生</span>
                <div className="scene-playback-grid">
                  {STORY_SCENE_LINKS.map(({ scene, href }) => (
                    <a
                      key={scene}
                      className="scene-playback-link"
                      href={href}
                      aria-label={`シーン${scene}を個別再生する`}
                      onClick={() => setSceneMenuOpen(false)}
                    >
                      <span>シーン{scene}</span>
                      <Play size={13} strokeWidth={1.5} aria-hidden="true" />
                    </a>
                  ))}
                </div>
                <button
                  type="button"
                  className="scene-playback-link scene-playback-management"
                  aria-label="全体管理画面を開く"
                  onClick={() => {
                    setSceneMenuOpen(false)
                    onOverallManagement()
                  }}
                >
                  <span>全体管理</span>
                  <LayoutDashboard size={15} strokeWidth={1.5} aria-hidden="true" />
                </button>
              </nav>
            )}
          </div>
          <button type="button" className="icon-text-button" onClick={onTutorial} aria-label="使い方とチュートリアルを開く">
            <CircleHelp size={18} /><span>使い方</span>
          </button>
          <button type="button" className="icon-text-button" onClick={onSettings} aria-label="音声・演出・すみかの空を設定する">
            <Settings2 size={18} /><span>設定</span>
          </button>
        </div>
      </header>
      {reduced && (
        <div className="motion-restore-notice" role="status">
          <span>現在は静止モードです</span>
          <button type="button" onClick={onToggleMotion}><Play size={15} /> アニメーションを再生</button>
        </div>
      )}

      <div ref={placeLauncherRef} className={`habitat-place-launcher${placeMenuOpen ? ' is-open' : ''}${videoLearningCompleted ? ' has-quadrant2' : ''}`}>
        <button
          ref={placeMenuTriggerRef}
          type="button"
          className={`habitat-place-trigger${nextTask.kind === 'video' || nextTask.kind === 'quadrant2' ? ' is-next-task' : ''}`}
          aria-label={placeMenuOpen ? '場所の選択肢を閉じる' : '場所の選択肢を開く'}
          aria-expanded={placeMenuOpen}
          aria-controls="habitat-place-menu"
          onClick={togglePlaceMenu}
        >
          <Compass size={22} strokeWidth={1.4} aria-hidden="true" />
          <span><small>行き先メニュー</small><strong>場所を選ぶ</strong></span>
          {videoLearningCompleted && <em>新しい場所</em>}
          <Plus className="habitat-place-plus" size={20} aria-hidden="true" />
          {(nextTask.kind === 'video' || nextTask.kind === 'quadrant2') && nextTaskCue}
        </button>
        {placeMenuMounted && (
          <nav
            ref={placeMenuRef}
            id="habitat-place-menu"
            className={`habitat-place-menu${placeMenuOpen ? ' is-open' : ' is-closing'}${videoLearningCompleted ? '' : ' is-single-place'}`}
            aria-label="すみかの場所メニュー"
            aria-hidden={!placeMenuOpen}
          >
            <button
              type="button"
              className={nextTask.kind === 'video' ? `is-learning-ready${!storyLearningStep && videoResumeAvailable ? ' is-video-resume' : ''}` : ''}
              disabled={!salonLearningReady && !videoResumeAvailable}
              onClick={salonLearningReady || videoResumeAvailable ? () => choosePlace(onVideoLearning) : undefined}
              aria-label={storyLearningStep === 'video' || storyLearningStep === 'loop' ? 'めぐるマネーサロンで次の動画を学習する' : storyLearningStep === 'continue' ? 'めぐるマネーサロンから学習の続きを進める' : videoResumeAvailable ? '机から、再生途中の動画の続きを開く' : salonLearningReady ? '机へズームして、めぐるマネーサロンで学習する' : '物語を進めると、めぐるマネーサロンで学習できます'}
              title={storyLearningStep === 'video' || storyLearningStep === 'loop' ? '次の動画を学習する' : storyLearningStep === 'continue' ? '学習の続きを進める' : videoResumeAvailable ? '再生途中の動画の続きを開く' : salonLearningReady ? 'めぐるマネーサロンで学習する' : '物語を進めると開きます'}
            >
              <BookOpen size={18} strokeWidth={1.5} aria-hidden="true" />
              <span>{!storyLearningStep && videoResumeAvailable ? '動画の続きを再生' : '動画で学習する'}</span>
              {nextTask.kind === 'video' && nextTaskCue}
              <ArrowRight size={14} aria-hidden="true" />
            </button>
            {videoLearningCompleted && (
              <button type="button" className={`is-quadrant2 is-newly-unlocked${nextTask.kind === 'quadrant2' ? ' is-next-task' : ''}`} onClick={() => choosePlace(onQuadrant2)} aria-label="花壇へズームして、第2象限リストを開く">
                <Sprout size={18} strokeWidth={1.5} aria-hidden="true" />
                <span>第2象限リスト</span><small>NEW</small>
                {nextTask.kind === 'quadrant2' && nextTaskCue}
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            )}
            {!salonLearningReady && !videoResumeAvailable && !videoLearningCompleted && (
              <p className="habitat-place-empty">物語を進めると、動画学習と新しい場所が開きます。</p>
            )}
            {scene7Available && (
              <a className={`habitat-place-story-link${nextTask.kind === 'scene7' ? ' is-next-task' : ''}`} href={siteUrl('meguru/scene7/index.html')} aria-label="シーン7の続きを再生する" onClick={() => closePlaceMenu(false)}><BookOpen size={18} /><span>物語の続き</span><ArrowRight size={14} />{nextTask.kind === 'scene7' && nextTaskCue}</a>
            )}
            {scene9Available && (
              <a className={`habitat-place-story-link${nextTask.kind === 'scene9' ? ' is-next-task' : ''}`} href={siteUrl('meguru/scene9/index.html')} aria-label="Mr.Sからの招待を開く" onClick={() => closePlaceMenu(false)}><BookOpen size={18} /><span>Mr.Sからの招待</span><ArrowRight size={14} />{nextTask.kind === 'scene9' && nextTaskCue}</a>
            )}
            {scene10Available && (
              <a className={`habitat-place-story-link${nextTask.kind === 'scene10' ? ' is-next-task' : ''}`} href={siteUrl('meguru/scene10/index.html')} aria-label="成長を見届ける" onClick={() => closePlaceMenu(false)}><BookOpen size={18} /><span>成長を見届ける</span><ArrowRight size={14} />{nextTask.kind === 'scene10' && nextTaskCue}</a>
            )}
            {scene7HomeReady && !scene8HomeReady && (
              <section className="habitat-self-analysis" aria-label="次の主要タスク">
                <span>主要タスク</span>
                <h2>自己分析ワーク</h2>
                <p>あなたが大切にしたいことや、望む暮らしを見つめてみましょう。<br />ワークを終えると、卵が孵化します。</p>
                {scene8Available ? (
                  <a className={nextTask.kind === 'self-analysis' ? 'is-next-task' : ''} href={siteUrl('meguru/scene8/index.html')} onClick={() => closePlaceMenu(false)}>{selfAnalysisCompleted ? '卵の様子を見る' : '自己分析ワークを開く'}{nextTask.kind === 'self-analysis' && nextTaskCue}</a>
                ) : (
                  <button type="button" disabled title="卵を受け取ると開きます">自己分析ワークを開く</button>
                )}
                {inheritanceAvailable && <a href={siteUrl('echo-archive/index.html')} onClick={() => closePlaceMenu(false)}>受け継いだ学びを見る</a>}
              </section>
            )}
            {scene8HomeReady && (
              <section className="habitat-self-analysis" aria-label="エコーとのこれからの学び">
                <span>これからの学び</span>
                <h2>エコーと学びを続ける</h2>
                <p>現在の成長段階と記録を保ったまま、次の学びを開けます。</p>
                <button type="button" onClick={() => choosePlace(onVideoLearning)}>次の学びを開く</button>
                <button type="button" onClick={() => choosePlace(onMemory)}>エコーの記録を見る</button>
              </section>
            )}
          </nav>
        )}
        <section key={nextTask.title} className="habitat-self-analysis habitat-next-learning-guide habitat-next-step-dock" aria-label="次にやるべきこと">
          <span>次の一歩</span>
          <h2>{nextTask.title}</h2>
          <p>{nextTask.body}</p>
        </section>
      </div>

      <section
        className="habitat-world"
        aria-label={eggReceived ? `${echoName}がある雲海のすみか` : weakDragonCompanion ? '元気のないドラゴンがいる雲海のすみか' : '雲海のすみか'}
      >
        {evolved && (
          <div className="habitat-memory-field" aria-label="記憶の光">
            {memories.slice(0, 5).map((memory, index) => (
              <button
                type="button"
                className="habitat-memory-node"
                key={memory.id}
                style={NODE_POSITIONS[index]}
                onClick={onMemory}
                aria-label={`記憶を見る：${memory.title}`}
              >
                <i style={{ background: genreOf(memory.genre).color }} />
                <span>{memory.title}</span>
              </button>
            ))}
          </div>
        )}


        {evolved && latest && (
          <button type="button" className="habitat-latest-memory" onClick={onMemory} aria-label={`最近の記憶を見返す：${latest.title}`}>
            <BookVisual book={latest} compact />
            <span><small>RECENT MEMORY</small>{latest.title}<ArrowRight size={14} /></span>
          </button>
        )}
      </section>

      {evolved && (
        <aside className="habitat-dock" aria-label={echoText('エコーの成長と記録')}>
          <div className="habitat-dock-label"><span>育っている資産</span><small>ECHO'S GROWTH</small></div>
          <AssetInstruments stats={stats} reduced={reduced} compact />
          <div className="habitat-dock-actions">
            <nav className="habitat-nav" aria-label={echoText('エコーの記録')}>
              <button type="button" onClick={onLearningStory}><Play size={14} fill="currentColor" /><span>学びのひかりを見る</span></button>
              <button type="button" onClick={onMemory}><BookOpen size={16} /><span>記憶を見返す</span></button>
              <button type="button" onClick={touchEvolution} aria-disabled={evolutionBlocked || undefined} className={evolutionBlocked ? 'is-blocked' : undefined} aria-describedby={evolutionBlocked ? 'evolution-vitality-note' : undefined}><Play size={14} fill="currentColor" /><span>{stage === 2 ? '進化をもう一度見る' : 'さらなる進化'}</span></button>
            </nav>
            {evolutionBlocked && (
              <small key={evolutionHintPulse} className={`habitat-evolution-note ${evolutionHintPulse > 0 ? 'is-pulsing' : ''}`} id="evolution-vitality-note" role="status">{echoText(`いまのエコーは「${vitalityState.label}」のようす。生命力が「通常」に戻ると、進化の物語をひらけます`)}</small>
            )}
            <button type="button" className="habitat-archive-link" onClick={onArchive}><Archive size={17} /><span>記憶の回廊へ</span><ArrowRight size={15} /></button>
            <button type="button" className="primary-light-button habitat-create-button" onClick={onArchive}><BookOpen size={18} /> 学びのページをひらく</button>
          </div>
        </aside>
      )}
    </main>
  )
}
