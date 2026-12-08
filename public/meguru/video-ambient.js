(() => {
  'use strict'

  // 動画の上下・左右の余白に、その動画自体をぼかした背景を流す。
  // 静止画ではなく映像から描くので、黒からのフェードや明るさの変化にも背景が合わせて変わる。
  // 描くのは小さなキャンバス（CSS で拡大してぼかす）なので、端末への負担は軽い。
  function attach(video, canvas) {
    if (!(video instanceof HTMLVideoElement) || !(canvas instanceof HTMLCanvasElement)) return () => {}
    const context = canvas.getContext('2d', { alpha: false })
    if (!context) return () => {}
    let frame = 0
    let lastDrawn = 0
    let stopped = false

    const draw = () => {
      if (stopped || !video.videoWidth || video.readyState < 2) return
      try {
        context.drawImage(video, 0, 0, canvas.width, canvas.height)
        canvas.dataset.ready = 'true'
      } catch { /* 描けない環境では、下の静止背景のまま */ }
    }
    const loop = (now) => {
      frame = 0
      if (stopped) return
      // 1秒に20回ほどで十分（ぼかした背景なので、細かな動きは見えない）
      if (now - lastDrawn > 48) {
        lastDrawn = now
        draw()
      }
      if (!video.paused && !video.ended) frame = window.requestAnimationFrame(loop)
    }
    const start = () => {
      if (!frame && !stopped) frame = window.requestAnimationFrame(loop)
    }

    video.addEventListener('play', start)
    video.addEventListener('playing', start)
    video.addEventListener('loadeddata', draw)
    video.addEventListener('seeked', draw)
    if (!video.paused) start()
    else draw()

    return () => {
      stopped = true
      window.cancelAnimationFrame(frame)
      frame = 0
    }
  }

  window.MeguruVideoAmbient = Object.freeze({ attach })
})()
