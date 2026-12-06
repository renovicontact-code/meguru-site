(() => {
  'use strict'

  const INTERACTIVE_SELECTOR = [
    'button', 'a', 'input', 'textarea', 'select', 'summary', 'label',
    '[role="button"]', '[contenteditable="true"]',
  ].join(',')

  function availableNarration() {
    for (const id of ['narration', 'scene3-opening-narration']) {
      const element = document.getElementById(id)
      if (!element || element.hidden || element.disabled || !element.getClientRects().length) continue
      if (element.closest('[hidden], [inert]')) continue
      const style = getComputedStyle(element)
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) continue
      return element
    }
    return null
  }

  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0) return
    const target = event.target instanceof Element ? event.target : null
    if (!target || target.closest(INTERACTIVE_SELECTOR)) return
    const narration = availableNarration()
    if (!narration || narration.contains(target)) return
    narration.click()
  }, true)
})()
