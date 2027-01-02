import type { ReaderPage } from './bookTypes'
import { hideFold, showFold, showUpTo, showWhole, standing, type FoldParts, type Slot } from './turnDom'
import { BACK, Fingers, type Point } from './turnFingers'
import { LeafPainter, SEAM, type AirLeaf, type Sheet } from './turnGl'
import { cornerBend, flatAt, fly, flownBend, heldBend, paperOf, pointUnder, progressOf, spaceAt, takeHold, takeRim, willTurn, type Flight, type Grip, type Paper } from './turnMotion'
import { canTakePictures, takePicture } from './turnPicture'
import { thickOf } from './turnFit'
import { PictureShelf } from './turnShelf'
import { clamp, limitTilt, mix, smooth, type Bend } from './turnShape'
import { layersFor, type PaperLayers, type WornPaper } from './wornPaper'

// ページをめくるしくみ（React の外で動く）。
//
// 紙（leaf）には、とじてある順に番号がある。見開きでは、紙 n の表が 2n ページ目（右）、裏が 2n+1 ページ目（左）。
// 一枚ずつのときは、紙 n の表が n ページ目で、裏は白い。
// first … 左に寝ている紙の数。air … 宙にある紙（番号の順に、すきまなく並ぶ）。target … すべて落ちついたとき、左に寝ている紙の数。
// 止まっているあいだは、ほんものの DOM だけが見えている。めくるあいだは、平らなところは DOM のまま変形だけで切り、
// 曲がったところと影を、一枚の canvas に描く（turnGl.ts）。WebGL が使えないときは、DOM を折り返す（turnDom.ts）。

export type TurnSound = 'lift' | 'sweep' | 'land' | 'riffle' | 'end'

export type BookState = {
  pages: readonly ReaderPage[]
  width: number
  height: number
  spread: boolean
  /** 束のいちばん厚いときの厚み（片がわ）と、一枚ずつの本を左へ寄せる幅（binding.ts の BookRim） */
  thick: number
  lean: number
  reduced: boolean
  active: boolean
  /** めくる紙の絵を用意してよいか */
  paint: boolean
  /** 傷んだ本の、紙の絵 */
  worn: WornPaper | null
  index: number
}

export type EngineHooks = {
  /** 落ちついたページ（見えているうちの、はじめのページ） */
  onIndex: (index: number) => void
  /** 紙が手をはなれて、向かうページが決まった（着くまえに、何ページ目かを見せられるように） */
  onHead: (index: number) => void
  /** 紙の音。strength は 0〜1、ms はその動きの長さ */
  onSound: (kind: TurnSound, strength: number, ms: number) => void
  onBusy: (busy: boolean) => void
  /** めくらないところ（まん中と、本の上下）を押した */
  onMiddle: () => void
  /** はじめ・おわりのキー（Home・End）で、離れたページへ移りたい */
  onFar: (index: number) => void
  /** 組んでおいてほしいページ。now … 動きだす紙に要るので、この場ですぐに組む */
  onNeed: (pages: readonly ReaderPage[], now: boolean) => void
}

type Print = {
  /** 何ページ目か（-1 = 刷っていない） */
  index: number
  /** 見返し（表紙のうらの紙） */
  end: boolean
  /** ぱらぱらめくるとちゅうの紙に貼る、ほかのページの絵（速くて、読めない） */
  other: string | null
  ink: number
}

type Leaf = {
  n: number
  mirror: boolean
  /** 左へ向かっている（着けば、めくり終えた紙になる） */
  left: boolean
  bend: Bend
  grip: Grip | null
  flight: Flight | null
  /** マウスが近づいて、角だけが浮いている */
  lift: { lower: boolean; reach: number; want: number } | null
  face: Print
  back: Print
  /** ぱらぱらめくるときの、とちゅうの紙（DOM のページを使わない） */
  ghost: boolean
  /** 本のはじめ・おわりで、たわむだけの紙 */
  give: boolean
  done: boolean
  speed: number
  rang: boolean
  /** 絵ができるまで、寝たまま待つ時間ののこり（ms。0 = もう動いてよい） */
  wait: number
  /** 動きだすときに鳴らす音 */
  sing: (() => void) | null
}

type Riffle = { to: number; left: boolean; waiting: Leaf[]; next: number; every: number; span: number }
type Fade = { to: number; at: number | null; since: number; old: Slot[] }

const SHADE_AFTER = 34
const MELT = 96
const MOST_LEAVES = 5
/** めくる紙の絵がまだないとき、できあがりを待つ長さ（ms）。待ちきれなければ、白い紙のままめくり、できたところで刷りを浮かびあがらせる */
const PATIENCE = 400
const KEY_GAP = 125
/** 宙の紙が、ページの外へふくらんで見えるぶん（横と、上下のページの高さに対する割合） */
const BLEED = 76
const HIGH = 0.2
/** 一枚ずつのとき、とじ目の左に見えている、めくり終えた紙の幅 */
const PAST = 22

/** めくる紙の絵の細かさは、画面の画素に合わせる（ここまで）。コマが追いつかない機種では、下げる */
const FINEST = 3
/** コマの間隔がこれより長ければ、追いついていない（ms） */
const SLOW = 23

type Painted = { painter: LeafPainter; shelf: PictureShelf; density: number }
/** 見返しの絵の、棚での名前（本のはじめとおわりにいるときだけ、用意する） */
const END = { left: '|end-left', right: '|end-right' }

const same = (a: readonly ReaderPage[], b: readonly ReaderPage[]) => a.length === b.length && a.every((value, i) => value === b[i])
/** ページ割りが変わったあとの、同じページの番号。なくなっていたら、同じ章のいちばん近いページ */
function findPage(pages: readonly ReaderPage[], page: ReaderPage | undefined): number {
  if (!page) return -1
  const at = pages.findIndex((item) => item.key === page.key)
  if (at >= 0) return at
  let best = -1
  pages.forEach((item, i) => { if (item.section === page.section && item.part <= page.part) best = i })
  return best
}

export class TurnEngine {
  private hooks: EngineHooks
  private state: BookState
  private paper: Paper
  private root: HTMLElement | null = null
  private box: HTMLElement | null = null
  private bed: HTMLElement | null = null
  private fold: FoldParts | null = null
  private slots = new Map<string, Slot>()
  private stamps = new Map<string, number>()
  private fingers: Fingers | null = null

  private first = 0
  private target = 0
  private air: Leaf[] = []
  /** 着いて、DOM になじんでいくところの紙 */
  private melting: { leaf: Leaf; at: number }[] = []
  private riffle: Riffle | null = null
  private fade: Fade | null = null
  private later: (() => void) | null = null
  /** 静止設定のとき、持ったつもりの紙（描かない）。はなしたとき、めくるかどうかを、いつもと同じに決めるため */
  private sham: Leaf | null = null
  /** 読みすすむ向き（プラス = 次へ）。その向きの紙を、一枚多く用意しておく */
  private heading = 2

  private raf = 0
  /** 一コマを進めているところ */
  private stepping = false
  private clock = 0
  private last = 0
  private busy = false
  private told = -1
  private toldAt = 0
  /** 知らせたけれど、まだ親から返ってきていないページ */
  private echoes: string[] = []
  /** 親がいま指しているページ */
  private asked: string | undefined
  /** めくっているあいだに変わったページ割り（着いてから入れかえる） */
  private pending: BookState | null = null
  private need: readonly ReaderPage[] = []
  private near = false
  private lastTurn = 0
  private drawn = ''
  /** DOM で折りかえしている紙（裏のページを、一コマかくし終えたもの） */
  private folding: Leaf | null = null

  private painter: LeafPainter | null = null
  private shelf: PictureShelf | null = null
  private tone: [number, number, number] = [0.973, 0.941, 0.867]
  private density = 1
  private finest = FINEST
  private pace = { sum: 0, count: 0, slow: 0 }
  /** いつものコマの長さ（ms。ならした値） */
  private beat = 16.7
  /** つづけて WebGL を失った回数（多すぎたら、あきらめる） */
  private losses = 0
  private madeAt = 0
  private wokeAt = -1e6
  private making = 0
  private building = false
  private look = ''
  /** 本の原点（とじ目の上のはし）：置いた箱の中での位置と、画面の中での位置 */
  private origin = { x: 0, y: 0 }
  private seat = { x: 0, y: 0 }
  /** 紙が見えてよい範囲（本の原点から） */
  private sight = { left: 0, top: 0, right: 0, bottom: 0 }
  private timers = new Set<number>()
  private cleanups: (() => void)[] = []

  constructor(state: BookState, hooks: EngineHooks) {
    this.state = state
    this.hooks = hooks
    this.paper = paperOf(state.width, state.height, state.spread)
    this.first = this.target = this.turnedAt(state.index)
    this.told = this.index
    this.asked = state.pages[state.index]?.key
    this.need = this.pagesAround()
  }

  // ---------- 番号 ----------

  private get count() { return this.state.pages.length }
  /** 紙の数と、めくれる数 */
  private get leaves() { return this.state.spread ? Math.ceil(this.count / 2) : this.count }
  private get most() { return this.state.spread ? Math.floor(this.count / 2) : Math.max(0, this.count - 1) }
  /** そのページが見えているとき、左に寝ている紙の数 */
  private turnedAt(index: number) { const at = clamp(Math.round(index) || 0, 0, Math.max(0, this.count - 1)); return this.state.spread ? (at + 1) >> 1 : at }
  private indexAt(turned: number) { return this.state.spread ? Math.max(0, turned * 2 - 1) : turned }
  /** 紙 n の右のページ・左のページ（なければ -1） */
  private rightOf(n: number) { const at = this.state.spread ? n * 2 : n; return n >= 0 && at < this.count ? at : -1 }
  private leftOf(n: number) { const at = n * 2 + 1; return this.state.spread && n >= 0 && at < this.count ? at : -1 }

