import { siteUrl, sitePathname } from '@/lib/site-root'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { useLocation, useNavigate } from 'react-router'
import './App.css'
import Sanctuary, { SceneOverlay, fluidBlend } from './components/Sanctuary'
import { gardenImageProps } from './lib/garden-size'
import { sanctuaryArtRect, sanctuaryCoverPositionY } from './lib/sanctuary-cover'
import { SALON_CHAT_BACKDROP, writeSalonChatSummary } from './lib/salon-chat'
import Quadrant2List from './components/Quadrant2List'
import CreateBook from './components/CreateBook'
import Library from './components/Library'
import MemoryArchive from './components/MemoryArchive'
import TeachingRitual from './components/TeachingRitual'
import Tutorial from './components/Tutorial'
import SettingsDialog from './components/SettingsDialog'
import SalonLearningPage from './components/SalonLearningPage'
import type { SalonLearningDraft } from './components/SalonLearning'
import DragonGift from './components/DragonGift'
import AdminDashboard from './components/AdminDashboard'
import OverallManagementDialog from './components/OverallManagementDialog'
import type { EchoLook } from './components/EchoStageTester'
import PlayerNameRegistration from './components/PlayerNameRegistration'
import NotificationPrompt from './components/NotificationPrompt'
import HomeScreenGuide from './components/HomeScreenGuide'
import WorkScreen from './components/WorkScreen'
import { useStillScreen } from './hooks/use-still-screen'
import { useIdle } from './hooks/use-idle'
import { useScreenAwake } from './hooks/use-screen-awake'
import { useHomeGuide } from './hooks/use-home-guide'
import { refreshNotificationSubscription, saveEchoNotifyState, shouldAskForNotifications } from './lib/notify'
import { pendingGiftIdsIn, readArchiveRaw, vitalityRiseOf, watchArchive, type VitalityRise } from './lib/echo-gifts'
import { playGiftBinding } from './lib/gift-binding'
import { createInitialState as createInitialArchiveState } from './archive/data'
import { cloneInitialLearningBook } from './archive/learningContent'
import type { AppState as ArchiveAppState } from './archive/types'

const Evolution = lazy(() => import('./components/Evolution'))
const EvolutionPrelude = lazy(() => import('./components/EvolutionPrelude'))
const LearningPrelude = lazy(() => import('./components/LearningPrelude'))
const EchoArchiveApp = lazy(() => import('./archive/EchoArchiveApp'))
const BirthRitual = lazy(() => import('./components/BirthRitual'))
import type { Book, GenreId, Memory } from './lib/data'
import { INITIAL_BOOKS, INITIAL_MEMORIES, INITIAL_STATS, dominantGenre, todayLabel } from './lib/data'
import type { EchoStage, EvolvedEchoStage } from './lib/echo'
import { ECHO_PAGE_VITALITY_GAIN, asEchoStage, currentEchoAvatar, echoName as getEchoName, financialEchoElapsedHours, financialEchoLearningRecovery, financialEchoVitalityDecay, financialEchoVitalityTransition, normalizeEchoName, normalizeFinancialEchoLearningTimestamp, normalizeFinancialEchoRecentGenres, normalizeFinancialEchoVitality } from './lib/echo'
import { companionArt } from './lib/companion-art'
import type { EchoRebelTypeId } from './lib/echo-art'
import { isEchoRebelType, normalizeEchoAsset, preloadEchoArt, randomEchoAsset, randomEchoRebelType } from './lib/echo-art'
import type { FinancialEchoVitalityReaction } from './lib/echo'
import { EchoNameContext } from './lib/echo-name'
import { useGardenDecoration } from './lib/anniversary'
import GardenTurtle from './components/GardenTurtle'
import { useTurtleDay } from './hooks/use-turtle-day'
import type { TurtleDay } from './lib/garden-turtle'
import { DEFAULT_BGM_VOLUME, DEFAULT_SANCTUARY_BGM_CHOICE, normalizeBgmVolume, normalizeSanctuaryBgmChoice, playSceneJourneySound, resumeBackgroundAudio, savedBgmVolume, syncLearningBookBgm, syncSanctuaryBgm, updateBgmVolume } from './lib/sound'
import type { SanctuaryBgmChoice } from './lib/sound'
import type { SanctuaryTheme } from './lib/sanctuary'

declare global {
  interface Window {
    /** public/meguru/scene-return.js（途中でやめたシーンの記録） */
    MeguruSceneReturn?: { pending?: () => { scene: number; label: string; path: string } | null }
  }
}

function readResumeScene(): { label: string; path: string } | null {
  try {
    const pending = window.MeguruSceneReturn?.pending?.()
    return pending && typeof pending.label === 'string' && typeof pending.path === 'string' ? { label: pending.label, path: pending.path } : null
  } catch {
    return null
  }
}
import { isSanctuaryTheme } from './lib/sanctuary'
import { metEchoIds } from './lib/echo-met'
import { loadSalonProfile, SALON_PROFILE_REGISTRATION_KEY, SALON_PROFILE_STORAGE_KEY, withMetEchoes } from './lib/salon-profile'
import { storedEchoBookFields } from './lib/echo-book'
import { storedEvolutionDates } from './lib/echo-printings'
import { hasVideoPlaybackResume } from './lib/video-learning'
import { previewWorkCompanion, workCompanion } from './lib/work-companion'
import { endOffTime, offCompanionForm, previewOffTime } from './lib/echo-off-time'
import { isAdmin } from './lib/account'

// トップページで何もさわらずに、この時間がたつと作業用画面になる
const WORK_SCREEN_IDLE_MS = 60 * 1000

// 右下のチャットの小窓（public/meguru/floating-chat.js）が開いているか
const isFloatingChatOpen = () => document.documentElement.classList.contains('meguru-chat-open')
const watchFloatingChat = (onChange: () => void) => {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  return () => observer.disconnect()
}

type View = 'home' | 'create' | 'library' | 'memory' | 'quadrant2'
type SceneJourneyDestination = 'salon' | 'quadrant2' | 'video'
type MotionPreference = 'full' | 'reduced'
type DragonAct2Stage = 'not-started' | 'awaiting-learning' | 'ready-to-resume' | 'complete'
type SavedPrototype = {
  books: Book[]
  memories: Memory[]
  stats: Record<GenreId, number>
  evolved: boolean
  evolutionStage: EchoStage
  evolutionForm: GenreId | null
  eggReceived: boolean
  dragonCompanion: boolean
  dragonAct2Stage: DragonAct2Stage
  dragonPendingBookId: string | null
  dragonVitality: number
  dragonGivenBookIds: string[]
  motionPreference: MotionPreference
  soundOn: boolean
  bgmVolume: number
  // BGM 音量を初期値にそろえ終えた印（lib/sound.ts の savedBgmVolume）
  bgmVolumeSettled?: true
  // トップページで流す曲（'auto'：おまかせ）
  sanctuaryBgmChoice: SanctuaryBgmChoice
  sanctuaryTheme: SanctuaryTheme
  adminMode: boolean
  echoCustomName: string | null
  financialEchoVitality: number
  financialEchoLastLearningAt: string
  financialEchoRecentGenres: GenreId[]
  // 最後に学んだ時刻から数えて、すでに生命力を減らした時間（1時間に 1 減る）
  financialEchoAppliedDecayHours: number
  // 反抗期のタイプ（形態ごとに3種。いまはランダムで決める）と、思春期の資産（4種）。docs/echo-evolution.md
  echoRebelType: EchoRebelTypeId | null
  echoAdolescentAsset: GenreId | null
  // 生命力を森系以外にも広げた日時。これより前の非森系エコーは、生命力の減り始めをこの日時から数える。
  echoVitalityAllFormsSince: string
}

const STORAGE_KEY = 'meguru-echo-prototype-v1'
const ARCHIVE_STORAGE_KEY = 'meguru-echo-archive-v1'
const SALON_LEARNING_READY_SESSION_KEY = 'meguru-salon-learning-ready-v1'
const PROGRESS_STORAGE_KEYS = [
  'meguru-active-scene-v1',
  'meguru-scene2-progress-v1',
  'meguru-scene3-progress-v1',
  'meguru-scene4-progress-v1',
  'meguru-scene5-progress-v1',
  'meguru-scene6-progress-v1',
  'meguru-scene7-progress-v1',
  'meguru-scene8-progress-v1',
  'meguru-scene9-progress-v1',
  'meguru-scene10-progress-v1',
  'meguru-self-analysis-v1',
  'meguru-echo-inheritance-v1',
  'meguru-echo-inheritance-applied-v1',
  'meguru-layer0-invitation-v1',
  'meguru-video-playback-v1',
  'meguru-learning-loop-v1',
  'meguru-vitality-rise-v1',
  'meguru-video-site-progress-v1',
  'meguru-quadrant2-v1',
  // 学びの書の、読んでいた場所（archive/reader/readingPlace.ts）
  'meguru-book-place-v1',
  // 学びのページ獲得前クイズの回答（動画会員サイトで答えたもの。public/meguru/learning-pages.js の QUIZ_KEY）
  'meguru-learning-quiz-v1',
  // 動画サイトのAIアシスタントの案内（最初の動画・中級と上級の獲得）を読んだ記録。最初からやり直すと、案内も最初から出す
  'meguru-video-story-guide-seen-v1',
  // スリープモードの時間と宝箱（lib/work-treasure.ts）
  'meguru-work-treasure-v1',
  // 学びの書を最後にひらいた日時（lib/book-opened.ts）。最初からやり直した本に、前のほこりは積もらない
  'meguru-book-opened-v1',
] as const

const VITALITY_RISE_KEY = 'meguru-vitality-rise-v1'
const VITALITY_RISE_MAX_AGE = 10 * 60 * 1000

// 学びのページを与えたあとの記録を読む。古い記録や、いまの生命力と合わない記録は使わない。
function readVitalityRise(current: number): VitalityRise | null {
  try {
    const saved = JSON.parse(localStorage.getItem(VITALITY_RISE_KEY) || 'null') as { before?: unknown; after?: unknown; at?: unknown } | null
    if (!saved) return null
    const before = Number(saved.before)
    const after = Number(saved.after)
    const at = typeof saved.at === 'string' ? Date.parse(saved.at) : NaN
    if (!Number.isFinite(before) || !Number.isFinite(after) || !Number.isFinite(at)) return null
    if (after !== current || Date.now() - at > VITALITY_RISE_MAX_AGE || at > Date.now() + 60_000) return null
    return vitalityRiseOf(Math.max(0, Math.min(100, before)), Math.max(0, Math.min(100, after)))
  } catch {
    return null
  }
}

// ズーム遷移専用の軽い背景。ぼかし層を持たず、縦横2枚を不透明度で混ぜるだけにして、
// モバイルでも変換の合成だけで滑らかにズームできるようにする。
function JourneyArtwork({ landscapeSrc, portraitSrc, className = '', objectPositionX = 50, objectPositionY = 50, style, overlaySrcs = null, turtle = null, largeCompanion = false }: { landscapeSrc: string; portraitSrc: string; className?: string; objectPositionX?: number; objectPositionY?: number; style?: CSSProperties; overlaySrcs?: readonly string[] | null; turtle?: TurtleDay | null; largeCompanion?: boolean }) {
  const square = landscapeSrc === portraitSrc
  const journeyPositionY = () => square ? sanctuaryCoverPositionY(window.innerWidth, window.innerHeight) : objectPositionY
  const [blend, setBlend] = useState(() => square ? 0 : fluidBlend(window.innerWidth / Math.max(1, window.innerHeight)))
  const [positionY, setPositionY] = useState(journeyPositionY)
  const [size, setSize] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }))

  useEffect(() => {
    const update = () => {
      setBlend(square ? 0 : fluidBlend(window.innerWidth / Math.max(1, window.innerHeight)))
      setPositionY(journeyPositionY())
      setSize({ width: window.innerWidth, height: window.innerHeight })
    }
    window.addEventListener('resize', update)
    window.addEventListener('orientationchange', update)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('orientationchange', update)
    }
  }, [square, objectPositionY])

  const position = `${objectPositionX}% ${positionY}%`
  return (
    <div className={`journey-artwork ${className}`} data-fluid-blend={blend.toFixed(3)} aria-hidden="true" style={style}>
      <img {...gardenImageProps(portraitSrc)} alt="" style={{ opacity: 1 - blend, objectPosition: position }} draggable="false" decoding="async" />
      {!square && <img src={landscapeSrc} alt="" style={{ opacity: blend, objectPosition: position }} draggable="false" decoding="async" />}
      {overlaySrcs && <SceneOverlay srcs={overlaySrcs} position={position} instant />}
      {turtle && <GardenTurtle day={turtle} width={size.width} height={size.height} largeCompanion={largeCompanion} />}
    </div>
  )
}

