import { siteUrl } from '@/lib/site-root'
import { useEffect, useMemo } from 'react'
import { CHEST_DESIGNS, GENRES } from '../data'
import type { ChestDesignId, GenreId } from '../types'
import { useEchoText } from '../../lib/echo-name'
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

export function OpenBook({ genre, shared = false, className = '' }: { genre: GenreId; shared?: boolean; className?: string }) {
  const data = GENRES[genre]
  return (
    <svg className={`open-book-object ${className}`} viewBox="0 0 460 300" role="img" aria-label={`エコーの本に開いた${data.label}の学びのページ`}>
      <defs>
        <linearGradient id="pageLeft" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff9e9" /><stop offset="1" stopColor="#d9cba9" /></linearGradient>
        <linearGradient id="pageRight" x1="1" y1="0" x2="0" y2="1"><stop stopColor="#fff9e9" /><stop offset="1" stopColor="#e2d4b3" /></linearGradient>
        <filter id="openShadow" x="-20%" y="-40%" width="140%" height="190%"><feDropShadow dx="0" dy="18" stdDeviation="13" floodColor="#021b1c" floodOpacity=".45" /></filter>
      </defs>
      <g filter="url(#openShadow)">
        <path d="M230 55C172 23 90 25 29 49v203c66-23 143-17 201 15 58-32 135-38 201-15V49c-61-24-143-26-201 6Z" fill={data.color} />
        <path d="M226 62C169 34 96 33 41 53v185c61-18 132-12 185 13V62Z" fill="url(#pageLeft)" />
        <path d="M234 62c57-28 130-29 185-9v185c-61-18-132-12-185 13V62Z" fill="url(#pageRight)" />
        <path d="M230 59v194" stroke="#9e8a66" strokeOpacity=".55" />
        <path d="M55 68c52-14 107-10 153 8M55 222c52-10 107-6 153 9M405 68c-52-14-107-10-153 8M405 222c-52-10-107-6-153 9" fill="none" stroke="#b5a585" strokeOpacity=".35" />
        {[0, 1, 2, 3, 4, 5].map((n) => <g key={n} stroke="#756b59" strokeOpacity=".32" strokeWidth="2"><path d={`M70 ${104 + n * 17}c42-7 86-4 125 7`} /><path d={`M390 ${104 + n * 17}c-42-7-86-4-125 7`} /></g>)}
        <g transform="translate(203 84)" color={data.color}><Sigil genre={genre} size={54} /></g>
        {shared && <path d="M272 49h21v125l-10.5-9-10.5 9Z" fill="#c9a75d" />}
      </g>
    </svg>
  )
}

