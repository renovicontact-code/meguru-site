import { CanvasTexture } from 'three'
import type { Texture } from 'three'
import { finish, picture } from './art'
import type { Rest, Source } from './art'
import { BORDER, BOX, CORNERS, LEFT, lineAt, RIGHT } from './open-shape'

// ひらいた本の絵から、立体に貼る絵を作る。長さは、ひらいた本の絵（1492×1138 の箱）の px。
//   whole：ひらいた本の絵。角の金具の下だけは、金具をどけた紙と革にする（めくれる紙に、金具の絵が付いてこないように）
//   corners：どけた角の金具。絵のまん中を抜いて、四すみだけを寄せた 1 枚
//   bare：ページがまだ 1 枚も来ていない、表紙の内側。革のふちどりと、ふちまで広げた見返し

type Pen = CanvasRenderingContext2D
type Points = readonly (readonly [number, number])[]
type Art = HTMLImageElement | ImageBitmap

const { width, height } = BOX
/** 角の金具の絵の、すみ 1 つの大きさ */
export const CORNER = { wide: 280, tall: 245 }

function sheet(wide: number, tall: number, scale = 1): Pen {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(wide * scale)
  canvas.height = Math.round(tall * scale)
  const pen = canvas.getContext('2d')
  if (!pen) throw new Error('canvas')
  pen.scale(canvas.width / wide, canvas.height / tall)
  return pen
}
/** 絵のふちに、絵の外の色がまざらないように、色に透けぐあいを掛けた形で GPU へ送る。縮めかたがブラウザの絵と同じになるように、色は画面の数字のまま */
function pasted(pen: Pen): Texture {
  const { canvas } = pen
  const texture = new CanvasTexture(canvas)
  texture.premultiplyAlpha = true
  // GPU へ送ったら、手もとの絵は手放す
  texture.onUpdate = () => { canvas.width = 0; canvas.height = 0 }
  return finish(texture)
}
/** 中だけに描く（path は、ふちをたどる）。終わったら、元の描き方へもどす */
function within(pen: Pen, path: () => void, draw: () => void) {
  pen.save()
  pen.beginPath()
  path()
  pen.clip()
  draw()
  pen.restore()
}
const along = (pen: Pen, points: Points, dx = 0, dy = 0, go = false) => points.forEach(([x, y], i) => (i || go ? pen.lineTo(x + dx, y + dy) : pen.moveTo(x + dx, y + dy)))
/** 板のふちの線の、かたむき（下へ 1 進むごとの、右へのずれ） */
const slant = ({ edge }: { edge: Points }) => (edge[edge.length - 1][0] - edge[0][0]) / (edge[edge.length - 1][1] - edge[0][1])

