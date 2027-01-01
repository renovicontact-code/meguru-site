import { VOLUME_LABELS } from './learning'
import { learningPages } from '../lib/learning-pages'
import type { Book, VolumeStage } from './types'

// 学びのページの段階（初級・中級・上級）の、クイズの解放とページの獲得のきまり。
// 一覧・記録の画面・読む画面と、一冊の学びの書（reader/）で、同じものを使う。画面に出す形は components/StageRules.tsx

export const STAGE_MARKS: Record<VolumeStage, string> = { 1: '初', 2: '中', 3: '上' }

// クイズの解放条件（箇条書きで一言ずつ）。初級は、その動画を再生すると解放（動画サイトで再生する。獲得済みなら満たしている）。
// 中級・上級は、前の級のクイズのクリアと、物語のシーン5（まだのときだけ出す）。
// ページの獲得条件は、その級のクイズのクリア（4問すべてに答えればクリア。正解の数は問わない）。クイズのないページは初級だけ（タスクの完了で受け取る）。
// 条件を増やすとき（学んでから何日たったか など）は、unlockRules に一行ずつ足す。
// 予定：中級は1週間後、上級は1か月後に開く条件を、すべての動画に共通で入れる（2026-12-26 の依頼。いまはテスト段階なので入れない）
//（解放のしくみは、初級は public/video-learning/video-site-ui.js の videoStarted、中級・上級は public/meguru/learning-pages.js の quizAvailable）
// 「クイズの解放」と「ページの獲得」は、同じ色の系統のまま、枠だけ（解放）と塗り（獲得）で分ける（.rule-kind.is-unlock / .is-gain）
export type UnlockRule = { text: string; met: boolean }
export function unlockRules(stage: VolumeStage, owned: number, open: boolean, quizzable = true): UnlockRule[] {
  if (!quizzable) return [{ text: 'クイズなし', met: false }]
  if (stage === 1) return [{ text: '動画を再生する', met: owned >= 1 }]
  const rules: UnlockRule[] = [{ text: `${VOLUME_LABELS[(stage - 1) as VolumeStage]}のクイズをクリア`, met: owned >= stage - 1 }]
  if (!open) rules.push({ text: '物語のシーン5を終える', met: false })
  return rules
}
export const gainRule = (stage: VolumeStage, quizzable = true) => (quizzable ? `${VOLUME_LABELS[stage]}のクイズをクリア` : 'タスクを完了する')
// 札などに出す一言：まだ満たしていないクイズの解放条件。解放されていれば、ページの獲得条件
export type HintKind = 'unlock' | 'gain' | 'none'
export const HINT_LABELS: Record<HintKind, string> = { unlock: 'クイズ解放', gain: 'ページ獲得', none: '' }
export function stageHintParts(stage: VolumeStage, owned: number, open: boolean, quizzable = true): { kind: HintKind; text: string } {
  if (!quizzable) return stage > 1 ? { kind: 'none', text: 'クイズなし' } : { kind: 'gain', text: gainRule(1, false) }
  const unmet = unlockRules(stage, owned, open, quizzable).find((rule) => !rule.met)
  return unmet ? { kind: 'unlock', text: unmet.text } : { kind: 'gain', text: gainRule(stage, quizzable) }
}
// 文字だけ（title・読み上げ用）
export function stageHint(stage: VolumeStage, owned: number, open: boolean, quizzable = true) {
  const { kind, text } = stageHintParts(stage, owned, open, quizzable)
  return kind === 'none' ? text : `${HINT_LABELS[kind]}：${text}`
}

export const hasQuiz = (book: Pick<Book, 'id' | 'catalog'>) => learningPages().hasQuiz(book)
