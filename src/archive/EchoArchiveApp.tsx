import { siteUrl } from '@/lib/site-root'
import { useCallback, useEffect, useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import {
  Archive, ArrowLeft, ArrowRight, BookOpen, Check, ExternalLink, Feather,
  MessageCircleQuestion, NotebookPen, PenLine, Plus, RotateCcw, Settings,
  Volume2, VolumeX, X,
} from 'lucide-react'
import { Atmosphere, BookCover, Echo, OpenBook, Sigil } from './components/Artwork'
import BookManager from './BookManager'
import StoryLearningAcquisition from './StoryLearningAcquisition'
import { cloneInitialLearningBook, INITIAL_LEARNING_BOOK_ID } from './learningContent'
import { DailyQuestions, QuestionScreen } from './LearningScreens'
import { formatDate, GENRES } from './data'
import {
  VOLUME_LABELS, acquiredStage, questionFor, reviewQuestionFor, volumeFor, volumeTitle,
} from './learning'
import { learningPages, type LearningClozeSegment } from '../lib/learning-pages'
import { persistArchiveState, readArchiveState, usePersistentState } from './hooks/usePersistentState'
import { playSound, setSoundVolume } from './lib/sound'
import { useEchoText } from '../lib/echo-name'
import { vimeoEmbedUrl } from '../lib/video-learning'
import { localVideoUrl } from '../lib/local-video'
import type { Book as TeachingBookData } from '../lib/data'
import './echo-archive.css'
import type {
  AnswerRecord, AppState, Book, GenreId, QuestionPurpose, ReviewSession, Screen, VolumeStage,
} from './types'

const allGenres: GenreId[] = ['financial', 'human', 'relationship', 'experience']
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

function Header({ screen, soundOn, onSound, onHome, onLibrary, onManage, onSettings, onExit }: {
  screen: Screen; soundOn: boolean; onSound: () => void; onHome: () => void; onLibrary: () => void; onManage: () => void; onSettings: () => void; onExit: () => void
}) {
  const echoText = useEchoText()
  return (
    <header className="app-header">
      <button className="brand" onClick={onHome} aria-label={echoText('めぐるマネーサロン、エコーのそばへ戻る')}>
        <span className="brand-mark"><img src={siteUrl('meguru-salon-icon.png')} alt="" /></span>
        <span><b>めぐるマネーサロン</b><small>LEARNING PAGES</small></span>
      </button>
      <nav className="main-nav" aria-label="メインメニュー">
        <button className={screen === 'home' ? 'active' : ''} onClick={onHome}>{echoText('エコーのそば')}</button>
        <button className={['collection', 'library', 'detail', 'question', 'reading', 'review-learning'].includes(screen) ? 'active' : ''} onClick={onLibrary}>学びのページ</button>
        <button className={screen === 'manage' ? 'active' : ''} onClick={onManage}>学びのページ管理</button>
      </nav>
      <div className="header-tools">
        <button className="icon-button" onClick={onExit} aria-label={echoText('エコーのすみかにもどる')} title={echoText('エコーのすみかにもどる')}><ArrowLeft size={19} /></button>
        <button className="icon-button mobile-library-nav" onClick={onLibrary} aria-label="学びのページをひらく" title="学びのページ"><Archive size={19} /></button>
        <button className="icon-button mobile-library-nav" onClick={onManage} aria-label="学びのページ管理をひらく" title="学びのページ管理"><NotebookPen size={19} /></button>
        <button className="icon-button" onClick={onSound} aria-label={soundOn ? '音の演出をオフにする' : '音の演出をオンにする'} title={soundOn ? '音を消す' : '音をつける'}>{soundOn ? <Volume2 size={19} /> : <VolumeX size={19} />}</button>
        <button className="icon-button" onClick={onSettings} aria-label="体験設定をひらく" title="体験設定"><Settings size={19} /></button>
      </div>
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
      <button type="button" className="volume-preview" onClick={onPreview} disabled={!soundOn || percent === 0}><Volume2 size={15} />音を確認</button>
    </section>
  )
}

function Home({ state, onDaily, onLibrary, onStartLearning }: { state: AppState; onDaily: () => void; onLibrary: () => void; onStartLearning: () => void }) {
  const echoText = useEchoText()
  const pageCount = state.books.reduce((total, book) => total + acquiredStage(book), 0)
  return (
    <main className="home-screen screen learning-home" id="main-content">
      <section className="home-copy">
        <span className="chapter-label"><span /> ECHO'S LEARNING PAGES</span>
        <h1 tabIndex={-1} data-screen-heading>学びをページに。<br />問いかけで、思い出す。</h1>
        <p>初回の学習で初級ページが自動でエコーの本に加わります。再学習と復習回答で、中級・上級へ深められます。</p>
        <div className="learning-home-actions">
          <button className="primary-button" onClick={onStartLearning}><BookOpen size={18} />動画で学びを始める</button>
          <button className="secondary-button" onClick={onLibrary}>学びのページをひらく<ArrowRight size={16} /></button>
        </div>
        <button className="daily-entry-link" onClick={onDaily}><MessageCircleQuestion size={18} /><span><b>日々の問いかけ</b><small>日本時間の一日二枠・全分類から一問</small></span><ArrowRight size={16} /></button>
      </section>
      <section className="learning-home-book" aria-label="エコーの本の学びのページ">
        <OpenBook genre="financial" shared={pageCount > 0} />
        <div className="learning-page-count"><strong>{pageCount}</strong><span>枚のページ<br /><b>{state.books.length}項目の学び</b></span></div>
      </section>
      <section className="echo-stage">
        <div className="echo-halo" /><Echo />
        <div className="echo-dialogue"><span className="speaker">ECHO</span><p>{echoText(pageCount > 0 ? '君と学んだことが、僕の本に残っているよ。今日も一つ、思い出してみよう。' : '最初の動画を学び終えると、初級ページが僕の本に加わるよ。')}</p></div>
      </section>
    </main>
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
    ? 'Vimeoを開いて再生し、完了を確認してください'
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
      <a className="unified-video-external" href={url} target="_blank" rel="noreferrer">Vimeoで元動画を開く <ExternalLink size={14} /></a>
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
  return (
    <button
      type="button"
      className={`learning-cloze${revealed ? ' is-revealed' : ''}`}
      aria-expanded={revealed}
      aria-label={revealed ? `重要な言葉「${segment.text}」をもう一度隠す` : '伏せられた重要な言葉を表示する'}
      onClick={() => setRevealed((current) => !current)}
    >{segment.text}</button>
  )
}

function Reading({ book, onClose, onNote, onReview, storyMode = false, onStoryComplete, initialStage, closeLabel }: {
  book: Book
  onClose: () => void
  onNote: (note: string) => void
  onReview: () => void
  storyMode?: boolean
  onStoryComplete?: () => void
  initialStage?: VolumeStage
  closeLabel?: string
}) {
  const availableStage = storyMode && initialStage ? initialStage : acquiredStage(book) || 1
  const [stage, setStage] = useState<VolumeStage>(initialStage ?? availableStage)
  const [videoEnded, setVideoEnded] = useState(false)
  const handleVideoEnded = useCallback(() => {
    setVideoEnded(true)
    onStoryComplete?.()
  }, [onStoryComplete])
  const volume = volumeFor(book, stage)
  const paragraphs = volume.body.split(/\n\s*\n/).map((paragraph) => paragraph.trim()).filter(Boolean)
  const clozeParagraphs = paragraphs.map((paragraph) => learningPages().clozeSegments(paragraph, stage, volume.clozePhrases))
  const hasCloze = clozeParagraphs.some((segments) => segments.some((segment) => segment.cloze))
  const hasVideo = Boolean(storyMode && book.videoUrl?.trim())
  const backLabel = storyMode ? '机にもどる' : closeLabel ?? '学びの詳細にもどる'
  return (
    <main className="reading-screen screen" id="main-content">
      <div className="reading-toolbar"><button className="back-button" onClick={onClose}><ArrowLeft size={18} />{backLabel}</button><span className="status-label is-shared"><Check size={14} />{storyMode ? '初回の学習' : `${VOLUME_LABELS[availableStage as VolumeStage]}まで獲得・自動で本に反映済み`}</span></div>
      <div className="reading-layout">
        <article className="paper-reader">
          <div className="paper-topline"><GenreTag genre={book.genre} /><span>{VOLUME_LABELS[stage]}の学びのページ</span></div>
          <div className="reading-volume-tabs" role="group" aria-label="読む段階を選択">{([1, 2, 3] as VolumeStage[]).map((item) => <button key={item} disabled={item > availableStage} className={stage === item ? 'active' : ''} aria-pressed={stage === item} onClick={() => setStage(item)} title={item > availableStage ? '再学習と復習回答で獲得できます' : `${VOLUME_LABELS[item]}ページを読む`}><span>{VOLUME_LABELS[item]}</span><small>{item > availableStage ? '未獲得' : '獲得済み'}</small></button>)}</div>
          <span className="reading-stage-label">{VOLUME_LABELS[stage]}ページ</span>
          <h1 tabIndex={-1} data-screen-heading><span className="learning-stage-badge">{VOLUME_LABELS[stage]}</span><span>{volumeTitle(book, stage)}</span></h1>
          {hasCloze && <p className="learning-cloze-guide">重要な言葉は黒く伏せられています。隠れた部分をクリック・タップすると表示されます。</p>}
          {hasVideo && <LearningVideo url={book.videoUrl ?? ''} title={book.videoTitle || book.title} onEnded={handleVideoEnded} onAction={onStoryComplete} actionLabel={videoEnded ? '学習を完了して、初級ページを保存' : '動画を見なくても、学習を完了する'} actionDisabled={false} note={videoEnded ? '動画の再生完了を確認しました。' : '動画を最後まで再生しなくても、学習を完了できます。'} />}
          <p className="book-lead">{volume.keyPoint}</p>
          <div className="paper-divider"><Sigil genre={book.genre} size={24} /></div>
          <div className="book-body">{clozeParagraphs.map((segments, paragraphIndex) => <p key={paragraphIndex}>{segments.map((segment, segmentIndex) => <ClozeTextSegment key={`${stage}-${paragraphIndex}-${segmentIndex}`} segment={segment} />)}</p>)}</div>
          {volume.example && <section className="reading-extra"><h2>具体例</h2><p>{volume.example}</p></section>}
          {volume.supplement && <section className="reading-extra"><h2>補足</h2><p>{volume.supplement}</p></section>}
          {book.source && <p className="book-source">{book.source}</p>}
          <div className="note-field"><label htmlFor="reading-note"><PenLine size={17} />自分の気づきを一言残す <span>任意</span></label><textarea id="reading-note" value={book.note ?? ''} onChange={(event) => onNote(event.target.value)} placeholder="読んで感じたことや、あとで思い出したいことを書けます" rows={3} maxLength={500} /><small>気づきの記入は、ページ獲得の条件ではありません。</small></div>
          <div className="reader-actions">{!storyMode && <button className="primary-button ink" onClick={onReview}><RotateCcw size={17} />元動画を復習する</button>}<button className="text-button light-ink" onClick={onClose}>{backLabel}</button></div>
        </article>
        {!storyMode && <aside className="reader-echo"><OpenBook genre={book.genre} shared /><Echo mood="listening" /><p>{volume.echoResponse}</p></aside>}
      </div>
    </main>
  )
}

function PageCollection({ books, onOpenStage, onStartLearning }: { books: Book[]; onOpenStage: (id: string, stage: VolumeStage) => void; onStartLearning: () => void }) {
  const [filter, setFilter] = useState<'all' | 'incomplete' | 'complete'>('all')
  const pageCount = books.reduce((total, book) => total + acquiredStage(book), 0)
  const completeCount = books.filter((book) => acquiredStage(book) === 3).length
  const filteredBooks = books.filter((book) => filter === 'all' || (filter === 'complete' ? acquiredStage(book) === 3 : acquiredStage(book) < 3))
  return (
    <main className="collection-screen screen" id="main-content">
      <section className="collection-heading">
        <div className="collection-heading-copy">
          <span className="collection-eyebrow">LEARNING PAGE ARCHIVE</span>
          <h1 tabIndex={-1} data-screen-heading>学びのページ コレクション</h1>
          <p>動画ごとの獲得状況を確認し、集まったページの本文を開けます。</p>
        </div>
        <div className="collection-summary" aria-label="コレクションの概要">
          <span><b>{String(books.length).padStart(2, '0')}</b><small>動画</small></span>
          <span><b>{String(pageCount).padStart(2, '0')}</b><small>獲得ページ</small></span>
          <span><b>{String(completeCount).padStart(2, '0')}</b><small>コンプリート</small></span>
        </div>
        <div className="collection-filters" role="group" aria-label="獲得状況で絞り込む">
          {([['all', 'すべて'], ['incomplete', '未完成'], ['complete', 'コンプリート']] as const).map(([id, label]) => (
            <button key={id} type="button" className={filter === id ? 'is-active' : ''} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>
          ))}
        </div>
      </section>

      {books.length ? (
        <section className="collection-index" aria-label="動画と学びのページの獲得状況">
          <div className="collection-index-header" aria-hidden="true"><span>動画</span><span>初級</span><span>中級</span><span>上級</span><span>進捗</span></div>
          <div className="collection-index-body">
            {filteredBooks.map((book, index) => {
              const owned = acquiredStage(book)
              const videoTitle = book.videoTitle || book.title
              return (
                <article className={`collection-row ${owned === 3 ? 'is-complete' : ''}`} key={book.id}>
                  <div className="collection-video">
                    <span className="collection-number">{String(index + 1).padStart(2, '0')}</span>
                    <GenreTag genre={book.genre} />
                    <h2>{videoTitle}</h2>
                    {videoTitle !== book.title && <p>{book.title}</p>}
                  </div>
                  {([1, 2, 3] as VolumeStage[]).map((stage) => {
                    const unlocked = owned >= stage
                    return (
                      <button
                        type="button"
                        key={stage}
                        className={`collection-stage ${unlocked ? 'is-owned' : 'is-locked'}`}
                        disabled={!unlocked}
                        onClick={() => onOpenStage(book.id, stage)}
                        aria-label={unlocked ? `${videoTitle}、${VOLUME_LABELS[stage]}の学びのページを読む` : `${videoTitle}、${VOLUME_LABELS[stage]}は未獲得です`}
                      >
                        <span className="collection-stage-top"><span>{VOLUME_LABELS[stage]}</span><small>0{stage}</small></span>
                        <strong>{unlocked ? volumeTitle(book, stage) : 'まだ獲得していません'}</strong>
                        <small className="collection-stage-status">{unlocked ? '獲得済み・本文を開く' : '未獲得'}</small>
                        {unlocked ? <Check size={15} aria-hidden="true" /> : null}
                      </button>
                    )
                  })}
                  <div className="collection-progress" aria-label={`3段階中${owned}段階を獲得`}>
                    <span><b>{owned}</b><small>/ 3</small></span>
                    <div className="collection-progress-track" aria-hidden="true"><i style={{ width: `${owned / 3 * 100}%` }} /></div>
                    <small>{owned === 3 ? 'コンプリート' : owned === 0 ? '未獲得' : `あと${3 - owned}ページ`}</small>
                  </div>
                </article>
              )
            })}
          </div>
          {!filteredBooks.length && (
            <div className="collection-filter-empty">
              <p>この表示条件に一致する動画はありません。</p>
              <button type="button" onClick={() => setFilter('all')}>すべて表示に戻す</button>
            </div>
          )}
        </section>
      ) : (
        <section className="collection-empty">
          <Archive size={38} />
          <span className="collection-eyebrow">START YOUR COLLECTION</span>
          <h2>最初の学びのページを集めましょう</h2>
          <p>動画の学習を完了すると、初級ページがここに追加されます。</p>
          <button type="button" className="primary-button ink" onClick={onStartLearning}>動画で学びを始める<ArrowRight size={17} /></button>
        </section>
      )}
    </main>
  )
}

function Library({ books, genre, onGenreChange, onOpen, onStartLearning }: { books: Book[]; genre: GenreId; onGenreChange: (genre: GenreId) => void; onOpen: (id: string) => void; onStartLearning: () => void }) {
  const filtered = books.filter((book) => book.genre === genre).sort((a, b) => b.discoveredAt.localeCompare(a.discoveredAt))
  const pageCount = books.reduce((total, book) => total + acquiredStage(book), 0)
  return (
    <main className="library-screen screen" id="main-content">
      <section className="library-heading"><div><span className="chapter-label"><span /> LEARNING PAGES</span><h1 tabIndex={-1} data-screen-heading>学びのページ</h1><p>エコーの本に自動で加わったページを、四つの資産分類で見返せます。</p></div><div className="library-total"><strong>{pageCount}</strong><span>枚のページ<br /><b>{books.length}項目</b></span></div></section>
      <div className="asset-browser">
        <aside className="asset-navigation" aria-label="資産ごとの分類"><span className="asset-navigation-label">ASSET CLASSIFICATION</span><div className="asset-selector" role="group" aria-label="表示する資産を選択">{allGenres.map((id) => <button key={id} className={`asset-select-button genre-${id} ${genre === id ? 'active' : ''}`} aria-pressed={genre === id} onClick={() => onGenreChange(id)}><span className="asset-select-icon"><Sigil genre={id} size={23} /></span><span className="asset-select-copy"><b>{GENRES[id].label}</b><small>{GENRES[id].english}</small></span><span className="asset-select-count"><strong>{books.filter((book) => book.genre === id).length}</strong><small>項目</small></span></button>)}</div><p className="asset-navigation-note">分類は閲覧用です。日々の出題を分類で絞り込むことはありません。</p></aside>
        <section className="asset-content" key={genre} aria-label={`${GENRES[genre].label}の学び`}>
          <div className="asset-content-heading"><div><span className={`asset-english genre-${genre}`}>{GENRES[genre].english} ASSET</span><h2>{GENRES[genre].label}の学び</h2></div></div>
          {filtered.length ? <section className="asset-book-list" aria-live="polite">{filtered.map((book) => <button className={`asset-book-item genre-border-${book.genre}`} key={book.id} onClick={() => onOpen(book.id)}><div className="asset-item-cover"><BookCover genre={book.genre} title={book.title} shared /></div><div className="asset-item-main"><div className="asset-item-status"><span>{VOLUME_LABELS[acquiredStage(book) || 1]}まで獲得</span><span className="shared"><Check size={13} />本に反映済み</span></div><h3>{book.title}</h3><p>{book.summary}</p><div className="asset-item-meta"><span>初回獲得・{formatDate(book.discoveredAt)}</span><span>回答・{book.reflections.length > 0 ? `${book.reflections.length}件の気づき` : '履歴あり'}</span></div></div><span className="asset-item-action">内容をひらく<ArrowRight size={16} /></span></button>)}</section> : <div className="empty-library"><Archive size={34} /><h2>{GENRES[genre].label}のページはまだありません</h2><p>対象教材の初回学習を完了すると、初級ページが自動で加わります。</p><button className="secondary-button" onClick={onStartLearning}>動画で学びを始める</button></div>}
        </section>
      </div>
    </main>
  )
}

function Detail({ book, answers, onBack, onRead, onAppend, onReview, onDaily, onOpenAnswer }: {
  book: Book
  answers: AnswerRecord[]
  onBack: () => void
  onRead: () => void
  onAppend: (text: string) => void
  onReview: (originQuestionId?: string) => void
  onDaily: () => void
  onOpenAnswer: (answerId: string) => void
}) {
  const [reflection, setReflection] = useState('')
  const ownedStage = acquiredStage(book) || 1
  const review = reviewQuestionFor(book)
  const bookAnswers = answers.filter((answer) => answer.bookId === book.id).sort((a, b) => b.answeredAt.localeCompare(a.answeredAt))
  const submit = () => { if (!reflection.trim()) return; onAppend(reflection.trim()); setReflection('') }
  return (
    <main className="detail-screen screen" id="main-content">
      <button className="back-button" onClick={onBack}><ArrowLeft size={18} />学びのページにもどる</button>
      <div className="detail-layout">
        <aside className="detail-cover"><BookCover genre={book.genre} title={book.title} shared selected /><span>初回獲得・{formatDate(book.discoveredAt)}</span></aside>
        <article className="memory-sheet">
          <GenreTag genre={book.genre} /><h1 tabIndex={-1} data-screen-heading>{book.title}</h1><p className="detail-summary">{book.summary}</p>
          <ol className="book-stage-progress" aria-label="初級中級上級の獲得状況">{([1, 2, 3] as VolumeStage[]).map((stage) => <li key={stage} className={stage <= ownedStage ? 'is-acquired is-taught' : ''}><span>{stage <= ownedStage ? <Check size={14} /> : stage}</span><b>{VOLUME_LABELS[stage]}</b><small>{stage > ownedStage ? '未獲得' : '獲得・本に反映済み'}</small></li>)}</ol>
          <div className="detail-actions"><button className="primary-button ink" onClick={onRead}><BookOpen size={18} />獲得済みページを読む</button><button className="secondary-button" onClick={onDaily}><MessageCircleQuestion size={16} />日々の問いかけ</button></div>
          <section className="review-section"><div><span>REVIEW AND NEXT PAGE</span><h2>{review ? `${VOLUME_LABELS[ownedStage as VolumeStage]}から${VOLUME_LABELS[(ownedStage + 1) as VolumeStage]}へ` : '上級まで獲得しています'}</h2></div><p>{review ? `元動画をもう一度学習し、Q${review.number}に一回答えると${VOLUME_LABELS[(ownedStage + 1) as VolumeStage]}ページを獲得します。` : '再学習と振り返りは続けられます。上級ページが重複して発行されることはありません。'}正解・自己評価・実践完了・メモは獲得条件ではありません。</p><div className="review-source"><b>元動画・{book.videoTitle || '未設定'}</b>{book.videoUrl && <a href={book.videoUrl} target="_blank" rel="noreferrer">元動画を開く<ExternalLink size={14} /></a>}</div><button className="primary-button ink" onClick={() => onReview()}><RotateCcw size={17} />{review ? `再学習してQ${review.number}へ進む` : '元動画をもう一度学習する'}<ArrowRight size={17} /></button><small>日々の問いへの回答だけでは段階は上がりません。任意復習は日次二枠とは別に行えます。</small></section>
          <section className="answer-history"><h2><MessageCircleQuestion size={18} />質問の回答 <span>{bookAnswers.length}</span></h2>{bookAnswers.length ? <div>{bookAnswers.map((answer) => { const question = answer.questionSnapshot ?? questionFor(book, answer.questionId); return <article key={answer.id}><div><b>Q{answer.questionNumber}・{answer.purpose === 'review' ? '次の段階への復習' : '日々の問いかけ'}</b><time>{formatDate(answer.answeredAt)}</time></div>{question && <h3>{question.prompt}</h3>}<p>{answer.answer}</p><footer>{answer.selfRating && <span>旧自己評価・{answer.selfRating}/5</span>}{answer.ratingCode && <span>4段階・{answer.ratingCode}</span>}{answer.memo && <small>{answer.memo}</small>}</footer><button className="text-button light-ink" onClick={() => onOpenAnswer(answer.id)}>回答・評価・メモを確認<ArrowRight size={14} /></button></article>})}</div> : <p>まだ回答はありません。日々の問いかけや、次の段階への復習から答えられます。</p>}<button className="text-button light-ink" onClick={onDaily}>日々の問いかけをひらく<ArrowRight size={15} /></button></section>
          <section className="reflection-section"><h2><Feather size={18} />その後の気づき <span>{book.reflections.length}</span></h2>{book.reflections.length ? <div className="reflection-list">{book.reflections.slice().reverse().map((item) => <div key={item.id}><time>{formatDate(item.createdAt)}</time><p>{item.text}</p></div>)}</div> : <p className="no-reflection">思い出したことや試したことがあれば、あとから残せます。</p>}<label htmlFor="new-reflection">気づきを追記する <span>任意</span></label><textarea id="new-reflection" rows={3} value={reflection} onChange={(event) => setReflection(event.target.value)} maxLength={1000} /><div className="reflection-actions"><button className="secondary-button" disabled={!reflection.trim()} onClick={submit}><Plus size={16} />この学びに追記</button></div></section>
        </article>
      </div>
    </main>
  )
}

function ReviewLearning({ book, session, question, onComplete, onBack }: { book: Book; session: ReviewSession; question?: ReturnType<typeof reviewQuestionFor>; onComplete: () => void; onBack: () => void }) {
  const [ended, setEnded] = useState(Boolean(session.relearnedAt))
  const handleEnded = useCallback(() => setEnded(true), [])
  return (
    <main className="reading-screen screen review-learning-screen" id="main-content">
      <div className="reading-toolbar"><button className="back-button" onClick={onBack}><ArrowLeft size={18} />学びの詳細にもどる</button><span className="status-label">{VOLUME_LABELS[session.fromStage]}からの復習</span></div>
      <article className="paper-reader review-learning-reader">
        <span className="chapter-label"><span /> RELEARN THE ORIGINAL VIDEO</span>
        <h1 tabIndex={-1} data-screen-heading>元動画をもう一度学習する</h1>
        <p className="book-lead">{book.videoTitle || book.title}</p>
        {book.videoUrl ? <LearningVideo url={book.videoUrl} title={book.videoTitle || book.title} onEnded={handleEnded} onAction={onComplete} actionLabel={question ? `再学習を完了してQ${question.number}へ` : '再学習を記録する'} actionDisabled={false} note={ended ? '再学習を確認しました。' : '動画を最後まで再生しなくても、再学習を完了できます。'} /> : <p>元動画URLが未設定です。教材を読み返したあと、再学習の確認へ進めます。</p>}
        <div className="review-next-question"><span>{question ? `次の段階・${VOLUME_LABELS[session.targetStage ?? 3]}` : '上級獲得後の再学習'}</span><h2>{question ? `Q${question.number}に回答して、${VOLUME_LABELS[session.targetStage ?? 3]}ページを獲得` : '再学習を記録して、学びの詳細にもどる'}</h2>{question && <p>{question.prompt}</p>}</div>
      </article>
    </main>
  )
}

type ActiveQuestion = { bookId: string; questionId: string; purpose: QuestionPurpose; assignmentId?: string; reviewSessionId?: string; returnTo?: Screen }
type Props = {
  onExit: () => void
  onSoundOnChange?: (on: boolean) => void
  onTeachBook: (book: TeachingBookData) => void
  resumeBookId?: string | null
  initialScreen?: 'home' | 'manage' | 'collection'
  storyLearning?: boolean
  onStoryLearningComplete?: () => void
  storyTask?: 'first' | 'next'
}

export default function EchoArchiveApp({ onExit, onSoundOnChange, resumeBookId, initialScreen = 'home', storyLearning = false, onStoryLearningComplete, storyTask = 'first' }: Props) {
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
  const [screen, setScreen] = useState<Screen>(() => storyLearning ? 'reading' : resumeBookId ? 'detail' : initialScreen)
  const [readingStage, setReadingStage] = useState<VolumeStage>(1)
  const [readingReturnScreen, setReadingReturnScreen] = useState<'detail' | 'collection'>('detail')
  const [libraryGenre, setLibraryGenre] = useState<GenreId>('financial')
  const [activeBookId, setActiveBookId] = useState<string>(() => storyLearning ? INITIAL_LEARNING_BOOK_ID : resumeBookId ?? state.books[0]?.id ?? INITIAL_LEARNING_BOOK_ID)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [toast, setToast] = useState('')
  const [systemReduced, setSystemReduced] = useState(false)
  const [shellElement, setShellElement] = useState<HTMLDivElement | null>(null)
  const [activeQuestion, setActiveQuestion] = useState<ActiveQuestion | null>(null)
  const [activeAnswerId, setActiveAnswerId] = useState<string>()
  const [activeReviewSessionId, setActiveReviewSessionId] = useState<string>()
  const [storyAcquisition, setStoryAcquisition] = useState<Book | null>(null)
  const storySavingRef = useRef(false)
  const activeBook = storyLearning ? { ...storyBook, note: storyNote } : state.books.find((book) => book.id === activeBookId)
  const activeQuestionBook = activeQuestion ? state.books.find((book) => book.id === activeQuestion.bookId) : undefined
  const activeAnswer = activeAnswerId ? state.answers.find((answer) => answer.id === activeAnswerId) : undefined
  const activeLearningQuestion = activeQuestionBook && activeQuestion ? questionFor(activeQuestionBook, activeQuestion.questionId) ?? activeAnswer?.questionSnapshot : undefined
  const activeReviewSession = activeReviewSessionId ? state.reviewSessions.find((session) => session.id === activeReviewSessionId) : undefined
  const reduced = state.reducedMotion || systemReduced

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setSystemReduced(media.matches)
    update(); media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  useEffect(() => setSoundVolume(state.soundVolume), [state.soundVolume])
  useEffect(() => { onSoundOnChange?.(state.soundOn) }, [onSoundOnChange, state.soundOn])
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
  useEffect(() => {
    const sync = (event: StorageEvent) => { if (event.key === 'meguru-echo-archive-v1') setState(readArchiveState()) }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [setState])
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
    const timer = window.setTimeout(() => (shellElement?.querySelector('[data-screen-heading]') as HTMLElement | null)?.focus({ preventScroll: true }), 30)
    return () => window.clearTimeout(timer)
  }, [screen, activeBookId, shellElement])
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3600)
    return () => window.clearTimeout(timer)
  }, [toast])

  const navigate = (next: Screen) => setScreen(next)
  const openLibrary = () => navigate('library')
  const openBook = (id: string) => { const book = state.books.find((item) => item.id === id); if (book) setLibraryGenre(book.genre); setActiveBookId(id); navigate('detail') }
  const openStage = (id: string, stage: VolumeStage) => {
    const book = state.books.find((item) => item.id === id)
    if (!book || acquiredStage(book) < stage) return
    setLibraryGenre(book.genre)
    setActiveBookId(id)
    setReadingStage(stage)
    setReadingReturnScreen('collection')
    navigate('reading')
    sound('paper')
  }
  const startLearning = () => window.location.assign(siteUrl('video-learning/index.html'))
  const sound = (kind: Parameters<typeof playSound>[0]) => { if (state.soundOn) playSound(kind, state.soundVolume) }
  const toggleSound = () => { const next = !state.soundOn; setState((prev) => ({ ...prev, soundOn: next })); if (next) playSound('tap', state.soundVolume) }

  const updateBook = (id: string, patch: Partial<Book>) => setState((prev) => ({ ...prev, books: prev.books.map((book) => book.id === id ? { ...book, ...patch } : book) }))
  const appendReflection = (text: string) => {
    if (!activeBook) return
    setState((prev) => ({ ...prev, books: prev.books.map((book) => book.id === activeBook.id ? { ...book, reflections: [...book.reflections, { id: `reflection-${Date.now()}`, text, createdAt: new Date().toISOString() }] } : book) }))
    setToast('この学びに気づきを追記しました')
  }

  const startReview = (bookId: string, originQuestionId?: string) => {
    const latest = readArchiveState()
    const result = learningPages().beginReview(latest, bookId, new Date(), originQuestionId)
    if (!result.session) { setToast(result.error ?? '復習を開始できませんでした'); return }
    if (result.changed && !persistArchiveState(result.state)) { setToast('復習の開始を保存できませんでした。もう一度お試しください'); return }
    setState(result.state)
    setActiveBookId(bookId)
    setActiveReviewSessionId(result.session.id)
    setActiveAnswerId(undefined)
    navigate('review-learning')
  }

  const completeRelearning = () => {
    if (!activeReviewSession) return
    const latest = readArchiveState()
    const result = learningPages().markRelearned(latest, activeReviewSession.id)
    if (!result.session) { setToast(result.error ?? '再学習を保存できませんでした'); return }
    if (result.changed && !persistArchiveState(result.state)) { setToast('再学習を保存できませんでした。もう一度お試しください'); return }
    setState(result.state)
    const session = result.session
    const book = result.state.books.find((item) => item.id === session.bookId)
    const question = book && session.targetStage ? book.questions?.find((item) => item.number === session.fromStage + 3) : undefined
    if (book && question && session.targetStage) {
      setActiveQuestion({ bookId: book.id, questionId: question.id, purpose: 'review', reviewSessionId: session.id, returnTo: 'detail' })
      setActiveAnswerId(result.state.answers.find((answer) => answer.reviewSessionId === session.id)?.id)
      navigate('question')
    } else {
      setToast('再学習を記録しました。上級ページは重複して発行されません')
      navigate('detail')
    }
  }

  const openDailyAssignment = (assignmentId: string) => {
    const assignment = state.dailyAssignments.find((item) => item.id === assignmentId)
    if (!assignment) return
    setActiveBookId(assignment.bookId)
    setActiveQuestion({ bookId: assignment.bookId, questionId: assignment.questionId, purpose: 'daily', assignmentId, returnTo: 'daily' })
    setActiveAnswerId(state.answers.find((answer) => answer.assignmentId === assignmentId)?.id)
    navigate('question')
  }

  const openAnswerRecord = (answerId: string) => {
    const answer = state.answers.find((item) => item.id === answerId)
    if (!answer) return
    setActiveBookId(answer.bookId)
    setActiveQuestion({ bookId: answer.bookId, questionId: answer.questionId, purpose: answer.purpose, assignmentId: answer.assignmentId, reviewSessionId: answer.reviewSessionId, returnTo: 'detail' })
    setActiveAnswerId(answer.id)
    navigate('question')
  }

  const submitActiveAnswer = (answer: string) => {
    if (!activeQuestion) return ''
    const latest = readArchiveState()
    const result = learningPages().submitAnswer(latest, { ...activeQuestion, answer })
    if (!result.record) { setToast(result.error ?? '回答を保存できませんでした'); return '' }
    if (result.changed && !persistArchiveState(result.state)) { setToast('回答を保存できませんでした。入力内容を保持したまま、もう一度お試しください'); return '' }
    setState(result.state)
    setActiveAnswerId(result.record.id)
    setToast(result.earnedStage ? `回答を保存し、${VOLUME_LABELS[result.earnedStage]}ページがエコーの本に加わりました` : result.changed ? '回答を保存しました' : 'この回答はすでに保存されています')
    if (result.changed) sound('paper')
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
    setToast(publish ? `『${book.title}』を公開し、会員側へ反映しました` : `『${book.title || '無題の学び'}』の下書きを保存しました`)
    sound('paper')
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

  const renderScreen = () => {
    if (screen === 'collection') return <PageCollection books={state.books} onOpenStage={openStage} onStartLearning={startLearning} />
    if (screen === 'reading' && activeBook) return <Reading key={`${activeBook.id}-${storyLearning ? 1 : readingStage}`} book={activeBook} onClose={storyLearning ? onExit : () => navigate(readingReturnScreen)} onNote={storyLearning ? updateStoryNote : (note) => updateBook(activeBook.id, { note })} onReview={() => startReview(activeBook.id)} storyMode={storyLearning} onStoryComplete={completeStoryLearning} initialStage={storyLearning ? 1 : readingStage} closeLabel={storyLearning ? undefined : readingReturnScreen === 'collection' ? 'コレクションにもどる' : '学びの詳細にもどる'} />
    if (screen === 'library') return <Library books={state.books} genre={libraryGenre} onGenreChange={setLibraryGenre} onOpen={openBook} onStartLearning={startLearning} />
    if (screen === 'manage') return <BookManager catalogBooks={state.catalogBooks} ownedBooks={state.books} genre={libraryGenre} onGenreChange={setLibraryGenre} onSave={saveManagedBook} reduced={reduced} />
    if (screen === 'detail' && activeBook) return <Detail book={activeBook} answers={state.answers} onBack={openLibrary} onRead={() => { setReadingStage(1); setReadingReturnScreen('detail'); navigate('reading'); sound('paper') }} onAppend={appendReflection} onReview={(originQuestionId) => startReview(activeBook.id, originQuestionId)} onDaily={() => navigate('daily')} onOpenAnswer={openAnswerRecord} />
    if (screen === 'daily') return <DailyQuestions state={state} onAnswer={openDailyAssignment} onBack={() => navigate('home')} onLibrary={openLibrary} />
    if (screen === 'review-learning' && activeBook && activeReviewSession) {
      const reviewBook = activeReviewSession.fromStage === acquiredStage(activeBook) ? activeBook : { ...activeBook, acquiredStage: activeReviewSession.fromStage }
      const question = activeReviewSession.targetStage ? reviewQuestionFor(reviewBook) : undefined
      return <ReviewLearning book={activeBook} session={activeReviewSession} question={question} onComplete={completeRelearning} onBack={() => navigate('detail')} />
    }
    if (screen === 'question' && activeQuestion && activeQuestionBook && activeLearningQuestion) return <QuestionScreen key={`${activeQuestion.questionId}-${activeQuestion.purpose}-${activeQuestion.assignmentId ?? activeQuestion.reviewSessionId ?? activeAnswerId ?? 'new'}`} book={activeQuestionBook} question={activeLearningQuestion} purpose={activeQuestion.purpose} assignmentId={activeQuestion.assignmentId} savedAnswer={activeAnswer} onSubmit={submitActiveAnswer} onUpdate={updateActiveAnswer} onBack={() => navigate(activeQuestion.returnTo ?? (activeQuestion.purpose === 'review' ? 'detail' : 'daily'))} onReview={() => startReview(activeQuestion.bookId, activeQuestion.questionId)} backLabel={activeQuestion.returnTo === 'detail' ? '学びの詳細にもどる' : undefined} />
    return <Home state={state} onDaily={() => navigate('daily')} onLibrary={openLibrary} onStartLearning={startLearning} />
  }

  const quiet = ['collection', 'reading', 'detail', 'library', 'manage', 'daily', 'question', 'review-learning'].includes(screen)
  return (
    <div ref={setShellElement} className={`echo-archive-app app-shell screen-${screen} ${reduced ? 'reduced-motion' : ''} ${state.largeText ? 'large-text' : ''}`}>
      <a href="#main-content" className="skip-link">本文へ移動</a>
      <Atmosphere quiet={quiet} />
      {!storyLearning && <Header screen={screen} soundOn={state.soundOn} onSound={toggleSound} onHome={() => navigate('home')} onLibrary={openLibrary} onManage={() => navigate('manage')} onSettings={() => { setSettingsOpen(true); setConfirmReset(false) }} onExit={onExit} />}
      {renderScreen()}
      {storyAcquisition && (
        <StoryLearningAcquisition
          title={storyAcquisition.title}
          reduced={reduced}
          continueLabel={nextStoryTask ? 'シーン4の続きを再生する' : 'シーン3へ進む'}
          onContinue={() => onStoryLearningComplete?.()}
        />
      )}
      <div className="sr-only" aria-live="polite">{toast}</div>
      {toast && <div className="toast" role="status"><Check size={17} />{toast}<button onClick={() => setToast('')} aria-label="通知を閉じる"><X size={15} /></button></div>}

      <Dialog.Root open={settingsOpen} onOpenChange={setSettingsOpen}>
        <Dialog.Portal container={shellElement}>
          <Dialog.Overlay className="dialog-overlay" />
          <Dialog.Content className="settings-dialog" aria-describedby="settings-description">
            <Dialog.Title>体験設定</Dialog.Title><Dialog.Description id="settings-description">音・動き・文字の大きさを、この端末に保存します。</Dialog.Description>
            <Dialog.Close className="dialog-close" aria-label="設定を閉じる"><X size={20} /></Dialog.Close>
            <Toggle checked={state.soundOn} onChange={() => setState((prev) => ({ ...prev, soundOn: !prev.soundOn }))} label="音の演出" description="紙の音と操作の短い音を鳴らします" />
            <VolumeSetting value={state.soundVolume} soundOn={state.soundOn} onChange={(soundVolume) => setState((prev) => ({ ...prev, soundVolume }))} onPreview={() => sound('tap')} />
            <Toggle checked={state.reducedMotion} onChange={() => setState((prev) => ({ ...prev, reducedMotion: !prev.reducedMotion }))} label="動きを減らす" description="浮遊や画面の動きを短いフェードにします" />
            <Toggle checked={state.largeText} onChange={() => setState((prev) => ({ ...prev, largeText: !prev.largeText }))} label="本文を大きくする" description="学びのページと質問の本文を一段大きくします" />
            <div className="prototype-note"><b>保存について</b><p>獲得ページ・再学習・回答・自己評価・メモ・出題は、このブラウザ内にのみ保存されます。他の端末とは同期されず、ブラウザデータを消すと失われます。</p></div>
            <div className="reset-area">{confirmReset ? <><p>獲得・再学習・回答・追記・出題を初期状態にもどしますか？</p><div><button className="danger-button" onClick={() => { reset(); setActiveBookId(INITIAL_LEARNING_BOOK_ID); setActiveQuestion(null); setActiveAnswerId(undefined); navigate('home'); setSettingsOpen(false); setToast('学びの記録を初期化しました') }}>初期化する</button><button className="text-button light-ink" onClick={() => setConfirmReset(false)}>やめる</button></div></> : <button className="reset-button" onClick={() => setConfirmReset(true)}><RotateCcw size={16} />学びの記録をはじめからにする</button>}</div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  )
}
