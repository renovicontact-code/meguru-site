// 字の幅。いま使われている明朝体の実物を、canvas で一字ずつ測る（画面の配置を起こさないので、とても速い。同じ字は一度だけ）。
// ページの字は、書体に入っている字づめ（kerning・合字）を使わずに並べる（book-pages.css）。だから、一行の長さは、一字ずつの幅の合計とちょうど同じになる。

/** echo-archive.css の --font-book と同じ並び */
const FAMILY = "'Noto Serif JP', 'Hiragino Mincho ProN', 'Yu Mincho', serif"
/** 書体が変わったことに気づくための見本：かな・漢字・約物・記号・欧文 */
const PROBE = '永あア、。「」ー％×÷→…―“”12345ABCgy'

export type Glyphs = {
  /** 使っている書体の見分け。あとから書体が届いて変わったら、組みなおす */
  id: string
  /** 文字の幅の合計（字の大きさを 1 として） */
  em: (text: string, weight?: number) => number
  /** 幅がちょうど 1 の、全角の字か（文字の番号で） */
  full: (code: number) => boolean
}

/** いくつかの符号で一字になるもの（続くダッシュ・結合文字・絵文字のつながり）で始まるか：分けずに測る */
const JOINED = /^(?:[—―]{2}|\p{RI}{2}|[^](?:\p{M}|\p{EMod}|\u200d))/u

/** 全角の字：明朝体では、どれも字の大きさと同じ幅。見本（FULL_SAMPLE）がそのとおりの書体なら、一字ずつ測るのをはぶく */
const isFull = (code: number) => (code >= 0x3041 && code <= 0x3096) || (code >= 0x4e00 && code <= 0x9fff) || (code >= 0x30a1 && code <= 0x30fc) || (code >= 0x3001 && code <= 0x3017) || (code >= 0xff01 && code <= 0xff5e)
const FULL_SAMPLE = ['永', '一', 'あ', 'く', 'ア', 'ト', '。', '「', '？']

let pen: CanvasRenderingContext2D | null | undefined
let set = ''
function measure(text: string, size: number, weight: number): number | null {
  if (pen === undefined) {
    const canvas = document.createElement('canvas')
    // ページ（lang="ja"）と同じ字形で測る。Noto Serif JP は、言語によって数字の幅が違う
    canvas.lang = 'ja'
    pen = canvas.getContext('2d')
  }
  if (!pen) return null
  const font = `${weight} ${size}px ${FAMILY}`
  if (set !== font) { pen.font = font; set = font }
  return pen.measureText(text).width
}

/** canvas が使えないときの見当 */
function guess(text: string): number {
  let total = 0
  for (const char of text) total += char > '\u2e7f' ? 1 : /[A-Z&%@]/.test(char) ? 0.76 : /[a-z0-9+=?$#]/.test(char) ? 0.58 : /[\s.,:;'’!|()\]/[-]/.test(char) ? 0.36 : 1
  return total
}

/** いまの書体の見分け（本文と題の太さの、字の幅） */
export const fontId = () => [500, 600].map((weight) => (measure(PROBE, 100, weight) ?? 0).toFixed(1)).join('/')

const kept = new Map<string, Glyphs>()

/** size … 本文の字の大きさ（px）。画面によっては字の幅が画素にそろえられるので、ほんとうの大きさで測る */
export function glyphsFor(size: number, id = fontId()): Glyphs {
  const key = `${size}|${id}`
  const known = kept.get(key)
  if (known) return known
  const widths = new Map<string, number>()
  const solid = FULL_SAMPLE.every((char) => Math.abs((measure(char, size, 500) ?? size) / size - 1) < 0.002)
  const full = (code: number) => solid && isFull(code)
  const em = (text: string, weight = 500): number => {
    if (text.length === 1 && full(text.charCodeAt(0))) return 1
    const name = weight === 500 ? text : `${weight}/${text}`
    let width = widths.get(name)
    if (width !== undefined) return width
    const chars = Array.from(text)
    if (chars.length > 1 && !JOINED.test(text)) return chars.reduce((total, char) => total + em(char, weight), 0)
    const px = measure(text, size, weight)
    width = px === null ? guess(text) : px / size
    // 1em ちょうどの字は、端数のない 1 にする
    if (Math.abs(width - Math.round(width)) < 0.002) width = Math.round(width)
    widths.set(name, width)
    return width
  }
  const glyphs = { id, em, full }
  if (kept.size > 8) kept.clear()
  kept.set(key, glyphs)
  return glyphs
}
