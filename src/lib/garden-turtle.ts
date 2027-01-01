import { companionStand, SANCTUARY_ART_SIZE, sanctuaryArtRect, sanctuaryHeight } from './sanctuary-cover'

// 庭を1年かけて横切る亀の、「今日はどこにいるか」。
// 入会した日に庭の左はしにいて、1年の記念日にちょうど右はしへ着く。次の日に向きを変え、2年目は左はしへ帰る（3年目はまた右へ）。
// 1日に1歩だけ進み、1歩の長さは毎日同じ（画面の px ではなく、庭の芝生の上での長さが同じ。遠くを歩く日は、見た目の1歩が少し短い）。
// ここは日付と画面の大きさから位置を出すだけ。画面を見ているあいだに動かさない決まりは、呼ぶ側で守る。

/** 亀の長さ（m）。頭の先からしっぽの先まで */
export const TURTLE_LENGTH = 0.24
// 手前の足と、足もとの芝が、足もとのまん中より下に見える分（m）。「＋」や画面の下端に、足がかくれないようにあける
const TURTLE_FRONT = 0.035
// 足もとのまん中から、こうらのてっぺんまで（m）
const TURTLE_TOP = 0.083

export type TurtleDay = {
  /** 何年目か（1 から） */
  year: number
  /** その年に歩いた日数（0 … 入会した日、days … 着いた日） */
  day: number
  /** その年の日数（記念日から次の記念日まで。365 か 366） */
  days: number
  /** 入会してから歩いた歩数。足の出し方を1歩ごとに変えるときに使う */
  steps: number
  /** 庭のどこにいるか（0 … 左はし、1 … 右はし） */
  progress: number
  /** 頭の向き。着いた日は、歩いてきた向きのまま */
  direction: 'right' | 'left'
}

const DAY = 86_400_000

// 入会した日（YYYY-MM-DD）から months か月目の記念日。日付だけを UTC に置きかえて数えるので、夏時間で1日が23時間や25時間になる国でも、ずれない。
// 決め方は gardenMonth()（anniversary.ts）と同じ：その日がない月は、月の最後の日（1月31日 → 2月28日、2月29日 → 平年は2月28日）
function anniversary(joined: string | null, months: number): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(joined ?? '')
  if (!match) return null
  const [year, month, date] = match.slice(1).map(Number)
  if (month < 1 || month > 12 || date < 1) return null
  const lastDate = new Date(Date.UTC(year, month + months, 0)).getUTCDate()
  return Date.UTC(year, month - 1 + months, Math.min(date, lastDate))
}

/** 入会した日（YYYY-MM-DD）から見た、today の亀。入会日が分からないとき・まだ来ていないときは null */
export function turtleDay(joined: string | null, today: Date): TurtleDay | null {
  const start = anniversary(joined, 0)
  const date = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
  // 入会日は日本の日付。時差のある国では、入会した日がまだ「あした」のことがあるので、前の日も「入会した日」として数える
  if (start === null || !(date >= start - DAY)) return null
  const now = Math.max(start, date)
  // 記念日の当日は「着いた日」で、まだ前の年のうち。次の日に向きを変えて、新しい年の1歩目を踏みだす
  let year = Math.max(1, today.getFullYear() - new Date(start).getUTCFullYear())
  if (now > anniversary(joined, year * 12)!) year += 1
  const from = anniversary(joined, (year - 1) * 12)!
  const day = Math.round((now - from) / DAY)
  const days = Math.round((anniversary(joined, year * 12)! - from) / DAY)
  const right = year % 2 === 1
  return { year, day, days, steps: Math.round((now - start) / DAY), progress: right ? day / days : 1 - day / days, direction: right ? 'right' : 'left' }
}

/** 入会から steps 日目の亀。管理者が「庭の亀（テスト用）」で選んだ日を見るとき */
export function turtleOnStep(joined: string | null, steps: number): TurtleDay | null {
  const start = anniversary(joined, 0)
  if (start === null) return null
  const that = new Date(start + steps * DAY)
  return turtleDay(joined, new Date(that.getUTCFullYear(), that.getUTCMonth(), that.getUTCDate(), 12))
}

