// 学びの書の奥付（いちばん後ろのページ）に載せる「刷」。
// 初版の発行日は入会日。エコーが進化するたびに、第2刷（反抗期）・第3刷（思春期）…と増える。
// 進化した日時は、メインの記録（meguru-echo-prototype-v1）の echoEvolvedAt に { "2": ISO日時, "3": ISO日時 } の形で残す
// （書きこむのは、進化の演出 public/evolution/evolution.js・シーン10・全体管理の「エコーの進化」）。
// この記録を始める前に進化したエコーは、日付が分からないので、日付なしで載せる。

const MAIN_STORAGE_KEY = 'meguru-echo-prototype-v1'

export const EVOLUTION_NAMES: Record<number, string> = { 1: '幼児期', 2: '反抗期', 3: '思春期', 4: '成体', 5: '完全体' }

export type EchoPrinting = { number: number; stageName: string; at: string | null }

type EvolvedAt = Record<string, string>

function readMain(): Record<string, unknown> {
  try {
    const value = JSON.parse(localStorage.getItem(MAIN_STORAGE_KEY) || '{}')
    return value && typeof value === 'object' ? value as Record<string, unknown> : {}
  } catch {
    return {}
  }
}

function evolvedAt(main: Record<string, unknown>): EvolvedAt {
  const source = main.echoEvolvedAt
  if (!source || typeof source !== 'object') return {}
  return Object.fromEntries(Object.entries(source as Record<string, unknown>)
    .filter((entry): entry is [string, string] => /^[2-5]$/.test(entry[0]) && typeof entry[1] === 'string' && Number.isFinite(Date.parse(entry[1]))))
}

/**
 * アプリがメインの記録を書き直すときに残す、進化した日時。
 * いまの段階より先の日時は消し（退化させたとき）、段階が上がるときは、その日時を足す。
 */
export function storedEvolutionDates(stage: number, now = new Date()): { echoEvolvedAt?: EvolvedAt } {
  const main = readMain()
  const dates = evolvedAt(main)
  const previous = Number(main.evolutionStage) || 0
  for (const key of Object.keys(dates)) if (Number(key) > stage) delete dates[key]
  for (let next = Math.max(2, previous + 1); next <= stage; next += 1) dates[String(next)] = now.toISOString()
  return Object.keys(dates).length ? { echoEvolvedAt: dates } : {}
}

/** 第2刷から、いまの刷まで */
export function echoPrintings(): EchoPrinting[] {
  const main = readMain()
  const dates = evolvedAt(main)
  const stage = Math.min(5, Math.floor(Number(main.evolutionStage) || 0))
  return Array.from({ length: Math.max(0, stage - 1) }, (_, index) => {
    const number = index + 2
    return { number, stageName: EVOLUTION_NAMES[number], at: dates[String(number)] ?? null }
  })
}

/** 「2026年12月1日」。入会日（YYYY-MM-DD）も、進化した日時（ISO）も受けとる */
export function printedDate(value: string | null): string | null {
  if (!value) return null
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (day) return `${Number(day[1])}年${Number(day[2])}月${Number(day[3])}日`
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日` : null
}
