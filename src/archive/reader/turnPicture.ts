// ページの DOM を、そのままの見た目で一枚の絵にする（曲がっている紙に貼るため）。
//
// ブラウザー自身に描かせる：ページの写しと、それに効いている CSS を SVG（foreignObject）に入れ、data: の画像として読む。
// だから、付箋・罫線・かすれた文字まで、止まっているページと同じ姿・同じ位置になる（字ごとに描きなおすと、少しずつずれる）。
// 大きさは CSS の zoom で変える。画像を引きのばすと、WebKit では回した影がずれるため。
// 画像の中からは外のファイルを読めないので、使っている画像は data: に直してから入れる。

type Rule = { text: string; needs: string[][]; media: string[] }

let catalog: { stamp: string; rules: Rule[] } | null = null
const written = new Map<string, string>()

/** CSS の量。あとから CSS が足されたら、集めなおす */
function stampOf(): string {
  let total = 0
  for (const sheet of document.styleSheets) { try { total += sheet.cssRules.length } catch { /* よその CSS は読めない */ } }
  return `${document.styleSheets.length}/${total}`
}

/** 丸かっこの外のカンマで分ける */
function splitList(text: string): string[] {
  const out: string[] = []
  let depth = 0
  let from = 0
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i]
    if (c === '(' || c === '[') depth += 1
    else if (c === ')' || c === ']') depth -= 1
    else if (c === ',' && depth === 0) { out.push(text.slice(from, i)); from = i + 1 }
  }
  out.push(text.slice(from))
  return out
}

/** 丸かっことその中身を取りのぞく（:is(…) や :not(…) は「当たるかもしれない」とみなす） */
function dropParens(text: string): string {
  let out = ''
  let depth = 0
  for (const c of text) {
    if (c === '(') depth += 1
    else if (c === ')') depth -= 1
    else if (depth === 0) out += c
  }
  return out
}

function collect(list: CSSRuleList, media: string[], rules: Rule[]) {
  for (const rule of list) {
    if (rule instanceof CSSStyleRule) {
      const selectors = splitList(rule.selectorText).filter((one) => !/:(hover|active|focus|target)|::(selection|placeholder|marker|-webkit-scroll|-moz)/.test(one))
      if (selectors.length) rules.push({ text: rule.cssText, media, needs: selectors.map((one) => (dropParens(one).match(/\.-?[_a-zA-Z][\w-]*/g) ?? []).map((name) => name.slice(1))) })
    } else if (rule instanceof CSSMediaRule) collect(rule.cssRules, [...media, rule.media.mediaText], rules)
    else if (rule instanceof CSSSupportsRule) { if (CSS.supports(rule.conditionText)) collect(rule.cssRules, media, rules) }
  }
}

function rulesNow(): Rule[] {
  const stamp = stampOf()
  if (catalog?.stamp !== stamp) {
    const rules: Rule[] = []
    for (const sheet of document.styleSheets) { try { collect(sheet.cssRules, [], rules) } catch { /* よその CSS */ } }
    catalog = { stamp, rules }
    written.clear()
  }
  return catalog.rules
}

/** vw・vh は、画像の中では画像の大きさになってしまうので、px に直す（data: の中には触れない） */
function fixUnits(text: string): string {
  return text.replace(/url\((?:"[^"]*"|'[^']*'|[^)]*)\)|(-?\d*\.?\d+)[sld]?v(w|h|min|max|i|b)\b/g, (all, value?: string, unit?: string) => {
    if (value === undefined) return all
    const w = window.innerWidth
    const h = window.innerHeight
    const base = unit === 'w' || unit === 'i' ? w : unit === 'h' || unit === 'b' ? h : unit === 'min' ? Math.min(w, h) : Math.max(w, h)
    return `${(Number(value) * base) / 100}px`
  })
}

/** 出てきたことのある部品の名前（class）に効く CSS */
const known = new Set<string>()
function stylesFor(names: Set<string>): string {
  const rules = rulesNow()
  names.forEach((name) => known.add(name))
  const key = `${known.size}/${window.innerWidth}x${window.innerHeight}`
  const kept = written.get(key)
  if (kept !== undefined) return kept
  written.clear()
  const text = rules
    .filter((rule) => rule.needs.some((need) => need.every((name) => known.has(name))) && rule.media.every((query) => window.matchMedia(query).matches))
    .map((rule) => fixUnits(rule.text)).join('\n')
  written.set(key, text)
  return text
}

/** 親から受けつぐ書体などの設定（写しを包む箱に、いまの値で書いておく） */
const INHERITED = [
  'color', 'font-family', 'font-size', 'font-style', 'font-weight', 'font-stretch', 'font-variant', 'font-feature-settings', 'font-kerning', 'font-variation-settings', 'font-optical-sizing', 'font-synthesis',
  'line-height', 'letter-spacing', 'word-spacing', 'text-align', 'text-align-last', 'text-indent', 'text-transform', 'text-shadow', 'text-rendering', 'text-spacing-trim', 'text-autospace', 'hanging-punctuation',
  'white-space', 'word-break', 'overflow-wrap', 'line-break', 'hyphens', 'direction', 'quotes', '-webkit-font-smoothing', '-webkit-text-size-adjust', 'text-size-adjust', '-webkit-locale',
]

