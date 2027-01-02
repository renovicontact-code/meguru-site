import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent as ReactPointerEvent, RefObject } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { loadSolidBook } from 'virtual:solid-book'
import { siteUrl } from '@/lib/site-root'
import { echoPrintings, printedDate } from '@/lib/echo-printings'
import { ASSET_INK, GENRES } from './data'
import type { GenreId } from './types'
import type { BookMove } from './lib/sound'
import type { SolidBook, SolidFrame } from './book3d'
import { clearCanvas } from './book3d/gpu'
import EchoToBook from './EchoToBook'
import { EMBLEM } from './emblem'
import { dustOnWorn, reachDust, straighten } from './bookDust'
import type { BookDust, FingerSpot } from './bookDust'
import { createDustSheet, sheetTouch, spineFilm } from './bookDustSheet'
import { FULL_THICKNESS, bookBuild, bookHandling, bookThickness, bookWeight, chase, coast } from './bookHeft'
import { farAway, lookAt, stepNear } from './bookNear'
import type { SolidOpening } from '@/components/OpeningStorybook'
import { CENTRED, openingSwing, standIn, swingPose } from '@/lib/book-swing'
import type { Swing } from '@/lib/book-swing'
import type { CompanionArt } from '@/lib/companion-art'
import { holdPicture, type HeldPicture } from '@/lib/held-picture'
import './book-turntable.css'

// 手に取って回せる、立体の学びの書。学びの書を開く演出（BookOpeningIntro）の、閉じた本のところに置く。
//   ・指（マウス）で左右に動かすと本が回り、上下に動かすと少しかたむく。はなすと、いきおいのぶんだけ回って止まる。
//   ・獲得したページの数だけ、本は厚く、重くなる（bookHeft.ts）。薄い冊子は指にぴたりとついてきて、厚い本は少し遅れて、長く回る。
//   ・2 本の指でひらくと（パソコンではホイールで）、本に目を近づけられる。小口の線は、獲得したページの数とちょうど同じ本数ある。
//   ・表が見えているときに本をタップ（または「本をひらく」）すると、正面へ向きなおって、この本のまま、ひらく。ひらくあいだの動きは、
//     開く演出（OpeningStorybook.tsx の LearningBookOpening）の時計で描き（onLanded で渡す SolidOpening）、ひらいた本の絵に重なったら、そちらへ渡す。
//     立体のままひらけないとき（面を組み立てた本・「動きを減らす」）は、平らな表紙の絵に重なってから、絵の本の演出へ渡す。
//   ・裏が見えているときは「奥付をひらく」：裏表紙がひらいて、いちばん後ろのページ（奥付）が読める。
//   ・何日もひらかなかった本の表紙には、うっすらほこりが積もっている（bookDust.ts）。ほこりの上から指を動かすと、本は回らずに、
//     なぞったところだけほこりが取れる。もうきれいなところをなぞるとき・裏・小口・本の外から動かすときは、いつものように回る
//     （続けてぬぐっているあいだは、そこから始めても、行く先のほこりをぬぐう）。残りは、本をひらくときに、ふわりと飛ぶ。
//     あらかたぬぐったら、ひらかずに帰っても、手入れをした日として残す（onTended）。
//   ・ページの束の横（小口・天・地）には、獲得した学びのページの資産の割合が、4 色の筋で見える。
// 本の見た目は二とおり。ふだんは WebGL の立体の本（src/archive/book3d/。凹凸・金具のつや・影まで本物の形で作る）。
// WebGL が使えない端末や、読みこめなかったときは、面を組み立てた本（CSS の 3D。表紙・裏表紙・丸い背・ページの束の三つの横）。
// どちらも絵は、いまの学びの書の絵で、動き・ボタン・奥付は同じ。
// 「動きを減らす」では、あらわれるときの回転・ゆれ・いきおいをなくし、ボタンで向きがすぐに変わる。

const SPINE = 0.09556          // 表紙の絵の左の、背の幅（表紙の絵の幅に対する割合）
const PAPER_BOARD = 0.6        // 面を組み立てた本の、表紙の板の厚み（立体の本の板の何倍か）
const SKIN = [320, 446, 105]   // 背の絵（solid/<本>-spine.webp）の、革の幅・全体の幅・羽根の幅（表紙の絵の px）
const COVER_RATIO = 777 / 997
const FRONT_REST = -37         // 手に取ったときの向き（小口の 4 色が見える角度）
const BACK_REST = -143
const TILT_REST = -15          // 少し上から見た角度（天の 4 色も見える）
const TURN_PER_PX = 0.42       // 1px で何度回るか
const TAP_SLOP = 9
const DUSTY = 0.3              // 指の下に、はじめのこの割合よりほこりが残っていれば、回さずにぬぐう
const GOING_ON = 1200          // ほこりから指をはなして、これより早く次の指を置いたら、まだぬぐっている途中（ミリ秒）
const RUBBED = 18              // ほこりの上で、これだけの道のりを指が行き来したら、せまいところをこすっている（ひらかずに、ぬぐう）
const HELD = 700               // ほこりの上に、これより長く指を置いていたら、タップではなく、指紋を残す（ミリ秒。ゆっくりしたタップでは、本がひらくように）
const TENDED = 1 / 3           // 残りがこれより少なくなったら、手入れのすんだ本
const ASSETS = Object.keys(GENRES) as GenreId[]

export type AssetPages = Record<GenreId, number>

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))
const easeOut = (p: number) => 1 - (1 - p) ** 3
const easeInOut = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2)
const radians = (degrees: number) => (degrees * Math.PI) / 180
/** 指先の大きさ（半径）。ほこりは、この太さで取れる。マウスは、大きめに見える本に合わせて少し太く。指の大きさのわからない端末では、ふつうの指先ほど */
const fingertip = ({ pointerType, width, height }: { pointerType: string; width: number; height: number }) => (pointerType === 'mouse' ? 26 : pointerType === 'pen' ? 13 : width > 12 ? clamp(Math.max(width, height) / 2, 19, 28) : 22)
// 正面に着いて、ひらきはじめるときの姿（封がとける、ほんの少し前）
const START = openingSwing(5.8)
/** ひらいていく本の姿。薄い冊子ほど、ひらいた表紙が左へ大きく出るので（細い画面では、はみ出す）、横を向いているあいだだけ、そのぶん右へよせる。deep：本の厚み */
const swung = (t: number, above: number, deep: number): Swing => {
  const swing = openingSwing(t, above)
  return { ...swing, x: swing.x + 0.034 * Math.max(0, 1 - deep / FULL_THICKNESS) * (1 - swing.x / CENTRED) * (swing.turn / -18) }
}
// 絵の本の演出へ渡すときの姿：元の表紙の絵に、ぴったり重なる
const FLAT = { tilt: 0, flat: 1, seep: 0 }
/** ひらく本の置き場所。wide：ひらいた本の箱の幅・above：箱の上の、あいている長さ（箱の幅を 1 として） */
type Stand = { frame: SolidFrame; wide: number; above: number }
/** 置き場所 a から b へ、k（0〜1）だけ進んだところ */
const midway = (a: SolidFrame, b: SolidFrame, k: number): SolidFrame => {
  const at = (key: 'width' | 'height' | 'x' | 'y') => a[key] + (b[key] - a[key]) * k
  return { ...b, width: at('width'), height: at('height'), x: at('x'), y: at('y') }
}
/** 置き場所 a での姿勢を、見えかたを変えずに、置き場所 b での姿勢に言いかえる */
const restated = <T extends { x: number; y: number; scale: number }>(pose: T, a: SolidFrame, b: SolidFrame): T => ({ ...pose, x: pose.x + a.x - b.x, y: pose.y + a.y - b.y, scale: (pose.scale * a.width) / b.width })
/** 正面に着いて、ひらきはじめるところ（手に取っているときの場所から）。開く演出の箱が測れなければ、そのまま */
const landingSpot = (stand: Stand | null, { x, y, width, lead }: Size) => (stand
  ? { x: stand.frame.x + START.x * stand.wide - x, y: stand.frame.y + START.y * stand.wide - y - lead, scale: (START.scale * stand.frame.width) / width }
  : { x: 0, y: 0, scale: 1 })
