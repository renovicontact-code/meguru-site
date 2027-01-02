// 物語のはじめに降ってきてひらく、立体の学びの書（src/archive/book3d）を用意して、1 冊だけ持つ。動かすのは src/components/opening-solid.ts。
// 入口の画面で、物語のはじめに要る絵・曲・声を読みおえてから読みはじめ、少しずつ順番をゆずりながら組み立てる（ボタンも曲も、いままでより遅れないように）。
// とじた姿ができたら、すぐに渡す。ひらくのに要る絵は、そのあとで足す（本が降りてくるのを、遅らせないように）。
// 間に合わなければ、絵の本が降りて、テロップで待っているあいだに入れかわる。ひらきおえたら手ばなし、
// 物語のおわりにもういちど用意して（remakeOpeningBook）、とじる本にする（src/components/opening-solid-close.ts）。
// 描く部品（GPU）のない端末・「動きを減らす」・データを節約する設定では、何も読まず、さいごまで絵の本のまま。
import { fetchSolidBook, loadSolidBook } from 'virtual:solid-book'
import type { SolidBook } from '@/archive/book3d'
import { leaveContext, solidContext } from '@/archive/book3d/gpu'
import { OPENING_BOOK_COVER, OPENING_BOOK_INSIDE, OPENING_BOOK_OPEN, OPENING_SOLID_ART } from '@/lib/opening-assets'
import { siteUrl } from '@/lib/site-root'

export type OpeningBook = {
  book: SolidBook
  canvas: HTMLCanvasElement
  /** 立体のままひらけるか（はじめの本は、とじた姿の少しあとから） */
  opens: boolean
}

// run：入口の画面・gentle：まっ暗になっていくあいだと、物語が待っているあいだ・名前を書くあいだ（1 コマに 1 区切り）・hurry：まっ暗なあいだ・still：止めておく（明けていくあいだと、本が降りてくるあいだ）
export type OpeningBookPace = 'run' | 'hurry' | 'gentle' | 'still'
// 続けて働いてよい長さ（ミリ秒）。まっ暗なあいだは動くものがないので、長めに働いて早く終える
const SLICE = { run: 8, hurry: 40, gentle: 8, still: 0 }
// まっ暗になってから、これより遅くプログラムが届いたら、そこでは動かしはじめない（ミリ秒）。もう間に合わないのに、分けられないひと仕事（0.1〜0.2 秒）のぶん、明けるのが遅れてしまう
const LATEST_START_MS = 900
// 大きな画面とみなす、短いほうの辺（px）。本の形を細かくし、描く点の数の上限も上げる
const LARGE = 600

let holders = 0
let making: Promise<void> | null = null
let files: Promise<void> | null = null
let made: OpeningBook | null = null
// 作りはじめるたびに 1 つ進める。古い番号の用意は、次の区切りでやめて片づける
let round = 0
let pace: OpeningBookPace = 'run'
// まっ暗になった時刻
let dark = 0
let parked: (() => void) | null = null
let gone: (() => void) | null = null
let stopFetching: (() => void) | null = null
// 描くのが間に合わない端末だった。物語のおわりには、もう作らない
let refused = false

// 絵の本でも使う絵（表紙・ひらいた本・見返し）のうち、立体の本のために読んだもの。手もとの URL を入れて、画面には置かずに持っておく
// （URL だけだと、Chrome は、絵の本を置いてから読みはじめるので、はじめの 2〜3 コマは、絵のない表紙が見える）
const lent = new Map<string, HTMLImageElement>()
/** いま置く絵の本の、絵の置き場所。手もとにあれば、それを使う：途中で描けなくなって絵の本に入れかわるとき、読みなおしを待たずに、はじめのコマから出るように */
export const openingPicture = (path: string): string => lent.get(path)?.src ?? siteUrl(path)

// 絵もプログラムも届いてから、組み立てにかかった時間（ミリ秒。止めていたあいだは数えない）。from：いま数えているなら、数えはじめた時刻
const clock = { sum: 0, from: null as number | null }
const spent = () => clock.sum + (clock.from === null ? 0 : performance.now() - clock.from)
// 残りの割合：数えはじめたとき（null なら、まだそろっていない）と、さいごに知らされたとき（at は、そのときの spent）
const share = { first: null as number | null, left: 1, at: 0 }

const still = () => document.documentElement.classList.contains('motion-reduced')
const saver = () => (navigator as { connection?: { saveData?: boolean } }).connection?.saveData === true

const nextTask = (go: () => void) => {
  const { port1, port2 } = new MessageChannel()
  port1.onmessage = go
  port2.postMessage(0)
}

