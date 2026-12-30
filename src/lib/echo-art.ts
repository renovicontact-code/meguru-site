import { siteUrl } from '@/lib/site-root'
import type { GenreId } from './data'

// エコーの絵の対応表（Google Drive「エコー」フォルダの 1 幼児期・2 反抗期・3 思春期 をサイト用に変換したもの）。
// 静的ページ用の public/echo-art/echo-art.js と、docs/echo-evolution.md の表と同じ内容にそろえる。
//   public/echo-art/infant/<幼児期の形態>-<段階>.webp           … 4形態 × 生命力4段階
//   public/echo-art/rebel/<反抗期のタイプ>-<段階>.webp           … 12タイプ × 生命力4段階
//   public/echo-art/adolescent/<タイプ>-<資産>-<段階>.webp       … 12タイプ × 4資産 × 生命力4段階
// 段階：1＝生命力100％（76〜100）、2＝75％以下（51〜75）、3＝50％以下（26〜50）、4＝25％以下（0〜25）
// 表情（生命力100％の絵だけ）：<上と同じ名前>-smile.webp（05 笑顔）と <上と同じ名前>-think.webp（06 考えている表情）
// まばたき（生命力4段階のどれにも）：public/echo-art/blink/<上と同じ名前>.webp。いつもの絵と同じ枠の、目を閉じた目もとだけの絵で、いつもの絵に重ねて使う

export type EchoVitalityLevel = 1 | 2 | 3 | 4
export type EchoRebelTypeId =
  | 'kodachi' | 'mushi' | 'hana'
  | 'moujuu' | 'genjuu' | 'marumoko'
  | 'ryujin' | 'hireshippo' | 'tsuno'
  | 'genso' | 'kamen' | 'hoshi'

export const ECHO_FORM_ART: Record<GenreId, { infant: string; family: string; infantName: string; types: EchoRebelTypeId[] }> = {
  financial: { infant: 'forest', family: '森系', infantName: '森系エコー', types: ['kodachi', 'mushi', 'hana'] },
  human: { infant: 'animal', family: '獣系', infantName: 'アニマルエコー', types: ['moujuu', 'genjuu', 'marumoko'] },
  relationship: { infant: 'dragon', family: 'ドラゴン系', infantName: 'ドラゴンエコー', types: ['ryujin', 'hireshippo', 'tsuno'] },
  experience: { infant: 'spirit', family: '精霊系', infantName: '精霊エコー', types: ['genso', 'kamen', 'hoshi'] },
}

export const ECHO_REBEL_TYPES: Record<EchoRebelTypeId, { form: GenreId; name: string }> = {
  kodachi: { form: 'financial', name: 'こだち森' },
  mushi: { form: 'financial', name: 'むし森' },
  hana: { form: 'financial', name: '花森' },
  moujuu: { form: 'human', name: 'もうじゅう獣' },
  genjuu: { form: 'human', name: 'げんじゅう獣' },
  marumoko: { form: 'human', name: 'まるもこ獣' },
  ryujin: { form: 'relationship', name: 'りゅうじんドラゴン' },
  hireshippo: { form: 'relationship', name: 'ワイバーンドラゴン' },
  tsuno: { form: 'relationship', name: 'つのドラゴン' },
  genso: { form: 'experience', name: 'げんそ精霊' },
  kamen: { form: 'experience', name: '仮面精霊' },
  hoshi: { form: 'experience', name: '星精霊' },
}

export const ECHO_ASSET_NAMES: Record<GenreId, string> = {
  financial: '金融資産',
  human: '人的資産',
  relationship: '関係資産',
  experience: '経験資産',
}

export const ECHO_VITALITY_LEVELS: { level: EchoVitalityLevel; min: number; max: number; label: string }[] = [
  { level: 1, min: 76, max: 100, label: '生命力100％' },
  { level: 2, min: 51, max: 75, label: '生命力75％以下' },
  { level: 3, min: 26, max: 50, label: '生命力50％以下' },
  { level: 4, min: 0, max: 25, label: '生命力25％以下' },
]

export function echoVitalityLevel(vitality: number): EchoVitalityLevel {
  const value = Number.isFinite(vitality) ? Math.min(100, Math.max(0, Math.round(vitality))) : 100
  return (ECHO_VITALITY_LEVELS.find((item) => value >= item.min && value <= item.max) ?? ECHO_VITALITY_LEVELS[0]).level
}

export function isEchoRebelType(value: unknown, form?: GenreId | null): value is EchoRebelTypeId {
  if (typeof value !== 'string' || !(value in ECHO_REBEL_TYPES)) return false
  return !form || ECHO_REBEL_TYPES[value as EchoRebelTypeId].form === form
}

