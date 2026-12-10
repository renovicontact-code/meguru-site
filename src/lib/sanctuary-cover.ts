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
export const ECHO_FEET_ART_Y = 1240
const ECHO_FEET_SAFE_ART_Y = 1110
export const ECHO_FEET_CLEARANCE = 118

export function sanctuaryCoverPositionY(width: number, height: number) {
  const base = width >= height ? LANDSCAPE_COVER_POSITION_Y : SINGLE_COVER_POSITION_Y
  if (!(width > 0 && height > 0)) return base
  const scale = Math.max(width / SANCTUARY_ART_SIZE.width, height / SANCTUARY_ART_SIZE.height)
  const overflow = SANCTUARY_ART_SIZE.height * scale - height
  if (overflow < 1) return base
  const needed = ((ECHO_FEET_SAFE_ART_Y * scale - (height - ECHO_FEET_CLEARANCE)) / overflow) * 100
  return Math.min(COVER_POSITION_Y_MAX, Math.max(base, Math.ceil(needed * 10) / 10))
}

// 画面の大きさから、背景の絵が実際に置かれている位置と倍率を返す（object-position: 50% Y%）。
export function sanctuaryArtRect(width: number, height: number) {
  const scale = Math.max(width / SANCTUARY_ART_SIZE.width, height / SANCTUARY_ART_SIZE.height)
  const left = (width - SANCTUARY_ART_SIZE.width * scale) * 0.5
  const top = ((height - SANCTUARY_ART_SIZE.height * scale) * sanctuaryCoverPositionY(width, height)) / 100
  return { scale, left, top }
}
