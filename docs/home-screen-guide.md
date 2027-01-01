# ホーム画面に追加する方法（動画の案内）

「めぐる」をスマートフォンのホーム画面に置くやり方を、30 秒ほどの動画で見せる画面です。

## どこから見られるか

| 場所 | 出すもの |
| --- | --- |
| 設定 →「ホーム画面に追加」 | 「iPhoneのやり方」「Androidのやり方」。いま使っている端末のほうを先に出します |
| iPhone ではじめてひらいたときのお願い | 「やり方を動画で見る」（[notifications.md](notifications.md)） |
| 設定 →「通知」（iPhone の Safari で見ているとき） | 「やり方を動画で見る」 |

## 見ている人ができること

- ひらくと、すぐに始まります。音はありません。見ているあいだは、すみかの曲を止め、うしろの画面の動きも休ませます。
- 下の点や「‹」「›」で、その手順へ飛びます。右下のボタンで、止める・続ける・もう一度見る。
- 右上で、iPhone と Android を切りかえます。
- 「✕」でも、端末の「戻る」でも、この画面だけが閉じて、ひらく前の画面にもどります。
- 「演出・アニメーション」をオフにしている人には、動かさずに、手順ごとの絵を「次へ」で見せます。
- 動画が 5 秒たっても届かないときは、同じ手順を文章で見せます。
- 動画の中のエコーは、見ている人のエコーです。

## どの動画を見せるか

はじめに押すボタンがちがうので、動画は 6 本あります。

| 動画 | はじめに押すところ | はじめに見せる相手 |
| --- | --- | --- |
| `iphone-lines` | 下の、左のほうの「≡」 | iOS 27 の Safari |
| `iphone-dots` | 右下の「•••」 | iOS 26 の Safari |
| `iphone-share` | 下のまんなかの、四角から矢印が出たボタン | iOS 18 までの Safari |
| `iphone-share-top` | 右上の、同じボタン | iPhone の Chrome、iPad |
| `android-top` | 右上の「⋮」 | Android の Chrome |
| `android-bottom` | 右下の「⋮」 | （自分で選んだときだけ） |

- Safari の版は、ブラウザの名のりの `Version/` の数で見分けます。「iPhone OS」の数は iOS 26 から動かないので、使いません。
- **ボタンの場所は、サイトからは分かりません。** iPhone では、本人が 設定 → アプリ → Safari →「タブ」で「コンパクト」「下」「上」を選べます。Android の Chrome も、「⋮」が下に移った人と、上のままの人がいます。そのために「ボタンがちがうとき」があり、バーの絵を見くらべて選んでもらいます。
- 見ている端末で、ボタンの場所がはっきりしているとき（iPhone の Safari か、自分で選んだとき）だけ、終わりに、画面のはしの小さな矢印で本物のボタンを指します。

LINE や Instagram などのアプリの中と、ほかのブラウザ（Samsung・Firefox など）からは、同じやり方では追加できません。そのときは、動画の前に、Safari か Chrome で開きなおすやり方を見せます。名前の分からないアプリでは、アドレスをコピーするボタンを出します。

## 追加したあとのこと

- どのページから追加しても、名前は「めぐる」、ひらくのはトップページです。会員の見るページの `<head>` に、`manifest.webmanifest`・`apple-touch-icon.png`・`apple-mobile-web-app-title` の 3 行が要ります（ページを足すときも）。
- iPhone：Safari のログインは、追加したときに一度だけアイコンへ写ります（iOS 17.2 から）。写らないこともあるので、「最初だけ、ログイン画面が出ることがあります」と伝えます。そのあとは、Safari とアイコンは別々です。学習の記録はアカウントにあるので、なくなりません。
- Android：追加しても、Chrome はもとのページのままです。それで、「少し待って、ホーム画面にもどります」と伝えます。アイコンからは、Chrome と同じログインのままひらきます。通知の許可だけは、もう一度たずねる作りになっています（Android 13 から）。前にオンにしていた人には、サイトがもう一度お願いします（`src/lib/notify.ts`）。

## ファイル

| 役割 | 場所 |
| --- | --- |
| 言葉（手順・ボタンの名前） | `src/home-guide/steps.ts`（動画の前に見せるものは `away.ts`） |
| 動画（時刻を渡すと 1 枚描く） | `src/home-guide/film.ts` と、同じ場所のファイル |
| 時計と字幕・読みこみ | `src/home-guide/screen.ts`・`load.ts` |
| 見せる画面 | `src/components/HomeScreenGuide.tsx`（「ボタンがちがうとき」は `HomeScreenBars.tsx`） |
| 端末とブラウザの見分け | `src/lib/home-screen.ts` |
| 「戻る」で閉じるしくみ | `src/hooks/use-home-guide.ts` |
| 背景の絵と文字の形 | `public/meguru/home-guide/` |
| mp4 の書き出し・直し方 | `tools/home-guide/`（[README](../tools/home-guide/README.md)） |

動画は、この画面をひらいたときにだけ読みこむ別のファイル（`meguru/home-film-<番号>.js`）です（`vite.config.ts` の `separateFiles()`）。描くのに時間がかかる端末では、絵を少しあらくして、なめらかに動くほうをとります（`screen.ts`）。

## まだ確かめていないこと

- 本物の iPhone と Android では、まだ試していません。ボタンの名前と並びは、Apple と Google の案内、Chrome の公開されているプログラム、画面の写真と録画から調べたものです（2027 年 1 月 1 日。iOS 27.3・Chrome 159）。
- Android で「⋮」が下にある人が、どれくらいいるかは分かっていません。

調べたもと：

- iPhone（iOS 27）：Apple の案内 https://support.apple.com/ja-jp/guide/iphone/iphea86e5236/27/ios/27
- iPhone（iOS 26）：ソフトバンクの案内 https://www.softbank.jp/support/faq/view/12288
- Android：Google の案内 https://support.google.com/chrome/answer/9658361?hl=ja&co=GENIE.Platform%3DAndroid
- iPhone のアイコンへ写るログイン：https://webkit.org/blog/14787/webkit-features-in-safari-17-2/
