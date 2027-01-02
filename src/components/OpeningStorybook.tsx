// オープニング：闇の中に学びの書があらわれてひらき、絵本のムービーで「めぐるマネーサロン」を紹介してから、
// 蔵書票（この本の持ち主）に名前を書いてもらう。
// ・絵本はタップで進む。絵も文字も「絵本の時計」ひとつ（物語の時刻）から決め、この時計はテロップを一つ見せるごとに止まって、
//   画面のタップ（Enter・スペース・→）を待つ（はじめの立体の本の上のタップは、本が回るだけ）。止まる前にタップしたら、止まる時刻まで早送りして、そのまま次へ進む。
//   曲（opening-audio.ts）は絵本の時計とは別に流れ、72 秒で名前のループ曲へ渡る。読みおえたら蔵書票の音にそろえる。
// ・requestAnimationFrame は1本だけ。見開き・テロップ・めくり・重ねる絵の数のような「切りかわる値」だけを React の state にし、
//   表紙の角度・カメラ・めくっている紙の角度のような「なめらかに動く値」は、要素の style へ直接書く（毎フレーム描きなおさない）。
// ・サイトの「動きを減らす」設定（html.motion-reduced）では、カメラもめくりも止め、フェードだけで同じ時間割を進める。
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type MouseEvent, type ReactNode } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { Volume2, VolumeX } from 'lucide-react'
import { FULL_THICKNESS } from '@/archive/bookHeft'
import { AJAR, coverSpot, OPENED_AT, openingSwing, SHEETS, SWUNG, type Swing } from '@/lib/book-swing'
import { siteUrl } from '@/lib/site-root'
import { SALON_DISPLAY_NAME_MAX_LENGTH } from '@/lib/salon-profile'
import { playUiPhrase } from '@/lib/sound'
import { playDigitalPop } from '@/lib/digital-audio'
import {
  OPENING_BOOKPLATE_AT,
  OPENING_CAPTIONS,
  OPENING_CLOCK_START,
  OPENING_FLIP_AFTER,
  OPENING_FLIP_BEFORE,
  OPENING_HOLD_AFTER_START,
  OPENING_INTRO_SECONDS,
  OPENING_INTRO_TIMING,
  OPENING_OVERLAY_CLEAR_BEFORE,
  OPENING_OVERLAY_FADE_SECONDS,
  OPENING_SPREADS,
  OPENING_STORYBOARD,
  fillOpeningTemplate,
  openingNameForText,
  type OpeningOverlay,
  type OpeningSpreadView,
} from '@/lib/opening-storyboard'
import {
  createOpeningAudioSession,
  isOpeningLine,
  openingAudioContextState,
  openingLineSeconds,
  readOpeningSoundOn,
  whenOpeningAudioSettled,
  type OpeningAudioSession,
  type OpeningAudioSnapshot,
  type OpeningEffect,
  type OpeningLine,
} from '@/lib/opening-audio'
import { dropOpeningBook, openingBook, openingPicture } from '@/lib/opening-book3d'
import {
  OPENING_BOOK_ART,
  OPENING_BOOK_OPEN,
  OPENING_COMMUNITY_AVATARS,
  OPENING_ECHO_FORMS,
  OPENING_FOUR_ASSETS,
  OPENING_LEARNING_PAGES,
  OPENING_PAGE_ART_MASK,
  OPENING_PAGE_SHAPE,
  OPENING_PAPER_GRAIN,
  OPENING_RAYS,
  OPENING_SALON_ICON,
  forgetOpeningSpreads,
  preloadOpeningSpread,
  type OpeningBookArt,
} from '@/lib/opening-assets'
import { createOpeningSolid, type OpeningSolid } from './opening-solid'
import { createClosingSolid, type ClosingSolid } from './opening-solid-close'
import { printedSpread } from './opening-solid-print'
import { createOpenShadow, moveFlashes } from './opening-solid-stage'
import './OpeningStorybook.css'

type OpeningStorybookProps = {
  /** 暗転があけはじめたら true（ここからムービーの時計を動かす） */
  revealed: boolean
  /** シーン一覧から見るプレビュー（名前も進み具合も保存しない） */
  preview: boolean
  initialName: string
  /** 名前を保存できなかったときの文面（App から） */
  error: string
  /** 「はい」を押したとき。保存できたら true */
  onConfirmName: (name: string) => boolean
  /** 歓迎の光がひろがったあと。ここから暗転してシーン1（プレビューはトップ）へ */
  onFinished: () => void
  /** 音のボタンを押したとき。すみかの設定として残し、このあとの場面でもそのままにする */
  onSoundChange: (on: boolean) => void
}

type Stage = 'loading' | 'movie' | 'name' | 'confirm' | 'welcome' | 'leaving'
type OverlayState = { spread: number; t0: number; count: number; out: boolean; glow: boolean }
type View = {
  // -1：はじまり（OPENING_CLOCK_START〜9 秒）、0〜：見開きの番号
  section: number
  // 全体を描いている見開き（-1：まだ表紙が閉じている）
  main: number
  // めくっている見開き（その次の見開きへめくる）。-1：めくっていない
  flip: number
  cover: boolean
  // 表紙に光が集まるときの粒・表紙がひらくときの光（ページの光・光の筋・光の粒）が出た時刻（出ていなければ null）
  introMotes: number | null
  burst: number | null
  // 表紙がひらくときの光の粒（最後の粒が消えおわるまで。光の筋・ページの光・ひらめきより長く残る）
  sparks: number | null
  caption: number
  leaving: number
  overlay: OverlayState | null
}

type DebugHandle = {
  time: () => number
  readonly phase: string
  /** テロップを見せたまま、タップを待っているか（セリフの声を読みおえて「次へ」が出ているか） */
  waiting: () => boolean
  /** 「次へ」を押したのと同じ */
  advance: () => void
  /** 曲の時計（絵本の時計とは別に進む） */
  musicTime: () => number
  audioState: () => string
  activeSources: () => number
  clockSource: () => 'audio' | 'fallback'
  /** 鳴らした効果音とセリフの声（きっかけの時刻・鳴らしたときの絵本の時刻） */
  effects: () => FiredEffect[]
}

declare global {
  interface Window { __openingDebug?: DebugHandle }
}

/* ---------- 時間割 ---------- */

const INTRO = OPENING_INTRO_TIMING
const NAME_PAGE = OPENING_STORYBOARD.namePage
// 「動きを減らす」では、めくりの代わりに T-0.3〜T+0.3 の 0.6 秒で絵を入れかえる
const CROSSFADE_HALF = 0.3
const CAPTION_FADE_OUT = 0.4
// 曲のデコードが間に合わないときに、閉じた本のまま待つ最長の時間
const HOLD_MAX_MS = 6000
// 歓迎（秒は「はじめる」を押してから）：名前を書きおえ（0.2〜1.7）、少し読めたら札を本へしまい（2.6〜3.3、CSS）、
// 表紙を閉じて（3.0〜4.4）、閉じた本にテロップを添える（3.8、CSS）。閉じた本の飾りがきらめいてから光へ
const WELCOME_CLOSE = [3.0, 4.4] as const
const WELCOME_GLOW_MS = 5900
const WELCOME_FINISH_MS = 7200
// 「動きを減らす」：札を消し（1.4〜1.9、CSS）、ひらいた本から閉じた本へフェードで切りかえる
const WELCOME_REDUCED_CLOSE = [1.6, 2.2] as const
const WELCOME_FINISH_REDUCED_MS = 4200
// 歓迎のセリフの声：見出し（「ようこそ、…さん」）が出てすぐに「ようこそ。」、テロップが出るとき（CSS の animation-delay と同じ）に
// 「いよいよ…」。声が聞こえているときは、読みおえて少し（0.35 秒）たつまで暗転しない（「動きを減らす」では、そのぶん閉じた本を長く見せる）。
// 光（WELCOME_GLOW_MS）は声を待たない：「…始まる」を読むあいだに光がひろがり、読みおえてから暗転する
const WELCOME_TITLE_VOICE_MS = 300
const WELCOME_CAPTION_MS = 3800
const WELCOME_CAPTION_REDUCED_MS = 1900
const WELCOME_AFTER_LINE_MS = 350

/* ---------- タップで進む絵本の時計 ---------- */

// 止まる前にタップしたときの早送りの速さ
const TAP_FAST = 4
// 続けてのタップ（二度押し）で、二つ先まで進まないように
const TAP_DEBOUNCE_MS = 350
// 蔵書票が出てから、札のタップと送信を受けはじめるまで
const NAME_ARM_MS = 700

// t：物語の時刻、next：次に止まるテロップ（OPENING_CAPTIONS の番号）、passing：止まる前にタップされて、早送りで通りすぎるところ
// held：立体の本が正面を向くのを待っているあいだ、あと何秒待つか（負の秒）
type StoryClock = { t: number; lastNow: number | null; next: number; passing: boolean; held?: number }

function firstHoldFrom(t: number): number {
  const index = OPENING_CAPTIONS.findIndex((caption) => caption.hold >= t)
  return index < 0 ? OPENING_CAPTIONS.length : index
}

function createStoryClock(t: number): StoryClock {
  return { t, lastNow: null, next: firstHoldFrom(t), passing: false }
}

// ページが明るくなってから elapsed 秒のときの、物語の時刻 t と、本のあらわれだけを先へ進めるぶん boost。
// 本は OPENING_CLOCK_START からの時刻で降りてくる。曲を待つのが長びいたら、時計は from（ふつうは 0）より先へは進めず、
// 本だけを先へ進める（待ったぶんだけ最初のテロップが遅れることはあっても、本が降りきる前に出ることはない）
function waitingClock(from: number, elapsed: number): { t: number; boost: number } {
  const tb = OPENING_CLOCK_START + elapsed
  const t = Math.min(from, tb)
  return { t, boost: tb - t }
}

// 1 フレームぶん進める。画面が隠れていたあとなどで間があいても、0.1 秒より多くは進めない（飛ばない）。
// gate：立体の本（opening-solid.ts）が正面を向くまで、時計を待たせるところ
function stepStoryClock(clock: StoryClock, now: number, gate?: OpeningSolid['gate']): { t: number; waiting: boolean } {
  const dt = clock.lastNow === null ? 0 : Math.min(0.1, Math.max(0, (now - clock.lastNow) / 1000))
  clock.lastNow = now
  const hold = OPENING_CAPTIONS[clock.next]?.hold
  if (hold !== undefined && !clock.passing && clock.t >= hold) return { t: clock.t, waiting: true }
  let t = clock.t + dt * (clock.passing ? TAP_FAST : 1)
  if (hold !== undefined && t >= hold) {
    if (clock.passing) {
      clock.next += 1
      clock.passing = false
    } else {
      t = hold
    }
  }
  if (gate && clock.t <= gate.at && t > gate.at) {
    // 着くのがコマのあいだだったぶん（late）も時計へ足して、封がとける時刻を曲の拍からずらさない。
    // 0.001 は、門をこえたしるし（ちょうど着いたコマで 0 のままだと、次のコマでまた門にかかる）
    const late = gate.open()
    if (late !== null) t = gate.at + (late < 0 ? 0 : Math.min(0.1, Math.max(0.001, late)))
    clock.held = late !== null && late < 0 ? late : undefined
  }
  clock.t = t
  // 早送りで止まり場所を通りすぎたときは、もう次の止まり場所で比べる（通りすぎた所で一瞬「待ち」にしない）
  const nextHold = OPENING_CAPTIONS[clock.next]?.hold
  return { t, waiting: nextHold !== undefined && !clock.passing && t >= nextHold }
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))
const span = (from: number, to: number, t: number) => clamp01((t - from) / (to - from))
const easeInOut = (p: number) => 0.5 - Math.cos(Math.PI * clamp01(p)) / 2
const easeOut = (p: number) => 1 - (1 - clamp01(p)) ** 3
// 山なり：p が 0→1 のあいだに 0→1→0（いちばん高いのは peak のとき）
const bell = (p: number, peak = 0.5) => {
  const x = clamp01(p)
  return x < peak ? easeInOut(x / peak) : 1 - easeInOut((x - peak) / (1 - peak))
}
// CSS の cubic-bezier と同じ曲線（x から y を、ニュートン法で解く）
function cubicBezier(x1: number, y1: number, x2: number, y2: number) {
  const ax = 3 * x1 - 3 * x2 + 1
  const bx = 3 * x2 - 6 * x1
  const cx = 3 * x1
  const ay = 3 * y1 - 3 * y2 + 1
  const by = 3 * y2 - 6 * y1
  const cy = 3 * y1
  return (p: number) => {
    const x = clamp01(p)
    let u = x
    for (let i = 0; i < 6; i += 1) {
      const f = ((ax * u + bx) * u + cx) * u - x
      const d = (3 * ax * u + 2 * bx) * u + cx
      if (Math.abs(d) < 1e-6) break
      u = clamp01(u - f / d)
    }
    return ((ay * u + by) * u + cy) * u
  }
}

/* ---------- 学びの書がひらく ---------- */

// 表紙の絵（背つき）は本の箱の 44.13%〜101.3%（幅 57.17%）。そのうち左の 9.556% が背。
// 回転するのは背を除いた板（とじ目 49.6% から外へ 51.70%）で、背は板が持ちあがるにつれて本の下へまわりこむ
const COVER_HINGE_X = 49.6
const COVER_IMAGE_WIDTH = 57.17
// 表紙の絵（背つき）の高さ（本の箱の %。OpeningStorybook.css の --opening-cover-height）
const COVER_IMAGE_HEIGHT = 96.16
const COVER_SPINE = 0.09556
const COVER_REACH = COVER_IMAGE_WIDTH * (1 - COVER_SPINE)
// 閉じた本（背表紙から表紙のはしまで）が画面の真ん中にくるよう、本の箱を左へずらす量（%）
const COVER_CENTER_SHIFT = 22.72
// 表紙とめくれるページを見るカメラの遠さ（cqw＝本の箱の幅の %）と、目の高さ（本の箱の高さの %）。
// カメラは画面の真ん中にあり、本の箱がすべっても動かない
const COVER_PERSPECTIVE = 190
const CAMERA_Y = 44
// 封がとけて表紙が少し浮く → 大きくひらいて左へ倒れる → 小さくはずんで落ちつく（時刻は、立体の本と同じもの）
const OPEN_UNLOCK = 5.85
const OPEN_AJAR = [AJAR.at, 6.3] as const
const OPEN_SWING = SWUNG
const OPEN_SETTLE = [SWUNG[1], 7.8] as const
const AJAR_ANGLE = 13
const AJAR_REST = AJAR.angle
// 重い表紙：ゆっくり持ちあがり、真上を過ぎると速さを増して倒れる（最後はやわらかく）
const swingEase = cubicBezier(0.42, 0.0, 0.62, 0.96)
const popEase = cubicBezier(0.2, 0.9, 0.3, 1.25)
// 歓迎で閉じる表紙：左半分をゆっくり持ちあげ（真上までに約 1 秒）、真上を過ぎたら重さでだんだん速く倒れて、ぱたんと閉じる
// （やわらかく着地させると、閉じる直前の表紙の右に、ひらいた本のページの束が長く見えてしまう）
const closeEase = cubicBezier(0.38, 0.0, 0.8, 0.55)

/** 表紙のひらいた角度（0：閉じている、180：左へ倒れきった）。t：物語の時刻 */
function coverAngle(t: number): number {
  if (t <= OPEN_AJAR[0]) return 0
  if (t < OPEN_SWING[0]) {
    const pop = AJAR_ANGLE * popEase(span(OPEN_AJAR[0], OPEN_AJAR[1], t))
    return pop - (AJAR_ANGLE - AJAR_REST) * easeInOut(span(OPEN_AJAR[1], OPEN_SWING[0], t))
  }
  if (t < OPEN_SETTLE[0]) return AJAR_REST + (180 - AJAR_REST) * swingEase(span(OPEN_SWING[0], OPEN_SWING[1], t))
  // 着地して、小さく二度はずむ
  const q = span(OPEN_SETTLE[0], OPEN_SETTLE[1], t)
  return 180 - 5.5 * Math.abs(Math.sin(q * Math.PI * 1.6)) * (1 - q) ** 1.6
}

// 本の箱のすべり（閉じた本を真ん中に置いていたぶんを戻す）：表紙が真上を過ぎるころには、ほぼ真ん中に
const coverSlide = (t: number) => easeInOut(span(6.45, 7.3, t))
// 背が本の下へまわりこむ角度（deg）
const spineRoll = (angle: number) => 88 * easeInOut(clamp01(angle / 70))

// ページがぱらぱらとめくれる：一枚ずつの、めくりはじめの時刻と、めくれおわるまでの秒。
// 最初はゆっくり、まんなかは続けざまに、最後の一枚（最初の見開きの絵の上の紙）はゆっくり
const RIFFLE_STARTS = SHEETS.map(([start]) => start)
const RIFFLE_DURATIONS = SHEETS.map(([, seconds]) => seconds)
const RIFFLE_LAST = RIFFLE_STARTS.length - 1
// 最後の一枚がめくれおわったら、表紙と重ねていた紙をはずして、ひらいた本そのものへ引きつぐ
const RIFFLE_DONE = OPENED_AT
// 立体の本がひらくとき、その下に出てくる絵の本を、見えない濃さで描かせておく時刻：3 つめのテロップで待つところから（はじめから重ねておくと、降りてくる本の動きが重くなる）
const UNDER_AT = OPENING_CAPTIONS[2].hold
// 一枚目がめくれおわったら、見返しの柄はもう紙の下（表紙の裏を、ひらいた本の左半分の絵にかえる）
const RIFFLE_FIRST_DOWN = RIFFLE_STARTS[0] + RIFFLE_DURATIONS[0]
// 紙は二つに折れて見える（内側 55%・外側 45%）。外側は、めくれるあいだ遅れてついてくる
const RIFFLE_FOLD = 0.55
const riffleEase = cubicBezier(0.36, 0.02, 0.3, 1)
// めくれる紙を見るカメラの遠さ（cqw）。紙は寝た姿で始まり寝た姿で終わるので、表紙より少し遠くして、立った紙が本の上下へはみ出しすぎないように
const RIFFLE_PERSPECTIVE = 250
// 表紙がひらくときの光（ページの光・本のうしろの光の筋・ひらめき）を置いておく時刻（光の粒は SPARKS_UNTIL まで）
const BURST_FROM = OPEN_UNLOCK - 0.02
const BURST_UNTIL = 9.6

// 閉じた本が降りてくる高さ（本の箱の高さの %）と、降りはじめの傾き（deg）
const BOOK_FALL = 80
const BOOK_FALL_TILT = 4
// 降りてくる本の上下の位置（本の箱の高さの %）。tb：本の時刻（物語の時刻 + boost。ページが明るくなったときに OPENING_CLOCK_START）
const bookFallY = (tb: number) => -BOOK_FALL * (1 - easeOut(span(OPENING_INTRO_TIMING.bookIn[0], OPENING_INTRO_TIMING.bookIn[1], tb)))
// 本が降りはじめてから、降りる時間の f の割合だけたった本の時刻（降りる速さを変えても、表紙のつやなどがついてくるように）
const fallAt = (f: number) => OPENING_INTRO_TIMING.bookIn[0] + f * (OPENING_INTRO_TIMING.bookIn[1] - OPENING_INTRO_TIMING.bookIn[0])
// 見開き（.opening-pages）の左はしと幅・上はしと高さ（本の箱の %）
const PAGES_LEFT = 8.98
const PAGES_WIDTH = 82.04
const PAGES_TOP = 5.1
const PAGES_HEIGHT = 82.95
// 見開きのとじ目（本の箱の %）
const RIFFLE_GUTTER = PAGES_LEFT + PAGES_WIDTH / 2

