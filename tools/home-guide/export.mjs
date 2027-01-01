// 「ホーム画面に追加する方法」の動画を、mp4 に書き出す。サイトで見るのと同じ画面を、ボタンをかくして、1 コマずつ撮る。
// 使い方：npx vite build のあとで  NODE_PATH=$(npm root -g) node tools/home-guide/export.mjs 出力フォルダ [動画の名前 …]
// 出力フォルダは、このリポジトリの外にする（mp4 は、サイトには入れない）。だれに、どれを送るかは README.md
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import path from 'node:path'
import { app, openSite } from './site.mjs'

/** 動画の名前 → [見たい端末, 「ボタンがちがうとき」の何番めか, mp4 の名前]。順は、パソコンで見たときの src/lib/home-screen.ts の films と同じ */
const FILMS = {
  'iphone-lines': ['iPhone', 0, 'iphone-ios27'],
  'iphone-dots': ['iPhone', 1, 'iphone-ios26'],
  'iphone-share-26': ['iPhone', 2, 'iphone-share-ios26'],
  'iphone-share': ['iPhone', 3, 'iphone-share'],
  'iphone-share-top': ['iPhone', 4, 'iphone-chrome'],
  'android-top': ['Android', 0, 'android'],
  'android-bottom': ['Android', 1, 'android-bottom'],
}
const FPS = 30
/** 終わりの、手順の一覧を見せておく長さ（秒） */
const REST = 4
/** 405 × 720 の画面を 8/3 倍で撮ると、ちょうど 1080 × 1920 になる */
const SCREEN = { viewport: { width: 405, height: 720 }, deviceScaleFactor: 8 / 3 }
const ECHO = { stats: { financial: 3, human: 0, relationship: 0, experience: 0 }, eggReceived: true, evolved: true, evolutionStage: 1, evolutionForm: 'financial', financialEchoVitality: 100 }

const [folder, ...wanted] = process.argv.slice(2)
const names = wanted.length ? wanted : Object.keys(FILMS)
const stop = (message) => { console.error(message); process.exit(1) }
if (!folder) stop('出力フォルダを書いてください。例：node tools/home-guide/export.mjs ../動画')
const out = path.resolve(folder)
if (!path.relative(app, out).startsWith('..')) stop('出力フォルダは、リポジトリの外にしてください（mp4 は、サイトには入れません）')
if (names.some((name) => !FILMS[name])) stop(`動画の名前は、この中から：${Object.keys(FILMS).join(' ')}`)
const site = await openSite()
fs.mkdirSync(out, { recursive: true })

/** 画面の時計を、こちらで 1 コマずつ進められるようにする */
const holdClock = () => {
  const frame = window.requestAnimationFrame.bind(window), cancel = window.cancelAnimationFrame.bind(window)
  let held = null, count = 1e9
  window.requestAnimationFrame = (run) => { if (!held) return frame(run); held.set(++count, run); return count }
  window.cancelAnimationFrame = (id) => { if (!held?.delete(id)) cancel(id) }
  window.holdFrames = () => { held = new Map() }
  window.nextFrame = (now, step) => {
    const runs = [...held.values()]
    held.clear()
    runs.forEach((run) => run(now))
    // CSS の動き（手順の一覧が出るところ）も、同じ時計で
    for (const motion of document.querySelector('.home-guide').getAnimations({ subtree: true })) {
      if (motion.playState === 'running') motion.pause()
      motion.currentTime = Math.min(Number(motion.currentTime) + step, motion.effect.getComputedTiming().endTime)
    }
    return document.querySelector('.home-guide-play').getAttribute('aria-label') === 'もう一度見る'
  }
}

async function openFilm([phone, place]) {
  const page = await site.visit(SCREEN, ECHO, holdClock)
  await page.locator('button[aria-label*="設定"]').first().click()
  await page.getByRole('button', { name: `${phone}のやり方` }).click()
  await page.locator('.home-guide-other').click()
  // ひらく前に、時計を止める。動かしたまま待つと、遅いコマがたまって、絵があらくなることがある（src/home-guide/screen.ts）
  await page.evaluate(() => window.holdFrames())
  await page.locator('.home-guide-bars li button').nth(place).click()
  await page.waitForFunction(() => document.querySelector('.home-guide-canvas')?.width > 300 && !document.querySelector('.home-guide-wait') && document.fonts.check('700 20px "Meguru Guide"'), null, { polling: 100 })
  await page.addStyleTag({ content: '.home-guide-top, .home-guide-controls { display: none !important } .home-guide { padding-block: 24px 34px !important }' })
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
  const page = await openFilm(FILMS[name]), file = path.join(out, `meguru-home-${FILMS[name][2]}.mp4`)
  const film = writeFilm(file)
  let count = 0, ended = false, picture
  while (!ended) {
    ended = await page.evaluate(([now, step]) => window.nextFrame(now, step), [(count * 1000) / FPS, 1000 / FPS])
    picture = await page.screenshot()
    await film.add(picture)
    count++
  }
  for (let rest = 0; rest < REST * FPS; rest++, count++) await film.add(picture)
  await film.end()
  await page.context().close()
  console.log(`${file}  ${(count / FPS).toFixed(1)} 秒, ${(fs.statSync(file).size / 1e6).toFixed(1)} MB`)
}
await site.close()
