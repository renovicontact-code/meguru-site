import { useEffect, useRef } from 'react'

const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'touchstart', 'wheel', 'keydown', 'scroll'] as const

// active になってから、または最後の操作から、limitMs のあいだ何も操作がなければ onIdle を 1 回呼ぶ。
// ほかのタブやアプリを見ているあいだも「放置」に数える（戻ってきたときに、過ぎていればすぐ呼ぶ）
export function useIdle(active: boolean, limitMs: number, onIdle: () => void) {
  const callback = useRef(onIdle)
  useEffect(() => {
    callback.current = onIdle
  })

  useEffect(() => {
    if (!active) return
    let last = Date.now()
    let timer = 0
    let done = false
    let pointer = ''

    const check = () => {
      window.clearTimeout(timer)
      if (done) return
      const rest = limitMs - (Date.now() - last)
      if (rest <= 0) {
        done = true
        callback.current()
        return
      }
      timer = window.setTimeout(check, rest)
    }
    const onActivity = (event: Event) => {
      if (event.type === 'pointermove') {
        // 画面のほうが動いただけでも届くことがあるので、本当に位置が変わったときだけ数える
        const { screenX, screenY } = event as PointerEvent
        const next = `${screenX},${screenY}`
        const moved = pointer !== '' && pointer !== next
        pointer = next
        if (!moved) return
      }
      last = Date.now()
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible' && !document.documentElement.classList.contains('meguru-content-waiting')) check()
    }

    // ロード画面（音の入口「画面にふれて、はじめる」をふくむ）が消えてから数えはじめる
    const begin = () => {
      last = Date.now()
      check()
    }
    const waiting = document.documentElement.classList.contains('meguru-content-waiting')
    if (waiting) window.addEventListener('meguru:site-loader-hidden', begin, { once: true })
    else begin()
    ACTIVITY_EVENTS.forEach((type) => window.addEventListener(type, onActivity, { passive: true, capture: true }))
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('meguru:site-loader-hidden', begin)
      ACTIVITY_EVENTS.forEach((type) => window.removeEventListener(type, onActivity, { capture: true }))
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [active, limitMs])
}
