import { ECHO_ASSET_NAMES, ECHO_FORM_ART, ECHO_REBEL_TYPES, isEchoRebelType, normalizeEchoAsset } from './echo-art'
import type { EchoRebelTypeId } from './echo-art'
import type { GenreId } from './data'

// 作業用画面（スリープモード）に出てくる相棒。何も選ばなければ、いまの相棒と同じキャラクターのドット絵にする。
//   first … はじめのドラゴン（絵は public/work-screen/ の直下）
//   egg … 卵（言葉は出さない）
//   forest・animal・dragon・spirit … 幼児期の 4 種類
//   kodachi など … 反抗期の 12 タイプ（echo-art.ts の ECHO_REBEL_TYPES と同じ名前）
//   kodachi-financial など … 思春期の 48 種類（<反抗期のタイプ>-<資産>）
// 絵は、たまごっちのような粒の大きいドット絵。tools/work-screen/pixel_friends.py・pixel_rebels.py・pixel_adolescents.py（絵）と pixel_echo.py（動き）で作り、public/work-screen/<相棒>/ に置いている。
type Infant = 'forest' | 'animal' | 'dragon' | 'spirit'
export type WorkCompanion = 'first' | 'egg' | Infant | EchoRebelTypeId | `${EchoRebelTypeId}-${GenreId}`

// name は、管理者だけに出る「キャラを変える」の窓に並べる名前（変えたら tools/work-screen/dot_font.py で字を作り直す）
export const WORK_COMPANIONS: readonly { id: WorkCompanion; name: string; group: string }[] = [
  { id: 'first', name: '最初のエコー', group: '最初・卵・幼児期' },
  { id: 'egg', name: '卵', group: '最初・卵・幼児期' },
  { id: 'forest', name: '森系', group: '最初・卵・幼児期' },
  { id: 'animal', name: 'アニマル', group: '最初・卵・幼児期' },
  { id: 'dragon', name: 'ドラゴン', group: '最初・卵・幼児期' },
  { id: 'spirit', name: '精霊', group: '最初・卵・幼児期' },
  ...(Object.keys(ECHO_REBEL_TYPES) as EchoRebelTypeId[]).map((id) => ({ id, name: ECHO_REBEL_TYPES[id].name, group: '反抗期' })),
  // 系ごとに、資産の順で 3 タイプずつ（スマホでは 1 段がひとつの資産になる）
  ...Object.values(ECHO_FORM_ART).flatMap(({ family, types }) => (Object.keys(ECHO_ASSET_NAMES) as GenreId[]).flatMap((asset) => types.map((type) => (
    { id: `${type}-${asset}` as const, name: `${ECHO_REBEL_TYPES[type].name} ${ECHO_ASSET_NAMES[asset]}`, group: `思春期・${family}` }
  )))),
]

// 手がない相棒：羽が前足のワイバーンドラゴンと、卵。ダンベルや縄を持たない動きにする
export const isHandsFree = (id: WorkCompanion) => id === 'egg' || id.split('-')[0] === 'hireshippo'

export function workCompanion({ stage, form, rebelType, asset, eggReceived }: { stage: number; form: GenreId; rebelType: EchoRebelTypeId | null; asset: GenreId | null; eggReceived: boolean }): WorkCompanion {
  if (stage <= 0) return eggReceived ? 'egg' : 'first'
  const art = ECHO_FORM_ART[form] ?? ECHO_FORM_ART.financial
  if (stage === 1) return art.infant as Infant
  // タイプが決まっていない古い保存データでは、いつもの絵（echoArt）と同じく、最初の候補にする
  const type = isEchoRebelType(rebelType, form) ? rebelType : art.types[0]
  return stage === 2 ? type : `${type}-${normalizeEchoAsset(asset) ?? 'financial'}`
}

// 確認用：?work=preview&companion=egg のように書くと、その相棒で見せる
export function previewWorkCompanion(search: string): WorkCompanion | null {
  const query = new URLSearchParams(search)
  if (query.get('work') !== 'preview') return null
  return WORK_COMPANIONS.find(({ id }) => id === query.get('companion'))?.id ?? null
}
