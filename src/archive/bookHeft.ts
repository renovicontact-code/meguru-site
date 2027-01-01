// 学びの書の、厚みと重さ。学びのページが 1 枚増えるたびに、本は少しだけ厚く、少しだけ重くなる。
// 立体の本（book3d）・面を組み立てた軽い本と手ごたえ（BookTurntable）・音（lib/sound）・変身の光（EchoToBook）が、同じ数字を使う。
// book3d は別のファイルにまとめるので、ここには @/ の読みこみを書かない。

/** この枚数で、厚みは「いつもの本」（FULL_THICKNESS）になる。学びのページのある動画の数（196 本）に合わせた。級ごとのページまで集めると、この先も増える */
export const FULL_PAGES = 196
/** いつもの本の厚み（表紙の幅を 1 とした長さ。ほかの数字も同じ） */
export const FULL_THICKNESS = 0.23
/** ページがまだ 1 枚もない、板だけの冊子 */
const THINNEST = 0.0135
/** いくら増えても、これより厚くはならない（これより厚いと、背が表紙より目立って、本に見えない） */
const THICKEST = 0.3

/** ページの数 → 本の厚み。はじめの数枚ほど大きく増え、196 枚でいつもの本。そのあとも、1 枚ごとに少しずつ厚くなる */
export function bookThickness(pages: number): number {
  const n = Math.max(0, pages)
  if (n <= FULL_PAGES) return THINNEST + (FULL_THICKNESS - THINNEST) * (n / FULL_PAGES) ** 0.55
  return FULL_THICKNESS + (THICKEST - FULL_THICKNESS) * (1 - Math.exp(-(n - FULL_PAGES) / 260))
}

/** ページの数 → 本の重さ。0＝板だけの冊子・1＝いつもの本。もっと厚い本では、1 を少しこえる */
export function bookWeight(pages: number): number {
  return (bookThickness(pages) - THINNEST) / (FULL_THICKNESS - THINNEST)
}

/** その厚みの本の、ところどころの寸法（表紙の幅を 1 とした長さ） */
export type BookBuild = {
  /** 本の厚み */
  deep: number
  /** 表紙の板の厚み。薄い冊子の表紙は、板も薄い */
  board: number
  /** 浮き彫り（金具・帯・羽根）の高さを、いつもの本の何倍にするか */
  rise: number
  /** ページの束の厚みの半分 */
  half: number
  /** 天と地で、ページの束が表紙から引っこんでいるぶん */
  inset: number
  /** 背の、表紙から続く平らなところの幅。薄い冊子は一枚の革を折った背（平ら＋小さな丸み）、厚い本は平らなところのない丸い背になる */
  strip: number
  /** 背の丸みの、奥行き */
  bulge: number
}

const W = 777      // 表紙の絵の幅（px）。寸法は、絵の px で決めてある
const SPINE = 74   // 絵の中の、背の幅

export function bookBuild(thickness = FULL_THICKNESS): BookBuild {
  const deep = thickness * W
  const full = FULL_THICKNESS * W
  const board = Math.min(18, 17 * (deep / full) ** 0.75)
  const rise = Math.min(1.06, (deep / full) ** 0.6)
  const reach = SPINE - 9 * rise                          // いちばん外は、帯の盛り上がりのぶんを引いて、絵の左はしに合わせる
  const bulge = Math.min(reach, (deep / 2 - 3 * rise) * 1.12)
  const scale = (px: number) => px / W
  return {
    deep: thickness, board: scale(board), rise, half: scale(Math.max(0.6, deep / 2 - board - 0.6)),
    inset: scale(15 + 3 * Math.min(1, deep / full)), strip: scale(reach - bulge), bulge: scale(bulge),
  }
}

/** 重さ（bookWeight）から決まる、手ごたえ */
export type BookHandling = {
  /** 指についてくる速さ（1 秒あたり。大きいほど、すぐについてくる） */
  follow: number
  /** 指をはなしたとき、指の速さのどれだけで回りだすか */
  carry: number
  /** その速さに乗るまでの早さ（1 秒あたり） */
  gather: number
  /** 回るいきおいを止めるもの：速さに比例するぶん（1 秒あたり）と、いつも同じぶん（度／秒²） */
  drag: number
  rub: number
  /** 手をはなしたあと、かたむきが元へ戻る早さ（1 秒あたり） */
  level: number
  /** ボタンやタップで向きを変えるのにかける時間を、何倍にするか */
  pace: number
  /** 手に取って置いてあるあいだの、ごく小さなゆれ：大きさ（度）と、ゆれの長さ（ミリ秒） */
  sway: number
  beat: number
  /** ほこりをぬぐう指に押されて、かたむく大きさ（度） */
  give: number
}

/** 薄い冊子は、指にぴたりとついてきて、さっと回って、すぐ止まる。厚い本は、少し遅れてついてきて、ゆっくり回りだし、長く回って、静かに止まる */
export function bookHandling(weight: number): BookHandling {
  const w = Math.min(1.12, Math.max(0, weight))
  const between = (thin: number, thick: number) => thin * (thick / thin) ** w
  return {
    follow: between(130, 27), carry: between(1, 0.68), gather: between(90, 9), drag: between(4.2, 1.35), rub: between(55, 24),
    level: between(5.4, 2.5), pace: between(0.8, 1.3), sway: between(5.6, 4.6), beat: between(1300, 1750), give: between(2.1, 1.1),
  }
}

/** 目あて（goal）へ、行きすぎずに追いつく動き（臨界減衰のばね）を seconds だけ進める。速さをもったまま目あてを止めると、少しだけ行きすぎて戻る。戻り値は、いまの値と速さ */
export function chase(value: number, speed: number, goal: number, rate: number, seconds: number): [number, number] {
  const off = value - goal
  const pull = speed + rate * off
  const fade = Math.exp(-rate * seconds)
  return [goal + (off + pull * seconds) * fade, (speed - rate * pull * seconds) * fade]
}

/** 手をはなしたあと、いきおいがまさつで弱まる動きを seconds だけ進めた速さ */
export function coast(speed: number, { drag, rub }: BookHandling, seconds: number): number {
  const left = Math.abs(speed) * Math.exp(-drag * seconds) - (rub / drag) * (1 - Math.exp(-drag * seconds))
  return left > 0 ? Math.sign(speed) * left : 0
}
