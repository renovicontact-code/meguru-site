import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowRight, Hand, House, BookOpen } from 'lucide-react'
import { useEchoText } from '@/lib/echo-name'
import { stagesUnlocked } from '@/lib/learning-pages'
import Phrases from './reader/Phrases'

// シーン5：エコーが本（学びの書）の姿になり、学びの書の見方をエコーが案内する。
// 実際の本の画面の上に、案内する場所だけを明るく残す「スポットライト」と、エコーのセリフを重ねる。
// ページを選ぶ場面だけは、目次の光っている行を実際に押してもらい、本がそのページまでめくれるのを見てもらう。

type Rect = { left: number; top: number; width: number; height: number }
type Placement = 'top' | 'bottom' | 'left' | 'right'

type Step = {
  id: string
  target?: () => Element | null
  lines: () => string[]
  /** 押してもらう場面（目次の光っている行を選ぶ） */
  action?: 'select-page'
  hint?: string
  final?: boolean
}

/** いま見えているもの（本には、これからめくれるページも、見えないまま用意してある） */
const seen = (selector: string) => () => [...document.querySelectorAll(selector)].find((item) => item.getBoundingClientRect().width > 0 && getComputedStyle(item).visibility === 'visible') ?? null

/** 横向きのスマホのような、低い画面 */
const low = () => window.innerHeight < 520

/** ひらいている本（表紙のふちまで。低い画面では、セリフを本の横に置くので、一ページだけ） */
const opened = (kind: string) => () => {
  const page = seen(`.book-reader .book-page.is-${kind}`)()
  return (!low() && page?.closest('.page-turner')?.querySelector('.pt-cover')) || page
}

/** 照らす範囲（少しゆとりをつける。本は、革の外に出ている金具まで）。画面の外や、上のバーには、かからない。
 *  低い画面では、本の上に浮いている下のバーにも、かからないところまで */
function lit(target: Element): Rect {
  const box = target.getBoundingClientRect()
  const whole = target.classList.contains('pt-cover')
  const room = 8 + (whole ? parseFloat(getComputedStyle(target).getPropertyValue('--pt-out')) || 0 : 0)
  const header = document.querySelector('.app-header')?.getBoundingClientRect().bottom ?? 0
  const left = Math.max(2, box.left - room)
  const right = Math.min(window.innerWidth - 2, box.right + room)
  let top = whole ? Math.max(header + 3, box.top - room) : box.top - room
  let bottom = box.bottom + room
  const bar = low() && document.querySelector('.br-bar')?.getBoundingClientRect()
  if (bar && target.closest('.br-bar')) {
    top = Math.max(top, bar.top)
    bottom = Math.min(bottom, bar.bottom)
  } else if (bar) {
    top = Math.max(top, header + 6)
    bottom = Math.min(bottom, bar.top - 6)
  }
  return { left: Math.round(left), top: Math.round(top), width: Math.round(right - left), height: Math.round(bottom - top) }
}

/** セリフを出すところ：照らす場所が下のほうなら上に。低い画面では、照らす場所の反対がわの横に */
function placeFor({ left, top, width, height }: Rect): Placement {
  if (low() && width < window.innerWidth * 0.6) return left + width / 2 < window.innerWidth / 2 ? 'right' : 'left'
  return height < window.innerHeight * 0.5 && top + height / 2 > window.innerHeight * 0.55 ? 'top' : 'bottom'
}

type Props = {
  reduced: boolean
  /** シーン一覧から見返しているとき。案内を終えても中級・上級は解放しないので、解放の話はしない */
  preview?: boolean
  /** ひらいているページのテーマ（目次では、ない） */
  selectedId?: string
  /** 目次から選んだページまで、本がめくれているところ（案内をかくして、見てもらう） */
  leafing: boolean
  onSound: (kind: 'tap' | 'paper' | 'type') => void
  onFinish: (where: 'home' | 'stay') => void
}

