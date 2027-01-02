import { HINGE, W } from './art'

// ひらいた本の寸法。ひらいた本の絵（1492×1138。ここでは「箱」と呼ぶ）に描かれた線を測って、立体の長さ（表紙の絵の px）に直したもの。
// 13 冊の絵も、傷んだ本の絵も、形は 1 つ。three.js は使わない。
// 本の上の場所は、のど（左右のページのさかい）から右へ x・本のまん中から上へ y・板の内側の面から手前へ h で表す。

export const BOX = { width: 1492, height: 1138 }
/** 箱の中での、とじた表紙の絵の場所：まん中と大きさ（箱を 1 とした割合） */
export const COVER = { x: 0.72715, y: 0.51, width: 0.5717, height: 0.9616 }
/** とじた本が画面のまん中に立つときの、箱の横のずれ（箱の幅を 1 とした長さ） */
export const CLOSED_X = -0.2272

const LENS = (COVER.width * BOX.width) / W      // 表紙の面の 1px が、箱の何 px に見えるか
const FAR = W * 4                               // 目の遠さ（index.ts の aim と同じ）
const EYE = { x: (COVER.x + CLOSED_X) * BOX.width, y: COVER.y * BOX.height }
/** のどの、目の正面からの横のずれ */
const MIDDLE = HINGE - W / 2 - (CLOSED_X * BOX.width) / LENS

/**
 * 絵のながめ。絵は、ひらいた本を手前から見下ろして描いてあり、高いところほど上にずれて見える。それを、まっすぐな線をまっすぐなまま保つ 1 つの変形にしたもの：
 * across・up＝横と縦ののび／rise＝高さ 1 につき、どれだけ上へずれるか／low＝ずれの起点（板の内側の面から下へ）／away＝上のはしほど、どれだけ遠いか／floor＝板の内側の面の、表紙の面からの遠さ
 */
const VIEW = { across: 0.98, up: 1.02, rise: 0.75, low: 42, away: 0.135, floor: -161.7 }

/** その変形を settle（0〜1）だけかける行列（行ごと。目の正面を原点に、z は表紙の面から）。deep：その本の、板の内側の面の遠さ */
export function paintedView(settle: number, deep: number): number[] {
  const { across, up, rise, low, away, floor } = VIEW
  return [
    1 + settle * (across - 1), 0, 0, settle * (1 - across) * MIDDLE,
    0, 1 + settle * (up - 1), settle * rise, settle * rise * (low - deep),
    0, -settle * away, 1, settle * (floor - deep),
    0, 0, 0, 1,
  ]
}

/** 絵のながめでの、目からの遠さ（表紙の面を 1 とした割合） */
export const farness = (y: number, h: number) => (FAR - VIEW.floor - h + VIEW.away * y) / FAR
/** 本の上の場所が、絵のどこに描かれているか（箱の px） */
export function seen(x: number, y: number, h: number): [number, number] {
  const near = LENS / farness(y, h)
  return [EYE.x + (MIDDLE + VIEW.across * x) * near, EYE.y - (VIEW.up * y + VIEW.rise * (h + VIEW.low)) * near]
}
const across = (X: number, y: number, h: number) => (((X - EYE.x) * farness(y, h)) / LENS - MIDDLE) / VIEW.across
/** 絵の中の点が、板の内側の面から h の高さにあるとしたときの、本の上の場所 */
export function atHeight(X: number, Y: number, h: number): [x: number, y: number] {
  const k = (EYE.y - Y) / (LENS * FAR)
  const y = (k * (FAR - VIEW.floor - h) - VIEW.rise * (h + VIEW.low)) / (VIEW.up - k * VIEW.away)
  return [across(X, y, h), y]
}
/** 絵の中の点が、本のまん中から y の高さの横の線の上にあるとしたときの、本の上の場所 */
export function atLine(X: number, Y: number, y: number): [x: number, h: number] {
  const k = (EYE.y - Y) / (LENS * FAR)
  const h = (k * (FAR - VIEW.floor + VIEW.away * y) - VIEW.up * y - VIEW.rise * VIEW.low) / (VIEW.rise + k)
  return [across(X, y, h), h]
}

/* ---------- 絵の中の線（箱の px） ---------- */

