import { useLayoutEffect, useRef } from 'react'
import { dragonGeometry, layoutObstacles, overlapArea, whenDragonImageReady, type Rect } from './dragonLayout'

// 弱ったドラゴン（エコー）にふれたときのセリフ。
// 画面下の「＋」メニューの位置は変えず、セリフの側がエコーの実際の位置を測って置き場所を決める。
// 置き場所の候補：エコーの絵のすぐ横（生命力のカードの反対側）→ エコー（とカード）の上 → カードの下・横。
// 「次の一歩」「＋」、開いているメニューの項目、生命力のカードには重ねない。
const GAP = 14
const EDGE = 16
const HEADER_BOTTOM = 64
const MIN_SIDE_WIDTH = 180
// メニューの項目が開ききるまでの時間（habitatOrbitPillIn 760ms ＋ 遅れ）
const MENU_SETTLE_MS = 900
// スマホでエコーが大きくなり、セリフが上の「次の一歩」にしか入らないときは、
// そのあいだだけ「次の一歩」を薄く隠し、セリフはこの時間で消えて「次の一歩」を戻す。
const CROWDED_WHISPER_MS = 7000

type Placement = 'left' | 'right' | 'above' | 'stack'
type Candidate = { placement: Placement; left: number; top: number; width: number; height: number; tailX?: number }

