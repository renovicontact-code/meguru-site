import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, RefObject, SyntheticEvent } from 'react'
import { COMPANION_SHOWN_EVENT } from './dragonLayout'
import './CompanionPicture.css'

// すみかの相棒の絵。いつもの絵・表情・ひとりの時間の絵を、1 枚ずつ別の <img> にして重ねておき、見せる 1 枚だけを表に出す。
// 1 枚の <img> の src を差し替える作りだと、Safari では、サーバーの返事を待つあいだや、絵をほどいているあいだ、相棒が消えて見えることがある。
//   ・要る絵は、先に後ろで描いておき、要るときに、その場で入れかえる
//   ・まだ届いていない絵は、読みおわって、すぐ描ける形になってから表に出す。それまでは、いまの絵を見せつづける
//   ・入れかえるときに変えるのは、透け方だけ。置き方や大きさまで変えると、Safari が層を作りなおし、そのあいだ消えて見える
//   ・表情やひとりの時間の絵が読めないときは、いつもの絵。いつもの絵が読めないときは、代わりの絵（fallbackSrc）
//   ・読めなかった絵は、少しずつ間をあけて読みなおし、読めたらそちらに替える

export type CompanionLook = {
  src: string
  alt: string
  className: string
  /** いつもの絵では、なし */
  kind?: 'face' | 'off-time'
  face?: string
  style?: CSSProperties
}

type CompanionPictureProps = {
  /** いま見せたい姿 */
  look: CompanionLook
  /** いつもの姿。ほかの絵を見せているあいだも、後ろに置いておく */
  usual: CompanionLook
  /** ふれたとき・姿が変わるときに要る絵。先に読んでおく */
  spares: string[]
  fallbackSrc?: string
  /** 表に出ている絵 */
  imageRef: RefObject<HTMLImageElement | null>
  size?: { width: number; height: number }
  vitality?: number
  vitalityState?: string
  /** 絵が表に出て、描かれたとき */
  onShown?: (look: CompanionLook) => void
  /** 何度読みなおしても、だめだったとき */
  onMissing?: (look: CompanionLook) => void
}

/** 読めなかった絵を、もう一度読むまでの間（ミリ秒） */
const AGAIN = [700, 2500, 8000, 30000]
/** 描ける形になるのを待つ長さ。こえたら、そのまま出す（decoding="sync" なので、出した瞬間に描かれる） */
const UNPACK = 120

const drawable = (image: HTMLImageElement) => image.complete && image.naturalWidth > 0

