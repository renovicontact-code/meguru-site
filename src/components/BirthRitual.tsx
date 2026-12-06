import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { ArrowRight, Heart, Volume2, VolumeX, X } from 'lucide-react'
import AtmosphereCanvas from './AtmosphereCanvas'
import Evolution from './Evolution'
import type { GenreId } from '../lib/data'
import { GENRES, genreOf } from '../lib/data'
import { ECHO_APPEARANCES, ECHO_NAME_MAX_LENGTH, ECHO_VARIANT_LABELS, echoAppearance } from '../lib/echo'
import type { SanctuaryTheme } from '../lib/sanctuary'
import { playUiPhrase } from '../lib/sound'
import { replaceEchoName, useEchoName } from '../lib/echo-name'

type BirthRitualProps = {
  soundOn: boolean
  reduced: boolean
  bgmVolume: number
  theme: SanctuaryTheme
  onToggleSound: () => void
  onBorn: (form: GenreId) => void
  onName: (name: string | null) => void
  onClose: () => void
}

type Phase = 'choose' | 'ready' | 'heartbeat' | 'radiance' | 'emerging' | 'sequence' | 'complete' | 'confirm' | 'celebrate'

const CHOICE_KEYS = ['A', 'B', 'C', 'D'] as const
const ACTIVE_PHASES: Phase[] = ['heartbeat', 'radiance', 'emerging']

