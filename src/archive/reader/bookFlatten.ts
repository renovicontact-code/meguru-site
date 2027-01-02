import { OPEN_ART, OPEN_PAGES } from './binding'

// 演出のおわりの、ひらいた本の絵（ふっくらと曲がったページ）を、読む本のまっすぐなページへ、のばしていく（bookArrival.ts が使う）。
//
// ・絵のページの写しを、絵の上に重ねて、曲がった輪郭から、まっすぐな四角へのばす：紙が平らにのびながら、小口の束と、金具のページがわのはしを、
//   おおっていく。ふちのすぐ外には、細いかげを落とす。写しは、さいごに演出の絵ぜんぶといっしょに薄れて、下に重なっている読む本の紙が残る
// ・読む本の紙のはしより外では、絵に細い穴をあけて、紙のはしから、読む本の束を見せていく
// ・傷んだ本は、写しを、もとの大きさのまま先に薄れさせて、ページの形の穴から、読む本の紙を見せる（のばすと、しみや折りめが、読む本のものとずれて、二重に見える）
// ・とじ目のところで下がっている革のへりは、同じ絵の細い帯を、上へずらしながら、まっすぐにする
// 動かすのは transform・opacity・clip-path だけ。足すものは、どれも、はじめは絵にぴったり重なっているので、出しても見た目は変わらない

/** 絵の上の点（絵の画素） */
export type Dot = readonly [number, number]

const { paper, stack } = OPEN_ART
const { head, right, tail, left, brow, heel } = OPEN_PAGES
/** とじ目（左右のページのさかい）と、絵のページの上のはし */
const FOLD = 742
const HEAD = 60
/** 平らになったときの、ページの下のはし（下の小口は、革のへりのきわまでおおう） */
const FOOT = 1078
/** ページの写しを、ふちといっしょに、どこまで大きくするか（横・縦と、上のはしの行き先）。ひろがる輪郭が、いつも写しのページの中におさまるだけ */
const REACH = { wide: 1.135, tall: 1.207, top: -34.5 }
/** 写しが、もう画面に出ているところ（flat の値。ここまでは、もとの絵とほとんど同じ形） */
const COPIES_SHOWN = 0.05
/** 傷んだ本で、ページの写しが薄れはじめるところと、薄れおわるところ（flat の値） */
const COPY_FADES = 0.15
const COPY_GONE = 0.5
/** ふちの外に落とすかげの幅（絵の画素）と、落ちはじめる・いちばん広くなるまでに、ふちが動いている長さ（絵の、紙の明るいふちの上には落とさない） */
const SHADE = { wide: 5, from: 6, full: 30 }
/** 革のへりを、まっすぐにする帯：へりの線・まっすぐになった高さ・帯に切り取る高さ（上と下） */
const BANDS: { line: Dot[]; rest: number; from: number; to: number }[] = [
  { line: brow, rest: OPEN_ART.top, from: 20, to: 146 },
  { line: heel, rest: heel[0][1], from: 1062, to: 1136 },
]
/** とじ目のところで、革のへりの上の線が、まっすぐなへりより下がっている深さ（少し多めに） */
const DIP = Math.max(...brow.map(([, y]) => y)) + 8 - OPEN_ART.top

