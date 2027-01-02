import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { keepFinger } from '../../lib/keep-finger'
import { ASSET_INK } from '../data'
import type { ChapterMark } from './bookPages'
import type { ReaderPage } from './bookTypes'
import Phrases from './Phrases'
import { clamp } from './turnShape'

// 本の下の帯：本の全体を動けるつまみ（四つの資産の色）と、いま何ページ目か。その下（広い画面と、横にした電話では左右）に、目次・一覧などのボタン。
// いつも出しておく（自動でも、押しても、かくさない）。

/** キーでつまみを動かしたとき、手が止まってから本をめくるまでの長さ（ms） */
const KEY_REST = 380
/** しおりひもの印に吸いつく幅（px） */
const NEAR = 9

export type BarItem = { id: string; icon: ReactNode; label: string; name: string; onPress: () => void; sound?: string; pressed?: boolean; dim?: boolean }

type Props = {
  pages: readonly ReaderPage[]
  chapters: readonly ChapterMark[]
  /** いま見えているページ（見開きなら二枚。はじめとおわり） */
  open: readonly [number, number]
  /** しおりひもをはさんだページ */
  ribbon: number | null
  /** つまみをはなした */
  onSeek: (index: number) => void
  items: readonly BarItem[]
}

/** 「題 初級」のような名前（あいだは全角の空白）を、題と、そのほかに分ける */
function namesOf(page: ReaderPage, chapters: readonly ChapterMark[]): { title: string; detail: string } {
  const cut = page.label.lastIndexOf('\u3000')
  const chapter = chapters.find((item) => item.genre === page.chapter)
  if (cut < 0 || !chapter) return { title: page.label, detail: '' }
  return { title: page.label.slice(0, cut), detail: `${chapter.label}・${page.label.slice(cut + 1)}` }
}

