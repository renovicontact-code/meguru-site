(() => {
  'use strict'

  const desires = Object.freeze([
    Object.freeze({ id: 'survival', label: '生存' }),
    Object.freeze({ id: 'belonging', label: '愛・所属' }),
    Object.freeze({ id: 'power', label: '力' }),
    Object.freeze({ id: 'freedom', label: '自由' }),
    Object.freeze({ id: 'fun', label: '楽しみ' }),
  ])

  const forms = Object.freeze({
    financial: Object.freeze({ label: '森系', src: ((window.__SITE_ROOT__||'/')+'echo-art/infant/forest-1.webp') }),
    human: Object.freeze({ label: '獣系', src: ((window.__SITE_ROOT__||'/')+'echo-art/infant/animal-1.webp') }),
    relationship: Object.freeze({ label: 'ドラゴン系', src: ((window.__SITE_ROOT__||'/')+'echo-art/infant/dragon-1.webp') }),
    experience: Object.freeze({ label: '精霊系', src: ((window.__SITE_ROOT__||'/')+'echo-art/infant/spirit-1.webp') }),
  })

  // 添付表どおり。行が1位、列が2位の基本欲求。
  const formByDesire = Object.freeze({
    survival: Object.freeze({ survival: 'financial', belonging: 'human', power: 'financial', freedom: 'financial', fun: 'experience' }),
    belonging: Object.freeze({ survival: 'human', belonging: 'human', power: 'relationship', freedom: 'human', fun: 'experience' }),
    power: Object.freeze({ survival: 'financial', belonging: 'relationship', power: 'relationship', freedom: 'relationship', fun: 'experience' }),
    freedom: Object.freeze({ survival: 'financial', belonging: 'relationship', power: 'relationship', freedom: 'relationship', fun: 'experience' }),
    fun: Object.freeze({ survival: 'experience', belonging: 'human', power: 'experience', freedom: 'experience', fun: 'experience' }),
  })

  function resolve(primary, secondary) {
    return formByDesire[primary]?.[secondary] ?? null
  }

  window.MeguruDesireEvolution = Object.freeze({ desires, forms, resolve })
})()
