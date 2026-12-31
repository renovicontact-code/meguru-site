import { BufferGeometry, Float32BufferAttribute } from 'three'
import { H } from './art'
import type { Field } from './art'

// 立体の学びの書の形。長さは表紙の絵の px。x は右、y は上、z は手前。

export type Point = { x: number; y: number }

/** 板の反り：絵の px の場所で、どれだけ手前へ浮くか */
export type Bend = (x: number, y: number) => number

function build(positions: number[], normals: number[] | null, uvs: number[], index: number[]): BufferGeometry {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  geometry.setIndex(index)
  if (normals) geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  else geometry.computeVertexNormals()
  return geometry
}

/** 横 columns・縦 rows の、点の並びを面でつなぐ */
function weave(columns: number, rows: number, flip = false): number[] {
  const index: number[] = []
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < columns; c += 1) {
      const a = r * (columns + 1) + c
      const b = a + 1
      const d = a + columns + 1
      const e = d + 1
      if (flip) index.push(a, b, d, b, e, d)
      else index.push(a, d, b, b, d, e)
    }
  }
  return index
}

/** 板の外まわり：絵のふち（透けはじめるところ）を、外から中心へたどって拾う。背の側の 2 つの角は、丸く落とす */
export function outline(alpha: Field, width: number, hingeLeft: number, count: number): Point[] {
  const right = width
  const cx = (hingeLeft + right) / 2
  const cy = H / 2
  const hw = (right - hingeLeft) / 2
  const hh = H / 2
  const corner = 17
  const solid = (x: number, y: number) => {
    // 背の側の角
    const dx = hingeLeft + corner - x
    const dy = Math.max(corner + 4 - y, y - (H - corner - 4))
    if (x < hingeLeft) return 0
    if (dx > 0 && dy > 0 && Math.hypot(dx, dy) > corner) return 0
    return alpha.at(x, y)
  }
  const points: Point[] = []
  const round = 2 * (2 * hw + 2 * hh)
  for (let i = 0; i < count; i += 1) {
    // 四角いふちの上に、同じ間隔で置いた点から、中心へ向かう
    let s = (i / count) * round
    let px: number
    let py: number
    if (s < 2 * hw) { px = -hw + s; py = -hh } else if ((s -= 2 * hw) < 2 * hh) { px = hw; py = -hh + s } else if ((s -= 2 * hh) < 2 * hw) { px = hw - s; py = hh } else { s -= 2 * hw; px = -hw; py = hh - s }
    const far = Math.hypot(px, py)
    let k = 1.004
    const step = 0.5 / far
    while (k > 0.8 && solid(cx + px * k, cy + py * k) < 0.5) k -= step
    points.push({ x: cx + px * k, y: cy + py * k })
  }
  // 絵のぎざぎざを、少しならす
  return points.map((p, i) => {
    const a = points[(i + count - 1) % count]
    const b = points[(i + 1) % count]
    return { x: p.x * 0.5 + (a.x + b.x) * 0.25, y: p.y * 0.5 + (a.y + b.y) * 0.25 }
  })
}

export type Board = { face: BufferGeometry; rim: BufferGeometry; inside: BufferGeometry }

/**
 * 表紙（裏表紙）の板。外を向く面は z=0 から手前へ、凹凸の高さだけ本当に盛り上げる。ふちは丸く、厚み thick。
 * 座標は、板の左上を原点にした絵の px（y は上向きに直す）。
 */
