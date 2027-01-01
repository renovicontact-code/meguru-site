// 「ホーム画面に追加する方法」の言葉。動画・字幕・動画が届かないときの文章が、同じものを使う。
// ボタンの名前と場所は、iOS や Chrome の版で変わる。変わったときに直すのは、ここと、画面の絵の iphone.ts・android.ts（調べたことは docs/home-screen-guide.md）。
import type { SymbolName } from './symbols'
import type { FilmName } from './types'

/** ふつうの文字 / 画面に出ている名前のとおりのボタン / 絵だけのボタン */
export type Word = string | { press: string } | { symbol: SymbolName }

export type Step = {
  /** title … はじまり。press … 1 つ押す。done … アイコンができた。open … そのアイコンを押す。self … こんどは自分で */
  kind: 'title' | 'press' | 'done' | 'open' | 'self'
  say: Word[]
  /** 小さく添える、ひとこと */
  note?: Word[]
  /** 押す前に、下から上へなぞる */
  push?: boolean
  /** 手順の一覧に書くときの、短い形。なければ、「を押します」だけをとる。done では、絵がなくても分かる言い方 */
  brief?: Word[]
}

/** 動画を見ている人。here … その端末のブラウザで「めぐる」を開いている。away … LINE などの中（app は、その名前）。elsewhere … そのほか（ほかの端末・アイコンから開いたとき・mp4） */
export type Viewer = { place: 'here' | 'away' | 'elsewhere'; app?: string; ipad?: boolean }

const press = (name: string): Word => ({ press: name })
const symbol = (name: SymbolName): Word => ({ symbol: name })

// iPhone の、はじめのボタンを押したあと
const SHARE: Step = { kind: 'press', say: [press('共有'), 'を押します'] }
const MORE: Step = { kind: 'press', say: ['右の', press('表示を増やす'), 'を押します'], note: [press('ホーム画面に追加'), 'があれば、それを押します'] }
const ADD_ROW: Step = { kind: 'press', say: [press('ホーム画面に追加'), 'を押します'], note: ['ないときは、指で、下から上へなぞります'] }
const ADD_ROW_PUSH: Step = { kind: 'press', push: true, say: ['指で、下から上へなぞって、', press('ホーム画面に追加'), 'を押します'], brief: ['なぞって、', press('ホーム画面に追加')], note: ['ないときは、もう少し上へなぞります'] }
const ADD: Step = { kind: 'press', say: ['右上の', press('追加'), 'を押します'], note: ['ほかは、何もしなくて大丈夫です'] }
const DONE: Step = { kind: 'done', say: ['できました！「めぐる」は、ここです'], note: ['ないときは、となりのページにあります'], brief: ['できました！ホーム画面に「めぐる」があります'] }

const OPEN: Step = { kind: 'open', say: ['次からは、ここを押すだけ'], note: ['最初だけ、ログイン画面が出ることがあります'] }

// Android（Chrome）の、メニューを開いたあと。「インストール」を 2 回押しても、Chrome は、もとのページのまま
const ANDROID_REST: Step[] = [
  { ...ADD_ROW_PUSH, note: ['または、', press('インストールして…'), 'です'] },
  { kind: 'press', say: [press('インストール'), 'を押します'] },
  { kind: 'press', say: ['もう一度', press('インストール'), 'を押します'] },
  { kind: 'press', say: ['少し待って、下の', symbol('circle'), 'を押します'], note: [symbol('circle'), 'がないときは、画面の下のはしから、上へなぞります'] },
  { ...DONE, note: ['ないときは、後ろのページか、アプリの一覧に'] },
  { ...OPEN, note: undefined },
]

