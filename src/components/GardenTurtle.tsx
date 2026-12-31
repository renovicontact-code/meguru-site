import { useEffect, useState, useSyncExternalStore } from 'react'
import { gardenLight } from '../lib/garden-light'
import { turtleSpot, TURTLE_LENGTH } from '../lib/garden-turtle'
import type { TurtleDay } from '../lib/garden-turtle'
import { sanctuaryArtRect } from '../lib/sanctuary-cover'
import { siteUrl } from '../lib/site-root'
import './GardenTurtle.css'

// 庭を1年かけて横切る亀（道と日付の決まりは src/lib/garden-turtle.ts、いつ動かすかは src/hooks/use-turtle-day.ts）。
// 説明は、画面のどこにも出さない。

// 絵の決まり（tools/garden-turtle）：足もとのまん中が anchor、頭からしっぽまでが length 画素。
// 左向きの絵も同じ。日はいつも右から当たるので、右向きの絵を裏返しては使わない
const ART = { width: 720, height: 312, anchorX: 462, anchorY: 196, length: 480 }

// 日かげの絵と、その上に重ねる日なたの絵。足の出し方は4とおりで、1日に1歩なので、日ごとに変わる
const pictures = (direction: TurtleDay['direction'], steps: number) =>
  ['shade', 'sun'].map((part) => siteUrl(`meguru/assets/garden-turtle/${direction}-${steps % 4}-${part}.webp?v=1`))

// 先に読み込んだ絵。手放すと、かくれているあいだにブラウザが捨ててしまい、戻った最初の一コマに間に合わないので、持ちつづける
const kept = new Map<string, HTMLImageElement>()

// あすからの3日ぶんの絵（右はし・左はしに着いたあとは、逆向き）を、先に読み込んでおく。
// 開いたままのタブに次の日に戻ったとき、足だけがあとから変わって、動いたように見えないように。
function useComingPictures({ day, days, steps, direction }: TurtleDay) {
  useEffect(() => {
    let timer = 0
    const load = () => {
      timer = window.setTimeout(() => {
        const coming = [1, 2, 3].flatMap((ahead) => {
          const turned = day + ahead > days
          return pictures(turned === (direction === 'right') ? 'left' : 'right', steps + ahead)
        })
        for (const src of kept.keys()) if (!coming.includes(src)) kept.delete(src)
        for (const src of coming) {
          if (kept.has(src)) continue
          const image = new Image()
          image.src = src
          kept.set(src, image)
        }
      }, 1200)
    }
    // 最初の表示が終わるまでは読まない（庭の絵を先にする）
    if (document.documentElement.classList.contains('meguru-content-waiting')) window.addEventListener('meguru:site-loader-hidden', load, { once: true })
    else load()
    return () => {
      window.removeEventListener('meguru:site-loader-hidden', load)
      window.clearTimeout(timer)
    }
  }, [day, days, steps, direction])
}

// 窓の高さ（innerHeight は、指で拡大すると変わる端末がある）
const readWindowHeight = () => document.documentElement.clientHeight
const watchWindow = (changed: () => void) => {
  window.addEventListener('resize', changed)
  return () => window.removeEventListener('resize', changed)
}

/** width・height は庭の大きさ（CSS の px）。largeCompanion は、庭にいるのが最初のドラゴンか卵のとき */
export default function GardenTurtle({ day, width, height, largeCompanion = false }: { day: TurtleDay; width: number; height: number; largeCompanion?: boolean }) {
  useComingPictures(day)
  const windowHeight = useSyncExternalStore(watchWindow, readWindowHeight)
  const spot = turtleSpot(width, height, day.progress, largeCompanion, windowHeight)
  const [shade, sun] = pictures(day.direction, day.steps)
  // 読み込めなかった絵は出さない（こわれた絵の印を、芝生に出さない）。次の日の絵に変わったら、また出す
  const [lost, setLost] = useState<{ shade: string; part: 'sun' | 'all' | null }>({ shade, part: null })
  if (lost.shade !== shade) setLost({ shade, part: null })
  if (!spot || lost.part === 'all') return null
  const scale = spot.metre * TURTLE_LENGTH / ART.length
  // 庭が暗いときの四隅の影（.habitat-lakeside::after のだ円のグラデーション）の、この場所での濃さ
  const eerie = 0.08 + 0.8 * Math.min(1, Math.hypot((spot.x / width - 0.5) / 0.707, (spot.y / height - 0.58) / 0.82))
  // 日なたの絵を、どれだけ重ねるか。体にそって5か所の日当たりに合わせるので、光のすじのふちでは、頭やしっぽだけが日なたに入る
  const artScale = scale / sanctuaryArtRect(width, height).scale
  const sunlight = `linear-gradient(to right, ${[0, 1, 2, 3, 4].map((i) => {
    const light = gardenLight(spot.artX + (ART.width * i / 4 - ART.anchorX) * artScale, spot.artY)
    return `rgb(0 0 0 / ${light.toFixed(3)}) ${i * 25}%`
  }).join(', ')})`
  return (
    <div
      className={`garden-turtle${spot.behind ? ' is-behind' : ''}`}
      aria-hidden="true"
      style={{
        width: ART.width * scale,
        height: ART.height * scale,
        // 1日の歩みは1px に満たないこともあるので、丸めない
        transform: `translate(${spot.x - ART.anchorX * scale}px, ${spot.y - ART.anchorY * scale}px)`,
        '--turtle-eerie': (eerie * 0.85).toFixed(3),
      } as React.CSSProperties}
    >
      {/* 竜の影（DragonShadow.tsx）が通るあいだ、ここだけが暗くなる。data-ground は、足もとの、庭の絵の上での場所 */}
      <div className="garden-turtle-body" data-ground={`${spot.artX.toFixed(1)} ${spot.artY.toFixed(1)}`}>
        <img src={shade} alt="" draggable="false" decoding="sync" onError={() => setLost({ shade, part: 'all' })} />
        {lost.part !== 'sun' && (
          <img src={sun} alt="" draggable="false" decoding="sync" style={{ maskImage: sunlight, WebkitMaskImage: sunlight }} onError={() => setLost((now) => now.part === 'all' ? now : { shade, part: 'sun' })} />
        )}
      </div>
    </div>
  )
}
