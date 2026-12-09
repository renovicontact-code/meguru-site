import { siteUrl } from '@/lib/site-root'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

type StoryLearningAcquisitionProps = {
  title: string
  continueLabel: string
  reduced: boolean
  onContinue: () => void
}

export default function StoryLearningAcquisition({ title, continueLabel, reduced, onContinue }: StoryLearningAcquisitionProps) {
  const [ready, setReady] = useState(false)
  const overlayRef = useRef<HTMLDivElement>(null)
  const pageRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (reduced) {
      setReady(true)
      return
    }
    const frame = window.requestAnimationFrame(() => {
      const origin = document.querySelector('.unified-video-frame')?.getBoundingClientRect()
      const destination = pageRef.current?.getBoundingClientRect()
      if (origin && destination) {
        overlayRef.current?.style.setProperty('--page-from-x', `${origin.left + origin.width / 2 - (destination.left + destination.width / 2)}px`)
        overlayRef.current?.style.setProperty('--page-from-y', `${origin.top + origin.height / 2 - (destination.top + destination.height / 2)}px`)
      }
      overlayRef.current?.classList.add('is-page-emerging')
    })
    return () => window.cancelAnimationFrame(frame)
  }, [reduced])

  useEffect(() => {
    if (reduced) return
    const timer = window.setTimeout(() => setReady(true), 2800)
    return () => window.clearTimeout(timer)
  }, [reduced])

  useEffect(() => {
    if (ready) document.getElementById('story-acquisition-continue')?.focus({ preventScroll: true })
  }, [ready])

  return (
    <div
      ref={overlayRef}
      className={`story-acquisition is-preparing${ready ? ' is-reward-ready' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="story-acquisition-title"
    >
      <div className="story-acquisition-heading">
        <span>動画学習お疲れ様でした。</span>
        <h1 id="story-acquisition-title"><span className="learning-page-term">「学びのページ」</span><span className="page-tier-chip tier-1">初級</span>を獲得しました！</h1>
      </div>
      <div className="story-acquisition-scene" aria-hidden="true">
        <div className="story-acquisition-reveal" />
        <div ref={pageRef} className="story-acquisition-page">
          <div className="story-acquisition-page-aura" />
          <img src={siteUrl('meguru/scene3/assets/learning-page.webp')} alt="" width="600" height="800" draggable="false" />
          <b className="page-tier-seal tier-1">初級</b>
          <i className="glint glint-one" /><i className="glint glint-two" /><i className="glint glint-three" /><i className="glint glint-four" />
        </div>
      </div>
      <div className="story-acquisition-next">
        {ready && (
          <>
            <button id="story-acquisition-continue" type="button" onClick={onContinue}>{continueLabel}</button>
            <small><span className="learning-page-term">「学びのページ」</span>一覧に追加を保存しました。</small>
          </>
        )}
      </div>
      {!ready && <button type="button" className="story-acquisition-skip" onClick={() => setReady(true)}>演出をスキップ</button>}
      <span className="sr-only">{title}</span>
    </div>
  )
}
