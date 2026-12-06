export type GenreId = 'financial' | 'human' | 'relationship' | 'experience'

export type Book = {
  id: string
  title: string
  body: string
  genre: GenreId
  origin: '宝箱から' | '自分で作った'
  date: string
  source?: string
}

export type Memory = Book & { taughtAt: string }

export const GENRES: Array<{
  id: GenreId
  label: string
  short: string
  color: string
  description: string
  emblem: string
}> = [
  {
    id: 'financial',
    label: '金融資産',
    short: '金融',
    color: '#CAA266',
    description: 'お金や暮らしの仕組みについての学び',
    emblem: '円とコイン',
  },
  {
    id: 'human',
    label: '人的資産',
    short: '人的',
    color: '#AABB87',
    description: '知識、技能、健康など自分に育つ学び',
    emblem: '芽と成長',
  },
  {
    id: 'relationship',
    label: '関係資産',
    short: '関係',
    color: '#D88E7B',
    description: '人とのつながりや支え合いについての学び',
    emblem: '結びつき',
  },
  {
    id: 'experience',
    label: '経験資産',
    short: '経験',
    color: '#5D80D9',
    description: '挑戦や発見から生まれた学び',
    emblem: '星と羅針盤',
  },
]

export const INITIAL_BOOKS: Book[] = [
  {
    id: 'seed-compound',
    title: '複利は、時間を味方にする',
    body: '利益が利益を生む仕組みを「複利」という。小さな積み立てでも、時間をかけるほど増え方に差が出ることがある。',
    genre: 'financial',
    origin: '宝箱から',
    date: '2026.10.21',
  },
  {
    id: 'seed-habit',
    title: '小さな習慣が自信になる',
    body: '大きな目標を一日にできる小さな行動へ分ける。できた経験を重ねることが、次の挑戦への自信につながる。',
    genre: 'human',
    origin: '宝箱から',
    date: '2026.10.22',
  },
  {
    id: 'seed-listen',
    title: '聞くことは、贈りもの',
    body: '相手の話をさえぎらず、気持ちにも耳を傾ける。答えを急がない時間が、安心して話せる関係をつくる。',
    genre: 'relationship',
    origin: '宝箱から',
    date: '2026.10.23',
  },
  {
    id: 'seed-detour',
    title: '寄り道にも名前をつけよう',
    body: '予定どおりにいかなかった経験にも、次に活かせる発見がある。結果だけでなく、途中で気づいたことを残しておく。',
    genre: 'experience',
    origin: '宝箱から',
    date: '2026.10.24',
  },
]

export const INITIAL_MEMORIES: Memory[] = [
  {
    ...INITIAL_BOOKS[1],
    taughtAt: '2026.10.25',
  },
  {
    ...INITIAL_BOOKS[0],
    taughtAt: '2026.10.26',
  },
]

export const INITIAL_STATS: Record<GenreId, number> = {
  financial: 68,
  human: 54,
  relationship: 42,
  experience: 72,
}

export const genreOf = (id: GenreId) => GENRES.find((genre) => genre.id === id)!

export const todayLabel = () => {
  const date = new Date()
  return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')}`
}

export const EVOLUTION_NAMES: Record<GenreId, string> = {
  financial: '黄金環のエコー',
  human: '新芽冠のエコー',
  relationship: '絆星のエコー',
  experience: '星巡りのエコー',
}

export function dominantGenre(stats: Record<GenreId, number>): GenreId {
  return GENRES.reduce((largest, genre) => stats[genre.id] > stats[largest] ? genre.id : largest, GENRES[0].id)
}
