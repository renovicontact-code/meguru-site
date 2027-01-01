import { H, HINGE } from './art'
import { atHeight, atLine, boardEdge, BORDER, BOX, BROW, COLUMNS, farness, lineAt, pageStack, ROWS, seen, SPINE_TAIL } from './open-shape'
import type { Stack } from './open-shape'
import type { Bend } from './shape'

// ひらいていく本の中身の形：板の内側・左右のページの束・めくれる紙。数の並びだけを作る（three.js は使わない）。
// 点は、3 つの形を混ぜて置く：とじた束（いつもの立体の本と同じ）→ ひらいた束（のどから立ち上がって、小口へ落ちる）→ 絵のとおり（settle＝1）。

const RAD = Math.PI / 180
const clamp = (v: number) => Math.min(1, Math.max(0, v))
const ease = (v: number) => { const k = clamp(v); return k * k * (3 - 2 * k) }
const span = (from: number, to: number, v: number) => clamp((v - from) / (to - from))

/** その本の寸法（表紙の絵の px） */
export type Build = {
  /** 本の厚み・板の厚み */
  deep: number
  board: number
  /** とじたページの束：厚みの半分・小口までの長さ・小口のくぼみ・天地の引っこみ・背の平らなところと丸み */
  half: number
  right: number
  hollow: number
  inset: number
  strip: number
  bulge: number
  /** 傷んだ本：束の、小口へのふくらみと波・表紙が浮く角度（度） */
  puff: number
  wave: number
  lift: number
  /** 傷んだ板の反り（表紙の絵の px の場所で、どれだけ外へ） */
  bow?: { front: Bend; back: Bend }
}

/** 格子 1 枚：はじめの点の番号・横と縦のますの数・裏返しか */
export type Grid = { start: number; wide: number; tall: number; flip: boolean }

const LAYERS = 10                                  // 束の厚みの向き
const ACROSS = [-0.015, 0, 0.025, 0.05, 0.075, 0.1, 0.13, 0.165, 0.2, 0.3, 0.42, 0.54, 0.66, 0.77, 0.86, 0.93, 0.97, 1]      // 板：のど→小口（のどの先は、向かいの板の下へ、少し重ねる。絵のとおりの姿では、重ねない）
const UP = [0, 0.0135, 0.0165, 0.06, 0.12, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.88, 0.94, 0.97, 1]                   // 板：地→天（端の 1 ますずつは、革のふちどり。その内側の、束の地の高さから、見返しの紙）
/** 見返しの紙が、束の背の上のかどから、表紙の板まで下りるあいだの長さ */
const JOINT = 140
/** 空中の紙は、いちどにここまで */
export const MOST_LEAVES = 10
/** 表紙が離れていく風で、紙の小口がめくれる角度（ラジアン） */
const GUST = 0.34
const LEAF = (COLUMNS + 1) * (ROWS + 1)
const SIZE = 16
type V3 = readonly [number, number, number]

