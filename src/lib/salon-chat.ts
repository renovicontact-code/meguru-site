// めぐるマネーサロン（チャットルーム）の会話データ・書式・未読の管理。
// - 会話は試作の表示例（ここにある最初のメッセージ）と、その画面内で追加したメッセージだけ。
// - 書式：**太字**、||伏字||、行頭の「# 」「## 」「### 」（見出しの大・中・小）、「-# 」（小さな文字）、
//   @everyone（全員）・@名前 のメンション。表示例の文中の「@{you}」は、いまの自分の名前へのメンションになる。
// - 未読：ルームごとに「見たメッセージの id」を localStorage に残し、まだ見ていない表示例のメッセージを数える。
//   トップページの「チャットルーム」の印などは salonChatUnread() を使う。
import { loadSalonProfile } from './salon-profile'

// チャットルームの背景：庭のあずまや（すみかの左の小道の先）。トップページからのズームの行き先にも使う
export const SALON_CHAT_BACKDROP = 'meguru/assets/garden-pavilion.webp'

export type SalonRoomId = 'announce' | 'news' | 'share' | 'quiz' | 'radio' | 'murmur'

export type ChatReaction = {
  emoji: string
  count: number
  reacted: boolean
}

export type PollMode = 'single' | 'multiple'

export type PollOption = {
  id: string
  text: string
}

export type ChatPoll = {
  id: string
  question: string
  mode: PollMode
  deadline: string
  options: PollOption[]
  viewerVotes: string[]
}

export type ChatMessage = {
  id: string
  author: string
  avatar: string
  time: string
  text: string
  tone: 'guide' | 'member-a' | 'member-b' | 'self'
  bot?: boolean
  reactions?: ChatReaction[]
  replyTo?: string
  edited?: boolean
  poll?: ChatPoll
  embed?: {
    title: string
    text: string
  }
}

/** ルームの並び（上から表示される順）と名前。アイコンは画面側（SalonLearning.tsx）で付ける。 */
export const SALON_ROOMS: { id: SalonRoomId; name: string; shortName: string; topic: string }[] = [
  { id: 'announce', name: 'アナウンス', shortName: 'アナウンス', topic: 'サロンからのお知らせを届けるルーム' },
  { id: 'news', name: 'めぐマネ時事ニュース', shortName: 'めぐマネ時事ニュース', topic: 'お金や暮らしに関わる時事ニュースを届けるルーム' },
  { id: 'share', name: 'タスク完了シェア', shortName: 'タスク完了シェア', topic: '完了したタスクや実践を、みんなでシェアするルーム' },
  { id: 'quiz', name: '気軽に引き出しクイズ', shortName: '気軽に引き出しクイズ', topic: '気軽に答えて、知識の引き出しを増やすクイズのルーム' },
  { id: 'radio', name: 'ラジオ', shortName: 'ラジオ', topic: 'ラジオ配信を聴きながら参加するルーム' },
  { id: 'murmur', name: 'サワタクのつぶやき', shortName: 'サワタクのつぶやき', topic: 'サワタクの日々のひとことが届くルーム' },
]