export function boardShape(edge: Point[], width: number, height: Field, colour: (x: number, y: number) => [number, number, number], thick: number, rings: number, bend?: Bend): Board {
  const lifted = (x: number, y: number) => (bend ? bend(x, y) : 0)
  const slope = (x: number, y: number) => {
    if (!bend) return [0, 0, 1]
    const dx = (bend(x + 1, y) - bend(x - 1, y)) / 2
    const dy = (bend(x, y + 1) - bend(x, y - 1)) / 2
    const n = Math.hypot(dx, dy, 1)
    return [-dx / n, dy / n, 1 / n]
  }
  const count = edge.length
  const cx = edge.reduce((sum, p) => sum + p.x, 0) / count
  const cy = edge.reduce((sum, p) => sum + p.y, 0) / count
  const uv = (x: number, y: number) => [x / width, 1 - y / H]
  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const index: number[] = []
  // 中心から外へ、輪を広げる（ふちに近いほど細かく）
  for (let r = 0; r <= rings; r += 1) {
    const k = 1 - (1 - r / rings) ** 1.12
    for (let i = 0; i < count; i += 1) {
      const x = cx + (edge[i].x - cx) * k
      const y = cy + (edge[i].y - cy) * k
      positions.push(x, H - y, height.at(x, y) + lifted(x, y))
      normals.push(...slope(x, y))
      uvs.push(...uv(x, y))
    }
  }
  for (let r = 0; r < rings; r += 1) {
    for (let i = 0; i < count; i += 1) {
      const a = r * count + i
      const b = r * count + (i + 1) % count
      index.push(a, a + count, b, b, a + count, b + count)
    }
  }
  const face = build(positions, normals, uvs, flipped(index))

  // 丸いふち。色は、すぐ内側の枠の色を、ふちにそってならしたもの
  const reach = Math.round(count / 90)
  const near = edge.map((p) => colour(p.x + (cx - p.x) * 0.02, p.y + (cy - p.y) * 0.02))
  const tint = near.map((_, i) => [0, 1, 2].map((c) => {
    let sum = 0
    for (let j = -reach; j <= reach; j += 1) sum += near[(i + j + count) % count][c]
    return (sum / (reach * 2 + 1)) ** 2.2
  }))
  const tints: number[] = []
  const steps = 8
  const out = Math.min(5, thick * 0.3)
  const side: { p: number[]; n: number[]; u: number[]; i: number[] } = { p: [], n: [], u: [], i: [] }
  for (let s = 0; s <= steps; s += 1) {
    const t = (Math.PI * s) / steps
    for (let i = 0; i <= count; i += 1) {
      const p = edge[i % count]
      const a = edge[(i + count - 1) % count]
      const b = edge[(i + 1) % count]
      const length = Math.hypot(b.x - a.x, b.y - a.y) || 1
      const nx = (b.y - a.y) / length
      const ny = -(b.x - a.x) / length
      const lift = s === 0 ? height.at(p.x, p.y) : 0
      side.p.push(p.x + nx * out * Math.sin(t), H - (p.y + ny * out * Math.sin(t)), lift + lifted(p.x, p.y) - (thick * (1 - Math.cos(t))) / 2)
      side.n.push(nx * Math.sin(t), -ny * Math.sin(t), Math.cos(t))
      side.u.push(...uv(p.x, p.y))
      tints.push(...tint[i % count])
    }
  }
  side.i.push(...weave(count, steps, true))
  const rim = build(side.p, side.n, side.u, side.i)
  rim.setAttribute('color', new Float32BufferAttribute(tints, 3))

  // 内側の面
  const back: { p: number[]; n: number[]; u: number[]; i: number[] } = { p: [cx, H - cy, lifted(cx, cy) - thick], n: [0, 0, -1], u: [0.5, 0.5], i: [] }
  edge.forEach((p, i) => {
    back.p.push(p.x, H - p.y, lifted(p.x, p.y) - thick)
    back.n.push(0, 0, -1)
    back.u.push(...uv(p.x, p.y))
    back.i.push(0, 1 + i, 1 + (i + 1) % count)
  })
  return { face, rim, inside: build(back.p, back.n, back.u, back.i) }
}

function flipped(index: number[]): number[] {
  for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]]
  return index
}

/** 背の断面の寸法：表紙から続く平らなところの幅（strip）・丸みの奥行き（bulge）・厚みの半分（half） */
export type Ridge = { strip: number; bulge: number; half: number }

