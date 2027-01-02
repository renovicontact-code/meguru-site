import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useWornPages } from './wornPages'
import { useEchoBook } from '@/lib/echo-book'
import { joinedOn } from '@/lib/account'
import { LearningBookOpening } from '@/components/OpeningStorybook'
import type { SolidOpening } from '@/components/OpeningStorybook'
import { OPENING_BOOK_ART, OPENING_BOOK_WORN_ART, OPENING_PAGE_SHAPE, OPENING_RAYS, chosenOpeningBookArt } from '@/lib/opening-assets'
import type { OpeningBookArt } from '@/lib/opening-assets'
import { loadSalonProfile } from '@/lib/salon-profile'
import type { CompanionArt } from '@/lib/companion-art'
import { holdPicture } from '@/lib/held-picture'
import { siteUrl } from '@/lib/site-root'
import { playBookMove, playBookOpenSound, playDustWipe, playEchoToBook, preloadBookOpenSound, stopBookOpenSound, stopEchoToBook } from './lib/sound'
import type { BookMove } from './lib/sound'
import BookTurntable from './BookTurntable'
import type { AssetPages } from './BookTurntable'

/** 立体の本の素材（tools/learning-book/solid-art.py）。古びた本の凹凸はきれいな本と同じで、最初の竜の本だけ別にある。
 *  傷んだ本（wear 1・2）は、傷を重ねた絵と、傷の凹凸を使う（tools/learning-book/wear-art.py） */
function solidArt(id: string, wear: 0 | 1 | 2) {
  const relief = id === 'dragon' && wear ? 'dragon-worn' : id
  // 番号は、物語のはじめの本（opening-assets.ts の OPENING_SOLID_ART）とそろえる（同じ絵を、2 回読まない）
  const at = (name: string) => `echo-books/solid/${name}.webp?v=1`
  const hurt = (name: string) => `echo-books/wear/${name}-${wear}.webp`
  const scars: [string, string, string] | undefined = wear ? [hurt('front'), hurt('back'), hurt('spine')] : undefined
  return { spine: wear ? hurt(`${id}-spine`) : at(`${id}-spine`), frontRelief: at(`${relief}-front`), backRelief: at(`${relief}-back`), spineRelief: at('spine'), scars }
}

const OPEN_WAIT = 12000        // 正面を向いた立体の本のまま、開く演出の絵を待つ長さ（こえたら、演出は飛ばして、読む本へ）
const LATE = 1000              // 待っていることを、言葉で出すまでの長さ
const FRESH = 160              // 待っているあいだに届いた絵を、隠れている舞台に描きおわるまでの長さ
// 開く演出の絵がそろうまで、隠れている舞台に置いておく、透明な絵（同じ絵を、二重に読まないように）
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'

