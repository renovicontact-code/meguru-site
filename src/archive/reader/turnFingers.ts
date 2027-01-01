// 指・マウス・キーボードを、「めくる」動きに読みかえる。画面には何も描かない。
//
// 決まりごと
// ・横に動かしたときだけ、めくる。画面は動かないので、縦に動かしても、何も起きない。はじめに少し縦へずれても、横へ向かえば、めくる
// ・二本指の拡大と、拡大しているあいだの指の動きは、ブラウザーにまかせる（touch-action: pinch-zoom）
// ・ボタン・付箋・リンクは、押せばいつもそちらが勝つ。その上から横に引けば、めくる（そのときは、押したことにしない）
// ・指を長く置いたら文字を選ぶ操作なので、めくらない。マウスは、文字の上から引けば文字を選び、小口の余白や、本の左右の暗いところから引けばめくる
// ・文字が選んであっても、めくるところを押したら、印を消してめくる（押しても何も起きない、ということがないように）
// ・指の動きを横取りする（setPointerCapture）のは、めくりはじめてから

export type Point = { x: number; y: number; mouse: boolean }

export type FingerHooks = {
  /** 画面の位置を、とじ目の上のはしからの位置に直す */
  where: (x: number, y: number) => { x: number; y: number }
  press: () => void
  /** 横に動きはじめた（way: 1 = 次へ、-1 = 前へ）。持てる紙がなければ false */
  grab: (point: Point, way: 1 | -1) => boolean
  /** 動いた。逆の向きへ引きはじめたら false（つかみなおす） */
  drag: (point: Point) => boolean
  /** はなした。speed は px/ms（右がプラス） */
  drop: (speed: number) => void
  cancel: () => void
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
  /** 一度でも紙を持った */
  held: boolean
  /** ボタンなどの上で押した */
  control: boolean
  /** 浮いた紙の下にかくれていたので、かわりに押してあげるボタン */
  hidden: HTMLElement | null
  /** 横に引いたら、めくってよい */
  free: boolean
  /** 押したとき、文字が選んであった */
  chosen: boolean
  trail: { x: number; at: number }[]
}

const CONTROL = 'a,button,input,textarea,select,label,summary,[role=button],[role=link],[role=slider],[contenteditable=true],[data-no-turn]'
/** 束のつめ。指では、小口をさわってめくるところと重なるので、マウスのときだけボタンにする */
const TAB = 'pt-tab'
/** この上では、横に引いてもめくらない */
const STUCK = 'input,textarea,select,[role=slider],[contenteditable=true],[data-no-turn]'
const START = 7
/** 指が縦にこれだけ動いたら、そのあと横へ向かっても、めくらない */
const STEEP = 48
const LONG = 460
const PRESS = 120
/** Safari の、画面のはしからの「戻る」の動きと取りあいになる幅 */
const RIM = 22

type Box = { left: number; top: number; right: number; bottom: number }

