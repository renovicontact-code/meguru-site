import { Fragment } from 'react'
import { plain } from '../home-guide/steps'
import type { Word } from '../home-guide/steps'
import { SYMBOLS } from '../home-guide/symbols'
import type { SymbolName } from '../home-guide/symbols'

// 「ホーム画面に追加する方法」の、ボタンの絵と、ボタンの名前を札にした文。

export function ButtonSymbol({ name }: { name: SymbolName }) {
  const { line, dot } = SYMBOLS[name]
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {line && <path d={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />}
      {dot && <path d={dot} fill="currentColor" />}
    </svg>
  )
}

/** 「、」のあとでだけ折り返す文。Safari は word-break: keep-all だとそこでも折り返さず、言葉のとちゅうで切ってしまうので、印を入れておく。文の終わり（「。」と「！」）では、いつも行を変える */
export function Phrases({ text }: { text: string }) {
  return text.match(/[^、。！]*[、。！]+|[^、。！]+/g)?.map((part, index, all) => <Fragment key={index}>{index > 0 && (all[index - 1].endsWith('、') ? <wbr /> : <br />)}{part}</Fragment>)
}

/** ボタンの札のすぐあとの「を押します」など。札とひとまとまりにして、行のはじめに「を」が来ないようにする */
const tail = (words: Word[], index: number) => {
  const word = words[index]
  return typeof word === 'string' && typeof words[index - 1] === 'object' && !/[、。]/.test(word) ? word : null
}

/** 読み上げには、絵のボタンも言葉で伝える */
export function Words({ words }: { words: Word[] }) {
  return (
    <>
      <span aria-hidden="true">
        {words.map((word, index) => {
          if (typeof word === 'string') return tail(words, index) === null && <Phrases key={index} text={word} />
          return (
            <span key={index} className="home-guide-unit">
              {'press' in word ? <b className="home-guide-press">{word.press}</b> : <b className="home-guide-press is-symbol"><ButtonSymbol name={word.symbol} /></b>}
              {tail(words, index + 1)}
            </span>
          )
        })}
      </span>
      <span className="sr-only">{plain(words)}</span>
    </>
  )
}
