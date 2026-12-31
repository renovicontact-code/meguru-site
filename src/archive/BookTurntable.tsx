import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent as ReactPointerEvent, RefObject } from 'react'
import { createPortal } from 'react-dom'
import { loadSolidBook } from 'virtual:solid-book'
import { siteUrl } from '@/lib/site-root'
import { echoPrintings, printedDate } from '@/lib/echo-printings'
import { GENRES } from './data'
import type { GenreId } from './types'
import type { ArchiveSoundKind } from './lib/sound'
import type { SolidBook } from './book3d'
import EchoToBook from './EchoToBook'
import type { CompanionArt } from '@/lib/companion-art'
import './book-turntable.css'

// 手に取って回せる、立体の学びの書。学びの書を開く演出（BookOpeningIntro）の、閉じた本のところに置く。
//   ・指（マウス）で左右に動かすと本が回り、上下に動かすと少しかたむく。はなすと、いきおいのぶんだけ回って止まる。
//   ・表が見えているときに本をタップ（または「本をひらく」）すると、正面へ向きなおって、これまでの「学びの書がひらく演出」へ渡す。
//   ・裏が見えているときは「奥付をひらく」：裏表紙がひらいて、いちばん後ろのページ（奥付）が読める。
//   ・ページの束の横（小口・天・地）には、獲得した学びのページの資産の割合が、4 色の筋で見える。
// 本の見た目は二とおり。ふだんは WebGL の立体の本（src/archive/book3d/。凹凸・金具のつや・影まで本物の形で作る）。
// WebGL が使えない端末や、読みこめなかったときは、面を組み立てた本（CSS の 3D。表紙・裏表紙・丸い背・ページの束の三つの横）。
// どちらも絵は、いまの学びの書の絵で、動き・ボタン・奥付は同じ。
// 「動きを減らす」では、あらわれるときの回転・ゆれ・いきおいをなくし、ボタンで向きがすぐに変わる。

const SPINE = 0.09556          // 表紙の絵の左の、背の幅（表紙の絵の幅に対する割合）
const THICKNESS = 0.23         // 本の厚み（表紙の絵の幅に対する割合）
const BOARD = 0.013            // 表紙の板の厚み
const SPINE_SLICES = 11        // 丸い背を、細い面いくつで作るか
const COVER_RATIO = 777 / 997
const FRONT_REST = -37         // 手に取ったときの向き（小口の 4 色が見える角度）
const BACK_REST = -143
const TILT_REST = -15          // 少し上から見た角度（天の 4 色も見える）
const TURN_PER_PX = 0.42       // 1px で何度回るか
const TAP_SLOP = 9
const SEAL = `url("${siteUrl('meguru/scene3/assets/emblem-gold.png')}")`
const ASSETS = Object.keys(GENRES) as GenreId[]
// 小口の筋の色。それぞれの資産の色を、紙の上で見分けやすい濃さにしたもの
const ASSET_INK: Record<GenreId, string> = { financial: '#d79a1e', human: '#2f9c78', relationship: '#d9584b', experience: '#4a6fc6' }

export type AssetPages = Record<GenreId, number>

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))
const easeOut = (p: number) => 1 - (1 - p) ** 3
const easeInOut = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2)
const radians = (degrees: number) => (degrees * Math.PI) / 180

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
  const first = 7
  const width = 86
  let at = first
  const stops = [`transparent ${first}%`]
  for (const id of ASSETS) {
    if (!pages[id]) continue
    const next = at + (pages[id] / total) * width
    stops.push(`${ASSET_INK[id]} ${at.toFixed(2)}% ${next.toFixed(2)}%`)
    at = next
  }
  stops.push(`transparent ${at.toFixed(2)}%`)
  return `linear-gradient(${direction}, ${stops.join(', ')})`
}

// flat：開く演出へ渡すとき、立体の本を、元の表紙の絵へ重ねていく（0＝立体・1＝絵のまま）
type Pose = { turn: number; tilt: number; open: number; x: number; y: number; scale: number; flat: number }
type Tween = { from: Pose; to: Pose; at: number; ms: number; ease: (p: number) => number; done?: () => void }
type Drag = { id: number; x: number; y: number; turn: number; tilt: number; moved: boolean; samples: { x: number; at: number }[] }
type Size = { width: number; height: number; x: number; y: number }

