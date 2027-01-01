import { memo, useMemo } from 'react'
import { Sigil } from '../components/Artwork'
import { GENRES } from '../data'
import type { GenreId } from '../types'
import { Headline, PrintBlock } from './BookPrint'
import type { BookSnapshot } from './bookComposer'
import type { BookSection } from './bookSections'
import type { ReaderPage } from './bookTypes'
import { sourceDrop, type Piece } from './paginate'
import { PrintContext, type PrintContextValue } from './printContext'
import { pageClass, pageStyle, tabBox } from './printStyle'
import './book-pages.css'

// 学びの書の一ページ。紙は PageTurner が描き、ここでは刷ってあるものだけを描く（背景は透明）。
// ページの数や分けかたは bookComposer.ts、刷るものは BookPrint.tsx。

/** つめ：小口に刷った、資産の色。ページといっしょにめくれる（押して飛ぶつめは、pageTurn.tsx が本のはしに出す） */
function PrintedTab({ snapshot, genre }: { snapshot: BookSnapshot; genre: GenreId }) {
  const { top, height } = tabBox(snapshot.typeset, genre)
  return <i className="bp-tab" style={{ top, height }} aria-hidden="true" />
}

/** 柱：見開きでは、左ページに資産の名前、右ページにテーマの題。一枚ずつのときは、上にテーマの題、下（ノンブルのとなり）に資産の名前 */
function RunningHead({ page, section }: { page: ReaderPage; section: BookSection }) {
  if (section.kind === 'contents') return page.part ? <p className="bp-running"><span className="bp-one">目次</span></p> : null
  if (!section.book) return null
  return (
    <p className="bp-running" aria-hidden="true">
      {page.side !== 'right' && <Sigil genre={section.book.genre} size={12} />}
      <span className="bp-one">{page.side === 'left' ? GENRES[section.book.genre].label : section.book.title}</span>
    </p>
  )
}

/** ページの外から渡すもの（付箋の覚え書き・押したときのこと） */
export type PagePrint = Omit<PrintContextValue, 'live' | 'typeset' | 'glyphs'>

export type BookPageProps = {
  page: ReaderPage
  snapshot: BookSnapshot
  print: PagePrint
  use: 'rest' | 'moving'
}

export const BookPage = memo(function BookPage({ page, snapshot, print, use }: BookPageProps) {
  const live = use === 'rest'
  const { typeset, glyphs } = snapshot
  const context = useMemo(() => ({ ...print, live, typeset, glyphs }), [print, live, typeset, glyphs])
  const section = snapshot.sections.get(page.section)
  const made = snapshot.pages.get(page.section)
  if (!section || !made) return null
  const { pages, lines, source } = made
  /** このページに置くもの。無いのは、見開きの、あいた右のページ */
  const pieces = pages[page.part] as Piece[] | undefined
  const plain = section.kind === 'title' || section.kind === 'colophon'
  const { text } = typeset
  const opening = page.part === 0
  /** 級のはじめ・書きこみのはじめ：テーマの題が見出しにあるので、柱は置かない */
  const headed = opening && (section.kind === 'stage' || section.kind === 'mine')
  return (
    <PrintContext.Provider value={context}>
      <article
        className={`${pageClass(typeset)} is-${page.side} is-${section.kind}${opening ? ' is-opening' : ''}${live ? '' : ' is-moving'}`}
        style={pageStyle(typeset, section.chapter, page.side)}
        aria-label={page.folio ? `${page.label}、${page.folio}ページ` : page.label}
        inert={!live}
        lang="ja"
      >
        {!plain && !headed && <RunningHead page={page} section={section} />}
        {!pieces ? <div className="bp-vignette" aria-hidden="true">{section.chapter && <Sigil genre={section.chapter} size={34} />}</div> : (
          <div className={plain ? 'bp-plate' : 'bp-text'} style={plain ? undefined : { left: page.side === 'left' ? text.outer : text.inner, top: text.top, width: text.width, height: text.height }}>
            {pieces.map((piece) => <PrintBlock key={`${piece.block}-${piece.from}`} block={section.blocks[piece.block]} piece={piece} lines={lines.get(piece.block)?.slice(piece.first, piece.first + piece.lines)} />)}
            {opening && source.length > 0 && <p className="bp-source" style={{ bottom: -sourceDrop(typeset) }}><Headline lines={source} /></p>}
          </div>
        )}
        {!plain && <p className="bp-folio" aria-hidden="true">{page.side === 'single' && section.chapter && !headed && <small className="bp-one">{GENRES[section.chapter].label}</small>}<span className="bp-one">{page.folio}</span></p>}
        {section.chapter && <PrintedTab snapshot={snapshot} genre={section.chapter} />}
      </article>
    </PrintContext.Provider>
  )
})

export type ChapterMark = {
  genre: GenreId
  label: string
  /** つめ・つまみの帯の色 */
  color: string
  /** はじめのページ（layout.pages の番号）と、ページの数 */
  first: number
  count: number
  /** つめの場所（ページの上のはしから、px） */
  tab: { top: number; height: number }
}
