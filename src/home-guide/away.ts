// LINE などの中や、ほかのブラウザでひらいているときに、動画より先に見せる言葉。
// 追加できるのは、iPhone・iPad なら Safari（と Chrome）、Android なら Chrome。アプリの中のボタンの名前は、版でよく変わる（docs/home-screen-guide.md）
import type { Away, Phone } from '../lib/home-screen'
import type { Word } from './steps'

export type AwayWords = {
  /** いま中にいるアプリ。ほかのブラウザなら、ない */
  app?: string
  title: string
  steps: Word[][]
  notes: string[]
  /** このページのアドレスをコピーするボタンを出す */
  copy: boolean
  /** ここへもどるボタンの、2 行の名前 */
  back: [string, string]
}

const KEBAB: Word = { symbol: 'kebab' }
const DOTS: Word = { symbol: 'dots' }
const BROWSER: Record<Phone, string> = { iphone: 'Safari', android: 'Chrome' }
/** アドレスの欄を長く押したときに出る、貼りつけのボタン。iPhone では、そのままページが開く */
const PASTE: Record<Phone, Word[]> = {
  iphone: [{ press: 'ペーストして開く' }, 'を押すと、'],
  android: [{ press: '貼り付け' }, 'を押して開くと、'],
}

// アドレスには印が付いていて（hooks/use-home-guide.ts）、開きなおしたブラウザでは、この画面がひとりでに出る
const FOUND = 'やり方の動画が出ます'
const LOGIN = '先に、ログイン画面が出ることもあります'
/** アプリによっては、印の付いていないアドレスで開きなおす */
const MISSED = '動画が出ないときは、右上の歯車から、「ホーム画面に追加」を押します'

const named = (app: string): Pick<AwayWords, 'app' | 'title' | 'back'> => ({ app, title: `${app}の中では、追加できません`, back: [`${app}から`, '出る方法'] })

/** アプリの中：その中のメニューから、いつものブラウザへ出る */
const leave = (app: string, phone: Phone, menu: Word[], open: string): AwayWords => ({
  ...named(app),
  steps: [
    menu,
    [{ press: open }, 'を押します'],
    [`${BROWSER[phone]}で開くと、${FOUND}`],
  ],
  notes: ['ボタンの名前は、少しちがうことがあります', LOGIN, MISSED],
  copy: false,
})

/** 出口が分からないアプリと、ほかのブラウザ：アドレスをコピーして、いつものブラウザに貼りつける */
const carry = (phone: Phone, app?: string): AwayWords => ({
  ...(app ? named(app) : { title: `先に、${BROWSER[phone]}で開きます`, back: [`${BROWSER[phone]}で`, '開く方法'] }),
  steps: [
    ['下のボタンで、アドレスをコピーします'],
    [`${BROWSER[phone]}を開いて、アドレスの欄を長く押します`],
    [...PASTE[phone], FOUND],
  ],
  notes: [...(app ? ['メニューに「ブラウザで開く」があれば、それでも大丈夫です'] : []), LOGIN],
  copy: true,
})

export const AWAY: Record<Phone, Record<Away, AwayWords>> = {
  iphone: {
    line: leave('LINE', 'iphone', ['右下の', KEBAB, 'を押します'], 'ブラウザで開く'),
    instagram: leave('Instagram', 'iphone', ['右上の', DOTS, 'を押します'], '外部ブラウザーで開く'),
    facebook: leave('Facebook', 'iphone', ['右上の', DOTS, 'を押します'], '外部ブラウザーで開く'),
    app: carry('iphone', 'アプリ'),
    browser: carry('iphone'),
  },
  android: {
    line: leave('LINE', 'android', ['右下か右上の', KEBAB, 'を押します'], 'デフォルトのブラウザで開く'),
    instagram: leave('Instagram', 'android', ['右上の点のマークを押します'], '外部ブラウザーで開く'),
    facebook: carry('android', 'Facebook'),
    app: carry('android', 'アプリ'),
    browser: carry('android'),
  },
}
