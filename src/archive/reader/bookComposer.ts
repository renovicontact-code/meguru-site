import { blockSize, type BookContents, type BookSection } from './bookSections'
import { START, type BookLayout, type BookPlace, type PageSide, type ReaderPage } from './bookTypes'
import { glyphsFor, type Glyphs } from './glyphs'
import { setSection, type SectionPages } from './paginate'
import type { Typeset } from './typeset'

// 組版（くみはん）：本の全体を、ひと息にページへ割る。
//
// 組むのは計算だけなので（paginate.ts・lines.ts）、すべてのテーマ・すべての級がそろった本（約 27 万字）でも、パソコンで、はじめの一度が 0.7〜0.9 秒、二度めからは 0.1〜0.3 秒（電話では、その数倍）。十二テーマの本なら 0.01 秒ほど。
// だから、見積もりのページ数では始めない。目次のページ番号も、ページの総数も、ひらいたときから正しく、あとから動かない。
// 大きな本は、使う側（useBookPages.tsx）が prepare で少しずつ組んでから、compose でまとめる（立体の本の動きを止めないように）。
// 見開きでは、テーマをいつも左のページから始める。

export type BookSnapshot = {
  contents: BookContents
  typeset: Typeset
  glyphs: Glyphs
  layout: BookLayout
  sections: Map<string, BookSection>
  /** 章のはじめのページ（layout.pages の番号） */
  first: Map<string, number>
  /** 章のページ割り */
  pages: Map<string, SectionPages>
}

/** 組むもの：中身・版面・書体（glyphs.ts の fontId） */
export type ComposeJob = { contents: BookContents; typeset: Typeset; font: string }

const settingOf = ({ typeset, font }: ComposeJob) => `${typeset.key}|${font}`
const versionOf = (section: BookSection) => `${section.key}@${section.rev}`

/** 刷るものの全体の印 */
const signature = (contents: BookContents) => `${contents.blank}|${contents.sections.map((section) => `${versionOf(section)}${section.chapter ?? ''}`).join('|')}`

/** 組んだものの控え：書きこみが一つ増えたときは、その章だけを組みなおす。大きさや書体を戻したときは、そのまま使う */
export class BookComposer {
  private sets = new Map<string, Map<string, SectionPages>>()
  private last: { work: string; snapshot: BookSnapshot } | null = null

  /** まだ組んでいない文字の数 */
  restOf(job: ComposeJob): number {
    const known = this.sets.get(settingOf(job))
    return job.contents.sections.reduce((total, section) => (known?.has(versionOf(section)) ? total : total + sizeOf(section)), 0)
  }

  /** 少しだけ（ms の長さ）組んでおく。ぜんぶ組めたら true */
  prepare(job: ComposeJob, ms: number): boolean {
    const until = performance.now() + ms
    const known = this.shelfFor(settingOf(job))
    const glyphs = glyphsFor(job.typeset.size, job.font)
    for (const section of job.contents.sections) {
      const version = versionOf(section)
      if (known.has(version)) continue
      known.set(version, setSection(section, job.typeset, glyphs))
      if (performance.now() > until) return false
    }
    return true
  }

  private shelfFor(setting: string): Map<string, SectionPages> {
    const known = this.sets.get(setting) ?? new Map<string, SectionPages>()
    this.sets.delete(setting)
    // 窓の大きさを変えつづけても、たまりすぎないように
    while (this.sets.size >= 3) this.sets.delete(this.sets.keys().next().value as string)
    this.sets.set(setting, known)
    return known
  }

  compose(job: ComposeJob): BookSnapshot {
    const { contents, typeset, font } = job
    const setting = settingOf(job)
    // 使う側が毎回新しい配列を渡しても、刷るものが同じなら、同じページ割りを返す
    const work = `${setting}|${signature(contents)}`
    if (this.last?.work === work) return this.last.snapshot
    const known = this.shelfFor(setting)
    const glyphs = glyphsFor(typeset.size, font)
    const list: ReaderPage[] = []
    const first = new Map<string, number>()
    const pages = new Map<string, SectionPages>()
    for (const section of contents.sections) {
      const made = known.get(versionOf(section)) ?? setSection(section, typeset, glyphs)
      known.set(versionOf(section), made)
      pages.set(section.key, made)
      first.set(section.key, list.length)
      const add = (part: number) => {
        const index = list.length
        const side: PageSide = !typeset.spread ? 'single' : index % 2 ? 'left' : 'right'
        list.push({ key: `${section.key}#${part}`, section: section.key, part, folio: index + 1, chapter: section.chapter, label: section.label, side })
      }
      made.pages.forEach((_, part) => add(part))
      // 見開き：次のテーマが左のページから始まるように、右のページを一枚あける
      if (typeset.spread && section.last && section.kind !== 'title' && section.kind !== 'colophon' && list.length % 2 === 0) add(made.pages.length)
    }
    const snapshot: BookSnapshot = {
      contents, typeset, glyphs, first, pages,
      sections: new Map(contents.sections.map((section) => [section.key, section])),
      layout: { pages: list, pageWidth: typeset.width, pageHeight: typeset.height, exact: true },
    }
    this.last = { work, snapshot }
    return snapshot
  }
}

/** もう無い章（書きこみを消したとき・級やテーマが外れたとき・まだ獲得していない級へのリンク）のかわりに開くページ：同じテーマの、いちばん上の級のおわり（次の級の案内も、ここにある）。テーマごと無ければ、目次 */
function nearestPage(snapshot: BookSnapshot, section: string): number {
  const theme = section.slice(0, section.lastIndexOf(':'))
  const last = snapshot.contents.sections.filter((item) => item.kind === 'stage' && item.book?.id === theme).pop()
  if (!last) return snapshot.first.get('contents') ?? 0
  return (snapshot.first.get(last.key) ?? 0) + (snapshot.pages.get(last.key)?.pages.length ?? 1) - 1
}

const sizeOf = (section: BookSection) => section.blocks.reduce((total, block) => total + blockSize(block), 0)

/** 場所 → ページの番号 */
export function indexOfPlace(snapshot: BookSnapshot, place: BookPlace): number {
  const key = place.section
  const first = snapshot.first.get(key)
  const section = snapshot.sections.get(key)
  const made = snapshot.pages.get(key)
  if (first === undefined || !section || !made) return nearestPage(snapshot, key)
  let part = 0
  for (let index = 1; index < made.starts.length; index += 1) if (made.starts[index] <= place.offset) part = index
  // 見開きの、あいた右のページ
  const padded = snapshot.layout.pages[first + made.pages.length]?.section === key
  return first + (padded && place.offset >= sizeOf(section) ? made.pages.length : part)
}

/** ページの番号 → 場所。keep … 飛ぶ先や、いままでの場所。いま開いたページ（見開きなら、左右どちらか）の中にあれば、それをそのまま返す
 *（見開きの右のページから始まる級へ飛んだあと、画面を縦にしても、一つ前のページではなく、その級が開くように） */
export function placeOfPage(snapshot: BookSnapshot, index: number, keep?: BookPlace | null): BookPlace {
  const opened = (at: number) => (snapshot.typeset.spread ? Math.floor((at + 1) / 2) : at)
  if (keep && opened(indexOfPlace(snapshot, keep)) === opened(index)) return keep
  const { pages } = snapshot.layout
  const page = pages[Math.min(pages.length - 1, Math.max(0, index))]
  const section = page && snapshot.sections.get(page.section)
  const made = page && snapshot.pages.get(page.section)
  if (!section || !made) return START
  return { section: page.section, offset: page.part >= made.pages.length ? sizeOf(section) : made.starts[page.part] ?? 0 }
}
