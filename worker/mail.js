// 確認コードのメールを送る（Gmail の SMTP。Workers の TCP 接続を使うので、独自ドメインや新しい契約はいらない）。
//
// Cloudflare の管理画面で、次の 2 つを「シークレット」として設定する（docs/accounts.md）。どちらもこのファイルや設定ファイルには書かない。
//   MAIL_USER     … 送信に使う Gmail のアドレス
//   MAIL_PASSWORD … その Google アカウントの「アプリ パスワード」（16 文字。ふだんのパスワードではない）
// 個人の Gmail から送れるのは 1 日 500 通まで。独自ドメインをつないだあとは、Cloudflare のメール送信に替えられる。

import { connect } from 'cloudflare:sockets'

const HOST = 'smtp.gmail.com'
const PORT = 465 // 最初から TLS（Workers から 25 番には接続できない）
const TIMEOUT = 15 * 1000
const FROM_NAME = 'めぐるマネーサロン'

const encoder = new TextEncoder()
const text = (value) => (typeof value === 'string' ? value.trim() : '')

// アプリ パスワードは「abcd efgh ijkl mnop」のように空白入りで表示されるので、空白は除いて使う
const mailUser = (env) => text(env.MAIL_USER)
const mailPassword = (env) => text(env.MAIL_PASSWORD).replace(/\s+/g, '')

// 送信の設定（2 つのシークレット）がそろっているか
export const mailConfigured = (env) => Boolean(mailUser(env) && mailPassword(env))

function base64(bytes) {
  let binary = ''
  for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index])
  return btoa(binary)
}
const base64Text = (value) => base64(encoder.encode(value))
// 日本語の件名・差出人名（1 つの「=?UTF-8?B?…?=」は 75 文字までなので、12 文字ずつに分ける）
const encodedWords = (value) => (Array.from(value).join('').match(/.{1,12}/gu) || []).map((part) => `=?UTF-8?B?${base64Text(part)}?=`).join('\r\n ')
// 「.」が続くなど、そのままでは使えない古い携帯メールのアドレスは引用符で囲む
function smtpAddress(address) {
  const at = address.lastIndexOf('@')
  const local = address.slice(0, at)
  return /^\.|\.\.|\.$/.test(local) ? `"${local}"${address.slice(at)}` : address
}

// 手元の試験だけ：自分のパソコンの中の受け口（127.0.0.1:ポート）へ、暗号化なしで送る。それ以外の宛先は使わない
function mailServer(env) {
  const local = /^127\.0\.0\.1:(\d{2,5})$/.exec(text(env.MAIL_TEST_SERVER))
  return local ? { hostname: '127.0.0.1', port: Number(local[1]), secureTransport: 'off' } : { hostname: HOST, port: PORT, secureTransport: 'on' }
}

export class MailError extends Error {
  constructor(message, reason) {
    super(message)
    this.reason = reason // 'auth' … アドレスかアプリ パスワードが違う / 'address' … 宛先に送れない / 'connect' … そのほか
  }
}

async function converse(socket, env, { to, subject, body }) {
  const reader = socket.readable.getReader()
  const writer = socket.writable.getWriter()
  const decoder = new TextDecoder()
  const user = mailUser(env)
  let buffer = ''

  // 応答は「250-…」が続き、「250 …」（4 文字目が空白）で終わる
  async function reply() {
    for (;;) {
      const match = /^(?:\d{3}-[^\n]*\n)*(\d{3})(?: [^\n]*)?\r?\n/.exec(buffer)
      if (match) {
        buffer = buffer.slice(match[0].length)
        return Number(match[1])
      }
      const { done, value } = await reader.read()
      if (done) throw new MailError('connection closed', 'connect')
      buffer += decoder.decode(value, { stream: true })
      if (buffer.length > 65536) throw new MailError('reply too long', 'connect')
    }
  }
  async function command(line, expected, reason = 'connect') {
    if (line !== null) await writer.write(encoder.encode(`${line}\r\n`))
    const code = await reply()
    if (code !== expected) throw new MailError(`smtp ${code}`, reason)
  }

  await command(null, 220)
  await command('EHLO [127.0.0.1]', 250)
  await command(`AUTH PLAIN ${base64Text(`\0${user}\0${mailPassword(env)}`)}`, 235, 'auth')
  await command(`MAIL FROM:<${user}>`, 250)
  await command(`RCPT TO:<${smtpAddress(to)}>`, 250, 'address')
  await command('DATA', 354)
  const message = [
    `From: ${encodedWords(FROM_NAME)} <${user}>`,
    `To: <${smtpAddress(to)}>`,
    `Subject: ${encodedWords(subject)}`,
    `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${crypto.randomUUID()}@${user.slice(user.lastIndexOf('@') + 1)}>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    'Auto-Submitted: auto-generated',
    '',
    // base64 の行は「.」で始まらないので、行頭の「.」を重ねる処理はいらない
    ...(base64Text(body).match(/.{1,76}/g) || []),
    '.',
  ].join('\r\n')
  await command(message, 250)
  // 送信はここで受け付けられている。お別れのあいさつの失敗は気にしない
  try { await writer.write(encoder.encode('QUIT\r\n')) } catch { /* 送信は済んでいる */ }
}

// 1 通送る。送れなければ MailError。宛先は accounts.js の cleanEmail で確かめたもの（改行などは入らない）
export async function sendMail(env, message) {
  if (!mailConfigured(env)) throw new MailError('not configured', 'auth')
  const { hostname, port, secureTransport } = mailServer(env)
  let socket = null
  let timer = null
  try {
    socket = connect({ hostname, port }, { secureTransport, allowHalfOpen: false })
    // 時間切れのあとに閉じたときの失敗を、未処理のエラーにしない
    socket.closed.catch(() => {})
    const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new MailError('timeout', 'connect')), TIMEOUT) })
    const work = converse(socket, env, message)
    work.catch(() => {})
    await Promise.race([work, timeout])
  } catch (error) {
    throw error instanceof MailError ? error : new MailError(String(error && error.message ? error.message : error), 'connect')
  } finally {
    clearTimeout(timer)
    if (socket) try { socket.close().catch(() => {}) } catch { /* 閉じるだけ */ }
  }
}

// ─── 確認コードのメール ───

const PURPOSES = {
  login: { member: ['ログインの確認コード', '会員ログインの確認コードです。'], admin: ['【管理者】ログインの確認コード', '管理者ログインの確認コードです。'] },
  register: { member: ['会員登録の確認コード', '会員登録の確認コードです。'], admin: ['【管理者】登録の確認コード', '管理者の登録の確認コードです。'] },
  twostep: { admin: ['【管理者】2段階認証の確認コード', '2段階認証をはじめるための確認コードです。'] },
}

export function codeMail({ to, code, purpose, realm }) {
  const texts = PURPOSES[purpose] || PURPOSES.login
  const [subject, lead] = texts[realm] || texts.admin
  return {
    to,
    subject: `${subject}｜めぐるマネーサロン`,
    body: [
      lead,
      '',
      `確認コード： ${code}`,
      '',
      '画面にこの6けたの数字を入力してください。10分間使えます。',
      'このコードは、だれにも教えないでください。サロンの運営者がおたずねすることもありません。',
      '',
      purpose === 'register'
        ? 'お心当たりがないときは、このメールを消してください。入力しなければ、登録はされません。'
        : 'お心当たりがないときは、だれかがパスワードを知っているおそれがあります。パスワードの変更を運営者にご相談ください。',
      '',
      'めぐるマネーサロン',
      '（このメールは自動で送っています）',
      '',
    ].join('\r\n'),
  }
}
