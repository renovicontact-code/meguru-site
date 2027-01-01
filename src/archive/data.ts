import type { AppState, Book, ChestDesignId, GenreId } from './types'

export const GENRES: Record<GenreId, { label: string; english: string; color: string; soft: string }> = {
  financial: { label: '金融資産', english: 'FINANCIAL', color: '#b99854', soft: '#f0e5c8' },
  human: { label: '人的資産', english: 'HUMAN', color: '#397d72', soft: '#cee4d9' },
  relationship: { label: '関係資産', english: 'RELATIONSHIP', color: '#b9685b', soft: '#efd2c8' },
  experience: { label: '経験資産', english: 'EXPERIENCE', color: '#596783', soft: '#d7dbe8' },
}

/** 立体の学びの書の、小口の筋の色。それぞれの資産の色を、紙の上で見分けやすい濃さにしたもの */
export const ASSET_INK: Record<GenreId, string> = { financial: '#d79a1e', human: '#2f9c78', relationship: '#d9584b', experience: '#4a6fc6' }

export const CHEST_DESIGNS: Record<ChestDesignId, { label: string; material: string; aria: string; genre: GenreId }> = {
  'financial-ring': { label: '金環', material: '深緑漆と金', genre: 'financial', aria: '深緑の漆と金の円環、琥珀をあしらった金融資産の宝箱' },
  'financial-harvest': { label: '豊穣', material: '黒胡桃と真鍮', genre: 'financial', aria: '黒胡桃と真鍮の穂模様をあしらった金融資産の宝箱' },
  'financial-amber': { label: '琥珀', material: '蜂蜜琥珀と青銅', genre: 'financial', aria: '蜂蜜色の琥珀と青銅の日輪をあしらった金融資産の宝箱' },
  'financial-celadon': { label: '翠円', material: '青磁と淡金', genre: 'financial', aria: '青磁の琥珀と青銅の流水円環をあしらった金融資産の宝箱' },
  'human-sprout': { label: '新芽', material: '青緑木と翡翠', genre: 'human', aria: '青緑の木肌と金の新芽、翡翠をあしらった人的資産の宝箱' },
  'human-wing': { label: '蒼翼', material: '深碧と銀', genre: 'human', aria: '深碧と銀の翼をあしらった人的資産の宝箱' },
  'human-lantern': { label: '知灯', material: '象牙木と緑青', genre: 'human', aria: '象牙木と緑青、知の灯りをあしらった人的資産の宝箱' },
  'human-grove': { label: '森冠', material: '苔木と苔オパール', genre: 'human', aria: '苔色の木と植物の冠をあしらった人的資産の宝箱' },
  'relationship-bond': { label: '絆', material: 'バーガンディとローズゴールド', genre: 'relationship', aria: 'バーガンディとローズゴールドの絡み合う玫瑰金の蔓をあしらった関係資産の宝箱' },
  'relationship-flower': { label: '花縁', material: '薔薇琺瑯と真珠', genre: 'relationship', aria: '薔薇色の琺瑯と花の輪、真珠をあしらった関係資産の宝箱' },
  'relationship-pair': { label: '双環', material: '赭土漆と紅玉髄', genre: 'relationship', aria: '赭土色の漆と紅玉髄、玫瑰石英をあしらった関係資産の宝箱' },
  'relationship-heart': { label: '心音', material: '紫李とローズクォーツ', genre: 'relationship', aria: '紫李とローズクォーツの二つの波形、玫瑰石英をあしらった関係資産の宝箱' },
  'experience-stars': { label: '星図', material: '藍革と月光石', genre: 'experience', aria: '藍色の革と月光石の星図をあしらった経験資産の宝箱' },
  'experience-voyage': { label: '航路', material: '紺革と真珠', genre: 'experience', aria: '紺色の革と月光石の羅針盤をあしらった経験資産の宝箱' },
  'experience-ages': { label: '暦環', material: '青灰と煙水晶', genre: 'experience', aria: '青灰色と幾重もの時の環をあしらった経験資産の宝箱' },
  'experience-wind': { label: '風紋', material: '青灰琺瑯とアクアマリン', genre: 'experience', aria: '青灰琺瑯とアクアマリンの風の道をあしらった経験資産の宝箱' },
}

export const ASSET_CHESTS: Record<GenreId, ChestDesignId> = {
  financial: 'financial-ring',
  human: 'human-sprout',
  relationship: 'relationship-bond',
  experience: 'experience-stars',
}

export const createInitialState = (catalogBooks: Book[] = []): AppState => ({
  version: 1,
  chestOpenCount: 0,
  books: [],
  catalogBooks,
  soundOn: true,
  soundVolume: 1,
  reducedMotion: false,
  largeText: false,
  chestDesign: 'financial-ring',
  answers: [],
  dailyAssignments: [],
  reviewSessions: [],
})

export const formatDate = (iso?: string) => {
  const date = new Date(iso ?? '')
  // 日付のない記録や、読めない日付の記録で、画面の全体が止まらないように
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('ja-JP', { year: 'numeric', month: 'long', day: 'numeric' }).format(date)
}
