import { useEffect, useRef } from 'react'
import './EchoBlink.css'

// 相棒のまばたき。いつもの絵（CompanionPicture.tsx）と同じボタンの中に置き、目を閉じた目もとだけの絵を、ほんの一瞬だけ重ねる。
// 間隔は 4〜9 秒のあいだでばらばら、ときどき続けて 2 回。弱っているほど、ゆっくり閉じて、ゆっくり開く。
// 絵が読めないとき・画面を見ていないとき・ふれて体が動いているあいだは、まばたきをしない。
const WAIT = [4000, 9000]
const FIRST_WAIT = [2200, 4500]
const TWICE = 0.15

const between = ([min, max]: number[]) => min + Math.random() * (max - min)

// いつもの絵にかかっている色の調整（弱ったドラゴンの、くすんだ色など）だけを写す。影は、目もとの形の影が出てしまうので除く
function withoutShadow(filter: string): string {
  let rest = filter
  for (let start = rest.indexOf('drop-shadow('); start >= 0; start = rest.indexOf('drop-shadow(')) {
    let depth = 0
    let end = start + 'drop-shadow'.length
    do {
      if (rest[end] === '(') depth += 1
      if (rest[end] === ')') depth -= 1
      end += 1
    } while (depth > 0 && end < rest.length)
    rest = rest.slice(0, start) + rest.slice(end)
  }
  return rest.trim() || 'none'
}

export default function EchoBlink({ src, level }: { src: string; level: 1 | 2 | 3 | 4 }) {
  const layerRef = useRef<HTMLSpanElement | null>(null)

  useEffect(() => {
    const layer = layerRef.current
    const eyes = layer?.querySelector('img')
    const button = layer?.parentElement
    if (!layer || !eyes || !button || typeof layer.animate !== 'function') return
    // いま表に出ている、いつもの絵（表情やひとりの時間の絵のあいだは、なし）
    const usualBody = () => button.querySelector<HTMLImageElement>(':scope > img:not(.is-behind, [data-face], [data-off-time])')
    let timer = 0
    let blinking: Animation | null = null
    let stopped = false
    // 閉じる・閉じている・開く（ミリ秒）
    const [close, hold, open] = [[60, 70, 100], [70, 100, 120], [110, 190, 190], [160, 300, 260]][level - 1]

    const wait = (range: number[]) => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => blink(Math.random() < TWICE), between(range))
    }
    const blink = (again: boolean) => {
      if (stopped) return
      const body = usualBody()
      const moving = body?.getAnimations().some((animation) => animation.playState === 'running')
      if (document.hidden || !body || moving || !eyes.naturalWidth || !body.complete || !body.naturalWidth) {
        wait(WAIT)
        return
      }
      const look = window.getComputedStyle(body)
      layer.style.filter = withoutShadow(look.filter)
      const shut = look.opacity
      const total = close + hold + open
      const animation = layer.animate(
        [{ opacity: 0, easing: 'ease-in' }, { opacity: shut, offset: close / total }, { opacity: shut, offset: (close + hold) / total, easing: 'ease-out' }, { opacity: 0 }],
        { duration: total },
      )
      blinking = animation
      animation.onfinish = () => {
        blinking = null
        if (stopped) return
        if (again) timer = window.setTimeout(() => blink(false), 120)
        else wait(WAIT)
      }
    }
    // ふれると体がはずむ。目もとだけが取り残されないよう、まばたきの途中ならやめる
    const touched = () => {
      blinking?.cancel()
      blinking = null
      wait(FIRST_WAIT)
    }
    button.addEventListener('click', touched)
    wait(FIRST_WAIT)
    return () => {
      stopped = true
      window.clearTimeout(timer)
      blinking?.cancel()
      button.removeEventListener('click', touched)
    }
  }, [src, level])

  return (
    <span className="echo-blink" ref={layerRef} aria-hidden="true">
      <img key={src} src={src} alt="" draggable="false" decoding="async" />
    </span>
  )
}
