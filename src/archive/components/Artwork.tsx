import { siteUrl } from '@/lib/site-root'
import { useEffect, useMemo } from 'react'
import { CHEST_DESIGNS, GENRES } from '../data'
import type { ChestDesignId, GenreId } from '../types'
import { GENRE_COVER_IMAGES } from '../../assets/book-covers'

const BURST_BEAMS = Array.from({ length: 14 }, (_, index) => index * (360 / 14) + (index % 2) * 5)
const BURST_PARTICLES = Array.from({ length: 48 }, (_, index) => {
  const angle = (index * 137.508) * (Math.PI / 180)
  const distance = 11 + ((index * 17) % 29)
  return {
    x: Math.cos(angle) * distance,
    y: Math.sin(angle) * distance * 0.72 + 5,
    size: 4 + (index % 5) * 1.5,
    delay: 2.94 + (index % 8) * 0.052,
    duration: 1.45 + (index % 4) * 0.18,
    star: index % 6 === 0,
  }
})
const CHEST_SPARKS = Array.from({ length: 22 }, (_, index) => ({
  x: ((index * 73) % 340) - 170,
  y: -105 - ((index * 47) % 205),
  delay: 3 + (index % 9) * 0.075,
  duration: 1.5 + (index % 4) * 0.16,
}))

export function LightBurst() {
  return (
    <div className="opening-burst" aria-hidden="true">
      <div className="burst-flash" />
      <div className="burst-core" />
      <div className="burst-shockwave shockwave-one" />
      <div className="burst-shockwave shockwave-two" />
      <div className="burst-beams">
        {BURST_BEAMS.map((angle, index) => <i key={angle} style={{ '--beam-angle': `${angle}deg`, '--beam-delay': `${2.52 + (index % 3) * 0.025}s` } as React.CSSProperties} />)}
      </div>
      <div className="burst-particles">
        {BURST_PARTICLES.map((particle, index) => (
          <i
            key={index}
            className={particle.star ? 'is-star' : ''}
            style={{
              '--particle-x': `${particle.x}vmin`,
              '--particle-y': `${particle.y}vmin`,
              '--particle-size': `${particle.size}px`,
              '--particle-delay': `${particle.delay}s`,
              '--particle-duration': `${particle.duration}s`,
            } as React.CSSProperties}
          />
        ))}
      </div>
    </div>
  )
}

export function Sigil({ genre, size = 32, className = '' }: { genre: GenreId; size?: number; className?: string }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      {genre === 'financial' && <g {...common}><circle cx="16" cy="16" r="10" /><circle cx="16" cy="16" r="6" /><path d="M16 8v16M12.5 12h5a2.5 2.5 0 0 1 0 5h-3a2.5 2.5 0 0 0 0 5h5" /></g>}
      {genre === 'human' && <g {...common}><path d="M16 27V14M16 18C8 18 6 12 7 6c7 0 11 3 10 10M16 22c8 0 10-5 9-11-6 0-10 3-9 9" /><path d="M10 27h12" /></g>}
      {genre === 'relationship' && <g {...common}><path d="M16 26S5 20 5 12.5A5.5 5.5 0 0 1 16 10a5.5 5.5 0 0 1 11 2.5C27 20 16 26 16 26Z" /><path d="M10 15c3-3 5 3 8 0s4 1 4 1" /></g>}
      {genre === 'experience' && <g {...common}><circle cx="16" cy="16" r="11" /><path d="m20.5 11.5-2.7 6.3-6.3 2.7 2.7-6.3 6.3-2.7Z" /><path d="M16 2v3M16 27v3M2 16h3M27 16h3" /></g>}
    </svg>
  )
}

