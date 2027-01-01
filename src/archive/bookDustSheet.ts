import { DUST_COLUMNS, DUST_ROWS, DUST_UNIT, dustLint, layDust } from './bookDust'
import type { CoverTouch, DustCoat } from './bookDust'

// 面を組み立てた軽い本（WebGL を使えない端末の学びの書）の、表紙のほこり。
// 積もり方とぬぐい方は、立体の本と同じ（bookDust.ts）。ここでは、表紙の板に重ねた 1 枚の絵に、残っている厚みを塗る。粒は飛ばさない。

const W = 777
const H = 997
const HINGE = 74               // 背と、表紙の板のさかい（絵の左から）
const RELIEF_RANGE = 24        // 凹凸の絵の、いちばん高いところ（表紙の絵の px）
// ほこりの色と、粒が下の革に落とすかげの濃さ。傷んだ本の、くすんだ革の上では、明るめに（わけは book3d/dust.ts の GREY_ON_WORN）。背の色は .bt-film
const GREY = [178, 168, 151]
const GREY_ON_WORN = [210, 198, 178]
const shadeOf = (worn: boolean) => (worn ? 0.12 : 0.4)
/** ほこりの層の濃さ → 重ねる絵の濃さ（粒のかげのぶんだけ濃い） */
const laidOn = (veil: number, shade: number) => 1 - (1 - shade * veil) * (1 - veil)
const PALE = [229, 222, 207]
const DARK = [98, 92, 84]

const smooth = (from: number, to: number, value: number) => { const k = Math.min(1, Math.max(0, (value - from) / (to - from))); return k * k * (3 - 2 * k) }

/** 凹凸の絵（立体の本と同じもの）から、表紙の高さを読む。読めなければ、平らな表紙に積もらせる */
async function readHeights(url: string): Promise<((x: number, y: number) => number) | null> {
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = DUST_COLUMNS
    canvas.height = DUST_ROWS
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return null
    // 上の 3 分の 2 は面の傾き、その下の左半分の、さらに左半分が高さ（並びは book3d/art.ts の loadRelief）
    const tall = Math.round((image.naturalHeight * 2) / 3)
    context.drawImage(image, 0, tall, image.naturalWidth / 4, image.naturalHeight - tall, 0, 0, DUST_COLUMNS, DUST_ROWS)
    const { data } = context.getImageData(0, 0, DUST_COLUMNS, DUST_ROWS)
    return (x, y) => (data[(Math.min(DUST_ROWS - 1, Math.floor((y / H) * DUST_ROWS)) * DUST_COLUMNS + Math.min(DUST_COLUMNS - 1, Math.floor((x / W) * DUST_COLUMNS))) * 4] / 255) * RELIEF_RANGE
  } catch { return null }
}

