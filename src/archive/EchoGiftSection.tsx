import { useMemo, useState } from 'react'
import { ArrowRight, CheckCircle2, Gift, HeartPulse, Info, LockKeyhole } from 'lucide-react'
import AnimatedNumber from './AnimatedNumber'
import { Sigil } from './components/Artwork'
import { formatDate } from './data'
import { VOLUME_LABELS, acquiredStage, volumeTitle } from './learning'
import { learningPages } from '../lib/learning-pages'
import type { Book, VolumeStage } from './types'

// エコーへページを与える状況（すみか側の記録から、App が渡す）
export type EchoGiftState = {
  /** すでにエコーに与えたページの記録ID */
  givenIds: string[]
  /** いまのエコーの生命力（0〜100） */
  vitality: number
  /** シーン4（最初のページを物語で与える場面）を見終えているか。見終えるまでは、ここから与えない */
  ready: boolean
  /** シーン4で与えた学びのページのID */
  scene4BookId: string
}

export type EchoGiftResult = { before: number; after: number; count: number }

type GiftEntry = {
  key: string
  giftId: string
  book: Book
  stage: VolumeStage
  given: boolean
  acquiredAt?: string
}

type GiftFilter = 'all' | 'pending' | 'given'

export const PAGE_VITALITY = 25
const STAGES: VolumeStage[] = [1, 2, 3]

function giftEntries(books: Book[], gifts: EchoGiftState): GiftEntry[] {
  const api = learningPages()
  const entries: GiftEntry[] = []
  books.forEach((book) => {
    const through = acquiredStage(book)
    STAGES.filter((stage) => stage <= through).forEach((stage) => {
      const acquisition = book.pageAcquisitions?.find((item) => item.stage === stage)
      entries.push({
        key: `${book.id}-${stage}`,
        giftId: api.giftId(book.id, stage),
        book,
        stage,
        given: api.isPageGiven(gifts.givenIds, book.id, stage, gifts.scene4BookId),
        acquiredAt: acquisition?.acquiredAt ?? (stage === 1 ? book.discoveredAt : undefined),
      })
    })
  })
  // まだ与えていないページを先に、そのなかでは新しく獲得した順に並べる。
  return entries.sort((a, b) => Number(a.given) - Number(b.given) || (Date.parse(b.acquiredAt ?? '') || 0) - (Date.parse(a.acquiredAt ?? '') || 0))
}

