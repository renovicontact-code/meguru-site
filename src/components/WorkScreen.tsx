import { Fragment, useCallback, useEffect, useImperativeHandle, useRef, useState, useSyncExternalStore } from 'react'
import type { CSSProperties, PointerEvent, Ref, RefObject } from 'react'
import { keepFinger } from '@/lib/keep-finger'
import { siteUrl } from '@/lib/site-root'
import { useWorkTreasure } from '@/hooks/use-work-treasure'
import { DEFAULT_BGM_VOLUME, playWorkScreenReturnSound, playWorkTreasureSound } from '@/lib/sound'
import { WORK_COMPANIONS, isHandsFree } from '@/lib/work-companion'
import type { WorkCompanion } from '@/lib/work-companion'
import { shuffledWorkLines } from '@/lib/work-lines'
import type { WorkLine } from '@/lib/work-lines'
import { MOOD_COLUMNS, moodRows, playWorkMotion, previewWorkMoods, workMoods } from '@/lib/work-moods'
import type { WorkMotion } from '@/lib/work-moods'
import { WORK_SCENES, readWorkScene, saveWorkScene, workAct } from '@/lib/work-scenes'
import type { WorkScene } from '@/lib/work-scenes'
import { SKY_TONES, lampAt, mixColor, skyAt } from '@/lib/work-sky'
import type { SkyTone } from '@/lib/work-sky'
import { TREASURE_GOAL_MS, TREASURE_TIERS, durationLabel } from '@/lib/work-treasure'
import type { TreasureTier, WorkTreasure } from '@/lib/work-treasure'
import './WorkScreen.css'

// 作業用画面：トップページを開いたまま放置すると、BGM はそのままで、この画面に切り替わる。
// いまの相棒と同じ姿のドット絵（lib/work-companion.ts）と、いまの時刻。空は、早朝・朝・昼・夕方・夜と、時刻に合わせて少しずつ変わる。エコーは 1 分ごとに、励ましの言葉をかける（卵のあいだは、言葉なし）。
// 「場面を変える」で、おさんぽ・筋トレ・トレーニング・ランニング・読書・勉強の画面に切り替わる（lib/work-scenes.ts）。
// どの場面でも、ときどき、表情の変わる短いしぐさをはさむ（lib/work-moods.ts）。
// 1 日に出していた時間の合計が 1 時間・3 時間になると、宝箱をもらえる（lib/work-treasure.ts）。
// 「ミュート」と音量のつまみは、この画面で流れる音（BGM・宝箱・戻るときの音）だけに効く。トップページに戻ると、サイトの設定の音に戻る。
// 管理者だけに「キャラを変える」が出る。この画面の見た目だけを変えるもので、エコーの記録は変えない（トップページに戻ると、いまの相棒に戻る）。
// 「トップページに戻る」を押すと、エコーがその場ですぐ笑顔になり、そのままディゾルブで戻る（ほかの場所をタップしても戻らない）。
// 絵は tools/work-screen/ の Python で描いて public/work-screen/ に置いている。

