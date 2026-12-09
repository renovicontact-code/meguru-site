import { siteUrl } from '@/lib/site-root'
import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, Feather, X } from 'lucide-react'
import AtmosphereCanvas from './AtmosphereCanvas'
import AssetInstruments from './AssetInstruments'
import BookVisual from './BookVisual'
import type { GenreId } from '../lib/data'
import { useEchoText } from '../lib/echo-name'

const STEPS = [
  {
    kicker: '01 · WRITE',
    title: '四冊の本に、学びを書く',
    description: '金融・人的・関係・経験。いちばん近い資産の本を選んでください。',
    detail: '表紙を選ぶと本が開きます。タイトルと本文は、開いた右頁へ直接書き込めます。出典や学んだきっかけも、あとから添えられます。',
  },
  {
    kicker: '02 · TEACH',
    title: 'できた本を、エコーに教える',
    description: '書き上げた本は、完成画面か本棚からエコーへ贈れます。',
    detail: 'エコーが本をひらくと、言葉が光になって届きます。教えた学びは記憶として残り、その本の資産が8つ育ちます。通常の「教える」では、毎回進化するわけではありません。',
  },
  {
    kicker: '03 · GROW',
    title: '育ち方を、四つの光で確かめる',
    description: '四つの計器は、エコーがどんな学びを受け取ってきたかを示します。',
    detail: '数字と光の環は、教えるたびに変化します。卵から生まれるときに選んだ学びが姿を決めます。Aは現在のエコー、Bはアニマル、Cはドラゴン、Dは精霊です。',
  },
  {
    kicker: '04 · REMEMBER',
    title: '記憶を見返し、また書く',
    description: 'エコーに教えた学びは、タイトル・本文・資産・日付と一緒に残ります。',
    detail: '「エコーの記憶」では、資産ごとに絞り込んで読み返せます。書いた文章が自動で書き換わることはありません。短いメモでも、立ち寄った本棚の一冊でも、そこから始められます。',
  },
]

type TutorialProps = {
  stats: Record<GenreId, number>
  reduced: boolean
  canCreate: boolean
  onClose: () => void
  onCreate: () => void
}

export default function Tutorial({ stats, reduced, canCreate, onClose, onCreate }: TutorialProps) {
  const echoText = useEchoText()
  const [step, setStep] = useState(0)
  const content = STEPS[step]
  const last = step === STEPS.length - 1

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
      if (event.key === 'ArrowRight') setStep((current) => Math.min(STEPS.length - 1, current + 1))
      if (event.key === 'ArrowLeft') setStep((current) => Math.max(0, current - 1))
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose])

  return (
    <section className="tutorial-overlay" role="dialog" aria-modal="true" aria-labelledby="tutorial-title">
      <AtmosphereCanvas reduced={reduced} />
      <header className="tutorial-topbar">
        <div className="brand-mark">
          <img className="brand-site-icon" src={siteUrl('meguru-salon-icon.png')} alt="" />
          <div><strong>{echoText('エコーと過ごすために')}</strong><span>A SMALL GUIDE</span></div>
        </div>
        <button type="button" className="icon-text-button" onClick={onClose} aria-label="チュートリアルを閉じる" autoFocus><X size={19} /><span>閉じる</span></button>
      </header>

      <div className="tutorial-layout">
        <div className="tutorial-visual" aria-hidden="true">
          <div className="tutorial-visual-frame" key={step}>
            {step === 0 && (
              <BookVisual
                open
                book={{ title: '今日、見つけたこと', body: '小さな気づきも、何度も読み返すたびに自分の言葉になっていく。', genre: 'experience', origin: '自分で作った' }}
              />
            )}
            {step === 1 && (
              <div className="tutorial-teaching-scene">
                <div className="tutorial-gift-book"><BookVisual compact book={{ title: 'あなたの学び', body: '', genre: 'human', origin: '自分で作った' }} /></div>
                <div className="tutorial-light-path"><i /><i /><i /><i /><i /></div>
                <img src={siteUrl('echo-art/infant/forest-1.webp')} alt="" />
              </div>
            )}
            {step === 2 && <AssetInstruments stats={stats} reduced={reduced} compact />}
            {step === 3 && (
              <div className="tutorial-memory-sheet">
                <span><Feather size={15} /> ECHO'S MEMORY</span>
                <h3>小さな習慣が自信になる</h3>
                <p>大きな目標を一日にできる小さな行動へ分ける。できた経験を重ねることが、次の挑戦への自信につながる。</p>
                <div><small>人的資産</small><small>2026.10.25</small></div>
                <i /><i /><i />
              </div>
            )}
          </div>
        </div>

        <div className="tutorial-copy" key={`copy-${step}`}>
          <span className="section-kicker">{content.kicker}</span>
          <h1 id="tutorial-title">{echoText(content.title)}</h1>
          <p className="tutorial-lead">{echoText(content.description)}</p>
          <p className="tutorial-detail">{echoText(content.detail)}</p>
          <div className="tutorial-pagination" aria-label={`チュートリアル ${step + 1} / ${STEPS.length}`}>
            {STEPS.map((item, index) => (
              <button
                type="button"
                key={item.kicker}
                className={index === step ? 'active' : index < step ? 'visited' : ''}
                onClick={() => setStep(index)}
                aria-label={`${index + 1}番目：${echoText(item.title)}`}
                aria-current={index === step ? 'step' : undefined}
              >{index < step ? <Check size={11} /> : index + 1}</button>
            ))}
          </div>
          <div className="tutorial-actions">
            <button type="button" className="text-light-button" onClick={() => setStep((current) => Math.max(0, current - 1))} disabled={step === 0}><ArrowLeft size={17} /> 前へ</button>
            {last ? (
              canCreate ? (
                <button type="button" className="primary-light-button" onClick={onCreate}>学びの書をつくる <ArrowRight size={17} /></button>
              ) : (
                <button type="button" className="primary-light-button" onClick={onClose}>すみかにもどる <ArrowRight size={17} /></button>
              )
            ) : (
              <button type="button" className="primary-light-button" onClick={() => setStep((current) => Math.min(STEPS.length - 1, current + 1))}>次へ <ArrowRight size={17} /></button>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