/** 表示例の会話。新しい表示例を足すと、まだ見ていない人には未読として数えられる（id は変えないこと）。 */
export const SALON_SEED_MESSAGES: Record<SalonRoomId, ChatMessage[]> = {
  announce: [
    { id: 'announce-1', author: 'サロン運営', avatar: '運', time: '09:00', text: 'サロンからのお知らせを掲載するルームです。これは表示例の会話です。', tone: 'guide', bot: true, embed: { title: 'お知らせ', text: 'イベントの告知や、サロンの大切なお知らせがここに届きます。' } },
    { id: 'announce-2', author: 'みなと', avatar: 'み', time: '09:06', text: '大事なお知らせがまとまっていると見逃さずに済みますね。', tone: 'member-a' },
    { id: 'announce-3', author: 'サロン運営', avatar: '運', time: '09:12', text: '@everyone **今週の学び会**は、土曜の夜9時からです。\n-# 参加は自由です。途中からでも、気軽にのぞいてください。', tone: 'guide', bot: true },
  ],
  news: [
    { id: 'news-1', author: 'サロン編集部', avatar: '編', time: '09:30', text: 'めぐマネ時事ニュースがここに並びます。これは表示例の会話です。', tone: 'guide', bot: true, embed: { title: '今日の時事ニュース', text: 'ここにニュースの見出しと、お金の視点での要約が入ります。' } },
    { id: 'news-2', author: 'みなと', avatar: 'み', time: '09:42', text: 'ニュースをお金の視点で読めるのがうれしいです。', tone: 'member-a' },
  ],
  share: [
    { id: 'share-1', author: 'サロン案内', avatar: 'サ', time: '10:00', text: '完了したタスクや実践をシェアしましょう。これは表示例の会話です。', tone: 'guide', bot: true, embed: { title: '今日の一歩を、ここに', text: '完了したタスク、学んだこと、試したことを投稿する場所です。' } },
    { id: 'share-2', author: 'みなと', avatar: 'み', time: '10:04', text: '複利の要点を読んで、自分の言葉でメモできました。', tone: 'member-a' },
    { id: 'share-3', author: 'あおい', avatar: 'あ', time: '10:07', text: '私も今日の積立タスクを完了しました。', tone: 'member-b' },
    { id: 'share-4', author: 'あおい', avatar: 'あ', time: '10:15', text: '@{you} さんも、今日の一歩をよかったら教えてください！', tone: 'member-b' },
  ],
  quiz: [
    { id: 'quiz-1', author: 'クイズ案内', avatar: 'Q', time: '11:00', text: '気軽に答えて、知識の引き出しを増やしましょう。これは表示例の会話です。', tone: 'guide', bot: true, embed: { title: 'サンプル問題', text: 'ここに問題と選択肢が表示されます。' } },
    { id: 'quiz-2', author: 'あおい', avatar: 'あ', time: '11:03', text: '回答を選びました。結果の表示も楽しみです。', tone: 'member-b' },
    { id: 'quiz-3', author: 'クイズ案内', avatar: 'Q', time: '11:10', text: '## 今日の引き出しクイズ\n毎月同じ金額で積み立てるとき、値段が下がった月に買える量は？\n答え：||増える（同じ金額で、より多く買える）||', tone: 'guide', bot: true },
  ],
  radio: [
    { id: 'radio-1', author: '配信案内', avatar: 'R', time: '13:00', text: 'ラジオ配信の案内を行うルームです。これは表示例の会話です。', tone: 'guide', bot: true, embed: { title: 'ラジオ配信', text: 'ここに再生プレーヤーと配信予定が表示されます。' } },
    { id: 'radio-2', author: 'あおい', avatar: 'あ', time: '13:05', text: '聴きながら学べるのが楽しみです。', tone: 'member-b' },
  ],
  murmur: [
    { id: 'murmur-1', author: 'サロン案内', avatar: 'サ', time: '20:00', text: 'サワタクのつぶやきが届くルームです。これは表示例の会話です。', tone: 'guide', bot: true, embed: { title: 'サワタクのつぶやき', text: 'ここにサワタクの日々のひとことが入ります。' } },
    { id: 'murmur-2', author: 'みなと', avatar: 'み', time: '20:12', text: '短いひとことでも、毎日読めるとうれしいです。', tone: 'member-a' },
  ],
}

// ---------- メンション ----------

export const SALON_EVERYONE = 'everyone'
const EVERYONE_ALIASES = [SALON_EVERYONE, '全員']
/** 表示例の中で、自分の名前へのメンションに置き換える印 */
const SELF_TOKEN = '{you}'

export type SalonMember = { name: string; avatar: string; bot: boolean; tone: ChatMessage['tone'] }

