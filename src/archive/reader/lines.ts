import type { Segment } from './bookSections'
import type { Glyphs } from './glyphs'

// 組版（くみはん）：一つの段落を、行に分ける。
//
// ブラウザーの折り返しは、行を一つずつ決めるので、字のあいだが間のびする行や、「す。」だけの行ができる。それに、ブラウザーごとに少しずつ違う。
// ここでは、活字を組む人がするように、段落の全体を見て、間のびがいちばん少なくなる切りかたを選ぶ。
// ・禁則：句読点・終わりかっこ・小さいかな・ー などを行の始めに、始めかっこを行の終わりに置かない。数字と欧文は途中で切らない
// ・約物（やくもの）のあき：続く「」、。のあいだを半字につめる。行の始めのかっこは、左のあきをとって頭をそろえる。行の終わりの 、。」 は、右のあきをつめてよい
// ・それでも足りない一字のために、読点とかっこのあきを、すこしずつつめる（追い込み）
// ・付箋は、行の終わりで言葉を二枚に分けられる（どちらを押しても、二枚ともはがれる）。ほかの切りかたで組めるなら、分けない
// ・両端をそろえるあき（gap）も、ここで決めて字間で刷る。ブラウザーの text-align: justify は、折り返さない行にはきかないことがある（Safari）
// 行の数も切れ目も、画面に出す前に決まる。だから、本のページ番号は、はじめから正しい。

/** しるしをつけて刷る字：from〜to 文字目。after … そのうしろに足すあき（字の大きさに対して。つめるときは負）
 *  word … 欧文・数字・続くダッシュなど、ひとかたまりの字。行の字間（gap）を、中では広げない（after に、うしろの字間もふくめる）
 *  gone … 行の終わりの空白。場所をとらせない */
export type Mark = { from: number; to: number; after: number; kind: 'char' | 'word' | 'gone' }

export type Line = {
  /** 段落の何文字目から、何文字目の前までか */
  from: number
  to: number
  marks: readonly Mark[]
  /** 両端をそろえるために、字のあいだに足すあき（字の大きさに対して）。段落の最後の行では 0 */
  gap: number
  /** 行の始めのかっこ：左のあき（半字）を、行の外に出す */
  hang: boolean
  /** 付箋の言葉のとちゅうで終わる行（ここでは、ページを分けない） */
  open: boolean
  /** 行の終わりに、あけたままにする長さ（ふつうは 0）。次の長い欧文が入らず、字のあいだが広がりすぎる行だけ、右を少しあける */
  rest: number
}

/** 付箋の、言葉の左右につくあき（echo-archive.css の .learning-cloze の margin .12em ＋ padding .16em の両側） */
const NOTE_FRAME = 0.56

const OTHER = 0
const OPEN = 1
const CLOSE = 2
const STOP = 3
const MIDDLE = 4
const SPACE = 5
const LATIN = 6
const KANJI = 7
const KATAKANA = 8

const MARKS = new Map<string, number>([
  ...Array.from('「『（【〈《〔［｛〝', (char) => [char, OPEN] as const),
  ...Array.from('」』）】〉》〕］｝〟', (char) => [char, CLOSE] as const),
  ...Array.from('、。，．', (char) => [char, STOP] as const),
  ...Array.from('・：；', (char) => [char, MIDDLE] as const),
  ...Array.from(' \u00a0\t\u3000', (char) => [char, SPACE] as const),
])
/** 行の始めに置かない字・行の終わりに置かない字 */
const NOT_FIRST = new Set('、。，．・：；？！?!」』）】〉》〕］｝〟”’)]}…‥ー〜～々ゝゞヽヾぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ％%℃')
const NOT_LAST = new Set('「『（【〈《〔［｛〝“‘([{¥￥$＄£€＋−±#＃')
/** 数字と離したくない、数えることば・数字の前につくことば */
const COUNTER = new Set('万億兆円年月日歳倍回人件本株口個か時分秒代割点枚冊台社名週ドポユキ')
const PREFIX = new Set('第約計毎')

/** 字の性質：下の 4 ビット … 種類、その上 … 行の始めに置かない・行の終わりに置かない・数えることば・数字の前につくことば */
const KIND = 15
const BARS_START = 16
const BARS_END = 32
const COUNTS = 64
const LEADS = 128
/** 字ごとの性質の表（はじめて出た字のときに書く。0 … まだ） */
const TRAITS = new Uint16Array(65536)
const KNOWN = 256

