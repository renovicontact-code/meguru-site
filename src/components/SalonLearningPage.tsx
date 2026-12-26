// すみかから開く、画面いっぱいのチャットルーム（＋のメニュー）。右下のボタンの小窓（ChatEmbed.tsx）と同じ動きにそろえる。
// - 開くとき：右から左へすべり込む（＋のメニューからは、庭の小道のズームであずまやに着いたあと、その絵の上に）。
// - 閉じるとき：右へ抜ける。スマホでは、ルーム一覧で右へスライドしても閉じて、すみかへ戻る。
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ComponentProps } from 'react'
import SalonLearning from './SalonLearning'
import { playSalonRoomSound } from '../lib/sound'
import { salonRoomListShown, useSwipeClose } from '../hooks/use-swipe-close'

// ルーム一覧と会話が別々の画面になる幅（App.css の .discord-salon-shell と同じ）
const PHONE = '(max-width: 700px)'
const ENTER_MS = 440

type SalonLearningPageProps = ComponentProps<typeof SalonLearning> & {
  /** 右からすべり込むか（チャットルームのアドレスを直接開いたときは、はじめから出しておく） */
  enter: boolean
  /** すべり込み終わって、後ろが全部かくれたとき */
  onEntered: () => void
  /** 右へ動き始めたとき（後ろに、戻り先のすみかを用意する） */
  onSlideStart: () => void
}

export default function SalonLearningPage({ enter, onEntered, onSlideStart, ...props }: SalonLearningPageProps) {
  const { soundOn, reduced, onClose } = props
  const slideRef = useRef<HTMLDivElement>(null)
  const [phone, setPhone] = useState(() => window.matchMedia(PHONE).matches)
  useEffect(() => {
    const query = window.matchMedia(PHONE)
    const update = () => setPhone(query.matches)
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  // 右からすべり込む。背景の絵が描けるようになってから動かす（暗いままの画面が入ってこないように）
  const entering = useRef(false)
  const first = useRef({ slide: enter && !reduced, onEntered })
  useLayoutEffect(() => {
    const element = slideRef.current
    const { slide, onEntered: entered } = first.current
    if (!element || !slide) { entered(); return }
    let timer = 0
    let stopped = false
    entering.current = true
    element.style.transition = 'none'
    element.style.transform = 'translateX(100%)'
    element.classList.add('is-sliding')
    const image = element.querySelector<HTMLImageElement>('.dragon-salon-backdrop img')
    const ready = image ? image.decode().catch(() => {}) : Promise.resolve()
    const limit = new Promise<void>((resolve) => { timer = window.setTimeout(resolve, 1200) })
    void Promise.race([ready, limit]).then(() => {
      window.clearTimeout(timer)
      if (stopped || !entering.current) return
      void element.offsetWidth
      element.style.transition = `transform ${ENTER_MS}ms cubic-bezier(.22, 1, .36, 1)`
      element.style.transform = 'translateX(0px)'
      timer = window.setTimeout(() => {
        if (!entering.current) return
        entering.current = false
        element.style.transition = ''
        element.style.transform = ''
        element.classList.remove('is-sliding')
        entered()
      }, ENTER_MS + 20)
    })
    return () => { stopped = true; entering.current = false; window.clearTimeout(timer) }
  }, [])

  const { slideOut } = useSwipeClose({
    ref: slideRef,
    enabled: phone,
    reduced,
    canStart: () => !entering.current && salonRoomListShown(slideRef.current),
    onSlide: (on) => {
      if (!on) return
      entering.current = false
      onSlideStart()
    },
    onCommit: () => playSalonRoomSound(soundOn, 'back'),
    onClose,
  })

  return (
    <div className="swipe-close-frame is-salon-page" ref={slideRef}>
      <SalonLearning {...props} onClose={slideOut} />
    </div>
  )
}
