# めぐるマネーサロン Web サイト

動画で学び、エコーと学びの書を育てる体験サイトです。
このフォルダには、画面のコード・画像・音声・演出動画・公開設定がすべて入っています。

---

## 1. 構成の概要

| 項目 | 内容 |
| --- | --- |
| 言語・フレームワーク | TypeScript ＋ React 19 ＋ Vite 7（トップページと「記憶の回廊」）<br>HTML / CSS / JavaScript（`public/` 内の物語シーン・学びの庭など） |
| サーバー側の処理 | Worker（`worker/index.js`）：ログインの確認、会員情報のページへの埋め込み、会員・学習記録・全体管理の内容の API、動画・音声の部分読み込み（Safari での再生に必要）、通知<br>保存先：Durable Object（SQLite。会員は `worker/accounts.js`、通知は `worker/notify.js`）。テスト環境だけ |
| 会員登録・ログイン・アクセス制限 | 会員登録ページ（`/register/`）か招待リンクで登録し、ログインID＋パスワードでログインします。メールの2段階認証（6けたの確認コード）も使えます<br>ログイン画面は、会員用（`/login/`）と管理者用（`/admin/login/`）に分かれています。サイト全体がログインした会員だけに表示されます（画像・CSS・フォントを除く）<br>管理者と一般の2種類。管理者は会員管理（`/admin/`）と全体管理を使えます（[docs/accounts.md](docs/accounts.md)）<br>テスト環境だけで動いています。本番は本番切り替えのときに設定します |
| データの保存先 | 会員ごとにサーバー（Durable Object）へ保存し、端末のブラウザ（localStorage）と同期します。詳しくは「5. データについて」 |
| 学習動画 | Vimeo の埋め込みで再生（`public/meguru/site-config.js` で切り替え可能） |
| 画像・音声・演出動画 | `public/` 内（合計約 225 MB・約 390 ファイル） |
| 公開先 | Cloudflare Workers（静的アセット配信） |
| 外部サービス | Vimeo（動画）、Cloudflare（公開）、GitHub（コードの保管と自動公開） |

---

## 2. 必要なもの

- Node.js 22（`.node-version` に記載）と npm
- 公開作業をする場合：Cloudflare のアカウント（管理者のもの。アカウント名やメールアドレスは、ここには書かない）

---

## 3. ローカルで動かす

### Mac で初めて使うとき

ターミナルで、保存したいフォルダに移動してから実行します（GitHub にログインしたブラウザーでの認証を求められることがあります）。

```bash
git clone https://github.com/renovicontact-code/meguru-site.git
```

```bash
cd meguru-site
```

### 起動

```bash
npm install
```

```bash
npm run dev
```

ブラウザで http://localhost:3000 を開きます。コードを保存すると自動で再読み込みされます。

| コマンド | 内容 |
| --- | --- |
| `npm run dev` | 開発用サーバー（http://localhost:3000） |
| `npm run build` | 公開用ファイルを `dist/` に作成 |
| `npm run preview:build` | ビルドして公開用ファイルを確認（http://localhost:4173） |
| `npm run cf:dev` | ビルドして、Cloudflare と同じ実行環境で確認（http://localhost:8787） |
| `npm run lint` | コードの書き方チェック |

**Claude Code（デスクトップ版）のプレビュー**：`.claude/launch.json` に設定済みです。
Claude Code に「プレビューを開いて」と伝えるか、ブラウザーペインの「Dev servers」から `meguru-site` を起動します。

### 主なページ

| URL | ページ |
| --- | --- |
| `/` | トップ（すみか・サロン） |
| `/echo-archive/` | 記憶の回廊（学びの書を、ページをめくって読む・学びのページの一覧） |
| `/video-learning/` | 学びの庭（動画学習・四つの資産） |
| `/learning-loop/` | 動画で学び、ページを蓄える |
| `/meguru/` | 序章　託された卵 |
| `/meguru/act1/` 〜 `/meguru/act4/` | 第1幕〜第4幕 |
| `/meguru/scene1/` 〜 `/meguru/scene10/` | シーン1〜10 |
| `/meguru/scene8/hatch/` | エコーエッグ |

