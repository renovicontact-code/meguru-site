import type { AssetPages } from '../archive/BookTurntable'
import { isAdmin } from './account'

// 確認用（管理者だけ）：全体管理の「学びの書（テスト用）」で選んだとおりの本を、学びのページで手に取る。
// sessionStorage に置くので、読み込み直しても続き、タブを閉じると終わる。会員の記録（獲得したページ・本をひらいた日時）は変えない。
const TEST_KEY = 'meguru-book-test-v1'

/** ためす中身。書いていない項目は、自分の記録のまま。ためすものが増えたら、ここと readBookTest に足す */
export type BookTest = {
  /** 本にとじてある、学びのページの数 */
  pages?: number
  /** ひらかなかった日数（表紙のほこり。0 は、ほこりなし） */
  dust?: number
}

export function readBookTest(): BookTest {
  if (!isAdmin()) return {}
  try {
    const { pages, dust } = JSON.parse(window.sessionStorage.getItem(TEST_KEY) ?? '{}') as BookTest
    const within = (value: number | undefined, most: number) => Number.isInteger(value) && value! >= 0 && value! <= most
    return { ...(within(pages, 2000) ? { pages } : null), ...(within(dust, 365) ? { dust } : null) }
  } catch { return {} }
}

/** 変えたい項目だけを渡す（undefined にすると、自分の記録に戻る） */
export function saveBookTest(change: BookTest): BookTest {
  if (!isAdmin()) return {}
  const next = { ...readBookTest(), ...change }
  try { window.sessionStorage.setItem(TEST_KEY, JSON.stringify(next)) } catch { /* 保存できないときは、記録の本のまま */ }
  return next
}

/** ためすページを、金融 4：人的 3：関係 2：経験 1 に分ける（足りないぶんは、端数の大きい資産から） */
export function testAssetPages(total: number): AssetPages {
  const pages: AssetPages = { financial: 0, human: 0, relationship: 0, experience: 0 }
  const shares = [['financial', 0.4], ['human', 0.3], ['relationship', 0.2], ['experience', 0.1]] as const
  for (const [id, share] of shares) pages[id] = Math.floor(total * share + 1e-9)
  const rest = total - pages.financial - pages.human - pages.relationship - pages.experience
  const most = [...shares].sort((a, b) => ((total * b[1] + 1e-9) % 1) - ((total * a[1] + 1e-9) % 1))
  for (const [id] of most.slice(0, rest)) pages[id] += 1
  return pages
}
