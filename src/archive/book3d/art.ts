import { CanvasTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, SRGBColorSpace, UnsignedByteType } from 'three'
import type { Texture } from 'three'

// 立体の学びの書の素材を読みこむ：表紙・裏表紙・背の絵と、その凹凸（tools/learning-book/solid-art.py が作る）。
// 長さの単位は、どこでも「表紙の絵の px」（幅 777・高さ 997）。

export const W = 777
export const H = 997
/** 背と、表紙の板のさかい（絵の左から） */
export const HINGE = 74
const NORMAL_RANGE = 1.6
const HEIGHT_RANGE = 24
const ANISOTROPY = 8
// ふちの色をのばす仕事を、何分の 1 の大きさの絵でするか
const SPREAD = 4

export type Field = { width: number; height: number; at: (x: number, y: number) => number }
export type Relief = { normal: Texture; surface: Texture; height: Field; metal: Field }
export type Skin = { map: Texture; /** 読んだままの絵 */ plain: HTMLCanvasElement | null; alpha: Field; colour: (x: number, y: number) => [number, number, number] }
/** 用意の区切り。続けて働きすぎていたら、ここでいったん順番をゆずる（index.ts の SolidBookOptions の rest）。left：用意ぜんたいのうち、残っている割合（分かる区切りでだけ、わたす） */
export type Rest = (left?: number) => Promise<void> | void

/** 絵の出どころ：置き場所か、別に読んでいる中身（動いている絵の中へ出す本。絵をほどく仕事が、画面とは別のところで進む） */
export type Source = string | Promise<Blob>

export async function picture(source: Source): Promise<HTMLImageElement | ImageBitmap> {
  if (typeof source !== 'string') return createImageBitmap(await source)
  const image = new Image()
  image.src = source
  await image.decode()
  return image
}

async function pixels(source: Source, rest?: Rest): Promise<{ canvas: HTMLCanvasElement; data: ImageData }> {
  const image = await picture(source)
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('canvas')
  if (rest) await rest()
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  if ('close' in image) image.close()
  if (rest) await rest()
  return { canvas, data: context.getImageData(0, 0, canvas.width, canvas.height) }
}

/** 升目の値を、あいだもなめらかに読む */
function field(values: Float32Array | Uint8Array | Uint8ClampedArray, width: number, height: number, scale: number, gain: number, stride = 1, offset = 0): Field {
  const get = (x: number, y: number) => values[(Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))) * stride + offset]
  return {
    width, height,
    at: (px, py) => {
      const x = px * scale - 0.5
      const y = py * scale - 0.5
      const x0 = Math.floor(x)
      const y0 = Math.floor(y)
      const fx = x - x0
      const fy = y - y0
      return gain * ((get(x0, y0) * (1 - fx) + get(x0 + 1, y0) * fx) * (1 - fy) + (get(x0, y0 + 1) * (1 - fx) + get(x0 + 1, y0 + 1) * fx) * fy)
    },
  }
}

export function finish(texture: Texture): Texture {
  texture.generateMipmaps = true
  texture.minFilter = LinearMipmapLinearFilter
  texture.magFilter = LinearFilter
  texture.anisotropy = ANISOTROPY
  texture.needsUpdate = true
  return texture
}

export function paint(canvas: HTMLCanvasElement, colour = true): Texture {
  const texture = new CanvasTexture(canvas)
  if (colour) texture.colorSpace = SRGBColorSpace
  return finish(texture)
}

/** 横の傾き × 縦の傾き（絵の値 0〜255）→ 面の向き。4 バイトを 1 つの数にまとめて持つ */
let facingTable: Uint32Array | null = null
function facings(): Uint32Array {
  if (facingTable) return facingTable
  const bytes = new Uint8Array(65536 * 4)
  for (let a = 0, to = 0; a < 256; a += 1) {
    const nx = -((a - 128) / 127) * NORMAL_RANGE
    for (let b = 0; b < 256; b += 1, to += 4) {
      const ny = ((b - 128) / 127) * NORMAL_RANGE
      const k = 127.5 / Math.sqrt(nx * nx + ny * ny + 1)
      bytes[to] = nx * k + 127.5
      bytes[to + 1] = ny * k + 127.5
      bytes[to + 2] = k + 127.5
      bytes[to + 3] = 255
    }
  }
  facingTable = new Uint32Array(bytes.buffer)
  return facingTable
}

/** 凹凸の絵（傾き 2 枚・高さ・金具の場所を 1 枚にまとめたもの）を、光の計算に使う形へ直す。
 *  scars：傷の凹凸（tools/learning-book/wear-art.py。並びは同じで、金具の場所のかわりに、金具のくすみ）
 *  fit：読んだ絵を、使う前に組み立て直す（背の絵を、本の厚みに合わせる：ridge.ts。clear は、葉のまわりの透けぐあいを持つ絵） */