物語のページには進行状況による案内があり、未到達のシーンを開くとトップなどへ戻ることがあります。

---

## 4. 公開と更新（Cloudflare）

### 環境

| 環境 | Cloudflare 上の名前 | URL | 反映のしかた |
| --- | --- | --- | --- |
| テスト | `meguru-site-test` | https://meguru-site-test.meguru-salon.workers.dev | GitHub の `main` ブランチに push すると自動で公開 |
| 本番 | `meguru-site` | 独自ドメイン（切り替え前は https://meguru-site.meguru-salon.workers.dev） | `production` ブランチに push すると自動で公開（本番切り替え時に設定） |

公開の仕組みは Cloudflare 公式の **Workers Builds** です。

Workers Builds の設定（Cloudflare 管理画面 → `meguru-site-test` →「設定」→「ビルド」）

| 項目 | 値 |
| --- | --- |
| Git リポジトリ | `renovicontact-code/meguru-site` |
| プロダクションブランチ | `main` |
| ビルドコマンド | `npm run build` |
| デプロイコマンド | `npx wrangler deploy --env test` |
| ルートディレクトリ | `/` |

本番用（`meguru-site`）の設定と独自ドメインへの切り替えは [docs/production-switch.md](docs/production-switch.md) を参照してください。

GitHub にコードを送ると、Cloudflare がビルドして公開します。
Mac を閉じていても公開・表示に影響はありません。

### Claude Code への頼み方

- 「〇〇を修正して」 … コードを修正し、手元（`npm run dev` / `npm run cf:dev`）で確認します
- 「テスト環境に反映して」 … `main` ブランチに push → テスト URL に自動反映 → 表示を確認します
- 「本番に反映して」 … テストで確認済みの `main` を `production` ブランチへ反映します

```bash
git push origin main
```

```bash
git push origin main:production
```

### 手元（Mac）から直接公開する場合

GitHub を経由せずに公開することもできます。初回だけブラウザーで Cloudflare にログインします（パスワードをチャットやファイルに書く必要はありません）。

```bash
npx wrangler login
```

```bash
npm run deploy:test
```

```bash
npm run deploy:production
```

> Claude Code のクラウド環境からは、`wrangler deploy` で素材ファイルをアップロードできません（環境の通信の仕組み上、アップロード用の一時的な鍵が API トークンで上書きされるため）。
> クラウド環境からは GitHub 経由（Workers Builds）で公開してください。

### 設定ファイル

| ファイル | 内容 |
| --- | --- |
| `wrangler.jsonc` | Cloudflare の公開設定（Worker 名・テスト環境・配信方法） |
| `worker/index.js` | 動画・音声（mp4 / webm / mp3）の部分読み込みに応える処理 |
| `public/_headers` | 配信時のヘッダー（テスト URL を検索結果に出さない設定など） |
| `public/meguru/site-config.js` | 動画の再生方法（`'vimeo'` 既定 / `'local'` 同梱 MP4） |
| `.claude/launch.json` | Claude Code のプレビュー設定 |

秘密情報（API トークンなど）は、このフォルダには置きません。
- Mac から公開するとき：`npx wrangler login` のログイン情報（Mac 内に保存）
- Claude Code のクラウド環境：環境設定の「Network secrets」
- Workers Builds：Cloudflare 側で自動管理

---

## 5. データについて

進捗やエコーの状態は、各ページが**ブラウザの localStorage** に書き込みます。ログインしている会員の分は、`public/meguru/account-sync.js` が**会員ごとにサーバーへ保存**し、ページを開くときにサーバーの最新の記録を読み込みます（[docs/accounts.md](docs/accounts.md)）。

- 同じ会員なら、別の端末・別のブラウザでも続きから学べます
- ログアウトすると、その端末の記録は消えます（サーバーには残ります）
- 音量や動きの設定など、端末ごとの設定は同期しません
- テスト環境と本番環境は、アカウントも記録も別々です（テストで操作しても本番のデータは変わりません）
- 全体管理（動画の一覧・学びのページ・シーン2の動画URL）で保存した内容は、サーバーに保存され、全員の画面に反映されます
- `npm run dev`（Worker なし）で動かすときは、これまでどおりブラウザ内だけに保存されます

