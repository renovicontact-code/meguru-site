import { siteUrl } from '@/lib/site-root'
import type { GenreId } from './data'
import { EVOLUTION_NAMES } from './data'

export type EchoStage = 0 | 1 | 2
export type EvolvedEchoStage = Exclude<EchoStage, 0>

// 卵から孵化したエコーの成長段階（5段階）。幼児期は自己分析ワークの結果で4体に分かれ、
// 反抗期より後は、与えた学びによってランダムに分岐する（分岐先は未確定）。docs/echo-evolution.md を参照。
export const ECHO_GROWTH_STAGES = [
  { id: 'infant', label: '幼児期' },
  { id: 'rebellious', label: '反抗期' },
  { id: 'adolescent', label: '思春期' },
  { id: 'adult', label: '成体' },
  { id: 'complete', label: '完全体' },
] as const
export type EchoGrowthStageId = typeof ECHO_GROWTH_STAGES[number]['id']
export type EchoAppearance = { src: string; alt: string }

export const ECHO_APPEARANCES: Record<EchoStage, EchoAppearance> = {
  0: {
    src: siteUrl('meguru/assets/echo-egg-v2.webp'),
    alt: '淡い金の筋が走る、虹色の卵',
  },
  1: {
    src: siteUrl('echo-base.webp'),
    alt: '葉の冠と小さな花をまとったエコー',
  },
  2: {
    src: siteUrl('echo-evolved.webp'),
    alt: '大きな翼に星座の光をまとったエコー',
  },
}

export const ECHO_VARIANT_LABELS: Record<GenreId, string> = {
  financial: '現在のエコー',
  human: 'アニマルエコー',
  relationship: 'ドラゴンエコー',
  experience: '精霊エコー',
}

const ECHO_VARIANT_APPEARANCES: Record<GenreId, Record<EvolvedEchoStage, EchoAppearance>> = {
  financial: {
    1: ECHO_APPEARANCES[1],
    2: ECHO_APPEARANCES[2],
  },
  human: {
    1: { src: siteUrl('echo-animal.webp'), alt: '星の輝きをまとったアニマルエコー' },
    2: { src: siteUrl('echo-animal.webp'), alt: '光をまとって進化したアニマルエコー' },
  },
  relationship: {
    1: { src: siteUrl('echo-dragon.webp'), alt: '赤い翼と金の角をもつドラゴンエコー' },
    2: { src: siteUrl('echo-dragon.webp'), alt: '光をまとって進化したドラゴンエコー' },
  },
  experience: {
    1: { src: siteUrl('echo-spirit.webp'), alt: '星雲のような薄布をまとった精霊エコー' },
    2: { src: siteUrl('echo-spirit.webp'), alt: '光をまとって進化した精霊エコー' },
  },
}

export function echoAppearance(stage: EchoStage, form: GenreId): EchoAppearance {
  if (stage === 0) return ECHO_APPEARANCES[0]
  const appearances = ECHO_VARIANT_APPEARANCES[form] ?? ECHO_VARIANT_APPEARANCES.financial
  return appearances[stage]
}

export function echoName(stage: EchoStage, form: GenreId) {
  if (stage === 0) return '託された卵'
  if (stage === 1) return 'エコー'
  return EVOLUTION_NAMES[form]
}

export const ECHO_NAME_MAX_LENGTH = 12

export function normalizeEchoName(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim().slice(0, ECHO_NAME_MAX_LENGTH)
  return trimmed.length > 0 ? trimmed : null
}

export function asEchoStage(value: unknown, wasEvolved: boolean): EchoStage {
  if (value === 0 || value === 1 || value === 2) return value
  return wasEvolved ? 2 : 0
}

export type FinancialEchoVitalityStateId = 'normal' | 'low' | 'tired' | 'curled'

export type FinancialEchoVitalityState = {
  id: FinancialEchoVitalityStateId
  label: string
  min: number
  max: number
  image: string
  quote: string
}

