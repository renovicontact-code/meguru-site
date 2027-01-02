// 動画会員サイトの背景BGM。
// 学びの本と同じ3曲（learning-book-01〜03）を 01 → 02 → 03 の順に流し、03 の次は 01 へ戻って繰り返す。
// ・音のON/OFFとBGM音量は、トップページの設定（meguru-echo-prototype-v1 の soundOn / bgmVolume）に従う
// ・学習動画を一度再生したら、BGMはフェードアウトして止め、一時停止・再生終了のあとも止めたままにする。
//   画面を移動したとき（#asset=… / #task=… / #lesson などへの切り替え、戻る）に、続きからフェードインする
// ・自動再生が許可されない環境では、ページ内の最初の操作（タップ・クリック・キー入力）で始める
// ・タブを隠すと止め、戻ると再開する。ページを再読み込みしても、同じタブでは曲と位置の続きから流す
(() => {
  'use strict'

  const SETTINGS_KEY = 'meguru-echo-prototype-v1'
  const RESUME_KEY = 'meguru-video-bgm-position-v1'
  const DEFAULT_VOLUME = 57
  const ROOT = window.__SITE_ROOT__ || new URL('../', window.location.href).href
  const TRACKS = ['learning-book-01.mp3', 'learning-book-02.mp3', 'learning-book-03.mp3']
    .map((filename) => new URL(`audio/learning-book/${filename}`, ROOT).href)
  // トップページの学びの本と同じ基準音量（曲ごとのラウドネス差を補正済み）。
  const BASE_VOLUMES = [0.281, 0.211, 0.187]
  // サイト全体のBGMの出力倍率（トップページの sound.ts と同じ。2026年12月：30%下げたあと、全体を倍にした）
  const BGM_OUTPUT_LEVEL = 1.4
  const FADE_IN_SEC = 1.1
  const FADE_OUT_SEC = 0.6

  let trackIndex = 0
  let resumeAt = 0
  let audio = null
  let context = null
  let gain = null
  let level = 0
  let fadeFrame = 0
  let stopTimer = 0
  let starting = false
  let blocked = false
  let watchTimer = 0
  // 再生中の動画（key → 動画の要素）。要素が画面から外れたら再生終了とみなす。
  const playingVideos = new Map()
  // 学習動画（物語の動画・タスクの動画）は、一度再生したら画面を移動するまでBGMを止めたままにする。
  const HOLD_KEYS = new Set(['lesson', 'task-video'])
  let heldByVideo = false

  try {
    const saved = JSON.parse(sessionStorage.getItem(RESUME_KEY) || 'null')
    if (saved && Number.isInteger(saved.track) && saved.track >= 0 && saved.track < TRACKS.length) {
      trackIndex = saved.track
      resumeAt = Math.max(0, Number(saved.time) || 0)
    }
  } catch { /* 先頭の曲から流す */ }

  function settings() {
    let saved = {}
    try { saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') || {} } catch { /* 既定の設定で流す */ }
    const volume = typeof saved.bgmVolume === 'number' && Number.isFinite(saved.bgmVolume)
      ? Math.round(Math.min(100, Math.max(0, saved.bgmVolume)))
      : DEFAULT_VOLUME
    // 勝手に上がっていた音量は 57 として流す（src/lib/sound.ts の savedBgmVolume と同じ決まり）
    const raised = saved.bgmVolumeSettled !== true && (volume === 100 || volume % 5 !== 0)
    return { enabled: saved.soundOn !== false, volume: (raised ? DEFAULT_VOLUME : volume) / 100 }
  }

  // iPhone・iPad の Safari は <audio> の volume を変えられないため、Web Audio の音量で調整する。
  const elementVolumeWorks = (() => {
    try {
      const probe = new Audio()
      probe.volume = 0.5
      return Math.abs(probe.volume - 0.5) < 0.01
    } catch {
      return false
    }
  })()

  function target() {
    const { volume } = settings()
    return Math.min(1, BASE_VOLUMES[trackIndex] * BGM_OUTPUT_LEVEL * volume)
  }

  function wanted() {
    const { enabled, volume } = settings()
    return enabled && volume > 0 && playingVideos.size === 0 && !heldByVideo && !document.hidden
  }

  function applyLevel(value) {
    level = Math.max(0, Math.min(1, value))
    if (!audio) return
    if (gain && context) gain.gain.setValueAtTime(level, context.currentTime)
    else audio.volume = level
  }

  function fadeTo(value, seconds, done) {
    window.cancelAnimationFrame(fadeFrame)
    fadeFrame = 0
    const from = level
    const startedAt = performance.now()
    const step = (now) => {
      const progress = seconds > 0 ? Math.min(1, (now - startedAt) / (seconds * 1000)) : 1
      const eased = progress * progress * (3 - 2 * progress)
      applyLevel(from + (value - from) * eased)
      if (progress < 1) {
        fadeFrame = window.requestAnimationFrame(step)
      } else {
        fadeFrame = 0
        done?.()
      }
    }
    if (seconds <= 0) step(performance.now())
    else fadeFrame = window.requestAnimationFrame(step)
  }

  function ensureAudio() {
    if (audio) return audio
    audio = new Audio(TRACKS[trackIndex])
    audio.preload = 'auto'
    audio.loop = false
    audio.volume = elementVolumeWorks ? 0 : 1
    // 効果音の高さを、この曲に合わせる
    window.meguruSoundKey?.follow(audio)
    if (resumeAt > 0) {
      const seek = () => {
        try { if (resumeAt < audio.duration - 2) audio.currentTime = resumeAt } catch { /* 曲の先頭から流す */ }
        resumeAt = 0
      }
      if (audio.readyState >= 1) seek()
      else audio.addEventListener('loadedmetadata', seek, { once: true })
    }
    audio.addEventListener('ended', () => {
      trackIndex = (trackIndex + 1) % TRACKS.length
      resumeAt = 0
      audio.src = TRACKS[trackIndex]
      audio.load()
      if (!wanted()) return
      // 曲のつなぎ目は無音から始めず、そのまま次の曲を設定音量で流す。
      applyLevel(target())
      audio.play().catch(() => { blocked = true })
    })
    return audio
  }

  // Web Audio の経路は、ユーザー操作の中でだけ作る（操作前に作ると止まったままの経路になるため）。
  function ensureContext(fromGesture) {
    if (elementVolumeWorks) return true
    if (context && gain) {
      if (context.state !== 'running' && fromGesture) void context.resume().catch(() => {})
      return context.state === 'running' || fromGesture
    }
    // 画面を移っても音が止まらない置き場（docs/sound-shell.md）で、もう音が許されているときは、操作を待たずに作ってよい
    if (!fromGesture && !window.MeguruSoundPage?.unlocked()) return false
    const AudioContextClass = window.AudioContext || window.webkitAudioContext
    if (!AudioContextClass) return true
    try {
      context = new AudioContextClass()
      const source = context.createMediaElementSource(ensureAudio())
      gain = context.createGain()
      gain.gain.value = 0
      source.connect(gain).connect(context.destination)
      audio.volume = 1
      if (context.state !== 'running') void context.resume().catch(() => {})
    } catch {
      context = null
      gain = null
    }
    return true
  }

  function start(fromGesture = false) {
    const element = ensureAudio()
    window.clearTimeout(stopTimer)
    stopTimer = 0
    if (!ensureContext(fromGesture)) {
      blocked = true
      return
    }
    if (!element.paused) {
      fadeTo(target(), FADE_IN_SEC)
      return
    }
    if (starting) return
    starting = true
    applyLevel(0)
    let request
    try {
      request = element.play()
    } catch (error) {
      request = Promise.reject(error)
    }
    Promise.resolve(request).then(() => {
      blocked = false
      if (wanted()) fadeTo(target(), FADE_IN_SEC)
      else stop()
    }).catch(() => {
      blocked = true
    }).finally(() => {
      starting = false
    })
  }

  function stop(seconds = FADE_OUT_SEC) {
    if (!audio || audio.paused) {
      window.cancelAnimationFrame(fadeFrame)
      fadeFrame = 0
      return
    }
    fadeTo(0, seconds, () => {
      if (!wanted()) audio.pause()
    })
  }

  function sync(fromGesture = false) {
    pruneVideos()
    if (wanted()) start(fromGesture)
    else stop(document.hidden ? 0 : FADE_OUT_SEC)
  }

  function pruneVideos() {
    for (const [key, element] of playingVideos) {
      if (element && !element.isConnected) playingVideos.delete(key)
    }
    if (playingVideos.size === 0) {
      window.clearInterval(watchTimer)
      watchTimer = 0
    }
  }

  function videoStarted(key, element = null) {
    playingVideos.set(String(key || 'video'), element)
    if (HOLD_KEYS.has(String(key))) heldByVideo = true
    if (!watchTimer) {
      // 動画の枠ごと閉じられて「停止」の通知が来ない場合も、BGMへ戻れるようにする。
      watchTimer = window.setInterval(() => {
        const before = playingVideos.size
        pruneVideos()
        if (before && playingVideos.size === 0) sync()
      }, 1000)
    }
    sync()
  }

  // neverPlayed: 再生を始めようとして失敗したとき。まだ動画を見ていないので、BGMを止めたままにしない。
  function videoStopped(key, { neverPlayed = false } = {}) {
    if (!playingVideos.delete(String(key || 'video'))) return
    if (neverPlayed && playingVideos.size === 0) heldByVideo = false
    sync()
  }

  // 画面を移動したら、動画のために止めていたBGMを再開する。
  function releaseVideoHold() {
    if (!heldByVideo) return
    heldByVideo = false
    sync()
  }

  function savePosition() {
    if (!audio) return
    try {
      sessionStorage.setItem(RESUME_KEY, JSON.stringify({ track: trackIndex, time: audio.currentTime || 0 }))
    } catch { /* 次回は先頭の曲から流す */ }
  }

  const onGesture = () => {
    if (!blocked && audio && !audio.paused) return
    sync(true)
  }
  // iPhone が音を許すのは、指を置いたとき（pointerdown）ではなく、離したとき
  for (const type of ['touchend', 'pointerup', 'click', 'keydown']) {
    document.addEventListener(type, onGesture, { capture: true, passive: true })
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      savePosition()
      window.cancelAnimationFrame(fadeFrame)
      fadeFrame = 0
      audio?.pause()
      return
    }
    if (context && context.state !== 'running') void context.resume().catch(() => {})
    sync()
  })
  window.addEventListener('pagehide', savePosition)
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return
    heldByVideo = false
    sync()
  })
  window.addEventListener('hashchange', releaseVideoHold)
  window.addEventListener('popstate', releaseVideoHold)
  // 別のタブで音の設定を変えたときも、すぐに反映する。
  window.addEventListener('storage', (event) => {
    if (event.key === SETTINGS_KEY) sync()
  })

  window.MeguruVideoBgm = Object.freeze({
    videoStarted,
    videoStopped,
    releaseVideoHold,
    refresh: () => sync(),
    state: () => ({
      track: trackIndex + 1,
      source: audio?.currentSrc || audio?.src || '',
      paused: audio?.paused ?? true,
      currentTime: audio?.currentTime ?? 0,
      duration: audio?.duration ?? 0,
      level,
      target: target(),
      blocked,
      heldByVideo,
      webAudio: Boolean(gain),
      contextState: context?.state ?? 'none',
      videosPlaying: playingVideos.size,
    }),
  })

  // 許可された環境では、操作を待たずに流し始める（多くのブラウザでは最初の操作で始まる）。
  sync()
})()
