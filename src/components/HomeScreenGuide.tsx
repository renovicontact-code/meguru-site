import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, RefObject } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Check, ChevronLeft, ChevronRight, Copy, Pause, Play, RotateCcw, X } from 'lucide-react'
import { AWAY } from '../home-guide/away'
import { filmLetters, loadFilm } from '../home-guide/load'
import type { FilmParts } from '../home-guide/load'
import { openScreen } from '../home-guide/screen'
import type { FilmScreen } from '../home-guide/screen'
import { plain, STEPS } from '../home-guide/steps'
import type { Step } from '../home-guide/steps'
import type { Film, FilmName } from '../home-guide/types'
import { homeScreenDevice, PHONE_FILMS } from '../lib/home-screen'
import type { Away, Phone } from '../lib/home-screen'
import { siteUrl } from '../lib/site-root'
import HomeScreenBars from './HomeScreenBars'
import { Phrases, Words } from './HomeScreenWords'
import './HomeScreenGuide.css'

// 「ホーム画面に追加する方法」：iPhone と Android のやり方を、短い動画で見せる画面。設定と、通知の案内からひらく。
// 動画（src/home-guide/film.ts）は「時刻を渡すと 1 枚描く」だけのもの。時計と字幕は src/home-guide/screen.ts、ボタンはここ。

/** 動画が届くのを待つ長さ（ms）。すぎたら、同じ手順を文章で見せる */
const WAIT = 5000
/** そのうち、文字の形だけを待つ長さ（ms） */
const LETTERS_WAIT = 1200

const PHONES: { id: Phone; name: string }[] = [{ id: 'iphone', name: 'iPhone' }, { id: 'android', name: 'Android' }]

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

function StepNumber({ step, number }: { step: Step; number: number }) {
  if (step.kind === 'title') return <img className="home-guide-number" src={siteUrl('apple-touch-icon.png')} alt="" />
  return <span className={`home-guide-number is-${step.kind}`}>{step.kind === 'done' ? <Check strokeWidth={3} /> : number}</span>
}

type PlayerProps = {
  name: FilmName
  film: Film | null
  /** はじめに見せる手順 */
  from: number
  reduced: boolean
  /** 終わりに、本物のボタンのほうを指す */
  real: boolean
}

