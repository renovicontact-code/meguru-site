import { moonAt, sunTimes } from './sky-almanac'

// 作業用画面の空：1 日を 15 の時間帯に分け、隣り合う 2 つの絵を重ねて、時刻に合わせて少しずつ入れ替える。
// 日の出・日の入りは季節で変わり、月は今夜の本物の月と同じ形で、同じころに昇って沈む（sky-almanac.ts。2026-12-31 の依頼）。
// 絵は tools/work-screen/pixel_garden.py の TONES（名前はそろえる）。top は空のいちばん上の色、floor は草地のいちばん下の色

export type SkyTone = {
  name: string
  // この色になりきる時刻（0〜24 時）。日の出 5.6 時・日の入り 18.2 時の日（春と秋のころ）で書いてある
  at: number
  top: string
  floor: string
  // 星の見え方（0〜1）
  stars: number
  cloud: boolean
}

export const SKY_TONES: SkyTone[] = [
  { name: 'midnight', at: 0, top: '#060c22', floor: '#0c1e2d', stars: 1, cloud: false },
  { name: 'latenight', at: 3.25, top: '#080f28', floor: '#0d2030', stars: 1, cloud: false },
  // 早朝
  { name: 'predawn', at: 4.5, top: '#111b42', floor: '#112736', stars: 0.55, cloud: true },
  { name: 'dawn', at: 5.25, top: '#2f4480', floor: '#1c3435', stars: 0.12, cloud: true },
  { name: 'sunrise', at: 6, top: '#5b86c4', floor: '#2f4d30', stars: 0, cloud: true },
  // 朝
  { name: 'morning', at: 7.25, top: '#5fa6e2', floor: '#2d5c36', stars: 0, cloud: true },
  { name: 'forenoon', at: 9.5, top: '#3f93e0', floor: '#2c5f3c', stars: 0, cloud: true },
  // 昼
  { name: 'noon', at: 12, top: '#2482dc', floor: '#285c38', stars: 0, cloud: true },
  { name: 'afternoon', at: 14.5, top: '#3b8ad6', floor: '#2a5b34', stars: 0, cloud: true },
  // 夕方
  { name: 'goldenhour', at: 16.25, top: '#5b8fc6', floor: '#33562b', stars: 0, cloud: true },
  { name: 'sunset', at: 17.25, top: '#4b5f9f', floor: '#314023', stars: 0, cloud: true },
  { name: 'afterglow', at: 18, top: '#2c3670', floor: '#202c2d', stars: 0.15, cloud: true },
  { name: 'dusk', at: 18.75, top: '#141d4a', floor: '#122635', stars: 0.6, cloud: true },
  // 夜
  { name: 'night', at: 20, top: '#0a1330', floor: '#0f2538', stars: 1, cloud: false },
  { name: 'deepnight', at: 22, top: '#09112c', floor: '#0e2234', stars: 1, cloud: false },
]

const DAY = 24
// SKY_TONES の時刻を決めたときの、日の出・日の入り・南中
const SUN = { rise: 5.6, noon: 12, set: 18.2 }

// いまの時刻を、SKY_TONES の時刻に読みかえる：今日の日の出・南中・日の入りが、SUN の時刻にあたるように伸び縮みさせる。
// 冬は夕方が早く来て夜が長く、夏はその逆になる
function toneHours(now: Date) {
  const hours = now.getHours() + now.getMinutes() / 60
  const { rise, noon, set } = sunTimes(now)
  const points = [[0, 0], [rise, SUN.rise], [noon, SUN.noon], [set, SUN.set], [DAY, DAY]]
  const next = Math.max(1, points.findIndex(([at]) => at > hours))
  const [[from, fromTone], [to, toTone]] = [points[next - 1], points[next]]
  return fromTone + ((hours - from) / (to - from)) * (toTone - fromTone)
}

const channel = (color: string, index: number) => parseInt(color.slice(1 + index * 2, 3 + index * 2), 16)
export const mixColor = (a: string, b: string, t: number) =>
  `rgb(${[0, 1, 2].map((index) => Math.round(channel(a, index) + (channel(b, index) - channel(a, index)) * t)).join(', ')})`

// 空を横切るもの。左の山から昇って、右の山へ沈む（t は昇ってから沈むまでの 0〜1。x は画面の幅に対する割合、lift は 0〜1）。
// 真ん中には時計があるので、左右の空をゆっくり、時計のうしろを早めに通る
const crossing = (t: number) => ({ x: 0.06 + (t - 0.8 * Math.sin(2 * Math.PI * t) / (2 * Math.PI)) * 0.88, lift: Math.sin(Math.PI * t) })

// 部屋の場面で、明かりをつけた夜の絵をどれだけ重ねるか（0〜1）。日の入りの前後にともり、日の出の前後に消える
export function lampAt(now: Date) {
  const hours = toneHours(now)
  return hours < 12 ? Math.min(1, Math.max(0, (7 - hours) / 2)) : Math.min(1, Math.max(0, (hours - 16.5) / 2))
}

export function skyAt(now: Date) {
  const hours = toneHours(now)
  let index = SKY_TONES.length - 1
  while (SKY_TONES[index].at > hours) index -= 1
  const from = SKY_TONES[index]
  const to = SKY_TONES[(index + 1) % SKY_TONES.length]
  const length = (to.at - from.at + DAY) % DAY
  const mix = (hours - from.at) / length
  const sun = (hours - SUN.rise) / (SUN.set - SUN.rise)
  const moon = moonAt(now)
  const stars = from.stars + (to.stars - from.stars) * mix
  return {
    from,
    to,
    mix,
    top: mixColor(from.top, to.top, mix),
    floor: mixColor(from.floor, to.floor, mix),
    stars,
    sun: sun >= 0 && sun <= 1 ? crossing(sun) : null,
    // 明るいうちに出ている月は、うっすら白く見える
    moon: moon.passed === null ? null : { ...crossing(moon.passed), frame: moon.frame, light: 0.42 + 0.58 * Math.min(1, stars / 0.55) },
  }
}
