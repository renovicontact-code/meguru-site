import { useCallback, useEffect, useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import { isAdmin, joinedOn } from '../lib/account'
import { turtleDay, turtleOnMonth, turtleOnStep } from '../lib/garden-turtle'
import type { TurtleDay } from '../lib/garden-turtle'

// 日付が変わっていなければ、同じものを返す（描き直さない）
const look = (before: TurtleDay | null) => {
  const now = turtleDay(joinedOn(), new Date())
  return before?.steps === now?.steps ? before : now
}

// 確認用（管理者だけ）：全体管理の「庭の亀（テスト用）」で選んだ、入会からの日数。会員の記録（入会日）は変えない。
// sessionStorage に置くので、読み込み直しても続き、タブを閉じると終わる
const TEST_KEY = 'meguru-turtle-test-v1'
/** 選べるさいごの日（ちょうど5年） */
export const turtleTestLast = () => turtleOnMonth(testStart(), 60)!.steps
/** 入会日の記録があって、日付として読めるか */
export const joinDateKnown = () => turtleOnMonth(joinedOn(), 0) !== null
// 入会日の記録がない（読めない）管理者も試せるように、そのときは今日を入会した日とする
const testStart = () => {
  if (joinDateKnown()) return joinedOn()
  const today = new Date()
  const two = (value: number) => String(value).padStart(2, '0')
  return `${today.getFullYear()}-${two(today.getMonth() + 1)}-${two(today.getDate())}`
}
/** 入会から steps 日目の亀（テスト用） */
export const turtleOnTestDay = (steps: number) => turtleOnStep(testStart(), steps)
/** ちょうど months か月目の日が、入会から何日目か（テスト用） */
export const turtleTestMonth = (months: number) => turtleOnMonth(testStart(), months)!.steps

function readTestDay(): number | null {
  if (!isAdmin()) return null
  try {
    const saved = window.sessionStorage.getItem(TEST_KEY)
    const steps = Number(saved)
    return saved !== null && Number.isInteger(steps) && steps >= 0 && steps <= turtleTestLast() ? steps : null
  } catch { return null }
}

export type GardenTurtleWalk = {
  /** 今日の亀（テスト中は、選んだ日の亀）。入会日が分からなければ null */
  day: TurtleDay | null
  /** 日付が変わっていたら、いま動かす。covered では分からない「おおっていた画面が外れはじめる直前」に呼ぶ（右へすべって閉じるチャットルーム） */
  look: () => void
  /** 全体管理で選んだ、入会からの日数。選んでいなければ null */
  testDay: number | null
  setTestDay: (steps: number | null) => void
}

/**
 * 庭を1年かけて横切る亀の、今日の場所。動いているところを見せないため、日付が変わっても、庭が見えているあいだは変えない（真夜中でも）。
 * 変えるのは、読み込んだとき・タブやアプリがかくれたときと戻ったとき・ほかの画面が庭をおおったとき（covered）と外れるときだけ。
 * testMonth … 管理者が「庭のアニバーサリー（テスト用）」で選んだ月。選んでいるあいだは、亀もその記念日の場所にいる
 */
export function useTurtleDay(covered: boolean, testMonth: number | null): GardenTurtleWalk {
  const [seen, setSeen] = useState(() => ({ covered, day: look(null) }))
  // おおわれたとき・外れるとき：描く前に見なおすので、庭が見えたときには、もう新しい場所にいる
  if (seen.covered !== covered) setSeen({ covered, day: look(seen.day) })
  // 戻った最初の一コマに間に合うように、その場で描き直す（flushSync）
  const lookNow = useCallback(() => flushSync(() => setSeen((before) => {
    const day = look(before.day)
    return day === before.day ? before : { ...before, day }
  })), [])
  useEffect(() => {
    document.addEventListener('visibilitychange', lookNow)
    window.addEventListener('pageshow', lookNow)
    return () => {
      document.removeEventListener('visibilitychange', lookNow)
      window.removeEventListener('pageshow', lookNow)
    }
  }, [lookNow])
  const [testDay, setTest] = useState(readTestDay)
  const setTestDay = useCallback((steps: number | null) => {
    if (!isAdmin()) return
    setTest(steps)
    try {
      if (steps === null) window.sessionStorage.removeItem(TEST_KEY)
      else window.sessionStorage.setItem(TEST_KEY, String(steps))
    } catch { /* 読み込み直すまでの表示だけにする */ }
  }, [])
  const test = useMemo(() => (
    testDay !== null ? turtleOnTestDay(testDay) : testMonth !== null ? turtleOnMonth(testStart(), testMonth) : null
  ), [testDay, testMonth])
  const day = test ?? seen.day
  return useMemo(() => ({ day, look: lookNow, testDay, setTestDay }), [day, lookNow, testDay, setTestDay])
}
