import { Fragment, useContext, type CSSProperties, type ReactNode } from 'react'
import { ArrowRight, PenLine } from 'lucide-react'
import { ColophonText } from '../BookTurntable'
import LearningCloze from '../components/LearningCloze'
import { Sigil } from '../components/Artwork'
import { StageHint } from '../components/StageRules'
import { GENRES } from '../data'
import { EMBLEM } from '../emblem'
import { VOLUME_LABELS } from '../learning'
import { STAGE_MARKS } from '../stageRules'
import type { VolumeStage } from '../types'
import { stageSection } from './bookTypes'
import { sourceText, type Block, type Imprint, type Segment, type SolidBlock, type SourcePart, type TextBlock } from './bookSections'
import { emptyLines, entryEnd, entryLines, entryStages, guideAgain, guideLines, marksRoom, sourceLines, themeLines, titleLines, type GuideForm } from './headlines'
import { useLifted, useNotesText, useNotesUsed } from './liftedNotes'
import { headlineMarks, type Line, type Mark } from './lines'
import { GUIDE_GAP, TEXT_STYLE, guideForm, solidHeight, sourceDrop, type Piece } from './paginate'
import { PrintContext } from './printContext'
import { chapterStyle } from './printStyle'
import { ENTRY_LEFT, type Typeset } from './typeset'

// 学びの書のページに刷るもの、ひとつひとつ。
// 行の切れ目と約物のつめかたは lines.ts、題の行は headlines.ts、置く場所は paginate.ts が決めてある。ここでは、そのとおりに刷る（ブラウザーには折り返させない）。

/** 目次の点線の、点のあいだ（px。book-pages.css の .bp-leader と同じ） */
const DOT = 5

/** 本をひらいた形（上下の辺が、まんなかで折れる、ゆるい弧）。学びのページの絵（learning-page.webp）の枠と同じ */
function bookShape(width: number, height: number, inset: number): string {
  const bow = Math.max(3, width * 0.0125)
  const [left, right, middle] = [inset, width - inset, width / 2]
  const [top, bottom] = [inset + bow, height - inset - bow]
  const quarter = (middle - left) / 2
  return `M${left} ${top}Q${left + quarter} ${top - bow * 2} ${middle} ${top - bow * 0.2}Q${right - quarter} ${top - bow * 2} ${right} ${top}V${bottom}Q${right - quarter} ${bottom + bow * 2} ${middle} ${bottom + bow * 0.2}Q${left + quarter} ${bottom + bow * 2} ${left} ${bottom}Z`
}
/** 上の二つのかどの、折り紙のかど */
function cornerShapes(width: number, inset: number): string {
  const top = inset + Math.max(3, width * 0.0125) + 1
  const size = width * 0.115
  return `M${inset + 1} ${top}l${size} ${-size * 0.05}L${inset + 1 + size * 0.12} ${top + size * 0.9}ZM${width - inset - 1} ${top}l${-size} ${-size * 0.05}L${width - inset - 1 - size * 0.12} ${top + size * 0.9}Z`
}

/** 指で押すところの、いちばん小さい高さ（px） */
const TOUCH = 44

const em = (value: number) => `${Math.round(value * 1e4) / 1e4}em`

const GONE: CSSProperties = { fontSize: 0, lineHeight: 0, letterSpacing: 0 }

/** 一行の中の文字。しるしのある字（marks）だけを包んで、うしろのあきを決める。at … text の始めが、段落の何文字目か */
function set(text: string, at: number, marks: readonly Mark[]): ReactNode {
  const own = marks.filter((mark) => mark.from >= at && mark.to <= at + text.length)
  if (!own.length) return text
  let done = at
  return (
    <>
      {own.map(({ from, to, after, kind }) => {
        const before = text.slice(done - at, from - at)
        done = to
        const style = kind === 'gone' ? GONE : kind === 'word' ? { letterSpacing: 0, marginRight: em(after) } : { marginRight: em(after) }
        return <Fragment key={from}>{before}<span style={style}>{text.slice(from - at, to - at)}</span></Fragment>
      })}
      {text.slice(done - at)}
    </>
  )
}

/** 行の両端をそろえる：字間を広げる。付箋のうしろには、--bp-gap で足す（book-pages.css） */
const spread = ({ gap }: Line): CSSProperties | undefined => (gap ? { '--bp-gap': em(gap), letterSpacing: em(gap) } as CSSProperties : undefined)
/** 右をあけておく行の終わりに置く、見えない詰めもの：次の短い行が、そのあきに上がってこないように。
 *  行の padding では、Safari が次の行の始めに回してしまい、字が右へずれる。計算の端数で行からこぼれないように、ほんの少し短く */
