import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, RefObject } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Check, ChevronLeft, ChevronRight, Copy, Pause, Play, Pointer, RotateCcw, X } from 'lucide-react'
import { AWAY } from '../home-guide/away'
import type { AwayWords } from '../home-guide/away'
import { filmLetters, loadFilm } from '../home-guide/load'
import type { FilmParts } from '../home-guide/load'
import { openScreen } from '../home-guide/screen'
import type { FilmScreen } from '../home-guide/screen'
import { ADDED, briefOf, plain, stepsOf } from '../home-guide/steps'
import type { Step, Viewer, Word } from '../home-guide/steps'
import type { Film, FilmName } from '../home-guide/types'
import { homeGuideAddress } from '../hooks/use-home-guide'
import { homeScreenDevice } from '../lib/home-screen'
import type { Phone } from '../lib/home-screen'
import { siteUrl } from '../lib/site-root'
import { HomeScreenBars, HomeScreenHelp } from './HomeScreenBars'
import { Phrases, Words } from './HomeScreenWords'
import './HomeScreenGuide.css'

// 「ホーム画面に追加する方法」：iPhone と Android のやり方を、短い動画で見せる画面。設定と、通知の案内からひらく。
// 動画（src/home-guide/film.ts）は「時刻を渡すと 1 枚描く」だけのもの。時計と字幕は src/home-guide/screen.ts、ボタンはここ。

/** 動画が届くのを待つ長さ（ms）。すぎたら、同じ手順を文章で見せる */
const WAIT = 5000
/** そのうち、文字の形だけを待つ長さ（ms） */
const LETTERS_WAIT = 1200
/** 動画の絵を押した人に、見本だと伝える長さ（ms） */
const TOLD = 4000

/** はじめに押すボタンが、画面の上にあるか */
const atTop = (film: FilmName) => film.endsWith('-top')

/** 「ボタンがちがうとき」で選んだもの。ページを読みこみなおすまで覚えておく */
const chosen: Partial<Record<Phone, FilmName>> = {}

function useFilmParts(companion: string | null) {
  // 見ているあいだに相棒の絵が変わっても、動画は読みなおさない
  const [picture] = useState(companion)
  const [parts, setParts] = useState<FilmParts | null>(null)
  const [late, setLate] = useState(false)
  const [again, setAgain] = useState(0)
  useEffect(() => {
    let over = false
    const giveUp = () => { if (!over) setLate(true) }
    const timer = window.setTimeout(giveUp, WAIT)
    const letters = Promise.race([filmLetters(), new Promise((done) => window.setTimeout(done, LETTERS_WAIT))])
    Promise.all([loadFilm(picture, again), letters]).then(([found]) => {
      if (over) return
      window.clearTimeout(timer)
      setParts(found)
    }, giveUp)
    return () => { over = true; window.clearTimeout(timer) }
  }, [picture, again])
  const retry = () => {
    setLate(false)
    if (!parts) setAgain((count) => count + 1)
  }
  return { parts, late, retry }
}

function StepNumber({ kind, number }: { kind: Step['kind']; number: number }) {
  if (kind === 'title' || kind === 'open') return <img className="home-guide-number" src={siteUrl('apple-touch-icon.png')} alt="" />
  return <span className={`home-guide-number is-${kind}`}>{kind === 'done' ? <Check strokeWidth={3} /> : kind === 'self' ? <Pointer /> : number}</span>
}

/** 番号を付けた手順。文章だけで見せる画面が使う */
function Steps({ steps }: { steps: { kind: Step['kind']; say: Word[]; note?: Word[] }[] }) {
  return (
    <ol style={{ '--rows': Math.ceil(steps.length / 2) } as CSSProperties}>
      {steps.map(({ kind, say, note }, index) => (
        <li key={index}>
          <StepNumber kind={kind} number={index + 1} />
          <div>
            <p className="home-guide-say"><Words words={say} /></p>
            {note && <p className="home-guide-note"><Words words={note} /></p>}
          </div>
        </li>
      ))}
    </ol>
  )
}

type PlayerProps = {
  name: FilmName
  film: Film | null
  /** はじめに見せる手順 */
  from: number
  /** いま見えている手順 */
  step: number
  onStep: (step: number) => void
  reduced: boolean
  viewer: Viewer
  /** 終わりに、本物のボタンのほうを指す */
  real: boolean
  /** アプリの中などでは、そこから出る方法へ、もどれる */
  away: { words: AwayWords; open: () => void } | null
}

