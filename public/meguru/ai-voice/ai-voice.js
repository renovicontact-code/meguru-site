// AIアシスタントのセリフの声。声はサイトの持ち主が用意したもの（2026-12-19 に受けとった「02_書き出し」。女性C・元気、36 本）。
// 使う場面ごとに、1 つのファイルにまとめてある（tools/ai-voice/voice.py で書き出す。どの声をどのセリフに使うかは tools/ai-voice/lines.csv）。
//   scene2：物語のシーン2（画面の中の AIアシスタント）、first：動画サイトの最初の動画への案内、tier：中級・上級の獲得の案内
// 声は、画面のセリフの文字が録音した台本と同じときだけ鳴らす（文字を書きかえた行や、金融資産のほかの資産を案内する行は、声なしで出る）。
// 名前・動画の題名が入るセリフは、声では名前を呼ばない（「ようこそ。」「あなた」）。台本では {name}・{title} と書き、いまの名前と題名を入れて画面の文字とくらべる。
// 鳴らすのは story-audio.js の playVoice（オープニングの声と同じ大きさ。音のオン・オフに従う）。
(() => {
  'use strict'

  const base = document.currentScript?.src || window.location.href

  // ▼ 声の表（tools/ai-voice/voice.py が書く。手で書きかえない）。セリフ → [ファイルの中の頭の秒, 長さ]
  const GROUPS = {
    scene2: {
      file: 'ai-voice-scene2.mp3',
      lines: {
        "...プレイヤー認証完了。": [0.4, 1.78],
        "ようこそ、{name}様": [2.58, 0.75],
        "{name}様のためにある方から動画が届いています。": [3.73, 3.31],
      },
    },
    first: {
      file: 'ai-voice-first.mp3',
      lines: {
        "ようこそ、{name}様。届いた動画を再生するまで、ご案内します。": [0.4, 4.59],
        "届いた動画は「金融資産」の中にあります。": [5.39, 3.29],
        "「金融資産の動画へ進む」を押してください。": [9.08, 3.4],
        "光っている「金融資産」を押して、手前に回してください。": [12.88, 4.01],
        "ここに、届いた動画はありません。「資産を選びなおす」を押して、「金融資産」を選んでください。": [17.29, 7.66],
        "検索の条件で、届いた動画が隠れています。「条件をクリア」を押してください。": [25.35, 7.19],
        "ここが「金融資産」の動画一覧です。": [32.94, 3.08],
        "いま再生できるのは「{title}」の1本だけです。": [36.42, 2.8],
        "いま再生できるのは、この中の1本だけです。": [39.62, 3.62],
        "光っている見出しを押して、一覧を開いてください。": [43.64, 3.69],
        "光っている動画を押してください。": [47.73, 2.13],
        "これが、{name}様に届いた動画です。": [50.26, 2.58],
        "「再生する」を押して、動画を再生してください。": [53.24, 3.55],
        "動画を準備しています。少しお待ちください。": [57.19, 3.3],
      },
    },
    tier: {
      file: 'ai-voice-tier.mp3',
      lines: {
        "{name}様、学びのページの中級・上級が解放されました。": [0.4, 4.1],
        "初級まで獲得した動画が「金融資産」の中にあります。": [4.9, 4.08],
        "中級まで獲得した動画が「金融資産」の中にあります。": [9.38, 4.08],
        "「金融資産の動画へ進む」を押してください。": [13.86, 3.26],
        "光っている「金融資産」を押して、手前に回してください。": [17.52, 3.89],
        "ここには、ご案内する動画がありません。「資産を選びなおす」を押して、「金融資産」を選んでください。": [21.81, 7.68],
        "検索の条件で、ご案内する動画が隠れています。「条件をクリア」を押してください。": [29.89, 6.72],
        "動画ごとの「ページ」の印は、学びのページの段階です。": [37.01, 4.05],
        "左から初級・中級・上級。獲得した段階に色がつきます。": [41.46, 6.35],
        "光っている見出しを押して、一覧を開いてください。": [48.21, 3.52],
        "初級まで獲得した、光っている動画を押してください。": [52.13, 3.98],
        "中級まで獲得した、光っている動画を押してください。": [56.51, 3.92],
        "「学びのページ」の欄で、この動画の学びのページの獲得条件を確かめられます。": [60.83, 5.66],
      },
    },
  }
  // ▲ 声の表

  const fileOf = (group) => GROUPS[group] ? new URL(GROUPS[group].file, base).href : ''

  // 台本のセリフに、いまの名前と題名を入れたもの
  function fill(template, vars = {}) {
    const name = typeof vars.name === 'string' ? vars.name : ''
    const title = typeof vars.title === 'string' ? vars.title : ''
    return template.split('{name}').join(name).split('{title}').join(title)
  }

  // セリフに合う声。なければ null（名前や題名の入るセリフは、台本に名前と題名を入れて、画面の文字とくらべる）
  function find(group, text, vars) {
    const lines = GROUPS[group]?.lines
    if (!lines) return null
    const shown = String(text || '')
    for (const [template, line] of Object.entries(lines)) {
      if (template === shown || fill(template, vars) === shown) return { src: fileOf(group), head: line[0], length: line[1] }
    }
    return null
  }

  // 声のファイルを先に読みこんでおく（音声の経路は作らないので、操作の前でもよい）
  function preload(group) {
    const src = fileOf(group)
    if (src) window.MeguruStory?.preloadSprite?.(src)
  }

  // セリフの声を頭から鳴らす。声がない・鳴らせないときは null（options.onEnd は呼ばない）。
  // 鳴らしはじめたら、鳴りおえたとき（鳴らせなかったときも）に options.onEnd を 1 回呼ぶ。stop() で止めたときは呼ばない
  function play(group, text, vars, options = {}) {
    const line = find(group, text, vars)
    const playVoice = window.MeguruStory?.playVoice
    if (!line || typeof playVoice !== 'function') return null
    return playVoice(line.src, line.head, line.length, options)
  }

  window.MeguruAiVoice = Object.freeze({ find, preload, play })
})()
