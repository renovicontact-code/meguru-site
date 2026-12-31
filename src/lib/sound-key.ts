// 効果音の高さを、いま流れている BGM の音階に合わせる。仕組みと決まりは public/meguru/sound-key.js（index.html が先に読みこむ）
type BgmSource = HTMLMediaElement | { readonly src: string; readonly currentTime: number; readonly paused: boolean }

declare global {
  interface Window {
    meguruSoundKey?: { follow: (source: BgmSource) => unknown; tune: (frequency: number, home?: number) => number }
  }
}

/** BGM を鳴らすところで、一度だけ呼ぶ */
export const followBgm = (source: BgmSource) => { window.meguruSoundKey?.follow(source) }

/** 効果音の周波数を、いまの曲に合う高さにする。home：フレーズがもともと何の音階か（0＝ド … 11＝シ）。二重に通さない */
export const tune = (frequency: number, home = 0) => window.meguruSoundKey?.tune(frequency, home) ?? frequency
