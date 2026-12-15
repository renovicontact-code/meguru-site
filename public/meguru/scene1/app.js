(() => {
  'use strict'

  // 地の文の順序と、ディゾルブ・最終文の接続をここで管理する。
  const STORY_LINES = Object.freeze([
    '暖かい木漏れ日を感じた。',
    '目を覚ますと、そこには広い庭があった。',
    '見覚えのない庭だ。',
    'どうしてここにいるのか、思い出せない。',
    'ただ一つだけ、わかることがある。',
    'なぜここに来たのか？',
    'それは...',
    '人生をもっと豊かにするためだ。',
  ])

  // 原画像1024×1536内の、本棚より左側にある机とその周辺だけを指定する。
  const DESK_IMAGE_RECT = Object.freeze({ x: 520, y: 810, width: 170, height: 85 })
  const GROUND_BOOK_RECT = Object.freeze({ x: 561, y: 866, width: 64, height: 43 })
  const IMAGE_OBJECT_POSITION = Object.freeze({ x: 0.5, y: 0.52 })
  const SHOW_DESK_HINT = new URLSearchParams(window.location.search).get('hint') === '1'
  const FINAL_PRELUDE_LINES = Object.freeze(['...', '...', '...'])
  const FINAL_BGM_INTENSITY = Object.freeze([1.25, 1.6, 2])

  const scene = document.getElementById('scene')
  const image = document.getElementById('garden-image')
  const narration = document.getElementById('narration')
  const narrationText = document.getElementById('narration-text')
  const nextLabel = document.getElementById('next-label')
  const deskHotspot = document.getElementById('desk-hotspot')
  const deskEffectLayer = document.getElementById('desk-effect-layer')
  const deskHint = document.getElementById('desk-hint')
  const groundBook = document.getElementById('ground-book')
  const komorebiCanvas = document.getElementById('komorebi-canvas')

  let lineIndex = 0
  let advancing = false
  let finalPreludeIndex = -1
  let glowStarted = false
  let completed = false
  let displayedImageRect = null
  let typeController = null
  let typing = false

  function layoutDesk() {
    const sceneWidth = scene.clientWidth
    const sceneHeight = scene.clientHeight
    if (!sceneWidth || !sceneHeight) return

    const imageWidth = image.naturalWidth || 1024
    const imageHeight = image.naturalHeight || 1536
    const scale = Math.max(sceneWidth / imageWidth, sceneHeight / imageHeight)
    const width = imageWidth * scale
    const height = imageHeight * scale
    const left = (sceneWidth - width) * IMAGE_OBJECT_POSITION.x
    const top = (sceneHeight - height) * IMAGE_OBJECT_POSITION.y
    displayedImageRect = { left, top, width, height }

    groundBook.style.left = `${left + GROUND_BOOK_RECT.x * scale}px`
    groundBook.style.top = `${top + GROUND_BOOK_RECT.y * scale}px`
    groundBook.style.width = `${GROUND_BOOK_RECT.width * scale}px`
    groundBook.style.height = `${GROUND_BOOK_RECT.height * scale}px`

    const targetLeft = left + DESK_IMAGE_RECT.x * scale
    const targetTop = top + DESK_IMAGE_RECT.y * scale
    const targetWidth = DESK_IMAGE_RECT.width * scale
    const targetHeight = DESK_IMAGE_RECT.height * scale
    const hitWidth = Math.max(44, targetWidth)
    const hitHeight = Math.max(44, targetHeight)
    const hitLeft = targetLeft + (targetWidth - hitWidth) / 2
    const hitTop = targetTop + (targetHeight - hitHeight) / 2

    deskHotspot.style.left = `${hitLeft}px`
    deskHotspot.style.top = `${hitTop}px`
    deskHotspot.style.width = `${hitWidth}px`
    deskHotspot.style.height = `${hitHeight}px`

    // 操作領域は机に合わせ、見えるシグニファイアは中心を保った正円にする。
    const glowSize = Math.max(hitWidth, hitHeight)
    deskEffectLayer.style.left = `${hitLeft + (hitWidth - glowSize) / 2}px`
    deskEffectLayer.style.top = `${hitTop + (hitHeight - glowSize) / 2}px`
    deskEffectLayer.style.width = `${glowSize}px`
    deskEffectLayer.style.height = `${glowSize}px`

    const narrationTop = narration.getBoundingClientRect().top - scene.getBoundingClientRect().top
    const hintLeft = Math.min(sceneWidth - 90, Math.max(90, hitLeft + hitWidth / 2))
    const belowTop = hitTop + hitHeight + 8
    const hintTop = belowTop + 36 > narrationTop ? hitTop - 38 : belowTop
    deskHint.style.left = `${hintLeft}px`
    deskHint.style.top = `${hintTop}px`
  }

  function startDeskGlow() {
    if (glowStarted) return
    glowStarted = true
    layoutDesk()

    // 発光演出の接続箇所。別途用意する演出はこのイベントを購読し、
    // detail.effectLayer内に描画する。effectLayerは机の操作を遮らない。
    window.dispatchEvent(new CustomEvent('meguru:scene1-desk-glow-start', {
      detail: {
        scene: 1,
        effectLayer: deskEffectLayer,
        hotspot: deskHotspot,
        imageRect: displayedImageRect,
      },
    }))
  }

  function activateDesk() {
    deskHotspot.disabled = false
    deskHotspot.tabIndex = 0
    deskHotspot.removeAttribute('aria-hidden')
    deskHotspot.dataset.active = 'true'
    scene.dataset.deskReady = 'true'
    deskHint.hidden = !SHOW_DESK_HINT
    startDeskGlow()
  }

  function revealDeskAffordance() {
    if (completed || glowStarted || typing || lineIndex !== STORY_LINES.length - 1) return
    window.MeguruStory.playGlowReveal()
    activateDesk()
    // 間に別のセリフを挟まず、シーン2の冒頭の文と机の光をそのままつなげる。
    completeScene1()
  }

  function startTypewriter(text, onComplete = () => {}) {
    typeController?.cancel()
    typing = true
    scene.dataset.typing = 'true'
    const finalLine = finalPreludeIndex < 0 && lineIndex === STORY_LINES.length - 1
    nextLabel.hidden = true
    nextLabel.textContent = '次へ'
    narration.disabled = true
    narration.setAttribute('aria-label', finalLine ? text : '次のセリフを表示する')

    typeController = window.MeguruStory.typeText(narrationText, text, {
      onComplete: () => {
        typing = false
        typeController = null
        scene.dataset.typing = 'false'
        nextLabel.hidden = false
        narration.disabled = false
        narration.setAttribute('aria-label', finalLine ? text : '次のセリフを表示する')
        onComplete()
      },
    })
  }

  function renderFinalPrelude() {
    scene.dataset.phase = 'ellipsis'
    scene.dataset.ellipsisBeat = String(finalPreludeIndex + 1)
    startTypewriter(FINAL_PRELUDE_LINES[finalPreludeIndex])
  }

  function renderLine() {
    scene.dataset.line = String(lineIndex + 1)
    scene.dataset.phase = lineIndex === STORY_LINES.length - 1 ? 'final' : 'story'
    delete scene.dataset.ellipsisBeat

    if (lineIndex === STORY_LINES.length - 1) window.MeguruStory.stopBgm(700)
    startTypewriter(STORY_LINES[lineIndex], () => {
      if (lineIndex !== STORY_LINES.length - 1) return
      nextLabel.hidden = false
      nextLabel.textContent = '次へ'
      narration.disabled = false
      narration.setAttribute('aria-label', '次へ進み、机の上の本を光らせる')
    })
  }

  function advanceNarration() {
    if (completed || typing) return
    if (advancing) return
    if (lineIndex >= STORY_LINES.length - 1) {
      revealDeskAffordance()
      return
    }
    advancing = true
    const revealGarden = lineIndex === 0 && scene.dataset.awakening === 'dark'
    const revealDuration = revealGarden && !window.MeguruMotion.reduced() ? 1500 : 0
    if (revealGarden) {
      typeController?.cancel()
      typing = false
      scene.dataset.typing = 'false'
      scene.dataset.awakening = revealDuration ? 'revealing' : 'complete'
    }

    if (finalPreludeIndex >= 0) {
      window.MeguruStory.setBgmIntensity(FINAL_BGM_INTENSITY[finalPreludeIndex])
      if (finalPreludeIndex < FINAL_PRELUDE_LINES.length - 1) {
        finalPreludeIndex += 1
        renderFinalPrelude()
      } else {
        finalPreludeIndex = -1
        lineIndex = STORY_LINES.length - 1
        renderLine()
      }
    } else if (lineIndex === STORY_LINES.length - 2) {
      finalPreludeIndex = 0
      renderFinalPrelude()
    } else {
      lineIndex += 1
      if (!revealGarden) renderLine()
    }

    if (revealGarden) {
      scene.dataset.line = '2'
      narrationText.textContent = ''
    }

    if (revealDuration) {
      // 画像が完全に表示されてから、次のセリフのタイプライターを開始する。
      window.setTimeout(() => {
        scene.dataset.awakening = 'complete'
        advancing = false
        renderLine()
      }, revealDuration)
      return
    }

    if (revealGarden) renderLine()
    window.setTimeout(() => {
      advancing = false
    }, 180)
  }

  function completeScene1() {
    if (completed || lineIndex !== STORY_LINES.length - 1 || !glowStarted) return
    completed = true
    deskHotspot.disabled = true
    deskHotspot.dataset.completed = 'true'
    deskHotspot.setAttribute('aria-label', 'シーン1を完了しました')
    scene.dataset.completed = 'true'

    // シーン2への接続箇所。遷移側はこのイベントを購読する。
    // completedを先に確定させるため、連打・二重クリックでも一度だけ発行される。
    window.dispatchEvent(new CustomEvent('meguru:scene2-request', {
      detail: { completedScene: 1 },
    }))

    // 同じ庭の背景を引き継ぎ、黒画面を挟まずシーン2へ接続する。
    try { sessionStorage.setItem('meguru-scene1-to-scene2-handoff-v1', 'true') } catch { /* 保存できない場合も遷移は継続する。 */ }
    window.location.assign(((window.__SITE_ROOT__||'/')+'meguru/scene2/index.html'))
  }

  narration.addEventListener('click', advanceNarration)
  deskHotspot.addEventListener('click', completeScene1)
  image.addEventListener('load', layoutDesk)
  window.addEventListener('resize', layoutDesk, { passive: true })
  window.addEventListener('orientationchange', layoutDesk, { passive: true })

  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(layoutDesk)
    observer.observe(scene)
  }

  window.MeguruSanctuaryLight.mount(komorebiCanvas, {
    reduced: window.MeguruMotion.reduced(),
    pondPositionY: IMAGE_OBJECT_POSITION.y,
    motionStrength: 1.35,
    lightStrength: 1.15,
  })
  window.MeguruStory.registerBgm('./assets/scene1-bgm.mp3')
  window.MeguruStory.bindClickSound(document)
  scene.dataset.line = '1'
  scene.dataset.phase = 'story'
  renderLine()
  layoutDesk()
})()
