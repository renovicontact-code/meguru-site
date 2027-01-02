/* 孵化の間・進化の間で使う音（BGM と効果音）。
   - BGM は「待つあいだ → 演出（ボタンを押した瞬間から） → そのあと」の 3 つを切り替える。
   - 音量はすみかの設定（BGM の音量・音のオン／オフ）に合わせる。iPhone では <audio> の音量が効かないので、すべて WebAudio の GainNode で調整する。
   - ループの曲は「16 秒（loopLength で変えられる）＋ 頭 0.6 秒の複製」で書き出してあり、その長さごとに次を重ねて 0.6 秒で受け渡すので、つなぎ目が出ない。
   - 演出の曲から「そのあと」のループへは、押した瞬間から loopAt 秒ちょうどの時刻（音の時計）に受け渡す。
     演出の曲とループが同じ曲の続きとして作ってあれば（進化の間）、拍もずれずにそのままつながる。
   - 音が許されていれば、画面が開いたときに、許されていなければ、最初に画面にふれたときに鳴り始める（ブラウザが自動再生を止めるため）。 */
(() => {
  'use strict'

  const SETTINGS_KEY = 'meguru-echo-prototype-v1'
  const DEFAULT_BGM_VOLUME = 57
  // すみかの BGM と同じくらいの大きさに聞こえる倍率（サイト全体の BGM の出力倍率 1.4 を含む）
  const BGM_BASE = 0.3 * 1.4
  const EFFECT_GAIN = 0.17
  const LOOP_LEN = 16
  const OVERLAP = 0.6
  const GESTURES = ['pointerup', 'touchend', 'click', 'keydown']

  const readSettings = () => {
    try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') || {} } catch { return {} }
  }

  const create = ({ base, loops, cue, effects = {}, toggle, loopLength = LOOP_LEN }) => {
    const settings = readSettings()
    const savedVolume = typeof settings.bgmVolume === 'number' && Number.isFinite(settings.bgmVolume)
      ? Math.round(Math.min(100, Math.max(0, settings.bgmVolume)))
      : DEFAULT_BGM_VOLUME
    // 勝手に上がっていた音量は 57 として流す（src/lib/sound.ts の savedBgmVolume と同じ決まり）
    const volume = settings.bgmVolumeSettled !== true && (savedVolume === 100 || savedVolume % 5 !== 0) ? DEFAULT_BGM_VOLUME : savedVolume
    let enabled = settings.soundOn !== false
    let unlocked = false
    let ctx = null
    let master = null
    let bgmBus = null
    let effectBus = null
    let scene = 'idle'
    let loopVoice = null
    let cueVoice = null
    let bornTimer = 0
    let cuePressedAt = -Infinity
    // 演出の曲の頭（押した瞬間）が、音の時計でいつにあたるか。受け渡しの時刻をここから決める
    let cueStartedAt = null

    const files = [loops.idle, loops.born, cue.file, ...Object.values(effects)].filter(Boolean)
    const raw = new Map()
    const decoded = new Map()
    const decoding = new Map()

    const fetchRaw = (file) => {
      if (!raw.has(file)) {
        raw.set(file, fetch(base + file).then((response) => {
          if (!response.ok) throw new Error(`${file}: ${response.status}`)
          return response.arrayBuffer()
        }))
      }
      return raw.get(file)
    }
    const load = (file) => {
      if (!decoding.has(file)) {
        decoding.set(file, fetchRaw(file)
          .then((data) => new Promise((resolve, reject) => ctx.decodeAudioData(data.slice(0), resolve, reject)))
          .then((buffer) => { decoded.set(file, buffer); return buffer }))
        decoding.get(file).catch(() => decoding.delete(file))
      }
      return decoding.get(file)
    }

    const ensureContext = () => {
      if (ctx) return ctx
      const AudioCtx = window.AudioContext || window.webkitAudioContext
      if (!AudioCtx) return null
      try {
        ctx = new AudioCtx()
      } catch {
        return null
      }
      master = ctx.createGain()
      master.connect(ctx.destination)
      bgmBus = ctx.createGain()
      bgmBus.gain.value = Math.max(0.0001, BGM_BASE * volume / 100)
      bgmBus.connect(master)
      effectBus = ctx.createGain()
      effectBus.gain.value = EFFECT_GAIN
      effectBus.connect(master)
      // 押したらすぐ鳴らせるよう、先に読み込んでおく（効果音と演出の曲を優先）
      ;[cue.file, ...Object.values(effects), loops.idle, loops.born].filter(Boolean).forEach((file) => load(file).catch(() => {}))
      return ctx
    }
    const running = () => Boolean(ctx && enabled && unlocked && ctx.state === 'running' && !document.hidden)

    const rampTo = (param, value, seconds) => {
      const now = ctx.currentTime
      param.cancelScheduledValues(now)
      param.setValueAtTime(param.value, now)
      param.linearRampToValueAtTime(value, now + seconds)
    }

    /* ---------- ループの BGM ---------- */
    const pump = (voice) => {
      const buffer = voice.buffer
      const length = Math.min(loopLength, buffer.duration - OVERLAP)
      while (voice.nextAt < ctx.currentTime + 1.5) {
        const at = voice.nextAt
        const source = ctx.createBufferSource()
        source.buffer = buffer
        const env = ctx.createGain()
        if (voice.first) {
          env.gain.setValueAtTime(1, at)
        } else {
          env.gain.setValueAtTime(0, at)
          env.gain.linearRampToValueAtTime(1, at + OVERLAP)
        }
        env.gain.setValueAtTime(1, at + length)
        env.gain.linearRampToValueAtTime(0, at + length + OVERLAP)
        source.connect(env).connect(voice.gain)
        source.start(at)
        source.stop(at + length + OVERLAP + 0.05)
        voice.sources.add(source)
        source.onended = () => { voice.sources.delete(source); env.disconnect() }
        voice.first = false
        voice.nextAt = at + length
      }
    }
    const startLoop = (file, fadeIn, startAt) => {
      const voice = { file, gain: ctx.createGain(), sources: new Set(), first: true, nextAt: 0, timer: 0, stopped: false }
      voice.gain.connect(bgmBus)
      voice.gain.gain.setValueAtTime(0, ctx.currentTime)
      load(file).then((buffer) => {
        if (voice.stopped) return
        voice.buffer = buffer
        // 時刻の指定があれば、その時刻ちょうどから（過ぎていたら、すぐに）
        voice.nextAt = Math.max(ctx.currentTime + 0.03, startAt || 0)
        voice.gain.gain.setValueAtTime(0, voice.nextAt)
        voice.gain.gain.linearRampToValueAtTime(1, voice.nextAt + fadeIn)
        pump(voice)
        voice.timer = window.setInterval(() => { if (ctx.state === 'running') pump(voice) }, 400)
      }).catch(() => {})
      return voice
    }
    const stopVoice = (voice, fadeOut) => {
      if (!voice || voice.stopped) return
      voice.stopped = true
      window.clearInterval(voice.timer)
      if (fadeOut > 0 && ctx.state === 'running') {
        rampTo(voice.gain.gain, 0, fadeOut)
        window.setTimeout(() => { voice.sources.forEach((source) => { try { source.stop() } catch { /* 停止済み */ } }); voice.gain.disconnect() }, fadeOut * 1000 + 80)
      } else {
        voice.sources.forEach((source) => { try { source.stop() } catch { /* 停止済み */ } })
        voice.gain.disconnect()
      }
    }
    const playLoopFor = (name, fadeIn, startAt) => {
      const file = loops[name]
      // そのあとの曲がない（物語の中で、演出の曲が鳴りやんだら終わる）ときは、何もつながない
      if (!file) {
        stopVoice(loopVoice, 1.2)
        loopVoice = null
        return
      }
      if (loopVoice && !loopVoice.stopped && loopVoice.file === file) return
      stopVoice(loopVoice, 1.2)
      loopVoice = running() ? startLoop(file, fadeIn, startAt) : null
    }

    /* ---------- 演出の曲 ---------- */
    const stopCue = (fadeOut) => {
      if (!cueVoice) return
      stopVoice(cueVoice, fadeOut)
      cueVoice = null
    }
    const startCue = () => {
      const voice = { file: cue.file, gain: ctx.createGain(), sources: new Set(), stopped: false, timer: 0 }
      voice.gain.connect(bgmBus)
      const begin = (buffer) => {
        if (voice.stopped) return
        // 読み込みや音の準備が押した瞬間に間に合わなかったときは、そのぶん先から鳴らして、演出とずれないようにする
        const offset = (performance.now() - cuePressedAt) / 1000
        if (offset > 1.2) return
        const source = ctx.createBufferSource()
        source.buffer = buffer
        source.connect(voice.gain)
        const at = ctx.currentTime
        source.start(at, Math.max(0, offset))
        cueStartedAt = at - Math.max(0, offset)
        voice.sources.add(source)
      }
      const ready = decoded.get(cue.file)
      if (ready) begin(ready)
      else load(cue.file).then(begin).catch(() => {})
      return voice
    }

    /* ---------- 場面の切り替え ---------- */
    const applyScene = () => {
      if (!running()) return
      if (scene === 'idle') playLoopFor('idle', 2.4)
      else if (scene === 'born') playLoopFor('born', 2.4)
      else if (scene === 'silent') {
        stopVoice(loopVoice, 1.2)
        loopVoice = null
      }
      else if (scene === 'cue' && !cueVoice) {
        // 押した直後に音の準備ができたときは演出の曲を、しばらくたってから音をオンにしたときは「そのあと」の曲を
        if (performance.now() - cuePressedAt < 1200) {
          stopVoice(loopVoice, 0.5)
          loopVoice = null
          cueVoice = startCue()
        } else {
          playLoopFor('born', 3.5)
        }
      }
    }
    const setScene = (next) => {
      window.clearTimeout(bornTimer)
      scene = next
      if (next !== 'cue') stopCue(1.2)
      applyScene()
    }

    /* ---------- 音のオン／オフと、最初のタッチ ---------- */
    const silenceAll = () => {
      window.clearTimeout(bornTimer)
      stopVoice(loopVoice, 0)
      loopVoice = null
      stopCue(0)
    }
    const unlock = () => {
      if (!enabled) return false
      if (!ensureContext()) return false
      unlocked = true
      if (ctx.state !== 'running') {
        ctx.resume().then(applyScene).catch(() => {})
      }
      return true
    }
    const onGesture = (event) => {
      if (unlocked || !enabled) return
      if (toggle && toggle.contains(event.target)) return
      unlock()
      // 「進化する」を押したときは、待つあいだの曲は始めず、そのまま演出の曲へ
      if (event.target instanceof Element && event.target.closest('[data-ceremony-cue]')) return
      applyScene()
    }
    GESTURES.forEach((type) => document.addEventListener(type, onGesture, { capture: true, passive: true }))

    const paintToggle = () => {
      if (!toggle) return
      toggle.classList.toggle('is-off', !enabled)
      toggle.setAttribute('aria-pressed', String(enabled))
      const label = enabled ? '音を消す' : '音を鳴らす'
      toggle.setAttribute('aria-label', label)
      toggle.title = label
    }
    if (toggle) {
      toggle.addEventListener('click', () => {
        enabled = !enabled
        paintToggle()
        if (enabled) {
          unlock()
          if (ctx) rampTo(master.gain, 1, 0.3)
          applyScene()
        } else if (ctx) {
          rampTo(master.gain, 0, 0.25)
          window.setTimeout(() => {
            if (enabled) return
            silenceAll()
            ctx.suspend().catch(() => {})
          }, 300)
        }
      })
    }
    paintToggle()

    document.addEventListener('visibilitychange', () => {
      if (!ctx) return
      if (document.hidden) ctx.suspend().catch(() => {})
      else if (enabled && unlocked) ctx.resume().then(applyScene).catch(() => {})
    })

    if (enabled) {
      // 音がオンなら、先にファイルを取ってくる
      files.forEach((file) => fetchRaw(file).catch(() => {}))
      // ふれる前に音の経路が動き出したら、もう許されている（音の置き場 docs/sound-shell.md の中や、前の画面でふれたあとの Chrome など）
      const context = ensureContext()
      const begin = () => {
        if (unlocked || !enabled || context?.state !== 'running') return
        unlocked = true
        applyScene()
      }
      context?.addEventListener('statechange', begin)
      begin()
    }

    return {
      /** 「進化する」を押した瞬間に呼ぶ。演出の曲を鳴らし、loopAt 秒後に「そのあと」の曲へ受け渡す。 */
      cue() {
        unlock()
        window.clearTimeout(bornTimer)
        scene = 'cue'
        cuePressedAt = performance.now()
        cueStartedAt = null
        stopCue(0)
        applyScene()
        // loopAt がないときは、演出の曲が最後まで鳴って、そのまま静かに終わる
        if (typeof cue.loopAt !== 'number') return
        // 受け渡しの少し前に準備して、音の時計で loopAt 秒ちょうどに鳴らし始める（タイマーの遅れで拍がずれないように）
        const lead = 0.8
        bornTimer = window.setTimeout(() => {
          if (scene !== 'cue') return
          // 演出の曲の余韻は、そのまま自然に消える
          scene = 'born'
          playLoopFor('born', cue.fadeIn || 3, cueStartedAt === null ? undefined : cueStartedAt + cue.loopAt)
        }, Math.max(0, cue.loopAt - lead) * 1000)
      },
      /** 'idle'（待つあいだ）・'born'（そのあと）・'silent'（BGM を止める）に切り替える。 */
      scene: setScene,
      /** 効果音を鳴らす。 */
      effect(name) {
        if (!running()) return
        const buffer = decoded.get(effects[name])
        if (!buffer) return
        const source = ctx.createBufferSource()
        source.buffer = buffer
        source.connect(effectBus)
        source.start()
      },
    }
  }

  window.MeguruCeremonyAudio = { create }
})()
