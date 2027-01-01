// 「ホーム画面に追加する方法」の言葉。動画・字幕・動画が届かないときの文章が、同じものを使う。
// ボタンの名前と場所は、iOS や Chrome の版で変わる。変わったときに直すのは、ここと film.ts（調べたことは docs/home-screen-guide.md）。
import type { SymbolName } from './symbols'
import type { FilmName } from './types'

/** ふつうの文字 / 画面に出ている名前のとおりのボタン / 絵だけのボタン */
export type Word = string | { press: string } | { symbol: SymbolName }

export type Step = {
  kind: 'title' | 'press' | 'done'
  say: Word[]
  /** 小さく添える、ひとこと */
  note?: Word[]
}

const press = (name: string): Word => ({ press: name })
const symbol = (name: SymbolName): Word => ({ symbol: name })

const title = (where = ''): Step => ({
  kind: 'title',
  say: ['「めぐる」を、ホーム画面に'],
  note: [`${where}このページを開いたまま進めます`],
})

// iPhone の、はじめのボタンを押したあと
const SHARE: Step = { kind: 'press', say: [press('共有'), 'を押します'] }
const MORE: Step = { kind: 'press', say: ['右の', press('表示を増やす'), 'を押します'], note: [press('ホーム画面に追加'), 'が見えていたら、次へ'] }
const ADD_ROW: Step = { kind: 'press', say: [press('ホーム画面に追加'), 'を押します'], note: ['見えないときは、画面を上へ動かします'] }
const ADD_ROW_SCROLL: Step = { kind: 'press', say: ['画面を上へ動かして、', press('ホーム画面に追加'), 'を押します'], note: ['見えないときは、', press('表示を増やす'), 'を押します'] }
const ADD: Step = { kind: 'press', say: ['右上の', press('追加'), 'を押します'], note: ['名前などは、そのままで大丈夫です'] }
/** 緑のスイッチがあるのは、iOS 26 から */
const ADD_SWITCH: Step = { ...ADD, note: ['名前も緑のスイッチも、そのままで大丈夫です'] }

const DONE: Word[] = ['できました！次からは、ここを押すだけ']
const IPHONE_DONE: Step = { kind: 'done', say: DONE, note: ['最初だけ、ログイン画面が出ることがあります'] }

// Android（Chrome）の、メニューを開いたあと
const ANDROID_REST: Step[] = [
  { kind: 'press', say: ['メニューを上へ動かして、', press('ホーム画面に追加'), 'を押します'] },
  { kind: 'press', say: [press('インストール'), 'を押します'] },
  // Chrome は、押したあとも、もとのページのまま
  { kind: 'press', say: ['もう一度', press('インストール'), 'を押します'], note: ['少し待って、ホーム画面にもどります'] },
  { kind: 'done', say: DONE, note: ['見えないときは、アプリの一覧にあります'] },
]

export const STEPS: Record<FilmName, Step[]> = {
  'iphone-lines': [
    title('Safariで、'),
    { kind: 'press', say: ['画面の下の', symbol('lines'), 'を押します'], note: ['音が鳴っているときは', symbol('speaker-lines'), 'の形です'] },
    SHARE, MORE, ADD_ROW, ADD_SWITCH, IPHONE_DONE,
  ],
  'iphone-dots': [
    title('Safariで、'),
    { kind: 'press', say: ['画面の右下の', symbol('dots'), 'を押します'] },
    SHARE, { ...MORE, note: [press('その他'), 'と出ていることもあります'] }, ADD_ROW, ADD_SWITCH, IPHONE_DONE,
  ],
  'iphone-share': [
    title('Safariで、'),
    { kind: 'press', say: ['画面の下の、まんなかの', symbol('share'), 'を押します'] },
    ADD_ROW_SCROLL, ADD, IPHONE_DONE,
  ],
  'iphone-share-top': [
    title(),
    { kind: 'press', say: ['画面の右上の', symbol('share'), 'を押します'] },
    ADD_ROW_SCROLL, ADD, IPHONE_DONE,
  ],
  'android-top': [
    title('Chromeで、'),
    { kind: 'press', say: ['画面の右上の', symbol('kebab'), 'を押します'] },
    ...ANDROID_REST,
  ],
  'android-bottom': [
    title('Chromeで、'),
    { kind: 'press', say: ['画面の右下の', symbol('kebab'), 'を押します'] },
    ...ANDROID_REST,
  ],
}

/** 読み上げや、文章だけで見せるときの 1 行 */
const SYMBOL_WORDS: Record<SymbolName, string> = {
  lines: '三本線のボタン', 'speaker-lines': 'スピーカーと二本線', dots: '横に点が三つのボタン', kebab: '縦に点が三つのボタン',
  share: '四角から上向きの矢印が出たボタン', 'plus-box': '四角にプラス', down: '下向きの山形', install: '画面に下向きの矢印',
}
export const plain = (words: Word[]) => words.map((word) => (typeof word === 'string' ? word : 'press' in word ? `「${word.press}」` : `「${SYMBOL_WORDS[word.symbol]}」`)).join('')
