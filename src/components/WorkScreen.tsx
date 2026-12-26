import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { siteUrl } from '@/lib/site-root'
import { playWorkScreenReturnSound } from '@/lib/sound'
import { shuffledWorkLines } from '@/lib/work-lines'
import type { WorkLine } from '@/lib/work-lines'
import { SKY_TONES, skyAt } from '@/lib/work-sky'
import type { SkyTone } from '@/lib/work-sky'
import './WorkScreen.css'

// 作業用画面：トップページを開いたまま放置すると、BGM はそのままで、この画面に切り替わる。
// 庭を歩くドット絵のエコー（ドラゴン）と、いまの時刻。庭の空は、早朝・朝・昼・夕方・夜と、時刻に合わせて少しずつ変わる。エコーは 1 分ごとに、励ましの言葉をかける。
// タップすると、エコーがその場ですぐ笑顔になり、そのままディゾルブでトップページに戻る。
// 絵は tools/work-screen/ の Python で描いて public/work-screen/ に置いている。

const art = (name: string) => siteUrl(`work-screen/${name}.png`)
const ART = ['echo-walk', 'echo-turn', 'heart', 'garden-stars-1', 'garden-stars-2', 'garden-sun', 'garden-moon'].map(art)
const LAYERS = ['sky', 'cloud', 'far', 'mid', 'ground'] as const
type Layer = typeof LAYERS[number]
const layerArt = (layer: Layer, tone: SkyTone) => layer === 'cloud' && !tone.cloud ? null : art(`garden-${layer}-${tone.name}`)
const toneArt = (tone: SkyTone) => LAYERS.flatMap((layer) => layerArt(layer, tone) ?? [])
const loadImage = (src: string) => {
  const image = new Image()
  image.src = src
  return image.decode()
}
const FADE_IN_MS = 1600
// 次の言葉に変わるまで
const LINE_MS = 60 * 1000
// 戻るとき：タップした瞬間に笑顔 → すぐディゾルブ
const GREETING_MS = 420
const DISSOLVE_MS = 650
// トップページの絵の用意が遅い端末でも、これ以上は待たない
const TOP_PAGE_WAIT_MS = 900
const wait = (ms: number) => new Promise<void>((resolve) => { window.setTimeout(resolve, ms) })
// 休ませていたトップページの絵を描ける状態に戻す（ディゾルブの途中で、エコーだけ遅れて出てこないように）
const topPageReady = () => Promise.allSettled(
  Array.from(document.querySelectorAll<HTMLImageElement>('.app-view img')).filter((image) => image.complete).map((image) => image.decode()),
)

// 数字の形（横 5 × 縦 9 の点）
const DIGITS = [
  '.###. #...# #...# #...# #...# #...# #...# #...# .###.',
  '..#.. .##.. ..#.. ..#.. ..#.. ..#.. ..#.. ..#.. .###.',
  '.###. #...# ....# ....# ...#. ..#.. .#... #.... #####',
  '.###. #...# ....# ....# ..##. ....# ....# #...# .###.',
  '...#. ..##. .#.#. .#.#. #..#. #..#. ##### ...#. ...#.',
  '##### #.... #.... ####. #...# ....# ....# #...# .###.',
  '.###. #...# #.... #.... ####. #...# #...# #...# .###.',
  '##### ....# ....# ...#. ...#. ..#.. ..#.. ..#.. ..#..',
  '.###. #...# #...# #...# .###. #...# #...# #...# .###.',
  '.###. #...# #...# #...# .#### ....# ....# #...# .###.',
].map((glyph) => glyph.replace(/ /g, ''))
const COLUMNS = 5
// 切り替わるときに通り抜ける、エコーのたてがみの色
const WAVE_COLORS = ['#f9b0d8', '#c2acf6', '#a2d2fa', '#9fe8d2', '#fde59a']

