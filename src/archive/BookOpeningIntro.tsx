import { siteUrl } from '@/lib/site-root'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useWornPages } from './wornPages'
import { useEchoBook } from '@/lib/echo-book'
import { LearningBookOpening } from '@/components/OpeningStorybook'
import { OPENING_BOOK_ART, OPENING_BOOK_WORN_ART } from '@/lib/opening-assets'

// 学びのページ コレクションを開くときの、学びの書が開く演出。
// 最初のドラゴンの本：物語のオープニングの最初に学びの書がひらくのと同じ動き（本がきらきらと降りてくる → 光が集まる → 封がとける → 表紙がひらく → ページがぱらぱらめくれる）で開き、
// ひらいた本ごと薄れてコレクションへ（OpeningStorybook.tsx の LearningBookOpening）。生命力が 51％を切っているあいだは、古びた本がひらく。
// シーン8でエコーの本の姿を選んだあとは、選んだ本（斜めに置いた閉じた本の絵）が現れて光り、
// 本の上から学びのページが光とともに浮き上がる（選んだ本には、正面の表紙やひらいた本の絵がないため）。
// 静止設定：本を短く見せて、フェードでコレクションへ。どちらもタップ・キー操作で飛ばせる。
export default function BookOpeningIntro({ reduced, onReveal, onDone, onSkipButton }: { reduced: boolean; onReveal: () => void; onDone: () => void; onSkipButton?: (point: { x: number; y: number } | null) => void }) {
  const { wear } = useWornPages()
  const book = useEchoBook()
  if (book.chosen) return <ChosenBookIntro cover={wear === 'intact' ? book.cover : book.wornCover} reduced={reduced} onReveal={onReveal} onDone={onDone} />
  return (
    <LearningBookOpening
      art={wear === 'intact' ? OPENING_BOOK_ART : OPENING_BOOK_WORN_ART}
      reduced={reduced}
      caption="学びの書をひらく"
      onReveal={onReveal}
      onDone={onDone}
      onSkipButton={onSkipButton}
    />
  )
}

const TIMING = {
  normal: { reveal: 1500, done: 2150 },
  reduced: { reveal: 0, done: 520 },
  skip: 240,
} as const

const SPARKS = Array.from({ length: 14 }, (_, index) => ({
  x: `${Math.round(Math.sin(index * 2.39) * 46)}%`,
  rise: `${-90 - (index * 37) % 120}px`,
  delay: `${1.02 + (index % 7) * 0.06}s`,
  size: index % 4 === 0 ? 6 : index % 3 === 0 ? 4 : 3,
}))

function ChosenBookIntro({ cover, reduced, onReveal, onDone }: { cover: string; reduced: boolean; onReveal: () => void; onDone: () => void }) {
  const [skipping, setSkipping] = useState(false)
  // 画像の読み込みを待ってから動かし、表紙のない数フレームを見せない（遅い回線では最大0.7秒で開始する）。
  const [ready, setReady] = useState(false)
  const finished = useRef(false)
  const revealed = useRef(false)
  const callbacks = useRef({ onReveal, onDone })
  useEffect(() => { callbacks.current = { onReveal, onDone } })

  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 700)
    return () => window.clearTimeout(timer)
  }, [])
  const imageLoaded = () => setReady(true)

  useEffect(() => {
    if (!ready) return
    const timing = reduced ? TIMING.reduced : TIMING.normal
    const reveal = () => { if (!revealed.current) { revealed.current = true; callbacks.current.onReveal() } }
    const done = () => { if (!finished.current) { finished.current = true; reveal(); callbacks.current.onDone() } }
    const revealTimer = window.setTimeout(reveal, timing.reveal)
    const doneTimer = window.setTimeout(done, timing.done)
    return () => { window.clearTimeout(revealTimer); window.clearTimeout(doneTimer) }
  }, [ready, reduced])

  useEffect(() => {
    if (!skipping) return
    if (!revealed.current) { revealed.current = true; callbacks.current.onReveal() }
    const timer = window.setTimeout(() => {
      if (finished.current) return
      finished.current = true
      callbacks.current.onDone()
    }, TIMING.skip)
    return () => window.clearTimeout(timer)
  }, [skipping])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') setSkipping(true) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div
      className={`book-intro ${ready ? 'is-ready' : ''} ${reduced ? 'is-reduced' : ''} ${skipping ? 'is-skipping' : ''}`}
      onClick={() => setSkipping(true)}
      role="presentation"
    >
      <div className="book-intro-backdrop" aria-hidden="true" />
      <div className="book-intro-scene" aria-hidden="true">
        <div className="book-intro-halo" />
        <div className="book-intro-book is-chosen" style={{ '--book-cover': `url("${cover}")` } as CSSProperties}>
          <div className="book-intro-light"><i /><i /><i /><i /><i /></div>
          {/* 選んだ本に挟んである学びのページが、本の上から光とともに浮き上がる */}
          <div className="book-intro-pages is-chosen">{[-1, 0, 1].map((offset) => <img key={offset} src={siteUrl('meguru/scene3/assets/learning-page.webp')} alt="" draggable={false} style={{ '--page-offset': offset, '--page-lift': offset === 0 ? '-96%' : '-74%' } as CSSProperties} />)}</div>
          <img className="book-intro-chosen-cover" src={cover} alt="" width="640" height="736" draggable={false} onLoad={imageLoaded} onError={imageLoaded} />
          <span className="book-intro-chosen-shine" />
          <div className="book-intro-sparks">{SPARKS.map((spark, index) => <i key={index} style={{ '--spark-x': spark.x, '--spark-rise': spark.rise, '--spark-delay': spark.delay, width: spark.size, height: spark.size } as CSSProperties} />)}</div>
        </div>
        <p className="book-intro-caption">学びの書をひらく</p>
      </div>
      <div className="book-intro-flash" aria-hidden="true" />
      <button type="button" className="book-intro-skip" onClick={(event) => { event.stopPropagation(); setSkipping(true) }}>スキップ</button>
    </div>
  )
}
