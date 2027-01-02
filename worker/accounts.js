// 会員アカウントの記録を持つ Durable Object「AccountHub」（SQLite・無料プランで利用可）と、Worker と共通の小さな道具。
//
// ・サイト全体で 1 つだけ（名前 "accounts"）を使う。すべての読み書きをここで順番に処理するので、二重登録などが起きない。
// ・パスワードそのものはサーバーに届かない。ブラウザが PBKDF2（60 万回）で作った「鍵」に、ここで HMAC を 1 回かけて照合する。
//   無料プランは 1 リクエストの CPU が 10 ms までで、サーバーで PBKDF2 をかけると収まらないため（docs/accounts.md）。
// ・利用者に見せてよい失敗は Error('STORE:<HTTP の状態>:<日本語の文面>') で投げる。
//   RPC で Worker に戻ると独自のエラークラスは消えるので、文面に印を付けて Worker が HTTP の応答に読み替える。
// ・Worker は 1 回の HTTP リクエストにつき、ここのメソッドを 1 回だけ呼ぶ（無料プランは DO の呼び出しも 1 日 10 万回まで）。
//   そのため、ログインの確認（tokenHash）は各メソッドの中で行う。
// ・大きくなりうるもの（学習の記録・会員一覧）は、ここで JSON の文字列にして返す。数 MB の JSON を Worker 側で
//   もう一度読み書きすると、CPU の上限（10 ms）を超えるおそれがあるため。重い処理は Worker とここで分け合う。
// ・時刻（now, ミリ秒）は Worker から受け取る（試験で結果を決めやすくするため）。
//
// 持つもの（表）:
//   kv        設定値。pepper（HMAC の秘密の値。最初に必要になったときにここで作る）、content_rev（全体の内容の版）
//   members   会員（ログインID・名前・メールアドレス・種類・状態・照合用の値・学習の記録の版と要約）
//   sessions  ログイン中の端末（クッキーの値そのものは保存せず、ハッシュだけ）。kind … 'member'（会員ログイン）か 'admin'（管理者ログイン）
//   challenges メールの確認コードを待っているログイン・登録（コードも画面の控えも、ハッシュだけ。長くて 30 分）
//   links     招待リンク・パスワード再設定リンク（コードそのものは保存せず、ハッシュだけ）
//   （ログインやコード入力の失敗は、表には書かずに DO のメモリーで数える。下の「総当たり対策」）
//   progress  会員ごとの学習の記録（端末の localStorage と同じキーと値。v が NULL は「消した」印）
//   content   全員に配る内容（動画会員サイト・学びのページの一覧・シーン2の動画 URL）

// ログインは 2 種類に分かれている（会員ログイン /login/・管理者ログイン /admin/login/）。管理者の ID は会員ログインでは使えず、
// 一般の ID は管理者ログインでは使えない。管理の API は、管理者ログインで作られたログイン（sessions.kind = 'admin'）だけを受け付ける。
// メールの 2 段階認証は、送信の設定（worker/mail.js のシークレット）があり、管理者が会員管理で一度確認を済ませると、両方のログインで働く。

import { DurableObject } from 'cloudflare:workers'
import { mailConfigured } from './mail.js'

const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

// 端末側の public/meguru/account-sync.js との約束の版。あちらの読み込み URL（?v=）にも使う
export const SYNC_VERSION = 11
export const SESSION_TTL = 60 * DAY // 最後に使ってから 60 日でログアウト
const SESSION_TOUCH = HOUR // ログインの有効期限の延長は 1 時間に 1 回まで（書き込みを減らす）
const MEMBER_TOUCH = MINUTE // 会員の「最終利用」の更新は 1 分に 1 回まで
const FAILURE_WINDOW = 15 * MINUTE // 最初の失敗から 15 分のあいだを数える
const FAILURE_KEYS_MAX = 20000 // メモリーで覚える失敗の数え先の上限（多すぎるときは、最後の失敗が古いものから忘れる）
const FAILURE_SAVE_DELAY = 5 * 1000 // 失敗の回数は 5 秒に 1 回まで、まとめて書き残す
const FAILURE_SAVE_MAX = 3000 // 書き残す数え先の上限（会員の ID・締め出し中のものを先に）
const LOGIN_ID_LIMIT = 10 // 同じログインIDで 15 分に 10 回まで失敗できる
const LOGIN_IP_LIMIT = 30 // 同じ接続元から 15 分に 30 回まで
const LINK_IP_LIMIT = 10 // リンクのコード・初期設定コードは、同じ接続元から 15 分に 10 回まで
const SETUP_LIMIT = 30 // 初期設定コードは、接続元を問わず全体で 15 分に 30 回まで（接続元を変えながらの総当たりを防ぐ）
const SETUP_KEY = 'setup'
// ─ メールの確認コード・会員登録 ─
const CHALLENGE_TTL = 30 * MINUTE // パスワードの確認（または登録の入力）から、コードの入力を終えるまで
const CODE_TTL = 10 * MINUTE // 1 つのコードが使える長さ
const CODE_TRIES = 5 // 1 つのコードで間違えられる回数
const CODE_RESEND_WAIT = 30 * 1000 // 送り直しまでの間
const CODE_LIMIT = 10 // コードの間違いは、同じ会員（登録ではメールアドレス）・同じ接続元で 15 分に 10 回まで
const MAIL_TO_LIMIT = 5 // 同じ宛先への確認メールは 15 分に 5 通まで
const MAIL_IP_LIMIT = 15 // 同じ接続元からの確認メールは 15 分に 15 通まで
const SIGNUP_IP_LIMIT = 10 // 会員登録の送信は、同じ接続元から 15 分に 10 回まで
const SIGNUP_ALL_LIMIT = 60 // 会員登録の送信は、全体で 15 分に 60 回まで
const SIGNUP_ALL_KEY = 'signup'
const SIGNUP_MAIL_DAY = 250 // 会員登録の確認メールは 1 日 250 通まで（Gmail の 1 日 500 通を、登録だけで使い切らない）
export const INVITE_DAYS = [7, 14, 30]
const DEFAULT_INVITE_DAYS = 14
const RESET_TTL = 3 * DAY
const MAX_SYNC_ITEMS = 80
// 大きさの上限は、どれも UTF-8 にしたときのバイト数で数える（日本語は 1 文字 3 バイト）
const MAX_VALUE_BYTES = 3 * 1024 * 1024 // 1 つの記録の上限。端末が 1 回に送る量（3,000,000 バイトまで）に収まるものは受け取る
const MAX_SUMMARY_LENGTH = 16 * 1024
const MAX_CONTENT_LENGTH = 8 * 1024 * 1024
// 学びのページの一覧（下書きを含む）の上限。ページを開くたびに端末が読み込み、会員の学びの書（1 つの記録）にも
// 持っているページの写しが入るので、学びの書が 1 回の送信に収まるように小さめにする（1 ページはおよそ 15 KB）
const MAX_BOOKS_BYTES = 2_000_000

export const LOGIN_ID_PATTERN = /^[a-z0-9][a-z0-9._-]{2,31}$/
// ブラウザが作る鍵・クッキーの値・ハッシュは、どれも 32 バイトの base64url（43 文字）
export const KEY_PATTERN = /^[A-Za-z0-9_-]{43}$/
export const TOKEN_PATTERN = KEY_PATTERN
const HASH_PATTERN = KEY_PATTERN
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/
// 保存してよい学習の記録の名前。端末側（public/meguru/account-sync.js の SYNCED・SCENE_KEY）と同じものにそろえる
const PROGRESS_KEYS = new Set([
  'meguru-echo-prototype-v1', 'meguru-echo-archive-v1',
  'meguru-salon-profile-v1', 'meguru-salon-profile-registered-v1',
  'meguru-active-scene-v1', 'meguru-book-place-v1',
  'meguru-self-analysis-v1', 'meguru-echo-inheritance-v1', 'meguru-echo-inheritance-applied-v1',
  'meguru-learning-loop-v1', 'meguru-learning-quiz-v1',
  'meguru-video-playback-v1', 'meguru-video-site-progress-v1', 'meguru-video-seen-v1', 'meguru-video-story-guide-seen-v1',
  'meguru-salon-chat-seen-v1', 'meguru-quadrant2-v1', 'meguru-work-treasure-v1', 'meguru-book-opened-v1',
])
const SCENE_PROGRESS_KEY = /^meguru-scene\d{1,2}-progress-v1$/
const isProgressKey = (key) => PROGRESS_KEYS.has(key) || SCENE_PROGRESS_KEY.test(key)
// 1人の会員が保存できる記録の合計（バイト）。全員の情報が1つの保存先にあるので、1人で使い切れないようにする
const MAX_PROGRESS_BYTES = 8 * 1024 * 1024
export const CONTENT_NAMES = ['video-site', 'learning-books', 'learning-books-public', 'video-learning']
// 0 / O・1 / I を除いた 32 文字（32 文字なので、乱数の下 5 ビットで偏りなく選べる）
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
// 登録されていないログインIDでも、照合の手間と時間を同じにするための値（どの照合値とも一致しない）
const DUMMY_VERIFIER = 'A'.repeat(43)
// メールアドレス。改行・空白・かっこ・引用符などは受け付けない（送信の命令に別のものを混ぜられないように）
const EMAIL_PATTERN = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/
// 制御文字と、文字の向きを変える見えない文字（名前の表示が乱れる原因になる）
const INVISIBLE_CHARS = new RegExp(`[\\x00-\\x1f\\x7f${String.fromCharCode(0x202a)}-${String.fromCharCode(0x202e)}${String.fromCharCode(0x2066)}-${String.fromCharCode(0x2069)}]`, 'g')

