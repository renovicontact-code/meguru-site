import { siteUrl } from '@/lib/site-root'
import { useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { ArrowRight, BookOpen, ExternalLink, Eye, Feather, ListVideo, Plus, ShieldCheck, Users, X } from 'lucide-react'
import type { SalonProfile } from '../lib/salon-profile'
import SalonProfileSettings from './SalonProfileSettings'
import type { EchoAvatar } from '../lib/echo'
import type { EchoLook } from './EchoStageTester'
import EchoStageTester from './EchoStageTester'
import type { GardenDecoration } from '../lib/anniversary'
import GardenTester from './GardenTester'
import GardenTurtleTester from './GardenTurtleTester'
import type { GardenTurtleWalk } from '../hooks/use-turtle-day'
import { testDragonShadow } from '../lib/dragon-shadow'
import BookTester from './BookTester'
import VideoLearningSettings from './VideoLearningSettings'
import { accountsEnabled } from '../lib/account'

type OverallManagementDialogProps = {
  salonProfile: SalonProfile
  echoAvatar: EchoAvatar
  salonProfileStorageError: string
  onSalonProfileChange: (profile: SalonProfile) => void
  adminMode: boolean
  onAdminModeChange: (value: boolean) => void
  onOpenBookManager: () => void
  onOpenVideoManager: () => void
  onCreateBook: () => void
  echoLook: EchoLook
  eggReceived: boolean
  onApplyEchoLook: (look: EchoLook) => void
  onEvolveEchoLook: (look: EchoLook) => void
  garden: GardenDecoration
  turtle: GardenTurtleWalk
  /** 学びのページを開いて、立体の学びの書を手に取る */
  onOpenBook: () => void
  onResetProgress: () => void
  resetProgressError: string
  onClose: () => void
}

export default function OverallManagementDialog({
  salonProfile,
  echoAvatar,
  salonProfileStorageError,
  onSalonProfileChange,
  adminMode,
  onAdminModeChange,
  onOpenBookManager,
  onOpenVideoManager,
  onCreateBook,
  echoLook,
  eggReceived,
  onApplyEchoLook,
  onEvolveEchoLook,
  garden,
  turtle,
  onOpenBook,
  onResetProgress,
  resetProgressError,
  onClose,
}: OverallManagementDialogProps) {
  const [confirmingReset, setConfirmingReset] = useState(false)
  // 会員機能があるとき（Worker を通したページ）は、全体管理での保存がサーバーから全員に配られる。
  // Worker を通らない開発環境では、これまでどおりこのブラウザだけに保存する
  const shared = accountsEnabled()
  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) onClose() }}>
      <Dialog.Portal>
        <Dialog.Overlay className="settings-overlay" />
        <Dialog.Content className="settings-content overall-management-content" aria-describedby="overall-management-description">
          <header className="settings-header">
            <div>
              <span className="settings-kicker">OVERALL MANAGEMENT</span>
              <Dialog.Title>全体管理</Dialog.Title>
              <Dialog.Description id="overall-management-description">
                {shared ? '会員、' : ''}ユーザーの名前とアイコン、動画、管理者表示、学びの書の厚み、エコーの進化、庭のアニバーサリーと亀、竜の影をまとめて管理できます。
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button type="button" className="settings-close" aria-label="全体管理を閉じる"><X size={20} /></button>
            </Dialog.Close>
          </header>

          <div className="settings-body">
            {shared && (
              <section className="settings-admin-section overall-management-book-section" aria-labelledby="overall-members-title">
                <div className="settings-preference-row">
                  <div className="settings-preference-icon" aria-hidden="true"><Users size={20} /></div>
                  <div className="settings-preference-copy">
                    <strong id="overall-members-title">会員管理</strong>
                    <span>会員の招待、利用の停止・再開、パスワード再設定リンクの発行、進み具合の確認ができます</span>
                  </div>
                  <div className="overall-management-book-actions">
                    <a className="overall-management-book-open is-create" href={siteUrl('admin/')}><Users size={16} /><span>会員管理を開く</span></a>
                  </div>
                </div>
              </section>
            )}

            <SalonProfileSettings
              profile={salonProfile}
              echoAvatar={echoAvatar}
              storageError={salonProfileStorageError}
              onChange={onSalonProfileChange}
            />

            <VideoLearningSettings />

            <section className="settings-admin-section overall-management-book-section" aria-labelledby="overall-video-site-title">
              <div className="settings-preference-row">
                <div className="settings-preference-icon" aria-hidden="true"><ListVideo size={20} /></div>
                <div className="settings-preference-copy">
                  <strong id="overall-video-site-title">動画会員サイト管理</strong>
                  <span>カテゴリ・トピック・タスク（Vimeo動画・概要・実践プランニング）の追加・編集・並び替えを一つの画面で行えます</span>
                </div>
                <div className="overall-management-book-actions">
                  <button type="button" className="overall-management-book-open is-create" onClick={onOpenVideoManager}><ListVideo size={16} /><span>動画・カテゴリを管理</span></button>
                  <a className="overall-management-book-open" href={siteUrl('video-learning/index.html')} target="_blank" rel="noopener"><span>会員サイトを開く</span><ExternalLink size={15} /></a>
                </div>
              </div>
              <p className="settings-admin-note">{shared ? '保存すると、すぐに全員の画面に反映されます。' : '編集内容はまずこのブラウザに保存され、管理画面の「データの読み込み・公開」から全員の画面へ反映できます。'}</p>
            </section>

            <section className="settings-admin-section" aria-labelledby="overall-admin-title">
              <div className="settings-preference-row">
                <div className="settings-preference-icon" aria-hidden="true"><ShieldCheck size={20} /></div>
                <div className="settings-preference-copy">
                  <strong id="overall-admin-title">管理者として表示</strong>
                  <span>{adminMode ? '管理者画面を表示中です' : '通常のすみかを表示中です'}</span>
                </div>
                <span className="settings-state">{adminMode ? '管理者' : '通常'}</span>
                <button
                  type="button"
                  className="setting-switch"
                  role="switch"
                  aria-checked={adminMode}
                  aria-label="全体管理で管理者として表示"
                  onClick={() => onAdminModeChange(!adminMode)}
                ><span /></button>
              </div>
              <p className="settings-admin-note">オンにすると管理者画面へ切り替わります。管理者画面の「通常画面へ戻る」で、すみかへ戻れます。</p>
            </section>

            <section className="settings-admin-section overall-management-book-section" aria-labelledby="overall-book-title">
              <div className="settings-preference-row">
                <div className="settings-preference-icon" aria-hidden="true"><BookOpen size={20} /></div>
                <div className="settings-preference-copy">
                  <strong id="overall-book-title">学びのページ管理</strong>
                  <span>新規登録、三段階の本文、Q1〜Q5、付箋（重要な言葉）、公開状態を直感的に管理できます</span>
                </div>
                <div className="overall-management-book-actions">
                  <button type="button" className="overall-management-book-open is-create" onClick={onCreateBook}><Plus size={16} /><span>新しい学びを登録</span></button>
                  <button type="button" className="overall-management-book-open" onClick={onOpenBookManager} aria-label="全体管理から登録済みの学びのページ管理を開く"><span>登録済みを管理</span><ArrowRight size={15} /></button>
                </div>
              </div>
              <p className="settings-admin-note">「新しい学びを登録」では、動画URL・初級／中級／上級・質問・付箋の言葉をまとめて設定できます。{shared ? '公開して保存すると、全員の画面に反映されます（下書きは管理者だけに見えます）。' : '内容はこのブラウザに保存されます。'}</p>
            </section>

            <EchoStageTester current={echoLook} eggReceived={eggReceived} onApply={onApplyEchoLook} onEvolve={onEvolveEchoLook} />

            {/* 記念日の庭を選んだら、亀もその記念日の場所へ（別の日を選んで見ていたのは、やめる） */}
            <GardenTester garden={garden} onShow={() => { turtle.setTestDay(null); onClose() }} />

            <GardenTurtleTester turtle={turtle} garden={garden} onShow={onClose} />

            <section className="settings-admin-section overall-management-book-section" aria-labelledby="overall-shadow-title">
              <div className="settings-preference-row">
                <div className="settings-preference-icon" aria-hidden="true"><Feather size={20} /></div>
                <div className="settings-preference-copy">
                  <strong id="overall-shadow-title">竜の影（テスト用）</strong>
                  <span>竜を見送った日と同じ日付に、1年に1度だけ庭を横切る影を、いま見られます</span>
                </div>
                <div className="overall-management-book-actions">
                  <button type="button" className="overall-management-book-open is-create" onClick={() => { onClose(); window.setTimeout(testDragonShadow, 500) }}><Eye size={16} /><span>影をトップページで見る</span></button>
                </div>
              </div>
              <p className="settings-admin-note">数秒で通りすぎます。ここで何度見ても、その日に出る1回は減りません。</p>
            </section>

            <BookTester onOpen={onOpenBook} />

            <section className="settings-reset-section" aria-labelledby="overall-reset-title">
              <div className="settings-section-heading">
                <div>
                  <span className="settings-kicker">RESET</span>
                  <h2 id="overall-reset-title">全ての進行をリセット</h2>
                  <p>物語・学習・卵・孵化・進化・獲得したページ・回答・動画の再生位置を消去し、プレイヤー名の登録からやり直します。教材の登録内容、プロフィールの名前・アイコン・ロール、Vimeo URL、音声・動き・表示設定は残ります。{shared && 'リセットされるのは、ログイン中のあなた自身の記録です。ほかの会員の記録は「会員管理」からリセットできます。'}</p>
                </div>
              </div>
              {confirmingReset ? (
                <div className="settings-reset-confirm" role="alert">
                  <p>本当に全ての進行をリセットしますか？この操作は取り消せません。保存済みの名前は、名前入力画面で確認・変更できる状態で引き継ぎます。</p>
                  <div>
                    <button type="button" className="text-light-button" onClick={() => setConfirmingReset(false)}>やめる</button>
                    <button type="button" className="settings-reset-button is-confirm" onClick={onResetProgress}>全ての進行をリセットする</button>
                  </div>
                </div>
              ) : (
                <button type="button" className="settings-reset-button" onClick={() => setConfirmingReset(true)}>全ての進行をリセットする</button>
              )}
              {resetProgressError && <p className="settings-reset-error" role="alert">{resetProgressError}</p>}
            </section>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