export function Echo({ mood = 'calm', className = '' }: { mood?: 'calm' | 'happy' | 'listening'; className?: string }) {
  const echoText = useEchoText()
  return (
    <svg className={`echo-character mood-${mood} ${className}`} viewBox="0 0 340 400" role="img" aria-label={echoText(`エコー${mood === 'happy' ? 'が嬉しそうにしている' : mood === 'listening' ? 'が書に耳を傾けている' : ''}`)}>
      <defs>
        <radialGradient id="echoBody" cx="42%" cy="28%" r="72%"><stop stopColor="#fffdf0" /><stop offset=".55" stopColor="#e9e5cf" /><stop offset="1" stopColor="#a8c7ba" /></radialGradient>
        <linearGradient id="echoEar" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#f6eed6" /><stop offset="1" stopColor="#91b8ad" /></linearGradient>
        <linearGradient id="echoCape" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#387d73" /><stop offset="1" stopColor="#103e40" /></linearGradient>
        <radialGradient id="echoEye"><stop stopColor="#f9d78b" /><stop offset=".65" stopColor="#ba7d3f" /><stop offset="1" stopColor="#3d342a" /></radialGradient>
        <filter id="echoGlow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="8" /></filter>
      </defs>
      <ellipse cx="170" cy="365" rx="79" ry="14" fill="#9de0d3" opacity=".16" filter="url(#echoGlow)" />
      <g className="echo-body">
        <path className="echo-tail" d="M104 280C34 263 25 326 66 337c28 8 45-10 36-25-7-11-25-5-21 7" fill="none" stroke="#c8d9c6" strokeWidth="22" strokeLinecap="round" />
        <path d="M90 269c-20-41-11-112 15-147 17-24 43-36 67-36 54 0 97 42 99 101 2 52-21 110-73 127-43 14-91-3-108-45Z" fill="url(#echoBody)" />
        <path d="M112 121C77 85 83 29 102 17c24 21 43 64 39 94M209 111c8-45 38-84 60-90 11 31 1 86-32 120" fill="url(#echoEar)" />
        <path d="M112 93c-14-24-12-48-7-58 14 18 23 39 25 62M224 98c8-26 22-46 34-57 0 21-7 45-21 65" fill="none" stroke="#bb9f80" strokeOpacity=".48" strokeWidth="8" strokeLinecap="round" />
        <path d="M94 221c26 17 51 22 77 22 31 0 62-10 86-29l17 63c-28 31-62 43-99 38-43-5-70-25-86-55Z" fill="url(#echoCape)" />
        <path d="M89 221c26 17 53 24 82 24 32 0 63-11 86-31" fill="none" stroke="#d4b971" strokeWidth="5" />
        <path d="m168 239 9 12-9 13-9-13Z" fill="#e2c373" />
        <path d="M111 278c-14 8-26 26-26 40 13 4 29-4 39-18M232 276c17 5 28 19 31 34-13 7-29 0-39-12" fill="url(#echoBody)" />
        <path d="M142 307c-7 15-8 33-4 45 12 3 24-1 29-9l2-31M200 304c9 13 13 29 10 43-12 5-24 1-30-7l-3-29" fill="url(#echoBody)" />
        <g className="echo-eyes">
          {mood === 'happy' ? <g fill="none" stroke="#4b4639" strokeWidth="7" strokeLinecap="round"><path d="M119 161q16-17 32 0M191 161q16-17 32 0" /></g> : <g><ellipse cx="136" cy="157" rx="17" ry="22" fill="url(#echoEye)" /><ellipse cx="207" cy="157" rx="17" ry="22" fill="url(#echoEye)" /><ellipse cx="139" cy="154" rx="6" ry="10" fill="#233b37" /><ellipse cx="210" cy="154" rx="6" ry="10" fill="#233b37" /><circle cx="131" cy="148" r="5" fill="#fffbe8" /><circle cx="202" cy="148" r="5" fill="#fffbe8" /><circle cx="142" cy="166" r="2.5" fill="#fffbe8" /><circle cx="213" cy="166" r="2.5" fill="#fffbe8" /></g>}
        </g>
        <path d={mood === 'happy' ? 'M159 188q13 16 26 0' : 'M163 188q9 8 18 0'} fill="none" stroke="#71604f" strokeWidth="4" strokeLinecap="round" />
        <ellipse cx="111" cy="185" rx="15" ry="7" fill="#d99d88" opacity=".25" /><ellipse cx="231" cy="185" rx="15" ry="7" fill="#d99d88" opacity=".25" />
        <path d="m171 102 4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1Z" fill="#c7a75c" />
        <circle className="echo-star" cx="274" cy="156" r="4" fill="#f7db8d" /><circle className="echo-star delay" cx="68" cy="183" r="3" fill="#b7eee0" />
      </g>
    </svg>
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
      <svg className="world-art" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id="moonGlow"><stop stopColor="#e5e7c4" stopOpacity=".5" /><stop offset=".45" stopColor="#9fc9bd" stopOpacity=".16" /><stop offset="1" stopColor="#6bb4aa" stopOpacity="0" /></radialGradient>
          <linearGradient id="island" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#245450" /><stop offset="1" stopColor="#062c30" stopOpacity="0" /></linearGradient>
          <linearGradient id="waterfall" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#b8e3d4" stopOpacity=".35" /><stop offset="1" stopColor="#a3d9ce" stopOpacity="0" /></linearGradient>
          <filter id="soft"><feGaussianBlur stdDeviation="9" /></filter>
        </defs>
        <g className="parallax-far">
          <circle cx="1210" cy="235" r="280" fill="url(#moonGlow)" />
          <circle cx="1210" cy="235" r="98" fill="#d9dfc5" opacity=".8" />
          <circle cx="1174" cy="208" r="98" fill="#174b49" opacity=".36" />
          <path d="M0 640 180 500l105 53 149-129 155 137 157-80 180 119 180-168 190 127 204-93v534H0Z" fill="#0b393b" opacity=".35" />
          <path d="M0 733 183 602l168 75 196-128 189 152 188-98 177 89 209-133 190 88 200-65v418H0Z" fill="#082f33" opacity=".55" />
        </g>
        <g className="parallax-mid" opacity=".72">
          <path d="M80 730V294c0-126 93-211 205-211s205 85 205 211v438h-38V300c0-105-74-178-167-178S118 195 118 300v430Z" fill="#174a47" />
          <path d="M114 730V302c0-99 72-165 171-165s171 66 171 165v428" fill="none" stroke="#5c8475" strokeOpacity=".25" strokeWidth="3" />
          <path d="M62 290h446M48 727h462" stroke="#1d504b" strokeWidth="18" />
          <path d="M137 185c45-85 250-112 316 10" fill="none" stroke="#799386" strokeOpacity=".2" strokeWidth="8" />
          <path d="M1330 720V382c0-83 61-139 134-139 45 0 83 18 108 51v-28h28v454h-35V395c0-70-43-116-101-116-59 0-99 44-99 111v330Z" fill="#164845" />
          <path d="M1320 719h280" stroke="#1d504b" strokeWidth="18" />
          <g fill="none" stroke="#8daf9c" strokeOpacity=".45" strokeWidth="2"><path d="M878 247q18-14 36 0 18-14 36 0M940 307q12-10 24 0 12-10 24 0M740 191q10-8 20 0 10-8 20 0" /></g>
        </g>
        <g className="parallax-near">
          <path d="M-100 860c197-90 388-94 582-21 84 32 144 89 190 161H-100Z" fill="#05292d" />
          <path d="M1088 865c168-89 361-82 512-20v155h-552c8-50 20-97 40-135Z" fill="#05282c" />
          <path d="M1300 744c73-22 145-18 206 8-44 15-75 33-100 57-41-29-72-44-106-65Z" fill="#1d514d" />
          <path d="m1300 744 106 65-43 107-65-92Z" fill="url(#island)" />
          <path d="M1395 765h14l-6 186h-14Z" fill="url(#waterfall)" />
          <path d="M54 816c96-38 185-40 273-8-49 18-88 42-117 73-53-30-103-47-156-65Z" fill="#1a4c49" />
          <path d="m54 816 156 65-51 119-71-105Z" fill="url(#island)" />
          <g stroke="#49766a" strokeOpacity=".38" fill="none"><path d="M151 814q-3-69 19-103M170 760q-29-23-44-15M166 740q24-28 42-22M1452 753q4-55-12-87M1447 714q25-23 42-16" /></g>
        </g>
      </svg>
      <div className="mist mist-one" /><div className="mist mist-two" />
      <div className="vignette" />
    </div>
  )
}
