// 効果音の高さを、いま流れている BGM の音階に合わせる（2026-12-31 の依頼：「どこを押しても、曲とぶつからない音」）。
// ・BGM を鳴らすところは、最初に一度 follow(audio) を呼ぶ
// ・高さのある効果音を鳴らすところは、周波数を tune(周波数) に通してから鳴らす。空気の音・紙の音など、高さのない音には要らない
// ・BGM を足した・差し替えたときは tools/sound-key/analyze.py の TRACKS に書いて実行しなおす（下の表が書きかわる）
// トップページのアプリ（src/lib/sound-key.ts）、物語の場面、動画サイト、チャットの小窓が、同じこのファイルを使う。
window.meguruSoundKey ||= (() => {
  'use strict'

  // 曲ごとの、2 秒ごとの音階（文字は、5 音の音階のいちばん下の音。小文字は半音上：d＝ド♯、e＝ミ♭、g＝ファ♯、a＝ラ♭、b＝シ♭）
  const STEP = 2
  const LETTERS = 'CdDeEFgGaAbB'
  const TRACKS = {
    // TABLE-START
    'echo-sumika-jazz': 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADDDDDDDAAAAAAAAAAAAAAADDDDDDAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCGGGGGFFFFFFFGGGGFFFFFFFFFGGGGGGGFFFFFFFFFFFCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCGGGGCCCCCbbGGGGGGGGGGGGGGGGGGGGGGGCCCCCCCCCCCCCCCCCCGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGGEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEAAAAAAAAAaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaggggaaaaaaaaa',
    'learning-book-01': 'DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDGGGGGGGGGGGG',
    'learning-book-02': 'bbbbbbbbbbbbeeeeFFFFFFFFeeeeeFFFFFFbbbbbbbbbbbbbbbbbbbFFFFFFbbbbbbbbbbbbbbbbbbbbFFFFFFFFFF',
    'learning-book-03': 'gggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggggg',
    'scene1-bgm': 'DDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDDD',
    'scene2-bgm': 'bbbbbbbbbbbbbbbbbbbbbbbbeeeeeeeeeeeeeeebbbbbbbbbbbbbbbbbbbbbbbeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
    'scene3-bgm': 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
    'scene4-bgm': 'FFCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC',
    'scene6-bgm': 'GGGGGGFFFbbbbbbbbbCCCCCCCCCCbbbbbbbbCCCCCCCCCCCCCCCFFFFFFFCCCCCCCbbbbeeeFFFGGGGGG',
    'egg-receive-bgm': 'GGGGGGGbbbbbbbbbbbCCCCCCCCCCbbbbbbbbCCCCCCCCCCCCCCCFFFFFFFCCCCCCCbbbbeeeFFFGGGGGG',
    'opening-movie': 'FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF',
    // TABLE-END
  }
  // 5 音の音階（ド・レ・ミ・ソ・ラ）。効果音は、もともとこの音階で書いてある
  const SCALE = [0, 2, 4, 7, 9]
  const degree = (root, index) => root + SCALE[((index % 5) + 5) % 5] + 12 * Math.floor(index / 5)

  const playing = new Set()
  // BGM の audio 要素か、{ src, currentTime, paused } を返すもの（Web Audio で鳴らす曲）を覚える
  function follow(source) {
    playing.add(source)
    return source
  }

  // いま流れている曲の音階（0〜11）。流れていなければ null
  function rootHere() {
    for (const source of playing) {
      const { currentSrc, src, currentTime, paused } = source
      const roots = !paused && TRACKS[decodeURIComponent(String(currentSrc || src || '').split(/[?#]/)[0].split('/').pop()).replace(/\.\w+$/, '')]
      // 今からの 2 秒に合わせるので、少し先を見る
      if (roots) return LETTERS.indexOf(roots[Math.min(roots.length - 1, Math.floor((currentTime + STEP / 4) / STEP))])
    }
    return null
  }

  // 小窓の中では、外側のページの曲も見る
  function root() {
    for (let view = window; ; view = view.parent) {
      try {
        const found = view.meguruSoundKey?.rootHere()
        if (found !== null && found !== undefined) return found
      } catch { return null }
      if (view === view.parent) return null
    }
  }

  // 音階から音階への読みかえ：段の並びはそのままに、全体の動きがいちばん小さくなる段から始める（音の動きは最大で 1 音半）
  function shift(from, to) {
    const cost = (offset) => SCALE.reduce((sum, _, index) => sum + Math.abs(degree(to, index + offset) - degree(from, index)), 0)
    return Array.from({ length: 21 }, (_, index) => index - 10).reduce((best, offset) => (cost(offset) < cost(best) ? offset : best))
  }

  /**
   * 効果音の周波数を、いまの曲に合う高さにして返す。曲が流れていなければ、そのまま返す。
   * home：その効果音のフレーズが、もともと何の音階で書いてあるか（0＝ド … 11＝シ）。和音の形を保つために使う。
   * 一度通した周波数を、もう一度通さないこと（別の段へ動いてしまう）
   */
  function tune(frequency, home = 0) {
    const to = root()
    if (to === null || !(frequency > 0)) return frequency
    const note = 69 + 12 * Math.log2(frequency / 440)
    // もとの音階の、いちばん近い段
    let index = Math.floor((note - home) / 12) * 5
    while (degree(home, index + 1) <= note) index += 1
    const low = degree(home, index)
    if ((note - low) / (degree(home, index + 1) - low) >= .5) index += 1
    return 440 * 2 ** ((degree(to, index + shift(home, to)) - 69) / 12)
  }

  return { follow, tune, rootHere }
})()
