import type {
  AnswerRecord, AppState, Book, DailyAssignment, LearningQuestion,
  QuestionPurpose, RatingCode, ReviewSession, VolumeStage,
} from '../archive/types'
import { siteUrl } from './site-root'

export type LearningSlot = {
  key: string
  startsAt: string
  endsAt: string
  period: string
  label: string
}

type DailyResult = { state: AppState; assignment: DailyAssignment | null; changed: boolean }
type AcquireResult = { state: AppState; book: Book | null; acquired: boolean; changed: boolean; error?: string }
/** 再復習は終えたので、いつも session: null・retired: true（error は REVIEW_RETIRED_MESSAGE） */
type ReviewStartResult = { state: AppState; session: ReviewSession | null; changed?: boolean; error?: string; retired?: boolean }
type RelearnResult = { state: AppState; session: ReviewSession | null; changed: boolean; error?: string }
/** earnedStage … 以前の再復習で段階を獲得した記録を読み返したときだけ。retired … purpose 'review' の新しい回答（受け付けない） */
type SubmitResult = { state: AppState; record: AnswerRecord | null; changed?: boolean; earnedStage?: VolumeStage; error?: string; retired?: boolean }

export type QuizLetter = 'A' | 'B' | 'C'
/** 学びのページ獲得前クイズの、ひとつの級（選択式3問と記述式1問）。learning-books/quizzes/<書ID>.json の stages の一つ */
export type LearningQuizStage = {
  stage: VolumeStage
  choices: { prompt: string; options: string[]; answer: QuizLetter; explanation: string }[]
  written: { prompt: string; examples: string[] }
}
export type LearningQuiz = { format: 'meguru-learning-quiz'; id: string; stages: LearningQuizStage[] }
/** クイズの回答の記録（QUIZ_KEY に、ページと級ごとに一つ） */
export type QuizResultRecord = {
  bookId: string
  stage: VolumeStage
  quizRev: string
  picks: QuizLetter[]
  correct: number
  written: string
  submittedAt: string
}
export type QuizStore = { version: 1; results: Record<string, QuizResultRecord> }
/** reason … 'owned'（獲得済み）／'order'（前の級がまだ）／'locked'（中級・上級が未解放。message に STAGES_LOCKED_MESSAGE） */
export type QuizAvailability = { ok: boolean; reason?: 'owned' | 'order' | 'locked'; message?: string }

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
  /** サイトに載せている学びのページか（1つの動画に1枚。管理表の「サイト反映」が「反映済み」のページ） */
  isReflectedPage: (bookId: string) => boolean
  migrateArchive: (state: AppState) => AppState
  currentSlot: (now?: Date) => LearningSlot
  ensureDailyAssignment: (state: AppState, now?: Date, random?: () => number) => DailyResult
  acquireInitialPage: (state: AppState, now?: Date, bookId?: string, options?: { sourceBook?: Book }) => AcquireResult
  refreshCatalogPages: (state: AppState, fresh: Book[]) => { state: AppState; changed: boolean }
  /** 物語（シーン3・4）の最初のページで付箋を貼る言葉（管理者が直した言葉、なければ既定） */
  storyClozePhrases: (stage?: VolumeStage) => string[]
  /** @deprecated 再復習で中級・上級を獲得するしくみは終えた（動画会員サイトのクイズに置き換えた）。いつも retired を返す */
  beginReview: (state: AppState, bookId: string, now?: Date, originQuestionId?: string) => ReviewStartResult
  /** 中級・上級を再復習では獲得できなくなったことの説明（動画会員サイトで、その級のクイズに答えると獲得できる） */
  REVIEW_RETIRED_MESSAGE: string
  /** 中級・上級のクイズがまだ解放されていないときの説明 */
  STAGES_LOCKED_MESSAGE: string
  /** 物語の最初の学びのページ（DEFAULT_BOOK）の中身の版 */
  BUILT_IN_REV: string
  /** 中級・上級の学びのページを獲得できるか（シーン5で学びのページの一覧の案内を終えたか） */
  stagesUnlocked: () => boolean
  /** @deprecated 再復習の記録用。いまは使わない */
  markRelearned: (state: AppState, sessionId: string, now?: Date) => RelearnResult
  /** 回答を保存する。purpose 'daily' … 日々の問いかけ。'review' … 以前の再復習の回答を返すだけ（新しい回答は受け付けず、段階も増えない） */
  submitAnswer: (state: AppState, request: SubmitAnswerRequest) => SubmitResult
  /** クイズの回答を残す localStorage の鍵（'meguru-learning-quiz-v1'。学びの書とは別の記録） */
  QUIZ_KEY: string
  /** 記述式の答えの最大文字数 */
  QUIZ_WRITTEN_MAX: number
  QUIZ_LETTERS: readonly QuizLetter[]
  /** ['初級', '中級', '上級'] */
  QUIZ_STAGE_NAMES: readonly string[]
  /** 読み込んだクイズのファイルが正しい形か（id は書ID） */
  validQuiz: (quiz: unknown, id: string) => boolean
  quizStageOf: (quiz: LearningQuiz | null | undefined, stage: VolumeStage) => LearningQuizStage | null
  /** 次に答えるクイズの級（獲得済みの段階 + 1。まだ受け取っていなければ 1、上級まで獲得済みなら 0） */
  nextQuizStage: (book?: Book | null) => VolumeStage | 0
  /** クイズのあるページか（Googleドライブから取り込んだページと物語の最初のページ。動画の説明から作ったページ・管理者が作ったページにはない） */
  hasQuiz: (book?: Pick<Book, 'id' | 'catalog'> | null) => boolean
  /** そのページの、その級のクイズに答えられるか */
  quizAvailable: (state: AppState, bookId: string, stage: number) => QuizAvailability
  /** 選択式の採点（正解の数は獲得の条件にしない） */
  scoreQuiz: (quizStage: LearningQuizStage | null | undefined, picks: readonly string[]) => { correct: number; total: number; marks: boolean[] }
  quizWritten: (text: unknown) => string
  /** 4問すべてに答えたか（選択式3問を選び、記述式に1文字以上書いた） */
  quizComplete: (picks: readonly string[], written: unknown) => boolean
  /** QUIZ_KEY の値（文字列・null・読み込んだ値）を、いつも { version: 1, results } の形にして返す */
  readQuizStore: (value: unknown) => QuizStore
  /** 回答を記録した新しい値を返す（同じページ・同じ級は置き換える。保存は呼び出し側） */
  recordQuizResult: (store: unknown, result: Partial<QuizResultRecord> & { bookId: string; stage: VolumeStage }) => QuizStore
  /** そのページ・その級のクイズの回答（なければ null） */
  quizResult: (store: unknown, bookId: string, stage: VolumeStage) => QuizResultRecord | null
  /** クイズを提出したときに、その級のページを獲得する（初級はページを受け取り、中級・上級は段階を書き足す。source は 'quiz'） */
  grantQuizStage: (state: AppState, request: { bookId: string; stage: VolumeStage; now?: Date | string; sourceBook?: Book }) => AcquireResult & { reason?: QuizAvailability['reason'] }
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

