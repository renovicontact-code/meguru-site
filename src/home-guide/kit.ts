// 動画を描く道具。時刻から動きをつくる式と、角の丸い形・影・線の絵・文字の描き方。
import { COLORS } from './colors'
import type { FilmView } from './types'

export type Ctx = CanvasRenderingContext2D
/** 角の丸い四角（x・y は左上） */
export type Box = readonly [x: number, y: number, w: number, h: number, r: number]

// ───── 動き ─────
export const clamp = (v: number, low = 0, high = 1) => (v < low ? low : v > high ? high : v)
export const mix = (a: number, b: number, u: number) => a + (b - a) * u
/** from から length 秒かけて、0 → 1 */
export const span = (t: number, from: number, length: number) => clamp((t - from) / length)
export const quick = (u: number) => 1 - (1 - u) ** 3
export const slowStart = (u: number) => u ** 3
export const inOut = (u: number) => (u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2)
export const soft = (u: number) => 0.5 - Math.cos(Math.PI * u) / 2
/** カメラのための、ゆっくり動きだして、ゆっくり止まる動き */
export const calm = (u: number) => u ** 3 * (u * (u * 6 - 15) + 10)
/** ほんの少し行きすぎて、もどる（0 → 1 + over → 1） */
export const settle = (t: number, from: number, go: number, back: number, over: number) =>
  (1 + over) * quick(span(t, from, go)) - over * soft(span(t, from + go * 0.94, back))
/** ぽん、と現れる */
export const pop = (t: number, from: number, slow = 1) => 1.1 * inOut(span(t, from, 0.28 * slow)) - 0.1 * soft(span(t, from + 0.28 * slow, 0.24 * slow))

export const mixBox = (a: Box, b: Box, u: number, size = u): Box => {
  const w = Math.max(0, mix(a[2], b[2], size)), h = Math.max(0, mix(a[3], b[3], size))
  const x = mix(a[0] + a[2] / 2, b[0] + b[2] / 2, u), y = mix(a[1] + a[3] / 2, b[1] + b[3] / 2, u)
  return [x - w / 2, y - h / 2, w, h, mix(a[4], b[4], clamp(size))]
}
export const grow = ([x, y, w, h, r]: Box, by: number): Box => [x - by, y - by, w + by * 2, h + by * 2, r + by]
/** まんなかを動かさずに、のびちぢみ */
export const stretch = ([x, y, w, h, r]: Box, sx: number, sy = sx): Box => [x + (w * (1 - sx)) / 2, y + (h * (1 - sy)) / 2, w * sx, h * sy, r * Math.min(sx, sy)]

// ───── 形 ─────
/** 角の丸い四角の道。角は、円よりもなめらかに曲がりはじめる */
export const trace = (ctx: Ctx, [x, y, w, h, r]: Box) => {
  const c = Math.max(0, Math.min(r, w / 2, h / 2))
  const e = Math.min(c * 1.28, w / 2, h / 2), k = (c * 2.3432 - e) / 3
  const right = x + w, low = y + h
  ctx.moveTo(x + e, y)
  ctx.lineTo(right - e, y)
  ctx.bezierCurveTo(right - k, y, right, y + k, right, y + e)
  ctx.lineTo(right, low - e)
  ctx.bezierCurveTo(right, low - k, right - k, low, right - e, low)
  ctx.lineTo(x + e, low)
  ctx.bezierCurveTo(x + k, low, x, low - k, x, low - e)
  ctx.lineTo(x, y + e)
  ctx.bezierCurveTo(x, y + k, x + k, y, x + e, y)
  ctx.closePath()
}
export const plate = (ctx: Ctx, box: Box, color: string) => {
  ctx.fillStyle = color
  ctx.beginPath()
  trace(ctx, box)
  ctx.fill()
}
export const round = (ctx: Ctx, x: number, y: number, r: number, color: string) => {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}
/** 文字のかわりの、うすい棒 */
export const bar = (ctx: Ctx, x: number, y: number, w: number, color: string, h = 8) => plate(ctx, [x, y - h / 2, w, h, h / 2], color)

/** ずらして描く */
export const moved = (ctx: Ctx, x: number, y: number, paint: () => void) => {
  ctx.save()
  ctx.translate(x, y)
  paint()
  ctx.restore()
}
/** (x, y) を中心に、大きさを変えて描く */
export const sized = (ctx: Ctx, [x, y]: readonly [number, number], size: number, paint: () => void) => {
  if (size <= 0.002) return
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size, size)
  ctx.translate(-x, -y)
  paint()
  ctx.restore()
}
/** 中だけに描く */
export const inside = (ctx: Ctx, box: Box, paint: () => void) => {
  ctx.save()
  ctx.beginPath()
  trace(ctx, box)
  ctx.clip()
  paint()
  ctx.restore()
}
/** うすくして描く（前のうすさに、かけ合わせる） */
export const faded = (ctx: Ctx, alpha: number, paint: () => void) => {
  if (alpha <= 0.002) return
  const before = ctx.globalAlpha
  ctx.globalAlpha = before * Math.min(1, alpha)
  paint()
  ctx.globalAlpha = before
}

