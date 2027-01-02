// めぐるマネーサロンの Worker。
//
// 1. サイト全体を、ログインした会員だけが見られるようにする
//    ・ページ・スクリプト・動画と音声は、ログイン中の会員にだけ返す。ログインしていない人のページは /login/ へ案内する。
//    ・会員登録（/register/）・会員ログイン（/login/）・管理者ログイン（/admin/login/）は、だれでも開ける。
//    ・会員管理（/admin/）と管理の API は、管理者ログインで入った人だけ。クッキーも会員ログインとは別
//      （同じブラウザで、管理者として会員管理を開いたまま、一般の会員としてサイトを見られる）。
//    ・画像・CSS・フォントは wrangler.jsonc の assets.run_worker_first で Worker を通さず直接配信する（無料・無制限）。
//    ・会員の記録は Durable Object「AccountHub」（worker/accounts.js）にある。1 回の HTTP リクエストで呼ぶのは 1 回だけ
//      （無料プランは DO の呼び出しが 1 日 10 万回まで）。スクリプトなどの確認結果は、この Worker の中で 60 秒覚えておく。
//    ・ページ（HTML）には、その会員の情報と、端末に足りない学習の記録を <head> の先頭に埋め込む（window.__MEGURU_BOOT__）。
//      端末側の public/meguru/account-sync.js が、ページのスクリプトより先に localStorage へ反映する。
//    ・本番（最上位の設定）にはまだ AccountHub がない。そのあいだは会員向けのページに「準備中」（503）を返す。
//
// 2. 会員の API（/api/auth/・/api/account・/api/sync・/api/admin/）。下の handleApi を参照。
//    メールの確認コードは、DO が作って覚え、ここから送る（worker/mail.js。接続を待つあいだ DO を動かしたままにしない）
//
// 3. 動画・音声ファイルの「部分読み込み（Range リクエスト）」に 206 で応える
//    Cloudflare の静的アセット配信は Range に対応しておらず、常に 200 でファイル全体を返す。
//    iPhone などの Safari は、部分読み込みできない動画・音声を再生できないことがある
//    （Cloudflare 公式ドキュメント「Static Assets: Billing and limitations」の Range requests を参照）。
//
// 4. /api/push/ は通知（worker/notify.js）の窓口。朝と夜の通知は Cron（scheduled）から送る。

import { codeMail, sendMail } from './mail.js'
import { handlePushApi, sendScheduledEcho } from './notify.js'
import {
  SYNC_VERSION, TOKEN_PATTERN, deviceLabel, formatLinkCode, hashLinkCode, hashSessionToken, newLinkCode, parseStoreError,
} from './accounts.js'

export { NotifyHub } from './notify.js'
export { AccountHub } from './accounts.js'

const SESSION_COOKIE = '__Host-meguru_session' // 会員ログイン
const ADMIN_COOKIE = '__Host-meguru_admin' // 管理者ログイン
const SYNC_COOKIE = '__Host-meguru_sync'
const SESSION_MAX_AGE = 60 * 24 * 60 * 60 // クッキーも 60 日（サーバー側の有効期限は、使うたびに延びる）
const AUTH_CACHE_TTL = 60 * 1000
const AUTH_CACHE_MAX = 2000
const SMALL_BODY = 64 * 1024
const LARGE_BODY = 3.5 * 1024 * 1024 // 学習の記録（/api/sync）だけ（端末は 1 回 3,000,000 バイトまでに分けて送る）
const CONTENT_BODY = 4 * 1024 * 1024 // 全体の内容（/api/admin/content）。読み解くのは DO
const SHARED_BOOKS = '/meguru/shared-books.js'
const RANGE_PATTERN = /^bytes=(\d*)-(\d*)$/
const MEDIA_PATTERN = /\.(mp4|webm|mp3)$/i
const MEMBER_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/
const PUBLIC_FILES = new Set(['/sw.js', '/manifest.webmanifest'])
// 画面を移っても音が止まらない「置き場」（public/sound-shell/index.html。docs/sound-shell.md）。false にすると、だれにも使わない
const SOUND_SHELL_ON = true
const SOUND_SHELL = '/sound-shell/'
// 置き場の中で開いたページの <head> のはじめに入れる。外側へたどって置き場を見つけ、音の手わたしを受ける（見つからなければ、何もしない）
const SOUND_SHELL_HOOK = '<script>try{for(let w=window;w!==w.parent;){w=w.parent;if(w.meguruSoundShell){w.meguruSoundShell.enter(window);break}}}catch{}</script>'
// だれでも開けるページ（登録・ログイン）と、その部品
const ENTRANCES = [
  { path: '/login', realm: 'member', home: '/' },
  { path: '/register', realm: 'member', home: '/' },
  { path: '/admin/login', realm: 'admin', home: '/admin/' },
]
const VIDEO_SITE_DATA = '/meguru/video-site-data.js'

const MESSAGES = {
  notReady: '会員機能の準備中です（設定が必要です）',
  serverError: 'サーバーで問題が起きました。時間をおいてもう一度お試しください。',
  loginRequired: 'ログインが必要です。もう一度ログインしてください。',
  adminOnly: '管理者だけが使える機能です。',
  adminLoginRequired: '管理者ログインが必要です。管理者ログインの画面から、もう一度入ってください。',
  mailFailed: '確認コードのメールを送れませんでした。時間をおいて「もう一度送る」を押してください。',
  mailAddress: 'このメールアドレスには送れませんでした。書き間違いがないか確かめてください。',
  mailSetting: '送信用のメールにログインできませんでした。Cloudflare の MAIL_USER（Gmail のアドレス）と MAIL_PASSWORD（アプリ パスワード）を確かめてください。',
  badFormat: '送信の形式が正しくありません。',
  tooLarge: '送信の内容が大きすぎます。',
  otherSite: 'このサイトの画面から操作してください。',
  notFound: '見つかりません。',
}

