import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { GENRES } from '../data'
import type { AnswerRecord, Book, GenreId } from '../types'
import { BookPage, type ChapterMark, type PagePrint } from './bookPages'
import { BookComposer, indexOfPlace, placeOfPage, type BookSnapshot, type ComposeJob } from './bookComposer'
import { bindBook, type Imprint } from './bookSections'
import { START, type BookLayout, type BookPlace, type ReaderPage } from './bookTypes'
import { fontId } from './glyphs'
import { createLiftedNotes, type LiftedNotes } from './liftedNotes'
import type { BookActions } from './printContext'
import { tabBox } from './printStyle'
import { typesetFor, type Typeset } from './typeset'

export type BookPagesInput = {
  books: Book[]
  catalogBooks: Book[]
  answers: AnswerRecord[]
  imprint: Imprint
  /** 中級・上級が解放されているか（stagesUnlocked()） */
  stagesOpen: boolean
  /** 一枚のページの大きさ（px）。0 のあいだは組まない */
  pageWidth: number
  pageHeight: number
  /** 見開きか、一枚ずつか */
  spread: boolean
  /** 設定「本文を大きくする」 */
  largeText: boolean
  /** 指で読む画面か */
  touch: boolean
  /** いま開いている場所。ページ番号でなく、これを覚えておくこと（画面の大きさが変わっても、同じ文章のページが開く） */
  place: BookPlace
  /** 会員が待っている（本の画面が見えていて、まだページがない）。大きな本を組む手を、休ませない */
  hurry?: boolean
  actions: BookActions
}

export type BookPages = {
  /** 組みあがるまで（書体を待つあいだ・大きさが決まるまで）は null。大きさや文字が変わったときは、新しいほうが組みあがるまで、前のもの
   * （だから、見開きかどうか・ページの大きさは、これと typeset のものを使う） */
  layout: BookLayout | null
  /** place のページ（layout.pages の番号）。見開きの右のページを指すこともある */
  index: number
  renderPage: (page: ReaderPage, use: 'rest' | 'moving') => ReactNode
  /** 場所 → ページの番号（目次・つめ・つまみで飛ぶとき） */
  locate: (place: BookPlace) => number
  /** ページの番号 → 場所（覚えておくのは、こちら）。見開きでは、めくるしくみは左のページの番号を知らせるので、
   * keep に「飛ぶ先、なければいまの場所」を渡すこと。それが開いたページの中にあれば、そのまま返す */
  placeAt: (index: number, keep?: BookPlace | null) => BookPlace
  /** ページのある資産と、そのつめ（色・はじめのページ・場所） */
  chapters: ChapterMark[]
  notes: LiftedNotes
  typeset: Typeset | null
  /** ページの大きさが変わって、新しい大きさに組みなおしているあいだ（layout は、まだ前の大きさのまま） */
  refitting: boolean
}

/** 組んだページの控え。本を閉じて、またひらいたときに組みなおさなくてすむように、部品の外に置く */
const composer = new BookComposer()

/** 書体を待つ長さ（こえたら、いまある書体で組み、届いたら組みなおす） */
const FONT_WAIT = 900
/** ここまでの文字数なら、その場で組む（パソコンで 0.02 秒、電話で 0.1 秒ほど）。多ければ、少しずつ */
const AT_ONCE = 14000
/** 少しずつ組むときの、一度の長さと休み（ms）。待っているときは、休みを短く */
const SLICE = { calm: [9, 24], hurry: [42, 2] } as const

/** いまの書体の見分け。書体の読みこみを待つあいだは null。あとから届いて字の幅が変わったら、値が変わる（組みなおす） */
function useBookFont(): string | null {
  const [font, setFont] = useState(() => (!document.fonts || document.fonts.status === 'loaded' ? fontId() : null))
  useEffect(() => {
    const { fonts } = document
    if (!fonts) return
    const look = () => setFont(fontId())
    fonts.addEventListener('loadingdone', look)
    const timer = window.setTimeout(look, FONT_WAIT)
    void fonts.ready.then(look)
    return () => { fonts.removeEventListener('loadingdone', look); window.clearTimeout(timer) }
  }, [])
  return font
}

