// 配信先によっては外部サイト（Vimeo）の埋め込みを表示できない。
// そこでサイトに同梱した MP4 を、Vimeo Player API と同じ呼び方で <video> 再生できるようにする。
// 使うのは meguru/site-config.js の videoSource が 'local' のときだけ（既定の 'vimeo' では何もしない）。
//   MeguruLocalVideo.localUrl(vimeoUrl) … 同梱動画を使う設定で、対応する MP4 があればその URL、なければ null
//   new MeguruLocalVideo.Player(iframe, vimeoUrl) … on / ready / play / pause / getCurrentTime など
(() => {
  'use strict'
  if (window.MeguruLocalVideo) return

  // Vimeo の動画 ID → サイト内の MP4
  const LOCAL_VIDEOS = {
    1201818908: 'videos/vimeo-1201818908.mp4',
    1247914285: 'videos/vimeo-1247914285.mp4',
  }

  const useLocalVideos = () => window.MEGURU_SITE_CONFIG?.videoSource === 'local'
  const siteRoot = () => window.__SITE_ROOT__ || new URL('/', window.location.href).href

  function vimeoId(value) {
    if (!value) return ''
    try {
      const url = new URL(String(value), window.location.href)
      const host = url.hostname.replace(/^www\./, '')
      const parts = url.pathname.split('/').filter(Boolean)
      if (host === 'player.vimeo.com' && parts[0] === 'video') return parts[1] || ''
      if (host === 'vimeo.com') return (parts[0] === 'video' ? parts[1] : parts[0]) || ''
    } catch { /* URL として読めないものは対象外 */ }
    return ''
  }

  function localUrl(value) {
    if (!useLocalVideos()) return null
    const path = LOCAL_VIDEOS[vimeoId(value)]
    return path ? siteRoot() + path : null
  }

  function injectStyle() {
    if (document.getElementById('meguru-local-video-style')) return
    const style = document.createElement('style')
    style.id = 'meguru-local-video-style'
    style.textContent = 'iframe[data-meguru-local-video]{display:none!important}'
      + '.meguru-local-video{position:absolute;z-index:1;inset:0;display:block;width:100%;height:100%;border:0;background:#050c12;object-fit:contain}'
      + '.meguru-local-video[hidden]{display:none}'
    document.head.appendChild(style)
  }

  class Player {
    constructor(element, source) {
      const src = localUrl(source || element?.dataset?.vimeoEmbed || element?.getAttribute?.('src'))
      if (!element || !src) throw new Error('同梱動画が見つかりません')
      injectStyle()
      this.element = element
      this.listeners = new Map()
      const video = document.createElement('video')
      video.className = 'meguru-local-video'
      video.playsInline = true
      video.setAttribute('playsinline', '')
      video.preload = 'metadata'
      video.disablePictureInPicture = true
      video.setAttribute('aria-label', element.getAttribute('title') || '学びの動画')
      video.src = src
      video.hidden = element.hidden
      this.video = video
      element.dataset.meguruLocalVideo = 'true'
      element.insertAdjacentElement('afterend', video)
      // ページ側は iframe の hidden を切り替えるので、動画にも同じ状態を写す
      this.observer = new MutationObserver(() => { video.hidden = element.hidden })
      this.observer.observe(element, { attributes: true, attributeFilter: ['hidden'] })
      video.addEventListener('click', () => { if (video.paused) void this.play().catch(() => {}); else void this.pause() })
      const payload = () => {
        const duration = Number.isFinite(video.duration) ? video.duration : 0
        return { seconds: video.currentTime, duration, percent: duration ? video.currentTime / duration : 0 }
      }
      // playing・waiting は、Vimeo の playing・bufferstart と同じ名前で知らせる（映像が動きだした・読みこみ待ちになった）
      const forward = { play: 'play', playing: 'playing', waiting: 'bufferstart', pause: 'pause', timeupdate: 'timeupdate', ended: 'ended', seeked: 'seeked', loadedmetadata: 'loaded', volumechange: 'volumechange', error: 'error' }
      for (const [domEvent, name] of Object.entries(forward)) {
        video.addEventListener(domEvent, () => this.emit(name, payload()))
      }
      this.readyPromise = new Promise((resolve, reject) => {
        if (video.readyState >= 1) resolve()
        video.addEventListener('loadedmetadata', () => resolve(), { once: true })
        video.addEventListener('error', () => reject(new Error('動画を読み込めませんでした')), { once: true })
      })
      this.readyPromise.catch(() => {})
    }

    emit(name, data) {
      for (const callback of this.listeners.get(name) || []) {
        try { callback(data) } catch (error) { console.error(error) }
      }
    }

    on(name, callback) {
      if (!this.listeners.has(name)) this.listeners.set(name, new Set())
      this.listeners.get(name).add(callback)
    }

    off(name, callback) {
      if (!callback) this.listeners.delete(name)
      else this.listeners.get(name)?.delete(callback)
    }

    ready() { return this.readyPromise }
    async play() { await this.video.play() }
    async pause() { this.video.pause() }
    async getCurrentTime() { return this.video.currentTime }
    async setCurrentTime(seconds) {
      const target = Math.max(0, Number(seconds) || 0)
      await this.readyPromise.catch(() => {})
      this.video.currentTime = Number.isFinite(this.video.duration) ? Math.min(target, this.video.duration) : target
      return this.video.currentTime
    }
    async getDuration() { await this.readyPromise.catch(() => {}); return Number.isFinite(this.video.duration) ? this.video.duration : 0 }
    async getPaused() { return this.video.paused }
    async getEnded() { return this.video.ended }
    async getVolume() { return this.video.volume }
    async setVolume(value) { this.video.volume = Math.min(1, Math.max(0, Number(value) || 0)); return this.video.volume }
    async getMuted() { return this.video.muted }
    async setMuted(value) { this.video.muted = Boolean(value); return this.video.muted }

    async destroy() {
      this.observer.disconnect()
      this.listeners.clear()
      this.video.pause()
      this.video.removeAttribute('src')
      this.video.load()
      this.video.remove()
      delete this.element.dataset.meguruLocalVideo
    }
  }

  window.MeguruLocalVideo = { localUrl, vimeoId, Player }
})()
