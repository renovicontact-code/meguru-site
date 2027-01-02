(() => {
  'use strict'

  const root = document.documentElement
  let style = document.getElementById('meguru-site-loader-style')
  let loader = root.querySelector(':scope > .meguru-site-loader')

  if (!style) {
    style = document.createElement('style')
  style.id = 'meguru-site-loader-style'
  style.textContent = `
    html.meguru-site-loading { overflow: hidden !important; }
    .meguru-site-loader {
      position: fixed;
      z-index: 10000;
      inset: 0;
      display: grid;
      place-content: center;
      justify-items: center;
      gap: 24px;
      min-height: 100dvh;
      padding: max(28px, env(safe-area-inset-top)) max(22px, env(safe-area-inset-right)) max(28px, env(safe-area-inset-bottom)) max(22px, env(safe-area-inset-left));
      color: #f0eee6;
      background:
        radial-gradient(circle at 50% 38%, rgba(68, 106, 91, .32), transparent 36%),
        radial-gradient(circle at 50% 50%, #102d1c 0, #091d16 54%, #050d11 100%);
      opacity: 1;
      visibility: visible;
      transition: opacity 240ms ease-out, visibility 240ms ease-out;
      pointer-events: auto;
    }
    .meguru-site-loader::before {
      content: "";
      position: absolute;
      inset: 0;
      background: repeating-linear-gradient(0deg, transparent 0 3px, rgba(177, 225, 220, .018) 3px 4px);
      pointer-events: none;
    }
    .meguru-site-loader.is-leaving { opacity: 0; visibility: hidden; pointer-events: none; }
    .meguru-site-loader__mark {
      position: relative;
      display: grid;
      place-items: center;
      width: 108px;
      height: 108px;
    }
    .meguru-site-loader__mark::before,
    .meguru-site-loader__mark::after {
      content: "";
      position: absolute;
      border-radius: 50%;
      pointer-events: none;
    }
    .meguru-site-loader__mark::before {
      inset: 0;
      border: 1px solid rgba(242, 210, 138, .24);
      border-top-color: #f2d28a;
      border-right-color: rgba(134, 216, 255, .82);
      box-shadow: 0 0 26px rgba(134, 216, 255, .12), inset 0 0 24px rgba(242, 210, 138, .06);
      animation: meguru-site-loader-turn 2.2s linear infinite;
    }
    .meguru-site-loader__mark::after {
      inset: 10px;
      border: 1px solid rgba(134, 216, 255, .18);
      border-bottom-color: rgba(190, 174, 231, .76);
      animation: meguru-site-loader-turn-reverse 3.1s linear infinite;
    }
    .meguru-site-loader__mark img {
      width: 58px;
      height: 58px;
      object-fit: contain;
      filter: drop-shadow(0 0 14px rgba(242, 210, 138, .24));
    }
    .meguru-site-loader__copy { position: relative; display: grid; gap: 7px; text-align: center; }
    .meguru-site-loader__copy > span {
      color: #86d8ff;
      font: 10px/1.5 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      letter-spacing: .22em;
    }
    .meguru-site-loader__copy > strong {
      color: #f2ead2;
      font-family: "Yu Mincho", "Hiragino Mincho ProN", "Noto Serif CJK JP", serif;
      font-size: clamp(21px, 5vw, 28px);
      font-weight: 400;
      letter-spacing: .1em;
    }
    .meguru-site-loader__copy > small { justify-self: center; max-width: min(24em, 86vw); height: 2.6em; margin-top: 6px; color: #d9e6dd; font-family: "Yu Mincho", "Hiragino Mincho ProN", "Noto Serif CJK JP", serif; font-size: 14px; line-height: 1.8; letter-spacing: .08em; text-wrap: balance; word-break: auto-phrase; }
    .meguru-site-loader__line {
      position: relative;
      width: min(220px, 62vw);
      height: 1px;
      overflow: hidden;
      background: rgba(134, 216, 255, .14);
    }
    .meguru-site-loader__line > i {
      position: absolute;
      inset: 0;
      background: linear-gradient(90deg, transparent, #86d8ff, #f2d28a, transparent);
      transform: translateX(-100%);
      animation: meguru-site-loader-line 1.7s ease-in-out infinite;
    }
    @keyframes meguru-site-loader-turn { to { transform: rotate(360deg); } }
    @keyframes meguru-site-loader-turn-reverse { to { transform: rotate(-360deg); } }
    @keyframes meguru-site-loader-line {
      0% { transform: translateX(-100%); opacity: 0; }
      35%, 65% { opacity: 1; }
      100% { transform: translateX(100%); opacity: 0; }
    }
    html.meguru-content-waiting :is(.scene, .screen, .app-view, .video-learning-main, .loop-screen, .player-name-registration, .egg-intro-overlay, .monitor-video-transition, .farewell-video-overlay, .loop-binding) *,
    html.meguru-content-waiting :is(.scene, .screen, .app-view, .video-learning-main, .loop-screen, .player-name-registration, .egg-intro-overlay, .monitor-video-transition, .farewell-video-overlay, .loop-binding) *::before,
    html.meguru-content-waiting :is(.scene, .screen, .app-view, .video-learning-main, .loop-screen, .player-name-registration, .egg-intro-overlay, .monitor-video-transition, .farewell-video-overlay, .loop-binding) *::after {
      animation-play-state: paused !important;
    }
    html.motion-reduced .meguru-site-loader,
    html.motion-reduced .meguru-site-loader * { animation: none !important; transition: none !important; }
    html.motion-reduced .meguru-site-loader__mark::before,
    html.motion-reduced .meguru-site-loader__mark::after { animation: none !important; }
    
  `
    root.appendChild(style)
  }

  if (!loader) {
    loader = document.createElement('div')
  loader.className = 'meguru-site-loader'
  loader.setAttribute('role', 'status')
  loader.setAttribute('aria-live', 'polite')
  loader.setAttribute('aria-label', 'サイトを読み込んでいます')
  loader.innerHTML = `
    <div class="meguru-site-loader__mark" aria-hidden="true"><img src="${(window.__SITE_ROOT__||'/')}meguru-salon-icon.png" alt="" width="58" height="58"></div>
    <div class="meguru-site-loader__copy">
      <span>MEGURU MONEY SALON</span>
      <strong>めぐるマネーサロン</strong>
      <small></small>
    </div>
    <div class="meguru-site-loader__line" aria-hidden="true"><i></i></div>
  `
  loader.querySelector('img')?.addEventListener('error', (event) => { event.currentTarget.hidden = true })
    root.appendChild(loader)
  }
  // loading-lines:start（tools/site-loader/loading-lines.py が書く。ことばはそちらで直す）
  if (!loader.dataset.line) {
    loader.dataset.line = '1'
    const quote = loader.querySelector('.meguru-site-loader__copy > small')
    if (quote && !quote.textContent.trim()) { var q=["今日という一日を大切に生きる。", "昨日の自分より、一つ成長する。", "毎日の積み重ねが未来を変える。", "1日プラス1％は、365日で約37倍。", "時間を作って取り組むのが、第2象限。", "「できる・できない」ではなく、「やるかどうか」。", "学びはゴールではなく、始まり。", "結果は、先に積み重ねた代価のレシートである。", "限界を越えるのではなく、限界値を上げよう。", "一日一勝が、未来をつくる。", "今この時間にできる一歩を、大切にしよう。", "小さな行動が、自信になる。", "完璧を待たずに、まず一歩。", "未来のために、今できることを一つ。", "第2象限に、未来を変える時間を入れよう。", "今日の行動は、未来の資産になる。", "学んだら、少しだけやってみよう。", "自分との約束を、今日も一つ守ろう。", "今の一歩が、次の景色を変えていく。", "成功は、毎日の小さな行動から育つ。", "忙しい日ほど、自分のための時間をつくろう。", "迷ったら、まず5分だけ始めよう。", "今日を積み重ねた先に、なりたい自分がいる。", "未来は、今日の選択から変えていける。", "今日の自分にできることを、丁寧に重ねよう。"],k='meguru-loading-line',p=NaN,i=-1,c;try{c=JSON.parse(sessionStorage.getItem(k+'-carry')||'null');sessionStorage.removeItem(k+'-carry');if(c&&Date.now()-c.t<3000&&q[c.i])i=c.i}catch(e){}if(i<0){try{p=parseInt(localStorage.getItem(k),10)}catch(e){}i=Math.floor(Math.random()*q.length);if(i===p&&q.length>1)i=(i+1+Math.floor(Math.random()*(q.length-1)))%q.length;try{localStorage.setItem(k,String(i))}catch(e){}}addEventListener('pagehide',function(){if(document.querySelector('.meguru-site-loader:not(.is-leaving)'))try{sessionStorage.setItem(k+'-carry',JSON.stringify({i:i,t:Date.now()}))}catch(e){}});if(quote)(quote).textContent=q[i]; }
  }
  // loading-lines:end
  root.classList.add('meguru-site-loading', 'meguru-content-waiting')
  root.setAttribute('aria-busy', 'true')

  // ---- 音の入口 ----
  // iPhone などのブラウザは、画面にふれる前の音を許さない。音を出す設定なのに、まだ許されていないときは、読み込みがすんでも
  // この画面を「入口」として残し、ふれたところで始める（曲・セリフ・効果音が、はじめからそろって鳴る）。
  // 出すのは、サイトを開いて最初の画面だけ。音を消しているとき、もう音が許されているとき（パソコンや Android で、よく使う・
  // ホーム画面に追加した など）、ほかの画面の中に開いた小窓、自分の入口を持つ画面（data-own-entrance）では出さない。
  const ENTERED_KEY = 'meguru-entered-v1'
  const host = window.MeguruSoundPage || null // 画面を移っても音が止まらない置き場（docs/sound-shell.md）の中にいるとき
  const nested = window.parent !== window && !(host && host.top)
  let probe = null // 音が許されているかを、読み込みのあいだに確かめておく
  let inviting = false

  function soundWanted() {
    try { return JSON.parse(window.localStorage.getItem('meguru-echo-prototype-v1') || '{}')?.soundOn !== false } catch { return true }
  }
  function firstScreen() {
    try { return !window.sessionStorage.getItem(ENTERED_KEY) || performance.getEntriesByType('navigation')[0]?.type === 'reload' } catch { return true }
  }
  const asks = !nested && soundWanted() && (host ? true : firstScreen())
  if (asks && !host) {
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext
      probe = AudioContextClass ? new AudioContextClass() : null
    } catch { probe = null }
  }
  function locked() {
    if (!asks || document.querySelector('[data-own-entrance]')) return false
    return host ? !host.unlocked() : Boolean(probe) && probe.state !== 'running'
  }
  function entered() {
    try { if (!nested) window.sessionStorage.setItem(ENTERED_KEY, '1') } catch { /* 覚えられない端末では、次の画面でもたずねる */ }
    probe?.close().catch(() => {})
    probe = null
  }

  function invite() {
    if (inviting) return
    inviting = true
    const look = document.createElement('style')
    look.textContent = `
      .meguru-site-loader.is-ready { touch-action: manipulation; transition: opacity 640ms ease-in-out, visibility 640ms ease-in-out; }
      .meguru-site-loader.is-ready .meguru-site-loader__line { visibility: hidden; }
      .meguru-site-loader__enter {
        position: absolute; inset: 0; display: grid; align-content: end; justify-items: center; gap: 9px;
        margin: 0; padding: 0 20px calc(max(env(safe-area-inset-bottom), 0px) + 15vh); border: 0; background: none; color: #f2ead2;
        font-family: "Yu Mincho", "Hiragino Mincho ProN", "Noto Serif CJK JP", serif; cursor: pointer; -webkit-tap-highlight-color: transparent; outline: none;
        animation: meguru-site-loader-enter 900ms ease-out both;
      }
      .meguru-site-loader__enter > span { display: flex; align-items: center; gap: 14px; font-size: 17px; line-height: 1.7; letter-spacing: .16em; text-indent: .16em; white-space: nowrap; animation: meguru-site-loader-breath 3.2s ease-in-out 900ms infinite; }
      .meguru-site-loader__enter > span::before, .meguru-site-loader__enter > span::after { content: ""; width: 26px; height: 1px; background: linear-gradient(90deg, transparent, #f2d28a); }
      .meguru-site-loader__enter > span::after { transform: scaleX(-1); }
      .meguru-site-loader__enter > small { color: #a9c4bd; font-size: 12px; line-height: 1.6; letter-spacing: .14em; }
      @keyframes meguru-site-loader-enter { from { opacity: 0; } to { opacity: 1; } }
      @keyframes meguru-site-loader-breath { 0%, 100% { opacity: 1; } 50% { opacity: .52; } }
      @media (max-height: 520px) {
        .meguru-site-loader.is-ready { gap: 8px; padding-bottom: 82px; }
        .meguru-site-loader.is-ready .meguru-site-loader__mark { width: 84px; height: 84px; }
        .meguru-site-loader__enter { gap: 2px; padding-bottom: calc(max(env(safe-area-inset-bottom), 0px) + 16px); }
      }
    `
    const enter = document.createElement('button')
    enter.type = 'button'
    enter.className = 'meguru-site-loader__enter'
    const say = document.createElement('span')
    say.textContent = window.matchMedia('(hover: hover) and (pointer: fine)').matches ? 'クリックして、はじめる' : '画面にふれて、はじめる'
    const note = document.createElement('small')
    note.textContent = '♪ 音が流れます'
    enter.append(say, note)
    enter.addEventListener('click', leave)
    // うしろで、もう窓がひらいていることがある（リンクで開いた「ホーム画面に追加」の案内など）。窓は、外にふれたり Esc を押したりすると
    // 閉じるので、入口での操作は、窓へは伝えない
    for (const type of ['pointerdown', 'mousedown', 'touchstart']) loader.addEventListener(type, (event) => event.stopPropagation(), { passive: true })
    window.addEventListener('keydown', function keys(event) {
      if (finishing) { window.removeEventListener('keydown', keys, true); return }
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); leave() } else event.stopPropagation()
    }, true)
    loader.append(look, enter)
    loader.classList.add('is-ready')
    loader.setAttribute('aria-label', 'めぐるマネーサロン')
    root.setAttribute('aria-busy', 'false')
    enter.focus({ preventScroll: true }) // キーボードの Enter・スペースでも始められるように
    // 待っているあいだに音が許されたら（確かめが、読み込みより遅れただけのとき）、そのまま始める
    if (probe) probe.onstatechange = () => { if (!locked()) leave() }
  }

  const startedAt = performance.now()
  let loaded = document.readyState === 'complete'
  let finishing = false
  let scheduled = false

  function appReady() {
    const reactRoot = document.getElementById('root')
    if (reactRoot && reactRoot.childElementCount === 0) return false
    if (root.classList.contains('story-booting') && !root.classList.contains('story-ready')) return false
    return true
  }

  function finish() {
    if (finishing || inviting) return
    if (locked()) invite()
    else leave()
  }

  function leave() {
    if (finishing) return
    finishing = true
    entered()
    // ふれた操作の中で知らせる（iPhone が音を許すのは、この操作の中だけ）。曲はここで鳴りはじめ、画面とセリフは、見えてから始まる
    if (inviting) {
      root.classList.add('meguru-entered')
      window.dispatchEvent(new Event('meguru:site-entered'))
    }
    loader.classList.add('is-leaving')
    root.classList.remove('meguru-site-loading')
    window.setTimeout(() => {
      loader.remove()
      style.remove()
      root.classList.remove('meguru-content-waiting')
      root.setAttribute('aria-busy', 'false')
      window.dispatchEvent(new Event('meguru:site-loader-hidden'))
    }, inviting && !root.classList.contains('motion-reduced') ? 670 : 270)
  }

  function evaluate() {
    if (finishing || scheduled || !loaded || !appReady()) return
    scheduled = true
    const remaining = Math.max(0, 360 - (performance.now() - startedAt))
    window.setTimeout(() => {
      window.requestAnimationFrame(() => window.requestAnimationFrame(finish))
    }, remaining)
  }

  window.addEventListener('load', () => { loaded = true; evaluate() }, { once: true })
  window.addEventListener('pageshow', (event) => { if (event.persisted) leave() }, { once: true })
  const observer = new MutationObserver(evaluate)
  observer.observe(root, { attributes: true, childList: true, subtree: false, attributeFilter: ['class'] })
  const reactRoot = document.getElementById('root')
  if (reactRoot) {
    const reactObserver = new MutationObserver(evaluate)
    reactObserver.observe(reactRoot, { childList: true })
  }
  window.setTimeout(finish, 9000)
  window.MeguruSiteLoader = Object.freeze({ done: finish })
  if (loaded) evaluate()
})()
