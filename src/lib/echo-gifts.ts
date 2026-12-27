import { ECHO_PAGE_VITALITY_GAIN } from './echo'
import { learningPages } from './learning-pages'
import type { Book, VolumeStage } from '../archive/types'

// 獲得したのに、まだエコーに与えていない「学びのページ」と、与えたあとに見せる生命力の上がり方。

const ARCHIVE_STORAGE_KEY = 'meguru-echo-archive-v1'

/** エコーに与えたページの記録（App が保存しているもの） */
export type EchoGiftRecord = {
  /** すでにエコーに与えたページの記録ID */
  givenIds: string[]
  /** シーン4で与えた学びのページのID */
  scene4BookId: string
}

/** まだエコーに与えていないページの記録ID（学びのページ管理・トップページのお知らせで同じ数え方をする） */
export function pendingGiftIds(books: Book[], gifts: EchoGiftRecord): string[] {
  const api = learningPages()
  return books.flatMap((book) => {
    const through = api.acquiredStage(book)
    return ([1, 2, 3] as VolumeStage[])
      .filter((stage) => stage <= through && !api.isPageGiven(gifts.givenIds, book.id, stage, gifts.scene4BookId))
      .map((stage) => api.giftId(book.id, stage))
  })
}

/** 学びの書の記録（文字列のまま。変わったかどうかを、この値で見分ける） */
export function readArchiveRaw(): string | null {
  try { return localStorage.getItem(ARCHIVE_STORAGE_KEY) } catch { return null }
}

/** 学びの書の記録が、ほかの画面（動画会員サイト・別のタブ）で変わったかもしれないときに知らせる */
export function watchArchive(onChange: () => void): () => void {
  const onStorage = (event: StorageEvent) => { if (event.key === null || event.key === ARCHIVE_STORAGE_KEY) onChange() }
  window.addEventListener('storage', onStorage)
  window.addEventListener('pageshow', onChange)
  document.addEventListener('visibilitychange', onChange)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener('pageshow', onChange)
    document.removeEventListener('visibilitychange', onChange)
  }
}

export function pendingGiftIdsIn(archiveRaw: string | null, gifts: EchoGiftRecord): string[] {
  if (!archiveRaw) return []
  try {
    return pendingGiftIds(learningPages().migrateArchive(JSON.parse(archiveRaw)).books, gifts)
  } catch {
    return []
  }
}

/** ページを与えたあとの演出。before・after は本当の生命力、from は数字とメーターが上がり始める見かけの値 */
export type VitalityRise = { before: number; after: number; from: number }

/**
 * 生命力が上がる演出の内容。上限の100％に届いたとき（もともと100％だったときも）は、本当の値はそのままに、
 * 少なくともページ1枚ぶん（25％）ぐんぐん上がるように見せる。上がらないときは null。
 */
export function vitalityRiseOf(before: number, after: number): VitalityRise | null {
  if (after < 100 && after <= before) return null
  return { before, after, from: after >= 100 ? Math.min(before, 100 - ECHO_PAGE_VITALITY_GAIN) : before }
}
