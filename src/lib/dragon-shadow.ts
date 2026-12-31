import { SANCTUARY_ART_SIZE, sanctuaryArtRect } from './sanctuary-cover'
import { siteUrl } from './site-root'

// 竜の影：最初の竜を見送った日（シーン8）と同じ日付に、1年に1度だけ、大きな翼の影が庭を横切る。
// 数秒だけで、どこにも説明は出さない。見のがしたら、また来年。
// 影は、庭の絵の中の太陽（右の木の向こう）から落ちる。屋根をすべり、壁を下り、芝生を渡って、片ほうの翼が相棒の上を越えていく。
// 形は tools/dragon-shadow/silhouette.py。動かすのは src/components/DragonShadow.tsx。

const SHAPE = 'meguru/assets/dragon-shadow.webp?v=20261231'
const GARDEN = 'meguru/assets/morning-garden.webp'

// ─── いつ出すか ───

const SCENE8_KEY = 'meguru-scene8-progress-v1'

function scene8Record(): Record<string, unknown> {
  try {
    const record = JSON.parse(localStorage.getItem(SCENE8_KEY) || '{}')
    return record && typeof record === 'object' ? record : {}
  } catch {
    return {}
  }
}

/** 竜を見送った日から見て、today がちょうど何年目か（1〜）。その日でなければ null */
export function farewellYears(farewell: Date | null, today: Date): number | null {
  if (!farewell || Number.isNaN(farewell.getTime())) return null
  const years = today.getFullYear() - farewell.getFullYear()
  if (years < 1 || today.getMonth() !== farewell.getMonth()) return null
  // 2月29日に見送った人は、うるう年でない年は2月28日
  const lastDate = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()
  return today.getDate() === Math.min(farewell.getDate(), lastDate) ? years : null
}

// この画面で、影が通りすぎた年（記録に書けない端末でも、同じ年に二度は出さない）
let passedYear = 0

/** 今日が影の日で、今年はまだ見ていないか */
export function dragonShadowDue(today = new Date()): boolean {
  const record = scene8Record()
  if (record.completed !== true || passedYear === today.getFullYear()) return false
  const day = record.completedAt ?? record.homeReturnedAt ?? record.hatchedAt
  return farewellYears(typeof day === 'string' ? new Date(day) : null, today) !== null && record.dragonShadowYear !== today.getFullYear()
}

/** 今年の影は通りすぎた（見送りの記録に、年だけを書きそえる。会員の記録なので、ほかの端末でも二度は出ない）。today は、流すと決めた日 */
export function rememberDragonShadow(today: Date) {
  passedYear = today.getFullYear()
  const record = scene8Record()
  if (record.completed !== true) return
  try { localStorage.setItem(SCENE8_KEY, JSON.stringify({ ...record, dragonShadowYear: today.getFullYear() })) } catch { /* 書けなくても、影は通りすぎる */ }
}

/** 全体管理の「竜の影（テスト用）」から、日付に関係なく見るための合図（見ても、今年の分は減らない） */
export const DRAGON_SHADOW_TEST = 'meguru-dragon-shadow-test'
export const testDragonShadow = () => window.dispatchEvent(new Event(DRAGON_SHADOW_TEST))

// ─── 庭の奥行き（tools/anniversary-garden/kit.py と同じカメラ） ───
// 絵の (x, y) は、X=(x−512)·d/720（右が +）、Y=d−8.6（奥が +）。d は目からの奥行き（m）。目の高さは 2.3m、地平線は y=700。
const FOCAL = 720
const HORIZON = 700
const EYE = 2.3
const BACK = 8.6
// 光は右から左下へ：高さ1mのものの影は、これだけずれて地面に落ちる
const SUN_X = -1.5
const SUN_Y = 0.179