const MESSAGES = {
  loginRequired: 'ログインが必要です。もう一度ログインしてください。',
  adminOnly: '管理者だけが使える機能です。',
  wrongLogin: 'ログインIDかパスワードが違います。',
  loginLocked: 'ログインの失敗が続いたため、しばらく時間をおいてからお試しください。',
  codeLocked: '入力の失敗が続いたため、しばらく時間をおいてからお試しください。',
  badLink: 'リンクが正しくないか、有効期限が切れています。管理者に新しいリンクを発行してもらってください。',
  loginIdTaken: 'このログインIDはすでに使われています。別のIDにしてください。',
  badLoginId: 'ログインIDは半角英数字と . _ - の3〜32文字で入力してください（最初の1文字は英数字です）。',
  badKey: 'パスワードを確かめられませんでした。ページを読み込み直して、もう一度お試しください。',
  wrongCurrent: '今のパスワードが違います。',
  memberNotFound: '会員が見つかりません。画面を読み込み直してください。',
  badFormat: '送信の形式が正しくありません。',
  useAdminLogin: 'このIDは管理者用です。管理者ログインの画面から入ってください。',
  useMemberLogin: 'このIDは一般の会員用です。会員ログインの画面から入ってください。',
  signupClosed: 'ただいま、新しい会員登録は受け付けていません。',
  signupLocked: '登録の操作が続いたため、しばらく時間をおいてからお試しください。',
  mailLocked: '確認メールの送信が続いたため、しばらく時間をおいてからお試しください。',
  badEmail: 'メールアドレスの形が正しくありません。もう一度確かめてください。',
  challengeGone: '時間がたったため、はじめからやり直してください。',
  wrongCode: '確認コードが違います。メールの6けたの数字を確かめてください。',
  codeExpired: 'この確認コードは使えなくなりました。「もう一度送る」を押してください。',
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY,
  login_id TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  status TEXT NOT NULL,
  verifier TEXT NOT NULL,
  created_at INTEGER,
  created_by TEXT,
  pw_changed_at INTEGER,
  last_login_at INTEGER,
  last_seen_at INTEGER,
  progress_rev INTEGER NOT NULL DEFAULT 0,
  summary TEXT,
  summary_at INTEGER,
  joined_on TEXT,
  email TEXT,
  email_verified_at INTEGER,
  via TEXT
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  member_id TEXT NOT NULL,
  created_at INTEGER,
  last_seen_at INTEGER,
  expires_at INTEGER,
  ua TEXT,
  kind TEXT
);
CREATE INDEX IF NOT EXISTS sessions_member ON sessions(member_id);
CREATE TABLE IF NOT EXISTS links (
  id TEXT PRIMARY KEY,
  code_hash TEXT UNIQUE NOT NULL,
  hint TEXT,
  kind TEXT NOT NULL,
  name TEXT,
  role TEXT,
  member_id TEXT,
  created_by TEXT,
  created_at INTEGER,
  expires_at INTEGER,
  used_at INTEGER,
  used_by TEXT,
  revoked_at INTEGER
);
CREATE TABLE IF NOT EXISTS challenges (
  id_hash TEXT PRIMARY KEY,
  purpose TEXT NOT NULL,
  realm TEXT NOT NULL,
  member_id TEXT,
  data TEXT,
  email TEXT,
  email_editable INTEGER NOT NULL DEFAULT 0,
  code_hash TEXT,
  tries INTEGER NOT NULL DEFAULT 0,
  sent_at INTEGER,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
DROP TABLE IF EXISTS failures;
CREATE TABLE IF NOT EXISTS progress (
  member_id TEXT NOT NULL,
  k TEXT NOT NULL,
  v TEXT,
  rev INTEGER NOT NULL,
  updated_at INTEGER,
  PRIMARY KEY (member_id, k)
);
CREATE TABLE IF NOT EXISTS content (
  name TEXT PRIMARY KEY,
  body TEXT NOT NULL,
  rev INTEGER NOT NULL,
  updated_at INTEGER,
  updated_by TEXT
);
`

// ─── Worker と共通の道具 ───

const encoder = new TextEncoder()

// 利用者に見せてよい失敗（status は HTTP の状態）
function fail(status, message) {
  return new Error(`STORE:${status}:${message}`)
}

// RPC で戻ってきた失敗から、HTTP の状態と文面を取り出す（STORE: の印がなければ null）
export function parseStoreError(error) {
  const text = error && typeof error.message === 'string' ? error.message : ''
  const index = text.indexOf('STORE:')
  if (index < 0) return null
  const match = /^STORE:(\d{3}):([\s\S]*)$/.exec(text.slice(index))
  return match ? { status: Number(match[1]), message: match[2] } : null
}

export function b64url(bytes) {
  let binary = ''
  for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index])
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function b64urlDecode(text) {
  const base = text.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(base + '='.repeat((4 - (base.length % 4)) % 4))
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

export const randomToken = (size = 32) => b64url(crypto.getRandomValues(new Uint8Array(size)))

export async function sha256Text(text) {
  return b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(text))))
}

// クッキーの値そのものは保存しない。照合にはこのハッシュを使う
export const hashSessionToken = (token) => sha256Text(`session:${token}`)

// 招待・再設定のコードは、大文字・小文字やハイフン・空白（全角も）の違いを問わない
export const normalizeLinkCode = (value) => String(value ?? '').normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 64)
export const hashLinkCode = (code) => sha256Text(`link:${normalizeLinkCode(code)}`)

export function newLinkCode() {
  let code = ''
  for (const byte of crypto.getRandomValues(new Uint8Array(12))) code += CODE_ALPHABET[byte & 31]
  return code
}

export const formatLinkCode = (code) => code.match(/.{1,4}/g).join('-')

// ブラウザ側（public/login/password.js）と同じ決まり。鍵の salt にも使うので、ここを変えるとログインできなくなる
// 全角で打った英数字も半角と同じに扱う（NFKC）。ログイン画面（public/login/password.js）と同じ手順
export const normalizeLoginId = (value) => (typeof value === 'string' ? value.normalize('NFKC').trim().toLowerCase() : '')

// 確認コード（6 けた）。偏りが出ないよう、100 万の倍数を超えた乱数は引き直す
function newMailCode() {
  const limit = 4294000000
  let value = limit
  while (value >= limit) [value] = crypto.getRandomValues(new Uint32Array(1))
  return String(value % 1000000).padStart(6, '0')
}

// 画面に出す宛先（例: h•••••@example.com）。全部は見せない
function maskEmail(email) {
  const at = email.lastIndexOf('@')
  return `${email.slice(0, 1)}•••••${email.slice(at)}`
}

const hashChallenge = (id) => sha256Text(`challenge:${id}`)

// 長さが同じなら、中身によらず同じ時間で比べる
export function sameText(a, b) {
  const left = encoder.encode(String(a))
  const right = encoder.encode(String(b))
  if (left.byteLength !== right.byteLength) {
    crypto.subtle.timingSafeEqual(left, left)
    return false
  }
  return crypto.subtle.timingSafeEqual(left, right)
}

// 「ログイン中の端末」に出す短い名前（例: iPhone・Safari）
export function deviceLabel(userAgent) {
  const ua = String(userAgent || '').slice(0, 512)
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
    : /CrOS/.test(ua) ? 'Chromebook' : /Macintosh|Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : ''
  const browser = /\bLine\//.test(ua) ? 'LINE' : /Edg(?:A|iOS)?\//.test(ua) ? 'Edge' : /FxiOS\/|Firefox\//.test(ua) ? 'Firefox'
    : /SamsungBrowser\//.test(ua) ? 'Samsung Internet' : /CriOS\/|Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : ''
  if (os && browser) return `${os}・${browser}`
  return os || '不明な端末'
}

// 短い文字列の指紋（ページの ETag 用）。FNV-1a 32 ビット
export function fnv1a(text) {
  let hash = 0x811c9dc5
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

// ─── 入力の確認 ───

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const clock = (now) => (Number.isFinite(now) ? now : Date.now())
// 数え先ごとの失敗の上限（名前の頭で分ける）
function failureLimit(key) {
  if (key.startsWith('login-id:')) return LOGIN_ID_LIMIT
  if (key.startsWith('login-ip:')) return LOGIN_IP_LIMIT
  if (key === SETUP_KEY) return SETUP_LIMIT
  if (key === SIGNUP_ALL_KEY) return SIGNUP_ALL_LIMIT
  if (key.startsWith('mail-to:')) return MAIL_TO_LIMIT
  if (key.startsWith('mail-ip:')) return MAIL_IP_LIMIT
  return LINK_IP_LIMIT
}
// 接続元。IPv6 は同じ /64（ふつうは1つの家・1つの回線）を同じ接続元とみなす（アドレスを変えながらの総当たりを防ぐ）
function cleanIp(ip) {
  const text = String(ip || 'local').trim().toLowerCase().slice(0, 64)
  if (!text.includes(':')) return text
  const [head, tail] = text.split('::')
  const front = head ? head.split(':') : []
  const back = tail === undefined ? [] : tail ? tail.split(':') : []
  const groups = tail === undefined ? front : front.concat(Array(Math.max(0, 8 - front.length - back.length)).fill('0'), back)
  return `${groups.slice(0, 4).map((group) => (group || '0').replace(/^0+(?=.)/, '')).join(':')}::/64`
}
const cleanLabel = (label) => String(label || '不明な端末').replace(INVISIBLE_CHARS, '').slice(0, 40)

function cleanName(value) {
  const name = String(typeof value === 'string' ? value : '').normalize('NFKC').replace(INVISIBLE_CHARS, '').replace(/\s+/g, ' ').trim()
  if (!name) throw fail(400, 'お名前を入力してください。')
  if ([...name].length > 40) throw fail(400, 'お名前は40文字以内で入力してください。')
  return name
}

// 入会した日（YYYY-MM-DD・日本の日付）。はじめは会員登録をした日。登録より前から入会していた会員は、管理者が直せる
const japanDay = (ms) => new Date(ms + 9 * 60 * 60 * 1000).toISOString().slice(0, 10)

function cleanJoinedOn(value, now) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof value === 'string' ? value : '')
  const time = match ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : NaN
  // 2月30日のような、暦にない日も断る
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== value || value < '2000-01-01') throw fail(400, '入会日が正しくありません。')
  if (value > japanDay(now)) throw fail(400, '入会日には、今日までの日付を選んでください。')
  return value
}

function cleanLoginId(value) {
  const loginId = normalizeLoginId(value)
  if (!LOGIN_ID_PATTERN.test(loginId)) throw fail(400, MESSAGES.badLoginId)
  return loginId
}

function cleanEmail(value) {
  const email = (typeof value === 'string' ? value : '').normalize('NFKC').trim().toLowerCase()
  if (!email) throw fail(400, 'メールアドレスを入力してください。')
  if (email.length > 200 || !EMAIL_PATTERN.test(email)) throw fail(400, MESSAGES.badEmail)
  return email
}

const cleanRealm = (value) => (value === 'admin' ? 'admin' : 'member')

function cleanRole(value) {
  if (value !== 'admin' && value !== 'member') throw fail(400, '種類（一般・管理者）の指定が正しくありません。')
  return value
}

function isHttpsUrl(value) {
  try {
    return new URL(value).protocol === 'https:'
  } catch {
    return false
  }
}

// 全体管理で保存する内容を確かめ、保存する形（JSON の文字列）にする（管理者の確認のあとに DO で行う）
function contentEntries(body, now) {
  const { name, body: data } = body
  if (!data || typeof data !== 'object') throw fail(400, '保存する内容の形式が正しくありません。')

  if (name === 'video-site') {
    if (Array.isArray(data) || data.format !== 'meguru-video-site' || !Array.isArray(data.categories) || !Array.isArray(data.topics) || !Array.isArray(data.tasks)) {
      throw fail(400, '動画会員サイトのデータの形式が正しくありません。')
    }
    return [{ name, body: JSON.stringify(data) }]
  }

  if (name === 'learning-books') {
    const valid = Array.isArray(data) && data.every((book) => book && typeof book === 'object' && !Array.isArray(book) && typeof book.id === 'string' && book.id)
    if (!valid) throw fail(400, '学びのページの一覧の形式が正しくありません。')
    // 動画の課題から自動で作られるもの（VIDEO-TASK-）は各端末で作るので、保存しない
    const books = data.filter((book) => !book.id.startsWith('VIDEO-TASK-'))
    // 一般の会員に配るのは公開中のものだけ。編集中の下書きと管理者のメモは外す
    const published = books.filter((book) => book.publicationStatus === 'published').map((book) => {
      const copy = { ...book }
      delete copy.draft
      delete copy.adminMemo
      return copy
    })
    const text = JSON.stringify(books)
    if (utf8Length(text) > MAX_BOOKS_BYTES) throw fail(413, '学びのページの合計が大きすぎるため保存できません（約2MB・日本語でおよそ60万文字まで）。使わなくなったページや下書きを整理してください。')
    return [{ name, body: text }, { name: 'learning-books-public', body: JSON.stringify(published) }]
  }

  if (name === 'video-learning') {
    const vimeoUrl = Array.isArray(data) ? undefined : data.vimeoUrl
    if (typeof vimeoUrl !== 'string' || vimeoUrl.length > 500 || (vimeoUrl !== '' && !isHttpsUrl(vimeoUrl))) {
      throw fail(400, '動画の URL は https:// から始まる形で入力してください（500文字まで）。')
    }
    return [{ name, body: JSON.stringify({ vimeoUrl, updatedAt: new Date(now).toISOString() }) }]
  }

  throw fail(400, '保存先の指定が正しくありません。')
}

// <script> の中に埋め込める JSON にする（</script> や、古いブラウザで改行とみなされる U+2028・U+2029 を逃がす）
const SCRIPT_UNSAFE = new RegExp(`[<${String.fromCharCode(0x2028, 0x2029)}]`, 'g')
export function scriptSafeJson(json) {
  return json.replace(SCRIPT_UNSAFE, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`)
}

