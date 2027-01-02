import { siteUrl } from '@/lib/site-root'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import {
  Archive, ArrowLeft, ArrowRight, BookOpen, Check, Feather, Gift,
  Lock, MessageCircleQuestion, NotebookPen, PenLine, Plus, RotateCcw, Settings,
  Volume2, VolumeX, X,
} from 'lucide-react'
import { Atmosphere, PageSheet, PageTuck, Sigil } from './components/Artwork'
import LearningCloze from './components/LearningCloze'
import { RuleKind, StageHint, UnlockRuleList } from './components/StageRules'
import BookManager, { type ManagerSection } from './BookManager'
import type { EchoGiftResult, EchoGiftState } from './EchoGiftSection'
import BookOpeningIntro from './BookOpeningIntro'
import type { CompanionArt } from '@/lib/companion-art'
import ArchiveTutorial from './ArchiveTutorial'
import StoryLearningAcquisition from './StoryLearningAcquisition'
import { cloneInitialLearningBook, INITIAL_LEARNING_BOOK_ID } from './learningContent'
import { DailyQuestions, QuestionScreen } from './LearningScreens'
import { formatDate, GENRES } from './data'
import {
  VOLUME_LABELS, acquiredStage, questionFor, volumeFor, volumeTitle,
} from './learning'
import BookGuard from './reader/BookGuard'
import BookReader, { type BookReaderHandle } from './reader/BookReader'
import { blankThemes } from './reader/bookSections'
import { START, stageSection, type BookPlace } from './reader/bookTypes'
import { firstPlace, forgetPlace, lastVisit, themeOf } from './reader/readingPlace'
import { STAGE_MARKS, gainRule, hasQuiz, stageHint, unlockRules } from './stageRules'
import { learningPages, quizPageUrl, quizStorageKey, stagesUnlocked, type LearningClozeSegment } from '../lib/learning-pages'
import { useFocusBack } from './hooks/useFocusBack'
import { persistArchiveState, readArchiveState, usePersistentState } from './hooks/usePersistentState'
import { useScreenHistory, type Spot } from './hooks/useScreenHistory'
import { accountsEnabled, errorMessage, isAdmin, publishContent } from '../lib/account'
import { readBookTest, testAssetPages } from '../lib/book-test'
import { daysUnopened, rememberBookOpened } from '../lib/book-opened'
import { dustAmount } from './bookDust'
import { isArchiveSoundKind, playSound, setSoundVolume } from './lib/sound'
import { vimeoEmbedUrl } from '../lib/video-learning'
import { localVideoUrl } from '../lib/local-video'
import type { Book as TeachingBookData } from '../lib/data'
import WornPagesNotice from './WornPagesNotice'
import { WornPagesContext, companionVitalityForPages, pageWearFor, pendingGiftPages, useSettledWear, type WornPagesState } from './wornPages'
import './echo-archive.css'
import './worn-pages.css'
import type {
  AnswerRecord, Book, GenreId, Screen, VolumeStage,
} from './types'

const SCENE3_STORAGE_KEY = 'meguru-scene3-progress-v1'
const SCENE4_STORAGE_KEY = 'meguru-scene4-progress-v1'
const NEXT_LEARNING_TASK_ID = 'ECHO-V1201818908-01-V02'
const NEXT_STORY_VIDEO_URL = 'https://vimeo.com/1247914285/12bb5e3da8?share=copy&fl=sv&fe=ci'

type VimeoPlayerInstance = {
  on: (event: string, callback: (data?: { seconds: number; duration: number }) => void) => void
  ready: () => Promise<void>
  play: () => Promise<void>
  pause: () => Promise<void>
  getPaused: () => Promise<boolean>
  getCurrentTime: () => Promise<number>
  getDuration: () => Promise<number>
  destroy: () => Promise<void>
}
type VimeoSdk = { Player: new (element: HTMLIFrameElement) => VimeoPlayerInstance }
let vimeoSdkLoading: Promise<VimeoSdk> | null = null

function loadVimeoSdk(): Promise<VimeoSdk> {
  const current = (window as Window & { Vimeo?: VimeoSdk }).Vimeo
  if (current) return Promise.resolve(current)
  if (vimeoSdkLoading) return vimeoSdkLoading
  vimeoSdkLoading = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://player.vimeo.com/api/player.js'
    script.async = true
    script.onload = () => {
      const loaded = (window as Window & { Vimeo?: VimeoSdk }).Vimeo
      if (loaded) resolve(loaded)
      else reject(new Error('Vimeo SDK'))
    }
    script.onerror = () => reject(new Error('Vimeo SDK'))
    document.head.appendChild(script)
  })
  return vimeoSdkLoading
}

function patchStoryProgress(storageKey: string, patch: Record<string, unknown>) {
  try {
    const current = JSON.parse(localStorage.getItem(storageKey) || '{}')
    localStorage.setItem(storageKey, JSON.stringify({ ...current, ...patch }))
    const saved = JSON.parse(localStorage.getItem(storageKey) || '{}')
    return Object.entries(patch).every(([key, value]) => JSON.stringify(saved[key]) === JSON.stringify(value))
  } catch {
    return false
  }
}

function GenreTag({ genre, dark = false }: { genre: GenreId; dark?: boolean }) {
  return <span className={`genre-tag genre-${genre} ${dark ? 'on-dark' : ''}`}><Sigil genre={genre} size={17} />{GENRES[genre].label}</span>
}

// 「学びのページ管理」は管理者だけ。一般の会員には、同じ場所を「エコーへの付与」（獲得したページをエコーに与える画面）として出す。
// 本を読む画面では、「すみかへ戻る」とマークだけにする（管理・音・設定は、一覧など、ほかの画面にある）
function Header({ screen, soundOn, onSound, onLibrary, onManage, onSettings, onExit, canManage }: {
  screen: Screen; soundOn: boolean; onSound: () => void; onLibrary: () => void; onManage: () => void; onSettings: () => void; onExit: () => void; canManage: boolean
}) {
  const manageLabel = canManage ? '学びのページ管理' : 'エコーへの付与'
  return (
    <header className="app-header">
      <div className="header-start">
        {/* サイト内の移動はトップの「＋」から始まるので、ここからの出口はトップ（すみか）へ戻る一つだけにする。 */}
        <button type="button" className="exit-button" onClick={onExit}><ArrowLeft size={18} aria-hidden="true" /><span>すみかへ戻る</span></button>
        <button className="brand" onClick={onLibrary} aria-label="めぐるマネーサロン、学びの書をひらく">
          <span className="brand-mark"><img src={siteUrl('meguru-salon-icon.png')} alt="" /></span>
          <span className="brand-name"><b>めぐるマネーサロン</b><small>LEARNING PAGES</small></span>
        </button>
      </div>
      {screen !== 'book' && (
        <>
          <nav className="main-nav" aria-label="メインメニュー">
            <button className={screen !== 'manage' ? 'active' : ''} onClick={onLibrary}>学びのページ</button>
            <button className={screen === 'manage' ? 'active' : ''} onClick={onManage}>{manageLabel}</button>
          </nav>
          <div className="header-tools">
            <button className="icon-button mobile-library-nav" onClick={onLibrary} aria-label="学びのページをひらく" title="学びのページ"><Archive size={19} /></button>
            <button className="icon-button mobile-library-nav" onClick={onManage} aria-label={`${manageLabel}をひらく`} title={manageLabel}>{canManage ? <NotebookPen size={19} /> : <Gift size={19} />}</button>
            <button className="icon-button" data-sfx="none" onClick={onSound} aria-label={soundOn ? '音の演出をオフにする' : '音の演出をオンにする'} title={soundOn ? '音を消す' : '音をつける'}>{soundOn ? <Volume2 size={19} /> : <VolumeX size={19} />}</button>
            <button className="icon-button" onClick={onSettings} aria-label="体験設定をひらく" title="体験設定"><Settings size={19} /></button>
          </div>
        </>
      )}
    </header>
  )
}

function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: () => void; label: string; description: string }) {
  return <div className="setting-row"><span><b>{label}</b><small>{description}</small></span><button className={`switch ${checked ? 'is-on' : ''}`} role="switch" aria-checked={checked} aria-label={label} onClick={onChange}><i /></button></div>
}

function VolumeSetting({ value, soundOn, onChange, onPreview }: { value: number; soundOn: boolean; onChange: (value: number) => void; onPreview: () => void }) {
  const percent = Math.round(value * 100)
  return (
    <section className="volume-setting" aria-labelledby="volume-setting-label">
      <div className="volume-setting-heading"><label id="volume-setting-label" htmlFor="effect-volume"><b>効果音の音量</b><small>紙の音と操作の短い音に適用します</small></label><output htmlFor="effect-volume">{percent}<small>%</small></output></div>
      <div className="volume-slider"><VolumeX size={17} aria-hidden="true" /><input id="effect-volume" type="range" min="0" max="100" step="5" value={percent} aria-valuetext={`${percent}%`} onChange={(event) => onChange(Number(event.target.value) / 100)} /><Volume2 size={18} aria-hidden="true" /></div>
      <button type="button" className="volume-preview" data-sfx="none" onClick={onPreview} disabled={!soundOn || percent === 0}><Volume2 size={15} />音を確認</button>
    </section>
  )
}

