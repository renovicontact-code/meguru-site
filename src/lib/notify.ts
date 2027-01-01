// 通知（Web Push）をこの端末でオン・オフする。
// ・通知の受け取りは public/sw.js（Service Worker）、送り先の保存と朝夜の送信は worker/notify.js。
// ・iPhone / iPad では、ホーム画面に追加したアイコンから開いたときだけ通知を受け取れる（Apple の仕様）。
// ・エコーの名前や生命力はサーバーへ送らず、この端末の IndexedDB にだけ置き、通知の文面は端末で作る。
import { openedFromIcon } from './home-screen'
import { siteUrl } from './site-root'

export type NotifySupport = 'supported' | 'ios-needs-home-screen' | 'unsupported'
export type NotifyStatus = 'on' | 'off' | 'blocked' | 'ios-needs-home-screen' | 'unsupported'

const PROMPT_KEY = 'meguru-notify-prompt-v1'
const DB_NAME = 'meguru-notify'
const STORE = 'kv'
const DAY = 24 * 60 * 60 * 1000
// 「今はしない」を選んだ人には、3日ほどあけて、あと2回までお願いする
const PROMPT_RETRY_DAYS = 3
const PROMPT_MAX_ASKS = 3

// 通知の準備（Service Worker の登録・購読）が返ってこないブラウザもあるので、待つのはここまで
const SETUP_TIMEOUT_MS = 20 * 1000

function withTimeout<T>(promise: Promise<T>, ms = SETUP_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('timeout')), ms)
    promise.then(
      (value) => { window.clearTimeout(timer); resolve(value) },
      (error) => { window.clearTimeout(timer); reject(error) },
    )
  })
}

type PromptState = { answer: 'accepted' | 'declined' | 'ios-guided'; at: number; asks: number }

export function notifySupport(): NotifySupport {
  if (typeof window === 'undefined') return 'unsupported'
  if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) return 'supported'
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  // iOS 16.3 までは、ホーム画面に追加しても受け取れない。できないことは、すすめない
  const old = openedFromIcon() || Number(/Version\/(\d+\.\d+)/.exec(navigator.userAgent)?.[1]) < 16.4
  return ios && !old ? 'ios-needs-home-screen' : 'unsupported'
}

function readPrompt(): PromptState | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(PROMPT_KEY) || 'null')
    return parsed && typeof parsed.at === 'number' ? parsed as PromptState : null
  } catch {
    return null
  }
}

export function rememberPromptAnswer(answer: PromptState['answer']) {
  const previous = readPrompt()
  try {
    localStorage.setItem(PROMPT_KEY, JSON.stringify({ answer, at: Date.now(), asks: (previous?.asks ?? 0) + 1 }))
  } catch { /* 保存できなくても、通知の設定そのものは続ける */ }
}

/** 通知を止めている人への案内。ホーム画面のアイコンからひらいているときは、スマートフォンの設定の中で変える */
export const unblockHint = () => (openedFromIcon()
  ? '通知が止められています。スマートフォンの「設定」→「通知」→「めぐる」で、オンにしてください'
  : 'ブラウザで通知がブロックされています。ブラウザの設定で、このサイトの通知を「許可」にしてください')

/** 開いたときの知らせなおし（refreshNotificationSubscription）が終わるまで */
let refreshed: Promise<void> = Promise.resolve()

// はじめてサイトを開いたとき（と、「今はしない」から少し日がたったとき）に、通知をお願いするかどうか
export async function shouldAskForNotifications(): Promise<boolean> {
  const support = notifySupport()
  if (support === 'unsupported') return false
  const prompt = readPrompt()
  if (support === 'ios-needs-home-screen') return !prompt
  if (Notification.permission === 'denied') return false
  await refreshed
  if (Notification.permission === 'granted' && await currentSubscription()) return false
  // オンにしていたのに、いまは届かない（Android では、ホーム画面に追加すると、許可や送り先が消えることがある）人には、もう一度お願いする
  const due = !prompt || prompt.answer === 'accepted' || (prompt.asks < PROMPT_MAX_ASKS && Date.now() - prompt.at > PROMPT_RETRY_DAYS * DAY)
  if (!due) return false
  // 通知の窓口がまだ用意されていない公開先（本番の切り替え前など）では、お願いを出さない
  try {
    const response = await fetch(siteUrl('api/push/key'), { cache: 'no-store' })
    return response.ok
  } catch {
    return false
  }
}

async function registration() {
  const existing = await navigator.serviceWorker.getRegistration(siteUrl(''))
  if (existing) return existing
  await navigator.serviceWorker.register(siteUrl('sw.js'), { scope: siteUrl('') })
  return navigator.serviceWorker.ready
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (notifySupport() !== 'supported') return null
  try {
    const existing = await navigator.serviceWorker.getRegistration(siteUrl(''))
    return existing ? await existing.pushManager.getSubscription() : null
  } catch {
    return null
  }
}

