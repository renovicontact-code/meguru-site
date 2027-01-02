// 作業用画面の場面。「場面を変える」ボタンで選ぶと、エコーのしていることと背景が切り替わる（選んだ場面はこの端末に覚えておく）。
// 絵は tools/work-screen/pixel_echo.py（相棒）・pixel_rooms.py（背景）・pixel_thumbs.py（見本）で描いて public/work-screen/ に置いている。
// 手がない相棒（ワイバーンドラゴンと卵）は、筋トレとトレーニングで道具を持たない（HANDS_FREE_ACTS）
// BGM はまだ切り替えない（どの場面でもトップページの曲のまま）。場面ごとの曲が届いたら、ここに曲を足す

export type WorkSceneId = 'walk' | 'muscle' | 'training' | 'running' | 'reading' | 'study'

// エコーの動き：コマの数と、見せる順番（コマの番号・見せる長さ ms）。歩くエコーの動きは work-moods.ts（WALK）
export type WorkAct = { cells: number; steps: readonly (readonly [cell: number, ms: number])[] }

export type WorkScene = {
  id: WorkSceneId
  name: string
  // garden…庭と同じ外の景色 ／ room…窓のある部屋（窓から空が見え、夜は明かりがつく）／ stage…光るステージ（時刻で変わらない）
  place: 'garden' | 'room' | 'stage'
  // 地面のいちばん下の色（ホームバーのまわりに使う。部屋は昼・夜）。庭は空の色と一緒に work-sky.ts で決まる
  floor?: readonly [day: string, night: string]
  act?: WorkAct
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => from + index)
const each = (cells: number[], ms: number) => cells.map((cell) => [cell, ms] as const)
const repeat = <T,>(count: number, list: readonly T[]) => Array.from({ length: count }, () => list).flat()

export const WORK_SCENES: readonly WorkScene[] = [
  { id: 'walk', name: 'おさんぽ', place: 'garden' },
  {
    id: 'muscle', name: '筋トレ', place: 'room', floor: ['#4a4f6b', '#1a1d3d'],
    // 床のバーベルをにぎる → 顔の手前を通して、ひたいの前まで持ち上げる → 頭の上で、にっこり → 下ろす
    act: { cells: 14, steps: [[0, 520], [1, 160], [2, 380], [3, 110], [4, 90], [5, 190], [6, 190], [7, 190], [8, 190], [9, 620], [10, 150], [11, 90], [12, 150], [13, 230]] },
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

// 手がない相棒の動き（絵は pixel_echo.py の Winged と Roll）
const HANDS_FREE_ACTS: Partial<Record<WorkSceneId, WorkAct>> = {
  // ワイバーンドラゴンはスクワット、卵は腹筋：1 回目はゆっくり、2 回目は深く → できたら、とびはねて、にっこり
  muscle: { cells: 14, steps: [[0, 420], [1, 110], [2, 110], [3, 300], [4, 300], [5, 140], [6, 110], [7, 360], [1, 90], [2, 90], [8, 340], [9, 340], [10, 200], [11, 240], [12, 420], [13, 260]] },
  // ジャンプトレーニング：1 回目は小さく、2 回目は大きくとぶ（1 回 .62 秒。床の光と同じ拍）
  training: { cells: 20, steps: each(range(0, 19), 62) },
}

export const workAct = (scene: WorkScene, handsFree: boolean) => (handsFree ? HANDS_FREE_ACTS[scene.id] : undefined) ?? scene.act

const SCENE_KEY = 'meguru-work-scene-v1'

export function readWorkScene(): WorkScene {
  let saved: string | null = null
  try { saved = localStorage.getItem(SCENE_KEY) } catch { /* 読めなければ、はじめの場面 */ }
  return WORK_SCENES.find((scene) => scene.id === saved) ?? WORK_SCENES[0]
}

export function saveWorkScene(id: WorkSceneId) {
  try { localStorage.setItem(SCENE_KEY, id) } catch { /* 覚えられなくても、切り替えはできる */ }
}