const art = (name: string) => siteUrl(`work-screen/${name}.png`)
// 相棒ごとの絵。はじめのドラゴンの絵は、work-screen/ の直下にある
const friendArt = (companion: WorkCompanion, name: string) => art(companion === 'first' ? name : `${companion}/${name}`)
type Layer = 'sky' | 'cloud' | 'far' | 'mid' | 'ground' | 'course'
const layerArt = (layer: Layer, tone: SkyTone) => (
  layer === 'cloud' && !tone.cloud ? null : art(layer === 'course' ? `course-${tone.name}` : `garden-${layer}-${tone.name}`)
)
// 時刻で色が変わる絵（ステージには空がない。部屋の空は、窓から見える）
const toneLayers = (scene: WorkScene): Layer[] => {
  if (scene.place === 'stage') return []
  const sky: Layer[] = ['sky', 'cloud', 'far', 'mid']
  return scene.place === 'room' ? sky : [...sky, scene.id === 'running' ? 'course' : 'ground']
}
const toneArt = (scene: WorkScene, tone: SkyTone) => toneLayers(scene).flatMap((layer) => layerArt(layer, tone) ?? [])
// 時刻で変わらない絵
const sceneArt = (scene: WorkScene, companion: WorkCompanion) => [
  ...(scene.act ? [`scene-${scene.id}-echo`, `scene-${scene.id}-smile`] : ['echo-walk', 'echo-turn']).map((name) => friendArt(companion, name)),
  ...[
    'heart',
    ...(scene.place === 'stage' ? ['stage-back', 'stage-eq', 'stage-floor-1', 'stage-floor-2', 'stage-beam-1', 'stage-beam-2'] : ['garden-stars-1', 'garden-stars-2', 'garden-sun', 'garden-moon']),
    ...(scene.place === 'room' ? [`room-${scene.id}-day`, `room-${scene.id}-night`] : []),
    ...(scene.id === 'reading' ? ['fire'] : []),
  ].map(art),
]
const loadImage = (src: string) => {
  const image = new Image()
  image.src = src
  return image.decode()
}
// その場面をすぐに見せるのに要る絵を読みこむ
const loadScene = (scene: WorkScene, companion: WorkCompanion) => {
  const { from, to } = skyAt(new Date())
  return Promise.allSettled([...sceneArt(scene, companion), ...toneArt(scene, from), ...toneArt(scene, to)].map(loadImage))
}
const FADE_IN_MS = 1600
// 場面の切り替え：いったん暗くして、絵を入れ替えてから明るくする
const CURTAIN_MS = 280
// 宝箱をもらったお祝いを出しておく長さ
const WON_MS = 12 * 1000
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
function useSky(now: Date, scene: WorkScene) {
  const target = skyAt(now)
  const [ready, setReady] = useState(target)
  const pair = `${target.from.name}-${target.to.name}`
  const readyPair = `${ready.from.name}-${ready.to.name}`
  useEffect(() => {
    if (pair === readyPair) return
    let cancelled = false
    const next = skyAt(new Date())
    void Promise.allSettled([next.from, next.to].flatMap((tone) => toneArt(scene, tone)).map(loadImage)).then(() => { if (!cancelled) setReady(next) })
    return () => { cancelled = true }
  }, [pair, readyPair, scene])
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

// 場面ごとのエコー。ふだんの絵（ws-day）の上に、とちゅうのしぐさの絵（is-mood。はじめは見えない）を重ねておく。動かすのは lib/work-moods.ts
function Friend({ ref, scene, companion, reduced, shown, preview, lineAt }: {
  ref: Ref<Pick<WorkMotion, 'look' | 'joy'>>
  scene: WorkScene
  companion: WorkCompanion
  reduced: boolean
  shown: boolean
  preview: string | null
  // 次の言葉が出る時刻
  lineAt: RefObject<number>
}) {
  const day = useRef<HTMLDivElement>(null)
  const film = useRef<HTMLImageElement>(null)
  const motion = useRef<WorkMotion>(null)
  const act = workAct(scene, isHandsFree(companion))
  const moods = reduced ? undefined : workMoods(scene.id, companion)
  useEffect(() => {
    if (reduced || !day.current) return
    // drawn を付けておくと、端末に残っている古い絵と、新しい表が組にならない
    const src = moods ? `${friendArt(companion, `mood-${scene.id}`)}?v=${moods.drawn}` : ''
    const player = playWorkMotion({ scene, companion, day: day.current, film: film.current, src, preview, lineAt: () => lineAt.current })
    motion.current = player
    return () => {
      motion.current = null
      player.stop()
    }
  }, [scene, companion, reduced, moods, preview, lineAt])
  useEffect(() => { motion.current?.show(shown) }, [scene, companion, reduced, moods, preview, lineAt, shown])
  useImperativeHandle(ref, () => ({
    look: (say) => { if (motion.current) motion.current.look(say); else say() },
    joy: () => motion.current?.joy(),
  }), [])
  return (
    <>
      <div className={act ? 'ws-act' : 'ws-echo'} aria-hidden="true">
        <div ref={day} className="ws-day">
          {act ? <img className="is-act" src={friendArt(companion, `scene-${scene.id}-echo`)} alt="" draggable={false} style={{ '--cells': act.cells } as CSSProperties} /> : (
            <>
              <img src={friendArt(companion, 'echo-walk')} alt="" draggable={false} />
              <div className="ws-lids"><img className="is-blink" src={friendArt(companion, 'echo-walk')} alt="" draggable={false} /></div>
            </>
          )}
        </div>
        {act ? <img className="is-smile" src={friendArt(companion, `scene-${scene.id}-smile`)} alt="" draggable={false} style={{ '--cells': 4 } as CSSProperties} /> : (
          <>
            <img className="is-turn-shadow" src={friendArt(companion, 'echo-turn')} alt="" draggable={false} />
            <img className="is-turn" src={friendArt(companion, 'echo-turn')} alt="" draggable={false} />
          </>
        )}
      </div>
      {moods && (
        <div className="ws-act is-mood" aria-hidden="true">
          <img ref={film} alt="" decoding="sync" draggable={false} style={{ '--cells': MOOD_COLUMNS, '--rows': moodRows(moods) } as CSSProperties} />
        </div>
      )}
    </>
  )
}

// 音のボタンの絵（横 15 × 縦 11 の点）。鳴っているときは音の波（小さい音なら 1 本）、消しているときは×
const SPEAKER = {
  low: '.....##........ ....###........ ...####........ #######...#.... #######....#... #######....#... #######....#... #######...#.... ...####........ ....###........ .....##........',
  on: '.....##........ ....###......#. ...####.......# #######...#...# #######....#..# #######....#..# #######....#..# #######...#...# ...####.......# ....###......#. .....##........',
  off: '.....##........ ....###........ ...####........ #######.#...#.. #######..#.#... #######...#.... #######..#.#... #######.#...#.. ...####........ ....###........ .....##........',
}
function SpeakerIcon({ look }: { look: keyof typeof SPEAKER }) {
  return (
    <svg viewBox="0 0 15 11" shapeRendering="crispEdges" aria-hidden="true">
      {SPEAKER[look].split(' ').flatMap((row, y) => Array.from(row.matchAll(/#+/g), (run) => (
        <rect key={`${y}-${run.index}`} x={run.index} y={y} width={run[0].length} height={1} />
      )))}
    </svg>
  )
}

// 縦長のスマホ：下にはボタンが並びきらないので、音の操作を右上に縦に置く（見た目は WorkScreen.css の .is-upright）
const UPRIGHT = '(max-width: 599px) and (max-aspect-ratio: 5/4)'
const watchUpright = (update: () => void) => {
  const query = window.matchMedia(UPRIGHT)
  query.addEventListener('change', update)
  return () => query.removeEventListener('change', update)
}
const isUpright = () => window.matchMedia(UPRIGHT).matches

// 音量のつまみ。指でなぞる・押す・矢印キーで、5 ずつ動く
const VOLUME_STEP = 5
const VOLUME_KEYS: Record<string, number> = { ArrowUp: VOLUME_STEP, ArrowRight: VOLUME_STEP, ArrowDown: -VOLUME_STEP, ArrowLeft: -VOLUME_STEP, PageUp: 20, PageDown: -20, Home: -100, End: 100 }
// つまみが端で止まる位置（WorkScreen.css の --end と同じ）
const VOLUME_END = 12
function VolumeSlider({ volume, muted, upright, onChange }: { volume: number; muted: boolean; upright: boolean; onChange: (volume: number) => void }) {
  const change = (next: number) => {
    const value = Math.min(100, Math.max(0, Math.round(next / VOLUME_STEP) * VOLUME_STEP))
    if (value !== volume || muted) onChange(value)
  }
  const follow = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const ratio = upright
      ? (box.bottom - VOLUME_END - event.clientY) / (box.height - VOLUME_END * 2)
      : (event.clientX - box.left - VOLUME_END) / (box.width - VOLUME_END * 2)
    change(ratio * 100)
  }
  return (
    <div
      ref={keepFinger}
      className="ws-volume"
      role="slider"
      tabIndex={0}
      aria-label="音量"
      aria-orientation={upright ? 'vertical' : 'horizontal'}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={volume}
      aria-valuetext={muted ? `${volume}％（ミュート中）` : `${volume}％`}
      style={{ '--level': volume / 100 } as CSSProperties}
      onPointerDown={(event) => {
        if (event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        follow(event)
      }}
      onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) follow(event) }}
      onKeyDown={(event) => {
        const move = VOLUME_KEYS[event.key]
        if (!move) return
        event.preventDefault()
        change(volume + move)
      }}
    >
      <i className="ws-volume-track"><i className="ws-volume-fill" /></i>
      <i className="ws-volume-knob" />
    </div>
  )
}

