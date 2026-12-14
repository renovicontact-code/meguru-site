import { useMemo } from 'react'
import { useWornPages } from './wornPages'
import { useEchoBook } from '@/lib/echo-book'
import { LearningBookOpening } from '@/components/OpeningStorybook'
import { OPENING_BOOK_ART, OPENING_BOOK_WORN_ART, chosenOpeningBookArt } from '@/lib/opening-assets'

// 学びのページ コレクションを開くときの、学びの書が開く演出。
// 物語のオープニングの最初に学びの書がひらくのと同じ動き（本がきらきらと降りてくる → 光が集まる → 封がとける → 表紙がひらく → ページがぱらぱらめくれる）で開き、
// ひらいた本ごと薄れてコレクションへ（OpeningStorybook.tsx の LearningBookOpening）。
// ひらくのは、いまの学びの書：最初のドラゴンの本か、シーン8で選んだエコーの本の姿（12 冊）。生命力が 51％を切っているあいだは、古びた本がひらく。
// 静止設定：本を短く見せて、フェードでコレクションへ。どちらもタップ・キー操作で飛ばせる。
export default function BookOpeningIntro({ reduced, onReveal, onDone, onSkipButton }: { reduced: boolean; onReveal: () => void; onDone: () => void; onSkipButton?: (point: { x: number; y: number } | null) => void }) {
  const { wear } = useWornPages()
  const book = useEchoBook()
  const worn = wear !== 'intact'
  const art = useMemo(() => (
    book.id === 'dragon' ? (worn ? OPENING_BOOK_WORN_ART : OPENING_BOOK_ART) : chosenOpeningBookArt(book.id, worn)
  ), [book.id, worn])
  return (
    <LearningBookOpening
      art={art}
      reduced={reduced}
      caption="学びの書をひらく"
      onReveal={onReveal}
      onDone={onDone}
      onSkipButton={onSkipButton}
    />
  )
}
