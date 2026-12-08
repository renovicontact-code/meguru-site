import { siteUrl } from '@/lib/site-root'
import { useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { ArrowRight, BookOpen, ExternalLink, ListVideo, Plus, ShieldCheck, X } from 'lucide-react'
import type { SalonProfile } from '../lib/salon-profile'
import SalonProfileSettings from './SalonProfileSettings'
import type { EchoAvatar } from '../lib/echo'
import VideoLearningSettings from './VideoLearningSettings'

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
  onResetProgress,
  resetProgressError,
  onClose,
}: OverallManagementDialogProps) {
  const [confirmingReset, setConfirmingReset] = useState(false)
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
                ユーザーの名前とアイコン、動画、管理者表示、学びの書をまとめて管理できます。
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button type="button" className="settings-close" aria-label="全体管理を閉じる"><X size={20} /></button>
            </Dialog.Close>
          </header>

          <div className="settings-body">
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
              <p className="settings-admin-note">編集内容はまずこのブラウザに保存され、管理画面の「データの読み込み・公開」から全員の画面へ反映できます。</p>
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
                  <span>新規登録、三段階の本文、Q1〜Q5、伏字、公開状態を直感的に管理できます</span>
                </div>
                <div className="overall-management-book-actions">
                  <button type="button" className="overall-management-book-open is-create" onClick={onCreateBook}><Plus size={16} /><span>新しい学びを登録</span></button>
                  <button type="button" className="overall-management-book-open" onClick={onOpenBookManager} aria-label="全体管理から登録済みの学びのページ管理を開く"><span>登録済みを管理</span><ArrowRight size={15} /></button>
                </div>
              </div>
              <p className="settings-admin-note">「新しい学びを登録」では、動画URL・初級／中級／上級・質問・伏字をまとめて設定できます。内容はこのブラウザに保存されます。</p>
            </section>

            <section className="settings-reset-section" aria-labelledby="overall-reset-title">
              <div className="settings-section-heading">
                <div>
                  <span className="settings-kicker">RESET</span>
                  <h2 id="overall-reset-title">全ての進行をリセット</h2>
                  <p>物語・学習・卵・孵化・進化・獲得したページ・回答・動画の再生位置を消去し、プレイヤー名の登録からやり直します。教材の登録内容、プロフィールの名前・アイコン・ロール、Vimeo URL、音声・動き・表示設定は残ります。</p>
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