function keyBytes(base64url: string) {
  const padded = base64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (base64url.length % 4)) % 4)
  const text = atob(padded)
  const bytes = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i)
  return bytes
}

function sameKey(a: ArrayBuffer | null | undefined, b: Uint8Array) {
  if (!a) return false
  const view = new Uint8Array(a)
  return view.length === b.length && view.every((value, index) => value === b[index])
}

async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(siteUrl(`api/push/${path}`), body === undefined
    ? { cache: 'no-store' }
    : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await response.json().catch(() => ({ ok: false, error: `http-${response.status}` }))
  if (!response.ok) throw Object.assign(new Error(data.error || `http-${response.status}`), { status: response.status, data })
  return data as T
}

export async function notifyStatus(): Promise<NotifyStatus> {
  const support = notifySupport()
  if (support !== 'supported') return support
  if (Notification.permission === 'denied') return 'blocked'
  if (Notification.permission !== 'granted') return 'off'
  return await currentSubscription() ? 'on' : 'off'
}

export type EnableResult = { status: NotifyStatus; error?: string }

// 「通知をオンにする」：ボタンを押した直後に呼ぶ（Safari は、押した操作の中でないと許可を求められない）
export async function enableNotifications(): Promise<EnableResult> {
  const support = notifySupport()
  if (support !== 'supported') return { status: support }
  const permission = await Notification.requestPermission()
  if (permission === 'denied') return { status: 'blocked' }
  if (permission !== 'granted') return { status: 'off' }
  try {
    const reg = await withTimeout(registration())
    const { publicKey } = await withTimeout(api<{ publicKey: string }>('key'))
    const serverKey = keyBytes(publicKey)
    let subscription = await reg.pushManager.getSubscription()
    // サーバーの鍵が変わっていたら、購読しなおす
    if (subscription && !sameKey(subscription.options.applicationServerKey, serverKey)) {
      await subscription.unsubscribe().catch(() => undefined)
      subscription = null
    }
    subscription ??= await withTimeout(reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: serverKey }))
    await withTimeout(api('subscribe', { subscription: subscription.toJSON() }))
    return { status: 'on' }
  } catch (error) {
    return { status: 'off', error: error instanceof Error ? error.message : 'unknown' }
  }
}

export async function disableNotifications(): Promise<NotifyStatus> {
  const subscription = await currentSubscription()
  if (subscription) {
    await api('unsubscribe', { endpoint: subscription.endpoint }).catch(() => undefined)
    await subscription.unsubscribe().catch(() => undefined)
  }
  return notifyStatus()
}

// 通知のテスト：サーバーから、この端末にだけいますぐ送る（届けば朝夜の通知も届く）
export async function sendTestNotification(): Promise<'sent' | 'too-soon' | 'failed'> {
  const subscription = await currentSubscription()
  if (!subscription) return 'failed'
  try {
    await api('test', { endpoint: subscription.endpoint })
    return 'sent'
  } catch (error) {
    return (error as { status?: number }).status === 429 ? 'too-soon' : 'failed'
  }
}

async function refresh() {
  if (notifySupport() !== 'supported' || Notification.permission !== 'granted') return
  try {
    const subscription = await currentSubscription()
    // 許可は残っていて、送り先だけが消えた：オンにしていた人のものだけを、作りなおす
    if (!subscription && readPrompt()?.answer !== 'accepted') return
    const { publicKey } = await api<{ publicKey: string }>('key')
    if (!subscription || !sameKey(subscription.options.applicationServerKey, keyBytes(publicKey))) {
      await enableNotifications()
      return
    }
    await api('subscribe', { subscription: subscription.toJSON() })
  } catch { /* 通信できないときは、次に開いたときに知らせなおす */ }
}

// サイトを開くたびに、この端末の送り先をサーバーに知らせなおす（サーバー側で消えていても戻る）
export function refreshNotificationSubscription() {
  refreshed = refresh()
}

export type EchoNotifyState = {
  mode: 'echo' | 'egg' | 'dragon' | 'none'
  name: string
  vitality: number
  lastLearningAt: string
  appliedDecayHours: number
  dragonVitality: number
  avatar: string
}

// 通知の文面を端末で作るため、エコーの様子を Service Worker から読める場所（IndexedDB）に置く
export function saveEchoNotifyState(state: EchoNotifyState) {
  if (typeof indexedDB === 'undefined') return
  try {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => {
      const db = request.result
      try {
        const tx = db.transaction(STORE, 'readwrite')
        tx.objectStore(STORE).put(state, 'echo')
        tx.oncomplete = () => db.close()
        tx.onerror = () => db.close()
      } catch {
        db.close()
      }
    }
  } catch { /* IndexedDB が使えない環境では、通知は一般的な文面になる */ }
}
