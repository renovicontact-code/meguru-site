# 会員ログイン（パスキー）の記録 ― 保留中

> **この記録は過去の試作です。** いまの会員機能は、ログインID・パスワードの [accounts.md](accounts.md) です（2026年12月11日）。

2026年12月7日に、パスキーでの会員ログインを作ってテスト環境に公開しました。同じ日に、依頼により**一旦外しました**。
後日あらためて入れるときのために、決めたこと・作ったもの・戻し方をここに残します。

| 項目 | 内容 |
| --- | --- |
| 実装一式のコミット | `0926141`（Let only invited members into the site, with passkey login） |
| 外したコミット | このファイルを追加したコミット |
| 外した時点の利用状況 | 登録した会員なし。テスト環境に初期設定コード（`ADMIN_SETUP_CODE`）も未設定。失われたデータはありません |
| 本番 | 一度も公開していません |

---

## 1. 決めたこと（ご本人の回答）

| 質問 | 回答 |
| --- | --- |
| 生体認証の目的 | **会員だけが入れるサイトにする**（端末ごとのロックではなく） |
| 会員の登録方法 | **招待コードを配る**（管理者が発行し、会員はコードで自分の端末を登録） |

前提として守ったこと

- パスワードや秘密の値をチャット・公開ファイルに書かない（初期設定コードは Cloudflare の「変数とシークレット」に、ご本人が入力）
- 外部サービスの契約や Cloudflare の有料プランを前提にしない（無料プランの Workers ＋ Durable Objects だけで動かす）
- メールアドレス・電話番号・パスワードは保存しない

---

## 2. しくみ（作ったもの）

### 画面

| URL | 内容 |
| --- | --- |
| `/login/` | 「Face ID・指紋でログイン」ボタンと、「はじめての方・新しい端末」の招待コード入力。`?code=XXXX-XXXX-XXXX` 付きのリンクから開くと、コードの確認まで自動で進む |
| `/account/` | 会員情報。本人：お名前・ログアウト・登録している端末（削除）・別の端末を追加。管理者：招待コードの発行（7・14・30日）・会員一覧（端末追加コード・管理者にする／外す・利用を止める／再開する）・発行したコードの一覧と取り消し |
| すみかのメニュー | 「全体管理」の下に「会員情報」へのリンク |

### 入れる範囲

- ログインしていないと、ページ・スクリプト・動画・音声はすべてログイン画面（`/login/?next=元のページ`）へ。API は 401
- 画像・CSS・フォントは、ログイン画面の表示に使うため公開のまま（`wrangler.jsonc` の `run_worker_first` で、これらだけ除外）

### 登録とログインの流れ

1. **最初の管理者**：Cloudflare のシークレット `ADMIN_SETUP_CODE`（8文字以上）をコード欄に入れる → お名前 → この端末を登録。管理者が 1 人できると、このコードは使えなくなる
2. **会員**：管理者が発行した招待リンクを開く → 「この端末を登録する」→ Face ID 等で確認 → 登録とログインが完了
3. **別の端末**：本人が「別の端末を追加する」で端末追加コード（30 分有効）を出す。端末をなくしたときは、管理者が端末追加コード（3 日有効）を出す
4. **ログイン**：「Face ID・指紋でログイン」→ 端末に保存されたパスキーで確認

### 技術的な要点

| 項目 | 内容 |
| --- | --- |
| パスキーの検証 | `worker/webauthn.js`。外部ライブラリなしで WebAuthn を検証（CBOR の読み取り、COSE 鍵 → JWK、ES256 / EdDSA / RS256） |
| 設定 | 発見可能な資格情報（residentKey: required）、本人確認必須（userVerification: required）、attestation: none |
| rpId / origin | アクセスしたホスト名と origin（そのため、パスキーはドメインごとに別） |
| 保存先 | `worker/member-store.js`。SQLite を使う Durable Object `MemberStore`（無料プランで使える）。表：members / credentials / invites / sessions / challenges / failures |
| ログイン状態 | 32 バイトの乱数をクッキー `__Host-meguru_session`（HttpOnly・Secure・SameSite=Lax）に入れ、サーバーには SHA-256 のハッシュだけ保存。最後に使ってから 60 日で期限切れ |
| 招待コード | 12 文字（紛らわしい文字を除いた英数字）、`XXXX-XXXX-XXXX` 表示。サーバーにはハッシュだけ保存。1 回限り・期限付き |
| 総当たり対策 | コードの入力ミスが、同じ IP から 15 分に 10 回で一時停止（429） |
| ほかのサイトからの操作 | API の POST / DELETE / PATCH は、Origin が同じサイトで JSON のときだけ受け付ける |
| 確認結果のキャッシュ | ログインの確認結果を Worker 内に 5 分覚える（Durable Object へのリクエストを減らすため） |
| ヘッダー | ログイン画面は X-Frame-Options: DENY・no-store。会員向けの応答は Cache-Control: private, no-cache |

### API