export function createBody(build: Build) {
  const { deep, board, half, right, hollow, inset, strip, bulge, puff, wave, lift, bow } = build
  const tall = H / 2 - inset
  const stacks = [pageStack(1, tall), pageStack(-1, tall)]      // 右・左

  /* ---------- 点を並べる ---------- */

  // 1 点ぶん：u（のど→小口）・w（上のページ→板）・混ぜる割合・t（地→天）、絵のとおり（上・下）、ひらいた形（上・下。板の上の点は、とじた形）
  const facts: number[] = []
  const marks: number[] = []                       // 1＝左・2＝板の上の点・4＝束の背
  const places: number[] = []
  const put = (mark: number, [u, w, mix, t]: readonly [number, number, number, number], high: V3, low: V3, plain: V3, plainLow: V3, place = seen(...high)) => {
    facts.push(u, w, mix, t, ...high, ...low, ...plain, ...plainLow)
    marks.push(mark)
    places.push(...place)
  }
  const grid = (wide: number, high: number, flip: boolean, draw: (c: number, r: number) => void): Grid => {
    const start = marks.length
    for (let r = 0; r <= high; r += 1) for (let c = 0; c <= wide; c += 1) draw(c, r)
    return { start, wide, tall: high, flip }
  }
  const between = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
  /** いちばん上のページの点と、その真下（板の上）の点。絵のとおりの形と、ひらいた形 */
  const onPage = (stack: Stack, u: number, t: number): { top: V3; foot: V3; plain: V3; plainFoot: V3 } => {
    const [i, j] = [Math.min(COLUMNS - 1, Math.floor(u * COLUMNS)), Math.min(ROWS - 1, Math.floor(t * ROWS))]
    const [a, b] = [u * COLUMNS - i, t * ROWS - j]
    const pick = (from: Float32Array) => {
      const at = (c: number, r: number): V3 => { const n = (r * (COLUMNS + 1) + c) * 3; return [from[n], from[n + 1], from[n + 2]] }
      return between(between(at(i, j), at(i + 1, j), a), between(at(i, j + 1), at(i + 1, j + 1), a), b)
    }
    const line = (from: Float32Array) => from[j] + (from[j + 1] - from[j]) * b
    return { top: pick(stack.painted), foot: [line(stack.footX) * u, line(stack.footY), 0], plain: pick(stack.plain), plainFoot: [stack.foot * u, tall * (2 * t - 1), 0] }
  }

  // 板。絵の中の板は、上ほど狭く描いてある。とじた本の板（まっすぐ）と、ふちどうしを重ねる
  const low = boardEdge(1, 0).y
  const high = boardEdge(1, 1).y
  const bare: [n: number, u: number, v: number][] = []
  /** とじた本の板の上の点。under：板の下へ回りこむ点・trim：天と地の革の、のど側の角を、板の丸み（shape.ts の outline）のとおりに落とす */
  const shutBoard = (left: boolean, [x, y, h]: V3, under: boolean, trim: boolean): V3 => {
    const v = (y - low) / (high - low)
    const u = x / boardEdge(left ? -1 : 1, v).x
    let [px, py] = [Math.min(703, u * 702), Math.min(498.5, Math.max(-498.5, (2 * v - 1) * 497))]
    if (trim) {
      const [dx, dy] = [Math.max(0, 20 - px), Math.max(0, Math.abs(py) - 477.5)]
      const drop = 1 - Math.min(1, 1 / Math.hypot(dx / 16, dy / 19.5))
      px += dx * drop
      py -= Math.sign(py) * dy * drop
    }
    const warp = bow ? (left ? bow.front : bow.back)(HINGE + Math.max(0, px), H / 2 - py) : 0
    return [left ? -px : px, py, (under || Math.max(u - 1, v - 1) > 0.002 ? -0.9 * board : h) - warp]
  }
  const plate = (left: boolean) => grid(ACROSS.length, UP.length + 1, left, (c, r) => {
    const dir = left ? -1 : 1
    const v = UP[Math.min(UP.length - 1, Math.max(0, r - 1))]
    const edge = boardEdge(dir, v)
    const wide = Math.abs(edge.x)
    // ふちの外：絵では、角の金具を巻く革が、左右と上へ少しはみ出し、下には板の厚みが見える
    const outside = c === ACROSS.length ? 21 : 0
    const within = ACROSS[Math.min(ACROSS.length - 1, c)] * wide
    const around = (x: number, y: number, h = 0): V3 => {
      const X = seen((x + outside) * dir, y, 0)[0]
      return [(x + outside) * dir, r > UP.length ? atHeight(X, 8, 0)[1] : y, r ? h : atLine(X, BORDER.under + 6, y)[1]]
    }
    const straight = around(within, edge.y)
    const strap = v < 0.015 || v > 0.96
    // ページの下では、のどの線のところだけ、少し奥へ下げる（ページと同じ深さだと、刷られた暗い絵ののどに、紙の色が細く光る）
    const level = around(Math.max(0, within), edge.y, c < 2 && !strap ? -5 : 0)
    // 絵では、上のふちの革が、のどへ向かって、ページといっしょに下がっている
    const [X, Y] = seen(...level)
    const sag = (lineAt(BROW, Math.min(920, Math.max(560, X))) - BORDER.top) * clamp((v - 0.8) / 0.2)
    const drawn: V3 = sag ? [...atHeight(X, Y + sag, level[2]), level[2]] : level
    // 小口の側の角は、丸い（絵のとおりの姿では、絵そのものが丸い）
    const round = 46
    const [dx, dy] = [(within - wide + round) / round, (v > 0.5 ? edge.y - high + round : low + round - edge.y) / round]
    const corner = dx > 0 && dy > 0
      ? around(wide - round + round * dx * Math.sqrt(1 - dy * dy / 2), (v > 0.5 ? high - round : low + round) + (v > 0.5 ? 1 : -1) * round * dy * Math.sqrt(1 - dx * dx / 2))
      : straight
    const shut = (trim: boolean) => shutBoard(left, corner, !c || !r, strap && trim)
    // ページの来ていない板の絵（open-art.ts の bare）は、左の板のもの。右の板には、裏返して貼る
    const [bareX, bareY] = seen(-ACROSS[Math.min(ACROSS.length - 1, c)] * Math.abs(boardEdge(-1, v).x) - outside, straight[1], straight[2])
    bare.push([marks.length, (bareX * 2) / BOX.width, 1 - bareY / BOX.height])
    // 革のふちどりは、板に付いたまま（見返しの紙だけが、のどで束へ上がる）。のど側の角は、ふつうの立体のあいだだけ丸い（四角いままだと、そこだけ革がのぞく）。右の天と、薄い冊子の右の地は、背とのすきまをふさぐために、四角いまま
    put(left ? 3 : 2, [0, strap ? 1 : 0, 0, 0], drawn, drawn, shut(false), shut(left || (v < 0.5 && board > 9)))
  })
  const stackOf = (left: boolean) => {
    const stack = stacks[left ? 1 : 0]
    const point = (u: number, w: number, t: number, mark = 0, place?: [number, number]) => {
      const { top, foot, plain, plainFoot } = onPage(stack, u, t)
      put((left ? 1 : 0) + mark, [u, w, w, t], top, foot, plain, plainFoot, place ?? seen(...between(top, foot, w)))
    }
    return {
      top: grid(COLUMNS, ROWS, left, (c, r) => point(c / COLUMNS, 0, r / ROWS)),
      walls: [
        grid(LAYERS, ROWS, left, (c, r) => point(1, c / LAYERS, r / ROWS)),
        grid(COLUMNS, LAYERS, !left, (c, r) => point(c / COLUMNS, r / LAYERS, 0)),
        // 天と背は、絵には見えない。天には地の絵を、背にはのどの暗がりを貼る
        grid(COLUMNS, LAYERS, left, (c, r) => { const { top, foot } = onPage(stack, c / COLUMNS, 0); point(c / COLUMNS, r / LAYERS, 1, 0, seen(...between(top, foot, r / LAYERS))) }),
        grid(LAYERS, ROWS, !left, (c, r) => point(0, c / LAYERS, r / ROWS, 4)),
      ],
    }
  }

  // 背の革の、地の側にのぞくところ。絵のながめになるにつれて、板の下から出てくる。上のはしは、左右の板の継ぎ目の裏まで（動くあいだ、継ぎ目からうしろが見えないように）
  const tail = grid(10, 3, true, (c, r) => {
    const X = SPINE_TAIL.left + ((SPINE_TAIL.right - SPINE_TAIL.left) * c) / 10
    const top = BORDER.under + 5 - 16 * clamp(Math.min(c - 2, 8 - c))
    const y = low + 2
    const [x, h] = atLine(X, top + ((SPINE_TAIL.bottom - top) * r) / 3, y)
    const tucked: V3 = [x * 0.3, y + 8, Math.max(-board * 0.6, h * 0.1)]
    bare.push([marks.length, -1, -1])
    put(2, [0, 0, 0, 0], [x, y, h], [x, y, h], tucked, tucked)
  })
  const plates = [plate(false), plate(true)]
  const sides = [stackOf(false), stackOf(true)]

  /* ---------- 姿勢に合わせて、点を置く ---------- */

  const count = marks.length
  const data = Float32Array.from(facts)
  const kind = Uint8Array.from(marks)
  const position = new Float32Array(count * 3)
  const normal = new Float32Array(count * 3)
  const edge = new Float32Array(count * 2)
  for (const [n, u, v] of bare) edge.set([u, v], n * 2)
  // いまの混ぜぐあい。open：ひらいた形の割合（右・左）・part：束の厚みのうち、左へ来た割合・square：板ののど側の角が、四角い割合
  const now = { left: 1, settle: 1, part: 0.5, open: [1, 1], square: 1 }
  /** 表紙のとじ目の場所と、角度（度） */
  const hinge = { x: HINGE, z: deep / 2, turn: 0 }
  /** 傷んだ本の表紙は、とじていても lift 度だけ浮いている。その角度で、とじ目が、とじた本の場所にぴたりと合うように、足す分 */
  const slack = { x: 0, z: 0 }
  /** 表紙から見た、右のページののどのはし（見返しの紙は、ここから表紙へ下りる） */
  const nook = { x: 0, h: 0 }
  const spot = new Float32Array(3)
  const [liftCos, liftSin] = [Math.cos(lift * RAD), Math.sin(lift * RAD)]
  /** とじた束の中の点（shape.ts の blockShape と同じ形）。v：表＝0・裏＝1 */
  const shut = (left: boolean, v: number, u: number, t: number) => {
    const z = half * (1 - 2 * v)
    const round = 1 - (z / half) ** 2
    const y = tall * (2 * t - 1)
    const inner = -strip - bulge * Math.sqrt(Math.max(0, round))
    const ripple = wave ? wave * (0.62 * Math.sin((y + H / 2) * 0.0105 + z * 0.045 + 1.1) + 0.38 * Math.sin((y + H / 2) * 0.027 - z * 0.12) + 0.3 * Math.sin(z * 0.41 + 2)) : 0
    const x = inner + (right - hollow * round + ripple - inner) * u
    const up = -half + (z + half) * (puff ? 1 + puff * Math.max(0, x / right) ** 1.4 : 1)
    spot[1] = y
    if (left) {
      // 表紙の板から見た場所（傷んだ本の表紙は、とじていても lift だけ浮いている）
      const far = up - deep / 2
      spot[0] = -(x * liftCos + far * liftSin)
      spot[2] = -board + x * liftSin - far * liftCos
    } else {
      spot[0] = x
      spot[2] = up + deep / 2 - board
    }
  }
  /** とじた束の背が、のどの線より奥にあるぶん */
  const under = Math.min(2.5, board * 0.3)
  /** n 番めの点の、のどからの場所（右へ x・上へ y・板の内側の面から h）を spot に書く */
  const settleAt = (n: number) => {
    const at = n * SIZE
    const left = (kind[n] & 1) === 1
    const mix = kind[n] & 2 ? 1 - now.square : left ? 1 - now.left * (1 - data[at + 2]) : data[at + 2]
    const open = kind[n] & 2 ? 1 : now.open[left ? 1 : 0]
    if (open < 1) shut(left, left ? now.part * (1 - data[at + 1]) : now.part + (1 - now.part) * data[at + 1], data[at], data[at + 3])
    for (let a = 0; a < 3; a += 1) {
      const drawn = data[at + 4 + a] + (data[at + 7 + a] - data[at + 4 + a]) * mix
      let plain = data[at + 10 + a] + (data[at + 13 + a] - data[at + 10 + a]) * mix
      if (open < 1) plain = spot[a] + (plain - spot[a]) * open
      spot[a] = plain + (drawn - plain) * now.settle
    }
    // 束の背は、のどの線より、わずかに奥（同じ深さだと、左右のページのあいだに、細くのぞく）
    if (kind[n] & 4) spot[2] -= under + (5 - under) * open
  }
  const middle = (ROWS / 2) * (COLUMNS + 1)
  /** 表紙のとじ目を置く：左右のページは、のどでいつもつながっている。ページがまだ右にあるあいだは、表紙だけが、束の背をまわって下へ落ちる */
  const swing = (turn: number) => {
    const [cos, sin] = [Math.cos(turn * RAD), Math.sin(turn * RAD)]
    settleAt(sides[0].top.start + middle)
    const [x, z] = [HINGE + spot[0], spot[2] + board - deep / 2]
    settleAt(sides[1].top.start + middle)
    hinge.turn = turn
    hinge.x = x + spot[0] * cos - (board + spot[2]) * sin
    hinge.z = z + spot[0] * sin + (board + spot[2]) * cos
    if (now.left < 1) {
      const shutting = 1 - ease(turn / 90)
      hinge.x += (strip + slack.x) * shutting
      hinge.z += (deep / 2 - half - board + slack.z) * shutting
      const fall = span(95, 180, turn) ** 1.6
      hinge.x += (HINGE - hinge.x) * fall - (strip + bulge + 6) * Math.sin(Math.PI * fall)
      hinge.z += (-deep / 2 - hinge.z) * fall
    }
    const [dx, dz] = [x - hinge.x, z - hinge.z]
    nook.x = -(dx * cos + dz * sin) - spot[0]
    nook.h = dx * sin - dz * cos - board - spot[2]
  }
  /** 格子の面の向き */
  const faceGrid = (from: Float32Array, to: Float32Array, { start, wide, tall: high, flip }: Grid) => {
    const turn = flip ? -1 : 1
    for (let r = 0, n = start; r <= high; r += 1) for (let c = 0; c <= wide; c += 1, n += 1) {
      const a = (c < wide ? n + 1 : n) * 3
      const b = (c ? n - 1 : n) * 3
      const d = (r < high ? n + wide + 1 : n) * 3
      const e = (r ? n - wide - 1 : n) * 3
      const ax = from[a] - from[b]
      const ay = from[a + 1] - from[b + 1]
      const az = from[a + 2] - from[b + 2]
      const bx = from[d] - from[e]
      const by = from[d + 1] - from[e + 1]
      const bz = from[d + 2] - from[e + 2]
      const x = ay * bz - az * by
      const y = az * bx - ax * bz
      const z = ax * by - ay * bx
      const long = Math.sqrt(x * x + y * y + z * z)
      // つぶれた面（ひらききったときの、束の背）は、手前を向いていることにする
      to[n * 3] = long > 1e-4 ? (turn * x) / long : 0
      to[n * 3 + 1] = long > 1e-4 ? (turn * y) / long : 0
      to[n * 3 + 2] = long > 1e-4 ? (turn * z) / long : 1
    }
  }
  const grids = [...plates, tail, ...sides.flatMap(({ top, walls }) => [top, ...walls])]
  /** 表紙が turn 度・左の束が left・絵のながめが settle のときの形にする */
  const pose = (turn: number, left: number, settle: number) => {
    const open = ease(span(8, 165, turn))
    now.left = left
    now.settle = settle
    now.part = left / 2
    now.open[0] = left < 1 ? ease(left) * open : open
    now.open[1] = left < 1 ? 1 : open
    now.square = ease(settle / 0.15)
    swing(turn)
    const [cos, sin] = [Math.cos(turn * RAD), Math.sin(turn * RAD)]
    const pasted = 1 - ease(left / 0.35)
    for (let n = 0, at = 0; n < count; n += 1, at += 3) {
      settleAt(n)
      if (kind[n] & 1) {
        // 見返しの紙は、束の背の上のかどから、たわんで表紙へ下りる。左の束が来たら、板にぴたりと付く
        const near = 1 + spot[0] / JOINT
        if (near > 0) {
          const k = (kind[n] & 2 ? pasted : 1) * (1 - data[n * SIZE + 1]) * near * near
          spot[0] += nook.x * k
          spot[2] += nook.h * k * (3 - 2 * near)
        }
        const up = board + spot[2]
        position[at] = hinge.x - spot[0] * cos + up * sin
        position[at + 2] = hinge.z - spot[0] * sin - up * cos
      } else {
        position[at] = HINGE + spot[0]
        position[at + 2] = board + spot[2] - deep / 2
      }
      position[at + 1] = H / 2 + spot[1]
    }
    for (const one of grids) faceGrid(position, normal, one)
    // のどの先の重なりは、絵のとおりの姿では、幅がなくなる。となりの点と、いつも同じ向きにしておく
    for (const { start, wide, tall: rows } of plates) for (let n = start; n <= start + rows * (wide + 1); n += wide + 1) normal.copyWithin(n * 3, n * 3 + 3, n * 3 + 6)
  }
  /** 束の横の、小口の絵（紙 1 枚ずつの線）の中の場所。束の分かれめが動いたときだけ、書き直す */
  const lines = () => {
    sides.forEach(({ walls }, left) => walls.forEach(({ start, wide, tall: high }, which) => {
      for (let n = start; n < start + (wide + 1) * (high + 1); n += 1) {
        const [u, w, t] = [data[n * SIZE], data[n * SIZE + 1], data[n * SIZE + 3]]
        edge[n * 2] = left ? now.part * (1 - w) : now.part + (1 - now.part) * w
        edge[n * 2 + 1] = which % 3 ? (u * right) / H + 0.1 : 0.5 + (tall * (2 * t - 1)) / H
      }
    }))
  }

  pose(lift, 0, 0)
  Object.assign(slack, { x: HINGE - hinge.x, z: deep / 2 - hinge.z })

  /* ---------- 絵のとおりの姿：貼る場所と、面の向き ---------- */

  pose(180, 1, 1)
  lines()
  const still = normal.slice()
  const place = new Float32Array(count * 3)
  for (let n = 0; n < count; n += 1) {
    // 遠さを掛けておくと、絵のながめのとき、点と点のあいだも、絵にぴったり重なる
    const far = farness(position[n * 3 + 1] - H / 2, position[n * 3 + 2] + deep / 2 - board)
    place[n * 3] = (places[n * 2] / BOX.width) * far
    place[n * 3 + 1] = (1 - places[n * 2 + 1] / BOX.height) * far
    place[n * 3 + 2] = far
  }

  /* ---------- めくれる紙 ---------- */

  const leaf = { position: new Float32Array(MOST_LEAVES * LEAF * 3), normal: new Float32Array(MOST_LEAVES * LEAF * 3) }
  // 左右のいちばん上のページを、紙の上の短い線に分けた、長さと向き（右・左）
  const steps = [0, 1].map(() => ({ long: new Float32Array(LEAF), way: new Float32Array(LEAF) }))
  const trace = () => steps.forEach(({ long, way }, left) => {
    for (let n = 0, at = sides[left].top.start * 3; n < LEAF; n += 1, at += 3) {
      if (n % (COLUMNS + 1) === 0) continue
      const x = position[at] - position[at - 3]
      const z = position[at + 2] - position[at - 1]
      const turn = Math.atan2(z, x)
      long[n] = Math.hypot(x, z)
      way[n] = left && turn < -Math.PI / 2 ? turn + 2 * Math.PI : turn
    }
  })
  /** 空中の紙を置く。flights は、右に寝ている 0 … 左に寝ている 1・wake は、はじめの 1 枚の小口が、風で浮いているぶん。戻り値は、描く紙の番号（寝ている紙は描かない） */
  const fly = (flights: number[], bends: (i: number) => { lag: number; twist: number }, wake = 0): number[] => {
    trace()
    const drawn: number[] = []
    flights.forEach((flight, i) => {
      const gust = i ? 0 : wake * GUST
      if ((flight <= 0 && !gust) || flight >= 1 || drawn.length === MOST_LEAVES) return
      const { lag, twist } = bends(i)
      const start = drawn.length * LEAF
      // 下の紙とのすきま。寝ているあいだは、ぴたりと付いている
      const float = (1 + 0.5 * (flight * i + (1 - flight) * (flights.length - i))) * ease(flight / 0.12) * ease((1 - flight) / 0.12)
      for (let j = 0, n = 0; j <= ROWS; j += 1) {
        const row = clamp(flight + twist * (j / ROWS - 0.5) * Math.sin(Math.PI * flight))
        const from = (sides[0].top.start + n) * 3
        const to = (sides[1].top.start + n) * 3
        let x = position[from] + (position[to] - position[from]) * row
        let z = position[from + 2] + (position[to + 2] - position[from + 2]) * row
        const y = position[from + 1] + (position[to + 1] - position[from + 1]) * row
        for (let c = 0; c <= COLUMNS; c += 1, n += 1) {
          if (c) {
            // 小口に近いところほど、遅れてついてくる
            const k = ease(row * (1 + lag) - lag * (c / COLUMNS) ** 1.3)
            const way = steps[0].way[n] + (steps[1].way[n] - steps[0].way[n]) * k + gust * (c / COLUMNS) ** 2 * (0.7 + 0.6 * (j / ROWS))
            const long = steps[0].long[n] + (steps[1].long[n] - steps[0].long[n]) * k
            x += Math.cos(way) * long
            z += Math.sin(way) * long
          }
          const at = (start + n) * 3
          leaf.position[at] = x
          leaf.position[at + 1] = y
          leaf.position[at + 2] = z
        }
      }
      faceGrid(leaf.position, leaf.normal, { start, wide: COLUMNS, tall: ROWS, flip: false })
      // とじ目では、どの紙も同じ 1 本の線から出ている
      for (let n = 0, at = start * 3; n < LEAF; n += 1) for (let a = 0; a < 3; a += 1, at += 1) leaf.position[at] += leaf.normal[at] * float * Math.min(1, (n % (COLUMNS + 1)) / 3) * (1 - 2 * ease(flight))
      drawn.push(i)
    })
    return drawn
  }

  return { position, normal, place, still, edge, plates, tail, sides, hinge, pose, lines, leaf, fly }
}
export type Body = ReturnType<typeof createBody>
