import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { BookPlace } from '../reader/bookTypes'
import type { QuestionPurpose, Screen } from '../types'

// 学びのページの中の画面の移り変わりを、ブラウザの「戻る」「進む」に合わせる。
// 住所（URL）は変えず、「どの画面の、何を見ていたか」だけを、履歴のひとつずつに覚えさせる。
// 同じ履歴を React Router も使っているので、そちらの印（history.state のほかの値）は、そのまま残す。

export type ActiveQuestion = { bookId: string; questionId: string; purpose: QuestionPurpose; assignmentId?: string; reviewSessionId?: string; answerId?: string }

export type Spot = {
  screen: Screen
  /** 一覧で選んだ、または記録をひらいているテーマ */
  book?: string
  question?: ActiveQuestion
  /** 学びの書の、読んでいた場所 */
  place?: BookPlace
  /** 離れたときの、縦のスクロール位置 */
  top?: number
}

/** from … ひとつ前の履歴の画面（この中で最初の画面なら、ない） */
type Entry = { spot: Spot; from?: Screen }

const savedEntry = (): Entry | null => {
  const entry = (window.history.state as { archive?: Entry } | null)?.archive
  return entry?.spot?.screen ? entry : null
}

export type ScreenHistory = {
  spot: Spot
  from?: Screen
  /** 読み込みなおしたときなど、履歴に残っていた画面から始めたか */
  restored: boolean
  /** ほかの画面へ移るたびに増える（本の中で移ったときや、場所を書きとめただけのときは、増えない） */
  visit: number
  /** 次の画面へ（「戻る」で、いまの画面へ戻れる） */
  go: (spot: Spot) => void
  /** いまの画面と入れかえる（「戻る」では、ここへ戻らない） */
  swap: (spot: Spot) => void
  /** いまの画面のまま、覚えておくことだけを変える */
  amend: (patch: Partial<Spot>) => void
  /** 画面の中の「もどる」。ひとつ前がその画面なら、ブラウザの「戻る」と同じ。ちがえば、入れかえる */
  back: (to: Spot) => void
  /** 画面の上に窓（設定・書きこむ紙）を出した。ブラウザの「戻る」では、まずその窓だけが閉じる（close を呼ぶ） */
  cover: (close: () => void) => void
  /** その窓を、ボタンなどで閉じた */
  uncover: () => void
}

type Options = {
  /** 読み込みなおしたとき、履歴に残っている画面から始めるか */
  kept?: boolean
  /** 履歴を使わない（物語の学習） */
  off?: boolean
  /** ブラウザの「戻る」「進む」で、その画面へ移る直前 */
  onReturn?: (spot: Spot) => void
}

/** 窓を閉じてから、そのぶんの履歴を片づけるまで（ms）。すぐに次の画面へ移るなら、片づけずに、その画面に使う */
const TIDY_AFTER = 80

export function useScreenHistory(first: () => Spot, { kept = true, off = false, onReturn }: Options = {}): ScreenHistory {
  const [begin] = useState(() => { const saved = kept && !off ? savedEntry() : null; return { restored: saved !== null, entry: saved ?? { spot: first() } } })
  const [entry, setEntry] = useState<Entry>(begin.entry)
  const [visit, setVisit] = useState(0)
  const now = useRef(entry)
  const returning = useRef(onReturn)
  useEffect(() => { returning.current = onReturn })
  const leaving = useRef(-Infinity)
  /** 出ている窓の閉じかた（出ていなければ null） */
  const lid = useRef<(() => void) | null>(null)
  /** 閉じた窓のぶんの履歴（いまの画面の写し）が、まだ残っているときの、片づけるまでのタイマー */
  const spare = useRef(0)
  /** 片づけるために、こちらで戻したところ（画面は何も変わらない） */
  const tidying = useRef(false)

  /** 履歴に書けたら true */
  const write = useCallback((next: Entry, push: boolean) => {
    now.current = next
    if (off) return false
    const state = window.history.state as { idx?: number } | null
    try {
      if (push) window.history.pushState({ ...state, idx: (state?.idx ?? 0) + 1, archive: next }, '')
      else window.history.replaceState({ ...state, archive: next }, '')
      return true
    } catch { return false /* 履歴に残せなくても、画面は移れる */ }
  }, [off])
  const show = useCallback((next: Entry) => {
    const inside = now.current.spot.screen === 'book' && next.spot.screen === 'book'
    setEntry(next)
    if (!inside) setVisit((count) => count + 1)
  }, [])
  /** 窓のぶんの履歴が、いちばん上にあれば true（そのまま次の画面に使えるので、もう片づけない） */
  const takeSpare = useCallback(() => {
    const had = lid.current !== null || spare.current !== 0
    window.clearTimeout(spare.current)
    spare.current = 0
    lid.current = null
    return had
  }, [])
  const move = useCallback((next: Entry, push: boolean) => { show(next); write(next, push && !takeSpare()) }, [show, write, takeSpare])

  useEffect(() => {
    if (off) return
    const { pathname } = window.location
    const { scrollRestoration } = window.history
    window.history.scrollRestoration = 'manual'
    write(now.current, false)
    const onPop = () => {
      leaving.current = -Infinity
      const found = savedEntry()
      const close = lid.current
      const same = takeSpare() || tidying.current
      tidying.current = false
      if (found && same) {
        // 窓のぶんを戻っただけで、画面は変わらない。窓を出しているあいだに覚えたことは、こちらに書きうつす
        write(now.current, false)
        close?.()
      } else if (found) {
        returning.current?.(found.spot)
        show(found)
        now.current = found
      } else if (window.location.pathname === pathname) write(now.current, false) // 「本文へ移動」のリンクなど
    }
    window.addEventListener('popstate', onPop)
    return () => { window.removeEventListener('popstate', onPop); window.clearTimeout(spare.current); window.history.scrollRestoration = scrollRestoration }
  }, [off, write, show, takeSpare])

  return useMemo(() => ({
    spot: entry.spot,
    from: entry.from,
    restored: begin.restored,
    visit,
    go: (spot) => {
      write({ ...now.current, spot: { ...now.current.spot, top: Math.round(window.scrollY) } }, false)
      move({ spot, from: now.current.spot.screen }, true)
    },
    swap: (spot) => move({ ...now.current, spot }, false),
    amend: (patch) => {
      write({ ...now.current, spot: { ...now.current.spot, ...patch } }, false)
      // 本の中の場所は、戻ってきたときにだけ使う（めくるたびに、画面を描きなおさない）
      if ('book' in patch || 'question' in patch) setEntry(now.current)
    },
    back: (to) => {
      if (off || now.current.from !== to.screen) { move({ ...now.current, spot: to }, false); return }
      // 二度つづけて押しても、戻るのはひとつだけ
      if (performance.now() - leaving.current < 700) return
      leaving.current = performance.now()
      window.history.go(takeSpare() ? -2 : -1)
    },
    cover: (close) => { if (lid.current === null && write(now.current, !takeSpare())) lid.current = close },
    uncover: () => {
      if (!lid.current) return
      lid.current = null
      spare.current = window.setTimeout(() => { spare.current = 0; tidying.current = true; window.history.back() }, TIDY_AFTER)
    },
  }), [entry, begin, visit, off, write, move, takeSpare])
}
