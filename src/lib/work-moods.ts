import MOODS from './work-moods.json'
import { holdPicture } from './held-picture'
import { isHandsFree } from './work-companion'
import type { WorkCompanion } from './work-companion'
import { isWebKit } from './webkit'
import { WORK_SCENES, workAct } from './work-scenes'
import type { WorkAct, WorkScene, WorkSceneId } from './work-scenes'

// 作業用画面の相棒を動かす。ふだんの動き（work-scenes.ts）のあいだに、ときどき、びっくりする・うとうとする・笑うなどの短いお話（しぐさ）を 1 つはさむ。
// 絵（mood-<場面>.png）と、どのコマをどの順番で見せるかの表（work-moods.json）は、tools/work-screen/pixel_moods.py で一緒に作る。
// しぐさの絵は、ふだんの絵の上に、いつも重ねてある。ふだんの動きが決まった区切り（gate）に来た瞬間に、2 枚の濃さ（opacity）だけを同時に入れ替え、
// 終わったら、ふだんの動きを同じ区切りから続ける。入れ替える時刻はブラウザの時計に渡しておくので、コマごとの処理はない（画面が重くても、2 枚は必ず同時に入れ替わる）。

export type WorkMood = {
  name: string
  // ふだんの動きの、何番目の区切りからはじめて、そこへもどるか（steps の番号）
  gate: number
  // おさんぽで立ち止まるしぐさ（庭も止める）
  still?: boolean
  // 夜（22 時〜5 時）に、何倍えらびやすくするか
  night?: number
  // お話とお話のあいだにはさむ、小さなしぐさ
  small?: boolean
  steps: WorkAct['steps']
}
// cells … コマの数、drawn … 絵の中身から作った番号（描き直すと変わる）
export type WorkMoods = { cells: number; drawn: string; moods: readonly WorkMood[] }
// 体のつくりごとの表：hands 手がある ／ wings 手がない竜 ／ egg 卵
const TABLE = MOODS as unknown as Partial<Record<'hands' | 'wings' | 'egg', Partial<Record<WorkSceneId, WorkMoods>>>>
const kindOf = (companion: WorkCompanion) => (companion === 'egg' ? 'egg' : isHandsFree(companion) ? 'wings' : 'hands')

export const workMoods = (scene: WorkSceneId, companion: WorkCompanion) => TABLE[kindOf(companion)]?.[scene]

// 絵は横に 16 コマずつ、上の段から並んでいる（1 コマは 64 × 44 マス）
export const MOOD_COLUMNS = 16
export const moodRows = (moods: WorkMoods) => Math.ceil(moods.cells / MOOD_COLUMNS)

// 確認用：?work=preview&moods=all で、いまの場面のしぐさを 1.5 秒おきに全部見せる（moods=doze なら、それだけをくり返す）。
// ?work=preview&scene=study で、その場面を開く。どちらも、保存はしない
export function previewWorkMoods(search: string): { scene: WorkScene | null; moods: string | null } {
  const query = new URLSearchParams(search)
  if (query.get('work') !== 'preview') return { scene: null, moods: null }
  return { scene: WORK_SCENES.find(({ id }) => id === query.get('scene')) ?? null, moods: query.get('moods') }
}

// 歩くエコーの動き。8 コマで .96 秒（地面の流れと同じ。WorkScreen.css の --step-time）
const WALK: WorkAct = { cells: 8, steps: Array.from({ length: 8 }, (_, cell) => [cell, 120] as const) }