const filler = ({ gap, rest }: Line) => (rest - gap > 0.1 ? <i className="bp-rest" style={{ width: em(rest - gap - 0.04) }} /> : null)

/** 題。after … 最後の行の終わりに、離さずに置くもの */
export function Headline({ lines, center = false, after }: { lines: string[]; center?: boolean; after?: ReactNode }) {
  return lines.map((line, index) => {
    const { marks, hang } = headlineMarks(line, center)
    return (
      <Fragment key={index}>
        {index > 0 && <br />}
        <span className={`bp-line${hang ? ' is-hung' : ''}`}>{set(line, 0, marks)}{index === lines.length - 1 && after}</span>
      </Fragment>
    )
  })
}

function StickyNote({ text, segment, part, end }: { text: string; segment: Segment; part: number; end: boolean }) {
  const { notes, live } = useContext(PrintContext)
  const { id, tone } = segment.note as NonNullable<Segment['note']>
  const [lifted, toggle] = useLifted(notes, id)
  return <LearningCloze text={text} whole={segment.text} revealed={lifted} onToggle={toggle} live={live} part={part} className={`note-${tone}${end ? ' is-end' : ''}`}><i className="bp-strut" />{text}</LearningCloze>
}

/** 一行。付箋の言葉が二行にまたがるときは、二枚に分けて貼る */
function printLine(segments: Segment[], line: Line): ReactNode[] {
  const nodes: ReactNode[] = []
  let end = 0
  for (const segment of segments) {
    const start = end
    end += segment.text.length
    const from = Math.max(start, line.from)
    const to = Math.min(end, line.to)
    if (from >= to) continue
    const text = segment.text.slice(from - start, to - start)
    nodes.push(segment.note
      ? <StickyNote key={from} text={text} segment={segment} part={from > start ? 1 : 0} end={to === line.to} />
      : <Fragment key={from}>{set(text, from, line.marks)}</Fragment>)
  }
  return nodes
}

/** 文章。前のページからの続き（is-rest）は字下げをしない。is-cut … 次のページへ続く
 *  行のあいだは <wbr>（切れ目を決めてあるだけで、選んで写したり読み上げたりするときは、ひと続きの文章） */
function PrintText({ block, piece, lines }: { block: TextBlock; piece: Piece; lines: Line[] }) {
  return (
    <p className={`bp-p is-${block.role}${piece.open ? '' : ' is-rest'}${piece.close ? '' : ' is-cut'}`}>
      {lines.map((line, index) => (
        <Fragment key={line.from}>
          {index > 0 && <wbr />}
          <span className={`bp-line${line.hang ? ' is-hung' : ''}`} style={spread(line)}>{printLine(block.segments, line)}{filler(line)}</span>
        </Fragment>
      ))}
    </p>
  )
}

export function StageSeal({ stage, off = false }: { stage: VolumeStage; off?: boolean }) {
  return <span className={`bp-seal bp-one tier-${stage}${off ? ' is-off' : ''}`} aria-hidden="true">{STAGE_MARKS[stage]}</span>
}

/** 扉：学びのページの絵と同じ、本をひらいた形の枠の中に、書名・エコーの本の名前・著者・発行所 */
function FrontPage({ imprint }: { imprint: Imprint }) {
  const { typeset: { width, height }, glyphs } = useContext(PrintContext)
  const inset = Math.round(Math.min(width, height) * 0.055)
  // 長い名前は、枠の中の一行に入る大きさにする（とても長いときは、折り返す）
  const name = Math.min(18, (width - inset * 2 - 36 - 28) / (glyphs.em(imprint.author) * 1.14))
  return (
    <div className="bp-front">
      <svg className="bp-front-frame" viewBox={`0 0 ${width} ${height}`} fill="none" aria-hidden="true">
        <path d={bookShape(width, height, inset)} stroke="#c3a565" strokeWidth="1.2" />
        <path d={bookShape(width, height, inset + 6)} stroke="#d9c594" strokeWidth=".8" />
        <path d={cornerShapes(width, inset)} fill="#dcc794" fillOpacity=".62" />
      </svg>
      <div>
        <h1 className="bp-one">学びの書</h1>
        <div className="bp-front-rule" aria-hidden="true"><i /></div>
        {imprint.bookName && <p className="bp-front-name bp-one">{imprint.bookName}</p>}
        <p className={`bp-front-author${name >= 11 ? ' bp-one' : ''}`} style={{ fontSize: Math.max(11, name) }}>{imprint.author}<small>著</small></p>
      </div>
      <div>
        <i className="bp-front-emblem" style={{ WebkitMaskImage: EMBLEM, maskImage: EMBLEM }} aria-hidden="true" />
        <p className="bp-front-house bp-one">めぐるマネーサロン</p>
      </div>
    </div>
  )
}

