// 動画会員サイトで資産を決定したときの専用音（public/meguru/story-audio.js の orbitDecideGraph）を、
// ブラウザ（Chromium）の OfflineAudioContext でそのまま書き出す。オープニングの四つの資産の音（sfx.py の asset0〜3）に使う。
// サイトで鳴っている合成のしかけを、そのまま動かして録るので、音は動画会員サイトと同じになる。
//
// 使い方: node tools/opening-audio/decide.cjs <出力先のフォルダ> <サンプリング周波数> <大きさ>
//   sfx.py が呼ぶ。資産ごとに <出力先>/<資産>.f32（左右の float32 を、左の全部・右の全部の順に並べたもの）を書く。
//   大きさは、orbitDecideGraph の出力先に置く GainNode の値（sfx.py の DECIDE_LEVEL を参照）。
// 必要なもの: Playwright（require('playwright') で読めること）と、その Chromium。
const fs = require('fs')
const path = require('path')
const { chromium } = require('playwright')

const GENRES = ['financial', 'human', 'relationship', 'experience']
// 書き出す長さ（秒）。いちばん長い金融資産の音でも 1.7 秒ほどで消えきる
const LENGTH = 2.0
// orbitDecideGraph は「いまから 0.01 秒後」に鳴らしはじめるので、その分を頭から切る（0 秒＝鳴りはじめ）
const START = 0.01

async function main() {
  const [outDir, rateArg, levelArg] = process.argv.slice(2)
  const sampleRate = Number(rateArg)
  const level = Number(levelArg)
  if (!outDir || !(sampleRate > 0) || !(level > 0)) {
    console.error('usage: node decide.cjs <outdir> <sampleRate> <level>')
    process.exit(2)
  }
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'meguru', 'story-audio.js'), 'utf8')
  const begin = source.indexOf('// ORBIT-SOUND-START')
  const end = source.indexOf('// ORBIT-SOUND-END')
  if (begin < 0 || end < begin || !source.includes('function orbitDecideGraph(')) {
    throw new Error('story-audio.js に ORBIT-SOUND-START〜END と orbitDecideGraph が見つかりません')
  }
  const graphs = source.slice(begin, end)
  // 高さは、オープニングの曲に合わせる（サイトで BGM に合わせているのと同じしくみ）
  const soundKey = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'meguru', 'sound-key.js'), 'utf8')
  fs.mkdirSync(outDir, { recursive: true })

  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    await page.goto('about:blank')
    await page.evaluate(soundKey)
    await page.evaluate(() => { window.meguruSoundKey.follow({ src: 'opening-movie.mp3', currentTime: 0, paused: false }) })
    for (const [index, genre] of GENRES.entries()) {
      const channels = await page.evaluate(async ({ graphs, genre, seed, sampleRate, level, length, start }) => {
        // 風の音（ノイズ）は Math.random でつくられるので、書き出すたびに同じ音になるよう種を決めておく
        let state = seed >>> 0
        Math.random = () => {
          state = (state + 0x6D2B79F5) >>> 0
          let x = state
          x = Math.imul(x ^ (x >>> 15), x | 1)
          x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
          return ((x ^ (x >>> 14)) >>> 0) / 4294967296
        }
        const orbitDecideGraph = new Function(`${graphs}\nreturn orbitDecideGraph`)()
        const frames = Math.ceil((length + start) * sampleRate)
        const context = new OfflineAudioContext(2, frames, sampleRate)
        const output = context.createGain()
        output.gain.value = level
        output.connect(context.destination)
        orbitDecideGraph(context, output, { genre, tune: window.meguruSoundKey.tune })
        const rendered = await context.startRendering()
        const skip = Math.round(start * sampleRate)
        return [0, 1].map((channel) => Array.from(rendered.getChannelData(channel).subarray(skip)))
      }, { graphs, genre, seed: 9100 + index * 100, sampleRate, level, length: LENGTH, start: START })
      const data = Float32Array.from([...channels[0], ...channels[1]])
      fs.writeFileSync(path.join(outDir, `${genre}.f32`), Buffer.from(data.buffer))
    }
  } finally {
    await browser.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
