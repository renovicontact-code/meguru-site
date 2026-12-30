import { useState } from 'react'
import { CalendarHeart, Eye, Undo2 } from 'lucide-react'
import type { GardenDecoration } from '../lib/anniversary'
import { gardenArt, gardenLabel, GARDEN_LAST_MONTH } from '../lib/anniversary'
import { siteUrl } from '../lib/site-root'
import './EchoStageTester.css'
import './GardenTester.css'

// 全体管理（管理者だけ）の「庭のアニバーサリー（テスト用）」。
// 入会した日と同じ日付にだけ出るトップページの庭の飾りを、日付に関係なく選んで見る。
// 選んだ月は、このタブを閉じるまで続く。会員の記録（入会日）は変えない。

const LAST_YEAR = GARDEN_LAST_MONTH / 12
const YEARS = Array.from({ length: LAST_YEAR + 1 }, (_, year) => year)
const MONTHS = Array.from({ length: 12 }, (_, month) => month)

export default function GardenTester({ garden, onShow }: {
  garden: GardenDecoration
  /** 選んだ庭にしたあと、全体管理を閉じてトップページを見せる */
  onShow: () => void
}) {
  const [picked, setPicked] = useState(garden.testMonth ?? garden.month ?? 1)
  const year = Math.floor(picked / 12)
  const month = picked % 12
  const chooseYear = (next: number) => setPicked(next === LAST_YEAR ? GARDEN_LAST_MONTH : next * 12 + (next === 0 && month === 0 ? 1 : month))
  const now = garden.testMonth !== null
    ? `${gardenLabel(garden.testMonth)}のアニバーサリー（テスト中）`
    : garden.month !== null ? `${gardenLabel(garden.month)}のアニバーサリー（今日が記念日）` : 'ふだんの庭'

  return (
    <section className="settings-admin-section echo-tester garden-tester" aria-labelledby="overall-garden-title">
      <div className="settings-preference-row">
        <div className="settings-preference-icon" aria-hidden="true"><CalendarHeart size={20} /></div>
        <div className="settings-preference-copy">
          <strong id="overall-garden-title">庭のアニバーサリー（テスト用）</strong>
          <span>1ヶ月から5年まで、記念日の庭をいつでもトップページに出せます</span>
        </div>
      </div>

      <div className="echo-tester-now">
        <p><small>いまの庭</small><strong>{now}</strong></p>
        <button type="button" className="overall-management-book-open" onClick={() => garden.setTestMonth(null)} disabled={garden.testMonth === null}>
          <Undo2 size={16} /><span>ふだんの庭に戻す</span>
        </button>
      </div>

      <div className="echo-tester-choose">
        <figure>
          <div className="garden-tester-view" aria-hidden="true">
            {['meguru/assets/morning-garden-2048.webp', ...gardenArt(picked)].map((path) => <img key={path} src={siteUrl(path)} alt="" />)}
          </div>
          <figcaption>{gardenLabel(picked)}のアニバーサリー</figcaption>
        </figure>
        <div className="echo-tester-options">
          <fieldset>
            <legend>年</legend>
            <div className="echo-tester-row">
              {YEARS.map((item) => (
                <button type="button" key={item} aria-pressed={year === item} onClick={() => chooseYear(item)}>{item === 0 ? '1年未満' : `${item}年`}</button>
              ))}
            </div>
          </fieldset>
          {year < LAST_YEAR && (
            <fieldset>
              <legend>月</legend>
              <div className="echo-tester-row">
                {MONTHS.filter((item) => year > 0 || item > 0).map((item) => (
                  <button type="button" key={item} aria-pressed={month === item} onClick={() => setPicked(year * 12 + item)}>{item === 0 ? `ちょうど${year}年` : `${item}ヶ月`}</button>
                ))}
              </div>
            </fieldset>
          )}
        </div>
      </div>

      <div className="echo-tester-actions">
        <button type="button" className="overall-management-book-open is-create" onClick={() => { garden.setTestMonth(picked); onShow() }}><Eye size={16} /><span>この庭をトップページで見る</span></button>
      </div>
      <p className="settings-admin-note">変わるのは、あなたのこの画面だけです。会員の入会日や、ほかの会員の庭はそのままです。ブラウザのタブを閉じると、ふだんの庭に戻ります。</p>
    </section>
  )
}