/** 動画ごとの、使うブラウザと、iOS の版と、はじめのボタンから「できました」までの手順 */
const FILMS: Record<FilmName, { browser: string; version?: string; first: Word[]; note?: Word[]; rest: Step[] }> = {
  'iphone-lines': {
    browser: 'Safari', version: 'iOS 27', first: ['画面の下の', symbol('lines'), 'を押します'],
    rest: [SHARE, MORE, ADD_ROW, ADD, DONE, OPEN],
  },
  'iphone-dots': {
    browser: 'Safari', version: 'iOS 26', first: ['画面の右下の', symbol('dots'), 'を押します'],
    rest: [SHARE, { ...MORE, note: ['下の段の', press('その他'), 'のことも。ないときは、下から上へなぞります'] }, ADD_ROW, ADD, DONE, OPEN],
  },
  'iphone-share-26': {
    browser: 'Safari', version: 'iOS 26・27', first: ['画面の下の、まんなかの', symbol('share'), 'を押します'],
    rest: [MORE, ADD_ROW, ADD, DONE, OPEN],
  },
  'iphone-share': {
    browser: 'Safari', version: 'iOS 18まで', first: ['画面の下の、まんなかの', symbol('share'), 'を押します'],
    rest: [ADD_ROW_PUSH, ADD, DONE, OPEN],
  },
  'iphone-share-top': {
    browser: 'Chrome', version: 'iPhone', first: ['画面の右上の', symbol('share'), 'を押します'], note: ['ないときは、右下か、', symbol('dots'), 'の中の', press('共有'), 'です'],
    rest: [{ ...ADD_ROW_PUSH, note: ['ないときは、', press('表示を増やす'), 'を押します'] }, ADD, DONE, OPEN],
  },
  'android-top': { browser: 'Chrome', first: ['画面の右上の', symbol('kebab'), 'を押します'], note: ['右上にないときは、右下にあります'], rest: ANDROID_REST },
  'android-bottom': { browser: 'Chrome', first: ['画面の右下の', symbol('kebab'), 'を押します'], note: ['右下にないときは、右上にあります'], rest: ANDROID_REST },
}

/** 1 本の言葉。数と順番は、だれが見ても同じ */
export const stepsOf = (name: FilmName, { place, app, ipad }: Viewer = { place: 'here' }): Step[] => {
  const { version, first, note, rest } = FILMS[name], browser = ipad ? 'Safari' : FILMS[name].browser
  // app がないのは、ほかのブラウザ
  const outside = app ? `${app}の中では、追加できません` : `この動画は、${browser}のやり方です`
  return [
    {
      kind: 'title', say: ['「めぐる」を、ホーム画面に置くやり方'],
      note: place === 'here' ? ['まず見本を見て、そのあと自分で押します']
        : place === 'away' ? [`${outside}。先に、${browser}で開きます`]
          : [`${browser}で「めぐる」を開いてから、始めます${version && !ipad ? `（${version}）` : ''}`],
    },
    { kind: 'press', say: first, note: ipad ? ['3つ並んだうちの、左はしです'] : note },
    ...rest,
    place === 'here' ? { kind: 'self', say: ['こんどは、ご自分で。', ...first], note: note && !ipad ? note : ['ないときは、上の「ボタンがちがうとき」へ'] }
      : place === 'away' ? { kind: 'self', say: [`先に、${browser}で開きます`], note: [outside] }
        : { kind: 'self', say: ['こんどは、ご自分で。', `${browser}で「めぐる」を開きます`], note: ['開いたら、', ...first] },
  ]
}

/** ほんとうに追加できたとき（Chrome だけが知らせてくれる）。アイコンは、うしろのホーム画面にある */
export const ADDED: { title: Word[]; steps: Step[] } = {
  title: ['追加できました！'],
  steps: [
    { kind: 'press', say: ['下の', symbol('circle'), 'を押して、ホーム画面にもどります'], note: ['ないときは、画面の下のはしから、上へなぞります'] },
    { kind: 'press', say: ['「めぐる」をさがして、押します'], note: ['まだないときは、少し待ってください。後ろのページや、アプリの一覧にあることもあります'] },
  ],
}

/** 押すところだけの一覧。自分で押すあいだ、見ながら進める */
export const briefOf = (steps: Step[]) => steps.filter(({ kind }) => kind === 'press').map(({ say, brief }) => brief ?? say.slice(0, -1))

/** 読み上げや、文章だけで見せるときの 1 行 */
const SYMBOL_WORDS: Partial<Record<SymbolName, string>> = {
  lines: '三本線のボタン', 'speaker-lines': 'スピーカーと二本線のボタン', dots: '横に点が三つのボタン', kebab: '縦に点が三つのボタン',
  share: '四角から上向きの矢印が出たボタン', circle: '丸いボタン',
}
export const plain = (words: Word[]) => words.map((word) => (typeof word === 'string' ? word : 'press' in word ? `「${word.press}」` : `「${SYMBOL_WORDS[word.symbol]}」`)).join('')
