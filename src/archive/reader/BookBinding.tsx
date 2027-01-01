import { memo, useEffect, useState, type CSSProperties } from 'react'
import { heldUrl, holdPicture } from '@/lib/held-picture'
import { siteUrl } from '@/lib/site-root'

const artOf = (book: string, wear: 0 | 1 | 2) => siteUrl(`echo-books/reader/${book}-${wear}.webp`)

/**
 * ひらいた本の、表紙のふち：その人の学びの書と同じ、革のへりと四すみの金具（絵は tools/learning-book/reader-art.py）。
 * ページと束の下に敷くので、刷ってあるものにはかからない。一枚ずつの本では、外がわの二すみだけが見える。
 * 絵は手もとに置いてから見せる（iPhone の Safari で、途中から消えたり、遅れて出たりしないように）。それまでは、表紙の色（.pt-cover）だけ。
 * 傷んだ本では、きれいな本の絵も置いておく（エコーにページを与えて戻ったとき、すぐに、もとの姿であるように）。届くまでは、前の絵のまま。
 * wear … 0＝きれいな本・1＝かすれ・2＝ぼろぼろ
 */
const BookBinding = memo(function BookBinding({ book, wear }: { book: string; wear: 0 | 1 | 2 }) {
  const path = artOf(book, wear)
  const [held, setHeld] = useState<{ path: string; url: string }>()
  useEffect(() => {
    let gone = false
    holdPicture(path, 'low').then(({ url }) => {
      if (gone) return
      setHeld({ path, url })
      if (wear) holdPicture(artOf(book, 0), 'low').catch(() => undefined)
    }, () => undefined)
    return () => { gone = true }
  }, [path, book, wear])
  const url = heldUrl(path)
  const art = url ? { path, url } : held
  return (
    <div key={art?.path ?? path} className={art ? 'pt-binding is-in' : 'pt-binding'} style={art ? { '--pt-art': `url("${art.url}")` } as CSSProperties : undefined} aria-hidden="true">
      <i className="pt-edge is-top" /><i className="pt-edge is-foot" /><i className="pt-edge is-back" /><i className="pt-edge is-side" />
      <i className="pt-corner is-tl" /><i className="pt-corner is-tr" /><i className="pt-corner is-bl" /><i className="pt-corner is-br" />
      <i className="pt-bend is-top" /><i className="pt-bend is-foot" />
    </div>
  )
})

export default BookBinding