function Player({ name, film, from, reduced, real }: PlayerProps) {
  const steps = STEPS[name]
  const last = steps.length - 1
  const [step, setStep] = useState(from)
  const [state, setState] = useState<'playing' | 'paused' | 'ended'>('playing')
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const captions = useRef<HTMLDivElement>(null)
  const screen = useRef<FilmScreen | null>(null)

  useLayoutEffect(() => {
    if (!film || !canvas.current || !stage.current || !captions.current) return
    const opened = openScreen({
      canvas: canvas.current, stage: stage.current, captions: captions.current, film, from, still: reduced,
      onStep: setStep, onEnd: () => setState('ended'),
    })
    screen.current = opened
    return () => { screen.current = null; opened.close() }
  }, [film, from, reduced])

  const go = (index: number) => {
    if (!screen.current || index < 0 || index > last) return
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
  return (
    <>
      <canvas ref={canvas} className="home-guide-canvas" aria-hidden="true" />
      <div ref={stage} className="home-guide-stage">{!film && <p className="home-guide-wait">読みこんでいます…</p>}</div>
      <div className="home-guide-foot">
        <div ref={captions} className="home-guide-captions" aria-hidden="true">
          {steps.map((item, index) => (
            <div key={index} className={`home-guide-caption${index === step ? ' is-now' : ''}`}>
              <StepNumber step={item} number={index} />
              <div>
                <p className="home-guide-say"><Words words={item.say} /></p>
                {item.note && <p className="home-guide-note"><Words words={item.note} /></p>}
              </div>
            </div>
          ))}
        </div>
        <p className="sr-only" aria-live="polite">{plain(steps[step].say)}</p>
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
      {real && <p className={`home-guide-real is-${name}${state === 'ended' || (reduced && step === last) ? ' is-shown' : ''}`}><span>本物のボタンは、この{atTop(name) ? '上' : '下'}です</span></p>}
    </>
  )
}

/** 動画が届かないとき：同じ手順を、文章で */
function PlainSteps({ name, onRetry }: { name: FilmName; onRetry: () => void }) {
  return (
    <div className="home-guide-sheet">
      <div className="home-guide-plain">
        <h3><Words words={STEPS[name][0].say} /></h3>
        <ol style={{ '--rows': Math.ceil((STEPS[name].length - 1) / 2) } as CSSProperties}>
          {STEPS[name].slice(1).map((step, index) => (
            <li key={index}>
              <StepNumber step={step} number={index + 1} />
              <div>
                <p className="home-guide-say"><Words words={step.say} /></p>
                {step.note && <p className="home-guide-note"><Words words={step.note} /></p>}
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div className="home-guide-sheet-actions">
        <p>動画を読みこめませんでした</p>
        <button type="button" className="home-guide-button is-main" onClick={onRetry}><RotateCcw />もう一度</button>
      </div>
    </div>
  )
}

/** アプリの中や、ほかのブラウザ：先に、いつものブラウザで開きなおす */
function AwayGuide({ phone, away, onFilm }: { phone: Phone; away: Away; onFilm: () => void }) {
  const { title, steps, notes, copy } = AWAY[phone][away]
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null)
  const address = siteUrl()
  const copyAddress = () => {
    // 古いアプリの中では、ないことがある
    void Promise.resolve(navigator.clipboard?.writeText(address) ?? Promise.reject()).then(() => setCopied('yes'), () => setCopied('no'))
  }
  return (
    <div className="home-guide-sheet">
      <div className="home-guide-plain">
        <h3><Phrases text={title} /></h3>
        <ol>
          {steps.map((words, index) => (
            <li key={index}>
              <span className="home-guide-number is-press">{index + 1}</span>
              <div><p className="home-guide-say"><Words words={words} /></p></div>
            </li>
          ))}
        </ol>
        {notes.map((note) => <p key={note} className="home-guide-note"><Phrases text={note} /></p>)}
      </div>
      <div className="home-guide-sheet-actions">
        {copy && <p className="home-guide-address-text">{address}</p>}
        {copy && <p role="status">{copied === 'yes' ? 'コピーしました' : copied === 'no' ? '上のアドレスを長押しして、コピーしてください' : ''}</p>}
        {copy && <button type="button" className="home-guide-button is-main" onClick={copyAddress}>{copied === 'yes' ? <Check /> : <Copy />}アドレスをコピー</button>}
        <button type="button" className="home-guide-button" onClick={onFilm}><Play />やり方の動画を見る</button>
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
  const filmOf = (phone: Phone) => chosen[phone] ?? (phone === device.phone && device.film ? device.film : PHONE_FILMS[phone][0])
  const [showing, setShowing] = useState({ phone: first, film: filmOf(first), from: 0 })
  const [page, setPage] = useState<'film' | 'bars' | 'away'>(device.away && first === device.phone ? 'away' : 'film')
  const { parts, late, retry } = useFilmParts(companion)
  const { phone, film: name, from } = showing
  const film = useMemo(() => parts?.createFilm(name, parts.pictures) ?? null, [parts, name])

  const turnTo = (next: Phone) => {
    if (next === phone && page !== 'bars') return
    setShowing({ phone: next, film: filmOf(next), from: 0 })
    setPage(device.away && next === device.phone ? 'away' : 'film')
  }
  const choose = (next: FilmName) => {
    chosen[phone] = next
    setShowing({ phone, film: next, from: 1 })
    setPage('film')
  }
  const shown = page === 'film' && late ? 'plain' : page
  // いま見ている端末で、そのボタンの場所がはっきりしているときだけ、終わりに本物のほうを指す
  const real = shown === 'film' && phone === device.phone && !device.away && (device.sure || chosen[phone] === name)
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
            {page !== 'away' && (
              <button type="button" className="home-guide-other" onClick={() => setPage(page === 'bars' ? 'film' : 'bars')}>
                {page === 'bars' ? <>動画に<br />もどる</> : <>ボタンが<br />ちがうとき</>}
              </button>
            )}
            <div className="home-guide-phones" role="group" aria-label="見たい端末">
              {PHONES.map((item) => <button key={item.id} type="button" aria-pressed={item.id === phone} onClick={() => turnTo(item.id)}>{item.name}</button>)}
            </div>
          </header>
          {page === 'bars' ? (
            <HomeScreenBars phone={phone} film={name} onChoose={choose} />
          ) : page === 'away' && device.away ? (
            <AwayGuide phone={phone} away={device.away} onFilm={() => setPage('film')} />
          ) : late ? (
            <PlainSteps name={name} onRetry={retry} />
          ) : (
            <Player key={name} name={name} film={film} from={from} reduced={reduced} real={real} />
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
