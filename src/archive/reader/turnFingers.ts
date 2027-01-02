// 指・マウス・キーボードを、「めくる」動きに読みかえる。画面には何も描かない。
//
// 決まりごと
// ・指は、touch の知らせ（touchstart・touchmove・touchend）で受けとり、動きだしたらすぐに、ブラウザーの動きを止める（preventDefault）。
//   pointer の知らせで受けとっていたときは、iPhone の Safari で、はらってもめくれなかった（指を、とちゅうで取り上げられる）。
//   マウスは pointer の知らせ。ペンと、touch の知らせが来ない機種の指も、pointer の知らせ
// ・はらえば、めくれる：横へ SWIPE より動かしてはなしたら、めくる。引いてからもどしたときと、少しだけ引いて長く止めたときは、紙のところと速さで決める。
//   とちゅうで指を取り上げられても、横へ動いているさいちゅうだったら、めくる
// ・引いた紙を、もとへもどしたら、はじめのまま（飛んでいた紙は、そのまま飛んでいく）。勢いで、ふれたところを少し行きすぎても同じ（速くはらったか、たくさん引いたときだけ、逆のページをめくる）。
//   引いてもどした指は、押したことにしない
// ・横に動かしたときだけ、めくる。画面は動かないので、縦に動かしても、何も起きない。はじめに少し縦へずれても、横へ向かえば、めくる
// ・二本指の拡大と、拡大しているあいだの指の動きは、ブラウザーにまかせる（touch-action: pinch-zoom）。ずっと置いてあるだけの指（本を支えている親指など）は、数えない
// ・ボタン・付箋・リンクは、押せばいつもそちらが勝つ。その上から横に引けば、めくる（そのときは、押したことにしない）
// ・指を長く置いたら文字を選ぶ操作なので、めくらない。マウスは、文字の上から引けば文字を選び、小口の余白や、本の左右の暗いところから引けばめくる
// ・文字が選んであっても、めくるところを押したら、印を消してめくる（押しても何も起きない、ということがないように）。
//   選んである文字の両はしの、つまみの近くにふれた指だけは、はじめからおわりまでブラウザーにまかせる（選ぶところを広げる動き）
// ・マウスを横取りする（setPointerCapture）のは、めくりはじめてから

import { isZoomed } from '../../hooks/use-still-screen'

export type Point = { x: number; y: number; mouse: boolean }

export type FingerHooks = {
  /** 画面の位置を、とじ目の上のはしからの位置に直す */
  where: (x: number, y: number) => { x: number; y: number }
  press: () => void
  /** 横に動きはじめた（way: 1 = 次へ、-1 = 前へ）。持てる紙がなければ false */
  grab: (point: Point, way: 1 | -1) => boolean
  /** 動いた。逆の向きへ引きはじめたら false（つかみなおす） */
  drag: (point: Point) => boolean
  /** はなした。speed は px/ms（右がプラス）。swipe は、はっきりはらった向き（右が 1、左が -1。0 なら、紙のところと速さで決める） */
  drop: (speed: number, swipe: 1 | -1 | 0) => void
  cancel: () => void
  /** 紙を持たないうちに、はらい終えた（1 = 次へ、-1 = 前へ） */
  flick: (way: 1 | -1) => void
  /** 飛んでいる紙を押さえる。その下に紙がなければ false */
  catch: (point: Point) => boolean
  tap: (point: Point) => void
  /** そこを押したら、めくるか（まん中では、めくらない） */
  turns: (point: Point) => boolean
  hover: (point: Point | null) => void
  /** 浮いている角があれば、すぐに下ろす（下ろしたら true） */
  flatten: () => boolean
  key: (move: 'next' | 'back' | 'first' | 'last', again: boolean) => void
  /** ページの左右のはし */
  edge: () => { from: number; to: number; height: number; spread: boolean }
  active: () => boolean
}

