import type { ReactNode } from 'react'

// 重要な言葉に貼ってある付箋（見た目と動きは echo-archive.css の .learning-cloze）。
// はがしてあるか（revealed）は使う側が持つ：一枚ずつ読む画面ではその場で、一冊の学びの書では本がひらいているあいだ（reader/liftedNotes.ts）
export default function LearningCloze({ text, whole = text, revealed, onToggle, className = '', live = true, part = 0, children = text }: {
  text: string
  /** 言葉の全体（行の終わりで二枚に分けた付箋のとき。text はその一枚分） */
  whole?: string
  revealed: boolean
  onToggle: () => void
  className?: string
  /** false … めくれている途中の紙など、押せない写し（選べず、読み上げもしない） */
  live?: boolean
  /** 二枚に分けた付箋の、何枚目か（0・1。どちらを押しても同じ。キーボードでは一枚目だけに止まる） */
  part?: number
  /** 中に置くもの（ふつうは text だけ） */
  children?: ReactNode
}) {
  return (
    <button
      type="button"
      className={`learning-cloze${revealed ? ' is-revealed' : ''}${className ? ` ${className}` : ''}`}
      aria-expanded={revealed}
      aria-label={part ? '付箋の続き' : revealed ? `重要な言葉「${whole}」に、もう一度付箋を貼る` : '付箋をはがして、重要な言葉を見る'}
      data-part={part}
      tabIndex={live && !part ? undefined : -1}
      onClick={onToggle}
    >{children}</button>
  )
}
