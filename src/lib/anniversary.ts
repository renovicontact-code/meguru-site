import { useEffect, useState } from 'react'
import { isAdmin, joinedOn } from './account'
import { sitePathname, siteUrl } from './site-root'

// 入会した日と同じ日付にだけ、トップページの庭に出る飾り。
// 1〜11か月と、1〜5年の16種類。どの画面にも説明は出さない（気づいた人だけの楽しみ）。
// 絵は public/meguru/assets/garden/（描き方は tools/anniversary-garden）。背景の絵と同じ縦横比で、同じ位置に重ねる。

const MONTHS = 11
const YEARS = 5

export type GardenDay = `m${number}` | `y${number}`

/** 入会した日（YYYY-MM-DD）から見て、today が何か月・何年の記念日か。記念日でなければ null */
export function gardenDay(joined: string | null, today: Date): GardenDay | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(joined ?? '')
  if (!match) return null
  const [year, month, date] = match.slice(1).map(Number)
  const months = (today.getFullYear() - year) * 12 + today.getMonth() + 1 - month
  if (months < 1) return null
  // 31日に入会して、その日がない月は、月の最後の日にする（1月31日 → 2月28日）
  const lastDate = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()
  if (today.getDate() !== Math.min(date, lastDate)) return null
  if (months <= MONTHS) return `m${months}`
  return months % 12 === 0 && months / 12 <= YEARS ? `y${months / 12}` : null
}

/** 確認用（管理者だけ）：?garden=m1〜m11・y1〜y5 で、その日の庭を見る。記録は変えない */
function previewGardenDay(): GardenDay | null {
  if (sitePathname() !== '/' || !isAdmin()) return null
  const match = /^([my])(\d{1,2})$/.exec(new URLSearchParams(window.location.search).get('garden') ?? '')
  if (!match) return null
  const count = Number(match[2])
  return count >= 1 && count <= (match[1] === 'm' ? MONTHS : YEARS) ? `${match[1]}${count}` as GardenDay : null
}

/** 今日の庭の飾りの絵。記念日でなければ null。開いたまま日付が変わったら、その場で切りかわる */
export function useGardenDecoration(): string | null {
  const [preview] = useState(previewGardenDay)
  const [day, setDay] = useState(() => gardenDay(joinedOn(), new Date()))
  useEffect(() => {
    let timer = 0
    const update = () => {
      const now = new Date()
      setDay(gardenDay(joinedOn(), now))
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
  const shown = preview ?? day
  return shown ? siteUrl(`meguru/assets/garden/${shown}.webp`) : null
}