// 今日のスリープ時間と、宝箱までの進み具合
function TreasureBar({ treasure }: { treasure: WorkTreasure }) {
  const next = TREASURE_TIERS.find((tier) => !treasure.earned.includes(tier.id))
  const minutes = Math.floor(treasure.ms / 60000)
  return (
    <div className="ws-treasure">
      <p className="ws-treasure-text">
        <span>今日 {durationLabel(treasure.ms)}</span>
        {/* 残りは切り上げる（「あと0分」にしない） */}
        <span>{next ? `次の宝箱まで ${durationLabel(Math.max(1, Math.ceil((next.ms - treasure.ms) / 60000)) * 60000)}` : '今日の宝箱は、ぜんぶ獲得！'}</span>
      </p>
      <div
        className="ws-treasure-track"
        role="progressbar"
        aria-label="今日のスリープモードの時間"
        aria-valuemin={0}
        aria-valuemax={TREASURE_GOAL_MS / 60000}
        aria-valuenow={Math.min(TREASURE_GOAL_MS / 60000, minutes)}
        aria-valuetext={`${durationLabel(treasure.ms)}。3時間で2つ目の宝箱`}
      >
        <i className="ws-treasure-fill" style={{ clipPath: `inset(0 ${100 - Math.min(100, (treasure.ms / TREASURE_GOAL_MS) * 100)}% 0 0)` }} />
        {TREASURE_TIERS.map((tier) => {
          const earned = treasure.earned.includes(tier.id)
          return (
            <span key={tier.id} className={`ws-treasure-goal${earned ? ' is-earned' : ''}`} style={{ left: `${(tier.ms / TREASURE_GOAL_MS) * 100}%` }}>
              <img src={art(`chest-${tier.id}`)} alt="" draggable={false} />
              {earned && [0, 1].map((spark) => <img key={spark} className="ws-spark" src={art('spark')} alt="" draggable={false} />)}
              <b>{earned ? '獲得済み' : tier.label}</b>
            </span>
          )
        })}
      </div>
    </div>
  )
}

