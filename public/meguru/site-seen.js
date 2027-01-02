// サイトを離れて、また開いたかどうかの見分け。どのページでも、サーバーが account-sync.js のすぐあとに読み込ませる（worker/index.js）。
// - 画面が見えているあいだ、最後に見ていた時刻を sessionStorage に残す（1分ごとと、隠れた・見えたとき）。
// - 30分以上あいていたら「閉じて、また開いた」とみなし、トップページの「ひとりの時間」の印を消して、
//   開いたままのトップページには 'meguru:site-reopened' で知らせる（src/lib/echo-off-time.ts）。
//   動画を見る・学びの書を読むなど、サイトの中にいるあいだは時刻が進むので、離れたことにはならない。
// - タブやアプリを閉じたときは sessionStorage ごと消えるので、この見分けがなくても「また開いた」になる。
(() => {
  'use strict'
  if (window.top !== window && !window.MeguruSoundPage?.top) return // チャットの小窓（iframe）では動かない。音の置き場（docs/sound-shell.md）のすぐ中は、ふつうの画面

  const SEEN_KEY = 'meguru-site-seen-v1'
  const OFF_TIME_KEY = 'meguru-off-time-v1'
  const AWAY = 30 * 60 * 1000
  const EVERY = 60 * 1000

  const touch = () => {
    let away = false
    try {
      const last = Number(window.sessionStorage.getItem(SEEN_KEY))
      const now = Date.now()
      away = last > 0 && now - last >= AWAY
      if (away) window.sessionStorage.removeItem(OFF_TIME_KEY)
      window.sessionStorage.setItem(SEEN_KEY, String(now))
    } catch { return }
    if (away) window.dispatchEvent(new Event('meguru:site-reopened'))
  }

  touch()
  document.addEventListener('visibilitychange', touch)
  window.setInterval(() => { if (document.visibilityState === 'visible') touch() }, EVERY)
})()
