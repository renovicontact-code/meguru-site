import { Fragment } from 'react'
import { phrasesOf } from './headlines'

/**
 * 短い文を、意味の切れ目でだけ折り返す（「めくれ / ます」のように切れないように）。まわりの CSS は word-break: keep-all
 * 一文字ずつ出すときは、shown … ここまでの字を出す。のこりは rest のクラスをつけて、場所だけとっておく（出すとちゅうで、行が変わらないように）
 */
export default function Phrases({ text, shown = text.length, rest }: { text: string; shown?: number; rest?: string }) {
  const phrases = phrasesOf(text)
  const ends = phrases.map((_, index) => phrases.slice(0, index + 1).join('').length)
  return phrases.map((phrase, index) => {
    const cut = Math.max(0, phrase.length - Math.max(0, ends[index] - shown))
    return <Fragment key={index}>{index > 0 && <wbr />}{phrase.slice(0, cut)}{cut < phrase.length && <i className={rest}>{phrase.slice(cut)}</i>}</Fragment>
  })
}