export function BookCover({ genre, title, shared = false, selected = false, className = '' }: { genre: GenreId; title: string; shared?: boolean; selected?: boolean; className?: string }) {
  const data = GENRES[genre]
  const lines = useMemo(() => {
    const characters = Array.from(title)
    const lineCount = characters.length <= 6 ? 1 : characters.length <= 16 ? 2 : characters.length <= 33 ? 3 : characters.length <= 48 ? 4 : 5
    const lineLength = Math.ceil(characters.length / lineCount)
    return Array.from({ length: lineCount }, (_, index) => characters.slice(index * lineLength, (index + 1) * lineLength).join('')).filter(Boolean)
  }, [title])
  const maxLineLength = Math.max(...lines.map((line) => Array.from(line).length), 1)
  const titleFontSize = Math.min(maxLineLength > 12 ? 4.6 : 7.2, 40 / maxLineLength)
  const titleSize = title.length > 36 ? 'long' : title.length > 20 ? 'medium' : 'short'
  return (
    <div className={`book-object book-cover-${genre} ${selected ? 'is-selected' : ''} ${className}`} role="img" aria-label={`${data.label}の学び『${title}』${shared ? '、エコーの本に反映済み' : ''}`}>
      <picture className="book-cover-art">
        <img src={GENRE_COVER_IMAGES[genre]} alt="" draggable={false} />
      </picture>
      <div className={`book-inscription title-${titleSize}`} aria-hidden="true">
        <span className="book-cover-kicker">学びのページ</span>
        <span className="book-cover-title" style={{ fontSize: `${titleFontSize}cqw` }}>{lines.map((line, index) => <span key={`${index}-${line}`}>{line}</span>)}</span>
      </div>
      <span className="book-cover-genre" aria-hidden="true">{data.label}</span>
      {shared && <span className="book-ribbon" aria-hidden="true">✦</span>}
    </div>
  )
}

export function Chest({ opening = false, opened = false, design = 'financial-ring' }: { opening?: boolean; opened?: boolean; design?: ChestDesignId }) {
  const artwork = CHEST_DESIGNS[design]
  useEffect(() => {
    for (const layer of ['base', 'lid']) {
      const image = new Image()
      image.src = siteUrl(`echo-archive-images/${design}-${layer}.webp`)
    }
  }, [design])
  return (
    <div className={`chest-object design-${design} genre-${artwork.genre} ${opening ? 'is-opening' : ''} ${opened ? 'is-open' : ''}`} role="img" aria-label={`${artwork.aria}。蓋は本体から完全に取り外せます`}>
      <div className="chest-ground-glow" />
      <div className="chest-artwork">
        <picture className="chest-image chest-base-art">
          <img src={siteUrl(`echo-archive-images/${design}-base.webp`)} alt="" draggable={false} />
        </picture>
        <div className="chest-lid-moving">
          <picture className="chest-image chest-closed-lid-art">
            <img src={siteUrl(`echo-archive-images/${design}-lid.webp`)} alt="" draggable={false} />
          </picture>
        </div>
        <div className="chest-seam-light" />
        <div className="chest-inner-radiance" />
        <div className="chest-emblem-light" />
        <div className="chest-rays" aria-hidden="true">{[-42, -23, 0, 23, 42].map((angle) => <i key={angle} style={{ '--ray-angle': `${angle}deg` } as React.CSSProperties} />)}</div>
        <div className="chest-dust" aria-hidden="true">{CHEST_SPARKS.map((spark, index) => <i key={index} style={{ '--dust-x': `${spark.x}px`, '--dust-y': `${spark.y}px`, '--dust-delay': `${spark.delay}s`, '--dust-duration': `${spark.duration}s` } as React.CSSProperties} />)}</div>
      </div>
    </div>
  )
}

export function Atmosphere({ quiet = false }: { quiet?: boolean }) {
  const stars = useMemo(() => Array.from({ length: 54 }, (_, i) => ({
    left: `${(i * 37.7 + 11) % 100}%`,
    top: `${(i * i * 13.3 + 7) % 76}%`,
    delay: `${(i % 9) * -0.7}s`,
    size: i % 8 === 0 ? 3 : i % 3 === 0 ? 2 : 1,
  })), [])
  return (
    <div className={`atmosphere ${quiet ? 'is-quiet' : ''}`} aria-hidden="true">
      <div className="sky-wash" />
      <div className="stars parallax-far">{stars.map((star, i) => <i key={i} style={{ left: star.left, top: star.top, animationDelay: star.delay, width: star.size, height: star.size }} />)}</div>
      <div className="vignette" />
    </div>
  )
}
