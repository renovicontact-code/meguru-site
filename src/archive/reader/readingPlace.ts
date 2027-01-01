import { acquiredStage } from '../learning'
import type { Book, VolumeStage } from '../types'
import { START, mineSection, stageSection, type BookPlace } from './bookTypes'

// 学びの書の、読んでいた場所の覚え書き。会員ごとに持ち、ほかの端末でも続きからひらける（public/meguru/account-sync.js が送る）。
// ページ番号は画面の大きさで変わるので、テーマと級、その中の文字の位置で覚える。

const KEY = 'meguru-book-place-v1'

type Stored = {
  /** テーマの ID。扉・目次・奥付なら null */
  theme: string | null
  /** 級（1〜3）・わたしの書きこみ（mine）。テーマがないときは、扉（title）・目次（contents）・奥付（colophon） */
  stage: VolumeStage | 'mine' | 'title' | 'contents' | 'colophon'
  /** その中の、何文字目のページか */
  offset: number
  /** 最後に読んでいた時刻 */
  at: string
}

export type LastVisit = { place: BookPlace; at: number }

const isRecord = (value: unknown): value is Partial<Stored> => Boolean(value) && typeof value === 'object'

function stored(): Partial<Stored> | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) || 'null')
    return isRecord(saved) ? saved : null
  } catch { return null }
}

/** 前にひらいたときの場所と時刻。まだ一度もひらいていなければ null */
export function lastVisit(): LastVisit | null {
  try {
    const saved = stored()
    if (!saved) return null
    const at = Date.parse(String(saved.at))
    const { theme, stage } = saved
    const section = theme ? (stage === 'mine' ? mineSection(theme) : stage === 1 || stage === 2 || stage === 3 ? stageSection(theme, stage) : null)
      : stage === 'title' || stage === 'contents' || stage === 'colophon' ? stage : null
    if (!section || !Number.isFinite(at)) return null
    return { place: { section, offset: Math.max(0, Number(saved.offset) || 0) }, at }
  } catch { return null }
}

/** 場所の鍵を、テーマと級に分ける（扉・目次・奥付は、テーマがない） */
export function themeOf({ section }: BookPlace): { theme: string | null; stage: Stored['stage'] } {
  const cut = section.lastIndexOf(':')
  if (cut < 0) return { theme: null, stage: section as Stored['stage'] }
  const stage = section.slice(cut + 1)
  return { theme: section.slice(0, cut), stage: stage === 'mine' ? stage : Number(stage) as VolumeStage }
}

/** 場所が変わったときだけ書く（時刻だけを新しくすると、画面を離れるたびに、ほかの端末への送信が増えてしまう） */
export function rememberPlace(place: BookPlace, now = new Date()): void {
  const { theme, stage } = themeOf(place)
  const { offset } = place
  const before = stored()
  if (before && before.theme === theme && before.stage === stage && before.offset === offset && Number.isFinite(Date.parse(String(before.at)))) return
  const saved: Stored = { theme, stage, offset, at: now.toISOString() }
  try { localStorage.setItem(KEY, JSON.stringify(saved)) } catch { /* 覚えられなくても、本は読める */ }
}

export function forgetPlace(): void {
  try { if (localStorage.getItem(KEY) !== null) localStorage.removeItem(KEY) } catch { /* 学びの記録の初期化は続ける */ }
}

const STAGES: VolumeStage[] = [1, 2, 3]

/** 前にひらいたあとで獲得したページ（獲得した順） */
function newPages(books: Book[], since: number): { book: Book; stage: VolumeStage; at: number }[] {
  return books.flatMap((book) => STAGES.filter((stage) => stage <= acquiredStage(book)).map((stage) => {
    const page = book.pageAcquisitions?.find((item) => item.stage === stage)
    return { book, stage, at: Date.parse(page?.acquiredAt || (stage === 1 ? book.discoveredAt : '')) }
  })).filter((page) => page.at > since).sort((a, b) => a.at - b.at || a.stage - b.stage)
}

/** 本をひらいたときの、はじめの場所：リンクで選んだテーマ → 前にひらいたあとで獲得した、はじめのページ → 前の場所 → 扉 */
export function firstPlace(books: Book[], visit: LastVisit | null, linked?: string | null): BookPlace {
  const fresh = visit ? newPages(books, visit.at) : []
  const wanted = linked && books.find((book) => book.id === linked && acquiredStage(book) > 0)
  const page = wanted ? fresh.find((item) => item.book === wanted) ?? { book: wanted, stage: 1 as VolumeStage } : fresh[0]
  return page ? { section: stageSection(page.book.id, page.stage), offset: 0 } : visit?.place ?? START
}
