// 動画の中の絵（手・しるしのカメ・アプリのタイル・ブラウザの小さな記号）。どれも、ここで描いた線と面だけ。
import { SYMBOLS } from './symbols'
import type { SymbolName } from './symbols'
import { clamp, faded, gold, ink, inside, rim } from './kit'
import type { Ctx } from './kit'

export type Art = { line?: Path2D; dot?: Path2D }
const art = (line?: string, dot?: string): Art => ({ line: line ? new Path2D(line) : undefined, dot: dot ? new Path2D(dot) : undefined })

/** 字幕と同じ記号 */
export const SYMBOL = Object.fromEntries(Object.entries(SYMBOLS).map(([name, { line, dot }]) => [name, art(line, dot)])) as Record<SymbolName, Art>

/** 押さないボタンの記号（うすい色で描く） */
export const SMALL = {
  back: art('M14.500 5L7.500 12l7 7'),
  forward: art('M9.500 5l7 7l-7 7'),
  reload: art('M18.800 12.500a6.800 6.800 0 1 1-2.300-5.300M17 3v4.600h-4.600'),
  tabs: art('M10 8.500h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM4 15.500V6.500a3 3 0 0 1 3-3h8.500'),
  page: art('M6.500 4.500h11A1.500 1.500 0 0 1 19 6v4a1.500 1.500 0 0 1-1.500 1.500h-11A1.500 1.500 0 0 1 5 10V6a1.500 1.500 0 0 1 1.500-1.500zM5 16h14M5 20h9'),
  books: art('M12 6.800C10 5.200 7.200 4.600 3.500 4.800v13c3.700-.2 6.500.4 8.500 2c2-1.600 4.800-2.200 8.500-2v-13C16.800 4.600 14 5.200 12 6.800zM12 6.800v13'),
  copy: art('M9.500 3.500h5.800l3.700 3.700v7.300a1.500 1.500 0 0 1-1.500 1.500h-8A1.500 1.500 0 0 1 8 14.500V5a1.500 1.500 0 0 1 1.500-1.500zM8 7.500H6.500A1.500 1.500 0 0 0 5 9v10a1.500 1.500 0 0 0 1.500 1.500h8a1.500 1.500 0 0 0 1.500-1.500v-3'),
  ribbon: art('M7.500 3.500h9a1 1 0 0 1 1 1v16L12 16l-5.500 4.500v-16a1 1 0 0 1 1-1z'),
  glasses: art('M2.500 13.500a3.700 3.700 0 1 0 7.400 0a3.700 3.700 0 1 0-7.400 0M14.100 13.500a3.700 3.700 0 1 0 7.400 0a3.700 3.700 0 1 0-7.400 0M9.900 13c1-1.300 3.200-1.300 4.200 0'),
  star: art('M12 3.800l2.500 5.200l5.700.8l-4.100 4l1 5.700L12 16.800l-5.100 2.700l1-5.700l-4.100-4l5.700-.8z'),
  up: art('M5.500 15l6.500-6.500l6.500 6.500'),
  arrow: art('M12 4v15M5.500 12.500L12 19l6.500-6.500'),
  close: art('M6.500 6.500l11 11M17.500 6.500l-11 11'),
  house: art('M4 11.500L12 4.500l8 7M6.500 9.800V19.500h11V9.800'),
  plus: art('M12 5v14M5 12h14'),
  tab: art('M7.500 4.500h9a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3h-9a3 3 0 0 1-3-3v-9a3 3 0 0 1 3-3z'),
  triangle: art('M16 5.500v13L6 12z'),
  circle: art('M5 12a7 7 0 1 0 14 0a7 7 0 1 0-14 0'),
  square: art('M6.500 6.500h11v11h-11z'),
} satisfies Record<string, Art>