const heights = new Map<string, string>()
/** 行の高さ。数だけの指定（子の字の大きさに合わせて変わる）かどうかは、計算後の値からは分からないので、大きな字でためす */
function lineHeightOf(parent: HTMLElement, settings: CSSStyleDeclaration): string {
  const own = settings.lineHeight
  if (own === 'normal') return own
  const key = `${own}/${settings.fontSize}`
  const kept = heights.get(key)
  if (kept) return kept
  const probe = document.createElement('i')
  probe.style.cssText = 'position:absolute;visibility:hidden;font-size:100px!important'
  parent.append(probe)
  const tall = getComputedStyle(probe).lineHeight
  probe.remove()
  const value = tall === own ? own : String(Math.round(parseFloat(tall) * 1000) / 1e5)
  heights.set(key, value)
  return value
}

const pictures = new Map<string, Promise<string>>()
/** 画像を data: に直す（一度読んだものは覚えておく。読めなかったものは、次にまた読む） */
function asData(url: string): Promise<string> {
  const kept = pictures.get(url)
  if (kept) return kept
  const made = (async () => {
    try {
      // ページがもう使っている画像なので、手もとに残っているものを読む。通信が止まっていたら、その画像だけ、なしにする
      const answer = await Promise.race([fetch(url, { cache: 'force-cache' }), pause(3000).then(() => null)])
      if (!answer?.ok) throw new Error('読めなかった')
      const blob = await answer.blob()
      return await new Promise<string>((ok, no) => {
        const reader = new FileReader()
        reader.onload = () => ok(String(reader.result))
        reader.onerror = no
        reader.readAsDataURL(blob)
      })
    } catch { pictures.delete(url); return '' }
  })()
  pictures.set(url, made)
  return made
}

