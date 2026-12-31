import { dice, flyleaf } from './shape'
import type { Sheet } from './shape'

// 立体の学びの書の、紙まわりの絵（ページの束の横・奥付・花布・見返し・影）。その場で描く。

export type InkBand = { colour: string; share: number }
export type ColophonRow = { label: string; value: string; note?: string; strong?: boolean }
export type Colophon = { title: string; binding: string | null; rows: ColophonRow[]; seal: string }

function sheet(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('canvas')
  return [canvas, context]
}

/** 何枚めの紙が、どの資産のページか。表紙側から順に、割合（または枚数）どおりに分ける */
function inkOfSheets(inks: InkBand[], count: number): (string | null)[] {
  const total = inks.reduce((sum, ink) => sum + ink.share, 0)
  const colours: (string | null)[] = Array(count).fill(null)
  if (!total) return colours
  let at = 0
  let from = 0
  for (const ink of inks) {
    at += ink.share
    const to = Math.round((at / total) * count)
    colours.fill(ink.colour, from, to)
    from = to
  }
  return colours
}

/** 紙が、どれだけ 1 枚ずつはなれて見えるか（1＝薄い冊子・0＝束になった本） */
export const loose = (count: number) => Math.min(1, Math.max(0, (46 - count) / 34))

/**
 * ページの束の横：紙 1 枚を 1 本の線で描き、そのページの資産の色で染める。横＝束の厚み（左が表紙側）・縦＝紙にそった向き。depth は束の厚み（px）。
 * 線は、枚数がいくつでも紙の数だけある。細かくて見分けられない枚数になると、溶け合って、4 色の割合と紙の筋に見える。
 */
export function pageEdges(inks: InkBand[], sheets: Sheet[], wear: number, depth: number): HTMLCanvasElement {
  const worn = wear > 0
  const width = sheets.length > 320 ? 2048 : 1024
  const height = 256
  const [canvas, context] = sheet(width, height)
  const random = dice(7)
  const paper = ['#f3e7ca', '#c9ae7d', '#b09163'][wear]
  context.fillStyle = paper
  context.fillRect(0, 0, width, height)
  // すきまは、紙がはなれて見える薄い冊子では濃いかげ、束になった本では細い筋
  const apart = loose(sheets.length)
  const blank = flyleaf(sheets.length) * width
  const colours = inkOfSheets(inks, sheets.length)
  sheets.forEach(({ from, to }, i) => {
    const x = from * width
    const next = i < sheets.length - 1 ? sheets[i + 1].from * width : width - blank
    const end = to * width
    if (i === 0) { context.fillStyle = `rgba(44, 26, 10, ${0.3 + 0.52 * apart})`; context.fillRect(blank, 0, x - blank, height) }
    const colour = colours[i]
    if (colour) {
      context.globalAlpha = [0.92, 0.46, 0.34][wear]
      context.fillStyle = colour
      context.fillRect(x, 0, next - x, height)
      context.globalAlpha = 1
    }
    const tone = random()
    context.fillStyle = tone > 0.5 ? `rgba(255, 250, 232, ${(tone - 0.5) * (worn ? 0.2 : 0.46)})` : `rgba(70, 42, 14, ${(0.5 - tone) * (worn ? 0.44 : 0.26)})`
    context.fillRect(x, 0, next - x, height)
    // 1 枚ずつ見える薄い冊子では、紙の片方の角に、染まっていない紙の色が細く残る（金色のページも、金具のふちと見分けられる）
    if (apart) {
      context.fillStyle = `rgba(${['255, 246, 222', '222, 198, 152', '196, 170, 122'][wear]}, ${0.86 * apart})`
      context.fillRect(x, 0, (end - x) * 0.26, height)
    }
    const dark = 0.38 + random() * 0.2
    context.fillStyle = `rgba(48, 28, 9, ${dark + (0.8 - dark) * apart})`
    context.fillRect(end, 0, next - end, height)
    // ところどころ、浮いた紙のすきま
    if (random() < [0.05, 0.12, 0.24][wear] && i < sheets.length - 1) {
      context.fillStyle = `rgba(40, 22, 6, ${0.22 + random() * 0.2})`
      const top = random() * height * 0.7
      const wide = Math.max(next - end, 1.6)
      context.fillRect(next - wide, top, wide, height * (0.2 + random() * 0.6))
    }
  })
  // 紙にそった、ゆるいむら
  for (let i = 0; i < 26; i += 1) {
    context.fillStyle = random() > 0.5 ? 'rgba(255, 246, 220, 0.05)' : 'rgba(60, 36, 10, 0.05)'
    context.fillRect(0, random() * height, width, 6 + random() * 30)
  }
  // しみと、かびの点
  for (let i = 0; i < [0, 9, 26][wear]; i += 1) {
    const r = 14 + random() * 46
    const px = random() * width
    const py = random() * height
    const blot = context.createRadialGradient(px, py, 0, px, py, r)
    blot.addColorStop(0, `rgba(74, 46, 18, ${0.2 + random() * 0.24})`)
    blot.addColorStop(1, 'rgba(74, 46, 18, 0)')
    context.fillStyle = blot
    context.fillRect(px - r, py - r, r * 2, r * 2)
  }
  // 板のかげ：両はしの 9px ほど。薄い束では、うすく（はしの紙の色も読めるように）
  const reach = Math.min(0.1, 9 / Math.max(depth, 1))
  const dim = Math.min(1, depth / 90)
  const shade = context.createLinearGradient(0, 0, width, 0)
  for (const [at, a] of [[0, 0.62], [reach * 0.35, 0.3], [reach, 0], [1 - reach, 0], [1 - reach * 0.35, 0.3], [1, 0.62]]) shade.addColorStop(at, `rgba(46, 26, 8, ${a * dim})`)
  context.fillStyle = shade
  context.fillRect(0, 0, width, height)
  return canvas
}