export default function ArchiveTutorial({ reduced, preview = false, selectedId, leafing, onSound, onFinish }: Props) {
  const echoText = useEchoText()
  // この案内を終えると、中級・上級が解放される（まだ解放されておらず、見返しでもないとき）
  const [announceUnlock] = useState(() => !preview && !stagesUnlocked())
  // 案内は短く：目次 → ページを選ぶ → めくりかたと段階 → 日々の問いかけ → おしまい（2026年12月に半分ほどへ短くした）
  const [steps] = useState<Step[]>(() => [
    {
      id: 'intro',
      // まだ一枚もないときは、本ではなく一覧がひらいている
      target: () => opened('contents')() ?? seen('.collection-list-panel, .collection-empty')(),
      lines: () => ['ここが「学びの書」。君が学んだページが並んでいるよ。', '動画で学ぶたびに、一枚ずつ増えていくんだ。'],
    },
    {
      id: 'select',
      target: seen('.book-reader .is-contents .bp-entry'),
      action: 'select-page',
      hint: '光っている行を押してみよう',
      lines: () => ['一枚、選んでみて。'],
    },
    {
      id: 'stages',
      target: opened('stage'),
      lines: () => [
        window.matchMedia('(pointer: coarse)').matches ? 'ページは、指ですべらせると、めくれるよ。' : 'ページは、端を押すと、めくれるよ。',
        'クイズに答えるたびに、初級・中級・上級と書き足されていくよ。',
        ...(announceUnlock ? ['中級と上級には、いまは鍵がかかっているんだ。この案内を終えると、獲得できるようになるよ。'] : []),
      ],
    },
    {
      id: 'daily',
      target: seen('.book-reader .br-tool.is-daily, .collection-daily-link'),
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
  ])

  const [index, setIndex] = useState(0)
  const [lineIndex, setLineIndex] = useState(0)
  const [lines, setLines] = useState<string[]>([])
  const [typed, setTyped] = useState(0)
  const [rect, setRect] = useState<Rect | null>(null)
  const [placement, setPlacement] = useState<Placement>('bottom')
  const [dialogHeight, setDialogHeight] = useState(180)
  const [nudge, setNudge] = useState(false)
  const targetRef = useRef<Element | null>(null)
  const dialogRef = useRef<HTMLElement>(null)
  const step = steps[index]
  // 目次から選んだあと、そのページに落ち着くまでは、案内を引っこめて、本がめくれるのを見てもらう
  const chosen = step.action === 'select-page' && Boolean(selectedId)
  const away = leafing || chosen
  const text = echoText(lines[lineIndex] ?? '')
  // 動きを減らす設定では、はじめから全文を出す
  const shown = reduced ? text.length : Math.min(typed, text.length)
  const typing = shown < text.length

  const goTo = useCallback((next: (index: number) => number) => {
    setLines([])
    setIndex((value) => Math.min(next(value), steps.length - 1))
  }, [steps])

  // 場面が変わったら、画面を整えてから案内する場所を探し、見える位置までスクロールする。
  useEffect(() => {
    const current = steps[index]
    targetRef.current = null
    const timer = window.setTimeout(() => {
      const target = current.target?.() ?? null
      if (current.target && !target) {
        // この画面にない場所（ページがまだ一枚もない など）は、案内を飛ばす
        goTo((value) => value + 1)
        return
      }
      targetRef.current = target
      // 照らす場所のない場面（おしまい）は、全体を暗くして、セリフを下に出す
      if (!target) { setRect(null); setPlacement('bottom') }
      setLines(current.lines())
      setLineIndex(0)
      setTyped(0)
      // 本の中の場所は、いつも見えている（本を動かさない）
      if (target && !target.closest('.book-reader')) {
        const tall = target.getBoundingClientRect().height > window.innerHeight * 0.5
        target.scrollIntoView({ block: tall ? 'start' : 'center', behavior: reduced ? 'auto' : 'smooth' })
      }
    }, 60)
    return () => window.clearTimeout(timer)
  }, [index, steps, reduced, goTo])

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
        const next = lit(target)
        setRect((prev) => prev && prev.left === next.left && prev.top === next.top && prev.width === next.width && prev.height === next.height ? prev : next)
        setPlacement(placeFor(next))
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
    if (!text || reduced) return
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

  const advance = () => {
    if (!lines.length) return
    if (typing) { setTyped(text.length); return }
    if (lineIndex < lines.length - 1) { setTyped(0); setLineIndex((value) => value + 1); onSound('tap'); return }
    if (step.action || step.final) return
    onSound('tap')
    goTo((value) => value + 1)
  }

  // 選んだページに落ち着いたら、少し間をおいて次の案内へ
  useEffect(() => {
    if (!chosen || leafing) return
    const timer = window.setTimeout(() => {
      setRect(null)
      goTo((value) => value + 1)
    }, reduced ? 120 : 520)
    return () => window.clearTimeout(timer)
  }, [chosen, leafing, goTo, reduced])

  // 案内に関係のない場所を押したとき：押す場所のある場面では、その場所を示し、ほかの場面では次のセリフへ
  const pressElsewhere = () => {
    if (away) return
    if (step.action) { setNudge(true); window.setTimeout(() => setNudge(false), 600); return }
    advance()
  }
  const pressRef = useRef(pressElsewhere)
  useEffect(() => { pressRef.current = pressElsewhere })

  // キーボードでも、案内の中のボタンと、押してほしいページのほかは動かないようにする（途中で切れないように）
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' && event.key !== ' ') return
      const target = event.target instanceof Element ? event.target : null
      const control = target?.closest('button, a, input, select, textarea, [role="button"]')
      if (control && (dialogRef.current?.contains(control) || (step.action && targetRef.current?.contains(control)))) return
      event.preventDefault()
      event.stopPropagation()
      pressRef.current()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [step])

  const skip = () => { onSound('tap'); goTo(() => steps.length - 1) }

  // 照らすのは、セリフに隠れないところまで
  const viewportHeight = typeof window === 'undefined' ? 800 : window.innerHeight
  const spot = rect ? (() => {
    const minTop = placement === 'top' ? dialogHeight + 24 : 8
    const maxBottom = placement === 'bottom' ? viewportHeight - dialogHeight - 24 : viewportHeight - 8
    const top = Math.max(rect.top, minTop)
    const bottom = Math.min(rect.top + rect.height, maxBottom)
    return { left: rect.left, top, width: rect.width, height: Math.max(bottom - top, 0) }
  })() : null
  const ready = lines.length > 0
  const hole = step.action && ready && spot
    ? `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${spot.left}px ${spot.top}px, ${spot.left + spot.width}px ${spot.top}px, ${spot.left + spot.width}px ${spot.top + spot.height}px, ${spot.left}px ${spot.top + spot.height}px, ${spot.left}px ${spot.top}px)`
    : undefined
  const lastLine = lineIndex === lines.length - 1

  return (
    <div className={`archive-tutorial ${reduced ? 'is-reduced' : ''} ${ready && !spot ? 'is-dimmed' : ''} ${away ? 'is-away' : ''}`} data-sfx="none" role="dialog" aria-modal="true" aria-label="学びの書の案内">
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
          <span aria-hidden="true"><Phrases text={text} shown={shown} rest="archive-tutorial-rest" /></span>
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