export default function BirthRitual({ soundOn, reduced, bgmVolume, theme, onToggleSound, onBorn, onName, onClose }: BirthRitualProps) {
  const [phase, setPhase] = useState<Phase>('choose')
  const [selected, setSelected] = useState<GenreId | null>(null)
  const [nameInput, setNameInput] = useState('')
  const savedEchoName = useEchoName()
  const displayEchoName = nameInput.trim() || savedEchoName
  const echoText = (text: string) => replaceEchoName(text, displayEchoName)
  const timersRef = useRef<number[]>([])
  const bornRef = useRef(false)
  const nameConfirmedRef = useRef(false)
  const restoreNameFocusRef = useRef(false)
  const closeRef = useRef<HTMLButtonElement>(null)
  const nameInputRef = useRef<HTMLInputElement>(null)
  const confirmationButtonRef = useRef<HTMLButtonElement>(null)
  const celebrationButtonRef = useRef<HTMLButtonElement>(null)
  const onBornRef = useRef(onBorn)

  const active = ACTIVE_PHASES.includes(phase)
  const selectedGenre = selected ? genreOf(selected) : null
  const selectedEchoAppearance = selected ? echoAppearance(1, selected) : ECHO_APPEARANCES[1]

  useEffect(() => {
    onBornRef.current = onBorn
  }, [onBorn])

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer))
    timersRef.current = []
  }, [])

  const schedule = useCallback((callback: () => void, delay: number) => {
    const timer = window.setTimeout(callback, delay)
    timersRef.current.push(timer)
  }, [])

  const notifyBorn = useCallback(() => {
    if (!selected || bornRef.current) return
    clearTimers()
    bornRef.current = true
    onBornRef.current(selected)
  }, [clearTimers, selected])

  const finishBirth = useCallback(() => {
    if (!selected) return
    notifyBorn()
    setPhase('complete')
  }, [notifyBorn, selected])

  const beginBirth = () => {
    if (phase !== 'ready' || !selected) return
    clearTimers()
    if (reduced) {
      setPhase('emerging')
      schedule(finishBirth, 450)
      return
    }
    setPhase('sequence')
  }

  const choose = (form: GenreId) => {
    setSelected(form)
    setPhase('ready')
  }

  const skip = () => {
    finishBirth()
  }

  const reviewName = useCallback(() => {
    if (phase !== 'complete' || !bornRef.current) return
    setPhase('confirm')
  }, [phase])

  const editName = useCallback(() => {
    restoreNameFocusRef.current = true
    setPhase('complete')
  }, [])

  const confirmName = useCallback(() => {
    if (phase !== 'confirm' || !bornRef.current || nameConfirmedRef.current) return
    nameConfirmedRef.current = true
    onName(nameInput.trim() || null)
    playUiPhrase(soundOn, 'saved')
    setPhase('celebrate')
  }, [nameInput, onName, phase, soundOn])

  const requestClose = useCallback(() => {
    onClose()
  }, [onClose])

  useEffect(() => {
    closeRef.current?.focus()
  }, [])

  useEffect(() => {
    if (phase === 'confirm') confirmationButtonRef.current?.focus()
    if (phase === 'celebrate') celebrationButtonRef.current?.focus()
    if (phase === 'complete' && restoreNameFocusRef.current) {
      restoreNameFocusRef.current = false
      nameInputRef.current?.focus()
    }
  }, [phase])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (event.target instanceof HTMLInputElement) return
      requestClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [requestClose])

  useEffect(() => () => {
    clearTimers()
  }, [clearTimers])

  if (phase === 'sequence' && selected) {
    return (
      <Evolution
        stage={0}
        form={selected}
        soundOn={soundOn}
        reduced={reduced}
        bgmVolume={bgmVolume}
        variant="birth"
        autoStart
        closeLabel="名前をつける"
        onToggleSound={onToggleSound}
        onEvolved={notifyBorn}
        onClose={finishBirth}
      />
    )
  }

  return (
    <div className={`birth-overlay phase-${phase}`} role="dialog" aria-modal="true" aria-labelledby="birth-title">
      <AtmosphereCanvas reduced={reduced} theme={theme} />
      <div className="birth-sky-wash" aria-hidden="true" />
      <div className="birth-stars" aria-hidden="true">
        {Array.from({ length: 24 }, (_, index) => (
          <i key={index} style={{
            left: `${5 + ((index * 37) % 91)}%`,
            top: `${9 + ((index * 29) % 72)}%`,
            animationDelay: `${index * -0.41}s`,
          } as CSSProperties} />
        ))}
      </div>

      <header className="birth-topbar">
        <div>
          <span id="birth-title">{echoText('エコーの誕生')}</span>
          <small>A NEW LIFE BEGINS</small>
        </div>
        <div className="birth-controls">
          <button type="button" className="icon-text-button" onClick={onToggleSound} aria-label={soundOn ? '音を消す' : '音をつける'} aria-pressed={soundOn}>
            {soundOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
            <span>{soundOn ? '音あり' : '音なし'}</span>
          </button>
          <button ref={closeRef} type="button" className="round-icon-button" onClick={requestClose} aria-label="誕生画面を閉じる"><X size={20} /></button>
        </div>
      </header>

      {(phase === 'choose' || phase === 'ready') && (
        <section className="birth-choice-view" aria-label="卵にそそぐ学びを選ぶ">
          <div className="birth-choice-intro">
            <div className="birth-choice-egg" aria-hidden="true"><img src={ECHO_APPEARANCES[0].src} alt="" /></div>
            {phase === 'choose' && (
              <>
                <span>FIRST LIGHT</span>
                <h1>どれにしますか？</h1>
                <p>卵にそそぐ学びを一つ選んでください。選んだ光が、<span className="birth-nowrap">{echoText('エコーの育つ姿を決めます。')}</span></p>
              </>
            )}
          </div>

          {phase === 'choose' ? (
            <div className="birth-choices" role="group" aria-label="四つの学び">
              {GENRES.map((genre, index) => (
                <button
                  type="button"
                  className={`birth-choice birth-choice-${genre.id}`}
                  key={genre.id}
                  onClick={() => choose(genre.id)}
                  style={{ '--birth-choice-color': genre.color } as CSSProperties}
                >
                  <span className="birth-choice-heading">
                    <span className="birth-choice-letter">{CHOICE_KEYS[index]}</span>
                    <span className="birth-choice-preview" aria-hidden="true"><img src={echoAppearance(1, genre.id).src} alt="" /></span>
                  </span>
                  <strong>{genre.label}の学び</strong>
                  <span className="birth-choice-description">{genre.description}</span>
                  <small>誕生する姿 · {echoText(ECHO_VARIANT_LABELS[genre.id])}</small>
                </button>
              ))}
            </div>
          ) : selected && selectedGenre ? (
            <div className="birth-ready-panel">
              <button type="button" className="primary-light-button birth-begin-button" onClick={beginBirth}>
                卵の様子がおかしい…<ArrowRight size={18} />
              </button>
            </div>
          ) : null}
        </section>
      )}

      {phase !== 'choose' && phase !== 'ready' && (
        <>
          <div className="birth-scene" aria-hidden="true">
            <div className="birth-aura" />
            <div className="birth-light-core" />
            <div className="birth-ground" />
            <img className="birth-egg" src={ECHO_APPEARANCES[0].src} alt="" draggable="false" />
            <img className="birth-echo" src={selectedEchoAppearance.src} alt="" draggable="false" />
            <div className="birth-light-motes">
              {Array.from({ length: 18 }, (_, index) => (
                <i key={index} style={{
                  left: `${14 + ((index * 41) % 73)}%`,
                  top: `${25 + ((index * 31) % 52)}%`,
                  animationDelay: `${index * -0.29}s`,
                } as CSSProperties} />
              ))}
            </div>
            {phase === 'celebrate' && (
              <div className="birth-joy">
                {Array.from({ length: 12 }, (_, index) => {
                  const angle = (index / 12) * Math.PI * 2
                  return (
                    <i key={index} style={{
                      left: `${50 + Math.cos(angle) * 27}%`,
                      top: `${42 + Math.sin(angle) * 25}%`,
                      animationDelay: `${index * 0.09}s`,
                    } as CSSProperties} />
                  )
                })}
                <Heart className="birth-joy-heart birth-joy-heart-one" size={28} strokeWidth={1.5} />
                <Heart className="birth-joy-heart birth-joy-heart-two" size={20} strokeWidth={1.5} />
                <Heart className="birth-joy-heart birth-joy-heart-three" size={17} strokeWidth={1.5} />
              </div>
            )}
          </div>

          {active && <button type="button" className="birth-skip" onClick={skip}>スキップ <ArrowRight size={15} /></button>}

          {phase === 'complete' && selected && selectedGenre && (
            <div className="birth-result">
              <span>A NEW COMPANION</span>
              <h1>{echoText('エコーが生まれました。')}</h1>
              <p>{selectedGenre.label}の光を、その内側に抱いて。</p>
              <small>誕生した姿 · {echoText(ECHO_VARIANT_LABELS[selected])}</small>
              <label className="birth-naming">
                <span>この子に名前をつけますか？<em>あとからでも変更できます</em></span>
                <input
                  ref={nameInputRef}
                  type="text"
                  value={nameInput}
                  maxLength={ECHO_NAME_MAX_LENGTH}
                  placeholder={displayEchoName}
                  aria-label={echoText('エコーの名前')}
                  onChange={(event) => setNameInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      reviewName()
                    }
                  }}
                />
              </label>
              <button type="button" className="primary-light-button" onClick={reviewName}>この名前を確認する <ArrowRight size={18} /></button>
            </div>
          )}
          {phase === 'confirm' && (
            <div className="birth-celebration birth-confirmation">
              <span>ONE MORE LITTLE STEP</span>
              <h1>「{displayEchoName}」に<br />決めますか？</h1>
              <p>この名前で、これからいっしょに学びを育てます。<br />あとから変更することもできます。</p>
              <div className="birth-confirmation-actions">
                <button ref={confirmationButtonRef} type="button" className="primary-light-button" onClick={confirmName}>この名前で確定する <ArrowRight size={18} /></button>
                <button type="button" className="text-light-button" onClick={editName}>入力し直す</button>
              </div>
            </div>
          )}
          {phase === 'celebrate' && (
            <div className="birth-celebration">
              <h1>わたしの名前は、<br />{displayEchoName}！</h1>
              <p>新しい名前をもらって、とってもうれしそうです。</p>
              <button ref={celebrationButtonRef} type="button" className="primary-light-button" onClick={onClose}>すみかにもどる <ArrowRight size={18} /></button>
            </div>
          )}
          <span className="sr-only" aria-live="polite">{phase === 'complete' ? echoText('新しいエコーが生まれました。') : phase === 'confirm' ? `名前を「${displayEchoName}」に決めてよいか確認しています。` : phase === 'celebrate' ? `${displayEchoName}が新しい名前を喜んでいます。` : ''}</span>
        </>
      )}
    </div>
  )
}
