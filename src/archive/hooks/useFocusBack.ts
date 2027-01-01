import { useRef } from 'react'

// 窓（Radix の Dialog）を閉じたら、ひらく前に選んでいたボタンを、また選ぶ。キーボードや読み上げで使う人が、続きから動けるように。
// Dialog.Trigger を使わずにひらく窓では、Radix は戻す先を知らないので、何も選ばれていない状態になってしまう。

/** opener … ひらいたボタン（Safari は、押しただけではボタンを選ばないので、そのとき使う）。whole … ひらいたとき、中の欄やボタンではなく、窓そのものを選ぶ */
export function useFocusBack(opener: string, whole = false) {
  const before = useRef<HTMLElement | null>(null)
  return {
    onOpenAutoFocus: (event: Event) => {
      const { activeElement } = document
      before.current = activeElement instanceof HTMLElement && activeElement !== document.body ? activeElement : document.querySelector<HTMLElement>(opener)
      if (!whole) return
      event.preventDefault()
      if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
    },
    onCloseAutoFocus: (event: Event) => {
      event.preventDefault()
      before.current?.focus({ preventScroll: true })
    },
  }
}