const IDLE: Pose = { turn: FRONT_REST, tilt: TILT_REST, open: 0, x: 0, y: 0, scale: 1, flat: 0 }
// 相棒が変わった本の、はじめの向き。ここから、表紙を見せながら手に取った向きへ回る
const BORN = { turn: 24, tilt: -6 }
const GLOW_MS = 1500           // 光の本に、表紙の色がもどるまで
const SOLID_WAIT = 5000        // 立体の本を待つ長さ（こえたら、面を組み立てた本で始める）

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

function ColophonText({ author, joined, bookName }: { author: string; joined: string | null; bookName: string | null }) {
  const { title, binding, rows } = colophonContent(author, joined, bookName)
  return (
    <>
      <p className="bt-colophon-kicker">奥付</p>
      <p className="bt-colophon-title">{title}</p>
      {binding && <p className="bt-colophon-binding">装丁　{binding}</p>}
      <dl>
        {rows.map((row) => <div key={row.label}><dt>{row.label}</dt><dd className={row.strong ? 'is-author' : undefined}>{row.value}{row.note && <small>{row.note}</small>}</dd></div>)}
      </dl>
      <i className="bt-colophon-seal" style={{ WebkitMaskImage: SEAL, maskImage: SEAL }} />
    </>
  )
}

/** 面を組み立てた本に、姿勢を書く：面の向き・明るさ・下の影 */
function paperWriter(book: HTMLElement | null, scene: HTMLElement, size: Size): (pose: Pose) => void {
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
  const deep = size.width * THICKNESS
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
    if (shadow) shadow.style.transform = `scaleX(${(0.3 + 0.7 * (Math.abs(Math.cos(radians(turn))) + Math.abs(Math.sin(radians(turn))) * THICKNESS)).toFixed(3)})`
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
  /** 開く演出の、閉じた本の位置（ここへぴったり重なってから渡す） */
  landing: () => DOMRect | null
  onSound: (kind: ArchiveSoundKind) => void
  /** 正面へ向きなおって、閉じた本に重なったとき */
  onLanded: () => void
  /** 飛ばしたとき：本ごと薄れる */
  leaving: boolean
  /** いまの相棒の、いまの姿。はじめにあらわれて、光って本に変わる（相棒に出会う前は null） */
  companion: CompanionArt | null
  onTransform: (part: 'gather' | 'become') => void
}

