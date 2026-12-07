# めぐるマネーサロン Web サイト

動画で学び、エコーと学びの書を育てる体験サイトです。
このフォルダには、画面のコード・画像・音声・演出動画・公開設定がすべて入っています。

---

## 1. 構成の概要

| 項目 | 内容 |
| --- | --- |
| 言語・フレームワーク | TypeScript ＋ React 19 ＋ Vite 7（トップページと「記憶の回廊」）<br>HTML / CSS / JavaScript（`public/` 内の物語シーン・学びの庭など） |
| サーバー側の処理 | 小さな Worker（`worker/`）だけ。会員ログインの確認と、動画・音声の部分読み込み（Safari での再生に必要）に応えます<br>定期実行・Webhook・外部のデータベースはありません |
| 会員ログイン・アクセス制限 | あり。パスキー（Face ID・指紋・画面ロック）で、招待された会員だけが入れます。詳しくは「5. 会員ログイン」 |
| データの保存先 | 学習の進捗：見ている人のブラウザ内（localStorage）<br>会員・端末の登録：Cloudflare の Durable Object（無料プランで使える保存先）。詳しくは「6. データについて」 |
| 学習動画 | Vimeo の埋め込みで再生（`public/meguru/site-config.js` で切り替え可能） |
| 画像・音声・演出動画 | `public/` 内（合計約 225 MB・約 390 ファイル） |
| 公開先 | Cloudflare Workers（静的アセット配信） |
| 外部サービス | Vimeo（動画）、Cloudflare（公開）、GitHub（コードの保管と自動公開） |

---

## 2. 必要なもの

- Node.js 22（`.node-version` に記載）と npm
- 公開作業をする場合：Cloudflare アカウント（アカウント名 `Renovi.contact@gmail.com's Account`）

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
| `npm run cf:dev` | ビルドして、Cloudflare と同じ実行環境で確認（http://localhost:8787。会員ログインあり。下の注を参照） |
| `npm run lint` | コードの書き方チェック |

`npm run dev` は画面の確認用で、会員ログインはかかりません。ログインまで確かめるときは `npm run cf:dev` を使います。
手元で最初の管理者を登録するには、このフォルダに `.dev.vars` というファイルを作り、`ADMIN_SETUP_CODE=好きな文字列（8文字以上）` と1行書きます（`.dev.vars` は GitHub に送られない設定です）。

**Claude Code（デスクトップ版）のプレビュー**：`.claude/launch.json` に設定済みです。
Claude Code に「プレビューを開いて」と伝えるか、ブラウザーペインの「Dev servers」から `meguru-site` を起動します。

### 主なページ

| URL | ページ |
| --- | --- |
| `/` | トップ（すみか・サロン） |
| `/echo-archive/` | 記憶の回廊（エコーの学びのページ） |
| `/video-learning/` | 学びの庭（動画学習・四つの資産） |
| `/learning-loop/` | 動画で学び、ページを蓄える |
| `/login/` | 会員ログイン・端末の登録（ログインしていなくても開けます） |
| `/account/` | 会員情報（端末・ログアウト。管理者は招待コードの発行・会員の管理） |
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
| `wrangler.jsonc` | Cloudflare の公開設定（Worker 名・テスト環境・配信方法・会員データの保存先） |
| `worker/index.js` | 会員ログインの確認、ログイン用の API、動画・音声（mp4 / webm / mp3）の部分読み込み |
| `worker/webauthn.js` | パスキー（WebAuthn）の検証 |
| `worker/member-store.js` | 会員・端末・招待コードの保存（Durable Object） |
| `public/_headers` | 配信時のヘッダー（テスト URL を検索結果に出さない設定など） |
| `public/meguru/site-config.js` | 動画の再生方法（`'vimeo'` 既定 / `'local'` 同梱 MP4） |
| `.claude/launch.json` | Claude Code のプレビュー設定 |

秘密情報（API トークンなど）は、このフォルダには置きません。
- 最初の管理者の登録に使う `ADMIN_SETUP_CODE`：Cloudflare 管理画面の「変数とシークレット」（「5. 会員ログイン」を参照）
- Mac から公開するとき：`npx wrangler login` のログイン情報（Mac 内に保存）
- Claude Code のクラウド環境：環境設定の「Network secrets」
- Workers Builds：Cloudflare 側で自動管理

