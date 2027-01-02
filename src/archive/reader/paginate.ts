import { blockSize, sourceText, type Block, type BookSection, type SolidBlock, type TextRole } from './bookSections'
import { glyphsFor, type Glyphs } from './glyphs'
import { emptyLines, entryLines, sourceLines, themeLines, titleLines, type GuideForm } from './headlines'
import { setLines, type Line } from './lines'
import type { Typeset } from './typeset'

// ページ割り：章を行に組んで（lines.ts）、見出しの高さを出し、ページに分ける。
// 画面の配置を使わない計算だけなので、一章が 1 ミリ秒もかからず、どのブラウザーでも同じページになる。
//
// CSS の段組（columns）を使わない理由：
// ・「見出しをページの下に残さない」「一行だけのページを作らない」を、どのブラウザーでも同じように守れる（Safari は break-after: avoid を見てくれない）
// ・一枚のページに、そのページの文章だけを置ける（めくるあいだに何枚も重なる紙が軽い。選ぶ・読み上げる・写すときも、そのページの文章だけになる）
// ・目次のページ番号が、ひらいたときから、すべて正しい

/** ページに置くひと切れ。from〜to … 文章のうち、このページに出る文字（かたまりは 0〜1）。first … 何行目からか */
export type Piece = { block: number; top: number; from: number; to: number; first: number; lines: number; open: boolean; close: boolean }

export type SectionPages = {
  pages: Piece[][]
  /** それぞれのページの、はじめの文字の位置（章の中で） */
  starts: number[]
  /** それぞれのページで、文字のあるいちばん下（px） */
  used: number[]
  /** 文章の行（かたまりの番号 → 行） */
  lines: ReadonlyMap<number, Line[]>
  /** はじめのページの下に、動画の名前を置くか */
  source: boolean
}

/** 組んだひとかたまり。lines … 文章の行（見出しなどは、行を持たない） */
type Metric = { height: number; lines: readonly Line[] }

/** 端数のために、版面の下へはみ出してよい長さ（px） */
const SLACK = 2

// ---------- 文章 ----------

/** 文章の種類ごとの、左右のあき（本文の字の数）と、字下げ（字の数。book-pages.css の .bp-p の text-indent と同じ） */
export const TEXT_STYLE: Record<TextRole, { inset: number; indent: number }> = {
  lead: { inset: 1, indent: 0 },
  body: { inset: 0, indent: 1 },
  extra: { inset: 0, indent: 1 },
  question: { inset: 1, indent: 0 },
  own: { inset: 0, indent: 0 },
  memo: { inset: 0, indent: 0 },
}

// ---------- 見出しなどの高さ ----------

/** 二行の題が並ぶ「級のはじめ」の、上からの寸法（px）。book-pages.css の .bp-open と同じ */
function openHeight(first: boolean, theme: number, title: number, typeset: Typeset): number {
  const { compact } = typeset
  const top = first && !compact ? 66 : 0                                    // 資産の名前 18 ＋ 大きな番号 48
  return top + theme * typeset.theme.line + (compact ? 25 : 33) + (compact ? 3 : 11) + title * typeset.title.line + (compact ? 4 : 12)
}

/** 行送りの整数倍に */
const whole = (height: number, line: number) => Math.ceil(height / line - 0.02) * line

type StageHead = Extract<SolidBlock, { shape: 'stage-head' }>
const headHeight = ({ stage, number, title, book }: StageHead, typeset: Typeset, glyphs: Glyphs) =>
  openHeight(stage === 1, themeLines(book.title, stage > 1 || typeset.compact ? number : null, typeset, glyphs).length, titleLines(title, typeset, glyphs).length, typeset)

