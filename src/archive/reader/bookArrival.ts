import { OPEN_ART, RIM_ART, type RimLengths } from './binding'
import { flattenBook, trace, type Dot } from './bookFlatten'

// 学びの書がひらく演出（components/OpeningStorybook.tsx の LearningBookOpening）から、読む本への受けわたし。
//
// 演出のおわりには、まだ何も刷っていない、ひらいた本が、画面のまん中に小さく出ている。その下に、読む本を、ぴったり同じ場所・同じ大きさで重ねておく。
// 1. 演出の夜の色が薄れて、うしろの画面が見えてくる
// 2. 絵の本の、ふっくらと曲がったページが、まっすぐなページへ、のびていく（bookFlatten.ts）。紙は、小口の束と、金具のはしを、おおっていく
// 3. のびているうちに、本が手もとへ近づきはじめる。演出の絵が残っているあいだは、読む本も、絵と同じ形のまま大きくする
// 4. ページが平らになると、絵の本は、下に重なっている読む本と、同じ形になっている。そこで薄れて、読む本が残る
// 5. 読む本は、自分の形にもどりながら近づく。金具は、画面の上の大きさをほぼ変えずに四すみへ開き、あいだのへりと紙が大きくなる
// 6. 文字と帯が浮かびあがる

/** ぜんぶの長さ（ms） */
const COMING = 1200
/** そのなかの節目（0〜1）：夜の色が薄れおわる・ページがのびはじめて、平らになる・本が近づきはじめる・演出の絵が薄れはじめて、消える・読む本が自分の形にもどる・文字が浮かびはじめる */
const NIGHT_GONE = 0.15
const FLAT_FROM = 0.03
const FLAT_DONE = 0.36
const MOVE_AT = 0.2
const FILM_FADES = 0.35
const FILM_GONE = 0.45
const OWN_SHAPE = 0.68
const PRINT_AT = 0.8
/** 1 コマで進めてよい長さ（ms）。本を組みおえた直後の 1 コマは長くかかるので、そのぶんを飛ばさずに、つづきから動かす */
const STRIDE = 50
/** 表紙の板が、革のへりの外がわの線より内にある幅（px。page-turn.css の .pt-cover と同じ） */
const UNDER = 1
/** 左のはしが画面の中に残る広さ（縦のタブレット）で、本の左の半分を、とじ目のほうへ寄せはじめるところ */
const FOLD_AT = 0.6

type Point = { x: number; y: number }
type Box = { x: number; y: number; w: number; h: number }

const boxOf = (item: Element): Box => { const { left, top, width, height } = item.getBoundingClientRect(); return { x: left, y: top, w: width, h: height } }
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2)
const soft = (t: number) => t * t * (3 - 2 * t)
const part = (t: number, from: number, to: number) => Math.min(1, Math.max(0, (t - from) / (to - from)))
const mid = (a: number, b: number, t: number) => a + (b - a) * t
const between = (a: Point, b: Point, t: number): Point => ({ x: mid(a.x, b.x, t), y: mid(a.y, b.y, t) })
const mix = (a: Box, b: Box, t: number): Box => ({ x: mid(a.x, b.x, t), y: mid(a.y, b.y, t), w: mid(a.w, b.w, t), h: mid(a.h, b.h, t) })

/** ひらききった演出の本（まだひらいていない・飛ばした・動きを減らしているときは、null）。wraps … 本の箱と、その手前に重ねた光の箱 */
function openedBook(): { root: HTMLElement; wraps: HTMLElement[]; open: HTMLImageElement; art: Box } | null {
  const root = document.querySelector<HTMLElement>('.opening-storybook.is-learning:not(.is-reduced)')
  const open = root?.querySelector<HTMLImageElement>('.opening-book-open')
  // 絵の本の表紙が残っている・立体の本がまだひらいていて、絵は見えないほど薄い
  if (!root || !open || root.querySelector('.opening-cover-ground') || Number(getComputedStyle(open).opacity) < 1) return null
  const art = boxOf(open)
  const wraps = [...document.querySelectorAll<HTMLElement>('.opening-storybook.is-learning .opening-book-wrap')]
  return art.w > 0 && art.h > 0 ? { root, wraps, open, art } : null
}

/** うしろへ薄れて消す。演出が毎コマ書いている不透明度の上から効くように、動きとして重ねる */
function melt(item: Element, ms: number): Animation {
  return item.animate([{ opacity: getComputedStyle(item).opacity }, { opacity: 0 }], { duration: ms, easing: 'ease-in-out', fill: 'forwards' })
}

