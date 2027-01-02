// オープニングで使う画像（学びの書・紙・重ねる絵）の置き場所と、先読み。
// パスはサイトの根からの相対パスで持ち、使うときに siteUrl() を通す。
import { siteUrl } from '@/lib/site-root'
import { OPENING_SPREADS, type OpeningOverlay } from '@/lib/opening-storyboard'
import type { EchoBookId } from '@/lib/echo-book'
import { CHOSEN_BOOK_EDGES, DRAGON_WORN_BOOK_EDGE } from '@/lib/chosen-book-edges'

export const OPENING_BOOK_OPEN = 'meguru/opening/book-open.webp'
export const OPENING_BOOK_COVER = 'meguru/opening/book-cover.webp'
// 表紙の裏（見返し）：ひらいた本の左半分と同じ形で、左のページに見返しの柄（金の鱗もよう・枠・紋章）を刷ったもの
export const OPENING_BOOK_INSIDE = 'meguru/opening/book-inside.webp'

// 学びの書がひらく動きで使う、本の三枚の絵（表紙・ひらいた本・表紙の裏の見返し）。どれも物語の本と同じ形・同じ位置で描く。
// emblem：表紙の紋章（硬貨）の中心（表紙の絵の %）。封がとけるときのひらめきと、はじける光の粒の出どころ。
// glints：表紙の金の飾りの上のきらめき（表紙の絵の %、大きさ px、はじめの遅れ 秒）：四つの角、硬貨、亀の頭、矢印、背の帯
export type OpeningBookGlint = { x: number; y: number; size: number; delay: number }
export type OpeningBookArt = {
  cover: string
  open: string
  inside: string
  emblem: { x: number; y: number }
  glints: readonly OpeningBookGlint[]
  // 表紙の板の厚み（ひらくとき真横を向いた一瞬に見える帯）の色。なければ物語の本の桃色
  edge?: string
  // めくれる紙の形と、光の筋。手もとに置いた絵（held-picture.ts）を使うときだけ。なければ、いつもの絵
  shape?: string
  rays?: string
  // 表紙とひらいた本を、影や光の型抜きに使うときの URL（held-picture.ts の cut）。なければ、絵と同じもの
  cuts?: { cover: string; open: string }
}
export const OPENING_BOOK_ART: OpeningBookArt = {
  cover: OPENING_BOOK_COVER,
  open: OPENING_BOOK_OPEN,
  inside: OPENING_BOOK_INSIDE,
  emblem: { x: 48.27, y: 40.79 },
  glints: [
    { x: 92, y: 6.5, size: 30, delay: 0.1 },
    { x: 16, y: 93, size: 24, delay: 0.65 },
    { x: 93, y: 94.5, size: 26, delay: 1.2 },
    { x: 16, y: 5.5, size: 22, delay: 1.65 },
    { x: 50, y: 33, size: 34, delay: 0.35 },
    { x: 75, y: 42, size: 20, delay: 0.95 },
    { x: 58, y: 19, size: 18, delay: 1.45 },
    { x: 5, y: 6, size: 18, delay: 1.9 },
  ],
}
// 物語のはじめに降ってくる、立体の学びの書の絵（表紙は OPENING_BOOK_COVER。src/lib/opening-book3d.ts が組み立てる）。
// 同じ名前で絵を差しかえたら、端末に残っている古い絵を使わせないように、数字を上げる（学びのページの本 BookOpeningIntro.tsx の solidArt も、いっしょに）
export const OPENING_SOLID_ART = {
  back: 'echo-books/back/dragon.webp',
  spine: 'echo-books/solid/dragon-spine.webp?v=1',
  frontRelief: 'echo-books/solid/dragon-front.webp?v=1',
  backRelief: 'echo-books/solid/dragon-back.webp?v=1',
  spineRelief: 'echo-books/solid/spine.webp?v=1',
} as const

// 古びた学びの書（生命力 51％未満）。学びのページを開くときに、物語と同じ動きでひらく。
// 表紙と見返しは、古びた本の絵から物語の本の形に合わせて作ったもの（tools/learning-book/worn-opening-art.py）。
// ひらいた本は学びのページの古びた本の絵そのまま（物語のひらいた本と同じ形に描かれている）
// 古びた表紙は紋章の描かれた位置が少しちがうので、ひらめきと、硬貨・亀の頭・矢印のきらめきはその位置に合わせる
export const OPENING_BOOK_WORN_ART: OpeningBookArt = {
  cover: 'echo-archive/learning-book-front-worn.webp',
  open: 'echo-archive/learning-book-open.webp',
  inside: 'echo-archive/learning-book-inside-worn.webp',
  emblem: { x: 52.9, y: 42 },
  glints: OPENING_BOOK_ART.glints.map((glint, index) => (
    index === 4 ? { ...glint, x: 52.5, y: 33.5 } : index === 5 ? { ...glint, x: 77, y: 44 } : index === 6 ? { ...glint, x: 60, y: 25 } : glint
  )),
  edge: DRAGON_WORN_BOOK_EDGE,
}

