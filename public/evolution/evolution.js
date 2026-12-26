/* 進化の間：「進化する」を押すと、エコーが次の段階の姿に進化する（絵は ../echo-art/echo-art.js の対応表から）。
   どんな姿になるのか、わくわくしながら待てるよう、じっくり進めてから姿を見せる。
   光の輪がのぼる → 体の奥で鼓動が3回 → 姿が光の粒にほどける → 光がひとつに集まる
   → 光の繭の中に、新しい姿の影が見え隠れする → 一瞬静まる → はじけて、粒が新しい姿を組み上げる → 新しい姿が現れる。
   演出の時刻（下の T）は、音源（../ceremony/audio/evolution-*.mp3、tools/ceremony-audio/render.py の EVO）の時刻とそろえてある。 */
(() => {
  'use strict'

  const body = document.body
  const $ = (selector) => document.querySelector(selector)
  const $$ = (selector) => [...document.querySelectorAll(selector)]

  // すみかの設定（静止モード・エコーの名前）に合わせる。音の設定は ceremony-audio.js が読む。
  const settings = (() => {
    try { return JSON.parse(localStorage.getItem('meguru-echo-prototype-v1') || '{}') || {} } catch { return {} }
  })()
  const reduced = settings.motionPreference === 'reduced'
  if (reduced) body.classList.add('is-reduced')
  const name = typeof settings.echoCustomName === 'string' && settings.echoCustomName.trim() ? settings.echoCustomName.trim().slice(0, 16) : 'エコー'

  // 物語（シーン10）の中に埋め込んで使うとき（?embed=1&form=…&type=…）。
  // そのエコーの今の姿から、次の段階の姿へ進化させ、親のページに知らせる。
  // 単独で開いたときも ?form=…&type=… で見たい組み合わせを選べる（無ければドラゴン系、タイプはランダム）。
  //   ?stage=3&asset=… で、反抗期 → 思春期（資産の種類つき）の進化も試せる。
  const params = new URLSearchParams(window.location.search)
  const embed = params.get('embed') === '1' && window.parent !== window
  const EchoArt = window.MeguruEchoArt
  const artForm = EchoArt.FORMS[params.get('form')] ? params.get('form') : 'relationship'
  const artType = EchoArt.rebelTypeFor(artForm, params.get('type')) || EchoArt.randomRebelType(artForm)
  const toStage = params.get('stage') === '3' ? 3 : 2
  const artAsset = EchoArt.ASSETS[params.get('asset')] ? params.get('asset') : 'financial'
  const beforeArt = EchoArt.art({ stage: toStage - 1, form: artForm, type: artType, asset: artAsset })
  const afterArt = EchoArt.art({ stage: toStage, form: artForm, type: artType, asset: artAsset })
  const formArt = [beforeArt.src, afterArt.src]
  const tellParent = (type) => {
    if (!embed) return
    try { window.parent.postMessage({ type }, window.location.origin) } catch { /* 親がいなくても演出は続ける */ }
  }
  if (embed) body.classList.add('is-embed')

  // すみかの「＋」の「進化」から来たとき（?from=home&form=…&type=…&stage=…&asset=…）。
  // 進化先（反抗期のタイプ・思春期の資産）は、すみかでランダムに1つ選んである。
  // 「進化する」を押したときに、進化したあとの姿をすみかの保存に書き込み、演出が終わったら「すみかへ戻る」を出す。
  const fromHome = !embed && params.get('from') === 'home'
  const STORAGE_KEY = 'meguru-echo-prototype-v1'
  const saveEvolution = () => {
    if (!fromHome) return
    try {
      const main = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}
      const current = Number(main.evolutionStage) || 0
      // 孵化していないエコーや、すでに進化を終えた段階は書き換えない（同じ進化をもう一度見たときは、そのまま）
      if (current < 1 || current < toStage - 1 || current > toStage) return
      main.evolutionStage = toStage
      main.evolved = true
      main.evolutionForm = artForm
      main.echoRebelType = artType
      if (toStage >= 3) main.echoAdolescentAsset = artAsset
      localStorage.setItem(STORAGE_KEY, JSON.stringify(main))
    } catch { /* 保存できなくても演出は続ける */ }
  }

  const stage = $('.evo-stage')
  const before = $('.evo-before')
  const beforeFloat = $('.evo-before-float')
  const beforeImg = $('.evo-before-img')
  const beforeLight = $('.evo-before-light')
  const after = $('.evo-after')
  const afterImg = $('.evo-after-img')
  const afterLight = $('.evo-after-light')
  const core = $('.evo-core')
  const waves = $$('.evo-wave')
  const rings = $$('.evo-rings i')
  const constellation = $('.evo-constellation')
  const flash = $('.ev-flash')
  const copy = $('.ev-copy')
  const line = $('.ev-line')
  const sub = $('.ev-sub')
  const evolveButton = $('#ev-evolve')
  const replayButton = $('#ev-replay')
  const homeButton = $('#ev-home')

  const COPY = {
    idle: [`${name}の中で、光が満ちていく`, `「進化する」を押すと、${name}が新しい姿になります。`],
    awaken: [`光の輪が、${name}を包みこむ`, ''],
    pulse: [`${name}の中で、何かが目を覚まそうとしている……`, ''],
    dissolve: [`${name}が、光の粒にほどけていく`, ''],
    condense: ['光が、ひとつに集まっていく', ''],
    tease: ['どんな姿に、なるのだろう……', ''],
    done: [`${name}が、進化しました`, `${afterArt.name}の姿になりました。`],
  }

  if (formArt) {
    beforeImg.src = formArt[0]
    beforeLight.src = formArt[0]
    afterImg.src = formArt[1]
    afterLight.src = formArt[1]
    afterImg.alt = afterArt.alt
    body.classList.add('has-form-art')
  }
  // 絵の縦横比に合わせて枠を決める（粒は枠いっぱいに絵があるものとして並ぶので、引き伸ばさず枠のほうを合わせる）
  const fitArt = () => {
    if (!formArt) return
    if (beforeImg.naturalWidth) body.style.setProperty('--before-w', `calc(var(--before-h) * ${(beforeImg.naturalWidth / beforeImg.naturalHeight).toFixed(4)})`)
    if (afterImg.naturalWidth) {
      const ratio = afterImg.naturalWidth / afterImg.naturalHeight
      const box = 2 / 3
      const width = ratio >= box ? 100 : (ratio / box) * 100
      const height = ratio >= box ? (box / ratio) * 100 : 100
      for (const img of [afterImg, afterLight]) {
        Object.assign(img.style, { inset: 'auto', left: `${(100 - width) / 2}%`, width: `${width}%`, top: `${Math.min(100 - height, (100 - height) / 2 + 8)}%`, height: `${height}%` })
      }
    }
  }

  const rand = (min, max) => min + Math.random() * (max - min)
  const clamp01 = (value) => Math.min(1, Math.max(0, value))
  const easeOutQuart = (t) => 1 - Math.pow(1 - t, 4)

  /* ---------- 足もとの紋章 ---------- */
  const ns = 'http://www.w3.org/2000/svg'
  const add = (parent, tag, attrs) => {
    const element = document.createElementNS(ns, tag)
    Object.entries(attrs).forEach(([key, value]) => element.setAttribute(key, String(value)))
    parent.appendChild(element)
    return element
  }
  ;(() => {
    const g = add($('.evo-glyph-svg'), 'g', { fill: 'none', stroke: 'currentColor', 'stroke-linecap': 'round' })
    add(g, 'circle', { cx: 200, cy: 200, r: 194, 'stroke-width': 1.4, opacity: .85 })
    add(g, 'circle', { cx: 200, cy: 200, r: 186, 'stroke-width': .7, opacity: .55 })
    for (let i = 0; i < 96; i += 1) {
      const a = (i / 96) * Math.PI * 2
      const inner = i % 8 === 0 ? 170 : 178
      add(g, 'line', { x1: 200 + Math.cos(a) * inner, y1: 200 + Math.sin(a) * inner, x2: 200 + Math.cos(a) * 186, y2: 200 + Math.sin(a) * 186, 'stroke-width': i % 8 === 0 ? 1.2 : .55, opacity: .7 })
    }
    const counter = add(g, 'g', { class: 'is-counter' })
    add(counter, 'circle', { cx: 200, cy: 200, r: 152, 'stroke-width': 1.1 })
    const triangle = (offset) => Array.from({ length: 3 }, (_, i) => {
      const a = offset + (i / 3) * Math.PI * 2
      return `${200 + Math.cos(a) * 152},${200 + Math.sin(a) * 152}`
    }).join(' ')
    add(counter, 'polygon', { points: triangle(-Math.PI / 2), 'stroke-width': 1, opacity: .85 })
    add(counter, 'polygon', { points: triangle(Math.PI / 2), 'stroke-width': 1, opacity: .85 })
    for (let i = 0; i < 6; i += 1) {
      const a = -Math.PI / 2 + (i / 6) * Math.PI * 2
      add(counter, 'circle', { cx: 200 + Math.cos(a) * 152, cy: 200 + Math.sin(a) * 152, r: 8, 'stroke-width': 1, fill: 'rgba(255, 214, 150, .2)' })
    }
    add(g, 'circle', { cx: 200, cy: 200, r: 88, 'stroke-width': 1, opacity: .85 })
    add(g, 'circle', { cx: 200, cy: 200, r: 80, 'stroke-width': .7, 'stroke-dasharray': '1 6', opacity: .75 })
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2
      add(g, 'circle', { cx: 200 + Math.cos(a) * 64, cy: 200 + Math.sin(a) * 64, r: 2.2, 'stroke-width': .8, opacity: .8 })
    }
  })()

  /* ---------- 星座（進化したあと、姿のうしろに描かれる） ---------- */
  // 座標は姿の枠（横 100 × 縦 150）に対する位置。翼をぐるりと囲む形にする。
  const STARS = [[-6, 20], [-2, 4], [14, -6], [33, -10], [67, -10], [86, -6], [102, 4], [106, 20], [105, 62], [97, 92], [3, 92], [-5, 62]]
  const LINKS = [[0, 1], [1, 2], [2, 3], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [11, 0], [10, 11]]
  const constellationLines = LINKS.map(([a, b]) => add(constellation, 'line', {
    x1: STARS[a][0], y1: STARS[a][1], x2: STARS[b][0], y2: STARS[b][1], pathLength: 1, 'stroke-dasharray': 1, 'stroke-dashoffset': 1,
  }))
  const constellationStars = STARS.map(([x, y], i) => {
    const r = i % 3 === 0 ? 2.6 : 1.8
    const star = add(constellation, 'path', {
      class: 'is-star',
      d: `M${x} ${y - r} L${x + r * .26} ${y - r * .26} L${x + r} ${y} L${x + r * .26} ${y + r * .26} L${x} ${y + r} L${x - r * .26} ${y + r * .26} L${x - r} ${y} L${x - r * .26} ${y - r * .26} Z`,
      opacity: 0,
    })
    star.style.setProperty('--delay', `${(i * .37) % 3}s`)
    return star
  })

  /* ---------- 夜空の星 ---------- */
  const starCanvas = $('.evo-stars')
  const drawSky = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const w = window.innerWidth
    const h = window.innerHeight
    starCanvas.width = Math.round(w * dpr)
    starCanvas.height = Math.round(h * dpr)
    const g = starCanvas.getContext('2d')
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, w, h)
    const count = Math.round((w * h) / 2600)
    for (let i = 0; i < count; i += 1) {
      const x = Math.random() * w
      const y = Math.random() * h
      const size = Math.random() < .08 ? rand(1, 1.7) : rand(.3, .9)
      const alpha = rand(.25, .85)
      g.fillStyle = Math.random() < .25 ? `rgba(255, 230, 196, ${alpha})` : `rgba(226, 236, 255, ${alpha})`
      g.beginPath(); g.arc(x, y, size, 0, Math.PI * 2); g.fill()
      if (size > 1) {
        g.fillStyle = `rgba(230, 236, 255, ${alpha * .12})`
        g.beginPath(); g.arc(x, y, size * 5, 0, Math.PI * 2); g.fill()
      }
    }
  }
  drawSky()

  /* ---------- 姿の形を、光の粒の位置として読み取る ---------- */
  const shapeCache = new Map()
  const readShape = (img) => {
    if (shapeCache.has(img.src)) return shapeCache.get(img.src)
    const sw = 120
    const sh = Math.round(sw * (img.naturalHeight / img.naturalWidth || 1))
    const canvas = document.createElement('canvas')
    canvas.width = sw
    canvas.height = sh
    const g = canvas.getContext('2d', { willReadFrequently: true })
    g.drawImage(img, 0, 0, sw, sh)
    const data = g.getImageData(0, 0, sw, sh).data
    const points = []
    for (let y = 0; y < sh; y += 1) {
      for (let x = 0; x < sw; x += 1) {
        const i = (y * sw + x) * 4
        if (data[i + 3] > 150) points.push({ nx: (x + Math.random()) / sw, ny: (y + Math.random()) / sh, r: data[i], g: data[i + 1], b: data[i + 2] })
      }
    }
    for (let i = points.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[points[i], points[j]] = [points[j], points[i]]
    }
    shapeCache.set(img.src, points)
    return points
  }
  const placeShape = (img, count) => {
    const rect = img.getBoundingClientRect()
    const shape = readShape(img)
    if (!shape.length) return []
    return Array.from({ length: count }, (_, i) => {
      const p = shape[i % shape.length]
      return { x: rect.left + p.nx * rect.width, y: rect.top + p.ny * rect.height, nx: p.nx, ny: p.ny, r: p.r, g: p.g, b: p.b }
    })
  }

  /* ---------- 粒子（キャンバス） ---------- */
  const canvas = $('.ev-particles')
  const ctx = canvas.getContext('2d')
  let width = 0
  let height = 0
  const resize = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    width = window.innerWidth
    height = window.innerHeight
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
  resize()
  window.addEventListener('resize', () => { resize(); drawSky() })

  const DOTS = window.innerWidth < 700 ? 900 : 1300
  const motes = []
  let dots = []
  let mode = 'idle'
  let modeAt = performance.now()
  const setMode = (next) => { mode = next; modeAt = performance.now() }
  const corePoint = () => {
    const rect = core.getBoundingClientRect()
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
  }

  const drawStar = (x, y, r, rotation) => {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(rotation)
    ctx.beginPath()
    for (let i = 0; i < 8; i += 1) {
      const radius = i % 2 === 0 ? r : r * .22
      const a = (i / 8) * Math.PI * 2
      ctx.lineTo(Math.cos(a) * radius, Math.sin(a) * radius)
    }
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }

  const spawnMote = () => {
    motes.push({ kind: 'mote', x: rand(0, width), y: rand(height * .3, height * 1.05), vx: rand(-6, 6), vy: rand(-26, -8), life: 0, max: rand(5, 10), size: rand(.7, 1.9), warm: Math.random() < .7 })
  }
  const spawnGather = (target) => {
    const a = rand(0, Math.PI * 2)
    const r = Math.min(width, height) * rand(.22, .5)
    motes.push({ kind: 'gather', cx: target.x, cy: target.y, a, r, r0: r, spin: (Math.random() < .5 ? -1 : 1) * rand(.6, 1.2), speed: rand(30, 80), life: 0, max: 3, size: rand(.8, 1.7), px: null, py: null })
  }
  const spawnSparks = (c) => {
    for (let i = 0; i < 140; i += 1) {
      const a = rand(0, Math.PI * 2)
      const speed = rand(180, 900)
      motes.push({ kind: 'spark', x: c.x, y: c.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: 0, max: rand(.9, 2), size: rand(.9, 2.8), hue: rand(20, 50) })
    }
  }
  // 鼓動のたびに、体から広がる光の波紋
  const spawnRipple = (strength) => {
    const rect = beforeImg.getBoundingClientRect()
    motes.push({ kind: 'ripple', x: rect.left + rect.width / 2, y: rect.top + rect.height * .55, r0: rect.width * .3, r1: rect.width * (.95 + .2 * strength), life: 0, max: 1.3, strength })
  }
  const spawnTwinkle = () => {
    const shape = placeShape(afterImg, 1)[0]
    if (!shape) return
    motes.push({ kind: 'twinkle', x: shape.x, y: shape.y, life: 0, max: rand(1, 2), size: rand(3.5, 8), rot: rand(0, Math.PI) })
  }

  let last = performance.now()
  let gatherCarry = 0
  const frame = (now) => {
    const dt = Math.min(.05, (now - last) / 1000)
    last = now
    const t = (now - modeAt) / 1000
    ctx.clearRect(0, 0, width, height)
    if (!reduced) {
      if (mode === 'idle' || mode === 'after') {
        if (motes.filter((p) => p.kind === 'mote').length < 40 && Math.random() < .5) spawnMote()
      }
      if (mode === 'awaken' || mode === 'pulse') {
        const rect = beforeImg.getBoundingClientRect()
        gatherCarry += dt * (mode === 'pulse' ? 70 : 55)
        while (gatherCarry >= 1) { spawnGather({ x: rect.left + rect.width / 2, y: rect.top + rect.height * .55 }); gatherCarry -= 1 }
      }
      if (mode === 'after' && Math.random() < dt * 6) spawnTwinkle()
      ctx.globalCompositeOperation = 'lighter'
      drawMotes(dt)
      drawDots(dt, t)
      ctx.globalCompositeOperation = 'source-over'
    }
    window.requestAnimationFrame(frame)
  }

  const drawMotes = (dt) => {
    for (let i = motes.length - 1; i >= 0; i -= 1) {
      const p = motes[i]
      p.life += dt
      const k = p.life / p.max
      if (k >= 1) { motes.splice(i, 1); continue }
      if (p.kind === 'mote') {
        p.x += p.vx * dt
        p.y += p.vy * dt
        const alpha = Math.sin(k * Math.PI) * .7
        ctx.fillStyle = p.warm ? `rgba(255, 226, 180, ${alpha})` : `rgba(236, 242, 255, ${alpha})`
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill()
        ctx.fillStyle = p.warm ? `rgba(255, 200, 150, ${alpha * .16})` : `rgba(210, 224, 255, ${alpha * .16})`
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 4, 0, Math.PI * 2); ctx.fill()
      } else if (p.kind === 'gather') {
        p.speed += 520 * dt
        p.r -= p.speed * dt
        p.a += p.spin * dt * (1 + 80 / Math.max(30, p.r))
        if (p.r < 12) { motes.splice(i, 1); continue }
        const x = p.cx + Math.cos(p.a) * p.r
        const y = p.cy + Math.sin(p.a) * p.r
        // 遠いうちは淡く、近づくほど明るく
        const alpha = Math.min(1, p.life * 3) * (.25 + .6 * (1 - p.r / p.r0))
        if (p.px !== null) {
          ctx.strokeStyle = `rgba(255, 226, 170, ${alpha})`
          ctx.lineWidth = p.size
          ctx.lineCap = 'round'
          ctx.beginPath(); ctx.moveTo(p.px, p.py); ctx.lineTo(x, y); ctx.stroke()
        }
        p.px = x
        p.py = y
      } else if (p.kind === 'spark') {
        const drag = Math.pow(.12, dt)
        p.vx *= drag
        p.vy = p.vy * drag + 24 * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        const alpha = (1 - k) * .9
        ctx.fillStyle = `hsla(${p.hue}, 100%, 82%, ${alpha})`
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill()
        ctx.fillStyle = `hsla(${p.hue}, 100%, 76%, ${alpha * .15})`
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 5, 0, Math.PI * 2); ctx.fill()
      } else if (p.kind === 'ripple') {
        const u = easeOutQuart(k)
        const alpha = Math.pow(1 - k, 2) * (.45 + .2 * p.strength)
        ctx.strokeStyle = `rgba(255, 228, 180, ${alpha})`
        ctx.lineWidth = 2.2 * (1 - k) + .6
        ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r0 + (p.r1 - p.r0) * u, (p.r0 + (p.r1 - p.r0) * u) * .92, 0, 0, Math.PI * 2); ctx.stroke()
      } else if (p.kind === 'twinkle') {
        const alpha = Math.sin(k * Math.PI)
        ctx.fillStyle = `rgba(255, 246, 222, ${alpha * .95})`
        drawStar(p.x, p.y, p.size * Math.sin(k * Math.PI), p.rot + k)
      }
    }
  }

  // 子竜の姿からほどけ、ひとつに集まり、新しい姿を組み上げる光の粒
  const WARM = [255, 238, 206]
  const drawDots = (dt, t) => {
    if (!dots.length) return
    const c = corePoint()
    for (const d of dots) {
      if (mode === 'dissolve') {
        if (t < d.delay) continue
        if (!d.free) {
          d.free = true
          d.px = d.x
          d.py = d.y
          // 体の外側の粒ほど、外へ広がりながら離れていく
          d.vx = (d.x - c.x) * rand(.5, 1.3) + rand(-20, 20)
        }
        const age = t - d.delay
        // ゆっくりほどけるので、のぼる勢いは控えめにする
        d.vy -= (70 + d.lift) * .55 * dt
        // 体のまわりを渦を巻くように揺れながら、光の柱へ吸い寄せられる
        d.vx += (Math.sin(d.seed + age * 3) * 90 + (c.x - d.x) * (.4 + age * .8)) * dt
        d.vx *= Math.pow(.55, dt)
        d.x += d.vx * dt
        d.y += d.vy * dt
        d.mix = clamp01(age / 1.4)
        d.alpha = .95
      } else if (mode === 'condense') {
        if (!d.free) { d.free = true; d.mix = 1 }
        const dx = d.x - c.x
        const dy = d.y - c.y
        let r = Math.hypot(dx, dy)
        let a = Math.atan2(dy, dx)
        const k = Math.min(1, t / 1.4)
        r *= Math.exp(-(.6 + 5 * k * k) * dt)
        a += d.spin * (2 + 7 * k) * dt
        d.px = d.x
        d.py = d.y
        d.x = c.x + Math.cos(a) * r
        d.y = c.y + Math.sin(a) * r
        d.mix = 1
        d.alpha = .9
      } else if (mode === 'tease' || mode === 'hush') {
        // 光の繭：傾きの違う輪を描いて核のまわりをめぐる。静まるときは、核へぎゅっと引き寄せられる
        const goal = mode === 'tease' ? d.ring : d.ring * .1
        d.orbitR += (goal - d.orbitR) * (1 - Math.exp(-(mode === 'tease' ? 1.4 : 6) * dt))
        const speed = d.orbitSpeed * (mode === 'hush' ? 2.2 : 1)
        d.orbitA += d.spin * speed * dt
        const orbit = (a) => {
          const ex = Math.cos(a) * d.orbitR
          const ey = Math.sin(a) * d.orbitR * d.flat
          return [c.x + ex * Math.cos(d.tilt) - ey * Math.sin(d.tilt), c.y + ex * Math.sin(d.tilt) + ey * Math.cos(d.tilt)]
        }
        // 光の尾は、少し前にいた位置から引く（端末の描画の速さによらず、同じ長さになる）
        ;[d.px, d.py] = orbit(d.orbitA - d.spin * speed * .045)
        ;[d.x, d.y] = orbit(d.orbitA)
        d.mix = 1
        // 奥を回る粒は淡く、手前を回る粒は明るく
        d.alpha = (mode === 'tease' ? .28 : .6) + .3 * Math.max(0, Math.sin(d.orbitA))
      } else if (mode === 'form') {
        const k = clamp01((t - d.delay) / d.travel)
        const u = easeOutQuart(k)
        const inv = 1 - u
        d.px = d.x
        d.py = d.y
        d.x = inv * inv * d.sx + 2 * inv * u * d.cx + u * u * d.tx
        d.y = inv * inv * d.sy + 2 * inv * u * d.cy + u * u * d.ty
        d.mix = 1 - u
        d.alpha = t < d.delay ? 0 : .95
      } else if (mode === 'reveal') {
        d.px = d.x
        d.py = d.y
        d.x += (d.x - c.x) * .08 * dt
        d.y += ((d.y - c.y) * .08 - 14) * dt
        d.alpha = Math.max(0, .95 * (1 - t / 1.6))
        d.mix = Math.min(1, t / 1.6) * .6
      } else {
        continue
      }
      if (d.alpha <= 0) continue
      const from = mode === 'form' || mode === 'reveal' ? d.target : d.source
      const r = Math.round(from[0] + (WARM[0] - from[0]) * d.mix)
      const g = Math.round(from[1] + (WARM[1] - from[1]) * d.mix)
      const b = Math.round(from[2] + (WARM[2] - from[2]) * d.mix)
      const streak = mode === 'condense' || mode === 'tease' || mode === 'hush' || (mode === 'form' && t - d.delay < d.travel * .5)
      if (streak && d.px !== undefined) {
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${d.alpha * .8})`
        ctx.lineWidth = d.size
        ctx.lineCap = 'round'
        ctx.beginPath(); ctx.moveTo(d.px, d.py); ctx.lineTo(d.x, d.y); ctx.stroke()
      } else {
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${d.alpha})`
        ctx.beginPath(); ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2); ctx.fill()
      }
    }
  }
  window.requestAnimationFrame(frame)

  const makeDots = () => {
    const points = placeShape(beforeImg, DOTS)
    dots = points.map((p) => ({
      x: p.x,
      y: p.y,
      vx: rand(-14, 14),
      vy: rand(-50, -15),
      lift: rand(0, 90),
      seed: rand(0, Math.PI * 2),
      spin: Math.random() < .82 ? 1 : -1,
      size: rand(1, 2.2),
      source: [Math.min(255, p.r + 40), Math.min(255, p.g + 40), Math.min(255, p.b + 40)],
      target: WARM,
      // 下からほどけていく覆い（DISSOLVE_SEC 秒）と同じ順で、粒が離れていく（覆いの境目は、姿の下 1.55 倍の高さから上へ、姿の高さの 2.1 倍ぶん動く）
      delay: Math.max(0, DISSOLVE_SEC * (1.25 - (.2 + p.ny) / 1.4) / 1.5 + rand(-.1, .1)),
      free: false,
      mix: 0,
      alpha: 0,
    }))
  }
  // 集まった光を、核のまわりをめぐる光の繭にする
  const orbitDots = () => {
    const c = corePoint()
    const size = stage.getBoundingClientRect().height
    dots.forEach((d) => {
      d.orbitA = Math.atan2(d.y - c.y, d.x - c.x)
      d.orbitR = Math.hypot(d.x - c.x, d.y - c.y)
      d.ring = size * rand(.12, .36)
      d.flat = rand(.22, .6)
      d.tilt = rand(-.7, .7)
      d.orbitSpeed = rand(1.3, 2.4)
    })
  }
  const aimDots = () => {
    const c = corePoint()
    const targets = placeShape(afterImg, dots.length)
    dots.forEach((d, i) => {
      const target = targets[i]
      if (!target) return
      d.sx = c.x + rand(-3, 3)
      d.sy = c.y + rand(-3, 3)
      d.tx = target.x
      d.ty = target.y
      // 一度外へ大きくはじけてから、新しい姿の位置へ戻ってくる
      const dx = d.tx - d.sx
      const dy = d.ty - d.sy
      const bend = rand(-.45, .45)
      d.cx = d.sx + dx * rand(1.5, 1.9) - dy * bend
      d.cy = d.sy + dy * rand(1.5, 1.9) + dx * bend
      // はじけてから姿があらわれるまで（1.6 秒）に、組み上がるように
      d.delay = rand(0, .18)
      d.travel = rand(1.2, 1.38)
      d.target = [Math.min(255, target.r + 30), Math.min(255, target.g + 30), Math.min(255, target.b + 30)]
      d.size = rand(1, 2)
    })
  }

  /* ---------- 音（BGM と効果音） ---------- */
  const sound = window.MeguruCeremonyAudio
    ? window.MeguruCeremonyAudio.create({
      base: '../ceremony/audio/',
      // 待つあいだ・演出・そのあとは、ひとつの曲（同じテンポ・同じ主題）として作ってある。
      // ループは8小節（25.6 秒）。演出の曲は、姿があらわれてから長調の主題を4小節歌った 27.2 秒で、
      // 「そのあと」のループ（主題の続きの小節から始まる）へ 0.6 秒で受け渡す（音源側で同じ長さだけ消してある）
      loops: { idle: 'evolution-idle.mp3?v=20261209-one-piece', born: 'evolution-born.mp3?v=20261209-one-piece' },
      loopLength: 25.6,
      // 作り直した音源は、古いものが残っていても読み直されるよう版をつける
      cue: { file: 'evolution-cue.mp3?v=20261209-one-piece', loopAt: 27.2, fadeIn: 0.6 },
      effects: {
        rings: 'evolution-rings.mp3?v=20261209-one-piece',
        pulse: 'evolution-pulse.mp3',
        dissolve: 'evolution-dissolve.mp3?v=20261209-slow',
        condense: 'evolution-condense.mp3?v=20261209-slow',
        glimpse: 'evolution-glimpse.mp3',
        burst: 'evolution-burst.mp3?v=20261209-one-piece',
        reveal: 'evolution-reveal.mp3',
      },
      toggle: $('.ceremony-sound'),
    })
    : { cue() {}, scene() {}, effect() {} }

  /* ---------- 演出の流れ ---------- */
  const running = []
  const play = (element, keyframes, options) => {
    const animation = element.animate(keyframes, { fill: 'forwards', ...options })
    running.push(animation)
    return animation
  }
  const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms))
  // 押した瞬間からの時刻で次の場面へ進む（待ち時間の誤差を積み重ねず、音とずれないようにする）
  // 各場面の始まる時刻（ミリ秒）。音源の EVO（tools/ceremony-audio/render.py）とそろえる。
  // 曲（テンポ 75、1拍 0.8 秒）の拍に合わせてある。光の輪は1拍ごと、はじけるのは5小節目の頭。
  const T = {
    pulse: 3200, beats: [3600, 4400, 5200], dissolve: 5600, condense: 8000,
    tease: 9600, glimpses: [10000, 10800, 11400], hush: 12000, burst: 12800, reveal: 14400, done: 16800,
  }
  // 姿が下から光にほどけていく長さ（秒）。ほどけ終わってから、光が集まり始める
  const DISSOLVE_SEC = 2.2
  const DISSOLVE_OVERRUN = 1.2
  let pressedAt = 0
  const waitUntil = (ms) => wait(Math.max(0, pressedAt + ms - performance.now()))
  const setPhase = (phase) => { body.dataset.phase = phase }
  const setCopy = ([title, text]) => {
    line.textContent = title
    sub.textContent = text
    sub.hidden = !text
    copy.classList.remove('is-changing')
    void copy.offsetWidth
    copy.classList.add('is-changing')
  }
  const placeFlash = () => {
    const c = corePoint()
    flash.style.setProperty('--cx', `${c.x}px`)
    flash.style.setProperty('--cy', `${c.y}px`)
  }
  const imagesReady = () => Promise.all([beforeImg, afterImg].map((img) => (img.decode ? img.decode().catch(() => {}) : Promise.resolve())))

  const reset = () => {
    running.splice(0).forEach((animation) => animation.cancel())
    motes.length = 0
    dots = []
    setMode('idle')
    setPhase('idle')
    setCopy(COPY.idle)
    copy.classList.remove('is-hushed')
    before.classList.remove('is-gone')
    after.classList.remove('is-shown', 'is-glimpse')
    constellationStars.forEach((star) => star.setAttribute('opacity', '0'))
    sound.scene('idle')
    evolveButton.hidden = false
    evolveButton.disabled = false
    replayButton.hidden = true
  }

  let busy = false
  const evolve = async () => {
    if (busy) return
    busy = true
    evolveButton.disabled = true
    tellParent('meguru-evolution-started')
    saveEvolution()

    if (reduced) {
      // 静止モード：光で包んで、新しい姿に切り替えるだけ
      setPhase('condense')
      setCopy(COPY.awaken)
      placeFlash()
      play(flash, [{ opacity: 0 }, { opacity: 1 }], { duration: 400, easing: 'ease-in' })
      await wait(450)
      before.classList.add('is-gone')
      after.classList.add('is-shown')
      constellationLines.forEach((path) => play(path, [{ strokeDashoffset: 0 }, { strokeDashoffset: 0 }], { duration: 1 }))
      constellationStars.forEach((star) => star.setAttribute('opacity', '1'))
      setPhase('done')
      play(flash, [{ opacity: 1 }, { opacity: 0 }], { duration: 700, easing: 'ease-out' })
      sound.scene('born')
      sound.effect('reveal')
      setCopy(COPY.done)
      finish()
      return
    }

    pressedAt = performance.now()
    sound.cue()
    sound.effect('rings')
    await imagesReady()

    // 1. 光の輪がゆっくりのぼり、エコーが光に包まれて浮かぶ（0〜3.2 秒）
    setPhase('awaken')
    setCopy(COPY.awaken)
    setMode('awaken')
    const ringRise = -stage.getBoundingClientRect().height * .62
    rings.forEach((ring, index) => {
      play(ring, [
        { opacity: 0, transform: 'translateY(0) scale(1)' },
        { opacity: 1, transform: `translateY(${ringRise * .12}px) scale(1)`, offset: .14 },
        { opacity: .85, transform: `translateY(${ringRise * .7}px) scale(.86)`, offset: .7 },
        { opacity: 0, transform: `translateY(${ringRise}px) scale(.7)` },
      ], { duration: 2000, delay: index * 800, easing: 'cubic-bezier(.3, .5, .3, 1)' })
    })
    play(before, [{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-5%) scale(1.03)' }], { duration: 3000, easing: 'cubic-bezier(.4, 0, .3, 1)' })
    play(beforeLight, [{ opacity: 0 }, { opacity: .12, offset: .4 }, { opacity: .45 }], { duration: 3000, easing: 'ease-in' })
    play(beforeImg, [
      { filter: 'drop-shadow(0 18px 30px rgba(4, 12, 26, .45)) drop-shadow(0 0 18px rgba(255, 200, 150, .3)) brightness(1)' },
      { filter: 'drop-shadow(0 18px 30px rgba(4, 12, 26, .2)) drop-shadow(0 0 40px rgba(255, 214, 160, .95)) brightness(1.15)' },
    ], { duration: 3000, easing: 'ease-in' })
    await waitUntil(T.pulse)

    // 2. 体の奥で、鼓動が3回。打つたびに光が強くなる（3.2〜5.6 秒）
    setPhase('pulse')
    setCopy(COPY.pulse)
    setMode('pulse')
    for (const [index, beat] of T.beats.entries()) {
      await waitUntil(beat)
      sound.effect('pulse')
      spawnRipple(index / 2)
      const peak = 1.035 + .018 * index
      // 「ドクン」：強く打って、少し戻り、もう一度軽く打つ
      play(before, [
        { scale: '1' },
        { scale: `${peak}`, offset: .08 },
        { scale: '1.008', offset: .2 },
        { scale: `${1 + (peak - 1) * .6}`, offset: .3 },
        { scale: '1' },
      ], { duration: 760, easing: 'ease-out', fill: 'none' })
      const rest = .45 + .06 * (index + 1)
      play(beforeLight, [
        { opacity: rest - .06 },
        { opacity: Math.min(.95, .72 + .1 * index), offset: .1 },
        { opacity: rest },
      ], { duration: 820, easing: 'ease-out' })
    }
    await waitUntil(T.dissolve)

    // 3. 姿が下から、ゆっくり光の粒にほどけ、のぼっていく（5.6〜8.0 秒）
    setPhase('dissolve')
    setCopy(COPY.dissolve)
    sound.effect('dissolve')
    makeDots()
    setMode('dissolve')
    // 覆いを、DISSOLVE_SEC 秒で姿の高さの 2.1 倍ぶん上へ動かす。頭の上に広がる光まで消えきるよう、同じ速さで少し先まで動かす
    const sweep = `0 ${Math.round(before.offsetHeight * -2.1 * DISSOLVE_OVERRUN)}px`
    play(beforeFloat, [
      { webkitMaskPosition: '0 0px', maskPosition: '0 0px' },
      { webkitMaskPosition: sweep, maskPosition: sweep },
    ], { duration: DISSOLVE_SEC * DISSOLVE_OVERRUN * 1000, easing: 'linear' })
    // 姿を消す時刻（T.condense）に、残った光がふっと途切れて見えないよう、直前に薄くする
    play(beforeFloat, [{ opacity: 1 }, { opacity: 0 }], { duration: 300, delay: T.condense - T.dissolve - 320, easing: 'ease-in', fill: 'forwards' })
    await waitUntil(T.condense)

    // 4. 光がひとつに集まる（8.0〜9.6 秒）
    setPhase('condense')
    setCopy(COPY.condense)
    sound.effect('condense')
    before.classList.add('is-gone')
    setMode('condense')
    play(core, [
      { opacity: 0, transform: 'translate(-50%, -50%) scale(.1)' },
      { opacity: .9, transform: 'translate(-50%, -50%) scale(.55)', offset: .6 },
      { opacity: 1, transform: 'translate(-50%, -50%) scale(1)' },
    ], { duration: 1500, easing: 'ease-in' })
    await waitUntil(T.tease)

    // 5. 光の繭の中に、新しい姿の影が見え隠れする（9.6〜12.0 秒）。少しずつ、はっきり見えてくる
    setPhase('tease')
    setCopy(COPY.tease)
    orbitDots()
    setMode('tease')
    after.classList.add('is-glimpse')
    play(core, [
      { opacity: 1, transform: 'translate(-50%, -50%) scale(1)' },
      { opacity: .7, transform: 'translate(-50%, -50%) scale(.8)' },
    ], { duration: 900, easing: 'ease-in-out' })
    const GLIMPSE = [{ peak: .32, duration: 760 }, { peak: .55, duration: 640 }, { peak: .8, duration: 600 }]
    for (const [index, at] of T.glimpses.entries()) {
      await waitUntil(at)
      sound.effect('glimpse')
      const { peak, duration } = GLIMPSE[index]
      play(afterLight, [
        { opacity: 0, transform: 'scale(.95)' },
        { opacity: peak, transform: 'scale(.985)', offset: .62 },
        { opacity: 0, transform: 'scale(1)' },
      ], { duration, easing: 'ease-in-out', fill: 'none' })
      play(core, [
        { opacity: .7 },
        { opacity: 1, offset: .62 },
        { opacity: .7 },
      ], { duration, easing: 'ease-in-out', fill: 'none' })
    }
    await waitUntil(T.hush)

    // 6. 一瞬、すべてが静まる（12.0〜12.8 秒）。言葉も消え、光が核へ吸いこまれる
    setPhase('hush')
    copy.classList.add('is-hushed')
    after.classList.remove('is-glimpse')
    setMode('hush')
    play(core, [
      { opacity: .7, transform: 'translate(-50%, -50%) scale(.8)' },
      { opacity: 1, transform: 'translate(-50%, -50%) scale(.6)' },
    ], { duration: 700, easing: 'cubic-bezier(.5, 0, .7, .4)' })
    await waitUntil(T.burst)

    // 7. はじけて、粒が新しい姿を組み上げる（12.8〜14.4 秒）
    setPhase('burst')
    sound.effect('burst')
    placeFlash()
    spawnSparks(corePoint())
    aimDots()
    setMode('form')
    play(core, [
      { opacity: 1, transform: 'translate(-50%, -50%) scale(.6)' },
      { opacity: 1, transform: 'translate(-50%, -50%) scale(1.9)', offset: .2 },
      { opacity: 0, transform: 'translate(-50%, -50%) scale(.4)' },
    ], { duration: 1000, easing: 'ease-out' })
    play(flash, [{ opacity: 0 }, { opacity: .85, offset: .15 }, { opacity: 0 }], { duration: 1000, easing: 'ease-out' })
    play(waves[0], [
      { opacity: 0, transform: 'translate(-50%, -50%) scale(.3)' },
      { opacity: 1, transform: 'translate(-50%, -50%) scale(.9)', offset: .12 },
      { opacity: 0, transform: 'translate(-50%, -50%) scale(4.2)' },
    ], { duration: 1500, easing: 'cubic-bezier(.2, .7, .3, 1)' })
    await waitUntil(T.reveal)

    // 8. 光の影に、ゆっくり色が満ちて、新しい姿が現れる（14.4 秒〜）
    setPhase('reveal')
    sound.effect('reveal')
    setMode('reveal')
    after.classList.add('is-shown')
    play(after, [
      { transform: 'scale(.97)' },
      { transform: 'scale(1.015)', offset: .5 },
      { transform: 'scale(1)' },
    ], { duration: 2000, easing: 'cubic-bezier(.2, .8, .25, 1)' })
    play(afterImg, [{ opacity: 0 }, { opacity: .35, offset: .3 }, { opacity: 1 }], { duration: 1800, easing: 'ease-in-out' })
    play(afterLight, [{ opacity: 1 }, { opacity: .9, offset: .25 }, { opacity: 0 }], { duration: 2400, easing: 'ease-in-out' })
    play(waves[1], [
      { opacity: 0, transform: 'translate(-50%, -50%) scale(.5)' },
      { opacity: .9, transform: 'translate(-50%, -50%) scale(1.2)', offset: .15 },
      { opacity: 0, transform: 'translate(-50%, -50%) scale(5)' },
    ], { duration: 1800, easing: 'cubic-bezier(.2, .7, .3, 1)' })
    constellationLines.forEach((path, index) => {
      play(path, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 800, delay: 600 + index * 110, easing: 'ease-out' })
    })
    constellationStars.forEach((star, index) => {
      window.setTimeout(() => { if (busy) star.setAttribute('opacity', '1') }, 500 + index * 100)
    })
    await waitUntil(T.done)

    setPhase('done')
    setMode('after')
    dots = []
    copy.classList.remove('is-hushed')
    setCopy(COPY.done)
    finish()
  }

  const finish = () => {
    busy = false
    evolveButton.hidden = true
    if (embed) {
      // 新しい姿と言葉を少し見せてから、物語へ戻る
      window.setTimeout(() => tellParent('meguru-evolution-complete'), reduced ? 1800 : 2800)
      return
    }
    if (fromHome && homeButton) {
      // すみかから来たときは、もう一度見る代わりに、新しい姿のエコーが待つすみかへ戻る
      homeButton.hidden = false
      homeButton.classList.remove('is-appearing')
      void homeButton.offsetWidth
      homeButton.classList.add('is-appearing')
      homeButton.focus({ preventScroll: true })
      return
    }
    replayButton.hidden = false
    replayButton.classList.remove('is-appearing')
    void replayButton.offsetWidth
    replayButton.classList.add('is-appearing')
    replayButton.focus({ preventScroll: true })
  }

  evolveButton.addEventListener('click', evolve)
  // 親のページから始めることもできるようにしておく
  window.__startEvolution = evolve
  imagesReady().then(() => {
    fitArt()
    body.classList.remove('is-art-pending')
    if (!embed) return
    window.__SCENE_READY__ = true
    tellParent('meguru-evolution-ready')
  })
  // 進化を終えたら、この画面を履歴に残さずにすみかへ戻る（戻るで進化の演出に戻らない）
  homeButton?.addEventListener('click', () => {
    window.location.replace(new URL('../', window.location.href).href)
  })
  replayButton.addEventListener('click', () => {
    reset()
    evolveButton.focus({ preventScroll: true })
  })
  setCopy(COPY.idle)
})()