/** ページの輪郭（右まわり）：絵のとおり */
const ring = (...sides: Dot[][]) => sides.flatMap((line) => line.slice(0, -1))
const BENT = ring(head, right, tail, left)
/** 読む本の紙の、左右のはし */
const EDGE = [paper.x, paper.x + paper.w]
/** 平らになったときの、左右のはし：紙のはしか、束の外のはしの、外がわのほう */
const sideAt = (isRight: boolean, y: number) => {
  const { at, slope } = stack[isRight ? 'right' : 'left']
  return isRight ? Math.max(EDGE[1] + 1, at + slope * y) : Math.min(EDGE[0] - 1, at + slope * y)
}
/** 上下の辺の点が、平らになったときの場所：とじ目からの割合は、そのまま */
const level = (line: readonly Dot[], y: number): Dot[] => line.map(([x]) => {
  const end = line[x > FOLD === line[0][0] > FOLD ? 0 : line.length - 1][0]
  return [FOLD + ((x - FOLD) / (end - FOLD)) * (sideAt(end > FOLD, y) - FOLD), y]
})
/** 小口の辺の点が、平らになったときの場所：高さの割合は、そのまま */
const upright = (line: readonly Dot[], isRight: boolean): Dot[] => {
  const [high, low] = [line[0][1], line[line.length - 1][1]].sort((a, b) => a - b)
  return line.map(([, y]) => {
    const at = paper.y + ((y - high) / (low - high)) * (FOOT - paper.y)
    return [sideAt(isRight, at), at]
  })
}
const LEVEL = ring(level(head, paper.y), upright(right, true), level(tail, FOOT), upright(left, false))
/** 輪郭のうち、小口の辺のあるところ */
const SIDES = [[head.length - 1, right.length], [BENT.length - left.length + 1, left.length]]
/** 輪郭が、紙のはしより外へ出たところ（読む本の束の見える、左右の細い形） */
const beyond = (dots: readonly Dot[]) => SIDES.flatMap(([start, count], i) => {
  const reach = i ? Math.min : Math.max
  const line = Array.from({ length: count }, (_, n) => dots[(start + n) % dots.length])
  const edge = reach(EDGE[1 - i] + (i ? 1 : -1))
  return line.some(([x]) => reach(x, edge) !== edge) ? [[[edge, line[0][1]], ...line.map(([x, y]): Dot => [reach(x, edge), y]), [edge, line[count - 1][1]]] as Dot[]] : []
})
/** 輪郭を、外へひろげる。far … それぞれの点を、どれだけずらすか */
const grow = (dots: readonly Dot[], far: (i: number) => number) => dots.map(([x, y], i): Dot => {
  const [before, after] = [dots[(i || dots.length) - 1], dots[(i + 1) % dots.length]]
  const [along, down] = [after[0] - before[0], after[1] - before[1]]
  const step = far(i) / Math.hypot(along, down)
  return [x + down * step, y - along * step]
})

const box = (x: number, y: number, end: number, low: number): Dot[] => [[x, y], [end, y], [end, low], [x, low]]
/** 切りぬく形の、外がわの四角：絵のまわりの、影が落ちるところまで・革のへりの帯がとどくところまで */
const AROUND = box(-300, -300, OPEN_ART.width + 300, OPEN_ART.height + 300)
const AROUND_BANDS = box(brow[0][0] - 10, -60, brow[brow.length - 1][0] + 10, OPEN_ART.height)

export const trace = (dots: readonly Dot[]) => `M${dots.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L')}Z`

