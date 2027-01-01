import { placeOf, farEnd, smooth, type Bend } from './turnShape'

// 本物の DOM のページを、変形（transform）だけで動かす。
// ・平らなところ：曲がっている紙の、まだ寝ているところを、とじ目からまっすぐ縦に切って見せる。そこから折り目までは canvas が描く。
//   ななめに切ると、ブラウザーがページを一度べつの面に描きなおすので、字がわずかににじむ。縦に切れば、画素はひとつも変わらない
// ・折り返し：WebGL が使えないときの、めくりかた。紙を折り目で裏へ折りかえし、光と影は帯のグラデーションでつける
//
// ページは三重の箱：slot（場所）＞ clip（大きな四角。はしを折り目に合わせて回す）＞ hold（同じだけ逆に回して、ページをもとの場所にとどめる）

export type Slot = {
  index: number
  key: string
  /** 右のページ（一枚ずつのときは、いつも右） */
  right: boolean
  root: HTMLElement
  clip: HTMLElement
  hold: HTMLElement
  /** 折りかえした紙の影と光（紙の形に切る箱と、その中で動く帯）。折りかえすあいだだけ見せる */
  shade: HTMLElement
  tint: HTMLElement
}

/** clip の、ページの角からのはみ出し（page-turn.css の --pt-pad と同じ） */
export const PAD = 40
export const boxFor = (width: number, height: number) => Math.ceil(Math.hypot(width, height)) * 2 + 200

type Affine = readonly [number, number, number, number, number, number]
const move = (x: number, y: number): Affine => [1, 0, 0, 1, x, y]
const spin = (a: number): Affine => [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]
const times = (...list: Affine[]): Affine => list.reduce((m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
])
const back = (m: Affine): Affine => {
  const d = m[0] * m[3] - m[1] * m[2]
  return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]
}
const css = (m: Affine) => `matrix(${m.map((value) => value.toFixed(7)).join(',')})`

/** 折り目の線に、はしを合わせた四角（ページの座標で） */
function boxAt(b: Bend, line: number, mirror: boolean, slotX: number, box: number): Affine {
  const side = mirror ? -1 : 1
  return times(move(side * line * Math.cos(b.phi) - slotX, b.yc + line * Math.sin(b.phi)), spin(b.phi * side), move(mirror ? 0 : -box, -box / 2))
}

function write(slot: Slot, box: Affine, page: Affine) {
  slot.clip.style.transform = css(times(move(PAD, PAD), box))
  slot.hold.style.transform = css(times(move(-PAD, -PAD), back(box), page))
}

const STILL = move(0, 0)

/** 寝ている紙が、とじ目からどこまで、上から下までそろって平らか */
export function standing(b: Bend): number {
  const s = Math.sin(b.phi)
  return (b.T - Math.max((b.H - b.yc) * s, -b.yc * s)) / Math.cos(b.phi)
}

/** とじ目から cut のところまでを見せる（動かすのは左右だけ） */
export function showUpTo(slot: Slot, cut: number, mirror: boolean, W: number, H: number) {
  slot.clip.style.visibility = cut <= 0 ? 'hidden' : ''
  if (cut <= 0) return
  const x = mirror ? W - cut + PAD : cut + PAD - boxFor(W, H)
  slot.clip.style.transform = `translateX(${x.toFixed(4)}px)`
  slot.hold.style.transform = `translateX(${(-x).toFixed(4)}px)`
}

/** 折り目 line より手前（とじ目の側）だけを見せる */
function showFlat(slot: Slot, b: Bend, line: number, mirror: boolean) {
  const s = Math.sin(b.phi)
  const none = line <= Math.min(-b.yc * s, (b.H - b.yc) * s)
  slot.clip.style.visibility = none ? 'hidden' : ''
  if (!none) write(slot, boxAt(b, line, mirror, slot.right ? 0 : -b.W, boxFor(b.W, b.H)), STILL)
}

/** もとの姿（まるごと見せる） */
export function showWhole(slot: Slot) {
  if (slot.clip.style.transform || slot.clip.style.visibility) {
    slot.clip.style.transform = ''
    slot.clip.style.visibility = ''
    slot.hold.style.transform = ''
  }
  if (slot.shade.style.visibility) slot.shade.style.visibility = ''
  if (slot.root.style.overflow) slot.root.style.overflow = ''
}

export type FoldParts = {
  /** 裏が白い紙（一枚ずつのとき） */
  flap: Slot
  /** 下のページに落ちる影 */
  cast: HTMLElement
}

/** 折り返しの姿：表のページは折り目で切り、裏は折り目で写して重ねる。gone … とじ目の向こうへ寝る紙は、おわりにうすれて消える（一枚ずつのとき） */
export function showFold(face: Slot, reverse: Slot | null, parts: FoldParts, b: Bend, mirror: boolean, gone: boolean) {
  const { W, H, phi, yc } = b
  const side = mirror ? -1 : 1
  const c = Math.cos(phi)
  const s = Math.sin(phi)
  const end = farEnd(b)
  const tip = placeOf(b, end).x
  const crease = Math.max(0, (end + tip) / 2)
  const size = boxFor(W, H)
  showFlat(face, b, crease, mirror)
  // ななめに切ると、ページの上下のはしが 1 画素ずつぎざぎざになるので、ページの四角でもう一度まっすぐ切る
  face.root.style.overflow = 'hidden'
  // 光と影は、起きるときに現れ、寝るまでに消える（着いたところで、明るさが飛ばないように）
  const away = smooth((end - crease) / (W * 0.25)) * smooth((tip + end) / (W * 0.45))
  const flap = reverse ?? parts.flap
  flap.root.style.overflow = ''
  if (flap === parts.flap) flap.root.style.opacity = gone ? String(1 - smooth((-tip / W - 0.76) / 0.2)) : ''
  const slotX = flap.right ? 0 : -W
  // 裏の面の点が、折りかえした先のどこへ行くか
  const page = mirror
    ? times(move(-2 * crease * c - slotX, yc + 2 * crease * s), spin(-2 * phi), move(0, -yc))
    : times(move(2 * crease * c - W * Math.cos(2 * phi) - slotX, yc + 2 * crease * s - W * Math.sin(2 * phi)), spin(2 * phi), move(0, -yc))
  const box = boxAt(b, crease, mirror, slotX, size)
  const seen = end - crease > 0.5
  flap.root.style.visibility = seen ? 'visible' : 'hidden'
  flap.shade.style.visibility = seen ? 'visible' : ''
  flap.shade.style.opacity = String(away)
  write(flap, box, page)
  const strip = move(mirror ? 0 : size - W, 0)
  flap.tint.style.transform = css(times(back(page), box, strip, mirror ? [-1, 0, 0, 1, W, 0] : STILL))
  parts.cast.style.visibility = 'visible'
  parts.cast.style.opacity = String(away)
  // 影は、折り目の下へ少しだけ入れておく（紙との間に、明るいすじが出ないように）
  parts.cast.style.transform = css(times(move(side * crease * c, yc + crease * s), spin(phi * side), move(0, -size / 2), [side, 0, 0, 1, 0, 0], move(-2, 0)))
}

export function hideFold(parts: FoldParts) {
  parts.flap.root.style.visibility = 'hidden'
  parts.flap.shade.style.visibility = ''
  parts.cast.style.visibility = 'hidden'
}
