// 版面（はんづら）の設計：ページの大きさから、文字の大きさ・一行の字数・一ページの行数・まわりの余白を決める。
//
// ・一行の長さは、いつも「文字の大きさ × 字数」ちょうど（ベタ組み）。だから、かなと漢字がたて横にそろう
// ・縦は、行送りを一つのます目にして、見出しも飾りも「何行ぶん」で置く。だから、見開きの左右や、紙のうらおもてで行がそろう
// ・ページが小さいとき（横向きの電話）は、扉を小さく組む（compact）

export type Typeset = {
  /** 測った結果をとっておくときの鍵 */
  key: string
  width: number
  height: number
  spread: boolean
  large: boolean
  /** 本文の文字の大きさ（px） */
  size: number
  /** 行送り（px。整数） */
  line: number
  /** 一行の字数・一ページの行数 */
  cols: number
  rows: number
  /** 文字を置く範囲。inner … とじ目（ノド）側の余白、outer … 小口側の余白 */
  text: { width: number; height: number; top: number; inner: number; outer: number }
  /** 級の題・テーマの題・目次の一行 */
  title: Headline
  theme: Headline
  entry: Headline
  /** エコーの問いかけ（質問）の文字の大きさ */
  question: number
  /** 付箋の案内：字の大きさ・行送り・行の数（細いページでは三行か四行） */
  guide: { size: number; line: number; lines: 2 | 3 | 4 }
  /** 枠のない、一行だけの案内（低いページ）と、一枚はがしたあとの小さな一行（small）。brief … 細いページの、短い文 */
  guideAlone: { size: number; line: number; small: number; brief: boolean }
  /** テーマのはじめのページの下に置く、動画の名前 */
  source: Headline
  /** 目次の級の印：題とのあき・一つの大きさ・ならべる間（指では、ひとつずつ押せるように広く） */
  marks: { gap: number; size: number; step: number }
  /** 指で読む画面か */
  touch: boolean
  /** 低いページ（横向きの電話）：扉や見出しを小さく組む */
  compact: boolean
}

/** size … 字の大きさ（px）、line … 行送り（px。整数）、room … 一行の長さ（その字の数） */
export type Headline = { size: number; line: number; room: number }

/** 級の題の字間（字の大きさに対して。book-pages.css の .bp-title と同じ） */
export const TITLE_TRACKING = 0.025
/** 目次の一行：題の左（番号とあき）と、右（ページ番号）にあける長さ（その文字の数） */
export const ENTRY_LEFT = 2.3
export const ENTRY_RIGHT = 2.5

/** いちばん小さいページ（px） */
export const LEAST = { width: 200, height: 180 }

const MAX_COLS = 34
const LEADING = 1.88
/** 低いページ（横向きの電話）で、もう一行入れるためにつめてよいところまでの行送り */
const LOW_LEADING = 1.74

type Zone = { inner: number; outer: number; head: number; foot: number; sizes: number[] }

// 広いページ（パソコン）の本文と、見出し・目次・質問の文字は、整数の大きさだけ：画素のあらい画面では、字の幅が整数にそろえられて、一行の長さが合わなくなるため
function zoneFor(width: number, height: number, large: boolean): Zone {
  const short = height < 440
  // とても小さな窓と、横にした電話では、本ぜんたいを小さく。一ページに 8 行（「本文を大きくする」では 7 行）入る、いちばん大きな字で。
  // それでは字が小さすぎるときは、一行へらす
  if (width < 230 || height < 300) {
    const rows = large ? 7 : 8
    const fill = (count: number) => (height - 48) / count / LOW_LEADING
    const size = Math.min(16.5 * Math.min(1, width / 230) + (large ? 1.5 : 0), Math.max(fill(rows), Math.min(large ? 14.5 : 14, fill(rows - 1))))
    return { inner: 20, outer: 20, head: 24, foot: 24, sizes: [Math.floor(size * 2) / 2] }
  }
  // 「本文を大きくする」：低いページでは、一ページの行が少なくなりすぎない大きさまで
  const step = large ? (short ? 2 : 3) : 0
  const head = short ? 28 : width < 460 ? 40 : 56
  const foot = short ? 28 : width < 460 ? 42 : 56
  if (width < 380) return { inner: 22, outer: 22, head, foot, sizes: [16.5 + step, 17 + step] }
  if (width < 460) return { inner: 23, outer: 23, head, foot, sizes: [17 + step, 17.5 + step] }
  const side = Math.min(64, Math.round(width * 0.088))
  return { inner: side + 4, outer: side, head, foot, sizes: width < 600 ? [17 + step, 18 + step] : [18 + step, 19 + step] }
}

