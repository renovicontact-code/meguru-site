# 通知（エコーからのひとこと・新着の印）

## できること

| 種類 | どう届くか | どこで作っているか |
| --- | --- | --- |
| エコーの朝のひとこと（8:00） | 端末の通知（Web Push） | `worker/notify.js`（送信）・`public/sw.js`（文面） |
| エコーの夜のひとこと（21:00） | 端末の通知（Web Push） | 同上 |
| チャットルームの未読・自分あてのメンション | すみかの「＋」と「チャットルーム」ボタンの右上に赤い印（`@2` はメンション） | `src/lib/salon-chat.ts`・`src/components/Sanctuary.tsx` |
| 動画で学習するの新着動画 | 「＋」と「動画で学習する」ボタンの右上に「新着」 | `src/lib/video-news.ts`・`public/video-learning/video-news.js` |

- はじめてすみかを開いたときに「通知をオンにしてください」の画面を出します（`src/components/NotificationPrompt.tsx`）。
  - 「今はしない」を選んだ人には、3 日あけて、合計 3 回までお願いします。
  - オンにしていたのに、届かなくなっている人の分は、ひらいたときに作りなおします。許可もなくなっていれば、もう一度お願いします（Android 13 から、ホーム画面に追加すると、許可と送り先が新しくなることがあります。Chrome の公開プログラムから。実機では未確認）。
  - iPhone・iPad の Safari では、ホーム画面に追加した「めぐる」から開いたときだけ通知を受け取れます（Apple の仕様）。そのことを伝えて、「やり方を動画で見る」ボタンを出します（[home-screen-guide.md](home-screen-guide.md)）。押すボタンの場所は iOS の版でちがうので、お願いの文には書きません。iOS 16.3 までは、追加しても受け取れないので、お願いを出しません。
  - 通知を止めている人には、直すところを伝えます。ブラウザで見ているときはブラウザの設定、アイコンからひらいているときは、スマートフォンの「設定」→「通知」→「めぐる」です。
- 設定画面の「通知」から、いつでもオン・オフとテスト通知ができます（`src/components/NotificationSettings.tsx`）。

## しくみ

- **外部サービスの契約は不要です。** Cloudflare の無料プランの機能（Workers・Durable Objects（SQLite）・Cron）だけで動きます。
- 通知の署名の鍵（VAPID）は、サーバー（Durable Object「NotifyHub」）が初めて使うときに自分で作り、サーバーの中にだけ保存します。秘密鍵を手で設定したり、チャットに貼ったりする必要はありません。
- サーバーに保存するのは、ブラウザが発行する「送り先（購読）」だけです。名前・メールアドレス・エコーの名前や生命力は送りません。
- 朝夜の通知では、サーバーは「朝」「夜」の合図だけを送ります。文面は端末の Service Worker が、その端末に保存したエコーの様子（名前・生命力・姿）から選びます。
- 送り先は、Google・Mozilla・Apple・Microsoft のプッシュサービスのアドレスだけを受け付けます（それ以外は拒否）。
- 届かなくなった送り先（404 / 410）は自動で削除します。
- 無料プランの上限に合わせ、40 件ずつ順番に送ります。

## API（テスト環境のみ）

| メソッド | パス | 内容 |
| --- | --- | --- |
| GET | `/api/push/key` | 公開鍵（VAPID）を返す |
| POST | `/api/push/subscribe` | `{ subscription }` を保存 |
| POST | `/api/push/unsubscribe` | `{ endpoint }` を削除 |
| POST | `/api/push/status` | `{ endpoint }` が登録済みか |
| POST | `/api/push/test` | `{ endpoint }` にテスト通知（20 秒に 1 回まで） |

- 本番（最上位の設定）には保存先がないため、`/api/push/*` は 503 を返します。本番で使うときは [production-switch.md](production-switch.md) の注意点を参照。

## まだできていないこと

- **チャットの投稿を端末に通知すること。** いまのチャットルームは、表示例の会話とその画面だけで動く試作で、投稿をみんなで共有するサーバーがありません。投稿の通知には、投稿を保存して全員に配る仕組み（同じ Durable Object で作れます）が必要です。Service Worker は `kind: 'chat'` の通知を表示できるようにしてあります。

## ローカルでの確認

```bash
npm run build
```

```bash
npx wrangler dev --env test --test-scheduled --port 8799
```

- `http://127.0.0.1:8799/__scheduled?cron=0+23+*+*+*` で朝の送信を試せます。
