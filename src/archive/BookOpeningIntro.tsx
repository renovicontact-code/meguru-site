import { siteUrl } from '@/lib/site-root'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useWornPages } from './wornPages'
import { useEchoBook } from '@/lib/echo-book'

// 学びのページ コレクションを開くときの、学びの書が開く演出。
// 通常：閉じた本が現れる → 表紙が手前へ開く → 挟んである学びのページが光とともに浮き上がる → 光に溶けてコレクションへ。
// シーン8でエコーの本の姿を選んだあとは、選んだ本（斜めに置いた閉じた本の絵）が現れて光り、
// 本の上から学びのページが光とともに浮き上がる（表紙をめくる絵は最初のドラゴンの本だけにある）。
// 静止設定：開いた本を短く見せて、フェードでコレクションへ。どちらもタップ・キー操作で飛ばせる。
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

export default function BookOpeningIntro({ reduced, onReveal, onDone }: { reduced: boolean; onReveal: () => void; onDone: () => void }) {
  const [skipping, setSkipping] = useState(false)
  // 生命力が 51％を切っているあいだは、古びた学びの書が開く
  const { wear } = useWornPages()
  const book = useEchoBook()
  const chosenCover = book.chosen ? (wear === 'intact' ? book.cover : book.wornCover) : null
  // 画像の読み込みを待ってから動かし、表紙のない数フレームを見せない（遅い回線では最大0.7秒で開始する）。
  const [ready, setReady] = useState(false)
  const loadedImages = useRef(0)
  const finished = useRef(false)
  const revealed = useRef(false)
  const callbacks = useRef({ onReveal, onDone })
  useEffect(() => { callbacks.current = { onReveal, onDone } })

  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 700)
    return () => window.clearTimeout(timer)
  }, [])
  const imageLoaded = () => { loadedImages.current += 1; if (loadedImages.current >= (chosenCover ? 1 : 2)) setReady(true) }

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
        {chosenCover ? (
          <div className="book-intro-book is-chosen" style={{ '--book-cover': `url("${chosenCover}")` } as CSSProperties}>
            <div className="book-intro-light"><i /><i /><i /><i /><i /></div>
            {/* 選んだ本に挟んである学びのページが、本の上から光とともに浮き上がる */}
            <div className="book-intro-pages is-chosen">{[-1, 0, 1].map((offset) => <img key={offset} src={siteUrl('meguru/scene3/assets/learning-page.webp')} alt="" draggable={false} style={{ '--page-offset': offset, '--page-lift': offset === 0 ? '-96%' : '-74%' } as CSSProperties} />)}</div>
            <img className="book-intro-chosen-cover" src={chosenCover} alt="" width="640" height="736" draggable={false} onLoad={imageLoaded} onError={imageLoaded} />
            <span className="book-intro-chosen-shine" />
            <div className="book-intro-sparks">{SPARKS.map((spark, index) => <i key={index} style={{ '--spark-x': spark.x, '--spark-rise': spark.rise, '--spark-delay': spark.delay, width: spark.size, height: spark.size } as CSSProperties} />)}</div>
          </div>
        ) : (
        <div className="book-intro-book">
          <img className="book-intro-open" src={siteUrl(wear === 'intact' ? 'echo-archive/learning-book-open-clean.webp' : 'echo-archive/learning-book-open.webp')} alt="" width="746" height="569" draggable={false} onLoad={imageLoaded} onError={imageLoaded} />
          <div className="book-intro-light"><i /><i /><i /><i /><i /></div>
          {/* 本に挟んである学びのページ（紙）が、開いた本から少し浮き上がる */}
          <div className="book-intro-pages">{[-1, 0, 1].map((offset) => <img key={offset} src={siteUrl('meguru/scene3/assets/learning-page.webp')} alt="" draggable={false} style={{ '--page-offset': offset, '--page-lift': offset === 0 ? '-118%' : '-92%' } as CSSProperties} />)}</div>
          <div className="book-intro-cover-hinge">
            <img className="book-intro-cover" src={siteUrl(wear === 'intact' ? 'echo-archive/learning-book-cover-clean.webp' : 'echo-archive/learning-book-cover.webp')} alt="" width="472" height="571" draggable={false} onLoad={imageLoaded} onError={imageLoaded} />
          </div>
          <div className="book-intro-sparks">{SPARKS.map((spark, index) => <i key={index} style={{ '--spark-x': spark.x, '--spark-rise': spark.rise, '--spark-delay': spark.delay, width: spark.size, height: spark.size } as CSSProperties} />)}</div>
        </div>
        )}
        <p className="book-intro-caption">学びの書をひらく</p>
      </div>
      <div className="book-intro-flash" aria-hidden="true" />
      <button type="button" className="book-intro-skip" onClick={(event) => { event.stopPropagation(); setSkipping(true) }}>スキップ</button>
    </div>
  )
}