// UTF-8 にしたときのバイト数（文字列を作り直さずに数える）
function utf8Length(text) {
  let bytes = text.length
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    if (code >= 0x800) {
      // サロゲートペア（4 バイト）は 2 つの単位で 4 バイト、それ以外は 3 バイト
      bytes += code >= 0xd800 && code <= 0xdbff ? 1 : 2
    } else if (code >= 0x80) {
      bytes += 1
    }
  }
  return bytes
}

// /api/sync の本文（JSON の文字列のまま Worker から届く）を読む
// 本文は Worker から UTF-8 のバイト列のまま届く（文字列にする手間も DO で受け持つ）
function decodeBody(input) {
  if (typeof input === 'string') return input
  if (input instanceof Uint8Array || input instanceof ArrayBuffer) return new TextDecoder().decode(input)
  return ''
}

function parseSyncBody(input) {
  let body
  try {
    body = JSON.parse(decodeBody(input))
  } catch {
    throw fail(400, MESSAGES.badFormat)
  }
  if (!isPlainObject(body)) throw fail(400, MESSAGES.badFormat)
  // 画面を開いたときの会員（ログインしている会員と照らし合わせる）
  const memberId = typeof body.memberId === 'string' ? body.memberId : ''
  const baseRev = Number.isSafeInteger(body.baseRev) && body.baseRev >= 0 ? body.baseRev : 0
  const source = body.items === undefined ? {} : body.items
  if (!isPlainObject(source)) throw fail(400, MESSAGES.badFormat)
  const items = Object.entries(source)
  if (items.length > MAX_SYNC_ITEMS) throw fail(400, '一度に送る記録が多すぎます。')
  for (const [key, value] of items) {
    if (!isProgressKey(key)) throw fail(400, '保存できない名前の記録が含まれています。')
    if (value !== null && typeof value !== 'string') throw fail(400, MESSAGES.badFormat)
  }
  // bases … 鍵ごとの「もとにした版」。無い鍵は確かめない（古い画面から）
  const bases = {}
  if (isPlainObject(body.bases)) {
    for (const [key, value] of Object.entries(body.bases)) if (Number.isSafeInteger(value) && value >= 0) bases[key] = value
  }
  // 要約（管理者の会員一覧に出す）は 16 KB まで。超えたら今回は保存しない
  let summary
  if (isPlainObject(body.summary)) {
    const text = JSON.stringify(body.summary)
    if (text.length <= MAX_SUMMARY_LENGTH) summary = text
  }
  return { memberId, baseRev, items, bases, summary }
}

// 端末の同期クッキー（Worker が読み取った値）。形が崩れていれば null
function cleanClient(client) {
  if (!isPlainObject(client)) return null
  const { memberId, rev, contentRev, role } = client
  if (typeof memberId !== 'string' || !ID_PATTERN.test(memberId)) return null
  if (!Number.isSafeInteger(rev) || rev < 0 || !Number.isSafeInteger(contentRev) || contentRev < 0) return null
  if (role !== 'admin' && role !== 'member') return null
  return { memberId, rev, contentRev, role }
}

// ─── 返す形 ───

const memberPublic = (me) => ({ id: me.id, loginId: me.loginId, name: me.name, role: me.role, status: me.status })

function memberView(row) {
  return {
    id: row.id,
    loginId: row.login_id,
    name: row.name,
    role: row.role,
    status: row.status,
    createdAt: row.created_at ?? null,
    joinedOn: row.joined_on ?? null,
    email: row.email ?? null,
    emailVerified: Boolean(row.email && row.email_verified_at),
    pwChangedAt: row.pw_changed_at ?? null,
    lastLoginAt: row.last_login_at ?? null,
    lastSeenAt: row.last_seen_at ?? null,
  }
}

function linkState(row, now) {
  if (row.revoked_at) return 'revoked'
  if (row.used_at) return 'used'
  if (row.expires_at <= now) return 'expired'
  return 'active'
}

function linkView(row, now) {
  return {
    id: row.id,
    kind: row.kind,
    name: row.kind === 'reset' ? (row.member_name ?? row.name ?? '') : (row.name ?? ''),
    role: row.kind === 'reset' ? (row.member_role ?? row.role) : row.role,
    memberId: row.member_id ?? null,
    loginId: row.kind === 'reset' ? (row.member_login_id ?? null) : null,
    hint: row.hint ?? '',
    createdAt: row.created_at,
    createdBy: row.created_by_name ?? '',
    expiresAt: row.expires_at,
    usedAt: row.used_at ?? null,
    usedBy: row.used_by_name ?? '',
    revokedAt: row.revoked_at ?? null,
    state: linkState(row, now),
  }
}

const SESSION_QUERY = `
  SELECT s.member_id, s.last_seen_at AS session_seen_at, s.expires_at, s.kind,
         m.login_id, m.name, m.role, m.status, m.progress_rev, m.last_seen_at AS member_seen_at, m.joined_on
  FROM sessions s JOIN members m ON m.id = s.member_id
  WHERE s.token_hash = ?`

const LINK_QUERY = `
  SELECT l.*, m.name AS member_name, m.login_id AS member_login_id, m.role AS member_role,
         c.name AS created_by_name, u.name AS used_by_name
  FROM links l
  LEFT JOIN members m ON m.id = l.member_id
  LEFT JOIN members c ON c.id = l.created_by
  LEFT JOIN members u ON u.id = l.used_by`

const UPSERT_PROGRESS = `
  INSERT INTO progress (member_id, k, v, rev, updated_at) VALUES (?, ?, ?, ?, ?)
  ON CONFLICT(member_id, k) DO UPDATE SET v = excluded.v, rev = excluded.rev, updated_at = excluded.updated_at`

// 新しいログイン（クッキーの値とそのハッシュ）。ハッシュの計算は非同期なので、書き込みの前に用意しておく
async function prepareSession() {
  const token = randomToken(32)
  return { token, tokenHash: await hashSessionToken(token) }
}


