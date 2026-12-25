import { useEffect } from 'react'

// active のあいだ、端末の画面が自動で消えないようにする（対応していない端末では何もしない）。
// ・iPhone の Safari は、ページを開いてから一度画面に触れるまで許可しないので、触れたときにも頼みなおす
// ・画面を消したり、ほかのアプリに移ったりすると端末側で解除されるので、戻ってきたら頼みなおす
const GESTURES = ['pointerup', 'click', 'keydown'] as const

export function useScreenAwake(active: boolean) {
  useEffect(() => {
    if (!active || !navigator.wakeLock) return
    let lock: WakeLockSentinel | null = null
    let asking = false
    let ended = false

    const keep = async () => {
      if (ended || asking || document.visibilityState !== 'visible' || (lock && !lock.released)) return
      asking = true
      try {
        const next = await navigator.wakeLock.request('screen')
        if (ended) void next.release().catch(() => {})
        else lock = next
      } catch { /* まだ触れていない・電池の節約中などで断られたら、次に触れたときにまた頼む */ }
      asking = false
    }

    void keep()
    GESTURES.forEach((type) => window.addEventListener(type, keep, { passive: true, capture: true }))
    document.addEventListener('visibilitychange', keep)
    return () => {
      ended = true
      GESTURES.forEach((type) => window.removeEventListener(type, keep, { capture: true }))
      document.removeEventListener('visibilitychange', keep)
      void lock?.release().catch(() => {})
    }
  }, [active])
}
