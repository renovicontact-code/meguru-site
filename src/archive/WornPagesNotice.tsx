import { ArrowRight, BookOpen, CloudFog, Gift } from 'lucide-react'
import { useEchoText } from '../lib/echo-name'
import Phrases from './reader/Phrases'
import { useWornPages, WORN_PAGES_THRESHOLD } from './wornPages'

// 生命力が 51％を切っているあいだだけ出す、学びの書がかすれている理由の説明。
// 説明そのものは、かすれさせずにはっきり読めるようにする。
export default function WornPagesNotice({ className = '' }: { className?: string }) {
  const { wear, vitality, pendingPages, canGive, onGive, onLearn } = useWornPages()
  const echoText = useEchoText()
  if (wear === 'intact' || vitality === null) return null
  const tattered = wear === 'tattered'
  return (
    <aside className={`worn-pages-notice is-${wear} ${className}`} aria-label={echoText('学びの書がかすれている理由')}>
      <span className="worn-pages-notice-icon" aria-hidden="true"><CloudFog size={22} strokeWidth={1.6} /></span>
      <div className="worn-pages-notice-copy">
        <p className="worn-pages-notice-kicker">
          <span>{tattered ? '記憶がほどけかけています' : '記憶がかすれています'}</span>
          <b>{echoText('エコー')}の生命力 {vitality}％</b>
        </p>
        <p className="worn-pages-notice-text">
          <Phrases text={tattered
            ? echoText('エコーの生命力がほとんど残っていないせいで、学びの書の記憶がひどくあいまいになっている。ページは破れ、文字は跡しか残っていないようだ……')
            : echoText('エコーの生命力が弱まっているせいで、学びの書の記憶があいまいになり、ページの文字がにじんで読めなくなっているようだ……')} />
        </p>
        <p className="worn-pages-notice-hint"><Phrases text={echoText(`学びのページをエコーに与えて、生命力が${WORN_PAGES_THRESHOLD}％以上に戻ると、ページはもとの姿に戻ります。`)} /></p>
      </div>
      {canGive && pendingPages > 0 && onGive
        ? <button type="button" className="worn-pages-notice-action" onClick={onGive}><Gift size={16} aria-hidden="true" /><span>{echoText('エコーにページを与える')}<small>まだ与えていないページ {pendingPages}枚</small></span><ArrowRight size={15} aria-hidden="true" /></button>
        : onLearn
          ? <button type="button" className="worn-pages-notice-action" onClick={onLearn}><BookOpen size={16} aria-hidden="true" /><span>動画で学んで、ページを手に入れる<small>新しいページを与えると回復します</small></span><ArrowRight size={15} aria-hidden="true" /></button>
          : null}
    </aside>
  )
}