  /** いま見えている（または向かっている）ページ */
  get index() { return this.indexAt(this.target) }
  get isBusy() { return this.busy }
  get pages(): readonly ReaderPage[] { return this.need }

  // ---------- 本につなぐ・はずす ----------

  attach(root: HTMLElement) {
    const find = (name: string) => { const item = root.querySelector<HTMLElement>(name); if (!item) throw new Error(`${name} がない`); return item }
    this.root = root
    this.box = find('.pt-book')
    this.bed = find('.pt-bed')
    this.fold = { flap: this.slotIn('', find('.pt-flap')), cast: find('.pt-cast') }
    this.fingers = new Fingers(root, {
      // 紙が動いているあいだは、置き場所を測りなおさない（一コマごとの手間を増やさない）
      where: (x, y) => {
        if (!this.air.length && this.bed) { const rect = this.bed.getBoundingClientRect(); this.seat = { x: rect.left, y: rect.top } }
        return { x: x - this.seat.x, y: y - this.seat.y }
      },
      press: () => this.arm(),
      grab: (point, way) => this.grab(point, way),
      drag: (point) => this.drag(point),
      drop: (speed, swipe) => this.drop(speed, swipe),
      cancel: () => this.cancel(),
      flick: (way) => this.turn(way),
      catch: (point) => this.catch(point),
      tap: (point) => this.tap(point),
      turns: (point) => this.wayAt(point) !== 0,
      hover: (point) => this.hover(point),
      flatten: () => { const up = this.air.some((leaf) => leaf.lift); if (up) this.lower(null, true); return up },
      key: (move, again) => this.key(move, again),
      edge: () => ({ from: this.state.spread ? -this.paper.W : 0, to: this.paper.W, height: this.paper.H, spread: this.state.spread }),
      active: () => this.state.active && this.count > 0,
    })
    const watch = new ResizeObserver(() => this.place())
    watch.observe(root)
    const eyes = new MutationObserver((list) => this.changed(list))
    this.eyes = eyes
    for (const slot of this.slots.values()) this.watchSheet(slot)
    const hidden = () => {
      if (document.hidden) { if (this.air.length || this.fade) this.settleNow(); return }
      // ほかのアプリを見ているあいだに、WebGL を取りあげられていたら、作りなおす（iPhone では、よくある）
      this.wokeAt = performance.now()
      if (this.painter?.lost) this.dropPainter()
      this.remakeLater()
    }
    const fonts = () => this.staleAll()
    document.addEventListener('visibilitychange', hidden)
    document.fonts?.addEventListener('loadingdone', fonts)
    this.cleanups.push(() => watch.disconnect(), () => { eyes.disconnect(); this.eyes = null }, () => document.removeEventListener('visibilitychange', hidden), () => document.fonts?.removeEventListener('loadingdone', fonts))
    this.place(true)
    this.arrange()
    this.turnStacks()
    this.wait(120, () => { this.near = true; this.askPages() })
    this.wait(60, () => void this.makePainter())
  }

  detach() {
    cancelAnimationFrame(this.raf)
    this.raf = 0
    this.timers.forEach((timer) => window.clearTimeout(timer))
    this.timers.clear()
    this.cleanups.forEach((clean) => clean())
    this.cleanups = []
    this.fingers?.dispose()
    this.fingers = null
    this.making += 1
    this.openGate()
    this.air = []
    this.melting = []
    this.riffle = null
    this.fade = null
    this.later = null
    this.sham = null
    this.dropPainter()
    this.root?.classList.remove('is-armed', 'is-busy', 'is-holding', 'is-firm')
    this.root = this.box = this.bed = null
    this.fold = null
    this.pending = null
    this.placed = ''
    this.near = false
    this.busy = false
  }

  private wait(ms: number, run: () => void) {
    const timer = window.setTimeout(() => { this.timers.delete(timer); run() }, ms)
    this.timers.add(timer)
    return timer
  }

  private slotIn(key: string, root: HTMLElement): Slot {
    const clip = root.querySelector<HTMLElement>('.pt-clip')
    const hold = root.querySelector<HTMLElement>('.pt-hold')
    const shade = root.querySelector<HTMLElement>('.pt-shade')
    const tint = root.querySelector<HTMLElement>('.pt-tint')
    if (!clip || !hold || !shade || !tint) throw new Error('ページの箱がそろっていない')
    return { index: -1, key, right: true, root, clip, hold, shade, tint }
  }

  /** React が組んだページの箱を受けとる */
  addSlot(key: string, root: HTMLElement): () => void {
    const slot = this.slotIn(key, root)
    this.slots.set(key, slot)
    this.stamps.set(key, (this.stamps.get(key) ?? 0) + 1)
    this.watchSheet(slot)
    if (this.bed) this.soon()
    return () => { if (this.slots.get(key) === slot) this.slots.delete(key) }
  }

  /** ページの中の変わりごとだけを見はる（めくる動きで箱の変形が変わるのは、数えない） */
  private eyes: MutationObserver | null = null
  private watchSheet(slot: Slot) {
    const sheet = slot.hold.querySelector('.pt-sheet')
    if (sheet) this.eyes?.observe(sheet, { subtree: true, childList: true, attributes: true, characterData: true })
  }

  private slotAt(index: number): Slot | null {
    const page = this.state.pages[index]
    const slot = page && this.slots.get(page.key)
    if (!slot) return null
    slot.index = index
    slot.right = !this.state.spread || index % 2 === 0
    return slot
  }

  /** 箱が増えたら、次のコマの前に、まとめて並べなおす */
  private queued = false
  private soon() {
    if (this.queued) return
    this.queued = true
    queueMicrotask(() => { this.queued = false; if (this.bed) { this.arrange(); this.wish() } })
  }

  // ---------- 本の中身・大きさが変わったとき ----------

  setHooks(hooks: EngineHooks) { this.hooks = hooks }

  setBook(next: BookState) { this.adopt(next, false) }

  /** now … React の描いている途中ではないので、要るページをその場で組める */
  private adopt(next: BookState, now: boolean) {
    const old = this.state
    if (next === old) return
    const resized = next.width !== old.width || next.height !== old.height || next.spread !== old.spread
    const other = next.pages !== old.pages
    if (!next.active || next.reduced !== old.reduced) this.lower(null)
    // めくっているとちゅうでページ割りだけが変わったら、着いてから入れかえる（紙が、途中で別のページにならないように）
    if (this.moving && !resized && (other || this.pending)) {
      this.pending = next
      this.state = { ...old, reduced: next.reduced, active: next.active, paint: next.paint, worn: next.worn }
      this.allow(old.paint)
      return
    }
    this.pending = null
    const wished = next.pages[next.index]
    const moved = next.index !== old.index && wished?.key !== this.asked && !this.isEcho(next, wished)
    this.asked = wished?.key
    const here = old.pages[this.index]
    const secret = this.index !== this.told
    if (resized) this.settleNow(true)
    this.state = next
    this.allow(old.paint)
    if (resized) this.paper = paperOf(next.width, next.height, next.spread)
    let turned = this.target
    // 大きさが変わったときは、文字の位置で場所を覚えている親のほうが正しい（親がまだ知らない動きのほかは）
    if (moved || (resized && !secret)) turned = this.turnedAt(next.index)
    else if (other || resized) { const at = findPage(next.pages, here); turned = this.turnedAt(at >= 0 ? at : next.index) }
    turned = Math.min(turned, this.most)
    if (turned !== this.target) {
      this.settleNow(true)
      this.first = this.target = turned
    }
    if (!secret) this.told = this.index
    if (!this.bed) { this.need = this.pagesAround(); return }
    if (resized) { this.remake(); this.place(true) }
    if (resized || other || moved) { this.askPages(now); this.arrange(); this.turnStacks(); this.wish() }
    if (secret && resized) this.tell()
  }

  /** 知らせたページが、そのまま返ってきただけか。白いページは、親のほうで同じ章のとなりのページとして覚えることがある */
  private isEcho(next: BookState, wished: ReaderPage | undefined): boolean {
    if (!wished) return false
    const at = this.echoes.indexOf(wished.key)
    if (at >= 0) { this.echoes.splice(0, at + 1); return true }
    const told = next.pages[this.told]
    return performance.now() - this.toldAt < 1500 && told?.section === wished.section && Math.abs(next.index - this.told) <= 1
  }

  /** 本を、部屋のまん中（一枚ずつのときは、lean だけ左）に置く。文字がにじまないように、画素の境い目に合わせる */
  private place(force = false) {
    const { root, box, state } = this
    if (!root || !box) return
    const width = root.clientWidth
    const height = root.clientHeight
    if (!width || !height) return
    const rect = root.getBoundingClientRect()
    const ratio = window.devicePixelRatio || 1
    const plain = Math.abs(rect.width - root.offsetWidth) < 0.5
    // 画素の比が整数なら、CSS の 1px ごとに置く（端数で置くと、とじ目で、紙と紙のあいだが 1 画素あくことがある）
    const fine = Number.isInteger(ratio) ? 1 : ratio
    const snap = (edge: number, at: number) => (plain ? Math.round((edge + at) * fine) / fine - edge : Math.round(at))
    const x = snap(rect.left, state.spread ? width / 2 : (width - state.width) / 2 - state.lean)
    const y = snap(rect.top, (height - state.height) / 2)
    const key = [x, y, width, height, ratio, state.width, state.height].map((value) => value.toFixed(3)).join('/')
    if (key === this.placed && !force) return
    if (key !== this.placed && (this.air.length || this.fade)) this.settleNow()
    this.placed = key
    this.origin = { x, y }
    this.seat = { x: rect.left + x, y: rect.top + y }
    this.sight = plain ? this.sightNow(root) : { left: -x, top: -y, right: width - x, bottom: height - y }
    box.style.left = `${x}px`
    box.style.top = `${y}px`
    box.style.setProperty('--pt-gap', `${state.spread ? 0 : clamp(x, 0, PAST)}px`)
    // 広い画面の一枚ずつの本：左のはしが見えるので、とじ目の少し向こうで、本を終わらせる（page-turn.css）
    root.classList.toggle('is-half', !state.spread && x > PAST)
    root.classList.toggle('is-firm', ratio < 2)
    this.setStage()
  }
  private placed = ''

