import { keepFinger } from '@/lib/keep-finger'
import { siteUrl } from '@/lib/site-root'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent, ReactNode, Ref } from 'react'
import {
  ArrowLeft, Award, CalendarDays, Check, ChevronLeft, ChevronRight, CircleHelp, CirclePause, CirclePlay,
  Clock3, Droplet, Eye, GripVertical, LineChart, Pencil, Plus, Settings2, Sparkles, Sprout, Trash2, TreeDeciduous, X,
} from 'lucide-react'
import { FluidSceneArtwork } from './Sanctuary'
import {
  PHASE_MILESTONE_MESSAGES, QUADRANT2_SAMPLES, QUADRANT2_TUTORIAL_STEPS, TREE_GROWTH_MAX_POINTS, TREE_PHASE_COUNT,
  TREE_TITLE_DEFS, WATERING_ACKNOWLEDGEMENTS, WEEKDAY_LABELS,
  addDaysToKey, dayCompletionRate, formatDateKey, formatTreeName, getGrowthPraise, getQuadrant2DateKey, getTreeGrowth,
  growthPoints, isChecked, isTaskEligibleOn, isTaskPausedNow, isTaskPausedOn, loadQuadrant2State, makeQuadrant2Id,
  monthDateKeys, playAllDoneChime, playPhaseChime, playWaterDropSound, preloadQuadrant2Sounds, rateForKeys,
  saveQuadrant2State, sortTasks, taskExistsOn, treePhaseImageUrl, weekdayOfKey, WATER_FALL_MS,
} from '@/lib/quadrant2'
import type { Quadrant2GrowthEvent, Quadrant2State, Quadrant2Task, TreeGrowth } from '@/lib/quadrant2'
import './Quadrant2List.css'

type Tab = 'today' | 'record' | 'manage'
type AnalyticsPeriod = 'seven_days' | 'this_month' | 'last_month'
type Toast = { id: number; text: string }
type PhaseMilestone = { phase: number; title: string; stageName: string; heightM: number; imageUrl: string }
type GrowthCelebration = { isTitleUnlock: boolean; title: string; stageName: string; heightM: number; praise: string; imageUrl: string }
type WaterDrop = { id: number; x: number; y: number; fall: number }
// 「勝」を押した直後に予約した演出（吹き出し・チャイム・お祝いなど）。すぐに取り消した時は、まとめて止める。
type PendingCheck = { messageId: number; timers: number[]; stops: (() => void)[] }
type Schedule = (callback: () => void, ms: number) => void

const TABS: { id: Tab; label: string }[] = [
  { id: 'today', label: '今日' },
  { id: 'record', label: '成長記録' },
  { id: 'manage', label: '管理' },
]

const BURST_MARKS = ['✦', '✧', '✶', '✺', '✧', '✦']
// 水滴が木に落ちた時に、はねるしずくの行き先（落ちた所からの横・上の距離 px）
const SPLASH_MARKS: [number, number][] = [[-27, -16], [-17, -27], [-6, -33], [7, -32], [18, -26], [28, -15]]
// 水滴が落ち始める高さ（木の絵の枠の上から px）
const WATER_DROP_START_Y = 12

const motionReduced = () => document.documentElement.classList.contains('motion-reduced')

// 水滴を落とす場所：木の絵の色のある部分のいちばん上のあたり（種・芽の先・葉の上）。
// 絵（透過のある画像）の上の端と、その少し下の帯の真ん中を、縮小した絵から調べる。絵ごとに一度だけ調べて覚えておく。
// x, y は絵の幅・高さに対する割合、width, height は絵のもとの大きさ。
type TreeTop = { x: number; y: number; width: number; height: number }
const treeTopCache = new Map<string, TreeTop | null>()
const absoluteUrl = (url: string) => {
  try { return new URL(url, document.baseURI).href } catch { return url }
}
function treeTopOf(img: HTMLImageElement) {
  const key = img.currentSrc || img.src
  if (treeTopCache.has(key)) return treeTopCache.get(key) ?? null
  if (!img.complete || !img.naturalWidth) return null
  let result: TreeTop | null = null
  try {
    const w = 90
    const h = Math.max(1, Math.round(w * img.naturalHeight / img.naturalWidth))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (context) {
      context.drawImage(img, 0, 0, w, h)
      const data = context.getImageData(0, 0, w, h).data
      const solid = (x: number, y: number) => data[(y * w + x) * 4 + 3] > 60
      let top = -1
      let bottom = -1
      for (let y = 0; y < h && top < 0; y += 1) for (let x = 0; x < w; x += 1) if (solid(x, y)) { top = y; break }
      for (let y = h - 1; y >= 0 && bottom < 0; y -= 1) for (let x = 0; x < w; x += 1) if (solid(x, y)) { bottom = y; break }
      if (top >= 0 && bottom >= top) {
        const band = Math.max(2, Math.round((bottom - top) * 0.15))
        let sum = 0
        let count = 0
        for (let y = top; y <= Math.min(h - 1, top + band); y += 1) for (let x = 0; x < w; x += 1) if (solid(x, y)) { sum += x; count += 1 }
        if (count) result = { x: (sum / count + 0.5) / w, y: (top + (bottom - top) * 0.07 + 0.5) / h, width: img.naturalWidth, height: img.naturalHeight }
      }
    }
  } catch {
    result = null
  }
  treeTopCache.set(key, result)
  return result
}
const treeTopOfUrl = (url: string) => treeTopCache.get(absoluteUrl(url)) ?? null
// 次に育つ先の木の絵を先に読み込み、水滴を落とす場所を調べておく（押した時に、育ったあとの木のてっぺんに落とすため）
function preloadTreeTop(url: string) {
  const href = absoluteUrl(url)
  if (treeTopCache.has(href)) return
  const image = new Image()
  image.decoding = 'async'
  image.onload = () => { treeTopOf(image) }
  image.src = href
}
const jpNumber = (value: number) => value.toLocaleString('ja-JP')

function growthEvent(action: Quadrant2GrowthEvent['action'], delta: number, stageIndex: number, note?: string): Quadrant2GrowthEvent {
  return { id: makeQuadrant2Id(), at: new Date().toISOString(), action, delta, stageIndex, note }
}

function WinStamp({ checked, small = false }: { checked: boolean; small?: boolean }) {
  return <span className={`q2-stamp${checked ? ' is-checked' : ''}${small ? ' is-small' : ''}`} aria-hidden="true">勝</span>
}

function ProgressRing({ value }: { value: number }) {
  const radius = 25
  const circumference = 2 * Math.PI * radius
  return (
    <span className="q2-ring" aria-hidden="true">
      <svg viewBox="0 0 64 64">
        <circle cx="32" cy="32" r={radius} className="q2-ring-track" />
        <circle
          cx="32" cy="32" r={radius} className="q2-ring-value"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - value / 100)}
          transform="rotate(-90 32 32)"
        />
      </svg>
      <b>{value}%</b>
    </span>
  )
}

function Q2Dialog({ label, onClose, children, className = '' }: { label: string; onClose: () => void; children: ReactNode; className?: string }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="q2-dialog-backdrop" role="presentation" onClick={onClose}>
      <div className={`q2-dialog ${className}`} role="dialog" aria-modal="true" aria-label={label} onClick={(event) => event.stopPropagation()}>
        {children}
      </div>
    </div>
  )
}

function DialogClose({ onClick, label = '閉じる' }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" className="q2-dialog-close" onClick={onClick} aria-label={label}>
      <X size={18} aria-hidden="true" />
    </button>
  )
}

function TreeFigure({ growth, className = '', imageRef }: { growth: TreeGrowth; className?: string; imageRef?: Ref<HTMLImageElement> }) {
  return (
    <img
      ref={imageRef}
      className={`q2-tree-image ${className}`}
      src={growth.imageUrl}
      alt={`${growth.stageName}の木`}
      style={{ '--q2-tree-scale': growth.imageScale } as CSSProperties}
      draggable={false}
    />
  )
}

// ─── 達成率の折れ線グラフ ─────────────────────────────────────

function RateChart({ points }: { points: { key: string; label: string; rate: number | null }[] }) {
  const width = 640
  const height = 210
  const left = 38
  const right = 16
  const top = 16
  const bottom = 34
  const count = points.length
  const x = (index: number) => left + (count <= 1 ? (width - left - right) / 2 : index * (width - left - right) / (count - 1))
  const y = (rate: number) => top + (1 - rate) * (height - top - bottom)
  const segments: string[] = []
  let current: string[] = []
  points.forEach((point, index) => {
    if (point.rate === null) {
      if (current.length) segments.push(current.join(' '))
      current = []
      return
    }
    current.push(`${current.length ? 'L' : 'M'}${x(index).toFixed(1)},${y(point.rate).toFixed(1)}`)
  })
  if (current.length) segments.push(current.join(' '))
  const labelStep = Math.max(1, Math.ceil(count / 7))
  return (
    <svg className="q2-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="達成率の折れ線グラフ">
      {[0, 0.5, 1].map((rate) => (
        <g key={rate}>
          <line x1={left} x2={width - right} y1={y(rate)} y2={y(rate)} className="q2-chart-grid" />
          <text x={left - 8} y={y(rate) + 4} textAnchor="end" className="q2-chart-axis">{Math.round(rate * 100)}%</text>
        </g>
      ))}
      {segments.map((path) => <path key={path} d={path} className="q2-chart-line" />)}
      {points.map((point, index) => point.rate === null ? null : (
        <circle key={point.key} cx={x(index)} cy={y(point.rate)} r={count > 20 ? 3 : 4.5} className="q2-chart-dot">
          <title>{`${point.label} ${Math.round(point.rate * 100)}%`}</title>
        </circle>
      ))}
      {points.map((point, index) => (index % labelStep === 0 || index === count - 1) ? (
        <text key={`label-${point.key}`} x={x(index)} y={height - 10} textAnchor="middle" className="q2-chart-axis">{point.label}</text>
      ) : null)}
    </svg>
  )
}