/** 付箋の案内と本文のあき（px） */
export const GUIDE_GAP = 11
/** 付箋の案内のために、級のはじめを高くする長さ：枠つきなら、枠（上下のあき 6 と、枠線 1.5 ずつ。book-pages.css の .bp-guide-full と同じ）も。下のあきも */
const guideRoom = ({ guide, guideAlone }: Typeset, form: GuideForm) => (form === 'framed' ? guide.lines * guide.line + 15 : guideAlone.line) + GUIDE_GAP
/** 付箋の案内の形。題のすぐ下に、ページからはみ出さずに入るほう（どちらも入らない、ごく低いページでは、置かない） */
export const guideForm = (block: StageHead, typeset: Typeset, glyphs: Glyphs) => (block.guide
  ? (['framed', 'line'] as const).find((form) => whole(headHeight(block, typeset, glyphs) + guideRoom(typeset, form), typeset.line) <= typeset.rows * typeset.line)
  : undefined)
/** 指で押すところの、いちばん小さい高さ（px） */
const TOUCH = 44

/** かたまりの高さ。行送りの整数倍（見開きの左右で、本文の行がそろう）。章のおわりに置くものは、そのままの高さ */
export function solidHeight(block: SolidBlock, typeset: Typeset, glyphs: Glyphs): number {
  const { line, compact } = typeset
  switch (block.shape) {
    case 'stage-head': {
      const guide = guideForm(block, typeset, glyphs)
      return whole(headHeight(block, typeset, glyphs) + (guide ? guideRoom(typeset, guide) : 0), line)
    }
    case 'mine-head':
      return whole(openHeight(false, themeLines(block.book.title, block.number, typeset, glyphs).length, 1, typeset), line)
    case 'divider':
      return line * 2
    // 一ページに 6 行しか入らないときは、つめて、はじめの題まで同じページに
    case 'contents-head':
      return line * (typeset.rows > 6 ? 2 : 1.5)
    case 'chapter':
      return whole(line * 1.5, line)
    case 'entry': {
      const own = entryLines(block.book.title, block.quizzable, typeset, glyphs).length * typeset.entry.line + 8
      // 指で押す画面では、一行だけの題も、押しやすい高さに（行送りの半分きざみ）
      return typeset.touch ? Math.ceil(Math.max(own, TOUCH) / line * 2 - 0.04) * line / 2 : whole(own, line)
    }
    case 'contents-empty':
      return whole(emptyLines(typeset, glyphs).length * line + (compact ? 6 : 18) + 36, line)
    case 'next':
      return 74
    case 'extra-head':
    case 'own-head':
    case 'blank-count':
      return line
    case 'title':
    case 'colophon':
      return typeset.text.height
  }
}

// ---------- ページに分ける ----------
//
// 行の切れ目（lines.ts）と同じように、章の全体を見て、もったいなさ（下の表）の合計がいちばん小さくなる切りかたを選ぶ。
// ふつうの文章では、ページの下まで順に詰めたものと同じになる。上から詰めるだけでは、見出しだけ・一行だけのページができるところで、前のページから行を送る。

/** ページが一枚ふえること */
const PAGE = 4
/** 見出しの上などのあきを、章の全体で半分にすること。見開きでは、左右のページの行がそろわなくなるので、なるべくしない */
const TIGHT = 5
const TIGHT_SPREAD = 10
/** ページの下があくこと：一行につき、と、ページの高さに対する割合の二乗に */
const WHITE = 0.6
const EMPTY = 12
/** まだ置ける行を置かずに、ページの下をあけること（一行につき、さらに）：段落のとちゅうで・段落の切れ目で・見出しの前で。どこかであけるなら、うしろのページで（EARLY） */
const SHORT = 2
const SHORT_END = 1.2
const SHORT_HEAD = 0.6
const EARLY = 0.4
/** 一行だけのページ・二行だけのページ・三行か四行だけのページ・「次の級」の案内だけのページ */
const ONE_ROW = 18
const TWO_ROWS = 12
const FEW_ROWS = 1.5
const ONLY_TAIL = 12
/** 段落のはじめの一行だけを、ページのいちばん下に置くこと（質問や見出しのすぐあとでは、二行はほしい） */
const FIRST_LINE = 0.15
const FIRST_AFTER_ASK = 2.5
const FIRST_AFTER_HEAD = 40
/** 質問をとちゅうで分けること・質問と答えを離すこと */
const DIVIDE = 5
const APART = 30
/** 級・書きこみ・目次のはじめのページに、題だけを置くこと（題でいっぱいになる、横にした電話の低いページでは、次の見出しだけを下に残すより、扉のように題だけにする） */
const ONLY_TITLE = 10
/** ページの下に見出しだけを残すこと・段落の最後の一行だけを次のページへ送ること */
const ALONE = 80
/** 付箋の言葉のとちゅうで分けること（ほかに切りようがないときだけ） */
const NEVER = 1000

