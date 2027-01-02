import { memo, useCallback, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type Ref } from 'react'
import { flushSync } from 'react-dom'
import { rimLengths, type BookRim } from './binding'
import type { BookLayout, ReaderPage } from './bookTypes'
import { boxFor } from './turnDom'
import { TurnEngine, type EngineHooks, type TurnSound } from './turnEngine'
import { thickOf } from './turnFit'
import { paperGrain } from './turnPaper'
import type { WornPaper } from './wornPaper'
import './page-turn.css'

// めくれる一冊の本。紙・表紙・束・影と、めくる動きを受けもつ（刷ってあるものは renderPage が描く）。
//
// 使いかた
// ・置いた場所（position のある親）いっぱいに広がり、本をまん中に置く。ページの大きさは layout のもの。合う大きさは turnFit.ts の fitBook で決める
// ・index は「いま開いている場所」。めくり終わるたびに onIndex で知らせるので、そのまま返せばよい。動きなしで開きなおすときも、これを変える
// ・紙をめくって移るときは handle の turn・leafTo を呼ぶ
// ・onSound の音は、鳴らす側で作る（ここは、いつ・どれくらいの強さかを知らせるだけ）

export type { TurnSound } from './turnEngine'

export type PageTurnerHandle = {
  /** 一枚めくる（1 = 次へ、-1 = 前へ） */
  turn: (step: 1 | -1) => void
  /** そのページまで、ぱらぱらとめくって開く */
  leafTo: (index: number) => void
  /** 動いている紙を、その場で落ちつかせる（ほかの画面へ移る前など） */
  settle: () => void
}

/** 小口に見えるつめ（章の色）。useBookPages の chapters を、そのまま渡せる */
export type TurnMark = { label: string; color: string; first: number; count: number; tab: { top: number; height: number } }

export type PageTurnerProps = {
  layout: BookLayout
  index: number
  /** 見開きか、一枚ずつか */
  spread: boolean
  /** サイトの設定「動きを減らす」：めくらずに、短く入れかわる */
  reduced?: boolean
  /** false のあいだは、指にもキーにも応えない（上に別の窓を開いているときなど） */
  active?: boolean
  /** false のあいだは、めくる紙の絵（iPhone で 100 MB ほど）を持たない */
  paint?: boolean
  renderPage: (page: ReaderPage, use: 'rest' | 'moving') => ReactNode
  onIndex: (index: number) => void
  /** 紙が手をはなれて、向かうページが決まった（着くと onIndex が来る。もどったときは、もとのページ） */
  onHead?: (index: number) => void
  /** 紙の音。strength は 0〜1、ms はその動きの長さ（lift … 紙を起こす、sweep … めくれる、land … 寝る、riffle … ぱらぱら、end … はじめとおわりで、たわむ） */
  onSound?: (kind: TurnSound, strength: number, ms: number) => void
  /** めくらないところ（ページのまん中など）を押した */
  onMiddle?: () => void
  /** つめ（その章のはじめへ）や、Home・End のキーで、離れたページへ移りたい。渡さなければ、ここでめくる */
  onFar?: (index: number) => void
  /** 紙が動いているあいだ true（ページを測る手を止める） */
  onBusy?: (busy: boolean) => void
  handle?: Ref<PageTurnerHandle>
  marks?: readonly TurnMark[]
  /** しおりひもをはさんだページ */
  ribbon?: number | null
  /** 表紙の色（CSS の背景） */
  cover?: string
  /** 表紙のふちの寸法（turnFit.ts の fitBook）と、そこに巻く絵（BookBinding.tsx） */
  rim?: BookRim
  binding?: ReactNode
  /** 傷んだ本の、紙の絵（wornPaper.ts）。なければ、CSS だけで古びさせる */
  worn?: WornPaper | null
  /** まだ、だれにも見えていない（上の演出の本と同じしみになるように、ひらくページに合わせて、しみの組を決めなおしてよい） */
  unseen?: boolean
}

const PLAIN: BookRim = { scale: 0, thick: 8, side: 6, head: 6, foot: 6, back: 6, lean: 0 }

type Shown = Pick<PageTurnerProps, 'layout' | 'renderPage'>

const SILENT: EngineHooks = { onIndex: () => {}, onHead: () => {}, onSound: () => {}, onBusy: () => {}, onMiddle: () => {}, onFar: () => {}, onNeed: () => {} }