/** 用意の区切り：続けて働きすぎたら、いったん順番をゆずる。いらなくなっていたら断って、そこでやめさせる */
function resting(mine: number): (left?: number) => Promise<void> | void {
  let since = performance.now()
  let queue: Promise<void> = Promise.resolve()
  return (left) => {
    if (left !== undefined && mine === round) Object.assign(share, { left, at: spent() })
    if (mine === round && pace !== 'still' && performance.now() - since < SLICE[pace]) return
    // 何枚もの絵を同時に直しているので、一列に並べて、1 回に 1 区切りずつ進める
    queue = queue.then(() => new Promise((go, stop) => {
      const next = () => {
        if (mine !== round) { stop(new Error('not needed')); return }
        if (pace === 'still') { parked = next; return }
        since = performance.now()
        go()
      }
      if (pace === 'gentle') window.requestAnimationFrame(() => nextTask(next))
      else nextTask(next)
    }))
    return queue
  }
}

/** あとどのくらいで組み上がりそうか（ミリ秒）：ここまでの速さから見積もる。まだ見当がつかなければ、かぎりなく長いとする */
function remaining(): number {
  if (share.first === null || share.first - share.left < 0.05) return Infinity
  const since = spent() - share.at
  // 1 つの区切りが長びいているときは、少なくとも、かかった時間の半分は、まだかかるとみる
  return Math.max((share.at * share.left) / (share.first - share.left) - since, since / 2)
}

/** first：はじめの本。ページのあいだから光がもれる。とじた姿ができたら果たされ、ひらいた本の絵は、そのあとで足す */
async function make(ready: Promise<unknown>, mine: number, first: boolean, arrived: () => void): Promise<void> {
  // 待っているあいだに、いらなくなったり、「動きを減らす」に変えられたりする
  const needed = () => { if (mine !== round || still()) throw new Error('not needed') }
  // 動いている絵（フェード・本が降りるあいだ）を、大きな仕事で止めない
  const awake = () => new Promise<void>((go) => { if (pace === 'still') parked = go; else go() })
  const stopper = new AbortController()
  stopFetching = () => stopper.abort()
  // 曲・声・プログラムの読みこみは、絵とちがって、とちゅうで止められない。届かないままでも、いらなくなったら待つのをやめて、描くところを返す
  const stopped = new Promise<never>((_, stop) => { stopper.signal.addEventListener('abort', () => stop(new Error('not needed'))) })
  stopped.catch(() => undefined)
  const canvas = document.createElement('canvas')
  let context: WebGL2RenderingContext | null = null
  try {
    // 描けない端末では、何も読まない。入口の画面が見えてから、ほかの読みこみを待つあいだに確かめる
    await new Promise<void>((go) => { window.requestAnimationFrame(() => window.requestAnimationFrame(() => nextTask(go))) })
    await awake()
    needed()
    context = solidContext(canvas)
    if (!context) return
    await Promise.race([ready, stopped])
    needed()
    const load = (path: string) => fetch(siteUrl(path), { signal: stopper.signal }).then((response) => {
      if (!response.ok) throw new Error(`${path}: ${response.status}`)
      return response.blob()
    })
    const lend = (path: string) => load(path).then((blob) => {
      if (!lent.has(path)) {
        const picture = new Image()
        picture.src = URL.createObjectURL(blob)
        lent.set(path, picture)
      }
      return blob
    })
    const program = fetchSolidBook()
    const art = {
      cover: lend(OPENING_BOOK_COVER),
      // ひらいた本の絵も、表紙と同じく、絵の本のためにもう読んである
      open: lend(OPENING_BOOK_OPEN),
      inside: lend(OPENING_BOOK_INSIDE),
      back: load(OPENING_SOLID_ART.back),
      frontRelief: load(OPENING_SOLID_ART.frontRelief),
      backRelief: load(OPENING_SOLID_ART.backRelief),
      spineRelief: load(OPENING_SOLID_ART.spineRelief),
    }
    // 古いつなぎ方の回線では、ブラウザが同時に読むのは 6 つまで。立体の本のファイルが届かないときも、音と挿絵を待たせないように、
    // いちばん小さい絵は、ほかのどれかが届いてから頼み、いつも 1 つ空けておく
    const spine = Promise.race([program, art.back, art.frontRelief, art.backRelief, art.spineRelief]).then(() => load(OPENING_SOLID_ART.spine))
    void Promise.all([program, spine, ...Object.values(art)]).then(() => {
      if (mine !== round) return
      Object.assign(clock, { sum: 0, from: pace === 'still' ? null : performance.now() })
      Object.assign(share, { first: share.left, at: 0 })
    }, () => undefined).then(arrived)
    await Promise.race([program, stopped])
    if (pace === 'hurry' && performance.now() - dark > LATEST_START_MS) paceOpeningBook('still')
    await awake()
    needed()
    const { createSolidBook } = await loadSolidBook()
    const rest = resting(mine)
    await rest(1)
    const large = Math.min(window.innerWidth, window.innerHeight) >= LARGE
    const { open, inside, ...closed } = art
    const book = await createSolidBook({
      canvas, ...closed, spine, ...(first ? {} : { spread: { open, inside } }),
      // いつか学びを集めきったときの、いっぱいの厚みの本。まだだれのものでもないので、傷みも、資産の色も、奥付もない
      wear: 0, inks: [], colophon: null, lit: first, fine: large,
      maxRatio: 3, maxPixels: large ? 3.2e6 : 2.2e6, rest,
      onLost: () => {
        if (mine !== round) return
        made = null
        gone?.()
      },
    })
    if (mine !== round || still()) { book.dispose(); return }
    const finished = { book, canvas, opens: !first }
    made = finished
    // 足せなければ、絵の本がひらく
    if (first) void book.addSpread({ open, inside }, rest).then(() => { finished.opens = true }, () => undefined)
  } catch {
    // 作れなかった・いらなくなった：絵の本のまま進める
    if (context) leaveContext(context)
  } finally {
    if (mine === round) { share.first = null; stopFetching = null }
    arrived()
  }
}

