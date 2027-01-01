import { BufferAttribute, BufferGeometry, Float32BufferAttribute } from 'three'
import { H } from './art'
import type { Field, Rest } from './art'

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

/** 板の外まわりの点。上（左→右）nx 点・右（上→下）ny 点・下（右→左）nx 点・左（下→上）ny 点の順に、ぐるりと並ぶ */
export type Edge = { points: Point[]; nx: number; ny: number; left: number; right: number }

/** 板の外まわり：絵のふち（透けはじめるところ）を、外から中心へたどって拾う。背の側（left か right）の 2 つの角は、丸く落とす。tall は、縦の点の数 */
export function outline(alpha: Field, left: number, right: number, spine: 'left' | 'right', tall: number): Edge {
  const cx = (left + right) / 2
  const cy = H / 2
  const hw = (right - left) / 2
  const hh = H / 2
  const nx = Math.round((tall * hw) / hh)
  const ny = tall
  const count = 2 * (nx + ny)
  const corner = 17
  const solid = (x: number, y: number) => {
    // 背の側の角
    const inward = spine === 'left' ? x - left : right - x
    const dx = corner - inward
    const dy = Math.max(corner + 4 - y, y - (H - corner - 4))
    if (inward < 0) return 0
    if (dx > 0 && dy > 0 && Math.hypot(dx, dy) > corner) return 0
    return alpha.at(x, y)
  }
  const points = Array.from({ length: count }, (_, i): Point => {
    // 四角いふちの上に、同じ間隔で置いた点から、中心へ向かう
    const [px, py] = i < nx ? [-hw + (2 * hw * i) / nx, -hh]
      : i < nx + ny ? [hw, -hh + (2 * hh * (i - nx)) / ny]
        : i < 2 * nx + ny ? [hw - (2 * hw * (i - nx - ny)) / nx, hh]
          : [-hw, hh - (2 * hh * (i - 2 * nx - ny)) / ny]
    const step = 0.5 / Math.hypot(px, py)
    let k = 1.004
    while (k > 0.8 && solid(cx + px * k, cy + py * k) < 0.5) k -= step
    return { x: cx + px * k, y: cy + py * k }
  })
  // 絵のぎざぎざを、少しならす
  const calm = (from: Point[]) => from.map((p, i) => {
    const a = from[(i + count - 1) % count]
    const b = from[(i + 1) % count]
    return { x: p.x * 0.5 + (a.x + b.x) * 0.25, y: p.y * 0.5 + (a.y + b.y) * 0.25 }
  })
  return { points: calm(calm(points)), nx, ny, left, right }
}

export type Board = { face: BufferGeometry; rim: BufferGeometry; inside: BufferGeometry }

/**
 * 表紙（裏表紙）の板。外を向く面は z=0 から手前へ、凹凸の高さだけ本当に盛り上げる。ふちは丸く、厚み thick。
 * 座標は、板の左上を原点にした絵の px（y は上向きに直す）。
 * 面は、どこも同じ細かさの升目にする：中心から広がる輪では、紋章のふちが輪とななめに交わって、くしの歯のようにほつれて見えた。
 */
