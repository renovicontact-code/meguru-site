(() => {
  'use strict'

  const scene = document.getElementById('scene')
  const visualStage = document.getElementById('visual-stage')
  if (!scene || !visualStage) return

  const actionButton = document.getElementById('action-button')
  const choiceGroup = document.getElementById('choice-group')
  const overlayChoiceGroup = scene.dataset.choicesInPanel === 'true' ? null : choiceGroup
  const finalActions = document.getElementById('final-actions')
  const objectHotspot = document.getElementById('object-hotspot')
  const sceneImage = document.getElementById('scene-image')
  if (!actionButton && !choiceGroup && !finalActions) return

  const layer = document.createElement('div')
  layer.className = 'meguru-direct-layer'
  visualStage.appendChild(layer)
  for (const element of [actionButton, overlayChoiceGroup, finalActions]) {
    if (element) layer.appendChild(element)
  }

  function isVisible(element) {
    if (!element || element.hidden) return false
    const style = getComputedStyle(element)
    const rect = element.getBoundingClientRect()
    return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0
  }

  function firstVisible(selectors) {
    for (const selector of selectors) {
      const element = document.querySelector(selector)
      if (isVisible(element)) return element
    }
    return null
  }

  function targetForText(text) {
    const requestedSelector = actionButton?.dataset.targetSelector
    if (requestedSelector) {
      const requestedTarget = document.querySelector(requestedSelector)
      // ディゾルブ中に visibility が切り替わっても、シーンで指定した本を優先する。
      if (requestedTarget) return requestedTarget
    }
    if (isVisible(objectHotspot) && !objectHotspot.disabled) return objectHotspot
    const value = String(text || '')
    const rules = [
      [/ドラゴン|様子|そば/, ['#dragon-emblem', '#dragon-layer']],
      [/卵/, ['#egg-layer']],
      [/エコー|姿/, ['#echo-layer']],
      [/案内|招待/, ['#invitation-paper', '#book-layer', '#page-layer']],
      [/記録|記憶/, ['#book-layer', '#echo-book-placeholder', '#page-bundle', '#page-layer']],
      [/本/, ['#book-layer', '#echo-book-placeholder', '#open-book-layer', '#page-layer']],
      [/ページ/, ['#page-layer', '#page-bundle', '#book-layer', '#open-book-layer']],
      [/ワーク|学び|学習/, ['.scene-desk-monitor', '#invitation-paper', '#page-layer', '#book-layer', '#egg-layer', '#echo-layer', '#dragon-emblem', '#dragon-layer']],
    ]
    for (const [pattern, selectors] of rules) {
      if (pattern.test(value)) {
        const target = firstVisible(selectors)
        if (target) return target
      }
    }
    return firstVisible([
      '#book-layer', '#echo-book-placeholder', '#open-book-layer', '#page-layer', '#page-bundle',
      '#invitation-paper', '#egg-layer', '#echo-layer', '#dragon-emblem', '#dragon-layer',
    ]) || sceneImage
  }

  function stageRect(element) {
    const rect = element.getBoundingClientRect()
    const stage = visualStage.getBoundingClientRect()
    return {
      left: rect.left - stage.left,
      top: rect.top - stage.top,
      width: rect.width,
      height: rect.height,
    }
  }

  function setRect(element, rect) {
    const values = {
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
    }
    for (const [name, value] of Object.entries(values)) {
      if (element.style[name] !== value) element.style[name] = value
    }
  }

  function focusedRect(target) {
    const rect = stageRect(target)
    if (target === objectHotspot) return rect
    const width = Math.max(56, Math.min(170, rect.width * 0.55))
    const height = Math.max(56, Math.min(170, rect.height * 0.55))
    return {
      left: rect.left + (rect.width - width) / 2,
      top: rect.top + (rect.height - height) / 2,
      width,
      height,
    }
  }

  function positionAction() {
    if (!actionButton || actionButton.hidden) return
    const target = targetForText(actionButton.textContent)
    if (!target) return
    const rect = focusedRect(target)
    // 位置と輪のサイズが確定するまでは、古い場所のシグニファイアを見せない。
    // 更新中に一度だけ非表示にしてから、同じフレームで最終位置へ戻す。
    const requestedSize = Number(target.dataset.signifierSize)
    const size = `${Number.isFinite(requestedSize) && requestedSize > 0 ? requestedSize : Math.max(56, Math.max(rect.width, rect.height) * 0.88)}px`
    const nextKey = [rect.left, rect.top, rect.width, rect.height, size].join(':')
    if (actionPositionKey !== nextKey) {
      actionButton.style.visibility = 'hidden'
      actionPositionKey = nextKey
    }
    setRect(actionButton, rect)
    // ボタンの操作領域は対象物に合わせ、光る輪だけは長い辺に合わせた正円にする。
    // シーン側で個別サイズが指定されている場合は、操作領域を変えずに輪だけを調整する。
    if (actionButton.style.getPropertyValue('--signifier-size') !== size) {
      actionButton.style.setProperty('--signifier-size', size)
    }
    actionButton.style.visibility = 'visible'
  }

  function positionGroup(group) {
    if (!group || group.hidden) return
    const target = targetForText(group.textContent)
    if (!target) return
    const targetRect = stageRect(target)
    const stageWidth = visualStage.clientWidth
    const stageHeight = visualStage.clientHeight
    const width = group.offsetWidth
    const height = group.offsetHeight
    let centerX = targetRect.left + targetRect.width / 2
    let centerY = targetRect.top + targetRect.height / 2
    // data-choice-anchor="low" のシーンでは、エコーの顔を隠さないよう選択肢を足元側に置く。
    if (scene.dataset.choiceAnchor === 'low' && target.id === 'echo-layer') {
      centerY = targetRect.top + targetRect.height + height / 2 + 8
    }
    centerX = Math.max(width / 2 + 12, Math.min(stageWidth - width / 2 - 12, centerX))
    const maximumY = Math.max(height / 2 + 60, stageHeight - height / 2 - 170)
    centerY = Math.max(height / 2 + 60, Math.min(maximumY, centerY))
    const left = `${centerX}px`
    const top = `${centerY}px`
    if (group.style.left !== left) group.style.left = left
    if (group.style.top !== top) group.style.top = top
  }

  let scheduled = false
  let actionPositionKey = ''
  function update() {
    scheduled = false
    positionAction()
    positionGroup(overlayChoiceGroup)
    positionGroup(finalActions)
  }
  function schedule() {
    if (scheduled) return
    scheduled = true
    update()
  }

  const observer = new MutationObserver(schedule)
  observer.observe(scene, {
    attributes: true,
    childList: true,
    subtree: true,
    attributeFilter: ['hidden', 'disabled', 'class', 'style', 'data-stage', 'data-line', 'data-action-ready', 'data-target-selector', 'data-signifier-size'],
  })
  window.addEventListener('resize', schedule, { passive: true })
  window.addEventListener('orientationchange', schedule, { passive: true })
  scene.dataset.directControls = 'true'
  schedule()
  window.setTimeout(schedule, 80)
})()
