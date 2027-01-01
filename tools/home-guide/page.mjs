// 「ホーム画面に追加する方法」の動画の中の、すみか（トップページ）の絵を撮りなおす。庭やボタンの見た目を変えたときに使う。
// 使い方：npx vite build のあとで  NODE_PATH=$(npm root -g) node tools/home-guide/page.mjs  → public/meguru/home-guide/page.webp
// エコー・名前・お知らせは写さない（エコーは、見ている人のものを、動画が上に描く）。
// 動画の中で濃い色をもつのは「押すところ」だけにしたいので、ページの濃いボタンは、うすい色に着がえさせて撮る。
import fs from 'node:fs'
import path from 'node:path'
import { app, openSite } from './site.mjs'

const out = path.resolve(process.argv[2] || path.join(app, 'public/meguru/home-guide/page.webp'))
const WIDE = 864, QUALITY = 0.6

const site = await openSite()
const page = await site.visit({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 3 }, { stats: { financial: 1, human: 0, relationship: 0, experience: 0 }, dragonVitality: 90, evolutionStage: 0, evolved: false })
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
await site.close()