type Press = {
  /** touch の知らせで受けとっている指（id は、その指の番号）。でなければ、id は pointerId */
  finger: boolean
  id: number
  mouse: boolean
  x: number
  y: number
  at: number
  state: 'wait' | 'drag' | 'off'
  /** はじめて動いたとき（0 = まだ） */
  moved: number
  /** 縦にずれた（はなしても、押したことにはしない） */
  strayed: boolean
  /** 一度でも紙を持った（もう、押したことにはしない） */
  held: boolean
  /** 持った紙をもどして、そのまま逆の向きへ行った */
  again: boolean
  /** 紙を持ったときの、指の横のところ */
  from: number
  /** 飛んでいる紙を、押さえて止めた */
  caught: boolean
  /** 動きを、こちらで受けとった（ブラウザーには、何もさせない） */
  ours: boolean
  /** いちばん遠くまで引いたところ（引いてから、もどしたかを見る） */
  peak: number
  /** ボタンなどの上で押した */
  control: boolean
  /** そのボタン */
  button: HTMLElement | null
  /** 浮いた紙の下にかくれていたので、かわりに押してあげるボタン */
  hidden: HTMLElement | null
  /** 横に引いたら、めくってよい */
  free: boolean
  /** 押したとき、文字が選んであった */
  chosen: boolean
  /** 選んである文字の印を押した（写すための窓など、ブラウザーにまかせる） */
  picking: boolean
  trail: { x: number; at: number }[]
}

const CONTROL = 'a,button,input,textarea,select,label,summary,[role=button],[role=link],[role=slider],[contenteditable=true],[data-no-turn]'
/** 束のつめ。指では、小口をさわってめくるところと重なるので、マウスのときだけボタンにする */
const TAB = 'pt-tab'
/** この上では、横に引いてもめくらない */
const STUCK = 'input,textarea,select,[role=slider],[contenteditable=true],[data-no-turn]'
const START = 7
/** 指がこれだけ動いたら、どちら向きでも、こちらで受けとる（Safari が自分の動きを始めるのは 10px ほど。その前に） */
const OWN = 3
/** 横への動きとみなす傾き（縦の動きの、この割合より横に動いた）。縦に引いても何も起きない画面なので、ななめにはらっても、めくる */
const SLANT = 0.8
/** これだけ横へ動かしてはなしたら、はらった */
const SWIPE = 24
/** これだけ引いてあれば、止めてからはなしても、めくる（ページの幅の、この割合でもよい） */
const ENOUGH = 80
const ENOUGH_OF = 0.22
/** 動かしはじめてから、このあいだにはなしたら、はらった */
const QUICK = 500
/** 引いた紙をもどした指が、持ったところをこれだけ過ぎたら、逆の向きへ引きはじめた */
export const BACK = 16
/** 引いた紙をもどした指が、そのまま逆の向きへはらった、とみなす速さ（px/ms） */
const FAST = 0.5
/** これだけ動かずに置いてある指は、支えているだけ */
const REST = 700
/** これだけもどしたら、やめるつもり */
const RETURN = 12
/** 指のふるえ：これより動いていなければ、押しただけ */
const SHAKE = 10
const LONG = 460
const PRESS = 120
/** 選んである文字の、つまみのまわり（つまみのまん中は、字のはしから 10px ほど外） */
const KNOB = 30
/** Safari の、画面のはしからの「戻る」の動きと取りあいになる幅 */
const RIM = 22

type Box = { left: number; top: number; right: number; bottom: number }
type Spot = { clientX: number; clientY: number }

export class Fingers {
  private root: HTMLElement
  private hooks: FingerHooks
  private press: Press | null = null
  /** pointer の知らせで数えた指（touch の知らせが来ない機種） */
  private touches = new Set<number>()
  /** いま画面にふれている指の数（touch の知らせ） */
  private fingers = 0
  /** ふれている指（本の外の指も）の、いるところと、そこに落ちついたとき */
  private places = new Map<number, { x: number; y: number; at: number }>()
  /** さわったところの要素にも、じかに聞いているとき、それをやめるもの */
  private unhear: (() => void) | null = null
  /** もう受けとった touch の知らせ（要素と本の、両方に来る） */
  private heard: TouchEvent | null = null
  private timers = new Set<number>()
  private catching = 0
  private later = 0
  private swallow: { until: number; x: number; y: number; near: number } | null = null
  /** 開いているページの、字やボタンのあるところ（とじ目の上のはしから） */
  private words: Box[] | null = null
  private wheel = { sum: 0, at: 0, locked: false, last: 0 }
  private stops: (() => void)[] = []

