import type { ReactNode } from 'react'
import { CircleHelp } from 'lucide-react'
import type { Word } from '../home-guide/steps'
import type { SymbolName } from '../home-guide/symbols'
import type { FilmName } from '../home-guide/types'
import type { Phone } from '../lib/home-screen'
import { ButtonSymbol, Phrases, Words } from './HomeScreenWords'

// 「ボタンがちがうとき」：ブラウザのバーの、ありうる形を、ほぼ実物の大きさで並べる。押すボタンだけを濃くする。
// 並び・場所・大きさは本物のとおりに、絵は自分たちで描く（調べたことは docs/home-screen-guide.md）

const Pale = ({ of }: { of: SymbolName }) => <ButtonSymbol name={of} weight={1.8} />
const Target = ({ of }: { of: SymbolName }) => <b className="home-guide-target"><ButtonSymbol name={of} /></b>
const Address = () => <i className="home-guide-address" />

const TOOLS = <div className="home-guide-bar is-tools"><Pale of="back" /><Pale of="forward" /><Target of="share" /><Pale of="books" /><Pale of="tabs" /></div>
/** version … 同じ形が 2 つ並ぶときだけ、見分けるために添える */
const BARS: Record<FilmName, { where: string; version?: string; more?: ReactNode; edge: 'top' | 'bottom'; bar: ReactNode }> = {
  'iphone-lines': {
    where: '下の、左のほう', edge: 'bottom', more: <>音が鳴ると<ButtonSymbol name="speaker-lines" /></>,
    bar: <div className="home-guide-bar is-floating"><span><Pale of="back" /></span><span className="is-long"><Target of="lines" /><Address /><Pale of="reload" /></span><span><Pale of="tabs" /></span></div>,
  },
  'iphone-dots': {
    where: '下の、右はし', edge: 'bottom',
    bar: <div className="home-guide-bar is-floating"><span><Pale of="back" /></span><span className="is-long"><Pale of="page" /><Address /><Pale of="reload" /></span><span><Target of="dots" /></span></div>,
  },
  'iphone-share-26': { where: '下の、まんなか', version: 'iOS 26・27', edge: 'bottom', bar: TOOLS },
  'iphone-share': { where: '下の、まんなか', version: 'iOS 18まで', edge: 'bottom', bar: TOOLS },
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

type Props = { films: FilmName[]; film: FilmName; onChoose: (film: FilmName) => void; onHelp: () => void }

export function HomeScreenBars({ films, film, onChoose, onHelp }: Props) {
  const both = films.includes('iphone-share-26') && films.includes('iphone-share')
  return (
    <div className="home-guide-sheet home-guide-bars">
      <h3><Phrases text="画面の下や上のボタンに、いちばん近い絵を押してください" /></h3>
      <ul>
        {films.map((name) => {
          const { where, version, more, edge, bar } = BARS[name]
          return (
            <li key={name}>
              <button type="button" className={`is-${edge}`} aria-current={name === film || undefined} onClick={() => onChoose(name)}>
                <strong><span>{where}{both && version && `（${version}）`}</span>{more && <small>{more}</small>}</strong>
                <span aria-hidden="true">{bar}</span>
              </button>
            </li>
          )
        })}
      </ul>
      <button type="button" className="home-guide-button" onClick={onHelp}><CircleHelp />うまくいかないとき</button>
    </div>
  )
}

const HELP: Record<Phone, Word[][]> = {
  iphone: [
    [{ press: 'ホーム画面に追加' }, 'がないときは、一覧のいちばん下の', { press: 'アクションを編集' }, 'から出せます'],
    ['プライベートのタブでは、出ないことがあります。ふつうのタブで開きます'],
    ['アイコンが見えないときは、ホーム画面を左右に動かします。となりのページにあります'],
  ],
  android: [
    [{ press: 'ホーム画面に追加' }, 'がないときは、シークレットのタブかもしれません。ふつうのタブで開きます'],
    ['「すでにインストール…」と出たら、もう入っています'],
    ['アイコンが見えないときは、ホーム画面を下から上へなぞります。アプリの一覧が出ます'],
  ],
}

export function HomeScreenHelp({ phone }: { phone: Phone }) {
  return (
    <div className="home-guide-sheet">
      <div className="home-guide-plain is-help">
        <h3>うまくいかないとき</h3>
        <ul>
          {HELP[phone].map((words, index) => <li key={index} className="home-guide-say"><Words words={words} /></li>)}
          <li className="home-guide-say"><Phrases text="それでも分からないときは、サロンで聞いてください" /></li>
        </ul>
      </div>
    </div>
  )
}
