// 立体の学びの書のページに刷る絵：ひらいた本の絵に、見開きの絵を、絵本の見開き（OpeningStorybook.tsx の Sheet と、その CSS）と同じ見え方で重ねた 1 枚。
// 立体の本が、この絵を刷ってぴったり重なるので、絵の本と入れかわっても、何も動かない。CSS の刷りを変えたら、ここも変える。
// 動いている絵を止めないように、1 コマに少しずつ描く。
import { OPENING_BOOK_OPEN, OPENING_PAGE_ART_MASK, OPENING_PAGE_SHAPE, OPENING_PAPER_GRAIN, openingPicture } from '@/lib/opening-assets'
import type { OpeningSpreadView } from '@/lib/opening-storyboard'

/** ひらいた本の絵の大きさと、その中の見開き（.opening-pages）の範囲 */
const BOOK = { width: 1492, height: 1138 }
const PAGES = { x: 0.0898 * BOOK.width, y: 0.051 * BOOK.height, width: 0.8204 * BOOK.width, height: 0.8295 * BOOK.height }
/** 見開きを描く範囲。本の絵の px にそろえる（ずれると、重ねるときにぼやける） */
const AREA = { x: Math.floor(PAGES.x), y: Math.floor(PAGES.y), width: Math.ceil(PAGES.width) + 2, height: Math.ceil(PAGES.height) + 2 }
/** 紙の目の 1 枚の大きさ（画面の px）と、濃さ */
const GRAIN = { size: 256, much: 0.25 }
/** 色を直すとき、1 回に進める行の数 */
const ROWS = 160

/** 厚塗りの絵の色（CSS の saturate(0.92) contrast(0.96) sepia(0.08)）を、1 つの計算にまとめたもの。[赤・緑・青・足す数] の 3 行 */
const PAINTERLY = (() => {
  const grey = [0.213, 0.715, 0.072]
  const soft = [0, 1, 2].map((row) => grey.map((weight, i) => weight * (1 - 0.92) + (i === row ? 0.92 : 0)))
  const old = [[0.393, 0.769, 0.189], [0.349, 0.686, 0.168], [0.272, 0.534, 0.131]].map((line, row) => line.map((value, i) => value * 0.08 + (i === row ? 0.92 : 0)))
  const low = 127.5 * (1 - 0.96)
  return old.map((line) => [...[0, 1, 2].map((i) => 0.96 * line.reduce((sum, value, row) => sum + value * soft[row][i], 0)), low * line.reduce((sum, value) => sum + value, 0)])
})()

const breath = () => new Promise<void>((go) => { window.requestAnimationFrame(() => { window.setTimeout(go, 0) }) })

function sheet(width: number, height: number, often = false): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const pen = canvas.getContext('2d', { willReadFrequently: often })
  if (!pen) throw new Error('canvas')
  return pen
}
/** 横に、色の濃さが変わっていく帯。色は [赤, 緑, 青]、並びは [場所（0〜1）, 濃さ] */
function across(pen: CanvasRenderingContext2D, colour: string, stops: readonly (readonly [number, number, string?])[]) {
  const band = pen.createLinearGradient(PAGES.x - AREA.x, 0, PAGES.x - AREA.x + PAGES.width, 0)
  for (const [at, much, other] of stops) band.addColorStop(at, `rgba(${other ?? colour}, ${much})`)
  pen.fillStyle = band
  pen.fillRect(0, 0, AREA.width, AREA.height)
}

/** camera：見開きのカメラ（OpeningStorybook.tsx の cameraAt）・wide：画面の、本の箱の幅（px）。描けなければ null。使いおわったら、幅を 0 にして手ばなす */
export async function printedSpread(spread: OpeningSpreadView, camera: { scale: number; x: number; y: number }, wide: number): Promise<HTMLCanvasElement | null> {
  try {
    if (!spread.url) return null
    const [book, art, shape, mask, grain] = await Promise.all([OPENING_BOOK_OPEN, spread.url, OPENING_PAGE_SHAPE, OPENING_PAGE_ART_MASK, OPENING_PAPER_GRAIN].map(openingPicture))
    const put = (pen: CanvasRenderingContext2D, image: HTMLImageElement) => pen.drawImage(image, PAGES.x - AREA.x, PAGES.y - AREA.y, PAGES.width, PAGES.height)

    // 見開きの絵：枠をうめる大きさ（object-fit: cover）にして、カメラのぶん、寄りの中心から広げる
    await breath()
    const page = sheet(AREA.width, AREA.height, true)
    page.imageSmoothingQuality = 'high'
    const { scale, x, y } = camera
    const fill = Math.max(PAGES.width / art.naturalWidth, PAGES.height / art.naturalHeight)
    const [artWide, artTall] = [art.naturalWidth * fill, art.naturalHeight * fill]
    const place = (room: number, size: number, focus: number, shift: number) => focus * room + ((room - size) * focus - focus * room) * scale + (shift / 100) * room
    page.drawImage(
      art, PAGES.x - AREA.x + place(PAGES.width, artWide, spread.focusX, x), PAGES.y - AREA.y + place(PAGES.height, artTall, spread.focusY, y), artWide * scale, artTall * scale,
    )
    if (spread.painterly) for (let top = 0; top < AREA.height; top += ROWS) {
      await breath()
      const part = page.getImageData(0, top, AREA.width, Math.min(ROWS, AREA.height - top))
      const { data } = part
      const [[rr, rg, rb, r0], [gr, gg, gb, g0], [br, bg, bb, b0]] = PAINTERLY
      for (let i = 0; i < data.length; i += 4) {
        const [r, g, b] = [data[i], data[i + 1], data[i + 2]]
        data[i] = r * rr + g * rg + b * rb + r0
        data[i + 1] = r * gr + g * gg + b * gb + g0
        data[i + 2] = r * br + g * bg + b * bb + b0
      }
      page.putImageData(part, 0, top)
    }

    // 刷った感じ（.opening-sheet-print）：ふちのかげり・とじ目の影・紙の目。1 枚にまとめてから、絵に掛ける
    await breath()
    const print = sheet(AREA.width, AREA.height)
    across(print, '92, 64, 34', [[0, 0.2], [0.045, 0], [0.955, 0], [1, 0.2]])
    across(print, '74, 52, 28', [[0.43, 0], [0.472, 0.1], [0.4967, 0.3, '52, 34, 16'], [0.521, 0.1], [0.56, 0]])
    await breath()
    const tile = print.createPattern(grain, 'repeat')
    if (tile) {
      const size = (GRAIN.size / wide) * BOOK.width / grain.naturalWidth
      tile.setTransform(new DOMMatrix([size, 0, 0, size, PAGES.x - AREA.x, PAGES.y - AREA.y]))
      print.globalCompositeOperation = 'multiply'
      print.globalAlpha = GRAIN.much
      print.fillStyle = tile
      print.fillRect(0, 0, AREA.width, AREA.height)
    }
    await breath()
    page.globalCompositeOperation = 'multiply'
    page.drawImage(print.canvas, 0, 0)
    print.canvas.width = 0
    page.globalCompositeOperation = 'destination-in'
    for (const cut of [mask, shape]) {
      await breath()
      put(page, cut)
    }

    await breath()
    const whole = sheet(BOOK.width, BOOK.height)
    whole.drawImage(book, 0, 0, BOOK.width, BOOK.height)
    whole.drawImage(page.canvas, AREA.x, AREA.y)
    page.canvas.width = 0
    return whole.canvas
  } catch {
    // 読めなかった：白いページのまま
    return null
  }
}