/** 背の断面：表のとじ目から平らに出て、半分の楕円で回り、裏のとじ目へもどる。at は、その線の上を 0〜1 で同じ長さずつ進む */
export function ridgeCurve({ strip, bulge, half }: Ridge): { length: number; at: (k: number) => { x: number; z: number; nx: number; nz: number } } {
  const samples = 720
  const lengths = [0]
  const on = (t: number) => ({ x: -strip - bulge * Math.sin(t), z: half * Math.cos(t) })
  for (let i = 1; i <= samples; i += 1) {
    const a = on((Math.PI * (i - 1)) / samples)
    const b = on((Math.PI * i) / samples)
    lengths.push(lengths[i - 1] + Math.hypot(a.x - b.x, a.z - b.z))
  }
  const round = lengths[samples]
  const length = round + strip * 2
  return {
    length,
    at: (k) => {
      const goal = k * length
      if (goal < strip) return { x: -goal, z: half, nx: 0, nz: 1 }
      if (goal > length - strip) return { x: goal - length, z: -half, nx: 0, nz: -1 }
      let i = 1
      while (i < samples && lengths[i] < goal - strip) i += 1
      const t = (Math.PI * (i - 1 + (goal - strip - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1))) / samples
      const nx = -Math.sin(t) / bulge
      const nz = Math.cos(t) / half
      const n = Math.hypot(nx, nz)
      return { ...on(t), nx: nx / n, nz: nz / n }
    },
  }
}

/**
 * 背：表のとじ目から裏のとじ目まで、ひと続きの革。帯は本当に盛り上がり（rise 倍）、上下のはしは丸めて内側へ折り返す。
 * 絵は、背の線にそって同じ長さずつ貼る（横につぶれない。絵の幅 skinWidth は、線の長さに合わせて組み立ててある：ridge.ts）
 */
export function spineShape(ridge: Ridge, height: Field, skinWidth: number, rise: number, chip?: (k: number, end: 0 | 1) => number): { shell: BufferGeometry; lining: BufferGeometry } {
  const across = 72
  const along = 420
  const curve = ridgeCurve(ridge)
  // 0＝表側・1＝裏側。絵は背の正面から見た向きなので、表側が絵の右
  const columns = Array.from({ length: across + 1 }, (_, c) => ({ k: c / across, ...curve.at(c / across) }))
  const p: number[] = []
  const n: number[] = []
  const u: number[] = []
  const top = 5
  const bevel = 7 * Math.min(1, 0.4 + 0.6 * rise)
  for (let r = 0; r <= along; r += 1) {
    for (const column of columns) {
      // 傷んだ背は、上下のはしがちぎれて短い
      const head = top + (chip ? chip(column.k, 0) : 0)
      const foot = H - top - (chip ? chip(column.k, 1) : 0)
      const y = head + ((foot - head) * r) / along
      // 上下のはしは、丸く落ちる
      const edge = Math.min(y - head, foot - y)
      const fall = edge < bevel ? bevel - Math.sqrt(Math.max(0, bevel ** 2 - (bevel - edge) ** 2)) : 0
      const seam = Math.min(1, (column.k * curve.length) / 9.2, ((1 - column.k) * curve.length) / 9.2)
      const lift = height.at((1 - column.k) * skinWidth, y) * rise * seam - fall * Math.min(1, rise * 1.4)
      p.push(column.x + column.nx * lift, H - y, column.z + column.nz * lift)
      n.push(column.nx, 0, column.nz)
      u.push(1 - column.k, 1 - y / H)
    }
  }
  const shell = build(p, n, u, weave(across, along, true))
  // 内側（天と地から少しだけ見える、背の裏）
  const lp: number[] = []
  const ln: number[] = []
  const lu: number[] = []
  for (const [y, deep] of [[top, 1.1], [top + 1, 5.2], [top + 8, 7.4], [H / 2, 7.4], [H - top - 8, 7.4], [H - top - 1, 5.2], [H - top, 1.1]]) {
    for (const column of columns) {
      lp.push(column.x - column.nx * deep * rise, H - y, column.z - column.nz * deep * rise)
      ln.push(-column.nx, 0, -column.nz)
      lu.push(1 - column.k, y < 40 || y > H - 40 ? 0.965 : 0.5)
    }
  }
  return { shell, lining: build(lp, ln, lu, weave(across, 6)) }
}

