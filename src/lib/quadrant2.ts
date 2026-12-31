import { tune } from '@/lib/sound-key'
import { siteUrl } from '@/lib/site-root'
import waterPlopUrl from '../assets/audio/quadrant2-water-plop.mp3'

// 第2象限リスト（一日一勝）のデータと計算。
// 参考サイトの「一日一勝第2象限リスト」と同じ育ち方・称号・文言を、このサイトの端末内保存で再現する。

export const QUADRANT2_STORAGE_KEY = 'meguru-quadrant2-v1'

export const TREE_GROWTH_DAYS = 730
export const TREE_GROWTH_TASKS_PER_DAY = 10
export const TREE_GROWTH_MAX_POINTS = TREE_GROWTH_DAYS * TREE_GROWTH_TASKS_PER_DAY
export const TREE_STAGE_COUNT = 100
export const TREE_PHASE_COUNT = 10
// 木の絵は段階ごとに1枚（tree-001〜tree-100、1086×1448 の2倍版）
const TREE_IMAGE_COUNT = 100

export type Quadrant2Pause = { from: string; to?: string }

export type Quadrant2Task = {
  id: string
  title: string
  createdOn: string
  deletedOn?: string
  pauses: Quadrant2Pause[]
  order: number
}

export type Quadrant2GrowthEvent = {
  id: string
  at: string
  action: 'water' | 'unwater' | 'title'
  delta: number
  stageIndex: number
  note?: string
}

export type Quadrant2State = {
  version: 1
  tasks: Quadrant2Task[]
  /** 日付キー → その日に「勝」を押したタスクID */
  checks: Record<string, string[]>
  /** 日付キー → その日のうちに押して、成長のしずくになったタスクID */
  drops: Record<string, string[]>
  history: Quadrant2GrowthEvent[]
  treeName: string
  tutorialDone: boolean
  namingDone: boolean
  skipPauseConfirm: boolean
}

export const EMPTY_QUADRANT2_STATE: Quadrant2State = {
  version: 1,
  tasks: [],
  checks: {},
  drops: {},
  history: [],
  treeName: '',
  tutorialDone: false,
  namingDone: false,
  skipPauseConfirm: false,
}

const HISTORY_LIMIT = 300

function isStringArrayRecord(value: unknown): value is Record<string, string[]> {
  if (!value || typeof value !== 'object') return false
  return Object.values(value).every((item) => Array.isArray(item) && item.every((id) => typeof id === 'string'))
}

export function loadQuadrant2State(): Quadrant2State {
  try {
    const raw = localStorage.getItem(QUADRANT2_STORAGE_KEY)
    if (!raw) return { ...EMPTY_QUADRANT2_STATE }
    const parsed = JSON.parse(raw) as Partial<Quadrant2State>
    const tasks = Array.isArray(parsed.tasks)
      ? parsed.tasks
        .filter((task): task is Quadrant2Task => Boolean(task && typeof task.id === 'string' && typeof task.title === 'string' && typeof task.createdOn === 'string'))
        .map((task, index) => ({
          id: task.id,
          title: task.title,
          createdOn: task.createdOn,
          deletedOn: typeof task.deletedOn === 'string' ? task.deletedOn : undefined,
          pauses: Array.isArray(task.pauses) ? task.pauses.filter((pause) => pause && typeof pause.from === 'string') : [],
          order: typeof task.order === 'number' ? task.order : index,
        }))
      : []
    return {
      version: 1,
      tasks,
      checks: isStringArrayRecord(parsed.checks) ? parsed.checks : {},
      drops: isStringArrayRecord(parsed.drops) ? parsed.drops : {},
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, HISTORY_LIMIT) : [],
      treeName: typeof parsed.treeName === 'string' ? parsed.treeName : '',
      tutorialDone: parsed.tutorialDone === true,
      namingDone: parsed.namingDone === true,
      skipPauseConfirm: parsed.skipPauseConfirm === true,
    }
  } catch {
    return { ...EMPTY_QUADRANT2_STATE }
  }
}

