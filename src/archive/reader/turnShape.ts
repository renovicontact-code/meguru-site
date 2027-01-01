// めくっている一枚の紙の形（数だけを扱う。画面には触れない）。
//
// 紙は z = 0 の面に寝ている。とじ目が x = 0、小口が x = W、y は下向き、z は読む人のほう。
// 曲がった紙は、まっすぐな線（軸に平行な線）だけでできた面になる。軸に直角な方向の距離を s とすると、
// 傾き θ は s = T で 0（右に寝ている）、s = T + L で π（裏がえって左へ寝ている）になる。
// 断面の形は T と L によらず相似なので、はじめに一度だけ表にしておき、あとは引くだけにする（一コマごとの計算を軽くするため）。

const PI = Math.PI
/** 曲がりはじめと終わりのやわらかさ（0 なら、まるい筒） */
const SOFT = 0.6
const STEPS = 480
/** 目の高さ（遠近の強さ）。描くところと、指と紙の点を合わせるところの両方で使う */
export const EYE = 2100

export type Bend = {
  /** 曲がりはじめる線。負なら、紙はとじ目のところから立ちあがっている */
  T: number
  /** 半回転するあいだの長さ */
  L: number
  /** 曲がりの軸のかたむき（0 なら縦の線） */
  phi: number
  /** かたむきの中心の高さ */
  yc: number
  W: number
  H: number
}

export const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))
export const smooth = (value: number) => { const t = clamp(value, 0, 1); return t * t * (3 - 2 * t) }
export const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** 曲がりのどこか（q = 0〜1）での傾き */
export const angleAt = (q: number) => (q <= 0 ? 0 : q >= 1 ? PI : PI * q - (SOFT / 2) * Math.sin(2 * PI * q))

const ACROSS = new Float64Array(STEPS + 1)
const RISE = new Float64Array(STEPS + 1)
for (let i = 0; i < STEPS; i += 1) {
  let x = 0
  let z = 0
  for (let k = 0; k < 8; k += 1) {
    const a = angleAt((i + (k + 0.5) / 8) / STEPS)
    x += Math.cos(a)
    z += Math.sin(a)
  }
  ACROSS[i + 1] = ACROSS[i] + x / (8 * STEPS)
  RISE[i + 1] = RISE[i] + z / (8 * STEPS)
}
/** 曲がりきった紙の高さ（L を 1 としたとき） */
export const FULL_RISE = RISE[STEPS]

const read = (table: Float64Array, q: number) => {
  const at = q * STEPS
  const i = Math.min(STEPS - 1, Math.floor(at))
  return table[i] + (table[i + 1] - table[i]) * (at - i)
}
/** 断面の横の位置と高さ（L を 1、曲がりはじめを 0 としたとき） */
const across = (q: number) => (q <= 0 ? q : q >= 1 ? ACROSS[STEPS] - (q - 1) : read(ACROSS, q))
const rise = (q: number) => (q <= 0 ? 0 : q >= 1 ? RISE[STEPS] : read(RISE, q))

export type Spot = { x: number; z: number; a: number }

/** 紙の上の s の点が、いまどこにあるか（x は軸に直角な方向の位置） */
export function placeOf(b: Bend, s: number, out: Spot = { x: 0, z: 0, a: 0 }): Spot {
  const q = (s - b.T) / b.L
  if (b.T < 0) {
    const from = -b.T / b.L
    out.x = b.L * (across(q) - across(from))
    out.z = b.L * (rise(q) - rise(from))
  } else {
    out.x = b.T + b.L * across(q)
    out.z = b.L * rise(q)
  }
  out.a = angleAt(q)
  return out
}

