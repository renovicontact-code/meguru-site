import type { GenreId, VolumeStage } from '../types'

// 一冊の学びの書（reader/）の、ページの形。
// ページをめくるしくみ（pageTurn）は、ここの ReaderPage と BookLayout だけを知っていればよい。何が書いてあるかは bookPages.tsx が知っている。

export type PageSide = 'left' | 'right' | 'single'

export type ReaderPage = {
  /** いつも同じ鍵：章の鍵＋その中の何ページ目か */
  key: string
  /** 'title' | 'contents' | `${bookId}:${stage}` | `${bookId}:mine` | 'colophon' */
  section: string
  /** その章の中の何ページ目か（0 から） */
  part: number
  /** 印刷するページ番号（扉が 1） */
  folio: number | null
  chapter: GenreId | null
  /** つまみの吹き出し・読み上げ用 */
  label: string
  /** 見開きのどちら側か（つめ・柱・ノンブルを外側に置く） */
  side: PageSide
}

export type BookLayout = {
  pages: ReaderPage[]
  pageWidth: number
  pageHeight: number
  /** すべてのページを組み終えたか。いまの組みかたでは、本の全体を一度に組むので、いつも true */
  exact: boolean
}

/** 読んでいる場所。ページ番号は画面の大きさで変わるので、章の鍵と、その中の文字の位置で覚える */
export type BookPlace = { section: string; offset: number }

export const stageSection = (bookId: string, stage: VolumeStage) => `${bookId}:${stage}`
export const mineSection = (bookId: string) => `${bookId}:mine`
export const START: BookPlace = { section: 'title', offset: 0 }
