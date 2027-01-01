// どの端末の動画にも出てくるもの：はじまり・すみか・押すところ・ホーム画面・おわり。
import { echo, icon, ring, SMALL, turtle, TURTLE_IN_MARK, TILES } from './drawings'
import { bar, calm, clamp, faded, garden, glyph, gold, grow, ink, inOut, inside, leaf, line, mix, mixBox, paper, plate, pop, quick, rim, round, settle, shade, slowStart, soft, span, stretch, tile, trace, write } from './kit'
import type { Box, Ctx, Shot } from './kit'
import type { FilmPictures } from './types'

/** 1 つの手順。from に言葉が出て、press に指がふれる */
export type Beat = { from: number; press: number }
export type Spot = readonly [x: number, y: number]
/** 指のふれるところ（端末の中の長さ）。push があれば、その前に、下から上へ押し上げる。turn で、手のかたむきを変える */
export type Touch = { press: number; at: Spot; push?: Push; turn?: number }
/** from に指がふれて、中身が by(t) だけ上へ動く。指は until にはなれる */
type Push = { from: number; until: number; at: Spot; by: (t: number) => number }
/** カメラ。at から length 秒かけて、shot へ移る */
export type Cut = [at: number, length: number, shot: Shot]
export type Scene = {
  phone: Box
  cuts: Cut[]
  touches: Touch[]
  /** 端末のふち（はじまりでは、アイコンの形から、のびる） */
  body: (t: number) => Box
  view: (t: number) => Box
  /** 画面の中 */
  paint: (ctx: Ctx, t: number) => void
  /** 画面の手前 */
  over: (ctx: Ctx, t: number) => void
}

export const middle = ([x, y, w, h]: Box): Spot => [x + w / 2, y + h / 2]
/** 押してから、次のものが動きだすまで */
export const AFTER = 0.14
/** カメラといっしょに動く、大きな面の動き。カメラと同じ速さにする。先に着くと、行きすぎてもどるように見える */
export const glide = (t: number, from: number) => calm(span(t, from, 0.8))
/** 指で、上へ押し上げる。指をはなしたあとも、いきおいで、少し進んで止まる */
export const swipe = (beat: Beat, at: Spot, distance: number): Push => {
  const from = beat.from + 3.3
  return { from, until: from + 0.62, at, by: (t) => distance * quick(span(t, from, 1.6)) * soft(span(t, from, 0.5)) }
}
/** なぞるところの、しるし。手が来るまで、上へ流れる */
export const pull = (ctx: Ctx, t: number, beat: Beat, { from, at: [x, y] }: Push) => faded(ctx, span(t, beat.from + 0.15, 0.3) * (1 - span(t, from - 0.2, 0.25)), () => {
  plate(ctx, [x - 27, y - 168, 54, 195, 27], 'rgba(200,157,83,.26)')
  for (let n = 0; n < 3; n++) {
    const u = ((t - beat.from) * 0.62 + n / 3) % 1
    faded(ctx, Math.sin(Math.PI * u), () => glyph(ctx, SMALL.up, x, y + 4 - u * 148, 36, gold, 3.6))
  }
})

// ───── 押すところ ─────
/** 押しこんで、もどる（0 → 1 → 0） */
const pushed = (t: number, press: number) => quick(span(t, press, 0.12)) - soft(span(t, press + 0.13, 0.26))

/** 押すところ。box は、その時刻の場所（端末の中の長さ）。face は、その上の名前や記号 */
export type Stop = {
  beat: Beat
  box: (t: number) => Box
  face: (ctx: Ctx, box: Box) => void
  /** その下に書いてある、名前の場所 */
  name?: Box
  /** すべって来ないで、はじめから、一覧の中のその場所にある */
  fixed?: boolean
}
/**
 * 画面の中で、ここだけが濃い色。押すと、押したボタンの大きさのまま動きだし、新しく出てくるカードといっしょにすべって、次のボタンの形になる。
 * はじめのボタンだけは、その場で、ぽん、と現れる
 */
