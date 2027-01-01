// 学びの書の表紙のほこり。何日も開かなかった本には、うっすら積もって、指でなぞったところだけ取れる。
// 日数と量・積もり方・ぬぐい方を、ここだけで決める。立体の本（book3d/dust.ts）と、面を組み立てた軽い本（bookDustSheet.ts）が、同じものを使う。
// book3d は別のファイルにまとめるので、ここには @/ の読みこみを書かない。長さは、表紙の絵の px（幅 777・高さ 997。y は下向き）。

const W = 777
const H = 997
/** ほこりの厚みを持つ升目の、1 ますの大きさ */
const CELL = 2
export const DUST_COLUMNS = Math.ceil(W / CELL)
export const DUST_ROWS = Math.ceil(H / CELL)
/** depth の 1 目もりの細かさ。厚み 1（ふだんの積もり方）が、この値になる（指の先に寄せられた山は、もっと厚い） */
export const DUST_UNIT = 100

/** 開かなかった日数と、積もる量。2 日めまでは積もらず、30 日より先は増えない（いちばん多くても、下の絵が見える「うっすら」）。
 *  積もった日からは、かならず目に見える量にする。見えないほこりがあると、指を動かしても回らない、こわれた本に思えてしまう */
const LAID: [days: number, amount: number][] = [[3, 0.6], [7, 0.72], [14, 0.86], [30, 1]]

export function dustAmount(days: number): number {
  if (days < LAID[0][0]) return 0
  const next = LAID.findIndex(([at]) => days < at)
  if (next < 0) return 1
  const [[from, low], [to, high]] = [LAID[next - 1], LAID[next]]
  return low + ((high - low) * (days - from)) / (to - from)
}

/** 傷んだ本に積もる量。もともとくすんだ絵が、すっかりかくれてしまわないように、少しへらす。色を明るめにしてあるので（book3d/dust.ts の GREY_ON_WORN）、
 *  これでも、積もった日から目に見える */
export const dustOnWorn = (amount: number) => (amount > 0 ? 0.2 + 0.5 * amount : 0)

const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value))
const smooth = (from: number, to: number, value: number) => { const k = clamp((value - from) / (to - from)); return k * k * (3 - 2 * k) }

/** いつも同じ並びの乱数（開くたびに、ほこりの模様が変わらないように） */
export function dustDice(seed: number) {
  let s = seed
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
}

/** なめらかなむら（0〜1）。1 目もりごとに、値が入れかわる */
export function mottle(seed: number): (x: number, y: number) => number {
  const random = dustDice(seed)
  const grid = Float32Array.from({ length: 4096 }, random)
  return (x, y) => {
    const x0 = Math.floor(x)
    const y0 = Math.floor(y)
    const fx = x - x0
    const fy = y - y0
    const u = fx * fx * (3 - 2 * fx)
    const v = fy * fy * (3 - 2 * fy)
    const [a, b] = [x0 & 63, (x0 + 1) & 63]
    const [c, d] = [(y0 & 63) * 64, ((y0 + 1) & 63) * 64]
    return (grid[c + a] * (1 - u) + grid[c + b] * u) * (1 - v) + (grid[d + a] * (1 - u) + grid[d + b] * u) * v
  }
}

/** 粒と糸くずの絵。赤＝細かい粒のむら・緑＝糸くず・わたぼこり・大きめの粒・青＝そのうち、明るい色のもの（残りは、暗い色のもの。明るい表紙でも見える）。
 *  目を近づけると、1 つずつ見える。snag は、引っかかりやすさ（0〜1。くぼみと、飾りのきわ） */