export type Block = { fore: BufferGeometry; top: BufferGeometry; bottom: BufferGeometry; back: BufferGeometry; bandTop: BufferGeometry | null; bandBottom: BufferGeometry | null }

/** 束の中の、紙 1 枚の場所（0＝表紙側・1＝裏表紙側）。lead は、小口がそろわないぶん（px） */
export type Sheet = { from: number; to: number; lead: number }

/** 紙どうしのすきまを、本当の溝にするのは、この枚数まで（もっと多い本では、溝が画面の 1px より細くなって、絵のほうがなめらかに見える） */
const GROOVED = 10
/** 紙の詰まりぐあい。24 枚までは 0（ゆるく重なって、1 本ずつ見分けやすい）、64 枚からは 1（ぴたりと詰まった束） */
const packed = (count: number) => Math.min(1, Math.max(0, (count - 24) / 40))
/** 束の両はしにある、色のない見返しの紙の幅（束の厚みを 1 として）。獲得したページではないので、線は引かない。数枚の冊子には、まだない */
export const flyleaf = (count: number) => 0.07 * packed(count)

/**
 * 束の紙を、1 枚ずつ並べる。1 枚が、獲得した学びのページ 1 枚（小口の線を数えると、自分のページの数になる）。depth は束の厚み（px）。
 * 数枚のうちは、紙どうしがはなれて見える。手に取った向きで表紙のふちに隠れないように、表紙側のすきまを広くとる。
 */
export function stackSheets(count: number, depth: number): Sheet[] {
  const random = dice(11)
  const tight = packed(count)
  const blank = flyleaf(count)
  const body = Math.min(4.8, (depth / Math.max(1, count)) * (0.6 + 0.18 * tight))
  const space = Math.max(0, depth - count * body) / (count + 1.4)
  const uneven = () => 1 + (random() - 0.5) * (0.14 + 0.2 * tight)
  // 紙とすきまの幅を順に決めて、合わせて 1 になるように縮める
  const steps = Array.from({ length: count }, (_, i) => ({ gap: space * (i ? uneven() : 1.7 - 1.2 * tight), wide: body * uneven() }))
  const total = steps.reduce((sum, step) => sum + step.gap + step.wide, space * 0.7 * (1 - tight))
  const place = (at: number) => blank + (at / total) * (1 - blank * 2)
  let at = 0
  return steps.map(({ gap, wide }) => {
    const from = at + gap
    at = from + wide
    return { from: place(from), to: place(at), lead: (random() - 0.5) * 2.4 }
  })
}

/** いつも同じ並びの乱数（開くたびに紙の並びが変わらないように） */
export function dice(seed: number) {
  let s = seed
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
}

/** 束を厚みの向きに切る場所。v＝束の中の場所・sink＝すきまの奥へ引っこむ px */
function slicesOf(sheets: Sheet[], half: number): { v: number; sink: number; lead: number }[] {
  if (!sheets.length || sheets.length > GROOVED) return Array.from({ length: 41 }, (_, i) => ({ v: (1 - Math.cos((Math.PI * i) / 40)) / 2, sink: 0, lead: 0 }))
  const cuts = [{ v: 0, sink: 5, lead: 0 }]
  for (const { from, to, lead } of sheets) {
    const soft = Math.min(0.5 / half, (to - from) * 0.24)      // 紙のふちの、ごく小さな丸み（両はし 1px まで）
    const lip = soft * half
    cuts.push({ v: from, sink: 5, lead }, { v: from, sink: lip, lead }, { v: from + soft, sink: 0, lead }, { v: to - soft, sink: 0, lead }, { v: to, sink: lip, lead }, { v: to, sink: 5, lead })
  }
  return [...cuts, { v: 1, sink: 5, lead: 0 }]
}