// 同じ Worker（isolate）の中で、ログインの確認結果を 60 秒覚えておく（スクリプトや動画のたびに DO を呼ばない）。
// 覚えるのは確認できたものだけ。利用停止・ログアウトは、DO を通る API とページの表示には、すぐに効く
const authCache = new Map()

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(sendScheduledEcho(event, env))
  },

  async fetch(request, env) {
    const url = new URL(request.url)
    try {
      if (url.pathname.startsWith('/api/')) return await handleApi(request, env, url)
      const entrance = ENTRANCES.find(({ path }) => url.pathname === path || url.pathname.startsWith(`${path}/`))
      if ((entrance || isAdminPath(url.pathname)) && isFramed(request)) return breakOut(request)
      if (entrance) return await serveEntrance(request, env, url, entrance)
      if (isPageRequest(request) && url.pathname.startsWith(SOUND_SHELL)) return finish(redirect('/'), request) // 置き場だけを、じかに開いても意味がない
      if (PUBLIC_FILES.has(url.pathname)) return finish(await env.ASSETS.fetch(request), request)
      if (!env.ACCOUNTS) return notReady(request)
      return await serveGated(request, env, url)
    } catch (error) {
      console.error(error)
      // ページを開いたときは、文字だけの画面ではなく案内のページを出す
      if (isPageRequest(request)) return messagePage(request, 500, 'ページを表示できませんでした', MESSAGES.serverError)
      return finish(textResponse(MESSAGES.serverError, 500), request)
    }
  },
}

// ─── 会員かどうか ───

function accounts(env) {
  return env.ACCOUNTS.get(env.ACCOUNTS.idFromName('accounts'))
}

function readCookie(request, name) {
  const header = request.headers.get('Cookie') || ''
  for (const part of header.split(';')) {
    const index = part.indexOf('=')
    if (index > 0 && part.slice(0, index).trim() === name) return part.slice(index + 1).trim()
  }
  return ''
}

function cookieToken(request, name) {
  const token = readCookie(request, name)
  return TOKEN_PATTERN.test(token) ? token : ''
}
const memberToken = (request) => cookieToken(request, SESSION_COOKIE)
const adminToken = (request) => cookieToken(request, ADMIN_COOKIE)
// サイト（すみか・学び・アカウント）で使うログイン。会員ログインがあればそれ、なければ管理者ログイン
const siteToken = (request) => memberToken(request) || adminToken(request)
// 管理（会員管理・全体管理の保存）で使うログイン。ログインを分ける前からの管理者は会員用のクッキーに入っているので、それも見る
// （管理者かどうかは DO が確かめる。一般の会員のログインでは通らない）
const manageToken = (request) => adminToken(request) || memberToken(request)

// 端末が持っている記録の版（account-sync.js が書く __Host-meguru_sync=<会員ID>.<記録の版>.<内容の版>.<種類>）
function readSyncCookie(request) {
  const parts = readCookie(request, SYNC_COOKIE).split('.')
  if (parts.length !== 4) return null
  const [memberId, rev, contentRev, role] = parts
  if (!MEMBER_ID_PATTERN.test(memberId) || !/^\d{1,15}$/.test(rev) || !/^\d{1,15}$/.test(contentRev)) return null
  if (role !== 'admin' && role !== 'member') return null
  return { memberId, rev: Number(rev), contentRev: Number(contentRev), role }
}

function rememberMember(tokenHash, member) {
  if (!member || member.status !== 'active') return
  const now = Date.now()
  authCache.delete(tokenHash)
  authCache.set(tokenHash, { member, until: now + AUTH_CACHE_TTL })
  if (authCache.size > AUTH_CACHE_MAX) {
    // 期限切れを消し、それでも多ければ古いものから消す（Map は入れた順に並ぶ）
    for (const [key, value] of authCache) if (value.until <= now) authCache.delete(key)
    for (const key of authCache.keys()) {
      if (authCache.size <= AUTH_CACHE_MAX * 0.75) break
      authCache.delete(key)
    }
  }
}

// その会員の、覚えているログインを忘れる（利用停止・削除・パスワード変更のあと）
function forgetMember(memberId, exceptHash = '') {
  for (const [key, value] of authCache) if (value.member.id === memberId && key !== exceptHash) authCache.delete(key)
}

// スクリプトや動画のための確認。覚えていなければ DO に聞く（1 回）。ログインしていなければ null
async function cachedMember(env, tokenHash) {
  const now = Date.now()
  const hit = authCache.get(tokenHash)
  if (hit && hit.until > now) return hit.member
  authCache.delete(tokenHash)
  try {
    const { member } = await accounts(env).auth(tokenHash, now)
    rememberMember(tokenHash, member)
    return member
  } catch (error) {
    if (parseStoreError(error)?.status === 401) return null
    throw error
  }
}

// ページを開くリクエストか（スクリプトや画像の読み込みではなく）
function isPageRequest(request) {
  if (request.method !== 'GET') return false
  const dest = request.headers.get('Sec-Fetch-Dest')
  if (dest) return dest === 'document' || dest === 'iframe' || dest === 'frame'
  return (request.headers.get('Accept') || '').includes('text/html')
}

const isFramed = (request) => request.method === 'GET' && request.headers.get('Sec-Fetch-Dest') === 'iframe'

// 住所の ?shell=on・?shell=off（ほかのことばは、書いていないのと同じ）
const askedShell = (url) => /^(?:on|off)$/.exec(url.searchParams.get('shell') || '')?.[0]