export function dustLint(amount: number, snag: (x: number, y: number) => number, seed = 23): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('canvas')
  const random = dustDice(seed)
  const between = (low: number, high: number) => low + (high - low) * random()
  const mark = (strength: number, light: number) => `rgb(0 ${Math.round(strength * 255)} ${Math.round(strength * light * 255)})`
  /** 何か所か見くらべて、いちばん引っかかりやすいところ */
  const catching = (tries: number) => {
    let best = { x: 0, y: 0, hold: -1 }
    for (let i = 0; i < tries; i += 1) {
      const [x, y] = [between(0, W), between(0, H)]
      const hold = snag(x, y) + 0.2 * random()
      if (hold > best.hold) best = { x, y, hold }
    }
    return best
  }
  /** 1 本の糸くず：ゆるく曲がって、長いものは先が巻く */
  const thread = (x: number, y: number, long: number, wide: number, bend: number, colour: string) => {
    let heading = between(0, Math.PI * 2)
    context.strokeStyle = colour
    context.lineWidth = wide
    context.beginPath()
    context.moveTo(x, y)
    for (let step = 0; step < 14; step += 1) {
      heading += (bend / 14) * (1 + (random() - 0.5) * 2.6) + (step > 8 && long > 30 ? bend * 0.3 : 0)
      x += Math.cos(heading) * (long / 14)
      y += Math.sin(heading) * (long / 14)
      context.lineTo(x, y)
    }
    context.stroke()
  }
  context.fillStyle = '#000'
  context.fillRect(0, 0, W, H)
  context.lineCap = 'round'
  for (let i = 0; i < 300 + 800 * amount; i += 1) {
    const crumb = i < 26 * amount
    context.fillStyle = mark(between(0.35, 1), random() < 0.3 ? 0.1 : 1)
    context.beginPath()
    context.ellipse(between(0, W), between(0, H), crumb ? between(1.7, 2.9) : between(0.7, 1.7), crumb ? between(1.1, 2) : between(0.5, 1.2), between(0, 3), 0, Math.PI * 2)
    context.fill()
  }
  for (let i = 0; i < 34 + 86 * amount; i += 1) {
    const { x, y } = catching(3)
    thread(x, y, between(11, 30) * (random() < 0.24 ? 2 : 1), between(1, 1.7), between(-2.2, 2.2), mark(between(0.6, 1), random() < 0.32 ? 0.1 : 1))
  }
  // わたぼこり：細い糸くずが、からまって丸まったもの。飾りのきわに、いくつかだけ
  for (let i = 0; i < Math.round(5 * amount) - 1; i += 1) {
    const { x, y } = catching(40)
    const big = between(7, 13)
    for (let k = 0; k < 26; k += 1) {
      const [turn, far] = [between(0, Math.PI * 2), big * Math.sqrt(random()) * 0.7]
      thread(x + Math.cos(turn) * far, y + Math.sin(turn) * far * 0.8, big * between(1.2, 2.8), between(0.6, 1.1), between(2.5, 6) * (random() < 0.5 ? -1 : 1), mark(between(0.3, 0.7), random() < 0.25 ? 0.2 : 1))
    }
  }
  const sheet = context.getImageData(0, 0, W, H)
  const soft = mottle(seed + 11)
  for (let j = 0; j < H; j += 1) {
    for (let i = 0; i < W; i += 1) sheet.data[(j * W + i) * 4] = 255 * (0.4 * random() + 0.6 * soft(i / 2.3, j / 2.3))
  }
  context.putImageData(sheet, 0, 0)
  return canvas
}

/** まわりとならした高さ（たてよこ 2 回ずつの平均） */
function levelled(source: Float32Array, reach: number): Float32Array {
  let from = source
  for (let pass = 0; pass < 4; pass += 1) {
    const to = new Float32Array(from.length)
    const down = pass % 2 === 1
    const [lines, length, step, stride] = down ? [DUST_COLUMNS, DUST_ROWS, DUST_COLUMNS, 1] : [DUST_ROWS, DUST_COLUMNS, 1, DUST_COLUMNS]
    for (let line = 0; line < lines; line += 1) {
      const at = (i: number) => line * stride + clamp(i, 0, length - 1) * step
      let sum = 0
      for (let i = -reach; i <= reach; i += 1) sum += from[at(i)]
      for (let i = 0; i < length; i += 1) {
        to[at(i)] = sum / (reach * 2 + 1)
        sum += from[at(i + reach + 1)] - from[at(i - reach)]
      }
    }
    from = to
  }
  return from
}