  constructor(root: HTMLElement, hooks: FingerHooks) {
    this.root = root
    this.hooks = hooks
    const on = <K extends keyof HTMLElementEventMap>(name: K, run: (event: HTMLElementEventMap[K]) => void, options?: AddEventListenerOptions) => { root.addEventListener(name, run, options); this.stops.push(() => root.removeEventListener(name, run, options)) }
    // 指。touchmove は、止められるように（passive: false）、はじめから聞いておく（さわってから聞きはじめると、Safari では止められない）
    on('touchstart', this.touchDown, { passive: false })
    on('touchmove', this.touchMove, { passive: false })
    on('touchend', this.touchUp, { passive: false })
    on('touchcancel', this.touchLost)
    on('pointerdown', this.down)
    on('pointermove', this.move)
    on('pointerup', this.up)
    on('pointercancel', this.lost)
    // はじめは、さわったところの要素のもの。本が受けとったときに、その要素の「手ばなした」が上がってくるので、本のものだけを見る
    on('lostpointercapture', (event) => { if (event.target === root && this.press?.state === 'drag') this.lost(event) })
    on('pointerleave', (event) => { if (event.pointerType === 'mouse' && !this.press) this.leave() })
    on('mousedown', this.mouseDown)
    on('wheel', this.roll, { passive: false })
    const click = (event: MouseEvent) => this.click(event)
    const key = (event: KeyboardEvent) => this.key(event)
    const zoom = () => root.classList.toggle('is-zoomed', this.zoomed)
    // 指がふれたこと・押したことだけは、本の外（下のメニューなど）でも聞く
    window.addEventListener('touchstart', this.land, { capture: true, passive: true })
    window.addEventListener('pointerdown', this.land, true)
    window.addEventListener('click', click, true)
    window.addEventListener('keydown', key)
    window.addEventListener('resize', zoom)
    window.visualViewport?.addEventListener('resize', zoom)
    this.stops.push(() => window.removeEventListener('touchstart', this.land, true), () => window.removeEventListener('pointerdown', this.land, true))
    this.stops.push(() => window.removeEventListener('click', click, true), () => window.removeEventListener('keydown', key), () => window.removeEventListener('resize', zoom), () => window.visualViewport?.removeEventListener('resize', zoom))
  }

  get pressed() { return this.press !== null }
  private get zoomed() { return isZoomed() }

  dispose() {
    this.release()
    this.press = null
    this.unhear?.()
    this.stops.forEach((stop) => stop())
    this.stops = []
    this.timers.forEach((timer) => window.clearTimeout(timer))
    this.timers.clear()
    this.root.classList.remove('is-grab', 'is-zoomed')
  }

  /** いま持っているものを、だまって手ばなす（紙のほうは、もう片づいている）。指がまだ動いていれば、次の動きで、つかみなおす */
  release() {
    const { press } = this
    this.stopWaiting()
    if (press?.finger) { if (press.state === 'drag') press.state = 'wait'; return }
    this.press = null
    if (press?.state === 'drag') {
      this.eat(press.x, press.y, 1e4)
      try { this.root.releasePointerCapture(press.id) } catch { /* もう離れている */ }
    }
  }

  private wait(ms: number, run: () => void) {
    const timer = window.setTimeout(() => { this.timers.delete(timer); run() }, ms)
    this.timers.add(timer)
    return timer
  }
  private stop(timer: number) { window.clearTimeout(timer); this.timers.delete(timer) }
  private stopWaiting() { this.stop(this.catching); this.catching = 0 }

  private point(event: Spot, mouse: boolean): Point { return { ...this.hooks.where(event.clientX, event.clientY), mouse } }

  /** ページが変わった。字のあるところを、つぎに要るときに測りなおす */
  forget() { this.words = null }

  private control(target: EventTarget | null, mouse: boolean) {
    const item = target instanceof Element ? target.closest(CONTROL) : null
    return item && !mouse && item.classList.contains(TAB) ? null : item
  }
  private stuck(target: EventTarget | null) { return target instanceof Element && target.closest(STUCK) !== null }

  /** その位置（とじ目の上のはしから）に、文字かボタンがあるか。紙が浮いて、DOM が切ってあるところでも分かるように、置き場所で見る */
  private overText(x: number, y: number): boolean {
    this.words ??= this.readWords()
    return this.words.some((box) => x > box.left - 4 && x < box.right + 4 && y > box.top - 3 && y < box.bottom + 3)
  }

