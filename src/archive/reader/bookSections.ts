import { echoPrintings } from '@/lib/echo-printings'
import { learningPages } from '../../lib/learning-pages'
import { GENRES, formatDate } from '../data'
import { VOLUME_LABELS, acquiredStage, questionFor, volumeFor, volumeTitle } from '../learning'
import { hasQuiz } from '../stageRules'
import type { AnswerRecord, Book, GenreId, VolumeStage } from '../types'
import { mineSection, stageSection } from './bookTypes'

// 一冊の学びの書に綴じるもの（扉 → 目次 → 学びのページ → 奥付）を、会員の記録から順に並べる。
// ここでは「何を、どの順に刷るか」だけを決める。何ページになるかは paginate.ts、見た目は bookPages.tsx。
//
// ・学びのページ：四つの資産の順（金融 → 人的 → 関係 → 経験）。資産の中は、初級を獲得した順。獲得した級だけを、初級 → 中級 → 上級
// ・本人の言葉（一言・気づき・エコーへの答え）があるテーマは、そのテーマのおわりに「わたしの書きこみ」

export const CHAPTERS = Object.keys(GENRES) as GenreId[]

/** 文章のひと切れ。note … 付箋を貼る言葉（id は本の中でひとつ。tone は付箋の色 0〜3） */
export type Segment = { text: string; note?: { id: string; tone: number } }

/** 動画の名前のひと切れ。notes … 同じ級で付箋に隠れている言葉なら、その付箋の id（どれか一枚をはがすまで「○○」と刷る） */
export type SourcePart = { text: string; notes?: string[] }

/** 扉と奥付に刷るもの：著者（会員の名前）・入会日・本の名前（エコーが本の姿を選んだあと） */
export type Imprint = { author: string; joined: string | null; bookName: string | null }

export type TextRole = 'lead' | 'body' | 'extra' | 'question' | 'own' | 'memo'

type Spacing = {
  /** 上のあき（行の数） */
  before: number
  /** 最後のページに少しだけこぼれるときに、つめてよい上のあき */
  tight?: number
  /** 見出し：次の文章と離さない（ページのいちばん下に見出しだけを残さない） */
  keep?: boolean
}

/** 行の切れ目で、次のページへ続けられる文章 */
export type TextBlock = Spacing & { kind: 'text'; role: TextRole; segments: Segment[]; text: string }

/** 二つのページに分けない、ひとかたまり */
export type SolidBlock = Spacing & {
  kind: 'solid'
  /** 章のおわりに添えるもの（次の級のこと・白紙のページの数）。これだけを、最後のページに残さない */
  tail?: boolean
} & (
  /** guide … 付箋のある級で、題のすぐ下に、付箋のはがしかたを刷る */
  | { shape: 'stage-head'; book: Book; stage: VolumeStage; number: number; title: string; guide: boolean }
  | { shape: 'divider'; genre: GenreId }
  | { shape: 'extra-head'; label: string }
  | { shape: 'next'; book: Book; owned: VolumeStage; next: VolumeStage; quizzable: boolean }
  | { shape: 'mine-head'; book: Book; number: number }
  | { shape: 'own-head'; label: string; detail: string }
  | { shape: 'contents-head'; count: number }
  | { shape: 'contents-empty' }
  | { shape: 'chapter'; genre: GenreId; count: number }
  | { shape: 'entry'; book: Book; number: number; owned: VolumeStage; quizzable: boolean }
  | { shape: 'blank-count'; count: number }
  | { shape: 'title'; imprint: Imprint }
  | { shape: 'colophon'; imprint: Imprint }
)

export type Block = TextBlock | SolidBlock

export type SectionKind = 'title' | 'contents' | 'stage' | 'mine' | 'colophon'

export type BookSection = {
  key: string
  kind: SectionKind
  chapter: GenreId | null
  /** どのテーマの本文か（扉・目次・奥付は null） */
  book: Book | null
  /** 資産の中の何番目のテーマか（1 から） */
  number: number
  label: string
  blocks: Block[]
  /** はじめのページの下に小さく置く、もとになった動画の名前（テーマの、はじめの章だけ） */
  source: SourcePart[] | null
  /** 中身の版：文章が変わったら、測り直す */
  rev: string
  /** そのテーマの最後の章か（見開きでは、次のテーマを左のページから始める） */
  last: boolean
}

