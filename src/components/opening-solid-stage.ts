// 立体の学びの書を、物語の画面に置くところ：本を描く canvas の場所と大きさ・ひらいた本の下の影・本についていくひらめき。
// はじめに降ってきてひらく本（opening-solid.ts）と、おわりにとじる本（opening-solid-close.ts）で、同じものを使う。
// 影とひらめきは、学びのページで手に取っていた本がひらくとき（OpeningStorybook.tsx の LearningBookOpening）も、同じもの。
import { clearCanvas } from '@/archive/book3d/gpu'
import { span } from '@/lib/book-spin'
import { coverSpot, standIn } from '@/lib/book-swing'
import type { Swing } from '@/lib/book-swing'
import type { OpeningBook } from '@/lib/opening-book3d'

/** 表紙の絵の幅（描く部品の長さの単位） */
export const WIDTH = 777

/** canvas の場所と大きさ（画面の px） */
export type Window3d = { left: number; top: number; wide: number; tall: number }

const element = (parent: Element, name = '') => {
  const made = document.createElement('span')
  if (name) made.className = name
  parent.append(made)
  return made
}
/** 本の箱の左上から、x・y（箱の幅を 1 とした長さ）だけ動かす */
const shift = (item: HTMLElement | null, { x, y }: { x: number; y: number }) => { if (item) item.style.translate = `${(x * 100).toFixed(3)}cqw ${(y * 100).toFixed(3)}cqw` }

/** ひらいた本の下の影。ひらいた本の絵（.opening-book-open）が落とす影と同じものを、とじ目で左右に分けて、表紙の動きに合わせて濃くする（とじた本の影は、本といっしょに描かれて、消えていく） */
export function createOpenShadow(host: Element) {
  const shadow = element(host, 'opening-solid-shadow')
  const [right, left] = ['is-right', 'is-left'].map((side) => element(shadow, side))
  for (const half of [right, left]) element(element(half)).append(document.createElement('i'))
  return {
    /** 本の姿に合わせる。much：ぜんたいの濃さ */
    write: (swing: Swing, much = 1) => {
      const { cover } = swing.spread
      shift(shadow, swing)
      right.style.opacity = (much * span(10, 70, cover)).toFixed(3)
      left.style.opacity = (much * span(120, 180, cover) ** 2).toFixed(3)
    },
    remove: () => shadow.remove(),
  }
}

/** 本の手前の、紋章のひらめきと、とじ目のひらめきを、ひらいていく本について動かす。front：その入れもの・emblem：表紙の絵の中の紋章（%）・deep：本の厚み */
export function moveFlashes(front: Element | null, swing: Swing, emblem: { x: number; y: number }, deep: number) {
  const one = (name: string) => front?.querySelector<HTMLElement>(name) ?? null
  shift(one('.opening-cover-flare'), coverSpot(swing, emblem.x, emblem.y, deep))
  shift(one('.opening-flash'), swing)
}

export function createSolidStage(host: HTMLElement, { canvas, book }: OpeningBook) {
  const shadow = createOpenShadow(host)
  let frame = ''
  return {
    /** 本と、その手前に重ねるもの（over）を置く */
    put: (...over: HTMLElement[]) => { host.append(canvas, ...over) },
    /** area：本の箱の、画面の中での場所。over：canvas にぴったり重ねるもの */
    fit: (area: DOMRect, { left: x, top: y, wide, tall }: Window3d, ...over: HTMLElement[]) => {
      // 画面の点にそろえて置く（ずれると、ぼやける）
      const dots = window.devicePixelRatio || 1
      const [px, py] = [Math.round(x * dots) / dots, Math.round(y * dots) / dots]
      for (const { style: to } of [canvas, ...over]) {
        to.left = `${(px - area.x).toFixed(3)}px`
        to.top = `${(py - area.y).toFixed(3)}px`
        to.width = `${wide}px`
        to.height = `${tall}px`
      }
      const place = { ...standIn(area, px, py), roomWidth: wide, roomHeight: tall }
      // 同じ大きさなら作りなおさない（canvas の大きさを書くと、描いた絵が消える）
      const key = JSON.stringify(place)
      if (key !== frame) book.resize(place)
      frame = key
    },
    shade: shadow.write,
    remove: (...over: HTMLElement[]) => { shadow.remove(); for (const item of over) item.remove(); clearCanvas(canvas) },
  }
}
export type SolidStage = ReturnType<typeof createSolidStage>
