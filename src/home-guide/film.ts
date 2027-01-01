// 「ホーム画面に追加する方法」の動画。時刻 t の 1 枚を、canvas に描く（約束は types.ts）。
// ここにあるのは、時刻の割りふりと、カメラと、手。画面の中は iphone.ts・android.ts、共通の場面は parts.ts、絵は drawings.ts、道具は kit.ts。
import { android } from './android'
import type { Android } from './android'
import { hand } from './drawings'
import { iphone } from './iphone'
import type { IPhone } from './iphone'
import { aim, calm, clamp, faded, gold, inOut, inside, mix, mixCamera, paper, plate, quick, shade, SHELL, slowStart, soft, span, trace } from './kit'
import type { Box, Camera, Ctx } from './kit'
import { OPENING, SETTLED } from './parts'
import type { Beat, Spot, Touch } from './parts'
import { stepsOf } from './steps'
import type { Step, Word } from './steps'
import type { Film, FilmName, FilmPictures, FilmView } from './types'

// ───── 時刻（言葉から決まる） ─────
const letters = (words: Word[] = []) => words.reduce((sum, word) => sum + (typeof word === 'string' ? word.length : 'press' in word ? word.press.length : 1), 0)
/** 指がふれてから、次の言葉まで。次に押すところは、そのあいだに、すべって着く */
const AFTER_PRESS = 1
/** 庭がひらいてから、「こんどは、ご自分で」まで */
const GARDEN = 3.1
/** 言葉が出てから、指がふれるまで。小さな字の、ひとことも読み終わる長さ。press のほかは、その絵を見せる長さ */
const reading = ({ kind, say, note, push }: Step) => {
  if (kind === 'title') return OPENING
  if (kind === 'done') return 5
  if (kind === 'open') return 3.2
  if (kind === 'self') return 4
  return push ? 6.8 : clamp((letters(say) + letters(note)) / 4.6 - AFTER_PRESS, 2.6, 5.6)
}

const plan = (steps: Step[]) => {
  let from = 0
  return steps.map((step, n): Beat => {
    const beat = { from, press: from + reading(step) }
    from = beat.press + (step.kind === 'open' ? GARDEN : step.kind !== 'press' ? 0 : steps[n + 1].kind === 'press' ? AFTER_PRESS : SETTLED)
    return beat
  })
}

// ───── 手 ─────
const COME = 0.5, REST = 0.45
const BEGIN_SIZE = { width: 393, height: 440 }
/** 手と、押したときの輪。place は、端末の中の場所を、画面の px になおす */
const drawHand = (ctx: Ctx, t: number, { press, at, push, turn = 0 }: Touch, place: (spot: Spot) => Spot, size: number) => {
  const come = (push ? push.from - 0.3 : press - REST) - COME, leave = press + 0.18
  if (t < come || t > leave + 0.45) return
  const into = span(t, come, COME), away = 1 - quick(into), gone = span(t, leave, 0.4), far = slowStart(gone)
  const tap = (from: number, until: number) => quick(span(t, from - 0.03, 0.1)) * (1 - soft(span(t, until, 0.22)))
  let spot = at, down = tap(press, press + 0.12), bow = Math.sin(Math.PI * quick(into)) * 15
  if (push) {
    const [x, y] = push.at, lift = y - push.by(push.until), u = inOut(span(t, push.until + 0.06, 0.86))
    spot = t < push.until ? [x, y - push.by(t)] : [mix(x, at[0], u), mix(lift, at[1], u)]
    bow += Math.sin(Math.PI * u) * 12
    down = Math.max(down, tap(push.from, push.until))
    trail(ctx, place([x, y]), place(spot), size, tap(push.from, push.until + 0.05))
  }
  const [x, y] = place(spot)
  const u = span(t, press, 0.5)
  if (u > 0 && u < 1) faded(ctx, (1 - u) ** 1.2, () => {
    ctx.strokeStyle = gold
    ctx.lineWidth = mix(5, 1.5, u) * size
    ctx.beginPath()
    ctx.arc(...place(at), (8 + 24 * quick(span(t, press, 0.32))) * size, 0, Math.PI * 2)
    ctx.stroke()
  })
  hand(ctx, x + (away * 78 + bow + far * 40) * size, y + (away * 104 - bow * 0.6 + far * 62) * size, size * (1 - 0.07 * down), soft(clamp(into * 2.4)) * (1 - soft(gone)), turn + away * 0.22 + far * 0.08)
}
/** 押し上げた指の、あと */
const trail = (ctx: Ctx, [x, from]: Spot, [, to]: Spot, size: number, alpha: number) => {
  if (from - to < 2) return
  const fade = ctx.createLinearGradient(0, from, 0, to)
  fade.addColorStop(0, 'rgba(200,157,83,0)')
  fade.addColorStop(1, 'rgba(200,157,83,.75)')
  faded(ctx, alpha, () => {
    ctx.strokeStyle = fade
    ctx.lineWidth = 13 * size
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(x, from)
    ctx.lineTo(x, to)
    ctx.stroke()
  })
}

