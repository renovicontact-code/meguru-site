(() => {
  'use strict'

  const catalog = window.MeguruVideoCatalog
  const section = document.querySelector('.topic-carousel-section')
  const scroller = document.getElementById('topic-carousel')
  const track = document.getElementById('topic-carousel-track')
  const dots = document.getElementById('topic-carousel-dots')
  const previous = document.getElementById('topic-prev')
  const next = document.getElementById('topic-next')
  const autoButton = document.getElementById('topic-auto')
  const status = document.getElementById('topic-carousel-status')
  const description = section?.querySelector('.topic-carousel-heading p')
  if (!section || !scroller || !track || !dots || !previous || !next || !autoButton || !status) return
  if (!catalog || !Array.isArray(catalog.entries)) { section.hidden = true; return }

  let entries = []
  let slides = []
  let active = 0
  let auto = false
  let autoTimer = 0
  let scrollFrame = 0
  let dragged = false
  let pointerX = 0
  let pointerScroll = 0
  let genreFilter = document.querySelector('.asset-discovery')?.dataset.activeGenre || 'all'
  const validGenres = ['financial', 'human', 'relationship', 'experience']
  const genreLabels = {
    all: 'すべての資産', financial: '金融資産', human: '人的資産', relationship: '関係資産', experience: '経験資産',
  }
  const entryGenre = (entry) => {
    const value = entry?.content?.genre || entry?.genre || 'financial'
    return validGenres.includes(value) ? value : 'financial'
  }
  const reduced = () => Boolean(window.MeguruMotion?.reduced()) || window.matchMedia('(prefers-reduced-motion: reduce)').matches

  function imageFor(entry) {
    if (entry.key === 'scene2') return './assets/garden.webp'
    if (entry.key === 'scene4') return './assets/video-book-cover.png'
    return `${(window.__SITE_ROOT__||'/')}echo-archive-images/book-${entryGenre(entry)}.webp`
  }

  function scheduleAuto() {
    window.clearTimeout(autoTimer)
    if (!auto || entries.length < 2 || document.hidden) return
    autoTimer = window.setTimeout(() => {
      goTo(active === entries.length - 1 ? 0 : active + 1, false)
    }, 6000)
  }

  function setAuto(value) {
    auto = Boolean(value) && !reduced() && entries.length > 1
    autoButton.setAttribute('aria-pressed', String(auto))
    autoButton.querySelector('span').textContent = auto ? '自動切替を停止' : '自動でめぐる'
    scheduleAuto()
  }

  function updateActive(index) {
    if (!entries.length) {
      active = 0
      previous.disabled = true
      next.disabled = true
      status.textContent = `${genreLabels[genreFilter]}・0本`
      return
    }
    active = Math.max(0, Math.min(entries.length - 1, index))
    slides.forEach((slide, slideIndex) => slide.classList.toggle('is-active', slideIndex === active))
    for (const [dotIndex, dot] of [...dots.children].entries()) {
      dot.setAttribute('aria-current', dotIndex === active ? 'true' : 'false')
    }
    previous.disabled = active === 0
    next.disabled = active === entries.length - 1
    status.textContent = `${active + 1} / ${entries.length}・${entries[active]?.title || ''}`
    scheduleAuto()
  }

  function goTo(index, user = true) {
    if (!slides.length) return
    const target = Math.max(0, Math.min(slides.length - 1, index))
    if (user) setAuto(false)
    scroller.scrollTo({ left: slides[target].offsetLeft, behavior: reduced() ? 'auto' : 'smooth' })
    updateActive(target)
  }

  function render(animate = false) {
    const availableEntries = catalog.entries.filter((entry) => entry && entry.title && entry.url)
    entries = availableEntries.filter((entry) => genreFilter === 'all' || entryGenre(entry) === genreFilter)
    section.hidden = availableEntries.length === 0
    section.dataset.activeGenre = genreFilter
    track.replaceChildren()
    track.classList.toggle('is-empty', entries.length === 0)
    dots.replaceChildren()
    slides = []
    active = Math.min(active, Math.max(0, entries.length - 1))
    if (description) {
      description.textContent = genreFilter === 'all'
        ? '画像をめぐり、確認したい動画を選べます。'
        : `${genreLabels[genreFilter]}の動画を${entries.length}本表示しています。`
    }

    if (!entries.length) {
      setAuto(false)
      previous.disabled = true
      next.disabled = true
      autoButton.disabled = true
      autoButton.title = 'この資産の動画はまだありません'
      const empty = document.createElement('div')
      empty.className = 'topic-carousel-empty'
      const title = document.createElement('strong')
      title.textContent = `${genreLabels[genreFilter]}の動画はまだありません`
      const copy = document.createElement('span')
      copy.textContent = '別の資産を選ぶと、そのジャンルの動画を確認できます。'
      empty.append(title, copy)
      track.appendChild(empty)
      updateActive(0)
      return
    }

    entries.forEach((entry, index) => {
      const slide = document.createElement('article')
      slide.className = 'topic-slide'
      slide.dataset.videoKey = entry.key
      slide.setAttribute('role', 'group')
      slide.setAttribute('aria-roledescription', 'スライド')
      slide.setAttribute('aria-label', `${index + 1} / ${entries.length}・${entry.title}`)
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'topic-slide-action'
      button.setAttribute('aria-label', `${entry.title}の動画を確認する`)
      const image = document.createElement('img')
      image.src = imageFor(entry)
      image.alt = ''
      image.draggable = false
      image.loading = index === 0 ? 'eager' : 'lazy'
      image.addEventListener('error', () => {
        if (!image.src.endsWith('/assets/garden.webp')) image.src = './assets/garden.webp'
      }, { once: true })
      const shade = document.createElement('span')
      shade.className = 'topic-slide-shade'
      const content = document.createElement('span')
      content.className = 'topic-slide-content'
      const group = document.createElement('small')
      group.textContent = `${genreLabels[entryGenre(entry)]} / ${entry.groupName || '動画トピック'}`
      const title = document.createElement('strong')
      title.textContent = entry.title
      const summary = document.createElement('span')
      summary.className = 'topic-slide-summary'
      summary.textContent = entry.summary || ''
      const open = document.createElement('span')
      open.className = 'topic-slide-open'
      open.textContent = '動画を確認する'
      content.append(group, title, summary, open)
      button.append(image, shade, content)
      button.addEventListener('click', (event) => {
        if (dragged) { event.preventDefault(); return }
        setAuto(false)
        catalog.openEntry(entry.key)
      })
      slide.appendChild(button)
      track.appendChild(slide)
      slides.push(slide)

      const dot = document.createElement('button')
      dot.type = 'button'
      dot.className = 'topic-carousel-dot'
      dot.setAttribute('aria-label', `${index + 1}番目の動画「${entry.title}」を表示`)
      dot.addEventListener('click', () => goTo(index, true))
      dots.appendChild(dot)
    })
    autoButton.disabled = reduced() || entries.length < 2
    autoButton.title = reduced() ? '静止モードでは手動で移動できます' : entries.length < 2 ? '動画が1本だけです' : ''
    if (reduced() || entries.length < 2) setAuto(false)
    updateActive(active)
    if (animate && !reduced() && typeof Element.prototype.animate === 'function') {
      slides.slice(0, 6).forEach((slide, index) => {
        slide.animate([
          { opacity: .35, transform: 'translateX(18px) scale(.985)' },
          { opacity: 1, transform: 'translateX(0) scale(1)' },
        ], { duration: 360, delay: index * 55, easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'none' })
      })
    }
  }

  previous.addEventListener('click', () => goTo(active - 1, true))
  next.addEventListener('click', () => goTo(active + 1, true))
  autoButton.addEventListener('click', () => setAuto(!auto))
  scroller.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight') { event.preventDefault(); goTo(active + 1, true) }
    else if (event.key === 'ArrowLeft') { event.preventDefault(); goTo(active - 1, true) }
    else if (event.key === 'Home') { event.preventDefault(); goTo(0, true) }
    else if (event.key === 'End') { event.preventDefault(); goTo(entries.length - 1, true) }
  })
  scroller.addEventListener('pointerdown', (event) => {
    setAuto(false)
    dragged = false
    pointerX = event.clientX
    pointerScroll = scroller.scrollLeft
  })
  scroller.addEventListener('pointermove', (event) => {
    if (Math.abs(event.clientX - pointerX) > 10 || Math.abs(scroller.scrollLeft - pointerScroll) > 10) dragged = true
  })
  scroller.addEventListener('pointerup', () => window.setTimeout(() => { dragged = false }, 100))
  scroller.addEventListener('pointercancel', () => window.setTimeout(() => { dragged = false }, 100))
  scroller.addEventListener('scroll', () => {
    window.cancelAnimationFrame(scrollFrame)
    scrollFrame = window.requestAnimationFrame(() => {
      let nearest = active
      let distance = Infinity
      slides.forEach((slide, index) => {
        const current = Math.abs(slide.offsetLeft - scroller.scrollLeft)
        if (current < distance) { distance = current; nearest = index }
      })
      if (nearest !== active) updateActive(nearest)
    })
  }, { passive: true })
  scroller.addEventListener('mouseenter', () => window.clearTimeout(autoTimer))
  scroller.addEventListener('mouseleave', scheduleAuto)
  scroller.addEventListener('focusin', () => window.clearTimeout(autoTimer))
  scroller.addEventListener('focusout', scheduleAuto)
  document.addEventListener('visibilitychange', scheduleAuto)
  window.addEventListener('resize', () => {
    if (slides[active]) scroller.scrollTo({ left: slides[active].offsetLeft, behavior: 'auto' })
  }, { passive: true })
  window.addEventListener('meguru:video-catalog-updated', () => render(false))
  window.addEventListener('meguru:video-genre', (event) => {
    const id = event.detail?.id || 'all'
    const nextGenre = id === 'all' || validGenres.includes(id) ? id : 'all'
    if (nextGenre === genreFilter) return
    setAuto(false)
    genreFilter = nextGenre
    active = 0
    render(true)
    scroller.scrollTo({ left: 0, behavior: 'auto' })
  })
  window.addEventListener('meguru:video-catalog-message', (event) => { status.textContent = String(event.detail || '') })

  render(false)
  if (!reduced() && entries.length > 1) setAuto(true)
})()