export type DustBed = {
  /** ほこりの厚み（上の行から。DUST_UNIT で割った値） */
  depth: Uint8Array
  /** その場所の、指先ほどの広さに残っているほこり。1＝積もったまま・0＝ぬぐったあと */
  under: (x: number, y: number, radius: number) => number
  /** ぜんたいに残っているほこり（0〜1） */
  left: () => number
  /** なぞりはじめる */
  press: (x: number, y: number, radius: number) => void
  /** そこまで指を動かす。取れたほこりの量（厚み 1 のほこり何 px²ぶんか）を返す */
  stroke: (x: number, y: number, radius: number) => number
  /** いま、指の下でほこりが取れているぐあい（1＝積もったままのところをなぞっている・0＝もうきれい） */
  flow: () => number
  /** 指をはなす。押してきたほこりが、そこに残る（動かさなかった指は、指紋を残す） */
  release: () => void
  /** 糸くずの引っかかりやすさ（0〜1） */
  snag: (x: number, y: number) => number
  /** depth が変わったところ（升目の場所。読むと消える） */
  changed: () => Box | null
}

type Box = { left: number; top: number; right: number; bottom: number }
type Stroke = { x: number; y: number; radius: number; path: number; tx: number; ty: number; /** 指の前に寄せたほこり */ load: number; /** いま取れているほこりの厚み */ flow: number; /** まだ動かしていない */ fresh: boolean }