export class Fingers {
  private root: HTMLElement
  private hooks: FingerHooks
  private press: Press | null = null
  private touches = new Set<number>()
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
    on('pointerdown', this.down)
    on('pointermove', this.move)
    on('pointerup', this.up)
    on('pointercancel', this.lost)
    // 指は、はじめ、さわったところの要素のもの。本が受けとったときに、その要素の「手ばなした」が上がってくるので、本のものだけを見る
    on('lostpointercapture', (event) => { if (event.target === root && this.press?.id === event.pointerId && this.press.state === 'drag') this.lost(event) })
    on('pointerleave', (event) => { if (event.pointerType === 'mouse' && !this.press) this.leave() })
    on('mousedown', this.mouseDown)
    on('wheel', this.roll, { passive: false })
    on('touchstart', this.edge, { passive: false })
    const click = (event: MouseEvent) => this.click(event)
    const key = (event: KeyboardEvent) => this.key(event)
    const zoom = () => root.classList.toggle('is-zoomed', this.zoomed)
    window.addEventListener('click', click, true)
    window.addEventListener('keydown', key)
    window.visualViewport?.addEventListener('resize', zoom)
    this.stops.push(() => window.removeEventListener('click', click, true), () => window.removeEventListener('keydown', key), () => window.visualViewport?.removeEventListener('resize', zoom))
  }

  get pressed() { return this.press !== null }
  private get zoomed() { return (window.visualViewport?.scale ?? 1) > 1.02 }

  dispose() {
    this.release()
    this.stops.forEach((stop) => stop())
    this.stops = []
    this.timers.forEach((timer) => window.clearTimeout(timer))
    this.timers.clear()
    this.root.classList.remove('is-grab', 'is-zoomed')
  }

  /** いま持っているものを、だまって手ばなす（紙のほうは、もう片づいている） */
  release() {
    const { press } = this
    this.press = null
    this.stopWaiting()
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

  private point(event: { clientX: number; clientY: number }, mouse: boolean): Point { return { ...this.hooks.where(event.clientX, event.clientY), mouse } }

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
  private onMark({ clientX: x, clientY: y }: PointerEvent): boolean {
    return [...this.marked?.getClientRects() ?? []].some((box) => x > box.left - 4 && x < box.right + 4 && y > box.top - 4 && y < box.bottom + 4)
  }
  /** 選んである文字の印を消す。紙が動きだすときも（印のついたページが、かくれてしまうので） */
  unmark() { if (this.marked) document.getSelection()?.removeAllRanges() }

  private down = (event: PointerEvent) => {
    const mouse = event.pointerType === 'mouse'
    this.swallow = null
    if (event.isPrimary) {
      // はじめの指。前の指の「はなした」が届いていなくても、ここでやりなおす（めくれないままにならないように）
      this.touches.clear()
      if (this.press) { this.give(); this.press = null }
    }
    if (!mouse) this.touches.add(event.pointerId)
    if (!this.hooks.active()) return
    if (this.press) {
      // 二本目の指：拡大の動き。持っている紙はもどして、指がぜんぶ離れるまで何もしない
      if (this.press.id !== event.pointerId) this.give()
      return
    }
    if ((mouse && event.button !== 0) || this.touches.size > 1) return
    const free = !mouse || this.canHold(event)
    // 角が浮いているうちに、その下にかくれた字や付箋を押した：先に紙を下ろして、ほんとうに押したものを見つける
    const target = !free && this.hooks.flatten() ? document.elementFromPoint(event.clientX, event.clientY) : event.target
    const control = this.control(target, mouse)
    let chosen = this.chosen()
    // 選びかたを変えるところ（Shift を押して広げる。印にふれて、写すための窓を出す）は、ブラウザーにまかせる
    const picking = mouse ? event.shiftKey : chosen && this.onMark(event)
    if (chosen && !picking && !control && this.hooks.turns(this.point(event, mouse))) { this.unmark(); chosen = false }
    this.press = {
      id: event.pointerId, mouse, x: event.clientX, y: event.clientY, at: event.timeStamp, state: 'wait', moved: 0, strayed: false, held: false, control: control !== null || picking,
      hidden: control instanceof HTMLElement && event.target instanceof Node && !control.contains(event.target) ? control : null,
      free: free && !this.stuck(target), chosen, trail: [{ x: event.clientX, at: event.timeStamp }],
    }
    this.hooks.press()
    if (control || picking) return
    this.stopWaiting()
    this.catching = this.wait(PRESS, () => {
      const { press } = this
      if (!press || press.state !== 'wait' || this.zoomed) return
      if (this.hooks.catch(this.point({ clientX: press.x, clientY: press.y }, press.mouse))) this.begin(press)
    })
  }

  private begin(press: Press) {
    press.state = 'drag'
    press.held = true
    this.stopWaiting()
    this.stop(this.later)
    this.unmark()
    try { this.root.setPointerCapture(press.id) } catch { /* 指がもう離れていた */ }
  }

  /** この指では、もう何もしない */
  private give() {
    const { press } = this
    if (!press) return
    if (press.state === 'drag') this.hooks.cancel()
    press.state = 'off'
    this.stopWaiting()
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
    if (press.id !== event.pointerId || press.state === 'off') return
    // 画面の外で、ボタンをはなしていた
    if (press.mouse && !(event.buttons & 1)) { this.lost(event); return }
    const { clientX: x, clientY: y, timeStamp: at } = event
    press.trail.push({ x, at })
    while (press.trail.length > 2 && at - press.trail[0].at > 90) press.trail.shift()
    if (press.state === 'drag') {
      if (!this.hooks.drag(this.point(event, press.mouse))) { press.state = 'wait'; press.x = x; press.y = y; press.at = at; press.moved = 0 }
      return
    }
    const dx = x - press.x
    const dy = y - press.y
    if (!press.moved && Math.hypot(dx, dy) > 2.5) press.moved = at
    if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
      press.strayed = true
      if (press.mouse || Math.abs(dy) > STEEP) { this.give(); return }
      this.stopWaiting()
    }
    if (Math.abs(dx) < START || Math.abs(dx) < Math.abs(dy) * 1.15) return
    // 長く置いてから動かしたのは、文字を選ぶ動き（押すまえから選んであった文字は、めくりはじめに消す）
    if (!press.free || this.zoomed || (!press.mouse && (press.moved - press.at > LONG || (!press.chosen && this.chosen())))) { this.give(); return }
    // 縦にずれてから横へ向かったときは、いま指のあるところを持つ（持った瞬間に、紙が指のほうへ跳ばないように）
    const start = press.strayed ? { clientX: x - Math.sign(dx) * START, clientY: y } : { clientX: press.x, clientY: press.y }
    if (!this.hooks.grab(this.point(start, press.mouse), dx < 0 ? 1 : -1)) { this.give(); return }
    this.begin(press)
    this.hooks.drag(this.point(event, press.mouse))
  }

  private up = (event: PointerEvent) => {
    this.touches.delete(event.pointerId)
    const { press } = this
    if (!press || press.id !== event.pointerId) return
    this.press = null
    this.stopWaiting()
    const far = press.strayed || Math.hypot(event.clientX - press.x, event.clientY - press.y) > 10
    // 指で引いたあとにも、click が来ることがある（画面が動かないので、iPhone では、少し引いただけなら、押したことになる）
    if (press.held || (far && !press.mouse)) this.eat(event.clientX, event.clientY)
    if (press.state === 'off') return
    if (press.state === 'drag') {
      const last = press.trail.at(-1)
      const first = press.trail[0]
      // 止めてからはなしたら、速さはゼロ
      const still = !last || !first || event.timeStamp - last.at > 70 || last.at - first.at < 4
      this.hooks.drop(still ? 0 : (last.x - first.x) / (last.at - first.at))
      return
    }
    if (far) return
    if (press.hidden) { this.eat(event.clientX, event.clientY); press.hidden.click(); return }
    if (press.control) return
    // 文字が選んであるときに、まん中を押したら、印を消すだけ（マウスでは、ブラウザーが消す）
    if (press.chosen) { if (!press.mouse) this.unmark(); return }
    // いま選んだばかりの文字は、そのまま
    if (this.chosen() || (!press.mouse && event.timeStamp - press.at > LONG)) return
    const point = this.point(event, press.mouse)
    if (press.mouse && !this.hooks.turns(point)) {
      // まん中は、二度押し（言葉を選ぶ）かもしれないので、少し待つ
      this.stop(this.later)
      this.later = this.wait(240, () => { if (!this.press && !this.chosen()) this.hooks.tap(point) })
      return
    }
    this.eat(event.clientX, event.clientY)
    this.hooks.tap(point)
  }

  private lost = (event: PointerEvent) => {
    this.touches.delete(event.pointerId)
    const { press } = this
    if (!press || press.id !== event.pointerId) return
    if (press.state === 'drag') this.hooks.cancel()
    if (press.held) this.eat(press.x, press.y, 1e4)
    this.press = null
    this.stopWaiting()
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

  /** 画面のはしから引いたとき、Safari が前の画面へもどってしまわないように */
  private edge = (event: TouchEvent) => {
    const touch = event.touches[0]
    if (event.touches.length !== 1 || !touch || !this.hooks.active() || this.zoomed || this.control(event.target, false)) return
    if (event.cancelable && (touch.clientX < RIM || touch.clientX > window.innerWidth - RIM)) event.preventDefault()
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