// はじめのしぐさは、場面が見えてから 5〜9 秒後。そのあとは、13〜26 秒おき
const FIRST_MS = [5000, 9000] as const
const PAUSE_MS = [13000, 26000] as const
// 小さなしぐさと、前後のお話のあいだは、少なくともこれだけあける
const APART_MS = 5000
// 確認用の間
const PREVIEW_PAUSE_MS = 1500
// 絵を読むのは、場面が見えきってから
const LOAD_AFTER_MS = 1600
// 入れ替えは、この少し前にブラウザに頼んでおく。そのあいだ、はじめのコマを、見えないほどうすく出しておく（先に描いておけるように。まったく見えない絵は、ブラウザが描かずにおくので、はじまりが少しおくれる）
const LEAD_MS = 500
// 入れ替わって、ふだんの絵が確かに見えなくなるまで
const SETTLE_MS = 80
// 絵が変わる時刻と、画面を描く時刻は、ぴったり重なることが多い。端数のせいで 1 コマだけ違う絵が見えないように、順番を決めておく：
// しぐさがはじまる → 1 ミリ秒 → ふだんの絵が次のコマへ進む（もう見えない）。終わるときは、ふだんの絵が進んでから 1 ミリ秒後に、しぐさが消える
const EDGE_MS = 1
// ステージの床の光の 1 周（ふだんの動きの拍も、これに合っている）
const BEAT_MS = 1240
// 宝箱をもらって、笑顔で跳ねている長さ（WorkScreen.css の ws-joy の 3 周）と、そのあと、ふだんの動きのどの区切りにもどるか（手がある・手がない）
const JOY_MS = 4380
const AFTER_JOY: Partial<Record<WorkSceneId, readonly [number, number]>> = { muscle: [9, 13], training: [3, 0], study: [39, 39] }

const clock = () => Number(document.timeline.currentTime)
const random = (from: number, to: number) => from + Math.random() * (to - from)
const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]
const lengthOf = (steps: WorkAct['steps']) => steps.reduce((sum, [, ms]) => sum + ms, 0)

// コマを順に見せる動き。コマとコマのあいだの絵は出さない
function flip(steps: WorkAct['steps'], length: number, look: (cell: number) => Keyframe): Keyframe[] {
  let passed = 0
  const frames = steps.map(([cell, ms]) => {
    const frame = { ...look(cell), offset: passed / length, easing: 'steps(1, end)' }
    passed += ms
    return frame
  })
  return [...frames, { ...frames[frames.length - 1], offset: 1 }]
}

// 歩いているときのまばたき。時計のようにならないように、間をばらばらにした 1 分ほどの並びを作って、くり返す（ときどき、続けて 2 回）
function blinks() {
  const steps: [number, number][] = []
  while (lengthOf(steps) < 60000) {
    steps.push([0, random(2200, 6800)], [1, random(130, 170)])
    if (Math.random() < 0.25) steps.push([0, 130], [1, 140])
  }
  return steps
}

// しぐさの山札（場面ごと）。全部を見せ終わるまで、切った順に引く。同じお話は続けない（場面を変えて戻っても、続きから）
const decks = new Map<string, { cards: string[]; last: string }>()
function draw(key: string, tales: readonly WorkMood[]) {
  const deck = decks.get(key) ?? { cards: [], last: '' }
  decks.set(key, deck)
  const fits = (name: string) => name !== deck.last || tales.length === 1
  if (!deck.cards.some(fits)) {
    const hour = new Date().getHours()
    const isNight = hour >= 22 || hour < 5
    deck.cards = tales.flatMap(({ name, night = 1 }) => Array.from({ length: isNight ? night : 1 }, () => ({ name, order: Math.random() })))
      .sort((a, b) => a.order - b.order).map(({ name }) => name)
  }
  const name = deck.cards.find(fits)
  const taken = () => {
    deck.last = name ?? ''
    deck.cards = deck.cards.filter((_, index) => index !== deck.cards.indexOf(deck.last))
  }
  return { tale: tales.find((item) => item.name === name) ?? tales[0], taken }
}

// しぐさの絵は、1 マスが 1 ピクセル。Safari は、動かす絵を引きのばすと、いつもなめらかにしてしまう（image-rendering が効かず、顔がぼける）ので、
// 先に 1 回だけ、ふだんの絵と同じ 1 マス 4 ピクセルに大きくしておく
const SHEET_WIDTH = MOOD_COLUMNS * 64 * 4
const sheets = new Map<string, Promise<string>>()
function moodSheet(src: string): Promise<string> {
  const kept = sheets.get(src)
  if (kept) return kept
  const sheet = holdPicture(src, 'low').then(({ url, image }) => {
    const scale = Math.round(SHEET_WIDTH / image.naturalWidth)
    if (!isWebKit() || scale <= 1) return url
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')
    if (!context) return url
    canvas.width = image.naturalWidth * scale
    canvas.height = image.naturalHeight * scale
    context.imageSmoothingEnabled = false
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return new Promise<string>((done) => canvas.toBlob((blob) => {
      canvas.width = canvas.height = 0
      done(blob ? URL.createObjectURL(blob) : url)
    }))
  })
  sheets.set(src, sheet)
  sheet.catch(() => { sheets.delete(src) })
  return sheet
}