/** ほこりを積もらせる。relief は表紙の浮き彫りの高さ（px）。くぼみと枠のきわには厚く、盛り上がったところには薄く積もる */
export function layDust(relief: ((x: number, y: number) => number) | null, seed = 7): DustBed {
  const size = DUST_COLUMNS * DUST_ROWS
  const blotch = mottle(seed)
  const speck = mottle(seed + 1)
  const streaks = mottle(seed + 2)
  const lumps = mottle(seed + 3)
  /** いまの厚み・くぼみの深さ（0〜1）・糸くずの引っかかりやすさ（0〜1） */
  const lay = new Float32Array(size)
  const hollow = new Float32Array(size)
  const snagged = new Float32Array(size)
  const height = new Float32Array(size)
  if (relief) for (let j = 0; j < DUST_ROWS; j += 1) for (let i = 0; i < DUST_COLUMNS; i += 1) height[j * DUST_COLUMNS + i] = relief((i + 0.5) * CELL, (j + 0.5) * CELL)
  const close = levelled(height, 4)
  const wide = levelled(height, 15)
  for (let j = 0; j < DUST_ROWS; j += 1) {
    for (let i = 0; i < DUST_COLUMNS; i += 1) {
      const n = j * DUST_COLUMNS + i
      const sunk = 0.6 * clamp((close[n] - height[n]) / 2.6, -1, 1) + 0.4 * clamp((wide[n] - height[n]) / 5, -1, 1)
      const steep = Math.hypot(height[n + (i + 1 < DUST_COLUMNS ? 1 : 0)] - height[n - (i ? 1 : 0)], height[n + (j + 1 < DUST_ROWS ? DUST_COLUMNS : 0)] - height[n - (j ? DUST_COLUMNS : 0)]) / (2 * CELL)
      // 枠や飾りの、すぐ上のへり。風に寄せられたほこりが、吹きだまる
      const foot = clamp((close[Math.min(DUST_ROWS - 1, j + 5) * DUST_COLUMNS + i] - height[n]) / 3.2)
      hollow[n] = clamp(sunk)
      snagged[n] = clamp(0.7 * sunk + 0.6 * foot)
      // 積もりぐあいは、一面に同じではない。厚いところと、下の色が見えるほどうすいところがある
      const patch = smooth(0.2, 0.8, 0.68 * blotch(i / 50, j / 50) + 0.32 * blotch(i / 17 + 9, j / 17))
      lay[n] = clamp((0.68 + (sunk > 0 ? 0.95 : 0.5) * sunk + 0.5 * foot - 0.26 * Math.min(1, steep * 1.1)) * (0.6 + 0.75 * patch) + 0.16 * (speck(i / 4.6, j / 4.6) - 0.5), 0.12, 1.2)
    }
  }
  const full = lay.reduce((sum, value) => sum + value, 0)
  const usual = full / size
  let rest = full

  const depth = new Uint8Array(size)
  const show = (n: number, more = 0) => { depth[n] = Math.min(255, (lay[n] + more) * DUST_UNIT) }
  for (let n = 0; n < size; n += 1) show(n)
  /** はじめに積もっていた厚み */
  const laid = depth.slice()

  // ひと筆のあいだの覚え書き：いつからなぞられているか（指の道のり）・その前の厚み・どれだけ取れたか・わきに寄せられた量
  const since = new Float32Array(size).fill(-1e9)
  const before = new Float32Array(size)
  const taken = new Float32Array(size)
  const heap = new Float32Array(size)
  let road = 0
  let now: Stroke | null = null
  let dirty: Box | null = null
  let front: Box | null = null
  let heaved = true          // 三日月の山が、いまの指の場所に描いてあるか

  const mark = ({ left, top, right, bottom }: Box) => {
    dirty = dirty ? { left: Math.min(dirty.left, left), top: Math.min(dirty.top, top), right: Math.max(dirty.right, right), bottom: Math.max(dirty.bottom, bottom) } : { left, top, right, bottom }
  }
  const within = (left: number, top: number, right: number, bottom: number): Box => ({
    left: clamp(Math.floor(left), 0, DUST_COLUMNS), top: clamp(Math.floor(top), 0, DUST_ROWS), right: clamp(Math.ceil(right), 0, DUST_COLUMNS), bottom: clamp(Math.ceil(bottom), 0, DUST_ROWS),
  })
  /** 指の前に寄せられた、三日月の形の山。目を近づけてぬぐう細い道でも、山のほこりは、ほこりの大きさのまま（3 ますより細くしない）。描いた範囲を返す */
  const mound = ({ x, y, radius: r, tx, ty, load }: Stroke, put: (n: number, more: number) => void): Box | null => {
    if (load < 0.02) return null
    const wide = Math.max(0.15, 3 / r)
    const reach = r * (1 + wide * 3.3)
    // 前の半分だけの広さ
    const [back, over] = [reach * Math.abs(ty), reach * Math.abs(tx)]
    const box = within(x - (tx < 0 ? reach : back), y - (ty < 0 ? reach : over), x + (tx > 0 ? reach : back), y + (ty > 0 ? reach : over))
    const [near, far] = [(r * 0.72) ** 2, reach ** 2]
    for (let j = box.top; j < box.bottom; j += 1) {
      const oy = j + 0.5 - y
      for (let i = box.left; i < box.right; i += 1) {
        const ox = i + 0.5 - x
        const ahead = ox * tx + oy * ty
        if (ahead <= 0) continue
        const square = ox * ox + oy * oy
        if (square < near || square > far) continue
        const off = Math.sqrt(square)
        const face = smooth(0.05, 0.75, ahead / off)
        if (face <= 0) continue
        const side = (oy * tx - ox * ty) / r
        const crest = 1.02 + wide * (0.25 + 0.9 * (lumps(side * 2.1 + 31, 4.5) - 0.5))
        const slope = (off / r - crest) / wide
        if (slope * slope > 6) continue
        const lump = 0.3 + 1.2 * smooth(0.3, 0.75, 0.65 * lumps(side * Math.min(5.2, r / 4) + 7, (off / r) * 6) + 0.35 * speck(i / 1.9, j / 1.9))
        put(j * DUST_COLUMNS + i, load * face * Math.exp(-slope * slope) * lump)
      }
    }
    return box
  }
  /** 三日月の山を、いまの指の前に描く（前のところは消す）。1 コマに 1 回だけ */
  const heave = () => {
    if (heaved) return
    heaved = true
    if (front) {
      for (let j = front.top; j < front.bottom; j += 1) for (let i = front.left; i < front.right; i += 1) show(j * DUST_COLUMNS + i)
      mark(front)
    }
    front = now && mound(now, show)
    if (front) mark(front)
  }
  /** 指がはなれたり、向きを大きく変えたりすると、押してきた山は、そこに残る */
  const leave = (stroke: Stroke) => {
    const box = mound(stroke, (n, more) => { lay[n] += more; rest += more; show(n) })
    if (box) mark(box)
    stroke.load = 0
    heaved = false
  }

  const under = (x: number, y: number, radius: number) => {
    const [cx, cy, r] = [x / CELL, y / CELL, Math.max(1, (radius * 0.72) / CELL)]
    let left = 0
    let first = 0
    for (let j = Math.max(0, Math.floor(cy - r)); j < Math.min(DUST_ROWS, cy + r); j += 1) {
      for (let i = Math.max(0, Math.floor(cx - r)); i < Math.min(DUST_COLUMNS, cx + r); i += 1) {
        // Math.hypot は遅い（指の行く先を見るときは、一度に何十か所も調べる）
        if ((i + 0.5 - cx) ** 2 + (j + 0.5 - cy) ** 2 > r * r) continue
        const n = j * DUST_COLUMNS + i
        left += lay[n]
        first += laid[n]
      }
    }
    return first ? clamp((left * DUST_UNIT) / first) : 0
  }

  const wipe = (stroke: Stroke, x: number, y: number): number => {
    const { x: ax, y: ay, radius: r } = stroke
    const length = Math.hypot(x - ax, y - ay)
    if (length > 0.05) {
      const [toX, toY] = [(x - ax) / length, (y - ay) / length]
      if (toX * stroke.tx + toY * stroke.ty < 0.1) leave(stroke)
      stroke.tx = toX
      stroke.ty = toY
    }
    const { tx, ty } = stroke
    // わきに寄せられた山の太さ（指が細くても、ほこりの大きさより細くはならない）
    const wide = Math.max(0.12, 2.6 / r)
    const reach = r * (1.1 + wide * 3)
    const box = within(Math.min(ax, x) - reach, Math.min(ay, y) - reach, Math.max(ax, x) + reach, Math.max(ay, y) + reach)
    const [core, edge] = [(r * 1.06) ** 2, reach ** 2]
    // わきの山は、前後の一歩と少し重ねる（曲がったところで、とぎれないように）
    const lap = r * 0.4
    let lifted = 0
    let area = 0
    for (let j = box.top; j < box.bottom; j += 1) {
      const py = j + 0.5 - ay
      for (let i = box.left; i < box.right; i += 1) {
        const px = i + 0.5 - ax
        const ahead = px * tx + py * ty
        if (ahead < -lap && !stroke.fresh) continue
        const along = clamp(ahead, 0, length)
        const ox = px - tx * along
        const oy = py - ty * along
        const square = ox * ox + oy * oy
        if (square > edge) continue
        const pressed = square < core
        // 指の真下のうしろ半分は、前の一歩で、もうなぞってある。山が寄るのは、通ったあとの、わきだけ（指の前の山は mound）
        if (pressed ? ahead < 0 && !stroke.fresh : stroke.flow < 0.01 || ahead < -lap || ahead > length + lap) continue
        const n = j * DUST_COLUMNS + i
        const at = stroke.path + along
        // 指がいったんはなれて、もどってきたら、ふたたびなぞったことにする（同じところをこすると、2 度めで残りも取れる）
        if (at - since[n] > r * 3) { since[n] = at; before[n] = lay[n]; taken[n] = 0; heap[n] = 0 }
        const side = (py * tx - px * ty) / r
        if (pressed) {
          area += 1
          if (taken[n] > 0.98) continue
          const off = Math.sqrt(square) / r
          // ふちは少しふぞろいで、指のはしに近いほど、動いた向きの細い筋が残る
          const ragged = off > 0.76 ? 1 - smooth(0.85, 1.02, off + (streaks(at / (r * 0.36), side > 0 ? 3.5 : 11.5) - 0.5) * 0.15) : 1
          const line = smooth(0.52, 0.8, streaks(side * 13 + 40, at / (r * 6) + 20))
          const press = ragged * (1 - line * (0.1 + 0.62 * smooth(0.25, 0.95, off)))
          if (press <= taken[n]) continue
          taken[n] = press
        } else {
          // 指のわきへ、寄せられて残る。切れ切れで、道からの離れぐあいも、大きさも、ふぞろい
          const far = side > 0 ? 21.5 : 33.5
          const crest = 1.06 + wide * (0.6 + 1.5 * (lumps(at / Math.max(7, r * 0.7), far + 7) - 0.5))
          const slope = (Math.sqrt(square) / r - crest) / wide
          if (slope * slope > 6) continue
          const lump = 0.1 + 1.5 * smooth(0.36, 0.8, 0.6 * lumps(at / Math.max(3.4, r * 0.34), far) + 0.4 * speck(i / 1.8, j / 1.8))
          const ridge = stroke.flow * 0.8 * Math.exp(-slope * slope) * lump
          if (ridge <= heap[n]) continue
          heap[n] = ridge
        }
        const next = Math.max(0, (before[n] + heap[n]) * (1 - taken[n] * (0.97 - 0.22 * hollow[n])) - 0.1 * taken[n])
        lifted += lay[n] - next
        lay[n] = next
        show(n)
      }
    }
    mark(box)
    rest -= lifted
    stroke.x = x
    stroke.y = y
    stroke.path += length
    stroke.fresh = false
    road = stroke.path
    // 取れたほこりは、少しずつ指の前にたまり、わきへこぼれていく
    const swept = Math.max(1, length) * r * 2 * usual
    stroke.flow += (clamp(lifted / swept, 0, 1.4) - stroke.flow) * (1 - Math.exp(-length / r))
    stroke.load += (Math.min(1.5, stroke.flow * 1.6) - stroke.load) * (1 - Math.exp(-length / (r * (stroke.flow * 1.6 > stroke.load ? 4 : 9))))
    heaved = false
    return area ? Math.max(0, lifted) * CELL * CELL : 0
  }

  /** 動かさずにはなした指：指紋の形に、ほこりが取れる（みぞのところには残る） */
  const print = ({ x, y, radius: r }: Stroke) => {
    const [wide, tall] = [r * 0.84, r * 1.12]
    const box = within(x - wide * 1.15, y - tall * 1.15, x + wide * 1.15, y + tall * 1.15)
    // 目を近づけて置いた細い指では、すじの数をへらす（升目より細かくしない）
    const ridges = Math.min(7.5, tall / 3.6)
    for (let j = box.top; j < box.bottom; j += 1) {
      for (let i = box.left; i < box.right; i += 1) {
        const [ox, oy] = [(i + 0.5 - x) / wide, (j + 0.5 - y) / tall]
        const inside = 1 - smooth(0.84, 1.06, Math.hypot(ox, oy) + 0.2 * (speck(i / 3, j / 3) - 0.5))
        if (inside <= 0) continue
        // うずは、まん中より少し下。上は山なりに重なり、下は横へ流れる
        const down = oy - 0.16
        const loop = Math.hypot(ox * (down > 0 ? 0.72 : 1), down * (down > 0 ? 1.18 : 0.96)) + 0.07 * (blotch(i / (r * 0.4) + 5, j / (r * 0.4)) - 0.5)
        const groove = smooth(-0.1, 0.8, Math.cos(loop * ridges * Math.PI * 2))
        const n = j * DUST_COLUMNS + i
        const next = lay[n] * (1 - inside * (0.94 - 0.74 * groove))
        rest += next - lay[n]
        lay[n] = next
        show(n)
      }
    }
    mark(box)
  }

  const bed: DustBed = {
    depth,
    under,
    left: () => clamp(rest / full),
    press: (x, y, radius) => { now = { x: x / CELL, y: y / CELL, radius: radius / CELL, path: road + 1e4, tx: 1, ty: 0, load: 0, flow: under(x, y, radius) * 0.8, fresh: true } },
    stroke: (x, y, radius) => {
      if (!now) return 0
      now.radius = radius / CELL
      return wipe(now, x / CELL, y / CELL)
    },
    flow: () => (now ? Math.min(1, now.flow) : 0),
    release: () => {
      if (now?.fresh) print(now)
      else if (now) leave(now)
      now = null
      heave()
    },
    snag: (x, y) => snagged[clamp(Math.floor(y / CELL), 0, DUST_ROWS - 1) * DUST_COLUMNS + clamp(Math.floor(x / CELL), 0, DUST_COLUMNS - 1)],
    changed: () => { heave(); const area = dirty; dirty = null; return area },
  }

  // はじめて指がふれた瞬間に引っかからないように、本の用意をしているあいだに、いちど、なぞる計算をしておく
  // （初めての計算は遅く、力の弱いスマホでは 0.1 秒かかる）。なぞった跡は、すっかりもとにもどす
  const kept = lay.slice()
  bed.press(W * 0.3, H * 0.4, 72)
  for (let k = 1; k <= 12; k += 1) {
    bed.stroke(W * (0.3 + 0.04 * k), H * (0.4 + 0.012 * (k % 3)), 72)
    bed.changed()
  }
  bed.release()
  bed.changed()
  lay.set(kept)
  depth.set(laid)
  since.fill(-1e9)
  rest = full
  road = 0
  return bed
}

