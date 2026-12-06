import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, HeartPulse, Sparkles, X } from 'lucide-react'
import AtmosphereCanvas from './AtmosphereCanvas'
import { BookCrest, ClosedBookGiftScene } from './BookVisual'
import type { Book } from '../lib/data'
import { genreOf } from '../lib/data'
import { playUiPhrase } from '../lib/sound'
import { dragonVitalityAppearance } from '../lib/sanctuary'

type DragonGiftProps = {
  book: Book
  previousVitality: number
  soundOn: boolean
  reduced: boolean
  onGive: (book: Book) => number
  onCancel: () => void
  onHome: () => void
  cancelLabel?: string
}

const DRAGON_STAGE_COPY = [
  'あなたの学びの書を、ドラゴンへ',
  '本が、ふたりの距離を結びます',
  'あなたの言葉を、そっと渡します',
  'ドラゴンが、学びを受け取りました',
]

const DIAL_CIRCUMFERENCE = 207.35

export default function DragonGift({ book, previousVitality, soundOn, reduced, onGive, onCancel, onHome, cancelLabel = '本の選択へ戻る' }: DragonGiftProps) {
  const [stage, setStage] = useState<number | null>(null)
  const [vitality, setVitality] = useState(previousVitality)
  const [startingVitality] = useState(previousVitality)
  const savedRef = useRef(false)
  const timersRef = useRef<number[]>([])
  const onGiveRef = useRef(onGive)
  const giving = stage !== null
  const given = stage !== null && stage >= 4
  const recovered = given && vitality >= 100

  useEffect(() => {
    onGiveRef.current = onGive
  }, [onGive])

  const clearTimers = useCallback(() => {
    timersRef.current.forEach(window.clearTimeout)
    timersRef.current = []
  }, [])

  const completeGift = useCallback(() => {
    if (savedRef.current) return
    savedRef.current = true
    setVitality(onGiveRef.current(book))
  }, [book])

  const finish = useCallback(() => {
    clearTimers()
    completeGift()
    setStage(5)
  }, [clearTimers, completeGift])

  const give = () => {
    if (giving) return
    setStage(0)
  }

  const leave = useCallback(() => {
    finish()
    onHome()
  }, [finish, onHome])

  useEffect(() => {
    if (!giving) return
    if (reduced) {
      timersRef.current = [window.setTimeout(finish, 0)]
      return clearTimers
    }
    timersRef.current = [
      window.setTimeout(() => setStage(1), 500),
      window.setTimeout(() => setStage(2), 1300),
      window.setTimeout(() => setStage(3), 2400),
      window.setTimeout(() => { setStage(4); completeGift() }, 3100),
      window.setTimeout(finish, 4200),
    ]
    return clearTimers
  }, [giving, reduced, finish, completeGift, clearTimers])

  useEffect(() => {
    if (stage === 1) playUiPhrase(soundOn, 'teach')
    if (stage === 5) playUiPhrase(soundOn, 'saved')
  }, [stage, soundOn])

  useEffect(() => {
    if (!giving) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') leave()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [giving, leave])

  const initialDragonAppearance = dragonVitalityAppearance(startingVitality)
  const resultingDragonAppearance = dragonVitalityAppearance(Math.min(100, startingVitality + 20))

  useEffect(() => {
    if (resultingDragonAppearance.src === initialDragonAppearance.src) return
    // 確認・贈与アニメーションの間に、結果で表示する姿を読み込んでおく。
    const image = new Image()
    image.decoding = 'async'
    image.setAttribute('fetchpriority', 'low')
    image.src = resultingDragonAppearance.src
  }, [initialDragonAppearance.src, resultingDragonAppearance.src])

  if (giving) {
    const displayedAppearance = dragonVitalityAppearance(given ? vitality : startingVitality)
    const recipientAlt = `${displayedAppearance.alt}。学びの書を受け取${given ? 'った姿' : 'る姿'}`
    const dialOffset = DIAL_CIRCUMFERENCE * (1 - vitality / 100)

    return (
      <div className={`teaching-overlay gift-teaching dragon-gift-ritual teaching-stage-${stage}`} role="dialog" aria-modal="true" aria-label="ドラゴンに学びの書を与える">
        <AtmosphereCanvas reduced={reduced} />
        <div className="teaching-vignette" />
        <button type="button" className="round-icon-button teaching-close" onClick={leave} aria-label="贈与を終了してすみかへ戻る">
          <X size={20} />
        </button>

        <header className="gift-topline">
          <span>{given ? 'DRAGON RECOVERY' : 'A BOOK FOR THE DRAGON'}</span>
          {!given && <button type="button" className="text-light-button" onClick={finish}>スキップ <ArrowRight size={15} /></button>}
        </header>

        <ClosedBookGiftScene
          book={book}
          stage={stage}
          recipientSrc={displayedAppearance.src}
          recipientAlt={recipientAlt}
          onRecipientError={(event) => {
            const image = event.currentTarget
            if (!image.src.endsWith(displayedAppearance.fallbackSrc)) image.src = displayedAppearance.fallbackSrc
          }}
          recipientClassName={`gift-dragon is-sanctuary-dragon vitality-${displayedAppearance.band}${given ? ' is-sanctuary-result' : ''}${recovered ? ' is-recovered' : ''}`}
          recipientWrapperClassName={`gift-dragon-wrap has-sanctuary-dragon${given ? ' has-sanctuary-result' : ''}`}
        />

        {!given && <footer className="gift-status" aria-live="polite"><p>{DRAGON_STAGE_COPY[stage]}</p></footer>}

        <section className={`gift-growth dragon-gift-growth ${given ? 'visible' : ''}`} aria-label="ドラゴンの回復" aria-hidden={!given} aria-live="polite">
          <div className="gift-growth-main">
            <div className="growth-dial">
              <svg viewBox="0 0 76 76" aria-hidden="true">
                <circle cx="38" cy="38" r="33" className="growth-dial-track" />
                <circle
                  cx="38"
                  cy="38"
                  r="33"
                  className="growth-dial-value"
                  strokeDasharray={DIAL_CIRCUMFERENCE}
                  strokeDashoffset={dialOffset}
                />
              </svg>
              <span><HeartPulse size={15} /><strong>+{vitality - startingVitality}</strong></span>
            </div>
            <div className="gift-growth-copy">
              <small>『{book.title}』を与えた効果</small>
              <h2>{recovered ? '生命力が戻りました' : '回復が進みました'}</h2>
              <div className="growth-values"><strong>{startingVitality}％</strong><ArrowRight size={18} /><strong>{vitality}％</strong></div>
              <div className="growth-track" role="progressbar" aria-label="ドラゴンの回復" aria-valuemin={0} aria-valuemax={100} aria-valuenow={vitality}><i style={{ width: `${vitality}%` }} /></div>
            </div>
          </div>
          {stage === 5 && (
            <div className="gift-growth-actions">
              <button type="button" className="primary-dark-button" onClick={onHome}><BookOpen size={17} /> すみかへ戻る <ArrowRight size={16} /></button>
            </div>
          )}
        </section>
      </div>
    )
  }

  return (
    <main className="dragon-gift" aria-labelledby="dragon-gift-title">
      <AtmosphereCanvas reduced={reduced} />
      <header className="dragon-gift-header">
        <button type="button" className="back-button" onClick={onCancel}><ArrowLeft size={18} /> {cancelLabel}</button>
        <span>学びの書の贈与</span>
      </header>

      <div className="dragon-gift-layout">
        <section className="dragon-gift-visual" aria-label="ドラゴンの様子">
          <img
            className={`is-sanctuary-dragon vitality-${initialDragonAppearance.band}`}
            src={initialDragonAppearance.src}
            alt={initialDragonAppearance.alt}
            width={initialDragonAppearance.width}
            height={initialDragonAppearance.height}
            loading="eager"
            decoding="async"
            fetchPriority="high"
            draggable="false"
            onError={(event) => {
              const image = event.currentTarget
              if (!image.src.endsWith(initialDragonAppearance.fallbackSrc)) image.src = initialDragonAppearance.fallbackSrc
            }}
          />
          <div className="dragon-gift-recovery">
            <div><span>ドラゴンの回復</span><strong>{vitality}％</strong></div>
            <div className="dragon-gift-meter" role="progressbar" aria-label="ドラゴンの回復" aria-valuemin={0} aria-valuemax={100} aria-valuenow={vitality}>
              <i style={{ transform: `scaleX(${vitality / 100})` }} />
            </div>
            <small>回復は100％が上限です</small>
          </div>
        </section>

        <section className="dragon-gift-story" aria-live="polite">
          <span className="dragon-gift-kicker">A BOOK FOR THE DRAGON</span>
          <h1 id="dragon-gift-title">この学びを、ドラゴンに与えますか？</h1>
          <div className="dragon-gift-book">
            <BookCrest genre={book.genre} size={44} />
            <div><small>{genreOf(book.genre).label}</small><h2>{book.title}</h2></div>
          </div>
          <p>{book.body}</p>
          {book.source && <small className="dragon-gift-source">出典・きっかけ：{book.source}</small>}
          <p className="dragon-gift-note">一冊ごとに回復は20％進みます。同じ本をもう一度与えても、回復値は増えません。</p>
          <button type="button" className="primary-light-button dragon-gift-action" onClick={give}><Sparkles size={18} /> 学びの書を与える <ArrowRight size={17} /></button>
        </section>
      </div>
    </main>
  )
}
