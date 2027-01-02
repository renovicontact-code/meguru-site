import type { SolidPose, SpreadPose } from '@/archive/book3d'
import { HALF_TALL, clamp, easeInOut, project, span } from '@/lib/book-spin'

// 立体の学びの書が、ひらく・とじる動きの数字（描くのは src/archive/book3d）。画面も時計も持たない、計算だけ。
//   ひらく（openingSwing）：封がとける 5.85 → 表紙がふっと浮く 6.0 → 左へひらいて 7.45 に着く → 紙が 6 枚めくれて、8.56 に、ひらいた本の絵とぴったり重なる
//   とじる（closingSwing）：3.0 まで、ひらいた本の絵のまま → 左の半分が、ひとかたまりで起き上がる → 4.4 に、ぱたんと着く → 4.8 には静かに休んでいる
// 時刻は、音と、絵の本の動きにも合わせてある。ひらく音は tools/opening-audio/sfx.py が作り、物語では src/lib/opening-audio.ts（OPENING_EFFECTS の open）、
// 学びのページでは src/archive/lib/sound.ts（BOOK_OPEN_SPRITES）が鳴らす。絵の本（src/components/OpeningStorybook.tsx）は、ここの AJAR・SWUNG・SHEETS・OPENED_AT を、そのまま使う。

export type Swing = {
  spread: SpreadPose
  /** 本ぜんたいの向き（度。src/lib/book-spin.ts と同じ）と、画面の中での傾き */
  turn: number
  tilt: number
  lean: number
  /** 横と縦のずれ（本の箱の幅を 1 とした長さ）。とじた本が画面のまん中にあるときは、x＝CENTRED */
  x: number
  y: number
  scale: number
}

/** とじた本を画面のまん中に置く、横のずれ（ひらいた本の箱は、とじ目がまん中にあるので） */
export const CENTRED = -0.2272
/** 表紙やめくれる紙は、立ち上がるときに、箱の上へこれだけ出る（箱の幅を 1 とした長さ）。上がこれより狭い画面では、above に、あいている長さをわたす */
const ABOVE = 0.16
/** 上の狭さ（0＝じゅうぶん広い・1＝いちばん狭い）。狭い画面では、立ち上がるあいだだけ、本を下げて、少し小さくして、もっと遠くからまっすぐに見る */
const tightness = (above: number) => clamp((ABOVE - above) / 0.09, 0, 1)

type Keys = readonly (readonly [at: number, value: number])[]
/** 時刻と値の並びを、なめらかにつなぐ。行きすぎず、山と谷と両はしでは、ふわりと止まる */
function track(keys: Keys): (t: number) => number {
  const rise = keys.slice(1).map(([at, value], i) => (value - keys[i][1]) / (at - keys[i][0]))
  const slope = keys.map((_, i) => (i && i < rise.length && rise[i - 1] * rise[i] > 0 ? (2 * rise[i - 1] * rise[i]) / (rise[i - 1] + rise[i]) : 0))
  return (t) => {
    let i = 0
    while (i < rise.length - 1 && t > keys[i + 1][0]) i += 1
    const [[from, a], [to, b]] = [keys[i], keys[i + 1]]
    const long = to - from
    const k = clamp((t - from) / long, 0, 1)
    return a + (b - a) * k * k * (3 - 2 * k) + long * k * (1 - k) * (slope[i] * (1 - k) - slope[i + 1] * k)
  }
}

/* ---------- ひらく ---------- */

/** 表紙がふっと浮く時刻と角度・左へひらきはじめて、着く時刻 */
export const AJAR = { at: 6, angle: 10 }
export const SWUNG = [6.38, 7.45] as const
const CALM = 7.82
/** めくれる紙：めくれはじめる時刻と、かかる秒 */
export const SHEETS = [[7.15, 0.62], [7.33, 0.55], [7.48, 0.5], [7.6, 0.5], [7.72, 0.55], [7.86, 0.7]] as const
/** 絵とぴったり重なって、止まる時刻 */
export const OPENED_AT = 8.56