// ─── 指と、ほこりのあいだ ───

/** 指のあった場所と、その時刻（ミリ秒） */
export type FingerSpot = { x: number; y: number; at: number }

/** 指の通った道（from から path の順）を、少ない線に直す。まっすぐなところは 1 本にまとめ、曲がりかどと、指の先だけを残す。ほとんど動いていなければ、何もない */
export function straighten(from: FingerSpot, path: FingerSpot[]): FingerSpot[] {
  if (!path.some(({ x, y }) => Math.hypot(x - from.x, y - from.y) > 1.5)) return []
  const to = path[path.length - 1]
  const [dx, dy] = [to.x - from.x, to.y - from.y]
  const square = dx * dx + dy * dy
  let [far, corner] = [1.2, -1]
  path.forEach(({ x, y }, index) => {
    const k = square ? clamp(((x - from.x) * dx + (y - from.y) * dy) / square) : 0
    const off = Math.hypot(x - from.x - dx * k, y - from.y - dy * k)
    if (off > far) [far, corner] = [off, index]
  })
  return corner < 0 ? [to] : [...straighten(from, path.slice(0, corner + 1)), ...straighten(path[corner], path.slice(corner + 1))]
}

/** 1 冊の本の、ほこりの描き方のちがい（立体の本は book3d/dust.ts・軽い本は bookDustSheet.ts）。場所は、表紙の絵の中 */
export type DustCoat = Pick<DustBed, 'under' | 'left' | 'press' | 'release'> & {
  /** なぞる。speed は指の速さ（表紙の絵の px／秒）で、取れたほこりの粒が、そのいきおいで舞う。null なら、粒は飛ばさない。取れているぐあい（flow）を返す */
  stroke: (x: number, y: number, radius: number, speed: { x: number; y: number } | null) => number
  /** 残りをまとめて払う：たたいたところから、seconds のあいだに、ほこりがふわりと離れていく。flying でなければ、そのまま薄れる */
  puff: (x: number, y: number, seconds: number, flying: boolean) => void
  /** 時を進める。描き直すところがあれば true */
  step: (seconds: number) => boolean
}