// Prototype thresholds are kept together so they can be retuned without changing screens.
export const FINANCIAL_ECHO_VITALITY_STATES: FinancialEchoVitalityState[] = [
  {
    id: 'normal', label: '通常', min: 75, max: 100,
    image: siteUrl('echo-vitality/financial_echo_vitality_01_normal.webp'),
    quote: '「今日は、どんなことを見つけた？ 君の話を聞きたいな。」',
  },
  {
    id: 'low', label: 'しょんぼり', min: 51, max: 74,
    image: siteUrl('echo-vitality/financial_echo_vitality_02_low.webp'),
    quote: '「ちょっと元気が出ないな…。君が学んだこと、聞かせてくれる？」',
  },
  {
    id: 'tired', label: 'ぐったり', min: 26, max: 50,
    image: siteUrl('echo-vitality/financial_echo_vitality_03_tired.webp'),
    quote: '「少し、力が弱くなってきたみたい…。前に教えてくれたお話を、一緒に思い出したいな。」',
  },
  {
    id: 'curled', label: 'うずくまり', min: 0, max: 25,
    image: siteUrl('echo-vitality/financial_echo_vitality_04_curled.webp'),
    quote: '「今は、ここで少し丸まっているね…。君の言葉は、ちゃんと届いているよ。」',
  },
]

export const FINANCIAL_ECHO_VITALITY_RECOVERY_QUOTES: Partial<Record<FinancialEchoVitalityStateId, string>> = {
  tired: '「さっきより、少し顔を上げられるよ。」',
  low: '「体に力が戻ってきたよ。もう少し、お話できそう。」',
  normal: '「元気が戻ってきた！ また、一緒にいろんなことを知っていこう。」',
}

export type FinancialEchoVitalityReaction = {
  id: number
  state: FinancialEchoVitalityStateId
  kind: 'worse' | 'recovery'
  text: string
}

export function normalizeFinancialEchoVitality(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 100
  return Math.min(100, Math.max(0, Math.round(value)))
}

export function financialEchoVitalityState(value: number): FinancialEchoVitalityState {
  const normalized = normalizeFinancialEchoVitality(value)
  return FINANCIAL_ECHO_VITALITY_STATES.find((state) => normalized >= state.min && normalized <= state.max)
    ?? FINANCIAL_ECHO_VITALITY_STATES[FINANCIAL_ECHO_VITALITY_STATES.length - 1]
}

export function financialEchoVitalityTransition(previousValue: number, nextValue: number): Omit<FinancialEchoVitalityReaction, 'id'> | null {
  const previous = financialEchoVitalityState(previousValue)
  const next = financialEchoVitalityState(nextValue)
  if (previous.id === next.id) return null
  const recovering = next.min > previous.min
  const text = recovering ? FINANCIAL_ECHO_VITALITY_RECOVERY_QUOTES[next.id] : next.quote
  if (!text) return null
  return { state: next.id, kind: recovering ? 'recovery' : 'worse', text }
}

export function preloadFinancialEchoVitalityImages() {
  if (typeof Image === 'undefined') return
  FINANCIAL_ECHO_VITALITY_STATES.forEach((state) => {
    const image = new Image()
    image.src = state.image
  })
}


const FINANCIAL_ECHO_DAY_MS = 24 * 60 * 60 * 1000
export const FINANCIAL_ECHO_LEARNING_GRACE_DAYS = 3
const GENRE_IDS: GenreId[] = ['financial', 'human', 'relationship', 'experience']

export function normalizeFinancialEchoRecentGenres(value: unknown, fallback: GenreId[] = []): GenreId[] {
  const source = Array.isArray(value) ? value : fallback
  return source.filter((genre): genre is GenreId => GENRE_IDS.includes(genre as GenreId)).slice(0, 4)
}

export function normalizeFinancialEchoLearningTimestamp(value: unknown, fallback = Date.now()): string {
  if (typeof value === 'string' && Number.isFinite(Date.parse(value))) return new Date(value).toISOString()
  return new Date(fallback).toISOString()
}

export function financialEchoVitalityDecay(
  vitality: number,
  recentGenres: GenreId[],
  lastLearningAt: string,
  appliedDecayDays: number,
  now = Date.now(),
) {
  const lastLearningTime = Date.parse(lastLearningAt)
  const elapsedDays = Number.isFinite(lastLearningTime)
    ? Math.floor(Math.max(0, now - lastLearningTime) / FINANCIAL_ECHO_DAY_MS)
    : 0
  const dueDecayDays = Math.max(0, elapsedDays - FINANCIAL_ECHO_LEARNING_GRACE_DAYS)
  const additionalDays = Math.max(0, dueDecayDays - Math.max(0, Math.floor(appliedDecayDays)))
  const diversity = new Set(recentGenres).size
  const dailyRate = diversity >= 4 ? 1 : diversity === 3 ? 2 : diversity === 2 ? 3 : 4
  const amount = additionalDays * dailyRate
  return {
    vitality: normalizeFinancialEchoVitality(vitality - amount),
    appliedDecayDays: dueDecayDays,
    amount,
    additionalDays,
    dailyRate,
    diversity,
  }
}

