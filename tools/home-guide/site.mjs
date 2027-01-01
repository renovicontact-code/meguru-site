// export.mjs と page.mjs が使う：できあがったサイト（dist/）を、この端末の中だけでひらいて、会員のページを見せる。
import fs from 'node:fs'
import http from 'node:http'
import { createRequire } from 'node:module'
import path from 'node:path'
const { chromium } = createRequire(import.meta.url)('playwright')

export const app = path.resolve(import.meta.dirname, '../..')
const dist = path.resolve(process.env.DIST || path.join(app, 'dist'))
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' }

export async function openSite() {
  if (!fs.existsSync(path.join(dist, 'index.html'))) {
    console.error('先に npx vite build を実行してください')
    process.exit(1)
  }
  const server = http.createServer((request, response) => {
    let file = path.join(dist, decodeURIComponent(new URL(request.url, 'http://x').pathname))
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html')
    if (!file.startsWith(dist) || !fs.existsSync(file)) return response.writeHead(404).end()
    response.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' })
    fs.createReadStream(file).pipe(response)
  })
  await new Promise((done) => server.listen(Number(process.env.PORT) || 0, '127.0.0.1', done))
  const browser = await chromium.launch()
  return {
    /** 物語を見おわって、お知らせの問いかけにも答えた人のページ。partner … いっしょに暮らしている相棒。before … ページより先に動かすもの */
    async visit(screen, partner, before) {
      const page = await (await browser.newContext({ isMobile: true, hasTouch: true, ...screen })).newPage()
      await page.addInitScript((partner) => {
        const now = new Date().toISOString(), seen = { completed: true, bound: true, learningCompleted: true, tutorialCompletedAt: now }
        const saved = {
          'meguru-echo-prototype-v1': { books: [], memories: [], dragonCompanion: true, motionPreference: 'full', soundOn: false, financialEchoLastLearningAt: now, echoVitalityAllFormsSince: now, ...partner },
          'meguru-salon-profile-v1': { displayName: 'めぐる' }, 'meguru-salon-profile-registered-v1': true,
          'meguru-notify-prompt-v1': { answer: 'declined', at: Date.now(), asks: 3 },
          'meguru-scene3-progress-v1': seen, 'meguru-scene4-progress-v1': seen, 'meguru-scene5-progress-v1': seen,
        }
        for (const [key, value] of Object.entries(saved)) localStorage.setItem(key, JSON.stringify(value))
        window.__MEGURU_BOOT__ = { v: 1, member: { id: 'guide', loginId: 'guide', name: 'めぐる', role: 'member', joinedOn: now.slice(0, 10) } }
      }, partner)
      if (before) await page.addInitScript(before)
      await page.goto(`http://127.0.0.1:${server.address().port}/`)
      await page.waitForFunction(() => document.querySelector('.sanctuary-habitat') && !/loading/.test(document.documentElement.className) && !document.documentElement.classList.contains('meguru-content-waiting'), null, { timeout: 60000 })
      return page
    },
    async close() {
      await browser.close()
      server.close()
    },
  }
}
