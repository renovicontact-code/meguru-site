// 物語のはじめの、立体の学びの書が降りてきて、回る動きの数字（src/components/opening-solid.ts が使う。ひらく・とじる動きは book-swing.ts）。画面も時計も持たない、計算だけ。
// 長さは、閉じた本の表紙の幅を 1 とする。
//   turn：上から見た向き（度）。0＝表紙が正面・＋＝背が左に見える・−＝小口が右に見える。数がへる向きが、時計回り（ロゴの矢印と同じ向き）
//   tilt：前後のかたむき（度）。−＝天（上の面）が見える・＋＝下から見上げる
// 描く部品（src/archive/book3d/index.ts の aim と draw）と同じ順に回し、同じ遠さ（本の幅の 4 倍）から見る。

const RAD = Math.PI / 180
const FAR = 4
/** 表紙の高さの半分（表紙の絵は 777×997） */
export const HALF_TALL = 997 / 777 / 2

export const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))
/** value が from から to へ進んだ割合（0〜1） */
export const span = (from: number, to: number, value: number) => clamp((value - from) / (to - from), 0, 1)
export const easeInOut = (p: number) => 0.5 - Math.cos(Math.PI * clamp(p, 0, 1)) / 2
export const easeOut = (p: number) => 1 - (1 - clamp(p, 0, 1)) ** 3
/** 山なり：0→1→0（いちばん高いのは peak のとき） */
export const bell = (p: number, peak = 0.5) => {
  const x = clamp(p, 0, 1)
  return x < peak ? easeInOut(x / peak) : 1 - easeInOut((x - peak) / (1 - peak))
}
/** −180〜180 度に直した角度 */
export const wrap = (angle: number) => angle - 360 * Math.round(angle / 360)

/* ---------- 姿勢 ---------- */

/** 手に取った向き。はじめの 2 つのテロップでは背の金の帯を、そのあとは光のもれるページを見せる */
export const SPINE_HOME = 37
export const PAGES_HOME = -37
export const REST_TILT = -15
export const TILT_LIMIT = [-46, 34] as const

export type Point = [x: number, y: number, z: number]

/** 本の上の点（本のまん中からの場所）や面の向きを、turn・tilt のぶん回す */
export function turned([x, y, z]: Point, turn: number, tilt: number): Point {
  const c = Math.cos(turn * RAD)
  const s = Math.sin(turn * RAD)
  const ca = Math.cos(tilt * RAD)
  const sa = Math.sin(tilt * RAD)
  const front = z * c - x * s
  return [x * c + z * s, y * ca + front * sa, front * ca - y * sa]
}

/** 本の上の点が、画面のどこに見えるか（本の置き場所から右・上へ）。deep：本の厚み・far：目の遠さ */
export function project(point: Point, turn: number, tilt: number, deep: number, far = FAR): [right: number, up: number] {
  const [x, y, z] = turned(point, turn, tilt)
  const near = far / (far - (z - deep / 2))
  return [x * near, y * near]
}

/** その向きの本の輪郭が、置き場所から左・右・上・下へどこまで届くか（しおりの先も入れる。ribbon：しおりの長さ、1＝いつもの・0＝引っこんでいる） */
export function outline(turn: number, tilt: number, deep: number, ribbon = 1): { left: number; right: number; up: number; down: number } {
  const reach = { left: 0, right: 0, up: 0, down: 0 }
  const see = (point: Point) => {
    const [x, y] = project(point, turn, tilt, deep)
    reach.left = Math.max(reach.left, -x)
    reach.right = Math.max(reach.right, x)
    reach.up = Math.max(reach.up, y)
    reach.down = Math.max(reach.down, -y)
  }
  for (const x of [-0.5, 0.5]) for (const y of [-HALF_TALL, HALF_TALL]) for (const z of [-deep / 2, deep / 2]) see([x, y, z])
  see([-0.1886, -HALF_TALL - 0.131 * ribbon, -0.0103])
  return reach
}

