import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useWornPages } from './wornPages'
import { useEchoBook } from '@/lib/echo-book'
import { joinedOn } from '@/lib/account'
import { LearningBookOpening } from '@/components/OpeningStorybook'
import { OPENING_BOOK_ART, OPENING_BOOK_WORN_ART, chosenOpeningBookArt } from '@/lib/opening-assets'
import { loadSalonProfile } from '@/lib/salon-profile'
import type { CompanionArt } from '@/lib/companion-art'
import { playBookMove, playBookOpenSound, playEchoToBook, preloadBookOpenSound, stopBookOpenSound } from './lib/sound'
import type { BookMove } from './lib/sound'
import BookTurntable from './BookTurntable'
import type { AssetPages } from './BookTurntable'

/** 立体の本の素材（tools/learning-book/solid-art.py）。古びた本の凹凸はきれいな本と同じで、最初の竜の本だけ別にある。
 *  傷んだ本（wear 1・2）は、傷を重ねた絵と、傷の凹凸を使う（tools/learning-book/wear-art.py） */
function solidArt(id: string, wear: 0 | 1 | 2) {
  const relief = id === 'dragon' && wear ? 'dragon-worn' : id
  const at = (name: string) => `echo-books/solid/${name}.webp`
  const hurt = (name: string) => `echo-books/wear/${name}-${wear}.webp`
  const scars: [string, string, string] | undefined = wear ? [hurt('front'), hurt('back'), hurt('spine')] : undefined
  return { spine: wear ? hurt(`${id}-spine`) : at(`${id}-spine`), frontRelief: at(`${relief}-front`), backRelief: at(`${relief}-back`), spineRelief: at('spine'), scars }
}

// 学びのページ コレクションを開くときの演出。
// はじめに、いまの相棒がいまの生命力の姿であらわれ、光って本に変わる（EchoToBook.tsx）。変わった本は、手に取って回せる立体の学びの書（BookTurntable.tsx。裏表紙からは奥付が読める）。
// 本をひらくと、立体の本が正面へ向きなおって閉じた本に重なり、そのまま、学びの書が開く演出へ続く（封がとける → 表紙がひらく → ページがぱらぱらめくれる）。
// ひらいた本ごと薄れてコレクションへ（OpeningStorybook.tsx の LearningBookOpening）。
// 本は、いまの学びの書：最初のドラゴンの本か、シーン8で選んだエコーの本の姿（12 冊）。生命力が 51％を切っているあいだは、古びた本。
// 静止設定：本はゆれず、表紙も回さず、フェードしてコレクションへ。どちらもスキップ・Esc で飛ばせる。
// 音：ひらくときに、オープニングの絵本で表紙がひらくときと同じ音を鳴らす（学びのページの「音の演出」と音量の設定に従う。飛ばしたら消す）。
export default function BookOpeningIntro({ reduced, soundOn, soundVolume, pages, companion, onReveal, onDone, onSkipButton }: { reduced: boolean; soundOn: boolean; soundVolume: number; pages: AssetPages; companion: CompanionArt | null; onReveal: () => void; onDone: () => void; onSkipButton?: (point: { x: number; y: number } | null) => void }) {
  const { wear } = useWornPages()
  const book = useEchoBook()
  const level = wear === 'intact' ? 0 : wear === 'worn' ? 1 : 2
  const worn = level > 0
  const art = useMemo(() => {
    const base = book.id === 'dragon' ? (worn ? OPENING_BOOK_WORN_ART : OPENING_BOOK_ART) : chosenOpeningBookArt(book.id, worn)
    // 傷んだ本は、立体の本と同じ傷の表紙のまま、ひらく
    const hurt = (part: string) => `echo-books/wear/${book.id}-${part}-${level}.webp`
    return level ? { ...base, cover: hurt('cover'), open: hurt('open'), inside: hurt('inside') } : base
  }, [book.id, worn, level])
  const author = useMemo(() => loadSalonProfile().displayName, [])
  // waiting：立体の本を手に取っている・open：開く演出へ渡した
  const [table, setTable] = useState<'waiting' | 'open'>('waiting')
  // 渡したあと、絵が重なってから立体の本を片づける
  const [held, setHeld] = useState(true)
  const [leaving, setLeaving] = useState(false)
  const timerRef = useRef(0)
  useEffect(() => { if (soundOn) preloadBookOpenSound() }, [soundOn])
  useEffect(() => () => window.clearTimeout(timerRef.current), [])
  const onSound = useCallback((move: BookMove, weight: number, force?: number) => { if (soundOn) playBookMove(move, weight, force, soundVolume) }, [soundOn, soundVolume])
  const onTransform = useCallback((part: 'gather' | 'become') => { if (soundOn) playEchoToBook(part, worn, soundVolume) }, [soundOn, soundVolume, worn])
  const solid = useMemo(() => solidArt(book.id, level), [book.id, level])
  const landing = useCallback(() => document.querySelector('.opening-storybook.is-learning .opening-cover-ground')?.getBoundingClientRect() ?? null, [])
  const onLanded = useCallback(() => {
    setTable('open')
    timerRef.current = window.setTimeout(() => setHeld(false), 130)
  }, [])
  return (
    <>
      <LearningBookOpening
        art={art}
        reduced={reduced}
        table={table}
        onReveal={() => { setLeaving(true); onReveal() }}
        onDone={onDone}
        onSkipButton={onSkipButton}
        onOpenStart={(delay) => { if (soundOn) playBookOpenSound(reduced, delay, soundVolume) }}
        onSkipped={() => stopBookOpenSound(0.24)}
      />
      {held && (
        <BookTurntable
          cover={art.cover}
          back={level ? `echo-books/wear/${book.id}-back-${level}.webp` : `echo-books/back/${book.id}.webp`}
          solid={solid}
          edge={art.edge}
          wear={level}
          reduced={reduced}
          pages={pages}
          author={author}
          joined={joinedOn()}
          bookName={book.chosen ? book.name : null}
          landing={landing}
          onSound={onSound}
          onLanded={onLanded}
          leaving={leaving}
          companion={companion}
          onTransform={onTransform}
        />
      )}
    </>
  )
}