// ───── 字幕やボタンのある、上と下のはしを、紙の色へ溶かす ─────
const PAPER = [[0, 0], [0.35, 0.3], [0.7, 0.82], [1, 1]].map(([at, alpha]) => [at, `rgba(232,225,207,${alpha})`] as const)
/** 高さ from から to へ、だんだん紙の色になる。end まで、そのまま紙の色 */
const melt = (ctx: Ctx, width: number, from: number, to: number, end: number, strength: number) => faded(ctx, strength, () => {
  const fade = ctx.createLinearGradient(0, from, 0, to)
  for (const [at, color] of PAPER) fade.addColorStop(at, color)
  ctx.fillStyle = fade
  ctx.fillRect(0, from, width + 1, to - from)
  // つぎめに、うしろの色の線が出ないように、少し重ねる
  ctx.fillStyle = paper
  ctx.fillRect(0, to - 1, width + 1, end - to + 1)
})
const edges = (ctx: Ctx, { width, height, stage }: FilmView, [, y, , h]: Box, camera: Camera) => {
  const top = camera.y + y * camera.k, low = stage.y + stage.height
  if (low < height - 1) melt(ctx, width, low - Math.min(52, stage.height * 0.13), low, height + 1, clamp((top + h * camera.k - low + 8) / 24))
  if (stage.y > 1) melt(ctx, width, stage.y + 10, -stage.y * 0.6, -stage.y * 0.6, 0.9 * clamp((stage.y - top) / 40))
}

// ───── 1 本 ─────
export const createFilm = (name: FilmName, pictures: FilmPictures): Film => {
  const beats = plan(stepsOf(name)), end = beats[beats.length - 1].press, [phone, ...kind] = name.split('-')
  const scene = phone === 'iphone' ? iphone(kind.join('-') as IPhone, beats, pictures) : android(kind[0] as Android, beats, pictures)
  return {
    duration: end,
    // はじまりは、エコーの立つ庭。そのほかは、手が届いたところ
    steps: beats.map(({ from, press }, n) => ({ from, still: press - (n ? 0.1 : 1.1) })),
    draw: (ctx, time, view) => {
      const t = clamp(time, 0, end), { stage, scale } = view
      const camera = scene.cuts.reduce<Camera | null>((now, [at, length, shot]) => {
        const next = aim(shot, scene.phone, view)
        return now ? mixCamera(now, next, calm(span(t, at, length))) : next
      }, null)!
      // 線の太さや端の形を、次の 1 枚に残さない
      ctx.save()
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
      ctx.globalAlpha = 1
      ctx.fillStyle = paper
      // 大きさが半端なとき、右と下のはしの点も、うまるように
      ctx.fillRect(0, 0, view.width + 1, view.height + 1)
      ctx.save()
      ctx.translate(camera.x, camera.y)
      ctx.scale(camera.k, camera.k)
      const body = scene.body(t), screen = scene.view(t)
      shade(ctx, body, 16, 44, 0.17)
      plate(ctx, body, SHELL)
      inside(ctx, screen, () => scene.paint(ctx, t))
      ctx.strokeStyle = 'rgba(20,35,58,.09)'
      ctx.lineWidth = 1.6
      ctx.beginPath()
      trace(ctx, screen)
      ctx.stroke()
      scene.over(ctx, t)
      ctx.restore()
      edges(ctx, view, body, camera)
      const touch = scene.touches.find(({ press }) => t < press + 0.65)
      if (touch) drawHand(ctx, t, touch, ([x, y]) => [camera.x + x * camera.k, camera.y + y * camera.k], clamp(Math.min(stage.width / BEGIN_SIZE.width, stage.height / BEGIN_SIZE.height), 0.62, 1.7))
      ctx.restore()
    },
  }
}
