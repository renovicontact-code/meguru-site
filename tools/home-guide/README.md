# 「ホーム画面に追加する方法」の動画の道具

動画は、サイトの中では、その場で描いています（`src/home-guide/`）。ここにあるのは、そのまわりの道具です。
しくみと、どの端末にどの動画を見せるかは [docs/home-screen-guide.md](../../docs/home-screen-guide.md)。

## iOS や Chrome が変わって、ボタンがちがうようになったら

1. 新しいボタンの**名前・場所・順番**を、本物の画面か、Apple・Google の案内で確かめる。
2. 言葉を直す：`src/home-guide/steps.ts`。動画・字幕・文章だけの案内が、みな同じものを使っている。
3. 絵を直す：`src/home-guide/` の `iphone.ts`・`android.ts`。手順の数と順番は、`steps.ts` と同じにする。ボタンの印は `symbols.ts`。
4. 使う字が変わったら、文字の形を作りなおして（下の表の `font.py`）、`src/home-guide/load.ts` の `?v=` を 1 つ上げる。
5. `npm run dev` でサイトをひらき、設定 →「ホーム画面に追加」で見る。小さい画面（320 × 480）、よくある Android（360 × 640）、横向き（734 × 343）でも、字幕と、終わりの手順の一覧が切れないか、「ホーム画面に追加」と「を押します」が 1 行に入るか確かめる。
6. `docs/home-screen-guide.md` の表を直し、mp4 を配っているときは書き出しなおす。

**はじめに押すボタンそのものが新しくなったとき**は、動画を 1 本ふやす。名前を足すところは、`src/home-guide/types.ts`（`FilmName`）・`steps.ts`・動画・`src/lib/home-screen.ts`（端末の見分けと、動画の並び）・`src/components/HomeScreenBars.tsx`（「ボタンがちがうとき」の絵）・`export.mjs`（`FILMS`）。

## mp4 に書き出す

LINE などで会員に送るときに使います。**mp4 は、サイト（`public/`）にもリポジトリにも入れません。**

いちばん確かなのは、mp4 ではなく、サイトのリンクを送ることです。うしろに `?guide=home&openExternalBrowser=1` を付けると、LINE の中ではなく、いつものブラウザで開いて、**その人の端末に合う動画が、ひとりでに出ます**（ログインのあとで）。mp4 は、相手の端末が分かっているときに使います。

| 送る相手 | ファイル | 動画の名前 |
| --- | --- | --- |
| iPhone の Safari、iOS 27 | `meguru-home-iphone-ios27.mp4` | `iphone-lines` |
| iPhone の Safari、iOS 26 | `meguru-home-iphone-ios26.mp4` | `iphone-dots` |
| iPhone の Safari、iOS 26 か 27 で、四角から矢印が出たボタンが下のまんなかにある人 | `meguru-home-iphone-share-ios26.mp4` | `iphone-share-26` |
| iPhone の Safari、iOS 18 まで | `meguru-home-iphone-share.mp4` | `iphone-share` |
| iPhone の Chrome | `meguru-home-iphone-chrome.mp4` | `iphone-share-top` |
| Android の Chrome | `meguru-home-android.mp4` | `android-top` |
| Android の Chrome で、「⋮」が画面の下にある人 | `meguru-home-android-bottom.mp4` | `android-bottom` |

iOS の版は、iPhone の「設定」→「一般」→「情報」で分かります。

```bash
npx vite build
NODE_PATH=$(npm root -g) node tools/home-guide/export.mjs ../動画                 # 7 本ぜんぶ
NODE_PATH=$(npm root -g) node tools/home-guide/export.mjs ../動画 iphone-lines    # 1 本だけ
```

- 要るもの：Playwright（Chromium）と ffmpeg。
- できるもの：1080 × 1920、1 秒 30 コマ、H.264、音なし。1 本 40〜55 秒、7 MB まで。書き出しには、1 本で数分かかります。
- サイトで見るのと同じ画面を、ボタンだけかくして 1 コマずつ撮るので、`src/home-guide/` を直せば、mp4 にもそのまま入ります。中のエコーは、森のエコーです。

## ほかの道具

| 道具 | すること | 動かすとき |
| --- | --- | --- |
| `site.mjs` | できあがったサイトを、この端末の中だけでひらく（`export.mjs` と `page.mjs` が使う） | — |
| `page.mjs` | 動画の中の、すみかの絵を撮りなおす | 庭やボタンの見た目を変えたとき |
| `font.py` | 字幕と動画の文字の形から、使う字だけを取り出す | 言葉を変えたとき |
