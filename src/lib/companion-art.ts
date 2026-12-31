import { siteUrl } from './site-root'
import { echoArt, echoBlinkArt, echoVitalityLevel } from './echo-art'
import type { EchoRebelTypeId, EchoVitalityLevel } from './echo-art'
import { dragonBlinkArt, dragonVitalityAppearance } from './sanctuary'
import type { GenreId } from './data'

// いまの相棒の、いまの生命力の姿。トップページ（Sanctuary.tsx）に見えている絵と同じものを選ぶ。
//   孵化したエコー … 段階・形態・タイプ・資産・生命力で決まる絵
//   はじめのドラゴン … 生命力で決まる絵
//   卵 … 虹色の卵（生命力はない）
// 相棒にまだ出会っていないときは null。

export type CompanionArt = {
  src: string
  /** 目を閉じた目もとだけの絵（いつもの絵と同じ枠に重ねる）。卵にはない */
  blink: string | null
  alt: string
  /** 1＝元気 … 4＝生命力25％以下 */
  level: EchoVitalityLevel
}

export function companionArt({ stage, form, rebelType, asset, eggReceived, dragonCompanion, vitality }: {
  stage: number
  form: GenreId
  rebelType?: EchoRebelTypeId | null
  asset?: GenreId | null
  eggReceived: boolean
  dragonCompanion: boolean
  vitality: number
}): CompanionArt | null {
  if (stage === 1 || stage === 2 || stage === 3) {
    const pick = { stage, form, rebelType, asset, vitality } as const
    const { src, alt, level } = echoArt(pick)
    return { src, alt, level, blink: echoBlinkArt(pick) }
  }
  if (eggReceived) return { src: siteUrl('meguru/assets/echo-egg-v2.webp'), alt: '虹色の卵', level: 1, blink: null }
  if (!dragonCompanion) return null
  const look = dragonVitalityAppearance(vitality)
  return { src: look.src, alt: look.alt, level: echoVitalityLevel(vitality), blink: dragonBlinkArt(look) }
}
