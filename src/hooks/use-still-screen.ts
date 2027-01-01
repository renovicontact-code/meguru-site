import { useLayoutEffect } from 'react'

// 画面ごと、指で引いても、上下にも左右にも動かないようにする。アプリのいちばん外（App.tsx）で、一度だけ使う。
// ・はしより先へは、どの画面でも引っぱれない（src/index.css の html の overscroll-behavior）
// ・中身が画面におさまっているあいだは、指のスクロールそのものを止める（html.is-still）。トップページも、本を読む画面も、これで動かない
// ・おさまらないとき（長い一覧・背の低い窓）は、下まで手がとどくように、上下にだけ動く

const WRITES = 'textarea, select, [contenteditable=true], input:not([type=range], [type=checkbox], [type=radio], [type=button], [type=submit], [type=file], [type=color])'

export function useStillScreen() {
  useLayoutEffect(() => {
    const root = document.documentElement
    const view = window.visualViewport
    const fit = () => {
      const zoomed = (view?.scale ?? 1) > 1.02
      const writing = document.activeElement?.matches(WRITES) ?? false
      root.classList.toggle('is-zoomed', zoomed)
      root.classList.toggle('is-writing', writing)
      // 拡大しているあいだと、文字を打っているあいだは、見えている範囲が変わるので、測りなおさない
      if (zoomed || writing) return
      const still = root.scrollHeight <= Math.max(window.innerHeight, root.clientHeight) + 1
      root.classList.toggle('is-still', still)
      // 文字を打ちおえて、キーボードが閉じたあとなどに、画面がずれたまま残らないように
      if (still && (window.scrollX || window.scrollY)) window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    }
    // 落ちついてから見るもの：次の入力欄へ移るとき（まだ打っている）と、画面が出てくる動き（少し下から上がってくるあいだは、画面より長い）
    let timer = 0
    const settle = () => {
      timer ||= window.setTimeout(() => { timer = 0; fit() }, 120)
    }
    fit()
    const size = new ResizeObserver(fit)
    size.observe(document.body)
    window.addEventListener('resize', fit)
    view?.addEventListener('resize', fit)
    window.addEventListener('focusin', fit)
    window.addEventListener('focusout', settle)
    window.addEventListener('animationend', settle)
    return () => {
      window.clearTimeout(timer)
      size.disconnect()
      window.removeEventListener('resize', fit)
      view?.removeEventListener('resize', fit)
      window.removeEventListener('focusin', fit)
      window.removeEventListener('focusout', settle)
      window.removeEventListener('animationend', settle)
      root.classList.remove('is-still', 'is-zoomed', 'is-writing')
    }
  }, [])
}
