// 日々の問いかけに「まだ答えていない」ことを、通知とホーム画面のアイコンの印に伝える。
// ・いまの枠（日本時間 03:00〜15:00・15:00〜翌03:00。learning-pages.js の currentSlot）の問いに答えたかどうかを、
//   Service Worker が読める場所（IndexedDB「meguru-notify」の 'daily'）に置く。朝 8:00・夜 21:00 の通知で、
//   答えていなければ、通知を押すと「今日の問い」がそのまま開くようにする（public/sw.js）。
// ・答えていない問いがあるあいだは、ホーム画面の「めぐる」のアイコンに 1 の印を付ける（Badging API）。
//   通知を許可している人だけ。iPhone・iPad は iOS 16.4 以降で、ホーム画面に追加した「めぐる」から使っているとき。
// ・置くのは、出題できる問いがあるかと、答えた枠の時刻だけ。回答の本文やページの題名は置かない。
import type { AppState } from '../archive/types'
import { learningPages } from './learning-pages'
import { saveDailyNotifyState } from './notify'

type DailyRecords = Pick<AppState, 'books' | 'answers'>

const DAILY_ASSIGNMENT_PREFIX = 'daily-'
const ANSWERED_SLOTS_KEPT = 6

type BadgeNavigator = {
  setAppBadge?: (contents?: number) => Promise<void>
  clearAppBadge?: () => Promise<void>
}

/** 出題できる問いがあるか（learning-pages.js の ensureDailyAssignment が問いを選ぶ範囲と同じ） */
function hasEligibleQuestion(state: DailyRecords) {
  const api = learningPages()
  return state.books.some((book) => api.acquiredStage(book) > 0 && book.publicationStatus !== 'draft' && api.questionsThrough(book).length > 0)
}

/** 日々の問いかけに答えた枠の始まりの時刻（古い順、新しいほうから最大6件） */
function answeredSlotKeys(state: DailyRecords) {
  const keys = state.answers
    .filter((answer) => answer.purpose === 'daily' && typeof answer.assignmentId === 'string' && answer.assignmentId.startsWith(DAILY_ASSIGNMENT_PREFIX))
    .map((answer) => (answer.assignmentId as string).slice(DAILY_ASSIGNMENT_PREFIX.length))
  return [...new Set(keys)].sort().slice(-ANSWERED_SLOTS_KEPT)
}

function updateBadge(pending: boolean) {
  const badge = navigator as unknown as BadgeNavigator
  const allowed = typeof Notification !== 'undefined' && Notification.permission === 'granted'
  try {
    if (pending && allowed) void badge.setAppBadge?.(1)?.catch(() => undefined)
    else void badge.clearAppBadge?.()?.catch(() => undefined)
  } catch { /* 印を付けられないブラウザでは、通知だけで知らせる */ }
}

/** 学びの書の記録が変わったとき・ページを開いたときに呼ぶ */
export function syncDailyReminder(state: DailyRecords, now = new Date()) {
  let eligible: boolean
  let answeredSlots: string[]
  let pending: boolean
  try {
    eligible = hasEligibleQuestion(state)
    answeredSlots = answeredSlotKeys(state)
    pending = eligible && !answeredSlots.includes(learningPages().currentSlot(now).key)
  } catch {
    return
  }
  saveDailyNotifyState({ eligible, answeredSlots, updatedAt: now.toISOString() })
  updateBadge(pending)
}

/** 通知の「今日の問い」から開いたか（public/sw.js が開く echo-archive/index.html?daily=1） */
export function openedForDailyQuestion(search = window.location.search) {
  return new URLSearchParams(search).get('daily') === '1'
}
