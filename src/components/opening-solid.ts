// 物語のはじめの、立体の学びの書の動き：降りてくる・指で回る・声に答える・正面へ向きなおる・ひらいて、ページがめくれて、ひらいた本の絵とぴったり重なる。
// はじめからおわりまで、同じ 1 冊の立体の本。重なりおえて止まってから、下に用意してある絵の本（見開き）へ渡して、片づける。
// 回るのは、本そのものに触れたときだけ。本の外のタップは「次へ」で、本は動かさない（この 2 つは、どちらか一方だけが起きる）。
// 本を描くのは src/archive/book3d（用意は src/lib/opening-book3d.ts）、姿勢の数字は src/lib/book-spin.ts（回る）と book-swing.ts（ひらく）、まわりの光は opening-solid-lights.ts。
// 自分の時計は持たず、物語の毎フレーム（OpeningStorybook.tsx）から frame() を呼ばれて動く。
// 立体の本がないとき・途中で描けなくなったときは、いつでもその瞬間の絵の本（CoverBox・Riffle）にもどり、物語はそのまま進む。
import type { SolidPose } from '@/archive/book3d'
import {
  FALL_REST, HALF_TALL, PAGES_HOME, REST_TILT, SPINE_HOME, TILT_LIMIT,
  bell, clamp, clearing, clockwise, covers, dodge, easeInOut, fallPose, fit, glide, landingSeconds, outline, span, spring, wobble, wrap,
} from '@/lib/book-spin'
import type { Room, Way } from '@/lib/book-spin'
import { CENTRED, COVER, OPENED_AT, openingSwing, swingPose } from '@/lib/book-swing'
import { OPENING_BOOK_ART } from '@/lib/opening-assets'
import type { OpeningLine } from '@/lib/opening-audio'
import { dropOpeningBook, onOpeningBookLost, openingBook, openingBookMade, paceOpeningBook, refuseOpeningBook } from '@/lib/opening-book3d'
import type { OpeningBook } from '@/lib/opening-book3d'
import { OPENING_CAPTIONS, OPENING_INTRO_TIMING } from '@/lib/opening-storyboard'
import { GLINT_SECONDS, STROKE, createStars, createTouchLights, strokeAlong } from './opening-solid-lights'
import type { Stroke } from './opening-solid-lights'
import { WIDTH, createSolidStage, moveFlashes } from './opening-solid-stage'
import type { SolidStage } from './opening-solid-stage'

const [FALL_FROM, FALL_TO] = OPENING_INTRO_TIMING.bookIn
/** 本を持っているあいだのさいごのテロップと、そこで物語の時計が待つ時刻（立体の本は、そこから openingSwing でひらく） */
const LAST = OPENING_CAPTIONS.filter((caption) => caption.spread < 0).length - 1
const GATE_AT = OPENING_CAPTIONS[LAST].hold
/** ひらきおえてから、下の絵の本へ渡しはじめるまでと、渡しおえるまでの秒。刷る絵が間に合わなかったときは、白いページから絵が浮かぶように、ゆっくり */
const HAND_OVER = { rest: 0.05, seconds: 0.15, blank: 0.45 }
/** ひらいたあと、はじめに止まったところで、立体の本を片づける。続けてタップされて止まらなくても、2 つめの見開きまでには */
const RELEASE_AT = 9.6
const RELEASE_BY = 18
/** 絵の本から入れかわるとき：絵の表紙に重なって出るまでの秒と、手に取った向きまでの秒（すぐそこの向きへ・ぐるりと回って） */
const RISE_FADE = 0.12
const RISE_SECONDS = [1, 1.6]
/** 1 枚描くのにこれより長くかかることが 3 度あったら、立体の本はあきらめて、これだけかけて絵の本に入れかえる（ミリ秒）。ready：絵の本を、見えない濃さで先に描かせておく長さ */
const CRAWL_MS = 250
const LEAVE_MS = { ready: 150, fade: 300 }
/** ひらくのに要る絵が間に合わないとき：正面に着くまでのさいごの lay ミリ秒で、絵の表紙にぴったり重なって、fade ミリ秒で絵の本に入れかわる */
const LATE_MS = { lay: 420, fade: 120 }
/** ひらくあいだに細かさを下げてよいのは、ここまで（さいごの紙が寝て、絵と重なるところでは変えない） */
const EASE_UNTIL = 7.8

const TURN_PER_PX = 0.42
const TILT_PER_PX = 0.22
const SLOP = 9
// ふるえた指のタップ：この長さと時間に収まる動きは、スライドではなくタップとして受ける
const SHAKY = { far: 16, ms: 260 }
// 本の外では、スライドですることがないので、もう少し大きくずれても「次へ」のタップとして受ける
const SHAKY_ASIDE = 36
// 本の輪郭から、この長さ（px）外までは、本に触れたことにする
const EDGE = 8
// 回っている本が通るところ（度）。真横を向くと細くなるので、回っているあいだは、ここをみな本とみなす
const SWEEP = [0, 30, 60, 90, 120, 150]
// いっぱいの厚みの本の重さ：指に少しだけ遅れてついてくる（1 秒あたり。bookHeft.ts の follow と同じ）
const FOLLOW = 27
const FRICTION = 1.8
const FLING_MAX = 1080
// 目に見えて回っている速さと、ちょんと触れるだけで止まる速さ（1 秒あたりの角度）
const TURNING = 15
const CATCH = 80
// 光の指がなでるとき、本がかたむく大きさ（度）
const STROKE_LEAN = 9
// 回っている本に、この長さ（ミリ秒）指をそえていたら、止めたとみなす（はなしても、ひと回ししない）。
// 自分ではらって回した本・ひとりで回っている本（つづけてたたくタップを取りこぼさないように、長め）
const HOLD = { flung: 120, other: 300 }
// 回したあとに、おまけで届く click を受けない長さ
const VETO_MS = 400
const CONTROLS = 'button, a, input, textarea, select, form'

/** 声に答えるところ：セリフの、頭からの秒（opening-voice.mp3 の波形で測った） */
type Answer = 'glint' | 'nod' | 'bow'
const ANSWERS: Partial<Record<OpeningLine, [Answer, number]>> = {
  L001: ['glint', 0.96],   // 「学びの書」
  L002: ['nod', 3.04],     // 「サポートしてくれる」
  L004: ['bow', 1.08],     // 「一緒に見ていこう」
}
const ANSWER_SECONDS = { glint: GLINT_SECONDS, nod: 0.9, bow: 1 }
// 声が聞こえないときは、テロップが見えてすぐ
const ANSWER_SILENT_MS = 350