/** 板の、角の丸いふち（左か右の半分）。foot：下のはし */
function board(pen: Pen, dir: -1 | 1, foot: number) {
  const side = dir < 0 ? LEFT : RIGHT
  const edge = (Y: number) => lineAt(side.edge, Y) - dir * 2
  const [high, round] = [BORDER.top + 2, 60]
  pen.moveTo(width / 2, high)
  pen.lineTo(edge(high) - dir * round, high)
  pen.quadraticCurveTo(edge(high), high, edge(high + round), high + round)
  pen.lineTo(edge(foot - round), foot - round)
  pen.quadraticCurveTo(edge(foot), foot, edge(foot) - dir * round, foot)
  pen.lineTo(width / 2, foot)
}
/** その外を消す */
function trim(pen: Pen, dir: -1 | 1, foot: number) {
  pen.globalCompositeOperation = 'destination-out'
  pen.beginPath()
  pen.rect(0, 0, width, height)
  board(pen, dir, foot)
  pen.fill('evenodd')
}
/** 角の金具の下になる、ページの束と革：すぐとなりを折りかえして続けた絵（絵の、そのすみのところだけ）。end：金具の、いちばんのど寄りのはし */
function underCorner(from: CanvasImageSource, scale: number, dir: -1 | 1, top: boolean, end: number): HTMLCanvasElement {
  const pen = sheet(CORNER.wide, CORNER.tall, scale)
  const side = dir < 0 ? LEFT : RIGHT
  pen.translate(dir < 0 ? 0 : CORNER.wide - width, top ? 0 : CORNER.tall - height)
  const lean = slant(side)
  const fold = top ? 222 : 893
  pen.save()
  pen.transform(1, 0, -2 * lean, -1, 2 * lean * fold, 2 * fold)
  pen.drawImage(from, 0, 0, width, height)
  pen.restore()
  if (top) return pen.canvas
  // 束の地の小口は、横に折りかえす（かどの高さに合わせて、少しかたむける）
  const X = end - 2 * dir
  const line = side.tail.map(([x, y]) => [y, x * dir] as const)
  const level = (x: number) => lineAt(line, x * dir)
  const [corner, foot] = [side.tail[side.tail.length - 1], side.foot[side.foot.length - 1]]
  const rise = (corner[1] - level(2 * X - corner[0])) / (corner[0] - X)
  within(pen, () => along(pen, [[X, level(X)], ...side.tail.filter(([x]) => (x - X) * dir > 0), foot, [foot[0], height], [X, height]]), () => {
    pen.transform(-1, -rise, 0, 1, 2 * X, rise * X)
    pen.drawImage(from, 0, 0, width, height)
  })
  return pen.canvas
}
/** 本の絵を写して、角の金具の下をうめる。blank：白い紙の本の絵（刷られた絵のときは、そこから写す） */
function withoutCorners(from: CanvasImageSource, scale: number, blank?: CanvasImageSource): Pen {
  const pen = sheet(width, height, scale)
  pen.drawImage(from, 0, 0, width, height)
  for (const { dir, top, inner, outer, beyond } of CORNERS) {
    const region = (outside: Points) => () => { along(pen, inner, dir, top ? -1 : 1); along(pen, [...outside].reverse(), 0, 0, true) }
    within(pen, region(outer), () => within(pen, () => board(pen, dir, BORDER.bottom), () => {
      const end = dir * Math.min(...inner.map(([x]) => x * dir))
      if (blank) pen.drawImage(blank, 0, 0, width, height)
      else pen.drawImage(underCorner(from, scale, dir, top, end), dir < 0 ? 0 : width - CORNER.wide, top ? 0 : height - CORNER.tall, CORNER.wide, CORNER.tall)
    }))
    within(pen, region(beyond), () => trim(pen, dir, BORDER.bottom))
  }
  return pen
}

/** 角の金具だけを、四すみに寄せた絵。from がないときは、金具の形の型（紙に落ちたかげは、入れない） */
function cornerSheet(from: CanvasImageSource | null, scale: number): Pen {
  const pen = sheet(CORNER.wide * 2, CORNER.tall * 2, scale)
  for (const { dir, top, line, inner, outer } of CORNERS) within(pen, () => {
    pen.translate(dir < 0 ? 0 : CORNER.wide * 2 - width, top ? 0 : CORNER.tall * 2 - height)
    along(pen, from ? inner : line)
    along(pen, [...outer].reverse(), 0, 0, true)
  }, () => (from ? pen.drawImage(from, 0, 0, width, height) : pen.fillRect(0, 0, width, height)))
  return pen
}

const HALF = 746       // 絵の左半分
const BARE = 0.75      // 表紙の内側の絵の細かさ（動いているあいだと、ひらいてすぐにしか見えない）
const BLANK = 0.4      // 手もとに残す、白い紙の本の絵の細かさ（金具の下の、ページの角にだけ使う）
const RIM = { side: 31, top: 31, foot: 14 }      // 革のふちどりの幅（左・上・下）