// チャットルームへ：すみかの左の小道（飛び石からアーチをくぐって奥へ続く道）へ寄りながら、その道を画面の中ほどへ運び、
// あずまやの絵（飛び石が階段までつづく）へ渡って、階段のあたりから引いてあずまや全体を見せてから、チャットルームを開く。
// 長さと絵が入れかわる時刻は、動画会員サイト・第2象限リストへのズームと同じにする（全体 1.18 秒、絵が入れかわる：0.45〜0.83 秒）。
// 時間と動きは App.css の sceneJourneyChat* と合わせる（寄る：0〜0.83 秒、引く：0.45〜1.06 秒）。
const SCENE_JOURNEY_MS = 1180
// すみかの絵（1024×1536）の上で寄っていく点：アーチの奥へ続く小道
const CHAT_PATH_POINT = { x: 268, y: 832 }
// あずまやの絵（同じ 1024×1536・同じ置き方）の上で、着いてから引いていく点：飛び石が階段にとどくところ
const CHAT_PAVILION_POINT = { x: 330, y: 1180 }
// 寄りの途中と終わり（sceneJourneyChatOrigin の 38% と 70%）の倍率と、道を画面の中ほどへ運ぶ割合
const CHAT_ZOOM_STEPS = [{ scale: 2, pan: 0.55 }, { scale: 3.1, pan: 1 }] as const

// 絵が画面にどう置かれているか（cover・横は中央・縦は sanctuaryCoverPositionY）から、寄る点・運ぶ量・引く点を決める。
// 運ぶ量は、どの段階でも絵のはしが画面に入らない範囲におさめる。絵は画面と同じ大きさの箱に cover で切りぬかれて
// （箱の外の部分は描かれずに）拡大・移動されるので、はみ出しを考えるのは絵全体ではなく、この箱（0〜画面の幅・高さ）
function chatJourneyStyles(width: number, height: number): { origin: CSSProperties; destination: CSSProperties; glow: CSSProperties } {
  const { scale, left, top } = sanctuaryArtRect(width, height)
  const path = { x: left + CHAT_PATH_POINT.x * scale, y: top + CHAT_PATH_POINT.y * scale }
  const pan = (want: number, at: number, start: number, size: number, screen: number) => {
    let low = -Infinity
    let high = Infinity
    for (const step of CHAT_ZOOM_STEPS) {
      high = Math.min(high, (-at - (start - at) * step.scale) / step.pan)
      low = Math.max(low, (screen - at - (start + size - at) * step.scale) / step.pan)
    }
    return low > high ? 0 : Math.min(high, Math.max(low, want))
  }
  const panX = pan(width / 2 - path.x, path.x, 0, width, width)
  const panY = pan(height / 2 - path.y, path.y, 0, height, height)
  const clampTo = (value: number, from: number, to: number) => Math.min(to, Math.max(from, value))
  const arriveX = clampTo(left + CHAT_PAVILION_POINT.x * scale, width * 0.12, width * 0.88)
  const arriveY = clampTo(top + CHAT_PAVILION_POINT.y * scale, height * 0.12, height * 0.92)
  return {
    origin: {
      transformOrigin: `${path.x.toFixed(1)}px ${path.y.toFixed(1)}px`,
      '--journey-pan-x': `${panX.toFixed(1)}px`,
      '--journey-pan-y': `${panY.toFixed(1)}px`,
    } as CSSProperties,
    destination: { transformOrigin: `${arriveX.toFixed(1)}px ${arriveY.toFixed(1)}px` },
    // 寄りきった先（小道の奥）から、あずまやへ抜ける光をひらく
    glow: {
      '--journey-glow-x': `${(path.x + panX).toFixed(1)}px`,
      '--journey-glow-y': `${(path.y + panY).toFixed(1)}px`,
    } as CSSProperties,
  }
}

function SceneJourney({ destination, reduced, gardenDecoration, turtle, largeCompanion, onComplete }: { destination: SceneJourneyDestination; reduced: boolean; gardenDecoration: readonly string[] | null; turtle: TurtleDay | null; largeCompanion: boolean; onComplete: () => void }) {
  const completeRef = useRef(onComplete)
  completeRef.current = onComplete
  const chat = destination === 'salon'
  const video = destination === 'video'
  const [chatStyles, setChatStyles] = useState(() => (chat ? chatJourneyStyles(window.innerWidth, window.innerHeight) : null))

  // 途中で画面を回したり窓の大きさを変えたりしても、寄る点と運ぶ量を今の大きさで決めなおす（絵のはしが画面に入らないように）
  useEffect(() => {
    if (!chat) return
    const update = () => setChatStyles(chatJourneyStyles(window.innerWidth, window.innerHeight))
    window.addEventListener('resize', update)
    window.addEventListener('orientationchange', update)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('orientationchange', update)
    }
  }, [chat])

  useEffect(() => {
    const still = reduced
    // 行き先がどこでも同じ長さで切りかえる（チャットルームだけ遅い・速いがないように）
    const timer = window.setTimeout(() => completeRef.current(), still ? 180 : SCENE_JOURNEY_MS)
    return () => window.clearTimeout(timer)
  }, [destination, reduced])

  const destinationArt = video ? 'meguru/assets/wall-emblem-monitor.webp' : chat ? SALON_CHAT_BACKDROP : 'quadrant2/second-quadrant-garden.webp'
  return (
    <div className={`scene-journey ${video ? 'is-salon' : chat ? 'is-chat' : 'is-quadrant2'}${reduced ? ' is-reduced' : ''}`} role="status" aria-live="polite">
      <JourneyArtwork
        className="scene-journey-origin"
        landscapeSrc={siteUrl('meguru/assets/morning-garden-2048.webp')}
        portraitSrc={siteUrl('meguru/assets/morning-garden-2048.webp')}
        objectPositionY={48}
        style={chatStyles?.origin}
        overlaySrcs={gardenDecoration}
        turtle={turtle}
        largeCompanion={largeCompanion}
      />
      <JourneyArtwork
        className="scene-journey-destination"
        landscapeSrc={siteUrl(destinationArt)}
        portraitSrc={siteUrl(destinationArt)}
        objectPositionX={video ? 22 : 50}
        style={chatStyles?.destination}
      />
      {chatStyles && <div className="scene-journey-glow" aria-hidden="true" style={chatStyles.glow} />}
      <div className="scene-journey-shade" aria-hidden="true" />
      <div className="scene-journey-caption">
        <small>{video ? '机のある場所へ' : chat ? '庭の小道をぬけて' : '小さな花壇へ'}</small>
        <span>{video ? '動画会員サイト' : chat ? 'チャットルーム' : '第2象限リスト'}</span>
        <i aria-hidden="true" />
      </div>
    </div>
  )
}

function normalizeDragonAct2Stage(value: unknown): DragonAct2Stage {
  return value === 'awaiting-learning' || value === 'ready-to-resume' || value === 'complete' ? value : 'not-started'
}

function normalizeDragonVitality(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value))) : 0
}

function scene3DragonRevealed() {
  try {
    const progress = JSON.parse(localStorage.getItem('meguru-scene3-progress-v1') || '{}')
    return progress.dragonRevealStarted === true || progress.completed === true
  } catch {
    return false
  }
}

function hasCompletedVideoLearning() {
  try {
    const scene3 = JSON.parse(localStorage.getItem('meguru-scene3-progress-v1') || '{}')
    const scene4 = JSON.parse(localStorage.getItem('meguru-scene4-progress-v1') || '{}')
    return scene3.learningCompleted === true || scene4.learningCompleted === true
  } catch {
    return false
  }
}

function loadPrototype(): SavedPrototype {
  const loadedAt = Date.now()
  let eggReceived = false
  let dragonCompanion = scene3DragonRevealed()
  let dragonAct2Stage: DragonAct2Stage = 'not-started'
  let dragonPendingBookId: string | null = null
  let dragonVitality = 0
  let dragonGivenBookIds: string[] = []
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<SavedPrototype>
      const evolutionStage = asEchoStage(parsed.evolutionStage, Boolean(parsed.evolved))
      eggReceived = parsed.eggReceived === true || evolutionStage > 0
      dragonCompanion = parsed.dragonCompanion === true || scene3DragonRevealed()
      dragonAct2Stage = normalizeDragonAct2Stage(parsed.dragonAct2Stage)
      dragonPendingBookId = typeof parsed.dragonPendingBookId === 'string' ? parsed.dragonPendingBookId : null
      dragonVitality = normalizeDragonVitality(parsed.dragonVitality)
      // シーン4完了後は26以上で統一し、次の回復段階の姿をすみかにも反映する。
      if (dragonVitality < 26) {
        try {
          const scene4 = JSON.parse(localStorage.getItem('meguru-scene4-progress-v1') || '{}')
          if (scene4.completed === true && scene4.bound === true) dragonVitality = 26
        } catch { /* 現在の進行を変えずに読み込む。 */ }
      }
      dragonGivenBookIds = Array.isArray(parsed.dragonGivenBookIds)
        ? [...new Set(parsed.dragonGivenBookIds.filter((id): id is string => typeof id === 'string'))]
        : []
      if (parsed.books && parsed.memories && parsed.stats) {
        const evolutionForm = parsed.evolutionForm ?? (evolutionStage > 0 ? dominantGenre(parsed.stats) : null)
        const financialEchoRecentGenres = normalizeFinancialEchoRecentGenres(
          parsed.financialEchoRecentGenres,
          parsed.memories.slice(0, 4).map((memory) => memory.genre),
        )
        // 森系以外のエコーは、生命力を数え始めたのがこの更新から。それより前の日数では減らさない。
        const vitalityAllFormsSince = typeof parsed.echoVitalityAllFormsSince === 'string' && Number.isFinite(Date.parse(parsed.echoVitalityAllFormsSince))
          ? parsed.echoVitalityAllFormsSince
          : new Date(loadedAt).toISOString()
        const financialEchoLastLearningAt = evolutionForm !== 'financial' && typeof parsed.echoVitalityAllFormsSince !== 'string'
          ? new Date(loadedAt).toISOString()
          : normalizeFinancialEchoLearningTimestamp(parsed.financialEchoLastLearningAt, loadedAt)
        // 1時間に 1 減る仕組みに切り替える前の保存（日数で数えていた）は、切り替えた時点から数え始める（それまでの時間で一度に減らさない）
        const financialEchoAppliedDecayHours = typeof parsed.financialEchoAppliedDecayHours === 'number' && Number.isFinite(parsed.financialEchoAppliedDecayHours)
          ? Math.max(0, Math.floor(parsed.financialEchoAppliedDecayHours))
          : financialEchoElapsedHours(financialEchoLastLearningAt, loadedAt)
        const savedVitality = normalizeFinancialEchoVitality(parsed.financialEchoVitality)
        const decay = evolutionStage > 0
          ? financialEchoVitalityDecay(savedVitality, financialEchoLastLearningAt, financialEchoAppliedDecayHours, loadedAt)
          : null
        return {
          books: parsed.books,
          memories: parsed.memories,
          stats: parsed.stats,
          evolved: evolutionStage > 0,
          evolutionStage,
          evolutionForm,
          eggReceived,
          dragonCompanion,
          dragonAct2Stage,
          dragonPendingBookId,
          dragonVitality,
          dragonGivenBookIds,
          motionPreference: parsed.motionPreference === 'reduced' ? 'reduced' : 'full',
          soundOn: parsed.soundOn !== false,
          bgmVolume: savedBgmVolume(parsed),
          sanctuaryBgmChoice: normalizeSanctuaryBgmChoice(parsed.sanctuaryBgmChoice),
          sanctuaryTheme: isSanctuaryTheme(parsed.sanctuaryTheme) ? parsed.sanctuaryTheme : 'night',
          adminMode: parsed.adminMode === true,
          echoCustomName: normalizeEchoName(parsed.echoCustomName),
          financialEchoVitality: decay?.vitality ?? savedVitality,
          financialEchoLastLearningAt,
          financialEchoRecentGenres,
          financialEchoAppliedDecayHours: decay?.appliedDecayHours ?? financialEchoAppliedDecayHours,
          // 反抗期以降なのにタイプが無い（この仕組みより前に進化した）エコーも、3つの中からランダムに1つ決める
          echoRebelType: isEchoRebelType(parsed.echoRebelType, evolutionForm)
            ? parsed.echoRebelType
            : evolutionStage >= 2 && evolutionForm ? randomEchoRebelType(evolutionForm) : null,
          echoAdolescentAsset: normalizeEchoAsset(parsed.echoAdolescentAsset),
          echoVitalityAllFormsSince: vitalityAllFormsSince,
        }
      }
    }
  } catch {
    // A blocked or malformed local store should never prevent the prototype from opening.
  }
  return { books: INITIAL_BOOKS, memories: INITIAL_MEMORIES, stats: INITIAL_STATS, evolved: false, evolutionStage: 0, evolutionForm: null, eggReceived, dragonCompanion, dragonAct2Stage, dragonPendingBookId, dragonVitality, dragonGivenBookIds, motionPreference: 'full', soundOn: true, bgmVolume: DEFAULT_BGM_VOLUME, sanctuaryBgmChoice: DEFAULT_SANCTUARY_BGM_CHOICE, sanctuaryTheme: 'night', adminMode: false, echoCustomName: null, financialEchoVitality: 100, financialEchoLastLearningAt: new Date(loadedAt).toISOString(), financialEchoRecentGenres: INITIAL_MEMORIES.slice(0, 4).map((memory) => memory.genre), financialEchoAppliedDecayHours: 0, echoRebelType: null, echoAdolescentAsset: null, echoVitalityAllFormsSince: new Date(loadedAt).toISOString() }
}