export async function boardShape(edge: Edge, width: number, height: Field, colour: (x: number, y: number) => [number, number, number], thick: number, bend?: Bend, rest?: Rest): Promise<Board> {
  const { points, nx, ny, left, right } = edge
  const count = points.length
  const lifted = (x: number, y: number) => (bend ? bend(x, y) : 0)
  const cx = (left + right) / 2
  const cy = H / 2
  const hw = (right - left) / 2
  const hh = H / 2
  const columns = nx + 1
  const total = columns * (ny + 1)
  const positions = new Float32Array(total * 3)
  const normals = new Float32Array(total * 3)
  const uvs = new Float32Array(total * 2)
  // ふちから 2 割までの升目は、絵のふちの形へ、少しずつ寄せる
  const near = 0.8
  // 四角いふちの上の場所（点の番号。端数つき）から、絵のふちまでのずれ
  const offX = new Float32Array(count)
  const offY = new Float32Array(count)
  for (let i = 0; i < count; i += 1) {
    offX[i] = points[i].x - (i < nx ? left + (2 * hw * i) / nx : i < nx + ny ? right : i < 2 * nx + ny ? right - (2 * hw * (i - nx - ny)) / nx : left)
    offY[i] = points[i].y - (i < nx ? 0 : i < nx + ny ? (H * (i - nx)) / ny : i < 2 * nx + ny ? H : H - (H * (i - 2 * nx - ny)) / ny)
  }
  for (let r = 0, i = 0; r <= ny; r += 1) {
    if (rest && r % 80 === 0) await rest()
    const b = (2 * r) / ny - 1
    for (let c = 0; c <= nx; c += 1, i += 1) {
      const a = (2 * c) / nx - 1
      const far = Math.max(Math.abs(a), Math.abs(b))
      let x = cx + a * hw
      let y = cy + b * hh
      if (far > near) {
        const u = (a / far + 1) / 2
        const v = (b / far + 1) / 2
        const at = Math.abs(b) >= Math.abs(a) ? (b < 0 ? u * nx : nx + ny + (1 - u) * nx) : a > 0 ? nx + v * ny : 2 * nx + ny + (1 - v) * ny
        const from = Math.floor(at + 1e-4)
        const part = Math.max(0, at - from)
        const p = from % count
        const q = (from + 1) % count
        const pull = (far - near) / (1 - near)
        x += (offX[p] * (1 - part) + offX[q] * part) * pull
        y += (offY[p] * (1 - part) + offY[q] * part) * pull
      }
      positions[i * 3] = x
      positions[i * 3 + 1] = H - y
      positions[i * 3 + 2] = height.at(x, y) + lifted(x, y)
      uvs[i * 2] = x / width
      uvs[i * 2 + 1] = 1 - y / H
      if (bend) {
        const dx = (bend(x + 1, y) - bend(x - 1, y)) / 2
        const dy = (bend(x, y + 1) - bend(x, y - 1)) / 2
        const n = Math.hypot(dx, dy, 1)
        normals[i * 3] = -dx / n
        normals[i * 3 + 1] = dy / n
        normals[i * 3 + 2] = 1 / n
      } else normals[i * 3 + 2] = 1
    }
  }
  if (rest) await rest()
  const index = new Uint32Array(nx * ny * 6)
  for (let r = 0, i = 0; r < ny; r += 1) {
    for (let c = 0; c < nx; c += 1, i += 6) {
      const a = r * columns + c
      const b = a + 1
      const d = a + columns
      const e = d + 1
      // 升目は、高さの近い 2 つの角をむすんで折る。盛り上がりのふちに折り目がそって、ななめのふちも、ぎざぎざにならない
      const along = Math.abs(positions[a * 3 + 2] - positions[e * 3 + 2]) < Math.abs(positions[b * 3 + 2] - positions[d * 3 + 2])
      index[i] = a
      index[i + 1] = d
      index[i + 2] = along ? e : b
      index[i + 3] = along ? a : b
      index[i + 4] = along ? e : d
      index[i + 5] = along ? b : e
    }
  }
  const face = plate(positions, normals, uvs, index)

  if (rest) await rest()

  // 丸いふち。色は、枠のいちばん外の濃い金（もう少し内側は、描かれたつやで白かったり、革の色だったりする）を、ふちにそってならしたもの
  const reach = Math.round(count / 90)
  const outward = points.map((_, i): Point => {
    const a = points[(i + count - 1) % count]
    const b = points[(i + 1) % count]
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1
    return { x: (b.y - a.y) / length, y: -(b.x - a.x) / length }
  })
  const beside = points.map((p, i) => [1.6, 2.6, 3.6].map((deep) => colour(p.x - outward[i].x * deep, p.y - outward[i].y * deep)))
  const steps = 8
  const row = count + 1
  const place = new Float32Array(row * (steps + 1) * 3)
  const facing = new Float32Array(row * (steps + 1) * 3)
  const spots = new Float32Array(row * (steps + 1) * 2)
  const tints = new Float32Array(row * (steps + 1) * 3)
  const out = Math.min(5, thick * 0.3)
  for (let i = 0; i < row; i += 1) {
    const p = points[i % count]
    const { x: nx2, y: ny2 } = outward[i % count]
    const base = lifted(p.x, p.y)
    const top = height.at(p.x, p.y)
    const tint = [0, 1, 2].map((c) => {
      let sum = 0
      for (let j = -reach; j <= reach; j += 1) for (const seen of beside[(i + j + count) % count]) sum += seen[c]
      return (sum / (reach * 2 + 1) / 3) ** 2.2
    })
    for (let s = 0; s <= steps; s += 1) {
      const t = (Math.PI * s) / steps
      const k = s * row + i
      place[k * 3] = p.x + nx2 * out * Math.sin(t)
      place[k * 3 + 1] = H - (p.y + ny2 * out * Math.sin(t))
      place[k * 3 + 2] = base + (top - thick) / 2 + ((top + thick) / 2) * Math.cos(t)
      facing[k * 3] = nx2 * Math.sin(t)
      facing[k * 3 + 1] = -ny2 * Math.sin(t)
      facing[k * 3 + 2] = Math.cos(t)
      spots[k * 2] = p.x / width
      spots[k * 2 + 1] = 1 - p.y / H
      tints.set(tint, k * 3)
    }
  }
  const rim = plate(place, facing, spots, new Uint32Array(weave(count, steps, true)))
  rim.setAttribute('color', new BufferAttribute(tints, 3))

  // 内側の面
  const back: { p: number[]; n: number[]; u: number[]; i: number[] } = { p: [cx, H - cy, lifted(cx, cy) - thick], n: [0, 0, -1], u: [0.5, 0.5], i: [] }
  points.forEach((p, i) => {
    back.p.push(p.x, H - p.y, lifted(p.x, p.y) - thick)
    back.n.push(0, 0, -1)
    back.u.push(p.x / width, 1 - p.y / H)
    back.i.push(0, 1 + i, 1 + (i + 1) % count)
  })
  return { face, rim, inside: build(back.p, back.n, back.u, back.i) }
}

