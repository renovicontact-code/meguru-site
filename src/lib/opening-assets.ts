// オープニングで使う画像（学びの書・紙・重ねる絵）の置き場所と、先読み。
// パスはサイトの根からの相対パスで持ち、使うときに siteUrl() を通す。
import { siteUrl } from '@/lib/site-root'
import { OPENING_SPREADS, type OpeningOverlay } from '@/lib/opening-storyboard'

export const OPENING_BOOK_OPEN = 'meguru/opening/book-open.webp'
export const OPENING_BOOK_COVER = 'meguru/opening/book-cover.webp'
// 表紙の裏（見返し）：ひらいた本の左半分と同じ形で、左のページに見返しの柄（金の鱗もよう・枠・紋章）を刷ったもの
export const OPENING_BOOK_INSIDE = 'meguru/opening/book-inside.webp'
export const OPENING_PAPER_GRAIN = 'meguru/opening/paper-grain.webp'
// 表紙がひらくときに本のうしろへ放つ光の筋（中心を透かした、やわらかい放射）
export const OPENING_RAYS = 'meguru/opening/rays.webp'
// 見開きの紙の形（とじ目の切れこみや角金具を除いた、紙の部分だけ）と、絵を置く範囲（紙の縁を少し残す）
export const OPENING_PAGE_SHAPE = 'meguru/opening/page-shape.webp'
export const OPENING_PAGE_ART_MASK = 'meguru/opening/page-art-mask.webp'
export const OPENING_SALON_ICON = 'meguru-salon-icon.png'

// 動画で学ぶと、一枚のページになる（初級・中級・上級）
export const OPENING_LEARNING_PAGES = [
  'meguru/scene3/assets/learning-page.webp',
  'meguru/scene3/assets/learning-page-intermediate.webp',
  'meguru/scene3/assets/learning-page-advanced.webp',
] as const

// 四つの財産（お金・自分・つながり・経験）。後ろに敷く水彩のにじみの色も、ここで決める。
// にじみは重ね方（mix-blend-mode）を使わずに、ふつうに重ねる（Safari では、消えていく途中の乗算の重ねが黒く出る）。
// そのため色は、乗算で重ねたときの見え方にそろえて、紙の色（251, 243, 223）をかけた値にしてある
// （もとの色：お金 232,186,98／自分 141,190,132／つながり 232,156,170／経験 128,150,214）
export const OPENING_FOUR_ASSETS = [
  { key: 'financial', src: 'video-learning/assets/asset-financial.webp', wash: '228, 177, 86' },
  { key: 'human', src: 'video-learning/assets/asset-human.webp', wash: '139, 181, 115' },
  { key: 'relationship', src: 'video-learning/assets/asset-relationship.webp', wash: '228, 149, 149' },
  { key: 'experience', src: 'video-learning/assets/asset-experience.webp', wash: '126, 143, 187' },
] as const

// 相棒（エコー）の、生まれたばかりの三つの姿
export const OPENING_ECHO_FORMS = [
  'echo-art/infant/forest-1.webp',
  'echo-art/infant/animal-1.webp',
  'echo-art/infant/spirit-1.webp',
] as const

// 仲間の部屋に集まるアイコン（竜や卵の絵は、オープニングでは使わない）
export const OPENING_COMMUNITY_AVATARS = [
  'meguru/assets/avatars/echo-forest.webp',
  'meguru/assets/avatars/echo-animal.webp',
  'meguru/assets/avatars/echo-spirit.webp',
  'meguru/assets/avatars/echo-art/hana.webp',
] as const

/** 重ねる絵が使う画像 */
export function openingOverlayImages(overlay: OpeningOverlay): readonly string[] {
  switch (overlay) {
    case 'learning-pages': return OPENING_LEARNING_PAGES
    case 'four-assets': return OPENING_FOUR_ASSETS.map((asset) => asset.src)
    case 'echo-forms': return OPENING_ECHO_FORMS
    case 'community': return OPENING_COMMUNITY_AVATARS
    default: return []
  }
}

// 読みこみ中の Image を持っておく（読み終わる前に捨てられないように）
const requested = new Map<string, HTMLImageElement>()

/** 画像を先に読みこみ、描ける状態（デコード済み）にしておく */
export function preloadOpeningImages(paths: ReadonlyArray<string | null | undefined>) {
  paths.forEach((path) => {
    if (!path) return
    // すでに URL になっているもの（siteUrl() を通したもの）は、そのまま使う
    const url = /^([a-z][a-z0-9+.-]*:|\/|\.)/i.test(path) ? path : siteUrl(path)
    if (requested.has(url)) return
    const image = new Image()
    image.decoding = 'async'
    image.src = url
    requested.set(url, image)
    if (typeof image.decode === 'function') image.decode().catch(() => { /* 表示のときに読みなおす */ })
  })
}

/** 入口の画面で：学びの書と紙、最初の二つの見開きの絵 */
export function preloadOpeningEntry() {
  preloadOpeningImages([OPENING_BOOK_COVER, OPENING_BOOK_OPEN, OPENING_BOOK_INSIDE, OPENING_RAYS, OPENING_PAGE_SHAPE, OPENING_PAGE_ART_MASK, OPENING_PAPER_GRAIN])
  OPENING_SPREADS.slice(0, 2).forEach((spread) => preloadOpeningImages([spread.url, ...openingOverlayImages(spread.overlay)]))
}

/** 見開き index の絵と、重ねる絵 */
export function preloadOpeningSpread(index: number) {
  const spread = OPENING_SPREADS[index]
  if (!spread) return
  preloadOpeningImages([spread.url, ...openingOverlayImages(spread.overlay)])
}
