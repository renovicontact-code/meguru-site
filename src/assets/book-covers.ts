import { siteUrl } from '@/lib/site-root'
// 表紙は回廊を開いたときだけ読み込み、トップページのHTML本体には内包しない。
// ファイルは従来の表紙そのもので、パスだけを公開素材へ移している。
export const GENRE_COVER_IMAGES = {
  financial: siteUrl('book-covers/book-financial.webp'),
  human: siteUrl('book-covers/book-human.webp'),
  relationship: siteUrl('book-covers/book-relationship.webp'),
  experience: siteUrl('book-covers/book-experience.webp'),
} as const