type Line = readonly (readonly [number, number])[]
type Half = {
  /** ページの地のふちと天のふち：のどから小口へ（天は、革のふちどりの、すぐ下。線が革にかかると、めくれる紙に、革の色の筋が付いてくる） */
  tail: Line
  head: Line
  /** ページの小口のふち・束のいちばん下の線・板のふちの線：上から下へ */
  fore: Line
  foot: Line
  edge: Line
}
const NOOK = [[740, 1065], [740, 122]] as const      // のどの、地と天
export const LEFT: Half = {
  tail: [NOOK[0], [710, 1043], [680, 1022], [640, 1005], [600, 998], [550, 992], [500, 990], [450, 993], [400, 998], [350, 1003], [300, 1008], [250, 1011], [200, 1011], [160, 1009], [123, 1007]],
  head: [NOOK[1], [720, 113], [710, 106], [680, 84.5], [640, 65], [615, 57.5], [590, 53.5], [570, 50], [550, 48], [500, 48], [450, 50.5], [400, 56], [350, 61], [300, 66], [260, 64.5], [195, 64.5], [151, 66]],
  fore: [[151, 66], [151, 130], [147, 180], [145, 220], [141, 350], [137, 410], [130, 600], [125, 760], [122, 880], [122, 960], [123, 1007]],
  foot: [[81, 122], [80, 170], [78, 220], [75, 300], [71, 400], [64, 600], [59, 800], [57, 880], [55, 1066]],
  edge: [[47.3, 34], [41, 240], [21, 890], [15, 1085]],
}
export const RIGHT: Half = {
  tail: [NOOK[0], [760, 1045], [800, 1020], [850, 1003], [900, 995], [950, 992], [1000, 993], [1050, 996], [1100, 1001], [1150, 1006], [1200, 1010], [1250, 1012], [1300, 1012], [1340, 1009], [1372, 1006]],
  head: [NOOK[1], [760, 113], [780, 97], [800, 82.5], [850, 64], [900, 53], [950, 50], [1000, 48.5], [1050, 52], [1100, 56], [1150, 62], [1200, 65.5], [1230, 65], [1280, 65], [1340, 66]],
  fore: [[1340, 66], [1340, 120], [1342, 200], [1348, 250], [1350, 400], [1358, 600], [1367, 760], [1371, 880], [1372, 1006]],
  foot: [[1397, 122], [1399, 170], [1402, 250], [1411, 400], [1421, 600], [1431, 800], [1435, 880], [1440, 1066]],
  edge: [[1424.7, 34], [1434, 240], [1463, 890], [1472, 1085]],
}
/** 板の上のふちの線・下のふちの線・下のふちの、板の厚みの下のはし */
export const BORDER = { top: 34, bottom: 1085, under: 1103 }
/** 板の上のふちの線が、のどへ向かって、ページといっしょに下がっているところ（高さ Y・場所 X の順） */
export const BROW: Line = [[34, 560], [35, 600], [40, 620], [45, 640], [51, 660], [60, 680], [70, 700], [82, 720], [90, 740], [88, 750], [85, 760], [74, 780], [62, 800], [53, 820], [46, 840], [40, 860], [37, 880], [34, 920]]
/** 角の金具：ページの側のふちと、外側のふち（絵の外へ、少し余らせる）。どちらも、上か左のはしから順に */
const METAL: { dir: -1 | 1; inner: Line; outer: Line }[] = [
  {
    dir: -1,
    inner: [[216, 57], [205, 60], [197, 65], [190, 71], [182, 80], [176, 89], [168, 98], [158, 104], [150, 110], [138, 117], [122, 121], [112, 128], [102, 138], [90, 146], [80, 155], [73, 166], [68, 178], [65, 190], [63, 205]],
    outer: [[216, 11], [170, 8], [128, 7], [98, 10], [76, 17], [58, 29], [44, 44], [36, 62], [32, 85], [30, 110], [30, 140], [30, 170], [28, 205]],
  },
  {
    dir: -1,
    inner: [[47, 905], [51, 918], [57, 932], [66, 944], [76, 956], [88, 963], [97, 972], [106, 982], [120, 992], [130, 1000], [140, 1010], [149, 1022], [156, 1034], [164, 1046], [172, 1056], [186, 1065], [201, 1076]],
    outer: [[10, 905], [10, 940], [9, 980], [9, 1010], [11, 1035], [18, 1058], [30, 1078], [46, 1093], [66, 1106], [100, 1108], [150, 1108], [201, 1108]],
  },
  {
    dir: 1,
    inner: [[1267, 56], [1276, 60], [1286, 66], [1293, 76], [1302, 87], [1312, 100], [1322, 108], [1335, 116], [1345, 121], [1360, 128], [1370, 140], [1385, 150], [1395, 160], [1405, 172], [1411, 182], [1413, 192], [1413, 205]],
    outer: [[1267, 13], [1310, 11], [1350, 9], [1380, 12], [1402, 20], [1420, 34], [1434, 52], [1443, 74], [1447, 100], [1448, 130], [1448, 170], [1449, 205]],
  },
  {
    dir: 1,
    inner: [[1444, 905], [1443, 925], [1441, 940], [1436, 950], [1425, 957], [1412, 963], [1400, 972], [1390, 983], [1376, 993], [1365, 1002], [1352, 1015], [1345, 1028], [1337, 1042], [1328, 1053], [1315, 1061], [1305, 1068], [1297, 1078]],
    outer: [[1480, 905], [1481, 940], [1483, 980], [1484, 1010], [1482, 1040], [1474, 1064], [1462, 1084], [1446, 1098], [1424, 1107], [1390, 1108], [1340, 1108], [1297, 1108]],
  },
]
/**
 * 切りとる金具：ふちの線と、紙に落ちたかげも、金具のほうに付ける（ページの側へ 9px・かげの長い小口では、束にそって 34px と 30px、絵の外へ 6px 広げる。外側の両はしは、革のふちに直角にだけ）。
 * line：ページに落ちたかげを入れない、金具だけのふち・beyond：板の外を消すときの、もう少し外の線（革のふちの切り口は、金具の下へ 1px もぐらせる）
 */