/** 入会から months か月目の記念日の亀。管理者が「庭のアニバーサリー（テスト用）」で選んだ月に、亀もその日の場所へ置くとき */
export function turtleOnMonth(joined: string | null, months: number): TurtleDay | null {
  const date = anniversary(joined, months)
  if (date === null) return null
  const that = new Date(date)
  return turtleDay(joined, new Date(that.getUTCFullYear(), that.getUTCMonth(), that.getUTCDate(), 12))
}

export type TurtleSpot = {
  /** 亀の足もとのまん中（庭の左上から数えた CSS の px） */
  x: number
  y: number
  /** そこでの 1m の長さ（CSS の px）。奥にいるほど短い */
  metre: number
  /** 同じ場所の、庭の絵（1024×1536）での位置。日なた・日かげを調べるときに使う */
  artX: number
  artY: number
  /** 相棒の足もとより奥にいるとき true（相棒の後ろに描く） */
  behind: boolean
}

// 庭の絵のカメラ（tools/anniversary-garden/kit.py と同じ）：地平線 y=700、目の高さ 2.3m、焦点距離 720px
const HORIZON = 700
const EYE = 2.3
const FOCAL = 720
const metreAt = (y: number) => (y - HORIZON) / EYE
// 手前の足まで入れて、絵の y=line より上に収まる足もとの高さ
const standAbove = (line: number) => (line + HORIZON * TURTLE_FRONT / EYE) / (1 + TURTLE_FRONT / EYE)

type Point = readonly [x: number, y: number]

// 亀の足もとを、これより手前（下）に置かない線（庭の絵の座標）。左右の植え込みの葉・花・岩が、亀より手前にあるため。
const LEFT_EDGE: readonly Point[] = [[62, 1186], [120, 1256], [195, 1278], [250, 1290], [300, 1330], [340, 1410], [410, 1536]]
const RIGHT_EDGE: readonly Point[] = [[700, 1536], [760, 1430], [790, 1400], [830, 1335], [890, 1322], [925, 1262], [950, 1226]]
// 芝生のいちばん奥（これより奥は、飛び石と池）
const LAWN_BACK = 1095
// パソコンなど横長の画面での、左右のはしの高さ（芝生の空いたところ。右は、木の根もとの岩より手前）
const LEFT_Y = 1172
const RIGHT_Y = 1184
// 右はしの岩と木の根。画面の下が切れて、その手前を通れないときは、その左で止まる（絵の x と、そこを通るのに要る足もとの y）。
// 根は奥ほど右へよっているので、いちばん奥を歩く低い窓では、ROOT_BACK まで行ける（1年の記念日に、ケーキの台と根のあいだに着く）
const ROCK = { x: 876, y: 1180 }
const ROOT = { x: 798, y: 1163 }
const ROOT_BACK = { x: 870, y: 1104 }
// 縦長の画面では、相棒の足もと（y=1240）と「＋」のあいだの、このあたりを通る
const MIDDLE_Y = 1325
// 最初のドラゴンと卵は大きくて、前足・しっぽ・底が、このあたりまで来る。その手前（下）を通るときの高さ
const LARGE_FRONT = 1366
const LARGE_MIDDLE_Y = 1372
// 坂のゆるさ：高さが 1 変わるあいだに、横へ進む長さ。「＋」の上をこえるときと、最初のドラゴンや卵の手前へまわるとき
const SLOPE = 3.4
const SLOPE_FRONT = 0.5

const lineAt = (points: readonly Point[], x: number) => {
  if (x <= points[0][0]) return points[0][1]
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1]
    const [x1, y1] = points[i]
    if (x <= x1) return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
  }
  return points[points.length - 1][1]
}

type Path = {
  /** 左はしと右はしでの、足もとの x（庭の絵の座標） */
  from: number
  to: number
  /** 横の位置（絵の x）ごとの、足もとの高さ（絵の y） */
  heightAt: (x: number) => number
  /** 相棒の足もと（絵の y） */
  companionY: number
}