function Player({ name, film, from, step, onStep, reduced, viewer, real, away }: PlayerProps) {
  const steps = stepsOf(name, viewer)
  const last = steps.length - 1
  const [state, setState] = useState<'playing' | 'paused' | 'ended'>('playing')
  const [told, setTold] = useState(0)
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const captions = useRef<HTMLDivElement>(null)
  const screen = useRef<FilmScreen | null>(null)
  const follow = useEffectEvent(onStep)

  useLayoutEffect(() => {
    if (!film || !canvas.current || !stage.current || !captions.current) return
    const opened = openScreen({
      canvas: canvas.current, stage: stage.current, captions: captions.current, film, from, still: reduced,
      onStep: (next) => follow(next), onEnd: () => setState('ended'),
    })
    screen.current = opened
    return () => { screen.current = null; opened.close() }
  }, [film, from, reduced])
  useEffect(() => {
    if (!told) return
    const timer = window.setTimeout(() => setTold(0), TOLD)
    return () => window.clearTimeout(timer)
  }, [told])

  const go = (index: number) => {
    if (!screen.current || index < 0 || index > last) return
    setTold(0)
    setState('playing')
    screen.current.go(index)
  }
  const toggle = () => {
    if (!screen.current || reduced) return
    if (state === 'ended') { go(0); return }
    setState(state === 'playing' ? 'paused' : 'playing')
    screen.current[state === 'playing' ? 'pause' : 'play']()
  }
  const press = useEffectEvent((event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key === 'ArrowLeft') go(step - 1)
    else if (event.key === 'ArrowRight') go(step + 1)
    else if (event.key === ' ' && !(event.target instanceof HTMLButtonElement)) toggle()
    else return
    event.preventDefault()
  })
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => press(event)
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const [label, Icon] = state === 'ended' ? ['もう一度見る', RotateCcw] as const : state === 'paused' ? ['再生する', Play] as const : ['一時停止', Pause] as const
  const { say, note = [] } = steps[step], side = atTop(name) ? '上' : '下'
  return (
    <>
      <canvas ref={canvas} className="home-guide-canvas" aria-hidden="true" onClick={() => setTold(Date.now())} />
      <div ref={stage} className={`home-guide-stage${atTop(name) ? ' is-at-top' : ''}`}>
        {!film && <p className="home-guide-wait">読みこんでいます…</p>}
        {film && step === last && (away ? (
          <button type="button" className="home-guide-button is-main home-guide-leave" onClick={away.open}>{away.words.back}</button>
        ) : (
          <ol className="home-guide-list">
            {briefOf(steps).map((words, index) => <li key={index}><b>{index + 1}</b><span><Words words={words} /></span></li>)}
          </ol>
        ))}
        <p className={`home-guide-told${told ? ' is-shown' : ''}`} role="status">
          {told > 0 && <Phrases text={`これは見本です。${away ? plain(steps[last].say) : viewer.place === 'here' ? `本物のボタンは、画面の${side}です` : '押しても、何もおきません'}`} />}
        </p>
      </div>
      <div className="home-guide-foot">
        <div ref={captions} className="home-guide-captions" aria-hidden="true">
          {steps.map((item, index) => (
            <div key={index} className={`home-guide-caption${index === step ? ' is-now' : ''}`}>
              <StepNumber kind={item.kind} number={index} />
              <div>
                <p className="home-guide-say"><Words words={item.say} /></p>
                {item.note && <p className="home-guide-note"><Words words={item.note} /></p>}
              </div>
            </div>
          ))}
        </div>
        <p className="sr-only" aria-live="polite">{plain([...say, '。', ...note])}</p>
        <p className="home-guide-upright">縦に持つと、動画と同じ向きになります</p>
        <div className="home-guide-controls">
          <button type="button" className="home-guide-turn" aria-label="前の手順へ" aria-disabled={!film || step === 0} onClick={() => go(step - 1)}><ChevronLeft /></button>
          <div className="home-guide-dots" role="group" aria-label="手順">
            {steps.map((item, index) => (
              <button key={index} type="button" aria-label={plain(item.say)} aria-current={index === step ? 'step' : undefined} aria-disabled={!film} onClick={() => go(index)}><i /></button>
            ))}
          </div>
          <button type="button" className="home-guide-turn" aria-label="次の手順へ" aria-disabled={!film || step === last} onClick={() => go(step + 1)}><ChevronRight /></button>
          {reduced
            ? <button type="button" className="home-guide-play is-next" aria-label={step === last ? 'はじめから見る' : undefined} aria-disabled={!film} onClick={() => go(step === last ? 0 : step + 1)}>{step === last ? <RotateCcw /> : '次へ'}</button>
            : <button type="button" className="home-guide-play" aria-label={label} aria-disabled={!film} onClick={toggle}><Icon /></button>}
        </div>
      </div>
      {real && <p className={`home-guide-real is-${name}${step === last ? ' is-shown' : ''}`}><span>本物は、このあたりです</span></p>}
    </>
  )
}

