import { useState } from 'react'
import { Eye, Turtle, Undo2 } from 'lucide-react'
import { joinDateKnown, turtleOnTestDay, turtleTestLast, turtleTestMonth } from '../hooks/use-turtle-day'
import type { GardenTurtleWalk } from '../hooks/use-turtle-day'
import type { GardenDecoration } from '../lib/anniversary'
import './EchoStageTester.css'
import './GardenTurtleTester.css'

// 全体管理（管理者だけ）の「庭の亀（テスト用）」。
// 入会した日から1年かけて庭を横切る亀を、日付に関係なく、選んだ日の場所に置いて見る。
// 選んだ日は、このタブを閉じるまで続く。会員の記録（入会日）は変えない。

const MONTHS: readonly (readonly [label: string, months: number])[] = [
  ['入会した日', 0], ['1ヶ月', 1], ['3ヶ月', 3], ['半年', 6], ['1年', 12], ['1年半', 18], ['2年', 24], ['3年', 36],
]

export default function GardenTurtleTester({ turtle, garden, onShow }: {
  turtle: GardenTurtleWalk
  /** 「庭のアニバーサリー（テスト用）」で月を選んでいるあいだは、亀もその記念日の場所にいる */
  garden: GardenDecoration
  /** 選んだ日の亀にしたあと、全体管理を閉じてトップページを見せる */
  onShow: () => void
}) {
  const last = turtleTestLast()
  const [picked, setPicked] = useState(() => Math.min(last, turtle.testDay ?? turtle.day?.steps ?? 0))
  const pick = (steps: number) => setPicked(Math.max(0, Math.min(last, steps)))
  const spot = turtleOnTestDay(picked)
  const quick = MONTHS.map(([label, months]) => ({ label, steps: turtleTestMonth(months) }))
  const now = turtle.testDay !== null
    ? `入会から${turtle.testDay}日目の場所（テスト中）`
    : turtle.day
      ? `入会から${turtle.day.steps}日目の場所${garden.testMonth !== null ? '（庭のアニバーサリーのテスト中）' : ''}`
      : joinDateKnown() ? '入会日がまだ来ていないため、出ていません' : '入会日の記録がないため、出ていません'

  return (
    <section className="settings-admin-section echo-tester turtle-tester" aria-labelledby="overall-turtle-title">
      <div className="settings-preference-row">
        <div className="settings-preference-icon" aria-hidden="true"><Turtle size={20} /></div>
        <div className="settings-preference-copy">
          <strong id="overall-turtle-title">庭の亀（テスト用）</strong>
          <span>1年かけて庭を横切る亀を、好きな日の場所で見られます</span>
        </div>
      </div>

      <div className="echo-tester-now">
        <p><small>いまの亀</small><strong>{now}</strong></p>
        <button type="button" className="overall-management-book-open" onClick={() => { turtle.setTestDay(null); garden.setTestMonth(null) }} disabled={turtle.testDay === null && garden.testMonth === null}>
          <Undo2 size={16} /><span>今日の場所に戻す</span>
        </button>
      </div>

      <div className="echo-tester-options turtle-tester-options">
        <fieldset>
          <legend>日をえらぶ</legend>
          <div className="echo-tester-row">
            {quick.map(({ label, steps }) => (
              <button type="button" key={label} aria-pressed={picked === steps} onClick={() => pick(steps)}>{label}</button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>1日ずつ動かす</legend>
          <div className="echo-tester-row turtle-tester-slide settings-volume-control">
            <button type="button" onClick={() => pick(picked - 1)} disabled={picked === 0}>1日前</button>
            <input
              type="range" min="0" max={last} step="1" value={picked}
              aria-label="入会からの日数" aria-valuetext={`入会から${picked}日目`}
              onInput={(event) => pick(Number(event.currentTarget.value))}
              onChange={(event) => pick(Number(event.target.value))}
            />
            <button type="button" onClick={() => pick(picked + 1)} disabled={picked === last}>1日後</button>
          </div>
          {spot && <p className="turtle-tester-day">入会から{picked}日目（{spot.year}年目・{spot.direction === 'right' ? '左から右へ' : '右から左へ'}）</p>}
        </fieldset>
      </div>

      <div className="echo-tester-actions">
        <button type="button" className="overall-management-book-open is-create" onClick={() => { turtle.setTestDay(picked); onShow() }}><Eye size={16} /><span>この日の亀をトップページで見る</span></button>
      </div>
      <p className="settings-admin-note">変わるのは、あなたのこの画面だけです。会員の入会日や、ほかの会員の庭はそのままです。ブラウザのタブを閉じると、今日の場所に戻ります。{garden.testMonth !== null && '「今日の場所に戻す」を押すと、庭のアニバーサリーのテストも終わります。'}</p>
    </section>
  )
}