/** ホーム画面に前から並んでいる、ほかのアプリ（実物はまねない） */
export const TILES: Art[] = [
  'M5 19C3.800 10.500 9.500 4.300 19.800 4.200C20 14.500 13.800 20.200 5 19zM5 19C8 14 11.300 11 15 9',
  'M6.300 16.300v-5.300a5.700 5.700 0 0 1 11.400 0v5.300l1.800 2h-15zM10 21a2.300 2.300 0 0 0 4 0M12 5.300V3.800',
  'M7.800 4h10.700v16H7.800A2.300 2.300 0 0 1 5.500 17.700V6.300A2.300 2.300 0 0 1 7.800 4zM5.500 17.700a2.300 2.300 0 0 1 2.300-2.300h10.700M12 4v6l1.900-1.500L15.800 10V4',
  'M4.500 10.500h11.500v3.800a5 5 0 0 1-5 5h-1.500a5 5 0 0 1-5-5zM16 12h1.300a2.200 2.200 0 0 1 0 4.400h-1.700M8 4.300v2.700M12.300 4.300v2.700',
  'M4 6.700l5.300-2.200l5.400 2.200L20 4.500v12.800l-5.300 2.200l-5.400-2.200L4 19.500zM9.300 4.500v12.800M14.700 6.700v12.800',
  'M4 15.800a4.100 4.100 0 1 0 8.200 0a4.100 4.100 0 1 0-8.200 0M11 12.900l9-9M16.300 7.600l2.600 2.600M13.500 10.400l2 2',
  'M12 3.800v1.400M3.800 13.600a8.200 8.200 0 0 1 16.400 0zM12 13.600v4.700a2.100 2.100 0 0 0 4.200 0',
  'M19.300 14.600A8 8 0 1 1 9.600 4.700a6.400 6.400 0 0 0 9.700 9.900z',
  'M7 4.800c1.800.2 2.800 1 3.200 2.400c.2-1.700.8-2.900 1.800-3.700c1 .8 1.600 2 1.800 3.700C14.200 5.800 15.200 5 17 4.800v4.700a5 5 0 0 1-10 0zM12 14.500v6.300M12 20.500c-2.700.2-4.600-1-5.300-3.400c2.700-.3 4.600.8 5.300 3.400',
  'M3.500 16h17l-2.400 4H5.900zM12 16V3.800l6.300 8.700H12M9.300 7.300l-3.800 5.200h3.800z',
  'M4 7.800A1.800 1.800 0 0 1 5.800 6h12.400A1.800 1.800 0 0 1 20 7.800v8.400a1.800 1.800 0 0 1-1.800 1.800H5.800A1.800 1.800 0 0 1 4 16.200zM4.600 7l7.400 5.800L19.400 7',
  'M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0M12 7.300V12l3.200 2',
  'M9.300 17.300V6.200L18.500 4v11.200M4.700 17.300a2.300 2.300 0 1 0 4.600 0a2.300 2.300 0 1 0-4.600 0M13.900 15.200a2.300 2.300 0 1 0 4.600 0a2.300 2.300 0 1 0-4.600 0',
  'M3.500 18.500l6-10l4.200 6.800l2-2.800l4.800 6zM15.300 6.800a1.700 1.700 0 1 0 3.400 0a1.700 1.700 0 1 0-3.400 0',
].map((line) => art(line))

