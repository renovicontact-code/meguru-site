import { learningPages } from '../lib/learning-pages'
import type { Book } from './types'

export const INITIAL_LEARNING_BOOK_ID = 'ECHO-V1201818908-01'
export const LEGACY_LEARNING_BOOK_ID = 'ECHO-V1204723000-01'

export const INITIAL_LEARNING_BOOK: Book = learningPages().cloneDefaultBook()

export function cloneInitialLearningBook(): Book {
  return learningPages().cloneDefaultBook()
}
