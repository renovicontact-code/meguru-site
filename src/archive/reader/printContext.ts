import { createContext } from 'react'
import type { VolumeStage } from '../types'
import type { BookPlace } from './bookTypes'
import type { Glyphs } from './glyphs'
import { createLiftedNotes, type LiftedNotes } from './liftedNotes'
import { typesetFor, type Typeset } from './typeset'

/** ページの上のボタンを押したとき */
export type BookActions = {
  /** 目次の一行・つめ：その場所へめくる */
  onGo: (place: BookPlace) => void
  /** 「動画会員サイトで中級のクイズに答える」 */
  onQuiz: (bookId: string, stage: VolumeStage) => void
  /** 「まだ白紙のページ」：ページの一覧をひらく */
  onList: () => void
  /** 学びがまだ一つもないとき：「動画で学びを始める」 */
  onLearn: () => void
}

export type PrintContextValue = {
  notes: LiftedNotes
  actions: BookActions
  /** 中級・上級が解放されているか（シーン5を終えたか） */
  stagesOpen: boolean
  /** 目次に刷るページ番号（その章がなければ null） */
  folioOf: (section: string) => number | null
  /** いま読めるページか（めくれている途中の写しなら false） */
  live: boolean
  /** 版面の寸法と、字の幅 */
  typeset: Typeset
  glyphs: Glyphs
}

const nothing = () => undefined

export const PrintContext = createContext<PrintContextValue>({
  notes: createLiftedNotes(),
  actions: { onGo: nothing, onQuiz: nothing, onList: nothing, onLearn: nothing },
  stagesOpen: true,
  folioOf: () => null,
  live: false,
  typeset: typesetFor(390, 712, false, false),
  glyphs: { id: '', em: (text) => text.length, full: () => true },
})
