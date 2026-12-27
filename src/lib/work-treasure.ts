// スリープモード（作業用画面）の宝箱：1 日に作業用画面を出していた時間の合計が 1 時間・3 時間になると、宝箱を 1 つずつもらえる。
// 時間の数え方（パソコンでは、別のタブを見ているあいだも数える）は hooks/use-work-treasure.ts
// 合計は毎日 午前 3 時（端末の時刻）に 0 に戻り、また毎日もらえる。もらった宝箱は box に残す（中身はまだない。用意できたら、box を順に開けられるようにする）。
// 記録は会員ごとに同期する（public/meguru/account-sync.js・worker/accounts.js）

export type TreasureTier = '1h' | '3h'

const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
export const TREASURE_TIERS: readonly { id: TreasureTier; ms: number; label: string }[] = [
  { id: '1h', ms: HOUR, label: '1時間' },
  { id: '3h', ms: 3 * HOUR, label: '3時間' },
]
export const TREASURE_GOAL_MS = 3 * HOUR
export const WORK_TREASURE_KEY = 'meguru-work-treasure-v1'
const RESET_HOUR = 3
// 画面が休んでいた（端末のスリープなど）とみなす、更新の間隔。これより長くあいた分は数えない
const MAX_GAP_MS = 10 * 1000

// day … 午前 3 時で区切った日 ／ ms … その日の合計 ／ earned … その日にもらった宝箱 ／ box … これまでにもらったすべての宝箱
export type WorkTreasure = {
  day: string
  ms: number
  earned: TreasureTier[]
  box: { day: string; tier: TreasureTier; at: string }[]
}

const pad = (value: number) => String(value).padStart(2, '0')
export function treasureDay(at: number) {
  const date = new Date(at)
  date.setHours(date.getHours() - RESET_HOUR)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}
// その日の始まり（午前 3 時）
function dayStart(at: number) {
  const date = new Date(at)
  date.setHours(date.getHours() - RESET_HOUR)
  date.setHours(RESET_HOUR, 0, 0, 0)
  return date.getTime()
}

const isTier = (value: unknown): value is TreasureTier => TREASURE_TIERS.some((tier) => tier.id === value)
const isObject = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object'

// 保存してある記録を読む。日付が変わっていたら、合計と「今日もらった」を 0 に戻す
export function readWorkTreasure(at = Date.now()): WorkTreasure {
  const day = treasureDay(at)
  let saved: unknown = null
  try { saved = JSON.parse(localStorage.getItem(WORK_TREASURE_KEY) || 'null') } catch { /* こわれていたら、はじめから */ }
  if (!isObject(saved)) return { day, ms: 0, earned: [], box: [] }
  const box = Array.isArray(saved.box)
    ? saved.box.filter((item): item is WorkTreasure['box'][number] => isObject(item) && typeof item.day === 'string' && isTier(item.tier) && typeof item.at === 'string')
    : []
  const ms = Number(saved.ms)
  return {
    day,
    ms: saved.day === day && Number.isFinite(ms) ? Math.min(24 * HOUR, Math.max(0, ms)) : 0,
    // 「今日もらった」は box から決める（ほかの端末でもらった分も、二重にもらえないように）
    earned: TREASURE_TIERS.filter((tier) => box.some((item) => item.day === day && item.tier === tier.id)).map((tier) => tier.id),
    box,
  }
}

// from〜to の時間を足す。途中で午前 3 時をまたいだら、またいだあとの分だけを新しい日の合計にする。
// maxGap より長くあいていたら、端末が休んでいた（スリープなど）とみなして数えない
export function addWorkTime(treasure: WorkTreasure, from: number, to: number, maxGap = MAX_GAP_MS): WorkTreasure {
  const elapsed = to - from
  const day = treasureDay(to)
  const base = treasure.day === day ? treasure : { ...treasure, day, ms: 0, earned: [] }
  if (elapsed <= 0 || elapsed > maxGap) return base
  const ms = Math.min(24 * HOUR, base.ms + to - Math.max(from, dayStart(to)))
  const reached = TREASURE_TIERS.filter((tier) => ms >= tier.ms && !base.earned.includes(tier.id)).map((tier) => tier.id)
  if (!reached.length) return { ...base, ms }
  const at = new Date(to).toISOString()
  return { ...base, ms, earned: [...base.earned, ...reached], box: [...base.box, ...reached.map((tier) => ({ day, tier, at }))] }
}

// 保存する。ほかの端末（同期で届いた記録）で増えた分を消さないよう、前に読んだところ（since）から増えた分だけを足す
export function saveWorkTreasure(current: WorkTreasure, since: WorkTreasure, at = Date.now()): WorkTreasure {
  const stored = readWorkTreasure(at)
  if (stored.day !== current.day) return current
  const added = Math.max(0, current.ms - (since.day === current.day ? since.ms : 0))
  const known = new Set(stored.box.map((item) => `${item.day} ${item.tier}`))
  const box = [...stored.box, ...current.box.filter((item) => !known.has(`${item.day} ${item.tier}`))]
  const next: WorkTreasure = {
    day: current.day,
    ms: Math.min(24 * HOUR, stored.ms + added),
    earned: TREASURE_TIERS.filter((tier) => box.some((item) => item.day === current.day && item.tier === tier.id)).map((tier) => tier.id),
    box,
  }
  try { localStorage.setItem(WORK_TREASURE_KEY, JSON.stringify({ day: next.day, ms: Math.round(next.ms), box: next.box })) } catch { /* 保存できなくても、画面の表示は続ける */ }
  return next
}

// 確認用：?work=preview&chest=1（3）で、1 時間（3 時間）になる 8 秒前から始める。見るだけで、保存はしない
export function previewWorkTreasure(): WorkTreasure | null {
  const query = new URLSearchParams(window.location.search)
  if (query.get('work') !== 'preview') return null
  const tier = TREASURE_TIERS.find((item) => item.id === `${query.get('chest')}h`)
  if (!tier) return null
  const day = treasureDay(Date.now())
  return { day, ms: tier.ms - 8000, earned: TREASURE_TIERS.filter((item) => item.ms < tier.ms).map((item) => item.id), box: [] }
}

// 「2時間5分」「42分」
export function durationLabel(ms: number) {
  const minutes = Math.floor(ms / MINUTE)
  return minutes < 60 ? `${minutes}分` : `${Math.floor(minutes / 60)}時間${minutes % 60 ? `${minutes % 60}分` : ''}`
}
