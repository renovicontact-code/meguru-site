import { EYE, bendFor, clamp, edgeOf, foldFor, foldForRim, glideAt, limitTilt, mix, paperAt, placeOf, rimOf, smooth, tiltRoom, uneased, type Bend, type Glide } from './turnShape'

// 一枚の紙の動き（数だけ）。指で持っているあいだの形（Grip）と、手をはなれてからの動き（Flight）。
// 左のページからめくる紙は、左右を逆にした同じ計算をつかう（x は、いつも「めくりはじめる小口」がプラス）。
// 時刻はミリ秒、長さは px。

export type Paper = {
  W: number
  H: number
  /** 曲がりの大きさ（半回転する紙の長さ） */
  L: number
  /** 目の位置（横）。見開きはとじ目の上、一枚のときはページのまん中 */
  eyeX: number
}

/** ひとりでにめくれるときの、角が先に行く傾き */
const LEAN = 0.2
/** 空中で紙がふくらむ割合 */
const SWELL = 0.22

export const paperOf = (W: number, H: number, spread: boolean): Paper => ({ W, H, L: Math.round(W * mix(0.58, 0.535, smooth((W - 360) / 200))), eyeX: spread ? 0 : W / 2 })

/** 平らに寝ているときの折り目。before = めくりはじめる側、after = めくり終えた側 */
export const flatAt = (paper: Paper, side: 'before' | 'after') => (side === 'before' ? paper.W : -paper.L)
/** どこまでめくれたか（0 = まだ・1 = めくり終えた） */
export const progressOf = (paper: Paper, T: number) => clamp((paper.W - T) / (paper.W + paper.L), 0, 1)

/** 画面の x（遠近のついた位置）に見えるために、高さ z の点が本当はどこにあればよいか */
const unseen = (paper: Paper, x: number, z: number) => paper.eyeX + ((x - paper.eyeX) * (EYE - z)) / EYE
const unseenY = (paper: Paper, y: number, z: number) => paper.H / 2 + ((y - paper.H / 2) * (EYE - z)) / EYE

/** 画面の (x, y) に見えている、宙にある紙の点（遠近を入れて）。紙がなければ null */
export function pointUnder(paper: Paper, b: Bend, x: number, y: number): { x: number; y: number } | null {
  let z = b.L * 0.45
  let point: { x: number; y: number } | null = null
  for (let i = 0; i < 4; i += 1) {
    point = paperAt(b, unseen(paper, x, z), unseenY(paper, y, z))
    if (!point) return null
    z = placeOf(b, point.x * Math.cos(b.phi) + (point.y - b.yc) * Math.sin(b.phi)).z
  }
  return point
}

/** 傾きの中心の高さを変える（紙の形は変えない） */
export const pivotAt = (b: Bend, yc: number): Bend => ({ ...b, yc, T: b.T + (b.yc - yc) * Math.sin(b.phi) })

// ---------- 指で持っている紙 ----------

export type Grip = {
  /** hold … 紙の点を持つ。pull … とじ目の向こうから、紙のふちを引きだす（一枚ずつのときの、前のページ） */
  kind: 'hold' | 'pull'
  /** 持っている紙の点 */
  gx: number
  gy: number
  /** 指（いま）と、つかんだときの指 */
  x: number
  y: number
  sx: number
  sy: number
  /** 紙の点と指のずれ（紙のないところから引くとき） */
  offset: number
  /** 指の動きの何倍、紙が動くか（紙から離れたところで引くとき、1 より大きい） */
  gain: number
  /** 紙の点が指の下に追いつくまでの、指の動き。ページのまん中を持っても、紙がいきなり裏がえらないように */
  soft: number
  /** 寝ている紙（本のはじめ・おわりで、たわむだけの紙も）を持った。小口のほうから起こす。でなければ、はじめから指についてくる（飛んでいるところを押さえた紙と、裏がえって寝ている紙） */
  lying: boolean
  /** 本のはじめ・おわりで、紙がたわむだけの長さ（0 = 自由にめくれる） */
  limit: number
  /** 角を先に行かせるために、紙の点が指からそれてよい長さ */
  slack: number
  /** pull のとき、つかんだときの紙のふち */
  rim: number
  /** つかんだ瞬間の形との差（すぐに消える） */
  slip: number
  /** 傾けたい角度（指の向きを、なめらかに追う。とじ目のおさえは入れない） */
  tilt: number
  bend: Bend
}