// 宝箱をもらった瞬間のお祝い
function TreasureWon({ tier }: { tier: TreasureTier }) {
  return (
    <div className="ws-won" role="status">
      <div className="ws-won-card">
        <div className="ws-won-chest" aria-hidden="true">
          <img src={art(`chest-${tier}`)} alt="" draggable={false} />
          {[0, 1, 2, 3, 4, 5].map((spark) => <img key={spark} className="ws-spark" src={art('spark')} alt="" draggable={false} />)}
        </div>
        <p><strong>宝箱を獲得！</strong><span>今日 {TREASURE_TIERS.find((item) => item.id === tier)?.label}達成</span></p>
      </div>
    </div>
  )
}

// 場面・キャラをえらぶ小さな窓
type PickerItem = { id: string; name: string; image: string; group?: string }
function Picker({ title, tag, notes, items, current, onPick, onClose }: { title: string; tag?: string; notes?: readonly string[]; items: readonly PickerItem[]; current: string; onPick: (id: string) => void; onClose: () => void }) {
  const card = useRef<HTMLDivElement>(null)
  const chosen = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const [box, button] = [card.current, chosen.current]
    button?.focus({ preventScroll: true })
    // 窓の中に入りきらないときは、いま選んでいるものが見えるところまで送る
    if (box && button) box.scrollTop += button.getBoundingClientRect().top - box.getBoundingClientRect().top - (box.clientHeight - button.offsetHeight) / 2
  }, [])
  return (
    <div className="ws-picker" onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div ref={card} className="ws-picker-card" role="dialog" aria-modal="true" aria-label={title}>
        <div className="ws-picker-head">
          <h2>{title}{tag && <small>{tag}</small>}</h2>
          <button type="button" onClick={onClose}>とじる</button>
        </div>
        {notes && <p className="ws-picker-note">{notes.map((note) => <span key={note}>{note}</span>)}</p>}
        <div className={`ws-picker-list${items.length > 6 ? ' is-many' : ''}`}>
          {items.map((item, index) => {
            const picked = item.id === current
            return (
              <Fragment key={item.id}>
                {item.group && item.group !== items[index - 1]?.group && <h3>{item.group}</h3>}
                <button ref={picked ? chosen : undefined} type="button" aria-pressed={picked} onClick={() => onPick(item.id)}>
                  <img src={item.image} alt="" width={192} height={152} loading="lazy" draggable={false} />
                  {/* 長い名前は「りゅうじん／ドラゴン」のように、区切りのよいところで折り返す */}
                  <span>{item.name.split(/(?=ドラゴン(?: |$))/).map((part, at) => <Fragment key={part}>{at > 0 && <wbr />}{part}</Fragment>)}</span>
                </button>
              </Fragment>
            )
          })}
        </div>
      </div>
    </div>
  )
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