/** 画面の場所が、表紙の絵のどこにあたるか。on＝表紙の上か・px＝画面の 1px が、そこでは表紙の絵の何 px か。表紙が向こうを向いていたら null */
export type CoverTouch = (x: number, y: number) => { x: number; y: number; on: boolean; px: number } | null

/** 本のほこり。場所は、本を描いている画面の px（左上から）で受けとる。finger は、指の半径 */
export type BookDust = {
  /** そこに残っているほこり。1＝積もったまま・0＝ぬぐったあと。裏やふち・本の外では null */
  under: (x: number, y: number, finger: number) => number | null
  /** なぞりはじめる（ほこりは、まだ取れない） */
  press: (x: number, y: number, finger: number) => void
  /** そこまで指を動かす。seconds は、前に動かしてからの時間。flying なら、取れたほこりの粒が舞い落ちる */
  stroke: (x: number, y: number, finger: number, seconds: number, flying: boolean) => number
  release: () => void
  /** 残りをまとめて払う。at は、たたいたところ（なければ、本のまん中） */
  puff: (seconds: number, flying: boolean, at?: { x: number; y: number }) => void
  /** ぜんたいに残っているほこり（0〜1） */
  left: () => number
  step: (seconds: number) => boolean
}

export function reachDust(coat: DustCoat, touch: CoverTouch): BookDust {
  let last = { x: 0, y: 0 }
  return {
    under: (x, y, finger) => {
      const spot = touch(x, y)
      return spot?.on ? coat.under(spot.x, spot.y, finger * spot.px) : null
    },
    press: (x, y, finger) => {
      const spot = touch(x, y)
      if (!spot) return
      last = spot
      coat.press(spot.x, spot.y, finger * spot.px)
    },
    stroke: (x, y, finger, seconds, flying) => {
      const spot = touch(x, y)
      if (!spot) return 0
      const time = Math.max(0.004, seconds)
      const flow = coat.stroke(spot.x, spot.y, finger * spot.px, flying ? { x: (spot.x - last.x) / time, y: (spot.y - last.y) / time } : null)
      last = spot
      return flow
    },
    release: coat.release,
    puff: (seconds, flying, at) => {
      const spot = at && touch(at.x, at.y)
      coat.puff(spot?.on ? spot.x : W / 2, spot?.on ? spot.y : H / 2, seconds, flying)
    },
    left: coat.left,
    step: coat.step,
  }
}
