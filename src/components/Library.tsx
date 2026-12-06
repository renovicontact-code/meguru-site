import { useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, Feather, Plus } from 'lucide-react'
import BookVisual, { BookCrest } from './BookVisual'
import type { Book } from '../lib/data'
import { genreOf } from '../lib/data'
import { useEchoText } from '../lib/echo-name'

type LibraryProps = {
  books: Book[]
  dragonMode?: boolean
  givenBookIds?: string[]
  onBack: () => void
  onCreate: () => void
  onTeach: (book: Book) => void
}

export default function Library({ books, dragonMode = false, givenBookIds = [], onBack, onCreate, onTeach }: LibraryProps) {
  const echoText = useEchoText()
  const [selectedId, setSelectedId] = useState(books[0]?.id ?? '')
  const selected = books.find((book) => book.id === selectedId) ?? books[0]
  const selectedGiven = selected ? givenBookIds.includes(selected.id) : false

  return (
    <main className="archive-workspace library-workspace">
      <header className="archive-header">
        <button type="button" className="back-button" onClick={onBack}><ArrowLeft size={18} /> {dragonMode ? 'ドラゴンのもとへ' : echoText('エコーのもとへ')}</button>
        <button type="button" className="secondary-dark-button" onClick={onCreate}><Plus size={17} /> {dragonMode ? 'コンテンツで学ぶ' : '新しい書をつくる'}</button>
      </header>
      <div className="archive-title-row">
        <div><span className="section-kicker">LEARNING LIBRARY</span><h1>学びの書</h1></div>
        <p>{books.length}冊の本が、次の対話を待っています。</p>
      </div>
      <div className="library-layout">
        <section className="archive-list" aria-label="本の一覧">
          {books.map((book, index) => (
            <button type="button" key={book.id} className={`book-list-row ${selected?.id === book.id ? 'selected' : ''}`} onClick={() => setSelectedId(book.id)}>
              <span className="list-number">{String(index + 1).padStart(2, '0')}</span>
              <BookCrest genre={book.genre} size={38} />
              <span className="list-book-copy">
                <strong>{book.title}</strong>
                <small>{genreOf(book.genre).label} · {book.origin}</small>
              </span>
              <ArrowRight size={17} />
            </button>
          ))}
        </section>
        {selected && (
          <section className="library-detail" aria-label="選択した本の詳細">
            <div className="library-book-stage">
              <BookVisual key={selected.id} book={selected} open compact paginated />
            </div>
            <div className="library-detail-copy">
              <span className="section-kicker" style={{ color: genreOf(selected.genre).color }}>{genreOf(selected.genre).label}</span>
              <h2>{selected.title}</h2>
              <p>{selected.body}</p>
              <div className="book-provenance">
                {selected.origin === '自分で作った' ? <Feather size={16} /> : <BookOpen size={16} />}
                <span>{selected.origin} · {selected.date}</span>
              </div>
              {selected.source && <small>出典・きっかけ：{selected.source}</small>}
              {dragonMode && selectedGiven && <p className="dragon-book-already-given" role="status">この本は、すでにドラゴンに与えています。</p>}
              <button type="button" className="primary-dark-button full-button" onClick={() => onTeach(selected)} disabled={selectedGiven}>
                {dragonMode ? (selectedGiven ? '贈与済みの学びの書' : 'この学びの書をドラゴンに与える') : echoText('この本をエコーに教える')} <ArrowRight size={18} />
              </button>
            </div>
          </section>
        )}
      </div>
    </main>
  )
}