| メソッドとパス | 内容 |
| --- | --- |
| `GET /api/auth/session` | ログイン中の会員 |
| `POST /api/auth/login/options` → `POST /api/auth/login/verify` | パスキーでログイン |
| `POST /api/auth/code/check` | コードの種類（setup / new / device）と宛名 |
| `POST /api/auth/register/options` → `POST /api/auth/register/verify` | この端末を登録 |
| `POST /api/auth/logout` | ログアウト |
| `GET /api/account` | 本人の情報と端末一覧 |
| `POST /api/account/device-code` | 端末追加コード（30 分） |
| `DELETE /api/account/credentials/:id` | 端末の削除（最後の 1 台は消せない） |
| `GET /api/admin/overview` | 会員一覧・発行したコード一覧 |
| `POST /api/admin/invites` / `DELETE /api/admin/invites/:id` | 招待コードの発行・取り消し |
| `PATCH /api/admin/members/:id` | 利用停止・再開、管理者にする・外す（自分自身の停止や、管理者が 0 人になる変更は不可） |
| `POST /api/admin/members/:id/device-code` | 端末をなくした会員への端末追加コード（3 日） |

---

## 3. 確認済みのこと

手元の `wrangler dev` と、Chromium の仮想認証器（Face ID の代わり）で 29 項目すべて OK でした。スクリプトは [member-login-flow-check.cjs](member-login-flow-check.cjs) に残しています。

- ログインしていないとログイン画面へ移り、ログイン後は元のページに戻る
- 初期設定コードで最初の管理者を登録でき、その後は初期設定コードが無効になる
- クッキーが HttpOnly・Secure・SameSite=Lax
- 招待リンクから会員を登録でき、招待コードは再利用できない。一般会員は管理の API を使えない（403）
- ログアウト → パスキーで再ログイン
- 端末追加コードで 2 台目を登録でき、コードは 1 回限り
- 利用を止めると、その会員のすべての端末ですぐに API が使えなくなり、ログインもできない。再開すると戻る
- コードの入力ミスが続くと 429、ほかのサイトからの送信は 403

テスト環境（https://meguru-site-test.meguru-salon.workers.dev）でも、ログイン画面への移動・公開ファイル・API の応答（初期設定前の 503）を確認しました。

---

## 4. 再び入れるときの手順

1. 実装一式を戻します（外したときと同じファイルを、`0926141` の内容に戻す）。

   ```bash
   git checkout 0926141 -- worker/webauthn.js worker/member-store.js public/login public/account
   ```

   `worker/index.js`・`src/components/Sanctuary.tsx`・`src/App.css`・`README.md`・`docs/production-switch.md` は、その後ほかの変更が入っている可能性があるため、`git show 0926141 -- （ファイル名）` で差分を見ながら手で反映します。

2. `wrangler.jsonc` を直します。**Durable Object の「作成・削除」の履歴（migrations）は消さずに、後ろへ足していきます。**
   - 最上位（本番）に `durable_objects` の `MEMBERS` → `MemberStore` の割り当てと、`migrations`（`v1` で `new_sqlite_classes: ["MemberStore"]`）を追加
   - `env.test` にも同じ `durable_objects` を追加し、`env.test` の `migrations` に `{ "tag": "v3", "new_sqlite_classes": ["MemberStore"] }` を足す（`v1` と `v2` は残す）
   - Cloudflare が同じ名前での作り直しを受け付けない場合は、クラス名を変えます（例：`MemberStoreV2`。`worker/member-store.js` の export 名と `class_name` も合わせる）
   - `assets.run_worker_first` を、ページ全体を Worker に通す設定（画像・CSS・フォントだけ除外）に戻す

3. 手元で `docs/member-login-flow-check.cjs` を実行して確認 → `main` に push → テスト環境で確認します。

4. Cloudflare の管理画面 →「Workers & Pages」→ `meguru-site-test` →「設定」→「変数とシークレット」に、シークレット `ADMIN_SETUP_CODE`（8 文字以上）を、ご本人が追加します。

---

## 5. 残っていた課題・注意点

- **ドメインごとの登録**：パスキーはドメインに結びつくため、テスト URL・本番の独自ドメイン・`www` の有無で、それぞれ登録が必要。本番では `www` ありとなしのどちらかに統一する
- **LINE などのアプリ内ブラウザ**：パスキーを使えないことがある。ログイン画面に「ブラウザで開く」の案内を出していた
- **利用停止の反映**：API はすぐ止まるが、ページの表示は最大 5 分ほど残る（確認結果のキャッシュのため）
- **Vimeo の動画**：Vimeo のリンクを知っていれば Vimeo 側で再生できる。制限するには Vimeo の埋め込みドメイン指定などを使う
- **進捗の保存**：ログインしても、進捗はこれまでどおりブラウザごと（端末をまたいで引き継がない）。会員ごとに保存するなら別途の作業
- **全体管理**：ログインした会員全員に見えたまま。管理者だけに見せるかは未決定
- **無料プランの上限**：ページ全体が Worker を通るため、ページ・スクリプト・動画・音声のリクエストが「1日 10万リクエスト」に数えられる（画像・CSS・フォントは数えない）。超えた日はページを表示できない
- **本番切り替え**：本番の Worker（`meguru-site`）は会員データも別。独自ドメインに切り替えた後に最初の管理者を登録し、会員を招待する。会員データが入った後は、`meguru-site` を削除しない
