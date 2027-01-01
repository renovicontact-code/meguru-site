// 「ホーム画面に追加する方法」の動画を、mp4 に書き出す。サイトで見るのと同じ画面を、ボタンをかくして、1 コマずつ撮る。
// 使い方：npx vite build のあとで  NODE_PATH=$(npm root -g) node tools/home-guide/export.mjs 出力フォルダ [動画の名前 …]
// 出力フォルダは、このリポジトリの外にする（mp4 は、サイトには入れない）。くわしくは README.md
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import http from 'node:http'
import { createRequire } from 'node:module'
import path from 'node:path'
const { chromium } = createRequire(import.meta.url)('playwright')

/** 動画の名前 → [見たい端末, 「ボタンがちがうとき」の何番めか]（src/lib/home-screen.ts の PHONE_FILMS と同じ順） */
const FILMS = {
  'iphone-lines': ['iPhone', 0], 'iphone-dots': ['iPhone', 1], 'iphone-share': ['iPhone', 2], 'iphone-share-top': ['iPhone', 3],
  'android-top': ['Android', 0], 'android-bottom': ['Android', 1],
}
const FPS = 30
/** できあがりの絵を、終わりに見せておく長さ（秒） */
const REST = 1.5
/** 405 × 720 の画面を 8/3 倍で撮ると、ちょうど 1080 × 1920 になる */
const SCREEN = { viewport: { width: 405, height: 720 }, deviceScaleFactor: 8 / 3 }

const app = path.resolve(import.meta.dirname, '../..')
const dist = path.resolve(process.env.DIST || path.join(app, 'dist'))
const [folder, ...wanted] = process.argv.slice(2)
const names = wanted.length ? wanted : Object.keys(FILMS)
const stop = (message) => { console.error(message); process.exit(1) }
if (!folder) stop('出力フォルダを書いてください。例：node tools/home-guide/export.mjs ../動画')
const out = path.resolve(folder)
if (!path.relative(app, out).startsWith('..')) stop('出力フォルダは、リポジトリの外にしてください（mp4 は、サイトには入れません）')
if (names.some((name) => !FILMS[name])) stop(`動画の名前は、この中から：${Object.keys(FILMS).join(' ')}`)
if (!fs.existsSync(path.join(dist, 'index.html'))) stop('先に npx vite build を実行してください')
fs.mkdirSync(out, { recursive: true })

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' }
const server = http.createServer((request, response) => {
  let file = path.join(dist, decodeURIComponent(new URL(request.url, 'http://x').pathname))
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html')
  if (!file.startsWith(dist) || !fs.existsSync(file)) return response.writeHead(404).end()
  response.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' })
  fs.createReadStream(file).pipe(response)
})
await new Promise((done) => server.listen(0, '127.0.0.1', done))
const browser = await chromium.launch()

/** 物語を見おわって、森のエコーと暮らしている人のページで、その動画をひらく */
async function openFilm(name) {
  const page = await (await browser.newContext({ ...SCREEN, isMobile: true, hasTouch: true })).newPage()
  await page.addInitScript(() => {
    const now = new Date().toISOString(), seen = { completed: true, bound: true, learningCompleted: true, tutorialCompletedAt: now }
    const saved = {
      'meguru-echo-prototype-v1': {
        books: [], memories: [], stats: { financial: 3, human: 0, relationship: 0, experience: 0 }, dragonCompanion: true, eggReceived: true,
        evolved: true, evolutionStage: 1, evolutionForm: 'financial', financialEchoVitality: 100, financialEchoLastLearningAt: now, echoVitalityAllFormsSince: now,
        motionPreference: 'full', soundOn: false,
      },
      'meguru-salon-profile-v1': { displayName: 'めぐる' }, 'meguru-salon-profile-registered-v1': true,
      'meguru-notify-prompt-v1': { answer: 'declined', at: Date.now(), asks: 3 },
      'meguru-scene3-progress-v1': seen, 'meguru-scene4-progress-v1': seen, 'meguru-scene5-progress-v1': seen,
    }
    for (const [key, value] of Object.entries(saved)) localStorage.setItem(key, JSON.stringify(value))

    // 画面の時計を、こちらで 1 コマずつ進められるようにする
    const frame = window.requestAnimationFrame.bind(window), cancel = window.cancelAnimationFrame.bind(window)
    let held = null, count = 1e9
    window.requestAnimationFrame = (run) => { if (!held) return frame(run); held.set(++count, run); return count }
    window.cancelAnimationFrame = (id) => { if (!held?.delete(id)) cancel(id) }
    window.holdFrames = () => { held = new Map() }
    window.nextFrame = (now) => {
      const runs = [...held.values()]
      held.clear()
      runs.forEach((run) => run(now))
      return document.querySelector('.home-guide-play').getAttribute('aria-label') === 'もう一度見る'
    }
  })
  const [phone, place] = FILMS[name]
  await page.goto(`http://127.0.0.1:${server.address().port}/`)
  await page.locator('button[aria-label*="設定"]').first().click({ timeout: 60000 })
  await page.getByRole('button', { name: `${phone}のやり方` }).click()
  await page.locator('.home-guide-other').click()
  // ひらく前に、時計を止める。動かしたまま待つと、遅いコマがたまって、絵があらくなることがある（src/home-guide/screen.ts）
  await page.evaluate(() => window.holdFrames())
  await page.locator('.home-guide-bars li button').nth(place).click()
  await page.waitForFunction(() => document.querySelector('.home-guide-canvas')?.width > 300 && !document.querySelector('.home-guide-wait') && document.fonts.check('700 20px "Meguru Guide"'), null, { polling: 100 })
  await page.addStyleTag({ content: '.home-guide-top, .home-guide-controls, .home-guide-real { display: none !important } .home-guide { padding-block: 24px 34px !important }' })
  await page.waitForTimeout(500)
  // ボタンをえらんでひらくと、はじめの題のあとから始まる。題へもどす
  await page.evaluate(() => document.querySelector('.home-guide-dots button').click())
  return page
}

function writeFilm(file) {
  const ffmpeg = spawn('ffmpeg', [
    '-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
    '-c:v', 'libx264', '-profile:v', 'high', '-level', '4.1', '-refs', '4', '-preset', 'slow', '-crf', '22', '-movflags', '+faststart', '-an', file,
  ], { stdio: ['pipe', 'inherit', 'inherit'] })
  return {
    add: async (picture) => { if (!ffmpeg.stdin.write(picture)) await once(ffmpeg.stdin, 'drain') },
    end: async () => { ffmpeg.stdin.end(); const [code] = await once(ffmpeg, 'close'); if (code) throw new Error(`ffmpeg: ${code}`) },
  }
}

for (const name of names) {
  const page = await openFilm(name), file = path.join(out, `${name}.mp4`)
  const film = writeFilm(file)
  let count = 0, ended = false, picture
  while (!ended) {
    ended = await page.evaluate((now) => window.nextFrame(now), (count * 1000) / FPS)
    picture = await page.screenshot()
    await film.add(picture)
    count++
  }
  for (let rest = 0; rest < REST * FPS; rest++, count++) await film.add(picture)
  await film.end()
  await page.context().close()
  console.log(`${file}  ${(count / FPS).toFixed(1)} 秒, ${(fs.statSync(file).size / 1e6).toFixed(1)} MB`)
}
await browser.close()
server.close()
