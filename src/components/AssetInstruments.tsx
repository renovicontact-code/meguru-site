import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { GenreId } from '../lib/data'
import { GENRES, dominantGenre } from '../lib/data'
import { useEchoText } from '../lib/echo-name'

function AnimatedValue({ value, reduced }: { value: number; reduced: boolean }) {
  const [display, setDisplay] = useState(value)
  const displayRef = useRef(value)

  useEffect(() => {
    if (reduced) {
      displayRef.current = value
      setDisplay(value)
      return
    }
    const from = displayRef.current
    const difference = value - from
    const start = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / 650)
      const eased = 1 - Math.pow(1 - progress, 3)
      const next = Math.round(from + difference * eased)
      displayRef.current = next
      setDisplay(next)
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value, reduced])

  return <>{display}</>
}

type AssetInstrumentsProps = {
  stats: Record<GenreId, number>
  reduced?: boolean
  compact?: boolean
}

export default function AssetInstruments({ stats, reduced = false, compact = false }: AssetInstrumentsProps) {
  const echoText = useEchoText()
  const leading = dominantGenre(stats)

  return (
    <section className={`asset-instruments ${compact ? 'is-compact' : ''}`} aria-label={echoText('エコーの資産パラメーター')}>
      <div className="instruments-heading">
        <span>育っている資産</span>
        <small>ECHO'S GROWTH</small>
      </div>
      <div className="instruments-grid">
        {GENRES.map((genre) => {
          const value = stats[genre.id]
          const progress = Math.min(100, Math.max(0, value))
          const angle = (progress / 100) * Math.PI * 2 - Math.PI / 2
          const pointX = 60 + Math.cos(angle) * 42
          const pointY = 60 + Math.sin(angle) * 42
          return (
            <div
              className={`asset-instrument ${leading === genre.id ? 'is-leading' : ''}`}
              key={genre.id}
              style={{ '--instrument-color': genre.color } as CSSProperties}
              role="img"
              aria-label={`${genre.label} ${value}`}
            >
              <div className="instrument-dial">
                <svg viewBox="0 0 120 120" aria-hidden="true">
                  <g className="instrument-ticks">
                    {Array.from({ length: 40 }, (_, index) => (
                      <line
                        key={index}
                        x1="60"
                        y1="5"
                        x2="60"
                        y2={index % 5 === 0 ? 11 : 8.5}
                        transform={`rotate(${index * 9} 60 60)`}
                        className={index % 5 === 0 ? 'major' : ''}
                      />
                    ))}
                  </g>
                  <circle className="instrument-track" cx="60" cy="60" r="42" pathLength="100" />
                  <circle className="instrument-orbit" cx="60" cy="60" r="32" />
                  <circle
                    className="instrument-progress"
                    cx="60"
                    cy="60"
                    r="42"
                    pathLength="100"
                    strokeDasharray="100"
                    strokeDashoffset={100 - progress}
                  />
                  <circle className="instrument-point-halo" cx={pointX} cy={pointY} r="5" />
                  <circle className="instrument-point" cx={pointX} cy={pointY} r="2.2" />
                  <path className="instrument-north" d="m60 16 2 4-2 4-2-4Z" />
                </svg>
                <div className="instrument-reading">
                  <strong><AnimatedValue value={value} reduced={reduced} /></strong>
                  <span>{genre.short}</span>
                </div>
              </div>
              <span className="instrument-caption">{genre.label}{leading === genre.id && <i />}</span>
            </div>
          )
        })}
      </div>
    </section>
  )
}
