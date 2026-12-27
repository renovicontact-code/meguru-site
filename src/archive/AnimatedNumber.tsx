import { useEffect, useRef, useState } from 'react'

// start を渡すと、最初はその値から表示する（渡さないときは 0 から数え上げる）。
// steady：終わりぎわで遅くならず、最後まで同じ勢いで数え上げる（生命力がぐんぐん上がる演出）。
export default function AnimatedNumber({ value, reduced, duration = 650, start = 0, steady = false }: { value: number; reduced: boolean; duration?: number; start?: number; steady?: boolean }) {
  const [display, setDisplay] = useState(start)
  const previous = useRef(start)

  useEffect(() => {
    const from = previous.current
    previous.current = value
    if (reduced || from === value) {
      setDisplay(value)
      return
    }
    let frame = 0
    const startedAt = performance.now()
    const update = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / duration)
      const eased = steady ? (1 - Math.cos(Math.PI * progress)) / 2 : 1 - (1 - progress) ** 3
      setDisplay(Math.round(from + (value - from) * eased))
      if (progress < 1) frame = window.requestAnimationFrame(update)
    }
    frame = window.requestAnimationFrame(update)
    return () => window.cancelAnimationFrame(frame)
  }, [value, reduced, duration, steady])

  return <span data-value={value} aria-hidden="true">{display}</span>
}