// ログインが切れた（または別のタブでログアウトした）ときの小さなお知らせ。
// 学びの記録はこの端末に残っているので、同じアカウントでログインし直せば、続きから保存される
function AccountSignedOutNotice({ onClose }: { onClose: () => void }) {
  const next = `${window.location.pathname}${window.location.search}`
  return (
    <div
      className="motion-restore-notice account-signed-out-notice"
      role="alert"
      style={{ position: 'fixed', zIndex: 400, top: 'calc(env(safe-area-inset-top, 0px) + 10px)', left: 12, right: 12, margin: '0 auto', maxWidth: 560 }}
    >
      <span>ログインが切れたため、学びの記録を保存できません。もう一度ログインしてください。</span>
      <span style={{ display: 'inline-flex', flexShrink: 0, alignItems: 'center', gap: 4 }}>
        <a
          href={`${isAdmin() ? '/admin/login/' : '/login/'}?next=${encodeURIComponent(next)}`}
          style={{ display: 'inline-flex', minHeight: 44, alignItems: 'center', padding: '8px 12px', borderRadius: 3, background: 'var(--gold)', color: 'var(--night)', fontSize: 12, fontWeight: 700, textDecoration: 'none' }}
        >ログインする</a>
        <button type="button" onClick={onClose} aria-label="お知らせを閉じる" style={{ minHeight: 44, padding: '8px 10px', border: 0, background: 'transparent', color: 'var(--light-muted)', cursor: 'pointer' }}>×</button>
      </span>
    </div>
  )
}

