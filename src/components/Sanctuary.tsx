import { siteUrl } from '@/lib/site-root'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { CSSProperties, MouseEvent as ReactMouseEvent, ReactNode } from 'react'
import { ArrowRight, BookMarked, BookOpen, CircleHelp, CirclePlay, Egg, Film, Gift, LayoutDashboard, LockKeyhole, Mail, MessagesSquare, Play, Plus, Settings, Sparkles, Sprout, X } from 'lucide-react'
import AtmosphereCanvas from './AtmosphereCanvas'
import SanctuaryLightCanvas from './SanctuaryLightCanvas'
import DragonShadow from './DragonShadow'
import { gardenSignSide } from '../lib/anniversary'
import { gardenImageProps } from '../lib/garden-size'
import DragonVitalCard from './DragonVitalCard'
import GardenTurtle from './GardenTurtle'
import type { TurtleDay } from '../lib/garden-turtle'
import DragonWhisper from './DragonWhisper'
import EchoBlink from './EchoBlink'
import type { GenreId, Memory } from '../lib/data'
import type { EchoStage, FinancialEchoVitalityReaction, FinancialEchoVitalityStateId } from '../lib/echo'
import { echoAppearance, echoGrowthLabel, echoName as getEchoName, financialEchoVitalityState, FIRST_ECHO_GROWTH_LABEL } from '../lib/echo'
import type { EchoExpression, EchoRebelTypeId } from '../lib/echo-art'
import { echoBlinkArt, echoExpressionArt, echoVitalityLevel, preloadEchoExpressions } from '../lib/echo-art'
import { useEchoText } from '../lib/echo-name'
import type { VitalityRise } from '../lib/echo-gifts'
import { prepareGiftBinding } from '../lib/gift-binding'
import type { SanctuaryTheme } from '../lib/sanctuary'
import { dragonBlinkArt, dragonFaceArt, dragonVitalityAppearance, preloadDragonFaces } from '../lib/sanctuary'
import type { DragonFace, DragonVitalityBand } from '../lib/sanctuary'
import { playCompanionTouchSound, playPlaceMenuSound, playStoryBookTouchSound, playVitalityRiseSound, soundUnlocked } from '../lib/sound'
import { endOffTime, offTimeArt, offTimeCompanion, openOffTime, SITE_REOPENED_EVENT } from '../lib/echo-off-time'
import type { OffTime } from '../lib/echo-off-time'
import { createLinePicker, ECHO_TAP_LINES, echoLineExpression, EGG_TAP_LINES, eggWarmth } from '../lib/companion-lines'
import './CompanionTouch.css'
import { newVideoCount } from '../lib/video-news'
import { SALON_CHAT_SEEN_EVENT, salonChatUnread } from '../lib/salon-chat'
import { ECHO_FEET_ART_Y, ECHO_FEET_CLEARANCE, SINGLE_COVER_POSITION_Y, sanctuaryCoverPositionY } from '../lib/sanctuary-cover'

const PORTRAIT_SIZE = { width: 941, height: 1672 }
const LANDSCAPE_SIZE = { width: 1672, height: 941 }

type FluidArtworkRect = { left: number; top: number; width: number; height: number }
export type FluidArtworkLayout = FluidArtworkRect & { blend: number }

type FluidSceneArtworkProps = {
  landscapeSrc: string
  portraitSrc: string
  className?: string
  objectPositionX?: number
  objectPositionY?: number
  onLayout?: (layout: FluidArtworkLayout) => void
  /** 背景の絵に重ねる、透明な絵（背景と同じ縦横比。背景が1枚の絵のときだけ） */
  overlaySrcs?: readonly string[] | null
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

// 重ねる絵が全部読み込めてから、そろって、そっと現れる。1枚でも読み込めなければ、何も出さない
export function SceneOverlay({ srcs, position, instant = false }: { srcs: readonly string[]; position: string; instant?: boolean }) {
  const [loaded, setLoaded] = useState<readonly string[]>([])
  const [failed, setFailed] = useState(false)
  if (failed) return null
  const ready = instant || srcs.every((src) => loaded.includes(src))
  return srcs.map((src) => (
    <img
      key={src}
      className="scene-overlay"
      {...gardenImageProps(src)}
      alt=""
      style={{ opacity: ready ? 1 : 0, objectPosition: position }}
      draggable="false"
      decoding="async"
      onLoad={() => setLoaded((list) => [...list, src])}
      onError={() => setFailed(true)}
    />
  ))
}

export function FluidSceneArtwork({ landscapeSrc, portraitSrc, className = '', objectPositionX = 50, objectPositionY = 50, onLayout, overlaySrcs = null }: FluidSceneArtworkProps) {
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
        <img {...gardenImageProps(portraitSrc)} alt="" style={{ opacity: 1 - blend, objectPosition: position }} draggable="false" decoding="async" loading="eager" fetchPriority={singleImage ? 'high' : 'auto'} />
        {!singleImage && <img src={landscapeSrc} alt="" style={{ opacity: blend, objectPosition: position }} draggable="false" decoding="async" />}
        {singleImage && overlaySrcs && <SceneOverlay key={overlaySrcs.join()} srcs={overlaySrcs} position={position} />}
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
  scene5Ready: boolean
  scene6Available: boolean
  vitalityRise: VitalityRise | null
  // 確認用（?off=…）：この番号の「ひとりの時間」の絵から始める
  offTimePreview?: number | null
  onVitalityRiseSeen: () => void
  /** 獲得したのに、まだエコーに与えていない学びのページの枚数（0 ならお知らせを出さない） */
  pendingGiftCount: number
  onGivePendingPages: () => void
  scene7Available: boolean
  scene7HomeReady: boolean
  inheritanceAvailable: boolean
  scene8Available: boolean
  selfAnalysisCompleted: boolean
  scene8HomeReady: boolean
  scene9Available: boolean
  scene6Completed: boolean
  scene9Completed: boolean
  scene10Available: boolean
  /** 途中でやめたシーン（public/meguru/scene-return.js の pending()）。「次の一歩」で続きから見られる */
  resumeScene: { label: string; path: string } | null
  form: GenreId
  rebelType: EchoRebelTypeId | null
  adolescentAsset: GenreId | null
  theme: SanctuaryTheme
  /** 記念日だけ、庭の絵に重ねる飾り（lib/anniversary.ts） */
  gardenDecoration: readonly string[] | null
  /** 庭を1年かけて横切る亀の、今日の位置。入会日が分からなければ null */
  turtle: TurtleDay | null
  reduced: boolean
  // オープニングが前に出ているあいだは、見えない後ろの空と光の動きを止める（オープニングの動きを軽くする）
  backgroundPaused?: boolean
  soundOn: boolean
  customName: string | null
  financialVitality: number
  financialVitalityReaction: FinancialEchoVitalityReaction | null
  onFinancialVitalityReactionSeen: () => void
  onToggleMotion: () => void
  onSettings: () => void
  onSalonLearning: () => void
  onVideoLearning: () => void
  onQuadrant2: () => void
  // 以前は生命力の帯から記憶の回廊へ移れた（いまは生命力をドラゴンと同じカードで見せるため、すみかからは使わない）
  onMemory?: () => void
  onEvolution: () => void
  // 「＋」の「進化」（進化の演出へ移り、ランダムに選んだ次の姿へ進化する）
  onEvolveEcho: () => void
  onLearningStory: () => void
  onArchive: () => void
  // 全体管理は管理者だけ。渡されないとき（一般の会員）は、シーンのメニューに出さない
  onOverallManagement?: () => void
  onBirth: () => void
  onTutorial: () => void
}

const RAINBOW_COLORS = ['#d88f83', '#e8b77e', '#eddccf', '#a8c9b2', '#afd2eb', '#d5dcff']

// 孵化したあとのエコーの生命力カードの STATUS（カードの見た目と動きは、最初のエコー＝ドラゴンと同じ）
const ECHO_VITAL_STATUS: Record<FinancialEchoVitalityStateId, string> = {
  normal: '元気に過ごしています',
  low: '少し元気がありません',
  tired: 'ぐったりしています',
  curled: 'うずくまって休んでいます',
}
// 卵には生命力がないので、カードには名前・進化段階と、この状態だけを出す
const EGG_VITAL_STATUS = '孵化のときを待っています'

// 進化するほど大きくなる（幼児期 1 → 反抗期 1.3 → 思春期 1.6。足もとを動かさずに大きくする）
const ECHO_STAGE_GROWTH: Record<number, number> = { 1: 1, 2: 1.3, 3: 1.6 }
// 孵化したエコーの基準の大きさ（幼児期）：はじめのドラゴン（芝生に置く枠の高さ）の半分ほど。芝生の上にちょこんと立つ大きさ。
const ECHO_DRAGON_HEIGHT_RATIO = 0.5
// 大きくなっても、名前が画面上端のロゴ・ボタンの帯にかからないよう、エコーの枠の上端はここより下に置く。
const ECHO_MIN_TOP = 96
// ふれたときの表情（笑顔・考えている表情）を見せておく時間。そのあと、いつもの顔に戻す。
const ECHO_FACE_MS = 3200
// 読み込めなかった表情の絵（公開先にまだ無いときなど）。ふれるたびに読み直して絵がちらつかないようにする。
const failedEchoFaceSrcs = new Set<string>()
// どの画面でも、いちばん大きい段階（思春期）まで成長が見えるよう、この倍率まで入る大きさを上限にする。
const ECHO_MAX_GROWTH = Math.max(...Object.values(ECHO_STAGE_GROWTH))
// はじめのドラゴンの絵（1351×1164）は、芝生の枠の横幅いっぱいに置かれる。
const DRAGON_ART_ASPECT = 1164 / 1351

// 原画像の芝生（x=170, y=900）に立つドラゴンの枠（680×478）を、画面内へ収まるようにする縮尺。
function lawnCompanionScale(width: number, height: number) {
  return Math.min(Math.max(width / 1024, height / 1536), (width * 0.9) / 680, (height * 0.58) / 478)
}

// エコーの絵の、描かれている部分の上端と下端（足もと）を、絵の高さに対する割合で測る。
// 絵ごとに下の透明な余白がちがう（0〜16％）ので、この下端を芝生に合わせると、どの姿も地面に立って見える。
type ArtInk = { top: number; bottom: number }
const artInkCache = new Map<string, ArtInk>()
// いま画面に反映されている、上下の移動量（translate）。計算した値が画面に反映されるまでには間があり、
// その間にもう一度測ることがあるので、もとの位置を求めるときは、計算した値ではなく、この実際の値を差し引く。
function appliedShiftY(companion: HTMLElement | null) {
  return parseFloat(companion?.style.translate.split(' ')[1] ?? '') || 0
}

// エコーの配置領域を、背景の絵が置かれている範囲に合わせる
function placeDeskLayer(layer: HTMLElement | null, layout: FluidArtworkLayout) {
  if (!layer) return
  layer.style.width = `${layout.width}px`
  layer.style.height = `${layout.height}px`
  layer.style.left = `${layout.left}px`
  layer.style.top = `${layout.top}px`
}

function measureArtInk(image: HTMLImageElement): ArtInk | null {
  const src = image.currentSrc || image.src
  const cached = artInkCache.get(src)
  if (cached) return cached
  const { naturalWidth, naturalHeight } = image
  if (!image.complete || !naturalWidth || !naturalHeight) return null
  const width = 160
  const height = Math.max(1, Math.round((width * naturalHeight) / naturalWidth))
  try {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return null
    context.drawImage(image, 0, 0, width, height)
    const alpha = context.getImageData(0, 0, width, height).data
    let first = -1
    let last = -1
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (alpha[(y * width + x) * 4 + 3] > 40) {
          if (first < 0) first = y
          last = y
          break
        }
      }
    }
    if (first < 0) return null
    const ink = { top: first / height, bottom: (last + 1) / height }
    artInkCache.set(src, ink)
    return ink
  } catch {
    return null
  }
}

// チュートリアルで次のシーンを再生するまでは、「次の一歩」に、そのシーンへ進むボタンを出す。
const NEXT_SCENE_HREFS: Partial<Record<string, string>> = {
  scene5: 'meguru/scene5/index.html',
  scene6: 'meguru/scene6/index.html',
  scene7: 'meguru/scene7/index.html',
  scene9: 'meguru/scene9/index.html',
  scene10: 'meguru/scene10/index.html',
}

// はじめのドラゴンにふれたときの一言と、それに合わせた表情（face。表情の絵がない段階には付けない）
const DRAGON_TOUCH_LINES: Record<DragonVitalityBand, readonly { text: string; face?: DragonFace }[]> = {
  '0-25': [
    { text: '……すう。まだ、体を起こす力がないみたい。' },
    { text: '翼を広げられない。もう少し、休ませて。' },
    { text: '……力が足りない。学びのページを、もっと届けてほしい。' },
  ],
  '26-50': [
    { text: '少しだけ、体を起こせそう。触れてくれてありがとう。' },
    { text: '胸が、ゆっくりと上下している。力が戻りつつある。' },
    { text: '翼を少しだけ開けるよ。君の学びが届いている。' },
  ],
  '51-75': [
    { text: '目が、少し開いたよ。君の学びが届いているよ。', face: 'open' },
    { text: 'さっきより、呼吸が楽になった。もう少しだけ休もう。', face: 'think' },
    { text: '顔を上げられるようになった。次の学びも、聞かせて。', face: 'smile' },
  ],
  '76-99': [
    { text: 'だいぶ、力が戻ってきた。あともう少しだね。', face: 'closed' },
    { text: '翼を大きく広げられるよ。君の学びが力になっている。', face: 'smile' },
    { text: 'もう少しで完全に目覚めるよ。最後の学びを届けて。', face: 'think' },
  ],
  '100': [
    { text: '僕、元気になったよ。次は、記憶を開いてみよう。', face: 'smile' },
    { text: '卵を届ける約束を、まだ覚えているよ。', face: 'think' },
    { text: 'ここまで学びを届けてくれてありがとう。次の物語へ進もう。', face: 'closed' },
  ],
}

type PlacePill = {
  key: string
  // ボタンの中に2行で表示する名前（つなげると「次の一歩」の案内文と同じ名前になる）
  lines: [string, string]
  note?: string
  tone: 'amber' | 'sage' | 'violet' | 'rose' | 'azure' | 'slate'
  icon: ReactNode
  badge?: string
  // 新着のお知らせ（チャットの未読・新着動画）。ボタンの右上に赤い印で出す
  alert?: { text: string; label: string; mention?: boolean }
  disabled?: boolean
  href?: string
  onSelect?: () => void
  ariaLabel: string
  title?: string
  cue?: boolean
  className?: string
}

// 「＋」は画面下の中央に置き、行き先は「＋」の上へ、中央に寄せた輪（楕円の上半分）に並べる。
// 角度は画面の座標で、180°＝左、270°＝真上、360°＝右。半径は CSS（--place-ring-rx / ry）が画面幅に合わせて決める。
// 内側の輪には、いつでもある行き先（学びの書・第2象限・動画・チャットルーム）を左から順に置く。設定は右上に常に出しておく。
// 外側の輪には、物語の進み具合で現れる行き先を、真上を中心に並べる。
function placeRingAngles(count: number, from: number, to: number): number[] {
  if (count <= 0) return []
  if (count === 1) return [270]
  if (count === 2) return [270 - (270 - from) * 0.55, 270 + (to - 270) * 0.55]
  return Array.from({ length: count }, (_, index) => from + ((to - from) * index) / (count - 1))
}

