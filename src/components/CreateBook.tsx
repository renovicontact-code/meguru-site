import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, Check, X } from 'lucide-react'
import BookVisual from './BookVisual'
import BookOpeningCeremony from './BookOpeningCeremony'
import BookshelfSelector from './BookshelfSelector'
import AtmosphereCanvas from './AtmosphereCanvas'
import type { Book, GenreId } from '../lib/data'
import { todayLabel } from '../lib/data'
import { playBookSound, playUiPhrase } from '../lib/sound'
import { useEchoText } from '../lib/echo-name'

type CreateBookProps = {
  soundOn: boolean
  reduced: boolean
  initialDraft?: { genre: GenreId; title: string; source: string } | null
  completionLabel?: string
  onCancel: () => void
  onBound: (book: Book) => void
  onTeach: (book: Book) => void
  onLater: () => void
}

export default function CreateBook({ soundOn, reduced, initialDraft = null, completionLabel, onCancel, onBound, onTeach, onLater }: CreateBookProps) {
  const echoText = useEchoText()
  const [step, setStep] = useState(initialDraft ? 1 : 0)
  const [genre, setGenre] = useState<GenreId>(initialDraft?.genre ?? 'experience')
  const [showOpening, setShowOpening] = useState(false)
  const [withdrawing, setWithdrawing] = useState<GenreId | null>(null)
  const [openSequence, setOpenSequence] = useState(0)
  const [title, setTitle] = useState(initialDraft?.title ?? '')
  const [body, setBody] = useState('')
  const [source, setSource] = useState(initialDraft?.source ?? '')
  const [error, setError] = useState('')
  const [binding, setBinding] = useState(false)
  const [created, setCreated] = useState<Book | null>(null)
  const timerRef = useRef<number | null>(null)
  const withdrawalTimerRef = useRef<number | null>(null)
  const bindingCompleteRef = useRef(false)

  useEffect(() => () => {
    if (timerRef.current) window.clearTimeout(timerRef.current)
    if (withdrawalTimerRef.current) window.clearTimeout(withdrawalTimerRef.current)
  }, [])

  const draft = { title, body, genre, origin: '自分で作った' as const, source }

  const startWriting = (nextGenre: GenreId) => {
    if (withdrawing) return
    setGenre(nextGenre)
    setError('')
    playBookSound(soundOn, 'take')

    if (reduced) {
      setShowOpening(true)
      return
    }

    setWithdrawing(nextGenre)
    withdrawalTimerRef.current = window.setTimeout(() => {
      setShowOpening(true)
    }, 760)
  }

  const finishOpening = useCallback(() => {
    setShowOpening(false)
    setWithdrawing(null)
    setOpenSequence((current) => current + 1)
    setStep(1)
  }, [])

  const returnToGenres = () => {
    setWithdrawing(null)
    setOpenSequence((current) => current + 1)
    setStep(0)
  }

  const validateAndContinue = () => {
    if (!title.trim() || !body.trim()) {
      setError('タイトルと学びの内容を書いてください。')
      return
    }
    setError('')
    setStep(2)
  }

  const returnToWriting = () => {
    setOpenSequence((current) => current + 1)
    setStep(1)
  }

  const updateTitle = (value: string) => {
    setTitle(value)
    if (error) setError('')
  }

  const updateBody = (value: string) => {
    setBody(value)
    if (error) setError('')
  }

  const completeBinding = useCallback(() => {
    if (bindingCompleteRef.current) return
    bindingCompleteRef.current = true
    if (timerRef.current) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    const book: Book = {
      id: `original-${Date.now()}`,
      title,
      body,
      source: source || undefined,
      genre,
      origin: '自分で作った',
      date: todayLabel(),
    }
    setCreated(book)
    onBound(book)
    setBinding(false)
    setStep(3)
  }, [body, genre, onBound, source, title])

  const bindBook = () => {
    if (binding) return
    bindingCompleteRef.current = false
    setBinding(true)
    playUiPhrase(soundOn, 'create')
    if (reduced) completeBinding()
    else timerRef.current = window.setTimeout(completeBinding, 5000)
  }

  return (
    <>
      {step === 0 && (
        <main className="bookshelf-workspace" inert={showOpening} aria-hidden={showOpening ? true : undefined}>
          <AtmosphereCanvas reduced={reduced} />
          <header className="bookshelf-topbar">
            <button type="button" className="back-button" onClick={onCancel}><X size={18} /><span>閉じる</span></button>
            <span>学びの書をつくる</span>
          </header>
          <section className="bookshelf-stage" aria-labelledby="bookshelf-title">
            <div className="bookshelf-heading">
              <span>THE LEARNING SHELF</span>
              <h1 id="bookshelf-title">開く一冊を選ぶ</h1>
            </div>
            <BookshelfSelector withdrawing={withdrawing} onSelect={startWriting} />
          </section>
        </main>
      )}

      {step === 1 && (
        <main className="minimal-writing-workspace" inert={showOpening} aria-hidden={showOpening ? true : undefined}>
          <AtmosphereCanvas reduced={reduced} />
          <header className="minimal-writing-topbar">
            <div className="minimal-writing-nav">
              <button type="button" className="minimal-writing-icon" onClick={returnToGenres} aria-label="本棚へ戻って本を選び直す"><ArrowLeft size={19} /></button>
              <button type="button" className="back-button" onClick={onCancel}><X size={18} /><span>閉じる</span></button>
            </div>
          </header>
          <section className="minimal-writing-stage" aria-label="開いた学びの書に直接記入">
            <button type="button" className="primary-light-button book-primary-action is-above" onClick={validateAndContinue}>確認へ <ArrowRight size={17} /></button>
            <BookVisual
              key={`writing-${genre}-${openSequence}`}
              book={draft}
              open
              writing
              paginated
              reducedMotion={reduced}
              onTitleChange={updateTitle}
              onBodyChange={updateBody}
              onSourceChange={setSource}
            />
            {error && <p className="minimal-writing-error" role="alert">{error}</p>}
          </section>
        </main>
      )}

      {step >= 2 && (
        <main className={`minimal-writing-workspace minimal-review-workspace ${step === 3 ? 'is-created' : ''}`}>
          <AtmosphereCanvas reduced={reduced} />
          <header className="minimal-writing-topbar">
            <div className="minimal-writing-nav">
              {step === 2 ? (
                <>
                  <button type="button" className="minimal-writing-icon" onClick={returnToWriting} disabled={binding} aria-label="頁に戻って修正"><ArrowLeft size={19} /></button>
                  <button type="button" className="back-button" onClick={onCancel} disabled={binding}><X size={18} /><span>閉じる</span></button>
                </>
              ) : (
                <button type="button" className="back-button" onClick={onLater}><BookOpen size={18} /><span>本棚へ</span></button>
              )}
            </div>
          </header>
          <section
            className="minimal-writing-stage"
            aria-label={step === 2 ? '本をめくって内容を確認' : '完成した学びの書'}
          >
            <div className={`review-heading ${step === 3 ? 'is-created' : ''}`}>
              <span>{step === 2 ? <><Check size={14} /> 確認画面</> : 'YOUR ORIGINAL BOOK'}</span>
              <h1>{step === 2 ? (binding ? '学びを光にして、綴じています' : 'この内容で、本にしますか？') : '学びの書ができました'}</h1>
            </div>
            {step === 2 && (
              <div className={`review-book-actions ${binding ? 'is-binding' : ''}`} aria-hidden={binding}>
                <button type="button" className="book-primary-action review-continue-button" onClick={returnToWriting} disabled={binding}>
                  記入を続ける
                </button>
                <button type="button" className="primary-light-button book-primary-action" onClick={bindBook} disabled={binding}>
                  {binding ? '綴じています…' : '本にする'} {!binding && <BookOpen size={17} />}
                </button>
              </div>
            )}
            <BookVisual
              key={created ? 'created-book' : `review-${genre}-${openSequence}`}
              book={created ?? draft}
              open={step === 2}
              paginated={step === 2}
              binding={binding}
              completed={step === 3}
              reducedMotion={reduced}
              className={step === 3 ? 'created-book-visual' : 'review-book-visual'}
              onBindingComplete={completeBinding}
              onSourceChange={step === 2 && !binding ? setSource : undefined}
            />
            {step === 3 && created && (
              <button type="button" className="primary-light-button book-primary-action is-below" onClick={() => onTeach(created)}>{completionLabel ?? echoText('エコーに教える')} <ArrowRight size={17} /></button>
            )}
          </section>
        </main>
      )}

      {showOpening && (
        <BookOpeningCeremony genre={genre} reduced={reduced} soundOn={soundOn} onComplete={finishOpening} />
      )}
    </>
  )
}
