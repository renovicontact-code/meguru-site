// 動画会員サイトの動き：画面の切り替え・一覧の登場・進み具合の伸び・押したときの手ごたえ・
// 折りたたみ・スクロールでの登場・ヘッダーの縮み・先頭へ戻るボタン。
// すべて、サイトの「動きを減らす」設定（MeguruMotion.reduced）に従う。静止モードでは最後の状態をすぐに見せる。
// 動かすのは transform と opacity（と少しの filter）だけ。JS が動かなくても要素が見えないままにはならない
// （見えない状態から始める指定は、JS が付けるクラスの下だけに書く）。
;(() => {
  'use strict'

  const EASE = 'cubic-bezier(.22,1,.36,1)'
  const reduced = () => Boolean(window.MeguruMotion?.reduced?.())
  const canAnimate = () => typeof Element.prototype.animate === 'function' && !reduced()
  const ASSET_COLORS = { financial: '242, 210, 138', human: '168, 220, 191', relationship: '159, 214, 242', experience: '195, 191, 242' }
  const rgbFor = (asset) => ASSET_COLORS[asset] || ASSET_COLORS.financial

  function play(element, keyframes, options) {
    if (!element || !canAnimate()) return null
    try { return element.animate(keyframes, options) } catch { return null }
  }

  const inViewport = (element, margin = 0) => {
    const rect = element.getBoundingClientRect()
    return rect.top < window.innerHeight - margin && rect.bottom > 0
  }

  // ─── 画面の切り替え（学びの庭 → 資産の一覧 → 動画の画面）。奥へ進むときは右から、戻るときは左から ───

  const DEPTH = { home: 0, menu: 1, task: 2 }
  let lastView = null

  function sweep(asset) {
    const mast = document.querySelector('.video-site-header')
    if (!mast || !canAnimate()) return
    let line = mast.querySelector('.vs-mast-sweep')
    if (!line) {
      line = document.createElement('span')
      line.className = 'vs-mast-sweep'
      line.setAttribute('aria-hidden', 'true')
      mast.appendChild(line)
    }
    line.style.setProperty('--sweep-rgb', rgbFor(asset))
    play(line, [
      { opacity: 0, transform: 'translateX(-60%) scaleX(.4)' },
      { opacity: 1, transform: 'translateX(0) scaleX(1)', offset: .45 },
      { opacity: 0, transform: 'translateX(60%) scaleX(.4)' },
    ], { duration: 720, easing: 'ease-in-out' })
  }

  // update：画面を描きかえる関数。direction は 'forward' | 'back' | 'none'
  function navigate(nextView, update, { asset = '' } = {}) {
    const previous = lastView
    lastView = nextView
    let direction = 'none'
    if (previous !== null && previous !== undefined) {
      if (DEPTH[nextView] > DEPTH[previous]) direction = 'forward'
      else if (DEPTH[nextView] < DEPTH[previous]) direction = 'back'
      else if (nextView !== 'home') direction = 'forward'
    }
    const overlay = document.getElementById('asset-page-transition')
    // 学びの庭から資産を開くときは、資産の絵が広がる専用の演出がすでに流れている
    const ownTransition = overlay && !overlay.hidden
    const celebrating = Boolean(document.querySelector('#vs-celebrate:not([hidden])'))
    if (direction === 'none' || !canAnimate() || celebrating) {
      update()
      return direction
    }
    sweep(asset)
    if (ownTransition) {
      update()
      return direction
    }
    const root = document.documentElement
    if (typeof document.startViewTransition === 'function') {
      root.dataset.vsNav = direction
      try {
        const transition = document.startViewTransition(() => { update() })
        const clear = () => { if (root.dataset.vsNav === direction) delete root.dataset.vsNav }
        transition.finished.then(clear, clear)
        return direction
      } catch {
        delete root.dataset.vsNav
      }
    }
    update()
    const section = document.querySelector('.vs-section:not([hidden])') || document.getElementById('garden-home')
    const dx = direction === 'back' ? -30 : 30
    play(section, [{ opacity: 0, transform: `translateX(${dx}px)` }, { opacity: 1, transform: 'none' }], { duration: 380, easing: EASE })
    return direction
  }

  // ─── 登場：画面内の項目は順に、画面の下の項目はスクロールで見えたときに ───

  let observer = null
  function observe(element) {
    if (!('IntersectionObserver' in window)) return false
    if (!observer) {
      observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return
          observer.unobserve(entry.target)
          showWaiting(entry.target, 0)
        })
      }, { rootMargin: '0px', threshold: 0 })
    }
    element.classList.add('vs-reveal-wait')
    observer.observe(element)
    return true
  }

  function showWaiting(element, delay) {
    element.classList.remove('vs-reveal-wait')
    play(element, [
      { opacity: 0, transform: 'translateY(18px) scale(.985)' },
      { opacity: 1, transform: 'none' },
    ], { duration: 560, delay, easing: EASE, fill: 'backwards' })
    afterReveal(element, delay)
  }

  // 項目が見えたあと：進み具合のバーを伸ばし、数字を数え上げる
  function afterReveal(element, delay = 0) {
    fillBars(element, delay + 180)
    countUp(element, delay + 180)
  }

  function enter(root, { stagger = 55, rows = true } = {}) {
    if (!root) return
    const items = [...root.querySelectorAll('[data-motion-item]')]
    if (!canAnimate()) return
    let index = 0
    items.forEach((item) => {
      if (item.closest('.vs-reveal-wait')) return
      if (inViewport(item, 24)) {
        const delay = Math.min(index, 9) * stagger
        index += 1
        play(item, [
          { opacity: 0, transform: 'translateY(16px)' },
          { opacity: 1, transform: 'none' },
        ], { duration: 520, delay, easing: EASE, fill: 'backwards' })
        afterReveal(item, delay)
      } else if (!observe(item)) {
        afterReveal(item)
      }
    })
    if (rows) {
      root.querySelectorAll('.vs-topic-tasks:not([hidden]), .vs-category-body:not([hidden])').forEach((panel) => staggerRows(panel, 120))
    }
  }

  function staggerRows(panel, baseDelay = 0) {
    if (!canAnimate() || !panel) return
    let index = 0
    panel.querySelectorAll('.vs-task-row').forEach((row) => {
      if (!inViewport(row)) return
      play(row, [
        { opacity: 0, transform: 'translateX(-10px)' },
        { opacity: 1, transform: 'none' },
      ], { duration: 380, delay: baseDelay + Math.min(index, 10) * 38, easing: EASE, fill: 'backwards' })
      index += 1
    })
  }

  // 進み具合のバー（style の scaleX の値まで、0 から伸ばす）
  function fillBars(root, delay = 0) {
    if (!canAnimate() || !root) return
    root.querySelectorAll('.vs-progress > i, .vs-mini-progress > i').forEach((bar) => {
      const target = bar.style.transform || 'scaleX(0)'
      if (target === 'scaleX(0)') return
      play(bar, [{ transform: 'scaleX(0)' }, { transform: target }], { duration: 900, delay, easing: EASE, fill: 'backwards' })
    })
  }

  // 完了率の数字を 0 から数え上げる（最後の値は HTML に書いてあるので、動かなくても正しい数字が出る）
  function countUp(root, delay = 0) {
    if (!canAnimate() || !root) return
    root.querySelectorAll('[data-count]').forEach((element) => {
      const target = Number(element.dataset.count)
      if (!Number.isFinite(target) || target <= 0 || element.dataset.counting) return
      element.dataset.counting = '1'
      const duration = 900
      let start = 0
      element.textContent = '0'
      const step = (now) => {
        if (!start) start = now
        const t = Math.min(1, (now - start) / duration)
        const eased = 1 - Math.pow(1 - t, 3)
        element.textContent = String(Math.round(target * eased))
        if (t < 1) window.requestAnimationFrame(step)
        else delete element.dataset.counting
      }
      window.setTimeout(() => window.requestAnimationFrame(step), delay)
    })
  }

  // ─── 折りたたみ（高さと透明度）。開くときは中の行も順に出す ───

  const running = new WeakMap()
  function toggle(panel, open, { onClosed } = {}) {
    if (!panel) return
    running.get(panel)?.cancel()
    running.delete(panel)
    const finish = () => {
      panel.style.removeProperty('height')
      panel.style.removeProperty('overflow')
      if (!open) {
        panel.hidden = true
        onClosed?.()
      }
    }
    if (!canAnimate()) {
      panel.hidden = !open
      finish()
      return
    }
    if (open) {
      panel.hidden = false
      const height = panel.scrollHeight
      panel.style.overflow = 'hidden'
      const animation = play(panel, [
        { height: '0px', opacity: 0 },
        { height: `${height}px`, opacity: 1 },
      ], { duration: Math.min(520, 240 + height * 0.25), easing: EASE })
      if (!animation) { finish(); return }
      running.set(panel, animation)
      animation.onfinish = () => { running.delete(panel); finish() }
      animation.oncancel = () => { panel.style.removeProperty('height'); panel.style.removeProperty('overflow') }
      staggerRows(panel, 60)
      fillBars(panel, 120)
      countUp(panel, 120)
    } else {
      const height = panel.offsetHeight
      panel.style.overflow = 'hidden'
      const animation = play(panel, [
        { height: `${height}px`, opacity: 1 },
        { height: '0px', opacity: 0 },
      ], { duration: Math.min(380, 200 + height * 0.15), easing: 'cubic-bezier(.4,0,.2,1)' })
      if (!animation) { finish(); return }
      running.set(panel, animation)
      animation.onfinish = () => { running.delete(panel); finish() }
      animation.oncancel = () => { panel.style.removeProperty('height'); panel.style.removeProperty('overflow') }
    }
  }

  // ─── 手ごたえ：まだ開けない行のゆれ・押したところから広がる光・動画の枠の登場・次へのボタン ───

  function shake(element) {
    if (!element) return
    element.classList.remove('is-nudged')
    void element.offsetWidth
    element.classList.add('is-nudged')
    window.setTimeout(() => element.classList.remove('is-nudged'), 2600)
    play(element, [
      { transform: 'translateX(0)' },
      { transform: 'translateX(-7px)' },
      { transform: 'translateX(6px)' },
      { transform: 'translateX(-4px)' },
      { transform: 'translateX(2px)' },
      { transform: 'translateX(0)' },
    ], { duration: 460, easing: 'ease-out' })
    const lock = element.querySelector('.vs-task-status, .vs-category-mark')
    play(lock, [
      { transform: 'rotate(0) scale(1)' },
      { transform: 'rotate(-16deg) scale(1.12)' },
      { transform: 'rotate(12deg) scale(1.12)' },
      { transform: 'rotate(-6deg) scale(1.04)' },
      { transform: 'rotate(0) scale(1)' },
    ], { duration: 560, easing: 'ease-out' })
  }

  const RIPPLE_TARGETS = '.primary, .secondary, .vs-back, .vs-task-row:not(.is-locked), .vs-category-head:not([data-category-locked]), .vs-topic-head, .vs-to-top'
  function ripple(event) {
    if (!canAnimate() || event.button > 0) return
    const target = event.target instanceof Element ? event.target.closest(RIPPLE_TARGETS) : null
    if (!target || target.matches(':disabled, [aria-disabled="true"]')) return
    if (!target.closest('.vs-section, .vs-celebrate, .video-site-header, .vs-to-top, .asset-roulette-panel')) return
    const rect = target.getBoundingClientRect()
    const size = Math.max(rect.width, rect.height) * 2.2
    const dot = document.createElement('span')
    dot.className = 'vs-ripple'
    dot.setAttribute('aria-hidden', 'true')
    dot.style.width = `${size}px`
    dot.style.height = `${size}px`
    dot.style.left = `${event.clientX - rect.left - size / 2}px`
    dot.style.top = `${event.clientY - rect.top - size / 2}px`
    target.classList.add('has-ripple')
    target.appendChild(dot)
    const animation = play(dot, [
      { opacity: 0.32, transform: 'scale(0)' },
      { opacity: 0, transform: 'scale(1)' },
    ], { duration: 620, easing: 'cubic-bezier(.2,.7,.3,1)' })
    const remove = () => dot.remove()
    if (animation) animation.onfinish = remove
    else remove()
  }

  function videoEntrance(frame) {
    if (!frame || !canAnimate()) return
    play(frame, [
      { opacity: 0, transform: 'scale(.965)', filter: 'brightness(.6)' },
      { opacity: 1, transform: 'none', filter: 'brightness(1)' },
    ], { duration: 640, easing: EASE, fill: 'backwards' })
    const light = document.createElement('span')
    light.className = 'vs-video-sweep'
    light.setAttribute('aria-hidden', 'true')
    frame.appendChild(light)
    const animation = play(light, [
      { opacity: 0, transform: 'translateX(-130%) skewX(-16deg)' },
      { opacity: 1, transform: 'translateX(-30%) skewX(-16deg)', offset: .35 },
      { opacity: 0, transform: 'translateX(130%) skewX(-16deg)' },
    ], { duration: 1300, delay: 260, easing: 'ease-in-out', fill: 'backwards' })
    const remove = () => light.remove()
    if (animation) animation.onfinish = remove
    else remove()
  }

  function slideIn(element, delay = 160) {
    play(element, [
      { opacity: 0, transform: 'translateX(36px)' },
      { opacity: 1, transform: 'none' },
    ], { duration: 560, delay, easing: EASE, fill: 'backwards' })
  }

  function pop(element, delay = 0) {
    play(element, [
      { opacity: 0, transform: 'scale(.6)' },
      { opacity: 1, transform: 'scale(1.08)', offset: .6 },
      { opacity: 1, transform: 'scale(1)' },
    ], { duration: 460, delay, easing: 'ease-out', fill: 'backwards' })
  }

  // ─── ヘッダー（広い画面では上に残り、スクロールすると少し縮む）と、先頭へ戻るボタン ───

  let toTop = null
  function setupChrome() {
    const mast = document.querySelector('.video-site-header')
    toTop = document.createElement('button')
    toTop.type = 'button'
    toTop.className = 'vs-to-top'
    toTop.setAttribute('aria-label', 'ページの先頭へ戻る')
    toTop.hidden = true
    toTop.innerHTML = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 14 6-6 6 6"/></svg><span>上へ</span>'
    document.body.appendChild(toTop)
    toTop.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' })
      const title = document.querySelector('.vs-section:not([hidden]) h1[tabindex="-1"]')
      window.setTimeout(() => title?.focus({ preventScroll: true }), reduced() ? 0 : 420)
    })
    let ticking = false
    let shown = false
    const update = () => {
      ticking = false
      const y = window.scrollY
      mast?.classList.toggle('is-condensed', y > 24)
      const open = document.body.classList.contains('is-video-site-open')
      const want = open && y > Math.max(600, window.innerHeight * 0.9)
      if (want === shown) return
      shown = want
      if (want) {
        toTop.hidden = false
        window.requestAnimationFrame(() => toTop.classList.add('is-visible'))
      } else {
        toTop.classList.remove('is-visible')
        window.setTimeout(() => { if (!shown) toTop.hidden = true }, reduced() ? 0 : 260)
      }
    }
    window.addEventListener('scroll', () => {
      if (ticking) return
      ticking = true
      window.requestAnimationFrame(update)
    }, { passive: true })
    window.addEventListener('hashchange', () => window.requestAnimationFrame(update))
    update()
  }

  document.addEventListener('pointerdown', ripple, { passive: true })
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setupChrome, { once: true })
  else setupChrome()

  window.MeguruVideoSiteMotion = Object.freeze({ navigate, enter, staggerRows, fillBars, countUp, toggle, shake, videoEntrance, slideIn, pop, reduced, canAnimate })
})()
