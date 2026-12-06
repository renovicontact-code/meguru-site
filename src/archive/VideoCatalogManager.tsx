import { siteUrl } from '@/lib/site-root'
import { useMemo, useState, type CSSProperties } from 'react'
import { flushSync } from 'react-dom'
import {
  ArrowDown, ArrowUp, ExternalLink, FolderPlus, ListVideo, PenLine, Plus, Search, Trash2, X,
} from 'lucide-react'
import AnimatedNumber from './AnimatedNumber'
import { learningPages } from '../lib/learning-pages'
import { videoCatalogLayout, type VideoCatalogLayout } from '../lib/video-catalog-layout'
import type { Book } from './types'

type VideoCatalogManagerProps = {
  books: Book[]
  onAdd: () => void
  onEdit: (id: string) => void
  reduced: boolean
}

type AdminVideo = {
  key: string
  bookId: string
  title: string
  videoUrl: string
  status: string
  storyLabel?: string
  fixed?: boolean
  duplicate?: boolean
  group?: string
  groupName?: string
}

const INITIAL_BOOK_ID = 'ECHO-V1201818908-01'
const SCENE4_VIDEO_URL = 'https://vimeo.com/1247914285/12bb5e3da8?share=copy&fl=sv&fe=ci'

function motionIsReduced() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
    || Boolean(document.querySelector('.echo-archive-app.reduced-motion'))
    || document.documentElement.classList.contains('motion-reduced')
}

