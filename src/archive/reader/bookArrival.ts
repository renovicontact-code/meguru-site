import { OPEN_ART, RIM_ART, type RimLengths } from './binding'

// 学びの書がひらく演出（components/OpeningStorybook.tsx の LearningBookOpening）から、読む本への受けわたし。
//
// 演出のおわりには、まだ何も刷っていない、ひらいた本が、画面のまん中に小さく出ている。
// 1. 演出の夜の色だけが薄れて、うしろの画面が見えてくる。本は、そのまま
// 2. 演出の本の絵が薄れると、その下に、読む本の革のへりと金具が、ぴったり同じ場所・同じ大きさで重なっている
//    （同じ絵から切り出したものなので、変わったのは分からない）。入れかわって見えるのは、白いページだけ
// 3. 本が手もとへ近づく。金具は、画面の上の大きさをほぼ変えずに四すみへ開き、あいだのへりと紙が大きくなる
// 4. 文字と帯が浮かびあがる

/** ぜんぶの長さ（ms）と、そのなかで、うしろが見え終わる・本が動きだす（演出の本が薄れはじめる）・演出の本が消える・文字が浮かびはじめるところ（0〜1） */
const COMING = 1100
const NIGHT_GONE = 0.25
const MOVE_AT = 0.11
const FILM_GONE = 0.33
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
const part = (t: number, from: number, to: number) => Math.min(1, Math.max(0, (t - from) / (to - from)))
const mid = (a: number, b: number, t: number) => a + (b - a) * t
const between = (a: Point, b: Point, t: number): Point => ({ x: mid(a.x, b.x, t), y: mid(a.y, b.y, t) })
const mix = (a: Box, b: Box, t: number): Box => ({ x: mid(a.x, b.x, t), y: mid(a.y, b.y, t), w: mid(a.w, b.w, t), h: mid(a.h, b.h, t) })

/** ひらききった演出の本（まだひらいていない・飛ばした・動きを減らしているときは、null）。wraps … 本の箱と、その手前に重ねた光の箱 */
function openedBook(): { root: HTMLElement; wraps: HTMLElement[]; art: Box } | null {
  const root = document.querySelector<HTMLElement>('.opening-storybook.is-learning:not(.is-reduced)')
  const open = root?.querySelector('.opening-book-open')
  // 絵の本の表紙が残っている・立体の本がまだひらいていて、絵は見えないほど薄い
  if (!root || !open || root.querySelector('.opening-cover-ground') || Number(getComputedStyle(open).opacity) < 1) return null
  const art = boxOf(open)
  const wraps = [...document.querySelectorAll<HTMLElement>('.opening-storybook.is-learning .opening-book-wrap')]
  return art.w > 0 && art.h > 0 ? { root, wraps, art } : null
}

/** うしろへ薄れて消す。演出が毎コマ書いている不透明度の上から効くように、動きとして重ねる */
function melt(item: Element | null, ms: number): Animation | undefined {
  return item?.animate([{ opacity: getComputedStyle(item).opacity }, { opacity: 0 }], { duration: ms, easing: 'ease-in-out', fill: 'forwards' })
}

