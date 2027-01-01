// 立体の学びの書（opening-solid.ts）のまわりの光：触れたところの光・光の輪・本をなでてみせる「光の指」・金具のきらめき。
// 明るさは、どれも時刻から計算して毎フレーム書く（CSS のアニメーションは、Safari で光ったまま固まって見えることがあった）。
import type { SolidPose } from '@/archive/book3d'
import { HALF_TALL, bell, easeInOut, easeOut, project, span, turned } from '@/lib/book-spin'
import { OPENING_BOOK_ART } from '@/lib/opening-assets'

/** 光の指が本をなでる動き（秒）：あらわれる・横切る・消える */
export const STROKE = { in: 0.26, across: 0.62, out: 0.32 }
/** 光の指。x0 から x1 へなでる（画面の px）。cut：とちゅうでやめた時刻 */
export type Stroke = { at: number; x0: number; x1: number; y: number; radius: number; cut: number }
export const strokeAlong = (p: number) => p * p * (1.6 - 0.6 * p)
/** 紋章がひらめく長さ（秒） */
export const GLINT_SECONDS = 0.7

const TAIL = 6
const FINGER = 44
const FINGER_FADE = 320
const RING_MS = 520

// きらめき：表 7 か所・裏 4 か所（表紙の絵の %。裏は、裏から見た左はしから）と、小さな金具の面の向き（横・縦の度）。
// その面が、左上の明かりを返す向きになったときに光る。どれも、板のふちより内側の、金具の上：四隅の角金具の巻いたところ・矢印・硬貨・亀の頭
const STARS = [
  [90.1, 12.5, 24, 30, 1], [16.7, 86.9, -8, 12, 1], [91, 86.9, 34, 40, 1], [17, 12.3, 6, 26, 1], [51, 22.9, 40, 30, 1], [50, 33, 28, 22, 1], [71, 39.2, 14, 34, 1],
  [83, 12.3, 24, 20, -1], [8.8, 86.9, -14, 26, -1], [83.1, 86.9, 10, 34, -1], [46.7, 40.1, 30, 16, -1],
] as const
const LAMP = [-0.176, 0.255, 0.951]
/** とじて休んでいる本：表の 7 か所が、絵の本の表紙（opening-assets.ts の glints）と同じ順と間合いで、ひとつずつきらめく（秒） */
const RESTING = { period: 2.2, late: [0.1, 0.65, 1.2, 1.65, 1.45, 0.35, 0.95] }
const RAD = Math.PI / 180

const light = (parent: HTMLElement | null, name: string) => {
  const element = document.createElement('i')
  element.className = name
  element.style.opacity = '0'
  parent?.append(element)
  return element
}
const shine = (element: HTMLElement, opacity: number, transform: () => string) => {
  const value = opacity > 0.002 ? opacity.toFixed(3) : '0'
  if (value !== '0') element.style.transform = transform()
  if (element.style.opacity !== value) element.style.opacity = value
}
const disc = (element: HTMLElement, x: number, y: number, radius: number, opacity: number) => shine(element, opacity, () => (
  `translate3d(${(x - radius).toFixed(1)}px, ${(y - radius).toFixed(1)}px, 0) scale(${(radius / 50).toFixed(3)})`
))

