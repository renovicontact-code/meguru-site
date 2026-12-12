// エコーの絵の対応表（静的ページ用）。src/lib/echo-art.ts と docs/echo-evolution.md と同じ内容にそろえる。
//   echo-art/infant/<幼児期の形態>-<段階>.webp           … 4形態 × 生命力4段階
//   echo-art/rebel/<反抗期のタイプ>-<段階>.webp           … 12タイプ × 生命力4段階
//   echo-art/adolescent/<タイプ>-<資産>-<段階>.webp       … 12タイプ × 4資産 × 生命力4段階
// 段階：1＝生命力100％（76〜100）、2＝75％以下（51〜75）、3＝50％以下（26〜50）、4＝25％以下（0〜25）
// 表情（生命力100％の絵だけ）：<上と同じ名前>-smile.webp（笑顔）・<上と同じ名前>-think.webp（考えている表情）
//   MeguruEchoArt.art({ ..., expression: 'smile' | 'think' }) … 生命力76〜100のときだけ表情の絵になる（それ以外はいつもの絵）
//
//   MeguruEchoArt.art({ stage, form, type, asset, vitality }) … { src, alt, name, level, levelLabel }
//   MeguruEchoArt.rebelTypeFor(form, saved) … 保存済みのタイプがその形態のものなら、それを返す（無ければ null）
//   MeguruEchoArt.randomRebelType(form)     … 3タイプの中からランダムに1つ
(() => {
  'use strict'
  if (window.MeguruEchoArt) return

  const script = document.currentScript
  const ROOT = (() => {
    try { return new URL('../', script?.src || window.location.href).href } catch { return window.__SITE_ROOT__ || '/' }
  })()

  const FORMS = Object.freeze({
    financial: Object.freeze({ infant: 'forest', family: '森系', infantName: '森系エコー', types: Object.freeze(['kodachi', 'mushi', 'hana']) }),
    human: Object.freeze({ infant: 'animal', family: '獣系', infantName: 'アニマルエコー', types: Object.freeze(['moujuu', 'genjuu', 'marumoko']) }),
    relationship: Object.freeze({ infant: 'dragon', family: 'ドラゴン系', infantName: 'ドラゴンエコー', types: Object.freeze(['ryujin', 'hireshippo', 'tsuno']) }),
    experience: Object.freeze({ infant: 'spirit', family: '精霊系', infantName: '精霊エコー', types: Object.freeze(['genso', 'kamen', 'hoshi']) }),
  })
  const TYPES = Object.freeze({
    kodachi: Object.freeze({ form: 'financial', name: 'こだち森' }),
    mushi: Object.freeze({ form: 'financial', name: 'むし森' }),
    hana: Object.freeze({ form: 'financial', name: '花森' }),
    moujuu: Object.freeze({ form: 'human', name: 'もうじゅう獣' }),
    genjuu: Object.freeze({ form: 'human', name: 'げんじゅう獣' }),
    marumoko: Object.freeze({ form: 'human', name: 'まるもこ獣' }),
    ryujin: Object.freeze({ form: 'relationship', name: 'りゅうじんドラゴン' }),
    hireshippo: Object.freeze({ form: 'relationship', name: 'ひれしっぽドラゴン' }),
    tsuno: Object.freeze({ form: 'relationship', name: 'つのドラゴン' }),
    genso: Object.freeze({ form: 'experience', name: 'げんそ精霊' }),
    kamen: Object.freeze({ form: 'experience', name: '仮面精霊' }),
    hoshi: Object.freeze({ form: 'experience', name: '星精霊' }),
  })
  const ASSETS = Object.freeze({ financial: '金融資産', human: '人的資産', relationship: '関係資産', experience: '経験資産' })
  const LEVELS = Object.freeze([
    Object.freeze({ level: 1, min: 76, max: 100, label: '生命力100％' }),
    Object.freeze({ level: 2, min: 51, max: 75, label: '生命力75％以下' }),
    Object.freeze({ level: 3, min: 26, max: 50, label: '生命力50％以下' }),
    Object.freeze({ level: 4, min: 0, max: 25, label: '生命力25％以下' }),
  ])

  const formOf = (form) => FORMS[form] ? form : 'financial'

  function vitalityLevel(vitality) {
    const number = Number(vitality)
    const value = Number.isFinite(number) ? Math.min(100, Math.max(0, Math.round(number))) : 100
    return (LEVELS.find((item) => value >= item.min && value <= item.max) || LEVELS[0]).level
  }

  function rebelTypeFor(form, saved) {
    return typeof saved === 'string' && TYPES[saved] && TYPES[saved].form === formOf(form) ? saved : null
  }

  function randomRebelType(form) {
    const types = FORMS[formOf(form)].types
    return types[Math.min(types.length - 1, Math.floor(Math.random() * types.length))]
  }

  const EXPRESSIONS = Object.freeze({ smile: '笑顔', think: '考えている表情' })

  function art(options = {}) {
    const base = baseArt(options)
    const expression = options.expression
    if (!EXPRESSIONS[expression] || base.level !== 1) return base
    return Object.assign({}, base, {
      src: base.src.replace(/-1\.webp$/, `-${expression}.webp`),
      alt: base.alt.replace(/（[^）]*）$/, `（${EXPRESSIONS[expression]}）`),
    })
  }

  function baseArt({ stage = 1, form, type = null, asset = null, vitality = 100 } = {}) {
    const formId = formOf(form)
    const info = FORMS[formId]
    const level = vitalityLevel(vitality)
    const levelLabel = LEVELS[level - 1].label
    if (Number(stage) <= 1) {
      return { src: `${ROOT}echo-art/infant/${info.infant}-${level}.webp`, alt: `幼児期の${info.infantName}（${levelLabel}）`, name: info.infantName, level, levelLabel }
    }
    const typeId = rebelTypeFor(formId, type) || info.types[0]
    const typeName = TYPES[typeId].name
    if (Number(stage) === 2) {
      return { src: `${ROOT}echo-art/rebel/${typeId}-${level}.webp`, alt: `反抗期の${typeName}（${levelLabel}）`, name: typeName, level, levelLabel }
    }
    const assetId = ASSETS[asset] ? asset : 'financial'
    const name = `${ASSETS[assetId]}の${typeName}`
    return { src: `${ROOT}echo-art/adolescent/${typeId}-${assetId}-${level}.webp`, alt: `思春期の${name}（${levelLabel}）`, name, level, levelLabel }
  }

  window.MeguruEchoArt = Object.freeze({ FORMS, TYPES, ASSETS, LEVELS, vitalityLevel, rebelTypeFor, randomRebelType, art })
})()