const PageSlot = memo(function PageSlot({ engine, page, right, odd, renderPage }: { engine: TurnEngine; page: ReaderPage; right: boolean; odd: boolean; renderPage: PageTurnerProps['renderPage'] }) {
  const { key } = page
  const place = useCallback((root: HTMLDivElement | null) => (root ? engine.addSlot(key, root) : undefined), [engine, key])
  const side = right ? 'is-right' : 'is-left'
  return (
    <div className={`pt-slot ${side}`} data-key={key} ref={place}>
      <div className="pt-clip">
        <div className="pt-hold">
          <div className={`pt-sheet ${side}`} data-leaf={odd ? 'odd' : 'even'}>{renderPage(page, 'rest')}</div>
          <i className="pt-grain" />
          <div className={`pt-shade ${side}`}><i className="pt-tint" /></div>
        </div>
      </div>
    </div>
  )
})

/** ページの下にある紙：見返し（本のはじめとおわり）と、まだ何も刷っていない紙。めくる紙の絵も、ここから撮る */
function Ground({ side }: { side: 'is-left' | 'is-right' }) {
  const leaf = side === 'is-left' ? 'odd' : 'even'
  return (
    <div className={`pt-ground ${side}`} aria-hidden="true">
      <div className={`pt-sheet pt-end ${side}`} data-leaf={leaf} />
      <div className={`pt-sheet pt-blank ${side}`} data-leaf={leaf} />
      <i className="pt-grain" />
    </div>
  )
}

/** 束。つめの色が、その章のある深さに、少しずつのぞく */
function Stack({ side, marks, total, thick }: { side: 'is-left' | 'is-right'; marks: readonly TurnMark[]; total: number; thick: number }) {
  return (
    <div className={`pt-stack ${side}`} aria-hidden="true">
      {marks.map(({ label, color, first, count, tab }) => {
        const from = side === 'is-left' ? first : total - first - count
        return <i key={label} className="pt-mark" style={{ [side === 'is-left' ? 'left' : 'right']: (from / total) * thick, width: Math.max(3, (count / total) * thick), top: tab.top, height: tab.height, '--mark': color } as CSSProperties} />
      })}
    </div>
  )
}

