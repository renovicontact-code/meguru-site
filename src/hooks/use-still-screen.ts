import { useLayoutEffect } from 'react'

// 画面ごと、指で引いても、上下にも左右にも動かないようにする。アプリのいちばん外（App.tsx）で、一度だけ使う。
// ・はしより先へは、どの画面でも引っぱれない（src/index.css の html の overscroll-behavior）
// ・中身が画面におさまっているあいだは、指のスクロールそのものを止める（html.is-still）。トップページも、本を読む画面も、これで動かない
// ・おさまらないとき（長い一覧・背の低い窓）は、下まで手がとどくように、上下にだけ動く

const WRITES = 'textarea, select, [contenteditable=true], input:not([type=range], [type=checkbox], [type=radio], [type=button], [type=submit], [type=file], [type=color])'

declare global {
  interface Window { MeguruSoundPage?: { top: boolean } }
}

// 拡大は、画面ぜんたいのこと。チャットの小窓（同じサイトの iframe）の中でも、外の画面で見る。
// 音の置き場（docs/sound-shell.md）のすぐ中では、自分の visualViewport が置き場のものを映している（置き場のほうに付けると、ページが去っても残る）
const wholeWindow = (): Window => { try { return window.parent.visualViewport && !window.MeguruSoundPage?.top ? window.parent : window } catch { return window } }

/** 二本指で拡大しているあいだか。このあいだの一本の指は、見るところを動かす（すべらせて閉じる動きなどは、始めない）。
 *  倍率（scale）ではなく、見えている幅が画面の幅よりせまいかで見る：Safari の「ページの拡大」（115% など）にしてある人では、
 *  指で拡大していなくても倍率が 1 より大きく、いつも拡大しているあいだの扱いになってしまう */
export const isZoomed = () => {
  const whole = wholeWindow()
  const view = whole.visualViewport
  return view ? view.width * 1.02 < whole.document.documentElement.clientWidth : false
}

/** 拡大しているあいだ、html に is-zoomed を付ける（枠の中でも、一本の指で見るところを動かせるようにする。src/App.css） */
export function useZoomMark() {
  useLayoutEffect(() => {
    const view = wholeWindow().visualViewport
    const mark = () => { document.documentElement.classList.toggle('is-zoomed', isZoomed()) }
    // 窓の部品（Radix）は、document まで上がってきた指の動きを止める。拡大しているあいだは、そこまで上げない
    const free = (event: TouchEvent) => { if (isZoomed()) event.stopPropagation() }
    mark()
    window.addEventListener('resize', mark)
    view?.addEventListener('resize', mark)
    document.body.addEventListener('touchmove', free, { passive: true })
    return () => {
      window.removeEventListener('resize', mark)
      view?.removeEventListener('resize', mark)
      document.body.removeEventListener('touchmove', free)
    }
  }, [])
}

/** いま文字を打っている入力欄。チャットの小窓（同じサイトの iframe）の中で打っているときは、その中の入力欄 */
const fieldInUse = () => {
  let at = document.activeElement
  for (let inner = at; inner; inner = (inner as HTMLIFrameElement).contentDocument?.activeElement ?? null) at = inner
  return at?.matches(WRITES) ? at : null
}

export function useStillScreen() {
  useZoomMark()
  useLayoutEffect(() => {
    const root = document.documentElement
    const view = window.visualViewport
    const fit = () => {
      const field = fieldInUse()
      const writing = field !== null
      // 小窓の中で打ちおえたことは、ここまで届かないので、小窓のほうで聞く
      if (field && field.ownerDocument !== document) field.ownerDocument.addEventListener('focusout', settle, { once: true })
      root.classList.toggle('is-writing', writing)
      // 拡大しているあいだは、見えている範囲が変わるので、測りなおさない
      if (isZoomed()) return
      const still = root.scrollHeight <= Math.max(window.innerHeight, root.clientHeight) + 1
      // 文字を打っているあいだも、中身がふえて画面より長くなったら、動けるようにする。止めなおすのは、打ちおえてから
      if (writing && still) return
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
      root.classList.remove('is-still', 'is-writing')
    }
  }, [])
}
