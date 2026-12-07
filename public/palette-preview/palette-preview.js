// 配色の比較ページ（仮）。5つの配色で同じ画面を描き、文字と背景の明暗差（WCAG のコントラスト比）を計算して表示する。
// 色の値はこのファイルの PALETTES だけにある。選ばれた案を、あとでサイト全体の色の変数に移す。
;(() => {
  'use strict'

  const ASSET_LABELS = [
    { id: 'financial', label: '金融資産', note: 'お金' },
    { id: 'human', label: '人的資産', note: '健康・時間・スキル' },
    { id: 'relationship', label: '関係資産', note: '人とのつながり' },
    { id: 'experience', label: '経験資産', note: '学び・挑戦' },
  ]

  const PALETTES = [
    {
      id: 'now', tag: '現在', name: '紺の夜空と生成り（今のサイト）',
      concept: '紺の背景に、生成り色の文字と金の飾り。本文もボタンも同じ生成り系なので、どこが押せるかの区別がつきにくい状態です。',
      good: ['夜の世界観がいちばん強い', '本文の明暗差はすでに十分'],
      care: ['主ボタンが本文とほぼ同じ色で、押す場所が目立たない', '4資産の色が淡く、明るい紙の上では見えにくい'],
      shell: '#061426', shellText: '#f2ead2', shellMuted: '#cdc4ae',
      surface: '#0a1c35', surfaceLine: 'rgba(242, 210, 138, .18)',
      text: '#f2ead2', muted: '#cdc4ae',
      primary: '#f0dfad', onPrimary: '#173624',
      secondaryText: '#f2d28a', secondaryLine: 'rgba(242, 210, 138, .45)',
      focus: '#f2d28a', link: '#f2d28a',
      success: '#8bddbb', onSuccess: '#0b2a20',
      locked: '#1b2a3d', lockedText: '#9aa3ad',
      paper: '#f5efdd', paperLine: '#d4c6a5', ink: '#283f39', inkMuted: '#5b6b62', highlight: 'rgba(242, 210, 138, .6)',
      assets: ['#dfc58b', '#8bddbb', '#86d8ff', '#b2aef0'],
      assetsInk: ['#dfc58b', '#8bddbb', '#86d8ff', '#b2aef0'],
    },
    {
      id: 'a', tag: 'A案', name: '夜明けの紺と金',
      concept: '今の夜の世界観はそのまま。金色を「押すボタン」だけに使い、本文は色みのない白に近づけました。学びの書の紙は白に近くし、4資産は紙の上では濃い色に切り替えます。',
      good: ['今の雰囲気を残したまま、押す場所がはっきりする', '4資産が、暗い画面でも紙の上でも同じ色みで見分けられる'],
      care: ['金色を飾りに使える場面が減る（飾りは淡い線だけにする）'],
      shell: '#0b1626', shellText: '#f5f2ea', shellMuted: '#c5cfdb',
      surface: '#14243b', surfaceLine: '#2d4260',
      text: '#f5f2ea', muted: '#c5cfdb',
      primary: '#f2c66d', onPrimary: '#1b1405',
      secondaryText: '#f5f2ea', secondaryLine: '#8da2bd',
      focus: '#7dd3fc', link: '#7dd3fc',
      success: '#5fd3a0', onSuccess: '#06261a',
      locked: '#222e40', lockedText: '#a3adbb',
      paper: '#fbf7ee', paperLine: '#ddd3bf', ink: '#1f2430', inkMuted: '#4a5160', highlight: '#f6dc9a',
      assets: ['#e9c46a', '#5fd3a0', '#62bdf0', '#b4a3ff'],
      assetsInk: ['#8a6200', '#0f7a55', '#1565a8', '#5b45c2'],
    },
    {
      id: 'b', tag: 'B案', name: '深夜のスレートと水色',
      concept: '青みの灰色（スレート）を土台にした、落ち着いた暗い画面。押すボタンは水色にして、世界観の金色とは役割を分けます。いただいた例の #0F172A / #E2E8F0 / #67E8F9 をもとにしています。',
      good: ['画面が落ち着き、長く見ても疲れにくい', '水色のボタンがどの画面でも一目で分かる'],
      care: ['今の金色の温かさは弱くなる', '物語の絵（夕方や金色の光）とは色みが少し離れる'],
      shell: '#0f172a', shellText: '#e2e8f0', shellMuted: '#a3b1c6',
      surface: '#1e293b', surfaceLine: '#334155',
      text: '#e2e8f0', muted: '#a3b1c6',
      primary: '#67e8f9', onPrimary: '#0f172a',
      secondaryText: '#e2e8f0', secondaryLine: '#64748b',
      focus: '#fbbf24', link: '#93c5fd',
      success: '#34d399', onSuccess: '#062a1c',
      locked: '#273244', lockedText: '#9aa8bb',
      paper: '#f7f8fc', paperLine: '#d9dee8', ink: '#1f2937', inkMuted: '#4b5563', highlight: '#bdf3fb',
      assets: ['#fbbf24', '#34d399', '#60a5fa', '#c4a1ff'],
      assetsInk: ['#a16207', '#047857', '#1d4ed8', '#6d28d9'],
    },
    {
      id: 'c', tag: 'C案', name: '朝の紙（明るい画面）',
      concept: 'すべての画面を明るくした案。白に近い背景に濃い文字、押すボタンは深い青緑。いただいた例の #F7F8FC / #1F2937 / #0F766E をもとにしています。',
      good: ['昼間の屋外やスマートフォンでも、いちばん読みやすい', '学ぶ・選ぶ画面が事務的に分かりやすい'],
      care: ['夜空とエコーの物語の雰囲気がいちばん弱くなる', '暗い色の絵が、明るい画面の中で浮きやすい'],
      shell: '#f7f8fc', shellText: '#1f2937', shellMuted: '#4b5563',
      surface: '#ffffff', surfaceLine: '#d9dee8',
      text: '#1f2937', muted: '#4b5563',
      primary: '#0f766e', onPrimary: '#ffffff',
      secondaryText: '#0f766e', secondaryLine: '#7c8a9d',
      focus: '#1d4ed8', link: '#1d4ed8',
      success: '#047857', onSuccess: '#ffffff',
      locked: '#eceef2', lockedText: '#5b6472',
      paper: '#ffffff', paperLine: '#d9dee8', ink: '#1f2937', inkMuted: '#4b5563', highlight: '#c7f0e8',
      assets: ['#a16207', '#047857', '#1d4ed8', '#6d28d9'],
      assetsInk: ['#a16207', '#047857', '#1d4ed8', '#6d28d9'],
    },
    {
      id: 'd', tag: 'D案', name: '夜の庭と明るい読書面',
      concept: '背景（夜の庭）は暗いまま、文字を読むカードと学びの書だけを明るい紙にする組み合わせ。押すボタンは灯りの色（朱色）で、暗い背景と明るいカードのどちらでも目立ちます。',
      good: ['世界観を残しながら、読む文章は明るい紙で読みやすい', '朱色のボタンが金の飾りと混ざらない'],
      care: ['暗い背景と明るいカードの差が大きく、画面がにぎやかに見えやすい', '変更する場所がいちばん多い'],
      shell: '#10202b', shellText: '#f3efe6', shellMuted: '#c9cdd3',
      surface: '#f8f5ee', surfaceLine: '#d8d1c2',
      text: '#1c2230', muted: '#4a5160',
      primary: '#b4441b', onPrimary: '#ffffff',
      secondaryText: '#1c2230', secondaryLine: '#8a8f99',
      focus: '#1d4ed8', link: '#1f5fbf',
      success: '#0f7a55', onSuccess: '#ffffff',
      locked: '#ebe7df', lockedText: '#5f636b',
      paper: '#fbf8f1', paperLine: '#d8d1c2', ink: '#1c2230', inkMuted: '#4a5160', highlight: '#f9d9c4',
      assets: ['#9a6a00', '#0f7a55', '#1f5fbf', '#6b46c1'],
      assetsInk: ['#9a6a00', '#0f7a55', '#1f5fbf', '#6b46c1'],
    },
  ]

  // ─── 色の計算（WCAG 2.x の相対輝度とコントラスト比、見分けやすさは OKLab の距離） ───

  const parse = (hex) => {
    const value = String(hex).trim().replace('#', '')
    return [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16) / 255)
  }
  const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  const luminance = (hex) => {
    const [r, g, b] = parse(hex).map(linear)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const contrast = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
    return (hi + 0.05) / (lo + 0.05)
  }
  const oklab = (hex) => {
    const [r, g, b] = parse(hex).map(linear)
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ]
  }
  const distance = (a, b) => Math.hypot(...oklab(a).map((v, i) => v - oklab(b)[i]))

  const CHECKS = [
    { key: 'body', label: '本文の文字（カードの上）', fg: 'text', bg: 'surface', min: 7, aim: '7:1 以上', group: '①' },
    { key: 'shell', label: '見出し・文字（背景の上）', fg: 'shellText', bg: 'shell', min: 7, aim: '7:1 以上', group: '①' },
    { key: 'paper', label: '学びの書の本文', fg: 'ink', bg: 'paper', min: 7, aim: '7:1 以上', group: '①' },
    { key: 'muted', label: '補足の小さな文字', fg: 'muted', bg: 'surface', min: 4.5, aim: '4.5:1 以上', group: '①' },
    { key: 'button-text', label: '主ボタンの文字', fg: 'onPrimary', bg: 'primary', min: 4.5, aim: '4.5:1 以上', group: '②' },
    { key: 'button-shape', label: '主ボタンの形（周りとの差）', fg: 'primary', bg: 'surface', min: 3, aim: '3:1 以上', group: '②' },
    { key: 'button-hue', label: '主ボタンが本文と別の色に見えるか', type: 'distance', a: 'primary', b: 'text', min: 0.12, aim: '色の差 0.12 以上', group: '②' },
    { key: 'focus', label: 'キーボード操作の枠', fg: 'focus', bg: 'surface', min: 3, aim: '3:1 以上', group: '②' },
    { key: 'locked', label: 'まだ選べない項目の文字', fg: 'lockedText', bg: 'locked', min: 4.5, aim: '4.5:1 以上', group: '②' },
    { key: 'done', label: '完了マークの文字', fg: 'onSuccess', bg: 'success', min: 4.5, aim: '4.5:1 以上', group: '②' },
    { key: 'asset-card', label: '4資産の色（暗い・明るいカードの上）', list: 'assets', bg: 'surface', min: 3, aim: '4色とも 3:1 以上', group: '③④' },
    { key: 'asset-paper', label: '4資産の色（学びの書の図）', list: 'assetsInk', bg: 'paper', min: 3, aim: '4色とも 3:1 以上', group: '③④' },
    { key: 'asset-apart', label: '4資産どうしの見分けやすさ', type: 'spread', list: 'assets', min: 0.1, aim: '色の差 0.1 以上', group: '④' },
  ]

  function evaluate(palette, check) {
    if (check.type === 'distance') {
      const value = distance(palette[check.a], palette[check.b])
      return { value, text: value.toFixed(2), pass: value >= check.min, partial: false }
    }
    if (check.type === 'spread') {
      const colors = palette[check.list]
      let min = Infinity
      colors.forEach((a, i) => colors.slice(i + 1).forEach((b) => { min = Math.min(min, distance(a, b)) }))
      return { value: min, text: `最小 ${min.toFixed(2)}`, pass: min >= check.min, partial: false }
    }
    if (check.list) {
      const values = palette[check.list].map((color) => contrast(color, palette[check.bg]))
      const min = Math.min(...values)
      return { value: min, text: `最小 ${min.toFixed(1)}:1`, pass: min >= check.min, partial: false, values }
    }
    const value = contrast(palette[check.fg], palette[check.bg])
    return { value, text: `${value.toFixed(1)}:1`, pass: value >= check.min, partial: check.min > 4.5 && value >= 4.5 }
  }

  function score(palette) {
    const results = CHECKS.map((check) => evaluate(palette, check))
    return { passed: results.filter((r) => r.pass).length, total: CHECKS.length, results }
  }

  // ─── 画面の部品 ───

  const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

  // 4資産は、色に加えて記号の形と名前でも区別する（色だけに頼らない）
  const ASSET_ICONS = {
    financial: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.6 8.2 12 12.6l3.4-4.4M12 12.6V17M9.2 13.4h5.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    human: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7.6" r="3.6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5 20c.6-4 3.4-6.4 7-6.4s6.4 2.4 7 6.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    relationship: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8.2" cy="12" r="4.6" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="15.8" cy="12" r="4.6" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    experience: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.5 2.5 5.4 5.9.7-4.4 4 1.2 5.8L12 16.5l-5.2 2.9L8 13.6l-4.4-4 5.9-.7Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  }
  const ICON = {
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10-6.5Z" fill="currentColor"/></svg>',
    book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5c2.8-.9 5.5-.6 8 1 2.5-1.6 5.2-1.9 8-1v13c-2.8-.9-5.5-.6-8 1-2.5-1.6-5.2-1.9-8-1Z M12 6.5v13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
    info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 10.5v6M12 7.2v.1" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  }

  const assetChip = (index, onPaper = false) => {
    const asset = ASSET_LABELS[index]
    return `<span class="m-asset" style="--asset:var(--${onPaper ? 'asset-ink' : 'asset'}-${index})">${ASSET_ICONS[asset.id]}<span>${asset.label}</span></span>`
  }

  const SCREENS = {
    home: { label: 'すみか', render: () => `
      <div class="m-top"><span class="m-logo" aria-hidden="true"></span><b>めぐるマネーサロン</b><span class="m-top-link">使い方</span></div>
      <div class="m-hero">
        <img src="../meguru/assets/illustrations/dragon-vitality-51-75.webp" alt="" loading="lazy">
        <div class="m-hero-text">
          <p class="m-kicker">エコー</p>
          <div class="m-vitality"><span style="width:51%"></span></div>
          <p class="m-vitality-label">生命力 51％</p>
        </div>
      </div>
      <div class="m-card">
        <p class="m-card-title">次は「お金の流れを書き出す」</p>
        <p class="m-muted">動画を見て、学びのページをエコーに届けましょう。</p>
        <span class="m-button is-primary">${ICON.play}次の動画を学習する</span>
        <span class="m-button is-secondary">${ICON.book}学びの書をひらく</span>
      </div>
      <div class="m-menu">
        <span class="m-menu-item">${ICON.play}<span>動画で学習する</span></span>
        <span class="m-menu-item">${ASSET_ICONS.experience}<span>第2象限リスト</span></span>
        <span class="m-menu-item is-locked">${ICON.lock}<span>自己分析ワーク<small>卵を受け取ると開きます</small></span></span>
      </div>` },
    list: { label: '動画の一覧', render: () => `
      <div class="m-top"><span class="m-logo" aria-hidden="true"></span><b>学びの庭</b><span class="m-top-link">一覧へ戻る</span></div>
      <div class="m-asset-row">${ASSET_LABELS.map((_, i) => assetChip(i)).join('')}</div>
      <div class="m-card">
        <p class="m-section">${assetChip(0)}<span class="m-muted">はじめてのお金の整理</span></p>
        <div class="m-task is-done"><span class="m-done">${ICON.check}完了</span><span>このサロンであなたに提供する価値とは？</span></div>
        <div class="m-task is-now"><span class="m-now">いまここ</span><span>お金の流れを書き出す</span></div>
        <div class="m-task is-locked"><span class="m-lock">${ICON.lock}</span><span>投資の基本を知る<small>前のタスクを完了すると開きます</small></span></div>
        <span class="m-button is-primary">${ICON.play}続きから見る</span>
      </div>
      <p class="m-shell-note">詳しい説明は<span class="m-link">使い方</span>にまとめています。</p>` },
    book: { label: '学びの書', render: () => `
      <div class="m-top"><span class="m-logo" aria-hidden="true"></span><b>学びの書</b><span class="m-top-link">一覧</span></div>
      <article class="m-paper">
        <p class="m-paper-kicker">${assetChip(0, true)}<span>第1章</span></p>
        <h3>豊かな暮らしを支える資産を、四つの役割で考える</h3>
        <p>ここでいう資産は、金額で表せる財産だけでなく、暮らしを支えるものを広く捉えた言葉です。<mark>四つの役割</mark>に分けると、何を大切にしたいかを考えやすくなります。</p>
        <figure class="m-figure">
          <div class="m-bar" role="img" aria-label="時間の使い方の例。金融資産35％、人的資産30％、関係資産20％、経験資産15％">
            ${[35, 30, 20, 15].map((v, i) => `<span style="width:${v}%;background:var(--asset-ink-${i})"></span>`).join('')}
          </div>
          <figcaption>
            ${ASSET_LABELS.map((asset, i) => `<span class="m-legend" style="--asset:var(--asset-ink-${i})">${ASSET_ICONS[asset.id]}${asset.label}<b>${[35, 30, 20, 15][i]}％</b></span>`).join('')}
          </figcaption>
        </figure>
        <p class="m-paper-muted">図：1週間の時間の使い方の例</p>
      </article>` },
    done: { label: '完了', render: () => `
      <div class="m-top"><span class="m-logo" aria-hidden="true"></span><b>タスク</b><span class="m-top-link">一覧へ戻る</span></div>
      <div class="m-video"><span class="m-done">${ICON.check}完了</span></div>
      <div class="m-card m-reward">
        <img src="../meguru/scene3/assets/learning-page.webp" alt="" loading="lazy">
        <p class="m-kicker">タスク完了・おつかれさまでした</p>
        <p class="m-card-title">「学びのページ」を獲得しました！</p>
        <p class="m-muted">エコーに与えると、生命力が上がります。</p>
        <span class="m-button is-primary">エコーに「学びのページ」を与える</span>
        <span class="m-button is-secondary">この動画の画面へ戻る</span>
      </div>
      <p class="m-toast">${ICON.info}進み具合を保存しました</p>` },
  }

  function vars(palette) {
    const entries = {
      shell: palette.shell, 'shell-text': palette.shellText, 'shell-muted': palette.shellMuted,
      surface: palette.surface, 'surface-line': palette.surfaceLine, text: palette.text, muted: palette.muted,
      primary: palette.primary, 'on-primary': palette.onPrimary, 'secondary-text': palette.secondaryText, 'secondary-line': palette.secondaryLine,
      focus: palette.focus, link: palette.link, success: palette.success, 'on-success': palette.onSuccess,
      locked: palette.locked, 'locked-text': palette.lockedText,
      paper: palette.paper, 'paper-line': palette.paperLine, ink: palette.ink, 'ink-muted': palette.inkMuted, highlight: palette.highlight,
    }
    palette.assets.forEach((c, i) => { entries[`asset-${i}`] = c })
    palette.assetsInk.forEach((c, i) => { entries[`asset-ink-${i}`] = c })
    return Object.entries(entries).map(([k, v]) => `--${k}:${v}`).join(';')
  }

  const phone = (palette, screen) => `<div class="m-phone" style="${vars(palette)}">${SCREENS[screen].render()}</div>`

  // ─── 並べる表示 ───

  const state = { mode: 'side', screen: 'home', palette: 'a' }
  const side = document.getElementById('pp-side')
  const detail = document.getElementById('pp-detail')

  function renderSide() {
    side.innerHTML = PALETTES.map((palette) => {
      const s = score(palette)
      return `<article class="pp-col${palette.id === 'now' ? ' is-current' : ''}">
        <header class="pp-col-head">
          <p class="pp-tag">${esc(palette.tag)}</p>
          <h2>${esc(palette.name)}</h2>
          <p class="pp-score"><b>${s.passed}</b> / ${s.total} 項目が目安を満たす</p>
        </header>
        ${phone(palette, state.screen)}
        <button type="button" class="pp-more" data-open="${palette.id}">この案をくわしく見る</button>
      </article>`
    }).join('')
  }

  // ─── くわしく見る表示 ───

  const SWATCHES = [
    ['shell', '背景'], ['surface', 'カード'], ['text', '本文'], ['muted', '補足の文字'],
    ['primary', '主ボタン（押す場所だけ）'], ['secondaryText', '2番目のボタンの文字'], ['focus', '操作中の枠'],
    ['success', '完了'], ['locked', 'まだ選べない'], ['paper', '学びの書の紙'], ['ink', '学びの書の文字'],
  ]

  function renderDetail() {
    const palette = PALETTES.find((p) => p.id === state.palette) || PALETTES[0]
    const s = score(palette)
    detail.innerHTML = `
      <div class="pp-detail-head">
        <p class="pp-tag">${esc(palette.tag)}</p>
        <h2>${esc(palette.name)}</h2>
        <p>${esc(palette.concept)}</p>
        <div class="pp-pros">
          <div><h3>よいところ</h3><ul>${palette.good.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>
          <div><h3>気をつけること</h3><ul>${palette.care.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>
        </div>
      </div>
      <div class="pp-screens">${Object.keys(SCREENS).map((key) => `<figure><figcaption>${esc(SCREENS[key].label)}</figcaption>${phone(palette, key)}</figure>`).join('')}</div>
      <div class="pp-grid2">
        <section class="pp-panel" aria-labelledby="pp-swatch-title">
          <h3 id="pp-swatch-title">色の役割</h3>
          <ul class="pp-swatches">
            ${SWATCHES.map(([key, label]) => `<li><span class="pp-chip" style="background:${palette[key]}"></span><span>${esc(label)}</span><code>${esc(palette[key])}</code></li>`).join('')}
          </ul>
          <h4>4資産（カードの上／学びの書の図）</h4>
          <ul class="pp-swatches is-assets">
            ${ASSET_LABELS.map((asset, i) => `<li><span class="pp-chip" style="background:${palette.assets[i]}"></span><span class="pp-chip" style="background:${palette.assetsInk[i]}"></span><span>${asset.label}</span><code>${palette.assets[i]} / ${palette.assetsInk[i]}</code></li>`).join('')}
          </ul>
        </section>
        <section class="pp-panel" aria-labelledby="pp-check-title">
          <h3 id="pp-check-title">読みやすさの確認 <span class="pp-score"><b>${s.passed}</b> / ${s.total}</span></h3>
          <table class="pp-checks">
            <thead><tr><th scope="col">項目</th><th scope="col">結果</th><th scope="col">目安</th></tr></thead>
            <tbody>
              ${CHECKS.map((check, i) => {
                const r = s.results[i]
                const mark = r.pass ? '<span class="pp-ok">✓ 満たす</span>' : r.partial ? '<span class="pp-mid">△ 4.5:1 は満たす</span>' : '<span class="pp-ng">✕ 届かない</span>'
                return `<tr><th scope="row"><span class="pp-group">${check.group}</span>${esc(check.label)}</th><td><b>${esc(r.text)}</b>${mark}</td><td>${esc(check.aim)}</td></tr>`
              }).join('')}
            </tbody>
          </table>
          <p class="pp-note">コントラスト比は WCAG 2.2 の計算式です。「色の差」は、人の見え方に近い OKLab という色の表し方での距離で、数字が大きいほど別の色に見えます。</p>
        </section>
      </div>`
  }

  // ─── 切り替え ───

  const detailPicker = document.querySelector('.pp-picker[data-for="detail"]')
  detailPicker.innerHTML = PALETTES.map((p) => `<button type="button" role="radio" data-palette="${p.id}" aria-checked="false">${esc(p.tag)}</button>`).join('')

  function syncControls() {
    document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.mode === state.mode)))
    document.querySelectorAll('[data-screen]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.screen === state.screen)))
    document.querySelectorAll('[data-palette]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.palette === state.palette)))
    document.querySelector('.pp-picker[data-for="side"]').hidden = state.mode !== 'side'
    detailPicker.hidden = state.mode !== 'detail'
    side.hidden = state.mode !== 'side'
    document.getElementById('pp-swipe').hidden = state.mode !== 'side'
    detail.hidden = state.mode !== 'detail'
  }

  function render() {
    syncControls()
    if (state.mode === 'side') renderSide()
    else renderDetail()
    const params = new URLSearchParams()
    params.set('view', state.mode)
    if (state.mode === 'side') params.set('screen', state.screen)
    else params.set('palette', state.palette)
    try { window.history.replaceState(null, '', `?${params}`) } catch { /* 表示は続ける */ }
  }

  document.addEventListener('click', (event) => {
    const target = event.target.closest('button')
    if (!target) return
    if (target.dataset.mode) state.mode = target.dataset.mode
    else if (target.dataset.screen) state.screen = target.dataset.screen
    else if (target.dataset.palette) state.palette = target.dataset.palette
    else if (target.dataset.open) { state.mode = 'detail'; state.palette = target.dataset.open; window.scrollTo({ top: 0 }) }
    else return
    render()
  })

  // 矢印キーで、同じグループの選択肢を移る
  document.addEventListener('keydown', (event) => {
    const current = event.target.closest('[role="radio"]')
    if (!current || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return
    const items = [...current.parentElement.querySelectorAll('[role="radio"]')]
    const next = items[(items.indexOf(current) + (event.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length]
    next.focus()
    next.click()
  })

  const params = new URLSearchParams(window.location.search)
  if (params.get('view') === 'detail') state.mode = 'detail'
  if (SCREENS[params.get('screen')]) state.screen = params.get('screen')
  if (PALETTES.some((p) => p.id === params.get('palette'))) state.palette = params.get('palette')
  render()
})()
