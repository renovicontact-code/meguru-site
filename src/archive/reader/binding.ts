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
  paper: { x: 78, y: 50, w: 1328, h: 1022 },
  /** 小口に見える紙の束の、外のはし（左右は少し斜め） */
  stack: { left: { at: 84.4, slope: -0.0275 }, right: { at: 1391.4, slope: 0.0455 } },
}
/** ひらいた本の絵の、ページの形（bookFlatten.ts が使う）。どの本の絵も、傷んだ本の絵も、同じ。測り方は book3d/open-shape.ts の線と同じ。
 *  head・right・tail・left … 曲がったページの輪郭（明るいふちの、すこし内がわ。金具はよける）。左上のかどから右まわりに、四つの辺
 *  brow・heel … とじ目のところで下がっている、革のへりの上の線と下の線 */
export const OPEN_PAGES: Record<'head' | 'right' | 'tail' | 'left' | 'brow' | 'heel', [number, number][]> = {
  head: [[178, 104], [190, 90], [204, 74], [301, 74], [449, 58], [551, 56], [612, 65], [637, 72], [676, 92], [716, 120], [740, 130], [765, 120], [804, 90], [853, 72], [902, 61], [1002, 56], [1198, 74], [1280, 74], [1288, 86], [1300, 101]],
  right: [[1300, 101], [1314, 113], [1332, 122], [1334, 196], [1340, 250], [1342, 404], [1359, 765], [1364, 970], [1357, 993]],
  tail: [[1357, 993], [1340, 1002], [1302, 1004], [1247, 1004], [1002, 985], [948, 984], [899, 987], [848, 995], [797, 1012], [756, 1038], [739, 1054], [684, 1015], [644, 998], [551, 984], [498, 982], [252, 1003], [160, 1003], [140, 993]],
  left: [[140, 993], [131, 970], [133, 757], [145, 415], [157, 118], [178, 104]],
  brow: [[560, 34], [624, 40], [670, 55.2], [734, 88.4], [752, 87], [828, 49.4], [862, 39.4], [920, 34]],
  heel: [[628, 1102.8], [642, 1106], [682, 1123.5], [798, 1123.8], [838, 1107], [866, 1102.8]],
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