export function PageTurner(props: PageTurnerProps) {
  const { layout, index, spread, reduced = false, active = true, paint = true, renderPage, onIndex, onHead, onSound, onMiddle, onFar, onBusy, handle, marks = [], ribbon = null, cover, rim = PLAIN, binding, worn = null, unseen = false } = props
  const root = useRef<HTMLDivElement>(null)
  const [engine] = useState(() => new TurnEngine({ pages: layout.pages, width: layout.pageWidth, height: layout.pageHeight, spread, thick: rim.thick, lean: rim.lean, reduced, active, paint, worn, index }, SILENT))
  const [need, setNeed] = useState(engine.pages)
  /** めくっているあいだは、はじめのページ割りと刷りもののまま（紙の上の文字が、途中で変わらないように） */
  const [held, setHeld] = useState<Shown | null>(null)
  const [voice, setVoice] = useState('')

  useLayoutEffect(() => {
    engine.setHooks({
      onIndex: (at) => {
        const page = layout.pages[at]
        setVoice(page ? `${page.label}${page.folio === null ? '' : `、${page.folio}ページ`}` : '')
        onIndex(at)
      },
      onHead: (at) => onHead?.(at),
      onSound: (kind, strength, ms) => onSound?.(kind, strength, ms),
      onMiddle: () => onMiddle?.(),
      onFar: (to) => (onFar ? onFar(to) : engine.leafTo(to)),
      onBusy: (busy) => { setHeld(busy ? { layout, renderPage } : null); onBusy?.(busy) },
      onNeed: (pages, now) => {
        const set = () => { setNeed(pages); if (!engine.isBusy) setHeld(null) }
        if (now) flushSync(set); else set()
      },
    })
  })
  useLayoutEffect(() => { engine.setBook({ pages: layout.pages, width: layout.pageWidth, height: layout.pageHeight, spread, thick: rim.thick, lean: rim.lean, reduced, active, paint, worn, index }) }, [engine, layout, spread, rim.thick, rim.lean, reduced, active, paint, worn, index])
  useLayoutEffect(() => {
    if (!root.current) return
    engine.attach(root.current)
    return () => engine.detach()
  }, [engine])
  // 呼ぶ側が、同じ押したときのうちにページ割りを新しくしていても、それが届いてからめくる
  useImperativeHandle(handle, () => ({
    turn: (step) => queueMicrotask(() => engine.turn(step)),
    leafTo: (to) => queueMicrotask(() => engine.leafTo(to)),
    settle: () => engine.settleNow(),
  }), [engine])

  const shown = held ?? { layout, renderPage }
  const { pages, pageWidth, pageHeight } = shown.layout
  const places = useMemo(() => new Map(pages.map((page, at) => [page.key, at])), [pages])
  const total = Math.max(1, pages.length)
  const thick = thickOf(total, rim.thick)
  const { out, band, nook, hem, tuck, pin } = rimLengths(rim.scale)
  const grain = paperGrain()
  const chapter = marks.find((mark) => mark.first <= index && index < mark.first + mark.count)
  const open = spread ? (index + 1) >> 1 : index
  // しみの二組を、紙一枚ごとに代わるがわる。はじめにひらくページは、ひらく演出の本と同じ組にする（左に寝ている紙が奇数枚なら、ずらす）
  const [shift, setShift] = useState(open & 1)
  if (unseen && shift !== (open & 1)) setShift(open & 1)
  const tied = ribbon === null ? 0 : spread ? (ribbon + 1) >> 1 : ribbon
  const size = {
    '--pt-w': `${pageWidth}px`, '--pt-h': `${pageHeight}px`, '--pt-thick': `${thick}px`, '--pt-box': `${boxFor(pageWidth, pageHeight)}px`,
    // 束の厚みは 0.5px きざみ。革の外がわの線は、画素の境い目に
    '--pt-side': `${rim.side + (thick % 1)}px`, '--pt-head': `${rim.head}px`, '--pt-foot': `${rim.foot}px`, '--pt-back': `${rim.back}px`, '--pt-one': `${rim.scale}px`,
    '--pt-out': `${out}px`, '--pt-band': `${band}px`, '--pt-nook': `${nook}px`, '--pt-hem': `${hem}px`, '--pt-tuck': `${tuck}px`, '--pt-pin': `${pin}px`,
    ...(worn ? { '--pt-sheet-left': `url("${worn.paper.left.url}")`, '--pt-sheet-right': `url("${worn.paper.right.url}")`, '--pt-shape-left': `url("${worn.paper.left.cut}")`, '--pt-shape-right': `url("${worn.paper.right.cut}")`, '--pt-stain-left': `url("${worn.stain.left.url}")`, '--pt-stain-right': `url("${worn.stain.right.url}")`, '--pt-under-left': `url("${worn.under.left.url}")`, '--pt-under-right': `url("${worn.under.right.url}")` } : {}),
    '--pt-grain': grain ? `url("${grain.url}")` : 'none', '--pt-grain-size': `${grain?.size ?? 256}px`, ...(cover ? { '--pt-cover': cover } : {}),
  } as CSSProperties
  return (
    <div className="page-turner" data-view={spread ? 'spread' : 'single'} data-ruin={worn?.level} ref={root} style={size} role="group" aria-roledescription="本" aria-label="学びの書" tabIndex={-1}>
      <div className="pt-room"><div className="pt-book">
        <div className="pt-cover" aria-hidden="true" />
        {binding}
        <Stack side="is-left" marks={spread ? marks : []} total={total} thick={thick} />
        <Stack side="is-right" marks={marks} total={total} thick={thick} />
        {ribbon !== null && <i className={`pt-ribbon${tied === open ? '' : tied < open ? ' is-past' : ' is-ahead'}`} aria-hidden="true" />}
        <div className="pt-bed">
          <Ground side="is-left" />
          <Ground side="is-right" />
          {need.map((page) => {
            const at = places.get(page.key)
            const leaf = spread ? (at ?? 0) >> 1 : at ?? 0
            return <PageSlot key={page.key} engine={engine} page={at === undefined ? page : pages[at]} right={!spread || (at ?? 0) % 2 === 0} odd={(leaf + shift) % 2 === 1} renderPage={shown.renderPage} />
          })}
          <div className="pt-past" aria-hidden="true"><div className="pt-slot pt-flap"><div className="pt-clip"><div className="pt-hold"><div className="pt-sheet is-left" data-leaf="odd" /><i className="pt-grain" /><div className="pt-shade is-left"><i className="pt-tint" /></div></div></div></div></div>
          <div className="pt-under" aria-hidden="true"><i className="pt-cast" /></div>
        </div>
        {/* 一枚ずつの本（おもに電話）では、つめは印だけ。親指でめくるところと、ちょうど重なるので、押すところは置かない */}
        {spread && marks.map((mark) => {
          const left = mark.first < index
          if (mark === chapter) return null
          return <button key={mark.label} type="button" data-sfx="none" className={`pt-tab${left ? ' is-left' : ''}`} style={{ top: mark.tab.top, height: mark.tab.height }} aria-label={`${mark.label}の章を開く`} onClick={() => (onFar ? onFar(mark.first) : engine.leafTo(mark.first))}><span aria-hidden="true">{mark.label}</span></button>
        })}
      </div></div>
      <i className="pt-shield" aria-hidden="true" />
      <p className="pt-voice" aria-live="polite">{voice}</p>
    </div>
  )
}