  private readWords(): Box[] {
    const out: Box[] = []
    const range = document.createRange()
    for (const sheet of this.root.querySelectorAll('.pt-slot:not([inert]) .pt-sheet')) {
      const page = sheet.getBoundingClientRect()
      const add = (list: DOMRectList) => {
        for (const box of list) {
          if (!box.width || !box.height || box.left >= page.right || box.right <= page.left) continue
          const from = this.hooks.where(box.left, box.top)
          out.push({ left: from.x, top: from.y, right: from.x + box.width, bottom: from.y + box.height })
        }
      }
      sheet.querySelectorAll(CONTROL).forEach((item) => add(item.getClientRects()))
      const walk = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT)
      while (walk.nextNode()) {
        if (!walk.currentNode.textContent?.trim()) continue
        range.selectNodeContents(walk.currentNode)
        add(range.getClientRects())
      }
    }
    return out
  }

  /** マウスで紙を持てるところ：本の左右の暗いところぜんぶと、小口のそばの、文字のないところ（一枚ずつのときは、とじ目のそばも） */
  private canHold(event: { clientX: number; clientY: number; target: EventTarget | null }): boolean {
    if (this.control(event.target, true)) return false
    const { x, y } = this.hooks.where(event.clientX, event.clientY)
    const { from, to, height, spread } = this.hooks.edge()
    if (x < from || x > to) return true
    const page = spread ? to : to - from
    return (x > to - page * 0.18 || x < from + page * (spread ? 0.18 : 0.1)) && y > -40 && y < height + 40 && !this.overText(x, y)
  }
  /** 手の形を出すのは、持てるところのうち、本のすぐそばだけ */
  private beside({ x, y }: Point): boolean {
    const { from, to, height } = this.hooks.edge()
    return x > from - 60 && x < to + 60 && y > -40 && y < height + 40
  }

  /** この本の中の、選んである文字 */
  private get marked(): Range | null {
    const pick = document.getSelection()
    const range = pick && !pick.isCollapsed && pick.rangeCount ? pick.getRangeAt(0) : null
    return range?.intersectsNode(this.root) ? range : null
  }
  /** 開いているページに、選んである文字があるか（めくれて、かくれたページの印は数えない） */
  private chosen(): boolean {
    const { marked } = this
    return marked !== null && [...this.root.querySelectorAll('.pt-slot:not([inert]) .pt-sheet')].some((sheet) => marked.intersectsNode(sheet))
  }
  /** 選んである文字の印の上か */
  private onMark({ clientX: x, clientY: y }: Spot): boolean {
    return [...this.marked?.getClientRects() ?? []].some((box) => x > box.left - 4 && x < box.right + 4 && y > box.top - 4 && y < box.bottom + 4)
  }
  /** 選んである文字の、つまみ（はじめの字の上と、おわりの字の下に出る）の近くか */
  private onKnob({ clientX: x, clientY: y }: Spot): boolean {
    const boxes = this.marked?.getClientRects()
    if (!boxes?.length) return false
    const head = boxes[0]
    const tail = boxes[boxes.length - 1]
    return Math.hypot(x - head.left, y - head.top + 10) < KNOB || Math.hypot(x - tail.right, y - tail.bottom - 10) < KNOB
  }
  /** 選んである文字の印を消す。紙が動きだすときも（印のついたページが、かくれてしまうので） */
  unmark() { if (this.marked) document.getSelection()?.removeAllRanges() }

  // ---------- 指（touch の知らせ） ----------

  /** どこかを、新しく押した。前の指の click は、もう来ない */
  private land = (event: TouchEvent | PointerEvent) => {
    this.swallow = null
    if (!('touches' in event)) return
    const fresh = Array.from(event.changedTouches, (touch) => touch.identifier)
    const { places } = this
    this.places = new Map()
    for (const { identifier, clientX: x, clientY: y } of Array.from(event.touches)) {
      // 支えている指は、少しずつずれていくので、ところは、いつも見なおす。本が開くまえからふれていた、知らない指は、ずっと置いてあった指
      this.places.set(identifier, { x, y, at: fresh.includes(identifier) ? event.timeStamp : places.get(identifier)?.at ?? 0 })
    }
  }

  /** mine のほかにも、動いている指があるか（拡大の動き）。動かずに置いてあるだけの指（本を支えている親指など）は、数えない */
  private crowded(event: TouchEvent, mine: number): boolean {
    let moving = false
    for (const { identifier, clientX: x, clientY: y } of Array.from(event.touches)) {
      const place = this.places.get(identifier)
      if (!place) continue
      if (Math.hypot(x - place.x, y - place.y) > SHAKE) Object.assign(place, { x, y, at: event.timeStamp })
      if (identifier !== mine && event.timeStamp - place.at <= REST) moving = true
    }
    return moving
  }

  private touchDown = (event: TouchEvent) => {
    this.fingers = event.touches.length
    const touch = event.changedTouches[0]
    if (!touch) return
    // 二本目の指：拡大の動き。持っている紙はもどして、指がぜんぶ離れるまで何もしない
    if (this.crowded(event, touch.identifier)) { this.give(); return }
    // はじめの指。前の指の「はなした」が届いていなくても、ここでやりなおす（めくれないままにならないように）
    if (this.press) { this.give(); this.press = null }
    this.unhear?.()
    if (!this.hooks.active()) return
    const { control } = this.take(touch, { finger: true, id: touch.identifier, mouse: false, at: event.timeStamp }, event.target, false)
    this.hear(event.target)
    // 画面のはしから引いたとき、Safari が前の画面へもどってしまわないように
    if (event.cancelable && !this.zoomed && !control && (touch.clientX < RIM || touch.clientX > window.innerWidth - RIM)) event.preventDefault()
  }

  /** 指の知らせは、ずっと、さわったところの要素に来る。めくっているあいだにその要素が片づけられても聞こえるように、要素にもじかに聞く */
  private hear(target: EventTarget | null) {
    if (!target || target === this.root) return
    const lists = [['touchmove', this.touchMove], ['touchend', this.touchUp], ['touchcancel', this.touchLost]] as [string, EventListener][]
    lists.forEach(([name, run]) => target.addEventListener(name, run, { passive: false }))
    this.unhear = () => { this.unhear = null; lists.forEach(([name, run]) => target.removeEventListener(name, run)) }
  }

  /** この知らせの中の、見ている指。もう受けとった知らせなら null */
  private touchOf(event: TouchEvent): Touch | null {
    const { press, heard } = this
    this.heard = event
    if (event === heard || !press?.finger) return null
    // Safari の TouchList は、[...list] で開けないことがある
    return Array.from(event.changedTouches).find((touch) => touch.identifier === press.id) ?? null
  }

  private touchMove = (event: TouchEvent) => {
    const touch = this.touchOf(event)
    const { press } = this
    if (!touch || !press) return
    // 本の外に、二本目の指がふれた。置いてあるだけだった指も、動きだした
    if (this.crowded(event, press.id)) this.give()
    this.slide(press, touch, event.timeStamp)
    if (press.ours && event.cancelable) event.preventDefault()
  }

  private touchUp = (event: TouchEvent) => {
    this.fingers = event.touches.length
    const touch = this.touchOf(event)
    const { press } = this
    if (!touch || !press) return
    this.unhear?.()
    if (press.ours && event.cancelable) event.preventDefault()
    this.end(press, touch, event.timeStamp)
  }

  private touchLost = (event: TouchEvent) => {
    this.fingers = event.touches.length
    const { press } = this
    if (!this.touchOf(event) || !press) return
    this.unhear?.()
    this.taken(press)
  }

  // ---------- マウスとペン（pointer の知らせ） ----------

  private down = (event: PointerEvent) => {
    const mouse = event.pointerType === 'mouse'
    // 指は、touch の知らせで、もう受けとっている
    if (!mouse && this.fingers) return
    if (event.isPrimary) {
      // はじめの指。前の指の「はなした」が届いていなくても、ここでやりなおす（めくれないままにならないように）
      this.touches.clear()
      if (this.press) { this.give(); this.press = null }
    }
    if (!mouse) this.touches.add(event.pointerId)
    if (!this.hooks.active()) return
    if (this.press) {
      // 二本目の指：拡大の動き。持っている紙はもどして、指がぜんぶ離れるまで何もしない
      if (this.press.finger || this.press.id !== event.pointerId) this.give()
      return
    }
    if ((mouse && event.button !== 0) || this.touches.size > 1) return
    this.take(event, { finger: false, id: event.pointerId, mouse, at: event.timeStamp }, event.target, mouse && event.shiftKey)
  }

  private move = (event: PointerEvent) => {
    const { press } = this
    if (!press) {
      if (event.pointerType !== 'mouse' || event.buttons) return
      if (!this.hooks.active()) { this.leave(); return }
      // 角が浮くのは、紙を持てるところだけ（字や付箋の上では、寝たまま）
      const point = this.point(event, true)
      const hold = this.beside(point) && this.canHold(event)
      this.root.classList.toggle('is-grab', hold)
      this.hooks.hover(hold ? point : null)
      return
    }
    if (press.finger || press.id !== event.pointerId) return
    // 画面の外で、ボタンをはなしていた
    if (press.mouse && !(event.buttons & 1)) { this.lost(event); return }
    this.slide(press, event, event.timeStamp)
  }

  private up = (event: PointerEvent) => {
    this.touches.delete(event.pointerId)
    const { press } = this
    if (press && !press.finger && press.id === event.pointerId) this.end(press, event, event.timeStamp)
  }

  private lost = (event: PointerEvent) => {
    this.touches.delete(event.pointerId)
    const { press } = this
    if (press && !press.finger && press.id === event.pointerId) this.taken(press)
  }

  // ---------- 押す・動かす・はなす ----------

  /** 押した。extend … 選んである文字を広げる押しかた（Shift） */
  private take(spot: Spot, who: Pick<Press, 'finger' | 'id' | 'mouse' | 'at'>, on: EventTarget | null, extend: boolean): Press {
    const { mouse } = who
    const free = !mouse || this.canHold({ clientX: spot.clientX, clientY: spot.clientY, target: on })
    // 角が浮いているうちに、その下にかくれた字や付箋を押した：先に紙を下ろして、ほんとうに押したものを見つける
    const target = !free && this.hooks.flatten() ? document.elementFromPoint(spot.clientX, spot.clientY) : on
    const control = this.control(target, mouse)
    const button = control instanceof HTMLElement ? control : null
    let chosen = this.chosen()
    // 選びかたを変えるところ（Shift を押して広げる。つまみを引いて広げる。印にふれて、写すための窓を出す）は、ブラウザーにまかせる
    const knob = !mouse && chosen && this.onKnob(spot)
    const picking = mouse ? extend : knob || (chosen && this.onMark(spot))
    if (chosen && !picking && !control && this.hooks.turns(this.point(spot, mouse))) { this.unmark(); chosen = false }
    const press: Press = {
      ...who, x: spot.clientX, y: spot.clientY, state: 'wait', moved: 0, strayed: false, held: false, again: false, from: spot.clientX, caught: false, ours: false, peak: 0, control: control !== null || picking, button,
      hidden: button && on instanceof Node && !button.contains(on) ? button : null,
      free: free && !knob && !this.stuck(target), chosen, picking, trail: [{ x: spot.clientX, at: who.at }],
    }
    this.press = press
    this.hooks.press()
    this.stopWaiting()
    if (control || picking) return press
    this.catching = this.wait(PRESS, () => {
      if (this.press !== press || press.state !== 'wait' || this.zoomed) return
      if (this.hooks.catch(this.point({ clientX: press.x, clientY: press.y }, mouse))) { press.caught = true; this.begin(press) }
    })
    return press
  }

  private begin(press: Press) {
    press.state = 'drag'
    press.held = press.ours = true
    this.stopWaiting()
    this.stop(this.later)
    this.unmark()
    if (press.finger) return
    try { this.root.setPointerCapture(press.id) } catch { /* 指がもう離れていた */ }
  }

  /** この指では、もう何もしない */
  private give() {
    const { press } = this
    if (!press) return
    if (press.state === 'drag') this.hooks.cancel()
    press.state = 'off'
    press.ours = false
    this.stopWaiting()
  }

  /** 横への動きか */
  private sideways(press: Press, { clientX, clientY }: Spot, least: number) {
    const dx = Math.abs(clientX - press.x)
    return dx >= least && dx >= Math.abs(clientY - press.y) * (press.mouse ? 1.15 : SLANT)
  }

  /** この動きは、めくるものではないか（拡大しているあいだ。文字を選ぶ動き） */
  private foreign(press: Press) {
    if (!press.free || this.zoomed) return true
    if (press.mouse) return false
    // 長く置いてから動かしたのは、文字を選ぶ動き（押すまえから選んであった文字は、めくりはじめに消す）
    if (!press.chosen && this.chosen()) return true
    if (press.moved - press.at <= LONG) return false
    const from = this.hooks.where(press.x, press.y)
    return this.overText(from.x, from.y)
  }

  private slide(press: Press, spot: Spot, at: number) {
    if (press.state === 'off') return
    const { clientX: x, clientY: y } = spot
    press.trail.push({ x, at })
    while (press.trail.length > 2 && at - press.trail[0].at > 90) press.trail.shift()
    press.peak = Math.max(press.peak, Math.abs(x - press.x))
    if (press.state === 'drag') {
      if (this.hooks.drag(this.point(spot, press.mouse))) return
      // 逆の向きへ引きはじめた：紙がもどったところから、つかみなおす（動きの知らせがまばらでも、そこから先を落とさない）
      press.state = 'wait'
      press.again = true
      press.x = press.from + Math.sign(x - press.from) * BACK
      press.y = y
      press.at = at
      press.moved = press.peak = 0
    }
    const dx = x - press.x
    const dy = y - press.y
    if (!press.moved && Math.hypot(dx, dy) >= OWN) press.moved = at
    if (press.finger && press.moved && !press.ours && !press.picking && !this.foreign(press)) press.ours = true
    if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
      press.strayed = true
      if (press.mouse) { this.give(); return }
      this.stopWaiting()
    }
    if (!this.sideways(press, spot, START)) return
    if (this.foreign(press)) { this.give(); return }
    // 縦にずれてから横へ向かったときは、いま指のあるところを持つ（持った瞬間に、紙が指のほうへ跳ばないように）
    const start = press.strayed ? { clientX: x - Math.sign(dx) * START, clientY: y } : { clientX: press.x, clientY: press.y }
    // いま持てる紙がない（ぱらぱらめくっている、など）なら、次の動きで、もう一度。持てないまま、はなしたら、そこでめくる（end）
    if (!this.hooks.grab(this.point(start, press.mouse), dx < 0 ? 1 : -1)) { if (press.mouse) this.give(); return }
    press.from = start.clientX
    this.begin(press)
    this.hooks.drag(this.point(spot, press.mouse))
  }

  /** はなす前の、指の速さ（px/ms）。止めてからはなしたら、0 */
  private speedOf({ trail }: Press, at: number) {
    const last = trail[trail.length - 1]
    const first = trail[0]
    return at - last.at > 70 || last.at - first.at < 4 ? 0 : (last.x - first.x) / (last.at - first.at)
  }

  /** はっきりはらったなら、その向き（右が 1、左が -1） */
  private swipeOf(press: Press, x: number, at: number): 1 | -1 | 0 {
    const dx = x - press.x
    const far = Math.abs(dx)
    if (press.mouse || far < SWIPE || press.peak - far > RETURN) return 0
    const { from, to, spread } = this.hooks.edge()
    const enough = Math.min(ENOUGH, ((to - from) / (spread ? 2 : 1)) * ENOUGH_OF)
    const speed = this.speedOf(press, at) * Math.sign(dx)
    // もどした紙の向こうへ行ったときは、速くはらったときだけ（少し行きすぎただけのことがあるので）
    if (far < enough && (press.again ? speed < FAST : at - press.moved > QUICK && speed <= 0)) return 0
    return dx > 0 ? 1 : -1
  }

  /** 紙を持たないうちに、はらい終えたか（動きの知らせが、はなした知らせといっしょに来たときなど）。めくる向き */
  private flickOf(press: Press, spot: Spot): 1 | -1 | 0 {
    if (press.mouse || press.state !== 'wait' || !this.sideways(press, spot, SWIPE) || this.foreign(press)) return 0
    return spot.clientX < press.x ? 1 : -1
  }

  /** はなした */
  private end(press: Press, spot: Spot, at: number) {
    this.press = null
    this.stopWaiting()
    const { clientX: x, clientY: y } = spot
    const way = this.flickOf(press, spot)
    if (way) { this.eat(x, y); this.hooks.flick(way); return }
    let far = press.strayed || press.again || Math.hypot(x - press.x, y - press.y) > SHAKE
    if (press.state === 'drag') {
      // 押しただけのつもりで、指が少しすべった：紙は持たなかったことにして、押したほうをきく
      const slip = !press.mouse && !press.caught && !far && press.peak <= SHAKE && at - press.at < LONG
      if (!slip) {
        this.eat(x, y)
        const swipe = this.swipeOf(press, x, at)
        // もどした紙の向こうへ、少し行きすぎただけなら、はじめのまま
        if (press.again && !press.mouse && !swipe) this.hooks.cancel()
        else this.hooks.drop(this.speedOf(press, at), swipe)
        return
      }
      this.hooks.cancel()
      press.held = false
      far = false
    }
    // 指で引いたあとにも、click が来ることがある（画面が動かないので、iPhone では、少し引いただけなら、押したことになる）
    if (press.held || (far && !press.mouse)) this.eat(x, y)
    if (press.state === 'off' || far || press.held) return
    // ブラウザーの動きを止めたあとは、click も来ないので、かわりに押す
    const button = press.hidden ?? (press.ours && !press.picking ? press.button : null)
    if (button) { this.eat(x, y); button.click(); return }
    if (press.control) return
    // 文字が選んであるときに、まん中を押したら、印を消すだけ（マウスでは、ブラウザーが消す）
    if (press.chosen) { if (!press.mouse) this.unmark(); return }
    // いま選んだばかりの文字は、そのまま
    if (this.chosen() || (!press.mouse && at - press.at > LONG)) return
    const point = this.point(spot, press.mouse)
    if (press.mouse && !this.hooks.turns(point)) {
      // まん中は、二度押し（言葉を選ぶ）かもしれないので、少し待つ
      this.stop(this.later)
      this.later = this.wait(240, () => { if (!this.press && !this.chosen()) this.hooks.tap(point) })
      return
    }
    this.eat(x, y)
    this.hooks.tap(point)
  }

  /** とちゅうで取り上げられた（ブラウザーがその指を使いはじめた、電話がかかってきた、など）。横へ動いているさいちゅうだったら、めくる */
  private taken(press: Press) {
    this.press = null
    this.stopWaiting()
    const last = press.trail[press.trail.length - 1]
    const { x, at } = last
    const speed = this.speedOf(press, at)
    if (press.held) this.eat(x, press.y, 1e4)
    if (press.state === 'off') return
    const dx = x - press.x
    const way = this.swipeOf(press, x, at) || (!press.mouse && !press.again && Math.abs(dx) >= START && speed * dx > 0 ? (dx > 0 ? 1 : -1) : 0)
    if (press.state === 'drag') { if (way) this.hooks.drop(speed, way); else this.hooks.cancel() }
    else if (way && !press.strayed && !this.foreign(press)) this.hooks.flick(way > 0 ? -1 : 1)
  }

  private leave() { this.root.classList.remove('is-grab'); this.hooks.hover(null) }

  /** めくったあとに来る click は、下のボタンを押さないように、のみこむ */
  private eat(x: number, y: number, near = 60) { this.swallow = { until: performance.now() + 420, x, y, near } }
  private click(event: MouseEvent) {
    // キーボードで押した click や、かわりに押した click（detail 0）は、いつも通す
    if (!event.detail) return
    const { swallow } = this
    this.swallow = null
    if (!swallow || performance.now() > swallow.until || Math.hypot(event.clientX - swallow.x, event.clientY - swallow.y) > swallow.near) return
    event.preventDefault()
    event.stopImmediatePropagation()
  }

  private mouseDown = (event: MouseEvent) => {
    if (event.button !== 0 || !this.hooks.active() || this.control(event.target, true)) return
    this.stop(this.later)
    const point = this.point(event, true)
    const outside = point.y < 0 || point.y > this.hooks.edge().height
    // 余白や本の外から引くときと、つづけて押してめくるときに、文字が選ばれないように
    if (!this.canHold(event) && !outside && !(event.detail > 1 && this.hooks.turns(point))) return
    event.preventDefault()
    this.unmark()
  }

  /** トラックパッドを横にはらう：一度で一枚 */
  private roll = (event: WheelEvent) => {
    if (event.ctrlKey || Math.abs(event.deltaX) <= Math.abs(event.deltaY) || !this.hooks.active() || this.stuck(event.target)) return
    event.preventDefault()
    const { wheel } = this
    const by = event.deltaMode === 1 ? event.deltaX * 16 : event.deltaX
    const gap = event.timeStamp - wheel.at
    // はらったあとの余韻では、めくらない。強くはらいなおしたら、次の一枚
    if (gap > 160 || (wheel.locked && Math.abs(by) > Math.abs(wheel.last) * 1.6 + 12)) { wheel.sum = 0; wheel.locked = false }
    wheel.at = event.timeStamp
    wheel.last = by
    if (wheel.locked) return
    wheel.sum += by
    if (Math.abs(wheel.sum) < 48) return
    wheel.locked = true
    this.hooks.key(wheel.sum > 0 ? 'next' : 'back', false)
  }

  private key(event: KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || !this.hooks.active()) return
    const focus = event.target instanceof Element ? event.target : null
    if (focus?.closest('input,textarea,select,[contenteditable=true],[role=slider],[role=menu],[role=listbox]')) return
    // 本の上にひらいた窓の中のキーは、その窓のもの
    const box = focus?.closest('[role=dialog],dialog')
    if (box && !box.contains(this.root)) return
    const move = event.key === 'ArrowRight' || event.key === 'PageDown' ? 'next'
      : event.key === 'ArrowLeft' || event.key === 'PageUp' ? 'back'
        : event.key === 'Home' ? 'first' : event.key === 'End' ? 'last'
          : event.key === ' ' && !focus?.closest('a,button,summary,[role=button],[role=link]') ? (event.shiftKey ? 'back' : 'next') : null
    if (!move) return
    event.preventDefault()
    this.hooks.key(move, event.repeat)
  }
}
