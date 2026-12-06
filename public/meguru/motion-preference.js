(() => {
  'use strict'

  let reduced = false
  try {
    const saved = JSON.parse(localStorage.getItem('meguru-echo-prototype-v1') || '{}')
    reduced = saved.motionPreference === 'reduced'
  } catch {
    reduced = false
  }

  document.documentElement.classList.toggle('motion-reduced', reduced)
  document.documentElement.classList.toggle('motion-full', !reduced)
  window.MeguruMotion = Object.freeze({ reduced: () => reduced })

  // HTMLに置かれた初期文・後の場面の画像を、各シーンのrender完了前に見せない。
  // deferスクリプトと初期レイアウトの反映を待ってから、正しい場面だけを開く。
  const revealStory = () => {
    if (!document.documentElement.classList.contains('story-booting')) return
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        document.documentElement.classList.remove('story-booting')
        document.documentElement.classList.add('story-ready')
      })
    })
  }
  // defer実行中はreadyStateがinteractiveになるため、loadingだけで判定しない。
  // DOMContentLoadedまで待ち、後に読み込まれる各シーンのapp.jsの初期renderを優先する。
  if (document.readyState === 'complete') revealStory()
  else document.addEventListener('DOMContentLoaded', revealStory, { once: true })
})()