// 音の置き場を使うか。Safari の仕組み（WebKit）で動くブラウザで、ページを画面ぜんたいに開くときだけ。iPhone・iPad はどのブラウザも、Mac は Safari など。
// iPad は Mac と名のることが多いので、Mac と名のるものは、WebKit で、Chrome の仲間でないかを見る（Mac の Chrome・Edge・Firefox は使わない）。
// ほかのブラウザは、一度ふれたら、同じサイトの次のページでも音を許すので要らない。?shell=off を付けて開くと、その端末では使わない（?shell=on で戻す）
function wantsSoundShell(request, url) {
  if (!SOUND_SHELL_ON || request.headers.get('Sec-Fetch-Dest') !== 'document') return false
  const choice = askedShell(url) || /(?:^|;\s*)meguru_shell=(on|off)(?:;|$)/.exec(request.headers.get('Cookie') || '')?.[1]
  if (choice === 'off') return false
  const agent = request.headers.get('User-Agent') || ''
  return /iPhone|iPad|iPod/.test(agent) || (/Macintosh.*AppleWebKit\//.test(agent) && !/Chrom(?:e|ium)\//.test(agent))
}

// ?shell=off・?shell=on で選んだほうを、この端末で覚えておく
function soundShellChoice(url) {
  const choice = askedShell(url)
  return choice ? [`meguru_shell=${choice}; Path=/; Secure; SameSite=Lax; Max-Age=${choice === 'off' ? SESSION_MAX_AGE : 0}`] : []
}

const isAdminPath = (path) => path === '/admin' || path.startsWith('/admin/')
const isHtml = (response) => (response.headers.get('Content-Type') || '').toLowerCase().startsWith('text/html')

// ログイン後に戻る先。このサイトの中のパスだけ（//example.com や /\example.com、ログイン画面自体は不可）
function safeNext(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return ''
  // 制御文字・空白・バックスラッシュ・ASCII 以外を含むものは使わない（ブラウザが別の URL に読み替えるおそれがある）
  if (!/^[\x21-\x7e]+$/.test(value) || value.includes('\\')) return ''
  if (/^\/(?:login|register|admin\/login)(?:[/?#]|$)/i.test(value)) return ''
  return value.slice(0, 1000)
}

// ログインの画面。管理のページと、管理者ログインで見ていた人は、管理者の入口へ
const loginUrl = (url, admin = isAdminPath(url.pathname)) => `${admin ? '/admin/login/' : '/login/'}?next=${encodeURIComponent(url.pathname + url.search)}`

function redirect(location, cookies = []) {
  const response = new Response(null, { status: 302, headers: { Location: location, 'Cache-Control': 'no-store' } })
  for (const cookie of cookies) response.headers.append('Set-Cookie', cookie)
  return response
}

const tokenCookie = (name, token) => `${name}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_MAX_AGE}`
const clearedCookie = (name) => `${name}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`
// ログインできたときのクッキー（管理者は管理者用、一般の会員は会員用）
const signedInCookie = (result) => tokenCookie(result.member.role === 'admin' ? ADMIN_COOKIE : SESSION_COOKIE, result.token)
const clearedSyncCookie = () => `${SYNC_COOKIE}=; Path=/; Secure; SameSite=Lax; Max-Age=0`

// ログインしていない人：ページならログイン画面へ。スクリプトや動画なら 401
function unauthorized(request, url) {
  if (isPageRequest(request)) return finish(redirect(loginUrl(url)), request)
  return finish(textResponse('ログインが必要です。', 401), request)
}

// 本番にまだ会員の保存先（AccountHub）がないとき
function notReady(request) {
  if (!isPageRequest(request)) return finish(textResponse(MESSAGES.notReady, 503), request)
  return messagePage(request, 503, MESSAGES.notReady, 'しばらくしてから、もう一度お試しください。')
}

// 案内だけのページ（準備中・サーバーの不調）。見出しと説明は、このファイルの決まった文章だけを入れる
function messagePage(request, status, title, detail) {
  const html = `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>${status === 503 ? '準備中' : 'お知らせ'}｜めぐるマネーサロン</title>
<style>html{overscroll-behavior:none}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;box-sizing:border-box;background:#061426;color:#f2ead2;font-family:"Hiragino Kaku Gothic ProN","Hiragino Sans","Yu Gothic","Noto Sans JP",sans-serif;line-height:1.8;text-align:center}h1{margin:0 0 8px;color:#f2d28a;font-size:1.25rem;font-weight:600}p{margin:0;color:#cdc4ae}</style>
</head><body><main><h1>${title}</h1><p>${detail}</p></main></body></html>`
  return finish(new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }), request)
}

// ログインと会員管理の画面は、ほかのページの中（iframe）には出さない。音の置き場の中から来たとき（ログインが切れたときなど）は、
// 画面ぜんたいで開きなおす。チャットの小窓（?embed=chat）のログインが切れていたときは、開いているページごと開きなおす
function breakOut(request) {
  const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>めぐるマネーサロン</title><style>body{background:#061426}</style></head><body><script>
if (/[?&]embed=/.test(new URLSearchParams(location.search).get('next') || '')) window.top.location.reload()
else window.top.location.replace(location.href)
</script></body></html>`
  return finish(new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'SAMEORIGIN' } }), request)
}

// ─── ファイルの配信 ───

// 登録・ログインの画面（だれでも見られる）。ログインの画面は、もうその入口で入っている人なら、招待・再設定・初期設定のとき以外は
// 元のページへ戻す（会員の入口では会員ログイン、管理者の入口では管理者ログインだけを見る）
async function serveEntrance(request, env, url, { path, realm, home }) {
  const isPage = url.pathname === `${path}/` || url.pathname === `${path}/index.html`
  let cookies = []
  if (isPage && env.ACCOUNTS && request.method === 'GET') {
    const [member, admin] = [memberToken(request), adminToken(request)]
    if (member || admin) {
      try {
        const status = await accounts(env).status(member ? await hashSessionToken(member) : null, admin ? await hashSessionToken(admin) : null, Date.now())
        // 登録・ログインで会員用のクッキーが置きかわる前に、ログインを分ける前からの管理者を管理者用のクッキーへ移しておく
        if (member && !status.member) cookies = !admin && status.admin ? movedAdminCookies(request, status.admin, member) : [clearedCookie(SESSION_COOKIE)]
        if (admin && !status.admin) cookies.push(clearedCookie(ADMIN_COOKIE))
        const linked = ['invite', 'reset', 'setup'].some((name) => url.searchParams.has(name))
        if (status[realm] && !linked && path !== '/register') return finish(redirect(safeNext(url.searchParams.get('next')) || home, cookies), request)
      } catch (error) {
        console.error(error) // DO の不調などのときも、ログイン画面はそのまま見せる
      }
    }
  }
  const asset = await env.ASSETS.fetch(request)
  const response = new Response(asset.body, asset)
  if (isPage) {
    response.headers.set('Cache-Control', 'no-store')
    response.headers.set('X-Frame-Options', 'DENY')
    response.headers.delete('ETag')
  }
  return finish(withCookies(response, cookies), request)
}

async function serveGated(request, env, url) {
  const manage = isAdminPath(url.pathname)
  const token = manage ? manageToken(request) : siteToken(request)
  if (!token) return unauthorized(request, url)
  const tokenHash = await hashSessionToken(token)
  if (url.pathname === SHARED_BOOKS) return serveSharedBooks(request, env, url, tokenHash)
  if (isPageRequest(request) && !MEDIA_PATTERN.test(url.pathname)) {
    return manage ? serveAdminPage(request, env, url, token, tokenHash) : servePage(request, env, url, token, tokenHash)
  }
  const member = await cachedMember(env, tokenHash)
  if (!member) return unauthorized(request, url)
  return serveFile(request, env, url, member)
}

// ログインを分ける前からの管理者のログイン（会員用のクッキーに入っている）を、管理者用のクッキーへ移す。
// 移しておけば、同じブラウザで一般の会員としてログインしても、管理者のログインは残る
function movedAdminCookies(request, member, token) {
  if (member.role !== 'admin' || token !== memberToken(request)) return []
  return [clearedCookie(SESSION_COOKIE), ...(adminToken(request) ? [] : [tokenCookie(ADMIN_COOKIE, token)])]
}

// 静的アセットのページ（HTML）。毎回まるごと返す（304 にしない）ので、ブラウザの If-None-Match などは渡さない
async function fetchPage(request, env) {
  const headers = new Headers(request.headers)
  headers.delete('If-None-Match')
  headers.delete('If-Modified-Since')
  return env.ASSETS.fetch(new Request(request.url, { method: 'GET', headers, redirect: 'manual' }))
}

// 会員管理（/admin/）。管理者ログインの人だけ。学習の記録は埋め込まない
// （同じブラウザで一般の会員としてもログインしているとき、端末にあるその会員の記録を書きかえないように）
async function serveAdminPage(request, env, url, token, tokenHash) {
  const asset = await fetchPage(request, env)
  let result
  try {
    result = await accounts(env).adminPage(tokenHash, Date.now())
  } catch (error) {
    await asset.body?.cancel()
    const status = parseStoreError(error)?.status
    if (status !== 401 && status !== 403) throw error
    authCache.delete(tokenHash)
    // 切れた管理者ログインのクッキーは消す。一般の会員のログイン（403）はそのままにして、管理者ログインへ案内する
    return finish(redirect(loginUrl(url), status === 401 && adminToken(request) ? [clearedCookie(ADMIN_COOKIE)] : []), request)
  }
  rememberMember(tokenHash, result.member)
  if (asset.status !== 200 || !isHtml(asset)) {
    await asset.body?.cancel()
    return serveFile(request, env, url, result.member)
  }
  const response = new Response(asset.body, asset)
  response.headers.set('Cache-Control', 'no-store')
  response.headers.set('X-Frame-Options', 'DENY')
  response.headers.delete('ETag')
  response.headers.delete('Last-Modified')
  withCookies(response, movedAdminCookies(request, result.member, token))
  // 全体管理で保存した動画一覧（課題の名前の表示に使う）を、版ごとの URL にする
  return finish(withVideoSiteRev(new HTMLRewriter(), result.videoSiteRev).transform(response), request)
}

// 全体管理で保存した動画一覧は、版ごとの URL にする（ページを開くたびに確かめに来ない）
function withVideoSiteRev(rewriter, rev) {
  if (!Number.isSafeInteger(rev)) return rewriter
  const src = `${VIDEO_SITE_DATA}?rev=${rev}`
  return rewriter.on('script[src*="video-site-data.js"]', { element(element) { element.setAttribute('src', src) } })
}

// ページ（HTML）。毎回 DO でログインを確かめ（利用停止がすぐ効くように）、会員の情報と記録を埋め込む
async function servePage(request, env, url, token, tokenHash) {
  const asset = await fetchPage(request, env)

  if (asset.status !== 200 || !isHtml(asset)) {
    // HTML 以外（404・フォルダへの転送・スクリプトを直接開いた場合など）は、ふつうのファイルと同じ確認と配信にする
    await asset.body?.cancel()
    const member = await cachedMember(env, tokenHash)
    if (!member) return unauthorized(request, url)
    return serveFile(request, env, url, member)
  }

  // 置き場には、会員の情報は何も入れない。中の枠が、同じ住所をもう一度たのみに来る（ログインは、そのとき確かめる）
  if (wantsSoundShell(request, url)) {
    await asset.body?.cancel()
    return serveSoundShell(request, env, url)
  }

  let boot
  try {
    boot = await accounts(env).pageBoot(tokenHash, readSyncCookie(request), Date.now())
  } catch (error) {
    await asset.body?.cancel()
    if (parseStoreError(error)?.status === 401) {
      authCache.delete(tokenHash)
      // 会員ログインが切れていても、管理者ログインが残っていれば、そちらで同じページを開き直す
      const asMember = token === memberToken(request)
      const location = asMember && adminToken(request) ? url.pathname + url.search : loginUrl(url, !asMember)
      return finish(redirect(location, [clearedCookie(asMember ? SESSION_COOKIE : ADMIN_COOKIE)]), request)
    }
    throw error
  }
  rememberMember(tokenHash, boot.member)

  // 全員共通の学びのページは、版ごとの URL の別のスクリプトにする（ブラウザが覚えておくので、版が変わったときだけ届く）。
  // account-sync.js のすぐあと・ページのスクリプトより前に読み込まれ、学びの書に入れる
  const role = boot.member.role === 'admin' ? 'admin' : 'member'
  const books = Number.isSafeInteger(boot.booksRev) ? `<script src="${SHARED_BOOKS}?v=${boot.booksRev}-${role}"></script>` : ''
  // boot.json・result.body は、DO が <script> に埋め込める形にしてある（大きな記録を、ここで書き換えない）
  // site-seen.js は、サイトを離れて、また開いたかどうかの見分け（トップページの「ひとりの時間」の絵）
  const injected = `${isFramed(request) ? SOUND_SHELL_HOOK : ''}<script>window.__MEGURU_BOOT__=${boot.json}</script><script src="/meguru/account-sync.js?v=${SYNC_VERSION}"></script><script src="/meguru/site-seen.js?v=2"></script>${books}`
  // 会員の記録を埋め込んだページは、ブラウザに残さない（no-store）。no-cache では「戻る」のときに確かめずに使われ、
  // ログアウトや別の会員のログインのあとでも、前の人の画面（と記録）が戻ってきてしまう
  const pageHeaders = {
    'Cache-Control': 'no-store',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  }
  const response = new Response(asset.body, asset)
  for (const [name, value] of Object.entries(pageHeaders)) response.headers.set(name, value)
  response.headers.delete('Content-Length')
  response.headers.delete('ETag')
  response.headers.delete('Last-Modified')
  withCookies(response, [...movedAdminCookies(request, boot.member, token), ...soundShellChoice(url)])
  // 会員の記録とスクリプトは、ロード画面（<head> のはじめの meguru-site-loader-boot）のすぐあとに入れる。
  // 先にロード画面（ことばも）が出て、記録やスクリプトを読むあいだも見えている。ページのほかのスクリプトよりは前。
  // ロード画面のないページは、<head> のはじめ（<meta charset> のあと）に入れる
  let placed = false
  const place = {
    element(element) {
      if (placed || (element.tagName === 'meta' && element.hasAttribute('charset'))) return
      placed = true
      if (element.tagName === 'script' && element.getAttribute('id') === 'meguru-site-loader-boot') element.after(injected, { html: true })
      else element.before(injected, { html: true })
    },
  }
  const rewriter = new HTMLRewriter()
    .on('head > *', place)
    .on('head', { element(element) { element.onEndTag((end) => { if (!placed) { placed = true; end.before(injected, { html: true }) } }) } })
  return finish(withVideoSiteRev(rewriter, boot.videoSiteRev).transform(response), request)
}

async function serveSoundShell(request, env, url) {
  const asset = await fetchPage(new Request(new URL(SOUND_SHELL, url), { headers: request.headers }), env)
  const response = new Response(asset.body, asset)
  response.headers.set('Cache-Control', 'no-store')
  response.headers.set('Vary', 'Sec-Fetch-Dest, User-Agent, Cookie')
  response.headers.set('X-Frame-Options', 'DENY')
  response.headers.delete('ETag')
  response.headers.delete('Last-Modified')
  return finish(withCookies(response, soundShellChoice(url)), request)
}

// 全員共通の学びのページ（管理者には下書きを含む一覧）。account-sync.js の MeguruAccount.receiveBooks に渡すスクリプト。
// URL の版（?v=版-種類）が今の版と同じなら、その URL の中身は変わらないので、端末に長く置いてよい
async function serveSharedBooks(request, env, url, tokenHash) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return finish(textResponse(MESSAGES.notFound, 404), request)
  let result
  try {
    result = await accounts(env).sharedBooksFor(tokenHash, Date.now())
  } catch (error) {
    if (parseStoreError(error)?.status === 401) {
      authCache.delete(tokenHash)
      return unauthorized(request, url)
    }
    throw error
  }
  rememberMember(tokenHash, result.member)
  const role = result.member.role === 'admin' ? 'admin' : 'member'
  const current = result.rev !== null && url.searchParams.get('v') === `${result.rev}-${role}`
  const headers = { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': current ? 'private, max-age=31536000, immutable' : 'private, no-cache' }
  if (request.method === 'HEAD') return finish(new Response(null, { headers }), request)
  const body = result.body === null
    ? '// 全員共通の学びのページは、まだ保存されていません。\n'
    : `window.MeguruAccount&&window.MeguruAccount.receiveBooks&&window.MeguruAccount.receiveBooks(${result.body},${result.rev});\n`
  return finish(new Response(body, { headers }), request)
}

function etagMatches(request, etag) {
  const header = request.headers.get('If-None-Match')
  if (!header) return false
  const bare = (value) => value.trim().replace(/^W\//, '')
  return header.split(',').some((value) => value.trim() === '*' || bare(value) === bare(etag))
}

// スクリプト・JSON・動画など（ページ以外）
async function serveFile(request, env, url, member) {
  // 会員管理の画面の部品は、管理者だけに返す
  if (isAdminPath(url.pathname) && member.role !== 'admin') return finish(textResponse(MESSAGES.adminOnly, 403), request)
  if (url.pathname === VIDEO_SITE_DATA && (request.method === 'GET' || request.method === 'HEAD')) return serveVideoSiteData(request, env, url)
  if (MEDIA_PATTERN.test(url.pathname)) {
    const response = await mediaResponse(request, env)
    if (response.status < 400) response.headers.set('Cache-Control', 'private, no-cache')
    return finish(response, request)
  }
  const asset = await env.ASSETS.fetch(request)
  return finish(withFileCache(new Response(asset.body, asset), url), request)
}

// 会員向けのファイルは共有のキャッシュに残さない。?v= 付き（版ごとに URL が変わるもの）だけ、端末に 7 日間置いてよい
function withFileCache(response, url) {
  if (response.status < 400) response.headers.set('Cache-Control', url.searchParams.has('v') ? 'private, max-age=604800' : 'private, no-cache')
  return response
}

// 動画会員サイトのデータ。全体管理で保存したものがあれば、それを返す（なければ公開用の静的ファイル）
async function serveVideoSiteData(request, env, url) {
  const known = /^(?:W\/)?"vs-(\d{1,15})"$/.exec((request.headers.get('If-None-Match') || '').trim())
  const content = await accounts(env).contentGet('video-site', known ? Number(known[1]) : null)
  if (!content) {
    // まだ保存されていないときは公開用の静的ファイル。?v= 付きでも端末に置かせない
    // （置くと、あとで全体管理から保存した内容が最大 7 日届かなくなる）
    const asset = await env.ASSETS.fetch(request)
    const response = new Response(asset.body, asset)
    if (response.status < 400) response.headers.set('Cache-Control', 'private, no-cache')
    return finish(response, request)
  }
  const etag = `"vs-${content.rev}"`
  // ?rev= が今の版と同じ URL（ページが読み込ませるもの）は中身が変わらないので、端末に長く置いてよい
  const current = url.searchParams.get('rev') === String(content.rev)
  const headers = { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': current ? 'private, max-age=31536000, immutable' : 'private, no-cache', ETag: etag }
  if (content.notModified || etagMatches(request, etag)) return finish(new Response(null, { status: 304, headers }), request)
  const body = request.method === 'HEAD' ? null : `window.MEGURU_VIDEO_SITE_DATA = ${content.body};\n`
  return finish(new Response(body, { headers }), request)
}

// 動画・音声のファイルの大きさ（ビルド時に vite.config.ts の mediaSizes が dist/media-sizes.json に書き出す）。
// 同じ公開のあいだはファイルが変わらないので、Worker の中で一度だけ読む。読めなければ空（下の読み込み方式に戻る）。
let mediaSizesPromise = null
function mediaSizeOf(request, env, pathname) {
  if (!mediaSizesPromise) {
    mediaSizesPromise = env.ASSETS.fetch(new Request(new URL('/media-sizes.json', request.url)))
      .then((response) => (response.ok ? response.json() : {}))
      .catch(() => ({}))
  }
  return mediaSizesPromise.then((sizes) => {
    let key = pathname
    try { key = decodeURIComponent(pathname) } catch { /* そのまま */ }
    const size = sizes?.[key] ?? sizes?.[pathname]
    return Number.isSafeInteger(size) && size > 0 ? size : null
  })
}

// bytes=… の指定から、返す範囲を決める（範囲外なら null）
function rangeBounds(match, size) {
  let start
  let end
  if (match[1] === '') {
    // bytes=-500 … 末尾の 500 バイト
    const suffix = Number(match[2])
    start = suffix ? Math.max(0, size - suffix) : size
    end = size - 1
  } else {
    start = Number(match[1])
    end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1)
  }
  return start >= size || end < start ? null : { start, end }
}

// ファイル全体の流れから、start〜end の部分だけを取り出して流す（メモリに全体をためない）
function sliceBody(body, start, end) {
  const reader = body.getReader()
  let offset = 0
  return new ReadableStream({
    async pull(controller) {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) {
          controller.close()
          return
        }
        const chunkStart = offset
        offset += value.byteLength
        if (offset <= start) continue
        const from = Math.max(0, start - chunkStart)
        const to = Math.min(value.byteLength, end + 1 - chunkStart)
        if (to > from) controller.enqueue(value.subarray(from, to))
        if (offset > end) {
          controller.close()
          reader.cancel().catch(() => {})
        }
        return
      }
    },
    cancel(reason) {
      return reader.cancel(reason)
    },
  })
}

// 動画・音声（Range リクエストへの対応）
async function mediaResponse(request, env) {
  const range = request.headers.get('Range')
  if (request.method !== 'GET' || !range) {
    return withMediaHeaders(await env.ASSETS.fetch(request))
  }

  // 静的アセットには Range を外したリクエストでファイル全体を取りに行く
  const headers = new Headers(request.headers)
  headers.delete('Range')
  const asset = await env.ASSETS.fetch(new Request(request.url, { method: 'GET', headers }))
  const match = RANGE_PATTERN.exec(range.trim())
  if (!match || asset.status !== 200 || asset.headers.has('Content-Encoding')) {
    // 複数範囲の指定など対応しない形式は、全体を 200 で返す（HTTP の仕様上も許される）
    return withMediaHeaders(asset)
  }

  const out = new Headers(asset.headers)
  out.set('Accept-Ranges', 'bytes')

  // 大きさが分かるとき（ふつうはこちら）：必要な範囲だけを流して返す。
  // トップページのBGM（約23MB・約29分）のような長い音声でも、毎回ファイル全体をメモリに読まずに済む。
  const listed = Number(asset.headers.get('Content-Length'))
  const knownSize = Number.isSafeInteger(listed) && listed > 0 ? listed : await mediaSizeOf(request, env, new URL(request.url).pathname)
  if (knownSize && asset.body && typeof FixedLengthStream === 'function') {
    const bounds = rangeBounds(match, knownSize)
    if (!bounds) {
      asset.body.cancel().catch(() => {})
      return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${knownSize}` } })
    }
    const length = bounds.end - bounds.start + 1
    const { readable, writable } = new FixedLengthStream(length)
    sliceBody(asset.body, bounds.start, bounds.end).pipeTo(writable).catch(() => {})
    out.set('Content-Range', `bytes ${bounds.start}-${bounds.end}/${knownSize}`)
    out.set('Content-Length', String(length))
    return new Response(readable, { status: 206, headers: out })
  }

  // 大きさが分からないとき：いったん全体を読み込んで切り出す（メモリ 128 MB に収まる大きさのファイルだけ）
  const data = await asset.arrayBuffer()
  const size = data.byteLength
  const bounds = rangeBounds(match, size)
  if (!bounds) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } })
  }
  out.set('Content-Range', `bytes ${bounds.start}-${bounds.end}/${size}`)
  out.delete('Content-Length')
  return new Response(data.slice(bounds.start, bounds.end + 1), { status: 206, headers: out })
}