/** 付箋のはがしかた：題のすぐ下に、はっきりと（前の学びのページと同じ言葉と赤）。この本で一枚はがしたら、同じところに、小さく */
function NoteGuide({ form }: { form: GuideForm }) {
  const { notes, typeset } = useContext(PrintContext)
  const used = useNotesUsed(notes)
  const set = form === 'framed' ? typeset.guide : typeset.guideAlone
  return (
    <div className={`bp-guide is-${form}${used ? ' is-used' : ''}`} style={{ bottom: GUIDE_GAP, '--bp-guide': `${set.size}px`, '--bp-guide-line': `${set.line}px`, '--bp-guide-small': `${typeset.guideAlone.small}px` } as CSSProperties}>
      <p className="bp-guide-full" aria-hidden={used}><Headline center lines={guideLines(typeset, form)} /></p>
      <p className="bp-guide-short bp-one" aria-hidden={!used}><i aria-hidden="true" />{guideAgain(typeset)}</p>
    </div>
  )
}

/** 奥付（もとの大きさは 幅 340・高さ 約 400。低いページでは、左右に分けて 幅 420・高さ 約 250）を、ページに合わせる倍率 */
function colophonZoom({ width, height, compact }: Typeset): number {
  const fit = compact ? Math.min((width - 36) / 420, (height - 40) / 250, 1.1) : Math.min((width - 16) / 340, (height - 72) / 420, 1.24)
  return Math.round(fit * 100) / 100
}

