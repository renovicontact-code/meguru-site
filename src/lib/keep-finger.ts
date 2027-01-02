// 指で引いて動かす部品（つまみ・並べかえの取っ手など）の上で、ブラウザーに指を取り上げられないようにする。
// iPhone の Safari は、指の動きを自分の動き（前の画面へもどる、など）だと思うと、pointercancel を出して、それきり pointermove を送ってこない
// （touch-action だけでは、止まらないことがある）。動きはじめの touchmove を止めておけば、取り上げない。
// 押しただけのときは止めないので、click はいつもどおり来る。

/** 指がこれだけ動いたら、こちらで受けとる（Safari が自分の動きを始めるのは 10px ほど。その前に） */
const OWN = 3

/** element の上で始まった指の動きを、ブラウザーに渡さない。やめるための関数を返すので、React では ref={keepFinger} と書くだけでよい */
export function keepFinger(element: HTMLElement | null): (() => void) | undefined {
  if (!element) return undefined
  let from: { x: number; y: number } | null = null
  const start = ({ touches }: TouchEvent) => { from = touches.length === 1 ? { x: touches[0].clientX, y: touches[0].clientY } : null }
  const move = (event: TouchEvent) => {
    const touch = event.touches[0]
    if (!from || !touch || event.touches.length > 1 || !event.cancelable) return
    if (Math.hypot(touch.clientX - from.x, touch.clientY - from.y) >= OWN) event.preventDefault()
  }
  element.addEventListener('touchstart', start, { passive: true })
  element.addEventListener('touchmove', move, { passive: false })
  return () => {
    element.removeEventListener('touchstart', start)
    element.removeEventListener('touchmove', move)
  }
}