function chapterMarks(snapshot: BookSnapshot): ChapterMark[] {
  const marks = new Map<GenreId, ChapterMark>()
  snapshot.layout.pages.forEach((page, index) => {
    if (!page.chapter) return
    const mark = marks.get(page.chapter)
    if (mark) mark.count = index - mark.first + 1
    else marks.set(page.chapter, { genre: page.chapter, label: GENRES[page.chapter].label, color: GENRES[page.chapter].color, first: index, count: 1, tab: tabBox(snapshot.typeset, page.chapter) })
  })
  return [...marks.values()]
}

/** 一冊の学びの書の中身：会員の記録とページの大きさから、ページ割り（BookLayout）と、一ページずつの刷りものを作る */
export function useBookPages(input: BookPagesInput): BookPages {
  const { books, catalogBooks, answers, imprint, stagesOpen, pageWidth, pageHeight, spread, largeText, touch, place, hurry = false, actions } = input
  const [notes] = useState(createLiftedNotes)
  const font = useBookFont()
  const { author, joined, bookName } = imprint
  const contents = useMemo(() => bindBook({ books, catalogBooks, answers, imprint: { author, joined, bookName } }), [books, catalogBooks, answers, author, joined, bookName])
  const typeset = useMemo(() => (pageWidth > 0 && pageHeight > 0 ? typesetFor(pageWidth, pageHeight, spread, largeText, touch) : null), [pageWidth, pageHeight, spread, largeText, touch])
  const job = useMemo<ComposeJob | null>(() => (typeset && font !== null ? { contents, typeset, font } : null), [contents, typeset, font])
  const [prepared, setPrepared] = useState<ComposeJob | null>(null)
  const fresh = useMemo(() => (job && (prepared === job || composer.restOf(job) <= AT_ONCE) ? composer.compose(job) : null), [job, prepared])
  useEffect(() => {
    if (!job || fresh) return
    const [slice, rest] = SLICE[hurry ? 'hurry' : 'calm']
    let timer = 0
    const work = () => {
      try { if (composer.prepare(job, slice)) setPrepared(job); else timer = window.setTimeout(work, rest) } catch (error) {
        setPrepared(() => { throw error }) // タイマーの中の失敗も、画面の側（BookGuard.tsx）へ知らせる
      }
    }
    timer = window.setTimeout(work, 0)
    return () => window.clearTimeout(timer)
  }, [job, fresh, hurry])
  // 新しいページ割りが組みあがるまでは、前のまま
  const [last, setLast] = useState(fresh)
  if (fresh && fresh !== last) setLast(fresh)
  const snapshot = fresh ?? last

  const latest = useRef(actions)
  useLayoutEffect(() => { latest.current = actions })
  const print = useMemo<PagePrint>(() => ({
    notes,
    stagesOpen,
    actions: {
      onGo: (target) => latest.current.onGo(target),
      onQuiz: (bookId, stage) => latest.current.onQuiz(bookId, stage),
      onList: () => latest.current.onList(),
      onLearn: () => latest.current.onLearn(),
    },
    folioOf: (section) => {
      const first = snapshot?.first.get(section)
      return first === undefined ? null : first + 1
    },
  }), [notes, stagesOpen, snapshot])

  const renderPage = useCallback((page: ReaderPage, use: 'rest' | 'moving') => (snapshot ? <BookPage page={page} snapshot={snapshot} print={print} use={use} /> : null), [snapshot, print])
  const locate = useCallback((target: BookPlace) => (snapshot ? indexOfPlace(snapshot, target) : 0), [snapshot])
  const placeAt = useCallback((index: number, keep?: BookPlace | null) => (snapshot ? placeOfPage(snapshot, index, keep) : keep ?? START), [snapshot])
  const chapters = useMemo(() => (snapshot ? chapterMarks(snapshot) : []), [snapshot])
  const made = snapshot?.typeset ?? null
  const refitting = Boolean(made && typeset && (made.width !== typeset.width || made.height !== typeset.height || made.spread !== typeset.spread))
  return { layout: snapshot?.layout ?? null, index: locate(place), renderPage, locate, placeAt, chapters, notes, typeset: made, refitting }
}
