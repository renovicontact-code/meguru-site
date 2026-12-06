import { siteUrl } from '@/lib/site-root'

// 配信先によっては外部サイト（Vimeo）の埋め込みを表示できないため、
// サイトに同梱した MP4 があれば <video> で再生する（public/meguru/local-video.js と同じ対応表）。
const LOCAL_VIDEOS: Record<string, string> = {
  '1201818908': 'videos/vimeo-1201818908.mp4',
  '1247914285': 'videos/vimeo-1247914285.mp4',
}

export function vimeoVideoId(value: string): string {
  try {
    const url = new URL(value, window.location.href)
    const host = url.hostname.replace(/^www\./, '')
    const parts = url.pathname.split('/').filter(Boolean)
    if (host === 'player.vimeo.com' && parts[0] === 'video') return parts[1] || ''
    if (host === 'vimeo.com') return (parts[0] === 'video' ? parts[1] : parts[0]) || ''
  } catch {
    // URL として読めないものは対象外
  }
  return ''
}

export function localVideoUrl(value: string): string | null {
  const path = LOCAL_VIDEOS[vimeoVideoId(value)]
  return path ? siteUrl(path) : null
}