const isDivider = (block: Block) => block.kind === 'solid' && block.shape === 'divider'
const isOpening = (block: Block | undefined) => block?.kind === 'solid' && (block.shape === 'stage-head' || block.shape === 'mine-head' || block.shape === 'contents-head')

/** 切り分けられない一つ：文章の一行（at 行目）か、見出しなどの全体。cost … この前でページを分ける、もったいなさ */
type Unit = { block: number; at: number; height: number; gap: number; cost: number }

function unitsOf(blocks: Block[], metrics: Metric[], line: number, tight: boolean): Unit[] {
  return blocks.flatMap((block, index) => {
    const before = blocks[index - 1]
    const { height, lines } = metrics[index]
    const gap = Math.round((tight ? block.tight ?? block.before : block.before) * line)
    const parted = isOpening(before) ? ONLY_TITLE : !before?.keep ? 0 : before.kind === 'text' ? APART : ALONE
    if (block.kind === 'solid') return [{ block: index, at: 0, height, gap, cost: parted }]
    return lines.map((_, at): Unit => {
      if (!at) return { block: index, at, height: line, gap, cost: parted }
      const first = at > 1 ? 0 : !before?.keep ? FIRST_LINE : before.kind === 'text' ? FIRST_AFTER_ASK : FIRST_AFTER_HEAD
      return { block: index, at, height: line, gap: 0, cost: lines[at - 1].open ? NEVER : (at === lines.length - 1 ? ALONE : 0) + first + (block.keep ? DIVIDE : 0) }
    })
  })
}

/** いちばんよい切りかた：それぞれのページの、はじめの Unit の番号。foot … はじめのページの下に、あけておく行の数（動画の名前） */
function bestBreaks(blocks: Block[], list: Unit[], line: number, rows: number, foot: number): { heads: number[]; cost: number } {
  const cost = new Float64Array(list.length + 1).fill(Infinity)
  const back = new Int32Array(list.length + 1)
  cost[0] = 0
  // more … この前で分けるとき、次によい切れ目まで進むのに要る高さ。それがページに入るのに分けたら、下をあけすぎ
  const more = new Float64Array(list.length + 1)
  for (let at = list.length - 1; at > 0; at -= 1) more[at] = list[at].gap + list[at].height + (at + 1 < list.length && list[at + 1].cost >= DIVIDE ? more[at + 1] : 0)
  for (let from = 0; from < list.length; from += 1) {
    const space = from ? rows : rows - foot
    const limit = space * line + SLACK
    let y = 0
    let print = 0
    let tail = true
    for (let to = from; to < list.length; to += 1) {
      const { block, height, gap } = list[to]
      const made = blocks[block]
      // ページのいちばん上に来た区切りの罫は、いらない
      if (y || !isDivider(made)) {
        y += (y ? gap : 0) + height
        print += height
      }
      if (y > limit && to > from) break
      tail &&= made.kind === 'solid' && Boolean(made.tail)
      const next = list[to + 1]
      let price = cost[from] + PAGE
      if (from) price += print < 1.6 * line ? ONE_ROW : print < 2.6 * line ? TWO_ROWS : print < Math.min(4.6, rows * 0.3) * line ? FEW_ROWS : 0
      if (from && tail) price += ONLY_TAIL
      if (next) {
        const white = Math.max(0, space - y / line)
        const after = blocks[next.block]
        const short = y + more[to + 1] > limit ? 0 : (next.at ? SHORT : after.kind === 'solid' && after.keep ? SHORT_HEAD : SHORT_END) + EARLY * Math.min(2, (list.length - to) / rows)
        price += next.cost + white * (WHITE + short) + EMPTY * (white / rows) ** 2
      }
      if (price < cost[to + 1]) { cost[to + 1] = price; back[to + 1] = from }
    }
  }
  const heads: number[] = []
  for (let at = list.length; at > 0; at = back[at]) heads.unshift(back[at])
  return { heads, cost: cost[list.length] }
}

