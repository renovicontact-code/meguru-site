import { publishContent } from './account'

export const VIDEO_LEARNING_STORAGE_KEY = 'meguru-video-learning-v1'
export const VIDEO_PLAYBACK_STORAGE_KEY = 'meguru-video-playback-v1'
export const DEFAULT_VIDEO_LEARNING_URL = 'https://vimeo.com/1201818908/39b40b2d27?share=copy&fl=sv&fe=ci'

export function vimeoEmbedUrl(value: string): string | null {
  const input = value.trim()
  if (!input) return null
  try {
    const url = new URL(input)
    if (url.protocol !== 'https:') return null
    const host = url.hostname.toLowerCase()
    const parts = url.pathname.split('/').filter(Boolean)
    let id = ''
    let hash = ''
    if (host === 'player.vimeo.com') {
      if (parts[0] !== 'video' || !/^\d+$/.test(parts[1] || '')) return null
      id = parts[1]
      hash = url.searchParams.get('h')?.trim() ?? ''
    } else if (host === 'vimeo.com' || host === 'www.vimeo.com') {
      const idIndex = parts[0] === 'video' ? 1 : 0
      id = parts[idIndex] || ''
      if (!/^\d+$/.test(id)) return null
      hash = parts[idIndex + 1]?.trim() || url.searchParams.get('h')?.trim() || ''
    } else {
      return null
    }
    if (hash && !/^[a-z0-9]+$/i.test(hash)) return null
    const params = new URLSearchParams({
      playsinline: '1',
      // Vimeo の再生・音量ボタンを表示する。Safari などでは動画の中を直接タップしないと
      // 音声つきで再生できず（自動で消音される）、ボタンがないと音を戻せないため。
      controls: '1',
      title: '0',
      byline: '0',
      portrait: '0',
      keyboard: '0',
      fullscreen: '0',
      pip: '0',
    })
    if (hash) params.set('h', hash)
    return `https://player.vimeo.com/video/${id}?${params.toString()}`
  } catch {
    return null
  }
}

export function loadVideoLearningUrl(): string {
  try {
    const saved = JSON.parse(localStorage.getItem(VIDEO_LEARNING_STORAGE_KEY) || 'null')
    return saved && typeof saved.vimeoUrl === 'string' ? saved.vimeoUrl : DEFAULT_VIDEO_LEARNING_URL
  } catch {
    return DEFAULT_VIDEO_LEARNING_URL
  }
}

export function hasVideoPlaybackResume(): boolean {
  try {
    const url = loadVideoLearningUrl()
    if (!url || !vimeoEmbedUrl(url)) return false
    const saved = JSON.parse(localStorage.getItem(VIDEO_PLAYBACK_STORAGE_KEY) || '{}')
    if (saved.url !== url || saved.status === 'ended') return false
    const currentTime = Number(saved.currentTime)
    const duration = Number(saved.duration)
    if (!Number.isFinite(currentTime) || currentTime <= 0) return false
    return !Number.isFinite(duration) || duration <= 0 || currentTime < duration - 0.1
  } catch {
    return false
  }
}

/** この端末に保存できなかったとき（サーバーへの保存の失敗と見分けるため） */
export class VideoLearningLocalSaveError extends Error {}

export type VideoLearningSaveResult = {
  vimeoUrl: string
  /** サーバーに保存し、全員の画面に配った（会員機能のない開発環境では false） */
  shared: boolean
}

// 全体管理の「シーン2の動画設定」。会員機能があるときは、先にサーバーへ保存して全員に配り
// （会員は次にページを開いたときに受け取る）、保存できたらこの端末にも書く。
// サーバーに断られたときは、この端末の設定も変えない（自分の画面だけ違う動画になるのを避ける）
export async function saveVideoLearningUrl(value: string): Promise<VideoLearningSaveResult> {
  const vimeoUrl = value.trim()
  if (vimeoUrl && !vimeoEmbedUrl(vimeoUrl)) {
    throw new Error('Vimeoの動画URLをhttps形式で入力してください。')
  }
  const published = await publishContent('video-learning', { vimeoUrl })
  try {
    localStorage.setItem(VIDEO_LEARNING_STORAGE_KEY, JSON.stringify({ vimeoUrl, updatedAt: new Date().toISOString() }))
  } catch {
    throw new VideoLearningLocalSaveError('このブラウザに保存できませんでした。')
  }
  if (loadVideoLearningUrl() !== vimeoUrl) throw new VideoLearningLocalSaveError('保存内容を確認できませんでした。')
  return { vimeoUrl, shared: !published.local }
}
