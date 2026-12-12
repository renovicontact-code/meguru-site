// オープニング：闇の中に学びの書があらわれてひらき、絵本のムービーで「めぐるマネーサロン」を紹介してから、
// 蔵書票（この本の持ち主）に名前を書いてもらう。
// ・絵本はタップで進む。絵も文字も「絵本の時計」ひとつ（物語の時刻）から決め、この時計はテロップを一つ見せるごとに止まって、
//   画面のタップ（Enter・スペース・→）を待つ。止まる前にタップしたら、止まる時刻まで早送りして、そのまま次へ進む。
//   曲（opening-audio.ts）は絵本の時計とは別に流れ、72 秒で名前のループ曲へ渡る。読みおえたら蔵書票の音にそろえる。
// ・requestAnimationFrame は1本だけ。見開き・テロップ・めくり・重ねる絵の数のような「切りかわる値」だけを React の state にし、
//   表紙の角度・カメラ・めくっている紙の角度のような「なめらかに動く値」は、要素の style へ直接書く（毎フレーム描きなおさない）。
// ・サイトの「動きを減らす」設定（html.motion-reduced）では、カメラもめくりも止め、フェードだけで同じ時間割を進める。
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent, type MouseEvent, type ReactNode } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import { siteUrl } from '@/lib/site-root'
import { SALON_DISPLAY_NAME_MAX_LENGTH } from '@/lib/salon-profile'
import { playUiPhrase } from '@/lib/sound'
import { playDigitalPop } from '@/lib/digital-audio'
import {
  OPENING_BOOKPLATE_AT,
  OPENING_CAPTIONS,
  OPENING_FLIP_AFTER,
  OPENING_FLIP_BEFORE,
  OPENING_HOLD_AFTER_START,
  OPENING_INTRO_SECONDS,
  OPENING_INTRO_TIMING,
  OPENING_OVERLAY_CLEAR_BEFORE,
  OPENING_OVERLAY_FADE_SECONDS,
  OPENING_SPREAD_SECONDS,
  OPENING_SPREADS,
  OPENING_STORYBOARD,
  fillOpeningTemplate,
  type OpeningOverlay,
  type OpeningSpreadView,
} from '@/lib/opening-storyboard'
import {
  createOpeningAudioSession,
  openingAudioContextState,
  readOpeningSoundOn,
  whenOpeningAudioSettled,
  type OpeningAudioSession,
  type OpeningAudioSnapshot,
} from '@/lib/opening-audio'
import {
  OPENING_BOOK_COVER,
  OPENING_BOOK_OPEN,
  OPENING_COMMUNITY_AVATARS,
  OPENING_ECHO_FORMS,
  OPENING_FOUR_ASSETS,
  OPENING_LEARNING_PAGES,
  OPENING_PAGE_ART_MASK,
  OPENING_PAGE_SHAPE,
  OPENING_PAPER_GRAIN,
  OPENING_SALON_ICON,
  preloadOpeningSpread,
} from '@/lib/opening-assets'
import './OpeningStorybook.css'

type OpeningStorybookProps = {
  /** 暗転があけはじめたら true（ここからムービーの時計を動かす） */
  revealed: boolean
  /** シーン一覧から見るプレビュー（何も保存しない） */
  preview: boolean
  initialName: string
  /** 名前を保存できなかったときの文面（App から） */
  error: string
  /** 「はい」を押したとき。保存できたら true */
  onConfirmName: (name: string) => boolean
  /** 歓迎の光がひろがったあと。ここから暗転してシーン1（プレビューはトップ）へ */
  onFinished: () => void
}

type Stage = 'loading' | 'movie' | 'name' | 'confirm' | 'welcome' | 'leaving'
type OverlayState = { spread: number; t0: number; count: number; out: boolean }
type View = {
  // -1：はじまり（0〜9 秒）、0〜：見開きの番号
  section: number
  // 全体を描いている見開き（-1：まだ表紙が閉じている）
  main: number
  // めくっている見開き（その次の見開きへめくる）。-1：めくっていない
  flip: number
  cover: boolean
  // 表紙に光が集まるときの粒・ひらいたときの光の粒が出た時刻（出ていなければ null）
  introMotes: number | null
  bloom: number | null
  caption: number
  leaving: number
  overlay: OverlayState | null
}

