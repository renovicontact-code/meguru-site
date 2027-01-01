import { useCallback, useEffect, useRef } from 'react'
import type { RefObject } from 'react'
import { isZoomed } from './use-still-screen'

// 動き始めたとみなす距離と、離したときに閉じる距離（ルームの中で右へスライドして一覧へ戻るときと同じ）
const START_PX = 10
const COMMIT_PX = 96
const OUT_MS = 240
// 閉じるボタンで閉じるとき（画面の左はしから動くので、少し長め）
const BUTTON_OUT_MS = 320
const BACK_MS = 220

type SwipeCloseOptions = {
  /** 指についてくる要素（画面いっぱいの枠） */
  ref: RefObject<HTMLElement | null>
  enabled: boolean
  reduced: boolean
  /** 指を置いたときに、右スライドで閉じられる画面か */
  canStart: () => boolean
  /** スライドで動かし始めた・元の位置に戻った（後ろの画面を見せるか） */
  onSlide: (sliding: boolean) => void
  /** 閉じると決まったとき（右へ抜ける動きの前） */
  onCommit: () => void
  /** 右へ抜け終わったとき */
  onClose: () => void
}

// チャットルームを右スライドで閉じられるのは、ルーム一覧が出ているとき。
// ルームから一覧へ抜けている途中（すぐ続けてスライドしたとき）も、一覧として数える
export function salonRoomListShown(root: HTMLElement | null) {
  const shell = root?.querySelector<HTMLElement>('.discord-salon-shell')
  if (!shell) return false
  return shell.dataset.mobileView === 'rooms' || Boolean(shell.querySelector('.discord-chat.is-dragging-out'))
}

// 指で右へスライドすると、画面ごと右へ動いて閉じる。途中で離すと元の位置へ戻る。
// 指の動きのたびに画面全体を描き直さないよう、位置は要素の style に直接入れる。
// 返す reset は、外で閉じ終わったとき（次に開くとき、元の位置から始まるように）に呼ぶ。
// slideOut は、閉じるボタンで閉じるとき（スライドと同じように右へ抜けてから onClose）に呼ぶ。
export function useSwipeClose({ ref, enabled, reduced, canStart, onSlide, onCommit, onClose }: SwipeCloseOptions) {
  const latest = useRef({ reduced, canStart, onSlide, onCommit, onClose })
  useEffect(() => {
    latest.current = { reduced, canStart, onSlide, onCommit, onClose }
  })
  const timer = useRef(0)
  const closing = useRef(false)
  const sliding = useRef(false)

  const reset = useCallback(() => {
    window.clearTimeout(timer.current)
    closing.current = false
    const element = ref.current
    if (element) {
      element.style.transition = ''
      element.style.transform = ''
      element.classList.remove('is-sliding')
    }
    if (sliding.current) {
      sliding.current = false
      latest.current.onSlide(false)
    }
  }, [ref])

  // 閉じると決まったあと：いまの位置から右へ抜けて、抜け終わったら onClose
  const leave = useCallback((duration: number) => {
    const element = ref.current
    if (!element) { latest.current.onClose(); return }
    window.clearTimeout(timer.current)
    closing.current = true
    element.style.transition = latest.current.reduced ? 'none' : `transform ${duration}ms cubic-bezier(.2, 0, 0, 1)`
    element.style.transform = 'translateX(100%)'
    timer.current = window.setTimeout(() => {
      latest.current.onClose()
      // 外から「閉じた」の知らせ（reset）が来なかったときも、空の画面のままにしない
      timer.current = window.setTimeout(reset, 800)
    }, latest.current.reduced ? 0 : duration)
  }, [ref, reset])

  const slideOut = useCallback(() => {
    if (closing.current) return
    const element = ref.current
    // 動きをへらしているときは、すべらずに閉じる。後ろの画面を用意する知らせだけは、同じように先に出す
    if (!element || latest.current.reduced) { latest.current.onSlide(true); latest.current.onClose(); return }
    if (!sliding.current) {
      sliding.current = true
      element.classList.add('is-sliding')
      latest.current.onSlide(true)
    }
    if (!element.style.transform) element.style.transform = 'translateX(0px)'
    void element.offsetWidth
    leave(BUTTON_OUT_MS)
  }, [ref, leave])

  useEffect(() => {
    const element = ref.current
    if (!enabled || !element) return
    let start: { id: number; x: number; y: number; dragging: boolean } | null = null

    const moveTo = (value: string, duration: number) => {
      element.style.transition = duration && !latest.current.reduced ? `transform ${duration}ms cubic-bezier(.2, 0, 0, 1)` : 'none'
      element.style.transform = value
    }
    const backToPlace = () => {
      if (!start) return
      const { dragging } = start
      start = null
      if (!dragging) return
      moveTo('translateX(0px)', BACK_MS)
      timer.current = window.setTimeout(reset, latest.current.reduced ? 0 : BACK_MS + 20)
    }

    const touchStart = (event: TouchEvent) => {
      if (closing.current) return
      // 2本目の指が増えたとき（拡大など）と、拡大しているあいだは、スライドにしない
      if (event.touches.length !== 1 || isZoomed()) { backToPlace(); return }
      const touch = event.touches[0]
      start = latest.current.canStart() ? { id: touch.identifier, x: touch.clientX, y: touch.clientY, dragging: false } : null
    }
    const touchMove = (event: TouchEvent) => {
      if (!start) return
      const { id, x, y } = start
      const touch = Array.from(event.touches).find((item) => item.identifier === id)
      if (!touch) return
      const dx = touch.clientX - x
      const dy = touch.clientY - y
      if (!start.dragging) {
        // 縦に動いたら、ふつうのスクロールに任せる
        if (Math.abs(dy) > START_PX && Math.abs(dy) >= Math.abs(dx)) { start = null; return }
        if (dx <= START_PX || dx <= Math.abs(dy) * 1.2 || !event.cancelable) return
        start.dragging = true
        window.clearTimeout(timer.current)
        if (!sliding.current) {
          sliding.current = true
          element.classList.add('is-sliding')
          latest.current.onSlide(true)
        }
      }
      if (event.cancelable) event.preventDefault()
      moveTo(`translateX(${Math.max(0, Math.min(dx, window.innerWidth))}px)`, 0)
    }
    const touchEnd = (event: TouchEvent) => {
      if (!start) return
      const { id, x, dragging } = start
      const touch = Array.from(event.changedTouches).find((item) => item.identifier === id)
      if (!touch) return
      if (!dragging || touch.clientX - x <= COMMIT_PX) { backToPlace(); return }
      start = null
      latest.current.onCommit()
      leave(OUT_MS)
    }

    element.addEventListener('touchstart', touchStart, { passive: true })
    element.addEventListener('touchmove', touchMove, { passive: false })
    element.addEventListener('touchend', touchEnd, { passive: true })
    element.addEventListener('touchcancel', backToPlace)
    return () => {
      element.removeEventListener('touchstart', touchStart)
      element.removeEventListener('touchmove', touchMove)
      element.removeEventListener('touchend', touchEnd)
      element.removeEventListener('touchcancel', backToPlace)
      reset()
    }
  }, [enabled, ref, reset, leave])

  return { reset, slideOut }
}
