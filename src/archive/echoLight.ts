import { bookBuild } from './bookHeft'

// 相棒が光になって、学びの書の形へうつる演出（EchoToBook.tsx）の、光の絵と形の計算。

export type LightPose = { turn: number; tilt: number }
export type ShapeCanvas = { canvas: HTMLCanvasElement; pixels: ImageData | null }

const CELLS = 256            // 形を計算する升目の数（縦横）
const FAR = 1e9

/** 1 列ぶんの、いちばん近い点までの距離（2 乗）。Felzenszwalb の方法 */
function pass(line: Float64Array, n: number, result: Float64Array, spots: Int32Array, bounds: Float64Array) {
  let k = 0
  spots[0] = 0
  bounds[0] = -FAR
  bounds[1] = FAR
  for (let q = 1; q < n; q += 1) {
    let s = (line[q] + q * q - line[spots[k]] - spots[k] * spots[k]) / (2 * q - 2 * spots[k])
    while (s <= bounds[k]) {
      k -= 1
      s = (line[q] + q * q - line[spots[k]] - spots[k] * spots[k]) / (2 * q - 2 * spots[k])
    }
    k += 1
    spots[k] = q
    bounds[k] = s
    bounds[k + 1] = FAR
  }
  k = 0
  for (let q = 0; q < n; q += 1) {
    while (bounds[k + 1] < q) k += 1
    result[q] = (q - spots[k]) ** 2 + line[spots[k]]
  }
}

function nearest(inside: (i: number) => boolean): Float32Array {
  const n = CELLS
  const grid = new Float64Array(n * n)
  for (let i = 0; i < n * n; i += 1) grid[i] = inside(i) ? 0 : 1e6
  const line = new Float64Array(n)
  const result = new Float64Array(n)
  const spots = new Int32Array(n)
  const bounds = new Float64Array(n + 1)
  for (let x = 0; x < n; x += 1) {
    for (let y = 0; y < n; y += 1) line[y] = grid[y * n + x]
    pass(line, n, result, spots, bounds)
    for (let y = 0; y < n; y += 1) grid[y * n + x] = result[y]
  }
  const far = new Float32Array(n * n)
  for (let y = 0; y < n; y += 1) {
    line.set(grid.subarray(y * n, y * n + n))
    pass(line, n, result, spots, bounds)
    for (let x = 0; x < n; x += 1) far[y * n + x] = Math.sqrt(result[x])
  }
  return far
}

/** 形のふちまでの距離（升目が単位。中は正・外は負） */
export function distances(draw: (context: CanvasRenderingContext2D, scale: number) => void, span: number): Float32Array {
  const n = CELLS
  const canvas = document.createElement('canvas')
  canvas.width = n
  canvas.height = n
  const context = canvas.getContext('2d', { willReadFrequently: true })
  const field = new Float32Array(n * n)
  if (!context) return field
  draw(context, n / span)
  const { data } = context.getImageData(0, 0, n, n)
  const inner = nearest((i) => data[i * 4 + 3] < 128)
  const outer = nearest((i) => data[i * 4 + 3] >= 128)
  for (let i = 0; i < n * n; i += 1) {
    const a = data[i * 4 + 3] / 255
    // ふちの升目は、透けぐあいで、升目より細かく
    field[i] = a > 0.02 && a < 0.98 ? a - 0.5 : a >= 0.5 ? inner[i] - 0.5 : 0.5 - outer[i]
  }
  return field
}

/** 羽根や毛先のこまかい出入りを、とろけるようにならした形（うつる途中で使う） */
export function melted(field: Float32Array, reach = 5): Float32Array {
  const n = CELLS
  let from = field
  for (let round = 0; round < 2; round += 1) {
    for (const [step, line] of [[1, n], [n, 1]]) {
      const next = new Float32Array(n * n)
      for (let row = 0; row < n; row += 1) {
        const base = row * line
        let sum = from[base] * (reach + 1)
        for (let k = 1; k <= reach; k += 1) sum += from[base + k * step]
        for (let k = 0; k < n; k += 1) {
          next[base + k * step] = sum / (reach * 2 + 1)
          sum += from[base + Math.min(n - 1, k + reach + 1) * step] - from[base + Math.max(0, k - reach) * step]
        }
      }
      from = next
    }
  }
  return from
}

/** 2 つの形のあいだの、光の形を描く。mix：0＝はじめの形・1＝本。gone：うつる動きの進みぐあい（ゆらぎと、まとまる強さに使う） */
export function drawShape(shape: ShapeCanvas, from: Float32Array, soft: Float32Array, to: Float32Array, mix: number, seconds: number, gone: number) {
  const n = CELLS
  if (shape.canvas.width !== n) { shape.canvas.width = n; shape.canvas.height = n }
  const context = shape.canvas.getContext('2d')
  if (!context) return
  const pixels = shape.pixels ?? (shape.pixels = context.createImageData(n, n))
  const { data } = pixels
  const busy = 4 * gone * (1 - gone)
  const pinch = 2.4 * busy
  const wave = 2.2 * busy
  const melt = Math.min(1, gone / 0.2)
  const middle = (n - 1) / 2
  for (let y = 0; y < n; y += 1) {
    const dy = (y - middle) / middle
    for (let x = 0; x < n; x += 1) {
      const i = y * n + x
      const at = i * 4
      const first = from[i] + (soft[i] + 1.4 - from[i]) * melt
      let d = first + (to[i] - first) * mix - pinch
      if (wave > 0.01) d += wave * Math.sin(x * 0.075 + seconds * 6) * Math.sin(y * 0.066 - seconds * 5)
      if (d < -40) { data[at + 3] = 0; continue }
      const dx = (x - middle) / middle
      const window = 1 - Math.min(1, dx * dx + dy * dy) ** 3      // 升目のはしで、光がすっかり消えるように
      const core = Math.min(1, Math.max(0, d * 0.62 + 0.5))
      const halo = d >= 0 ? 0.72 : 0.72 * Math.exp(d / 7.5) * (1 + d / 40)
      const alpha = core + (1 - core) * Math.max(0, halo) * window
      const deep = Math.min(1, Math.max(0, d / 9))
      const share = alpha > 0 ? core / alpha : 0
      // ふちは金色、中は白
      data[at] = 255
      data[at + 1] = 205 + share * (32 + 16 * deep)
      data[at + 2] = 116 + share * (76 + 46 * deep)
      data[at + 3] = alpha * 255
    }
  }
  context.putImageData(pixels, 0, 0)
}