// ─── チュートリアルの小さな見本 ─────────────────────────────────

function TutorialMock({ step }: { step: number }) {
  const sample = QUADRANT2_SAMPLES[0]
  if (step === 1) {
    return (
      <div className="q2-mock">
        <p className="q2-mock-caption">管理 ・ 新しいタスクを追加</p>
        <div className="q2-mock-add">
          <span className="q2-mock-input">{sample.tasks[0].title}<i aria-hidden="true" /></span>
          <span className="q2-mock-plus"><Plus size={18} aria-hidden="true" /></span>
        </div>
        <p className="q2-mock-hint">大きな目標ではなく、今日できる最小の一歩に。</p>
      </div>
    )
  }
  if (step === 2) {
    return (
      <div className="q2-mock">
        <p className="q2-mock-caption">今日 ・ {sample.label}のチェックリスト</p>
        <ul className="q2-mock-tasks">
          {sample.tasks.slice(0, 3).map((task, index) => (
            <li key={task.title} className={index === 0 ? 'is-stamping' : ''}>
              <WinStamp checked={task.completed} small />
              <span>{task.title}</span>
            </li>
          ))}
        </ul>
      </div>
    )
  }
  const growth = getTreeGrowth(1020)
  return (
    <div className="q2-mock q2-mock-tree">
      <div className="q2-mock-tree-figure">
        <TreeFigure growth={growth} />
        <span className="q2-mock-drop-popup"><Droplet size={13} aria-hidden="true" /> +1滴</span>
      </div>
      <div className="q2-mock-drops">
        <p><Droplet size={13} aria-hidden="true" /> 成長のしずく</p>
        <span className="q2-drops-bar"><i style={{ width: '42%' }} /></span>
      </div>
    </div>
  )
}

// ─── 本体 ──────────────────────────────────────────────────

