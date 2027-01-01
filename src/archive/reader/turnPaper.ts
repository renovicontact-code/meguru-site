// 紙の目（ごく淡いむら）。ページの上にうすく重ねる：DOM では CSS の背景、めくる紙の絵では canvas の模様として、同じ一枚を使う。
// ひらいた本の絵（OpeningStorybook の paper-grain）と同じくらいの、見えるか見えないかの強さ。

const SIZE = 256

export type Grain = { image: HTMLCanvasElement; /** 敷きつめる一枚の大きさ（CSS の px） */ size: number; url: string }

let made: Grain | null = null

/** 上下左右がつながる、なめらかなむら（格子の点に乱数を置いて、間をなめらかにつなぐ） */
function cloud(cells: number, random: () => number): Float32Array {
  const grid = Float32Array.from({ length: cells * cells }, () => random() * 2 - 1)
  const out = new Float32Array(SIZE * SIZE)
  const step = cells / SIZE
  for (let y = 0; y < SIZE; y += 1) {
    const v = y * step
    const y0 = Math.floor(v)
    const fy = (v - y0) ** 2 * (3 - 2 * (v - y0))
    for (let x = 0; x < SIZE; x += 1) {
      const u = x * step
      const x0 = Math.floor(u)
      const fx = (u - x0) ** 2 * (3 - 2 * (u - x0))
      const at = (i: number, j: number) => grid[((y0 + j) % cells) * cells + ((x0 + i) % cells)]
      out[y * SIZE + x] = (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy
    }
  }
  return out
}

/** 紙の目。はじめて使うときに一度だけ作る */
export function paperGrain(): Grain | null {
  if (made) return made
  const image = document.createElement('canvas')
  image.width = image.height = SIZE
  const ctx = image.getContext('2d')
  if (!ctx) return null
  let seed = 20260107
  const random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const layers = [[cloud(128, random), 0.75], [cloud(48, random), 0.55], [cloud(11, random), 0.5]] as const
  const data = ctx.createImageData(SIZE, SIZE)
  for (let i = 0; i < SIZE * SIZE; i += 1) {
    const value = layers.reduce((sum, [layer, weight]) => sum + layer[i] * weight, 0)
    const light = value > 0
    data.data[i * 4] = light ? 255 : 84
    data.data[i * 4 + 1] = light ? 253 : 60
    data.data[i * 4 + 2] = light ? 244 : 26
    data.data[i * 4 + 3] = Math.min(255, Math.round(Math.abs(value) * (light ? 26 : 9)))
  }
  ctx.putImageData(data, 0, 0)
  made = { image, size: window.devicePixelRatio >= 1.5 ? SIZE / 2 : SIZE, url: image.toDataURL('image/png') }
  return made
}