/** 花布：二色の糸の、しま */
export function bandCloth(a: string, b: string): HTMLCanvasElement {
  const [canvas, context] = sheet(64, 16)
  context.fillStyle = a
  context.fillRect(0, 0, 64, 16)
  context.fillStyle = b
  context.fillRect(32, 0, 32, 16)
  for (let i = 0; i < 64; i += 4) {
    context.fillStyle = 'rgba(0, 0, 0, 0.16)'
    context.fillRect(i, 0, 1, 16)
  }
  return canvas
}

/** 見返し（裏表紙の内側に貼った紙）：とじ目のかげと、うすい鱗の地紋 */
export function endpaper(worn: boolean): HTMLCanvasElement {
  const [canvas, context] = sheet(700, 980)
  context.fillStyle = worn ? '#d6be8c' : '#f0e3c2'
  context.fillRect(0, 0, 700, 980)
  context.strokeStyle = worn ? 'rgba(110, 76, 30, 0.22)' : 'rgba(176, 134, 62, 0.3)'
  context.lineWidth = 1.6
  for (let row = 0; row < 36; row += 1) {
    for (let c = -1; c < 13; c += 1) {
      context.beginPath()
      context.arc(c * 60 + (row % 2) * 30, row * 29, 29, 0, Math.PI)
      context.stroke()
    }
  }
  const fold = context.createLinearGradient(0, 0, 700, 0)
  fold.addColorStop(0, 'rgba(70, 42, 14, 0.5)')
  fold.addColorStop(0.09, 'rgba(70, 42, 14, 0)')
  context.fillStyle = fold
  context.fillRect(0, 0, 700, 980)
  if (worn) stain(context, 700, 980)
  return canvas
}

function stain(context: CanvasRenderingContext2D, width: number, height: number) {
  for (const [x, y, r, a] of [[0.86, 0.12, 0.5, 0.26], [0.06, 0.92, 0.46, 0.3], [0.5, 0.5, 0.9, 0.08]]) {
    const blot = context.createRadialGradient(x * width, y * height, 0, x * width, y * height, r * width)
    blot.addColorStop(0, `rgba(112, 74, 28, ${a})`)
    blot.addColorStop(1, 'rgba(112, 74, 28, 0)')
    context.fillStyle = blot
    context.fillRect(0, 0, width, height)
  }
}

