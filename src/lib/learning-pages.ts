import type {
  AnswerRecord, AppState, Book, DailyAssignment, LearningQuestion,
  QuestionPurpose, RatingCode, ReviewSession, VolumeStage,
} from '../archive/types'

export type LearningSlot = {
  key: string
  startsAt: string
  endsAt: string
  period: string
  label: string
}

type DailyResult = { state: AppState; assignment: DailyAssignment | null; changed: boolean }
type AcquireResult = { state: AppState; book: Book | null; acquired: boolean; changed: boolean; error?: string }
type ReviewStartResult = { state: AppState; session: ReviewSession | null; changed?: boolean; error?: string }
type RelearnResult = { state: AppState; session: ReviewSession | null; changed: boolean; error?: string }
type SubmitResult = { state: AppState; record: AnswerRecord | null; changed?: boolean; earnedStage?: VolumeStage; error?: string }

export type SubmitAnswerRequest = {
  bookId: string
  questionId: string
  purpose: QuestionPurpose
  assignmentId?: string
  reviewSessionId?: string
  answer: string
  now?: string
}

export type LearningClozeSegment = { text: string; cloze: boolean }

export interface LearningPagesApi {
  INITIAL_LEARNING_BOOK_ID: string
  LEGACY_LEARNING_BOOK_ID: string
  DEFAULT_VIDEO_URL: string
  DEFAULT_BOOK: Book
  cloneDefaultBook: () => Book
  clone: <T>(value: T) => T
  acquiredStage: (book?: Book) => number
  questionsThrough: (book: Book, stage?: number) => LearningQuestion[]
  migrateArchive: (state: AppState) => AppState
  currentSlot: (now?: Date) => LearningSlot
  ensureDailyAssignment: (state: AppState, now?: Date, random?: () => number) => DailyResult
  acquireInitialPage: (state: AppState, now?: Date, bookId?: string) => AcquireResult
  beginReview: (state: AppState, bookId: string, now?: Date, originQuestionId?: string) => ReviewStartResult
  markRelearned: (state: AppState, sessionId: string, now?: Date) => RelearnResult
  submitAnswer: (state: AppState, request: SubmitAnswerRequest) => SubmitResult
  ratingLabels: (question?: LearningQuestion) => Record<RatingCode, string>
  defaultClozePhrases: (stage: VolumeStage) => string[]
  clozeSegments: (body: string, stage: VolumeStage, customPhrases?: string[]) => LearningClozeSegment[]
  /** 学びの書からエコーへページを与えたときの記録ID */
  giftId: (bookId: string, stage: VolumeStage) => string
  /** そのページをエコーにすでに与えているか（動画会員サイト・学習ループ・物語・学びの書のどこで与えたものも含める） */
  isPageGiven: (givenIds: unknown, bookId: string, stage?: VolumeStage, scene4BookId?: string) => boolean
}

declare global {
  interface Window {
    MeguruLearningPages: LearningPagesApi
  }
}

export function learningPages(): LearningPagesApi {
  if (!window.MeguruLearningPages) throw new Error('学びのページの共通データを読み込めませんでした')
  return window.MeguruLearningPages
}
