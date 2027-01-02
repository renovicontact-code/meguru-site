(() => {
  'use strict'

  const waitingPlays = new WeakMap()
  const inlineAudios = new WeakMap()
  const aligned = new WeakSet() // 鳴りはじめに、映像とそろえおえた音声
  const inAppBrowser = /Line\/|FBAN|FBAV|Instagram|TikTok|Twitter|Discord|MicroMessenger|CriOS|FxiOS|EdgiOS|OPiOS|GSA\//i

  function isIosWebView() {
    const ua = navigator.userAgent
    const ios = /iP(?:hone|ad|od)/i.test(ua)
    if (!ios || !/AppleWebKit/i.test(ua)) return false
    // LINEなどのアプリ内WebViewでは、音声付き動画を再生すると純正全画面へ切り替わるものがある。
    return inAppBrowser.test(ua) || !/Safari/i.test(ua)
  }

  function isTouchDevice() {
    const ua = navigator.userAgent
    if (/iP(?:hone|ad|od)|Android/i.test(ua)) return true
    // iPad の「デスクトップ用サイト」表示は Mac として名乗るため、タッチ点の数で見分ける
    if (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1) return true
    return Boolean(window.matchMedia?.('(pointer: coarse)').matches)
  }

  function audioSource(video) {
    return video.getAttribute('data-inline-audio') || ''
  }

  // data-keep-bgm="true" の動画は、スマホでは「音を消した映像」と「別の音声」に分けて再生する。
  // iPhone では音の出る動画を再生すると、流れているBGMが端末側で止められてしまうため。
  // 音を消した映像と通常の音声なら、BGMと同時に鳴らせる。
  function keepsBgm(video) {
    return video.dataset.keepBgm === 'true' && isTouchDevice()
  }

  function shouldForceInline(video) {
    if (video.dataset.forceInlineMuted === 'true') return true
    if (!audioSource(video)) return false
    // 音の置き場（docs/sound-shell.md）の中で、ふれた操作の最中でないとき：音の出る <video> は断られることがあるが、手わたされた <audio> なら必ず鳴らせる
    return isIosWebView() || keepsBgm(video) || Boolean(window.MeguruSoundPage?.lends())
  }

  function forceInlineMuted(video, soundEnabled) {
    video.dataset.forceInlineMuted = 'true'
    video.dataset.inlineAudioSound = soundEnabled ? 'true' : 'false'
    video.muted = true
    try { video.defaultMuted = true } catch { /* 属性と実音声の同期を維持 */ }
  }

  function getInlineAudio(video) {
    const source = audioSource(video)
    let audio = inlineAudios.get(video)
    if (!audio) {
      audio = new Audio()
      audio.preload = 'auto'
      audio.setAttribute('playsinline', '')
      audio.setAttribute('webkit-playsinline', '')
      inlineAudios.set(video, audio)
    }
    // 先に用意したあとで、流す映像が選びなおされることがある（本を閉じる映像など）
    if (audio.getAttribute('src') !== source) audio.src = source
    return audio
  }

  function syncInlineAudio(video) {
    if (!shouldForceInline(video) || video.dataset.inlineAudioSound !== 'true') return
    const audio = getInlineAudio(video)
    try {
      audio.volume = Math.max(0, Math.min(1, Number(video.volume) || 1))
      audio.playbackRate = video.playbackRate || 1
      if (Math.abs(audio.currentTime - video.currentTime) > (audio.paused ? 0.05 : 0.35)) audio.currentTime = video.currentTime
    } catch { /* 実音声の同期ずれは次の更新で補正する */ }
    if (audio.paused) {
      aligned.delete(audio)
      const attempt = window.MeguruNativeMediaPlay.call(audio)
      if (attempt?.catch) attempt.catch(() => {})
    }
  }

  function pauseInlineAudio(video, reset = false) {
    const audio = inlineAudios.get(video)
    if (!audio) return
    audio.pause()
    if (reset) {
      try { audio.currentTime = 0 } catch { /* 音声の停止は維持 */ }
    }
  }

  function leaveNativeFullscreen(video) {
    if (!video) return
    try {
      if (video.webkitDisplayingFullscreen && typeof video.webkitExitFullscreen === 'function') {
        video.webkitExitFullscreen()
      }
    } catch { /* 純正プレーヤーがすでに閉じている場合はそのまま進む */ }
    try {
      const fullscreenElement = document.fullscreenElement || document.webkitFullscreenElement
      if (fullscreenElement && (fullscreenElement === video || fullscreenElement.contains?.(video))) {
        const exit = document.exitFullscreen || document.webkitExitFullscreen
        if (typeof exit === 'function') {
          const result = exit.call(document)
          if (result?.catch) result.catch(() => {})
        }
      }
    } catch { /* ページ内表示への復帰処理は継続 */ }
  }

  function recoverNativeFullscreen(video) {
    leaveNativeFullscreen(video)
    const soundEnabled = Boolean(audioSource(video)) && (video.dataset.inlineAudioSound === 'true' || !video.muted)
    const resumeTime = Math.max(0, video.currentTime || 0)
    forceInlineMuted(video, soundEnabled)
    try { video.pause() } catch { /* 再開位置の復元を続ける */ }
    window.setTimeout(() => {
      try { video.currentTime = resumeTime } catch { /* 現在位置のまま再開する */ }
      const attempt = playVideo(video)
      if (attempt?.catch) attempt.catch(() => {})
    }, 80)
  }

  function prepare(video) {
    if (!(video instanceof HTMLVideoElement)) return
    video.setAttribute('playsinline', '')
    video.setAttribute('webkit-playsinline', '')
    video.setAttribute('x5-playsinline', '')
    video.setAttribute('x5-video-player-type', 'h5')
    video.setAttribute('x5-video-player-fullscreen', 'false')
    const controls = new Set((video.getAttribute('controlsList') || '').split(/\s+/).filter(Boolean))
    controls.add('nofullscreen')
    controls.add('noplaybackrate')
    controls.add('noremoteplayback')
    video.setAttribute('controlsList', [...controls].join(' '))
    video.disablePictureInPicture = true
    video.disableRemotePlayback = true
    // 物語の動画はサイトの演出画面の一部であり、タップで純正コントロールを開かせない。
    video.controls = false
    video.removeAttribute('controls')
    if (video.dataset.inlineStoryVideo === 'true') video.style.pointerEvents = 'none'
    try { video.playsInline = true } catch { /* 属性指定は維持 */ }
    try { if ('webkitPlaysInline' in video) video.webkitPlaysInline = true } catch { /* 属性指定は維持 */ }
    if (video.dataset.inlineSceneReturn === 'true') return
    video.dataset.inlineSceneReturn = 'true'
    // 音の置き場（docs/sound-shell.md）の中で、ひとりでに始まる映像は、音声も映像といっしょに読み込んでおく（流しはじめてから読み込むと、その分だけ音が遅れる）
    if (audioSource(video) && video.preload === 'auto' && window.MeguruSoundPage?.lends()) getInlineAudio(video)
    video.addEventListener('play', () => {
      syncInlineAudio(video)
      // 端末が再生開始を純正画面へ移した場合も、再生を止めずにページ内へ戻す。
      window.setTimeout(() => {
        if (video.webkitDisplayingFullscreen) recoverNativeFullscreen(video)
      }, 0)
    })
    video.addEventListener('timeupdate', () => {
      const audio = inlineAudios.get(video)
      if (!audio || video.dataset.forceInlineMuted !== 'true') return
      // 鳴りはじめに一度だけ、細かくそろえる。そのあとは、大きくずれたときだけ（直すたびに、音がとぎれるため）
      const begun = !audio.paused && !audio.seeking && audio.readyState > 2
      const limit = begun && !aligned.has(audio) ? 0.1 : 0.35
      if (begun) aligned.add(audio)
      if (Math.abs(audio.currentTime - video.currentTime) > limit) {
        try { audio.currentTime = video.currentTime } catch { /* 次の更新で補正する */ }
      }
    })
    // 映像が、続きの届くのを待って止まっているあいだは、音も待つ
    video.addEventListener('waiting', () => pauseInlineAudio(video))
    video.addEventListener('playing', () => syncInlineAudio(video))
    // 画面にふれたときなどに、映像の消音が外されても、音は別に鳴っている（二重に鳴らさない）
    video.addEventListener('volumechange', () => {
      if (video.muted || video.dataset.forceInlineMuted !== 'true') return
      forceInlineMuted(video, true)
      if (!video.paused) syncInlineAudio(video)
    })
    video.addEventListener('seeked', () => {
      const audio = inlineAudios.get(video)
      if (!audio || video.dataset.forceInlineMuted !== 'true') return
      try { audio.currentTime = video.currentTime } catch { /* シーク同期を維持 */ }
    })
    video.addEventListener('pause', () => {
      pauseInlineAudio(video)
      if (video.ended) leaveNativeFullscreen(video)
    })
    video.addEventListener('ended', () => {
      pauseInlineAudio(video, true)
      leaveNativeFullscreen(video)
      window.setTimeout(() => leaveNativeFullscreen(video), 120)
    })
    video.addEventListener('error', () => {
      pauseInlineAudio(video)
    })
    video.addEventListener('webkitbeginfullscreen', () => {
      recoverNativeFullscreen(video)
      window.setTimeout(() => recoverNativeFullscreen(video), 120)
    })
    video.addEventListener('webkitendfullscreen', () => {
      if (video.ended) leaveNativeFullscreen(video)
    })
  }

  function playVideo(video, ...args) {
    prepare(video)
    const soundEnabled = Boolean(audioSource(video)) && (video.dataset.inlineAudioSound === 'true' || !video.muted)
    const forced = shouldForceInline(video)
    if (forced) forceInlineMuted(video, soundEnabled)
    const playback = window.MeguruNativeMediaPlay.apply(video, args)
    if (forced && keepsBgm(video)) {
      // タップの操作の中で音声も鳴らし始める（あとから鳴らすと、iPhone では許可されないことがある）
      syncInlineAudio(video)
      if (playback?.catch) playback.catch(() => pauseInlineAudio(video))
    }
    return playback
  }

  // ロード画面の背後で動画だけ先に進まないよう、完了合図までは再生を待たせる。
  if (!window.__meguruMediaPlayWrapped) {
    const nativePlay = HTMLMediaElement.prototype.play
    window.__meguruMediaPlayWrapped = true
    window.MeguruNativeMediaPlay = nativePlay
    HTMLMediaElement.prototype.play = function (...args) {
      if (this instanceof HTMLVideoElement && !document.documentElement.classList.contains('meguru-content-waiting')) {
        return playVideo(this, ...args)
      }
      const waiting = document.documentElement.classList
      if (!waiting.contains('meguru-content-waiting') || (waiting.contains('meguru-entered') && !(this instanceof HTMLVideoElement))) return nativePlay.apply(this, args)
      if (waitingPlays.has(this)) return waitingPlays.get(this)
      const element = this
      const pending = new Promise((resolve, reject) => {
        const start = () => {
          try {
            const playback = element instanceof HTMLVideoElement ? playVideo(element, ...args) : nativePlay.apply(element, args)
            Promise.resolve(playback).then(resolve, reject).finally(() => waitingPlays.delete(element))
          } catch (error) {
            waitingPlays.delete(element)
            reject(error)
          }
        }
        window.addEventListener('meguru:site-loader-hidden', start, { once: true })
        // 音の入口（site-loader.js の「画面にふれて、はじめる」）でふれたとき：曲は、その操作の中で鳴らしはじめる（あとからでは iPhone が許さない）。
        // 動画は画面が見えてから始める。音の出る動画も、そのとき鳴らせるように、操作の中で一度動かして、すぐ止めておく
        window.addEventListener('meguru:site-entered', () => {
          if (!(element instanceof HTMLVideoElement)) {
            window.removeEventListener('meguru:site-loader-hidden', start)
            start()
          } else if (!element.muted) {
            nativePlay.call(element)?.catch?.(() => {})
            element.pause()
          }
        }, { once: true })
      })
      waitingPlays.set(this, pending)
      return pending
    }
  }

  for (const video of document.querySelectorAll('video')) prepare(video)
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (!(node instanceof Element)) continue
        if (node instanceof HTMLVideoElement) prepare(node)
        for (const video of node.querySelectorAll?.('video') || []) prepare(video)
      }
    }
  })
  observer.observe(document.documentElement, { childList: true, subtree: true })
  window.MeguruInlineVideo = Object.freeze({ prepare, leaveNativeFullscreen })
})()