function playbackTime(value: number) {
  const seconds = Math.max(0, Math.floor(Number.isFinite(value) ? value : 0))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function LearningVideo({ url, title, onEnded, actionLabel, onAction, actionDisabled = false, note }: {
  url: string
  title: string
  onEnded: () => void
  actionLabel?: string
  onAction?: () => void
  actionDisabled?: boolean
  note?: string
}) {
  const [failed, setFailed] = useState(false)
  const [ready, setReady] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [duration, setDuration] = useState(0)
  const [error, setError] = useState('')
  const frame = useRef<HTMLIFrameElement>(null)
  const nativeVideo = useRef<HTMLVideoElement>(null)
  const playerRef = useRef<VimeoPlayerInstance | null>(null)
  // 同梱の MP4 がある動画は、Vimeo の埋め込みではなく <video> で再生する
  const localSource = localVideoUrl(url)
  const embed = localSource ? null : vimeoEmbedUrl(url)

  useEffect(() => {
    setFailed(false)
    setError('')
    setPlaying(false)
    setSeconds(0)
    setDuration(0)
    setReady(!embed)
    if (!embed || !frame.current) return
    let cancelled = false
    setReady(false)
    loadVimeoSdk().then(async (sdk) => {
      if (cancelled || !frame.current) return
      const player = new sdk.Player(frame.current)
      playerRef.current = player
      player.on('play', () => setPlaying(true))
      player.on('pause', () => setPlaying(false))
      player.on('timeupdate', (data) => {
        if (!data) return
        setSeconds(data.seconds)
        setDuration(data.duration)
      })
      player.on('ended', () => { setPlaying(false); onEnded() })
      await player.ready()
      if (cancelled) return
      setReady(true)
      const total = await player.getDuration().catch(() => 0)
      if (!cancelled) setDuration(total)
    }).catch(() => {
      if (!cancelled) {
        setFailed(true)
        setReady(true)
      }
    })
    return () => {
      cancelled = true
      if (playerRef.current) void playerRef.current.destroy().catch(() => {})
      playerRef.current = null
    }
  }, [embed, onEnded])

  useEffect(() => {
    if (embed || !nativeVideo.current) return
    const video = nativeVideo.current
    const play = () => setPlaying(true)
    const pause = () => setPlaying(false)
    const time = () => { setSeconds(video.currentTime); setDuration(video.duration || 0) }
    const ended = () => { setPlaying(false); onEnded() }
    video.addEventListener('play', play)
    video.addEventListener('pause', pause)
    video.addEventListener('timeupdate', time)
    video.addEventListener('ended', ended)
    return () => {
      video.removeEventListener('play', play)
      video.removeEventListener('pause', pause)
      video.removeEventListener('timeupdate', time)
      video.removeEventListener('ended', ended)
    }
  }, [embed, onEnded])

  const togglePlayback = async () => {
    setError('')
    try {
      if (embed) {
        const player = playerRef.current
        if (!player) return
        if (await player.getPaused()) await player.play()
        else await player.pause()
      } else if (nativeVideo.current) {
        if (nativeVideo.current.paused) await nativeVideo.current.play()
        else nativeVideo.current.pause()
      }
    } catch {
      setError('再生できませんでした。Vimeoの画面にある再生ボタンもお試しください。')
    }
  }

  const status = failed
    ? '動画を読み込めませんでした。下のボタンで学習を完了できます'
    : !ready
      ? '動画を読み込んでいます…'
      : playing
        ? '再生中です'
        : seconds > 0
          ? `${playbackTime(seconds)} / ${playbackTime(duration)}`
          : '動画を再生できます'

  return <section className="unified-video-player" aria-label="学びの動画">
    <div className="unified-video-frame">
      {embed ? <iframe ref={frame} src={embed} title={`${title}の動画`} allow="autoplay" sandbox="allow-scripts allow-same-origin allow-forms" referrerPolicy="strict-origin-when-cross-origin" /> : <video ref={nativeVideo} src={localSource || url} controls={false} playsInline preload="metadata" />}
    </div>
    <div className="unified-video-controls">
      <button type="button" className="unified-video-play" onClick={togglePlayback} disabled={!ready}>{playing ? '一時停止' : seconds > 0 ? '再生を再開' : '再生する'}</button>
      <div className="unified-video-progress"><progress max={duration || 1} value={seconds} aria-label="動画の再生位置" /><span className="unified-video-status">{status}</span></div>
    </div>
    <div className="unified-video-actions">
      {onAction && <button type="button" className="unified-primary-button" disabled={!ready || actionDisabled} onClick={onAction}>{actionLabel}</button>}
    </div>
    {failed && <button type="button" className="unified-video-play" onClick={onEnded}>再生状態を自動確認できない場合は、このまま完了を確認する</button>}
    {error && <p className="unified-video-error" role="alert">{error}</p>}
    {note && <small className="unified-video-note">{note}</small>}
  </section>
}

function ClozeTextSegment({ segment }: { segment: LearningClozeSegment }) {
  const [revealed, setRevealed] = useState(false)
  if (!segment.cloze) return <>{segment.text}</>
  return <LearningCloze text={segment.text} revealed={revealed} onToggle={() => setRevealed((current) => !current)} />
}

// 物語の最初の学習（シーン3・4）：動画を見て、初級の一枚を読む。ふだんの学びのページは、一冊の学びの書（reader/BookReader.tsx）で読む
function Reading({ book, onClose, onNote, onStoryComplete, stagesOpen }: {
  book: Book
  onClose: () => void
  onNote: (note: string) => void
  onStoryComplete: () => void
  /** 中級・上級が解放されているか（シーン5で学びの書の案内を終えたか） */
  stagesOpen: boolean
}) {
  const quizzable = hasQuiz(book)
  const [videoEnded, setVideoEnded] = useState(false)
  const handleVideoEnded = useCallback(() => {
    setVideoEnded(true)
    onStoryComplete()
  }, [onStoryComplete])
  const volume = volumeFor(book, 1)
  const paragraphs = volume.body.split(/\n\s*\n/).map((paragraph) => paragraph.trim()).filter(Boolean)
  const clozeParagraphs = paragraphs.map((paragraph) => learningPages().clozeSegments(paragraph, 1, volume.clozePhrases))
  // 冒頭のまとめ（keyPoint）にも同じ重要な言葉が出てくるときは、そこにも付箋を貼る（上で言葉が見えてしまわないように）
  const leadSegments = learningPages().clozeSegments(volume.keyPoint, 1, volume.clozePhrases)
  const hasCloze = [leadSegments, ...clozeParagraphs].some((segments) => segments.some((segment) => segment.cloze))
  const hasVideo = Boolean(book.videoUrl?.trim())
  return (
    <main className="reading-screen screen" id="main-content">
      <div className="reading-toolbar"><button className="back-button" onClick={onClose}><ArrowLeft size={18} />机にもどる</button><span className="status-label is-shared"><Check size={14} />初回の学習</span></div>
      <div className="reading-layout">
        <article className="paper-reader">
          <div className="paper-topline"><GenreTag genre={book.genre} /><span>{VOLUME_LABELS[1]}の学びのページ</span></div>
          <div className="reading-volume-tabs" role="group" aria-label="読む段階を選択">{([1, 2, 3] as VolumeStage[]).map((item) => <button key={item} disabled={item > 1} className={item === 1 ? 'active' : ''} aria-pressed={item === 1} title={item > 1 ? stageHint(item, 1, stagesOpen, quizzable) : `${VOLUME_LABELS[item]}を読む`}><span>{VOLUME_LABELS[item]}</span><small>{item > 1 ? '未獲得' : '獲得済み'}</small></button>)}</div>
          <div className="reading-stage-flip">
          <span className="reading-stage-label">学びのページ・{VOLUME_LABELS[1]}</span>
          <h1 tabIndex={-1} data-screen-heading><span className="learning-stage-badge">{VOLUME_LABELS[1]}</span><span>{volumeTitle(book, 1)}</span></h1>
          {hasCloze && <p className="learning-cloze-guide">重要な言葉に付箋が貼ってあります。付箋をクリック・タップすると、下の言葉が見えます。</p>}
          </div>
          {hasVideo && <LearningVideo url={book.videoUrl ?? ''} title={book.videoTitle || book.title} onEnded={handleVideoEnded} onAction={onStoryComplete} actionLabel={videoEnded ? '学習を完了して、初級ページを保存' : '動画を見なくても、学習を完了する'} actionDisabled={false} note={videoEnded ? '動画の再生完了を確認しました。' : '動画を最後まで再生しなくても、学習を完了できます。'} />}
          <div className="reading-stage-flip is-body">
          <p className="book-lead">{leadSegments.map((segment, segmentIndex) => <ClozeTextSegment key={`lead-${segmentIndex}`} segment={segment} />)}</p>
          <div className="paper-divider"><Sigil genre={book.genre} size={24} /></div>
          <div className="book-body">{clozeParagraphs.map((segments, paragraphIndex) => <p key={paragraphIndex} style={{ '--n': Math.min(paragraphIndex, 10) } as CSSProperties}>{segments.map((segment, segmentIndex) => <ClozeTextSegment key={`${paragraphIndex}-${segmentIndex}`} segment={segment} />)}</p>)}</div>
          {volume.example && <section className="reading-extra"><h2>具体例</h2><p>{volume.example}</p></section>}
          {volume.supplement && <section className="reading-extra"><h2>補足</h2><p>{volume.supplement}</p></section>}
          </div>
          <div className="note-field"><label htmlFor="reading-note"><PenLine size={17} />自分の気づきを一言残す <span>任意</span></label><textarea id="reading-note" value={book.note ?? ''} onChange={(event) => onNote(event.target.value)} placeholder="読んで感じたことや、あとで思い出したいことを書けます" rows={3} maxLength={500} /><small>気づきの記入は、ページ獲得の条件ではありません。</small></div>
          <div className="reader-actions"><button className="text-button light-ink" onClick={onClose}>机にもどる</button></div>
        </article>
      </div>
    </main>
  )
}

type CollectionFilter = 'all' | 'incomplete' | 'complete'
type CollectionEntry = { book: Book; owned: number }

// 学びのページの一覧：学びの書に綴じたページと、まだ白紙のページ。選んだページの段階（初級・中級・上級）と、クイズの解放条件・記録。
// まだ獲得していない段階を押したとき：カードを小さく震わせ、鍵を揺らす（音は「ことっ」）
function shakeLocked(event: ReactMouseEvent<HTMLElement>) {
  const card = event.currentTarget
  card.classList.remove('is-shaking')
  void card.offsetWidth
  card.classList.add('is-shaking')
  card.addEventListener('animationend', () => card.classList.remove('is-shaking'), { once: true })
}

// 数字を 0 から数え上げて見せる（2けたの 0 埋め）。読み上げは、最後の数だけ。
function CountUp({ value, reduced, pad = 2, delay = 0 }: { value: number; reduced: boolean; pad?: number; delay?: number }) {
  const [shown, setShown] = useState(0)
  useEffect(() => {
    if (reduced) return
    let frame = 0
    let startedAt = 0
    const duration = 700 + Math.min(value, 20) * 25
    const timer = window.setTimeout(() => {
      const step = (now: number) => {
        if (!startedAt) startedAt = now
        const progress = Math.min(1, (now - startedAt) / duration)
        setShown(Math.round(value * (1 - (1 - progress) ** 3)))
        if (progress < 1) frame = window.requestAnimationFrame(step)
      }
      frame = window.requestAnimationFrame(step)
    }, delay)
    return () => { window.clearTimeout(timer); window.cancelAnimationFrame(frame) }
  }, [value, reduced, delay])
  return <><span aria-hidden="true">{String(reduced ? value : shown).padStart(pad, '0')}</span><span className="sr-only">{value}</span></>
}

function PageCollection({ books, catalogBooks, selectedId, nearId, hold, reduced, onSelect, onBook, onOpenStage, onOpenDetail, onStartLearning, onQuiz, onDaily, stagesOpen = true }: {
  books: Book[]
  catalogBooks: Book[]
  selectedId?: string
  /** 学びの書で、いま読んでいるテーマ */
  nearId?: string
  hold: boolean
  reduced: boolean
  onSelect: (id?: string) => void
  /** 学びの書の、読んでいたところへもどる */
  onBook: () => void
  /** 学びの書の、その段階のページをひらく */
  onOpenStage: (id: string, stage: VolumeStage) => void
  onOpenDetail: (id: string) => void
  onStartLearning: () => void
  /** 動画会員サイトで、そのページのその級のクイズをひらく */
  onQuiz: (id: string, stage: VolumeStage) => void
  onDaily: () => void
  stagesOpen?: boolean
}) {
  const [filter, setFilter] = useState<CollectionFilter>('all')
  const bookHeading = useRef<HTMLHeadingElement>(null)
  const filtersRef = useRef<HTMLDivElement>(null)
  // 絞り込みの金色の札が、押したボタンへすべるように動く
  useLayoutEffect(() => {
    const group = filtersRef.current
    if (!group) return
    const update = () => {
      const active = group.querySelector<HTMLElement>('button.is-active')
      if (!active) return
      group.style.setProperty('--pill-x', `${active.offsetLeft}px`)
      group.style.setProperty('--pill-w', `${active.offsetWidth}px`)
      if (!group.classList.contains('has-pill')) {
        group.classList.add('has-pill')
        window.requestAnimationFrame(() => group.classList.add('is-pill-ready'))
      }
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(group)
    return () => observer.disconnect()
  }, [filter])
  // 獲得済みの学びに、公開中でまだ学んでいない教材を続けて並べ、全体の進み具合が一覧で分かるようにする。
  const entries: CollectionEntry[] = [
    ...books.map((book) => ({ book, owned: acquiredStage(book) })),
    ...blankThemes(books, catalogBooks).map((book) => ({ book, owned: 0 })),
  ]
  const pageCount = entries.reduce((total, entry) => total + entry.owned, 0)
  const ownedCount = entries.filter((entry) => entry.owned > 0).length
  const completeCount = entries.filter((entry) => entry.owned === 3).length
  const visible = entries.filter((entry) => filter === 'all' || (filter === 'complete' ? entry.owned === 3 : entry.owned < 3))
  const explicit = selectedId ? entries.find((entry) => entry.book.id === selectedId) : undefined
  // 広い画面では、選択がなくても、学びの書で読んでいたページ（なければ最初のページ）を右側に出しておく。
  const current = explicit ?? entries.find((entry) => entry.owned > 0 && entry.book.id === nearId) ?? entries.find((entry) => entry.owned > 0) ?? entries[0]

  useEffect(() => {
    if (!selectedId || !window.matchMedia('(max-width: 899px)').matches) return
    window.scrollTo({ top: 0, behavior: 'instant' })
    bookHeading.current?.focus({ preventScroll: true })
  }, [selectedId])

  if (!entries.length) {
    return (
      <main className={`collection-screen screen ${hold ? 'is-holding' : ''}`} id="main-content">
        <section className="collection-empty">
          <Archive size={38} />
          <span className="collection-eyebrow">START YOUR COLLECTION</span>
          <h1 tabIndex={-1} data-screen-heading>最初の学びのページを集めましょう</h1>
          <p>動画の学習を完了すると、学びのページが一枚、この学びの書に綴じられます。</p>
          <button type="button" className="primary-button" onClick={onStartLearning}>動画で学びを始める<ArrowRight size={17} /></button>
        </section>
      </main>
    )
  }

  const book = current.book
  const videoTitle = book.videoTitle || book.title
  const quizzable = hasQuiz(book)
  const sharedVideoTitles = new Set(entries.map((entry) => entry.book.videoTitle || '').filter((title, index, all) => title && all.indexOf(title) !== index))
  return (
    <main className={`collection-screen screen ${hold ? 'is-holding' : ''} ${explicit ? 'has-selection' : ''}`} id="main-content">
      {ownedCount > 0 && <div className="collection-to-book"><button type="button" className="back-button" onClick={onBook}><ArrowLeft size={18} />学びの書にもどる</button></div>}
      <section className="collection-heading">
        <div className="collection-heading-copy">
          <span className="collection-eyebrow"><i aria-hidden="true">◆</i>学びの書・LEARNING PAGES</span>
          <h1 tabIndex={-1} data-screen-heading>学びのページ</h1>
          <p>動画で学ぶたびに、学びのページが一枚ずつ、学びの書に綴じられていきます。動画会員サイトで初級・中級・上級のクイズに答えるたびに、その段階を獲得し、ページが書き足されます。段階を選ぶと、学びの書のそのページがひらきます。</p>
          {!stagesOpen && <p className="collection-sealed-intro"><Lock size={14} aria-hidden="true" />中級・上級のクイズの解放：物語のシーン5を終える</p>}
        </div>
        <div className="collection-summary" aria-label="コレクションの概要">
          <span><b><CountUp value={ownedCount} reduced={reduced || hold} delay={260} /><small>/{entries.length}</small></b><small>綴じたページ</small></span>
          <span><b><CountUp value={pageCount} reduced={reduced || hold} delay={380} /><small>/{entries.length * 3}</small></b><small>獲得した段階</small></span>
          <span><b><CountUp value={completeCount} reduced={reduced || hold} delay={500} /></b><small>コンプリート</small></span>
        </div>
        <button type="button" className="collection-daily-link" onClick={onDaily}><MessageCircleQuestion size={18} /><span><b>日々の問いかけ</b><small>集めたページから、一日二回の問い</small></span><ArrowRight size={16} /></button>
      </section>
      <WornPagesNotice className="is-collection" />

      <div className="collection-layout">
        <section className="collection-list-panel" aria-labelledby="collection-list-title">
          <div className="collection-list-head">
            <h2 id="collection-list-title">ページの一覧</h2>
            <div className="collection-filters" role="group" aria-label="獲得状況で絞り込む" ref={filtersRef}>
              <span className="collection-filter-pill" aria-hidden="true" />
              {([['all', 'すべて'], ['incomplete', '未完成'], ['complete', 'コンプリート']] as const).map(([id, label]) => (
                <button key={id} type="button" className={filter === id ? 'is-active' : ''} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>
              ))}
            </div>
          </div>
          {visible.length ? (
            <ol className="collection-list" key={filter}>
              {visible.map((entry, index) => {
                // 同じ動画のページが何枚かあるときは、動画名ではなくページのタイトルで見分けられるようにする
                const title = entry.book.videoTitle && !sharedVideoTitles.has(entry.book.videoTitle) ? entry.book.videoTitle : entry.book.title
                const isCurrent = entry.book.id === book.id
                return (
                  <li key={entry.book.id} style={{ '--i': index } as CSSProperties}>
                    <button
                      type="button"
                      className={`collection-list-item ${isCurrent ? 'is-current' : ''} ${entry.owned === 3 ? 'is-complete' : ''} ${entry.owned === 0 ? 'is-unstarted' : ''}`}
                      aria-current={isCurrent ? 'true' : undefined}
                      onClick={() => onSelect(entry.book.id)}
                      aria-label={`${title}、${entry.owned === 0 ? 'まだ白紙のページ' : `${VOLUME_LABELS[entry.owned as VolumeStage]}まで獲得済み`}。段階と記録を見る`}
                    >
                      <span className="collection-list-number">{String(entries.indexOf(entry) + 1).padStart(2, '0')}</span>
                      <span className="collection-list-cover" aria-hidden="true"><PageSheet genre={entry.book.genre} title={entry.book.title} stage={entry.owned} /></span>
                      <span className="collection-list-copy"><small>{GENRES[entry.book.genre].label}</small><b>{title}</b></span>
                      <span className="collection-list-state">
                        <span className="collection-pips" aria-hidden="true">{([1, 2, 3] as VolumeStage[]).map((stage) => <i key={stage} className={entry.owned >= stage ? 'is-on' : ''} style={{ '--p': stage - 1 } as CSSProperties} />)}</span>
                        <small>{entry.owned === 3 ? 'コンプリート' : entry.owned === 0 ? '白紙' : `${VOLUME_LABELS[entry.owned as VolumeStage]}まで`}</small>
                      </span>
                      <ArrowRight className="collection-list-arrow" size={16} aria-hidden="true" />
                    </button>
                  </li>
                )
              })}
            </ol>
          ) : (
            <div className="collection-filter-empty">
              <p>この表示条件に一致するページはありません。</p>
              <button type="button" onClick={() => setFilter('all')}>すべて表示に戻す</button>
            </div>
          )}
        </section>

        <section className="collection-book" aria-labelledby="collection-book-title" key={book.id}>
          <button type="button" className="back-button collection-back" onClick={() => onSelect(undefined)}><ArrowLeft size={18} />ページの一覧にもどる</button>
          <header className="collection-book-head">
            <div className="collection-book-cover"><PageTuck genre={book.genre} title={book.title} stage={current.owned} /></div>
            <div className="collection-book-copy">
              <GenreTag genre={book.genre} dark />
              <h2 id="collection-book-title" ref={bookHeading} tabIndex={-1}>{videoTitle}</h2>
              {videoTitle !== book.title && <p className="collection-book-subtitle">{book.title}</p>}
              {book.summary && <p className="collection-book-summary">{book.summary}</p>}
              <div className="collection-book-progress" aria-label={`3段階中${current.owned}段階まで獲得済み`}>
                <b><CountUp value={current.owned} reduced={reduced || hold} pad={1} delay={240} /><small>/ 3</small></b>
                <span className="collection-progress-track" aria-hidden="true"><i style={{ width: `${current.owned / 3 * 100}%` }} /></span>
                <small>{current.owned === 3 ? '上級まで獲得しました' : current.owned === 0 ? 'まだ白紙のページです' : `あと${3 - current.owned}段階`}</small>
              </div>
            </div>
          </header>
          <ol className="collection-cards" aria-label="このページの段階（初級・中級・上級）">
            {([1, 2, 3] as VolumeStage[]).map((stage) => {
              const unlocked = current.owned >= stage
              return (
                <li key={stage} style={{ '--i': stage - 1 } as CSSProperties}>
                  <button
                    type="button"
                    className={`collection-card ${unlocked ? 'is-owned' : 'is-locked'}`}
                    aria-disabled={unlocked ? undefined : true}
                    onClick={(event) => { if (unlocked) onOpenStage(book.id, stage); else shakeLocked(event) }}
                    aria-label={unlocked ? `${VOLUME_LABELS[stage]}「${volumeTitle(book, stage)}」を読む` : `${VOLUME_LABELS[stage]}は未獲得です。${stageHint(stage, current.owned, stagesOpen, quizzable)}`}
                  >
                    <span className="collection-card-top"><span className="collection-card-badge">{VOLUME_LABELS[stage]}</span><small>STAGE 0{stage}</small></span>
                    <span className="collection-card-mark" aria-hidden="true">{unlocked ? STAGE_MARKS[stage] : <Lock size={20} />}</span>
                    <strong>{unlocked ? volumeTitle(book, stage) : 'まだ獲得していません'}</strong>
                    <small className="collection-card-status">{unlocked ? <>この段階を読む<ArrowRight size={14} aria-hidden="true" /></> : <StageHint stage={stage} owned={current.owned} open={stagesOpen} quizzable={quizzable} />}</small>
                  </button>
                </li>
              )
            })}
          </ol>
          <section className="collection-conditions" aria-labelledby="collection-conditions-title">
            <h3 id="collection-conditions-title"><RuleKind kind="unlock">クイズの解放条件</RuleKind></h3>
            <ol>
              {([1, 2, 3] as VolumeStage[]).map((stage) => {
                const none = !quizzable && stage > 1
                const status = current.owned >= stage ? 'is-done' : none ? 'is-later' : !stagesOpen && stage > 1 ? 'is-sealed' : current.owned + 1 === stage ? 'is-next' : 'is-later'
                return (
                  <li key={stage} className={status}>
                    <span className="collection-condition-badge">{VOLUME_LABELS[stage]}</span>
                    <UnlockRuleList rules={unlockRules(stage, current.owned, stagesOpen, quizzable)} />
                    <small>{status === 'is-done' ? <><Check size={13} aria-hidden="true" />獲得済み</> : none ? 'クイズなし' : status === 'is-sealed' ? <><Lock size={12} aria-hidden="true" />未解放</> : status === 'is-next' ? '次はここ' : 'まだ先'}</small>
                  </li>
                )
              })}
            </ol>
            <p className="collection-conditions-note"><RuleKind kind="gain">ページの獲得条件</RuleKind><span>{quizzable ? '各級のクイズをクリア' : 'タスクを完了する（初級だけのページ）'}</span></p>
          </section>
          <div className="collection-book-actions">
            {current.owned > 0 && current.owned < 3 && stagesOpen && quizzable && <button type="button" className="primary-button" onClick={() => onQuiz(book.id, (current.owned + 1) as VolumeStage)}><PenLine size={17} />{VOLUME_LABELS[(current.owned + 1) as VolumeStage]}のクイズに答える<ArrowRight size={16} /></button>}
            {current.owned > 0 && current.owned < 3
              ? <button type="button" className="secondary-button" onClick={() => onOpenDetail(book.id)}><NotebookPen size={16} />このページの記録をひらく<ArrowRight size={16} /></button>
              : current.owned > 0
              ? <button type="button" className="secondary-button" onClick={() => onOpenDetail(book.id)}><NotebookPen size={16} />回答と気づきの記録をひらく<ArrowRight size={16} /></button>
              : <button type="button" className="primary-button" onClick={onStartLearning}><BookOpen size={17} />動画で学んで、このページを手に入れる</button>}
          </div>
        </section>
      </div>
    </main>
  )
}

function Detail({ book, answers, onBack, onRead, onAppend, onQuiz, onDaily, onOpenAnswer, stagesOpen = true }: {
  book: Book
  answers: AnswerRecord[]
  onBack: () => void
  onRead: () => void
  onAppend: (text: string) => void
  /** 動画会員サイトで、次の級のクイズをひらく */
  onQuiz: (stage: VolumeStage) => void
  onDaily: () => void
  onOpenAnswer: (answerId: string) => void
  stagesOpen?: boolean
}) {
  const [reflection, setReflection] = useState('')
  const ownedStage = acquiredStage(book) || 1
  // 次に獲得する段階（上級まで獲得済みなら undefined）。動画会員サイトで、この級のクイズに答えると獲得する
  const nextStage = ownedStage < 3 ? (ownedStage + 1) as VolumeStage : undefined
  // 中級・上級がまだ解放されていない（シーン5の学びの書の案内の前）
  const quizzable = hasQuiz(book)
  const sealed = quizzable && !stagesOpen && ownedStage < 3
  const bookAnswers = answers.filter((answer) => answer.bookId === book.id).sort((a, b) => b.answeredAt.localeCompare(a.answeredAt))
  const submit = () => { if (!reflection.trim()) return; onAppend(reflection.trim()); setReflection('') }
  return (
    <main className="detail-screen screen" id="main-content">
      <button className="back-button" onClick={onBack}><ArrowLeft size={18} />ページの一覧にもどる</button>
      <WornPagesNotice className="is-detail" />
      <div className="detail-layout">
        <aside className="detail-cover"><PageTuck genre={book.genre} title={book.title} stage={acquiredStage(book)} /><span>学びの書に綴じた日・{formatDate(book.discoveredAt)}</span></aside>
        <article className="memory-sheet">
          <GenreTag genre={book.genre} /><h1 tabIndex={-1} data-screen-heading>{book.title}</h1><p className="detail-summary">{book.summary}</p>
          <ol className="book-stage-progress" aria-label="初級中級上級の獲得状況">{([1, 2, 3] as VolumeStage[]).map((stage) => <li key={stage} className={stage <= ownedStage ? 'is-acquired is-taught' : ''}><span>{stage <= ownedStage ? <Check size={14} /> : stage}</span><b>{VOLUME_LABELS[stage]}</b><small>{stage > ownedStage ? '未獲得' : '獲得済み'}</small></li>)}</ol>
          <div className="detail-actions"><button className="primary-button ink" onClick={onRead}><BookOpen size={18} />このページを読む</button><button className="secondary-button" onClick={onDaily}><MessageCircleQuestion size={16} />日々の問いかけ</button></div>
          {!quizzable
            ? <section className="review-section"><div><span>NEXT PAGE</span><h2>初級だけのページです</h2></div><div className="review-source"><b>元の動画・{book.videoTitle || '未設定'}</b></div></section>
            : nextStage
            ? <section className={`review-section${sealed ? ' is-sealed' : ''}`}><div><span>{sealed ? 'LOCKED' : 'NEXT PAGE'}</span><h2>{sealed && <Lock size={18} aria-hidden="true" />}{VOLUME_LABELS[nextStage]}のページ</h2></div><div className="review-rule"><RuleKind kind="unlock">{VOLUME_LABELS[nextStage]}クイズの解放条件</RuleKind><UnlockRuleList rules={unlockRules(nextStage, ownedStage, Boolean(stagesOpen))} /></div><div className="review-rule"><RuleKind kind="gain">{VOLUME_LABELS[nextStage]}ページの獲得条件</RuleKind><UnlockRuleList rules={[{ text: gainRule(nextStage), met: false }]} /></div><div className="review-source"><b>元の動画・{book.videoTitle || '未設定'}</b></div>{!sealed && <button className="primary-button ink" onClick={() => onQuiz(nextStage)}><PenLine size={17} />{VOLUME_LABELS[nextStage]}のクイズに答える<ArrowRight size={17} /></button>}</section>
            : <section className="review-section"><div><span>NEXT PAGE</span><h2>上級まで獲得しています</h2></div><div className="review-source"><b>元の動画・{book.videoTitle || '未設定'}</b></div></section>}
          <section className="answer-history"><h2><MessageCircleQuestion size={18} />質問の回答 <span>{bookAnswers.length}</span></h2>{bookAnswers.length ? <div>{bookAnswers.map((answer) => { const question = answer.questionSnapshot ?? questionFor(book, answer.questionId); return <article key={answer.id}><div><b>Q{answer.questionNumber}・{answer.purpose === 'review' ? '以前の復習' : '日々の問いかけ'}</b><time>{formatDate(answer.answeredAt)}</time></div>{question && <h3>{question.prompt}</h3>}<p>{answer.answer}</p><footer>{answer.selfRating && <span>旧自己評価・{answer.selfRating}/5</span>}{answer.ratingCode && <span>4段階・{answer.ratingCode}</span>}{answer.memo && <small>{answer.memo}</small>}</footer><button className="text-button light-ink" onClick={() => onOpenAnswer(answer.id)}>回答・評価・メモを確認<ArrowRight size={14} /></button></article>})}</div> : <p>まだ回答はありません。日々の問いかけから答えられます。</p>}<button className="text-button light-ink" onClick={onDaily}>日々の問いかけをひらく<ArrowRight size={15} /></button></section>
          <section className="reflection-section"><h2><Feather size={18} />その後の気づき <span>{book.reflections.length}</span></h2>{book.reflections.length ? <div className="reflection-list">{book.reflections.slice().reverse().map((item) => <div key={item.id}><time>{formatDate(item.createdAt)}</time><p>{item.text}</p></div>)}</div> : <p className="no-reflection">思い出したことや試したことがあれば、あとから残せます。</p>}<label htmlFor="new-reflection">気づきを追記する <span>任意</span></label><textarea id="new-reflection" rows={3} value={reflection} onChange={(event) => setReflection(event.target.value)} maxLength={1000} /><div className="reflection-actions"><button className="secondary-button" disabled={!reflection.trim()} onClick={submit}><Plus size={16} />この学びに追記</button></div></section>
        </article>
      </div>
    </main>
  )
}

// 押した場所に広がる光の輪（学びのページの画面に置く。CSS は echo-archive.css の .archive-touch-ring）
function addTouchRing(shell: HTMLElement, x: number, y: number, locked: boolean) {
  const ring = document.createElement('span')
  ring.className = `archive-touch-ring${locked ? ' is-locked' : ''}`
  ring.setAttribute('aria-hidden', 'true')
  ring.style.left = `${x}px`
  ring.style.top = `${y}px`
  shell.appendChild(ring)
  const remove = () => ring.remove()
  ring.addEventListener('animationend', remove, { once: true })
  window.setTimeout(remove, 1000)
}

/** 画面の中の「もどる」に書く、行き先の名前 */
const RETURN_LABELS: Partial<Record<Screen, string>> = { book: '学びの書にもどる', collection: 'ページの一覧にもどる', detail: '学びの詳細にもどる', daily: '日々の問いかけにもどる' }
/** 傷んだページが見える画面 */
const WORN_SCREENS: Screen[] = ['book', 'collection', 'detail']
/** 続けて飛んだとき（つまみを何度か動かしたときなど）、「戻る」ではひとつにまとめる長さ（ms） */
const ONE_JUMP = 3000

type Props = {
  onExit: () => void
  onSoundOnChange?: (on: boolean) => void
  onTeachBook: (book: TeachingBookData) => void
  resumeBookId?: string | null
  initialScreen?: 'home' | 'manage' | 'collection'
  storyLearning?: boolean
  onStoryLearningComplete?: () => void
  storyTask?: 'first' | 'next'
  /** エコーに与えたページの状況（すみか側の記録） */
  echoGifts?: EchoGiftState
  /** まだ与えていないページを、まとめてエコーに与える */
  onGiveEchoPages?: (giftIds: string[]) => EchoGiftResult | null
  /** いまの相棒の、いまの生命力の姿（学びの書を開くとき、これが光って本に変わる） */
  companion?: CompanionArt | null
  /** シーン5：学びのページの一覧を、エコーが案内する */
  tutorial?: boolean
  /** シーン一覧から見返しているとき（案内を終えても、中級・上級は解放しない） */
  tutorialPreview?: boolean
  onTutorialFinish?: (where: 'home' | 'stay') => void
}

export default function EchoArchiveApp({ onExit, onSoundOnChange, resumeBookId, initialScreen = 'home', storyLearning = false, onStoryLearningComplete, storyTask = 'first', echoGifts, onGiveEchoPages, companion = null, tutorial = false, tutorialPreview = false, onTutorialFinish }: Props) {
  const { state, setState, reset } = usePersistentState()
  const nextStoryTask = storyTask === 'next'
  const storyStorageKey = nextStoryTask ? SCENE4_STORAGE_KEY : SCENE3_STORAGE_KEY
  const storyBookBase = state.books.find((book) => book.id === INITIAL_LEARNING_BOOK_ID)
    ?? state.catalogBooks.find((book) => book.id === INITIAL_LEARNING_BOOK_ID)
    ?? cloneInitialLearningBook()
  const storyBook = nextStoryTask && (!storyBookBase.videoUrl?.trim() || storyBookBase.videoUrl === learningPages().DEFAULT_VIDEO_URL) ? { ...storyBookBase, videoUrl: NEXT_STORY_VIDEO_URL } : storyBookBase
  const [storyNote, setStoryNote] = useState(() => {
    try {
      const progress = JSON.parse(localStorage.getItem(storyStorageKey) || '{}')
      return typeof progress.noteDraft === 'string' ? progress.noteDraft : storyBook.note ?? ''
    } catch { return storyBook.note ?? '' }
  })
  const hasPages = state.books.some((book) => acquiredStage(book) > 0)
  // 動画会員サイトの「学びの書で読む」は ?page=ID で、そのテーマのページをひらく
  const [linkedId] = useState(() => new URLSearchParams(window.location.search).get('page') ?? undefined)
  const reader = useRef<BookReaderHandle>(null)
  /** 一覧の「学びの書にもどる」では、本は、いまひらいているページのまま */
  const asItLies = useRef(false)
  /** 本の中で、最後に飛んだ時刻と、飛ぶ前に読んでいたところ */
  const jumpedAt = useRef(-Infinity)
  const jumpedFrom = useRef<BookPlace>(START)
  // 入口は、一冊の学びの書。まだ一枚もないときと、まだ獲得していないページへのリンクでは、ページの一覧（最初の案内も、ここに出る）
  const { spot, from, restored, visit, go, swap, amend, back, cover, uncover } = useScreenHistory((): Spot => {
    if (storyLearning) return { screen: 'reading', book: INITIAL_LEARNING_BOOK_ID }
    if (resumeBookId) return { screen: 'detail', book: resumeBookId }
    if (initialScreen === 'manage') return { screen: 'manage' }
    return hasPages && (!linkedId || state.books.some((book) => book.id === linkedId && acquiredStage(book) > 0)) ? { screen: 'book' } : { screen: 'collection', book: linkedId }
  }, {
    kept: !tutorial,
    off: storyLearning,
    // 「戻る」で本の画面へ戻るときは、そのとき読んでいた場所へ
    onReturn: (to) => {
      jumpedAt.current = -Infinity
      if (to.screen === 'book' && to.place && !asItLies.current) reader.current?.open(to.place)
      asItLies.current = false
    },
  })
  const screen: Screen = spot.screen === 'book' && !hasPages ? 'collection' : spot.screen
  // 本のはじめにひらく場所と、しおりひもをはさむ場所（前にひらいたとき、最後に読んでいたところ）
  const [opening, setOpening] = useState<{ place: BookPlace; last: BookPlace | null }>(() => {
    const before = lastVisit()
    return { place: tutorial ? { section: 'contents', offset: 0 } : firstPlace(state.books, before, restored ? undefined : linkedId), last: before?.place ?? null }
  })
  // 読んでいるテーマ（一覧をひらいたとき、そのテーマを見せる）
  const [readingId, setReadingId] = useState(() => themeOf(opening.place).theme ?? undefined)
  // 案内のあいだに、目次から選んだページまで、本がめくれているところ
  const [leafing, setLeafing] = useState(false)
  // 本は、一度ひらいたら、ほかの画面のあいだも、そのままにしておく
  const [bookOpened, setBookOpened] = useState(false)
  if (screen === 'book' && !bookOpened) setBookOpened(true)
  const [bookReady, setBookReady] = useState(false)
  // 立体の学びの書と、それがひらく演出は、このページで最初に学びの書をひらいたときだけ（まだ一枚もないときと、一覧から始まるときは、一覧の前に）
  const [bookIntro, setBookIntro] = useState<'closed' | 'revealing' | 'done'>(storyLearning ? 'done' : 'closed')
  const [startsWithList] = useState(screen === 'collection' && !restored)
  // 全体管理の「学びの書（テスト用）」で選んだ本（管理者だけ）
  const [bookTest] = useState(readBookTest)
  // 何日もひらかなかった本の、表紙のほこり。この画面を開いたときに 1 度だけ数える（ひらいた日時を書いたあとも、いまの本は変わらない）
  const [bookDust] = useState(() => dustAmount(bookTest.dust ?? daysUnopened(state.books) ?? 0))
  const [libraryGenre, setLibraryGenre] = useState<GenreId>('financial')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [tutorialOpen, setTutorialOpen] = useState(tutorial && !storyLearning)
  // 一覧の案内のあいだは、右下のチャットのボタンと通知を出さない（public/meguru/floating-chat.js が body の印を見る）
  useEffect(() => {
    if (!tutorialOpen) return
    document.body.classList.add('has-archive-tutorial')
    return () => document.body.classList.remove('has-archive-tutorial')
  }, [tutorialOpen])
  const [confirmReset, setConfirmReset] = useState(false)
  // 管理画面（学びのページ管理・動画会員サイト管理）は管理者だけ。会員機能のない開発環境では、これまでどおり使える
  const canManage = isAdmin()
  // 管理画面を開くときの最初の画面（「エコーにページを与える」からは、誰でも付与の画面へ）
  const [manageSection, setManageSection] = useState<ManagerSection | undefined>(undefined)
  const [toast, setToast] = useState('')
  const [shellElement, setShellElement] = useState<HTMLDivElement | null>(null)
  const [storyAcquisition, setStoryAcquisition] = useState<Book | null>(null)
  const storySavingRef = useRef(false)
  const activeBook = storyLearning ? { ...storyBook, note: storyNote } : state.books.find((book) => book.id === spot.book)
  const activeQuestion = spot.question
  const activeAnswerId = activeQuestion?.answerId
  const activeQuestionBook = activeQuestion ? state.books.find((book) => book.id === activeQuestion.bookId) : undefined
  const activeAnswer = activeAnswerId ? state.answers.find((answer) => answer.id === activeAnswerId) : undefined
  const activeLearningQuestion = activeQuestionBook && activeQuestion ? questionFor(activeQuestionBook, activeQuestion.questionId) ?? activeAnswer?.questionSnapshot : undefined
  // 端末の「視差効果を減らす」ではなく、アーカイブ内の静止設定だけで動きを止める。
  const reduced = state.reducedMotion

  useEffect(() => setSoundVolume(state.soundVolume), [state.soundVolume])
  useEffect(() => { onSoundOnChange?.(state.soundOn) }, [onSoundOnChange, state.soundOn])
  // 演出といっしょに、押したボタン（スキップ）が消えたら、出てきた画面の見出しを選ぶ
  useEffect(() => { if (bookIntro === 'done' && document.activeElement === document.body) (shellElement?.querySelector('[data-screen-heading]') as HTMLElement | null)?.focus({ preventScroll: true }) }, [bookIntro, shellElement])
  // 本をひらいているあいだは、チャットの新着のお知らせを、ページに重ねない（public/meguru/floating-chat.js）
  useEffect(() => {
    if (screen !== 'book') return
    document.body.classList.add('has-open-book')
    return () => document.body.classList.remove('has-open-book')
  }, [screen])
  useEffect(() => {
    if (screen !== 'daily') return
    const latest = readArchiveState()
    const result = learningPages().ensureDailyAssignment(latest)
    if (result.changed && !persistArchiveState(result.state)) {
      setToast('日次の問いを保存できませんでした。ブラウザの保存設定を確認してください')
      return
    }
    setState(result.state)
  }, [screen, setState])
  // 学びのページの一覧（learning-books）の中身が新しくなっていたら（付箋の言葉を見直したときなど）、獲得済みのページの写しを
  // 新しい中身にする（動画会員サイトを開いたときと同じ。会員ごとの記録はそのまま）。一覧は、写しがあるときだけ裏で読み込む
  useEffect(() => {
    if (storyLearning) return
    type CatalogEntry = { id: string; rev: string; builtIn?: boolean }
    type CatalogSite = { catalogEntry?: (id: string) => CatalogEntry | null; loadCatalogPage?: (entry: CatalogEntry) => Promise<Book> }
    const site = (window as Window & { MeguruVideoSite?: CatalogSite }).MeguruVideoSite
    if (!site?.catalogEntry || !site.loadCatalogPage || !readArchiveState().books.some((book) => book.catalog === 'drive')) return
    let cancelled = false
    const loadCatalog = () => new Promise<void>((resolve, reject) => {
      if (Array.isArray((window as Window & { MEGURU_LEARNING_CATALOG?: { books?: unknown } }).MEGURU_LEARNING_CATALOG?.books)) { resolve(); return }
      const script = document.createElement('script')
      script.src = siteUrl('learning-books/index.js')
      script.onload = () => resolve()
      script.onerror = () => reject(new Error('learning-books'))
      document.head.appendChild(script)
    })
    void loadCatalog().then(async () => {
      if (cancelled) return
      const entryOf = (id: string) => site.catalogEntry?.(id) ?? null
      const { books: owned, catalogBooks: shared } = readArchiveState()
      const byHand = new Set(shared.map((book) => book.id)) // 管理画面で直したページは、置き換えない（refreshCatalogPages）
      const stale = owned.filter((book) => {
        const entry = book.catalog === 'drive' && !byHand.has(book.id) ? entryOf(book.id) : null
        return Boolean(entry && !entry.builtIn && entry.rev !== book.catalogRev)
      })
      if (!stale.length) return
      // 全部のページが新しくなることもある（付箋の言葉の選びなおしなど）。40枚ずつ読み込み、そろってから、一度に入れかえる
      const fresh: Book[] = []
      for (let from = 0; from < stale.length && !cancelled; from += 40) {
        const results = await Promise.allSettled(stale.slice(from, from + 40).map((book) => site.loadCatalogPage!(entryOf(book.id)!)))
        const loaded = results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []))
        fresh.push(...loaded)
        if (!loaded.length) break // 通信が切れている。残りは、次に開いたとき
      }
      if (cancelled || !fresh.length) return
      setState((prev) => {
        const result = learningPages().refreshCatalogPages(prev, fresh)
        return result.changed ? result.state : prev
      })
    }).catch(() => { /* 古い写しのまま表示を続ける（次に開いたときにもう一度ためす） */ })
    return () => { cancelled = true }
  }, [setState, storyLearning])
  // ほかのタブ（動画会員サイトなど）で獲得したページは、ひらいている本にも、すぐに綴じる
  const booksNow = useRef(state.books)
  useEffect(() => { booksNow.current = state.books })
  useEffect(() => {
    const renew = () => {
      const latest = readArchiveState()
      const known = new Map(booksNow.current.map((book) => [book.id, acquiredStage(book)]))
      const grown = latest.books.find((book) => acquiredStage(book) > (known.get(book.id) ?? 0))
      setState(latest)
      if (grown) setToast(`『${grown.title}』の${VOLUME_LABELS[acquiredStage(grown) as VolumeStage]}のページが、学びの書に綴じられました`)
    }
    const sync = (event: StorageEvent) => { if (event.key === 'meguru-echo-archive-v1') renew() }
    // 「戻る」で、前の画面の控えがそのまま出てきたとき
    const shown = (event: PageTransitionEvent) => { if (event.persisted) renew() }
    window.addEventListener('storage', sync)
    window.addEventListener('pageshow', shown)
    return () => { window.removeEventListener('storage', sync); window.removeEventListener('pageshow', shown) }
  }, [setState])
  // ほかの画面へ移ったとき：上から（「戻る」なら、前に見ていた高さから）見せて、見出しを選ぶ
  const topRef = useRef(0)
  useEffect(() => { topRef.current = spot.top ?? 0 })
  useEffect(() => {
    window.scrollTo({ top: topRef.current, behavior: 'instant' })
    const timer = window.setTimeout(() => (shellElement?.querySelector('[data-screen-heading]') as HTMLElement | null)?.focus({ preventScroll: true }), 30)
    return () => window.clearTimeout(timer)
  }, [visit, shellElement])
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3600)
    return () => window.clearTimeout(timer)
  }, [toast])

  // いまの画面から、次の画面へ（同じ画面なら、そのまま）
  const navigate = (next: Spot) => {
    if (next.screen === screen && next.book === spot.book) return
    if (screen === 'book' && reader.current) amend({ place: reader.current.place() })
    go(next)
  }
  const openManage = (section?: ManagerSection) => { setManageSection(section); navigate({ screen: 'manage' }) }
  // 「学びの記録をはじめからにする」。会員機能があるときは、全員共通の学びのページ（サーバーから届いた一覧）は残し、
  // この会員の獲得・回答などだけを初期状態にもどす（一覧は内容が変わったときにしか届き直さないため）
  const resetLearningRecord = () => {
    const shared = accountsEnabled() ? state.catalogBooks.filter((book) => !String(book.id).startsWith('VIDEO-TASK-')) : null
    reset()
    // 動画会員サイトで答えた学びのページ獲得前クイズの回答も、獲得の記録と一緒に消す（学びの書とは別の鍵に残している）
    try { localStorage.removeItem(quizStorageKey()) } catch { /* 学びの書の記録は初期化を続ける */ }
    if (shared) {
      setState((fresh) => {
        const ids = new Set(shared.map((book) => book.id))
        return { ...fresh, catalogBooks: [...shared, ...fresh.catalogBooks.filter((book) => !ids.has(book.id))] }
      })
    }
  }
  // 本がなくなったら（学びの記録をはじめからにしたとき）、読んでいた場所も忘れる
  useEffect(() => { if (!hasPages && !storyLearning) forgetPlace() }, [hasPages, storyLearning])
  /** 学びの書をひらく。place があれば、その場所を（なければ、読んでいたところを） */
  const openReader = (place?: BookPlace) => {
    if (place) {
      if (reader.current) reader.current.open(place)
      else setOpening((now) => ({ ...now, place }))
    }
    navigate({ screen: hasPages ? 'book' : 'collection', place })
  }
  const openStage = (id: string, stage: VolumeStage) => {
    const book = state.books.find((item) => item.id === id)
    if (!book || acquiredStage(book) < stage) return
    setLibraryGenre(book.genre)
    amend({ book: id })
    openReader({ section: stageSection(id, stage), offset: 0 })
  }
  const openDetail = (id: string) => {
    const book = state.books.find((item) => item.id === id)
    if (book) setLibraryGenre(book.genre)
    amend({ book: id })
    navigate({ screen: 'detail', book: id })
  }
  // スマートフォンでは、ページを選ぶと一覧がかくれるので、「戻る」で一覧へ戻れるようにする
  const selectInList = (id?: string) => {
    if (!window.matchMedia('(max-width: 899px)').matches) amend({ book: id })
    else if (id) go({ screen: 'collection', book: id })
    else back({ screen: 'collection' })
  }
  // 本の中で飛んだときも、「戻る」で、飛ぶ前に読んでいたところへ（つづけて飛んだときは、はじめのところへ）
  const onJump = (before: BookPlace, place: BookPlace) => {
    const again = performance.now() - jumpedAt.current < ONE_JUMP
    jumpedAt.current = performance.now()
    if (!again) jumpedFrom.current = before
    amend({ place: again ? place : before })
    if (!again) go({ screen: 'book', place })
    if (tutorialOpen) setLeafing(true)
    return jumpedFrom.current
  }
  // 設定や、本に書きこむ紙を出しているあいだは、ブラウザの「戻る」で、まずその窓だけが閉じる
  const onCover = (close: () => void) => {
    if (screen === 'book' && reader.current) amend({ place: reader.current.place() })
    cover(close)
  }
  /** 本を組めなかったとき：本のかわりに、ページの一覧を */
  const onBookBroken = () => {
    setBookIntro('done')
    swap({ screen: 'collection', book: readingId })
    setToast('学びの書をひらけませんでした。時間をおいて、もう一度お試しください')
  }
  const openSettings = () => { setSettingsOpen(true); setConfirmReset(false); onCover(() => setSettingsOpen(false)) }
  const closeSettings = () => { setSettingsOpen(false); uncover() }
  const settingsFocus = useFocusBack('.app-header [aria-label="体験設定をひらく"]')
  // 動画で学ぶ（＋メニューの行き先の一つ）だけは、アーカイブから直接ひらける。
  const startLearning = () => window.location.assign(siteUrl('video-learning/index.html'))
  // 中級・上級は、動画会員サイトでその級のクイズに答えて獲得する。そのページのその級のクイズを、動画会員サイトで直接ひらく
  const openQuiz = (bookId: string, stage: VolumeStage) => window.location.assign(quizPageUrl(bookId, stage))
  const exitToTop = () => window.location.assign(siteUrl(''))
  const sound = (kind: Parameters<typeof playSound>[0]) => { if (state.soundOn) playSound(kind, state.soundVolume) }
  const toggleSound = () => { const next = !state.soundOn; setState((prev) => ({ ...prev, soundOn: next })); if (next) playSound('tap', state.soundVolume) }
  const soundRef = useRef(sound)
  const reducedRef = useRef(reduced)
  useEffect(() => { soundRef.current = sound; reducedRef.current = reduced })
  // 学びのページを操作したときの効果音と、押した場所に広がる光の輪。
  // 音はボタンの data-sfx で決める（なければボタンの種類から決める）。'none' は鳴らさない（自分で鳴らす場所）。
  useEffect(() => {
    if (!shellElement) return
    const controlOf = (target: EventTarget | null) => {
      const element = target instanceof Element ? target.closest<HTMLElement>('button, a[href], [role="button"], [role="switch"], summary') : null
      return element && shellElement.contains(element) ? element : null
    }
    const soundFor = (control: HTMLElement) => {
      const holder = control.closest<HTMLElement>('[data-sfx]')
      if (holder?.dataset.sfx) return holder.dataset.sfx
      if (control.getAttribute('aria-disabled') === 'true') return 'locked'
      if (control.matches('.back-button, .collection-back')) return 'back'
      if (control.matches('.collection-list-item')) return 'select'
      if (control.matches('.collection-filters button')) return 'filter'
      if (control.matches('.collection-card')) return 'card'
      if (control.matches('.reading-volume-tabs button')) return 'flip'
      if (control.matches('.learning-cloze')) return control.getAttribute('aria-expanded') === 'true' ? 'hide' : 'reveal'
      if (control.matches('[role="switch"], .self-rating button')) return 'toggle'
      return 'tap'
    }
    const onClick = (event: MouseEvent) => {
      const control = controlOf(event.target)
      if (!control || (control as HTMLButtonElement).disabled) return
      const kind = soundFor(control)
      if (kind !== 'none' && isArchiveSoundKind(kind)) soundRef.current(kind)
    }
    const onPointerDown = (event: PointerEvent) => {
      if (reducedRef.current || event.button > 0) return
      const control = controlOf(event.target)
      if (!control || (control as HTMLButtonElement).disabled) return
      addTouchRing(shellElement, event.clientX, event.clientY, control.getAttribute('aria-disabled') === 'true')
    }
    shellElement.addEventListener('click', onClick)
    shellElement.addEventListener('pointerdown', onPointerDown, { passive: true })
    return () => {
      shellElement.removeEventListener('click', onClick)
      shellElement.removeEventListener('pointerdown', onPointerDown)
    }
  }, [shellElement])

  const updateBook = (id: string, patch: Partial<Book>) => setState((prev) => ({ ...prev, books: prev.books.map((book) => book.id === id ? { ...book, ...patch } : book) }))
  const appendReflection = (id: string, text: string) => {
    setState((prev) => ({ ...prev, books: prev.books.map((book) => book.id === id ? { ...book, reflections: [...book.reflections, { id: `reflection-${Date.now()}`, text, createdAt: new Date().toISOString() }] } : book) }))
    setToast('この学びに気づきを追記しました')
    sound('success')
  }

  const openDailyAssignment = (assignmentId: string) => {
    const assignment = state.dailyAssignments.find((item) => item.id === assignmentId)
    if (!assignment) return
    const answerId = state.answers.find((answer) => answer.assignmentId === assignmentId)?.id
    go({ screen: 'question', question: { bookId: assignment.bookId, questionId: assignment.questionId, purpose: 'daily', assignmentId, answerId } })
  }

  const openAnswerRecord = (answerId: string) => {
    const answer = state.answers.find((item) => item.id === answerId)
    if (!answer) return
    go({ screen: 'question', book: answer.bookId, question: { bookId: answer.bookId, questionId: answer.questionId, purpose: answer.purpose, assignmentId: answer.assignmentId, reviewSessionId: answer.reviewSessionId, answerId } })
  }

  const submitActiveAnswer = (answer: string) => {
    if (!activeQuestion) return ''
    const latest = readArchiveState()
    const result = learningPages().submitAnswer(latest, { ...activeQuestion, answer })
    if (!result.record) { setToast(result.error ?? '回答を保存できませんでした'); return '' }
    if (result.changed && !persistArchiveState(result.state)) { setToast('回答を保存できませんでした。入力内容を保持したまま、もう一度お試しください'); return '' }
    setState(result.state)
    amend({ question: { ...activeQuestion, answerId: result.record.id } })
    setToast(result.changed ? '回答を保存しました' : 'この回答はすでに保存されています')
    if (result.changed) sound('success')
    return result.record.id
  }

  const updateActiveAnswer = (patch: Partial<Pick<AnswerRecord, 'ratingCode' | 'memo'>>) => {
    if (!activeAnswerId) return false
    const latest = readArchiveState()
    const next = { ...latest, answers: latest.answers.map((answer) => answer.id === activeAnswerId ? { ...answer, ...patch, updatedAt: new Date().toISOString() } : answer) }
    if (!persistArchiveState(next)) { setToast('評価・メモを保存できませんでした。もう一度お試しください'); return false }
    setState(next)
    return true
  }

  const saveManagedBook = (book: Book, publish: boolean) => {
    const latest = readArchiveState()
    const owned = latest.books.find((item) => item.id === book.id)
    const existing = latest.catalogBooks.find((item) => item.id === book.id)
    const savedAt = new Date().toISOString()
    const content = { ...book }
    delete content.draft
    let catalogBooks = latest.catalogBooks
    let books = latest.books
    if (!publish && existing?.publicationStatus === 'published') {
      const catalogBook = { ...existing, draft: { ...content, publicationStatus: 'draft' as const }, updatedAt: savedAt }
      catalogBooks = latest.catalogBooks.map((item) => item.id === book.id ? catalogBook : item)
    } else if (!publish) {
      const catalogBook: Book = { ...content, publicationStatus: 'draft', discoveredAt: existing?.discoveredAt || savedAt, sharedAt: undefined, note: undefined, reflections: [], acquiredStage: undefined, taughtStage: undefined, pageAcquisitions: undefined, updatedAt: savedAt }
      catalogBooks = existing ? latest.catalogBooks.map((item) => item.id === book.id ? catalogBook : item) : [catalogBook, ...latest.catalogBooks]
    } else {
      const catalogBook: Book = { ...content, publicationStatus: 'published', discoveredAt: existing?.discoveredAt || savedAt, sharedAt: undefined, note: undefined, reflections: [], acquiredStage: undefined, taughtStage: undefined, pageAcquisitions: undefined, updatedAt: savedAt, draft: undefined }
      catalogBooks = existing ? latest.catalogBooks.map((item) => item.id === book.id ? catalogBook : item) : [catalogBook, ...latest.catalogBooks]
      if (owned) {
        const nextOwned: Book = { ...content, publicationStatus: 'published', discoveredAt: owned.discoveredAt, sharedAt: owned.sharedAt, note: owned.note, reflections: owned.reflections, acquiredStage: owned.acquiredStage, taughtStage: owned.taughtStage, pageAcquisitions: owned.pageAcquisitions, updatedAt: savedAt, draft: undefined }
        books = latest.books.map((item) => item.id === book.id ? nextOwned : item)
      }
    }
    const next = { ...latest, catalogBooks, books }
    if (!persistArchiveState(next)) { setToast('保存できませんでした。入力内容を保持しています。保存設定と空き容量を確認してください'); return false }
    setState(next)
    setLibraryGenre(book.genre)
    const title = book.title || '無題の学び'
    if (accountsEnabled() && isAdmin()) {
      // 学びのページの一覧（動画の課題から自動で作るページを除く）をサーバーに保存し、全員に配る。
      // 一般の会員には公開中のページだけが届き、下書きは管理者だけに見える（サーバー側で分ける）
      setToast(`『${title}』を保存しています…`)
      publishContent('learning-books', catalogBooks.filter((item) => !String(item.id).startsWith('VIDEO-TASK-')))
        .then(() => setToast(publish ? `『${title}』を公開し、全員の画面に反映しました` : `『${title}』の下書きを保存しました（管理者だけに見えます）`))
        // 保存できなかった内容は、この画面と端末にしか残らない（次に全員共通の内容が届くと、サーバーの内容に戻る）
        .catch((error) => setToast(`『${title}』は全員の画面に反映できませんでした：${errorMessage(error)}${(error as { status?: unknown } | null)?.status === 409 ? '' : '　この画面を閉じる前に、もう一度保存してください。'}`))
    } else {
      setToast(publish ? `『${book.title}』を公開し、会員側へ反映しました` : `『${title}』の下書きを保存しました`)
    }
    sound('success')
    return true
  }

  const updateStoryNote = (note: string) => {
    setStoryNote(note)
    patchStoryProgress(storyStorageKey, { contentId: nextStoryTask ? NEXT_LEARNING_TASK_ID : INITIAL_LEARNING_BOOK_ID, noteDraft: note })
  }

  const completeStoryLearning = () => {
    if (storySavingRef.current || storyAcquisition) return
    storySavingRef.current = true
    const latest = readArchiveState()
    const acquired = learningPages().acquireInitialPage(latest)
    if (acquired.error || !acquired.book) {
      storySavingRef.current = false
      setToast(acquired.error ?? '初級ページを保存できませんでした')
      return
    }
    if (!persistArchiveState(acquired.state)) {
      storySavingRef.current = false
      setToast('初級ページを保存できませんでした。もう一度お試しください')
      return
    }
    setState(acquired.state)
    const volume = volumeFor(acquired.book, 1)
    const learningCompletedAt = new Date().toISOString()
    const saved = patchStoryProgress(storyStorageKey, {
      version: 1,
      contentId: nextStoryTask ? NEXT_LEARNING_TASK_ID : INITIAL_LEARNING_BOOK_ID,
      learningCompleted: true,
      learningCompletedAt,
      ...(nextStoryTask ? {
        pageReceived: true,
        pageId: `learning-page-${NEXT_LEARNING_TASK_ID}`,
        pageReceivedAt: learningCompletedAt,
      } : {}),
      noteDraft: storyNote,
      learningContent: {
        id: acquired.book.id,
        title: acquired.book.title,
        displayTitle: volume.displayTitle,
        summary: volume.keyPoint,
        body: volume.body,
        clozePhrases: volume.clozePhrases ? [...volume.clozePhrases] : undefined,
        videoTitle: acquired.book.videoTitle ?? acquired.book.title,
        videoUrl: acquired.book.videoUrl ?? '',
      },
    })
    if (!saved) {
      storySavingRef.current = false
      setToast('物語の学習完了を保存できませんでした。ページは保存済みです。もう一度お試しください')
      return
    }
    setToast('初級ページがエコーの本に加わりました')
    setStoryAcquisition(acquired.book)
  }

  // エコー（ドラゴン）の生命力が 51％を切っているあいだは、学びのページがかすれ、ぼろぼろになる（worn-pages.css）。
  // 物語の最初の学習（シーン3・4）では、読ませるページなので傷ませない。
  const pageVitality = storyLearning ? null : companionVitalityForPages(echoGifts?.vitality)
  const pageWear = useSettledWear(pageWearFor(pageVitality), WORN_SCREENS.includes(screen) ? screen : null)
  const wornPages: WornPagesState = {
    wear: pageWear,
    vitality: pageVitality,
    pendingPages: pendingGiftPages(state.books, echoGifts),
    canGive: Boolean(echoGifts?.ready && onGiveEchoPages),
    onGive: () => openManage('gifts'),
    onLearn: startLearning,
  }

  // 中級・上級は、シーン5で学びのページの一覧の案内を終えると解放される（描くたびに保存内容から確かめる）
  const stagesOpen = stagesUnlocked()
  // 画面の中の「もどる」：ひとつ前の画面へ。なければ（この画面から始まったとき）、学びの書へ
  const returnTo: Screen = from && from !== screen && RETURN_LABELS[from] ? from : hasPages ? 'book' : 'collection'
  const goBack = () => back({ screen: returnTo, book: spot.book })
  const renderScreen = () => {
    if (screen === 'book') return null
    if (screen === 'reading' && activeBook) return <Reading key={activeBook.id} book={activeBook} onClose={onExit} onNote={updateStoryNote} onStoryComplete={completeStoryLearning} stagesOpen={stagesOpen} />
    if (screen === 'manage') return <BookManager catalogBooks={state.catalogBooks} ownedBooks={state.books} genre={libraryGenre} onGenreChange={setLibraryGenre} onSave={saveManagedBook} reduced={reduced} echoGifts={echoGifts} onGiveEchoPages={onGiveEchoPages} onGoHome={onExit} canManage={canManage} initialSection={manageSection} />
    if (screen === 'detail' && activeBook) return <Detail key={activeBook.id} book={activeBook} answers={state.answers} onBack={() => back({ screen: 'collection', book: activeBook.id })} onRead={() => openReader({ section: stageSection(activeBook.id, 1), offset: 0 })} onAppend={(text) => appendReflection(activeBook.id, text)} onQuiz={(stage) => openQuiz(activeBook.id, stage)} onDaily={() => navigate({ screen: 'daily' })} onOpenAnswer={openAnswerRecord} stagesOpen={stagesOpen} />
    if (screen === 'daily') return <DailyQuestions state={state} onAnswer={openDailyAssignment} onBack={goBack} backLabel={RETURN_LABELS[returnTo]} onLibrary={() => navigate({ screen: 'collection' })} />
    if (screen === 'question' && activeQuestion && activeQuestionBook && activeLearningQuestion) return <QuestionScreen key={`${activeQuestion.questionId}-${activeQuestion.purpose}-${activeQuestion.assignmentId ?? activeQuestion.reviewSessionId ?? activeAnswerId ?? 'new'}`} book={activeQuestionBook} question={activeLearningQuestion} purpose={activeQuestion.purpose} assignmentId={activeQuestion.assignmentId} savedAnswer={activeAnswer} onSubmit={submitActiveAnswer} onUpdate={updateActiveAnswer} onBack={goBack} backLabel={from === 'daily' ? undefined : RETURN_LABELS[returnTo]} />
    return <PageCollection books={state.books} catalogBooks={state.catalogBooks} selectedId={spot.book} nearId={readingId} hold={showBookIntro && bookIntro === 'closed'} reduced={reduced} onSelect={selectInList} onBook={() => { if (from !== 'book') { openReader(); return } asItLies.current = true; back({ screen: 'book' }) }} onOpenStage={openStage} onOpenDetail={openDetail} onStartLearning={startLearning} onQuiz={openQuiz} onDaily={() => navigate({ screen: 'daily' })} stagesOpen={stagesOpen} />
  }

  const showBookIntro = !storyLearning && bookIntro !== 'done' && (screen === 'book' || (screen === 'collection' && (startsWithList || !hasPages)))
  // 本が出ているあいだ（はじめの立体の本と演出も）は、画面ごと、指で引いても動かない（reader/book-reader.css）。
  // 中身がおさまっているかを測る html.is-still（use-still-screen.ts）だけにはたよらない：演出のうしろに、長い一覧があることもある
  const bookOut = screen === 'book' || showBookIntro
  useLayoutEffect(() => {
    if (!bookOut) return
    document.documentElement.classList.add('is-book-out')
    return () => document.documentElement.classList.remove('is-book-out')
  }, [bookOut])
  // 本を手入れした（ひらいた・表紙のほこりをぬぐった）日時を残す。テスト用の本では、自分の記録を変えない
  const tendBook = () => { if (bookTest.pages === undefined && bookTest.dust === undefined) rememberBookOpened() }
  // 読む本（まだ一枚もないときは、一覧）があらわれた（飛ばしたときも）
  const revealBook = () => {
    setBookIntro('revealing')
    tendBook()
  }
  // 立体の学びの書の厚みと、ページの束の横に出す 4 色：獲得した初級・中級・上級のページを 1 枚ずつ、資産ごとに数える
  const assetPages = bookTest.pages !== undefined ? testAssetPages(bookTest.pages) : state.books.reduce((counts, book) => ({ ...counts, [book.genre]: counts[book.genre] + acquiredStage(book) }), { financial: 0, human: 0, relationship: 0, experience: 0 })
  const quiet = screen !== 'collection'
  return (
    <WornPagesContext.Provider value={wornPages}>
    <div ref={setShellElement} className={`echo-archive-app app-shell screen-${screen} pages-${pageWear} ${reduced ? 'reduced-motion' : ''} ${state.largeText ? 'large-text' : ''}`}>
      <a href="#main-content" className="skip-link">本文へ移動</a>
      <Atmosphere quiet={quiet} />
      {!storyLearning && <Header screen={screen} soundOn={state.soundOn} onSound={toggleSound} onLibrary={() => openReader()} onManage={() => openManage(canManage ? undefined : 'gifts')} onSettings={openSettings} onExit={exitToTop} canManage={canManage} />}
      {bookOpened && hasPages && (
        <BookGuard shown={screen === 'book'} onBreak={onBookBroken}>
          <BookReader
            handle={reader}
            state={state}
            reduced={reduced}
            stagesOpen={stagesOpen}
            shown={screen === 'book'}
            waiting={bookIntro === 'closed'}
            covered={settingsOpen || tutorialOpen}
            guided={tutorialOpen}
            start={opening.place}
            last={opening.last}
            container={shellElement}
            onArrived={() => setBookReady(true)}
            onJump={onJump}
            onUndo={(place) => back({ screen: 'book', place })}
            onCover={onCover}
            onUncover={uncover}
            onRest={(place) => { if (screen === 'book') amend({ place }); setReadingId(themeOf(place).theme ?? undefined); setLeafing(false) }}
            onQuiz={openQuiz}
            onList={() => navigate({ screen: 'collection' })}
            onLearn={startLearning}
            onDaily={() => navigate({ screen: 'daily' })}
            onLargeText={() => setState((prev) => ({ ...prev, largeText: !prev.largeText }))}
            onNote={(id, note) => updateBook(id, { note })}
            onReflect={appendReflection}
            onNotice={setToast}
          />
        </BookGuard>
      )}
      {renderScreen()}
      {showBookIntro && <BookOpeningIntro reduced={reduced} soundOn={state.soundOn} soundVolume={state.soundVolume} pages={assetPages} dust={bookDust} companion={companion} onTended={tendBook} onReveal={revealBook} onDone={() => setBookIntro('done')} onSkipButton={(point) => { sound('tap'); if (point && shellElement && !reduced) addTouchRing(shellElement, point.x, point.y, false) }} />}
      {tutorialOpen && bookIntro === 'done' && (screen === 'book' ? bookReady : screen === 'collection') && (
        <ArchiveTutorial
          reduced={reduced}
          preview={tutorialPreview}
          selectedId={readingId}
          leafing={leafing}
          onSound={sound}
          onFinish={(where) => {
            if (where === 'stay') setTutorialOpen(false)
            onTutorialFinish?.(where)
          }}
        />
      )}
      {storyAcquisition && (
        <StoryLearningAcquisition
          title={storyAcquisition.title}
          reduced={reduced}
          continueLabel={nextStoryTask ? 'シーン4の続きを再生する' : '次に進む'}
          onContinue={() => onStoryLearningComplete?.()}
        />
      )}
      <div className="sr-only" aria-live="polite">{toast}</div>
      {toast && <div className="toast" role="status"><Check size={17} />{toast}<button onClick={() => setToast('')} aria-label="通知を閉じる"><X size={15} /></button></div>}

      <Dialog.Root open={settingsOpen} onOpenChange={(open) => { if (!open) closeSettings() }}>
        <Dialog.Portal container={shellElement}>
          <Dialog.Overlay className="dialog-overlay" />
          <Dialog.Content className="settings-dialog" {...settingsFocus}>
            <Dialog.Title>体験設定</Dialog.Title><Dialog.Description>音・動き・文字の大きさを、この端末に保存します。</Dialog.Description>
            <Dialog.Close className="dialog-close" aria-label="設定を閉じる"><X size={20} /></Dialog.Close>
            <Toggle checked={state.soundOn} onChange={() => setState((prev) => ({ ...prev, soundOn: !prev.soundOn }))} label="音の演出" description="紙の音と操作の短い音を鳴らします" />
            <VolumeSetting value={state.soundVolume} soundOn={state.soundOn} onChange={(soundVolume) => setState((prev) => ({ ...prev, soundVolume }))} onPreview={() => sound('tap')} />
            <Toggle checked={state.reducedMotion} onChange={() => setState((prev) => ({ ...prev, reducedMotion: !prev.reducedMotion }))} label="動きを減らす" description="浮遊や画面の動きを短いフェードにします" />
            <Toggle checked={state.largeText} onChange={() => setState((prev) => ({ ...prev, largeText: !prev.largeText }))} label="本文を大きくする" description="学びのページと質問の本文を一段大きくします" />
            <div className="prototype-note"><b>保存について</b><p>{accountsEnabled()
              ? '獲得ページ・クイズと問いへの回答・自己評価・メモ・出題は、ログイン中のアカウントに保存されます。ほかの端末でログインしても続きから使えます。'
              : '獲得ページ・クイズと問いへの回答・自己評価・メモ・出題は、このブラウザ内にのみ保存されます。他の端末とは同期されず、ブラウザデータを消すと失われます。'}</p></div>
            <div className="reset-area">{confirmReset ? <><p>獲得・クイズと問いへの回答・追記・出題を初期状態にもどしますか？</p><div><button className="danger-button" onClick={() => { resetLearningRecord(); setOpening({ place: START, last: null }); closeSettings(); if (screen !== 'collection' || spot.book) go({ screen: 'collection' }); setToast('学びの記録を初期化しました') }}>初期化する</button><button className="text-button light-ink" onClick={() => setConfirmReset(false)}>やめる</button></div></> : <button className="reset-button" onClick={() => setConfirmReset(true)}><RotateCcw size={16} />学びの記録をはじめからにする</button>}</div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
    </WornPagesContext.Provider>
  )
}