主な保存キー（すべて `meguru-` で始まります）

| キー | 内容 |
| --- | --- |
| `meguru-echo-prototype-v1` | エコーの状態・学びの書 |
| `meguru-echo-archive-v1` / `meguru-echo-inheritance-v1` | 記憶の回廊・受け継いだ学び |
| `meguru-book-place-v1` | 学びの書の、読んでいた場所 |
| `meguru-video-learning-v1` / `meguru-video-playback-v1` | 動画学習の進み具合・再生位置 |
| `meguru-learning-loop-v1` | 学びのループ（復習） |
| `meguru-scene2-progress-v1` 〜 `meguru-scene10-progress-v1` | 各シーンの進行 |
| `meguru-salon-profile-v1` / `meguru-self-analysis-v1` | サロンのプロフィール・自己分析 |
| `meguru-story-layout-v1` / `meguru-story-motion-v1` / 音量設定 | 表示・音の設定 |

---

## 6. 独自ドメインへの切り替え（本番移行時）

詳しい手順・バックアップ・元に戻す方法は [docs/production-switch.md](docs/production-switch.md) にまとめています。

独自ドメインは「買い直し」も「移管（購入先の変更）」も不要です。**ネームサーバー（DNS の管理先）を Cloudflare に向ける**だけで使えます。

1. Cloudflare の管理画面で「ドメインを追加」→ Free プランを選ぶ
2. 自動で読み込まれた DNS レコードを、現在の DNS 設定と照らし合わせる（メールの MX・TXT〔SPF / DKIM / DMARC〕などを必ず残す）
3. 現在の DNS 設定をすべて控えておく（元に戻すときに使います）
4. ドメインの購入先で DNSSEC を無効にしてから、ネームサーバーを Cloudflare 指定の 2 つに変更
5. Cloudflare でドメインが「有効」になったら、`wrangler.jsonc` に本番の `routes`（`custom_domain: true`）を追加して本番を公開

元に戻すときは、ドメインの購入先でネームサーバーを元の値に戻します。

---

## 7. 費用の目安（2026年12月時点の Cloudflare 公式ドキュメントより）

| 項目 | 無料プラン | 有料（Workers Paid） |
| --- | --- | --- |
| 静的ファイルの配信 | 無料・無制限 | 無料・無制限 |
| 1ファイルの上限 / ファイル数 | 25 MiB / 20,000 | 25 MiB / 100,000 |
| Worker スクリプトの実行 | 1日 10万リクエスト | 月額 5 ドル〜（月1,000万リクエスト込み、超過 100万ごとに 0.30 ドル） |
| Workers Builds | 月 3,000 分・同時 1 件 | 月 6,000 分（超過 1分 0.005 ドル） |
| 独自ドメインの DNS | Free プラン 0 円 | — |

画像・CSS・フォントは静的配信なので無料・無制限です。会員だけが見られるようにするため、ページ・スクリプト・動画・音声・API は Worker を通り、無料プランの「1日 10万リクエスト」に数えられます。会員の記録の保存先（Durable Object）にも、1日 10万リクエスト・10万行の書き込みの上限があります（目安は [docs/accounts.md](docs/accounts.md) の「無料プランの上限」）。
上限を超えた日は日本時間 9:00 までページが表示できなくなるため、利用者が増えてきたら Cloudflare の管理画面「Workers & Pages」→ `meguru-site-test`（本番は `meguru-site`）→「メトリクス」でリクエスト数を確認してください。
料金は Cloudflare の管理画面「Manage Account」→「Billing」で確認できます。

---

## 8. フォルダ構成

```
index.html              トップと記憶の回廊の入口（React）
src/                    React のコード
public/                 そのまま公開されるファイル（物語のシーン、学びの庭、画像・音声・動画）
  meguru/site-config.js 動画の再生方法の設定
  _headers              配信時のヘッダー
artifact-only/videos/   Vimeo 動画の MP4（'local' 再生用。公開には含まれません）
tools/                  補助スクリプト
docs/                   本番切り替え手順など
wrangler.jsonc          Cloudflare の設定
worker/index.js         動画・音声の部分読み込み（Range リクエスト）への応答
vite.config.ts          ビルドと開発サーバーの設定
```