export class AccountHub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    this.sql = ctx.storage.sql
    this.hmacKey = null
    ctx.blockConcurrencyWhile(async () => {
      this.sql.exec(SCHEMA)
      // 入会した日の欄ができる前からの保存先には、欄を足して、会員登録をした日を入れる
      if (!this.all('PRAGMA table_info(members)').some((column) => column.name === 'joined_on')) {
        this.sql.exec('ALTER TABLE members ADD COLUMN joined_on TEXT')
        for (const row of this.all('SELECT id, created_at FROM members WHERE created_at IS NOT NULL')) {
          this.sql.exec('UPDATE members SET joined_on = ? WHERE id = ?', japanDay(row.created_at), row.id)
        }
      }
      // メールアドレスの欄ができる前からの保存先。via … どこから登録したか（setup・invite・self）
      const memberColumns = new Set(this.all('PRAGMA table_info(members)').map((column) => column.name))
      if (!memberColumns.has('email')) this.sql.exec('ALTER TABLE members ADD COLUMN email TEXT')
      if (!memberColumns.has('email_verified_at')) this.sql.exec('ALTER TABLE members ADD COLUMN email_verified_at INTEGER')
      if (!memberColumns.has('via')) this.sql.exec('ALTER TABLE members ADD COLUMN via TEXT')
      // ログインを会員用と管理者用に分ける前からのログインは、その会員の種類のものとして引き継ぐ（いまの管理者を締め出さない）
      if (!this.all('PRAGMA table_info(sessions)').some((column) => column.name === 'kind')) {
        this.sql.exec('ALTER TABLE sessions ADD COLUMN kind TEXT')
        this.sql.exec('UPDATE sessions SET kind = (SELECT role FROM members WHERE members.id = sessions.member_id)')
      }
    })
  }

  // ─── 小さな道具 ───

  one(query, ...params) {
    return this.sql.exec(query, ...params).toArray()[0] ?? null
  }

  all(query, ...params) {
    return this.sql.exec(query, ...params).toArray()
  }

  kvGet(key) {
    const row = this.one('SELECT v FROM kv WHERE k = ?', key)
    return row ? row.v : null
  }

  kvSet(key, value) {
    this.sql.exec('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', key, value)
  }

  contentRev() {
    return Number(this.kvGet('content_rev')) || 0
  }

  contentRevs() {
    const revs = {}
    for (const row of this.all('SELECT name, rev FROM content')) revs[row.name] = Number(row.rev)
    return revs
  }

  activeAdminCount() {
    return Number(this.one("SELECT COUNT(*) AS n FROM members WHERE role = 'admin' AND status = 'active'").n)
  }

  memberRow(memberId) {
    return typeof memberId === 'string' && ID_PATTERN.test(memberId) ? this.one('SELECT * FROM members WHERE id = ?', memberId) : null
  }

  // ブラウザが作った鍵から、保存・照合に使う値を作る（HMAC-SHA256。鍵の形が違えば null）
  async verifierFor(key) {
    if (typeof key !== 'string' || !KEY_PATTERN.test(key)) return null
    return this.hmac(b64urlDecode(key))
  }

  // サーバーの中の秘密の値（pepper）をかけた値
  async hmac(bytes) {
    if (!this.hmacKey) {
      let pepper = this.kvGet('pepper')
      if (!pepper) {
        this.sql.exec("INSERT OR IGNORE INTO kv (k, v) VALUES ('pepper', ?)", b64url(crypto.getRandomValues(new Uint8Array(32))))
        pepper = this.kvGet('pepper')
      }
      this.hmacKey = await crypto.subtle.importKey('raw', b64urlDecode(pepper), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
    }
    return b64url(new Uint8Array(await crypto.subtle.sign('HMAC', this.hmacKey, bytes)))
  }

  // ─── 設定（会員管理で変えるもの） ───

  // 会員登録の受付。会員管理で一度も変えていなければ、環境の初期値（wrangler.jsonc の SIGNUP_DEFAULT。書いていなければ止めておく）
  signupOpen() {
    const saved = this.kvGet('signup')
    return (saved ?? (this.env.SIGNUP_DEFAULT === 'open' ? 'open' : 'closed')) === 'open'
  }

  // メールの 2 段階認証が働いているか。シークレットを Cloudflare から消すと止まる（メールが送れなくなったときに、締め出されないように）
  twoStep() {
    return mailConfigured(this.env) && this.kvGet('two_step') === 'on'
  }

  settings() {
    return { signupOpen: this.signupOpen(), mailReady: mailConfigured(this.env), twoStep: this.twoStep() }
  }

  // ─── 総当たり対策 ───

  // 失敗の回数はメモリーで数え、5 秒に 1 回まとめて 1 行に書き残す（kv の failures）。
  // 失敗ごとに書くと、だれでも起こせる失敗で書き込みの回数（無料プランは 1 日 10 万行）を使い切られる。
  // 書き残すのは、しばらく使われない DO はメモリーを手放す（10 秒ほどで）ため。間をあけるだけで数え直しにならないように。
  // 数え方は、最初の失敗から 15 分のあいだの回数（過ぎたら 0 から）。
  // guard … 登録のある会員のログインID・初期設定コード全体の数え先。数え先が多すぎるときも忘れない
  failureTable(now) {
    if (!this.failures) {
      this.failures = new Map()
      try {
        const saved = JSON.parse(this.kvGet('failures') || '[]')
        if (Array.isArray(saved)) {
          for (const entry of saved) {
            if (!Array.isArray(entry) || typeof entry[0] !== 'string' || !Number.isFinite(entry[1]) || !Number.isSafeInteger(entry[2]) || entry[2] < 1) continue
            if (entry[1] > now - FAILURE_WINDOW) this.failures.set(entry[0], { start: entry[1], count: entry[2], guard: entry[3] === 1 })
          }
        }
        this.failuresSaved = JSON.stringify(saved)
      } catch {
        // 読めなければ数え直す
      }
    }
    return this.failures
  }

  failureCount(key, now) {
    const table = this.failureTable(now)
    const entry = table.get(key)
    if (!entry) return 0
    if (entry.start <= now - FAILURE_WINDOW) {
      table.delete(key)
      return 0
    }
    return entry.count
  }

  checkLimit(key, limit, message, now) {
    if (this.failureCount(key, now) >= limit) throw fail(429, message)
  }

  noteFailure(key, now, guard = false) {
    const table = this.failureTable(now)
    const entry = this.failureCount(key, now) ? table.get(key) : { start: now, count: 0, guard: false }
    entry.count += 1
    if (guard) entry.guard = true
    // 並び順を「最後に失敗した順」にしておく（多すぎるときに古いものから忘れるため）
    table.delete(key)
    table.set(key, entry)
    if (table.size > FAILURE_KEYS_MAX) this.forgetFailures(now)
    this.saveFailuresSoon()
  }

  clearFailures(key) {
    if (this.failureTable(Date.now()).delete(key)) this.saveFailuresSoon()
  }

  // 数え先が多すぎるとき。期限の過ぎたもの、上限に達していないもの、締め出し中のものの順に、古いものから忘れる。
  // guard のついたもの（登録のある会員の ID など）は忘れない（大量の失敗で、ほかの ID の締め出しを解かれないように）
  forgetFailures(now) {
    const table = this.failures
    const target = Math.floor(FAILURE_KEYS_MAX * 0.9)
    for (const [key, entry] of table) if (entry.start <= now - FAILURE_WINDOW) table.delete(key)
    for (const [key, entry] of table) {
      if (table.size <= target) return
      if (!entry.guard && entry.count < failureLimit(key)) table.delete(key)
    }
    for (const [key, entry] of table) {
      if (table.size <= target) return
      if (!entry.guard) table.delete(key)
    }
  }

  saveFailuresSoon() {
    if (this.failureTimer) return
    this.failureTimer = setTimeout(() => {
      this.failureTimer = null
      this.saveFailures(Date.now())
    }, FAILURE_SAVE_DELAY)
  }

  saveFailures(now) {
    if (!this.failures) return
    const live = []
    for (const [key, entry] of this.failures) if (entry.start > now - FAILURE_WINDOW) live.push([key, entry])
    // 多すぎるときは、会員の ID など（guard）・締め出し中・最近のものの順に残す
    const rank = ([key, entry]) => (entry.guard ? 0 : entry.count >= failureLimit(key) ? 1 : 2)
    const kept = live
      .map((item, index) => ({ item, index }))
      .sort((a, b) => rank(a.item) - rank(b.item) || b.index - a.index)
      .slice(0, FAILURE_SAVE_MAX)
      .map(({ item: [key, entry] }) => [key, entry.start, entry.count, entry.guard ? 1 : 0])
    const text = JSON.stringify(kept)
    if (text === this.failuresSaved) return
    this.touch('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', 'failures', text)
    this.failuresSaved = text
  }

  // 読み込みのついでの記録（最後に使った日時など）。書けなくても（書き込みの上限に達した日など）ページは表示する
  touch(query, ...params) {
    try {
      this.sql.exec(query, ...params)
    } catch (error) {
      console.error('touch failed', error)
    }
  }

  // ─── ログインの確認 ───

  // ログイン中か確かめる（切れていれば 401）。使われたら有効期限を延ばす
  session(tokenHash, now) {
    if (typeof tokenHash !== 'string' || !HASH_PATTERN.test(tokenHash)) throw fail(401, MESSAGES.loginRequired)
    const row = this.one(SESSION_QUERY, tokenHash)
    if (!row) throw fail(401, MESSAGES.loginRequired)
    // ログインの種類（会員ログイン・管理者ログイン）が、いまの会員の種類と違うものは使えない
    if (row.expires_at <= now || row.status !== 'active' || row.kind !== row.role) {
      this.touch('DELETE FROM sessions WHERE token_hash = ?', tokenHash)
      throw fail(401, MESSAGES.loginRequired)
    }
    if (now - row.session_seen_at >= SESSION_TOUCH) {
      this.touch('UPDATE sessions SET last_seen_at = ?, expires_at = ? WHERE token_hash = ?', now, now + SESSION_TTL, tokenHash)
    }
    return {
      id: row.member_id,
      loginId: row.login_id,
      name: row.name,
      role: row.role,
      status: row.status,
      progressRev: Number(row.progress_rev),
      seenAt: row.member_seen_at,
      joinedOn: row.joined_on ?? null,
    }
  }

  admin(tokenHash, now) {
    const me = this.session(tokenHash, now)
    if (me.role !== 'admin') throw fail(403, MESSAGES.adminOnly)
    return me
  }

  touchMember(me, now) {
    if (!me.seenAt || now - me.seenAt >= MEMBER_TOUCH) this.touch('UPDATE members SET last_seen_at = ? WHERE id = ?', now, me.id)
  }

  // kind … 'member'（会員ログイン）か 'admin'（管理者ログイン）。会員の種類と同じもの
  insertSession(prepared, memberId, kind, ua, now) {
    if (Math.random() < 0.05) this.sql.exec('DELETE FROM sessions WHERE expires_at < ?', now)
    this.sql.exec(
      'INSERT INTO sessions (token_hash, member_id, created_at, last_seen_at, expires_at, ua, kind) VALUES (?, ?, ?, ?, ?, ?, ?)',
      prepared.tokenHash, memberId, now, now, now + SESSION_TTL, cleanLabel(ua), kind,
    )
  }

  signedIn(prepared, memberId) {
    const row = this.one('SELECT * FROM members WHERE id = ?', memberId)
    return { token: prepared.token, member: { id: row.id, loginId: row.login_id, name: row.name, role: row.role, status: row.status } }
  }

  // 使える（未使用・期限内・取り消されていない）リンク。発行した人が今も有効な管理者であること。
  // 再設定リンクは、相手の会員が利用中のときだけ
  usableLink(codeHash, now) {
    if (typeof codeHash !== 'string' || !HASH_PATTERN.test(codeHash)) return null
    const link = this.one('SELECT * FROM links WHERE code_hash = ?', codeHash)
    if (!link || link.used_at || link.revoked_at || link.expires_at <= now) return null
    const issuer = link.created_by ? this.one('SELECT role, status FROM members WHERE id = ?', link.created_by) : null
    if (!issuer || issuer.role !== 'admin' || issuer.status !== 'active') return null
    if (link.kind === 'reset') {
      const member = this.one('SELECT id, login_id, name, role, status FROM members WHERE id = ?', link.member_id)
      if (!member || member.status !== 'active') return null
      link.member = member
    }
    return link
  }

  // まだ使われていない再設定リンク（その会員あて）を無効にする
  revokeResetLinks(memberId, now) {
    this.sql.exec("UPDATE links SET revoked_at = ? WHERE kind = 'reset' AND member_id = ? AND used_at IS NULL AND revoked_at IS NULL", now, memberId)
  }

  // その人が発行して、まだ使われていない招待・再設定リンクを無効にする（管理者でなくなったとき）
  revokeLinksBy(memberId, now) {
    this.sql.exec('UPDATE links SET revoked_at = ? WHERE created_by = ? AND used_at IS NULL AND revoked_at IS NULL', now, memberId)
  }

  // ─── 誰でも呼べるもの（Worker の /api/auth/ から） ───

  // ログイン・登録の画面の表示に使う。会員ログイン（memberHash）と管理者ログイン（adminHash）を別々に返す。
  // 種類を分ける前のログインは会員のクッキーに入っているので、見つかった会員の種類で振り分ける
  status(memberHash = null, adminHash = null, now = Date.now()) {
    now = clock(now)
    const found = { member: null, admin: null }
    for (const hash of [adminHash, memberHash]) {
      if (!hash) continue
      try {
        const me = this.session(hash, now)
        if (!found[me.role]) found[me.role] = memberPublic(me)
      } catch (error) {
        if (!parseStoreError(error)) throw error
      }
    }
    return { hasAdmin: this.activeAdminCount() > 0, ...found, signupOpen: this.signupOpen(), twoStep: this.twoStep() }
  }

  // ページを開いたとき（HTML）。会員の確認に加え、端末に足りない学習の記録と全体の内容を返す。
  // json はページに埋め込む __MEGURU_BOOT__ の中身（JSON の文字列）
  pageBoot(tokenHash, client, now) {
    now = clock(now)
    const me = this.session(tokenHash, now)
    this.touchMember(me, now)
    const known = cleanClient(client)

    // 学習の記録: 端末が持っている版（同期クッキー）との差分だけを送る
    let mode
    let rows
    if (!known || known.memberId !== me.id || known.rev > me.progressRev) {
      mode = 'full'
      rows = this.all('SELECT k, v, rev FROM progress WHERE member_id = ? AND v IS NOT NULL', me.id)
    } else if (known.rev === me.progressRev) {
      mode = 'none'
      rows = []
    } else {
      mode = 'delta'
      rows = this.all('SELECT k, v, rev FROM progress WHERE member_id = ? AND rev > ?', me.id, known.rev)
    }
    // revs … 鍵ごとの版。端末は、変更を送るときに「どの版をもとに変えたか」を添える（ほかの端末の新しい変更を古い画面で上書きしないため）
    const items = {}
    const revs = {}
    for (const row of rows) {
      items[row.k] = row.v
      revs[row.k] = Number(row.rev)
    }

    // 全体の内容: 版が変わったとき（または種類が変わったとき）だけ中身を送る。行がなければ送らない（端末の内容をそのまま使う）
    // 全件を送るとき（はじめての端末・別の会員の記録が残る端末）も送り直す。
    // 学びのページの一覧（大きくなる）はここには入れない。Worker が別のスクリプト（/meguru/shared-books.js?v=版）として読み込ませ、
    // ブラウザがその版を覚えておく（ページを開くたびに送らない・CPU の上限 10 ms に収める）
    // revs … 内容ごとの版（管理者が保存するときに、どの版をもとに編集したかを添える）
    const contentRev = this.contentRev()
    const contentRevs = this.contentRevs()
    const content = { rev: contentRev, revs: contentRevs }
    if (mode === 'full' || known.contentRev !== contentRev || known.role !== me.role) {
      content.items = {}
      const video = this.one("SELECT body FROM content WHERE name = 'video-learning'")
      if (video) content.items['video-learning'] = video.body
    }

    const member = { id: me.id, loginId: me.loginId, name: me.name, role: me.role, joinedOn: me.joinedOn }
    // <script> にそのまま埋め込める形にしてから返す（大きな記録の書き換えを、CPU の上限が 10 ms の Worker でしないように）
    // now … サーバーの時刻。端末の時計はずれていることがあるので、日数を数えるもの（学びの書のほこり）は、これに合わせる
    const json = scriptSafeJson(JSON.stringify({ v: 1, now, member, progress: { rev: me.progressRev, mode, items, revs }, content, syncVersion: SYNC_VERSION }))
    // booksRev・videoSiteRev … Worker がページに読み込ませるスクリプトの URL に付ける版（まだ保存されていなければ null）
    const rev = (name) => (Object.prototype.hasOwnProperty.call(contentRevs, name) ? contentRevs[name] : null)
    return { member: memberPublic(me), json, booksRev: rev('learning-books'), videoSiteRev: rev('video-site') }
  }

  // 全員共通の学びのページ（/meguru/shared-books.js）。ログインの確認と読み出しを 1 回で行う。
  // 管理者には下書きを含む一覧、一般の会員には公開中のものだけ
  sharedBooksFor(tokenHash, now) {
    const me = this.session(tokenHash, clock(now))
    const name = me.role === 'admin' ? 'learning-books' : 'learning-books-public'
    const row = this.one('SELECT body, rev FROM content WHERE name = ?', name)
    // body は <script> にそのまま埋め込める形（JSON の配列）
    return { member: memberPublic(me), body: row ? scriptSafeJson(row.body) : null, rev: row ? Number(row.rev) : null }
  }

  // 会員管理のページ（/admin/）を開いたとき。学習の記録は埋め込まない
  // （同じブラウザで一般の会員としても見ているとき、その会員の記録を管理者のもので書きかえないように）
  adminPage(tokenHash, now) {
    now = clock(now)
    const me = this.admin(tokenHash, now)
    this.touchMember(me, now)
    const video = this.one("SELECT rev FROM content WHERE name = 'video-site'")
    return { member: memberPublic(me), videoSiteRev: video ? Number(video.rev) : null }
  }

  // スクリプト・動画などを返す前の確認（Worker が 60 秒覚えておく）
  auth(tokenHash, now) {
    return { member: memberPublic(this.session(tokenHash, clock(now))) }
  }

  // realm … 'member'（会員ログイン /login/）か 'admin'（管理者ログイン /admin/login/）
  async login(loginId, key, realm, ip, ua, now) {
    now = clock(now)
    realm = cleanRealm(realm)
    const id = normalizeLoginId(loginId).slice(0, 64)
    const verifier = await this.verifierFor(key)
    const prepared = await prepareSession()
    const challenge = await this.prepareChallenge()
    // ここから先は await しない（照合から書き込みまでを、ほかのリクエストに割り込まれずに行う）
    const idKey = `login-id:${id}`
    const ipKey = `login-ip:${cleanIp(ip)}`
    this.checkLimit(idKey, LOGIN_ID_LIMIT, MESSAGES.loginLocked, now)
    this.checkLimit(ipKey, LOGIN_IP_LIMIT, MESSAGES.loginLocked, now)
    // 登録のない ID・形の違う鍵・利用停止中でも、同じ手順と同じ返事にする（ID があるかどうかを悟られない）
    const row = LOGIN_ID_PATTERN.test(id) ? this.one('SELECT id, role, verifier, status FROM members WHERE login_id = ?', id) : null
    const matched = sameText(row ? row.verifier : DUMMY_VERIFIER, verifier || DUMMY_VERIFIER)
    if (!row || !verifier || !matched || row.status !== 'active') {
      this.noteFailure(idKey, now, Boolean(row))
      this.noteFailure(ipKey, now)
      throw fail(401, MESSAGES.wrongLogin)
    }
    // 入口が違うとき（パスワードが合っている本人にだけ伝わる）。ログインはさせない
    if (row.role !== realm) throw fail(403, realm === 'admin' ? MESSAGES.useMemberLogin : MESSAGES.useAdminLogin)
    return this.startSession(prepared, challenge, row.id, ip, ua, now)
  }

  // パスワード（または再設定リンク）を確かめたあと。2 段階認証が働いていれば確認コードを待ち、なければそのままログインする
  startSession(prepared, challenge, memberId, ip, ua, now) {
    const row = this.one('SELECT id, role, email, email_verified_at, pw_changed_at FROM members WHERE id = ?', memberId)
    if (this.twoStep()) {
      // メールアドレスがまだない会員は、次の画面で登録する（このときだけ、宛先を画面から決められる）
      return this.openChallenge(challenge, {
        purpose: 'login', realm: row.role, memberId: row.id, email: row.email || null, editable: !row.email, data: { pw: row.pw_changed_at ?? null },
      }, ip, now)
    }
    return this.ctx.storage.transactionSync(() => {
      this.sql.exec('UPDATE members SET last_login_at = ?, last_seen_at = ? WHERE id = ?', now, now, row.id)
      this.insertSession(prepared, row.id, row.role, ua, now)
      return this.signedIn(prepared, row.id)
    })
  }

  // ─── メールの確認コード ───
  // 画面には「控え」（id。32 バイトの乱数）だけを渡し、メールで届いた 6 けたのコードと合わせて送ってもらう。
  // メールを送るのは Worker（返事の mail の宛先とコードを使う。画面には返さない）

  async prepareChallenge() {
    const id = randomToken(32)
    const code = newMailCode()
    return { id, code, idHash: await hashChallenge(id), codeHash: await this.hmac(encoder.encode(`mail-code:${id}:${code}`)) }
  }

  async challengeHashes(id, code) {
    const cleanId = typeof id === 'string' && TOKEN_PATTERN.test(id) ? id : ''
    const digits = String(typeof code === 'string' ? code : '').normalize('NFKC').replace(/[^0-9]/g, '').slice(0, 12)
    return { idHash: await hashChallenge(cleanId), codeHash: await this.hmac(encoder.encode(`mail-code:${cleanId}:${digits}`)) }
  }

  // 送ってよいか確かめ、送った数を数える（同じ宛先・同じ接続元・会員登録の 1 日分）
  countMail(email, purpose, ip, now) {
    const toKey = `mail-to:${email}`
    const ipKey = `mail-ip:${cleanIp(ip)}`
    this.checkLimit(toKey, MAIL_TO_LIMIT, MESSAGES.mailLocked, now)
    this.checkLimit(ipKey, MAIL_IP_LIMIT, MESSAGES.mailLocked, now)
    if (purpose === 'register') {
      const today = japanDay(now)
      const [day, count] = String(this.kvGet('signup_mail') || '').split(':')
      const sent = day === today ? Number(count) || 0 : 0
      if (sent >= SIGNUP_MAIL_DAY) throw fail(429, '今日の会員登録の受付は、上限に達しました。明日またお試しください。')
      this.kvSet('signup_mail', `${today}:${sent + 1}`)
    }
    this.noteFailure(toKey, now)
    this.noteFailure(ipKey, now)
  }

  openChallenge(prepared, { purpose, realm, memberId = null, email, editable, data = {} }, ip, now) {
    if (email) this.countMail(email, purpose, ip, now)
    this.sql.exec('DELETE FROM challenges WHERE expires_at < ?', now)
    this.sql.exec(
      `INSERT INTO challenges (id_hash, purpose, realm, member_id, data, email, email_editable, code_hash, tries, sent_at, created_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
      prepared.idHash, purpose, realm, memberId, JSON.stringify(data), email, editable ? 1 : 0, email ? prepared.codeHash : null, email ? now : null, now, now + CHALLENGE_TTL,
    )
    return this.challengeReply(prepared, { purpose, realm, email, editable })
  }

  challengeReply(prepared, { purpose, realm, email, editable }) {
    return {
      verify: { id: prepared.id, to: email ? maskEmail(email) : '', needEmail: !email, editable: Boolean(editable), realm },
      mail: email ? { to: email, code: prepared.code, purpose, realm } : null,
    }
  }

  // コードを送り直す。メールアドレスがまだない会員・登録の途中・書き間違えたときは、宛先も受け取る
  async sendChallenge(id, email, ip, now) {
    now = clock(now)
    const code = newMailCode()
    const cleanId = typeof id === 'string' && TOKEN_PATTERN.test(id) ? id : ''
    const idHash = await hashChallenge(cleanId)
    const codeHash = await this.hmac(encoder.encode(`mail-code:${cleanId}:${code}`))
    const row = this.one('SELECT * FROM challenges WHERE id_hash = ?', idHash)
    if (!row || row.expires_at <= now) throw fail(410, MESSAGES.challengeGone)
    const editable = row.email_editable === 1
    let to = row.email
    if (email) {
      const next = cleanEmail(email)
      // すでに登録のある会員の宛先は、画面からは変えられない（パスワードを知った他人が、自分のアドレスへ送らせないように）
      if (!editable && next !== row.email) throw fail(403, 'メールアドレスの変更は、管理者にお問い合わせください。')
      to = next
    }
    if (!to) throw fail(400, 'メールアドレスを入力してください。')
    if (to === row.email && row.sent_at && now - row.sent_at < CODE_RESEND_WAIT) throw fail(429, '送ったばかりです。30秒ほど待ってから、もう一度お試しください。')
    this.countMail(to, row.purpose, ip, now)
    this.sql.exec('UPDATE challenges SET email = ?, code_hash = ?, tries = 0, sent_at = ? WHERE id_hash = ?', to, codeHash, now, idHash)
    return this.challengeReply({ id: cleanId, code }, { purpose: row.purpose, realm: row.realm, email: to, editable })
  }

  // コードを照合する。合っていれば控えの行を返す（まだ消さない）。違えば回数を数えて断る
  matchChallenge(idHash, codeHash, ip, now) {
    const ipKey = `code-ip:${cleanIp(ip)}`
    this.checkLimit(ipKey, CODE_LIMIT, MESSAGES.codeLocked, now)
    const row = this.one('SELECT * FROM challenges WHERE id_hash = ?', idHash)
    if (!row || row.expires_at <= now) throw fail(410, MESSAGES.challengeGone)
    const whoKey = `code-id:${row.member_id || row.email}`
    this.checkLimit(whoKey, CODE_LIMIT, MESSAGES.codeLocked, now)
    if (!row.code_hash || !row.sent_at || now - row.sent_at > CODE_TTL || row.tries >= CODE_TRIES) throw fail(400, MESSAGES.codeExpired)
    if (!sameText(row.code_hash, codeHash)) {
      this.sql.exec('UPDATE challenges SET tries = tries + 1 WHERE id_hash = ?', idHash)
      this.noteFailure(ipKey, now)
      this.noteFailure(whoKey, now, Boolean(row.member_id))
      throw fail(400, row.tries + 1 >= CODE_TRIES ? MESSAGES.codeExpired : MESSAGES.wrongCode)
    }
    return row
  }

  // 確認コードの入力（ログイン・登録）
  async verifyChallenge(id, code, ip, ua, now) {
    now = clock(now)
    const { idHash, codeHash } = await this.challengeHashes(id, code)
    const prepared = await prepareSession()
    const row = this.matchChallenge(idHash, codeHash, ip, now)
    let data = {}
    try { data = JSON.parse(row.data || '{}') } catch { data = {} }
    if (row.purpose === 'register') {
      this.checkNewMember(data, row.email, true, now)
      return this.ctx.storage.transactionSync(() => {
        this.sql.exec('DELETE FROM challenges WHERE id_hash = ?', idHash)
        return this.createMember(prepared, data, row.email, true, ua, now)
      })
    }
    if (row.purpose !== 'login') throw fail(400, MESSAGES.challengeGone)
    const member = this.memberRow(row.member_id)
    // コードを待っているあいだに、利用停止・種類の変更・パスワードの変更があれば、はじめから
    if (!member || member.status !== 'active' || member.role !== row.realm || (member.pw_changed_at ?? null) !== (data.pw ?? null)) throw fail(410, MESSAGES.challengeGone)
    return this.ctx.storage.transactionSync(() => {
      this.sql.exec('DELETE FROM challenges WHERE id_hash = ?', idHash)
      this.sql.exec(
        'UPDATE members SET email = ?, email_verified_at = COALESCE(email_verified_at, ?), last_login_at = ?, last_seen_at = ? WHERE id = ?',
        row.email, now, now, now, member.id,
      )
      this.insertSession(prepared, member.id, member.role, ua, now)
      return this.signedIn(prepared, member.id)
    })
  }

  // ─── 新しい会員 ───

  // 入力（名前・ログインID・パスワードの鍵・メールアドレス）を確かめて、登録の控えにする
  async newMemberData(name, loginId, key) {
    const cleanedName = cleanName(name)
    const id = cleanLoginId(loginId)
    const verifier = await this.verifierFor(key)
    if (!verifier) throw fail(400, MESSAGES.badKey)
    return { name: cleanedName, loginId: id, verifier }
  }

  // 登録してよいか（送信のときと、確認コードを入力したときの 2 回確かめる）
  checkNewMember(data, email, verified, now) {
    if (data.via === 'setup' && this.activeAdminCount() > 0) throw fail(409, '管理者はすでに登録されています。ログインしてください。')
    if (data.via === 'self' && !this.signupOpen()) throw fail(403, MESSAGES.signupClosed)
    if (data.via === 'invite') {
      const link = this.one('SELECT code_hash FROM links WHERE id = ?', data.linkId)
      if (!link || !this.usableLink(link.code_hash, now)) throw fail(400, MESSAGES.badLink)
    }
    if (this.one('SELECT id FROM members WHERE login_id = ?', data.loginId)) throw fail(409, MESSAGES.loginIdTaken)
    // 同じメールアドレスの一般の会員がいるとき。アドレスの持ち主だと確かめられた人にだけ伝える（登録の有無を他人に調べられないように）
    if (verified && data.via === 'self' && this.one("SELECT id FROM members WHERE email = ? AND role = 'member' AND email_verified_at IS NOT NULL", email)) {
      throw fail(409, 'このメールアドレスは、すでに登録されています。会員ログインの画面から入ってください。')
    }
  }

  createMember(prepared, data, email, verified, ua, now) {
    const memberId = randomToken(16)
    const role = data.role === 'admin' ? 'admin' : 'member'
    this.sql.exec(
      `INSERT INTO members (id, login_id, name, role, status, verifier, created_at, created_by, pw_changed_at, last_login_at, last_seen_at, joined_on, email, email_verified_at, via)
       VALUES (?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      memberId, data.loginId, data.name, role, data.verifier, now, data.createdBy ?? null, now, now, now, japanDay(now), email, verified ? now : null, data.via,
    )
    if (data.linkId) this.sql.exec('UPDATE links SET used_at = ?, used_by = ? WHERE id = ?', now, memberId, data.linkId)
    this.insertSession(prepared, memberId, role, ua, now)
    return this.signedIn(prepared, memberId)
  }

  // 登録の送信（初期設定・招待・登録画面に共通）。2 段階認証が働いていれば、アドレスの確認が済んでから会員になる
  startRegistration(prepared, challenge, data, email, ip, ua, now) {
    this.checkNewMember(data, email, false, now)
    if (this.twoStep()) {
      return this.openChallenge(challenge, { purpose: 'register', realm: data.role === 'admin' ? 'admin' : 'member', email, editable: true, data }, ip, now)
    }
    return this.ctx.storage.transactionSync(() => this.createMember(prepared, data, email, false, ua, now))
  }

  // 登録画面（/register/）から、招待なしで一般の会員になる
  async register(input, ip, ua, now) {
    now = clock(now)
    const source = isPlainObject(input) ? input : {}
    if (!this.signupOpen()) throw fail(403, MESSAGES.signupClosed)
    const ipKey = `signup-ip:${cleanIp(ip)}`
    this.checkLimit(ipKey, SIGNUP_IP_LIMIT, MESSAGES.signupLocked, now)
    this.checkLimit(SIGNUP_ALL_KEY, SIGNUP_ALL_LIMIT, MESSAGES.signupLocked, now)
    const data = await this.newMemberData(source.name, source.loginId, source.key)
    const email = cleanEmail(source.email)
    const prepared = await prepareSession()
    const challenge = await this.prepareChallenge()
    // 送信の数を数える（ログインIDが使われているかの問い合わせも含む。ほかの会員のIDを調べ続けられないように）
    this.checkLimit(ipKey, SIGNUP_IP_LIMIT, MESSAGES.signupLocked, now)
    this.noteFailure(ipKey, now)
    this.noteFailure(SIGNUP_ALL_KEY, now, true)
    return this.startRegistration(prepared, challenge, { ...data, role: 'member', via: 'self' }, email, ip, ua, now)
  }

  // 最初の管理者を登録する（有効な管理者が 1 人もいないときだけ）。初期設定コード（ADMIN_SETUP_CODE）は Worker が照合し、
  // 結果（codeOk）だけが届く。失敗が続いた接続元は、正しいコードでも、ほかの入力を調べる前に断る（総当たりの手がかりを出さない）
  async setupAdmin(codeOk, input, ip, ua, now) {
    now = clock(now)
    const source = isPlainObject(input) ? input : {}
    const limitKey = `link-ip:${cleanIp(ip)}`
    this.checkLimit(limitKey, LINK_IP_LIMIT, MESSAGES.codeLocked, now)
    this.checkLimit(SETUP_KEY, SETUP_LIMIT, MESSAGES.codeLocked, now)
    if (codeOk !== true) {
      this.noteFailure(limitKey, now)
      this.noteFailure(SETUP_KEY, now, true)
      throw fail(403, '初期設定コードが違います。')
    }
    const data = await this.newMemberData(source.name, source.loginId, source.key)
    const email = cleanEmail(source.email)
    const prepared = await prepareSession()
    const challenge = await this.prepareChallenge()
    return this.startRegistration(prepared, challenge, { ...data, role: 'admin', via: 'setup' }, email, ip, ua, now)
  }

  // 招待・再設定リンクのコードを調べる（ログイン画面が、登録・再設定の画面を出す前に呼ぶ）
  checkLink(codeHash, ip, now) {
    now = clock(now)
    const key = `link-ip:${cleanIp(ip)}`
    this.checkLimit(key, LINK_IP_LIMIT, MESSAGES.codeLocked, now)
    const link = this.usableLink(codeHash, now)
    if (!link) {
      this.noteFailure(key, now)
      throw fail(400, MESSAGES.badLink)
    }
    if (link.kind === 'reset') return { kind: 'reset', name: link.member.name, role: link.member.role, loginId: link.member.login_id }
    return { kind: 'invite', name: link.name, role: link.role }
  }

  // 招待リンクから会員になる
  async redeemInvite(codeHash, input, ip, ua, now) {
    now = clock(now)
    const source = isPlainObject(input) ? input : {}
    const data = await this.newMemberData(source.name, source.loginId, source.key)
    const email = cleanEmail(source.email)
    const prepared = await prepareSession()
    const challenge = await this.prepareChallenge()
    const limitKey = `link-ip:${cleanIp(ip)}`
    this.checkLimit(limitKey, LINK_IP_LIMIT, MESSAGES.codeLocked, now)
    const link = this.usableLink(codeHash, now)
    if (!link || link.kind !== 'invite') {
      this.noteFailure(limitKey, now)
      throw fail(400, MESSAGES.badLink)
    }
    // 使われているIDかどうかの問い合わせも失敗として数える（招待リンクで、ほかの会員のIDを調べ続けられないように）
    if (this.one('SELECT id FROM members WHERE login_id = ?', data.loginId)) {
      this.noteFailure(limitKey, now)
      throw fail(409, MESSAGES.loginIdTaken)
    }
    const role = link.role === 'admin' ? 'admin' : 'member'
    return this.startRegistration(prepared, challenge, { ...data, role, via: 'invite', linkId: link.id, createdBy: link.created_by }, email, ip, ua, now)
  }

  // 再設定リンクで新しいパスワードにする。ほかの端末のログインはすべて終わらせ、この端末だけログインする
  // （2 段階認証が働いていれば、確認コードを入力してからログイン）
  async redeemReset(codeHash, key, ip, ua, now) {
    now = clock(now)
    const verifier = await this.verifierFor(key)
    if (!verifier) throw fail(400, MESSAGES.badKey)
    const prepared = await prepareSession()
    const challenge = await this.prepareChallenge()
    const limitKey = `link-ip:${cleanIp(ip)}`
    this.checkLimit(limitKey, LINK_IP_LIMIT, MESSAGES.codeLocked, now)
    const link = this.usableLink(codeHash, now)
    if (!link || link.kind !== 'reset') {
      this.noteFailure(limitKey, now)
      throw fail(400, MESSAGES.badLink)
    }
    const member = link.member
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('UPDATE members SET verifier = ?, pw_changed_at = ? WHERE id = ?', verifier, now, member.id)
      this.sql.exec('DELETE FROM sessions WHERE member_id = ?', member.id)
      this.sql.exec('DELETE FROM challenges WHERE member_id = ?', member.id)
      this.sql.exec('UPDATE links SET used_at = ?, used_by = ? WHERE id = ?', now, member.id, link.id)
    })
    // 本人と確かめられたので、このIDのログインの失敗の記録は消す（すぐにログインできるように）
    this.clearFailures(`login-id:${member.login_id}`)
    return this.startSession(prepared, challenge, member.id, ip, ua, now)
  }

  logout(tokenHash) {
    if (typeof tokenHash === 'string' && HASH_PATTERN.test(tokenHash)) this.sql.exec('DELETE FROM sessions WHERE token_hash = ?', tokenHash)
    return { ok: true }
  }

  // ─── 会員本人のもの（/api/account・/api/sync） ───

  account(tokenHash, now) {
    now = clock(now)
    const me = this.session(tokenHash, now)
    const sessions = this.all(
      'SELECT token_hash, created_at, last_seen_at, ua FROM sessions WHERE member_id = ? AND expires_at > ? ORDER BY last_seen_at DESC',
      me.id, now,
    ).map((row) => ({
      id: row.token_hash.slice(0, 8),
      current: row.token_hash === tokenHash,
      createdAt: row.created_at,
      lastSeenAt: row.last_seen_at,
      ua: row.ua || '不明な端末',
    }))
    return { me: memberView(this.memberRow(me.id)), sessions }
  }

  updateMe(tokenHash, changes, now) {
    now = clock(now)
    const me = this.session(tokenHash, now)
    const name = cleanName(isPlainObject(changes) ? changes.name : '')
    this.sql.exec('UPDATE members SET name = ? WHERE id = ?', name, me.id)
    return { me: memberView(this.memberRow(me.id)) }
  }

  // パスワードの変更。今のパスワードの間違いはログインの失敗として数える。ほかの端末はログアウトさせる
  async changePassword(tokenHash, currentKey, newKey, now) {
    now = clock(now)
    const current = await this.verifierFor(currentKey)
    const next = await this.verifierFor(newKey)
    if (!current || !next) throw fail(400, MESSAGES.badKey)
    const me = this.session(tokenHash, now)
    const idKey = `login-id:${me.loginId}`
    this.checkLimit(idKey, LOGIN_ID_LIMIT, MESSAGES.loginLocked, now)
    const row = this.one('SELECT verifier FROM members WHERE id = ?', me.id)
    if (!sameText(row.verifier, current)) {
      this.noteFailure(idKey, now, true)
      throw fail(400, MESSAGES.wrongCurrent)
    }
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('UPDATE members SET verifier = ?, pw_changed_at = ? WHERE id = ?', next, now, me.id)
      this.sql.exec('DELETE FROM sessions WHERE member_id = ? AND token_hash != ?', me.id, tokenHash)
      // 自分でパスワードを変えたら、まだ使っていない再設定リンクは無効にする（送ったメッセージが他人に見られても使えない）
      this.revokeResetLinks(me.id, now)
    })
    return { ok: true }
  }

  logoutOthers(tokenHash, now) {
    const me = this.session(tokenHash, clock(now))
    this.sql.exec('DELETE FROM sessions WHERE member_id = ? AND token_hash != ?', me.id, tokenHash)
    return { ok: true }
  }

  // 端末の学習の記録を受け取り、端末がまだ知らない変更（ほかの端末からのもの）を返す。
  // 本文も返事も JSON の文字列のまま受け渡す（Worker で数 MB の JSON を読み書きしないため）
  sync(tokenHash, bodyText, now) {
    now = clock(now)
    const me = this.session(tokenHash, now)
    const input = parseSyncBody(bodyText)
    // ログアウトや別の会員のログインのあとに残った古い画面からの送信。いまの会員の記録には入れない
    if (input.memberId !== me.id) throw fail(409, '別の会員の画面です。ページを読み込み直してください。')
    return this.ctx.storage.transactionSync(() => {
      const incoming = new Set(input.items.map(([key]) => key))
      const current = Number(this.one('SELECT progress_rev FROM members WHERE id = ?', me.id).progress_rev)
      // 端末の版がサーバーより新しいのは、記録を消したあとだけ。そのときは全部を「まだ知らない」として返す
      const base = input.baseRev <= current ? input.baseRev : 0
      let rev = current
      const revs = {}
      const conflicts = {}
      // 保存できなかった鍵（too-large … 1 つで上限を超える・full … 会員ごとの合計の上限を超える）。
      // 送られてきたほかの鍵は保存する。端末は断られた鍵を手元に残し、しばらくおいてから送り直す
      const rejected = {}
      const writes = []
      for (const [key, value] of input.items) {
        const size = typeof value === 'string' ? utf8Length(value) : 0
        if (size > MAX_VALUE_BYTES) { rejected[key] = 'too-large'; continue }
        // 同じ値なら書き込まない（SQLite の中で比べるので、大きな値も取り出さずに済む。octet_length は大きさだけを返す）
        const stored = this.one('SELECT (v IS ?) AS same, rev, octet_length(v) AS n FROM progress WHERE member_id = ? AND k = ?', value, me.id, key)
        if (stored && stored.same) { revs[key] = Number(stored.rev); continue }
        // 端末がもとにした版より新しい変更（ほかの端末から）がある。古い画面の内容で上書きせず、サーバーの値を返す
        if (stored && Object.prototype.hasOwnProperty.call(input.bases, key) && Number(stored.rev) > input.bases[key]) {
          const latest = this.one('SELECT v FROM progress WHERE member_id = ? AND k = ?', me.id, key)
          conflicts[key] = { v: latest.v, rev: Number(stored.rev) }
          continue
        }
        writes.push({ key, value, grow: size - (stored ? Number(stored.n) || 0 : 0) })
      }
      // 合計の上限。小さくなるもの（消すものを含む）を先に、ほかは送られてきた順に保存し、上限を超える分だけを断る
      let total = Number(this.one('SELECT COALESCE(SUM(octet_length(v)), 0) AS n FROM progress WHERE member_id = ? AND v IS NOT NULL', me.id).n) || 0
      writes.sort((a, b) => (a.grow > 0) - (b.grow > 0))
      for (const { key, value, grow } of writes) {
        if (grow > 0 && total + grow > MAX_PROGRESS_BYTES) { rejected[key] = 'full'; continue }
        total += grow
        rev += 1
        this.sql.exec(UPSERT_PROGRESS, me.id, key, value, rev, now)
        revs[key] = rev
      }
      const missed = {}
      for (const row of this.all('SELECT k, v, rev FROM progress WHERE member_id = ? AND rev > ?', me.id, base)) {
        if (!incoming.has(row.k)) {
          missed[row.k] = row.v
          revs[row.k] = Number(row.rev)
        }
      }
      const sets = []
      const params = []
      if (rev !== current) { sets.push('progress_rev = ?'); params.push(rev) }
      if (input.summary !== undefined) { sets.push('summary = ?', 'summary_at = ?'); params.push(input.summary, now) }
      if (!me.seenAt || now - me.seenAt >= MEMBER_TOUCH) { sets.push('last_seen_at = ?'); params.push(now) }
      if (sets.length) this.sql.exec(`UPDATE members SET ${sets.join(', ')} WHERE id = ?`, ...params, me.id)
      // 学びの書をサーバーの値で書き直したときは、端末が手元の共通の学びのページ（shared-books.js で受け取ったもの）を入れ直す
      return JSON.stringify({ rev, missed, revs, conflicts, rejected })
    })
  }

  // ─── 管理者だけのもの（/api/admin/） ───

  // 会員一覧・発行したリンク。要約は保存してある JSON の文字列をそのまま埋め込む（読み直さない）
  // siteHash … 同じブラウザで、一般の会員としてもログインしているとき（サイトはそちらの会員として開くので、画面で知らせる）
  adminOverview(tokenHash, siteHash, now) {
    now = clock(now)
    const me = this.admin(tokenHash, now)
    let siteMember = null
    if (siteHash && siteHash !== tokenHash) {
      try { siteMember = memberPublic(this.session(siteHash, now)) } catch (error) { if (!parseStoreError(error)) throw error }
    }
    const own = this.memberRow(me.id)
    const since = now - 30 * DAY
    const members = this.all(
      `SELECT m.*, c.name AS created_by_name,
              (SELECT COUNT(*) FROM sessions s WHERE s.member_id = m.id AND s.expires_at > ?) AS session_count
       FROM members m LEFT JOIN members c ON c.id = m.created_by
       ORDER BY m.created_at, m.id`,
      now,
    ).map((row) => {
      const view = JSON.stringify({
        ...memberView(row),
        createdBy: row.created_by_name ?? '',
        via: row.via ?? null,
        summaryAt: row.summary_at ?? null,
        sessionCount: Number(row.session_count),
      })
      const summary = typeof row.summary === 'string' && row.summary.startsWith('{') ? row.summary : 'null'
      return `${view.slice(0, -1)},"summary":${summary}}`
    })
    const links = this.all(
      `${LINK_QUERY}
       WHERE (l.used_at IS NULL AND l.revoked_at IS NULL AND l.expires_at > ?)
          OR l.used_at > ? OR l.revoked_at > ? OR (l.expires_at > ? AND l.expires_at <= ?)
       ORDER BY l.created_at DESC
       LIMIT 300`,
      now, since, since, since, now,
    ).map((row) => linkView(row, now))
    const head = JSON.stringify({
      me: { ...memberPublic(me), email: own.email ?? null, emailVerified: Boolean(own.email && own.email_verified_at) },
      siteMember,
      settings: this.settings(),
    })
    return `${head.slice(0, -1)},"members":[${members.join(',')}],"links":${JSON.stringify(links)}}`
  }

  // 会員登録の受付を始める・止める（/register/）
  adminSetSignup(tokenHash, open, now) {
    this.admin(tokenHash, clock(now))
    if (typeof open !== 'boolean') throw fail(400, MESSAGES.badFormat)
    this.kvSet('signup', open ? 'open' : 'closed')
    return { settings: this.settings() }
  }

  // 2 段階認証を始める前の確認。管理者本人のアドレスにコードを送る（届くことを確かめてから始めるので、締め出されない）。
  // 始めたあとに使えば、自分のメールアドレスの変更になる
  async adminStartTwoStep(tokenHash, email, ip, now) {
    now = clock(now)
    const address = cleanEmail(email)
    const prepared = await this.prepareChallenge()
    const me = this.admin(tokenHash, now)
    if (!mailConfigured(this.env)) throw fail(400, '送信用のメールがまだ設定されていません。Cloudflare の管理画面で MAIL_USER と MAIL_PASSWORD を設定してください。')
    return this.openChallenge(prepared, { purpose: 'twostep', realm: 'admin', memberId: me.id, email: address, editable: true }, ip, now)
  }

  async adminConfirmTwoStep(tokenHash, id, code, ip, now) {
    now = clock(now)
    const { idHash, codeHash } = await this.challengeHashes(id, code)
    const me = this.admin(tokenHash, now)
    const row = this.matchChallenge(idHash, codeHash, ip, now)
    if (row.purpose !== 'twostep' || row.member_id !== me.id) throw fail(400, MESSAGES.challengeGone)
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('DELETE FROM challenges WHERE id_hash = ?', idHash)
      this.sql.exec('UPDATE members SET email = ?, email_verified_at = ? WHERE id = ?', row.email, now, me.id)
      this.kvSet('two_step', 'on')
    })
    return { settings: this.settings() }
  }

  // 2 段階認証を止める（ログインは ID とパスワードだけに戻る）
  adminStopTwoStep(tokenHash, now) {
    this.admin(tokenHash, clock(now))
    this.kvSet('two_step', 'off')
    return { settings: this.settings() }
  }

  // 招待リンク。コードは Worker が作り、ここにはハッシュと末尾 4 文字（見分け用）だけを残す
  async adminCreateInvite(tokenHash, input, code, now) {
    now = clock(now)
    const normalized = normalizeLinkCode(code)
    if (normalized.length !== 12) throw new Error('invite code must have 12 characters')
    const codeHash = await hashLinkCode(normalized)
    const me = this.admin(tokenHash, now)
    const options = isPlainObject(input) ? input : {}
    const name = cleanName(options.name)
    const role = options.role === undefined ? 'member' : cleanRole(options.role)
    const days = INVITE_DAYS.includes(Number(options.days)) ? Number(options.days) : DEFAULT_INVITE_DAYS
    const id = randomToken(12)
    const expiresAt = now + days * DAY
    this.sql.exec(
      `INSERT INTO links (id, code_hash, hint, kind, name, role, member_id, created_by, created_at, expires_at)
       VALUES (?, ?, ?, 'invite', ?, ?, NULL, ?, ?, ?)`,
      id, codeHash, normalized.slice(-4), name, role, me.id, now, expiresAt,
    )
    return { id, role, expiresAt }
  }

  // パスワード再設定リンク（3 日間）。同じ会員の、まだ使っていない再設定リンクは取り消す（最新の 1 つだけ使える）
  async adminCreateReset(tokenHash, memberId, code, now) {
    now = clock(now)
    const normalized = normalizeLinkCode(code)
    if (normalized.length !== 12) throw new Error('reset code must have 12 characters')
    const codeHash = await hashLinkCode(normalized)
    const me = this.admin(tokenHash, now)
    return this.ctx.storage.transactionSync(() => {
      const target = this.memberRow(memberId)
      if (!target) throw fail(404, MESSAGES.memberNotFound)
      if (target.status !== 'active') throw fail(400, '利用を止めている会員には発行できません。先に利用を再開してください。')
      this.sql.exec(
        "UPDATE links SET revoked_at = ? WHERE kind = 'reset' AND member_id = ? AND used_at IS NULL AND revoked_at IS NULL",
        now, target.id,
      )
      const id = randomToken(12)
      const expiresAt = now + RESET_TTL
      this.sql.exec(
        `INSERT INTO links (id, code_hash, hint, kind, name, role, member_id, created_by, created_at, expires_at)
         VALUES (?, ?, ?, 'reset', ?, ?, ?, ?, ?, ?)`,
        id, codeHash, normalized.slice(-4), target.name, target.role, target.id, me.id, now, expiresAt,
      )
      return { id, role: target.role, expiresAt }
    })
  }

  adminRevokeLink(tokenHash, linkId, now) {
    now = clock(now)
    this.admin(tokenHash, now)
    const link = typeof linkId === 'string' && ID_PATTERN.test(linkId) ? this.one('SELECT id, used_at FROM links WHERE id = ?', linkId) : null
    if (!link) throw fail(404, 'リンクが見つかりません。画面を読み込み直してください。')
    if (link.used_at) throw fail(400, '使用済みのリンクは取り消せません。')
    this.sql.exec('UPDATE links SET revoked_at = COALESCE(revoked_at, ?) WHERE id = ?', now, link.id)
    return { ok: true }
  }

  // 種類・利用状態・名前の変更。自分の種類と状態は変えられない。有効な管理者が 0 人になる変更は取り消す
  adminUpdateMember(tokenHash, memberId, changes, now) {
    now = clock(now)
    const me = this.admin(tokenHash, now)
    const input = isPlainObject(changes) ? changes : {}
    const role = input.role === undefined ? undefined : cleanRole(input.role)
    let status
    if (input.status !== undefined) {
      if (input.status !== 'active' && input.status !== 'disabled') throw fail(400, '利用状態の指定が正しくありません。')
      status = input.status
    }
    const name = input.name === undefined ? undefined : cleanName(input.name)
    const joinedOn = input.joinedOn === undefined ? undefined : cleanJoinedOn(input.joinedOn, now)
    // 空にすると、次のログインのときに本人が登録し直す
    const email = input.email === undefined ? undefined : input.email === '' ? '' : cleanEmail(input.email)
    return this.ctx.storage.transactionSync(() => {
      const target = this.memberRow(memberId)
      if (!target) throw fail(404, MESSAGES.memberNotFound)
      if (target.id === me.id && ((role && role !== target.role) || (status && status !== target.status))) {
        throw fail(400, 'ご自身の種類や利用状態は変更できません。ほかの管理者に頼んでください。')
      }
      // 自分のアドレスは、確認コードが届くことを確かめてから変える（書き間違いで、自分が入れなくならないように）
      if (target.id === me.id && email !== undefined) throw fail(400, 'ご自身のメールアドレスは「メールの2段階認証」の欄で変えてください。')
      if (role && role !== target.role) {
        this.sql.exec('UPDATE members SET role = ? WHERE id = ?', role, target.id)
        // 会員用と管理者用でログインが分かれているので、種類が変わったらログインし直してもらう
        this.sql.exec('DELETE FROM sessions WHERE member_id = ?', target.id)
        this.sql.exec('DELETE FROM challenges WHERE member_id = ?', target.id)
      }
      if (status) {
        this.sql.exec('UPDATE members SET status = ? WHERE id = ?', status, target.id)
        // 利用を止めたら、その会員のログインをすべて終わらせ、その会員あての再設定リンクも無効にする
        if (status === 'disabled') {
          this.sql.exec('DELETE FROM sessions WHERE member_id = ?', target.id)
          this.sql.exec('DELETE FROM challenges WHERE member_id = ?', target.id)
          this.revokeResetLinks(target.id, now)
        }
      }
      // 管理者でなくなった（一般会員にした・利用を止めた）ら、その人が発行してまだ使われていないリンクを無効にする
      if (target.role === 'admin' && (role === 'member' || status === 'disabled')) this.revokeLinksBy(target.id, now)
      if (name) this.sql.exec('UPDATE members SET name = ? WHERE id = ?', name, target.id)
      if (joinedOn) this.sql.exec('UPDATE members SET joined_on = ? WHERE id = ?', joinedOn, target.id)
      if (email !== undefined && email !== (target.email ?? '')) {
        this.sql.exec('UPDATE members SET email = ?, email_verified_at = NULL WHERE id = ?', email || null, target.id)
        this.sql.exec('DELETE FROM challenges WHERE member_id = ?', target.id)
      }
      if (this.activeAdminCount() === 0) throw fail(409, '管理者が1人もいなくなるため、変更できません。')
      return { member: memberView(this.memberRow(target.id)) }
    })
  }

  // 会員の削除。ログイン・学習の記録・その会員あてのリンクもいっしょに消す
  adminDeleteMember(tokenHash, memberId, now) {
    now = clock(now)
    const me = this.admin(tokenHash, now)
    return this.ctx.storage.transactionSync(() => {
      const target = this.memberRow(memberId)
      if (!target) throw fail(404, MESSAGES.memberNotFound)
      if (target.id === me.id) throw fail(400, 'ご自身は削除できません。ほかの管理者に頼んでください。')
      this.sql.exec('DELETE FROM sessions WHERE member_id = ?', target.id)
      this.sql.exec('DELETE FROM challenges WHERE member_id = ?', target.id)
      this.sql.exec('DELETE FROM progress WHERE member_id = ?', target.id)
      this.sql.exec('DELETE FROM links WHERE member_id = ?', target.id)
      this.revokeLinksBy(target.id, now)
      this.sql.exec('DELETE FROM members WHERE id = ?', target.id)
      if (this.activeAdminCount() === 0) throw fail(409, '管理者が1人もいなくなるため、削除できません。')
      return { ok: true }
    })
  }

  // 学習の記録をはじめからにする。すべてを「消した」印に変え（新しい版を付ける）、端末にも消すよう伝わるようにする
  adminResetProgress(tokenHash, memberId, now) {
    now = clock(now)
    this.admin(tokenHash, now)
    return this.ctx.storage.transactionSync(() => {
      const target = this.memberRow(memberId)
      if (!target) throw fail(404, MESSAGES.memberNotFound)
      const rev = Number(target.progress_rev) + 1
      this.sql.exec('UPDATE progress SET v = NULL, rev = ?, updated_at = ? WHERE member_id = ? AND v IS NOT NULL', rev, now, target.id)
      this.sql.exec('UPDATE members SET progress_rev = ?, summary = NULL, summary_at = NULL WHERE id = ?', rev, target.id)
      return { ok: true }
    })
  }

  // 会員ごとの詳しい画面（要約と、保存している記録の一覧）
  adminMemberProgress(tokenHash, memberId, now = Date.now()) {
    now = clock(now)
    this.admin(tokenHash, now)
    const target = this.memberRow(memberId)
    if (!target) throw fail(404, MESSAGES.memberNotFound)
    let summary = null
    try {
      summary = target.summary ? JSON.parse(target.summary) : null
    } catch {
      summary = null
    }
    const keys = this.all(
      'SELECT k, length(v) AS size, rev, updated_at FROM progress WHERE member_id = ? AND v IS NOT NULL ORDER BY k',
      target.id,
    ).map((row) => ({ k: row.k, size: Number(row.size), rev: row.rev, updatedAt: row.updated_at }))
    return { member: { ...memberView(target), summaryAt: target.summary_at ?? null, progressRev: Number(target.progress_rev) }, summary, keys }
  }

  // 全体の内容（/meguru/video-site-data.js など）。knownRev が今の版と同じなら、中身を省く（304 用）
  contentGet(name, knownRev = null) {
    if (!CONTENT_NAMES.includes(name)) return null
    const meta = this.one('SELECT rev, updated_at FROM content WHERE name = ?', name)
    if (!meta) return null
    if (knownRev !== null && Number(knownRev) === meta.rev) return { rev: meta.rev, updatedAt: meta.updated_at, notModified: true }
    return { body: this.one('SELECT body FROM content WHERE name = ?', name).body, rev: meta.rev, updatedAt: meta.updated_at }
  }

  // 全体管理での保存。entries は [{ name, body(JSON の文字列) }]。まとめて 1 つの版にする
  // 全体管理の保存（/api/admin/content の本文を、JSON の文字列のまま受け取る）。管理者でなければ、読む前に断る
  adminPutContentText(tokenHash, input, now) {
    now = clock(now)
    this.admin(tokenHash, now)
    let body
    try {
      body = JSON.parse(decodeBody(input) || '{}')
    } catch {
      throw fail(400, MESSAGES.badFormat)
    }
    if (!isPlainObject(body)) throw fail(400, MESSAGES.badFormat)
    const entries = contentEntries(body, now)
    // 編集をはじめたときの内容の版。これより新しい保存があれば断る（古い画面で上書きしない）
    if (Number.isSafeInteger(body.baseRev) && body.baseRev >= 0) entries[0].baseRev = body.baseRev
    return this.adminPutContent(tokenHash, entries, now)
  }

  adminPutContent(tokenHash, entries, now) {
    now = clock(now)
    const me = this.admin(tokenHash, now)
    if (!Array.isArray(entries) || !entries.length || entries.length > CONTENT_NAMES.length) throw fail(400, MESSAGES.badFormat)
    for (const entry of entries) {
      if (!isPlainObject(entry) || !CONTENT_NAMES.includes(entry.name) || typeof entry.body !== 'string') throw fail(400, MESSAGES.badFormat)
      if (entry.body.length > MAX_CONTENT_LENGTH) throw fail(413, '保存する内容が大きすぎます。')
    }
    return this.ctx.storage.transactionSync(() => {
      // 編集をはじめたときの版（baseRev）より新しい保存がある（ほかの管理者・別のタブ）。古い一覧で上書きしない
      const main = entries[0]
      if (Number.isSafeInteger(main.baseRev) && main.baseRev >= 0) {
        const row = this.one('SELECT rev FROM content WHERE name = ?', main.name)
        if (row && Number(row.rev) > main.baseRev) {
          throw fail(409, 'ほかの管理者（または別のタブ）が先に保存した内容があります。ページを読み込み直して、最新の内容で編集し直してください。')
        }
      }
      const rev = this.contentRev() + 1
      this.kvSet('content_rev', String(rev))
      for (const entry of entries) {
        this.sql.exec(
          `INSERT INTO content (name, body, rev, updated_at, updated_by) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(name) DO UPDATE SET body = excluded.body, rev = excluded.rev, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
          entry.name, entry.body, rev, now, me.id,
        )
      }
      return { rev, updatedAt: now }
    })
  }
}