function Solid({ block }: { block: SolidBlock }) {
  const { actions, stagesOpen, folioOf, live, typeset, glyphs } = useContext(PrintContext)
  const still = live ? undefined : -1
  switch (block.shape) {
    case 'stage-head': {
      const guide = guideForm(block, typeset, glyphs)
      return (
        <header className={`bp-open${block.stage === 1 ? ' is-first' : ''}`} style={{ height: solidHeight(block, typeset, glyphs) }}>
          {block.stage === 1 && <p className="bp-open-chapter"><Sigil genre={block.book.genre} size={14} /><span className="bp-one">{GENRES[block.book.genre].label}</span></p>}
          {block.stage === 1 && <span className="bp-open-number bp-one" aria-hidden="true">{block.number}</span>}
          <p className="bp-open-theme" data-number={block.number}><Headline center lines={themeLines(block.book.title, block.stage > 1 || typeset.compact ? block.number : null, typeset, glyphs)} /></p>
          <div className="bp-arc"><StageSeal stage={block.stage} /></div>
          <h2 className="bp-title"><Headline center lines={titleLines(block.title, typeset, glyphs)} /></h2>
          {guide && <NoteGuide form={guide} />}
        </header>
      )
    }
    case 'divider':
      return <div className="bp-divider" aria-hidden="true"><Sigil genre={block.genre} size={20} /></div>
    case 'extra-head':
      return <h3 className="bp-extra-head"><span className="bp-one">{block.label}</span></h3>
    case 'next': {
      const { book, owned, next, quizzable } = block
      return (
        <aside className="bp-next" aria-label={`次は${VOLUME_LABELS[next]}`}>
          <p><StageSeal stage={next} off /><StageHint stage={next} owned={owned} open={stagesOpen} quizzable={quizzable} /></p>
          {stagesOpen && <button type="button" className="bp-link" tabIndex={still} onClick={() => actions.onQuiz(book.id, next)}><span className="bp-one">動画会員サイトで{VOLUME_LABELS[next]}のクイズに答える</span><ArrowRight size={14} aria-hidden="true" /></button>}
        </aside>
      )
    }
    case 'mine-head':
      return (
        <header className="bp-open">
          <p className="bp-open-theme" data-number={block.number}><Headline center lines={themeLines(block.book.title, block.number, typeset, glyphs)} /></p>
          <div className="bp-arc"><PenLine size={19} strokeWidth={1.4} aria-hidden="true" /></div>
          <h2 className="bp-title"><Headline center lines={['わたしの書きこみ']} /></h2>
        </header>
      )
    case 'own-head':
      return <h3 className="bp-own-head"><span className="bp-one">{block.label}</span>{block.detail && <time className="bp-one">{block.detail}</time>}</h3>
    case 'contents-head':
      return <h2 className="bp-contents-head bp-one">目次</h2>
    case 'contents-empty':
      return (
        <div className="bp-contents-empty">
          <p><Headline center lines={emptyLines(typeset, glyphs)} /></p>
          <button type="button" className="bp-link" tabIndex={still} onClick={actions.onLearn}><span className="bp-one">動画で学びを始める</span><ArrowRight size={14} aria-hidden="true" /></button>
        </div>
      )
    case 'chapter':
      return <h3 className="bp-chapter" style={chapterStyle(block.genre)}><Sigil genre={block.genre} size={19} /><span className="bp-one">{GENRES[block.genre].label}</span></h3>
    case 'entry': {
      const { book, owned, number, quizzable } = block
      const lines = entryLines(book.title, quizzable, typeset, glyphs)
      const { size, line } = typeset.entry
      const { marks } = typeset
      const height = solidHeight(block, typeset, glyphs)
      const target = stageSection(book.id, 1)
      const folio = folioOf(target)
      // 点線：題と印のあとから、ページ番号の手前まで（短すぎるときは、引かない）。点は、どの行でも同じところに並べる
      const end = (ENTRY_LEFT + entryEnd(lines, glyphs)) * size
      const after = end + marksRoom(quizzable, typeset) * size - (marks.step - marks.size) + 10
      const right = Math.ceil((glyphs.em(String(folio ?? 100)) + 0.45) * size / DOT) * DOT
      const dots = Math.floor((typeset.text.width - after - right) / DOT)
      const pad = Math.floor((height - lines.length * line) / 2)
      return (
        <>
          <button
            type="button"
            className="bp-entry"
            style={{ ...chapterStyle(book.genre), height, '--bp-pad': `${pad}px` } as CSSProperties}
            tabIndex={still}
            data-sfx="none"
            data-book={book.id}
            aria-label={`${book.title}、${VOLUME_LABELS[owned]}まで獲得済み${folio ? `、${folio}ページ` : ''}をひらく`}
            onClick={() => actions.onGo({ section: target, offset: 0 })}
          >
            <span className="bp-entry-number bp-one">{number}</span>
            <span className="bp-entry-title">
              <Headline
                lines={lines}
                after={<span className="bp-entry-marks">{entryStages(quizzable).map((stage) => <StageSeal key={stage} stage={stage} off={stage > owned} />)}</span>}
              />
            </span>
            {dots > 2 && <i className="bp-leader" style={{ right, width: dots * DOT }} />}
            <span className="bp-entry-folio bp-one">{folio}</span>
          </button>
          {/* 中級・上級の印は、その級のはじめのページへ（初級の印は、題と同じ行き先） */}
          {([2, 3] as VolumeStage[]).filter((stage) => stage <= owned && quizzable).map((stage) => {
            const middle = end + marks.gap + (stage - 1) * marks.step + marks.size / 2
            const more = stage === owned ? (typeset.touch ? 10 : 3) : 0
            const place = folioOf(stageSection(book.id, stage))
            return (
              <button
                key={stage}
                type="button"
                className={`bp-entry-stage tier-${stage}`}
                style={{ left: middle - marks.step / 2, width: marks.step + more, height: Math.max(pad * 2 + line, typeset.touch ? TOUCH : 0), '--bp-pad': `${pad}px` } as CSSProperties}
                tabIndex={still}
                data-sfx="none"
                aria-label={`${book.title}の${VOLUME_LABELS[stage]}${place ? `、${place}ページ` : ''}をひらく`}
                onClick={() => actions.onGo({ section: stageSection(book.id, stage), offset: 0 })}
              />
            )
          })}
        </>
      )
    }
    case 'blank-count':
      return <button type="button" className="bp-blank-count" tabIndex={still} onClick={actions.onList}><span className="bp-one">まだ白紙のページ：{block.count}</span><ArrowRight size={13} aria-hidden="true" /></button>
    case 'title':
      return <FrontPage imprint={block.imprint} />
    case 'colophon':
      return <div className="bp-colophon"><div className="bt-colophon" style={{ zoom: colophonZoom(typeset) }}><ColophonText {...block.imprint} /></div></div>
  }
}

/** もとになった動画の名前。付箋に隠れている言葉は「○○」で、その付箋をはがすと、ここにも出る */
export function SourceName({ source }: { source: SourcePart[] }) {
  const { notes, typeset, glyphs } = useContext(PrintContext)
  const text = useNotesText(notes, (lifted) => sourceText(source, lifted))
  return <p className="bp-source" style={{ bottom: -sourceDrop(typeset) }}><Headline lines={sourceLines(text, typeset, glyphs)} /></p>
}

/** ページに置くひと切れ。lines … 文章のときの、このページに出す行 */
export function PrintBlock({ block, piece, lines = [] }: { block: Block; piece: Piece; lines?: Line[] }) {
  const { typeset } = useContext(PrintContext)
  if (block.kind === 'solid') return <div className={`bp-block is-${block.shape}`} style={{ top: piece.top }}><Solid block={block} /></div>
  const inset = TEXT_STYLE[block.role].inset * typeset.size
  return <div className={`bp-block is-${block.role}`} style={{ top: piece.top, left: inset, right: inset }}><PrintText block={block} piece={piece} lines={lines} /></div>
}