function placeOrbitLayout(innerCount: number, outerCount: number): Array<{ angle: number; ring: 0 | 1 }> {
  const outerSpread = outerCount >= 4 ? 48 : 40
  return [
    ...placeRingAngles(innerCount, 186, 354).map((angle) => ({ angle, ring: 0 as const })),
    ...placeRingAngles(outerCount, 270 - outerSpread, 270 + outerSpread).map((angle) => ({ angle, ring: 1 as const })),
  ]
}

// 旧第1幕〜第4幕の導線は、新しい物語へ差し替えるまで非公開にする。
// ─── すみかの相棒（弱ったドラゴン・エコー・卵）にふれたときの反応 ───
// 体の動き（ため→ふわっと持ち上がる→少し行き過ぎて落ち着く）、ふれた場所から広がる光の輪、
// 体の形に沿って走る光、舞い上がる光の粒と羽を重ねて再生する。
// 動かすのは transform（translate / scale / rotate の個別指定）と opacity だけにし、iPhone でも軽く保つ。
type CompanionTouchTone = 'sleepy' | 'dragon' | 'echo' | 'egg'

type CompanionToneSpec = {
  duration: number
  frames: Array<{ offset: number; translate: string; scale: string; rotate: string; easing?: string }>
  ripple: number
  rings: number
  glow: number
  motes: number
  rise: [number, number]
  moteDuration: [number, number]
  palette: string[]
}

const COMPANION_TOUCH_TONES: Record<CompanionTouchTone, CompanionToneSpec> = {
  // 生命力が25％未満の、眠るように弱ったドラゴン。小さく身じろぎして、ゆっくり息をつく。
  sleepy: {
    duration: 1500,
    frames: [
      { offset: 0, translate: '0px 0px', scale: '1 1', rotate: '0deg', easing: 'cubic-bezier(.3,0,.2,1)' },
      { offset: 0.14, translate: '0px 1px', scale: '1.012 0.986', rotate: '0deg', easing: 'cubic-bezier(.33,0,.2,1)' },
      { offset: 0.46, translate: '0px -4px', scale: '0.996 1.018', rotate: '-0.5deg', easing: 'cubic-bezier(.45,0,.3,1)' },
      { offset: 0.76, translate: '0px 0.5px', scale: '1.004 0.995', rotate: '0.2deg', easing: 'ease-in-out' },
      { offset: 1, translate: '0px 0px', scale: '1 1', rotate: '0deg' },
    ],
    ripple: 118,
    rings: 1,
    glow: 0.42,
    motes: 6,
    rise: [56, 100],
    moteDuration: [1700, 2300],
    palette: ['#ffd98e', '#fff1c9', '#e4d6ff'],
  },
  // 回復しはじめたドラゴン。ため→持ち上がる→軽く弾んで落ち着く。
  dragon: {
    duration: 1080,
    frames: [
      { offset: 0, translate: '0px 0px', scale: '1 1', rotate: '0deg', easing: 'cubic-bezier(.3,0,.2,1)' },
      { offset: 0.12, translate: '0px 2px', scale: '1.022 0.972', rotate: '0deg', easing: 'cubic-bezier(.2,.7,.25,1)' },
      { offset: 0.4, translate: '0px -12px', scale: '0.986 1.03', rotate: '-1.2deg', easing: 'cubic-bezier(.5,0,.6,1)' },
      { offset: 0.62, translate: '0px 2px', scale: '1.014 0.986', rotate: '0.5deg', easing: 'cubic-bezier(.25,.6,.3,1)' },
      { offset: 0.8, translate: '0px -2.5px', scale: '0.998 1.004', rotate: '-0.2deg', easing: 'ease-in-out' },
      { offset: 1, translate: '0px 0px', scale: '1 1', rotate: '0deg' },
    ],
    ripple: 132,
    rings: 2,
    glow: 0.55,
    motes: 8,
    rise: [80, 140],
    moteDuration: [1250, 1750],
    palette: ['#ffe3a3', '#ffd6e6', '#e7f1ff', '#dccdff'],
  },
  // 進化したエコー。しゃがんでから小さく跳ね、着地でつぶれて元に戻る。
  echo: {
    duration: 1020,
    frames: [
      { offset: 0, translate: '0px 0px', scale: '1 1', rotate: '0deg', easing: 'cubic-bezier(.3,0,.2,1)' },
      { offset: 0.12, translate: '0px 3px', scale: '1.05 0.94', rotate: '0deg', easing: 'cubic-bezier(.2,.75,.25,1)' },
      { offset: 0.38, translate: '0px -22px', scale: '0.96 1.06', rotate: '-2deg', easing: 'cubic-bezier(.55,0,.7,1)' },
      { offset: 0.58, translate: '0px 2px', scale: '1.045 0.955', rotate: '0.8deg', easing: 'cubic-bezier(.2,.7,.3,1)' },
      { offset: 0.74, translate: '0px -5px', scale: '0.99 1.012', rotate: '-0.3deg', easing: 'ease-in-out' },
      { offset: 0.88, translate: '0px 0.5px', scale: '1.004 0.996', rotate: '0deg', easing: 'ease-out' },
      { offset: 1, translate: '0px 0px', scale: '1 1', rotate: '0deg' },
    ],
    ripple: 128,
    rings: 2,
    glow: 0.6,
    motes: 10,
    rise: [96, 168],
    moteDuration: [1200, 1700],
    palette: ['#ffe3a3', '#fff4d6', '#cfe9ff', '#dccdff'],
  },
  // 卵。根元を支点に、ため→大きく揺れ→小さくなって止まる。
  egg: {
    duration: 1150,
    frames: [
      { offset: 0, translate: '0px 0px', scale: '1 1', rotate: '0deg', easing: 'cubic-bezier(.3,0,.2,1)' },
      { offset: 0.1, translate: '0px 1px', scale: '1.016 0.984', rotate: '-3deg', easing: 'cubic-bezier(.3,.6,.3,1)' },
      { offset: 0.3, translate: '0px -3px', scale: '0.994 1.01', rotate: '6deg', easing: 'ease-in-out' },
      { offset: 0.5, translate: '0px 0px', scale: '1 1', rotate: '-4.5deg', easing: 'ease-in-out' },
      { offset: 0.68, translate: '0px 0px', scale: '1 1', rotate: '2.6deg', easing: 'ease-in-out' },
      { offset: 0.84, translate: '0px 0px', scale: '1 1', rotate: '-1deg', easing: 'ease-in-out' },
      { offset: 1, translate: '0px 0px', scale: '1 1', rotate: '0deg' },
    ],
    ripple: 104,
    rings: 1,
    glow: 0.5,
    motes: 6,
    rise: [70, 118],
    moteDuration: [1300, 1800],
    palette: ['#fff1cc', '#dccdff', '#cfe9ff'],
  },
}

// 連続でふれたときは、前の動きの途中の姿勢から次の動きを始め、カクッと戻らないようにする。
const companionBodyAnimations = new WeakMap<Element, Animation>()
const MAX_COMPANION_FX_NODES = 48

// 画面のどこかに一度ふれたら run を呼ぶ（効果音を鳴らせるのは、タップやキー入力の中だけのため。iPhone では指を離したとき）。
// 戻り値を呼ぶと、待つのをやめる。
function onFirstGesture(run: () => void) {
  const types = ['touchend', 'pointerup', 'click', 'keydown'] as const
  let done = false
  const stop = () => types.forEach((type) => document.removeEventListener(type, handle, true))
  function handle() {
    if (done) return
    done = true
    stop()
    run()
  }
  types.forEach((type) => document.addEventListener(type, handle, true))
  return stop
}

function randomBetween(min: number, max: number) {
  return min + Math.random() * (max - min)
}

function playCompanionTouch({ event, image, layer, tone, reduced }: {
  // ふれた位置（キーボード操作や演出から呼ぶときは detail 0 で、体の中ほどから光る）
  event: Pick<ReactMouseEvent<HTMLElement>, 'detail' | 'clientX' | 'clientY'>
  image: HTMLImageElement | null
  layer: HTMLElement | null
  tone: CompanionTouchTone
  reduced: boolean
}) {
  if (!layer || typeof layer.animate !== 'function') return
  const spec = COMPANION_TOUCH_TONES[tone]
  const box = layer.getBoundingClientRect()
  if (!box.width || !box.height) return
  // キーボード操作（clientX が 0）のときは、体の中ほどから広がるようにする。
  const fromPointer = event.detail > 0 && (event.clientX !== 0 || event.clientY !== 0)
  const x = fromPointer ? Math.min(box.width, Math.max(0, event.clientX - box.left)) : box.width * 0.5
  const y = fromPointer ? Math.min(box.height, Math.max(0, event.clientY - box.top)) : box.height * 0.48

  // 古い光が残りすぎないよう、上限を超えた分から片づける。
  while (layer.childElementCount > MAX_COMPANION_FX_NODES) layer.firstElementChild?.remove()
  // 続けてふれたときは、前の後光と体の光を短く消してから新しい光を灯す（重なって明るくなりすぎないように）。
  layer.querySelectorAll<HTMLElement>(':scope > .companion-touch-aura:not([data-fading]), :scope > .companion-touch-glow:not([data-fading])').forEach((node) => {
    node.dataset.fading = 'true'
    node.animate([{ opacity: window.getComputedStyle(node).opacity }, { opacity: 0 }], { duration: 180, easing: 'ease-out', fill: 'forwards' })
  })

  const spawn = (className: string) => {
    const node = document.createElement('span')
    node.className = className
    layer.appendChild(node)
    return node
  }
  const removeAfter = (node: HTMLElement, animation: Animation) => {
    const cleanup = () => node.remove()
    animation.addEventListener('finish', cleanup)
    animation.addEventListener('cancel', cleanup)
  }

  // 体の形に沿った光。画像そのものを型（マスク）にして、ふれた場所から温かい光がにじむ。
  const imageSrc = image?.currentSrc || image?.src || ''
  if (imageSrc) {
    const mask = `url("${imageSrc.replace(/"/g, '%22')}")`
    // 体の後ろに、輪郭からあふれる金色の後光（ぼかした影絵）を灯す。淡い毛並みの上でも光が分かるように。
    if (!reduced) {
      const aura = spawn('companion-touch-aura')
      const shape = document.createElement('i')
      shape.style.setProperty('--touch-mask', mask)
      shape.style.setProperty('--touch-x', `${x}px`)
      shape.style.setProperty('--touch-y', `${y}px`)
      aura.appendChild(shape)
      removeAfter(aura, aura.animate(
        [{ opacity: 0 }, { opacity: spec.glow * 1.6, offset: 0.22 }, { opacity: spec.glow * 0.9, offset: 0.55 }, { opacity: 0 }],
        { duration: tone === 'sleepy' ? 1700 : 1300, easing: 'ease-out', fill: 'both' },
      ))
    }
    const glow = spawn('companion-touch-glow')
    glow.style.setProperty('--touch-mask', mask)
    glow.style.setProperty('--touch-x', `${x}px`)
    glow.style.setProperty('--touch-y', `${y}px`)
    if (!reduced) {
      // 毛並みの上を、斜めの光がひと筋なでていく。
      const sheen = document.createElement('i')
      glow.appendChild(sheen)
      sheen.animate(
        [{ transform: 'translate3d(-70%, 0, 0)' }, { transform: 'translate3d(70%, 0, 0)' }],
        { duration: tone === 'sleepy' ? 1300 : 980, delay: 90, easing: 'cubic-bezier(.35,0,.25,1)', fill: 'both' },
      )
    }
    const glowAnimation = glow.animate(
      reduced
        ? [{ opacity: 0 }, { opacity: spec.glow * 0.8, offset: 0.3 }, { opacity: 0 }]
        : [{ opacity: 0 }, { opacity: spec.glow, offset: 0.2 }, { opacity: spec.glow * 0.45, offset: 0.55 }, { opacity: 0 }],
      { duration: reduced ? 720 : tone === 'sleepy' ? 1500 : 1150, easing: 'ease-out', fill: 'both' },
    )
    removeAfter(glow, glowAnimation)
  }

  // サイト内の演出設定が「静止」のときは、光のにじみだけで応え、動きは加えない。
  if (reduced) return

  if (image && typeof image.animate === 'function') {
    const previous = companionBodyAnimations.get(image)
    const frames = spec.frames.map((frame) => ({ ...frame }))
    if (previous && previous.playState === 'running') {
      const computed = window.getComputedStyle(image)
      frames[0] = {
        ...frames[0],
        translate: computed.translate && computed.translate !== 'none' ? computed.translate : '0px 0px',
        scale: computed.scale && computed.scale !== 'none' ? computed.scale : '1 1',
        rotate: computed.rotate && computed.rotate !== 'none' ? computed.rotate : '0deg',
      }
    }
    previous?.cancel()
    const body = image.animate(frames, { duration: spec.duration })
    companionBodyAnimations.set(image, body)
  }

  // ふれた場所から広がる光の輪（中心のきらめき＋輪＋遅れて広がる淡い輪）。
  const spark = spawn('companion-touch-spark')
  spark.style.left = `${x}px`
  spark.style.top = `${y}px`
  spark.style.setProperty('--touch-size', `${spec.ripple * 0.62}px`)
  removeAfter(spark, spark.animate(
    [
      { opacity: 0, transform: 'translate(-50%, -50%) scale(.3)' },
      { opacity: 1, transform: 'translate(-50%, -50%) scale(.82)', offset: 0.24 },
      { opacity: 0, transform: 'translate(-50%, -50%) scale(1.18)' },
    ],
    { duration: tone === 'sleepy' ? 760 : 560, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'both' },
  ))
  for (let ring = 0; ring < spec.rings; ring += 1) {
    const node = spawn(`companion-touch-ring${ring > 0 ? ' is-echo' : ''}`)
    const size = spec.ripple * (ring > 0 ? 1.38 : 1)
    node.style.left = `${x}px`
    node.style.top = `${y}px`
    node.style.setProperty('--touch-size', `${size}px`)
    removeAfter(node, node.animate(
      [
        { opacity: 0, transform: 'translate(-50%, -50%) scale(.16, .13)' },
        { opacity: ring > 0 ? 0.55 : 0.95, transform: 'translate(-50%, -50%) scale(.42, .35)', offset: 0.14 },
        { opacity: 0, transform: 'translate(-50%, -50%) scale(1, .82)' },
      ],
      { duration: (tone === 'sleepy' ? 1250 : 960) + ring * 160, delay: ring * 140, easing: 'cubic-bezier(.16,.84,.3,1)', fill: 'both' },
    ))
  }

  // 光の粒と羽が、ゆらぎながら舞い上がって消える。
  for (let index = 0; index < spec.motes; index += 1) {
    const kind = index % 3 === 1 ? 'is-petal' : index % 3 === 2 ? 'is-twinkle' : 'is-dot'
    const mote = spawn(`companion-touch-mote ${kind}`)
    const startX = x + randomBetween(-0.16, 0.16) * box.width
    const startY = y + randomBetween(-14, 12)
    const rise = randomBetween(spec.rise[0], spec.rise[1])
    const drift = randomBetween(-34, 34)
    const sway = randomBetween(8, 20) * (Math.random() < 0.5 ? -1 : 1)
    const spin = kind === 'is-petal' ? randomBetween(-150, 150) : kind === 'is-twinkle' ? randomBetween(-60, 60) : 0
    const size = kind === 'is-dot' ? randomBetween(4, 7) : kind === 'is-petal' ? randomBetween(7, 10) : randomBetween(11, 15)
    mote.style.left = `${startX}px`
    mote.style.top = `${startY}px`
    mote.style.setProperty('--mote-size', `${size.toFixed(1)}px`)
    mote.style.setProperty('--mote-color', spec.palette[index % spec.palette.length])
    const peak = tone === 'sleepy' ? 0.85 : 1
    removeAfter(mote, mote.animate(
      [
        { opacity: 0, transform: 'translate(-50%, -50%) translate(0px, 0px) rotate(0deg) scale(.3)' },
        { opacity: peak, transform: `translate(-50%, -50%) translate(${drift * 0.3 + sway}px, ${-rise * 0.28}px) rotate(${spin * 0.3}deg) scale(1)`, offset: 0.22 },
        { opacity: peak * 0.8, transform: `translate(-50%, -50%) translate(${drift * 0.7 - sway * 0.6}px, ${-rise * 0.68}px) rotate(${spin * 0.7}deg) scale(.86)`, offset: 0.62 },
        { opacity: 0, transform: `translate(-50%, -50%) translate(${drift}px, ${-rise}px) rotate(${spin}deg) scale(.42)` },
      ],
      {
        duration: randomBetween(spec.moteDuration[0], spec.moteDuration[1]),
        delay: index * 45 + randomBetween(0, 90),
        easing: 'cubic-bezier(.22,.62,.32,1)',
        fill: 'both',
      },
    ))
  }
}

