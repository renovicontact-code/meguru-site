import { siteUrl } from '@/lib/site-root'
import { useState } from 'react'
import type { CSSProperties } from 'react'
import { ArrowLeft, Leaf, Sprout } from 'lucide-react'
import { FluidSceneArtwork } from './Sanctuary'

type Quadrant2Item = {
  id: string
  title: string
  tag: string
  detail: string
}

const SAMPLE_ITEMS: Quadrant2Item[] = [
  { id: 'learning', title: '学びの動画を30分観る', tag: '学び', detail: '急がなくても、続けると将来の自分が変わる時間。' },
  { id: 'money', title: '家計の固定費をひとつ見直す', tag: 'お金', detail: '緊急ではないけれど、毎月の安心につながる小さな一手。' },
  { id: 'health', title: '30分、ゆっくり散歩する', tag: '健康', detail: '体と心を整える、未来への種まき。' },
  { id: 'relationship', title: '大切な人に近況を伝える', tag: '人間関係', detail: '日々のつながりをそっと育てるひとこと。' },
]

export default function Quadrant2List({ onBack }: { onBack: () => void }) {
  const [done, setDone] = useState<string[]>([])
  const toggle = (id: string) => {
    setDone((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])
  }

  return (
    <main className="quadrant2-screen" aria-labelledby="quadrant2-title">
      <FluidSceneArtwork
        className="dragon-salon-backdrop"
        landscapeSrc={siteUrl('quadrant2/second-quadrant-garden.webp')}
        portraitSrc={siteUrl('quadrant2/second-quadrant-garden.webp')}
      />
      <header className="quadrant2-header">
        <button type="button" className="quadrant2-back" onClick={onBack}>
          <ArrowLeft size={18} aria-hidden="true" /> すみかへ戻る
        </button>
        <span className="quadrant2-header-title">第2象限リスト</span>
      </header>

      <section className="quadrant2-panel">
        <div className="quadrant2-panel-heading">
          <Sprout size={26} strokeWidth={1.4} aria-hidden="true" />
          <div>
            <p className="quadrant2-panel-eyebrow">緊急ではないけれど、大切なこと</p>
            <h1 id="quadrant2-title">第2象限リスト</h1>
          </div>
        </div>
        <p className="quadrant2-panel-lead">
          小さな花壇の芽のように、未来の自分をゆっくり育てるための仮のリストです。
        </p>
        <ul className="quadrant2-items">
          {SAMPLE_ITEMS.map((item, index) => {
            const checked = done.includes(item.id)
            return (
              <li key={item.id} style={{ '--quadrant-index': index } as CSSProperties}>
                <button
                  type="button"
                  className={`quadrant2-item${checked ? ' is-done' : ''}`}
                  onClick={() => toggle(item.id)}
                  aria-pressed={checked}
                >
                  <span className="quadrant2-item-check" aria-hidden="true">{checked ? '✓' : ''}</span>
                  <span className="quadrant2-item-copy">
                    <span className="quadrant2-item-top"><strong>{item.title}</strong><em>{item.tag}</em></span>
                    <small>{item.detail}</small>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        <p className="quadrant2-note"><Leaf size={14} aria-hidden="true" /> これは試作の仮リストです。あとで追加・編集できるようにしていきます。</p>
      </section>
    </main>
  )
}
