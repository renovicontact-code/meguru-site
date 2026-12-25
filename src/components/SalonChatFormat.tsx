// チャットルームの書式：メッセージの表示（太字・伏字・見出し・小さな文字・メンション）と、
// 入力欄の書式ボタン・メンションの候補。文の読み取りは src/lib/salon-chat.ts。
// 表示は React の要素として組み立てる（HTML として差し込まない）。
import { Fragment, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode, RefObject } from 'react'
import { AtSign, Bold, EyeOff, Type } from 'lucide-react'
import { SALON_EVERYONE, SALON_MEMBERS, parseSalonMessage } from '../lib/salon-chat'
import type { SalonInline } from '../lib/salon-chat'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from './ui/dropdown-menu'
import './SalonChatFormat.css'

// ---------- 表示 ----------

function SalonSpoiler({ children }: { children: ReactNode }) {
  const [revealed, setRevealed] = useState(false)
  const reveal = () => setRevealed(true)
  if (revealed) {
    return <span className="salon-spoiler is-revealed"><span className="salon-spoiler-content">{children}</span></span>
  }
  return (
    <span
      className="salon-spoiler is-hidden"
      role="button"
      tabIndex={0}
      aria-label="伏字。押すと表示します"
      title="押すと表示"
      onClick={(event) => {
        event.stopPropagation()
        reveal()
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        event.stopPropagation()
        reveal()
      }}
    >
      <span className="salon-spoiler-content" aria-hidden="true">{children}</span>
    </span>
  )
}