  /** 紙が見えてよい範囲：画面と、とちゅうで切っている箱の、いちばんせまいところ。めくれた紙は、置いた箱の外へも少しはみ出してよい */
  private sightNow(root: HTMLElement) {
    const { x, y } = this.seat
    const page = document.documentElement
    const seen = { left: 0, top: 0, right: page.clientWidth, bottom: page.clientHeight }
    for (let above = root.parentElement; above && above !== document.body && above !== page; above = above.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(above)
      if (overflowX === 'visible' && overflowY === 'visible') continue
      const rect = above.getBoundingClientRect()
      seen.left = Math.max(seen.left, rect.left)
      seen.top = Math.max(seen.top, rect.top)
      seen.right = Math.min(seen.right, rect.right)
      seen.bottom = Math.min(seen.bottom, rect.bottom)
    }
    return { left: seen.left - x, top: seen.top - y, right: seen.right - x, bottom: seen.bottom - y }
  }

  /** 描く範囲：本と、そのまわり少しだけ（広い画面で、大きな canvas を持たないように） */
  private setStage() {
    const { root, painter, state, origin, sight, density } = this
    if (!root || !painter) return
    const ratio = window.devicePixelRatio || 1
    const snap = (value: number) => Math.round(value * ratio) / ratio
    const past = state.spread ? state.width : clamp(origin.x, 0, PAST)
    const high = Math.max(BLEED, state.height * HIGH)
    const left = snap(Math.max(sight.left, -past - BLEED))
    const top = snap(Math.max(sight.top, -high))
    const right = Math.min(sight.right, state.width + BLEED)
    const bottom = Math.min(sight.bottom, state.height + high)
    painter.setStage({
      left, top, width: right - left, height: bottom - top, density, pageWidth: state.width, pageHeight: state.height, spread: state.spread,
      paperLeft: -past, fadeLeft: state.spread || -sight.left <= PAST ? -1e5 : -past,
    })
    const { canvas } = painter
    canvas.style.left = `${origin.x + left}px`
    canvas.style.top = `${origin.y + top}px`
    canvas.style.width = `${canvas.width / density}px`
    canvas.style.height = `${canvas.height / density}px`
  }

  // ---------- WebGL と絵 ----------

  /** WebGL のしたく。できるまでと、できないときは、DOM の折り返しでめくる */
  private async makePainter() {
    if (this.painter || !this.bed || this.losses > 2) return
    this.making += 1
    this.openGate()
    const turn = this.making
    this.building = true
    try { await this.build(() => turn === this.making && this.bed !== null) } finally { if (turn === this.making) this.building = false }
  }

  private async build(current: () => boolean) {
    if (!(await canTakePictures()) || !current()) return
    let made: Painted | null = null
    try { made = await this.paintKit(current) } catch { this.losses = 9 }
    if (!made) return
    // めくっているとちゅうで、描きかたを替えない
    while (current() && (this.air.length || this.fade)) await new Promise((ok) => window.setTimeout(ok, 90))
    if (!current() || made.painter.lost) { this.scrap(made); return }
    this.painter = made.painter
    this.madeAt = performance.now()
    this.shelf = made.shelf
    this.density = made.density
    this.look = this.lookNow()
    this.tone = this.toneNow()
    this.painter.torn = this.state.worn !== null
    this.setStage()
    this.root?.classList.add('is-painted')
    this.arrange()
    this.wish()
  }

  /** 絵を用意してよくなるのを待っているところ */
  private gate: (() => void)[] = []
  private openGate() { this.gate.splice(0).forEach((open) => open()) }
  /** 用意してよくなったら始め、だめになったら手放す（描く道具だけは、作りなおしておく） */
  private allow(before: boolean) { if (this.state.paint) this.openGate(); else if (before) this.remake() }

