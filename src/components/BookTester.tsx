import { useState } from 'react'
import { BookOpen, Library, Undo2 } from 'lucide-react'
import { ASSET_INK } from '../archive/data'
import type { AssetPages } from '../archive/BookTurntable'
import { bookBuild, bookThickness } from '../archive/bookHeft'
import { readBookTest, saveBookTest, testAssetPages } from '../lib/book-test'
import './EchoStageTester.css'
import './BookTester.css'

// 全体管理（管理者だけ）の「学びの書（テスト用）」。
// 立体の学びの書は、獲得したページの数だけ厚く、重くなる。その厚みと手ごたえを、ページの数を選んで確かめる。
// 何日もひらかなかった本の、表紙のほこり（指でぬぐえる）も、日数を選んで確かめる。
// 選んだものは、このタブを閉じるまで続く。会員の記録（獲得したページ・本をひらいた日時）は変えない。

const CHOICES = [1, 3, 5, 10, 30, 60, 120, 196, 588]
const DUST_DAYS = [0, 3, 7, 14, 30]

/** 本を真上から見た図。厚みは、立体の本と同じ計算 */
function BookFromAbove({ pages }: { pages: number }) {
  const build = bookBuild(bookThickness(pages))
  const [deep, board, half, bulge, strip] = [build.deep, build.board, build.half, build.bulge, build.strip].map((share) => share * 100)
  const counts = testAssetPages(pages)
  const cover = `M100 ${-deep / 2}H${bulge}C${bulge * 0.1} ${-deep / 2} ${bulge * 0.1} ${deep / 2} ${bulge} ${deep / 2}H100V${deep / 2 - board}H${bulge + strip}C${bulge * 0.7} ${deep / 2 - board} ${bulge * 0.7} ${board - deep / 2} ${bulge + strip} ${board - deep / 2}H100Z`
  let at = -half
  return (
    <svg className="book-tester-view" viewBox="-4 -19 108 38" aria-hidden="true">
      {(Object.keys(counts) as (keyof AssetPages)[]).map((id) => {
        const height = (counts[id] / pages) * half * 2
        at += height
        return <rect key={id} x={bulge * 0.8} y={at - height} width={97.5 - bulge * 0.8} height={height} fill={ASSET_INK[id]} />
      })}
      <path d={cover} fill="#c9973f" stroke="#7d5a1f" strokeWidth="0.3" />
    </svg>
  )
}

export default function BookTester({ onOpen }: {
  /** 選んだ本にしたあと、学びのページを開いて、手に取る */
  onOpen: () => void
}) {
  const [test, setTest] = useState(readBookTest)
  const [picked, setPicked] = useState(test.pages ?? 30)
  const [days, setDays] = useState(test.dust ?? 0)
  const testing = test.pages !== undefined || test.dust !== undefined

  return (
    <section className="settings-admin-section echo-tester book-tester" aria-labelledby="overall-book-test-title">
      <div className="settings-preference-row">
        <div className="settings-preference-icon" aria-hidden="true"><Library size={20} /></div>
        <div className="settings-preference-copy">
          <strong id="overall-book-test-title">学びの書（テスト用）</strong>
          <span>学びのページが増えるほど厚く、重くなる本を、好きなページ数で手に取れます。何日もひらかなかった本のほこりも、ためせます</span>
        </div>
      </div>

      <div className="echo-tester-now">
        <p><small>いまの本</small><strong>{testing ? `${test.pages === undefined ? '自分のページの本' : `${test.pages}ページの本`}${test.dust ? `・${test.dust}日ぶんのほこり` : ''}（テスト中）` : '自分の記録のまま'}</strong></p>
        <button type="button" className="overall-management-book-open" onClick={() => setTest(saveBookTest({ pages: undefined, dust: undefined }))} disabled={!testing}>
          <Undo2 size={16} /><span>自分の記録に戻す</span>
        </button>
      </div>

      <div className="echo-tester-choose">
        <figure>
          <BookFromAbove pages={picked} />
          <figcaption>{picked}ページの本を、上から見たところ</figcaption>
        </figure>
        <div className="echo-tester-options">
          <fieldset>
            <legend>ページの数</legend>
            <div className="echo-tester-row">
              {CHOICES.map((pages) => <button type="button" key={pages} aria-pressed={picked === pages} onClick={() => setPicked(pages)}>{pages}ページ</button>)}
            </div>
          </fieldset>
          <fieldset>
            <legend>ほこり（ひらかなかった日数）</legend>
            <div className="echo-tester-row">
              {DUST_DAYS.map((count) => <button type="button" key={count} aria-pressed={days === count} onClick={() => setDays(count)}>{count ? `${count}日` : 'なし'}</button>)}
            </div>
          </fieldset>
        </div>
      </div>

      <div className="echo-tester-actions">
        <button type="button" className="overall-management-book-open is-create" onClick={() => { saveBookTest({ pages: picked, dust: days }); onOpen() }}><BookOpen size={16} /><span>この本を手に取る</span></button>
      </div>
      <p className="settings-admin-note">変わるのは、あなたのこの画面だけです。獲得したページや本をひらいた日の記録、ほかの会員の本はそのままです。ブラウザのタブを閉じると、自分の記録の本に戻ります。</p>
    </section>
  )
}
