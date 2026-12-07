// 会員ログイン（パスキー）の動作確認スクリプト（保留中の機能の記録。docs/member-login.md を参照）
// Chromium の仮想認証器（Face ID・指紋の代わり）で、登録・招待・ログイン・端末追加・利用停止までを確かめる。
// 使い方：会員ログインを戻したうえで、手元の Worker を初期設定コード付きで起動してから実行する
//   npm run build && npx wrangler dev --port 8787 --var ADMIN_SETUP_CODE:（テスト用の値）
//   node docs/member-login-flow-check.cjs http://localhost:8787 （テスト用の値）
// rpId にはドメイン名が要るため、127.0.0.1 ではなく localhost で開くこと。
const { chromium, devices } = require('playwright')
const BASE = process.argv[2] || 'http://localhost:8787'
const SETUP = process.argv[3]
if (!SETUP) throw new Error('2つ目の引数に、テスト用の初期設定コードを渡してください')
const OUT = require('path').join(require('os').tmpdir(), 'meguru-member-shots')

async function device(browser, label, opts = {}) {
  const context = await browser.newContext({ viewport: { width: 1180, height: 860 }, ...opts })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error' && !/401|Failed to load resource/.test(m.text())) errors.push(m.text()) })
  page.on('dialog', (d) => d.accept())
  const client = await context.newCDPSession(page)
  await client.send('WebAuthn.enable')
  const { authenticatorId } = await client.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  })
  return { label, context, page, errors, client, authenticatorId }
}

const api = (page, path, init = {}) => page.evaluate(async ({ path, init }) => {
  const response = await fetch(path, { credentials: 'same-origin', ...init, headers: init.body ? { 'Content-Type': 'application/json', ...(init.headers || {}) } : init.headers })
  let body = null
  try { body = await response.json() } catch { body = null }
  return { status: response.status, body }
}, { path, init })

