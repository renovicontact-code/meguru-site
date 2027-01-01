// 会員アカウントをアプリから使うための窓口。
// ログイン中の会員の情報は、Worker がページの <head> に埋め込む window.__MEGURU_BOOT__ と、
// public/meguru/account-sync.js が用意する window.MeguruAccount から読む。
// Worker を通らない開発環境（npm run dev）にはどちらも無いので accountsEnabled() は false になり、
// isAdmin() は true を返す（これまでどおり、全体管理などの管理者の機能をすべて使える）。

export type MeguruRole = 'admin' | 'member'

export type MeguruMember = {
  id: string
  loginId: string
  name: string
  role: MeguruRole
}

export type MeguruAccountStatus = 'saving' | 'saved' | 'offline' | 'signed-out'

export type MeguruApiOptions = {
  method?: string
  body?: unknown
  signal?: AbortSignal
}

/** account-sync.js が window に置く窓口（凍結済み） */
export type MeguruAccountApi = {
  readonly member: Readonly<MeguruMember>
  readonly isAdmin: boolean
  flush: () => Promise<boolean>
  /** ログアウトする。サーバーでログアウトできなかったときは、日本語のメッセージを持つ Error で終わる（この端末の記録は消さない） */
  logout: () => Promise<void>
  /**
   * 全体管理の内容を保存する（管理者だけ）。この画面がもとにした版を添えるので、
   * ほかの管理者・別のタブが先に保存していれば、status 409 の Error で終わる
   */
  saveContent?: (name: string, body: unknown) => Promise<{ rev?: unknown; updatedAt?: unknown } | null>
  onStatus: (callback: (status: MeguruAccountStatus) => void) => () => void
  /** JSON を返す fetch。失敗したときは、サーバーの日本語のメッセージと status を持つ Error を投げる */
  api: <T = unknown>(path: string, options?: MeguruApiOptions) => Promise<T>
}

/** Worker がページに埋め込む起動時の情報（中身は account-sync.js が使う。アプリが読むのは member だけ） */
export type MeguruBoot = {
  v: number
  /** ページを返したときの、サーバーの時刻（ミリ秒） */
  now?: number
  /** joinedOn … 入会した日（YYYY-MM-DD）。会員管理で直せる */
  member: MeguruMember & { joinedOn?: string | null }
  progress?: unknown
  content?: unknown
  syncVersion?: number
}

declare global {
  interface Window {
    __MEGURU_BOOT__?: MeguruBoot
    MeguruAccount?: MeguruAccountApi
  }
}

/** 全体管理で保存する、全員共通の内容の名前（PUT /api/admin/content の name） */
export type ContentName = 'video-site' | 'learning-books' | 'video-learning'

/** サーバーに保存できたら rev、会員機能のない開発環境では local: true */
export type PublishResult = { rev?: number; updatedAt?: number; local?: true }

/** ログインの仕組み（Worker）を通して開かれたページか */
export function accountsEnabled(): boolean {
  try {
    return Boolean(window.__MEGURU_BOOT__)
  } catch {
    return false
  }
}

/** ログイン中の会員。会員機能がないときは null */
export function currentMember(): MeguruMember | null {
  if (!accountsEnabled()) return null
  const source = window.MeguruAccount?.member ?? window.__MEGURU_BOOT__?.member
  if (!source || typeof source.id !== 'string' || !source.id) return null
  return {
    id: source.id,
    loginId: String(source.loginId ?? ''),
    name: String(source.name ?? ''),
    role: source.role === 'admin' ? 'admin' : 'member',
  }
}

/**
 * 管理者の機能（全体管理・管理者画面・学びのページ管理・動画会員サイト管理）を見せてよいか。
 * 会員機能がない開発環境では、これまでどおり true。画面で隠すだけでなく、サーバーも管理者以外の保存を断る
 */
export function isAdmin(): boolean {
  return !accountsEnabled() || currentMember()?.role === 'admin'
}

/** ログイン中の会員が入会した日（YYYY-MM-DD）。会員機能がないとき・分からないときは null */
export function joinedOn(): string | null {
  if (!accountsEnabled()) return null
  const value = window.__MEGURU_BOOT__?.member?.joinedOn
  return typeof value === 'string' ? value : null
}

// 端末の時計が、サーバーの時計からずれているぶん（ページを受けとったときに 1 度だけくらべる）
const clockGap = (() => {
  try {
    const now = window.__MEGURU_BOOT__?.now
    return typeof now === 'number' && Number.isFinite(now) ? now - Date.now() : 0
  } catch {
    return 0
  }
})()

/** いまの時刻（ミリ秒）。時計がずれた端末でも、ほかの端末とそろう。会員機能がないときは、端末の時計のまま */
export const salonNow = () => Date.now() + clockGap

export const ROLE_LABELS: Record<MeguruRole, string> = { admin: '管理者', member: '一般' }

/**
 * ログアウトする（未送信の記録を送ってから、この端末の記録を消してログイン画面へ）。
 * サーバーでログアウトできなかったときは、記録を消さずに Error を投げる（画面で知らせて、もう一度試してもらう）
 */
export async function logout(): Promise<void> {
  const account = window.MeguruAccount
  if (account) {
    await account.logout()
    return
  }
  // account-sync.js が動いていないとき（通常は起きない）も、ログインは終わらせる
  try {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' })
  } catch { /* 通信できなくても、ログイン画面へ移る */ }
  window.location.replace(currentMember()?.role === 'admin' ? '/admin/login/' : '/login/')
}

// 同じ内容の保存は、送った順にサーバーへ届くよう 1 件ずつ送る（前の保存が後から届いて、新しい内容を上書きしないように）
const publishQueues = new Map<ContentName, Promise<unknown>>()

/**
 * 全体管理で編集した内容をサーバーに保存し、全員の画面に配る（会員は次にページを開いたときに受け取る）。
 * 会員機能がない開発環境では何もせず { local: true } を返す（これまでどおり、このブラウザだけに保存）。
 * 失敗したときは、サーバーの日本語のメッセージを持つ Error を投げる
 */
export function publishContent(name: ContentName, body: unknown): Promise<PublishResult> {
  if (!accountsEnabled()) return Promise.resolve({ local: true })
  const previous = publishQueues.get(name) ?? Promise.resolve()
  const run = previous.catch(() => undefined).then(async () => {
    const account = window.MeguruAccount
    if (!account) throw new Error('ログインの状態を確かめられませんでした。ページを読み込み直してから、もう一度お試しください。')
    // saveContent … もとにした版を添えて保存する（古い画面からの保存で、ほかの管理者の変更を消さないように）
    const result = typeof account.saveContent === 'function'
      ? await account.saveContent(name, body)
      : await account.api<{ rev?: unknown; updatedAt?: unknown }>('/api/admin/content', { method: 'PUT', body: { name, body } })
    return {
      rev: typeof result?.rev === 'number' ? result.rev : undefined,
      updatedAt: typeof result?.updatedAt === 'number' ? result.updatedAt : undefined,
    } satisfies PublishResult
  })
  publishQueues.set(name, run)
  return run
}

/** 画面に出すエラーの文章（サーバーの日本語のメッセージがあればそれを使う） */
export function errorMessage(error: unknown, fallback = '保存できませんでした。時間をおいてもう一度お試しください。'): string {
  return error instanceof Error && error.message ? error.message : fallback
}