/** ページの束：背の側は背の断面にそって丸く、小口はゆるくくぼむ。x は背の境（HINGE）を 0 とする。紙が数枚なら、1 枚ずつ分かれた形にする */
export function blockShape({ strip, bulge, half }: Ridge, right: number, hollow: number, inset: number, wear: number, sheets: Sheet[]): Block {
  // 傷んだ本：湿気をすったページが波うち（wave）、小口に向かってふくらむ（swell）
  const amount = [0, 3.2, 8.5][wear]
  const puff = PAGE_SWELL[wear]
  const wave = (y: number, z: number) => amount * (0.62 * Math.sin(y * 0.0105 + z * 0.045 + 1.1) + 0.38 * Math.sin(y * 0.027 - z * 0.12) + 0.3 * Math.sin(z * 0.41 + 2))
  const swell = (x: number, z: number) => -half + (z + half) * (1 + puff * Math.max(0, x / right) ** 1.4)
  const wide = 24
  const spineX = (z: number) => -strip - bulge * Math.sqrt(Math.max(0, 1 - (z / half) ** 2))
  const foreX = (z: number) => right - hollow * (1 - (z / half) ** 2)
  const slope = (z: number) => (2 * hollow * z) / half ** 2
  const yTop = H - inset
  const yBottom = inset
  // 束の厚みの向き：0＝表側・1＝裏側
  const cuts = slicesOf(sheets, half).map((cut) => ({ ...cut, z: half - cut.v * 2 * half }))
  const deep = cuts.length - 1
  const smooth = !wear && (!sheets.length || sheets.length > GROOVED)
  const fore: { p: number[]; n: number[]; u: number[] } = { p: [], n: [], u: [] }
  const tall = wear ? 72 : 1
  for (let r = 0; r <= tall; r += 1) {
    const y = yTop + ((yBottom - yTop) * r) / tall
    for (const { v, z, sink, lead } of cuts) {
      const n = Math.hypot(1, slope(z))
      fore.p.push(foreX(z) + wave(y, z) + lead - sink, y, swell(right, z))
      fore.n.push(1 / n, 0, -slope(z) / n)
      fore.u.push(v, y / H)
    }
  }
  const flat = (y: number, up: number) => {
    const p: number[] = []
    const n: number[] = []
    const u: number[] = []
    for (const { v, z, sink, lead } of cuts) {
      for (let c = 0; c <= wide; c += 1) {
        const x = spineX(z) + ((foreX(z) + wave(y, z) + lead - sink - spineX(z)) * c) / wide
        // 傷んだ本の天と地は、紙ごとに高さがそろわない
        const uneven = amount ? up * amount * 0.34 * Math.sin(z * 0.33 + x * 0.006) * Math.min(1, Math.max(0, x / 90)) : 0
        p.push(x, y + uneven - up * (sink - lead * 0.6), swell(x, z))
        n.push(0, up, 0)
        u.push(v, x / H + 0.1)
      }
    }
    return build(p, smooth || wear ? n : null, u, weave(wide, deep, up > 0))
  }
  // いちばん後ろのページ（奥付）。裏から見るので、絵の左右は逆に置く
  const back = build(
    [0, yTop, -half - 0.4, right, yTop, -half - 0.4, 0, yBottom, -half - 0.4, right, yBottom, -half - 0.4],
    [0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1],
    [1, 1, 0, 1, 1, 0, 0, 0],
    [0, 1, 2, 1, 3, 2],
  )
  // 花布（はなぎれ）：束の背の上下に付く、しま模様の細い布。束が薄いほど細く、紙数枚の冊子には付けない
  const radius = Math.min(5.5, half * 0.22)
  const band = (y: number, up: number) => {
    const p: number[] = []
    const n: number[] = []
    const u: number[] = []
    const around = 8
    const steps = 60
    const stripes = Math.max(3, Math.round((half + bulge) * 0.11))      // しまの幅は、どの厚みでも同じくらい
    for (let i = 0; i <= steps; i += 1) {
      const t = (Math.PI * i) / steps
      const cx = -strip - (bulge - 1) * Math.sin(t)
      const cz = (half - 1) * Math.cos(t)
      const ox = -Math.sin(t)
      const oz = Math.cos(t)
      for (let c = 0; c <= around; c += 1) {
        const a = (2 * Math.PI * c) / around
        p.push(cx + ox * radius * Math.cos(a), y + up * radius * 0.27 + radius * Math.sin(a), cz + oz * radius * Math.cos(a))
        n.push(ox * Math.cos(a), Math.sin(a), oz * Math.cos(a))
        u.push((i / steps) * stripes, c / around)
      }
    }
    return build(p, n, u, weave(around, steps, true))
  }
  const cloth = radius > 1.8      // およそ 3 ページから
  return { fore: build(fore.p, smooth ? fore.n : null, fore.u, weave(deep, tall)), top: flat(yTop, 1), bottom: flat(yBottom, -1), back, bandTop: cloth ? band(yTop, 1) : null, bandBottom: cloth ? band(yBottom, -1) : null }
}

