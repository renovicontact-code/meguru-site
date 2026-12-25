// AIアシスタントのセリフの声。声はサイトの持ち主が用意したもの（2026-12-19 に受けとった「02_書き出し」。女性C・元気、36 本）。
// 使う場面ごとに、1 つのファイルにまとめてある（tools/ai-voice/voice.py で書き出す。どの声をどのセリフに使うかは tools/ai-voice/lines.csv）。
//   scene2：物語のシーン2（画面の中の AIアシスタント）、first：動画サイトの最初の動画への案内、tier：中級・上級の獲得の案内
// 2026-12-25 に受けとった 2 回目の「02_書き出し」（女性C・元気、25 本）で、中級・上級の案内の、金融資産のほかの資産を案内する行と、クイズの獲得条件の行にも声がついた。
//   ほかの資産の行の声は、資産ごとのファイル（ai-voice-tier-human.mp3 など）に分けてある（案内がその資産を指したときだけ読みこむ）。
// 声は、画面のセリフの文字が録音した台本と同じときだけ鳴らす（文字を書きかえた行は、声なしで出る）。
// 名前・動画の題名が入るセリフは、声では名前を呼ばない（「ようこそ。」「あなた」）。台本では {name}・{title} と書き、いまの名前と題名を入れて画面の文字とくらべる。
// 鳴らすのは story-audio.js の playVoice（オープニングの声と同じ大きさ。音のオン・オフに従う）。
// クイズの声（2026-12-20 に受けとった「クイズ案内_ラジオ音声_18本」・「エコー_記述式とクイズ結果_ラジオ音声20本」・「エコー_次のページ_ラジオ音声3本」）は、画面の文字とはくらべない。動画サイトのクイズ（video-site-ui.js）が、
// 場面（はじめ・記述式・結果 など）ごとに、録音した数本からランダムに選んで鳴らす（同じ場面で、すぐ前と同じ声は続けない）。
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
        "「続きから再生する」を押して、動画を再生してください。": [60.89, 4.12],
      },
    },
    tier: {
      file: 'ai-voice-tier.mp3',
      parts: {
        human: 'ai-voice-tier-human.mp3',
        relation: 'ai-voice-tier-relation.mp3',
        experience: 'ai-voice-tier-experience.mp3',
      },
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
        "初級まで獲得した動画が「人的資産」の中にあります。": [0.4, 4.27, 'human'],
        "初級まで獲得した動画が「関係資産」の中にあります。": [0.4, 4.17, 'relation'],
        "初級まで獲得した動画が「経験資産」の中にあります。": [0.4, 4.18, 'experience'],
        "中級まで獲得した動画が「人的資産」の中にあります。": [5.07, 4.24, 'human'],
        "中級まで獲得した動画が「関係資産」の中にあります。": [4.97, 4.23, 'relation'],
        "中級まで獲得した動画が「経験資産」の中にあります。": [4.98, 4.23, 'experience'],
        "「人的資産の動画へ進む」を押してください。": [9.71, 3.38, 'human'],
        "「関係資産の動画へ進む」を押してください。": [9.6, 3.34, 'relation'],
        "「経験資産の動画へ進む」を押してください。": [9.61, 3.11, 'experience'],
        "光っている「人的資産」を押して、手前に回してください。": [13.49, 4.19, 'human'],
        "光っている「関係資産」を押して、手前に回してください。": [13.34, 4.26, 'relation'],
        "光っている「経験資産」を押して、手前に回してください。": [13.12, 4.3, 'experience'],
        "ここには、ご案内する動画がありません。「資産を選びなおす」を押して、「人的資産」を選んでください。": [18.08, 7.66, 'human'],
        "ここには、ご案内する動画がありません。「資産を選びなおす」を押して、「関係資産」を選んでください。": [18.0, 7.69, 'relation'],
        "ここには、ご案内する動画がありません。「資産を選びなおす」を押して、「経験資産」を選んでください。": [17.82, 7.71, 'experience'],
        "中級・上級の学びのページは、クイズに答えて獲得します。": [66.89, 4.64],
        "動画の下の「中級のクイズに答える」からも、クイズを始められます。": [71.93, 5.18],
        "動画の下の「上級のクイズに答える」からも、クイズを始められます。": [77.51, 5.23],
        "中級は、中級のクイズ（選択式3問・記述式1問）に答えると獲得できます。": [83.14, 3.97],
        "上級は、中級のあと、上級のクイズに答えると獲得できます。": [87.51, 5.28],
        "中級は獲得済みです。上級は、上級のクイズ（選択式3問・記述式1問）に答えると獲得できます。": [93.19, 6.15],
        "正解の数は、獲得の条件ではありません。4問すべてに答えて提出すると、獲得できます。": [99.74, 7.73],
        "「中級のクイズに答える」を押すと、クイズが始まります。": [107.87, 4.07],
        "「上級のクイズに答える」を押すと、クイズが始まります。": [112.34, 4.17],
      },
    },
  }
  // ▲ 声の表

  // ▼ クイズの声の表（tools/ai-voice/voice.py --quiz が書く。手で書きかえない）。場面 → 声のファイルと、[ファイルの中の頭の秒, 長さ, セリフ（テロップに出す文字）] の並び
  const QUIZ = {
    'start-1': {
      file: 'ai-voice-quiz-1.mp3',
      lines: [
        [0.4, 5.11, "お疲れ様でした。動画の内容を、クイズでふり返りましょう。"],
        [5.91, 3.13, "学んだことを、クイズで確かめてみましょう。"],
        [9.44, 3.19, "覚えているうちに、クイズでふり返りましょう。"],
        [13.03, 5.33, "動画のポイント、覚えていますか？クイズで確かめてみましょう。"],
        [18.76, 3.32, "さあ、学んだことをクイズでおさらいしましょう。"],
      ],
    },
    'start-story': {
      file: 'ai-voice-quiz-1.mp3',
      lines: [
        [22.48, 5.61, "はじめてのクイズです。答えるだけで、学びのページが手に入りますよ。"],
      ],
    },
    'start-2': {
      file: 'ai-voice-quiz-2.mp3',
      lines: [
        [0.4, 4.73, "中級のクイズです。もう一歩、深くふり返りましょう。"],
        [5.53, 4.72, "中級に挑戦ですね。少し考える問題もありますよ。"],
        [10.65, 4.92, "中級のクイズです。学びを、もう一段深めていきましょう。"],
        [15.97, 5.04, "ここからは中級です。ポイントを思い出しながら答えてみましょう。"],
        [21.41, 5.09, "中級のクイズです。落ち着いて、ひとつずつ考えてみましょう。"],
      ],
    },
    'start-3': {
      file: 'ai-voice-quiz-3.mp3',
      lines: [
        [0.4, 4.81, "上級のクイズです。学びを、自分の言葉にしていきましょう。"],
        [5.61, 4.59, "いよいよ上級ですね。ここまでの学びを生かしてみましょう。"],
        [10.6, 4.7, "上級のクイズです。じっくり考えて、答えてみてください。"],
        [15.7, 5.66, "上級に挑戦です。学んだことを、自分の暮らしに重ねてみましょう。"],
        [21.76, 4.99, "上級のクイズです。ここまで来たあなたなら、きっと大丈夫。"],
      ],
    },
    'next': {
      file: 'ai-voice-quiz.mp3',
      lines: [
        [0.4, 2.79, "続けて、次のページのクイズです。"],
        [3.59, 3.87, "いい調子です。次のページのクイズにいきましょう。"],
        [7.86, 4.47, "さあ、次のページです。この調子で答えていきましょう。"],
        [12.73, 3.86, "次のページのクイズです。このまま進めていきましょう。"],
        [16.99, 3.48, "続いて、次のページのクイズに答えてみましょう。"],
      ],
    },
    'written': {
      file: 'ai-voice-quiz.mp3',
      lines: [
        [20.87, 5.5, "最後は記述式です。正解はないので、自由に書いてみてください。"],
        [26.77, 4.29, "最後の問題です。あなたの言葉で、書いてみましょう。"],
        [31.46, 4.9, "最後は記述式。思ったことを、そのまま書いてみてください。"],
        [36.76, 4.57, "最後の問題です。うまく書こうとしなくて大丈夫ですよ。"],
        [41.73, 4.42, "最後は記述式です。ひと言だけでも、書いてみましょう。"],
      ],
    },
    'result-all': {
      file: 'ai-voice-quiz-result.mp3',
      lines: [
        [0.4, 3.27, "全問正解です。すばらしいですね。"],
        [4.07, 4.96, "すごい、全問正解。しっかり身についていますね。"],
        [9.43, 2.63, "全問正解、おめでとうございます。"],
        [12.46, 4.12, "3問とも正解です。よく理解できていますね。"],
        [16.98, 3.74, "パーフェクトです。この調子で続けていきましょう。"],
      ],
    },
    'result-some': {
      file: 'ai-voice-quiz-result.mp3',
      lines: [
        [21.12, 4.6, "お疲れ様でした。解説で、ポイントを確かめておきましょう。"],
        [26.12, 5.02, "よくがんばりました。まちがえたところは、解説を見ておきましょう。"],
        [31.54, 4.38, "いい調子です。解説を読んで、理解を深めましょう。"],
        [36.32, 4.85, "お疲れ様でした。正解と解説を、もう一度見ておきましょう。"],
        [41.57, 4.99, "あと少しでしたね。解説を読めば、もっと身につきますよ。"],
      ],
    },
    'result-none': {
      file: 'ai-voice-quiz-result.mp3',
      lines: [
        [46.96, 4.11, "大丈夫。解説を読めば、ちゃんと身につきますよ。"],
        [51.47, 4.69, "気にしなくて大丈夫です。解説で、いっしょに確かめましょう。"],
        [56.56, 5.16, "まちがえたところこそ、学びのチャンスです。解説を見てみましょう。"],
        [62.12, 4.92, "お疲れ様でした。解説を読んで、もう一度ふり返ってみましょう。"],
        [67.44, 4.91, "ここからが本番です。解説で、ポイントを押さえておきましょう。"],
      ],
    },
  }
  // ▲ クイズの声の表

  const fileOf = (group) => GROUPS[group] ? new URL(GROUPS[group].file, base).href : ''
  // 金融資産のほかの資産を案内する行の声は、資産ごとのファイルにある（その資産を指したときだけ読みこむ）
  const PART_OF_ASSET = { '人的資産': 'human', '関係資産': 'relation', '経験資産': 'experience' }
  const partFile = (group, part) => {
    const file = GROUPS[group]?.parts?.[part]
    return file ? new URL(file, base).href : ''
  }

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
      if (template === shown || fill(template, vars) === shown) {
        const src = line[2] ? partFile(group, line[2]) : fileOf(group)
        return src ? { src, head: line[0], length: line[1] } : null
      }
    }
    return null
  }

  // 声のファイルを先に読みこんでおく（音声の経路は作らないので、操作の前でもよい）。
  // asset：案内が指している資産（「人的資産」など）。その資産の行の声のファイルも読みこむ
  function preload(group, asset) {
    const src = fileOf(group)
    if (src) window.MeguruStory?.preloadSprite?.(src)
    const part = PART_OF_ASSET[asset]
    const extra = part ? partFile(group, part) : ''
    if (extra) window.MeguruStory?.preloadSprite?.(extra)
  }

  // セリフの声を頭から鳴らす。声がない・鳴らせないときは null（options.onEnd は呼ばない）。
  // 鳴らしはじめたら、鳴りおえたとき（鳴らせなかったときも）に options.onEnd を 1 回呼ぶ。stop() で止めたときは呼ばない
  function play(group, text, vars, options = {}) {
    const line = find(group, text, vars)
    const playVoice = window.MeguruStory?.playVoice
    if (!line || typeof playVoice !== 'function') return null
    return playVoice(line.src, line.head, line.length, options)
  }

  // クイズの声：場面ごとに、すぐ前に鳴らした声（このタブのあいだ覚えておく）
  const QUIZ_LAST_KEY = 'meguru-quiz-voice-last-v1'
  function readQuizLast() {
    try {
      const value = JSON.parse(window.sessionStorage.getItem(QUIZ_LAST_KEY) || '{}')
      return value && typeof value === 'object' ? value : {}
    } catch {
      return {}
    }
  }

  // その場面の声があるか
  const hasQuiz = (kind) => Boolean(QUIZ[kind]?.lines.length)

  // その場面の声のファイルを先に読みこんでおく（kinds：場面の並び。声のない場面は飛ばす）
  function preloadQuiz(kinds = []) {
    for (const kind of kinds) {
      const entry = QUIZ[kind]
      if (entry) window.MeguruStory?.preloadSprite?.(new URL(entry.file, base).href)
    }
  }

  // その場面のセリフを 1 本選んで、声を鳴らす。戻り値：{ text：セリフ（テロップに出す）, voice：止めるための手がかり（音を消しているときなど、鳴らせないときは null） }。
  // その場面のセリフがないときは null。options は play と同じ（onEnd は声が鳴りおえたとき・間に合わなかったときに呼ぶ）。
  // 音を消していても選んだことは覚える（テロップの文字も、すぐ前と同じものを続けない）
  function playQuiz(kind, options = {}) {
    const entry = QUIZ[kind]
    const count = entry?.lines.length || 0
    if (!count) return null
    const last = readQuizLast()
    const previous = Number.isInteger(last[kind]) ? last[kind] : -1
    let index = Math.floor(Math.random() * count)
    if (count > 1 && index === previous) index = (index + 1 + Math.floor(Math.random() * (count - 1))) % count
    const [head, length, text] = entry.lines[index]
    const playVoice = window.MeguruStory?.playVoice
    const voice = typeof playVoice === 'function' ? playVoice(new URL(entry.file, base).href, head, length, options) || null : null
    last[kind] = index
    try { window.sessionStorage.setItem(QUIZ_LAST_KEY, JSON.stringify(last)) } catch { /* 覚えられなくても続ける */ }
    return { text: text || '', voice }
  }

  window.MeguruAiVoice = Object.freeze({ find, preload, play, hasQuiz, preloadQuiz, playQuiz })
})()