function withMediaHeaders(response) {
  const copy = new Response(response.body, response)
  if (response.status === 200) copy.headers.set('Accept-Ranges', 'bytes')
  return copy
}

// public/_headers は Worker が作るレスポンスには適用されないので、同じものをここで付ける
function finish(response, request) {
  const copy = new Response(response.body, response)
  copy.headers.set('X-Content-Type-Options', 'nosniff')
  if (!copy.headers.has('Referrer-Policy')) copy.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  if (new URL(request.url).hostname.endsWith('.workers.dev')) copy.headers.set('X-Robots-Tag', 'noindex')
  return copy
}

function textResponse(message, status) {
  return new Response(message, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } })
}

// ─── API ───

class ApiError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

// data が文字列なら、DO が作った JSON をそのまま返す（Worker で読み直さない）
function json(data, status = 200) {
  return new Response(typeof data === 'string' ? data : JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}

function withCookies(response, cookies) {
  for (const cookie of cookies) response.headers.append('Set-Cookie', cookie)
  return response
}

// 本文を上限つきで読む（上限を超えたら、そこで読むのをやめる）。
// バイト列のまま返す（数 MB の本文を Worker で文字列にしない。読み解くのは DO）
async function readBytes(request, limit) {
  if (Number(request.headers.get('Content-Length')) > limit) throw new ApiError(MESSAGES.tooLarge, 413)
  if (!request.body) return new Uint8Array(0)
  const reader = request.body.getReader()
  const chunks = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > limit) {
      await reader.cancel()
      throw new ApiError(MESSAGES.tooLarge, 413)
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}

async function readText(request, limit) {
  return new TextDecoder().decode(await readBytes(request, limit))
}

async function readJson(request, limit = SMALL_BODY) {
  const text = await readText(request, limit)
  let body
  try {
    body = JSON.parse(text || '{}')
  } catch {
    throw new ApiError(MESSAGES.badFormat)
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ApiError(MESSAGES.badFormat)
  return body
}

// 文字列でない値・長すぎる値は空にする（DO の側で「入力してください」などと答える）
const text = (value, max = 1000) => (typeof value === 'string' && value.length <= max ? value : '')
// 登録の入力（会員登録・招待・初期設定に共通）
const newMember = (body) => ({ name: text(body.name), loginId: text(body.loginId, 200), email: text(body.email, 300), key: text(body.key, 100) })
const clientIp = (request) => request.headers.get('CF-Connecting-IP') || 'local'
const setupCode = (env) => (typeof env.ADMIN_SETUP_CODE === 'string' ? env.ADMIN_SETUP_CODE.trim() : '')

// 初期設定コードの照合。両方をハッシュしてから、長さをそろえて一定の時間で比べる
async function sameSecret(a, b) {
  const encoder = new TextEncoder()
  const [left, right] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(`setup:${a}`)),
    crypto.subtle.digest('SHA-256', encoder.encode(`setup:${b}`)),
  ])
  return crypto.subtle.timingSafeEqual(left, right)
}

