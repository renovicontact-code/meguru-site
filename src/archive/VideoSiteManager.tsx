import { siteUrl } from '@/lib/site-root'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import {
  AlertCircle, ArrowDown, ArrowUp, Bold, CheckCircle2, ClipboardList, Clock, CloudUpload, Download, ExternalLink, FileUp, FolderTree, Heading2, Layers, Link2, List, ListVideo, PenLine, Plus, RotateCcw, Search, Trash2, Video, X,
} from 'lucide-react'
import AnimatedNumber from './AnimatedNumber'
import {
  videoSite, type VideoSiteAssetId, type VideoSiteCategory, type VideoSiteData, type VideoSiteId, type VideoSiteImportResult, type VideoSiteTask, type VideoSiteTopic,
} from '../lib/video-site'
import type { Book } from './types'
import { errorMessage } from '../lib/account'

type Tab = 'tasks' | 'topics' | 'categories' | 'data'
type Editing = { kind: 'task' | 'topic' | 'category'; id: VideoSiteId | null } | null

// conflict … ほかの管理者・別のタブが先に保存していた（サーバーが 409 で断った）。読み込み直すしかない
type SaveState = { status: 'idle' | 'saving' | 'saved' | 'failed'; message?: string; conflict?: boolean }
const failedSave = (caught: unknown): SaveState => ({ status: 'failed', message: errorMessage(caught), conflict: (caught as { status?: unknown } | null)?.status === 409 })

const TABS: Array<[Tab, string]> = [['tasks', 'タスク管理'], ['topics', 'トピック管理'], ['categories', 'カテゴリ管理'], ['data', 'データの読み込み・公開']]
const SHARED_TABS: Array<[Tab, string]> = [['tasks', 'タスク管理'], ['topics', 'トピック管理'], ['categories', 'カテゴリ管理'], ['data', 'データの読み込み・控え']]
const key = (id: VideoSiteId | null | undefined) => (id === null || id === undefined ? '' : String(id))

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// 太字・見出し・箇条書き・リンクを HTML として入力できる欄。会員画面と同じ安全な表示でプレビューする
function RichField({ label, hint, value, onChange, placeholder, rows = 5 }: { label: ReactNode; hint?: ReactNode; value: string; onChange: (value: string) => void; placeholder?: string; rows?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const [preview, setPreview] = useState(false)
  const wrap = (before: string, after: string, fallback: string) => {
    const element = ref.current
    if (!element) return
    const start = element.selectionStart
    const end = element.selectionEnd
    const selected = value.slice(start, end) || fallback
    const next = value.slice(0, start) + before + selected + after + value.slice(end)
    onChange(next)
    window.requestAnimationFrame(() => {
      element.focus()
      element.setSelectionRange(start + before.length, start + before.length + selected.length)
    })
  }
  const list = () => {
    const element = ref.current
    if (!element) return
    const start = element.selectionStart
    const end = element.selectionEnd
    const lines = (value.slice(start, end) || '項目').split(/\n+/).filter(Boolean)
    const html = `<ul>\n${lines.map((line) => `  <li>${line}</li>`).join('\n')}\n</ul>`
    onChange(value.slice(0, start) + html + value.slice(end))
    window.requestAnimationFrame(() => element.focus())
  }
  return (
    <div className="vsm-field vsm-rich">
      <span className="vsm-label">{label}</span>
      {hint && <small className="vsm-hint">{hint}</small>}
      <div className="vsm-rich-tools" role="toolbar" aria-label="文字の装飾">
        <button type="button" onClick={() => wrap('<strong>', '</strong>', '太字')} aria-label="太字" disabled={preview}><Bold size={15} /></button>
        <button type="button" onClick={() => wrap('<h3>', '</h3>', '見出し')} aria-label="見出し" disabled={preview}><Heading2 size={15} /></button>
        <button type="button" onClick={list} aria-label="箇条書き" disabled={preview}><List size={15} /></button>
        <button type="button" onClick={() => wrap('<a href="https://">', '</a>', 'リンクの文字')} aria-label="URLリンク" disabled={preview}><Link2 size={15} /></button>
        <button type="button" className={`vsm-rich-preview-toggle${preview ? ' active' : ''}`} aria-pressed={preview} onClick={() => setPreview((current) => !current)}>{preview ? '入力に戻る' : '表示を確認'}</button>
      </div>
      {preview
        ? <div className="vsm-rich-preview" dangerouslySetInnerHTML={{ __html: videoSite().sanitizeHtml(value) || '<p>（未入力）</p>' }} />
        : <textarea ref={ref} value={value} rows={rows} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} />}
    </div>
  )
}

// 動画ごとの、Googleドライブから取り込んだ学びのページの枚数（learning-books/index.js。管理画面を開いたときだけ読み込む）
type DriveCatalog = { books?: { id: string; video: string }[] }
const driveCatalog = () => (window as unknown as { MEGURU_LEARNING_CATALOG?: DriveCatalog }).MEGURU_LEARNING_CATALOG
// 一覧を読み込むまで（読み込めなかったときも）は、ページが「ない」とは言えない
type DriveState = 'loading' | 'ready' | 'failed'
function useDrivePages(): { pages: Map<string, string[]>; state: DriveState } {
  const [catalog, setCatalog] = useState<DriveCatalog | undefined>(driveCatalog)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (catalog || failed) return
    const script = document.createElement('script')
    script.src = siteUrl('learning-books/index.js')
    script.onload = () => {
      const loaded = driveCatalog()
      if (loaded) setCatalog(loaded)
      else setFailed(true)
    }
    script.onerror = () => setFailed(true)
    document.head.appendChild(script)
    return () => { script.onload = null; script.onerror = null }
  }, [catalog, failed])
  const pages = useMemo(() => {
    const ids = new Map<string, string[]>()
    for (const book of catalog?.books ?? []) ids.set(String(book.video), [...(ids.get(String(book.video)) ?? []), book.id])
    return ids
  }, [catalog])
  return { pages, state: catalog ? 'ready' : failed ? 'failed' : 'loading' }
}
const driveNoneLabel = (state: DriveState) => state === 'ready' ? 'なし' : state === 'loading' ? '一覧を読み込み中' : '一覧を読み込めませんでした'

function Check({ checked, onChange, children }: { checked: boolean; onChange: (value: boolean) => void; children: ReactNode }) {
  return <label className="vsm-check"><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} /><span>{children}</span></label>
}

type TaskForm = Omit<VideoSiteTask, 'id' | 'categoryId' | 'topicId' | 'sortOrder'> & { categoryId: string; topicId: string; sortOrder: string }

function emptyTaskForm(categoryId: string, sortOrder: number): TaskForm {
  return {
    categoryId, topicId: '', title: '', description: '', vimeoEmbedCode: '', estimatedTimeLabel: '', googleFormEmbedCode: '',
    planningTitle: '', planningSubtitle: '', planningButtonLabel: '', showPlanningTitle: true, showPlanningSubtitle: true, showPlanningButton: true,
    showNextGuide: true, nextGuideText: '', showVideoBadge: false, showPlanningBadge: false, showCompletionBadge: false, learningBookId: '', sortOrder: String(sortOrder),
  }
}

