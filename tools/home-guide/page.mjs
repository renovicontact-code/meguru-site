// 「ホーム画面に追加する方法」の動画の中の、すみか（トップページ）の絵を撮りなおす。庭やボタンの見た目を変えたときに使う。
// 使い方：npx vite build のあとで  NODE_PATH=$(npm root -g) node tools/home-guide/page.mjs  → public/meguru/home-guide/page.webp
// エコー・名前・お知らせは写さない（エコーは、見ている人のものを、動画が上に描く）。
// 動画の中で濃い色をもつのは「押すところ」だけにしたいので、ページの濃いボタンは、うすい色に着がえさせて撮る。
import fs from 'node:fs'
import http from 'node:http'
import { createRequire } from 'node:module'
import path from 'node:path'
const { chromium } = createRequire(import.meta.url)('playwright')

const app = path.resolve(import.meta.dirname, '../..')
const dist = path.resolve(process.env.DIST || path.join(app, 'dist'))
const out = path.resolve(process.argv[2] || path.join(app, 'public/meguru/home-guide/page.webp'))
const PHONE = { width: 393, height: 852 }, WIDE = 864, QUALITY = 0.6

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' }
const server = http.createServer((request, response) => {
  let file = path.join(dist, decodeURIComponent(new URL(request.url, 'http://x').pathname))
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html')
  if (!file.startsWith(dist) || !fs.existsSync(file)) return response.writeHead(404).end()
  response.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' })
  fs.createReadStream(file).pipe(response)
})
await new Promise((done) => server.listen(Number(process.env.PORT) || 5801, done))

const browser = await chromium.launch()
const page = await (await browser.newContext({ viewport: PHONE, deviceScaleFactor: 3, isMobile: true, hasTouch: true })).newPage()
// 物語を見おわって、お知らせの問いかけにも答えた人の、ふだんのページ
await page.addInitScript(() => {
  const now = new Date().toISOString(), seen = { completed: true, bound: true, learningCompleted: true, tutorialCompletedAt: now }
  const saved = {
    'meguru-echo-prototype-v1': { books: [], memories: [], stats: { financial: 1, human: 0, relationship: 0, experience: 0 }, dragonCompanion: true, dragonVitality: 90, evolutionStage: 0, evolved: false, motionPreference: 'full', soundOn: false },
    'meguru-salon-profile-v1': { displayName: 'めぐる' }, 'meguru-salon-profile-registered-v1': true,
    'meguru-notify-prompt-v1': { answer: 'declined', at: now, asks: 3 },
    'meguru-scene3-progress-v1': seen, 'meguru-scene4-progress-v1': seen, 'meguru-scene5-progress-v1': seen,
  }
  for (const [key, value] of Object.entries(saved)) localStorage.setItem(key, JSON.stringify(value))
  window.__MEGURU_BOOT__ = { v: 1, member: { id: 'guide', loginId: 'guide', name: 'めぐる', role: 'member', joinedOn: now.slice(0, 10) } }
})
await page.goto(`http://127.0.0.1:${server.address().port}/`)
await page.waitForFunction(() => document.querySelector('.sanctuary-habitat') && !/loading/.test(document.documentElement.className) && !document.documentElement.classList.contains('meguru-content-waiting'), null, { timeout: 60000 })
await page.addStyleTag({ content: `
  .habitat-companion, .garden-turtle, .habitat-next-step-dock, .meguru-chat-badge, .meguru-chat-toast, .habitat-motes, .habitat-learning-signifier,
  .habitat-place-trigger em, .habitat-place-trigger-alert, .habitat-place-trigger::before, .habitat-place-trigger::after { display: none !important; }
  /* 上の 48px は、時計とカメラの場所。下の 82px には、ブラウザのボタンが並ぶ */
  .brand-site-icon, .habitat-scene-button, .habitat-round-button { translate: 0 48px !important; }
  .habitat-place-launcher, .meguru-chat-fab { translate: 0 -82px !important; }
  .habitat-scene-button, .habitat-round-button, .habitat-place-trigger {
    animation: none !important; color: #8f8b7c !important; background: rgb(251 248 238 / .88) !important; border-color: transparent !important; box-shadow: 0 3px 10px rgb(20 35 58 / .16) !important;
  }
  .habitat-scene-button *, .habitat-round-button *, .habitat-place-trigger * { color: inherit !important; text-shadow: none !important; }
` })
await page.waitForTimeout(1500)
const photo = (await page.screenshot()).toString('base64')
const webp = await page.evaluate(async ({ photo, WIDE, QUALITY }) => {
  const image = new Image()
  image.src = `data:image/png;base64,${photo}`
  await image.decode()
  const canvas = Object.assign(document.createElement('canvas'), { width: WIDE, height: Math.round((WIDE * image.height) / image.width) })
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/webp', QUALITY).split(',')[1]
}, { photo, WIDE, QUALITY })
fs.mkdirSync(path.dirname(out), { recursive: true })
fs.writeFileSync(out, Buffer.from(webp, 'base64'))
console.log(out, Math.round(fs.statSync(out).size / 1024) + ' KB')
await browser.close()
server.close()
process.exit(0)