export type SolidScene = {
  /** performance.now() */
  now: number
  /** 物語の時刻と、本の時刻 */
  t: number
  tb: number
  /** いま見えているテロップの番号（まだなら -1） */
  line: number
  /** テロップで物語の時計が止まっているか・声を読みおえて「次へ」が出ているか */
  waiting: boolean
  ready: boolean
}
export type SolidStory = {
  /** 次に止まるテロップの番号と、いまそこを早送りで通りすぎるところか（物語の時計） */
  clock: () => { next: number; passing: boolean }
  /** ふるえた指のタップ（ブラウザの click が来ないので、こちらから知らせる） */
  tapped: (x: number, y: number) => void
  /** 回る本の風の音。speed：1 秒に回る角度（null なら、おしまい） */
  air: (speed: number | null) => void
  /** settle：降りて止まるとき・lay：正面に着いて、ひらく姿になるとき */
  rustle: (kind: 'settle' | 'lay') => void
  /** 耳に聞こえている曲の時刻（鳴っていなければ null） */
  music: () => number | null
  /** 立体の本が見えているか。見えているあいだ、絵の本の表紙とめくれる紙は置かない。false になったら、その瞬間の絵の本にもどす */
  shown: (solid: boolean) => void
  /** ひらいた本に刷る絵：はじめの見開き（ひらいた本の絵に重ねたもの）。描けなければ null */
  picture: () => Promise<HTMLCanvasElement | null>
}
export type OpeningSolid = {
  frame: (scene: SolidScene) => void
  /** 絵本のタップ。本に触れたタップなら、時計回りにひと回しして true（物語は進めない）。本の外のタップなら、何もしないで false */
  tap: (x: number, y: number) => boolean
  /** セリフが耳に届く時刻（performance.now()）。声が聞こえないときは null */
  voice: (line: OpeningLine, at: number | null) => void
  /** 物語の時計が at をこえるときに、本が正面に着くまで待たせる。負：まだこれだけ待つ・正：これだけ過ぎた・null：待たない（秒） */
  gate: { at: number; open: () => number | null }
  stop: () => void
}

type Press = {
  id: number; x: number; y: number; fromX: number; fromY: number; at: number; far: number; moved: boolean; trail: { x: number; at: number }[]
  /** since：押した時刻（performance.now()。at は、できごとの時刻）・hold：何ミリ秒そえていたら、回る本を止めたとみなすか・caught：止めたか・flung：はらって回した本に触れたか */
  since: number; hold: number; caught: boolean; flung: boolean
}
type Aside = { id: number; x: number; y: number; at: number; far: number; early: boolean }
/** late：ひらくのに要る絵が間に合わなかった（絵の本がひらく） */
type Landing = { at: number; seconds: number; way: Way; shrink: number; lift: number; rustled: boolean; late: boolean }