export const target = (ctx: Ctx, t: number, all: Stop[]) => {
  const starts = (n: number) => (n ? all[n - 1].beat.press + AFTER : all[0].beat.from)
  const n = all.filter((_, at) => t >= starts(at)).length - 1
  if (n < 0) return
  const { beat, box, face, fixed } = all[n], before = all[n - 1], at = starts(n), to = box(t), p = pushed(t, beat.press)
  let shape = stretch(to, pop(t, at + 0.05, 1.2)), shown = span(t, at + 0.27, 0.2)
  if (before) {
    const left = before.box(before.beat.press)
    if (fixed) {
      // 前のボタンは、その場で、ちぢんで消える
      plate(ctx, stretch(left, 1 - slowStart(span(t, at, 0.2))), ink)
      shape = to
      shown = 1
    } else {
      // 着いたとき、ほんの少しだけ、ふくらんでもどる
      shape = grow(mixBox(left, to, glide(t, at)), 1.8 * Math.sin(Math.PI * span(t, at + 0.66, 0.34)))
      shown = span(t, at + 0.52, 0.2)
    }
  }
  plate(ctx, stretch(shape, 1 + 0.02 * p, 1 - 0.08 * p), ink)
  if (before && !fixed) faded(ctx, 1 - span(t, at, 0.12), () => inside(ctx, shape, () => before.face(ctx, before.box(before.beat.press))))
  faded(ctx, shown, () => inside(ctx, shape, () => face(ctx, to)))
}
/** 押すところのまわりに広がる、呼ぶ輪（from から、手が来るまで）。下に名前（name）があれば、そのうしろを通る */
export const call = (ctx: Ctx, t: number, from: number, until: number, box: Box, name?: Box) => {
  const wide = box[2] > 120
  for (let n = 0; from + n * 1.1 < until - 1; n++) {
    const u = span(t, from + n * 1.1, 1)
    if (u > 0 && u < 1) faded(ctx, soft(clamp(u * 5)) * (1 - u), () => {
      ctx.save()
      if (name) {
        ctx.beginPath()
        trace(ctx, grow(box, 40))
        trace(ctx, name)
        ctx.clip('evenodd')
      }
      ctx.strokeStyle = gold
      ctx.lineWidth = mix(wide ? 5 : 6, 2, u)
      ctx.beginPath()
      trace(ctx, grow(box, (wide ? 3 : 4) + quick(u) * (wide ? 9 : 18)))
      ctx.stroke()
      ctx.restore()
    })
  }
}

// ───── すみか（トップページ） ─────
/** ページの絵の、左上のしるし（ページの絵は 393 × 852 と同じ形） */
export const LOGO = [35, 82, 17] as const
export type Echoes = { appear?: number; hop?: number; sink?: number }
/** 上の段（高さ 125 まで）が出てくるのに押されて、ページが下がる長さ */
export const lowered = (most: number, size: number) => clamp(most - (1 - size) * 125, 0, most)
export const home = (ctx: Ctx, pictures: FilmPictures, { appear = 1, hop = 0, sink = 0 }: Echoes = {}) => {
  ctx.drawImage(pictures.page, 0, 0, 393, 852)
  echo(ctx, pictures.echo, 196, 654, 190, appear, hop, sink)
}

/** エコーが、しずんで、はねて、もう一度、小さくはねる */
const hops = (t: number, at: number): Echoes => {
  const jump = (from: number, length: number) => Math.sin(Math.PI * span(t, at + from, length))
  return { hop: jump(0.18, 0.5) + 0.5 * jump(0.82, 0.4), sink: Math.max(jump(0, 0.2), 0.8 * jump(0.67, 0.16), 0.7 * jump(1.21, 0.22)) }
}

// ───── はじまり ─────
// サロンのしるし（アプリのアイコン）が、電話の形にのびる。しるしのカメが画面の中をひと回りすると、そのあとから庭が現れる。
// カメは、ページの左上のしるしにもどる
export const OPENING = 6.2
const MORPH = 0.6, SWIM = 1, ROUND = 2.1, BACK = SWIM + ROUND - 0.1, ARRIVED = BACK + 0.42, FIRST_TURN = -2.13