export default function BookTurntable({ cover, back, solid, edge, wear, reduced, pages, author, joined, bookName, landing, onSound, onLanded, leaving, companion, onTransform }: BookTurntableProps) {
  const worn = wear > 0
  const [size, setSize] = useState<Size | null>(null)
  const [ready, setReady] = useState(false)
  // echo：相棒を見せている（まだ本は出さない）・book：本を出した
  const [arrival, setArrival] = useState<'echo' | 'book'>(companion ? 'echo' : 'book')
  const [echoShown, setEchoShown] = useState(false)
  const [echoGone, setEchoGone] = useState(!companion)
  const bornRef = useRef(0)
  // 表が見えているか（ボタンの言葉を変える）
  const [front, setFront] = useState(true)
  const [touched, setTouched] = useState(false)
  // table：手に取って回している・landing：正面へ向きなおっている・back：裏表紙がひらくところ・colophon：奥付を読んでいる
  const [stage, setStage] = useState<'table' | 'landing' | 'back' | 'colophon' | 'closing'>('table')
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
  const swayRef = useRef(!reduced)
  const swayNowRef = useRef(0)
  const frontRef = useRef(true)
  const sizeRef = useRef<Size | null>(null)
  const arrivalRef = useRef(arrival)
  const showBook = useCallback(() => { arrivalRef.current = 'book'; setArrival('book') }, [])
  const showEcho = useCallback(() => setEchoShown(true), [])
  const dropEcho = useCallback(() => setEchoGone(true), [])
  const goStage = useCallback((next: typeof stage) => { stageRef.current = next; setStage(next) }, [])
  const shares = useMemo(() => assetShares(pages), [pages])
  const total = ASSETS.reduce((sum, id) => sum + pages[id], 0)

  // 立体の本（WebGL）を用意する。使えないとき・間に合わないときは、面を組み立てた本（paper）で始める
  const stageBoxRef = useRef<HTMLDivElement>(null)
  const solidRef = useRef<SolidBook | null>(null)
  const [look, setLook] = useState<'solid' | 'paper' | null>(null)
  useEffect(() => {
    const box = stageBoxRef.current
    if (!box) return
    const canvas = document.createElement('canvas')
    box.append(canvas)
    let live = true
    const paper = () => {
      if (!live || solidRef.current) return
      live = false
      canvas.remove()
      setLook('paper')
    }
    const timer = window.setTimeout(paper, SOLID_WAIT)
    const total = ASSETS.reduce((sum, id) => sum + pages[id], 0)
    // 絵は、描く部品（JS）と同時に読みはじめる
    for (const path of [cover, back, ...Object.values(solid).flat()]) new Image().src = siteUrl(path)
    void loadSolidBook().then(({ createSolidBook }) => createSolidBook({
      canvas,
      cover: siteUrl(cover), back: siteUrl(back), spine: siteUrl(solid.spine),
      frontRelief: siteUrl(solid.frontRelief), backRelief: siteUrl(solid.backRelief), spineRelief: siteUrl(solid.spineRelief),
      wear,
      scars: solid.scars && [siteUrl(solid.scars[0]), siteUrl(solid.scars[1]), siteUrl(solid.scars[2])],
      fine: Math.min(window.innerWidth, window.innerHeight) >= 600,
      inks: total ? ASSETS.filter((id) => pages[id]).map((id) => ({ colour: ASSET_INK[id], share: pages[id] / total })) : [],
      colophon: colophonContent(author, joined, bookName),
      // 描くところを失ったら、面を組み立てた本に代える
      onLost: () => { solidRef.current = null; canvas.remove(); setLook('paper') },
    })).then((book) => {
      if (!live) { book.dispose(); return }
      window.clearTimeout(timer)
      solidRef.current = book
      setLook('solid')
    }).catch(paper)
    return () => {
      live = false
      window.clearTimeout(timer)
      solidRef.current?.dispose()
      solidRef.current = null
      canvas.remove()
    }
    // 本は、開いているあいだ変わらない
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cover, back, solid, wear])

  // 本の用意ができてから見せる（面を組み立てた本は、表紙と裏表紙の絵を待つ。遅い回線でも、0.9 秒で始める）
  useEffect(() => {
    if (!look) return
    if (look === 'solid') { setReady(true); return }
    let live = true
    const show = () => { if (live) setReady(true) }
    const timer = window.setTimeout(show, 900)
    void Promise.all([cover, back].map((path) => {
      const image = new Image()
      image.src = siteUrl(path)
      return image.decode().catch(() => undefined)
    })).then(show)
    return () => { live = false; window.clearTimeout(timer) }
  }, [look, cover, back])

  // 本の大きさと位置：上の帯と下のボタンのあいだに、できるだけ大きく
  useLayoutEffect(() => {
    const measure = () => {
      const root = rootRef.current?.getBoundingClientRect()
      const panel = panelRef.current?.getBoundingClientRect()
      if (!root || !panel) return
      const room = panel.top - root.top
      const height = Math.round(Math.max(150, Math.min(room * 0.86 - 14, 540, (root.width * 0.66) / COVER_RATIO)))
      const next = { width: Math.round(height * COVER_RATIO), height, x: root.width / 2, y: Math.max(height / 2 + 6, room / 2 - height * 0.03) }
      sizeRef.current = next
      setSize((current) => (current && current.width === next.width && current.height === next.height && current.x === next.x && current.y === next.y ? current : next))
    }
    measure()
    const observer = new ResizeObserver(measure)
    if (rootRef.current) observer.observe(rootRef.current)
    if (panelRef.current) observer.observe(panelRef.current)
    return () => observer.disconnect()
  }, [])

  const moveTo = useCallback((to: Partial<Pose>, ms: number, ease: Tween['ease'], done?: () => void) => {
    spinRef.current = 0
    poseRef.current.turn += swayNowRef.current
    swayNowRef.current = 0
    swayRef.current = false
    const from = { ...poseRef.current }
    tweenRef.current = { from, to: { ...from, ...to }, at: performance.now(), ms: reduced ? 0 : ms, ease, done }
  }, [reduced])

  // 近いほうへ回ったときの、その向きの角度
  const nearest = (angle: number) => angle + 360 * Math.round((poseRef.current.turn - angle) / 360)

  // 本を回しているあいだは、チャットの新着の知らせを待たせる（ボタンに重なるため。public/meguru/floating-chat.js）
  useEffect(() => {
    document.body.classList.add('has-turning-book')
    return () => document.body.classList.remove('has-turning-book')
  }, [])

  // ただひとつの requestAnimationFrame：姿勢を進めて、本を描く
  const introRef = useRef(false)
  useEffect(() => {
    if (!size || !ready || !look) return
    const scene = sceneRef.current
    const root = rootRef.current
    if (!scene || !root) return
    const solidBook = solidRef.current
    if (solidBook) solidBook.resize({ ...size, roomWidth: root.clientWidth, roomHeight: root.clientHeight })
    if (arrival === 'echo') {
      // 相棒を見せているあいだに、見えないところで一度描いておく（あらわれる瞬間に引っかからないように）
      solidBook?.draw({ ...IDLE, ...BORN, glow: 1 })
      return
    }
    const write = solidBook ? (pose: Pose, glow: number) => solidBook.draw({ ...pose, glow }) : paperWriter(bookRef.current, scene, size)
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
    let frame = 0
    let last = performance.now()
    let swayFrom = 0
    let drawn = ''
    // 描くのが間に合わない端末では、立体の本の細かさを下げる（2 回まで）
    let counted = 0
    let slow = 0
    let eased = 0
    const tick = (now: number) => {
      frame = window.requestAnimationFrame(tick)
      const gap = now - last
      const seconds = Math.min(0.05, gap / 1000)
      last = now
      const pose = poseRef.current
      const tween = tweenRef.current
      if (tween) {
        const p = tween.ms ? clamp((now - tween.at) / tween.ms, 0, 1) : 1
        const k = tween.ease(p)
        for (const key of Object.keys(pose) as (keyof Pose)[]) pose[key] = tween.from[key] + (tween.to[key] - tween.from[key]) * k
        if (p >= 1) {
          tweenRef.current = null
          swayFrom = now
          tween.done?.()
        }
      } else if (!dragRef.current && stageRef.current === 'table') {
        pose.turn += spinRef.current * seconds
        spinRef.current *= Math.exp(-seconds * 2.4)
        if (Math.abs(spinRef.current) < 3) spinRef.current = 0
        pose.tilt += (TILT_REST - pose.tilt) * (reduced ? 1 : 1 - Math.exp(-seconds * 4))
      }
      // まだふれていないあいだは、ごくゆっくり左右にゆれて、立体であることを知らせる
      const sway = swayRef.current && !tweenRef.current ? 5 * Math.sin((now - swayFrom) / 1500) : 0
      swayNowRef.current = sway
      const turn = pose.turn + sway
      // 止まっているあいだは、描き直さない
      const glow = bornRef.current ? 1 - clamp((now - bornRef.current - 120) / GLOW_MS, 0, 1) : 0
      const next = [turn, pose.tilt, pose.open, pose.x, pose.y, pose.scale, pose.flat, glow].map((value) => value.toFixed(3)).join()
      if (next === drawn) { counted = 0; slow = 0; return }
      drawn = next
      scene.style.transform = `translate3d(${pose.x.toFixed(2)}px, ${pose.y.toFixed(2)}px, 0) scale(${pose.scale.toFixed(4)})`
      write({ ...pose, turn }, glow)
      if (!solidBook) scene.style.filter = glow > 0 ? `brightness(${(1 + 2.6 * glow * glow).toFixed(3)})` : ''
      root.dataset.turn = turn.toFixed(1)        // いまの向き（動きの確認に使う）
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
  }, [size, ready, look, reduced, arrival, echoShown])

  // 本をひらく：正面へ向きなおりながら、開く演出の閉じた本の位置へ
  const openFront = useCallback(() => {
    if (stageRef.current !== 'table' || !sizeRef.current) return
    goStage('landing')
    setTouched(true)
    onSound('paper')
    const now = sizeRef.current
    const root = rootRef.current?.getBoundingClientRect()
    const spot = landing()
    const target = spot && root && spot.width > 40
      ? { x: spot.x + spot.width / 2 - root.x - now.x, y: spot.y + spot.height / 2 - root.y - now.y, scale: spot.width / now.width }
      : { x: 0, y: 0, scale: 1 }
    const turn = nearest(0)
    const far = Math.abs(turn - poseRef.current.turn)
    moveTo({ turn, tilt: 0, flat: 1, ...target }, 420 + far * 2.2, easeInOut, onLanded)
  }, [goStage, landing, moveTo, onLanded, onSound])

  // 裏表紙をひらいて、奥付を読む
  const openBack = useCallback(() => {
    if (stageRef.current !== 'table' || !sizeRef.current) return
    goStage('back')
    setTouched(true)
    onSound('paper')
    // 広い画面では、見開き（奥付のページと見返し）を画面のまん中へ。せまい画面では、奥付のページを
    const { width } = sizeRef.current
    const shift = -width * ((rootRef.current?.clientWidth ?? 0) > width * 2.1 ? 0.5 - SPINE * 0.62 : 0.03)
    moveTo({ turn: nearest(-180), tilt: 0 }, 520, easeInOut, () => {
      moveTo({ open: 1, x: shift }, 900, easeInOut, () => { onSound('card'); goStage('colophon') })
    })
  }, [goStage, moveTo, onSound])

  const closeBack = useCallback(() => {
    if (stageRef.current !== 'colophon') return
    goStage('closing')
    onSound('back')
    window.setTimeout(() => {
      moveTo({ open: 0, x: 0 }, 760, easeInOut, () => {
        moveTo({ turn: nearest(BACK_REST), tilt: TILT_REST }, 520, easeOut, () => goStage('table'))
      })
    }, reduced || !sheetRef.current ? 0 : 260)
  }, [goStage, moveTo, onSound, reduced])

  const turnOver = useCallback(() => {
    if (stageRef.current !== 'table') return
    setTouched(true)
    onSound('flip')
    // どちらへも、小口（4 色の筋）が前を通る向きに回る
    const now = poseRef.current.turn
    const goal = frontRef.current ? BACK_REST : FRONT_REST
    const turn = goal + 360 * Math.round((now - goal) / 360)
    moveTo({ turn, tilt: TILT_REST }, 1100, easeInOut)
  }, [moveTo, onSound])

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

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (stageRef.current !== 'table' || dragRef.current || !ready) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    const pose = poseRef.current
    // ゆれている途中でつかんだら、その向きのまま
    pose.turn += swayNowRef.current
    swayNowRef.current = 0
    swayRef.current = false
    tweenRef.current = null
    spinRef.current = 0
    dragRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, turn: pose.turn, tilt: pose.tilt, moved: false, samples: [{ x: event.clientX, at: event.timeStamp }] }
    try { event.currentTarget.setPointerCapture(event.pointerId) } catch { /* つかめなくても、動きは受けとれる */ }
  }
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || drag.id !== event.pointerId) return
    const dx = event.clientX - drag.x
    const dy = event.clientY - drag.y
    if (!drag.moved && Math.hypot(dx, dy) < TAP_SLOP) return
    if (!drag.moved) {
      drag.moved = true
      setTouched(true)
    }
    drag.samples.push({ x: event.clientX, at: event.timeStamp })
    if (drag.samples.length > 5) drag.samples.shift()
    // 本が大きいほど、同じ指の動きで回る角度を小さくする（本の幅だけ動かすと、およそ半回転）
    const per = TURN_PER_PX * clamp(330 / (sizeRef.current?.width ?? 330), 0.8, 1.7)
    poseRef.current.turn = drag.turn + dx * per
    poseRef.current.tilt = clamp(drag.tilt - dy * 0.22, -46, 34)
  }
  const onPointerEnd = (event: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const drag = dragRef.current
    if (!drag || drag.id !== event.pointerId) return
    dragRef.current = null
    if (drag.moved) {
      const first = drag.samples[0]
      const ms = event.timeStamp - first.at
      if (!reduced && !cancelled && ms > 0 && ms < 160) spinRef.current = clamp(((event.clientX - first.x) / ms) * 1000 * TURN_PER_PX, -900, 900)
      return
    }
    if (cancelled) return
    // タップ：本にふれたら、見えている側をひらく
    const area = sizeRef.current
    const root = rootRef.current?.getBoundingClientRect()
    if (!area || !root) return
    const inside = Math.abs(event.clientX - root.x - area.x) <= area.width / 2 + 12 && Math.abs(event.clientY - root.y - area.y) <= area.height / 2 + 14
    if (!inside) return
    if (frontRef.current) openFront()
    else openBack()
  }

  // 奥付の紙：本のいちばん後ろのページの位置から大きくなり、とじるとそこへもどる
  const [sheetFrom, setSheetFrom] = useState<string>()
  useLayoutEffect(() => {
    if (stage !== 'colophon' && stage !== 'closing') { setSheetFrom(undefined); return }
    const sheet = sheetRef.current
    const root = rootRef.current?.getBoundingClientRect()
    const place = pageRef.current?.getBoundingClientRect()
    const page = solidRef.current?.page() ?? (place && root ? { x: place.x - root.x, y: place.y - root.y, width: place.width, height: place.height } : null)
    if (!sheet || !page || !sheet.offsetWidth) return
    const box = { x: sheet.offsetLeft, y: sheet.offsetTop, width: sheet.offsetWidth, height: sheet.offsetHeight }
    setSheetFrom(`translate(${(page.x + page.width / 2 - box.x - box.width / 2).toFixed(1)}px, ${(page.y + page.height / 2 - box.y - box.height / 2).toFixed(1)}px) scale(${(page.width / box.width).toFixed(4)})`)
  }, [stage])
  useEffect(() => { if (stage === 'colophon') closeRef.current?.focus({ preventScroll: true }) }, [stage])

  const w = size?.width ?? 0
  const h = size?.height ?? 0
  const spine = w * SPINE
  const deep = w * THICKNESS
  const board = Math.max(2, w * BOARD)
  const top = h * 0.018            // 板から、ページの束が引っこんでいるぶん（天・地）
  const inner = w * 0.024          // 同じく小口
  const blockLeft = spine * 0.62   // ページの束は、丸い背の中まで入っている
  const blockWidth = w - inner - blockLeft
  const blockDeep = deep - board * 2
  const coverUrl = `url("${siteUrl(cover)}")`
  const backUrl = `url("${siteUrl(back)}")`
  const boardStyle = (z: number): CSSProperties => ({ left: spine, width: w - spine, height: h, backgroundImage: coverUrl, backgroundSize: `${w}px ${h}px`, transform: `translateZ(${z.toFixed(2)}px)` })
  const backStyle = (z: number): CSSProperties => ({ inset: 0, backgroundImage: backUrl, backgroundSize: '100% 100%', transform: `translateZ(${z.toFixed(2)}px) rotateY(180deg)` })
  const slices = Array.from({ length: SPINE_SLICES }, (_, index) => {
    const point = (k: number) => {
      const angle = (Math.PI * k) / SPINE_SLICES
      return { x: spine - spine * Math.sin(angle), z: (deep / 2) * Math.cos(angle) }
    }
    const a = point(index)
    const b = point(index + 1)
    const length = Math.hypot(a.x - b.x, a.z - b.z)
    const angle = (Math.atan2(a.z - b.z, a.x - b.x) * 180) / Math.PI
    // 絵の背（左のはしの 9.556%）を、表側から裏側へ、右から左の順に貼る
    const strip = SPINE_SLICES - 1 - index
    const wide = length + 0.8
    return {
      normal: -angle,
      style: {
        left: (a.x + b.x) / 2 - wide / 2, width: wide, height: h, backgroundImage: coverUrl,
        backgroundSize: `${(length * SPINE_SLICES) / SPINE}px ${h}px`, backgroundPosition: `${(-strip * length).toFixed(2)}px 0`,
        transform: `translateZ(${((a.z + b.z) / 2).toFixed(2)}px) rotateY(${(-angle).toFixed(2)}deg)`,
      } as CSSProperties,
    }
  })
  const legend = ASSETS.filter((id) => pages[id] > 0)
  // 本のページのままで字が読める大きさなら、奥付の紙を大きくしない
  const inPlace = (look === 'solid' ? w * 0.879 : blockWidth) >= 318
  const busy = stage !== 'table'
  const waiting = busy || arrival === 'echo'

  return createPortal(
    <>
    {!ready && !leaving && !echoShown && <p className={`bt-wait${reduced ? ' is-reduced' : ''}`} role="status">学びの書を取り出しています</p>}
    <div ref={rootRef} className={`bt-root${reduced ? ' is-reduced' : ''}${worn ? ' is-worn' : ''}${wear === 2 ? ' is-tattered' : ''}${ready && size && arrival === 'book' ? ' is-ready' : ''}${companion && echoShown ? ' is-born' : ''}${leaving ? ' is-leaving' : ''}${inPlace ? ' is-in-place' : ''}${look === 'solid' ? ' is-solid' : ''} is-${stage}`} style={{ '--bt-edge': edge ?? 'linear-gradient(90deg, #fbe3c2, #eab7c6 30%, #d495ab 70%, #b97d96)' } as CSSProperties}>
      <div className="bt-table" role="presentation" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={(event) => onPointerEnd(event, false)} onPointerCancel={(event) => onPointerEnd(event, true)} onLostPointerCapture={(event) => onPointerEnd(event, true)}>
        {size && (
          <div ref={sceneRef} className="bt-scene" aria-hidden="true" style={{ left: size.x - w / 2, top: size.y - h / 2, width: w, height: h, perspective: `${(w * 4).toFixed(0)}px` }}>
            <i className="bt-halo" />
            {look === 'paper' && <i className="bt-shadow" />}
            {look === 'paper' && <div ref={bookRef} className="bt-book">
              {/* 表紙の板（ふちの厚みは、同じ絵を少しずつうしろへ重ねて出す） */}
              <i className="bt-board" style={boardStyle(deep / 2 - board)} />
              <i className="bt-board" style={boardStyle(deep / 2 - board / 2)} />
              <div className="bt-board" data-normal="0" style={boardStyle(deep / 2)}><i className="bt-shade is-front" style={{ WebkitMaskImage: coverUrl, maskImage: coverUrl, WebkitMaskSize: `${w}px ${h}px`, maskSize: `${w}px ${h}px` }} /><span className="bt-shine is-front" style={{ WebkitMaskImage: coverUrl, maskImage: coverUrl, WebkitMaskSize: `${w}px ${h}px`, maskSize: `${w}px ${h}px` }}><i /></span></div>
              {/* 丸い背と、その上下のふた */}
              {[0, 1].map((bottom) => <i key={bottom} className="bt-cap" data-normal={bottom} data-flat="true" style={{ left: 0, width: spine * 1.06, height: deep, top: (bottom ? h - top * 0.25 : top * 0.25) - deep / 2, transform: `rotateX(${bottom ? -90 : 90}deg)` }} />)}
              {slices.map((slice, index) => <div key={index} className="bt-slice" data-normal={slice.normal} style={slice.style}><i className="bt-shade" /></div>)}
              {/* ページの束：小口・天・地。資産の割合が 4 色の筋で見える */}
              <div className="bt-edge" data-normal="90" style={{ left: w - inner - blockDeep / 2, top, width: blockDeep, height: h - top * 2, transform: 'rotateY(90deg)', '--ink': edgeInk(pages, '90deg'), '--lines': '90deg' } as CSSProperties}><i className="bt-ink" /><i className="bt-lines" /><i className="bt-shade" /></div>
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
                <div className="bt-board" data-normal="180" style={backStyle(-deep / 2)}><i className="bt-shade" style={{ WebkitMaskImage: backUrl, maskImage: backUrl, WebkitMaskSize: '100% 100%', maskSize: '100% 100%' }} /><span className="bt-shine" style={{ WebkitMaskImage: backUrl, maskImage: backUrl, WebkitMaskSize: '100% 100%', maskSize: '100% 100%' }}><i /></span></div>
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
          <button type="button" className="is-main" disabled={waiting} onClick={front ? openFront : openBack}>{front ? '本をひらく' : '奥付をひらく'}</button>
          <button type="button" disabled={waiting} onClick={turnOver}>{front ? '裏を見る' : '表を見る'}</button>
        </div>
        <p className={`bt-hint${touched ? ' is-done' : ''}`}>スライドで回す・タップでひらく</p>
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
    {companion && !echoGone && <EchoToBook companion={companion} book={size} pose={BORN} ready={ready} reduced={reduced} leaving={leaving} onShown={showEcho} onSound={onTransform} onBook={showBook} onDone={dropEcho} />}
    </>,
    document.body,
  )
}