// 管理の API は管理者ログイン、それ以外はサイトで使っているログイン
async function requireTokenHash(request, manage) {
  const token = manage ? manageToken(request) : siteToken(request)
  if (!token) throw new ApiError(manage ? MESSAGES.adminLoginRequired : MESSAGES.loginRequired, 401)
  return hashSessionToken(token)
}

// DO が作った確認コードを、メールで送る（mail は画面に返さない）。送れなかったら、画面に出すことばを返す
async function deliverCode(env, mail) {
  if (!mail) return ''
  try {
    await sendMail(env, codeMail(mail))
    return ''
  } catch (error) {
    // 宛先・コード・パスワードは記録に残さない
    console.error('確認コードのメールを送れませんでした:', error.reason, error.message)
    if (error.reason === 'address') return MESSAGES.mailAddress
    return error.reason === 'auth' && mail.realm === 'admin' ? MESSAGES.mailSetting : MESSAGES.mailFailed
  }
}

// ログイン・登録の返事。確認コードを待つときは、画面用の控え（verify）だけを返す。ログインできたらクッキーを付ける
async function signInReply(env, result) {
  if (result.verify) return json({ verify: result.verify, mailError: await deliverCode(env, result.mail) })
  // Clear-Site-Data: "cache" は付けない。Chrome は一時保存を消し終わるまで返事を渡さないので、動画などをたくさん見た端末では
  // ログイン・登録が長いあいだ止まって見える。前の人の画面は、ページの no-store と各ページの pageshow で残らないようにしている
  return withCookies(json({ member: result.member }), [signedInCookie(result)])
}

