import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowRight, Hand, House, BookOpen } from 'lucide-react'
import { useEchoText } from '@/lib/echo-name'
import { stagesUnlocked } from '@/lib/learning-pages'

// シーン5：エコーが本（学びの書）の姿になり、学びのページの一覧の見方をエコーが案内する。
// 実際の一覧画面の上に、案内する場所だけを明るく残す「スポットライト」と、エコーのセリフを重ねる。
// ページを選ぶ場面だけは、光っているページを実際に押してもらう。

type Rect = { left: number; top: number; width: number; height: number }

type Step = {
  id: string
  target?: () => Element | null
  lines: () => string[]
  /** 押してもらう場面（光っているページを選ぶ） */
  action?: 'select-page'
  hint?: string
  /** 案内の前に画面を整える（スマホでは、選んだページを一覧に戻す など） */
  before?: () => void
  final?: boolean
}

const mobile = () => window.matchMedia('(max-width: 899px)').matches
const query = (selector: string) => () => document.querySelector(selector)
const ownedItem = query('.collection-list-item:not(.is-unstarted)')

type Props = {
  reduced: boolean
  /** シーン一覧から見返しているとき。案内を終えても中級・上級は解放しないので、解放の話はしない */
  preview?: boolean
  selectedId?: string
  onSelect: (id?: string) => void
  onSound: (kind: 'tap' | 'paper' | 'type') => void
  onFinish: (where: 'home' | 'stay') => void
}