// 「url(…)」を、引用符ごとひとかたまりで読む。data: の画像の中にある url(%23…) を、外のファイルと取りちがえないため。
// &quot; は、書きだした写し（XML）の style 属性の中の引用符
const LINK = /url\(\s*(?:"((?:[^"\\]|\\[^])*)"|'((?:[^'\\]|\\[^])*)'|&quot;((?:(?!&quot;)[^])*)&quot;|([^"'()\s]+))\s*\)/g
const isOutside = (url: string) => url !== '' && !/^(?:data:|#|%23|blob:|about:)/i.test(url)

async function inlineUrls(text: string): Promise<string> {
  const found = new Set<string>()
  for (const hit of text.matchAll(LINK)) { const url = hit[1] ?? hit[2] ?? hit[3] ?? hit[4]; if (isOutside(url)) found.add(url) }
  if (!found.size) return text
  const data = new Map<string, string>()
  await Promise.all([...found].map(async (url) => { data.set(url, await asData(new URL(url.replace(/&amp;/g, '&'), document.baseURI).href)) }))
  return text.replace(LINK, (all, a?: string, b?: string, c?: string, d?: string) => {
    const url = data.get(a ?? b ?? c ?? d ?? '')
    const mark = c === undefined ? '"' : '&quot;'
    return url ? `url(${mark}${url}${mark})` : all
  })
}

const escapeText = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')

/** ページの写しと CSS を、一枚の SVG にする */
async function sheetOf(source: HTMLElement, width: number, height: number, density: number): Promise<{ svg: string; nested: boolean }> {
  const copy = source.cloneNode(true) as HTMLElement
  copy.style.transform = 'none'
  copy.style.willChange = 'auto'
  copy.style.visibility = 'visible'
  const names = new Set<string>()
  source.classList.forEach((name) => names.add(name))
  source.querySelectorAll('[class]').forEach((item) => item.classList.forEach((name) => names.add(name)))
  const parent = source.parentElement ?? document.body
  const settings = getComputedStyle(parent)
  let node: HTMLElement = document.createElement('div')
  for (const name of INHERITED) { const value = settings.getPropertyValue(name); if (value) node.style.setProperty(name, value) }
  node.style.setProperty('line-height', lineHeightOf(parent, settings))
  node.style.setProperty('display', 'contents')
  node.append(copy)
  // 親をたどって、同じ名前・同じ class の箱で包む（「body h2」「.a .b」のような指定が効くように）。箱そのものは形を持たない
  for (let above: HTMLElement | null = parent; above; above = above.parentElement) {
    const box = document.createElement(above.localName)
    above.classList.forEach((name) => names.add(name))
    for (const { name, value } of above.attributes) if (/^(class|id|lang|dir|data-.*)$/.test(name)) box.setAttribute(name, value)
    // style に直に書いてある変数も、渡す（大きな画像は、ページの中では使わないので入れない）
    for (const name of above.style) if (name.startsWith('--')) { const value = above.style.getPropertyValue(name); if (!value.includes('url(')) box.style.setProperty(name, value) }
    box.setAttribute('data-turn-wrap', '')
    box.append(node)
    node = box
  }
  for (const image of copy.querySelectorAll('img')) {
    const url = image.currentSrc || image.src
    image.removeAttribute('srcset')
    image.removeAttribute('loading')
    if (url && !url.startsWith('data:')) image.src = await asData(url)
  }
  const [css, body] = await Promise.all([inlineUrls(stylesFor(names)), inlineUrls(new XMLSerializer().serializeToString(node))])
  const w = Math.ceil(width * density)
  const h = Math.ceil(height * density)
  const root = getComputedStyle(document.documentElement).fontSize
  // 動きのとちゅうの姿ではなく、落ちついた姿を描く。包む箱は、色や書体だけを渡し、飾りは出さない
  const calm = `[data-turn-wrap]{display:contents!important;visibility:visible!important}[data-turn-wrap]::before,[data-turn-wrap]::after{content:none!important;display:none!important}*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}`
  const clean = body.replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" style="font-size:${root}"><style>${escapeText(css)}${calm}${density > 1 ? FINE : ''}</style><foreignObject x="0" y="0" width="${w}" height="${h}"><div xmlns="http://www.w3.org/1999/xhtml" style="zoom:${density};position:relative;width:${width}px;height:${height}px;overflow:hidden">${clean}</div></foreignObject></svg>`
  return { svg, nested: /url\((?:"|&quot;|')?data:/.test(svg) || copy.querySelector('img') !== null }
}

// Linux・ChromeOS の Chrome は、画素の細かい画面でだけ、字を置く高さの丸めかたを変える。画像の中は「あらい画面」とみなされ、字が 1 画素ずれるので、合わせておく
const FINE = /\b(Linux|CrOS)\b.*Chrome\//.test(navigator.userAgent) && !/Android/.test(navigator.userAgent) ? '*{text-rendering:geometricPrecision!important}' : ''

const pause = (ms: number) => new Promise((ok) => window.setTimeout(ok, ms))
const isWebKit = () => 'GestureEvent' in window || /\bAppleWebKit\b(?!.*Chrom)/.test(navigator.userAgent)

/** これより長くかかる絵は、あきらめる（通信が止まったときなどに、ずっと待たないように） */
const TOO_LONG = 8000

/** ページの絵（まだ大きな画像の形）。読めなければ null */
export function takePicture(source: HTMLElement, width: number, height: number, density: number): Promise<HTMLImageElement | null> {
  return Promise.race([drawPicture(source, width, height, density), pause(TOO_LONG).then(() => null)])
}

async function drawPicture(source: HTMLElement, width: number, height: number, density: number): Promise<HTMLImageElement | null> {
  try {
    const { svg, nested } = await sheetOf(source, width, height, density)
    const image = new Image()
    image.decoding = 'async'
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
    try { await image.decode() } catch { await new Promise((ok, no) => { if (image.complete && image.naturalWidth) ok(null); else { image.onload = ok; image.onerror = no } }) }
    if (nested && isWebKit()) {
      // WebKit は、画像の中の画像（紙のしみやかすれの型）が間に合わないうちに「読めた」と言う。一度描かせて、待つ
      const spare = document.createElement('canvas')
      spare.width = spare.height = 1
      spare.getContext('2d')?.drawImage(image, 0, 0)
      await pause(90)
    }
    return image
  } catch { return null }
}

let works: Promise<boolean> | null = null
/** この画面で、上のやりかたが正しく使えるか（位置・大きさ・読みだしの制限）を、小さな絵で一度だけ確かめる */
export function canTakePictures(): Promise<boolean> {
  works ??= (async () => {
    try {
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><foreignObject x="0" y="0" width="80" height="80"><div xmlns="http://www.w3.org/1999/xhtml" style="zoom:2;position:relative;width:40px;height:40px;overflow:hidden;background:#fff"><div style="position:absolute;left:10px;top:0;width:20px;height:40px;overflow:hidden"><div style="position:relative;transform:translateX(-30px);width:80px;height:40px"><b style="position:absolute;left:30px;top:20px;width:10px;height:10px;background:#000"></b></div></div></div></foreignObject></svg>'
      const image = new Image()
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 80
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) return false
      ctx.drawImage(image, 0, 0)
      const dark = (x: number, y: number) => { const [r, , , a] = ctx.getImageData(x, y, 1, 1).data; return a > 200 && r < 90 }
      // 黒い四角は (20,40) から 20×20
      return dark(30, 50) && dark(22, 42) && dark(37, 57) && !dark(16, 50) && !dark(44, 50) && !dark(30, 36) && !dark(30, 64)
    } catch { return false }
  })()
  return works
}