export default function DragonWhisper({ text, layoutKey }: { text: string; layoutKey?: string }) {
  const bubbleRef = useRef<HTMLParagraphElement>(null)

  useLayoutEffect(() => {
    const bubble = bubbleRef.current
    if (!bubble) return
    let yieldingDock: HTMLElement | null = null
    let expireTimer = 0
    let expired = false
    const restoreDock = () => {
      yieldingDock?.classList.remove('is-yielding')
      yieldingDock = null
    }
    const yieldDock = (dock: HTMLElement | null) => {
      if (expired || !dock) {
        restoreDock()
        return
      }
      if (yieldingDock !== dock) restoreDock()
      dock.classList.add('is-yielding')
      yieldingDock = dock
      if (!expireTimer) {
        expireTimer = window.setTimeout(() => {
          expired = true
          bubble.classList.add('is-expired')
          restoreDock()
        }, CROWDED_WHISPER_MS)
      }
    }
    const place = () => {
      if (expired) return
      const dragon = dragonGeometry()
      if (!dragon) return
      const viewportWidth = window.innerWidth
      const viewportHeight = window.innerHeight
      const card = document.querySelector<HTMLElement>('.habitat-dragon-vital-card')
      // 卵・孵化したエコーは、絵の上の名前と生命力の札を「上にあるカード」として扱う。
      const echoLabels = card ? [] : [...document.querySelectorAll<HTMLElement>('.habitat-echo-name, .habitat-memory-vitality')]
      const labelBoxes = echoLabels.map((label) => label.getBoundingClientRect()).filter((box) => box.width > 0)
      const cardBox = card?.getBoundingClientRect() ?? (labelBoxes.length ? {
        left: Math.min(...labelBoxes.map((box) => box.left)),
        top: Math.min(...labelBoxes.map((box) => box.top)),
        right: Math.max(...labelBoxes.map((box) => box.right)),
        bottom: Math.max(...labelBoxes.map((box) => box.bottom)),
      } : undefined)
      const cardRect: Rect | null = cardBox ? { left: cardBox.left, top: cardBox.top, right: cardBox.right, bottom: cardBox.bottom } : null
      const cardPlacement = card?.dataset.placement ?? (cardRect ? 'above' : undefined)
      const obstacles = layoutObstacles()
      // 名前と生命力の札は、ほかに置き場所がないときだけ、セリフが一時的に重なってもよい。
      const labelRect = card ? null : cardRect
      if (cardRect && !labelRect) obstacles.push(cardRect)
      bubble.style.right = 'auto'
      bubble.style.bottom = 'auto'

      const measure = (maxWidth: number) => {
        bubble.style.setProperty('--whisper-max', `${Math.floor(maxWidth)}px`)
        const rect = bubble.getBoundingClientRect()
        return { width: rect.width, height: rect.height }
      }
      const rectOf = (c: Candidate): Rect => ({ left: c.left, top: c.top, right: c.left + c.width, bottom: c.top + c.height })
      const fits = (c: Candidate) => c.left >= EDGE - 1 && c.left + c.width <= viewportWidth - EDGE + 1 && c.top >= HEADER_BOTTOM - 1 && c.top + c.height <= viewportHeight - EDGE + 1
      const collision = (c: Candidate) => obstacles.reduce((sum, obstacle) => sum + overlapArea(rectOf(c), obstacle, 6), 0)
      const labelCollision = (c: Candidate) => (labelRect ? overlapArea(rectOf(c), labelRect, 6) : 0)
      // 横に置く候補は、上の「次の一歩」などに重なるときだけ、その下まで下げる。
      const pushBelow = (c: Candidate) => {
        for (let i = 0; i < 4; i += 1) {
          const blocker = [...obstacles, ...(labelRect ? [labelRect] : [])].find((obstacle) => overlapArea(rectOf(c), obstacle, 6) > 0)
          if (!blocker || blocker.bottom + 10 + c.height > viewportHeight - EDGE) break
          c.top = blocker.bottom + 10
        }
        return c
      }

      const candidates: Candidate[] = []
      // 1. エコーの絵のすぐ横。生命力のカードが右にあるときは左、左にあるときは右。
      const side: Placement = cardPlacement === 'left' ? 'right' : 'left'
      const sideCandidate = () => {
        let top = Math.max(HEADER_BOTTOM, dragon.top + 8)
        const spaceAt = (y0: number, y1: number) => {
          const span = dragon.extent(y0, y1) ?? { left: dragon.centerX, right: dragon.centerX }
          return { span, space: side === 'left' ? span.left - GAP - EDGE : viewportWidth - EDGE - span.right - GAP }
        }
        let { space } = spaceAt(top, top + 80)
        if (space < MIN_SIDE_WIDTH) return null
        const size = measure(Math.min(320, space))
        const candidate: Candidate = { placement: side, left: 0, top, ...size }
        const align = () => {
          const result = spaceAt(candidate.top, candidate.top + candidate.height)
          candidate.left = side === 'left' ? result.span.left - GAP - candidate.width : result.span.right + GAP
          return result.space
        }
        space = align()
        pushBelow(candidate)
        if (candidate.top !== top) {
          top = candidate.top
          space = align()
        }
        return space >= candidate.width ? candidate : null
      }
      const besideDragon = sideCandidate()
      if (besideDragon) candidates.push(besideDragon)
      // 2. エコーの上。生命力のカードがエコーの上にあるときは、さらにその上。
      // 卵・エコーの名前と生命力の札はいつも絵の上にある（ふれたときに絵が弾んでも判定を変えない）。
      const cardAbove = cardRect && cardPlacement === 'above' && (labelRect !== null || cardRect.bottom <= dragon.top + 12)
      {
        const size = measure(Math.min(340, viewportWidth - EDGE * 2))
        const anchorTop = cardAbove && cardRect ? cardRect.top : dragon.top
        const left = Math.max(EDGE, Math.min(viewportWidth - EDGE - size.width, dragon.centerX - size.width / 2))
        const above: Candidate = { placement: 'above', left, top: anchorTop - size.height - 8, ...size, tailX: Math.max(18, Math.min(size.width - 18, dragon.centerX - left)) }
        // 開いたメニューの項目などにかかるときは、その上まで持ち上げる。
        for (let i = 0; i < 4; i += 1) {
          const blocker = obstacles.find((obstacle) => overlapArea(rectOf(above), obstacle, 6) > 0)
          if (!blocker || blocker.top - 10 - above.height < HEADER_BOTTOM) break
          above.top = blocker.top - 10 - above.height
        }
        candidates.push(above)
      }
      // 2'. 卵・孵化したエコーで、札の上に入らないとき（スマホの「次の一歩」の下など）は、絵のすぐ上に札ごと重ねて置く。
      if (labelRect) {
        const size = measure(Math.min(340, viewportWidth - EDGE * 2))
        const left = Math.max(EDGE, Math.min(viewportWidth - EDGE - size.width, dragon.centerX - size.width / 2))
        candidates.push({ placement: 'above', left, top: dragon.top - size.height - 8, ...size, tailX: Math.max(18, Math.min(size.width - 18, dragon.centerX - left)) })
      }
      if (cardRect && !labelRect) {
        if (!cardAbove) {
          // 3. 生命力のカードがエコーの横にあるときは、そのカードのすぐ下。
          const size = measure(Math.max(MIN_SIDE_WIDTH, cardRect.right - cardRect.left))
          const left = Math.max(EDGE, Math.min(viewportWidth - EDGE - size.width, cardRect.left))
          candidates.push({ placement: 'stack', left, top: cardRect.bottom + 10, ...size })
          // 「＋」にかかるときは、その左（スマートフォンの横向き）
          const plusLeft = document.querySelector('.habitat-place-trigger')?.getBoundingClientRect().left ?? 0
          if (plusLeft - 10 - EDGE >= MIN_SIDE_WIDTH) {
            const narrow = measure(plusLeft - 10 - EDGE)
            candidates.push({ placement: 'stack', left: Math.min(left, plusLeft - 10 - narrow.width), top: cardRect.bottom + 10, ...narrow })
          }
        } else {
          // 4. 生命力のカードが離れて上にあるとき（小さな画面）は、カードとエコーのあいだ。
          const between = measure(Math.min(340, viewportWidth - EDGE * 2))
          if (dragon.top - cardRect.bottom >= between.height) {
            const left = Math.max(EDGE, Math.min(viewportWidth - EDGE - between.width, dragon.centerX - between.width / 2))
            candidates.push({ placement: 'above', left, top: cardRect.bottom + 8, ...between, tailX: Math.max(18, Math.min(between.width - 18, dragon.centerX - left)) })
          }
          // 5. 生命力のカードがエコーの上にあって、その上に入らないときは、カードの横。
          for (const next of ['right', 'left'] as const) {
            const space = next === 'right' ? viewportWidth - EDGE - cardRect.right - GAP : cardRect.left - GAP - EDGE
            if (space < MIN_SIDE_WIDTH) continue
            const size = measure(Math.min(320, space))
            candidates.push({ placement: 'stack', left: next === 'right' ? cardRect.right + GAP : cardRect.left - GAP - size.width, top: Math.max(HEADER_BOTTOM, cardRect.top), ...size })
          }
        }
      }

      const chosen = candidates.find((c) => fits(c) && collision(c) === 0 && labelCollision(c) === 0)
        ?? candidates.find((c) => fits(c) && collision(c) === 0)
        ?? [...candidates].sort((a, b) => (collision(a) + (fits(a) ? 0 : 1e6)) - (collision(b) + (fits(b) ? 0 : 1e6)))[0]
      if (!chosen) return
      // 選ばれなかった候補の幅で測ったままにしないよう、選んだ候補の幅に戻す。
      bubble.style.setProperty('--whisper-max', `${Math.ceil(chosen.width)}px`)
      bubble.style.left = `${Math.round(Math.max(EDGE, Math.min(viewportWidth - EDGE - chosen.width, chosen.left)))}px`
      bubble.style.top = `${Math.round(Math.max(HEADER_BOTTOM, Math.min(viewportHeight - EDGE - chosen.height, chosen.top)))}px`
      if (chosen.tailX !== undefined) bubble.style.setProperty('--whisper-tail-x', `${chosen.tailX}px`)
      bubble.dataset.placement = chosen.placement
      const dock = document.querySelector<HTMLElement>('.habitat-next-step-dock:not(.is-hidden)')
      const dockBox = dock?.getBoundingClientRect()
      // 縁が数ピクセルかかるだけなら、「次の一歩」はそのまま見せる。
      const chosenRect = rectOf(chosen)
      const overDock = dockBox && dockBox.height > 0 && overlapArea(chosenRect, { left: dockBox.left, top: dockBox.top, right: dockBox.right, bottom: dockBox.bottom }) > 0
        ? Math.min(chosenRect.bottom, dockBox.bottom) - Math.max(chosenRect.top, dockBox.top) > 6
        : false
      yieldDock(overDock ? dock : null)
    }
    place()
    // 生命力のカードは同じ描画で位置が決まり、メニューの項目は少し遅れて開ききるので、あとでもう一度合わせる。
    const frame = window.requestAnimationFrame(place)
    const settle = window.setTimeout(place, MENU_SETTLE_MS)
    const stopWaiting = whenDragonImageReady(place)
    const observer = new ResizeObserver(place)
    observer.observe(document.documentElement)
    return () => {
      window.cancelAnimationFrame(frame)
      window.clearTimeout(settle)
      window.clearTimeout(expireTimer)
      stopWaiting()
      observer.disconnect()
      restoreDock()
    }
  }, [text, layoutKey])

  return <p ref={bubbleRef} className="habitat-whisper habitat-weak-dragon-whisper is-placed" aria-live="polite">{text}</p>
}