/** 2 本の指の、あいだの長さと、まん中 */
const spread = ([a, b]: Finger[]) => ({ gap: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

/** 合わせて 100 になるように丸めた割合（端数の大きい資産から 1 ずつ足す） */
export function assetShares(pages: AssetPages): Record<GenreId, number> {
  const total = ASSETS.reduce((sum, id) => sum + pages[id], 0)
  if (!total) return { financial: 0, human: 0, relationship: 0, experience: 0 }
  const exact = ASSETS.map((id) => ({ id, value: (pages[id] / total) * 100 }))
  const shares = Object.fromEntries(exact.map(({ id, value }) => [id, Math.floor(value)])) as Record<GenreId, number>
  let rest = 100 - ASSETS.reduce((sum, id) => sum + shares[id], 0)
  for (const { id } of exact.sort((a, b) => (b.value % 1) - (a.value % 1))) {
    if (rest <= 0) break
    shares[id] += 1
    rest -= 1
  }
  return shares
}

/** ページの束の横に出す筋（束の厚みの向きに、表紙側から 金融 → 人的 → 関係 → 経験）。まだページがないときは、紙の色だけ */
function edgeInk(pages: AssetPages, direction: string): string {
  const total = ASSETS.reduce((sum, id) => sum + pages[id], 0)
  if (!total) return 'none'
  let at = 0
  const stops = ASSETS.filter((id) => pages[id]).map((id) => {
    const from = at
    at += (pages[id] / total) * 100
    return `${ASSET_INK[id]} ${from.toFixed(2)}% ${at.toFixed(2)}%`
  })
  return `linear-gradient(${direction}, ${stops.join(', ')})`
}

// flat：絵の本の演出へ渡すとき、立体の本を、元の表紙の絵へ重ねていく（0＝立体・1＝絵のまま）・seep：立体のままひらくとき、ページのあいだからもれはじめる光
type Pose = { turn: number; tilt: number; open: number; x: number; y: number; scale: number; flat: number; seep: number }
const NOT_ZOOMED = { x: 0, y: 0, scale: 0 }
type Tween = { from: Pose; to: Pose; at: number; ms: number; ease: (p: number) => number; done?: () => void }
type Drag = { id: number; x: number; y: number; turn: number; tilt: number; /** 指が、本をどの向きにしたいか */ goal: { turn: number; tilt: number }; moved: boolean; samples: { x: number; at: number }[]; /** ほこりの上に置いた指 */ wipe?: Wipe }
/** ほこりの積もった表紙に置いた指。x・y・at＝なぞり終えたところ・path＝そのあと指が通ったところ（場所は、本を描いているところの中の px）・on＝ぬぐいはじめた・finger＝指先の半径・
 *  clean＝置いたところは、もうきれい（本の外も）・going＝続けてぬぐっている途中・rubbed＝ぬぐいはじめるまでに、小さく行き来した道のり（本の外からなら、数えない）・
 *  turned＝それを数えたところ・road＝前のコマから動いた長さ・speed＝指の速さ（px／秒）・flow＝ほこりの取れぐあい */
type Wipe = FingerSpot & { path: FingerSpot[]; on: boolean; finger: number; clean: boolean; going: boolean; rubbed: number; turned: FingerSpot; road: number; speed: number; flow: number }
/** 本の大きさと、まん中の場所。lead＝本を描いているところが、本を置くところより上へ広いぶん（.bt-solid） */
type Size = { width: number; height: number; x: number; y: number; lead: number }
type Finger = { id: number; x: number; y: number }

const IDLE: Pose = { turn: FRONT_REST, tilt: TILT_REST, open: 0, x: 0, y: 0, scale: 1, flat: 0, seep: 0 }
// 相棒が変わった本の、はじめの向き。ここから、表紙を見せながら手に取った向きへ回る
const BORN = { turn: 24, tilt: -6 }
const GLOW_MS = 1500           // 光の本に、表紙の色がもどるまで
const SOLID_WAIT = 5000        // 表紙の絵がそろってから、立体の本を待つ長さ（こえたら、面を組み立てた本で始める）
const LONG_WAIT = 4500         // 相棒を見せたまま、これより長くかかったら、用意していることを知らせる

/** 奥付の中身（立体の本のページに描く絵と、画面に出す紙で、同じものを使う） */
function colophonContent(author: string, joined: string | null, bookName: string | null) {
  return {
    title: '学びの書',
    binding: bookName,
    seal: siteUrl('meguru/scene3/assets/emblem-gold.png'),
    rows: [
      { label: '著者', value: author, strong: true },
      { label: '初版発行', value: printedDate(joined) ?? '―' },
      ...echoPrintings().map(({ number, stageName, at }) => ({ label: `第${number}刷発行`, value: printedDate(at) ?? '―', note: `${stageName}へ進化` })),
      { label: '発行所', value: 'めぐるマネーサロン' },
    ] as { label: string; value: string; note?: string; strong?: boolean }[],
  }
}

export function ColophonText({ author, joined, bookName }: { author: string; joined: string | null; bookName: string | null }) {
  const { title, binding, rows } = colophonContent(author, joined, bookName)
  return (
    <>
      <p className="bt-colophon-kicker">奥付</p>
      <p className="bt-colophon-title">{title}</p>
      {binding && <p className="bt-colophon-binding">装丁　{binding}</p>}
      <dl>
        {rows.map((row) => <div key={row.label}><dt>{row.label}</dt><dd className={row.strong ? 'is-author' : undefined}>{row.value}{row.note && <small>{row.note}</small>}</dd></div>)}
      </dl>
      <i className="bt-colophon-seal" style={{ WebkitMaskImage: EMBLEM, maskImage: EMBLEM }} />
    </>
  )
}

/** 面を組み立てた本に、姿勢を書く：面の向き・明るさ・下の影 */
function paperWriter(book: HTMLElement | null, scene: HTMLElement, size: Size, thickness: number): (pose: Pose) => void {
  if (!book) return () => undefined
  const faces = Array.from(book.querySelectorAll<HTMLElement>('[data-normal]')).map((el) => ({
    el,
    shade: el.querySelector<HTMLElement>(':scope > .bt-shade'),
    shine: el.querySelector<HTMLElement>(':scope > .bt-shine > i'),
    normal: Number(el.dataset.normal),
    flat: el.dataset.flat === 'true',
  }))
  const board = book.querySelector<HTMLElement>('.bt-back-board')
  const spineParts = Array.from(book.querySelectorAll<HTMLElement>('.bt-slice, .bt-cap'))
  const shadow = scene.querySelector<HTMLElement>('.bt-shadow')
  const deep = size.width * thickness
  return ({ turn, tilt, open }) => {
    book.style.transform = `translateZ(${(-deep / 2).toFixed(2)}px) rotateX(${tilt.toFixed(3)}deg) rotateY(${turn.toFixed(3)}deg)`
    if (board) board.style.transform = `rotateY(${(open * 168).toFixed(3)}deg)`
    // 光は正面の少し右上から。面の向きで明るさを変える
    for (const { el, shade, shine, normal, flat } of faces) {
      const a = radians(normal + turn)
      const toward = flat ? (normal ? -1 : 1) * -Math.sin(radians(tilt)) : Math.cos(a)
      const light = flat ? 0.86 : 0.14 * Math.sin(a) + 0.92 * Math.cos(a)
      el.style.visibility = toward > (flat ? -0.06 : -0.22) ? 'visible' : 'hidden'
      if (shade) shade.style.opacity = clamp(0.62 * (1 - light / 0.9), 0, 0.6).toFixed(3)
      if (shine) shine.style.transform = `translate3d(${(-76 + ((Math.sin(a) + 1) / 2) * 76).toFixed(2)}%, 0, 0)`
    }
    // 裏表紙が真横をこえてひらくと、背は板のかげに隠れる（重なりの近い面どうしが、ちらついて見えないように消す）
    if (open * 168 > 98) for (const part of spineParts) part.style.visibility = 'hidden'
    if (shadow) shadow.style.transform = `scaleX(${(0.3 + 0.7 * (Math.abs(Math.cos(radians(turn))) + Math.abs(Math.sin(radians(turn))) * thickness)).toFixed(3)})`
  }
}

type BookTurntableProps = {
  /** 正面の表紙（左に背が描いてある絵）と、裏表紙（裏から見た板だけの絵） */
  cover: string
  back: string
  /** 立体の本の、背の絵と凹凸 */
  solid: { spine: string; frontRelief: string; backRelief: string; spineRelief: string; scars?: [string, string, string] }
  /** 表紙の板の色（ふちと見返しに使う） */
  edge?: string
  /** 傷み：0＝きれい・1＝生命力 50％以下・2＝25％以下 */
  wear: 0 | 1 | 2
  reduced: boolean
  /** 資産ごとの、獲得した学びのページの数 */
  pages: AssetPages
  author: string
  /** 入会日（YYYY-MM-DD） */
  joined: string | null
  /** 選んだ本の姿の名前（最初の竜の本では null） */
  bookName: string | null
  /** 開く演出の、ひらいた本の箱の場所（その中の、閉じた本のところへ向かう） */
  landing: () => DOMRect | null
  /** ひらいた本の絵と、見返しの絵。立体のままひらく用意に使う（なければ、いつも絵の本でひらく） */
  opened?: { open: string; inside: string }
  /** 表紙に積もったほこりの量（0〜1。bookDust.ts の dustAmount）。0 なら、きれいな本 */
  dust?: number
  /** weight：本の重さ（bookHeft.ts）。重いほど、低くてふくよかな音にする。force：いきおいよく回したとき・ほこりが飛ぶときの強さ（0〜1） */
  onSound: (move: BookMove, weight: number, force?: number) => void
  /** ほこりをぬぐっているあいだ、指の速さ（0〜1）を知らせつづける。はなしたら null */
  onWipe?: (speed: number | null) => void
  /** 表紙のほこりを、あらかたぬぐったとき（1 度だけ） */
  onTended?: () => void
  /** 正面へ向きなおったとき。ready：開く演出の絵がそろったら呼ぶ。立体のままひらけるなら、用意ができしだい、その本を返す。ひらけなければ、平らな表紙の絵に重なってから null を返す */
  onLanded: (ready: () => Promise<SolidOpening | null>) => void
  /** 立体のままではひらけない、とわかったとき（ひらいているとちゅうで、描くところを失ったときも） */
  onFlat: () => void
  /** 表紙の絵が、どうしても読めなかったとき（表紙のない本は出さない） */
  onMissing: () => void
  /** 正面を向いたまま、開く演出の絵を待っているとき：待っていることを、言葉で出す */
  late: boolean
  /** 飛ばしたとき：本ごと薄れる */
  leaving: boolean
  /** いまの相棒の、いまの姿。はじめにあらわれて、光って本に変わる（相棒に出会う前は null） */
  companion: CompanionArt | null
  onTransform: (part: 'gather' | 'become') => void
}

export default function BookTurntable({ cover, back, solid, edge, wear, reduced, pages, author, joined, bookName, landing, opened, dust = 0, onSound, onWipe, onTended, onLanded, onFlat, onMissing, late, leaving, companion, onTransform }: BookTurntableProps) {
  const worn = wear > 0
  const [size, setSize] = useState<Size | null>(null)
  const [ready, setReady] = useState(false)
  // echo：相棒を見せている（まだ本は出さない）・book：本を出した
  const [arrival, setArrival] = useState<'echo' | 'book'>(companion ? 'echo' : 'book')
  const [echoShown, setEchoShown] = useState(false)
  const [echoGone, setEchoGone] = useState(!companion)
  const bornRef = useRef(0)
  const introRef = useRef(false)                    // はじめの向きから動きだしたか
  // 表が見えているか（ボタンの言葉を変える）
  const [front, setFront] = useState(true)
  const [touched, setTouched] = useState(false)
  // table：手に取って回している・landing：正面へ向きなおっている・opening：ひらく演出の時計で描いている・back：裏表紙がひらくところ・colophon：奥付を読んでいる
  const [stage, setStage] = useState<'table' | 'landing' | 'opening' | 'back' | 'colophon' | 'closing'>('table')
  const stageRef = useRef(stage)
  const rootRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<HTMLDivElement>(null)
  const bookRef = useRef<HTMLDivElement>(null)
  const pageRef = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const poseRef = useRef<Pose>({ ...IDLE })
  const tweenRef = useRef<Tween | null>(null)
  const dragRef = useRef<Drag | null>(null)
  const spinRef = useRef(0)
  const leanRef = useRef(0)                          // かたむきの速さ
  const pushRef = useRef<number | null>(null)       // 指がはなれたあと、これから乗る速さ
  const nearRef = useRef(farAway())                 // 目の近さ（bookNear.ts）
  const zoomedRef = useRef(NOT_ZOOMED)              // 目を近づけたまま本をひらいたとき、本の動きのほうへ移した、近さのぶん
  const fingersRef = useRef<Finger[]>([])
  const pinchRef = useRef<{ gap: number; goal: number } | null>(null)
  const tableRef = useRef<HTMLDivElement>(null)
  // いつもより大きく見えているか（本に重なる、下の文字を消す）。homeRef は、いつもの大きさ
  const [isNear, setIsNear] = useState(false)
  const isNearRef = useRef(false)
  const homeRef = useRef(1)
  const swayRef = useRef(!reduced)
  const swayNowRef = useRef(0)
  const dustRef = useRef<BookDust | null>(null)
  const dustSheetRef = useRef<HTMLCanvasElement>(null)
  const giveRef = useRef({ turn: 0, tilt: 0, spin: 0, lean: 0 })      // ぬぐう指に押されて、かたむいているぶん
  const seenRef = useRef<Pose>({ ...IDLE })         // いま描いてある姿勢
  const wipeSoundRef = useRef(onWipe)
  const tendRef = useRef(onTended)
  useEffect(() => { wipeSoundRef.current = onWipe; tendRef.current = onTended })
  const tendedRef = useRef(false)
  const frontRef = useRef(true)
  const sizeRef = useRef<Size | null>(null)
  const arrivalRef = useRef(arrival)
  const showBook = useCallback(() => { arrivalRef.current = 'book'; setArrival('book') }, [])
  const showEcho = useCallback(() => setEchoShown(true), [])
  const dropEcho = useCallback(() => setEchoGone(true), [])
  const goStage = useCallback((next: typeof stage) => { stageRef.current = next; setStage(next) }, [])
  const shares = useMemo(() => assetShares(pages), [pages])
  const total = ASSETS.reduce((sum, id) => sum + pages[id], 0)
  // ページの数だけ、厚く、重く
  const thickness = bookThickness(total)
  const weight = bookWeight(total)
  const hand = useMemo(() => bookHandling(weight), [weight])
  const sound = useCallback((move: BookMove, force?: number) => onSound(move, weight, force), [onSound, weight])
  const dusty = worn ? dustOnWorn(dust) : dust
  // ほこりのようす（言葉の案内を変える）。none：ない、または、あらかたぬぐった・whole：積もったまま・touched：ひとなでした
  const [film, setFilm] = useState<'none' | 'whole' | 'touched'>('none')
  const layOn = useCallback((coat: BookDust | null) => {
    dustRef.current = coat
    tendedRef.current = !coat
    setFilm(coat ? 'whole' : 'none')
  }, [])

  // 立体の本（WebGL）を用意する。使えないとき・間に合わないときは、面を組み立てた本（paper）で始める
  const stageBoxRef = useRef<HTMLDivElement>(null)
  const solidRef = useRef<SolidBook | null>(null)
  const [look, setLook] = useState<'solid' | 'paper' | null>(null)
  const cleanRef = useRef(false)
  // 手もとに置いた、表紙・裏表紙・背の絵（面を組み立てた本に貼る）
  const [skins, setSkins] = useState<{ cover: HeldPicture; back: HeldPicture; spine: HeldPicture } | null>(null)
  const missingRef = useRef(onMissing)
  const flatRef = useRef(onFlat)
  useEffect(() => { missingRef.current = onMissing; flatRef.current = onFlat })
  const unfoldRef = useRef<Promise<boolean> | null>(null)      // 立体のままひらく用意（できたか）
  const standRef = useRef<Stand | null>(null)                   // 立体のままひらくときの、本の置き場所
  const calmRef = useRef(0)                                     // 相棒が、いつまで止まっているか
  useEffect(() => {
    const box = stageBoxRef.current
    if (!box) return
    const canvas = document.createElement('canvas')
    box.append(canvas)
    let live = true
    let gone = false
    let timer = 0
    let lose: (made: false) => void = () => undefined
    const lost = new Promise<false>((done) => { lose = done })
    // 絵は、描く部品（JS）と同時に読みはじめる。1 枚を 1 回だけ読んで手もとに置き、立体の本にも、面を組み立てた本にも、同じものを使う
    const hold = (paths: string[]) => Promise.all(paths.map((path) => holdPicture(siteUrl(path)).then(({ url }) => url)))
    const faces = Promise.all([cover, back, solid.spine].map((path) => holdPicture(siteUrl(path))))
    const bumps = hold([solid.frontRelief, solid.backRelief, solid.spineRelief])
    const wounds = hold(solid.scars ?? [])
    const paper = () => {
      if (!live || solidRef.current) return
      live = false
      window.clearTimeout(timer)
      canvas.remove()
      if (!gone) flatRef.current()
      faces.then(() => { if (!gone) setLook('paper') }, () => { if (!gone) missingRef.current() })
    }
    // 表紙がそろうまでは、どちらの本も見せない（表紙のない本を出さない）。待つ長さは、そろってから数える
    faces.then(([front, rear, spine]) => {
      if (gone) return
      setSkins({ cover: front, back: rear, spine })
      if (live) timer = window.setTimeout(paper, SOLID_WAIT)
    }, paper)
    void Promise.all([loadSolidBook(), faces, bumps, wounds]).then(([{ createSolidBook }, [front, rear, spine], [frontRelief, backRelief, spineRelief], scars]) => createSolidBook({
      canvas,
      cover: front.url, back: rear.url, spine: spine.url, frontRelief, backRelief, spineRelief,
      wear,
      scars: solid.scars && [scars[0], scars[1], scars[2]],
      fine: Math.min(window.innerWidth, window.innerHeight) >= 600,
      thickness, sheets: total,
      inks: ASSETS.filter((id) => pages[id]).map((id) => ({ colour: ASSET_INK[id], share: pages[id] })),
      colophon: colophonContent(author, joined, bookName),
      dust: dusty,
      lit: opened !== undefined,
      // 描くところを失ったら、面を組み立てた本に代える（ほこりは、どこまでぬぐったかわからなくなるので、積もっていない本に）
      onLost: () => {
        solidRef.current = null
        cleanRef.current = true
        // 正面へ向きなおっているとちゅうなら、行き先を、平らな表紙の絵にかえる
        if (stageRef.current === 'landing' && tweenRef.current) Object.assign(tweenRef.current.to, FLAT, { turn: nearest(0) })
        // 代わりの本を、すぐに画面に出してから片づける（1 コマでも、本が消えないように）
        flushSync(() => { layOn(null); setLook('paper'); flatRef.current() })
        clearCanvas(canvas)
        lose(false)
      },
    })).then((book) => {
      if (!live) { book.dispose(); return }
      window.clearTimeout(timer)
      solidRef.current = book
      layOn(book.dust)
      setLook('solid')
      if (!opened) return
      // 立体のままひらく用意は、本ができてから、1 コマに少しずつ。本があらわれるのを遅らせず、動いている本も止めないように、
      // 相棒が止まって立っているあいだか、あらわれた本が止まっているときに進める。正面へ向きなおりはじめたら、もう待たない
      const calm = () => new Promise<void>((go, stop) => {
        const look = () => {
          const still = arrivalRef.current === 'echo' ? performance.now() < calmRef.current - 100
            : introRef.current && !tweenRef.current && !dragRef.current && !spinRef.current
          if (solidRef.current !== book) stop(new Error('gone'))
          else if (still || stageRef.current === 'landing') go()
          else window.requestAnimationFrame(look)
        }
        window.requestAnimationFrame(look)
      })
      const made = hold([opened.open, opened.inside]).then(([open, inside]) => book.addSpread({ open, inside }, calm)).then(() => true, () => {
        unfoldRef.current = null
        if (!gone) flatRef.current()
        return false
      })
      unfoldRef.current = Promise.race([made, lost])
    }).catch(paper)
    return () => {
      live = false
      gone = true
      window.clearTimeout(timer)
      solidRef.current?.dispose()
      solidRef.current = null
      canvas.remove()
    }
    // 本は、開いているあいだ変わらない
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cover, back, solid, wear])

  // 本の用意ができてから見せる（表紙の絵は、もう手もとにある。面を組み立てた本は、積もったほこりができるのも、0.9 秒まで待つ）
  useEffect(() => {
    if (!look) return
    const sheet = dustSheetRef.current
    if (look === 'solid' || !sheet || dusty <= 0 || cleanRef.current) { setReady(true); return }
    let live = true
    const show = () => { if (live) setReady(true) }
    const timer = window.setTimeout(show, 900)
    // 凹凸の絵が読めなければ、平らな表紙に積もらせる
    void holdPicture(siteUrl(solid.frontRelief)).then(({ url }) => url, () => '').then((url) => createDustSheet(sheet, dusty, worn, url, (shown) => bookRef.current?.style.setProperty('--bt-film', shown.toFixed(3)))).then((coat) => {
      if (!live) return
      layOn(reachDust(coat, (x, y) => {
        const book = sizeRef.current
        return book && sheetTouch({ ...book, y: book.y + book.lead }, thickness, seenRef.current)(x, y)
      }))
    }).catch(() => undefined).then(show)
    return () => { live = false; window.clearTimeout(timer) }
  }, [look, dusty, worn, solid, thickness, layOn])
  // 電波が弱くて長くかかるときは、立っている相棒の下に、用意していることを出す
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (ready) return
    const timer = window.setTimeout(() => setSlow(true), LONG_WAIT)
    return () => window.clearTimeout(timer)
  }, [ready])

  // 本の大きさと位置：上の帯と下のボタンのあいだに、できるだけ大きく
  useLayoutEffect(() => {
    const measure = () => {
      const root = rootRef.current?.getBoundingClientRect()
      const panel = panelRef.current?.getBoundingClientRect()
      if (!root || !panel) return
      const room = panel.top - root.top
      const height = Math.round(Math.max(150, Math.min(room * 0.86 - 14, 540, (root.width * 0.66) / COVER_RATIO)))
      const lead = -(stageBoxRef.current?.offsetTop ?? 0)
      const next = { width: Math.round(height * COVER_RATIO), height, x: root.width / 2, y: Math.max(height / 2 + 6, room / 2 - height * 0.03), lead }
      sizeRef.current = next
      setSize((current) => (current && current.width === next.width && current.height === next.height && current.x === next.x && current.y === next.y && current.lead === next.lead ? current : next))
    }
    measure()
    const observer = new ResizeObserver(measure)
    if (rootRef.current) observer.observe(rootRef.current)
    if (panelRef.current) observer.observe(panelRef.current)
    return () => observer.disconnect()
  }, [])

  // 画面の場所を、本を描いているところの中の場所に直す（ほこりは、この場所で受けとる）
  const onStage = (steps: PointerEvent[]): FingerSpot[] => {
    const box = stageBoxRef.current?.getBoundingClientRect()
    return steps.map(({ clientX, clientY, timeStamp }) => ({ x: clientX - (box?.x ?? 0), y: clientY - (box?.y ?? 0), at: timeStamp }))
  }
  // 指の通った道を、まとめてなぞる。1 コマに 1 回だけ：指の動きは 1 コマに何度も届くので、そのたびになぞると、力の弱いスマホでは追いつかない
  const sweep = useCallback((wipe: Wipe) => {
    for (const { x, y, at } of straighten(wipe, wipe.path.splice(0))) {
      wipe.flow = dustRef.current?.stroke(x, y, wipe.finger, (at - wipe.at) / 1000, !reduced) ?? 0
      wipe.road += Math.hypot(x - wipe.x, y - wipe.y)
      Object.assign(wipe, { x, y, at })
    }
  }, [reduced])
  const wipedAtRef = useRef(-Infinity)      // 前に、ほこりから指をはなした時刻
  // ぬぐう指をはなす（本がほかの動きを始めたときも）
  const endWipe = useCallback(() => {
    const drag = dragRef.current
    if (!drag?.wipe) return
    const { wipe } = drag
    // きれいなところに置いて、まだ動かしていない指は、本を回す指に
    if (wipe.clean && !wipe.on) { drag.wipe = undefined; return }
    dragRef.current = null
    if (!wipe.on) return
    sweep(wipe)
    dustRef.current?.release()
    wipeSoundRef.current?.(null)
    tableRef.current?.classList.remove('is-wiping')
  }, [sweep])
  useEffect(() => endWipe, [endWipe])

  const moveTo = useCallback((to: Partial<Pose>, ms: number, ease: Tween['ease'], done?: () => void, wait = 0) => {
    endWipe()
    spinRef.current = 0
    leanRef.current = 0
    pushRef.current = null
    poseRef.current.turn += swayNowRef.current
    swayNowRef.current = 0
    swayRef.current = false
    const from = { ...poseRef.current }
    tweenRef.current = { from, to: { ...from, ...to }, at: performance.now() + wait, ms: reduced ? 0 : ms * hand.pace, ease, done }
  }, [endWipe, hand, reduced])

  // 目を近づける・離す（x・y は、見つめる画面の場所）。面を組み立てた本には、近づいて見るほど細かいところがないので、そのまま
  const comeNear = useCallback((goal: number, x: number, y: number, follow?: boolean) => {
    const root = rootRef.current?.getBoundingClientRect()
    const book = sizeRef.current
    if (!root || !book || !solidRef.current) return
    lookAt(nearRef.current, goal, { x: x - root.x - book.x, y: y - root.y - book.y }, book.width, follow)
  }, [])
  // 目を近づけたまま本をひらくときは、その大きさと場所から、いつもの大きさへもどりながら動く
  const lookAway = useCallback(() => {
    const { x, y, now } = nearRef.current
    const pose = poseRef.current
    zoomedRef.current = { x, y, scale: pose.scale * (now - 1) }
    Object.assign(pose, { x: pose.x + x, y: pose.y + y, scale: pose.scale * now })
    nearRef.current = farAway()
  }, [])

  // 近いほうへ回ったときの、その向きの角度
  const nearest = (angle: number) => angle + 360 * Math.round((poseRef.current.turn - angle) / 360)

  // 本を回しているあいだは、チャットの新着の知らせを待たせる（ボタンに重なるため。public/meguru/floating-chat.js）
  useEffect(() => {
    document.body.classList.add('has-turning-book')
    return () => document.body.classList.remove('has-turning-book')
  }, [])

  // 相棒が変わったばかりの本の、光の残り（1＝光でできた本・0＝いつもの本）
  const glowAt = (now: number) => (bornRef.current ? 1 - clamp((now - bornRef.current - 120) / GLOW_MS, 0, 1) : 0)
  // 立体のままひらくときの置き場所を、開く演出の箱から測る（描くところの左上から）
  const measureStand = useCallback((): Stand | null => {
    const box = landing()
    const root = rootRef.current
    const seen = stageBoxRef.current
    if (!box || !root || !seen || box.width < 80) return null
    const { x, y } = seen.getBoundingClientRect()
    return { frame: { ...standIn(box, x, y), roomWidth: root.clientWidth, roomHeight: root.clientHeight - seen.offsetTop }, wide: box.width, above: (box.y - y) / box.width }
  }, [landing])

  // ただひとつの requestAnimationFrame：姿勢を進めて、本を描く（ひらくあいだは、開く演出のほうの時計で描く）
  useEffect(() => {
    if (!size || !ready || !look) return
    const scene = sceneRef.current
    const root = rootRef.current
    if (!scene || !root) return
    const solidBook = solidRef.current
    const { lead } = size
    const table: SolidFrame = { ...size, y: size.y + lead, roomWidth: root.clientWidth, roomHeight: root.clientHeight + lead }
    if (stageRef.current !== 'opening') solidBook?.resize(table)
    // 正面へ向きなおっているあいだ（着いて、ひらくのを待っているあいだも）に画面の大きさが変わったら、着くところを測りなおす
    const moved = stageRef.current === 'landing' ? measureStand() : null
    if (moved) {
      const spot = landingSpot(moved, size)
      homeRef.current = Math.max(1, spot.scale)
      if (standRef.current) standRef.current = moved
      Object.assign(tweenRef.current?.to ?? poseRef.current, spot)
    }
    if (arrival === 'echo') {
      // 相棒を見せているあいだに、見えないところで一度描いておく（あらわれる瞬間に引っかからないように）
      solidBook?.draw({ ...IDLE, ...BORN, glow: 1 })
      return
    }
    const write = solidBook ? (pose: Pose, glow: number, seepAt: number) => solidBook.draw({ ...pose, glow, seepAt }) : paperWriter(bookRef.current, scene, size, thickness)
    if (!introRef.current && !reduced && echoShown) {
      // 相棒が変わった本：光ったまま、表紙を見せて、手に取った向きへ
      bornRef.current = performance.now()
      poseRef.current = { ...IDLE, ...BORN }
      tweenRef.current = { from: { ...poseRef.current }, to: { ...IDLE }, at: performance.now() + 260, ms: 1750, ease: easeInOut }
      swayRef.current = true
    } else if (!introRef.current && !reduced) {
      // はじめは小口（4 色の筋）を見せたところから、手に取った向きへ
      poseRef.current = { ...IDLE, turn: -96, tilt: -4 }
      tweenRef.current = { from: { ...poseRef.current }, to: { ...IDLE }, at: performance.now() + 220, ms: 1500, ease: easeInOut }
      swayRef.current = true
    }
    introRef.current = true
    // 面を組み立てた本は、次のコマを待たずに、いまの向きにしておく（描くところを失った立体の本に代わって出るとき、1 コマだけ正面を向かないように）
    if (!solidBook) write(poseRef.current, 0, 0)
    let frame = 0
    let last = performance.now()
    let swayFrom = 0
    let drawn = ''
    let dusted = 0             // ほこりを描き直した回数
    // 描くのが間に合わない端末では、立体の本の細かさを下げる（2 回まで）
    let counted = 0
    let slow = 0
    let eased = 0
    const tick = (now: number) => {
      frame = window.requestAnimationFrame(tick)
      const gap = now - last
      const seconds = Math.min(0.05, gap / 1000)
      last = now
      // ひらいていく本は、開く演出の時計で描いている
      if (stageRef.current === 'opening') return
      const pose = poseRef.current
      const tween = tweenRef.current
      const near = nearRef.current
      const pinching = pinchRef.current !== null
      if (pinching || near.now !== near.goal) stepNear(near, size, seconds, pinching || reduced)
      let rest = 0             // 動きの残り（1＝これから・0＝着いた）
      if (tween) {
        const p = now < tween.at ? 0 : tween.ms ? clamp((now - tween.at) / tween.ms, 0, 1) : 1
        const k = tween.ease(p)
        for (const key of Object.keys(pose) as (keyof Pose)[]) pose[key] = tween.from[key] + (tween.to[key] - tween.from[key]) * k
        rest = 1 - k
        if (p >= 1) {
          tweenRef.current = null
          zoomedRef.current = NOT_ZOOMED
          swayFrom = now
          tween.done?.()
        }
      } else if (stageRef.current === 'table' && !pinching) {
        const goal = dragRef.current?.goal
        if (goal && reduced) {
          pose.turn = goal.turn
          pose.tilt = goal.tilt
        } else if (goal) {
          // 指についてくる（重い本ほど、少し遅れて）
          ;[pose.turn, spinRef.current] = chase(pose.turn, spinRef.current, goal.turn, hand.follow, seconds)
          ;[pose.tilt, leanRef.current] = chase(pose.tilt, leanRef.current, goal.tilt, hand.follow, seconds)
        } else {
          // はなしたあとは、指の速さに乗ってから、まさつで静かに止まる
          const from = spinRef.current
          const push = pushRef.current
          if (push === null) spinRef.current = coast(from, hand, seconds)
          else {
            spinRef.current += (push - from) * (1 - Math.exp(-seconds * hand.gather))
            if (Math.abs(push - spinRef.current) < 12) pushRef.current = null
          }
          pose.turn += ((from + spinRef.current) / 2) * seconds
          if (reduced) pose.tilt = TILT_REST
          else [pose.tilt, leanRef.current] = chase(pose.tilt, leanRef.current, TILT_REST, hand.level * 1.6, seconds)
        }
      }
      // まだふれていないあいだは、ごくゆっくり左右にゆれて、立体であることを知らせる
      const sway = swayRef.current && !tweenRef.current ? hand.sway * Math.sin((now - swayFrom) / hand.beat) : 0
      swayNowRef.current = sway
      // ほこりをぬぐう指に押されて、押されたほうが、ほんの少し奥へかたむく
      const wipe = dragRef.current?.wipe
      const give = giveRef.current
      const press = { turn: 0, tilt: 0 }
      if (wipe?.on) {
        sweep(wipe)
        // 本の外へはみ出した指は、本を押さず、音も立てない
        const touching = (dustRef.current?.under(wipe.x, wipe.y, wipe.finger) ?? null) !== null
        if (touching && !reduced) {
          press.turn = hand.give * clamp(((wipe.x - size.x - near.x) * 2) / (size.width * near.now), -1, 1)
          press.tilt = hand.give * -0.8 * clamp(((wipe.y - lead - size.y - near.y) * 2) / (size.height * near.now), -1, 1)
        }
        wipe.speed += (wipe.road / Math.max(0.004, gap / 1000) - wipe.speed) * (1 - Math.exp(-seconds * 20))
        wipe.road = 0
        // ほこりの取れないところでは、音も小さく
        wipeSoundRef.current?.(touching ? clamp(wipe.speed / 1300, 0, 1) * (0.5 + 0.5 * wipe.flow) : 0)
      }
      ;[give.turn, give.spin] = chase(give.turn, give.spin, press.turn, 13, seconds)
      ;[give.tilt, give.lean] = chase(give.tilt, give.lean, press.tilt, 13, seconds)
      if (dustRef.current?.step(seconds)) dusted += 1
      if (!tendedRef.current && dustRef.current && dustRef.current.left() < TENDED) {
        tendedRef.current = true
        setFilm('none')
        tendRef.current?.()
      }
      const turn = pose.turn + sway + give.turn
      // 止まっているあいだは、描き直さない
      const glow = glowAt(now)
      const seen = { ...pose, turn, tilt: pose.tilt + give.tilt, x: pose.x + near.x, y: pose.y + near.y, scale: pose.scale * near.now }
      const seepAt = seen.seep ? now / 1000 : 0
      const next = [...Object.values(seen), glow, dusted, seepAt].map((value) => value.toFixed(3)).join()
      if (next === drawn) { counted = 0; slow = 0; return }
      drawn = next
      seenRef.current = seen
      const isLarge = seen.scale > homeRef.current * 1.02
      if (isLarge !== isNearRef.current) {
        isNearRef.current = isLarge
        setIsNear(isLarge)
      }
      // うしろの明かりは、目を近づけても、そのまま（近づけたまま本をひらいたときに、明かりまで、いきなり大きくならないように）
      const zoomed = zoomedRef.current
      scene.style.transform = `translate3d(${(pose.x - zoomed.x * rest).toFixed(2)}px, ${(pose.y - zoomed.y * rest).toFixed(2)}px, 0) scale(${(pose.scale - zoomed.scale * rest).toFixed(4)})`
      const stand = standRef.current
      if (solidBook && stand) {
        // 正面へ向きなおりながら、置き場所も、ひらいた本の箱へ移っていく
        const frame = midway(table, stand.frame, 1 - rest)
        solidBook.resize(frame)
        write(restated(seen, table, frame), glow, seepAt)
      } else write(seen, glow, seepAt)
      if (!solidBook) scene.style.filter = glow > 0 ? `brightness(${(1 + 2.6 * glow * glow).toFixed(3)})` : ''
      root.dataset.turn = turn.toFixed(1)        // いまの向きと、残っているほこり（動きの確認に使う）
      if (dustRef.current) root.dataset.dust = dustRef.current.left().toFixed(3)
      if (solidBook && eased < 2) {
        counted += 1
        if (gap > 42) slow += 1
        if (counted >= 24) {
          if (slow > 15) { solidBook.ease(); eased += 1 }
          counted = 0
          slow = 0
        }
      }
      const facing = Math.cos(radians(turn))
      if (frontRef.current !== facing >= 0 && stageRef.current === 'table') {
        frontRef.current = facing >= 0
        setFront(frontRef.current)
      }
    }
    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [size, ready, look, reduced, arrival, echoShown, hand, thickness, sweep, measureStand])

  // 正面に着いた本を、開く演出の時計で描いていくもの（LearningBookOpening へ渡す）
  const opening = useCallback((book: SolidBook, landed: Stand): SolidOpening => {
    let stand = landed
    let last = performance.now()
    const pose = (t: number) => swung(t, stand.above, book.deep)
    return {
      deep: book.deep,
      pose,
      draw: (t) => {
        if (stageRef.current !== 'opening') goStage('opening')
        if (solidRef.current !== book) return
        const now = performance.now()
        stand = measureStand() ?? stand
        dustRef.current?.step(Math.min(0.05, (now - last) / 1000))
        last = now
        book.resize(stand.frame)
        book.draw({ ...swingPose(pose(t), stand.wide, now), glow: glowAt(now) })
      },
      fade: (opacity) => { if (rootRef.current) rootRef.current.style.opacity = opacity.toFixed(3) },
    }
  }, [goStage, measureStand])

  // 本をひらく：正面へ向きなおりながら、開く演出の閉じた本の位置へ。ほこりが残っていれば、at（たたいたところ）から、ふわりと飛ばす
  const openFront = useCallback((at?: { x: number; y: number }) => {
    // あらわれた瞬間（はじめの向きへ回る動きが始まる前）のタップは受けない。受けると、その動きに上書きされて、ひらかないまま止まる
    if (stageRef.current !== 'table' || !sizeRef.current || !introRef.current) return
    goStage('landing')
    setTouched(true)
    const rest = dusty * (dustRef.current?.left() ?? 0)
    const blown = rest > 0.004 ? Math.min(1, 0.4 + rest * 2) : 0
    if (blown) {
      dustRef.current?.puff(reduced ? 0.26 : 0.4, !reduced, at)
      sound('puff', rest)
    }
    lookAway()
    sound('take')
    const now = sizeRef.current
    const stand = measureStand()
    const target = landingSpot(stand, now)
    homeRef.current = Math.max(1, target.scale)
    const turn = nearest(0)
    const far = Math.abs(turn - poseRef.current.turn)
    // ほこりが飛ぶあいだ、ほんの少しためてから、ゆっくりめに向きなおる
    const ms = 420 + far * 2.2 + 260 * blown
    const wait = blown && (reduced ? 280 : 110 * blown)
    const book = solidRef.current
    const unfold = unfoldRef.current
    if (!book || !unfold || !stand || reduced) {
      moveTo({ ...FLAT, turn, ...target }, ms, easeInOut, () => onLanded(() => Promise.resolve(null)), wait)
      return
    }
    // 立体のままひらく：正面の、ほんの少し手前で止まる。飛ばすほどもない、わずかなほこりは、静かに消しておく
    standRef.current = stand
    if (!blown) dustRef.current?.puff(0.4, false)
    const ready = async () => {
      if (await unfold && solidRef.current === book) return opening(book, standRef.current ?? stand)
      return new Promise<null>((done) => { moveTo({ ...FLAT, turn: nearest(0) }, poseRef.current.flat < 1 ? 260 : 0, easeInOut, () => done(null)) })
    }
    moveTo({ turn: nearest(START.turn), tilt: START.tilt, seep: START.spread.light, ...target }, ms, easeInOut, () => onLanded(ready), wait)
  }, [dusty, goStage, lookAway, measureStand, moveTo, onLanded, opening, reduced, sound])

  // 裏表紙をひらいて、奥付を読む
  const openBack = useCallback(() => {
    if (stageRef.current !== 'table' || !sizeRef.current) return
    goStage('back')
    setTouched(true)
    lookAway()
    sound('take')
    // 広い画面では、見開き（奥付のページと見返し）を画面のまん中へ。せまい画面では、奥付のページを
    const { width } = sizeRef.current
    const shift = -width * ((rootRef.current?.clientWidth ?? 0) > width * 2.1 ? 0.5 - SPINE * 0.62 : 0.03)
    moveTo({ turn: nearest(-180), tilt: 0, x: 0, y: 0, scale: 1 }, 520, easeInOut, () => {
      moveTo({ open: 1, x: shift }, 900, easeInOut, () => { sound('spread'); goStage('colophon') })
    })
  }, [goStage, lookAway, moveTo, sound])

  const closeBack = useCallback(() => {
    if (stageRef.current !== 'colophon') return
    goStage('closing')
    sound('close')
    window.setTimeout(() => {
      moveTo({ open: 0, x: 0 }, 760, easeInOut, () => {
        if (!reduced) sound('shut')
        moveTo({ turn: nearest(BACK_REST), tilt: TILT_REST }, 520, easeOut, () => goStage('table'))
      })
    }, reduced || !sheetRef.current ? 0 : 260)
  }, [goStage, moveTo, reduced, sound])

  const turnOver = useCallback(() => {
    if (stageRef.current !== 'table') return
    setTouched(true)
    sound('turn')
    // どちらへも、小口（4 色の筋）が前を通る向きに回る
    const now = poseRef.current.turn
    const goal = frontRef.current ? BACK_REST : FRONT_REST
    const turn = goal + 360 * Math.round((now - goal) / 360)
    moveTo({ turn, tilt: TILT_REST }, 1100, easeInOut)
  }, [moveTo, sound])

  // キーボード：左右で回す・Enter で見えている側をひらく・Esc は奥付をとじる（奥付でなければ、うしろの演出の「スキップ」）
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return
      const now = stageRef.current
      if (arrivalRef.current === 'echo') return
      const onButton = event.target instanceof Element && event.target.closest('button, a, input, textarea')
      if (event.key === 'Escape') {
        if (now !== 'colophon') return
        event.preventDefault()
        event.stopImmediatePropagation()
        closeBack()
      } else if (now !== 'table') return
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault()
        setTouched(true)
        const base = tweenRef.current?.to.turn ?? poseRef.current.turn
        moveTo({ turn: base + (event.key === 'ArrowRight' ? 30 : -30), tilt: TILT_REST }, 320, easeOut)
      } else if ((event.key === 'Enter' || event.key === ' ') && !onButton) {
        event.preventDefault()
        event.stopImmediatePropagation()
        if (frontRef.current) openFront()
        else openBack()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [closeBack, moveTo, openBack, openFront])

  // はじいた（すばやく動かして、はなした）すぐあとのタップを、ブラウザがのみこまないようにする。Chrome は、はじいた指の動きを
  // ページが滑っているものと受けとって、次のタップを「滑りを止めるためのもの」として捨てる。動いた指のできごとを、こちらで
  // 受けとったと知らせると、滑りは始まらない。ふれて離しただけの、ふつうのタップには何もしない
  useEffect(() => {
    const table = tableRef.current
    let from: { x: number; y: number } | null = null
    let moved = false
    const onStart = ({ touches }: TouchEvent) => {
      moved = touches.length > 1
      from = { x: touches[0].clientX, y: touches[0].clientY }
    }
    const onMoved = (event: TouchEvent) => {
      const touch = event.touches[0]
      if (touch && from && Math.hypot(touch.clientX - from.x, touch.clientY - from.y) >= TAP_SLOP) moved = true
      if (moved && event.cancelable) event.preventDefault()
    }
    table?.addEventListener('touchstart', onStart, { passive: true })
    table?.addEventListener('touchmove', onMoved, { passive: false })
    table?.addEventListener('touchend', onMoved, { passive: false })
    return () => {
      table?.removeEventListener('touchstart', onStart)
      table?.removeEventListener('touchmove', onMoved)
      table?.removeEventListener('touchend', onMoved)
    }
  }, [])

  // ホイールで、目を近づける・離す（ページの拡大縮小のかわりに受けとるので、React のしくみを通さない）
  useEffect(() => {
    const table = tableRef.current
    const onWheel = (event: WheelEvent) => {
      if (stageRef.current !== 'table' || arrivalRef.current === 'echo') return
      event.preventDefault()
      const px = event.deltaY * (event.deltaMode === 1 ? 32 : 1)
      comeNear(nearRef.current.goal * Math.exp(-clamp(px, -160, 160) * (event.ctrlKey ? 0.012 : 0.0022)), event.clientX, event.clientY)
    }
    table?.addEventListener('wheel', onWheel, { passive: false })
    return () => table?.removeEventListener('wheel', onWheel)
  }, [comeNear])

  // 本が大きく見えているほど、同じ指の動きで回る角度を小さくする（本の幅だけ動かすと、およそ半回転）
  const turnPerPx = () => (TURN_PER_PX * clamp(330 / (sizeRef.current?.width ?? 330), 0.8, 1.7)) / nearRef.current.now
  const grab = ({ id, x, y }: Finger, at: number, moved: boolean) => {
    const pose = poseRef.current
    // ゆれている途中でつかんだら、その向きのまま
    pose.turn += swayNowRef.current
    swayNowRef.current = 0
    swayRef.current = false
    tweenRef.current = null
    pushRef.current = null
    // 回っている本をつかむと、重い本ほど、手の中で少しだけ行きすぎてから止まる
    if (reduced) spinRef.current = 0
    dragRef.current = { id, x, y, turn: pose.turn, tilt: pose.tilt, goal: { turn: pose.turn, tilt: pose.tilt }, moved, samples: [{ x, at }] }
  }
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const fingers = fingersRef.current
    if (stageRef.current !== 'table' || !ready || fingers.length > 1) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    // ぬぐっているあいだは、ほかの指がふれても気にしない
    if (dragRef.current?.wipe?.on) return
    fingers.push({ id: event.pointerId, x: event.clientX, y: event.clientY })
    try { event.currentTarget.setPointerCapture(event.pointerId) } catch { /* つかめなくても、動きは受けとれる */ }
    if (fingers.length === 1) {
      grab(fingers[0], event.timeStamp, false)
      const [spot] = onStage([event.nativeEvent])
      const finger = fingertip(event)
      const lay = dustRef.current?.under(spot.x, spot.y, finger) ?? null
      const clean = (lay ?? 0) <= DUSTY
      // 続けてぬぐっている人の指は、きれいなところや、本のすぐ外からも始まる
      const going = event.timeStamp - wipedAtRef.current < GOING_ON
      if (dragRef.current && (going || (lay !== null && !(clean && tendedRef.current)))) dragRef.current.wipe = { ...spot, path: [], on: false, finger, clean, going, rubbed: lay === null ? -Infinity : 0, turned: spot, road: 0, speed: 0, flow: 0 }
      return
    }
    // 2 本めの指：本を回すのをやめて、目を近づける
    dragRef.current = null
    spinRef.current = 0
    leanRef.current = 0
    const { gap, x, y } = spread(fingers)
    const { now } = nearRef.current
    pinchRef.current = { gap, goal: now }
    comeNear(now, x, y)
    setTouched(true)
  }
  // 指の行く先に、まだほこりがあるか。続けてぬぐっている指と、上下に動かす指は、表紙のはしまで見る。
  // ひと息おいて、横へ動かす指は、本を回したいのかもしれないので、指先 2 つぶんまで
  const headsForDust = ({ x, y, finger, going }: Wipe, to: FingerSpot) => {
    const [seen, dust] = [stageBoxRef.current, dustRef.current]
    if (!seen || !dust) return false
    const far = Math.hypot(to.x - x, to.y - y)
    const [ax, ay] = [(to.x - x) / far, (to.y - y) / far]
    const whole = going || Math.abs(ay) > Math.abs(ax)
    const soon = far + finger * 2
    for (let d = finger; whole || d < soon; d += finger / 2) {
      const [px, py] = [x + ax * d, y + ay * d]
      const lay = px > 0 && px < seen.clientWidth && py > 0 && py < seen.clientHeight ? dust.under(px, py, finger) : null
      if (lay !== null && lay > DUSTY) return true
      // 表紙のはし（目を近づけているときは、画面のはし）をこえた。本から遠いところで始めた指も、ここまで
      if (lay === null && d > soon) return false
    }
    return false
  }
  // ほこりに指をつける
  const startWipe = (wipe: Wipe) => {
    wipe.on = true
    dustRef.current?.press(wipe.x, wipe.y, wipe.finger)
    tableRef.current?.classList.add('is-wiping')
    setFilm((now) => (now === 'whole' ? 'touched' : now))
  }
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const finger = fingersRef.current.find(({ id }) => id === event.pointerId)
    if (!finger) return
    finger.x = event.clientX
    finger.y = event.clientY
    const pinch = pinchRef.current
    if (pinch) {
      const { gap, x, y } = spread(fingersRef.current)
      if (stageRef.current === 'table') comeNear((pinch.goal * gap) / pinch.gap, x, y, true)
      return
    }
    const drag = dragRef.current
    if (!drag || drag.id !== event.pointerId) return
    const dx = event.clientX - drag.x
    const dy = event.clientY - drag.y
    const { wipe } = drag
    if (wipe) {
      // 指の通った道をぜんぶ（コマのあいだの細かい動きも）ためておき、次のコマでなぞる
      const steps = event.nativeEvent.getCoalescedEvents?.() ?? []
      wipe.path.push(...onStage(steps.length ? steps : [event.nativeEvent]))
      if (wipe.on) return
      // せまいところをこする指は、はじめの場所からはなれない。行き来した道のりを足していく（ふるえるだけの指は、数えない）
      const spot = wipe.path[wipe.path.length - 1]
      const step = Math.hypot(spot.x - wipe.turned.x, spot.y - wipe.turned.y)
      if (step > 3) { wipe.rubbed += step; wipe.turned = spot }
      const far = Math.hypot(dx, dy)
      if (far < TAP_SLOP && wipe.rubbed < RUBBED) return
      // もうきれいなところからでも、行く先にほこりがあれば、ぬぐう（同じところから、向きを変えて、何度もなぞる人や、残りをきれいにする人のために）。なければ、本を回す
      if (!wipe.clean || far < TAP_SLOP || headsForDust(wipe, spot)) {
        drag.moved = true
        startWipe(wipe)
        return
      }
      drag.wipe = undefined
    }
    if (!drag.moved && Math.hypot(dx, dy) < TAP_SLOP) return
    if (!drag.moved) {
      drag.moved = true
      setTouched(true)
    }
    drag.samples.push({ x: event.clientX, at: event.timeStamp })
    if (drag.samples.length > 5) drag.samples.shift()
    drag.goal = { turn: drag.turn + dx * turnPerPx(), tilt: clamp(drag.tilt - (dy * 0.22) / nearRef.current.now, -46, 34) }
  }
  const onPointerEnd = (event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const fingers = fingersRef.current
    const at = fingers.findIndex(({ id }) => id === event.pointerId)
    if (at < 0) return
    fingers.splice(at, 1)
    if (pinchRef.current) {
      pinchRef.current = null
      if (nearRef.current.goal < 1.08) nearRef.current.goal = 1
      // 残った指で、そのまま回せる
      if (fingers.length && stageRef.current === 'table') grab(fingers[0], event.timeStamp, true)
      return
    }
    const drag = dragRef.current
    if (!drag || drag.id !== event.pointerId) return
    const { wipe } = drag
    if (wipe && !wipe.on && !wipe.clean && !cancelled && event.timeStamp - wipe.at > HELD) {
      // じっと置いた指は、本をひらかない。はなしたところに、指紋が残る
      wipe.path = []
      startWipe(wipe)
    }
    if (wipe?.on) {
      wipedAtRef.current = event.timeStamp
      endWipe()
      return
    }
    dragRef.current = null
    if (drag.moved) {
      const first = drag.samples[0]
      const ms = event.timeStamp - first.at
      if (!reduced && !cancelled && ms > 0 && ms < 160) {
        const speed = clamp(((event.clientX - first.x) / ms) * 1000 * turnPerPx() * hand.carry, -900, 900)
        pushRef.current = speed
        if (Math.abs(speed) > 240) sound('swing', Math.min(1, Math.abs(speed) / 700))
      }
      return
    }
    if (cancelled) return
    // タップ：本にふれたら、見えている側をひらく
    const area = sizeRef.current
    const root = rootRef.current?.getBoundingClientRect()
    if (!area || !root) return
    const near = nearRef.current
    const inside = Math.abs(event.clientX - root.x - area.x - near.x) <= (area.width * near.now) / 2 + 12 && Math.abs(event.clientY - root.y - area.y - near.y) <= (area.height * near.now) / 2 + 14
    if (!inside) return
    if (frontRef.current) openFront(onStage([event.nativeEvent])[0])
    else openBack()
  }

  // 奥付の紙：本のいちばん後ろのページの位置から大きくなり、とじるとそこへもどる
  const [sheetFrom, setSheetFrom] = useState<string>()
  useLayoutEffect(() => {
    if (stage !== 'colophon' && stage !== 'closing') { setSheetFrom(undefined); return }
    const sheet = sheetRef.current
    const root = rootRef.current?.getBoundingClientRect()
    const place = pageRef.current?.getBoundingClientRect()
    const drawn = solidRef.current?.page()
    const page = drawn ? { ...drawn, y: drawn.y - (sizeRef.current?.lead ?? 0) } : place && root ? { x: place.x - root.x, y: place.y - root.y, width: place.width, height: place.height } : null
    if (!sheet || !page || !sheet.offsetWidth) return
    const box = { x: sheet.offsetLeft, y: sheet.offsetTop, width: sheet.offsetWidth, height: sheet.offsetHeight }
    setSheetFrom(`translate(${(page.x + page.width / 2 - box.x - box.width / 2).toFixed(1)}px, ${(page.y + page.height / 2 - box.y - box.height / 2).toFixed(1)}px) scale(${(page.width / box.width).toFixed(4)})`)
  }, [stage])
  useEffect(() => { if (stage === 'colophon') closeRef.current?.focus({ preventScroll: true }) }, [stage])

  const w = size?.width ?? 0
  const h = size?.height ?? 0
  const spine = w * SPINE
  const build = bookBuild(thickness)
  const deep = w * build.deep
  const board = Math.max(1, w * PAPER_BOARD * build.board)
  const top = h * 0.018            // 板から、ページの束が引っこんでいるぶん（天・地）
  const inner = w * 0.024          // 同じく小口
  const bulge = build.strip > 0.004 ? w * build.bulge : spine     // 背の丸み。薄い冊子では、表紙から続く平らなところのあとの、小さな折り目
  const blockLeft = bulge * 0.62   // ページの束は、丸い背の中まで入っている
  const blockWidth = w - inner - blockLeft
  const blockDeep = Math.max(1, deep - board * 2)
  // 小口の線は、1 ページに 1 本。1 本ずつ見分けられないほど細かくなったら、紙の目だけにする
  const line = total && blockDeep / total >= 1.6 ? blockDeep / total : 3.6
  const picture = (url?: string) => (url ? `url("${url}")` : 'none')
  const coverUrl = picture(skins?.cover.url)
  const backUrl = picture(skins?.back.url)
  // 型抜きには、同じ絵の、別の URL を使う（held-picture.ts の cut）。同じ URL だと、絵の本に代わったときに、表紙が少しのあいだ消える
  const coverCut = picture(skins?.cover.cut)
  const backCut = picture(skins?.back.cut)
  const coverMask: CSSProperties = { WebkitMaskImage: coverCut, maskImage: coverCut, WebkitMaskSize: `${w}px ${h}px`, maskSize: `${w}px ${h}px` }
  const backMask: CSSProperties = { WebkitMaskImage: backCut, maskImage: backCut, WebkitMaskSize: '100% 100%', maskSize: '100% 100%' }
  const boardStyle = (z: number): CSSProperties => ({ left: spine, width: w - spine, height: h, backgroundImage: coverUrl, backgroundSize: `${w}px ${h}px`, transform: `translateZ(${z.toFixed(2)}px)` })
  const backStyle = (z: number): CSSProperties => ({ inset: 0, backgroundImage: backUrl, backgroundSize: '100% 100%', transform: `translateZ(${z.toFixed(2)}px) rotateY(180deg)` })
  // 背の絵は、つぶさずに、まん中から要るぶんだけ使う（革は端から端まで続き、羽根は背のまん中に置く）
  const [skin, sheet, leaf] = SKIN.map((px) => (px / 777) * w)
  const skinUrl = picture(skins?.spine.url)
  const count = Math.round(clamp(deep / 7, 4, 13))
  const curve = Array.from({ length: count + 1 }, (_, k) => ({ x: bulge - bulge * Math.sin((Math.PI * k) / count), z: (deep / 2) * Math.cos((Math.PI * k) / count) }))
  const arc = curve.slice(1).reduce((sum, p, k) => sum + Math.hypot(p.x - curve[k].x, p.z - curve[k].z), 0)
  const leafWide = Math.min(1, (arc * 0.66) / leaf)     // 背が細い本では、羽根も小さく（たての長さは、それほど縮めない）
  const leafTall = leafWide ** 0.66
  const withLeaf = arc >= w * 0.12
  let passed = 0
  const slices = curve.slice(1).map((b, k) => {
    const a = curve[k]
    const length = Math.hypot(a.x - b.x, a.z - b.z)
    const angle = (Math.atan2(a.z - b.z, a.x - b.x) * 180) / Math.PI
    // 表側から裏側へ、絵の右から左へ
    const from = arc / 2 - passed - length      // この面の左のはしの、背のまん中からの位置
    passed += length
    const wide = length + 0.8
    return {
      normal: -angle,
      style: {
        left: (a.x + b.x) / 2 - wide / 2, width: wide, height: h, backgroundImage: skinUrl,
        backgroundSize: `${sheet}px ${h}px`, backgroundPosition: `${(-skin / 2 - from).toFixed(2)}px 0`,
        transform: `translateZ(${((a.z + b.z) / 2).toFixed(2)}px) rotateY(${(-angle).toFixed(2)}deg)`,
      } as CSSProperties,
      leaf: withLeaf && from < (leaf * leafWide) / 2 && from + length > (-leaf * leafWide) / 2
        ? { left: (-leaf * leafWide) / 2 - from, width: leaf * leafWide, backgroundImage: skinUrl, backgroundSize: `${sheet * leafWide}px ${h}px`, transform: `scaleY(${leafTall})` } as CSSProperties
        : null,
    }
  })
  const spineDust = (normal: number) => {
    const lay = dusty > 0 ? spineFilm(dusty, worn, Math.cos(radians(normal))) : 0
    return lay > 0 && <i className="bt-film" style={{ '--lay': lay.toFixed(3) } as CSSProperties} />
  }
  const legend = ASSETS.filter((id) => pages[id] > 0)
  // 本のページのままで字が読める大きさなら、奥付の紙を大きくしない
  const inPlace = (look === 'solid' ? w * 0.879 : blockWidth) >= 318
  const busy = stage !== 'table'
  const waiting = busy || arrival === 'echo'
  // 舞台に何もないあいだは、必ず言葉を出しておく。相棒が立っているあいだは、長くかかるときだけ
  const asking = arrival === 'echo' ? !echoShown || (slow && !ready) : !ready

  return createPortal(
    <>
    {!leaving && (asking || late) && <p className={`bt-wait${echoShown || late ? ' is-below' : ''}${reduced ? ' is-reduced' : ''}`} role="status">学びの書を取り出しています</p>}
    <div ref={rootRef} className={`bt-root${reduced ? ' is-reduced' : ''}${worn ? ' is-worn' : ''}${wear === 2 ? ' is-tattered' : ''}${ready && size && arrival === 'book' ? ' is-ready' : ''}${companion && echoShown ? ' is-born' : ''}${leaving ? ' is-leaving' : ''}${inPlace ? ' is-in-place' : ''}${look === 'solid' ? ' is-solid' : ''}${isNear ? ' is-near' : ''} is-${stage}`} style={{ '--bt-edge': edge ?? 'linear-gradient(90deg, #fbe3c2, #eab7c6 30%, #d495ab 70%, #b97d96)' } as CSSProperties}>
      <div ref={tableRef} className="bt-table" role="presentation" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={(event) => onPointerEnd(event, false)} onPointerCancel={(event) => onPointerEnd(event, true)} onLostPointerCapture={(event) => onPointerEnd(event, true)}>
        {size && (
          <div ref={sceneRef} className="bt-scene" aria-hidden="true" style={{ left: size.x - w / 2, top: size.y - h / 2, width: w, height: h, perspective: `${(w * 4).toFixed(0)}px` }}>
            <i className="bt-halo" />
            {look === 'paper' && <i className="bt-shadow" />}
            {look === 'paper' && <div ref={bookRef} className="bt-book">
              {/* 表紙の板（ふちの厚みは、同じ絵を少しずつうしろへ重ねて出す） */}
              <i className="bt-board" style={boardStyle(deep / 2 - board)} />
              <i className="bt-board" style={boardStyle(deep / 2 - board / 2)} />
              <div className="bt-board" data-normal="0" style={boardStyle(deep / 2)}><span className="bt-shine is-front" style={coverMask}><i /></span>{dusty > 0 && <span className="bt-dust" style={coverMask}><canvas ref={dustSheetRef} style={{ width: w, height: h }} /></span>}<i className="bt-shade is-front" style={coverMask} /></div>
              {/* 背：表紙から続く平らなところ（薄い冊子だけ）と、丸み。上下のふた */}
              {[0, 1].map((bottom) => <i key={bottom} className="bt-cap" data-normal={bottom} data-flat="true" style={{ left: 0, width: spine * 1.06, height: deep, top: (bottom ? h - top * 0.25 : top * 0.25) - deep / 2, borderRadius: `${bulge}px 0 0 ${bulge}px / 50% 0 0 50%`, transform: `rotateX(${bottom ? -90 : 90}deg)` }} />)}
              {bulge < spine && [0, 180].map((side) => <div key={side} className="bt-slice" data-normal={side} style={{ left: bulge - 0.4, width: spine - bulge + 0.8, height: h, backgroundImage: coverUrl, backgroundSize: `${w}px ${h}px`, backgroundPosition: `${(0.4 - bulge).toFixed(2)}px 0`, transform: `translateZ(${(side ? -deep / 2 : deep / 2).toFixed(2)}px)` }}>{spineDust(side)}<i className="bt-shade" /></div>)}
              {slices.map((slice, index) => <div key={index} className="bt-slice" data-normal={slice.normal} style={slice.style}>{slice.leaf && <i className="bt-leaf" style={slice.leaf} />}{spineDust(slice.normal)}<i className="bt-shade" /></div>)}
              {/* ページの束：小口・天・地。資産の割合が 4 色の筋で見える */}
              <div className="bt-edge" data-normal="90" style={{ left: w - inner - blockDeep / 2, top, width: blockDeep, height: h - top * 2, transform: 'rotateY(90deg)', '--ink': edgeInk(pages, '90deg'), '--lines': '90deg', '--line': `${line.toFixed(3)}px` } as CSSProperties}><i className="bt-ink" /><i className="bt-lines" /><i className="bt-shade" /></div>
              <div className="bt-edge" data-normal="0" data-flat="true" style={{ left: blockLeft, top: top - blockDeep / 2, width: blockWidth, height: blockDeep, transform: 'rotateX(90deg)', '--ink': edgeInk(pages, '0deg'), '--lines': '0deg' } as CSSProperties}><i className="bt-ink" /><i className="bt-lines is-soft" /><i className="bt-shade" /></div>
              <div className="bt-edge" data-normal="1" data-flat="true" style={{ left: blockLeft, top: h - top - blockDeep / 2, width: blockWidth, height: blockDeep, transform: 'rotateX(-90deg)', '--ink': edgeInk(pages, '180deg'), '--lines': '180deg' } as CSSProperties}><i className="bt-ink" /><i className="bt-lines is-soft" /><i className="bt-shade" /></div>
              {/* いちばん後ろのページ（奥付）。裏表紙がひらくと見える */}
              <div ref={pageRef} className="bt-last-page" style={{ left: blockLeft, top, width: blockWidth, height: h - top * 2, transform: `translateZ(${(-blockDeep / 2 - 0.2).toFixed(2)}px) rotateY(180deg)` }}>
                {busy && stage !== 'landing' && <div className="bt-colophon is-print" style={{ transform: `scale(${(blockWidth / 340).toFixed(4)})` }}><ColophonText author={author} joined={joined} bookName={bookName} /></div>}
              </div>
              {/* 裏表紙の板：とじ目を軸にひらく */}
              <div className="bt-back-board" style={{ left: spine, width: w - spine, height: h, transformOrigin: `0 50% ${(-deep / 2).toFixed(2)}px` }}>
                <i className="bt-endpaper" style={{ transform: `translateZ(${(-deep / 2 + board + 0.4).toFixed(2)}px)` }} />
                <i className="bt-board" style={backStyle(-deep / 2 + board)} />
                <i className="bt-board" style={backStyle(-deep / 2 + board / 2)} />
                <div className="bt-board" data-normal="180" style={backStyle(-deep / 2)}><i className="bt-shade" style={backMask} /><span className="bt-shine" style={backMask}><i /></span></div>
              </div>
            </div>}
          </div>
        )}
        <div ref={stageBoxRef} className="bt-solid" aria-hidden="true" />
      </div>

      <div ref={panelRef as RefObject<HTMLDivElement>} className="bt-panel">
        <div className="bt-legend">
          {total > 0
            ? <><p>学んだ資産の割合</p><ul>{legend.map((id) => <li key={id} style={{ '--ink': ASSET_INK[id] } as CSSProperties}>{GENRES[id].label.replace('資産', '')}<b>{shares[id]}%</b></li>)}</ul></>
            : <p>学びのページを獲得すると、ページの束に資産の色が入ります</p>}
        </div>
        <div className="bt-actions">
          <button type="button" className="is-main" disabled={waiting} onClick={() => (front ? openFront() : openBack())}>{front ? '本をひらく' : '奥付をひらく'}</button>
          <button type="button" disabled={waiting} onClick={turnOver}>{front ? '裏を見る' : '表を見る'}</button>
        </div>
        <p className={`bt-hint${(film === 'none' ? touched : film === 'touched' || !front) ? ' is-done' : ''}`}>{film === 'none' ? 'スライドで回す・タップでひらく' : 'なぞると、ほこりが取れます'}</p>
      </div>

      {(stage === 'colophon' || stage === 'closing') && (
        <div className="bt-reader" role="dialog" aria-modal="true" aria-label="学びの書の奥付">
          {inPlace
            ? <div className="bt-spoken"><ColophonText author={author} joined={joined} bookName={bookName} /></div>
            : (
              <div ref={sheetRef} className={`bt-colophon is-sheet${sheetFrom ? ' is-placed' : ''}`} style={{ '--from': sheetFrom ?? 'none' } as CSSProperties}>
                <ColophonText author={author} joined={joined} bookName={bookName} />
              </div>
            )}
          <button ref={closeRef} type="button" className="bt-close" onClick={closeBack}>奥付をとじる</button>
        </div>
      )}
    </div>
    {companion && !echoGone && <EchoToBook companion={companion} book={size} pose={BORN} thickness={thickness} ready={ready} reduced={reduced} leaving={leaving} onShown={showEcho} onCalm={(until) => { calmRef.current = until }} onSound={onTransform} onBook={showBook} onDone={dropEcho} />}
    </>,
    document.body,
  )
}
