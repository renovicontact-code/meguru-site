import { siteUrl } from '@/lib/site-root'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, BookOpen, Check, UserRound } from 'lucide-react'
import { SALON_DISPLAY_NAME_MAX_LENGTH } from '../lib/salon-profile'
import { playDigitalAcquire, playDigitalPop, playDigitalTick } from '../lib/digital-audio'

type PlayerNameRegistrationProps = {
  initialName: string
  error: string
  onRegister: (name: string) => boolean
}

function useTypewriter(text: string, active: boolean) {
  const [output, setOutput] = useState('')
  const [done, setDone] = useState(false)

  useLayoutEffect(() => {
    if (!active) {
      setOutput('')
      setDone(false)
      return
    }
    setOutput('')
    setDone(false)
    let index = 0
    const timer = window.setInterval(() => {
      index += 1
      setOutput(text.slice(0, index))
      if (index % 3 === 0) playDigitalTick()
      if (index >= text.length) {
        window.clearInterval(timer)
        setDone(true)
      }
    }, 42)
    return () => window.clearInterval(timer)
  }, [text, active])

  return { output, done }
}

export default function PlayerNameRegistration({ initialName, error, onRegister }: PlayerNameRegistrationProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const welcomeSoundPlayed = useRef(false)
  const joinCurtainRef = useRef<HTMLDivElement>(null)
  const departureCurtainRef = useRef<HTMLDivElement>(null)
  const [phase, setPhase] = useState<'entry' | 'intro' | 'input' | 'confirm' | 'welcome'>('entry')
  const [joinStage, setJoinStage] = useState<'idle' | 'fade-out' | 'hold' | 'fade-in'>('idle')
  const [introReady, setIntroReady] = useState(false)
  const [value, setValue] = useState(initialName === 'あなた' ? '' : initialName)
  const [inputError, setInputError] = useState('')
  const [confirmedName, setConfirmedName] = useState('')
  const [departing, setDeparting] = useState(false)
  const joining = joinStage !== 'idle'
  const heading = phase === 'entry'
    ? ''
    : phase === 'intro'
      ? 'はじめまして。'
      : phase === 'input'
        ? 'お名前を教えてください。'
        : phase === 'confirm'
          ? 'この名前でよろしいですか？'
          : `ようこそ、${confirmedName}様`
  const typewriterActive = phase === 'intro'
    ? introReady
    : phase === 'input' ? joinStage === 'idle' : phase !== 'entry'
  const { output, done } = useTypewriter(heading, typewriterActive)

  useEffect(() => {
    if (phase !== 'intro') return
    const reduced = document.documentElement.classList.contains('motion-reduced')
      || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    // ディゾルブ完了イベントを優先し、環境によってイベントが来ない場合だけ時間で補完する。
    const timer = window.setTimeout(() => setIntroReady(true), reduced ? 0 : 1300)
    return () => window.clearTimeout(timer)
  }, [phase])

  useEffect(() => {
    if (phase === 'input' && done) inputRef.current?.focus({ preventScroll: true })
  }, [phase, done])

  useEffect(() => {
    if (phase !== 'welcome' || welcomeSoundPlayed.current) return
    welcomeSoundPlayed.current = true
    playDigitalAcquire()
  }, [phase])

  useEffect(() => {
    if (phase !== 'welcome' || !done) return
    // OSの「動作を減らす」だけが有効な場合でも、すみかがフル設定なら
    // 物語開始の暗転は省略しない。サイト内で静止設定を選んだときだけ即時遷移にする。
    const siteReduced = document.documentElement.classList.contains('motion-reduced')
    if (siteReduced) {
      const navigationTimer = window.setTimeout(() => {
        window.location.replace(siteUrl('meguru/scene2/index.html?start=scene1'))
      }, 3000)
      return () => window.clearTimeout(navigationTimer)
    }
    // 歓迎文を読み切って3秒間保持するまでは、暗転レイヤー自体を生成しない。
    const fadeTimer = window.setTimeout(() => setDeparting(true), 3000)
    return () => window.clearTimeout(fadeTimer)
  }, [phase, done])

  useEffect(() => {
    if (!departing) return
    const element = departureCurtainRef.current
    if (!element) return
    let active = true
    let frame = 0
    let fallbackTimer = 0
    const navigate = () => {
      window.location.replace(siteUrl('meguru/scene2/index.html?start=scene1'))
    }
    const started = performance.now()
    element.style.opacity = '0'
    const step = (now: number) => {
      if (!active) return
      const progress = Math.min(1, Math.max(0, (now - started) / 1400))
      const eased = 0.5 - Math.cos(Math.PI * progress) / 2
      element.style.opacity = String(eased)
      if (progress < 1) {
        frame = window.requestAnimationFrame(step)
      } else {
        // 完全に黒くなったことを確認してから、シーン1の暗い導入へ引き継ぐ。
        window.clearTimeout(fallbackTimer)
        navigate()
      }
    }
    frame = window.requestAnimationFrame(step)
    // モバイルのアプリ内ブラウザで描画更新が止まった場合でも、登録完了自体は必ず次へ進める。
    fallbackTimer = window.setTimeout(navigate, 2200)
    return () => {
      active = false
      window.cancelAnimationFrame(frame)
      window.clearTimeout(fallbackTimer)
    }
  }, [departing])

  useEffect(() => {
    if (!joining) return
    const element = joinCurtainRef.current
    if (!element) return
    let active = true
    let frame = 0
    let holdTimer = 0

    const animateOpacity = (from: number, to: number, duration: number) => new Promise<void>((resolve) => {
      const started = performance.now()
      element.style.opacity = String(from)
      const step = (now: number) => {
        if (!active) { resolve(); return }
        const progress = Math.min(1, Math.max(0, (now - started) / duration))
        const eased = 0.5 - Math.cos(Math.PI * progress) / 2
        element.style.opacity = String(from + (to - from) * eased)
        if (progress < 1) frame = window.requestAnimationFrame(step)
        else resolve()
      }
      frame = window.requestAnimationFrame(step)
    })

    const run = async () => {
      // 透明な黒レイヤーが実際に描画されてからフェードを開始する。
      await new Promise<void>((resolve) => {
        frame = window.requestAnimationFrame(() => {
          if (!active) { resolve(); return }
          frame = window.requestAnimationFrame(() => resolve())
        })
      })
      if (!active) return
      await animateOpacity(0, 1, 600)
      if (!active) return
      // 完全に黒くなったフレームのあとで、背面だけを入力パネルへ切り替える。
      setPhase('input')
      setJoinStage('hold')
      await new Promise<void>((resolve) => { holdTimer = window.setTimeout(resolve, 1000) })
      if (!active) return
      setJoinStage('fade-in')
      await animateOpacity(1, 0, 600)
      if (active) setJoinStage('idle')
    }
    void run()
    return () => {
      active = false
      window.cancelAnimationFrame(frame)
      window.clearTimeout(holdTimer)
    }
  }, [joining])

  const joinSalon = () => {
    if (joining) return
    playDigitalPop()
    const reduced = document.documentElement.classList.contains('motion-reduced')
      || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      setPhase('input')
      return
    }
    setJoinStage('fade-out')
  }

  const submit = () => {
    playDigitalPop()
    const name = value.trim()
    if (!name) {
      setInputError('お名前を入力してください。')
      inputRef.current?.focus()
      return
    }
    setInputError('')
    setConfirmedName(name)
    setPhase('confirm')
  }

  const confirm = () => {
    playDigitalPop()
    if (onRegister(confirmedName)) {
      // 歓迎表示の途中で閉じても、次回はシーン1の先頭へ戻る。
      try { localStorage.setItem('meguru-active-scene-v1', JSON.stringify({ scene: 2, updatedAt: new Date().toISOString() })) } catch { /* シーン2側でも同じ状態を記録する */ }
      setPhase('welcome')
    }
  }

  return (
    <main
      className={`player-name-registration${phase === 'entry' ? ' is-entry' : ''}${phase === 'intro' ? ' is-intro-entering' : ''}${introReady ? ' is-intro-ready' : ''}${joining ? ' is-joining' : ''}${departing ? ' is-dissolving-to-scene1' : ''}`}
      data-join-stage={joinStage}
      aria-busy={joining}
      aria-labelledby={phase === 'entry' ? 'player-name-entry-title' : 'player-name-registration-title'}
    >
      {phase === 'entry' && (
        <section className="player-name-entry">
          <img src={siteUrl('meguru-salon-icon.png')} alt="" width="72" height="72" />
          <span>MEGURU MONEY SALON</span>
          <h1 id="player-name-entry-title">めぐるマネーサロン</h1>
          <button type="button" className="player-name-entry-button" onClick={joinSalon} disabled={joining}>
            サロンに参加する <ArrowRight size={18} aria-hidden="true" />
          </button>
        </section>
      )}
      {joining && createPortal(<div ref={joinCurtainRef} className={`player-name-join-curtain is-${joinStage}`} aria-hidden="true" />, document.body)}
      {departing && createPortal(<div ref={departureCurtainRef} className="player-name-join-curtain player-name-departure-curtain" aria-hidden="true" />, document.body)}
      {phase === 'intro' && <div className="player-name-registration-entry-curtain" aria-hidden="true" />}
      <section
        className="player-name-registration-panel player-name-registration-terminal"
        hidden={phase === 'entry'}
        onAnimationEnd={(event) => {
          if (event.animationName === 'player-name-panel-arrive') setIntroReady(true)
        }}
      >
        <div className="player-name-registration-terminal-bar" aria-hidden="true">
          <span className="terminal-dot is-red" />
          <span className="terminal-dot is-yellow" />
          <span className="terminal-dot is-green" />
          <span className="player-name-registration-terminal-title">PLAYER REGISTRATION</span>
          <span className="player-name-registration-status">ONLINE</span>
        </div>
        <div className="player-name-registration-kicker">
          <UserRound size={24} strokeWidth={1.4} aria-hidden="true" />
          <span>WELCOME</span>
        </div>
        <h1 id="player-name-registration-title" className="player-name-registration-typewriter" aria-label={phase === 'intro' && !introReady ? '' : heading}>
          {output}<span className="player-name-registration-caret" aria-hidden="true">▋</span>
        </h1>
        {phase === 'intro' && introReady && !done && <p className="player-name-registration-loading">接続しています…</p>}
        {phase === 'intro' && done && (
          <button type="button" className="player-name-registration-submit" onClick={() => { playDigitalPop(); setPhase('input') }}>
            スタート <ArrowRight size={17} aria-hidden="true" />
          </button>
        )}

        {phase === 'input' && done && !joining && (
          <div className="player-name-registration-form">
            <input
              ref={inputRef}
              id="player-name-input"
              type="text"
              value={value}
              maxLength={SALON_DISPLAY_NAME_MAX_LENGTH}
              autoComplete="name"
              placeholder="例：山田 太郎"
              aria-label="お名前"
              onChange={(event) => { setValue(event.target.value); setInputError('') }}
              onKeyDown={(event) => {
                // 入力中のEnterでは進めず、IMEの変換確定だけは通常どおり使えるようにする。
                if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.preventDefault()
              }}
              aria-describedby="player-name-error"
            />
            <button type="button" className="player-name-registration-submit" onClick={submit}>
              <BookOpen size={18} aria-hidden="true" /> この名前で確認する <ArrowRight size={17} aria-hidden="true" />
            </button>
          </div>
        )}

        {phase === 'confirm' && done && (
          <div className="player-name-registration-confirm">
            <p>登録する名前：<strong>{confirmedName}</strong></p>
            <div className="player-name-registration-confirm-actions">
              <button type="button" className="player-name-registration-submit" onClick={confirm}><Check size={18} aria-hidden="true" /> 確定する</button>
              <button type="button" className="player-name-registration-edit" onClick={() => { playDigitalPop(); setPhase('input') }}>修正する</button>
            </div>
          </div>
        )}

        {phase === 'welcome' && done && (
          <p className="player-name-registration-departure-note">まもなく、物語がはじまります。</p>
        )}

        {(inputError || error) && <p id="player-name-error" className="player-name-registration-error" role="alert">{inputError || error}</p>}
      </section>
    </main>
  )
}
