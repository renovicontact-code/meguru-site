// 「動画で学習する」の新着：動画会員サイトのタスク（動画）のうち、まだ見ていないものの数。
// はじめて数えるときは、その時点の動画をすべて「見た」として覚え、あとから増えた動画だけを新着にする。
// 動画サイト（public/video-learning/）を開くと、その時点の動画をすべて「見た」にする（video-news.js）。
import { videoSite } from './video-site'

const SEEN_KEY = 'meguru-video-seen-v1'

function currentVideoIds(): string[] | null {
  try {
    return videoSite().read().tasks.map((task) => String(task.id))
  } catch {
    return null
  }
}

export function newVideoCount(): number {
  const ids = currentVideoIds()
  if (!ids) return 0
  let seen: string[] | null = null
  try { seen = JSON.parse(localStorage.getItem(SEEN_KEY) || 'null')?.ids ?? null } catch { seen = null }
  if (!Array.isArray(seen)) {
    try { localStorage.setItem(SEEN_KEY, JSON.stringify({ ids, at: new Date().toISOString() })) } catch { /* 数えられないときは新着なし */ }
    return 0
  }
  const known = new Set(seen.map(String))
  return ids.filter((id) => !known.has(id)).length
}
