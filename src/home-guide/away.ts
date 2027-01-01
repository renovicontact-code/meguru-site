// LINE などの中や、ほかのブラウザでひらいているときに、動画より先に見せる言葉。
// 追加できるのは、iPhone・iPad なら Safari（と Chrome）、Android なら Chrome。アプリの中のボタンの名前は、版でよく変わる（docs/home-screen-guide.md）
import type { Away, Phone } from '../lib/home-screen'
import type { Word } from './steps'

export type AwayWords = {
  title: string
  steps: Word[][]
  notes: string[]
  /** このページのアドレスをコピーするボタンを出す */
  copy: boolean
}

const KEBAB: Word = { symbol: 'kebab' }
const DOTS: Word = { symbol: 'dots' }

const OTHER_WAY = 'メニューの「ブラウザで開く」でも大丈夫です'
const LOGIN = 'はじめに、ログイン画面が出ることがあります'

/** アプリの中：その中のメニューから、いつものブラウザへ出る */
const leave = (app: string, browser: string, menu: Word[], open: string): AwayWords => ({
  title: `${app}の中では、追加できません`,
  steps: [
    menu,
    [{ press: open }, 'を押します'],
    [`${browser}で開いたら、もう一度この動画を見ます`],
  ],
  notes: ['ボタンの名前は、少しちがうことがあります', LOGIN],
  copy: false,
})

/** 出口が分からないアプリと、ほかのブラウザ：アドレスをコピーして、いつものブラウザに貼りつける */
const carry = (title: string, browser: string, ...notes: string[]): AwayWords => ({
  title,
  steps: [
    ['下のボタンで、アドレスをコピーします'],
    [`${browser}を開いて、アドレスの欄に貼りつけます`],
    ['開いたら、もう一度この動画を見ます'],
  ],
  notes: [...notes, LOGIN],
  copy: true,
})

export const AWAY: Record<Phone, Record<Away, AwayWords>> = {
  iphone: {
    line: leave('LINE', 'Safari', ['右下の', KEBAB, 'を押します'], 'ブラウザで開く'),
    instagram: leave('Instagram', 'Safari', ['右上の', DOTS, 'を押します'], '外部ブラウザーで開く'),
    facebook: leave('Facebook', 'Safari', ['右上の', DOTS, 'を押します'], '外部ブラウザーで開く'),
    app: carry('アプリの中では、追加できません', 'Safari', OTHER_WAY),
    browser: carry('先に、Safariで開きます', 'Safari'),
  },
  android: {
    line: leave('LINE', 'Chrome', ['右下か右上の', KEBAB, 'を押します'], 'デフォルトのブラウザで開く'),
    instagram: leave('Instagram', 'Chrome', ['右上の点のマークを押します'], '外部ブラウザーで開く'),
    facebook: carry('Facebookの中では、追加できません', 'Chrome'),
    app: carry('アプリの中では、追加できません', 'Chrome', OTHER_WAY),
    browser: carry('先に、Chromeで開きます', 'Chrome'),
  },
}
