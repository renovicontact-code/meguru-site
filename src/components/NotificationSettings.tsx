import { useEffect, useState } from 'react'
import { Bell, BellOff, Play, Send } from 'lucide-react'
import { useEchoText } from '../lib/echo-name'
import type { Phone } from '../lib/home-screen'
import type { NotifyStatus } from '../lib/notify'
import { disableNotifications, enableNotifications, notifyStatus, rememberPromptAnswer, sendTestNotification, unblockHint } from '../lib/notify'
import './NotificationPrompt.css'

const STATUS_TEXT: Record<Exclude<NotifyStatus, 'blocked'>, string> = {
  on: '朝 8:00 と夜 21:00 に、エコーからひとことが届きます',
  off: 'オンにすると、朝と夜にエコーからひとことが届きます',
  'ios-needs-home-screen': 'iPhone・iPad では、「めぐる」をホーム画面に追加して、そこからひらくと、オンにできます',
  unsupported: 'このブラウザでは通知を受け取れません',
}

// 設定画面の「通知」の行。オン・オフと、この端末へのテスト通知。
export default function NotificationSettings({ onOpenHomeGuide }: { onOpenHomeGuide: (phone: Phone, button: HTMLElement) => void }) {
  const echoText = useEchoText()
  const [status, setStatus] = useState<NotifyStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    let alive = true
    notifyStatus().then((value) => { if (alive) setStatus(value) })
    return () => { alive = false }
  }, [])

  const toggle = async () => {
    if (!status || busy) return
    setBusy(true)
    setMessage('')
    if (status === 'on') {
      setStatus(await disableNotifications())
      rememberPromptAnswer('declined')
    } else {
      const result = await enableNotifications()
      setStatus(result.status)
      if (result.status === 'on') rememberPromptAnswer('accepted')
      else if (result.error) setMessage('通知の準備ができませんでした。通信の状態を確かめて、もう一度お試しください。')
    }
    setBusy(false)
  }

  const test = async () => {
    setBusy(true)
    const result = await sendTestNotification()
    setMessage(result === 'sent' ? 'テスト通知を送りました。数秒で届きます。' : result === 'too-soon' ? '少し時間をあけてから、もう一度お試しください。' : 'テスト通知を送れませんでした。')
    setBusy(false)
  }

  const switchable = status === 'on' || status === 'off'
  return (
    <div className={`settings-preference-row notify-settings-row${switchable ? '' : ' is-wide'}`}>
      <div className="settings-preference-icon" aria-hidden="true">{status === 'on' ? <Bell size={20} /> : <BellOff size={20} />}</div>
      <div className="settings-preference-copy">
        <strong>通知</strong>
        <span>{!status ? '確認しています…' : status === 'blocked' ? unblockHint() : echoText(STATUS_TEXT[status])}</span>
        {status === 'on' && (
          <button type="button" className="notify-settings-test" onClick={test} disabled={busy}><Send size={14} aria-hidden="true" />テスト通知を送る</button>
        )}
        {status === 'ios-needs-home-screen' && (
          <button type="button" className="notify-settings-test is-guide" onClick={(event) => onOpenHomeGuide('iphone', event.currentTarget)}><Play size={15} aria-hidden="true" />やり方を動画で見る</button>
        )}
        {message && <span className="notify-settings-message" role="status">{message}</span>}
      </div>
      {switchable && <span className="settings-state">{status === 'on' ? 'オン' : 'オフ'}</span>}
      {switchable && (
        <button
          type="button"
          className="setting-switch"
          role="switch"
          aria-checked={status === 'on'}
          aria-label="通知"
          disabled={busy}
          onClick={toggle}
        ><span /></button>
      )}
    </div>
  )
}