/** 表紙の角度。封がとけると、ばねのように浮いて（10 度のまわりで小さく揺れる）、ゆっくり持ち上がり、まっすぐ立ったあとは、重さで速くなって着き、小さく 2 度はずむ */
function coverAt(t: number): number {
  if (t <= AJAR.at) return 0
  const q = t - AJAR.at
  const ajar = AJAR.angle * (1 - Math.exp(-7.4 * q) * (Math.cos(18.5 * q) + 0.4 * Math.sin(18.5 * q)))
  const k = span(SWUNG[0], SWUNG[1], t)
  const swung = ajar + (180 - AJAR.angle) * k * k * (2.4 - 1.4 * k)
  const after = span(SWUNG[1], CALM, t)
  return Math.min(180, swung) - 2.8 * Math.abs(Math.sin(1.62 * Math.PI * after)) * (1 - after) ** 1.6
}
/** 紙 1 枚の進み（0〜1）。ふわりと持ち上がり、終わりは空気にのって、ゆっくり寝る */
function sheetAt(t: number, from: number, long: number): number {
  const p = span(from, from + long, t)
  return 1 - (1 - p * p * (3 - 2 * p)) ** 1.2
}

// 目の場所：はじめは、とじた本を少し横から。表紙が起きるあいだは、束の厚み（小口と地）が見えるところまで、横と手前へまわりこんで、少し遠ざかる（lens）。
// 紙がめくれるあいだに、絵のながめ（まっすぐ前）へもどってくる
const OPENING = {
  turn: track([[5.8, -13], [6, -13], [6.95, -19], [8, -5], [OPENED_AT, 0]]),
  tilt: track([[5.8, 4], [6, 4], [7.05, 14], [8, 5], [OPENED_AT, 0]]),
  lens: track([[5.85, 1], [6.7, 2], [7.3, 2], [OPENED_AT, 1]]),
  x: track([[6.3, CENTRED], [6.85, -0.08], [7.25, 0.012], [8, 0]]),
  scale: track([[5.85, 1], [6.25, 1.012], [7.1, 0.95], [8.2, 1]]),
  settle: track([[7.1, 0], [7.5, 0.14], [8, 0.62], [OPENED_AT, 1]]),
  left: track([[7.77, 0], [8.1, 0.5], [OPENED_AT, 1]]),
  // 角の金具が、ページの角にかぶさる：めくる紙のなくなった右から。左は、さいごの紙が寝にきたところへ
  clasps: [track([[7.77, 0], [7.87, 0.18], [8.13, 0.87], [8.21, 1]]), track([[8.2, 0], [8.28, 0.17], [8.47, 0.82], [8.55, 1]])],
  light: track([[5.8, 0.45], [6.15, 1], [6.8, 0.9], [7.6, 0.25], [8.4, 0]]),
  wake: track([[6.45, 0], [6.76, 1], [7.02, 0.5], [7.4, 0]]),      // 表紙を追って浮いた紙が、そのまま 1 枚めにめくれる
}

// 上が狭い画面で、目の場所に足す分（いちばん狭いとき）。最後の紙が立って通りすぎるまで、遠くからまっすぐに見ている
const OPENING_LOW = {
  tilt: track([[6.35, 0], [6.85, -1.5], [7.2, -2.5], [7.8, -6], [8.2, -4.5], [OPENED_AT, 0]]),
  lens: track([[6.35, 0], [7.2, 0.4], [8, 1.3], [8.2, 1.3], [OPENED_AT, 0]]),
  y: track([[6.35, 0], [6.85, 0.04], [8.2, 0.05], [OPENED_AT, 0]]),
  scale: track([[6.35, 0], [6.85, -0.03], [7.9, -0.03], [OPENED_AT, 0]]),
}

/** 物語の時刻 t（秒）の、ひらいていく本。above：箱の上にあいている長さ（箱の幅を 1 として。画面の上のはしまで） */
export function openingSwing(t: number, above = ABOVE): Swing {
  const tight = tightness(above)
  return {
    spread: {
      cover: coverAt(t), left: OPENING.left(t), leaves: SHEETS.map(([from, long]) => sheetAt(t, from, long)), wake: OPENING.wake(t),
      settle: OPENING.settle(t), clasp: [OPENING.clasps[0](t), OPENING.clasps[1](t)], light: OPENING.light(t), lens: OPENING.lens(t) + OPENING_LOW.lens(t) * tight,
    },
    turn: OPENING.turn(t), tilt: OPENING.tilt(t) + OPENING_LOW.tilt(t) * tight, lean: 0,
    x: OPENING.x(t), y: OPENING_LOW.y(t) * tight, scale: OPENING.scale(t) + OPENING_LOW.scale(t) * tight,
  }
}

/* ---------- とじる ---------- */

const CLOSING = [3, 4.4] as const
/** 着いたあとの、小さな浮きがおさまる時刻 */
const QUIET = 4.64
/** とじて、静かに休むまで */
export const CLOSED_AT = 4.8