/** 動画が届かないとき：同じ手順を、文章で */
function PlainSteps({ name, viewer, onRetry }: { name: FilmName; viewer: Viewer; onRetry: () => void }) {
  const [title, ...steps] = stepsOf(name, viewer)
  return (
    <div className="home-guide-sheet">
      <div className="home-guide-plain">
        <h3><Words words={title.say} /></h3>
        {viewer.place !== 'here' && title.note && <p className="home-guide-note"><Words words={title.note} /></p>}
        <Steps steps={steps.flatMap(({ kind, say, note, brief = say }) => (kind === 'press' ? { kind, say, note } : kind === 'done' ? { kind, say: brief } : []))} />
      </div>
      <div className="home-guide-sheet-actions">
        <p>動画を読みこめませんでした</p>
        <button type="button" className="home-guide-button is-main" onClick={onRetry}><RotateCcw />もう一度</button>
      </div>
    </div>
  )
}

/** アプリの中や、ほかのブラウザ：先に、いつものブラウザで開きなおす */
function AwayGuide({ words: { title, steps, notes, copy }, onFilm }: { words: AwayWords; onFilm: () => void }) {
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null)
  const address = homeGuideAddress()
  const copyAddress = () => {
    // 古いアプリの中では、ないことがある
    void Promise.resolve(navigator.clipboard?.writeText(address) ?? Promise.reject()).then(() => setCopied('yes'), () => setCopied('no'))
  }
  return (
    <div className="home-guide-sheet">
      <div className="home-guide-plain">
        <h3><Phrases text={title} /></h3>
        <Steps steps={steps.map((say) => ({ kind: 'press', say }))} />
        {notes.map((note) => <p key={note} className="home-guide-note"><Phrases text={note} /></p>)}
      </div>
      <div className="home-guide-sheet-actions">
        {copy && <p className="home-guide-address-text">{address}</p>}
        {copy && <p role="status">{copied === 'yes' ? 'コピーしました' : copied === 'no' ? '上のアドレスを長押しして、コピーしてください' : ''}</p>}
        {copy && <button type="button" className="home-guide-button is-main" onClick={copyAddress}>{copied === 'yes' ? <Check /> : <Copy />}アドレスをコピー</button>}
        <button type="button" className="home-guide-button is-quiet" onClick={onFilm}><Play />ブラウザで開いたあとの動画</button>
      </div>
    </div>
  )
}

/** Android で、ほんとうに追加できたとき */
function Added() {
  return (
    <div className="home-guide-sheet">
      <div className="home-guide-plain is-added">
        <h3><img className="home-guide-number" src={siteUrl('apple-touch-icon.png')} alt="" /><Words words={ADDED.title} /></h3>
        <Steps steps={ADDED.steps} />
      </div>
    </div>
  )
}

type Props = {
  /** どちらの端末のやり方か */
  phone: Phone
  /** トップページに見えている、いまの相棒の絵 */
  companion: string | null
  reduced: boolean
  /** ひらいたボタン。閉じたら、ここへ戻る */
  opener: RefObject<HTMLElement | null>
  onClose: () => void
}