type DebugHandle = {
  time: () => number
  readonly phase: string
  /** テロップを見せたまま、タップを待っているか */
  waiting: () => boolean
  /** 画面をタップしたのと同じ */
  advance: () => void
  /** 曲の時計（絵本の時計とは別に進む） */
  musicTime: () => number
  audioState: () => string
  activeSources: () => number
  clockSource: () => 'audio' | 'fallback'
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
const SKIP_VISIBLE_AT = 1.5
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

/* ---------- タップで進む絵本の時計 ---------- */

// 止まる前にタップしたときの早送りの速さ
const TAP_FAST = 4
// 続けてのタップ（二度押し）で、二つ先まで進まないように
const TAP_DEBOUNCE_MS = 350
// 蔵書票が出てから、札のタップと送信を受けはじめるまで
const NAME_ARM_MS = 700

// t：物語の時刻、next：次に止まるテロップ（OPENING_CAPTIONS の番号）、passing：止まる前にタップされて、早送りで通りすぎるところ
type StoryClock = { t: number; lastNow: number | null; next: number; passing: boolean }

function firstHoldFrom(t: number): number {
  const index = OPENING_CAPTIONS.findIndex((caption) => caption.hold >= t)
  return index < 0 ? OPENING_CAPTIONS.length : index
}

function createStoryClock(t: number): StoryClock {
  return { t, lastNow: null, next: firstHoldFrom(t), passing: false }
}

// 1 フレームぶん進める。画面が隠れていたあとなどで間があいても、0.1 秒より多くは進めない（飛ばない）
function stepStoryClock(clock: StoryClock, now: number): { t: number; waiting: boolean } {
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
  clock.t = t
  // 早送りで止まり場所を通りすぎたときは、もう次の止まり場所で比べる（通りすぎた所で一瞬「待ち」にしない）
  const nextHold = OPENING_CAPTIONS[clock.next]?.hold
  return { t, waiting: nextHold !== undefined && !clock.passing && t >= nextHold }
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))
const span = (from: number, to: number, t: number) => clamp01((t - from) / (to - from))
const easeInOut = (p: number) => 0.5 - Math.cos(Math.PI * clamp01(p)) / 2
const easeOut = (p: number) => 1 - (1 - clamp01(p)) ** 3
// 表紙の回転：見えている半分（0〜90度）を 6.0〜6.87 秒でゆっくり見せ、真横を過ぎたら隠れたまま倒れきる
const COVER_EDGE_AT = 0.62
const coverTurn = (p: number) => {
  const x = clamp01(p)
  return x < COVER_EDGE_AT ? 0.5 * (x / COVER_EDGE_AT) ** 1.7 : 0.5 + 0.5 * easeOut((x - COVER_EDGE_AT) / (1 - COVER_EDGE_AT))
}
// 本の箱のすべり：表紙が真横になるころにはほぼ真ん中へ戻す（細い画面で、ひらいた本の左が切れないように）
const COVER_SLIDE_END = 0.78
const coverSlide = (t: number) => easeInOut(span(OPENING_INTRO_TIMING.coverOpen[0], OPENING_INTRO_TIMING.coverOpen[0] + (OPENING_INTRO_TIMING.coverOpen[1] - OPENING_INTRO_TIMING.coverOpen[0]) * COVER_SLIDE_END, t))
// 表紙の回転軸（本の箱の 49.6%）と、軸から表紙のふちまでの長さ（表紙の幅 57.17% × (1 − 0.09556)）
const COVER_HINGE_X = 49.6
const COVER_REACH = 57.17 * (1 - 0.09556)
// 閉じた本（背表紙から表紙のはしまで）が画面の真ん中にくるよう、本の箱を左へずらす量（%）
const COVER_CENTER_SHIFT = 22.72
// 閉じた本が降りてくる高さ（本の箱の高さの %）と、降りはじめの傾き（deg）
const BOOK_FALL = 80
const BOOK_FALL_TILT = 4
// 降りてくる本の上下の位置（本の箱の高さの %）。tb：ページが明るくなってからの秒
const bookFallY = (tb: number) => -BOOK_FALL * (1 - easeOut(span(OPENING_INTRO_TIMING.bookIn[0], OPENING_INTRO_TIMING.bookIn[1], tb)))
// 見開き（.opening-pages）の左はしと幅（本の箱の %）
const PAGES_LEFT = 8.98
const PAGES_WIDTH = 82.04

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

/* ---------- 時刻から、切りかわる値を決める ---------- */

function deriveView(t: number, reduced: boolean, prev: View | null): View {
  const last = OPENING_SPREADS.length - 1
  const section = t < OPENING_INTRO_SECONDS || last < 0 ? -1 : Math.min(last, Math.floor((t - OPENING_INTRO_SECONDS) / OPENING_SPREAD_SECONDS))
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
        overlay = { spread: section, t0, count, out: t >= outAt }
      }
    }
  }

  const coverUntil = reduced ? INTRO.coverOpen[0] + 0.65 : INTRO.coverOpen[1] + 0.05
  return {
    section,
    main,
    flip,
    cover: t < coverUntil,
    introMotes: !reduced && t >= INTRO.lightGather[0] - 0.2 && t < INTRO.coverOpen[1] ? (prev?.introMotes ?? t) : null,
    bloom: t >= INTRO.bloomAt - 0.2 && t < INTRO.firstPageIn[1] + 0.6 ? (prev?.bloom ?? t) : null,
    caption,
    leaving,
    overlay,
  }
}

