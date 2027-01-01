import type { CSSProperties } from 'react'
import { GENRES } from '../data'
import type { GenreId } from '../types'
import type { PageSide } from './bookTypes'
import type { Typeset } from './typeset'

/** 紙の上の、資産の色。文字と細い線には濃いほう（ink）、つめと面には GENRES の色 */
export const CHAPTER_INK: Record<GenreId, string> = { financial: '#7d6027', human: '#2c6f60', relationship: '#9a5146', experience: '#4f5e7e' }

export const chapterStyle = (genre: GenreId) => ({ '--bp-chapter': GENRES[genre].color, '--bp-chapter-ink': CHAPTER_INK[genre] }) as CSSProperties

/** その章の色と、版面の寸法（book-pages.css の変数） */
export function pageStyle(typeset: Typeset, chapter: GenreId | null, side: PageSide = 'single'): CSSProperties {
  const { size, line, width, height, text, title, theme, entry, question, source, marks } = typeset
  return {
    ...(chapter ? chapterStyle(chapter) : {}),
    '--bp-size': `${size}px`,
    '--bp-line': `${line}px`,
    // 本文の並び線：行の上から、整数の px のところ（付箋はボタンなので、Safari は端数を丸めて置く。端数があると、付箋のある行だけ高くなる）
    '--bp-set': `${Math.round(line / 2 + size * 0.38) - line / 2}px`,
    '--bp-title': `${title.size}px`,
    '--bp-title-line': `${title.line}px`,
    '--bp-theme': `${theme.size}px`,
    '--bp-theme-line': `${theme.line}px`,
    '--bp-entry': `${entry.size}px`,
    '--bp-entry-line': `${entry.line}px`,
    '--bp-question': `${question}px`,
    '--bp-source': `${source.size}px`,
    '--bp-source-line': `${source.line}px`,
    '--bp-mark': `${marks.size}px`,
    '--bp-mark-gap': `${marks.gap}px`,
    '--bp-mark-space': `${marks.step - marks.size}px`,
    '--bp-width': `${width}px`,
    '--bp-height': `${height}px`,
    '--bp-text-top': `${text.top}px`,
    '--bp-foot': `${height - text.top - text.height}px`,
    '--bp-left': `${side === 'left' ? text.outer : text.inner}px`,
    '--bp-right': `${side === 'left' ? text.inner : text.outer}px`,
  } as CSSProperties
}

/** ページの大きさによる組みかたの違い */
export const pageClass = (typeset: Typeset) => `book-page${typeset.compact ? ' is-compact' : ''}${typeset.width >= 460 ? ' is-wide' : ''}`

// ---------- つめ（小口の色の見出し） ----------

const TAB_ORDER = Object.keys(GENRES) as GenreId[]

/** つめの場所：四つの資産が、上から順に一段ずつ下がる。持っていない資産の段もあけておくので、場所はいつも同じ */
export function tabBox(typeset: Pick<Typeset, 'height'>, genre: GenreId): { top: number; height: number } {
  const from = typeset.height * 0.17
  const step = (typeset.height * 0.66) / TAB_ORDER.length
  const height = Math.round(Math.min(64, step * 0.62))
  return { top: Math.round(from + step * TAB_ORDER.indexOf(genre) + (step - height) / 2), height }
}
