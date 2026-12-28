import { siteUrl } from '@/lib/site-root'
import type { GenreId } from './data'
import type { EchoStage } from './echo'
import { echoGrowthLabel, FIRST_ECHO_GROWTH_LABEL } from './echo'
import type { EchoRebelTypeId } from './echo-art'
import { ECHO_ASSET_NAMES, ECHO_FORM_ART, ECHO_REBEL_TYPES, isEchoRebelType, normalizeEchoAsset } from './echo-art'

// これまでに出会ったエコーの姿。進化したあとも、元気な姿（生命力100％）の顔をアイコンに選べる。
// id は、サロンの設定（SalonProfile.met）に残す名前：
//   first … 最初のエコー（ドラゴン）、egg … 卵、forest など … 幼児期、kodachi など … 反抗期、kodachi-human など … 思春期
export type MetEcho = { id: string; src: string; label: string; stage: string }

const face = (name: string) => siteUrl(`meguru/assets/avatars/${name}.webp`)

export const MET_ECHOES: MetEcho[] = [
  { id: 'first', src: face('echo-dragon-egg'), label: '卵を抱くエコー', stage: FIRST_ECHO_GROWTH_LABEL },
  { id: 'egg', src: face('echo-egg'), label: 'エコーの卵', stage: echoGrowthLabel(0) },
  ...Object.values(ECHO_FORM_ART).map((form) => ({ id: form.infant, src: face(`echo-art/${form.infant}`), label: form.infantName, stage: echoGrowthLabel(1) })),
  ...Object.entries(ECHO_REBEL_TYPES).map(([type, { name }]) => ({ id: type, src: face(`echo-art/${type}`), label: name, stage: echoGrowthLabel(2) })),
  ...Object.entries(ECHO_REBEL_TYPES).flatMap(([type, { name }]) => Object.entries(ECHO_ASSET_NAMES).map(([asset, assetName]) => (
    { id: `${type}-${asset}`, src: face(`echo-art/${type}-${asset}`), label: name, stage: `${echoGrowthLabel(3)}・${assetName}` }
  ))),
]

export const metEcho = (id: string) => MET_ECHOES.find((echo) => echo.id === id) ?? null

/** いまの姿と、そこまでに通ってきた姿 */
export function metEchoIds({ stage, form, rebelType, asset, eggReceived, dragonCompanion, dragonVitality }: {
  stage: EchoStage
  form: GenreId | null
  rebelType: EchoRebelTypeId | null
  asset: GenreId | null
  eggReceived: boolean
  dragonCompanion: boolean
  dragonVitality: number
}): string[] {
  const ids: string[] = []
  if (stage > 0 || eggReceived) ids.push('first', 'egg')
  else if (dragonCompanion && dragonVitality >= 100) ids.push('first')
  if (stage > 0 && form) {
    ids.push(ECHO_FORM_ART[form].infant)
    if (stage > 1 && isEchoRebelType(rebelType, form)) {
      ids.push(rebelType)
      const assetId = normalizeEchoAsset(asset)
      if (stage > 2 && assetId) ids.push(`${rebelType}-${assetId}`)
    }
  }
  return ids
}
