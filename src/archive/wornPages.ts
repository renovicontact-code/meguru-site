import { createContext, useContext, useEffect, useState } from 'react'
import { pendingGiftIds } from '../lib/echo-gifts'
import type { EchoGiftState } from './EchoGiftSection'
import type { Book } from './types'

// エコー（孵化する前はドラゴン）の生命力が 51％を切ると、学びの書のページがかすれ、ぼろぼろになる。
// 26〜50％は「かすれ（worn）」、0〜25％は「ぼろぼろ（tattered）」。卵のあいだは、ページは傷まない。
export type PageWear = 'intact' | 'worn' | 'tattered'

export type WornPagesState = {
  wear: PageWear
  vitality: number | null
  /** まだエコーに与えていない学びのページの枚数 */
  pendingPages: number
  /** 与えられる状態か（シーン4を見終えているか） */
  canGive: boolean
  onGive?: () => void
  onLearn?: () => void
}

export const WORN_PAGES_THRESHOLD = 51
const HOUR_MS = 60 * 60 * 1000
const MAIN_STORAGE_KEY = 'meguru-echo-prototype-v1'

export const WornPagesContext = createContext<WornPagesState>({ wear: 'intact', vitality: null, pendingPages: 0, canGive: false })

export function useWornPages() {
  return useContext(WornPagesContext)
}

export function pageWearFor(vitality: number | null): PageWear {
  if (vitality === null || !Number.isFinite(vitality)) return 'intact'
  if (vitality >= WORN_PAGES_THRESHOLD) return 'intact'
  return vitality <= 25 ? 'tattered' : 'worn'
}

/**
 * 画面に出すページの傷みぐあい。ページを見ているあいだは変えず、ほかの画面へ移ったとき、またはアプリやタブを離れたときに替える。
 * 生命力は 1 時間ごとに減るので、そのまま替えると、読んでいる文字が目の前で急にかすれる。
 * それに、破れやかすれの型を見えている紙に付けた瞬間は、Safari が、型を読みおわるまで紙ごと描かない。
 * view … いま、ページの見えている画面の名前（見えていなければ null）
 */
export function useSettledWear(wear: PageWear, view: string | null): PageWear {
  const [kept, setKept] = useState({ wear, view })
  if (kept.view !== view || (view === null && kept.wear !== wear)) setKept({ wear, view })
  useEffect(() => {
    if (kept.wear === wear) return
    const leave = () => { if (document.hidden) setKept({ wear, view }) }
    leave()
    document.addEventListener('visibilitychange', leave)
    return () => document.removeEventListener('visibilitychange', leave)
  }, [kept.wear, wear, view])
  return kept.view === view ? kept.wear : wear
}

const clampVitality = (value: unknown, fallback = 100) => {
  const number = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(number) ? Math.max(0, Math.min(100, Math.round(number))) : fallback
}

/**
 * いまの相棒の生命力。すみか側（App）から渡された値があればそれを使い、
 * 誰の生命力か（ドラゴン・孵化したエコー・卵）は保存された物語の状態から決める。
 * 孵化したあとは、App と同じく 1時間に 1 ずつ減った分を反映する。
 */
export function companionVitalityForPages(liveVitality?: number, now = Date.now()): number | null {
  let main: Record<string, unknown>
  try {
    main = JSON.parse(localStorage.getItem(MAIN_STORAGE_KEY) || '{}') ?? {}
  } catch {
    return null
  }
  const stage = Number(main.evolutionStage) || 0
  if (stage >= 1) {
    if (typeof liveVitality === 'number' && Number.isFinite(liveVitality)) return clampVitality(liveVitality)
    const stored = clampVitality(main.financialEchoVitality)
    const last = Date.parse(String(main.financialEchoLastLearningAt ?? ''))
    if (!Number.isFinite(last)) return stored
    const elapsed = Math.floor(Math.max(0, now - last) / HOUR_MS)
    const applied = typeof main.financialEchoAppliedDecayHours === 'number' && Number.isFinite(main.financialEchoAppliedDecayHours)
      ? Math.max(0, Math.floor(main.financialEchoAppliedDecayHours))
      : elapsed
    return Math.max(0, stored - Math.max(0, elapsed - applied))
  }
  if (main.dragonCompanion === true && main.eggReceived !== true) {
    if (typeof liveVitality === 'number' && Number.isFinite(liveVitality)) return clampVitality(liveVitality)
    return clampVitality(main.dragonVitality)
  }
  return null
}

/** まだエコーに与えていない学びのページの枚数（学びのページ管理の「与える」・トップページのお知らせと同じ数え方） */
export function pendingGiftPages(books: Book[], gifts?: EchoGiftState) {
  return gifts ? pendingGiftIds(books, gifts).length : 0
}
