import { ECHO_FORM_ART, ECHO_REBEL_TYPES, isEchoRebelType } from './echo-art'
import type { EchoRebelTypeId } from './echo-art'
import type { GenreId } from './data'

// 作業用画面（スリープモード）に出てくる相棒。何も選ばなければ、いまの相棒と同じキャラクターのドット絵にする。
//   first … はじめのドラゴン（絵は public/work-screen/ の直下）
//   egg … 卵（言葉は出さない）
//   forest・animal・dragon・spirit … 幼児期の 4 種類
//   kodachi など … 反抗期の 12 タイプ（echo-art.ts の ECHO_REBEL_TYPES と同じ名前）
// 思春期のドット絵はまだないので、同じタイプの反抗期の姿で出す。
// 絵は、たまごっちのような粒の大きいドット絵。tools/work-screen/pixel_friends.py・pixel_rebels.py（絵）と pixel_echo.py（動き）で作り、public/work-screen/<相棒>/ に置いている。
type Infant = 'forest' | 'animal' | 'dragon' | 'spirit'
export type WorkCompanion = 'first' | 'egg' | Infant | EchoRebelTypeId

// name は、管理者だけに出る「キャラを変える」の窓に並べる名前（変えたら tools/work-screen/dot_font.py で字を作り直す）
export const WORK_COMPANIONS: readonly { id: WorkCompanion; name: string; group: string }[] = [
  { id: 'first', name: '最初のエコー', group: '最初・卵・幼児期' },
  { id: 'egg', name: '卵', group: '最初・卵・幼児期' },
  { id: 'forest', name: '森系', group: '最初・卵・幼児期' },
  { id: 'animal', name: 'アニマル', group: '最初・卵・幼児期' },
  { id: 'dragon', name: 'ドラゴン', group: '最初・卵・幼児期' },
  { id: 'spirit', name: '精霊', group: '最初・卵・幼児期' },
  ...(Object.keys(ECHO_REBEL_TYPES) as EchoRebelTypeId[]).map((id) => ({ id, name: ECHO_REBEL_TYPES[id].name, group: '反抗期' })),
]

export function workCompanion({ stage, form, rebelType, eggReceived }: { stage: number; form: GenreId; rebelType: EchoRebelTypeId | null; eggReceived: boolean }): WorkCompanion {
  if (stage <= 0) return eggReceived ? 'egg' : 'first'
  const art = ECHO_FORM_ART[form] ?? ECHO_FORM_ART.financial
  if (stage === 1) return art.infant as Infant
  // タイプが決まっていない古い保存データでは、いつもの絵（echoArt）と同じく、最初の候補にする
  return isEchoRebelType(rebelType, form) ? rebelType : art.types[0]
}

// 確認用：?work=preview&companion=egg のように書くと、その相棒で見せる
export function previewWorkCompanion(search: string): WorkCompanion | null {
  const query = new URLSearchParams(search)
  if (query.get('work') !== 'preview') return null
  return WORK_COMPANIONS.find(({ id }) => id === query.get('companion'))?.id ?? null
}