/** 中級・上級の学びのページを獲得できるか。古い共通スクリプトが読み込まれていたときは、鍵をかけない（古いスクリプトは鍵を確かめないため） */
export function stagesUnlocked(): boolean {
  const api = window.MeguruLearningPages
  return typeof api?.stagesUnlocked === 'function' ? api.stagesUnlocked() : true
}

/** 中級・上級がまだ解放されていないときの説明。中級まで獲得済み（解放の前に獲得した記録）のときは、上級だけを言う */
export function stagesLockedMessage(ownedStage = 0): string {
  const message = window.MeguruLearningPages?.STAGES_LOCKED_MESSAGE ?? '中級・上級のクイズは、物語のシーン5で「学びの書」の案内を最後まで終えると解放されます。'
  return ownedStage === 2 ? message.replace('中級・上級', '上級') : message
}

/** まだ解放されていない段階の呼び名（中級まで獲得済みなら「上級」） */
export function sealedStagesLabel(ownedStage = 0): string {
  return ownedStage === 2 ? '上級' : '中級・上級'
}

/** 学びのページ獲得前クイズの回答を残す localStorage の鍵（共通スクリプトが古くても同じ名前を返す） */
export function quizStorageKey(): string {
  return window.MeguruLearningPages?.QUIZ_KEY ?? 'meguru-learning-quiz-v1'
}

/** 動画会員サイトで、そのページのその級のクイズをひらく URL（見つからないときは、動画会員サイトがタスクの一覧を出す） */
export function quizPageUrl(bookId: string, stage: VolumeStage): string {
  return siteUrl(`video-learning/index.html#quiz=${encodeURIComponent(bookId)}&stage=${stage}`)
}
