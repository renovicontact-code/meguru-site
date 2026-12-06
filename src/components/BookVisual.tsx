import { useEffect, useMemo, useRef, useState } from 'react'
import type { ComponentProps, CSSProperties } from 'react'
import { Check, ChevronLeft, ChevronRight, LockKeyhole } from 'lucide-react'
import type { Book, GenreId } from '../lib/data'
import { genreOf } from '../lib/data'
import { useEchoText } from '../lib/echo-name'
import { damageMemoryText, isMemoryPageLocked, memoryDamageLevel } from '../lib/echo'
import GenreCover from './GenreCover'

const FIRST_PAGE_CHARACTERS = 120
const CONTINUATION_PAGE_CHARACTERS = 180

export function BookCrest({ genre, size = 42 }: { genre: GenreId; size?: number }) {
  const color = genreOf(genre).color
  const common = {
    fill: 'none',
    stroke: color,
    strokeWidth: 1.5,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  }

  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="book-crest">
      <circle cx="24" cy="24" r="21.5" {...common} opacity=".55" />
      <circle cx="24" cy="24" r="17.5" {...common} opacity=".2" />
      {genre === 'financial' && (
        <g {...common}>
          <circle cx="24" cy="24" r="10" />
          <path d="M19 18.5h10M19 29.5h10M24 14v20M18 24h12" />
        </g>
      )}
      {genre === 'human' && (
        <g {...common}>
          <path d="M24 34V20M24 25c-7 0-10-4-10-10 7 0 10 4 10 10ZM24 29c7 0 11-4 11-11-7 0-11 4-11 11Z" />
          <path d="M18 35h12" />
        </g>
      )}
      {genre === 'relationship' && (
        <g {...common}>
          <path d="M24 34S13 28 13 20.5C13 14 21 12.5 24 18c3-5.5 11-4 11 2.5C35 28 24 34 24 34Z" />
          <path d="M18 24c3-3 9-3 12 0" />
        </g>
      )}
      {genre === 'experience' && (
        <g {...common}>
          <path d="m24 13 3.2 7.8L35 24l-7.8 3.2L24 35l-3.2-7.8L13 24l7.8-3.2L24 13Z" />
          <circle cx="24" cy="24" r="3" />
        </g>
      )}
    </svg>
  )
}

type BookContent = Pick<Book, 'title' | 'body' | 'genre' | 'origin'> & { source?: string }

type BodyPage = {
  kind: 'body'
  index: number
  chunkIndex: number
  text: string
  start: number
  end: number
}

type SourcePage = {
  kind: 'source'
  index: number
}

type ContentPage = BodyPage | SourcePage

function splitBody(body: string): BodyPage[] {
  const pages: BodyPage[] = []
  let offset = 0
  let chunkIndex = 0

  do {
    const capacity = chunkIndex === 0 ? FIRST_PAGE_CHARACTERS : CONTINUATION_PAGE_CHARACTERS
    const text = body.slice(offset, offset + capacity)
    pages.push({
      kind: 'body',
      index: chunkIndex,
      chunkIndex,
      text,
      start: offset,
      end: offset + text.length,
    })
    offset += text.length
    chunkIndex += 1
  } while (offset < body.length)

  return pages
}

type PagedBookProps = {
  book: BookContent
  writing: boolean
  binding: boolean
  reducedMotion: boolean
  onTitleChange?: (value: string) => void
  onBodyChange?: (value: string) => void
  onSourceChange?: (value: string) => void
  onBindingComplete?: () => void
  memoryId?: string
  memoryVitality?: number
}

