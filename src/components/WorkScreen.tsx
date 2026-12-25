import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { siteUrl } from '@/lib/site-root'
import './WorkScreen.css'

// 作業用画面：トップページを開いたまま放置すると、BGM はそのままで、この画面に切り替わる。
// 夜の庭を歩くドット絵のエコー（ドラゴン）と、いまの時刻。タップするとトップページに戻る。
// 絵は tools/work-screen/ の Python で描いて public/work-screen/ に置いている。

const art = (name: string) => siteUrl(`work-screen/${name}.png`)
const ART = ['echo-walk', 'garden-ground', 'garden-mid', 'garden-far', 'garden-sky', 'garden-stars-1', 'garden-stars-2'].map(art)
const FADE_IN_MS = 1600
const FADE_OUT_MS = 520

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
  const big = 5.5
  const small = 2.7
  const left = 100 - (25 * big - big * 0.18) / 2
  const top = 60
  const smallLeft = 100 - (11 * small - small * 0.18) / 2
  const smallTop = 127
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
      <g className="ws-digits is-seconds">
        <DotDigit value={Math.floor(seconds / 10)} x={smallLeft} y={smallTop} pitch={small} />
        <DotDigit value={seconds % 10} x={smallLeft + 6 * small} y={smallTop} pitch={small} />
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

// ドット絵の 1 ドットの大きさ。画面の実際の画素にぴったり合わせて、ドットの大きさをそろえる
function dotSize() {
  const ratio = window.devicePixelRatio || 1
  const fit = Math.min(window.innerWidth / 112, window.innerHeight / 190, 9)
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

// 表示しているあいだは、画面が自動で消えないようにする（対応していない端末では何もしない）
function useScreenAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null
    let ended = false
    const keep = async () => {
      if (ended || document.visibilityState !== 'visible' || !navigator.wakeLock || (lock && !lock.released)) return
      try {
        const next = await navigator.wakeLock.request('screen')
        if (ended) void next.release()
        else lock = next
      } catch { /* 電池の節約中などで断られたら、そのまま */ }
    }
    void keep()
    document.addEventListener('visibilitychange', keep)
    return () => {
      ended = true
      document.removeEventListener('visibilitychange', keep)
      void lock?.release().catch(() => {})
    }
  }, [])
}

export default function WorkScreen({ reduced, onCoverChange, onClose }: {
  reduced: boolean
  // 画面をおおいきったら true、戻り始めたら false（後ろのトップページを休ませるため）
  onCoverChange: (covered: boolean) => void
  onClose: () => void
}) {
  const now = useNow()
  const dot = useDotSize()
  const [phase, setPhase] = useState<'loading' | 'shown' | 'leaving'>('loading')
  const button = useRef<HTMLButtonElement>(null)
  useScreenAwake()

  // 絵がそろってから、ゆっくり切り替える
  useEffect(() => {
    let cancelled = false
    const show = () => { if (!cancelled) setPhase((current) => current === 'loading' ? 'shown' : current) }
    void Promise.allSettled(ART.map((src) => {
      const image = new Image()
      image.src = src
      return image.decode()
    })).then(show)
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
    return () => {
      window.clearTimeout(timer)
      onCoverChange(false)
    }
  }, [phase, onCoverChange])

  useEffect(() => {
    if (phase !== 'leaving') return
    const timer = window.setTimeout(onClose, FADE_OUT_MS)
    return () => window.clearTimeout(timer)
  }, [phase, onClose])

  const leave = useCallback(() => setPhase('leaving'), [])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') leave() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [leave])

  return (
    <div
      className={`work-screen is-${phase}${reduced ? ' is-still' : ''}`}
      style={{ '--dot': `${dot}px`, '--fade-in': `${FADE_IN_MS}ms`, '--fade-out': `${FADE_OUT_MS}ms` } as CSSProperties}
      role="dialog"
      aria-modal="true"
      aria-label="作業用画面"
    >
      <div className="ws-stars" style={{ backgroundImage: `url("${art('garden-stars-1')}")` }} />
      <div className="ws-stars is-second" style={{ backgroundImage: `url("${art('garden-stars-2')}")` }} />
      <div className="ws-sky" style={{ backgroundImage: `url("${art('garden-sky')}")` }} />
      <div className="ws-strip is-far" style={{ backgroundImage: `url("${art('garden-far')}")` }} />
      <div className="ws-strip is-mid" style={{ backgroundImage: `url("${art('garden-mid')}")` }} />
      <div className="ws-strip is-ground" style={{ backgroundImage: `url("${art('garden-ground')}")` }} />
      <div className="ws-clock"><Clock now={now} /></div>
      <div className="ws-echo" aria-hidden="true">
        <img src={art('echo-walk')} alt="" draggable={false} />
        <img className="is-blink" src={art('echo-walk')} alt="" draggable={false} />
      </div>
      <button ref={button} type="button" className="ws-open" onClick={leave}>
        <span>タップでトップページを開く</span>
      </button>
    </div>
  )
}
