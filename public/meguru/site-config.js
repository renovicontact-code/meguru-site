// サイト全体の設定。公開先によって変えたい値だけをここに置く。
// （このファイルを書き換えるだけで反映される。ビルドのやり直しは不要）
window.MEGURU_SITE_CONFIG = Object.freeze(Object.assign({
  // 学びの動画（Vimeo）の再生方法
  //   'vimeo' … Vimeo の埋め込みプレーヤーで再生する。通常の Web 公開はこちら（既定）
  //   'local' … public/videos/ に置いた MP4 を <video> で再生する。
  //             外部サイトの埋め込みを表示できない公開先（Claude のアーティファクトなど）や、
  //             オフラインで確認したいときに使う。対応表は meguru/local-video.js にある
  videoSource: 'vimeo',
}, window.MEGURU_SITE_CONFIG || {}))