function readOpeningAt(): number {
  try {
    const raw = new URLSearchParams(window.location.search).get('openingAt')
    if (raw === null || raw.trim() === '') return 0
    const value = Number(raw)
    return Number.isFinite(value) ? Math.min(OPENING_BOOKPLATE_AT, Math.max(0, value)) : 0
  } catch {
    return 0
  }
}

/* ---------- 重ねる絵の時間割 ---------- */

const OVERLAY_ITEMS: Record<OpeningOverlay, number> = {
  none: 0,
  glow: 1,
  'learning-pages': OPENING_LEARNING_PAGES.length,
  'four-assets': OPENING_FOUR_ASSETS.length,
  'echo-forms': OPENING_ECHO_FORMS.length,
  community: OPENING_COMMUNITY_AVATARS.length,
  circulation: 1,
}
// 絵コンテに overlayTimes がないときの、見開きの始まりからの秒
const OVERLAY_DEFAULT_TIMES: Record<OpeningOverlay, number[]> = {
  none: [],
  glow: [0.6],
  'learning-pages': [2.0, 3.4, 4.8],
  'four-assets': [1.0, 2.2, 3.4, 4.6],
  'echo-forms': [1.2, 2.6, 4.0],
  community: [1.0, 2.0, 3.0, 4.0],
  circulation: [0.8],
}

// 見開きごとに、重ねる絵の一つずつが出る時刻（物語の時刻）。めくり終わる前には出さない
function overlaySchedule(spread: OpeningSpreadView): number[] {
  const count = OVERLAY_ITEMS[spread.overlay] ?? 0
  if (!count) return []
  const given = (spread.overlayTimes ?? []).filter((value) => typeof value === 'number' && Number.isFinite(value))
  const base = given.length ? given : OVERLAY_DEFAULT_TIMES[spread.overlay]
  const earliest = spread.index === 0 ? 0 : OPENING_FLIP_AFTER + 0.05
  return Array.from({ length: count }, (_, k) => {
    const local = k < base.length ? base[k] : base[base.length - 1] + 1.2 * (k - base.length + 1)
    return spread.start + Math.max(earliest, local)
  })
}

const OVERLAY_SCHEDULES = OPENING_SPREADS.map(overlaySchedule)

/* ---------- 効果音のきっかけ ---------- */

// 絵本の時計がこの時刻を通りすぎたときに、効果音を鳴らす（曲の時計とは別。テロップで止まっていても絵とずれない）。
// 表紙：封がとける瞬間（OPEN_UNLOCK）。見開き：めくりはじめ（T−0.7）。「動きを減らす」のときはめくらずにフェードで
// 切りかわる（T−0.3〜T+0.3）が、同じ時刻から鳴らすと、紙が着地する音がフェードの終わり（T+0.35 ごろ）にそろう。
// 学びのページ（learning-pages）：1 枚ずつ本から立ちのぼる時刻（重ねた絵が出る時刻）に、乾いた紙がはじかれて舞う音。
// 四つの資産（four-assets）：資産の絵が 1 つずつあらわれる時刻に、動画会員サイトでその資産を決定したときと同じ専用音。
// 学びのページが光る（overlayGlowAt）：「きっと誰かを救う道具になるから。」が出て 3 枚が金色に光りはじめる時刻に、澄んだガラスの和音。
// 音そのものは tools/opening-audio/sfx.py でつくる（時刻を変えたら、そちらも合わせる）
// セリフの声（line）：テロップが出る時刻に、そのテロップの声（絵コンテの voice。tools/opening-audio/voice.py で書き出す）を頭から鳴らす。
// テロップはどれもタップを待って止まり、声を読みおえるまでは「次へ」を出さず、タップも受けない（音を消しているときは待たない。
// そのときに次のテロップが出たら、前の声は消える）
// floor：そのきっかけの直前の止まり場所（テロップを見せてタップを待つ時刻）。これより前には鳴らさない
type SoundCue = { at: number; floor: number } & ({ effect: OpeningEffect } | { line: OpeningLine })
type FiredEffect = { effect?: OpeningEffect; line?: OpeningLine; at: number; fireAt: number; t: number; lead: number; rate: number }
const TURN_EFFECTS: readonly OpeningEffect[] = ['turn0', 'turn1', 'turn2']
const SHEET_EFFECTS: readonly OpeningEffect[] = ['sheet0', 'sheet1', 'sheet2']
const ASSET_EFFECTS: readonly OpeningEffect[] = ['asset0', 'asset1', 'asset2', 'asset3']

// 重ねた絵が 1 つずつ出る時刻に、effects を順に鳴らす（その重ね絵のある見開きだけ）
const overlayCues = (overlay: OpeningOverlay, effects: readonly OpeningEffect[]) => OPENING_SPREADS.flatMap((spread) => (spread.overlay === overlay
  ? OVERLAY_SCHEDULES[spread.index].map((at, k) => ({ at, effect: effects[k % effects.length] }))
  : []))

const holdBefore = (at: number) => OPENING_CAPTIONS.reduce((latest, caption) => (caption.hold < at && caption.hold > latest ? caption.hold : latest), Number.NEGATIVE_INFINITY)

// 学びのページが光りはじめる時刻に、光る音を鳴らす（光の輪・ふちの光・星は学びのページにしかないので、ほかの重ね絵では鳴らさない）。
// 光って見えはじめる時刻は deriveView() と同じ：見開きの overlayGlowAt 秒。そのときまだ紙が出ていなければ、1 枚目が出る時刻
// （出たときにはもう光っている）。紙が消えはじめたあとなら、光って見えないので鳴らさない
const glowCues = (effect: OpeningEffect) => OPENING_SPREADS.flatMap((spread) => {
  const glowAt = spread.overlayGlowAt
  const times = OVERLAY_SCHEDULES[spread.index]
  if (spread.overlay !== 'learning-pages' || typeof glowAt !== 'number' || !Number.isFinite(glowAt) || !times.length) return []
  const at = Math.max(spread.start + glowAt, Math.min(...times))
  return at < overlayOutAt(spread.index) ? [{ at, effect }] : []
})

// テロップが出る時刻に、そのテロップのセリフの声（声のないテロップでは鳴らさない）
const lineCues = (): { at: number; line: OpeningLine }[] => OPENING_CAPTIONS.flatMap((caption) => (
  isOpeningLine(caption.voice) ? [{ at: caption.start, line: caption.voice }] : []
))

function soundCues(reduced: boolean): SoundCue[] {
  const turns = OPENING_SPREADS.slice(1).map((spread, k) => ({ at: spread.start - OPENING_FLIP_BEFORE, effect: TURN_EFFECTS[k % TURN_EFFECTS.length] }))
  const sheets = overlayCues('learning-pages', SHEET_EFFECTS)
  const assets = overlayCues('four-assets', ASSET_EFFECTS)
  // 「動きを減らす」のときは星が瞬かないので、粒の音のない glow-reduced にする
  const glows = glowCues(reduced ? 'glow-reduced' : 'glow')
  const effects: { at: number; effect: OpeningEffect }[] = [{ at: OPEN_UNLOCK, effect: reduced ? 'open-reduced' : 'open' }, ...turns, ...sheets, ...assets, ...glows]
  const cues: ({ at: number; effect: OpeningEffect } | { at: number; line: OpeningLine })[] = [...effects, ...lineCues()]
  return cues
    .sort((a, b) => a.at - b.at)
    .map((cue) => ({ ...cue, floor: holdBefore(cue.at) }))
}

// 鳴らす時刻：音が耳に届くまでの遅れ（lead 秒。Bluetooth のイヤホンなど）のぶん、早めに鳴らす。
// ただし止まり場所より前には鳴らさない（タップを待っているあいだに、表紙の音が先に鳴らないように）。そのときは少し遅れて聴こえる
const cueFireAt = (cue: SoundCue, lead: number) => Math.max(cue.at - lead, cue.floor + 0.001)

// 重ねた絵が消えはじめる時刻（次にめくる時刻の 0.9 秒前に消えおわる。最後の見開きは蔵書票が出るときに消えおわる）
function overlayOutAt(index: number): number {
  const next = OPENING_SPREADS[index + 1]
  const clearAt = next ? next.start - OPENING_OVERLAY_CLEAR_BEFORE : OPENING_BOOKPLATE_AT
  return clearAt - OPENING_OVERLAY_FADE_SECONDS
}

/* ---------- カメラ ---------- */

type Camera = { scale: number; x: number; y: number }

// 見開きのカメラが動く範囲（めくり終わってから、次にめくり始めるまで）
function cameraProgress(index: number, t: number): number {
  const spread = OPENING_SPREADS[index]
  if (!spread) return 0
  const next = OPENING_SPREADS[index + 1]
  const from = index === 0 ? OPENING_INTRO_SECONDS : spread.start + OPENING_FLIP_AFTER
  const to = next ? next.start - OPENING_FLIP_BEFORE : OPENING_BOOKPLATE_AT
  return span(from, to, t)
}

function cameraAt(spread: OpeningSpreadView, progress: number, reduced: boolean): Camera {
  let camera: Camera = { scale: 1.03, x: 0, y: 0 }
  if (!reduced) {
    const e = easeInOut(progress)
    switch (spread.camera) {
      case 'push-in': camera = { scale: 1 + 0.08 * e, x: 0, y: 0 }; break
      case 'pull-out': camera = { scale: 1.08 - 0.08 * e, x: 0, y: 0 }; break
      // カメラを左へ振る（＝絵は右へ流れる）。右へ振るときはその逆
      case 'pan-left': camera = { scale: 1.08, x: -3 + 6 * e, y: 0 }; break
      case 'pan-right': camera = { scale: 1.08, x: 3 - 6 * e, y: 0 }; break
      case 'drift': camera = { scale: 1.04 + 0.03 * e, x: 1.2 - 2.4 * e, y: 0.8 - 1.6 * e }; break
      default: break
    }
  }
  // 絵がページの外へはみ出さない（紙が見えない）範囲に収める。拡大の中心は focus
  const slack = camera.scale - 1
  const x = Math.min(slack * spread.focusX * 100, Math.max(-slack * (1 - spread.focusX) * 100, camera.x))
  const y = Math.min(slack * spread.focusY * 100, Math.max(-slack * (1 - spread.focusY) * 100, camera.y))
  return { scale: camera.scale, x, y }
}

// 絵は最大の寄り（1.08 倍）の大きさで並べておき、そこから縮めて使う（寄ったときに絵がぼやけないように）。
// 1.08 倍の箱を、寄りの中心（focus）がずれない位置に置けば、「1.0 倍の箱を s 倍する」のと同じ見え方になる
const CAMERA_MAX = 1.08
const cameraBox = (spread: OpeningSpreadView): CSSProperties => ({
  left: `${(-spread.focusX * (CAMERA_MAX - 1) * 100).toFixed(3)}%`,
  top: `${(-spread.focusY * (CAMERA_MAX - 1) * 100).toFixed(3)}%`,
  width: `${CAMERA_MAX * 100}%`,
  height: `${CAMERA_MAX * 100}%`,
  transformOrigin: `${(spread.focusX * 100).toFixed(1)}% ${(spread.focusY * 100).toFixed(1)}%`,
})
const cameraTransform = (camera: Camera) => (
  `translate3d(${(camera.x / CAMERA_MAX).toFixed(3)}%, ${(camera.y / CAMERA_MAX).toFixed(3)}%, 0) scale(${(camera.scale / CAMERA_MAX).toFixed(4)})`
)
// 動かさない写し（めくる紙・ぱらぱらめくる紙・閉じるときに運ぶ左ページ）のカメラ。見え方は cameraTransform と同じ。
// Safari（iPhone）では平面の動き（translate）にして、絵を別の層にせず紙といっしょに一枚で描く。別の層にすると
// マスクや重ねた刷りまでそれぞれ層になり、めくりはじめに層をまとめて作る手間で動きが一瞬止まる。
// Chrome 系は、動いている本物の絵（cameraTransform）と同じ描き方にそろえる。きめが半端な画面（2.625 倍など）では
// 描き方が違うと細かさも変わり、めくりはじめに下の絵だけ急にくっきりし、めくりおえるとぼやけて見える
const stillCameraTransform = (camera: Camera) => (
  chromeLike()
    ? cameraTransform(camera)
    : `translate(${(camera.x / CAMERA_MAX).toFixed(3)}%, ${(camera.y / CAMERA_MAX).toFixed(3)}%) scale(${(camera.scale / CAMERA_MAX).toFixed(4)})`
)

/* ---------- 時刻から、切りかわる値を決める ---------- */

function deriveView(t: number, reduced: boolean, prev: View | null): View {
  const last = OPENING_SPREADS.length - 1
  // いまの見開き：始まりの時刻が t 以前の、いちばんあとの見開き（見開きによって長さがちがう）
  let section = -1
  if (t >= OPENING_INTRO_SECONDS) {
    for (let k = last; k >= 0; k--) {
      if (OPENING_SPREADS[k].start <= t) { section = k; break }
    }
  }
  const before = reduced ? CROSSFADE_HALF : OPENING_FLIP_BEFORE
  const after = reduced ? CROSSFADE_HALF : OPENING_FLIP_AFTER
  let main = -1
  let flip = -1
  if (last >= 0 && t >= INTRO.coverOpen[0]) {
    const k = Math.max(0, section)
    main = k
    if (k > 0 && t < OPENING_SPREADS[k].start + after) {
      // 見開き k の始まり直後は、まだ前の見開きからめくっている途中
      main = k - 1
      flip = k - 1
    } else if (k < last && t >= OPENING_SPREADS[k + 1].start - before) {
      flip = k
    }
  }

  let caption = -1
  let leaving = -1
  OPENING_CAPTIONS.forEach((item, index) => {
    if (t >= item.start && t < item.end) caption = index
    else if (t >= item.end && t < item.end + CAPTION_FADE_OUT) leaving = index
  })

  let overlay: OverlayState | null = null
  if (section >= 0) {
    const times = OVERLAY_SCHEDULES[section]
    const outAt = overlayOutAt(section)
    if (times.length && t < outAt + OPENING_OVERLAY_FADE_SECONDS) {
      const count = times.filter((at) => at <= t && at < outAt).length
      if (count > 0) {
        const t0 = prev?.overlay && prev.overlay.spread === section ? prev.overlay.t0 : t
        const glowAt = OPENING_SPREADS[section].overlayGlowAt
        const glow = typeof glowAt === 'number' && Number.isFinite(glowAt) && t >= OPENING_SPREADS[section].start + glowAt
        overlay = { spread: section, t0, count, out: t >= outAt, glow }
      }
    }
  }

  return {
    section,
    main,
    flip,
    ...deriveBookView(t, reduced, prev),
    caption,
    leaving,
    overlay,
  }
}

// 本がひらくところの、切りかわる値（表紙・光の粒・ひらくときの光を置くか。数は置いた時刻）。物語と、学びのページを開く演出で同じ
type BookView = Pick<View, 'cover' | 'introMotes' | 'burst' | 'sparks'>
function deriveBookView(t: number, reduced: boolean, prev: BookView | null): BookView {
  // 表紙は、最後の一枚がめくれおわってひらいた本に引きつぐまで（「動きを減らす」では、フェードで消えるまで）
  const coverUntil = reduced ? INTRO.coverOpen[0] + 0.65 : RIFFLE_DONE + 0.05
  return {
    cover: t < coverUntil,
    introMotes: !reduced && t >= INTRO.lightGather[0] - 0.2 && t < OPEN_SWING[1] ? (prev?.introMotes ?? t) : null,
    // 表紙がひらくときの光は、タップで封がとけてから（タップを待って止まっている 5.8 秒には、まだ出さない）
    burst: !reduced && t >= BURST_FROM && t < BURST_UNTIL ? (prev?.burst ?? t) : null,
    sparks: !reduced && t >= BURST_FROM && t < SPARKS_UNTIL ? (prev?.sparks ?? t) : null,
  }
}

function sameBookView(a: BookView, b: BookView): boolean {
  return a.cover === b.cover
    && (a.introMotes === null) === (b.introMotes === null)
    && (a.burst === null) === (b.burst === null)
    && (a.sparks === null) === (b.sparks === null)
}

function sameView(a: View, b: View): boolean {
  return a.section === b.section
    && a.main === b.main
    && a.flip === b.flip
    && sameBookView(a, b)
    && a.caption === b.caption
    && a.leaving === b.leaving
    && (a.overlay === b.overlay || (a.overlay !== null && b.overlay !== null
      && a.overlay.spread === b.overlay.spread && a.overlay.count === b.overlay.count && a.overlay.out === b.overlay.out
      && a.overlay.glow === b.overlay.glow))
}

function phaseOf(stage: Stage, view: View): string {
  if (stage === 'movie') return view.flip >= 0 ? 'flip' : view.section < 0 ? 'intro' : `spread-${view.section + 1}`
  if (stage === 'name') return 'bookplate'
  return stage
}

/* ---------- なめらかに動く値を、要素へ直接書く ---------- */

// めくれる紙一枚：回る紙・遅れてついてくる外側・四つの面のかげ（内側の表・内側の裏・外側の表・外側の裏）
// めくれる紙一枚：紙・遅れてついてくる外側・面ごとのかげ・下のページに落ちる影（右のページ・左のページ）
type LeafEls = {
  leaf: HTMLElement
  outer: HTMLElement | null
  // 内側・外側の、表と裏の面
  faces: [HTMLElement | null, HTMLElement | null, HTMLElement | null, HTMLElement | null]
  shades: HTMLElement[]
  casts: [HTMLElement | null, HTMLElement | null]
}

type FrameEls = {
  book: HTMLElement | null
  halo: HTMLElement | null
  open: HTMLElement | null
  pages: HTMLElement | null
  // 表紙：カメラの箱・回る板・表（表紙の絵）・裏（見返し）・背・閉じた本の影・すきまからもれる光
  cover: HTMLElement | null
  hinge: HTMLElement | null
  front: HTMLElement | null
  coverShade: HTMLElement | null
  shine: HTMLElement | null
  shineBand: HTMLElement | null
  flareGlow: HTMLElement | null
  flareRing: HTMLElement | null
  flareStar: HTMLElement | null
  back: HTMLElement | null
  inside: HTMLElement | null
  insideLight: HTMLElement | null
  insideShade: HTMLElement | null
  edge: HTMLElement | null
  corner: HTMLElement | null
  spine: HTMLElement | null
  spineShade: HTMLElement | null
  ground: HTMLElement | null
  shadow: HTMLElement | null
  seam: HTMLElement | null
  leak: HTMLElement | null
  // ひらくときの光：ページの光（右のページ・見開き全体）・本のうしろの光の筋・ひらめき
  glow: HTMLElement | null
  glowWide: HTMLElement | null
  rays: HTMLElement | null
  flash: HTMLElement | null
  riffle: HTMLElement | null
  // 表紙がひらくときの光の粒の入れもの
  sparks: HTMLElement | null
  // ぱらぱらめくれる紙が下のページに落とす影の入れもの（右半分・左半分）
  riffleCastRight: HTMLElement | null
  riffleCastLeft: HTMLElement | null
  leaves: LeafEls[]
  sheets: HTMLElement[]
  cameras: HTMLElement[]
  leaf: HTMLElement | null
  leafFront: HTMLElement | null
  leafBack: HTMLElement | null
  shadeFront: HTMLElement | null
  shadeBack: HTMLElement | null
  castLeft: HTMLElement | null
  castRight: HTMLElement | null
}

