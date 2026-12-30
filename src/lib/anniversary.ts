import { useCallback, useEffect, useMemo, useState } from 'react'
import { isAdmin, joinedOn } from './account'
import { sitePathname, siteUrl } from './site-root'

// 入会した日と同じ日付にだけ、トップページの庭に出る飾り。1ヶ月から5年まで、毎月ある。
// 庭の案内板に「1ヶ月 Anniversary」「1年1ヶ月 Anniversary」のように、たった月日が書いてある。ほかに説明は出さない。
// 飾りの絵は16種類（m1〜m11：◯ヶ月・◯年◯ヶ月、y1〜y5：ちょうど◯年）。案内板の文字だけを、月ごとの別の絵（sign-<月数>）で重ねる。
// 絵は public/meguru/assets/garden/（描き方は tools/anniversary-garden）。背景の絵と同じ縦横比で、同じ位置に重ねる（大きさの使い分けは garden-size.ts）。

export const GARDEN_LAST_MONTH = 60
const ART_VERSION = '20261230c'

/** 入会した日（YYYY-MM-DD）から見て、today が何か月目の記念日か（1〜60）。記念日でなければ null */
export function gardenMonth(joined: string | null, today: Date): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(joined ?? '')
  if (!match) return null
  const [year, month, date] = match.slice(1).map(Number)
  const months = (today.getFullYear() - year) * 12 + today.getMonth() + 1 - month
  if (months < 1 || months > GARDEN_LAST_MONTH) return null
  // 31日に入会して、その日がない月は、月の最後の日にする（1月31日 → 2月28日）
  const lastDate = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()
  return today.getDate() === Math.min(date, lastDate) ? months : null
}

/** 1 → 1ヶ月、13 → 1年1ヶ月、24 → 2年 */
export function gardenLabel(months: number): string {
  const years = Math.floor(months / 12)
  const rest = months % 12
  return `${years ? `${years}年` : ''}${rest ? `${rest}ヶ月` : ''}`
}

/** その月の庭に重ねる絵（飾り、案内板の文字の順） */
export function gardenArt(months: number): string[] {
  const scene = months % 12 === 0 ? `y${months / 12}` : `m${months % 12}`
  return [scene, `sign-${months}`].map((name) => `meguru/assets/garden/${name}-2048.webp?v=${ART_VERSION}`)
}

/** 案内板が立っている側。睡蓮の月（◯年8ヶ月）だけ、池が見えるように右にある（tools/anniversary-garden/scenes.py の SIGNS） */
export function gardenSignSide(art: readonly string[] | null): 'left' | 'right' | undefined {
  if (!art) return undefined
  return art[0].includes('/m8-') ? 'right' : 'left'
}

// 確認用（管理者だけ）：日付に関係なく、その月の庭を見る。記録（入会日）は変えない。
// - 全体管理の「庭のアニバーサリー（テスト用）」で選ぶ。sessionStorage に置くので、読み込み直しても続き、タブを閉じると終わる
// - ?garden=1〜60（月数。13 なら1年1ヶ月）か y1〜y5 で開く（全体管理で選びなおすまでは、こちらを優先する）
const TEST_KEY = 'meguru-garden-test-v1'

function readTestMonth(): number | null {
  if (!isAdmin()) return null
  const valid = (months: number) => Number.isInteger(months) && months >= 1 && months <= GARDEN_LAST_MONTH ? months : null
  const match = sitePathname() === '/' ? /^([my]?)(\d{1,2})$/.exec(new URLSearchParams(window.location.search).get('garden') ?? '') : null
  const linked = match ? valid(Number(match[2]) * (match[1] === 'y' ? 12 : 1)) : null
  if (linked !== null) return linked
  try { return valid(Number(window.sessionStorage.getItem(TEST_KEY))) } catch { return null }
}

export type GardenDecoration = {
  /** 庭の絵に重ねる絵。記念日でなければ null */
  art: string[] | null
  /** 今日が何か月目の記念日か（本当の入会日から）。記念日でなければ null */
  month: number | null
  /** 全体管理で選んだ、テスト用の月。選んでいなければ null */
  testMonth: number | null
  setTestMonth: (months: number | null) => void
}

/** 今日の庭の飾り。開いたまま日付が変わったら、その場で切りかわる */
export function useGardenDecoration(): GardenDecoration {
  const [testMonth, setTest] = useState(readTestMonth)
  const setTestMonth = useCallback((months: number | null) => {
    if (!isAdmin()) return
    setTest(months)
    try {
      if (months === null) window.sessionStorage.removeItem(TEST_KEY)
      else window.sessionStorage.setItem(TEST_KEY, String(months))
    } catch { /* 読み込み直すまでの表示だけにする */ }
    // ?garden=… のリンクで開いていると、読み込み直したときにリンクの月へ戻ってしまうので、URL からも外す
    const address = new URL(window.location.href)
    if (!address.searchParams.has('garden')) return
    address.searchParams.delete('garden')
    window.history.replaceState(window.history.state, '', address)
  }, [])
  const [month, setMonth] = useState(() => gardenMonth(joinedOn(), new Date()))
  useEffect(() => {
    let timer = 0
    const update = () => {
      const now = new Date()
      setMonth(gardenMonth(joinedOn(), now))
      window.clearTimeout(timer)
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
      timer = window.setTimeout(update, midnight.getTime() - now.getTime() + 500)
    }
    // 端末が眠っているあいだに日付が変わることもあるので、画面に戻ったときも見なおす
    const onVisible = () => { if (document.visibilityState === 'visible') update() }
    update()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])
  const shown = testMonth ?? month
  const art = useMemo(() => shown === null ? null : gardenArt(shown).map((path) => siteUrl(path)), [shown])
  return useMemo(() => ({ art, month, testMonth, setTestMonth }), [art, month, testMonth, setTestMonth])
}