function TaskEditor({ data, task, initialCategory, books, drivePages, driveState, onCancel, onSave }: {
  data: VideoSiteData
  task: VideoSiteTask | null
  initialCategory: string
  books: Book[]
  drivePages: Map<string, string[]>
  driveState: DriveState
  onCancel: () => void
  onSave: (form: TaskForm) => string | null
}) {
  const api = videoSite()
  const [form, setForm] = useState<TaskForm>(() => task
    ? { ...task, categoryId: key(task.categoryId), topicId: key(task.topicId), sortOrder: String(task.sortOrder) }
    : emptyTaskForm(initialCategory || key(data.categories[0]?.id), (Math.max(0, ...data.tasks.map((item) => item.sortOrder)) || 0) + 10))
  const [error, setError] = useState('')
  const set = <K extends keyof TaskForm>(name: K, value: TaskForm[K]) => { setError(''); setForm((current) => ({ ...current, [name]: value })) }
  const topics = form.categoryId ? api.topicsForCategory(data, form.categoryId) : []
  const video = api.vimeo(form.vimeoEmbedCode)
  // 会員が受け取るGoogleドライブのページ（選んだページと同じものは数えない）
  const driveCount = video ? (drivePages.get(video.id) ?? []).filter((id) => id !== form.learningBookId).length : 0
  const googleForm = api.formUrl(form.googleFormEmbedCode)
  const embed = googleForm ? '' : api.embedSrc(form.googleFormEmbedCode)
  const autoEstimate = (() => {
    const seconds = video ? data.durations[video.id] : 0
    if (!video) return '約1分（動画なし）'
    return seconds ? `約${Math.max(1, Math.ceil(seconds * 1.2 / 60))}分（動画時間×1.2倍）` : '動画の長さを取得したあとに自動で表示'
  })()
  const publishedBooks = books.filter((book) => book.publicationStatus !== 'draft')
  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    const message = onSave(form)
    if (message) setError(message)
  }
  return (
    <form className="vsm-editor" onSubmit={submit} aria-labelledby="vsm-editor-title" noValidate>
      <div className="vsm-editor-head">
        <div><span className="chapter-label"><span />TASK</span><h3 id="vsm-editor-title" tabIndex={-1}>{task ? 'タスクを編集' : '新規タスク作成'}</h3></div>
        <button type="button" className="vsm-icon-button" onClick={onCancel} aria-label="編集をやめる"><X size={18} /></button>
      </div>
      <div className="vsm-grid">
        <label className="vsm-field"><span className="vsm-label">カテゴリ <b>*</b></span>
          <select value={form.categoryId} onChange={(event) => { setError(''); setForm((current) => ({ ...current, categoryId: event.target.value, topicId: '' })) }} aria-invalid={!form.categoryId}>
            <option value="">カテゴリを選択</option>
            {data.categories.map((category) => <option key={key(category.id)} value={key(category.id)}>{category.name}</option>)}
          </select>
        </label>
        <label className="vsm-field"><span className="vsm-label">トピック（任意）</span>
          <select value={form.topicId} onChange={(event) => set('topicId', event.target.value)} disabled={!form.categoryId}>
            <option value="">トピックなし</option>
            {topics.map((topic) => <option key={key(topic.id)} value={key(topic.id)}>{topic.name}</option>)}
          </select>
          {form.categoryId && !topics.length && <small className="vsm-hint">このカテゴリにはまだトピックがありません。先にトピックを作成してください。</small>}
        </label>
      </div>
      <label className="vsm-field"><span className="vsm-label">タスク名 <b>*</b></span><input value={form.title} onChange={(event) => set('title', event.target.value)} placeholder="例：投資の基本を理解する" maxLength={256} aria-invalid={!form.title.trim() && error === 'タスク名を入力してください'} /></label>
      <RichField label="タスク詳細文（太字・URLリンク対応）" hint="会員画面の動画の下に「概要」として表示します。" value={form.description} onChange={(value) => set('description', value)} placeholder="このタスクで学ぶ内容を説明してください..." />
      <label className="vsm-field"><span className="vsm-label"><Video size={14} />Vimeo 埋め込みコード（iframeタグ）</span>
        <textarea className="vsm-code" rows={3} value={form.vimeoEmbedCode} onChange={(event) => set('vimeoEmbedCode', event.target.value)} placeholder={'<iframe src="https://player.vimeo.com/video/..." width="640" height="360" frameborder="0" allowfullscreen></iframe>'} />
        <small className="vsm-hint">Vimeoのシェアボタンからコピーしたiframeコードをそのまま貼り付けてください</small>
        {form.vimeoEmbedCode.trim() && <small className={`vsm-detect ${video ? 'ok' : 'ng'}`}>{video ? `Vimeo動画（ID ${video.id}）を確認しました` : 'Vimeoの動画URLを確認できません。コードを確かめてください'}</small>}
      </label>
      <label className="vsm-field vsm-callout"><span className="vsm-label"><Clock size={14} />目安所要時間</span>
        <input value={form.estimatedTimeLabel} onChange={(event) => set('estimatedTimeLabel', event.target.value)} placeholder="例: 60〜90分 / 1時間〜1時間30分" maxLength={64} />
        <small className="vsm-hint">入力した表記を会員画面にそのまま表示します。数字だけなら「分」を補い、空欄で保存すると動画時間×1.2倍（動画なしは1分）の自動計算へ戻ります。空欄の場合：{autoEstimate}</small>
      </label>
      <label className="vsm-field"><span className="vsm-label"><ClipboardList size={14} />Google フォーム 埋め込みコード（iframeタグ）</span>
        <textarea className="vsm-code" rows={3} value={form.googleFormEmbedCode} onChange={(event) => set('googleFormEmbedCode', event.target.value)} placeholder={'<iframe src="https://docs.google.com/forms/d/.../viewform?embedded=true" width="640" height="480" frameborder="0"></iframe>'} />
        <small className="vsm-hint">Googleフォームの「送信」→「埋め込み」からコピーしたiframeコードを貼り付けてください。設定すると「実践プランニング」が表示されます。</small>
        {form.googleFormEmbedCode.trim() && <small className={`vsm-detect ${googleForm || embed ? 'ok' : 'ng'}`}>{googleForm ? 'Googleフォームを確認しました（会員画面では別タブで開きます）' : embed ? 'フォームのページを確認しました（会員画面の中で開きます）' : 'フォームのURLを確認できません。コードを確かめてください'}</small>}
      </label>

      <fieldset className="vsm-fieldset">
        <legend>表示設定・カスタム文言</legend>
        <p className="vsm-hint">チェックを外すと非表示になります。文言は空欄の場合デフォルトを使用。</p>
        <div className="vsm-subsection">
          <p className="vsm-subtitle">📋 実践プランニングセクション</p>
          <Check checked={form.showPlanningTitle} onChange={(value) => set('showPlanningTitle', value)}>「実践プランニング」タイトルを表示</Check>
          {form.showPlanningTitle && <input value={form.planningTitle} onChange={(event) => set('planningTitle', event.target.value)} placeholder={`デフォルト: ${api.DEFAULTS.planningTitle}`} maxLength={256} />}
          <Check checked={form.showPlanningSubtitle} onChange={(value) => set('showPlanningSubtitle', value)}>サブタイトルを表示</Check>
          {form.showPlanningSubtitle && <input value={form.planningSubtitle} onChange={(event) => set('planningSubtitle', event.target.value)} placeholder={`デフォルト: ${api.DEFAULTS.planningSubtitle}`} />}
          <Check checked={form.showPlanningButton} onChange={(value) => set('showPlanningButton', value)}>「実践プランニングを行う」ボタンを表示</Check>
          {form.showPlanningButton && <input value={form.planningButtonLabel} onChange={(event) => set('planningButtonLabel', event.target.value)} placeholder={`デフォルト: ${api.DEFAULTS.planningButtonLabel}`} maxLength={256} />}
        </div>
        <div className="vsm-subsection">
          <p className="vsm-subtitle">🏆 達成状況バッジ表示</p>
          <p className="vsm-hint">タスク画面に表示する達成状況バッジを選択してください。該当する項目がないタスクはオフにしてください。</p>
          <div className="vsm-check-row">
            <Check checked={form.showVideoBadge} onChange={(value) => set('showVideoBadge', value)}>🎥 動画視聴</Check>
            <Check checked={form.showPlanningBadge} onChange={(value) => set('showPlanningBadge', value)}>📝 実践プランニング</Check>
            <Check checked={form.showCompletionBadge} onChange={(value) => set('showCompletionBadge', value)}>✅ タスク完了</Check>
          </div>
        </div>
        <div className="vsm-subsection">
          <p className="vsm-subtitle">✅ 完了時の案内文</p>
          <Check checked={form.showNextGuide} onChange={(value) => set('showNextGuide', value)}>案内文を表示</Check>
          {form.showNextGuide && <textarea rows={2} value={form.nextGuideText} onChange={(event) => set('nextGuideText', event.target.value)} placeholder={`デフォルト: ${api.DEFAULTS.nextGuideText}`} />}
        </div>
      </fieldset>

      <div className="vsm-grid">
        <label className="vsm-field"><span className="vsm-label">獲得する「学びのページ」</span>
          <select value={form.learningBookId} onChange={(event) => set('learningBookId', event.target.value)}>
            <option value="">{video && drivePages.get(video.id)?.length ? `この動画のGoogleドライブのページ（${drivePages.get(video.id)?.length}枚）` : driveState === 'ready' ? 'なし（この動画の学びのページはまだありません）' : `この動画のGoogleドライブのページ（${driveNoneLabel(driveState)}）`}</option>
            {publishedBooks.map((book) => <option key={book.id} value={book.id}>{book.title}（{book.id}）</option>)}
            {form.learningBookId && !publishedBooks.some((book) => book.id === form.learningBookId) && <option value={form.learningBookId}>{form.learningBookId}（このブラウザでは未登録）</option>}
          </select>
          <small className="vsm-hint">会員が動画の画面で「タスクを完了する」を押したときに、エコーの本に加わるページです（クイズのあるページは、続けて初級のクイズに答えて提出したときに加わります）。{driveCount ? (form.learningBookId ? `選んだページのほかに、この動画のGoogleドライブのページ${driveCount}枚も渡します。` : 'この動画のGoogleドライブのページをすべて渡します。') : form.learningBookId || driveState !== 'ready' ? '' : 'ページを選ばず、Googleドライブのページもない動画では、会員は学びのページを受け取りません（タスクの完了だけ）。'}</small>
        </label>
        <label className="vsm-field"><span className="vsm-label">表示順（数値が小さいほど上に表示）</span><input type="number" inputMode="numeric" value={form.sortOrder} onChange={(event) => set('sortOrder', event.target.value)} /></label>
      </div>
      {error && <p className="video-manager-error" role="alert">{error}</p>}
      <div className="vsm-editor-actions">
        <button type="button" className="secondary-button" onClick={onCancel}>キャンセル</button>
        <button type="submit" className="primary-button ink">{task ? '更新する' : '作成する'}</button>
      </div>
    </form>
  )
}