export function createOpeningSolid(root: HTMLElement, story: SolidStory): OpeningSolid {
  const one = (name: string) => root.querySelector<HTMLElement>(name)
  const box = one('.opening-book-wrap')
  const host = one('.opening-solid')
  const captions = one('.opening-captions')
  const halo = one('.opening-halo > i')
  const touches = createTouchLights(one('.opening-touches'))
  const stars = createStars()

  // wait：まっ暗な中・flat：絵の本で始めた・rise：絵の本から立体へ・live：降りてきて、さわれる・land：正面へ・swing：ひらく（おわりに、絵の見開きへ渡す）
  // leave：描くのが間に合わないので、絵の本に入れかえる・done：絵の本だけ
  let phase: 'wait' | 'flat' | 'rise' | 'live' | 'land' | 'swing' | 'leave' | 'done' = 'wait'
  let on: OpeningBook | null = null
  let stage: SolidStage | null = null
  let last = 0
  let tb = 0
  let line = -1
  let lineAt = 0
  let readyAt = 0
  let settled = false
  let released = false

  /* 向き：降りてくる動き（fallPose）に、手で回したぶん（hand・tip）と、息のゆれ（sway）・押したときの沈み（tug）を足す */
  let mode: 'rest' | 'drag' | 'coast' | 'stop' | 'whirl' = 'rest'
  let hand = 0
  let want = 0
  let spin = 0
  let goal = 0
  let rate = 0
  let tip = 0
  let tipWant = 0
  let tipSpeed = 0
  let calm = 0             // 1＝だれもさわらず、息をしている
  let calmAt = 0
  let sway = 0
  let turns = 0            // 手で何回転したか。そのぶん、ページのあいだに光がたまる
  let touched = false
  let touchedAt = -1e9
  let hopAt = -1e9
  const tug = { x: 0, y: 0, vx: 0, vy: 0, wantX: 0, wantY: 0 }
  const ribbon = { angle: 0, speed: 0 }
  const answers = new Map<Answer, number>()
  let bowed = 0

  /* 見え方 */
  let room: Room | null = null
  let stale = true
  let middle = { x: 0, y: 0 }          // とじた本のまん中（画面の中）
  let origin = { x: 0, y: 0 }          // とじた本のまん中（canvas の中）
  let boxWidth = 0
  let boxHeight = 0
  let above = 0                        // 本の箱の上の、あいている長さ（箱の幅を 1 として）
  let limit = 1
  let restDrop = 0
  let perPx = TURN_PER_PX
  let size = 0             // いまの大きさ（ひらくときの何倍か。0 なら、すぐに合わせる）と、ひらくときの場所からの下がり（px）
  let drop = 0
  let shown: SolidPose = { turn: SPINE_HOME, tilt: REST_TILT, open: 0, x: 0, y: 0, scale: 1, flat: 0 }
  let alpha = 1
  let skipped = false
  let frames = 0
  let slow = 0
  let crawl = 0
  let eased = 0
  let parting = { at: 0, ms: 0, alpha: 1, cover: 0 }     // 絵の本に入れかえはじめる時刻と長さ、そのときの濃さ（立体の本・絵の表紙）

  let rise = { at: 0, to: 0 }
  let landing: Landing | null = null
  let opensAt = 0
  // ページに刷る絵：asked＝頼んだ・picture＝描けた（まだ刷っていない）・printed＝刷った
  let asked = false
  let picture: HTMLCanvasElement | null = null
  let printed = false
  let opened = false       // ひらきおえて、絵と重なった

  let press: Press | null = null
  let aside: Aside | null = null        // 本の外を押している指。early：本が降りてくるあいだから押している
  let onto: boolean | null = null       // さいごに押したのは、本の上か（タップとして受けたら null）
  let veto = 0             // この時刻（event.timeStamp）までの click は、回したあとのおまけ
  let shaky: { x: number; y: number } | null = null
  let stroke: Stroke | null = null
  const stroked: number[] = []

  const landed = () => tb >= FALL_TO
  const leaving = () => { const { next, passing } = story.clock(); return next > LAST || (next === LAST && passing) }
  /** ひと回ししたあとに止まる、このあと見せるテロップに合った向き（手で回したぶんとして） */
  const home = () => { const { next, passing } = story.clock(); return (next + (passing ? 1 : 0) >= 2 ? PAGES_HOME : SPINE_HOME) - SPINE_HOME }

  /* ---------- 大きさと場所 ---------- */

  const measure = () => {
    if (!on || !box || !captions) return
    const area = box.getBoundingClientRect()
    if (area.width < 40) return
    stale = false
    const { deep } = on.book
    const width = root.clientWidth
    const height = root.clientHeight
    const upright = height >= width     // CSS の (orientation: portrait) と同じ
    const unit = COVER.width * area.width
    boxWidth = area.width
    boxHeight = area.height
    above = area.y / area.width
    middle = { x: area.x + (COVER.x + CENTRED) * area.width, y: area.y + COVER.y * area.height }
    // テロップの上のはしは、いつも 2 行のときで決める（1 行のテロップに合わせると、次のテロップで本が動いてしまう）
    const text = captions.getBoundingClientRect()
    const { paddingTop, paddingBottom } = getComputedStyle(captions)
    const [over, under] = [parseFloat(paddingTop), parseFloat(paddingBottom)]
    const lines = clamp(width * 0.023, 17, 24) * (height <= 480 ? 1.5 : 1.7) * 2
    const caption = text.y + over + (upright ? 0 : (text.height - over - under - lines) / 2)
    // 本の上のすきま：たて長の画面では上の帯の下・よこ長では、高さのある画面ほど広く（上のはしにくっつくと、きゅうくつに見える）
    const sky = upright ? (one('.opening-topbar')?.getBoundingClientRect().height ?? 0) + 8 : height > 600 ? Math.max(24, height * 0.03) : 8
    const next: Room = { width, top: sky, foot: caption - 8, caption, unit }
    room = next
    limit = Math.min(...[32, SPINE_HOME, 42, -32, PAGES_HOME, -42].map((turn) => fit(next, turn, REST_TILT, deep, upright ? 1.32 : 1.24).scale))
    restDrop = fit(next, SPINE_HOME, REST_TILT, deep, limit).y - middle.y
    perPx = TURN_PER_PX * clamp(330 / (unit * limit), 0.8, 1.7)
    size = 0
    // 画面の上のはしからテロップまで、本が通るところだけに描く。幅は、手に取った大きな本も、ひらいた本も入るだけ（とちゅうでは変えない）。画面の点にそろえて置く
    const dots = window.devicePixelRatio || 1
    const wide = Math.min(width, Math.ceil(Math.max(unit * limit * 1.5, area.width * 1.06) / 2) * 2)
    const tall = Math.min(height, Math.ceil(Math.max(caption + 24, middle.y + unit * 0.92)))
    const left = Math.round(clamp(middle.x - wide / 2, 0, width - wide) * dots) / dots
    origin = { x: middle.x - left, y: middle.y }
    stage?.fit(area, { left, top: 0, wide, tall }, stars.box)
  }
  const watcher = new ResizeObserver(() => { stale = true })

  const centre = () => ({ x: middle.x, y: middle.y + shown.y })
  const reach = () => shown.scale * (room?.unit ?? 1)
  /** 画面のその場所が、いまさわれる本の上か */
  const onBook = (x: number, y: number) => {
    if (!on || phase !== 'live' || !landed()) return false
    const at = centre()
    const k = reach()
    const { deep } = on.book
    return (Math.abs(spin) > TURNING ? SWEEP : [shown.turn]).some((turn) => covers((x - at.x) / k, (at.y - y) / k, turn, shown.tilt, deep, EDGE / k))
  }

  /* ---------- 指 ---------- */

  /** 息のゆれを、手で回したぶんに入れてしまう（つかんだ瞬間に、向きがとばないように） */
  const bake = () => { hand += sway; sway = 0; calm = 0 }
  /** 触れたところ（ポインターのほう）が、少し沈む */
  const lean = (x: number, y: number, most: number) => {
    const at = centre()
    tug.wantX = clamp((x - at.x) / (0.5 * reach()), -1, 1) * most
    tug.wantY = clamp((at.y - y) / (HALF_TALL * reach()), -1, 1) * most * 0.78
  }
  const level = () => { tug.wantX = 0; tug.wantY = 0 }
  const cut = (now: number) => { if (stroke && !stroke.cut) stroke.cut = now }

  /** 本に触れる。from：本が降りてくるあいだから押していた指が、着いた本の上ですべりはじめたとき */
  const grip = ({ pointerId: id, clientX: x, clientY: y, timeStamp }: PointerEvent, from?: Aside) => {
    // 回っている本は、手をそえると止まる（止めただけで、ひと回しはしない）。ゆっくり回っている本を、ちょんとたたいたときは、ただのタップ
    const speed = Math.abs(spin)
    const flung = mode === 'coast' && speed > TURNING
    const least = speed > TURNING ? (flung ? HOLD.flung : HOLD.other) : Infinity
    onto = true
    touched = true
    touchedAt = performance.now()
    if (mode === 'coast') mode = 'stop'
    cut(touchedAt)
    lean(x, y, 4.5)
    touches.press(x, y)
    press = {
      id, x, y, fromX: from?.x ?? x, fromY: from?.y ?? y, at: from?.at ?? timeStamp, far: from?.far ?? 0, moved: !!from,
      trail: [{ x, at: timeStamp }], since: touchedAt, hold: least, caught: flung && speed > CATCH, flung,
    }
  }
  const down = (event: PointerEvent) => {
    if (!event.isPrimary) return
    const control = (event.target as Element).closest(CONTROLS)
    // ボタンの上で押して、外ではなしたときの click も、絵本のタップにしない
    veto = control ? event.timeStamp + 3000 : 0
    // 指で回しているとちゅうで、マウスでも押したとき：先の指は、はなしたことにする
    if (press) { touches.leave(performance.now()); level() }
    if (mode === 'drag') mode = 'stop'
    press = null
    aside = null
    onto = null
    shaky = null
    if (control || (event.pointerType === 'mouse' && event.button !== 0)) return
    const { pointerId: id, clientX: x, clientY: y, timeStamp: at } = event
    onto = onBook(x, y)
    if (onto) grip(event)
    // 本の外：「次へ」のタップ。本には何もしない（回っている本も、そのまま回しておく）
    else aside = { id, x, y, at, far: 0, early: !landed() }
  }
  /** 回っている本に指をそえて、ms たった：長ければ、止めたことにする */
  const hold = (ms: number) => {
    if (!press || press.caught || press.moved || ms < press.hold) return
    press.caught = true
    if (mode === 'whirl') mode = 'stop'
  }
  const move = (event: PointerEvent) => {
    const { clientX: x, clientY: y } = event
    if (aside?.id === event.pointerId) {
      if (event.pointerType === 'mouse' && !event.buttons) { aside = null; return }
      aside.far = Math.max(aside.far, Math.hypot(x - aside.x, y - aside.y))
      if (!aside.early || aside.far < SLOP || !onBook(x, y)) return
      grip(event, aside)
      aside = null
    }
    if (event.pointerType === 'mouse' && !press) {
      // マウス：本の上にあるあいだだけ、本はポインターのほうへ、ほんの少し顔を向ける
      const over = onBook(x, y)
      if (over) lean(x, y, 2.5)
      else if (root.dataset.solid) level()
      root.dataset.solid = over ? 'over' : ''
    }
    if (!press || press.id !== event.pointerId) return
    if (event.pointerType === 'mouse' && !event.buttons) { release(event, false); return }
    press.far = Math.max(press.far, Math.hypot(x - press.fromX, y - press.fromY))
    press.trail = [...press.trail.slice(-23), { x, at: event.timeStamp }]
    if (!press.moved) {
      if (press.far < SLOP) return
      press.moved = true
      press.x = x
      press.y = y
      // つかむのは、動きはじめてから（押したときにつかむと、「次へ」などのボタンが押せなくなる）
      if (event.pointerType === 'mouse') try { root.setPointerCapture(event.pointerId) } catch { /* つかめなくてもよい */ }
    }
    touchedAt = performance.now()
    touches.move(x, y)
    if (phase === 'live') {
      if (mode !== 'drag') {
        bake()
        level()
        mode = 'drag'
        want = hand
        tipWant = tip
        if (event.pointerType === 'mouse') root.dataset.solid = 'held'
      }
      want += (x - press.x) * perPx
      // ほとんど横のスライドでは、かたむけない
      const steep = Math.max(0, Math.abs(y - press.y) - 0.35 * Math.abs(x - press.x)) * Math.sign(y - press.y)
      tipWant = clamp(REST_TILT + tipWant - steep * TILT_PER_PX, ...TILT_LIMIT) - REST_TILT
    }
    press.x = x
    press.y = y
  }
  const release = (event: PointerEvent, lifted: boolean) => {
    if (veto) veto = event.timeStamp + VETO_MS
    if (aside?.id === event.pointerId) {
      const { far } = aside
      aside = null
      if (far >= SHAKY_ASIDE) veto = event.timeStamp + VETO_MS
      else if (lifted && far >= SLOP && event.pointerType !== 'mouse') shaky = { x: event.clientX, y: event.clientY }
      return
    }
    if (!press || press.id !== event.pointerId) return
    hold(event.timeStamp - press.at)
    const { trail, moved, caught, far, at, flung: turning } = press
    press = null
    touchedAt = performance.now()
    touches.leave(touchedAt)
    level()
    if (root.dataset.solid === 'held') root.dataset.solid = 'over'
    const light = lifted && moved && !turning && far < SHAKY.far && event.timeStamp - at < SHAKY.ms
    if (light) shaky = { x: event.clientX, y: event.clientY }
    if ((moved && !light) || caught) { veto = event.timeStamp + VETO_MS; onto = null }
    if (mode !== 'drag') return
    // はなす前の 0.1 秒の速さで回りつづける。指を止めてからはなしたら、そこで止まる
    const to = trail[trail.length - 1]
    const from = trail.find((point) => point !== to && to.at - point.at <= 100) ?? trail[trail.length - 2] ?? to
    const flung = lifted && !light && to.at > from.at && event.timeStamp - to.at < 80
    spin = flung ? clamp(((to.x - from.x) / (to.at - from.at)) * 1000 * perPx, -FLING_MAX, FLING_MAX) : 0
    mode = Math.abs(spin) > 6 ? 'coast' : 'rest'
  }
  const up = (event: PointerEvent) => release(event, true)
  const cancel = (event: PointerEvent) => release(event, false)
  // すべりはじめた touchmove を止めておく（Android は、次のタップを「はらった勢いを止めるタップ」とみなして、click を出さなくなる）
  const slide = (event: TouchEvent) => {
    const sliding = aside ? aside.far >= SLOP : press?.moved && (press.far >= SHAKY.far || event.timeStamp - press.at > SHAKY.ms)
    if (sliding && event.cancelable) event.preventDefault()
  }
  const lift = (event: TouchEvent) => {
    if (event.touches.length || (event.target as Element).closest(CONTROLS)) return
    const at = shaky
    shaky = null
    if ((!at && event.timeStamp >= veto) || !event.cancelable) return
    // ふるえた指の click は、来たり来なかったりする。止めて、こちらでタップとして受ける
    event.preventDefault()
    if (at) story.tapped(at.x, at.y)
  }
  const click = (event: MouseEvent) => {
    if ((event.target as Element).closest(CONTROLS) || event.timeStamp >= veto) return
    veto = 0
    event.stopPropagation()
  }
  const listen = (go: boolean) => {
    const set = (name: string, act: unknown, how?: AddEventListenerOptions) => root[go ? 'addEventListener' : 'removeEventListener'](name, act as EventListener, how)
    set('pointerdown', down)
    set('pointermove', move)
    set('pointerup', up)
    set('pointercancel', cancel)
    set('lostpointercapture', cancel)
    set('pointerleave', level)
    set('touchmove', slide, { passive: false })
    set('touchend', lift, { passive: false })
    set('click', click, { capture: true })
  }

  /* ---------- 立体の本を置く・片づける ---------- */

  const attach = () => {
    const ready = openingBook()
    if (on || !ready || !box || !host || !captions || ready.canvas.getContext('webgl2')?.isContextLost()) return
    on = ready
    stage = createSolidStage(host, on)
    alpha = 0
    on.canvas.style.opacity = '0'
    stars.box.style.opacity = '0'
    measure()
    stage.put(stars.box)
    watcher.observe(root)
    watcher.observe(box)
    listen(true)
    root.dataset.solid = ''
  }
  /** 手をはなす：ここから先は、さわっても回らない（本の上のタップも「次へ」になる） */
  const letGo = () => {
    press = null
    aside = null
    onto = null
    listen(false)
    delete root.dataset.solid
    touches.remove()
    story.air(null)
  }
  const finish = () => {
    phase = 'done'
    letGo()
    watcher.disconnect()
    showCover(null)
    if (halo) { halo.style.translate = ''; halo.style.scale = '' }
    const sparkles = one('.opening-fall-sparkles')
    if (sparkles) sparkles.style.transform = ''
    stage?.remove(stars.box)
    stage = null
    on = null
    if (picture) picture.width = 0
    picture = null
  }
  /** 立体の本をやめて、絵の本で進める */
  const giveUp = () => {
    if (phase === 'done') return
    finish()
    story.shown(false)
  }
  /** このさきは、絵の本で進める。まだ用意のとちゅうなら、そこでやめさせる（できあがっている本は、物語が止まっているところで片づける） */
  const stayFlat = () => {
    giveUp()
    if (openingBook()) paceOpeningBook('still')
    else dropOpeningBook()
  }
  const show = (value: number) => {
    if (!on || value === alpha) return
    alpha = value
    on.canvas.style.opacity = value.toFixed(3)
    stars.box.style.opacity = value.toFixed(3)
  }
  /** 絵の本の表紙の濃さ（null なら、ふつうにもどす） */
  const showCover = (value: number | null) => {
    const cover = one('.opening-coverbox')
    if (cover && cover.style.opacity !== String(value ?? '')) cover.style.opacity = String(value ?? '')
  }

  /* ---------- ページに刷る絵 ---------- */

  /** はじめの見開きの絵を、少しずつ描いておく */
  const ask = () => {
    if (asked) return
    asked = true
    void story.picture().then((made) => {
      if (phase === 'done' || phase === 'swing') { if (made) made.width = 0 } else picture = made
    })
  }
  /** 描けた絵を、本のさいごの紙の裏に刷る（GPU へ送るので、少しだけ画面が止まる） */
  const print = () => {
    if (!picture || !on?.opens) return
    on.book.print(picture, 'last')
    picture.width = 0
    picture = null
    printed = true
  }

  /* ---------- 回す ---------- */

  const whirl = (now: number) => {
    bake()
    cut(now)
    const going = mode === 'whirl'
    // 回っているとちゅうなら、もう 1 回転たす（ほとんど回りおえていたら、はじめから 1 回転）
    const next = clockwise(going ? Math.min(hand, goal + 149) : hand, home(), 150)
    // 続けてたたいても、ためるのは 3 回転まで
    if (!going || hand - next <= 1100) goal = next
    rate = clamp(4 * Math.sqrt(360 / Math.max(1, hand - goal)), 2.6, 4)
    if (!going) spin = Math.min(spin, 0) - 260
    mode = 'whirl'
    // はねているとちゅうなら、いまの高さから、もういちど
    const hopped = span(0, 620, now - hopAt)
    hopAt = now - 620 * Math.min(hopped, 1 - hopped)
    touchedAt = now
  }
  /** 正面へ向きなおって、ひらきはじめる姿（openingSwing のはじめ。少しだけ横から見ている）に着く */
  const land = (now: number, music: number | null) => {
    const seconds = landingSeconds(music)
    const speed = mode === 'rest' || mode === 'drag' ? 0 : clamp(spin, -FLING_MAX, 240)
    const { turn, tilt, flat, scale, y } = shown
    const to = openingSwing(GATE_AT)
    // 止まっている本は、正面までの残りだけ（近いほうへ）。回っている本は、そのいきおいのぶんも時計回りに回ってから
    const front = Math.abs(speed) < TURNING ? turn - wrap(turn - to.turn) : clockwise(turn, to.turn, 0.42 * Math.abs(speed) * seconds)
    const run = glide(turn, front, speed > 0 ? speed : Math.min(speed, 0.19 * (front - turn)), seconds)
    const way: Way = (p) => {
      const away = 1 - easeInOut(span(0.12, 1, p))
      return {
        turn: run(p * seconds) - front + to.turn, tilt: to.tilt + (tilt - to.tilt) * (1 - easeInOut(span(0, 0.82, p))), scale: 1 + (scale - 1) * away, y: y * away,
        flat: flat * (1 - span(0, 0.2, p)),
      }
    }
    landing = { at: now, seconds, way, ...(room && on ? clearing(way, room, middle.y, on.book.deep) : { shrink: 0, lift: 0 }), rustled: false, late: false }
    opensAt = now + seconds * 1000
    press = null
    aside = null
    cut(now)
    touches.leave(now)
    phase = 'land'
  }
  const moveHand = (now: number, dt: number) => {
    const before = hand
    if (press) hold(now - press.since)
    if (mode === 'drag') {
      hand += (want - hand) * (1 - Math.exp(-FOLLOW * dt))
      if (dt > 0) spin = (hand - before) / dt
    } else if (mode === 'whirl') {
      const [left, speed] = spring(hand - goal, spin, rate, dt)
      hand = goal + left
      spin = speed
      if (Math.abs(left) < 0.05 && Math.abs(speed) < 0.5) { hand = goal; spin = 0; mode = 'rest' }
    } else if (mode === 'coast' || mode === 'stop') {
      const drag = mode === 'stop' ? 14 : FRICTION
      const fade = Math.exp(-drag * dt)
      hand += (spin * (1 - fade)) / drag
      spin *= fade
      if (Math.abs(spin) < 4) { spin = 0; mode = 'rest' }
    }
    turns += Math.abs(hand - before) / 360
    // 前後のかたむきは、はなしてから少しおいて、もとへ
    if (mode === 'drag') { tip += (tipWant - tip) * (1 - Math.exp(-FOLLOW * dt)); tipSpeed = 0 }
    else [tip, tipSpeed] = spring(tip, tipSpeed, now - touchedAt > 250 ? 3.6 : 0.6, dt)
    ;[tug.x, tug.vx] = wobble(tug.x, tug.vx, tug.wantX, 260, 17, dt)
    ;[tug.y, tug.vy] = wobble(tug.y, tug.vy, tug.wantY, 260, 17, dt)
    // しおりは、回るいきおいで外へ振れて、止まるとゆれてもどる
    ;[ribbon.angle, ribbon.speed] = wobble(ribbon.angle, ribbon.speed, -Math.min(28, 14 * (spin / 540) ** 2), 70, 3, dt)
    // だれもさわらないあいだは、5.8 秒でひと息（トップページのエコーと同じ）。はじめのひとゆれは時計回りに
    const still = mode === 'rest' && !press && tb >= FALL_TO + FALL_REST && now - touchedAt > 500
    if (still && calm === 0) calmAt = now
    calm = clamp(calm + (still ? dt / 0.9 : -dt / 0.25), 0, 1)
    sway = -5 * Math.sin(breath(now) / 2) * easeInOut(calm)
  }
  const breath = (now: number) => ((now - calmAt) / 5800) * 2 * Math.PI

  /** 声への答えの、始まってからの秒（まだ・なければ負） */
  const answer = (now: number, kind: Answer) => {
    const at = answers.get(kind)
    if (at === undefined || now < at) return -1
    const s = (now - at) / 1000
    // 手に持っているあいだは、本は自分では動かない
    if (s >= ANSWER_SECONDS[kind] || (kind !== 'glint' && mode === 'drag' && s < 0.1)) {
      answers.delete(kind)
      if (kind === 'bow' && mode !== 'drag') bowed = 1
      return -1
    }
    return s
  }

  /** 光の指が、本をなでる。本は、指の通るほうへ少しかたむくだけで、回らない */
  const followStroke = (now: number) => {
    if (!stroke || stroke.cut) return
    const s = (now - stroke.at) / 1000 - STROKE.in
    if (s >= 0 && s < STROKE.across) lean(stroke.x0 + (stroke.x1 - stroke.x0) * strokeAlong(s / STROKE.across), stroke.y, STROKE_LEAN)
    else if (s >= STROKE.across) level()
    if (s > STROKE.across + STROKE.out) stroke = null
  }
  /** まだだれも本にさわっていなければ、光の指が本をなでて、さわれることを知らせる（ちがうテロップで 2 回まで） */
  const maybeStroke = (now: number, scene: SolidScene) => {
    if (touched || stroke || stroked.length > 1 || stroked.includes(line) || line < 0 || line >= LAST || aside || leaving()) return
    // はじめのテロップでは「次へ」が出てから。あとのテロップでは、声を聴いているあいだに。
    // 3 つめのテロップでは、ページのあいだの光を見せたいので、まだ一度も出ていないときだけ
    if (line === 0 ? !scene.ready || now - readyAt < 1600 : now - lineAt < 1500 || (line > 1 && stroked.length > 0)) return
    const at = centre()
    const k = limit * (room?.unit ?? 0)
    const far = 0.3 * k
    stroke = { at: now, x0: at.x + far, x1: at.x - far, y: at.y + far, radius: Math.max(26, 0.13 * k), cut: 0 }
    stroked.push(line)
  }

  /* ---------- 毎フレーム ---------- */

  /** 描くのが間に合わない端末では、細かさを下げる（2 回まで）。それでも 1 秒に 16 枚も描けなければ、絵の本に入れかえる。
   *  1 秒に 4 枚も描けないときは、すぐに（物語の時計は、描けた枚数だけ進むので、降りてくるだけで何十秒もかかってしまう）。
   *  ひらきはじめたら、細かさは下げても、さいごまで立体の本のまま */
  const watchSpeed = (now: number, gap: number, t: number) => {
    const swinging = phase === 'swing'
    if (swinging ? t > EASE_UNTIL : phase !== 'live' || (mode === 'rest' && landed())) return
    frames += 1
    if (gap > (eased < 2 ? 42 : 62)) slow += 1
    if (gap > CRAWL_MS) crawl += 1
    const [enough, many] = swinging ? [10, 6] : [24, 15]
    if (!swinging && !leaving() && (crawl > 2 || (eased > 1 && landed() && frames >= enough && slow > many))) {
      phase = 'leave'
      parting = { at: now + LEAVE_MS.ready, ms: LEAVE_MS.fade, alpha, cover: 0 }
      refuseOpeningBook()
      story.shown(false)
      return
    }
    if (frames < enough) return
    if (slow > many && eased < 2) { eased += 1; on?.book.ease() }
    frames = 0
    slow = 0
    crawl = 0
  }

  /** 画面の上のはしで切れない、いちばん高いところ（絵の表紙の場所からの下がりとして） */
  const highest = (turn: number, tilt: number, scale: number, deep: number, space: Room) => outline(turn, tilt, deep).up * scale * space.unit + 3 - middle.y

  const livePose = (now: number, dt: number, deep: number, space: Room, gathered: number): SolidPose => {
    const fall = fallPose(tb, FALL_FROM, FALL_TO)
    moveHand(now, dt)
    const nod = 4 * bell(span(0, ANSWER_SECONDS.nod, answer(now, 'nod')))
    // answer() は、おわりのコマで bowed を 1 にする。bowed は、そのあとで読む
    const bowing = easeInOut(span(0, ANSWER_SECONDS.bow, answer(now, 'bow')))
    const bow = Math.max(bowed, bowing)
    const turn = fall.turn + hand + sway + tug.x
    const tilt = clamp(fall.tilt + tip + tug.y - nod - 5 * bow, ...TILT_LIMIT)
    // 大きさ：ちぢむときはすぐに（テロップにかからないように）、大きくなるときはなめらかに
    const place = fit(space, turn, tilt, deep, limit)
    const ease = size ? 1 - Math.exp(-dt / 0.09) : 1
    size = Math.min(place.scale, size + (place.scale - size) * ease)
    drop += (place.y - middle.y - drop) * ease
    const hop = Math.sin(Math.PI * span(0, 620, now - hopAt))
    show(fall.shown)
    const scale = Math.min(size * fall.scale * (1 + 0.025 * hop + 0.025 * bow), fit(space, turn, tilt, deep, 9).scale)
    return {
      turn, tilt, open: 0, x: CENTRED * boxWidth, flat: 0, scale,
      y: Math.max(highest(turn, tilt, scale, deep, space), drop - 0.03 * space.unit * hop - 1.6 * Math.sin(breath(now)) * easeInOut(calm)),
      // 高さは、本の絵の px で。落ちてくるあいだも、影は床に残る（まん中は少し奥にあるので、そのぶん小さく見える）
      rise: (fall.high * boxHeight * WIDTH) / space.unit / (4 / (4 + deep / 2)),
      lean: fall.lean, glow: fall.glow, ribbon: ribbon.angle, seep: gathered, seepAt: now / 1000, ajar: 1.2 * gathered,
    }
  }
  /** 絵の表紙にぴったり重なって出て、下の絵を消してから、厚みをもたせて、時計回りに手に取った向きへ */
  const risePose = (now: number, gathered: number): SolidPose => {
    const s = (now - rise.at) / 1000
    const p = span(RISE_FADE, RISE_FADE + RISE_SECONDS[rise.to < -180 ? 1 : 0], s)
    const e = easeInOut(p)
    const covered = alpha >= 1
    show(span(0, RISE_FADE, s))
    if (alpha >= 1 && !covered) { showCover(0); story.shown(true) }
    if (p >= 1) { phase = 'live'; hand = rise.to - SPINE_HOME; size = limit; drop = restDrop; touchedAt = now }
    return {
      turn: rise.to * e, tilt: REST_TILT * e, open: 0, x: CENTRED * boxWidth, y: restDrop * e, scale: 1 + (limit - 1) * e, flat: 1 - easeInOut(span(0, 0.24, p)),
      seep: gathered * e, seepAt: now / 1000, ajar: 1.2 * gathered * e,
    }
  }
  const landPose = (now: number, { at, seconds, way, shrink, lift, late }: Landing, deep: number, space: Room, gathered: number): SolidPose => {
    const p = clamp((now - at) / 1000 / seconds, 0, 1)
    const from = way(p)
    const lay = late ? easeInOut(1 - span(0, LATE_MS.lay, opensAt - now)) : 0
    const [turn, tilt] = [from.turn * (1 - lay), from.tilt * (1 - lay)]
    // 厚みが消えるのは、正面までさいごの 45 度だけ（背や小口が見えているうちに、ぺしゃんこにしない）
    const flat = Math.max(from.flat, lay * easeInOut(1 - span(0, 45, Math.abs(turn))))
    // 立体の本がふたをしているうちに、絵の表紙と、その影や光も出しておく
    if (late) showCover(Math.max(0.002, easeInOut(span(0.7, 1, lay))))
    const settle = easeInOut(span(0.12, 1, p))
    const scale = from.scale * (1 - shrink * dodge(p))
    return {
      turn, tilt, flat, open: 0, x: CENTRED * boxWidth, scale,
      // とちゅうで端末の向きが変わって、道すじが画面に合わなくなっても、上で切れないように
      y: Math.max(highest(turn, tilt, scale, deep, space), from.y - lift * dodge(p)),
      seep: gathered + (0.45 - gathered) * settle, seepAt: now / 1000, ajar: 1.2 * gathered * (1 - settle), ribbon: ribbon.angle * (1 - settle),
    }
  }
  /** ひらいていく。姿は物語の時刻だけで決まる（遅い端末では、描く枚数がへるだけ） */
  const swing = (now: number, t: number, gap: number) => {
    if (!on || !stage || !room) return
    const over = OPENED_AT + HAND_OVER.rest
    const left = 1 - span(over, over + (printed ? HAND_OVER.seconds : HAND_OVER.blank), t)
    if (left <= 0) { finish(); return }
    show(left)
    // 表紙のきらめきは、もう出さない（show は、本の濃さを、きらめきにも書く）
    if (opened) { stars.box.style.opacity = '0'; return }
    // 重なりおえたら、下の絵の本があらわれる（影も、絵の本の影にかわる）。立体の本は、もう描きなおさない
    opened = t >= OPENED_AT
    const open = openingSwing(t, above)
    stage.shade(open, opened ? 0 : 1)
    shown = swingPose(open, boxWidth, now)
    on.book.draw(shown)
    moveFlashes(one('.opening-solid-front'), open, OPENING_BOOK_ART.emblem, on.book.deep)
    const gold = 1 - span(GATE_AT, GATE_AT + 0.3, t)
    if (gold > 0) stars.write(now, shown, origin, room.unit, on.book.deep, -1)
    stars.box.style.opacity = gold.toFixed(3)
    watchSpeed(now, gap, t)
  }

  const step = (scene: SolidScene) => {
    const { now, t } = scene
    const gap = last ? now - last : 16
    const dt = clamp(gap / 1000, 0, 0.1)
    const fell = tb
    last = now
    tb = scene.tb
    if (scene.line !== line) { line = scene.line; lineAt = now; readyAt = 0 }
    if (scene.ready && !readyAt) readyAt = now

    if (phase === 'wait') {
      attach()
      phase = on ? 'live' : 'flat'
      story.shown(!!on)
    }
    if (phase === 'flat') {
      // 絵の本で始まったとき：物語が待っているあいだだけ用意を続け、できたら入れかわる。さいごのテロップでは、もう入れかわらない
      if (line >= LAST || leaving()) { stayFlat(); return }
      const quiet = scene.waiting && landed()
      paceOpeningBook(quiet ? 'gentle' : 'still')
      // 立体の本が重なりおえるまで、絵の表紙は見せておく（[data-solid] では、かくれる）
      if (quiet && openingBook()) { showCover(1); attach() }
      if (!on) return
      rise = { at: now, to: clockwise(0, SPINE_HOME + home(), 0) }
      phase = 'rise'
    }
    if (phase === 'done') {
      // 片づけの引っかかりが、ひらく動きやめくる動きにかからないように、止まっているところで
      if (!released && t > (scene.waiting ? RELEASE_AT : RELEASE_BY)) { released = true; dropOpeningBook(true) }
      return
    }
    if (!on) return
    if (phase === 'leave') {
      const p = span(0, parting.ms, now - parting.at)
      show(parting.alpha * (1 - p))
      showCover(Math.max(0.002, parting.cover, p))
      if (p >= 1) finish()
      return
    }
    if (stale) measure()
    if (!room) return
    if (!on.opens && !landing?.late) {
      // ひらくのに要る絵を足すのは、だれも本を回していないあいだに。さいごのテロップからは、もう待たない
      const resting = phase === 'live' && landed() && ((mode === 'rest' && !press) || line >= LAST)
      const late = !!landing && now > opensAt - LATE_MS.lay
      paceOpeningBook((resting || phase === 'land') && !late ? 'gentle' : 'still')
      // 間に合わなかった：絵の本を用意して、着くまでに、その表紙に重なる姿になる
      if (landing && late) { landing.late = true; story.shown(false) }
    }
    if (phase === 'land' && !landing?.late && t > GATE_AT) {
      phase = 'swing'
      letGo()
    }
    if (phase === 'swing') { swing(now, t, gap); return }
    // 光が集まる：物語が進むと満ちていく。その前でも、たくさん回した本には、少したまっている
    const gathered = Math.max(0.35 * (1 - Math.exp(-turns / 2.5)), easeInOut(span(4.3, 5.75, t)))
    const before = shown.turn
    if (phase === 'live') {
      followStroke(now)
      shown = livePose(now, dt, on.book.deep, room, gathered)
      maybeStroke(now, scene)
      if (!settled && tb >= FALL_TO - 0.68) { settled = true; if (fell < FALL_TO - 0.68) story.rustle('settle') }
      if (on.opens && tb >= FALL_TO + FALL_REST) ask()
      // 刷るのは、描けたらすぐ、息をしているだけのところで（とてもゆっくりなので、少し止まっても見えない）。次々にタップする人でも、ひらくまえに済むように
      const quiet = calm === 1 && !stroke && !aside && now - lineAt > 500 && [...answers.values()].every((at) => now < at)
      if (quiet) print()
    } else if (phase === 'rise') shown = risePose(now, gathered)
    else if (landing) {
      if (!landing.rustled && now - landing.at >= landing.seconds * 1000 - 280) { landing.rustled = true; story.rustle('lay') }
      shown = landPose(now, landing, on.book.deep, room, gathered)
    }
    story.air(dt > 0 ? Math.abs(wrap(shown.turn - before)) / dt : 0)
    touches.write(now, stroke)
    if (stroke?.cut && now - stroke.cut > 180) stroke = null

    // 息をしているだけのあいだは、1 コマおきに描く（電池のため）
    skipped = !skipped && phase === 'live' && calm === 1 && answers.size === 0 && !stroke && Math.abs(tug.vx) + Math.abs(tug.vy) < 0.2
    if (skipped) return
    if (halo) {
      halo.style.translate = `0 ${(shown.y * 0.8).toFixed(1)}px`
      halo.style.scale = (1 + (shown.scale - 1) * 0.6).toFixed(3)
    }
    const sparkles = landed() ? null : one('.opening-fall-sparkles')
    if (sparkles) sparkles.style.transform = `translate3d(0, ${restDrop.toFixed(1)}px, 0) scale(${limit.toFixed(3)})`
    on.book.draw(shown)
    stars.write(now, shown, origin, room.unit, on.book.deep, answer(now, 'glint'))
    watchSpeed(now, gap, t)
    // ぴったり重なった：絵の本がひらきはじめるまえに、入れかわる
    if (landing?.late && t > GATE_AT) {
      phase = 'leave'
      parting = { at: now, ms: LATE_MS.fade, alpha: 1, cover: 1 }
      letGo()
    }
  }

  // まっ暗なあいだにできあがったら、すぐに置いて、本当の大きさで 1 枚描いておく（はじめに見える 1 枚が、引っかからないように）
  const early = () => {
    if (phase !== 'wait') return
    try {
      attach()
      if (!on) return
      story.shown(true)
      // ひらいているとちゅうの姿も、先に描いておく（画面に出るのは、そのあとに描く、とじた本だけ）
      if (on.opens) on.book.draw(swingPose(openingSwing(7.9, above), boxWidth, 0))
      on.book.draw({ ...shown, x: CENTRED * boxWidth, turn: SPINE_HOME + 360, glow: 0.2 })
    } catch { giveUp() }
  }
  onOpeningBookLost(giveUp)
  if (openingBook()) early()
  else void openingBookMade()?.then(early)

  return {
    frame: (scene) => { try { step(scene) } catch { giveUp() } },
    tap: (x, y) => {
      // 本の上かどうかは、押した瞬間の姿で決める（はなすまでに、本が回って動くことがある）
      const mine = onto ?? onBook(x, y)
      onto = null
      if (!mine || phase !== 'live') return false
      // さいごのテロップを進めたあとは、門（gate）が正面へ向ける
      if (leaving()) return false
      const now = performance.now()
      touches.ring(x, y, now)
      whirl(now)
      return true
    },
    voice: (spoken, at) => {
      const reply = ANSWERS[spoken]
      if (reply && phase !== 'done') answers.set(reply[0], at === null ? performance.now() + ANSWER_SILENT_MS : at + reply[1] * 1000)
    },
    gate: {
      at: GATE_AT,
      open: () => {
        try {
          if (on && alpha >= 1 && (phase === 'live' || phase === 'rise')) {
            // まだ刷っていなければ、動きだす直前に
            print()
            land(performance.now(), story.music())
          }
          // 立体の本がない・途中で描けなくなった：待たせずに、絵の本で進める
          if (!on || !landing) { stayFlat(); return null }
          return (performance.now() - opensAt) / 1000
        } catch { giveUp(); return null }
      },
    },
    stop: () => { onOpeningBookLost(null); finish() },
  }
}
