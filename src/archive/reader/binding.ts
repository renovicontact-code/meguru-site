// 表紙のふち（革のへりと、四すみの金具）の絵の、寸法。絵は tools/learning-book/reader-art.py が、ひらいた本の絵から切り出す（数は、そこと同じ）。
// 長さは、どれも元の絵（ひらいた本。1492×1138）の画素。画面の長さは、これに BookRim の scale をかける。

/** 一枚の並び：すみ・へり（くり返せる）・すみ。外がわの margin は、金具が革からはみ出すぶんのあき。depth はへりの帯（あき・革のへり・束の下の革）。
 *  spine は、背の側の金具のないすみ。tuck・pin は、へりの絵をはじめるところ（革の外がわの線から。すみの絵の、うすれていくはしの下へもぐらせる。pin は背の側） */
export const RIM_ART = { size: 920, corner: 300, edge: 320, margin: 24, depth: 124, spine: 100, tuck: 251, pin: 53 }
/** 革のへりの太さ（左右・上・下）と、金具が革の外へはみ出す長さ（左右・上） */
export const LEATHER = { side: 26, head: 22, foot: 25, outSide: 10, outHead: 20 }
/** ひらいた本の絵の、革の外がわの線（左右は少し斜め）と、紙と小口のあるところ */
export const OPEN_ART = {
  width: 1492, height: 1138, top: 34, bottom: 1102,
  left: { at: 48.6, slope: -0.0307 }, right: { at: 1422.1, slope: 0.05 },
  paper: { x: 78, y: 60, w: 1328, h: 1012 },
}

/** ふちの部品を置く長さ（px。page-turn.css の --pt-out など）。箱のはしが、いつも画素の境い目に来るように、そろえておく：
 *  端数のままだと、演出から近づいてきて止まる瞬間に、へりの絵が 1 画素ずれる */
export function rimLengths(scale: number) {
  const whole = (length: number) => Math.round(length * scale)
  const out = whole(RIM_ART.margin)
  return { out, band: out + whole(RIM_ART.depth - RIM_ART.margin), nook: whole(RIM_ART.corner), hem: whole(RIM_ART.spine), tuck: whole(RIM_ART.tuck), pin: whole(RIM_ART.pin) }
}
export type RimLengths = ReturnType<typeof rimLengths>

/** 表紙のふちの、画面の上の寸法（px） */
export type BookRim = {
  /** 金具の絵の倍率 */
  scale: number
  /** 束のいちばん厚いときの、片がわの厚み。表紙は、そのぶん広い */
  thick: number
  /** 束の外・ページの上・ページの下に出る、表紙の幅 */
  side: number
  head: number
  foot: number
  /** 一枚ずつの本の、とじ目の向こう（背の側）に出る幅 */
  back: number
  /** 一枚ずつの本を、左へ寄せる幅（右のふちの金具が、せまい画面でも切れないように） */
  lean: number
}