function TopicEditor({ data, topic, initialCategory, onCancel, onSave }: { data: VideoSiteData; topic: VideoSiteTopic | null; initialCategory: string; onCancel: () => void; onSave: (form: { categoryId: string; name: string; description: string; sortOrder: string }) => string | null }) {
  const [form, setForm] = useState(() => ({
    categoryId: topic ? key(topic.categoryId) : initialCategory || key(data.categories[0]?.id),
    name: topic?.name ?? '',
    description: topic?.description ?? '',
    sortOrder: String(topic?.sortOrder ?? ((Math.max(0, ...data.topics.map((item) => item.sortOrder)) || 0) + 10)),
  }))
  const [error, setError] = useState('')
  return (
    <form className="vsm-editor" onSubmit={(event) => { event.preventDefault(); const message = onSave(form); if (message) setError(message) }} aria-labelledby="vsm-editor-title" noValidate>
      <div className="vsm-editor-head">
        <div><span className="chapter-label"><span />TOPIC</span><h3 id="vsm-editor-title" tabIndex={-1}>{topic ? 'トピックを編集' : '新規トピック作成'}</h3></div>
        <button type="button" className="vsm-icon-button" onClick={onCancel} aria-label="編集をやめる"><X size={18} /></button>
      </div>
      <label className="vsm-field"><span className="vsm-label">カテゴリ <b>*</b></span>
        <select value={form.categoryId} onChange={(event) => setForm((current) => ({ ...current, categoryId: event.target.value }))}>
          <option value="">カテゴリを選択</option>
          {data.categories.map((category) => <option key={key(category.id)} value={key(category.id)}>{category.name}</option>)}
        </select>
      </label>
      <label className="vsm-field"><span className="vsm-label">トピック名 <b>*</b></span><input value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} placeholder="例：①基礎を学ぶ" maxLength={256} /></label>
      <RichField label="説明（任意，太字・URLリンク対応）" value={form.description} onChange={(value) => setForm((current) => ({ ...current, description: value }))} placeholder="このトピックの概要を入力..." rows={3} />
      <label className="vsm-field"><span className="vsm-label">表示順（数値が小さいほど上に表示）</span><input type="number" inputMode="numeric" value={form.sortOrder} onChange={(event) => setForm((current) => ({ ...current, sortOrder: event.target.value }))} /></label>
      {error && <p className="video-manager-error" role="alert">{error}</p>}
      <div className="vsm-editor-actions">
        <button type="button" className="secondary-button" onClick={onCancel}>キャンセル</button>
        <button type="submit" className="primary-button ink">{topic ? '更新する' : '作成する'}</button>
      </div>
    </form>
  )
}

type CategoryForm = { name: string; asset: VideoSiteAssetId; description: string; headerText: string; sortOrder: string; iconColor: string }

function CategoryEditor({ data, category, onCancel, onSave }: { data: VideoSiteData; category: VideoSiteCategory | null; onCancel: () => void; onSave: (form: CategoryForm) => string | null }) {
  const api = videoSite()
  const [form, setForm] = useState<CategoryForm>(() => ({
    name: category?.name ?? '',
    asset: category?.asset ?? 'financial',
    description: category?.description ?? '',
    headerText: category?.headerText ?? '',
    sortOrder: String(category?.sortOrder ?? ((Math.max(0, ...data.categories.map((item) => item.sortOrder)) || 0) + 10)),
    iconColor: category?.iconColor ?? api.ASSETS[0].color,
  }))
  const [error, setError] = useState('')
  const set = <K extends keyof CategoryForm>(name: K, value: CategoryForm[K]) => { setError(''); setForm((current) => ({ ...current, [name]: value })) }
  const colorValid = /^#[0-9a-f]{6}$/i.test(form.iconColor)
  return (
    <form className="vsm-editor" onSubmit={(event) => { event.preventDefault(); const message = onSave(form); if (message) setError(message) }} aria-labelledby="vsm-editor-title" noValidate>
      <div className="vsm-editor-head">
        <div><span className="chapter-label"><span />CATEGORY</span><h3 id="vsm-editor-title" tabIndex={-1}>{category ? 'カテゴリを編集' : '新規カテゴリ作成'}</h3></div>
        <button type="button" className="vsm-icon-button" onClick={onCancel} aria-label="編集をやめる"><X size={18} /></button>
      </div>
      <label className="vsm-field"><span className="vsm-label">カテゴリ名 <b>*</b></span><input value={form.name} onChange={(event) => set('name', event.target.value)} placeholder="例：資産運用の基礎" maxLength={128} /></label>
      <label className="vsm-field"><span className="vsm-label">学びの庭で表示する資産 <b>*</b></span>
        <select value={form.asset} onChange={(event) => {
          const asset = event.target.value as VideoSiteAssetId
          const previousDefault = api.ASSETS.find((item) => item.id === form.asset)?.color
          setForm((current) => ({ ...current, asset, iconColor: current.iconColor === previousDefault ? api.ASSETS.find((item) => item.id === asset)?.color || current.iconColor : current.iconColor }))
        }}>
          {api.ASSETS.map((asset) => <option key={asset.id} value={asset.id}>{asset.label}</option>)}
        </select>
        <small className="vsm-hint">学びの庭の輪でこの資産を選んだときに、このカテゴリのタスク一覧を表示します。</small>
      </label>
      <RichField label="説明（太字・URLリンク対応）" value={form.description} onChange={(value) => set('description', value)} placeholder="このカテゴリの説明を入力..." rows={3} />
      <RichField label="タスク管理表の最上部テキスト（太字・URLリンク対応）" hint="タスク管理表を開いたとき、一番上に表示されるテキストです。案内文やリンクを設定できます。" value={form.headerText} onChange={(value) => set('headerText', value)} placeholder="例：このカテゴリでは〇〇について学びます。まず動画を視聴してから各タスクに取り組んでください。" rows={3} />
      <div className="vsm-grid">
        <label className="vsm-field"><span className="vsm-label">表示順（数値が小さいほど上に表示）</span><input type="number" inputMode="numeric" value={form.sortOrder} onChange={(event) => set('sortOrder', event.target.value)} /></label>
        <div className="vsm-field"><span className="vsm-label">アイコンカラー（タスク一覧の？マークの色）</span>
          <div className="vsm-color">
            <input type="color" value={colorValid ? form.iconColor : '#dfc58b'} onChange={(event) => set('iconColor', event.target.value)} aria-label="アイコンカラーを選ぶ" />
            <input value={form.iconColor} onChange={(event) => set('iconColor', event.target.value)} maxLength={9} aria-label="アイコンカラー（16進数）" aria-invalid={!colorValid} />
          </div>
          <small className="vsm-hint">タスク一覧の？マークに使われる色。カラーピッカーまたは直接入力で設定できます。</small>
        </div>
      </div>
      {error && <p className="video-manager-error" role="alert">{error}</p>}
      <div className="vsm-editor-actions">
        <button type="button" className="secondary-button" onClick={onCancel}>キャンセル</button>
        <button type="submit" className="primary-button ink">{category ? '更新する' : '作成する'}</button>
      </div>
    </form>
  )
}