/** 紙の点が (gx, gy) から指の下まで動くときの傾き。紙は、引いた向きに直角に曲がる */
function tiltOf(paper: Paper, grip: Grip, x: number, y: number): number {
  const dx = grip.gx - x
  const dy = grip.gy - y
  const far = Math.hypot(dx, dy)
  const turn = Math.atan2(dy, Math.max(12, dx))
  const lever = Math.max(1, turn > 0 ? paper.H - grip.gy : grip.gy)
  const most = Math.min(1.15, Math.asin(Math.min(1, (0.45 * far + 4) / lever)))
  // 横にまっすぐ引いても、つかんだ高さに近いほうの角が、すこし先に行く
  const height = (grip.gy / paper.H) * 2 - 1
  const stray = grip.slack * (1 - Math.exp((-LEAN * far) / grip.slack))
  return clamp(turn, -most, most) + Math.atan2(stray, Math.max(far, 1)) * height * Math.min(1, far / 40)
}

/** 遠くへ引かれた紙は、とじ目につかえて、曲がりがきつくなる：指までとどくのに要るぶんだけ、曲がりを小さくする */
const TIGHT = 0.36
function rollFor(paper: Paper, grip: Grip): number {
  const want = Math.abs(grip.tilt)
  if (grip.kind === 'pull' || grip.limit || want < 0.02) return paper.L
  const fits = (L: number) => tiltRoom({ W: paper.W, H: paper.H, L, gx: grip.gx, gy: grip.gy, x: unseen(paper, grip.x, L * 0.5), phi: grip.tilt, yc: grip.gy }) * 0.86 >= want
  if (fits(paper.L)) return paper.L
  let low = paper.L * TIGHT
  let high = paper.L
  for (let i = 0; i < 8; i += 1) { const middle = (low + high) / 2; if (fits(middle)) low = middle; else high = middle }
  // ほとんど傾いていないときは、ふつうの曲がりのまま（なめらかにつなぐ）
  return mix(paper.L, low, smooth((want - 0.02) / 0.14))
}

