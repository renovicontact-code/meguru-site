import { useEffect, useState } from 'react'
import { holdPicture, type HeldPicture } from '@/lib/held-picture'
import { siteUrl } from '@/lib/site-root'

// 傷んだ本の紙（生命力 50％以下・25％以下）。ひらく演出の、傷んだ本と同じ紙を、一ページの形に組みなおした絵
// （tools/learning-book/reader-paper.py）。しみも穴も、演出の絵と同じところにある。
//
// paper … 紙。破れたふちと穴は、本当に抜けている（型抜きにも、この絵を使う）。どのページも同じ形：穴は、本を通りぬけている
// stain … その上に重ねる、水のしみ・点々・しわ。一枚ごとに、二組を代わるがわる使う。しみは紙の裏まで通っているので、裏のページでは左右が逆
// under … 破れ目の下に見える紙と、そこに落ちるかげ（ぼろぼろの本では、もう一枚も破れている）
// 止まっているページは CSS（page-turn.css の [data-ruin]）、めくる紙の絵は canvas（turnShelf.ts）が、同じ順に重ねる。

export type PageSide = 'left' | 'right'
type Pair = Record<PageSide, HeldPicture>
/** level 1＝かすれ・2＝ぼろぼろ */
export type WornPaper = { level: 1 | 2; paper: Pair; stain: Pair; under: Pair }
/** 一ページに重ねる絵。flip … しみは、左右を逆に */
export type PaperLayers = { paper: HTMLImageElement; stain: HTMLImageElement; flip: boolean }

/** 絵を待つ長さ（ms）。待ちきれなければ、絵のない紙（CSS の色としみ）で出す */
const PATIENCE = 1500

const ready = new Map<number, WornPaper>()

function holdWornPaper(level: 1 | 2): Promise<WornPaper> {
  const pair = async (name: string): Promise<Pair> => {
    const [left, right] = await Promise.all((['left', 'right'] as const).map((side) => holdPicture(siteUrl(`echo-books/reader/${name}-${level}-${side}.webp`))))
    return { left, right }
  }
  return Promise.all([pair('paper'), pair('stain'), pair('under')]).then(([paper, stain, under]) => {
    const made = ready.get(level) ?? { level, paper, stain, under }
    ready.set(level, made)
    return made
  })
}

/** そのページに重ねる絵。odd … 奇数枚めの紙 */
export function layersFor(worn: WornPaper, side: PageSide, odd: boolean): PaperLayers {
  const own = odd ? 'left' : 'right'
  return { paper: worn.paper[side].image, stain: worn.stain[own].image, flip: own !== side }
}

/**
 * いま使う紙。level … 0＝きれいな本・1＝かすれ・2＝ぼろぼろ。
 * calm … 本が見えていない。見えているあいだは、紙を取りかえない（読んでいるページが、目の前で変わらないように。
 * それに、型抜きの絵を見えている紙に付けた瞬間は、Safari が、読みおわるまで紙ごと描かない）。
 * soon … もうすぐ届くので、本を出すのを待ってよい
 */
export function useWornPaper(level: 0 | 1 | 2, calm: boolean): { worn: WornPaper | null; soon: boolean } {
  const [held, setHeld] = useState<WornPaper | null>(null)
  const [over, setOver] = useState(0)
  useEffect(() => {
    if (!level) return
    let gone = false
    const give = () => { if (!gone) setOver(level) }
    const timer = window.setTimeout(give, PATIENCE)
    holdWornPaper(level).then((paper) => { if (!gone) setHeld(paper) }, give)
    return () => { gone = true; window.clearTimeout(timer) }
  }, [level])
  const wanted = !level ? null : held?.level === level ? held : ready.get(level) ?? null
  const [worn, setWorn] = useState(wanted)
  if (worn !== wanted && (calm || document.hidden)) setWorn(wanted)
  return { worn, soon: level > 0 && !wanted && over !== level }
}