---

## 5. 会員ログイン（パスキー）

サイトのページは、ログインした会員だけが開けます。ログインしていない人がどのページを開いても、ログイン画面（`/login/`）に移ります。
パスワードはありません。会員は、自分の端末の **Face ID・指紋・画面ロック** で本人確認します（パスキー）。顔や指紋のデータは端末の外に出ず、サイトには届きません。

### 最初の管理者を登録する（環境ごとに 1 回）

1. Cloudflare 管理画面 →「Workers & Pages」→ `meguru-site-test`（本番は `meguru-site`）→「設定」→「変数とシークレット」→「追加」
2. 種類「シークレット」、変数名 `ADMIN_SETUP_CODE`、値は好きな文字列（8文字以上）を入れて「デプロイ」
   - 値はご自身で決めて、チャットやファイルには書かないでください
3. サイトを開く → ログイン画面の「招待コード」に、2 で決めた値を入れる → お名前 →「この端末を登録する」

管理者が 1 人登録されると、`ADMIN_SETUP_CODE` は使えなくなります（シークレットは残したままで問題ありません。消してもかまいません）。

### 会員を招待する

1. 管理者が、すみかのメニュー →「会員情報」（`/account/`）→「招待コードを発行する」にお名前を入れて発行
2. 表示されたリンク（またはコード）を会員に送る。コードは 1 回だけ使え、期限（7・14・30 日）を過ぎると使えません
3. 会員がリンクを開いて「この端末を登録する」を押すと、登録とログインが済みます

コードはサーバーに「元に戻せない形（ハッシュ）」で保存されるため、発行した画面を閉じると、もう表示できません。分からなくなったら取り消して、発行しなおします。

### 端末を増やす・なくしたとき

- 会員本人：「会員情報」→「別の端末を追加する」で端末追加コード（30 分有効）を出し、新しい端末で開く
- 端末をなくした・機種変更でログインできない：管理者が「会員情報」の会員一覧 →「端末追加コード」（3 日有効）を発行して送る
- iPhone 同士・Android 同士なら、iCloud キーチェーンや Google パスワードマネージャーでパスキーが同期され、追加の登録が要らないこともあります

### 利用を止める

管理者が会員一覧の「利用を止める」を押すと、その会員はログインできなくなり、ログイン中の端末もログアウトされます（ページの表示は最大 5 分ほど残ることがあります）。「利用を再開する」で元に戻ります。

### しくみと注意点

- ログインの状態は、ブラウザのクッキー（`__Host-meguru_session`、JavaScript から読めない設定）で保ちます。60 日使わなければ、再ログインが必要です
- パスキーは**ドメインごと**に作られます。テスト URL・本番の独自ドメイン・`www` の有無で、それぞれ別の登録が要ります
- LINE などアプリの中で開いた画面では、パスキーを使えないことがあります。その場合は Safari や Chrome で開きます
- 画像・CSS・フォントは、ログイン画面の表示に使うため、ログインしていなくても読めます（ページ・スクリプト・動画・音声はログインが必要です）
- Vimeo の動画は、Vimeo のリンクを知っていれば Vimeo 側で再生できます。制限するには Vimeo の公開設定（埋め込みを許可するドメインの指定など）を使います

---

## 6. データについて

サーバー側に保存するのは、**会員ログインのための情報だけ**です（Cloudflare の Durable Object `MemberStore` に保存）。

| 保存するもの | 内容 |
| --- | --- |
| 会員 | お名前、管理者かどうか、利用停止中かどうか、登録日・最終ログイン日 |
| 端末（パスキー） | パスキーの公開鍵と、端末の種類の目安（例：iPhone・Safari）。顔・指紋のデータは含みません |
| 招待コード | コードのハッシュ（元に戻せない形）、宛名、期限、使用日 |
| ログイン状態 | クッキーの値のハッシュと期限 |

メールアドレス・電話番号・パスワードは保存しません。

学習の進捗やエコーの状態は、これまでどおり**見ている人のブラウザの localStorage** に保存されます。

