import type { ReactNode } from 'react'
import { PHONE_FILMS } from '../lib/home-screen'
import type { Phone } from '../lib/home-screen'
import type { FilmName } from '../home-guide/types'
import type { SymbolName } from '../home-guide/symbols'
import { ButtonSymbol, Phrases } from './HomeScreenWords'

// 「ボタンがちがうとき」：ブラウザのバーの、ありうる形を、ほぼ実物の大きさで並べる。押すボタンだけを濃くする。
// 並び・場所・大きさは本物のとおりに、絵は自分たちで描く（調べたことは docs/home-screen-guide.md）

const LINES = {
  back: 'M14.500 5.500L8 12l6.500 6.500',
  next: 'M9.500 5.500L16 12l-6.500 6.500',
  again: 'M18.500 12a6.500 6.500 0 1 1-2-4.700M17 3.800v3.800h-3.800',
  tabs: 'M8.500 8V6.500A2.500 2.500 0 0 1 11 4h6.500A2.500 2.500 0 0 1 20 6.500V13a2.500 2.500 0 0 1-2.500 2.500H16M6.500 8.500H13A2.500 2.500 0 0 1 15.500 11v6.500A2.500 2.500 0 0 1 13 20H6.500A2.500 2.500 0 0 1 4 17.500V11a2.500 2.500 0 0 1 2.500-2.500z',
  book: 'M12 6.500C10 5 7 4.800 4 5.500v12.500c3-.7 6-.5 8 1c2-1.500 5-1.700 8-1V5.500c-3-.7-6-.5-8 1zM12 6.500V19',
  page: 'M8 4h8a1.500 1.500 0 0 1 1.500 1.500v5A1.500 1.500 0 0 1 16 12H8a1.500 1.500 0 0 1-1.500-1.500v-5A1.500 1.500 0 0 1 8 4zM6 16h12M6 20h12',
  house: 'M4 11.500L12 4.500l8 7M6.500 10v9h11v-9',
  tab: 'M7.500 4.500h9a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3h-9a3 3 0 0 1-3-3v-9a3 3 0 0 1 3-3z',
  plus: 'M12 5.500v13M5.500 12h13',
}
const Pale = ({ of }: { of: keyof typeof LINES }) => (
  <svg viewBox="0 0 24 24"><path d={LINES[of]} fill="none" stroke="currentColor" strokeWidth="1.800" strokeLinecap="round" strokeLinejoin="round" /></svg>
)
const Target = ({ of }: { of: SymbolName }) => <b className="home-guide-target"><ButtonSymbol name={of} /></b>
const Address = () => <i className="home-guide-address" />

const BARS: Record<FilmName, { where: string; edge: 'top' | 'bottom'; bar: ReactNode }> = {
  'iphone-lines': {
    where: '下の、左のほう', edge: 'bottom',
    bar: <div className="home-guide-bar is-floating"><span><Pale of="back" /></span><span className="is-long"><Target of="lines" /><Address /><Pale of="again" /></span><span><Pale of="tabs" /></span></div>,
  },
  'iphone-dots': {
    where: '下の、右はし', edge: 'bottom',
    bar: <div className="home-guide-bar is-floating"><span><Pale of="back" /></span><span className="is-long"><Pale of="page" /><Address /><Pale of="again" /></span><span><Target of="dots" /></span></div>,
  },
  'iphone-share': {
    where: '下の、まんなか', edge: 'bottom',
    bar: <div className="home-guide-bar is-tools"><Pale of="back" /><Pale of="next" /><Target of="share" /><Pale of="book" /><Pale of="tabs" /></div>,
  },
  'iphone-share-top': {
    where: '上の、右はし', edge: 'top',
    bar: <div className="home-guide-bar is-field"><span className="is-long"><Address /><Target of="share" /></span></div>,
  },
  'android-top': {
    where: '上の、右はし', edge: 'top',
    bar: <div className="home-guide-bar is-row"><Pale of="house" /><span className="is-long"><Address /></span><Pale of="tab" /><Target of="kebab" /></div>,
  },
  'android-bottom': {
    where: '下の、右はし', edge: 'bottom',
    bar: <div className="home-guide-bar is-row is-spread"><Pale of="house" /><Pale of="plus" /><Pale of="tab" /><Target of="kebab" /></div>,
  },
}

export default function HomeScreenBars({ phone, film, onChoose }: { phone: Phone; film: FilmName; onChoose: (film: FilmName) => void }) {
  return (
    <div className="home-guide-sheet home-guide-bars">
      <h3><Phrases text="いまの画面のボタンは、どれに近いですか" /></h3>
      <ul>
        {PHONE_FILMS[phone].map((name) => {
          const { where, edge, bar } = BARS[name]
          return (
            <li key={name}>
              <button type="button" className={`is-${edge}`} aria-current={name === film || undefined} onClick={() => onChoose(name)}>
                <strong>{where}</strong>
                <span aria-hidden="true">{bar}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
