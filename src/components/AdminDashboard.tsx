import { siteUrl } from '@/lib/site-root'
import { ArrowLeft, ArrowUpRight, BookOpen, LayoutDashboard, Settings2, ShieldCheck } from 'lucide-react'
import { accountsEnabled } from '../lib/account'

type AdminDashboardProps = {
  reduced: boolean
  onOpenSettings: () => void
  onExit: () => void
}

const FUTURE_MENU = ['ルーム管理', 'ニュース管理', 'クイズ管理', 'ワークショップ管理', 'ラジオ管理', '動画管理', 'メンバー管理']

// 管理者画面は管理者だけに出す（App.tsx で isAdmin() を確かめてから表示する）。
// メンバー管理は、会員機能があるとき（Worker を通したページ）だけ、会員管理の画面（/admin/）へのリンクにする
export default function AdminDashboard({ reduced, onOpenSettings, onExit }: AdminDashboardProps) {
  const membersReady = accountsEnabled()
  return (
    <main className={`admin-dashboard ${reduced ? 'reduce-motion' : ''}`} aria-labelledby="admin-dashboard-title">
      <div className="admin-backdrop" aria-hidden="true">
        <picture>
          <source media="(max-width: 700px)" srcSet={siteUrl('salon/atelier-portrait.webp')} />
          <img src={siteUrl('salon/atelier-landscape.webp')} alt="" />
        </picture>
      </div>

      <header className="admin-topbar">
        <div className="admin-brand">
          <img src={siteUrl('meguru-salon-icon.png')} alt="" />
          <div><small>MEGURU MONEY SALON</small><strong>管理者画面</strong></div>
        </div>
        <div className="admin-topbar-actions">
          <button type="button" onClick={onOpenSettings}><Settings2 size={17} /> 表示設定</button>
          <button type="button" onClick={onExit}><ArrowLeft size={17} /> 通常画面へ戻る</button>
        </div>
      </header>

      <div className="admin-shell">
        <aside className="admin-sidebar">
          <span className="admin-sidebar-kicker">ADMIN MENU</span>
          <strong>管理メニュー</strong>
          <nav aria-label="管理メニュー">
            <span className="is-active"><LayoutDashboard size={16} /> 概要</span>
            {FUTURE_MENU.map((item) => (membersReady && item === 'メンバー管理'
              ? (
                <span key={item}>
                  <a href={siteUrl('admin/')} style={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'space-between', gap: 8, color: 'inherit', textDecoration: 'none' }}>
                    {item}<ArrowUpRight size={14} aria-hidden="true" />
                  </a>
                </span>
              )
              : <span className="is-future" key={item} aria-disabled="true">{item}<small>準備中</small></span>
            ))}
          </nav>
        </aside>

        <section className="admin-main">
          <div className="admin-heading">
            <span className="admin-kicker">ADMINISTRATION</span>
            <span className="admin-status-badge">準備中</span>
            <h1 id="admin-dashboard-title">管理者画面</h1>
            <p>{membersReady
              ? 'このサイトの管理機能を追加するための場所です。会員の招待・利用の停止・進み具合の確認は「メンバー管理」から行えます。'
              : 'このサイトの管理機能を追加するための場所です。現在は、通常画面との表示切替だけを使えます。'}</p>
          </div>

          <div className="admin-empty">
            <BookOpen size={38} strokeWidth={1.2} aria-hidden="true" />
            <h2>管理機能をここに追加します</h2>
            <p>ルーム、ニュース、クイズ、ワークショップ、ラジオ、動画、メンバーに関する管理機能を、この画面に追加していきます。</p>
          </div>

          <div className="admin-mode-note">
            <ShieldCheck size={24} strokeWidth={1.35} aria-hidden="true" />
            <div>
              <strong>現在は管理者モードです</strong>
              <p>通常画面へ戻るには、右上の「通常画面へ戻る」を選ぶか、全体管理の「管理者として表示」をオフにしてください。</p>
            </div>
            <button type="button" onClick={onOpenSettings}><Settings2 size={16} /> 設定を開く</button>
          </div>
        </section>
      </div>
    </main>
  )
}