export const CORNERS = METAL.map(({ dir, inner, outer }) => {
  const top = inner[0][1] < 600
  const { fore, foot } = dir < 0 ? LEFT : RIGHT
  const shade = ([x, y]: readonly [number, number]): readonly [number, number] => {
    const onFore = (x - lineAt(fore, y)) * dir > 0 && (lineAt(foot, y) - x) * dir > 2
    if (top && onFore) return [x, y + 34]
    if (!top && !onFore && y > 1010 && y < 1066) return [x - 30 * dir, y]
    return [x - 9 * dir, y + (top ? 9 : -9)]
  }
  const ends = top ? [0, outer.length - 1] : [outer.length - 1, 0]      // 天地の革の上のはしと、小口の革の上のはし
  const wider = (out: number, under: number) => outer.map(([x, y], i) => [x + (i === ends[0] ? under : out) * dir, y + (i === ends[1] ? under : out) * (top ? -1 : 1)] as const)
  return { dir, top, line: inner.map((point, i) => (i % (inner.length - 1) ? point : shade(point))), inner: inner.map(shade), outer: wider(6, 0), beyond: wider(10, 1) }
})
/** 背の革の、地の側にのぞくところ：左はし・右はし・下のはし */
export const SPINE_TAIL = { left: 625, right: 875, bottom: 1130 }