/** s の点が x に来るような T。x が左へ行くほど小さくなり、とじ目をこえると負になる */
export function foldFor(L: number, s: number, x: number): number {
  const gone = (s - x) / L
  if (gone <= 0) return s
  // q - across(q) = gone を解く（q について単調）
  let q: number
  if (gone >= 1 - ACROSS[STEPS]) q = (gone + 1 + ACROSS[STEPS]) / 2
  else {
    let low = 0
    let high = STEPS
    while (high - low > 1) {
      const middle = (low + high) >> 1
      if (middle / STEPS - ACROSS[middle] < gone) low = middle
      else high = middle
    }
    const a = low / STEPS - ACROSS[low]
    const b = high / STEPS - ACROSS[high]
    q = (low + (b > a ? (gone - a) / (b - a) : 0)) / STEPS
  }
  const T = s - q * L
  if (T >= 0) return T
  // とじ目で立ちあがっている：とじ目での曲がりの進みぐあい from（0〜1）を探す
  const long = s / L
  let low = 0
  let high = 1
  for (let i = 0; i < 26; i += 1) {
    const from = (low + high) / 2
    if (L * (across(from + long) - across(from)) > x) low = from
    else high = from
  }
  return -L * ((low + high) / 2)
}

/** 折り目の線が、紙の中でとじ目を横切らないか（とじてある紙は、とじ目では動けない） */
const isBound = (T: number, phi: number, yc: number, H: number) => { const s = Math.sin(phi); return T >= Math.max((H - yc) * s, -yc * s) }

/** most をこえないように、なめらかにおさえる。6 割までは、そのまま（紙が、指からおくれないように） */
export function ease(value: number, most: number): number {
  const free = most * 0.6
  const over = Math.abs(value) - free
  return over <= 0 ? value : Math.sign(value) * (free + (most - free) * Math.tanh(over / (most - free)))
}
/** ease でおさえる前の値 */
export function uneased(value: number, most: number): number {
  const free = most * 0.6
  const over = Math.abs(value) - free
  return over <= 0 ? value : Math.sign(value) * (free + (most - free) * Math.atanh(Math.min(0.995, over / (most - free))))
}

/** 傾けたい角度を、とじ目が許すところまでに、なめらかにおさえる */
export function limitTilt(phi: number, T: number, yc: number, H: number): number {
  if (T <= 0 || phi === 0) return 0
  const lever = phi > 0 ? H - yc : yc
  const most = lever <= T ? PI / 2 : Math.asin(T / lever)
  return most < 1e-4 ? 0 : ease(phi, most)
}

/** 紙のいちばん右へふくらんだところ（曲がりのふち）。とじ目で立っている紙は、とじ目 */
const BULGE = across(0.5)
export const rimOf = (b: Bend): number => (b.T >= 0 ? b.T + b.L * BULGE : b.T > -b.L / 2 ? b.L * (BULGE - across(-b.T / b.L)) : 0)
/** 曲がりのふちが rim に来るような T */
export function foldForRim(L: number, rim: number): number {
  if (rim >= L * BULGE) return rim - L * BULGE
  let low = 0
  let high = 0.5
  for (let i = 0; i < 24; i += 1) {
    const from = (low + high) / 2
    if (L * (BULGE - across(from)) > rim) low = from
    else high = from
  }
  return -L * ((low + high) / 2)
}

export type Hold = {
  W: number
  H: number
  L: number
  /** つかんでいる紙の点 */
  gx: number
  gy: number
  /** その点を置く横の位置 */
  x: number
  /** 傾けたい角度（とじ目が許すところまで） */
  phi: number
  yc: number
}

const foldHeld = (h: Hold, phi: number) => {
  const c = Math.cos(phi)
  const s = Math.sin(phi)
  const along = -h.gx * s + (h.gy - h.yc) * c
  return foldFor(h.L, h.gx * c + (h.gy - h.yc) * s, (h.x + along * s) / c)
}

/** この持ちかたで、とじ目が許すいちばん大きな傾き（h.phi の向きに） */
export function tiltRoom(h: Hold): number {
  if (h.phi === 0 || foldHeld(h, 0) <= 0) return 0
  const way = Math.sign(h.phi)
  let low = 0
  let high = 1.4
  for (let i = 0; i < 15; i += 1) {
    const middle = (low + high) / 2
    if (isBound(foldHeld(h, way * middle), way * middle, h.yc, h.H)) low = middle
    else high = middle
  }
  return low < 1e-3 ? 0 : low
}

