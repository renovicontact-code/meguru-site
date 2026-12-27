import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { addWorkTime, previewWorkTreasure, readWorkTreasure, saveWorkTreasure, WORK_TREASURE_KEY } from '@/lib/work-treasure'
import type { TreasureTier, WorkTreasure } from '@/lib/work-treasure'

// 端末への保存は 5 分おき（ほかに、宝箱をもらったとき・画面を離れるとき・閉じるとき）
const SAVE_MS = 5 * 60 * 1000
// 裏のタブでは、ブラウザがタイマーを 1 分に 1 回まで遅くすることがあるので、ここまでの間隔なら数える（これより長ければ、端末が休んでいたとみなす）
const HIDDEN_GAP_MS = 90 * 1000
const LOCK = 'meguru-work-treasure'

// パソコンか。スマホ・タブレットは、ほかのアプリに切り替えるとブラウザごと止まるので、裏での時間は数えない
const isComputer = () => !/iPhone|iPad|iPod|Android|Mobile/i.test(navigator.userAgent)
  // iPad の「デスクトップ用サイト」は Mac として名乗るため、タッチ点の数で見分ける
  && !(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

const isVisible = () => document.visibilityState === 'visible'
const watchVisible = (onChange: () => void) => {
  document.addEventListener('visibilitychange', onChange)
  return () => document.removeEventListener('visibilitychange', onChange)
}

// 裏のタブでも遅くならない 1 秒ごとの合図（ワーカーのタイマーは、ページのタイマーのようには遅くされない）。
// 使えないブラウザでは、ページのタイマーだけで数える（最大 1 分おきになる）
function startBeat(onBeat: () => void) {
  try {
    const url = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 1000)'], { type: 'text/javascript' }))
    const worker = new Worker(url)
    URL.revokeObjectURL(url)
    worker.onmessage = onBeat
    return () => worker.terminate()
  } catch {
    return () => undefined
  }
}

// 作業用画面を出しているあいだ（active）の時間を足していく。
// パソコンでは、別のタブやウィンドウを見ているあいだも数える（パソコンが休んでいた時間は数えない）。スマホ・タブレットでは、画面が見えているあいだだけ数える
export function useWorkTreasure(active: boolean) {
  const [preview] = useState(previewWorkTreasure)
  const [treasure, setTreasure] = useState<WorkTreasure>(() => preview ?? readWorkTreasure())
  // もらったばかりの宝箱（お祝いの表示に使う）。裏にいるあいだにもらった分は、戻ってきたときに順に見せる
  const [won, setWon] = useState<TreasureTier[]>([])
  const visible = useSyncExternalStore(watchVisible, isVisible)
  const latest = useRef(treasure)
  const saved = useRef(treasure)

  useEffect(() => {
    if (!active) return
    const computer = isComputer()
    let last = 0
    let savedAt = Date.now()
    let ended = false
    // 同じブラウザで 2 つ以上開いていても、数えるのは 1 つだけ（時間が 2 倍にならないように）
    let counting = false
    let release = () => {}
    let stopBeat = () => {}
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
    // 前に数えたところから、いままでの分を足す。裏にいた分は wasHidden
    const count = (wasHidden = !isVisible()) => {
      const now = Date.now()
      if (!last || !counting) return
      const before = latest.current
      const next = addWorkTime(before, last, now, wasHidden ? HIDDEN_GAP_MS : undefined)
      last = now
      const earned = next.earned.filter((tier) => !(next.day === before.day && before.earned.includes(tier)))
      show(next)
      if (earned.length) setWon((list) => [...list, ...earned])
      if (earned.length || now - savedAt >= SAVE_MS) save()
    }
    const begin = () => {
      counting = true
      last = isVisible() || computer ? Date.now() : 0
    }
    // ほかのタブが保存した分を取りこむ（このタブの、まだ保存していない分は残す）
    const rebase = () => {
      const stored = readWorkTreasure()
      const added = stored.day === latest.current.day && stored.day === saved.current.day ? Math.max(0, latest.current.ms - saved.current.ms) : 0
      saved.current = stored
      show({ ...stored, ms: stored.ms + added })
    }
    // いちばん新しく前に出たタブが数える（steal）。ほかのタブは、そのタブが終わるのを待つ
    let turn = 0
    let waiting: AbortController | null = null
    const takeTurn = (steal: boolean) => {
      const mine = ++turn
      let granted = false
      waiting?.abort()
      waiting = steal ? null : new AbortController()
      navigator.locks.request(LOCK, waiting ? { signal: waiting.signal } : { steal: true }, () => {
        granted = true
        if (ended || mine !== turn) return undefined
        rebase()
        begin()
        return new Promise<void>((resolve) => { release = resolve })
      }).catch(() => {
        if (ended || mine !== turn) return
        // 順番待ちが使えないブラウザでは、そのまま数える
        if (!granted) { begin(); return }
        // ほかのタブにゆずった
        count()
        save()
        counting = false
        takeTurn(false)
      })
    }
    if (preview || !navigator.locks) begin()
    else takeTurn(isVisible())

    const timer = window.setInterval(() => count(), 1000)
    const onVisibility = () => {
      if (isVisible()) {
        stopBeat()
        if (computer) count(true)
        else if (counting) last = Date.now()
        // 離れているあいだに日付が変わっていたら、0 に戻す
        const now = Date.now()
        show(addWorkTime(latest.current, now, now))
        if (!counting && navigator.locks) takeTurn(true)
      } else {
        count(false)
        save()
        if (computer) stopBeat = startBeat(() => count())
        else last = 0
      }
    }
    const onStorage = (event: StorageEvent) => {
      if (!preview && event.key === WORK_TREASURE_KEY) rebase()
    }
    const onPageHide = () => { count(); save() }
    if (computer && !isVisible()) stopBeat = startBeat(() => count())
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('storage', onStorage)
    window.addEventListener('pagehide', onPageHide)
    return () => {
      window.clearInterval(timer)
      stopBeat()
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('pagehide', onPageHide)
      count()
      save()
      ended = true
      waiting?.abort()
      release()
    }
  }, [active, preview])

  const clearWon = useCallback(() => setWon((list) => list.slice(1)), [])
  return { treasure, won: visible && won.length ? won[0] : null, clearWon }
}