/** メンションできる相手（表示例に出てくるメンバーと BOT。自分は含めない）。メンバー、BOT の順。 */
export const SALON_MEMBERS: SalonMember[] = (() => {
  const seen = new Map<string, SalonMember>()
  for (const room of SALON_ROOMS) {
    for (const message of SALON_SEED_MESSAGES[room.id]) {
      if (message.tone === 'self' || seen.has(message.author)) continue
      seen.set(message.author, { name: message.author, avatar: message.avatar, bot: Boolean(message.bot), tone: message.tone })
    }
  }
  return [...seen.values()].sort((a, b) => Number(a.bot) - Number(b.bot))
})()

// ---------- 書式の読み取り ----------

export type SalonInline =
  | { kind: 'text'; text: string }
  | { kind: 'bold'; children: SalonInline[] }
  | { kind: 'spoiler'; children: SalonInline[] }
  | { kind: 'mention'; target: 'everyone' | 'you' | 'member'; name: string }

export type SalonBlock = {
  kind: 'line' | 'h1' | 'h2' | 'h3' | 'subtext'
  children: SalonInline[]
}

type MentionName = { label: string; match: string; target: 'everyone' | 'you' | 'member' }

function mentionNames(selfName: string): MentionName[] {
  const names: MentionName[] = [
    ...EVERYONE_ALIASES.map((alias) => ({ label: SALON_EVERYONE, match: alias, target: 'everyone' as const })),
    { label: selfName, match: SELF_TOKEN, target: 'you' },
    ...SALON_MEMBERS.map((member) => ({ label: member.name, match: member.name, target: (member.name === selfName ? 'you' : 'member') as MentionName['target'] })),
  ]
  if (selfName && !SALON_MEMBERS.some((member) => member.name === selfName)) names.push({ label: selfName, match: selfName, target: 'you' })
  // 長い名前から先に照らし合わせる（「サロン運営」と「サロン」のような重なりに備える）
  return names.sort((a, b) => b.match.length - a.match.length)
}

function parseInline(text: string, names: MentionName[]): SalonInline[] {
  const nodes: SalonInline[] = []
  let buffer = ''
  const flush = () => {
    if (buffer) nodes.push({ kind: 'text', text: buffer })
    buffer = ''
  }
  let index = 0
  while (index < text.length) {
    const rest = text.slice(index)
    const marker = rest.startsWith('**') ? '**' : rest.startsWith('||') ? '||' : null
    if (marker) {
      const close = text.indexOf(marker, index + 2)
      if (close > index + 2) {
        flush()
        const children = parseInline(text.slice(index + 2, close), names)
        nodes.push(marker === '**' ? { kind: 'bold', children } : { kind: 'spoiler', children })
        index = close + 2
        continue
      }
    }
    if (text[index] === '@') {
      const lower = rest.slice(1).toLowerCase()
      const found = names.find((name) => lower.startsWith(name.match.toLowerCase()))
      if (found) {
        flush()
        nodes.push({ kind: 'mention', target: found.target, name: found.label })
        index += 1 + found.match.length
        continue
      }
    }
    buffer += text[index]
    index += 1
  }
  flush()
  return nodes
}