function collectFrameEls(root: HTMLElement): FrameEls {
  const one = (selector: string) => root.querySelector<HTMLElement>(selector)
  return {
    book: one('.opening-book'),
    halo: one('.opening-halo'),
    open: one('.opening-book-open'),
    pages: one('.opening-pages'),
    cover: one('.opening-coverbox'),
    hinge: one('.opening-cover-hinge'),
    front: one('.opening-cover-front'),
    coverShade: one('.opening-cover-shade'),
    shine: one('.opening-cover-shine'),
    shineBand: one('.opening-cover-shine > i'),
    flareGlow: one('.opening-cover-flare > .is-glow'),
    flareRing: one('.opening-cover-flare > .is-ring'),
    flareStar: one('.opening-cover-flare > .is-star'),
    back: one('.opening-cover-back'),
    inside: one('.opening-cover-inside'),
    insideLight: one('.opening-cover-inside-light'),
    insideShade: one('.opening-cover-inside-shade'),
    edge: one('.opening-cover-edge'),
    corner: one('.opening-cover-edge.is-corner'),
    spine: one('.opening-cover-spine'),
    spineShade: one('.opening-cover-spine-shade'),
    ground: one('.opening-cover-ground'),
    shadow: one('.opening-cover-shadow'),
    seam: one('.opening-cover-seam'),
    leak: one('.opening-cover-leak'),
    glow: one('.opening-page-glow'),
    glowWide: one('.opening-page-glow > .is-wide'),
    rays: one('.opening-rays'),
    flash: one('.opening-flash'),
    riffle: one('.opening-riffle'),
    sparks: one('.opening-open-sparks'),
    riffleCastRight: one('.opening-riffle-cast.is-right'),
    riffleCastLeft: one('.opening-riffle-cast.is-left'),
    leaves: Array.from(root.querySelectorAll<HTMLElement>('[data-opening-riffle]')).map((leaf) => ({
      leaf,
      outer: leaf.querySelector<HTMLElement>('.opening-riffle-outer'),
      faces: [
        leaf.querySelector<HTMLElement>(':scope > .opening-riffle-face.is-front'),
        leaf.querySelector<HTMLElement>(':scope > .opening-riffle-face.is-back'),
        leaf.querySelector<HTMLElement>('.opening-riffle-outer > .opening-riffle-face.is-front'),
        leaf.querySelector<HTMLElement>('.opening-riffle-outer > .opening-riffle-face.is-back'),
      ],
      shades: Array.from(leaf.querySelectorAll<HTMLElement>('.opening-riffle-shade')),
      casts: [
        one(`.opening-riffle-cast.is-right > [data-opening-riffle-cast="${leaf.dataset.openingRiffle}"]`),
        one(`.opening-riffle-cast.is-left > [data-opening-riffle-cast="${leaf.dataset.openingRiffle}"]`),
      ],
    })),
    sheets: Array.from(root.querySelectorAll<HTMLElement>('[data-opening-sheet]')),
    cameras: Array.from(root.querySelectorAll<HTMLElement>('[data-opening-camera]')),
    leaf: one('[data-opening-leaf]'),
    leafFront: one('[data-opening-leaf] > .opening-leaf-face.is-front'),
    leafBack: one('[data-opening-leaf] > .opening-leaf-face.is-back'),
    shadeFront: one('[data-opening-shade="front"]'),
    shadeBack: one('[data-opening-shade="back"]'),
    castLeft: one('[data-opening-cast="left"]'),
    castRight: one('[data-opening-cast="right"]'),
  }
}

// 同じ値を書きなおさない（スタイルの再計算を増やさない）
const written = new WeakMap<HTMLElement, Map<string, string>>()
function put(element: HTMLElement | null, property: string, value: string) {
  if (!element) return
  let cache = written.get(element)
  if (!cache) {
    cache = new Map()
    written.set(element, cache)
  }
  if (cache.get(property) === value) return
  cache.set(property, value)
  element.style.setProperty(property, value)
}

// 不透明度を書き、0 のあいだは描かない（見えない層を重ねる手間を省く）
function fade(element: HTMLElement | null, opacity: number) {
  put(element, 'opacity', opacity.toFixed(3))
  put(element, 'visibility', opacity > 0.001 ? 'visible' : 'hidden')
}

// 3D でまわる紙や板の、表と裏のどちらを見せるか（turned：表がこちらを向いた 0° から何度まわったか）。
// backface-visibility: hidden だけにまかせると、iPhone の Safari では、面の中で別の層に描かれる絵（ズームしているページの絵など）に
// 効かないことがあり、裏返った表の絵が左右反転して透けて見え、裏の面（次の見開き）が隠れてしまう。
// そこで、こちらを向いていない面は不透明度 0 にする（visibility では消さない：中の層は fade() で visibility: visible を書くので残ってしまう）。
// 切りかえるのは紙が真横（90°）を向いて細い線に見えるときなので、切りかわりは目に見えない
// （カメラがとじ目の真上にない表紙は、真横に見える角度が 90° より手前になるので、呼ぶ側でそのぶんずらす）
function showSide(front: HTMLElement | null, back: HTMLElement | null, turned: number) {
  const a = ((turned % 360) + 360) % 360
  const frontShows = a < 90 || a > 270
  put(front, 'opacity', frontShows ? '1' : '0')
  put(back, 'opacity', frontShows ? '0' : '1')
}

// カメラ（画面の真ん中）の位置を、本の箱の上の % で。本の箱が左へずれているあいだは、そのぶん右になる
const cameraX = (slide: number) => 50 + COVER_CENTER_SHIFT * (1 - slide)

// 表紙のふち（とじ目から一番遠いところ）が画面に映る位置（本の箱の %）。手前へ持ちあがるほど、遠近で外へ広がって見える
function projectedCoverEdge(angle: number, slide: number): number {
  const rad = (angle * Math.PI) / 180
  const cx = cameraX(slide)
  const x = COVER_HINGE_X + COVER_REACH * Math.cos(rad)
  const z = COVER_REACH * Math.sin(rad)
  return cx + ((x - cx) * COVER_PERSPECTIVE) / (COVER_PERSPECTIVE - z)
}

// ひらいた本（絵と見開き）の左半分を、本の箱の x（%）より左だけ隠す（上・右・下の負の余白は、本の落とす影を残すため）。
// 表紙がひらくあいだは同じ値のままにして、毎フレーム描きなおさない
function clipOpenBook(els: FrameEls, edge: number | null) {
  if (edge === null) {
    put(els.open, 'clip-path', 'none')
    put(els.pages, 'clip-path', 'none')
    put(els.glow, 'clip-path', 'none')
    return
  }
  const pagesEdge = Math.max(0, ((edge - PAGES_LEFT) / PAGES_WIDTH) * 100).toFixed(2)
  put(els.open, 'clip-path', `inset(-8% -8% -8% ${edge.toFixed(2)}%)`)
  put(els.pages, 'clip-path', `inset(-2% -2% -2% ${pagesEdge}%)`)
  put(els.glow, 'clip-path', `inset(-2% -2% -2% ${pagesEdge}%)`)
}

// 表紙の上を横切るつや：opacity と、帯の位置（p：0 で右の外、1 で左の外）。帯を動かすだけで、描きなおさない
function writeShine(els: FrameEls, opacity: number, p: number) {
  fade(els.shine, opacity)
  if (opacity > 0) put(els.shineBand, 'transform', `translate3d(${(-76.92 + 98.46 * clamp01(p)).toFixed(2)}%, 0, 0)`)
}

// 表紙を angle（0：閉じている〜180：左へ倒れきった）の姿に描く。light：見返しが受ける、ページからあふれる光の強さ
function drawCover(els: FrameEls, angle: number, slide: number, light: number) {
  const rad = (angle * Math.PI) / 180
  const sin = Math.sin(rad)
  put(els.cover, 'perspective-origin', `${cameraX(slide).toFixed(2)}% ${CAMERA_Y}%`)
  put(els.hinge, 'transform', `rotateY(${(-angle).toFixed(2)}deg)`)
  // 表紙が真横（細い線）に見える角度：カメラがとじ目より右にあるぶん、90° より少し手前（86〜90°）
  const edgeOn = (Math.atan2(COVER_PERSPECTIVE, cameraX(slide) - COVER_HINGE_X) * 180) / Math.PI
  showSide(els.front, els.back, angle + 90 - edgeOn)
  // 表（表紙の絵）：持ちあがるほど光から顔をそむけて暗くなる
  fade(els.coverShade, 0.5 * clamp01(1 - Math.cos(rad)))
  // 裏（見返し）：真上を過ぎて見えはじめるときは、ページからあふれる光を受けて明るく、倒れきると落ちつく
  fade(els.insideLight, angle > 88 ? 0.75 * light * sin : 0)
  fade(els.insideShade, angle > 88 ? 0.42 * sin ** 1.6 : 0)
  // 板の厚み：立っているあいだだけ（寝ているときは真横から見ることになり、細い線に見えるので消す）。
  // 厚みは表紙の絵のふちにあり、見返しの側（真上を過ぎてから）では見返しのふちより外に離れた線に見えるので、真上を過ぎたらすぐ消す
  for (const edge of [els.edge, els.corner]) fade(edge, sin ** 0.7 * (angle <= 90 ? 1 : clamp01((96 - angle) / 6)))
  // 左へ倒れるにつれて、ひらいた本の左半分と同じ影を落とす
  fade(els.shadow, clamp01((angle - 120) / 60) ** 2)
  // 背は、板が持ちあがるにつれて本の下へまわりこむ
  const roll = spineRoll(angle)
  put(els.spine, 'transform', `rotateY(${(-roll).toFixed(2)}deg)`)
  fade(els.spineShade, 0.7 * (roll / 88))
}

// 本が閉じていくあいだの、本のうしろの光の輪（close：閉じる動きの進み）
const haloAtClose = (close: number) => (0.52 + 0.3 * easeInOut(close)).toFixed(3)

// 歓迎で本を閉じる（s：「はじめる」を押してからの秒）。左半分をページの束ごと持ちあげて右へかぶせ、閉じた本を真ん中へ戻す。
// 閉じおえたら小さくはずみ、表紙の金の飾りがまたきらめき、表紙の上を光が横切る。
// 立体の本がとじるとき（表紙の絵を置いていないとき）は、covered（立体の本が重なって出たか）に合わせて、絵の本をかくすだけ
function writeClose(els: FrameEls, s: number, reduced: boolean, covered: boolean) {
  const close = span(WELCOME_CLOSE[0], WELCOME_CLOSE[1], s)
  if (!els.hinge) {
    // 立体の本（opening-solid-close.ts）がとじる：ぴったり重なって出たら、絵の本はかくしておく
    put(els.open, 'opacity', covered ? '0' : '1')
    put(els.pages, 'opacity', covered ? '0' : '1')
    put(els.halo, 'opacity', haloAtClose(close))
    return
  }
  put(els.cover, 'display', 'block')
  if (reduced) {
    const fade = span(WELCOME_REDUCED_CLOSE[0], WELCOME_REDUCED_CLOSE[1], s)
    put(els.front, 'opacity', fade.toFixed(3))
    put(els.spine, 'opacity', fade.toFixed(3))
    put(els.ground, 'opacity', fade.toFixed(3))
    put(els.open, 'opacity', (1 - fade).toFixed(3))
    put(els.pages, 'opacity', (1 - fade).toFixed(3))
    clipOpenBook(els, null)
    return
  }
  const bounce = span(WELCOME_CLOSE[1], WELCOME_CLOSE[1] + 0.32, s)
  const angle = close < 1 ? 180 * (1 - closeEase(close)) : 4 * Math.sin(Math.PI * bounce) * (1 - bounce)
  const slide = easeInOut(clamp01((angle - 20) / 140))
  drawCover(els, angle, slide, 0.3)
  // 板の厚みは、閉じる直前（30° より下）に消す。寝かけた表紙では、表紙のふちから離れた細い線に見えるため
  if (angle < 30) for (const edge of [els.edge, els.corner]) fade(edge, Math.sin((angle * Math.PI) / 180) ** 0.7 * clamp01((angle - 4) / 26))
  put(els.book, 'opacity', '1')
  put(els.book, 'transform', `translate3d(${(-COVER_CENTER_SHIFT * (1 - slide)).toFixed(3)}%, 0, 0)`)
  // ひらいた本の右半分は、表紙がかぶさってくるにつれて暗く消していく（表紙が 82° から 32° まで倒れるあいだ）。
  // 閉じた本の表紙の絵にはページの束が描かれていないので、残すと表紙の右にページの束のふちだけがはみ出して見え、閉じきった瞬間にぱっと消える
  const under = angle < 90 ? easeInOut(clamp01((angle - 32) / 50)) : 1
  put(els.open, 'opacity', under.toFixed(3))
  put(els.pages, 'opacity', under.toFixed(3))
  // ひらいた本の左半分は、持ちあげる束（表紙の裏）がページごと運ぶので、持ちあげはじめたら下には残さない
  // （持ちあがった束は透視で少し大きく映るので、下に残すと左のページのふちが二重に見える）
  clipOpenBook(els, angle < 179.5 ? COVER_HINGE_X : null)
  // 閉じた本の影は、閉じきるころに戻す
  fade(els.ground, 1 - clamp01(angle / 25))
  put(els.halo, 'opacity', haloAtClose(close))
  const closedAt = WELCOME_CLOSE[1]
  put(els.cover, '--opening-glints', span(closedAt, closedAt + 0.5, s).toFixed(3))
  writeShine(els, span(closedAt + 0.1, closedAt + 0.4, s) * (1 - span(closedAt + 1.0, closedAt + 1.4, s)), easeInOut(span(closedAt + 0.1, closedAt + 1.4, s)))
}

// めくれる紙のふち（とじ目から一番遠いところ）が画面に映る位置（本の箱の %）。inner・outer：紙の内側・外側のひらいた角度
function projectedLeafEdge(inner: number, outer: number, slide: number): number {
  const half = PAGES_WIDTH / 2
  const ri = (inner * Math.PI) / 180
  const ro = (outer * Math.PI) / 180
  const x = RIFFLE_GUTTER + half * (RIFFLE_FOLD * Math.cos(ri) + (1 - RIFFLE_FOLD) * Math.cos(ro))
  const z = half * (RIFFLE_FOLD * Math.sin(ri) + (1 - RIFFLE_FOLD) * Math.sin(ro))
  const cx = cameraX(slide)
  return cx + ((x - cx) * RIFFLE_PERSPECTIVE) / (RIFFLE_PERSPECTIVE - z)
}

// ページがぱらぱらとめくれる：めくれている紙だけを見せる（まだの紙・めくれおわった紙は、下の紙と同じ絵なので隠す）
function writeRiffle(els: FrameEls, t: number, slide: number) {
  // めくれる紙も、表紙と同じカメラ（画面の真ん中）から見る
  const originX = ((cameraX(slide) - PAGES_LEFT) / PAGES_WIDTH) * 100
  const originY = ((CAMERA_Y - PAGES_TOP) / PAGES_HEIGHT) * 100
  put(els.riffle, 'perspective-origin', `${originX.toFixed(2)}% ${originY.toFixed(2)}%`)
  // 重なりの順：紙は一枚ずつ別に描かれるので、奥行きではなく z-index の順に重なる。
  // 右のページの上では、先にめくれはじめた紙が上（あとの紙はまだその下に寝ている）、
  // 左へ渡ったら、あとから来た紙が上。影の入れものは、いちばん上の紙のすぐ下（下に寝ている紙の上）に置く
  let topRight = -1
  let topLeft = -1
  els.leaves.forEach(({ leaf, outer, faces, shades, casts }, index) => {
    const start = RIFFLE_STARTS[index] ?? 0
    const duration = RIFFLE_DURATIONS[index] ?? 0.5
    const moving = t >= start && t < start + duration
    put(leaf, 'display', moving ? 'block' : 'none')
    if (!moving) {
      fade(casts[0], 0)
      fade(casts[1], 0)
      return
    }
    const p = span(start, start + duration, t)
    const angle = 180 * riffleEase(p)
    // 外側は遅れてついてきて、紙がしなる（最後の一枚は、ゆっくりなので少しだけ）
    const bend = (index === RIFFLE_LAST ? 20 : 30) * Math.sin(Math.PI * p) * (1 - 0.3 * p)
    // 最後の一枚（裏に最初の見開きの絵）は、画面のきめの倍の大きさで並べてあるので、回したうえでその分だけ縮める（PageFlip を参照）
    const ss = Number(leaf.dataset.ss) || 1
    put(leaf, 'transform', ss === 1 ? `rotateY(${(-angle).toFixed(2)}deg)` : `rotateY(${(-angle).toFixed(2)}deg) scale3d(${(1 / ss).toFixed(5)}, ${(1 / ss).toFixed(5)}, ${(1 / ss).toFixed(5)})`)
    put(outer, 'transform', `rotateY(${bend.toFixed(2)}deg)`)
    // 内側は紙の角度だけ、外側はしなりのぶん戻った角度で、こちらを向いている面を見せる
    showSide(faces[0], faces[1], angle)
    showSide(faces[2], faces[3], angle - bend)
    // 面のかげ：紙が立つほど濃い。濃淡（とじ目の側が濃く、ふちへ向かって薄い）は CSS にあり、
    // 四つの面を同じ割合で動かすので、内側と外側の折れ目で明るさがつながる（紙がなめらかに反って見える）
    const shade = Math.sin(((angle - bend / 2) * Math.PI) / 180)
    shades.forEach((element) => fade(element, shade))
    // 下のページに落ちる影：紙のふち（画面に映る位置）のすぐ外に。とじ目を越えるところでは、両側で受けわたす
    const lift = Math.sin((Math.max(0, angle - bend) * Math.PI) / 180)
    const edge = ((projectedLeafEdge(angle, angle - bend, slide) - PAGES_LEFT) / PAGES_WIDTH) * 100
    const right = clamp01(0.5 + (edge - 50) / 8)
    const shift = `translate3d(${((edge - 50) * 2).toFixed(2)}%, 0, 0) scaleX(${(0.45 + 0.75 * lift).toFixed(3)})`
    fade(casts[0], 0.75 * lift * right)
    fade(casts[1], 0.75 * lift * (1 - right))
    if (right > 0) put(casts[0], 'transform', shift)
    if (right < 1) put(casts[1], 'transform', shift)
    if (edge >= 50) {
      put(leaf, 'z-index', String(riffleZ(index, true)))
      if (topRight < 0) topRight = index
    } else {
      put(leaf, 'z-index', String(riffleZ(index, false)))
      topLeft = index
    }
  })
  put(els.riffleCastRight, 'z-index', String(topRight < 0 ? 1 : riffleZ(topRight, true) - 1))
  put(els.riffleCastLeft, 'z-index', String(topLeft < 0 ? 1 : riffleZ(topLeft, false) - 1))
}

// めくれる紙の z-index：右のページの上（right）では番号の小さい紙ほど上、左では大きい紙ほど上。右は左より上
// （とじ目のあたりで重なるのは、立った紙どうしだけ）。あいだを一つずつあけて、影の入れものを差しこめるようにする
function riffleZ(index: number, right: boolean): number {
  return right ? 4 + 2 * RIFFLE_STARTS.length + 2 * (RIFFLE_STARTS.length - index) : 2 + 2 * index
}

