import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { X } from 'lucide-react'
import AtmosphereCanvas from './AtmosphereCanvas'
import { BookCrest } from './BookVisual'
import GenreCover from './GenreCover'
import type { GenreId } from '../lib/data'
import { genreOf } from '../lib/data'
import { playBookSound } from '../lib/sound'

type BookOpeningCeremonyProps = {
  genre: GenreId
  reduced: boolean
  soundOn: boolean
  onComplete: () => void
}

export default function BookOpeningCeremony({ genre, reduced, soundOn, onComplete }: BookOpeningCeremonyProps) {
  const [opened, setOpened] = useState(false)
  const timers = useRef<number[]>([])
  const info = genreOf(genre)
  const coverOpen = opened || reduced

  useEffect(() => {
    const openBook = () => {
      setOpened(true)
      playBookSound(soundOn, 'turn')
    }
    timers.current = reduced
      ? [
          window.setTimeout(openBook, 120),
          window.setTimeout(onComplete, 1600),
        ]
      : [
          window.setTimeout(openBook, 620),
          window.setTimeout(onComplete, 2860),
        ]
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onComplete()
    }
    window.addEventListener('keydown', handleKey)
    return () => {
      timers.current.forEach((timer) => window.clearTimeout(timer))
      window.removeEventListener('keydown', handleKey)
    }
  }, [reduced, soundOn, onComplete])

  return (
    <section
      className={`book-ceremony ${coverOpen ? 'has-opened' : ''}`}
      style={{ '--ceremony-color': info.color } as CSSProperties}
      role="dialog"
      aria-modal="true"
      aria-label={`${info.label}の本を開いています`}
    >
      <AtmosphereCanvas reduced={reduced} />
      <div className="ceremony-vignette" aria-hidden="true" />
      <div className="ceremony-light-column" aria-hidden="true" />
      <div className="ceremony-orbits" aria-hidden="true"><i /><i /><i /></div>
      <svg className="ceremony-sigil" viewBox="0 0 600 600" aria-hidden="true">
        <circle cx="300" cy="300" r="238" />
        <circle cx="300" cy="300" r="205" />
        <path d="M300 52v28M300 520v28M52 300h28M520 300h28M124 124l20 20M456 456l20 20M476 124l-20 20M144 456l-20 20" />
        <path className="sigil-stars" d="m300 86 7 15 15 7-15 7-7 15-7-15-15-7 15-7ZM493 300l5 11 11 5-11 5-5 11-5-11-11-5 11-5ZM300 493l6 13 13 6-13 6-6 13-6-13-13-6 13-6ZM107 300l5 11 11 5-11 5-5 11-5-11-11-5 11-5Z" />
      </svg>
      <div className="ceremony-particles" aria-hidden="true">
        {Array.from({ length: 32 }, (_, index) => {
          const angle = index * 2.39996
          const radius = 80 + (index % 8) * 29
          const style = {
            '--particle-x': `${Math.cos(angle) * radius}px`,
            '--particle-y': `${Math.sin(angle) * radius * 0.62}px`,
            '--particle-delay': `${(index % 9) * 0.11}s`,
            '--particle-size': `${2 + (index % 3)}px`,
          } as CSSProperties
          return <i key={index} style={style} />
        })}
      </div>

      <div className="ceremony-book-stage">
        <div className="ceremony-book-aura" aria-hidden="true" />
        <div className={`ceremony-hardback ${coverOpen ? 'is-open' : ''}`} aria-hidden="true">
          <div className="hardback-pages">
            <div className="hardback-page hardback-right-page">
              <span>YOUR LEARNING BOOK</span>
              <h3>{info.label}の書</h3>
              <p>{info.description}</p>
              <small>echo &amp; me</small>
            </div>
          </div>
          <div className="hardback-center-spine" />
          <div className="hardback-front-cover">
            <div className="hardback-cover-face hardback-cover-front">
              <GenreCover genre={genre} title={`${info.label}の書`} />
            </div>
            <div className="hardback-cover-face hardback-cover-back">
              <BookCrest genre={genre} size={46} />
              <span>{info.label}</span>
              <i />
              <small>あなたの言葉を、そのままに</small>
            </div>
          </div>
        </div>
      </div>

      <div className="ceremony-caption" role="status">
        <span>{info.label}</span>
        <p>{coverOpen ? '新しい頁に、あなたの言葉を。' : '記憶の書が、ひらかれます'}</p>
      </div>
      <button type="button" className="ceremony-skip" onClick={onComplete} aria-label="本を開く演出をスキップ" autoFocus><X size={16} /><span>スキップ</span></button>
    </section>
  )
}