export type Theme = { book: Book; owned: VolumeStage; number: number; sections: BookSection[] }

export type BookContents = {
  sections: BookSection[]
  chapters: { genre: GenreId; themes: Theme[] }[]
  /** まだ白紙のテーマの数 */
  blank: number
}

export type BookSource = {
  books: Book[]
  catalogBooks: Book[]
  answers: AnswerRecord[]
  imprint: Imprint
}

/** 公開中で、まだ獲得していないテーマ（一覧に「まだ白紙のページ」として出るもの） */
export function blankThemes(books: Book[], catalogBooks: Book[]): Book[] {
  const owned = new Set(books.map((book) => book.id))
  return catalogBooks.filter((book) => book.publicationStatus !== 'draft' && !owned.has(book.id) && learningPages().isReflectedPage(book.id))
}

// 文章の中身から作る短い印（cyrb53）。文章が直ったページだけを測り直すため
function fingerprint(text: string): string {
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index)
    a = Math.imul(a ^ code, 2654435761)
    b = Math.imul(b ^ code, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)
}

// 保存してある記録には、古いものや、欠けているものもある。足りないところは、空として組む（一つのテーマのために、本の全体がひらけなくならないように）
const words = (value: string | null | undefined) => (typeof value === 'string' ? value.trim() : '')
const listOf = <T,>(value: T[] | null | undefined): T[] => (Array.isArray(value) ? value : [])

const paragraphs = (text: string) => text.split(/\n\s*\n/).map((item) => item.trim()).filter(Boolean)
// 会員が書いた文章：改行ごとに一段落。空の行は、段落のあいだの小さなあきにする
const ownLines = (text: string) => {
  const lines: { text: string; gap: boolean }[] = []
  let gap = false
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim()
    if (!line) { gap = lines.length > 0; continue }
    lines.push({ text: line, gap })
    gap = false
  }
  return lines
}

const plain = (role: TextRole, text: string, spacing: Spacing): TextBlock => ({ kind: 'text', role, segments: [{ text }], text, ...spacing })

/** もとになった動画の名前。題は、動画会員サイトにあるまま（題の中に『』があるときは、外を「」に）。
 *  covered … 同じ級で付箋に隠れている言葉と、その付箋。題の中にあるときは、付箋をはがすまで、答えが見えないようにする（sourceText） */
function sourceOf(book: Book, stage: VolumeStage, covered: Map<string, string[]>): SourcePart[] | null {
  const title = words(book.videoTitle)
  if (!title) return null
  const [open, close] = title.includes('『') && !title.includes('「') ? ['「', '」'] : ['『', '』']
  const parts = learningPages().clozeSegments(title, stage, [...covered.keys()]).map(({ text, cloze }): SourcePart => (cloze ? { text, notes: covered.get(text) } : { text }))
  return [{ text: `動画${open}` }, ...parts, { text: `${close}より` }]
}

/** 動画の名前の文字。lifted … その付箋が、いまはがしてあるか */
export const sourceText = (source: SourcePart[], lifted: (note: string) => boolean) => source.map(({ text, notes }) => (notes && !notes.some(lifted) ? '○○' : text)).join('')

function clozeText(role: TextRole, text: string, id: string, stage: VolumeStage, phrases: string[] | undefined, spacing: Spacing): TextBlock {
  let tone = 0
  const segments: Segment[] = learningPages().clozeSegments(text, stage, phrases)
    .filter((segment) => segment.text)
    .map((segment, index) => (segment.cloze ? { text: segment.text, note: { id: `${id}/${index}`, tone: tone++ % 4 } } : { text: segment.text }))
  return { kind: 'text', role, segments, text: segments.map((segment) => segment.text).join(''), ...spacing }
}

