// 物語のおわりの、立体の学びの書の動き：さいごの見開きの絵とぴったり重なって出て、とじて、光が覆うまで、金具をきらめかせて休んでいる。
// さいごの見開きで物語が待っているあいだと、名前を書くあいだに、もういちど 1 冊を、少しずつ用意する。動いている絵も、文字を打つ手も止めない。
// 間に合わないとき・途中で描けなくなったときは、絵の本がとじる（OpeningStorybook.tsx の writeClose と CoverBox）。
// 自分の時計は持たず、歓迎の毎フレームから frame() を呼ばれて動く。姿勢の数字は src/lib/book-swing.ts の closingSwing。
import { HALF_TALL, easeInOut, span } from '@/lib/book-spin'
import { CENTRED, CLOSED_AT, COVER, closingSwing, swingPose } from '@/lib/book-swing'
import type { Swing } from '@/lib/book-swing'
import { dropOpeningBook, onOpeningBookLost, openingBook, openingBookMade, paceOpeningBook, remakeOpeningBook } from '@/lib/opening-book3d'
import type { OpeningBook } from '@/lib/opening-book3d'
import { createStars } from './opening-solid-lights'
import { createSolidStage } from './opening-solid-stage'
import type { SolidStage } from './opening-solid-stage'

/** さわったり、文字を打ったりしたあと、用意を休んでおく長さ（ミリ秒） */
const BUSY_MS = 700
/** 歓迎が始まってからの秒。READY：ここまでに用意できなければ、絵の本がとじる（できていれば、ここから毎コマ描く）・OVER：絵に重なって出る（本はまだ暗く、札の奥にある。とじはじめるのは 3 秒） */
const READY = 2.2
const OVER = [2.4, 2.55] as const
/** 表紙の上を光が横切る・金具がきらめきはじめる */
const SHINE = [4.5, 5.8] as const
const GOLD = [4.4, 4.9] as const
/** 休んでいる本の、ひと息（秒）と、向きのゆれ（度）。はじめのひとゆれは時計回りに */
const BREATH = { seconds: 5.8, turn: 3.2, tilt: 1 }

export type ClosingStory = {
  /** 用意ができたか。できたら、絵の本の表紙は置かない。false にもどったら、その瞬間の絵の本がとじる */
  ready: (solid: boolean) => void
  /** ひらいた本に刷る絵：さいごの見開き。描けなければ null */
  picture: () => Promise<HTMLCanvasElement | null>
}
export type ClosingSolid = {
  /** 物語が動いているあいだ（めくる・カメラ）は、用意を止めておく */
  hold: (moving: boolean) => void
  /** 歓迎が始まってから s 秒の姿にする */
  frame: (s: number) => void
  /** 立体の本が、絵の本を覆っているか（覆っているあいだ、絵の本は出さない） */
  covers: () => boolean
  stop: () => void
}