  private async paintKit(current: () => boolean): Promise<Painted | null> {
    const canvas = document.createElement('canvas')
    canvas.className = 'pt-air'
    canvas.setAttribute('aria-hidden', 'true')
    const painter = new LeafPainter(canvas)
    painter.warm()
    // 描く道具だけは先に作っておき、場所をとる絵と大きな canvas は、用意してよくなってから
    if (!this.state.paint) {
      await new Promise<void>((open) => this.gate.push(open))
      if (!current() || painter.lost) { painter.dispose(); if (current()) this.remakeLater(300); return null }
    }
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault()
      if (this.painter !== painter) return
      // 離れているあいだに失うのは、数えない。できてすぐに、つづけて失うときだけ、あきらめる
      const now = performance.now()
      if (!document.hidden && now - this.wokeAt > 3000) this.losses = now - this.madeAt > 20000 ? 1 : this.losses + 1
      this.dropPainter()
      this.remakeLater(1600)
    })
    // 戻ってきたら、はじめから作りなおす
    canvas.addEventListener('webglcontextrestored', () => { canvas.remove(); this.remakeLater(0) })
    const { width, height } = this.state
    const density = Math.min(window.devicePixelRatio || 1, this.finest)
    const shelf = new PictureShelf(painter, { width, height, density }, {
      find: (key) => {
        const end = key === END.left ? '.pt-end.is-left' : key === END.right ? '.pt-end.is-right' : null
        const source = end ? this.bed?.querySelector<HTMLElement>(end) : this.slots.get(key)?.hold.querySelector<HTMLElement>('.pt-sheet')
        return source ? { key, source, stamp: this.stamps.get(key) ?? 0, paper: this.sheetArt(source) } : null
      },
      quiet: () => !this.moving,
      arrived: () => { this.drawn = ''; if (this.air.length) this.run() },
      broken: () => { if (this.painter === painter) { this.losses = 9; this.dropPainter() } },
    })
    const plain = async (name: string) => { const source = current() ? this.bed?.querySelector<HTMLElement>(name) : null; const image = source && await takePicture(source, width, height, density); return source && image && current() ? shelf.upload(image, this.sheetArt(source)) : null }
    const left = await plain('.pt-blank.is-left')
    const right = await plain('.pt-blank.is-right')
    if (!left || !right || !this.root) { shelf.dispose(); painter.dispose(); return null }
    painter.setBlanks(left, right)
    // 前に失ったものが、残っていたら片づける
    this.root.querySelectorAll('.pt-air').forEach((old) => old.remove())
    this.root.append(canvas)
    return { painter, shelf, density }
  }

  private scrap(kit: Painted) { kit.shelf.dispose(); kit.painter.canvas.remove(); kit.painter.dispose() }

  /** WebGL がないままなら、少しあとで作りなおす（戻ってきた知らせが来ない機種でも、もどれるように） */
  private remakeLater(ms = 500) { if (!this.painter) this.wait(ms, () => { if (!this.painter && !this.building) void this.makePainter() }) }

  /** 大きさ・紙の見た目が変わったら、絵をすべて撮りなおす */
  private remake() {
    this.making += 1
    this.openGate()
    this.dropPainter()
    this.wait(80, () => void this.makePainter())
  }

  /** めくり終えるたびに、コマが追いついていたかを見る。遅ければ、めくる紙の絵だけを、少しあらくする（止まっているページは、いつもくっきり） */
  private judge() {
    const { sum, count } = this.pace
    // コマが少なすぎるうちは、次にめくるぶんと合わせて見る
    if (count < 14) return
    this.pace.sum = this.pace.count = 0
    const gap = sum / count
    if (!this.painter || gap < SLOW || this.density <= 1) return
    // 何も描かないコマも同じくらい遅いなら、機種の都合（省電力など）なので、あらくしても速くならない
    let from = 0
    let n = 0
    const look = (now: number) => {
      if (this.raf || !this.painter) return
      if (!n) from = now
      n += 1
      if (n < 8) { requestAnimationFrame(look); return }
      if ((now - from) / 7 > gap * 0.72) return
      this.pace.slow += 1
      if (this.pace.slow < 2) return
      this.pace.slow = 0
      this.finest = this.density > 2 ? 2 : this.density > 1.5 ? 1.5 : 1
      this.remake()
    }
    requestAnimationFrame(look)
  }

  /** WebGL をやめて、DOM の折り返しにもどる（めくっているとちゅうでも、止まらない） */
  private dropPainter() {
    const { painter, shelf } = this
    this.root?.classList.remove('is-painted')
    this.painter = null
    this.shelf = null
    this.drawn = ''
    // 浮いた角は、canvas でしか描けない
    if (this.bed) this.lower(null, true)
    if (!painter || !shelf) return
    if (painter.lost) { shelf.dispose(); painter.canvas.style.visibility = 'hidden' } else this.scrap({ painter, shelf, density: this.density })
    this.melting = []
    if (this.riffle || this.air.length > 1) this.settleNow()
    else if (this.air.length) { this.arrange(); this.run() }
  }

  /** 傷んだ本の、そのページに敷く紙の絵（pageTurn.tsx が付けた印で決める） */
  private sheetArt(sheet: HTMLElement): PaperLayers | null {
    const { worn } = this.state
    return worn && layersFor(worn, sheet.classList.contains('is-left') ? 'left' : 'right', sheet.dataset.leaf === 'odd')
  }

  /** 紙の見た目を決めているもの（かすれた紙になったら、絵を撮りなおす） */
  private lookNow() { return `${/\bpages-\S+/.exec(this.root?.closest('.echo-archive-app')?.className ?? '')?.[0] ?? ''}|${this.root?.dataset.ruin ?? ''}|${this.root?.className.replace(/ ?is-(armed|busy|grab|holding|firm|painted|zoomed)/g, '') ?? ''}` }
  /** 紙の色（page-turn.css が、白い紙の字の色に入れてある --pt-paper） */
  private toneNow(): [number, number, number] {
    const sheet = this.bed?.querySelector<HTMLElement>('.pt-blank.is-right')
    const found = sheet && /rgba?\(([\d.]+), ?([\d.]+), ?([\d.]+)/.exec(getComputedStyle(sheet).color)
    return found ? [Number(found[1]) / 255, Number(found[2]) / 255, Number(found[3]) / 255] : [0.973, 0.941, 0.867]
  }

  private staleAll() {
    for (const key of this.stamps.keys()) this.stamps.set(key, (this.stamps.get(key) ?? 0) + 1)
    this.fingers?.forget()
    this.wish()
  }

  /** ページの中が変わった（付箋をはがした、など）。そのページの絵を撮りなおす */
  private changed(list: MutationRecord[]) {
    const keys = new Set<string>()
    for (const { target } of list) {
      const item = target instanceof Element ? target : target.parentElement
      const sheet = item?.closest('.pt-sheet')
      const key = sheet && item?.closest<HTMLElement>('.pt-slot')?.dataset.key
      if (key) keys.add(key)
    }
    if (!keys.size) return
    this.fingers?.forget()
    keys.forEach((key) => this.stamps.set(key, (this.stamps.get(key) ?? 0) + 1))
    this.wish()
  }

  /** 用意しておきたい絵を、棚に頼む */
  private wish(now = false) {
    const { shelf, target } = this
    if (!shelf) return
    const { spread, pages } = this.state
    // 進む向きの紙と、もどる向きの紙を一枚ずつ。そのあと、進む向きをもう二枚。場所があれば、もどる向きも
    const near = this.leavesNear().flatMap((n) => (n < target ? [this.leftOf(n), this.rightOf(n)] : [this.rightOf(n), this.leftOf(n)])).filter((index) => index >= 0 && index < pages.length)
    near.length = Math.min(near.length, Math.max(spread ? 8 : 5, shelf.fits))
    // まず、絵を待っている紙の、見えている面（先に動く紙から）。飛んでいる紙は、いちばん上になる紙の、着いたときに見える面から
    const flying = [
      ...this.air.filter((leaf) => leaf.wait > 0).sort((a, b) => Math.abs(b.n + 0.5 - target) - Math.abs(a.n + 0.5 - target)).map((leaf) => leaf.face.index),
      ...[...this.air, ...(this.riffle?.waiting ?? [])]
        .sort((a, b) => Math.abs(a.n + 0.5 - target) - Math.abs(b.n + 0.5 - target))
        .flatMap((leaf) => (leaf.left === leaf.mirror ? [leaf.face.index, leaf.back.index] : [leaf.back.index, leaf.face.index])),
    ]
    const keysOf = (list: number[]) => [...new Set(list)].filter((index) => index >= 0 && index < pages.length).map((index) => pages[index].key)
    // 本のはじめとおわりでは、たわませる見返しも
    const ends = target <= 0 || (target >= this.most && target >= this.leaves) ? [END.left, END.right] : []
    shelf.want([...keysOf([...flying, ...near]), ...ends], new Set(keysOf([...flying, ...(now ? near.slice(0, spread ? 4 : 2) : [])])))
  }

  /** めくるしたく：動きそうなページを、あらかじめ別の層に描いておく */
  private disarm = 0
  private arm() {
    if (!this.root) return
    if (!this.air.length && !this.fade) this.place()
    if (!this.root.classList.contains('is-armed')) this.root.classList.add('is-armed')
    window.clearTimeout(this.disarm)
    this.timers.delete(this.disarm)
    this.disarm = this.wait(2600, () => { if (this.moving || this.fingers?.pressed) this.arm(); else this.root?.classList.remove('is-armed') })
    if (this.painter && this.look !== this.lookNow() && !this.air.length) { this.remake(); return }
    this.wish(true)
  }

  // ---------- 組んでおくページ ----------

  /** 見えている（またはこれから見える）ページ */
  private inSight(): number[] {
    const { first, air, riffle } = this
    const list = [this.leftOf(first - 1), this.rightOf(first + (riffle ? 0 : air.length)), this.rightOf(this.target), this.leftOf(this.target - 1)]
    for (const leaf of [...air, ...(riffle?.waiting ?? [])]) list.push(leaf.face.index, leaf.back.index)
    return list.filter((index) => index >= 0 && index < this.count)
  }

  /** 用意しておく紙（大事な順）。読みすすむ向きを、一枚多く */
  private leavesNear(): number[] {
    const { target } = this
    // 見開きでは、右に寝ているいちばん上が target、左のいちばん上が target - 1
    return this.heading >= 0 ? [target, target - 1, target + 1, target + 2, ...(this.state.spread ? [] : [target + 3]), target - 2] : [target - 1, target, target - 2, target - 3, target + 1]
  }

  private pagesAround(): ReaderPage[] {
    const set = new Set(this.inSight())
    if (this.near) for (const n of this.leavesNear()) for (const index of [this.rightOf(n), this.leftOf(n)]) if (index >= 0) set.add(index)
    return [...set].sort((a, b) => a - b).map((index) => this.state.pages[index])
  }

  private askPages(now = false) {
    const next = this.pagesAround()
    if (same(next, this.need)) return
    this.need = next
    this.hooks.onNeed(next, now)
  }

  /** 動きだす紙に要るページが、まだ組んでなければ、すぐに組む。足りていれば、動いているあいだは何も組まない */
  private askNow() { if (this.inSight().some((index) => !this.slotAt(index))) this.askPages(true) }

  // ---------- 紙 ----------

  private get moving() { return this.air.some((leaf) => !leaf.lift) || this.fade !== null }

  private printOf(n: number, right: boolean): Print {
    const none = n < 0 || n >= this.leaves
    return { index: none ? -1 : right ? this.rightOf(n) : this.leftOf(n), end: none, other: null, ink: 0 }
  }

  private makeLeaf(n: number, mirror: boolean, lying: 'left' | 'right'): Leaf {
    const { W, H, L } = this.paper
    const front = this.printOf(n, true)
    const reverse = this.printOf(n, false)
    const leaf: Leaf = {
      n, mirror, left: lying === 'left', bend: { T: flatAt(this.paper, (lying === 'left') === mirror ? 'before' : 'after'), L, phi: 0, yc: H * 0.8, W, H },
      grip: null, flight: null, lift: null, face: mirror ? reverse : front, back: mirror ? front : reverse, ghost: false, give: false, done: false, speed: 0, rang: false, wait: 0, sing: null,
    }
    this.inkIn(leaf)
    return leaf
  }

  /** 動きだすとき：絵のある面は、はじめから刷ってある */
  private inkIn(leaf: Leaf) { for (const print of [leaf.face, leaf.back]) if (this.sheetOf(print, true)) print.ink = 1 }

  private sheetOf(print: Print, right: boolean): Sheet | null {
    const key = print.end ? (right ? END.right : END.left) : print.index >= 0 ? this.state.pages[print.index]?.key : print.other
    return (key && this.shelf?.get(key)) || null
  }

  private leafAt(n: number) { return this.air.find((leaf) => leaf.n === n) }

  /** 紙 n を、寝ているところから宙に出す */
  private raise(n: number, lying: 'left' | 'right', give = false): Leaf {
    const neighbour = lying === 'left' ? this.air[0] : this.air.at(-1)
    // となりの紙がまだ宙にあるときは、同じ向きに曲げる（紙どうしが、ぶつかって見えないように）
    const busy = neighbour && !neighbour.lift && progressOf(this.paper, neighbour.bend.T) > 0.12 && progressOf(this.paper, neighbour.bend.T) < 0.94
    const mirror = this.state.spread && (busy ? neighbour.mirror : lying === 'left')
    const leaf = this.makeLeaf(n, mirror, lying)
    leaf.give = give
    if (lying === 'left') { this.air.unshift(leaf); this.first -= 1 } else this.air.push(leaf)
    this.askNow()
    this.arrange()
    return leaf
  }

  private side(leaf: Leaf, left: boolean): 'before' | 'after' { return left === leaf.mirror ? 'before' : 'after' }

  private launch(leaf: Leaf, left: boolean, more: { speed?: number; span?: number; lean?: number; swell?: number } = {}) {
    const to = this.side(leaf, left)
    if (more.lean && leaf.bend.phi === 0) leaf.bend = { ...leaf.bend, yc: this.paper.H * (more.lean > 0 ? 0.8 : 0.2) }
    leaf.left = left
    leaf.grip = null
    leaf.lift = null
    leaf.done = false
    leaf.wait = 0
    leaf.flight = fly(this.paper, leaf.bend, to, this.clock, more)
    this.run()
    return leaf.flight.glide.span
  }

  private setBusy(busy: boolean) {
    if (busy === this.busy) return
    this.busy = busy
    if (busy) this.fingers?.unmark()
    this.root?.classList.toggle('is-busy', busy)
    this.hooks.onBusy(busy)
  }

  // ---------- めくる ----------

  /** 一枚めくる（1 = 次へ、-1 = 前へ）。lean は、先に行く角（1 = 下、-1 = 上） */
  turn(step: 1 | -1, lean = 1) {
    if (!this.bed || !this.count) return
    if (this.riffle || (this.fade && !this.state.reduced)) { this.later = () => this.turn(step, lean); this.hurry(); return }
    if (this.held) return
    this.arm()
    this.lastTurn = performance.now()
    const n = step > 0 ? this.target : this.target - 1
    if (step > 0 ? n >= this.most : n < 0) { this.giveAtEnd(step, lean); return }
    if (this.state.reduced) { this.fadeTo(this.target + step); return }
    if (!this.painter && this.air.length) this.finishAll()
    this.lower(n)
    const others = this.air.filter((leaf) => !leaf.lift && !leaf.done).length
    if (others >= MOST_LEAVES) { const oldest = step > 0 ? this.air[0] : this.air.at(-1); if (oldest) this.launch(oldest, oldest.left, { speed: oldest.speed, span: 110 }) }
    const there = this.leafAt(n)
    this.heading = clamp(this.heading + (others ? 2 : 1) * step, -2, 2)
    this.target += step
    if (there && there.wait > 0 && there.left !== step > 0) { this.hooks.onHead(this.index); this.lieDown(there); return }
    const leaf = there ?? this.raise(n, step > 0 ? 'right' : 'left')
    const kick = leaf.mirror === step < 0 ? -1.5 : 2.1
    const span = this.launch(leaf, step > 0, leaf.flight && !leaf.lift
      ? { speed: leaf.speed, lean }
      : { speed: kick, lean, span: this.painter ? (others ? 430 : this.state.spread ? 620 : 560) : 420 })
    const sing = () => { this.hooks.onSound('lift', others ? 0.5 : 0.35, span); this.hooks.onSound('sweep', clamp(360 / span, 0.3, 1), span * 0.74) }
    // とじ目の向こうから来る紙は、白い裏から見えてくるので、少しだけ待てばよい
    if (!there && this.painter && !this.isReady(leaf)) { leaf.wait = leaf.bend.T > 0 ? PATIENCE : PATIENCE / 3; leaf.sing = sing } else sing()
    this.setBusy(true)
    this.hooks.onHead(this.index)
    this.wish(others > 0)
    this.turnStacks()
  }

  /** はじめに見えている面の絵が、もうあるか */
  private isReady(leaf: Leaf) { return leaf.face.index < 0 || this.sheetOf(leaf.face, true) !== null }

  /** 絵を待っていて、まだ動いていない紙を、もとのとおりに寝かせる */
  private lieDown(leaf: Leaf) {
    this.air = this.air.filter((other) => other !== leaf)
    if (!leaf.left) this.first += 1
    this.arrange()
    this.landed()
  }

  /** 待っている紙を、もう動かす（指が次の紙をつかんだときなど） */
  private hasten() { for (const leaf of this.air) if (leaf.wait > 0) { leaf.wait = 0; this.start(leaf, 0) } }

  /** 待ち終えた紙が、動きだす */
  private start(leaf: Leaf, step: number) {
    if (leaf.flight) leaf.flight.glide.at = this.clock - step
    leaf.sing?.()
    leaf.sing = null
    this.inkIn(leaf)
  }

  /** 絵のあるページのうち、nth 番目のもの（めくる向きに、近い順）。right … 右のページ（見開きのとき）。いま開いているページは、ほかにないときだけ（同じページが二枚ならぶと、目につく） */
  private spareKey(right: boolean, nth: number, way: 1 | -1): string | null {
    const { pages, spread } = this.state
    const here = this.index
    const ready: number[] = []
    for (let i = Math.max(0, here - 6); i < Math.min(pages.length, here + 8); i += 1) if ((!spread || (i % 2 === 0) === right) && this.shelf?.has(pages[i].key)) ready.push(i)
    const open = [this.rightOf(this.first), this.leftOf(this.first - 1)]
    const others = ready.filter((i) => !open.includes(i))
    const list = others.length ? others : ready
    const far = (i: number) => ((i - here) * way > 0 ? 0 : 1000) + Math.abs(i - here)
    list.sort((a, b) => far(a) - far(b))
    return list.length ? pages[list[nth % list.length]].key : null
  }

  /** その端で、紙をたわませて見せられるか（WebGL がないときは、めくる紙が DOM にあるときだけ） */
  private canGive(step: 1 | -1) { return this.painter !== null || (step > 0 && this.rightOf(this.target) >= 0) }

  /** 本のはじめ・おわり：紙が少したわんで、もどる */
  private giveAtEnd(step: 1 | -1, lean: number) {
    this.hooks.onSound('end', 0.5, 420)
    if (this.state.reduced || !this.canGive(step) || this.air.some((leaf) => !leaf.lift)) return
    this.lower(null, true)
    const leaf = this.raise(step > 0 ? this.target : this.target - 1, step > 0 ? 'right' : 'left', true)
    const { W, L } = this.paper
    leaf.bend = { ...leaf.bend, yc: this.paper.H * (lean > 0 ? 0.8 : 0.2) }
    const back = leaf.bend.T
    const out = this.state.spread || step > 0 ? W - L * 0.62 : -L * 0.3
    leaf.flight = fly(this.paper, leaf.bend, 'before', this.clock, { lean, span: 190, swell: 0 })
    leaf.flight.glide.to = out
    leaf.flight.glide.v = (out - back) / 130
    leaf.left = step < 0
    this.setBusy(true)
    this.run()
  }

  /** そのページまで。となりなら一枚めくり、遠ければ、ぱらぱらとめくって着く */
  leafTo(index: number) {
    if (!this.bed || !this.count) return
    const to = Math.min(this.most, this.turnedAt(index))
    if (this.moving) { this.later = () => this.leafTo(index); this.hurry(); return }
    const way = to - this.target
    if (!way) { this.tell(true); return }
    this.arm()
    if (this.state.reduced) { this.fadeTo(to); return }
    if (Math.abs(way) === 1) { this.turn(way > 0 ? 1 : -1); return }
    this.lower(null, true)
    this.startRiffle(to)
  }

  private startRiffle(to: number) {
    const { spread } = this.state
    const from = this.target
    const left = to > from
    const far = Math.abs(to - from)
    const count = !this.painter ? 1 : far < 4 ? far : Math.round(clamp(4 + Math.log2(far / 4) * 1.35, 4, 8))
    const span = this.painter ? 420 : 460
    const every = count > 1 ? 80 - count * 1.7 : 0
    const mirror = spread && !left
    this.riffle = { to, left, waiting: [], next: this.clock, every, span }
    // はじめの紙の、はじめに見えている面と、おわりの紙の、着いたときに見える面だけが、ほんもの
    for (let i = 0; i < count; i += 1) {
      const n = left ? from + i : from - 1 - i
      const leaf = this.makeLeaf(n, mirror, left ? 'right' : 'left')
      const spare = (right: boolean, nth: number): Print => ({ index: -1, end: false, other: this.spareKey(right, nth, left ? 1 : -1), ink: 1 })
      const front = (at: number): Print => ({ index: this.rightOf(at), end: false, other: null, ink: 0 })
      const reverse = (at: number): Print => ({ index: this.leftOf(at), end: false, other: null, ink: 0 })
      const isFirst = i === 0
      const isLast = i === count - 1
      const start = left ? from : from - 1
      const goal = left ? to - 1 : to
      if (spread) {
        leaf.face = isFirst ? (mirror ? reverse(start) : front(start)) : spare(!mirror, i - 1)
        leaf.back = isLast ? (mirror ? front(goal) : reverse(goal)) : spare(mirror, i)
        leaf.ghost = !isFirst
      } else {
        // 一枚ずつのとき：進むなら、はじめの紙がいまのページ。もどるなら、おわりの紙が着くページ
        const real = left ? isFirst : isLast
        leaf.face = real ? front(left ? start : goal) : spare(true, left ? i - 1 : i)
        leaf.back = { index: -1, end: false, other: null, ink: 1 }
        leaf.ghost = !real
      }
      for (const print of [leaf.face, leaf.back]) if (print.index >= 0 && this.sheetOf(print, true)) print.ink = 1
      this.riffle.waiting.push(leaf)
    }
    this.target = to
    // 移った先からは、また前へ読んでいく
    this.heading = 2
    this.setBusy(true)
    this.hooks.onHead(this.index)
    const all = span + every * (count - 1)
    this.hooks.onSound(count > 1 ? 'riffle' : 'sweep', clamp(0.35 + count * 0.07, 0, 0.9), all)
    this.askNow()
    this.nextRiffle()
    this.wish()
    this.turnStacks()
    this.run()
  }

  /** ぱらぱらの、次の一枚を出す */
  private nextRiffle() {
    const { riffle } = this
    if (!riffle) return
    let added = false
    while (riffle.waiting.length && this.clock >= riffle.next) {
      const leaf = riffle.waiting.shift()
      if (!leaf) break
      // 着くページがまだ組めていなければ、最後の一枚は少し待つ
      if (!riffle.waiting.length && this.air.length && !this.arrived(riffle.to) && this.clock < riffle.next + 700) { riffle.waiting.unshift(leaf); break }
      if (riffle.left) this.air.push(leaf); else { this.air.unshift(leaf) }
      const i = this.air.length
      const kick = riffle.left || leaf.mirror ? -1.7 : 2.3
      this.launch(leaf, riffle.left, { span: riffle.span * (1 + 0.05 * Math.sin(i * 2.4)), speed: kick, lean: 0.75 + 0.35 * Math.sin(i * 1.9), swell: 0.18 + 0.08 * Math.sin(i * 3.1) })
      riffle.next += riffle.every
      added = true
    }
    if (added) this.arrange()
  }

  /** めくって着くページが、もう組んであるか */
  private arrived(turned: number) {
    return [this.rightOf(turned), this.leftOf(turned - 1)].every((index) => index < 0 || this.slotAt(index) !== null)
  }

  /** いま動いているものを、急いで終わらせる */
  private hurry() {
    const { riffle } = this
    this.hasten()
    if (riffle) { riffle.every = Math.min(riffle.every, 26); riffle.next = Math.min(riffle.next, this.clock + 26); riffle.span = Math.min(riffle.span, 260) }
    for (const leaf of this.air) {
      if (!leaf.flight || leaf.done) continue
      const rest = leaf.flight.glide.at + leaf.flight.glide.span - this.clock
      if (rest > 170) this.launch(leaf, leaf.left, { speed: leaf.speed, span: Math.max(150, rest * 0.5) })
    }
  }

  // ---------- 静止設定：短い入れかわり ----------

  private fadeTo(to: number) {
    this.finishAll()
    // 入れかわりのとちゅうなら、そこで終わらせて、次へ（つづけてはらったぶんを、落とさない）
    this.fade?.old.forEach((slot) => { slot.root.style.opacity = '' })
    const old = [this.rightOf(this.target), this.leftOf(this.target - 1)].flatMap((index) => this.slotAt(index) ?? [])
    this.fade = { to, at: null, since: performance.now(), old }
    this.target = to
    this.first = to
    this.setBusy(true)
    this.hooks.onHead(this.index)
    this.hooks.onSound('sweep', 0.3, 180)
    this.askNow()
    this.arrange()
    this.turnStacks()
    this.run()
  }

  private stepFade(now: number) {
    const { fade } = this
    if (!fade) return
    // 次のページが組めてから、うすれはじめる
    if (fade.at === null) { if (this.arrived(fade.to) || now - fade.since > 500) fade.at = this.clock; else return }
    const gone = clamp((this.clock - fade.at) / 180, 0, 1)
    fade.old.forEach((slot) => { slot.root.style.opacity = String(1 - smooth(gone)) })
    if (gone < 1) return
    fade.old.forEach((slot) => { slot.root.style.opacity = '' })
    this.fade = null
    this.arrange()
    this.landed()
  }

  // ---------- 指 ----------

  private mirrored(leaf: Leaf, x: number) { return leaf.mirror ? -x : x }

  /** 指の下にある、宙の紙（いちばん上） */
  private under(point: Point): { leaf: Leaf; at: { x: number; y: number } } | null {
    if (this.riffle) return null
    const order = [...this.air].sort((a, b) => (a.mirror ? a.n - b.n : b.n - a.n))
    for (const leaf of order) {
      if (leaf.lift || leaf.give || leaf.wait > 0) continue
      const at = pointUnder(this.paper, leaf.bend, this.mirrored(leaf, point.x), point.y)
      if (at) return { leaf, at }
    }
    return null
  }

  /** 指が横に動きはじめた。way は、めくる向き（1 = 次へ）。持てなければ false */
  private grab(point: Point, way: 1 | -1): boolean {
    const { reduced, spread } = this.state
    if (this.riffle || !this.count || (reduced ? this.air.length : this.fade)) return false
    this.hasten()
    const n = way > 0 ? this.target : this.target - 1
    const caught = this.under(point)
    let leaf: Leaf
    let at: { x: number; y: number } | null = null
    let lying = false
    // 何枚も飛んでいるときは、いちばんあとの紙だけを引きもどす（一度はらって、一枚）
    if (caught?.leaf.n === n) { leaf = caught.leaf; at = caught.at } else {
      if (!this.painter && this.air.length) this.finishAll()
      const give = way > 0 ? n >= this.most : n < 0
      if (give && !this.canGive(way)) return false
      this.lower(n)
      const there = this.leafAt(n)
      const fresh = !there || there.lift !== null
      const side = way > 0 ? 'right' : 'left'
      leaf = there ?? (reduced ? this.makeLeaf(n, spread && way < 0, side) : this.raise(n, side, give))
      leaf.give = give
      const x = this.mirrored(leaf, point.x)
      lying = fresh && leaf.bend.T > this.paper.W * 0.3
      if (!give && lying && x >= 0 && x <= this.paper.W) at = pointUnder(this.paper, leaf.bend, x, point.y) ?? { x, y: point.y }
    }
    const x = this.mirrored(leaf, point.x)
    const finger = { x, y: point.y, mouse: point.mouse, limit: leaf.give ? (spread ? 46 : 38) : undefined, lying: lying || leaf.give }
    // 一枚ずつのとき、前のページは、とじ目の向こうから引きだす
    leaf.grip = way < 0 && !at && !spread ? takeRim(this.paper, leaf.bend, finger) : takeHold(this.paper, leaf.bend, finger, at)
    if (reduced) { this.sham = leaf; return true }
    leaf.flight = null
    leaf.lift = null
    leaf.done = false
    leaf.rang = false
    this.setBusy(true)
    this.root?.classList.add('is-holding')
    this.hooks.onSound('lift', leaf.give ? 0.25 : 0.4, 0)
    this.turnStacks()
    this.wish()
    this.run()
    return true
  }

  /** 飛んでいる紙を、押さえて止める */
  private catch(point: Point): boolean {
    const caught = !this.state.reduced && this.under(point)
    if (!caught || caught.leaf.done) return false
    const gone = progressOf(this.paper, caught.leaf.bend.T)
    if (gone < 0.05 || gone > 0.95) return false
    const { leaf, at } = caught
    leaf.grip = takeHold(this.paper, leaf.bend, { x: this.mirrored(leaf, point.x), y: point.y, mouse: point.mouse, lying: leaf.give }, at)
    leaf.flight = null
    leaf.rang = false
    this.root?.classList.add('is-holding')
    this.setBusy(true)
    this.run()
    return true
  }

  private get held() { return this.sham ?? this.air.find((leaf) => leaf.grip) }

  /** 指が動いた。逆の向きへ引きはじめたら false（つかみなおす） */
  private drag(point: Point): boolean {
    const leaf = this.held
    if (!leaf?.grip) return true
    leaf.grip.x = this.mirrored(leaf, point.x)
    leaf.grip.y = point.y
    // 描かない紙の形は、ここで決める（ほかの紙は、一コマごと）
    if (leaf === this.sham) leaf.bend = leaf.grip.bend = heldBend(this.paper, leaf.grip, 1000)
    // 寝ていた紙を、もとのところより先へもどした（飛んでいるところを押さえた紙は、そこまで引きもどしても、持ったまま）
    const past = leaf.grip.kind === 'pull' ? leaf.grip.sx - leaf.grip.x : leaf.grip.lying ? leaf.grip.x - leaf.grip.sx : 0
    if (past > BACK) this.cancel()
    return past <= BACK
  }

  /** 指をはなした。speed は指の速さ（右がプラス。px/ms）。swipe は、はっきりはらった向き（紙は、そちらへ寝る。0 なら、紙のところと速さで決める） */
  private drop(speed: number, swipe: 1 | -1 | 0) {
    const leaf = this.held
    this.root?.classList.remove('is-holding')
    if (!leaf?.grip) return
    const { grip } = leaf
    const v = leaf.mirror ? -speed : speed
    const from = this.side(leaf, leaf.left)
    // 飛んでいるところを押さえて、そのままはなした（引きもどしてから、もとへもどした）紙は、向かっていたほうへ
    const onward = !grip.lying && Math.abs(v) <= 0.25 && (from === 'after' ? grip.x - grip.sx : grip.sx - grip.x) < 16
    const over = swipe ? (leaf.mirror ? swipe > 0 : swipe < 0) : onward ? from === 'after' : willTurn(this.paper, leaf.bend, v, from)
    const left = over !== leaf.mirror
    if (leaf === this.sham) { this.sham = null; if (left !== leaf.left) this.turn(left ? 1 : -1); return }
    if (leaf.give) { this.hooks.onSound('end', 0.4, 300); this.launch(leaf, leaf.left, { span: 300, swell: 0 }); return }
    const before = this.target
    this.target = left ? Math.max(this.target, leaf.n + 1) : Math.min(this.target, leaf.n)
    this.heading = clamp(this.heading + Math.sign(this.target - before), -2, 2)
    this.hooks.onHead(this.index)
    const lean = clamp((grip.gy / this.paper.H) * 2 - 1, -1, 1) * 0.8
    const pace = Math.abs(leaf.speed) > 0.05 ? leaf.speed : v * 0.6
    const span = this.launch(leaf, left, { speed: pace, lean })
    // 上に重なっている紙も、行き先が変わる
    for (const other of this.air) if (other !== leaf && !other.grip && other.left !== other.n < this.target) this.launch(other, other.n < this.target, { speed: other.speed })
    this.hooks.onSound('sweep', clamp(Math.abs(v) * 0.42 + 150 / span, 0.18, 1), span * 0.74)
    this.wish()
    this.turnStacks()
  }

  /** とちゅうでやめた（二本目の指など）。もとのところへもどす */
  private cancel() {
    const leaf = this.held
    this.root?.classList.remove('is-holding')
    if (this.sham) this.sham = null
    else if (leaf) this.launch(leaf, leaf.left, { speed: 0 })
  }

  /** そこに触れたら：右のほうは次へ（1）、左のほうは前へ（-1）、まん中と、本の上下では、めくらない（0）。本の左右の暗いところも、めくる */
  private wayAt({ x, y }: Point): 1 | -1 | 0 {
    const { W, H } = this.paper
    const { spread } = this.state
    if (x >= (spread ? -W : 0) && x <= W && (y < -40 || y > H + 40)) return 0
    return x > (spread ? W / 3 : W * 0.62) ? 1 : x < (spread ? -W / 3 : W * 0.3) ? -1 : 0
  }

  private tap(point: Point) {
    const way = this.wayAt(point)
    if (way) this.turn(way, point.y < this.paper.H * 0.3 ? -1 : 1)
    else this.hooks.onMiddle()
  }

  private key(move: 'next' | 'back' | 'first' | 'last', again: boolean) {
    if (move === 'first' || move === 'last') this.hooks.onFar(move === 'first' ? 0 : this.count - 1)
    // 押しつづけているあいだは、絵のできる速さでめくる
    else if (!again || (performance.now() - this.lastTurn > KEY_GAP && !this.air.some((leaf) => leaf.wait > 0))) this.turn(move === 'next' ? 1 : -1)
  }

  /** 浮いている角を下ろす（紙 but のほか）。now なら、すぐに */
  private lower(but: number | null, now = false) {
    let any = false
    for (const leaf of this.air) if (leaf.lift && leaf.n !== but) { leaf.lift.want = 0; any = true }
    if (!any) return
    if (now) { this.air = this.air.filter((leaf) => { if (!leaf.lift || leaf.n === but) return true; if (leaf.left) this.first += 1; return false }); this.arrange() } else this.run()
  }

  /** マウスが近づくと、いちばん近い角が少し浮く */
  private hover(point: Point | null) {
    const { W, H } = this.paper
    const wanted = (() => {
      if (!point || !this.painter || this.state.reduced || this.moving || !this.state.active) return null
      const right = point.x > 0 || !this.state.spread
      const x = Math.abs(point.x)
      if (!right && !this.state.spread) return null
      const n = right ? this.target : this.target - 1
      if (right ? n >= this.most : n < 0) return null
      if (x < W * 0.7 || x > W + 26 || point.y < -16 || point.y > H + 16) return null
      const lower = point.y > H / 2
      const near = 1 - Math.hypot(W - x, (lower ? H : 0) - point.y) / (W * 0.42)
      const outer = smooth((x - W * 0.8) / (W * 0.08))
      const reach = Math.max(4 * outer, 15 * smooth(near))
      return reach > 0.4 ? { n, lower, reach } : null
    })()
    for (const leaf of this.air) if (leaf.lift && (!wanted || leaf.n !== wanted.n || leaf.lift.lower !== wanted.lower)) leaf.lift.want = 0
    if (wanted) {
      const lifted = this.leafAt(wanted.n)
      if (lifted?.lift) { if (lifted.lift.lower === wanted.lower) lifted.lift.want = wanted.reach } else if (!lifted) {
        this.arm()
        if (!this.painter) return
        const leaf = this.raise(wanted.n, wanted.n === this.target ? 'right' : 'left')
        leaf.lift = { lower: wanted.lower, reach: 0, want: wanted.reach }
      }
    }
    if (this.air.some((leaf) => leaf.lift)) this.run()
  }

  // ---------- 一コマごと ----------

  private run() {
    // 一コマの中で頼まれたら、そのコマのおわりで、次のコマを頼む（二重に回ると、紙が速く進みすぎる）
    if (this.raf || this.stepping || !this.bed) return
    this.last = 0
    this.raf = requestAnimationFrame(this.frame)
  }

  private frame = (now: number) => {
    this.raf = 0
    if (!this.bed) return
    // 重い処理でコマが一つ抜けても、紙が飛ばないように、進める時間に上限をつける。
    // ずっと遅い機種（描画が追いつかないパソコンなど）では、上限をコマの長さまで広げて、スローモーションにならないようにする
    const gap = this.last ? now - this.last : 0
    const moved = gap ? clamp(gap, 1, clamp(this.beat, 34, 170)) : 16.7
    if (gap) this.beat += (Math.min(gap, 240) - this.beat) * 0.18
    if (gap && gap < 400) { this.pace.sum += gap; this.pace.count += 1 }
    this.last = now
    this.stepping = true
    try {
      this.stepFade(performance.now())
      // 長いコマは、紙の動きが荒れないように、こまかく分けて進める
      for (let rest = moved; rest > 0; rest -= 34) {
        const step = Math.min(rest, 34)
        this.clock += step
        this.nextRiffle()
        for (const leaf of this.air) this.moveLeaf(leaf, step)
        this.keepOrder()
      }
      this.ring()
      this.landAll()
      this.melting = this.melting.filter((item) => this.clock - item.at < SHADE_AFTER + MELT)
      this.draw(moved)
    } finally {
      // 音などの受けとり手がつまずいても、紙が宙に残らないように、かならず次へ進む
      this.stepping = false
      // 角が浮いたまま止まっているあいだは、コマを回さない（マウスが動けば、また回る）
      const still = this.air.length > 0 && !this.melting.length && this.air.every(({ lift }) => lift && Math.abs(lift.want - lift.reach) < 0.05)
      if (this.bed && !still) { if (this.air.length || this.melting.length || this.fade || this.riffle) this.raf = requestAnimationFrame(this.frame); else this.rest() }
    }
  }

  private moveLeaf(leaf: Leaf, step: number) {
    if (leaf.wait > 0) {
      leaf.wait = this.painter && !this.isReady(leaf) ? leaf.wait - step : 0
      if (leaf.wait > 0) return
      leaf.wait = 0
      this.start(leaf, step)
    }
    const before = leaf.bend.T
    if (leaf.grip) { leaf.bend = heldBend(this.paper, leaf.grip, step); leaf.grip.bend = leaf.bend } else if (leaf.flight) {
      const flown = flownBend(this.paper, leaf.flight, leaf.bend.yc, this.clock)
      leaf.bend = flown.bend
      leaf.done = flown.done
      if (flown.done && leaf.give && leaf.flight.glide.to !== flatAt(this.paper, this.side(leaf, leaf.left))) { this.launch(leaf, leaf.left, { span: 260, swell: 0 }); leaf.bend = flown.bend }
    } else if (leaf.lift) {
      leaf.lift.reach = mix(leaf.lift.want, leaf.lift.reach, Math.exp(-step / (leaf.lift.want ? 85 : 55)))
      if (leaf.lift.want === 0 && leaf.lift.reach < 0.25) { leaf.lift = null; leaf.done = true; leaf.bend = this.makeLeaf(leaf.n, leaf.mirror, leaf.left ? 'left' : 'right').bend } else leaf.bend = cornerBend(this.paper, leaf.lift.lower, leaf.lift.reach)
    }
    leaf.speed = mix(leaf.speed, (leaf.bend.T - before) / step, 0.55)
  }

  /** 紙は、となりの紙を追いこさない。持っている紙（なければ、先頭の紙）を基準に、ほかをずらす */
  private keepOrder() {
    for (const mirror of [false, true]) {
      const group = this.air.filter((leaf) => leaf.mirror === mirror && !leaf.lift)
      if (group.length < 2) continue
      if (mirror) group.reverse()
      const held = group.findIndex((leaf) => leaf.grip)
      const anchor = held >= 0 ? held : this.side(group[0], group[0].left) === 'after' ? 0 : group.length - 1
      const move = (leaf: Leaf, T: number) => { leaf.bend = { ...leaf.bend, T, phi: limitTilt(leaf.bend.phi, T, leaf.bend.yc, this.paper.H) }; leaf.done = false }
      for (let i = anchor + 1; i < group.length; i += 1) { const low = group[i - 1].bend.T + spaceAt(this.paper, group[i - 1].bend.T); if (group[i].bend.T < low) move(group[i], Math.min(low, this.paper.W)) }
      for (let i = anchor - 1; i >= 0; i -= 1) { const high = group[i + 1].bend.T - spaceAt(this.paper, group[i + 1].bend.T); if (group[i].bend.T > high) move(group[i], Math.max(high, -this.paper.L)) }
    }
  }

  /** 紙が下に触れるところで、着地の音 */
  private ring() {
    if (this.riffle) return
    for (const leaf of this.air) {
      if (leaf.rang || !leaf.flight || leaf.give) continue
      const gone = progressOf(this.paper, leaf.bend.T)
      if (this.side(leaf, leaf.left) === 'after' ? gone > 0.86 : gone < 0.2) {
        leaf.rang = true
        this.hooks.onSound('land', clamp(250 / leaf.flight.glide.span, 0.2, 1), 0)
      }
    }
  }

  private landAll() {
    const { riffle } = this
    if (riffle) {
      // とちゅうの紙は、上に次の紙がかぶさるまで、寝たまま描いておく
      const done = this.air.filter((leaf) => leaf.done)
      if (done.length > 1) { const top = riffle.left ? done.at(-1) : done[0]; this.air = this.air.filter((leaf) => !leaf.done || leaf === top) }
      if (riffle.waiting.length || this.air.some((leaf) => !leaf.done)) return
      const last = riffle.left ? this.air.at(-1) : this.air[0]
      this.riffle = null
      this.air = []
      this.first = riffle.to
      if (last) this.melt(last)
      this.hooks.onSound('land', 0.45, 0)
      this.arrange()
      this.landed()
      return
    }
    let any = false
    for (;;) {
      const head = this.air[0]
      const tail = this.air.at(-1)
      const landed = head?.done && head.left ? head : tail?.done && !tail.left ? tail : null
      if (!landed) break
      if (landed === head && landed.left) { this.air.shift(); this.first += 1 } else this.air.pop()
      this.melt(landed)
      any = true
    }
    if (!any) return
    this.arrange()
    this.landed()
  }

  /** 裏がえって着いた紙は、絵から DOM へ、すっと入れかわる。もとのところへもどった紙は、もう DOM のページが見えている */
  private melt(leaf: Leaf) { if (this.painter && leaf.bend.T <= 0) this.melting.push({ leaf, at: this.clock }) }

  /** 一枚着いた。すべて着いたら、いまのページを知らせて、次のしたくをする */
  private landed() {
    this.turnStacks()
    if (this.moving) { if (performance.now() - this.toldAt > 320 && !this.pending) this.tell(); return }
    const { pending } = this
    this.setBusy(false)
    if (pending) { this.pending = null; this.adopt(pending, true) }
    this.tell()
    this.live()
    const { later } = this
    this.later = null
    if (later) { later(); return }
    this.askPages()
    this.wish()
  }

  private tell(again = false) {
    const index = this.indexAt(this.moving ? clamp(this.first, 0, this.most) : this.target)
    if (index === this.told && !again) return
    this.told = index
    this.toldAt = performance.now()
    const key = this.state.pages[index]?.key
    if (key !== undefined && key !== this.asked) this.echoes.push(key)
    this.hooks.onIndex(index)
  }

  /** すべて止まった。canvas は消えて、DOM だけが残る */
  private rest() {
    if (this.painter) { this.painter.clear(); this.painter.canvas.style.visibility = 'hidden' }
    this.shelf?.rest()
    this.drawn = ''
    this.judge()
  }

  /** 動きのとちゅうでも、その場で終わらせる（回転・大きさの変更・画面が隠れたとき） */
  settleNow(quiet = false) {
    cancelAnimationFrame(this.raf)
    this.raf = 0
    this.fingers?.release()
    this.sham = null
    this.root?.classList.remove('is-holding')
    this.fade?.old.forEach((slot) => { slot.root.style.opacity = '' })
    this.fade = null
    this.riffle = null
    this.air = []
    this.melting = []
    this.later = null
    this.first = this.target
    if (!this.bed) return
    this.rest()
    this.arrange()
    this.turnStacks()
    this.setBusy(false)
    this.live()
    if (quiet) return
    const { pending } = this
    if (pending) { this.pending = null; this.adopt(pending, true) }
    this.tell()
    this.askPages()
    this.wish()
  }

  /** 飛んでいる紙を、すぐに着かせる（DOM の折り返しは、一度に一枚だけ） */
  private finishAll() {
    if (!this.air.length && !this.melting.length) return
    this.air = []
    this.melting = []
    this.first = this.target
    this.arrange()
  }

  // ---------- 描く ----------

  /** どのページを、どの順に重ねて見せるか */
  private arrange() {
    const { fold } = this
    if (!this.bed || !fold) return
    const { spread } = this.state
    const { first, air, riffle } = this
    const shown = new Map<Slot, number>()
    const show = (index: number, z: number) => { const slot = this.slotAt(index); if (slot) shown.set(slot, z) }
    const right = riffle ? (riffle.left ? riffle.to : first) : first + air.length
    const left = riffle && !riffle.left ? riffle.to : first
    show(this.rightOf(right), 50)
    show(this.leftOf(left - 1), 50)
    this.fade?.old.forEach((slot) => shown.set(slot, 90))
    air.forEach((leaf, i) => { if (!leaf.ghost) show(leaf.face.index, 120 + (leaf.mirror ? i : -i)) })
    // めくりそうなページは、いまのページの下に、もう描いておく
    const covered = new Set<Slot>()
    const { target } = this
    for (const index of spread ? [this.rightOf(target + 1), this.leftOf(target - 2), this.rightOf(target), this.leftOf(target - 1), this.leftOf(target), this.rightOf(target - 1)] : [target + 1, target - 1, target]) {
      const slot = this.slotAt(index)
      if (slot) covered.add(slot)
    }
    // その側に寝ているページがない（本のはじめ・おわり）ときは、見返しの、さらに下へ。上にのっていると、見えてしまう
    const bare = { right: this.rightOf(right) < 0, left: this.leftOf(left - 1) < 0 }
    const folded = this.painter ? null : air[0]
    const reverse = folded ? this.slotAt(folded.back.index) : null
    for (const slot of this.slots.values()) {
      const z = shown.get(slot)
      const on = z !== undefined || covered.has(slot) || slot === reverse
      const style = slot.root.style
      const depth = slot === reverse ? '180' : String(z ?? (bare[slot.right ? 'right' : 'left'] ? -1 : 10))
      if (style.zIndex !== depth) style.zIndex = depth
      // 見えるページは、本に合わせる（本をかくしているあいだは、ページもかくれる）
      const see = on && (slot !== reverse || this.folding === folded) ? 'inherit' : 'hidden'
      if (style.visibility !== see) style.visibility = see
      if (!air.some((leaf) => !leaf.ghost && leaf.face.index === slot.index) && slot !== reverse) showWhole(slot)
    }
    if (!folded) { hideFold(fold); this.folding = null }
    this.box?.classList.toggle('has-left', spread ? this.leftOf(left - 1) >= 0 : left > 0)
    this.box?.classList.toggle('has-right', this.rightOf(right) >= 0)
    if (!air.length && !this.fade) this.live()
  }

  /** 開いているページだけを、押せる・読めるようにする */
  private live() {
    if (this.air.some((leaf) => !leaf.lift)) return
    const open = new Set([this.slotAt(this.rightOf(this.target)), this.slotAt(this.leftOf(this.target - 1))])
    const focus = document.activeElement
    this.fingers?.forget()
    for (const slot of this.slots.values()) {
      const still = !open.has(slot)
      if (slot.root.inert === still) continue
      if (still && focus && slot.root.contains(focus)) this.root?.focus({ preventScroll: true })
      slot.root.inert = still
    }
  }

  /** 束の厚み：左右に寝ている紙の数だけ（起きた紙のぶん薄くなり、寝た紙のぶん厚くなる）。画面の画素に合わせるので、一枚めくったくらいでは、ほとんど変わらない */
  private turnStacks() {
    const { box, riffle } = this
    if (!box) return
    const ratio = window.devicePixelRatio || 1
    const each = thickOf(Math.max(1, this.count), this.state.thick) / Math.max(1, this.leaves)
    // 角が浮いただけ・たわんだだけの紙は、まだ寝ている
    const here = this.air.filter((leaf) => leaf.lift || leaf.give)
    const left = riffle ? riffle.to : this.first + here.filter((leaf) => leaf.left).length
    const right = this.leaves - left - (riffle ? 0 : this.air.length - here.length)
    for (const [name, many] of [['--pt-left', left], ['--pt-right', right]] as const) {
      const text = `${(Math.round(Math.max(0, many) * each * ratio) / ratio).toFixed(3)}px`
      if (box.style.getPropertyValue(name) !== text) box.style.setProperty(name, text)
    }
    // すべらせて変えるのは、ぱらぱらめくるときだけ。すべらせると別の層になり、めくりはじめに、まわりの影がちらつくことがある（WebKit）
    box.classList.toggle('is-leafing', this.riffle !== null)
  }

  private draw(step: number) {
    const { painter, air, melting } = this
    if (!painter) { this.drawFold(); return }
    // 絵を待って、上を向いて寝ている紙と、その下の紙は、DOM のまま（とじ目の向こうで待っている紙は、いつもどおり切って、かくす）
    const waiting = air.filter((leaf) => leaf.wait > 0 && leaf.bend.T > 0)
    const lies = (leaf: Leaf) => waiting.some((other) => other === leaf || (other.mirror === leaf.mirror && (leaf.mirror ? leaf.n < other.n : leaf.n > other.n)))
    const all = [...melting.map(({ leaf }) => leaf), ...air.filter((leaf) => !lies(leaf))].sort((a, b) => a.n - b.n)
    // 何も変わっていなければ、描かない（指を止めて持っているあいだ、電池を使わない）
    const key = `${all.map(({ bend: b, face, back }) => `${b.T.toFixed(2)},${b.phi.toFixed(4)},${b.L.toFixed(1)},${face.ink.toFixed(2)},${back.ink.toFixed(2)}`).join(';')}|${melting.map((item) => Math.round(this.clock - item.at)).join()}`
    if (key === this.drawn) return
    this.drawn = key
    const list: AirLeaf[] = []
    const { W, H } = this.paper
    const ratio = window.devicePixelRatio || 1
    let cover = 0
    // unseen … その面は、まだ見えていない（浮かびあがらせずに、はじめから刷ってあることにする）
    const inkUp = (print: Print, right: boolean, unseen: boolean) => { const sheet = this.sheetOf(print, right); if (sheet && print.ink < 1) print.ink = unseen ? 1 : Math.min(1, print.ink + step / 90); return { sheet, ink: print.ink, right } }
    for (const leaf of all) {
      const melted = melting.find((item) => item.leaf === leaf)
      const slot = leaf.ghost || melted ? null : this.slotAt(leaf.face.index)
      const { bend } = leaf
      const seam = SEAM + Math.min(70, Math.abs(leaf.speed) * 26)
      const cut = slot ? Math.floor((standing(bend) - seam) * ratio) / ratio : 0
      if (slot) showUpTo(slot, cut, leaf.mirror, W, H)
      list.push({
        bend, mirror: leaf.mirror, face: inkUp(leaf.face, !leaf.mirror, bend.T <= -bend.L * 0.98), back: inkUp(leaf.back, leaf.mirror, progressOf(this.paper, bend.T) < 0.1),
        cut, above: cover, alpha: melted ? 1 - smooth((this.clock - melted.at - SHADE_AFTER) / MELT) : 1,
      })
      // 右に寝ているページは、番号の小さい紙が上。その下にかくれるところは描かない
      if (slot && !leaf.mirror) cover = Math.max(cover, cut)
    }
    if (all.some((leaf) => leaf.mirror)) this.coverLeft(all, list)
    try {
      painter.draw(list, this.tone)
      if (painter.canvas.style.visibility !== 'visible') painter.canvas.style.visibility = 'visible'
    } catch { this.losses = 9; this.dropPainter() }
  }

  /** 左に寝ているページは、番号の大きい紙が上 */
  private coverLeft(all: Leaf[], list: AirLeaf[]) {
    let cover = 0
    for (let i = all.length - 1; i >= 0; i -= 1) {
      if (!all[i].mirror) continue
      list[i].above = cover
      cover = Math.max(cover, list[i].cut)
    }
  }

  private drawFold() {
    const { fold } = this
    const leaf = this.air[0]
    if (!fold || !leaf) return
    // 裏のページは、寝ていた場所から大きく動く。一コマかくしてから見せる（Chrome が前の場所で描いたものを使いまわして、紙の外にはみ出すことがある）
    if (this.folding !== leaf) { this.folding = leaf; return }
    const face = this.slotAt(leaf.face.index)
    if (face) showFold(face, this.slotAt(leaf.back.index), fold, leaf.bend, leaf.mirror, !this.state.spread)
  }

  /** 確かめるため */
  get report() { return { first: this.first, target: this.target, air: this.air.map((leaf) => ({ n: leaf.n, mirror: leaf.mirror, left: leaf.left, T: leaf.bend.T, held: Boolean(leaf.grip), lift: leaf.lift?.reach ?? 0, done: leaf.done, wait: leaf.wait })), melting: this.melting.length, riffle: Boolean(this.riffle), busy: this.busy, gl: Boolean(this.painter), need: this.need, running: this.raf !== 0 } }
}
