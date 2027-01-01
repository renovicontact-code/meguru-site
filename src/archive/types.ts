export type GenreId = 'financial' | 'human' | 'relationship' | 'experience'
export type Origin = 'chest' | 'self'
export type VolumeStage = 1 | 2 | 3
export type QuestionNumber = 1 | 2 | 3 | 4 | 5
export type EvaluationKind = 'recall' | 'judgment' | 'reflection'
export type QuestionPurpose = 'daily' | 'review'
export type RatingCode = 'Again' | 'Hard' | 'Good' | 'Easy'
export type PublicationStatus = 'draft' | 'published'
export type ChestDesignId =
  | 'financial-ring' | 'financial-harvest' | 'financial-amber' | 'financial-celadon'
  | 'human-sprout' | 'human-wing' | 'human-lantern' | 'human-grove'
  | 'relationship-bond' | 'relationship-flower' | 'relationship-pair' | 'relationship-heart'
  | 'experience-stars' | 'experience-voyage' | 'experience-ages' | 'experience-wind'

export interface Reflection {
  id: string
  text: string
  createdAt: string
}

export interface LearningVolume {
  stage: VolumeStage
  displayTitle?: string
  keyPoint: string
  body: string
  example: string
  supplement: string
  echoResponse: string
  /** 本文内で付箋を貼って隠す重要な言葉。未指定の初期教材だけ共通既定値を使う。 */
  clozePhrases?: string[]
}

export interface LearningQuestion {
  id: string
  number: QuestionNumber
  prompt: string
  evaluationKind: EvaluationKind
  kindLabel?: string
  confirmation: string
  answerExample: string
  selfEvaluation: string
  ratingLabels?: Partial<Record<RatingCode, string>>
  echoResponse: string
  source: string
}

export interface PageAcquisition {
  id: string
  stage: VolumeStage
  acquiredAt: string
  reflectedAt: string
  /** 'quiz' … 動画会員サイトの学びのページ獲得前クイズで獲得。'review' … 以前の再復習で獲得した記録（いまは増えない） */
  source: 'legacy' | 'initial-learning' | 'review' | 'quiz'
  reviewSessionId?: string
}

export interface Book {
  id: string
  title: string
  genre: GenreId
  summary: string
  paragraphs: string[]
  source?: string
  origin: Origin
  discoveredAt: string
  /** 旧画面との互換用。新仕様では獲得と同時に自動反映される。 */
  sharedAt?: string
  echoResponse: string
  note?: string
  reflections: Reflection[]
  volumes?: LearningVolume[]
  questions?: LearningQuestion[]
  videoTitle?: string
  videoUrl?: string
  adminMemo?: string
  updatedAt?: string
  acquiredStage?: VolumeStage
  /** 旧データとの互換用。新しい出題判定には使用しない。 */
  taughtStage?: VolumeStage
  pageAcquisitions?: PageAcquisition[]
  publicationStatus?: PublicationStatus
  /** 公開済み教材とは別に保持する編集下書き。 */
  draft?: Book
  /** 学びのページの一覧（public/learning-books）から取り込んだページ。'drive' … Googleドライブの修正版 */
  catalog?: 'drive'
  /** 取り込んだ中身の版。一覧の版が変わると、獲得済みの写しも新しい中身になる */
  catalogRev?: string
  /** 物語の最初の学びのページ（共通スクリプトの DEFAULT_BOOK）の中身の版。古い写しは新しい中身に置き換わる */
  builtInRev?: string
}

export interface AnswerRecord {
  id: string
  bookId: string
  questionId: string
  questionNumber: QuestionNumber
  purpose: QuestionPurpose
  assignmentId?: string
  reviewSessionId?: string
  answer: string
  /** 旧5段階方式の値。新規回答には設定しない。 */
  selfRating?: 1 | 2 | 3 | 4 | 5
  ratingCode?: RatingCode
  ratingSchema?: '4-point' | 'legacy-5'
  memo?: string
  answeredAt: string
  updatedAt?: string
  questionSnapshot?: LearningQuestion
  /** 以前の再復習で獲得した段階（新しい回答には設定しない） */
  earnedStage?: VolumeStage
  legacyBookId?: string
  legacyQuestionId?: string
}

export interface DailyAssignment {
  id: string
  slotKey: string
  bookId: string
  questionId: string
  createdAt: string
  questionSnapshot?: LearningQuestion
}

export interface ReviewSession {
  id: string
  bookId: string
  fromStage: VolumeStage
  targetStage?: VolumeStage
  originQuestionId?: string
  startedAt: string
  relearnedAt?: string
  completedAt?: string
  answerId?: string
}

export interface AppState {
  version: 1
  chestOpenCount: number
  books: Book[]
  catalogBooks: Book[]
  /** 同じ動画の、サイトに載せていない学びのページ（以前に受け取ったもの）。学びの書には出さず、消さずにとっておく */
  setAsideBooks?: Book[]
  pendingBookId?: string
  soundOn: boolean
  soundVolume: number
  reducedMotion: boolean
  largeText: boolean
  chestDesign: ChestDesignId
  answers: AnswerRecord[]
  dailyAssignments: DailyAssignment[]
  reviewSessions: ReviewSession[]
  /** 旧仕様の値を読み取り専用で保持する。新しい抽選には使用しない。 */
  weeklyGenre?: GenreId
  weeklyGenreWeek?: string
}

export type Screen =
  | 'home'
  | 'book'
  | 'collection'
  | 'reading'
  | 'library'
  | 'manage'
  | 'detail'
  | 'daily'
  | 'question'
