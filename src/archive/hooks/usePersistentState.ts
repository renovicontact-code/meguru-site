import { useEffect, useState } from 'react'
import { learningPages } from '../../lib/learning-pages'
import { ASSET_CHESTS, CHEST_DESIGNS, createInitialState } from '../data'
import { cloneInitialLearningBook } from '../learningContent'
import type { AppState, Book } from '../types'

const STORAGE_KEY = 'meguru-echo-archive-v1'

const defaultCatalog = () => [cloneInitialLearningBook()]
const freshState = () => createInitialState(defaultCatalog())

function mergeCatalog(saved?: Book[]) {
  const defaults = defaultCatalog()
  if (!Array.isArray(saved)) return defaults
  const savedIds = new Set(saved.map((book) => book.id))
  return [...saved, ...defaults.filter((book) => !savedIds.has(book.id))]
}

function normalizeState(parsed: AppState): AppState {
  const initial = freshState()
  const migrated = learningPages().migrateArchive(parsed)
  const merged: AppState = {
    ...initial,
    ...migrated,
    books: Array.isArray(migrated.books) ? migrated.books : [],
    catalogBooks: mergeCatalog(migrated.catalogBooks),
    answers: Array.isArray(migrated.answers) ? migrated.answers : [],
    dailyAssignments: Array.isArray(migrated.dailyAssignments) ? migrated.dailyAssignments : [],
    reviewSessions: Array.isArray(migrated.reviewSessions) ? migrated.reviewSessions : [],
  }
  const savedDesign = Object.hasOwn(CHEST_DESIGNS, merged.chestDesign) ? merged.chestDesign : initial.chestDesign
  return { ...merged, chestDesign: ASSET_CHESTS[CHEST_DESIGNS[savedDesign].genre] }
}

export function readArchiveState(): AppState {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (!saved) return freshState()
    const parsed = JSON.parse(saved) as AppState
    if (parsed.version !== 1 || !Array.isArray(parsed.books)) return freshState()
    return normalizeState(parsed)
  } catch {
    return freshState()
  }
}

export function persistArchiveState(state: AppState) {
  try {
    const raw = JSON.stringify(state)
    localStorage.setItem(STORAGE_KEY, raw)
    return localStorage.getItem(STORAGE_KEY) === raw
  } catch {
    return false
  }
}

export function usePersistentState() {
  const [state, setState] = useState<AppState>(readArchiveState)

  useEffect(() => {
    persistArchiveState(state)
  }, [state])

  const reset = () => setState(freshState())
  return { state, setState, reset }
}
