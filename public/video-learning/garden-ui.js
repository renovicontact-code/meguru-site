(() => {
  'use strict'
  const dialog = document.getElementById('garden-dialog')
  const dialogContent = document.getElementById('garden-dialog-content')
  const helpButton = document.getElementById('garden-help')
  const grid = document.getElementById('garden-course-results')
  const notice = document.getElementById('video-catalog-notice')
  const search = document.getElementById('garden-search')
  const noResults = document.getElementById('garden-no-results')
  let filter = 'all'
  let genreFilter = 'all'
  let dialogTrigger = null
  let hasRenderedCards = false
  const catalog = window.MeguruVideoCatalog

  const normalize = (value) => String(value || '').normalize('NFKC').toLowerCase().trim()
  const validGenres = ['financial', 'human', 'relationship', 'experience']
  const genreTones = {
    financial: [223, 197, 139],
    human: [139, 221, 187],
    relationship: [134, 216, 255],
    experience: [178, 174, 239],
  }
  const entryGenre = (entry) => {
    const value = entry?.content?.genre || entry?.genre || 'financial'
    return validGenres.includes(value) ? value : 'financial'
  }
  genreFilter = entryGenre(catalog.entries.find((entry) => entry.key === catalog.currentKey) || catalog.entries[0])

  function createStageVisuals(entry) {
    const owned = Math.max(0, Math.min(3, Number(entry.ownedStage) || 0))
    const next = Math.min(3, owned + 1)
    const group = document.createElement('div')
    group.className = 'stage-visuals'
    group.setAttribute('role', 'group')
    group.setAttribute('aria-label', `3段階中${owned}段階を獲得${owned < 3 ? '。次に獲得できるのは' + ['初級', '中級', '上級'][next - 1] : '。すべて獲得済み'}`)
    for (let stage = 1; stage <= 3; stage += 1) {
      const item = document.createElement('span')
      const acquired = stage <= owned
      const isNext = !acquired && stage === next && owned < 3
      item.className = `stage-page${acquired ? ' is-acquired' : ''}${isNext ? ' is-next' : ''}`
      item.setAttribute('role', 'img')
      item.setAttribute('aria-label', `${['初級', '中級', '上級'][stage - 1]}・${acquired ? '獲得済み' : isNext ? '次に獲得できます' : '未獲得'}`)
      item.innerHTML = '<svg viewBox="0 0 24 30" aria-hidden="true"><path d="M6 2.5h8.5L19 7v20.5H6zM14 2.5V8h5" /></svg>'
      group.appendChild(item)
    }
    return group
  }

  function renderCards() {
    // 動画リスト欄はページから外したので、欄がなければ何もしない
    if (!grid || !search || !noResults) return
    const currentIndex = catalog.entries.findIndex((entry) => entry.key === catalog.currentKey)
    let visibleCount = 0
    let lastGroup = ''
    grid.replaceChildren()
    catalog.entries.forEach((entry, index) => {
      const current = index === currentIndex
      const locked = !catalog.allUnlocked && index > currentIndex
      const past = index < currentIndex
      const matchesQuery = normalize(`${entry.title} ${entry.summary} ${entry.groupName || ''}`).includes(normalize(search.value))
      const matchesFilter = filter === 'all' || (filter === 'done' ? entry.completed : !entry.completed && !locked)
      const matchesGenre = genreFilter === 'all' || entryGenre(entry) === genreFilter
      if (!matchesQuery || !matchesFilter || !matchesGenre) return
      if (entry.groupName && entry.groupName !== lastGroup) {
        const heading = document.createElement('div')
        heading.className = 'catalog-group-heading'
        heading.textContent = entry.groupName
        heading.setAttribute('role', 'heading')
        heading.setAttribute('aria-level', '3')
        grid.appendChild(heading)
        lastGroup = entry.groupName
      }
      visibleCount += 1
      const button = document.createElement('button')
      button.type = 'button'
      button.className = `course-card video-catalog-card${current ? ' is-current' : ''}${locked ? ' is-locked' : ''}${past ? ' is-past' : ''}`
      button.dataset.complete = String(entry.completed)
      button.dataset.genre = entryGenre(entry)
      button.style.setProperty('--tone', genreTones[entryGenre(entry)].join(','))
      const motif = document.createElement('img')
      motif.className = 'motif'
      motif.src = './assets/motif-seed.webp'
      motif.alt = ''
      const cardTopline = document.createElement('span')
      cardTopline.className = 'video-card-topline'
      const level = document.createElement('span')
      level.className = 'level'
      level.textContent = `動画 ${String(index + 1).padStart(2, '0')}・${current ? '今回の動画' : locked ? 'まだ見れません' : entry.completed ? '学習済み' : catalog.allUnlocked ? '学習できます' : '以前の動画'}`
      const genreTag = document.createElement('span')
      genreTag.className = 'video-card-genre'
      genreTag.textContent = genreLabels[entryGenre(entry)]
      cardTopline.append(level, genreTag)
      const title = document.createElement('h3')
      title.textContent = entry.title
      const summary = document.createElement('p')
      summary.className = 'video-card-summary'
      summary.textContent = entry.summary
      const stageVisuals = createStageVisuals(entry)
      button.append(motif, cardTopline, title, summary, stageVisuals)
      button.addEventListener('click', () => {
        if (!current && !catalog.allUnlocked) {
          notice.textContent = locked ? 'この動画はまだ見れないようだ' : `今回は「${catalog.entries[currentIndex].title}」を学習してください`
          notice.classList.add('is-visible')
          return
        }
        notice.textContent = ''
        notice.classList.remove('is-visible')
        catalog.openEntry(entry.key)
      })
      grid.appendChild(button)
    })
    noResults.hidden = visibleCount > 0
    noResults.textContent = genreFilter === 'all'
      ? '該当する動画教材はありません。検索条件を変更してください。'
      : `${genreLabels[genreFilter]}に該当する動画はありません。別の資産や検索条件を選んでください。`
    if (hasRenderedCards) animateElements(grid.querySelectorAll('.video-catalog-card'), 280, 42)
    hasRenderedCards = true
  }

  search?.addEventListener('input', renderCards)
  for (const button of document.querySelectorAll('[data-garden-filter]')) {
    button.addEventListener('click', () => {
      filter = button.dataset.gardenFilter
      for (const item of document.querySelectorAll('[data-garden-filter]')) item.setAttribute('aria-pressed', String(item === button))
      renderCards()
    })
  }
  document.getElementById('complete-learning').addEventListener('click', () => window.setTimeout(renderCards, 0))
  window.addEventListener('meguru:video-catalog-updated', renderCards)
  window.addEventListener('meguru:video-catalog-message', (event) => {
    if (!notice) return
    notice.textContent = String(event.detail || '')
    notice.classList.add('is-visible')
  })
  window.addEventListener('storage', (event) => {
    if (['meguru-scene3-progress-v1', 'meguru-scene4-progress-v1', 'meguru-scene5-progress-v1', 'meguru-echo-archive-v1'].includes(event.key)) window.location.reload()
  })

  function dialogHeader(title) {
    return `<div class="dialog-top"><h2 id="garden-dialog-title">${title}</h2><button class="close" type="button" data-dialog-close aria-label="閉じる"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>`
  }
  // 中級・上級は、物語のシーン5で学びのページの一覧の案内を終えると解放される
  function stageHelp() {
    const api = window.MeguruLearningPages
    if (typeof api?.stagesUnlocked === 'function' && !api.stagesUnlocked()) return `${api.STAGES_LOCKED_MESSAGE}解放後は、動画の一覧や動画の画面の「中級（上級）のクイズに答える」から、順に獲得できます。`
    return '動画の一覧や動画の画面の「中級のクイズに答える」「上級のクイズに答える」からクイズに答えると、中級・上級の学びのページを順に獲得できます。'
  }
  function openDialog(kind, trigger) {
    dialogTrigger = trigger
    if (kind === 'help') {
      // 物語の途中のクイズは、最初の動画（シーン2）だけ。シーン4の前の動画は、学習を完了するとそのまま物語の続きへ進む
      const current = (catalog.entries || []).find((entry) => entry.key === catalog.currentKey)
      const storyLine = current?.flow === 'first' && !current.completed
        ? '動画を再生すると「学習を完了する」を押せるようになります。押すと、動画の内容をふり返るクイズ（4問）に進みます。4問すべてに答えて提出すると、初級の学びのページを獲得します。'
        : '「学習を完了する」を押すと、学習を完了して物語の続きへ進みます。'
      const instructions = catalog.allUnlocked
        ? '<li>上の輪で資産を回し、手前に来た資産をタップすると、その資産の動画一覧を開きます。一覧の動画を選ぶと、動画・概要・実践プランニングを確認できます。</li><li>動画を見たら「タスクを完了する」を押すと、初級のクイズ（選択式3問・記述式1問）に進みます。4問すべてに答えて提出すると、タスクが完了し、正解の数にかかわらず、初級の学びのページを獲得します。</li><li>' + stageHelp() + '</li><li>獲得後は、その画面からエコーに学びのページを与えられます。</li>'
        : '<li>上の輪で資産を回し、手前に来た資産をタップすると、その資産の動画一覧を開きます。</li><li>一覧の動画はすべて確かめられますが、今は「今回の動画」だけ再生できます。ほかの動画は、物語を進めると見られるようになります。</li><li>動画の再生位置は自動で保存され、あとで続きから再生できます。</li><li>' + storyLine + '</li>'
      dialogContent.innerHTML = `<div class="dialog-pad">${dialogHeader('学びの庭の使い方')}<ol>${instructions}<li>獲得したページは、すみかの「＋」から開く「学びの書」で読み返せます。</li></ol><p class="dialog-note">動画を最後まで再生しなくても、学習を完了できます。</p></div>`
    }
    if (!dialog.open) dialog.showModal()
  }
  helpButton.addEventListener('click', () => openDialog('help', helpButton))
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog || event.target.closest('[data-dialog-close]')) dialog.close()
  })
  dialog.addEventListener('close', () => dialogTrigger?.focus({ preventScroll: true }))
  const genreButtons = [...document.querySelectorAll('[data-asset-genre]')]
  const genreLabels = {
    all: 'すべての資産', financial: '金融資産', human: '人的資産', relationship: '関係資産', experience: '経験資産',
  }
  const genreNotes = {
    all: '四つのジャンルを、一つの学びの流れとして見渡します。',
    financial: 'お金・資産・時間の使い方を、動画で確かめます。',
    human: 'スキル・健康・習慣など、自分に残る力を育てます。',
    relationship: '対話・協力・つながりを、学びの中で見直します。',
    experience: '経験と挑戦から得た発見を、次の学びへつなげます。',
  }
  function updateGenreSelector() {
    for (const button of genreButtons) {
      const id = button.dataset.assetGenre
      button.classList.toggle('is-active', id === genreFilter)
      button.setAttribute('aria-pressed', String(id === genreFilter))
    }
    const title = document.getElementById('asset-current-title')
    const copy = document.getElementById('asset-current-copy')
    if (title) title.textContent = genreLabels[genreFilter] || genreLabels.all
    if (copy) copy.textContent = genreNotes[genreFilter] || genreNotes.all
    document.querySelector('.asset-discovery')?.setAttribute('data-active-genre', genreFilter)
    document.querySelector('.topic-carousel-section')?.setAttribute('data-active-genre', genreFilter)
  }

  function applyGenre(id, notify = false) {
    const nextGenre = id === 'all' || validGenres.includes(id) ? id : 'all'
    if (nextGenre === genreFilter && !notify) return
    genreFilter = nextGenre
    updateGenreSelector()
    renderCards()
    if (notify) window.dispatchEvent(new CustomEvent('meguru:video-genre', { detail: { id: genreFilter } }))
  }

  window.addEventListener('meguru:video-genre', (event) => applyGenre(event.detail?.id || 'all'))
  window.addEventListener('meguru:video-catalog-updated', updateGenreSelector)

  function motionIsReduced() {
    return Boolean(window.MeguruMotion?.reduced())
  }

  function animateElements(elements, duration = 480, stagger = 60) {
    if (motionIsReduced() || typeof Element.prototype.animate !== 'function') return
    ;[...elements].slice(0, 10).forEach((element, index) => {
      element.animate([
        { opacity: 0, transform: 'translateY(14px) scale(.985)' },
        { opacity: 1, transform: 'translateY(0) scale(1)' },
      ], {
        duration,
        delay: Math.min(index * stagger, 360),
        easing: 'cubic-bezier(.22, 1, .36, 1)',
        fill: 'none',
      })
    })
  }

  function setupAssetRoulette() {
    const section = document.querySelector('.asset-roulette')
    const experience = document.querySelector('.asset-roulette-experience')
    const stage = document.getElementById('asset-stage')
    const openButton = document.getElementById('asset-open')
    const previous = document.getElementById('asset-prev')
    const next = document.getElementById('asset-next')
    const positionLabel = document.getElementById('asset-position')
    const assetNotice = document.getElementById('asset-notice')
    const transition = document.getElementById('asset-page-transition')
    const transitionTitle = document.getElementById('asset-transition-title')
    const transitionImage = document.getElementById('asset-transition-image')
    if (!section || !experience || !stage || !openButton || !previous || !next || !positionLabel || !assetNotice || !transition || !transitionTitle || !transitionImage || genreButtons.length !== 4) return

    let active = Math.max(0, validGenres.indexOf(genreFilter))
    let position = active
    let departing = false
    let drag = null
    let suppressClick = false
    let tween = 0
    // 開いたときの演出（四つの資産が中心から回りながら広がる）。0 = 中心に集まる、1 = 軌道上
    let introSpread = 1
    let introFade = 1
    let introFrame = 0
    let introTimers = []
    let introAnimations = []
    // 演出に合わせた回転音（story-audio.js の playOrbitIntro）。触れて演出を終えたら止める。
    // 音のファイルの 0 秒が演出の始まり（下の startedAt）にあたる（tools/video-site-audio/render_orbit_intro.py）
    const introSoundSrc = './assets/orbit-intro.mp3?v=20261211-poko'
    let introSound = null
    const count = validGenres.length
    const orbitCenter = stage.querySelector('.asset-orbit-center')
    const normalizeIndex = (index) => (index % count + count) % count
    // -count/2 <= offset < count/2 : 手前を 0 として、右回りが正
    const wrapOffset = (value) => ((value + count / 2) % count + count) % count - count / 2
    const entriesFor = (id) => catalog.entries.filter((entry) => entry?.title && entry?.url && entryGenre(entry) === id)
    const entryFor = (id) => {
      const candidates = entriesFor(id)
      return candidates.find((entry) => entry.key === catalog.currentKey) || candidates.find((entry) => !entry.completed) || candidates[0] || null
    }
    // 資産を選ぶと、動画会員サイトのタスク一覧を開く。物語（シーン3）を終えるまでは、
    // 一覧はすべて見られるが、再生できるのは1つ目の動画（と物語の続きの動画）だけ（video-site-ui.js）
    const memberSite = () => window.MeguruVideoSiteUI || null
    const canOpen = (id) => Boolean(memberSite() || entryFor(id))

    function updateRoulette(animate = false) {
      const id = validGenres[active]
      const entry = entryFor(id)
      stage.dataset.activeGenre = id
      positionLabel.textContent = `${String(active + 1).padStart(2, '0')} / 04`
      openButton.disabled = !canOpen(id) || departing
      openButton.querySelector('span').textContent = canOpen(id) ? `${genreLabels[id]}の動画へ進む` : `${genreLabels[id]}の動画は準備中`
      for (const [index, card] of genreButtons.entries()) {
        const genre = validGenres[index]
        const hasEntry = canOpen(genre)
        const isActive = index === active
        card.tabIndex = isActive ? 0 : -1
        card.setAttribute('aria-label', isActive
          ? `${genreLabels[genre]}。手前で選択中。${hasEntry ? 'エンターまたはタップで動画へ進みます' : '動画は準備中です'}`
          : `${genreLabels[genre]}。回して選択`)
      }
      if (animate) animateElements([document.getElementById('asset-current-title'), document.getElementById('asset-current-copy'), positionLabel], 280, 35)
    }

    // 楕円軌道の寸法を、ステージ幅・円盤サイズ・中央タイトルの高さから決める。
    // 手前の資産は大きく下に、奥の資産は小さく上に来る（奥は中央タイトルの後ろを通る）。
    function orbitGeometry() {
      const styles = getComputedStyle(stage)
      const disc = parseFloat(styles.getPropertyValue('--asset-disc')) || 180
      const backScale = parseFloat(styles.getPropertyValue('--orbit-back-scale')) || .5
      const sample = genreButtons[active].querySelector('.asset-card-label')
      const labelHeight = (sample?.offsetHeight || 48) + 16
      const titleHeight = orbitCenter?.offsetHeight || 80
      const gap = disc < 150 ? 7 : 11
      const width = stage.clientWidth
      const sideRadius = disc * (1 + backScale) / 4
      const rx = Math.max(disc * .72, Math.min(width * .36, width / 2 - sideRadius - 4, 390))
      // 奥の円盤下端〜奥のラベル〜タイトル〜手前の円盤上端が重ならない縦幅
      const ry = (disc * backScale / 2 + labelHeight * backScale + gap + titleHeight + gap + disc / 2) / 2
      const top = 12
      const cy = top + ry + disc * backScale / 2
      // 手前の資産名は下の読み上げ欄に出すので、円盤の下は「タップで動画へ」の分だけ空ける
      const height = Math.ceil(cy + ry + disc / 2 + 30)
      const titleY = cy - ry + disc * backScale / 2 + labelHeight * backScale + gap + titleHeight / 2
      return { disc, backScale, rx, ry, cy, height, titleY }
    }

    function layout(value = position) {
      const { backScale, rx, ry, cy, height, titleY } = orbitGeometry()
      stage.style.height = `${height}px`
      stage.style.setProperty('--orbit-rx', `${rx.toFixed(1)}px`)
      stage.style.setProperty('--orbit-ry', `${ry.toFixed(1)}px`)
      stage.style.setProperty('--orbit-cy', `${cy.toFixed(1)}px`)
      stage.style.setProperty('--orbit-title-y', `${titleY.toFixed(1)}px`)
      for (const [index, card] of genreButtons.entries()) {
        const offset = wrapOffset(index - value)
        const angle = offset * (Math.PI * 2 / count)
        const depth = (Math.cos(angle) + 1) / 2
        const x = Math.sin(angle) * rx * introSpread
        const y = cy + Math.cos(angle) * ry * introSpread
        const scale = (backScale + (1 - backScale) * depth) * (0.2 + 0.8 * Math.min(1, introSpread))
        const slot = Math.round(Math.abs(offset))
        card.style.transform = `translate(-50%, -50%) translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`
        card.style.setProperty('--orbit-depth', depth.toFixed(3))
        card.style.opacity = introFade < 1 ? introFade.toFixed(3) : ''
        card.style.zIndex = String(10 + Math.round(depth * 80))
        card.style.pointerEvents = 'auto'
        card.dataset.orbitSlot = slot === 0 ? 'front' : slot >= count / 2 ? 'back' : 'side'
        card.removeAttribute('aria-hidden')
      }
    }

    // ─── 開いたときの演出 ───
    // 学びの庭（資産を選ぶ画面）を開くと、中心に光が灯り、四つの資産が回りながら中心から軌道へ広がる。
    // 触れる・キーを押す・資産を選ぶと、すぐに最後の並びにする。演出設定が「控えめ」のときは行わない。
    const introParts = () => ({
      floor: stage.querySelector('.asset-orbit-floor'),
      particles: stage.querySelector('.asset-stage-particles'),
      navs: [previous, next],
      heading: section.querySelector('.asset-roulette-heading'),
      panel: section.querySelector('.asset-roulette-panel'),
    })

    function finishIntro() {
      if (!introFrame && !introTimers.length && !introAnimations.length && introSpread === 1 && introFade === 1) return
      window.cancelAnimationFrame(introFrame)
      introFrame = 0
      introTimers.forEach((timer) => window.clearTimeout(timer))
      introTimers = []
      introAnimations.forEach((animation) => { try { animation.cancel() } catch { /* 終わった演出 */ } })
      introAnimations = []
      introSound?.stop?.()
      introSound = null
      introSpread = 1
      introFade = 1
      section.classList.remove('is-intro-pending', 'is-intro-playing')
      stage.querySelectorAll('.asset-orbit-burst, .asset-orbit-shock').forEach((element) => element.remove())
      position = active
      layout(position)
    }

    function introAnimate(element, keyframes, options) {
      if (!element) return
      const animation = element.animate(keyframes, { fill: 'backwards', ...options })
      introAnimations.push(animation)
      animation.finished.then(() => { introAnimations = introAnimations.filter((item) => item !== animation) }).catch(() => {})
    }

    function prepareIntro() {
      window.MeguruStory?.preloadOrbitIntro?.(introSoundSrc)
      introSpread = 0
      introFade = 0
      section.classList.add('is-intro-pending')
      // 見出しや下の読み上げ欄も、この演出の流れで出す（setupFutureMotion の表示演出とは重ねない）
      section.dataset.motionRevealed = 'true'
      layout(active)
    }

    function playIntro() {
      if (!section.classList.contains('is-intro-pending')) return
      const parts = introParts()
      const burst = document.createElement('div')
      burst.className = 'asset-orbit-burst'
      burst.setAttribute('aria-hidden', 'true')
      const shock = document.createElement('div')
      shock.className = 'asset-orbit-shock'
      shock.setAttribute('aria-hidden', 'true')
      stage.insertBefore(shock, stage.querySelector('.asset-card-deck'))
      stage.insertBefore(burst, shock)
      section.classList.remove('is-intro-pending')
      section.classList.add('is-intro-playing')

      const soft = 'cubic-bezier(.22, 1, .36, 1)'
      introAnimate(parts.heading, [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 620, easing: soft })
      // 中心に光が灯り、輪が軌道いっぱいまで広がる
      introAnimate(burst, [
        { opacity: 0, transform: 'translate(-50%, -50%) scale(.15)' },
        { opacity: 1, transform: 'translate(-50%, -50%) scale(.9)', offset: .28 },
        { opacity: 0, transform: 'translate(-50%, -50%) scale(2.3)' },
      ], { duration: 1150, delay: 60, easing: 'cubic-bezier(.2, .7, .3, 1)', fill: 'both' })
      introAnimate(shock, [
        { opacity: 0, transform: 'translate(-50%, -50%) scale(.08)' },
        { opacity: 1, transform: 'translate(-50%, -50%) scale(.42)', offset: .25 },
        { opacity: 0, transform: 'translate(-50%, -50%) scale(1.18)' },
      ], { duration: 1250, delay: 220, easing: 'cubic-bezier(.16, 1, .3, 1)', fill: 'both' })
      introAnimate(parts.floor, [
        { opacity: 0, transform: 'translate(-50%, -50%) scale(.06)' },
        { opacity: 1, transform: 'translate(-50%, -50%) scale(1)' },
      ], { duration: 1300, delay: 160, easing: 'cubic-bezier(.16, 1, .3, 1)' })
      introAnimate(orbitCenter, [
        { opacity: 0, transform: 'translate(-50%, -50%) scale(.82)', filter: 'blur(6px)' },
        { opacity: 1, transform: 'translate(-50%, -50%) scale(1)', filter: 'blur(0)' },
      ], { duration: 760, delay: 820, easing: soft })
      introAnimate(parts.particles, [{ opacity: 0 }, { opacity: 1 }], { duration: 900, delay: 1100, easing: 'ease-out' })
      parts.navs.forEach((button) => introAnimate(button, [{ opacity: 0, transform: 'scale(.7)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 480, delay: 1350, easing: soft }))
      introAnimate(parts.panel, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 620, delay: 1300, easing: soft })

      // 四つの資産：中心から、1回転半しながら軌道へ広がる（少し行き過ぎてから収まる）
      const duration = 1550
      const delay = 180
      const spin = count * 1.5
      const spinCurve = 3.2
      const startedAt = performance.now()
      const overshoot = 1.15
      // 回転音（泡が「ポコポコポコ…」とはじけ、一つごとに音が上がっていく）。回り始め（0.18 秒）から鳴るように
      // 作ってあるので、演出の始まりの時刻を渡して合わせる
      introSound = window.MeguruStory?.playOrbitIntro?.({ startedAt, src: introSoundSrc }) || null
      const frame = (now) => {
        const t = Math.min(1, Math.max(0, (now - startedAt - delay) / duration))
        const back = 1 + (overshoot + 1) * Math.pow(t - 1, 3) + overshoot * Math.pow(t - 1, 2)
        introSpread = Math.max(0, back)
        introFade = Math.min(1, t * 3.4)
        position = active - spin * Math.pow(1 - t, spinCurve)
        layout(position)
        if (t < 1) {
          introFrame = window.requestAnimationFrame(frame)
          return
        }
        introFrame = 0
        introSpread = 1
        introFade = 1
        position = active
        layout(position)
        // 回り終えた。鈴の余韻は、このあと触れても切らずに鳴らしきる
        introSound = null
        // 手前に来た資産を、ひと呼吸だけ明るく光らせる
        const front = genreButtons[active]
        introAnimate(front.querySelector('.asset-card-visual'), [
          { filter: 'brightness(1.65) saturate(1.25)' },
          { filter: 'brightness(1) saturate(1)' },
        ], { duration: 900, easing: 'ease-out' })
        introAnimate(front.querySelector('.asset-card-halo'), [
          { opacity: 1, transform: 'translate(-50%, -50%) scale(.85)' },
          { opacity: 0, transform: 'translate(-50%, -50%) scale(1.5)' },
        ], { duration: 1000, easing: 'cubic-bezier(.2, .7, .3, 1)' })
        introTimers.push(window.setTimeout(() => {
          introTimers = []
          section.classList.remove('is-intro-playing')
          stage.querySelectorAll('.asset-orbit-burst, .asset-orbit-shock').forEach((element) => element.remove())
        }, 1100))
      }
      introFrame = window.requestAnimationFrame(frame)
    }

    function scheduleIntro() {
      const root = document.documentElement
      let started = false
      let observer = null
      let fallback = 0
      const start = () => {
        if (started) return
        started = true
        observer?.disconnect()
        window.clearTimeout(fallback)
        // 読み込み画面が消え始めたら始める（フェードの裏で光が灯り、そのまま広がって見える）
        window.requestAnimationFrame(playIntro)
      }
      if (!root.classList.contains('meguru-site-loading')) {
        start()
        return
      }
      observer = typeof MutationObserver === 'function'
        ? new MutationObserver(() => { if (!root.classList.contains('meguru-site-loading')) start() })
        : null
      observer?.observe(root, { attributes: true, attributeFilter: ['class'] })
      window.addEventListener('meguru:site-loader-hidden', start, { once: true })
      // 読み込み画面の合図が届かない場合でも、資産が見えないままにしない
      fallback = window.setTimeout(start, 6000)
    }

    // 軌道に沿って回す（直線ではなく弧を描いて移動させる）
    function rotateTo(target, duration = 620) {
      window.cancelAnimationFrame(tween)
      tween = 0
      if (motionIsReduced() || duration <= 0) {
        position = target
        layout(position)
        return
      }
      const from = position
      const start = performance.now()
      const ease = (t) => 1 - Math.pow(1 - t, 3)
      const frame = (now) => {
        const t = Math.min(1, (now - start) / duration)
        position = from + (target - from) * ease(t)
        layout(position)
        if (t < 1) tween = window.requestAnimationFrame(frame)
        else {
          tween = 0
          position = normalizeIndex(Math.round(target))
          layout(position)
        }
      }
      tween = window.requestAnimationFrame(frame)
    }

    function stopRotation() {
      window.cancelAnimationFrame(tween)
      tween = 0
    }

    // 回転に合わせた効果音（風切り音・一つ分ごとの刻み・手前に止まったときの鈴）
    function playRotateSound(delta, duration, source) {
      const afterDrag = source === 'drag'
      // ドラッグで資産が変わったときは、指を離した位置が手前ちょうどでも、止まったときの鈴を必ず鳴らす
      // （残りの動きが小さいと無音になっていた）
      if (Math.abs(delta) < .05 && !afterDrag) return
      window.MeguruStory?.playOrbitRotate?.({
        steps: Math.max(1, Math.round(Math.abs(delta))),
        // ドラッグ後は、指で動かした分の刻みを鳴らし済みなので残りの分だけ刻む
        ticks: afterDrag ? Math.round(Math.abs(delta)) : undefined,
        direction: Math.sign(delta) || 1,
        duration: (motionIsReduced() ? 200 : duration) / 1000,
        genre: validGenres[active],
        // ドラッグ後の風切り音は、残りの動きの分だけにする
        air: afterDrag ? Math.min(1, Math.abs(delta) * 2) : 1,
      })
    }

    function select(index, user = true, source = user ? 'user' : 'drag') {
      if (departing) return
      finishIntro()
      active = normalizeIndex(index)
      applyGenre(validGenres[active], true)
      const delta = wrapOffset(active - position)
      const duration = 460 + Math.abs(delta) * 180
      rotateTo(position + delta, duration)
      playRotateSound(delta, duration, source)
      updateRoulette(true)
    }

    function hideTransition() {
      transition.classList.remove('is-active')
      section.classList.remove('is-asset-activating')
      stage.removeAttribute('data-departing-genre')
      genreButtons.forEach((card) => card.classList.remove('is-activating'))
      window.setTimeout(() => { transition.hidden = true }, 220)
      departing = false
      updateRoulette(false)
    }

    function openSelected() {
      if (departing) return
      finishIntro()
      const id = validGenres[active]
      // 決定の音（資産ごとに専用）。手前の資産を決定した時点で、動画の有無にかかわらず鳴らす
      window.MeguruStory?.playOrbitDecide?.({ genre: id })
      const member = memberSite()
      const entry = entryFor(id)
      if (!entry && !member) {
        assetNotice.textContent = `${genreLabels[id]}の動画はまだありません。別の資産を選んでください。`
        animateElements([assetNotice], 240, 0)
        return
      }
      assetNotice.textContent = ''
      const entryIndex = entry ? catalog.entries.findIndex((item) => item.key === entry.key) : -1
      const currentIndex = catalog.entries.findIndex((item) => item.key === catalog.currentKey)
      if (!member && !catalog.allUnlocked && entryIndex !== currentIndex) {
        catalog.openEntry(entry.key)
        return
      }
      departing = true
      updateRoulette(false)
      const openTarget = () => (member ? member.openAsset(id) : catalog.openEntry(entry.key))
      if (motionIsReduced()) {
        openTarget()
        departing = false
        updateRoulette(false)
        return
      }
      const selectedCard = genreButtons[active]
      section.classList.add('is-asset-activating')
      selectedCard.classList.add('is-activating')
      stage.dataset.departingGenre = id
      openButton.querySelector('span').textContent = `${genreLabels[id]}を開いています…`
      transition.dataset.genre = id
      transitionTitle.textContent = `${genreLabels[id]}へ`
      transitionImage.src = `./assets/asset-${id}.webp`
      window.setTimeout(() => {
        transition.hidden = false
        window.requestAnimationFrame(() => window.requestAnimationFrame(() => transition.classList.add('is-active')))
      }, 720)
      window.setTimeout(() => {
        let opened = false
        try { opened = openTarget() } catch { opened = false }
        if (!opened || member || document.body.classList.contains('is-video-player-open')) hideTransition()
      }, 1120)
      window.setTimeout(() => { if (departing) hideTransition() }, 1500)
    }

    genreButtons.forEach((card, index) => {
      card.addEventListener('click', () => {
        if (suppressClick || departing) return
        if (index !== active) select(index)
        else openSelected()
      })
    })
    previous.addEventListener('click', () => select(active - 1))
    next.addEventListener('click', () => select(active + 1))
    openButton.addEventListener('click', openSelected)

    stage.addEventListener('keydown', (event) => {
      finishIntro()
      if (event.key === 'Enter' || event.key === ' ') suppressClick = false
      if (event.key === 'ArrowRight') { event.preventDefault(); select(active + 1) }
      else if (event.key === 'ArrowLeft') { event.preventDefault(); select(active - 1) }
      else if (event.key === 'Home') { event.preventDefault(); select(0) }
      else if (event.key === 'End') { event.preventDefault(); select(validGenres.length - 1) }
      else if (event.key === 'Enter' && event.target === stage) { event.preventDefault(); openSelected() }
    })
    stage.addEventListener('click', (event) => {
      if (!suppressClick) return
      suppressClick = false
      event.preventDefault()
      event.stopImmediatePropagation()
    }, true)
    stage.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || departing || event.target.closest('.asset-roulette-nav')) return
      finishIntro()
      suppressClick = false
      stopRotation()
      drag = { id: event.pointerId, startX: event.clientX, lastX: event.clientX, lastTime: performance.now(), velocity: 0, base: position, slot: Math.round(position) }
      stage.classList.add('is-dragging')
    })
    stage.addEventListener('pointermove', (event) => {
      if (!drag || drag.id !== event.pointerId) return
      const now = performance.now()
      drag.velocity = (event.clientX - drag.lastX) / Math.max(1, now - drag.lastTime)
      drag.lastX = event.clientX
      drag.lastTime = now
      const distance = event.clientX - drag.startX
      if (Math.abs(distance) > 7) suppressClick = true
      const step = Math.max(90, orbitGeometry().rx * 1.15)
      position = drag.base - distance / step
      layout(position)
      // ドラッグ中は、資産が一つ分動くたびに小さく刻む
      const slot = Math.round(position)
      if (slot !== drag.slot) {
        drag.slot = slot
        window.MeguruStory?.playOrbitTick?.()
      }
    })
    // iPhone の Safari は、横への動きを自分の動き（前の画面へもどる、など）だと思うと、指をとちゅうで取り上げる（pointercancel）。
    // 横へ動きだしたら、その前に止めておく。縦の動きは、いつもどおりページのスクロール
    let finger = null
    stage.addEventListener('touchstart', ({ touches }) => {
      finger = touches.length === 1 ? { x: touches[0].clientX, y: touches[0].clientY, ours: false } : null
    }, { passive: true })
    stage.addEventListener('touchmove', (event) => {
      const touch = event.touches[0]
      if (!finger || !touch || event.touches.length > 1 || !event.cancelable) return
      if (!finger.ours) {
        const x = Math.abs(touch.clientX - finger.x)
        const y = Math.abs(touch.clientY - finger.y)
        if (Math.max(x, y) <= 7) return
        if (x <= y) { finger = null; return }
        finger.ours = true
      }
      event.preventDefault()
    }, { passive: false })
    const finishDrag = (event) => {
      if (!drag || drag.id !== event.pointerId) return
      const distance = event.clientX - drag.startX
      const velocity = drag.velocity
      const base = Math.round(drag.base)
      drag = null
      stage.classList.remove('is-dragging')
      let target = Math.round(position)
      if (target === base && (Math.abs(distance) > 55 || Math.abs(velocity) > .45)) target += distance < 0 ? 1 : -1
      if (normalizeIndex(target) !== active) select(target, false, 'drag')
      else rotateTo(position + wrapOffset(active - position), 360)
    }
    window.addEventListener('pointerup', finishDrag)
    stage.addEventListener('pointercancel', () => {
      drag = null
      suppressClick = false
      stage.classList.remove('is-dragging')
      rotateTo(position + wrapOffset(active - position), 360)
    })
    window.addEventListener('resize', () => layout(position), { passive: true })
    document.fonts?.ready?.then(() => layout(position))
    window.addEventListener('meguru:video-catalog-updated', () => updateRoulette(false))
    window.addEventListener('meguru:video-catalog-message', (event) => { assetNotice.textContent = String(event.detail || '') })

    // 学びの庭（資産を選ぶ画面）として開いたときだけ演出する。一覧や動画の画面から開いたときは行わない
    const openedAtHome = !window.location.hash || window.location.hash === '#garden-home'
    if (openedAtHome && !motionIsReduced() && typeof Element.prototype.animate === 'function') {
      prepareIntro()
      scheduleIntro()
    } else {
      layout(active)
    }
    updateRoulette(false)
  }

  function setupFutureMotion() {
    if (motionIsReduced()) return
    const revealGroups = [
      ['.asset-discovery', '.asset-roulette-heading > *, .asset-roulette-panel > *'],
      ['.topic-carousel-section', '.topic-carousel-heading > *, .topic-slide.is-active'],
      ['.garden-body', '.section-heading > *, .daily-link'],
    ]
    const reveal = (root) => {
      if (!root || root.dataset.motionRevealed === 'true') return
      root.dataset.motionRevealed = 'true'
      animateElements(root.querySelectorAll(revealGroups.find(([selector]) => root.matches(selector))?.[1] || ''), 560, 65)
    }
    if (typeof IntersectionObserver !== 'function') {
      revealGroups.forEach(([selector]) => reveal(document.querySelector(selector)))
      return
    }
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        reveal(entry.target)
        observer.unobserve(entry.target)
      }
    }, { rootMargin: '0px 0px -8% 0px', threshold: .08 })
    revealGroups.forEach(([selector]) => {
      const root = document.querySelector(selector)
      if (root) observer.observe(root)
    })
  }

  updateGenreSelector()
  renderCards()
  setupAssetRoulette()
  setupFutureMotion()
})()