// t：物語の時刻、boost：曲を待つあいだに本がもう見えていたぶん（本のあらわれだけを先へ進める）
function writeFrame(els: FrameEls, t: number, reduced: boolean, boost: number, flip: number) {
  const tb = t + boost
  const bookIn = easeOut(span(INTRO.bookIn[0], INTRO.bookIn[1], tb))
  const gather = easeInOut(span(INTRO.lightGather[0], INTRO.lightGather[1], t))
  const slide = reduced ? 1 : coverSlide(t)
  const settle = easeInOut(span(INTRO.bloomAt, INTRO.firstPageIn[1] + 0.6, t))
  const angle = reduced ? 0 : coverAngle(t)
  // ページからあふれる光：表紙がひらくにつれて強まり、ページがめくれるあいだに落ちつき、最初の絵が見えたら消える
  // （ページがめくれはじめる前に弱めておく：光はめくれる紙の下にあるので、強いままだと紙が持ちあがるたびに暗く見える）
  const glow = reduced ? 0 : 0.85 * easeOut(span(OPEN_AJAR[0], INTRO.bloomAt, t)) * (1 - 0.62 * easeInOut(span(INTRO.bloomAt + 0.05, 7.3, t))) * (1 - easeInOut(span(8.0, 8.8, t)))
  // 封がとけると本が少し持ちあがり、ひらきながら下りて、表紙が倒れると小さく沈む
  const lift = reduced ? 0 : easeOut(span(OPEN_UNLOCK, OPEN_AJAR[1], t)) * (1 - easeInOut(span(6.5, 7.35, t)))
  const thud = reduced ? 0 : bell(span(OPEN_SETTLE[0], OPEN_SETTLE[0] + 0.32, t), 0.3)
  const scale = (0.92 + 0.08 * bookIn) * (1 + 0.028 * lift - 0.007 * thud)

  // 閉じた本は、上からきらきら降りてきて、ゆっくり速さを落として止まる。
  // 表紙が真ん中にくるよう左へずらしておき、ひらきながら戻す
  put(els.book, 'opacity', (reduced ? bookIn : easeOut(span(INTRO.bookIn[0], INTRO.bookIn[0] + 0.6, tb))).toFixed(3))
  put(els.book, 'transform', reduced ? 'none' : `translate3d(${(-COVER_CENTER_SHIFT * (1 - slide)).toFixed(3)}%, ${(bookFallY(tb) - 0.9 * lift).toFixed(3)}%, 0) rotate(${(-BOOK_FALL_TILT * (1 - bookIn)).toFixed(3)}deg) scale(${scale.toFixed(4)})`)
  put(els.halo, 'opacity', Math.min(1, bookIn * (0.62 + 0.38 * gather) * (1 - 0.48 * settle) + 0.3 * glow).toFixed(3))
  put(els.halo, 'transform', `translate(-50%, -50%) scale(${(0.84 + 0.1 * bookIn + 0.24 * gather - 0.14 * settle + 0.12 * glow).toFixed(4)})`)

  if (els.hinge) {
    if (reduced) {
      // 「動きを減らす」：表紙は回さず、閉じた本をフェードで消して、ひらいた本をフェードで出す
      const fade = span(INTRO.coverOpen[0], INTRO.coverOpen[0] + 0.6, t)
      put(els.cover, 'display', 'block')
      put(els.front, 'opacity', (1 - fade).toFixed(3))
      put(els.spine, 'opacity', (1 - fade).toFixed(3))
      put(els.ground, 'opacity', (1 - fade).toFixed(3))
      put(els.open, 'opacity', fade.toFixed(3))
      put(els.pages, 'opacity', fade.toFixed(3))
      clipOpenBook(els, null)
    } else {
      // 最後の一枚がめくれおわったら、表紙と重ねていた紙をはずし、ひらいた本そのものを見せる。
      // （visibility ではなく display で消す：中の層は fade() で visibility: visible を書くので、親を hidden にしても残ってしまう）
      const done = t >= RIFFLE_DONE
      put(els.cover, 'display', done ? 'none' : 'block')
      put(els.riffle, 'display', done ? 'none' : 'block')
      drawCover(els, angle, slide, glow)
      // ひらいた本は、表紙が持ちあがりはじめたら下に見せる（閉じているあいだは、ふちが表紙の上からのぞくので隠す）。
      // 左半分は、表紙の裏とめくれる紙が引きつぐまで隠しておく
      const under = span(OPEN_AJAR[0], OPEN_AJAR[0] + 0.06, t).toFixed(3)
      put(els.open, 'opacity', under)
      put(els.pages, 'opacity', under)
      clipOpenBook(els, done ? null : COVER_HINGE_X)
      // 一枚目のページがめくれおわったら、表紙の裏の見返しの柄は、その紙の下
      put(els.inside, 'opacity', t < RIFFLE_FIRST_DOWN ? '1' : '0')
      // 閉じた本の影：表紙が持ちあがると、ひらいた本の影へかわる
      fade(els.ground, 1 - span(OPEN_AJAR[0], OPEN_AJAR[0] + 0.3, t))
      // 本の金の飾りが、降りてくるときから封がとけるまで、ときどききらめく
      put(els.cover, '--opening-glints', (span(INTRO.bookIn[0] + 0.1, INTRO.bookIn[0] + 0.5, tb) * (1 - span(OPEN_UNLOCK, OPEN_UNLOCK + 0.25, t))).toFixed(3))
      // 本のすきまからもれる光：光が集まるうちにほのかに、封がとけると強く、表紙が持ちあがると消える
      const seam = (0.4 * easeInOut(span(4.9, 5.75, t)) + 0.6 * easeOut(span(OPEN_UNLOCK, OPEN_UNLOCK + 0.18, t))) * (1 - easeInOut(span(6.12, 6.6, t)))
      fade(els.seam, seam)
      // 表紙が少し浮いたすきま（小口の側）から、光があふれる。表紙が持ちあがってページが見えてくると、ページの光に引きつぐ
      const leak = easeOut(span(OPEN_AJAR[0] - 0.02, OPEN_AJAR[0] + 0.12, t)) * (1 - easeInOut(span(6.4, 6.85, t)))
      fade(els.leak, leak)
      writeRiffle(els, t, slide)
    }
    // 表紙の上を光が横切る：降りてくるあいだだけ。ひらきはじめると、表紙が傾くのにあわせてつやがすべる
    // （光が集まるときの白い光は、「一体どんな資産形成が…」で止まると表紙が白くかすんで見えるので入れない）
    if (!reduced && angle > 0.5) {
      const up = clamp01(angle / 90)
      writeShine(els, 0.7 * Math.sin(Math.PI * up), up)
    } else {
      // 降りてくるあいだ：降りる時間の 14% から光が入り、本が止まるところで向こうのはしへ。止まった少しあと（最初のテロップの前）に消える
      const fallShine = reduced ? 0 : span(fallAt(0.14), fallAt(0.33), tb) * (1 - span(fallAt(0.83), fallAt(1.05), tb))
      writeShine(els, fallShine, easeInOut(span(fallAt(0.14), INTRO.bookIn[1], tb)))
    }
  } else {
    // 立体の本がひらくとき（表紙の絵を置いていないとき）は、ひらいた本と最初の見開きを、見えない濃さで下に描いておき、
    // 立体の本がぴったり重なって止まったら（RIFFLE_DONE と同じ時刻）、そこであらわす
    const under = reduced || t >= RIFFLE_DONE ? '1' : t >= UNDER_AT ? '0.002' : '0'
    put(els.open, 'opacity', under)
    put(els.pages, 'opacity', under)
    clipOpenBook(els, null)
  }

  // 紋章のひらめき（タップのすぐあと）と、ひろがる光の輪
  if (els.flareGlow) {
    const flare = easeOut(span(OPEN_UNLOCK, OPEN_UNLOCK + 0.16, t)) * (1 - easeInOut(span(6.1, 6.55, t)))
    const ring = span(OPEN_UNLOCK, OPEN_UNLOCK + 0.65, t)
    fade(els.flareGlow, flare)
    put(els.flareGlow, 'transform', `scale(${(0.45 + 0.55 * flare).toFixed(3)})`)
    fade(els.flareStar, flare)
    put(els.flareStar, 'transform', `rotate(${(60 * ring).toFixed(1)}deg) scale(${(0.3 + 0.9 * flare).toFixed(3)})`)
    fade(els.flareRing, 0.9 * (1 - ring) * Math.min(1, ring * 8))
    put(els.flareRing, 'transform', `scale(${(0.25 + 2.1 * ring).toFixed(3)})`)
  }

  // ひらくときの光：ページの光（右のページから、ページがめくれるにつれて見開き全体へ）・本のうしろの光の筋・ひらめき
  if (els.glow) {
    fade(els.glow, glow)
    // ひらいた本に引きつぐころ、光は見開き全体へ
    fade(els.glowWide, easeInOut(span(8.2, 8.7, t)))
  }
  if (els.rays) {
    fade(els.rays, easeOut(span(6.3, 6.95, t)) * (1 - easeInOut(span(7.8, 8.9, t))))
    put(els.rays, 'transform', `translate(-50%, -50%) scale(${(0.72 + 0.34 * easeOut(span(6.3, 7.6, t))).toFixed(4)})`)
  }
  fade(els.flash, 0.42 * bell(span(6.62, 7.4, t), 0.36))
  // 光の粒は CSS の時計で消えていくが、片づける時刻（SPARKS_UNTIL）は物語の時計で決まる。
  // タップで早送りしたときに、まだ消えきっていない粒が一度に消えないよう、終わりの少し前から物語の時計でも薄めておく
  // （ふつうの速さでは、このころにはどの粒もほとんど消えている）
  put(els.sparks, 'opacity', (1 - easeInOut(span(SPARKS_FADE_FROM, SPARKS_UNTIL, t))).toFixed(3))

  // 最初の見開きの絵：最後の一枚がめくれはじめたところで、その下に入る（めくれる紙の裏にも同じ絵がある）。
  // 立体の本がひらくとき（表紙の絵を置いていないとき）は、はじめから描いておく。「動きを減らす」では、表紙が消えたあとにフェードで出す
  const artIn = els.hinge || reduced ? easeInOut(span(INTRO.firstPageIn[0], INTRO.firstPageIn[1], t)).toFixed(3) : '1'
  put(els.pages, '--opening-art-in', artIn)
  put(els.riffle, '--opening-art-in', artIn)

  els.cameras.forEach((element) => {
    const index = Number(element.dataset.openingCamera)
    const spread = OPENING_SPREADS[index]
    if (spread) put(element, 'transform', cameraTransform(cameraAt(spread, cameraProgress(index, t), reduced)))
  })

  els.sheets.forEach((element) => {
    const index = Number(element.dataset.openingSheet)
    let opacity = 1
    if (reduced && flip >= 0 && index === flip + 1) {
      const turnAt = OPENING_SPREADS[index]?.start ?? t
      opacity = easeInOut(span(turnAt - CROSSFADE_HALF, turnAt + CROSSFADE_HALF, t))
    }
    put(element, 'opacity', opacity.toFixed(3))
  })

  if (els.leaf && flip >= 0 && OPENING_SPREADS[flip + 1]) {
    const turnAt = OPENING_SPREADS[flip + 1].start
    const angle = -180 * easeInOut(span(turnAt - OPENING_FLIP_BEFORE, turnAt + OPENING_FLIP_AFTER, t))
    const radians = (angle * Math.PI) / 180
    const lift = Math.sin(-radians)
    // めくる紙は画面のきめ（devicePixelRatio）の倍の大きさで並べてあるので、回したうえでその分だけ縮める（PageFlip を参照）。
    // 奥行きもいっしょに縮める（scale3d）：折れた紙のように奥行きのある中身でも、形がもとの大きさのときと同じになる
    const ss = Number(els.leaf.dataset.ss) || 1
    put(els.leaf, 'transform', `rotateY(${angle.toFixed(2)}deg) scale3d(${(1 / ss).toFixed(5)}, ${(1 / ss).toFixed(5)}, ${(1 / ss).toFixed(5)})`)
    showSide(els.leafFront, els.leafBack, -angle)
    put(els.shadeFront, 'opacity', (0.46 * clamp01(-angle / 90)).toFixed(3))
    put(els.shadeBack, 'opacity', (0.46 * clamp01((180 + angle) / 90)).toFixed(3))
    // めくっている紙の影は、紙のふち（画面に映る位置）のすぐ外に落ちる
    const edge = `translate3d(${(Math.cos(radians) * 100).toFixed(2)}%, 0, 0)`
    put(els.castRight, 'transform', edge)
    put(els.castLeft, 'transform', edge)
    put(els.castRight, 'opacity', angle > -90 ? (0.75 * lift).toFixed(3) : '0')
    put(els.castLeft, 'opacity', angle <= -90 ? (0.75 * lift).toFixed(3) : '0')
  }
}

/* ---------- 飾りの配置（決まった値） ---------- */

// 本の絵（表紙・ひらいた本）は、影や光の型抜きにも使うので、CSS の変数にも置く（背景には使わない）
const bookRootStyle = (art: OpeningBookArt) => ({
  '--opening-grain': `url("${siteUrl(OPENING_PAPER_GRAIN)}")`,
  '--opening-page-shape': `url("${siteUrl(art.shape ?? OPENING_PAGE_SHAPE)}")`,
  '--opening-art-mask': `url("${siteUrl(OPENING_PAGE_ART_MASK)}")`,
  '--opening-cover': `url("${siteUrl(art.cuts?.cover ?? art.cover)}")`,
  '--opening-book-open': `url("${siteUrl(art.cuts?.open ?? art.open)}")`,
  ...(art.edge ? { '--opening-cover-edge': art.edge } : {}),
} as CSSProperties)
const ROOT_STYLE = bookRootStyle(OPENING_BOOK_ART)

// 本の三枚の絵。物語では物語の本、学びのページを開く演出では、そのときの学びの書（古びた本など）
const BookArtContext = createContext<OpeningBookArt>(OPENING_BOOK_ART)
// とちゅうで立体の本と入れかわる、絵の本の三枚（置いてあるあいだは変えない）。<img> には decoding="sync" も付ける
// （Safari は、置いたばかりの絵を、描けるようになるまで空のまま見せる。ふつうの絵のように待たせると、本が一瞬消える）
function usePaintedArt(): OpeningBookArt {
  const art = useContext(BookArtContext)
  return useMemo(() => ({ ...art, cover: openingPicture(art.cover), open: openingPicture(art.open), inside: openingPicture(art.inside) }), [art])
}

const BACKDROP_MOTES: CSSProperties[] = Array.from({ length: 18 }, (_, index) => {
  const size = 2 + (index % 3)
  return {
    left: `${((index * 37 + 9) % 97) + 1.5}%`,
    top: `${((index * 59 + 13) % 90) + 5}%`,
    width: `${size}px`,
    height: `${size}px`,
    animationDuration: `${12 + (index % 5) * 2.4}s`,
    animationDelay: `${-((index * 2.7) % 14).toFixed(1)}s`,
  }
})

// 表紙に光が集まるときの粒（閉じた本は左へずらしてあるので、本の中心は本の箱の 72.7%）
const INTRO_MOTES = Array.from({ length: 9 }, (_, index) => ({
  x: `${(72.7 + Math.sin(index * 2.2) * 19).toFixed(1)}%`,
  y: `${(62 + (index % 4) * 7).toFixed(1)}%`,
  rise: `${-(16 + (index * 7) % 14)}cqw`,
  size: index % 3 === 0 ? 5 : 3,
  at: INTRO.lightGather[0] + index * 0.18,
}))

// 本が上から降りてくるときに、通ったあとに残る光（本の箱の %。降りてくる本は左へずらしてあり、本のはしは 21.4% と 78.6%）。
// at：本の時刻（物語の時刻 + boost）。その時刻の本の位置（bookFallY）に出す
const FALL_TRAIL = Array.from({ length: 60 }, (_, index) => {
  const at = INTRO.bookIn[0] + 0.03 + index * 0.055
  const side = index % 3
  const x = side === 0 ? 19.4 + ((index * 17) % 7) : side === 1 ? 74.6 + ((index * 13) % 7) : 26 + ((index * 37) % 48)
  const y = bookFallY(at) + (side === 2 ? (index * 7) % 9 : 8 + ((index * 29) % 72))
  return {
    x: `${x.toFixed(1)}%`,
    y: `${y.toFixed(1)}%`,
    dx: `${((index % 2 ? 1 : -1) * (0.5 + (index % 4) * 0.6)).toFixed(1)}cqw`,
    dy: `${(2 + (index % 5) * 0.8).toFixed(1)}cqw`,
    size: 16 + ((index * 5) % 19),
    at,
    duration: 1.0 + ((index * 7) % 6) * 0.1,
  }
})
// 本が止まったときに、本のまわりからはじける光（降りる時間の 8 割をすぎ、本がほとんど動かなくなったところ）
const FALL_SETTLE_AT = INTRO.bookIn[0] + 0.8 * (INTRO.bookIn[1] - INTRO.bookIn[0])
const FALL_BURST = Array.from({ length: 16 }, (_, index) => {
  const angle = (index / 16) * Math.PI * 2 + 0.3
  return {
    x: `${(50 + Math.cos(angle) * 30).toFixed(1)}%`,
    y: `${(51 + Math.sin(angle) * 46).toFixed(1)}%`,
    dx: `${(Math.cos(angle) * 9).toFixed(1)}cqw`,
    dy: `${(Math.sin(angle) * 9).toFixed(1)}cqw`,
    size: 22 + (index % 3) * 8,
    at: FALL_SETTLE_AT + (index % 5) * 0.06,
    duration: 1.2,
  }
})
const FALL_SPARKLES = [...FALL_TRAIL, ...FALL_BURST]
// 表紙の金の飾りの上のきらめきは、本の絵といっしょに持つ（opening-assets.ts の OpeningBookArt.glints）

// 表紙がひらくときの光の粒（本の箱の %。at：物語の時刻）。star：四つの角の星、dot：丸い粒
// emblem：表紙の紋章からはじける粒（本の絵の紋章の位置に合わせて動かす）
// on：紙の上にかかる粒（sheets：白い紙の上、spread：最初の見開きの上）。pale：その紙を、明るくするだけの、白い粒
type OpenSpark = {
  x: number; y: number; dx: number; dy: number; size: number; at: number; duration: number; kind: 'star' | 'dot'
  emblem?: boolean; on?: 'sheets' | 'spread'; pale?: boolean
}
// 粒が出るところ（本の箱の %。at の時刻に）：紋章・表紙のふち（右のページが見えてきたら null）・倒れた表紙のふち・とじ目
type SparkPlaces = { emblem: { x: number; y: number }; rim: (at: number) => number | null; landed: number; gutter: (at: number) => number }
const openSparks = ({ emblem, rim, landed, gutter }: SparkPlaces): OpenSpark[] => [
  // 封がとける：表紙の紋章（硬貨）から、まわりへはじける
  ...Array.from({ length: 12 }, (_, index): OpenSpark => {
    const angle = (index / 12) * Math.PI * 2 + 0.25
    const reach = 8 + (index % 3) * 3.5
    return {
      ...emblem,
      dx: Math.cos(angle) * reach, dy: Math.sin(angle) * reach,
      size: index % 3 === 0 ? 26 : 15, at: OPEN_UNLOCK + 0.03 + (index % 4) * 0.03, duration: 0.95, kind: 'star', emblem: true,
    }
  }),
  // 持ちあがる表紙のすきまから、光の粒があふれて立ちのぼる（すきまは、表紙のふちが画面に映るところ）
  ...Array.from({ length: 20 }, (_, index): OpenSpark => {
    const at = 6.35 + index * 0.048
    const edge = rim(at)
    const x = edge !== null ? edge - 1 - (index % 3) * 2 : gutter(at) + 6.4 + ((index * 37) % 38)
    return {
      x: Math.min(98, Math.max(gutter(at) + 2.4, x)), y: 16 + ((index * 53) % 68),
      dx: (index % 2 ? 1 : -1) * (0.6 + (index % 4) * 0.7) - 1.5, dy: -(7 + ((index * 7) % 9)),
      size: index % 4 === 0 ? 7 : 4, at, duration: 1.4 + (index % 5) * 0.12, kind: 'dot', on: 'sheets',
    }
  }),
  // 表紙が倒れたところ（本の左はし）で、ふわっと舞う
  ...Array.from({ length: 8 }, (_, index): OpenSpark => ({
    x: landed + (index % 2) * 2.2, y: 16 + index * 10,
    dx: -(2 + (index % 3) * 1.3), dy: -(1 + (index % 4) * 0.9),
    size: index % 2 ? 13 : 19, at: OPEN_SETTLE[0] + (index % 4) * 0.035, duration: 0.9, kind: 'star',
  })),
  // めくれる紙が、とじ目から光を散らす
  ...RIFFLE_STARTS.flatMap((start, leaf) => [0, 1, 2].map((k): OpenSpark => ({
    x: gutter(start), y: 18 + (((leaf * 3 + k) * 23) % 62),
    dx: (k - 1) * 3.2, dy: -(4 + k * 2),
    size: k === 1 ? 17 : 11, at: start + 0.14 + k * 0.05, duration: 0.8, kind: 'star', on: 'sheets',
  }))),
  // 最初の見開きの上を、ほこりのように漂う
  ...Array.from({ length: 16 }, (_, index): OpenSpark => ({
    x: 14 + ((index * 41) % 72), y: 22 + ((index * 29) % 60),
    dx: (index % 2 ? 1 : -1) * (0.8 + (index % 3) * 0.6), dy: -(3 + (index % 5) * 1.2),
    size: index % 3 === 0 ? 5 : 3, at: 8.2 + (index % 8) * 0.09, duration: 2.2 + (index % 4) * 0.3, kind: 'dot', on: 'spread',
  })),
]
// 絵の本：閉じた本の紋章は本の箱の 71.7%, 42.1%。表紙のふちは、画面に映るところ
const OPEN_SPARKS = openSparks({
  emblem: { x: 71.7, y: 42.1 },
  rim: (at) => (coverAngle(at) < 80 ? projectedCoverEdge(coverAngle(at), coverSlide(at)) : null),
  landed: 1,
  gutter: () => COVER_HINGE_X,
})
// 立体の本：同じ粒を、その本の、それぞれの時刻の姿に合わせて置く（絵の本とは、目の場所も、本の横のすべりもちがう）。
// 立体の本の紙は、絵の本の紙より白いので、その上にかかる粒は白くする（blank：最初の見開きに、何も刷っていない本）
const solidSparks = ({ pose, deep }: Pick<SolidOpening, 'pose' | 'deep'>, blank = false) => {
  const spot = (at: number, px: number, py: number) => {
    const { x, y } = coverSpot(pose(at), px, py, deep)
    return { x: x * 100, y: (y * 100 * 746) / 569 }
  }
  return openSparks({
    emblem: spot(OPEN_UNLOCK, OPENING_BOOK_ART.emblem.x, OPENING_BOOK_ART.emblem.y),
    rim: (at) => (pose(at).spread.cover < 80 ? spot(at, 100, 50).x : null),
    // 本のすぐ外（紙にかからないところ）から舞う
    landed: spot(OPEN_SETTLE[0], 100, 50).x - 2.6,
    gutter: (at) => COVER_HINGE_X + pose(at).x * 100,
  }).map((spark): OpenSpark => ({ ...spark, pale: spark.on === 'sheets' || (blank && spark.on === 'spread') }))
}
const SOLID_SPARKS = solidSparks({ pose: openingSwing, deep: FULL_THICKNESS })
// 光の粒を置いておく時刻：最後の粒（最初の見開きの上を漂うほこり）が消えおわるまで
const SPARKS_UNTIL = Math.max(...OPEN_SPARKS.map((spark) => spark.at + spark.duration)) + 0.05
// 光の粒を物語の時計でも薄めはじめる時刻（早送りのときだけ効く）
const SPARKS_FADE_FROM = SPARKS_UNTIL - 1

