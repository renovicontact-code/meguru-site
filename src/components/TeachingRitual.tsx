import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { Archive, ArrowRight, BookOpen, HeartPulse, Home, TrendingUp, X } from 'lucide-react'
import AtmosphereCanvas from './AtmosphereCanvas'
import { ClosedBookGiftScene } from './BookVisual'
import type { Book, GenreId } from '../lib/data'
import { genreOf } from '../lib/data'
import { playUiPhrase } from '../lib/sound'
import type { EchoStage } from '../lib/echo'
import { echoAppearance } from '../lib/echo'
import type { EchoRebelTypeId } from '../lib/echo-art'
import { useEchoText } from '../lib/echo-name'

type TeachingRitualProps = {
  book: Book
  assetValue: number
  echoStage: EchoStage
  echoForm: GenreId
  echoRebelType: EchoRebelTypeId | null
  echoAdolescentAsset: GenreId | null
  financialVitality: number
  financialRecovery: number
  soundOn: boolean
  reduced: boolean
  onSaved: () => void
  onHome: () => void
  onMemory: () => void
  returnTo?: { label: string; onReturn: () => void }
}

const STAGE_COPY = [
  'あなたの学びの書を、エコーへ',
  '本が、ふたりの距離を結びます',
  'あなたの言葉を、そっと渡します',
  'エコーが、学びを受け取りました',
]

const DIAL_CIRCUMFERENCE = 207.35

export default function TeachingRitual({ book, assetValue, echoStage, echoForm, echoRebelType, echoAdolescentAsset, financialVitality, financialRecovery, soundOn, reduced, onSaved, onHome, onMemory, returnTo }: TeachingRitualProps) {
  const echoText = useEchoText()
  const [stage, setStage] = useState(0)
  const savedRef = useRef(false)
  const [startingValue] = useState(assetValue)
  const [startingVitality] = useState(financialVitality)
  const [startingVitalityRecovery] = useState(financialRecovery)
  const rootRef = useRef<HTMLDivElement>(null)
  const genre = genreOf(book.genre)
  // 孵化したあとは、どの形態のエコーも生命力をもつ。いまの生命力の姿で受け取る。
  const financialEcho = echoStage > 0
  const echoArtOptions = { rebelType: echoRebelType, asset: echoAdolescentAsset }
  const currentEchoAppearance = echoAppearance(echoStage, echoForm, { ...echoArtOptions, vitality: financialVitality })
  const grownValue = startingValue + 8
  const shownValue = stage >= 4 ? grownValue : startingValue
  const dialOffset = DIAL_CIRCUMFERENCE * (1 - Math.min(shownValue, 100) / 100)

  const save = useCallback(() => {
    if (savedRef.current) return
    savedRef.current = true
    onSaved()
  }, [onSaved])

  const finish = useCallback(() => {
    save()
    setStage(5)
  }, [save])

  // 回廊からの授与では、終了・中断時も回廊へ戻れるようにする。
  const leave = useCallback(() => {
    finish()
    if (returnTo) returnTo.onReturn()
    else onHome()
  }, [finish, onHome, returnTo])

  useEffect(() => {
    if (reduced) {
      const timer = window.setTimeout(finish, 0)
      return () => window.clearTimeout(timer)
    }
    const timers = [
      window.setTimeout(() => setStage(1), 500),
      window.setTimeout(() => setStage(2), 1300),
      window.setTimeout(() => setStage(3), 2400),
      window.setTimeout(() => { setStage(4); save() }, 3100),
      window.setTimeout(() => setStage(5), 4200),
    ]
    return () => timers.forEach(window.clearTimeout)
  }, [reduced, finish, save])

  useEffect(() => {
    if (stage === 1) playUiPhrase(soundOn, 'teach')
    if (stage === 5) playUiPhrase(soundOn, 'saved')
  }, [stage, soundOn])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') leave()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [leave])

  return (
    <div className={`teaching-overlay gift-teaching teaching-stage-${stage}`} ref={rootRef} role="dialog" aria-modal="true" aria-label={echoText('エコーに学びの書を教える')}>
      <AtmosphereCanvas reduced={reduced} />
      <div className="teaching-vignette" />
      <button type="button" className="round-icon-button teaching-close" onClick={leave} aria-label={returnTo ? '授与を終了して記憶の回廊にもどる' : '授与を終了してホームへ'}>
        <X size={20} />
      </button>

      <header className="gift-topline">
        <span>{stage >= 4 ? 'ASSET GROWTH' : 'A BOOK FOR ECHO'}</span>
        {stage < 4 && <button type="button" className="text-light-button" onClick={finish}>スキップ <ArrowRight size={15} /></button>}
      </header>

      <ClosedBookGiftScene
        book={book}
        stage={stage}
        recipientSrc={currentEchoAppearance.src}
        recipientAlt={`${echoText(currentEchoAppearance.alt)}。学びの書を受け取る姿`}
        recipientClassName={`gift-echo-stage-${echoStage}`}
        onRecipientError={financialEcho ? (event) => {
          // 生命力別画像が公開環境にまだ無い場合は、現在の進化段階の姿へ戻す。
          const fallback = echoAppearance(echoStage, echoForm, echoArtOptions).src
          const image = event.currentTarget
          if (!image.src.endsWith(fallback)) image.src = fallback
        } : undefined}
      />

      {stage < 4 && <footer className="gift-status" aria-live="polite"><p>{echoText(STAGE_COPY[stage])}</p></footer>}

      <section className={`gift-growth ${stage >= 4 ? 'visible' : ''}`} aria-label={`${genre.label}の成長`} aria-hidden={stage < 4}>
        <div className="gift-growth-main">
          <div className="growth-dial" style={{ '--growth-color': genre.color } as CSSProperties}>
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
            <span><TrendingUp size={15} /><strong>+8</strong></span>
          </div>
          <div className="gift-growth-copy">
            <small>『{book.title}』を教えた効果</small>
            <h2 style={{ color: genre.color }}>{genre.label}が成長</h2>
            <div className="growth-values"><strong>{startingValue}</strong><ArrowRight size={18} /><strong style={{ color: genre.color }}>{grownValue}</strong></div>
            <div className="growth-track" aria-hidden="true"><i style={{ width: `${Math.min(shownValue, 100)}%`, background: genre.color }} /></div>
          </div>
        </div>
        {financialEcho && (
          <div className="gift-vitality-recovery" aria-live="polite">
            <HeartPulse size={20} aria-hidden="true" />
            <div>
              <small>生命力と記憶の修復</small>
              <strong>{startingVitality}<ArrowRight size={15} />{Math.min(100, startingVitality + startingVitalityRecovery)}<span>+{startingVitalityRecovery}</span></strong>
            </div>
            <p>{startingVitality < 75
              ? '新しい学びが届き、欠けていた記憶が修復されました。'
              : '新しい学びが、これからの記憶を守ります。'}</p>
          </div>
        )}
        {stage === 5 && (
          <div className={`gift-growth-actions ${returnTo ? 'has-return' : ''}`}>
            {returnTo && (
              <button type="button" className="primary-dark-button" onClick={returnTo.onReturn}><Archive size={17} /> {returnTo.label}</button>
            )}
            <button type="button" className={returnTo ? 'secondary-dark-button' : 'primary-dark-button'} onClick={onMemory}><BookOpen size={17} /> 記憶を見る</button>
            <button type="button" className="secondary-dark-button" onClick={onHome}><Home size={17} /> ホームへ</button>
          </div>
        )}
      </section>
    </div>
  )
}