export default function BookBar({ pages, chapters, open, ribbon, onSeek, items }: Props) {
  const rail = useRef<HTMLDivElement>(null)
  /** つまみを動かしているあいだの、行き先のページ */
  const [aim, setAim] = useState<number | null>(null)
  /** マウスを乗せているところのページ */
  const [hover, setHover] = useState<number | null>(null)
  const dragging = useRef(false)
  const rest = useRef(0)
  useEffect(() => () => window.clearTimeout(rest.current), [])
  useEffect(() => keepFinger(rail.current), [])

  const count = pages.length
  const [first, last] = open
  const at = aim ?? first
  const middle = (aim === null ? (first + last) / 2 : aim) + 0.5
  const shown = aim ?? hover
  const names = shown === null || !pages[shown] ? null : namesOf(pages[shown], chapters)
  const share = (value: number) => `${(value / Math.max(1, count)) * 100}%`

  const pageAt = (x: number) => {
    const box = rail.current?.getBoundingClientRect()
    if (!box || !box.width) return first
    const point = clamp((x - box.left) / box.width, 0, 1)
    if (ribbon !== null && Math.abs(point * box.width - ((ribbon + 0.5) / count) * box.width) < NEAR) return ribbon
    const index = Math.min(count - 1, Math.floor(point * count))
    // ページが多くて、指では一枚ずつ選べない本では、そのテーマのはじめのページに合わせる
    if (count / box.width < 0.55) return index
    const theme = pages[index].section.split(':')[0]
    let start = index
    while (start > 0 && pages[start - 1].section.split(':')[0] === theme) start -= 1
    return start
  }
  const settle = (index: number | null) => {
    dragging.current = false
    setAim(null)
    if (index !== null && (index < first || index > last)) onSeek(index)
  }
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button > 0 || !event.isPrimary) return
    window.clearTimeout(rest.current)
    dragging.current = true
    setHover(null)
    setAim(pageAt(event.clientX))
    try { event.currentTarget.setPointerCapture(event.pointerId) } catch { /* つかめなくても、動きは受けとれる */ }
  }
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (dragging.current) setAim(pageAt(event.clientX))
    else if (event.pointerType === 'mouse') setHover(pageAt(event.clientX))
  }
  const onKeyDown = (event: KeyboardEvent) => {
    const step = last - first + 1
    const chapterStart = (way: 1 | -1) => {
      const stops = [0, ...chapters.map((item) => item.first), count - 1]
      return (way > 0 ? stops.find((stop) => stop > at) : stops.reverse().find((stop) => stop < at)) ?? at
    }
    const next = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? at + step
      : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? at - step
      : event.key === 'PageUp' ? chapterStart(1) : event.key === 'PageDown' ? chapterStart(-1)
      : event.key === 'Home' ? 0 : event.key === 'End' ? count - 1 : null
    if (event.key === 'Escape' && aim !== null) { window.clearTimeout(rest.current); settle(null); event.stopPropagation(); return }
    if ((event.key === 'Enter' || event.key === ' ') && aim !== null) { event.preventDefault(); window.clearTimeout(rest.current); settle(aim); return }
    if (next === null) return
    event.preventDefault()
    const index = clamp(next, 0, count - 1)
    setAim(index)
    window.clearTimeout(rest.current)
    rest.current = window.setTimeout(() => settle(index), KEY_REST)
  }

  return (
    <div className="br-bar" data-no-turn>
      <div className="br-seek">
        <div
          ref={rail}
          className={`br-slider${aim === null ? '' : ' is-held'}`}
          role="slider"
          tabIndex={0}
          aria-label="ページを移る"
          aria-valuemin={1}
          aria-valuemax={count}
          aria-valuenow={at + 1}
          aria-valuetext={`${pages[at]?.label ?? ''}、${at + 1}ページ（全部で${count}ページ）`}
          style={{ '--at': share(middle) } as CSSProperties}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={() => { if (dragging.current) settle(aim) }}
          onPointerCancel={() => settle(null)}
          onPointerLeave={() => setHover(null)}
          onKeyDown={onKeyDown}
          onBlur={() => { if (aim !== null && !dragging.current) { window.clearTimeout(rest.current); settle(aim) } }}
        >
          {(['is-rest', 'is-read'] as const).map((layer) => (
            <span key={layer} className={`br-rail ${layer}`}>
              {chapters.length === 0 || chapters[0].first > 0 ? <i style={{ width: share(chapters[0]?.first ?? count) }} /> : null}
              {chapters.map((chapter) => <i key={chapter.genre} style={{ left: share(chapter.first), width: share(chapter.count), background: ASSET_INK[chapter.genre] }} />)}
              {chapters.length > 0 && <i style={{ left: share(chapters[chapters.length - 1].first + chapters[chapters.length - 1].count), right: 0 }} />}
            </span>
          ))}
          {ribbon !== null && <i className="br-ribbon" style={{ left: share(ribbon + 0.5) }} />}
          <i className="br-knob" />
          {names && shown !== null && (
            <span className="br-bubble" aria-hidden="true" style={{ '--spot': (shown + 0.5) / count } as CSSProperties}>
              {(names.detail || shown === ribbon) && <small>{[shown === ribbon ? 'しおり' : '', names.detail].filter(Boolean).join('・')}</small>}
              <b><Phrases text={names.title} /></b>
              <small>{shown + 1}ページ</small>
            </span>
          )}
        </div>
        <span className="br-count" aria-hidden="true"><b>{aim === null && last > first ? `${first + 1}–${last + 1}` : at + 1}</b> / {count}</span>
      </div>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={`br-tool is-${item.id}${item.dim ? ' is-dim' : ''}`}
          data-sfx={item.sound}
          aria-label={item.name}
          aria-pressed={item.pressed}
          aria-disabled={item.dim || undefined}
          onClick={item.onPress}
        >{item.icon}<span>{item.label}</span></button>
      ))}
    </div>
  )
}