function DotDigit({ value, x, y, pitch }: { value: number; x: number; y: number; pitch: number }) {
  const [shown, setShown] = useState<{ value: number; previous: number | null }>({ value, previous: null })
  if (shown.value !== value) setShown({ value, previous: shown.value })
  const next = DIGITS[shown.value]
  const before = shown.previous === null ? next : DIGITS[shown.previous]
  const animate = shown.previous !== null
  const size = pitch * 0.82
  return (
    // 数字が変わるたびに作り直して、点の動きをはじめから見せる
    <g key={`${shown.previous}-${shown.value}`}>
      {Array.from(next, (dot, index) => {
        const column = index % COLUMNS
        const row = Math.floor(index / COLUMNS)
        const lit = dot === '#'
        const wasLit = before[index] === '#'
        const motion = !animate ? '' : lit && !wasLit ? ' is-in' : !lit && wasLit ? ' is-out' : lit ? ' is-pass' : ''
        return (
          <rect
            key={index}
            className={`ws-dot${lit ? ' is-lit' : ''}${motion}`}
            style={{ '--step': column + row, '--wave': WAVE_COLORS[(column + row) % WAVE_COLORS.length] } as CSSProperties}
            x={x + column * pitch}
            y={y + row * pitch}
            width={size}
            height={size}
            rx={size * 0.22}
          />
        )
      })}
    </g>
  )
}

function Clock({ now }: { now: Date }) {
  const hours = now.getHours()
  const minutes = now.getMinutes()
  const seconds = now.getSeconds()
  // 時と分だけを、円の真ん中に置く（秒は、まわりの点だけで表す）
  const big = 6
  const left = 100 - (25 * big - big * 0.18) / 2
  const top = 100 - (9 * big - big * 0.18) / 2
  return (
    <svg className="ws-clock-face" viewBox="0 0 200 200" role="img" aria-label={`いまの時刻 ${hours}時${minutes}分`}>
      <circle className="ws-clock-plate" cx="100" cy="100" r="98.5" />
      {/* まわりの 60 個の点：秒が進むごとに 1 つずつともり、1 分たつと順に消える */}
      <g className={seconds === 0 ? 'ws-ticks is-reset' : 'ws-ticks'}>
        {Array.from({ length: 60 }, (_, index) => {
          const angle = (index / 60) * Math.PI * 2 - Math.PI / 2
          return (
            <circle
              key={index}
              className={`ws-tick${index % 5 === 0 ? ' is-hour' : ''}${index <= seconds ? ' is-lit' : ''}${index === seconds ? ' is-now' : ''}`}
              style={{ '--step': index } as CSSProperties}
              cx={100 + Math.cos(angle) * 88}
              cy={100 + Math.sin(angle) * 88}
              r={index % 5 === 0 ? 2.5 : 1.5}
            />
          )
        })}
      </g>
      <g className="ws-digits">
        <DotDigit value={Math.floor(hours / 10)} x={left} y={top} pitch={big} />
        <DotDigit value={hours % 10} x={left + 6 * big} y={top} pitch={big} />
        <g className={`ws-colon${seconds % 2 ? ' is-dim' : ''}`}>
          {[2.5, 5.5].map((row) => (
            <rect key={row} className="ws-dot is-lit" x={left + 12 * big} y={top + row * big} width={big * 0.82} height={big * 0.82} rx={big * 0.18} />
          ))}
        </g>
        <DotDigit value={Math.floor(minutes / 10)} x={left + 14 * big} y={top} pitch={big} />
        <DotDigit value={minutes % 10} x={left + 20 * big} y={top} pitch={big} />
      </g>
    </svg>
  )
}

// いまの時刻（秒の変わり目に合わせて更新する）
function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    let timer = 0
    const tick = () => {
      window.clearTimeout(timer)
      setNow(new Date())
      timer = window.setTimeout(tick, 1005 - (Date.now() % 1000))
    }
    tick()
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return now
}

