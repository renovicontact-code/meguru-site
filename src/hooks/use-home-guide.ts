import { useCallback, useEffect, useRef, useState } from 'react'
import type { Phone } from '../lib/home-screen'

// 「ホーム画面に追加する方法」を出しているかどうかを、ブラウザの履歴ひとつに覚えさせる。
// 端末の「戻る」で、うしろの画面はそのまま、この画面だけが閉じる。読みこみなおしても、この画面のままになる。
// 同じ履歴を React Router も使っているので、history.state のほかの値は、そのまま残す。

type Mark = { idx?: number; homeGuide?: Phone } | null

/** 履歴が戻るのを待つ長さ（ms） */
const BACK_WAIT = 700

const marked = () => (window.history.state as Mark)?.homeGuide ?? null

export function useHomeGuide() {
  const [guide, setGuide] = useState<Phone | null>(marked)
  /** ひらいたボタン。閉じたら、ここへ戻る */
  const opener = useRef<HTMLElement | null>(null)
  /** 履歴を戻しているあいだは true（二度押しても、戻るのはひとつだけ） */
  const leaving = useRef(false)

  useEffect(() => {
    const follow = () => {
      leaving.current = false
      setGuide(marked())
    }
    window.addEventListener('popstate', follow)
    return () => window.removeEventListener('popstate', follow)
  }, [])

  const openGuide = useCallback((phone: Phone, button: HTMLElement) => {
    opener.current = button
    const state = window.history.state as Mark
    try {
      window.history.pushState({ ...state, idx: (state?.idx ?? 0) + 1, homeGuide: phone }, '')
    } catch { /* 履歴に残せなくても、ひらける */ }
    setGuide(phone)
  }, [])

  const closeGuide = useCallback(() => {
    if (!marked()) { setGuide(null); return }
    if (leaving.current) return
    leaving.current = true
    window.history.back()
    // 「戻る」に答えないアプリの中でも、かならず閉じる
    window.setTimeout(() => {
      if (!leaving.current) return
      leaving.current = false
      setGuide(null)
    }, BACK_WAIT)
  }, [])

  return { guide, opener, openGuide, closeGuide }
}
