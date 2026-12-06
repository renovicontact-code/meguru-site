import type { CSSProperties } from 'react'
import { BookCrest } from './BookVisual'
import { GENRES } from '../lib/data'
import type { GenreId } from '../lib/data'

type BookshelfSelectorProps = {
  withdrawing: GenreId | null
  onSelect: (genre: GenreId) => void
}

const SPINE_HEIGHTS = [93, 100, 96, 98]

export default function BookshelfSelector({ withdrawing, onSelect }: BookshelfSelectorProps) {
  return (
    <div className={`bookshelf-case ${withdrawing ? 'has-withdrawal' : ''}`} aria-label="四冊の学びの書が並んだ本棚">
      <div className="bookshelf-back-light" aria-hidden="true" />
      <div className="bookshelf-row">
        {GENRES.map((item, index) => {
          const selected = withdrawing === item.id
          const style = {
            '--shelf-color': item.color,
            '--spine-height': `${SPINE_HEIGHTS[index]}%`,
            '--shelf-order': index,
          } as CSSProperties

          return (
            <button
              type="button"
              className={`bookshelf-spine-button ${selected ? 'is-withdrawing' : ''}`}
              key={item.id}
              style={style}
              onClick={() => onSelect(item.id)}
              disabled={Boolean(withdrawing)}
              aria-label={`${item.label}の書を本棚から取り出す。${item.description}`}
            >
              <span className="bookshelf-spine" aria-hidden="true">
                <i className="spine-band spine-band-top" />
                <BookCrest genre={item.id} size={30} />
                <span className="spine-title">
                  <span>{Array.from(item.label).map((character) => <span key={character}>{character}</span>)}</span>
                  <small>{Array.from('の書').map((character) => <span key={character}>{character}</span>)}</small>
                </span>
                <i className="spine-band spine-band-bottom" />
              </span>
            </button>
          )
        })}
      </div>
      <div className="bookshelf-shelf-edge" aria-hidden="true"><i /></div>
      <div className="bookshelf-cabinet-base" aria-hidden="true" />
    </div>
  )
}