function traitsOf(code: number): number {
  const known = TRAITS[code]
  if (known) return known
  const char = String.fromCharCode(code)
  let kind = MARKS.get(char) ?? OTHER
  if (!kind) {
    if (code > 0x20 && code < 0x250) kind = LATIN
    else if ((code >= 0x3400 && code < 0xa000) || code === 0x3005) kind = KANJI
    else if (code >= 0x30a1 && code <= 0x30fc) kind = KATAKANA
  }
  const traits = KNOWN | kind | (NOT_FIRST.has(char) ? BARS_START : 0) | (NOT_LAST.has(char) ? BARS_END : 0) | (COUNTER.has(char) ? COUNTS : 0) | (PREFIX.has(char) ? LEADS : 0)
  TRAITS[code] = traits
  return traits
}
const kindOf = (text: string) => traitsOf(text.charCodeAt(0)) & KIND

/** ひとかたまりで置く字：欧文・数字の続き、空白、続くダッシュと三点リーダー、絵文字、結合文字のついた字 */
const CLUSTER = /[!-~\u00a1-\u024f]+|[—―]+|[…‥]+|[ \u00a0\t]+|[\u{1f1e6}-\u{1f1ff}]{2}|\p{Extended_Pictographic}(?:\ufe0f|[\u{1f3fb}-\u{1f3ff}])*(?:\u200d\p{Extended_Pictographic}(?:\ufe0f|[\u{1f3fb}-\u{1f3ff}])*)*|[^]\p{M}*/uy

/** 長い URL など、行に入らない欧文を、区切りの記号のあとか、数文字ごとに分ける */
function chop(text: string, room: number, glyphs: Glyphs): string[] {
  if (glyphs.em(text) <= room) return [text]
  // 正規表現の「うしろを見る」書きかた（?<= ）は、少し前の iPhone（iOS 16.3 まで）で動かないので、使わない
  return (text.match(/[^/?&=._-]*[/?&=._-]|[^/?&=._-]+/g) ?? [text]).flatMap((part) => (glyphs.em(part) <= room ? [part] : part.match(/.{1,6}/g) ?? [part]))
}

/** その言葉を、二枚の付箋に分けるときの切りどころ。小さいほどよい（切ってはいけないところは Infinity） */
function noteCost(phrase: string, at: number): number {
  const before = kindOf(phrase[at - 1])
  const after = kindOf(phrase[at])
  if (before === LATIN && after === LATIN) return Infinity
  // 一文字だけの小さな付箋は、なるべく作らない
  if (at === 1 || at === phrase.length - 1) return 2.4
  if (before === SPACE || phrase[at - 1] === '・') return 0
  if (before === KANJI && after === KANJI) {
    // 漢字のつづき（人的資産・資産形成）は、二字ずつがひとつの語になっていることが多い
    let start = at - 1
    while (start > 0 && kindOf(phrase[start - 1]) === KANJI) start -= 1
    return (at - start) % 2 === 0 ? 0.3 : 1
  }
  if (after === KANJI) return 0
  return before === KATAKANA && after === KATAKANA ? 1.2 : 0.8
}

const NO_MARKS: readonly Mark[] = []
/** 行の右に、これより多く（字の数）あく切りかたは、くらべない */
const LOOSEST = 3.4
/** 両端をそろえるために、字のあいだを広げてよい長さ。これより広がる行は、WIDE だけ広げて、右を少しあける */
const WIDEST = 0.2
const WIDE = 0.12

// 計算に使う場所（段落ごとに作りなおさない）。どれも、字のかたまりの番号で引く
let capacity = 0
let from = new Int32Array(0)
let traits = new Uint16Array(0)
let ends = new Uint16Array(0)
let note = new Int32Array(0)
let tight = new Float64Array(0)
let spare = new Float64Array(0)
let cut = new Float64Array(0)
let widths = new Float64Array(0)
let tights = new Float64Array(0)
let spares = new Float64Array(0)
let joints = new Float64Array(0)
let notes = new Float64Array(0)
let cost = new Float64Array(0)
let back = new Int32Array(0)
function reserve(size: number) {
  if (size <= capacity) return
  capacity = Math.max(1024, size * 2)
  const real = () => new Float64Array(capacity)
  from = new Int32Array(capacity); note = new Int32Array(capacity); back = new Int32Array(capacity)
  traits = new Uint16Array(capacity); ends = new Uint16Array(capacity)
  tight = real(); spare = real(); cut = real(); widths = real(); tights = real(); spares = real(); joints = real(); notes = real(); cost = real()
}
const COMMA = 0x3001
const WIDE_SPACE = 0x3000

