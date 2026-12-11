import { siteUrl } from '@/lib/site-root'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight } from 'lucide-react'
import { playDigitalPop } from '../lib/digital-audio'
import { preloadOpeningAudio, prepareOpeningAudio } from '../lib/opening-audio'
import { preloadOpeningEntry } from '../lib/opening-assets'
import OpeningStorybook from './OpeningStorybook'

type PlayerNameRegistrationProps = {
  initialName: string
  error: string
  onRegister: (name: string) => boolean
  /** シーン一覧の「オープニング」から見るプレビュー。名前も進み具合も保存せず、最後はトップへ戻る */
  preview?: boolean
}

const SCENE1_URL = 'meguru/scene2/index.html?start=scene1'

// 入口（サロンに参加する）→ 暗転 → 学びの書のオープニング（絵本のムービー → 蔵書票に名前） → 暗転 → シーン1
export default function PlayerNameRegistration({ initialName, error, onRegister, preview = false }: PlayerNameRegistrationProps) {
  const joinCurtainRef = useRef<HTMLDivElement>(null)
  const departureCurtainRef = useRef<HTMLDivElement>(null)
  const [phase, setPhase] = useState<'entry' | 'opening'>('entry')
  const [joinStage, setJoinStage] = useState<'idle' | 'fade-out' | 'hold' | 'fade-in'>('idle')
  const [departing, setDeparting] = useState(false)
  const joining = joinStage !== 'idle'
  // 暗転があけはじめたら、オープニングの時計を動かす
  const revealed = phase === 'opening' && (joinStage === 'fade-in' || joinStage === 'idle')
  const destination = preview ? '' : SCENE1_URL

  // 入口の画面を開いたときから、学びの書の絵と曲を読みこんでおく
  useEffect(() => {
    preloadOpeningAudio()
    preloadOpeningEntry()
  }, [])

  useEffect(() => {
    if (!departing) return
    const navigate = () => {
      window.location.replace(siteUrl(destination))
    }
    // OSの「動作を減らす」だけが有効な場合でも、すみかがフル設定なら
    // 物語開始の暗転は省略しない。サイト内で静止設定を選んだときだけ即時遷移にする。
    if (document.documentElement.classList.contains('motion-reduced')) {
      const navigationTimer = window.setTimeout(navigate, 400)
      return () => window.clearTimeout(navigationTimer)
    }
    const element = departureCurtainRef.current
    if (!element) return
    let active = true
    let frame = 0
    let fallbackTimer = 0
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
  }, [departing, destination])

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
      // 完全に黒くなったフレームのあとで、背面だけをオープニングへ切り替える。
      setPhase('opening')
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
    if (joining || phase !== 'entry') return
    // このタップの中で音を鳴らせる状態にする（ブラウザは、タップのあとでないと曲を鳴らさない）
    prepareOpeningAudio()
    playDigitalPop()
    const reduced = document.documentElement.classList.contains('motion-reduced')
    if (reduced) {
      setPhase('opening')
      return
    }
    setJoinStage('fade-out')
  }

  // 蔵書票の「はい」：プレビューでは何も保存しない
  const confirmName = useCallback((name: string) => {
    if (preview) return true
    if (!onRegister(name)) return false
    // 歓迎表示の途中で閉じても、次回はシーン1の先頭へ戻る。
    try { localStorage.setItem('meguru-active-scene-v1', JSON.stringify({ scene: 2, updatedAt: new Date().toISOString() })) } catch { /* シーン2側でも同じ状態を記録する */ }
    return true
  }, [onRegister, preview])

  // 歓迎の光がひろがったら、暗転してシーン1へ（プレビューはトップへ）
  const finishOpening = useCallback(() => setDeparting(true), [])

  return (
    <main
      className={`player-name-registration${phase === 'entry' ? ' is-entry' : ' is-opening'}${joining ? ' is-joining' : ''}${departing ? ' is-dissolving-to-scene1' : ''}`}
      data-join-stage={joinStage}
      aria-busy={joining}
      aria-labelledby={phase === 'entry' ? 'player-name-entry-title' : undefined}
      aria-label={phase === 'entry' ? undefined : 'めぐるマネーサロンのオープニング'}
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
      {phase === 'opening' && (
        <OpeningStorybook
          revealed={revealed}
          preview={preview}
          initialName={initialName}
          error={error}
          onConfirmName={confirmName}
          onFinished={finishOpening}
        />
      )}
      {joining && createPortal(<div ref={joinCurtainRef} className={`player-name-join-curtain is-${joinStage}`} aria-hidden="true" />, document.body)}
      {departing && createPortal(<div ref={departureCurtainRef} className="player-name-join-curtain player-name-departure-curtain" aria-hidden="true" />, document.body)}
    </main>
  )
}
