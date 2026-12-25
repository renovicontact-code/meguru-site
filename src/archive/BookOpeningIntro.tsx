import { useEffect, useMemo } from 'react'
import { useWornPages } from './wornPages'
import { useEchoBook } from '@/lib/echo-book'
import { LearningBookOpening } from '@/components/OpeningStorybook'
import { OPENING_BOOK_ART, OPENING_BOOK_WORN_ART, chosenOpeningBookArt } from '@/lib/opening-assets'
import { playBookOpenSound, preloadBookOpenSound, stopBookOpenSound } from './lib/sound'

// 学びのページ コレクションを開くときの、学びの書が開く演出。
// 本は降りてこず、はじめから画面に置いた閉じた本を、タップ（または左へスライド）でひらく（封がとける → 表紙がひらく → ページがぱらぱらめくれる）。
// ひらいた本ごと薄れてコレクションへ（OpeningStorybook.tsx の LearningBookOpening）。
// ひらくのは、いまの学びの書：最初のドラゴンの本か、シーン8で選んだエコーの本の姿（12 冊）。生命力が 51％を切っているあいだは、古びた本がひらく。
// 静止設定：表紙は回さず、タップでフェードしてコレクションへ。どちらもスキップ・Esc で飛ばせる。
// 音：ひらくときに、オープニングの絵本で表紙がひらくときと同じ音を鳴らす（学びのページの「音の演出」と音量の設定に従う。飛ばしたら消す）。
export default function BookOpeningIntro({ reduced, soundOn, soundVolume, onReveal, onDone, onSkipButton }: { reduced: boolean; soundOn: boolean; soundVolume: number; onReveal: () => void; onDone: () => void; onSkipButton?: (point: { x: number; y: number } | null) => void }) {
  const { wear } = useWornPages()
  const book = useEchoBook()
  const worn = wear !== 'intact'
  const art = useMemo(() => (
    book.id === 'dragon' ? (worn ? OPENING_BOOK_WORN_ART : OPENING_BOOK_ART) : chosenOpeningBookArt(book.id, worn)
  ), [book.id, worn])
  useEffect(() => { if (soundOn) preloadBookOpenSound() }, [soundOn])
  return (
    <LearningBookOpening
      art={art}
      reduced={reduced}
      caption="学びの書をひらく"
      onReveal={onReveal}
      onDone={onDone}
      onSkipButton={onSkipButton}
      onOpenStart={(delay) => { if (soundOn) playBookOpenSound(reduced, delay, soundVolume) }}
      onSkipped={() => stopBookOpenSound(0.24)}
    />
  )
}