/** open … ひらいた本の絵・k … 絵の 1 画素の、画面での大きさ・worn … 傷んだ本 */
export function flattenBook(open: HTMLImageElement, k: number, worn: boolean) {
  const shape = (dots: readonly Dot[]) => trace(dots.map(([x, y]) => [x * k, y * k]))
  const copy = (style: Partial<CSSStyleDeclaration>) => {
    const image = open.cloneNode() as HTMLImageElement
    image.removeAttribute('class')
    image.decoding = 'sync'
    image.style.cssText = ''
    Object.assign(image.style, { position: 'absolute', width: `${OPEN_ART.width * k}px`, height: `${OPEN_ART.height * k}px`, ...style })
    return image
  }
  const layer = (style: Partial<CSSStyleDeclaration>) => {
    const item = document.createElement('span')
    Object.assign(item.style, { position: 'absolute', zIndex: '1', inset: '0', transformOrigin: '0 0', willChange: 'transform', ...style })
    return item
  }

  const [around, aroundBands] = [AROUND, AROUND_BANDS].map(shape)
  // 本の絵の写し。毎コマぼかしなおさなくてよいように、本のうしろの影ごと、一枚に描いておく。
  // とじ目の下のふくらみは、ぬいておく：そこは帯が描いて、上へずらす
  const bulge = shape([...heel.map(([x, y]): Dot => [x, y + 6]), [heel[heel.length - 1][0], 1090], [heel[0][0], 1090]])
  const base = layer({})
  base.append(copy({ inset: '0', filter: getComputedStyle(open).filter, clipPath: `path(evenodd, "${around}${bulge}")` }))
  // 革のへりの帯
  const bands = layer({})
  const strips = BANDS.flatMap(({ line, rest, from, to }) => line.slice(1).map(([endX, endY], i) => {
    const [x, y] = line[i]
    const strip = layer({ inset: 'auto', left: `${x * k}px`, top: `${from * k}px`, width: `${(endX - x) * k + 1}px`, height: `${(to - from) * k}px`, overflow: 'hidden' })
    strip.append(copy({ left: `${-x * k}px`, top: `${-from * k}px` }))
    return { strip, lean: (endY - y) / (endX - x), sink: (y - rest) * k }
  }))
  bands.append(...strips.map(({ strip }) => strip))
  const shade = layer({ background: 'rgba(50, 30, 8, .4)' })
  const pages = layer({ willChange: 'transform, opacity' })
  pages.append(copy({ inset: '0' }))
  open.after(base, bands, shade, pages)
  open.style.filter = 'none'
  return {
    /** flat … 0＝絵のとおり、1＝平ら */
    draw(flat: number) {
      const now = BENT.map(([x, y], i): Dot => [x + (LEVEL[i][0] - x) * flat, y + (LEVEL[i][1] - y) * flat])
      const edge = shape(now)
      // もとの絵は、写しがたしかに出てから、かくす
      if (flat > COPIES_SHOWN) open.style.visibility = 'hidden'
      /** ページの写しの濃さ。写しだけが先に薄れるときは、その下の絵と帯に、ページの形の穴をあける */
      const shown = worn ? Math.min(1, (COPY_GONE - flat) / (COPY_GONE - COPY_FADES)) : 1
      const hole = shown < 1 ? edge : beyond(now).map(shape).join('')
      if (hole) base.style.clipPath = `path(evenodd, "${around}${hole}")`
      if (shown < 1) bands.style.clipPath = `path(evenodd, "${aroundBands}${edge}")`
      for (const { strip, lean, sink } of strips) strip.style.transform = `matrix(1, ${-lean * flat}, 0, 1, 0, ${-sink * flat})`
      const fall = grow(now, (i) => {
        const moved = Math.hypot(now[i][0] - BENT[i][0], now[i][1] - BENT[i][1])
        return SHADE.wide * Math.min(1, Math.max(0, (moved - SHADE.from) / (SHADE.full - SHADE.from)))
      })
      shade.style.clipPath = `path(evenodd, "${edge}${shape(fall)}")`
      shade.style.opacity = `${1 - flat}`
      if (shown > 0) {
        const reach = worn ? 0 : flat
        const [wide, tall] = [1 + (REACH.wide - 1) * reach, 1 + (REACH.tall - 1) * reach]
        const [x, y] = [FOLD * (1 - wide), HEAD + (REACH.top - HEAD) * reach - HEAD * tall]
        pages.style.transform = `matrix(${wide}, 0, 0, ${tall}, ${x * k}, ${y * k})`
        pages.style.clipPath = `path("${shape((worn ? BENT : now).map(([atX, atY]) => [(Math.min(EDGE[1], Math.max(EDGE[0], atX)) - x) / wide, (atY - y) / tall]))}")`
        pages.style.opacity = `${shown}`
      } else pages.style.display = 'none'
    },
    /** とじ目のところで、革のへりの上の線が、まだ下がっている深さ（絵の画素） */
    dip: (flat: number) => DIP * (1 - flat),
    /** 革のへりの、いまの上の線から下ぜんぶ（絵の画素） */
    under(flat: number): Dot[] {
      const [start, ...others] = AROUND
      const line = brow.map(([x, y]): Dot => [x, y + (OPEN_ART.top - y) * flat])
      return [start, [line[0][0], start[1]], ...line, [line[line.length - 1][0], start[1]], ...others]
    },
  }
}