export default function HomeScreenGuide({ phone: first, companion, reduced, opener, onClose }: Props) {
  const [device] = useState(homeScreenDevice)
  const filmOf = (phone: Phone) => chosen[phone] ?? (phone === device.phone && device.film ? device.film : device.films[phone][0])
  /** その端末を選んだとき、はじめに見せる画面。アプリの中では、先に、そこから出る方法 */
  const startOf = (phone: Phone) => (device.away && phone === device.phone ? 'away' : 'film')
  const [showing, setShowing] = useState({ phone: first, film: filmOf(first), from: 0 })
  const [step, setStep] = useState(0)
  const show = (phone: Phone, film: FilmName, from: number) => {
    setShowing({ phone, film, from })
    setStep(from)
  }
  const [page, setPage] = useState<'film' | 'bars' | 'help' | 'away' | 'added'>(startOf(first))
  const { parts, late, retry } = useFilmParts(companion)
  const { phone, film: name, from } = showing
  const film = useMemo(() => parts?.createFilm(name, parts.pictures) ?? null, [parts, name])

  const own = phone === device.phone, away = own && device.away ? AWAY[phone][device.away] : null
  const viewer: Viewer = { place: away ? 'away' : own && !device.fromIcon ? 'here' : 'elsewhere', app: away?.app, ipad: own && device.ipad && name === 'iphone-share-top' }
  const turnTo = (next: Phone) => {
    const start = startOf(next)
    if (next === phone && page === start) return
    if (next !== phone) show(next, filmOf(next), 0)
    setPage(start)
  }
  const choose = (next: FilmName) => {
    chosen[phone] = next
    show(phone, next, 1)
    setPage('film')
  }
  useEffect(() => {
    if (device.phone !== 'android') return
    const onAdded = () => setPage('added')
    window.addEventListener('appinstalled', onAdded)
    return () => window.removeEventListener('appinstalled', onAdded)
  }, [device])

  // うしろの画面を描かせない（HomeScreenGuide.css）
  useLayoutEffect(() => {
    document.body.classList.add('has-home-guide')
    return () => document.body.classList.remove('has-home-guide')
  }, [])

  const shown = page === 'film' && late ? 'plain' : page
  // そのボタンの場所がはっきりしているときだけ、終わりに、本物のほうを指す
  const real = shown === 'film' && viewer.place === 'here' && (device.sure || chosen[phone] === name)
  const aside = page === 'bars' || page === 'help' ? { label: ['動画に', 'もどる'], open: () => setPage('film') }
    : page !== 'film' ? null
      : away ? { label: away.back, open: () => setPage('away') }
        // もどったら、いまの手順からつづける
        : { label: ['ボタンが', 'ちがうとき'], open: () => { show(phone, name, step); setPage('bars') } }
  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) onClose() }}>
      <Dialog.Portal>
        {/* 見た目はない。これがないと、うしろの窓（設定など）がスクロールを止めたままになり、文字を大きくしている人が、長い文章を動かせない */}
        <Dialog.Overlay />
        <Dialog.Content
          className={`home-guide is-${shown}${real ? ` has-real${atTop(name) ? ' is-at-top' : ''}` : ''}`}
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => { event.preventDefault(); if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true }) }}
          onCloseAutoFocus={(event) => { event.preventDefault(); opener.current?.focus({ preventScroll: true }) }}
        >
          <Dialog.Title className="sr-only">ホーム画面に追加する方法</Dialog.Title>
          <header className="home-guide-top">
            <Dialog.Close asChild><button type="button" className="home-guide-close" aria-label="閉じる"><X /></button></Dialog.Close>
            {aside && <button type="button" className="home-guide-other" onClick={aside.open}>{aside.label[0]}<br />{aside.label[1]}</button>}
            <div className="home-guide-phones" role="group" aria-label="見たい端末">
              {([['iphone', device.ipad ? 'iPad' : 'iPhone'], ['android', 'Android']] as const).map(([id, label]) => (
                <button key={id} type="button" aria-pressed={id === phone} onClick={() => turnTo(id)}>{label}</button>
              ))}
            </div>
          </header>
          {page === 'bars' ? (
            <HomeScreenBars films={device.films[phone]} film={name} onChoose={choose} onHelp={() => setPage('help')} />
          ) : page === 'help' ? (
            <HomeScreenHelp phone={phone} />
          ) : page === 'added' ? (
            <Added />
          ) : page === 'away' && away ? (
            <AwayGuide words={away} onFilm={() => setPage('film')} />
          ) : late ? (
            <PlainSteps name={name} viewer={viewer} onRetry={retry} />
          ) : (
            <Player
              key={name} name={name} film={film} from={from} step={step} onStep={setStep} reduced={reduced} viewer={viewer} real={real}
              away={away && { words: away, open: () => setPage('away') }}
            />
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
