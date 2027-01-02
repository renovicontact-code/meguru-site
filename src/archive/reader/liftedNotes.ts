import { useCallback, useSyncExternalStore } from 'react'

// はがした付箋の覚え書き。本がひらいているあいだだけ覚える（本を閉じると、付箋はまた貼られている）。
// ページの部品の外で持つので、同じページの写し（めくっている紙の表・裏、下に見えているページ）でも、同じ付箋が同じ姿になる。

export type LiftedNotes = {
  has: (id: string) => boolean
  toggle: (id: string) => void
  /** この本をひらいてから、一枚でもはがしたか（はがしかたの案内を、もう出さない） */
  used: () => boolean
  subscribe: (listener: () => void) => () => void
}

export function createLiftedNotes(): LiftedNotes {
  const lifted = new Set<string>()
  const listeners = new Set<() => void>()
  let used = false
  return {
    has: (id) => lifted.has(id),
    toggle: (id) => {
      if (lifted.has(id)) lifted.delete(id)
      else lifted.add(id)
      used = true
      listeners.forEach((listener) => listener())
    },
    used: () => used,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
}

export function useLifted(notes: LiftedNotes, id: string): [boolean, () => void] {
  const lifted = useSyncExternalStore(notes.subscribe, () => notes.has(id))
  const toggle = useCallback(() => notes.toggle(id), [notes, id])
  return [lifted, toggle]
}

/** 付箋のはがしぐあいで変わる文字（動画の名前） */
export const useNotesText = (notes: LiftedNotes, read: (lifted: LiftedNotes['has']) => string) => useSyncExternalStore(notes.subscribe, () => read(notes.has))

export const useNotesUsed = (notes: LiftedNotes) => useSyncExternalStore(notes.subscribe, notes.used)
