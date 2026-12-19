// シーン6：エコーの回想を、オープニングと同じ絵本（学びの書）で見せる。
// 閉じた本の表紙がひらき、ページがぱらぱらとめくれて最初の見開きへ。タップでセリフ（本の下のテロップ）が進み、
// 見開きのセリフが終わったらページをめくる。最後は本が閉じて、庭（シーン6の続き）へ戻る。
// 本の形・ひらき方・めくり方は、オープニング（src/components/OpeningStorybook.tsx）と同じ値・同じ動きにしてある。
// 絵の上では、場面ごとに小さな動き（羽・葉・土ぼこり・光の粒・季節のうつろい）を重ねる。
(() => {
  'use strict'

  const clamp01 = (value) => Math.min(1, Math.max(0, value))
  const span = (from, to, t) => clamp01((t - from) / (to - from))
  const easeInOut = (p) => 0.5 - Math.cos(Math.PI * clamp01(p)) / 2
  const easeOut = (p) => 1 - (1 - clamp01(p)) ** 3
  const bell = (p, peak = 0.5) => {
    const x = clamp01(p)
    return x < peak ? easeInOut(x / peak) : 1 - easeInOut((x - peak) / (1 - peak))
  }
  // CSS の cubic-bezier と同じ曲線
  function cubicBezier(x1, y1, x2, y2) {
    const ax = 3 * x1 - 3 * x2 + 1
    const bx = 3 * x2 - 6 * x1
    const cx = 3 * x1
    const ay = 3 * y1 - 3 * y2 + 1
    const by = 3 * y2 - 6 * y1
    const cy = 3 * y1
    return (p) => {
      const x = clamp01(p)
      let u = x
      for (let i = 0; i < 6; i += 1) {
        const f = ((ax * u + bx) * u + cx) * u - x
        const d = (3 * ax * u + 2 * bx) * u + cx
        if (Math.abs(d) < 1e-6) break
        u = clamp01(u - f / d)
      }
      return ((ay * u + by) * u + cy) * u
    }
  }

  const ROOT = window.__SITE_ROOT__ || '/'
  const ART = Object.freeze({
    open: `${ROOT}meguru/opening/book-open.webp`,
    cover: `${ROOT}meguru/opening/book-cover.webp`,
    inside: `${ROOT}meguru/opening/book-inside.webp`,
    rays: `${ROOT}meguru/opening/rays.webp`,
  })
  // 効果音：オープニングの効果音のファイル（表紙がひらく・ページをめくる・光る）を、同じ区間で鳴らす
  const SFX = Object.freeze({
    src: `${ROOT}meguru/opening/audio/opening-sfx.mp3`,
    open: [0.4, 4.0],
    'open-reduced': [4.8, 2.3],
    turn0: [7.5, 2.35],
    turn1: [10.25, 2.35],
    turn2: [13.0, 2.35],
    glow: [31.35, 3.8],
    'glow-reduced': [35.55, 3.8],
  })
  const SFX_LEVEL = 1.5

  // 見開きの絵（横 1440×縦 1110。見開きと同じ形）と、カメラの寄せ方・寄せる中心（絵の幅・高さを 1 とした位置）
  const PLATES = Object.freeze({
    sky: { image: './assets/memory-plate-sky.webp', focus: [0.47, 0.42], camera: 'pan-right' },
    branch: { image: './assets/memory-plate-branch.webp', focus: [0.62, 0.56], camera: 'push-in' },
    fall: { image: './assets/memory-plate-fall.webp', focus: [0.64, 0.62], camera: 'drift' },
    shelter: { image: './assets/memory-plate-shelter.webp', focus: [0.36, 0.5], camera: 'push-in' },
    time: { image: './assets/memory-plate-time.webp', focus: [0.45, 0.62], camera: 'pull-out' },
    book: { image: './assets/memory-plate-book.webp', focus: [0.53, 0.5], camera: 'push-in' },
  })

  /* ---------- 本の形（オープニングと同じ値） ---------- */

  const COVER_HINGE_X = 49.6
  // 表紙が左に伏せているあいだ（90° より大きい）は、右ページを表紙の下へ少しだけ差しこんで切る。
  // 蝶番の線ちょうどで切ると、表紙のふちとページのふちが同じ画素で半分ずつ透け、のどに暗い線が出る
  const SEAM_TUCK = 0.3
  const hingeClip = (angle) => COVER_HINGE_X - (angle > 90 ? SEAM_TUCK : 0)
  const COVER_IMAGE_WIDTH = 57.17
  const COVER_SPINE = 0.09556
  const COVER_REACH = COVER_IMAGE_WIDTH * (1 - COVER_SPINE)
  const COVER_CENTER_SHIFT = 22.72
  const COVER_PERSPECTIVE = 190
  const CAMERA_Y = 44
  const PAGES_LEFT = 8.98
  const PAGES_WIDTH = 82.04
  const PAGES_TOP = 5.1
  const PAGES_HEIGHT = 82.95
  const RIFFLE_GUTTER = PAGES_LEFT + PAGES_WIDTH / 2
  const RIFFLE_FOLD = 0.55
  const RIFFLE_PERSPECTIVE = 250

  /* ---------- ひらく・めくる・閉じる時刻（秒） ---------- */

  // オープニングの時刻から 4.45 秒引いた値（封がとける 5.85 秒 → 1.4 秒）。「open」の音も、同じ所から鳴らす
  const UNLOCK = 1.4
  const AJAR = [1.55, 1.85]
  const SWING = [1.93, 3.0]
  const SETTLE = [3.0, 3.35]
  const AJAR_ANGLE = 13
  const AJAR_REST = 10
  const swingEase = cubicBezier(0.42, 0.0, 0.62, 0.96)
  const popEase = cubicBezier(0.2, 0.9, 0.3, 1.25)
  const closeEase = cubicBezier(0.38, 0.0, 0.8, 0.55)
  const riffleEase = cubicBezier(0.36, 0.02, 0.3, 1)
  const RIFFLE_STARTS = [2.7, 2.88, 3.03, 3.15, 3.27, 3.41]
  const RIFFLE_DURATIONS = [0.62, 0.55, 0.5, 0.5, 0.55, 0.7]
  const RIFFLE_LAST = RIFFLE_STARTS.length - 1
  const RIFFLE_DONE = RIFFLE_STARTS[RIFFLE_LAST] + RIFFLE_DURATIONS[RIFFLE_LAST]
  const RIFFLE_FIRST_DOWN = RIFFLE_STARTS[0] + RIFFLE_DURATIONS[0]
  const FIRST_IN = [3.45, 3.75]
  const INTRO_END = 4.3
  // 「動きを減らす」：閉じた本が薄れて、ひらいた本があらわれる
  const REDUCED_OPEN = [0.9, 1.5]
  const REDUCED_INTRO_END = 1.8
  // ページをめくる（オープニングと同じ：0.7 秒 + 0.5 秒）
  const FLIP_SECONDS = 1.2
  const REDUCED_FLIP_SECONDS = 0.65
  // めくる紙の絵が描けるのを待つ上限（ミリ秒）
  const FLIP_READY_WAIT = 600
  // 本を閉じる：左半分を持ちあげて右へかぶせ（〜1.65 秒）、小さくはずみ、表紙が光ってから庭へ戻る
  const CLOSE = [0.25, 1.65]
  const CLOSE_BOUNCE = 0.32
  const CLOSE_END = 2.75
  const REDUCED_CLOSE = [0.2, 0.8]
  const REDUCED_CLOSE_END = 1.3
  // カメラ：見開きが落ちついてから、この秒数をかけてゆっくり寄る・引く・流れる
  const CAMERA_MAX = 1.08
  const CAMERA_SECONDS = 16
  // テロップを出してから、次のタップを受けつけるまで（続けて押して、読まずに進まないように）
  const TAP_GAP = 0.4
  // 表紙と最初の見開きの絵の読みこみを待つ、いちばん長い時間（秒）。過ぎたら絵を待たずに動きだす
  const ART_WAIT = 3.5
  const NEXT_HINT_AFTER = 0.75

  function coverAngle(t) {
    if (t <= AJAR[0]) return 0
    if (t < SWING[0]) {
      const pop = AJAR_ANGLE * popEase(span(AJAR[0], AJAR[1], t))
      return pop - (AJAR_ANGLE - AJAR_REST) * easeInOut(span(AJAR[1], SWING[0], t))
    }
    if (t < SETTLE[0]) return AJAR_REST + (180 - AJAR_REST) * swingEase(span(SWING[0], SWING[1], t))
    const q = span(SETTLE[0], SETTLE[1], t)
    return 180 - 5.5 * Math.abs(Math.sin(q * Math.PI * 1.6)) * (1 - q) ** 1.6
  }
  const coverSlide = (t) => easeInOut(span(2.0, 2.85, t))
  const spineRoll = (angle) => 88 * easeInOut(clamp01(angle / 70))
  const cameraX = (slide) => 50 + COVER_CENTER_SHIFT * (1 - slide)

  /* ---------- スタイルの書きこみ ---------- */

  // 同じ値を書きなおさない（スタイルの再計算を増やさない）
  const written = new WeakMap()
  function put(element, property, value) {
    if (!element) return
    let cache = written.get(element)
    if (!cache) {
      cache = new Map()
      written.set(element, cache)
    }
    if (cache.get(property) === value) return
    cache.set(property, value)
    element.style.setProperty(property, value)
  }
  // 不透明度を書き、0 のあいだは描かない
  function fade(element, opacity) {
    put(element, 'opacity', opacity.toFixed(3))
    put(element, 'visibility', opacity > 0.001 ? 'visible' : 'hidden')
  }
  // 3D でまわる紙や板の、表と裏のどちらを見せるか（turned：表がこちらを向いた 0° から何度まわったか）
  function showSide(front, back, turned) {
    const a = ((turned % 360) + 360) % 360
    const frontShows = a < 90 || a > 270
    put(front, 'opacity', frontShows ? '1' : '0')
    put(back, 'opacity', frontShows ? '0' : '1')
  }

  const chromeLike = () => /Chrome\//.test(navigator.userAgent)
  // めくる紙を、画面のきめの倍で並べる倍率（Chrome では立体に回す層が等倍の細かさで描かれ、絵がぼやけるため）
  const leafSupersample = () => (chromeLike() ? Math.min(3, Math.max(1, Math.round(window.devicePixelRatio || 1))) : 1)

  function el(tag, className = '', attrs = null) {
    const node = document.createElement(tag)
    if (className) node.className = className
    if (attrs) for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value)
    return node
  }
  function picture(className, src) {
    return el('img', className, { src, alt: '', draggable: 'false', decoding: 'async' })
  }

  /* ---------- カメラ ---------- */

  function cameraAt(plate, progress, reduced) {
    let camera = { scale: 1.03, x: 0, y: 0 }
    if (!reduced) {
      const e = easeInOut(progress)
      switch (plate.camera) {
        case 'push-in': camera = { scale: 1 + 0.07 * e, x: 0, y: 0 }; break
        case 'pull-out': camera = { scale: 1.08 - 0.07 * e, x: 0, y: 0 }; break
        case 'pan-left': camera = { scale: 1.08, x: -3 + 6 * e, y: 0 }; break
        case 'pan-right': camera = { scale: 1.08, x: 3 - 6 * e, y: 0 }; break
        case 'drift': camera = { scale: 1.04 + 0.03 * e, x: 1.2 - 2.4 * e, y: 0.8 - 1.6 * e }; break
        default: break
      }
    }
    // 絵がページの外へはみ出さない（紙が見えない）範囲に収める
    const [fx, fy] = plate.focus
    const slack = camera.scale - 1
    const x = Math.min(slack * fx * 100, Math.max(-slack * (1 - fx) * 100, camera.x))
    const y = Math.min(slack * fy * 100, Math.max(-slack * (1 - fy) * 100, camera.y))
    return { scale: camera.scale, x, y }
  }
  const cameraTransform = (camera) => (
    `translate3d(${(camera.x / CAMERA_MAX).toFixed(3)}%, ${(camera.y / CAMERA_MAX).toFixed(3)}%, 0) scale(${(camera.scale / CAMERA_MAX).toFixed(4)})`
  )
  // 動かさない写し（めくる紙・閉じるときに運ぶ左ページ）。Safari では平面の動きにして、別の層にしない
  const stillCameraTransform = (camera) => (
    chromeLike()
      ? cameraTransform(camera)
      : `translate(${(camera.x / CAMERA_MAX).toFixed(3)}%, ${(camera.y / CAMERA_MAX).toFixed(3)}%) scale(${(camera.scale / CAMERA_MAX).toFixed(4)})`
  )
  function placeCamera(camera, plate) {
    const [fx, fy] = plate.focus
    camera.style.left = `${(-fx * (CAMERA_MAX - 1) * 100).toFixed(3)}%`
    camera.style.top = `${(-fy * (CAMERA_MAX - 1) * 100).toFixed(3)}%`
    camera.style.transformOrigin = `${(fx * 100).toFixed(1)}% ${(fy * 100).toFixed(1)}%`
  }

  /* ---------- 紙（見開き一枚） ---------- */

  // plate：刷る絵（null なら白い紙）。transform：カメラの位置。fx：絵の上に重ねる動きの画布（本物の見開きだけ）
  function buildSheet(plate, transform, options = {}) {
    const sheet = el('div', 'mb-sheet')
    sheet.append(picture('mb-paper', ART.open))
    if (plate) {
      const frame = el('div', `mb-frame${options.live ? ' is-live' : ''}`)
      const camera = el('div', 'mb-camera')
      placeCamera(camera, plate)
      if (transform) camera.style.transform = transform
      camera.append(picture('mb-art', plate.image))
      if (options.fx) camera.append(...options.fx)
      frame.append(camera, el('div', 'mb-print'))
      sheet.append(frame)
      sheet.mbCamera = camera
    }
    if (options.faded) sheet.classList.add('is-faded')
    return sheet
  }

  /* ---------- 表紙 ---------- */

  function buildCover() {
    const box = el('div', 'mb-coverbox')
    const ground = el('span', 'mb-cover-ground')
    ground.append(el('span'))
    ground.firstChild.append(el('i'))
    const shadow = el('span', 'mb-cover-shadow')
    shadow.append(el('span'))
    shadow.firstChild.append(el('i'))
    const spine = el('div', 'mb-cover-spine')
    const spineShade = el('i', 'mb-cover-spine-shade')
    spine.append(picture('', ART.cover), spineShade)
    const hinge = el('div', 'mb-cover-hinge')
    const front = el('div', 'mb-cover-front')
    const coverShade = el('i', 'mb-cover-shade')
    const shine = el('span', 'mb-cover-shine')
    const shineBand = el('i')
    shine.append(shineBand)
    const flare = el('span', 'mb-cover-flare')
    const flareGlow = el('i', 'is-glow')
    const flareRing = el('i', 'is-ring')
    const flareStar = el('i', 'is-star')
    flare.append(flareGlow, flareRing, flareStar)
    front.append(picture('', ART.cover), coverShade, shine, flare)
    const back = el('div', 'mb-cover-back')
    const clip = el('div', 'mb-cover-back-clip')
    const inside = picture('mb-cover-inside', ART.inside)
    const carry = el('div', 'mb-cover-carry')
    const insideLight = el('i', 'mb-cover-inside-light')
    const insideShade = el('i', 'mb-cover-inside-shade')
    clip.append(picture('mb-cover-back-paper', ART.open), inside, carry, insideLight, insideShade)
    back.append(clip)
    const edge = el('i', 'mb-cover-edge')
    hinge.append(front, back, edge)
    box.append(ground, shadow, spine, hinge)
    return { box, ground, shadow, spine, spineShade, hinge, front, coverShade, shine, shineBand, flareGlow, flareRing, flareStar, back, inside, carry, insideLight, insideShade, edge }
  }

  /* ---------- ぱらぱらとめくれる紙 ---------- */

  // 面ごとの絵の置き方（オープニングの riffleFace と同じ）。紙一枚は見開きの半分（L）で、内側と外側に折れる
  const RIFFLE_INNER = RIFFLE_FOLD + 0.004
  function riffleFace(from, width) {
    const left = (-from / width) * 100
    const size = (2 / width) * 100
    const at = Math.abs(size - 100) < 1e-6 ? 0 : (left / (100 - size)) * 100
    return { left: `${left.toFixed(3)}%`, width: `${size.toFixed(3)}%`, mask: `var(--mb-page-shape) ${at.toFixed(3)}% 0 / ${size.toFixed(3)}% 100% no-repeat` }
  }
  const RIFFLE_FACES = {
    innerFront: riffleFace(1, RIFFLE_INNER),
    innerBack: riffleFace(1 - RIFFLE_INNER, RIFFLE_INNER),
    outerFront: riffleFace(1 + RIFFLE_FOLD, 1 - RIFFLE_FOLD),
    outerBack: riffleFace(0, 1 - RIFFLE_FOLD),
  }

  function buildRiffle(firstPlate, reduced) {
    const riffle = el('div', 'mb-riffle')
    const castRight = el('div', 'mb-riffle-cast is-right')
    const castLeft = el('div', 'mb-riffle-cast is-left')
    riffle.append(castRight, castLeft)
    const firstCamera = stillCameraTransform(cameraAt(firstPlate, 0, reduced))
    const leaves = RIFFLE_STARTS.map((_, index) => {
      const last = index === RIFFLE_LAST ? firstPlate : null
      const ss = last ? leafSupersample() : 1
      const leaf = el('div', 'mb-riffle-leaf')
      leaf.dataset.ss = String(ss)
      if (ss !== 1) leaf.style.setProperty('--mb-ss', String(ss))
      const face = (place, plate, classes) => {
        const node = el('div', `mb-riffle-face ${classes}`)
        const sheet = buildSheet(plate, plate ? firstCamera : null)
        sheet.style.left = place.left
        sheet.style.width = place.width
        const shade = el('i', 'mb-riffle-shade')
        shade.style.webkitMask = place.mask
        shade.style.mask = place.mask
        node.append(sheet, shade)
        return { node, shade }
      }
      const innerFront = face(RIFFLE_FACES.innerFront, null, 'is-inner is-front')
      const innerBack = face(RIFFLE_FACES.innerBack, last, 'is-inner is-back')
      const outer = el('div', 'mb-riffle-outer')
      const outerFront = face(RIFFLE_FACES.outerFront, null, 'is-front')
      const outerBack = face(RIFFLE_FACES.outerBack, last, 'is-back')
      outer.append(outerFront.node, outerBack.node)
      leaf.append(innerFront.node, innerBack.node, outer)
      riffle.append(leaf)
      const castR = el('i')
      const castL = el('i')
      castRight.append(castR)
      castLeft.append(castL)
      return {
        leaf,
        outer,
        faces: [innerFront.node, innerBack.node, outerFront.node, outerBack.node],
        shades: [innerFront.shade, innerBack.shade, outerFront.shade, outerBack.shade],
        casts: [castR, castL],
      }
    })
    return { riffle, castRight, castLeft, leaves }
  }

  /* ---------- 絵の上の小さな動き ---------- */

  // 座標は絵（1440×1110）の上の px。二枚の画布：ふつうに重ねるもの（羽・葉・土ぼこり・暗がり）と、光として重ねるもの（光・粒・文字）
  const PLATE_W = 1440
  const PLATE_H = 1110
  const WARM = [255, 228, 160]
  const rand = (from, to) => from + Math.random() * (to - from)
  const pick = (list) => list[Math.floor(Math.random() * list.length)]
  const FEATHER_COLORS = ['#fff8f3', '#fde4ee', '#f1e6ff', '#e4f1ff', '#fff2d8', '#ffeef4']
  const LEAF_COLORS = ['#8db65a', '#a7c56c', '#7a9f4b', '#bfd27a']
  const AUTUMN_COLORS = ['#e2953c', '#d2702f', '#e9b94c', '#bb5a2c']
  const PETAL_COLORS = ['#f8c9d9', '#fbdbe6', '#f3b5ca', '#fde6ee']
  const LETTERS = Array.from('まなびのしょきおくたまごあいうえおかきくけこさしすせそ学書記憶卵心光')
  const MAX_ITEMS = 160

  function createFx() {
    const base = el('canvas', 'mb-fx')
    const light = el('canvas', 'mb-fx is-light')
    light.style.mixBlendMode = 'screen'
    const baseCtx = base.getContext('2d')
    const lightCtx = light.getContext('2d')
    let items = []
    let emitters = []
    let glows = new Map()
    let timers = []
    let vignette = 0
    let vignetteTarget = 0
    let beam = null
    let flash = null
    let level = 1
    let levelTarget = 1
    let clock = 0
    let measured = null
    let drawnEmpty = false

    // 画布の大きさは、見開きを置きなおしたときと画面の大きさが変わったときだけ測る（毎フレーム測らない）
    function resize() {
      if (!measured) {
        measured = { width: base.offsetWidth, height: base.offsetHeight }
        drawnEmpty = false
      }
      const { width, height } = measured
      if (!width || !height) {
        measured = null
        return false
      }
      // 大きな画面では、きめを少し落として軽くする（等倍より粗くはしない）
      const ratio = Math.max(1, Math.min(2, window.devicePixelRatio || 1) * (width > 760 ? 0.75 : 1))
      const w = Math.max(1, Math.round(width * ratio))
      const h = Math.max(1, Math.round(height * ratio))
      for (const canvas of [base, light]) {
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w
          canvas.height = h
        }
      }
      return true
    }

    function add(item) {
      if (items.length >= MAX_ITEMS) items.shift()
      items.push({ age: 0, rot: 0, vr: 0, sway: 0, phase: rand(0, Math.PI * 2), drag: 0, gravity: 0, ...item })
    }

    // ひとつずつの粒のつくり方
    const make = {
      // burst：ぶつかった所から、まわりへ散る（枝は右から来るので、少し左上へ寄せる）。そのあと、ゆっくり舞い落ちる
      feather(x, y, burst = false) {
        const angle = burst ? rand(-Math.PI, Math.PI) : rand(1.2, 1.9)
        const speed = burst ? rand(150, 380) : rand(20, 50)
        add({ kind: 'feather', x, y, vx: Math.cos(angle) * speed - (burst ? 90 : 0), vy: Math.sin(angle) * speed - (burst ? 110 : 0), gravity: 46, drag: burst ? 1.2 : 0.4, len: rand(40, 72), color: pick(FEATHER_COLORS), rot: rand(0, Math.PI * 2), vr: rand(-3, 3), sway: rand(18, 34), life: rand(3.4, 4.8) })
      },
      leaf(x, y, colors = LEAF_COLORS, burst = false) {
        const angle = burst ? rand(-Math.PI, Math.PI) : rand(1.3, 1.8)
        const speed = burst ? rand(160, 400) : rand(25, 55)
        add({ kind: 'leaf', x, y, vx: Math.cos(angle) * speed - (burst ? 80 : 0), vy: Math.sin(angle) * speed - (burst ? 90 : 0), gravity: 46, drag: burst ? 1.2 : 0.35, size: rand(17, 28), color: pick(colors), rot: rand(0, Math.PI * 2), vr: rand(-4, 4), sway: rand(16, 30), life: rand(3.4, 5) })
      },
      twig(x, y) {
        const angle = rand(-Math.PI, Math.PI)
        const speed = rand(200, 460)
        add({ kind: 'twig', x, y, vx: Math.cos(angle) * speed - 60, vy: Math.sin(angle) * speed - 160, gravity: 420, drag: 0.6, len: rand(14, 30), rot: rand(0, Math.PI * 2), vr: rand(-12, 12), life: rand(1.2, 1.8) })
      },
      petal(x, y) {
        add({ kind: 'petal', x, y, vx: rand(-25, 25), vy: rand(38, 70), size: rand(9, 15), color: pick(PETAL_COLORS), rot: rand(0, Math.PI * 2), vr: rand(-3, 3), sway: rand(20, 36), life: rand(6, 9) })
      },
      snow(x, y) {
        add({ kind: 'snow', x, y, vx: rand(-12, 12), vy: rand(30, 58), size: rand(3, 7), sway: rand(10, 22), life: rand(7, 11) })
      },
      // 土ぼこり：草の色に埋もれないよう、白っぽい土の色のもや
      dust(x, y, power = 1) {
        add({ kind: 'dust', x: x + rand(-18, 18), y: y + rand(-8, 8), vx: rand(-60, 60) * power, vy: rand(-55, -15) * power, drag: 1.8, r0: rand(16, 30), r1: rand(80, 150) * (0.7 + 0.3 * power), life: rand(1.3, 2.1), alpha: rand(0.4, 0.56) })
      },
      // はね上がる小さな土くれ
      speck(x, y, power = 1) {
        const angle = rand(-Math.PI * 0.92, -Math.PI * 0.08)
        const speed = rand(140, 330) * power
        add({ kind: 'speck', x: x + rand(-30, 30), y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, gravity: 620, drag: 0.4, size: rand(2.4, 4.8), life: rand(0.9, 1.4), color: pick(['#8a6a48', '#9c7b55', '#6f5639', '#a88a62']) })
      },
      mote(x, y, options = {}) {
        add({ kind: 'mote', x, y, vx: options.vx ?? rand(-14, 14), vy: options.vy ?? rand(-22, -6), size: rand(2.6, 5.6), life: options.life ?? rand(3.5, 6), sway: rand(6, 14), tone: options.tone ?? WARM })
      },
      sparkle(x, y, options = {}) {
        add({ kind: 'sparkle', x, y, vx: options.vx ?? rand(-12, 12), vy: options.vy ?? rand(-30, -8), size: options.size ?? rand(13, 26), life: options.life ?? rand(0.9, 1.7), drag: options.drag ?? 0.6, rot: rand(0, 0.8), toX: options.toX, toY: options.toY })
      },
      streak(y) {
        add({ kind: 'streak', x: PLATE_W + rand(20, 200), y, vx: -rand(900, 1500), vy: rand(-20, 20), len: rand(140, 280), life: 2.2, alpha: rand(0.24, 0.42) })
      },
      letter(x, y) {
        add({ kind: 'letter', ch: pick(LETTERS), x, y, vx: rand(-10, 10), vy: rand(-48, -26), size: rand(22, 36), life: rand(2.6, 3.6), sway: rand(8, 16), rot: rand(-0.3, 0.3) })
      },
    }

    // 続けて出すもの（rate：1 秒あたりの数）
    function emit(kind, rate, until = Infinity) {
      emitters.push({ kind, rate, until, acc: Math.random() })
    }
    function spawnFrom(emitter) {
      switch (emitter.kind) {
        case 'streak': make.streak(rand(80, PLATE_H - 120)); break
        case 'mote': make.mote(rand(80, PLATE_W - 80), rand(120, PLATE_H - 60)); break
        case 'feather-fall': make.feather(rand(200, PLATE_W - 160), -30); break
        case 'leaf-slow': make.leaf(rand(500, PLATE_W - 60), -30); break
        case 'rise': make.sparkle(760 + rand(-120, 120), 560 + rand(-50, 40), { vy: rand(-90, -40), life: rand(1.4, 2.2), size: rand(9, 18) }); break
        case 'seasons': {
          // 春の花びら → 夏の葉 → 秋の葉 → 冬の雪（3.2 秒ずつ）
          const season = Math.floor(clock / 3.2) % 4
          const x = rand(-40, PLATE_W + 40)
          if (season === 0) make.petal(x, -20)
          else if (season === 1) make.leaf(x, -20)
          else if (season === 2) make.leaf(x, -20, AUTUMN_COLORS)
          else make.snow(x, -14)
          break
        }
        case 'horizon': make.mote(rand(980, 1380), rand(300, 420), { vx: rand(16, 40), vy: rand(-8, 4), life: rand(2.6, 4), tone: [255, 236, 190] }); break
        default: break
      }
    }

    // 光：名前ごとに一つ（あとから呼ぶと、その明るさ・大きさへなめらかに移る）
    function glow(name, x, y, radius, intensity, pulse = 0) {
      const current = glows.get(name)
      if (current) Object.assign(current, { x, y, radiusTarget: radius, target: intensity, pulse })
      else glows.set(name, { x, y, radius: radius * 0.7, radiusTarget: radius, level: 0, target: intensity, pulse })
    }

    const api = {
      canvases: [base, light],
      make,
      emit,
      glow,
      later(seconds, run) { timers.push({ at: clock + seconds, run }) },
      vignette(value) { vignetteTarget = value },
      beam() { beam = { age: 0 } },
      flash(x, y) { flash = { x, y, age: 0 } },
      burst(kind, x, y, count) {
        for (let i = 0; i < count; i += 1) {
          if (kind === 'feather') make.feather(x + rand(-30, 30), y + rand(-40, 40), true)
          else if (kind === 'leaf') make.leaf(x + rand(-30, 30), y + rand(-40, 30), LEAF_COLORS, true)
          else if (kind === 'twig') make.twig(x + rand(-12, 12), y + rand(-12, 12))
        }
      },
      sparkles(x, y, count, spread) {
        for (let i = 0; i < count; i += 1) {
          api.later(i * rand(0.12, 0.3), () => make.sparkle(x + rand(-spread, spread), y + rand(-spread * 0.7, spread * 0.7)))
        }
      },
      dust(points, gap) {
        points.forEach(([x, y], index) => api.later(index * gap, () => {
          for (let i = 0; i < 3; i += 1) make.dust(x, y, 0.7)
          for (let i = 0; i < 3; i += 1) make.speck(x, y, 0.7)
        }))
      },
      dustBurst(x, y, count) {
        for (let i = 0; i < count; i += 1) make.dust(x + rand(-220, 220), y + rand(-10, 14), 1.25)
        for (let i = 0; i < count; i += 1) make.speck(x + rand(-200, 200), y, 1.1)
      },
      // 光の粒が、まわりから一点（胸）へ吸いこまれていく
      gather(x, y, count) {
        for (let i = 0; i < count; i += 1) {
          api.later(i * 0.06, () => {
            const angle = rand(0, Math.PI * 2)
            const distance = rand(170, 300)
            make.sparkle(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance * 0.75, { vx: 0, vy: 0, life: rand(1.0, 1.4), size: rand(8, 16), drag: 0, toX: x, toY: y })
          })
        }
      },
      // 本から金の粒が立ちのぼる
      rise(x, y, count) {
        for (let i = 0; i < count; i += 1) {
          api.later(i * 0.05, () => make.sparkle(x + rand(-90, 90), y + rand(-30, 30), { vx: rand(-60, 60), vy: rand(-260, -110), life: rand(1.6, 2.6), size: rand(16, 30), drag: 0.9 }))
        }
      },
      // 記憶の文字が、ほどけて薄れていく
      letters(x, y, count) {
        for (let i = 0; i < count; i += 1) api.later(i * 0.2, () => make.letter(x + rand(-170, 170), y + rand(-70, 50)))
      },
      fadeTo(value) { levelTarget = value },
      invalidate() { measured = null },
      clear() {
        items = []
        emitters = []
        glows = new Map()
        timers = []
        vignette = 0
        vignetteTarget = 0
        beam = null
        flash = null
        level = 1
        levelTarget = 1
        clock = 0
        drawnEmpty = false
        for (const canvas of [base, light]) {
          const context = canvas.getContext('2d')
          context.setTransform(1, 0, 0, 1, 0, 0)
          context.clearRect(0, 0, canvas.width, canvas.height)
        }
      },
      update(dt) {
        clock += dt
        level += (levelTarget - level) * Math.min(1, dt * 5)
        vignette += (vignetteTarget - vignette) * Math.min(1, dt * 0.9)
        timers = timers.filter((timer) => {
          if (timer.at > clock) return true
          timer.run()
          return false
        })
        emitters = emitters.filter((emitter) => {
          if (clock > emitter.until) return false
          emitter.acc += emitter.rate * dt
          while (emitter.acc >= 1) {
            emitter.acc -= 1
            spawnFrom(emitter)
          }
          return true
        })
        for (const item of glows.values()) {
          item.level += (item.target - item.level) * Math.min(1, dt * 1.6)
          item.radius += (item.radiusTarget - item.radius) * Math.min(1, dt * 1.6)
        }
        items = items.filter((item) => {
          item.age += dt
          if (item.age >= item.life) return false
          if (item.toX !== undefined) {
            // 吸いこまれる粒：はじめはゆっくり、近づくほど速く
            const p = easeInOut(item.age / item.life)
            item.x = item.x + (item.toX - item.x) * Math.min(1, dt * (1.2 + 6 * p))
            item.y = item.y + (item.toY - item.y) * Math.min(1, dt * (1.2 + 6 * p))
          } else {
            item.vy += item.gravity * dt
            const drag = Math.max(0, 1 - item.drag * dt)
            item.vx *= drag
            item.vy *= drag
            item.x += item.vx * dt + (item.sway ? Math.sin(clock * 2.2 + item.phase) * item.sway * dt : 0)
            item.y += item.vy * dt
            // 落ちる羽・葉・花びらは、ゆるやかな速さに落ちつく
            if (item.kind === 'feather' || item.kind === 'leaf' || item.kind === 'petal') item.vy = Math.min(item.vy, 95)
            if (item.kind === 'snow') item.vy = Math.min(item.vy, 60)
          }
          item.rot += item.vr * dt
          return item.y < PLATE_H + 80 && item.x > -320 && item.x < PLATE_W + 320
        })
        if (beam) beam.age += dt
        if (flash) {
          flash.age += dt
          if (flash.age > 0.6) flash = null
        }
      },
      draw() {
        if (!resize()) return
        let busy = level >= 0.01 && (items.length > 0 || vignette > 0.004 || Boolean(beam) || Boolean(flash))
        if (!busy && level >= 0.01) for (const item of glows.values()) if (item.level > 0.004) busy = true
        // 何も描くものがなく、もう消してあるときは、何もしない
        if (!busy && drawnEmpty) return
        drawnEmpty = !busy
        const sx = base.width / PLATE_W
        const sy = base.height / PLATE_H
        baseCtx.setTransform(1, 0, 0, 1, 0, 0)
        baseCtx.clearRect(0, 0, base.width, base.height)
        lightCtx.setTransform(1, 0, 0, 1, 0, 0)
        lightCtx.clearRect(0, 0, light.width, light.height)
        baseCtx.setTransform(sx, 0, 0, sy, 0, 0)
        lightCtx.setTransform(sx, 0, 0, sy, 0, 0)
        if (!busy) return
        baseCtx.globalAlpha = level
        lightCtx.globalAlpha = level
        // 体が動かない：まわりが暗くなる
        if (vignette > 0.004) {
          const gradient = baseCtx.createRadialGradient(PLATE_W * 0.4, PLATE_H * 0.52, PLATE_W * 0.18, PLATE_W * 0.45, PLATE_H * 0.5, PLATE_W * 0.78)
          gradient.addColorStop(0, 'rgba(12, 14, 30, 0)')
          gradient.addColorStop(1, `rgba(12, 14, 30, ${(vignette * level).toFixed(3)})`)
          baseCtx.globalAlpha = 1
          baseCtx.fillStyle = gradient
          baseCtx.fillRect(0, 0, PLATE_W, PLATE_H)
          baseCtx.globalAlpha = level
        }
        for (const item of glows.values()) drawGlow(lightCtx, item, clock)
        if (beam) drawBeam(lightCtx, beam)
        for (const item of items) {
          const life = item.age / item.life
          const alpha = Math.min(1, item.age / 0.25) * (1 - span(0.72, 1, life))
          if (alpha <= 0.003) continue
          switch (item.kind) {
            case 'feather': drawFeather(baseCtx, item, alpha * 0.92); break
            case 'leaf': drawLeaf(baseCtx, item, alpha * 0.9); break
            case 'petal': drawPetal(baseCtx, item, alpha * 0.9); break
            case 'twig': drawTwig(baseCtx, item, alpha); break
            case 'dust': drawDust(baseCtx, item, life); break
            case 'snow': drawSnow(lightCtx, item, alpha * 0.9); break
            case 'mote': drawMote(lightCtx, item, alpha * (0.55 + 0.45 * Math.sin(item.age * 3 + item.phase))); break
            case 'sparkle':
              // 明るい絵の上でも見えるよう、星の芯はふつうに重ね、光のにじみは明るく重ねる
              drawSparkleCore(baseCtx, item, life)
              drawSparkle(lightCtx, item, life)
              break
            case 'streak': drawStreak(baseCtx, item, alpha); break
            case 'speck': drawSpeck(baseCtx, item, alpha); break
            case 'letter': drawLetter(lightCtx, item, life); break
            default: break
          }
        }
        if (flash) {
          const a = (1 - flash.age / 0.6) ** 2
          const gradient = lightCtx.createRadialGradient(flash.x, flash.y, 0, flash.x, flash.y, 320)
          gradient.addColorStop(0, `rgba(255, 252, 240, ${(0.95 * a).toFixed(3)})`)
          gradient.addColorStop(0.35, `rgba(255, 240, 210, ${(0.45 * a).toFixed(3)})`)
          gradient.addColorStop(1, 'rgba(255, 240, 210, 0)')
          lightCtx.fillStyle = gradient
          lightCtx.fillRect(flash.x - 320, flash.y - 320, 640, 640)
        }
      },
    }
    return api
  }

  function drawGlow(ctx, item, clock) {
    const pulse = item.pulse ? 0.82 + 0.18 * Math.sin((clock * Math.PI * 2) / item.pulse) : 1
    const a = item.level * pulse
    if (a < 0.004) return
    const r = item.radius * (0.94 + 0.06 * pulse)
    const gradient = ctx.createRadialGradient(item.x, item.y, 0, item.x, item.y, r)
    gradient.addColorStop(0, `rgba(255, 250, 232, ${(0.9 * a).toFixed(3)})`)
    gradient.addColorStop(0.3, `rgba(${WARM[0]}, ${WARM[1]}, ${WARM[2]}, ${(0.5 * a).toFixed(3)})`)
    gradient.addColorStop(1, `rgba(${WARM[0]}, ${WARM[1]}, ${WARM[2]}, 0)`)
    ctx.fillStyle = gradient
    ctx.fillRect(item.x - r, item.y - r, r * 2, r * 2)
  }

  // 君が来てくれた：左上から、あたたかい光が本のほうへさしこむ
  function drawBeam(ctx, beam) {
    const a = 0.42 * easeInOut(span(0, 1.6, beam.age))
    if (a < 0.004) return
    ctx.save()
    ctx.translate(120, -60)
    ctx.rotate(0.62)
    const gradient = ctx.createLinearGradient(0, -170, 0, 170)
    gradient.addColorStop(0, 'rgba(255, 236, 190, 0)')
    gradient.addColorStop(0.5, `rgba(255, 236, 190, ${a.toFixed(3)})`)
    gradient.addColorStop(1, 'rgba(255, 236, 190, 0)')
    ctx.fillStyle = gradient
    ctx.beginPath()
    ctx.moveTo(0, -60)
    ctx.lineTo(1150, -190)
    ctx.lineTo(1150, 190)
    ctx.lineTo(0, 60)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }

  function drawFeather(ctx, item, alpha) {
    const length = item.len
    const width = length * 0.27
    ctx.save()
    ctx.translate(item.x, item.y)
    ctx.rotate(item.rot + Math.sin(item.age * 3 + item.phase) * 0.35)
    ctx.globalAlpha *= alpha
    ctx.beginPath()
    ctx.moveTo(-length / 2, 0)
    ctx.quadraticCurveTo(-length * 0.15, -width, length / 2, -width * 0.12)
    ctx.quadraticCurveTo(-length * 0.05, width * 0.85, -length / 2, 0)
    ctx.closePath()
    ctx.fillStyle = item.color
    ctx.fill()
    ctx.strokeStyle = 'rgba(176, 150, 170, 0.55)'
    ctx.lineWidth = 1.3
    ctx.beginPath()
    ctx.moveTo(-length / 2 - 5, 0.6)
    ctx.lineTo(length / 2 - 2, -width * 0.1)
    ctx.stroke()
    ctx.restore()
  }

  function drawLeaf(ctx, item, alpha) {
    const size = item.size
    ctx.save()
    ctx.translate(item.x, item.y)
    ctx.rotate(item.rot)
    // くるくる回る：横幅をゆらして、葉が裏返るように見せる
    ctx.scale(1, 0.45 + 0.55 * Math.abs(Math.sin(item.age * 2.4 + item.phase)))
    ctx.globalAlpha *= alpha
    ctx.beginPath()
    ctx.moveTo(-size, 0)
    ctx.quadraticCurveTo(0, -size * 0.62, size, 0)
    ctx.quadraticCurveTo(0, size * 0.62, -size, 0)
    ctx.closePath()
    ctx.fillStyle = item.color
    ctx.fill()
    ctx.strokeStyle = 'rgba(70, 60, 30, 0.35)'
    ctx.lineWidth = 1.1
    ctx.beginPath()
    ctx.moveTo(-size * 1.15, 0)
    ctx.lineTo(size * 0.9, 0)
    ctx.stroke()
    ctx.restore()
  }

  function drawPetal(ctx, item, alpha) {
    const size = item.size
    ctx.save()
    ctx.translate(item.x, item.y)
    ctx.rotate(item.rot)
    ctx.scale(1, 0.5 + 0.5 * Math.abs(Math.sin(item.age * 2 + item.phase)))
    ctx.globalAlpha *= alpha
    ctx.beginPath()
    ctx.moveTo(0, -size)
    ctx.bezierCurveTo(size * 0.9, -size * 0.6, size * 0.7, size * 0.7, 0, size)
    ctx.bezierCurveTo(-size * 0.7, size * 0.7, -size * 0.9, -size * 0.6, 0, -size)
    ctx.fillStyle = item.color
    ctx.fill()
    ctx.restore()
  }

  function drawTwig(ctx, item, alpha) {
    ctx.save()
    ctx.translate(item.x, item.y)
    ctx.rotate(item.rot)
    ctx.globalAlpha *= alpha
    ctx.strokeStyle = 'rgba(112, 84, 58, 0.9)'
    ctx.lineWidth = 3.6
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(-item.len / 2, 0)
    ctx.lineTo(item.len / 2, 0)
    ctx.stroke()
    ctx.restore()
  }

  function drawDust(ctx, item, life) {
    const r = item.r0 + (item.r1 - item.r0) * easeOut(life)
    const a = item.alpha * Math.min(1, item.age / 0.12) * (1 - life) ** 1.4
    if (a < 0.004) return
    const gradient = ctx.createRadialGradient(item.x, item.y, 0, item.x, item.y, r)
    gradient.addColorStop(0, `rgba(247, 238, 218, ${a.toFixed(3)})`)
    gradient.addColorStop(0.55, `rgba(236, 222, 196, ${(a * 0.55).toFixed(3)})`)
    gradient.addColorStop(1, 'rgba(236, 222, 196, 0)')
    ctx.fillStyle = gradient
    ctx.fillRect(item.x - r, item.y - r, r * 2, r * 2)
  }

  function drawSpeck(ctx, item, alpha) {
    ctx.fillStyle = item.color
    ctx.save()
    ctx.globalAlpha *= alpha
    ctx.beginPath()
    ctx.arc(item.x, item.y, item.size, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  function drawSnow(ctx, item, alpha) {
    const gradient = ctx.createRadialGradient(item.x, item.y, 0, item.x, item.y, item.size * 1.6)
    gradient.addColorStop(0, `rgba(255, 255, 255, ${(0.95 * alpha).toFixed(3)})`)
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)')
    ctx.fillStyle = gradient
    ctx.fillRect(item.x - item.size * 2, item.y - item.size * 2, item.size * 4, item.size * 4)
  }

  function drawMote(ctx, item, alpha) {
    if (alpha <= 0.003) return
    const [r, g, b] = item.tone
    const radius = item.size * 3
    const gradient = ctx.createRadialGradient(item.x, item.y, 0, item.x, item.y, radius)
    gradient.addColorStop(0, `rgba(255, 252, 240, ${(0.95 * alpha).toFixed(3)})`)
    gradient.addColorStop(0.3, `rgba(${r}, ${g}, ${b}, ${(0.55 * alpha).toFixed(3)})`)
    gradient.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)
    ctx.fillStyle = gradient
    ctx.fillRect(item.x - radius, item.y - radius, radius * 2, radius * 2)
  }

  function drawSparkle(ctx, item, life) {
    const a = Math.sin(Math.PI * clamp01(life))
    if (a <= 0.003) return
    const size = item.size * (0.5 + 0.5 * a)
    ctx.save()
    ctx.translate(item.x, item.y)
    ctx.rotate(item.rot + life * 0.8)
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 1.4)
    gradient.addColorStop(0, `rgba(255, 253, 242, ${a.toFixed(3)})`)
    gradient.addColorStop(0.3, `rgba(255, 230, 160, ${(0.55 * a).toFixed(3)})`)
    gradient.addColorStop(1, 'rgba(255, 220, 140, 0)')
    ctx.fillStyle = gradient
    ctx.fillRect(-size * 1.4, -size * 1.4, size * 2.8, size * 2.8)
    ctx.fillStyle = `rgba(255, 253, 240, ${(0.95 * a).toFixed(3)})`
    ctx.beginPath()
    const k = size * 0.14
    ctx.moveTo(0, -size)
    ctx.lineTo(k, -k)
    ctx.lineTo(size, 0)
    ctx.lineTo(k, k)
    ctx.lineTo(0, size)
    ctx.lineTo(-k, k)
    ctx.lineTo(-size, 0)
    ctx.lineTo(-k, -k)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }

  function drawSparkleCore(ctx, item, life) {
    const a = Math.sin(Math.PI * clamp01(life))
    if (a <= 0.02) return
    const size = item.size * (0.5 + 0.5 * a) * 0.66
    const k = size * 0.16
    ctx.save()
    ctx.translate(item.x, item.y)
    ctx.rotate(item.rot + life * 0.8)
    ctx.fillStyle = `rgba(255, 216, 128, ${(0.8 * a).toFixed(3)})`
    ctx.beginPath()
    ctx.moveTo(0, -size)
    ctx.lineTo(k, -k)
    ctx.lineTo(size, 0)
    ctx.lineTo(k, k)
    ctx.lineTo(0, size)
    ctx.lineTo(-k, k)
    ctx.lineTo(-size, 0)
    ctx.lineTo(-k, -k)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }

  function drawStreak(ctx, item, alpha) {
    const gradient = ctx.createLinearGradient(item.x, item.y, item.x + item.len, item.y)
    gradient.addColorStop(0, `rgba(255, 255, 255, ${(item.alpha * alpha).toFixed(3)})`)
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)')
    ctx.strokeStyle = gradient
    ctx.lineWidth = 2.8
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(item.x, item.y)
    ctx.lineTo(item.x + item.len, item.y - item.len * 0.04)
    ctx.stroke()
  }

  function drawLetter(ctx, item, life) {
    // あらわれて、ほどけるように薄れていく
    const a = Math.min(1, life / 0.2) * (1 - easeInOut(span(0.35, 1, life)))
    if (a <= 0.003) return
    ctx.save()
    ctx.translate(item.x, item.y)
    ctx.rotate(item.rot)
    ctx.font = `${Math.round(item.size)}px "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = `rgba(255, 226, 150, ${(0.85 * a).toFixed(3)})`
    ctx.fillText(item.ch, 0, 0)
    ctx.restore()
  }

  /* ---------- 見開きごとの動き ---------- */

  // ambient：見開きが落ちついたときから続く動き。lines[i]：i 番目のセリフが出たときの動き（resume のときも、その行だけ動かす）
  const PROGRAMS = {
    sky: {
      ambient(fx) {
        fx.emit('streak', 2.4)
        fx.emit('mote', 0.9)
        fx.glow('egg', 570, 464, 120, 0.32, 2.6)
      },
      lines: [
        (fx) => fx.sparkles(570, 464, 4, 90),
        (fx) => fx.sparkles(570, 464, 3, 90),
      ],
    },
    branch: {
      ambient(fx) {
        fx.emit('streak', 1.8)
      },
      lines: [
        (fx) => {
          fx.glow('egg', 750, 700, 150, 0.45, 2.2)
          fx.sparkles(750, 700, 5, 110)
        },
        (fx, book) => {
          fx.flash(1195, 666)
          book.shake()
          book.impact(0.9)
          fx.burst('feather', 1180, 660, 20)
          fx.burst('leaf', 1170, 630, 11)
          fx.burst('twig', 1190, 660, 7)
        },
        (fx) => fx.glow('egg', 750, 700, 200, 0.75, 1.6),
        (fx) => {
          fx.glow('egg', 750, 700, 170, 0.55, 2.4)
          fx.sparkles(750, 700, 3, 120)
        },
      ],
    },
    fall: {
      ambient(fx) {
        fx.emit('feather-fall', 0.7, 7)
      },
      lines: [
        (fx, book) => {
          book.impact(0.55)
          book.shake()
          fx.dust([[70, 905], [170, 912], [270, 920], [380, 924], [480, 926]], 0.11)
        },
        (fx, book) => {
          book.impact(1)
          book.shake()
          fx.dustBurst(600, 922, 10)
          fx.later(0.8, () => {
            fx.glow('egg', 1030, 728, 170, 0.75, 1.8)
            fx.sparkles(1030, 728, 6, 120)
          })
        },
      ],
    },
    shelter: {
      ambient(fx) {
        fx.emit('leaf-slow', 0.35)
        fx.glow('chest', 518, 600, 150, 0.42, 2.8)
      },
      lines: [
        (fx) => fx.vignette(0.34),
        (fx) => {
          fx.vignette(0.34)
          fx.emit('horizon', 2.2, Infinity)
        },
        (fx, book) => {
          fx.vignette(0.16)
          fx.gather(518, 600, 22)
          fx.glow('chest', 518, 600, 240, 1.0, 1.4)
          fx.later(2.4, () => fx.glow('chest', 518, 600, 130, 0.32, 2.6))
          book.sound('glow')
        },
      ],
    },
    time: {
      ambient(fx) {
        fx.emit('seasons', 5.2)
      },
      lines: [
        () => {},
        (fx, book) => {
          book.fadeArt(true)
          fx.letters(640, 780, 16)
        },
        (fx, book) => {
          book.fadeArt(true)
          fx.glow('chest', 600, 842, 130, 0.7, 1.3)
        },
      ],
    },
    book: {
      ambient(fx) {
        fx.emit('mote', 2.2)
        fx.glow('book', 760, 548, 210, 0.32, 3)
      },
      lines: [
        () => {},
        (fx) => fx.beam(),
        (fx, book) => {
          fx.beam()
          fx.glow('book', 760, 548, 320, 0.95, 1.6)
          fx.rise(760, 540, 26)
          book.sound('glow')
        },
        (fx) => {
          fx.beam()
          fx.glow('book', 760, 548, 250, 0.6, 2.2)
          fx.emit('rise', 3)
        },
      ],
    },
  }

  /* ---------- 絵本 ---------- */

  // options:
  //   spreads: [{ plate: 'sky', lines: [...] }, ...]   spread / line：はじめる見開きとセリフ
  //   intro：表紙がひらくところから（false なら、ひらいた本で始める）
  //   reduced：「動きを減らす」  scene：うしろの場面（ひらいているあいだは触れないようにする）
  //   onLine(spread, line)：セリフが出たとき  onReturn()：本が閉じきって庭へ戻る直前  onClosed()：絵本が消えたあと
  function open(options) {
    const spreads = options.spreads.map((spread) => ({ ...spread, art: PLATES[spread.plate] }))
    const reduced = Boolean(options.reduced)
    const state = {
      phase: 'intro',
      t: 0,
      spread: Math.max(0, Math.min(spreads.length - 1, options.spread || 0)),
      line: 0,
      cameraT: 0,
      shownAt: 0,
      clock: 0,
      raf: 0,
      last: null,
      closed: false,
      turnIndex: 0,
      faded: false,
      introSounded: false,
      flip: null,
      leaving: false,
      focused: false,
      coverTimer: 0,
      nextHadFocus: false,
    }
    state.line = Math.max(0, Math.min(spreads[state.spread].lines.length - 1, options.line || 0))
    const intro = options.intro !== false

    // ---- 部品 ----
    const root = el('section', `mb${reduced ? ' is-reduced' : ''}`, { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'エコーの記憶（絵本）', tabindex: '-1' })
    const backdrop = el('div', 'mb-backdrop', { 'aria-hidden': 'true' })
    for (let i = 0; i < 16; i += 1) {
      const mote = el('i')
      const size = 2 + ((i * 7) % 4)
      mote.style.left = `${(i * 61) % 100}%`
      mote.style.top = `${18 + ((i * 37) % 70)}%`
      mote.style.width = `${size}px`
      mote.style.height = `${size}px`
      mote.style.animationDelay = `${-(i * 1.7) % 14}s`
      backdrop.append(mote)
    }
    const top = el('div', 'mb-top')
    // 回想の途中でも、シーンと同じくすみかへ戻れる（進みぐあいは、そのセリフまで保存されている）
    const home = el('a', 'mb-home', { href: ROOT })
    home.textContent = 'すみかにもどる'
    const badge = el('span', 'mb-badge')
    badge.textContent = 'エコーの記憶'
    const skip = el('button', 'mb-pill mb-skip', { type: 'button' })
    skip.textContent = 'スキップ'
    top.append(home, badge, skip)
    const stage = el('div', 'mb-stage', { 'aria-hidden': 'true' })
    const wrap = el('div', 'mb-wrap')
    const halo = el('div', 'mb-halo')
    halo.append(el('i'))
    const rays = el('div', 'mb-rays')
    rays.append(picture('', ART.rays))
    const book = el('div', 'mb-book')
    const openArt = picture('mb-open', ART.open)
    const pages = el('div', 'mb-pages')
    const glow = el('span', 'mb-glow')
    const glowRight = el('i', 'is-right')
    const glowWide = el('i', 'is-wide')
    glow.append(glowRight, glowWide)
    const cover = buildCover()
    const flash = el('i', 'mb-flash')
    book.append(openArt, pages, glow, cover.box, flash)
    wrap.append(halo, rays, book)
    stage.append(wrap)
    const captions = el('div', 'mb-captions', { 'aria-live': 'polite' })
    const next = el('button', 'mb-next', { type: 'button' })
    const nextLabel = el('span', 'mb-next-label')
    nextLabel.textContent = 'タップで次へ'
    next.append(nextLabel, el('i'))
    next.hidden = true
    root.append(backdrop, top, stage, captions, next)

    const fx = createFx()
    let live = null // 今の見開き（本物の紙）
    let riffle = null

    function mountLive(index, progress = 0) {
      const spread = spreads[index]
      const sheet = buildSheet(spread.art, cameraTransform(cameraAt(spread.art, progress, reduced)), { live: true, fx: reduced ? null : fx.canvases, faded: false })
      pages.append(sheet)
      fx.invalidate()
      return sheet
    }

    // 絵を先に読みこんでおく（めくるときに、白い紙が見えないように）
    const decoded = new Map()
    function decodePlate(plate) {
      if (!decoded.has(plate.image)) {
        const image = new Image()
        image.decoding = 'async'
        image.src = plate.image
        decoded.set(plate.image, (image.decode ? image.decode() : Promise.resolve()).catch(() => {}))
      }
      return decoded.get(plate.image)
    }
    // 表紙・ひらいた本・最初に見せる見開きを先に読みこみ、そろうまでは動きださない
    // （遅い回線でも、絵のない所で表紙だけが動いたり、文字だけが先に出たりしないように）。長引いたら ART_WAIT 秒で始める
    const firstArt = [ART.cover, ART.open, ART.inside].map((src) => decodePlate({ image: src }))
    firstArt.push(decodePlate(spreads[state.spread].art))
    for (const spread of spreads) decodePlate(spread.art)
    let artReady = false
    Promise.race([Promise.all(firstArt), new Promise((resolve) => window.setTimeout(resolve, ART_WAIT * 1000))]).then(() => { artReady = true })
    // 効果音のファイルは、最初の音（表紙がひらく音）までに音声へ変換しておく
    if (window.MeguruStory?.prepareSprite) window.MeguruStory.prepareSprite(SFX.src)
    else window.MeguruStory?.preloadSprite?.(SFX.src)

    // 鳴らしている効果音（庭へ戻るときに、すぐ消せるように）
    const sounding = []
    function sound(name) {
      const segment = SFX[name]
      if (!segment || state.leaving) return
      const handle = window.MeguruStory?.playSprite?.(SFX.src, segment[0], segment[1], { level: SFX_LEVEL })
      if (!handle || typeof handle.stop !== 'function') return
      const now = performance.now()
      for (let i = sounding.length - 1; i >= 0; i -= 1) if (sounding[i].until < now) sounding.splice(i, 1)
      sounding.push({ handle, until: now + (segment[1] + 0.6) * 1000 })
    }
    function silence() {
      for (const entry of sounding.splice(0)) entry.handle.stop(0.15)
    }

    // 見開きの中の動き（本の側の操作）
    const bookApi = {
      shake() {
        if (reduced) return
        pages.classList.remove('is-shaking')
        void pages.offsetWidth
        pages.classList.add('is-shaking')
      },
      impact(strength) {
        window.MeguruStory?.playImpact?.(strength)
      },
      sound(name) {
        sound(reduced && name === 'glow' ? 'glow-reduced' : name)
      },
      fadeArt(on) {
        state.faded = on
        live?.classList.toggle('is-faded', on)
      },
    }

    // いま見えている光や粒を写した画布。めくる紙や、閉じるときに運ぶ左ページに貼り、すっと消す
    // （本物の画布は本物の見開きの中にあり、めくる紙に隠されるので、写しがないと一度に消えて見える）
    function stillFx() {
      if (reduced) return null
      return fx.canvases.map((source) => {
        const copy = el('canvas', `${source.className} is-still`)
        copy.width = source.width
        copy.height = source.height
        if (source.style.mixBlendMode) copy.style.mixBlendMode = source.style.mixBlendMode
        try {
          copy.getContext('2d')?.drawImage(source, 0, 0)
        } catch { /* 写せないときは、何も描かない */ }
        return copy
      })
    }

    // 「タップで次へ」を隠す・出す。このボタンを押して隠れるときは、操作先を本（ダイアログ）の中に残し、
    // 次に出したときにボタンへ戻す（キーボードや読み上げで、操作先がページの外へ外れないように）
    function hideNext() {
      if (document.activeElement === next) {
        state.nextHadFocus = true
        root.focus({ preventScroll: true })
      }
      next.hidden = true
    }
    function showNext() {
      next.hidden = false
      if (!state.nextHadFocus) return
      state.nextHadFocus = false
      const active = document.activeElement
      if (!active || active === root || active === document.body) next.focus({ preventScroll: true })
    }

    // 動きを減らす設定：光や粒は出さず、音・ぶつかる音・絵の色あせだけを起こす（見開きの動きは shake の中で止めてある）
    const quietFx = new Proxy({}, { get: () => () => {} })
    function startSpreadFx(index, line) {
      fx.clear()
      const program = PROGRAMS[spreads[index].plate]
      if (!reduced) program?.ambient?.(fx)
      program?.lines?.[line]?.(reduced ? quietFx : fx, bookApi)
    }

    // ---- テロップ ----
    function showCaption(text) {
      for (const old of captions.querySelectorAll('.mb-caption:not(.is-out)')) {
        old.classList.remove('is-in')
        old.classList.add('is-out')
        window.setTimeout(() => old.remove(), 400)
      }
      if (!text) return
      const caption = el('p', 'mb-caption is-in')
      caption.textContent = text
      caption.style.setProperty('--mb-chars', String(Math.max(...text.split('\n').map((line) => Array.from(line).length))))
      captions.append(caption)
    }

    function enterLine(index, line, fresh) {
      state.phase = 'read'
      state.spread = index
      state.line = line
      state.shownAt = state.clock
      hideNext()
      showCaption(spreads[index].lines[line])
      options.onLine?.(index, line)
      if (fresh) PROGRAMS[spreads[index].plate]?.lines?.[line]?.(reduced ? quietFx : fx, bookApi)
    }

    // ---- ひらく（表紙がひらき、ページがぱらぱらとめくれる） ----
    function writeIntro(t) {
      if (reduced) {
        const p = span(REDUCED_OPEN[0], REDUCED_OPEN[1], t)
        put(cover.box, 'display', p >= 1 ? 'none' : 'block')
        put(cover.front, 'opacity', (1 - p).toFixed(3))
        put(cover.spine, 'opacity', (1 - p).toFixed(3))
        put(cover.ground, 'opacity', (1 - p).toFixed(3))
        put(openArt, 'opacity', p.toFixed(3))
        put(pages, 'opacity', p.toFixed(3))
        put(halo, 'opacity', (0.62 - 0.3 * p).toFixed(3))
        return
      }
      const slide = coverSlide(t)
      const angle = coverAngle(t)
      const lift = easeOut(span(UNLOCK, AJAR[1], t)) * (1 - easeInOut(span(2.05, 2.9, t)))
      const thud = bell(span(SETTLE[0], SETTLE[0] + 0.32, t), 0.3)
      const appear = easeOut(span(0, 0.6, t))
      const scale = (0.96 + 0.04 * appear) * (1 + 0.028 * lift - 0.007 * thud)
      put(book, 'transform', `translate3d(${(-COVER_CENTER_SHIFT * (1 - slide)).toFixed(3)}%, ${(-0.9 * lift).toFixed(3)}%, 0) scale(${scale.toFixed(4)})`)
      const glowLevel = 0.85 * easeOut(span(AJAR[0], 2.45, t)) * (1 - 0.62 * easeInOut(span(2.5, 2.85, t))) * (1 - easeInOut(span(3.55, 4.35, t)))
      put(halo, 'opacity', Math.min(1, 0.62 * appear * (1 - 0.48 * easeInOut(span(2.45, 4.2, t))) + 0.3 * glowLevel).toFixed(3))
      put(halo, 'transform', `translate(-50%, -50%) scale(${(0.9 + 0.12 * glowLevel).toFixed(4)})`)

      const done = t >= RIFFLE_DONE
      put(cover.box, 'display', done ? 'none' : 'block')
      if (riffle) put(riffle.riffle, 'display', done ? 'none' : 'block')
      drawCover(angle, slide, glowLevel)
      const under = span(AJAR[0], AJAR[0] + 0.06, t).toFixed(3)
      put(openArt, 'opacity', under)
      put(pages, 'opacity', under)
      clipOpenBook(done ? null : hingeClip(angle))
      put(cover.inside, 'opacity', t < RIFFLE_FIRST_DOWN ? '1' : '0')
      fade(cover.ground, 1 - span(AJAR[0], AJAR[0] + 0.3, t))
      // 紋章のひらめきと、ひろがる光の輪
      const flare = easeOut(span(UNLOCK, UNLOCK + 0.16, t)) * (1 - easeInOut(span(1.65, 2.1, t)))
      const ring = span(UNLOCK, UNLOCK + 0.65, t)
      fade(cover.flareGlow, flare)
      put(cover.flareGlow, 'transform', `scale(${(0.45 + 0.55 * flare).toFixed(3)})`)
      fade(cover.flareStar, flare)
      put(cover.flareStar, 'transform', `rotate(${(60 * ring).toFixed(1)}deg) scale(${(0.3 + 0.9 * flare).toFixed(3)})`)
      fade(cover.flareRing, 0.9 * (1 - ring) * Math.min(1, ring * 8))
      put(cover.flareRing, 'transform', `scale(${(0.25 + 2.1 * ring).toFixed(3)})`)
      // 表紙の上を光が横切る：はじめに一度、ひらきはじめたら表紙の傾きにあわせて
      if (angle > 0.5) {
        const up = clamp01(angle / 90)
        writeShine(0.7 * Math.sin(Math.PI * up), up)
      } else {
        writeShine(span(0.45, 0.75, t) * (1 - span(1.05, 1.4, t)), easeInOut(span(0.45, 1.35, t)))
      }
      if (riffle) writeRiffle(t, slide)
      fade(glow, glowLevel)
      fade(glowWide, easeInOut(span(3.75, 4.25, t)))
      fade(rays, easeOut(span(1.85, 2.5, t)) * (1 - easeInOut(span(3.35, 4.45, t))))
      put(rays, 'transform', `translate(-50%, -50%) scale(${(0.72 + 0.34 * easeOut(span(1.85, 3.15, t))).toFixed(4)})`)
      fade(flash, 0.42 * bell(span(2.17, 2.95, t), 0.36))
      const artIn = easeInOut(span(FIRST_IN[0], FIRST_IN[1], t)).toFixed(3)
      put(pages, '--mb-art-in', artIn)
      if (riffle) put(riffle.riffle, '--mb-art-in', artIn)
    }

    // ページ（絵の入った紙）は clip-path ではなくマスクで切る。clip-path だと、切り口の 1 画素に
    // 紙の形のマスクの外の絵がにじみ出て、のどの上のくぼみに細い線が立つ（Chrome、2 倍の画面で確認）
    function clipOpenBook(edge) {
      if (edge === null) {
        put(openArt, 'clip-path', 'none')
        put(pages, '-webkit-mask-image', 'none')
        put(pages, 'mask-image', 'none')
        put(glow, 'clip-path', 'none')
        return
      }
      const pagesEdge = Math.max(0, ((edge - PAGES_LEFT) / PAGES_WIDTH) * 100).toFixed(2)
      const cut = `linear-gradient(90deg, transparent ${pagesEdge}%, #000 ${pagesEdge}%)`
      put(openArt, 'clip-path', `inset(-8% -8% -8% ${edge.toFixed(2)}%)`)
      put(pages, '-webkit-mask-image', cut)
      put(pages, 'mask-image', cut)
      put(glow, 'clip-path', `inset(-2% -2% -2% ${pagesEdge}%)`)
    }

    function writeShine(opacity, p) {
      fade(cover.shine, opacity)
      if (opacity > 0) put(cover.shineBand, 'transform', `translate3d(${(-76.92 + 98.46 * clamp01(p)).toFixed(2)}%, 0, 0)`)
    }

    // closing：閉じるとき。表紙がページの上に伏せているあいだ（179.5° 以上）は、本の絵が自分の影を左右とも出しているので、
    // 表紙の影は出さない（二重にしない）。本の絵の左半分を切りはじめるのと同じ角度で、表紙の影に受けわたす
    function drawCover(angle, slide, light, closing = false) {
      const rad = (angle * Math.PI) / 180
      const sin = Math.sin(rad)
      put(cover.box, 'perspective-origin', `${cameraX(slide).toFixed(2)}% ${CAMERA_Y}%`)
      put(cover.hinge, 'transform', `rotateY(${(-angle).toFixed(2)}deg)`)
      const edgeOn = (Math.atan2(COVER_PERSPECTIVE, cameraX(slide) - COVER_HINGE_X) * 180) / Math.PI
      showSide(cover.front, cover.back, angle + 90 - edgeOn)
      fade(cover.coverShade, 0.5 * clamp01(1 - Math.cos(rad)))
      fade(cover.insideLight, angle > 88 ? 0.75 * light * sin : 0)
      fade(cover.insideShade, angle > 88 ? 0.42 * sin ** 1.6 : 0)
      fade(cover.edge, sin ** 0.7 * (angle <= 90 ? 1 : clamp01((96 - angle) / 6)))
      fade(cover.shadow, closing && angle >= 179.5 ? 0 : clamp01((angle - 120) / 60) ** 2)
      const roll = spineRoll(angle)
      put(cover.spine, 'transform', `rotateY(${(-roll).toFixed(2)}deg)`)
      fade(cover.spineShade, 0.7 * (roll / 88))
      // 背表紙が真横を向く（ひらききる）ころには消す。残すと、のどに 1px の細い線が見える
      fade(cover.spine, clamp01((87.8 - roll) / 2.8))
    }

    function projectedLeafEdge(inner, outer, slide) {
      const half = PAGES_WIDTH / 2
      const ri = (inner * Math.PI) / 180
      const ro = (outer * Math.PI) / 180
      const x = RIFFLE_GUTTER + half * (RIFFLE_FOLD * Math.cos(ri) + (1 - RIFFLE_FOLD) * Math.cos(ro))
      const z = half * (RIFFLE_FOLD * Math.sin(ri) + (1 - RIFFLE_FOLD) * Math.sin(ro))
      const cx = cameraX(slide)
      return cx + ((x - cx) * RIFFLE_PERSPECTIVE) / (RIFFLE_PERSPECTIVE - z)
    }
    const riffleZ = (index, right) => (right ? 4 + 2 * RIFFLE_STARTS.length + 2 * (RIFFLE_STARTS.length - index) : 2 + 2 * index)

    function writeRiffle(t, slide) {
      const originX = ((cameraX(slide) - PAGES_LEFT) / PAGES_WIDTH) * 100
      const originY = ((CAMERA_Y - PAGES_TOP) / PAGES_HEIGHT) * 100
      put(riffle.riffle, 'perspective-origin', `${originX.toFixed(2)}% ${originY.toFixed(2)}%`)
      let topRight = -1
      let topLeft = -1
      riffle.leaves.forEach(({ leaf, outer, faces, shades, casts }, index) => {
        const start = RIFFLE_STARTS[index]
        const duration = RIFFLE_DURATIONS[index]
        const moving = t >= start && t < start + duration
        put(leaf, 'display', moving ? 'block' : 'none')
        if (!moving) {
          fade(casts[0], 0)
          fade(casts[1], 0)
          return
        }
        const p = span(start, start + duration, t)
        const angle = 180 * riffleEase(p)
        const bend = (index === RIFFLE_LAST ? 20 : 30) * Math.sin(Math.PI * p) * (1 - 0.3 * p)
        const ss = Number(leaf.dataset.ss) || 1
        put(leaf, 'transform', ss === 1 ? `rotateY(${(-angle).toFixed(2)}deg)` : `rotateY(${(-angle).toFixed(2)}deg) scale3d(${(1 / ss).toFixed(5)}, ${(1 / ss).toFixed(5)}, ${(1 / ss).toFixed(5)})`)
        put(outer, 'transform', `rotateY(${bend.toFixed(2)}deg)`)
        showSide(faces[0], faces[1], angle)
        showSide(faces[2], faces[3], angle - bend)
        const shade = Math.sin(((angle - bend / 2) * Math.PI) / 180)
        shades.forEach((element) => fade(element, shade))
        const lift = Math.sin((Math.max(0, angle - bend) * Math.PI) / 180)
        const edge = ((projectedLeafEdge(angle, angle - bend, slide) - PAGES_LEFT) / PAGES_WIDTH) * 100
        const right = clamp01(0.5 + (edge - 50) / 8)
        const shift = `translate3d(${((edge - 50) * 2).toFixed(2)}%, 0, 0) scaleX(${(0.45 + 0.75 * lift).toFixed(3)})`
        fade(casts[0], 0.75 * lift * right)
        fade(casts[1], 0.75 * lift * (1 - right))
        if (right > 0) put(casts[0], 'transform', shift)
        if (right < 1) put(casts[1], 'transform', shift)
        if (edge >= 50) {
          put(leaf, 'z-index', String(riffleZ(index, true)))
          if (topRight < 0) topRight = index
        } else {
          put(leaf, 'z-index', String(riffleZ(index, false)))
          topLeft = index
        }
      })
      put(riffle.castRight, 'z-index', String(topRight < 0 ? 1 : riffleZ(topRight, true) - 1))
      put(riffle.castLeft, 'z-index', String(topLeft < 0 ? 1 : riffleZ(topLeft, false) - 1))
    }

    // 中の絵（img）のデコードが済み、一度画面に描けてから（2 フレーム待って）then を呼ぶ。長引いたら wait ミリ秒で呼ぶ
    function whenPainted(node, wait, then) {
      let called = false
      let frame = 0
      const done = () => {
        if (called) return
        called = true
        window.clearTimeout(timer)
        frame = window.requestAnimationFrame(() => { frame = window.requestAnimationFrame(then) })
      }
      const timer = window.setTimeout(done, wait)
      const images = Array.from(node.querySelectorAll('img'))
      Promise.all(images.map((image) => (image.decode ? image.decode().catch(() => {}) : null))).then(done)
      return () => { called = true; window.clearTimeout(timer); window.cancelAnimationFrame(frame) }
    }

    // ---- ページをめくる ----
    function startFlip() {
      const from = state.spread
      const to = from + 1
      hideNext()
      showCaption('')
      state.phase = 'flip'
      state.t = 0
      fx.fadeTo(0)
      if (reduced) {
        const incoming = mountLive(to, 0)
        incoming.classList.add('is-incoming')
        state.flip = { incoming, from, to }
        window.requestAnimationFrame(() => incoming.classList.add('is-in'))
        return
      }
      const fromArt = spreads[from].art
      const toArt = spreads[to].art
      const end = stillCameraTransform(cameraAt(fromArt, Math.min(1, state.cameraT / CAMERA_SECONDS), reduced))
      const start = stillCameraTransform(cameraAt(toArt, 0, reduced))
      const faded = state.faded
      const flip = el('div', 'mb-flip')
      const halfLeft = el('div', 'mb-flip-half is-left')
      halfLeft.append(buildSheet(fromArt, end, { faded, fx: stillFx() }))
      const halfRight = el('div', 'mb-flip-half is-right')
      halfRight.append(buildSheet(toArt, start))
      const castRight = el('div', 'mb-flip-cast is-right')
      const castR = el('i')
      castRight.append(castR)
      const castLeft = el('div', 'mb-flip-cast is-left')
      const castL = el('i')
      castLeft.append(castL)
      const ss = leafSupersample()
      const leaf = el('div', 'mb-leaf')
      leaf.dataset.ss = String(ss)
      leaf.style.setProperty('--mb-ss', String(ss))
      const front = el('div', 'mb-leaf-face is-front')
      const shadeFront = el('i', 'mb-leaf-shade')
      front.append(buildSheet(fromArt, end, { faded, fx: stillFx() }), shadeFront)
      const back = el('div', 'mb-leaf-face is-back')
      const shadeBack = el('i', 'mb-leaf-shade')
      back.append(buildSheet(toArt, start), shadeBack)
      leaf.append(front, back)
      // めくる紙の絵が描けるまでは、次の見開きの右半分を隠し、本物の見開きを見せたまま、めくりはじめない
      // （スマホなどで、めくる紙の絵が一瞬遅れて描かれると、その下の次のページの絵が先に透けて見えてしまうため）
      flip.classList.add('is-preparing')
      flip.append(halfLeft, halfRight, castRight, castLeft, leaf)
      pages.append(flip)
      const current = { flip, leaf, front, back, shadeFront, shadeBack, castR, castL, from, to, ready: false }
      state.flip = current
      writeFlip(0)
      whenPainted(flip, FLIP_READY_WAIT, () => {
        if (state.flip !== current || state.leaving) return
        current.ready = true
        flip.classList.remove('is-preparing')
        live?.classList.add('is-under')
        sound(`turn${state.turnIndex % 3}`)
        state.turnIndex += 1
      })
    }

    function writeFlip(p) {
      const flip = state.flip
      if (!flip || reduced) return
      const angle = -180 * easeInOut(p)
      const radians = (angle * Math.PI) / 180
      const lift = Math.sin(-radians)
      const ss = Number(flip.leaf.dataset.ss) || 1
      put(flip.leaf, 'transform', `rotateY(${angle.toFixed(2)}deg) scale3d(${(1 / ss).toFixed(5)}, ${(1 / ss).toFixed(5)}, ${(1 / ss).toFixed(5)})`)
      showSide(flip.front, flip.back, -angle)
      put(flip.shadeFront, 'opacity', (0.46 * clamp01(-angle / 90)).toFixed(3))
      put(flip.shadeBack, 'opacity', (0.46 * clamp01((180 + angle) / 90)).toFixed(3))
      const edge = `translate3d(${(Math.cos(radians) * 100).toFixed(2)}%, 0, 0)`
      put(flip.castR, 'transform', edge)
      put(flip.castL, 'transform', edge)
      put(flip.castR, 'opacity', angle > -90 ? (0.75 * lift).toFixed(3) : '0')
      put(flip.castL, 'opacity', angle <= -90 ? (0.75 * lift).toFixed(3) : '0')
    }

    function finishFlip() {
      const flip = state.flip
      state.flip = null
      const previous = live
      if (reduced) {
        live = flip.incoming
        live.classList.remove('is-incoming', 'is-in')
      } else {
        // 新しい見開き（めくった紙の上に重ねる）の絵が描けてから、めくった紙をはずす（一瞬、何もない紙が見えないように）
        live = mountLive(flip.to, 0)
        whenPainted(live, FLIP_READY_WAIT, () => flip.flip.remove())
      }
      previous?.remove()
      state.faded = false
      state.cameraT = 0
      fx.fadeTo(1)
      startSpreadFx(flip.to, 0)
      // 最初のセリフの動きは enterLine で（ambient は startSpreadFx の中で始めてあるので、行の動きだけ）
      enterLineAfterFlip(flip.to)
    }
    function enterLineAfterFlip(index) {
      // startSpreadFx で 0 行目の動きはもう始めたので、ここでは重ねない
      state.phase = 'read'
      state.spread = index
      state.line = 0
      state.shownAt = state.clock
      hideNext()
      showCaption(spreads[index].lines[0])
      options.onLine?.(index, 0)
    }

    // 続きから：その見開き・そのセリフの動きと文字を出す（読みこみ画面の陰で、ぶつかる音や光を終わらせないよう、見えてから）
    function beginResume() {
      startSpreadFx(state.spread, state.line)
      if (state.line === 0) enterLineAfterFlip(state.spread)
      else enterLine(state.spread, state.line, false)
    }

    // ひらくときだけの光（うしろの光の筋・ページの光）を消し、描かないようにする
    // （最後の値が薄く残ったまま回りつづけ、見えない層として重さだけが残らないように）
    function hideIntroLight() {
      fade(glow, 0)
      put(glow, 'display', 'none')
      fade(rays, 0)
      put(rays, 'display', 'none')
    }

    // ---- 閉じる ----
    function startClose() {
      hideNext()
      showCaption('')
      state.phase = 'close'
      state.t = 0
      fx.fadeTo(0)
      if (reduced) return
      // 表紙の裏に、最後の見開きを運ばせる（左ページが表紙といっしょに持ちあがる）
      const art = spreads[state.spread].art
      const carried = buildSheet(art, stillCameraTransform(cameraAt(art, Math.min(1, state.cameraT / CAMERA_SECONDS), reduced)), { faded: state.faded, fx: stillFx() })
      cover.carry.replaceChildren(carried)
      put(cover.inside, 'opacity', '0')
      put(cover.box, 'display', 'block')
      drawCover(180, 1, 0.3, true)
    }

    function writeClose(s) {
      if (reduced) {
        const p = span(REDUCED_CLOSE[0], REDUCED_CLOSE[1], s)
        put(cover.box, 'display', 'block')
        put(cover.hinge, 'transform', 'none')
        showSide(cover.front, cover.back, 0)
        put(cover.front, 'opacity', p.toFixed(3))
        put(cover.spine, 'opacity', p.toFixed(3))
        put(cover.ground, 'opacity', p.toFixed(3))
        put(cover.ground, 'visibility', 'visible')
        put(openArt, 'opacity', (1 - p).toFixed(3))
        put(pages, 'opacity', (1 - p).toFixed(3))
        return
      }
      const close = span(CLOSE[0], CLOSE[1], s)
      const bounce = span(CLOSE[1], CLOSE[1] + CLOSE_BOUNCE, s)
      const angle = close < 1 ? 180 * (1 - closeEase(close)) : 4 * Math.sin(Math.PI * bounce) * (1 - bounce)
      const slide = easeInOut(clamp01((angle - 20) / 140))
      drawCover(angle, slide, 0.3, true)
      if (angle < 30) fade(cover.edge, Math.sin((angle * Math.PI) / 180) ** 0.7 * clamp01((angle - 4) / 26))
      put(book, 'transform', `translate3d(${(-COVER_CENTER_SHIFT * (1 - slide)).toFixed(3)}%, 0, 0)`)
      const under = angle < 90 ? easeInOut(clamp01((angle - 32) / 50)) : 1
      put(openArt, 'opacity', under.toFixed(3))
      put(pages, 'opacity', under.toFixed(3))
      clipOpenBook(angle < 179.5 ? hingeClip(angle) : null)
      fade(cover.ground, 1 - clamp01(angle / 25))
      put(halo, 'opacity', (0.32 + 0.3 * easeInOut(close)).toFixed(3))
      const closedAt = CLOSE[1]
      writeShine(span(closedAt + 0.1, closedAt + 0.4, s) * (1 - span(closedAt + 0.8, closedAt + 1.1, s)), easeInOut(span(closedAt + 0.1, closedAt + 1.1, s)))
      if (!state.closeThud && s >= closedAt) {
        state.closeThud = true
        window.MeguruStory?.playImpact?.(0.32)
      }
    }

    // ---- 庭へ戻る ----
    function leave(skipped) {
      if (state.leaving) return
      state.leaving = true
      state.phase = 'leave'
      next.hidden = true
      silence()
      resumeGardenLight()
      options.onReturn?.({ skipped })
      root.classList.add('is-leaving')
      window.setTimeout(() => {
        dispose()
        options.onClosed?.({ skipped })
      }, skipped ? 520 : 720)
    }

    function resumeGardenLight() {
      window.clearTimeout(state.coverTimer)
      delete document.documentElement.dataset.sceneLightPaused
    }

    function dispose() {
      if (state.closed) return
      state.closed = true
      silence()
      resumeGardenLight()
      window.cancelAnimationFrame(state.raf)
      document.removeEventListener('keydown', onKey, true)
      window.removeEventListener('resize', onResize)
      if (options.scene) {
        options.scene.inert = false
        options.scene.removeAttribute('aria-hidden')
      }
      root.remove()
    }

    // ---- 進める ----
    function advance() {
      if (state.phase !== 'read' || state.leaving) return
      if (state.clock - state.shownAt < TAP_GAP) return
      const spread = spreads[state.spread]
      if (state.line < spread.lines.length - 1) {
        enterLine(state.spread, state.line + 1, true)
        return
      }
      if (state.spread < spreads.length - 1) startFlip()
      else startClose()
    }

    function onKey(event) {
      if (state.leaving) return
      if (event.key === 'Escape') {
        event.preventDefault()
        window.MeguruStory?.activateAudio?.()
        leave(true)
        return
      }
      if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowRight') {
        const target = event.target instanceof Element ? event.target : null
        if (target && root.contains(target) && target.closest('button, a')) return
        event.preventDefault()
        window.MeguruStory?.activateAudio?.()
        advance()
      }
    }
    function onResize() {
      fx.invalidate()
    }

    // 本に触れたら進む。BGM もここで始める（シーンのボタンを押さずに続きからひらいたとき、BGM を始めるきっかけがほかにない）
    root.addEventListener('click', (event) => {
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest('.mb-skip, .mb-home')) return
      window.MeguruStory?.activateAudio?.()
      advance()
    })
    skip.addEventListener('click', (event) => {
      event.stopPropagation()
      leave(true)
    })
    document.addEventListener('keydown', onKey, true)
    window.addEventListener('resize', onResize, { passive: true })

    // ---- 毎フレーム ----
    // 本に操作先（Enter・Esc など）を移す。シーンの読みこみ中はページ全体が隠れていて移せないので、見えるようになるまで毎フレーム試す
    function takeFocus() {
      if (!root.contains(document.activeElement)) root.focus({ preventScroll: true })
      state.focused = root.contains(document.activeElement)
    }

    function frame(now) {
      if (state.closed) return
      if (!state.focused) takeFocus()
      const dt = state.last === null ? 0 : Math.min(0.1, Math.max(0, (now - state.last) / 1000))
      state.last = now
      state.clock += dt
      if (state.phase === 'resume') {
        if (artReady && !document.documentElement.classList.contains('meguru-content-waiting')) beginResume()
      } else if (state.phase === 'intro') {
        if (artReady) state.t += dt
        if (!state.introSounded && state.t >= (reduced ? REDUCED_OPEN[0] : UNLOCK)) {
          state.introSounded = true
          sound(reduced ? 'open-reduced' : 'open')
        }
        writeIntro(state.t)
        if (state.t >= (reduced ? REDUCED_INTRO_END : INTRO_END)) {
          riffle?.riffle.remove()
          riffle = null
          put(cover.box, 'display', 'none')
          clipOpenBook(null)
          put(openArt, 'opacity', '1')
          put(pages, 'opacity', '1')
          put(pages, '--mb-art-in', '1')
          put(book, 'transform', 'none')
          hideIntroLight()
          startSpreadFx(state.spread, 0)
          enterLineAfterFlip(state.spread)
        }
      } else if (state.phase === 'flip') {
        // めくる紙が描けるまでは、時計を進めない（startFlip を参照）
        if (state.flip?.ready !== false) state.t += dt
        const seconds = reduced ? REDUCED_FLIP_SECONDS : FLIP_SECONDS
        writeFlip(state.t / seconds)
        if (state.t >= seconds) finishFlip()
      } else if (state.phase === 'close') {
        state.t += dt
        writeClose(state.t)
        if (state.t >= (reduced ? REDUCED_CLOSE_END : CLOSE_END)) leave(false)
      }
      if (state.phase === 'read') {
        if (next.hidden && state.clock - state.shownAt >= NEXT_HINT_AFTER) showNext()
      }
      // カメラ：読んでいるあいだ、ゆっくり動かす
      if (live?.mbCamera && (state.phase === 'read' || state.phase === 'intro')) {
        if (state.phase === 'read') state.cameraT += dt
        const spread = spreads[state.spread]
        put(live.mbCamera, 'transform', cameraTransform(cameraAt(spread.art, Math.min(1, state.cameraT / CAMERA_SECONDS), reduced)))
      }
      if (!reduced) {
        fx.update(dt)
        fx.draw()
      }
      state.raf = window.requestAnimationFrame(frame)
    }

    // ---- はじめる ----
    live = mountLive(state.spread, 0)
    if (intro) {
      riffle = reduced ? null : buildRiffle(spreads[state.spread].art, reduced)
      if (riffle) book.append(riffle.riffle)
      put(pages, '--mb-art-in', reduced ? '1' : '0')
      writeIntro(0)
    } else {
      // 続きから：ひらいた本で、その見開き・そのセリフから
      state.phase = 'resume'
      // 本のうしろの光は、ひらき終えたときと同じ明るさから（閉じるときに急に点かないように）
      put(halo, 'opacity', reduced ? '0.32' : '0.322')
      hideIntroLight()
      put(cover.box, 'display', 'none')
      put(book, 'transform', 'none')
      clipOpenBook(null)
    }
    document.body.append(root)
    if (options.scene) {
      options.scene.inert = true
      options.scene.setAttribute('aria-hidden', 'true')
    }
    takeFocus()
    window.requestAnimationFrame(() => root.classList.add('is-shown'))
    // 本が庭をおおい終えたら、うしろの庭の木もれ日を止める（見えないので。庭へ戻りはじめたら、また動かす）
    state.coverTimer = window.setTimeout(() => {
      if (!state.leaving && !state.closed) document.documentElement.dataset.sceneLightPaused = 'true'
    }, 700)
    state.raf = window.requestAnimationFrame(frame)

    return {
      close: () => leave(true),
      state: () => ({ phase: state.phase, spread: state.spread, line: state.line }),
    }
  }

  // 絵本の絵と音を、先に取りよせておく（本をひらく前に。読みこみ済みなら何もしない）
  let preloaded = false
  function preload() {
    if (preloaded) return
    preloaded = true
    const sources = [ART.cover, ART.open, ART.inside, ART.rays, ...Object.values(PLATES).map((plate) => plate.image)]
    // CSS の中で使う絵（紙の形・絵の形・紙の目）も
    for (const name of ['page-shape.webp', 'page-art-mask.webp', 'paper-grain.webp']) sources.push(`${ROOT}meguru/opening/${name}`)
    for (const src of sources) {
      const image = new Image()
      image.decoding = 'async'
      image.src = src
    }
    window.MeguruStory?.preloadSprite?.(SFX.src)
  }

  window.MeguruMemoryBook = Object.freeze({ open, preload, plates: PLATES })
})()
