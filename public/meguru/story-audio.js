(() => {
  'use strict'

  let audioContext = null
  let masterGain = null
  let bgmElement = null
  let bgmWanted = false
  let bgmStarting = false
  let bgmStopped = false
  let bgmIntensity = 1
  let bgmFadeFrame = 0
  let sandstorm = null
  let sandstormWanted = false
  // 物語シーンのBGMの基準音量（0.34。2026年12月：30%下げたあと、全体を倍にした）
  const BGM_LEVEL = 0.34 * 1.4
  const EFFECT_VOLUME_LEGACY_KEY = 'meguru-effect-volume-legacy-v1'
  const BGM_FADE_IN_MS = 1100

  // 保存されている BGM 音量（0〜100）。勝手に上がっていた値を 57 に戻す決まりは、src/lib/sound.ts の savedBgmVolume と同じ
  function savedBgmVolume(saved) {
    if (typeof saved.bgmVolume !== 'number' || !Number.isFinite(saved.bgmVolume)) return 57
    const volume = Math.round(Math.min(100, Math.max(0, saved.bgmVolume)))
    return saved.bgmVolumeSettled !== true && (volume === 100 || volume % 5 !== 0) ? 57 : volume
  }

  function soundSettings() {
    let saved = {}
    let effectVolume = 0.72
    try {
      saved = JSON.parse(localStorage.getItem('meguru-echo-prototype-v1') || '{}')
      effectVolume = Number(localStorage.getItem(EFFECT_VOLUME_LEGACY_KEY)) / 100 || (typeof saved.bgmVolume === 'number' ? Math.max(0, Math.min(1, saved.bgmVolume)) : 0.72)
    } catch { /* 保存できない環境でも、既定の効果音は維持する。 */ }
    return {
      enabled: saved.soundOn !== false,
      volume: savedBgmVolume(saved) / 100,
      effectVolume,
    }
  }

  function ensureAudio() {
    const settings = soundSettings()
    if (!settings.enabled || settings.volume <= 0) return null
    const AudioContextClass = window.AudioContext || window.webkitAudioContext
    if (!AudioContextClass) return null

    if (!audioContext) {
      audioContext = new AudioContextClass()
      masterGain = audioContext.createGain()
      masterGain.gain.value = settings.effectVolume * 0.48
      masterGain.connect(audioContext.destination)
    }
    masterGain.gain.value = settings.effectVolume * 0.48
    // iPhone では、ほかの音や着信などで 'interrupted'（中断）になることがある。止まっていれば再開する
    if (audioContext.state === 'suspended' || audioContext.state === 'interrupted') audioContext.resume().catch(() => {})
    return audioContext
  }

  // 効果音の周波数を、流れている BGM に合う高さにする（sound-key.js。二重に通さない）
  const tune = (frequency, home) => window.meguruSoundKey?.tune(frequency, home) ?? frequency

  // home：フレーズがもともと何の音階か（0＝ド … 11＝シ）
  function tone(frequency, duration, volume, type = 'sine', delay = 0, home = 0) {
    const context = ensureAudio()
    if (!context || !masterGain) return
    const start = context.currentTime + delay
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = type
    oscillator.frequency.setValueAtTime(tune(frequency, home), start)
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume), start + 0.008)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    oscillator.connect(gain)
    gain.connect(masterGain)
    oscillator.start(start)
    oscillator.stop(start + duration + 0.02)
  }

  function playClick() {
    tone(520, 0.055, 0.27, 'sine')
    tone(780, 0.04, 0.108, 'triangle', 0.018)
  }

  function playAffordance() {
    // 対象物のシグニファイア専用の、柔らかく上昇する短い和音。
    tone(540, 0.12, 0.05, 'sine')
    tone(810, 0.18, 0.045, 'sine', 0.04)
    tone(1215, 0.24, 0.03, 'triangle', 0.09)
  }

  function playGlowReveal() {
    // 初回操作前にAudioContextを作らず、既に音声が使える場合だけ再生する。
    if (!audioContext) return false
    tone(392, 0.34, 0.052, 'sine')
    tone(784, 0.46, 0.048, 'sine', 0.06)
    tone(1176, 0.6, 0.036, 'triangle', 0.14)
    tone(1568, 0.72, 0.024, 'sine', 0.22)
    return true
  }

  function playTypeTick() {
    // 自動再生が許可されていれば最初のセリフから鳴らし、制限中は音をためない。
    const context = ensureAudio()
    if (!context || context.state !== 'running') return
    tone(980 + Math.random() * 180, 0.024, 0.324, 'sine')
  }

  function playDigitalTick() {
    const context = ensureAudio()
    if (!context || context.state !== 'running') return
    tone(1240 + Math.random() * 260, 0.018, 0.055, 'square')
  }

  function playPaper() {
    const context = ensureAudio()
    if (!context || !masterGain) return
    const length = Math.floor(context.sampleRate * 0.16)
    const buffer = context.createBuffer(1, length, context.sampleRate)
    const data = buffer.getChannelData(0)
    for (let index = 0; index < length; index += 1) {
      data[index] = (Math.random() * 2 - 1) * (1 - index / length)
    }
    const source = context.createBufferSource()
    const filter = context.createBiquadFilter()
    const gain = context.createGain()
    filter.type = 'lowpass'
    filter.frequency.value = 1450
    gain.gain.setValueAtTime(0.0001, context.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.035, context.currentTime + 0.025)
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.16)
    source.buffer = buffer
    source.connect(filter)
    filter.connect(gain)
    gain.connect(masterGain)
    source.start()
  }

  // ---- 資産の輪（学びの庭）の回転音 ----
  // ORBIT-SOUND-START
  // 回転にかかる時間に合わせた風切り音、資産が一つ分動くたびの刻み、手前に止まったときの鈴を、
  // 渡された AudioContext と出力先に組み立てる（音声ファイルは使わない）。
  // options.tune：高さを BGM に合わせる関数（鳴らす側から渡す。渡さなければ、書いてある高さのまま）
  function orbitRotateGraph(context, output, options = {}) {
    const steps = Math.max(1, Math.min(3, Math.round(Math.abs(Number(options.steps) || 1))))
    const direction = Number(options.direction) < 0 ? -1 : 1
    const length = Math.max(0.18, Math.min(1.4, Number(options.duration) || 0.64))
    const level = Math.max(0, Math.min(1, options.level ?? 1))
    const tune = options.tune || ((frequency) => frequency)
    // 風切り音の大きさ（ドラッグのあと、残りの動きが小さいときは小さくする。ほぼ動かないときは鳴らさない）
    const air = Math.max(0, Math.min(1, options.air ?? 1))
    const chimes = { financial: 783.99, human: 659.25, relationship: 880, experience: 987.77 }
    const start = context.currentTime + 0.01
    const nodes = []
    const keep = (node) => { nodes.push(node); return node }

    // 風切り音：帯域を上げてから下ろし、左右の位置も回転の向きに流す
    if (air >= 0.1) {
      const frames = Math.max(1, Math.floor(context.sampleRate * (length + 0.08)))
      const buffer = context.createBuffer(1, frames, context.sampleRate)
      const data = buffer.getChannelData(0)
      for (let index = 0; index < frames; index += 1) data[index] = Math.random() * 2 - 1
      const noise = keep(context.createBufferSource())
      noise.buffer = buffer
      const band = keep(context.createBiquadFilter())
      band.type = 'bandpass'
      band.Q.value = 1.1
      band.frequency.setValueAtTime(420, start)
      band.frequency.exponentialRampToValueAtTime(1700 + steps * 260, start + length * 0.3)
      band.frequency.exponentialRampToValueAtTime(560, start + length)
      const airGain = keep(context.createGain())
      airGain.gain.setValueAtTime(0.0001, start)
      airGain.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.5 * level * air), start + length * 0.24)
      airGain.gain.exponentialRampToValueAtTime(0.0001, start + length)
      noise.connect(band)
      band.connect(airGain)
      let airOut = airGain
      if (typeof context.createStereoPanner === 'function') {
        const pan = keep(context.createStereoPanner())
        pan.pan.setValueAtTime(0.45 * direction, start)
        pan.pan.linearRampToValueAtTime(-0.45 * direction, start + length)
        airGain.connect(pan)
        airOut = pan
      }
      airOut.connect(output)
      noise.start(start)
      noise.stop(start + length + 0.06)
    }

    const note = (frequency, duration, volume, type, at) => {
      const oscillator = keep(context.createOscillator())
      const gain = keep(context.createGain())
      oscillator.type = type
      oscillator.frequency.setValueAtTime(frequency, at)
      gain.gain.setValueAtTime(0.0001, at)
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * level), at + 0.006)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + duration)
      oscillator.connect(gain)
      gain.connect(output)
      oscillator.start(at)
      oscillator.stop(at + duration + 0.02)
    }

    // 刻み：輪の動き（ease-out）で資産が次の位置に収まる時刻に合わせる
    const ticks = Math.max(0, Math.min(steps, Math.round(Number(options.ticks ?? steps))))
    let landing = start + (1 - Math.cbrt(0.05)) * length
    for (let step = 1; step <= ticks; step += 1) {
      const progress = Math.min(0.97, (step - 0.05) / ticks)
      const at = start + (1 - Math.cbrt(1 - progress)) * length
      note(tune(1520), 0.032, 0.095, 'triangle', at)
      note(tune(760), 0.055, 0.075, 'sine', at)
      landing = at
    }

    // 鈴：資産ごとに少しずつ高さを変える
    const root = chimes[options.genre] || chimes.financial
    note(tune(root), 0.55, 0.06, 'sine', landing + 0.03)
    note(tune(root * 1.5), 0.65, 0.032, 'sine', landing + 0.06)
    note(tune(root * 2), 0.8, 0.016, 'triangle', landing + 0.1)

    const cleanupAt = (landing - context.currentTime + 1) * 1000
    window.setTimeout(() => nodes.forEach((node) => { try { node.disconnect() } catch { /* 停止済み */ } }), Math.max(400, cleanupAt))
    return true
  }

  function orbitTickGraph(context, output, options = {}) {
    const level = Math.max(0, Math.min(1, options.level ?? 1))
    const tune = options.tune || ((frequency) => frequency)
    const at = context.currentTime + 0.005
    for (const [frequency, volume, type, duration] of [[1520, 0.1, 'triangle', 0.03], [760, 0.08, 'sine', 0.05]]) {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.type = type
      oscillator.frequency.setValueAtTime(tune(frequency), at)
      gain.gain.setValueAtTime(0.0001, at)
      gain.gain.exponentialRampToValueAtTime(volume * level, at + 0.005)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + duration)
      oscillator.connect(gain)
      gain.connect(output)
      oscillator.start(at)
      oscillator.stop(at + duration + 0.02)
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect() }
    }
    return true
  }

  // 資産を決定したときの、資産ごとの専用音（約 1.5 秒）。
  // オープニングの絵本（四つの資産の見開き）でも、資産の絵があらわれるたびに同じ音を鳴らす。この音（下の output の 1.7 も含む）を
  // 変えたら、python3 tools/opening-audio/sfx.py で書き出しなおす。ensureAudio の masterGain の 0.48 を変えたときは、
  // sfx.py の VIDEO_SITE_EFFECT_LEVEL も同じ値にしてから書き出しなおす
  //   金融資産 … 硬貨が鳴り、黄金の鐘が駆け上がってきらめく
  //   人的資産 … 芽が出る音から、木琴が上へ伸び、温かい和音が支える
  //   関係資産 … 鼓動のあと、左右の二つの音が寄り添って一つの和音になる
  //   経験資産 … 羽ばたきの風、舞い上がる笛の音、星のきらめき
  function orbitDecideGraph(context, destination, options = {}) {
    const level = Math.max(0, Math.min(1, options.level ?? 1))
    const tune = options.tune || ((frequency) => frequency)
    const start = context.currentTime + 0.01
    const nodes = []
    const keep = (node) => { nodes.push(node); return node }
    // 決定の音は回転の音より一段はっきり聞こえる大きさにする（サイトのクリック音と同程度）
    const output = keep(context.createGain())
    output.gain.value = 1.7
    output.connect(destination)
    const pan = (value) => {
      if (!value || typeof context.createStereoPanner !== 'function') return output
      const panner = keep(context.createStereoPanner())
      panner.pan.value = value
      panner.connect(output)
      return panner
    }

    // 基本の音：attack で立ち上がり、duration で消える。glide で音程を滑らせ、vibrato で揺らす
    const tone = (frequency, at, duration, volume, settings = {}) => {
      const oscillator = keep(context.createOscillator())
      const gain = keep(context.createGain())
      const attack = settings.attack ?? 0.006
      oscillator.type = settings.type || 'sine'
      oscillator.frequency.setValueAtTime(frequency, at)
      if (settings.glide) oscillator.frequency.exponentialRampToValueAtTime(settings.glide, at + (settings.glideTime ?? duration * 0.5))
      if (settings.vibrato) {
        const lfo = keep(context.createOscillator())
        const depth = keep(context.createGain())
        lfo.frequency.value = settings.vibrato
        depth.gain.value = frequency * 0.006
        lfo.connect(depth)
        depth.connect(oscillator.frequency)
        lfo.start(at)
        lfo.stop(at + duration + 0.02)
      }
      gain.gain.setValueAtTime(0.0001, at)
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * level), at + attack)
      if (settings.hold) gain.gain.setValueAtTime(Math.max(0.0001, volume * level), at + attack + settings.hold)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + duration)
      let last = gain
      if (settings.lowpass) {
        const filter = keep(context.createBiquadFilter())
        filter.type = 'lowpass'
        filter.frequency.value = settings.lowpass
        gain.connect(filter)
        last = filter
      }
      oscillator.connect(gain)
      last.connect(pan(settings.pan))
      oscillator.start(at)
      oscillator.stop(at + duration + 0.03)
    }
    // 鐘：基音に、鐘らしい少しずれた倍音を重ねる
    const bell = (frequency, at, duration, volume, settings = {}) => {
      tone(frequency, at, duration, volume, settings)
      tone(frequency * 2.76, at, duration * 0.45, volume * 0.32, settings)
      tone(frequency * 5.4, at, duration * 0.22, volume * 0.14, settings)
    }
    // 風・こすれる音：帯域を動かしたノイズ
    const air = (at, duration, volume, from, to, settings = {}) => {
      const frames = Math.max(1, Math.floor(context.sampleRate * (duration + 0.04)))
      const buffer = context.createBuffer(1, frames, context.sampleRate)
      const data = buffer.getChannelData(0)
      for (let index = 0; index < frames; index += 1) data[index] = Math.random() * 2 - 1
      const noise = keep(context.createBufferSource())
      const band = keep(context.createBiquadFilter())
      const gain = keep(context.createGain())
      noise.buffer = buffer
      band.type = settings.type || 'bandpass'
      band.Q.value = settings.q ?? 1.2
      band.frequency.setValueAtTime(from, at)
      band.frequency.exponentialRampToValueAtTime(to, at + duration * 0.8)
      gain.gain.setValueAtTime(0.0001, at)
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * level), at + duration * (settings.peak ?? 0.35))
      gain.gain.exponentialRampToValueAtTime(0.0001, at + duration)
      noise.connect(band)
      band.connect(gain)
      gain.connect(pan(settings.pan))
      noise.start(at)
      noise.stop(at + duration + 0.03)
    }

    const genre = ['financial', 'human', 'relationship', 'experience'].includes(options.genre) ? options.genre : 'financial'
    // 曲に合わせるときの、もとの音階（ソ・ファ・ラ・ソ）
    const fit = (frequency) => tune(frequency, { financial: 7, human: 5, relationship: 9, experience: 7 }[genre])
    let end = start + 1.5
    if (genre === 'financial') {
      // 硬貨が二度鳴る（高く短い金属音と、ごく短いこすれ）
      for (const [at, root, side] of [[start, 2350, -0.25], [start + 0.09, 2760, 0.25]]) {
        air(at, 0.05, 0.16, 6000, 9000, { type: 'highpass', q: 0.7, peak: 0.1, pan: side })
        ;[[1, 0.07, 0.34], [1.48, 0.045, 0.26], [2.11, 0.03, 0.2], [2.9, 0.018, 0.14]].forEach(([ratio, volume, duration]) => {
          tone(fit(root) * ratio, at, duration, volume, { pan: side })
        })
      }
      // 黄金の鐘が駆け上がる（ソ・シ・レ・ソ）
      ;[[783.99, 0.16, 0.9, 0.055], [987.77, 0.24, 0.9, 0.05], [1174.66, 0.32, 0.95, 0.05], [1567.98, 0.42, 1.25, 0.065]].forEach(([frequency, offset, duration, volume], index) => {
        bell(fit(frequency), start + offset, duration, volume, { pan: (index - 1.5) * 0.18 })
      })
      // 余韻のきらめき
      tone(fit(3135.96), start + 0.46, 1.0, 0.012, { attack: 0.08, vibrato: 7 })
      end = start + 1.7
    } else if (genre === 'human') {
      // 芽が出る「ぽん」
      tone(320, start, 0.13, 0.11, { glide: fit(920), glideTime: 0.07 })
      // 木琴が上へ伸びていく（ド・レ・ファ・ソ・ラ・ド）
      ;[523.25, 587.33, 698.46, 783.99, 880, 1046.5].forEach((frequency, index) => {
        const at = start + 0.09 + index * 0.075
        const last = index === 5
        tone(fit(frequency), at, last ? 0.75 : 0.34, last ? 0.09 : 0.075, { pan: -0.3 + index * 0.12 })
        tone(fit(frequency) * 4, at, 0.06, 0.018, { pan: -0.3 + index * 0.12 })
      })
      // 温かい和音が下から支える（ファ・ラ・ド）
      ;[349.23, 440, 523.25].forEach((frequency) => {
        tone(fit(frequency), start + 0.12, 1.3, 0.028, { type: 'triangle', attack: 0.28, lowpass: 1600 })
      })
      end = start + 1.5
    } else if (genre === 'relationship') {
      // 鼓動のような柔らかい二拍
      tone(118, start, 0.16, 0.12, { glide: 82, glideTime: 0.14 })
      tone(108, start + 0.17, 0.2, 0.09, { glide: 76, glideTime: 0.18 })
      // 左右から二つの音が寄り添い、真ん中で一つの和音になる（ラ・ド♯・ミ・ラ）
      tone(fit(440), start + 0.2, 1.25, 0.045, { attack: 0.06, pan: -0.55, vibrato: 5.2 })
      tone(fit(659.25), start + 0.32, 1.13, 0.04, { attack: 0.06, pan: 0.55, vibrato: 5.6 })
      ;[440, 554.37, 659.25, 880].forEach((frequency, index) => {
        tone(fit(frequency), start + 0.5 + index * 0.02, 1.0, 0.032 - index * 0.004, { attack: 0.12, vibrato: 5.4 })
        tone(fit(frequency) * 2, start + 0.5, 0.6, 0.008, { attack: 0.1 })
      })
      bell(fit(1318.51), start + 0.56, 0.9, 0.022)
      end = start + 1.6
    } else {
      // 鶴の羽ばたき（風が二度、上へ抜ける）
      air(start, 0.24, 0.42, 500, 2400, { pan: -0.3 })
      air(start + 0.2, 0.26, 0.38, 650, 3200, { pan: 0.3 })
      // 舞い上がる笛の音（レから一オクターブ上のレへ）と、五度上の響き
      tone(fit(587.33), start + 0.15, 0.95, 0.06, { attack: 0.05, glide: fit(1174.66), glideTime: 0.45, vibrato: 6, lowpass: 3500 })
      tone(fit(880), start + 0.25, 0.8, 0.022, { attack: 0.08, glide: fit(1760), glideTime: 0.4, vibrato: 6, lowpass: 4200 })
      // 星のきらめき
      ;[[1318.51, 0.55, -0.5], [1975.53, 0.66, 0.4], [2637.02, 0.76, -0.2], [2349.32, 0.88, 0.55], [3135.96, 1.0, -0.4]].forEach(([frequency, offset, side]) => {
        bell(fit(frequency), start + offset, 0.32, 0.03, { pan: side })
      })
      end = start + 1.5
    }

    const cleanupAt = (end - context.currentTime + 0.3) * 1000
    window.setTimeout(() => nodes.forEach((node) => { try { node.disconnect() } catch { /* 停止済み */ } }), Math.max(400, cleanupAt))
    return true
  }

  // ORBIT-SOUND-END

  function playOrbitRotate(options = {}) {
    // 自動回転など、操作の直後でない呼び出しでは新しく AudioContext を作らない
    if (options.passive && !audioContext) return false
    const context = ensureAudio()
    if (!context || !masterGain || context.state === 'closed' || document.hidden) return false
    return orbitRotateGraph(context, masterGain, { ...options, tune })
  }

  function playOrbitTick(options = {}) {
    const context = ensureAudio()
    if (!context || !masterGain || context.state !== 'running' || document.hidden) return false
    return orbitTickGraph(context, masterGain, { ...options, tune })
  }

  // 学びの庭を開いたときの、資産が回りながら広がる演出の音（泡が「ポコポコポコ…」とはじけ、一つごとに音が上がる。約 1 秒、着地の音はなし）。
  // 音は音声ファイル（tools/video-site-audio/render_orbit_intro.py で作る）。ファイルの 0 秒が演出の始まりにあたり、
  // startedAt（performance.now() の値）からの遅れの分だけ先から鳴らして、演出とずれないようにする。
  // ファイルは preloadOrbitIntro で先に読みこんでおく（音声の経路は作らないので、操作の前でもよい）。
  const ORBIT_INTRO_LEVEL = 0.38   // ファイル（-18 LUFS）を、資産を選ぶ音よりひかえめな大きさにする
  const orbitIntroFiles = new Map()

  function preloadOrbitIntro(src) {
    if (!src || orbitIntroFiles.has(src)) return
    orbitIntroFiles.set(src, fetch(src).then((response) => (response.ok ? response.arrayBuffer() : null)).catch(() => null))
  }

  function decodeAudio(context, bytes) {
    // Safari の古い版は Promise を返さないので、呼び返しの形で使う
    return new Promise((resolve) => {
      try {
        const result = context.decodeAudioData(bytes.slice(0), resolve, () => resolve(null))
        result?.catch?.(() => resolve(null))
      } catch {
        resolve(null)
      }
    })
  }

  // ページに触れる前は、ブラウザが音を許していないことがある（iPhone など）。そのときは少しだけ待ち、
  // 間に合わなければ鳴らさない（あとで触れたときに、遅れて鳴りださないようにする）。
  // 戻り値の stop() で止められる。音を出せないときは null。
  function playOrbitIntro(options = {}) {
    if (document.hidden || !options.src) return null
    preloadOrbitIntro(options.src)
    const created = !audioContext
    const context = ensureAudio()
    if (!context || !masterGain || context.state === 'closed') return null
    const startedAt = Number.isFinite(Number(options.startedAt)) ? Number(options.startedAt) : performance.now()
    let cancelled = false
    let started = false
    let waiting = 0
    let source = null
    let gain = null

    const begin = async () => {
      if (cancelled || started || context.state !== 'running' || document.hidden) return
      started = true
      window.clearTimeout(waiting)
      context.removeEventListener?.('statechange', begin)
      const bytes = await orbitIntroFiles.get(options.src)
      const buffer = bytes && !cancelled ? await decodeAudio(context, bytes) : null
      if (!buffer || cancelled || context.state !== 'running') return
      // 演出が始まってからの時間。終わりかけなら鳴らさない
      const offset = Math.max(0, (performance.now() - startedAt) / 1000 + 0.01)
      if (offset > buffer.duration - 0.5) return
      source = context.createBufferSource()
      source.buffer = buffer
      // ド から上がる音なので、BGM に合わせて全体の高さを少しだけずらす（速さの変わり方は 1 割まで）
      const rate = tune(523.25) / 523.25
      source.playbackRate.value = rate
      gain = context.createGain()
      const level = ORBIT_INTRO_LEVEL * Math.max(0, Math.min(1.5, options.level ?? 1))
      const at = context.currentTime + 0.01
      // 途中から鳴らすときは、音の途中で「プツッ」といわないよう、ごく短く立ち上げる
      gain.gain.setValueAtTime(offset > 0.03 ? 0 : level, at)
      if (offset > 0.03) gain.gain.linearRampToValueAtTime(level, at + 0.02)
      source.connect(gain)
      gain.connect(masterGain)
      source.onended = () => { try { source.disconnect(); gain.disconnect() } catch { /* 停止済み */ } }
      source.start(at, offset * rate)
    }

    if (context.state === 'running') begin()
    else {
      context.addEventListener?.('statechange', begin)
      waiting = window.setTimeout(() => {
        context.removeEventListener?.('statechange', begin)
        if (started || context.state === 'running') return
        cancelled = true
        // このために作った音声経路が動かないままなら片づける（操作の前に経路を作らない、という約束を守る）
        if (created && audioContext === context) {
          audioContext = null
          masterGain = null
          context.close().catch(() => {})
        }
      }, 600)
    }
    return {
      stop() {
        cancelled = true
        window.clearTimeout(waiting)
        context.removeEventListener?.('statechange', begin)
        if (!source || !gain) return
        const now = context.currentTime
        try {
          gain.gain.cancelScheduledValues(now)
          gain.gain.setValueAtTime(gain.gain.value, now)
          gain.gain.linearRampToValueAtTime(0, now + 0.08)
          source.stop(now + 0.1)
        } catch { /* 停止済み */ }
      },
    }
  }

  // 資産を決定したとき（動画の画面へ進むとき）の専用音
  function playOrbitDecide(options = {}) {
    const context = ensureAudio()
    if (!context || !masterGain || context.state === 'closed' || document.hidden) return false
    return orbitDecideGraph(context, masterGain, { ...options, tune })
  }

  // ---- 効果音のファイルから区間を切りだして鳴らす（シーン6の回想の絵本で、オープニングの「本がひらく・ページをめくる・光る」音を使う） ----
  // ファイルは preloadSprite で先に読みこむ（音声の経路は作らないので、操作の前でもよい）。
  // 読みこみや変換が遅れたときは、遅れた分だけ先から鳴らして、絵とずれないようにする（lateLimit 秒より遅れたら鳴らさない）。
  const spriteFiles = new Map()
  const spriteBuffers = new WeakMap()

  function preloadSprite(src) {
    if (!src || spriteFiles.has(src)) return
    spriteFiles.set(src, fetch(src).then((response) => (response.ok ? response.arrayBuffer() : null)).catch(() => null))
  }

  function spriteBuffer(context, src) {
    preloadSprite(src)
    let buffers = spriteBuffers.get(context)
    if (!buffers) {
      buffers = new Map()
      spriteBuffers.set(context, buffers)
    }
    if (!buffers.has(src)) buffers.set(src, spriteFiles.get(src).then((bytes) => (bytes ? decodeAudio(context, bytes) : null)))
    return buffers.get(src)
  }

  // 鳴らす前に、ファイルを音声へ変換しておく（最初の音が、変換を待つあいだに欠けたり、遅れすぎて鳴らなかったりしないように）。
  // 音を消す設定のときは、ファイルを読みこむだけ
  function prepareSprite(src) {
    preloadSprite(src)
    const context = ensureAudio()
    if (context && context.state !== 'closed') spriteBuffer(context, src)
  }

  // head：区間の始まり（秒）、length：長さ（秒）、options.level：大きさ（masterGain に対する倍率。既定 1）
  // 戻り値：止めるための手がかり（stop(フェード秒)）。鳴らせないときは null
  function playSprite(src, head, length, options = {}) {
    if (!src || document.hidden) return null
    const context = ensureAudio()
    if (!context || !masterGain || context.state === 'closed') return null
    const requestedAt = performance.now()
    const lateLimit = Number.isFinite(options.lateLimit) ? options.lateLimit : 0.35
    const level = Math.max(0, Math.min(2, Number(options.level ?? 1) || 0))
    let stopped = false
    let playing = null
    const handle = {
      // 途中で止める（画面を離れるときなど）。まだ鳴りはじめていなければ、鳴らさない
      stop(fade = 0.15) {
        if (stopped) return
        stopped = true
        if (!playing) return
        const { source, gain } = playing
        const now = context.currentTime
        const seconds = Math.max(0.02, Number(fade) || 0)
        try {
          if (gain.gain.cancelAndHoldAtTime) gain.gain.cancelAndHoldAtTime(now)
          else {
            const value = gain.gain.value
            gain.gain.cancelScheduledValues(now)
            gain.gain.setValueAtTime(value, now)
          }
          gain.gain.linearRampToValueAtTime(0, now + seconds)
          source.stop(now + seconds + 0.02)
        } catch { /* もう鳴り終わっている */ }
      },
    }
    spriteBuffer(context, src).then((buffer) => {
      if (stopped || !buffer || !masterGain || context.state !== 'running' || document.hidden) return
      const late = Math.max(0, (performance.now() - requestedAt) / 1000)
      if (late > lateLimit) return
      const offset = head + late
      const duration = Math.min(length - late, buffer.duration - offset)
      if (duration <= 0.08) return
      const source = context.createBufferSource()
      const gain = context.createGain()
      const at = context.currentTime + 0.005
      source.buffer = buffer
      // 途中から鳴らすときは「プツッ」といわないよう、ごく短く立ち上げる。終わりも短く消す
      gain.gain.setValueAtTime(late > 0.03 ? 0 : level, at)
      if (late > 0.03) gain.gain.linearRampToValueAtTime(level, at + 0.02)
      gain.gain.setValueAtTime(level, at + Math.max(0.03, duration - 0.06))
      gain.gain.linearRampToValueAtTime(0, at + duration)
      source.connect(gain)
      gain.connect(masterGain)
      source.onended = () => { try { source.disconnect(); gain.disconnect() } catch { /* 停止済み */ } }
      source.start(at, offset, duration + 0.02)
      playing = { source, gain }
    })
    return handle
  }

  // ---- セリフの声（AIアシスタント。ai-voice/ai-voice.js から呼ぶ）：声のファイルから 1 行ぶんを切りだして、頭から鳴らす ----
  // 効果音と同じく、音のオン・オフに従う。2026年12月：曲にうもれず聞こえるよう、0.8 から約2倍（+6dB）にした
  // （声のファイルは最大 -6dB 前後なので、2倍にしても音は割れない。オープニングの声の大きさは変えていない）。
  // 声は途中から鳴らさない（言葉の頭が欠けるため）。ファイルの読みこみ・変換を VOICE_WAIT_MS まで待ち、間に合わなければ、その行は声なしにする。
  // 2026年12月（案2）：iPhone などで、まだ画面に触れていないため音が許されていないときは、声なしにしない。
  // 最初に触れたとき（下の resumeOnGesture）に、いま出ているその行の声を頭から鳴らす（それまでは「声の途中」のまま。onEnd も呼ばない）。
  // 触れる前に次の行へ進んだり、案内を閉じたりして stop() されたら、鳴らさない。
  // 触れた操作（ボタンを押す など）が先に済んでから鳴らす（その操作で行が替わったら、古い行は鳴らさない）。
  // 待つのは 1 回だけ。触れたあとも音が出せなければ、声なしの行として終える。
  // options.waitForTap === false の行（準備ができるまでの「お待ちください」など）は、待たずに声なしにする（前と同じ）
  // options.onEnd：鳴りおえたとき・鳴らせなかったときに 1 回だけ呼ぶ（「次へ」を声が終わるまで待つため）。stop() で止めたときは呼ばない。
  //   引数の { played } は、声が実際に鳴ったか（読みこめない・間に合わないで声なしにしたときは false）
  // 戻り値：止めるための手がかり（stop(フェード秒)）。音を出せない（音を消す設定・ページが隠れている）ときは null（onEnd も呼ばない）
  const VOICE_GAIN = 1.6
  const VOICE_WAIT_MS = 1500
  // 鳴りおえの知らせ（onended）が来ないとき（iPhone で音が中断されたまま など）でも、声の長さ + この秒で終わったとみなす
  const VOICE_END_GRACE_MS = 1500

  function playVoice(src, head, length, options = {}) {
    if (!src || document.hidden) return null
    // 読み込み画面のあいだは、セリフの文字（typeText・decodeText）と同じく、画面が出てから鳴らす（声だけが先に聞こえないように）
    if (document.documentElement.classList.contains('meguru-content-waiting')) {
      const settings = soundSettings()
      if (!settings.enabled || settings.volume <= 0) return null
      let inner = null
      let cancelled = false
      const begin = () => {
        if (cancelled) return
        inner = playVoiceNow(src, head, length, options)
        if (!inner) options.onEnd?.({ played: false })
      }
      window.addEventListener('meguru:site-loader-hidden', begin, { once: true })
      return {
        stop(fade) {
          cancelled = true
          window.removeEventListener('meguru:site-loader-hidden', begin)
          inner?.stop(fade)
        },
      }
    }
    return playVoiceNow(src, head, length, options)
  }

  // 音が許されるのを待っている声（最初に触れたときに、頭から鳴らしなおす）
  const gestureVoiceWaiters = new Set()

  function playVoiceNow(src, head, length, options) {
    if (!src || document.hidden) return null
    let stopped = false
    let current = null
    let waiter = null
    const start = (waitForTap) => voiceAttempt(src, head, length, {
      onEnd: (result) => { if (!stopped) options.onEnd?.(result) },
      // 音がまだ許されていなかった：最初に触れたときに、頭からもう一度
      onLocked: waitForTap ? () => {
        current = null
        waiter = () => {
          gestureVoiceWaiters.delete(waiter)
          waiter = null
          if (stopped) return
          current = start(false)
          // 音を消す設定にした・画面を隠した など、鳴らせなくなったときは、声なしの行として終える
          if (!current) options.onEnd?.({ played: false })
        }
        gestureVoiceWaiters.add(waiter)
      } : null,
    })
    current = start(options.waitForTap !== false)
    if (!current) return null
    return {
      // 途中で止める（次のセリフへ進んだとき・案内を閉じたとき）。まだ鳴りはじめていなければ、鳴らさない
      stop(fade = 0.12) {
        if (stopped) return
        stopped = true
        if (waiter) gestureVoiceWaiters.delete(waiter)
        waiter = null
        current?.stop(fade)
      },
    }
  }

  // 声を 1 回鳴らしてみる。options.onLocked：音が許されていないまま待ちきれなかったとき（onEnd の代わりに呼ぶ）
  function voiceAttempt(src, head, length, options) {
    if (!src || document.hidden) return null
    const created = !audioContext
    const context = ensureAudio()
    if (!context || context.state === 'closed') return null
    const requestedAt = performance.now()
    let done = false
    let playing = null
    let waiting = 0
    let fallback = 0
    let buffer = null

    const cleanup = () => {
      window.clearTimeout(waiting)
      window.clearTimeout(fallback)
      context.removeEventListener?.('statechange', begin)
    }
    // 鳴っている声を、fade 秒で消して止める（音が中断されて時計が止まっているときは、再開したところで止まる）
    const silence = (fade) => {
      if (!playing) return
      const { source, gain } = playing
      const now = context.currentTime
      const seconds = Math.max(0.02, Number(fade) || 0)
      try {
        gain.gain.cancelScheduledValues(now)
        gain.gain.setValueAtTime(gain.gain.value, now)
        gain.gain.linearRampToValueAtTime(0, now + seconds)
        source.stop(now + seconds + 0.02)
      } catch { /* もう鳴り終わっている */ }
    }
    const end = () => {
      if (done) return
      done = true
      cleanup()
      options.onEnd?.({ played: Boolean(playing) })
    }
    // 間に合わなかった：このために作った音声経路が動かないままなら片づける（操作の前に経路を作らない、という約束を守る）。
    // 音が許されていないだけ（読みこめなかったのではない）のときは、声なしにせず、最初に触れるのを待つ（onLocked）
    let failed = false
    const giveUp = () => {
      if (done || playing) return
      const locked = !failed && !document.hidden && context.state !== 'running' && typeof options.onLocked === 'function'
      if (created && audioContext === context && context.state !== 'running' && !routedContexts.has(context)) {
        audioContext = null
        masterGain = null
        context.close().catch(() => {})
      }
      if (locked) {
        done = true
        cleanup()
        options.onLocked()
        return
      }
      end()
    }
    function begin() {
      if (done || playing || !buffer || context.state !== 'running') return
      if (document.hidden || performance.now() - requestedAt > VOICE_WAIT_MS) {
        giveUp()
        return
      }
      const duration = Math.min(length, buffer.duration - head)
      if (!(duration > 0.05)) {
        giveUp()
        return
      }
      window.clearTimeout(waiting)
      context.removeEventListener?.('statechange', begin)
      const source = context.createBufferSource()
      const gain = context.createGain()
      const at = context.currentTime + 0.01
      source.buffer = buffer
      gain.gain.setValueAtTime(VOICE_GAIN, at)
      source.connect(gain)
      gain.connect(context.destination)
      source.onended = () => {
        try { source.disconnect(); gain.disconnect() } catch { /* 停止済み */ }
        end()
      }
      source.start(at, head, duration)
      playing = { source, gain }
      // 鳴りおえの知らせが来ないまま時間が過ぎたら（音が中断されたまま など）、終わったことにする。
      // あとで音が再開しても次のセリフに重ならないよう、この声は止めておく
      fallback = window.setTimeout(() => {
        silence(0.05)
        end()
      }, duration * 1000 + VOICE_END_GRACE_MS)
    }

    waiting = window.setTimeout(giveUp, VOICE_WAIT_MS)
    context.addEventListener?.('statechange', begin)
    spriteBuffer(context, src).then((decoded) => {
      buffer = decoded
      if (!decoded) {
        failed = true
        giveUp()
      } else begin()
    })

    return {
      // 途中で止める（次のセリフへ進んだとき・案内を閉じたとき）。まだ鳴りはじめていなければ、鳴らさない
      stop(fade = 0.12) {
        if (done) return
        done = true
        cleanup()
        silence(fade)
      },
    }
  }

  // ぶつかる・落ちる音（シーン6の回想）：低い「ドン」、スマートフォンでも聞こえる中ほどの響き、土や枝のざらっとした音。strength：0.1〜1.2
  function playImpact(strength = 1) {
    const context = ensureAudio()
    if (!context || !masterGain || context.state !== 'running' || document.hidden) return false
    const power = Math.max(0.1, Math.min(1.2, Number(strength) || 1))
    const now = context.currentTime + 0.005
    const parts = []
    const thump = (type, from, to, peak, decay) => {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.type = type
      oscillator.frequency.setValueAtTime(from, now)
      oscillator.frequency.exponentialRampToValueAtTime(to, now + decay * 0.9)
      gain.gain.setValueAtTime(0.0001, now)
      gain.gain.exponentialRampToValueAtTime(peak * power, now + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + decay)
      oscillator.connect(gain)
      gain.connect(masterGain)
      oscillator.start(now)
      oscillator.stop(now + decay + 0.04)
      parts.push(oscillator, gain)
      return oscillator
    }
    thump('sine', 94, 40, 0.24, 0.44)
    thump('triangle', 210, 105, 0.075, 0.22)
    const length = Math.floor(context.sampleRate * 0.26)
    const buffer = context.createBuffer(1, length, context.sampleRate)
    const data = buffer.getChannelData(0)
    for (let index = 0; index < length; index += 1) data[index] = (Math.random() * 2 - 1) * (1 - index / length) ** 2.2
    const noise = context.createBufferSource()
    const band = context.createBiquadFilter()
    const noiseGain = context.createGain()
    noise.buffer = buffer
    band.type = 'bandpass'
    band.frequency.value = 620
    band.Q.value = 0.7
    noiseGain.gain.value = 0.1 * power
    noise.connect(band)
    band.connect(noiseGain)
    noiseGain.connect(masterGain)
    noise.start(now)
    parts.push(noise, band, noiseGain)
    noise.onended = () => window.setTimeout(() => parts.forEach((node) => { try { node.disconnect() } catch { /* 切りはなし済み */ } }), 400)
    return true
  }

  function playBookOpen() {
    // 紙を擦るような帯域ノイズを、開き始めとめくり終わりの二段階で鳴らす。
    const context = ensureAudio()
    if (!context || !masterGain) return false
    const length = Math.floor(context.sampleRate * 0.58)
    const buffer = context.createBuffer(1, length, context.sampleRate)
    const data = buffer.getChannelData(0)
    let previous = 0
    for (let index = 0; index < length; index += 1) {
      const noise = Math.random() * 2 - 1
      previous = previous * 0.28 + noise * 0.72
      data[index] = previous
    }
    const source = context.createBufferSource()
    const highpass = context.createBiquadFilter()
    const bandpass = context.createBiquadFilter()
    const gain = context.createGain()
    const now = context.currentTime
    source.buffer = buffer
    highpass.type = 'highpass'
    highpass.frequency.value = 420
    bandpass.type = 'bandpass'
    bandpass.frequency.setValueAtTime(1250, now)
    bandpass.frequency.exponentialRampToValueAtTime(2800, now + 0.2)
    bandpass.frequency.exponentialRampToValueAtTime(900, now + 0.58)
    bandpass.Q.value = 0.58
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.104, now + 0.035)
    gain.gain.exponentialRampToValueAtTime(0.028, now + 0.19)
    gain.gain.exponentialRampToValueAtTime(0.088, now + 0.32)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.58)
    source.connect(highpass)
    highpass.connect(bandpass)
    bandpass.connect(gain)
    gain.connect(masterGain)
    source.onended = () => {
      source.disconnect()
      highpass.disconnect()
      bandpass.disconnect()
      gain.disconnect()
    }
    source.start(now)
    source.stop(now + 0.6)
    return true
  }

  // 本がふわりと浮かび上がる音：やわらかな風のうねり、低い和音のふくらみ、上へのぼっていく鈴の音。
  function playBookRise() {
    const context = ensureAudio()
    if (!context || !masterGain) return false
    const now = context.currentTime
    const length = Math.floor(context.sampleRate * 1.8)
    const buffer = context.createBuffer(1, length, context.sampleRate)
    const data = buffer.getChannelData(0)
    let previous = 0
    for (let index = 0; index < length; index += 1) {
      previous = previous * 0.6 + (Math.random() * 2 - 1) * 0.4
      data[index] = previous
    }
    const air = context.createBufferSource()
    const band = context.createBiquadFilter()
    const airGain = context.createGain()
    air.buffer = buffer
    band.type = 'bandpass'
    band.Q.value = 0.9
    band.frequency.setValueAtTime(380, now)
    band.frequency.exponentialRampToValueAtTime(2600, now + 1.3)
    airGain.gain.setValueAtTime(0.0001, now)
    airGain.gain.exponentialRampToValueAtTime(0.07, now + 0.55)
    airGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.75)
    air.connect(band)
    band.connect(airGain)
    airGain.connect(masterGain)
    air.onended = () => { air.disconnect(); band.disconnect(); airGain.disconnect() }
    air.start(now)
    air.stop(now + 1.8)
    // ゆっくりふくらむ和音（G3・D4・G4）
    for (const [frequency, volume] of [[196, 0.05], [293.66, 0.04], [392, 0.03]]) {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.setValueAtTime(tune(frequency), now)
      oscillator.frequency.linearRampToValueAtTime(tune(frequency) * 1.012, now + 2)
      gain.gain.setValueAtTime(0.0001, now)
      gain.gain.exponentialRampToValueAtTime(volume, now + 0.7)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.2)
      oscillator.connect(gain)
      gain.connect(masterGain)
      oscillator.start(now)
      oscillator.stop(now + 2.25)
    }
    // 上へのぼる鈴（G4 → C5 → E5 → G5 → C6 → E6）と、浮かびきったところのきらめき
    ;[392, 523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((frequency, index) => {
      tone(frequency, 0.9, 0.05 - index * 0.004, 'triangle', 0.18 + index * 0.12)
      tone(frequency * 2, 0.5, 0.012, 'sine', 0.2 + index * 0.12)
    })
    tone(2093, 1.1, 0.026, 'sine', 1.02)
    tone(2637, 1.2, 0.02, 'sine', 1.1)
    return true
  }

  function haltSandstorm() {
    const current = sandstorm
    sandstorm = null
    if (!current || !audioContext) return
    const now = audioContext.currentTime
    current.gain.gain.cancelScheduledValues(now)
    current.gain.gain.setValueAtTime(Math.max(0.0001, current.gain.gain.value), now)
    current.gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07)
    try {
      current.source.stop(now + 0.08)
    } catch {
      // すでに停止している場合は、接続の後始末だけをonendedに任せる。
    }
  }

  function startSandstorm() {
    sandstormWanted = true
    const settings = soundSettings()
    // 初回操作前や音声OFFのときは、新しいAudioContextを作らない。
    if (!settings.enabled || settings.volume <= 0 || !audioContext || !masterGain || document.hidden) return false
    haltSandstorm()

    const context = audioContext
    if (context.state === 'suspended') context.resume().catch(() => {})
    const length = Math.floor(context.sampleRate * 1.6)
    const buffer = context.createBuffer(1, length, context.sampleRate)
    const data = buffer.getChannelData(0)
    for (let index = 0; index < length; index += 1) {
      data[index] = (Math.random() * 2 - 1) * 0.72
    }

    const source = context.createBufferSource()
    const highpass = context.createBiquadFilter()
    const lowpass = context.createBiquadFilter()
    const gain = context.createGain()
    const now = context.currentTime
    source.buffer = buffer
    source.loop = true
    highpass.type = 'highpass'
    highpass.frequency.value = 720
    lowpass.type = 'lowpass'
    lowpass.frequency.value = 7600
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.052, now + 0.045)
    source.connect(highpass)
    highpass.connect(lowpass)
    lowpass.connect(gain)
    gain.connect(masterGain)
    source.onended = () => {
      source.disconnect()
      highpass.disconnect()
      lowpass.disconnect()
      gain.disconnect()
    }
    sandstorm = { source, gain }
    source.start(now)
    return true
  }

  function stopSandstorm() {
    sandstormWanted = false
    haltSandstorm()
  }

  // ドラゴンが光になって本へ変わる音（シーン4）。
  // 光が集まる風の音とのぼっていく鈴（〜1.4秒）、本が現れる瞬間（1.5秒）の低い響きと明るい和音、余韻のきらめき。
  function playMorph() {
    const context = ensureAudio()
    if (!context || !masterGain) return false
    const now = context.currentTime
    const length = Math.floor(context.sampleRate * 1.7)
    const buffer = context.createBuffer(1, length, context.sampleRate)
    const data = buffer.getChannelData(0)
    let previous = 0
    for (let index = 0; index < length; index += 1) {
      previous = previous * 0.55 + (Math.random() * 2 - 1) * 0.45
      data[index] = previous
    }
    const air = context.createBufferSource()
    const band = context.createBiquadFilter()
    const airGain = context.createGain()
    air.buffer = buffer
    band.type = 'bandpass'
    band.Q.value = 1.1
    band.frequency.setValueAtTime(320, now)
    band.frequency.exponentialRampToValueAtTime(3400, now + 1.45)
    airGain.gain.setValueAtTime(0.0001, now)
    airGain.gain.exponentialRampToValueAtTime(0.06, now + 1.3)
    airGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.62)
    air.connect(band)
    band.connect(airGain)
    airGain.connect(masterGain)
    air.onended = () => { air.disconnect(); band.disconnect(); airGain.disconnect() }
    air.start(now)
    air.stop(now + 1.7)
    // 集まっていく鈴（E5 から上へ）
    ;[659.25, 783.99, 987.77, 1174.66, 1318.51, 1567.98, 1975.53].forEach((frequency, index) => {
      tone(frequency, 0.7, 0.042 - index * 0.003, 'triangle', 0.12 + index * 0.17, 7)
    })
    // 本が現れる瞬間：やわらかい低い響き
    const low = context.createOscillator()
    const lowGain = context.createGain()
    low.type = 'sine'
    low.frequency.setValueAtTime(130, now + 1.5)
    low.frequency.exponentialRampToValueAtTime(70, now + 2.3)
    lowGain.gain.setValueAtTime(0.0001, now + 1.5)
    lowGain.gain.exponentialRampToValueAtTime(0.1, now + 1.52)
    lowGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4)
    low.connect(lowGain)
    lowGain.connect(masterGain)
    low.onended = () => { low.disconnect(); lowGain.disconnect() }
    low.start(now + 1.5)
    low.stop(now + 2.45)
    // 明るい和音（E5・G#5・B5・E6）と、上に重なる澄んだ倍音
    ;[659.25, 830.61, 987.77, 1318.51].forEach((frequency, index) => {
      tone(frequency, 1.7, 0.048, 'sine', 1.5 + index * 0.025, 4)
      tone(frequency * 2, 0.9, 0.012, 'triangle', 1.5 + index * 0.025, 4)
    })
    // 余韻のきらめき
    ;[2637.02, 2349.32, 1975.53, 1567.98].forEach((frequency, index) => {
      tone(frequency, 0.5, 0.018, 'sine', 1.68 + index * 0.09, 7)
    })
    return true
  }

  // 虹色の卵を受け取るときの、豪華な獲得音。
  // ① 画面が白く満ちていく間：光の粒がふくらむ空気の音と、下から駆けあがるハープのような音階
  // ② 白の中から絵が現れる瞬間（revealAt 秒）：深い低音の響き、大きく広がる和音、合唱のような和音の持続
  // ③ そのあと：降りそそぐ高いきらめきと、最後に上へ昇る小さな鈴
  function playEggReceive(revealAt = 1) {
    const context = ensureAudio()
    if (!context || !masterGain) return false
    const now = context.currentTime + 0.02
    const reveal = now + Math.max(0.3, revealAt)
    // 響きを広げるための、薄い反響（遅延のくり返し）
    const bus = context.createGain()
    bus.gain.value = 1
    const delay = context.createDelay(1)
    delay.delayTime.value = 0.23
    const feedback = context.createGain()
    feedback.gain.value = 0.34
    const damp = context.createBiquadFilter()
    damp.type = 'lowpass'
    damp.frequency.value = 3200
    const wet = context.createGain()
    wet.gain.value = 0.28
    bus.connect(masterGain)
    bus.connect(delay)
    delay.connect(damp)
    damp.connect(feedback)
    feedback.connect(delay)
    damp.connect(wet)
    wet.connect(masterGain)
    const nodes = [bus, delay, feedback, damp, wet]

    const voice = (frequency, at, duration, volume, type = 'sine', attack = 0.01, detune = 0) => {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.type = type
      oscillator.frequency.setValueAtTime(frequency, at)
      if (detune) oscillator.detune.setValueAtTime(detune, at)
      gain.gain.setValueAtTime(0.0001, at)
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), at + attack)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + duration)
      oscillator.connect(gain)
      gain.connect(bus)
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect() }
      oscillator.start(at)
      oscillator.stop(at + duration + 0.05)
    }
    const bell = (note, at, duration, volume) => {
      const frequency = tune(note)
      voice(frequency, at, duration, volume, 'sine', 0.006)
      voice(frequency * 2.01, at, duration * 0.5, volume * 0.22, 'triangle', 0.004)
      voice(frequency * 3.02, at, duration * 0.28, volume * 0.08, 'sine', 0.003)
    }
    const noise = (at, duration, from, to, volume, type = 'bandpass', q = 0.9, attackPart = 0.7) => {
      const length = Math.floor(context.sampleRate * (duration + 0.05))
      const buffer = context.createBuffer(1, length, context.sampleRate)
      const data = buffer.getChannelData(0)
      for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1
      const source = context.createBufferSource()
      const filter = context.createBiquadFilter()
      const gain = context.createGain()
      source.buffer = buffer
      filter.type = type
      filter.Q.value = q
      filter.frequency.setValueAtTime(from, at)
      filter.frequency.exponentialRampToValueAtTime(to, at + duration * 0.9)
      gain.gain.setValueAtTime(0.0001, at)
      gain.gain.exponentialRampToValueAtTime(volume, at + duration * attackPart)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + duration)
      source.connect(filter)
      filter.connect(gain)
      gain.connect(bus)
      source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect() }
      source.start(at)
      source.stop(at + duration + 0.05)
    }
    // 合唱のような、ゆっくり立ち上がって長く残る和音（少しずらした二つの音を重ね、高い音を削る）
    const choir = (note, at, duration, volume) => {
      const frequency = tune(note)
      ;[-7, 7].forEach((cents) => {
        const oscillator = context.createOscillator()
        const filter = context.createBiquadFilter()
        const gain = context.createGain()
        oscillator.type = 'sawtooth'
        oscillator.frequency.setValueAtTime(frequency, at)
        oscillator.detune.setValueAtTime(cents, at)
        filter.type = 'lowpass'
        filter.frequency.setValueAtTime(900, at)
        filter.frequency.linearRampToValueAtTime(2200, at + 0.6)
        filter.Q.value = 0.6
        gain.gain.setValueAtTime(0.0001, at)
        gain.gain.linearRampToValueAtTime(volume, at + 0.45)
        gain.gain.setValueAtTime(volume, at + duration * 0.45)
        gain.gain.exponentialRampToValueAtTime(0.0001, at + duration)
        oscillator.connect(filter)
        filter.connect(gain)
        gain.connect(bus)
        oscillator.onended = () => { oscillator.disconnect(); filter.disconnect(); gain.disconnect() }
        oscillator.start(at)
        oscillator.stop(at + duration + 0.05)
      })
    }

    // ① 白く満ちていく：空気がふくらみ、ハープのような音階が下から駆けあがる
    const swell = reveal - now
    noise(now, swell + 0.15, 380, 7200, 0.07, 'bandpass', 0.8, 0.92)
    voice(tune(2093), now, swell + 0.2, 0.012, 'sine', swell * 0.9)
    voice(tune(2093), now, swell + 0.2, 0.012, 'sine', swell * 0.9, 6.6)
    const harp = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760, 2093]
    harp.forEach((frequency, index) => {
      const at = now + Math.pow(index / harp.length, 1.15) * swell * 0.92
      voice(tune(frequency), at, 0.9, 0.028 + index * 0.0012, 'triangle', 0.004)
    })

    // ② 絵が現れる瞬間：深い低音、大きく広がる和音、合唱のような持続音
    const boom = context.createOscillator()
    const boomGain = context.createGain()
    boom.type = 'sine'
    boom.frequency.setValueAtTime(118, reveal)
    boom.frequency.exponentialRampToValueAtTime(52, reveal + 1.1)
    boomGain.gain.setValueAtTime(0.0001, reveal)
    boomGain.gain.exponentialRampToValueAtTime(0.17, reveal + 0.02)
    boomGain.gain.exponentialRampToValueAtTime(0.0001, reveal + 1.4)
    boom.connect(boomGain)
    boomGain.connect(masterGain)
    boom.onended = () => { boom.disconnect(); boomGain.disconnect() }
    boom.start(reveal)
    boom.stop(reveal + 1.45)
    noise(reveal, 0.9, 5200, 9000, 0.05, 'highpass', 0.7, 0.08)
    noise(reveal, 0.5, 900, 300, 0.045, 'lowpass', 0.7, 0.05)
    // ド・ソ・ド・ミ・ソ・レ・ミ・ソ・ド（明るく開いた長調の和音）
    const chord = [130.81, 196, 261.63, 329.63, 392, 587.33, 659.25, 783.99, 1046.5]
    chord.forEach((frequency, index) => {
      bell(frequency, reveal + index * 0.018, 3.4 - index * 0.12, index < 2 ? 0.05 : 0.04)
    })
    ;[261.63, 329.63, 392, 523.25].forEach((frequency) => choir(frequency, reveal + 0.05, 4.2, 0.014))
    choir(130.81, reveal + 0.05, 4.2, 0.012)

    // ③ 降りそそぐきらめきと、最後に昇る小さな鈴
    const sparkle = [4186.01, 3520, 3135.96, 2793.83, 3951.07, 2637.02, 3520, 2349.32, 3135.96, 2093, 2637.02, 1760, 2349.32, 2093]
    sparkle.forEach((frequency, index) => {
      bell(frequency, reveal + 0.22 + index * 0.15 + Math.random() * 0.05, 0.6, 0.016 - index * 0.0006)
    })
    ;[1046.5, 1318.51, 1567.98, 2093].forEach((frequency, index) => {
      bell(frequency, reveal + 2.3 + index * 0.11, 1.4, 0.026 - index * 0.003)
    })

    window.setTimeout(() => nodes.forEach((node) => { try { node.disconnect() } catch { /* すでに外れている */ } }), (revealAt + 7) * 1000)
    return true
  }

  // iPhone の Safari では audio 要素の volume を変えられない（常に最大のまま）。
  // そのため iPhone では、BGM を Web Audio のゲインに通し、フェードイン・フェードアウトをゲインで行う。
  // つなぎ替えは鳴らし始める前に済ませておく（鳴っている途中でつなぎ替えると、うまく小さくならないことがある）。
  // iPhone での BGM の大きさそのもの（最大）は、これまでと変えない。
  // iOS 15 以降は、変えた直後だけ変わったように読めて、すぐ元に戻ることがある。
  // 読み返しだけでは見分けられないので、iPhone・iPad かどうかでも判定する。
  const appleTouchDevice = (() => {
    try {
      const agent = navigator.userAgent || ''
      return /iPad|iPhone|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1)
    } catch {
      return false
    }
  })()
  let mediaVolumeLocked = appleTouchDevice || (() => {
    try {
      const probe = document.createElement('audio')
      probe.volume = 0.5
      // 少しあとにも確かめ、元に戻っていれば、これから鳴らす曲はゲインに通す
      window.setTimeout(() => { if (Math.abs(probe.volume - 0.5) > 0.01) mediaVolumeLocked = true }, 0)
      return Math.abs(probe.volume - 0.5) > 0.01
    } catch {
      return false
    }
  })()
  const bgmGainRoutes = new WeakMap()
  // 曲をつないだ音声経路（閉じると、その曲がもう鳴らせなくなるので、声が間に合わなかったときにも閉じない）
  const routedContexts = new WeakSet()
  // フェードアウト中の曲：要素 → { done: 消えきったら解決する Promise, finish: すぐに止める }
  const fadingOut = new Map()
  // 前の曲が消えきるまで、次の曲を無音のまま待たせるための Promise
  let bgmHold = null
  // いまユーザー操作（タップ・クリック・キー入力）の最中か（下の resumeOnGesture で立て、その操作が終われば下ろす）
  let gestureActive = false

  // 曲を Web Audio につないでよいか。つなぐのはユーザー操作の中だけ
  // （操作前に作った音声の経路は、iPhone では止まったままになり、曲が聞こえなくなることがあるため）
  function canRouteBgmNow() {
    return gestureActive || Boolean(audioContext && audioContext.state === 'running') || Boolean(window.MeguruSoundPage?.unlocked()) // 音の置き場（docs/sound-shell.md）が、許された経路を手わたす
  }

  function bgmGainFor(element, initialLevel) {
    if (bgmGainRoutes.has(element)) return bgmGainRoutes.get(element)
    const context = ensureAudio()
    if (!context || context.state === 'closed') return null
    try {
      const source = context.createMediaElementSource(element)
      const gain = context.createGain()
      gain.gain.value = initialLevel
      source.connect(gain)
      gain.connect(context.destination)
      bgmGainRoutes.set(element, gain)
      routedContexts.add(context)
      return gain
    } catch {
      return null
    }
  }

  function bgmTargetVolume() {
    const settings = soundSettings()
    return Math.min(1, settings.volume * BGM_LEVEL * bgmIntensity)
  }

  // BGM の大きさを、目標の大きさに対する割合（0〜1）で決める。
  // ゲインに通した曲（iPhone）はゲインで、それ以外は音量で変える。
  function setBgmLevel(element, targetVolume, fraction) {
    const gain = bgmGainRoutes.get(element)
    if (gain) gain.gain.value = fraction
    else element.volume = Math.max(0, Math.min(1, targetVolume * fraction))
  }

  // 鳴っているBGMを、指定した時間をかけて徐々に小さくしてから止める。消えきったら解決する Promise を返す。
  // 途中で次の曲に切り替わっても、この曲はそのまま小さくなって消え、次の曲はそのあとで始まる（重ねない）。
  // 画面の描画が止まっても最後まで小さくできるよう、時間で進める。
  function fadeOutElement(element, duration) {
    if (fadingOut.has(element)) return fadingOut.get(element).done
    const gain = bgmGainRoutes.get(element) || (mediaVolumeLocked && canRouteBgmNow() ? bgmGainFor(element, 1) : null)
    const startLevel = gain ? gain.gain.value : element.volume
    const startedAt = performance.now()
    let timer = 0
    let resolveDone = () => {}
    const done = new Promise((resolve) => { resolveDone = resolve })
    const finish = () => {
      if (!fadingOut.has(element)) return
      window.clearTimeout(timer)
      element.pause()
      if (gain) gain.gain.value = 0
      else element.volume = startLevel
      fadingOut.delete(element)
      resolveDone()
    }
    const step = () => {
      const progress = Math.min(1, (performance.now() - startedAt) / duration)
      // 耳に自然に聞こえるよう、終わりに向かってなめらかに小さくする
      const level = startLevel * (1 - progress) * (1 - progress)
      if (gain) gain.gain.value = level
      else element.volume = level
      if (progress < 1 && !element.paused) {
        timer = window.setTimeout(step, 30)
        return
      }
      finish()
    }
    fadingOut.set(element, { done, finish })
    step()
    return done
  }

  function registerBgm(source, replace = false) {
    let previousFade = null
    if (bgmElement) {
      if (!replace) return
      // フェードアウト中の曲は、そのまま消えていくのに任せ、消えきってから次の曲を始める
      if (fadingOut.has(bgmElement)) previousFade = fadingOut.get(bgmElement).done
      else stopBgm(0)
      bgmElement = null
      bgmStarting = false
    }
    window.cancelAnimationFrame(bgmFadeFrame)
    bgmFadeFrame = 0
    bgmIntensity = 1
    bgmStopped = false
    const element = new Audio(source)
    element.loop = true
    element.preload = 'auto'
    window.meguruSoundKey?.follow(element)
    bgmElement = element
    bgmHold = previousFade
    if (previousFade) {
      previousFade.then(() => {
        if (bgmHold !== previousFade) return
        bgmHold = null
        if (element !== bgmElement || bgmStopped || !bgmWanted || document.hidden) return
        if (element.paused) {
          playBgm()
          return
        }
        // 前の曲が消えるまで無音で鳴らして待っていたので、曲の頭に戻してから大きくする
        try { element.currentTime = 0 } catch { /* 戻せなくても、そのまま大きくする */ }
        fadeBgmIn(element)
      })
    }
    // 許可された環境では、ユーザー操作を待たずにBGMを開始する。
    // 前の曲が消えていく途中でも、タップの中で再生を始めておく（iPhone で再生の許可を得るため）。音は無音のまま。
    bgmWanted = true
    playBgm()
  }

  function setBgmIntensity(intensity) {
    bgmIntensity = Math.max(1, Math.min(2.2, Number(intensity) || 1))
    if (!bgmElement || bgmStopped || bgmHold) return
    const settings = soundSettings()
    if (!settings.enabled || settings.volume <= 0) return
    // ゲインに通した曲（iPhone）は、もともと最大の大きさで鳴っているので変えない
    if (bgmGainRoutes.has(bgmElement)) return
    bgmElement.volume = bgmTargetVolume()
  }

  function fadeBgmIn(element) {
    window.cancelAnimationFrame(bgmFadeFrame)
    let startedAt = performance.now()
    const fade = (now) => {
      if (element !== bgmElement || bgmStopped || !bgmWanted || element.paused) {
        bgmFadeFrame = 0
        return
      }
      // ゲインに通した曲は、音声の経路が動き出すまで無音で待ってから大きくする（動き出した瞬間にいきなり大きく鳴らさない）
      if (bgmGainRoutes.has(element) && audioContext && audioContext.state !== 'running') {
        setBgmLevel(element, bgmTargetVolume(), 0)
        startedAt = now
        bgmFadeFrame = window.requestAnimationFrame(fade)
        return
      }
      const progress = Math.min(1, (now - startedAt) / BGM_FADE_IN_MS)
      const eased = progress * progress * (3 - 2 * progress)
      // 大きくしている途中で強さ（setBgmIntensity）が変わっても、いまの強さに向けて大きくする
      setBgmLevel(element, bgmTargetVolume(), eased)
      if (progress < 1) {
        bgmFadeFrame = window.requestAnimationFrame(fade)
      } else {
        bgmFadeFrame = 0
        setBgmLevel(element, bgmTargetVolume(), 1)
      }
    }
    bgmFadeFrame = window.requestAnimationFrame(fade)
  }

  // ロード画面のあいだは、曲を始めずに待つ。音の入口（「画面にふれて、はじめる」）が出たときは、ふれた操作の中で始める
  // （iPhone は、その操作の中で音声の経路につなぎ、鳴らしはじめないと、音が出ない・小さくならない）
  let bgmAwaiting = false
  function awaitContentForBgm() {
    if (bgmAwaiting) return
    bgmAwaiting = true
    const start = () => {
      window.removeEventListener('meguru:site-entered', start)
      window.removeEventListener('meguru:site-loader-hidden', start)
      bgmAwaiting = false
      playBgm()
    }
    window.addEventListener('meguru:site-entered', start)
    window.addEventListener('meguru:site-loader-hidden', start)
  }

  function playBgm() {
    if (!bgmElement || bgmStopped || !bgmWanted || bgmStarting || !bgmElement.paused) return
    const settings = soundSettings()
    if (!settings.enabled || settings.volume <= 0) return
    const page = document.documentElement.classList
    if (page.contains('meguru-content-waiting') && !page.contains('meguru-entered')) {
      awaitContentForBgm()
      return
    }
    const element = bgmElement
    const targetVolume = bgmTargetVolume()
    window.cancelAnimationFrame(bgmFadeFrame)
    bgmFadeFrame = 0
    // iPhone では、鳴らし始める前にゲインへつないでおく（新しくつなぐのはユーザー操作の中だけ。iPhone はもともと操作の中でしか鳴らせない）
    if (mediaVolumeLocked && (bgmGainRoutes.has(element) || canRouteBgmNow())) bgmGainFor(element, 0)
    // つないだ曲は、音声の経路が止まっていれば動かす（画面に戻ったときや、着信などで中断されたあと）
    if (bgmGainRoutes.has(element)) ensureAudio()
    // 動画後やタブ復帰時も、いきなり設定音量へ戻さず同じ時間でフェードインする。
    setBgmLevel(element, targetVolume, 0)
    bgmStarting = true
    element.play().then(() => {
      // 鳴らし始めるのを待つあいだに止められた曲は、無音のまま止める（stopBgm を参照）
      if (element === bgmElement && bgmStopped && !fadingOut.has(element)) {
        element.pause()
        return
      }
      if (element !== bgmElement || bgmStopped || !bgmWanted) return
      // 前の曲がまだ消えていく途中なら、消えきるまで無音のまま待つ（registerBgm で大きくする）
      if (!bgmHold) fadeBgmIn(element)
      window.dispatchEvent(new Event('meguru:audio-ready'))
    }).catch(() => {
      if (!bgmHold) setBgmLevel(element, targetVolume, 1)
      window.dispatchEvent(new Event('meguru:audio-autoplay-blocked'))
    }).finally(() => {
      bgmStarting = false
    })
  }

  // BGM を止める。消えきったら（すぐ止めたときは、すぐに）解決する Promise を返す。
  function stopBgm(fadeDuration = 0) {
    window.cancelAnimationFrame(bgmFadeFrame)
    bgmFadeFrame = 0
    bgmStopped = true
    bgmWanted = false
    if (!bgmElement) return Promise.resolve()
    if (fadeDuration <= 0 || bgmElement.paused) {
      fadingOut.get(bgmElement)?.finish()
      bgmElement.pause()
      return Promise.resolve()
    }
    // 鳴らし始めるのを待っている曲は、まだ無音（大きさ0）なので、消えるのを待たずに止まったことにする
    // （いま一時停止すると再生の失敗として扱われるため、鳴り始めたところで止める）
    if (bgmStarting) return Promise.resolve()
    return fadeOutElement(bgmElement, fadeDuration)
  }

  function restartBgmFromStart() {
    if (!bgmElement) return false
    const settings = soundSettings()
    if (!settings.enabled || settings.volume <= 0) return false
    window.cancelAnimationFrame(bgmFadeFrame)
    bgmFadeFrame = 0
    bgmStopped = false
    bgmWanted = true
    // 消えていく途中なら、それを止めてから最初から鳴らし直す
    fadingOut.get(bgmElement)?.finish()
    try { bgmElement.currentTime = 0 } catch { /* メタデータの準備後も同じ曲を最初から再生する。 */ }
    playBgm()
    return true
  }

  function activateAudio() {
    const context = ensureAudio()
    if (bgmElement && !bgmStopped) {
      bgmWanted = true
      playBgm()
    }
    return context?.state === 'running'
  }

  function afterContentStart(run) {
    if (!document.documentElement.classList.contains('meguru-content-waiting')) return run()
    let cancelled = false
    let controller = null
    const start = () => { if (!cancelled) controller = run() }
    window.addEventListener('meguru:site-loader-hidden', start, { once: true })
    return {
      cancel: () => {
        cancelled = true
        window.removeEventListener('meguru:site-loader-hidden', start)
        controller?.cancel()
      },
    }
  }

  function typeText(element, text, options = {}) {
    if (document.documentElement.classList.contains('meguru-content-waiting')) {
      return afterContentStart(() => typeText(element, text, options))
    }
    const speed = options.speed ?? 34
    const characters = Array.from(text)
    let cancelled = false
    let timer = 0
    let index = 0

    const finish = (preserveLayout = false) => {
      if (cancelled) return
      cancelled = true
      window.clearTimeout(timer)
      // 通常の文字送りでは、完了時のDOM置換による再組版を防ぐ。
      if (!preserveLayout) element.textContent = text
      element.setAttribute('aria-label', text)
      element.setAttribute('aria-live', 'polite')
      options.onComplete?.()
    }

    const cancel = () => {
      cancelled = true
      window.clearTimeout(timer)
      element.setAttribute('aria-live', 'polite')
    }

    if (window.MeguruMotion.reduced()) {
      finish()
      return { cancel }
    }

    options.onStart?.()
    element.setAttribute('aria-label', text)
    element.setAttribute('aria-live', 'off')

    // 全文を不可視のまま先に配置し、最初から最終行と同じ幅・改行・高さを確保する。
    // 文字の追加によって本文が再配置されず、表示中に折り返し位置が動かない。
    const characterElements = []
    const fragment = document.createDocumentFragment()
    for (const character of characters) {
      if (character === '\n') {
        fragment.appendChild(document.createElement('br'))
        characterElements.push(null)
        continue
      }
      const span = document.createElement('span')
      span.textContent = character
      span.style.visibility = 'hidden'
      span.setAttribute('aria-hidden', 'true')
      fragment.appendChild(span)
      characterElements.push(span)
    }
    element.replaceChildren(fragment)

    const showNext = () => {
      if (cancelled) return
      const characterElement = characterElements[index]
      if (characterElement) characterElement.style.visibility = 'visible'
      index += 1
      if (index % 3 === 0) playTypeTick()
      if (index >= characters.length) {
        finish(true)
        return
      }
      timer = window.setTimeout(showNext, speed)
    }

    if (!characters.length) finish()
    else showNext()
    return { cancel }
  }

  function decodeText(element, text, options = {}) {
    if (document.documentElement.classList.contains('meguru-content-waiting')) {
      return afterContentStart(() => decodeText(element, text, options))
    }
    const characters = Array.from(text)
    const glyphs = Array.from('０１アイウエオカキクケコサシスセソタチツテトナニヌネノ＃＊＋＝＜＞')
    const frameCount = Math.max(14, Math.min(34, Math.ceil(characters.length * 1.2)))
    let cancelled = false
    let timer = 0
    let frame = 0

    const clearDecodingState = () => {
      element.classList.remove('is-decoding')
      delete element.dataset.decoding
    }
    const finish = () => {
      if (cancelled) return
      cancelled = true
      window.clearTimeout(timer)
      clearDecodingState()
      element.textContent = text
      element.setAttribute('aria-label', text)
      element.setAttribute('aria-live', 'polite')
      options.onComplete?.()
    }
    const cancel = () => {
      cancelled = true
      window.clearTimeout(timer)
      clearDecodingState()
      element.setAttribute('aria-live', 'polite')
    }

    if (window.MeguruMotion.reduced()) {
      finish()
      return { cancel }
    }

    options.onStart?.()
    element.classList.add('is-decoding')
    element.dataset.decoding = 'true'
    element.setAttribute('aria-label', text)
    element.setAttribute('aria-live', 'off')

    const showNext = () => {
      if (cancelled) return
      const resolved = Math.floor(characters.length * frame / frameCount)
      element.textContent = characters.map((character, index) => {
        if (index < resolved || /\s/u.test(character)) return character
        return glyphs[Math.floor(Math.random() * glyphs.length)]
      }).join('')
      if (frame % 3 === 0) playDigitalTick()
      if (frame >= frameCount) {
        finish()
        return
      }
      frame += 1
      timer = window.setTimeout(showNext, 32)
    }

    showNext()
    return { cancel }
  }

  function bindClickSound(root = document) {
    // 遷移先の場面でボタンが無効化される前に、クリック音を再生する。
    root.addEventListener('click', (event) => {
      const target = event.target instanceof Element ? event.target.closest('button, a') : null
      if (!target || target.disabled || target.getAttribute('aria-disabled') === 'true') return
      const affordance = target.closest('[data-sound="affordance"], .object-hotspot, .desk-hotspot, .meguru-direct-layer .action-button, .meguru-direct-layer .final-actions a')
      if (affordance) playAffordance()
      else playClick()
      if (bgmElement && !bgmStopped) {
        bgmWanted = true
        playBgm()
      }
    }, true)
  }

  // 音を再開できるのは、タップ・クリック・キー入力の中だけ（iPhone では指を離したとき）。
  // スワイプから始めたときや、ほかのアプリの音で止まったときも、次の操作で効果音を鳴らせる状態に戻す
  // 2026年12月（案2）：画面のどこに触れても、まだ鳴っていない曲を鳴らし、音が許されるのを待っていた声を頭から鳴らす
  // 声は、触れた操作の処理（クリックで行が替わる など）が済んでから鳴らす。音の経路は、触れている間に作って動かしておく（iPhone はここでしか動かせない）。
  // 指を離したあとクリックが届かないこともあるので、そのときは少し待ってから鳴らす
  let voiceWaiterTimer = 0
  const runVoiceWaiters = () => {
    voiceWaiterTimer = 0
    if (gestureVoiceWaiters.size) [...gestureVoiceWaiters].forEach((run) => run())
  }
  const resumeOnGesture = (event) => {
    gestureActive = true
    window.setTimeout(() => { gestureActive = false }, 0)
    if (gestureVoiceWaiters.size && !document.hidden) ensureAudio()
    if (audioContext && audioContext.state !== 'running' && audioContext.state !== 'closed') audioContext.resume().catch(() => {})
    if (bgmElement && bgmWanted && !bgmStopped && bgmElement.paused && !document.hidden) playBgm()
    if (gestureVoiceWaiters.size) {
      window.clearTimeout(voiceWaiterTimer)
      voiceWaiterTimer = window.setTimeout(runVoiceWaiters, event.type === 'click' || event.type === 'keydown' ? 0 : 350)
    }
  }
  for (const type of ['touchend', 'pointerup', 'click', 'keydown']) document.addEventListener(type, resumeOnGesture, { capture: true, passive: true })

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      haltSandstorm()
      // 消えていく途中の曲は、裏で鳴り続けないよう、ここで止めきる
      ;[...fadingOut.values()].forEach((entry) => entry.finish())
      bgmElement?.pause()
      return
    }
    if (sandstormWanted) startSandstorm()
    if (bgmElement && bgmWanted) playBgm()
  })

  window.MeguruStory = Object.freeze({
    typeText,
    decodeText,
    bindClickSound,
    activateAudio,
    registerBgm,
    stopBgm,
    restartBgmFromStart,
    setBgmIntensity,
    playPaper,
    playBookOpen,
    playBookRise,
    playMorph,
    playGlowReveal,
    playEggReceive,
    playOrbitRotate,
    playOrbitIntro,
    preloadOrbitIntro,
    playOrbitTick,
    playOrbitDecide,
    preloadSprite,
    prepareSprite,
    playSprite,
    playVoice,
    playImpact,
    startSandstorm,
    stopSandstorm,
    audioState: () => audioContext?.state ?? 'not-created',
    // 確かめるための値：音が許されるのを待っている声の数
    voiceState: () => ({ waitingForTap: gestureVoiceWaiters.size }),
    sandstormState: () => ({ active: Boolean(sandstorm), wanted: sandstormWanted }),
    bgmState: () => ({
      configured: Boolean(bgmElement),
      wanted: bgmWanted,
      paused: bgmElement?.paused ?? true,
      loop: bgmElement?.loop ?? false,
      currentTime: bgmElement?.currentTime ?? 0,
      volume: bgmElement?.volume ?? 0,
      // 確かめるための値：ゲインに通しているか、そのゲイン、前の曲を待っているか、消えていく途中の曲の数
      routed: Boolean(bgmElement && bgmGainRoutes.has(bgmElement)),
      gain: bgmElement && bgmGainRoutes.has(bgmElement) ? bgmGainRoutes.get(bgmElement).gain.value : null,
      holding: Boolean(bgmHold),
      fadingOut: fadingOut.size,
    }),
  })
})()