function check(label, ok, detail = '') {
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${label}${detail ? ' — ' + detail : ''}`)
  if (!ok) process.exitCode = 1
}

;(async () => {
  require('fs').mkdirSync(OUT, { recursive: true })
  const browser = await chromium.launch()

  // ── 1. 管理者（最初の1人）を、ADMIN_SETUP_CODE で登録 ──
  const admin = await device(browser, 'admin')
  await admin.page.goto(`${BASE}/video-learning/`)
  check('ログインしていないと、ログイン画面へ', admin.page.url().startsWith(`${BASE}/login/?next=%2Fvideo-learning%2F`), admin.page.url())
  await admin.page.screenshot({ path: `${OUT}/01-login.png` })
  await admin.page.fill('#code-input', 'WRONG-CODE-0000')
  await admin.page.click('#code-button')
  await admin.page.waitForTimeout(500)
  check('間違ったコードは断る', /正しくない/.test(await admin.page.textContent('#register-error')), await admin.page.textContent('#register-error'))
  await admin.page.fill('#code-input', SETUP)
  await admin.page.click('#code-button')
  await admin.page.waitForSelector('#name-field:not([hidden])')
  check('初期設定コードで「最初の管理者」', /最初の管理者/.test(await admin.page.textContent('#register-lead')))
  await admin.page.fill('#name-input', 'テスト管理者')
  await admin.page.screenshot({ path: `${OUT}/02-setup.png` })
  await Promise.all([admin.page.waitForURL(`${BASE}/video-learning/`), admin.page.click('#register-button')])
  await admin.page.waitForTimeout(1500)
  check('登録すると元のページ（学びの庭）が開く', await admin.page.isVisible('#garden-home'))
  const cookies = await admin.context.cookies()
  const session = cookies.find((c) => c.name === '__Host-meguru_session')
  check('ログインのクッキー（HttpOnly・Secure・Lax）', Boolean(session && session.httpOnly && session.secure && session.sameSite === 'Lax'), JSON.stringify(session && { httpOnly: session.httpOnly, secure: session.secure, sameSite: session.sameSite }))

  // 管理者がいるので、初期設定コードはもう使えない
  const again = await api(admin.page, '/api/auth/code/check', { method: 'POST', body: JSON.stringify({ code: SETUP }) })
  check('管理者の登録後は、初期設定コードが無効', again.status === 400, JSON.stringify(again))

  // ── 2. 会員情報の画面で招待コードを発行 ──
  await admin.page.goto(`${BASE}/account/`)
  await admin.page.waitForSelector('#admin:not([hidden])')
  check('会員情報：名前と管理者', (await admin.page.textContent('#me-name')) === 'テスト管理者' && await admin.page.isVisible('#me-admin'))
  await admin.page.fill('#invite-name', '山田 花子')
  await admin.page.click('#invite-button')
  await admin.page.waitForSelector('#invite-code .member-code-value')
  const inviteCode = await admin.page.textContent('#invite-code .member-code-value')
  check('招待コードを発行', /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(inviteCode), inviteCode)
  await admin.page.screenshot({ path: `${OUT}/03-account-admin.png`, fullPage: true })

  // ── 3. 会員が招待リンクから登録 ──
  const member = await device(browser, 'member', { ...devices['iPhone 13'] })
  await member.page.goto(`${BASE}/login/?code=${inviteCode}`)
  await member.page.waitForSelector('#register-step:not([hidden])')
  check('招待リンク：名前が出る', /山田 花子さんとして/.test(await member.page.textContent('#register-lead')), await member.page.textContent('#register-lead'))
  await member.page.screenshot({ path: `${OUT}/04-invite-phone.png` })
  await Promise.all([member.page.waitForURL(`${BASE}/`), member.page.click('#register-button')])
  check('会員登録後は、すみかが開く', member.page.url() === `${BASE}/`)
  const memberSession = await api(member.page, '/api/auth/session')
  check('会員としてログイン中', memberSession.status === 200 && memberSession.body.member.name === '山田 花子' && !memberSession.body.member.isAdmin, JSON.stringify(memberSession.body))
  const forbidden = await api(member.page, '/api/admin/overview')
  check('一般会員は管理の機能を使えない', forbidden.status === 403, String(forbidden.status))
  const reuse = await api(admin.page, '/api/auth/code/check', { method: 'POST', body: JSON.stringify({ code: inviteCode }) })
  check('使った招待コードは再利用できない', reuse.status === 400, JSON.stringify(reuse.body))

  // ── 4. ログアウトして、パスキーでログイン ──
  await member.page.goto(`${BASE}/account/`)
  await member.page.waitForSelector('#device-list li')
  check('一般会員には管理の欄が出ない', await member.page.isHidden('#admin'))
  await member.page.screenshot({ path: `${OUT}/05-account-phone.png`, fullPage: true })
  await Promise.all([member.page.waitForURL(`${BASE}/login/`), member.page.click('#logout-button')])
  const afterLogout = await api(member.page, '/api/auth/session')
  check('ログアウトできる', afterLogout.status === 401)
  await member.page.goto(`${BASE}/video-learning/`)
  check('ログアウト後は、ページがログイン画面へ', member.page.url().includes('/login/?next='))
  await Promise.all([member.page.waitForURL(`${BASE}/video-learning/`), member.page.click('#login-button')])
  await member.page.waitForTimeout(1200)
  check('Face ID（仮想）でログインし、元のページへ', await member.page.isVisible('#garden-home'))
  const scriptStatus = await member.page.evaluate(async () => (await fetch('/meguru/video-site-data.js')).status)
  check('ログイン中はスクリプトを読める', scriptStatus === 200, String(scriptStatus))

  // ── 5. 別の端末を追加（端末追加コード） ──
  await member.page.goto(`${BASE}/account/`)
  await member.page.click('#device-code-button')
  await member.page.waitForSelector('#device-code .member-code-value')
  const deviceCode = await member.page.textContent('#device-code .member-code-value')
  const pc = await device(browser, 'pc')
  await pc.page.goto(`${BASE}/login/?code=${encodeURIComponent(deviceCode)}`)
  await pc.page.waitForSelector('#register-step:not([hidden])')
  check('端末追加コード：本人の新しい端末として', /山田 花子さんの新しい端末/.test(await pc.page.textContent('#register-lead')))
  await Promise.all([pc.page.waitForURL(`${BASE}/`), pc.page.click('#register-button')])
  await member.page.reload()
  await member.page.waitForSelector('#device-list li')
  check('端末が2台になる', (await member.page.locator('#device-list li').count()) === 2)
  const usedDevice = await api(pc.page, '/api/auth/code/check', { method: 'POST', body: JSON.stringify({ code: deviceCode }) })
  check('端末追加コードは1回だけ', usedDevice.status === 400)

  // ── 6. 管理者が利用を止める ──
  await admin.page.reload()
  await admin.page.waitForSelector('#member-list li')
  check('会員一覧に2人', (await admin.page.locator('#member-list li').count()) === 2)
  await admin.page.locator('#member-list li', { hasText: '山田 花子' }).getByRole('button', { name: '利用を止める' }).click()
  await admin.page.waitForTimeout(600)
  check('停止中の印', await admin.page.locator('#member-list li', { hasText: '停止中' }).count() === 1)
  const stopped = await api(member.page, '/api/account')
  check('止めた会員は、すぐに会員情報を使えない', stopped.status === 401, String(stopped.status))
  const stoppedPc = await api(pc.page, '/api/auth/session')
  check('止めた会員の別の端末もログアウト', stoppedPc.status === 401, String(stoppedPc.status))
  await member.page.goto(`${BASE}/login/`)
  await member.page.click('#login-button')
  await member.page.waitForTimeout(800)
  check('止めた会員はログインできない', /ご利用いただけません/.test(await member.page.textContent('#login-error')), await member.page.textContent('#login-error'))
  await member.page.screenshot({ path: `${OUT}/06-disabled-phone.png` })
  await admin.page.locator('#member-list li', { hasText: '山田 花子' }).getByRole('button', { name: '利用を再開する' }).click()
  await admin.page.waitForTimeout(600)
  await Promise.all([member.page.waitForURL(`${BASE}/`), member.page.click('#login-button')])
  check('再開すると、またログインできる', member.page.url() === `${BASE}/`)

  // ── 7. ほかのサイトからの送信・総当たり ──
  const cross = await admin.page.evaluate(async () => (await fetch('/api/admin/invites', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{}' })).status)
  check('JSON 以外の送信は断る', cross === 400 || cross === 403, String(cross))
  const tries = []
  for (let index = 0; index < 11; index += 1) tries.push((await api(pc.page, '/api/auth/code/check', { method: 'POST', body: JSON.stringify({ code: `BAD${index}` }) })).status)
  check('コードの入力ミスが続くと、しばらく止める', tries.includes(429), tries.join(','))

  await admin.page.goto(`${BASE}/account/`)
  await admin.page.waitForSelector('#invite-list li')
  await admin.page.screenshot({ path: `${OUT}/07-account-admin-after.png`, fullPage: true })
  for (const d of [admin, member, pc]) console.log(d.label, 'errors:', d.errors)
  await browser.close()
})()
