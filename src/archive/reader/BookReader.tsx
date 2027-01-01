import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type Ref } from 'react'
import { ALargeSmall, ArrowLeft, CloudFog, LayoutList, MessageCircleQuestion, PenLine, TableOfContents, X } from 'lucide-react'
import { joinedOn } from '@/lib/account'
import { CHOSEN_BOOK_EDGES, DRAGON_WORN_BOOK_EDGE } from '@/lib/chosen-book-edges'
import { useEchoBook } from '@/lib/echo-book'
import { loadSalonProfile } from '@/lib/salon-profile'
import type { AppState, VolumeStage } from '../types'
import WornPagesNotice from '../WornPagesNotice'
import { useWornPages } from '../wornPages'
import { playPageTurn, preloadPageTurn } from '../lib/sound'
import { bringBook } from './bookArrival'
import BookBar, { type BarItem } from './BookBar'
import BookBinding from './BookBinding'
import { mineSection, type BookPlace } from './bookTypes'
import { PageTurner, type PageTurnerHandle, type TurnSound } from './pageTurn'
import Phrases from './Phrases'
import { rememberPlace, themeOf } from './readingPlace'
import { fitBook } from './turnFit'
import { useBookPages } from './useBookPages'
import { useWornPaper } from './wornPaper'
import WritingSheet from './WritingSheet'
import './book-reader.css'

// 一冊の学びの書を読む画面：めくれる本（pageTurn.tsx）に、会員のページ（useBookPages.tsx）を綴じ、下に帯（BookBar.tsx）を置く。
//
// 学びの書は、本の姿になったエコー。立体の本をひらく演出（BookOpeningIntro.tsx）のひらいた本が、そのままこの本になる（bookArrival.ts）。
// ほかの画面（一覧・記録・日々の問いかけなど）をひらいているあいだも、本はひらいたまま、かくしておく：戻ると、同じページがある。

/** ページをめくり終えてから、読んでいた場所を残すまで（ms） */
const KEEP_AFTER = 800
/** 横にしたスマートフォンや、とても低い窓：帯の場所をとらず、本の上に重ねて、読みはじめたらかくす（book-reader.css の同じ条件と合わせる） */
const LOW = '(max-height: 500px) and (min-width: 600px), (max-height: 430px) and (orientation: landscape)'
/** 横にしたスマートフォンで、はじめに帯を見せておく長さ（ms） */
const LOW_BARS = 3400
const CALL_BACK = 'まん中を押すと、ボタンがもどります'
/** 本が着いてから、めくる紙の絵を用意しはじめるまで（ms）。浮かびあがる文字や、薄れていく演出が、引っかからないように */
const PREPARE_AFTER = 480
/** ほかの画面へ移ってから、めくる紙の絵を手放すまで（ms） */
const PUT_AWAY = 8000
/** 文字の大きさを変えるとき、刷ってある字がうすれる長さ（ms） */
const REPRINT = 130
/** 見開き（一枚ずつなら、ページ）がこれより離れたところへ飛んだら、もどるボタンを出す */
const LEAP = 2
/** もどるボタンを出しておく長さ（ms） */
const BEHIND = 7000
/** 帯がかくれたときの一言を出しておく長さ（ms） */
const TIP = 3600
/** 帯のもどしかたを、この端末で一度伝えたか（会員の記録ではないので、ほかの端末へは送らない） */
const TOLD_KEY = 'meguru-book-hint-v1'

/** 最初の竜の本の、表紙の革の色（12 冊の本の色は chosen-book-edges.ts） */
const DRAGON_COVER = 'linear-gradient(90deg, #eab7c6 30%, #d495ab 70%, #b97d96)'

export type BookReaderHandle = {
  /** その場所をひらく。本が見えていれば紙をめくって移り、見えていなければ、そこをひらいておく */
  open: (place: BookPlace) => void
  /** いま読んでいる場所 */
  place: () => BookPlace
}