/** 指で持っている紙の、いまの形。dt は前のコマからの時間 */
export function heldBend(paper: Paper, grip: Grip, dt: number): Bend {
  const { W, H } = paper
  const last = grip.bend
  const L = mix(rollFor(paper, grip), last.L, Math.exp(-dt / 80))
  const slip = grip.slip * Math.exp(-dt / 55)
  grip.slip = Math.abs(slip) < 0.2 ? 0 : slip
  if (grip.kind === 'pull') {
    const pulled = Math.max(0, grip.x - grip.sx)
    let rim: number
    if (grip.limit) rim = grip.limit * Math.tanh(pulled / (grip.limit * 2.4))
    else rim = grip.rim > grip.x ? grip.rim + pulled : mix(grip.rim, unseen(paper, grip.x, L * 0.25), smooth(pulled / (W * 0.3)))
    const fold = foldForRim(L, Math.max(0, rim))
    const T = Math.min(W, grip.rim > 0 ? fold : mix(-L, fold, smooth(pulled / 12)))
    const height = (grip.gy / H) * 2 - 1
    grip.tilt = mix(LEAN * 0.8 * height * (1 - smooth((T - W * 0.55) / (W * 0.45))), grip.tilt, Math.exp(-dt / 60))
    return { T: T + grip.slip, L, phi: limitTilt(grip.tilt, T + grip.slip, grip.gy, H), yc: grip.gy, W, H }
  }
  let x = grip.sx + (grip.x - grip.sx) * grip.gain + grip.offset
  let y = grip.y
  let travel = grip.sx - grip.x
  if (grip.limit) {
    const given = grip.limit * Math.tanh(Math.max(0, travel) / (grip.limit * 2.4))
    x = grip.sx + grip.offset - given
    y = grip.sy + (grip.y - grip.sy) * (travel > 1 ? given / travel : 0)
    travel = given
  }
  // 遠近で大きく見えるぶんを、もどしてから合わせる。持っている点の高さは、形が決まらないと分からないので、くりかえして求める
  const tilt = grip.tilt
  const follow = Math.exp(-dt / 48)
  let bend = last
  let height = -1
  for (let i = 0; i < 6; i += 1) {
    const z = placeOf(bend, grip.gx * Math.cos(bend.phi) + (grip.gy - bend.yc) * Math.sin(bend.phi)).z
    if (Math.abs(z - height) < 0.3) break
    height = i < 2 ? z : (z + height) / 2
    const px = unseen(paper, x, height)
    grip.tilt = mix(tiltOf(paper, grip, px, unseenY(paper, y, height)), tilt, follow)
    bend = bendFor({ W, H, L, gx: grip.gx, gy: grip.gy, x: px, phi: grip.tilt, yc: grip.gy })
  }
  const exact = { ...bend }
  if (grip.lying && travel < grip.soft) {
    // はじめは、ふちを持って引いたときのように、小口のほうから起きあがる
    const early = foldFor(L, W, W - 2.1 * Math.max(0, travel))
    exact.T = mix(early, exact.T, smooth(travel / grip.soft))
    exact.phi = limitTilt(exact.phi, exact.T, exact.yc, H)
  }
  exact.T += grip.slip
  return exact
}

export type GripAt = { x: number; y: number; mouse: boolean; limit?: number; lying: boolean }

/** 平らに寝ている紙・宙にある紙の、紙の点 at を持つ。point がなければ（紙の外から引くとき）、小口を遠くから動かす */
export function takeHold(paper: Paper, bend: Bend, finger: GripAt, point: { x: number; y: number } | null): Grip {
  const { W, H } = paper
  const gx = point ? point.x : W
  const gy = clamp(point ? point.y : finger.y, 0, H)
  const now = pivotAt(bend, gy)
  const c = Math.cos(now.phi)
  const s = Math.sin(now.phi)
  const spot = { ...placeOf(now, gx * c) }
  const flat = now.T >= W - 1
  const seen = paper.eyeX + ((spot.x * c + gx * s * s - paper.eyeX) * EYE) / (EYE - spot.z)
  const grip: Grip = {
    kind: 'hold', gx, gy, x: finger.x, y: finger.y, sx: finger.x, sy: finger.y,
    offset: point ? 0 : seen - finger.x, gain: point || finger.limit ? 1 : 1.6,
    soft: flat && point && !finger.limit ? clamp(W * 0.9 - gx, 0, W * 0.38) : 0, lying: finger.lying,
    limit: finger.limit ?? 0, slack: finger.mouse ? 12 : 22, rim: 0, slip: 0, tilt: now.phi, bend: now,
  }
  // おさえられた傾きから、おさえる前の傾きにもどしておく（持った瞬間に、傾きが変わらないように）
  const room = now.phi ? tiltRoom({ W, H, L: now.L, gx, gy, x: spot.x * c + gx * s * s, phi: now.phi, yc: gy }) : 0
  if (room) grip.tilt = uneased(now.phi, room)
  grip.slip = now.T - heldBend(paper, grip, 0).T
  return grip
}

/** とじ目の向こうに寝ている紙を、引きだす */
export function takeRim(paper: Paper, bend: Bend, finger: GripAt): Grip {
  const now = pivotAt(bend, clamp(finger.y, 0, paper.H))
  const grip: Grip = { kind: 'pull', gx: paper.W, gy: now.yc, x: finger.x, y: finger.y, sx: finger.x, sy: finger.y, offset: 0, gain: 1, soft: 0, lying: finger.lying, limit: finger.limit ?? 0, slack: 0, rim: rimOf(now), slip: 0, tilt: now.phi, bend: now }
  grip.slip = now.T - heldBend(paper, grip, 0).T
  return grip
}