export function saveQuadrant2State(state: Quadrant2State) {
  try {
    localStorage.setItem(QUADRANT2_STORAGE_KEY, JSON.stringify({ ...state, history: state.history.slice(0, HISTORY_LIMIT) }))
  } catch {
    // 保存できない端末でも、画面の操作は続けられるようにする。
  }
}

export function makeQuadrant2Id() {
  return `q2-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

// ─── 日付（毎日午前3時・日本時間で切り替わる） ───────────────────────

export function getQuadrant2DateKey(date = new Date()) {
  return new Date(date.getTime() + (9 - 3) * 60 * 60 * 1000).toISOString().slice(0, 10)
}

function keyToUtcDate(key: string) {
  return new Date(`${key}T00:00:00Z`)
}

export function addDaysToKey(key: string, days: number) {
  const date = keyToUtcDate(key)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export const WEEKDAY_LABELS = ['日', '月', '火', '水', '木', '金', '土'] as const

export function weekdayOfKey(key: string) {
  return keyToUtcDate(key).getUTCDay()
}

export function formatDateKey(key: string) {
  const [, month, day] = key.split('-').map(Number)
  return `${month}月${day}日（${WEEKDAY_LABELS[weekdayOfKey(key)]}）`
}

export function monthDateKeys(year: number, month: number) {
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return Array.from({ length: days }, (_, index) => `${year}-${String(month).padStart(2, '0')}-${String(index + 1).padStart(2, '0')}`)
}

// ─── タスクの状態 ────────────────────────────────────────────

export function isTaskPausedOn(task: Quadrant2Task, key: string) {
  return task.pauses.some((pause) => pause.from <= key && (!pause.to || key < pause.to))
}

export function isTaskPausedNow(task: Quadrant2Task) {
  return task.pauses.some((pause) => !pause.to)
}

export function taskExistsOn(task: Quadrant2Task, key: string) {
  return task.createdOn <= key && (!task.deletedOn || key < task.deletedOn)
}

/** その日の達成率の分母に入るか（作成前・削除後・休止中・未来は入れない）。 */
export function isTaskEligibleOn(task: Quadrant2Task, key: string, today: string) {
  return key <= today && taskExistsOn(task, key) && !isTaskPausedOn(task, key)
}

export function isChecked(state: Quadrant2State, taskId: string, key: string) {
  return state.checks[key]?.includes(taskId) ?? false
}

export function sortTasks(tasks: Quadrant2Task[]) {
  return [...tasks].sort((a, b) => a.order - b.order || a.createdOn.localeCompare(b.createdOn))
}

export function dayCompletionRate(state: Quadrant2State, key: string, today: string) {
  const eligible = state.tasks.filter((task) => isTaskEligibleOn(task, key, today))
  if (eligible.length === 0) return null
  const checked = eligible.filter((task) => isChecked(state, task.id, key)).length
  return checked / eligible.length
}

export function rateForKeys(state: Quadrant2State, keys: string[], today: string) {
  let eligible = 0
  let checked = 0
  for (const key of keys) {
    for (const task of state.tasks) {
      if (!isTaskEligibleOn(task, key, today)) continue
      eligible += 1
      if (isChecked(state, task.id, key)) checked += 1
    }
  }
  return eligible > 0 ? Math.round(checked / eligible * 100) : 0
}

export function growthPoints(state: Quadrant2State) {
  return Math.min(TREE_GROWTH_MAX_POINTS, Object.values(state.drops).reduce((total, ids) => total + ids.length, 0))
}

// ─── 木の成長 ────────────────────────────────────────────────

export const TREE_TITLE_DEFS = [
  { threshold: 0, title: 'はじまりの芽' },
  { threshold: 20, title: '一歩の芽' },
  { threshold: 60, title: '朝露の芽吹き' },
  { threshold: 120, title: '小枝の挑戦者' },
  { threshold: 200, title: '根張りの実践者' },
  { threshold: 300, title: '若葉の探究者' },
  { threshold: 420, title: 'まっすぐな若木' },
  { threshold: 560, title: '風を知る苗木' },
  { threshold: 720, title: '枝を伸ばす人' },
  { threshold: 900, title: '日だまりの育成者' },
  { threshold: 1120, title: '青葉の積み重ね' },
  { threshold: 1400, title: '幹を育む人' },
  { threshold: 1720, title: '深根の実践者' },
  { threshold: 2080, title: '枝葉の設計者' },
  { threshold: 2480, title: '季節を越える人' },
  { threshold: 2920, title: '木陰の案内人' },
  { threshold: 3400, title: '森の灯り手' },
  { threshold: 3920, title: '大地と語る人' },
  { threshold: 4480, title: '風の道しるべ' },
  { threshold: 5080, title: '木立の守護者' },
  { threshold: 5720, title: '森を編む人' },
  { threshold: 6360, title: '樹冠の案内人' },
  { threshold: 6840, title: '百年樹の担い手' },
  { threshold: 7300, title: '大樹の継承者' },
] as const

export const TREE_VISUAL_PHASES = [
  { name: '土から芽吹く苗', flavor: '小さな芽が、毎日の一勝を受け取っています。' },
  { name: '陽を受ける若苗', flavor: '新しい葉が、続ける力を受け取って空へ伸びています。' },
  { name: '枝を広げる若木', flavor: 'まっすぐな幹と枝が、できることの広がりを示しています。' },
  { name: '緑を増す成木', flavor: '伸びた枝葉が、積み重ねた日々を豊かな緑に変えています。' },
  { name: 'ひろがる大樹', flavor: '大きく育った木が、ここまで続けたあなたの力を映しています。' },
  { name: '堂々たる成熟樹', flavor: '太い幹と深い根が、日々の一勝をしっかり支えています。' },
  { name: '木陰をつくる巨木', flavor: '広い枝葉が、あなた自身と周りへ安心を届けています。' },
  { name: '根を張る古樹', flavor: '長く続けた歩みが、静かで力強い古樹になりました。' },
  { name: '森を呼ぶ巨樹', flavor: '大きな木のまわりに新しい命が集まり、景色が育っています。' },
  { name: 'めぐる大森林', flavor: '小さな一勝の積み重ねが、豊かな森を育てました。' },
] as const

export const PHASE_MILESTONE_MESSAGES = [
  '最初の10段階を越え、木は新しい姿へ育ち始めました。ここからの一勝が、幹と枝をさらに強くします。',
  '日々の積み重ねが、若木の確かな力になりました。続ける力が、あなた自身の土台を育てています。',
  '新しい枝葉が広がり、できることの景色も変わり始めました。今日までの歩みに拍手を送ります。',
  '木は成木へと育ち、積み重ねはもう目に見える形です。ここまで続けたあなたを誇ってください。',
  '大樹への道のりは半ば。根を張り、枝を広げてきたあなたの一勝が、次の景色をつくります。',
  '堂々たる成熟樹へ到達しました。誰にも見えなかった小さな努力が、揺るぎない幹になっています。',
  '広い木陰をつくる巨木へ。あなたの成長は、自分だけでなく周りへも安心を届け始めています。',
  '長い時間を越える古樹へ。急がず続けた一勝の数々が、静かで深い強さになりました。',
  '森を呼ぶ巨樹へ到達しました。あなたが育てた木の周りには、これから新しい可能性が集まります。',
  'めぐる大森林への到達、おめでとうございます。小さな一勝の積み重ねが、豊かな森を育てました。',
] as const

const GROWTH_PRAISES = [
  '小さな一勝を続ける力が、確かな形になっています。すばらしい積み重ねです！',
  '今日の行動が、未来のあなたを支える根になっています。この調子で育てていきましょう！',
  '焦らず一歩ずつ進めているからこそ、ここまで育ちました。本当にやりました！',
  'あなた自身の工夫と実践が、立派な枝葉へ変わっています。胸を張ってください！',
] as const

export function getGrowthPraise(stageIndex: number, heightM: number) {
  if (heightM >= 36.5) return '365日分の一日一勝が、ついに大樹になりました。ここまで育てたあなたを心から称えます！'
  return GROWTH_PRAISES[stageIndex % GROWTH_PRAISES.length]
}

export const WATERING_ACKNOWLEDGEMENTS = [
  '今日もよく向き合いました。',
  'おつかれさまでした。',
  'その一歩が、未来を育てています。',
  '小さな積み重ねが、確実に力になっています。',
  '私のペースで大丈夫です。',
  '今日も、よくできました。',
  '私は素晴らしい。',
  '今日が未来につながっています。',
  '今日の行動が、私の資産になります。',
  '無理なく続けていきましょう。',
  '今日も、自分のために動けましたね。',
  'ここまで、よく来ました。',
  '少しずつ、育っています。',
  '未来を、ゆっくり育てています。',
  '私には、価値がある。',
  '今日の一勝が、未来を作ります。',
  '続ける力が、育っています。',
  '今日の私が、明日を支えます。',
  '今日の時間が、力になっています。',
  '自分を大切にできましたね。',
  'すぐに結果が出なくても、私の力になっています。',
  '今日も1つ成長しました。',
  '歩みは、ちゃんと続いています。',
  'また一歩進みました。',
  '今日も進めました。',
  '小さな行動が、未来につながっています。',
  'よく頑張っています。',
  '今の一歩が、明日を支えます。',
  '一歩ずつですね。',
  '今日も、自分を育てられました。',
] as const

export function treeImageUrl(stageIndex: number) {
  const number = Math.min(TREE_IMAGE_COUNT, Math.max(1, stageIndex + 1))
  return siteUrl(`quadrant2/tree/tree-${String(number).padStart(3, '0')}.webp`)
}

export function treePhaseImageUrl(phase: number) {
  // フェーズを代表する姿は、そのフェーズの最後の段階の絵を使う。
  return treeImageUrl(Math.min(TREE_STAGE_COUNT - 1, phase * 10 - 1))
}

export type TreeGrowth = ReturnType<typeof getTreeGrowth>

export function getTreeGrowth(rawPoints: number) {
  const points = Math.max(0, Math.min(TREE_GROWTH_MAX_POINTS, Math.floor(rawPoints)))
  const stageIndex = Math.min(TREE_STAGE_COUNT - 1, Math.floor(points * TREE_STAGE_COUNT / TREE_GROWTH_MAX_POINTS))
  const phase = Math.floor(stageIndex / 10) + 1
  const phaseInfo = TREE_VISUAL_PHASES[phase - 1]
  let titleIndex = 0
  TREE_TITLE_DEFS.forEach((def, index) => {
    if (points >= def.threshold) titleIndex = index
  })
  const nextTitle = TREE_TITLE_DEFS[titleIndex + 1] ?? null
  const nextPhaseThreshold = phase < TREE_PHASE_COUNT ? Math.ceil(TREE_GROWTH_MAX_POINTS / TREE_PHASE_COUNT * phase) : null
  // 次フェーズで得られる称号（次フェーズの入口以上で最初に届く称号）
  const nextPhaseTitle = nextPhaseThreshold === null
    ? null
    : TREE_TITLE_DEFS.find((def) => def.threshold >= nextPhaseThreshold)?.title ?? null
  return {
    points,
    stageIndex,
    phase,
    phaseName: phaseInfo.name,
    flavor: phaseInfo.flavor,
    stageName: `${phaseInfo.name} ${String(stageIndex + 1).padStart(3, '0')}`,
    imageUrl: treeImageUrl(stageIndex),
    imageScale: Number((0.82 + (stageIndex % 10) * 0.025).toFixed(3)),
    heightM: points / 100,
    title: TREE_TITLE_DEFS[titleIndex].title,
    titleIndex,
    nextTitle,
    nextPhaseThreshold,
    nextPhaseTitle,
    percent: Math.round(points / TREE_GROWTH_MAX_POINTS * 1000) / 10,
  }
}

export function formatTreeName(name: string) {
  const trimmed = name.trim()
  return trimmed ? `${trimmed}の木` : 'あなたの木'
}

// ─── サンプル・チュートリアル ─────────────────────────────────

export const QUADRANT2_SAMPLES = [
  {
    id: 'a',
    label: 'Aさん',
    persona: '仕事と家庭を両立する会社員',
    description: '忙しい平日でも、朝・昼・夜に小さな一勝を置くパターンです。',
    tip: 'まずは「毎日できそう」と思える3〜4個に絞るのがコツです。',
    tasks: [
      { title: '朝3分、今日いちばん大切なことを1つ書く', completed: true },
      { title: '昼休みに、お金の学びを10分読む', completed: true },
      { title: '帰宅後に固定費を1つだけ確認する', completed: false },
      { title: '寝る前に明日の不安をメモに書き出す', completed: false },
    ],
  },
  {
    id: 'b',
    label: 'Bさん',
    persona: '子育て中のフリーランス',
    description: 'すき間時間を使って、収入づくりと家計管理を少しずつ進めるパターンです。',
    tip: '時間で決めるよりも、「この場面でやる」と決めると続けやすくなります。',
    tasks: [
      { title: '作業を始める前に、売上につながる行動を1つ決める', completed: true },
      { title: '家計アプリを開いて、今日の支出を確認する', completed: false },
      { title: '子どもが寝た後に、学びの動画を10分見る', completed: true },
      { title: '明日の自分を助ける段取りを1つ整える', completed: false },
    ],
  },
  {
    id: 'c',
    label: 'Cさん',
    persona: '未来に向けて学び直す会社員',
    description: '通勤や帰宅後の時間を使い、将来の選択肢を増やすパターンです。',
    tip: '「やらないこと」も一緒に決めると、優先したい行動に集中できます。',
    tasks: [
      { title: '通勤中に音声教材を10分聞く', completed: true },
      { title: '気になった学びを1行だけメモする', completed: true },
      { title: '副業・転職につながる情報を1つ調べる', completed: false },
      { title: '今月の生活費をざっくり振り返る', completed: false },
    ],
  },
] as const

export const QUADRANT2_TUTORIAL_STEPS = [
  {
    label: 'STEP 1 · 管理',
    title: 'まずは、今日取り組む行動を1つ追加',
    body: '「管理」から、未来につながる小さな行動を追加します。大きな目標ではなく、今日できる最小の一歩で大丈夫です。',
  },
  {
    label: 'STEP 2 · 今日',
    title: 'できたら「勝」スタンプを押す',
    body: '今日の画面で、取り組めた行動の「勝」をタップします。もう一度タップすれば、その日の記録を外すこともできます。',
  },
  {
    label: 'STEP 3 · 木の成長',
    title: '毎日の一勝が、木を育てる',
    body: '勝ちスタンプを重ねるほど、成長のしずくがたまり、あなたの木が少しずつ育ちます。小さな積み重ねを目で確かめましょう。',
  },
] as const

// ─── 効果音 ──────────────────────────────────────────────────

/** 「勝」を押してから、水滴が木に落ちるまでの時間（ms）。水滴音の先頭の無音（0.5秒）と、鳴り始めの遅れを合わせた長さ。 */
export const WATER_FALL_MS = 560

// 水滴音（ぽちゃん）。木へ落ちるまでの0.5秒の無音が先頭に入っている。
// 押した瞬間（タップの操作の中）で鳴らし始めるので、スマホでも止められずに、木に落ちた時に音が届く。
// 続けて押しても重ねて鳴るよう、読み込み済みの音をいくつか用意して、空いているものから使う。
const DROP_POOL_SIZE = 3
const dropPool: HTMLAudioElement[] = []

export function preloadQuadrant2Sounds() {
  while (dropPool.length < DROP_POOL_SIZE) {
    const audio = new Audio(waterPlopUrl)
    audio.preload = 'auto'
    audio.load()
    dropPool.push(audio)
  }
}

/** 水滴の音の頭に入れてある無音の長さ。押した瞬間に鳴らし始めると、水滴が木に届いた時に「ぽちゃん」と聞こえる。 */
export const WATER_SOUND_LEAD_MS = 500
const NOOP = () => {}
let dropSoundToken = 0
const dropSoundTokens = new WeakMap<HTMLAudioElement, number>()

/** 水滴の音。skipLead のときは頭の無音を飛ばしてすぐ鳴らす（水滴を見せない時）。戻り値で、この音だけを止められる。 */
export function playWaterDropSound(enabled: boolean, options: { skipLead?: boolean } = {}): () => void {
  if (!enabled) return NOOP
  preloadQuadrant2Sounds()
  const idle = dropPool.find((audio) => audio.paused || audio.ended)
  const audio = idle ?? new Audio(waterPlopUrl)
  const token = ++dropSoundToken
  dropSoundTokens.set(audio, token)
  try { audio.currentTime = options.skipLead ? (WATER_SOUND_LEAD_MS - 40) / 1000 : 0 } catch { /* まだ読み込み前 */ }
  audio.volume = 0.85
  void audio.play().catch(() => {})
  // 同じ音の部品が、あとから別の水滴に使い回されていたら止めない
  return () => {
    if (dropSoundTokens.get(audio) === token && !audio.paused) audio.pause()
  }
}

function playChime(frequencies: number[], offsetsMs: number[], options: { master: number; lastLonger?: boolean; triangleUntil?: number; durationMs: number; delayMs?: number }): () => void {
  const AudioContextCtor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioContextCtor) return NOOP
  // タップの操作の中で作り、鳴らす時刻だけを先に予約する（あとから作るとスマホでは鳴らないことがあるため）
  const context = new AudioContextCtor()
  const delay = Math.max(0, options.delayMs ?? 0) / 1000
  const now = context.currentTime + delay
  const master = context.createGain()
  master.gain.setValueAtTime(options.master, now)
  master.connect(context.destination)
  frequencies.forEach((note, index) => {
    const frequency = tune(note)
    const last = index === frequencies.length - 1
    const start = now + offsetsMs[index] / 1000
    const end = start + (options.lastLonger && last ? 0.82 : options.lastLonger ? 0.5 : 0.58)
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = options.triangleUntil !== undefined && index < options.triangleUntil ? 'triangle' : 'sine'
    oscillator.frequency.setValueAtTime(frequency, start)
    if (options.lastLonger) oscillator.frequency.exponentialRampToValueAtTime(frequency * 1.012, end)
    gain.gain.setValueAtTime(0.001, start)
    gain.gain.exponentialRampToValueAtTime(options.lastLonger && last ? 0.34 : 0.24, start + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.001, end)
    oscillator.connect(gain).connect(master)
    oscillator.start(start)
    oscillator.stop(end + 0.03)
  })
  const close = () => {
    if (context.state !== 'closed') void context.close().catch(() => {})
  }
  window.setTimeout(close, delay * 1000 + options.durationMs + 160)
  // 取り消した時や画面を離れた時は、まだ鳴っていない分も含めて止める
  return close
}

/** 今日のタスクをすべて終えた時の、三音の達成チャイム。delayMs あとに鳴る（水滴が落ちてから）。 */
export function playAllDoneChime(enabled: boolean, delayMs = 0): () => void {
  if (!enabled) return NOOP
  return playChime([1046.5, 1318.51, 1567.98], [45, 175, 305], { master: 0.1, durationMs: 1020, delayMs })
}

/** 10段階ごとのフェーズ到達時だけ鳴る、伸び上がる成長チャイム。delayMs あとに鳴る（水滴が落ちてから）。 */
export function playPhaseChime(enabled: boolean, delayMs = 0): () => void {
  if (!enabled) return NOOP
  return playChime([392, 523.25, 659.25, 783.99, 1046.5], [0, 105, 215, 340, 500], { master: 0.09, lastLonger: true, triangleUntil: 3, durationMs: 1280, delayMs })
}
