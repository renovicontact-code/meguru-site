import { useEffect, useRef, useState } from 'react'

export default function AnimatedNumber({ value, reduced, duration = 650 }: { value: number; reduced: boolean; duration?: number }) {
  const [display, setDisplay] = useState(0)
  const previous = useRef(0)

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
      const eased = 1 - (1 - progress) ** 3
      setDisplay(Math.round(from + (value - from) * eased))
      if (progress < 1) frame = window.requestAnimationFrame(update)
    }
    frame = window.requestAnimationFrame(update)
    return () => window.cancelAnimationFrame(frame)
  }, [value, reduced, duration])

  return <span data-value={value} aria-hidden="true">{display}</span>
}