export type WorkMotion = {
  // 場面が見えているか。見えはじめてから、しぐさの時間を数える。見えなくなったら、とちゅうのしぐさもやめる
  show: (shown: boolean) => void
  // 新しい言葉が出るとき：こちらを見るしぐさ（peek）があれば、顔を上げた瞬間に話す。なければ、すぐに話す
  look: (say: () => void) => void
  // 宝箱をもらったとき：笑顔で跳ねる
  joy: () => void
  stop: () => void
}

type Moment = { at: number; step: number }

export function playWorkMotion({ scene, companion, day, film, src, preview, lineAt }: {
  scene: WorkScene
  companion: WorkCompanion
  // ふだんの絵を入れた箱と、しぐさの絵（なければ、しぐさは出さない）
  day: HTMLElement
  film: HTMLImageElement | null
  src: string
  // 確認用：'all' か、しぐさの名前
  preview: string | null
  // 次の言葉が出る時刻
  lineAt: () => number
}): WorkMotion {
  const screen = day.closest<HTMLElement>('.work-screen') ?? day
  const handsFree = isHandsFree(companion)
  const act = workAct(scene, handsFree) ?? WALK
  const stage = scene.place === 'stage'

  // ふだんの動き
  const starts: number[] = []
  const total = act.steps.reduce((passed, [, ms]) => {
    starts.push(passed)
    return passed + ms
  }, 0)
  const loops = Array.from(day.querySelectorAll('img'), (image) => (
    image.animate(flip(act.steps, total, (cell) => ({ transform: `translate3d(${(-100 * cell) / act.cells}%, 0, 0)` })), { duration: total, iterations: Infinity })
  ))
  const eyes = blinks()
  const blink = day.querySelector('.is-blink')?.animate(flip(eyes, lengthOf(eyes), (opacity) => ({ opacity })), { duration: lengthOf(eyes), iterations: Infinity })
  let begin = 0
  // at に step 番目の区切りがはじまるように、ふだんの動きをずらす
  const align = (step: number, at: number) => {
    begin = at - starts[step]
    begin -= Math.ceil((begin - clock()) / total) * total
    for (const loop of loops) loop.startTime = begin - EDGE_MS
  }
  align(0, clock())
  // ステージの光も、ふだんの動きと同じ拍ではじめる
  if (stage) for (const light of screen.querySelectorAll('.ws-stage-eq i, .ws-stage-floor, .ws-stage-beam')) for (const beat of light.getAnimations()) beat.startTime = begin
  const nextAt = (step: number, from: number) => begin + starts[step] + Math.ceil((from - begin - starts[step]) / total) * total

  // しぐさ
  const table = film ? workMoods(scene.id, companion) : undefined
  const moods = table?.moods.filter(({ gate }) => gate < act.steps.length) ?? []
  const tales = moods.filter(({ small }) => !small)
  const smalls = moods.filter(({ small }) => small)
  const peek = moods.find(({ name }) => name === 'peek')
  const asked = preview === 'all' ? moods : moods.filter(({ name }) => name === preview)
  const rows = table ? moodRows(table) : 1
  const place = (cell: number) => `translate3d(${(-100 * (cell % MOOD_COLUMNS)) / MOOD_COLUMNS}%, ${(-100 * Math.floor(cell / MOOD_COLUMNS)) / rows}%, 0)`
  const key = `${kindOf(companion)}-${scene.id}`
  // はじめられる区切り（小さなしぐさは、gate と同じ絵の区切りなら、どこからでも）
  const gates = (mood: WorkMood) => act.steps.flatMap(([cell], step) => (step === mood.gate || (mood.small && cell === act.steps[mood.gate][0]) ? step : []))
  const soonest = (mood: WorkMood, from: number): Moment => gates(mood).map((step) => ({ at: nextAt(step, from), step })).reduce((a, b) => (b.at < a.at ? b : a))
  // from〜to のうちの、どこか（1 つもなければ、そのあとのいちばん早いところ）
  const someday = (mood: WorkMood, from: number, to: number): Moment => {
    const fits = gates(mood).flatMap((step) => {
      const first = nextAt(step, from)
      return Array.from({ length: Math.max(0, Math.floor((to - first) / total) + 1) }, (_, turn) => ({ at: first + turn * total, step }))
    })
    return fits.length ? pick(fits) : soonest(mood, from)
  }

  let shown = false
  let awake = false // 場面が見えていて、ページも前にある
  let ready = false // 絵の用意ができた
  let loading = false
  let busy = false // しぐさか、宝箱のお祝いのとちゅう
  let first = true
  let between = false // 次のお話の前に、小さなしぐさをはさむ
  let opened = 0
  let lastEnd = 0 // いちばん最後のしぐさが終わった時刻
  let taleEnd = 0 // いちばん最後のお話（小さくないもの）が終わった時刻
  let turn = 0
  let motions: Animation[] = []
  let words: (() => void) | undefined // 顔を上げたときに話す言葉

  // タイマーは、いつも 1 つだけ
  let timer = 0
  const later = (at: number, run: () => void) => {
    window.clearTimeout(timer)
    timer = window.setTimeout(run, at - clock())
  }
  const speak = () => {
    const say = words
    words = undefined
    say?.()
  }
  // とちゅうでやめて、ふだんの絵にもどす
  const drop = () => {
    window.clearTimeout(timer)
    for (const motion of motions) motion.cancel()
    motions = []
    film?.style.removeProperty('opacity')
    busy = false
    delete screen.dataset.halt
    delete screen.dataset.joy
    delete film?.dataset.mood
    speak()
  }

  const cue = (mood: WorkMood, { at, step }: Moment, taken?: () => void): void => later(at - LEAD_MS, () => {
    const now = clock()
    if (!film) return
    // 画面が重くて間に合わなかったら、次の区切りで
    if (now > at - SETTLE_MS) {
      cue(mood, soonest(mood, now + LEAD_MS), taken)
      return
    }
    // ステージでは、床の光の拍がずれないように、長さを拍にそろえる（最後のコマを長く見せる）
    const end = at + (stage ? Math.ceil(lengthOf(mood.steps) / BEAT_MS) * BEAT_MS : lengthOf(mood.steps))
    const start = at - 2 * EDGE_MS
    const length = end - start
    busy = true
    taken?.()
    film.style.transform = place(mood.steps[0][0])
    film.style.opacity = '.001'
    motions = [
      film.animate(flip(mood.steps, length, (cell) => ({ opacity: 1, transform: place(cell) })), length),
      day.animate(flip([[0, length]], length, (opacity) => ({ opacity })), length),
    ]
    for (const motion of motions) motion.startTime = start
    later(at + SETTLE_MS, () => {
      // 見えないあいだに、ふだんの動きを、終わった瞬間に同じ区切りから続くように合わせる
      if (clock() < end - SETTLE_MS) align(step, end)
      if (mood.still) screen.dataset.halt = ''
      film.dataset.mood = mood.name
      if (mood === peek) speak()
      later(end, () => {
        busy = false
        film.style.removeProperty('opacity')
        delete screen.dataset.halt
        delete film.dataset.mood
        rest(end, mood.small)
      })
    })
  })

  const rest = (end: number, small?: boolean) => {
    lastEnd = end
    first = false
    between = !small && Math.random() < 0.5
    if (!small) taleEnd = end
    if (words && peek) cue(peek, soonest(peek, end + PREVIEW_PAUSE_MS))
    else plan()
  }

  // 次のしぐさと、その時刻を決める
  const plan = () => {
    if (!awake || busy || !film || !moods.length) return
    if (!ready) {
      load(film)
      return
    }
    const soon = clock() + LEAD_MS
    if (asked.length) {
      const mood = asked[turn % asked.length]
      const at = Math.max(lastEnd + PREVIEW_PAUSE_MS, soon)
      const taken = () => { turn += 1 }
      // ふだんの動きが長いときは、とちゅうを飛ばして、間をそろえる
      if (total > PREVIEW_PAUSE_MS) {
        later(at - PREVIEW_PAUSE_MS / 2, () => {
          align(mood.gate, at)
          cue(mood, { at, step: mood.gate }, taken)
        })
      } else cue(mood, soonest(mood, at - total / 2), taken)
      return
    }
    const latest = taleEnd + PAUSE_MS[1]
    if (between && smalls.length) {
      const mood = pick(smalls)
      const last = latest - APART_MS - total - lengthOf(mood.steps)
      const moment = someday(mood, Math.max(lastEnd + APART_MS, soon), last)
      // もうすぐ次の言葉が出るなら、そのときに顔を上げるので、はさまない
      if (moment.at <= last && lineAt() > latest) {
        cue(mood, moment)
        return
      }
    }
    if (!tales.length) return
    const { tale, taken } = draw(key, tales)
    const [from, to] = first ? FIRST_MS.map((ms) => opened + ms) : [Math.max(taleEnd + PAUSE_MS[0], lastEnd + APART_MS), latest]
    cue(tale, someday(tale, Math.max(from, soon), to), taken)
  }

  const load = (image: HTMLImageElement) => {
    if (loading) return
    loading = true
    moodSheet(src).then(async (url) => {
      // この絵は、まだ一度も見えていない（見えている絵の URL は、差し替えない）
      image.src = url
      // 読めてはいるのに、先に描いておくことだけ断られたときは、そのまま使う
      await image.decode().catch((error) => { if (!image.complete || !image.naturalWidth) throw error })
      // 絵と表のコマの数が合わないとき（新しい版に入れ替わるとちゅうなど）は、しぐさを出さず、ふだんの動きを続ける
      if (image.naturalHeight * MOOD_COLUMNS * 64 !== image.naturalWidth * rows * 44) throw new Error('しぐさの絵と表が合わない')
    }).then(() => {
      ready = true
      plan()
    }, () => { loading = false })
  }

  const wake = () => {
    if (awake === (shown && !document.hidden)) return
    awake = !awake
    drop()
    if (!awake) return
    opened = clock()
    lastEnd = taleEnd = opened + LOAD_AFTER_MS
    first = true
    // 読書と勉強は 1 周が長い。はじめのしぐさがちょうどよいころに来るように、見えはじめるところを選ぶ
    if (tales.length && !asked.length && total > FIRST_MS[1] - FIRST_MS[0]) align(draw(key, tales).tale.gate, opened + random(...FIRST_MS))
    later(opened + LOAD_AFTER_MS, plan)
  }
  document.addEventListener('visibilitychange', wake)

  return {
    show(next) {
      shown = next
      wake()
    },
    look(say) {
      wake()
      if (awake && !ready) plan()
      if (!awake || !ready || !peek || asked.length || 'joy' in screen.dataset) {
        say()
        return
      }
      speak()
      words = say
      if (!busy) cue(peek, soonest(peek, clock() + LEAD_MS))
    },
    joy() {
      wake()
      if (!awake) return
      drop()
      busy = true
      const step = AFTER_JOY[scene.id]?.[handsFree ? 1 : 0] ?? 0
      // ステージでは、床の光の拍がずれないように、ふだんの動きがその区切りへ来るまで跳ねる
      const end = stage ? nextAt(step, clock() + JOY_MS) : clock() + JOY_MS
      align(step, end)
      screen.dataset.joy = ''
      later(end, () => {
        busy = false
        delete screen.dataset.joy
        rest(end)
      })
    },
    stop() {
      shown = false
      wake()
      document.removeEventListener('visibilitychange', wake)
      for (const loop of [...loops, blink]) loop?.cancel()
    },
  }
}