export default function ArchiveTutorial({ reduced, preview = false, selectedId, onSelect, onSound, onFinish }: Props) {
  const echoText = useEchoText()
  // この案内を終えると、中級・上級が解放される（まだ解放されておらず、見返しでもないとき）
  const [announceUnlock] = useState(() => !preview && !stagesUnlocked())
  const onSelectRef = useRef(onSelect)
  useEffect(() => { onSelectRef.current = onSelect })
  // 案内は短く：一覧 → ページを選ぶ → 段階 → 日々の問いかけ → おしまい（2026年12月に半分ほどへ短くした）
  const steps = useRef<Step[]>([
    {
      id: 'intro',
      target: query('.collection-list-panel, .collection-empty'),
      lines: () => ['ここが「学びの書」。君が学んだページが並んでいるよ。', '動画で学ぶたびに、一枚ずつ増えていくんだ。'],
    },
    {
      id: 'select',
      target: ownedItem,
      action: 'select-page',
      hint: '光っているページを押してみよう',
      lines: () => ['一枚、選んでみて。'],
    },
    {
      id: 'stages',
      target: query('.collection-cards'),
      lines: () => announceUnlock
        ? ['クイズに答えるたびに、初級・中級・上級と書き足されていくよ。', '中級と上級には、いまは鍵がかかっているんだ。この案内を終えると、獲得できるようになるよ。']
        : ['クイズに答えるたびに、初級・中級・上級と書き足されていくよ。'],
    },
    {
      id: 'daily',
      // スマホでは、選んだページを一覧に戻してから案内する
      before: () => { if (mobile()) onSelectRef.current(undefined) },
      target: query('.collection-daily-link'),
      lines: () => ['「日々の問いかけ」では、集めたページから一日二回、問いを出すよ。'],
    },
    {
      id: 'end',
      final: true,
      // 中級・上級は、この案内を終えたときに解放される。解放のあとは、動画サイトでAIアシスタントが獲得のしかたを案内する
      lines: () => announceUnlock
        ? ['これで、中級・上級の学びのページも獲得できるようになるよ。', '次に「＋」の「動画で学習する」をひらくと、AIアシスタントが中級・上級の獲得のしかたを案内してくれるよ。', 'すみかの「＋」から、いつでもここをひらけるよ。']
        : ['すみかの「＋」から、いつでもここをひらけるよ。'],
    },
  ]).current

  const [index, setIndex] = useState(0)
  const [lineIndex, setLineIndex] = useState(0)
  const [lines, setLines] = useState<string[]>([])
  const [typed, setTyped] = useState(0)
  const [rect, setRect] = useState<Rect | null>(null)
  const [dialogHeight, setDialogHeight] = useState(180)
  const [nudge, setNudge] = useState(false)
  const targetRef = useRef<Element | null>(null)
  const dialogRef = useRef<HTMLElement>(null)
  const selectedAtStart = useRef<string | undefined>(undefined)
  const step = steps[index]
  const text = echoText(lines[lineIndex] ?? '')
  const typing = typed < text.length

  // 場面が変わったら、画面を整えてから案内する場所を探し、見える位置までスクロールする。
  useEffect(() => {
    const current = steps[index]
    current.before?.()
    selectedAtStart.current = selectedId
    targetRef.current = null
    setRect(null)
    setLines([])
    const timer = window.setTimeout(() => {
      const found = current.target?.() ?? null
      // 画面に出ていない場所（スマホで隠れている欄など）は、ないものとして扱う
      const target = found && found.getBoundingClientRect().width > 0 && found.getBoundingClientRect().height > 0 ? found : null
      if (current.target && !target) {
        // この画面にない場所（ページがまだ一枚もない など）は、案内を飛ばす
        setIndex((value) => Math.min(value + 1, steps.length - 1))
        return
      }
      targetRef.current = target
      setLines(current.lines())
      setLineIndex(0)
      setTyped(0)
      if (target) {
        const tall = target.getBoundingClientRect().height > window.innerHeight * 0.5
        target.scrollIntoView({ block: tall ? 'start' : 'center', behavior: reduced ? 'auto' : 'smooth' })
      }
    }, current.before ? 220 : 60)
    return () => window.clearTimeout(timer)
    // selectedId は、場面のはじめの値だけを覚えておく
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, steps, reduced])

  // 案内する場所の位置を追いかける（スクロールや、ページを選んだあとの並び替えにも合わせる）
  useEffect(() => {
    let frame = 0
    const tick = () => {
      let target = targetRef.current
      if (target && !target.isConnected) {
        target = steps[index].target?.() ?? null
        targetRef.current = target
      }
      if (target) {
        const box = target.getBoundingClientRect()
        const next = { left: Math.round(box.left), top: Math.round(box.top), width: Math.round(box.width), height: Math.round(box.height) }
        setRect((prev) => prev && prev.left === next.left && prev.top === next.top && prev.width === next.width && prev.height === next.height ? prev : next)
      }
      frame = window.requestAnimationFrame(tick)
    }
    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [index, steps])

  // セリフを一文字ずつ出す（動きを減らす設定では、すぐに全文）。
  // 物語のセリフと同じく、三文字ごとにタイプライターの音を鳴らす（押して全文を出したら、音も止める）。
  const typedRef = useRef(0)
  useEffect(() => { typedRef.current = typed }, [typed])
  const onSoundRef = useRef(onSound)
  useEffect(() => { onSoundRef.current = onSound })
  useEffect(() => {
    if (!text) return
    if (reduced) { setTyped(text.length); return }
    setTyped(0)
    typedRef.current = 0
    let count = 0
    const timer = window.setInterval(() => {
      if (typedRef.current >= text.length) { window.clearInterval(timer); return }
      count += 1
      if (count % 3 === 0) onSoundRef.current('type')
      if (count >= text.length) window.clearInterval(timer)
      setTyped((value) => (value >= text.length ? value : Math.min(count, text.length)))
    }, 34)
    return () => window.clearInterval(timer)
  }, [text, reduced])

  useLayoutEffect(() => {
    const element = dialogRef.current
    if (!element) return
    const update = () => setDialogHeight(element.getBoundingClientRect().height)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const advance = useCallback(() => {
    if (!lines.length) return
    if (typing) { setTyped(text.length); return }
    if (lineIndex < lines.length - 1) { setLineIndex((value) => value + 1); onSound('tap'); return }
    if (step.action || step.final) return
    onSound('tap')
    setIndex((value) => Math.min(value + 1, steps.length - 1))
  }, [lines.length, typing, text.length, lineIndex, step, steps.length, onSound])

  // ページを選んだら、少し間をおいて次の案内へ
  useEffect(() => {
    if (step.action !== 'select-page' || !selectedId || selectedId === selectedAtStart.current) return
    const timer = window.setTimeout(() => setIndex((value) => Math.min(value + 1, steps.length - 1)), reduced ? 120 : 520)
    return () => window.clearTimeout(timer)
  }, [selectedId, step, steps.length, reduced, onSound])

  // 案内に関係のない場所を押したとき：押す場所のある場面では、その場所を示し、ほかの場面では次のセリフへ
  const pressElsewhere = useCallback(() => {
    if (step.action) { setNudge(true); window.setTimeout(() => setNudge(false), 600); return }
    advance()
  }, [step, advance])

  // キーボードでも、案内の中のボタンと、押してほしいページのほかは動かないようにする（途中で切れないように）
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' && event.key !== ' ') return
      const target = event.target instanceof Element ? event.target : null
      const control = target?.closest('button, a, input, select, textarea, [role="button"]')
      if (control && (dialogRef.current?.contains(control) || (step.action && targetRef.current?.contains(control)))) return
      event.preventDefault()
      event.stopPropagation()
      pressElsewhere()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [step, pressElsewhere])

  const skip = () => { onSound('tap'); setIndex(steps.length - 1) }

  // 案内する場所が画面の下半分なら、セリフを上に出す（大きな場所は、セリフを下にして上から見せる）
  const viewportHeight = typeof window === 'undefined' ? 800 : window.innerHeight
  const placement: 'top' | 'bottom' = rect && rect.height < viewportHeight * 0.5 && rect.top + rect.height / 2 > viewportHeight * 0.55 ? 'top' : 'bottom'
  const pad = 8
  const spot = rect ? (() => {
    const minTop = placement === 'top' ? dialogHeight + 24 : 8
    const maxBottom = placement === 'bottom' ? viewportHeight - dialogHeight - 24 : viewportHeight - 8
    const top = Math.max(rect.top - pad, minTop)
    const bottom = Math.min(rect.top + rect.height + pad, maxBottom)
    return { left: rect.left - pad, top, width: rect.width + pad * 2, height: Math.max(bottom - top, 0) }
  })() : null
  const hole = step.action && spot
    ? `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${spot.left}px ${spot.top}px, ${spot.left + spot.width}px ${spot.top}px, ${spot.left + spot.width}px ${spot.top + spot.height}px, ${spot.left}px ${spot.top + spot.height}px, ${spot.left}px ${spot.top}px)`
    : undefined
  const ready = lines.length > 0
  const lastLine = lineIndex === lines.length - 1

  return (
    <div className={`archive-tutorial ${reduced ? 'is-reduced' : ''} ${spot ? 'has-spot' : 'is-dimmed'}`} data-sfx="none" role="dialog" aria-modal="true" aria-label="学びの書の案内">
      <div
        className="archive-tutorial-blocker"
        style={hole ? { clipPath: hole } : undefined}
        onClick={pressElsewhere}
      />
      {spot && <div className={`archive-tutorial-spot ${step.action ? 'is-action' : ''}`} style={{ left: spot.left, top: spot.top, width: spot.width, height: spot.height } as CSSProperties} aria-hidden="true" />}
      <section ref={dialogRef} className={`archive-tutorial-dialog is-${placement} ${ready ? 'is-ready' : ''}`}>
        <header>
          <span className="archive-tutorial-speaker">{echoText('エコー')}</span>
          <small className="archive-tutorial-count" aria-label={`${steps.length}のうち${index + 1}番目の案内`}>{index + 1} / {steps.length}</small>
          {!step.final && <button type="button" className="archive-tutorial-skip" onClick={skip}>案内をとばす</button>}
        </header>
        <button type="button" className="archive-tutorial-text" onClick={advance} disabled={!ready || (lastLine && !typing && Boolean(step.action || step.final))} aria-label={typing ? 'セリフをすべて表示する' : '次へ'}>
          <span aria-hidden="true">{text.slice(0, typed)}<i className="archive-tutorial-rest">{text.slice(typed)}</i></span>
        </button>
        <p className="sr-only" aria-live="polite">{text}</p>
        <div className="archive-tutorial-actions">
          {step.action && lastLine && !typing && <p className={`archive-tutorial-hint ${nudge ? 'is-nudged' : ''}`}><Hand size={16} aria-hidden="true" />{step.hint}</p>}
          {step.final && lastLine && !typing && (
            <>
              <button type="button" className="archive-tutorial-secondary" onClick={() => onFinish('stay')}><BookOpen size={16} aria-hidden="true" />このまま学びの書を見る</button>
              <button type="button" className="archive-tutorial-primary" onClick={() => onFinish('home')}><House size={16} aria-hidden="true" />すみかへ戻る</button>
            </>
          )}
          {!(step.action || step.final) || !lastLine || typing ? (
            <button type="button" className="archive-tutorial-next" onClick={advance} disabled={!ready}>次へ<ArrowRight size={15} aria-hidden="true" /></button>
          ) : null}
        </div>
      </section>
    </div>
  )
}