function sameView(a: View, b: View): boolean {
  return a.section === b.section
    && a.main === b.main
    && a.flip === b.flip
    && a.cover === b.cover
    && (a.introMotes === null) === (b.introMotes === null)
    && (a.bloom === null) === (b.bloom === null)
    && a.caption === b.caption
    && a.leaving === b.leaving
    && (a.overlay === b.overlay || (a.overlay !== null && b.overlay !== null
      && a.overlay.spread === b.overlay.spread && a.overlay.count === b.overlay.count && a.overlay.out === b.overlay.out))
}

function phaseOf(stage: Stage, view: View): string {
  if (stage === 'movie') return view.flip >= 0 ? 'flip' : view.section < 0 ? 'intro' : `spread-${view.section + 1}`
  if (stage === 'name') return 'bookplate'
  return stage
}

/* ---------- なめらかに動く値を、要素へ直接書く ---------- */

type FrameEls = {
  book: HTMLElement | null
  halo: HTMLElement | null
  open: HTMLElement | null
  pages: HTMLElement | null
  hinge: HTMLElement | null
  coverShade: HTMLElement | null
  shine: HTMLElement | null
  bloom: HTMLElement | null
  sheets: HTMLElement[]
  cameras: HTMLElement[]
  leaf: HTMLElement | null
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
    hinge: one('.opening-cover-hinge'),
    coverShade: one('.opening-cover-shade'),
    shine: one('.opening-cover-shine'),
    bloom: one('.opening-bloom'),
    sheets: Array.from(root.querySelectorAll<HTMLElement>('[data-opening-sheet]')),
    cameras: Array.from(root.querySelectorAll<HTMLElement>('[data-opening-camera]')),
    leaf: one('[data-opening-leaf]'),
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

// t：物語の時刻、boost：曲を待つあいだに本がもう見えていたぶん（本のあらわれだけを先へ進める）
// 表紙のひらき具合を、表紙がひらく時刻の目盛り（6.0〜7.4 秒）の上の t で書く（閉じるときは、この目盛りを逆にたどる）
function writeCoverAt(els: FrameEls, t: number) {
  const [coverFrom, coverTo] = INTRO.coverOpen
  const turn = coverTurn(span(coverFrom, coverTo, t))
  const angle = -180 * turn
  const openIn = span(coverFrom + 0.12, coverFrom + 0.6, t).toFixed(3)
  put(els.hinge, 'transform', `rotateY(${angle.toFixed(2)}deg)`)
  // 真横（90度）を過ぎたら隠し、裏返った表紙を見せない。光から離れるほど暗くなる
  put(els.hinge, 'opacity', angle > -89.5 ? '1' : '0')
  put(els.coverShade, 'opacity', (0.5 * clamp01(turn * 2)).toFixed(3))
  put(els.open, 'opacity', openIn)
  put(els.pages, 'opacity', openIn)
  // ひらいた本の左半分（表紙の裏にあたるところ）は、表紙が真横を過ぎてから、倒れていく表紙のふちに合わせてとじ目から外へあらわす。
  // 閉じた本を左へずらしているあいだは左半分を出さないので、細い画面でも本の左はしが画面の外で切れて見えない。
  // 上・右・下の負の余白は、本の落とす影を残すため
  const edge = angle > -90 ? COVER_HINGE_X : Math.max(0, COVER_HINGE_X + COVER_REACH * Math.cos((angle * Math.PI) / 180))
  put(els.open, 'clip-path', `inset(-8% -8% -8% ${edge.toFixed(2)}%)`)
  put(els.pages, 'clip-path', `inset(-2% -2% -2% ${Math.max(0, ((edge - PAGES_LEFT) / PAGES_WIDTH) * 100).toFixed(2)}%)`)
}

// 歓迎で本を閉じる（s：「はじめる」を押してからの秒）。表紙がひらいたときの動きを逆にたどり、閉じた本を真ん中へ戻す。
// 閉じおえたら、表紙の金の飾りがまたきらめき、表紙の上を光が横切る
function writeClose(els: FrameEls, s: number, reduced: boolean) {
  if (!els.hinge) return
  if (reduced) {
    const fade = span(WELCOME_REDUCED_CLOSE[0], WELCOME_REDUCED_CLOSE[1], s)
    put(els.hinge, 'opacity', fade.toFixed(3))
    put(els.open, 'opacity', (1 - fade).toFixed(3))
    put(els.pages, 'opacity', (1 - fade).toFixed(3))
    put(els.open, 'clip-path', 'none')
    put(els.pages, 'clip-path', 'none')
    return
  }
  const [coverFrom, coverTo] = INTRO.coverOpen
  const close = span(WELCOME_CLOSE[0], WELCOME_CLOSE[1], s)
  const tc = coverTo - (coverTo - coverFrom) * close
  writeCoverAt(els, tc)
  put(els.book, 'opacity', '1')
  put(els.book, 'transform', `translate3d(${(-COVER_CENTER_SHIFT * (1 - coverSlide(tc))).toFixed(3)}%, 0, 0)`)
  put(els.halo, 'opacity', (0.52 + 0.3 * easeInOut(close)).toFixed(3))
  const closedAt = WELCOME_CLOSE[1]
  put(els.hinge, '--opening-glints', span(closedAt, closedAt + 0.5, s).toFixed(3))
  put(els.shine, 'opacity', (span(closedAt + 0.1, closedAt + 0.4, s) * (1 - span(closedAt + 1.0, closedAt + 1.4, s))).toFixed(3))
  put(els.shine, 'background-position', `${(125 - 160 * easeInOut(span(closedAt + 0.1, closedAt + 1.4, s))).toFixed(2)}% 0`)
}

function writeFrame(els: FrameEls, t: number, reduced: boolean, boost: number, flip: number) {
  const tb = t + boost
  const bookIn = easeOut(span(INTRO.bookIn[0], INTRO.bookIn[1], tb))
  const gather = easeInOut(span(INTRO.lightGather[0], INTRO.lightGather[1], t))
  const coverFrom = INTRO.coverOpen[0]
  const slide = coverSlide(t)
  const settle = easeInOut(span(INTRO.bloomAt, INTRO.firstPageIn[1], t))

  // 閉じた本は、上からきらきら降りてきて、ゆっくり速さを落として止まる。
  // 表紙が真ん中にくるよう左へずらしておき、ひらきながら戻す
  put(els.book, 'opacity', (reduced ? bookIn : easeOut(span(INTRO.bookIn[0], INTRO.bookIn[0] + 0.6, tb))).toFixed(3))
  put(els.book, 'transform', reduced ? 'none' : `translate3d(${(-COVER_CENTER_SHIFT * (1 - slide)).toFixed(3)}%, ${bookFallY(tb).toFixed(3)}%, 0) rotate(${(-BOOK_FALL_TILT * (1 - bookIn)).toFixed(3)}deg) scale(${(0.92 + 0.08 * bookIn).toFixed(4)})`)
  put(els.halo, 'opacity', (bookIn * (0.62 + 0.38 * gather) * (1 - 0.48 * settle)).toFixed(3))
  put(els.halo, 'transform', `translate(-50%, -50%) scale(${(0.84 + 0.1 * bookIn + 0.24 * gather - 0.14 * settle).toFixed(4)})`)

  if (els.hinge) {
    // ひらいた本の絵と、その上の紙（見開き）は、いっしょにあらわれる（紙だけが先に白く浮かないように）
    if (reduced) {
      const fade = span(INTRO.coverOpen[0], INTRO.coverOpen[0] + 0.6, t)
      put(els.hinge, 'opacity', (1 - fade).toFixed(3))
      put(els.hinge, '--opening-glints', '0')
      put(els.open, 'opacity', fade.toFixed(3))
      put(els.pages, 'opacity', fade.toFixed(3))
      put(els.open, 'clip-path', 'none')
      put(els.pages, 'clip-path', 'none')
    } else {
      writeCoverAt(els, t)
      // 本の金の飾りが、降りてくるときから表紙がひらきはじめるまで、ときどききらめく
      put(els.hinge, '--opening-glints', (span(0.3, 0.7, tb) * (1 - span(coverFrom, coverFrom + 0.25, t))).toFixed(3))
    }
    // 降りてくるあいだと、光が集まるときに、表紙の上を光が横切る
    const gatherFrom = INTRO.lightGather[0] + 0.1
    const fallShine = reduced ? 0 : span(0.45, 0.8, tb) * (1 - span(1.7, 2.1, tb))
    const gatherShine = span(gatherFrom, gatherFrom + 0.4, t) * (1 - span(5.25, 5.75, t))
    const sweep = fallShine > 0 && t < gatherFrom ? span(0.45, 2.0, tb) : span(gatherFrom, 5.7, t)
    put(els.shine, 'opacity', Math.max(fallShine, gatherShine).toFixed(3))
    put(els.shine, 'background-position', `${(125 - 160 * easeInOut(sweep)).toFixed(2)}% 0`)
  } else {
    put(els.open, 'opacity', '1')
    put(els.pages, 'opacity', '1')
    put(els.open, 'clip-path', 'none')
    put(els.pages, 'clip-path', 'none')
  }

  if (els.bloom) {
    const rise = easeOut(span(INTRO.bloomAt - 0.05, INTRO.bloomAt + 0.6, t))
    const fade = span(INTRO.bloomAt + 0.9, INTRO.firstPageIn[1] + 0.4, t)
    put(els.bloom, '--opening-bloom', (rise * (1 - fade)).toFixed(3))
    put(els.bloom, '--opening-bloom-rise', rise.toFixed(3))
  }

  // 最初の見開きの絵が、紙の上に浮かぶ（8.0〜9.0）
  put(els.pages, '--opening-art-in', easeInOut(span(INTRO.firstPageIn[0], INTRO.firstPageIn[1], t)).toFixed(3))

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
    put(els.leaf, 'transform', `rotateY(${angle.toFixed(2)}deg)`)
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

const ROOT_STYLE = {
  '--opening-grain': `url("${siteUrl(OPENING_PAPER_GRAIN)}")`,
  '--opening-page-shape': `url("${siteUrl(OPENING_PAGE_SHAPE)}")`,
  '--opening-art-mask': `url("${siteUrl(OPENING_PAGE_ART_MASK)}")`,
  '--opening-cover': `url("${siteUrl(OPENING_BOOK_COVER)}")`,
} as CSSProperties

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
// at：ページが明るくなってからの秒。その時刻の本の位置（bookFallY）に出す
const FALL_TRAIL = Array.from({ length: 40 }, (_, index) => {
  const at = INTRO.bookIn[0] + 0.03 + index * 0.042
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
// 本が止まったときに、本のまわりからはじける光
const FALL_BURST = Array.from({ length: 16 }, (_, index) => {
  const angle = (index / 16) * Math.PI * 2 + 0.3
  return {
    x: `${(50 + Math.cos(angle) * 30).toFixed(1)}%`,
    y: `${(51 + Math.sin(angle) * 46).toFixed(1)}%`,
    dx: `${(Math.cos(angle) * 9).toFixed(1)}cqw`,
    dy: `${(Math.sin(angle) * 9).toFixed(1)}cqw`,
    size: 22 + (index % 3) * 8,
    at: 1.45 + (index % 5) * 0.05,
    duration: 1.2,
  }
})
const FALL_SPARKLES = [...FALL_TRAIL, ...FALL_BURST]
// 表紙の金の飾りの上のきらめき（表紙の絵の %）：四つの角、硬貨、亀の頭、矢印、背の帯
const COVER_GLINTS = [
  { x: '92%', y: '6.5%', size: 30, delay: '0.1s' },
  { x: '16%', y: '93%', size: 24, delay: '0.65s' },
  { x: '93%', y: '94.5%', size: 26, delay: '1.2s' },
  { x: '16%', y: '5.5%', size: 22, delay: '1.65s' },
  { x: '50%', y: '33%', size: 34, delay: '0.35s' },
  { x: '75%', y: '42%', size: 20, delay: '0.95s' },
  { x: '58%', y: '19%', size: 18, delay: '1.45s' },
  { x: '5%', y: '6%', size: 18, delay: '1.9s' },
]

const BLOOM_SPARKS = Array.from({ length: 16 }, (_, index) => ({
  x: `${Math.round(Math.sin(index * 2.39) * 44)}%`,
  rise: `${-(12 + ((index * 37) % 120) / 8).toFixed(1)}cqw`,
  delay: 0.04 + (index % 8) * 0.07,
  size: index % 4 === 0 ? 6 : index % 3 === 0 ? 4 : 3,
}))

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

// learning-pages：とじ目の下から一枚ずつ立ちのぼる（中心の位置 %、傾き deg）。
// 机のモニターにはかけず、モニターの上の壁と本棚の上のほうへ
const LEARNING_PAGE_PLACES = [
  { x: 25, y: 25, r: -9 },
  { x: 50, y: 20, r: 2 },
  { x: 67, y: 24, r: 8 },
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

function Sheet({ spread, live = false, camera, className = '' }: { spread: OpeningSpreadView; live?: boolean; camera?: string; className?: string }) {
  const focus = `${(spread.focusX * 100).toFixed(1)}% ${(spread.focusY * 100).toFixed(1)}%`
  return (
    <div
      className={`opening-sheet${spread.url ? '' : ' is-paper'}${spread.painterly ? ' is-painterly' : ''}${className ? ` ${className}` : ''}`}
      data-opening-sheet={live ? spread.index : undefined}
    >
      <img className="opening-sheet-paper" src={siteUrl(OPENING_BOOK_OPEN)} alt="" draggable={false} />
      {spread.url && (
        <div className="opening-art-frame">
          <div className="opening-art-camera" data-opening-camera={live ? spread.index : undefined} style={{ ...cameraBox(spread), transform: camera }}>
            <img className="opening-art" src={spread.url} alt="" draggable={false} style={{ objectPosition: focus }} />
          </div>
        </div>
      )}
      <div className="opening-sheet-print" />
    </div>
  )
}

// ページをめくる：下には「今の見開きの左半分」と「次の見開きの右半分」、その上で右半分の紙が左へめくれる。
// 半分ずつの絵は、見開きと同じ大きさの絵を半分の窓からのぞかせて作るので、めくる前後とぴったり重なる
function PageFlip({ from }: { from: number }) {
  const current = OPENING_SPREADS[from]
  const next = OPENING_SPREADS[from + 1]
  if (!current || !next) return null
  const end = cameraTransform(cameraAt(current, 1, false))
  const start = cameraTransform(cameraAt(next, 0, false))
  return (
    <div className="opening-flip">
      <div className="opening-flip-half is-left"><Sheet spread={current} camera={end} /></div>
      <div className="opening-flip-half is-right"><Sheet spread={next} camera={start} /></div>
      <div className="opening-flip-cast is-right"><i data-opening-cast="right" /></div>
      <div className="opening-flip-cast is-left"><i data-opening-cast="left" /></div>
      <div className="opening-leaf" data-opening-leaf="">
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

// 降りてくる本のまわりの光。ページが明るくなったときに置き、at の時刻にきらめかせる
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
            animationDelay: `${spark.at.toFixed(3)}s`,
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

function Bloom({ t0, reduced }: { t0: number; reduced: boolean }) {
  return (
    <div className="opening-bloom">
      <div className="opening-bloom-light">
        {!reduced && [0, 1, 2, 3, 4].map((index) => <i key={index} />)}
      </div>
      {!reduced && (
        <div className="opening-bloom-sparks">
          {BLOOM_SPARKS.map((spark, index) => (
            <i
              key={index}
              style={{
                '--spark-x': spark.x,
                '--spark-rise': spark.rise,
                width: spark.size,
                height: spark.size,
                animationDelay: `${(INTRO.bloomAt + spark.delay - t0).toFixed(3)}s`,
              } as CSSProperties}
            />
          ))}
        </div>
      )}
    </div>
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
  const className = `opening-overlay is-${spread.overlay}${state.out ? ' is-out' : ''}`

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
                } as CSSProperties}
              >
                <div className="opening-ov-drift" style={{ animationDelay: `${(k * -1.3).toFixed(1)}s` }}>
                  <img src={siteUrl(OPENING_LEARNING_PAGES[k])} alt="" draggable={false} />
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

/* ---------- 本体 ---------- */

export default function OpeningStorybook({ revealed, preview, initialName, error, onConfirmName, onFinished }: OpeningStorybookProps) {
  const [startOffset] = useState(readOpeningAt)
  const [reduced] = useState(() => document.documentElement.classList.contains('motion-reduced'))
  const [stage, setStage] = useState<Stage>('loading')
  const [view, setView] = useState<View>(() => deriveView(startOffset >= 1 ? startOffset : 0, reduced, null))
  const [audio, setAudio] = useState<OpeningAudioSnapshot>(() => ({ status: 'idle', muted: !readOpeningSoundOn() }))
  const [skipVisible, setSkipVisible] = useState(false)
  // テロップを見せたままタップを待っているか・これまでに進めた回数（最初だけ「タップで次へ」と書く）
  const [waiting, setWaiting] = useState(false)
  const [taps, setTaps] = useState(0)
  const [skipped, setSkipped] = useState(false)
  const [glowing, setGlowing] = useState(false)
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
  const elsRef = useRef<FrameEls | null>(null)
  // 歓迎が始まった時刻（performance.now()）。本を閉じる動きの時計
  const welcomeStartRef = useRef(0)
  const viewRef = useRef(view)
  const stageRef = useRef(stage)
  const skipRef = useRef(false)
  const lastTimeRef = useRef(0)
  const clockRef = useRef<StoryClock>(createStoryClock(startOffset))
  const waitingRef = useRef(false)
  const lastTapRef = useRef(0)
  const boostRef = useRef(0)
  const revealedAtRef = useRef(0)
  const phaseRef = useRef('loading')
  const finishedRef = useRef(onFinished)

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
    const t = stage === 'movie' ? lastTimeRef.current : stage === 'loading' ? 0 : Math.max(OPENING_BOOKPLATE_AT, lastTimeRef.current)
    const boost = stage === 'loading' ? 0 : boostRef.current
    writeFrame(els, t, reduced, boost, stage === 'movie' ? view.flip : -1)
    // 歓迎：ひらいた本の絵で上書きしたままにせず、閉じていく途中（閉じた本）を書きなおす
    if (stage === 'welcome' || stage === 'leaving') writeClose(els, (performance.now() - welcomeStartRef.current) / 1000, reduced)
  }, [stage, view, reduced])

  // 暗転があけたら始める。曲がまだ読めていなければ、閉じた本のまま最大 6 秒待つ（?openingAt では待たない）
  useEffect(() => {
    if (!revealed) return
    const session = sessionRef.current
    if (!session) return
    let cancelled = false
    revealedAtRef.current = performance.now()
    const track = startOffset >= OPENING_BOOKPLATE_AT - 0.5 ? 'loop' : 'movie'
    void whenOpeningAudioSettled(track, startOffset >= 1 ? 0 : HOLD_MAX_MS).then(() => {
      if (cancelled || session.isStarted()) return
      boostRef.current = startOffset >= 1 ? 0 : (performance.now() - revealedAtRef.current) / 1000
      lastTimeRef.current = startOffset
      clockRef.current = createStoryClock(startOffset)
      session.start(startOffset)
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
  }, [revealed, startOffset, reduced])

  // ただひとつの requestAnimationFrame：時計を読み、切りかわる値が変わったときだけ state を更新する
  const running = revealed && (stage === 'loading' || stage === 'movie')
  useEffect(() => {
    if (!running) return
    let frame = 0
    const tick = () => {
      frame = window.requestAnimationFrame(tick)
      const root = rootRef.current
      const session = sessionRef.current
      if (!root || !session) return
      const els = elsRef.current ?? collectFrameEls(root)
      elsRef.current = els
      if (!session.isStarted()) {
        // 曲を待つあいだ：閉じた本が光の輪とともにあらわれる
        writeFrame(els, 0, reduced, (performance.now() - revealedAtRef.current) / 1000, -1)
        return
      }
      if (stageRef.current !== 'movie') return
      const step = stepStoryClock(clockRef.current, performance.now())
      const t = step.t
      lastTimeRef.current = t
      if (step.waiting !== waitingRef.current) {
        waitingRef.current = step.waiting
        setWaiting(step.waiting)
      }
      const next = deriveView(t, reduced, viewRef.current)
      if (!sameView(next, viewRef.current)) {
        viewRef.current = next
        setView(next)
      }
      const showSkip = t >= SKIP_VISIBLE_AT && t < OPENING_BOOKPLATE_AT
      if (showSkip !== skipRef.current) {
        skipRef.current = showSkip
        setSkipVisible(showSkip)
      }
      writeFrame(els, t, reduced, boostRef.current, viewRef.current.flip)
      if (t >= OPENING_BOOKPLATE_AT) {
        // 読みおえた：曲がまだムービーの曲なら、名前のループ曲へ受け渡す（もう渡っていれば、そのまま）
        session.skipToName()
        stageRef.current = 'name'
        waitingRef.current = false
        setWaiting(false)
        setStage('name')
      }
    }
    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [running, reduced])

  // スキップ：音はムービーから名前のループへ、絵は最後の見開きへ（フェードで切りかえる）
  const skip = useCallback(() => {
    if (stageRef.current !== 'movie') return
    sessionRef.current?.skipToName()
    const final = deriveView(OPENING_BOOKPLATE_AT, reduced, null)
    viewRef.current = final
    stageRef.current = 'name'
    skipRef.current = false
    setView(final)
    setSkipped(true)
    setSkipVisible(false)
    waitingRef.current = false
    setWaiting(false)
    setStage('name')
  }, [reduced])

  // 次へ：テロップを見せて止まっているときは先へ進め、止まる前なら止まる時刻まで早送りして、そのまま進める。
  // ページをめくっているあいだなど、テロップが出たばかり（0.5 秒まで）のタップは受けない
  const advance = useCallback(() => {
    if (stageRef.current !== 'movie' || !sessionRef.current?.isStarted()) return
    const clock = clockRef.current
    const caption = OPENING_CAPTIONS[clock.next]
    const now = performance.now()
    if (!caption || clock.passing || clock.t < caption.start + OPENING_HOLD_AFTER_START) return
    if (now - lastTapRef.current < TAP_DEBOUNCE_MS) return
    lastTapRef.current = now
    if (clock.t >= caption.hold) clock.next += 1
    else clock.passing = true
    waitingRef.current = false
    setWaiting(false)
    setTaps((count) => count + 1)
  }, [])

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
      if (event.key === 'Escape') {
        event.preventDefault()
        skip()
        return
      }
      if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'ArrowRight' && event.key !== 'PageDown') return
      const target = event.target as HTMLElement | null
      if (target?.closest('input, textarea, select')) return
      // ボタン（スキップ・音・次へ）を選んでいるときの Enter・スペースは、そのボタンのもの。→ と PageDown はいつでも次へ
      if ((event.key === 'Enter' || event.key === ' ') && target?.closest('button, a')) return
      event.preventDefault()
      if (!event.repeat) advance()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [skip, advance])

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

  // 歓迎：本を閉じる動き。閉じおえて、表紙の上を光が横切りおえたら止める（きらめきは CSS で続く）
  useEffect(() => {
    if (stage !== 'welcome' && stage !== 'leaving') return
    const until = reduced ? WELCOME_REDUCED_CLOSE[1] + 0.1 : WELCOME_CLOSE[1] + 1.5
    let frame = 0
    const tick = () => {
      const root = rootRef.current
      const s = (performance.now() - welcomeStartRef.current) / 1000
      if (root) {
        const els = elsRef.current ?? collectFrameEls(root)
        writeClose(els, s, reduced)
      }
      if (s < until) frame = window.requestAnimationFrame(tick)
    }
    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [stage, reduced])

  // 歓迎：名前を書き、札をしまって本を閉じ、閉じた本にテロップを添えたら光へ。光がひろがったら暗転へ引きつぐ
  useEffect(() => {
    if (stage !== 'welcome') return
    const timers: number[] = []
    const finish = () => {
      stageRef.current = 'leaving'
      setStage('leaving')
      // 「動きを減らす」では 0.4 秒で移るので、音もそれまでに消しきる
      sessionRef.current?.fadeOutAll(reduced ? 0.3 : 1.2)
      finishedRef.current()
    }
    if (reduced) {
      timers.push(window.setTimeout(finish, WELCOME_FINISH_REDUCED_MS))
    } else {
      timers.push(window.setTimeout(() => setGlowing(true), WELCOME_GLOW_MS))
      timers.push(window.setTimeout(finish, WELCOME_FINISH_MS))
    }
    return () => timers.forEach((id) => window.clearTimeout(id))
  }, [stage, reduced])

  // 開発中だけ：画面の確認に使う、時計と状態の窓口
  useEffect(() => {
    if (import.meta.env.DEV) {
      const handle: DebugHandle = {
        time: () => (sessionRef.current?.isStarted() ? clockRef.current.t : startOffset),
        get phase() { return phaseRef.current },
        waiting: () => waitingRef.current,
        advance,
        musicTime: () => sessionRef.current?.time() ?? 0,
        audioState: () => openingAudioContextState(),
        activeSources: () => sessionRef.current?.activeSources() ?? 0,
        clockSource: () => sessionRef.current?.clockSource() ?? 'fallback',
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
  const sheetIndices = view.main < 0 ? [] : view.flip >= 0 ? [view.main, view.main + 1].filter((index) => index < OPENING_SPREADS.length) : [view.main]
  const flipping = stage === 'movie' && view.flip >= 0

  return (
    <div
      ref={rootRef}
      className={`opening-storybook is-stage-${stage}${reduced ? ' is-reduced' : ''}${skipped ? ' is-skipped' : ''}${glowing ? ' is-glowing' : ''}${revealed ? ' is-revealed' : ''}`}
      style={ROOT_STYLE}
      onClick={(event) => {
        // 絵本の上のどこをタップしても次へ（ボタンや蔵書票の上は除く）
        if (stage !== 'movie') return
        if ((event.target as HTMLElement).closest('button, a, input, textarea, select, form')) return
        advance()
      }}
    >
      <div className="opening-backdrop" aria-hidden="true">
        {!reduced && BACKDROP_MOTES.map((style, index) => <i key={index} style={style} />)}
      </div>

      <div className="opening-topbar">
        {preview && <span className="opening-preview-tag">プレビュー</span>}
        <div className="opening-controls">
          {skipVisible && stage === 'movie' && (
            <button type="button" className="opening-pill opening-skip" onClick={skip}>スキップ</button>
          )}
          <button
            type="button"
            className="opening-pill opening-sound"
            onClick={(event) => {
              sessionRef.current?.toggleSound()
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
          {revealed && !reduced && startOffset < 1 && (stage === 'loading' || stage === 'movie') && view.cover && <FallSparkles />}
          <div className="opening-book">
            <img className="opening-book-open" src={siteUrl(OPENING_BOOK_OPEN)} alt="" draggable={false} />
            <div className="opening-pages">
              {sheetIndices.map((index) => (
                <Sheet
                  key={index}
                  spread={OPENING_SPREADS[index]}
                  live
                  className={flipping && !reduced ? 'is-under' : ''}
                />
              ))}
              {flipping && !reduced && <PageFlip from={view.flip} />}
            </div>
            {stage === 'movie' && view.overlay && <Overlay state={view.overlay} reduced={reduced} />}
            {(view.cover || welcome) && (
              <div className="opening-cover-hinge">
                <img className="opening-cover-face" src={siteUrl(OPENING_BOOK_COVER)} alt="" draggable={false} />
                <i className="opening-cover-shade" />
                <i className="opening-cover-shine" />
                {!reduced && (
                  <span className="opening-cover-glints">
                    {COVER_GLINTS.map((glint, index) => (
                      <i key={index} style={{ '--x': glint.x, '--y': glint.y, '--s': `${glint.size}px`, animationDelay: glint.delay } as CSSProperties} />
                    ))}
                  </span>
                )}
              </div>
            )}
            {stage === 'movie' && view.introMotes !== null && <IntroMotes t0={view.introMotes} />}
            {stage === 'movie' && view.bloom !== null && <Bloom t0={view.bloom} reduced={reduced} />}
          </div>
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
              {welcome ? <Phrases text={fillOpeningTemplate(NAME_PAGE.welcomeTitleTemplate, confirmedName)} /> : <Phrases text={NAME_PAGE.title} />}
            </h2>

            {stage === 'name' && (
              <>
                <p id="opening-bookplate-hint" className="opening-bookplate-hint"><Phrases text={NAME_PAGE.hint} /></p>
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
                  aria-describedby={inputError ? 'opening-bookplate-hint opening-bookplate-error' : 'opening-bookplate-hint'}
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

            {welcome && (
              <p className="opening-bookplate-signature">
                <span className="opening-bookplate-ink">{confirmedName}</span>
                <i className="opening-bookplate-nib" aria-hidden="true" />
              </p>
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

      <div className="opening-glow" aria-hidden="true" />
    </div>
  )
}