/** この向きに置いた本の、画面の上での形（本のまん中が原点）。thickness は、表紙の幅に対する厚み（bookHeft.ts） */
export function bookShadow(width: number, height: number, thickness: number, { turn, tilt }: LightPose): { x: number; y: number }[] {
  const deep = width * thickness
  const spine = width * Math.min(0.09556, bookBuild(thickness).bulge)     // 背の丸みの奥行き。薄い冊子では、ほとんど平ら
  const a = (turn * Math.PI) / 180
  const b = (tilt * Math.PI) / 180
  const far = width * 4
  const corners: { x: number; y: number }[] = []
  for (const [x, z] of [[-width / 2, deep * 0.28], [-width / 2, -deep * 0.28], [-width / 2 + spine, deep / 2], [-width / 2 + spine, -deep / 2], [width / 2, deep / 2], [width / 2, -deep / 2]]) {
    for (const y of [-height / 2, height / 2]) {
      const x1 = x * Math.cos(a) + z * Math.sin(a)
      const z1 = -x * Math.sin(a) + z * Math.cos(a)
      const y1 = y * Math.cos(b) - z1 * Math.sin(b)
      const z2 = y * Math.sin(b) + z1 * Math.cos(b) - deep / 2
      const k = far / (far - z2)
      corners.push({ x: x1 * k, y: y1 * k })
    }
  }
  // 外がわの点だけを、ぐるりとつなぐ
  corners.sort((p, q) => p.x - q.x || p.y - q.y)
  const half = (points: typeof corners) => {
    const line: typeof corners = []
    for (const p of points) {
      while (line.length > 1 && (line[line.length - 1].x - line[line.length - 2].x) * (p.y - line[line.length - 2].y) - (line[line.length - 1].y - line[line.length - 2].y) * (p.x - line[line.length - 2].x) <= 0) line.pop()
      line.push(p)
    }
    return line.slice(0, -1)
  }
  return [...half(corners), ...half([...corners].reverse())]
}

/** 絵の形を、ひとつの色でぬったもの */
export function tinted(image: HTMLImageElement, colour: string): HTMLCanvasElement {
  const scale = Math.min(1, 640 / Math.max(image.naturalWidth, image.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.naturalWidth * scale)
  canvas.height = Math.round(image.naturalHeight * scale)
  const context = canvas.getContext('2d')
  if (!context) return canvas
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  context.globalCompositeOperation = 'source-in'
  context.fillStyle = colour
  context.fillRect(0, 0, canvas.width, canvas.height)
  return canvas
}

/** やわらかい光の粒 */
export function glowSprite(): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 128
  const context = canvas.getContext('2d')
  if (!context) return canvas
  const light = context.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [at, colour] of [[0, 'rgba(255,253,244,1)'], [0.12, 'rgba(255,246,214,0.92)'], [0.3, 'rgba(255,221,146,0.42)'], [0.58, 'rgba(255,206,120,0.12)'], [1, 'rgba(255,196,104,0)']] as const) light.addColorStop(at, colour)
  context.fillStyle = light
  context.fillRect(0, 0, 128, 128)
  return canvas
}

/** 本になった瞬間にひろがる、やわらかい光の輪 */
export function ringSprite(): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 384
  const context = canvas.getContext('2d')
  if (!context) return canvas
  const light = context.createRadialGradient(192, 192, 0, 192, 192, 192)
  for (const [at, alpha] of [[0.5, 0], [0.72, 0.1], [0.84, 0.4], [0.88, 0.62], [0.91, 0.34], [0.96, 0.07], [1, 0]]) light.addColorStop(at, `rgba(255, 228, 164, ${alpha})`)
  context.fillStyle = light
  context.fillRect(0, 0, 384, 384)
  return canvas
}

/** まん中から広がる、光の筋 */
export function raySprite(): HTMLCanvasElement {
  const n = 256
  const canvas = document.createElement('canvas')
  canvas.width = n
  canvas.height = n
  const context = canvas.getContext('2d')
  if (!context) return canvas
  const pixels = context.createImageData(n, n)
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      const dx = (x + 0.5) / n * 2 - 1
      const dy = (y + 0.5) / n * 2 - 1
      const r = Math.hypot(dx, dy)
      if (r >= 1) continue
      const a = Math.atan2(dy, dx)
      const beam = Math.max(0, 0.5 + 0.3 * Math.sin(a * 7 + 0.6) + 0.25 * Math.sin(a * 12 + 2.1) + 0.2 * Math.sin(a * 19 + 4.2)) ** 2.2
      const fade = (1 - r) ** 1.7 * Math.min(1, r * 3)
      const at = (y * n + x) * 4
      pixels.data[at] = 255
      pixels.data[at + 1] = 226
      pixels.data[at + 2] = 158
      pixels.data[at + 3] = Math.min(255, beam * fade * 255)
    }
  }
  context.putImageData(pixels, 0, 0)
  return canvas
}
