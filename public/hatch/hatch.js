/* 孵化の間：「進化する」を押すと、虹色の卵がかえる。
   光が集まる → 殻に光のひびが走る → 殻が砕けて光があふれる → 虹の翼の竜が姿を現す。 */
(() => {
  'use strict'

  const body = document.body
  const $ = (selector) => document.querySelector(selector)
  const $$ = (selector) => [...document.querySelectorAll(selector)]

  // すみかの設定（静止モード）に合わせる。端末の「視差効果を減らす」ではなく、サイト内の設定だけを見る。音の設定は ceremony-audio.js が読む。
  const settings = (() => {
    try { return JSON.parse(localStorage.getItem('meguru-echo-prototype-v1') || '{}') || {} } catch { return {} }
  })()
  const reduced = settings.motionPreference === 'reduced'
  if (reduced) body.classList.add('is-reduced')

  // 物語（シーン8）の中に埋め込むとき：上部を隠し、選ばれたエコーの姿で生まれ、終わったら親に知らせる
  const params = new URLSearchParams(window.location.search)
  const embed = params.get('embed') === '1' && window.parent !== window
  const FORM_ART = Object.freeze({
    financial: '../echo-art/infant/forest-1.webp',
    human: '../echo-art/infant/animal-1.webp',
    relationship: '../echo-art/infant/dragon-1.webp',
    experience: '../echo-art/infant/spirit-1.webp',
  })
  const formArt = embed ? FORM_ART[params.get('form')] || '' : ''
  const tellParent = (type) => {
    if (!embed) return
    try { window.parent.postMessage({ type }, window.location.origin) } catch { /* 親がいないときは何もしない */ }
  }
  if (embed) body.classList.add('is-embed')

  const core = $('.ev-core')
  const egg = $('.ev-egg')
  const eggFloat = $('.ev-egg-float')
  const eggImg = $('.ev-egg-img')
  const eggLight = $('.ev-egg-light')
  const cracks = $$('.ev-cracks path')
  const shards = $$('.ev-shards img')
  const orb = $('.ev-orb')
  const rings = $$('.ev-ring')
  const hatch = $('.ev-hatch')
  const hatchLight = $('.ev-hatch-light')
  const flash = $('.ev-flash')
  const copy = $('.ev-copy')
  const line = $('.ev-line')
  const sub = $('.ev-sub')
  const evolveButton = $('#ev-evolve')
  const replayButton = $('#ev-replay')
  const nextButton = $('#ev-next')

  const COPY = {
    idle: embed
      ? ['虹色の卵が、静かに脈打っている', '「卵をかえす」を押すと、卵がかえります。']
      : ['虹色の卵が、静かに脈打っている', '「進化する」を押すと、卵がかえります。'],
    awaken: ['卵が、やわらかな光に包まれていく', ''],
    pulse: ['トクン……卵の中で、何かが動いた', ''],
    wobble: ['卵が、ことことと揺れはじめた', ''],
    charge: ['光が、卵に集まっていく', ''],
    crack: ['殻に、光のひびが走る', ''],
    tease: ['どんな子が、生まれるのだろう……', ''],
    born: embed
      ? ['新しい命が、生まれました', '小さなエコーが、目を覚ましました。']
      : ['新しい命が、生まれました', '虹色の翼をもつ小さな竜が、目を覚ましました。'],
  }

  if (embed) {
    const label = evolveButton.querySelector('span')
    if (label) label.textContent = '卵をかえす'
    if (formArt) {
      body.classList.add('has-form-art')
      $$('.ev-hatch img').forEach((image) => { image.src = formArt })
    }
  }

  /* ---------- 足もとの紋章 ---------- */
  const glyph = $('.ev-glyph-svg')
  ;(() => {
    const ns = 'http://www.w3.org/2000/svg'
    const add = (parent, tag, attrs) => {
      const element = document.createElementNS(ns, tag)
      Object.entries(attrs).forEach(([key, value]) => element.setAttribute(key, String(value)))
      parent.appendChild(element)
      return element
    }
    const g = add(glyph, 'g', { fill: 'none', stroke: 'currentColor', 'stroke-linecap': 'round' })
    add(g, 'circle', { cx: 200, cy: 200, r: 192, 'stroke-width': 1.4, opacity: .8 })
    add(g, 'circle', { cx: 200, cy: 200, r: 182, 'stroke-width': .8, opacity: .55 })
    for (let i = 0; i < 72; i += 1) {
      const a = (i / 72) * Math.PI * 2
      const r1 = i % 6 === 0 ? 168 : 174
      add(g, 'line', { x1: 200 + Math.cos(a) * r1, y1: 200 + Math.sin(a) * r1, x2: 200 + Math.cos(a) * 182, y2: 200 + Math.sin(a) * 182, 'stroke-width': i % 6 === 0 ? 1.2 : .6, opacity: .7 })
    }
    const counter = add(g, 'g', { class: 'is-counter' })
    add(counter, 'circle', { cx: 200, cy: 200, r: 150, 'stroke-width': 1.1 })
    const star = (offset) => Array.from({ length: 4 }, (_, i) => {
      const a = offset + (i / 4) * Math.PI * 2
      return `${200 + Math.cos(a) * 150},${200 + Math.sin(a) * 150}`
    }).join(' ')
    add(counter, 'polygon', { points: star(0), 'stroke-width': 1, opacity: .8 })
    add(counter, 'polygon', { points: star(Math.PI / 4), 'stroke-width': 1, opacity: .8 })
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2
      add(counter, 'circle', { cx: 200 + Math.cos(a) * 150, cy: 200 + Math.sin(a) * 150, r: 7, 'stroke-width': 1, fill: 'rgba(242, 210, 138, .18)' })
    }
    add(g, 'circle', { cx: 200, cy: 200, r: 106, 'stroke-width': 1, opacity: .8 })
    add(g, 'circle', { cx: 200, cy: 200, r: 98, 'stroke-width': .7, 'stroke-dasharray': '2 7', opacity: .7 })
    add(g, 'circle', { cx: 200, cy: 200, r: 58, 'stroke-width': .9, opacity: .7 })
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2
      add(g, 'line', { x1: 200 + Math.cos(a) * 58, y1: 200 + Math.sin(a) * 58, x2: 200 + Math.cos(a) * 98, y2: 200 + Math.sin(a) * 98, 'stroke-width': .6, opacity: .5 })
    }
  })()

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
  window.addEventListener('resize', resize)

  const particles = []
  let mode = 'idle'
  const center = () => {
    const rect = core.getBoundingClientRect()
    return { x: rect.left, y: rect.top }
  }
  const size = () => {
    const rect = eggFloat.getBoundingClientRect()
    return { w: rect.width || 260, h: rect.height || 330 }
  }
  const rand = (min, max) => min + Math.random() * (max - min)
  const pastel = () => rand(0, 360)

  const spawn = {
    mote() {
      particles.push({ kind: 'mote', x: rand(0, width), y: rand(height * .3, height * 1.05), vx: rand(-6, 6), vy: rand(-28, -8), life: 0, max: rand(5, 10), size: rand(.7, 2), warm: Math.random() < .72 })
    },
    converge(c) {
      const a = rand(0, Math.PI * 2)
      const r = Math.max(width, height) * rand(.3, .68)
      particles.push({ kind: 'converge', cx: c.x, cy: c.y, a, r, spin: (Math.random() < .5 ? -1 : 1) * rand(.5, 1.2), speed: rand(40, 120), life: 0, max: 4, size: rand(1, 2.6), hue: pastel(), px: null, py: null })
    },
    burst(c) {
      for (let i = 0; i < 230; i += 1) {
        const a = rand(0, Math.PI * 2)
        const speed = rand(160, 980)
        particles.push({ kind: 'spark', x: c.x, y: c.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: 0, max: rand(1.1, 2.6), size: rand(.9, 3.2), hue: pastel() })
      }
      for (let i = 0; i < 46; i += 1) {
        const a = rand(0, Math.PI * 2)
        const speed = rand(80, 420)
        particles.push({ kind: 'star', x: c.x, y: c.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: 0, max: rand(1.4, 2.8), size: rand(4, 10), hue: pastel(), rot: rand(0, Math.PI) })
      }
    },
    feather(c, s) {
      particles.push({ kind: 'feather', x: c.x + rand(-.7, .7) * s.w * 1.7, y: c.y + rand(-.35, .55) * s.h * 1.1, vx: rand(-8, 8), vy: rand(-26, -8), life: 0, max: rand(4, 7.5), size: rand(2.2, 4.6), hue: pastel(), rot: rand(0, Math.PI), spinRate: rand(-1.2, 1.2), sway: rand(0, Math.PI * 2) })
    },
    twinkle(c, s) {
      particles.push({ kind: 'twinkle', x: c.x + rand(-.75, .75) * s.w * 1.6, y: c.y + rand(-.6, .45) * s.h * 1.2, life: 0, max: rand(1, 2), size: rand(4, 9), hue: pastel() })
    },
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

  let last = performance.now()
  let spawnCarry = 0
  const frame = (now) => {
    const dt = Math.min(.05, (now - last) / 1000)
    last = now
    ctx.clearRect(0, 0, width, height)
    if (!reduced) {
      const c = center()
      if (mode === 'idle' || mode === 'after' || mode === 'awaken' || mode === 'pulse') {
        const motes = particles.filter((p) => p.kind === 'mote').length
        if (motes < 38 && Math.random() < .5) spawn.mote()
      }
      if (mode === 'awaken' || mode === 'converge') {
        spawnCarry += dt * (mode === 'awaken' ? 34 : 260)
        while (spawnCarry >= 1) { spawn.converge(c); spawnCarry -= 1 }
      }
      if (mode === 'tease') {
        // ひびから漏れた光が、卵のまわりでまたたく
        if (Math.random() < dt * 7) spawn.twinkle(c, { w: size().w * .55, h: size().h * .6 })
      }
      if (mode === 'after') {
        const s = size()
        const feathers = particles.filter((p) => p.kind === 'feather').length
        if (feathers < 54 && Math.random() < dt * 14) spawn.feather(c, s)
        if (Math.random() < dt * 5) spawn.twinkle(c, s)
      }
      ctx.globalCompositeOperation = 'lighter'
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i]
        p.life += dt
        const t = p.life / p.max
        if (t >= 1) { particles.splice(i, 1); continue }
        if (p.kind === 'mote') {
          p.x += p.vx * dt
          p.y += p.vy * dt
          const alpha = Math.sin(t * Math.PI) * .7
          ctx.fillStyle = p.warm ? `rgba(255, 232, 180, ${alpha})` : `rgba(255, 255, 255, ${alpha})`
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill()
          ctx.fillStyle = p.warm ? `rgba(255, 220, 160, ${alpha * .18})` : `rgba(220, 230, 255, ${alpha * .18})`
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 4, 0, Math.PI * 2); ctx.fill()
        } else if (p.kind === 'converge') {
          p.speed += 620 * dt
          p.r -= p.speed * dt
          p.a += p.spin * dt * (1 + 90 / Math.max(30, p.r))
          if (p.r < 10) { particles.splice(i, 1); continue }
          const x = p.cx + Math.cos(p.a) * p.r
          const y = p.cy + Math.sin(p.a) * p.r
          const alpha = Math.min(1, p.life * 3) * .9
          if (p.px !== null) {
            ctx.strokeStyle = `hsla(${p.hue}, 95%, 82%, ${alpha})`
            ctx.lineWidth = p.size
            ctx.lineCap = 'round'
            ctx.beginPath(); ctx.moveTo(p.px, p.py); ctx.lineTo(x, y); ctx.stroke()
          }
          p.px = x
          p.py = y
        } else if (p.kind === 'spark') {
          const drag = Math.pow(.14, dt)
          p.vx *= drag
          p.vy = p.vy * drag + 30 * dt
          p.x += p.vx * dt
          p.y += p.vy * dt
          const alpha = (1 - t) * .95
          ctx.fillStyle = `hsla(${p.hue}, 100%, 86%, ${alpha})`
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill()
          ctx.fillStyle = `hsla(${p.hue}, 100%, 80%, ${alpha * .16})`
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 5, 0, Math.PI * 2); ctx.fill()
        } else if (p.kind === 'star') {
          const drag = Math.pow(.2, dt)
          p.vx *= drag
          p.vy *= drag
          p.x += p.vx * dt
          p.y += p.vy * dt
          p.rot += dt * 1.6
          const alpha = Math.sin(t * Math.PI)
          ctx.fillStyle = `hsla(${p.hue}, 100%, 92%, ${alpha})`
          drawStar(p.x, p.y, p.size * (.6 + .4 * Math.sin(t * Math.PI)), p.rot)
        } else if (p.kind === 'feather') {
          p.sway += dt * 1.4
          p.x += (p.vx + Math.sin(p.sway) * 14) * dt
          p.y += p.vy * dt
          p.rot += p.spinRate * dt
          const alpha = Math.sin(t * Math.PI) * .75
          ctx.save()
          ctx.translate(p.x, p.y)
          ctx.rotate(p.rot)
          ctx.fillStyle = `hsla(${p.hue}, 90%, 84%, ${alpha})`
          ctx.beginPath(); ctx.ellipse(0, 0, p.size * 2.2, p.size * .7, 0, 0, Math.PI * 2); ctx.fill()
          ctx.fillStyle = `hsla(${p.hue}, 90%, 84%, ${alpha * .2})`
          ctx.beginPath(); ctx.ellipse(0, 0, p.size * 5, p.size * 2.4, 0, 0, Math.PI * 2); ctx.fill()
          ctx.restore()
        } else if (p.kind === 'twinkle') {
          const alpha = Math.sin(t * Math.PI)
          ctx.fillStyle = `hsla(${p.hue}, 100%, 94%, ${alpha * .95})`
          drawStar(p.x, p.y, p.size * Math.sin(t * Math.PI), Math.PI / 4 * t)
        }
      }
      ctx.globalCompositeOperation = 'source-over'
    }
    window.requestAnimationFrame(frame)
  }
  window.requestAnimationFrame(frame)

  /* ---------- 音（BGM と効果音。演出の時刻は音源の時刻とそろえてある） ---------- */
  const sound = window.MeguruCeremonyAudio
    ? window.MeguruCeremonyAudio.create({
      base: '../ceremony/audio/',
      // 物語の中では、曲が鳴りやんだら「次へ」を出すので、生まれたあとのループ曲はつながない
      loops: embed ? { idle: 'hatch-idle.mp3' } : { idle: 'hatch-idle.mp3', born: 'hatch-born.mp3' },
      // 作り直した音源は、古いものが残っていても読み直されるよう版をつける
      cue: { file: 'hatch-cue.mp3?v=20261209-slow', loopAt: embed ? null : 21.4, fadeIn: 3 },
      effects: {
        beat: 'hatch-beat.mp3',
        knock: 'hatch-knock.mp3',
        gather: 'hatch-gather.mp3',
        crack: 'hatch-crack.mp3',
        glimpse: 'hatch-glimpse.mp3',
        shatter: 'hatch-shatter.mp3',
        birth: 'hatch-birth.mp3',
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
  // 各場面の始まる時刻（ミリ秒）。音源の HATCH（tools/ceremony-audio/render.py）とそろえる。
  // end は曲が鳴りやむ時刻。物語の中では、ここで「次へ」を出す。
  const T = {
    pulse: 3000, beats: [3200, 4100, 4850], wobble: 5700, rocks: [5800, 6900, 7500], charge: 8200,
    crack: 10000, cracks: [0, 600, 1100, 1500], tease: 11900, glimpses: [12100, 12750, 13300],
    hush: 13900, burst: 14600, reveal: 15360, done: 17300, end: 22800,
  }
  let pressedAt = 0
  const waitUntil = (ms) => wait(Math.max(0, pressedAt + ms - performance.now()))
  const later = []
  const at = (ms, callback) => {
    later.push(window.setTimeout(() => { if (busy) callback() }, Math.max(0, pressedAt + ms - performance.now())))
  }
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
    const c = center()
    flash.style.setProperty('--cx', `${c.x}px`)
    flash.style.setProperty('--cy', `${c.y}px`)
  }
  // 卵のまわりに広がる、光の波紋
  let rippleIndex = 0
  const ripple = (strength = .5) => {
    const ring = rings[rippleIndex % rings.length]
    rippleIndex += 1
    play(ring, [
      { opacity: 0, transform: 'translate(-50%, -50%) scale(.55)' },
      { opacity: .35 + strength * .5, transform: 'translate(-50%, -50%) scale(.85)', offset: .18 },
      { opacity: 0, transform: `translate(-50%, -50%) scale(${1.7 + strength})` },
    ], { duration: 1500, easing: 'cubic-bezier(.2, .7, .3, 1)' })
  }

  const reset = () => {
    later.splice(0).forEach((timer) => window.clearTimeout(timer))
    running.splice(0).forEach((animation) => animation.cancel())
    particles.length = 0
    mode = 'idle'
    setPhase('idle')
    setCopy(COPY.idle)
    copy.classList.remove('is-hushed')
    egg.style.visibility = ''
    shards.forEach((shard) => { shard.style.opacity = '' })
    hatch.classList.remove('is-shown')
    sound.scene('idle')
    evolveButton.hidden = false
    evolveButton.disabled = false
    replayButton.hidden = true
    if (nextButton) nextButton.hidden = true
  }

  let busy = false
  const evolve = async () => {
    if (busy) return
    busy = true
    evolveButton.disabled = true
    tellParent('meguru-hatch-started')

    if (reduced) {
      // 静止モード：光で包んで、竜の姿に切り替えるだけ
      setPhase('crack')
      setCopy(COPY.crack)
      placeFlash()
      play(flash, [{ opacity: 0 }, { opacity: 1 }], { duration: 400, easing: 'ease-in' })
      await wait(450)
      egg.style.visibility = 'hidden'
      hatch.classList.add('is-shown')
      setPhase('done')
      play(flash, [{ opacity: 1 }, { opacity: 0 }], { duration: 700, easing: 'ease-out' })
      sound.scene(embed ? 'silent' : 'born')
      sound.effect('birth')
      setCopy(COPY.born)
      // 誕生の音が鳴りやんでから、次へ進めるようにする
      finish(embed ? 3800 : 0)
      return
    }

    pressedAt = performance.now()
    sound.cue()

    // 1. 卵が、やわらかな光に包まれて浮かぶ（0〜3.0 秒）
    setPhase('awaken')
    setCopy(COPY.awaken)
    mode = 'awaken'
    play(egg, [{ translate: '0 0' }, { translate: '0 -4%' }], { duration: 3000, easing: 'cubic-bezier(.4, 0, .3, 1)' })
    play(eggImg, [
      { filter: 'drop-shadow(0 18px 30px rgba(4, 12, 26, .45)) drop-shadow(0 0 22px rgba(255, 226, 246, .35)) brightness(1) saturate(1)' },
      { filter: 'drop-shadow(0 18px 30px rgba(4, 12, 26, .32)) drop-shadow(0 0 40px rgba(255, 226, 246, .8)) brightness(1.06) saturate(1.12)' },
    ], { duration: 3000, easing: 'ease-in' })
    play(eggLight, [{ opacity: 0 }, { opacity: .08 }], { duration: 3000, easing: 'ease-in' })
    ripple(.2)
    at(1500, () => ripple(.3))
    await waitUntil(T.pulse)

    // 2. 卵の中で、鼓動が3回。打つたびに内側の光が強くなる（3.0〜5.7 秒）
    setPhase('pulse')
    setCopy(COPY.pulse)
    mode = 'pulse'
    for (const [index, beat] of T.beats.entries()) {
      await waitUntil(beat)
      sound.effect('beat')
      ripple(.35 + index * .2)
      const peak = 1.03 + .015 * index
      // 「トクン」：強く打って、少し戻り、もう一度軽く打つ
      play(egg, [
        { scale: '1' },
        { scale: `${peak}`, offset: .08 },
        { scale: '1.006', offset: .2 },
        { scale: `${1 + (peak - 1) * .6}`, offset: .3 },
        { scale: '1' },
      ], { duration: 720, easing: 'ease-out', fill: 'none' })
      const rest = .08 + .05 * (index + 1)
      play(eggLight, [
        { opacity: rest - .04 },
        { opacity: .3 + .1 * index, offset: .1 },
        { opacity: rest },
      ], { duration: 800, easing: 'ease-out' })
    }
    await waitUntil(T.wobble)

    // 3. 卵が、ことことと揺れる。揺れたあとは、しんと静まる（5.7〜8.2 秒）
    setPhase('wobble')
    setCopy(COPY.wobble)
    mode = 'none'
    for (const [index, rock] of T.rocks.entries()) {
      await waitUntil(rock)
      sound.effect('knock')
      const strength = 5 + index * 2.2
      play(egg, [
        { rotate: '0deg' },
        { rotate: `${-strength}deg`, offset: .18 },
        { rotate: `${strength * .8}deg`, offset: .42 },
        { rotate: `${-strength * .42}deg`, offset: .66 },
        { rotate: `${strength * .16}deg`, offset: .84 },
        { rotate: '0deg' },
      ], { duration: 640 + index * 60, easing: 'ease-out', fill: 'none' })
    }
    await waitUntil(T.charge)

    // 4. 光が卵に集まる（鼓動がだんだん速くなる）（8.2〜10.0 秒）
    setPhase('charge')
    setCopy(COPY.charge)
    mode = 'converge'
    sound.effect('gather')
    play(egg, [
      { transform: 'scale(1)' }, { transform: 'scale(1.03)', offset: .14 }, { transform: 'scale(1)', offset: .26 },
      { transform: 'scale(1.035)', offset: .42 }, { transform: 'scale(1)', offset: .52 },
      { transform: 'scale(1.04)', offset: .64 }, { transform: 'scale(1)', offset: .72 },
      { transform: 'scale(1.045)', offset: .81 }, { transform: 'scale(1)', offset: .87 },
      { transform: 'scale(1.05)', offset: .93 }, { transform: 'scale(1.02)' },
    ], { duration: 1800, easing: 'ease-in-out' })
    play(eggImg, [
      { filter: 'drop-shadow(0 18px 30px rgba(4, 12, 26, .32)) drop-shadow(0 0 40px rgba(255, 226, 246, .8)) brightness(1.06) saturate(1.12)' },
      { filter: 'drop-shadow(0 18px 30px rgba(4, 12, 26, .3)) drop-shadow(0 0 46px rgba(255, 226, 246, .9)) brightness(1.08) saturate(1.2)' },
    ], { duration: 1800, easing: 'ease-in' })
    await waitUntil(T.crack)

    // 5. 殻に光のひびが走る（ひびのたびに卵が小さく揺れる）（10.0〜11.9 秒）
    setPhase('crack')
    setCopy(COPY.crack)
    mode = 'none'
    play(eggLight, [{ opacity: .23 }, { opacity: .2, offset: .3 }, { opacity: .3 }], { duration: 1900, easing: 'ease-in' })
    T.cracks.forEach((offset, step) => {
      at(T.crack + offset, () => {
        sound.effect('crack')
        const strength = 2 + step * 1.4
        play(egg, [
          { transform: 'scale(1.02) rotate(0deg) translateX(0)' },
          { transform: `scale(1.025) rotate(${-strength}deg) translateX(${-strength}px)`, offset: .2 },
          { transform: `scale(1.025) rotate(${strength * .8}deg) translateX(${strength}px)`, offset: .45 },
          { transform: `scale(1.025) rotate(${-strength * .5}deg) translateX(${-strength * .6}px)`, offset: .7 },
          { transform: 'scale(1.03) rotate(0deg) translateX(0)' },
        ], { duration: 320, easing: 'ease-out' })
      })
      cracks.filter((path) => Number(path.dataset.at) === step).forEach((path) => {
        play(path, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: step === 0 ? 420 : 300, delay: offset, easing: 'cubic-bezier(.3, .6, .2, 1)' })
      })
    })
    await waitUntil(T.tease)

    // 6. ひびから光が漏れ、中の子の気配がする（11.9〜13.9 秒）。漏れる光は、だんだん強くなる
    setPhase('tease')
    setCopy(COPY.tease)
    mode = 'tease'
    const GLIMPSE = [{ peak: .5, duration: 760 }, { peak: .68, duration: 640 }, { peak: .86, duration: 600 }]
    for (const [index, glimpse] of T.glimpses.entries()) {
      await waitUntil(glimpse)
      sound.effect('glimpse')
      const { peak, duration } = GLIMPSE[index]
      play(eggLight, [
        { opacity: .3 + index * .05 },
        { opacity: peak, offset: .55 },
        { opacity: .34 + index * .05 },
      ], { duration, easing: 'ease-in-out' })
      play(egg, [
        { transform: 'scale(1.03) translateX(0)' },
        { transform: 'scale(1.035) translateX(-1.5px)', offset: .3 },
        { transform: 'scale(1.035) translateX(1.5px)', offset: .6 },
        { transform: 'scale(1.03) translateX(0)' },
      ], { duration: 360, easing: 'ease-in-out' })
      ripple(.25 + index * .15)
    }
    await waitUntil(T.hush)

    // 7. 一瞬、すべてが静まる（13.9〜14.6 秒）。言葉も消え、卵の内側が白く満ちていく
    setPhase('hush')
    copy.classList.add('is-hushed')
    mode = 'none'
    play(eggLight, [{ opacity: .44 }, { opacity: .95 }], { duration: 700, easing: 'cubic-bezier(.5, 0, .7, .4)' })
    play(egg, [{ transform: 'scale(1.03)' }, { transform: 'scale(1.055)' }], { duration: 700, easing: 'cubic-bezier(.5, 0, .7, .4)' })
    await waitUntil(T.burst)

    // 8. 殻が砕け、光があふれる（14.6〜15.36 秒）
    setPhase('burst')
    placeFlash()
    spawn.burst(center())
    sound.effect('shatter')
    egg.style.visibility = 'hidden'
    shards.forEach((shard) => {
      const [x, y, r] = (shard.dataset.fly || '0 0 0').split(' ').map(Number)
      const scale = size().h / 400
      play(shard, [
        { opacity: 1, transform: 'translate(0, 0) rotate(0deg) scale(1)', filter: 'brightness(1.6) saturate(1.2) blur(0)' },
        { opacity: .9, transform: `translate(${x * scale * .6}px, ${y * scale * .6}px) rotate(${r * .6}deg) scale(.92)`, offset: .45 },
        { opacity: 0, transform: `translate(${x * scale * 1.3}px, ${y * scale * 1.3}px) rotate(${r}deg) scale(.7)`, filter: 'brightness(2.4) saturate(1) blur(3px)' },
      ], { duration: 950, easing: 'cubic-bezier(.15, .7, .3, 1)' })
    })
    play(orb, [
      { opacity: 0, transform: 'translate(-50%, -50%) scale(.2)' },
      { opacity: 1, transform: 'translate(-50%, -50%) scale(1.1)', offset: .5 },
      { opacity: 1, transform: 'translate(-50%, -50%) scale(2.6)' },
    ], { duration: 700, easing: 'ease-in' })
    // 殻のかけらが飛ぶのを少し見せてから、画面が光で満ちる
    play(flash, [{ opacity: 0 }, { opacity: .3, offset: .55 }, { opacity: 1 }], { duration: 760, easing: 'ease-in' })
    await waitUntil(T.reveal)

    // 9. 光の中から、新しい命が姿を現す（15.36 秒〜）
    play(orb, [{ opacity: 1 }, { opacity: 0 }], { duration: 300 })
    hatch.classList.add('is-shown')
    setPhase('born')
    mode = 'after'
    sound.effect('birth')
    play(flash, [{ opacity: 1 }, { opacity: .85, offset: .2 }, { opacity: 0 }], { duration: 1500, easing: 'ease-out' })
    play(hatch, [
      { transform: 'scale(.62) translateY(4%)', filter: 'blur(6px)' },
      { transform: 'scale(1.06) translateY(-1%)', filter: 'blur(0)', offset: .55 },
      { transform: 'scale(.99) translateY(0)', filter: 'blur(0)', offset: .8 },
      { transform: 'scale(1) translateY(0)', filter: 'blur(0)' },
    ], { duration: 1700, easing: 'cubic-bezier(.2, .8, .25, 1)' })
    play(hatchLight, [{ opacity: 1 }, { opacity: 1, offset: .3 }, { opacity: 0 }], { duration: 2400, easing: 'ease-in-out' })
    rings.forEach((ring, index) => {
      play(ring, [
        { opacity: 0, transform: 'translate(-50%, -50%) scale(.3)' },
        { opacity: 1, transform: 'translate(-50%, -50%) scale(.9)', offset: .15 },
        { opacity: 0, transform: 'translate(-50%, -50%) scale(3.4)' },
      ], { duration: 1500, delay: 200 + index * 260, easing: 'cubic-bezier(.2, .7, .3, 1)' })
    })
    await waitUntil(T.done)
    setPhase('done')
    copy.classList.remove('is-hushed')
    setCopy(COPY.born)
    // 物語の中では、生まれたあとの曲が最後まで鳴りやんでから「次へ」を出す
    finish(embed ? Math.max(0, pressedAt + T.end - performance.now()) : 0)
  }

  const showButton = (button) => {
    button.hidden = false
    button.classList.remove('is-appearing')
    void button.offsetWidth
    button.classList.add('is-appearing')
    button.focus({ preventScroll: true })
  }

  const finish = (delay = 0) => {
    busy = false
    evolveButton.hidden = true
    if (embed) {
      // 演出と曲が最後まで終わってから、「次へ」で物語へ戻れるようにする
      window.setTimeout(() => {
        if (nextButton) showButton(nextButton)
        tellParent('meguru-hatch-finished')
        if (!nextButton) tellParent('meguru-hatch-complete')
      }, delay)
      return
    }
    showButton(replayButton)
  }

  evolveButton.addEventListener('click', evolve)
  nextButton?.addEventListener('click', () => {
    nextButton.disabled = true
    tellParent('meguru-hatch-complete')
  })
  // 親のページから始めることもできるようにしておく
  window.__startEvolution = evolve
  if (embed) {
    const images = [eggImg, ...$$('.ev-hatch img')]
    Promise.all(images.map((image) => (image.decode ? image.decode().catch(() => {}) : Promise.resolve())))
      .then(() => {
        window.__SCENE_READY__ = true
        tellParent('meguru-hatch-ready')
      })
  }
  replayButton.addEventListener('click', () => {
    reset()
    evolveButton.focus({ preventScroll: true })
  })
  setCopy(COPY.idle)
})()
