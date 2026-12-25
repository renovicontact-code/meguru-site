import { useEffect, useRef } from 'react'

const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'touchstart', 'wheel', 'keydown', 'scroll'] as const

// active のあいだ、limitMs のあいだ何も操作がなければ onIdle を 1 回呼ぶ。
// ・ほかのタブやアプリを見ているあいだも「放置」に数える（戻ってきたときに、過ぎていればすぐ呼ぶ）
// ・isBusy が true のあいだは、操作しているものとして数え直す（別の枠の中の操作は、このページには届かないため）。
//   閉じた瞬間も届かないので、1 秒ごとに見る
export function useIdle(active: boolean, limitMs: number, onIdle: () => void, isBusy?: () => boolean) {
  const callbacks = useRef({ onIdle, isBusy })
  useEffect(() => {
    callbacks.current = { onIdle, isBusy }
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
      if (callbacks.current.isBusy?.()) last = Date.now()
      const rest = limitMs - (Date.now() - last)
      if (rest <= 0) {
        done = true
        callbacks.current.onIdle()
        return
      }
      timer = window.setTimeout(check, Math.min(rest, 1000))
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
      if (document.visibilityState === 'visible') check()
    }

    check()
    ACTIVITY_EVENTS.forEach((type) => window.addEventListener(type, onActivity, { passive: true, capture: true }))
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearTimeout(timer)
      ACTIVITY_EVENTS.forEach((type) => window.removeEventListener(type, onActivity, { capture: true }))
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [active, limitMs])
}