/** はみ出したページ：茶色くなって、ふちの破れた紙。字は、もう読めない */
export function tornSheet(seed: number, wear: number): HTMLCanvasElement {
  const width = 512
  const height = 720
  const [canvas, context] = sheet(width, height)
  const random = dice(seed)
  const ground = context.createLinearGradient(0, 0, width, height)
  ground.addColorStop(0, wear > 1 ? '#d9c7a0' : '#e6d7b2')
  ground.addColorStop(0.6, wear > 1 ? '#d2be95' : '#e0cfa6')
  ground.addColorStop(1, wear > 1 ? '#c0a87c' : '#d3be92')
  context.fillStyle = ground
  context.beginPath()
  // 右（小口）と上下は、ちぎれたふち。左はとじ目
  const deep = wear > 1 ? 9 : 4
  const waves = Array.from({ length: 7 }, (_, i) => [0.011 * 1.9 ** i, random() * 6.3, 1 / 1.5 ** i])
  const bites = Array.from({ length: wear > 1 ? 7 : 3 }, () => [random() * (width * 2 + height), 16 + random() * 46, (wear > 1 ? 12 : 6) + random() * (wear > 1 ? 26 : 8)])
  // ふちを一周する長さ s のところで、どれだけちぎれているか
  const torn = (s: number) => deep * (0.5 + 0.34 * waves.reduce((sum, [f, at, k]) => sum + k * Math.sin(s * f + at), 0)) + random() * 1.6
    + bites.reduce((most, [at, wide, far]) => Math.max(most, far * Math.max(0, 1 - ((s - at) / wide) ** 2) ** 0.7), 0)
  const cut = (s: number) => Math.max(0.5, torn(s))
  context.moveTo(0, cut(0))
  for (let x = 3; x < width - 4; x += 3) context.lineTo(x, cut(x))
  for (let y = 6; y < height - 6; y += 3) context.lineTo(width - cut(width + y), y)
  for (let x = width - 4; x > 0; x -= 3) context.lineTo(x, height - cut(width * 2 + height - x))
  context.lineTo(0, height)
  context.fill()
  context.globalCompositeOperation = 'source-atop'
  // にじんで読めなくなった行
  for (let y = 70; y < height - 60; y += 25) {
    context.fillStyle = `rgba(84, 56, 28, ${0.1 + random() * 0.16})`
    let x = 46
    while (x < width - 60) {
      const long = 20 + random() * 60
      if (random() < 0.8) context.fillRect(x, y + random() * 2, long, 5)
      x += long + 7
    }
  }
  stain(context, width, height)
  // ふちの焼け
  for (const [x0, y0, x1, y1] of [[width, 0, width - 34, 0], [0, 0, 0, 34], [0, height, 0, height - 40]]) {
    const burn = context.createLinearGradient(x0, y0, x1, y1)
    burn.addColorStop(0, `rgba(88, 62, 34, ${wear > 1 ? 0.46 : 0.28})`)
    burn.addColorStop(1, 'rgba(92, 58, 22, 0)')
    context.fillStyle = burn
    context.fillRect(0, 0, width, height)
  }
  return canvas
}

/** 本の下に落ちる、やわらかい影 */
export function softShadow(width: number, deep: number): HTMLCanvasElement {
  const [canvas, context] = sheet(256, 128)
  const steps = 26
  // ふちへ向かって、少しずつ薄く
  for (let i = 0; i < steps; i += 1) {
    const k = i / (steps - 1)
    const w = 256 * (0.99 - (1 - width) * k)
    const h = 128 * (0.98 - (1 - deep) * k)
    context.fillStyle = `rgba(0, 3, 10, ${0.012 + 0.052 * k})`
    context.beginPath()
    context.roundRect((256 - w) / 2, (128 - h) / 2, w, h, Math.min(w, h) * 0.5)
    context.fill()
  }
  return canvas
}

const SERIF = "'Noto Serif JP', 'Hiragino Mincho ProN', 'Yu Mincho', 'Noto Serif CJK JP', serif"