/** 紙の点 (gx, gy) を横の位置 x に置いた形。傾きは、許されるところへなめらかに近づける（急に止まると、紙がかくんと見える） */
export function bendFor(h: Hold): Bend {
  const room = tiltRoom(h)
  let phi = room ? ease(h.phi, room) : 0
  let T = foldHeld(h, phi)
  if (phi !== 0 && T < 0) { phi = 0; T = foldHeld(h, 0) }
  return { T, L: h.L, phi, yc: h.yc, W: h.W, H: h.H }
}

const spot: Spot = { x: 0, z: 0, a: 0 }

/** 小口（高さ yc のところ）が、いまどこまで来ているか。W = めくっていない、-W = めくり終えた */
export function edgeOf(b: Bend): number {
  const c = Math.cos(b.phi)
  const s = Math.sin(b.phi)
  return placeOf(b, b.W * c, spot).x * c + b.W * s * s
}

/** 紙のいちばん遠い角の s */
export function farEnd(b: Bend): number {
  const c = Math.cos(b.phi)
  const s = Math.sin(b.phi)
  return b.W * c + Math.max((b.H - b.yc) * s, -b.yc * s)
}

/** 軸の方向の、紙の広がり */
export function along(b: Bend): [number, number] {
  const c = Math.cos(b.phi)
  const s = Math.sin(b.phi)
  const from = Math.min(0, -b.W * s)
  const to = Math.max(0, -b.W * s)
  return [from - b.yc * c, to + (b.H - b.yc) * c]
}

/** 画面の (x, y) に見えている紙の点。浮いている紙の裏が見えていればその点、紙がなければ null */
export function paperAt(b: Bend, x: number, y: number): { x: number; y: number } | null {
  const c = Math.cos(b.phi)
  const s = Math.sin(b.phi)
  const u = x * c + (y - b.yc) * s
  const t = -x * s + (y - b.yc) * c
  const end = farEnd(b)
  // 裏の見えているところ：傾きが 90 度をこえた先で、位置は s とともに左へ動く
  let low = Math.max(b.T + b.L / 2, 0)
  let high = end
  if (low >= high || placeOf(b, low, spot).x < u || placeOf(b, high, spot).x > u) return null
  for (let i = 0; i < 24; i += 1) {
    const middle = (low + high) / 2
    if (placeOf(b, middle, spot).x > u) low = middle
    else high = middle
  }
  const px = low * c - t * s
  const py = low * s + t * c + b.yc
  return px >= 0 && px <= b.W && py >= 0 && py <= b.H ? { x: px, y: py } : null
}

/** いま（速さ v・加速 a）から、span ミリ秒で to に止まる動き。途中でつかんでも、向きを変えても、速さはつながる */
export type Glide = { at: number; span: number; from: number; to: number; v: number; a: number }

export function glideAt(g: Glide, now: number): { x: number; v: number; a: number; done: boolean } {
  const T = g.span
  const t = clamp((now - g.at) / T, 0, 1)
  if (t >= 1) return { x: g.to, v: 0, a: 0, done: true }
  const d = g.to - g.from
  const v = g.v * T
  const a = g.a * T * T
  const c3 = 10 * d - 6 * v - 1.5 * a
  const c4 = -15 * d + 8 * v + 1.5 * a
  const c5 = 6 * d - 3 * v - 0.5 * a
  return {
    x: g.from + v * t + (a / 2) * t * t + t * t * t * (c3 + t * (c4 + t * c5)),
    v: (v + a * t + t * t * (3 * c3 + t * (4 * c4 + t * 5 * c5))) / T,
    a: (a + t * (6 * c3 + t * (12 * c4 + t * 20 * c5))) / (T * T),
    done: false,
  }
}