type Props = {
  state: AppState
  reduced: boolean
  /** 中級・上級が解放されているか */
  stagesOpen: boolean
  /** この画面が出ているか */
  shown: boolean
  /** 本をひらく演出が、まだ上にあるか */
  waiting: boolean
  /** 設定や案内の窓が、上に出ているか（指やキーでは、めくらない） */
  covered: boolean
  /** 案内のあいだ（読んでいた場所を、まだ残さない） */
  guided: boolean
  /** はじめにひらく場所 */
  start: BookPlace
  /** 前にひらいたとき、最後に読んでいた場所（しおりひもをはさむ）。はじめてひらいたときは null */
  last: BookPlace | null
  /** 窓を出すところ */
  container: HTMLElement | null
  handle: Ref<BookReaderHandle>
  /** 演出の本が、読む本になり終えた */
  onArrived: () => void
  /** 目次・つまみ・つめで、離れたページへ移る。「戻る」でもどるところを返す（つづけて飛んだときは、はじめのところ） */
  onJump: (from: BookPlace, to: BookPlace) => BookPlace
  /** 飛ぶ前に読んでいたところへ、もどる */
  onUndo: (place: BookPlace) => void
  /** 読んでいる場所が落ちついた */
  onRest: (place: BookPlace) => void
  /** 帯と見出しをかくした・出した */
  onBare: (bare: boolean) => void
  /** 本の上に、書きこむ紙を出した（ブラウザの「戻る」では、まず close で紙だけを閉じる）・閉じた */
  onCover: (close: () => void) => void
  onUncover: () => void
  onQuiz: (bookId: string, stage: VolumeStage) => void
  onList: () => void
  onLearn: () => void
  onDaily: () => void
  onLargeText: () => void
  onNote: (bookId: string, note: string) => void
  onReflect: (bookId: string, text: string) => void
  onNotice: (text: string) => void
}

function useMedia(query: string): boolean {
  const list = useMemo(() => window.matchMedia(query), [query])
  const listen = useCallback((told: () => void) => { list.addEventListener('change', told); return () => list.removeEventListener('change', told) }, [list])
  return useSyncExternalStore(listen, () => list.matches)
}

/** はじめてのときだけ true */
function firstTime(key: string): boolean {
  try {
    if (localStorage.getItem(key) !== null) return false
    localStorage.setItem(key, '1')
    return true
  } catch { return false }
}