// 反抗期のタイプは、いまは3つの中からランダムに決める（学び方による分岐は未確定）。
export function randomEchoRebelType(form: GenreId, random = Math.random): EchoRebelTypeId {
  const types = (ECHO_FORM_ART[form] ?? ECHO_FORM_ART.financial).types
  return types[Math.min(types.length - 1, Math.floor(random() * types.length))]
}

// 思春期の資産の姿は、いまは4つの中からランダムに決める（決め方は未確定。docs/echo-evolution.md）。
export function randomEchoAsset(random = Math.random): GenreId {
  const assets = Object.keys(ECHO_ASSET_NAMES) as GenreId[]
  return assets[Math.min(assets.length - 1, Math.floor(random() * assets.length))]
}

export function normalizeEchoAsset(value: unknown): GenreId | null {
  return value === 'financial' || value === 'human' || value === 'relationship' || value === 'experience' ? value : null
}

export type EchoArtSelection = {
  stage: 1 | 2 | 3
  form: GenreId
  rebelType?: EchoRebelTypeId | null
  asset?: GenreId | null
  vitality?: number
}

export type EchoArt = { src: string; alt: string; name: string; level: EchoVitalityLevel; levelLabel: string }

// 段階・形態・タイプ・資産・生命力から、表示する絵を決める。
// 反抗期のタイプや思春期の資産が決まっていない古い保存データでは、最初の候補で代わりに見せる。
export function echoArt({ stage, form, rebelType, asset, vitality = 100 }: EchoArtSelection): EchoArt {
  const formArt = ECHO_FORM_ART[form] ?? ECHO_FORM_ART.financial
  const level = echoVitalityLevel(vitality)
  const levelLabel = ECHO_VITALITY_LEVELS[level - 1].label
  if (stage === 1) {
    return {
      src: siteUrl(`echo-art/infant/${formArt.infant}-${level}.webp`),
      alt: `幼児期の${formArt.infantName}（${levelLabel}）`,
      name: formArt.infantName,
      level,
      levelLabel,
    }
  }
  const type = isEchoRebelType(rebelType, form) ? rebelType : formArt.types[0]
  const typeName = ECHO_REBEL_TYPES[type].name
  if (stage === 2) {
    return {
      src: siteUrl(`echo-art/rebel/${type}-${level}.webp`),
      alt: `反抗期の${typeName}（${levelLabel}）`,
      name: typeName,
      level,
      levelLabel,
    }
  }
  const assetId = normalizeEchoAsset(asset) ?? 'financial'
  const name = `${ECHO_ASSET_NAMES[assetId]}の${typeName}`
  return {
    src: siteUrl(`echo-art/adolescent/${type}-${assetId}-${level}.webp`),
    alt: `思春期の${name}（${levelLabel}）`,
    name,
    level,
    levelLabel,
  }
}

// 生命力が変わったときに絵が途切れないよう、いまの姿の4段階を先に読み込む。
export function preloadEchoArt(selection: Omit<EchoArtSelection, 'vitality'>) {
  if (typeof Image === 'undefined') return
  for (const vitality of [100, 75, 50, 25]) {
    const image = new Image()
    image.src = echoArt({ ...selection, vitality }).src
  }
}

// まばたきのときに、いつもの絵の上に重ねる絵（目を閉じた目もとだけが描いてあり、ほかは透明）
export function echoBlinkArt(selection: EchoArtSelection): string {
  return echoArt(selection).src.replace(/echo-art\/(?:infant|rebel|adolescent)\//, 'echo-art/blink/')
}

// すみかでエコーにふれたときの表情。Drive の「05_…_生命力100％_笑顔」「06_…_生命力100％_考えている表情」。
// 表情の絵は生命力100％（76〜100）の姿にだけあるので、それより弱っているときは null（いつもの絵のまま）。
export type EchoExpression = 'smile' | 'think'
export const ECHO_EXPRESSION_LABELS: Record<EchoExpression, string> = { smile: '笑顔', think: '考えている表情' }

export function echoExpressionArt(selection: EchoArtSelection, expression: EchoExpression): EchoArt | null {
  const base = echoArt(selection)
  if (base.level !== 1) return null
  return {
    ...base,
    src: base.src.replace(/-1\.webp$/, `-${expression}.webp`),
    alt: base.alt.replace(/（[^）]*）$/, `（${ECHO_EXPRESSION_LABELS[expression]}）`),
  }
}

// ふれた瞬間に表情が変わるよう、いまの姿の表情の絵を先に読み込む。
export function preloadEchoExpressions(selection: Omit<EchoArtSelection, 'vitality'>) {
  if (typeof Image === 'undefined') return
  for (const expression of ['smile', 'think'] as const) {
    const art = echoExpressionArt({ ...selection, vitality: 100 }, expression)
    if (!art) continue
    const image = new Image()
    image.src = art.src
  }
}
