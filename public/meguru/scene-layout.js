(() => {
  'use strict'

  // PCの横長画面で、場面の主な素材と操作輪を一つの構図として安全領域へ収める。
  // モバイルでは従来のcover配置を返し、素材の縦横比は変更しない。
  function fit(options) {
    const {
      width,
      height,
      imageWidth,
      imageHeight,
      positionX = 0.5,
      positionY = 0.4,
      scaleMultiplier = 1,
      focalX,
      focalY,
      targetX,
      targetY,
      rects = [],
      enabled = true,
      topMargin = height <= 500 ? 52 : 64,
      bottomMargin = height <= 500 ? 140 : 220,
      sideMargin = 24,
      preserveWhenInside = false,
    } = options
    const baseScale = Math.max(width / imageWidth, height / imageHeight)
    const baseLeft = (width - imageWidth * baseScale) * positionX
    const baseTop = (height - imageHeight * baseScale) * positionY
    const desiredScale = baseScale * scaleMultiplier
    const hasCustomFocus = Number.isFinite(focalX) && Number.isFinite(focalY)
    let scale = desiredScale
    let left = hasCustomFocus
      ? (targetX ?? width * 0.5) - focalX * desiredScale
      : (width - imageWidth * desiredScale) * positionX
    let top = hasCustomFocus
      ? (targetY ?? height * 0.5) - focalY * desiredScale
      : (height - imageHeight * desiredScale) * positionY

    if (enabled && rects.length) {
      const leftSource = Math.min(...rects.map((rect) => rect.x))
      const topSource = Math.min(...rects.map((rect) => rect.y))
      const rightSource = Math.max(...rects.map((rect) => rect.x + rect.width))
      const bottomSource = Math.max(...rects.map((rect) => rect.y + rect.height))
      const groupWidth = rightSource - leftSource
      const groupHeight = bottomSource - topSource
      const centerSourceX = leftSource + groupWidth / 2
      const centerSourceY = topSource + groupHeight / 2
      const currentLeft = left + leftSource * desiredScale
      const currentTop = top + topSource * desiredScale
      const currentRight = left + rightSource * desiredScale
      const currentBottom = top + bottomSource * desiredScale
      const inside = currentLeft >= sideMargin && currentRight <= width - sideMargin && currentTop >= topMargin && currentBottom <= height - bottomMargin

      if (!preserveWhenInside || !inside) {
        const availableWidth = Math.max(120, width - sideMargin * 2)
        const availableHeight = Math.max(120, height - topMargin - bottomMargin)
        const ratio = Math.min(1, availableWidth / (groupWidth * desiredScale), availableHeight / (groupHeight * desiredScale))
        scale = desiredScale * ratio
        if (preserveWhenInside) {
          const scaledWidth = groupWidth * scale
          const scaledHeight = groupHeight * scale
          const originalCenterX = left + centerSourceX * desiredScale
          const originalCenterY = top + centerSourceY * desiredScale
          const centerX = Math.max(sideMargin + scaledWidth / 2, Math.min(width - sideMargin - scaledWidth / 2, originalCenterX))
          const centerY = Math.max(topMargin + scaledHeight / 2, Math.min(height - bottomMargin - scaledHeight / 2, originalCenterY))
          left = centerX - centerSourceX * scale
          top = centerY - centerSourceY * scale
        } else {
          left = width * 0.5 - centerSourceX * scale
          top = topMargin + availableHeight / 2 - centerSourceY * scale
        }
      }
    }

    return { scale, left, top, baseScale, baseLeft, baseTop, zoom: scale / baseScale }
  }

  function dragonRect(options) {
    const reference = { x: 170, y: 900, width: 680, height: 478 }
    const transform = fit({
      ...options,
      imageWidth: 1024,
      imageHeight: 1536,
      positionY: 0.9,
      rects: [reference],
    })
    const referenceHeight = reference.height * transform.scale
    const referenceTop = transform.top + reference.y * transform.scale
    const referenceCenterX = transform.left + (reference.x + reference.width / 2) * transform.scale
    const ratio = Number(options.aspectRatio) > 0 ? Number(options.aspectRatio) : reference.width / reference.height
    const width = referenceHeight * ratio
    return {
      left: referenceCenterX - width / 2,
      top: referenceTop,
      width,
      height: referenceHeight,
    }
  }

  function placeGroundBook(element, stage, panel) {
    const bounds = stage.getBoundingClientRect()
    const panelBounds = panel?.getBoundingClientRect()
    const width = bounds.width
    const height = bounds.height
    const panelTop = panelBounds ? panelBounds.top - bounds.top : height - 180
    const preferredWidth = Math.min(430, Math.max(190, width * (width < 700 ? 0.66 : 0.42)))
    const maxHeight = Math.max(112, panelTop - height * 0.42 - 24)
    const bookHeight = Math.min(preferredWidth * 1024 / 1536, maxHeight)
    const bookWidth = bookHeight * 1536 / 1024
    const rect = {
      left: (width - bookWidth) / 2,
      top: Math.max(height * 0.38, panelTop - bookHeight - 20),
      width: bookWidth,
      height: bookHeight,
    }
    Object.assign(element.style, {
      left: `${rect.left}px`, top: `${rect.top}px`,
      width: `${rect.width}px`, height: `${rect.height}px`,
    })
    return rect
  }

  window.MeguruSceneLayout = Object.freeze({ fit, dragonRect, placeGroundBook })
})()