/** spread は、ほこり（表紙の外の、ぬぐえないぶんも）の濃さを変える：1＝そのまま・0＝ない */
export async function createDustSheet(canvas: HTMLCanvasElement, amount: number, worn: boolean, relief: string, spread: (shown: number) => void): Promise<DustCoat> {
  const bed = layDust(await readHeights(relief))
  canvas.width = W
  canvas.height = H
  const context = canvas.getContext('2d')
  if (!context) throw new Error('canvas')
  const lint = dustLint(amount, bed.snag).getContext('2d')!.getImageData(0, 0, W, H).data
  const { depth } = bed
  // 厚み（depth の 256 段）と粒の明るさ（64 段）から、濃さと色の明るさを引く表。この本を使うのは力の弱い端末なので、なぞるたびに 1 画素ずつ計算しない。
  // 粒は、下の革に小さなかげも落とす（そのぶん濃く、暗い色にして重ねる）
  const grey = worn ? GREY_ON_WORN : GREY
  const veils = new Float32Array(256 * 64)
  const tones = new Float32Array(256 * 64)
  for (let n = 0; n < veils.length; n += 1) {
    const speck = ((n & 63) + 0.5) / 64
    const thin = ((n >> 6) / DUST_UNIT) * amount
    const few = smooth(0.34, 0.74, speck) * 1.9
    const veil = 1 - Math.exp(-thin * 1.13 * (few + (0.45 + 1.1 * speck - few) * smooth(0.05, 0.42, thin)) * 0.92)
    veils[n] = laidOn(veil, shadeOf(worn))
    tones[n] = veil ? ((0.87 + 0.26 * speck) * veil) / veils[n] : 0
  }
  const paint = (left: number, top: number, right: number, bottom: number) => {
    if (right <= left || bottom <= top) return
    const sheet = context.createImageData(right - left, bottom - top)
    const { data } = sheet
    for (let y = top; y < bottom; y += 1) {
      const v = Math.min(DUST_ROWS - 1.001, Math.max(0, (y + 0.5) / 2 - 0.5))
      const row = Math.floor(v) * DUST_COLUMNS
      const fy = v % 1
      for (let x = left; x < right; x += 1) {
        const u = Math.min(DUST_COLUMNS - 1.001, Math.max(0, (x + 0.5) / 2 - 0.5))
        const n = row + Math.floor(u)
        const fx = u % 1
        let lay = (depth[n] * (1 - fx) + depth[n + 1] * fx) * (1 - fy) + (depth[n + DUST_COLUMNS] * (1 - fx) + depth[n + DUST_COLUMNS + 1] * fx) * fy
        // 背とのさかいのみぞは、うすく
        if (x < HINGE + 16) lay *= 0.4 + 0.6 * smooth(HINGE, HINGE + 16, x)
        if (lay < 1) continue
        const at = (y * W + x) * 4
        const look = (lay << 6) | (lint[at] >> 2)
        let veil = veils[look]
        let tone = tones[look]
        // 指のわきに寄せられた山には、左上からの光とかげをつける
        if (lay > 125) tone *= 1 + (0.1 + Math.min(0.26, Math.max(-0.26, ((depth[n + DUST_COLUMNS + 1] - depth[n]) / DUST_UNIT) * 0.6))) * smooth(125, 205, lay)
        const to = ((y - top) * (right - left) + x - left) * 4
        const fibre = lint[at + 1]
        const above = y > 1 && x > 0 ? lint[at - W * 8 - 3] : 0
        if (fibre || above) {
          // 糸くずと、大きめの粒。すぐ下に、かすかなかげ
          const held = smooth(5, 16, lay) / 255
          const thread = fibre * held
          tone *= 1 - 0.3 * above * held
          const light = fibre ? lint[at + 2] / fibre : 0
          for (let c = 0; c < 3; c += 1) data[to + c] = grey[c] * tone * (1 - thread * 0.85) + (DARK[c] + (PALE[c] - DARK[c]) * light) * thread * 0.85
          veil = Math.max(veil, thread * 0.8, above * held * 0.3)
        } else {
          data[to] = grey[0] * tone
          data[to + 1] = grey[1] * tone
          data[to + 2] = grey[2] * tone
        }
        data[to + 3] = 255 * veil
      }
    }
    context.putImageData(sheet, left, top)
  }
  bed.changed()
  paint(0, 0, W, H)
  spread(1)
  let fading = 0
  let shown = 1
  return {
    under: bed.under, left: bed.left, press: bed.press, release: bed.release,
    stroke: (x, y, radius) => { bed.stroke(x, y, radius); return bed.flow() },
    puff: (_x, _y, seconds) => { fading ||= 1 / seconds },
    step: (seconds) => {
      const area = bed.changed()
      if (area) paint(Math.max(0, area.left * 2 - 2), Math.max(0, area.top * 2 - 2), Math.min(W, area.right * 2 + 2), Math.min(H, area.bottom * 2 + 2))
      if (fading && shown > 0) {
        shown = Math.max(0, shown - fading * seconds)
        spread(shown)
      }
      return Boolean(area)
    },
  }
}

/** 背にかかるほこりの濃さ（色は .bt-film）。facing は、正面の向きぐあい（1＝正面）。丸みの向こうへ行くほど、うすくなる */
export const spineFilm = (amount: number, worn: boolean, facing: number) => laidOn(1 - Math.exp(-0.69 * amount), shadeOf(worn)) * smooth(0.12, 0.92, facing)

/** 面を組み立てた本の、いまの姿勢（BookTurntable の paperWriter と同じ置き方）で、画面の場所が表紙のどこにあたるか */
export function sheetTouch(book: { width: number; height: number; x: number; y: number }, thickness: number, pose: { turn: number; tilt: number; x: number; y: number; scale: number }): CoverTouch {
  const [a, b] = [(pose.turn * Math.PI) / 180, (pose.tilt * Math.PI) / 180]
  const far = book.width * 4
  const half = (book.width * thickness) / 2
  /** 本の中の向き → 画面の向き（左右に回してから、上下にかたむける） */
  const face = (x: number, y: number, z: number) => {
    const [x1, z1] = [x * Math.cos(a) + z * Math.sin(a), z * Math.cos(a) - x * Math.sin(a)]
    return [x1, y * Math.cos(b) - z1 * Math.sin(b), y * Math.sin(b) + z1 * Math.cos(b)]
  }
  const dot = (p: number[], q: number[]) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2]
  const [across, down, out] = [face(1, 0, 0), face(0, 1, 0), face(0, 0, 1)]
  const middle = [out[0] * half, out[1] * half, out[2] * half - half]
  return (x, y) => {
    // 目（far だけ手前）から、画面のその場所を通る線が、表紙の板にあたるところ
    const way = [(x - book.x - pose.x) / pose.scale, (y - book.y - pose.y) / pose.scale, -far]
    const slope = dot(way, out)
    if (slope > -0.02 * Math.hypot(way[0], way[1], far)) return null
    const k = dot([middle[0], middle[1], middle[2] - far], out) / slope
    const spot = [way[0] * k - middle[0], way[1] * k - middle[1], far + way[2] * k - middle[2]]
    const u = (dot(spot, across) / book.width + 0.5) * W
    const v = (dot(spot, down) / book.height + 0.5) * H
    // 表紙の左はしからなぞる指は、背にかかる。立体の本と同じに、そこからでもぬぐえるように
    return { x: u, y: v, on: u > HINGE * 0.4 && u < W - 8 && v > 8 && v < H - 8, px: (k * W) / book.width / pose.scale }
  }
}
