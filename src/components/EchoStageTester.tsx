import { useState } from 'react'
import { Sparkles, Undo2, WandSparkles } from 'lucide-react'
import type { GenreId } from '../lib/data'
import type { EchoStage } from '../lib/echo'
import { ECHO_APPEARANCES, ECHO_GROWTH_STAGES, echoGrowthLabel } from '../lib/echo'
import type { EchoRebelTypeId } from '../lib/echo-art'
import { ECHO_ASSET_NAMES, ECHO_FORM_ART, ECHO_REBEL_TYPES, echoArt } from '../lib/echo-art'
import './EchoStageTester.css'

// 全体管理（管理者だけ）の「エコーの進化（テスト用）」。
// エコーを前の段階へ戻したり（退化）、段階・系統・タイプ・資産を自由に選んで、その姿にしたりする。
// 変わるのは、ログイン中の管理者自身のエコーだけ。学びのページや物語の進み具合、名前、生命力はそのまま。

export type EchoLook = { stage: EchoStage; form: GenreId; rebelType: EchoRebelTypeId | null; asset: GenreId | null }

const FORMS = Object.keys(ECHO_FORM_ART) as GenreId[]
const ASSETS = Object.keys(ECHO_ASSET_NAMES) as GenreId[]
const STAGES: EchoStage[] = [0, 1, 2, 3]
// 絵がまだない段階（成体・完全体）は、選べない形で見せておく
const LATER_STAGES = ECHO_GROWTH_STAGES.slice(3)

function lookArt({ stage, form, rebelType, asset }: EchoLook) {
  if (stage === 0) return { ...ECHO_APPEARANCES[0], name: '託された卵' }
  return echoArt({ stage, form, rebelType, asset, vitality: 100 })
}

export default function EchoStageTester({ current, eggReceived, onApply, onEvolve }: {
  current: EchoLook
  eggReceived: boolean
  /** その場で、選んだ姿にする */
  onApply: (look: EchoLook) => void
  /** 1つ前の段階に戻してから、進化の演出（/evolution/）でその姿にする */
  onEvolve: (look: EchoLook) => void
}) {
  const [stage, setStage] = useState<EchoStage>(current.stage)
  const [form, setForm] = useState<GenreId>(current.form)
  const [type, setType] = useState<EchoRebelTypeId>(
    current.rebelType && ECHO_REBEL_TYPES[current.rebelType].form === current.form ? current.rebelType : ECHO_FORM_ART[current.form].types[0],
  )
  const [asset, setAsset] = useState<GenreId>(current.asset ?? 'financial')
  const [message, setMessage] = useState('')

  const look: EchoLook = { stage, form, rebelType: stage >= 2 ? type : null, asset: stage === 3 ? asset : null }
  const art = lookArt(look)
  const now = lookArt(current)
  const describe = (target: EchoLook) => target.stage === 0 ? '卵' : `${echoGrowthLabel(target.stage)}の${lookArt(target).name}`
  const canDevolve = eggReceived && current.stage > 0

  const chooseForm = (next: GenreId) => {
    setForm(next)
    if (ECHO_REBEL_TYPES[type].form !== next) setType(ECHO_FORM_ART[next].types[0])
  }
  const apply = (target: EchoLook) => {
    onApply(target)
    setStage(target.stage)
    setMessage(`${describe(target)}にしました。`)
  }
  const devolve = () => {
    const back = (current.stage - 1) as EchoStage
    apply({ stage: back, form: current.form, rebelType: back >= 2 ? current.rebelType : null, asset: null })
  }

  return (
    <section className="settings-admin-section echo-tester" aria-labelledby="overall-echo-title">
      <div className="settings-preference-row">
        <div className="settings-preference-icon" aria-hidden="true"><Sparkles size={20} /></div>
        <div className="settings-preference-copy">
          <strong id="overall-echo-title">エコーの進化（テスト用）</strong>
          <span>エコーを前の段階へ戻したり、進化先を自由に選んだりできます</span>
        </div>
      </div>

      <div className="echo-tester-now">
        <img src={eggReceived ? now.src : ECHO_APPEARANCES[0].src} alt="" className={eggReceived ? '' : 'is-hidden'} />
        <p><small>いまのエコー</small><strong>{eggReceived ? describe(current) : '最初のエコー（ドラゴン）'}</strong></p>
        <button type="button" className="overall-management-book-open" onClick={devolve} disabled={!canDevolve}>
          <Undo2 size={16} />
          <span>{canDevolve ? `${echoGrowthLabel((current.stage - 1) as EchoStage)}に退化させる` : 'これより前の段階はありません'}</span>
        </button>
      </div>

      <div className="echo-tester-choose">
        <figure>
          <img src={art.src} alt="" />
          <figcaption>{describe(look)}</figcaption>
        </figure>
        <div className="echo-tester-options">
          <fieldset>
            <legend>段階</legend>
            <div className="echo-tester-row">
              {STAGES.map((item) => (
                <button type="button" key={item} aria-pressed={stage === item} onClick={() => setStage(item)}>{echoGrowthLabel(item)}</button>
              ))}
              {LATER_STAGES.map((item) => <button type="button" key={item.id} disabled title="絵がまだないため選べません">{item.label}（準備中）</button>)}
            </div>
          </fieldset>
          {stage >= 1 && (
            <fieldset>
              <legend>系統</legend>
              <div className="echo-tester-row has-art">
                {FORMS.map((item) => (
                  <button type="button" key={item} aria-pressed={form === item} onClick={() => chooseForm(item)}>
                    <img src={echoArt({ stage: 1, form: item }).src} alt="" loading="lazy" /><span>{ECHO_FORM_ART[item].family}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          {stage >= 2 && (
            <fieldset>
              <legend>タイプ</legend>
              <div className="echo-tester-row has-art">
                {ECHO_FORM_ART[form].types.map((item) => (
                  <button type="button" key={item} aria-pressed={type === item} onClick={() => setType(item)}>
                    <img src={echoArt({ stage: 2, form, rebelType: item }).src} alt="" loading="lazy" /><span>{ECHO_REBEL_TYPES[item].name}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          {stage === 3 && (
            <fieldset>
              <legend>資産</legend>
              <div className="echo-tester-row has-art">
                {ASSETS.map((item) => (
                  <button type="button" key={item} aria-pressed={asset === item} onClick={() => setAsset(item)}>
                    <img src={echoArt({ stage: 3, form, rebelType: type, asset: item }).src} alt="" loading="lazy" /><span>{ECHO_ASSET_NAMES[item]}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          )}
        </div>
      </div>

      {!eggReceived && <p className="settings-admin-note echo-tester-caution">いまは最初のエコー（ドラゴン）がいます。姿を選ぶと卵を受け取ったあとの状態になり、最初のエコーへは「全ての進行をリセット」でしか戻れません。</p>}
      <div className="echo-tester-actions">
        {stage >= 2 && (
          <button type="button" className="overall-management-book-open" onClick={() => onEvolve(look)}><WandSparkles size={16} /><span>進化の演出を見る</span></button>
        )}
        <button type="button" className="overall-management-book-open is-create" onClick={() => apply(look)}><Sparkles size={16} /><span>この姿にする</span></button>
      </div>
      <p className="echo-tester-message" role="status">{message}</p>
      <p className="settings-admin-note">変わるのは、あなた自身のエコーだけです。学びのページ・物語の進み具合・名前・生命力はそのまま残ります。「進化の演出を見る」では、1つ前の段階に戻してから、選んだ姿への進化が始まります。</p>
    </section>
  )
}