const revision = (blocks: Block[], source: SourcePart[] | null) => fingerprint([...blocks.map((block) => {
  if (block.kind === 'text') return `${block.role}\u0001${block.segments.map((segment) => (segment.note ? `\u0002${segment.text}\u0003` : segment.text)).join('')}`
  if (block.shape === 'stage-head') return `${block.stage}\u0001${block.number}\u0001${block.title}\u0001${block.book.title}\u0001${block.guide}`
  if (block.shape === 'next') return `${block.shape}\u0001${block.next}\u0001${block.quizzable}`
  if (block.shape === 'mine-head') return `${block.shape}\u0001${block.book.title}`
  if (block.shape === 'own-head') return `${block.shape}\u0001${block.label}\u0001${block.detail}`
  if (block.shape === 'entry') return `${block.shape}\u0001${block.book.title}\u0001${block.number}\u0001${block.quizzable}`
  if (block.shape === 'title' || block.shape === 'colophon') return `${block.shape}\u0001${JSON.stringify(block.imprint)}\u0001${echoPrintings().length}`
  return block.shape
}), ...(source ?? []).map((part) => (part.notes ? `\u0002${part.text}\u0003` : part.text))].join('\u0000'))

const section = (kind: SectionKind, key: string, label: string, blocks: Block[], more: Partial<BookSection> = {}): BookSection => ({
  key, kind, label, blocks, rev: revision(blocks, more.source ?? null), chapter: null, book: null, number: 0, source: null, last: true, ...more,
})

function stageSectionOf(book: Book, stage: VolumeStage, number: number, owned: VolumeStage): BookSection {
  const volume = volumeFor(book, stage)
  const key = stageSection(book.id, stage)
  const title = volumeTitle(book, stage)
  const blocks: Block[] = []
  const lead = words(volume.keyPoint)
  if (lead) blocks.push(clozeText('lead', lead, `${key}/lead`, stage, volume.clozePhrases, { before: 0 }))
  const body = paragraphs(words(volume.body))
  if (body.length) blocks.push({ kind: 'solid', shape: 'divider', genre: book.genre, before: 0, keep: true })
  body.forEach((paragraph, index) => blocks.push(clozeText('body', paragraph, `${key}/${index}`, stage, volume.clozePhrases, { before: 0 })))
  for (const [label, text] of [['具体例', volume.example], ['補足', volume.supplement]] as const) {
    if (!words(text)) continue
    blocks.push({ kind: 'solid', shape: 'extra-head', label, before: 1, tight: 0.5, keep: true })
    for (const paragraph of paragraphs(text)) blocks.push(plain('extra', paragraph, { before: 0 }))
  }
  // 付箋に隠れている言葉と、その付箋（同じ言葉に何枚も貼ってあることがある）
  const covered = new Map<string, string[]>()
  for (const block of blocks) {
    if (block.kind !== 'text') continue
    for (const { text, note } of block.segments) if (note) covered.set(text, [...covered.get(text) ?? [], note.id])
  }
  const guide = covered.size > 0
  blocks.unshift({ kind: 'solid', shape: 'stage-head', book, stage, number, title, guide, before: 0 })
  // 獲得した最後の級のおわりに、次の級のこと。クイズのないテーマ（初級だけ）には、次の級がないので何も書かない
  const quizzable = hasQuiz(book)
  if (stage === owned && owned < 3 && quizzable) {
    blocks.push({ kind: 'solid', shape: 'next', book, owned, next: (owned + 1) as VolumeStage, quizzable, before: 1, tight: 0.5, tail: true })
  }
  return section('stage', key, `${book.title}\u3000${VOLUME_LABELS[stage]}`, blocks, { chapter: book.genre, book, number, source: stage === 1 ? sourceOf(book, stage, covered) : null, last: false })
}