export default function EchoGiftSection({ ownedBooks, gifts, onGive, onGoHome, reduced }: {
  ownedBooks: Book[]
  gifts: EchoGiftState
  onGive: (giftIds: string[]) => EchoGiftResult | null
  onGoHome: () => void
  reduced: boolean
}) {
  const [filter, setFilter] = useState<GiftFilter>('all')
  const [result, setResult] = useState<EchoGiftResult | null>(null)
  const [error, setError] = useState('')
  const entries = useMemo(() => giftEntries(ownedBooks, gifts), [ownedBooks, gifts])
  const pending = entries.filter((entry) => !entry.given)
  const given = entries.length - pending.length
  const shown = entries.filter((entry) => filter === 'all' || (filter === 'pending' ? !entry.given : entry.given))
  const projected = Math.min(100, gifts.vitality + PAGE_VITALITY * pending.length)

  const giveAll = () => {
    setError('')
    const saved = onGive(pending.map((entry) => entry.giftId))
    if (!saved) {
      setError('エコーに与えられませんでした。もう一度お試しください。')
      return
    }
    setResult(saved)
    setFilter('all')
  }

  return (
    <section className="echo-gift-manager" aria-label="エコーに与えた学びのページ">
      <div className="echo-gift-intro">
        <p>動画会員サイトでページを獲得したあと、エコーに与える前に画面を閉じてしまった場合も、ここからまとめて与えられます。</p>
        <div className="echo-gift-counts" aria-label={`獲得${entries.length}枚、与えた${given}枚、まだ与えていない${pending.length}枚`}>
          <span><strong><AnimatedNumber value={entries.length} reduced={reduced} /></strong><small>獲得したページ</small></span>
          <span><strong><AnimatedNumber value={given} reduced={reduced} /></strong><small>与えた</small></span>
          <span className={pending.length ? 'is-pending' : ''}><strong><AnimatedNumber value={pending.length} reduced={reduced} /></strong><small>まだ与えていない</small></span>
        </div>
      </div>

      <div className="echo-gift-action">
        <div className="echo-gift-vitality">
          <HeartPulse size={18} aria-hidden="true" />
          <span>いまのエコーの生命力</span>
          <strong>{gifts.vitality}％</strong>
          <span className="echo-gift-meter" aria-hidden="true"><i style={{ width: `${gifts.vitality}%` }} /></span>
        </div>
        {result ? (
          <div className="echo-gift-result" role="status">
            <CheckCircle2 size={20} aria-hidden="true" />
            <div>
              <b>{result.count}枚のページをエコーに与えました</b>
              <span>{result.after > result.before ? `生命力 ${result.before}％ → ${result.after}％` : '生命力は100％のままです。すみかで、力が満ちていくエコーを見られます。'}</span>
            </div>
            <button type="button" className="primary-button" onClick={onGoHome}>すみかでエコーを見る<ArrowRight size={16} aria-hidden="true" /></button>
          </div>
        ) : (
          <>
            <button type="button" className="primary-button echo-gift-button" onClick={giveAll} disabled={!gifts.ready || pending.length === 0}>
              <Gift size={18} aria-hidden="true" />
              {pending.length ? `まだ与えていないページを、すべてエコーに与える（${pending.length}枚）` : 'まだ与えていないページはありません'}
            </button>
            <p className="echo-gift-note">
              {!gifts.ready
                ? <><LockKeyhole size={14} aria-hidden="true" />最初のページは、物語（シーン4）の中でエコーに与えます。シーン4を見終えると、ここからまとめて与えられます。</>
                : pending.length
                  ? <><Info size={14} aria-hidden="true" />{gifts.vitality >= 100 ? '生命力はすでに最大です。与えたページは記録に残ります。' : `1枚ごとに生命力が${PAGE_VITALITY}％上がります（最大100％）。すべて与えると ${gifts.vitality}％ → ${projected}％ になります。`}</>
                  : <><CheckCircle2 size={14} aria-hidden="true" />獲得したページは、すべてエコーに与えています。</>}
            </p>
          </>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>

      <div className="manager-controls echo-gift-controls">
        <div className="manager-status-filters" role="group" aria-label="エコーに与えたかどうかで絞り込み">
          {([['all', 'すべて', entries.length], ['pending', 'まだ与えていない', pending.length], ['given', '与えた', given]] as const).map(([value, label, count]) => (
            <button key={value} type="button" className={filter === value ? 'active' : ''} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}<span>{count}</span></button>
          ))}
        </div>
      </div>

      {shown.length ? (
        <ul className="echo-gift-list" aria-live="polite">
          {shown.map((entry) => (
            <li key={entry.key} className={`echo-gift-item genre-border-${entry.book.genre} ${entry.given ? 'is-given' : 'is-pending'}`}>
              <Sigil genre={entry.book.genre} size={22} />
              <div className="echo-gift-item-main">
                <span className="echo-gift-item-labels"><span className={`echo-gift-stage stage-${entry.stage}`}>{VOLUME_LABELS[entry.stage]}</span>{entry.acquiredAt && <small>獲得・{formatDate(entry.acquiredAt)}</small>}</span>
                <b>{volumeTitle(entry.book, entry.stage) || '無題の学び'}</b>
              </div>
              <span className={`echo-gift-status ${entry.given ? 'is-given' : 'is-pending'}`}>
                {entry.given ? <><CheckCircle2 size={14} aria-hidden="true" />与えた</> : <><Gift size={14} aria-hidden="true" />まだ与えていない</>}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="manager-empty echo-gift-empty">
          <Gift size={30} aria-hidden="true" />
          <h2>{entries.length ? '条件に合うページはありません' : 'まだ獲得したページはありません'}</h2>
          <p>{entries.length ? '絞り込みを変えて、もう一度確かめてください。' : '動画会員サイトで動画を学ぶと、学びのページを獲得できます。'}</p>
        </div>
      )}
    </section>
  )
}