function breakSection(blocks: Block[], metrics: Metric[], { line, rows, spread }: Typeset, foot: number): Omit<SectionPages, 'lines' | 'source'> {
  let list = unitsOf(blocks, metrics, line, false)
  let best = bestBreaks(blocks, list, line, rows, foot)
  if (best.heads.length > 1) {
    const close = unitsOf(blocks, metrics, line, true)
    const other = bestBreaks(blocks, close, line, rows, foot)
    if (other.cost + (spread ? TIGHT_SPREAD : TIGHT) < best.cost) { list = close; best = other }
  }

  const offsets: number[] = []
  blocks.reduce((offset, block, index) => { offsets[index] = offset; return offset + blockSize(block) }, 0)
  const plan: Omit<SectionPages, 'lines' | 'source'> = { pages: [], starts: [], used: [] }
  best.heads.forEach((from, page) => {
    const pieces: Piece[] = []
    let y = 0
    for (const { block: index, at, height, gap } of list.slice(from, best.heads[page + 1])) {
      const block = blocks[index]
      if (!y && isDivider(block)) continue
      const { lines } = metrics[index]
      const top = y + (y ? gap : 0)
      const last = pieces[pieces.length - 1]
      const to = lines[at]?.to ?? blockSize(block)
      const close = at + 1 >= lines.length
      y = top + height
      if (last?.block === index) Object.assign(last, { to, lines: last.lines + 1, close })
      else pieces.push({ block: index, top, from: lines[at]?.from ?? 0, to, first: at, lines: lines.length ? 1 : 0, open: at === 0, close })
    }
    plan.pages.push(pieces)
    plan.starts.push(pieces.length ? offsets[pieces[0].block] + pieces[0].from : 0)
    plan.used.push(y)
  })
  return plan
}

/** 動画の名前を、版面の下のはしから、どれだけ下の余白へ出してよいか（ノンブルには、かからない）・本文とのあき（px） */
export const sourceDrop = ({ height, text, compact }: Typeset) => Math.min(compact ? 3 : 8, Math.max(0, Math.round((height - text.top - text.height) / 2 - 13)))
const SOURCE_GAP = 6

/** 一つの章を組んで、ページに分ける */
export function setSection(section: BookSection, typeset: Typeset, glyphs: Glyphs): SectionPages {
  const lines = new Map<number, Line[]>()
  const metrics = section.blocks.map((block, index): Metric => {
    if (block.kind === 'solid') return { height: solidHeight(block, typeset, glyphs), lines: [] }
    const { inset, indent } = TEXT_STYLE[block.role]
    const asked = block.role === 'question'
    const size = asked ? typeset.question : typeset.size
    const own = setLines(block.segments, (typeset.cols - inset * 2) * typeset.size / size, indent, asked ? glyphsFor(size, glyphs.id) : glyphs)
    lines.set(index, own)
    return { height: own.length * typeset.line, lines: own }
  })
  // 動画の名前は、はじめのページの、いちばん下の行に置く（題だけでいっぱいの小さなページには、置かない）。
  // 付箋をはがすと、隠れていた言葉が出て、行がふえることがある。本文が動かないように、多いほうの行の数をあけておく
  const named = section.source ? Math.max(...[false, true].map((lifted) => sourceLines(sourceText(section.source ?? [], () => lifted), typeset, glyphs).length)) : 0
  const foot = Math.ceil((named * typeset.source.line + SOURCE_GAP - sourceDrop(typeset)) / typeset.line - 0.02)
  const source = named > 0 && metrics[0].height + foot * typeset.line <= typeset.rows * typeset.line
  return { ...breakSection(section.blocks, metrics, typeset, source ? foot : 0), lines, source }
}
