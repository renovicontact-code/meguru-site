import type { Glyphs } from './glyphs'
import { headlineMarks } from './lines'
import { TITLE_TRACKING, type Typeset } from './typeset'
import type { VolumeStage } from '../types'

// 見出しの行分け：題を、意味の切れ目で行に分ける。
// ブラウザーにまかせると「親の / 世代と今の違い」「使い / 方」のように切れるので、本を組む人がするように、切れ目を選ぶ。
// 行の数はいちばん少なくし、その中で「句読点のあと → かっこの前後 → 助詞のあと → 語尾のあと」の順に好み、行の長さもそろえる。

const HIRAGANA = /[\u3041-\u309f]/
const KANJI = /[\u3400-\u9fff々]/
const KATAKANA = /[\u30a0-\u30ff]/
const OPENING = /[「『（【〈《“［(]/
const CLOSING = /[、。？！?!」』）】〉》”］)…]/
const SPACE = /[\s\u3000]/
const LATIN = /[A-Za-z0-9&.,%％]/
/** 行の始めに置かない文字 */
const NOT_FIRST = /[、。，．・：；？！?!」』）】〉》”’)\]］…‥ーぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ％%]/
// 語のおわりになりやすい、ひらがな（助詞と、動詞・形容詞の終わり）
const WORD_END = /[はがをにでともへのやかねばいなるくうすむぶつぬただどずて]/
// 「使い道」「支払い額」のように、動詞の「い」で終わる語は、うしろの漢字と一つの語になる
const STEM = /[買払使扱違思言合追洗習誘願狙失争迷救補食担養負貰向]/
// 「立て直す」「当て字」の「て」
const TE_STEM = /[立捨育当建企隔]/
// 一つの語のとちゅう（送りがな＋漢字）になりやすい、ひらがな
const JOINT = /[いりきしちみびえけせれぎじげめ]/

function endsWord(chars: string[], index: number): boolean {
  const here = chars[index]
  const before = chars[index - 1] ?? ''
  const next = chars[index + 1]
  // 「お金」「ご飯」の前は、漢字の前と同じ
  const word = !HIRAGANA.test(next) || (/[おご]/.test(next) && KANJI.test(chars[index + 2] ?? ''))
  if (!HIRAGANA.test(here) || !word) return false
  if (here === 'い' && STEM.test(before)) return false
  if (here === 'て' && TE_STEM.test(before)) return false
  if (here === 'ら') return /[かたなだが]/.test(before)                          // から・たら・なら・ながら
  if (here === 'り') return before === 'よ'
  if (here === 'け') return before === 'だ'
  if (here === 'か' && /[0-9０-９一二三四五六七八九十数何]/.test(before)) return false        // 一か月・2か所
  if (here === 'の' && before === 'び' && next === '書') return false                       // 学びの書（名前）
  return WORD_END.test(here)
}

/** 題を、切ってよいところで分ける。ひらがなの助詞・語尾のあとに漢字・カタカナ・数字が来るところ、句読点・終わりかっこ・空白・中黒のあと、始めかっこの前 */
export function phrasesOf(text: string): string[] {
  const chars = Array.from(text)
  const phrases: string[] = []
  let current = ''
  chars.forEach((here, index) => {
    current += here
    const next = chars[index + 1]
    if (next === undefined || CLOSING.test(next) || SPACE.test(next) || OPENING.test(here)) return
    let cut: boolean
    if (SPACE.test(here)) cut = !(LATIN.test(chars[index - 1] ?? '') && LATIN.test(next))      // 「S&P 500」は切らない
    else if (CLOSING.test(here)) cut = /[、。？！?!…]/.test(here) || !HIRAGANA.test(next)          // 「…」は、「…」なら のように続くときは切らない
    else if (OPENING.test(next) || here === '・') cut = true
    else cut = endsWord(chars, index) && !/^[おごみ]$/.test(current)
    if (!cut) return
    phrases.push(current)
    current = ''
  })
  if (current) phrases.push(current)
  // 一文字だけの切れは、前につける
  return phrases.reduce<string[]>((list, phrase) => {
    if (list.length && Array.from(phrase.trim()).length < 2) list[list.length - 1] += phrase
    else list.push(phrase)
    return list
  }, [])
}

/** その切れ目で行を変えるときの、もったいなさ（小さいほどよい） */
function breakCost(phrase: string, next: string): number {
  const end = phrase.trimEnd().slice(-1)
  if (/[、。？！?!…]/.test(end) || SPACE.test(phrase.slice(-1))) return 0
  if (CLOSING.test(end) || OPENING.test(next[0])) return 0.8
  if (end === '・') return 1.4
  // 「は・で・から・たら・て」のあとは、文の切れ目に近い。「を・に」はうしろの動詞と、「の」と修飾語はうしろの名詞と、つながりが強い
  if (/[はばらてで]/.test(end)) return 1
  if (/[がもとやかけ]/.test(end)) return 1.25
  if (/[をにへく]/.test(end)) return 1.6
  return end === 'の' ? 2.1 : 1.8
}

