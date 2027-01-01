import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import * as Dialog from '@radix-ui/react-dialog'
import { ArrowRight, Plus, X } from 'lucide-react'
import { Sigil } from '../components/Artwork'
import { GENRES } from '../data'
import { useFocusBack } from '../hooks/useFocusBack'
import type { Book } from '../types'

// ひらいているページのテーマに、会員が言葉を書きこむ紙（ひとことと、その後の気づき）。本の上に重ねて出し、本のページ割りは動かさない。
// 書いた言葉は、一覧の記録と同じところに残り、本の「わたしの書きこみ」に刷られる。

/** 書くそばから残す。書きつづけていても、この間（ms）ごとに */
const SAVE_EVERY = 500

/** 書きかけの「気づき」（まだ追記していないもの）。窓を閉じても、このページをひらいているあいだは消えない */
const drafts = new Map<string, string>()

/** キーボードが出ているあいだ、紙をその上に置く（画面そのものの大きさは変わらないので、見えている範囲から計る） */
function useKeyboardRoom(box: HTMLElement | null) {
  useLayoutEffect(() => {
    const seen = window.visualViewport
    if (!box || !seen) return
    const fit = () => {
      box.style.setProperty('--br-keys', `${Math.max(0, Math.round(window.innerHeight - seen.offsetTop - seen.height))}px`)
      box.style.setProperty('--br-seen', `${Math.round(seen.height)}px`)
    }
    fit()
    seen.addEventListener('resize', fit)
    seen.addEventListener('scroll', fit)
    return () => { seen.removeEventListener('resize', fit); seen.removeEventListener('scroll', fit) }
  }, [box])
}

type Props = {
  /** ひらいたときに見えていたテーマ（見開きでは、二つのことがある） */
  themes: readonly Book[]
  container: HTMLElement | null
  onNote: (bookId: string, note: string) => void
  onReflect: (bookId: string, text: string) => void
  /** 「わたしの書きこみ」のページをひらく */
  onShow: (bookId: string) => void
  onClose: () => void
}

function Lines({ book, onNote, onReflect, onShow }: { book: Book } & Pick<Props, 'onNote' | 'onReflect' | 'onShow'>) {
  const [note, setNote] = useState(book.note ?? '')
  const [thought, setThought] = useState(() => drafts.get(book.id) ?? '')
  const timer = useRef(0)
  const latest = useRef({ note, saved: book.note ?? '', onNote })
  useEffect(() => { latest.current.onNote = onNote })
  const save = () => {
    window.clearTimeout(timer.current)
    timer.current = 0
    const { note: now, saved } = latest.current
    if (now === saved) return
    latest.current.saved = now
    latest.current.onNote(book.id, now)
  }
  const saveRef = useRef(save)
  useEffect(() => {
    // ほかの画面やアプリへ移るときは、この場で端末に残すところまで終える（ページがなくなると、あとの処理は動かない）。
    // 記録を送るところ（account-sync.js）も同じ合図で動くので、先に残す
    const keep = () => saveRef.current()
    const leave = () => flushSync(keep)
    window.addEventListener('pagehide', leave, true)
    window.addEventListener('visibilitychange', leave, true)
    return () => { keep(); window.removeEventListener('pagehide', leave, true); window.removeEventListener('visibilitychange', leave, true) }
  }, [])
  const append = () => {
    if (!thought.trim()) return
    onReflect(book.id, thought.trim())
    drafts.delete(book.id)
    setThought('')
  }
  const written = Boolean(note.trim() || book.reflections.some((item) => item.text.trim()))
  return (
    <>
      {written && <button type="button" className="br-read" data-sfx="none" onClick={() => { save(); onShow(book.id) }}>書きこみを読む<ArrowRight size={14} aria-hidden="true" /></button>}
      <div className="br-field">
        <label htmlFor="br-note">自分の気づきを一言残す<span>任意</span></label>
        <textarea
          id="br-note"
          rows={3}
          maxLength={500}
          value={note}
          placeholder="読んで感じたことや、あとで思い出したいことを書けます"
          onChange={(event) => {
            setNote(event.target.value)
            latest.current.note = event.target.value
            if (!timer.current) timer.current = window.setTimeout(save, SAVE_EVERY)
          }}
          onBlur={save}
        />
        <small>書くそばから残ります（ページ獲得の条件ではありません）。</small>
      </div>
      <div className="br-field">
        <label htmlFor="br-thought">その後の気づきを追記する<span>任意</span></label>
        <textarea
          id="br-thought"
          rows={2}
          maxLength={1000}
          value={thought}
          placeholder="思い出したことや、試してみたこと"
          onChange={(event) => { setThought(event.target.value); if (event.target.value) drafts.set(book.id, event.target.value); else drafts.delete(book.id) }}
        />
      </div>
      <button type="button" className="br-add" data-sfx="none" disabled={!thought.trim()} onClick={append}><Plus size={16} aria-hidden="true" />この学びに追記</button>
    </>
  )
}

export default function WritingSheet({ themes, container, onNote, onReflect, onShow, onClose }: Props) {
  const [chosen, setChosen] = useState(themes[0]?.id)
  const [box, setBox] = useState<HTMLElement | null>(null)
  useKeyboardRoom(box)
  // 開いただけでは、キーボードを出さない（欄ではなく、紙を選ぶ）
  const focus = useFocusBack('.br-tool.is-write', true)
  const book = themes.find((item) => item.id === chosen) ?? themes[0]
  if (!book) return null
  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) onClose() }}>
      <Dialog.Portal container={container}>
        <Dialog.Overlay className="br-veil" />
        <Dialog.Content
          ref={setBox}
          className="br-sheet"
          aria-describedby={undefined}
          {...focus}
        >
          <Dialog.Title>書きこむ</Dialog.Title>
          <Dialog.Close className="br-sheet-close" aria-label="書きこむ紙を閉じる"><X size={20} /></Dialog.Close>
          <div className="br-sheet-themes" role={themes.length > 1 ? 'group' : undefined} aria-label={themes.length > 1 ? 'どちらのページに書くか' : undefined}>
            {themes.map((item) => {
              const name = <><Sigil genre={item.genre} size={15} /><span>{item.title}</span></>
              const style = { color: GENRES[item.genre].color }
              return themes.length > 1
                ? <button key={item.id} type="button" aria-pressed={item === book} style={style} onClick={() => setChosen(item.id)}>{name}</button>
                : <p key={item.id} style={style}>{name}</p>
            })}
          </div>
          <Lines key={book.id} book={book} onNote={onNote} onReflect={onReflect} onShow={onShow} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
