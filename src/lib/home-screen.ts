// 「ホーム画面に追加する方法」（components/HomeScreenGuide.tsx）のための、いまの端末とブラウザの見分け。
// ・iPhone の Safari は、版によって、はじめに押すボタンがちがう。版は「Version/」の数で見る（「iPhone OS」の数は、iOS 26 から動かない）
// ・ボタンの場所そのもの（Safari の「タブ」の設定、Chrome の下のバー）は、どうやっても分からない。画面の「ボタンがちがうとき」で、本人に選んでもらう
// 調べたことは docs/home-screen-guide.md
import type { FilmName } from '../home-guide/types'

export type Phone = 'iphone' | 'android'

/** 先に、いつものブラウザ（Safari・Chrome）で開きなおすところ。app … 名前の分からないアプリの中、browser … ほかのブラウザ */
export type Away = 'line' | 'instagram' | 'facebook' | 'app' | 'browser'

export type HomeScreenDevice = {
  /** iPad は iphone に入れる。パソコンなどは null */
  phone: Phone | null
  ipad: boolean
  /** その端末の動画。「ボタンがちがうとき」では、この順に並べる。はじめのものが、いちばん多い形 */
  films: Record<Phone, FilmName[]>
  /** この端末で見せる動画 */
  film: FilmName | null
  away: Away | null
  /** ホーム画面のアイコンからひらいている */
  fromIcon: boolean
  /** ボタンの場所が、はじめの設定のままなら決まっているもの。動画の終わりに、本物のボタンのほうを矢印で指す */
  sure: boolean
}

/** ホーム画面のアイコンからひらいているか */
export const openedFromIcon = () =>
  (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia('(display-mode: standalone)').matches

/** アプリの中なら、その名前で見分ける。どちらの端末でも同じ */
const insideApp = (ua: string): Away | null =>
  /\bLine\//.test(ua) ? 'line' : /\bInstagram/.test(ua) ? 'instagram' : /FBAN|FBAV|FB_IAB/.test(ua) ? 'facebook' : /Barcelona|; wv\)/.test(ua) ? 'app' : null

type Found = Pick<HomeScreenDevice, 'phone' | 'film' | 'away' | 'sure'>

function appleDevice(ua: string, ipad: boolean, version: number): Found {
  const safari = version >= 27 ? 'iphone-lines' : version >= 26 ? 'iphone-dots' : 'iphone-share'
  const device = { phone: 'iphone', film: ipad ? 'iphone-share-top' : safari, sure: false } as const
  const app = insideApp(ua)
  if (app) return { ...device, away: app }
  if (/CriOS\//.test(ua)) return { ...device, film: 'iphone-share-top', away: null }
  // 本物の Safari は、この形で終わる。うしろに何か付いていたり、前に別の名前があれば、ほかのブラウザ
  if (!/FxiOS\/|EdgiOS\/|GSA\/|YJApp/.test(ua) && /Version\/[\d.]+( Mobile\/\w+)? Safari\/[\d.]+$/.test(ua)) return { ...device, away: null, sure: !ipad }
  return { ...device, away: /Safari\/|YJApp/.test(ua) ? 'browser' : 'app' }
}

const androidDevice = (ua: string): Found => ({
  phone: 'android', film: 'android-top', sure: false,
  // 本物の Chrome は、この形で終わる
  away: insideApp(ua) ?? (/\) Chrome\/[\d.]+ (Mobile )?Safari\/[\d.]+$/.test(ua) ? null : 'browser'),
})

export function homeScreenDevice(): HomeScreenDevice {
  const ua = navigator.userAgent, fromIcon = openedFromIcon()
  // iPad と、「デスクトップ用の表示」にした iPhone は、パソコン（Macintosh）と名のる。幅のせまいほうが iPhone
  const desktop = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1, apple = desktop || /iPhone|iPad|iPod/.test(ua)
  const ipad = apple && (/iPad/.test(ua) || (desktop && Math.min(window.screen.width, window.screen.height) >= 600))
  const version = Number(/Version\/(\d+)/.exec(ua)?.[1])
    // アプリの中などで版が書かれていないときは、その版から使えるようになった書き方で見分ける
    || (CSS.supports('background', 'revert-rule') ? 27 : CSS.supports('text-wrap', 'pretty') ? 26 : 18)
  const found: Found = apple ? appleDevice(ua, ipad, version) : /Android/.test(ua) ? androidDevice(ua) : { phone: null, film: null, away: null, sure: false }
  return {
    ...found, ipad, fromIcon,
    films: {
      // まんなかの共有ボタンのあとの画面は、iOS 26 から変わった。版の分かる人には、合うほうだけを見せる
      iphone: ['iphone-lines', 'iphone-dots', ...(apple ? [version >= 26 ? 'iphone-share-26' : 'iphone-share'] as const : ['iphone-share-26', 'iphone-share'] as const), 'iphone-share-top'],
      android: ['android-top', 'android-bottom'],
    },
    ...(fromIcon ? { away: null, sure: false } : {}),
  }
}
