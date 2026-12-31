import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, RefObject, SyntheticEvent } from 'react'
import { COMPANION_SHOWN_EVENT } from './dragonLayout'
import './CompanionPicture.css'

// すみかの相棒の絵。いつもの絵・表情・ひとりの時間の絵を、1 枚ずつ別の <img> にして重ねておき、見せる 1 枚だけを表に出す。
// 1 枚の <img> の src を差し替える作りだと、Safari では、サーバーの返事を待つあいだや、絵をほどいているあいだ、相棒が消えて見えることがある。
//   ・次の絵は、読みおわって、すぐ描ける形になってから表に出す。それまでは、いまの絵を見せつづける
//   ・前の絵は、次の絵が画面に出たあとで下げる。同時に入れかえると、Safari では 1 コマ、どちらの絵もない画面になる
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

/** 次の絵が画面に出てから、前の絵を下げるまでの長さ（2 コマ待ってから、さらに） */
const OVERLAP = 60

const drawable = (image: HTMLImageElement) => image.complete && image.naturalWidth > 0

export default function CompanionPicture({ look, usual, spares, fallbackSrc, imageRef, size, vitality, vitalityState, onShown, onMissing }: CompanionPictureProps) {
  // 表に出ている姿（見せたい姿の用意ができるまでは、前の姿のまま）
  const [front, setFront] = useState(look)
  // 入れかわったばかりの、前の姿。次の絵が画面に出るまで、消さずに残しておく
  const [under, setUnder] = useState<CompanionLook | null>(null)
  const [troubled, setTroubled] = useState<string[]>([])
  const images = useRef(new Map<string, HTMLImageElement>())
  const turns = useRef(new Map<string, number>())
  const timers = useRef<number[]>([])

  const fallback = fallbackSrc && fallbackSrc !== usual.src ? { ...usual, src: fallbackSrc } : null
  const target = [look, usual, ...(fallback ? [fallback] : [])].find(({ src }) => !troubled.includes(src)) ?? look

  // 重ねる順番。並べかえると、Safari が絵を描きなおすので、いまある絵は動かさず、新しい絵を後ろに足す
  const needed = [...new Set([look.src, usual.src, front.src, ...(under ? [under.src] : []), target.src, ...spares])]
  const [order, setOrder] = useState(needed)
  const layers = [...order.filter((src) => needed.includes(src)), ...needed.filter((src) => !order.includes(src))]
  if (layers.length !== order.length || layers.some((src, index) => src !== order[index])) setOrder(layers)

  const latest = useRef({ look, front, target, onShown, onMissing })
  useLayoutEffect(() => { latest.current = { look, front, target, onShown, onMissing } })

  useImperativeHandle<HTMLImageElement | null, HTMLImageElement | null>(imageRef, () => images.current.get(front.src) ?? null, [front.src])

  // 見せたい絵の用意ができたら、入れかえる
  useLayoutEffect(() => {
    const image = target.src === front.src ? null : images.current.get(target.src)
    if (!image) return
    let live = true
    let timer = 0
    const show = () => {
      if (!live) return
      live = false
      window.clearTimeout(timer)
      setUnder(latest.current.front)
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

  // 前の絵を下げる
  useEffect(() => {
    if (!under) return
    let timer = 0
    let frame = window.requestAnimationFrame(() => {
      frame = window.requestAnimationFrame(() => { timer = window.setTimeout(() => setUnder(null), OVERLAP) })
    })
    // 画面を見ていないあいだは、コマが進まない
    const late = window.setTimeout(() => setUnder(null), 1500)
    return () => {
      window.cancelAnimationFrame(frame)
      window.clearTimeout(timer)
      window.clearTimeout(late)
    }
  }, [under])

  // 表に出た（はじめの 1 枚は、読みおわった）ことを知らせる
  useEffect(() => {
    const image = images.current.get(front.src)
    if (!image) return
    const tell = () => {
      const { look: now, onShown: report } = latest.current
      report?.(now.src === front.src ? now : front)
      window.dispatchEvent(new Event(COMPANION_SHOWN_EVENT))
    }
    if (drawable(image)) {
      tell()
      return
    }
    image.addEventListener('load', tell, { once: true })
    return () => image.removeEventListener('load', tell)
  }, [front])

  useEffect(() => {
    const waiting = timers.current
    return () => waiting.forEach((timer) => window.clearTimeout(timer))
  }, [])

  const loaded = (src: string) => (event: SyntheticEvent<HTMLImageElement>) => {
    delete event.currentTarget.dataset.broken
    turns.current.delete(src)
    setTroubled((all) => (all.includes(src) ? all.filter((item) => item !== src) : all))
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
        const item = src === look.src ? look : shown ? front : src === under?.src ? under : src === usual.src ? usual : null
        return (
          <img
            key={src}
            ref={(node) => { if (node) images.current.set(src, node); else images.current.delete(src) }}
            className={`${(item ?? usual).className}${shown ? '' : src === under?.src ? ' is-behind is-under' : ' is-behind'}`}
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
