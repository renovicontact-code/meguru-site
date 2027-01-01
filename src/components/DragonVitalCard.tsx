import { useLayoutEffect, useRef } from 'react'
import { HeartPulse } from 'lucide-react'
import AnimatedNumber from '../archive/AnimatedNumber'
import DecodedText from './DecodedText'
import type { DragonVitalityBand } from '../lib/sanctuary'
import { companionStand } from '../lib/sanctuary-cover'
import { dragonGeometry, overlapArea, whenDragonImageReady } from './dragonLayout'

const SIDE_GAP = 18

const STATUS_LABELS: Record<DragonVitalityBand, string> = {
  '0-25': '静養中',
  '26-50': '回復を待っています',
  '51-75': '力を取り戻しています',
  '76-99': '記憶を開放できます',
  '100': '卵を守っています',
}

// startValue：カードを開いた時点で見せる値（学びのページを与えた直後は、与える前の値から上がっていく）。
// rising：生命力が上がっている間。数字とメーターをゆっくり動かし、カードを光らせる。
// statusText：孵化したあとのエコーなど、ドラゴンの段階名の代わりに見せる状態（カードの見た目と動きはドラゴンと同じ）。
// growthLabel：名前の横に見せる進化段階（卵・幼児期・反抗期・思春期・成体・完全体）。
// vitality：null のとき（卵）は、生命力の数字とメーターを出さない。
export default function DragonVitalCard({ name, growthLabel, vitality, band, statusText, reduced, startValue, rising = false }: { name: string; growthLabel: string; vitality: number | null; band: DragonVitalityBand; statusText?: string; reduced: boolean; startValue?: number; rising?: boolean }) {
  const cardRef = useRef<HTMLSpanElement>(null)
  const status = statusText ?? STATUS_LABELS[band]

  useLayoutEffect(() => {
    const card = cardRef.current
    if (!card) return
    const place = () => {
      const dragon = dragonGeometry()
      if (!dragon) return
      const rect = card.getBoundingClientRect()
      const width = rect.width
      const height = rect.height
      const viewportWidth = window.innerWidth
      const mobile = viewportWidth < 700
      const compactLandscape = !mobile && window.innerHeight < 560
      const stand = companionStand(viewportWidth, window.innerHeight)
      // 画像の透明な余白ではなく、見えているエコーの絵のすぐ横・すぐ上に置く。
      let placement = 'above'
      let left = Math.max(16, Math.min(viewportWidth - width - 16, dragon.centerX - width / 2))
      // 画面下の「＋」メニューと重ならないよう、スマホでもエコーの下には置かず、エコーのすぐ上に置く。
      // （セリフの吹き出しは、エコーの横か、このカードのさらに上に出る）
      // 画面上端のロゴ・「使い方」の帯（64px）には入れない。
      let top = Math.max(64, dragon.top - height - 8)
      const sideTop = dragon.top + 8
      const span = dragon.extent(sideTop, sideTop + height) ?? { left: dragon.centerX, right: dragon.centerX }
      if (stand.small) {
        // 小さな画面では、退いた「次の一歩」の場所に出す。横向きは、エコーのすぐ左（エコーにはかからない）
        top = 64
        if (stand.side) {
          placement = 'left'
          left = Math.max(16, (dragon.extent(top, top + height)?.left ?? stand.left) - 8 - width)
        }
      } else if (compactLandscape) {
        // 横向きの低い画面では、開いたメニューの項目と重ならないよう、右上へ固定する。
        placement = 'right'
        left = viewportWidth - width - 12
        top = 76
      } else if (!mobile && span.right + SIDE_GAP + width <= viewportWidth - 16) {
        placement = 'right'
        left = span.right + SIDE_GAP
        top = sideTop
      } else if (!mobile && span.left - SIDE_GAP - width >= 16) {
        placement = 'left'
        left = span.left - SIDE_GAP - width
        top = sideTop
      } else {
        // エコーの上に置くとき、左上の「次の一歩」と重なるなら、その右へずらす（入らなければ下へ）。
        const dock = document.querySelector<HTMLElement>('.habitat-next-step-dock:not(.is-hidden)')?.getBoundingClientRect()
        if (dock && overlapArea({ left, top, right: left + width, bottom: top + height }, dock, 8) > 0) {
          if (dock.right + 12 + width <= viewportWidth - 16) left = dock.right + 12
          else top = dock.bottom + 10
        }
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
    const stopWaiting = whenDragonImageReady(place)
    const observer = new ResizeObserver(place)
    observer.observe(document.documentElement)
    return () => {
      stopWaiting()
      observer.disconnect()
    }
  }, [vitality, band, status, name, growthLabel])

  return (
    <span ref={cardRef} id="habitat-dragon-info" className={`habitat-dragon-vital-card is-digital${rising ? ' is-rising' : ''}`} role="status" aria-label={`${name}。進化段階は${growthLabel}。${vitality === null ? '' : `生命力${vitality}％。`}${status}`}>
      <span className="habitat-dragon-vital-kicker"><i />ECHO DATA STREAM</span>
      <span className="habitat-dragon-vital-name">
        <span className="habitat-dragon-vital-name-text"><DecodedText text={name} reduced={reduced} startDelay={70} /></span>
        <span className="habitat-dragon-vital-growth">{growthLabel}</span>
      </span>
      {vitality !== null && <>
        <span className="habitat-dragon-vital-value">
          <span><HeartPulse size={14} aria-hidden="true" />生命力</span>
          <strong><AnimatedNumber value={vitality} reduced={reduced} start={startValue} duration={startValue === undefined ? 650 : 1500} steady={startValue !== undefined} />％</strong>
        </span>
        <span className="habitat-dragon-vital-meter" aria-hidden="true"><i style={{ transform: `scaleX(${vitality / 100})` }} /></span>
      </>}
      <span className="habitat-dragon-vital-status"><small>STATUS</small><DecodedText text={status} reduced={reduced} startDelay={150} /></span>
    </span>
  )
}
