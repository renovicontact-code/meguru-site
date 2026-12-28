import { ECHO_FORM_ART } from './echo-art'
import type { GenreId } from './data'

// 作業用画面（スリープモード）に出てくる相棒。いまの相棒と同じ姿のドット絵にする。
//   first … はじめのドラゴン（絵は public/work-screen/ の直下）
//   egg … 卵（言葉は出さない）
//   forest・animal・dragon・spirit … 幼児期の 4 種類
// 反抗期・思春期のドット絵はまだないので、同じ系統の幼児期の姿で出す。
// 絵は、たまごっちのような粒の大きいドット絵。tools/work-screen/pixel_friends.py（絵）と pixel_echo.py（動き）で作り、public/work-screen/<相棒>/ に置いている。

// name は、管理者だけに出る「キャラを変える」の窓に並べる名前（変えたら tools/work-screen/dot_font.py で字を作り直す）
export const WORK_COMPANIONS = [
  { id: 'first', name: '最初のエコー' },
  { id: 'egg', name: '卵' },
  { id: 'forest', name: '森系' },
  { id: 'animal', name: 'アニマル' },
  { id: 'dragon', name: 'ドラゴン' },
  { id: 'spirit', name: '精霊' },
] as const
export type WorkCompanion = typeof WORK_COMPANIONS[number]['id']

export function workCompanion({ stage, form, eggReceived }: { stage: number; form: GenreId; eggReceived: boolean }): WorkCompanion {
  if (stage > 0) return (ECHO_FORM_ART[form] ?? ECHO_FORM_ART.financial).infant as WorkCompanion
  return eggReceived ? 'egg' : 'first'
}

// 確認用：?work=preview&companion=egg のように書くと、その相棒で見せる
export function previewWorkCompanion(search: string): WorkCompanion | null {
  const query = new URLSearchParams(search)
  if (query.get('work') !== 'preview') return null
  return WORK_COMPANIONS.find(({ id }) => id === query.get('companion'))?.id ?? null
}
