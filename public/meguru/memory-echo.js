(() => {
  'use strict'

  const RULES = {
    5: { stage: 's3', line: 2 },
    8: { stage: 's6', line: 3 },
    10: { stage: 's2', line: 2 },
  }
  const sceneNumber = Number(location.pathname.match(/\/scene(\d+)\//)?.[1])
  const rule = RULES[sceneNumber]
  const scene = document.getElementById('scene')
  if (!rule || !scene) return

  let overlay = null
  let textElement = null
  let fadeTimer = 0
  let active = false
  let dismissed = false

  function buildOverlay() {
    overlay = document.createElement('div')
    overlay.id = 'memory-echo'
    overlay.className = 'memory-echo shared-memory-echo'
    overlay.setAttribute('aria-hidden', 'true')
    overlay.setAttribute('aria-label', '回想')
    overlay.hidden = true
    overlay.innerHTML = `
      <img class="memory-echo-background" src="${(window.__SITE_ROOT__||'/')}meguru/assets/morning-garden.webp" alt="" width="1024" height="1536" draggable="false">
      <div class="memory-echo-book open-book-layer" data-smudged="false">
        <img class="open-book-source" src="${(window.__SITE_ROOT__||'/')}meguru/scene2/assets/open-book-reference.png" alt="" width="1536" height="1024" draggable="false">
        <span class="memory-echo-page-text">学べば、生きる。</span>
      </div>
    `
    const visualStage = document.getElementById('visual-stage')
    if (visualStage) visualStage.appendChild(overlay)
    else document.body.appendChild(overlay)
    textElement = overlay.querySelector('.memory-echo-page-text')
  }

  function show() {
    if (!overlay) buildOverlay()
    window.clearTimeout(fadeTimer)
    active = true
    overlay.hidden = false
    overlay.setAttribute('aria-hidden', 'false')
    overlay.classList.remove('is-leaving', 'is-active')
    void overlay.offsetWidth
    overlay.classList.add('is-active')
    scene.dataset.memoryEcho = 'true'
    document.documentElement.dataset.memoryEcho = 'true'
    // 砂嵐ではなく、記憶の光が静かに開く音に合わせる。
    window.MeguruStory.playGlowReveal()
    textElement.textContent = '学べば、生きる。'
  }

  function hide() {
    if (!overlay) return
    active = false
    window.clearTimeout(fadeTimer)
    overlay.setAttribute('aria-hidden', 'true')
    scene.dataset.memoryEcho = 'false'
    document.documentElement.dataset.memoryEcho = 'false'
    if (overlay.hidden) return
    overlay.classList.remove('is-active')
    overlay.classList.add('is-leaving')
    fadeTimer = window.setTimeout(() => {
      overlay.hidden = true
      overlay.classList.remove('is-leaving')
    }, window.MeguruMotion.reduced() ? 0 : 240)
  }

  function check() {
    const matches = scene.dataset.stage === rule.stage && Number(scene.dataset.line) === rule.line
    if (active && !matches) {
      // 通常の次へや対象物の操作で場面が進んだら、回想も終了する。
      dismissed = true
      hide()
      return
    }
    if (dismissed || active) return
    const settled = scene.dataset.typing === 'false' && scene.dataset.transitioning !== 'true' && scene.dataset.effectRunning !== 'true'
    if (matches && settled) show()
  }

  const observer = new MutationObserver(check)
  observer.observe(scene, {
    attributes: true,
    attributeFilter: ['data-stage', 'data-line', 'data-typing', 'data-transitioning', 'data-effect-running'],
  })
  check()
})()