// 芝生に置かれた学びの書にふれたとき：ぐっと沈んでから跳ね、パタンと落ちたところでホコリが舞う。
// きれいになった本（生命力51以上の絵）のときは、ホコリの代わりに金色のきらめきが立つ。
// 本の絵は正方形いっぱいに描かれているので、下の辺（高さの約9割）を地面とみなす。
const STORY_BOOK_TOUCH_MS = 920
const STORY_BOOK_LANDING = 0.55
const STORY_BOOK_GROUND_Y = 0.9
const MAX_STORY_BOOK_FX_NODES = 72
const STORY_BOOK_FRAMES: Keyframe[] = [
  { offset: 0, translate: '0px 0px', scale: '1 1', rotate: '0deg', easing: 'cubic-bezier(.3,0,.2,1)' },
  { offset: 0.1, translate: '0px 2px', scale: '1.035 0.95', rotate: '0deg', easing: 'cubic-bezier(.2,.75,.25,1)' },
  { offset: 0.34, translate: '0px -18px', scale: '0.98 1.03', rotate: '-5deg', easing: 'cubic-bezier(.55,0,.75,.95)' },
  { offset: STORY_BOOK_LANDING, translate: '0px 1px', scale: '1.06 0.92', rotate: '1.5deg', easing: 'cubic-bezier(.2,.7,.3,1)' },
  { offset: 0.68, translate: '0px -4px', scale: '0.99 1.012', rotate: '-1deg', easing: 'ease-in-out' },
  { offset: 0.8, translate: '0px 0px', scale: '1.012 0.99', rotate: '0.5deg', easing: 'ease-in-out' },
  { offset: 0.9, translate: '0px -1px', scale: '1 1', rotate: '-0.2deg', easing: 'ease-out' },
  { offset: 1, translate: '0px 0px', scale: '1 1', rotate: '0deg' },
]

// 跳ねている途中でもう一度ふれたら、まだ来ていない着地（パタンの音と、地面のホコリ）は取り消して、
// 新しい跳ねの着地にだけ音とホコリを出す（本が宙にあるのに「パタン」と鳴らないように）。
type StoryBookLanding = { at: number; animations: Animation[]; cancelSound: (() => void) | null }
const storyBookLandings = new WeakMap<HTMLElement, StoryBookLanding>()

function playStoryBookTouch({ event, image, layer, reduced, clean, sound }: {
  event: Pick<ReactMouseEvent<HTMLElement>, 'detail' | 'clientX' | 'clientY'>
  image: HTMLImageElement | null
  layer: HTMLElement | null
  reduced: boolean
  clean: boolean
  // 音を鳴らし、まだ鳴っていない着地の音を止める関数を返す（音が出ないときは null）
  sound: () => (() => void) | null
}) {
  const pending = layer ? storyBookLandings.get(layer) : undefined
  if (layer) storyBookLandings.delete(layer)
  if (pending && performance.now() < pending.at) {
    for (const animation of pending.animations) animation.cancel()
    pending.cancelSound?.()
  }
  const cancelSound = sound()
  if (!layer || typeof layer.animate !== 'function') return
  const box = layer.getBoundingClientRect()
  if (!box.width || !box.height) return
  const width = box.width
  const height = box.height
  const groundY = height * STORY_BOOK_GROUND_Y
  // キーボード操作（clientX が 0）のときは、表紙の中ほどにふれたことにする。
  const fromPointer = event.detail > 0 && (event.clientX !== 0 || event.clientY !== 0)
  const touchX = fromPointer ? Math.min(width, Math.max(0, event.clientX - box.left)) : width * 0.5
  const touchY = fromPointer ? Math.min(height, Math.max(0, event.clientY - box.top)) : height * 0.5

  // 何度も続けてふれても、粒が増えすぎないように、古いものから消して新しい分の場所をあける。
  const groundPuffs = 11
  const specks = clean ? 12 : 14
  const burst = reduced ? 4 : 5 + groundPuffs + specks
  while (layer.firstElementChild && layer.childElementCount + burst > MAX_STORY_BOOK_FX_NODES) layer.firstElementChild.remove()
  const spawn = (className: string, x: number, y: number) => {
    const node = document.createElement('span')
    node.className = className
    node.style.left = `${x}px`
    node.style.top = `${y}px`
    layer.appendChild(node)
    return node
  }
  const removeAfter = (node: HTMLElement, animation: Animation) => {
    const cleanup = () => node.remove()
    animation.addEventListener('finish', cleanup)
    animation.addEventListener('cancel', cleanup)
  }
  const puffClass = `story-book-puff${clean ? ' is-clean' : ''}`
  const speckClass = `story-book-speck${clean ? ' is-clean' : ''}`

  // サイト内の演出設定が「静止」のときは、本は動かさず、足もとに淡いもやが出て消えるだけにする。
  if (reduced) {
    for (let index = 0; index < 4; index += 1) {
      const puff = spawn(puffClass, width * (0.2 + index * 0.2), groundY - randomBetween(0, 8))
      puff.style.setProperty('--puff-size', `${randomBetween(38, 52).toFixed(0)}px`)
      removeAfter(puff, puff.animate(
        [{ opacity: 0, transform: 'translate(-50%, -50%)' }, { opacity: 0.55, transform: 'translate(-50%, -50%)', offset: 0.3 }, { opacity: 0, transform: 'translate(-50%, -50%)' }],
        { duration: 900, easing: 'ease-out', fill: 'both' },
      ))
    }
    return
  }

  // 本の動き。続けてふれたときは、いまの姿勢から次の動きを始める（カクッと戻らないように）。
  if (image && typeof image.animate === 'function') {
    const previous = companionBodyAnimations.get(image)
    const frames = STORY_BOOK_FRAMES.map((frame) => ({ ...frame }))
    if (previous && previous.playState === 'running') {
      const computed = window.getComputedStyle(image)
      frames[0] = {
        ...frames[0],
        translate: computed.translate && computed.translate !== 'none' ? computed.translate : '0px 0px',
        scale: computed.scale && computed.scale !== 'none' ? computed.scale : '1 1',
        rotate: computed.rotate && computed.rotate !== 'none' ? computed.rotate : '0deg',
      }
    }
    previous?.cancel()
    companionBodyAnimations.set(image, image.animate(frames, { duration: STORY_BOOK_TOUCH_MS }))
  }

  // ふれた瞬間：表紙に積もったホコリが、ふれたところから少しだけ舞い上がる。
  for (let index = 0; index < 5; index += 1) {
    const puff = spawn(puffClass, touchX + randomBetween(-18, 18), touchY + randomBetween(-10, 10))
    const size = randomBetween(26, 40)
    const driftX = randomBetween(-28, 28)
    const rise = randomBetween(20, 42)
    puff.style.setProperty('--puff-size', `${size.toFixed(0)}px`)
    removeAfter(puff, puff.animate(
      [
        { opacity: 0, transform: 'translate(-50%, -50%) translate(0px, 0px) scale(.4)' },
        { opacity: 0.62, transform: `translate(-50%, -50%) translate(${driftX * 0.4}px, ${-rise * 0.4}px) scale(.85)`, offset: 0.25 },
        { opacity: 0, transform: `translate(-50%, -50%) translate(${driftX}px, ${-rise}px) scale(1.5)` },
      ],
      { duration: randomBetween(900, 1200), delay: index * 30, easing: 'cubic-bezier(.2,.6,.3,1)', fill: 'both' },
    ))
  }

  // パタンと落ちたところ：本の下の辺から、ホコリが地面をはうように左右へ広がって、ふわっと昇る。
  const landing = STORY_BOOK_TOUCH_MS * STORY_BOOK_LANDING - 20
  const landingAnimations: Animation[] = []
  for (let index = 0; index < groundPuffs; index += 1) {
    const along = 0.08 + (0.84 * index) / (groundPuffs - 1)
    const side = along < 0.5 ? -1 : 1
    const startX = width * along + randomBetween(-6, 6)
    const startY = groundY + randomBetween(-8, 4)
    const spread = (Math.abs(along - 0.5) * 2) * randomBetween(36, 66) + randomBetween(8, 16)
    const rise = randomBetween(14, 36)
    const size = randomBetween(40, 68)
    const puff = spawn(puffClass, startX, startY)
    puff.style.setProperty('--puff-size', `${size.toFixed(0)}px`)
    const groundAnimation = puff.animate(
      [
        { opacity: 0, transform: 'translate(-50%, -50%) translate(0px, 0px) scale(.35)' },
        { opacity: 0.92, transform: `translate(-50%, -50%) translate(${side * spread * 0.45}px, ${-rise * 0.3}px) scale(1)`, offset: 0.18 },
        { opacity: 0.5, transform: `translate(-50%, -50%) translate(${side * spread * 0.85}px, ${-rise * 0.75}px) scale(1.55)`, offset: 0.55 },
        { opacity: 0, transform: `translate(-50%, -50%) translate(${side * spread}px, ${-rise}px) scale(1.95)` },
      ],
      { duration: randomBetween(1150, 1650), delay: landing + randomBetween(0, 70), easing: 'cubic-bezier(.16,.7,.3,1)', fill: 'both' },
    )
    removeAfter(puff, groundAnimation)
    landingAnimations.push(groundAnimation)
  }

  // 日ざしの中を、細かなホコリの粒がきらきらとゆっくり昇っていく。
  for (let index = 0; index < specks; index += 1) {
    const startX = width * randomBetween(0.12, 0.88)
    const startY = groundY - randomBetween(0, height * 0.35)
    const rise = randomBetween(46, 120)
    const drift = randomBetween(-24, 24)
    const sway = randomBetween(6, 14) * (Math.random() < 0.5 ? -1 : 1)
    const speck = spawn(speckClass, startX, startY)
    speck.style.setProperty('--speck-size', `${randomBetween(2, clean ? 5 : 3.6).toFixed(1)}px`)
    const speckAnimation = speck.animate(
      [
        { opacity: 0, transform: 'translate(-50%, -50%) translate(0px, 0px)' },
        { opacity: 0.95, transform: `translate(-50%, -50%) translate(${drift * 0.3 + sway}px, ${-rise * 0.3}px)`, offset: 0.2 },
        { opacity: 0.35, transform: `translate(-50%, -50%) translate(${drift * 0.7 - sway}px, ${-rise * 0.7}px)`, offset: 0.62 },
        { opacity: 0.8, transform: `translate(-50%, -50%) translate(${drift * 0.85 + sway * 0.5}px, ${-rise * 0.86}px)`, offset: 0.78 },
        { opacity: 0, transform: `translate(-50%, -50%) translate(${drift}px, ${-rise}px)` },
      ],
      { duration: randomBetween(1900, 2900), delay: landing - 60 + index * 40 + randomBetween(0, 120), easing: 'cubic-bezier(.25,.5,.35,1)', fill: 'both' },
    )
    removeAfter(speck, speckAnimation)
    landingAnimations.push(speckAnimation)
  }
  storyBookLandings.set(layer, { at: performance.now() + landing, animations: landingAnimations, cancelSound })
}

const LEGACY_STORY_ACTS_VISIBLE = false

const STORY_SCENE_LINKS = Array.from({ length: 10 }, (_, index) => {
  const scene = index + 1
  return {
    scene,
    href: scene <= 2 ? siteUrl('meguru/scene2/index.html?start=scene1') : siteUrl(`meguru/scene${scene}/index.html?preview=1`),
  }
})

// 学びのページを与えて生命力が上がっていく間、エコー（ドラゴン）の体に光がたまっていく演出。
// 数値が上がる 1.55 秒に合わせて、体が「ぷわん」とふくらむたびに光の輪が広がり、足もとから光の粒が立ちのぼる。
// 上がりきったら（姿が変わるとき）、たまった光がはじける。
const SURGE_RING_DELAYS = [110, 510, 910, 1290]
const SURGE_SPARKS = Array.from({ length: 16 }, (_, index) => ({
  x: 18 + ((index * 37) % 64),
  delay: (index * 83) % 1250,
  size: 4 + (index % 3) * 2,
  drift: ((index % 5) - 2) * 9,
  rise: 70 + (index % 4) * 18,
}))

function VitalitySurge({ part }: { part: 'aura' | 'sparks' | 'burst' }) {
  if (part === 'aura') {
    return (
      <span className="vitality-surge is-aura" aria-hidden="true">
        {SURGE_RING_DELAYS.map((delay) => <i key={delay} style={{ '--surge-delay': `${delay}ms` } as CSSProperties} />)}
      </span>
    )
  }
  if (part === 'burst') {
    return (
      <span className="vitality-surge is-burst" aria-hidden="true">
        <i /><i /><b />
      </span>
    )
  }
  return (
    <span className="vitality-surge is-sparks" aria-hidden="true">
      {SURGE_SPARKS.map((spark, index) => (
        <i
          key={index}
          style={{ '--spark-x': `${spark.x}%`, '--spark-delay': `${spark.delay}ms`, '--spark-size': `${spark.size}px`, '--spark-drift': `${spark.drift}px`, '--spark-rise': `${spark.rise}px` } as CSSProperties}
        />
      ))}
    </span>
  )
}