function renderInline(nodes: SalonInline[], keyPrefix: string): ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`
    if (node.kind === 'text') return <Fragment key={key}>{node.text}</Fragment>
    if (node.kind === 'bold') return <strong key={key} className="salon-md-bold">{renderInline(node.children, key)}</strong>
    if (node.kind === 'spoiler') return <SalonSpoiler key={key}>{renderInline(node.children, key)}</SalonSpoiler>
    return (
      <span key={key} className={`salon-mention is-${node.target}`} title={node.target === 'everyone' ? 'ルームの全員へのメンション' : node.target === 'you' ? 'あなたへのメンション' : `${node.name}へのメンション`}>
        @{node.name}
      </span>
    )
  })
}

/** メッセージの本文。ふつうの行はまとめて一つの段落にし、見出しと小さな文字は行ごとに置く。 */
export function SalonMessageText({ text, selfName }: { text: string; selfName: string }) {
  const blocks = useMemo(() => parseSalonMessage(text, selfName), [text, selfName])
  const parts: ReactNode[] = []
  let lines: ReactNode[][] = []
  const flushLines = () => {
    if (!lines.length) return
    const key = `p-${parts.length}`
    parts.push(
      <p key={key}>
        {lines.map((line, index) => <Fragment key={index}>{index > 0 && '\n'}{line}</Fragment>)}
      </p>,
    )
    lines = []
  }
  blocks.forEach((block, index) => {
    const children = renderInline(block.children, `b${index}`)
    if (block.kind === 'line') {
      lines.push(children)
      return
    }
    flushLines()
    if (block.kind === 'subtext') {
      parts.push(<p key={`s-${index}`} className="salon-md-subtext">{children}</p>)
      return
    }
    const level = block.kind === 'h1' ? 3 : block.kind === 'h2' ? 4 : 5
    parts.push(<p key={`h-${index}`} className={`salon-md-heading is-${block.kind}`} role="heading" aria-level={level}>{children}</p>)
  })
  flushLines()
  return <div className="discord-message-text">{parts}</div>
}

// ---------- 入力欄 ----------

/** 入力欄の高さを、中身に合わせて（上限まで）伸ばす。
 *  空のときは1行の高さ（CSS の高さ）に戻す（案内の文字が長くても、欄は伸ばさない）。
 *  画面に出ていない間（右下のチャットを閉じている間など）は測れないので何もせず、幅が変わったら測り直す */
export function useAutoGrow(ref: RefObject<HTMLTextAreaElement | null>, value: string, maxHeight = 148) {
  const measure = useCallback(() => {
    const element = ref.current
    if (!element || !element.clientWidth) return
    if (!element.value) {
      element.style.height = ''
      element.style.overflowY = 'hidden'
      return
    }
    element.style.height = 'auto'
    const height = element.scrollHeight
    if (!height) {
      element.style.height = ''
      return
    }
    element.style.height = `${Math.min(maxHeight, height)}px`
    element.style.overflowY = height > maxHeight ? 'auto' : 'hidden'
  }, [ref, maxHeight])
  useLayoutEffect(() => { measure() }, [measure, value])
  useLayoutEffect(() => {
    const element = ref.current
    if (!element || typeof ResizeObserver === 'undefined') return
    let width = element.clientWidth
    const observer = new ResizeObserver(() => {
      if (element.clientWidth === width) return
      width = element.clientWidth
      measure()
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref, measure])
}

type Selection = { start: number; end: number }

function applyEdit(ref: RefObject<HTMLTextAreaElement | null>, next: string, selection: Selection, onChange: (value: string) => void, maxLength: number) {
  if (next.length > maxLength) return
  onChange(next)
  window.requestAnimationFrame(() => {
    const element = ref.current
    if (!element) return
    element.focus()
    element.setSelectionRange(selection.start, selection.end)
  })
}

/** 選んだ文字を記号で囲む（すでに囲まれていれば外す）。何も選んでいなければ、記号の間に入力位置を置く。 */
export function wrapSelection(ref: RefObject<HTMLTextAreaElement | null>, value: string, marker: string, onChange: (value: string) => void, maxLength: number) {
  const element = ref.current
  const start = element?.selectionStart ?? value.length
  const end = element?.selectionEnd ?? value.length
  const m = marker.length
  const selected = value.slice(start, end)
  if (start >= m && value.slice(start - m, start) === marker && value.slice(end, end + m) === marker) {
    applyEdit(ref, value.slice(0, start - m) + selected + value.slice(end + m), { start: start - m, end: end - m }, onChange, maxLength)
    return
  }
  if (selected.length >= m * 2 && selected.startsWith(marker) && selected.endsWith(marker)) {
    const inner = selected.slice(m, -m)
    applyEdit(ref, value.slice(0, start) + inner + value.slice(end), { start, end: start + inner.length }, onChange, maxLength)
    return
  }
  applyEdit(ref, value.slice(0, start) + marker + selected + marker + value.slice(end), { start: start + m, end: end + m }, onChange, maxLength)
}

export type SalonTextSize = 'h1' | 'h2' | 'h3' | 'normal' | 'subtext'
const SIZE_PREFIX: Record<SalonTextSize, string> = { h1: '# ', h2: '## ', h3: '### ', normal: '', subtext: '-# ' }

/** 入力位置のある行の頭に、文字サイズの記号を付ける（前の記号は付け替える） */
export function setLineSize(ref: RefObject<HTMLTextAreaElement | null>, value: string, size: SalonTextSize, onChange: (value: string) => void, maxLength: number) {
  const element = ref.current
  const start = element?.selectionStart ?? value.length
  const end = element?.selectionEnd ?? value.length
  const lineStart = value.lastIndexOf('\n', start - 1) + 1
  const nextBreak = value.indexOf('\n', start)
  const lineEnd = nextBreak === -1 ? value.length : nextBreak
  const line = value.slice(lineStart, lineEnd)
  const oldPrefix = /^(#{1,3}|-#) +/.exec(line)?.[0] ?? ''
  const prefix = SIZE_PREFIX[size]
  const delta = prefix.length - oldPrefix.length
  const shift = (position: number) => Math.max(lineStart + prefix.length, position + delta)
  applyEdit(ref, value.slice(0, lineStart) + prefix + line.slice(oldPrefix.length) + value.slice(lineEnd), { start: shift(start), end: shift(end) }, onChange, maxLength)
}

// ---------- メンションの候補 ----------

export type MentionOption = { key: string; insert: string; label: string; sub: string; avatar: string; everyone?: boolean }

function mentionOptions(query: string, selfName: string): MentionOption[] {
  const q = query.toLowerCase()
  const options: MentionOption[] = []
  if (!q || SALON_EVERYONE.startsWith(q) || '全員'.startsWith(query)) {
    options.push({ key: SALON_EVERYONE, insert: SALON_EVERYONE, label: '@everyone', sub: 'このルームの全員に知らせる', avatar: '全', everyone: true })
  }
  for (const member of SALON_MEMBERS) {
    if (member.name === selfName) continue
    if (q && !member.name.toLowerCase().includes(q)) continue
    options.push({ key: member.name, insert: member.name, label: member.name, sub: member.bot ? 'BOT' : 'メンバー', avatar: member.avatar })
  }
  return options.slice(0, 8)
}

type MentionState = { start: number; query: string; active: number }

const MENTION_BEFORE_CARET = /(^|[\s　])@([^\s　@]{0,24})$/

/** 「@」から始まる語を入力しているあいだ、メンションの候補を出す（↑↓で選び、Enter・Tabで決定、Escで閉じる） */
export function useMentionSuggest(ref: RefObject<HTMLTextAreaElement | null>, value: string, onChange: (value: string) => void, selfName: string, maxLength: number) {
  const [state, setState] = useState<MentionState | null>(null)
  // Esc で閉じた「@」の位置。同じ「@」のあいだは開き直さない（新しく「@」を打てば開く）
  const dismissedAt = useRef<number | null>(null)
  const options = useMemo(() => (state ? mentionOptions(state.query, selfName) : []), [state, selfName])
  const open = Boolean(state && options.length)
  const active = state ? Math.min(state.active, Math.max(0, options.length - 1)) : 0

  const sync = useCallback(() => {
    const element = ref.current
    if (!element || element.selectionStart !== element.selectionEnd) {
      setState(null)
      return
    }
    const caret = element.selectionStart
    const match = MENTION_BEFORE_CARET.exec(element.value.slice(0, caret))
    if (!match) {
      dismissedAt.current = null
      setState(null)
      return
    }
    const start = caret - match[2].length - 1
    if (dismissedAt.current === start) {
      setState(null)
      return
    }
    dismissedAt.current = null
    setState((current) => ({ start, query: match[2], active: current && current.start === start && current.query === match[2] ? current.active : 0 }))
  }, [ref])

  const choose = useCallback((option: MentionOption) => {
    const element = ref.current
    if (!state || !element) return
    const caret = element.selectionStart
    const insert = `@${option.insert} `
    const next = value.slice(0, state.start) + insert + value.slice(caret)
    setState(null)
    const position = state.start + insert.length
    applyEdit(ref, next, { start: position, end: position }, onChange, maxLength)
  }, [ref, state, value, onChange, maxLength])

  /** 書式ボタンの「@」：入力位置に @ を置いて候補を開く */
  const begin = useCallback(() => {
    const element = ref.current
    const start = element?.selectionStart ?? value.length
    const end = element?.selectionEnd ?? value.length
    const before = value.slice(0, start)
    const insert = before && !/[\s　]$/.test(before) ? ' @' : '@'
    const position = start + insert.length
    if (value.length - (end - start) + insert.length > maxLength) return
    onChange(before + insert + value.slice(end))
    window.requestAnimationFrame(() => {
      const target = ref.current
      if (!target) return
      target.focus()
      target.setSelectionRange(position, position)
      dismissedAt.current = null
      setState({ start: position - 1, query: '', active: 0 })
    })
  }, [ref, value, onChange, maxLength])

  /** 入力欄の onKeyDown の先頭で呼ぶ。候補の操作に使ったキーなら true を返す。 */
  const handleKeyDown = useCallback((event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (!open || !state || event.nativeEvent.isComposing) return false
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setState({ ...state, active: (active + step + options.length) % options.length })
      return true
    }
    if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault()
      choose(options[active])
      return true
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      dismissedAt.current = state.start
      setState(null)
      return true
    }
    return false
  }, [open, state, active, options, choose])

  return { open, options, active, sync, choose, begin, handleKeyDown, close: () => setState(null) }
}

export function MentionSuggestions({ id, suggest }: { id: string; suggest: ReturnType<typeof useMentionSuggest> }) {
  if (!suggest.open) return null
  return (
    <div className="salon-mention-suggest" role="listbox" id={id} aria-label="メンションする相手">
      <p className="salon-mention-suggest-title">メンション <small>↑↓で選び、Enterで決定</small></p>
      {suggest.options.map((option, index) => (
        <button
          type="button"
          role="option"
          id={`${id}-${index}`}
          key={option.key}
          aria-selected={index === suggest.active}
          className={`${index === suggest.active ? 'is-active' : ''}${option.everyone ? ' is-everyone' : ''}`}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => suggest.choose(option)}
        >
          <span className="salon-mention-suggest-avatar" aria-hidden="true">{option.avatar}</span>
          <strong>{option.label}</strong>
          <small>{option.sub}</small>
        </button>
      ))}
    </div>
  )
}

// ---------- 書式ボタン ----------

const SIZE_ITEMS: { size: SalonTextSize; label: string; syntax: string }[] = [
  { size: 'h1', label: '大きな見出し', syntax: '#' },
  { size: 'h2', label: '中くらいの見出し', syntax: '##' },
  { size: 'h3', label: '小さな見出し', syntax: '###' },
  { size: 'normal', label: '標準の文字', syntax: '' },
  { size: 'subtext', label: '小さな文字', syntax: '-#' },
]

export function SalonFormatToolbar({
  textareaRef,
  value,
  onChange,
  maxLength,
  onMention,
  disabled = false,
  hint,
  compact = false,
}: {
  textareaRef: RefObject<HTMLTextAreaElement | null>
  value: string
  onChange: (value: string) => void
  maxLength: number
  onMention?: () => void
  disabled?: boolean
  /** 右端の小さな案内（送っている間は、送信の様子に置き換える） */
  hint?: ReactNode
  compact?: boolean
}) {
  const keepFocus = (event: { preventDefault: () => void }) => event.preventDefault()
  return (
    <div className={`salon-format-toolbar${compact ? ' is-compact' : ''}`} role="toolbar" aria-label="文字の書式">
      <button
        type="button"
        onMouseDown={keepFocus}
        onClick={() => wrapSelection(textareaRef, value, '**', onChange, maxLength)}
        disabled={disabled}
        aria-label="太字にする（**文字** で囲む）"
        title="太字　**文字**（Ctrl／⌘＋B）"
      >
        <Bold size={15} strokeWidth={2.4} aria-hidden="true" />
      </button>
      <button
        type="button"
        onMouseDown={keepFocus}
        onClick={() => wrapSelection(textareaRef, value, '||', onChange, maxLength)}
        disabled={disabled}
        aria-label="伏字にする（||文字|| で囲む。押すと表示されます）"
        title="伏字　||文字||（押すと表示）"
      >
        <EyeOff size={15} strokeWidth={2} aria-hidden="true" />
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" onMouseDown={keepFocus} disabled={disabled} aria-label="文字の大きさを変える（行の頭に # を付ける）" title="文字の大きさ　# 大・## 中・### 小・-# 小さな文字">
            <Type size={15} strokeWidth={2} aria-hidden="true" />
            {!compact && <span>大きさ</span>}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          className="discord-message-menu salon-size-menu"
          align="start"
          side="top"
          sideOffset={6}
          collisionPadding={8}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            textareaRef.current?.focus()
          }}
        >
          <DropdownMenuLabel className="discord-message-menu-label">行の文字の大きさ</DropdownMenuLabel>
          {SIZE_ITEMS.map((item) => (
            <DropdownMenuItem
              key={item.size}
              className={`discord-message-menu-action salon-size-item is-${item.size}`}
              onSelect={() => setLineSize(textareaRef, value, item.size, onChange, maxLength)}
            >
              <span className="salon-size-sample">{item.label}</span>
              <kbd>{item.syntax || '記号なし'}</kbd>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {onMention && (
        <button type="button" onMouseDown={keepFocus} onClick={onMention} disabled={disabled} aria-label="メンションする（@で相手を選ぶ）" title="メンション　@everyone・@名前">
          <AtSign size={15} strokeWidth={2} aria-hidden="true" />
        </button>
      )}
      {hint && <small className="salon-format-hint" aria-live="polite">{hint}</small>}
    </div>
  )
}