/** その画面での道。seen は、庭のうち窓に見えている高さ（CSS の px） */
function pathFor(width: number, height: number, largeCompanion: boolean, seen: number): Path {
  const { scale, left, top } = sanctuaryArtRect(width, height)
  const stand = companionStand(width, height)
  const large = largeCompanion && !stand.side // 横向きのスマートフォンでは、どの相棒も「＋」の横か上に収まっている
  const px = 1 / scale // CSS の 1px が、庭の絵で何画素か
  const artY = (y: number) => (y - top) * px // 庭の上から y px のところの、絵での高さ
  const seenLeft = -left * px
  const seenRight = seenLeft + width * px
  const half = (y: number) => metreAt(y) * TURTLE_LENGTH / 2
  const ground = Math.max(LAWN_BACK, standAbove(artY(seen - 2))) // 窓の下端に、足がかくれない高さ

  // いつもの道のまん中：「＋」のすぐ上。相棒の足もとは「＋」より上にあるので（companionStand）、そのあいだを通ることになる。
  // 「＋」の大きさは App.css の .habitat-place-launcher。ついている印（数字・光）は、丸の外へ 6px はみ出す。
  const plus = height <= 599 ? { size: 50, bottom: 12 } : width <= 699 ? { size: 56, bottom: 22 } : { size: 62, bottom: 28 }
  const between = standAbove(artY(height - plus.bottom - plus.size - 7))
  const usualY = Math.min(MIDDLE_Y, between, ground)

  // 最初のドラゴンと卵のときは、その手前を通れる画面だけ、手前へまわる：「＋」の上にすきまがあるか、「＋」の下に亀がまるごと入るか。
  // どちらもなければ、いつもの道のまま、後ろを通る（かくれているあいだも歩いている。体の上に立っているようには見せない）
  const under = ground - metreAt(ground) * TURTLE_TOP > artY(height - plus.bottom - 3)
  const frontY = !large ? null : between >= LARGE_FRONT ? Math.min(LARGE_MIDDLE_Y, between) : under ? ground : null

  let leftX = 0
  let leftY = Math.min(LEFT_Y, ground)
  let rightX = 0
  let rightY = Math.min(RIGHT_Y, ground)
  // 窓の右下のチャットのボタン（public/meguru/floating-chat.css）に重なる高さなら、その左で止まる
  const chat = 18 + (width <= 640 ? 54 : 58) + 6
  const aboveChat = standAbove(artY(seen - chat))
  // はしの高さは横の位置で、横の位置は亀の大きさ（＝高さ）で決まるので、くり返して合わせる。
  // はしは、相棒が何でも同じところ（卵がかえって道が変わった日に、亀がずれて見えないように）
  const sideLeft = Math.min(Math.max(LEFT_Y, usualY), ground)
  const sideRight = stand.side ? ground : Math.min(Math.max(RIGHT_Y, usualY), ground) // 横向きのスマートフォンでは、「＋」の右に立つ相棒の手前を通る
  for (let i = 0; i < 4; i++) {
    leftX = seenLeft + 5 * px + half(leftY)
    leftY = Math.min(lineAt(LEFT_EDGE, leftX), sideLeft)
    rightX = seenRight - 5 * px - half(rightY)
    rightY = Math.min(lineAt(RIGHT_EDGE, rightX), sideRight)
    if (rightY > aboveChat) rightX = seenRight - chat * px - half(rightY)
  }
  if (rightY < ROCK.y) rightX = Math.min(rightX, ROCK.x - half(rightY))
  if (rightY < ROOT.y) rightX = Math.min(rightX, (rightY < ROOT_BACK.y ? ROOT_BACK.x : ROOT.x) - half(rightY))

  const middleX = SANCTUARY_ART_SIZE.width / 2
  const plusHalf = (plus.size / 2 + 7) * px + half(usualY)
  const chatX = rightY > aboveChat ? Infinity : seenRight - chat * px - half(aboveChat)
  // どこも、できるだけ手前（下）を歩く。ただし、次のどの線よりも手前へは出ない
  const heightAt = (x: number) => {
    const edge = Math.min(lineAt(LEFT_EDGE, x), lineAt(RIGHT_EDGE, x), aboveChat + Math.max(0, chatX - x) / SLOPE_FRONT)
    // 手前へまわる道：左はしから下りて、まん中の高さを歩き、右はしへ上る
    if (frontY !== null) return Math.min(edge, frontY, leftY + (x - leftX) / SLOPE_FRONT, rightY + (rightX - x) / SLOPE_FRONT)
    // いつもの道：「＋」をよけるのは、その前後のゆるい坂だけ。横長の画面では、ほかは芝生の手前側を歩く
    // （記念日の花や贈り物（y=1168 まで）の手前を通るため。低い窓では、見えている芝生が足りず、花のあいだを通る）
    return Math.min(edge, x < middleX ? sideLeft : sideRight, usualY + Math.max(0, Math.abs(x - middleX) - plusHalf) / (stand.side && x > middleX ? SLOPE_FRONT : SLOPE))
  }
  // 相棒の下のはしは、縦長の画面では庭の絵の決まった高さ、低い画面では庭の下端から決まった高さ（Sanctuary.tsx）
  const companionY = large ? Math.min(LARGE_FRONT, artY(height - 16)) : artY(stand.feetY - 4)
  return { from: leftX, to: rightX, heightAt, companionY }
}