export default function CompanionPicture({ look, usual, spares, fallbackSrc, imageRef, size, vitality, vitalityState, onShown, onMissing }: CompanionPictureProps) {
  // 表に出ている姿（見せたい姿の用意ができるまでは、前の姿のまま）
  const [front, setFront] = useState(look)
  const [troubled, setTroubled] = useState<string[]>([])
  // 後ろで描きおわっている絵。要るときに、その場で表に出せる
  const [painted, setPainted] = useState<string[]>([])
  const images = useRef(new Map<string, HTMLImageElement>())
  const turns = useRef(new Map<string, number>())
  const timers = useRef<number[]>([])

  const fallback = fallbackSrc && fallbackSrc !== usual.src ? { ...usual, src: fallbackSrc } : null
  const target = [look, usual, ...(fallback ? [fallback] : [])].find(({ src }) => !troubled.includes(src)) ?? look
  if (target.src !== front.src) {
    if (painted.includes(target.src)) setFront(target)
  } else if (target !== front && (target === look || target === usual)) {
    // 表に出たあとで、大きさなどが決まることがある。次の絵を待つあいだも、決まったままの姿で見せられるように、覚えておく
    setFront(target)
  }

  // 重ねる順番。並べかえると、Safari が絵を描きなおすので、いまある絵は動かさず、新しい絵を後ろに足す
  const needed = [...new Set([look.src, usual.src, front.src, target.src, ...spares])]
  const [order, setOrder] = useState(needed)
  const layers = [...order.filter((src) => needed.includes(src)), ...needed.filter((src) => !order.includes(src))]
  if (layers.length !== order.length || layers.some((src, index) => src !== order[index])) {
    setOrder(layers)
    setPainted(painted.filter((src) => layers.includes(src)))
  }

  const latest = useRef({ look, front, target, onShown, onMissing })
  useLayoutEffect(() => { latest.current = { look, front, target, onShown, onMissing } })

  useImperativeHandle<HTMLImageElement | null, HTMLImageElement | null>(imageRef, () => images.current.get(front.src) ?? null, [front.src])

  // 見せたい絵がまだのとき：読みおわって、描ける形になりしだい、入れかえる
  useLayoutEffect(() => {
    const image = target.src === front.src ? null : images.current.get(target.src)
    if (!image) return
    let live = true
    let timer = 0
    const show = () => {
      if (!live) return
      live = false
      window.clearTimeout(timer)
      setFront(latest.current.target)
    }
    const unpack = () => {
      timer = window.setTimeout(show, UNPACK)
      image.decode().then(show, () => undefined)
    }
    if (drawable(image)) unpack()
    else image.addEventListener('load', unpack, { once: true })
    return () => {
      live = false
      window.clearTimeout(timer)
      image.removeEventListener('load', unpack)
    }
  }, [target.src, front.src])

  // 表に出た（はじめの 1 枚は、読みおわった）ことを知らせる
  useEffect(() => {
    const image = images.current.get(front.src)
    if (!image) return
    const tell = () => {
      const { front: now, onShown: report } = latest.current
      report?.(now)
      window.dispatchEvent(new Event(COMPANION_SHOWN_EVENT))
    }
    if (drawable(image)) {
      tell()
      return
    }
    image.addEventListener('load', tell, { once: true })
    return () => image.removeEventListener('load', tell)
  }, [front.src])

  useEffect(() => {
    const waiting = timers.current
    return () => waiting.forEach((timer) => window.clearTimeout(timer))
  }, [])

  const loaded = (src: string) => (event: SyntheticEvent<HTMLImageElement>) => {
    const image = event.currentTarget
    delete image.dataset.broken
    turns.current.delete(src)
    setTroubled((all) => (all.includes(src) ? all.filter((item) => item !== src) : all))
    // 描ける形になってから 2 コマで、後ろに描きおわる
    const done = () => { if (images.current.get(src) === image) setPainted((all) => (all.includes(src) ? all : [...all, src])) }
    void image.decode().catch(() => undefined).then(() => window.requestAnimationFrame(() => window.requestAnimationFrame(done)))
  }
  const failed = (src: string) => (event: SyntheticEvent<HTMLImageElement>) => {
    const image = event.currentTarget
    image.dataset.broken = ''
    setTroubled((all) => (all.includes(src) ? all : [...all, src]))
    const turn = turns.current.get(src) ?? 0
    turns.current.set(src, turn + 1)
    if (turn < AGAIN.length) {
      timers.current.push(window.setTimeout(() => { if (image.isConnected) image.src = src }, AGAIN[turn]))
      return
    }
    const { look: now, onMissing: report } = latest.current
    if (now.src === src) report?.(now)
  }

  return (
    <>
      {layers.map((src) => {
        const shown = src === front.src
        const item = src === look.src ? look : src === usual.src ? usual : shown ? front : null
        return (
          <img
            key={src}
            ref={(node) => { if (node) images.current.set(src, node); else images.current.delete(src) }}
            className={`${(item ?? usual).className}${shown ? '' : ' is-behind'}`}
            alt={shown && item ? item.alt : ''}
            style={item?.style}
            width={size?.width}
            height={size?.height}
            data-vitality={shown ? vitality : undefined}
            data-vitality-state={shown ? vitalityState : undefined}
            data-face={item?.kind === 'face' ? item.face : undefined}
            data-off-time={item?.kind === 'off-time' ? '' : undefined}
            data-coming={src === target.src && !shown ? '' : undefined}
            draggable="false"
            loading="eager"
            decoding="sync"
            fetchPriority={src === look.src || src === usual.src ? 'high' : 'low'}
            onLoad={loaded(src)}
            onError={failed(src)}
            src={src}
          />
        )
      })}
    </>
  )
}