/** 数の並び（型つき）から、そのまま形を作る */
function plate(positions: Float32Array, normals: Float32Array, uvs: Float32Array, index: Uint32Array): BufferGeometry {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2))
  geometry.setAttribute('normal', new BufferAttribute(normals, 3))
  geometry.setIndex(new BufferAttribute(index, 1))
  return geometry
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
  // 内側（天と地のすきまから少しだけ見える、背の裏）。絵は貼らない（外の鱗や帯が、裏にも写って見えてしまう）
  const lp: number[] = []
  const ln: number[] = []
  const lu: number[] = []
  for (const [y, deep] of [[top, 1.1], [top + 1, 5.2], [top + 8, 7.4], [H / 2, 7.4], [H - top - 8, 7.4], [H - top - 1, 5.2], [H - top, 1.1]]) {
    for (const column of columns) {
      lp.push(column.x - column.nx * deep * rise, H - y, column.z - column.nz * deep * rise)
      ln.push(-column.nx, 0, -column.nz)
      lu.push(column.k, 1 - y / H)
    }
  }
  return { shell, lining: build(lp, ln, lu, weave(across, 6)) }
}

export type Block = { fore: BufferGeometry; top: BufferGeometry; bottom: BufferGeometry; front: BufferGeometry; back: BufferGeometry; bandTop: BufferGeometry | null; bandBottom: BufferGeometry | null }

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
  // いちばん上の紙。表紙が浮いたすきまから、束の中がからっぽに見えないように、ふたをする（絵は、とじ目が左はし）
  const face = { p: [] as number[], u: [] as number[] }
  const upper = sheets.length && sheets.length <= GROOVED ? half * (1 - 2 * sheets[0].from) : half
  const [high, broad] = wear ? [tall, wide] : [1, 1]
  for (let r = 0; r <= high; r += 1) {
    const y = yTop - amount * 0.34 + ((yBottom - yTop + amount * 0.68) * r) / high
    for (let c = 0; c <= broad; c += 1) {
      const x = -strip + ((foreX(upper) + wave(y, upper) - 0.4 + strip) * c) / broad
      face.p.push(x, y, swell(x, upper) + 0.2)
      face.u.push(Math.max(0, x / right), y / H)
    }
  }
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
  return { fore: build(fore.p, smooth ? fore.n : null, fore.u, weave(deep, tall)), top: flat(yTop, 1), bottom: flat(yBottom, -1), front: build(face.p, null, face.u, weave(broad, high)), back, bandTop: cloth ? band(yTop, 1) : null, bandBottom: cloth ? band(yBottom, -1) : null }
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
