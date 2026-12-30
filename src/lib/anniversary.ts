import { useEffect, useMemo, useState } from 'react'
import { isAdmin, joinedOn } from './account'
import { sitePathname, siteUrl } from './site-root'

// 入会した日と同じ日付にだけ、トップページの庭に出る飾り。1ヶ月から5年まで、毎月ある。
// 庭の案内板に「1ヶ月 Anniversary」「1年1ヶ月 Anniversary」のように、たった月日が書いてある。ほかに説明は出さない。
// 飾りの絵は16種類（m1〜m11：◯ヶ月・◯年◯ヶ月、y1〜y5：ちょうど◯年）。案内板の文字だけを、月ごとの別の絵（sign-<月数>）で重ねる。
// 絵は public/meguru/assets/garden/（描き方は tools/anniversary-garden）。背景の絵と同じ大きさで、同じ位置に重ねる。

const LAST_MONTH = 60
const ART_VERSION = '20261230b'

/** 入会した日（YYYY-MM-DD）から見て、today が何か月目の記念日か（1〜60）。記念日でなければ null */
export function gardenMonth(joined: string | null, today: Date): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(joined ?? '')
  if (!match) return null
  const [year, month, date] = match.slice(1).map(Number)
  const months = (today.getFullYear() - year) * 12 + today.getMonth() + 1 - month
  if (months < 1 || months > LAST_MONTH) return null
  // 31日に入会して、その日がない月は、月の最後の日にする（1月31日 → 2月28日）
  const lastDate = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()
  return today.getDate() === Math.min(date, lastDate) ? months : null
}

/** その月の庭に重ねる絵（飾り、案内板の文字の順） */
export function gardenArt(months: number): string[] {
  const scene = months % 12 === 0 ? `y${months / 12}` : `m${months % 12}`
  return [scene, `sign-${months}`].map((name) => `meguru/assets/garden/${name}.webp?v=${ART_VERSION}`)
}

/** 確認用（管理者だけ）：?garden=1〜60（月数。13 なら1年1ヶ月）か y1〜y5 で、その日の庭を見る。記録は変えない */
function previewGardenMonth(): number | null {
  if (sitePathname() !== '/' || !isAdmin()) return null
  const match = /^([my]?)(\d{1,2})$/.exec(new URLSearchParams(window.location.search).get('garden') ?? '')
  if (!match) return null
  const months = Number(match[2]) * (match[1] === 'y' ? 12 : 1)
  return months >= 1 && months <= LAST_MONTH ? months : null
}

/** 今日の庭に重ねる絵。記念日でなければ null。開いたまま日付が変わったら、その場で切りかわる */
export function useGardenDecoration(): string[] | null {
  const [preview] = useState(previewGardenMonth)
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
  const shown = preview ?? month
  return useMemo(() => shown === null ? null : gardenArt(shown).map((path) => siteUrl(path)), [shown])
}