/** 動かす部品（左上のかどを原点にする）と、動かさないときの場所（ぜんぶをここでそろえてから、まとめて測る） */
type Piece = { item: HTMLElement; at: Box }
function pieceOf(item: HTMLElement | null): Piece | null {
  if (!item) return null
  item.style.transition = 'none'
  item.style.transform = 'none'
  item.style.transformOrigin = '0 0'
  item.style.willChange = 'transform'
  return { item, at: { x: 0, y: 0, w: 0, h: 0 } }
}
/** 部品の中の点 (p, q) を、画面の (a p + c q + x, d q + y) に置く。slid … もとの場所が、測ったときより右へずれている幅 */
function put(piece: Piece | null, a: number, c: number, d: number, x: number, y: number, slid = 0) {
  if (piece) piece.item.style.transform = `matrix(${a}, 0, ${c}, ${d}, ${x - piece.at.x - slid}, ${y - piece.at.y})`
}

/**
 * 読む本（stage）を、演出の本の場所から、いまの場所へ近づける。
 * 演出の本が見つからなければ、何もせずに false（そのまま、演出が薄れるのにまかせる）
 */
export function bringBook(stage: HTMLElement, { onPrint, onDone }: { onPrint: () => void; onDone: () => void }): (() => void) | false {
  // 「スキップ」は、下から出てくる見出しのボタンと重ならないように、先に消す
  const skip = document.querySelector('.opening-storybook.is-learning .opening-topbar')
  if (skip) melt(skip, 120)
  const film = openedBook()
  const ground = stage.querySelector('.pt-ground.is-right')
  const turner = stage.querySelector('.page-turner')
  const book = stage.querySelector<HTMLElement>('.pt-book')
  /** 本のまわりの、画面いっぱいの箱。.pt-book には大きさがなく、そこに切りぬきを付けると、Safari のエンジンでは、本ごと消える */
  const around = stage.querySelector<HTMLElement>('.pt-room')
  if (!film || !ground || !turner || !book || !around) return false
  const spread = turner.getAttribute('data-view') === 'spread'
  const half = turner.classList.contains('is-half')
  const style = getComputedStyle(turner)
  const length = (name: string) => parseFloat(style.getPropertyValue(`--pt-${name}`)) || 0
  const [thick, side, head, foot, back, one] = ['thick', 'side', 'head', 'foot', 'back', 'one'].map(length)
  const gap = parseFloat(book.style.getPropertyValue('--pt-gap')) || 0
  const find = (name: string) => stage.querySelector<HTMLElement>(name)

  // ---------- はじめ（演出の絵の上）と、おわり（いまの場所） ----------
  const k = film.art.w / OPEN_ART.width
  const { top, bottom, left, right, paper } = OPEN_ART
  const seen = (x: number, y: number): Point => ({ x: film.art.x + x * k, y: film.art.y + y * k })
  const placed = ({ x, y, w, h }: Box): Box => ({ ...seen(x, y), w: w * k, h: h * k })
  const line = (edge: { at: number; slope: number }, y: number) => seen(edge.at + edge.slope * y, y)
  const page = boxOf(ground)
  const fold = page.x
  /** ひらいた本の、紙のあるところ。一枚ずつの本も、近づくあいだは、左のページのある見開きとして動かす（左は、画面の外へ出ていく） */
  const from = placed(paper)
  const worn = turner.hasAttribute('data-ruin')
  const here: Box = { x: fold - page.w, y: page.y, w: page.w * 2, h: page.h }
  const reach = page.w + thick + side
  const starts = { tl: line(left, top), tr: line(right, top), bl: line(left, bottom), br: line(right, bottom) }
  const ends = {
    tl: { x: fold - reach, y: page.y - head }, tr: { x: fold + reach, y: page.y - head },
    bl: { x: fold - reach, y: page.y + page.h + foot }, br: { x: fold + reach, y: page.y + page.h + foot },
  }
  /** 左のはしが画面の中に残る本で、左から切る幅（page-turn.css の --pt-cut と同じ） */
  const cutEnd = half ? reach - gap - back : 0

  // ---------- 動かすもの ----------
  /** 演出の夜の色。本と同じ時計で薄れさせる（べつべつに進めると、描くのが遅れたとき、演出の本だけが先に消えて、本が夜の色に沈む） */
  const night = [...film.root.querySelectorAll<HTMLElement>('.opening-backdrop, .opening-halo, .opening-rays')].map((item) => ({ item, fade: melt(item, COMING * NIGHT_GONE) }))
  for (const { fade } of night) fade.pause()
  const theirs = film.wraps.map(pieceOf)
  /** 左から切る幅を使う部品と、一枚ずつの本の、左のページ。本の箱（.pt-book）にまとめて書くと、毎コマ、ページの文字まで、見た目を計算しなおすことになる */
  const trimmed = half ? [...book.querySelectorAll<HTMLElement>('.pt-cover, .pt-edge, .pt-bend')] : []
  const facingPage = spread ? null : find('.pt-ground.is-left')
  const cut = (width: number) => { for (const item of trimmed) item.style.setProperty('--pt-cut', `${width}px`) }
  const facing = (width: number) => facingPage?.style.setProperty('--br-facing', `${width}px`)
  cut(0)
  const whole = pieceOf(book)
  const bed = pieceOf(find('.pt-bed'))
  const board = pieceOf(find('.pt-cover'))
  const stacks = (['is-left', 'is-right'] as const).map((name) => ({ piece: pieceOf(find(`.pt-stack.${name}`)), slip: parseFloat(book.style.getPropertyValue(name === 'is-left' ? '--pt-left' : '--pt-right')) || 0, name }))
  const corner = { tl: pieceOf(find('.pt-corner.is-tl')), tr: pieceOf(find('.pt-corner.is-tr')), bl: pieceOf(find('.pt-corner.is-bl')), br: pieceOf(find('.pt-corner.is-br')) }
  const edge = { top: pieceOf(find('.pt-edge.is-top')), foot: pieceOf(find('.pt-edge.is-foot')), back: pieceOf(find('.pt-edge.is-back')), side: pieceOf(find('.pt-edge.is-side')) }
  const bend = { top: pieceOf(find('.pt-bend.is-top')), foot: pieceOf(find('.pt-bend.is-foot')) }
  const own = [whole, bed, board, ...stacks.map(({ piece }) => piece), ...Object.values(corner), ...Object.values(edge), ...Object.values(bend)].filter((piece) => piece !== null)
  for (const piece of [...theirs, ...own]) if (piece) piece.at = boxOf(piece.item)
  const room = [stage.clientWidth, stage.clientHeight]
  const view = boxOf(around)
  /** ふちの部品を置く長さ。演出の絵の上での長さから、画面の上の長さへ */
  const { margin, depth, tuck, pin } = RIM_ART
  const rest: RimLengths = { out: length('out'), band: length('band'), nook: length('nook'), hem: length('hem'), tuck: length('tuck'), pin: length('pin') }

  /** 演出の絵を、形のまま大きくするときの、まん中の場所（はじめとおわり）と、おわりの倍率 */
  const middle = (box: Box): Point => ({ x: box.x + box.w / 2, y: box.y + box.h / 2 })
  const [was, will] = [middle(from), middle(here)]
  const grown = (here.w / from.w + here.h / from.h) / 2
  const zoomAt = (e: number) => mid(1, grown, e)
  /** 演出の絵の上の点が、いま見えるところ */
  const drawnAt = (e: number) => {
    const [now, z] = [between(was, will, e), zoomAt(e)]
    return ({ x, y }: Point): Point => ({ x: now.x + (x - was.x) * z, y: now.y + (y - was.y) * z })
  }

  /** 読む本を描く。e … 近づいた割合・free … 0＝演出の絵と同じ形のまま大きくなっている、1＝自分の形・folded … 左の半分を、とじ目のほうへ寄せた割合 */
  const draw = (e: number, free: number, folded: number) => {
    const [z, drawn] = [zoomAt(e), drawnAt(e)]
    const paperNow = mix({ ...drawn(from), w: from.w * z, h: from.h * z }, mix(from, here, e), free)
    const foldNow = paperNow.x + paperNow.w / 2
    const [sx, sy] = [paperNow.w / here.w, paperNow.h / here.h]
    const rim = (name: keyof typeof starts) => between(drawn(starts[name]), between(starts[name], ends[name], e), free)
    const tl = rim('tl'), tr = rim('tr'), bl = rim('bl'), br = rim('br')
    // 左の半分を、とじ目のほうへ寄せる
    const cutNow = cutEnd * folded
    cut(cutNow)
    facing(page.w + (gap - page.w) * folded)
    tl.x += cutNow; bl.x += cutNow
    /** 絵の中の長さの、いまの大きさ（end … 止まったときの長さ） */
    const size = (art: number, end: number) => mid(art * k * z, mid(art * k, end, e), free)
    /** 絵の 1 画素の、いまの大きさと、部品の 1px あたりの倍率。左右のへりの傾き */
    const c = size(1, one)
    const s = one ? c / one : 1
    /** 革の外へはみ出すあき・へりの帯の幅・へりの絵のはじまるところ。thin … 帯の幅の、止まったときとの比 */
    const [out, band, hold] = [size(margin, rest.out), size(depth, rest.band), size(tuck, rest.tuck)]
    const thin = rest.band ? band / rest.band : 1
    /** すみの絵の、革の外がわの線から内がわのはしまで */
    const far = rest.nook * s - out
    const [leanL, leanR] = [(bl.x - tl.x) / (bl.y - tl.y), (br.x - tr.x) / (br.y - tr.y)]
    put(bed, sx, 0, sy, foldNow, paperNow.y)
    // 表紙の板は、革のへりの下に、少し小さく
    const inset = (1 - e) * 8 * c + UNDER
    const [boardL, boardR] = [Math.max(tl.x, bl.x) + inset, Math.min(tr.x, br.x) - inset]
    put(board, (boardR - boardL) / (2 * (reach - UNDER) - cutNow), 0, (bl.y - tl.y - 2 * inset) / (page.h + head + foot - 2 * UNDER), boardL, tl.y + inset, cutNow)
    for (const { piece, slip, name } of stacks) {
      // 束の外のはしは、絵の束の線（少し斜め）から、いまの厚みのところへ。紙のはしからの出ぐあいで混ぜる（場所で混ぜると、とちゅうで紙の下に入って、消える）。
      // 紙とのあいだがあくときは、束の幅をひろげる
      const isLeft = name === 'is-left'
      const { at, slope } = OPEN_ART.stack[isLeft ? 'left' : 'right']
      const [drawnEdge, edgeNow] = [paper, paperNow].map(({ x, w }) => (isLeft ? x : x + w))
      const [high, low] = [paper.y, paper.y + paper.h].map((y) => edgeNow + mid((at + slope * y - drawnEdge) * k * z, sx * (isLeft ? -slip : slip), free))
      const wide = Math.max(21 * sx, (isLeft ? edgeNow - Math.min(high, low) : Math.max(high, low) - edgeNow) + 2 * (1 - free))
      put(piece, wide / 21, (low - high) / page.h, sy, high - (isLeft ? 0 : wide), paperNow.y)
    }
    put(corner.tl, s, leanL * s, s, tl.x - out * (1 + leanL), tl.y - out)
    put(corner.tr, s, leanR * s, s, tr.x - far - leanR * out, tr.y - out)
    put(corner.bl, s, leanL * s, s, bl.x - out - leanL * far, bl.y - far)
    put(corner.br, s, leanR * s, s, br.x - far * (1 + leanR), br.y - far)
    const across = (piece: Piece | null, a: Point, b: Point, deep: number) => {
      const start = a.x - cutNow + hold
      if (piece) put(piece, (b.x - hold - start) / piece.at.w, 0, thin, start, a.y - deep)
    }
    across(edge.top, tl, tr, out)
    across(edge.foot, bl, br, band - out)
    const down = (piece: Piece | null, a: Point, b: Point, lean: number, deep: number, from: number, slid: number) => {
      if (!piece) return
      const start = a.y + from
      const d = (b.y - from - start) / piece.at.h
      put(piece, thin, lean * d, d, a.x + lean * (start - a.y) - deep, start, slid)
    }
    down(edge.back, tl, bl, leanL, out, half ? mid(hold, mid(pin * k, rest.pin, e), folded) : hold, cutNow)
    down(edge.side, tr, br, leanR, band - out, hold, 0)
    put(bend.top, s, 0, s, tl.x - out, tl.y - out, cutNow)
    put(bend.foot, s, 0, s, bl.x - out, bl.y + out - rest.hem * s, cutNow)
    if (half) {
      for (const piece of [corner.tl, corner.bl]) if (piece) piece.item.style.opacity = `${1 - part(folded, 0.05, 0.6)}`
      for (const piece of [bend.top, bend.foot]) if (piece) piece.item.style.opacity = `${part(folded, 0.2, 0.7)}`
    }
  }

  // ---------- 演出の本（消えるまで、読む本といっしょに動く） ----------
  const flatten = flattenBook(film.open, k, worn)
  // 読む本は、絵の本と同じ形にしておく。演出の絵が残っているあいだは、演出の本の箱といっしょに、形のまま、まるごと大きくする
  draw(0, 0, 0)
  /** flat … ページが平らになった割合 */
  const drawFilm = (e: number, flat: number) => {
    flatten.draw(flat)
    const [z, drawn] = [zoomAt(e), drawnAt(e)]
    const grow = (box: Piece | null, squeeze = 1) => {
      if (!box) return
      const low = seen(0, bottom).y
      const { x, y } = drawn({ x: box.at.x, y: low - (low - box.at.y) * squeeze })
      put(box, z, 0, z * squeeze, x, y)
    }
    for (const wrap of theirs) grow(wrap)
    // 絵のへりは、とじ目のところで、まだ下がっている。その上に、読む本のまっすぐなへりをのぞかせない：
    // 絵のページが残っているあいだは、読む本を、上だけ少し低くしてかくす。傷んだ本は、もう紙が見えているので、そこだけ切りぬく
    grow(whole, worn ? 1 : 1 - flatten.dip(flat) / (bottom - top))
    if (!worn) return
    if (flat < 1) around.style.clipPath = `path("${trace(flatten.under(flat).map(([x, y]): Dot => { const at = drawn(seen(x, y)); return [at.x - view.x, at.y - view.y] }))}")`
    else around.removeAttribute('style')
  }

  // 演出は、うしろだけを薄れさせて、本は残す（LearningBookOpening は、この印があれば、全体を薄れさせない）
  film.root.dataset.handed = ''
  for (const wrap of film.wraps) wrap.style.willChange = 'transform, opacity'

  let frame = 0
  let filming = true
  let printed = false
  let spent = 0
  let last = performance.now()
  const step = () => {
    const now = performance.now()
    spent += Math.min(STRIDE, now - last)
    last = now
    const t = Math.min(1, spent / COMING)
    for (const { item, fade } of night) {
      fade.currentTime = Math.min(spent, COMING * NIGHT_GONE)
      // 薄れきったら、描かせない（すきとおっていても、大きな光の絵は、毎コマ重ねられつづける）
      if (t >= NIGHT_GONE) item.style.visibility = 'hidden'
    }
    const e = ease(part(t, MOVE_AT, 1))
    if (t < FILM_GONE) {
      drawFilm(e, soft(part(t, FLAT_FROM, FLAT_DONE)))
      for (const wrap of film.wraps) wrap.style.opacity = `${1 - soft(part(t, FILM_FADES, FILM_GONE))}`
    } else {
      if (filming) letFilmGo()
      draw(e, soft(part(t, FILM_GONE, OWN_SHAPE)), half ? ease(part(t, FOLD_AT, 1)) : 0)
    }
    if (t >= PRINT_AT && !printed) { printed = true; onPrint() }
    if (t < 1) { frame = requestAnimationFrame(step); return }
    finish()
    onDone()
  }
  /** 演出を、足したものごと見えなくする。画面から取りのぞくのは、本が着いてから：近づいているとちゅうに取りのぞくと、そこで動きがつかえる */
  const letFilmGo = () => {
    filming = false
    for (const wrap of film.wraps) wrap.closest<HTMLElement>('.opening-storybook')!.style.display = 'none'
    around.removeAttribute('style')
    book.style.transform = 'none'
  }
  const finish = () => {
    cancelAnimationFrame(frame)
    watch.disconnect()
    letFilmGo()
    // ここで LearningBookOpening が、自分を片づける
    film.root.dataset.handed = 'gone'
    for (const { item } of own) for (const name of ['transform', 'transform-origin', 'will-change', 'transition', 'opacity']) item.style.removeProperty(name)
    for (const item of trimmed) item.style.removeProperty('--pt-cut')
    facingPage?.removeAttribute('style')
  }
  // とちゅうで画面の大きさが変わったら、測った場所が合わなくなるので、すぐに着いたことにする
  const watch = new ResizeObserver(() => {
    if (stage.clientWidth === room[0] && stage.clientHeight === room[1]) return
    finish()
    onDone()
  })
  watch.observe(stage)
  step()
  return finish
}