async function handleApi(request, env, url) {
  const method = request.method
  try {
    if (url.pathname.startsWith('/api/push/')) {
      // 通知の窓口は、会員だけ（確認は覚えている結果でよい）。本番で会員機能がまだないあいだは、これまでどおり
      if (env.ACCOUNTS) {
        const token = siteToken(request)
        if (!token || !await cachedMember(env, await hashSessionToken(token))) throw new ApiError(MESSAGES.loginRequired, 401)
      }
      return finish(await handlePushApi(request, env), request)
    }
    if (!env.ACCOUNTS) throw new ApiError(MESSAGES.notReady, 503)
    if (method !== 'GET' && method !== 'HEAD') {
      // ほかのサイトからの送信を受け付けない（Origin がないものも断る）。JSON 以外の送信も断る
      if (request.headers.get('Origin') !== url.origin) throw new ApiError(MESSAGES.otherSite, 403)
      const type = (request.headers.get('Content-Type') || '').toLowerCase()
      if (!/^application\/json\s*(?:;|$)/.test(type)) throw new ApiError(MESSAGES.badFormat, 415)
    }
    return finish(await routeApi(request, env, url), request)
  } catch (error) {
    if (error instanceof ApiError) return finish(json({ error: error.message }, error.status), request)
    const stored = parseStoreError(error)
    if (stored) return finish(json({ error: stored.message }, stored.status), request)
    console.error(error)
    return finish(json({ error: MESSAGES.serverError }, 500), request)
  }
}