/** 表紙の内側：見返しは、inside のページに刷られた紙と模様を、革のふちどりまで広げる。革は、絵の左と下のふちの、まっすぐなところから */
function bareBoard(open: Art, inside: Art, worn: boolean): Pen {
  const pen = sheet(HALF, height, BARE)
  const lean = slant(LEFT)
  const edge = (Y: number) => lineAt(LEFT.edge, Y)
  const box = (x: number, y: number, wide: number, tall: number) => () => pen.rect(x, y, wide, tall)
  const rim: Points = [[edge(BORDER.top) + RIM.side, BORDER.top + RIM.top], [HALF, BORDER.top + RIM.top], [HALF, BORDER.bottom - RIM.foot], [edge(BORDER.bottom) + RIM.side, BORDER.bottom - RIM.foot]]

  // 見返し。描かれたページの天は、のどへ向かって下がっているので、その上の三角だけ、模様のくりかえし（46px ごと）にそって、左から写す
  within(pen, () => along(pen, rim), () => {
    pen.transform(1.1235, 0, 0, 1.0877, 740 - 740 * 1.1235, BORDER.top + RIM.top - 63 * 1.0877)
    const whole = (x: number, y = 0) => pen.drawImage(inside, x, y, 740, height)
    whole(8)
    whole(0)
    within(pen, () => along(pen, [[634, 40], [717, 40], [717, 120], [710, 116], [680, 96], [650, 76], [634, 68]]), () => whole(92))
    within(pen, () => along(pen, [[716, 40], [750, 40], [750, 138], [740, 134], [716, 119]]), () => { whole(8, -92); whole(0, -92) })
    // 模様の枠の右上の角は、左上の角を返して（傷んだ本では、左上の角の紙が破れている。枠もうすいので、そのまま）
    if (!worn) within(pen, () => along(pen, [[683, 89], [705, 89], [716, 100], [716, 126], [683, 126]]), () => { pen.transform(-1, 0, 0, 1, 882, 0); whole(0) })
  })
  // 革のきわの、かげ
  pen.beginPath()
  along(pen, [rim[1], rim[0], rim[3], rim[2]])
  for (const [wide, dark] of [[9, 0.1], [5, 0.16], [2.4, 0.3]]) { pen.lineWidth = wide; pen.strokeStyle = `rgba(58, 30, 12, ${dark})`; pen.stroke() }

  // 革のふちどり
  const leather = () => pen.drawImage(open, 0, 0, width, height)
  const [high, low] = [245, 885]                 // 左のふちの、まっすぐに描かれているところ
  const [near, far] = [205, 610]                 // 下のふちの、まっすぐに描かれているところ
  const foot = BORDER.bottom - RIM.foot
  const outside = edge(BORDER.bottom)
  for (const [from, to, fold] of [[outside, near + 1, near], [far - 1, HALF, far], [near, far, 0]]) within(pen, box(from, foot, to - from, BORDER.under - foot), () => {
    if (fold) pen.transform(-1, 0, 0, 1, 2 * fold, 0)
    leather()
  })
  // 上のふちは、左のふちを横に寝かせる
  for (const fold of [640, 0]) within(pen, box(fold || edge(BORDER.top), BORDER.top, fold ? HALF - fold : 641 - edge(BORDER.top), RIM.top), () => {
    if (fold) pen.transform(-1, 0, 0, 1, 2 * fold, 0)
    pen.transform(0, 1, 1, -lean, -high, BORDER.top - edge(0))
    leather()
  })
  within(pen, () => along(pen, [[edge(BORDER.top) - 1, BORDER.top], rim[0], rim[3], [edge(BORDER.bottom) - 1, BORDER.bottom]]), () => {
    for (const [from, to, fold] of [[0, high + 1, high], [low - 1, height, low], [high, low, 0]]) within(pen, box(0, from, HALF, to - from), () => {
      if (fold) pen.transform(1, 0, -2 * lean, -1, 2 * lean * fold, 2 * fold)
      leather()
    })
  })
  trim(pen, -1, BORDER.under)
  return pen
}

/** ページに貼る絵と、角の金具（金具のきわの、細い紙のふちも付いている） */
export type PageArt = { whole: Texture; corners: Texture }
export type OpenArt = PageArt & { shape: Texture; bare: Texture; blank: HTMLCanvasElement }

/** 絵や文字の刷られた見開き（ひらいた本の絵ごと）を、立体に貼る絵にする */
export const printed = (spread: CanvasImageSource, blank: HTMLCanvasElement): PageArt => ({ whole: pasted(withoutCorners(spread, 1, blank)), corners: pasted(cornerSheet(spread, 1)) })

export async function openArt(sources: { open: Source; inside: Source }, worn: boolean, rest?: Rest): Promise<OpenArt> {
  const [open, inside] = await Promise.all([picture(sources.open), picture(sources.inside)])
  const scale = open.width / width
  if (rest) await rest()
  const whole = withoutCorners(open, scale)
  if (rest) await rest()
  const corners = cornerSheet(open, scale)
  const bare = bareBoard(open, inside, worn)
  const blank = sheet(width, height, BLANK)
  blank.drawImage(whole.canvas, 0, 0, width, height)
  for (const art of [open, inside]) if ('close' in art) art.close()
  return { whole: pasted(whole), corners: pasted(corners), shape: pasted(cornerSheet(null, 0.5)), bare: pasted(bare), blank: blank.canvas }
}
