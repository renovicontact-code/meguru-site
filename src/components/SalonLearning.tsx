import { siteUrl } from '@/lib/site-root'
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, FormEvent, KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent, RefObject } from 'react'
import {
  ArrowDown,
  ArrowLeft,
  AtSign,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  CircleHelp,
  Clock3,
  Eye,
  Feather,
  Megaphone,
  MoreHorizontal,
  Newspaper,
  Pencil,
  Plus,
  Radio,
  Reply,
  Send,
  Maximize2,
  Minimize2,
  Settings2,
  SmilePlus,
  Trash2,
  UsersRound,
  Vote,
  X,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { GenreId } from '../lib/data'
import type { EchoAvatar } from '../lib/echo'
import type { SalonProfile } from '../lib/salon-profile'
import { isZoomed } from '../hooks/use-still-screen'
import { getActiveSalonRole, salonAvatarSrc, salonRoleNameStyle } from '../lib/salon-profile'
import SalonAvatarPicker from './SalonAvatarPicker'
import { playSalonRoomSound } from '../lib/sound'
import type { SalonRoomSound } from '../lib/sound'
import { SALON_CHAT_BACKDROP, SALON_ROOMS, SALON_SEED_MESSAGES, markSalonRoomSeen, salonChatUnread, salonChatUnreadMentions, salonChatUnreadMessages, salonMentionsYou, salonPlainText } from '../lib/salon-chat'
import type { ChatMessage, ChatPoll, PollMode, SalonRoomId } from '../lib/salon-chat'
import { MentionSuggestions, SalonFormatToolbar, SalonMessageText, useAutoGrow, useMentionSuggest, wrapSelection } from './SalonChatFormat'
import { FluidSceneArtwork } from './Sanctuary'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from './ui/context-menu'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu'

export type SalonLearningDraft = {
  genre: GenreId
  title: string
  source: string
}

type SalonContent = {
  id: string
  title: string
  subtitle: string
  minutes: number
  summary: string
  points: string[]
}

type RoomId = SalonRoomId

type SalonRoom = {
  id: RoomId
  name: string
  shortName: string
  topic: string
  icon: LucideIcon
}

type MessageTarget = {
  roomId: RoomId
  messageId: string
}

type MessageMenuState = {
  messageId: string
  kind: 'context' | 'dropdown'
}

const CONTENTS: SalonContent[] = [
  {
    id: 'compound-time',
    title: '複利は、時間を味方にする',
    subtitle: '利益が利益を生む仕組みを、短い例で確かめる',
    minutes: 6,
    summary: '利息や利益を次の元本に加えると、時間の経過とともに増え方が変わります。短期の結果だけでなく、続ける時間にも目を向けるコンテンツです。',
    points: ['利益が次の元本に加える仕組み', '長く続けるほど複利が育つこと', '増え方だけでなくリスクも確認すること'],
  },
  {
    id: 'spread-risk',
    title: '分散して、一つの値動きに振り回されない',
    subtitle: '資産・地域・時間を分けるという考え方',
    minutes: 8,
    summary: '同じものに集中せず、値動きの異なる対象へ分ける分散の考え方を学びます。損失をなくす仕組みではなく、一つの出来事への影響を抑える考え方です。',
    points: ['投資対象を一つに集中しない', '値動きの異なる対象を組み合わせる', '購入する時間を分ける方法もある'],
  },
  {
    id: 'steady-investing',
    title: '積立は、買うタイミングを分ける',
    subtitle: '予測し続けるより、仕組みとして続ける',
    minutes: 5,
    summary: '毎月など一定の間隔で購入する積立を取り上げます。高いときも低いときも買うため、平均購入単価が平準化される一方、下落が続けば損失も生じます。',
    points: ['定期的に購入してタイミングを分ける', '価格に応じて購入量が変わる', '元本が保証されるわけではない'],
  },
  {
    id: 'emergency-fund',
    title: '投資の前に、生活の安心を確保する',
    subtitle: '急な出費と投資のお金を分けて考える',
    minutes: 7,
    summary: '病気や失業など、予期しない出来事に備える生活防衛資金について学びます。すぐに使うお金と、長い時間をかけるお金を分ける視点を持ちます。',
    points: ['生活費と投資資金を分ける', '急な出費に備える現金を確保する', '必要な備えは人によって異なる'],
  },
  {
    id: 'long-term-risk',
    title: '長期投資でも、リスクはなくならない',
    subtitle: '値下がりと付き合うために、投資前に決めること',
    minutes: 9,
    summary: '長く持つことだけで安心とは限りません。どの程度の値下がりなら生活や気持ちを保てるか、投資の目的や期間と一緒に考えるコンテンツです。',
    points: ['長期でも元本割れの可能性がある', '目的と使う時期を先に決める', '許容できる値動きを確認する'],
  },
]

// サロンのルーム一覧（上から表示される順。名前と表示例の会話は src/lib/salon-chat.ts）。
const ROOM_ICONS: Record<RoomId, LucideIcon> = {
  announce: Megaphone,
  news: Newspaper,
  share: CheckCircle2,
  quiz: CircleHelp,
  radio: Radio,
  murmur: Feather,
}
const ROOMS: SalonRoom[] = SALON_ROOMS.map((room) => ({ ...room, icon: ROOM_ICONS[room.id] }))

const REACTION_EMOJIS = ['👍', '❤️', '😂', '🎉', '🙏', '✨'] as const

// メッセージの文字数の上限（書式の記号も含む）
const MESSAGE_MAX_LENGTH = 1000

const messagePreview = (message: ChatMessage, selfName: string) => message.poll ? `投票：${message.poll.question}` : salonPlainText(message.text, selfName)

// 指で操作する端末（スマホ）では、Enter は改行にして、送るボタンで送る。
const enterSendsMessage = () => !window.matchMedia('(pointer: coarse)').matches

// Ctrl／⌘＋B で、選んだ文字を太字にする
const formatShortcut = (event: ReactKeyboardEvent<HTMLTextAreaElement>, ref: RefObject<HTMLTextAreaElement | null>, value: string, onChange: (value: string) => void) => {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== 'b') return false
  event.preventDefault()
  wrapSelection(ref, value, '**', onChange, MESSAGE_MAX_LENGTH)
  return true
}

const toDateTimeLocalValue = (date: Date) => {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return localDate.toISOString().slice(0, 16)
}

const defaultPollDeadline = () => toDateTimeLocalValue(new Date(Date.now() + 24 * 60 * 60 * 1000))

