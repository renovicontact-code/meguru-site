import { H, HINGE } from './art'
import { ridgeCurve } from './shape'
import type { Ridge } from './shape'

// 立体の学びの書の背の絵と凹凸を、その本の厚みに合わせて組み立てる。横につぶしたり、のばしたりはしない。
// もとの絵（tools/learning-book/solid-art.py）は、左が鱗の地と帯・右が葉だけ。
//   地：まん中を、背の幅だけ使う。
//   葉：背が見えるほど厚くなった本では、背のまん中に、背の幅に合う大きさで置く。まだ薄くて背に入らない冊子では、表紙の絵と同じところ（表の平らな帯）に置き、裏の帯にも左右を返して置く。

const GROUND = 320          // もとの絵の、地の幅
const LEAF = 126            // 同じく、葉の段の幅
const LEAF_WIDE = 107       // そのうち、葉そのものの幅
const LEAF_MID = 470        // 葉のまん中の高さ
const LEAF_HALF = 164       // 葉のまん中から、先まで
const DRAWN_AT = 42         // 表紙の絵の中の葉の場所（左から）
const DRAWN = { wide: 1 / 1.62, tall: 1 / 1.06 }      // 段の絵を何倍にすると、表紙の絵の中の葉と同じ大きさになるか
const ROOM_FOR_LEAF = 46    // 背の見た目の幅がこれだけあれば、葉は背に入る（およそ 14 ページ）

/** 背の絵の幅（背の線を、まっすぐ伸ばした長さ）と、葉の置き場所と大きさ。pair：裏の帯にも、左右を返して置く */
export type RidgeArt = { width: number; leaf: { x: number; wide: number; tall: number }; pair: boolean }

export function ridgeArt(ridge: Ridge): RidgeArt {
  const width = Math.round(ridgeCurve(ridge).length / 2) * 2
  const back = ridge.half * 2
  if (back < ROOM_FOR_LEAF) return { width, leaf: { x: width - (HINGE + 2 - DRAWN_AT), ...DRAWN }, pair: true }
  // 細い背では、表紙に描いてあるとおりの細身の葉に、厚い背では、正面から見た幅の葉に近づける
  const wide = Math.min(1.04, (0.62 * back) / LEAF_WIDE)
  return { width, leaf: { x: width / 2, wide, tall: wide ** 0.66 }, pair: false }
}

/** 縮め方：置く先の px ごとに、もとの px をどこから（first）、どれだけずつ（share）混ぜるか。from は最初の px のまん中、step は進む幅（もとの px で） */
function mixing(count: number, from: number, step: number) {
  const reach = Math.max(1, step)
  const taps = Math.ceil(reach * 2)
  const first = new Int32Array(count)
  const share = new Float32Array(count * taps)
  for (let i = 0; i < count; i += 1) {
    const mid = from + i * step
    first[i] = Math.ceil(mid - reach)
    let sum = 0
    for (let j = 0; j < taps; j += 1) sum += share[i * taps + j] = Math.max(0, 1 - Math.abs(first[i] + j - mid) / reach)
    for (let j = 0; j < taps; j += 1) share[i * taps + j] /= sum
  }
  return { first, share, taps }
}

/** もとの絵の 1 枚ぶん（場所と、本の px に対する細かさ） */
type Panel = { x: number; y: number; scale: number; /** 左右を返した葉で、値の向きも返す（横の傾き） */ turn?: boolean; /** 葉の値を、葉の大きさに合わせて小さくする（高さ） */ shrink?: boolean }