export function financialEchoLearningRecovery(vitality: number, genre: GenreId, recentGenres: GenreId[]) {
  const wasKnownGenre = recentGenres.includes(genre)
  const previousDiversity = new Set(recentGenres).size
  const nextRecentGenres = [genre, ...recentGenres].slice(0, 4)
  const nextDiversity = new Set(nextRecentGenres).size
  const varietyBonus = nextDiversity > previousDiversity ? (nextDiversity === 4 ? 8 : 4) : 0
  const potentialGain = (wasKnownGenre ? 8 : 18) + varietyBonus
  const nextVitality = Math.min(100, normalizeFinancialEchoVitality(vitality) + potentialGain)
  return {
    vitality: nextVitality,
    amount: nextVitality - normalizeFinancialEchoVitality(vitality),
    recentGenres: nextRecentGenres,
    wasKnownGenre,
    diversity: nextDiversity,
  }
}

export type MemoryDamageLevel = 'intact' | 'stained' | 'torn' | 'fading'

export function memoryDamageLevel(vitality: number): MemoryDamageLevel {
  const normalized = normalizeFinancialEchoVitality(vitality)
  if (normalized >= 75) return 'intact'
  if (normalized >= 51) return 'stained'
  if (normalized >= 26) return 'torn'
  return 'fading'
}

function memoryHash(value: string): number {
  let hash = 2166136261
  for (const character of value) {
    hash ^= character.codePointAt(0) ?? 0
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

export function damageMemoryText(text: string, key: string, vitality: number, kind: 'body' | 'title' = 'body'): string {
  const level = memoryDamageLevel(vitality)
  const ratio = kind === 'title'
    ? level === 'fading' ? 0.22 : 0
    : level === 'fading' ? 0.42 : level === 'torn' ? 0.18 : 0
  if (ratio === 0) return text
  return Array.from(text).map((character, index) => {
    if (!/[\p{L}\p{N}]/u.test(character)) return character
    return memoryHash(`${key}:${index}:${character}`) % 1000 < ratio * 1000 ? '…' : character
  }).join('')
}

export function isMemoryPageLocked(memoryId: string, kind: 'body' | 'source', pageIndex: number, vitality: number): boolean {
  const level = memoryDamageLevel(vitality)
  if (level === 'intact' || level === 'stained') return false
  if (kind === 'source') return true
  if (pageIndex <= 0) return false
  const seed = memoryHash(memoryId)
  if (level === 'torn') return (pageIndex + seed % 3) % 3 === 0
  return (pageIndex + seed % 2) % 2 === 0
}

export type EchoAvatar = { src: string; label: string }

const echoAvatarImage = (name: string) => siteUrl(`meguru/assets/avatars/${name}.webp`)

// プレイヤーのアバター（既定）に使う、いまのエコーの顔。すみかで見えている姿に合わせる。
export function currentEchoAvatar({ stage, form, eggReceived, dragonCompanion, dragonVitality }: {
  stage: EchoStage
  form: GenreId
  eggReceived: boolean
  dragonCompanion: boolean
  dragonVitality: number
}): EchoAvatar {
  if (stage > 0) {
    if (form === 'human') return { src: echoAvatarImage('echo-animal'), label: 'アニマルエコー' }
    if (form === 'relationship') return { src: echoAvatarImage('echo-red-dragon'), label: 'ドラゴンエコー' }
    if (form === 'experience') return { src: echoAvatarImage('echo-spirit'), label: '精霊エコー' }
    return stage === 2
      ? { src: echoAvatarImage('echo-forest-evolved'), label: '進化したエコー' }
      : { src: echoAvatarImage('echo-forest'), label: '森のエコー' }
  }
  if (eggReceived) return { src: echoAvatarImage('echo-egg'), label: 'エコーの卵' }
  if (!dragonCompanion) return { src: echoAvatarImage('echo-dragon-wings'), label: 'エコー' }
  const vitality = Number.isFinite(dragonVitality) ? dragonVitality : 0
  if (vitality <= 25) return { src: echoAvatarImage('echo-dragon-rest'), label: '眠っているエコー' }
  if (vitality <= 50) return { src: echoAvatarImage('echo-dragon-sit'), label: '回復を待つエコー' }
  if (vitality <= 75) return { src: echoAvatarImage('echo-dragon-wings'), label: '目覚めたエコー' }
  if (vitality < 100) return { src: echoAvatarImage('echo-dragon-smile'), label: '笑顔のエコー' }
  return { src: echoAvatarImage('echo-dragon-egg'), label: '卵を抱くエコー' }
}
