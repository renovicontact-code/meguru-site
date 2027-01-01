import { salonNow } from './account'
import type { Book } from '../archive/types'

// 学びの書を最後にひらいた（または、表紙のほこりをぬぐった）日時。何日も開かなかった本には、表紙にほこりが積もる（量と見た目は archive/bookDust.ts）。
// 記録は会員ごとに同期する（public/meguru/account-sync.js・worker/accounts.js）。ページの記録（meguru-echo-archive-v1）は大きく、
// ひらくたびに書くと、丸ごと送り直しになり、ほかの端末の画面も読み込み直しになる。それで、日時だけの小さな記録にした。
export const BOOK_OPENED_KEY = 'meguru-book-opened-v1'

const DAY = 24 * 60 * 60 * 1000
// 数えるのは、まる何日かだけ。これより新しい記録があれば、書き直さない（ひらくたびに、サーバーへ送らないように）
const FRESH = DAY / 2

/** 日時の文字を読む。読めないものと、これから先の日時（進んだ時計で書かれたもの）は、なかったことにする */
function past(value: unknown, now: number): number | null {
  const at = typeof value === 'string' ? Date.parse(value) : NaN
  return Number.isFinite(at) && at <= now ? at : null
}

/** 残っている日時。まだないとき・こわれているときは null */
function lastOpened(now: number): number | null {
  try { return past((JSON.parse(localStorage.getItem(BOOK_OPENED_KEY) || 'null') as { at?: unknown } | null)?.at, now) } catch { return null }
}

/**
 * 最後に手を入れてから、まる何日か。本をひらいた日時と、ページを本にとじた日時の、新しいほうから数える。
 * ひらいた記録がまだない会員（この記録を始める前からの会員・はじめての会員）は null。次にひらいたときから数えはじめる
 */
export function daysUnopened(books: Pick<Book, 'pageAcquisitions'>[], now = salonNow()): number | null {
  const opened = lastOpened(now)
  if (opened === null) return null
  const bound = books.flatMap((book) => (Array.isArray(book.pageAcquisitions) ? book.pageAcquisitions : []).map((page) => past(page?.acquiredAt, now) ?? 0))
  return Math.floor((now - bound.reduce((latest, at) => Math.max(latest, at), opened)) / DAY)
}

/** 本をひらいた（コレクションがあらわれた。演出を飛ばしたときも）、または、表紙のほこりをあらかたぬぐった */
export function rememberBookOpened(now = salonNow()) {
  if (now - (lastOpened(now) ?? -Infinity) < FRESH) return
  try { localStorage.setItem(BOOK_OPENED_KEY, JSON.stringify({ at: new Date(now).toISOString() })) } catch { /* 書けない端末では、ほこりは積もらない */ }
}