/** 触れたところの光（layer は画面いっぱいの入れもの） */
export function createTouchLights(layer: HTMLElement | null) {
  const tail = Array.from({ length: TAIL }, () => light(layer, 'opening-touch is-tail'))
  const guide = light(layer, 'opening-touch')
  const finger = light(layer, 'opening-touch')
  const ring = light(layer, 'opening-touch is-ring')
  let held: { x: number; y: number; off: number } | null = null
  let rung: { x: number; y: number; at: number } | null = null
  const end = STROKE.in + STROKE.across
  // 光の指の通り道。なでおえたら、少し先まで流れて消える
  const path = (stroke: Stroke, time: number) => {
    const p = span(STROKE.in, end, time)
    return {
      x: stroke.x0 + (stroke.x1 - stroke.x0) * strokeAlong(p) - 60 * easeOut(span(end, end + STROKE.out, time)),
      y: stroke.y + 6 * Math.sin(p * Math.PI),
    }
  }
  return {
    press: (x: number, y: number) => { held = { x, y, off: 0 } },
    move: (x: number, y: number) => { if (held) { held.x = x; held.y = y } },
    leave: (now: number) => { if (held && !held.off) held.off = now },
    ring: (x: number, y: number, at: number) => { rung = { x, y, at } },
    write: (now: number, stroke: Stroke | null) => {
      const fading = held ? 1 - span(0, FINGER_FADE, held.off ? now - held.off : 0) : 0
      disc(finger, held?.x ?? 0, held?.y ?? 0, FINGER, 0.9 * fading)
      if (fading <= 0) held = null
      const q = rung ? span(0, RING_MS, now - rung.at) : 1
      disc(ring, rung?.x ?? 0, rung?.y ?? 0, 14 + 62 * easeOut(q), 0.85 * (1 - easeInOut(q)))
      if (q >= 1) rung = null
      const s = stroke ? (now - stroke.at) / 1000 : 0
      const bright = stroke ? easeOut(span(0, 0.22, s)) * (1 - easeInOut(span(end - 0.04, end + STROKE.out, s))) * (stroke.cut ? 1 - span(0, 180, now - stroke.cut) : 1) : 0
      const head = stroke ? path(stroke, s) : { x: 0, y: 0 }
      disc(guide, head.x, head.y, (stroke?.radius ?? 0) * (1.25 - 0.25 * easeOut(span(0, STROKE.in, s))), bright)
      tail.forEach((element, index) => {
        const time = s - 0.032 * (index + 1)
        const at = stroke && time >= STROKE.in ? path(stroke, time) : head
        disc(element, at.x, at.y, (stroke?.radius ?? 0) * (0.86 - 0.11 * index), bright * span(4, 26, Math.abs(at.x - head.x)) * (0.62 - 0.09 * index))
      })
    },
    remove: () => { for (const element of [...tail, guide, finger, ring]) element.remove() },
  }
}

/** 表紙の金具のきらめき。box は、本を描く canvas にぴったり重ねる */
export function createStars() {
  const box = document.createElement('span')
  box.className = 'opening-solid-stars'
  const stars = STARS.map(() => light(box, ''))
  const emblem = light(box, 'is-emblem')
  return {
    box,
    /** origin：canvas の中の、絵の表紙のまん中・unit：絵の表紙の幅（px）・name：「学びの書」と読んでからの秒（まだなら負）・rest：とじて休みはじめてからの秒（物語のおわりだけ） */
    write: (now: number, pose: SolidPose, origin: { x: number; y: number }, unit: number, deep: number, name: number, rest?: number) => {
      const size = unit * pose.scale
      const roll = -(pose.lean ?? 0) * RAD
      /** 表紙（裏表紙）の絵の % の場所が、canvas の中のどこに見えるか */
      const spot = (px: number, py: number, side: number) => {
        const [x, low] = project([(px / 100 - 0.5) * side, (0.5 - py / 100) * HALF_TALL * 2, (deep / 2 + 0.015) * side], pose.turn, pose.tilt, deep, 4 * (pose.spread?.lens ?? 1))
        const y = low + (pose.rise ?? 0) / 777
        return `translate3d(${(origin.x + (x * Math.cos(roll) - y * Math.sin(roll)) * size).toFixed(1)}px, ${(origin.y + pose.y - (x * Math.sin(roll) + y * Math.cos(roll)) * size).toFixed(1)}px, 0) translate(-50%, -50%)`
      }
      const facing = turned([0, 0, 1], pose.turn, pose.tilt)[2]
      const solid = (1 - pose.flat) * (1 - span(0, 0.2, pose.glow ?? 0))
      STARS.forEach(([px, py, across, along, side], index) => {
        const a = across * RAD
        const b = along * RAD
        const [x, y, z] = turned([Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b) * side], pose.turn, pose.tilt)
        const flash = span(0.955, 0.995, x * LAMP[0] + y * LAMP[1] + z * LAMP[2])
        const own = rest === undefined
          ? 0.55 * Math.max(0, Math.sin((now / 1000) * (1.3 + 0.13 * index) + index * 1.9)) ** 6
          : bell((((rest + RESTING.period * 0.6 - (RESTING.late[index] ?? 0)) % RESTING.period) / RESTING.period - 0.6) / 0.4, 0.45)
        const bright = span(0.12, 0.4, facing * side) * solid * Math.min(1, flash + own)
        shine(stars[index], bright, () => `${spot(px, py, side)} scale(${((0.5 + 0.7 * bright) * Math.min(1.5, size / 230)).toFixed(3)}) rotate(${(20 * flash).toFixed(1)}deg)`)
      })
      const p = span(0, GLINT_SECONDS, name)
      const bright = bell(p, 0.4) * span(0, 0.3, facing) * solid
      shine(emblem, bright, () => `${spot(OPENING_BOOK_ART.emblem.x, OPENING_BOOK_ART.emblem.y, 1)} scale(${((0.35 + 0.65 * bright) * pose.scale).toFixed(3)}) rotate(${(45 * p).toFixed(1)}deg)`)
    },
  }
}