/** 一行に入らない長い語（長いカタカナ語など）を、文字の種類の変わるところ・まんなかで分ける */
function shorten(phrase: string, room: number, widthOf: (text: string) => number): string[] {
  if (widthOf(phrase) <= room) return [phrase]
  const chars = Array.from(phrase)
  let best: { at: number; score: number } | null = null
  let longest = 0
  for (let at = 2; at < chars.length - 1 && widthOf(chars.slice(0, at).join('')) <= room; at += 1) {
    longest = at
    const [before, after] = [chars[at - 1], chars[at]]
    if (NOT_FIRST.test(after) || OPENING.test(before) || (LATIN.test(before) && LATIN.test(after))) continue
    // 同じ種類の字の続き・「話 / せた」「ポイント / を」のような、語と送りがな・助詞のあいだは、なるべく切らない
    const same = HIRAGANA.test(after) || [KANJI, KATAKANA].some((kind) => kind.test(before) && kind.test(after))
    // 「何をしているときが / うれしかった？」「減るのは / なぜ？」：ひらがなの続きの中では、助詞らしい「を・が・は」のあと
    const rest = chars.slice(at, at + 2).join('')
    const particle = before === 'を' || (before === 'が' && !/^[らんちるっ]/.test(rest)) || (before === 'は' && (rest === 'なぜ' || !/^[じずなたやさっ]/.test(rest)))
    const score = (particle ? 0.3 : same || (JOINT.test(before) && KANJI.test(after)) ? 1 : 0) + 2 * Math.abs(at / chars.length - 0.5)
    if (!best || score < best.score) best = { at, score }
  }
  // ごく狭いところでは、切りたくないところでも（「NASDAQ100」のような、長い英字）
  const at = best?.at ?? longest
  if (!at) return [phrase]
  return [chars.slice(0, at).join(''), ...shorten(chars.slice(at).join(''), room, widthOf)]
}

const kept = new Map<string, string[]>()

/** 題を行に分ける。room … 一行の長さ（字の大きさを 1 として）、tail … 最後の行の終わりに、あけておく長さ（目次の級の印）、
 *  even … 行の長さをそろえるほうを、意味の切れ目よりも、どれだけ大事にするか、track … 一字ごとの字間 */
export function linesOf(text: string, room: number, glyphs: Glyphs, weight = 500, { tail = 0, even = 3, track = 0 } = {}): string[] {
  const key = `${glyphs.id}/${weight}/${even}/${track}/${room.toFixed(2)}/${tail.toFixed(2)}/${text}`
  const known = kept.get(key)
  if (known) return known
  const widthOf = (part: string) => glyphs.em(part, weight) + part.length * track
  const phrases = phrasesOf(text.trim()).flatMap((phrase, index, all) => shorten(phrase, index === all.length - 1 ? Math.max(4, room - tail) : room, widthOf))
  const widths = phrases.map(widthOf)
  // 行の終わりに来た空白は、数えない
  const spaces = phrases.map((phrase, index) => widths[index] - widthOf(phrase.trimEnd()))
  const total = widths.reduce((sum, width) => sum + width, 0)
  let result = [phrases.join('')]
  for (let count = Math.max(1, Math.ceil((total + tail) / room)); count <= phrases.length; count += 1) {
    const target = (total + tail) / count
    // best[n] … 前から n 個の言葉を、決まった行の数で組んだときの、いちばんよい組みかた
    let best: ({ cost: number; ends: number[] } | null)[] = [{ cost: 0, ends: [] }, ...phrases.map(() => null)]
    for (let line = 1; line <= count; line += 1) {
      const next: typeof best = phrases.map(() => null)
      next.push(null)
      for (let end = 1; end <= phrases.length; end += 1) {
        let width = end === phrases.length ? tail : 0
        for (let start = end - 1; start >= 0; start -= 1) {
          width += widths[start]
          if (width - spaces[end - 1] > room) break
          const before = best[start]
          if (!before) continue
          const cost = before.cost + even * ((width - target) / room) ** 2 + (end < phrases.length ? breakCost(phrases[end - 1], phrases[end]) : 0)
          const now = next[end]
          if (!now || cost < now.cost) next[end] = { cost, ends: [...before.ends, end] }
        }
      }
      best = next
    }
    const found = best[phrases.length]
    if (!found) continue
    result = found.ends.map((end, index) => phrases.slice(found.ends[index - 1] ?? 0, end).join('').trimEnd())
    break
  }
  if (kept.size > 1200) kept.clear()
  kept.set(key, result)
  return result
}

