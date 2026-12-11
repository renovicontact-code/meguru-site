(() => {
  'use strict'

  const ACTIVE_KEY = 'meguru-active-scene-v1'
  const REGISTERED_KEY = 'meguru-salon-profile-registered-v1'
  const SCENE_KEYS = {
    2: 'meguru-scene2-progress-v1',
    3: 'meguru-scene3-progress-v1',
    4: 'meguru-scene4-progress-v1',
    5: 'meguru-scene5-progress-v1',
    6: 'meguru-scene6-progress-v1',
    7: 'meguru-scene7-progress-v1',
    8: 'meguru-scene8-progress-v1',
    9: 'meguru-scene9-progress-v1',
    10: 'meguru-scene10-progress-v1',
  }

  function read(key) {
    try { return JSON.parse(localStorage.getItem(key) || '{}') } catch { return {} }
  }

  function activeScene() {
    const saved = read(ACTIVE_KEY)
    const scene = Number(saved.scene)
    return SCENE_KEYS[scene] ? scene : null
  }

  function mark(scene) {
    if (!SCENE_KEYS[scene]) return
    try { localStorage.setItem(ACTIVE_KEY, JSON.stringify({ scene, updatedAt: new Date().toISOString() })) } catch { /* 保存できない場合も現在の物語は継続 */ }
  }

  function clear() {
    try { localStorage.removeItem(ACTIVE_KEY) } catch { /* 次回も現在の保存状態で判定 */ }
  }

  function completed(scene) {
    const progress = read(SCENE_KEYS[scene])
    if (scene === 2) return Boolean(progress.completedAt)
    if ([3, 4, 5, 6, 8].includes(scene)) return progress.completed === true || progress.homeReturned === true
    if (scene === 7) return progress.homeReturned === true
    if (scene === 9) return progress.deferred === true || progress.introCompleted === true
    if (scene === 10) return progress.completed === true || progress.homeReturned === true || progress.deferred === true
    return true
  }

  function resetProgress(scene) {
    const key = SCENE_KEYS[scene]
    const current = read(key)
    let next = null
    if (scene === 3) {
      next = {
        ...current,
        stage: 's1', lineIndex: 0,
        pageReceived: false, noteSaved: false, bound: false,
        dragonRevealStarted: false, dragonArrivalConfirmed: false,
        completed: false, nextSceneReady: false, completedAt: undefined,
      }
    } else if (scene === 4) {
      next = {
        ...current,
        version: 1,
        stage: 's6', lineIndex: 0,
        learningCompleted: true,
        pageReceived: true,
        pageId: current.pageId || 'learning-page-ECHO-V1201818908-01-V02',
        pageReceivedAt: current.pageReceivedAt || current.learningCompletedAt || new Date().toISOString(),
        noteSaved: false, bound: false, vitalityApplied: false,
        completed: false, completedAt: undefined,
      }
    } else if (scene === 5) {
      // 学びの書の案内を終えた記録（中級・上級の解放）は消さない（戻るで ?restart=1 の画面を読み直したときなど）
      const finished = current.completed === true || typeof current.tutorialCompletedAt === 'string'
      next = finished
        ? { version: 1, stage: 's1', lineIndex: 0, completed: true, completedAt: current.completedAt, tutorialCompletedAt: current.tutorialCompletedAt }
        : { version: 1, stage: 's1', lineIndex: 0 }
    } else if (scene === 6) {
      next = {
        version: 1,
        stage: 's1', lineIndex: 0,
        recoverySnapshot: 100,
        recoveryAchievedAt: current.recoveryAchievedAt,
      }
    } else if (scene === 7) {
      next = { version: 1, stage: 's1', lineIndex: 0 }
    } else if (scene === 8) {
      next = { version: 1, stage: 's1', lineIndex: 0 }
    } else if (scene === 9) {
      next = { version: 1, stage: 's1', lineIndex: 0, eligibleAt: current.eligibleAt }
    } else if (scene === 10) {
      next = {
        version: 1,
        stage: 's1', lineIndex: 0,
        form: current.form,
        previousStage: current.previousStage,
        evolutionSaved: current.evolutionSaved === true,
        evolutionSavedAt: current.evolutionSavedAt,
        evolutionStep: 0,
        evolutionViewed: false,
        reasonViewed: false,
        bookViewed: false,
        completed: false,
      }
    }

    try {
      if (scene === 2) localStorage.removeItem(key)
      else if (next) localStorage.setItem(key, JSON.stringify(next))
      return true
    } catch {
      return false
    }
  }

  function destination(scene) {
    if (scene === 2) return ((window.__SITE_ROOT__||'/')+'meguru/scene2/index.html?start=scene1&restart=1')
    return `${(window.__SITE_ROOT__||'/')}meguru/scene${scene}/index.html?restart=1`
  }

  window.MeguruSceneReturn = Object.freeze({ mark, clear })

  const sceneMatch = location.pathname.match(/\/meguru\/scene(2|3|4|5|6|7|8|9|10)\//)
  if (sceneMatch) {
    const params = new URLSearchParams(location.search)
    if (params.get('preview') === '1') return
    const scene = Number(sceneMatch[1])
    if (params.get('restart') === '1') resetProgress(scene)
    mark(scene)
    document.addEventListener('click', (event) => {
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest('.home-link, [data-choice="later"], [data-choice="home"], #home-return, #workshop-home')) clear()
    }, true)
    return
  }

  const siteRootPath = new URL(window.__SITE_ROOT__ || '/', location.href).pathname
  if (location.pathname !== siteRootPath && location.pathname !== siteRootPath + 'index.html') return
  try { if (localStorage.getItem(REGISTERED_KEY) !== 'true') return } catch { return }
  const scene = activeScene()
  if (!scene) return
  if (completed(scene)) {
    clear()
    return
  }
  if (!resetProgress(scene)) {
    clear()
    return
  }
  location.replace(destination(scene))
})()