/**
 * はなしたら、めくり終えるか。speed は指の速さ（めくる向きがマイナス。px/ms）
 * 一枚ずつの本では、とじ目の向こうが画面の外なので、指はページの幅しか動けない。まん中まで引いたら、めくる
 */
export function willTurn(paper: Paper, bend: Bend, speed: number, from: 'before' | 'after'): boolean {
  if (Math.abs(speed) > 0.25) return speed < 0
  const before = paper.eyeX ? 0.5 : 0.3
  return edgeOf(bend) + speed * 360 < paper.W * (from === 'before' ? before : -0.3)
}

// ---------- 手をはなれた紙 ----------

export type Flight = {
  glide: Glide
  /** はじめの傾き・はじめの曲がりの大きさ（しだいに消える） */
  tilt: number
  roll: number
  lean: number
  swell: number
}

const FULL = 560
/** のこりの道のりと速さから、着くまでの時間を決める */
export function spanFor(paper: Paper, from: number, to: number, speed: number): number {
  const way = Math.abs(to - from)
  const calm = 230 + (FULL - 230) * Math.sqrt(clamp(way / (paper.W + paper.L), 0, 1))
  const along = speed * Math.sign(to - from)
  if (along < 0) return calm + 50
  return clamp(along > 0.05 ? Math.min(calm, (2.05 * way) / along) : calm, 170, calm)
}

/** いまの形から飛ばす。lean は、先に行く角（1 = 下、-1 = 上） */
export function fly(paper: Paper, bend: Bend, to: 'before' | 'after', now: number, more: { speed?: number; span?: number; lean?: number; swell?: number } = {}): Flight {
  const end = flatAt(paper, to)
  const speed = clamp(more.speed ?? 0, -4.2, 4.2)
  return {
    glide: { at: now, span: more.span ?? spanFor(paper, bend.T, end, speed), from: bend.T, to: end, v: speed, a: 0 },
    tilt: bend.phi, roll: bend.L, lean: (more.lean ?? 0) * LEAN, swell: more.swell ?? SWELL,
  }
}

/** 飛んでいる紙の、いまの形 */
export function flownBend(paper: Paper, flight: Flight, yc: number, now: number): { bend: Bend; done: boolean; speed: number } {
  const { glide } = flight
  const step = glideAt(glide, now)
  const time = clamp((now - glide.at) / glide.span, 0, 1)
  const gone = progressOf(paper, step.x)
  const L = paper.L * (1 + flight.swell * Math.sin(Math.PI * gone) * smooth(time / 0.35)) + (flight.roll - paper.L) * (1 - smooth(time / 0.5))
  const tilt = flight.tilt * (1 - smooth(time / 0.55)) + flight.lean * Math.sin(Math.PI * Math.min(1, gone / 0.62)) * smooth(time / 0.3)
  return { bend: { T: step.x, L, phi: limitTilt(tilt, step.x, yc, paper.H), yc, W: paper.W, H: paper.H }, done: step.done, speed: step.v }
}

/** 重なった紙どうしのすきま（まん中でいちばんひらき、寝ているところではなくなる） */
export const spaceAt = (paper: Paper, T: number) => 15 * smooth((paper.W - T) / 60) * smooth((T + paper.L) / 60)

// ---------- マウスが近づいたときの角 ----------

/** 角（上か下）が reach だけめくれあがった形 */
export function cornerBend(paper: Paper, lower: boolean, reach: number): Bend {
  const L = paper.L * 0.5
  const phi = lower ? 0.6 : -0.6
  return bendFor({ W: paper.W, H: paper.H, L, gx: paper.W, gy: lower ? paper.H : 0, x: paper.W - reach * Math.cos(phi), phi, yc: lower ? paper.H : 0 })
}