// 学びのページ コレクションを開くときの演出。
// はじめに、いまの相棒がいまの生命力の姿であらわれ、光って本に変わる（EchoToBook.tsx）。変わった本は、手に取って回せる立体の学びの書（BookTurntable.tsx。裏表紙からは奥付が読める）。
// 本をひらくと、立体の本が正面へ向きなおって、そのまま、同じ本がひらく（封がとける → 表紙がひらく → ページがぱらぱらめくれる）。
// 立体の本が、ひらいた本の絵にぴったり重なったら、絵のほうへ渡して片づける。立体のままひらけないとき（onFlat）は、絵の本の演出でひらく。
// ひらいた本は、そのまま手もとに近づいて、読む本になる（OpeningStorybook.tsx の LearningBookOpening から reader/bookArrival.ts へ）。まだページがなければ、薄れて一覧へ。
// 本は、いまの学びの書：最初のドラゴンの本か、シーン8で選んだエコーの本の姿（12 冊）。生命力が 51％を切っているあいだは、古びた本。
// 静止設定：本はゆれず、表紙も回さず、フェードして読む本へ。どちらもスキップ・Esc で飛ばせる。
// 音：ひらくときに、オープニングの絵本で表紙がひらくときと同じ音を鳴らす（学びのページの「音の演出」と音量の設定に従う。飛ばしたら消す）。
export default function BookOpeningIntro({ reduced, soundOn, soundVolume, pages, dust, companion, onTended, onReveal, onDone, onSkipButton }: { reduced: boolean; soundOn: boolean; soundVolume: number; pages: AssetPages; dust: number; companion: CompanionArt | null; onTended?: () => void; onReveal: () => void; onDone: () => void; onSkipButton?: (point: { x: number; y: number } | null) => void }) {
  // 本の姿は、この演出のあいだ変えない（見せている途中で、生命力の段が下がったり、ほかの画面で本を選びなおしたりしても）
  const wearNow = useWornPages().wear
  const bookNow = useEchoBook()
  const [{ wear, book }] = useState({ wear: wearNow, book: bookNow })
  const level = wear === 'intact' ? 0 : wear === 'worn' ? 1 : 2
  const worn = level > 0
  const art = useMemo(() => {
    const base = book.id === 'dragon' ? (worn ? OPENING_BOOK_WORN_ART : OPENING_BOOK_ART) : chosenOpeningBookArt(book.id, worn)
    // 傷んだ本は、立体の本と同じ傷の表紙のまま、ひらく
    const hurt = (part: string) => `echo-books/wear/${book.id}-${part}-${level}.webp`
    return level ? { ...base, cover: hurt('cover'), open: hurt('open'), inside: hurt('inside') } : base
  }, [book.id, worn, level])
  const author = useMemo(() => loadSalonProfile().displayName, [])
  // waiting：立体の本を手に取っている・open：ひらいている・missing：絵が読めなかった
  const [table, setTable] = useState<'waiting' | 'open' | 'missing'>('waiting')
  // 絵の本でひらくか（立体のままではひらけないとき）・正面に着いて、ひらくのを待っている立体の本
  const [flat, setFlat] = useState(reduced)
  const [solidOpening, setSolidOpening] = useState<SolidOpening | null>(null)
  // 絵の本へ渡したあと、絵が重なってから立体の本を片づける
  const [held, setHeld] = useState(true)
  const [leaving, setLeaving] = useState(false)
  const timerRef = useRef(0)
  useEffect(() => { if (soundOn) preloadBookOpenSound() }, [soundOn])
  useEffect(() => () => window.clearTimeout(timerRef.current), [])
  const onSound = useCallback((move: BookMove, weight: number, force?: number) => { if (soundOn) playBookMove(move, weight, force, soundVolume) }, [soundOn, soundVolume])
  const onWipe = useCallback((speed: number | null) => { if (soundOn || speed === null) playDustWipe(speed, soundVolume) }, [soundOn, soundVolume])
  const onTransform = useCallback((part: 'gather' | 'become') => { if (soundOn) playEchoToBook(part, worn, soundVolume) }, [soundOn, soundVolume, worn])
  const solid = useMemo(() => solidArt(book.id, level), [book.id, level])
  const opened = useMemo(() => (reduced ? undefined : { open: art.open, inside: art.inside }), [art, reduced])
  const landing = useCallback(() => document.querySelector('.opening-storybook.is-learning .opening-book-wrap')?.getBoundingClientRect() ?? null, [])
  // 開く演出の絵も、1 回だけ読んで手もとに置く。そろうまでは、立体の本が正面を向いたまま待つ（ひらいた瞬間に、表紙や紙が消えないように）
  const [pictures, setPictures] = useState<Pick<OpeningBookArt, 'cover' | 'open' | 'inside' | 'shape' | 'cuts'> | null>(null)
  const [rays, setRays] = useState<string>()
  const openArt = useMemo(() => ({ ...art, ...(pictures ?? { cover: BLANK, open: BLANK, inside: BLANK, shape: BLANK }), rays }), [art, pictures, rays])
  const openRef = useRef(false)
  const goneRef = useRef(false)
  useEffect(() => {
    goneRef.current = false
    return () => { goneRef.current = true }
  }, [])
  const readPictures = useCallback(() => Promise.all([art.cover, art.open, art.inside, OPENING_PAGE_SHAPE].map((path) => holdPicture(siteUrl(path), 'low'))).then(
    ([cover, open, inside, shape]) => {
      if (!openRef.current && !goneRef.current) setPictures({ cover: cover.url, open: open.url, inside: inside.url, shape: shape.url, cuts: { cover: cover.cut, open: open.cut } })
      return true
    },
    () => false,
  ), [art])
  const picturesRef = useRef<Promise<boolean>>(Promise.resolve(false))
  useEffect(() => {
    picturesRef.current = readPictures()
    // 光の筋は、間に合わなくても、ひらく
    holdPicture(siteUrl(OPENING_RAYS), 'low').then(({ url }) => { if (!openRef.current && !goneRef.current) setRays(url) }, () => undefined)
  }, [readPictures])
  // 絵が、どうしても読めないとき：演出は飛ばして、読む本（まだページがなければ、一覧）へ（絵のない本は見せない）
  const onMissing = useCallback(() => setTable('missing'), [])
  const [late, setLate] = useState(false)
  const lateRef = useRef(0)
  useEffect(() => () => window.clearTimeout(lateRef.current), [])
  const onLanded = useCallback((ready: () => Promise<SolidOpening | null>) => {
    const landedAt = performance.now()
    const start = (complete: boolean, book: SolidOpening | null = null) => {
      if (openRef.current || goneRef.current) return
      openRef.current = true
      window.clearTimeout(timerRef.current)
      window.clearTimeout(lateRef.current)
      setLate(false)
      if (!complete) {
        onMissing()
        return
      }
      setTable('open')
      if (book) {
        setSolidOpening(book)
        return
      }
      setFlat(true)
      timerRef.current = window.setTimeout(() => setHeld(false), 130)
    }
    timerRef.current = window.setTimeout(() => start(false), OPEN_WAIT)
    lateRef.current = window.setTimeout(() => setLate(true), LATE)
    // 前に読めなかったときは、もう一度たのむ
    void picturesRef.current.then((complete) => complete || readPictures()).then(async (complete) => {
      const book = complete ? await ready() : null
      if (complete && !book && performance.now() - landedAt > 50) window.setTimeout(() => start(true), FRESH)
      else start(complete, book)
    })
  }, [onMissing, readPictures])
  // 立体のままひらけない：絵の本でひらく。ひらいているとちゅうなら、絵の本が、その時刻の姿から続ける
  const onFlat = useCallback(() => {
    setFlat(true)
    if (openRef.current) setHeld(false)
  }, [])
  const onPainted = useCallback(() => setHeld(false), [])
  return (
    <>
      <LearningBookOpening
        art={openArt}
        reduced={reduced}
        table={table}
        solid={flat || reduced ? undefined : solidOpening}
        onPainted={onPainted}
        onReveal={() => { setLeaving(true); onReveal() }}
        onDone={onDone}
        onSkipButton={onSkipButton}
        onOpenStart={(delay) => { if (soundOn) playBookOpenSound(reduced, delay, soundVolume) }}
        onSkipped={() => { stopBookOpenSound(0.24); stopEchoToBook(0.24) }}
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
          opened={opened}
          dust={dust}
          onSound={onSound}
          onWipe={onWipe}
          onTended={onTended}
          onLanded={onLanded}
          onFlat={onFlat}
          onMissing={onMissing}
          late={late}
          leaving={leaving}
          companion={companion}
          onTransform={onTransform}
        />
      )}
    </>
  )
}