/** 段落を行に分ける。measure … 一行の長さ、indent … 字下げ（どちらも字の数） */
export function setLines(segments: Segment[], measure: number, indent: number, glyphs: Glyphs): Line[] {
  const length = segments.reduce((total, segment) => total + segment.text.length, 0)
  if (!length) return [{ from: 0, to: 0, marks: NO_MARKS, gap: 0, hang: false, open: false, rest: 0 }]
  reserve(length + 2)

  // ---------- 字のかたまりに分ける。traits … はじめの字の性質、ends … 終わりの字、widths … 前からの幅の合計 ----------
  let count = 0
  let start = 0
  const starts: number[] = []
  const put = (at: number, first: number, last: number, width: number, own: number) => {
    from[count] = at
    traits[count] = traitsOf(first)
    ends[count] = last
    note[count] = own
    widths[count + 1] = widths[count] + width
    count += 1
  }
  widths[0] = 0
  segments.forEach(({ text, note: sticky }, index) => {
    starts.push(start)
    const own = sticky ? index : -1
    for (let at = 0; at < text.length;) {
      const code = text.charCodeAt(at)
      const next = text.charCodeAt(at + 1)
      if (code >= 0x3000 && code < 0xa000 && next !== 0x3099 && next !== 0x309a) {
        put(start + at, code, code, glyphs.full(code) ? 1 : glyphs.em(text[at]), own)
        at += 1
        continue
      }
      CLUSTER.lastIndex = at
      const cluster = CLUSTER.exec(text)?.[0] ?? text[at]
      let done = at
      for (const part of kindOf(cluster) === LATIN ? chop(cluster, measure * 0.45, glyphs) : [cluster]) {
        put(start + done, part.charCodeAt(0), part.charCodeAt(part.length - 1), glyphs.em(part), own)
        done += part.length
      }
      at += cluster.length
    }
    start += text.length
  })
  from[count] = length

  // ---------- となりあう字のあいだ（k … k−1 番目と k 番目のあいだ） ----------
  // tight … 必ずつめるあき、spare … つめてもよいあき、cut … ここで行を分けるときの、もったいなさ。
  // tights・spares・joints・notes … それぞれの、前からの合計（行の長さを、すぐに出すため）
  tights[0] = 0; spares[0] = 0; joints[0] = 0
  notes[0] = 0; notes[1] = note[0] >= 0 ? 1 : 0
  for (let k = 1; k < count; k += 1) {
    const before = traitsOf(ends[k - 1])
    const after = traits[k]
    const a = traits[k - 1] & KIND
    const b = after & KIND
    const own = note[k]
    const last = note[k - 1]
    const inside = own >= 0 && own === last
    notes[k + 1] = notes[k] + (own >= 0 && own !== last ? 1 : 0)
    tight[k] = 0
    spare[k] = 0
    if (last < 0) {
      if (own < 0 && (((a === CLOSE || a === STOP) && b >= OPEN && b <= MIDDLE) || (b === OPEN && (a === OPEN || a === MIDDLE || ends[k - 1] === WIDE_SPACE)))) tight[k] = 0.5
      else if (a === CLOSE || ends[k - 1] === COMMA || (b === OPEN && own < 0 && a !== SPACE)) spare[k] = 0.25
    }
    tights[k] = tights[k - 1] + tight[k]
    spares[k] = spares[k - 1] + spare[k]
    joints[k] = joints[k - 1] + (inside ? 0 : 1)
    if (b === SPACE || after & BARS_START || (before & BARS_END && a !== SPACE)) cut[k] = Infinity
    else if (inside) cut[k] = 1.8 + 1.5 * noteCost(segments[own].text, from[k] - starts[own])
    else if (a === LATIN) cut[k] = b === LATIN ? 0.4 : after & COUNTS ? 0.6 : 0
    else if (a === KATAKANA && b === KATAKANA) cut[k] = 0.5
    else if (a === KANJI && b === KANJI) cut[k] = 0.12
    else cut[k] = b === LATIN && before & LEADS ? 0.4 : 0
  }
  const closes = (k: number) => note[k] < 0 && ((traits[k] & KIND) === CLOSE || (traits[k] & KIND) === STOP)
  const hangs = (k: number) => note[k] < 0 && (traits[k] & KIND) === OPEN
  /** i 番目から j 番目の前までを一行にしたときの、つめる前の長さ */
  const lengthOf = (i: number, j: number) => widths[j] - widths[i] - tights[j - 1] + tights[i]
    + NOTE_FRAME * (notes[j] - notes[i] + (i > 0 && note[i] >= 0 && note[i] === note[i - 1] ? 1 : 0))
    - (hangs(i) ? 0.5 : 0) - ((traits[j - 1] & KIND) === SPACE ? widths[j] - widths[j - 1] : 0)
  /** その行の、見えているいちばん後ろの字（行の終わりの空白は、数えない） */
  const lastOf = (i: number, j: number) => (j - i > 1 && (traits[j - 1] & KIND) === SPACE ? j - 2 : j - 1)
  /** その行の、広げられる字間の数（付箋の言葉の中は、広げない） */
  const gapsOf = (i: number, j: number) => Math.max(1, joints[lastOf(i, j)] - joints[i])

  // ---------- いちばんよい切りかた ----------
  for (let k = 0; k <= count; k += 1) cost[k] = Infinity
  cost[0] = 0
  let near = 1
  for (let i = 0; i < count; i += 1) {
    if (cost[i] === Infinity) continue
    const room = measure - (i ? 0 : indent)
    let found = false
    // 短すぎる行は、くらべない（行の終わりの候補は、i が進めば、うしろへしか動かない）
    near = Math.max(near, i + 1)
    while (near < count && room - lengthOf(i, near) > LOOSEST) near += 1
    let most = Math.max(i + 1, near - 1)
    for (let j = near; j <= count; j += 1) {
      const slack = room - lengthOf(i, j)
      const end = closes(j - 1) ? 0.5 : 0
      const give = spares[j - 1] - spares[i]
      if (slack < -(end + give + 1.05)) break
      if (slack >= -end - 0.002) most = j
      const done = j === count
      if (!done && cut[j] === Infinity) continue
      let price = done ? 0 : cut[j]
      if (slack >= 0) { if (!done) price += (slack / gapsOf(i, j) / 0.05) ** 2 }
      else {
        const need = -slack - end
        if (need > give + 0.002) continue
        if (need > 0.002) price += 0.15 + 1.2 * (need / give) ** 2
      }
      if (done && i) {
        // 段落の最後の行が、一字・二字だけにならないように
        const letters = j - i - (closes(j - 1) ? 1 : 0) - (closes(j - 2) ? 1 : 0)
        price += letters <= 1 ? 9 : letters === 2 ? 1.6 : letters === 3 ? 0.2 : 0
      }
      found = true
      if (cost[i] + price < cost[j]) { cost[j] = cost[i] + price; back[j] = i }
    }
    if (found) continue
    // 切れない長い語のために、大きくあくとき：入るところまで入れる
    for (let j = most; j > i; j -= 1) if (cut[j] !== Infinity || j === i + 1) { most = j; break }
    const price = cost[i] + (Math.max(0, room - lengthOf(i, most)) / gapsOf(i, most) / 0.05) ** 2
    if (price < cost[most]) { cost[most] = price; back[most] = i }
  }

  // ---------- 行を書き出す ----------
  const lines: Line[] = []
  for (let j = count; j > 0; j = back[j]) {
    const i = back[j]
    const need = lengthOf(i, j) - (measure - (i ? 0 : indent))
    const end = closes(j - 1) ? Math.min(0.5, Math.max(0, need)) : 0
    const give = spares[j - 1] - spares[i]
    const squeeze = need - end > 0.002 && give ? Math.min(1, (need - end) / give) : 0
    const slack = j < count ? Math.max(0, -need) : 0
    const even = slack / gapsOf(i, j)
    const gap = slack < 0.002 ? 0 : even > WIDEST ? WIDE : even
    const tail = lastOf(i, j)
    let marks: Mark[] | null = null
    for (let k = i; k <= tail; k += 1) {
      const last = k === tail
      const by = last ? end : tight[k + 1] || spare[k + 1] * squeeze
      // 行のいちばん後ろの字には、幅のあるあきを足さない（Safari は、はみ出したあきを次の行の始めに回すことがある）
      if (gap > 0 && from[k + 1] - from[k] > 1 && note[k] < 0) (marks ??= []).push({ from: from[k], to: from[k + 1], after: (last ? 0 : gap) - by, kind: 'word' })
      else if (by > 0.002) (marks ??= []).push({ from: from[k + 1] - 1, to: from[k + 1], after: -by, kind: 'char' })
    }
    if (tail < j - 1) (marks ??= []).push({ from: from[j - 1], to: from[j], after: 0, kind: 'gone' })
    lines.push({
      from: from[i], to: from[j], marks: marks ?? NO_MARKS, gap, hang: hangs(i),
      open: j < count && note[j] >= 0 && note[j] === note[j - 1],
      rest: even > WIDEST ? slack - gap * gapsOf(i, j) : 0,
    })
  }
  return lines.reverse()
}

/** 見出しの、約物のあき。center … 中央にそろえる行（始めと終わりのあきもとって、見た目のまんなかに置く） */
export function headlineMarks(text: string, center: boolean): { marks: Mark[]; hang: boolean } {
  const marks: Mark[] = []
  const chars = Array.from(text)
  let at = 0
  chars.forEach((char, index) => {
    const next = chars[index + 1]
    const [a, b] = [kindOf(char), next === undefined ? OTHER : kindOf(next)]
    const closing = a === CLOSE || a === STOP
    const tight = next === undefined ? center && closing : (closing && b >= OPEN && b <= MIDDLE) || (b === OPEN && (a === OPEN || a === MIDDLE || char === '\u3000'))
    if (tight) marks.push({ from: at, to: at + char.length, after: -0.5, kind: 'char' })
    at += char.length
  })
  return { marks, hang: kindOf(text) === OPEN }
}