// ぱらぱらとめくれる紙の、面ごとの絵の置き方。紙一枚は見開きの半分（L）で、内側（とじ目から RIFFLE_FOLD・L）と外側に折れる。
// from：その面の左はしが見開きのどこ（L を 1 とした位置）にあたるか、width：面の幅（L を 1 として）。絵は見開きの大きさ（2L）のまま置く
const RIFFLE_INNER = RIFFLE_FOLD + 0.004
// paper：紙（見開きの大きさ）の置き方。shade：面と同じ大きさのかげに、紙の形のマスクを同じ位置へ合わせる置き方
// （マスクの位置の % は「面と絵の差」に対する割合なので、left ÷ (幅 − 100%) で求める）
const riffleFace = (from: number, width: number) => {
  const left = (-from / width) * 100
  const size = (2 / width) * 100
  const at = Math.abs(size - 100) < 1e-6 ? 0 : (left / (100 - size)) * 100
  const mask = `var(--opening-page-shape) ${at.toFixed(3)}% 0 / ${size.toFixed(3)}% 100% no-repeat`
  return {
    paper: { left: `${left.toFixed(3)}%`, width: `${size.toFixed(3)}%` } as CSSProperties,
    shade: { WebkitMask: mask, mask } as CSSProperties,
  }
}
const RIFFLE_FACES = {
  innerFront: riffleFace(1, RIFFLE_INNER),
  innerBack: riffleFace(1 - RIFFLE_INNER, RIFFLE_INNER),
  outerFront: riffleFace(1 + RIFFLE_FOLD, 1 - RIFFLE_FOLD),
  outerBack: riffleFace(0, 1 - RIFFLE_FOLD),
}

// glow：ページから立ちのぼる金の粒
const GLOW_MOTES: CSSProperties[] = Array.from({ length: 18 }, (_, index) => ({
  '--x': `${(14 + ((index * 41) % 72)).toFixed(1)}%`,
  '--y': `${(58 + ((index * 23) % 26)).toFixed(1)}%`,
  '--rise': `${-(14 + (index * 5) % 16)}cqw`,
  '--drift': `${((index % 2 ? 1 : -1) * (1 + (index % 4))).toFixed(1)}cqw`,
  '--size': `${index % 4 === 0 ? 6 : index % 3 === 0 ? 4.5 : 3}px`,
  animationDuration: `${3.6 + (index % 5) * 0.55}s`,
  animationDelay: `${((index * 0.37) % 2.6).toFixed(2)}s`,
} as CSSProperties))

const GUTTER_X = 49.7
const BOOK_HEIGHT_CQW = (569 / 746) * 100

// 学びのページが光るときの、紙のまわりのきらめき（紙の箱に対する位置 %、大きさ、出はじめの秒）
const PAGE_TWINKLES = [
  { x: -6, y: 14, size: 1, at: 0.15 },
  { x: 104, y: 30, size: 0.8, at: 0.55 },
  { x: 96, y: 92, size: 1.1, at: 0.95 },
  { x: 6, y: 78, size: 0.7, at: 1.35 },
  { x: 52, y: -6, size: 0.9, at: 1.75 },
] as const

// learning-pages：とじ目の下から一枚ずつ立ちのぼる（中心の位置 %、傾き deg）。
// 主役なので大きく（.opening-ov-page の幅）、本の上半分に扇のように広げる。まん中の 1 枚（k = 1）を手前にして、両わきと少し重ねる
// （モニターは上のほうに少しかかるだけで、画面の大半は見えたまま）
const LEARNING_PAGE_PLACES = [
  { x: 28, y: 29, r: -8 },
  { x: 50, y: 25, r: 2 },
  { x: 72, y: 29, r: 8 },
].map((place) => ({
  ...place,
  fromX: GUTTER_X - place.x,
  fromY: ((74 - place.y) * BOOK_HEIGHT_CQW) / 100,
}))

// four-assets：左右のページに上下二つずつ、それぞれのページの真ん中に（読む順：左上→左下→右上→右下）。
// 下の段は少し右へずらして、きっちり並べすぎない
const FOUR_ASSET_PLACES = [
  { x: 28.2, y: 28.6 },
  { x: 30.2, y: 64.6 },
  { x: 69.3, y: 28.6 },
  { x: 71.3, y: 64.6 },
]

const ECHO_FORM_PLACES = [
  { x: 25, y: 51 },
  { x: 50, y: 45 },
  { x: 75, y: 51 },
]

// community：部屋のまわりに浮かぶアイコンと、話している吹き出し（side：吹き出しを出す向き）
const COMMUNITY_PLACES = [
  { x: 17, y: 31, side: 'right' },
  { x: 83, y: 27, side: 'left' },
  { x: 22, y: 69, side: 'right' },
  { x: 79, y: 68, side: 'left' },
] as const

// circulation：紋章の絵ではその円のまわりに、ほかの絵ではページの真ん中に
const CIRCULATION_CENTERS: Record<string, { x: number; y: number; size: number }> = {
  'video-learning/assets/emblem-wall.webp': { x: 49.2, y: 45.5, size: 54 },
}
const CIRCULATION_DEFAULT = { x: 50, y: 46.6, size: 46 }

/* ---------- 部品 ---------- */

// 札の文は、読点（、）のあとでだけ折り返す（「よろしいです／か？」のような泣き別れを防ぐ）
function Phrases({ text }: { text: string }) {
  const parts = text.split('、').map((part, index, all) => (index < all.length - 1 ? `${part}、` : part)).filter(Boolean)
  return parts.map((part, index) => <span key={index} className="opening-phrase">{part}</span>)
}

// 歓迎の見出し（「ようこそ、{name}さん」）：名前だけを、左からインクで書いていくように見せ、書きおえたら「さん」が出る。
// 名前と「さん」は一つのまとまりにして、名前の途中や「さん」の前で折り返さない
function WelcomeTitle({ template, name }: { template: string; name: string }) {
  const at = template.indexOf('{name}')
  if (at < 0) return <Phrases text={fillOpeningTemplate(template, name)} />
  const before = template.slice(0, at)
  const after = fillOpeningTemplate(template.slice(at + '{name}'.length), name)
  return (
    <>
      {before && <Phrases text={before} />}
      <span className="opening-phrase">
        <span className="opening-bookplate-name">
          <span className="opening-bookplate-ink">{openingNameForText(name)}</span>
          <i className="opening-bookplate-nib" aria-hidden="true" />
        </span>
        {after && <span className="opening-bookplate-after">{after}</span>}
      </span>
    </>
  )
}

type SheetProps = { spread: OpeningSpreadView; live?: boolean; camera?: string; className?: string; style?: CSSProperties }

function Sheet({ spread, live = false, camera, className = '', style }: SheetProps) {
  const art = useContext(BookArtContext)
  const focus = `${(spread.focusX * 100).toFixed(1)}% ${(spread.focusY * 100).toFixed(1)}%`
  return (
    <div
      className={`opening-sheet${spread.url ? '' : ' is-paper'}${spread.painterly ? ' is-painterly' : ''}${className ? ` ${className}` : ''}`}
      data-opening-sheet={live ? spread.index : undefined}
      style={style}
    >
      <img className="opening-sheet-paper" src={siteUrl(art.open)} alt="" draggable={false} />
      {spread.url && (
        <div className="opening-art-frame">
          <div className="opening-art-camera" data-opening-camera={live ? spread.index : undefined} style={{ ...cameraBox(spread), transform: camera }}>
            <img className="opening-art" src={spread.url} alt="" draggable={false} style={{ objectPosition: focus }} />
          </div>
          {/* 刷った感じ（紙の目・とじ目の影）は絵の上だけ。絵のまわりの紙は本の紙そのままにして、見開きの外の紙と色をそろえる */}
          <div className="opening-sheet-print" />
        </div>
      )}
    </div>
  )
}

// 何も刷っていない紙（ひらいた本の紙そのもの）。ぱらぱらとめくれる紙に使う
function Paper({ style }: { style: CSSProperties }) {
  const art = usePaintedArt()
  return (
    <div className="opening-sheet is-blank" style={style}>
      <img className="opening-sheet-paper" src={art.open} alt="" draggable={false} decoding="sync" />
    </div>
  )
}

// めくる紙を何倍の大きさで並べておくか。Chrome 系のブラウザ（Android の Chrome、PC の Chrome・Edge など）は、
// 立体に回している層を画面のきめに関係なく等倍の細かさで描くので、きめの細かい画面（2〜3 倍）では、めくりはじめた瞬間に絵がぼやけ、
// めくりおえると急にくっきり戻る。画面のきめと同じ倍率で大きく並べてから縮めると、回しているあいだも止まっているときと同じ細かさで描ける（3 倍まで）。
// Safari（iPhone のブラウザはすべて）は、もとから画面のきめで描くので 1 のまま（大きく並べても細かさは変わらず、描く手間だけ増える）
function chromeLike(): boolean {
  return typeof navigator !== 'undefined' && /Chrome\//.test(navigator.userAgent)
}
function leafSupersample(): number {
  if (typeof window === 'undefined' || !chromeLike()) return 1
  return Math.min(3, Math.max(1, Math.round(window.devicePixelRatio || 1)))
}

// めくる紙の絵が描けるまで待つ上限（ミリ秒）。これを過ぎたら、描けていなくても次の見開きの右半分を出す
const FLIP_READY_TIMEOUT_MS = 450

// ページをめくる：下には「今の見開きの左半分」と「次の見開きの右半分」、その上で右半分の紙が左へめくれる。
// 半分ずつの絵は、見開きと同じ大きさの絵を半分の窓からのぞかせて作るので、めくる前後とぴったり重なる。
// めくる紙（ここで新しく置く絵）が描けるまで（ready になるまで）は、次の見開きの右半分を隠し、下の本物の見開きを見せたままにする
// （スマホなどで、めくる紙の絵が一瞬遅れて描かれると、その下の次のページの絵が先に透けて見えてしまうため）
function PageFlip({ from, ready, onReady }: { from: number; ready: boolean; onReady: (from: number) => void }) {
  const rootRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    let cancelled = false
    let frame = 0
    // 絵のデコードが済んだら、一度画面に描かせてから（2 フレーム待って）知らせる
    const done = () => {
      if (cancelled) return
      window.clearTimeout(timer)
      window.cancelAnimationFrame(frame)
      frame = window.requestAnimationFrame(() => {
        frame = window.requestAnimationFrame(() => {
          if (!cancelled) onReady(from)
        })
      })
    }
    const timer = window.setTimeout(done, FLIP_READY_TIMEOUT_MS)
    const images = Array.from(root.querySelectorAll('img'))
    Promise.all(images.map((image) => (typeof image.decode === 'function' ? image.decode().catch(() => undefined) : undefined))).then(done)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      window.cancelAnimationFrame(frame)
    }
  }, [from, onReady])
  const current = OPENING_SPREADS[from]
  const next = OPENING_SPREADS[from + 1]
  if (!current || !next) return null
  const end = stillCameraTransform(cameraAt(current, 1, false))
  const start = stillCameraTransform(cameraAt(next, 0, false))
  const ss = leafSupersample()
  return (
    <div className={`opening-flip${ready ? '' : ' is-preparing'}`} ref={rootRef}>
      <div className="opening-flip-half is-left"><Sheet spread={current} camera={end} /></div>
      <div className="opening-flip-half is-right"><Sheet spread={next} camera={start} /></div>
      <div className="opening-flip-cast is-right"><i data-opening-cast="right" /></div>
      <div className="opening-flip-cast is-left"><i data-opening-cast="left" /></div>
      <div className="opening-leaf" data-opening-leaf="" data-ss={ss} style={{ '--opening-leaf-ss': ss } as CSSProperties}>
        <div className="opening-leaf-face is-front">
          <Sheet spread={current} camera={end} />
          <i className="opening-leaf-shade" data-opening-shade="front" />
        </div>
        <div className="opening-leaf-face is-back">
          <Sheet spread={next} camera={start} />
          <i className="opening-leaf-shade" data-opening-shade="back" />
        </div>
      </div>
    </div>
  )
}

// 降りてくる本のまわりの光。ページが明るくなったとき（本の時刻 OPENING_CLOCK_START）に置き、at の時刻にきらめかせる
function FallSparkles() {
  return (
    <div className="opening-fall-sparkles" aria-hidden="true">
      {FALL_SPARKLES.map((spark, index) => (
        <i
          key={index}
          style={{
            '--x': spark.x,
            '--y': spark.y,
            '--dx': spark.dx,
            '--dy': spark.dy,
            '--s': `${spark.size}px`,
            animationDelay: `${(spark.at - OPENING_CLOCK_START).toFixed(3)}s`,
            animationDuration: `${spark.duration.toFixed(2)}s`,
          } as CSSProperties}
        />
      ))}
    </div>
  )
}

// テロップのいちばん長い行の字数（[[ ]] と、折り返してよい所の印 U+200B は数えない）。細い画面で、長い行を少しだけ小さくするのに使う
function captionLongestLine(text: string): number {
  return Math.max(...text.replace(/\[\[|\]\]|\u200b/g, '').split('\n').map((line) => Array.from(line).length))
}

// テロップの [[…]] は、色をつけて目立たせる
function captionNodes(text: string): ReactNode {
  const parts = text.split(/\[\[(.+?)\]\]/)
  if (parts.length === 1) return text
  return parts.map((part, index) => (index % 2 ? <span key={index} className="opening-caption-mark">{part}</span> : part))
}

function IntroMotes({ t0 }: { t0: number }) {
  return (
    <div className="opening-intro-motes">
      {INTRO_MOTES.map((mote, index) => (
        <i
          key={index}
          style={{
            '--x': mote.x,
            '--y': mote.y,
            '--rise': mote.rise,
            width: mote.size,
            height: mote.size,
            animationDelay: `${(mote.at - t0).toFixed(3)}s`,
          } as CSSProperties}
        />
      ))}
    </div>
  )
}