export default function App() {
  const location = useLocation()
  const routerNavigate = useNavigate()
  const archiveOpen = /^\/echo-archive(?:\/index\.html)?\/?$/.test(location.pathname)
    || (location.pathname === '/' && new URLSearchParams(location.search).get('book-manager') === '1')
  // シーン3からの復帰であることをURLだけで受け取り、個別再生では保存済みの本編を変更しない。
  const scene3HomeHandoff = location.pathname === '/' && new URLSearchParams(location.search).get('from') === 'scene3'
  useStillScreen()
  const [initial] = useState(loadPrototype)
  const [view, setView] = useState<View>('home')
  const [sceneJourney, setSceneJourney] = useState<SceneJourneyDestination | null>(null)
  const [books, setBooks] = useState<Book[]>(initial.books)
  const [memories, setMemories] = useState<Memory[]>(initial.memories)
  const [stats, setStats] = useState(initial.stats)
  const [evolutionStage, setEvolutionStage] = useState<EchoStage>(initial.evolutionStage)
  const [evolutionForm, setEvolutionForm] = useState<GenreId | null>(initial.evolutionForm)
  const [echoRebelType, setEchoRebelType] = useState<EchoRebelTypeId | null>(initial.echoRebelType)
  const [evolutionVisit, setEvolutionVisit] = useState<{ url: string } | null>(null)
  const [echoAdolescentAsset, setEchoAdolescentAsset] = useState<GenreId | null>(initial.echoAdolescentAsset)
  const [echoVitalityAllFormsSince] = useState(initial.echoVitalityAllFormsSince)
  const [eggReceived, setEggReceived] = useState(initial.eggReceived)
  const [dragonCompanion] = useState(initial.dragonCompanion)
  const [dragonAct2Stage, setDragonAct2Stage] = useState<DragonAct2Stage>(initial.dragonAct2Stage)
  const [dragonPendingBookId, setDragonPendingBookId] = useState<string | null>(initial.dragonPendingBookId)
  const [dragonVitality, setDragonVitality] = useState(initial.dragonVitality)
  const [dragonGivenBookIds, setDragonGivenBookIds] = useState<string[]>(initial.dragonGivenBookIds)
  const [scene5Available] = useState(() => {
    try {
      const scene4 = JSON.parse(localStorage.getItem('meguru-scene4-progress-v1') || '{}')
      const main = JSON.parse(localStorage.getItem('meguru-echo-prototype-v1') || '{}')
      return scene4.completed === true && scene4.bound === true && main.dragonVitality >= 51
    } catch {
      return false
    }
  })
  // シーン4（最初のページを物語でエコーに与える場面）を見終えているか。見終えたあとは、学びの書からもページを与えられる。
  const [scene4Gift, setScene4Gift] = useState(() => {
    const fallbackId = window.MeguruLearningPages?.INITIAL_LEARNING_BOOK_ID ?? 'ECHO-V1201818908-01'
    try {
      const scene4 = JSON.parse(localStorage.getItem('meguru-scene4-progress-v1') || '{}')
      const scene5 = JSON.parse(localStorage.getItem('meguru-scene5-progress-v1') || '{}')
      return {
        ready: scene4.completed === true && scene4.bound === true,
        bookId: typeof scene4.learningContent?.id === 'string' && scene4.learningContent.id ? scene4.learningContent.id as string : fallbackId,
        scene5Completed: scene5.completed === true,
      }
    } catch {
      return { ready: false, bookId: fallbackId, scene5Completed: false }
    }
  })
  // エコーに学びのページを与えて生命力が51％以上になったら、シーン5を再生するまで「次のシーンに進む」を出す。
  const scene5Ready = scene4Gift.ready && !scene4Gift.scene5Completed && dragonVitality >= 51
  // 学びのページを与えた直後にすみかへ戻ったときだけ、エコーの生命力が上がる様子を見せる（記録は一度だけ使う）。
  // 孵化したあとは、いまのエコーの生命力で同じ演出をする。
  const [vitalityRise, setVitalityRise] = useState<VitalityRise | null>(() => readVitalityRise(initial.evolutionStage > 0 ? initial.financialEchoVitality : initial.dragonVitality))
  const clearVitalityRise = useCallback(() => {
    setVitalityRise(null)
    try { localStorage.removeItem(VITALITY_RISE_KEY) } catch { /* 次に開いたときは期限切れで使わない */ }
  }, [])
  useEffect(() => {
    try { localStorage.removeItem(VITALITY_RISE_KEY) } catch { /* 次に開いたときは期限切れで使わない */ }
  }, [])
  const [previewSalonLearningReady] = useState(() => {
    try {
      return sessionStorage.getItem('meguru-salon-learning-ready-v1') === 'true'
    } catch {
      return false
    }
  })
  const [storyLearningStep] = useState<'video' | 'continue' | 'loop' | null>(() => {
    try {
      const scene3 = JSON.parse(localStorage.getItem('meguru-scene3-progress-v1') || '{}')
      const scene4 = JSON.parse(localStorage.getItem('meguru-scene4-progress-v1') || '{}')
      const main = JSON.parse(localStorage.getItem('meguru-echo-prototype-v1') || '{}')
      if (scene4.completed === true && scene4.bound === true) {
        return (main.dragonVitality ?? 0) < 100 ? 'loop' : null
      }
      // 個別再生からの復帰でも、保存値を書き換えずに同じ学習案内を表示する。
      if (scene3HomeHandoff) return 'video'
      if (scene3.completed !== true || scene3.bound !== true) return null
      return scene4.learningCompleted === true ? 'continue' : 'video'
    } catch {
      return null
    }
  })
  const [scene2LearningReady] = useState(() => {
    try {
      const scene2 = JSON.parse(localStorage.getItem('meguru-scene2-progress-v1') || '{}')
      return typeof scene2.completedAt === 'string' && Boolean(scene2.completedAt)
    } catch {
      return false
    }
  })
  const [videoLearningCompleted, setVideoLearningCompleted] = useState(hasCompletedVideoLearning)
  const salonLearningReady = scene2LearningReady || scene5Available || previewSalonLearningReady || storyLearningStep !== null
  const [videoResumeAvailable] = useState(hasVideoPlaybackResume)
  // 途中でやめたシーン。トップページの「次の一歩」から続きを見られる
  const [resumeScene, setResumeScene] = useState(readResumeScene)
  useEffect(() => {
    // 戻るボタンで表示し直したときなど、別の画面でシーンを見終えていれば案内を外す
    const refresh = () => setResumeScene((current) => {
      const next = readResumeScene()
      return current?.label === next?.label && current?.path === next?.path ? current : next
    })
    const onVisible = () => { if (document.visibilityState === 'visible') refresh() }
    window.addEventListener('pageshow', refresh)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('pageshow', refresh)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])
  // シーン6を見届けたら（卵を受け取りにドラゴンについていったら）、「次の一歩」では案内しない。
  // 「あとで」を押したときは途中のままなので、「次の一歩」から続きを見られる。
  const [scene6Completed] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('meguru-scene6-progress-v1') || '{}').nextSceneReady === true
    } catch {
      return false
    }
  })
  const [scene6RecoveryAvailable] = useState(() => {
    try {
      const scene6 = JSON.parse(localStorage.getItem('meguru-scene6-progress-v1') || '{}')
      return scene6.recoverySnapshot === 100
    } catch {
      return false
    }
  })
  const [scene7Status] = useState(() => {
    try {
      const scene6 = JSON.parse(localStorage.getItem('meguru-scene6-progress-v1') || '{}')
      const scene7 = JSON.parse(localStorage.getItem('meguru-scene7-progress-v1') || '{}')
      // シーン7は自己分析ワークへ進んだところで見終えたことにする
      const scene7Done = scene7.homeReturned === true || scene7.selfAnalysisReady === true
      return {
        available: !scene7Done && (scene6.nextSceneReady === true || Boolean(scene7.stage)),
        homeReady: scene7Done,
        inheritance: Boolean(localStorage.getItem('meguru-echo-inheritance-v1')),
      }
    } catch {
      return { available: false, homeReady: false, inheritance: false }
    }
  })
  const [scene8Status] = useState(() => {
    try {
      const scene8 = JSON.parse(localStorage.getItem('meguru-scene8-progress-v1') || '{}')
      const scene7 = JSON.parse(localStorage.getItem('meguru-scene7-progress-v1') || '{}')
      const main = JSON.parse(localStorage.getItem('meguru-echo-prototype-v1') || '{}')
      const work = JSON.parse(localStorage.getItem('meguru-self-analysis-v1') || '{}')
      return {
        available: Boolean(scene8.stage) || work.completed === true || ((scene7.homeReturned === true || scene7.selfAnalysisReady === true) && main.eggReceived === true),
        selfCompleted: work.completed === true,
        homeReady: scene8.completed === true,
      }
    } catch {
      return { available: false, selfCompleted: false, homeReady: false }
    }
  })
  // シーン9を見届けたら、「次の一歩」では案内しない（「＋」からはいつでも開ける）。
  const [scene9Completed] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('meguru-scene9-progress-v1') || '{}').introCompleted === true
    } catch {
      return false
    }
  })
  const [scene9Available] = useState(() => {
    try {
      const current = JSON.parse(localStorage.getItem('meguru-scene9-progress-v1') || '{}')
      if (current.stage) return true
      const config = JSON.parse(localStorage.getItem('meguru-layer0-invitation-v1') || '{}')
      const scene7 = JSON.parse(localStorage.getItem('meguru-scene7-progress-v1') || '{}')
      const archive = JSON.parse(localStorage.getItem('meguru-echo-archive-v1') || '{}')
      const book = [...(archive.books || []), ...(archive.catalogBooks || [])].find((item) => item.id === config.contentId)
      if (!book || !config.contentId || (scene7.homeReturned !== true && scene7.selfAnalysisReady !== true)) return false
      const learned = book.learningCompleted === true || Boolean(book.learningCompletedAt) || Boolean(book.sharedAt)
      return learned && typeof book.note === 'string' && book.note.trim().length > 0
    } catch {
      return false
    }
  })
  // 全体管理でエコーの段階を変えたときも、すぐに合わせる
  const scene10Available = useMemo(() => {
    try {
      const current = JSON.parse(localStorage.getItem('meguru-scene10-progress-v1') || '{}')
      return current.completed !== true && (evolutionStage === 1 || Boolean(current.stage))
    } catch {
      return false
    }
  }, [evolutionStage])
  const [showSalonLearning, setShowSalonLearning] = useState(() => (
    sitePathname() === '/' && new URLSearchParams(window.location.search).get('learning') === 'library'
  ))
  // チャットルームが右からすべり込むか（アドレスから直接開いたときだけ、はじめから出しておく）
  const [salonSlidesIn, setSalonSlidesIn] = useState(false)
  const [learningDraft, setLearningDraft] = useState<SalonLearningDraft | null>(null)
  const [dragonGiftBook, setDragonGiftBook] = useState<Book | null>(null)
  const [echoCustomName, setEchoCustomName] = useState<string | null>(initial.echoCustomName)
  const [financialEchoVitality, setFinancialEchoVitality] = useState(initial.financialEchoVitality)
  const [financialEchoLastLearningAt, setFinancialEchoLastLearningAt] = useState(initial.financialEchoLastLearningAt)
  const [financialEchoRecentGenres, setFinancialEchoRecentGenres] = useState(initial.financialEchoRecentGenres)
  const [financialEchoAppliedDecayHours, setFinancialEchoAppliedDecayHours] = useState(initial.financialEchoAppliedDecayHours)
  const [financialVitalityReaction, setFinancialVitalityReaction] = useState<FinancialEchoVitalityReaction | null>(null)
  const vitalityReactionId = useRef(0)
  const [soundOn, setSoundOn] = useState(initial.soundOn)
  const [bgmVolume, setBgmVolume] = useState(initial.bgmVolume)
  const [sanctuaryBgmChoice, setSanctuaryBgmChoice] = useState<SanctuaryBgmChoice>(initial.sanctuaryBgmChoice)
  // 「すみかの空」の設定はなくした。空は既定の夜で固定する（以前に選んだ空は使わない）。
  const sanctuaryTheme: SanctuaryTheme = 'night'
  // 入会した日と同じ日付にだけ、庭に飾りと「◯年◯ヶ月 Anniversary」の案内板が出る
  const garden = useGardenDecoration()
  const [salonProfile, setSalonProfile] = useState(loadSalonProfile)
  const [salonProfileStorageError, setSalonProfileStorageError] = useState('')
  const [needsPlayerName] = useState(() => {
    try {
      // 進行リセット後は、保存済みのプロフィールを残したまま登録状態だけを解除し、
      // 名前の確認・変更から再開できるようにする。
      return localStorage.getItem(SALON_PROFILE_REGISTRATION_KEY) !== 'true'
    } catch {
      return true
    }
  })
  // シーン一覧の「オープニング」（?opening=preview）：登録済みでもオープニングをプレビューで見せる（何も保存しない）
  const [openingPreview] = useState(() => (
    sitePathname() === '/' && new URLSearchParams(window.location.search).get('opening') === 'preview'
  ))
  // オープニングが前に出ているあいだは、後ろのすみかを静かにしておく（BGM・通知のお願い・操作）。保存の判断は needsPlayerName のまま
  const openingVisible = needsPlayerName || openingPreview
  // 作業用画面（トップページを放置すると出る）。?work=preview なら、待たずにすぐ見せる（確認用）
  const [workScreen, setWorkScreen] = useState(false)
  const [workScreenCovered, setWorkScreenCovered] = useState(false)
  // 庭を1年かけて横切る亀。庭が見えているあいだは、日付が変わっても動かさない
  const turtleWalk = useTurtleDay(archiveOpen || openingVisible || workScreenCovered || view !== 'home', garden.testMonth)
  const { day: turtle, look: lookAtTurtle } = turtleWalk
  // 作業用画面で選んだミュートと音量。その画面が出ているあいだだけ効き、トップページに戻ると、サイトの設定の音に戻る（null なら、設定のまま）
  const [workScreenSound, setWorkScreenSound] = useState<{ on: boolean; volume: number } | null>(null)
  const homeSoundOn = workScreen && workScreenSound ? workScreenSound.on : soundOn
  const homeBgmVolume = workScreen && workScreenSound ? workScreenSound.volume : bgmVolume
  // 作業用画面から戻った直後だけ、音量を急に変えずになめらかに戻す
  const leftWorkScreen = useRef(false)
  const [workScreenPreview, setWorkScreenPreview] = useState(() => (
    sitePathname() === '/' && new URLSearchParams(window.location.search).get('work') === 'preview'
  ))
  // 作業用画面の相棒を、?work=preview&companion=egg のように選んで見る（確認用。トップページに戻るまで）
  const [workCompanionPreview, setWorkCompanionPreview] = useState(() => previewWorkCompanion(window.location.search))
  // サイトを開いたときの「ひとりの時間」の絵を、?off=preview のように選んで見る（確認用。見せるだけで、記録は変えない）
  const [offTimePreview, setOffTimePreview] = useState(() => (sitePathname() === '/' ? previewOffTime(window.location.search) : null))
  const offTimePreviewForm = offCompanionForm(offTimePreview?.who)
  const offTimePreviewFirst = offTimePreview?.who === 'first'
  // トップページに見えているエコーの姿。スリープモードのドット絵も同じ姿にするので、どちらもここから受け取る
  const shownEcho = {
    stage: offTimePreviewForm?.stage ?? evolutionStage,
    form: offTimePreviewForm?.form ?? evolutionForm ?? dominantGenre(stats),
    rebelType: offTimePreviewForm?.rebelType ?? echoRebelType,
    asset: offTimePreviewForm?.asset ?? echoAdolescentAsset,
    eggReceived: offTimePreviewFirst ? false : offTimePreviewForm ? true : eggReceived,
  }
  const [playerNameError, setPlayerNameError] = useState('')
  const [resetProgressError, setResetProgressError] = useState('')
  // 管理者画面は管理者だけ。保存済みの adminMode が残っていても、一般の会員には出さない
  const [adminMode, setAdminMode] = useState(() => initial.adminMode && isAdmin())
  const [accountSignedOut, setAccountSignedOut] = useState(false)
  const [teachingBook, setTeachingBook] = useState<Book | null>(null)
  const [archiveTeachId, setArchiveTeachId] = useState<string | null>(null)
  const [archiveResumeBookId, setArchiveResumeBookId] = useState<string | null>(null)
  const [showLearningPrelude, setShowLearningPrelude] = useState(false)
  const [learningPreludeMode, setLearningPreludeMode] = useState<'evolution' | 'replay'>('evolution')
  const [showEvolutionPrelude, setShowEvolutionPrelude] = useState(false)
  const [showEvolution, setShowEvolution] = useState(false)
  const [showBirth, setShowBirth] = useState(false)
  const [showTutorial, setShowTutorial] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [showOverallManagement, setShowOverallManagement] = useState(false)
  const [showNotifyPrompt, setShowNotifyPrompt] = useState(false)
  const { guide: homeGuide, opener: homeGuideOpener, openGuide: openHomeGuide, closeGuide: closeHomeGuide } = useHomeGuide()
  // 使い方や、ホーム画面に追加する方法を見ているあいだは、すみかの曲を止める（曲が流れていると、iPhone の「≡」が、動画とちがう形になる）
  const showHowTo = showTutorial || homeGuide !== null
  // まとめて与えたあと、本にページを綴じる映像を流しているあいだ
  const [giftBinding, setGiftBinding] = useState(false)
  const [archiveSoundOn, setArchiveSoundOn] = useState(true)
  const [motionPreference, setMotionPreference] = useState<MotionPreference>(initial.motionPreference)
  const reduced = motionPreference === 'reduced'
  const displayEchoName = echoCustomName ?? 'エコー'
  const weakDragonCompanion = dragonCompanion && !eggReceived && evolutionStage === 0
  const echoAvatarForm = evolutionForm ?? dominantGenre(stats)
  // プレイヤーのアバター（既定）は、すみかに見えているエコーの姿に合わせる。
  const echoAvatar = useMemo(
    () => currentEchoAvatar({ stage: evolutionStage, form: echoAvatarForm, eggReceived, dragonCompanion, dragonVitality, rebelType: echoRebelType, asset: echoAdolescentAsset }),
    [evolutionStage, echoAvatarForm, eggReceived, dragonCompanion, dragonVitality, echoRebelType, echoAdolescentAsset],
  )
  // 出会ったエコーの姿を残す（進化したあとも、アイコンに選べる）
  useEffect(() => {
    const ids = metEchoIds({ stage: evolutionStage, form: evolutionForm, rebelType: echoRebelType, asset: echoAdolescentAsset, eggReceived, dragonCompanion, dragonVitality })
    setSalonProfile((current) => withMetEchoes(current, ids))
  }, [evolutionStage, evolutionForm, echoRebelType, echoAdolescentAsset, eggReceived, dragonCompanion, dragonVitality])
  // 孵化したあとのエコーは、どの形態でも生命力をもつ（生命力ごとの絵は docs/echo-evolution.md）。
  const financialEchoActive = evolutionStage > 0

  useEffect(() => {
    if (evolutionStage === 0) return
    preloadEchoArt({ stage: evolutionStage, form: echoAvatarForm, rebelType: echoRebelType, asset: echoAdolescentAsset })
  }, [evolutionStage, echoAvatarForm, echoRebelType, echoAdolescentAsset])

  // 初回表示が終わるまでは遷移先を読まず、トップのHTMLと背景を最優先にする。
  // オープニングのあいだも読まない（曲と、立体の学びの書が先）
  useEffect(() => {
    if (openingVisible) return
    const sources = [
      siteUrl('meguru/assets/wall-emblem-monitor.webp'),
      siteUrl('quadrant2/second-quadrant-garden.webp'),
      siteUrl(SALON_CHAT_BACKDROP),
    ]
    let timer: number | undefined
    const prefetch = () => {
      sources.forEach((src) => {
        const img = new Image()
        img.decoding = 'async'
        img.setAttribute('fetchpriority', 'low')
        img.src = src
      })
    }
    const schedule = () => {
      timer = window.setTimeout(prefetch, 1200)
    }
    if (document.documentElement.classList.contains('meguru-content-waiting')) {
      window.addEventListener('meguru:site-loader-hidden', schedule, { once: true })
    } else {
      schedule()
    }
    return () => {
      window.removeEventListener('meguru:site-loader-hidden', schedule)
      if (timer !== undefined) window.clearTimeout(timer)
    }
  }, [openingVisible])

  useEffect(() => {
    // account-sync.js が、ログインが切れて記録を保存できなくなったときに知らせる
    const signedOut = () => setAccountSignedOut(true)
    window.addEventListener('meguru:account-signed-out', signedOut)
    return () => window.removeEventListener('meguru:account-signed-out', signedOut)
  }, [])

  useEffect(() => {
    const updateVideoLearningCompleted = () => setVideoLearningCompleted(hasCompletedVideoLearning())
    window.addEventListener('pageshow', updateVideoLearningCompleted)
    window.addEventListener('storage', updateVideoLearningCompleted)
    return () => {
      window.removeEventListener('pageshow', updateVideoLearningCompleted)
      window.removeEventListener('storage', updateVideoLearningCompleted)
    }
  }, [])

  useEffect(() => {
    if (location.pathname !== '/') return
    const params = new URLSearchParams(location.search)
    if (params.get('learning') !== 'library') return
    params.delete('learning')
    const search = params.toString()
    routerNavigate({ pathname: '/', search: search ? `?${search}` : '' }, { replace: true })
  }, [location.pathname, location.search, routerNavigate])

  useEffect(() => {
    if (!financialEchoActive) return
    // 1時間に 1 ずつ減る。開いたままでも1分ごとに確かめ、ちょうど1時間たったところで減らす
    const applyLearningDecay = () => {
      const decay = financialEchoVitalityDecay(
        financialEchoVitality,
        financialEchoLastLearningAt,
        financialEchoAppliedDecayHours,
      )
      if (decay.additionalHours <= 0) return
      const transition = financialEchoVitalityTransition(financialEchoVitality, decay.vitality)
      setFinancialEchoVitality(decay.vitality)
      setFinancialEchoAppliedDecayHours(decay.appliedDecayHours)
      if (transition) {
        vitalityReactionId.current += 1
        setFinancialVitalityReaction({ ...transition, id: vitalityReactionId.current })
      }
    }
    const interval = window.setInterval(applyLearningDecay, 60 * 1000)
    window.addEventListener('focus', applyLearningDecay)
    document.addEventListener('visibilitychange', applyLearningDecay)
    return () => {
      window.clearInterval(interval)
      window.removeEventListener('focus', applyLearningDecay)
      document.removeEventListener('visibilitychange', applyLearningDecay)
    }
  }, [financialEchoActive, financialEchoVitality, financialEchoLastLearningAt, financialEchoAppliedDecayHours])

  // すみかの上に重なる画面（物語・設定・チャットなど）が開いているか
  const overlayOpen = Boolean(sceneJourney || adminMode || teachingBook || showLearningPrelude || showEvolutionPrelude || showEvolution || showBirth || showHowTo || showSettings || showOverallManagement || showSalonLearning || dragonGiftBook || giftBinding)

  // 通知：サイトを開くたびに、この端末の送り先をサーバーに知らせなおす
  useEffect(() => {
    refreshNotificationSubscription()
  }, [])

  // どの画面からも開けるチャット（右下のボタン・public/meguru/floating-chat.js）：
  // チャットルームが開いているか（すみかの＋のチャットルームと同じ条件）と、未読のまとめを書いておく（動画の画面などでも読む）。
  // ボタンを出すのは、物語・オープニング・ほかの画面（設定やチャットルームそのものなど）が重なっていないときだけ
  const chatEnabled = videoLearningCompleted || dragonCompanion || eggReceived || evolutionStage > 0
  useEffect(() => {
    writeSalonChatSummary({ enabled: chatEnabled, echoAvatar: { src: echoAvatar.src, label: echoAvatar.label } })
  }, [chatEnabled, echoAvatar.src, echoAvatar.label])
  const floatingChatOn = chatEnabled && !openingVisible && !overlayOpen && !showNotifyPrompt && !workScreen
  useEffect(() => {
    document.documentElement.dataset.meguruChat = floatingChatOn ? 'on' : 'off'
  }, [floatingChatOn])

  // 作業用画面（スリープモード）は、シーン5を見終えてから使える。卵を受け取ったあと・孵化したあとは、シーン5より先なので使える。
  // 確認用のリンク（?work=preview）は、管理者ならいつでも開ける
  const workScreenUnlocked = scene4Gift.scene5Completed || eggReceived || evolutionStage > 0 || (workScreenPreview && isAdmin())
  // トップページだけが見えている状態で、1分間なにも操作がなければ切り替える。BGM は流れたまま。
  // チャットの小窓は別の枠（iframe）で、中の操作がここに届かないので、開いているあいだは数えない
  const openWorkScreen = useCallback(() => {
    setWorkScreenPreview(false)
    // 通知をオンにし終えた案内が残っていたら、戻ってきたときにもう一度お願いしない
    if ('Notification' in window && Notification.permission === 'granted') setShowNotifyPrompt(false)
    leftWorkScreen.current = false
    setWorkScreen(true)
  }, [])
  const changeWorkScreenSound = useCallback((on: boolean, volume: number) => setWorkScreenSound({ on, volume: normalizeBgmVolume(volume) }), [])
  const closeWorkScreen = useCallback(() => {
    leftWorkScreen.current = true
    setWorkScreen(false)
    setWorkScreenSound(null)
    // 確認用のリンクで選んだ相棒は、はじめの 1 回だけ。次からは、トップページに見えている姿にする
    setWorkCompanionPreview(null)
  }, [])
  const floatingChatOpen = useSyncExternalStore(watchFloatingChat, isFloatingChatOpen)
  const onlyTopPage = !archiveOpen && view === 'home' && !openingVisible && !overlayOpen && !vitalityRise && !floatingChatOpen
  useIdle(workScreenUnlocked && onlyTopPage && !workScreen, workScreenPreview ? 600 : WORK_SCREEN_IDLE_MS, openWorkScreen)
  // スマホは切り替わる前に画面が自動で消えることが多いので、トップページと作業用画面では消えないようにする（ホーム画面に追加する方法の動画も、見終わる前に消えないように）
  useScreenAwake((workScreenUnlocked && onlyTopPage) || homeGuide !== null)

  // 通知：はじめてすみかを開いたとき（ほかの画面が重なっていないとき）に、通知をオンにしてもらうお願いを出す
  const notifyPromptChecked = useRef(false)
  useEffect(() => {
    // エコーの生命力が上がる演出の最中は待つ
    if (notifyPromptChecked.current || view !== 'home' || openingVisible || overlayOpen || vitalityRise || workScreen) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      void shouldAskForNotifications().then((ask) => {
        if (cancelled) return
        notifyPromptChecked.current = true
        if (ask) setShowNotifyPrompt(true)
      })
    }, 1400)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [view, openingVisible, overlayOpen, vitalityRise, workScreen])

  // 通知：朝夜の文面を端末で作れるよう、エコーの様子をこの端末にだけ置く（サーバーには送らない）
  useEffect(() => {
    const mode = evolutionStage > 0 ? 'echo' : eggReceived ? 'egg' : dragonCompanion ? 'dragon' : 'none'
    let avatar = ''
    try { avatar = new URL(echoAvatar.src, window.location.href).href } catch { /* 絵がなくても通知は出せる */ }
    saveEchoNotifyState({
      mode,
      name: displayEchoName,
      vitality: financialEchoVitality,
      lastLearningAt: financialEchoLastLearningAt,
      appliedDecayHours: financialEchoAppliedDecayHours,
      dragonVitality,
      avatar,
    })
  }, [evolutionStage, eggReceived, dragonCompanion, displayEchoName, financialEchoVitality, financialEchoLastLearningAt, financialEchoAppliedDecayHours, dragonVitality, echoAvatar.src])

  useEffect(() => {
    document.title = archiveOpen ? `めぐるマネーサロン — ${displayEchoName}の学びのページ` : `めぐるマネーサロン — ${displayEchoName}と学びのページ`
    document.querySelector('meta[name="description"]')?.setAttribute('content', archiveOpen ? `学びのページを${displayEchoName}の本に蓄え、日々の問いかけで思い出す体験。` : `動画で学び、${displayEchoName}の本にページを蓄え、成長と記憶を見返す体験。`)
  }, [displayEchoName, archiveOpen])

  useEffect(() => {
    document.documentElement.classList.toggle('motion-reduced', !archiveOpen && reduced)
    document.documentElement.classList.toggle('motion-full', !archiveOpen && !reduced)
  }, [reduced, archiveOpen])

  useEffect(() => {
    const sanctuaryActive = !openingVisible && view === 'home' && !showLearningPrelude && !showEvolutionPrelude && !showEvolution && !showBirth && !teachingBook && !showHowTo && !showSalonLearning && !dragonGiftBook && !giftBinding
    syncSanctuaryBgm(archiveOpen || sanctuaryActive, archiveOpen ? soundOn && archiveSoundOn : homeSoundOn, homeBgmVolume, sanctuaryBgmChoice, leftWorkScreen.current ? 0.4 : undefined)
    leftWorkScreen.current = false
  }, [archiveOpen, archiveSoundOn, openingVisible, view, showLearningPrelude, showEvolutionPrelude, showEvolution, showBirth, teachingBook, showHowTo, showSalonLearning, dragonGiftBook, giftBinding, soundOn, homeSoundOn, homeBgmVolume, sanctuaryBgmChoice])

  useEffect(() => {
    const learningBookActive = !openingVisible && ((view === 'create' || view === 'library') || showSalonLearning) && !showLearningPrelude && !showEvolutionPrelude && !showEvolution && !showBirth && !teachingBook && !showHowTo && !dragonGiftBook
    syncLearningBookBgm(!archiveOpen && learningBookActive, soundOn, bgmVolume)
  }, [archiveOpen, openingVisible, view, showLearningPrelude, showEvolutionPrelude, showEvolution, showBirth, teachingBook, showHowTo, showSalonLearning, dragonGiftBook, soundOn, bgmVolume])

  // 画面のどこかにふれたら、まだ鳴っていない曲を鳴らす。iPhone が音を許すのは、指を置いたとき（pointerdown）ではなく、離したとき
  useEffect(() => {
    const types = ['touchend', 'pointerup', 'click', 'keydown'] as const
    types.forEach((type) => window.addEventListener(type, resumeBackgroundAudio, { capture: true, passive: true }))
    return () => types.forEach((type) => window.removeEventListener(type, resumeBackgroundAudio, { capture: true }))
  }, [])

  useEffect(() => {
    const resume = () => {
      if (document.visibilityState === 'hidden') return
      resumeBackgroundAudio()
      const overlayOpen = showLearningPrelude || showEvolutionPrelude || showEvolution || showBirth || teachingBook || showHowTo || showSalonLearning || dragonGiftBook || giftBinding
      const learningBookActive = !openingVisible && ((view === 'create' || view === 'library') || showSalonLearning) && !showLearningPrelude && !showEvolutionPrelude && !showEvolution && !showBirth && !teachingBook && !showHowTo && !dragonGiftBook
      syncSanctuaryBgm(archiveOpen || (!openingVisible && view === 'home' && !overlayOpen), archiveOpen ? soundOn && archiveSoundOn : homeSoundOn, homeBgmVolume, sanctuaryBgmChoice)
      syncLearningBookBgm(!archiveOpen && learningBookActive, soundOn, bgmVolume)
    }
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('pageshow', resume)
    window.addEventListener('focus', resume)
    return () => {
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('pageshow', resume)
      window.removeEventListener('focus', resume)
    }
  }, [archiveOpen, archiveSoundOn, openingVisible, view, showLearningPrelude, showEvolutionPrelude, showEvolution, showBirth, teachingBook, showHowTo, showSalonLearning, dragonGiftBook, giftBinding, soundOn, homeSoundOn, bgmVolume, homeBgmVolume, sanctuaryBgmChoice])

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        // シーン8で選んだ本の姿は、保存されている値をそのまま残す（src/lib/echo-book.ts）
        ...storedEchoBookFields(),
        // 進化した日時（学びの書の奥付の「第2刷」「第3刷」。src/lib/echo-printings.ts）
        ...storedEvolutionDates(evolutionStage),
        books, memories, stats,
        evolved: evolutionStage > 0,
        evolutionStage, evolutionForm, eggReceived, dragonCompanion,
        dragonAct2Stage, dragonPendingBookId, dragonVitality, dragonGivenBookIds,
        motionPreference, soundOn, bgmVolume, bgmVolumeSettled: true, sanctuaryBgmChoice, sanctuaryTheme, adminMode,
        echoCustomName, financialEchoVitality,
        financialEchoLastLearningAt, financialEchoRecentGenres, financialEchoAppliedDecayHours,
        echoRebelType, echoAdolescentAsset, echoVitalityAllFormsSince,
      }))
    } catch {
      // The experience remains fully usable for this visit when storage is unavailable.
    }
  }, [books, memories, stats, evolutionStage, evolutionForm, eggReceived, dragonCompanion, dragonAct2Stage, dragonPendingBookId, dragonVitality, dragonGivenBookIds, motionPreference, soundOn, bgmVolume, sanctuaryBgmChoice, sanctuaryTheme, adminMode, echoCustomName, financialEchoVitality, financialEchoLastLearningAt, financialEchoRecentGenres, financialEchoAppliedDecayHours, echoRebelType, echoAdolescentAsset, echoVitalityAllFormsSince])
  // 全体管理で選んだ進化の演出へ移る（上の保存が終わってから移るよう、保存の後ろに置く）
  useEffect(() => {
    if (evolutionVisit) window.location.assign(evolutionVisit.url)
  }, [evolutionVisit])

  useEffect(() => {
    // 名前を確定するまでは初期プロフィールを保存せず、未登録状態を上書きしない。
    if (needsPlayerName) return
    try {
      localStorage.setItem(SALON_PROFILE_STORAGE_KEY, JSON.stringify(salonProfile))
      setSalonProfileStorageError('')
    } catch {
      setSalonProfileStorageError('保存領域を利用できないため、サロン設定はこの画面を閉じるまでの一時表示です。画像を減らすか、ブラウザの保存設定をご確認ください。')
    }
  }, [salonProfile, needsPlayerName])

  // 右下のチャットの小窓（別の画面として開く）でアイコンなどを変えたら、この画面のサロンの設定も新しくする
  // （この画面が覚えている古い設定で、あとから上書きしないように）
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== SALON_PROFILE_STORAGE_KEY || event.newValue === null) return
      const next = loadSalonProfile()
      setSalonProfile((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const goHome = useCallback(() => {
    setFinancialVitalityReaction(null)
    setSceneJourney(null)
    setView('home')
    setTeachingBook(null)
    setArchiveTeachId(null)
    setShowLearningPrelude(false)
    setShowEvolutionPrelude(false)
    setShowEvolution(false)
    setShowBirth(false)
    setShowTutorial(false)
    setShowSettings(false)
    setShowOverallManagement(false)
    setShowSalonLearning(false)
    setDragonGiftBook(null)
    setLearningDraft(null)
  }, [])

  const openArchive = useCallback(() => {
    goHome()
    setArchiveResumeBookId(null)
    routerNavigate('/echo-archive/index.html?collection=1')
  }, [goHome, routerNavigate])

  const openBookManager = useCallback(() => {
    goHome()
    setArchiveResumeBookId(null)
    routerNavigate('/?book-manager=1')
  }, [goHome, routerNavigate])

  const openVideoManager = useCallback(() => {
    goHome()
    setArchiveResumeBookId(null)
    routerNavigate('/?book-manager=1&video-manager=1')
  }, [goHome, routerNavigate])

  const openBookCreator = useCallback(() => {
    goHome()
    setArchiveResumeBookId(null)
    routerNavigate('/?book-manager=1&book-editor=new')
  }, [goHome, routerNavigate])

  const closeArchive = useCallback(() => {
    goHome()
    setArchiveResumeBookId(null)
    routerNavigate('/', { replace: true })
  }, [goHome, routerNavigate])

  const goMemories = useCallback(() => {
    setView('memory')
    setTeachingBook(null)
    setArchiveTeachId(null)
    setShowLearningPrelude(false)
    setShowEvolutionPrelude(false)
    setShowEvolution(false)
    setShowBirth(false)
    setShowTutorial(false)
    setShowSettings(false)
  }, [])

  const startCreate = useCallback(() => {
    setShowTutorial(false)
    setShowSettings(false)
    if (weakDragonCompanion) {
      setLearningDraft(null)
      setSalonSlidesIn(true)
      setShowSalonLearning(true)
      return
    }
    if (evolutionStage === 0) {
      if (eggReceived) setShowBirth(true)
      return
    }
    setShowBirth(false)
    setView('create')
  }, [evolutionStage, eggReceived, weakDragonCompanion])

  const closeTutorial = useCallback(() => setShowTutorial(false), [])
  const closeSettings = useCallback(() => setShowSettings(false), [])
  const changeAdminMode = useCallback((value: boolean) => {
    setAdminMode(value && isAdmin())
    setShowSettings(false)
    setShowOverallManagement(false)
  }, [])

  const addBook = useCallback((book: Book) => {
    setBooks((current) => current.some((item) => item.id === book.id) ? current : [book, ...current])
  }, [])

  const openSalonLearning = useCallback(() => {
    setLearningDraft(null)
    setDragonGiftBook(null)
    setSalonSlidesIn(true)
    setShowSalonLearning(true)
  }, [])

  // チャットルームが右へ抜けて閉じるとき：戻り先のすみかを、先に後ろへ出しておく（本の一覧などから開いていたとき）
  const showHomeBehind = useCallback(() => {
    // チャットルームを開いているあいだに日付が変わっていたら、庭が見えはじめる前に、亀を進めておく
    lookAtTurtle()
    setSceneJourney(null)
    setView('home')
  }, [lookAtTurtle])
  // チャットルームが右からすべり込み終わったら、後ろに残しておいたズームの絵（あずまや）を片づける
  const finishSalonEntrance = useCallback(() => setSceneJourney(null), [])

  const startSalonJourney = useCallback(() => {
    playSceneJourneySound(soundOn)
    // 掲示板からは、進行状況にかかわらずチャットのサロンを開く。
    setSceneJourney('salon')
  }, [soundOn])
  // 動画会員サイトで最初のページを受け取ったあと（continue）は、シーン4の続きへ直接進む。
  const videoLearningHref = storyLearningStep === 'loop'
    ? siteUrl('video-learning/index.html?mode=loop')
    : storyLearningStep === 'continue'
      ? siteUrl('meguru/scene4/index.html')
      : storyLearningStep === 'video'
        ? siteUrl('video-learning/index.html?mode=next')
        : siteUrl('video-learning/index.html?mode=first')
  const startVideoLearning = useCallback(() => {
    playSceneJourneySound(soundOn)
    // 机からはチャットを挟まず、進行に対応した動画会員サイトへ進む。
    setSceneJourney('video')
  }, [soundOn])
  const startQuadrant2Journey = useCallback(() => {
    playSceneJourneySound(soundOn)
    setSceneJourney('quadrant2')
  }, [soundOn])
  const completeSceneJourney = useCallback(() => {
    // チャットルームは、着いたあずまやの絵の上に、右から左へすべり込む（SalonLearningPage）。ズームの絵は、それが終わってから片づける
    if (sceneJourney === 'salon') {
      openSalonLearning()
      return
    }
    document.documentElement.classList.add('is-scene-journey-arrival')
    if (sceneJourney === 'video') {
      window.location.assign(videoLearningHref)
      return
    }
    if (sceneJourney === 'quadrant2') setView('quadrant2')

    // 遷移先の画像が読み込まれ、デコードされ、描画されるまでは、
    // ズーム後の背景を解除しない。これで一瞬の暗い画面を防ぐ。
    void (async () => {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
      const images = Array.from(document.querySelectorAll<HTMLImageElement>('.quadrant2-screen .dragon-salon-backdrop img'))
      await Promise.all(images.map(async (image) => {
        if (!image.complete || image.naturalWidth === 0) {
          await new Promise<void>((resolve) => {
            const timer = window.setTimeout(resolve, 2500)
            image.addEventListener('load', () => { window.clearTimeout(timer); resolve() }, { once: true })
            image.addEventListener('error', () => { window.clearTimeout(timer); resolve() }, { once: true })
          })
        }
        await image.decode().catch(() => {})
      }))
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
      // 到着先の要素が残る間は入場アニメーションを再開しない。
      // html側の一時クラスを外しても、画面が再び透明から始まらないようにする。
      document.querySelector<HTMLElement>('.quadrant2-screen')?.classList.add('is-scene-journey-arrived')
      setSceneJourney(null)
      window.setTimeout(() => document.documentElement.classList.remove('is-scene-journey-arrival'), 500)
    })()
  }, [sceneJourney, openSalonLearning, videoLearningHref])

  const completeSalonContent = useCallback((draft: SalonLearningDraft) => {
    setLearningDraft(draft)
    setShowSalonLearning(false)
    setView('create')
  }, [])

  const startDragonGift = useCallback((book: Book) => {
    const canGift = dragonAct2Stage === 'ready-to-resume' || dragonAct2Stage === 'complete'
    if (!weakDragonCompanion || !canGift || dragonGivenBookIds.includes(book.id)) return
    setDragonGiftBook(book)
  }, [weakDragonCompanion, dragonAct2Stage, dragonGivenBookIds])

  const handleDragonBookReady = useCallback((book: Book) => {
    setLearningDraft(null)
    setView('home')
    if (dragonAct2Stage === 'complete') {
      setDragonGiftBook(book)
      return
    }
    setDragonPendingBookId(book.id)
    setDragonAct2Stage('ready-to-resume')
    // 第2幕の学びは、綴じた本をそのまますみかの贈与画面へ渡す。
    setDragonGiftBook(book)
  }, [dragonAct2Stage])

  const handleSalonBookReady = useCallback((book: Book) => {
    if (weakDragonCompanion) {
      handleDragonBookReady(book)
      return
    }
    setLearningDraft(null)
    setView('home')
    // 出会い前の学びは本として残し、まだ出会っていないドラゴンへは渡さない。
    if (evolutionStage > 0) setTeachingBook(book)
  }, [weakDragonCompanion, handleDragonBookReady, evolutionStage])

  // 学びの書の管理画面から、まだエコーに与えていないページをまとめて与える。1枚ごとに生命力 +25（最大100）。
  // 孵化する前はドラゴンのエコー、孵化したあとは今のエコーの生命力が、同じだけ上がる。
  const giveArchivePagesToEcho = useCallback((giftIds: string[]) => {
    if (!scene4Gift.ready) return null
    const fresh = Array.from(new Set(giftIds)).filter((id) => id && !dragonGivenBookIds.includes(id))
    if (!fresh.length) return null
    const before = financialEchoActive ? financialEchoVitality : dragonVitality
    const after = Math.min(100, before + ECHO_PAGE_VITALITY_GAIN * fresh.length)
    setDragonGivenBookIds((current) => [...current, ...fresh.filter((id) => !current.includes(id))])
    if (financialEchoActive) {
      setFinancialEchoVitality(after)
      setFinancialEchoLastLearningAt(new Date().toISOString())
      setFinancialEchoAppliedDecayHours(0)
    } else {
      setDragonVitality(after)
      setDragonAct2Stage('complete')
      setDragonPendingBookId(null)
    }
    // 生命力がもう100％で増えないときも、上がっていく演出は見せる
    const rise = vitalityRiseOf(before, after)
    if (rise) {
      setVitalityRise(rise)
      try { localStorage.setItem(VITALITY_RISE_KEY, JSON.stringify({ before, after, at: new Date().toISOString(), source: 'archive' })) } catch { /* すみかへ戻ると、画面の記録から演出する */ }
    }
    return { before, after, count: fresh.length }
  }, [scene4Gift.ready, dragonGivenBookIds, dragonVitality, financialEchoActive, financialEchoVitality])
  const archiveEchoGifts = { givenIds: dragonGivenBookIds, vitality: financialEchoActive ? financialEchoVitality : dragonVitality, ready: scene4Gift.ready, scene4BookId: scene4Gift.bookId }

  // 獲得したのに、まだエコーに与えていない学びのページ（「続けて学習する」を選んだ分など）。
  // トップページの「次の一歩」の中で知らせて、まとめて与えられるようにする。卵のあいだは、受け取る相手がいないので出さない。
  const giftNoticeOn = !archiveOpen && view === 'home' && scene4Gift.ready && (weakDragonCompanion || evolutionStage > 0)
  const archiveRaw = useSyncExternalStore(watchArchive, () => giftNoticeOn ? readArchiveRaw() : null)
  const pendingGifts = useMemo(() => pendingGiftIdsIn(archiveRaw, { givenIds: dragonGivenBookIds, scene4BookId: scene4Gift.bookId }), [archiveRaw, dragonGivenBookIds, scene4Gift.bookId])
  const latestGive = useRef(giveArchivePagesToEcho)
  useEffect(() => { latestGive.current = giveArchivePagesToEcho }, [giveArchivePagesToEcho])
  const givePendingPages = useCallback(() => {
    if (giftBinding || !pendingGifts.length) return
    setGiftBinding(true)
    // 本にページを綴じる映像のあとで与える（途中で画面を閉じても、まだ与えていないページのまま残る）
    playGiftBinding({
      soundOn,
      onEnd: () => {
        setGiftBinding(false)
        latestGive.current(pendingGifts)
      },
    })
  }, [giftBinding, pendingGifts, soundOn])

  const giveDragonBook = useCallback((book: Book) => {
    if (dragonGivenBookIds.includes(book.id)) return dragonVitality
    const next = Math.min(100, dragonVitality + 20)
    setDragonGivenBookIds((current) => current.includes(book.id) ? current : [...current, book.id])
    setDragonVitality(next)
    setDragonAct2Stage('complete')
    setDragonPendingBookId(null)
    return next
  }, [dragonGivenBookIds, dragonVitality])

  // 記憶の回廊から渡された書を、学びの書をつくると同じ授与の儀式でエコーに教える。
  const teachArchiveBook = useCallback((book: Book) => {
    addBook(book)
    goHome()
    setArchiveTeachId(book.id)
    setTeachingBook(book)
    routerNavigate('/')
  }, [addBook, goHome, routerNavigate])

  // 授与のあと、聞かせた書の「二人の記憶」画面へ戻る。
  const returnToArchive = useCallback(() => {
    setArchiveResumeBookId(archiveTeachId)
    setArchiveTeachId(null)
    setTeachingBook(null)
    setFinancialVitalityReaction(null)
    routerNavigate('/echo-archive/index.html')
  }, [archiveTeachId, routerNavigate])

  const saveTeaching = useCallback(() => {
    if (!teachingBook) return
    const taughtBook = teachingBook
    setStats((current) => ({ ...current, [taughtBook.genre]: current[taughtBook.genre] + 8 }))
    setMemories((current) => [{
      ...taughtBook,
      id: `memory-${taughtBook.id}-${Date.now()}`,
      taughtAt: todayLabel(),
    }, ...current])
    if (financialEchoActive) {
      const recovery = financialEchoLearningRecovery(financialEchoVitality, taughtBook.genre, financialEchoRecentGenres)
      const transition = financialEchoVitalityTransition(financialEchoVitality, recovery.vitality)
      setFinancialEchoVitality(recovery.vitality)
      setFinancialEchoRecentGenres(recovery.recentGenres)
      setFinancialEchoLastLearningAt(new Date().toISOString())
      setFinancialEchoAppliedDecayHours(0)
      if (transition) {
        vitalityReactionId.current += 1
        setFinancialVitalityReaction({ ...transition, id: vitalityReactionId.current })
      }
    }
  }, [teachingBook, financialEchoActive, financialEchoVitality, financialEchoRecentGenres])

  const completeBirth = useCallback((form: GenreId) => {
    setEvolutionForm(form)
    setEvolutionStage((current) => Math.max(current, 1) as EchoStage)
    setFinancialEchoLastLearningAt(new Date().toISOString())
    setFinancialEchoAppliedDecayHours(0)
  }, [])

  const completeEvolution = useCallback((nextStage: EvolvedEchoStage) => {
    setEvolutionStage((current) => Math.max(current, nextStage) as EchoStage)
    if (nextStage === 2) setEvolutionForm((current) => current ?? dominantGenre(stats))
  }, [stats])
  // 反抗期へ進む前に、タイプを3つの中からランダムに1つ決めておく（進化の演出で、その姿を見せるため）。
  const evolutionTargetForm = evolutionForm ?? dominantGenre(stats)
  const ensureEchoRebelType = useCallback(() => {
    setEchoRebelType((current) => isEchoRebelType(current, evolutionTargetForm) ? current : randomEchoRebelType(evolutionTargetForm))
  }, [evolutionTargetForm])
  const toggleSound = useCallback(() => setSoundOn((current) => !current), [])
  const changeBgmVolume = useCallback((volume: number) => {
    const normalized = normalizeBgmVolume(volume)
    updateBgmVolume(normalized)
    setBgmVolume(normalized)
  }, [])
  const changeMotionPreference = useCallback((next: MotionPreference) => {
    try {
      // すみかで明示した設定を、物語側の一時的な上書きより優先する。
      localStorage.removeItem('meguru-story-motion-v1')
    } catch {
      // 保存領域にアクセスできない場合でも、現在のすみかの表示は切り替える。
    }
    setMotionPreference(next)
  }, [])
  const toggleMotion = useCallback(() => changeMotionPreference(reduced ? 'full' : 'reduced'), [changeMotionPreference, reduced])
  const nameEcho = useCallback((name: string | null) => setEchoCustomName(normalizeEchoName(name)), [])
  const registerPlayerName = useCallback((name: string): boolean => {
    try {
      const next = { ...salonProfile, displayName: name }
      localStorage.setItem(SALON_PROFILE_STORAGE_KEY, JSON.stringify(next))
      localStorage.setItem(SALON_PROFILE_REGISTRATION_KEY, 'true')
      const saved = JSON.parse(localStorage.getItem(SALON_PROFILE_STORAGE_KEY) || '{}')
      if (saved.displayName !== name || localStorage.getItem(SALON_PROFILE_REGISTRATION_KEY) !== 'true') throw new Error('verify')
      setSalonProfile(next)
      setPlayerNameError('')
      return true
    } catch {
      setPlayerNameError('お名前を保存できませんでした。もう一度お試しください。')
      return false
    }
  }, [salonProfile])
  const resetProgress = useCallback(() => {
    setResetProgressError('')
    const affectedKeys = [...PROGRESS_STORAGE_KEYS, STORAGE_KEY, ARCHIVE_STORAGE_KEY, SALON_PROFILE_REGISTRATION_KEY]
    const localSnapshot = new Map<string, string | null>()
    let sessionSnapshot: string | null = null
    try {
      for (const key of affectedKeys) localSnapshot.set(key, localStorage.getItem(key))
      sessionSnapshot = sessionStorage.getItem(SALON_LEARNING_READY_SESSION_KEY)
      const previousArchive = JSON.parse(localStorage.getItem(ARCHIVE_STORAGE_KEY) || '{}') as Partial<ArchiveAppState>

      for (const key of PROGRESS_STORAGE_KEYS) localStorage.removeItem(key)
      localStorage.removeItem(SALON_PROFILE_REGISTRATION_KEY)
      sessionStorage.removeItem(SALON_LEARNING_READY_SESSION_KEY)

      const freshMain: SavedPrototype = {
        books: INITIAL_BOOKS,
        memories: INITIAL_MEMORIES,
        stats: INITIAL_STATS,
        evolved: false,
        evolutionStage: 0,
        evolutionForm: null,
        eggReceived: false,
        dragonCompanion: false,
        dragonAct2Stage: 'not-started',
        dragonPendingBookId: null,
        dragonVitality: 0,
        dragonGivenBookIds: [],
        motionPreference,
        soundOn,
        bgmVolume,
        bgmVolumeSettled: true,
        sanctuaryBgmChoice,
        sanctuaryTheme,
        adminMode,
        echoCustomName,
        financialEchoVitality: 100,
        financialEchoLastLearningAt: new Date().toISOString(),
        financialEchoRecentGenres: INITIAL_MEMORIES.slice(0, 4).map((memory) => memory.genre),
        financialEchoAppliedDecayHours: 0,
        echoRebelType: null,
        echoAdolescentAsset: null,
        echoVitalityAllFormsSince: new Date().toISOString(),
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(freshMain))

      const catalogBooks = Array.isArray(previousArchive.catalogBooks) && previousArchive.catalogBooks.length > 0
        ? previousArchive.catalogBooks
        : [cloneInitialLearningBook()]
      const freshArchive = createInitialArchiveState(catalogBooks)
      freshArchive.soundOn = typeof previousArchive.soundOn === 'boolean' ? previousArchive.soundOn : archiveSoundOn
      freshArchive.soundVolume = typeof previousArchive.soundVolume === 'number' ? previousArchive.soundVolume : 1
      freshArchive.reducedMotion = previousArchive.reducedMotion === true
      freshArchive.largeText = previousArchive.largeText === true
      freshArchive.chestDesign = previousArchive.chestDesign ?? freshArchive.chestDesign
      localStorage.setItem(ARCHIVE_STORAGE_KEY, JSON.stringify(freshArchive))

      const remaining = PROGRESS_STORAGE_KEYS.filter((key) => localStorage.getItem(key) !== null)
      const savedMain = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') as Partial<SavedPrototype>
      const savedArchive = JSON.parse(localStorage.getItem(ARCHIVE_STORAGE_KEY) || '{}') as Partial<ArchiveAppState>
      if (remaining.length > 0 || savedMain.evolutionStage !== 0 || savedMain.eggReceived !== false || savedArchive.chestOpenCount !== 0 || sessionStorage.getItem(SALON_LEARNING_READY_SESSION_KEY) !== null || localStorage.getItem(SALON_PROFILE_REGISTRATION_KEY) !== null) {
        throw new Error('reset verification')
      }
    } catch {
      for (const key of affectedKeys) {
        if (!localSnapshot.has(key)) continue
        try {
          const raw = localSnapshot.get(key)
          if (raw === null || raw === undefined) localStorage.removeItem(key)
          else localStorage.setItem(key, raw)
        } catch {
          // ほかのキーの復旧は続ける。
        }
      }
      try {
        if (sessionSnapshot === null) sessionStorage.removeItem(SALON_LEARNING_READY_SESSION_KEY)
        else sessionStorage.setItem(SALON_LEARNING_READY_SESSION_KEY, sessionSnapshot)
      } catch {
        // ローカル保存の復旧が完了していれば、再読み込みはしない。
      }
      setResetProgressError('進行をリセットできませんでした。元の保存データは維持されています。もう一度お試しください。')
      return
    }
    window.location.href = siteUrl('')
  }, [motionPreference, soundOn, bgmVolume, sanctuaryBgmChoice, sanctuaryTheme, adminMode, echoCustomName, archiveSoundOn])
  const clearFinancialVitalityReaction = useCallback(() => setFinancialVitalityReaction(null), [])
  const commitFinancialEchoVitality = useCallback((value: number) => {
    const next = normalizeFinancialEchoVitality(value)
    if (next === financialEchoVitality) return
    const transition = financialEchoVitalityTransition(financialEchoVitality, next)
    setFinancialEchoVitality(next)
    if (transition) {
      vitalityReactionId.current += 1
      setFinancialVitalityReaction({ ...transition, id: vitalityReactionId.current })
    }
  }, [financialEchoVitality])
  // 「＋」の「進化」：次の段階の姿をランダムに1つ選び、進化の演出（/evolution/）で進化させる。
  // 進化の条件はあとで決める。いまは、孵化したあと（幼児期・反抗期）なら、いつでも進化できる。
  //   幼児期 → 反抗期：形態ごとの3タイプからランダム
  //   反抗期 → 思春期：4つの資産の姿からランダム（タイプはいまのまま）
  // 進化したあとの姿は、演出の中で「進化する」を押したときに保存され、終わるとすみかへ戻る。
  const evolveFromHome = useCallback(() => {
    if (evolutionStage < 1 || evolutionStage >= 3) return
    const form = evolutionForm ?? dominantGenre(stats)
    const toStage = evolutionStage + 1
    const type = toStage === 2 || !isEchoRebelType(echoRebelType, form) ? randomEchoRebelType(form) : echoRebelType
    const query = new URLSearchParams({ from: 'home', form, type, stage: String(toStage) })
    if (toStage === 3) query.set('asset', randomEchoAsset())
    window.location.assign(siteUrl(`evolution/?${query.toString()}`))
  }, [evolutionStage, evolutionForm, stats, echoRebelType])
  // 全体管理（管理者だけ）の「エコーの進化（テスト用）」：選んだ姿にする。前の段階へ戻す（退化）こともできる。
  const applyEchoLook = useCallback((look: EchoLook) => {
    if (!isAdmin()) return
    // 孵化していなかったエコーは、いま孵化したものとして生命力の減り方を数え始める
    if (look.stage > 0 && evolutionStage === 0) {
      setFinancialEchoLastLearningAt(new Date().toISOString())
      setFinancialEchoAppliedDecayHours(0)
    }
    setEggReceived(true)
    setEvolutionStage(look.stage)
    setEvolutionForm(look.stage > 0 ? look.form : null)
    setEchoRebelType(look.stage >= 2 ? look.rebelType : null)
    setEchoAdolescentAsset(look.stage === 3 ? look.asset : null)
    setFinancialVitalityReaction(null)
    // 確認用のリンク（?off=…&companion=… や ?work=preview&companion=…）で開いていると、リンクの姿が優先されて、選んだ姿が
    // トップページやスリープモードに出ない。姿を選んだら確認用の表示は終わりにして、読み込み直しても戻らないように URL からも外す
    setOffTimePreview(null)
    setWorkCompanionPreview(null)
    endOffTime()
    const address = new URL(window.location.href)
    for (const name of ['off', 'work', 'companion', 'vitality']) address.searchParams.delete(name)
    if (address.href !== window.location.href) window.history.replaceState(window.history.state, '', address)
  }, [evolutionStage])
  // 選んだ姿への進化の演出を見る。1つ前の段階にしてから演出へ進み、演出の中で「進化する」を押すと、選んだ姿が保存される。
  const evolveEchoLook = useCallback((look: EchoLook) => {
    if (!isAdmin() || look.stage < 2 || !look.rebelType) return
    applyEchoLook({ ...look, stage: (look.stage - 1) as EchoStage })
    const query = new URLSearchParams({ from: 'home', form: look.form, type: look.rebelType, stage: String(look.stage) })
    if (look.stage === 3 && look.asset) query.set('asset', look.asset)
    setEvolutionVisit({ url: siteUrl(`evolution/?${query.toString()}`) })
  }, [applyEchoLook])
  const startEvolution = useCallback(() => {
    setShowLearningPrelude(false)
    setShowEvolution(false)
    setShowEvolutionPrelude(true)
  }, [])
  const startLearningStory = useCallback(() => {
    setLearningPreludeMode('replay')
    setShowEvolutionPrelude(false)
    setShowEvolution(false)
    setShowLearningPrelude(true)
  }, [])
  const completeEvolutionPrelude = useCallback(() => {
    ensureEchoRebelType()
    setShowEvolutionPrelude(false)
    setShowEvolution(true)
  }, [ensureEchoRebelType])
  const completeLearningPrelude = useCallback(() => {
    ensureEchoRebelType()
    setShowLearningPrelude(false)
    setShowEvolution(true)
  }, [ensureEchoRebelType])

  const storyLearning = archiveOpen && new URLSearchParams(location.search).get('story-learning') === '1'
  // シーン5：エコーが本の姿になったあと、学びのページの一覧をエコーが案内する（?tutorial=scene5）
  const scene5Tutorial = archiveOpen && new URLSearchParams(location.search).get('tutorial') === 'scene5'
  const scene5TutorialPreview = scene5Tutorial && new URLSearchParams(location.search).get('preview') === '1'
  const finishScene5Tutorial = (where: 'home' | 'stay') => {
    if (!scene5TutorialPreview) {
      try {
        const current = JSON.parse(localStorage.getItem('meguru-scene5-progress-v1') || '{}')
        const now = new Date().toISOString()
        localStorage.setItem('meguru-scene5-progress-v1', JSON.stringify({ ...current, version: 1, stage: 'done', lineIndex: 0, completed: true, completedAt: current.completedAt || now, tutorialCompletedAt: now, updatedAt: now }))
        localStorage.removeItem('meguru-active-scene-v1')
      } catch { /* 保存できなくても、案内は閉じる */ }
      // 一覧に残ったあとは、読み込み直さずにすみかへ戻れるので、ここでも見終えたことにする
      setScene4Gift((current) => ({ ...current, scene5Completed: true }))
    }
    if (where === 'home') { window.location.assign(siteUrl('')); return }
    // 一覧に残る場合は、再読み込みで案内が始まらないように URL から外す
    window.history.replaceState(window.history.state, '', siteUrl('echo-archive/index.html?collection=1'))
  }
  const nextStoryTask = storyLearning && new URLSearchParams(location.search).get('story-task') === 'next'

  const signedOutNotice = accountSignedOut && <AccountSignedOutNotice onClose={() => setAccountSignedOut(false)} />

  if (archiveOpen) {
    return (
      <EchoNameContext.Provider value={displayEchoName}>
        {signedOutNotice}
        <Suspense fallback={<div className="archive-route-loading" role="status">記憶の回廊をひらいています…</div>}>
          <EchoArchiveApp
            onExit={storyLearning ? () => window.location.assign(nextStoryTask ? siteUrl('meguru/scene4/index.html') : siteUrl('meguru/scene2/index.html')) : closeArchive}
            onSoundOnChange={setArchiveSoundOn}
            onTeachBook={teachArchiveBook}
            resumeBookId={archiveResumeBookId}
            initialScreen={new URLSearchParams(location.search).get('book-manager') === '1' ? 'manage' : new URLSearchParams(location.search).get('collection') === '1' ? 'collection' : 'home'}
            storyLearning={storyLearning}
            storyTask={nextStoryTask ? 'next' : 'first'}
            onStoryLearningComplete={() => window.location.assign(nextStoryTask ? siteUrl('meguru/scene4/index.html') : siteUrl('meguru/scene3/index.html'))}
            echoGifts={archiveEchoGifts}
            companion={companionArt({ ...shownEcho, dragonCompanion, vitality: financialEchoActive ? financialEchoVitality : dragonVitality })}
            onGiveEchoPages={giveArchivePagesToEcho}
            tutorial={scene5Tutorial}
            tutorialPreview={scene5TutorialPreview}
            onTutorialFinish={finishScene5Tutorial}
          />
        </Suspense>
      </EchoNameContext.Provider>
    )
  }

  return (
    <EchoNameContext.Provider value={displayEchoName}>
      {signedOutNotice}
      {openingVisible && (
        <PlayerNameRegistration
          initialName={salonProfile.displayName}
          error={playerNameError}
          onRegister={registerPlayerName}
          onSoundChange={setSoundOn}
          preview={openingPreview}
        />
      )}
      {workScreen && <WorkScreen companion={workCompanionPreview ?? workCompanion(shownEcho)} canSwitch={isAdmin()} reduced={reduced} soundOn={homeSoundOn} volume={homeBgmVolume} siteVolume={bgmVolume} onSoundChange={changeWorkScreenSound} onCoverChange={setWorkScreenCovered} onClose={closeWorkScreen} />}
      {showNotifyPrompt && !workScreen && <NotificationPrompt avatarSrc={echoAvatar.src} onOpenHomeGuide={openHomeGuide} onClose={() => setShowNotifyPrompt(false)} />}
      <div
        className={`app-view${openingVisible ? ' is-under-opening' : ''}${workScreenCovered ? ' is-under-work' : ''}`}
        inert={Boolean(openingVisible || overlayOpen || showNotifyPrompt || workScreen)}
        aria-hidden={overlayOpen || showNotifyPrompt || workScreen ? true : undefined}
      >
      {view === 'home' && (
        <Sanctuary
          stats={stats}
          memories={memories}
          stage={shownEcho.stage}
          eggReceived={shownEcho.eggReceived}
          dragonCompanion={offTimePreviewFirst || dragonCompanion}
          dragonAct2Stage={dragonAct2Stage}
          dragonVitality={offTimePreview?.vitality ?? dragonVitality}
          offTimePreview={offTimePreview?.pose}
          salonLearningReady={salonLearningReady}
          videoLearningCompleted={videoLearningCompleted}
          storyLearningStep={storyLearningStep}
          videoResumeAvailable={videoResumeAvailable}
          scene5Ready={scene5Ready}
          scene6Available={dragonVitality >= 100 || scene6RecoveryAvailable}
          scene6Completed={scene6Completed}
          vitalityRise={vitalityRise}
          onVitalityRiseSeen={clearVitalityRise}
          pendingGiftCount={pendingGifts.length}
          onGivePendingPages={givePendingPages}
          scene7Available={scene7Status.available}
          scene7HomeReady={scene7Status.homeReady}
          inheritanceAvailable={scene7Status.inheritance}
          scene8Available={scene8Status.available}
          selfAnalysisCompleted={scene8Status.selfCompleted}
          scene8HomeReady={scene8Status.homeReady}
          scene9Available={scene9Available}
          scene9Completed={scene9Completed}
          scene10Available={scene10Available}
          resumeScene={resumeScene}
          gardenDecoration={garden.art}
          turtle={turtle}
          form={shownEcho.form}
          rebelType={shownEcho.rebelType}
          adolescentAsset={shownEcho.asset}
          theme={sanctuaryTheme}
          reduced={reduced}
          backgroundPaused={openingVisible || workScreenCovered || homeGuide !== null}
          soundOn={soundOn}
          customName={echoCustomName}
          financialVitality={offTimePreview?.vitality ?? financialEchoVitality}
          financialVitalityReaction={financialVitalityReaction}
          onFinancialVitalityReactionSeen={clearFinancialVitalityReaction}
          onToggleMotion={toggleMotion}
          onSettings={() => setShowSettings(true)}
          onSalonLearning={startSalonJourney}
          onVideoLearning={startVideoLearning}
          onQuadrant2={startQuadrant2Journey}
          onMemory={goMemories}
          onEvolution={startEvolution}
          onEvolveEcho={evolveFromHome}
          onLearningStory={startLearningStory}
          onArchive={openArchive}
          onOverallManagement={isAdmin() ? () => setShowOverallManagement(true) : undefined}
          onBirth={() => setShowBirth(true)}
          onTutorial={() => setShowTutorial(true)}
        />
      )}
      {view === 'create' && (
        <CreateBook
          soundOn={soundOn}
          reduced={reduced}
          initialDraft={learningDraft}
          completionLabel={learningDraft
            ? weakDragonCompanion
              ? 'この学びの書をドラゴンに与える'
              : evolutionStage > 0
                ? 'この学びの書をエコーに与える'
                : '学びの書を残して、すみかへ戻る'
            : undefined}
          onCancel={goHome}
          onBound={addBook}
          onTeach={learningDraft ? handleSalonBookReady : setTeachingBook}
          onLater={learningDraft ? goHome : () => setView('library')}
        />
      )}
      {view === 'quadrant2' && (
        <Quadrant2List onBack={goHome} soundOn={soundOn} />
      )}
      {view === 'library' && (
        <Library
          books={books}
          dragonMode={weakDragonCompanion}
          givenBookIds={weakDragonCompanion ? dragonGivenBookIds : []}
          onBack={goHome}
          onCreate={weakDragonCompanion ? openSalonLearning : startCreate}
          onTeach={weakDragonCompanion ? startDragonGift : setTeachingBook}
        />
      )}
      {view === 'memory' && (
        <MemoryArchive
          memories={memories}
          reduced={reduced}
          memoryVitality={financialEchoActive ? financialEchoVitality : null}
          recentGenres={financialEchoRecentGenres}
          onBack={goHome}
          onRestore={startCreate}
        />
      )}
      </div>

      {sceneJourney && (
        <SceneJourney key={sceneJourney} destination={sceneJourney} reduced={reduced} gardenDecoration={garden.art} turtle={turtle} largeCompanion={weakDragonCompanion || (shownEcho.eggReceived && shownEcho.stage === 0)} onComplete={completeSceneJourney} />
      )}

      {adminMode && isAdmin() && (
        <AdminDashboard reduced={reduced} onOpenSettings={() => setShowSettings(true)} onExit={() => changeAdminMode(false)} />
      )}

      {teachingBook && (
        <TeachingRitual
          key={teachingBook.id}
          book={teachingBook}
          assetValue={stats[teachingBook.genre]}
          echoStage={evolutionStage}
          echoForm={evolutionForm ?? dominantGenre(stats)}
          echoRebelType={echoRebelType}
          echoAdolescentAsset={echoAdolescentAsset}
          financialVitality={financialEchoVitality}
          financialRecovery={financialEchoActive ? financialEchoLearningRecovery(financialEchoVitality, teachingBook.genre, financialEchoRecentGenres).amount : 0}
          soundOn={soundOn}
          reduced={reduced}
          onSaved={saveTeaching}
          onHome={goHome}
          onMemory={goMemories}
          returnTo={archiveTeachId === teachingBook.id ? { label: '記憶の回廊にもどる', onReturn: returnToArchive } : undefined}
        />
      )}
      {showSalonLearning && (
        <SalonLearningPage
          reduced={reduced}
          soundOn={soundOn}
          salonProfile={salonProfile}
          echoAvatar={echoAvatar}
          onSalonProfileChange={setSalonProfile}
          onOpenSettings={() => setShowSettings(true)}
          onClose={goHome}
          enter={salonSlidesIn}
          onEntered={finishSalonEntrance}
          onSlideStart={showHomeBehind}
          onComplete={completeSalonContent}
        />
      )}
      {dragonGiftBook && (
        <DragonGift
          key={dragonGiftBook.id}
          book={dragonGiftBook}
          previousVitality={dragonVitality}
          soundOn={soundOn}
          reduced={reduced}
          onGive={giveDragonBook}
          onCancel={() => setDragonGiftBook(null)}
          onHome={goHome}
          cancelLabel={view === 'library' ? '本の選択へ戻る' : 'すみかへ戻る'}
        />
      )}
      {showTutorial && (
        <Tutorial stats={stats} reduced={reduced} canCreate={evolutionStage > 0} onClose={closeTutorial} onCreate={startCreate} />
      )}
      {showSettings && (
        <SettingsDialog
          soundOn={soundOn}
          reduced={reduced}
          bgmVolume={bgmVolume}
          sanctuaryBgmChoice={sanctuaryBgmChoice}
          sanctuaryBgmPlaying={(archiveOpen ? soundOn && archiveSoundOn : soundOn) && (archiveOpen || (!openingVisible && view === 'home' && !showLearningPrelude && !showEvolutionPrelude && !showEvolution && !showBirth && !teachingBook && !showHowTo && !showSalonLearning && !dragonGiftBook))}
          financialVitality={financialEchoVitality}
          customName={echoCustomName}
          defaultName={getEchoName(evolutionStage, evolutionForm ?? dominantGenre(stats), echoRebelType)}
          canRename={evolutionStage > 0}
          salonProfile={salonProfile}
          echoAvatar={echoAvatar}
          echoLook={{ stage: evolutionStage, form: echoAvatarForm, rebelType: echoRebelType, asset: echoAdolescentAsset }}
          onSalonProfileChange={setSalonProfile}
          onRename={nameEcho}
          onFinancialVitalityCommit={commitFinancialEchoVitality}
          onSoundChange={setSoundOn}
          onBgmVolumeChange={changeBgmVolume}
          onSanctuaryBgmChoiceChange={setSanctuaryBgmChoice}
          onReducedChange={(value) => changeMotionPreference(value ? 'reduced' : 'full')}
          onOpenHomeGuide={openHomeGuide}
          onClose={closeSettings}
        />
      )}
      {homeGuide && !openingVisible && (
        <HomeScreenGuide
          phone={homeGuide}
          companion={companionArt({ ...shownEcho, dragonCompanion: offTimePreviewFirst || dragonCompanion, vitality: financialEchoActive ? financialEchoVitality : dragonVitality })?.src ?? null}
          reduced={reduced}
          opener={homeGuideOpener}
          onClose={closeHomeGuide}
        />
      )}
      {showOverallManagement && isAdmin() && (
        <OverallManagementDialog
          salonProfile={salonProfile}
          echoAvatar={echoAvatar}
          salonProfileStorageError={salonProfileStorageError}
          onSalonProfileChange={setSalonProfile}
          adminMode={adminMode}
          onAdminModeChange={changeAdminMode}
          onOpenBookManager={openBookManager}
          onOpenVideoManager={openVideoManager}
          onCreateBook={openBookCreator}
          echoLook={{ stage: evolutionStage, form: evolutionForm ?? dominantGenre(stats), rebelType: echoRebelType, asset: echoAdolescentAsset }}
          eggReceived={eggReceived}
          onApplyEchoLook={applyEchoLook}
          onEvolveEchoLook={evolveEchoLook}
          garden={garden}
          turtle={turtleWalk}
          onOpenBook={openArchive}
          onResetProgress={resetProgress}
          resetProgressError={resetProgressError}
          onClose={() => setShowOverallManagement(false)}
        />
      )}
      <Suspense fallback={null}>
        {showBirth && (
          <BirthRitual
            soundOn={soundOn}
            reduced={reduced}
            bgmVolume={bgmVolume}
            theme={sanctuaryTheme}
            onToggleSound={toggleSound}
            onBorn={completeBirth}
            onName={nameEcho}
            onClose={goHome}
          />
        )}
        {showEvolutionPrelude && (
          <EvolutionPrelude
            key={reduced ? 'evolution-prelude-reduced' : 'evolution-prelude-full'}
            soundOn={soundOn}
            reduced={reduced}
            bgmVolume={bgmVolume}
            onToggleSound={toggleSound}
            onComplete={completeEvolutionPrelude}
            onClose={goHome}
          />
        )}
        {showLearningPrelude && (
          <LearningPrelude
            key={`${learningPreludeMode}-${reduced ? 'learning-reduced' : 'learning-full'}`}
            mode={learningPreludeMode}
            soundOn={soundOn}
            reduced={reduced}
            bgmVolume={bgmVolume}
            onToggleSound={toggleSound}
            onComplete={completeLearningPrelude}
            onClose={goHome}
          />
        )}
        {showEvolution && (
          <Evolution
            key={reduced ? 'evolution-reduced' : 'evolution-full'}
            stage={evolutionStage}
            form={evolutionForm ?? dominantGenre(stats)}
            rebelType={echoRebelType}
            soundOn={soundOn}
            reduced={reduced}
            bgmVolume={bgmVolume}
            autoStart
            onToggleSound={toggleSound}
            onEvolved={completeEvolution}
            onClose={goHome}
            onMemories={goMemories}
          />
        )}
      </Suspense>
    </EchoNameContext.Provider>
  )
}
