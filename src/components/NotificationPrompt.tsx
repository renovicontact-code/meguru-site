import { useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Bell, BellRing, MessagesSquare, MoonStar, Play, SquarePlus, Sun } from 'lucide-react'
import { useEchoText } from '../lib/echo-name'
import type { Phone } from '../lib/home-screen'
import { enableNotifications, notifySupport, rememberPromptAnswer, sendTestNotification, unblockHint } from '../lib/notify'
import './NotificationPrompt.css'

type Phase = 'ask' | 'working' | 'on' | 'blocked' | 'failed'

// はじめてサイトを開いたときに、通知をオンにしてもらうお願い。
// iPhone / iPad の Safari では通知を受け取れないので、ホーム画面に追加する方法（HomeScreenGuide.tsx）へ案内する。
export default function NotificationPrompt({ avatarSrc, onOpenHomeGuide, onClose }: { avatarSrc: string; onOpenHomeGuide: (phone: Phone, button: HTMLElement) => void; onClose: () => void }) {
  const echoText = useEchoText()
  const support = notifySupport()
  const [phase, setPhase] = useState<Phase>('ask')
  const [testNote, setTestNote] = useState('')

  const later = () => {
    rememberPromptAnswer(support === 'ios-needs-home-screen' ? 'ios-guided' : 'declined')
    onClose()
  }

  const turnOn = async () => {
    setPhase('working')
    const result = await enableNotifications()
    if (result.status === 'on') {
      rememberPromptAnswer('accepted')
      setPhase('on')
      const sent = await sendTestNotification()
      setTestNote(sent === 'sent' ? 'ためしに通知を1つ送りました。届いていれば準備完了です。' : '')
      return
    }
    // 許可の小さな窓を、答えずに閉じただけなら、もとのお願いにもどる
    setPhase(result.status === 'blocked' ? 'blocked' : result.error ? 'failed' : 'ask')
  }

  const ios = support === 'ios-needs-home-screen'

  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) (phase === 'on' ? onClose : later)() }}>
      <Dialog.Portal>
        <Dialog.Overlay className="notify-prompt-overlay" />
        <Dialog.Content className={`notify-prompt${phase === 'on' ? '' : ' is-asking'}`} aria-describedby="notify-prompt-lead">
          <div className="notify-prompt-portrait" aria-hidden="true">
            <img src={avatarSrc} alt="" />
            <span className="notify-prompt-bell">{phase === 'on' ? <BellRing size={16} /> : <Bell size={16} />}</span>
          </div>

          {phase === 'on' ? (
            <>
              <Dialog.Title className="notify-prompt-title">通知をオンにしました</Dialog.Title>
              <Dialog.Description id="notify-prompt-lead" className="notify-prompt-lead">{echoText('朝と夜に、エコーからひとことが届きます。')}</Dialog.Description>
              {testNote && <p className="notify-prompt-note">{testNote}</p>}
              <div className="notify-prompt-actions">
                <button type="button" className="notify-prompt-primary" onClick={onClose}>すみかへ戻る</button>
              </div>
            </>
          ) : ios ? (
            <>
              <Dialog.Title className="notify-prompt-title">ホーム画面に追加して、<br />通知をオンに</Dialog.Title>
              <Dialog.Description id="notify-prompt-lead" className="notify-prompt-lead">{echoText('iPhone・iPad では、ホーム画面に追加した「めぐる」から開くと、エコーからの通知を受け取れます。')}</Dialog.Description>
              <ol className="notify-prompt-steps">
                <li><span className="notify-prompt-step-icon"><SquarePlus size={17} /></span><span>「めぐる」を、<strong>ホーム画面に追加</strong>します</span></li>
                <li><span className="notify-prompt-step-icon"><Bell size={17} /></span><span>ホーム画面の<strong>「めぐる」</strong>からひらいて、<strong>「通知をオンにする」</strong>を押します</span></li>
              </ol>
              <div className="notify-prompt-actions">
                <button type="button" className="notify-prompt-primary" onClick={(event) => onOpenHomeGuide('iphone', event.currentTarget)}><Play size={18} aria-hidden="true" />やり方を動画で見る</button>
                <button type="button" className="notify-prompt-later" onClick={later}>閉じる</button>
              </div>
            </>
          ) : (
            <>
              <Dialog.Title className="notify-prompt-title">通知をオンにしてください</Dialog.Title>
              <Dialog.Description id="notify-prompt-lead" className="notify-prompt-lead">{echoText('エコーが、毎日あなたに声をかけます。通知をオンにして、エコーのひとことを受け取ってください。')}</Dialog.Description>
              <ul className="notify-prompt-list">
                <li><Sun size={17} aria-hidden="true" /><span><strong>朝 8:00</strong>{echoText(' に、エコーから「おはよう」のひとこと')}</span></li>
                <li><MoonStar size={17} aria-hidden="true" /><span><strong>夜 21:00</strong> に、今日をふり返るひとこと</span></li>
                <li><MessagesSquare size={17} aria-hidden="true" /><span>チャットルームの新しい投稿や新着動画は、すみかのボタンに印でお知らせします</span></li>
              </ul>
              {phase === 'blocked' && <p className="notify-prompt-alert" role="alert">{unblockHint()}</p>}
              {phase === 'failed' && <p className="notify-prompt-alert" role="alert">通知の準備ができませんでした。通信の状態を確かめて、もう一度お試しください。</p>}
              <div className="notify-prompt-actions">
                <button type="button" className="notify-prompt-primary" onClick={turnOn} disabled={phase === 'working'} aria-busy={phase === 'working'}>
                  <Bell size={18} aria-hidden="true" />{phase === 'working' ? '準備しています…' : '通知をオンにする'}
                </button>
                <button type="button" className="notify-prompt-later" onClick={later}>今はしない</button>
              </div>
              <p className="notify-prompt-fine">あとから右上の「設定」で、いつでも切り替えられます。</p>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
