import { useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, Feather, HeartPulse, Search, X } from 'lucide-react'
import AtmosphereCanvas from './AtmosphereCanvas'
import BookVisual, { BookCrest } from './BookVisual'
import type { GenreId, Memory } from '../lib/data'
import { GENRES, genreOf } from '../lib/data'
import { useEchoText } from '../lib/echo-name'
import type { MemoryDamageLevel } from '../lib/echo'
import { damageMemoryText, memoryDamageLevel } from '../lib/echo'

type MemoryArchiveProps = {
  memories: Memory[]
  reduced: boolean
  memoryVitality: number | null
  recentGenres: GenreId[]
  onBack: () => void
  onRestore: () => void
}

const STAR_POSITIONS = [
  { left: 10, top: 66 },
  { left: 24, top: 30 },
  { left: 40, top: 53 },
  { left: 55, top: 20 },
  { left: 69, top: 58 },
  { left: 83, top: 32 },
  { left: 92, top: 70 },
]

const MEMORY_VITALITY_COPY: Record<MemoryDamageLevel, { title: string; body: string }> = {
  intact: {
    title: '記憶は、学びの光に守られています',
    body: '学びが途切れると生命力が下がり、頁に変化が現れます。直近の学びが多い分野ほど、低下は緩やかです。',
  },
  stained: {
    title: '頁に、薄い汚れが出ています',
    body: '本文はまだ読めます。新しい学びを与えると生命力が回復し、頁の汚れも落ちていきます。',
  },
  torn: {
    title: '頁が破れ、言葉が欠けています',
    body: '一部の本文と出典が読めません。記憶の原本は残っているので、学びを与えると修復できます。',
  },
  fading: {
    title: '記憶が、かすれ始めています',
    body: '多くの言葉が欠け、一部の頁が封印されています。別々の分野を学ぶほど、生命力は大きく回復します。',
  },
}

