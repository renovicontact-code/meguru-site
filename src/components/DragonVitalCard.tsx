import { useLayoutEffect, useRef } from 'react'
import { HeartPulse } from 'lucide-react'
import AnimatedNumber from '../archive/AnimatedNumber'
import DecodedText from './DecodedText'
import type { DragonVitalityBand } from '../lib/sanctuary'

const STATUS_LABELS: Record<DragonVitalityBand, string> = {
  '0-25': '静養中',
  '26-50': '回復を待っています',
  '51-75': '力を取り戻しています',
  '76-99': '記憶を開放できます',
  '100': '卵を守っています',
}

export default function DragonVitalCard({ name, vitality, band, reduced }: { name: string; vitality: number; band: DragonVitalityBand; reduced: boolean }) {
  const cardRef = useRef<HTMLSpanElement>(null)
  const status = STATUS_LABELS[band]

  useLayoutEffect(() => {
    const card = cardRef.current
    if (!card) return
    const place = () => {
      const dragon = document.querySelector<HTMLButtonElement>('.habitat-weak-dragon')?.getBoundingClientRect()
      if (!dragon) return
      const rect = card.getBoundingClientRect()
      const width = rect.width
      const height = rect.height
      const viewportWidth = window.innerWidth
      const mobile = viewportWidth < 700
      let placement = 'above'
      let left = Math.max(16, Math.min(viewportWidth - width - 16, dragon.left + dragon.width / 2 - width / 2))
      let top = Math.max(18, dragon.top - height - 8)
      if (mobile) {
        const guideBottom = document.querySelector('.habitat-place-orbit')?.getBoundingClientRect().bottom ?? 0
        // 上部パネルの下、エコーの上に収まる場合だけ、その空間を優先する。
        const aboveTop = Math.max(guideBottom + 12, dragon.top - height - 8)
        if (aboveTop + height <= dragon.top) top = aboveTop
        else top = Math.min(window.innerHeight - height - 18, dragon.bottom + 8)
        top = Math.max(18, top)
      }
      const compactLandscape = !mobile && window.innerHeight < 560
      if (compactLandscape) {
        // 横画面では左の操作カラムと重ならないよう、右側へ固定する。
        placement = 'right'
        left = viewportWidth - width - 12
        top = 76
      } else if (!mobile && dragon.right + 18 + width <= viewportWidth - 18) {
        placement = 'right'
        left = dragon.right + 18
        top = dragon.top + Math.min(120, dragon.height * 0.18)
      } else if (!mobile && dragon.left - 18 - width >= 18) {
        placement = 'left'
        left = dragon.left - 18 - width
        top = dragon.top + Math.min(120, dragon.height * 0.18)
      }
      card.style.position = 'fixed'
      card.style.left = `${left}px`
      card.style.top = `${top}px`
      card.style.right = 'auto'
      card.style.bottom = 'auto'
      card.style.transform = 'none'
      // CSSのモバイル入場アニメーションがtranslateX(-50%)を残すため、実寸配置では使わない。
      card.style.animation = mobile || compactLandscape ? 'none' : ''
      card.style.zIndex = mobile || compactLandscape ? '32' : ''
      card.dataset.placement = placement
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(document.documentElement)
    return () => observer.disconnect()
  }, [vitality, band])

  return (
    <span ref={cardRef} id="habitat-dragon-info" className="habitat-dragon-vital-card is-digital" role="status" aria-label={`${name}。生命力${vitality}％。${status}`}>
      <span className="habitat-dragon-vital-kicker"><i />ECHO DATA STREAM</span>
      <span className="habitat-dragon-vital-name"><DecodedText text={name} reduced={reduced} startDelay={70} /></span>
      <span className="habitat-dragon-vital-value">
        <span><HeartPulse size={14} aria-hidden="true" />生命力</span>
        <strong><AnimatedNumber value={vitality} reduced={reduced} />％</strong>
      </span>
      <span className="habitat-dragon-vital-meter" aria-hidden="true"><i style={{ transform: `scaleX(${vitality / 100})` }} /></span>
      <span className="habitat-dragon-vital-status"><small>STATUS</small><DecodedText text={status} reduced={reduced} startDelay={150} /></span>
    </span>
  )
}