/** 入口の画面が出たら呼び、離れるときに、返した関数を呼ぶ。ready：物語のはじめに要る絵・曲・声を読みおえた約束（それまでは何も読まない） */
export function holdOpeningBook(ready: Promise<unknown>): () => void {
  holders += 1
  if (!making && !saver() && !still()) {
    refused = false
    paceOpeningBook('run')
    files = new Promise((arrived) => { making = make(ready, round, true, arrived) })
  }
  return () => {
    holders -= 1
    // 付けはずしが続けて起きても（開発中の StrictMode）、作りなおさない
    window.setTimeout(() => { if (holders === 0) dropOpeningBook() }, 0)
  }
}

export function paceOpeningBook(next: OpeningBookPace) {
  if (next === 'hurry') dark = performance.now()
  if (share.first !== null && next === 'hurry') {
    // 間に合うかどうかは、まっ暗なあいだの速さだけで見積もる（その前は、少しずつしか働いていない）
    Object.assign(share, { first: share.left, at: 0 })
    Object.assign(clock, { sum: 0, from: performance.now() })
  } else if (share.first !== null && (next === 'still') !== (clock.from === null)) Object.assign(clock, { sum: spent(), from: next === 'still' ? null : performance.now() })
  pace = next
  if (pace === 'still') return
  const go = parked
  parked = null
  go?.()
}

/** まっ暗なまま、もう少しだけ待つ：ms のうちに組み上がる見こみがあるあいだだけ。見こみがなければ、すぐに果たされる */
export async function awaitOpeningBook(ms: number): Promise<void> {
  const end = performance.now() + ms
  // 見積もりは 1〜2 割ずれるので、待ちはじめるのは、そのぶんのゆとりがあるときだけ。待ちはじめたら、あと少しのところで打ち切らない
  for (let part = 0.85; making && remaining() < (end - performance.now()) * part; part = 1) {
    await Promise.race([making, new Promise<void>((go) => { window.setTimeout(go, 50) })])
  }
}

/** 立体の本に要るものが、みな届いたら（読まないと決めたときも）果たされる。いそがない音は、このあとで読む */
export const openingBookFiles = (): Promise<void> => files ?? Promise.resolve()
/** できあがっていれば、その本 */
export const openingBook = (): OpeningBook | null => made
/** 用意しているあいだの約束（できても、できなくても果たされる）。用意していなければ null */
export const openingBookMade = (): Promise<void> | null => making

/** 描くところを失ったとき（画面を離れているあいだに端末が取り上げた、など）に呼ぶ */
export function onOpeningBookLost(callback: (() => void) | null) { gone = callback }

/** 物語のおわりにとじる本を、もういちど用意する（読むものは、もう端末にある）。1 コマに少しずつ進める。作らないときは false */
export function remakeOpeningBook(): boolean {
  if (refused || saver() || still()) return false
  dropOpeningBook(true)
  paceOpeningBook('gentle')
  making = make(Promise.resolve(), round, false, () => undefined)
  return true
}
/** 描くのが間に合わない端末だった：物語のおわりには、もう作らない */
export function refuseOpeningBook() { refused = true }

/** 本を手ばなす。gently：動いている絵を止めないように、1 コマに少しずつ片づける */
export function dropOpeningBook(gently = false) {
  round += 1
  making = null
  share.first = null
  share.left = 1
  stopFetching?.()
  stopFetching = null
  const last = made
  made = null
  // 途中で止めてある用意は、ここでやめさせて片づける
  const go = parked
  parked = null
  go?.()
  if (!last) return
  last.canvas.remove()
  if (!gently) { last.book.dispose(); return }
  let since = 0
  void last.book.release(() => {
    if (performance.now() - since < 3) return
    return new Promise((next) => {
      window.requestAnimationFrame(() => nextTask(() => { since = performance.now(); next() }))
    })
  }).catch(() => { /* 片づけの途中で画面を離れても、画面ごと消える */ })
}
