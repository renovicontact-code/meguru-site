// すみかから開く、画面いっぱいのチャットルーム（＋のメニュー）。
// スマホでは、ルーム一覧で右へスライドすると、画面ごと右へ動いて閉じ、すみかへ戻る（右下のボタンの小窓と同じ。ChatEmbed.tsx）。
import { useEffect, useRef, useState } from 'react'
import type { ComponentProps } from 'react'
import SalonLearning from './SalonLearning'
import { playSalonRoomSound } from '../lib/sound'
import { salonRoomListShown, useSwipeClose } from '../hooks/use-swipe-close'

// ルーム一覧と会話が別々の画面になる幅（App.css の .discord-salon-shell と同じ）
const PHONE = '(max-width: 700px)'

type SalonLearningPageProps = ComponentProps<typeof SalonLearning> & {
  /** スライドで動かし始めたとき（後ろに、戻り先のすみかを用意する） */
  onSlideStart: () => void
}

export default function SalonLearningPage({ onSlideStart, ...props }: SalonLearningPageProps) {
  const { soundOn, reduced, onClose } = props
  const slideRef = useRef<HTMLDivElement>(null)
  const [phone, setPhone] = useState(() => window.matchMedia(PHONE).matches)
  useEffect(() => {
    const query = window.matchMedia(PHONE)
    const update = () => setPhone(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  useSwipeClose({
    ref: slideRef,
    enabled: phone,
    reduced,
    canStart: () => salonRoomListShown(slideRef.current),
    onSlide: (on) => { if (on) onSlideStart() },
    onCommit: () => playSalonRoomSound(soundOn, 'back'),
    onClose,
  })

  return (
    <div className="swipe-close-frame is-salon-page" ref={slideRef}>
      <SalonLearning {...props} />
    </div>
  )
}
