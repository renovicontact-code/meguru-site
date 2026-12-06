import { learningPages } from '../lib/learning-pages'
import type { Book, EvaluationKind, LearningQuestion, LearningVolume, QuestionNumber, VolumeStage } from './types'

export const VOLUME_LABELS: Record<VolumeStage, string> = { 1: '初級', 2: '中級', 3: '上級' }
export const EVALUATION_LABELS: Record<EvaluationKind, string> = {
  recall: '知識の想起',
  judgment: '学びを使った判断',
  reflection: '個人の振り返り',
}

export const QUESTION_STAGE: Record<QuestionNumber, VolumeStage> = { 1: 1, 2: 1, 3: 1, 4: 2, 5: 3 }
export const QUESTION_REVIEW_USE: Record<QuestionNumber, string> = {
  1: '日々の問いかけ',
  2: '日々の問いかけ',
  3: '日々の問いかけ',
  4: '初級から中級への復習・日々の問いかけ',
  5: '中級から上級への復習・日々の問いかけ',
}

export function acquiredStage(book: Book): VolumeStage | 0 {
  return learningPages().acquiredStage(book) as VolumeStage | 0
}

/** 旧記録の表示専用。新しい出題候補は獲得済み段階から決める。 */
export function taughtStage(book: Book): VolumeStage | 0 {
  return book.taughtStage ?? (book.sharedAt ? 1 : 0)
}

export function volumeFor(book: Book, stage: VolumeStage): LearningVolume {
  return book.volumes?.find((volume) => volume.stage === stage) ?? {
    stage,
    keyPoint: stage === 1 ? book.summary : '',
    body: stage === 1 ? book.paragraphs.join('\n\n') : '',
    example: '',
    supplement: '',
    echoResponse: stage === 1 ? book.echoResponse : '',
  }
}

export function volumeTitle(book: Book, stage: VolumeStage) {
  const title = volumeFor(book, stage).displayTitle ?? book.title
  // 段階はタイトル横のバッジで示し、旧保存値の巻数・段階の重複表記を取り除く。
  return title.replace(/\s+(?:上巻|中巻|下巻|初級|中級|上級)$/u, '')
}

export function questionsThrough(book: Book, stage: VolumeStage | 0 = acquiredStage(book)) {
  return learningPages().questionsThrough(book, stage)
}

export function questionFor(book: Book, questionId: string) {
  return book.questions?.find((question) => question.id === questionId)
}

export function reviewQuestionFor(book: Book): LearningQuestion | undefined {
  const stage = acquiredStage(book)
  if (!stage || stage >= 3) return undefined
  const number = (stage + 3) as QuestionNumber
  return book.questions?.find((question) => question.number === number)
}

export function hasThreeVolumes(book: Book) {
  return book.volumes?.length === 3 && book.questions?.length === 5
}

export function volumeInputCount(book: Book, stage: VolumeStage) {
  const volume = book.volumes?.find((item) => item.stage === stage)
  if (!volume) return 0
  return [volume.keyPoint, volume.body, volume.example, volume.supplement, volume.echoResponse].filter((value) => value.trim()).length
}

export function questionInputCount(book: Book, number: QuestionNumber) {
  const question = book.questions?.find((item) => item.number === number)
  if (!question) return 0
  return [question.prompt, question.confirmation, question.answerExample, question.selfEvaluation, question.echoResponse, question.source]
    .filter((value) => value.trim()).length
}

export function volumeIsReady(book: Book, stage: VolumeStage) {
  const volume = book.volumes?.find((item) => item.stage === stage)
  return Boolean(volume?.keyPoint.trim() && volume.body.trim() && volume.echoResponse.trim())
}

export function questionIsReady(book: Book, number: QuestionNumber) {
  const question = book.questions?.find((item) => item.number === number)
  return Boolean(question?.id.trim() && question.prompt.trim() && question.confirmation.trim() && question.selfEvaluation.trim())
}
