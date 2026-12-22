// 動画の準備中（動画の画面を読みこんでいるあいだ・再生を押してから映像が動きだすまで・とちゅうで読みこみ待ちになったとき）は、
// AIアシスタントのテロップで「動画を準備しています。少しお待ちください。」と知らせる（文字だけ。声は動画の音と重なるので出さない）。
// 知らせるのは app.js（物語の最初の動画）と video-site-ui.js（動画の画面）。
//   window.dispatchEvent(new CustomEvent('meguru:video-preparing', { detail: { key, preparing, timeout } }))
//   key：どの動画か。preparing：準備中か。timeout：準備中のまま知らせが来なくても、この時間（ミリ秒）で準備中を解く（再生待ちのとき）
// 再生まで導く案内（story-guide.js）が同じ言葉を出しているときや、クイズ・完了の演出のあいだは出さない。
(() => {
  'use strict'

  const TEXT = '動画を準備しています。少しお待ちください。'
  // すぐに準備が終わるときは出さない（ちらつかないように）
  const SHOW_DELAY_MS = 400
  // 出したら、少なくともこの時間は置く（読めないうちに消えないように）
  const MIN_SHOWN_MS = 1400
  const reduced = () => Boolean(window.MeguruMotion?.reduced?.())

  const telop = document.createElement('div')
  telop.className = 'meguru-guide vs-prep-telop'
  telop.hidden = true
  telop.setAttribute('role', 'status')
  telop.innerHTML = '<span class="meguru-guide-speaker">AIアシスタント</span><span class="meguru-guide-text" aria-live="polite" aria-atomic="true"></span>'
  const textElement = telop.querySelector('.meguru-guide-text')
  document.body.append(telop)

  // 準備中の動画：key → 準備中を解く時刻（なければ 0）
  const active = new Map()
  let showTimer = 0
  let hideTimer = 0
  let watch = 0
  let shownAt = 0
  let leaving = null
  let decoder = null

  const visible = (element) => Boolean(element && !element.hidden && element.getClientRects().length)

  // ほかのテロップや演出が出ているあいだは出さない
  function blocked() {
    if (document.hidden) return true
    const guide = [...document.querySelectorAll('body > .meguru-guide')].some((element) => element !== telop && !element.hidden)
    if (guide) return true
    const ceremony = document.getElementById('chest-ceremony')
    return Boolean((ceremony && !ceremony.hidden) || visible(document.getElementById('vs-celebrate')) || visible(document.getElementById('vs-quiz')))
  }

  function preparing() {
    const now = performance.now()
    for (const [key, until] of active) {
      if (until && now >= until) active.delete(key)
    }
    return active.size > 0
  }

  function show() {
    window.clearTimeout(hideTimer)
    hideTimer = 0
    if (leaving) {
      leaving.cancel()
      leaving = null
      return
    }
    if (!telop.hidden) return
    telop.hidden = false
    shownAt = performance.now()
    textElement.textContent = TEXT
    const decode = window.MeguruStory?.decodeText
    if (typeof decode === 'function') {
      let done = false
      const controller = decode(textElement, TEXT, { onComplete: () => { done = true } })
      decoder = done ? null : controller
    }
    if (!reduced()) {
      telop.animate([
        { opacity: 0, transform: 'translate(-50%, 14px)' },
        { opacity: 1, transform: 'translate(-50%, 0)' },
      ], { duration: 420, easing: 'cubic-bezier(.22, 1, .36, 1)' })
    }
  }

  function hide() {
    window.clearTimeout(hideTimer)
    hideTimer = 0
    decoder?.cancel?.()
    decoder = null
    if (telop.hidden || leaving) return
    if (reduced()) {
      telop.hidden = true
      return
    }
    const animation = telop.animate([
      { opacity: 1, transform: 'translate(-50%, 0)' },
      { opacity: 0, transform: 'translate(-50%, 12px)' },
    ], { duration: 260, easing: 'ease-in', fill: 'forwards' })
    leaving = animation
    animation.finished.then(() => {
      if (leaving !== animation) return
      leaving = null
      animation.cancel()
      telop.hidden = true
    }).catch(() => {})
  }

  function update() {
    apply()
    // 準備中のあいだと、出しているあいだは、ほかのテロップが消えたか・時間切れになったかを見張る
    const keepWatching = active.size > 0 || !telop.hidden
    if (keepWatching && !watch) watch = window.setInterval(update, 250)
    else if (!keepWatching && watch) {
      window.clearInterval(watch)
      watch = 0
    }
  }

  function apply() {
    const wanted = preparing()
    const shown = !telop.hidden && !leaving
    if (wanted && !blocked()) {
      window.clearTimeout(hideTimer)
      hideTimer = 0
      if (shown) return
      if (leaving) {
        show()
        return
      }
      if (!showTimer) {
        showTimer = window.setTimeout(() => {
          showTimer = 0
          if (preparing() && !blocked()) show()
        }, SHOW_DELAY_MS)
      }
      return
    }
    window.clearTimeout(showTimer)
    showTimer = 0
    if (!shown) return
    // ほかのテロップや演出が出たときは、すぐに消す。準備ができたときは、読めるだけ置いてから消す
    if (wanted || blocked()) hide()
    else if (!hideTimer) hideTimer = window.setTimeout(hide, Math.max(0, MIN_SHOWN_MS - (performance.now() - shownAt)))
  }

  window.addEventListener('meguru:video-preparing', (event) => {
    const { key, preparing: on, timeout } = event.detail || {}
    if (!key) return
    if (on) active.set(String(key), Number(timeout) > 0 ? performance.now() + Number(timeout) : 0)
    else active.delete(String(key))
    update()
  })
  document.addEventListener('visibilitychange', update)
})()
