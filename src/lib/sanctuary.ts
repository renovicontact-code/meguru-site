import { siteUrl } from '@/lib/site-root'
export const SANCTUARY_THEMES = [
  { id: 'dawn', label: '早朝', description: '薄明の光', special: false },
  { id: 'day', label: '昼', description: '晴れた青空', special: false },
  { id: 'dusk', label: '夕方', description: '茜色の雲', special: false },
  { id: 'night', label: '夜', description: '静かな星月夜', special: false },
  { id: 'rainbow', label: '昼の虹', description: '雨上がりの虹', special: true },
  { id: 'meteors', label: '夜の流星', description: '流れ星の夜', special: true },
  { id: 'eclipse', label: '皆既日食', description: '日食の静寂', special: true },
] as const

export type SanctuaryTheme = (typeof SANCTUARY_THEMES)[number]['id']

export function isSanctuaryTheme(value: unknown): value is SanctuaryTheme {
  return typeof value === 'string' && SANCTUARY_THEMES.some((theme) => theme.id === value)
}

export type DragonVitalityBand = '0-25' | '26-50' | '51-75' | '76-99' | '100'

export type DragonVitalityAppearance = {
  band: DragonVitalityBand
  src: string
  fallbackSrc: string
  width: number
  height: number
  alt: string
}

// すみか・贈与確認・贈与結果で、同じ生命力には必ず同じ姿を使う。
export function dragonVitalityAppearance(vitality: number): DragonVitalityAppearance {
  const value = Number.isFinite(vitality) ? Math.min(100, Math.max(0, vitality)) : 0

  if (value <= 25) {
    return {
      band: '0-25',
      src: siteUrl('meguru/assets/illustrations/dragon-vitality-0-25.webp'),
      fallbackSrc: siteUrl('meguru/assets/illustrations/dragon-vitality-0-25.webp'),
      width: 1351,
      height: 1164,
      alt: '翼を畳み、うずくまって浅く眠る幼いドラゴン',
    }
  }

  if (value <= 50) {
    return {
      band: '26-50',
      src: siteUrl('meguru/assets/illustrations/dragon-vitality-26-50.webp'),
      fallbackSrc: siteUrl('meguru/assets/illustrations/dragon-vitality-26-50.webp'),
      width: 1351,
      height: 1164,
      alt: '翼を広げ、座って回復を待つ幼いドラゴン',
    }
  }

  if (value <= 75) {
    return {
      band: '51-75',
      src: siteUrl('meguru/assets/illustrations/dragon-vitality-51-75.webp'),
      fallbackSrc: siteUrl('meguru/assets/illustrations/dragon-vitality-51-75.webp'),
      width: 1351,
      height: 1164,
      alt: '翼を開き、瞳に光が戻った幼いドラゴン',
    }
  }

  if (value < 100) {
    return {
      band: '76-99',
      src: siteUrl('meguru/assets/illustrations/dragon-vitality-76-99.webp'),
      fallbackSrc: siteUrl('meguru/assets/illustrations/dragon-vitality-76-99.webp'),
      width: 1351,
      height: 1164,
      alt: '大きな虹色の翼を広げて微笑む幼いドラゴン',
    }
  }

  return {
    band: '100',
    src: siteUrl('meguru/assets/illustrations/dragon-vitality-100-egg.webp'),
    fallbackSrc: siteUrl('meguru/assets/illustrations/dragon-vitality-100-egg.webp'),
    width: 1351,
    height: 1164,
    alt: '虹色の卵を両手で抱える、虹色の翼を持つ幼いドラゴン',
  }
}