// ───── 手 ─────
// 人さし指の先が (0, 0)。指はまっすぐ上を向いていて、描くときに左へかたむける
const HAND = new Path2D('M-8.600 52C-8.600 36-7.900 20-7 8.500C-6.700 2.800-3.800-.6 0-.6C3.800-.6 6.700 2.800 7 8.500C7.600 18 8.200 28 8.700 38.500C10 34 13.400 31.400 17 31.800C21.400 32.300 23.800 35.700 24 41.500C25.200 37.900 28.400 35.900 31.700 36.500C35.700 37.300 37.600 40.700 37.500 46.500C38.600 43.700 41.200 42.100 44 42.900C47.700 44 49.300 47.600 49 53C48.400 64 46 74 41.500 82.500C40 85.500 39.300 88.500 39.200 93L6 93C5.900 87.500 3.800 83.500-.4 79.500C-7 73.300-14.500 65.500-19.800 56.300C-23.400 50-22.800 44.600-19 42.600C-15.300 40.700-11.800 43.800-8.600 52Z')
const HAND_SHADE = new Path2D('M52 46C50 64 44 77 30 85C22 89 12 91 4 91L8 110L70 110L70 46Z')
const HAND_LINES = new Path2D('M8.700 38.500L9.500 50M24 41.500L24.600 51.500M37.500 46.500L37.800 54')
const HAND_NAIL = new Path2D('M-3.600 9.800C-3.800 5.200-2.300 3.500 0 3.500C2.300 3.500 3.800 5.200 3.600 9.800')
const CUFF = new Path2D('M1 91.500C12 88.500 32 88.500 44.500 91.500C46.500 92 47.500 93.500 47.300 95.500L46.300 106C46.100 108 44.500 109 42.500 108.600C31 106.600 15 106.600 3.300 108.600C1.300 109-.3 108-.5 106L-1.700 95.500C-1.900 93.500-1 92 1 91.500Z')
const HAND_TILT = -0.35

/** size 1 で、高さおよそ 82px */
export const hand = (ctx: Ctx, x: number, y: number, size: number, alpha: number, turn: number) => faded(ctx, alpha, () => {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size * 0.76, size * 0.76)
  ctx.lineJoin = ctx.lineCap = 'round'
  // 影：同じ形を、太さを変えて重ねる
  ctx.save()
  ctx.translate(1.5, 7.5)
  ctx.rotate(HAND_TILT + turn)
  ctx.fillStyle = ctx.strokeStyle = 'rgba(20,35,58,.052)'
  for (const width of [17, 12.500, 8.500, 4.500, 1]) {
    ctx.lineWidth = width
    for (const shape of [HAND, CUFF]) ctx.stroke(shape)
    for (const shape of [HAND, CUFF]) ctx.fill(shape)
  }
  ctx.restore()
  ctx.rotate(HAND_TILT + turn)
  ctx.fillStyle = '#fff'
  ctx.fill(HAND)
  ctx.save()
  ctx.clip(HAND)
  ctx.fillStyle = '#ebe5d6'
  ctx.fill(HAND_SHADE)
  ctx.restore()
  ctx.strokeStyle = ink
  ctx.lineWidth = 3.400
  ctx.stroke(HAND)
  ctx.lineWidth = 2.600
  ctx.stroke(HAND_LINES)
  ctx.lineWidth = 1.500
  ctx.stroke(HAND_NAIL)
  ctx.fillStyle = gold
  ctx.fill(CUFF)
  ctx.lineWidth = 3.400
  ctx.stroke(CUFF)
  ctx.restore()
})