/** 奥付のページ（340×478 の割りつけを、はっきり読める大きさで描く）。字の並びは、画面に出す奥付（.bt-colophon）と同じ */
export function colophonPage(colophon: Colophon, worn: boolean, seal: HTMLImageElement | null, wide = 1360): HTMLCanvasElement {
  const width = 340
  const height = 478
  const scale = wide / width
  const [canvas, context] = sheet(wide, Math.round(height * scale))
  context.scale(scale, scale)
  const ground = context.createRadialGradient(width / 2, height * 0.4, 0, width / 2, height * 0.4, height * 0.8)
  ground.addColorStop(0, worn ? '#e6d2a6' : '#fcf6e4')
  ground.addColorStop(1, worn ? '#d3ba86' : '#f3e6c6')
  context.fillStyle = ground
  context.fillRect(0, 0, width, height)
  if (worn) stain(context, width, height)
  const spaced = (text: string, y: number, size: number, weight: number, gap: number, colour: string) => {
    context.font = `${weight} ${size}px ${SERIF}`
    context.fillStyle = colour
    const letters = Array.from(text)
    const widths = letters.map((letter) => context.measureText(letter).width + gap)
    let x = (width - widths.reduce((sum, value) => sum + value, -gap)) / 2
    letters.forEach((letter, i) => { context.fillText(letter, x, y); x += widths[i] })
  }
  context.textBaseline = 'alphabetic'
  spaced('奥付', 43, 12, 600, 6, '#6b4c20')
  spaced(colophon.title, 82, 28, 600, 5.6, '#3a2a18')
  let y = 94
  if (colophon.binding) { spaced(`装丁　${colophon.binding}`, 109, 13, 600, 0, '#553d1c'); y = 118 }
  y += 14
  const left = 28
  const right = width - 28
  const line = (at: number, thick: number, colour: string) => { context.fillStyle = colour; context.fillRect(left, at, right - left, thick) }
  line(y, 1, '#a78552')
  line(y + 2, 1, '#a78552')
  y += 3
  const column = left + 2 + 13 * 5.2 + 10
  colophon.rows.forEach((row, i) => {
    if (i > 0) line(y, 1, 'rgba(167, 133, 82, 0.32)')
    const size = row.strong ? 17 : 14
    const leading = size * 1.55
    y += 8
    context.font = `600 13px ${SERIF}`
    context.fillStyle = '#553d1c'
    context.fillText(row.label, left + 2, y + leading * 0.7)
    context.font = `600 ${size}px ${SERIF}`
    context.fillStyle = '#2b1d0e'
    let text = ''
    for (const letter of Array.from(row.value)) {
      if (text && context.measureText(text + letter).width > right - 2 - column) { context.fillText(text, column, y + leading * 0.7); y += leading; text = letter } else text += letter
    }
    context.fillText(text, column, y + leading * 0.7)
    if (row.note) {
      const end = column + context.measureText(text).width + 8
      context.font = `600 12px ${SERIF}`
      context.fillStyle = '#5f4622'
      if (end + context.measureText(row.note).width > right) { y += leading; context.fillText(row.note, column, y + leading * 0.7) } else context.fillText(row.note, end, y + leading * 0.7)
    }
    y += leading + 8
  })
  line(y, 1, '#a78552')
  if (seal) {
    // 印：ロゴの形で抜いた朱色
    const size = Math.min(54, height - y - 30)
    const px = Math.round(size * scale)
    const [stamp, ink] = sheet(px, px)
    const fit = Math.min(px / seal.naturalWidth, px / seal.naturalHeight)
    ink.drawImage(seal, (px - seal.naturalWidth * fit) / 2, (px - seal.naturalHeight * fit) / 2, seal.naturalWidth * fit, seal.naturalHeight * fit)
    ink.globalCompositeOperation = 'source-in'
    ink.fillStyle = 'rgba(180, 58, 42, 0.88)'
    ink.fillRect(0, 0, px, px)
    context.drawImage(stamp, (width - size) / 2, y + Math.min(16, (height - y - size) / 2), size, size)
  }
  // とじ目と、紙のふちのかげ（裏から見たページなので、とじ目は右）
  const fold = context.createLinearGradient(width, 0, 0, 0)
  for (const [at, a] of [[0, 0.52], [0.03, 0.24], [0.1, 0.05], [0.18, 0], [0.97, 0], [1, 0.12]]) fold.addColorStop(at, `rgba(70, 42, 14, ${a})`)
  context.fillStyle = fold
  context.fillRect(0, 0, width, height)
  return canvas
}