export default function Quadrant2List({ onBack, soundOn = true }: { onBack: () => void; soundOn?: boolean }) {
  const [state, setState] = useState<Quadrant2State>(loadQuadrant2State)
  const [today, setToday] = useState(() => getQuadrant2DateKey())
  const [tab, setTab] = useState<Tab>('today')
  const [toasts, setToasts] = useState<Toast[]>([])
  const [guideOpen, setGuideOpen] = useState(false)
  const [tutorialStep, setTutorialStep] = useState<number | null>(null)
  const [namingOpen, setNamingOpen] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  const [samplesOpen, setSamplesOpen] = useState(false)
  const [sampleId, setSampleId] = useState<string>(QUADRANT2_SAMPLES[0].id)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [analyticsOpen, setAnalyticsOpen] = useState(false)
  const [analyticsPeriod, setAnalyticsPeriod] = useState<AnalyticsPeriod>('seven_days')
  const [titlesOpen, setTitlesOpen] = useState(false)
  const [allDoneOpen, setAllDoneOpen] = useState(false)
  const [phaseMilestone, setPhaseMilestone] = useState<PhaseMilestone | null>(null)
  const [celebration, setCelebration] = useState<GrowthCelebration | null>(null)
  const [burstTaskId, setBurstTaskId] = useState<string | null>(null)
  const [wateringMessage, setWateringMessage] = useState<{ id: number; text: string } | null>(null)
  const [dropPopupId, setDropPopupId] = useState<number | null>(null)
  const [waterDrops, setWaterDrops] = useState<WaterDrop[]>([])
  const [newTitle, setNewTitle] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState('')
  const [pauseTarget, setPauseTarget] = useState<Quadrant2Task | null>(null)
  const [pauseSkipDraft, setPauseSkipDraft] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Quadrant2Task | null>(null)
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const [year, month] = getQuadrant2DateKey().split('-').map(Number)
    return { year, month }
  })
  const [focusTaskId, setFocusTaskId] = useState<string | null>(null)
  const [dragId, setDragId] = useState<string | null>(null)
  const timersRef = useRef<number[]>([])
  const listRef = useRef<HTMLUListElement>(null)
  const dragRef = useRef<{ id: string; timer: number; started: boolean; cleanup: () => void } | null>(null)
  const guideRef = useRef<HTMLDivElement>(null)
  const treeStageRef = useRef<HTMLDivElement>(null)
  const treeImageRef = useRef<HTMLImageElement>(null)

  const pendingChecksRef = useRef(new Map<string, PendingCheck>())

  const later = useCallback((callback: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((item) => item !== id)
      callback()
    }, ms)
    timersRef.current.push(id)
    return id
  }, [])

  useEffect(() => () => timersRef.current.forEach((id) => window.clearTimeout(id)), [])
  // 画面を離れたら、これから鳴る予定の水滴の音やチャイムも止める
  useEffect(() => {
    const pendingChecks = pendingChecksRef.current
    return () => pendingChecks.forEach((pending) => pending.stops.forEach((stop) => stop()))
  }, [])
  useEffect(() => { saveQuadrant2State(state) }, [state])
  useEffect(() => { preloadQuadrant2Sounds() }, [])

  // 毎日午前3時（日本時間）に「今日」が切り替わる。
  useEffect(() => {
    const tick = () => setToday(getQuadrant2DateKey())
    const interval = window.setInterval(tick, 30_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])

  // はじめて開いた時は、到着の演出が落ち着いてから使い方を案内する。
  useEffect(() => {
    if (state.tutorialDone) return
    later(() => setTutorialStep((step) => step ?? 0), 720)
    // 初回表示の判定だけに使う。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!guideOpen) return
    const onPointer = (event: PointerEvent) => {
      if (guideRef.current && !guideRef.current.contains(event.target as Node)) setGuideOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setGuideOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [guideOpen])

  const showToast = useCallback((text: string) => {
    const id = Date.now() + Math.random()
    setToasts((current) => [...current.filter((toast) => toast.text !== text).slice(-2), { id, text }])
    later(() => setToasts((current) => current.filter((toast) => toast.id !== id)), 3200)
  }, [later])

  const points = useMemo(() => growthPoints(state), [state])
  const growth = useMemo(() => getTreeGrowth(points), [points])
  const liveTasks = useMemo(() => sortTasks(state.tasks.filter((task) => !task.deletedOn)), [state.tasks])
  const todayTasks = useMemo(() => liveTasks.filter((task) => !isTaskPausedOn(task, today)), [liveTasks, today])
  const todayChecked = todayTasks.filter((task) => isChecked(state, task.id, today)).length
  const todayPercent = todayTasks.length ? Math.round(todayChecked / todayTasks.length * 100) : 0
  const allDoneToday = todayTasks.length > 0 && todayChecked === todayTasks.length
  const treeName = formatTreeName(state.treeName)
  const nextPhaseRemaining = growth.nextPhaseThreshold === null ? 0 : Math.max(0, growth.nextPhaseThreshold - points)
  const nextTreeImageUrl = useMemo(() => getTreeGrowth(points + 1).imageUrl, [points])
  useEffect(() => { preloadTreeTop(nextTreeImageUrl) }, [nextTreeImageUrl])

  // ─── 今日の「勝」スタンプ ─────────────────────────────────

  // 押した直後に取り消した時は、まだ出ていない演出と音を止め、出ている水滴・吹き出し・完了の表示も消す
  const cancelPendingCheck = (taskId: string) => {
    const pending = pendingChecksRef.current.get(taskId)
    if (!pending) return
    pendingChecksRef.current.delete(taskId)
    pending.timers.forEach((id) => window.clearTimeout(id))
    timersRef.current = timersRef.current.filter((id) => !pending.timers.includes(id))
    pending.stops.forEach((stop) => stop())
    setWaterDrops((drops) => drops.filter((drop) => drop.id !== pending.messageId))
    setDropPopupId((id) => id === pending.messageId ? null : id)
    setWateringMessage((message) => message?.id === pending.messageId ? null : message)
  }

  const toggleToday = (taskId: string) => {
    const wasChecked = isChecked(state, taskId, today)
    if (wasChecked) {
      cancelPendingCheck(taskId)
      setAllDoneOpen(false)
      const hadDrop = state.drops[today]?.includes(taskId) ?? false
      const after = hadDrop ? getTreeGrowth(points - 1) : growth
      setState((prev) => ({
        ...prev,
        checks: { ...prev.checks, [today]: (prev.checks[today] ?? []).filter((id) => id !== taskId) },
        drops: hadDrop ? { ...prev.drops, [today]: (prev.drops[today] ?? []).filter((id) => id !== taskId) } : prev.drops,
        history: hadDrop ? [growthEvent('unwater', -1, after.stageIndex), ...prev.history] : prev.history,
      }))
      return
    }

    const hadDrop = state.drops[today]?.includes(taskId) ?? false
    const before = growth
    const after = hadDrop ? growth : getTreeGrowth(points + 1)
    const titleUnlocked = after.titleIndex > before.titleIndex
    setState((prev) => {
      const history = [...prev.history]
      if (!hadDrop) history.unshift(growthEvent('water', 1, after.stageIndex))
      if (titleUnlocked) history.unshift(growthEvent('title', 0, after.stageIndex, `「${after.title}」の称号を獲得しました`))
      return {
        ...prev,
        checks: { ...prev.checks, [today]: [...(prev.checks[today] ?? []), taskId] },
        drops: hadDrop ? prev.drops : { ...prev.drops, [today]: [...(prev.drops[today] ?? []), taskId] },
        history,
      }
    })

    setBurstTaskId(taskId)
    later(() => setBurstTaskId((id) => id === taskId ? null : id), 760)
    const messageId = Date.now()
    const gainedDrop = !hadDrop && after.points > before.points
    cancelPendingCheck(taskId)
    const pending: PendingCheck = { messageId, timers: [], stops: [] }
    pendingChecksRef.current.set(taskId, pending)
    const schedule: Schedule = (callback, ms) => { pending.timers.push(later(callback, ms)) }

    // 前の吹き出しが残っていると次の水滴が隠れるので、先に消す
    setWateringMessage(null)
    // 水滴が木の絵の上から落ち、木に届いたところで、しずく・吹き出し・木の揺れを出す（音は押した瞬間に鳴らし始め、落ちた時に届く）。
    // 動きを減らす設定の時や、木の絵が出ていない時は水滴を出さず、待たずにすぐ知らせる。
    const dropShown = dropWaterOnTree(messageId, after, schedule)
    const land = dropShown ? WATER_FALL_MS : 0
    pending.stops.push(playWaterDropSound(soundOn, { skipLead: !dropShown }))
    if (gainedDrop) {
      schedule(() => setDropPopupId(messageId), land)
      schedule(() => setDropPopupId((id) => id === messageId ? null : id), land + 1100)
    }
    // 大きな木では吹き出しが木の上に重なるので、しぶきと波紋が見えてから吹き出しを出す
    schedule(() => {
      setWateringMessage({ id: messageId, text: WATERING_ACKNOWLEDGEMENTS[Math.floor(Math.random() * WATERING_ACKNOWLEDGEMENTS.length)] })
      later(() => setWateringMessage((message) => message?.id === messageId ? null : message), 2800)
    }, dropShown ? land + 420 : 0)

    const willBeAllDone = todayTasks.every((task) => task.id === taskId || isChecked(state, task.id, today))
    let celebrated = false
    if (gainedDrop) {
      if (after.phase > before.phase) {
        celebrated = true
        pending.stops.push(playPhaseChime(soundOn, land + 200))
        schedule(() => setPhaseMilestone({ phase: after.phase, title: after.title, stageName: after.stageName, heightM: after.heightM, imageUrl: after.imageUrl }), land + 480)
      } else if (titleUnlocked || after.stageIndex !== before.stageIndex) {
        celebrated = true
        schedule(() => setCelebration({
          isTitleUnlock: titleUnlocked,
          title: after.title,
          stageName: after.stageName,
          heightM: after.heightM,
          praise: getGrowthPraise(after.stageIndex, after.heightM),
          imageUrl: after.imageUrl,
        }), land + 480)
      }
    }

    // チャイムは水滴が落ちたあとに続けて鳴らす（重ねない）。
    if (willBeAllDone && !celebrated) {
      // しずくが木にしみこむのを見届けてから、達成のチャイムと「今日の水やり完了！」を出す
      pending.stops.push(playAllDoneChime(soundOn, land + 600))
      schedule(() => setAllDoneOpen(true), land + 700)
      schedule(() => setAllDoneOpen(false), land + 4700)
    } else if (willBeAllDone) {
      schedule(() => showToast('今日の水やり完了！'), land)
    }
    // 演出がすべて終わったら、取り消し用の控えを片づける
    schedule(() => {
      if (pendingChecksRef.current.get(taskId) === pending) pendingChecksRef.current.delete(taskId)
    }, land + 4800)
  }

  // 「勝」を押した時、木の絵の上から水滴を落とす。水滴を出したら true を返す。
  // 動きを減らす設定の時と、木の絵が出ていない時（成長記録のタブなど）は落とさない。
  const dropWaterOnTree = (id: number, target: Pick<TreeGrowth, 'imageUrl' | 'imageScale'>, schedule: Schedule) => {
    if (motionReduced()) return false
    const stage = treeStageRef.current
    const img = treeImageRef.current
    if (!stage || !img) return false
    const stageBox = stage.getBoundingClientRect()
    if (!stageBox.width || !stageBox.height) return false
    let x = stageBox.width / 2
    let y = stageBox.height * 0.62
    // 押したことで木が次の段階に育つ時は、育ったあとの木の絵のてっぺんに落とす（先に読み込んで調べてある）
    const top = treeTopOfUrl(target.imageUrl) ?? treeTopOf(img)
    if (top) {
      // 絵の枠（拡大・縮小する前の位置）と絵の縦横比から、実際に描かれる範囲を出す。
      // 木の大きさの倍率は、枠の下の真ん中を中心にかかる。育つ途中の動きに左右されないよう、育ったあとの倍率で計算する。
      const fit = Math.min(img.offsetWidth / top.width, img.offsetHeight / top.height)
      const width = top.width * fit
      const height = top.height * fit
      const originX = img.offsetLeft + img.offsetWidth / 2
      const originY = img.offsetTop + img.offsetHeight
      const pointX = img.offsetLeft + (img.offsetWidth - width) / 2 + top.x * width
      const pointY = img.offsetTop + (img.offsetHeight - height) / 2 + top.y * height
      x = originX + (pointX - originX) * target.imageScale
      y = originY + (pointY - originY) * target.imageScale
    }
    x = Math.max(18, Math.min(stageBox.width - 18, x))
    y = Math.max(WATER_DROP_START_Y + 48, Math.min(stageBox.height - 14, y))
    setWaterDrops((drops) => [...drops.slice(-3), { id, x, y, fall: y - WATER_DROP_START_Y }])
    schedule(() => setWaterDrops((drops) => drops.filter((drop) => drop.id !== id)), WATER_FALL_MS + 1100)
    // 水を受けた木が、少しふくらんで揺れ、うっすら水色に光る
    schedule(() => {
      const tree = treeImageRef.current
      if (!tree || motionReduced() || typeof tree.animate !== 'function') return
      const base = Number.parseFloat(getComputedStyle(tree).getPropertyValue('--q2-tree-scale')) || 1
      tree.animate([
        { transform: `scale(${base})`, filter: 'drop-shadow(0 0 0 rgba(79, 159, 172, 0))' },
        { transform: `scale(${base * 1.04}, ${base * 0.955})`, filter: 'drop-shadow(0 0 14px rgba(79, 159, 172, 0.55))', offset: 0.26 },
        { transform: `scale(${base * 0.985}, ${base * 1.025})`, offset: 0.56 },
        { transform: `scale(${base})`, filter: 'drop-shadow(0 0 0 rgba(79, 159, 172, 0))' },
      ], { duration: 780, easing: 'ease-out' })
    }, WATER_FALL_MS)
    return true
  }

  // 前日以前の記録は、成長のしずくを動かさずに付け外しできる。
  const toggleRecord = (taskId: string, key: string) => {
    if (key === today) {
      toggleToday(taskId)
      return
    }
    setState((prev) => {
      const ids = prev.checks[key] ?? []
      const nextIds = ids.includes(taskId) ? ids.filter((id) => id !== taskId) : [...ids, taskId]
      return { ...prev, checks: { ...prev.checks, [key]: nextIds } }
    })
  }

  // ─── 並び替え（つまみを長押しして動かす／矢印キーでも動かせる） ─────────

  const moveTodayTask = useCallback((taskId: string, nextIndex: number) => {
    setState((prev) => {
      const live = sortTasks(prev.tasks.filter((task) => !task.deletedOn))
      const visible = live.filter((task) => !isTaskPausedOn(task, today))
      const fromIndex = visible.findIndex((task) => task.id === taskId)
      if (fromIndex < 0) return prev
      const clamped = Math.max(0, Math.min(visible.length - 1, nextIndex))
      if (clamped === fromIndex) return prev
      const reordered = visible.filter((task) => task.id !== taskId)
      reordered.splice(clamped, 0, visible[fromIndex])
      let cursor = 0
      const merged = live.map((task) => isTaskPausedOn(task, today) ? task : reordered[cursor++])
      const orderById = new Map(merged.map((task, index) => [task.id, index]))
      return { ...prev, tasks: prev.tasks.map((task) => orderById.has(task.id) ? { ...task, order: orderById.get(task.id)! } : task) }
    })
  }, [today])

  // 並び替えで行が動くとポインターの捕捉が外れるため、ドラッグ中は画面全体で指の動きを追う。
  const finishDrag = useCallback(() => {
    const drag = dragRef.current
    if (!drag) return
    window.clearTimeout(drag.timer)
    drag.cleanup()
    dragRef.current = null
    setDragId(null)
  }, [])

  useEffect(() => finishDrag, [finishDrag])

  const onHandlePointerDown = (event: ReactPointerEvent<HTMLButtonElement>, taskId: string) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (dragRef.current) finishDrag()
    if (event.pointerType === 'mouse') event.preventDefault()
    const pointerId = event.pointerId
    const onMove = (moveEvent: PointerEvent) => {
      const drag = dragRef.current
      if (moveEvent.pointerId !== pointerId || !drag?.started || !listRef.current) return
      moveEvent.preventDefault()
      const rows = Array.from(listRef.current.querySelectorAll<HTMLElement>('[data-task-row]'))
      const nextIndex = rows.filter((row) => row.dataset.taskRow !== drag.id).filter((row) => {
        const rect = row.getBoundingClientRect()
        return rect.top + rect.height / 2 < moveEvent.clientY
      }).length
      moveTodayTask(drag.id, nextIndex)
    }
    const onEnd = (endEvent: PointerEvent) => {
      if (endEvent.pointerId === pointerId) finishDrag()
    }
    window.addEventListener('pointermove', onMove, { passive: false })
    window.addEventListener('pointerup', onEnd)
    window.addEventListener('pointercancel', onEnd)
    const timer = window.setTimeout(() => {
      if (!dragRef.current) return
      dragRef.current.started = true
      setDragId(taskId)
      navigator.vibrate?.(12)
    }, event.pointerType === 'mouse' ? 120 : 260)
    dragRef.current = {
      id: taskId,
      timer,
      started: false,
      cleanup: () => {
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onEnd)
        window.removeEventListener('pointercancel', onEnd)
      },
    }
  }

  const onHandleKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, taskId: string, index: number) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    moveTodayTask(taskId, index + (event.key === 'ArrowUp' ? -1 : 1))
    setFocusTaskId(taskId)
  }

  useEffect(() => {
    if (!focusTaskId) return
    listRef.current?.querySelector<HTMLButtonElement>(`[data-task-row="${focusTaskId}"] .q2-task-handle`)?.focus()
    setFocusTaskId(null)
  }, [focusTaskId, state.tasks])

  // ─── 管理 ───────────────────────────────────────────────

  const addTask = () => {
    const title = newTitle.trim()
    if (!title) return
    setState((prev) => ({
      ...prev,
      tasks: [...prev.tasks, {
        id: makeQuadrant2Id(),
        title,
        createdOn: today,
        pauses: [],
        order: prev.tasks.reduce((max, task) => Math.max(max, task.order), -1) + 1,
      }],
    }))
    setNewTitle('')
    showToast('タスクを追加しました')
  }

  const saveEdit = () => {
    const title = editDraft.trim()
    if (!editingId || !title) return
    setState((prev) => ({ ...prev, tasks: prev.tasks.map((task) => task.id === editingId ? { ...task, title } : task) }))
    setEditingId(null)
    showToast('タスクを更新しました')
  }

  const pauseTask = (taskId: string, skipConfirmFromNow = false) => {
    setState((prev) => ({
      ...prev,
      skipPauseConfirm: prev.skipPauseConfirm || skipConfirmFromNow,
      tasks: prev.tasks.map((task) => task.id === taskId && !isTaskPausedNow(task)
        ? { ...task, pauses: [...task.pauses, { from: today }] }
        : task),
    }))
    showToast('タスクを休止しました')
  }

  const resumeTask = (taskId: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((task) => {
        if (task.id !== taskId) return task
        const pauses = task.pauses
          .map((pause) => pause.to ? pause : { ...pause, to: today })
          .filter((pause) => pause.from !== pause.to)
        return { ...task, pauses }
      }),
    }))
    showToast('タスクを再開しました')
  }

  const deleteTask = (taskId: string) => {
    setState((prev) => ({ ...prev, tasks: prev.tasks.map((task) => task.id === taskId ? { ...task, deletedOn: today } : task) }))
    showToast('タスクを削除しました')
  }

  const requestPause = (task: Quadrant2Task) => {
    if (state.skipPauseConfirm) {
      pauseTask(task.id)
      return
    }
    setPauseSkipDraft(false)
    setPauseTarget(task)
  }

  // ─── 木の名前・使い方 ─────────────────────────────────────

  const openNaming = () => {
    setGuideOpen(false)
    setNameDraft(state.treeName)
    setNamingOpen(true)
  }

  const saveTreeName = () => {
    const name = nameDraft.trim().replace(/の木$/, '').slice(0, 20)
    if (!name) return
    const firstTime = !state.treeName
    setState((prev) => ({ ...prev, treeName: name, namingDone: true }))
    setNamingOpen(false)
    showToast(firstTime ? '木に名前を付けました。これから一緒に育てていきましょう！' : '木の名前を更新しました。')
  }

  const closeNaming = () => {
    setNamingOpen(false)
    if (!state.namingDone) setState((prev) => ({ ...prev, namingDone: true }))
  }

  const finishTutorial = () => {
    setTutorialStep(null)
    const needsName = !state.namingDone
    setState((prev) => ({ ...prev, tutorialDone: true }))
    if (needsName) {
      setNameDraft(state.treeName)
      later(() => setNamingOpen(true), 220)
    }
  }

  // ─── 成長記録（カレンダー） ─────────────────────────────────

  const calendarDays = useMemo(() => monthDateKeys(calendarMonth.year, calendarMonth.month), [calendarMonth])
  const calendarTasks = useMemo(() => {
    const first = calendarDays[0]
    const last = calendarDays[calendarDays.length - 1]
    const inMonth = state.tasks.filter((task) => task.createdOn <= last && (!task.deletedOn || task.deletedOn > first))
    return [...sortTasks(inMonth.filter((task) => !task.deletedOn)), ...sortTasks(inMonth.filter((task) => task.deletedOn))]
  }, [calendarDays, state.tasks])
  const calendarOverall = rateForKeys(state, calendarDays, today)
  const [todayYear, todayMonth] = today.split('-').map(Number)
  const isCurrentMonth = calendarMonth.year === todayYear && calendarMonth.month === todayMonth
  const calendarScrollRef = useRef<HTMLDivElement>(null)

  // スマホでも今日の列が見えるよう、今月を開いた時は今日のあたりまで横に送る。
  useEffect(() => {
    if (tab !== 'record') return
    const container = calendarScrollRef.current
    if (!container) return
    const todayCell = container.querySelector<HTMLElement>('thead th.is-today')
    const taskColumn = container.querySelector<HTMLElement>('thead .q2-cal-task-col')
    if (!todayCell) {
      container.scrollLeft = 0
      return
    }
    const stickyWidth = taskColumn?.offsetWidth ?? 0
    container.scrollLeft = Math.max(0, todayCell.offsetLeft - stickyWidth - (container.clientWidth - stickyWidth) / 2 + todayCell.offsetWidth / 2)
  }, [tab, calendarMonth, today])

  const shiftMonth = (delta: number) => {
    setCalendarMonth(({ year, month }) => {
      const date = new Date(Date.UTC(year, month - 1 + delta, 1))
      return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 }
    })
  }

  // ─── タスクごとの振り返り ───────────────────────────────────

  const [insightTaskId, setInsightTaskId] = useState<string | null>(null)
  const insightTask = state.tasks.find((task) => task.id === insightTaskId) ?? liveTasks[0] ?? state.tasks[0] ?? null
  const insight = useMemo(() => {
    if (!insightTask) return null
    const total = Object.values(state.checks).filter((ids) => ids.includes(insightTask.id)).length
    let streak = 0
    let cursor = isChecked(state, insightTask.id, today) ? today : addDaysToKey(today, -1)
    for (let guard = 0; guard < 1000; guard += 1) {
      if (!taskExistsOn(insightTask, cursor)) break
      if (isTaskPausedOn(insightTask, cursor)) { cursor = addDaysToKey(cursor, -1); continue }
      if (!isChecked(state, insightTask.id, cursor)) break
      streak += 1
      cursor = addDaysToKey(cursor, -1)
    }
    const weeks = [3, 2, 1, 0].map((weeksAgo) => {
      const end = addDaysToKey(today, -weeksAgo * 7)
      const start = addDaysToKey(end, -6)
      let count = 0
      for (let offset = 0; offset < 7; offset += 1) {
        if (isChecked(state, insightTask.id, addDaysToKey(start, offset))) count += 1
      }
      const [, month, day] = start.split('-').map(Number)
      return { label: weeksAgo === 0 ? '今週' : `${month}/${day}〜`, count }
    })
    return { total, streak, weeks }
  }, [insightTask, state, today])

  // ─── 成長の記録（分析） ─────────────────────────────────────

  const analyticsPoints = useMemo(() => {
    let keys: string[]
    if (analyticsPeriod === 'seven_days') {
      keys = Array.from({ length: 7 }, (_, index) => addDaysToKey(today, index - 6))
    } else {
      const base = new Date(Date.UTC(todayYear, todayMonth - 1 + (analyticsPeriod === 'last_month' ? -1 : 0), 1))
      keys = monthDateKeys(base.getUTCFullYear(), base.getUTCMonth() + 1).filter((key) => key <= today)
    }
    return keys.map((key) => {
      const [, month, day] = key.split('-').map(Number)
      return { key, label: analyticsPeriod === 'seven_days' ? `${month}/${day}` : `${day}日`, rate: dayCompletionRate(state, key, today) }
    })
  }, [analyticsPeriod, state, today, todayMonth, todayYear])
  const analyticsRated = analyticsPoints.filter((point) => point.rate !== null) as { key: string; label: string; rate: number }[]
  const analyticsAverage = analyticsRated.length ? Math.round(analyticsRated.reduce((sum, point) => sum + point.rate, 0) / analyticsRated.length * 100) : 0
  const analyticsBest = analyticsRated.reduce<{ label: string; rate: number } | null>((best, point) => (!best || point.rate > best.rate ? point : best), null)
  const thisMonthRate = rateForKeys(state, monthDateKeys(todayYear, todayMonth), today)

  const openAnalytics = () => {
    setPhaseMilestone(null)
    setAnalyticsOpen(true)
  }

  const selectedSample = QUADRANT2_SAMPLES.find((sample) => sample.id === sampleId) ?? QUADRANT2_SAMPLES[0]

  // ─── 画面 ───────────────────────────────────────────────

  return (
    <main className="quadrant2-screen q2-screen" aria-labelledby="quadrant2-title">
      <FluidSceneArtwork
        className="dragon-salon-backdrop"
        landscapeSrc={siteUrl('quadrant2/second-quadrant-garden.webp')}
        portraitSrc={siteUrl('quadrant2/second-quadrant-garden.webp')}
      />
      <header className="quadrant2-header">
        <button type="button" className="quadrant2-back" onClick={onBack}>
          <ArrowLeft size={18} aria-hidden="true" /> すみかへ戻る
        </button>
        <span className="quadrant2-header-title">第2象限リスト</span>
      </header>

      <section className="quadrant2-panel q2-panel">
        <div className="q2-heading">
          <div className="q2-heading-title">
            <Sprout size={26} strokeWidth={1.4} aria-hidden="true" />
            <div>
              <p className="q2-eyebrow">ONE SMALL WIN A DAY</p>
              <h1 id="quadrant2-title">一日一勝 第2象限リスト</h1>
            </div>
          </div>
          <div className="q2-guide" ref={guideRef}>
            <button type="button" className="q2-guide-button" onClick={() => setGuideOpen((open) => !open)} aria-expanded={guideOpen} aria-haspopup="menu">
              <CircleHelp size={16} aria-hidden="true" /> 使い方
            </button>
            {guideOpen && (
              <div className="q2-guide-menu" role="menu" aria-label="使い方メニュー">
                <p>使い方・設定</p>
                <button type="button" role="menuitem" onClick={() => { setGuideOpen(false); setTutorialStep(0) }}>
                  <CircleHelp size={18} aria-hidden="true" />
                  <span><strong>使い方を見る</strong><small>チュートリアルを最初から確認できます</small></span>
                </button>
                <button type="button" role="menuitem" onClick={openNaming}>
                  <TreeDeciduous size={18} aria-hidden="true" />
                  <span><strong>{state.treeName ? '木の名前を変更' : '木に名前を付ける'}</strong><small>名前を入力すると「〇〇の木」と表示されます</small></span>
                </button>
              </div>
            )}
          </div>
        </div>
        <div className="q2-subline">
          <p><Clock3 size={14} aria-hidden="true" /> 毎日午前3時にタスクが更新されます</p>
          {allDoneToday && <span className="q2-perfect"><Sparkles size={13} aria-hidden="true" /> 今日も完璧！</span>}
        </div>

        <div className="q2-tabs" role="tablist" aria-label="第2象限リストの画面">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={tab === item.id ? 'is-active' : ''}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === 'today' && (
          <div className="q2-tab-body" role="tabpanel" aria-label="今日">
            <div className="q2-summary">
              <div>
                <p className="q2-label">今日の水やり状況</p>
                <p className="q2-summary-count"><b>{todayChecked}</b> / {todayTasks.length}</p>
                <p className="q2-summary-date">{formatDateKey(today)}</p>
              </div>
              <ProgressRing value={todayPercent} />
            </div>

            <button type="button" className="q2-sample-button" onClick={() => setSamplesOpen(true)}>
              <Eye size={18} aria-hidden="true" />
              <span><strong>みんなのチェックリスト例を見る</strong><small>Aさん・Bさん・Cさんの3パターンを閲覧できます</small></span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>

            <div className="q2-tree-card">
              <div className="q2-tree-stage" ref={treeStageRef}>
                <span className="q2-tree-chip"><TreeDeciduous size={14} aria-hidden="true" /> {treeName}</span>
                {waterDrops.map((drop) => (
                  <span
                    key={drop.id}
                    className="q2-water-fall"
                    style={{ '--drop-x': `${drop.x}px`, '--drop-y': `${drop.y}px`, '--drop-fall': `${drop.fall}px`, '--drop-ms': `${WATER_FALL_MS}ms` } as CSSProperties}
                    aria-hidden="true"
                  >
                    <i className="q2-water-glow" />
                    <i className="q2-water-ripple" />
                    <i className="q2-water-ripple is-late" />
                    {SPLASH_MARKS.map(([sx, sy], index) => <i key={index} className="q2-water-splash" style={{ '--sx': `${sx}px`, '--sy': `${sy}px` } as CSSProperties} />)}
                    <i className="q2-water-drop" />
                  </span>
                ))}
                {wateringMessage && <p key={`bubble-${wateringMessage.id}`} className="q2-watering-bubble" role="status">{wateringMessage.text}</p>}
                {dropPopupId !== null && <span key={`drop-${dropPopupId}`} className="q2-drop-popup"><Droplet size={14} aria-hidden="true" /> 成長のしずく +1滴</span>}
                <TreeFigure key={growth.stageIndex} growth={growth} imageRef={treeImageRef} />
              </div>
              <div className="q2-drops">
                <div className="q2-drops-head">
                  <p><Droplet size={14} aria-hidden="true" /> 成長のしずく</p>
                  <p><b>{jpNumber(points)}</b> / {jpNumber(TREE_GROWTH_MAX_POINTS)}滴</p>
                </div>
                <span className="q2-drops-bar" aria-hidden="true"><i style={{ width: `${Math.max(points > 0 ? 1.2 : 0, growth.percent)}%` }} /></span>
                <div className="q2-drops-foot">
                  <p>今日の一勝が、木を少しずつ育てます。</p>
                  <b>{growth.percent}%</b>
                </div>
              </div>
              <div className="q2-tree-actions">
                <button type="button" onClick={() => setDetailsOpen((open) => !open)} aria-expanded={detailsOpen}>
                  <TreeDeciduous size={16} aria-hidden="true" /> {detailsOpen ? '木の詳細を閉じる' : '木の詳細を見る'}
                </button>
                <button type="button" onClick={openAnalytics}>
                  <LineChart size={16} aria-hidden="true" /> 成長の記録を見る
                </button>
              </div>
              {detailsOpen && (
                <div className="q2-tree-details">
                  <p className="q2-eyebrow">TREE DETAILS</p>
                  <h2>{growth.title}・フェーズ {growth.phase} / {TREE_PHASE_COUNT}</h2>
                  <p className="q2-tree-stage-name">{growth.stageName}・高さ {growth.heightM.toFixed(2)}m</p>
                  <p>{growth.flavor}</p>
                  <p className="q2-tree-next">
                    {growth.nextPhaseThreshold === null ? 'たっぷりのしずくが、あなたの森を育てています。' : `次の姿まで、あと ${jpNumber(nextPhaseRemaining)}滴`}
                  </p>
                  {growth.nextPhaseTitle && <p className="q2-tree-title-note">次フェーズで得られる称号：{growth.nextPhaseTitle}</p>}
                  <div className="q2-tree-detail-actions">
                    <button type="button" onClick={openNaming}><Pencil size={14} aria-hidden="true" /> {state.treeName ? '木の名前を変更' : '木に名前を付ける'}</button>
                    <button type="button" onClick={() => setTitlesOpen(true)}><Award size={14} aria-hidden="true" /> 刻印一覧</button>
                    <button type="button" onClick={openAnalytics}><LineChart size={14} aria-hidden="true" /> 成長を分析する</button>
                  </div>
                </div>
              )}
            </div>

            {todayTasks.length === 0 ? (
              <div className="q2-empty">
                <p>チェックリストが空です。</p>
                <p>「管理」タブからタスクを追加してください。</p>
                <button type="button" onClick={() => setTab('manage')}><Plus size={16} aria-hidden="true" /> 管理タブでタスクを追加</button>
              </div>
            ) : (
              <>
                {todayTasks.length > 1 && <p className="q2-reorder-hint"><GripVertical size={14} aria-hidden="true" /> つまみを長押しして、今日のタスクを並び替えできます</p>}
                <ul className="q2-task-list" ref={listRef}>
                  {todayTasks.map((task, index) => {
                    const checked = isChecked(state, task.id, today)
                    const recentKeys = Array.from({ length: 7 }, (_, offset) => addDaysToKey(today, offset - 6))
                    const recentRate = rateForKeys({ ...state, tasks: [task] }, recentKeys, today)
                    return (
                      <li
                        key={task.id}
                        data-task-row={task.id}
                        className={`q2-task${checked ? ' is-checked' : ''}${dragId === task.id ? ' is-dragging' : ''}`}
                        style={{ '--quadrant-index': index } as CSSProperties}
                      >
                        <button
                          type="button"
                          ref={keepFinger}
                          className="q2-task-handle"
                          aria-label={`${task.title}を並び替え（上下の矢印キーでも動かせます）`}
                          onPointerDown={(event) => onHandlePointerDown(event, task.id)}
                          onKeyDown={(event) => onHandleKeyDown(event, task.id, index)}
                          onContextMenu={(event) => event.preventDefault()}
                        >
                          <GripVertical size={18} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="q2-task-toggle"
                          onClick={() => toggleToday(task.id)}
                          aria-pressed={checked}
                          aria-label={`${task.title}を${checked ? '未達成に戻す' : '達成にする'}`}
                        >
                          <span className="q2-stamp-wrap">
                            <WinStamp checked={checked} />
                            {burstTaskId === task.id && (
                              <span className="q2-burst" aria-hidden="true">
                                {BURST_MARKS.map((mark, markIndex) => <i key={markIndex} style={{ '--burst-index': markIndex } as CSSProperties}>{mark}</i>)}
                              </span>
                            )}
                          </span>
                          <span className="q2-task-title">{task.title}</span>
                          <span className="q2-task-rate">7日 {recentRate}%</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </>
            )}
          </div>
        )}

        {tab === 'record' && (
          <div className="q2-tab-body" role="tabpanel" aria-label="成長記録">
            <div className="q2-card q2-record-intro">
              <p className="q2-eyebrow">GROWTH RECORD</p>
              <h2>成長記録</h2>
              <p>日ごとの積み重ねはカレンダーで、タスクごとの変化と成果は下の成長アナリティクスで振り返れます。</p>
            </div>

            <div className="q2-card q2-calendar">
              <div className="q2-calendar-nav">
                <button type="button" onClick={() => shiftMonth(-1)} aria-label="前の月"><ChevronLeft size={18} aria-hidden="true" /></button>
                <p><CalendarDays size={16} aria-hidden="true" /> {calendarMonth.year}年{calendarMonth.month}月</p>
                <button type="button" onClick={() => shiftMonth(1)} aria-label="次の月" disabled={isCurrentMonth}><ChevronRight size={18} aria-hidden="true" /></button>
              </div>
              <div className="q2-calendar-overall">
                <span>月間全体の達成率</span>
                <b>{calendarOverall}%</b>
              </div>
              <div className="q2-calendar-scroll" ref={calendarScrollRef}>
                <table className="q2-calendar-table" style={{ minWidth: `${Math.max(480, calendarDays.length * 38 + 170)}px` }}>
                  <thead>
                    <tr>
                      <th className="q2-cal-task-col" scope="col">タスク</th>
                      {calendarDays.map((key) => (
                        <th key={key} scope="col" className={key === today ? 'is-today' : ''}>
                          <span className="q2-cal-day">{Number(key.slice(8))}</span>
                          <span className={`q2-cal-dow dow-${weekdayOfKey(key)}`}>{WEEKDAY_LABELS[weekdayOfKey(key)]}</span>
                        </th>
                      ))}
                      <th scope="col" className="q2-cal-rate-col">達成率</th>
                    </tr>
                    <tr className="q2-cal-day-rates">
                      <th className="q2-cal-task-col" scope="row">日別達成率</th>
                      {calendarDays.map((key) => {
                        const rate = key > today ? null : dayCompletionRate(state, key, today)
                        return <th key={`rate-${key}`} className={key === today ? 'is-today' : ''}>{rate === null ? '–' : `${Math.round(rate * 100)}%`}</th>
                      })}
                      <th className="q2-cal-rate-col">{calendarOverall}%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {calendarTasks.length === 0 ? (
                      <tr><td colSpan={calendarDays.length + 2} className="q2-cal-empty">タスクを追加すると履歴が表示されます。</td></tr>
                    ) : calendarTasks.map((task) => {
                      const eligible = calendarDays.filter((key) => isTaskEligibleOn(task, key, today))
                      const checkedDays = eligible.filter((key) => isChecked(state, task.id, key)).length
                      const rate = eligible.length ? Math.round(checkedDays / eligible.length * 100) : null
                      return (
                        <tr key={task.id}>
                          <th className="q2-cal-task-col" scope="row">
                            <span className="q2-cal-task-title">{task.title}</span>
                            {task.deletedOn ? <small>削除済み</small> : isTaskPausedNow(task) ? <small>休止中</small> : null}
                          </th>
                          {calendarDays.map((key) => {
                            const future = key > today
                            const exists = taskExistsOn(task, key)
                            const paused = exists && isTaskPausedOn(task, key)
                            const checked = isChecked(state, task.id, key)
                            return (
                              <td key={key} className={key === today ? 'is-today' : ''}>
                                {!exists || future ? (
                                  <span className="q2-cal-blank" aria-hidden="true" />
                                ) : paused ? (
                                  <span className="q2-cal-paused" title="休止中" aria-label="休止中">休</span>
                                ) : (
                                  <button
                                    type="button"
                                    className={`q2-cal-cell${checked ? ' is-checked' : ''}`}
                                    onClick={() => toggleRecord(task.id, key)}
                                    aria-pressed={checked}
                                    aria-label={`${formatDateKey(key)}の${task.title}を${checked ? '未達成に戻す' : '達成にする'}`}
                                  >
                                    {checked && <Check size={13} strokeWidth={3} aria-hidden="true" />}
                                  </button>
                                )}
                              </td>
                            )
                          })}
                          <td className="q2-cal-rate-col">{rate === null ? '休止' : `${rate}%`}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <div className="q2-calendar-legend">
                <span><i className="q2-cal-cell is-checked"><Check size={10} strokeWidth={3} aria-hidden="true" /></i>達成</span>
                <span><i className="q2-cal-cell" />未達成</span>
                <span><i className="q2-cal-paused">休</i>休止中（達成率の分母に含めません）</span>
                <span className="q2-calendar-note">※ 前日以前のチェックはタップで記録・解除できます（成長のしずくは、その日のうちの一勝だけで増えます）</span>
              </div>
            </div>

            <div className="q2-card q2-insight">
              <h2><LineChart size={18} aria-hidden="true" /> 個別の成長アナリティクス</h2>
              <p className="q2-card-lead">同じ行動を続けた達成日数を、タスクごとに振り返れます。</p>
              {!insightTask || !insight ? (
                <p className="q2-insight-empty">管理タブからタスクを追加すると、ここで行動の成長を記録できます。</p>
              ) : (
                <>
                  <label className="q2-field-label" htmlFor="q2-insight-select">振り返るタスク</label>
                  <select id="q2-insight-select" className="q2-select" value={insightTask.id} onChange={(event) => setInsightTaskId(event.target.value)}>
                    {[...liveTasks, ...state.tasks.filter((task) => task.deletedOn)].map((task) => (
                      <option key={task.id} value={task.id}>{task.title}{task.deletedOn ? '（保管済み）' : isTaskPausedNow(task) ? '（休止中）' : ''}</option>
                    ))}
                  </select>
                  <div className="q2-insight-stats">
                    <div><p>積み重ねた達成</p><b>{insight.total}<small>日</small></b></div>
                    <div><p>いまの連続達成</p><b>{insight.streak}<small>日</small></b></div>
                    <div><p>最初の一歩</p><b className="is-date">{formatDateKey(insightTask.createdOn)}</b></div>
                  </div>
                  <p className="q2-field-label">週ごとの達成日数</p>
                  <div className="q2-insight-weeks">
                    {insight.weeks.map((week) => (
                      <div key={week.label}>
                        <span className="q2-week-bar"><i style={{ height: `${week.count / 7 * 100}%` }} /></span>
                        <b>{week.count}<small>/7</small></b>
                        <p>{week.label}</p>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {tab === 'manage' && (
          <div className="q2-tab-body" role="tabpanel" aria-label="管理">
            <div className="q2-card">
              <h2><Plus size={18} aria-hidden="true" /> 新しいタスクを追加</h2>
              <form className="q2-add-form" onSubmit={(event) => { event.preventDefault(); addTask() }}>
                <input
                  className="q2-input"
                  value={newTitle}
                  onChange={(event) => setNewTitle(event.target.value)}
                  placeholder="タスク名を入力..."
                  maxLength={80}
                  aria-label="新しいタスク名"
                />
                <button type="submit" className="q2-add-button" disabled={!newTitle.trim()} aria-label="タスクを追加">
                  <Plus size={20} aria-hidden="true" />
                </button>
              </form>
              <p className="q2-card-lead">大きな目標ではなく、今日できる最小の一歩を書くのがコツです。</p>
            </div>

            {state.skipPauseConfirm && (
              <p className="q2-notice">
                休止前の確認は現在表示しない設定です。
                <button type="button" onClick={() => setState((prev) => ({ ...prev, skipPauseConfirm: false }))}>確認を再表示</button>
              </p>
            )}

            <div className="q2-card">
              <h2><Settings2 size={18} aria-hidden="true" /> タスク一覧（{liveTasks.length}）</h2>
              {liveTasks.length === 0 ? (
                <p className="q2-insight-empty">まだタスクがありません。上の入力欄から追加してください。</p>
              ) : (
                <ul className="q2-manage-list">
                  {liveTasks.map((task) => {
                    const paused = isTaskPausedNow(task)
                    const editing = editingId === task.id
                    return (
                      <li key={task.id} className={`q2-manage-item${paused ? ' is-paused' : ''}`}>
                        {editing ? (
                          <form className="q2-edit-form" onSubmit={(event) => { event.preventDefault(); saveEdit() }}>
                            <input className="q2-input" value={editDraft} onChange={(event) => setEditDraft(event.target.value)} maxLength={80} autoFocus aria-label="タスク名を編集" />
                            <div>
                              <button type="submit" className="q2-button is-primary" disabled={!editDraft.trim()}>保存</button>
                              <button type="button" className="q2-button" onClick={() => setEditingId(null)}>キャンセル</button>
                            </div>
                          </form>
                        ) : (
                          <>
                            <div className="q2-manage-copy">
                              <strong>{task.title}</strong>
                              {paused && <em>休止中</em>}
                            </div>
                            <div className="q2-manage-actions">
                              <button type="button" onClick={() => { setEditingId(task.id); setEditDraft(task.title) }} aria-label={`${task.title}を編集`}><Pencil size={15} aria-hidden="true" /><span>編集</span></button>
                              {paused ? (
                                <button type="button" onClick={() => resumeTask(task.id)} aria-label={`${task.title}を再開`}><CirclePlay size={15} aria-hidden="true" /><span>再開</span></button>
                              ) : (
                                <button type="button" onClick={() => requestPause(task)} aria-label={`${task.title}を休止`}><CirclePause size={15} aria-hidden="true" /><span>休止</span></button>
                              )}
                              <button type="button" className="is-danger" onClick={() => setDeleteTarget(task)} aria-label={`${task.title}を削除`}><Trash2 size={15} aria-hidden="true" /><span>削除</span></button>
                            </div>
                          </>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </div>
        )}
      </section>

      {/* ─── チュートリアル ─── */}
      {tutorialStep !== null && (
        <Q2Dialog label="第2象限リストの使い方" onClose={finishTutorial} className="q2-tutorial">
          {tutorialStep === 0 ? (
            <div className="q2-tutorial-welcome">
              <span className="q2-tutorial-sprout"><Sprout size={34} strokeWidth={1.3} aria-hidden="true" /></span>
              <p className="q2-eyebrow">ONE SMALL WIN A DAY</p>
              <h2>ようこそ第2象限リストへ</h2>
              <p className="q2-tutorial-lead">自分が取り組む行動の最小単位を記録するリストです</p>
              <p>Aさんの実際のチェックリスト例を見ながら、使い方を確認しましょう。</p>
              <div className="q2-dialog-actions">
                <button type="button" className="q2-button" onClick={finishTutorial}>あとで見る</button>
                <button type="button" className="q2-button is-primary" onClick={() => setTutorialStep(1)} autoFocus>次へ</button>
              </div>
            </div>
          ) : (
            <div className="q2-tutorial-step" key={tutorialStep}>
              <div className="q2-tutorial-head">
                <p>Aさんの画面で見る 第2象限リストの使い方</p>
                <span>{tutorialStep} / {QUADRANT2_TUTORIAL_STEPS.length}</span>
              </div>
              <div className="q2-tutorial-dots" aria-hidden="true">
                {QUADRANT2_TUTORIAL_STEPS.map((step, index) => <i key={step.label} className={index + 1 <= tutorialStep ? 'is-on' : ''} />)}
              </div>
              <TutorialMock step={tutorialStep} />
              <p className="q2-eyebrow">{QUADRANT2_TUTORIAL_STEPS[tutorialStep - 1].label}</p>
              <h2>{QUADRANT2_TUTORIAL_STEPS[tutorialStep - 1].title}</h2>
              <p>{QUADRANT2_TUTORIAL_STEPS[tutorialStep - 1].body}</p>
              <div className="q2-dialog-actions">
                <button type="button" className="q2-button" onClick={() => setTutorialStep(tutorialStep - 1)}>戻る</button>
                {tutorialStep < QUADRANT2_TUTORIAL_STEPS.length ? (
                  <button type="button" className="q2-button is-primary" onClick={() => setTutorialStep(tutorialStep + 1)} autoFocus>次へ</button>
                ) : (
                  <button type="button" className="q2-button is-primary" onClick={finishTutorial} autoFocus>今日からはじめる</button>
                )}
              </div>
            </div>
          )}
        </Q2Dialog>
      )}

      {/* ─── 木の名前 ─── */}
      {namingOpen && (
        <Q2Dialog label="この木に名前を付けよう" onClose={closeNaming} className="q2-naming">
          <DialogClose onClick={closeNaming} />
          <span className="q2-dialog-icon"><TreeDeciduous size={28} strokeWidth={1.4} aria-hidden="true" /></span>
          <h2>この木に名前を付けよう</h2>
          <p>あなたの一日一勝を見守る木の、名前の部分だけを入力してください。</p>
          <form onSubmit={(event) => { event.preventDefault(); saveTreeName() }}>
            <input className="q2-input" value={nameDraft} onChange={(event) => setNameDraft(event.target.value)} placeholder="例：太郎" maxLength={20} autoFocus aria-label="木の名前" />
            <p className="q2-naming-preview">{nameDraft.trim() ? `「${formatTreeName(nameDraft.trim().replace(/の木$/, ''))}」になります` : '例：太郎 → 太郎の木'}</p>
            <div className="q2-dialog-actions">
              <button type="button" className="q2-button" onClick={closeNaming}>キャンセル</button>
              <button type="submit" className="q2-button is-primary" disabled={!nameDraft.trim()}>この名前で育てる</button>
            </div>
          </form>
        </Q2Dialog>
      )}

      {/* ─── みんなのチェックリスト例 ─── */}
      {samplesOpen && (
        <Q2Dialog label="みんなのチェックリスト例" onClose={() => setSamplesOpen(false)} className="q2-samples">
          <DialogClose onClick={() => setSamplesOpen(false)} label="サンプルを閉じる" />
          <h2>みんなのチェックリスト例</h2>
          <p>自分に合う「一日一勝」の作り方を、3つの例から見てみましょう。</p>
          <div className="q2-tabs is-compact" role="tablist" aria-label="サンプルを選ぶ">
            {QUADRANT2_SAMPLES.map((sample) => (
              <button key={sample.id} type="button" role="tab" aria-selected={sample.id === selectedSample.id} className={sample.id === selectedSample.id ? 'is-active' : ''} onClick={() => setSampleId(sample.id)}>
                {sample.label}
              </button>
            ))}
          </div>
          <div className="q2-sample-body" key={selectedSample.id}>
            <p className="q2-label">{selectedSample.label}のパターン</p>
            <h3>{selectedSample.persona}</h3>
            <p>{selectedSample.description}</p>
            <ul className="q2-sample-tasks" aria-label={`${selectedSample.label}の閲覧専用チェックリスト`}>
              {selectedSample.tasks.map((task) => (
                <li key={task.title}>
                  <WinStamp checked={task.completed} small />
                  <span>{task.title}</span>
                  <em className={task.completed ? 'is-done' : ''}>{task.completed ? '勝ちスタンプ済み' : 'これから'}</em>
                </li>
              ))}
            </ul>
            <div className="q2-sample-tip">
              <p>作成のポイント</p>
              <span>{selectedSample.tip}</span>
            </div>
          </div>
          <p className="q2-dialog-footnote">このサンプルは閲覧専用です。チェック・保存はできません。</p>
        </Q2Dialog>
      )}

      {/* ─── 成長の記録 ─── */}
      {analyticsOpen && (
        <Q2Dialog label="成長の記録" onClose={() => setAnalyticsOpen(false)} className="q2-analytics">
          <DialogClose onClick={() => setAnalyticsOpen(false)} />
          <p className="q2-eyebrow">GROWTH ANALYTICS</p>
          <h2>成長の記録</h2>
          <p>木がたどってきた姿と、一日一勝の積み重ねを振り返れます。</p>
          <div className="q2-analytics-cards">
            <div><p>ためた成長のしずく</p><b><Droplet size={15} aria-hidden="true" /> {jpNumber(points)}滴</b><small>フェーズ {growth.phase} / {TREE_PHASE_COUNT}</small></div>
            <div><p>いまの称号</p><b>{growth.title}</b><small>高さ {growth.heightM.toFixed(2)}m</small></div>
            <div><p>今月の達成率</p><b>{thisMonthRate}%</b><small>今日 {todayChecked} / {todayTasks.length} タスク</small></div>
          </div>

          <section className="q2-analytics-section">
            <h3>達成率の推移</h3>
            <p>期間ごとの一日一勝達成率を、流れで確認できます。</p>
            <div className="q2-tabs is-compact" role="tablist" aria-label="達成率の表示期間">
              {([['seven_days', '直近7日'], ['this_month', '今月'], ['last_month', '先月']] as const).map(([id, label]) => (
                <button key={id} type="button" role="tab" aria-selected={analyticsPeriod === id} className={analyticsPeriod === id ? 'is-active' : ''} onClick={() => setAnalyticsPeriod(id)}>{label}</button>
              ))}
            </div>
            <div className="q2-analytics-stats">
              <div><p>期間平均</p><b>{analyticsAverage}%</b></div>
              <div><p>最高達成日</p><b>{analyticsBest ? `${analyticsBest.label} ${Math.round(analyticsBest.rate * 100)}%` : '記録なし'}</b></div>
            </div>
            <RateChart points={analyticsPoints} />
          </section>

          <section className="q2-analytics-section">
            <h3>木の成長イラスト</h3>
            <p>到達済みフェーズの姿を振り返れます。</p>
            <div className="q2-phase-grid">
              {Array.from({ length: growth.phase }, (_, index) => index + 1).map((phase) => (
                <figure key={phase}>
                  <img src={phase === growth.phase ? growth.imageUrl : treePhaseImageUrl(phase)} alt={`フェーズ ${phase} の木`} loading="lazy" />
                  <figcaption>フェーズ {phase}</figcaption>
                </figure>
              ))}
            </div>
          </section>

          <section className="q2-analytics-section">
            <h3>木の成長履歴</h3>
            <p>一日一勝で育てた記録を時系列で表示します。</p>
            {state.history.length === 0 ? (
              <p className="q2-insight-empty">最初の一勝を記録すると、ここに成長履歴が積み重なります。</p>
            ) : (
              <ul className="q2-history">
                {state.history.slice(0, 40).map((item) => {
                  const stage = getTreeGrowth(item.stageIndex * TREE_GROWTH_MAX_POINTS / 100)
                  const label = item.action === 'unwater' ? '水やりを取り消しました' : item.action === 'title' ? '称号を獲得しました' : '一日一勝で育てました'
                  const at = new Date(item.at)
                  return (
                    <li key={item.id} className={`is-${item.action}`}>
                      <div>
                        <strong>{label}</strong>
                        <small>{stage.stageName}・フェーズ {stage.phase} / {TREE_PHASE_COUNT}</small>
                        {item.note && <small>{item.note}</small>}
                      </div>
                      <div className="q2-history-meta">
                        <b>{item.delta > 0 ? `+${item.delta}滴` : item.delta < 0 ? `${item.delta}滴` : '刻印'}</b>
                        <small>{at.getMonth() + 1}/{at.getDate()} {String(at.getHours()).padStart(2, '0')}:{String(at.getMinutes()).padStart(2, '0')}</small>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </Q2Dialog>
      )}

      {/* ─── 刻印一覧 ─── */}
      {titlesOpen && (
        <Q2Dialog label="刻印一覧" onClose={() => setTitlesOpen(false)} className="q2-titles">
          <DialogClose onClick={() => setTitlesOpen(false)} label="刻印一覧を閉じる" />
          <h2>刻印一覧</h2>
          <p>{growth.titleIndex + 1} / {TREE_TITLE_DEFS.length} の旗が、登ってきた道に立っている</p>
          <ol className="q2-title-list">
            {TREE_TITLE_DEFS.map((def, index) => {
              const unlocked = index <= growth.titleIndex
              return (
                <li key={def.title} className={`${unlocked ? 'is-unlocked' : ''}${index === growth.titleIndex ? ' is-current' : ''}`}>
                  <span className="q2-title-flag" aria-hidden="true"><Award size={16} /></span>
                  <strong>{unlocked ? def.title : '？？？'}</strong>
                  <small>{unlocked ? `${def.threshold / 100}m の刻印` : 'まだ見ぬ高さ'}</small>
                </li>
              )
            })}
          </ol>
        </Q2Dialog>
      )}

      {/* ─── 成長・称号のお祝い ─── */}
      {celebration && (
        <Q2Dialog label={celebration.isTitleUnlock ? '称号を手に入れました' : 'すくすく成長しました'} onClose={() => setCelebration(null)} className="q2-celebrate">
          <img className="q2-celebrate-tree" src={celebration.imageUrl} alt="" />
          <p className="q2-eyebrow">{celebration.isTitleUnlock ? 'NEW TITLE' : 'GROWTH'}</p>
          <h2>{celebration.isTitleUnlock ? '称号を手に入れました！' : 'すくすく成長しました！'}</h2>
          <p>{celebration.isTitleUnlock ? `あなたは「${celebration.title}」の称号を手に入れました。` : `あなたの木は「${celebration.stageName}」まで育ちました。`}</p>
          <p className="q2-celebrate-card">{celebration.stageName}・高さ {celebration.heightM.toFixed(2)}m</p>
          <p className="q2-celebrate-praise">{celebration.praise}</p>
          <div className="q2-dialog-actions">
            <button type="button" className="q2-button" onClick={() => { setCelebration(null); setTitlesOpen(true) }}>刻印を見る</button>
            <button type="button" className="q2-button is-primary" onClick={() => setCelebration(null)} autoFocus>育成を続ける</button>
          </div>
        </Q2Dialog>
      )}

      {phaseMilestone && (
        <Q2Dialog label={`フェーズ ${phaseMilestone.phase} 到達`} onClose={() => setPhaseMilestone(null)} className="q2-celebrate is-phase">
          <img className="q2-celebrate-tree" src={phaseMilestone.imageUrl} alt="" />
          <p className="q2-eyebrow">PHASE UP</p>
          <h2>フェーズ {phaseMilestone.phase} 到達！</h2>
          <p>あなたの木は「{phaseMilestone.stageName}」へ育ちました。</p>
          <p className="q2-celebrate-card">「{phaseMilestone.title}」・高さ {phaseMilestone.heightM.toFixed(2)}m</p>
          <p className="q2-celebrate-praise">{PHASE_MILESTONE_MESSAGES[phaseMilestone.phase - 1]}</p>
          <div className="q2-dialog-actions">
            <button type="button" className="q2-button" onClick={openAnalytics}>成長の記録を見る</button>
            <button type="button" className="q2-button is-primary" onClick={() => setPhaseMilestone(null)} autoFocus>育成を続ける</button>
          </div>
        </Q2Dialog>
      )}

      {allDoneOpen && (
        <div className="q2-alldone" role="status" onClick={() => setAllDoneOpen(false)}>
          <div className="q2-alldone-card">
            <span className="q2-alldone-icon" aria-hidden="true"><Droplet size={30} strokeWidth={1.4} /></span>
            <h2>今日の水やり完了！</h2>
            <p>今日の第2象限リストを<br />コンプリートしました！</p>
          </div>
        </div>
      )}

      {/* ─── 休止・削除の確認 ─── */}
      {pauseTarget && (
        <Q2Dialog label="このタスクを休止しますか？" onClose={() => setPauseTarget(null)} className="q2-confirm">
          <p className="q2-eyebrow">PAUSE</p>
          <h2>このタスクを休止しますか？</h2>
          <p>休止すると、今日のタスク一覧から一時的に外れます。これまでの達成記録と成長履歴は残り、管理タブからいつでも再開できます。</p>
          <div className="q2-confirm-target"><small>休止するタスク</small><strong>{pauseTarget.title}</strong></div>
          <label className="q2-check-option">
            <input type="checkbox" checked={pauseSkipDraft} onChange={(event) => setPauseSkipDraft(event.target.checked)} />
            <span><strong>次回から表示しない</strong><small>以後は「休止」ボタンを押すだけで休止できます。管理タブから確認表示へ戻せます。</small></span>
          </label>
          <div className="q2-dialog-actions">
            <button type="button" className="q2-button" onClick={() => setPauseTarget(null)}>休止しない</button>
            <button type="button" className="q2-button is-primary" onClick={() => { pauseTask(pauseTarget.id, pauseSkipDraft); setPauseTarget(null) }}>休止する</button>
          </div>
        </Q2Dialog>
      )}

      {deleteTarget && (
        <Q2Dialog label="このタスクを本当に削除しますか？" onClose={() => setDeleteTarget(null)} className="q2-confirm is-danger">
          <p className="q2-eyebrow">DELETE</p>
          <h2>このタスクを本当に削除しますか？</h2>
          <p>今日と管理の一覧から削除します。これまでの達成記録と成長履歴は保管され、成長記録から確認できます。</p>
          <div className="q2-confirm-target"><small>削除するタスク</small><strong>{deleteTarget.title}</strong></div>
          <div className="q2-dialog-actions">
            <button type="button" className="q2-button" onClick={() => setDeleteTarget(null)}>削除しない</button>
            <button type="button" className="q2-button is-danger" onClick={() => { deleteTask(deleteTarget.id); setDeleteTarget(null) }}>このタスクを削除する</button>
          </div>
        </Q2Dialog>
      )}

      <div className="q2-toasts" aria-live="polite">
        {toasts.map((toast) => <p key={toast.id} className="q2-toast"><Check size={15} aria-hidden="true" /> {toast.text}</p>)}
      </div>
    </main>
  )
}