// 卵から生まれたエコーの本の姿（シーン8で選ぶ 12 冊）。学びのページを開くときに、物語と同じ動きでひらく。
// 表紙はユーザーの正面の表紙。ひらいた本と見返しは、物語の本のふちの革・隅の葉・金具を、その本の色に塗りかえたもの。
// 古びた本（生命力 51％未満）は、斜めに置いた本のきれいな絵と古びた絵の色の差から作る（tools/learning-book/chosen-opening-art.py）。
// 12 冊とも紋章の形と位置は同じ。物語の本より紋章が少し右上にあるので、ひらめきと、硬貨・亀の頭・矢印のきらめきはその位置に合わせる
const CHOSEN_BOOK_GLINTS = OPENING_BOOK_ART.glints.map((glint, index) => (
  index === 4 ? { ...glint, x: 50.5, y: 33 } : index === 5 ? { ...glint, x: 77, y: 41 } : index === 6 ? { ...glint, x: 58, y: 24 } : glint
))
export function chosenOpeningBookArt(id: EchoBookId, worn: boolean): OpeningBookArt {
  const suffix = worn ? '-worn' : ''
  return {
    cover: `echo-books/opening/${id}-cover${suffix}.webp`,
    open: `echo-books/opening/${id}-open${suffix}.webp`,
    inside: `echo-books/opening/${id}-inside${suffix}.webp`,
    emblem: { x: 50.4, y: 39.9 },
    glints: CHOSEN_BOOK_GLINTS,
    edge: CHOSEN_BOOK_EDGES[id]?.[worn ? 'worn' : 'intact'],
  }
}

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
// にじみは重ね方（mix-blend-mode）を使わずに、ふつうに重ねる（OpeningStorybook.css の .opening-ov-wash）
export const OPENING_FOUR_ASSETS = [
  { key: 'financial', src: 'video-learning/assets/asset-financial.webp', wash: '232, 186, 98' },
  { key: 'human', src: 'video-learning/assets/asset-human.webp', wash: '141, 190, 132' },
  { key: 'relationship', src: 'video-learning/assets/asset-relationship.webp', wash: '232, 156, 170' },
  { key: 'experience', src: 'video-learning/assets/asset-experience.webp', wash: '128, 150, 214' },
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

// すでに URL になっているもの（siteUrl() を通したもの）は、そのまま使う
const addressOf = (path: string) => (/^([a-z][a-z0-9+.-]*:|\/|\.)/i.test(path) ? path : siteUrl(path))
function request(path: string): HTMLImageElement {
  const url = addressOf(path)
  const image = requested.get(url) ?? new Image()
  if (!requested.has(url)) {
    image.decoding = 'async'
    image.src = url
    requested.set(url, image)
  }
  return image
}

/** 画像を先に読みこみ、描ける状態（デコード済み）にしておく。返す約束は、どれも読みおえたとき（読めなかったときも）に果たされる */
export function preloadOpeningImages(paths: ReadonlyArray<string | null | undefined>): Promise<unknown> {
  return Promise.all(paths.map((path) => {
    const image = path ? request(path) : null
    if (typeof image?.decode === 'function') return image.decode().catch(() => { /* 表示のときに読みなおす */ })
  }))
}

/** canvas に描くための画像。読めなければ、約束は断られる */
export async function openingPicture(path: string): Promise<HTMLImageElement> {
  const image = request(path)
  await image.decode()
  return image
}

/** もう出てこない見開き（index より前）の絵を手ばなす */
export function forgetOpeningSpreads(index: number) {
  const kept = new Set(OPENING_SPREADS.slice(index).flatMap((spread) => [spread.url, ...openingOverlayImages(spread.overlay)]))
  for (const spread of OPENING_SPREADS.slice(0, index)) for (const path of [spread.url, ...openingOverlayImages(spread.overlay)]) {
    if (path && !kept.has(path)) requested.delete(addressOf(path))
  }
}

/** 入口の画面で：学びの書と紙、最初の二つの見開きの絵 */
export function preloadOpeningEntry(): Promise<unknown> {
  return Promise.all([
    preloadOpeningImages([OPENING_BOOK_COVER, OPENING_BOOK_OPEN, OPENING_BOOK_INSIDE, OPENING_RAYS, OPENING_PAGE_SHAPE, OPENING_PAGE_ART_MASK, OPENING_PAPER_GRAIN]),
    ...OPENING_SPREADS.slice(0, 2).map((spread) => preloadOpeningImages([spread.url, ...openingOverlayImages(spread.overlay)])),
  ])
}

/** 見開き index の絵と、重ねる絵 */
export function preloadOpeningSpread(index: number) {
  const spread = OPENING_SPREADS[index]
  if (!spread) return
  preloadOpeningImages([spread.url, ...openingOverlayImages(spread.overlay)])
}
