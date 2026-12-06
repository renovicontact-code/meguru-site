import { useMemo } from 'react'
import type { GenreId } from '../lib/data'
import { genreOf } from '../lib/data'
import { GENRE_COVER_IMAGES } from '../assets/book-covers'

type GenreCoverProps = {
  genre: GenreId
  title: string
  className?: string
}

// 記憶の回廊と同じ4資産デザインの表紙。
// 自分で作った本にも宝箱から獲得した本にも、この同じデザインを使う。
export default function GenreCover({ genre, title, className = '' }: GenreCoverProps) {
  const data = genreOf(genre)
  const displayTitle = title.trim() || `${data.label}の書`
  const lines = useMemo(() => {
    const characters = Array.from(displayTitle)
    const lineCount = characters.length <= 6 ? 1 : characters.length <= 16 ? 2 : characters.length <= 33 ? 3 : characters.length <= 48 ? 4 : 5
    const lineLength = Math.ceil(characters.length / lineCount)
    return Array.from({ length: lineCount }, (_, index) => characters.slice(index * lineLength, (index + 1) * lineLength).join('')).filter(Boolean)
  }, [displayTitle])
  const maxLineLength = Math.max(...lines.map((line) => Array.from(line).length), 1)
  const titleFontSize = Math.min(maxLineLength > 12 ? 4.6 : 7.2, 40 / maxLineLength)
  const titleSize = displayTitle.length > 36 ? 'long' : displayTitle.length > 20 ? 'medium' : 'short'

  return (
    <div className={`genre-cover genre-cover-${genre} ${className}`} role="img" aria-label={`${data.label}の書『${displayTitle}』`}>
      <picture className="genre-cover-art">
        <img src={GENRE_COVER_IMAGES[genre]} alt="" draggable={false} />
      </picture>
      <div className={`genre-cover-inscription title-${titleSize}`} aria-hidden="true">
        <span className="genre-cover-kicker">学びの書</span>
        <span className="genre-cover-title" style={{ fontSize: `${titleFontSize}cqw` }}>{lines.map((line, index) => <span key={`${index}-${line}`}>{line}</span>)}</span>
      </div>
      <span className="genre-cover-genre" aria-hidden="true">{data.label}</span>
    </div>
  )
}