export default function BookReader(props: Props) {
  const { state, reduced, stagesOpen, shown, waiting, covered, guided, start, last, container, handle } = props
  const calls = useRef(props)
  useLayoutEffect(() => { calls.current = props })
  const [place, setPlace] = useState(start)
  /** waiting … 演出の下で待っている。coming … 演出の本といっしょに近づいている（白い紙）。printing … 文字が浮かんでくる。ready … 読める */
  const [phase, setPhase] = useState<'waiting' | 'coming' | 'printing' | 'ready'>(waiting ? 'waiting' : 'ready')
  /** 書きこむ紙を出しているテーマ（出していなければ null）。紙を出しているあいだに本が動いても、ひらいたときのテーマのまま */
  const [writing, setWriting] = useState<readonly string[] | null>(null)
  /** 書きこむ紙を閉じてからひらく、「わたしの書きこみ」のテーマ */
  const asked = useRef<string | null>(null)
  /** 帯と見出しをかくして、本だけにしているか（ほかの画面から戻ったときは、また出しておく） */
  const [bare, setBare] = useState(false)
  /** 帯を、会員が自分で出した（使っている） */
  const [called, setCalled] = useState(false)
  const [away, setAway] = useState(!shown)
  if (away === shown) { setAway(!shown); setBare(false); setCalled(false); setWriting(null) }
  /** 離れたページへ飛んだあと、しばらく出しておく、もどるボタンの行き先 */
  const [behind, setBehind] = useState<BookPlace | null>(null)
  /** 帯がかくれたときの、もどしかたの一言（はじめてのときだけ） */
  const [tip, setTip] = useState({ text: '', over: true })
  /** めくる紙の絵を、持っていてよいか。立体の本と演出の絵が片づいてから用意し、ほかの画面をしばらく見ているあいだは手放す
      （iPhone で、いちどに持つ絵が多すぎて、ほかの絵が消えないように） */
  const [painting, setPainting] = useState(false)
  useEffect(() => {
    if (phase !== 'ready') return
    const timer = window.setTimeout(() => setPainting(!away), away ? PUT_AWAY : PREPARE_AFTER)
    return () => window.clearTimeout(timer)
  }, [phase, away])
  /** はじめてひらいた人への、めくりかたの一言（めくりはじめるまで） */
  const [novice] = useState(last === null && !guided)
  const [turned, setTurned] = useState(false)
  /** 紙が向かっているページ（めくれているあいだ、帯はもう、そこを指す） */
  const [bound, setBound] = useState<number | null>(null)
  const [fading, setFading] = useState(false)
  const { wear } = useWornPages()
  const [fogOpen, setFogOpen] = useState(wear !== 'intact')
  // 傷みぐあいが変わったら（ほかの画面で、エコーにページを与えたあとなど）、説明を出しなおす。もとの姿に戻っていれば、しまう
  const [knownWear, setKnownWear] = useState(wear)
  if (knownWear !== wear) { setKnownWear(wear); setFogOpen(wear !== 'intact') }
  const low = useMedia(LOW)
  const touch = useMedia('(pointer: coarse)')
  const reading = shown && phase === 'ready'

  // ---------- 本の大きさ ----------

  const headingRef = useRef<HTMLHeadingElement>(null)
  const roomRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const turner = useRef<PageTurnerHandle>(null)
  const [room, setRoom] = useState({ width: 0, height: 0 })
  // 書きこむ紙を出しているあいだは、キーボードで画面が低くなっても、本を組みなおさない（幅が変わったときは、向きを変えたとき）
  const measure = useCallback((held: boolean) => {
    const { clientWidth: width = 0, clientHeight: height = 0 } = roomRef.current ?? {}
    if (width && height) setRoom((now) => (now.width === width && (now.height === height || held) ? now : { width, height }))
  }, [])
  useLayoutEffect(() => {
    if (!roomRef.current) return
    measure(writing !== null)
    const watch = new ResizeObserver(() => measure(writing !== null))
    watch.observe(roomRef.current)
    return () => watch.disconnect()
  }, [measure, writing])
  const fit = useMemo(() => fitBook(room.width, room.height), [room])

  // ---------- 本の中身 ----------

  const echoBook = useEchoBook()
  const imprint = useMemo(() => ({ author: loadSalonProfile().displayName, joined: joinedOn(), bookName: echoBook.chosen ? echoBook.name : null }), [echoBook])
  const cover = echoBook.id === 'dragon' && wear === 'intact' ? DRAGON_COVER
    : (echoBook.id === 'dragon' ? DRAGON_WORN_BOOK_EDGE : CHOSEN_BOOK_EDGES[echoBook.id]?.[wear === 'intact' ? 'intact' : 'worn'])?.replace(/#\w+, /, '')
  // 書いているあいだは、本のページを変えない（紙を閉じたときに、まとめて刷る）
  const { books, catalogBooks, answers, largeText } = state
  const [printed, setPrinted] = useState({ books, catalogBooks, answers })
  if (!writing && (printed.books !== books || printed.catalogBooks !== catalogBooks || printed.answers !== answers)) setPrinted({ books, catalogBooks, answers })

  const goal = useRef<BookPlace | null>(null)
  const pages = useBookPages({
    ...printed, imprint, stagesOpen, largeText, touch, place, pageWidth: fit.pageWidth, pageHeight: fit.pageHeight, spread: fit.spread, hurry: shown && !waiting,
    actions: { onGo: (to) => jump(to), onQuiz: (id, stage) => props.onQuiz(id, stage), onList: props.onList, onLearn: props.onLearn },
  })
  // refitting … 大きな本を、新しい大きさに組みなおしているあいだは、前の大きさのままの本を見せない
  const { layout, typeset, refitting } = pages
  const spread = typeset?.spread ?? fit.spread

  // 傷んだ本：紙の絵がそろってから、本を出す（すぐにそろわなければ、絵のない紙で出す。見えているあいだは、取りかえない）
  const level = wear === 'intact' ? 0 : wear === 'worn' ? 1 : 2
  const [out, setOut] = useState(false)
  const { worn, soon } = useWornPaper(level, !shown || waiting || !out)
  if (!out && layout && !soon) setOut(true)

  // ---------- 場所を移る ----------

  /** 紙が動いているか */
  const inAir = useRef(false)
  /** そのページのある見開き（一枚ずつなら、そのページ）の番号 */
  const openingOf = (index: number) => (spread ? (index + 1) >> 1 : index)
  /** 向かっていたのは、そこか（途中のページで、いったん落ちつくことがある） */
  const isGoal = (index: number) => goal.current !== null && openingOf(pages.locate(goal.current)) === openingOf(index)
  /** animate … 紙をめくって移る。もうひらいているページなら、めくらない（離れたページへ向かっているとちゅうなら、呼びもどす） */
  const travel = (to: BookPlace, animate: boolean) => {
    if (!animate || !layout || (!inAir.current && pages.placeAt(pages.index, to) === to)) { goal.current = null; setPlace(to); return }
    goal.current = to
    setBound(pages.locate(to))
    turner.current?.leafTo(pages.locate(to))
  }
  const jump = (to: BookPlace) => {
    const at = pages.locate(to)
    // もうひらいているページへなら、「戻る」の行き先を増やさない
    if (guided || at < opened[0] || at > opened[1]) {
      // 前に飛んだ紙が、まだめくれているとちゅうなら、向かっていたところから飛んだことにする
      const from = props.onJump(goal.current ?? place, to)
      setBehind(!guided && Math.abs(openingOf(at) - openingOf(pages.locate(from))) > LEAP ? from : null)
    }
    travel(to, true)
  }
  useImperativeHandle(handle, () => ({ open: (to) => { setBehind(null); travel(to, reading) }, place: () => goal.current ?? place }))
  // 書いた言葉が刷られてから、そのページへ
  const jumpNow = useRef(jump)
  useLayoutEffect(() => { jumpNow.current = jump })
  useEffect(() => {
    if (writing || !asked.current) return
    jumpNow.current({ section: mineSection(asked.current), offset: 0 })
    asked.current = null
  }, [writing])
  /** 帯をかくす。はじめてのときは、もどしかたを一言そえる */
  const hideBars = (how: string) => { setBare(true); if (firstTime(TOLD_KEY)) setTip({ text: how, over: false }) }
  const onIndex = (index: number) => {
    const wanted = goal.current
    const there = isGoal(index)
    if (there) goal.current = null
    if (!inAir.current) setBound(null)
    if (!wanted) setBehind(null)
    setPlace((now) => pages.placeAt(index, there && wanted ? wanted : now))
    setFogOpen(false)
    if (low && !guided && !bare) hideBars(CALL_BACK)
    // 押したボタンのあるページがめくれて、選んでいるところがなくなったら、本を選んでおく（キーと読み上げが、本の中にいられるように）
    window.setTimeout(() => { if (document.activeElement === document.body) stageRef.current?.querySelector<HTMLElement>('.page-turner')?.focus({ preventScroll: true }) }, 60)
  }

  const onBusy = (busy: boolean) => {
    inAir.current = busy
    if (busy) { setTurned(true); return }
    setBound(null)
    // このすぐあとに、着いたところの知らせ（onIndex）か、つづきの一枚が来る。どちらでもなければ、もう向かっていない
    queueMicrotask(() => { if (!inAir.current) goal.current = null })
  }

  // ---------- 演出の本から ----------

  useLayoutEffect(() => {
    if (waiting || !stageRef.current) return
    const arrive = () => { setPhase('ready'); calls.current.onArrived() }
    const stop = phase === 'waiting' && bringBook(stageRef.current, { onPrint: () => setPhase('printing'), onDone: arrive })
    if (stop) { setPhase('coming'); return stop }
    arrive()
    // 演出が薄れはじめたときに、一度だけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting])

  // 演出のあいだは選べなかった見出しを、読めるようになったら選ぶ（キーと読み上げが、本から始められるように）
  useEffect(() => { if (phase === 'ready' && document.activeElement === document.body) headingRef.current?.focus({ preventScroll: true }) }, [phase])

  // ---------- 読んでいた場所を残す ----------

  const placeNow = useRef(place)
  useLayoutEffect(() => { placeNow.current = place })
  const keeping = reading && !guided
  // 紙がめくれているとちゅうなら、向かっている先を残す（前の場所を、もう移った先の履歴に書いてしまわないように）
  const keep = useCallback(() => { const at = goal.current ?? placeNow.current; rememberPlace(at); calls.current.onRest(at) }, [])
  useEffect(() => { if (reading && guided) calls.current.onRest(place) }, [reading, guided, place])
  useEffect(() => {
    if (!keeping) return
    const timer = window.setTimeout(keep, KEEP_AFTER)
    return () => window.clearTimeout(timer)
  }, [keeping, place, keep])
  useEffect(() => {
    if (!keeping) return
    const hidden = () => { if (document.hidden) keep() }
    // 記録を送るところ（account-sync.js）も同じ合図で動くので、先に残す
    window.addEventListener('pagehide', keep, true)
    window.addEventListener('visibilitychange', hidden, true)
    return () => { keep(); window.removeEventListener('pagehide', keep, true); window.removeEventListener('visibilitychange', hidden, true) }
  }, [keeping, keep])

  // ほかの画面へ移るときは、めくれているとちゅうの紙を、その場で落ちつかせる
  useEffect(() => { if (!shown) turner.current?.settle() }, [shown])

  // ---------- 音 ----------

  const { soundOn, soundVolume } = state
  useEffect(() => { if (soundOn) preloadPageTurn() }, [soundOn, reading])
  const onSound = (kind: TurnSound, strength: number, ms: number) => { if (soundOn) playPageTurn(kind, strength, ms, soundVolume) }

  // ---------- 帯 ----------

  // 横にしたスマートフォンでは、帯がページの上に重なるので、はじめに少し見せたら、ひとりでにかくす（押して出した帯は、そのまま）
  const passing = low && reading && !bare && !called && !guided && !fogOpen && !writing && !covered
  const hide = useRef(hideBars)
  useLayoutEffect(() => { hide.current = (how) => { if (novice && !turned) setBare(true); else hideBars(how) } })
  useEffect(() => {
    if (!passing) return
    const timer = window.setTimeout(() => hide.current(CALL_BACK), LOW_BARS)
    return () => window.clearTimeout(timer)
  }, [passing])
  const hidden = bare && reading && !writing
  useEffect(() => { calls.current.onBare(hidden) }, [hidden])
  // かくれた帯は、Esc でも出せる
  useEffect(() => {
    if (!hidden) return
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape' && !event.defaultPrevented) { setBare(false); setCalled(true) } }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [hidden])
  useEffect(() => {
    if (tip.over) return
    const timer = window.setTimeout(() => setTip((now) => ({ ...now, over: true })), TIP)
    return () => window.clearTimeout(timer)
  }, [tip])
  const onMiddle = (mouse: boolean) => {
    if (fogOpen) { setFogOpen(false); return }
    setCalled(true)
    // マウスでは、本を押しただけで見出しや帯が消えると、どこへ行ったか分からない。かくれているときに、出すだけにする
    if (bare || (mouse && !low)) { setBare(false); setTip((now) => ({ ...now, over: true })) } else hideBars('まん中をもう一度押すと、もどります')
  }
  const total = layout?.pages.length ?? 0
  const opened = useMemo<[number, number]>(() => {
    const at = Math.min(bound ?? pages.index, Math.max(0, total - 1))
    if (!spread) return [at, at]
    const left = at % 2 ? at : at - 1
    return [Math.max(0, left), Math.min(total - 1, left + 1)]
  }, [bound, pages.index, spread, total])
  const themes = useMemo(() => {
    const ids = [opened[0], opened[1]].map((at) => layout?.pages[at] && themeOf({ section: layout.pages[at].section, offset: 0 }).theme)
    return books.filter((book) => ids.includes(book.id)).sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
  }, [opened, layout, books])
  const ribbon = last && last.section !== 'title' && layout ? pages.locate(last) : null
  // 飛んだ先に着いてから、しばらく。ふつうにめくりはじめたら、しまう
  const returning = behind !== null && layout !== null && reading && bound === null && !covered && !writing ? behind : null
  useEffect(() => {
    if (!returning) return
    const timer = window.setTimeout(() => setBehind(null), BEHIND)
    return () => window.clearTimeout(timer)
  }, [returning])
  const head = (room.height - fit.pageHeight) / 2
  const backAt = { '--br-over': `${head + 1}px`, '--br-under': `${head + fit.pageHeight}px`, '--br-text': `${spread ? room.width / 2 - fit.pageWidth + (typeset?.text.outer ?? 0) : (room.width - fit.pageWidth) / 2 - fit.rim.lean + (typeset?.text.inner ?? 0)}px` } as CSSProperties
  const openSheet = () => {
    turner.current?.settle()
    setWriting(themes.map((book) => book.id))
    props.onCover(() => setWriting(null))
  }
  const closeSheet = () => { setWriting(null); props.onUncover() }
  const toggleLarge = () => {
    if (fading) return
    if (reduced) { props.onLargeText(); return }
    setFading(true)
    window.setTimeout(() => { calls.current.onLargeText(); window.setTimeout(() => setFading(false), 60) }, REPRINT)
  }
  const items: BarItem[] = [
    { id: 'contents', icon: <TableOfContents aria-hidden="true" />, label: '目次', name: '目次をひらく', sound: 'none', onPress: () => jump({ section: 'contents', offset: 0 }) },
    { id: 'list', icon: <LayoutList aria-hidden="true" />, label: '一覧', name: '一覧をひらく（クイズ・解放条件・学びの記録）', onPress: props.onList },
    { id: 'write', icon: <PenLine aria-hidden="true" />, label: '書きこむ', name: 'ひらいているページに書きこむ', sound: themes.length ? 'paper' : 'locked', dim: !themes.length, onPress: () => { if (themes.length) openSheet(); else props.onNotice('学びのページをひらくと、そのページに書きこめます') } },
    { id: 'size', icon: <ALargeSmall aria-hidden="true" />, label: '文字', name: '文字を大きくする', sound: 'toggle', pressed: largeText, onPress: toggleLarge },
    { id: 'daily', icon: <MessageCircleQuestion aria-hidden="true" />, label: '問いかけ', name: '日々の問いかけをひらく', onPress: props.onDaily },
  ]
  if (wear !== 'intact') items.push({ id: 'fog', icon: <CloudFog aria-hidden="true" />, label: 'かすれ', name: 'ページがかすれている理由', pressed: fogOpen, onPress: () => setFogOpen((open) => !open) })

  const blank = phase === 'waiting' || phase === 'coming' || fading
  const names = ['book-reader', shown ? '' : 'is-away', blank ? 'is-blank' : '', phase === 'ready' ? '' : 'is-coming', hidden ? 'is-bare' : '', refitting ? 'is-refitting' : '', low ? 'is-low' : '', reduced ? 'is-reduced' : '']
  return (
    <main className={names.filter(Boolean).join(' ')} id={shown ? 'main-content' : undefined} inert={!reading}>
      <h1 ref={headingRef} className="sr-only" tabIndex={-1} data-screen-heading={shown ? '' : undefined}>学びの書</h1>
      <div className="br-room" ref={roomRef}>
        <div className="br-stage" ref={stageRef} style={{ width: room.width, height: room.height }}>
          {layout && out && (
            <PageTurner
              layout={layout}
              index={pages.index}
              spread={spread}
              reduced={reduced}
              active={reading && !covered && !writing}
              paint={painting && !reduced}
              renderPage={pages.renderPage}
              onIndex={onIndex}
              onHead={(index) => { setBound(index); if (!isGoal(index)) { goal.current = null; setBehind(null) } }}
              onSound={onSound}
              onMiddle={onMiddle}
              onFar={(index) => jump(pages.placeAt(index))}
              onBusy={onBusy}
              handle={turner}
              marks={pages.chapters}
              ribbon={ribbon}
              cover={cover}
              rim={fit.rim}
              binding={<BookBinding book={echoBook.id} wear={level} />}
              worn={worn}
              unseen={phase === 'waiting'}
            />
          )}
        </div>
        {!(layout && out) && !waiting && <p className="br-wait" role="status">本をひらいています…</p>}
        {novice && reading && !fogOpen && <p className={turned || !tip.over ? 'br-hint is-over' : 'br-hint'}><Phrases text={touch ? '左へすべらせると、ページをめくれます' : 'ページの端を押すか、← → のキーで、めくれます'} /></p>}
        {tip.text && reading && <p className={tip.over ? 'br-hint is-tip is-over' : 'br-hint is-tip'} role="status"><Phrases text={tip.text} /></p>}
        {returning && typeset && (
          <button type="button" className="br-back" style={backAt} data-sfx="none" onClick={() => { setBehind(null); props.onUndo(returning) }}>
            <span><ArrowLeft size={15} aria-hidden="true" />{returning.section === 'contents' ? '目次' : `${pages.locate(returning) + 1}ページ`}へもどる</span>
          </button>
        )}
        {fogOpen && reading && (
          <div className="br-fog">
            <WornPagesNotice className="is-book" />
            <button type="button" className="br-fog-close" onClick={() => { setFogOpen(false); document.querySelector<HTMLElement>('.br-tool.is-fog')?.focus({ preventScroll: true }) }} aria-label="説明を閉じる"><X size={18} /></button>
          </div>
        )}
      </div>
      {layout && <BookBar pages={layout.pages} chapters={pages.chapters} open={opened} ribbon={ribbon} onSeek={(index) => jump(pages.placeAt(index))} onUse={() => { setCalled(true); setTurned(true) }} items={items} />}
      {writing && (
        <WritingSheet
          themes={writing.flatMap((id) => books.find((book) => book.id === id) ?? [])}
          container={container}
          onNote={props.onNote}
          onReflect={props.onReflect}
          onClose={closeSheet}
          onShow={(id) => { asked.current = id; closeSheet() }}
        />
      )}
    </main>
  )
}
