// すみか（トップページ）の背景の絵（1024×1536）を、画面いっぱいに cover 表示するときの位置。
// 背景の絵・エコーの足もと・池の波紋が、同じ計算でそろうように、ここにまとめる。
export const SANCTUARY_ART_SIZE = { width: 1024, height: 1536 } as const

// 単一画像のすみかでは、縦画面は従来の構図を保ち、横画面は空を多めに切って
// 学び舎だけでなく手前の池・花壇・広場まで視界に入れる。
export const SINGLE_COVER_POSITION_Y = 48
const LANDSCAPE_COVER_POSITION_Y = 60
// 横に長く背の低い画面（ノートPC・横向きのスマホ）では、エコーの足もとが池や植木鉢の高さまで上がらないよう、
// 「＋」の上に、芝生の空いたところ（絵の y=ECHO_FEET_SAFE_ART_Y より下）が見えるまで、空を多めに切る。
const COVER_POSITION_Y_MAX = 74

// 足もとを置く位置：背景の絵の芝生の上の高さ。
// 池（x=195〜490）と植木鉢（x=605〜850）は絵の y=1010 あたりまで。その手前の、何もない芝生に立たせる。
// 「＋」ボタンにかからないよう、画面の下端からは ECHO_FEET_CLEARANCE 以上あける。
const ECHO_FEET_ART_Y = 1240
const ECHO_FEET_SAFE_ART_Y = 1110
const ECHO_FEET_CLEARANCE = 118
// 最初のドラゴンと卵は大きいので、エコーより少し手前に立つ
const LARGE_FEET_ART_Y = 1343
// スマートフォンの横向き（App.css の「スマートフォンの横向き」と同じ条件）。相棒は「＋」の上ではなく横に立つので、足もとを低くできる
const isSideways = (width: number, height: number) => width >= 480 && (height < 340 || (height < 450 && width < 840))
const SIDEWAYS_FEET_CLEARANCE = 38

export function sanctuaryCoverPositionY(width: number, height: number) {
  const base = width >= height ? LANDSCAPE_COVER_POSITION_Y : SINGLE_COVER_POSITION_Y
  if (!(width > 0 && height > 0)) return base
  const scale = Math.max(width / SANCTUARY_ART_SIZE.width, height / SANCTUARY_ART_SIZE.height)
  const overflow = SANCTUARY_ART_SIZE.height * scale - height
  if (overflow < 1) return base
  const feetY = height - (isSideways(width, height) ? SIDEWAYS_FEET_CLEARANCE : ECHO_FEET_CLEARANCE)
  const needed = ((ECHO_FEET_SAFE_ART_Y * scale - feetY) / overflow) * 100
  return Math.min(COVER_POSITION_Y_MAX, Math.max(base, Math.ceil(needed * 10) / 10))
}

// 画面の大きさから、背景の絵が実際に置かれている位置と倍率を返す（object-position: 50% Y%）。
export function sanctuaryArtRect(width: number, height: number) {
  const scale = Math.max(width / SANCTUARY_ART_SIZE.width, height / SANCTUARY_ART_SIZE.height)
  const left = (width - SANCTUARY_ART_SIZE.width * scale) * 0.5
  const top = ((height - SANCTUARY_ART_SIZE.height * scale) * sanctuaryCoverPositionY(width, height)) / 100
  return { scale, left, top }
}

/**
 * 相棒（最初のドラゴン・卵・エコー・本）が立つところ。庭の左上からの CSS の px で、left〜right が使える横幅、feetY が足もとの高さ。
 * small … 小さなスマートフォンの画面。相棒が「次の一歩」「＋」チャットのボタンにかくれないよう、そのあいだに入る大きさにする
 * largeFeetY … small のときの、最初のドラゴンと卵の足もとの高さ（ほかの画面では App.css・Sanctuary.tsx のまま）
 * signRight … 記念日の案内板が右に立っている（anniversary.ts の gardenSignSide）
 */
export function companionStand(width: number, height: number, signRight = false) {
  // 横向き：まん中では「次の一歩」の下にかくれるので、「＋」とチャットのボタンのあいだに立つ。そこに案内板があれば、かくさないように「＋」の上へ寄る
  if (isSideways(width, height)) {
    const feetY = height - (signRight ? 68 : SIDEWAYS_FEET_CLEARANCE)
    const [left, right] = signRight ? [width / 2 - 35, width / 2 + (160 * width) / SANCTUARY_ART_SIZE.width] : [width / 2 + 35, width - 84]
    return { small: true, side: true, left, right, feetY, largeFeetY: feetY }
  }
  // 縦向きで背の低い画面は、「＋」が小さくなるので（App.css）、そのすぐ上まで使う
  const small = width < 700 && height < 600
  const { scale, top } = sanctuaryArtRect(width, height)
  return {
    small, side: false, left: 12, right: width - 12,
    feetY: Math.min(top + ECHO_FEET_ART_Y * scale, height - (small ? 70 : ECHO_FEET_CLEARANCE)),
    largeFeetY: Math.min(top + LARGE_FEET_ART_Y * scale, height - 76),
  }
}

/** すみかの高さ。マウスで使う幅 960px 以上の窓だけは、720px より低くしない（App.css の .sanctuary-habitat と同じ条件） */
export const sanctuaryHeight = (width: number, height: number) =>
  width >= 960 && !window.matchMedia('(pointer: coarse)').matches ? Math.max(720, height) : height