/** 本の上か。right・up：置き場所からどれだけ右・上か・slack：輪郭の外へ、どこまではみ出してよいか。
 *  輪郭は 8 つのかどを囲む形。ななめを向いた本のわきの、何もないところは、本ではない */
export function covers(right: number, up: number, turn: number, tilt: number, deep: number, slack: number): boolean {
  const corners = [-0.5, 0.5].flatMap((x) => [-HALF_TALL, HALF_TALL].flatMap((y) => [-deep / 2, deep / 2].map((z) => project([x, y, z], turn, tilt, deep))))
  return corners.every((a, i) => corners.slice(i + 1).every((b) => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (long < 1e-6) return true
    /** かど a と b を通る線から、どちらへどれだけ離れているか */
    const off = ([x, y]: [number, number]) => ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / long
    const sides = corners.map(off)
    const away = off([right, up])
    // すべてのかどが片側にある線だけが、輪郭のふち
    return (Math.min(...sides) < -1e-9 || away >= -slack) && (Math.max(...sides) > 1e-9 || away <= slack)
  }))
}

/** 本を置ける枠（画面の px）。top〜foot：上の帯の下から、テロップの上まで・caption：2 行のテロップの上のはし・unit：表紙の幅 */
export type Room = { width: number; top: number; foot: number; caption: number; unit: number }

/** その向きの本を、枠からはみ出さず、テロップにかからない、いちばん大きな姿で置く。scale：表紙の幅の何倍か・y：まん中の高さ（画面の px） */
export function fit(room: Room, turn: number, tilt: number, deep: number, limit: number): { scale: number; y: number } {
  const { left, right, up, down } = outline(turn, tilt, deep)
  const scale = Math.min(limit, (room.foot - room.top) / (up + down) / room.unit, (room.width - 24) / (left + right) / room.unit)
  const size = scale * room.unit
  const highest = room.top + up * size
  return { scale, y: clamp(room.caption + 2 - 0.84 * size, highest, Math.max(highest, room.foot - down * size)) }
}

/** 降りてくるあいだの姿。tb：本の時刻、from〜to：いまの降りる時間割。
 *  時計回りに一回転しながら、はじめは少し見上げるように、止まるころは天が見えるように。いちど置き場所より少し沈んで、もどる。
 *  high：置き場所からの高さ（本の箱の高さを 1 として）・glow：まだ光でできているぶん */
export function fallPose(tb: number, from: number, to: number) {
  const p = easeOut(span(from, to, tb))
  return {
    turn: SPINE_HOME + 360 * (1 - span(from, to + 0.15, tb)) ** 2.2,
    tilt: -5 - 10 * p,
    lean: -4 * (1 - p),
    scale: 0.92 + 0.08 * p,
    high: 0.8 * (1 - p) - 0.014 * bell(span(to - 1, to + FALL_REST, tb), 0.42),
    shown: easeOut(span(from, from + 0.6, tb)),
    glow: 0.2 * (1 - easeInOut(span(from - 0.2, from + 1.3, tb))),
  }
}
/** 降りおえてから、沈みがもどって、すっかり止まるまでの秒 */
export const FALL_REST = 0.28

/* ---------- 動き ---------- */

/** 行きすぎずに目あてへ着く動き（臨界減衰のばね）。残りの角度 left と速さを、seconds だけ進める */
export function spring(left: number, speed: number, rate: number, seconds: number): [left: number, speed: number] {
  const pull = speed + rate * left
  const fade = Math.exp(-rate * seconds)
  return [(left + pull * seconds) * fade, (speed - rate * pull * seconds) * fade]
}