const pollDeadlineFormatter = new Intl.DateTimeFormat('ja-JP', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

function SalonPollCard({ poll, now, onVote }: { poll: ChatPoll; now: number; onVote: (optionIds: string[]) => void }) {
  const expired = Date.parse(poll.deadline) <= now
  const hasVoted = poll.viewerVotes.length > 0
  const [editing, setEditing] = useState(false)
  const [selection, setSelection] = useState<string[]>(poll.viewerVotes)
  const showResults = expired || (hasVoted && !editing)
  const totalSelections = poll.options.reduce((total, option) => total + (poll.viewerVotes.includes(option.id) ? 1 : 0), 0)

  useEffect(() => {
    if (expired) setEditing(false)
  }, [expired])

  const toggleOption = (optionId: string) => {
    setSelection((current) => {
      if (poll.mode === 'single') return [optionId]
      return current.includes(optionId)
        ? current.filter((id) => id !== optionId)
        : [...current, optionId]
    })
  }

  const submitVote = (event: FormEvent) => {
    event.preventDefault()
    if (!selection.length || expired) return
    onVote(selection)
    setEditing(false)
  }

  return (
    <section className={`discord-poll-card ${expired ? 'is-expired' : ''}`} aria-label={`投票：${poll.question}`}>
      <div className="discord-poll-card-heading">
        <span className="discord-poll-label"><Vote size={15} strokeWidth={1.7} aria-hidden="true" />投票</span>
        <span className="discord-poll-mode">{poll.mode === 'single' ? '1つだけ選択' : '複数選択可'}</span>
      </div>
      <h3>{poll.question}</h3>
      <div className="discord-poll-deadline">
        <Clock3 size={13} aria-hidden="true" />
        <span>投票期日：{pollDeadlineFormatter.format(new Date(poll.deadline))}</span>
        {expired && <strong>締め切り</strong>}
      </div>

      {showResults ? (
        <>
          <div className="discord-poll-results" role="list" aria-label="投票結果">
            {poll.options.map((option) => {
              const votes = poll.viewerVotes.includes(option.id) ? 1 : 0
              const percent = totalSelections ? Math.round((votes / totalSelections) * 100) : 0
              const selectedByViewer = poll.viewerVotes.includes(option.id)
              return (
                <div className={`discord-poll-result ${selectedByViewer ? 'is-selected' : ''}`} key={option.id} role="listitem">
                  <span className="discord-poll-result-bar" aria-hidden="true"><i style={{ transform: `scaleX(${percent / 100})` }} /></span>
                  <span className="discord-poll-result-copy">
                    <span>{selectedByViewer && <Check size={13} aria-label="あなたの投票" />}{option.text}</span>
                    <strong>{votes}票・{percent}％</strong>
                  </span>
                </div>
              )
            })}
          </div>
          <div className="discord-poll-result-footer">
            <span><UsersRound size={14} aria-hidden="true" />{hasVoted ? 1 : 0}人が投票・{totalSelections}選択</span>
            {!expired && hasVoted && (
              <button type="button" onClick={() => { setSelection(poll.viewerVotes); setEditing(true) }}>投票を変更</button>
            )}
            {expired && <small>投票は締め切られました</small>}
          </div>
        </>
      ) : (
        <form className="discord-poll-vote-form" onSubmit={submitVote}>
          {editing && <p className="discord-poll-editing-label">投票内容を変更しています。</p>}
          <div className="discord-poll-options" role="group" aria-label="投票の選択肢">
            {poll.options.map((option) => {
              const checked = selection.includes(option.id)
              return (
                <label className={checked ? 'is-selected' : ''} key={option.id}>
                  <input
                    type={poll.mode === 'single' ? 'radio' : 'checkbox'}
                    name={`poll-${poll.id}`}
                    checked={checked}
                    onChange={() => toggleOption(option.id)}
                  />
                  <span className="discord-poll-option-control" aria-hidden="true">{checked && <Check size={13} />}</span>
                  <span>{option.text}</span>
                </label>
              )
            })}
          </div>
          <div className="discord-poll-vote-actions">
            {editing && <button type="button" className="is-cancel" onClick={() => { setSelection(poll.viewerVotes); setEditing(false) }}>変更をやめる</button>}
            <button type="submit" disabled={!selection.length}>{hasVoted ? '変更を保存' : '投票する'}</button>
          </div>
        </form>
      )}
    </section>
  )
}

type SalonLearningProps = {
  reduced: boolean
  soundOn: boolean
  salonProfile: SalonProfile
  echoAvatar: EchoAvatar
  onSalonProfileChange: (profile: SalonProfile) => void
  onOpenSettings: () => void
  onClose: () => void
  onComplete: (draft: SalonLearningDraft) => void
  /** どの画面からも開ける小窓（右下のボタン）の中で開くとき：「すみかへ戻る」は「閉じる」に、学びの書をつくる入口と設定は出さない */
  embedded?: boolean
  /** 小窓の外（通知）から、開くルームを指定する。nonce を変えると同じルームでも開きなおす */
  requestedRoom?: { id: SalonRoomId; nonce: number } | null
  /** 小窓をパソコンで開いているとき：右上に「全画面／元のサイズ」と「閉じる」を並べる（スマホは左上の「閉じる」だけ） */
  windowControls?: { full: boolean; onToggleFull: () => void } | null
}

export default function SalonLearning({ reduced, soundOn, salonProfile, echoAvatar, onSalonProfileChange, onOpenSettings, onClose, onComplete, embedded = false, requestedRoom = null, windowControls = null }: SalonLearningProps) {
  // スワイプのネイティブリスナーからも最新の設定で鳴らせるよう、ref経由で読む。
  const soundOnRef = useRef(soundOn)
  soundOnRef.current = soundOn
  const playSound = (kind: SalonRoomSound) => {
    playSalonRoomSound(soundOnRef.current, kind)
  }
  // ネイティブタッチリスナーは登録時のクロージャを参照するため、最新値はref経由で読む。
  const mobileViewRef = useRef<'rooms' | 'chat'>('rooms')
  const [selectedRoomId, setSelectedRoomId] = useState<RoomId>('share')
  const [learningMode, setLearningMode] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [messages, setMessages] = useState<Record<RoomId, ChatMessage[]>>(SALON_SEED_MESSAGES)
  const [reactionPickerFor, setReactionPickerFor] = useState<string | null>(null)
  const [messageMenu, setMessageMenu] = useState<MessageMenuState | null>(null)
  const [replyTarget, setReplyTarget] = useState<MessageTarget | null>(null)
  const [editingMessage, setEditingMessage] = useState<MessageTarget | null>(null)
  const [editDraft, setEditDraft] = useState('')
  const [editError, setEditError] = useState('')
  const [pollComposerOpen, setPollComposerOpen] = useState(false)
  const [pollQuestion, setPollQuestion] = useState('')
  const [pollOptions, setPollOptions] = useState(['', ''])
  const [pollMode, setPollMode] = useState<PollMode>('single')
  const [pollDeadline, setPollDeadline] = useState(defaultPollDeadline)
  const [pollFormError, setPollFormError] = useState('')
  const [pollNow, setPollNow] = useState(() => Date.now())
  const [draft, setDraft] = useState('')
  const [sendPhase, setSendPhase] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [mobileView, setMobileView] = useState<'rooms' | 'chat'>('rooms')
  mobileViewRef.current = mobileView
  const [dragOffset, setDragOffset] = useState(0)
  const [isSwipeDragging, setIsSwipeDragging] = useState(false)
  const [isSwipeOut, setIsSwipeOut] = useState(false)
  // スマホの幅で、一覧から会話が右から左へすべり込んでいる途中か
  const [roomEntering, setRoomEntering] = useState(false)
  const swipeOutTimer = useRef<number | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const messageScrollRef = useRef<HTMLDivElement>(null)
  // 最新（いちばん下）から離れて読んでいるか。離れているあいだ、右上に「最新のチャットへ」を出す
  const [awayFromLatest, setAwayFromLatest] = useState(false)
  const chatHeaderRef = useRef<HTMLElement>(null)
  const chatSectionRef = useRef<HTMLElement>(null)
  const pollQuestionRef = useRef<HTMLTextAreaElement>(null)
  const composerInputRef = useRef<HTMLTextAreaElement>(null)
  const editTextareaRef = useRef<HTMLTextAreaElement>(null)
  const messageMenuActionRef = useRef<'reply' | 'edit' | null>(null)
  const swipeStart = useRef<{ x: number; y: number; pointerId: number } | null>(null)
  const sendTimers = useRef<number[]>([])
  const selectedRoom = ROOMS.find((room) => room.id === selectedRoomId) ?? ROOMS[0]
  const SelectedRoomIcon = selectedRoom.icon
  const selected = CONTENTS.find((content) => content.id === selectedId) ?? null
  const roomMessages = messages[selectedRoomId]
  const hasPolls = Object.values(messages).some((room) => room.some((message) => Boolean(message.poll)))
  const replyMessage = replyTarget?.roomId === selectedRoomId
    ? roomMessages.find((message) => message.id === replyTarget.messageId) ?? null
    : null
  const activeSalonRole = getActiveSalonRole(salonProfile)
  const salonDisplayName = salonProfile.displayName.trim() || 'あなた'
  const selfAvatarSrc = salonAvatarSrc(salonProfile, echoAvatar.src)
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false)
  const messageAuthor = (message: ChatMessage) => message.tone === 'self' ? salonDisplayName : message.author
  // 入力欄：書式ボタン・メンションの候補・高さの自動調整（送るメッセージと、編集中のメッセージ）
  const composerSuggest = useMentionSuggest(composerInputRef, draft, setDraft, salonDisplayName, MESSAGE_MAX_LENGTH)
  const changeEditDraft = (value: string) => {
    setEditDraft(value)
    setEditError('')
  }
  const editSuggest = useMentionSuggest(editTextareaRef, editDraft, changeEditDraft, salonDisplayName, MESSAGE_MAX_LENGTH)
  useAutoGrow(composerInputRef, draft)
  const [composerHint] = useState(() => (enterSendsMessage() ? 'Enterで送信・Shift＋Enterで改行' : '改行して、送るボタンで送信'))
  // 未読：開いたルームの表示例を既読にし、ルーム一覧に未読の印と、自分あてのメンションの数を出す
  const [unreadVersion, setUnreadVersion] = useState(0)
  // 開いたルームの、まだ見ていなかった最初のメッセージと、その件数（「ここから未読（3件）」の線に出す）
  const [firstUnseen, setFirstUnseen] = useState<{ roomId: RoomId; messageId: string; count: number } | null>(null)
  const unreadRooms = useMemo(() => salonChatUnread(salonDisplayName).rooms, [unreadVersion, salonDisplayName])
  const unreadMentions = useMemo(() => salonChatUnreadMentions(salonDisplayName), [unreadVersion, salonDisplayName])

  useEffect(() => {
    if (!hasPolls) return
    setPollNow(Date.now())
    const timer = window.setInterval(() => setPollNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [hasPolls])

  useEffect(() => {
    // 未読があるルームを開いたときは、いちばん下ではなく「ここから未読」の線を上に出す（下の useLayoutEffect）。
    // 未読は、このあとの effect で既読にするので、ここではまだ残っている
    if (!learningMode && salonChatUnreadMessages(salonDisplayName).some((message) => message.roomId === selectedRoomId)) return
    messagesEndRef.current?.scrollIntoView({ block: 'end' })
  }, [selectedRoomId, roomMessages.length])

  useEffect(() => {
    setReactionPickerFor(null)
    setMessageMenu(null)
    setReplyTarget(null)
    setEditingMessage(null)
    setEditDraft('')
    setEditError('')
    setPollComposerOpen(false)
  }, [selectedRoomId, learningMode])

  useEffect(() => {
    if (learningMode) return
    // スマホでルーム一覧を見ているあいだは、まだ既読にしない
    if (mobileView !== 'chat' && window.matchMedia('(max-width: 700px)').matches) return
    const unseen = salonChatUnreadMessages(salonDisplayName).filter((message) => message.roomId === selectedRoomId)
    setFirstUnseen(unseen.length ? { roomId: selectedRoomId, messageId: unseen[0].messageId, count: unseen.length } : null)
    markSalonRoomSeen(selectedRoomId)
    setUnreadVersion((version) => version + 1)
  }, [selectedRoomId, mobileView, learningMode, salonDisplayName])

  // 未読があるルームを開いたとき：「ここから未読」の線をメッセージ欄のいちばん上に出し、そこから下を読めるようにする
  useLayoutEffect(() => {
    if (learningMode || firstUnseen?.roomId !== selectedRoomId) return
    const scroller = messageScrollRef.current
    const divider = scroller?.querySelector<HTMLElement>('.discord-new-divider')
    if (!scroller || !divider) return
    // 線は出てくるときに少し動く（アニメーション）ので、見た目の位置ではなく、並びの位置（offsetTop）で合わせる。
    // メッセージ欄は position: relative（SalonChatFormat.css）なので、offsetTop はメッセージ欄の中での位置
    scroller.scrollTop = Math.max(0, divider.offsetTop - 6)
    setAwayFromLatest(scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight > 120)
  }, [firstUnseen, selectedRoomId, learningMode])

  // ルームを変えたら、「最新のチャットへ」はいったん隠す（開いたルームの位置で、もう一度判断する）
  useEffect(() => { setAwayFromLatest(false) }, [selectedRoomId, learningMode])

  const updateAwayFromLatest = () => {
    const scroller = messageScrollRef.current
    if (!scroller) return
    const away = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight > 120
    setAwayFromLatest((current) => (current === away ? current : away))
  }

  const jumpToLatest = () => {
    const scroller = messageScrollRef.current
    if (!scroller) return
    scroller.scrollTo({ top: scroller.scrollHeight, behavior: reduced ? 'auto' : 'smooth' })
    setAwayFromLatest(false)
  }

  useEffect(() => {
    if (!editingMessage) return
    const frame = window.requestAnimationFrame(() => {
      const textarea = editTextareaRef.current
      if (!textarea) return
      textarea.focus()
      textarea.setSelectionRange(textarea.value.length, textarea.value.length)
      textarea.closest('form')?.scrollIntoView({ block: 'nearest' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [editingMessage])

  useEffect(() => {
    if (!reactionPickerFor) return
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(`reaction-picker-${reactionPickerFor}`)?.scrollIntoView({
        block: 'nearest',
        behavior: reduced ? 'auto' : 'smooth',
      })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [reactionPickerFor, reduced])

  useEffect(() => {
    if (!reactionPickerFor) return
    const closeOnOutsidePress = (event: PointerEvent) => {
      const target = event.target
      if (target instanceof Element && target.closest(`[data-reaction-message="${reactionPickerFor}"]`)) return
      setReactionPickerFor(null)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // 押した Esc はここで使った（チャットの小窓では、小窓まで閉じない）
      event.preventDefault()
      const messageId = reactionPickerFor
      setReactionPickerFor(null)
      window.requestAnimationFrame(() => {
        document.querySelector<HTMLButtonElement>(`[data-reaction-trigger="${messageId}"]`)?.focus()
      })
    }
    document.addEventListener('pointerdown', closeOnOutsidePress)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePress)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [reactionPickerFor])

  useEffect(() => {
    if (reduced) return
    chatHeaderRef.current?.animate(
      [
        { opacity: 0, transform: 'translateY(-8px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ],
      { duration: 220, easing: 'cubic-bezier(0.76, 0, 0.24, 1)' },
    )
  }, [selectedRoomId, reduced])

  useEffect(() => () => {
    sendTimers.current.forEach((timer) => window.clearTimeout(timer))
  }, [])

  const complete = (content: SalonContent) => {
    onComplete({
      genre: 'financial',
      title: content.title,
      source: `めぐるマネーサロン「${content.title}」`,
    })
  }

  const sendMessage = (event: FormEvent) => {
    event.preventDefault()
    const text = draft.trim()
    if (!text || sendPhase === 'sending') return
    const roomId = selectedRoomId
    const replyTo = replyTarget?.roomId === roomId ? replyTarget.messageId : undefined
    const localMessage: ChatMessage = {
      id: `local-${Date.now()}`,
      author: salonDisplayName,
      avatar: '自',
      time: '今',
      text,
      tone: 'self',
      replyTo,
    }
    playSound('send')
    setSendPhase('sending')
    sendTimers.current.push(window.setTimeout(() => {
      setMessages((current) => ({
        ...current,
        [roomId]: [...current[roomId], localMessage],
      }))
      if (replyTo) {
        setReplyTarget((current) => current?.roomId === roomId && current.messageId === replyTo ? null : current)
      }
      setDraft('')
      setSendPhase('sent')
      sendTimers.current.push(window.setTimeout(() => setSendPhase('idle'), 1100))
    }, 360))
  }

  const updatePollOption = (index: number, value: string) => {
    setPollOptions((current) => current.map((option, optionIndex) => optionIndex === index ? value : option))
    setPollFormError('')
  }

  const createPoll = (event: FormEvent) => {
    event.preventDefault()
    const question = pollQuestion.trim()
    const options = pollOptions.map((option) => option.trim()).filter(Boolean)
    const deadline = new Date(pollDeadline)
    if (!question) {
      setPollFormError('質問を入力してください。')
      return
    }
    if (options.length < 2) {
      setPollFormError('選択肢を2つ以上入力してください。')
      return
    }
    if (new Set(options).size !== options.length) {
      setPollFormError('同じ選択肢が重複しています。内容を変えてください。')
      return
    }
    if (!pollDeadline || Number.isNaN(deadline.getTime()) || deadline.getTime() <= Date.now()) {
      setPollFormError('投票期日は現在より後の日時を設定してください。')
      return
    }

    const roomId = selectedRoomId
    const pollId = `poll-${Date.now()}`
    const localPollMessage: ChatMessage = {
      id: `local-${pollId}`,
      author: salonDisplayName,
      avatar: '自',
      time: '今',
      text: '投票を作成しました。',
      tone: 'self',
      poll: {
        id: pollId,
        question,
        mode: pollMode,
        deadline: deadline.toISOString(),
        options: options.map((text, index) => ({ id: `${pollId}-option-${index}`, text })),
        viewerVotes: [],
      },
    }
    playSound('send')
    setMessages((current) => ({
      ...current,
      [roomId]: [...current[roomId], localPollMessage],
    }))
    setPollComposerOpen(false)
    setPollQuestion('')
    setPollOptions(['', ''])
    setPollMode('single')
    setPollDeadline(defaultPollDeadline())
    setPollFormError('')
    setPollNow(Date.now())
  }

  const voteOnPoll = (messageId: string, pollId: string, optionIds: string[]) => {
    const roomId = selectedRoomId
    setMessages((current) => ({
      ...current,
      [roomId]: current[roomId].map((message) => {
        if (message.id !== messageId || message.poll?.id !== pollId) return message
        const poll = message.poll
        if (Date.parse(poll.deadline) <= Date.now()) return message
        const validVotes = [...new Set(optionIds)].filter((optionId) => poll.options.some((option) => option.id === optionId))
        const viewerVotes = poll.mode === 'single' ? validVotes.slice(0, 1) : validVotes
        if (!viewerVotes.length) return message
        return { ...message, poll: { ...poll, viewerVotes } }
      }),
    }))
    setPollNow(Date.now())
  }

  const toggleReaction = (messageId: string, emoji: string) => {
    playSound('react')
    const roomId = selectedRoomId
    setMessages((current) => ({
      ...current,
      [roomId]: current[roomId].map((message) => {
        if (message.id !== messageId) return message
        const reactions = message.reactions ?? []
        const existing = reactions.find((reaction) => reaction.emoji === emoji)
        const nextReactions = existing
          ? reactions
            .map((reaction) => reaction.emoji === emoji
              ? {
                ...reaction,
                count: reaction.count + (reaction.reacted ? -1 : 1),
                reacted: !reaction.reacted,
              }
              : reaction)
            .filter((reaction) => reaction.count > 0)
          : [...reactions, { emoji, count: 1, reacted: true }]
        return { ...message, reactions: nextReactions }
      }),
    }))
    setReactionPickerFor(null)
  }

  const handleMessageMenuOpenChange = (messageId: string, kind: MessageMenuState['kind'], open: boolean) => {
    if (open) {
      messageMenuActionRef.current = null
      setMessageMenu({ messageId, kind })
      setReactionPickerFor(null)
      // 長押しでメニューが開いたら、その指の移動をルームへ戻るスワイプへ引き継がない。
      swipeStart.current = null
      setIsSwipeDragging(false)
      setDragOffset(0)
      return
    }
    setMessageMenu((current) => current?.messageId === messageId && current.kind === kind ? null : current)
  }

  const startReply = (message: ChatMessage) => {
    messageMenuActionRef.current = 'reply'
    setMessageMenu(null)
    setReactionPickerFor(null)
    setEditingMessage(null)
    setEditDraft('')
    setEditError('')
    setReplyTarget({ roomId: selectedRoomId, messageId: message.id })
  }

  const cancelEdit = () => {
    const target = editingMessage
    setEditingMessage(null)
    setEditDraft('')
    setEditError('')
    if (target) {
      window.requestAnimationFrame(() => {
        document.querySelector<HTMLButtonElement>(`[data-message-menu-trigger="${target.messageId}"]`)?.focus()
      })
    }
  }

  const startEdit = (message: ChatMessage) => {
    if (message.tone !== 'self') return
    messageMenuActionRef.current = 'edit'
    setMessageMenu(null)
    setReactionPickerFor(null)
    setReplyTarget(null)
    setEditingMessage({ roomId: selectedRoomId, messageId: message.id })
    setEditDraft(message.text)
    setEditError('')
  }

  const saveEdit = () => {
    if (!editingMessage) return
    const text = editDraft.trim()
    if (!text) {
      setEditError('メッセージを入力してください。')
      return
    }
    const target = messages[editingMessage.roomId].find((message) => message.id === editingMessage.messageId)
    if (!target || target.tone !== 'self') {
      cancelEdit()
      return
    }
    if (target.text !== text) {
      setMessages((current) => ({
        ...current,
        [editingMessage.roomId]: current[editingMessage.roomId].map((message) => (
          message.id === editingMessage.messageId && message.tone === 'self'
            ? { ...message, text, edited: true }
            : message
        )),
      }))
    }
    cancelEdit()
  }

  const handleMenuCloseAutoFocus = (event: Event) => {
    const action = messageMenuActionRef.current
    if (!action) return
    event.preventDefault()
    messageMenuActionRef.current = null
    window.requestAnimationFrame(() => {
      if (action === 'reply') composerInputRef.current?.focus()
      if (action === 'edit') editTextareaRef.current?.focus()
    })
  }

  const slidesRooms = () => !reduced && window.matchMedia('(max-width: 700px)').matches

  const openRoom = (roomId: RoomId, slide = true) => {
    // 同じルームをもう一度押しただけのとき（PC）は鳴らさない
    if (roomId !== selectedRoomId || mobileViewRef.current !== 'chat') playSound('open')
    if (swipeOutTimer.current) {
      window.clearTimeout(swipeOutTimer.current)
      swipeOutTimer.current = null
    }
    setSelectedRoomId(roomId)
    setDragOffset(0)
    setIsSwipeDragging(false)
    setIsSwipeOut(false)
    setRoomEntering(slide && mobileViewRef.current === 'rooms' && slidesRooms())
    setReactionPickerFor(null)
    setMessageMenu(null)
    setReplyTarget(null)
    setEditingMessage(null)
    setEditDraft('')
    setEditError('')
    setMobileView('chat')
  }

  // 小窓の外の通知から開いたとき：そのルームを開く（小窓ごと右から出てくるので、ルームは重ねて動かさない）
  const openRoomRef = useRef(openRoom)
  openRoomRef.current = openRoom
  useEffect(() => {
    if (!requestedRoom || !ROOMS.some((room) => room.id === requestedRoom.id)) return
    setLearningMode(false)
    openRoomRef.current(requestedRoom.id, false)
  }, [requestedRoom])

  const closeMobileRoom = () => {
    playSound('back')
    if (swipeOutTimer.current) {
      window.clearTimeout(swipeOutTimer.current)
      swipeOutTimer.current = null
    }
    setRoomEntering(false)
    setDragOffset(0)
    setIsSwipeDragging(false)
    setIsSwipeOut(false)
    setReactionPickerFor(null)
    setMessageMenu(null)
    setReplyTarget(null)
    setEditingMessage(null)
    setEditDraft('')
    setEditError('')
    if (slidesRooms()) slideRoomOut()
    else setMobileView('rooms')
  }

  // 会話が右へ抜けて、一覧へ戻る（戻るボタンと、右へのスライドで同じ動き）
  const slideRoomOut = () => {
    setIsSwipeOut(true)
    if (swipeOutTimer.current) window.clearTimeout(swipeOutTimer.current)
    swipeOutTimer.current = window.setTimeout(() => {
      setMobileView('rooms')
      setIsSwipeOut(false)
      setDragOffset(0)
      swipeOutTimer.current = null
    }, 260)
  }

  const SWIPE_COMMIT_PX = 96

  const handleSwipeStart = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerType !== 'touch' && event.pointerType !== 'pen') return
    // 一覧へ抜けている途中の指は、もうルームのスライドに使わない。拡大しているあいだの指は、見るところを動かす
    if (swipeOutTimer.current || isZoomed()) return
    swipeStart.current = { x: event.clientX, y: event.clientY, pointerId: event.pointerId }
  }

  const updateDrag = (clientX: number, clientY: number) => {
    const start = swipeStart.current
    if (!start) return false
    const dx = clientX - start.x
    const dy = clientY - start.y
    if (dx > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      setRoomEntering(false)
      setIsSwipeDragging(true)
      setDragOffset(Math.min(dx, window.innerWidth))
      return true
    }
    if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx) * 1.2) {
      setIsSwipeDragging(false)
      setDragOffset(0)
    }
    return false
  }

  const finishSwipe = (clientX: number, clientY: number) => {
    const start = swipeStart.current
    swipeStart.current = null
    if (!start) return
    const dx = clientX - start.x
    const dy = clientY - start.y
    const committed = dx > SWIPE_COMMIT_PX && Math.abs(dx) > Math.abs(dy) * 1.2
    setIsSwipeDragging(false)
    if (committed && mobileViewRef.current === 'chat') {
      // コミット: 右へスライドアウトしてからルーム一覧に戻る
      playSound('back')
      slideRoomOut()
    } else {
      // コミットしない: CSS遷移で元の位置に滑らかに戻る
      setDragOffset(0)
    }
    void dy
  }

  const handleSwipeMove = (event: ReactPointerEvent<HTMLElement>) => {
    const start = swipeStart.current
    if (!start || start.pointerId !== event.pointerId) return
    updateDrag(event.clientX, event.clientY)
  }

  const handleSwipeEnd = (event: ReactPointerEvent<HTMLElement>) => {
    const start = swipeStart.current
    if (!start || start.pointerId !== event.pointerId) return
    finishSwipe(event.clientX, event.clientY)
  }

  const handleSwipeCancel = () => {
    if (!swipeStart.current) return
    swipeStart.current = null
    setIsSwipeDragging(false)
    setDragOffset(0)
    setIsSwipeOut(false)
    if (swipeOutTimer.current) {
      window.clearTimeout(swipeOutTimer.current)
      swipeOutTimer.current = null
    }
  }

  useEffect(() => () => {
    if (swipeOutTimer.current) window.clearTimeout(swipeOutTimer.current)
  }, [])

  useEffect(() => {
    const element = chatSectionRef.current
    if (!element) return
    const touchStart = (event: TouchEvent) => {
      // 2本目の指が増えたとき（拡大）と、拡大しているあいだは、スライドにしない
      if (event.touches.length !== 1 || isZoomed()) { handleSwipeCancel(); return }
      const touch = event.touches[0]
      if (!touch || swipeOutTimer.current) return
      swipeStart.current = { x: touch.clientX, y: touch.clientY, pointerId: touch.identifier }
    }
    const touchMove = (event: TouchEvent) => {
      const touch = event.touches[0]
      if (!touch || !event.cancelable) return
      if (updateDrag(touch.clientX, touch.clientY)) event.preventDefault()
    }
    const touchEnd = (event: TouchEvent) => {
      const touch = event.changedTouches[0]
      if (!touch) return
      finishSwipe(touch.clientX, touch.clientY)
    }
    element.addEventListener('touchstart', touchStart, { passive: true })
    element.addEventListener('touchmove', touchMove, { passive: false })
    element.addEventListener('touchend', touchEnd, { passive: true })
    element.addEventListener('touchcancel', handleSwipeCancel)
    return () => {
      element.removeEventListener('touchstart', touchStart)
      element.removeEventListener('touchmove', touchMove)
      element.removeEventListener('touchend', touchEnd)
      element.removeEventListener('touchcancel', handleSwipeCancel)
    }
  }, [learningMode])

  return (
    <main className={`dragon-salon ${learningMode ? 'is-learning' : 'is-room-lobby is-discord-salon'}${embedded ? ' is-embedded' : ''}${embedded && windowControls ? ' has-window-controls' : ''}${windowControls?.full ? ' is-window-full' : ''}`} aria-labelledby="dragon-salon-title">
      <FluidSceneArtwork
        className="dragon-salon-backdrop"
        landscapeSrc={siteUrl(SALON_CHAT_BACKDROP)}
        portraitSrc={siteUrl(SALON_CHAT_BACKDROP)}
        objectPositionX={50}
      />
      <header className="dragon-salon-header">
        {learningMode ? (
          <button type="button" className="back-button" onClick={() => { playSound('back'); setLearningMode(false); setMobileView('rooms') }}><ArrowLeft size={18} /> ルーム一覧へ戻る</button>
        ) : (
          embedded ? (
            windowControls ? null : <button type="button" className="back-button dragon-salon-close" onClick={() => { playSound('back'); onClose() }} aria-label="チャットを閉じて、元の画面に戻る"><X size={18} aria-hidden="true" /> 閉じる</button>
          ) : (
            <button type="button" className="back-button" onClick={() => { playSound('back'); onClose() }}><ArrowLeft size={18} /> すみかへ戻る</button>
          )
        )}
        <span id="dragon-salon-title">{learningMode ? 'めぐるマネーサロン' : 'チャットルーム'}</span>
        {embedded && windowControls && !learningMode && (
          <div className="dragon-salon-window" role="group" aria-label="チャットの窓">
            <button
              type="button"
              className="dragon-salon-window-button dragon-salon-full"
              onClick={windowControls.onToggleFull}
              aria-label={windowControls.full ? 'チャットを元のサイズに戻す' : 'チャットを全画面で表示する'}
              title={windowControls.full ? '元のサイズに戻す' : '全画面で表示'}
            >
              {windowControls.full ? <Minimize2 size={17} aria-hidden="true" /> : <Maximize2 size={17} aria-hidden="true" />}
              <span>{windowControls.full ? '元のサイズ' : '全画面'}</span>
            </button>
            <button
              type="button"
              className="dragon-salon-window-button dragon-salon-close is-window-close"
              onClick={() => { playSound('back'); onClose() }}
              aria-label="チャットを閉じて、元の画面に戻る"
              title="閉じる（Esc）"
            >
              <X size={18} aria-hidden="true" /><span>閉じる</span>
            </button>
          </div>
        )}
        {!embedded && (
          <button type="button" className="dragon-salon-settings" onClick={onOpenSettings} aria-label="サロンの名前とアイコンを設定" title="名前・ロール・アイコン設定">
            <Settings2 size={18} strokeWidth={1.7} aria-hidden="true" /><span>名前・アイコン</span>
          </button>
        )}
      </header>

      {learningMode ? (
        <div className="dragon-salon-layout">
          <section className="dragon-salon-index" aria-label="学習コンテンツ一覧">
            <div className="dragon-salon-heading">
              <span>THE LEARNING LIBRARY</span>
              <h1 id="dragon-salon-title">学びの書をつくる</h1>
              <p>気になるコンテンツを選び、要点を読んだあと、自分の言葉で学びの書に綴じてください。</p>
            </div>
            <div className="dragon-salon-content-list">
              {CONTENTS.map((content, index) => (
                <button
                  type="button"
                  key={content.id}
                  className={`dragon-salon-content-row ${selectedId === content.id ? 'is-selected' : ''}`}
                  onClick={() => setSelectedId(content.id)}
                  aria-pressed={selectedId === content.id}
                >
                  <span className="dragon-salon-number">{String(index + 1).padStart(2, '0')}</span>
                  <span className="dragon-salon-content-copy">
                    <strong>{content.title}</strong>
                    <small>{content.subtitle}</small>
                  </span>
                  <span className="dragon-salon-duration"><Clock3 size={14} /> 約{content.minutes}分</span>
                  <ArrowRight size={18} />
                </button>
              ))}
            </div>
          </section>

          <aside className={`dragon-salon-detail ${selected ? 'has-selection' : ''}`} aria-live="polite">
            {selected ? (
              <>
                <span className="dragon-salon-detail-label"><Eye size={16} /> コンテンツの要点</span>
                <h2>{selected.title}</h2>
                <p>{selected.summary}</p>
                <ul>
                  {selected.points.map((point) => <li key={point}><Check size={15} /> <span>{point}</span></li>)}
                </ul>
                <p className="dragon-salon-simulation-note">この試作では動画は再生されません。この要点を読み、コンテンツを一つ見た体で次へ進みます。</p>
                <button type="button" className="primary-light-button dragon-salon-complete" onClick={() => complete(selected)}>
                  <BookOpen size={18} /> 要点を読んだので、自分の言葉で書く <ArrowRight size={17} />
                </button>
              </>
            ) : (
              <div className="dragon-salon-empty">
                <BookOpen size={30} strokeWidth={1.2} />
                <p>左の一覧から、学ぶコンテンツを一つ選んでください。</p>
              </div>
            )}
          </aside>
        </div>
      ) : (
        <div
          className="discord-salon-shell"
          data-mobile-view={mobileView}
          data-room-reveal={isSwipeDragging || isSwipeOut || roomEntering ? 'true' : 'false'}
        >
          <aside className="discord-channel-sidebar">
            <nav className="discord-channel-nav" aria-label="サロンのルーム一覧">
              {ROOMS.map((room, index) => {
                const Icon = room.icon
                const selected = room.id === selectedRoomId
                const unread = unreadRooms[room.id] ?? 0
                const mentions = unreadMentions[room.id] ?? 0
                const unreadLabel = unread ? `、新着${unread}件${mentions ? `（あなたへのメンション${mentions}件）` : ''}` : ''
                return (
                  <button
                    type="button"
                    key={room.id}
                    className={`${selected ? 'is-selected' : ''}${unread ? ' has-unread' : ''}${mentions ? ' has-mention' : ''}`}
                    style={{ '--channel-index': index } as CSSProperties}
                    onClick={() => openRoom(room.id)}
                    aria-pressed={selected}
                    aria-label={`${room.shortName}${unreadLabel}`}
                    disabled={sendPhase === 'sending'}
                  >
                    <Icon className="discord-channel-leading-icon" size={17} strokeWidth={1.5} aria-hidden="true" />
                    <span>{room.shortName}</span>
                    {unread ? (
                      // 未読の数。自分あてのメンションがあるときは、数の左に＠の印をつける（数は未読の数のまま）
                      <span className={`discord-channel-unread${mentions ? ' has-mention' : ''}`} aria-hidden="true">
                        {mentions ? <span className="discord-channel-at"><AtSign size={11} strokeWidth={2.6} /></span> : null}
                        <span className="discord-channel-count"><small>新着</small>{unread > 99 ? '99+' : unread}</span>
                      </span>
                    ) : (
                      <span className="discord-channel-dot" aria-hidden="true" />
                    )}
                  </button>
                )
              })}
            </nav>
            <button
              type="button"
              className="discord-local-user"
              onClick={() => setAvatarPickerOpen(true)}
              aria-haspopup="dialog"
              aria-label={`${salonDisplayName}のアバターを変える`}
            >
              <span className="discord-avatar is-self">
                <img src={selfAvatarSrc} alt="" />
                <span className="discord-avatar-edit" aria-hidden="true"><Pencil size={9} strokeWidth={2.6} /></span>
              </span>
              <div><strong>{salonDisplayName}</strong><small>アバターを変える</small></div>
            </button>
          </aside>

          <section
            className={`discord-chat${isSwipeDragging ? ' is-dragging' : ''}${isSwipeOut ? ' is-dragging-out' : ''}${roomEntering ? ' is-room-entering' : ''}`}
            onAnimationEnd={(event) => { if (event.animationName === 'mobileChatEnter') setRoomEntering(false) }}
            ref={chatSectionRef}
            aria-label={`${selectedRoom.name}のチャット`}
            aria-busy={sendPhase === 'sending'}
            style={{
        transform:
          mobileView === 'chat' && !isSwipeOut ? `translateX(${dragOffset}px)` : undefined,
      }}
            onPointerDown={handleSwipeStart}
            onPointerMove={handleSwipeMove}
            onPointerUp={handleSwipeEnd}
            onPointerCancel={handleSwipeCancel}
          >
            <header className="discord-chat-header" ref={chatHeaderRef}>
              <button type="button" className="discord-mobile-back" onClick={closeMobileRoom} aria-label="ルーム一覧へ戻る"><ArrowLeft size={18} /></button>
              <div className="discord-chat-title">
                <SelectedRoomIcon size={20} strokeWidth={1.6} aria-hidden="true" />
                <strong>{selectedRoom.shortName}</strong>
                <span>{selectedRoom.topic}</span>
              </div>
              <span className="discord-sample-badge"><UsersRound size={15} /> サンプル</span>
            </header>

            <div className="discord-message-pane">
            {awayFromLatest && (
              <button type="button" className="discord-jump-latest" onClick={jumpToLatest}>
                <ArrowDown size={14} strokeWidth={2.2} aria-hidden="true" />
                最新のチャットへ
              </button>
            )}
            <div className="discord-message-scroll" key={selectedRoomId} ref={messageScrollRef} onScroll={updateAwayFromLatest} role="log" aria-live="polite" aria-label={`${selectedRoom.name}のチャット履歴`}>
              <div className="discord-conversation-start">
                <span>集いの部屋 / {selectedRoom.shortName}</span>
                <h2>{selectedRoom.name}へようこそ</h2>
                <p>{selectedRoom.topic}です。ここからがルームの始まりです。</p>
                <small className="discord-swipe-hint">右にスワイプでルーム一覧へ戻ります。</small>
              </div>
              <div className="discord-date-divider"><span>表示例の会話</span></div>
              {roomMessages.map((message, index) => {
                const isReactionPickerOpen = reactionPickerFor === message.id
                const isMessageMenuOpen = messageMenu?.messageId === message.id
                const isEditing = editingMessage?.roomId === selectedRoomId && editingMessage.messageId === message.id
                const replySource = message.replyTo
                  ? roomMessages.find((candidate) => candidate.id === message.replyTo) ?? null
                  : null
                const author = messageAuthor(message)
                const salonRole = message.tone === 'self' ? activeSalonRole : null
                const mentionsYou = message.tone !== 'self' && salonMentionsYou(message.text, salonDisplayName)
                const showNewDivider = firstUnseen?.roomId === selectedRoomId && firstUnseen.messageId === message.id
                return (
                  <Fragment key={message.id}>
                  {showNewDivider && <div className="discord-new-divider" role="separator" aria-label={`ここから未読、新着${firstUnseen.count}件`}><span>ここから未読（{firstUnseen.count}件）</span></div>}
                  <ContextMenu
                    onOpenChange={(open) => handleMessageMenuOpenChange(message.id, 'context', open)}
                  >
                    <ContextMenuTrigger asChild disabled={isEditing}>
                      <article
                        className={`discord-message ${message.id.startsWith('local-') ? 'is-new-local' : ''} ${mentionsYou ? 'is-mentioning-you' : ''} ${message.reactions?.length ? 'has-reactions' : ''} ${isReactionPickerOpen ? 'is-reaction-picker-open' : ''} ${isMessageMenuOpen ? 'is-message-menu-open' : ''} ${isEditing ? 'is-editing' : ''}`}
                        key={message.id}
                        data-reaction-message={message.id}
                        data-message-id={message.id}
                        tabIndex={-1}
                        onContextMenuCapture={(event) => {
                          const target = event.target
                          if (target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]')) {
                            // テキスト編集時はOS標準の切り取り・貼り付けメニューを優先する。
                            event.stopPropagation()
                          }
                        }}
                        style={{ '--message-index': Math.min(index, 8) } as CSSProperties}
                      >
                    <span className={`discord-avatar is-${message.tone}`}>
                      {message.tone === 'self' ? <img src={selfAvatarSrc} alt="" /> : message.avatar}
                    </span>
                    <div className="discord-message-body">
                      <div className="discord-message-meta">
                        <strong
                          className={`is-${message.tone}${salonRole ? ` salon-role-name is-${salonRole.style}` : ''}`}
                          style={salonRole ? salonRoleNameStyle(salonRole) : undefined}
                          data-role-style={salonRole?.style}
                        >{author}</strong>
                        {salonRole?.icon && (
                          <img className="discord-role-icon" src={salonRole.icon} alt={`${salonRole.name}のロール画像`} title={salonRole.name} />
                        )}
                        {message.bot && <span className="discord-bot-tag">BOT</span>}
                        <time>{message.time}</time>
                        {message.edited && <span className="discord-edited-label">編集済み</span>}
                        <div className="discord-reaction-tools">
                          <button
                            type="button"
                            className="discord-reaction-trigger"
                            data-reaction-trigger={message.id}
                            onClick={() => {
                              setMessageMenu(null)
                              setReactionPickerFor((current) => current === message.id ? null : message.id)
                            }}
                            aria-expanded={isReactionPickerOpen}
                            aria-controls={isReactionPickerOpen ? `reaction-picker-${message.id}` : undefined}
                            aria-label={isReactionPickerOpen ? '絵文字リアクションの選択を閉じる' : `${author}のメッセージに絵文字リアクションを追加する`}
                            title="絵文字でリアクション"
                          >
                            <SmilePlus size={17} strokeWidth={1.7} aria-hidden="true" />
                          </button>
                          <DropdownMenu
                            open={isMessageMenuOpen && messageMenu.kind === 'dropdown'}
                            onOpenChange={(open) => handleMessageMenuOpenChange(message.id, 'dropdown', open)}
                          >
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                className="discord-message-menu-trigger"
                                data-message-menu-trigger={message.id}
                                disabled={isEditing}
                                aria-label={`${author}のメッセージ操作を開く`}
                                title="返信・編集・リアクション"
                              >
                                <MoreHorizontal size={18} strokeWidth={1.8} aria-hidden="true" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent
                              className="discord-message-menu"
                              align="end"
                              sideOffset={6}
                              collisionPadding={8}
                              avoidCollisions={true}
                              aria-label={`${author}のメッセージ操作`}
                              onCloseAutoFocus={handleMenuCloseAutoFocus}
                            >
                              <DropdownMenuLabel className="discord-message-menu-label">リアクション</DropdownMenuLabel>
                              <div className="discord-message-menu-emoji-grid">
                                {REACTION_EMOJIS.map((emoji) => {
                                  const reacted = message.reactions?.some((reaction) => reaction.emoji === emoji && reaction.reacted) ?? false
                                  return (
                                    <DropdownMenuItem
                                      key={emoji}
                                      className={`discord-message-menu-emoji ${reacted ? 'is-reacted' : ''}`}
                                      onSelect={() => toggleReaction(message.id, emoji)}
                                      aria-label={reacted ? `${emoji}リアクションを取り消す` : `${emoji}でリアクションする`}
                                    >
                                      <span aria-hidden="true">{emoji}</span>
                                    </DropdownMenuItem>
                                  )
                                })}
                              </div>
                              <DropdownMenuSeparator className="discord-message-menu-separator" />
                              <DropdownMenuItem className="discord-message-menu-action" onSelect={() => startReply(message)}>
                                <Reply size={17} aria-hidden="true" />返信
                              </DropdownMenuItem>
                              {message.tone === 'self' && (
                                <DropdownMenuItem className="discord-message-menu-action" onSelect={() => startEdit(message)}>
                                  <Pencil size={16} aria-hidden="true" />メッセージを編集
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </div>
                      {message.replyTo && (
                        <div className="discord-reply-quote">
                          <Reply size={14} strokeWidth={1.8} aria-hidden="true" />
                          <div>
                            <strong>{replySource ? `${messageAuthor(replySource)}への返信` : '元のメッセージへの返信'}</strong>
                            <span>{replySource ? messagePreview(replySource, salonDisplayName) : '元のメッセージが見つかりません。'}</span>
                          </div>
                        </div>
                      )}
                      {isEditing ? (
                        <form
                          className="discord-message-edit-form"
                          onSubmit={(event) => { event.preventDefault(); saveEdit() }}
                        >
                          <label htmlFor={`edit-message-${message.id}`}>メッセージを編集</label>
                          <SalonFormatToolbar
                            textareaRef={editTextareaRef}
                            value={editDraft}
                            onChange={changeEditDraft}
                            maxLength={MESSAGE_MAX_LENGTH}
                            onMention={editSuggest.begin}
                            compact
                          />
                          <div className="salon-mention-anchor">
                          <MentionSuggestions id={`edit-mention-${message.id}`} suggest={editSuggest} />
                          <textarea
                            id={`edit-message-${message.id}`}
                            ref={editTextareaRef}
                            value={editDraft}
                            onChange={(event) => { changeEditDraft(event.target.value); editSuggest.sync() }}
                            onSelect={editSuggest.sync}
                            onBlur={editSuggest.close}
                            role="combobox"
                            aria-autocomplete="list"
                            aria-expanded={editSuggest.open}
                            aria-controls={editSuggest.open ? `edit-mention-${message.id}` : undefined}
                            aria-activedescendant={editSuggest.open ? `edit-mention-${message.id}-${editSuggest.active}` : undefined}
                            onKeyDown={(event) => {
                              if (editSuggest.handleKeyDown(event)) return
                              if (formatShortcut(event, editTextareaRef, editDraft, changeEditDraft)) return
                              if (event.key === 'Escape') {
                                event.preventDefault()
                                event.stopPropagation()
                                cancelEdit()
                                return
                              }
                              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                                event.preventDefault()
                                saveEdit()
                              }
                            }}
                            rows={3}
                            maxLength={MESSAGE_MAX_LENGTH}
                            aria-describedby={`edit-message-help-${message.id}`}
                            aria-invalid={Boolean(editError)}
                          />
                          </div>
                          <div className="discord-message-edit-footer">
                            <small id={`edit-message-help-${message.id}`}>Enterで保存・Shift＋Enterで改行・Escで取消</small>
                            <div>
                              <button type="button" className="is-cancel" onClick={cancelEdit}>キャンセル</button>
                              <button type="submit"><Check size={14} aria-hidden="true" />保存</button>
                            </div>
                          </div>
                          {editError && <p className="discord-message-edit-error" role="alert">{editError}</p>}
                        </form>
                      ) : <SalonMessageText text={message.text} selfName={salonDisplayName} />}
                      {message.embed && (
                        <div className="discord-message-embed">
                          <strong>{message.embed.title}</strong>
                          <p>{message.embed.text}</p>
                        </div>
                      )}
                      {message.poll && (
                        <SalonPollCard
                          key={message.poll.id}
                          poll={message.poll}
                          now={pollNow}
                          onVote={(optionIds) => voteOnPoll(message.id, message.poll!.id, optionIds)}
                        />
                      )}
                      {message.reactions && message.reactions.length > 0 && (
                        <div className="discord-reaction-list" role="group" aria-label="メッセージのリアクション">
                          {message.reactions.map((reaction) => (
                            <button
                              type="button"
                              className={`discord-reaction-chip ${reaction.reacted ? 'is-reacted' : ''}`}
                              key={reaction.emoji}
                              onClick={() => toggleReaction(message.id, reaction.emoji)}
                              aria-pressed={reaction.reacted}
                              aria-label={`${reaction.emoji}、${reaction.count}件。${reaction.reacted ? '自分のリアクションを取り消す' : '同じ絵文字でリアクションする'}`}
                              title={reaction.reacted ? 'リアクションを取り消す' : '同じ絵文字でリアクション'}
                            >
                              <span aria-hidden="true">{reaction.emoji}</span>
                              <span>{reaction.count}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {isReactionPickerOpen && (
                        <div
                          className="discord-reaction-picker"
                          id={`reaction-picker-${message.id}`}
                          role="group"
                          aria-label={`${author}のメッセージに送る絵文字リアクション`}
                        >
                          {REACTION_EMOJIS.map((emoji) => {
                            const reacted = message.reactions?.some((reaction) => reaction.emoji === emoji && reaction.reacted) ?? false
                            return (
                              <button
                                type="button"
                                key={emoji}
                                className={reacted ? 'is-reacted' : ''}
                                onClick={() => toggleReaction(message.id, emoji)}
                                aria-pressed={reacted}
                                aria-label={reacted ? `${emoji}リアクションを取り消す` : `${emoji}でリアクションする`}
                              >
                                <span aria-hidden="true">{emoji}</span>
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>
                      </article>
                    </ContextMenuTrigger>
                    <ContextMenuContent
                      className="discord-message-menu"
                      collisionPadding={8}
                      avoidCollisions={true}
                      aria-label={`${author}のメッセージ操作`}
                      onCloseAutoFocus={handleMenuCloseAutoFocus}
                    >
                      <ContextMenuLabel className="discord-message-menu-label">リアクション</ContextMenuLabel>
                      <div className="discord-message-menu-emoji-grid">
                        {REACTION_EMOJIS.map((emoji) => {
                          const reacted = message.reactions?.some((reaction) => reaction.emoji === emoji && reaction.reacted) ?? false
                          return (
                            <ContextMenuItem
                              key={emoji}
                              className={`discord-message-menu-emoji ${reacted ? 'is-reacted' : ''}`}
                              onSelect={() => toggleReaction(message.id, emoji)}
                              aria-label={reacted ? `${emoji}リアクションを取り消す` : `${emoji}でリアクションする`}
                            >
                              <span aria-hidden="true">{emoji}</span>
                            </ContextMenuItem>
                          )
                        })}
                      </div>
                      <ContextMenuSeparator className="discord-message-menu-separator" />
                      <ContextMenuItem className="discord-message-menu-action" onSelect={() => startReply(message)}>
                        <Reply size={17} aria-hidden="true" />返信
                      </ContextMenuItem>
                      {message.tone === 'self' && (
                        <ContextMenuItem className="discord-message-menu-action" onSelect={() => startEdit(message)}>
                          <Pencil size={16} aria-hidden="true" />メッセージを編集
                        </ContextMenuItem>
                      )}
                    </ContextMenuContent>
                  </ContextMenu>
                  </Fragment>
                )
              })}
              {selectedRoom.id === 'share' && !embedded && (
                <div className="discord-learning-embed">
                  <BookOpen size={24} strokeWidth={1.4} aria-hidden="true" />
                  <div><strong>学びの書をつくる</strong><p>コンテンツの要点を読んで、自分の言葉で綴じます。</p></div>
                  <button type="button" onClick={() => { playSound('open'); setLearningMode(true) }}>開く <ArrowUpRight size={16} /></button>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
            </div>

            <div className="discord-composer-area">
              {replyMessage && (
                <div className="discord-composer-reply" aria-label={`${messageAuthor(replyMessage)}へ返信中`}>
                  <Reply size={16} strokeWidth={1.8} aria-hidden="true" />
                  <div>
                    <strong>{messageAuthor(replyMessage)}へ返信</strong>
                    <span>{messagePreview(replyMessage, salonDisplayName)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setReplyTarget(null)
                      composerInputRef.current?.focus()
                    }}
                    aria-label="返信をやめる"
                    title="返信をやめる"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>
              )}
              <MentionSuggestions id="composer-mention-list" suggest={composerSuggest} />
              <SalonFormatToolbar
                textareaRef={composerInputRef}
                value={draft}
                onChange={setDraft}
                maxLength={MESSAGE_MAX_LENGTH}
                onMention={composerSuggest.begin}
                disabled={sendPhase === 'sending'}
                hint={sendPhase === 'sending' ? (
                  <span className="discord-send-feedback is-sending"><i /><i /><i />画面に追加しています</span>
                ) : sendPhase === 'sent' ? (
                  <span className="discord-send-feedback is-sent"><Check size={12} />この画面に追加しました</span>
                ) : composerHint}
              />
              <form className={`discord-composer is-${sendPhase}`} onSubmit={sendMessage}>
                <button
                  type="button"
                  className="discord-poll-create-trigger"
                  onClick={() => { setPollFormError(''); setPollComposerOpen(true) }}
                  disabled={sendPhase === 'sending'}
                  aria-label="投票を作成する"
                  title="投票を作成"
                >
                  <Vote size={18} strokeWidth={1.7} aria-hidden="true" />
                </button>
                <textarea
                  ref={composerInputRef}
                  value={draft}
                  rows={1}
                  onChange={(event) => { setDraft(event.target.value); composerSuggest.sync() }}
                  onSelect={composerSuggest.sync}
                  onBlur={composerSuggest.close}
                  onKeyDown={(event) => {
                    if (composerSuggest.handleKeyDown(event)) return
                    if (formatShortcut(event, composerInputRef, draft, setDraft)) return
                    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && enterSendsMessage()) {
                      event.preventDefault()
                      event.currentTarget.form?.requestSubmit()
                    }
                  }}
                  placeholder="メッセージを入力"
                  aria-label={`${selectedRoom.name}へメッセージを送る`}
                  role="combobox"
                  aria-autocomplete="list"
                  aria-expanded={composerSuggest.open}
                  aria-controls={composerSuggest.open ? 'composer-mention-list' : undefined}
                  aria-activedescendant={composerSuggest.open ? `composer-mention-list-${composerSuggest.active}` : undefined}
                  maxLength={MESSAGE_MAX_LENGTH}
                  readOnly={sendPhase === 'sending'}
                />
                <button type="submit" className={sendPhase === 'sending' ? 'is-sending' : ''} aria-label="この画面にメッセージを追加する" disabled={!draft.trim() || sendPhase === 'sending'}>
                  {sendPhase === 'sent' ? <Check size={18} /> : <Send size={18} />}
                </button>
              </form>
            </div>
          </section>
        </div>
      )}

      <Dialog open={avatarPickerOpen} onOpenChange={setAvatarPickerOpen}>
        <DialogContent
          className="discord-poll-dialog discord-avatar-dialog"
          overlayClassName="discord-poll-dialog-overlay"
          showCloseButton={false}
        >
          <DialogHeader className="discord-poll-dialog-header">
            <div>
              <DialogTitle>
                <span className="discord-avatar is-self discord-avatar-dialog-current"><img src={selfAvatarSrc} alt="" /></span>
                アバターを変える
              </DialogTitle>
              <DialogDescription>チャットで名前の横に出るアイコンです。はじめは、いまのエコーの姿です。一度出会ったエコーは、進化したあとも選べます。</DialogDescription>
            </div>
            <button type="button" className="discord-poll-dialog-close" onClick={() => setAvatarPickerOpen(false)} aria-label="アバターの選択を閉じる">
              <X size={19} aria-hidden="true" />
            </button>
          </DialogHeader>
          <SalonAvatarPicker profile={salonProfile} echoAvatar={echoAvatar} onChange={onSalonProfileChange} />
          <div className="discord-poll-create-actions discord-avatar-dialog-actions">
            <button type="button" onClick={() => setAvatarPickerOpen(false)}><Check size={16} aria-hidden="true" />決定</button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={pollComposerOpen} onOpenChange={setPollComposerOpen}>
        <DialogContent
          className="discord-poll-dialog"
          overlayClassName="discord-poll-dialog-overlay"
          showCloseButton={false}
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            pollQuestionRef.current?.focus()
          }}
        >
          <DialogHeader className="discord-poll-dialog-header">
            <div>
              <DialogTitle><Vote size={20} strokeWidth={1.6} aria-hidden="true" />投票を作成</DialogTitle>
              <DialogDescription>質問と選択肢を設定し、{selectedRoom.shortName}に投票を追加します。</DialogDescription>
            </div>
            <button type="button" className="discord-poll-dialog-close" onClick={() => setPollComposerOpen(false)} aria-label="投票作成を閉じる">
              <X size={19} aria-hidden="true" />
            </button>
          </DialogHeader>

          <form className="discord-poll-create-form" onSubmit={createPoll} noValidate>
            <label className="discord-poll-field">
              <span>質問 <small>必須・200文字まで</small></span>
              <textarea
                ref={pollQuestionRef}
                value={pollQuestion}
                onChange={(event) => { setPollQuestion(event.target.value); setPollFormError('') }}
                placeholder="例：次回の学びのテーマはどれにしますか？"
                rows={3}
                maxLength={200}
                required
                aria-required="true"
              />
            </label>

            <fieldset className="discord-poll-options-editor">
              <legend>選択肢 <small>2〜6個・各80文字まで</small></legend>
              {pollOptions.map((option, index) => (
                <div className="discord-poll-option-edit" key={index}>
                  <span>{index + 1}</span>
                  <input
                    value={option}
                    onChange={(event) => updatePollOption(index, event.target.value)}
                    placeholder={`選択肢 ${index + 1}`}
                    aria-label={`選択肢 ${index + 1}`}
                    maxLength={80}
                  />
                  <button
                    type="button"
                    onClick={() => setPollOptions((current) => current.length <= 2 ? current : current.filter((_, optionIndex) => optionIndex !== index))}
                    disabled={pollOptions.length <= 2}
                    aria-label={`選択肢 ${index + 1}を削除する`}
                    title="選択肢を削除"
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="discord-poll-add-option"
                onClick={() => setPollOptions((current) => current.length >= 6 ? current : [...current, ''])}
                disabled={pollOptions.length >= 6}
              >
                <Plus size={15} aria-hidden="true" />選択肢を追加 <small>{pollOptions.length}/6</small>
              </button>
            </fieldset>

            <fieldset className="discord-poll-mode-editor">
              <legend>選択方式</legend>
              <div>
                <label className={pollMode === 'single' ? 'is-selected' : ''}>
                  <input type="radio" name="poll-mode" value="single" checked={pollMode === 'single'} onChange={() => setPollMode('single')} />
                  <span><strong>1つだけ選ぶ</strong><small>回答は一つの選択肢に絞ります</small></span>
                </label>
                <label className={pollMode === 'multiple' ? 'is-selected' : ''}>
                  <input type="radio" name="poll-mode" value="multiple" checked={pollMode === 'multiple'} onChange={() => setPollMode('multiple')} />
                  <span><strong>複数選べる</strong><small>一つ以上の選択肢に投票できます</small></span>
                </label>
              </div>
            </fieldset>

            <label className="discord-poll-field">
              <span>投票期日 <small>必須</small></span>
              <input
                type="datetime-local"
                value={pollDeadline}
                min={toDateTimeLocalValue(new Date(Date.now() + 60_000))}
                onChange={(event) => { setPollDeadline(event.target.value); setPollFormError('') }}
                required
                aria-required="true"
              />
            </label>

            {pollFormError && <p className="discord-poll-form-error" role="alert">{pollFormError}</p>}
            <p className="discord-poll-local-note">この試作では、投票と結果は現在の画面内だけに保持されます。</p>
            <div className="discord-poll-create-actions">
              <button type="button" className="is-cancel" onClick={() => setPollComposerOpen(false)}>キャンセル</button>
              <button type="submit"><Vote size={16} aria-hidden="true" />投票を投稿</button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </main>
  )
}