// ───── しるしのカメ ─────
// サロンのしるし（meguru-salon-icon.png）と同じ形・同じ色を、部分ごとに分けたもの。長さは、しるしの輪の半径を 574 とした値で、輪のまんなかが (641, 722)
const MARK_GREEN = '#015700', MARK_YELLOW = '#ead200'
const BODY = new Path2D('M262 888C400 940 500 952 592 952C705 950 800 912 880 845C925 800 935 750 960 700C995 630 1065 534 1160 534C1240 534 1303 605 1303 668C1303 715 1275 745 1235 765C1180 792 1135 810 1092 842C1060 868 1030 900 1008 932C1000 990 950 1020 838 1045C770 1068 690 1077 620 1076C550 1074 490 1062 445 1048C380 1040 330 1020 290 995C255 980 228 960 208 930C225 910 240 896 262 888Z')
const FLIPPERS: [shape: Path2D, x: number, y: number, swing: number][] = [
  [new Path2D('M330 960C270 985 205 1040 165 1090C130 1135 106 1175 106 1203C108 1213 125 1214 150 1213C225 1208 305 1172 370 1130C410 1098 440 1050 465 1020Z'), 390, 1000, 0.34],
  [new Path2D('M1040 948C1070 965 1092 982 1108 1002L1145 1075C1152 1120 1160 1170 1150 1210C1140 1240 1125 1248 1108 1248C1092 1246 1082 1236 1072 1224C1050 1200 1030 1172 1018 1150C1028 1110 1042 1080 1040 948Z'), 1050, 950, 0.3],
  [new Path2D('M860 1000C838 1045 800 1110 775 1165C757 1215 750 1290 743 1338C745 1352 752 1354 768 1352C850 1318 935 1235 975 1155C1005 1085 1012 1010 1008 932Z'), 940, 980, -0.42],
]
const SHELL = new Path2D('M398 533a240 240 0 1 0 480 0a240 240 0 1 0-480 0M433 715L483 768C460 810 440 850 418 880C408 896 396 903 378 899C345 890 310 875 280 860C310 800 365 740 433 715ZM520 779C560 800 600 808 645 808C680 806 715 798 742 787C770 795 790 825 808 855C750 892 660 920 590 920C540 920 480 913 448 904C460 860 490 820 520 779ZM856 708L902 742C892 772 868 802 840 822L783 768C812 750 838 730 856 708Z')
const YEN = new Path2D('M517 401H573L637 524L701 401H757L680 524H727V560H656V596H727V632H656V698H617V632H541V596H617V560H541V524H596Z')
const SHELL_BACK = new Path2D('M398 533a240 240 0 1 0 480 0a240 240 0 1 0-480 0M300 862C330 780 400 720 440 700L860 690L915 742C880 850 760 930 590 935C480 935 360 905 300 862Z')
const ARROWS = new Path2D('M605 66C605 45 622 33 645 44L780 138C795 150 795 165 780 175L650 245C625 262 605 250 605 230ZM680 1208C678 1188 664 1180 645 1190L515 1268C500 1280 500 1298 512 1308L640 1396C660 1408 680 1402 680 1380Z')
/** しるしの輪（矢印のあいだの弧。角度は度） */
const ARCS = [[144.500, 267], [288, 335.500], [9.400, 33], [82.300, 88], [106, 123.600]]