/** もとの絵の葉を、置く大きさに縮める。横、縦の順に、透けぐあいごとならす（px ごとに、色×透けぐあい 3 つと、透けぐあい） */
function shrunkLeaf(source: ImageData, { x, y, scale }: Panel, clear: ImageData, { x: place, wide, tall }: RidgeArt['leaf'], limit: number) {
  const step = { x: 1 / wide, y: 1 / tall }
  const left = Math.floor((place - (LEAF / 2) * wide) * scale)
  const top = Math.max(0, Math.floor((LEAF_MID - LEAF_HALF * tall) * scale))
  const width = Math.ceil((place + (LEAF / 2) * wide) * scale) - left
  const height = Math.min(limit, Math.ceil((LEAF_MID + LEAF_HALF * tall) * scale)) - top
  const across = mixing(width, ((left + 0.5) / scale - place) * step.x * scale + (LEAF / 2) * scale - 0.5, step.x)
  const down = mixing(height, (((top + 0.5) / scale - LEAF_MID) * step.y + LEAF_MID) * scale - 0.5, step.y)
  const edge = Math.floor(LEAF * scale)
  const strip = x + GROUND * scale
  const firstRow = down.first[0]
  const rows = down.first[height - 1] + down.taps - firstRow
  const half = new Float32Array(rows * width * 4)
  for (let row = 0; row < rows; row += 1) {
    const line = (Math.min(source.height - 1, Math.max(0, y + firstRow + row)) * source.width + strip) * 4
    for (let i = 0; i < width; i += 1) {
      const to = (row * width + i) * 4
      for (let j = 0; j < across.taps; j += 1) {
        const u = across.first[i] + j
        if (u < 0 || u >= edge) continue
        const at = line + u * 4
        const share = (across.share[i * across.taps + j] * clear.data[at + 3]) / 255
        if (!share) continue
        half[to] += source.data[at] * share
        half[to + 1] += source.data[at + 1] * share
        half[to + 2] += source.data[at + 2] * share
        half[to + 3] += share
      }
    }
  }
  const px = new Float32Array(height * width * 4)
  for (let i = 0; i < height; i += 1) {
    for (let j = 0; j < down.taps; j += 1) {
      const share = down.share[i * down.taps + j]
      let from = (down.first[i] - firstRow + j) * width * 4
      for (let to = i * width * 4; to < (i + 1) * width * 4; to += 1, from += 1) px[to] += half[from] * share
    }
  }
  return { left, top, width, height, px }
}

/** 1 枚ぶんを、背の幅に組み立てて、out の (toX, toY) へ書く。clear は、葉のまわりの透けぐあいを持つ絵 */
function compose(source: ImageData, panel: Panel, clear: ImageData, art: RidgeArt, out: ImageData, toX: number, toY: number) {
  const { scale } = panel
  const wide = Math.floor(art.width * scale)
  const tall = Math.min(Math.floor(H * scale), out.height - toY, source.height - panel.y)
  const start = panel.x + Math.round(((GROUND - art.width) / 2) * scale)
  for (let y = 0; y < tall; y += 1) {
    const from = ((panel.y + y) * source.width + start) * 4
    out.data.set(source.data.subarray(from, from + wide * 4), ((toY + y) * out.width + toX) * 4)
  }
  const gain = panel.shrink ? Math.sqrt(art.leaf.wide * art.leaf.tall) : 1
  const { left, top, width, height, px } = shrunkLeaf(source, panel, clear, art.leaf, tall)
  for (const back of art.pair ? [false, true] : [false]) {
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const place = back ? wide - 1 - left - x : left + x
        const from = (y * width + x) * 4
        const part = px[from + 3]
        if (!part || place < 0 || place >= wide) continue
        const to = ((toY + top + y) * out.width + toX + place) * 4
        for (let k = 0; k < 3; k += 1) out.data[to + k] = out.data[to + k] * (1 - part) + (panel.turn && back ? 256 * part - px[from + k] : px[from + k] * gain)
      }
    }
  }
}

/** 背の絵 */
export function ridgeSkin(source: ImageData, art: RidgeArt): ImageData {
  const out = new ImageData(art.width, source.height)
  compose(source, { x: 0, y: 0, scale: 1 }, source, art, out, 0, 0)
  return out
}

/** 背の凹凸（横の傾き・縦の傾き・高さ・金具を 1 枚に並べた絵。art.ts の loadRelief が読む並びのまま）。傷の絵には透けぐあいがないので、凹凸の絵のものを使う */
export function ridgeRelief(source: ImageData, art: RidgeArt, clear = source): ImageData {
  const out = new ImageData(art.width * 2, source.height)
  const from = GROUND + LEAF
  compose(source, { x: 0, y: 0, scale: 1, turn: true }, clear, art, out, 0, 0)
  compose(source, { x: from, y: 0, scale: 1 }, clear, art, out, art.width, 0)
  compose(source, { x: 0, y: H, scale: 0.5, shrink: true }, clear, art, out, 0, H)
  compose(source, { x: from, y: H, scale: 0.5 }, clear, art, out, art.width, H)
  return out
}
