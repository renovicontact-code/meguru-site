import { useEffect, useState } from 'react'
import { siteUrl } from './site-root'

// 学びの書のデザイン。
// 孵化する前（と、孵化したあと本を選ぶまで）は、最初のドラゴンの本（パステルの本）。
// シーン8で卵から生まれたエコーの本の姿を選ぶと、それからはどこでも選んだ本になる。
// 本の一覧は public/meguru/scene8/app.js の ECHO_BOOKS と同じ（ID も同じ）。静的ページ用は public/meguru/book-close-video.js。

export type EchoBookId =
  | 'financial-1' | 'financial-2' | 'financial-3'
  | 'human-1' | 'human-2' | 'human-3'
  | 'relationship-1' | 'relationship-2' | 'relationship-3'
  | 'experience-1' | 'experience-2' | 'experience-3'

export type EchoBook = {
  id: EchoBookId | 'dragon'
  name: string
  // 閉じた本の絵（少し斜めに置いた姿）。生命力が 51％を切っているあいだの古びた姿も持つ
  cover: string
  wornCover: string
  chosen: boolean
}

export const ECHO_BOOK_NAMES: Record<EchoBookId, string> = {
  'financial-1': '若葉', 'financial-2': '苔緑', 'financial-3': '花のアイボリー',
  'human-1': 'バニラクリーム', 'human-2': 'アプリコット', 'human-3': '琥珀',
  'relationship-1': '朱赤', 'relationship-2': '深紅', 'relationship-3': '角の金',
  'experience-1': '氷水色', 'experience-2': '藤紫', 'experience-3': '真珠白',
}

const MAIN_STORAGE_KEY = 'meguru-echo-prototype-v1'
const SCENE8_STORAGE_KEY = 'meguru-scene8-progress-v1'

export function isEchoBookId(value: unknown): value is EchoBookId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(ECHO_BOOK_NAMES, value)
}

function readJson(key: string): Record<string, unknown> {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '{}')
    return value && typeof value === 'object' ? value as Record<string, unknown> : {}
  } catch {
    return {}
  }
}

// 選んだ本の ID。孵化していない（物語を最初からやり直した）ときや、まだ選んでいないときは null。
export function chosenEchoBookId(): EchoBookId | null {
  const main = readJson(MAIN_STORAGE_KEY)
  if (!(Number(main.evolutionStage) > 0)) return null
  if (isEchoBookId(main.echoBook)) return main.echoBook
  // 本の姿を保存するようにする前に選んだ人は、シーン8の進み具合に残っている選択を使う
  const scene8 = readJson(SCENE8_STORAGE_KEY)
  if (scene8.bookFormSelected === true && isEchoBookId(scene8.bookForm)) return scene8.bookForm
  return null
}

// メインの記録（meguru-echo-prototype-v1）に保存されている、選んだ本の項目。
// このアプリは本の姿を変えないので、記録を書き直すときはこの値をそのまま残す（物語を最初からやり直すときは消える）。
export function storedEchoBookFields(): { echoBook?: EchoBookId, echoBookSelectedAt?: string } {
  const main = readJson(MAIN_STORAGE_KEY)
  if (!isEchoBookId(main.echoBook)) return {}
  return typeof main.echoBookSelectedAt === 'string'
    ? { echoBook: main.echoBook, echoBookSelectedAt: main.echoBookSelectedAt }
    : { echoBook: main.echoBook }
}

export const DRAGON_BOOK: EchoBook = {
  id: 'dragon',
  name: '最初のドラゴンの本',
  cover: siteUrl('echo-books/dragon.webp'),
  wornCover: siteUrl('echo-archive/learning-book-cover.webp'),
  chosen: false,
}

export function currentEchoBook(): EchoBook {
  const id = chosenEchoBookId()
  if (!id) return DRAGON_BOOK
  return {
    id,
    name: ECHO_BOOK_NAMES[id],
    cover: siteUrl(`echo-books/${id}.webp`),
    wornCover: siteUrl(`echo-books/${id}-worn.webp`),
    chosen: true,
  }
}

// いまの学びの書。ほかのタブで本を選んだときも追従する。
export function useEchoBook(): EchoBook {
  const [book, setBook] = useState(currentEchoBook)
  useEffect(() => {
    const refresh = () => setBook((current) => {
      const next = currentEchoBook()
      return next.id === current.id ? current : next
    })
    window.addEventListener('storage', refresh)
    window.addEventListener('focus', refresh)
    window.addEventListener('pageshow', refresh)
    return () => {
      window.removeEventListener('storage', refresh)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('pageshow', refresh)
    }
  }, [])
  return book
}
