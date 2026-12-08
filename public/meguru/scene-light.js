(() => {
  'use strict'

  function pondPositionFor(image) {
    if (!image) return null
    const position = image.style.objectPosition || getComputedStyle(image).objectPosition
    const parts = position.split(/\s+/)
    const value = Number.parseFloat(parts[1] ?? parts[0])
    return Number.isFinite(value) ? Math.max(0, Math.min(1, value / 100)) : null
  }

  function entityKind(element) {
    if (element.id === 'dragon-layer') return 'dragon'
    if (element.id === 'echo-layer') {
      const source = element.currentSrc || element.getAttribute('src') || ''
      return /book/i.test(source) ? 'book' : 'dragon'
    }
    return 'book'
  }

  // ドラゴンと本の姿が入れ替わる全シーン共通のディゾルブ。
  // 画像の種類が変わる時だけ発動し、弱った姿から回復した姿への変更などは各シーンの演出に任せる。
  function mountEntityDissolve() {
    const stage = document.querySelector('.visual-stage')
    if (!stage || stage.dataset.entityDissolveMounted === 'true') return
    stage.dataset.entityDissolveMounted = 'true'
    const groups = [
      ['#dragon-layer', '#book-layer', '#open-book-layer'],
      ['#echo-layer', '#echo-book-placeholder'],
    ].map((selectors) => selectors.map((selector) => document.querySelector(selector)).filter(Boolean)).filter((elements) => elements.length > 1)
    if (!groups.length) return

    const reduced = window.MeguruMotion?.reduced() ?? document.documentElement.classList.contains('motion-reduced')
    const state = new Map()
    const snapshot = (element) => ({
      element,
      kind: entityKind(element),
      src: element.currentSrc || element.getAttribute('src') || '',
      className: element.className,
      cssText: element.style.cssText,
    })
    const readState = (elements, previous) => {
      const visible = elements.filter((element) => !element.hidden && element.getClientRects().length > 0)
      if (!visible.length) return null
      if (previous) {
        const same = visible.find((element) => entityKind(element) === previous.kind)
        const other = visible.find((element) => entityKind(element) !== previous.kind)
        if (other && !same) return snapshot(other)
        if (same) return snapshot(same)
      }
      return snapshot(visible[0])
    }
    for (const elements of groups) state.set(elements, readState(elements, null))

    let activeToken = 0
    let active = null
    const restoreVisibility = (transition) => {
      if (!transition) return
      const { element, value, priority } = transition.visibility
      if (value) element.style.setProperty('visibility', value, priority)
      else element.style.removeProperty('visibility')
    }
    const cancelTransition = () => {
      activeToken += 1
      if (!active) return
      window.clearTimeout(active.timer)
      window.cancelAnimationFrame(active.frame)
      restoreVisibility(active)
      active.clones.forEach((clone) => clone.remove())
      active = null
    }
    const makeClone = (source, opacity) => {
      const clone = source.element.cloneNode(true)
      clone.removeAttribute('id')
      clone.querySelectorAll('[id]').forEach((element) => element.removeAttribute('id'))
      clone.className = `${source.className} entity-dissolve-clone`
      clone.style.cssText = source.cssText
      clone.hidden = false
      clone.setAttribute('aria-hidden', 'true')
      clone.dataset.entityDissolveClone = 'true'
      clone.style.animation = 'none'
      clone.style.transition = 'none'
      clone.style.opacity = String(opacity)
      clone.style.pointerEvents = 'none'
      if (clone instanceof HTMLImageElement && source.src) clone.src = source.src
      return clone
    }

    const startTransition = (previous, next) => {
      if (reduced) return
      cancelTransition()
      const token = activeToken
      // 消えていく姿は、いま画面に置かれている位置のまま複製する。
      const oldClone = makeClone({ ...previous, cssText: previous.element.style.cssText || previous.cssText }, 1)
      active = {
        clones: [oldClone],
        timer: 0,
        frame: 0,
        visibility: {
          element: next.element,
          value: next.element.style.visibility,
          priority: next.element.style.getPropertyPriority('visibility'),
        },
      }
      next.element.style.setProperty('visibility', 'hidden', 'important')
      stage.append(oldClone)
      stage.dataset.entityDissolve = 'preparing'
      stage.dataset.entityDissolveFrom = previous.kind
      stage.dataset.entityDissolveTo = next.kind

      // 現れる姿は、各シーンが次の描画で大きさと位置を決めてから複製する。
      // 切り替えた瞬間に複製すると、配置前の原寸画像（画面いっぱいの本など）が映ってしまう。
      active.frame = window.requestAnimationFrame(() => {
        if (token !== activeToken || !active) return
        const placed = {
          ...next,
          className: next.element.className,
          cssText: next.element.style.cssText,
          src: next.element.currentSrc || next.element.getAttribute('src') || next.src,
        }
        const newClone = makeClone(placed, 0)
        newClone.style.removeProperty('visibility')
        active.clones.push(newClone)
        stage.append(newClone)

        const images = newClone instanceof HTMLImageElement ? [newClone] : [...newClone.querySelectorAll('img')]
        const decoded = Promise.all(images.map((image) => {
          if (image.complete && image.naturalWidth > 0) return Promise.resolve()
          if (typeof image.decode === 'function') return image.decode().catch(() => {})
          return Promise.resolve()
        }))
        Promise.race([decoded, new Promise((resolve) => window.setTimeout(resolve, 1600))]).then(() => {
          if (token !== activeToken || !active) return
          oldClone.style.transition = 'opacity 1000ms ease-in-out'
          newClone.style.transition = 'opacity 1000ms ease-in-out'
          void oldClone.offsetWidth
          oldClone.style.opacity = '0'
          newClone.style.opacity = '1'
          stage.dataset.entityDissolve = 'running'
          active.timer = window.setTimeout(() => {
            if (token !== activeToken || !active) return
            restoreVisibility(active)
            active.clones.forEach((clone) => clone.remove())
            active = null
            stage.dataset.entityDissolve = 'complete'
          }, 1040)
        })
      })
    }

    const check = () => {
      // 初期HTMLから最初の場面への変更は、物語の画像切り替えではなく初期化である。
      // story-booting中は状態だけを更新し、配置前の画像を複製しない。
      const initializing = document.documentElement.classList.contains('story-booting')
      for (const elements of groups) {
        const previous = state.get(elements)
        const next = readState(elements, previous)
        // シーンが自前の変身演出を出している間（data-entity-dissolve-skip）は、共通のディゾルブを重ねない。
        const skipped = stage.dataset.entityDissolveSkip === 'true'
        if (!initializing && !skipped && previous && next && previous.kind !== next.kind) startTransition(previous, next)
        state.set(elements, next)
      }
    }
    const observer = new MutationObserver(check)
    observer.observe(stage, { attributes: true, attributeFilter: ['hidden', 'src'], subtree: true })
    const refresh = () => {
      for (const elements of groups) state.set(elements, readState(elements, state.get(elements)))
    }
    window.addEventListener('resize', refresh, { passive: true })
    window.addEventListener('orientationchange', refresh, { passive: true })
    window.addEventListener('pagehide', () => {
      observer.disconnect()
      cancelTransition()
      window.removeEventListener('resize', refresh)
      window.removeEventListener('orientationchange', refresh)
    }, { once: true })
  }

  function mountSceneLight() {
    mountEntityDissolve()
    for (const canvas of document.querySelectorAll('canvas.komorebi-canvas')) {
      if (canvas.dataset.lightMounted === 'true') continue
      const image = canvas.closest('.visual-stage')?.querySelector('.scene-image') ?? document.getElementById('garden-image')
      const reduced = window.MeguruMotion?.reduced() ?? document.documentElement.classList.contains('motion-reduced')
      const cleanup = window.MeguruSanctuaryLight.mount(canvas, {
        reduced,
        pondPositionY: () => pondPositionFor(image),
        motionStrength: Number(canvas.dataset.motionStrength) || 1,
        lightStrength: Number(canvas.dataset.lightStrength) || 1,
      })
      canvas.dataset.lightMounted = 'true'
      window.addEventListener('pagehide', cleanup, { once: true })
    }
  }

  // defer実行中のinteractiveですぐに初期化すると、各シーンのapp.jsより先に
  // HTMLの仮の画像を読み取ってしまう。最初のrender後のDOMContentLoadedで読み取る。
  if (document.readyState === 'complete') mountSceneLight()
  else document.addEventListener('DOMContentLoaded', mountSceneLight, { once: true })
})()
