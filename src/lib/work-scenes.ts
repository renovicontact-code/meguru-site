// 作業用画面の場面。「場面を変える」ボタンで選ぶと、エコーのしていることと背景が切り替わる（選んだ場面はこの端末に覚えておく）。
// 絵は tools/work-screen/pixel_from_art.py（エコー）・pixel_rooms.py（背景）・pixel_thumbs.py（見本）で描いて public/work-screen/ に置いている。
// BGM はまだ切り替えない（どの場面でもトップページの曲のまま）。場面ごとの曲が届いたら、ここに曲を足す

export type WorkSceneId = 'walk' | 'muscle' | 'training' | 'running' | 'reading' | 'study'

export type WorkScene = {
  id: WorkSceneId
  name: string
  // garden…庭と同じ外の景色 ／ room…窓のある部屋（窓から空が見え、夜は明かりがつく）／ stage…光るステージ（時刻で変わらない）
  place: 'garden' | 'room' | 'stage'
  // 地面のいちばん下の色（ホームバーのまわりに使う。部屋は昼・夜）。庭は空の色と一緒に work-sky.ts で決まる
  floor?: readonly [day: string, night: string]
  // エコーの動き：コマの数と、見せる順番（コマの番号・見せる長さ ms）。歩くエコーは CSS で動かす
  act?: { cells: number; steps: readonly (readonly [cell: number, ms: number])[] }
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => from + index)
const each = (cells: number[], ms: number) => cells.map((cell) => [cell, ms] as const)
const repeat = <T,>(count: number, list: readonly T[]) => Array.from({ length: count }, () => list).flat()

export const WORK_SCENES: readonly WorkScene[] = [
  { id: 'walk', name: 'おさんぽ', place: 'garden' },
  {
    id: 'muscle', name: '筋トレ', place: 'room', floor: ['#4a4f6b', '#1a1d3d'],
    // バーベルをおなかの前でかまえる → 力をこめて引き上げる → あごの下で止める → 下ろす
    act: { cells: 14, steps: [[0, 520], [1, 160], [2, 380], [3, 110], [4, 150], [5, 150], [6, 190], [7, 190], [8, 190], [9, 620], [10, 130], [11, 130], [12, 150], [13, 230]] },
  },
  { id: 'training', name: 'トレーニング', place: 'stage', floor: ['#1a1036', '#1a1036'], act: { cells: 10, steps: each(range(0, 9), 62) } },
  { id: 'running', name: 'ランニング', place: 'garden', act: { cells: 8, steps: each(range(0, 7), 70) } },
  {
    id: 'reading', name: '読書', place: 'room', floor: ['#a9704a', '#33223f'],
    // しばらく読んで、ページをめくる
    act: { cells: 16, steps: [...repeat(3, each(range(0, 7), 330)), ...each(range(8, 12), 130), ...each(range(13, 15), 330)] },
  },
  {
    id: 'study', name: '勉強', place: 'room', floor: ['#d3a878', '#40375a'],
    // ノートに 3 行書いて、ひらめく
    act: { cells: 16, steps: [...repeat(3, [...each(range(0, 10), 170), [11, 420] as const]), [12, 520], [13, 260], [14, 1500], [15, 700]] },
  },
]

const SCENE_KEY = 'meguru-work-scene-v1'

export function readWorkScene(): WorkScene {
  let saved: string | null = null
  try { saved = localStorage.getItem(SCENE_KEY) } catch { /* 読めなければ、はじめの場面 */ }
  return WORK_SCENES.find((scene) => scene.id === saved) ?? WORK_SCENES[0]
}

export function saveWorkScene(id: WorkSceneId) {
  try { localStorage.setItem(SCENE_KEY, id) } catch { /* 覚えられなくても、切り替えはできる */ }
}