// 影が落ちるところ（庭の絵の中の形）と、その強さ。葉のしげみ・幹・アーチの向こうは弱く
type Patch = [strength: number, points: number[]]
const LAWN: Patch = [1, [-20, 893, 1044, 893, 1044, 1556, -20, 1556]]
const HOUSE: Patch[] = [
  [0.9, [196, 622, 868, 622, 912, 688, 122, 688]], // 屋根
  [0.8, [160, 688, 880, 688, 872, 893, 160, 893]], // 壁と縁
  [0.2, [205, 893, 205, 770, 226, 738, 270, 726, 312, 738, 334, 770, 334, 893]], // アーチの向こうの小道
]
const COVERED: Patch[] = [
  [0.35, [-20, 893, 70, 893, 60, 960, -20, 985]], // 左の植えこみ
  [0.5, [205, 930, 260, 912, 340, 908, 430, 912, 486, 945, 480, 980, 400, 1000, 290, 1000, 215, 975]], // 池
  [0.25, [955, 893, 1044, 893, 1044, 1150, 960, 1120, 870, 1150, 850, 1140, 930, 1040]], // 右の木の幹と根
  [0.55, [-20, 1290, 120, 1280, 210, 1330, 280, 1450, 300, 1556, -20, 1556]], // 手前左のあじさい
  [0.55, [1044, 1270, 960, 1300, 860, 1380, 780, 1440, 740, 1556, 1044, 1556]], // 手前右の石とあじさい
]

// ─── 竜の動き ───
// 影のまんなか（両肩のあいだ）が通る道を、「地面まで光をのばしたところ」の座標（m）で決める。
// 屋根は高いので、影はずっと右に見える。家の向こうから来て、相棒の右どなりで少しゆっくりになり（体と頭が相棒に隠れない）、
// 右へ曲がりながら（上から見て時計回り）、相棒の前を横切って左手前へ抜ける
const PATH: [number, number][] = [[-1.5, 5.0], [-0.75, 3.1], [0.1, 1.1], [0.72, -1.1], [0.98, -3.1], [0.68, -4.7], [-0.55, -5.9], [-2.5, -6.6], [-5.2, -6.9]]
export const DRAGON_SHADOW_SECONDS = 5
/** 全身が芝生にのっていて、いちばん竜とわかるとき（秒）。「動きを減らす」の設定では、この影だけを見せる */
export const DRAGON_SHADOW_STILL = 3.45
const METRES = 0.6 // 形の絵の 1 が、庭の何メートルか（翼のはしからはしまで、およそ3.5m）
// silhouette.py の BODY・WING と同じ
const BODY = [-1.7, 1.7, -3.5, 1.9] as const
const WING = [-0.1, 2.9, -1.5, 1.2] as const
const WRIST = 1.2
// 光がななめなので、翼を上げると影は片ほうへのびる。そのまま計算すると左右が違いすぎて竜に見えないので、ひかえめに
const SLANT = 0.42

const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value))
const smooth = (from: number, to: number, value: number) => { const t = clamp((value - from) / (to - from)); return t * t * (3 - 2 * t) }

/** 道のり k（0〜1）の位置（Catmull-Rom） */
function along(k: number): [number, number] {
  const spans = PATH.length - 1
  const at = clamp(k) * spans
  const i = Math.min(spans - 1, Math.floor(at))
  const t = at - i
  const p = (n: number) => PATH[Math.max(0, Math.min(spans, n))]
  const mix = (axis: 0 | 1) => {
    const [a, b, c, d] = [p(i - 1)[axis], p(i)[axis], p(i + 1)[axis], p(i + 2)[axis]]
    return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)
  }
  return [mix(0), mix(1)]
}

/** 時刻 t（秒）の、道のり。まんなかで少しゆっくりになる */
const progress = (t: number) => {
  const x = t / DRAGON_SHADOW_SECONDS
  return x + 0.022 * Math.sin((x - 0.02) * Math.PI * 2 * 1.02)
}

/** はばたき：通りすぎる前に大きく1回、抜けるときに小さく1回。上げ（+）下げ（−）の角度（ラジアン） */
function flap(t: number) {
  const beat = (start: number, long: number, high: number) => {
    const x = (t - start) / long
    if (x <= 0 || x >= 1) return 0
    // 上げはゆっくり、下げは力づよく、もどりはやわらかく
    return high * (x < 0.42 ? Math.sin((x / 0.42) * Math.PI / 2) ** 2 : x < 0.68 ? Math.cos(((x - 0.42) / 0.26) * Math.PI) * 0.98 : -0.98 * Math.cos(((x - 0.68) / 0.32) * Math.PI / 2) ** 2)
  }
  return 0.07 + beat(1.55, 1.25, 0.46) + beat(3.5, 1.1, 0.34) + 0.03 * Math.sin(t * 2.1)
}