export default function MemoryArchive({ memories, reduced, memoryVitality, recentGenres, onBack, onRestore }: MemoryArchiveProps) {
  const echoText = useEchoText()
  const [activeGenre, setActiveGenre] = useState<GenreId | null>(null)
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState(memories[0]?.id ?? '')
  const normalizedQuery = query.trim().toLocaleLowerCase('ja-JP')
  const showingShelf = activeGenre === null && !normalizedQuery
  const damageLevel = memoryDamageLevel(memoryVitality ?? 100)
  const vitalityCopy = MEMORY_VITALITY_COPY[damageLevel]
  const diversity = new Set(recentGenres).size
  const displayTitle = (memory: Memory) => memoryVitality === null
    ? memory.title
    : damageMemoryText(memory.title, `${memory.id}:title`, memoryVitality, 'title')
  const filtered = useMemo(() => memories.filter((memory) => {
    if (activeGenre && memory.genre !== activeGenre) return false
    if (!normalizedQuery) return true
    const body = memoryVitality !== null && memoryVitality <= 50 ? '' : memory.body
    const source = memoryVitality !== null && memoryVitality <= 50 ? '' : (memory.source ?? '')
    const searchable = [memory.title, body, source, memory.origin, genreOf(memory.genre).label]
      .join('\n')
      .toLocaleLowerCase('ja-JP')
    return searchable.includes(normalizedQuery)
  }), [activeGenre, memories, memoryVitality, normalizedQuery])
  const selected = filtered.find((memory) => memory.id === selectedId) ?? filtered[0]
  const roomTitle = activeGenre ? `${genreOf(activeGenre).label}の記憶` : '四冊をまたいだ検索結果'
  const accent = selected ? genreOf(selected.genre).color : activeGenre ? genreOf(activeGenre).color : '#CAA266'

  const openGenre = (genre: GenreId) => {
    setActiveGenre(genre)
    setQuery('')
    setSelectedId(memories.find((memory) => memory.genre === genre)?.id ?? '')
  }

  const returnToShelf = () => {
    setActiveGenre(null)
    setQuery('')
  }

  return (
    <main className={`archive-workspace memory-workspace ${memoryVitality !== null ? `has-memory-vitality memory-vitality-${damageLevel}` : ''}`} style={{ '--memory-accent': accent } as CSSProperties}>
      <AtmosphereCanvas reduced={reduced} />
      <div className="memory-archive-vignette" aria-hidden="true" />
      <div className="memory-archive-light" aria-hidden="true" />
      <header className="archive-header">
        <button type="button" className="back-button" onClick={onBack}><ArrowLeft size={18} /> {echoText('エコーのもとへ')}</button>
        <span className="archive-count">{memories.length}の記憶</span>
      </header>
      <div className="archive-title-row">
        <div><span className="section-kicker">ECHO'S MEMORY ATLAS</span><h1>{echoText('エコーの記憶')}</h1></div>
        <p>四つの資産の本から、あなたが教えた学びを読み返せます。</p>
      </div>

      {memoryVitality !== null && (
        <section className={`memory-vitality-notice is-${damageLevel}`} aria-label={`エコーの生命力${memoryVitality}、${vitalityCopy.title}`}>
          <div className="memory-vitality-gauge" aria-hidden="true">
            <HeartPulse size={21} />
            <strong>{memoryVitality}</strong><span>/ 100</span>
          </div>
          <div className="memory-vitality-copy">
            <span>VITALITY &amp; MEMORY</span>
            <h2>{vitalityCopy.title}</h2>
            <p>{vitalityCopy.body}</p>
            <small>直近4回の学び：{diversity || 0}分野{diversity >= 3 ? '・生命力の低下は緩やかです' : '・別の分野も学ぶと低下を抑えられます'}</small>
          </div>
          <button type="button" className="memory-vitality-restore" onClick={onRestore}>
            {damageLevel === 'intact' ? '新しい学びを与える' : '学びを与えて修復'}<ArrowRight size={16} />
          </button>
        </section>
      )}

      <div className={`memory-browser-controls ${showingShelf ? 'is-shelf' : ''}`}>
        <div className="memory-search">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={activeGenre ? `${genreOf(activeGenre).label}のタイトル、本文、出典から検索` : '四冊すべてのタイトル、本文、出典から検索'}
            aria-label="記憶をキーワード検索"
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} aria-label="検索をクリア"><X size={17} /></button>
          )}
        </div>
        <p className="memory-search-status" role="status">
          {showingShelf
            ? `四冊に、${memories.length}の学びを収めています`
            : normalizedQuery
              ? `一致する記憶：${filtered.length}件`
              : `この本に収められた学び：${filtered.length}冊`}
        </p>
      </div>

      {showingShelf ? (
        <section className="memory-genre-shelf" aria-labelledby="memory-shelf-title">
          <div className="memory-shelf-intro">
            <span>FOUR BOOKS OF GROWTH</span>
            <h2 id="memory-shelf-title">どの資産の記憶を、ひらきますか</h2>
            <p>表紙を選ぶと、その資産に育ててきた学びの頁がひらかれます。</p>
          </div>
          <div className="memory-genre-grid">
            {GENRES.map((genre) => {
              const count = memories.filter((memory) => memory.genre === genre.id).length
              return (
                <button
                  type="button"
                  className="memory-genre-book"
                  key={genre.id}
                  style={{ '--genre-accent': genre.color } as CSSProperties}
                  onClick={() => openGenre(genre.id)}
                  aria-label={`${genre.label}の記憶の本を開く。${count}の学び`}
                >
                  <span className="memory-genre-visual">
                    <span className="memory-genre-halo" aria-hidden="true" />
                    <BookVisual
                      compact
                      className="memory-genre-tome"
                      book={{
                        title: `${genre.label}の記憶`,
                        body: '',
                        genre: genre.id,
                        origin: '宝箱から',
                      }}
                    />
                    <span className="memory-genre-plinth" aria-hidden="true" />
                  </span>
                  <span className="memory-genre-copy">
                    <small>{genre.emblem}</small>
                    <strong>{genre.label}</strong>
                    <span>{genre.description}</span>
                    <em>{count}の学び<span>本を開く <ArrowRight size={15} /></span></em>
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      ) : (
        <section className="memory-reading-room" aria-label={roomTitle}>
          <div className="memory-reading-toolbar">
            <button type="button" className="memory-shelf-back" onClick={returnToShelf}><ArrowLeft size={17} /> 四冊の記憶へ</button>
            <div>
              <span>{activeGenre ? 'MEMORY VOLUME' : 'SEARCH THE ATLAS'}</span>
              <h2>{roomTitle}</h2>
            </div>
          </div>
          <div className="memory-layout">
            <section className="archive-list memory-list" aria-label={`${roomTitle}の学びの一覧`}>
              {filtered.length > 1 && (
                <div className="memory-constellation-panel">
                  <span>MEMORY CONSTELLATION</span>
                  <div className="memory-constellation-map">
                    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                      {STAR_POSITIONS.slice(0, Math.min(filtered.length, STAR_POSITIONS.length) - 1).map((position, index) => {
                        const next = STAR_POSITIONS[index + 1]
                        return <line key={`${position.left}-${next.left}`} x1={position.left} y1={position.top} x2={next.left} y2={next.top} />
                      })}
                    </svg>
                    {filtered.slice(0, STAR_POSITIONS.length).map((memory, index) => (
                      <button
                        type="button"
                        key={memory.id}
                        className={`memory-star ${selected?.id === memory.id ? 'is-selected' : ''}`}
                        style={{ left: `${STAR_POSITIONS[index].left}%`, top: `${STAR_POSITIONS[index].top}%` }}
                        onClick={() => setSelectedId(memory.id)}
                        aria-label={`この記憶を開く：${memory.title}`}
                      ><i /></button>
                    ))}
                  </div>
                </div>
              )}
              <div className="memory-list-heading"><span>学びの一覧</span><small>{filtered.length}冊</small></div>
              {filtered.map((memory) => (
                <button type="button" key={memory.id} className={`memory-list-row ${selected?.id === memory.id ? 'selected' : ''} ${damageLevel !== 'intact' && memoryVitality !== null ? 'has-damage' : ''}`} onClick={() => setSelectedId(memory.id)}>
                  <span className="memory-date">{memory.taughtAt}</span>
                  <BookCrest genre={memory.genre} size={36} />
                  <span className="memory-list-copy">
                    <strong>{displayTitle(memory)}</strong>
                    <small>{memoryVitality !== null && damageLevel !== 'intact' ? `${damageLevel === 'stained' ? '紙面の汚れ' : damageLevel === 'torn' ? '本文欠損' : '記憶欠損'} · ` : ''}{genreOf(memory.genre).label} · {memory.origin}</small>
                  </span>
                  <ArrowRight className="memory-row-arrow" size={16} />
                </button>
              ))}
              {!filtered.length && (
                <div className="empty-memory">
                  <BookOpen size={26} />
                  <p>{normalizedQuery ? '検索条件に一致する記憶はありません。' : 'この本には、まだ記憶が収められていません。'}</p>
                  {normalizedQuery && <button type="button" className="memory-clear-search" onClick={() => setQuery('')}>検索をクリア</button>}
                </div>
              )}
            </section>
            {selected && (
              <section className="memory-detail memory-book-detail" aria-label={`開いた記憶：${selected.title}`}>
                <div className="library-book-stage memory-book-stage">
                  <div className="memory-book-light" aria-hidden="true" />
                  <BookVisual
                    key={selected.id}
                    book={selected}
                    open
                    paginated
                    reducedMotion={reduced}
                    memoryId={selected.id}
                    memoryVitality={memoryVitality ?? undefined}
                  />
                </div>
                <div className="memory-book-caption">
                  <span className="section-kicker" style={{ color: genreOf(selected.genre).color }}>{genreOf(selected.genre).label}の記憶</span>
                  <h2>{displayTitle(selected)}</h2>
                  <dl className="memory-metadata">
                    <div><dt>教えた日</dt><dd>{selected.taughtAt}</dd></div>
                    <div><dt>入手経路</dt><dd>{selected.origin === '自分で作った' ? <Feather size={15} /> : <BookOpen size={15} />}{selected.origin}</dd></div>
                  </dl>
                  <div className="memory-quote">{memoryVitality !== null && damageLevel !== 'intact'
                    ? '記憶の原本は消えていません。新しい学びを与えて生命力が回復すれば、この頁も再び読めるようになります。'
                    : `「${selected.title}」は、${echoText('エコー')}の中でこれからも育ちます。`}</div>
                </div>
              </section>
            )}
          </div>
        </section>
      )}
      <footer className="prototype-storage-note">この試作では、作成した書と記憶はこのブラウザにだけ保存されます。</footer>
    </main>
  )
}