export default function VideoSiteManager({ books, reduced, createRequest }: { books: Book[]; reduced: boolean; createRequest: number }) {
  const api = videoSite()
  const { pages: drivePages, state: driveState } = useDrivePages()
  // 会員機能があるとき（Worker を通したページ）は、保存するたびにサーバーへ送り、全員の画面に反映する。
  // ないとき（開発環境）は、これまでどおりこのブラウザの下書きに保存し、公開用ファイルを書き出して公開する
  const shared = api.shared === true && typeof api.lastSave === 'function'
  const [data, setData] = useState<VideoSiteData>(() => api.read())
  const [draft, setDraft] = useState(() => api.hasDraft())
  // 管理画面を閉じて開き直したときも、前の保存の状態（保存中・保存できなかった）を引き継ぐ
  const [save, setSave] = useState<SaveState>(() => {
    const last = shared && typeof api.saveStatus === 'function' ? api.saveStatus() : null
    return last && last.status !== 'idle' ? { status: last.status, message: last.message, conflict: last.conflict === true } : { status: 'idle' }
  })
  const saveSeq = useRef(0)
  const [tab, setTab] = useState<Tab>('tasks')
  const [editing, setEditing] = useState<Editing>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [topicFilter, setTopicFilter] = useState('all')
  const [topicCategory, setTopicCategory] = useState('')
  const [query, setQuery] = useState('')
  const [groupByTopic, setGroupByTopic] = useState(false)
  const [recent, setRecent] = useState('')
  const [pending, setPending] = useState<VideoSiteImportResult | null>(null)
  const [importing, setImporting] = useState(false)
  const headingRef = useRef<HTMLDivElement>(null)
  const handledRequest = useRef(createRequest)

  const categoriesSorted = useMemo(() => [...data.categories].sort((a, b) => a.sortOrder - b.sortOrder || String(a.id).localeCompare(String(b.id))), [data])
  const selectedTopicCategory = topicCategory || key(categoriesSorted[0]?.id)

  // 開いたときにまだ保存中なら、その結果を待って表示する
  useEffect(() => {
    if (!shared || !api.isSaving()) return
    const seq = saveSeq.current
    api.lastSave().then(
      () => { if (saveSeq.current === seq) setSave({ status: 'saved' }) },
      (caught: unknown) => { if (saveSeq.current === seq) setSave(failedSave(caught)) },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(''), 4200)
    return () => window.clearTimeout(timer)
  }, [message])

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== api.DRAFT_KEY) return
      setData(api.read())
      setDraft(api.hasDraft())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [api])

  const openEditor = (next: Editing) => {
    setEditing(next)
    setError('')
    window.requestAnimationFrame(() => {
      headingRef.current?.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' })
      document.getElementById('vsm-editor-title')?.focus({ preventScroll: true })
    })
  }

  useEffect(() => {
    if (createRequest === handledRequest.current) return
    handledRequest.current = createRequest
    const kind = tab === 'topics' ? 'topic' : tab === 'categories' ? 'category' : 'task'
    if (tab === 'data') setTab('tasks')
    openEditor({ kind, id: null })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createRequest])

  function commit(next: VideoSiteData, done: string, highlight = '') {
    try {
      api.write(next)
      setData(api.read())
      setDraft(api.hasDraft())
      setError('')
      setMessage(done)
      setRecent(highlight)
      if (shared) {
        // 続けて編集したときは、最後の保存の結果だけを表示する
        const seq = saveSeq.current + 1
        saveSeq.current = seq
        setSave({ status: 'saving' })
        api.lastSave().then(
          () => { if (saveSeq.current === seq) setSave({ status: 'saved' }) },
          (caught: unknown) => { if (saveSeq.current === seq) setSave(failedSave(caught)) },
        )
      }
      return true
    } catch {
      setError('このブラウザに保存できませんでした。空き容量やプライベートブラウズの設定を確認してください。')
      return false
    }
  }

  // ─── タスク ───
  const taskGroups = useMemo(() => {
    const keyword = query.trim().normalize('NFKC').toLocaleLowerCase('ja')
    const rows: Array<{ task: VideoSiteTask; number: number; category: VideoSiteCategory | null; topic: VideoSiteTopic | null; siblings: VideoSiteTask[] }> = []
    const categoryIds = new Set(data.categories.map((category) => key(category.id)))
    const sources = [...categoriesSorted.map((category) => ({ category, tasks: api.orderedTasks(data, category.id) })), { category: null, tasks: data.tasks.filter((task) => !categoryIds.has(key(task.categoryId))).sort((a, b) => a.sortOrder - b.sortOrder) }]
    for (const { category, tasks } of sources) {
      tasks.forEach((task, index) => {
        const topic = api.findTopic(data, task.topicId)
        if (categoryFilter !== 'all' && key(task.categoryId) !== categoryFilter) return
        if (topicFilter === 'none' && topic) return
        if (topicFilter !== 'all' && topicFilter !== 'none' && key(task.topicId) !== topicFilter) return
        if (keyword && !`${task.title}\n${api.plainText(task.description)}\n${topic?.name ?? ''}\n${category?.name ?? ''}`.normalize('NFKC').toLocaleLowerCase('ja').includes(keyword)) return
        const siblings = tasks.filter((item) => key(api.findTopic(data, item.topicId)?.id) === key(topic?.id))
        rows.push({ task, number: index + 1, category, topic, siblings })
      })
    }
    if (!groupByTopic) return [{ id: 'all', name: '', rows }]
    const groups = new Map<string, { id: string; name: string; rows: typeof rows }>()
    for (const row of rows) {
      const id = row.topic ? `${key(row.category?.id)}:${key(row.topic.id)}` : `${key(row.category?.id)}:none`
      const name = `${row.category?.name ?? 'カテゴリ未設定'} ／ ${row.topic?.name ?? 'トピックなし'}`
      if (!groups.has(id)) groups.set(id, { id, name, rows: [] })
      groups.get(id)!.rows.push(row)
    }
    return [...groups.values()]
  }, [api, data, categoriesSorted, categoryFilter, topicFilter, query, groupByTopic])
  const visibleTaskCount = taskGroups.reduce((sum, group) => sum + group.rows.length, 0)
  const filtering = categoryFilter !== 'all' || topicFilter !== 'all' || Boolean(query.trim())
  const filterTopics = categoryFilter === 'all' ? data.topics : data.topics.filter((topic) => key(topic.categoryId) === categoryFilter)

  function moveTask(task: VideoSiteTask, siblings: VideoSiteTask[], delta: number) {
    const index = siblings.findIndex((item) => api.sameId(item.id, task.id))
    const target = index + delta
    if (index < 0 || target < 0 || target >= siblings.length) return
    const order = [...siblings]
    ;[order[index], order[target]] = [order[target], order[index]]
    const base = Math.min(...siblings.map((item) => item.sortOrder))
    const sort = new Map(order.map((item, position) => [key(item.id), base + position * 10]))
    commit({ ...data, tasks: data.tasks.map((item) => sort.has(key(item.id)) ? { ...item, sortOrder: sort.get(key(item.id))! } : item) }, `『${task.title}』の表示順を変更しました`, `task:${key(task.id)}`)
  }

  function deleteTask(task: VideoSiteTask) {
    if (!window.confirm(`「${task.title}」を削除しますか？`)) return
    commit({ ...data, tasks: data.tasks.filter((item) => !api.sameId(item.id, task.id)) }, 'タスクを削除しました')
  }

  function saveTask(form: TaskForm): string | null {
    if (!form.categoryId) return 'カテゴリを選択してください'
    if (!form.title.trim()) return 'タスク名を入力してください'
    const label = form.estimatedTimeLabel.trim()
    const category = data.categories.find((item) => key(item.id) === form.categoryId)
    const topic = form.topicId ? data.topics.find((item) => key(item.id) === form.topicId) : null
    const existing = editing?.id !== null && editing?.id !== undefined ? data.tasks.find((item) => api.sameId(item.id, editing.id)) : null
    const sortOrder = Number.parseInt(form.sortOrder, 10)
    const task: VideoSiteTask = {
      ...form,
      id: existing?.id ?? api.nextId(data.tasks),
      categoryId: category?.id ?? form.categoryId,
      topicId: topic?.id ?? null,
      title: form.title.trim(),
      estimatedTimeLabel: label === '' ? '' : /^\d+$/.test(label) ? `${label}分` : label,
      sortOrder: Number.isFinite(sortOrder) ? sortOrder : 0,
    }
    const tasks = existing ? data.tasks.map((item) => api.sameId(item.id, existing.id) ? task : item) : [...data.tasks, task]
    if (!commit({ ...data, tasks }, existing ? 'タスクを更新しました' : 'タスクを作成しました', `task:${key(task.id)}`)) return 'このブラウザに保存できませんでした'
    setEditing(null)
    return null
  }

  // ─── トピック ───
  const topicsInCategory = selectedTopicCategory ? api.topicsForCategory(data, selectedTopicCategory) : []

  function moveTopic(topic: VideoSiteTopic, delta: number) {
    const index = topicsInCategory.findIndex((item) => api.sameId(item.id, topic.id))
    const target = index + delta
    if (index < 0 || target < 0 || target >= topicsInCategory.length) return
    const order = [...topicsInCategory]
    ;[order[index], order[target]] = [order[target], order[index]]
    const base = Math.min(...topicsInCategory.map((item) => item.sortOrder))
    const sort = new Map(order.map((item, position) => [key(item.id), base + position * 10]))
    commit({ ...data, topics: data.topics.map((item) => sort.has(key(item.id)) ? { ...item, sortOrder: sort.get(key(item.id))! } : item) }, `「${topic.name}」の表示順を変更しました`, `topic:${key(topic.id)}`)
  }

  function deleteTopic(topic: VideoSiteTopic) {
    if (!window.confirm(`「${topic.name}」を削除しますか？このトピックに割り当てられたタスクはトピックなしになります。`)) return
    commit({
      ...data,
      topics: data.topics.filter((item) => !api.sameId(item.id, topic.id)),
      tasks: data.tasks.map((task) => api.sameId(task.topicId, topic.id) ? { ...task, topicId: null } : task),
    }, 'トピックを削除しました')
  }

  function saveTopic(form: { categoryId: string; name: string; description: string; sortOrder: string }): string | null {
    if (!form.categoryId) return 'カテゴリを選択してください'
    if (!form.name.trim()) return 'トピック名を入力してください'
    const category = data.categories.find((item) => key(item.id) === form.categoryId)
    const existing = editing?.id !== null && editing?.id !== undefined ? data.topics.find((item) => api.sameId(item.id, editing.id)) : null
    const sortOrder = Number.parseInt(form.sortOrder, 10)
    const topic: VideoSiteTopic = { id: existing?.id ?? api.nextId(data.topics), categoryId: category?.id ?? form.categoryId, name: form.name.trim(), description: form.description, sortOrder: Number.isFinite(sortOrder) ? sortOrder : 0 }
    // カテゴリを移したトピックのタスクは、トピックなしに戻す（別カテゴリのトピックに残さない）
    const movedCategory = existing && !api.sameId(existing.categoryId, topic.categoryId)
    const next = {
      ...data,
      topics: existing ? data.topics.map((item) => api.sameId(item.id, existing.id) ? topic : item) : [...data.topics, topic],
      tasks: movedCategory ? data.tasks.map((task) => api.sameId(task.topicId, topic.id) ? { ...task, topicId: null } : task) : data.tasks,
    }
    if (!commit(next, existing ? 'トピックを更新しました' : 'トピックを作成しました', `topic:${key(topic.id)}`)) return 'このブラウザに保存できませんでした'
    setTopicCategory(key(topic.categoryId))
    setEditing(null)
    return null
  }

  // ─── カテゴリ ───
  function moveCategory(category: VideoSiteCategory, delta: number) {
    const index = categoriesSorted.findIndex((item) => api.sameId(item.id, category.id))
    const target = index + delta
    if (index < 0 || target < 0 || target >= categoriesSorted.length) return
    const order = [...categoriesSorted]
    ;[order[index], order[target]] = [order[target], order[index]]
    const sort = new Map(order.map((item, position) => [key(item.id), (position + 1) * 10]))
    commit({ ...data, categories: data.categories.map((item) => ({ ...item, sortOrder: sort.get(key(item.id)) ?? item.sortOrder })) }, `「${category.name}」の表示順を変更しました`, `category:${key(category.id)}`)
  }

  function deleteCategory(category: VideoSiteCategory) {
    const count = data.tasks.filter((task) => api.sameId(task.categoryId, category.id)).length
    if (count) { setError(`「${category.name}」にはタスクが${count}件あります。先にタスクを別のカテゴリへ移すか、削除してください。`); return }
    if (!window.confirm(`「${category.name}」を削除しますか？このカテゴリのトピックも削除されます。`)) return
    commit({ ...data, categories: data.categories.filter((item) => !api.sameId(item.id, category.id)), topics: data.topics.filter((topic) => !api.sameId(topic.categoryId, category.id)) }, 'カテゴリを削除しました')
  }

  function saveCategory(form: CategoryForm): string | null {
    if (!form.name.trim()) return 'カテゴリ名を入力してください'
    if (!/^#[0-9a-f]{3,8}$/i.test(form.iconColor.trim())) return 'アイコンカラーは #dfc58b のような16進数で入力してください'
    const existing = editing?.id !== null && editing?.id !== undefined ? data.categories.find((item) => api.sameId(item.id, editing.id)) : null
    const sortOrder = Number.parseInt(form.sortOrder, 10)
    const category: VideoSiteCategory = { id: existing?.id ?? api.nextId(data.categories), name: form.name.trim(), asset: form.asset, description: form.description, headerText: form.headerText, iconColor: form.iconColor.trim(), sortOrder: Number.isFinite(sortOrder) ? sortOrder : 0 }
    const categories = existing ? data.categories.map((item) => api.sameId(item.id, existing.id) ? category : item) : [...data.categories, category]
    if (!commit({ ...data, categories }, existing ? 'カテゴリを更新しました' : 'カテゴリを作成しました', `category:${key(category.id)}`)) return 'このブラウザに保存できませんでした'
    setEditing(null)
    return null
  }

  // ─── データ ───
  async function readFiles(list: FileList | null) {
    if (!list?.length) return
    setImporting(true)
    setError('')
    try {
      const files = await Promise.all([...list].map(async (file) => ({ name: file.name, text: await file.text() })))
      setPending(api.importFiles(files, data))
    } catch (caught) {
      setPending(null)
      setError(caught instanceof Error ? caught.message : 'ファイルを読み込めませんでした')
    } finally {
      setImporting(false)
    }
  }

  const published = api.published()
  const assetLabel = (asset: VideoSiteAssetId) => api.ASSETS.find((item) => item.id === asset)?.label ?? asset
  const editingTask = editing?.kind === 'task' && editing.id !== null ? data.tasks.find((item) => api.sameId(item.id, editing.id)) ?? null : null
  const editingTopic = editing?.kind === 'topic' && editing.id !== null ? data.topics.find((item) => api.sameId(item.id, editing.id)) ?? null : null
  const editingCategory = editing?.kind === 'category' && editing.id !== null ? data.categories.find((item) => api.sameId(item.id, editing.id)) ?? null : null
  const withVideo = data.tasks.filter((task) => api.vimeo(task.vimeoEmbedCode)).length
  const withForm = data.tasks.filter((task) => task.googleFormEmbedCode.trim()).length
  const memberLink = (hash = '') => siteUrl(`video-learning/index.html${hash}`)

  const orderButtons = (label: string, onUp: () => void, onDown: () => void, upDisabled: boolean, downDisabled: boolean) => (
    <div className="video-admin-order-actions" aria-label={`${label}の並び替え`}>
      <button type="button" onClick={onUp} disabled={upDisabled} aria-label={`${label}を上へ移動`}><ArrowUp size={18} /></button>
      <button type="button" onClick={onDown} disabled={downDisabled} aria-label={`${label}を下へ移動`}><ArrowDown size={18} /></button>
    </div>
  )

  return (
    <section className="video-catalog-manager video-site-manager" aria-labelledby="video-site-manager-title">
      <div className="video-manager-intro" ref={headingRef}>
        <div>
          <span className="chapter-label"><span />VIDEO MEMBER SITE</span>
          <h2 id="video-site-manager-title">動画会員サイトの内容</h2>
          <p>カテゴリ（資産）・トピック・タスク（動画）を、会員側の一覧と同じ並びで管理します。</p>
        </div>
        <div className="video-manager-primary-actions">
          <a className="secondary-button" href={memberLink()} target="_blank" rel="noopener"><ExternalLink size={17} />会員サイトを開く</a>
        </div>
      </div>

      <div className="vsm-summary" aria-label="登録状況">
        <span><strong><AnimatedNumber value={data.categories.length} reduced={reduced} /></strong><small>カテゴリ</small></span>
        <span><strong><AnimatedNumber value={data.topics.length} reduced={reduced} /></strong><small>トピック</small></span>
        <span><strong><AnimatedNumber value={data.tasks.length} reduced={reduced} /></strong><small>タスク</small></span>
        <span><strong><AnimatedNumber value={withVideo} reduced={reduced} /></strong><small>Vimeo動画あり</small></span>
        <span><strong><AnimatedNumber value={withForm} reduced={reduced} /></strong><small>フォームあり</small></span>
      </div>

      {shared && save.status !== 'idle' && (
        <div className={`vsm-save-status is-${save.status}`} role={save.status === 'failed' ? 'alert' : 'status'}>
          {save.status === 'saving' && <><CloudUpload size={17} aria-hidden="true" /><p>保存中…</p></>}
          {save.status === 'saved' && <><CheckCircle2 size={17} aria-hidden="true" /><p>全員に反映しました</p></>}
          {save.status === 'failed' && <>
            <AlertCircle size={17} aria-hidden="true" />
            {save.conflict ? <>
              <p>保存できませんでした：{save.message}<small>ほかの管理者の変更を消さないよう、保存を止めました。読み込み直すと最新の内容が表示されます。この画面での変更は、そのあとで入れ直してください。</small></p>
              <button type="button" className="secondary-button" onClick={() => window.location.reload()}>読み込み直す</button>
            </> : <>
              <p>保存できませんでした：{save.message}<small>この画面の内容は残っています。もう一度保存してください。</small></p>
              <button type="button" className="secondary-button" onClick={() => commit(data, 'もう一度保存しています')}>もう一度保存する</button>
            </>}
          </>}
        </div>
      )}

      {draft && !shared && <div className="vsm-draft-banner" role="note"><Layers size={18} /><p><b>このブラウザで編集中の内容を表示しています。</b>ほかの会員の画面に反映するには、「データの読み込み・公開」から公開用ファイルを書き出してください。</p><button type="button" className="secondary-button" onClick={() => { setTab('data'); setEditing(null) }}>公開の手順を見る</button></div>}

      <div className="vsm-tabs" role="tablist" aria-label="管理する内容">
        {(shared ? SHARED_TABS : TABS).map(([id, label]) => <button key={id} type="button" role="tab" id={`vsm-tab-${id}`} aria-selected={tab === id} aria-controls="vsm-panel" className={tab === id ? 'active' : ''} onClick={() => { setTab(id); setEditing(null); setError('') }}>{label}</button>)}
      </div>

      {message && <p key={message + data.updatedAt} className="video-manager-message vsm-message" role="status">{message}</p>}
      {error && !editing && <p className="video-manager-error" role="alert">{error}</p>}

      <div id="vsm-panel" role="tabpanel" aria-labelledby={`vsm-tab-${tab}`} className="vsm-panel" key={tab}>
        {editing?.kind === 'task' && <TaskEditor key={key(editing.id) || 'new'} data={data} task={editingTask} initialCategory={categoryFilter !== 'all' ? categoryFilter : ''} books={books} drivePages={drivePages} driveState={driveState} onCancel={() => setEditing(null)} onSave={saveTask} />}
        {editing?.kind === 'topic' && <TopicEditor key={key(editing.id) || 'new'} data={data} topic={editingTopic} initialCategory={selectedTopicCategory} onCancel={() => setEditing(null)} onSave={saveTopic} />}
        {editing?.kind === 'category' && <CategoryEditor key={key(editing.id) || 'new'} data={data} category={editingCategory} onCancel={() => setEditing(null)} onSave={saveCategory} />}

        {!editing && tab === 'tasks' && <section className="video-admin-catalog" aria-labelledby="vsm-task-title">
          <div className="video-admin-catalog-heading">
            <div><ListVideo size={22} /><h3 id="vsm-task-title">タスク管理</h3><span>{visibleTaskCount}件</span></div>
            <button type="button" className="primary-button ink vsm-add" onClick={() => openEditor({ kind: 'task', id: null })}><Plus size={17} />新規タスク</button>
          </div>
          <div className="vsm-filters">
            <label className="video-admin-search"><Search size={17} /><span className="sr-only">タスクを検索</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="タスク名・詳細文で検索" />{query && <button type="button" onClick={() => setQuery('')} aria-label="検索語を消す"><X size={15} /></button>}</label>
            <label className="video-admin-filter"><span>カテゴリで絞り込み</span><select value={categoryFilter} onChange={(event) => { setCategoryFilter(event.target.value); setTopicFilter('all') }}><option value="all">すべてのカテゴリ</option>{categoriesSorted.map((category) => <option key={key(category.id)} value={key(category.id)}>{category.name}</option>)}</select></label>
            <label className="video-admin-filter"><span>トピックで絞り込み</span><select value={topicFilter} onChange={(event) => setTopicFilter(event.target.value)}><option value="all">すべてのトピック</option><option value="none">トピックなし</option>{filterTopics.map((topic) => <option key={key(topic.id)} value={key(topic.id)}>{topic.name}</option>)}</select></label>
            <label className="vsm-toggle"><input type="checkbox" checked={groupByTopic} onChange={(event) => setGroupByTopic(event.target.checked)} /><span>トピック別に表示</span></label>
          </div>
          {filtering && <p className="video-admin-filter-note">並び替えは、同じカテゴリ・同じトピックの中で行えます。絞り込み中も、元の並びの前後と入れ替わります。</p>}
          {visibleTaskCount ? taskGroups.map((group) => (
            <div className="vsm-group" key={group.id}>
              {group.name && <h4 className="vsm-group-title"><FolderTree size={15} />{group.name}<span>{group.rows.length}件</span></h4>}
              <div className="video-admin-list" aria-live="polite">
                {group.rows.map(({ task, number, category, topic, siblings }, index) => {
                  const position = siblings.findIndex((item) => api.sameId(item.id, task.id))
                  const book = task.learningBookId ? books.find((item) => item.id === task.learningBookId) : null
                  const driveCount = (drivePages.get(api.vimeo(task.vimeoEmbedCode)?.id ?? '') ?? []).filter((id) => id !== task.learningBookId).length
                  return (
                    <article className={`video-admin-item vsm-item${recent === `task:${key(task.id)}` ? ' is-list-updated' : ''}`} key={key(task.id)} style={{ '--video-index': Math.min(index, 8), '--vsm-color': category?.iconColor ?? '#dfc58b' } as CSSProperties} onAnimationEnd={(event) => { if (event.animationName === 'video-assignment-flash') setRecent('') }}>
                      <span className="video-admin-number vsm-number">{String(number).padStart(2, '0')}</span>
                      <div className="video-admin-item-main">
                        <div className="video-admin-badges"><span>{category?.name ?? 'カテゴリ未設定'}</span><span>{topic?.name ?? 'トピックなし'}</span><span>順序: {task.sortOrder}</span></div>
                        <h4>{task.title}</h4>
                        <div className="vsm-chips">
                          <span className="vsm-chip"><Clock size={12} />{task.estimatedTimeLabel ? `手動設定: ${task.estimatedTimeLabel}` : `所要時間: 自動計算${api.estimatedDisplay(data, task) ? `（${api.estimatedDisplay(data, task)}）` : ''}`}</span>
                          {api.vimeo(task.vimeoEmbedCode) ? <span className="vsm-chip ok"><Video size={12} />Vimeo動画あり</span> : <span className="vsm-chip ng"><Video size={12} />動画未設定</span>}
                          {task.googleFormEmbedCode.trim() && <span className="vsm-chip ok"><ClipboardList size={12} />フォームあり</span>}
                          <span className="vsm-chip">学びのページ: {book || task.learningBookId ? `${book ? book.title : task.learningBookId}${driveCount ? `　ほかGoogleドライブ ${driveCount}枚` : ''}` : driveCount ? `Googleドライブ ${driveCount}枚` : driveNoneLabel(driveState)}</span>
                        </div>
                      </div>
                      <div className="video-admin-item-actions">
                        {orderButtons(`『${task.title}』`, () => moveTask(task, siblings, -1), () => moveTask(task, siblings, 1), position <= 0, position < 0 || position >= siblings.length - 1)}
                        <div className="vsm-item-buttons">
                          <a className="vsm-icon-button" href={memberLink(`#task=${encodeURIComponent(key(task.id))}`)} target="_blank" rel="noopener" aria-label={`『${task.title}』を会員画面で確認`}><ExternalLink size={16} /></a>
                          <button type="button" className="manager-edit-button" onClick={() => openEditor({ kind: 'task', id: task.id })}><PenLine size={15} />編集</button>
                          <button type="button" className="vsm-icon-button danger" onClick={() => deleteTask(task)} aria-label={`『${task.title}』を削除`}><Trash2 size={16} /></button>
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            </div>
          )) : <div className="video-admin-empty"><ListVideo size={28} /><h4>{data.tasks.length ? '条件に合うタスクがありません' : 'タスクがまだありません'}</h4><p>{data.tasks.length ? '検索語や絞り込みを変えてください。' : '「新規タスク」から動画を登録するか、「データの読み込み・公開」で既存のデータを読み込めます。'}</p>{data.tasks.length ? <button type="button" className="secondary-button" onClick={() => { setQuery(''); setCategoryFilter('all'); setTopicFilter('all') }}>すべて表示</button> : <button type="button" className="secondary-button" onClick={() => openEditor({ kind: 'task', id: null })}><Plus size={16} />最初のタスクを作成</button>}</div>}
        </section>}

        {!editing && tab === 'topics' && <section className="video-admin-catalog" aria-labelledby="vsm-topic-title">
          <div className="video-admin-catalog-heading">
            <div><FolderTree size={22} /><h3 id="vsm-topic-title">トピック管理</h3><span>{topicsInCategory.length}件</span></div>
            <button type="button" className="primary-button ink vsm-add" onClick={() => openEditor({ kind: 'topic', id: null })} disabled={!data.categories.length}><Plus size={17} />新規トピック</button>
          </div>
          <p className="vsm-lead">カテゴリ内のトピック（セクション）を管理します。タスクをトピックに割り当てることで、タスク一覧がグループ表示されます。</p>
          <div className="vsm-filters is-single">
            <label className="video-admin-filter"><span>カテゴリ</span><select value={selectedTopicCategory} onChange={(event) => setTopicCategory(event.target.value)}>{categoriesSorted.map((category) => <option key={key(category.id)} value={key(category.id)}>{category.name}</option>)}</select></label>
          </div>
          {topicsInCategory.length ? <div className="video-admin-list">{topicsInCategory.map((topic, index) => {
            const count = data.tasks.filter((task) => api.sameId(task.topicId, topic.id)).length
            return (
              <article className={`video-admin-item vsm-item${recent === `topic:${key(topic.id)}` ? ' is-list-updated' : ''}`} key={key(topic.id)} style={{ '--video-index': Math.min(index, 8) } as CSSProperties} onAnimationEnd={(event) => { if (event.animationName === 'video-assignment-flash') setRecent('') }}>
                <span className="video-admin-number">{String(index + 1).padStart(2, '0')}</span>
                <div className="video-admin-item-main">
                  <div className="video-admin-badges"><span>順序: {topic.sortOrder}</span><span>タスク{count}件</span></div>
                  <h4>{topic.name}</h4>
                  {topic.description && <p className="vsm-desc">{api.plainText(topic.description)}</p>}
                </div>
                <div className="video-admin-item-actions">
                  {orderButtons(`「${topic.name}」`, () => moveTopic(topic, -1), () => moveTopic(topic, 1), index === 0, index === topicsInCategory.length - 1)}
                  <div className="vsm-item-buttons">
                    <button type="button" className="manager-edit-button" onClick={() => openEditor({ kind: 'topic', id: topic.id })}><PenLine size={15} />編集</button>
                    <button type="button" className="vsm-icon-button danger" onClick={() => deleteTopic(topic)} aria-label={`「${topic.name}」を削除`}><Trash2 size={16} /></button>
                  </div>
                </div>
              </article>
            )
          })}</div> : <div className="video-admin-empty"><FolderTree size={28} /><h4>{data.categories.length ? 'このカテゴリにはまだトピックがありません。' : '先にカテゴリを作成してください。'}</h4>{data.categories.length > 0 && <button type="button" className="secondary-button" onClick={() => openEditor({ kind: 'topic', id: null })}><Plus size={16} />最初のトピックを作成</button>}</div>}
        </section>}

        {!editing && tab === 'categories' && <section className="video-admin-catalog" aria-labelledby="vsm-category-title">
          <div className="video-admin-catalog-heading">
            <div><Layers size={22} /><h3 id="vsm-category-title">カテゴリ管理</h3><span>{data.categories.length}件</span></div>
            <button type="button" className="primary-button ink vsm-add" onClick={() => openEditor({ kind: 'category', id: null })}><Plus size={17} />新規カテゴリ</button>
          </div>
          <p className="vsm-lead">学習コンテンツの分野を管理します。カテゴリごとに、学びの庭のどの資産に表示するかを選べます。</p>
          {categoriesSorted.length ? <div className="video-admin-list">{categoriesSorted.map((category, index) => {
            const tasks = data.tasks.filter((task) => api.sameId(task.categoryId, category.id)).length
            const topics = data.topics.filter((topic) => api.sameId(topic.categoryId, category.id)).length
            return (
              <article className={`video-admin-item vsm-item${recent === `category:${key(category.id)}` ? ' is-list-updated' : ''}`} key={key(category.id)} style={{ '--video-index': Math.min(index, 8), '--vsm-color': category.iconColor } as CSSProperties} onAnimationEnd={(event) => { if (event.animationName === 'video-assignment-flash') setRecent('') }}>
                <span className="vsm-swatch" aria-hidden="true">?</span>
                <div className="video-admin-item-main">
                  <div className="video-admin-badges"><span>{assetLabel(category.asset)}に表示</span><span>順序: {category.sortOrder}</span><span>トピック{topics}件</span><span>タスク{tasks}件</span>{category.headerText.trim() && <span>ヘッダーテキストあり</span>}</div>
                  <h4>{category.name}</h4>
                  {category.description && <p className="vsm-desc">{api.plainText(category.description)}</p>}
                </div>
                <div className="video-admin-item-actions">
                  {orderButtons(`「${category.name}」`, () => moveCategory(category, -1), () => moveCategory(category, 1), index === 0, index === categoriesSorted.length - 1)}
                  <div className="vsm-item-buttons">
                    <a className="vsm-icon-button" href={memberLink(`#asset=${category.asset}`)} target="_blank" rel="noopener" aria-label={`「${category.name}」を会員画面で確認`}><ExternalLink size={16} /></a>
                    <button type="button" className="manager-edit-button" onClick={() => openEditor({ kind: 'category', id: category.id })}><PenLine size={15} />編集</button>
                    <button type="button" className="vsm-icon-button danger" onClick={() => deleteCategory(category)} aria-label={`「${category.name}」を削除`}><Trash2 size={16} /></button>
                  </div>
                </div>
              </article>
            )
          })}</div> : <div className="video-admin-empty"><Layers size={28} /><h4>カテゴリがまだありません</h4><button type="button" className="secondary-button" onClick={() => openEditor({ kind: 'category', id: null })}><Plus size={16} />最初のカテゴリを作成</button></div>}
        </section>}

        {!editing && tab === 'data' && <section className="vsm-data" aria-labelledby="vsm-data-title">
          <h3 id="vsm-data-title" className="sr-only">{shared ? 'データの読み込み・控え' : 'データの読み込み・公開'}</h3>
          {shared ? (
            <div className="vsm-data-status">
              <div><span>全員に表示中のデータ</span><strong>カテゴリ{published.categories.length}・トピック{published.topics.length}・タスク{published.tasks.length}</strong></div>
              <div><span>保存の状態</span><strong>{save.status === 'saving' ? '保存中…' : save.status === 'failed' ? '保存できませんでした' : '保存済み（全員に反映されています）'}</strong></div>
            </div>
          ) : (
            <div className="vsm-data-status">
              <div><span>公開中のデータ（全員に表示）</span><strong>カテゴリ{published.categories.length}・トピック{published.topics.length}・タスク{published.tasks.length}</strong></div>
              <div><span>このブラウザの内容</span><strong>{draft ? `カテゴリ${data.categories.length}・トピック${data.topics.length}・タスク${data.tasks.length}（未公開の編集あり）` : '公開中のデータと同じ'}</strong></div>
            </div>
          )}

          <article className="vsm-data-card">
            <h4><FileUp size={18} />既存の動画会員サイトのデータを読み込む</h4>
            <p>既存サイトのデータベースから書き出した <b>categories / topics / tasks</b> の CSV、または JSON を選んでください（複数選択できます）。読み込んだ表だけを置き換えます。列名は既存サイトと同じ（例: <code>id, categoryId, topicId, title, description, vimeoEmbedCode, googleFormEmbedCode, sortOrder</code>）で、<code>category_id</code> のような書き方も読み込めます。Discordや権限の項目は使いません。</p>
            <label className="secondary-button vsm-file"><input type="file" accept=".csv,.json,text/csv,application/json" multiple onChange={(event) => { void readFiles(event.target.files); event.target.value = '' }} /><FileUp size={16} />{importing ? '読み込んでいます…' : 'ファイルを選ぶ'}</label>
            {pending && <div className="vsm-import-preview" role="status">
              <p><b>読み込み結果：</b>{pending.replaced.map((kind) => ({ categories: 'カテゴリ', topics: 'トピック', tasks: 'タスク' }[kind])).join('・')}を置き換えます。</p>
              <p>置き換え後：カテゴリ{pending.counts.categories}・トピック{pending.counts.topics}・タスク{pending.counts.tasks}</p>
              <ul>{pending.data.categories.map((category) => <li key={key(category.id)}>{category.name} → {assetLabel(category.asset)}</li>)}</ul>
              {pending.notes.map((note) => <p key={note} className="vsm-note">⚠ {note}</p>)}
              <p className="vsm-hint">カテゴリの表示先（資産）は名前から推測しています。違う場合は読み込み後に「カテゴリ管理」で変更できます。{shared && '置き換えると、すぐに全員の画面に反映されます。'}</p>
              <div className="vsm-editor-actions">
                <button type="button" className="secondary-button" onClick={() => setPending(null)}>やめる</button>
                <button type="button" className="primary-button ink" onClick={() => { if (commit(pending.data, 'データを読み込みました')) setPending(null) }}>この内容で置き換える</button>
              </div>
            </div>}
          </article>

          {shared ? (
            <article className="vsm-data-card">
              <h4><Download size={18} />控えを保存する</h4>
              <p>編集した内容は、保存するたびにサーバーへ送られ、すぐに全員の画面に反映されます。念のため、いまの内容をJSONで控えておけます。控えのJSONは、上の「ファイルを選ぶ」から読み込んで元に戻せます。</p>
              <div className="vsm-data-actions">
                <button type="button" className="secondary-button" onClick={() => download(`video-site-backup-${new Date().toISOString().slice(0, 10)}.json`, api.exportJson(data), 'application/json')}><Download size={16} />JSONで控えを保存</button>
              </div>
            </article>
          ) : (
            <article className="vsm-data-card">
              <h4><Download size={18} />全員の画面に反映する（公開）</h4>
              <p>管理画面での編集は、まずこのブラウザにだけ保存されます。全員に表示するには、下の「公開用ファイル」を書き出し、サイトの <code>public/meguru/video-site-data.js</code> と置き換えて公開してください。</p>
              <div className="vsm-data-actions">
                <button type="button" className="primary-button ink" onClick={() => download('video-site-data.js', api.exportPublishedScript(data), 'text/javascript')}><Download size={16} />公開用ファイルを書き出す</button>
                <button type="button" className="secondary-button" onClick={() => download(`video-site-backup-${new Date().toISOString().slice(0, 10)}.json`, api.exportJson(data), 'application/json')}><Download size={16} />JSONで控えを保存</button>
              </div>
            </article>
          )}

          {!shared && <article className="vsm-data-card">
            <h4><RotateCcw size={18} />編集内容を破棄する</h4>
            <p>このブラウザでの編集をすべて消して、公開中のデータに戻します。</p>
            <button type="button" className="secondary-button vsm-danger" disabled={!draft} onClick={() => {
              if (!window.confirm('このブラウザでの編集内容をすべて破棄して、公開中のデータに戻しますか？')) return
              api.discardDraft()
              setData(api.read())
              setDraft(api.hasDraft())
              setMessage('公開中のデータに戻しました')
            }}><RotateCcw size={16} />公開中のデータに戻す</button>
          </article>}
        </section>}
      </div>
      <p className="video-manager-storage">{shared
        ? '動画会員サイトの編集内容は、保存するとすぐに全員の画面に反映されます（会員が次に画面を開いたとき）。会員の再生位置と完了の記録は、会員ごとに保存されます。'
        : '動画会員サイトの編集内容は、このブラウザに保存されます。会員の再生位置と完了の記録は、それぞれの会員のブラウザに保存されます。'}</p>
    </section>
  )
}