/** 動かす部品（左上のかどを原点にする）と、動かさないときの場所 */
type Piece = { item: HTMLElement; at: Box }
function pieceOf(item: HTMLElement | null): Piece | null {
  if (!item) return null
  item.style.transition = 'none'
  item.style.transform = 'none'
  item.style.transformOrigin = '0 0'
  item.style.willChange = 'transform'
  return { item, at: boxOf(item) }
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
  melt(document.querySelector('.opening-storybook.is-learning .opening-topbar'), 120)
  const film = openedBook()
  const ground = stage.querySelector('.pt-ground.is-right')
  const turner = stage.querySelector('.page-turner')
  const book = stage.querySelector<HTMLElement>('.pt-book')
  if (!film || !ground || !turner || !book) return false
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
  const line = (edge: { at: number; slope: number }, y: number) => seen(edge.at + edge.slope * y, y)
  const page = boxOf(ground)
  const fold = page.x
  /** ひらいた本の、紙のあるところ。一枚ずつの本も、近づくあいだは、左のページのある見開きとして動かす（左は、画面の外へ出ていく） */
  const from: Box = { ...seen(paper.x, paper.y), w: paper.w * k, h: paper.h * k }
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
  const theirs = film.wraps.map(pieceOf)
  const cut = (width: number) => { if (half) book.style.setProperty('--pt-cut', `${width}px`) }
  const facing = (width: number) => { if (!spread) book.style.setProperty('--br-facing', `${width}px`) }
  cut(0)
  const bed = pieceOf(find('.pt-bed'))
  const board = pieceOf(find('.pt-cover'))
  const stacks = (['is-left', 'is-right'] as const).map((name) => ({ piece: pieceOf(find(`.pt-stack.${name}`)), slip: parseFloat(book.style.getPropertyValue(name === 'is-left' ? '--pt-left' : '--pt-right')) || 0, name }))
  const corner = { tl: pieceOf(find('.pt-corner.is-tl')), tr: pieceOf(find('.pt-corner.is-tr')), bl: pieceOf(find('.pt-corner.is-bl')), br: pieceOf(find('.pt-corner.is-br')) }
  const edge = { top: pieceOf(find('.pt-edge.is-top')), foot: pieceOf(find('.pt-edge.is-foot')), back: pieceOf(find('.pt-edge.is-back')), side: pieceOf(find('.pt-edge.is-side')) }
  const bend = { top: pieceOf(find('.pt-bend.is-top')), foot: pieceOf(find('.pt-bend.is-foot')) }
  const own = [bed, board, ...stacks.map(({ piece }) => piece), ...Object.values(corner), ...Object.values(edge), ...Object.values(bend)].filter((piece) => piece !== null)
  /** ふちの部品を置く長さ。演出の絵の上での長さから、画面の上の長さへ */
  const { margin, depth, tuck, pin } = RIM_ART
  const rest: RimLengths = { out: length('out'), band: length('band'), nook: length('nook'), hem: length('hem'), tuck: length('tuck'), pin: length('pin') }

  const draw = (e: number, folded: number) => {
    const paperNow = mix(from, here, e)
    const foldNow = paperNow.x + paperNow.w / 2
    const [sx, sy] = [paperNow.w / here.w, paperNow.h / here.h]
    const tl = between(starts.tl, ends.tl, e), tr = between(starts.tr, ends.tr, e), bl = between(starts.bl, ends.bl, e), br = between(starts.br, ends.br, e)
    // 左の半分を、とじ目のほうへ寄せる
    const cutNow = cutEnd * folded
    cut(cutNow)
    facing(page.w + (gap - page.w) * folded)
    tl.x += cutNow; bl.x += cutNow
    /** 絵の 1 画素の、いまの大きさと、部品の 1px あたりの倍率。左右のへりの傾き */
    const c = mid(k, one, e)
    const s = one ? c / one : 1
    /** 革の外へはみ出すあき・へりの帯の幅・へりの絵のはじまるところ。thin … 帯の幅の、止まったときとの比 */
    const [out, band, hold] = [mid(margin * k, rest.out, e), mid(depth * k, rest.band, e), mid(tuck * k, rest.tuck, e)]
    const thin = rest.band ? band / rest.band : 1
    /** すみの絵の、革の外がわの線から内がわのはしまで */
    const far = rest.nook * s - out
    const [leanL, leanR] = [(bl.x - tl.x) / (bl.y - tl.y), (br.x - tr.x) / (br.y - tr.y)]
    put(bed, sx, 0, sy, foldNow, paperNow.y)
    // 表紙の板は、革のへりの下に、少し小さく
    const inset = (1 - e) * 8 * c + UNDER
    const [boardL, boardR] = [Math.max(tl.x, bl.x) + inset, Math.min(tr.x, br.x) - inset]
    put(board, (boardR - boardL) / (2 * (reach - UNDER) - cutNow), 0, (bl.y - tl.y - 2 * inset) / (page.h + head + foot - 2 * UNDER), boardL, tl.y + inset, cutNow)
    for (const { piece, slip, name } of stacks) put(piece, sx, 0, sy, foldNow + sx * (name === 'is-left' ? -page.w - slip : page.w - 21 + slip), paperNow.y)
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
    // 演出の本も、薄れて消えるまで、いっしょに動く
    const [rx, ry] = [paperNow.w / from.w, paperNow.h / from.h]
    for (const wrap of theirs) if (wrap) put(wrap, rx, 0, ry, paperNow.x - (from.x - wrap.at.x) * rx, paperNow.y - (from.y - wrap.at.y) * ry)
  }

  // 演出は、うしろだけを薄れさせて、本は残す（LearningBookOpening は、この印があれば、全体を薄れさせない）
  film.root.dataset.handed = ''
  // 夜の色は、本と同じ時計で薄れさせる（べつべつに進めると、描くのが遅れたとき、演出の本だけが先に消えて、本が夜の色に沈む）
  const night = ['.opening-backdrop', '.opening-halo', '.opening-rays'].map((name) => melt(film.root.querySelector(name), COMING * NIGHT_GONE)).filter((fade) => fade !== undefined)
  for (const fade of night) fade.pause()
  for (const wrap of film.wraps) wrap.style.willChange = 'transform, opacity'

  let frame = 0
  let printed = false
  let spent = 0
  let last = performance.now()
  const step = () => {
    const now = performance.now()
    spent += Math.min(STRIDE, now - last)
    last = now
    const t = Math.min(1, spent / COMING)
    for (const fade of night) fade.currentTime = Math.min(spent, COMING * NIGHT_GONE)
    draw(ease(part(t, MOVE_AT, 1)), half ? ease(part(t, FOLD_AT, 1)) : 0)
    for (const wrap of film.wraps) wrap.style.opacity = `${1 - ease(part(t, MOVE_AT, FILM_GONE))}`
    if (t >= PRINT_AT && !printed) { printed = true; onPrint() }
    if (t < 1) { frame = requestAnimationFrame(step); return }
    finish()
    onDone()
  }
  const finish = () => {
    cancelAnimationFrame(frame)
    for (const { item } of own) for (const name of ['transform', 'transform-origin', 'will-change', 'transition', 'opacity']) item.style.removeProperty(name)
    for (const name of ['--pt-cut', '--br-facing']) book.style.removeProperty(name)
  }
  step()
  return finish
}
