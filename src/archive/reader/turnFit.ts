import { LEATHER, type BookRim } from './binding'
import { clamp } from './turnShape'

// ひらいた本を、部屋の大きさに合わせる（ページの大きさと、見開きか一枚ずつか。表紙のふちの太さ）。

export type BookFit = { spread: boolean; pageWidth: number; pageHeight: number; rim: BookRim }

/** 束の厚み（片がわ。px）。ページが少ない本は薄く、増えるほど厚い。most … いちばん厚い本の厚み */
export function thickOf(pages: number, most: number): number {
  return Math.round(clamp(2.2 + pages * 0.055, 2.5, most) * 2) / 2
}

/** 見開きにするのは、幅が 900px 以上の横長の画面と、横にしたスマートフォン（一行が長くなりすぎないように） */
const isWide = (width: number, height: number) => (width >= 900 ? width > height * 1.12 : width >= 640 && width > height * 1.6)

/** 画面の画素の数でも、ちょうど割りきれる長さ（125％などの画面で、左のページの字が画素の間に落ちて、にじまないように） */
function whole(length: number): number {
  const ratio = window.devicePixelRatio || 1
  const most = Math.floor(length)
  for (let value = most; value > most - 20 && value > 0; value -= 1) if (Math.abs(value * ratio - Math.round(value * ratio)) < 0.02) return value
  return most
}

/** これより小さくは組まない（px。typeset.ts の LEAST と同じ）。とても小さな窓では、本が少しはみ出す */
const LEAST = { width: 200, height: 180 }

/** width・height は PageTurner を置く場所の大きさ。まわりに、表紙のふち・束・しおりひもと、影のための余白を残す */
export function fitBook(width: number, height: number): BookFit {
  const spread = isWide(width, height)
  const small = height < 560
  // 横にした電話では、上下の余白を、ふちの金具がちょうど入るところまでけずって、字を大きく
  const tall = Math.max(0, height - 2 * (height < 360 ? 10 : small ? 14 : width < 700 ? 18 : 30))
  if (spread) {
    const wide = Math.max(0, width / 2 - (small ? 20 : 39))
    const pageHeight = Math.min(tall, 900)
    const pageWidth = whole(Math.min(wide, pageHeight * (small ? 1.3 : 0.78), 640))
    return { spread, pageWidth, pageHeight: whole(Math.min(pageHeight, pageWidth * 1.62)), rim: rimFor(width / 2 - pageWidth, small ? 0.2 : pageHeight * 0.0006, small ? 8 : 15, small ? 14 : 45) }
  }
  const pageHeight = Math.min(tall, 1040)
  const pageWidth = Math.max(LEAST.width, whole(Math.min(Math.max(0, width - 34), Math.max(pageHeight * 0.8, 320), 680)))
  const free = (width - pageWidth) / 2
  // せまい画面では、ふちの金具がぜんぶ見えるように、本を少し左へ寄せる
  const lean = clamp(free - 10, 0, width < 700 ? 7 : 0)
  return { spread, pageWidth, pageHeight: Math.max(LEAST.height, whole(Math.min(pageHeight, pageWidth * 2.1))), rim: { ...rimFor(free + lean, width < 700 ? 0.25 : 0.38, 8, 24), lean } }
}

/** 表紙のふち。free … ページの外がわのあき、ideal … そこに入るなら使いたい倍率、shelf … 革のへりと束のあいだに見せる革（絵の画素） */
function rimFor(free: number, ideal: number, thick: number, shelf: number): BookRim {
  const scale = clamp((free - thick - 1) / (LEATHER.side + shelf + LEATHER.outSide), 0.12, ideal)
  const edge = (length: number, over: number) => Math.round(length * scale + over)
  return { scale, thick, side: edge(LEATHER.side + shelf, 0), head: edge(LEATHER.head, scale * 4 + 0.8), foot: edge(LEATHER.foot, scale * 4 + 0.8), back: edge(LEATHER.side, 1), lean: 0 }
}