// すみかのボタンの横に出す新着：チャットルームの未読と、動画で学習するの新着動画
function usePlaceAlerts() {
  const read = () => {
    let chat = { count: 0, mentions: 0 }
    try { chat = salonChatUnread() } catch { /* 数えられないときは印を出さない */ }
    return { video: newVideoCount(), chat: chat.count, mentions: chat.mentions }
  }
  const [alerts, setAlerts] = useState(read)
  useEffect(() => {
    const update = () => setAlerts((current) => {
      const next = read()
      return next.video === current.video && next.chat === current.chat && next.mentions === current.mentions ? current : next
    })
    const visible = () => { if (document.visibilityState === 'visible') update() }
    window.addEventListener('focus', update)
    window.addEventListener('pageshow', update)
    window.addEventListener('storage', update)
    window.addEventListener(SALON_CHAT_SEEN_EVENT, update)
    document.addEventListener('visibilitychange', visible)
    return () => {
      window.removeEventListener('focus', update)
      window.removeEventListener('pageshow', update)
      window.removeEventListener('storage', update)
      window.removeEventListener(SALON_CHAT_SEEN_EVENT, update)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [])
  return alerts
}

const alertCount = (count: number) => (count > 99 ? '99+' : String(count))

export default function Sanctuary({ stage, eggReceived, dragonCompanion, dragonAct2Stage, dragonVitality, salonLearningReady, videoLearningCompleted, storyLearningStep, videoResumeAvailable, scene5Ready, scene6Available, scene6Completed, vitalityRise, onVitalityRiseSeen, offTimePreview = null, pendingGiftCount, onGivePendingPages, scene7Available, scene7HomeReady, scene8Available, selfAnalysisCompleted, scene8HomeReady, scene9Available, scene9Completed, scene10Available, resumeScene, form, rebelType, adolescentAsset, theme, gardenDecoration, turtle, reduced, backgroundPaused = false, soundOn, customName, financialVitality, financialVitalityReaction, onFinancialVitalityReactionSeen, onToggleMotion, onSettings, onSalonLearning, onVideoLearning, onQuadrant2, onEvolveEcho, onArchive, onOverallManagement, onBirth, onTutorial }: SanctuaryProps) {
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
  // 孵化したあとは、どの形態のエコーも生命力をもつ（生命力ごとの絵は docs/echo-evolution.md）。
  const financialEcho = evolved
  const ambientVitality = weakDragonCompanion ? dragonVitality : financialVitality
  const ambientRatio = Math.max(0, Math.min(100, ambientVitality)) / 100
  const backgroundRecovered = ambientVitality > 25
  // 進化するたびに、エコーが大きくなる（幼児期 1 → 反抗期 1.3 → 思春期 1.6。足もとを動かさずに大きくする）
  const echoGrowth = evolved ? ECHO_STAGE_GROWTH[stage] ?? 1 : 1
  const habitatVitalityStyle = {
    '--echo-growth': String(echoGrowth),
    // 弱った0〜25％だけを暗めにし、26％以上では庭の通常表示へ戻す。
    '--habitat-lakeside-brightness': backgroundRecovered ? '1' : (0.7 + ambientRatio * 0.3).toFixed(3),
    '--habitat-lakeside-saturation': backgroundRecovered ? '1' : (0.55 + ambientRatio * 0.45).toFixed(3),
    '--habitat-lakeside-contrast': backgroundRecovered ? '1' : (1.06 - ambientRatio * 0.06).toFixed(3),
    '--habitat-eerie-opacity': backgroundRecovered ? '0' : (Math.pow(1 - ambientRatio, 1.4) * 0.42).toFixed(3),
  } as CSSProperties
  const vitalityState = financialEchoVitalityState(financialVitality)
  // ふれたときの一言（エコーは生命力の段階ごと、卵はふれた回数ごとに、src/lib/companion-lines.ts から選ぶ）
  const [echoLine, setEchoLine] = useState<string | null>(null)
  const [eggLine, setEggLine] = useState<string | null>(null)
  const [pickLine] = useState(() => createLinePicker())
  const eggTouches = useRef(0)
  // ふれるたびに、同じ一言でもセリフを出し直す（数秒で消えたセリフも、次にふれたら出る）
  const [whisperTap, setWhisperTap] = useState(0)
  // 元気いっぱい（生命力76〜100）のときにふれると、一言に合わせて少しのあいだ笑顔・考えている表情の絵に変わる
  const [echoFace, setEchoFace] = useState<EchoExpression | null>(null)
  const faceTimer = useRef<number | null>(null)
  // 表情の絵を見せているあいだは、足もとの位置をいつもの絵で測ったままにする（表情で足もとが動かないように）
  const lastBaseInk = useRef<ArtInk | null>(null)
  // エコーの大きさと、その頭の上に置く名前の位置（実際の画面の大きさから決める）
  const echoButtonRef = useRef<HTMLButtonElement | null>(null)
  const echoNameRef = useRef<HTMLSpanElement | null>(null)
  const [echoSize, setEchoSize] = useState<number | null>(null)
  const [echoNameLift, setEchoNameLift] = useState(0)
  const [offTimeNameLift, setOffTimeNameLift] = useState(0)
  // 孵化したエコーの足もとを芝生の上へ動かす量（px）
  const [echoFeetShift, setEchoFeetShift] = useState(0)
  // 足もとの光と影を、絵の足もと（描かれている部分の下端）へ動かす量（px、成長の倍率をかける前）。
  // 読み込みが終わった絵の src を覚えて、足もとを測りなおす。
  const [echoGroundShift, setEchoGroundShift] = useState(0)
  const [echoArtLoaded, setEchoArtLoaded] = useState('')
  // 生命力の段階が変わってから最初にふれたときは、その段階の「今の調子」の一言を見せる
  const quoteShownFor = useRef<string | null>(null)
  const [latchedVitalityText, setLatchedVitalityText] = useState<string | null>(null)
  const [responding, setResponding] = useState(false)
  const [dragonInfoVisible, setDragonInfoVisible] = useState(false)
  // 学びのページを与えて戻ってきたとき：'before' は与える前の生命力を見せている間、'rising' は数値が上がっていく間、
  // 'transforming' は上がりきったあと、エコーの姿が新しい絵に変わる間。
  // 孵化したあとのエコーも、ドラゴンと同じ生命力カードと演出で見せる。
  const [risePhase, setRisePhase] = useState<'idle' | 'before' | 'rising' | 'transforming'>(() => vitalityRise && (weakDragonCompanion || evolved) ? 'before' : 'idle')
  const [riseWhisper, setRiseWhisper] = useState<string | null>(null)
  // トップページを開いたまま「まとめて与える」で与えたときも、同じ演出を最初から見せる
  const [shownRise, setShownRise] = useState(vitalityRise)
  if (vitalityRise !== shownRise) {
    setShownRise(vitalityRise)
    if (vitalityRise && (weakDragonCompanion || evolved)) {
      setRisePhase('before')
      setRiseWhisper(null)
    }
  }
  // サイトを閉じて、また開いたとき：エコーがひとりで過ごしていた姿（「ひとりの時間」の絵）を見せる。ふれると、いつもの絵に戻る
  const offCompanion = offTimeCompanion({ stage, form, rebelType, asset: adolescentAsset, firstDragon: weakDragonCompanion, vitality: weakDragonCompanion ? dragonVitality : financialVitality })
  const [offTime, setOffTime] = useState<OffTime | null>(() => {
    if (offTimePreview !== null && offCompanion) return { who: offCompanion, pose: offTimePreview }
    return openOffTime(vitalityRise ? null : offCompanion)
  })
  // ふれて、いつもの絵に戻ったときの一言（次にふれるまで）
  const [offTimeLine, setOffTimeLine] = useState<string | null>(null)
  const [failedOffTimeSrc, setFailedOffTimeSrc] = useState<string | null>(null)
  // 学びのページを受け取って生命力が上がるときは、ひとりの時間は終わり
  useEffect(() => {
    if (!vitalityRise) return
    endOffTime()
    setOffTime(null)
    setOffTimeLine(null)
  }, [vitalityRise])
  // 画面を開いたまま長く離れて、戻ってきたとき（スマホで別のアプリを使っていたときなど）
  useEffect(() => {
    const reopen = () => {
      if (vitalityRise) return
      const next = openOffTime(offCompanion)
      setOffTime(next)
      if (!next) return
      setOffTimeLine(null)
      setDragonInfoVisible(false)
    }
    window.addEventListener(SITE_REOPENED_EVENT, reopen)
    return () => window.removeEventListener(SITE_REOPENED_EVENT, reopen)
  }, [offCompanion, vitalityRise])
  // まだ与えていない学びのページのお知らせ（生命力が上がる演出のあいだは、エコーを見てもらうため出さない）
  const giftNotice = pendingGiftCount > 0 && !vitalityRise
  useEffect(() => {
    if (!giftNotice) return
    const timer = window.setTimeout(prepareGiftBinding, 1500)
    return () => window.clearTimeout(timer)
  }, [giftNotice])
  // 効果音を鳴らせないまま戻ってきたとき（iPhone など）、ふれてもらうのを待っている間
  const [riseWaiting, setRiseWaiting] = useState(false)
  const dragonButtonRef = useRef<HTMLButtonElement | null>(null)
  const [dragonTouchCount, setDragonTouchCount] = useState(-1)
  // ふれたあと少しのあいだ、いまの一言に合わせた表情を見せる
  const [dragonFaceOn, setDragonFaceOn] = useState(false)
  const dragonFaceTimer = useRef<number | null>(null)
  const [sceneMenuOpen, setSceneMenuOpen] = useState(false)
  const [placeMenuOpen, setPlaceMenuOpen] = useState(false)
  const [placeMenuMounted, setPlaceMenuMounted] = useState(false)
  const [artworkLayout, setArtworkLayout] = useState<FluidArtworkLayout | null>(null)
  const responseTimer = useRef<number | null>(null)
  const placeMenuTimer = useRef<number | null>(null)
  const lockedNoteTimer = useRef<number | null>(null)
  const placeMenuOpenRef = useRef(false)
  const eggImgRef = useRef<HTMLImageElement | null>(null)
  // ふれたときの光の演出を重ねる層（中身は playCompanionTouch が直接作る）
  const echoFxRef = useRef<HTMLSpanElement | null>(null)
  const dragonFxRef = useRef<HTMLSpanElement | null>(null)
  const rootRef = useRef<HTMLElement | null>(null)
  const deskLayerRef = useRef<HTMLDivElement | null>(null)
  const sceneMenuRef = useRef<HTMLDivElement | null>(null)
  const sceneMenuTriggerRef = useRef<HTMLButtonElement | null>(null)
  const placeMenuRef = useRef<HTMLElement | null>(null)
  const placeLauncherRef = useRef<HTMLDivElement | null>(null)
  const placeMenuTriggerRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => () => {
    if (responseTimer.current) window.clearTimeout(responseTimer.current)
    if (faceTimer.current) window.clearTimeout(faceTimer.current)
    if (dragonFaceTimer.current) window.clearTimeout(dragonFaceTimer.current)
    if (placeMenuTimer.current) window.clearTimeout(placeMenuTimer.current)
    if (lockedNoteTimer.current) window.clearTimeout(lockedNoteTimer.current)
  }, [])

  // 閉じる音は、×・Esc・メニューの外を押して閉じたときだけ鳴らす（行き先を選んだときは移動先の演出に任せる）。
  const closePlaceMenu = useCallback((restoreFocus = false, withSound = true) => {
    if (placeMenuTimer.current) window.clearTimeout(placeMenuTimer.current)
    if (withSound && placeMenuOpenRef.current) playPlaceMenuSound(soundOn, 'close')
    placeMenuOpenRef.current = false
    setPlaceMenuOpen(false)
    if (reduced) {
      setPlaceMenuMounted(false)
    } else {
      placeMenuTimer.current = window.setTimeout(() => setPlaceMenuMounted(false), 420)
    }
    if (restoreFocus) placeMenuTriggerRef.current?.focus({ preventScroll: true })
  }, [reduced, soundOn])

  const openPlaceMenu = useCallback((pillCount: number) => {
    if (placeMenuTimer.current) window.clearTimeout(placeMenuTimer.current)
    playPlaceMenuSound(soundOn, 'open', pillCount)
    placeMenuOpenRef.current = true
    setSceneMenuOpen(false)
    setPlaceMenuMounted(true)
    if (reduced) setPlaceMenuOpen(true)
    else window.requestAnimationFrame(() => setPlaceMenuOpen(true))
  }, [reduced, soundOn])

  const togglePlaceMenu = () => {
    if (placeMenuOpen) closePlaceMenu(true)
    else openPlaceMenu(placePills.length)
  }
  const choosePlace = (action: () => void) => {
    closePlaceMenu(false, false)
    action()
  }

  // 鍵のかかった行き先は移動せず、鍵を小さく揺らして「まだ開かない」ことと開く条件（注記）を知らせる。
  // 注記は重なり合わないよう、ふれた行き先の分だけを少しのあいだ表示する。
  const nudgeLockedPlace = (pill: HTMLElement) => {
    const note = pill.querySelector<HTMLElement>('.habitat-place-pill-note')
    pill.closest('.habitat-place-orbit')?.querySelectorAll<HTMLElement>('.habitat-place-pill[data-note-visible]').forEach((other) => {
      if (other !== pill) delete other.dataset.noteVisible
    })
    pill.dataset.noteVisible = 'true'
    if (lockedNoteTimer.current) window.clearTimeout(lockedNoteTimer.current)
    lockedNoteTimer.current = window.setTimeout(() => { delete pill.dataset.noteVisible }, 2800)
    if (reduced) return
    pill.querySelector<HTMLElement>('.habitat-place-pill-lock')?.animate(
      [{ rotate: '0deg' }, { rotate: '-16deg', offset: 0.2 }, { rotate: '13deg', offset: 0.45 }, { rotate: '-7deg', offset: 0.7 }, { rotate: '0deg' }],
      { duration: 460, easing: 'ease-in-out' },
    )
    pill.querySelector<HTMLElement>('.habitat-place-pill-blob')?.animate(
      [{ translate: '0 0' }, { translate: '-3px 0', offset: 0.2 }, { translate: '3px 0', offset: 0.45 }, { translate: '-1.5px 0', offset: 0.7 }, { translate: '0 0' }],
      { duration: 380, easing: 'ease-in-out' },
    )
    note?.animate(
      [{ translate: '0 0', opacity: 1 }, { translate: '0 -2px', opacity: 1, offset: 0.35 }, { translate: '0 0', opacity: 1 }],
      { duration: 420, easing: 'ease-out' },
    )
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
      const target = event.target as Node
      if (!sceneMenuRef.current?.contains(target) && !sceneMenuTriggerRef.current?.contains(target)) setSceneMenuOpen(false)
    }
    document.addEventListener('keydown', closeOnEscape)
    document.addEventListener('pointerdown', closeOnOutsidePress)
    return () => {
      document.removeEventListener('keydown', closeOnEscape)
      document.removeEventListener('pointerdown', closeOnOutsidePress)
    }
  }, [sceneMenuOpen])

  // スマホでは、右下のチャットのボタンと新着の知らせが、メニューの「チャットルーム」に重なる。開いているあいだは隠す（floating-chat.css）
  useEffect(() => {
    document.documentElement.classList.toggle('is-place-menu-open', placeMenuOpen)
    return () => document.documentElement.classList.remove('is-place-menu-open')
  }, [placeMenuOpen])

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
    placeDeskLayer(deskLayerRef.current, layout)
  }, [])
  // 画面を開いた直後は、背景の絵のほうが先に組み立てられ、上の時点では配置領域がまだない。エコーの位置を測る前に、ここで合わせる
  useLayoutEffect(() => {
    if (artworkLayout) placeDeskLayer(deskLayerRef.current, artworkLayout)
  }, [artworkLayout])

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const reset = () => {
      root.style.setProperty('--ui-pointer-x', '0px')
      root.style.setProperty('--ui-pointer-y', '0px')
    }
    if (reduced || !window.matchMedia('(pointer: fine)').matches) {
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

  // 孵化したエコーは、はじめのドラゴンの絵の高さ（芝生の枠の横幅に合わせた高さ）の半分ほどを基準の大きさにする。
  const echoBaseSize = evolved && artworkLayout ? 680 * lawnCompanionScale(artworkLayout.width, artworkLayout.height) * DRAGON_ART_ASPECT * ECHO_DRAGON_HEIGHT_RATIO : null

  useLayoutEffect(() => {
    const button = echoButtonRef.current
    const stageBox = button?.parentElement
    const root = rootRef.current
    const layer = deskLayerRef.current
    if (!button || !stageBox || !root || !layer || echoBaseSize === null) {
      setEchoSize(null)
      setEchoNameLift(0)
      setEchoFeetShift(0)
      setEchoGroundShift(0)
      return
    }
    const measure = () => {
      if (!root.clientHeight || !layer.offsetHeight || !button.offsetHeight) return // まだ置かれていない（表示されていない）
      // 足もと（絵の描かれている部分の下端）は芝生の上に置き、大きさや進化の段階が変わっても動かさない。
      // 大きさは、はじめのドラゴンの半分ほどを基準に、思春期の大きさまで画面に収まる範囲にする。
      const rootBox = root.getBoundingClientRect()
      const buttonBox = button.getBoundingClientRect()
      // 絵は枠の中に contain で上下中央に置かれる。描かれている部分の上端と下端（足もと）の、枠の中での位置（割合）。
      const image = eggImgRef.current
      // 表情の絵を見せている間は、直前にいつもの絵で測った位置を使う（測れていなければ、枠いっぱいとして扱う）
      const showingFace = Boolean(image?.dataset.face)
      const ink = image ? (showingFace ? lastBaseInk.current : measureArtInk(image)) : null
      if (!showingFace && ink) lastBaseInk.current = ink
      let inkTop = 0
      let inkBottom = 1
      if (image && ink) {
        const boxHeight = button.offsetHeight
        const fitScale = Math.min(button.offsetWidth / image.naturalWidth, boxHeight / image.naturalHeight)
        const contentHeight = image.naturalHeight * fitScale
        const offset = (boxHeight - contentHeight) / 2
        inkTop = (offset + ink.top * contentHeight) / boxHeight
        inkBottom = (offset + ink.bottom * contentHeight) / boxHeight
      }
      const ground = stageBox.querySelector<HTMLElement>('.habitat-ground-light')
      if (ground) {
        const artFeet = button.offsetTop + inkBottom * button.offsetHeight
        setEchoGroundShift(Math.round(artFeet - (ground.offsetTop + ground.offsetHeight / 2)))
      }
      // 足もと（絵の下端）を、背景の絵の何もない芝生の上へ動かす（いまの移動量を差し引いた、もとの足もとから計算する）。
      // 池や植木鉢より手前（絵の y=ECHO_FEET_SAFE_ART_Y より下）は、sanctuaryCoverPositionY が「＋」の上に見せる。
      const width = root.clientWidth
      const height = root.clientHeight
      const artScale = Math.max(width / 1024, height / 1536)
      const bgTop = ((height - 1536 * artScale) * sanctuaryCoverPositionY(width, height)) / 100
      const feetY = Math.round(Math.min(bgTop + ECHO_FEET_ART_Y * artScale, height - ECHO_FEET_CLEARANCE))
      const naturalFeet = buttonBox.top + inkBottom * buttonBox.height - rootBox.top - appliedShiftY(button.closest<HTMLElement>('.habitat-companion'))
      setEchoFeetShift(feetY - Math.round(naturalFeet))
      const bottom = feetY
      const centerX = buttonBox.left + buttonBox.width / 2
      let minTop = ECHO_MIN_TOP
      // 左上の「次の一歩」がエコーの頭の上にかかる画面（スマホ・縦長のタブレット）では、その下までにする。
      const dockBox = root.querySelector<HTMLElement>('.habitat-next-step-dock')?.getBoundingClientRect()
      if (dockBox && dockBox.height > 0) {
        const half = (echoBaseSize * ECHO_MAX_GROWTH) / 4
        if (dockBox.right > centerX - half && dockBox.left < centerX + half) minTop = Math.max(minTop, dockBox.bottom - rootBox.top + 8)
      }
      const fit = Math.min((bottom - minTop) / ECHO_MAX_GROWTH, (root.clientWidth - 24) / ECHO_MAX_GROWTH)
      const size = Math.round(Math.max(110, Math.min(echoBaseSize, fit)))
      setEchoSize(size)
      // 名前は、大きくなったエコーの頭のすぐ上に置く（絵の上端の透明な余白ぶんだけ重ねる）。
      const name = echoNameRef.current
      if (!name) return
      const feet = stageBox.offsetTop + button.offsetTop + button.offsetHeight
      const artTop = feet - size * echoGrowth * (1 - inkTop)
      setEchoNameLift(Math.round(name.offsetTop + name.offsetHeight + 6 - artTop))
    }
    measure()
    // 登場の演出が終わったあとにも、足もとの位置を測りなおす
    const settle = window.setTimeout(measure, 700)
    const observer = new ResizeObserver(measure)
    observer.observe(button)
    observer.observe(root)
    observer.observe(layer)
    return () => {
      window.clearTimeout(settle)
      observer.disconnect()
    }
    // giftNotice：お知らせが出入りすると「次の一歩」の高さが変わるので、測りなおす
  }, [echoGrowth, echoBaseSize, echoArtLoaded, giftNotice])

  // 物語で受け取った学びの書（本の姿）も、孵化したエコーと同じ芝生の上に置く（下の「＋」には重ねない）。
  const storyBookRef = useRef<HTMLImageElement>(null)
  const storyBookFxRef = useRef<HTMLSpanElement>(null)
  const [storyBookShift, setStoryBookShift] = useState(0)
  useLayoutEffect(() => {
    const book = storyBookRef.current
    const root = rootRef.current
    const layer = deskLayerRef.current
    if (!showStoryBook || !book || !root || !layer) {
      setStoryBookShift(0)
      return
    }
    const measure = () => {
      const width = root.clientWidth
      const height = root.clientHeight
      if (!width || !height || !layer.offsetHeight || !book.offsetHeight) return
      // 本の絵は正方形の枠いっぱいに描かれているので、描かれている下端の割合をそのまま枠の高さに掛ける
      const inkBottom = measureArtInk(book)?.bottom ?? 1
      const rootBox = root.getBoundingClientRect()
      // ふれて跳ねている途中でも測りまちがえないよう、動かない外側のボタンの枠で測る
      const bookBox = (book.parentElement ?? book).getBoundingClientRect()
      // 本は少し傾けてあるので、外枠ではなく中心から下端を求める（いまの移動ぶんは差し引く）
      const center = (bookBox.top + bookBox.bottom) / 2 - rootBox.top - appliedShiftY(book.closest<HTMLElement>('.habitat-companion'))
      const naturalBottom = center + (inkBottom - 0.5) * book.offsetHeight
      const artScale = Math.max(width / 1024, height / 1536)
      const bgTop = ((height - 1536 * artScale) * sanctuaryCoverPositionY(width, height)) / 100
      const feetY = Math.min(bgTop + ECHO_FEET_ART_Y * artScale, height - ECHO_FEET_CLEARANCE)
      setStoryBookShift(Math.round(feetY - naturalBottom))
    }
    measure()
    const settle = window.setTimeout(measure, 700)
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    observer.observe(layer)
    book.addEventListener('load', measure)
    return () => {
      window.clearTimeout(settle)
      observer.disconnect()
      book.removeEventListener('load', measure)
    }
  }, [showStoryBook])

  // 生命力カードは、エコー（弱ったドラゴン）にふれると出て、それ以外のところにふれると消える（Esc キーでも消える）。
  // 生命力が上がっていく演出のあいだは、数値の動きを見せるため消さない。
  useEffect(() => {
    if (!dragonInfoVisible || risePhase !== 'idle') return
    const hide = (event: PointerEvent) => {
      const target = event.target
      if (target instanceof Node && (echoButtonRef.current?.contains(target) || dragonButtonRef.current?.contains(target))) return
      setDragonInfoVisible(false)
    }
    const hideOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDragonInfoVisible(false)
    }
    document.addEventListener('pointerdown', hide, true)
    document.addEventListener('keydown', hideOnEscape)
    return () => {
      document.removeEventListener('pointerdown', hide, true)
      document.removeEventListener('keydown', hideOnEscape)
    }
  }, [dragonInfoVisible, risePhase])

  // 芝生に置かれた学びの書にふれる（跳ねて、ホコリが舞う）
  const storyBookClean = dragonVitality >= 51
  const touchStoryBook = (event: ReactMouseEvent<HTMLButtonElement>) => {
    playStoryBookTouch({
      event,
      image: storyBookRef.current,
      layer: storyBookFxRef.current,
      reduced,
      clean: storyBookClean,
      sound: () => playStoryBookTouchSound(soundOn, reduced, storyBookClean),
    })
  }

  const touchEgg = (event: ReactMouseEvent<HTMLButtonElement>) => {
    setWhisperTap((count) => count + 1)
    eggTouches.current += 1
    // エコーと同じカードで、名前と進化段階（卵）を見せる
    setDragonInfoVisible(true)
    const warmth = eggWarmth(eggTouches.current)
    setEggLine(pickLine(`egg-${warmth}`, EGG_TAP_LINES[warmth]))
    playCompanionTouch({ event, image: eggImgRef.current, layer: echoFxRef.current, tone: 'egg', reduced })
    playCompanionTouchSound(soundOn, 'egg')
  }

  // 「ひとりの時間」の絵にふれたとき：いつもの絵に戻して、その絵に合わせた一言を返す（見せていなければ null）
  const leaveOffTime = () => {
    if (!shownOffTime) {
      setOffTimeLine(null)
      return null
    }
    const line = pickLine(`off-${shownOffTime.src}`, shownOffTime.lines)
    endOffTime()
    setOffTime(null)
    setOffTimeLine(line)
    return line
  }

  const touchEcho = (event: ReactMouseEvent<HTMLButtonElement>) => {
    // 生命力が上がる演出の間（ふれるのを待っている間も）は、ふれたときの反応を重ねない（ドラゴンと同じ）
    if (financialEcho && risePhase !== 'idle') return
    setRiseWhisper(null)
    setWhisperTap((count) => count + 1)
    // ふれると、生命力がいくつでも（0％でも）名前と生命力のカードを出す。
    if (financialEcho) setDragonInfoVisible(true)
    // 生命力0の金融エコーは、弱ったドラゴンと同じ小さな身じろぎで応える。
    playCompanionTouch({ event, image: eggImgRef.current, layer: echoFxRef.current, tone: financialEcho && financialVitality === 0 ? 'sleepy' : 'echo', reduced })
    playCompanionTouchSound(soundOn, financialEcho && financialVitality === 0 ? 'sleepy' : 'echo', financialEcho ? financialVitality : undefined)
    const offLine = leaveOffTime()
    let spoken: string | null = null
    if (offLine) {
      // 生命力の変化メッセージや「今の調子」の一言は、次にふれたときに見せる
      setLatchedVitalityText(null)
      setEchoLine(null)
    } else if (financialEcho && financialVitality === 0) {
      // 生命力0では、触れた動きだけを返し、セリフは表示しない。
      setLatchedVitalityText(null)
      setEchoLine(null)
    } else if (financialEcho && financialVitalityReaction) {
      // 生命力の変化メッセージが届いているときは、最初のタップでそれを見せる
      spoken = financialVitalityReaction.text
      setLatchedVitalityText(spoken)
      quoteShownFor.current = vitalityState.id
      onFinancialVitalityReactionSeen()
    } else {
      setLatchedVitalityText(null)
      if (quoteShownFor.current !== vitalityState.id) {
        quoteShownFor.current = vitalityState.id
        spoken = vitalityState.quote
      } else {
        spoken = pickLine(`echo-${vitalityState.id}`, ECHO_TAP_LINES[vitalityState.id])
      }
      setEchoLine(spoken)
    }
    // 元気いっぱいのときは、一言に合わせて笑顔・考えている表情・いつもの顔のどれかにし、少したったら、いつもの顔に戻す。
    // いつもの顔の一言では、前にふれたときの表情が残っていても、すぐいつもの絵に戻す。
    const tapFace = financialEcho ? echoLineExpression(spoken, vitalityState.id) : null
    const face = tapFace === 'smile' || tapFace === 'think' ? tapFace : null
    setEchoFace(face)
    if (faceTimer.current) window.clearTimeout(faceTimer.current)
    faceTimer.current = face ? window.setTimeout(() => setEchoFace(null), ECHO_FACE_MS) : null
    setResponding(true)
    if (responseTimer.current) window.clearTimeout(responseTimer.current)
    responseTimer.current = window.setTimeout(() => setResponding(false), 1600)
  }

  const touchWeakDragon = (event: ReactMouseEvent<HTMLButtonElement>) => {
    // 生命力が上がる演出の間（ふれるのを待っている間も）は、ふれたときの反応を重ねない
    if (risePhase !== 'idle') return
    setRiseWhisper(null)
    setWhisperTap((count) => count + 1)
    const offLine = leaveOffTime()
    if (dragonVitality < 25) {
      // 最も弱った状態では、状態カードや通常のセリフを出さず「…」だけを返す。
      setDragonInfoVisible(false)
      setDragonTouchCount(0)
    } else {
      setDragonInfoVisible(true)
      if (!offLine) setDragonTouchCount((current) => current + 1)
    }
    if (dragonFaceTimer.current) window.clearTimeout(dragonFaceTimer.current)
    setDragonFaceOn(!offLine)
    dragonFaceTimer.current = offLine ? null : window.setTimeout(() => setDragonFaceOn(false), ECHO_FACE_MS)
    // 眠るように弱っているあいだは小さな身じろぎ、回復しはじめたら持ち上がって弾む反応にする。
    playCompanionTouch({
      event,
      image: event.currentTarget.querySelector<HTMLImageElement>(':scope > img'),
      layer: dragonFxRef.current,
      tone: dragonVitality < 25 ? 'sleepy' : 'dragon',
      reduced,
    })
    playCompanionTouchSound(soundOn, dragonVitality < 25 ? 'sleepy' : 'dragon', dragonVitality)
  }

  const defaultEchoName = getEchoName(stage, form, rebelType)
  const echoName = customName ?? defaultEchoName
  // 生命力を見せる相手：孵化する前は弱ったドラゴン、孵化したあとはいまのエコー（カードと演出は同じ）。
  const companionVitality = weakDragonCompanion ? dragonVitality : financialVitality
  // 生命力が上がる演出の前は、与える前の値で見せる（演出が始まると、いまの値へ動く）。
  // もう100％で増えないときは、数字とメーターだけを少し下（from）から始めて、ぐんぐん上がるように見せる（保存する値は100％のまま）。
  const shownVitality = risePhase === 'before' && vitalityRise ? vitalityRise.from : companionVitality
  // 姿（絵）は、生命力が上がりきってから変える。上がっている間は、与える前の姿のまま。
  const artVitality = (risePhase === 'before' || risePhase === 'rising') && vitalityRise ? vitalityRise.before : companionVitality
  // 段階（幼児期・反抗期・思春期）× 形態・タイプ・資産 × 生命力4段階の絵を見せる。
  const currentEchoAppearance = echoAppearance(stage, form, { rebelType, asset: adolescentAsset, vitality: financialEcho ? artVitality : financialVitality })
  // ふれたときの表情の絵（生命力100％の姿だけ。生命力が上がる演出のあいだは、いつもの絵のまま）
  const echoFaceCandidate = financialEcho && echoFace && risePhase === 'idle' && stage >= 1
    ? echoExpressionArt({ stage: stage as 1 | 2 | 3, form, rebelType, asset: adolescentAsset, vitality: artVitality }, echoFace)
    : null
  // 一度読めなかった表情の絵は、次にふれたときも出そうとしない（いつもの絵のまま）
  const echoFaceArt = echoFaceCandidate && !failedEchoFaceSrcs.has(echoFaceCandidate.src) ? echoFaceCandidate : null
  const echoFaceStage = financialEcho && stage >= 1 ? stage as 1 | 2 | 3 : null
  const echoFaceReady = echoFaceStage !== null && artVitality >= 76
  // 元気いっぱいのあいだは、ふれた瞬間に表情が変わるよう、いまの姿の表情の絵を先に読み込んでおく
  useEffect(() => {
    if (!echoFaceReady || echoFaceStage === null) return
    preloadEchoExpressions({ stage: echoFaceStage, form, rebelType, asset: adolescentAsset })
  }, [echoFaceReady, echoFaceStage, form, rebelType, adolescentAsset])
  // STATUS は、ドラゴンのカードと同じく、姿が変わるときに新しい状態へ切り替える
  const echoVitalStatus = ECHO_VITAL_STATUS[financialEchoVitalityState(artVitality).id]
  const dragonAppearance = dragonVitalityAppearance(artVitality)
  const nextDragonAppearance = dragonVitalityAppearance(risePhase === 'before' || risePhase === 'rising' ? dragonVitality : Math.min(100, dragonVitality + 20))
  // ふれたときの一言と、その表情の絵（読めなかった絵は出さず、いつもの絵のまま）
  const dragonLines = DRAGON_TOUCH_LINES[dragonAppearance.band]
  const dragonLine = dragonTouchCount < 0 ? null : dragonLines[dragonTouchCount % dragonLines.length]
  const dragonFace = dragonFaceOn && risePhase === 'idle' && dragonLine?.face ? dragonLine.face : null
  const dragonFaceCandidate = dragonFace ? dragonFaceArt(dragonAppearance, dragonFace) : null
  const shownDragonFace = dragonFaceCandidate && !failedEchoFaceSrcs.has(dragonFaceCandidate.src) ? dragonFaceCandidate : null
  // いまの姿の表情の絵を、先に読み込んでおく
  useEffect(() => {
    if (weakDragonCompanion) preloadDragonFaces(artVitality)
  }, [weakDragonCompanion, artVitality])
  // 「ひとりの時間」の絵。いつもの絵と同じ縦横の枠に、足もとをそろえて置いてある（読めなかったときは、いつもの絵）
  const offTimeCandidate = offTime && offTime.who === offCompanion && risePhase === 'idle' && !vitalityRise ? offTimeArt(offTime, artVitality) : null
  const shownOffTime = offTimeCandidate && offTimeCandidate.src !== failedOffTimeSrc ? offTimeCandidate : null
  // まばたき：いつもの絵を見せているあいだだけ、ときどき目もとの絵を重ねる（「動きを減らす」の設定では、しない）
  const usualShown = !shownOffTime && risePhase === 'idle' && !vitalityRise && !reduced && !backgroundPaused
  const blinkLevel = echoVitalityLevel(artVitality)
  const echoBlink = usualShown && financialEcho && stage >= 1 && !echoFaceArt
    ? echoBlinkArt({ stage: stage as 1 | 2 | 3, form, rebelType, asset: adolescentAsset, vitality: artVitality })
    : null
  const dragonBlink = usualShown && weakDragonCompanion && !shownDragonFace ? dragonBlinkArt(dragonAppearance) : null
  const usualSrc = weakDragonCompanion ? dragonAppearance.src : currentEchoAppearance.src
  const offTimeShown = Boolean(shownOffTime)
  // 横に長く寝そべっている絵は、画面の横幅に収まるところまで大きくする（足もとを中心に）
  const offTimeZoom: CSSProperties | undefined = shownOffTime?.zoom && echoSize
    ? { scale: String(Math.max(1, Math.min(shownOffTime.zoom.scale, (window.innerWidth - 16) / (echoSize * echoGrowth)))), transformOrigin: `50% ${shownOffTime.zoom.feet}%` }
    : undefined
  // 大きくした絵は、足もとから上へのびる。のびたぶんだけ名前も上げて、背中や翼に重ならないようにする
  const offTimeScale = offTimeZoom ? Number(offTimeZoom.scale) : 1
  const offTimeFeet = shownOffTime?.zoom?.feet ?? 100
  useLayoutEffect(() => {
    const image = eggImgRef.current
    const button = echoButtonRef.current
    const ink = offTimeScale > 1 && image && button ? measureArtInk(image) : null
    if (!image || !button || !ink) {
      setOffTimeNameLift(0)
      return
    }
    const contentHeight = image.naturalHeight * Math.min(button.offsetWidth / image.naturalWidth, button.offsetHeight / image.naturalHeight)
    const inkTop = (button.offsetHeight - contentHeight) / 2 + ink.top * contentHeight
    const shown = button.getBoundingClientRect().height / button.offsetHeight // 進化の段階で大きくなっているぶん
    setOffTimeNameLift(Math.round((offTimeScale - 1) * shown * (button.offsetHeight * offTimeFeet / 100 - inkTop)))
  }, [offTimeScale, offTimeFeet, echoSize, echoGrowth, echoArtLoaded])
  const nameLift = echoNameLift + offTimeNameLift
  // ふれた瞬間に切り替わるよう、いつもの絵を先に読み込んでおく
  useEffect(() => {
    if (!offTimeShown) return
    const image = new Image()
    image.src = usualSrc
    void image.decode?.().catch(() => { /* 読めなくても、ふれたときに読み直す */ })
  }, [offTimeShown, usualSrc])
  const dragonImageClass = dragonAppearance.band === '0-25' ? 'is-crouched' : 'is-vitality-recovering'

  // 学びのページを与えてすみかへ戻ったら、ロード画面が消えてから、エコーの生命力カードを開き、
  // 与える前の値から、いまの値まで生命力が上がっていく様子を見せる。
  useEffect(() => {
    if (!vitalityRise) return
    if (!weakDragonCompanion && !evolved) {
      onVitalityRiseSeen()
      return
    }
    const timers: number[] = []
    let cancelled = false
    let stopWaiting: (() => void) | null = null
    const later = (ms: number, run: () => void) => { timers.push(window.setTimeout(run, ms)) }
    const startRise = () => {
      if (cancelled) return
      setRiseWaiting(false)
      setRisePhase('rising')
      // 数値が上がっていくのに合わせて、きらめきが駆けのぼり、上がりきったところで「獲得」の和音が鳴る
      playVitalityRiseSound(soundOn, reduced ? 0 : 1500)
      // 生命力の数値とメーター（1.5秒）が上がりきってから、エコーの姿を新しい絵に変える。
      later(reduced ? 0 : 1550, () => {
        if (cancelled) return
        setRisePhase('transforming')
        // 姿が変わったあとの絵に、体の中ほどから光をにじませる。
        later(90, () => {
          playCompanionTouch({
            event: { detail: 0, clientX: 0, clientY: 0 },
            image: weakDragonCompanion
              ? dragonButtonRef.current?.querySelector<HTMLImageElement>(':scope > img') ?? null
              : eggImgRef.current,
            layer: weakDragonCompanion ? dragonFxRef.current : echoFxRef.current,
            tone: weakDragonCompanion ? 'dragon' : 'echo',
            reduced,
          })
        })
        setLatchedVitalityText(null)
        setRiseWhisper(vitalityRise.before >= 100
          ? '元気いっぱいの体に、もっと力がわいてくる……！学びのページ、ありがとう。'
          : vitalityRise.after >= 100
          ? '体じゅうに力が戻ってきた……！学びのページ、ありがとう。'
          : vitalityRise.after <= 25
            ? '……少しだけ、温かい。学びのページ、ありがとう。'
            : '体が、少し軽くなった。学びのページ、ありがとう。')
        later(reduced ? 400 : 2700, () => {
          setRisePhase('idle')
          onVitalityRiseSeen()
        })
      })
    }
    const begin = () => {
      later(reduced ? 200 : 650, () => setDragonInfoVisible(true))
      later(reduced ? 500 : 1500, () => {
        // 映像のあとに開いたすみかでは、まだ一度もふれていないため、iPhone などでは効果音を鳴らせない。
        // そのときは、ふれてもらうのを待ってから生命力を上げ、効果音と一緒に見せる。
        void soundUnlocked().then((ready) => {
          if (cancelled) return
          if (!soundOn || ready) {
            startRise()
            return
          }
          setRiseWaiting(true)
          setRiseWhisper('……学びのページの光が、体の中で待っている。ふれて、確かめて。')
          stopWaiting = onFirstGesture(startRise)
        })
      })
    }
    const waiting = document.documentElement.classList.contains('meguru-content-waiting')
    if (waiting) window.addEventListener('meguru:site-loader-hidden', begin, { once: true })
    else begin()
    return () => {
      cancelled = true
      stopWaiting?.()
      window.removeEventListener('meguru:site-loader-hidden', begin)
      timers.forEach((timer) => window.clearTimeout(timer))
    }
  // 演出は一度だけ。途中で設定が変わっても、やり直さない。
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vitalityRise])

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
    // 途中でやめたシーンがあれば、まずその続きを案内する
    if (resumeScene) return { kind: 'resume', title: `${resumeScene.label}の続きを見よう`, body: '途中でやめたところから、物語の続きを見られます。「続きから見る」を押してください。' } as const
    if (scene5Ready) return { kind: 'scene5', title: '物語の続きへ進もう', body: 'エコーの生命力が戻ってきました。「次のシーンに進む」から、シーン5を再生してください。' } as const
    if (storyLearningStep === 'video') return { kind: 'video', title: '次の動画を学んでみよう', body: '「＋」から「動画で学習する」を選んでください。次の動画学習が開きます。' } as const
    if (storyLearningStep === 'continue') return { kind: 'video', title: '学習の続きへ進もう', body: '「＋」から動画学習を開き、学びのページをドラゴンに届けましょう。' } as const
    if (storyLearningStep === 'loop') return { kind: 'video', title: '次の動画で、エコーに力を', body: '「＋」から次の動画を学び、学びのページを与えて生命力を高めましょう。' } as const
    if (scene7Available) return { kind: 'scene7', title: '物語の続きを見届けよう', body: '「次のシーンに進む」から、シーン7を再生してください。' } as const
    if (scene7HomeReady && scene8Available && !scene8HomeReady) return { kind: 'self-analysis', title: '自己分析ワークを始めよう', body: selfAnalysisCompleted ? '「＋」から「卵の様子を見る」を開き、孵化を見届けましょう。' : '「＋」から「自己分析ワーク」を選びましょう。大切にしたいことや望む暮らしを見つめ、ワークを終えると卵が孵化します。' } as const
    if (scene9Available && !scene9Completed) return { kind: 'scene9', title: 'サワタクからの招待を確認しよう', body: '「次のシーンに進む」から、サワタクからの招待を開いてください。' } as const
    if (scene10Available) return { kind: 'scene10', title: 'エコーの成長を見届けよう', body: '「次のシーンに進む」から、エコーの成長を見届けてください。' } as const
    if (scene6Available && !scene6Completed) return { kind: 'scene6', title: '回復後の記憶を開こう', body: '「次のシーンに進む」から、エコーの回復後の記憶を確認してください。' } as const
    if (eggReceived && !evolved) return { kind: 'birth', title: 'エコーの進化先を選ぼう', body: '「＋」から「進化先を選ぶ」を選び、卵の様子を確認してください。' } as const
    if (weakDragonCompanion && dragonAct2Stage === 'ready-to-resume') return { kind: 'archive', title: '学びのページを確認しよう', body: '「＋」から「学びの書」を開き、獲得したページをエコーに届けましょう。' } as const
    if (videoLearningCompleted && !storyLearningStep && !videoResumeAvailable) return { kind: 'quadrant2', title: '第2象限リストを開いてみよう', body: '「＋」から、新しく開いた「第2象限リスト」を選んでください。' } as const
    if (salonLearningReady || videoResumeAvailable) return { kind: 'video', title: '次の動画を学んでみよう', body: '「＋」から「動画で学習する」を選んでください。' } as const
    // 物語を見届けたあとは、学びを続けてエコーに届けることを案内する
    if (scene8HomeReady) return { kind: 'video', title: '学びを続けよう', body: '「＋」から「動画で学習する」を選び、新しい学びをエコーに届けましょう。' } as const
    return { kind: 'scenes', title: '物語を始めよう', body: '右上の「シーン」を開き、「シーン1」から庭の物語を始めてください。' } as const
  })()
  const nextTaskCue = <span className="habitat-learning-signifier" aria-hidden="true" />
  const nextTaskHasButton = (nextTask.kind === 'resume' && Boolean(resumeScene)) || Boolean(NEXT_SCENE_HREFS[nextTask.kind])
  const placeAlerts = usePlaceAlerts()
  // 「＋」から回転して出てくる行き先。進行に応じて増え、並び順がそのまま円周上の順番になる。
  const videoPlaceEnabled = salonLearningReady || videoResumeAvailable || scene8HomeReady
  // 学びの書とチャットルームは、最初は鍵をかけておき、最初の動画を学び終えて学びのページを手に入れてから開く
  // （物語で本を受け取っただけでは開かない。そのあとの物語の段階では、いつでも開ける）。
  // storyLearningStep は見ない：シーン3の個別再生から戻ったときは、最初の動画の前でも 'video' になるため
  // （シーン3を本当に終えていれば、最初の動画は学び終えている）。
  const archivePlaceEnabled = videoLearningCompleted || dragonCompanion || eggReceived || evolved
  const chatPlaceEnabled = archivePlaceEnabled
  const videoPill: PlacePill = {
    key: 'video',
    lines: !storyLearningStep && videoResumeAvailable ? ['動画の続き', 'を再生'] : ['動画で', '学習する'],
    note: videoPlaceEnabled ? undefined : '物語を進めると開きます',
    tone: 'amber',
    icon: <CirclePlay size={21} strokeWidth={1.7} aria-hidden="true" />,
    disabled: !videoPlaceEnabled,
    onSelect: onVideoLearning,
    ariaLabel: storyLearningStep === 'video' || storyLearningStep === 'loop' ? 'めぐるマネーサロンで次の動画を学習する' : storyLearningStep === 'continue' ? 'めぐるマネーサロンから学習の続きを進める' : videoResumeAvailable ? '机から、再生途中の動画の続きを開く' : salonLearningReady ? '机へズームして、めぐるマネーサロンで学習する' : scene8HomeReady ? 'エコーと次の学びを開く' : '物語を進めると、めぐるマネーサロンで学習できます',
    title: storyLearningStep === 'video' || storyLearningStep === 'loop' ? '次の動画を学習する' : storyLearningStep === 'continue' ? '学習の続きを進める' : videoResumeAvailable ? '再生途中の動画の続きを開く' : videoPlaceEnabled ? 'めぐるマネーサロンで学習する' : '物語を進めると開きます',
    cue: nextTask.kind === 'video',
    className: !storyLearningStep && videoResumeAvailable ? 'is-video-resume' : undefined,
    alert: placeAlerts.video > 0 ? { text: placeAlerts.video > 1 ? `新着${alertCount(placeAlerts.video)}` : '新着', label: `新着動画が${placeAlerts.video}本あります` } : undefined,
  }
  const corePills: PlacePill[] = [
    {
      key: 'archive',
      lines: ['学びの', '書'],
      note: archivePlaceEnabled ? undefined : '動画を学ぶと開きます',
      tone: 'azure',
      icon: <BookMarked size={21} strokeWidth={1.7} aria-hidden="true" />,
      disabled: !archivePlaceEnabled,
      onSelect: onArchive,
      ariaLabel: '学びの書をひらき、集めた学びのページを見る',
      title: archivePlaceEnabled ? undefined : '動画を学ぶと開きます',
      cue: nextTask.kind === 'archive',
    },
    videoLearningCompleted
      ? { key: 'quadrant2', lines: ['第2象限', 'リスト'], tone: 'sage', icon: <Sprout size={21} strokeWidth={1.7} aria-hidden="true" />, badge: 'NEW', onSelect: onQuadrant2, ariaLabel: '花壇へズームして、第2象限リストを開く', cue: nextTask.kind === 'quadrant2' }
      // 開く前の第2象限リストは、鍵のかかった行き先として先に見せておく（最初の動画学習で開く）。
      : { key: 'quadrant2', lines: ['第2象限', 'リスト'], note: '動画を学ぶと開きます', tone: 'sage', icon: <Sprout size={21} strokeWidth={1.7} aria-hidden="true" />, disabled: true, ariaLabel: '第2象限リスト', title: '動画を学ぶと開きます' },
    videoPill,
    // サロン全体のチャットルーム（掲示板へズームしてから開く）。シーンの個別再生は右上へ移した。
    { key: 'chat', lines: ['チャット', 'ルーム'], note: chatPlaceEnabled ? undefined : '動画を学ぶと開きます', tone: 'violet', icon: <MessagesSquare size={21} strokeWidth={1.7} aria-hidden="true" />, disabled: !chatPlaceEnabled, onSelect: onSalonLearning, ariaLabel: chatPlaceEnabled ? 'サロン全体のチャットルームをひらく' : 'チャットルーム', title: chatPlaceEnabled ? 'サロン全体のチャットルーム' : '動画を学ぶと開きます', alert: placeAlerts.chat > 0 ? { text: placeAlerts.mentions > 0 ? `@${alertCount(placeAlerts.mentions)}` : alertCount(placeAlerts.chat), label: placeAlerts.mentions > 0 ? `あなたあてのメンションが${placeAlerts.mentions}件、未読が${placeAlerts.chat}件あります` : `未読の投稿が${placeAlerts.chat}件あります`, mention: placeAlerts.mentions > 0 } : undefined },
  ]
  // 物語の進み具合で現れる行き先（外側の輪）。
  // シーン6・7・10は「次のシーンに進む」と右上の「シーン」から開くので、ここには置かない。
  const storyPills: PlacePill[] = []
  // 進化：卵が孵化すると「＋」に出る。いまの最後の姿（思春期）では、もう進化しないので出さない。
  const evolveNote = !evolved ? '孵化すると進化できます' : stage >= 3 ? 'いまの最後の姿です' : undefined
  storyPills.push({
    key: 'evolve',
    lines: ['進化', ''],
    note: evolveNote,
    tone: 'rose',
    icon: <Sparkles size={21} strokeWidth={1.7} aria-hidden="true" />,
    disabled: Boolean(evolveNote),
    onSelect: evolveNote ? undefined : onEvolveEcho,
    ariaLabel: evolveNote ? `進化（${evolveNote}）` : 'エコーを進化させる（進化先はランダムに決まります）',
    title: evolveNote ?? 'エコーを進化させる',
  })
  if (eggReceived && !evolved) storyPills.push({ key: 'birth', lines: ['進化先を', '選ぶ'], tone: 'rose', icon: <Sparkles size={21} strokeWidth={1.7} aria-hidden="true" />, onSelect: onBirth, ariaLabel: 'エコーの進化先を選ぶ', cue: nextTask.kind === 'birth' })
  if (scene9Available) storyPills.push({ key: 'scene9', lines: ['サワタク', 'の招待'], tone: 'violet', icon: <Mail size={21} strokeWidth={1.7} aria-hidden="true" />, href: siteUrl('meguru/scene9/index.html'), ariaLabel: 'サワタクからの招待を開く', cue: nextTask.kind === 'scene9' })
  if (scene7HomeReady && !scene8HomeReady) {
    storyPills.push({
      key: 'self-analysis',
      lines: selfAnalysisCompleted ? ['卵の様子', 'を見る'] : ['自己分析', 'ワーク'],
      note: scene8Available ? undefined : '卵を受け取ると開きます',
      tone: 'rose',
      icon: <Egg size={21} strokeWidth={1.7} aria-hidden="true" />,
      href: scene8Available ? siteUrl('meguru/scene8/index.html') : undefined,
      disabled: !scene8Available,
      ariaLabel: selfAnalysisCompleted ? '卵の様子を見る' : '自己分析ワークを開く',
      title: scene8Available ? undefined : '卵を受け取ると開きます',
      cue: nextTask.kind === 'self-analysis',
    })
  }
  // 「＋」には、解放された行き先だけを出す（鍵をかけた行き先は、解放されるまで表示しない）。
  // 学びの書・第2象限リスト・チャットルームは最初の動画学習を終えたとき、動画で学習するはシーン2を終えたとき、
  // 進化は卵が孵化したとき、自己分析ワークは卵を受け取ったときに現れる。
  const unlockedCorePills = corePills.filter((pill) => !pill.disabled)
  const unlockedStoryPills = storyPills.filter((pill) => !pill.disabled)
  const placePills: PlacePill[] = [...unlockedCorePills, ...unlockedStoryPills]
  const placeOrbit = placeOrbitLayout(unlockedCorePills.length, unlockedStoryPills.length)
  const placeNextTaskInMenu = placePills.some((pill) => pill.cue && !pill.disabled)
  const placeAlertPills = placePills.filter((pill) => pill.alert && !pill.disabled)
  const placeAlertTotal = (placeAlertPills.some((pill) => pill.key === 'chat') ? placeAlerts.chat : 0) + (placeAlertPills.some((pill) => pill.key === 'video') ? placeAlerts.video : 0)
  const weakDragonLayout = weakDragonCompanion && artworkLayout ? (() => {
    const { width, height } = artworkLayout
    const positionY = sanctuaryCoverPositionY(width, height) / 100
    // 原画像の芝生（x=170, y=900）を基準に、画面内へ収まるよう縮尺と位置を調整する。
    const scale = lawnCompanionScale(width, height)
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
  // 孵化する前のエコー（銀灰のドラゴン）は、名前と生命力だけをタップ表示に切り替える。
  const whisper = weakDragonCompanion
    ? riseWhisper ?? offTimeLine ?? (dragonLine && dragonVitality < 25 ? '…' : dragonLine?.text ?? null)
    : !evolved
      ? eggLine
      : riseWhisper ?? offTimeLine ?? latchedVitalityText ?? echoLine

  return (
    <main ref={rootRef} style={habitatVitalityStyle} data-garden-sign={gardenSignSide(gardenDecoration)} className={`sanctuary sanctuary-habitat theme-${theme} ${eggReceived ? 'has-egg' : 'is-awaiting-egg'} ${weakDragonCompanion ? 'has-weak-dragon' : ''} ${showStoryBook ? 'has-story-book' : ''} ${weakDragonCompanion && dragonVitality >= 100 ? 'is-dragon-recovered' : ''} ${evolved ? 'has-evolved' : ''} ${stage >= 2 ? 'is-fully-evolved' : ''} ${responding ? 'is-responding' : ''}`}>
      <AtmosphereCanvas reduced={reduced || backgroundPaused} theme={theme} />
      <FluidSceneArtwork
        className="habitat-lakeside"
        landscapeSrc={siteUrl('meguru/assets/morning-garden-2048.webp')}
        portraitSrc={siteUrl('meguru/assets/morning-garden-2048.webp')}
        objectPositionY={54}
        onLayout={handleArtworkLayout}
        overlaySrcs={gardenDecoration}
      />
      <SanctuaryLightCanvas reduced={reduced || backgroundPaused} pondRipples={!gardenDecoration} />
      <DragonShadow
        reduced={reduced}
        paused={backgroundPaused || placeMenuOpen || sceneMenuOpen || risePhase !== 'idle' || Boolean(vitalityRise)}
        stir={`${whisperTap}:${dragonInfoVisible}`}
        soundOn={soundOn}
        decoration={gardenDecoration}
        companion={deskLayerRef}
      />
      <div className="habitat-desk-layer" ref={deskLayerRef}>
        <div className="habitat-companion" style={weakDragonLayout ?? (evolved && echoFeetShift ? { translate: `0 ${echoFeetShift}px` } : showStoryBook && storyBookShift ? { translate: `0 ${storyBookShift}px` } : undefined)}>
          {eggReceived && (
            <span className="habitat-echo-name" ref={echoNameRef} style={nameLift ? { translate: `0 ${-nameLift}px` } : undefined}>
              <i />{echoName}
            </span>
          )}
          <div className={`habitat-echo-stage${evolved && echoSize ? ' has-echo-size' : ''}`} style={evolved && echoSize ? { '--echo-size': `${echoSize}px`, '--echo-ground-shift': `${echoGroundShift}px` } as CSSProperties : undefined}>
            <div className="habitat-ground-light" aria-hidden="true" />
            {showStoryBook && (
              <button type="button" className="habitat-story-book-button" onClick={touchStoryBook} aria-label="手に入れた学びの書にふれる">
                <img
                  ref={storyBookRef}
                  className="habitat-story-book"
                  src={siteUrl(storyBookClean ? 'meguru/scene2/assets/learning-book-clean.webp' : 'meguru/scene2/assets/learning-book.png')}
                  alt=""
                  width="1254"
                  height="1254"
                  draggable="false"
                />
                <span className="story-book-fx" ref={storyBookFxRef} aria-hidden="true" />
              </button>
            )}
            {eggReceived ? (
              <button
                type="button"
                ref={echoButtonRef}
                className={`habitat-echo-button${financialEcho && (risePhase === 'rising' || risePhase === 'transforming') ? ' is-vitality-rising' : ''}${financialEcho && risePhase === 'rising' ? ' is-vitality-charging' : ''}${financialEcho && risePhase === 'transforming' ? ' is-vitality-transforming' : ''}${financialEcho && riseWaiting ? ' is-rise-waiting' : ''}`}
                onClick={evolved ? touchEcho : touchEgg}
                aria-expanded={dragonInfoVisible}
                aria-controls={dragonInfoVisible ? 'habitat-dragon-info' : undefined}
                aria-label={evolved ? echoText(`エコーにふれる。生命力${shownVitality}％`) : '卵にふれる'}
              >
                {financialEcho && !reduced && risePhase === 'rising' && <VitalitySurge part="aura" />}
                <img
                  key={financialEcho ? currentEchoAppearance.src : 'egg'}
                  ref={eggImgRef}
                  className={`habitat-echo-image ${evolved ? '' : 'is-egg'}`}
                  src={shownOffTime?.src ?? echoFaceArt?.src ?? currentEchoAppearance.src}
                  alt={echoText(shownOffTime?.alt ?? echoFaceArt?.alt ?? currentEchoAppearance.alt)}
                  draggable="false"
                  data-vitality={financialEcho ? financialVitality : undefined}
                  data-vitality-state={financialEcho ? vitalityState.id : undefined}
                  data-face={!shownOffTime && echoFaceArt ? echoFace ?? undefined : undefined}
                  data-off-time={shownOffTime ? '' : undefined}
                  style={offTimeZoom}
                  onLoad={evolved ? (event) => {
                    // 表情の絵が読み込まれても、足もとはいつもの絵で測ったままにする
                    if (event.currentTarget.dataset.face) return
                    setEchoArtLoaded(event.currentTarget.currentSrc || event.currentTarget.src)
                  } : undefined}
                  onError={financialEcho ? (event) => {
                    const image = event.currentTarget
                    // 表情の絵が読めなかったときは、いつもの絵に戻す
                    if (image.dataset.face) {
                      const faceSrc = image.getAttribute('src')
                      if (faceSrc) failedEchoFaceSrcs.add(faceSrc)
                      setEchoFace(null)
                      return
                    }
                    if (image.dataset.offTime !== undefined) {
                      setFailedOffTimeSrc(shownOffTime?.src ?? null)
                      return
                    }
                    // 生命力別画像が公開環境にまだ無い場合でも、いまの段階の姿（生命力100％）が消えないようにする。
                    const fallback = echoAppearance(stage, form, { rebelType, asset: adolescentAsset }).src
                    if (!image.src.endsWith(fallback)) image.src = fallback
                  } : undefined}
                />
                {echoBlink && <EchoBlink src={echoBlink} level={blinkLevel} />}
                <span className="companion-touch-fx" ref={echoFxRef} aria-hidden="true" />
                {financialEcho && !reduced && risePhase === 'rising' && <VitalitySurge part="sparks" />}
                {financialEcho && !reduced && risePhase === 'transforming' && <VitalitySurge part="burst" />}
              </button>
            ) : weakDragonCompanion ? (
              <button
                type="button"
                ref={dragonButtonRef}
                className={`habitat-weak-dragon ${dragonImageClass}${artVitality >= 100 ? ' is-recovered' : ''}${risePhase === 'rising' || risePhase === 'transforming' ? ' is-vitality-rising' : ''}${risePhase === 'rising' ? ' is-vitality-charging' : ''}${risePhase === 'transforming' ? ' is-vitality-transforming' : ''}${riseWaiting ? ' is-rise-waiting' : ''}`}
                data-vitality-band={dragonAppearance.band}
                onClick={touchWeakDragon}
                aria-expanded={dragonInfoVisible}
                aria-controls={dragonInfoVisible ? 'habitat-dragon-info' : undefined}
                aria-label={`エコー、生命力${shownVitality}％。触れて反応を見る`}
              >
                {!reduced && risePhase === 'rising' && <VitalitySurge part="aura" />}
                <img
                  key={dragonAppearance.src}
                  className={`${dragonImageClass}${artVitality >= 100 ? ' is-recovered' : ''}`}
                  src={shownOffTime?.src ?? shownDragonFace?.src ?? dragonAppearance.src}
                  alt={shownOffTime?.alt ?? shownDragonFace?.alt ?? dragonAppearance.alt}
                  data-face={!shownOffTime && shownDragonFace ? dragonFace ?? undefined : undefined}
                  data-off-time={shownOffTime ? '' : undefined}
                  width={dragonAppearance.width}
                  height={dragonAppearance.height}
                  loading="eager"
                  // 表情が切り替わる瞬間に、絵が一コマ消えてちらつかないようにする
                  decoding="sync"
                  fetchPriority="high"
                  draggable="false"
                  onError={(event) => {
                    const image = event.currentTarget
                    // 表情の絵が読めなかったときは、いつもの絵に戻す
                    if (image.dataset.face) {
                      const faceSrc = image.getAttribute('src')
                      if (faceSrc) failedEchoFaceSrcs.add(faceSrc)
                      setDragonFaceOn(false)
                      return
                    }
                    if (image.dataset.offTime !== undefined) {
                      setFailedOffTimeSrc(shownOffTime?.src ?? null)
                      return
                    }
                    if (!image.src.endsWith(dragonAppearance.fallbackSrc)) image.src = dragonAppearance.fallbackSrc
                  }}
                />
                {dragonBlink && <EchoBlink src={dragonBlink} level={blinkLevel} />}
                <span className="companion-touch-fx" ref={dragonFxRef} aria-hidden="true" />
                {!reduced && risePhase === 'rising' && <VitalitySurge part="sparks" />}
                {!reduced && risePhase === 'transforming' && <VitalitySurge part="burst" />}
              </button>
            ) : null}
          </div>
        </div>
      </div>
      {turtle && artworkLayout && <GardenTurtle day={turtle} width={artworkLayout.width} height={artworkLayout.height} largeCompanion={weakDragonCompanion || (eggReceived && !evolved)} />}
      {weakDragonCompanion && dragonInfoVisible && rootRef.current && createPortal(
        <DragonVitalCard
          name="エコー"
          growthLabel={FIRST_ECHO_GROWTH_LABEL}
          vitality={shownVitality}
          band={dragonAppearance.band}
          reduced={reduced}
          startValue={vitalityRise ? vitalityRise.from : undefined}
          rising={risePhase === 'rising' || risePhase === 'transforming'}
        />,
        rootRef.current
      )}
      {/* 孵化したエコーと卵のカード（ドラゴンと同じカード。卵は生命力なし）。エコーの絵は位置合わせで動かしているため、
          その中ではなく、すみか全体の上に置き、カード自身がエコーのすぐ上・横へ位置を決める */}
      {eggReceived && dragonInfoVisible && rootRef.current && createPortal(
        <DragonVitalCard
          name={echoName}
          growthLabel={echoGrowthLabel(stage)}
          vitality={financialEcho ? shownVitality : null}
          band={dragonVitalityAppearance(artVitality).band}
          statusText={financialEcho ? echoVitalStatus : EGG_VITAL_STATUS}
          reduced={reduced}
          startValue={vitalityRise ? vitalityRise.from : undefined}
          rising={risePhase === 'rising' || risePhase === 'transforming'}
        />,
        rootRef.current
      )}
      {/* 弱ったドラゴン・卵・孵化したエコーのセリフは、同じ仕組みで「次の一歩」「＋」とメニューを避けて置く */}
      {(weakDragonCompanion || eggReceived) && whisper && createPortal(
        <DragonWhisper key={`${whisperTap}:${whisper}`} text={whisper} layoutKey={`${placeMenuOpen || sceneMenuOpen}-${dragonInfoVisible}`} />,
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

      <header className="sanctuary-header habitat-header">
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
          {/* シーンの個別再生は「＋」の中ではなく、右上に常に出しておく。 */}
          <button
            ref={sceneMenuTriggerRef}
            type="button"
            className={`icon-text-button habitat-scene-button${sceneMenuOpen ? ' is-open' : ''}${nextTask.kind === 'scenes' ? ' is-next-task' : ''}`}
            aria-label={onOverallManagement ? 'シーン1〜10の個別再生と全体管理をひらく' : 'シーン1〜10の個別再生をひらく'}
            title="シーンを選ぶ"
            aria-expanded={sceneMenuOpen}
            aria-controls="scene-playback-menu"
            onClick={() => {
              if (placeMenuOpen) closePlaceMenu(false)
              setSceneMenuOpen((open) => !open)
            }}
          >
            <Film size={17} strokeWidth={1.7} aria-hidden="true" /><span>シーン</span>
            {nextTask.kind === 'scenes' && nextTaskCue}
          </button>
          <button type="button" className="icon-text-button habitat-round-button" onClick={onTutorial} aria-label="使い方とチュートリアルを開く" title="使い方">
            <CircleHelp size={18} strokeWidth={1.8} aria-hidden="true" /><span>使い方</span>
          </button>
          {/* 管理者だけ：右上から全体管理（会員管理・動画・学びの書など）へすぐ移れる。一般の会員には出さない。 */}
          {onOverallManagement && (
            <button
              type="button"
              className="icon-text-button habitat-round-button habitat-admin-button"
              title="管理"
              aria-label="全体管理を開く（管理者だけに表示）"
              onClick={() => {
                if (placeMenuOpen) closePlaceMenu(false, false)
                setSceneMenuOpen(false)
                onOverallManagement()
              }}
            >
              <LayoutDashboard size={17} strokeWidth={1.8} aria-hidden="true" /><span>管理</span>
            </button>
          )}
          {/* 設定は「＋」の中ではなく、右上に常に出しておく。 */}
          <button
            type="button"
            className="icon-text-button habitat-round-button habitat-settings-button"
            title="設定"
            aria-label="音声・演出などの設定をひらく"
            onClick={() => {
              if (placeMenuOpen) closePlaceMenu(false, false)
              setSceneMenuOpen(false)
              onSettings()
            }}
          >
            <Settings size={18} strokeWidth={1.8} aria-hidden="true" /><span>設定</span>
          </button>
        </div>
      </header>
      {reduced && (
        <div className="motion-restore-notice" role="status">
          <span>現在は静止モードです</span>
          <button type="button" onClick={onToggleMotion}><Play size={15} /> アニメーションを再生</button>
        </div>
      )}

      <section key={nextTask.title} className={`habitat-self-analysis habitat-next-learning-guide habitat-next-step-dock${sceneMenuOpen ? ' is-hidden' : ''}${giftNotice ? ' has-gift' : ''}`} aria-label="次にやるべきこと">
        <span>次の一歩</span>
        <h2>{nextTask.title}</h2>
        <p>{nextTask.body}</p>
        {nextTask.kind === 'resume' && resumeScene ? (
          <a className="habitat-next-scene-button is-next-task" href={siteUrl(resumeScene.path)} tabIndex={sceneMenuOpen ? -1 : undefined}>
            <Play size={15} aria-hidden="true" />
            <span>続きから見る</span>
            <ArrowRight size={15} aria-hidden="true" />
            {nextTaskCue}
          </a>
        ) : NEXT_SCENE_HREFS[nextTask.kind] && (
          <a className="habitat-next-scene-button is-next-task" href={siteUrl(NEXT_SCENE_HREFS[nextTask.kind] as string)} tabIndex={sceneMenuOpen ? -1 : undefined}>
            <Play size={15} aria-hidden="true" />
            <span>次のシーンに進む</span>
            <ArrowRight size={15} aria-hidden="true" />
            {nextTaskCue}
          </a>
        )}
        {giftNotice && (
          <div className="habitat-gift-notice" role="group" aria-label="与えていない学びのページ">
            <p className="habitat-gift-title"><span>与えていない</span><span className="learning-page-term">「学びのページ」</span><span>があります</span><b>{pendingGiftCount}枚</b></p>
            <button type="button" className={`habitat-gift-button${nextTaskHasButton ? '' : ' is-main'}`} onClick={onGivePendingPages} tabIndex={sceneMenuOpen ? -1 : undefined}>
              <Gift size={15} aria-hidden="true" />
              <span>{pendingGiftCount > 1 ? 'まとめてエコーに与える' : 'エコーに与える'}</span>
            </button>
          </div>
        )}
      </section>
      {sceneMenuOpen && (
        <div className="scene-playback-sheet">
          <div className="scene-playback" ref={sceneMenuRef}>
          <nav id="scene-playback-menu" className="scene-playback-menu" aria-label="オープニングとシーン1〜10の個別再生">
            <div className="scene-playback-menu-head">
              <span className="scene-playback-menu-title">シーンを個別再生</span>
              <button type="button" className="scene-playback-close" onClick={() => { setSceneMenuOpen(false); sceneMenuTriggerRef.current?.focus({ preventScroll: true }) }} aria-label="シーンの個別再生を閉じる"><X size={18} aria-hidden="true" /></button>
            </div>
            <a
              className="scene-playback-link scene-playback-opening"
              href={siteUrl('?opening=preview')}
              aria-label="オープニングを個別再生する"
              onClick={() => setSceneMenuOpen(false)}
            >
              <span>オープニング</span>
              <BookOpen size={15} strokeWidth={1.5} aria-hidden="true" />
            </a>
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
            {onOverallManagement && (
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
            )}
          </nav>
          </div>
        </div>
      )}

      <div
        ref={placeLauncherRef}
        className={`habitat-place-launcher${placeMenuOpen ? ' is-open' : ''}${videoLearningCompleted ? ' has-quadrant2' : ''}${placePills.length ? '' : ' is-empty'}`}
        style={{ '--place-orbit-count': placePills.length } as CSSProperties}
        // 解放された行き先がまだ一つもない（物語を始める前）ときは、「＋」を見せない。
        // 場所はそのまま残し、エコーの立ち位置が解放の前後で変わらないようにする。
        inert={placePills.length === 0}
      >
        <button
          ref={placeMenuTriggerRef}
          type="button"
          className={`habitat-place-trigger${placeNextTaskInMenu ? ' is-next-task' : ''}`}
          aria-label={placeMenuOpen ? '行き先の選択肢を閉じる' : placeAlertTotal > 0 ? `行き先を選ぶ（${placeAlertPills.map((pill) => pill.alert?.label).join('、')}）` : '行き先を選ぶ'}
          title={placeMenuOpen ? '閉じる' : '行き先を選ぶ'}
          aria-expanded={placeMenuOpen}
          aria-controls="habitat-place-menu"
          onClick={togglePlaceMenu}
        >
          <Plus className="habitat-place-plus" size={26} strokeWidth={1.6} aria-hidden="true" />
          {videoLearningCompleted && <em aria-hidden="true">NEW</em>}
          {placeAlertTotal > 0 && <i className={`habitat-place-trigger-alert${placeAlertPills.some((pill) => pill.alert?.mention) ? ' is-mention' : ''}`} aria-hidden="true">{alertCount(placeAlertTotal)}</i>}
          {placeNextTaskInMenu && nextTaskCue}
        </button>
        {placeMenuMounted && (
          <nav
            ref={placeMenuRef}
            id="habitat-place-menu"
            className={`habitat-place-orbit${placeMenuOpen ? ' is-open' : ' is-closing'}${placeOrbit.some((slot) => slot.ring === 1) ? ' has-outer-ring' : ''}`}
            aria-label="すみかの行き先メニュー"
            aria-hidden={!placeMenuOpen}
          >
            <span className="habitat-place-orbit-glow" aria-hidden="true" />
            <span className="habitat-place-orbit-track" aria-hidden="true" />
            {placeOrbit.some((slot) => slot.ring === 1) && <span className="habitat-place-orbit-track is-outer" aria-hidden="true" />}
            {placePills.map((pill, index) => {
              const slot = placeOrbit[index]
              // まだ選べない行き先は、灰色にして鍵をかけ、押しても移動しない（リンクにもしない）。
              const locked = pill.disabled === true
              const content = (
                <>
                  <span className="habitat-place-pill-blob">
                    {pill.icon}
                    <span className="habitat-place-pill-text">{pill.lines.filter(Boolean).map((line) => <span key={line}>{line}</span>)}</span>
                    {pill.badge && !locked && <small>{pill.badge}</small>}
                    {pill.alert && !locked && <b className={`habitat-place-pill-alert${pill.alert.mention ? ' is-mention' : ''}`} aria-hidden="true">{pill.alert.text}</b>}
                    {locked && <span className="habitat-place-pill-lock" aria-hidden="true"><LockKeyhole size={11} strokeWidth={2.2} /></span>}
                  </span>
                  {pill.note && <span className="habitat-place-pill-note">{locked && <LockKeyhole size={10} strokeWidth={2.2} aria-hidden="true" />}{pill.note}</span>}
                  {pill.cue && !locked && nextTaskCue}
                </>
              )
              const className = `habitat-place-pill is-${pill.tone}${locked ? ' is-locked' : ''}${pill.cue && !locked ? ' is-next-task' : ''}${pill.className ? ` ${pill.className}` : ''}`
              return (
                <div
                  key={pill.key}
                  className={`habitat-place-orbit-item is-shape-${index % 3} is-ring-${slot.ring}`}
                  style={{
                    // 輪の上の位置（楕円の半径は CSS が画面幅から決める）
                    '--cos': Math.cos((slot.angle * Math.PI) / 180).toFixed(4),
                    '--sin': Math.sin((slot.angle * Math.PI) / 180).toFixed(4),
                    '--rx': slot.ring === 1 ? 'var(--place-ring-rx2)' : 'var(--place-ring-rx1)',
                    '--ry': slot.ring === 1 ? 'var(--place-ring-ry2)' : 'var(--place-ring-ry1)',
                    '--i': index,
                  } as CSSProperties}
                >
                  {locked ? (
                    <button
                      type="button"
                      className={className}
                      aria-disabled="true"
                      aria-label={`まだ選べません：${pill.lines.join('')}${pill.note ? `。${pill.note}` : ''}`}
                      title={pill.note ?? 'まだ選べません'}
                      onClick={(event) => nudgeLockedPlace(event.currentTarget)}
                    >
                      {content}
                    </button>
                  ) : pill.href ? (
                    <a className={className} href={pill.href} aria-label={pill.alert && !locked ? `${pill.ariaLabel}（${pill.alert.label}）` : pill.ariaLabel} title={pill.title} onClick={() => closePlaceMenu(false, false)}>{content}</a>
                  ) : (
                    <button
                      type="button"
                      className={className}
                      aria-label={pill.alert && !locked ? `${pill.ariaLabel}（${pill.alert.label}）` : pill.ariaLabel}
                      title={pill.title}
                      onClick={pill.onSelect ? () => choosePlace(pill.onSelect!) : undefined}
                    >
                      {content}
                    </button>
                  )}
                </div>
              )
            })}
          </nav>
        )}
      </div>

      <section
        className="habitat-world"
        aria-label={eggReceived ? `${echoName}がある雲海のすみか` : weakDragonCompanion ? '元気のないドラゴンがいる雲海のすみか' : '雲海のすみか'}
      >
        {/* 孵化のあとも、すみかの行き先は「＋」のメニューだけにそろえる（以前の記憶の光・最近の記憶・下部の操作パネルは出さない） */}
      </section>

    </main>
  )
}