export async function loadRelief(from: Source, worn: boolean, scars?: string, fit: (sheet: ImageData, clear: ImageData) => ImageData = (sheet) => sheet, rest?: Rest): Promise<Relief> {
  const [{ data: drawn }, hurt] = await Promise.all([pixels(from, rest), scars ? pixels(scars, rest) : null])
  if (rest) await rest()
  const data = fit(drawn, drawn)
  const width = data.width / 2
  const half = Math.floor(width / 2)
  const tall = Math.round((data.height * 2) / 3)
  const low = data.height - tall
  const source = data.data
  const at = (x: number, y: number) => source[(y * data.width + x) * 4]
  // 傷の絵は、ふちの 1〜2px だけ大きさがちがうことがあるので、はしをこえたら傷なしとする
  const scar = hurt && fit(hurt.data, drawn)
  const scarWidth = scar ? scar.width / 2 : 0
  const scarTall = scar ? Math.round((scar.height * 2) / 3) : 0
  const cut = (x: number, y: number, right: boolean, none: number) => (scar && x < scarWidth && y < scar.height ? scar.data[(y * scar.width + x + (right ? scarWidth : 0)) * 4] : none)
  // 傾き → 面の向き（絵は下向きの y、立体は上向きの y）
  const normals = new Uint8Array(width * tall * 4)
  if (!scar) {
    // 傷のない本では、2 つの傾き（256 通りずつ）の組み合わせごとの答えを、先に表にしておく（何倍も速く、できる値は下の式と 1 つも変わらない）
    const turned = facings()
    const out = new Uint32Array(normals.buffer)
    for (let y = 0; y < tall; y += 1) {
      if (rest && y % 256 === 0) await rest()
      const line = y * data.width * 4
      const to = (tall - 1 - y) * width
      for (let x = 0; x < width; x += 1) out[to + x] = turned[source[line + x * 4] * 256 + source[line + (x + width) * 4]]
    }
  }
  for (let y = 0; scar && y < tall; y += 1) {
    if (rest && y % 64 === 0) await rest()
    for (let x = 0; x < width; x += 1) {
      // 金具の上では、革のひびは浅く
      const soft = 1 - 0.7 * (at(width + Math.min(half - 1, x >> 1), Math.min(data.height - 1, tall + (y >> 1))) / 255)
      const nx = -((at(x, y) - 128 + (cut(x, y, false, 128) - 128) * soft) / 127) * NORMAL_RANGE
      const ny = ((at(x + width, y) - 128 + (cut(x, y, true, 128) - 128) * soft) / 127) * NORMAL_RANGE
      const k = 127.5 / Math.hypot(nx, ny, 1)
      const to = ((tall - 1 - y) * width + x) * 4
      normals[to] = nx * k + 127.5
      normals[to + 1] = ny * k + 127.5
      normals[to + 2] = k + 127.5
      normals[to + 3] = 255
    }
  }
  const heights = new Uint8Array(half * low)
  const metals = new Uint8Array(half * low)
  const surface = new Uint8Array(half * low * 4)
  for (let y = 0; y < low; y += 1) {
    if (rest && y % 64 === 0) await rest()
    for (let x = 0; x < half; x += 1) {
      const i = y * half + x
      heights[i] = at(x, y + tall)
      const metal = at(x + width, y + tall)
      metals[i] = metal
      const dull = scar ? cut(x, y + scarTall, true, 0) / 255 : 0
      const m = (metal / 255) * (1 - 0.72 * dull)
      // 緑＝ざらつき・青＝金属らしさ。羽根（少し盛り上がったところ）は、地の革よりつややかに
      const feather = Math.min(1, heights[i] / 36)
      const rough = m * (worn ? 0.5 : 0.24) + (1 - m) * (worn ? 0.86 : 0.62 - 0.16 * feather)
      const to = ((low - 1 - y) * half + x) * 4
      surface[to] = 255
      surface[to + 1] = rough * 255
      surface[to + 2] = m * (worn ? 0.55 : 0.74) * 255
      surface[to + 3] = 255
    }
  }
  const texture = (pixelsOf: Uint8Array, w: number, h: number) => finish(new DataTexture(pixelsOf, w, h, RGBAFormat, UnsignedByteType))
  return {
    normal: texture(normals, width, tall),
    surface: texture(surface, half, low),
    height: field(heights, half, low, half / width, HEIGHT_RANGE / 255),
    metal: field(metals, half, low, half / width, 1 / 255),
  }
}

/** 絵を読みこみ、絵の外（透けているところ）へふちの色をのばして、ふちが黒くにじまないようにする。fit は loadRelief と同じ */
export async function loadSkin(from: Source, width = W, fit?: (sheet: ImageData) => ImageData, rest?: Rest): Promise<Skin> {
  const { canvas, data: drawn } = await pixels(from, rest)
  if (rest) await rest()
  const data = fit ? fit(drawn) : drawn
  if (fit) {
    canvas.width = data.width
    canvas.height = data.height
    canvas.getContext('2d')?.putImageData(data, 0, 0)
  }
  const scale = canvas.width / width
  const alpha = field(data.data, data.width, data.height, scale, 1 / 255, 4, 3)
  // 色をのばすのは、小さくした絵の上でする（もとの大きさで 32 回重ねると、そのあいだ画面が止まる。できあがりは、見分けがつかない）
  const sheet = (by: number) => {
    const made = document.createElement('canvas')
    made.width = Math.ceil(canvas.width / by)
    made.height = Math.ceil(canvas.height / by)
    const context = made.getContext('2d')
    if (!context) throw new Error('canvas')
    context.drawImage(canvas, 0, 0, canvas.width / by, canvas.height / by)
    context.globalCompositeOperation = 'destination-over'
    return { made, context }
  }
  const small = sheet(SPREAD)
  const once = sheet(SPREAD).made
  for (const step of [2, 5, 10, 18]) {
    const d = (step * scale) / SPREAD
    for (const [x, y] of [[d, 0], [-d, 0], [0, d], [0, -d], [d, d], [-d, d], [d, -d], [-d, -d]]) small.context.drawImage(once, x, y)
  }
  if (rest) await rest()
  const { made: spread, context } = sheet(1)
  context.drawImage(small.made, 0, 0, small.made.width * SPREAD, small.made.height * SPREAD)
  const [r, g, b] = [0, 1, 2].map((c) => field(data.data, data.width, data.height, scale, 1 / 255, 4, c))
  return { map: paint(spread), plain: canvas, alpha, colour: (x, y) => [r.at(x, y), g.at(x, y), b.at(x, y)] }
}
