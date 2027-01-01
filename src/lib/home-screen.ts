// 「ホーム画面に追加する方法」（components/HomeScreenGuide.tsx）のための、いまの端末とブラウザの見分け。
// ・iPhone の Safari は、版によって、はじめに押すボタンがちがう。版は「Version/」の数で見る（「iPhone OS」の数は、iOS 26 から動かない）
// ・ボタンの場所そのもの（Safari の「タブ」の設定、Chrome の下のバー）は、どうやっても分からない。画面の「ボタンがちがうとき」で、本人に選んでもらう
// 調べたことは docs/home-screen-guide.md
import type { FilmName } from '../home-guide/types'

export type Phone = 'iphone' | 'android'

/** その端末の動画。「ボタンがちがうとき」では、この順に並べる。はじめのものが、いちばん多い形 */
export const PHONE_FILMS: Record<Phone, FilmName[]> = {
  iphone: ['iphone-lines', 'iphone-dots', 'iphone-share', 'iphone-share-top'],
  android: ['android-top', 'android-bottom'],
}

/** 先に、いつものブラウザ（Safari・Chrome）で開きなおすところ。app … 名前の分からないアプリの中、browser … ほかのブラウザ */
export type Away = 'line' | 'instagram' | 'facebook' | 'app' | 'browser'

export type HomeScreenDevice = {
  /** iPad は iphone に入れる。パソコンなどは null */
  phone: Phone | null
  /** この端末で見せる動画 */
  film: FilmName | null
  away: Away | null
  /** ボタンの場所が、はじめの設定のままなら決まっているもの。動画の終わりに、本物のボタンのほうを矢印で指す */
  sure: boolean
}

/** ホーム画面のアイコンからひらいているか */
export const openedFromIcon = () =>
  (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia('(display-mode: standalone)').matches

function appleDevice(ua: string): HomeScreenDevice {
  const version = Number(/Version\/(\d+)/.exec(ua)?.[1])
    // アプリの中などで版が書かれていないときは、その版から使えるようになった書き方で見分ける
    || (CSS.supports('background', 'revert-rule') ? 27 : CSS.supports('text-wrap', 'pretty') ? 26 : 18)
  const safari = version >= 27 ? 'iphone-lines' : version >= 26 ? 'iphone-dots' : 'iphone-share'
  const ipad = !/iPhone|iPod/.test(ua)
  const device = { phone: 'iphone', film: ipad ? 'iphone-share-top' : safari, sure: false } as const
  if (/\bLine\//.test(ua)) return { ...device, away: 'line' }
  if (/Instagram/.test(ua)) return { ...device, away: 'instagram' }
  if (/FBAN|FBAV|FB_IAB/.test(ua)) return { ...device, away: 'facebook' }
  if (/CriOS\//.test(ua)) return { ...device, film: 'iphone-share-top', away: null }
  if (/FxiOS\/|EdgiOS\/|GSA\/|YJApp/.test(ua)) return { ...device, away: 'browser' }
  if (/Barcelona/.test(ua) || (!/Version\//.test(ua) && !/Safari\//.test(ua))) return { ...device, away: 'app' }
  return { ...device, away: null, sure: !ipad }
}

function androidDevice(ua: string): HomeScreenDevice {
  const device = { phone: 'android', film: 'android-top', sure: false } as const
  if (/\bLine\//.test(ua)) return { ...device, away: 'line' }
  if (/\bInstagram/.test(ua)) return { ...device, away: 'instagram' }
  if (/FBAN|FBAV|FB_IAB/.test(ua)) return { ...device, away: 'facebook' }
  if (/Barcelona|; wv\)/.test(ua)) return { ...device, away: 'app' }
  if (/SamsungBrowser\/|EdgA\/|Firefox\/|OPR\//.test(ua)) return { ...device, away: 'browser' }
  return { ...device, away: null }
}

export function homeScreenDevice(): HomeScreenDevice {
  const ua = navigator.userAgent
  // iPad は、パソコン（Macintosh）と名のる
  const apple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
  const device = apple ? appleDevice(ua) : /Android/.test(ua) ? androidDevice(ua) : { phone: null, film: null, away: null, sure: false }
  return openedFromIcon() ? { ...device, away: null, sure: false } : device
}