/** 付箋の案内の枠：左右のあきと枠線（両がわの合計。book-pages.css の .bp-guide-full と同じ。px） */
const GUIDE_FRAME = 27
/** 付箋の案内（文は headlines.ts の guideLines）の、いちばん長い行の字数。終わりの「。」は半字、「クリック」は「タップ」より一字長い：
 *  二行・三行・四行に分けたとき、一行だけの短い文、はがしたあとの小さな文 */
const GUIDE_CHARS = { two: 19.6, three: 16.6, four: 10.6, brief: 13, small: 18 }

/** touch … 指で読む画面（押すところを大きく、ことばは「タップ」） */
export function typesetFor(pageWidth: number, pageHeight: number, spread: boolean, large: boolean, touch = false): Typeset {
  const width = Math.max(LEAST.width, Math.floor(pageWidth))
  const height = Math.max(LEAST.height, Math.floor(pageHeight))
  const { inner, outer, head, foot, sizes } = zoneFor(width, height, large)
  const room = width - inner - outer
  // 余白がいちばん無駄にならない大きさを選ぶ（小さいほうから見て、右のあまりが半字より小さければ、それにする）
  const size = sizes.find((item) => room - Math.floor(room / item) * item < item * 0.55) ?? sizes[0]
  const cols = Math.min(MAX_COLS, Math.floor(room / size))
  const tall = height - head - foot
  const loose = Math.round(size * LEADING)
  const plain = Math.floor(tall / loose)
  const rows = Math.max(4, plain < 9 ? Math.floor(tall / (size * LOW_LEADING)) : plain)
  const line = Math.min(loose, Math.max(Math.round(size * LOW_LEADING), Math.floor(tall / rows)))
  const textWidth = cols * size
  const textHeight = rows * line
  const spareX = width - inner - outer - textWidth
  const spareY = height - head - foot - textHeight
  const top = head + Math.max(0, Math.round(spareY * 0.46))
  const compact = rows <= 11
  // 級の題は、電話の幅でも一行に 14 字入る大きさまで（題の多くが、意味の切れ目で二行に収まる）。本文を大きくしたときは、題も大きくなるように、12 字まで（ごく低いページでは、下にはみ出さないように 14 字のまま）。
  // ごく狭いページでも、本文より小さくはしない
  const titleSize = Math.floor(Math.max(size, Math.min(size * (compact ? 1.2 : 1.42) + 0.5, textWidth / ((large && rows > 6 ? 12 : 14) * (1 + TITLE_TRACKING) + 0.02))))
  const themeSize = Math.round(size * 0.765)
  const entrySize = Math.round(size * 0.87)
  const entryLine = Math.round(size * 1.42)
  const narrow = width < 460
  const act = touch ? 0 : 1
  const fitting = (chars: number, beside: number, most = (narrow ? 14 : 15) + (large ? 2 : 0)) => Math.floor(Math.min(most, (textWidth - beside) / chars) * 2) / 2
  const framed = ([[2, GUIDE_CHARS.two + act], [3, GUIDE_CHARS.three], [4, GUIDE_CHARS.four]] as const).map(([lines, chars]) => ({ lines, size: fitting(chars, GUIDE_FRAME) }))
  const guide = framed.find(({ size: fit }) => fit >= 12.5) ?? framed[2]
  const brief = fitting(GUIDE_CHARS.two + act, 0) < 11.5
  const alone = fitting((brief ? GUIDE_CHARS.brief : GUIDE_CHARS.two) + act, 0)
  const sourceSize = (narrow ? 11.5 : 13) + (large ? 2 : 0)
  return {
    key: `${width}x${height}${spread ? 's' : ''}${large ? 'L' : ''}${touch ? 't' : ''}`,
    width, height, spread, large, size, line, cols, rows,
    text: { width: textWidth, height: textHeight, top, inner: inner + Math.round(spareX / 2), outer: outer + spareX - Math.round(spareX / 2) },
    title: { size: titleSize, line: Math.round(compact ? titleSize * 1.42 : line * 1.125), room: textWidth / titleSize },
    theme: { size: themeSize, line: Math.round(size * 1.24), room: textWidth / themeSize },
    entry: { size: entrySize, line: entryLine, room: textWidth / entrySize - ENTRY_LEFT - ENTRY_RIGHT },
    question: Math.round(size * 0.9),
    guide: { ...guide, line: Math.round(guide.size * 1.5) },
    guideAlone: { size: alone, line: Math.round(alone * 1.5), small: fitting((brief ? GUIDE_CHARS.brief : GUIDE_CHARS.small) + act, 21, 12), brief },
    source: { size: sourceSize, line: Math.round(sourceSize * 1.45), room: textWidth / sourceSize },
    marks: touch ? { gap: 8, size: Math.min(17, entryLine - 3), step: 25 } : { gap: 8, size: Math.min(15, entryLine - 3), step: 18 },
    compact,
    touch,
  }
}