/** (0, 0) がカメのまんなか。size は、しるしの輪の半径。stroke（−1〜1）で、ひれを動かす。sticker は、白いふちどり */
export const turtle = (ctx: Ctx, size: number, turn: number, stroke: number, sticker: number) => {
  ctx.save()
  ctx.rotate(turn)
  ctx.scale(size / 574, size / 574)
  ctx.translate(-755, -845)
  ctx.lineJoin = ctx.lineCap = 'round'
  // 庭の上でも見えるように、白くふちどる
  faded(ctx, sticker, () => {
    ctx.strokeStyle = ctx.fillStyle = rim
    ctx.lineWidth = 92
    ctx.stroke(BODY)
    ctx.stroke(SHELL_BACK)
    ctx.fill(SHELL_BACK)
  })
  for (const pass of sticker > 0 ? [0, 1] : [1]) for (const [shape, px, py, swing] of FLIPPERS) {
    ctx.save()
    ctx.translate(px, py)
    ctx.rotate(swing * stroke)
    ctx.translate(-px, -py)
    if (pass) {
      ctx.fillStyle = MARK_GREEN
      ctx.fill(shape)
    } else faded(ctx, sticker, () => ctx.stroke(shape))
    ctx.restore()
  }
  ctx.fillStyle = MARK_GREEN
  ctx.fill(BODY)
  ctx.fillStyle = MARK_YELLOW
  ctx.fill(SHELL)
  ctx.fillStyle = '#fff'
  ctx.fill(YEN)
  ctx.beginPath()
  ctx.arc(1161, 620, 27, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}
/** しるしの中での、カメのまんなか（輪の半径を 1 として、輪のまんなかから） */
export const TURTLE_IN_MARK = [(755 - 641) / 574, (845 - 722) / 574] as const

/** しるしの、回る矢印の輪 */
export const ring = (ctx: Ctx, x: number, y: number, size: number, turn: number, alpha: number) => faded(ctx, alpha, () => {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(turn)
  ctx.scale(size / 574, size / 574)
  ctx.strokeStyle = ctx.fillStyle = MARK_GREEN
  ctx.lineWidth = 73
  ctx.lineCap = 'butt'
  for (const [from, to] of ARCS) {
    ctx.beginPath()
    ctx.arc(0, 0, 574, (from * Math.PI) / 180, (to * Math.PI) / 180)
    ctx.stroke()
  }
  ctx.translate(-641, -722)
  ctx.fill(ARROWS)
  ctx.restore()
})

/** アイコン。角を丸める */
export const icon = (ctx: Ctx, picture: CanvasImageSource, x: number, y: number, size: number, r = size * 0.235) => {
  const box = [x - size / 2, y - size / 2, size, size, r] as const
  inside(ctx, box, () => ctx.drawImage(picture, box[0] - 0.5, box[1] - 0.5, size + 1, size + 1))
}

type Stand = { wide: number; high: number; feet: number; lively: number }
const stands = new WeakMap<object, Stand>()
/** 絵の形と、足もと（描かれているところの下はし。高さに対する割合）と、元気さ（弱って、うずくまった姿は 0）。絵ひとつにつき、はじめの 1 度だけ測る */
const standOf = (picture: CanvasImageSource): Stand => {
  const known = stands.get(picture)
  if (known) return known
  const { naturalWidth, naturalHeight, width, height } = picture as HTMLImageElement
  const stand: Stand = { wide: naturalWidth || width || 1, high: naturalHeight || height || 1, feet: 0.98, lively: 1 }
  stands.set(picture, stand)
  try {
    const size = 96, canvas = Object.assign(document.createElement('canvas'), { width: size, height: size })
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(picture, 0, 0, size, size)
    const { data } = ctx.getImageData(0, 0, size, size)
    const rows = Array.from({ length: size }, (_, y) => y).filter((y) => {
      let solid = 0
      for (let x = 0; x < size; x++) if (data[(y * size + x) * 4 + 3] > 150) solid++
      return solid > 1
    })
    if (rows.length) Object.assign(stand, { feet: (rows[rows.length - 1] + 1) / size, lively: clamp((rows.length / size - 0.6) / 0.22) })
  } catch { /* 測れなければ、いつもの足もとに */ }
  return stand
}
/** 足もとを地面に置いて立つエコー。hop は 0〜1（はねた高さ）、sink は しずみこみ */
export const echo = (ctx: Ctx, picture: CanvasImageSource | undefined, x: number, ground: number, tall: number, appear: number, hop: number, sink: number) => {
  if (!picture || appear <= 0) return
  const { wide: w, high: h, feet, lively } = standOf(picture)
  // 背の高い絵も、横に長い絵も、だいたい同じ大きさに見せる
  const k = Math.min(tall / h, (tall * 1.12) / w), wide = w * k, high = h * k, up = hop * lively, down = sink * lively
  ctx.save()
  ctx.translate(x, ground)
  const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  shadow.addColorStop(0, 'rgba(12,32,14,.5)')
  shadow.addColorStop(0.55, 'rgba(12,32,14,.28)')
  shadow.addColorStop(1, 'rgba(12,32,14,0)')
  ctx.save()
  const spread = clamp(appear) * (1 - up * 0.3)
  ctx.scale(wide * 0.36 * spread, wide * 0.085 * spread)
  ctx.fillStyle = shadow
  faded(ctx, 1 - up * 0.45, () => ctx.fillRect(-1, -1, 2, 2))
  ctx.restore()
  ctx.scale(appear * (1 + down * 0.05), appear * (1 - down * 0.08))
  ctx.drawImage(picture, -wide / 2, -high * feet + 1 - up * 26, wide, high)
  ctx.restore()
}