// ---------- 本の中の見出し ----------

/** 目次の一行に並べる級（クイズのないテーマは、初級だけ） */
export const entryStages = (quizzable: boolean): VolumeStage[] => (quizzable ? [1, 2, 3] : [1])
/** 目次の級の印が並ぶ長さ（題の字の数で。うしろに、一つぶんのあきをふくむ） */
export const marksRoom = (quizzable: boolean, { marks, entry }: Typeset) => (marks.gap + entryStages(quizzable).length * marks.step) / entry.size
/** 目次の、番号のすぐうしろに始めかっこが来るときに、かっこを左へ出す長さ（ふつうは半字。番号にくっつかないように。book-pages.css と同じ） */
export const ENTRY_HANG = 0.25
/** 目次の行の、左のはしから、字の終わりまで（字の数。かっこや句読点のあきをつめたあとの、ほんとうの長さ） */
export function entryEnd(lines: readonly string[], glyphs: Glyphs): number {
  const last = lines[lines.length - 1]
  const { marks, hang } = headlineMarks(last, false)
  return glyphs.em(last) + marks.reduce((total, mark) => total + mark.after, 0) - (hang ? (lines.length > 1 ? 0.5 : ENTRY_HANG) : 0)
}

/** 級の題 */
export const titleLines = (title: string, typeset: Typeset, glyphs: Glyphs) => linesOf(title, typeset.title.room, glyphs, 600, { track: TITLE_TRACKING })
/** 級のはじめの、テーマの題。number … 前につける番号（つけないときは null。大きさと右のあきは、book-pages.css の .bp-open-theme::before と同じ） */
export const themeLines = (title: string, number: number | null, typeset: Typeset, glyphs: Glyphs) => linesOf(title, typeset.theme.room - (number === null ? 0 : glyphs.em(String(number), 600) * 1.15 + 0.85), glyphs, 600)
/** 目次の一行。左にそろえて並べるので、まんなかに置く題よりも、行の長さをそろえるほうを大事にする（「複利は、」だけの短い行を作りにくく） */
export function entryLines(title: string, quizzable: boolean, typeset: Typeset, glyphs: Glyphs): string[] {
  const { room } = typeset.entry
  const tail = marksRoom(quizzable, typeset)
  const lines = linesOf(title, room, glyphs, 500, { tail, even: 11 })
  if (glyphs.em(lines[lines.length - 1]) + tail < room + 0.5) return lines
  // 級の印が、題のとなりに入らない、ごく狭いページでは、印だけの行を足す
  return [...linesOf(title, room, glyphs, 500, { even: 11 }), '']
}
/** 動画の名前：テーマのはじめのページの下に、小さく（題は、動画会員サイトの題のまま） */
export const sourceLines = (source: string, typeset: Typeset, glyphs: Glyphs) => linesOf(source, typeset.source.room, glyphs, 600)
/** 付箋の案内の形：枠つき・一行だけ（低いページで、枠つきが入らないとき） */
export type GuideForm = 'framed' | 'line'
/** 付箋の案内。付箋のはがしかたは、指では「タップ」、マウスでは「クリック」 */
export function guideLines({ guide, guideAlone, touch }: Typeset, form: GuideForm): string[] {
  const way = touch ? 'タップ' : 'クリック'
  const act = `付箋を${way}すると、`
  if (form === 'line') return [guideAlone.brief ? `付箋は${way}ではがせます。` : `${act}下の言葉が見えます。`]
  if (guide.lines === 4) return ['重要な言葉に', '付箋が貼ってあります。', act, '下の言葉が見えます。']
  return guide.lines === 2 ? ['重要な言葉に付箋が貼ってあります。', `${act}下の言葉が見えます。`] : ['重要な言葉に付箋が貼ってあります。', act, '下の言葉が見えます。']
}
/** 一枚はがしたあとの、小さな一行 */
export const guideAgain = ({ guideAlone, touch }: Typeset) => (guideAlone.brief ? `付箋は${touch ? 'タップ' : 'クリック'}ではがせます。` : `付箋を${touch ? 'タップ' : 'クリック'}すると、言葉が見えます。`)
/** 学びがまだ一つもない本の、目次の文 */
export const emptyLines = (typeset: Typeset, glyphs: Glyphs) => linesOf('動画の学習を完了すると、学びのページが一枚、この学びの書に綴じられます。', typeset.cols, glyphs)
