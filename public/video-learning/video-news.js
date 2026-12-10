// 動画サイトを開いたら、いまある動画をすべて「見た」にする（すみかの「動画で学習する」の新着表示を消す）。
// 数え方は src/lib/video-news.ts と同じ（localStorage「meguru-video-seen-v1」）。
(() => {
  try {
    const api = window.MeguruVideoSite
    if (!api) return
    const ids = api.read().tasks.map((task) => String(task.id))
    let seen = []
    try { seen = JSON.parse(localStorage.getItem('meguru-video-seen-v1') || 'null')?.ids || [] } catch { seen = [] }
    const merged = Array.from(new Set([...seen.map(String), ...ids]))
    localStorage.setItem('meguru-video-seen-v1', JSON.stringify({ ids: merged, at: new Date().toISOString() }))
  } catch { /* 記録できなくても動画サイトはそのまま使える */ }
})()