/** ページの束が、小口でどれだけふくらむか（傷みの段階ごと） */
export const PAGE_SWELL = [0, 0.09, 0.24]

/** 束からはみ出したページ：少しずつ反って、先がめくれる。原点は、とじ目の下のはし */
export function looseSheet(width: number, height: number, curl: number, seed: number): BufferGeometry {
  const across = 22
  const down = 26
  const p: number[] = []
  const u: number[] = []
  for (let r = 0; r <= down; r += 1) {
    for (let c = 0; c <= across; c += 1) {
      const kx = c / across
      const ky = r / down
      const tip = Math.max(0, (kx - 0.8) / 0.2)
      const corner = Math.max(0, kx + (seed % 2 ? 1 - ky : ky) - 1.62) / 0.38
      p.push(kx * width - tip ** 2 * Math.abs(curl) * 0.16, ky * height, tip ** 2 * curl * (0.55 + 0.45 * Math.sin(ky * 5 + seed)) + corner ** 2 * curl * 1.7)
      u.push(kx, ky)
    }
  }
  return build(p, null, u, weave(across, down, true))
}

/** ほつれた糸：垂れて、先がはねる */
export function threadShape(length: number, lean: number, seed: number): BufferGeometry {
  const steps = 26
  const around = 5
  const radius = 0.95
  const p: number[] = []
  const u: number[] = []
  for (let i = 0; i <= steps; i += 1) {
    const k = i / steps
    const x = lean * k ** 1.6 + 5 * Math.sin(k * 7 + seed) * k
    const z = 4 * Math.sin(k * 5 + seed * 2.3) * k
    const y = -length * k + (k > 0.75 ? (k - 0.75) ** 2 * length * 2.6 : 0)
    for (let c = 0; c <= around; c += 1) {
      const a = (2 * Math.PI * c) / around
      const r = radius * (1 - 0.55 * k)
      p.push(x + Math.cos(a) * r, y, z + Math.sin(a) * r)
      u.push(c / around, k)
    }
  }
  return build(p, null, u, weave(around, steps, true))
}

/** しおりの紐：束の下から、少しだけ垂れる */
export function ribbonShape(width: number, length: number, frayed = 0): BufferGeometry {
  const rows = 14
  const p: number[] = []
  const u: number[] = []
  for (let r = 0; r <= rows; r += 1) {
    const k = r / rows
    for (let c = 0; c <= 2; c += 1) {
      const x = (c / 2 - 0.5) * width
      // 先は、つばめの尾の形に切る
      const notch = r === rows ? (c === 1 ? -width * 0.34 : 0) + frayed * [9, -7, 3][c] : 0
      p.push(x + 5 * Math.sin(k * 2.6), -k * length - notch, 6 * Math.sin(k * 3.4) + (c - 1) * 1.6 * Math.sin(k * 2.2))
      u.push(c / 2, 1 - k)
    }
  }
  return build(p, null, u, weave(2, rows))
}