// 時刻に合わせた空。次の時間帯の絵を読みこめてから切り替える（読みこみ中に庭が消えないように）
function useSky(now: Date) {
  const target = skyAt(now)
  const [ready, setReady] = useState(target)
  const pair = `${target.from.name}-${target.to.name}`
  const readyPair = `${ready.from.name}-${ready.to.name}`
  useEffect(() => {
    if (pair === readyPair) return
    let cancelled = false
    const next = skyAt(new Date())
    void Promise.allSettled([next.from, next.to].flatMap(toneArt).map(loadImage)).then(() => { if (!cancelled) setReady(next) })
    return () => { cancelled = true }
  }, [pair, readyPair])
  // 待っているあいだは、前の組の「次の絵」になりきったところで止めておく（次の組のはじまりと同じ見た目）
  return pair === readyPair ? target : { ...target, from: ready.from, to: ready.to, mix: 1 }
}

// 庭の 1 枚分。いまの時間帯の絵の上に、次の時間帯の絵を少しずつ濃く重ねる
function Tones({ layer, sky }: { layer: Layer; sky: ReturnType<typeof skyAt> }) {
  return [sky.from, sky.to].map((tone, index) => {
    const src = layerArt(layer, tone)
    // 雲のない夜との境目では、雲そのものを出したり消したりする
    const alone = layer === 'cloud' && !(sky.from.cloud && sky.to.cloud)
    return src && <i key={tone.name} className="ws-tone" style={{ backgroundImage: `url("${src}")`, opacity: index ? sky.mix : alone ? 1 - sky.mix : 1 }} />
  })
}

// エコーの吹き出し。1 文字ずつ出てくる
function Bubble({ line, lead }: { line: WorkLine; lead: number }) {
  let index = 0
  return (
    <p className="ws-bubble" role="img" aria-label={line.join('')} style={{ '--lead': `${lead}ms` } as CSSProperties}>
      {line.map((part, row) => (
        <span key={row} className="ws-bubble-row">
          {Array.from(part, (character, column) => <span key={column} style={{ '--step': index++ } as CSSProperties}>{character}</span>)}
        </span>
      ))}
    </p>
  )
}

// ドット絵の 1 ドットの大きさ。画面の実際の画素にぴったり合わせて、ドットの大きさをそろえる
function dotSize() {
  const ratio = window.devicePixelRatio || 1
  // 縦長の画面では、時計とエコーのあいだに吹き出しが入る
  const rows = window.innerWidth / window.innerHeight < 1.25 ? 210 : 190
  const fit = Math.min(window.innerWidth / 112, window.innerHeight / rows, 9)
  return Math.max(1, Math.floor(fit * ratio) / ratio)
}

