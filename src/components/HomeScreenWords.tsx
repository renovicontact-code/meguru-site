import { Fragment } from 'react'
import type { ReactNode } from 'react'
import { plain } from '../home-guide/steps'
import type { Word } from '../home-guide/steps'
import { SYMBOLS } from '../home-guide/symbols'
import type { SymbolName } from '../home-guide/symbols'

// 「ホーム画面に追加する方法」の、ボタンの絵と、ボタンの名前を札にした文。

export function ButtonSymbol({ name, weight = 2 }: { name: SymbolName; weight?: number }) {
  const { line, dot } = SYMBOLS[name]
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {line && <path d={line} fill="none" stroke="currentColor" strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" />}
      {dot && <path d={dot} fill="currentColor" />}
    </svg>
  )
}

/** 「、」のあとでだけ折り返す（それより長いときは、その中でも）。「。」と「！」のあとでは、いつも行を変える */
const phrased = (text: string, show: (phrase: string) => ReactNode = (phrase) => phrase) =>
  (text.match(/[^、。！]*[、。！]+|[^、。！]+/g) ?? []).map((phrase, index, all) => (
    <Fragment key={index}>{index > 0 && (all[index - 1].endsWith('、') ? <wbr /> : <br />)}<span className="home-guide-unit">{show(phrase)}</span></Fragment>
  ))

export function Phrases({ text }: { text: string }) {
  return phrased(text)
}

/** ボタンの札のかわりに置いておく、1 字の印（外字の場所）。何番めの言葉かを、字の番号で覚える */
const MARK = 0xe000

/** 札の前後（「下の［○］を押します」）は、入りきるかぎり、ひとつの行に置く。読み上げには、絵のボタンも言葉で伝える */
export function Words({ words }: { words: Word[] }) {
  const button = (mark: string) => {
    const word = words[mark.charCodeAt(0) - MARK]
    if (typeof word === 'string') return null
    return 'press' in word ? <b className="home-guide-press">{word.press}</b> : <b className="home-guide-press is-symbol"><ButtonSymbol name={word.symbol} /></b>
  }
  return (
    <>
      <span aria-hidden="true">
        {phrased(words.map((word, index) => (typeof word === 'string' ? word : String.fromCharCode(MARK + index))).join(''), (phrase) => (
          phrase.split(/(?=[\ue000-\uf8ff])/).map((part, index) => (/^[\ue000-\uf8ff]/.test(part)
            ? <span key={index} className="home-guide-unit">{button(part)}{part.slice(1)}</span>
            : <span key={index}>{part}</span>))
        ))}
      </span>
      <span className="sr-only">{plain(words)}</span>
    </>
  )
}