type Walk = { steps: { x: number; y: number; length: number }[]; companionY: number }
const STEPS = 800
let last: { key: string; walk: Walk } | null = null

/** その画面での道を細かく分け、芝生の上での道のり（m）を足していく */
function walkFor(width: number, height: number, largeCompanion: boolean, seen: number): Walk {
  const key = `${width}x${height}/${seen}${largeCompanion ? ' large' : ''}`
  if (last?.key === key) return last.walk
  const { from, to, heightAt, companionY } = pathFor(width, height, largeCompanion, seen)
  let length = 0
  let before: Point | null = null
  const steps = Array.from({ length: STEPS + 1 }, (_, i) => {
    const x = from + (to - from) * i / STEPS
    const y = heightAt(x)
    const depth = FOCAL / metreAt(y)
    const here: Point = [(x - SANCTUARY_ART_SIZE.width / 2) / metreAt(y), depth]
    if (before) length += Math.hypot(here[0] - before[0], here[1] - before[1])
    before = here
    return { x, y, length }
  })
  const walk = { steps, companionY }
  last = { key, walk }
  return walk
}

/**
 * 庭の絵を敷いた大きさ（CSS の px）と進みぐあい（0〜1）から、亀の足もとの位置を出す。大きさがまだ分からないときは null。
 * largeCompanion … 庭にいるのが最初のドラゴンか卵のとき true（手前の芝生を通れる画面では、まん中だけ、手前へまわる）
 * windowHeight … 窓の高さ。庭より低い窓（パソコンの低い窓）でも、スクロールせずに見えるところを歩くため
 */
export function turtleSpot(width: number, height: number, progress: number, largeCompanion = false, windowHeight = height): TurtleSpot | null {
  if (!(width > 0 && height > 0)) return null
  // パソコンの低い窓では、庭の高さが窓より高い。
  // ズームの場面は窓の大きさに絵を敷くので、庭での場所を出してから、絵の上の同じところに置く
  const wide = width >= 960
  const garden = sanctuaryHeight(width, height)
  const { steps, companionY } = walkFor(width, garden, largeCompanion, wide ? Math.min(garden, windowHeight) : garden)
  const goal = steps[STEPS].length * Math.min(1, Math.max(0, progress))
  let low = 0
  let high = STEPS
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if (steps[middle].length <= goal) low = middle
    else high = middle
  }
  const a = steps[low]
  const b = steps[high]
  const t = (goal - a.length) / (b.length - a.length)
  const artX = a.x + (b.x - a.x) * t
  const artY = a.y + (b.y - a.y) * t
  const { scale, left, top } = sanctuaryArtRect(width, height)
  return { x: left + artX * scale, y: top + artY * scale, metre: metreAt(artY) * scale, artX, artY, behind: artY < companionY }
}