export default function VideoCatalogManager({ books, onAdd, onEdit, reduced }: VideoCatalogManagerProps) {
  const [layout, setLayout] = useState<VideoCatalogLayout>(() => videoCatalogLayout().read())
  const [query, setQuery] = useState('')
  const [groupFilter, setGroupFilter] = useState('all')
  const [newListName, setNewListName] = useState('')
  const [selectedListId, setSelectedListId] = useState('')
  const [listName, setListName] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [recentKey, setRecentKey] = useState('')

  const items = useMemo<AdminVideo[]>(() => {
    const result: AdminVideo[] = []
    const usedUrls = new Set<string>()
    const initial = books.find((book) => book.id === INITIAL_BOOK_ID)
    if (initial) {
      const url = initial.videoUrl?.trim() || learningPages().DEFAULT_VIDEO_URL
      result.push({
        key: 'scene2', bookId: initial.id, title: initial.videoTitle || initial.title,
        videoUrl: url, status: '公開中', storyLabel: 'シーン1・2',
      })
      usedUrls.add(url)
      if (SCENE4_VIDEO_URL !== url) {
        result.push({
          key: 'scene4', bookId: initial.id, title: `${initial.videoTitle || initial.title}（シーン4）`,
          videoUrl: SCENE4_VIDEO_URL, status: '公開中', storyLabel: 'シーン4・URL固定', fixed: true,
        })
        usedUrls.add(SCENE4_VIDEO_URL)
      }
    }
    for (const book of books) {
      if (book.id === INITIAL_BOOK_ID) continue
      const videoUrl = book.videoUrl?.trim() || ''
      if (!videoUrl) continue
      const duplicate = usedUrls.has(videoUrl)
      result.push({
        key: `loop-${book.id}`, bookId: book.id, title: book.videoTitle || book.title || '無題の動画', videoUrl,
        status: duplicate ? '重複URLのため非表示' : book.publicationStatus === 'published' ? '公開中' : '下書き',
        duplicate,
      })
      usedUrls.add(videoUrl)
    }
    return result
  }, [books])

  const orderedItems = useMemo(() => videoCatalogLayout().apply(items, true), [items, layout])
  const visibleItems = orderedItems.filter((item) => !item.duplicate)
  const publishedCount = visibleItems.filter((item) => item.status === '公開中').length
  const publishedPercent = visibleItems.length ? Math.round((publishedCount / visibleItems.length) * 100) : 0
  const ringCircumference = 2 * Math.PI * 45
  const groupStats = layout.groups.map((group) => ({
    ...group,
    count: visibleItems.filter((item) => item.group === group.id).length,
  }))
  const customLists = layout.groups.filter((group) => group.id !== 'story' && group.id !== 'library')
  const selectedList = customLists.find((group) => group.id === selectedListId)
  const orderingDisabled = Boolean(query.trim()) || groupFilter !== 'all'
  const filtered = orderedItems.filter((item) => {
    if (groupFilter !== 'all' && item.group !== groupFilter) return false
    const keyword = query.trim().toLocaleLowerCase('ja')
    return !keyword || `${item.title}\n${item.videoUrl}\n${item.groupName}`.toLocaleLowerCase('ja').includes(keyword)
  })

  function commit(next: VideoCatalogLayout, success: string, movingKey = '') {
    const animate = Boolean(movingKey) && !motionIsReduced()
    const previousRects = animate
      ? new Map(Array.from(document.querySelectorAll<HTMLElement>('[data-video-key]'), (element) => [element.dataset.videoKey || '', element.getBoundingClientRect()]))
      : null
    try {
      const saved = videoCatalogLayout().write(next)
      if (previousRects) {
        flushSync(() => setLayout(saved))
        window.requestAnimationFrame(() => {
          for (const element of document.querySelectorAll<HTMLElement>('[data-video-key]')) {
            const previous = previousRects.get(element.dataset.videoKey || '')
            if (!previous) continue
            const current = element.getBoundingClientRect()
            const x = previous.left - current.left
            const y = previous.top - current.top
            if (Math.abs(x) < 1 && Math.abs(y) < 1) continue
            element.animate([
              { transform: `translate(${x}px, ${y}px)`, opacity: .82 },
              { transform: 'translate(0, 0)', opacity: 1 },
            ], { duration: 360, easing: 'cubic-bezier(.2,.75,.2,1)' })
          }
        })
        setRecentKey(movingKey)
      } else {
        setLayout(saved)
      }
      setMessage(success)
      setError('')
      return true
    } catch {
      setError('動画一覧を保存できませんでした。現在の設定と入力内容を保持しています。もう一度お試しください。')
      setMessage('')
      return false
    }
  }

  function moveVideo(item: AdminVideo, direction: -1 | 1) {
    if (orderingDisabled) return
    const index = orderedItems.findIndex((entry) => entry.key === item.key)
    const target = orderedItems[index + direction]
    if (index < 0 || !target || target.group !== item.group) return
    const order = orderedItems.map((entry) => entry.key)
    ;[order[index], order[index + direction]] = [order[index + direction], order[index]]
    commit({ ...layout, order }, '動画の並び順を保存しました', item.key)
  }

  function assignList(item: AdminVideo, groupId: string) {
    const groupName = layout.groups.find((group) => group.id === groupId)?.name || '学びの動画'
    commit({ ...layout, assignments: { ...layout.assignments, [item.key]: groupId } }, `『${item.title}』を「${groupName}」へ移動しました`, item.key)
  }

  function addList(event: React.FormEvent) {
    event.preventDefault()
    const name = newListName.trim()
    if (!name) { setError('新しいリスト名を入力してください'); return }
    if (layout.groups.some((group) => group.name.toLocaleLowerCase('ja') === name.toLocaleLowerCase('ja'))) {
      setError('同じ名前のリストがすでにあります')
      return
    }
    const id = `list-${Date.now().toString(36)}`
    if (commit({ ...layout, groups: [...layout.groups, { id, name }] }, `「${name}」を追加しました`)) setNewListName('')
  }

  function renameList(event: React.FormEvent) {
    event.preventDefault()
    if (!selectedList) return
    const name = listName.trim()
    if (!name) { setError('リスト名を入力してください'); return }
    if (layout.groups.some((group) => group.id !== selectedList.id && group.name.toLocaleLowerCase('ja') === name.toLocaleLowerCase('ja'))) {
      setError('別のリストと同じ名前です')
      return
    }
    commit({ ...layout, groups: layout.groups.map((group) => group.id === selectedList.id ? { ...group, name } : group) }, 'リスト名を保存しました')
  }

  function deleteList() {
    if (!selectedList || !window.confirm(`「${selectedList.name}」を削除しますか？動画は「学びの動画」へ移動します。`)) return
    const assignments = Object.fromEntries(Object.entries(layout.assignments).map(([key, group]) => [key, group === selectedList.id ? 'library' : group]))
    if (commit({ ...layout, groups: layout.groups.filter((group) => group.id !== selectedList.id), assignments }, 'リストを削除しました')) {
      setSelectedListId('')
      setListName('')
      if (groupFilter === selectedList.id) setGroupFilter('all')
    }
  }

  return (
    <section className="video-catalog-manager" aria-labelledby="video-catalog-manager-title">
      <div className="video-manager-intro">
        <div>
          <span className="chapter-label"><span />VIDEO MEMBER SITE</span>
          <h2 id="video-catalog-manager-title">動画会員サイトの一覧管理</h2>
          <p>実際に登録した動画を対象に、表示順とリスト分けを管理できます。</p>
        </div>
        <div className="video-manager-primary-actions">
          <a className="secondary-button" href={siteUrl('video-learning/index.html')} target="_blank" rel="noopener"><ExternalLink size={17} />会員サイトを開く</a>
          <button type="button" className="primary-button ink" onClick={onAdd}><Plus size={18} />動画を追加</button>
        </div>
      </div>

      <section className="video-infographic" aria-labelledby="video-infographic-title">
        <div className="video-infographic-ring">
          <svg viewBox="0 0 110 110" role="img" aria-label={`公開率 ${publishedPercent}％。${visibleItems.length}本中${publishedCount}本を公開中`}>
            <circle className="video-infographic-ring-track" cx="55" cy="55" r="45" />
            <circle
              className="video-infographic-ring-value"
              cx="55" cy="55" r="45"
              style={{ strokeDasharray: `${ringCircumference * publishedPercent / 100} ${ringCircumference}` }}
            />
          </svg>
          <div><strong><AnimatedNumber value={publishedPercent} reduced={reduced} />％</strong><span>公開率</span></div>
        </div>
        <div className="video-infographic-content">
          <div className="video-infographic-heading">
            <div><span>VIDEO CATALOG</span><h3 id="video-infographic-title">公開状況とリスト構成</h3></div>
            <p>{publishedCount} / {visibleItems.length} 本を公開中</p>
          </div>
          <div className="video-infographic-bars">
            {groupStats.map((group, index) => (
              <div className="video-infographic-row" key={group.id} style={{ '--group-index': index } as CSSProperties} data-count={group.count}>
                <div><span>{group.name}</span><strong>{group.count}本</strong></div>
                <div className="video-infographic-track" aria-hidden="true"><i style={{ transform: `scaleX(${visibleItems.length ? group.count / visibleItems.length : 0})` }} /></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="video-manager-layout">
        <section className="video-admin-catalog" aria-labelledby="video-admin-list-title">
          <div className="video-admin-catalog-heading">
            <div><ListVideo size={22} /><h3 id="video-admin-list-title">動画一覧</h3><span>{items.length}本</span></div>
            <p>同じリスト内で、上下の矢印から並び替えできます。</p>
          </div>
          <div className="video-admin-controls">
            <label className="video-admin-search"><Search size={17} /><span className="sr-only">動画を検索</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="動画名・URL・リストで検索" />{query && <button type="button" onClick={() => setQuery('')} aria-label="動画検索を消す"><X size={15} /></button>}</label>
            <label className="video-admin-filter"><span>表示リスト</span><select value={groupFilter} onChange={(event) => setGroupFilter(event.target.value)}><option value="all">すべてのリスト</option>{layout.groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}</select></label>
          </div>
          {orderingDisabled && <p className="video-admin-filter-note">並び替える場合は、検索とリストの絞り込みを解除してください。</p>}
          {filtered.length ? (
            <div className="video-admin-list" aria-live="polite">
              {filtered.map((item) => {
                const index = orderedItems.findIndex((entry) => entry.key === item.key)
                const previous = orderedItems[index - 1]
                const next = orderedItems[index + 1]
                return (
                  <article
                    className={`video-admin-item${recentKey === item.key ? ' is-list-updated' : ''}`}
                    key={item.key}
                    data-video-key={item.key}
                    style={{ '--video-index': Math.min(index, 8) } as CSSProperties}
                    onAnimationEnd={(event) => {
                      if (event.animationName === 'video-assignment-flash') setRecentKey('')
                    }}
                  >
                    <span className="video-admin-number">{String(index + 1).padStart(2, '0')}</span>
                    <div className="video-admin-item-main">
                      <div className="video-admin-badges"><span>{item.status}</span>{item.storyLabel && <span>{item.storyLabel}</span>}<span>{item.groupName}</span></div>
                      <h4>{item.title}</h4>
                      <p className="video-admin-url">{item.videoUrl}</p>
                      <label className="video-admin-assignment"><span>表示リスト</span><select value={item.group || 'library'} onChange={(event) => assignList(item, event.target.value)} aria-label={`『${item.title}』の表示リスト`}>{layout.groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}</select></label>
                    </div>
                    <div className="video-admin-item-actions">
                      <div className="video-admin-order-actions" aria-label={`『${item.title}』の並び替え`}>
                        <button type="button" onClick={() => moveVideo(item, -1)} disabled={orderingDisabled || !previous || previous.group !== item.group} aria-label={`『${item.title}』を上へ移動`}><ArrowUp size={18} /></button>
                        <button type="button" onClick={() => moveVideo(item, 1)} disabled={orderingDisabled || !next || next.group !== item.group} aria-label={`『${item.title}』を下へ移動`}><ArrowDown size={18} /></button>
                      </div>
                      {!item.fixed && <button type="button" className="manager-edit-button" onClick={() => onEdit(item.bookId)}><PenLine size={15} />内容を編集</button>}
                      {item.fixed && <small>このURLはシーン4で固定されています</small>}
                    </div>
                  </article>
                )
              })}
            </div>
          ) : (
            <div className="video-admin-empty"><ListVideo size={28} /><h4>条件に合う動画がありません</h4><p>検索語やリストの絞り込みを変更してください。</p><button type="button" className="secondary-button" onClick={() => { setQuery(''); setGroupFilter('all') }}>すべて表示</button></div>
          )}
        </section>

        <aside className="video-list-manager" aria-labelledby="video-list-manager-title">
          <div className="video-list-manager-heading"><FolderPlus size={21} /><div><h3 id="video-list-manager-title">表示リスト</h3><p>動画をテーマ別に分けられます。</p></div></div>
          <div className="video-default-lists">
            {layout.groups.filter((group) => group.id === 'story' || group.id === 'library').map((group) => <div key={group.id}><span>{group.name}</span><small>{orderedItems.filter((item) => item.group === group.id).length}本</small></div>)}
          </div>
          <form className="video-list-add" onSubmit={addList}>
            <label htmlFor="video-new-list">新しいリスト</label>
            <div><input id="video-new-list" value={newListName} onChange={(event) => setNewListName(event.target.value)} maxLength={60} placeholder="例：基礎講座" /><button type="submit" className="primary-button ink"><Plus size={16} />追加</button></div>
          </form>
          <div className="video-custom-list-editor">
            <label htmlFor="video-custom-list">カスタムリストを編集</label>
            <select id="video-custom-list" value={selectedListId} onChange={(event) => {
              setSelectedListId(event.target.value)
              setListName(customLists.find((group) => group.id === event.target.value)?.name || '')
            }}>
              <option value="">リストを選択</option>
              {customLists.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
            </select>
            {selectedList ? <>
              <form onSubmit={renameList} className="video-list-rename"><label htmlFor="video-list-name">リスト名</label><input id="video-list-name" value={listName} onChange={(event) => setListName(event.target.value)} maxLength={60} /><button type="submit" className="secondary-button">名前を保存</button></form>
              <button type="button" className="video-list-delete" onClick={deleteList}><Trash2 size={16} />このリストを削除</button>
            </> : <p>追加したリストの改名と削除ができます。削除しても動画自体は消えません。</p>}
          </div>
        </aside>
      </div>
      {error && <p className="video-manager-error" role="alert">{error}</p>}
      {message && <p key={layout.updatedAt} className="video-manager-message" role="status">{message}</p>}
      <p className="video-manager-storage">並び順とリスト分けは、このブラウザ内にのみ保存されます。動画の追加・公開は、既存の学びの登録内容と同じブラウザ保存を使用します。</p>
    </section>
  )
}