function mineSectionOf(book: Book, number: number, answers: AnswerRecord[]): BookSection | null {
  const note = words(book.note)
  const reflections = listOf(book.reflections).filter((item) => words(item.text))
  const own = answers.filter((answer) => answer.bookId === book.id && words(answer.answer))
    .sort((a, b) => words(a.answeredAt).localeCompare(words(b.answeredAt)))
  if (!note && !reflections.length && !own.length) return null
  const blocks: Block[] = [{ kind: 'solid', shape: 'mine-head', book, number, before: 0, keep: true }]
  const write = (text: string, role: TextRole = 'own') => ownLines(text).forEach((line) => blocks.push(plain(role, line.text, { before: line.gap ? 1 : 0, tight: line.gap ? 0.5 : 0 })))
  const head = (label: string, detail: string) => blocks.push({ kind: 'solid', shape: 'own-head', label, detail, before: blocks.length > 1 ? 1 : 0, tight: blocks.length > 1 ? 0.5 : 0, keep: true })
  if (note) {
    head('ひとこと', '')
    write(note)
  }
  for (const item of reflections) {
    head('その後の気づき', formatDate(item.createdAt))
    write(item.text)
  }
  for (const answer of own) {
    head('エコーの問いかけ', formatDate(answer.answeredAt))
    const question = answer.questionSnapshot ?? questionFor(book, answer.questionId)
    if (words(question?.prompt)) blocks.push({ ...plain('question', words(question?.prompt), { before: 0 }), keep: true })
    write(answer.answer)
    if (words(answer.memo)) write(`メモ\u3000${words(answer.memo)}`, 'memo')
  }
  return section('mine', mineSection(book.id), `${book.title}\u3000わたしの書きこみ`, blocks, { chapter: book.genre, book, number, last: true })
}

const earnedAt = (book: Book) => words(listOf(book.pageAcquisitions).find((item) => item.stage === 1)?.acquiredAt) || words(book.discoveredAt)

export function bindBook({ books, catalogBooks, answers, imprint }: BookSource): BookContents {
  const chapters: BookContents['chapters'] = []
  for (const genre of CHAPTERS) {
    // 新しく獲得したページは books の先頭に入る。同じ時刻に獲得したものは、うしろにあるほうが先
    const earned = books
      .map((book, index) => ({ book, index, owned: acquiredStage(book), at: earnedAt(book) }))
      .filter((item) => item.book.genre === genre && item.owned > 0)
      .sort((a, b) => a.at.localeCompare(b.at) || b.index - a.index)
    if (!earned.length) continue
    chapters.push({
      genre,
      themes: earned.map(({ book, owned }, index) => {
        const stage = owned as VolumeStage
        const sections = ([1, 2, 3] as VolumeStage[]).filter((item) => item <= stage).map((item) => stageSectionOf(book, item, index + 1, stage))
        const mine = mineSectionOf(book, index + 1, answers)
        if (mine) sections.push(mine)
        sections[sections.length - 1].last = true
        return { book, owned: stage, number: index + 1, sections }
      }),
    })
  }
  const blank = blankThemes(books, catalogBooks).length
  const count = chapters.reduce((total, chapter) => total + chapter.themes.length, 0)
  const contents: Block[] = [{ kind: 'solid', shape: 'contents-head', count, before: 0, keep: true }]
  if (!count) contents.push({ kind: 'solid', shape: 'contents-empty', before: 1, tight: 0.5 })
  for (const { genre, themes } of chapters) {
    contents.push({ kind: 'solid', shape: 'chapter', genre, count: themes.length, before: contents.length > 1 ? 1 : 0, tight: contents.length > 1 ? 0.5 : 0, keep: true })
    for (const { book, owned, number } of themes) contents.push({ kind: 'solid', shape: 'entry', book, number, owned, quizzable: hasQuiz(book), before: 0 })
  }
  if (blank) contents.push({ kind: 'solid', shape: 'blank-count', count: blank, before: 1, tight: 0.5, tail: true })
  return {
    chapters,
    blank,
    sections: [
      section('title', 'title', '扉', [{ kind: 'solid', shape: 'title', imprint, before: 0 }]),
      section('contents', 'contents', '目次', contents),
      ...chapters.flatMap((chapter) => chapter.themes.flatMap((theme) => theme.sections)),
      section('colophon', 'colophon', '奥付', [{ kind: 'solid', shape: 'colophon', imprint, before: 0 }]),
    ],
  }
}

/** その章の「文字の位置」の数えかた：文章は文字数、かたまりは 1 */
export const blockSize = (block: Block) => (block.kind === 'text' ? block.text.length : 1)