export default function WorkScreen({ companion: ownCompanion, canSwitch, reduced, soundOn, volume, siteVolume, onSoundChange, onCoverChange, onClose }: {
  // いまの相棒（この画面に出てくるドット絵）
  companion: WorkCompanion
  // 「キャラを変える」を出すか（管理者だけ）
  canSwitch: boolean
  reduced: boolean
  // この画面で鳴らすかどうかと、その音量（サイトの音の設定とは別。App.tsx）
  soundOn: boolean
  volume: number
  // サイトの設定の BGM 音量。この画面を開いたときと、トップページに戻ったときの音量
  siteVolume: number
  onSoundChange: (on: boolean, volume: number) => void
  // 画面をおおいきったら true、戻り始めたら false（後ろのトップページを休ませるため）
  onCoverChange: (covered: boolean) => void
  onClose: () => void
}) {
  const now = useNow()
  const [preview] = useState(() => previewWorkMoods(window.location.search))
  const [scene, setScene] = useState(() => preview.scene ?? readWorkScene())
  const [companion, setCompanion] = useState(ownCompanion)
  const sky = useSky(now, scene)
  const lamp = lampAt(now)
  const dot = useDotSize()
  const upright = useSyncExternalStore(watchUpright, isUpright)
  const muted = !soundOn || volume === 0
  // 宝箱と、戻るときの音も、下げたぶんだけ小さくする
  const effectLevel = siteVolume > 0 ? Math.min(1, volume / siteVolume) : 1
  const [phase, setPhase] = useState<'loading' | 'shown' | 'greeting' | 'leaving'>('loading')
  const [lines] = useState(shuffledWorkLines)
  const [spoken, setSpoken] = useState(0)
  const [picking, setPicking] = useState<'scene' | 'companion' | null>(null)
  // 切り替え先の場面とキャラ（暗くしているあいだだけ入っている）
  const [next, setNext] = useState<{ scene: WorkScene; companion: WorkCompanion } | null>(null)
  const target = next ?? { scene, companion }
  const { treasure, won, clearWon } = useWorkTreasure(phase === 'shown')
  const screen = useRef<HTMLDivElement>(null)
  const friend = useRef<Pick<WorkMotion, 'look' | 'joy'>>(null)
  const lineAt = useRef(0)
  const sceneButton = useRef<HTMLButtonElement>(null)
  const companionButton = useRef<HTMLButtonElement>(null)

  // 絵がそろってから、ゆっくり切り替える
  useEffect(() => {
    let cancelled = false
    const show = () => { if (!cancelled) setPhase((current) => current === 'loading' ? 'shown' : current) }
    void loadScene(scene, companion).then(show)
    const timer = window.setTimeout(show, 5000)
    // 読み上げやキーボードの操作が、後ろのトップページに残らないようにする（ボタンは選ばない：キーに触れただけで戻らないように）
    screen.current?.focus({ preventScroll: true })
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
    // はじめに出すときだけ（途中で場面やキャラを変えたときは、下の切り替えで読む）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ほかの時間帯の絵と宝箱の絵も先に読んでおく（つけたままにして、途中で通信が切れても変わり続けるように）
  useEffect(() => {
    if (phase !== 'shown') return
    for (const src of [...SKY_TONES.flatMap((tone) => toneArt(scene, tone)), ...['chest-1h', 'chest-3h', 'spark'].map(art)]) void loadImage(src).catch(() => undefined)
  }, [phase, scene])

  // 場面・キャラの切り替え：暗くなりきって、次の絵がそろったら入れ替える
  useEffect(() => {
    if (!next) return
    let cancelled = false
    void Promise.all([wait(reduced ? 0 : CURTAIN_MS), Promise.race([loadScene(next.scene, next.companion), wait(5000)])]).then(() => {
      if (cancelled) return
      setScene(next.scene)
      setCompanion(next.companion)
      saveWorkScene(next.scene.id)
      setNext(null)
    })
    return () => { cancelled = true }
  }, [next, reduced])

  const closePicker = useCallback(() => {
    const opener = picking === 'companion' ? companionButton : sceneButton
    setPicking(null)
    opener.current?.focus({ preventScroll: true })
  }, [picking])
  const change = (to: Partial<typeof target>) => {
    closePicker()
    const picked = { ...target, ...to }
    if (picked.scene.id !== target.scene.id || picked.companion !== target.companion) setNext(picked)
  }

  // 宝箱をもらったら、音とお祝いの表示。相棒も、笑顔で跳ねる
  useEffect(() => {
    if (!won) return
    playWorkTreasureSound(!muted, effectLevel)
    friend.current?.joy()
    const timer = window.setTimeout(clearWon, WON_MS)
    return () => window.clearTimeout(timer)
    // 音の有無や音量が途中で変わっても、鳴らし直さない
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [won, clearWon])

  useEffect(() => {
    if (phase !== 'shown') return
    const timer = window.setTimeout(() => onCoverChange(true), FADE_IN_MS)
    return () => window.clearTimeout(timer)
  }, [phase, onCoverChange])
  useEffect(() => () => onCoverChange(false), [onCoverChange])

  // 次の言葉。こちらを見るしぐさがある場面では、相棒が顔を上げたときに出す
  useEffect(() => {
    if (phase !== 'shown') return
    const count = () => { lineAt.current = performance.now() + LINE_MS }
    const timer = window.setInterval(() => {
      count()
      friend.current?.look(() => setSpoken((spoken) => spoken + 1))
    }, LINE_MS)
    count()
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
    playWorkScreenReturnSound(!muted, 0.05, effectLevel)
    setPhase('greeting')
  }, [phase, muted, effectLevel, onClose])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (picking) closePicker()
      else leave()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [leave, picking, closePicker])

  const garden = scene.place === 'garden'
  const floor = scene.floor ? mixColor(scene.floor[0], scene.floor[1], lamp) : sky.floor
  return (
    <div
      ref={screen}
      tabIndex={-1}
      className={`work-screen is-${phase} is-${scene.place}${next ? ' is-changing' : ''}${won ? ' is-won' : ''}${reduced ? ' is-still' : ''}${upright ? ' is-upright' : ''}`}
      data-scene={scene.id}
      data-companion={companion}
      style={{ '--dot': `${dot}px`, '--fade-in': `${FADE_IN_MS}ms`, '--dissolve': `${DISSOLVE_MS}ms`, '--curtain': `${CURTAIN_MS}ms`, '--sky-top': scene.place === 'stage' ? '#120a28' : sky.top, '--sky-floor': floor } as CSSProperties}
      role="dialog"
      aria-modal="true"
      aria-label="スリープモード"
    >
      {scene.place === 'stage' ? (
        <>
          <div className="ws-room" style={{ backgroundImage: `url("${art('stage-back')}")` }} />
          <div className="ws-stage-eq"><i style={{ backgroundImage: `url("${art('stage-eq')}")` }} /></div>
          {[1, 2].map((index) => <div key={index} className="ws-stage-floor" style={{ backgroundImage: `url("${art(`stage-floor-${index}`)}")` }} />)}
          {[1, 2].map((index) => <div key={index} className="ws-stage-beam" style={{ backgroundImage: `url("${art(`stage-beam-${index}`)}")` }} />)}
        </>
      ) : (
        <>
          <div className="ws-sky"><Tones layer="sky" sky={sky} /></div>
          <div className={`ws-night${sky.moon?.frame ? ' has-moon' : ''}`} style={{ opacity: sky.stars, '--x': sky.moon?.x, '--lift': sky.moon?.lift } as CSSProperties}>
            <div className="ws-stars" style={{ backgroundImage: `url("${art('garden-stars-1')}")` }} />
            <div className="ws-stars is-second" style={{ backgroundImage: `url("${art('garden-stars-2')}")` }} />
          </div>
          {sky.sun && <img className="ws-orb is-sun" src={art('garden-sun')} alt="" draggable={false} style={{ '--x': sky.sun.x, '--lift': sky.sun.lift } as CSSProperties} />}
          {sky.moon && <div className="ws-orb is-moon" style={{ '--x': sky.moon.x, '--lift': sky.moon.lift, '--frame': sky.moon.frame, opacity: sky.moon.light, backgroundImage: `url("${art('garden-moon')}")` } as CSSProperties} />}
          <div className="ws-strip is-cloud"><Tones layer="cloud" sky={sky} /></div>
          <div className="ws-strip is-far"><Tones layer="far" sky={sky} /></div>
          <div className="ws-strip is-mid"><Tones layer="mid" sky={sky} /></div>
          {garden && <div className={`ws-strip ${scene.id === 'running' ? 'is-course' : 'is-ground'}`}><Tones layer={scene.id === 'running' ? 'course' : 'ground'} sky={sky} /></div>}
          {scene.place === 'room' && (
            <>
              <div className="ws-room" style={{ backgroundImage: `url("${art(`room-${scene.id}-day`)}")` }} />
              <div className="ws-room" style={{ backgroundImage: `url("${art(`room-${scene.id}-night`)}")`, opacity: lamp }} />
            </>
          )}
          {scene.id === 'reading' && <div className="ws-fire"><i style={{ backgroundImage: `url("${art('fire')}")` }} /></div>}
        </>
      )}
      <div className="ws-clock"><Clock now={now} /></div>
      <Friend key={`${scene.id}-${companion}`} ref={friend} scene={scene} companion={companion} reduced={reduced} shown={phase === 'shown'} preview={preview.moods} lineAt={lineAt} />
      <div className="ws-hearts" aria-hidden="true">
        {[0, 1, 2].map((heart) => <img key={heart} src={art('heart')} alt="" draggable={false} />)}
      </div>
      {companion !== 'egg' && <Bubble key={spoken} line={lines[spoken % lines.length]} lead={spoken ? 250 : FADE_IN_MS} />}
      <TreasureBar treasure={treasure} />
      <div className="ws-curtain" />
      {won && <TreasureWon key={won} tier={won} />}
      {canSwitch && (
        <button ref={companionButton} type="button" className="ws-button is-companion" aria-haspopup="dialog" aria-expanded={picking === 'companion'} onClick={() => setPicking('companion')}>
          <span>キャラ</span><span>を変える</span>
        </button>
      )}
      <div className="ws-buttons">
        <button ref={sceneButton} type="button" className="ws-button is-scene" aria-haspopup="dialog" aria-expanded={picking === 'scene'} onClick={() => setPicking('scene')}><i aria-hidden="true">♪</i>場面を変える</button>
        <div className={`ws-sound${muted ? ' is-muted' : ''}`} role="group" aria-label="音">
          {/* 音量を 0 まで下げてから解除したときは、サイトの設定の音量で鳴らす */}
          <button type="button" className="ws-button is-sound" aria-label={muted ? 'ミュート解除' : 'ミュート'} onClick={() => onSoundChange(muted, volume || siteVolume || DEFAULT_BGM_VOLUME)}>
            <SpeakerIcon look={muted ? 'off' : volume < 40 ? 'low' : 'on'} />
            <span>{muted ? 'ミュート解除' : 'ミュート'}</span>
          </button>
          <VolumeSlider volume={volume} muted={muted} upright={upright} onChange={(next) => onSoundChange(next > 0, next)} />
        </div>
        <button type="button" className="ws-button is-return" onClick={leave}><i aria-hidden="true">←</i>トップページに戻る</button>
      </div>
      {picking === 'scene' && phase === 'shown' && (
        <Picker
          title="場面をえらぶ"
          items={WORK_SCENES.map(({ id, name }) => ({ id, name, image: friendArt(target.companion, `thumb-${id}`) }))}
          current={target.scene.id}
          onPick={(id) => change({ scene: WORK_SCENES.find((item) => item.id === id) })}
          onClose={closePicker}
        />
      )}
      {picking === 'companion' && phase === 'shown' && (
        <Picker
          title="キャラをえらぶ"
          tag="管理者用"
          notes={['見た目だけが変わり、記録は変わりません。', `いまの相棒：${WORK_COMPANIONS.find(({ id }) => id === ownCompanion)?.name}`]}
          items={WORK_COMPANIONS.map(({ id, name, group }) => ({ id, name, group, image: friendArt(id, 'thumb-front') }))}
          current={target.companion}
          onPick={(id) => change({ companion: WORK_COMPANIONS.find((item) => item.id === id)?.id })}
          onClose={closePicker}
        />
      )}
    </div>
  )
}
