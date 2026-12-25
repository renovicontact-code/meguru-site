// どの画面からも開けるチャット（右下のボタン・public/meguru/floating-chat.js）の小窓の中身。
// トップページと同じアプリを ?embed=chat で開き、チャットルーム（SalonLearning）だけを出す。
// - 小窓の外（ボタンのある画面）とは postMessage でやりとりする（同じサイトの画面とだけ）。
//   外へ：ready（開ける）・close（閉じてほしい。slid: true なら、もう右へ抜け終わっている）・
//         full（全画面にしてほしい／元に戻してほしい。full: true/false）・slide（右へスライド中か。on: true/false）。
//   内へ：show（開いた。room があればそのルームへ）・hide（閉じた）・layout（パソコンで全画面にできるか canFull と、いま全画面か full）。
// - スマホでは、ルーム一覧で右へスライドするとチャットごと閉じる（ルームの中で右へスライドすると、まず一覧へ戻る）。
// - 音の設定・動きの設定・自分の名前とアイコンは、トップページと同じ保存を読む。名前とアイコンの設定は、すみかの設定で変える。
import { useCallback, useEffect, useRef, useState } from 'react'
import SalonLearning from './SalonLearning'
import { loadSalonProfile, SALON_PROFILE_STORAGE_KEY } from '../lib/salon-profile'
import type { SalonProfile } from '../lib/salon-profile'
import { readSalonChatSummary, SALON_ROOMS, writeSalonChatSummary } from '../lib/salon-chat'
import type { SalonRoomId } from '../lib/salon-chat'
import { siteUrl } from '../lib/site-root'
import { playSalonRoomSound } from '../lib/sound'
import { useSwipeClose } from '../hooks/use-swipe-close'

const SETTINGS_KEY = 'meguru-echo-prototype-v1'

function readSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') as { soundOn?: unknown; motionPreference?: unknown } | null
    return { soundOn: saved?.soundOn !== false, reduced: saved?.motionPreference === 'reduced' }
  } catch {
    return { soundOn: true, reduced: false }
  }
}

const isRoom = (value: unknown): value is SalonRoomId => typeof value === 'string' && SALON_ROOMS.some((room) => room.id === value)

function post(type: string, extra: Record<string, unknown> = {}) {
  if (window.parent === window) return
  try {
    window.parent.postMessage({ ...extra, type: `meguru-chat:${type}` }, window.location.origin)
  } catch {
    // 外の画面がないときは何もしない
  }
}

// 右スライドで閉じられるのは、ルーム一覧が出ているとき。ルームから一覧へ抜けている途中（すぐ続けてスライドしたとき）も数える
function roomListShown(root: HTMLElement | null) {
  const shell = root?.querySelector<HTMLElement>('.discord-salon-shell')
  if (!shell) return false
  return shell.dataset.mobileView === 'rooms' || Boolean(shell.querySelector('.discord-chat.is-dragging-out'))
}

export default function ChatEmbed() {
  const [settings, setSettings] = useState(readSettings)
  const [profile, setProfile] = useState<SalonProfile>(loadSalonProfile)
  const [echoAvatar] = useState(() => readSalonChatSummary()?.echoAvatar ?? { src: siteUrl('meguru/assets/avatars/echo-dragon-wings.webp'), label: 'エコー' })
  const [requestedRoom, setRequestedRoom] = useState<{ id: SalonRoomId; nonce: number } | null>(() => {
    const room = new URLSearchParams(window.location.search).get('room')
    return isRoom(room) ? { id: room, nonce: 1 } : null
  })
  // 外の画面の広さ（パソコンなら全画面にできる）と、いま全画面か
  // （最初の表示から合わせるため、同じサイトの外の画面の幅と、覚えている大きさを先に読む。あとで外から layout が届く）
  const [layout, setLayout] = useState(() => {
    try {
      const canFull = window.parent !== window && !window.parent.matchMedia('(max-width: 640px)').matches
      return { canFull, full: canFull && JSON.parse(localStorage.getItem('meguru-chat-full-v1') || 'false') === true }
    } catch {
      return { canFull: false, full: false }
    }
  })

  useEffect(() => {
    document.documentElement.classList.add('is-chat-embed')
    document.documentElement.classList.toggle('motion-reduced', settings.reduced)
    document.documentElement.classList.toggle('motion-full', !settings.reduced)
  }, [settings.reduced])

  // 読みこみの画面はすぐ閉じ、閉じ終わったら「開ける」と知らせる
  useEffect(() => {
    let sent = false
    const ready = () => { if (!sent) { sent = true; post('ready') } }
    window.addEventListener('meguru:site-loader-hidden', ready, { once: true })
    const loader = (window as unknown as { MeguruSiteLoader?: { done: () => void } }).MeguruSiteLoader
    if (loader) loader.done()
    else ready()
    const fallback = window.setTimeout(ready, 900)
    writeSalonChatSummary()
    return () => { window.removeEventListener('meguru:site-loader-hidden', ready); window.clearTimeout(fallback) }
  }, [])

  const slideRef = useRef<HTMLDivElement>(null)
  const resetSlide = useSwipeClose({
    ref: slideRef,
    enabled: !layout.canFull,
    reduced: settings.reduced,
    canStart: () => roomListShown(slideRef.current),
    onSlide: (on) => {
      document.documentElement.classList.toggle('is-chat-sliding', on)
      post('slide', { on })
    },
    onCommit: () => playSalonRoomSound(settings.soundOn, 'back'),
    onClose: () => post('close', { slid: true }),
  })

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== window.parent) return
      const data = event.data as { type?: unknown; room?: unknown; canFull?: unknown; full?: unknown } | null
      if (!data || typeof data.type !== 'string') return
      if (data.type === 'meguru-chat:layout') {
        const next = { canFull: data.canFull === true, full: data.canFull === true && data.full === true }
        setLayout((current) => current.canFull === next.canFull && current.full === next.full ? current : next)
        document.documentElement.classList.toggle('is-chat-full', next.full)
        return
      }
      if (data.type === 'meguru-chat:hide') {
        resetSlide()
        return
      }
      if (data.type === 'meguru-chat:show') {
        setSettings(readSettings())
        setProfile(loadSalonProfile())
        if (isRoom(data.room)) {
          const room = data.room
          setRequestedRoom((current) => ({ id: room, nonce: (current?.nonce ?? 0) + 1 }))
        }
      }
    }
    // Esc（小窓の中を操作しているとき）：開いているメニューや入力欄がなければ、小窓を閉じる
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (document.querySelector('[role="dialog"], [role="menu"], [data-radix-popper-content-wrapper]')) return
      post('close')
    }
    window.addEventListener('message', onMessage)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('message', onMessage)
      window.removeEventListener('keydown', onKey)
    }
  }, [resetSlide])

  const changeProfile = useCallback((next: SalonProfile) => {
    setProfile(next)
    try { localStorage.setItem(SALON_PROFILE_STORAGE_KEY, JSON.stringify(next)) } catch { /* 保存できないときは、この小窓を閉じるまでの表示 */ }
  }, [])

  return (
    <div className="chat-embed-slide" ref={slideRef}>
      <SalonLearning
        embedded
        requestedRoom={requestedRoom}
        windowControls={layout.canFull ? { full: layout.full, onToggleFull: () => post('full', { full: !layout.full }) } : null}
        reduced={settings.reduced}
        soundOn={settings.soundOn}
        salonProfile={profile}
        echoAvatar={echoAvatar}
        onSalonProfileChange={changeProfile}
        onOpenSettings={() => {}}
        onClose={() => post('close')}
        onComplete={() => {}}
      />
    </div>
  )
}