/** logo … ページの左上のしるし。down … そのページが、時刻 t に、どれだけ下がっているか */
export const opening = (phone: Box, screen: Box, pictures: FilmPictures, paintHome: (ctx: Ctx, echoes: Echoes) => void, logo: readonly [number, number, number], down: (t: number) => number) => {
  const [cx, cy] = middle(screen), side = screen[3] * 0.425, top = cy - screen[3] * 0.035
  const start: Box = [cx - side / 2, top - side / 2, side, side, side * 0.235]
  const disc: Box = [cx - side * 0.3735, top - side * 0.3735, side * 0.747, side * 0.747, side * 0.3735]
  // アイコンの絵の中の、しるしの輪（まんなかは、ほんの少し左上）
  const mark = side * 0.2803, mx = cx - side * 0.0112, my = top - side * 0.0107
  const a = screen[2] * 0.285, b = screen[3] * 0.3, brush = screen[2] * 0.5
  const way = (t: number) => settle(t, MORPH, 0.62, 0.3, 0.012)
  const turned = (t: number) => FIRST_TURN + Math.PI * 2 * soft(span(t, SWIM, ROUND))
  const orbit = (at: number): Spot => [cx + a * Math.cos(at), cy + b * Math.sin(at)]
  const echoes = (t: number) => ({ ...hops(t, ARRIVED + 0.1), appear: pop(t, SWIM + ROUND * 0.74, 1.3) })
  return {
    body: (t: number) => mixBox(start, phone, way(t)),
    /** 画面（はじめは、しるしの白い丸） */
    view: (t: number) => mixBox(disc, screen, way(t)),
    paint: (ctx: Ctx, t: number) => {
      ctx.fillStyle = '#fff'
      ctx.fillRect(screen[0], screen[1], screen[2], screen[3])
      const late = t - 0.16
      if (late < SWIM) return
      if (late > SWIM + ROUND) return paintHome(ctx, echoes(t))
      // カメの少しうしろを、太い筆がついていく。筆のあと（丸のつながり）の中にだけ、庭を描く
      const now = turned(late), r = brush * (quick(span(late, SWIM, 0.55)) + 0.45 * soft(span(late, SWIM + ROUND * 0.4, ROUND * 0.5)))
      ctx.save()
      ctx.beginPath()
      for (let at = FIRST_TURN; ; at = Math.min(at + 0.14, now)) {
        const [x, y] = orbit(at)
        ctx.moveTo(x + r, y)
        ctx.arc(x, y, r, 0, Math.PI * 2)
        if (at >= now) break
      }
      ctx.clip()
      paintHome(ctx, echoes(t))
      ctx.restore()
    },
    over: (ctx: Ctx, t: number) => {
      const swum = t - MORPH, place = logo[1] + down(t), leave = inOut(span(t, MORPH - 0.08, 0.62)), back = inOut(span(t, BACK, ARRIVED - BACK))
      faded(ctx, 1 - span(t, MORPH - 0.12, 0.1), () => {
        icon(ctx, pictures.icon, cx, top, side)
        write(ctx, 'めぐる', cx, top + side * 0.5 + 62, 52, ink, 'center')
      })
      if (t < MORPH - 0.14) return
      ring(ctx, mx, my, mark * (1 + 0.55 * quick(span(t, MORPH, 0.6))), 1.9 * soft(span(t, MORPH - 0.1, 0.9)), 1 - span(t, MORPH + 0.1, 0.34))
      if (t > ARRIVED) {
        const p = span(t, ARRIVED, 0.5)
        if (p < 1) faded(ctx, 1 - p, () => {
          ctx.strokeStyle = rim
          ctx.lineWidth = 3
          ctx.beginPath()
          ctx.arc(logo[0], place, logo[2] * (1 + quick(p) * 1.3), 0, Math.PI * 2)
          ctx.stroke()
        })
        return
      }
      // 左へ泳ぐときは、紙の人形のように、くるりと裏がえる。線のように細くなる前に、向きを変える
      const now = turned(t), [ox, oy] = orbit(now), vx = -a * Math.sin(now), vy = b * Math.cos(now), v = Math.hypot(vx, vy), out = leave * (1 - back)
      const ahead = clamp((vx / v) * 4, -1, 1), facing = mix(1, Math.sign(ahead) * Math.max(0.55, Math.abs(ahead)), out), nose = Math.atan2(vy, Math.abs(vx)) * 0.62
      const x = mix(mix(mx + TURTLE_IN_MARK[0] * mark, ox, leave), logo[0], back), y = mix(mix(my + TURTLE_IN_MARK[1] * mark, oy, leave), place, back) - Math.sin(Math.PI * back) * 24
      const size = mix(mix(mark, screen[2] * 0.165, leave), logo[2] * 0.72, back)
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(facing, 1)
      turtle(ctx, size, nose * out, Math.sin(swum * 13) * out, leave)
      ctx.restore()
    },
  }
}