function PagedBook({
  book,
  writing,
  binding,
  reducedMotion,
  onTitleChange,
  onBodyChange,
  onSourceChange,
  onBindingComplete,
  memoryId,
  memoryVitality,
}: PagedBookProps) {
  const echoText = useEchoText()
  const [currentSpread, setCurrentSpread] = useState(0)
  const [turning, setTurning] = useState<'next' | 'prev' | null>(null)
  const pendingFocusPage = useRef<number | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const timers = useRef<number[]>([])
  const genre = genreOf(book.genre)
  const damageLevel = memoryId && memoryVitality !== undefined && !writing ? memoryDamageLevel(memoryVitality) : 'intact'

  const bodyPages = useMemo(() => splitBody(book.body), [book.body])
  const contentPages = useMemo<ContentPage[]>(() => {
    const pages: ContentPage[] = [...bodyPages]
    if (writing || onSourceChange || book.source) pages.push({ kind: 'source', index: pages.length })
    return pages
  }, [bodyPages, book.source, onSourceChange, writing])

  const spreads = useMemo<Array<[ContentPage | null, ContentPage | null]>>(() => {
    const result: Array<[ContentPage | null, ContentPage | null]> = [[null, contentPages[0]]]
    for (let index = 1; index < contentPages.length; index += 2) {
      result.push([contentPages[index], contentPages[index + 1] ?? null])
    }
    return result
  }, [contentPages])

  useEffect(() => () => {
    timers.current.forEach((timer) => window.clearTimeout(timer))
  }, [])

  const activeSpread = Math.min(currentSpread, Math.max(0, spreads.length - 1))

  useEffect(() => {
    const pageIndex = pendingFocusPage.current
    if (pageIndex === null) return
    const field = rootRef.current?.querySelector<HTMLTextAreaElement>(`[data-content-page="${pageIndex}"] textarea`)
    if (!field) return
    field.focus()
    field.setSelectionRange(field.value.length, field.value.length)
    pendingFocusPage.current = null
  }, [activeSpread, contentPages, turning])

  const focusPage = (pageIndex: number) => {
    const targetSpread = pageIndex === 0 ? 0 : Math.ceil(pageIndex / 2)
    if (targetSpread === activeSpread) {
      pendingFocusPage.current = pageIndex
      return
    }
    if (turning) return

    const direction = targetSpread > activeSpread ? 'next' : 'prev'
    pendingFocusPage.current = pageIndex
    if (reducedMotion) {
      setCurrentSpread(targetSpread)
      return
    }

    setTurning(direction)
    timers.current.push(window.setTimeout(() => setCurrentSpread(targetSpread), 210))
    timers.current.push(window.setTimeout(() => setTurning(null), 460))
  }

  const turnTo = (target: number) => {
    if (turning || target < 0 || target >= spreads.length || target === activeSpread) return
    if (reducedMotion) {
      setCurrentSpread(target)
      return
    }
    setTurning(target > activeSpread ? 'next' : 'prev')
    timers.current.push(window.setTimeout(() => setCurrentSpread(target), 210))
    timers.current.push(window.setTimeout(() => setTurning(null), 460))
  }

  const updateBodyPage = (page: BodyPage, value: string, caretPosition: number) => {
    const nextBody = `${book.body.slice(0, page.start)}${value}${book.body.slice(page.end)}`
    const nextPages = splitBody(nextBody)
    const sourcePageCount = contentPages.length - bodyPages.length
    const nextSpreadCount = Math.max(1, Math.ceil((nextPages.length + sourcePageCount) / 2))
    const wasLastPage = page.chunkIndex === bodyPages.length - 1
    const wasAtBookEnd = page.end === book.body.length
    const caretWasAtEnd = caretPosition === value.length
    onBodyChange?.(nextBody)
    setCurrentSpread((current) => Math.min(current, nextSpreadCount - 1))

    if (wasLastPage && wasAtBookEnd && caretWasAtEnd && nextPages.length > bodyPages.length) {
      focusPage(nextPages.length - 1)
    }
  }

  const renderPage = (page: ContentPage | null, side: 'left' | 'right') => {
    if (!page) return <div className={`open-page ${side}-page is-blank-page`} aria-hidden="true" />
    const locked = memoryId && memoryVitality !== undefined && !writing
      ? isMemoryPageLocked(memoryId, page.kind, page.index, memoryVitality)
      : false
    const className = `open-page ${side}-page book-content-page ${page.kind === 'source' ? 'is-source-page' : ''} ${locked ? 'is-memory-locked' : ''}`

    if (locked) {
      return (
        <div className={className} data-content-page={page.index} aria-label="生命力の低下により、現在は読めない頁">
          <div className="memory-locked-page">
            <LockKeyhole size={24} strokeWidth={1.4} aria-hidden="true" />
            <span>MEMORY FRAGMENT</span>
            <h3>この頁は、今は読めません</h3>
            <p>{echoText('エコー')}に新しい学びを与えると、欠けた記憶が戻ります。</p>
          </div>
          <span className="book-page-number">{page.index + 1}</span>
        </div>
      )
    }

    if (page.kind === 'source') {
      return (
        <div className={className} data-content-page={page.index}>
          <span className="page-field-label">SOURCE</span>
          <h3>出典・学んだきっかけ</h3>
          {onSourceChange ? (
            <textarea
              className="source-writing-field"
              aria-label="出典・学んだきっかけ、任意"
              value={book.source ?? ''}
              maxLength={120}
              onChange={(event) => onSourceChange(event.target.value)}
              placeholder="例：今日の対話より"
              rows={5}
            />
          ) : (
            <p className="book-page-copy">{book.source}</p>
          )}
          <span className="book-end-mark">echo &amp; me</span>
          <span className="book-page-number">{page.index + 1}</span>
        </div>
      )
    }

    const firstPage = page.chunkIndex === 0
    return (
      <div className={className} data-content-page={page.index}>
        {writing ? (
          <div className={`page-writing-fields ${firstPage ? '' : 'is-continuation'}`}>
            {firstPage && (
              <>
                <span className="page-field-label">TITLE</span>
                <input
                  aria-label="学びのタイトル、必須"
                  value={book.title}
                  maxLength={40}
                  onChange={(event) => onTitleChange?.(event.target.value)}
                  placeholder="タイトルを書く"
                />
              </>
            )}
            <span className="page-field-label body-label">YOUR NOTE</span>
            <textarea
              aria-label={firstPage ? '学びの内容、必須' : `学びの内容、${page.index + 1}ページ目`}
              value={page.text}
              onChange={(event) => updateBodyPage(page, event.target.value, event.target.selectionStart)}
              placeholder={firstPage ? echoText('エコーに教えたい学びを、ここに。') : '続きを、ここに。'}
              rows={firstPage ? 5 : 12}
            />
          </div>
        ) : (
          <div className={`book-reading-fields ${firstPage ? '' : 'is-continuation'}`}>
            {firstPage ? (
              <h3>{memoryId && memoryVitality !== undefined ? damageMemoryText(book.title || '無題の学び', `${memoryId}:title`, memoryVitality, 'title') : (book.title || '無題の学び')}</h3>
            ) : <span className="page-field-label">YOUR NOTE</span>}
            <p className="book-page-copy">{memoryId && memoryVitality !== undefined ? damageMemoryText(page.text, `${memoryId}:body:${page.index}`, memoryVitality) : page.text}</p>
          </div>
        )}
        <span className="book-page-number">{page.index + 1}</span>
      </div>
    )
  }

  const spread = spreads[activeSpread]
  return (
    <>
      <div className={`open-book is-paged ${damageLevel !== 'intact' ? `has-memory-damage memory-damage-${damageLevel}` : ''}`} ref={rootRef}>
        {activeSpread === 0 ? (
          <div className="open-page left-page book-intro-page">
            <BookCrest genre={book.genre} size={44} />
            <span>{genre.label}</span>
            <i />
            <small>{writing ? 'あなたの言葉を、そのままに' : book.origin}</small>
          </div>
        ) : renderPage(spread[0], 'left')}
        <div className="book-spine" />
        {renderPage(spread[1], 'right')}
        {turning && <div className={`page-turn-leaf is-${turning}`} aria-hidden="true"><i /><i /></div>}
      </div>
      {binding && (
        <div className="book-binding-sequence" aria-hidden="true">
          <div
            className="book-binding-target"
            onAnimationEnd={(event) => {
              if (event.animationName === 'bindingBookReceive') onBindingComplete?.()
            }}
          >
            <div className="book-binding-back" />
            <div className="book-binding-front">
              <div className="book-binding-front-inside">
                <BookCrest genre={book.genre} size={44} />
                <span>あなたの言葉を、一冊に</span>
              </div>
              <div className="book-binding-front-outside">
                <GenreCover genre={book.genre} title={book.title || 'あなたの学び'} />
              </div>
            </div>
          </div>
          <div className="book-closing-light">
            <span className="book-light-mist" />
            <span className="book-light-fragment is-main" />
            <span className="book-light-fragment is-left" />
            <span className="book-light-fragment is-right" />
            <span className="book-light-fragment is-top" />
            <span className="book-light-fragment is-bottom" />
            <span className="book-light-sparks"><i /><i /><i /><i /></span>
          </div>
          <div className="floating-letters">
            <span>学</span><span>び</span><span>と</span><span>記</span><span>憶</span>
          </div>
        </div>
      )}
      {spreads.length > 1 && (
        <nav className="book-page-controls" aria-label="本のページ">
          <button type="button" onClick={() => turnTo(activeSpread - 1)} disabled={binding || activeSpread === 0 || Boolean(turning)} aria-label="前のページへ"><ChevronLeft size={18} /></button>
          <span>{activeSpread + 1} / {spreads.length}</span>
          <button type="button" onClick={() => turnTo(activeSpread + 1)} disabled={binding || activeSpread === spreads.length - 1 || Boolean(turning)} aria-label="次のページへ"><ChevronRight size={18} /></button>
        </nav>
      )}
    </>
  )
}