/** 少しゆれながら目あてへ着く動き（指のほうへのかたむき・しおりの振れ） */
export function wobble(value: number, speed: number, goal: number, stiff: number, damp: number, seconds: number): [value: number, speed: number] {
  const steps = Math.max(1, Math.ceil(seconds / 0.008))
  const dt = seconds / steps
  for (let i = 0; i < steps; i += 1) {
    speed += ((goal - value) * stiff - speed * damp) * dt
    value += speed * dt
  }
  return [value, speed]
}

/** はじめの速さから、seconds 秒でぴたりと止まる道のり（終わりの速さも、速さの変わり方も 0） */
export function glide(from: number, to: number, speed: number, seconds: number): (time: number) => number {
  const far = to - from
  const push = speed * seconds
  return (time) => {
    const p = clamp(time / seconds, 0, 1)
    return from + push * p + (10 * far - 6 * push) * p ** 3 + (8 * push - 15 * far) * p ** 4 + (6 * far - 3 * push) * p ** 5
  }
}

/** 時計回りに、少なくとも least 度まわってから home（360 度ごと）に着く角度 */
export const clockwise = (from: number, home: number, least: number) => home + 360 * Math.floor((from - least - home) / 360)

/* ---------- ひらく前に、正面へ向きなおる ---------- */

/** 向きなおるとちゅうの姿（p：0〜1 の進み）。flat：厚みの消えぐあい・y：絵の表紙の場所からの下がり（画面の px） */
export type Way = (p: number) => { turn: number; tilt: number; flat: number; scale: number; y: number }

/** 向きなおるあいだ、縮めて持ち上げておく度合い：はねるように上がって、正面が見えるころに、そっと下りる */
export const dodge = (p: number) => Math.sin((Math.PI / 2) * span(0, 0.2, p)) * (1 - easeInOut(span(0.65, 1, p)))

/** 横を向いた本は、手前のかどが下へ張り出す。その道すじを先まで見て、テロップにかからないように、どれだけ縮めて（shrink）、持ち上げればよいか（lift：画面の px）。middle：絵の表紙のまん中の高さ */
export function clearing(way: Way, room: Room, middle: number, deep: number): { shrink: number; lift: number } {
  const at = (p: number) => {
    const { turn, tilt, flat, scale, y } = way(p)
    const { up, down } = outline(turn, tilt, deep * (1 - flat), 1 - span(0, 0.6, flat))
    return { much: dodge(p), size: scale * room.unit, y, up, down }
  }
  // 着いた本は、しおりの先がテロップのきわまで届く。そこまでは、下がってよい
  const end = at(1)
  const foot = Math.max(room.foot, middle + end.y + end.down * end.size)
  // 持ち上げおえて、下りきるまえまでを見る（着くころの本は、もう置き場所にある）
  const steps = Array.from({ length: 37 }, (_, i) => at((i + 1) / 40))
  const shrink = clamp(Math.max(...steps.map(({ much, size, up, down }) => (1 - (foot - room.top) / (up + down) / size) / much)), 0, 0.15)
  const lift = Math.max(...steps.map(({ much, size, y, down }) => (middle + y + down * size * (1 - shrink * much) - foot) / much))
  return { shrink, lift: clamp(lift, 0, 0.2 * room.unit) }
}

/** 正面に着いてから、封がとけるまでの秒（物語の 5.80→5.85） */
const TO_SEAL = 0.05
/** 向きなおるのにかける、いちばん短い秒 */
const LEAST = 1.02
// 曲は 80 BPM。拍は 0.75 秒ごとで、はじめの拍は曲の時計の 0.015 秒
const BEAT = 0.75
const BEAT_AT = 0.015

/** さいごのタップから正面に着くまでの秒（1.02〜1.77）。封がちょうど拍でとけるように選ぶ。music：耳に聞こえている曲の時刻（曲がなければ null） */
export function landingSeconds(music: number | null): number {
  if (music === null) return 1.27
  return Math.ceil((music + LEAST + TO_SEAL - BEAT_AT) / BEAT) * BEAT + BEAT_AT - TO_SEAL - music
}