// ───── ホーム画面と、おわり ─────
type Place = {
  /** アプリの大きさ・角の丸み・1 つめのまんなか・間 */
  size: number; r: number; x: number; y: number; stepX: number; stepY: number
  /** 前から並んでいる数。めぐるは、その次 */
  count: number
  /** 下の段。each で、アプリを置く */
  dock: (ctx: Ctx, each: (n: number, x: number, y: number) => void) => void
  /** おわりに、大きく見せるところ */
  large: readonly [x: number, y: number, size: number]
}
const FLY = 0.16, FLIGHT = 0.9, LANDED = FLY + FLIGHT
/** スマートフォンの画面（幅 393px）で、端末を見せる幅 */
export const WIDTH = 372
/** 最後に押してから、できあがりの言葉が出るまで */
export const SETTLED = LANDED + 0.15

/**
 * press … 最後のボタンを押した時刻。from … そのときの、アイコンの場所と大きさ。
 * from が関数なら、ひらいているページ（それを描く関数）が、そのまま小さくなって、アイコンになる
 */
export const ending = (phone: Box, screen: Box, place: Place, pictures: FilmPictures, press: number, [done, open, self]: Beat[], from: readonly [number, number, number] | ((ctx: Ctx, t: number) => void), paintHome: (ctx: Ctx, echoes: Echoes) => void) => {
  const seat = (n: number): Spot => [place.x + (n % 4) * place.stepX, place.y + Math.floor(n / 4) * place.stepY]
  const [hx, hy] = seat(place.count), [lx, ly, large] = place.large, [cx, cy] = middle(screen)
  const farthest = Math.hypot(Math.max(hx - screen[0], screen[0] + screen[2] - hx), Math.max(hy - screen[1], screen[1] + screen[3] - hy)) + 4
  const landed = press + LANDED, opens = open.press + AFTER
  /** もう一度、ブラウザの画面。ここからは、自分で押す番 */
  const back = self.from - 0.55
  const grown = (t: number) => settle(t, open.from + 0.1, 0.7, 0.34, 0.03)
  /** 庭の開きぐあい */
  const opened = (t: number) => (typeof from === 'function' && t < done.from ? 1 - inOut(span(t, press + AFTER, 0.8)) : settle(t, opens, 0.6, 0.34, 0.01))
  return {
    near: { x: cx, y: 0, w: phone[2], h: 430, near: WIDTH / phone[2] } as Shot,
    /** 庭がひらいたら、エコーの近くへ */
    cuts: [[opens, 0.95, { x: cx, y: screen[1] + screen[3] * 0.71, w: 330, h: 330, near: 1.15 }]] as Cut[],
    back,
    touch: { press: open.press, at: [lx + large * 0.22, ly + large * 0.08] } as Touch,
    paint: (ctx: Ctx, t: number) => {
      if (t < press || t > back) return
      const here = soft(span(t, press + 0.16, 0.3)), leaving = open.from + 0.04
      faded(ctx, here, () => {
        ctx.fillStyle = leaf
        ctx.fillRect(screen[0], screen[1], screen[2], screen[3])
      })
      if (t < leaving + 0.9) {
        const each = (n: number, x: number, y: number) => {
          const s = pop(t, press + 0.3 + n * 0.024, 1.1) * (1 - slowStart(span(t, leaving + (TILES.length - n) * 0.02, 0.3)))
          if (s < 0.01) return
          const z = place.size * s
          plate(ctx, [x - z / 2, y - z / 2, z, z, place.r * s], tile)
          glyph(ctx, TILES[n], x, y, z * 0.52, line, 1.7)
        }
        for (let n = 0; n < place.count; n++) each(n, ...seat(n))
        faded(ctx, here, () => place.dock(ctx, each))
      }
      // 深い緑が、アイコンのうしろから、いちばん遠い角まで広がる
      const flood = soft(span(t, open.from, 0.8)) * farthest
      if (flood > 0) {
        round(ctx, hx, hy, flood + 16, 'rgba(251,248,238,.6)')
        round(ctx, hx, hy, flood, garden)
      }
    },
    over: (ctx: Ctx, t: number) => {
      const flies = typeof from === 'function' ? null : from
      if (t < press + (flies ? 0.05 : AFTER) || t > back) return
      const fly = flies ? inOut(span(t, press + FLY, FLIGHT)) : 1, up = flies ? Math.sin(Math.PI * span(t, press + 0.05, LANDED)) : 0, g = grown(t)
      const land = Math.sin(Math.PI * span(t, landed - 0.1, 0.3)) * 0.1, p = pushed(t, open.press), o = opened(t)
      const [fx, fy, small] = flies ?? [hx, hy, place.size]
      const x = mix(mix(fx, hx, fly), lx, g), y = mix(mix(fy, hy, fly) - up * 40, ly, g)
      const size = mix(mix(small, place.size, fly) * (1 + 0.55 * up) * (1 - land), large, g) * (1 - 0.06 * p)
      const r = mix(mix(0.235, place.r / place.size, fly), 0.235, g) * size
      // 名前は、ひらく庭に押されて、下へ消える
      const box = mixBox([x - size / 2, y - size / 2, size, size, r], screen, o), closed = 1 - clamp(o * 5)
      faded(ctx, span(t, landed - 0.05, 0.25) * closed, () => write(ctx, 'めぐる', middle(box)[0], box[1] + box[3] + mix(13, 34, g), mix(13.5, 36, g), t > open.from + 0.13 ? '#fff' : ink, 'center'))
      shade(ctx, box, size * 0.06, size * 0.18, Math.max(up * 0.3, 0.24 * clamp(g)) * closed)
      if (o <= 0.002) icon(ctx, pictures.icon, x, y, size, r)
      else inside(ctx, box, () => {
        const s = Math.max(box[2] / screen[2], box[3] / screen[3]), [bx, by] = middle(box), shown = clamp(o * 2.6 - 0.15)
        if (shown < 1) {
          plate(ctx, box, '#faf7ee')
          ctx.drawImage(pictures.icon, box[0], by - box[2] / 2, box[2], box[2])
        }
        // 庭も、アイコンの大きさから広がる
        ctx.save()
        ctx.translate(bx, by)
        ctx.scale(s, s)
        ctx.translate(-cx, -cy)
        faded(ctx, shown, () => (typeof from === 'function' && t < done.from ? from(ctx, t) : paintHome(ctx, hops(t, opens + 0.84))))
        ctx.restore()
      })
      const half = place.size / 2
      call(ctx, t, done.from + 0.1, done.press, [hx - half, hy - half, place.size, place.size, place.r], [hx - 24, hy + half + 4, 48, 18, 6])
    },
  }
}
export const wholeOf = (phone: Box): Shot => ({ x: phone[0] + phone[2] / 2, y: phone[1] + phone[3] / 2, w: phone[2] + 20, h: phone[3] + 30, near: 9 })
export const veil = (ctx: Ctx, screen: Box, alpha: number, color: string = paper) => faded(ctx, alpha, () => {
  ctx.fillStyle = color
  ctx.fillRect(screen[0], screen[1], screen[2], screen[3])
})

// ───── メニューや一覧の行 ─────
/** 名前があれば、うすい文字。数なら、その長さの、うすい棒 */
export const row = (ctx: Ctx, x: number, y: number, words: string | number, color: string, size = 17) => {
  if (typeof words === 'string') write(ctx, words, x, y, size, color)
  else bar(ctx, x, y, words, color)
}