async function routeApi(request, env, url) {
  const path = url.pathname
  const method = request.method
  const stub = accounts(env)
  const now = Date.now()
  const ip = clientIp(request)
  const ua = deviceLabel(request.headers.get('User-Agent'))

  // ── ログイン・登録（ログインしていなくても使える） ──

  if (path === '/api/auth/session' && method === 'GET') {
    const [member, admin] = [memberToken(request), adminToken(request)]
    const status = await stub.status(member ? await hashSessionToken(member) : null, admin ? await hashSessionToken(admin) : null, now)
    const configured = setupCode(env).length >= 8
    return json({
      member: status.member,
      admin: status.admin,
      hasAdmin: status.hasAdmin,
      signupOpen: status.signupOpen,
      twoStep: status.twoStep,
      setupAvailable: configured && !status.hasAdmin,
      setupConfigured: configured,
    })
  }

  // realm … 'member'（会員ログイン）か 'admin'（管理者ログイン）。入口の違う ID ではログインできない
  if (path === '/api/auth/login' && method === 'POST') {
    const body = await readJson(request)
    return signInReply(env, await stub.login(text(body.loginId, 200), text(body.key, 100), body.realm === 'admin' ? 'admin' : 'member', ip, ua, now))
  }

  if (path === '/api/auth/register' && method === 'POST') {
    const body = await readJson(request)
    // 画面には見えない欄。自動で書き込むプログラムは埋めてくる
    if (text(body.website) !== '') throw new ApiError(MESSAGES.badFormat)
    return signInReply(env, await stub.register(newMember(body), ip, ua, now))
  }

  if (path === '/api/auth/setup' && method === 'POST') {
    const body = await readJson(request)
    const expected = setupCode(env)
    if (expected.length < 8) throw new ApiError('初期設定コードがまだ設定されていません。Cloudflare の管理画面で ADMIN_SETUP_CODE を設定してください。', 403)
    // 照合の結果だけを DO に渡す。DO は、失敗が続いた接続元かを最初に確かめる（正しいコードでも、止めている間は受け付けない）
    const codeOk = await sameSecret(text(body.setupCode, 1000).trim(), expected)
    return signInReply(env, await stub.setupAdmin(codeOk, newMember(body), ip, ua, now))
  }

  if (path === '/api/auth/link' && method === 'POST') {
    const body = await readJson(request)
    return json(await stub.checkLink(await hashLinkCode(text(body.code, 200)), ip, now))
  }

  if (path === '/api/auth/invite' && method === 'POST') {
    const body = await readJson(request)
    return signInReply(env, await stub.redeemInvite(await hashLinkCode(text(body.code, 200)), newMember(body), ip, ua, now))
  }

  if (path === '/api/auth/reset' && method === 'POST') {
    const body = await readJson(request)
    return signInReply(env, await stub.redeemReset(await hashLinkCode(text(body.code, 200)), text(body.key, 100), ip, ua, now))
  }

  // 確認コード：送り直す（メールアドレスの登録・書き直しを含む）／入力する
  if (path === '/api/auth/code/send' && method === 'POST') {
    const body = await readJson(request)
    return signInReply(env, await stub.sendChallenge(text(body.id, 100), text(body.email, 300), ip, now))
  }

  if (path === '/api/auth/code/verify' && method === 'POST') {
    const body = await readJson(request)
    return signInReply(env, await stub.verifyChallenge(text(body.id, 100), text(body.code, 40), ip, ua, now))
  }

  // realm が 'admin' なら管理者ログイン、なければサイトで使っているログインを終える
  if (path === '/api/auth/logout' && method === 'POST') {
    const body = await readJson(request)
    const token = body.realm === 'admin' ? manageToken(request) : siteToken(request)
    const cookies = []
    if (token) {
      const tokenHash = await hashSessionToken(token)
      await stub.logout(tokenHash)
      authCache.delete(tokenHash)
      if (token === memberToken(request)) cookies.push(clearedCookie(SESSION_COOKIE))
      if (token === adminToken(request)) cookies.push(clearedCookie(ADMIN_COOKIE))
    }
    // 会員としても見ているときは、そちらの記録の控えは残す
    if (body.realm !== 'admin' || !memberToken(request) || token === memberToken(request)) cookies.push(clearedSyncCookie())
    return withCookies(json({ ok: true }), cookies)
  }

  // ── ここから先は、ログインしている会員だけ（確認は DO の各メソッドの中で行う） ──

  const tokenHash = await requireTokenHash(request, path.startsWith('/api/admin/'))
  const cachedId = authCache.get(tokenHash)?.member.id

  if (path === '/api/account' && method === 'GET') return json(await stub.account(tokenHash, now))

  if (path === '/api/account' && method === 'PATCH') {
    const body = await readJson(request)
    const result = await stub.updateMe(tokenHash, { name: text(body.name) }, now)
    authCache.delete(tokenHash)
    return json(result)
  }

  if (path === '/api/account/password' && method === 'POST') {
    const body = await readJson(request)
    const result = await stub.changePassword(tokenHash, text(body.currentKey, 100), text(body.newKey, 100), now)
    if (cachedId) forgetMember(cachedId, tokenHash)
    return json(result)
  }

  if (path === '/api/account/logout-others' && method === 'POST') {
    const result = await stub.logoutOthers(tokenHash, now)
    if (cachedId) forgetMember(cachedId, tokenHash)
    return json(result)
  }

  if (path === '/api/sync' && method === 'POST') {
    // 本文は JSON の文字列のまま DO へ渡す（数 MB になりうるので、Worker では読まない）
    return json(await stub.sync(tokenHash, await readBytes(request, LARGE_BODY), now))
  }

  // ── 管理者だけ（確認は DO が行い、一般の会員には 403） ──

  if (path === '/api/admin/overview' && method === 'GET') {
    const site = memberToken(request)
    return json(await stub.adminOverview(tokenHash, site ? await hashSessionToken(site) : null, now))
  }

  if (path === '/api/admin/signup' && method === 'PUT') {
    const body = await readJson(request)
    return json(await stub.adminSetSignup(tokenHash, body.open, now))
  }

  // メールの 2 段階認証：自分のアドレスにコードを送る → 入力できたら始まる ／ 止める
  if (path === '/api/admin/two-step' && method === 'POST') {
    const body = await readJson(request)
    const result = await stub.adminStartTwoStep(tokenHash, text(body.email, 300), ip, now)
    return json({ verify: result.verify, mailError: await deliverCode(env, result.mail) })
  }
  if (path === '/api/admin/two-step/confirm' && method === 'POST') {
    const body = await readJson(request)
    return json(await stub.adminConfirmTwoStep(tokenHash, text(body.id, 100), text(body.code, 40), ip, now))
  }
  if (path === '/api/admin/two-step' && method === 'DELETE') return json(await stub.adminStopTwoStep(tokenHash, now))

  if (path === '/api/admin/invites' && method === 'POST') {
    const body = await readJson(request)
    const code = newLinkCode()
    const role = body.role === undefined ? undefined : text(body.role, 20)
    const result = await stub.adminCreateInvite(tokenHash, { name: text(body.name), role, days: Number(body.days) || 0 }, code, now)
    const formatted = formatLinkCode(code)
    return json({ id: result.id, code: formatted, url: `${url.origin}${result.role === 'admin' ? '/admin/login/' : '/login/'}?invite=${formatted}`, expiresAt: result.expiresAt })
  }

  if (path === '/api/admin/content' && method === 'PUT') {
    // 一般の会員だと分かっていれば、大きな本文を読む前に断る
    if (authCache.get(tokenHash)?.member.role === 'member') throw new ApiError(MESSAGES.adminOnly, 403)
    // 読み解く・確かめるのは DO（CPU の上限が 30 秒）。Worker（10 ms）では大きな JSON を扱わない
    return json(await stub.adminPutContentText(tokenHash, await readBytes(request, CONTENT_BODY), now))
  }

  const linkMatch = /^\/api\/admin\/links\/([A-Za-z0-9_-]{1,64})$/.exec(path)
  if (linkMatch && method === 'DELETE') return json(await stub.adminRevokeLink(tokenHash, linkMatch[1], now))

  const memberMatch = /^\/api\/admin\/members\/([A-Za-z0-9_-]{1,64})(?:\/(reset-link|reset-progress|progress))?$/.exec(path)
  if (memberMatch) {
    const [, memberId, action] = memberMatch
    if (!action && method === 'PATCH') {
      const body = await readJson(request)
      const changes = {}
      if (body.role !== undefined) changes.role = text(body.role, 20)
      if (body.status !== undefined) changes.status = text(body.status, 20)
      if (body.name !== undefined) changes.name = text(body.name)
      if (body.joinedOn !== undefined) changes.joinedOn = text(body.joinedOn, 10)
      if (body.email !== undefined) changes.email = text(body.email, 300)
      const result = await stub.adminUpdateMember(tokenHash, memberId, changes, now)
      forgetMember(memberId)
      return json(result)
    }
    if (!action && method === 'DELETE') {
      const result = await stub.adminDeleteMember(tokenHash, memberId, now)
      forgetMember(memberId)
      return json(result)
    }
    if (action === 'reset-link' && method === 'POST') {
      const code = newLinkCode()
      const result = await stub.adminCreateReset(tokenHash, memberId, code, now)
      const formatted = formatLinkCode(code)
      return json({ id: result.id, code: formatted, url: `${url.origin}${result.role === 'admin' ? '/admin/login/' : '/login/'}?reset=${formatted}`, expiresAt: result.expiresAt })
    }
    if (action === 'reset-progress' && method === 'POST') return json(await stub.adminResetProgress(tokenHash, memberId, now))
    if (action === 'progress' && method === 'GET') return json(await stub.adminMemberProgress(tokenHash, memberId, now))
  }

  throw new ApiError(MESSAGES.notFound, 404)
}