/** 表紙の角度。左の半分をゆっくり持ち上げ、まっすぐ立ったあとは、重さで速くなって着く。着いたら、あいだの空気とページの束にそっと押しかえされて、ほんの少し浮いて、しずまる */
function closingCover(s: number): number {
  const k = span(CLOSING[0], CLOSING[1], s)
  const after = span(CLOSING[1], QUIET, s)
  return 180 * (1 - k) * (1 + k - 0.9 * k * k) + (after < 1 ? 1.6 * Math.sin(Math.PI * after) * (1 - after) : 0)
}

const CLOSE = {
  turn: track([[3, 0], [3.5, -6], [4.1, -17], [4.75, -20]]),
  tilt: track([[3, 0], [3.5, 7], [4, 13], [4.8, 12]]),
  lens: track([[3, 1], [3.6, 1.8], [4, 1.8], [4.7, 1.4]]),
  x: track([[3.15, 0], [3.75, -0.09], [4.35, CENTRED]]),
  scale: track([[3, 1], [3.6, 0.95], [4.4, 1], [4.8, 1]]),
  aside: track([[3, 0], [3.6, 1], [4.05, 1], [4.4, 0]]),
  settle: track([[3, 1], [3.35, 0.62], [3.8, 0]]),
  clasp: track([[3.02, 1], [3.11, 0.88], [3.4, 0.2], [3.52, 0]]),
}

/** 「はじめる」を押してから s 秒の、とじていく本。above は、ひらくときと同じ */
export function closingSwing(s: number, above = ABOVE): Swing {
  const tight = tightness(above) * CLOSE.aside(s)
  return {
    spread: { cover: closingCover(s), left: 1, leaves: [], settle: CLOSE.settle(s), clasp: [CLOSE.clasp(s), CLOSE.clasp(s)], light: 0, lens: CLOSE.lens(s) },
    turn: CLOSE.turn(s), tilt: CLOSE.tilt(s) - 1.5 * tight, lean: 0, x: CLOSE.x(s),
    y: 0.035 * tight + 0.006 * easeInOut(span(4.3, 4.4, s)) * (1 - easeInOut(span(4.4, 4.75, s))), scale: CLOSE.scale(s) - 0.03 * tight,
  }
}

/* ---------- 画面の中の本の箱に合わせる ---------- */

/** とじた表紙の絵（背つき）の、本の箱（.opening-book-wrap）の中での場所（まん中）と大きさ。箱の幅と高さを 1 とした割合（OpeningStorybook.css の --opening-cover-* と book3d/open-shape.ts の COVER と同じ）。画面のまん中に置くときは、ここから CENTRED だけ左へずらす */
export const COVER = { x: 0.72715, y: 0.51, width: 0.5717, height: 0.9616 }
/** 本を描くところの中での、本の置き場所（SolidFrame）。box：本の箱・left と top：描くところの左上（どれも画面の中の場所） */
export const standIn = (box: DOMRect, left: number, top: number) => ({
  width: COVER.width * box.width, height: COVER.height * box.height, x: box.x - left + COVER.x * box.width, y: box.y - top + COVER.y * box.height,
})
/** ひらいていく・とじていく本の、描く部品にわたす姿。wide：本の箱の幅（画面の px） */
export const swingPose = ({ x, y, ...swing }: Swing, wide: number, now: number): SolidPose => ({ open: 0, flat: 0, ...swing, x: x * wide, y: y * wide, seepAt: now / 1000 })

/* ---------- 表紙の上の場所 ---------- */

// 表紙の絵の中のとじ目（絵の幅を 1 とした場所）・箱の中の、目の正面（箱の幅を 1 とした長さ）
const HINGE = 74 / 777
const EYE = { x: 0.5, y: (COVER.y * 569) / 746 }

/** 表紙の絵の上の点（%）が、ひらいていく・とじていく本では、どこに見えるか（本の箱の左上から。箱の幅を 1 とした長さ）。deep：本の厚み（SolidBook の deep） */
export function coverSpot({ spread, turn, tilt, x, y, scale }: Swing, px: number, py: number, deep: number): { x: number; y: number } {
  const out = px / 100 - HINGE
  const angle = out > 0 ? (spread.cover * Math.PI) / 180 : 0
  const [right, up] = project([
    HINGE - 0.5 + (x - CENTRED) / COVER.width + out * Math.cos(angle), (0.5 - py / 100) * HALF_TALL * 2, deep / 2 + out * Math.sin(angle),
  ], turn, tilt, deep, 4 * (spread.lens ?? 1))
  return { x: EYE.x + right * scale * COVER.width, y: EYE.y + y - up * scale * COVER.width }
}