- 同じ人でも、別の端末・別のブラウザでは進捗が引き継がれません
- ブラウザのデータを消すと、進捗も消えます
- テスト環境と本番環境はドメインが違うため、ブラウザ内のデータも自動的に別々です（テストで操作しても本番のデータは変わりません）
- 管理画面（学びの書・動画の管理）で変えた内容も、その管理者のブラウザにだけ保存されます。ほかの会員の画面には反映されません

主な保存キー（すべて `meguru-` で始まります）

| キー | 内容 |
| --- | --- |
| `meguru-echo-prototype-v1` | エコーの状態・学びの書 |
| `meguru-echo-archive-v1` / `meguru-echo-inheritance-v1` | 記憶の回廊・受け継いだ学び |
| `meguru-video-learning-v1` / `meguru-video-playback-v1` | 動画学習の進み具合・再生位置 |
| `meguru-learning-loop-v1` | 学びのループ（復習） |
| `meguru-scene2-progress-v1` 〜 `meguru-scene10-progress-v1` | 各シーンの進行 |
| `meguru-salon-profile-v1` / `meguru-self-analysis-v1` | サロンのプロフィール・自己分析 |
| `meguru-story-layout-v1` / `meguru-story-motion-v1` / 音量設定 | 表示・音の設定 |

---

## 7. 独自ドメインへの切り替え（本番移行時）

詳しい手順・バックアップ・元に戻す方法は [docs/production-switch.md](docs/production-switch.md) にまとめています。

独自ドメインは「買い直し」も「移管（購入先の変更）」も不要です。**ネームサーバー（DNS の管理先）を Cloudflare に向ける**だけで使えます。

1. Cloudflare の管理画面で「ドメインを追加」→ Free プランを選ぶ
2. 自動で読み込まれた DNS レコードを、現在の DNS 設定と照らし合わせる（メールの MX・TXT〔SPF / DKIM / DMARC〕などを必ず残す）
3. 現在の DNS 設定をすべて控えておく（元に戻すときに使います）
4. ドメインの購入先で DNSSEC を無効にしてから、ネームサーバーを Cloudflare 指定の 2 つに変更
5. Cloudflare でドメインが「有効」になったら、`wrangler.jsonc` に本番の `routes`（`custom_domain: true`）を追加して本番を公開

元に戻すときは、ドメインの購入先でネームサーバーを元の値に戻します。

---

## 8. 費用の目安（2026年12月時点の Cloudflare 公式ドキュメントより）

| 項目 | 無料プラン | 有料（Workers Paid） |
| --- | --- | --- |
| 静的ファイルの配信 | 無料・無制限 | 無料・無制限 |
| 1ファイルの上限 / ファイル数 | 25 MiB / 20,000 | 25 MiB / 100,000 |
| Worker スクリプトの実行 | 1日 10万リクエスト | 月額 5 ドル〜（月1,000万リクエスト込み、超過 100万ごとに 0.30 ドル） |
| Workers Builds | 月 3,000 分・同時 1 件 | 月 6,000 分（超過 1分 0.005 ドル） |
| Durable Objects（会員データ） | 1日 10万リクエスト、保存 5 GB まで | Workers Paid に含まれる枠あり |
| 独自ドメインの DNS | Free プラン 0 円 | — |

会員ログインの確認のため、ページ・スクリプト・動画・音声のリクエストは Worker を通り、無料プランの「1日 10万リクエスト」に数えられます（ページを 1 回開くと数件〜20件程度）。画像・CSS・フォントは数えられません。
ログインの確認結果は 5 分ほど Worker 内に覚えておくため、Durable Object へのリクエストはこれよりずっと少なくなります。
上限を超えた日はページが表示できなくなるため、利用者が増えてきたら Cloudflare の管理画面「Workers & Pages」→ `meguru-site` →「メトリクス」でリクエスト数を確認してください。
料金は Cloudflare の管理画面「Manage Account」→「Billing」で確認できます。

---

## 9. フォルダ構成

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
worker/                 会員ログインの確認・ログイン用 API・動画と音声の部分読み込み（Range リクエスト）
public/login/           会員ログインの画面
public/account/         会員情報の画面
vite.config.ts          ビルドと開発サーバーの設定
```
