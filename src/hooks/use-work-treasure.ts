import { useCallback, useEffect, useRef, useState } from 'react'
import { addWorkTime, previewWorkTreasure, readWorkTreasure, saveWorkTreasure } from '@/lib/work-treasure'
import type { TreasureTier, WorkTreasure } from '@/lib/work-treasure'

// 端末への保存は 5 分おき（ほかに、宝箱をもらったとき・画面を離れるとき・閉じるとき）
const SAVE_MS = 5 * 60 * 1000

// 作業用画面が見えているあいだ（active）の時間を足していく。ほかのタブやアプリを前に出しているあいだは数えない
export function useWorkTreasure(active: boolean) {
  const [preview] = useState(previewWorkTreasure)
  const [treasure, setTreasure] = useState<WorkTreasure>(() => preview ?? readWorkTreasure())
  // もらったばかりの宝箱（お祝いの表示に使う）
  const [won, setWon] = useState<TreasureTier | null>(null)
  const latest = useRef(treasure)
  const saved = useRef(treasure)

  useEffect(() => {
    if (!active) return
    let last = document.visibilityState === 'visible' ? Date.now() : 0
    let savedAt = Date.now()
    const show = (next: WorkTreasure) => {
      latest.current = next
      setTreasure(next)
    }
    const save = () => {
      savedAt = Date.now()
      if (preview || (latest.current.ms === saved.current.ms && latest.current.day === saved.current.day)) return
      show(saveWorkTreasure(latest.current, saved.current, savedAt))
      saved.current = latest.current
    }
    const count = () => {
      const now = Date.now()
      if (!last) return
      const before = latest.current
      const next = addWorkTime(before, last, now)
      last = now
      const earned = next.earned.filter((tier) => !(next.day === before.day && before.earned.includes(tier)))
      show(next)
      if (earned.length) setWon(earned[earned.length - 1])
      if (earned.length || now - savedAt >= SAVE_MS) save()
    }
    const timer = window.setInterval(count, 1000)
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        last = Date.now()
        // 離れているあいだに日付が変わっていたら、0 に戻す
        show(addWorkTime(latest.current, last, last))
      } else {
        count()
        last = 0
        save()
      }
    }
    const onPageHide = () => { count(); save() }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onPageHide)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', onPageHide)
      count()
      save()
    }
  }, [active, preview])

  const clearWon = useCallback(() => setWon(null), [])
  return { treasure, won, clearWon }
}