export function createClosingSolid(root: HTMLElement, story: ClosingStory): ClosingSolid {
  const one = (name: string) => root.querySelector<HTMLElement>(name)
  const box = one('.opening-book-wrap')
  const host = one('.opening-solid')
  const stars = createStars()
  stars.box.classList.add('is-resting')
  // 表紙の上を横切る光：表紙の形に切りぬいた板を、立体の表紙にそって置く
  const shine = document.createElement('span')
  shine.className = 'opening-solid-shine'
  const band = document.createElement('i')
  shine.append(band)

  let on: OpeningBook | null = null
  let stage: SolidStage | null = null
  let ready = false
  let over = false
  let gone = false
  let stale = true
  let wide = 0
  let above = 0
  let origin = { x: 0, y: 0 }     // とじた本のまん中（canvas の中）
  let drawn = Infinity            // さいごに描いた姿の時刻

  /* ---------- 用意 ---------- */

  let moving = false
  let busyUntil = 0
  let timer = 0
  const calm = () => !moving && performance.now() >= busyUntil
  const pace = () => {
    window.clearTimeout(timer)
    if (gone || ready) return
    paceOpeningBook(calm() ? 'gentle' : 'still')
    if (!moving && !calm()) timer = window.setTimeout(pace, busyUntil - performance.now() + 4)
  }
  const busy = () => { busyUntil = performance.now() + BUSY_MS; pace() }
  const BUSY = ['keydown', 'input', 'compositionupdate', 'pointerdown', 'focusin'] as const
  /** だれも何もしていない、次のコマを待つ */
  const quiet = async () => {
    do await new Promise<void>((go) => { window.requestAnimationFrame(() => { window.setTimeout(go, 0) }) })
    while (!gone && !calm())
    if (gone) throw new Error('not needed')
  }

  const measure = () => {
    if (!on || !box) return
    const area = box.getBoundingClientRect()
    if (area.width < 40) return
    stale = false
    const home = root.getBoundingClientRect()
    wide = area.width
    above = (area.y - home.y) / wide
    const unit = COVER.width * wide
    const middle = { x: area.x + (COVER.x + CENTRED) * wide, y: area.y + COVER.y * area.height }
    // とじていく表紙が立つ高さから、とじた本の影まで
    const top = Math.max(home.y, Math.floor(area.y - 0.13 * wide))
    const room = Math.min(home.width, Math.ceil((wide * 1.06) / 2) * 2)
    const dots = window.devicePixelRatio || 1
    const left = Math.round(Math.max(home.x, middle.x - room / 2) * dots) / dots
    const tall = Math.ceil(Math.min(home.bottom, middle.y + unit * 0.92) - top)
    origin = { x: middle.x - left, y: middle.y - top }
    stage?.fit(area, { left, top, wide: room, tall }, stars.box)
    const place = { width: unit, height: unit * HALF_TALL * 2 }
    shine.style.width = `${place.width.toFixed(2)}px`
    shine.style.height = `${place.height.toFixed(2)}px`
    shine.style.left = `${(middle.x - area.x - place.width / 2).toFixed(2)}px`
    shine.style.top = `${(middle.y - area.y - place.height / 2).toFixed(2)}px`
  }
  const watcher = new ResizeObserver(() => { stale = true })

  const prepare = async () => {
    await openingBookMade()
    await quiet()
    const made = openingBook()
    if (!made || !box || !host) return
    const picture = await story.picture()
    await quiet()
    if (!picture) return
    made.book.print(picture, 'all')
    picture.width = 0
    await quiet()
    on = made
    stage = createSolidStage(host, on)
    on.canvas.style.opacity = '0.002'
    measure()
    stage.put(shine, stars.box)
    watcher.observe(root)
    watcher.observe(box)
    // 本当の大きさで、とじた姿とひらいた姿を 1 枚ずつ、見えない濃さで描いておく（出るときも、とじ終わるときも、引っかからないように）
    for (const s of [CLOSED_AT, 0]) {
      draw(s, closingSwing(s, above))
      await quiet()
    }
    if (!on) return
    ready = true
    story.ready(true)
  }

  /* ---------- とじる ---------- */

  const draw = (s: number, swing: Swing) => {
    if (!on) return
    drawn = s
    on.book.draw(swingPose(swing, wide, performance.now()))
  }
  const giveUp = () => {
    if (gone) return
    stop()
    story.ready(false)
  }
  const frame = (s: number) => {
    if (gone) return
    if (!ready) { if (s > READY) giveUp(); return }
    if (!on || !stage || s < READY) return
    if (stale) measure()
    const swing = closingSwing(s, above)
    const shown = span(OVER[0], OVER[1], s)
    const opacity = Math.max(0.002, shown).toFixed(3)
    if (on.canvas.style.opacity !== opacity) on.canvas.style.opacity = opacity
    if (shown === 1) {
      over = true
      stage.shade(swing)
    }
    // とじた本は、ゆっくり息をする。向きが少しずつ変わるので、金の飾りに映る明かりが動いて見える
    const calmly = easeInOut(span(CLOSED_AT - 0.3, CLOSED_AT + 1, s))
    const breath = ((s - CLOSED_AT + 0.3) / BREATH.seconds) * Math.PI
    swing.turn -= BREATH.turn * Math.sin(breath) * calmly
    swing.tilt -= BREATH.tilt * Math.sin(breath * 2) * calmly
    // 休んでいるあいだは、1 コマおきに描く
    if (s > CLOSED_AT + 1 && s - drawn < 0.025) return
    draw(s, swing)
    light(s, swing)
  }
  /** 表紙の上を横切る光と、金具のきらめき */
  const light = (s: number, swing: Swing) => {
    if (!on) return
    const { deep } = on.book
    const unit = COVER.width * wide
    const gold = span(GOLD[0], GOLD[1], s)
    stars.box.style.opacity = gold.toFixed(3)
    if (gold > 0) stars.write(0, swingPose(swing, wide, 0), origin, unit, deep, -1, s - GOLD[0])
    const bright = span(SHINE[0], SHINE[0] + 0.3, s) * (1 - span(SHINE[1] - 0.4, SHINE[1], s))
    shine.style.opacity = bright.toFixed(3)
    if (bright <= 0) return
    const far = 4 * (swing.spread.lens ?? 1) * unit
    const half = (deep / 2) * unit
    shine.style.transform = `translate3d(${((swing.x - CENTRED) * wide).toFixed(2)}px, ${(swing.y * wide).toFixed(2)}px, 0) scale(${swing.scale.toFixed(4)}) perspective(${far.toFixed(1)}px) translateZ(${(-half).toFixed(2)}px) rotateX(${swing.tilt.toFixed(3)}deg) rotateY(${swing.turn.toFixed(3)}deg) translateZ(${(half + 1).toFixed(2)}px)`
    band.style.transform = `translate3d(${(-76.92 + 98.46 * easeInOut(span(SHINE[0], SHINE[1], s))).toFixed(2)}%, 0, 0)`
  }

  const stop = () => {
    gone = true
    over = false
    window.clearTimeout(timer)
    for (const name of BUSY) root.removeEventListener(name, busy, true)
    watcher.disconnect()
    stage?.remove(shine, stars.box)
    stage = null
    on = null
    onOpeningBookLost(null)
    dropOpeningBook(true)
  }

  if (remakeOpeningBook()) {
    for (const name of BUSY) root.addEventListener(name, busy, true)
    onOpeningBookLost(giveUp)
    void prepare().catch(() => undefined)
  } else gone = true

  return {
    hold: (still) => {
      if (still === moving) return
      moving = still
      pace()
    },
    frame,
    covers: () => over,
    stop,
  }
}