type Pose = { x: number; y: number; cos: number; sin: number; right: [number, number, number]; left: [number, number, number]; rightFwd: number; leftFwd: number; sweep: number; sway: number }

function poseAt(t: number): Pose {
  const k = progress(t)
  const [x, y] = along(k)
  const [xa, ya] = along(k - 0.012)
  const [xb, yb] = along(k + 0.012)
  const heading = Math.atan2(yb - ya, xb - xa)
  const cos = Math.cos(heading)
  const sin = Math.sin(heading)
  // 曲がるときは、内がわ（右）の翼を下げてかたむく
  const bank = 0.30 * smooth(0.52, 0.8, k)
  const now = flap(t)
  const tip = flap(t - 0.13) * 1.25 // 翼の先は、少し遅れてしなる
  // 高さ1mぶんのずれを、竜から見た右・前に分ける（右 = 前を時計回りに90度）
  const slantRight = (SUN_X * sin - SUN_Y * cos) * SLANT
  const slantFwd = (SUN_X * cos + SUN_Y * sin) * SLANT
  const reach = (angle: number, side: 1 | -1) => Math.max(0.35, Math.cos(angle) + side * slantRight * Math.sin(angle))
  const wing = (side: 1 | -1): [number, number, number] => {
    const inner = reach(now - side * bank, side)
    const outer = reach(tip - side * bank, side)
    return [inner, outer, WRIST * inner]
  }
  return {
    x, y, cos, sin,
    right: wing(1), left: wing(-1),
    rightFwd: slantFwd * Math.sin(now - bank), leftFwd: slantFwd * Math.sin(now + bank),
    // 翼を上げるあいだは、先を少し後ろへたたむ
    sweep: 0.20 * clamp((now - 0.07) * 2.4),
    sway: 0.30 * Math.sin(t * 2.3 - 0.6),
  }
}

// ─── 絵の読みこみ ───

type Shape = { size: number; body: Uint8ClampedArray; wing: Uint8ClampedArray }[]
export type DragonShadowArt = { shape: Shape; garden: HTMLImageElement[] }

async function loadImage(url: string) {
  const image = new Image()
  image.src = url
  await image.decode()
  return image
}

/** decoration：その日の庭に重ねている飾りの絵（入会した日と同じ日付のとき） */
export async function loadDragonShadowArt(decoration: readonly string[] = []): Promise<DragonShadowArt> {
  const [shape, ...garden] = await Promise.all([SHAPE, GARDEN].map(siteUrl).concat(decoration).map(loadImage))
  // 遠くでは細かい羽根がちらつくので、半分ずつ小さくした絵も用意して、遠さに合うものを使う
  const levels: Shape = []
  for (let size = shape.naturalWidth; size >= 64; size /= 2) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) throw new Error('canvas')
    context.imageSmoothingQuality = 'high'
    context.drawImage(shape, 0, 0, size, size)
    const pixels = context.getImageData(0, 0, size, size).data
    const body = new Uint8ClampedArray(size * size)
    const wing = new Uint8ClampedArray(size * size)
    for (let i = 0; i < body.length; i += 1) { body[i] = pixels[i * 4]; wing[i] = pixels[i * 4 + 1] }
    levels.push({ size, body, wing })
  }
  return { shape: levels, garden }
}

// ─── 影を描く ───

export type DragonShadowPainter = {
  /** 時刻 t（秒）の影を描く */
  draw: (t: number) => void
  /** 芝生に立つもの（足もとが絵の (x, y)、背の高さ tall m）が、どれだけ影に入っているか（0〜1） */
  cover: (t: number, x: number, y: number, tall: number) => number
  /** canvas を画面のどこに置くか（CSS px） */
  box: { left: number; top: number; width: number; height: number }
}

