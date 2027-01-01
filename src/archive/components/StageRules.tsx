import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
import { HINT_LABELS, stageHintParts, type UnlockRule } from '../stageRules'
import type { VolumeStage } from '../types'

// 画面に出す形：「クイズ解放」「ページ獲得」の小さな札と、一言
export function StageHint({ stage, owned, open, quizzable = true }: { stage: VolumeStage; owned: number; open: boolean; quizzable?: boolean }) {
  const { kind, text } = stageHintParts(stage, owned, open, quizzable)
  return <>{kind !== 'none' && <em className={`rule-kind is-${kind}`}>{HINT_LABELS[kind]}</em>}<span>{text}</span></>
}
export const RuleKind = ({ kind, children }: { kind: 'unlock' | 'gain'; children: ReactNode }) => <em className={`rule-kind is-${kind}`}>{children}</em>

export function UnlockRuleList({ rules }: { rules: UnlockRule[] }) {
  return (
    <ul className="unlock-rules">
      {rules.map((rule) => (
        <li key={rule.text} className={rule.met ? 'is-met' : ''}>
          {rule.met ? <Check size={13} aria-hidden="true" /> : <i aria-hidden="true">・</i>}
          <span>{rule.text}</span>
          {rule.met && <span className="sr-only">（満たしています）</span>}
        </li>
      ))}
    </ul>
  )
}