type BookVisualProps = {
  book: BookContent
  open?: boolean
  opening?: boolean
  writing?: boolean
  binding?: boolean
  completed?: boolean
  compact?: boolean
  paginated?: boolean
  reducedMotion?: boolean
  className?: string
  onTitleChange?: (value: string) => void
  onBodyChange?: (value: string) => void
  onSourceChange?: (value: string) => void
  onBindingComplete?: () => void
  memoryId?: string
  memoryVitality?: number
}

export default function BookVisual({
  book,
  open = false,
  opening = false,
  writing = false,
  binding = false,
  completed = false,
  compact = false,
  paginated = false,
  reducedMotion = false,
  className = '',
  onTitleChange,
  onBodyChange,
  onSourceChange,
  onBindingComplete,
  memoryId,
  memoryVitality,
}: BookVisualProps) {
  const echoText = useEchoText()
  const genre = genreOf(book.genre)
  const style = { '--book-accent': genre.color } as CSSProperties
  const memoryDamageClass = memoryId && memoryVitality !== undefined && memoryDamageLevel(memoryVitality) !== 'intact'
    ? `has-memory-damage memory-damage-${memoryDamageLevel(memoryVitality)}`
    : ''

  return (
    <div
      className={`book-object ${open ? 'is-open' : ''} ${writing ? 'is-writing' : ''} ${binding ? 'is-binding' : ''} ${completed ? 'is-complete' : ''} ${compact ? 'is-compact' : ''} ${paginated ? 'has-pages' : ''} ${memoryDamageClass} ${className}`}
      style={style}
      aria-label={`${genre.label}の学びの書、${book.title || '無題'}`}
    >
      <div className="book-aura" />
      {!open ? (
        <div className="closed-book">
          <GenreCover genre={book.genre} title={book.title || 'あなたの学び'} />
        </div>
      ) : paginated ? (
        <PagedBook
          book={book}
          writing={writing}
          binding={binding}
          reducedMotion={reducedMotion}
          onTitleChange={onTitleChange}
          onBodyChange={onBodyChange}
          onSourceChange={onSourceChange}
          onBindingComplete={onBindingComplete}
          memoryId={memoryId}
          memoryVitality={memoryVitality}
        />
      ) : (
        <div className={`open-book ${opening ? 'is-opening' : ''}`}>
          <div className="open-page left-page">
            <BookCrest genre={book.genre} size={compact ? 30 : 44} />
            <span>{genre.label}</span>
            <i />
            <small>{writing ? 'あなたの言葉を、そのままに' : book.origin}</small>
          </div>
          <div className="book-spine" />
          <div className="open-page right-page">
            {writing ? (
              <div className="page-writing-fields">
                <span className="page-field-label">TITLE</span>
                <input
                  aria-label="学びのタイトル、必須"
                  value={book.title}
                  maxLength={40}
                  onChange={(event) => onTitleChange?.(event.target.value)}
                  placeholder="タイトルを書く"
                />
                <span className="page-field-label body-label">YOUR NOTE</span>
                <textarea
                  aria-label="学びの内容、必須"
                  value={book.body}
                  maxLength={600}
                  onChange={(event) => onBodyChange?.(event.target.value)}
                  placeholder={echoText('エコーに教えたい学びを、ここに。')}
                  rows={5}
                />
              </div>
            ) : (
              <>
                <h3>{book.title || 'タイトルがここに入ります'}</h3>
                <p>{book.body || echoText('エコーに教えたい学びを、一文から書いてみましょう。')}</p>
                {book.source && <small>出典・きっかけ：{book.source}</small>}
              </>
            )}
            <span className="handwritten-mark">echo &amp; me</span>
          </div>
          {opening && (
            <div className="opening-cover" aria-hidden="true">
              <GenreCover genre={book.genre} title={book.title || 'あなたの学び'} />
            </div>
          )}
          {binding && (
            <div className="floating-letters" aria-hidden="true">
              <span>学</span><span>び</span><span>と</span><span>記</span><span>憶</span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

type ClosedBookGiftSceneProps = {
  book: BookContent
  stage: number
  recipientSrc: string
  recipientAlt: string
  recipientClassName?: string
  recipientWrapperClassName?: string
  receivedLabel?: string
  onRecipientError?: ComponentProps<'img'>['onError']
}

// エコーとドラゴンの贈与で、閉じた本の動き・光・粒子・受け取り表示を共有する。
export function ClosedBookGiftScene({
  book,
  stage,
  recipientSrc,
  recipientAlt,
  recipientClassName = '',
  recipientWrapperClassName = '',
  receivedLabel = '受け取ったよ',
  onRecipientError,
}: ClosedBookGiftSceneProps) {
  return (
    <main className="gift-scene">
      <div className="gift-radiance" aria-hidden="true" />
      <div className={`gift-echo-wrap ${recipientWrapperClassName}`}>
        <div className="gift-echo-light" />
        <img
          className={`gift-echo ${recipientClassName}`}
          src={recipientSrc}
          alt={recipientAlt}
          decoding="async"
          draggable={false}
          onError={onRecipientError}
        />
        <div className="gift-ground" />
      </div>
      <div className="gift-book-wrap">
        <BookVisual book={book} completed={stage >= 4} />
      </div>
      <div className="gift-trail" aria-hidden="true">
        {Array.from({ length: 18 }, (_, index) => <i key={index} style={{ '--particle': index } as CSSProperties} />)}
      </div>
      <div className={`gift-received ${stage >= 3 ? 'visible' : ''}`}><Check size={15} /> {receivedLabel}</div>
    </main>
  )
}