// 庭の絵の何ピクセルごとに計算するか（影のふちはやわらかいので、この細かさで足りる）
const CELL = 2.75
const TOP = 616

export function createDragonShadowPainter(canvas: HTMLCanvasElement, art: DragonShadowArt, width: number, height: number): DragonShadowPainter | null {
  const context = canvas.getContext('2d')
  const { scale, left, top } = sanctuaryArtRect(width, height)
  // 画面に見えている庭だけを計算する
  const x0 = Math.max(0, -left / scale)
  const x1 = Math.min(SANCTUARY_ART_SIZE.width, (width - left) / scale)
  const y0 = Math.max(TOP, -top / scale)
  const y1 = Math.min(SANCTUARY_ART_SIZE.height, (height - top) / scale)
  const cols = Math.ceil((x1 - x0) / CELL)
  const rows = Math.ceil((y1 - y0) / CELL)
  if (!context || cols < 8 || rows < 8) return null
  canvas.width = cols
  canvas.height = rows

  // 影が落ちるところ（ふちは、なめらかに消える）
  const mask = document.createElement('canvas')
  const light = document.createElement('canvas')
  mask.width = light.width = cols
  mask.height = light.height = rows
  const maskContext = mask.getContext('2d', { willReadFrequently: true })
  const lightContext = light.getContext('2d', { willReadFrequently: true })
  if (!maskContext || !lightContext) return null
  const small = document.createElement('canvas')
  small.width = Math.ceil(cols / 4)
  small.height = Math.ceil(rows / 4)
  const smallContext = small.getContext('2d')
  if (!smallContext) return null
  smallContext.fillStyle = '#000'
  smallContext.fillRect(0, 0, small.width, small.height)
  smallContext.setTransform(small.width / (x1 - x0), 0, 0, small.height / (y1 - y0), -x0 * small.width / (x1 - x0), -y0 * small.height / (y1 - y0))
  for (const [strength, points] of [LAWN, ...HOUSE, ...COVERED]) {
    const grey = Math.round(strength * 255)
    smallContext.fillStyle = `rgb(${grey},${grey},${grey})`
    smallContext.beginPath()
    for (let i = 0; i < points.length; i += 2) smallContext.lineTo(points[i], points[i + 1])
    smallContext.closePath()
    smallContext.fill()
  }
  maskContext.imageSmoothingQuality = 'high'
  maskContext.drawImage(small, 0, 0, cols, rows)
  lightContext.imageSmoothingQuality = 'high'
  for (const picture of art.garden) {
    const zoom = picture.naturalWidth / SANCTUARY_ART_SIZE.width
    lightContext.drawImage(picture, x0 * zoom, y0 * zoom, (x1 - x0) * zoom, (y1 - y0) * zoom, 0, 0, cols, rows)
  }
  const masked = maskContext.getImageData(0, 0, cols, rows).data
  const lit = lightContext.getImageData(0, 0, cols, rows).data

  // それぞれの点について、光をたどって地面に着くところ（m）と、影の濃さを先に計算しておく
  const count = cols * rows
  const groundX = new Float32Array(count)
  const groundY = new Float32Array(count)
  const dark = new Float32Array(count)
  const level = new Uint8Array(rows)
  for (let row = 0; row < rows; row += 1) {
    const y = y0 + (row + 0.5) * CELL
    const m = (y - HORIZON) / FOCAL
    let depth: number
    let z = 0
    if (y >= 893) depth = EYE / m
    else if (y >= 688) { depth = BACK + 0.7; z = EYE - m * depth }
    else { const Y = (-0.3238 - 8.6 * m) / (m + 0.3846); depth = Y + BACK; z = 2.47 + (Y + 0.4) / 2.6 }
    const step = CELL * depth / FOCAL / METRES * (art.shape[0].size / 3.2)
    level[row] = Math.min(art.shape.length - 1, Math.max(0, Math.round(Math.log2(Math.max(1, step / 1.6)))))
    for (let col = 0; col < cols; col += 1) {
      const i = row * cols + col
      const x = x0 + (col + 0.5) * CELL
      groundX[i] = (x - 512) * depth / FOCAL + SUN_X * z
      groundY[i] = depth - BACK + SUN_Y * z
      // 日の当たっているところほど濃く：影の中では、ひだまりが消えて、まわりの日かげと同じ明るさになる
      const bright = (lit[i * 4] * 0.4 + lit[i * 4 + 1] * 0.5 + lit[i * 4 + 2] * 0.1) / 255
      dark[i] = masked[i * 4] * (0.36 + 0.50 * smooth(0.18, 0.58, bright))
    }
  }
  // 影の色：その場所の色を暗くしたもの。空の青い光だけが残るので、少し青みへ
  const image = context.createImageData(cols, rows)
  const pixels = image.data
  for (let i = 0; i < count; i += 1) {
    pixels[i * 4] = 2 + lit[i * 4] * 0.27
    pixels[i * 4 + 1] = 7 + lit[i * 4 + 1] * 0.33
    pixels[i * 4 + 2] = 12 + lit[i * 4 + 2] * 0.42
  }

  const read = (grid: Uint8ClampedArray, size: number, box: readonly [number, number, number, number], u: number, v: number) => {
    const x = (u - box[0]) / (box[1] - box[0]) * size - 0.5
    const y = (box[3] - v) / (box[3] - box[2]) * size - 0.5
    if (x < 0 || y < 0 || x >= size - 1 || y >= size - 1) return 0
    const xi = x | 0
    const yi = y | 0
    const fx = x - xi
    const fy = y - yi
    const at = yi * size + xi
    return (grid[at] * (1 - fx) + grid[at + 1] * fx) * (1 - fy) + (grid[at + size] * (1 - fx) + grid[at + size + 1] * fx) * fy
  }

  /** 地面の (x, y) に、竜のどれだけの影が落ちているか（0〜255） */
  const shadeAt = (pose: Pose, x: number, y: number, { size, body, wing }: Shape[number]) => {
    const dx = (x - pose.x) / METRES
    const dy = (y - pose.y) / METRES
    if (dx * dx + dy * dy > 20) return 0
    const fwd = dx * pose.cos + dy * pose.sin
    const lat = dx * pose.sin - dy * pose.cos
    const back = Math.max(0, -0.6 - fwd)
    const trunk = read(body, size, BODY, lat - pose.sway * back * back * 0.13, fwd)
    const [inner, outer, wrist] = lat >= 0 ? pose.right : pose.left
    const side = lat >= 0 ? lat : -lat
    const u = side <= wrist ? side / inner : WRIST + (side - wrist) / outer
    if (u >= 2.9) return trunk
    return Math.max(trunk, read(wing, size, WING, u, fwd - (lat >= 0 ? pose.rightFwd : pose.leftFwd) * u + pose.sweep * Math.max(0, u - WRIST)))
  }
  // 屋根の向こうであらわれ、手前で消えるところは、なめらかに
  const strengthAt = (t: number) => smooth(0, 0.35, t) * (1 - smooth(DRAGON_SHADOW_SECONDS - 0.4, DRAGON_SHADOW_SECONDS, t)) / 255

  const draw = (t: number) => {
    const pose = poseAt(t)
    const strength = strengthAt(t)
    for (let row = 0; row < rows; row += 1) {
      const shape = art.shape[level[row]]
      for (let i = row * cols, end = i + cols; i < end; i += 1) {
        pixels[i * 4 + 3] = dark[i] > 0 ? shadeAt(pose, groundX[i], groundY[i], shape) * dark[i] * strength : 0
      }
    }
    context.putImageData(image, 0, 0)
  }
  const cover = (t: number, x: number, y: number, tall: number) => {
    const pose = poseAt(t)
    const depth = EYE * FOCAL / (y - HORIZON)
    const shape = art.shape[art.shape.length - 1]
    let sum = 0
    for (const part of [0.1, 0.35, 0.6, 0.85]) sum += shadeAt(pose, (x - 512) * depth / FOCAL + SUN_X * tall * part, depth - BACK + SUN_Y * tall * part, shape)
    return sum / 4 * strengthAt(t)
  }
  return { draw, cover, box: { left: left + x0 * scale, top: top + y0 * scale, width: cols * CELL * scale, height: rows * CELL * scale } }
}