/** 折れ線の上の、Y の高さの X */
export function lineAt(line: Line, Y: number): number {
  let i = 1
  while (i < line.length - 1 && line[i][1] < Y) i += 1
  const [[x0, y0], [x1, y1]] = [line[i - 1], line[i]]
  return x0 + ((x1 - x0) * (Y - y0)) / (y1 - y0)
}
/** 折れ線を、角をならしながら、同じ長さずつ count 等分した点 */
function evenly(line: Line, count: number, turn: (point: readonly [number, number]) => [number, number] = ([x, y]) => [x, y]): [number, number][] {
  const fine: [number, number][] = []
  for (let i = 0; i < line.length - 1; i += 1) {
    const [a, b, c, d] = [line[Math.max(0, i - 1)], line[i], line[i + 1], line[Math.min(line.length - 1, i + 2)]]
    for (let s = 0; s < 16; s += 1) {
      const k = s / 16
      const mix = (n: 0 | 1) => 0.5 * (2 * b[n] + (c[n] - a[n]) * k + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * k * k + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * k ** 3)
      fine.push(turn([mix(0), mix(1)]))
    }
  }
  fine.push(turn(line[line.length - 1]))
  const far = [0]
  for (let i = 1; i < fine.length; i += 1) far.push(far[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]))
  let i = 1
  return Array.from({ length: count + 1 }, (_, n) => {
    const goal = (far[far.length - 1] * n) / count
    while (i < fine.length - 1 && far[i] < goal) i += 1
    const k = (goal - far[i - 1]) / (far[i] - far[i - 1] || 1)
    return [fine[i - 1][0] + (fine[i][0] - fine[i - 1][0]) * k, fine[i - 1][1] + (fine[i][1] - fine[i - 1][1]) * k]
  })
}

/* ---------- 立体に直した形 ---------- */

export const COLUMNS = 24      // のどから小口へ
export const ROWS = 12         // 地から天へ

/** 片側のページの束。点は (ROWS+1) 段 × (COLUMNS+1) 点で、x・y・h の順 */
export type Stack = {
  /** いちばん上のページ：絵のとおり */
  painted: Float32Array
  /** いちばん上のページ：絵の遠近のくせを除いて、天と地をそろえた形 */
  plain: Float32Array
  /** 束のいちばん下の線の x と y（段ごと。絵のとおり）と、そろえた形の x */
  footX: Float32Array
  footY: Float32Array
  foot: number
}

/** 絵の線から、片側の束の形を作る。tall：とじた本の、まん中から束の天（地）まで */
export function pageStack(dir: -1 | 1, tall: number): Stack {
  const half = dir < 0 ? LEFT : RIGHT
  const [, low] = atHeight(...NOOK[0], 0)
  const [, high] = atHeight(...NOOK[1], 0)
  const tail = evenly(half.tail, COLUMNS, ([X, Y]) => atLine(X, Y, low))
  const head = evenly(half.head, COLUMNS, ([X, Y]) => atLine(X, Y, high))
  const painted = new Float32Array((ROWS + 1) * (COLUMNS + 1) * 3)
  const plain = new Float32Array(painted.length)
  const footX = new Float32Array(ROWS + 1)
  const footY = new Float32Array(ROWS + 1)
  for (let j = 0, n = 0; j <= ROWS; j += 1) {
    const t = j / ROWS
    const y = low + (high - low) * t
    footY[j] = y
    footX[j] = atHeight(lineAt(half.foot, seen(0, y, 0)[1]), seen(0, y, 0)[1], 0)[0]
    // 小口のふちは、ゆるく曲がって描いてある。外側の列だけを、その線に寄せる
    const [x, h] = [tail[COLUMNS][0] * (1 - t) + head[COLUMNS][0] * t, tail[COLUMNS][1] * (1 - t) + head[COLUMNS][1] * t]
    const Y = seen(x, y, h)[1]
    const pull = atLine(lineAt(half.fore, Y), Y, y)[0] - x
    for (let i = 0; i <= COLUMNS; i += 1, n += 3) {
      const [a, b] = [tail[i], head[i]]
      painted[n] = a[0] * (1 - t) + b[0] * t + pull * (i / COLUMNS) ** 6
      painted[n + 1] = y
      painted[n + 2] = Math.max(0, a[1] * (1 - t) + b[1] * t)
      plain[n] = (a[0] + b[0]) / 2
      plain[n + 1] = tall * (2 * t - 1)
      plain[n + 2] = Math.max(0, (a[1] + b[1]) / 2)
    }
  }
  return { painted, plain, footX, footY, foot: footX.reduce((sum, x) => sum + x, 0) / (ROWS + 1) }
}

/** 板のふちの線の、本の上の場所（右か左の板の、下から上へ t の高さ） */
export function boardEdge(dir: -1 | 1, t: number): { x: number; y: number } {
  const Y = BORDER.bottom + (BORDER.top - BORDER.bottom) * t
  const [x, y] = atHeight(lineAt((dir < 0 ? LEFT : RIGHT).edge, Y), Y, 0)
  return { x, y }
}
