// 動画・音声ファイルの「部分読み込み（Range リクエスト）」に 206 で応える Worker。
//
// Cloudflare の静的アセット配信は Range に対応しておらず、常に 200 でファイル全体を返す。
// iPhone などの Safari は、部分読み込みできない動画・音声を再生できないことがある
// （Cloudflare 公式ドキュメント「Static Assets: Billing and limitations」の Range requests を参照）。
//
// wrangler.jsonc の assets.run_worker_first により、mp4 / webm / mp3 と /api/ のリクエストだけがここを通る。
// ページや画像は Worker を通らず、これまでどおり静的アセットとして直接配信される（無料・無制限）。
// /api/push/ は通知（worker/notify.js）の窓口。朝と夜の通知は Cron（scheduled）から送る。

import { handlePushApi, sendScheduledEcho } from './notify.js'

export { NotifyHub } from './notify.js'

const RANGE_PATTERN = /^bytes=(\d*)-(\d*)$/

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(sendScheduledEcho(event, env))
  },

  async fetch(request, env) {
    const pathname = new URL(request.url).pathname
    if (pathname.startsWith('/api/push/')) return handlePushApi(request, env)
    if (pathname.startsWith('/api/')) return new Response('Not Found', { status: 404 })
    const range = request.headers.get('Range')
    if (request.method !== 'GET' || !range) {
      return withMediaHeaders(await env.ASSETS.fetch(request), request)
    }

    // 静的アセットには Range を外したリクエストでファイル全体を取りに行く
    const headers = new Headers(request.headers)
    headers.delete('Range')
    const asset = await env.ASSETS.fetch(new Request(request.url, { method: 'GET', headers }))
    const match = RANGE_PATTERN.exec(range.trim())
    if (!match || asset.status !== 200 || asset.headers.has('Content-Encoding')) {
      // 複数範囲の指定など対応しない形式は、全体を 200 で返す（HTTP の仕様上も許される）
      return withMediaHeaders(asset, request)
    }

    // Worker からは静的アセットのサイズ（Content-Length）が見えないので、いったん読み込んで切り出す。
    // 対象の動画・音声は最大でも 10 MB 程度なので、メモリ（128 MB）に十分収まる。
    const data = await asset.arrayBuffer()
    const size = data.byteLength
    let start
    let end
    if (match[1] === '') {
      // bytes=-500 … 末尾の 500 バイト
      const suffix = Number(match[2])
      start = suffix ? Math.max(0, size - suffix) : size
      end = size - 1
    } else {
      start = Number(match[1])
      end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1)
    }
    if (start >= size || end < start) {
      return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } })
    }

    const out = new Headers(asset.headers)
    out.set('Content-Range', `bytes ${start}-${end}/${size}`)
    out.set('Accept-Ranges', 'bytes')
    out.delete('Content-Length')
    addCommonHeaders(out, request)
    return new Response(data.slice(start, end + 1), { status: 206, headers: out })
  },
}

function withMediaHeaders(response, request) {
  const copy = new Response(response.body, response)
  if (response.status === 200) copy.headers.set('Accept-Ranges', 'bytes')
  addCommonHeaders(copy.headers, request)
  return copy
}

// public/_headers は Worker が返すレスポンスには適用されないので、同じものをここで付ける
function addCommonHeaders(headers, request) {
  headers.set('X-Content-Type-Options', 'nosniff')
  if (new URL(request.url).hostname.endsWith('.workers.dev')) headers.set('X-Robots-Tag', 'noindex')
}