function useDotSize() {
  const [size, setSize] = useState(dotSize)
  useEffect(() => {
    const update = () => setSize(dotSize())
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  return size
}

export default function WorkScreen({ reduced, soundOn, onCoverChange, onClose }: {
  reduced: boolean
  soundOn: boolean
  // 画面をおおいきったら true、戻り始めたら false（後ろのトップページを休ませるため）
  onCoverChange: (covered: boolean) => void
  onClose: () => void
}) {
  const now = useNow()
  const sky = useSky(now)
  const dot = useDotSize()
  const [phase, setPhase] = useState<'loading' | 'shown' | 'greeting' | 'leaving'>('loading')
  const [lines] = useState(shuffledWorkLines)
  const [spoken, setSpoken] = useState(0)
  const button = useRef<HTMLButtonElement>(null)

  // 絵がそろってから、ゆっくり切り替える
  useEffect(() => {
    let cancelled = false
    const show = () => { if (!cancelled) setPhase((current) => current === 'loading' ? 'shown' : current) }
    const { from, to } = skyAt(new Date())
    void Promise.allSettled([...ART, ...toneArt(from), ...toneArt(to)].map(loadImage)).then(() => {
      show()
      // ほかの時間帯の絵も先に読んでおく（つけたままにして、途中で通信が切れても変わり続けるように）
      if (!cancelled) for (const src of SKY_TONES.flatMap(toneArt)) void loadImage(src).catch(() => undefined)
    })
    const timer = window.setTimeout(show, 5000)
    button.current?.focus({ preventScroll: true })
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [])

  useEffect(() => {
    if (phase !== 'shown') return
    const timer = window.setTimeout(() => onCoverChange(true), FADE_IN_MS)
    return () => window.clearTimeout(timer)
  }, [phase, onCoverChange])
  useEffect(() => () => onCoverChange(false), [onCoverChange])

  useEffect(() => {
    if (phase !== 'shown') return
    const timer = window.setInterval(() => setSpoken((count) => count + 1), LINE_MS)
    return () => window.clearInterval(timer)
  }, [phase])

  useEffect(() => {
    if (phase !== 'greeting') return
    let cancelled = false
    // 笑顔を画面に出してから、後ろのトップページを起こす（先に起こすと、そのぶん笑顔が遅れる）
    const timer = window.setTimeout(() => {
      onCoverChange(false)
      void Promise.all([wait(GREETING_MS), Promise.race([wait(TOP_PAGE_WAIT_MS), wait(0).then(topPageReady)])])
        .then(() => { if (!cancelled) setPhase('leaving') })
    }, 50)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [phase, onCoverChange])

  useEffect(() => {
    if (phase !== 'leaving') return
    const timer = window.setTimeout(onClose, DISSOLVE_MS)
    return () => window.clearTimeout(timer)
  }, [phase, onClose])

  const leave = useCallback(() => {
    if (phase === 'loading') onClose()
    if (phase !== 'shown') return
    playWorkScreenReturnSound(soundOn, 0.05)
    setPhase('greeting')
  }, [phase, soundOn, onClose])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') leave() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [leave])

  return (
    <div
      className={`work-screen is-${phase}${reduced ? ' is-still' : ''}`}
      style={{ '--dot': `${dot}px`, '--fade-in': `${FADE_IN_MS}ms`, '--dissolve': `${DISSOLVE_MS}ms`, '--sky-top': sky.top, '--sky-floor': sky.floor } as CSSProperties}
      role="dialog"
      aria-modal="true"
      aria-label="作業用画面"
    >
      <div className="ws-sky"><Tones layer="sky" sky={sky} /></div>
      <div className="ws-night" style={{ opacity: sky.stars }}>
        <div className="ws-stars" style={{ backgroundImage: `url("${art('garden-stars-1')}")` }} />
        <div className="ws-stars is-second" style={{ backgroundImage: `url("${art('garden-stars-2')}")` }} />
      </div>
      {sky.sun && <img className="ws-orb is-sun" src={art('garden-sun')} alt="" draggable={false} style={{ '--x': sky.sun.x, '--lift': sky.sun.lift } as CSSProperties} />}
      {sky.moon && <img className="ws-orb is-moon" src={art('garden-moon')} alt="" draggable={false} style={{ '--x': sky.moon.x, '--lift': sky.moon.lift } as CSSProperties} />}
      <div className="ws-strip is-cloud"><Tones layer="cloud" sky={sky} /></div>
      <div className="ws-strip is-far"><Tones layer="far" sky={sky} /></div>
      <div className="ws-strip is-mid"><Tones layer="mid" sky={sky} /></div>
      <div className="ws-strip is-ground"><Tones layer="ground" sky={sky} /></div>
      <div className="ws-clock"><Clock now={now} /></div>
      <div className="ws-echo" aria-hidden="true">
        <img src={art('echo-walk')} alt="" draggable={false} />
        <img className="is-blink" src={art('echo-walk')} alt="" draggable={false} />
        <img className="is-turn-shadow" src={art('echo-turn')} alt="" draggable={false} />
        <img className="is-turn" src={art('echo-turn')} alt="" draggable={false} />
      </div>
      <div className="ws-hearts" aria-hidden="true">
        {[0, 1, 2].map((heart) => <img key={heart} src={art('heart')} alt="" draggable={false} />)}
      </div>
      <Bubble key={spoken} line={lines[spoken % lines.length]} lead={spoken ? 250 : FADE_IN_MS} />
      <button ref={button} type="button" className="ws-open" onClick={leave}>
        <span>タップでトップページを開く</span>
      </button>
    </div>
  )
}