/** メッセージの文を、行ごとのまとまり（見出し・小さな文字・ふつうの行）と、その中の書式に分ける。 */
export function parseSalonMessage(text: string, selfName: string): SalonBlock[] {
  const names = mentionNames(selfName)
  return text.split('\n').map((line) => {
    const heading = /^(#{1,3}) +(.*)$/.exec(line)
    if (heading && heading[2].trim()) {
      const kind = (['h1', 'h2', 'h3'] as const)[heading[1].length - 1]
      return { kind, children: parseInline(heading[2], names) }
    }
    const subtext = /^-# +(.*)$/.exec(line)
    if (subtext && subtext[1].trim()) return { kind: 'subtext', children: parseInline(subtext[1], names) }
    return { kind: 'line', children: parseInline(line, names) }
  })
}

function inlinePlain(nodes: SalonInline[]): string {
  return nodes.map((node) => {
    if (node.kind === 'text') return node.text
    if (node.kind === 'bold') return inlinePlain(node.children)
    if (node.kind === 'spoiler') return '（伏字）'
    return `@${node.name}`
  }).join('')
}

/** 返信の引用や通知に使う、書式の記号を外した文（伏字は「（伏字）」にする）。 */
export function salonPlainText(text: string, selfName = loadSalonProfile().displayName): string {
  return parseSalonMessage(text, selfName)
    .map((block) => inlinePlain(block.children).trim())
    .filter(Boolean)
    .join(' ')
}

function inlineMentions(nodes: SalonInline[], targets: Set<string>) {
  for (const node of nodes) {
    if (node.kind === 'mention') targets.add(node.target)
    else if (node.kind === 'bold' || node.kind === 'spoiler') inlineMentions(node.children, targets)
  }
}

/** 自分あて（@everyone か、自分の名前）のメンションを含むか */
export function salonMentionsYou(text: string, selfName = loadSalonProfile().displayName): boolean {
  const targets = new Set<string>()
  for (const block of parseSalonMessage(text, selfName)) inlineMentions(block.children, targets)
  return targets.has('everyone') || targets.has('you')
}

// ---------- 未読 ----------

export const SALON_CHAT_SEEN_KEY = 'meguru-salon-chat-seen-v1'
/** 既読が変わったときに window へ送るイベント（トップページの印を更新するため） */
export const SALON_CHAT_SEEN_EVENT = 'meguru-salon-chat-seen'

type SeenState = Partial<Record<SalonRoomId, string[]>>

function readSeen(): SeenState {
  try {
    const saved = JSON.parse(localStorage.getItem(SALON_CHAT_SEEN_KEY) || '{}')
    return saved && typeof saved === 'object' ? saved as SeenState : {}
  } catch {
    return {}
  }
}

/** ルームを開いたときに呼ぶ。そのルームの表示例のメッセージを、すべて見たことにする。 */
export function markSalonRoomSeen(roomId: SalonRoomId) {
  const seen = readSeen()
  const ids = SALON_SEED_MESSAGES[roomId]?.map((message) => message.id) ?? []
  const before = new Set(seen[roomId] ?? [])
  if (ids.every((id) => before.has(id))) return
  seen[roomId] = ids
  try {
    localStorage.setItem(SALON_CHAT_SEEN_KEY, JSON.stringify(seen))
  } catch {
    return
  }
  window.dispatchEvent(new Event(SALON_CHAT_SEEN_EVENT))
  writeSalonChatSummary()
}

export type SalonUnreadMessage = {
  roomId: SalonRoomId
  roomName: string
  messageId: string
  author: string
  text: string
  mentionsYou: boolean
}

/** まだ見ていない表示例のメッセージ（古い順）。通知の文にも使える（書式の記号は外してある）。 */
export function salonChatUnreadMessages(selfName = loadSalonProfile().displayName): SalonUnreadMessage[] {
  const seen = readSeen()
  return SALON_ROOMS.flatMap((room) => {
    const seenIds = new Set(seen[room.id] ?? [])
    return SALON_SEED_MESSAGES[room.id]
      .filter((message) => !seenIds.has(message.id))
      .map((message) => ({
        roomId: room.id,
        roomName: room.name,
        messageId: message.id,
        author: message.author,
        text: salonPlainText(message.text, selfName),
        mentionsYou: message.tone !== 'self' && salonMentionsYou(message.text, selfName),
      }))
  })
}

/** 未読の数（全体・自分あてのメンション・ルームごと） */
export function salonChatUnread(selfName = loadSalonProfile().displayName): { count: number; mentions: number; rooms: Record<string, number> } {
  const unread = salonChatUnreadMessages(selfName)
  const rooms: Record<string, number> = {}
  for (const room of SALON_ROOMS) rooms[room.id] = 0
  for (const message of unread) rooms[message.roomId] += 1
  return { count: unread.length, mentions: unread.filter((message) => message.mentionsYou).length, rooms }
}

/** ルームごとの、自分あての未読メンションの数 */
export function salonChatUnreadMentions(selfName = loadSalonProfile().displayName): Record<string, number> {
  const rooms: Record<string, number> = {}
  for (const room of SALON_ROOMS) rooms[room.id] = 0
  for (const message of salonChatUnreadMessages(selfName)) if (message.mentionsYou) rooms[message.roomId] += 1
  return rooms
}

// ---------- どの画面からも開けるチャット（右下のボタン）に渡す、未読のまとめ ----------
// 右下のボタン（public/meguru/floating-chat.js）は React の外で動くので、未読の数と、通知に出す1件を
// localStorage に書いておく。トップページ（すみか）を開いたときと、既読が変わったときに書きなおす。
// enabled：チャットルームが開いているか（最初の動画を学び終えたか）。トップページだけが知っているので、書かないときは前の値を残す。
// echoAvatar：自分のアイコンの既定（いまのエコーの顔）。チャットの小窓で自分の投稿に使う。

export const SALON_CHAT_SUMMARY_KEY = 'meguru-salon-chat-summary-v1'
/** まとめを書きなおしたときに window へ送るイベント（同じ画面の右下のボタンを更新するため） */
export const SALON_CHAT_SUMMARY_EVENT = 'meguru-salon-chat-summary'

export type SalonChatSummary = {
  version: 1
  updatedAt: string
  enabled: boolean
  count: number
  mentions: number
  /** 通知に出す1件：自分あてのメンションがあればその最新、なければ未読の最新 */
  latest: { roomId: SalonRoomId; roomName: string; messageId: string; author: string; text: string; mentionsYou: boolean } | null
  echoAvatar?: { src: string; label: string }
}

export function readSalonChatSummary(): SalonChatSummary | null {
  try {
    const saved = JSON.parse(localStorage.getItem(SALON_CHAT_SUMMARY_KEY) || 'null')
    return saved && typeof saved === 'object' && saved.version === 1 ? saved as SalonChatSummary : null
  } catch {
    return null
  }
}

export function writeSalonChatSummary(extra: { enabled?: boolean; echoAvatar?: { src: string; label: string } } = {}) {
  let unread: SalonUnreadMessage[] = []
  try { unread = salonChatUnreadMessages() } catch { unread = [] }
  const previous = readSalonChatSummary()
  const pick = [...unread].reverse().find((message) => message.mentionsYou) ?? unread[unread.length - 1] ?? null
  const next: SalonChatSummary = {
    version: 1,
    updatedAt: new Date().toISOString(),
    enabled: extra.enabled ?? previous?.enabled ?? false,
    count: unread.length,
    mentions: unread.filter((message) => message.mentionsYou).length,
    latest: pick ? { roomId: pick.roomId, roomName: pick.roomName, messageId: pick.messageId, author: pick.author, text: pick.text.slice(0, 140), mentionsYou: pick.mentionsYou } : null,
    echoAvatar: extra.echoAvatar ?? previous?.echoAvatar,
  }
  const same = previous && previous.enabled === next.enabled && previous.count === next.count && previous.mentions === next.mentions
    && previous.latest?.messageId === next.latest?.messageId && previous.echoAvatar?.src === next.echoAvatar?.src && previous.echoAvatar?.label === next.echoAvatar?.label
  if (same) return
  try {
    localStorage.setItem(SALON_CHAT_SUMMARY_KEY, JSON.stringify(next))
  } catch {
    return
  }
  window.dispatchEvent(new Event(SALON_CHAT_SUMMARY_EVENT))
}