// 影は、ぼかし（shadowBlur・filter）を使わず、ふちと角の色の移り変わりだけで描く。Safari でも軽い
const SHADE = [[0, 1], [0.2, 0.93], [0.36, 0.76], [0.5, 0.5], [0.64, 0.24], [0.8, 0.07], [1, 0]].map(([at, a]) => [at, `rgba(20,35,58,${a})`] as const)
/** box の下の、やわらかい影。drop だけ下へずれ、ふちの外へ blur の長さだけにじむ。box の中は塗らないので、あとから形を重ねる */
export const shade = (ctx: Ctx, [x, y, w, h, r]: Box, drop: number, blur: number, alpha: number) => {
  if (alpha <= 0.002) return
  const c = Math.min(Math.max(r, blur), w / 2, h / 2), inner = Math.max(0, c - blur), outer = c + blur, shown = Math.max(inner, c - drop - 3)
  const corner = ctx.createRadialGradient(0, 0, inner, 0, 0, outer), edge = ctx.createLinearGradient(0, -inner, 0, -outer)
  for (const [at, color] of SHADE) { corner.addColorStop(at, color); edge.addColorStop(at, color) }
  faded(ctx, alpha, () => {
    for (let side = 0; side < 4; side++) {
      const wide = side % 2 ? h : w
      ctx.save()
      ctx.translate(side === 0 || side === 3 ? x + c : x + w - c, (side < 2 ? y + c : y + h - c) + drop)
      ctx.rotate((side * Math.PI) / 2)
      ctx.fillStyle = corner
      ctx.fillRect(-outer, -outer, outer, outer)
      if (wide > c * 2) {
        ctx.fillStyle = edge
        ctx.fillRect(0, -outer, wide - c * 2, outer - shown)
      }
      ctx.restore()
    }
  })
}

// ───── 線の絵と文字 ─────
/** 24 × 24 の枠に描いた絵。まんなかが x・y に来る */
export const glyph = (ctx: Ctx, art: { line?: Path2D; dot?: Path2D }, x: number, y: number, size: number, color: string, weight = 2) => {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 24, size / 24)
  ctx.translate(-12, -12)
  if (art.line) {
    ctx.strokeStyle = color
    ctx.lineWidth = weight
    ctx.lineCap = ctx.lineJoin = 'round'
    ctx.stroke(art.line)
  }
  if (art.dot) {
    ctx.fillStyle = color
    ctx.fill(art.dot)
  }
  ctx.restore()
}
const FONT = '"Meguru Guide","Hiragino Maru Gothic ProN","Hiragino Sans",sans-serif'
/** y は、文字のまんなか */
export const write = (ctx: Ctx, words: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left') => {
  ctx.font = `700 ${size}px ${FONT}`
  ctx.textAlign = align
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = color
  ctx.fillText(words, x, y + size * 0.365)
}

// ───── カメラ ─────
/** 端末のどこを見るか。x・y を、できるだけ、まんなかに置く */
export type Shot = {
  x: number
  y: number
  /** かならず見せる広さ（端末の中の長さ） */
  w: number
  h: number
  /** 近さ。1 で、端末の幅が、場所の幅いっぱい */
  near: number
  /** 端末の横の外と、下の外を、どこまで見せるか。はしのボタンでは、手の入る分だけ広くする */
  air?: number
  foot?: number
  /** まんなかより、どれだけ左に寄せるか */
  lean?: number
}
export type Camera = { k: number; x: number; y: number }

/** 場所の広さに合わせて、見る範囲を決める。端末の外は、ふちのまわりの少しだけしか見せない */
export const aim = ({ x, y, w, h, near, air = 12, foot = 12, lean = 0 }: Shot, [px, py, pw, ph]: Box, { stage, width, height }: FilmView): Camera => {
  const full = stage.width / (pw + air * 2)
  // 字幕が横にある画面では、端末の幅をぜんぶ見せる。下に字幕がない画面では、手の入る分を、下にあける
  const beside = stage.x + stage.width < width - 1, below = Math.max(foot, stage.y + stage.height > height - 1 ? 40 : 0)
  // 大きな画面では、同じ範囲を大きく見せる。小さな画面では、かならず見せる広さを守る
  const k = Math.min(stage.width / w, stage.height / h, (beside ? Math.min(near, 1) : near) * Math.min(full, Math.max(1, stage.height / 470)))
  const place = (focus: number, low: number, size: number, room: number) => {
    const seen = room / k
    return seen >= size ? low + size / 2 - seen / 2 : clamp(focus - seen / 2, low, low + size - seen)
  }
  return { k, x: stage.x - (place(x, px - air, pw + air * 2, stage.width) + lean) * k, y: stage.y - place(y, py - 12, ph + 12 + below, stage.height) * k }
}
export const mixCamera = (a: Camera, b: Camera, u: number): Camera => ({ k: mix(a.k, b.k, u), x: mix(a.x, b.x, u), y: mix(a.y, b.y, u) })

export const { paper, rim, tile, pale, line, ink, gold, leaf, garden } = COLORS
/** 押さないものの色：うすい棒・濃いめの棒・となりの行の名前・見出し・ブラウザの段・端末のふち（白いカードと見分けがつくように、少し濃い） */
export const BAR = '#e3ddcd', BEND = '#cbc4b0', NAME = '#7d7869', HEAD = '#57554c', SHELF = '#f2ecde', SHELL = '#f2ecdd'