// 表紙がひらいたあと、ページがぱらぱらとめくれる。紙は内側と外側に折れていて、外側は遅れてついてくる。
// 最後の一枚の裏だけが、最初の見開きの左ページ（めくりおえると、その下のひらいた本と重なる）。
// blank：どの紙にも何も刷らない（学びのページを開く演出。めくりおえると、何も刷っていないひらいた本と重なる）
function Riffle({ blank = false }: { blank?: boolean }) {
  const first = blank ? undefined : OPENING_SPREADS[0]
  const firstCamera = first ? stillCameraTransform(cameraAt(first, 0, false)) : undefined
  // 面：紙（または最初の見開き）と、その紙の形だけにかかるかげ（かげは不透明度だけを動かす）
  const face = (place: { paper: CSSProperties; shade: CSSProperties }, spread?: OpeningSpreadView) => (
    <>
      {spread ? <Sheet spread={spread} camera={firstCamera} style={place.paper} /> : <Paper style={place.paper} />}
      <i className="opening-riffle-shade" style={place.shade} />
    </>
  )
  return (
    <div className="opening-riffle">
      {/* 下のページに落ちる影（めくれる紙より下に重ねる） */}
      <div className="opening-riffle-cast is-right">
        {RIFFLE_STARTS.map((_, index) => <i key={index} data-opening-riffle-cast={index} />)}
      </div>
      <div className="opening-riffle-cast is-left">
        {RIFFLE_STARTS.map((_, index) => <i key={index} data-opening-riffle-cast={index} />)}
      </div>
      {RIFFLE_STARTS.map((_, index) => {
        const last = index === RIFFLE_LAST ? first : undefined
        // 絵の描いてある最後の一枚だけ、めくっているあいだも絵がぼやけないように大きく並べる（白い紙はそのまま）
        const ss = last ? leafSupersample() : 1
        return (
          <div
            key={index}
            className="opening-riffle-leaf"
            data-opening-riffle={index}
            data-ss={ss}
            style={ss === 1 ? undefined : ({ '--opening-leaf-ss': ss } as CSSProperties)}
          >
            <div className="opening-riffle-face is-inner is-front">{face(RIFFLE_FACES.innerFront)}</div>
            <div className="opening-riffle-face is-inner is-back">{face(RIFFLE_FACES.innerBack, last)}</div>
            <div className="opening-riffle-outer">
              <div className="opening-riffle-face is-front">{face(RIFFLE_FACES.outerFront)}</div>
              <div className="opening-riffle-face is-back">{face(RIFFLE_FACES.outerBack, last)}</div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

// 紋章のひらめき（明るさと大きさは writeFrame が書く）
function Flare({ style }: { style?: CSSProperties }) {
  return <span className="opening-cover-flare" style={style}><i className="is-glow" /><i className="is-ring" /><i className="is-star" /></span>
}

// 表紙の金の飾りのきらめき（2.2 秒で一回）：0〜60% は消えていて、78% でいちばん明るく大きく（45° 回る）、100% でまた消える
const GLINT_PERIOD = 2.2
function writeGlint(el: HTMLElement, seconds: number) {
  const p = seconds < 0 ? 0 : (seconds % GLINT_PERIOD) / GLINT_PERIOD
  const k = p < 0.6 ? 0 : p < 0.78 ? easeInOut((p - 0.6) / 0.18) : 1 - easeInOut((p - 0.78) / 0.22)
  put(el, 'opacity', k.toFixed(3))
  put(el, 'transform', `translate(-50%, -50%) scale(${(0.2 + 0.8 * k).toFixed(3)}) rotate(${(45 * k).toFixed(1)}deg)`)
}

// 表紙（背・回る板）と、閉じた本の影・すきまからもれる光・金の飾りのきらめき。
// 板の裏は、ひらくときは表紙の裏の見返し。carry を渡すと、見返しのかわりにそれを運ぶ（歓迎で閉じるとき：最後の見開きの左ページ）
function CoverBox({ reduced, carry }: { reduced: boolean; carry?: ReactNode }) {
  const art = usePaintedArt()
  const glintsRef = useRef<HTMLSpanElement>(null)
  // きらめきは CSS のアニメーションにせず、ここで毎フレーム書く。Safari では、テロップでタップを待って絵が止まっているあいだ、
  // 表紙の中の CSS のきらめきが光ったまま固まって見えることがあったため（ほかの光と同じく、時刻から明るさを計算して書く）。
  // 表紙が隠れているとき・きらめきの入れもの（--opening-glints）が 0 のときは書かない
  useEffect(() => {
    const box = glintsRef.current
    const cover = box?.parentElement
    if (!box || !cover) return
    const items = Array.from(box.children) as HTMLElement[]
    const born = performance.now()
    let frame = 0
    const tick = () => {
      frame = window.requestAnimationFrame(tick)
      if (cover.style.display === 'none' || !(Number(cover.style.getPropertyValue('--opening-glints')) > 0)) return
      const seconds = (performance.now() - born) / 1000
      items.forEach((el, index) => writeGlint(el, seconds - (art.glints[index]?.delay ?? 0)))
    }
    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [art, reduced])
  return (
    <div className="opening-coverbox">
      <span className="opening-cover-ground"><span><i /></span></span>
      {!reduced && <span className="opening-cover-shadow"><span><i /></span></span>}
      {!reduced && <span className="opening-cover-seam"><span><span><i /></span></span></span>}
      {!reduced && <span className="opening-cover-leak"><i /></span>}
      <div className="opening-cover-spine">
        <img src={art.cover} alt="" draggable={false} decoding="sync" />
        <i className="opening-cover-spine-shade" />
      </div>
      <div className="opening-cover-hinge">
        <div className="opening-cover-front">
          <img src={art.cover} alt="" draggable={false} decoding="sync" />
          <i className="opening-cover-shade" />
          <span className="opening-cover-shine"><i /></span>
          {!reduced && <Flare style={{ left: `${art.emblem.x}%`, top: `${art.emblem.y}%` }} />}
        </div>
        <div className="opening-cover-back">
          <div className="opening-cover-back-book">
            <div className="opening-cover-back-clip">
              <img className="opening-cover-back-paper" src={art.open} alt="" draggable={false} decoding="sync" />
              {carry === undefined ? <img className="opening-cover-inside" src={art.inside} alt="" draggable={false} decoding="sync" /> : carry}
              <i className="opening-cover-inside-light" />
              <i className="opening-cover-inside-shade" />
            </div>
          </div>
        </div>
        {!reduced && <><i className="opening-cover-edge" /><i className="opening-cover-edge is-corner" /></>}
      </div>
      {!reduced && (
        <span ref={glintsRef} className="opening-cover-glints">
          {art.glints.map((glint, index) => (
            <i key={index} style={{ '--x': `${glint.x}%`, '--y': `${glint.y}%`, '--s': `${glint.size}px` } as CSSProperties} />
          ))}
        </span>
      )}
    </div>
  )
}

// 表紙がひらくときの光の粒。置いた時刻（t0）から数えて、それぞれの at にきらめかせる
function OpenSparks({ t0, sparks = OPEN_SPARKS }: { t0: number; sparks?: OpenSpark[] }) {
  // 紋章からはじける粒は、本の絵の紋章の位置へ（物語の本の紋章からのずれを、本の箱の % にして足す）
  const { emblem } = useContext(BookArtContext)
  const shiftX = (COVER_IMAGE_WIDTH * (emblem.x - OPENING_BOOK_ART.emblem.x)) / 100
  const shiftY = (COVER_IMAGE_HEIGHT * (emblem.y - OPENING_BOOK_ART.emblem.y)) / 100
  return (
    <div className="opening-open-sparks" aria-hidden="true">
      {sparks.map((spark, index) => (
        <i
          key={index}
          className={`is-${spark.kind}${spark.pale ? ' is-pale' : ''}`}
          style={{
            '--x': `${(spark.emblem ? spark.x + shiftX : spark.x).toFixed(2)}%`,
            '--y': `${(spark.emblem ? spark.y + shiftY : spark.y).toFixed(2)}%`,
            '--dx': `${spark.dx.toFixed(2)}cqw`,
            '--dy': `${spark.dy.toFixed(2)}cqw`,
            '--s': `${spark.size}px`,
            animationDelay: `${(spark.at - t0).toFixed(3)}s`,
            animationDuration: `${spark.duration.toFixed(2)}s`,
          } as CSSProperties}
        />
      ))}
    </div>
  )
}

// 立体の本がひらくとき、その手前で光るもの：紋章のひらめき・光の粒・とじ目のひらめき（ひらめきの場所は、opening-solid-stage.ts の moveFlashes が書く）
function FrontLights({ view, sparks }: { view: BookView; sparks?: OpenSpark[] | null }) {
  return (
    <>
      {view.cover && <Flare />}
      {view.sparks !== null && sparks && <OpenSparks t0={view.sparks} sparks={sparks} />}
      {view.burst !== null && <i className="opening-flash" />}
    </>
  )
}

function Circulation({ illustration, delay, reduced }: { illustration: string; delay: string; reduced: boolean }) {
  const center = CIRCULATION_CENTERS[illustration] ?? CIRCULATION_DEFAULT
  // 三本の弧（120度ごと、それぞれ約 96 度）と、その先の矢じり
  const arcs = [0, 120, 240].map((start) => {
    const from = ((start - 90 + 10) * Math.PI) / 180
    const to = ((start - 90 + 106) * Math.PI) / 180
    const r = 41
    const p = (angle: number, radius = r) => `${(50 + radius * Math.cos(angle)).toFixed(2)} ${(50 + radius * Math.sin(angle)).toFixed(2)}`
    const tip = to + 0.11
    return {
      d: `M ${p(from)} A ${r} ${r} 0 0 1 ${p(to)}`,
      head: `M ${p(to - 0.02, r - 4.6)} L ${p(tip)} L ${p(to - 0.02, r + 4.6)}`,
    }
  })
  return (
    <div
      className="opening-ov-circulation"
      style={{ '--x': `${center.x}%`, '--y': `${center.y}%`, '--size': `${center.size}cqw`, '--opening-delay': delay } as CSSProperties}
    >
      <svg className="opening-ov-ring" viewBox="0 0 100 100" aria-hidden="true">
        <circle className="opening-ov-ring-track" cx="50" cy="50" r="41" />
        {arcs.map((arc, index) => (
          <g key={index} className={`opening-ov-arrow is-${index}`}>
            <path className="opening-ov-arc" d={arc.d} pathLength={1} />
            <path className="opening-ov-head" d={arc.head} />
          </g>
        ))}
      </svg>
      {!reduced && (
        <div className="opening-ov-travel">
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <span key={index} className="opening-ov-token-arm" style={{ '--a': `${index * 60 + 30}deg` } as CSSProperties}>
              <i className={`opening-ov-token ${index % 2 ? 'is-leaf' : 'is-coin'}`} />
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

function Overlay({ state, reduced }: { state: OverlayState; reduced: boolean }) {
  const spread = OPENING_SPREADS[state.spread]
  const times = OVERLAY_SCHEDULES[state.spread]
  if (!spread || !times) return null
  // 途中から始めたとき（?openingAt やタブの切りかえ）は、出るはずだった時刻から進んだ位置で動かす
  const delay = (k: number) => `${Math.min(0, (times[k] ?? state.t0) - state.t0).toFixed(3)}s`
  const items = Array.from({ length: Math.min(state.count, times.length) }, (_, k) => k)
  const className = `opening-overlay is-${spread.overlay}${state.out ? ' is-out' : ''}${state.glow ? ' is-glowing' : ''}`

  switch (spread.overlay) {
    case 'glow':
      return (
        <div className={className}>
          <div className="opening-ov-glow" style={{ '--opening-delay': delay(0) } as CSSProperties}>
            {!reduced && GLOW_MOTES.map((style, index) => <i key={index} style={style} />)}
          </div>
        </div>
      )
    case 'learning-pages':
      return (
        <div className={className}>
          {items.map((k) => {
            const place = LEARNING_PAGE_PLACES[k]
            return (
              <div
                key={k}
                className="opening-ov-page"
                style={{
                  '--x': `${place.x}%`,
                  '--y': `${place.y}%`,
                  '--r': `${place.r}deg`,
                  '--from-x': `${place.fromX.toFixed(2)}cqw`,
                  '--from-y': `${place.fromY.toFixed(2)}cqw`,
                  '--opening-delay': delay(k),
                  zIndex: k === 1 ? 1 : undefined,
                } as CSSProperties}
              >
                <div className="opening-ov-drift" style={{ animationDelay: `${(k * -1.3).toFixed(1)}s` }}>
                  {/* 光らせるとき（is-glowing）だけ見える：紙のうしろの光の輪と、まわりのきらめき */}
                  <i className="opening-ov-page-halo" style={{ animationDelay: `${(k * 0.35).toFixed(2)}s` }} />
                  <img src={siteUrl(OPENING_LEARNING_PAGES[k])} alt="" draggable={false} />
                  {!reduced && PAGE_TWINKLES.map((twinkle, index) => (
                    <i
                      key={index}
                      className="opening-ov-page-twinkle"
                      style={{ '--tx': `${twinkle.x}%`, '--ty': `${twinkle.y}%`, '--ts': twinkle.size, animationDelay: `${(twinkle.at + k * 0.3).toFixed(2)}s` } as CSSProperties}
                    />
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )
    case 'four-assets':
      return (
        <div className={className}>
          {items.map((k) => {
            const place = FOUR_ASSET_PLACES[k]
            const asset = OPENING_FOUR_ASSETS[k]
            const label = spread.overlayLabels?.[k]
            return (
              <div
                key={k}
                className="opening-ov-asset"
                style={{ '--x': `${place.x}%`, '--y': `${place.y}%`, '--wash': asset.wash, '--opening-delay': delay(k) } as CSSProperties}
              >
                <div className="opening-ov-asset-art">
                  <i className="opening-ov-wash" />
                  <div className="opening-ov-drift" style={{ animationDelay: `${(k * -0.9).toFixed(1)}s` }}>
                    <img src={siteUrl(asset.src)} alt="" draggable={false} />
                  </div>
                </div>
                {label && <span className="opening-ov-label">{label}</span>}
              </div>
            )
          })}
        </div>
      )
    case 'echo-forms':
      return (
        <div className={className}>
          {items.map((k) => {
            const place = ECHO_FORM_PLACES[k]
            return (
              <div key={k} className="opening-ov-form" style={{ '--x': `${place.x}%`, '--y': `${place.y}%`, '--opening-delay': delay(k) } as CSSProperties}>
                <i className="opening-ov-form-ring" />
                <div className="opening-ov-drift" style={{ animationDelay: `${(k * -1.1).toFixed(1)}s` }}>
                  <img src={siteUrl(OPENING_ECHO_FORMS[k])} alt="" draggable={false} />
                </div>
              </div>
            )
          })}
        </div>
      )
    case 'community':
      return (
        <div className={className}>
          {items.map((k) => {
            const place = COMMUNITY_PLACES[k]
            return (
              <div
                key={k}
                className={`opening-ov-member is-${place.side}`}
                style={{ '--x': `${place.x}%`, '--y': `${place.y}%`, '--opening-delay': delay(k) } as CSSProperties}
              >
                <div className="opening-ov-drift" style={{ animationDelay: `${(k * -0.8).toFixed(1)}s` }}>
                  <img className="opening-ov-avatar" src={siteUrl(OPENING_COMMUNITY_AVATARS[k])} alt="" draggable={false} />
                  <span className="opening-ov-bubble"><i /><i /><i /></span>
                </div>
              </div>
            )
          })}
        </div>
      )
    case 'circulation':
      return (
        <div className={className}>
          <Circulation illustration={spread.illustration} delay={delay(0)} reduced={reduced} />
        </div>
      )
    default:
      return null
  }
}

// 立体の本のページに刷る絵：見開き index を、カメラが progress（0〜1）まで動いたときの見え方で（opening-solid-print.ts）
const printedBook = (root: HTMLElement, index: number, progress: number) => {
  const spread = OPENING_SPREADS[index]
  const wide = root.querySelector('.opening-book-wrap')?.getBoundingClientRect().width ?? 746
  return printedSpread(spread, cameraAt(spread, progress, false), wide)
}

/* ---------- 本体 ---------- */

export default function OpeningStorybook({ revealed, preview, initialName, error, onConfirmName, onFinished, onSoundChange }: OpeningStorybookProps) {
  // 最初の物語はスキップできない。途中から始める ?openingAt は、確認用（開発中とプレビュー）だけ
  const [startOffset] = useState(() => (import.meta.env.DEV || preview ? readOpeningAt() : 0))
  // ふつうに始めるとき（?openingAt なし）だけ、曲を待ちながら本が降りてくるところから始める
  const fromTop = startOffset === 0
  const [reduced] = useState(() => document.documentElement.classList.contains('motion-reduced'))
  const [stage, setStage] = useState<Stage>('loading')
  const [view, setView] = useState<View>(() => deriveView(fromTop ? OPENING_CLOCK_START : startOffset, reduced, null))
  const [audio, setAudio] = useState<OpeningAudioSnapshot>(() => ({ status: 'idle', muted: !readOpeningSoundOn() }))
  // テロップを見せたままタップを待っているか・これまでに進めた回数（最初だけ「タップで次へ」と書く）
  const [waiting, setWaiting] = useState(false)
  const [taps, setTaps] = useState(0)
  const [glowing, setGlowing] = useState(false)
  // 立体の学びの書が見えているか（はじめ・おわり）。見えているあいだ、絵の本の表紙とめくれる紙は置かない
  const [solid, setSolid] = useState(() => !reduced && fromTop && openingBook() !== null)
  const [solidClose, setSolidClose] = useState(false)
  const [value, setValue] = useState(initialName === 'あなた' ? '' : initialName)
  const [inputError, setInputError] = useState('')
  const [confirmedName, setConfirmedName] = useState('')
  // この確認で「はじめる」を押して、保存できなかったとき（前の失敗の知らせを、次の名前の確認に持ちこさない）
  const [saveFailed, setSaveFailed] = useState(false)

  const rootRef = useRef<HTMLDivElement>(null)
  const layerRef = useRef<HTMLDivElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const yesRef = useRef<HTMLButtonElement>(null)
  const sessionRef = useRef<OpeningAudioSession | null>(null)
  const [flipReady, setFlipReady] = useState(-1)
  const elsRef = useRef<FrameEls | null>(null)
  // 歓迎が始まった時刻（performance.now()）。本を閉じる動きの時計
  const welcomeStartRef = useRef(0)
  const viewRef = useRef(view)
  const stageRef = useRef(stage)
  const lastTimeRef = useRef(startOffset > 0 ? startOffset : OPENING_CLOCK_START)
  const clockRef = useRef<StoryClock>(createStoryClock(startOffset))
  const waitingRef = useRef(false)
  const lastTapRef = useRef(0)
  const boostRef = useRef(0)
  const revealedAtRef = useRef(0)
  const phaseRef = useRef('loading')
  const finishedRef = useRef(onFinished)
  // 効果音：始めた時刻（これより前のきっかけは鳴らさない）・鳴らしたきっかけ・鳴らした記録（開発中の確認用）
  const soundFromRef = useRef(Number.POSITIVE_INFINITY)
  const soundDoneRef = useRef(new Set<number>())
  const firedRef = useRef<FiredEffect[]>([])
  // 立体の学びの書の動き。はじめ（「動きを減らす」と ?openingAt では、絵の本だけ）と、おわり（「動きを減らす」では、絵の本だけ）
  const solidRef = useRef<OpeningSolid | null>(null)
  const closingRef = useRef<ClosingSolid | null>(null)

  useEffect(() => {
    finishedRef.current = onFinished
  })

  // 音：1回のオープニングごとに作り、閉じるときに止める（StrictMode で2回走っても二重に鳴らない）
  useEffect(() => {
    const session = createOpeningAudioSession(setAudio)
    sessionRef.current = session
    return () => {
      session.dispose()
      if (sessionRef.current === session) sessionRef.current = null
    }
  }, [])

  // 描きなおしたあと：動く要素をつかみなおし、いまの時刻の姿を描いてから画面に出す
  useLayoutEffect(() => {
    stageRef.current = stage
    viewRef.current = view
    phaseRef.current = phaseOf(stage, view)
    const root = rootRef.current
    if (!root) return
    const els = collectFrameEls(root)
    elsRef.current = els
    const t = stage === 'movie' ? lastTimeRef.current : stage === 'loading' ? OPENING_CLOCK_START : Math.max(OPENING_BOOKPLATE_AT, lastTimeRef.current)
    const boost = stage === 'loading' ? 0 : boostRef.current
    writeFrame(els, t, reduced, boost, stage === 'movie' ? view.flip : -1)
    // 歓迎：ひらいた本の絵で上書きしたままにせず、閉じていく途中（閉じた本）を書きなおす
    if (stage === 'welcome' || stage === 'leaving') writeClose(els, (performance.now() - welcomeStartRef.current) / 1000, reduced, closingRef.current?.covers() ?? false)
  }, [stage, view, reduced, solid, solidClose])

  // 暗転があけたら始める。曲（とセリフの声）がまだ読めていなければ、閉じた本のまま最大 6 秒待つ（?openingAt では待たない）
  useEffect(() => {
    if (!revealed) return
    const session = sessionRef.current
    if (!session) return
    let cancelled = false
    revealedAtRef.current = performance.now()
    const track = startOffset >= OPENING_BOOKPLATE_AT - 0.5 ? 'loop' : 'movie'
    const wait = fromTop ? HOLD_MAX_MS : 0
    // ムービーから始めるときは、セリフの声も最初のテロップに間に合うよう、同じ最長の時間まで一緒に待つ
    const settled = track === 'movie'
      ? Promise.all([whenOpeningAudioSettled('movie', wait), whenOpeningAudioSettled('voice', wait)])
      : whenOpeningAudioSettled(track, wait)
    void settled.then(() => {
      if (cancelled || session.isStarted()) return
      // ふつうは本が降りはじめる前（OPENING_CLOCK_START）から時計を進める。曲も同じ物語の時刻から鳴らす
      // （曲のファイルは物語の −3.0 秒から始まる。opening-audio.ts の MOVIE_LEAD）
      const begin = fromTop ? waitingClock(0, (performance.now() - revealedAtRef.current) / 1000) : { t: startOffset, boost: 0 }
      boostRef.current = begin.boost
      lastTimeRef.current = begin.t
      clockRef.current = createStoryClock(begin.t)
      soundFromRef.current = begin.t
      soundDoneRef.current.clear()
      session.start(begin.t)
      if (startOffset >= OPENING_BOOKPLATE_AT) {
        const final = deriveView(OPENING_BOOKPLATE_AT, reduced, null)
        viewRef.current = final
        stageRef.current = 'name'
        setView(final)
        setStage('name')
      } else {
        stageRef.current = 'movie'
        setStage('movie')
      }
    })
    return () => { cancelled = true }
  }, [revealed, startOffset, fromTop, reduced])

  // ただひとつの requestAnimationFrame：時計を読み、切りかわる値が変わったときだけ state を更新する
  const running = revealed && (stage === 'loading' || stage === 'movie')
  useEffect(() => {
    if (!running) return
    let frame = 0
    const cues = soundCues(reduced)
    const tick = () => {
      frame = window.requestAnimationFrame(tick)
      const root = rootRef.current
      const session = sessionRef.current
      if (!root || !session) return
      const els = elsRef.current ?? collectFrameEls(root)
      elsRef.current = els
      if (!session.isStarted()) {
        // 曲を待つあいだ：閉じた本が光の輪とともにあらわれる
        const wait = fromTop ? waitingClock(0, (performance.now() - revealedAtRef.current) / 1000) : { t: startOffset, boost: 0 }
        lastTimeRef.current = wait.t
        solidRef.current?.frame({ now: performance.now(), t: wait.t, tb: wait.t + wait.boost, line: -1, waiting: false, ready: false })
        writeFrame(elsRef.current, wait.t, reduced, wait.boost, -1)
        return
      }
      if (stageRef.current !== 'movie') return
      // このフレームで絵本の時計が進む速さ（早送り中は TAP_FAST 倍）
      const rate = clockRef.current.passing ? TAP_FAST : 1
      const step = stepStoryClock(clockRef.current, performance.now(), solidRef.current?.gate)
      const t = step.t
      lastTimeRef.current = t
      // 表紙がひらく・ページをめくる・学びのページが立ちのぼる・資産があらわれる・学びのページが光る音と、テロップのセリフの声（絵本の時計がきっかけを通ったとき）。
      // 早めに鳴らす秒（lead）も、遅れた秒（t − fireAt）も、ここでは物語の秒なので、早送り中は rate で割って実際の秒にする
      // （1 フレームほどの遅れは頭から鳴らし、遅れすぎたものは playEffect が鳴らさない。学びのページの 2・3 枚目は早送りで通ることがある）
      const lead = session.effectLead()
      // 立体の本が正面を向くのを待っているあいだは、着く時刻が先に分かっているので、封がとける音だけは、時計が止まっていても早めに鳴らせる
      const { held } = clockRef.current
      cues.forEach((cue, index) => {
        if (cue.at <= soundFromRef.current || soundDoneRef.current.has(index)) return
        const soon = held !== undefined && cue.at === OPEN_UNLOCK
        const at = soon ? t + held : t
        const fireAt = soon ? cue.at - lead * rate : cueFireAt(cue, lead * rate)
        if (at < fireAt) return
        soundDoneRef.current.add(index)
        if ('line' in cue) {
          const heard = session.playLine(cue.line, (at - fireAt) / rate) && !session.snapshot().muted
          solidRef.current?.voice(cue.line, heard ? performance.now() + lead * 1000 : null)
        } else session.playEffect(cue.effect, (at - fireAt) / rate)
        if (import.meta.env.DEV) {
          firedRef.current.push('line' in cue
            ? { line: cue.line, at: cue.at, fireAt, t, lead, rate }
            : { effect: cue.effect, at: cue.at, fireAt, t, lead, rate })
        }
      })
      // 「次へ」は、止まり場所に来て、そのテロップのセリフの声を読みおえてから出す
      const ready = step.waiting && !session.lineBusy()
      if (ready !== waitingRef.current) {
        waitingRef.current = ready
        setWaiting(ready)
      }
      const next = deriveView(t, reduced, viewRef.current)
      if (!sameView(next, viewRef.current)) {
        viewRef.current = next
        setView(next)
      }
      const line = clockRef.current.next
      solidRef.current?.frame({ now: performance.now(), t, tb: t + boostRef.current, line: t >= (OPENING_CAPTIONS[line]?.start ?? t) ? line : line - 1, waiting: step.waiting, ready })
      closingRef.current?.hold(!step.waiting)
      // 立体の本を途中でやめたときは、絵の本の表紙がいま置かれたところなので、つかみなおしたものに書く
      writeFrame(elsRef.current, t, reduced, boostRef.current, viewRef.current.flip)
      if (t >= OPENING_BOOKPLATE_AT) {
        // 読みおえた：曲がまだムービーの曲なら、名前のループ曲へ受け渡す（もう渡っていれば、そのまま）
        session.skipToName()
        stageRef.current = 'name'
        waitingRef.current = false
        setWaiting(false)
        setStage('name')
        closingRef.current?.hold(false)
      }
    }
    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [running, reduced, startOffset, fromTop])

  // 次へ：テロップを見せて止まっているときは先へ進め、止まる前なら止まる時刻まで早送りして、そのまま進める。
  // ページをめくっているあいだなど、テロップが出たばかり（0.5 秒まで）のタップは受けない。
  // セリフの声を読んでいるあいだも受けない（読みおえてから進む。音を消しているときは待たない）
  const advance = useCallback(() => {
    const session = sessionRef.current
    if (stageRef.current !== 'movie' || !session?.isStarted()) return
    const clock = clockRef.current
    const caption = OPENING_CAPTIONS[clock.next]
    const now = performance.now()
    if (!caption || clock.passing || clock.t < caption.start + OPENING_HOLD_AFTER_START) return
    if (session.lineBusy()) return
    if (now - lastTapRef.current < TAP_DEBOUNCE_MS) return
    lastTapRef.current = now
    if (clock.t >= caption.hold) clock.next += 1
    else clock.passing = true
    waitingRef.current = false
    setWaiting(false)
    setTaps((count) => count + 1)
  }, [])

  // 絵本のタップ：立体の本に触れたときは、本が回るだけ。それ以外のところなら、先へ進む（本は回さない）
  const tap = useCallback((x: number, y: number) => {
    if (!solidRef.current?.tap(x, y)) advance()
  }, [advance])

  // 立体の学びの書：入口の画面で用意した本を受けとって、物語の時計で動かす
  useEffect(() => {
    const root = rootRef.current
    if (!root || reduced || !fromTop) {
      dropOpeningBook()
      return
    }
    const playing = () => {
      const session = sessionRef.current
      return session?.clockSource() === 'audio' && !session.snapshot().muted ? session : null
    }
    const solid = createOpeningSolid(root, {
      clock: () => clockRef.current,
      tapped: tap,
      air: (speed) => sessionRef.current?.air(speed),
      rustle: (kind) => sessionRef.current?.rustle(kind),
      music: () => playing()?.time() ?? null,
      shown: (on) => {
        if (on || stageRef.current !== 'movie') { setSolid(on); return }
        // ひらくとちゅうで描けなくなった：その瞬間の絵の本に、すぐに入れかえる（光の粒は、いまの時刻から）
        flushSync(() => {
          const now = deriveView(lastTimeRef.current, reduced, null)
          viewRef.current = now
          setView(now)
          setSolid(false)
        })
      },
      picture: () => printedBook(root, 0, 0),
    })
    solidRef.current = solid
    return () => {
      solid.stop()
      if (solidRef.current === solid) solidRef.current = null
    }
  }, [reduced, fromTop, tap])

  // 物語のおわりにとじる、立体の学びの書：さいごの見開きまで来たら、もう出てこない絵を手ばなして、用意をはじめる
  const last = OPENING_SPREADS.length - 1
  const nearEnd = !reduced && revealed && stage !== 'loading' && (stage !== 'movie' || (view.main === last && view.flip < 0))
  useEffect(() => {
    const root = rootRef.current
    if (!root || !nearEnd) return
    forgetOpeningSpreads(last)
    const closing = createClosingSolid(root, {
      // とじるとちゅうで描けなくなったら、絵の本に、すぐに入れかえる
      ready: (on) => { if (on) setSolidClose(true); else flushSync(() => setSolidClose(false)) },
      picture: () => printedBook(root, last, 1),
    })
    closingRef.current = closing
    return () => {
      closing.stop()
      if (closingRef.current === closing) closingRef.current = null
    }
  }, [nearEnd, last])

  // 「次へ」のボタンをキーボードで押したときは、次のテロップでボタンがまた出たところへ選択を戻す
  // （押すとボタンが消えて、選択が画面のいちばん上へ飛んでしまうため）
  const cueKeyboardRef = useRef(false)
  const pressCue = useCallback((event: MouseEvent<HTMLButtonElement>) => {
    cueKeyboardRef.current = event.detail === 0
    advance()
  }, [advance])
  const cueRef = useCallback((element: HTMLButtonElement | null) => {
    if (!element || !cueKeyboardRef.current) return
    const active = document.activeElement
    if (!active || active === document.body) element.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (stageRef.current !== 'movie') return
      if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'ArrowRight' && event.key !== 'PageDown') return
      const target = event.target as HTMLElement | null
      if (target?.closest('input, textarea, select')) return
      // ボタン（音・次へ）を選んでいるときの Enter・スペースは、そのボタンのもの。→ と PageDown はいつでも次へ
      if ((event.key === 'Enter' || event.key === ' ') && target?.closest('button, a')) return
      event.preventDefault()
      if (!event.repeat) advance()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [advance])

  // 見ている見開きの次の絵を、先に読みこんでおく
  useEffect(() => {
    preloadOpeningSpread(Math.max(0, view.section))
    preloadOpeningSpread(view.section + 1)
  }, [view.section])

  // 蔵書票が出てすぐ（0.7 秒）は、札へのタップと送信を受けない（絵本を読み進めてきた指・Enter が勢いで当たらないように）
  const [nameArmed, setNameArmed] = useState(false)
  useEffect(() => {
    if (stage !== 'name') return
    setNameArmed(false)
    const id = window.setTimeout(() => setNameArmed(true), NAME_ARM_MS)
    return () => window.clearTimeout(id)
  }, [stage])

  // 蔵書票が出たら入力欄へ（キーボードが勝手に開かないよう、スマートフォンでは札そのものへ）、確認では「はい」へ
  useEffect(() => {
    if (stage === 'name') {
      const finePointer = typeof window.matchMedia === 'function' && window.matchMedia('(hover: hover) and (pointer: fine)').matches
      if (finePointer) inputRef.current?.focus({ preventScroll: true })
      else formRef.current?.focus({ preventScroll: true })
    } else if (stage === 'confirm') {
      yesRef.current?.focus({ preventScroll: true })
    } else if (stage === 'welcome') {
      // 「はじめる」のボタンが消えるので、札へ移す（札の名前＝歓迎の見出しが読み上げられる）
      formRef.current?.focus({ preventScroll: true })
    }
  }, [stage])

  // キーボードが開いても札と入力欄が見えるよう、見えている範囲（visualViewport）に合わせて置く
  const cardOpen = stage === 'name' || stage === 'confirm' || stage === 'welcome' || stage === 'leaving'
  useEffect(() => {
    if (!cardOpen) return
    const layer = layerRef.current
    const root = rootRef.current
    const viewport = window.visualViewport
    if (!layer || !root || !viewport) return
    const update = () => {
      const keyboard = viewport.height < window.innerHeight - 120 ? 'true' : 'false'
      layer.style.setProperty('--opening-vv-top', `${viewport.offsetTop.toFixed(1)}px`)
      layer.style.setProperty('--opening-vv-height', `${viewport.height.toFixed(1)}px`)
      layer.dataset.keyboard = keyboard
      // 横向きのスマートフォンなどで見える高さがとても低いときは、札を詰めて入力欄と決定ボタンを収める
      layer.dataset.short = keyboard === 'true' && viewport.height < 340 ? 'true' : 'false'
      // キーボードが開いているあいだは、上の帯（音のボタン）を札に重ねない
      root.dataset.keyboard = keyboard
    }
    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
      root.dataset.keyboard = 'false'
    }
  }, [cardOpen])

  // 歓迎：本を閉じる動き。閉じおえて、表紙の上を光が横切りおえたら止める（きらめきは CSS で続く）。
  // 立体の本は、光に覆われて暗転しはじめるまで、静かに息をしている
  useEffect(() => {
    if (stage !== 'welcome' && stage !== 'leaving') return
    const until = reduced ? WELCOME_REDUCED_CLOSE[1] + 0.1 : WELCOME_CLOSE[1] + 1.5
    const left = stage === 'leaving' ? performance.now() : Infinity
    let frame = 0
    const tick = () => {
      const now = performance.now()
      const s = (now - welcomeStartRef.current) / 1000
      closingRef.current?.frame(s)
      const covered = closingRef.current?.covers() ?? false
      if (elsRef.current) writeClose(elsRef.current, s, reduced, covered)
      if (s < until || (covered && now < left + 600)) frame = window.requestAnimationFrame(tick)
    }
    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [stage, reduced])

  // 歓迎：名前を書き、札をしまって本を閉じ、閉じた本にテロップを添えたら光へ。光がひろがったら暗転へ引きつぐ。
  // セリフの声：見出しが出たら「ようこそ。」、テロップが出たら「いよいよ…」。声が聞こえているときは、読みおえるまで暗転しない
  useEffect(() => {
    if (stage !== 'welcome') return
    const timers: number[] = []
    const startedAt = performance.now()
    let finishTimer = 0
    // テロップの声を鳴らしたとき：読みおえて少したつ時刻（歓迎が始まってからのミリ秒）
    let lineDoneMs = 0
    const finish = () => {
      // 音を消したまま鳴らしていた声を、途中で音を出して聞いているときは、読みおえるまで待つ
      if (lineDoneMs && sessionRef.current?.snapshot().muted === false && performance.now() < startedAt + lineDoneMs) {
        finishAt(lineDoneMs)
        return
      }
      stageRef.current = 'leaving'
      setStage('leaving')
      // 「動きを減らす」では 0.4 秒で移るので、音もそれまでに消しきる
      sessionRef.current?.fadeOutAll(reduced ? 0.3 : 1.2)
      finishedRef.current()
    }
    // 歓迎が始まってから ms ミリ秒のときに、暗転へ移る（あとから延ばすときは、前の予約を取り消す）
    const finishAt = (ms: number) => {
      window.clearTimeout(finishTimer)
      finishTimer = window.setTimeout(finish, Math.max(0, startedAt + ms - performance.now()))
    }
    const baseFinish = reduced ? WELCOME_FINISH_REDUCED_MS : WELCOME_FINISH_MS
    const captionMs = reduced ? WELCOME_CAPTION_REDUCED_MS : WELCOME_CAPTION_MS
    const titleVoice = NAME_PAGE.welcomeTitleVoice
    const captionVoice = NAME_PAGE.welcomeCaptionVoice
    if (isOpeningLine(titleVoice)) {
      timers.push(window.setTimeout(() => { sessionRef.current?.playLine(titleVoice) }, WELCOME_TITLE_VOICE_MS))
    }
    if (isOpeningLine(captionVoice)) {
      timers.push(window.setTimeout(() => {
        const session = sessionRef.current
        if (!session?.playLine(captionVoice)) return
        lineDoneMs = captionMs + openingLineSeconds(captionVoice) * 1000 + WELCOME_AFTER_LINE_MS
        // 音を消しているときは、いつもどおりの時刻に暗転する（あとで音を出したら finish() が待つ）
        if (!session.snapshot().muted) finishAt(Math.max(baseFinish, lineDoneMs))
      }, captionMs))
    }
    if (!reduced) timers.push(window.setTimeout(() => setGlowing(true), WELCOME_GLOW_MS))
    finishAt(baseFinish)
    return () => {
      timers.forEach((id) => window.clearTimeout(id))
      window.clearTimeout(finishTimer)
    }
  }, [stage, reduced])

  // 開発中だけ：画面の確認に使う、時計と状態の窓口
  useEffect(() => {
    if (import.meta.env.DEV) {
      const handle: DebugHandle = {
        // 曲を待つあいだは、本が降りてくる絵を描いている時刻
        time: () => (sessionRef.current?.isStarted() ? clockRef.current.t : lastTimeRef.current),
        get phase() { return phaseRef.current },
        waiting: () => waitingRef.current,
        advance,
        musicTime: () => sessionRef.current?.time() ?? 0,
        audioState: () => openingAudioContextState(),
        activeSources: () => sessionRef.current?.activeSources() ?? 0,
        clockSource: () => sessionRef.current?.clockSource() ?? 'fallback',
        effects: () => firedRef.current.slice(),
      }
      window.__openingDebug = handle
      return () => {
        if (window.__openingDebug === handle) delete window.__openingDebug
      }
    }
  }, [startOffset, advance])

  const soundOn = !audio.muted
  const soundActive = soundOn && audio.status !== 'silent'
  const welcome = stage === 'welcome' || stage === 'leaving'

  const submitName = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (stage !== 'name') return
    // 絵本を Enter・タップで読み進めてきた勢いの一押しで、白紙のまま送らない
    if (!nameArmed) return
    const name = value.trim()
    if (!name) {
      setInputError(NAME_PAGE.emptyError)
      inputRef.current?.focus()
      return
    }
    if (soundOn) playDigitalPop()
    setInputError('')
    setSaveFailed(false)
    setConfirmedName(name)
    setStage('confirm')
  }

  const backToInput = () => {
    if (soundOn) playDigitalPop()
    setSaveFailed(false)
    setStage('name')
  }

  const confirmName = () => {
    if (stage !== 'confirm') return
    if (!onConfirmName(confirmedName)) {
      setSaveFailed(true)
      return
    }
    const session = sessionRef.current
    const playing = session?.snapshot().status === 'playing'
    session?.playWelcome()
    // 歓迎の曲が鳴らせないときだけ、いつもの「決まった」音を鳴らす
    if (!playing) playUiPhrase(soundOn, 'saved')
    welcomeStartRef.current = performance.now()
    setStage('welcome')
  }

  const captionItems = stage === 'movie' ? [view.leaving, view.caption].filter((index) => index >= 0).sort((a, b) => a - b) : []
  // 立体の本がひらくときは、その下に出てくる最初の見開きを、はじめから置いておく
  const sheetIndices = view.main < 0 ? (solid ? [0] : []) : view.flip >= 0 ? [view.main, view.main + 1].filter((index) => index < OPENING_SPREADS.length) : [view.main]
  const flipping = stage === 'movie' && view.flip >= 0
  // めくる紙が描けたか（PageFlip を参照）。描けるまでは今の見開きを見せ、次の見開きは隠す。
  // 描けたら今の見開きを隠し、次の見開きを（めくる紙と半分ずつの絵の下で）先に描いておく（めくりおえたとき、そのまま見えるように）
  const flipShown = flipping && !reduced && flipReady === view.flip
  // 歓迎で本を閉じるときに、表紙といっしょに持ちあげる見開き（最後の見開き）
  const closingSpread = OPENING_SPREADS[OPENING_SPREADS.length - 1]

  return (
    <div
      ref={rootRef}
      className={`opening-storybook is-stage-${stage}${reduced ? ' is-reduced' : ''}${glowing ? ' is-glowing' : ''}${revealed ? ' is-revealed' : ''}`}
      style={ROOT_STYLE}
      onClick={(event) => {
        // 立体の本に触れたときは本が回り、それ以外のどこをタップしても次へ（ボタンや蔵書票の上は除く）。曲を待っているあいだも、降りてきた本は回せる
        if (stage !== 'movie' && stage !== 'loading') return
        if ((event.target as HTMLElement).closest('button, a, input, textarea, select, form')) return
        tap(event.clientX, event.clientY)
      }}
    >
      <div className="opening-backdrop" aria-hidden="true">
        {!reduced && BACKDROP_MOTES.map((style, index) => <i key={index} style={style} />)}
      </div>

      <div className="opening-topbar">
        {preview && <span className="opening-preview-tag">プレビュー</span>}
        <div className="opening-controls">
          <button
            type="button"
            className="opening-pill opening-sound"
            onClick={(event) => {
              sessionRef.current?.toggleSound()
              onSoundChange(!soundActive)
              // マウス・指で押したあとは、ボタンにとどまらない（スペース・Enter を絵本の「次へ」に戻す）
              if (event.detail > 0) event.currentTarget.blur()
            }}
            aria-label={soundActive ? '音を消す' : '音を出す'}
          >
            {soundActive ? <Volume2 size={18} strokeWidth={1.6} aria-hidden="true" /> : <VolumeX size={18} strokeWidth={1.6} aria-hidden="true" />}
          </button>
        </div>
      </div>

      <div className="opening-stage" aria-hidden="true">
        <div className="opening-book-wrap">
          <div className="opening-halo"><i /></div>
          {stage === 'movie' && view.burst !== null && (
            <div className="opening-rays">
              <img src={siteUrl(OPENING_RAYS)} alt="" draggable={false} />
            </div>
          )}
          {revealed && !reduced && fromTop && (stage === 'loading' || stage === 'movie') && view.cover && <FallSparkles />}
          <div className="opening-book">
            <img className="opening-book-open" src={siteUrl(OPENING_BOOK_OPEN)} alt="" draggable={false} decoding="sync" />
            <div className="opening-pages">
              {sheetIndices.map((index) => (
                <Sheet
                  key={index}
                  spread={OPENING_SPREADS[index]}
                  live
                  className={flipping && !reduced && (flipShown ? index === view.main : index !== view.main) ? 'is-under' : ''}
                />
              ))}
              {flipping && !reduced && <PageFlip key={view.flip} from={view.flip} ready={flipShown} onReady={setFlipReady} />}
            </div>
            {stage === 'movie' && view.overlay && <Overlay state={view.overlay} reduced={reduced} />}
            {stage === 'movie' && view.burst !== null && !solid && <span className="opening-page-glow"><i className="is-right" /><i className="is-wide" /></span>}
            {((view.cover && !solid) || (welcome && !solidClose)) && (
              <CoverBox
                reduced={reduced}
                carry={welcome ? (closingSpread ? (
                  <div className="opening-cover-carry">
                    <Sheet spread={closingSpread} camera={stillCameraTransform(cameraAt(closingSpread, 1, reduced))} />
                  </div>
                ) : false) : undefined}
              />
            )}
            {stage === 'movie' && view.cover && !reduced && !solid && <Riffle />}
            {stage === 'movie' && view.introMotes !== null && !solid && <IntroMotes t0={view.introMotes} />}
            {stage === 'movie' && view.sparks !== null && !solid && <OpenSparks t0={view.sparks} />}
            {stage === 'movie' && view.burst !== null && !solid && <i className="opening-flash" />}
          </div>
          {/* 立体の学びの書（中身は opening-solid.ts と opening-solid-close.ts が入れる）と、ひらくときに本の手前で光るもの */}
          <div className="opening-solid" />
          {solid && stage === 'movie' && (view.cover || view.sparks !== null) && (
            <div className="opening-solid-front">
              <FrontLights view={view} sparks={SOLID_SPARKS} />
            </div>
          )}
        </div>
      </div>

      <div className="opening-captions" aria-live="polite">
        {captionItems.map((index) => {
          const caption = OPENING_CAPTIONS[index]
          const out = index !== view.caption
          return (
            <p
              key={caption.key}
              className={`opening-caption ${out ? 'is-out' : 'is-in'}`}
              style={{ '--opening-caption-chars': captionLongestLine(caption.text) } as CSSProperties}
              aria-hidden={out || undefined}
            >
              {captionNodes(caption.text)}
            </p>
          )
        })}
        {welcome && (
          <p key="welcome" className="opening-caption is-in is-welcome" style={{ '--opening-caption-chars': captionLongestLine(NAME_PAGE.welcomeCaption) } as CSSProperties}>
            {captionNodes(NAME_PAGE.welcomeCaption)}
          </p>
        )}
      </div>

      {cardOpen && (
        <div className="opening-bookplate-layer" ref={layerRef}>
          <form
            ref={formRef}
            className={`opening-bookplate is-${stage}${stage === 'name' && !nameArmed ? ' is-arming' : ''}`}
            aria-labelledby="opening-bookplate-title"
            onSubmit={submitName}
            noValidate
            tabIndex={-1}
          >
            <span className="opening-bookplate-frame" aria-hidden="true"><i /><i /><i /><i /></span>
            {welcome && !reduced && (
              <span className="opening-bookplate-sparkles" aria-hidden="true">
                {Array.from({ length: 12 }, (_, index) => <i key={index} />)}
              </span>
            )}
            {preview && <span className="opening-preview-tag is-card">プレビュー</span>}
            <img className="opening-bookplate-icon" src={siteUrl(OPENING_SALON_ICON)} alt="" width="44" height="44" />
            <p className="opening-bookplate-label">{NAME_PAGE.bookplateLabel}</p>
            <h2 id="opening-bookplate-title" className="opening-bookplate-title" key={welcome ? 'welcome' : 'name'}>
              {welcome ? <WelcomeTitle template={NAME_PAGE.welcomeTitleTemplate} name={confirmedName} /> : <Phrases text={NAME_PAGE.title} />}
            </h2>

            {stage === 'name' && (
              <>
                <input
                  ref={inputRef}
                  className="opening-bookplate-input"
                  type="text"
                  value={value}
                  maxLength={SALON_DISPLAY_NAME_MAX_LENGTH}
                  autoComplete="name"
                  enterKeyHint="done"
                  placeholder={NAME_PAGE.placeholder}
                  aria-labelledby="opening-bookplate-title"
                  aria-describedby={inputError ? 'opening-bookplate-error' : undefined}
                  aria-invalid={inputError ? true : undefined}
                  onChange={(event) => {
                    setValue(event.target.value)
                    if (inputError) setInputError('')
                  }}
                  onKeyDown={(event) => {
                    // 変換中の Enter（IME の確定）では送らない
                    if (event.key === 'Enter' && (event.nativeEvent.isComposing || event.keyCode === 229)) event.preventDefault()
                  }}
                />
                {inputError && <p id="opening-bookplate-error" className="opening-bookplate-error" role="alert">{inputError}</p>}
                <button type="submit" className="opening-bookplate-submit">{NAME_PAGE.submitLabel}</button>
              </>
            )}

            {stage === 'confirm' && (
              <>
                <p id="opening-bookplate-confirm" className="opening-bookplate-confirm"><Phrases text={fillOpeningTemplate(NAME_PAGE.confirmTemplate, confirmedName)} /></p>
                {saveFailed && error && <p className="opening-bookplate-error" role="alert">{error}</p>}
                {/* 確かめる問いを、ボタンの説明として読み上げる（フォーカスは「はじめる」に置いたまま） */}
                <div className="opening-bookplate-actions">
                  <button type="button" className="opening-bookplate-secondary" onClick={backToInput} aria-describedby="opening-bookplate-confirm">{NAME_PAGE.confirmNo}</button>
                  <button type="button" ref={yesRef} className="opening-bookplate-submit" onClick={confirmName} aria-describedby="opening-bookplate-confirm">{NAME_PAGE.confirmYes}</button>
                </div>
              </>
            )}

          </form>
        </div>
      )}

      {stage === 'movie' && waiting && (
        <button type="button" className="opening-next" ref={cueRef} onClick={pressCue}>
          <span>{taps === 0 ? 'タップで次へ' : '次へ'}</span>
          <i aria-hidden="true" />
        </button>
      )}

      {/* 触れたところの光（中身は opening-solid.ts が入れる） */}
      <div className="opening-touches" aria-hidden="true" />
      <div className="opening-glow" aria-hidden="true" />
    </div>
  )
}

/* ---------- 学びのページを開くとき ---------- */

// 学びのページ（記憶の回廊のコレクション）を開くときの、学びの書がひらく演出。
// 本は降りてこない：手に取って回せる立体の本（src/archive/BookTurntable.tsx）が正面へ向きなおったら、
// 物語で封がとけるのを待つ姿（LEARNING_HOLD 秒）から始める。物語と同じく紋章がひらめいて封がとけ、表紙が持ちあがってひらき、ページがぱらぱらとめくれる。
// 本は、手に取っていたその立体の本のまま、ここの時計で描く（solid）。ここは、本のうしろの明かりと影・手前の光（別の入れもの .is-lights）を受けもち、
// 立体の本が、ひらいた本の絵（.opening-book-open。見えないほど薄く、先に描いておく）とぴったり重なったら、絵のほうへ渡す。
// 立体のままひらけないとき（WebGL のない端末・描くところを失ったとき）は、絵の本（CoverBox・Riffle）で、同じ時刻からひらく。
// ひらいたら、LEARNING_UNTIL 秒（ひらいた本の光が落ちつくところ）で、ひらいた本ごと薄れて学びのページへ。
// 描き方（writeFrame）・時刻・光の粒は物語のものをそのまま使う。ページには何も刷らない（ひらいた本の紙のまま）。
// 「動きを減らす」：表紙は回さない。閉じた本をフェードで消して、ひらいた本を出す。
// どちらもスキップのボタン・Esc で飛ばせる
const LEARNING_HOLD = OPEN_UNLOCK - 0.05
const LEARNING_UNTIL = 8.8
const LEARNING_REDUCED_HOLD = INTRO.coverOpen[0] - 0.35
const LEARNING_REDUCED_UNTIL = INTRO.coverOpen[0] + 0.75
// 終わりに薄れて学びのページへ渡る秒・飛ばしたときに薄れる秒（どちらも実際の秒）
const LEARNING_FADE_OUT = 0.6
const LEARNING_SKIP_FADE = 0.24
// 立体の本から、絵の本へ渡す秒・手に取っていたときのうしろの明かりから、ひらくときの明かりへ移る秒
const LEARNING_HAND_OVER = 0.15
const LEARNING_LIGHT_IN = 0.3

/** この演出の時計で動かす、立体の学びの書（src/archive/BookTurntable.tsx が渡す） */
export type SolidOpening = {
  /** 本の厚み（表紙の幅を 1 とした長さ） */
  deep: number
  /** 時刻 t の姿 */
  pose: (t: number) => Swing
  draw: (t: number) => void
  /** 本ぜんたいの濃さ */
  fade: (opacity: number) => void
}

type LearningBookOpeningProps = {
  /** 本の三枚の絵（生命力に合わせて、きれいな本か古びた本） */
  art: OpeningBookArt
  reduced: boolean
  /** 本が薄れはじめたとき（うしろの学びのページを出しはじめる） */
  onReveal: () => void
  /** 薄れおえたとき */
  onDone: () => void
  /** スキップのボタンを押したとき（学びのページのボタンの音と光の輪を出す。この演出は学びのページの画面の外に置くため、画面のボタンの音と輪が自動では出ない）。
   *  point：押した場所（キー操作で押したときは null） */
  onSkipButton?: (point: { x: number; y: number } | null) => void
  /** 本がひらきはじめたとき。オープニングと同じ表紙がひらく音を鳴らす。delay：封がとける瞬間（物語の OPEN_UNLOCK 秒）まであと何秒か */
  onOpenStart?: (delay: number) => void
  /** 飛ばしたとき（スキップのボタン・Esc）：鳴っている音を消す */
  onSkipped?: () => void
  /** 手前に置いてある、手に取って回せる立体の本のようす。
   *  'waiting' … まだ手に取っている（背景とスキップだけ出す）
   *  'open' … 正面へ向きなおった（または、この演出の閉じた本に重なった）ので、すぐにひらく
   *  'missing' … 絵が読めなかったので、本は見せずに薄れる */
  table: 'waiting' | 'open' | 'missing'
  /** 立体のままひらく本。null なら、まだ手に取っている。undefined なら、絵の本でひらく（とちゅうで undefined になったら、その時刻の絵の本にかわる） */
  solid: SolidOpening | null | undefined
  /** 立体の本から、ひらいた本の絵へ渡しおえたとき */
  onPainted: () => void
}

export function LearningBookOpening({ art, reduced, onReveal, onDone, onSkipButton, onOpenStart, onSkipped, table, solid, onPainted }: LearningBookOpeningProps) {
  const hold = reduced ? LEARNING_REDUCED_HOLD : LEARNING_HOLD
  const until = reduced ? LEARNING_REDUCED_UNTIL : LEARNING_UNTIL
  const painted = solid === undefined
  const [view, setView] = useState<BookView>(() => deriveBookView(hold, reduced, null))
  const rootStyle = useMemo(() => bookRootStyle(art), [art])
  const sparks = useMemo(() => solid && solidSparks(solid, true), [solid])
  const rootRef = useRef<HTMLDivElement>(null)
  const lightsRef = useRef<HTMLDivElement>(null)
  const elsRef = useRef<FrameEls | null>(null)
  const viewRef = useRef(view)
  const timeRef = useRef(hold)
  // ひらきはじめた時刻（まだなら null）
  const startRef = useRef<number | null>(null)
  // 終わり（または飛ばしたとき）に薄れはじめた時刻・薄れる秒・そのときの不透明度
  const exitRef = useRef<{ at: number; seconds: number; from: number } | null>(null)
  const callbacks = useRef({ onReveal, onDone, onOpenStart, onSkipped, onPainted })
  useEffect(() => { callbacks.current = { onReveal, onDone, onOpenStart, onSkipped, onPainted } })

  const leave = useCallback((seconds: number) => {
    if (exitRef.current) return
    const root = rootRef.current
    const opacity = root ? Number(root.style.opacity || 1) : 1
    exitRef.current = { at: performance.now(), seconds, from: Number.isFinite(opacity) ? opacity : 1 }
    callbacks.current.onReveal()
  }, [])
  const skip = useCallback(() => {
    if (!exitRef.current) callbacks.current.onSkipped?.()
    leave(LEARNING_SKIP_FADE)
  }, [leave])

  // ひらいているとちゅうで絵の本にかわったら、光の粒も、いまの時刻から置きなおす
  useLayoutEffect(() => {
    if (painted && startRef.current !== null) setView(deriveBookView(timeRef.current, reduced, null))
  }, [painted, reduced])

  // 立体の本が正面に着いたら、ひらく
  useLayoutEffect(() => {
    // 絵が読めなかった：本は見せずに、スキップと同じように薄れる
    if (table === 'missing') leave(LEARNING_SKIP_FADE)
    if (table !== 'open' || exitRef.current || startRef.current !== null) return
    startRef.current = performance.now()
    // 物語と同じく、封がとける瞬間に表紙がひらく音（時計はふつうの速さで進むので、残りの秒がそのまま待つ秒）
    callbacks.current.onOpenStart?.(OPEN_UNLOCK - timeRef.current)
  }, [table, leave])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') skip() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [skip])

  // 描きなおしたあと：動く要素をつかみなおし、いまの時刻の姿を描いてから画面に出す
  useLayoutEffect(() => {
    viewRef.current = view
    const root = rootRef.current
    if (!root) return
    const els = collectFrameEls(root)
    // 立体の本の手前の光は、別の入れものから
    const lights = lightsRef.current && collectFrameEls(lightsRef.current)
    elsRef.current = lights
      ? { ...els, flareGlow: lights.flareGlow, flareRing: lights.flareRing, flareStar: lights.flareStar, flash: lights.flash, sparks: lights.sparks }
      : els
    writeFrame(elsRef.current, timeRef.current, reduced, 0, -1)
  }, [view, reduced, painted])

  // ただひとつの requestAnimationFrame：本を描き、薄れる不透明度を書く
  useEffect(() => {
    const box = rootRef.current?.querySelector('.opening-book-wrap')
    const shadow = solid && box ? createOpenShadow(box) : null
    let frame = 0
    let finished = false
    let handed = false
    const tick = () => {
      frame = window.requestAnimationFrame(tick)
      const root = rootRef.current
      if (!root) return
      const now = performance.now()
      const started = startRef.current
      const t = started === null ? hold : Math.min(until, hold + (now - started) / 1000)
      timeRef.current = t
      const next = deriveBookView(t, reduced, viewRef.current)
      if (!sameBookView(next, viewRef.current)) {
        viewRef.current = next
        setView(next)
      }
      if (t >= until) leave(LEARNING_FADE_OUT)
      const exit = exitRef.current
      const p = exit ? clamp01((now - exit.at) / 1000 / exit.seconds) : 0
      // 読む本が、この本の場所から近づきはじめたら（reader/bookArrival.ts）、うしろと本は、そちらで別々に薄れさせる
      const opacity = exit && root.dataset.handed === undefined ? exit.from * (1 - easeInOut(p)) : 1
      const light = painted ? Number(started !== null) : easeInOut(span(LEARNING_HOLD, LEARNING_HOLD + LEARNING_LIGHT_IN, t))
      put(root.querySelector<HTMLElement>('.opening-stage'), 'opacity', light.toFixed(3))
      if (started !== null && solid && !handed) {
        solid.draw(t)
        const swing = solid.pose(t)
        // 重なりおえたら、同じ影のついた、ひらいた本の絵にかわる
        shadow?.write(swing, Number(t < RIFFLE_DONE))
        moveFlashes(lightsRef.current, swing, art.emblem, solid.deep)
        const left = 1 - span(RIFFLE_DONE, RIFFLE_DONE + LEARNING_HAND_OVER, t)
        solid.fade(left * opacity)
        handed = left <= 0
        if (handed) {
          shadow?.remove()
          callbacks.current.onPainted()
        }
      }
      writeFrame(elsRef.current ?? collectFrameEls(root), t, reduced, 0, -1)
      if (!exit) return
      for (const item of [root, lightsRef.current]) put(item, 'opacity', opacity.toFixed(3))
      // 読む本が、まだこの本の絵を使っているあいだ（data-handed が空）は、片づけない
      if (p >= 1 && !finished && root.dataset.handed !== '') {
        finished = true
        window.cancelAnimationFrame(frame)
        callbacks.current.onDone()
      }
    }
    frame = window.requestAnimationFrame(tick)
    return () => {
      window.cancelAnimationFrame(frame)
      shadow?.remove()
    }
  }, [hold, until, reduced, leave, solid, painted, art])

  // 学びのページの画面の外（body の直下）に置く。学びのページの CSS には同じ名前の部品（.opening-book など）があり、中に置くとその形がかかってしまう
  return createPortal(
    <BookArtContext.Provider value={art}>
      <div ref={rootRef} className={`opening-storybook is-learning${reduced ? ' is-reduced' : ''}`} style={rootStyle} role="presentation">
        <div className="opening-backdrop" aria-hidden="true">
          {!reduced && BACKDROP_MOTES.map((style, index) => <i key={index} style={style} />)}
        </div>

        <div className="opening-topbar">
          <div className="opening-controls">
            <button type="button" className="opening-pill opening-skip" onClick={(event) => { if (!exitRef.current) onSkipButton?.(event.detail > 0 ? { x: event.clientX, y: event.clientY } : null); skip() }}>
              スキップ
            </button>
          </div>
        </div>

        <div className="opening-stage" aria-hidden="true">
          <div className="opening-book-wrap">
            <div className="opening-halo"><i /></div>
            {view.burst !== null && (
              <div className="opening-rays">
                <img src={siteUrl(art.rays ?? OPENING_RAYS)} alt="" draggable={false} />
              </div>
            )}
            <div className="opening-book">
              <img className="opening-book-open" src={siteUrl(art.open)} alt="" draggable={false} decoding="sync" />
              {painted && (
                <>
                  {/* ひらいた本のページには何も刷らない（ページの光の切り抜きだけに使う） */}
                  <div className="opening-pages" />
                  {view.burst !== null && <span className="opening-page-glow"><i className="is-right" /><i className="is-wide" /></span>}
                  {view.cover && <CoverBox reduced={reduced} />}
                  {view.cover && !reduced && <Riffle blank />}
                  {view.introMotes !== null && <IntroMotes t0={view.introMotes} />}
                  {view.sparks !== null && <OpenSparks t0={view.sparks} />}
                  {view.burst !== null && <i className="opening-flash" />}
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 立体の本の手前の光：紋章のひらめき・光の粒・とじ目のひらめき */}
      {!painted && (
        <div ref={lightsRef} className="opening-storybook is-learning is-lights" aria-hidden="true">
          <div className="opening-stage">
            <div className="opening-book-wrap">
              <FrontLights view={view} sparks={sparks} />
            </div>
          </div>
        </div>
      )}
    </BookArtContext.Provider>,
    document.body,
  )
}
