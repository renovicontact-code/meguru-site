// オープニングの音（ムービーの曲・名前のループ曲・歓迎の曲と、絵本の効果音）。
// 絵本はタップで進むので、絵本の時計（OpeningStorybook.tsx）とこの音の時計は別に進む。曲は 72 秒で名前のループ曲へ渡り、
// 絵本を読みおえたら skipToName() で蔵書票の音にそろえる。
// 効果音（表紙がひらく・ページをめくる・学びのページ・資産・ページが光る音）は曲には入れず、絵本の時計がその時刻を通ったときに playEffect() で鳴らす
// （テロップで止まっていても、絵の動きとずれない）。
// セリフの声（opening-voice.mp3）も同じく、絵本の時計がテロップの出る時刻を通ったときに playLine() で頭から鳴らす。
// 歓迎の「ようこそ。」と「いよいよ…」は、歓迎の画面の時間割（OpeningStorybook.tsx）で鳴らす。
// 以下は音の時計の説明。音が鳴っているあいだは AudioContext の時刻（耳に届いている時刻）、
// 音が使えないとき（ファイルがない・読めない・ブラウザが音を止めている）は performance.now() の時計で、音なしで同じように進む。
// - 「サロンに参加する」のタップの中で prepareOpeningAudio() を呼び、音を鳴らせる状態にしてデコードを始める。
// - 1回のオープニングごとに createOpeningAudioSession() を作り、画面を閉じるときに dispose() する
//   （React の StrictMode で effect が2回走っても、二重に鳴らない・閉じたあとに鳴り続けない）。
import { siteUrl } from '@/lib/site-root'
import { bgmOutputGain, savedBgmVolume } from '@/lib/sound'
import { OPENING_BOOKPLATE_AT, OPENING_CLOCK_START, OPENING_NAME_LOOP_OVERLAP, OPENING_NAME_LOOP_SECONDS } from '@/lib/opening-storyboard'

/** オープニングの BGM のラウドネス（LUFS）。作曲側で測った値に合わせて、ここだけを書きかえる。 */
export const OPENING_BGM_LUFS = -16
// 旧すみかの BGM（-17.0 LUFS で基準 0.273）と同じ大きさに聴こえるよう、ラウドネスの差から基準音量を決める
const REFERENCE_LUFS = -17
const REFERENCE_BASE = 0.273
export const OPENING_BGM_BASE = REFERENCE_BASE * 10 ** ((REFERENCE_LUFS - OPENING_BGM_LUFS) / 20)
// オープニングの曲（ムービー・名前のループ・歓迎）だけを、上の大きさの 2/3（約 −3.5 dB）で鳴らす。
// セリフの声がつき、曲が声のじゃまにならないように（BGM の音量設定は、この上にかかる）。3 曲は切れ目なく受け渡すので、同じ割合にそろえる
const OPENING_MUSIC_LEVEL = 2 / 3

const SETTINGS_KEY = 'meguru-echo-prototype-v1'
const FILES = {
  movie: 'meguru/opening/audio/opening-movie.mp3',
  loop: 'meguru/opening/audio/opening-name-loop.mp3',
  welcome: 'meguru/opening/audio/opening-welcome.mp3',
  sfx: 'meguru/opening/audio/opening-sfx.mp3',
  voice: 'meguru/opening/audio/opening-voice.mp3',
} as const
export type OpeningAudioTrack = keyof typeof FILES
const TRACKS = Object.keys(FILES) as OpeningAudioTrack[]

/** 絵本の効果音：opening-sfx.mp3 の中の [頭の秒, 長さ]（tools/opening-audio/sfx.py を実行したときに表示される値と同じ）。
 *  open は物語の 5.85 秒（封がとける瞬間）、turn0〜2 は見開きをめくりはじめる時刻（T−0.7）、
 *  sheet0〜2 は学びのページが 1 枚ずつ本から立ちのぼる時刻（物語の 22.5／23.25／24.0 秒。乾いた紙の「かさっ」）、
 *  asset0〜3 は四つの資産の絵が 1 つずつあらわれる時刻（物語の 38.35／39.75／41.15／42.55 秒）を 0 秒とする。
 *  資産の音は、動画会員サイトでその資産を決定したときの専用音と同じ（金融・人的・関係・経験の順。大きさも同じに聞こえる）。
 *  glow は 3 枚の学びのページが金色に光りはじめる時刻（「きっと誰かを救う道具になるから。」が出る、見開きの overlayGlowAt 秒）を
 *  0 秒とする。澄んだガラスの和音がふわっと咲き、星が瞬くのに合わせて小さな粒が鳴る。glow-reduced は「動きを減らす」のとき（星が
 *  出ないので粒の音なし） */
export const OPENING_EFFECTS = {
  open: [0.4, 4.0],
  'open-reduced': [4.8, 2.3],
  turn0: [7.5, 2.35],
  turn1: [10.25, 2.35],
  turn2: [13.0, 2.35],
  sheet0: [15.75, 1.6],
  sheet1: [17.75, 1.6],
  sheet2: [19.75, 1.6],
  asset0: [21.75, 2.0],
  asset1: [24.15, 2.0],
  asset2: [26.55, 2.0],
  asset3: [28.95, 2.0],
  glow: [31.35, 3.8],
  'glow-reduced': [35.55, 3.8],
} as const
export type OpeningEffect = keyof typeof OPENING_EFFECTS
// 効果音ごとの大きさ（書いていないものは 1）。オープニングの四つの資産の音だけを、サイトの持ち主の聞こえ方に合わせて変える
// （動画会員サイトで資産を決定したときの音は、そのまま）：
// 金融資産（asset0）は目立って聞こえるので 2/3（約 −3.5 dB）、関係資産（asset2）・経験資産（asset3）は小さく聞こえるので 2 倍（+6 dB）。
// 2 倍にしても、出力のピークは −13 dBFS ほどで、声や曲と重なっても割れない
const EFFECT_LEVELS: Partial<Record<OpeningEffect, number>> = { asset0: 2 / 3, asset2: 2, asset3: 2 }
// 効果音の大きさ。サイトのほかの効果音と同じく BGM の音量設定には連動させず、音のオン・オフ（音のボタン）だけに従う。
// 学びのページの「ページをめくる」音（book-page-turn.mp3 を 0.6 で鳴らす）を目安にした値。
// 見開きのめくる音は紙一枚の軽い音なので、それより少し（約 1.5 dB）小さく聴こえる
// 資産の音（asset0〜3）は、動画会員サイトと同じ大きさに聞こえるよう、この値の分を割り戻して書き出してある。
// 変えたら tools/opening-audio/sfx.py の OPENING_SFX_GAIN も同じ値にして、書き出しなおす
const OPENING_SFX_GAIN = 0.56
/** セリフの声：opening-voice.mp3 の中の [頭の秒, 長さ]（tools/opening-audio/voice.py を実行したときに表示される値と同じ）。
 *  L001〜L021 は物語のテロップを順に読んだもの、L022 は歓迎の「ようこそ。」、L023 は歓迎のテロップ。
 *  どのテロップで鳴らすかは、opening-storyboard.ts のテロップの voice に書く。
 *  どのセリフも頭に 0.04 秒、終わりに 0.15 秒の余白があり、同じ大きさ（-18 LUFS）にそろえてある */
export const OPENING_LINES = {
  L001: [0.4, 1.9],
  L002: [2.7, 4.23],
  L003: [7.33, 2.82],
  L004: [10.55, 2.27],
  L005: [13.22, 5.35],
  L006: [18.97, 6.27],
  L007: [25.64, 2.31],
  L008: [28.35, 3.23],
  L009: [31.98, 2.44],
  L010: [34.82, 3.19],
  L011: [38.41, 2.37],
  L012: [41.18, 4.76],
  L013: [46.34, 5.26],
  L014: [52.0, 6.55],
  L015: [58.95, 4.59],
  L016: [63.94, 4.44],
  L017: [68.78, 4.46],
  L018: [73.64, 4.3],
  L019: [78.34, 3.72],
  L020: [82.46, 4.74],
  L021: [87.6, 2.65],
  L022: [90.65, 0.72],
  L023: [91.77, 3.17],
} as const
export type OpeningLine = keyof typeof OPENING_LINES
export function isOpeningLine(value: unknown): value is OpeningLine {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(OPENING_LINES, value)
}
/** セリフの長さ（秒）。歓迎の画面を、セリフを読みおえるまで閉じないために使う */
export function openingLineSeconds(line: OpeningLine): number {
  return OPENING_LINES[line][1]
}
// セリフの大きさ。効果音と同じく BGM の音量設定には連動させず、音のオン・オフ（音のボタン）だけに従う。
// 声のファイルは -18 LUFS なので、出力は約 -20 LUFS。曲（ふだんの音量 57 で約 -34 LUFS。OPENING_MUSIC_LEVEL で 2/3 にしている）より
// 14 dB ほど大きく、曲にうもれない
const OPENING_LINE_GAIN = 0.8
// 次のセリフが始まったとき（タップで先へ進んだとき）、前のセリフを消す秒
const LINE_HANDOFF = 0.12
// セリフのきっかけがこの秒数より遅れて届いたら鳴らさない（テロップと声がずれすぎる）
const LINE_LATE_LIMIT = 1.0
// 声のファイルのデコードを待つのは、この秒数まで（それより遅れたら、そのセリフは鳴らさない）
const LINE_DECODE_WAIT_MS = 1500
// どのセリフも、声の終わりのあとに 0.15 秒の余白がある（tools/opening-audio/voice.py の TAIL）。ここまで来たら読みおえたとみなす
const LINE_SPEECH_TAIL = 0.15

// 効果音を鳴らすのが遅れたとき、この秒数までなら途中から鳴らす（それより遅れたら、絵とずれるので鳴らさない）
const EFFECT_LATE_LIMIT = 0.25
// きっかけは描くフレームごとに見るので、たいてい 1 フレームぶん（〜17 ミリ秒。重い端末では数十ミリ秒）遅れて気づく。
// この程度は遅れとみなさず、頭から鳴らす（途中から鳴らすと、封がとける「カチッ」や紙がはがれる「ぺり」の立ち上がりが消えてしまう。
// 0.1 秒までの遅れは、立ち上がりが消えるよりも気づきにくい）
const EFFECT_ON_TIME = 0.1
// 出力の遅れ（Bluetooth のイヤホンなど）を見こんで、きっかけを早めに鳴らす量の上限
const EFFECT_LEAD_MAX = 0.3
// ページをめくる音（turn0〜2）が鳴るとき、前のページの効果音がまだ鳴っていたら、この秒で消す。
// ふつうに読めば鳴りおえているが、早めにタップして進めると、光る音（3.8 秒）や資産の音（2.0 秒）の終わりが、めくる音や次の見開きにかかるため
const PAGE_TURN_FADE = 0.3

// 立体の学びの書（opening-solid.ts）の音。回るときの風・降りて止まるとき（settle）・正面に着いて、ひらく姿になるとき（lay）。
// どれも空気と紙と革の、高さのない音なので、調は合わせない。効果音と同じ道を通り、セリフを読んでいるあいだは半分の大きさにする
const AIR = { quiet: 25, full: 700, level: 0.05, low: 380, perDegree: 2.2, high: 1600, smooth: 0.06 }
// [ふるいの種類, はじめの高さ, 終わりの高さ（Hz）, 長さ, 立ちあがり（秒）, 大きさ]
const RUSTLES = {
  settle: [['bandpass', 900, 380, 0.5, 0.09, 0.05]],
  lay: [['highpass', 1400, 1400, 0.11, 0.012, 0.045], ['bandpass', 260, 180, 0.12, 0.02, 0.03]],
} as const

// ムービーの曲は、いまから 0.08 秒後に鳴り始めるように置く
const START_LEAD = 0.08
// ムービーの曲のファイルは、物語の −3.0 秒から始まる（本がゆっくり降りてくる前奏 1 小節）。
// ファイルの時刻 = 物語の時刻 + MOVIE_LEAD（tools/opening-audio/render.py の MOVIE_LEAD と同じ）
const MOVIE_LEAD = 3.0
// 曲の途中から始めるとき（曲を待つのが長びいたとき・?openingAt）は、この秒数で入る（いきなり大きな音から始めない）
const LATE_START_FADE = 0.8
// 始めてから 1.5 秒たっても音が動かなければ、音なしで進める（音のボタンを押すと、もう一度ためす）
const SUSPEND_GRACE_MS = 1500
// 音のボタンでためしなおしたときは、取りなおしとデコードのぶん、少し長く待つ
const RETRY_GRACE_MS = 5000
// ループ曲の複製は、少し先（1.5 秒先）まで音の時計の上に並べておく
const PUMP_AHEAD = 1.5
// 名前のループ曲がまだ読めていないとき、受け渡しの何秒前から、急いで読むか
const LOOP_ASK_AHEAD = 20
const PUMP_INTERVAL_MS = 400

type WebkitWindow = Window & { webkitAudioContext?: typeof AudioContext }

let context: AudioContext | null = null
const rawFiles = new Map<OpeningAudioTrack, Promise<ArrayBuffer | null>>()
const buffers = new Map<OpeningAudioTrack, AudioBuffer>()
const decoding = new Map<OpeningAudioTrack, Promise<AudioBuffer | null>>()
const failed = new Set<OpeningAudioTrack>()
let warned = false

function warnOnce(detail: unknown) {
  if (warned) return
  warned = true
  console.warn('[opening] 音のファイルを読み込めなかったため、読めなかった音は鳴らさずに進めます。', detail)
}

function ensureContext(): AudioContext | null {
  if (context) return context
  const AudioCtor = window.AudioContext || (window as WebkitWindow).webkitAudioContext
  if (!AudioCtor) return null
  try {
    context = new AudioCtor()
  } catch {
    return null
  }
  return context
}

function fetchTrack(track: OpeningAudioTrack): Promise<ArrayBuffer | null> {
  let pending = rawFiles.get(track)
  if (!pending) {
    pending = fetch(siteUrl(FILES[track]))
      .then(async (response) => {
        const type = response.headers.get('content-type') || ''
        // 置かれていないファイルに、サイトの HTML が返ってくる場合も「ない」とみなす
        if (!response.ok || type.includes('text/html')) throw new Error(`${FILES[track]}: ${response.status}`)
        return await response.arrayBuffer()
      })
      .catch((error: unknown) => {
        // 読めなかったことを覚えておき、音のボタンでためしなおすまでは取りに行かない（同じ 404 をくり返さない）
        failed.add(track)
        warnOnce(error)
        return null
      })
    rawFiles.set(track, pending)
  }
  return pending
}

function decodeTrack(track: OpeningAudioTrack): Promise<AudioBuffer | null> {
  const ready = buffers.get(track)
  if (ready) return Promise.resolve(ready)
  const running = decoding.get(track)
  if (running) return running
  if (failed.has(track)) return Promise.resolve(null)
  const ctx = ensureContext()
  if (!ctx) {
    failed.add(track)
    return Promise.resolve(null)
  }
  const pending = fetchTrack(track).then((data) => {
    if (!data) return null
    return new Promise<AudioBuffer | null>((resolve) => {
      const done = (buffer: AudioBuffer) => {
        buffers.set(track, buffer)
        resolve(buffer)
      }
      const fail = (error: unknown) => {
        failed.add(track)
        warnOnce(error)
        resolve(null)
      }
      try {
        // 古い Safari はコールバックだけに対応する。新しいブラウザは Promise も返すので、その失敗も拾っておく
        const result = ctx.decodeAudioData(data.slice(0), done, fail) as Promise<AudioBuffer> | undefined
        if (result && typeof result.catch === 'function') result.catch(() => {})
      } catch (error) {
        fail(error)
      }
    })
  })
  decoding.set(track, pending)
  void pending.then((buffer) => {
    if (!buffer) decoding.delete(track)
  })
  return pending
}

// 音のボタンでためしなおすときだけ：読めなかった曲を忘れて、取りなおしからやりなおす
function retryFailedTracks() {
  TRACKS.forEach((track) => {
    if (buffers.has(track)) return
    if (failed.has(track)) {
      failed.delete(track)
      rawFiles.delete(track)
      decoding.delete(track)
    }
    void decodeTrack(track)
  })
}

// タップの中で音を鳴らせる状態にする（古い iOS では、無音を一度鳴らす必要がある）
function unlock(ctx: AudioContext) {
  if (ctx.state !== 'running') void ctx.resume().catch(() => {})
  try {
    const source = ctx.createBufferSource()
    source.buffer = ctx.createBuffer(1, 1, 22050)
    source.connect(ctx.destination)
    source.start(0)
  } catch {
    // 鳴らせなくても、そのまま進める
  }
}

// 物語のはじめの一行に要るもの（これがそろうまで、物語は待つ）
const FIRST: readonly OpeningAudioTrack[] = ['movie', 'voice']
// 物語を読みおえてから要るもの
const LAST: readonly OpeningAudioTrack[] = ['loop', 'welcome']

/** 入口の画面を開いたときに呼ぶ：はじめに要る、ムービーの曲とセリフの声のファイルを取ってくる（再生の準備はタップのあと）。
 *  返す約束は、どちらも取りおえたとき（取れなかったときも）に果たされる */
export function preloadOpeningAudio(): Promise<unknown> {
  return Promise.all(FIRST.map(fetchTrack))
}

/** 立体の学びの書のファイルのあとで呼ぶ：効果音、そのあとで、名前の場面の曲と歓迎の曲を取ってくる（もうタップされていれば、デコードもしておく） */
export async function preloadOpeningAudioRest(): Promise<void> {
  await fetchTrack('sfx')
  for (const track of LAST) void (context ? decodeTrack(track) : fetchTrack(track))
}

/** 「サロンに参加する」のタップの中で呼ぶ：音を鳴らせる状態にして、デコードを始める。
 *  ムービーの曲・声・効果音は、まだなら取ってくるところから（効果音は、表紙がひらくときに欠けないように、ほかを待たない）。
 *  名前の場面と歓迎の曲は、もう取りはじめているときだけ（まだなら、preloadOpeningAudioRest か、使うときに） */
export function prepareOpeningAudio() {
  const ctx = ensureContext()
  if (!ctx) return
  unlock(ctx)
  for (const track of TRACKS) if (rawFiles.has(track) || !LAST.includes(track)) void decodeTrack(track)
}

/** その曲のデコードが終わったか（失敗した場合も「終わった」とみなす） */
export function openingAudioSettled(track: OpeningAudioTrack): boolean {
  return buffers.has(track) || failed.has(track)
}

/** その曲のデコードが終わる（または失敗する）か、待ち時間が過ぎるまで待つ */
export function whenOpeningAudioSettled(track: OpeningAudioTrack, timeoutMs: number): Promise<void> {
  if (openingAudioSettled(track)) return Promise.resolve()
  return new Promise((resolve) => {
    const timer = window.setTimeout(resolve, timeoutMs)
    void decodeTrack(track).then(() => {
      window.clearTimeout(timer)
      resolve()
    })
  })
}

/** AudioContext の状態（まだ作っていなければ 'none'） */
export function openingAudioContextState(): string {
  return context?.state ?? 'none'
}

function readSoundSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') as { soundOn?: unknown; bgmVolume?: unknown; bgmVolumeSettled?: unknown } | null
    return { soundOn: saved?.soundOn !== false, bgmVolume: savedBgmVolume(saved) }
  } catch {
    return { soundOn: true, bgmVolume: savedBgmVolume(null) }
  }
}

/** プレイヤーの設定で、音が出る設定になっているか（設定がなければ出す） */
export function readOpeningSoundOn(): boolean {
  return readSoundSettings().soundOn
}

function rampParam(param: AudioParam, value: number, at: number, seconds: number) {
  if (typeof param.cancelAndHoldAtTime === 'function') {
    param.cancelAndHoldAtTime(at)
  } else {
    const current = param.value
    param.cancelScheduledValues(at)
    param.setValueAtTime(current, at)
  }
  param.linearRampToValueAtTime(value, at + Math.max(0.01, seconds))
}

export type OpeningAudioStatus = 'idle' | 'starting' | 'playing' | 'silent'
export type OpeningAudioSnapshot = { status: OpeningAudioStatus; muted: boolean }

export type OpeningAudioSession = {
  /** 物語の offset 秒から始める（何度呼んでも1回だけ） */
  start: (offset?: number) => void
  /** 蔵書票へ（絵本を読みおえたとき）：ムービーの曲を 0.8 秒で消し、名前のループ曲を 1.0 秒で入れる。時計は 72 秒へ進む。
   *  曲がもう名前のループ曲へ渡っているときは、そのまま流しつづける */
  skipToName: () => void
  /** 絵本の効果音を鳴らす。into：鳴らすはずだった時刻から何秒すぎているか（そのぶん途中から鳴らす）。
   *  ムービーのあいだ、曲が音の時計で鳴っているときだけ鳴らす（音なしで進んでいるときは鳴らさない）。
   *  ページをめくる音のときは、まだ鳴っている前のページの効果音を 0.3 秒で消す */
  playEffect: (effect: OpeningEffect, into?: number) => void
  /** セリフの声を頭から鳴らす（前のセリフが鳴っていれば 0.12 秒で消す）。into：鳴らすはずだった時刻から何秒すぎているか
   *  （1 秒より遅れたら鳴らさない）。ムービーと歓迎のあいだ、曲が音の時計で鳴っているときだけ鳴らす。
   *  鳴らした（または、デコードを待って鳴らす）ときは true。音を消しているときも、効果音と同じく消したまま鳴らす
   *  （途中で音を出すと、そこから聞こえる）ので true */
  playLine: (line: OpeningLine, into?: number) => boolean
  /** 鳴っているセリフを seconds 秒で消す */
  stopLine: (seconds: number) => void
  /** セリフの声を読んでいるあいだ（デコードを待っているあいだも）true。絵本は、読みおえるまで次へ進ませない。
   *  音を消しているとき・音が鳴らせていないとき（声が聞こえないとき）は false */
  lineBusy: () => boolean
  /** 鳴らした音が耳に届くまでの遅れ（秒）。効果音のきっかけを、このぶん早めに鳴らす（音が鳴っていなければ 0） */
  effectLead: () => number
  /** 立体の学びの書が回る、風の音。毎フレーム呼ぶ。speed：1 秒に回る角度（速いほど大きく高い。0 なら静かになる・null なら、おしまい） */
  air: (speed: number | null) => void
  /** 立体の学びの書が、降りて止まる（settle）・正面に着く（lay）ときの、紙と革の音 */
  rustle: (kind: keyof typeof RUSTLES) => void
  /** 名前を決めたとき：ループ曲を 1.2 秒で消し、歓迎の曲を鳴らす */
  playWelcome: () => void
  /** すべての音を seconds 秒で消す（このあとは鳴らさない） */
  fadeOutAll: (seconds: number) => void
  setMuted: (muted: boolean) => void
  /** 音のボタン：鳴らせていないときは、もう一度ためして、いまの時刻から合流する */
  toggleSound: () => void
  dispose: () => void
  /** 物語の時刻（秒）。音が鳴っていれば音の時計、そうでなければ代わりの時計 */
  time: () => number
  isStarted: () => boolean
  clockSource: () => 'audio' | 'fallback'
  activeSources: () => number
  snapshot: () => OpeningAudioSnapshot
}

// effect：効果音の声なら、どの効果音か
type Voice = { gain: GainNode; sources: Set<AudioBufferSourceNode>; stopped: boolean; timer: number; effect?: OpeningEffect }
type LoopVoice = Voice & { anchor: number; from: number; next: number }
type Noise = { voice: Voice; source: AudioBufferSourceNode; filter: BiquadFilterNode; level: GainNode }

export function createOpeningAudioSession(onChange?: (snapshot: OpeningAudioSnapshot) => void): OpeningAudioSession {
  const settings = readSoundSettings()
  let disposed = false
  let started = false
  let ending = false
  // 'movie'：ムービーの曲（72 秒で名前のループ曲へ受け渡す）、'name'：名前のループ曲、'welcome'：歓迎の曲
  let stage: 'movie' | 'name' | 'welcome' = 'movie'
  let status: OpeningAudioStatus = 'idle'
  let muted = !settings.soundOn
  let clock: 'audio' | 'fallback' = 'fallback'
  // 音の時計で、物語の 0 秒にあたる時刻
  let zero = 0
  // 代わりの時計（performance.now() のミリ秒）で、物語の 0 秒にあたる時刻
  let zeroMs = performance.now()
  // 画面が隠れているあいだは、代わりの時計も止めておく
  let frozenAt: number | null = null
  let lastTime = Number.NEGATIVE_INFINITY
  let welcomeAt = 0
  // この時刻（performance.now()）までに音が動き出したら、自動でいまの時刻から合流する
  let joinUntil = 0
  let pausedByVisibility = false
  // 画面に戻ったときの「戻れたか」の確認（もう一度隠れたら取り消す）
  let returnCheck = 0
  // 「音なしにする」予約の世代。新しい猶予を始めたら、前の予約は効かなくする
  let silentGen = 0
  let listenedContext: AudioContext | null = null
  let nodes: { fade: GainNode; mute: GainNode; volume: GainNode; effects: GainNode; lines: GainNode } | null = null
  let movieVoice: Voice | null = null
  // 鳴っているセリフ。lineGen は、最後に頼まれたセリフの番号（デコードを待っているあいだに次のセリフが来たら、前のは鳴らさない）
  let lineVoice: Voice | null = null
  let lineGen = 0
  // 鳴っているセリフの声が読みおわる時刻（音の時計）。デコードを待っているセリフは、その番号（lineGen）と待つ期限（performance.now()）
  let lineEndAt = 0
  let linePendingGen = 0
  let linePendingUntil = 0
  let loopVoice: LoopVoice | null = null
  // 雑音（紙・革・風の音のもと）と、いま鳴っている風
  let hiss: AudioBuffer | null = null
  let air: Noise & { heard: number; at: number } | null = null
  const voices = new Set<Voice>()
  const effectVoices = new Set<Voice>()
  const sources = new Set<AudioBufferSourceNode>()
  const timers = new Set<number>()

  const notify = () => onChange?.({ status, muted })
  const later = (callback: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.delete(id)
      callback()
    }, ms)
    timers.add(id)
    return id
  }
  const cancelLater = (id: number) => {
    window.clearTimeout(id)
    timers.delete(id)
  }

  // 耳に届いている時刻（出力の遅れを含む）。取れないときは currentTime
  const audioNow = (ctx: AudioContext) => {
    if (ctx.state === 'running' && typeof ctx.getOutputTimestamp === 'function') {
      const stamp = ctx.getOutputTimestamp()
      if (stamp.contextTime && stamp.performanceTime) {
        const extrapolated = stamp.contextTime + Math.max(0, performance.now() - stamp.performanceTime) / 1000
        return Math.min(extrapolated, ctx.currentTime)
      }
    }
    return ctx.currentTime
  }

  const time = () => {
    const raw = clock === 'audio' && context
      ? audioNow(context) - zero
      : ((frozenAt ?? performance.now()) - zeroMs) / 1000
    // 同じ時計の上では、時刻を戻さない（境目でテロップがちらつかないように）
    if (raw > lastTime) lastTime = raw
    return lastTime
  }

  const switchToFallback = (t: number) => {
    clock = 'fallback'
    zeroMs = performance.now() - t * 1000
    // 画面が隠れているあいだに切りかえたときは、代わりの時計も止めたままにする
    frozenAt = document.hidden ? performance.now() : null
  }

  // 曲：声 → volume（BGM の音量設定 × OPENING_MUSIC_LEVEL）→ fade → mute → 出力。効果音：声 → effects（決まった大きさ）→ fade → mute → 出力。
  // セリフ：声 → lines（決まった大きさ）→ fade → mute → 出力。
  // 音のボタン（mute）と、最後にすべてを消す fadeOutAll（fade）は、曲にも効果音にもセリフにも効く
  const ensureNodes = (ctx: AudioContext) => {
    if (nodes) return nodes
    const mute = ctx.createGain()
    mute.gain.value = muted ? 0 : 1
    mute.connect(ctx.destination)
    const fade = ctx.createGain()
    fade.gain.value = 1
    fade.connect(mute)
    const volume = ctx.createGain()
    volume.gain.value = bgmOutputGain(settings.bgmVolume, OPENING_BGM_BASE) * OPENING_MUSIC_LEVEL
    volume.connect(fade)
    const effects = ctx.createGain()
    effects.gain.value = OPENING_SFX_GAIN
    effects.connect(fade)
    const lines = ctx.createGain()
    lines.gain.value = OPENING_LINE_GAIN
    lines.connect(fade)
    nodes = { fade, mute, volume, effects, lines }
    return nodes
  }

  const makeVoice = (ctx: AudioContext, bus: 'music' | 'effects' | 'lines' = 'music'): Voice => {
    const gain = ctx.createGain()
    const out = ensureNodes(ctx)
    gain.connect(bus === 'effects' ? out.effects : bus === 'lines' ? out.lines : out.volume)
    const voice: Voice = { gain, sources: new Set(), stopped: false, timer: 0 }
    voices.add(voice)
    return voice
  }

  const playSource = (
    ctx: AudioContext, voice: Voice, buffer: AudioBuffer, at: number, offset: number,
    stopAt?: number, through?: GainNode, duration?: number, onDone?: () => void,
  ) => {
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.connect(through ?? voice.gain)
    const from = Math.max(0, Math.min(offset, buffer.duration))
    if (duration === undefined) source.start(at, from)
    else source.start(at, from, Math.max(0.01, duration))
    if (stopAt !== undefined) source.stop(stopAt)
    voice.sources.add(source)
    sources.add(source)
    source.onended = () => {
      voice.sources.delete(source)
      sources.delete(source)
      try {
        source.disconnect()
        through?.disconnect()
      } catch {
        // 切りはなし済み
      }
      onDone?.()
    }
  }

  const stopVoice = (voice: Voice | null, fadeSeconds = 0) => {
    if (!voice || voice.stopped) return
    voice.stopped = true
    window.clearInterval(voice.timer)
    voices.delete(voice)
    effectVoices.delete(voice)
    const stopAll = () => {
      voice.sources.forEach((source) => {
        try { source.stop() } catch { /* 停止済み */ }
      })
      try { voice.gain.disconnect() } catch { /* 切りはなし済み */ }
    }
    const ctx = context
    if (!ctx || fadeSeconds <= 0 || ctx.state !== 'running') {
      stopAll()
      return
    }
    rampParam(voice.gain.gain, 0, ctx.currentTime, fadeSeconds)
    later(stopAll, fadeSeconds * 1000 + 80)
  }

  const stopEffects = (fadeSeconds: number) => {
    Array.from(effectVoices).forEach((voice) => stopVoice(voice, fadeSeconds))
  }

  const stopLine = (fadeSeconds: number) => {
    // デコードを待っているセリフも、鳴らさないようにする
    lineGen += 1
    stopVoice(lineVoice, fadeSeconds)
    lineVoice = null
  }

  const stopAllVoices = () => {
    Array.from(voices).forEach((voice) => stopVoice(voice, 0))
    movieVoice = null
    loopVoice = null
    lineVoice = null
  }

  /** ムービーのあいだ、音の時計で鳴っていれば、その AudioContext */
  const sounding = () => (
    !disposed && !ending && started && stage === 'movie' && status === 'playing' && clock === 'audio' && !document.hidden && context?.state === 'running' ? context : null
  )

  /** 雑音を、ふるい（filter）に通して鳴らす。大きさ（level）は 0 から。seconds がなければ、止めるまで */
  const playNoise = (ctx: AudioContext, type: BiquadFilterType, hertz: number, seconds?: number): Noise => {
    if (!hiss) {
      hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
      const data = hiss.getChannelData(0)
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1
    }
    const voice = makeVoice(ctx, 'effects')
    effectVoices.add(voice)
    const source = ctx.createBufferSource()
    source.buffer = hiss
    source.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = type
    filter.frequency.value = hertz
    filter.Q.value = 0.7
    const level = ctx.createGain()
    level.gain.value = 0
    source.connect(filter)
    filter.connect(level)
    level.connect(voice.gain)
    voice.sources.add(source)
    sources.add(source)
    source.onended = () => {
      sources.delete(source)
      source.disconnect()
      stopVoice(voice, 0)
    }
    source.start(ctx.currentTime, Math.random() * 1.9)
    if (seconds) source.stop(ctx.currentTime + seconds)
    return { voice, source, filter, level }
  }

  // ループ曲：複製を 12.0 秒ごとに音の時計の上へ置き、末尾の 0.6 秒で次の複製へ受け渡す（ceremony-audio.js と同じ）
  const pumpLoop = (ctx: AudioContext, voice: LoopVoice) => {
    if (voice.stopped || disposed || ctx.state !== 'running') return
    const buffer = buffers.get('loop')
    if (!buffer) {
      // デコードが終わったら、次の呼び出しで並べる（受け渡しがまだ遠いうちは、はじめに要るファイルの読みこみをじゃましない）
      if (voice.anchor - ctx.currentTime < LOOP_ASK_AHEAD) void decodeTrack('loop')
      return
    }
    const overlap = OPENING_NAME_LOOP_OVERLAP
    const length = Math.max(1, Math.min(OPENING_NAME_LOOP_SECONDS, buffer.duration - overlap))
    for (;;) {
      const copyStart = voice.anchor + voice.next * length
      if (copyStart > ctx.currentTime + PUMP_AHEAD) break
      const index = voice.next
      voice.next += 1
      const copyEnd = copyStart + length + overlap
      const earliest = Math.max(voice.from, ctx.currentTime + 0.02)
      if (copyEnd <= earliest + 0.05) continue
      const at = Math.max(copyStart, earliest)
      const offset = at - copyStart
      const env = ctx.createGain()
      // 頭：最初の複製（ムービーの曲からの受け渡し・スキップ）はそのまま、2つめからは 0.6 秒で入る
      if (index === 0 || offset >= overlap) {
        env.gain.setValueAtTime(1, at)
      } else {
        env.gain.setValueAtTime(offset / overlap, at)
        env.gain.linearRampToValueAtTime(1, copyStart + overlap)
      }
      // 末尾：次の複製へ 0.6 秒で受け渡す
      const fadeFrom = copyStart + length
      if (at < fadeFrom) env.gain.setValueAtTime(1, fadeFrom)
      else env.gain.setValueAtTime(Math.max(0, 1 - (at - fadeFrom) / overlap), at)
      env.gain.linearRampToValueAtTime(0, copyEnd)
      env.connect(voice.gain)
      playSource(ctx, voice, buffer, at, offset, copyEnd + 0.05, env)
    }
  }

  const startLoop = (ctx: AudioContext, anchor: number, from: number, entryFade: number): LoopVoice => {
    const base = makeVoice(ctx)
    const voice: LoopVoice = Object.assign(base, {
      anchor,
      from,
      next: Math.max(0, Math.floor((from - anchor) / OPENING_NAME_LOOP_SECONDS) - 1),
    })
    if (entryFade > 0) {
      const at = Math.max(from, ctx.currentTime)
      voice.gain.gain.setValueAtTime(0, at)
      voice.gain.gain.linearRampToValueAtTime(1, at + entryFade)
    }
    pumpLoop(ctx, voice)
    voice.timer = window.setInterval(() => pumpLoop(ctx, voice), PUMP_INTERVAL_MS)
    return voice
  }

  // 物語の fromT 秒からあとを、音の時計の上に並べる（zero は決めてあること）。
  // 途中から合流するときは entryFade 秒かけて入り、いきなり大きな音から始めない
  const scheduleFrom = (ctx: AudioContext, fromT: number, entryFade = 0) => {
    const fromA = Math.max(zero + fromT, ctx.currentTime + 0.02)
    const position = fromA - zero
    const fadeIn = (voice: Voice) => {
      if (entryFade <= 0) return
      voice.gain.gain.setValueAtTime(0, fromA)
      voice.gain.gain.linearRampToValueAtTime(1, fromA + entryFade)
    }
    if (stage === 'movie') {
      const movie = buffers.get('movie')
      if (movie && position + MOVIE_LEAD < movie.duration - 0.05) {
        movieVoice = makeVoice(ctx)
        fadeIn(movieVoice)
        playSource(ctx, movieVoice, movie, fromA, position + MOVIE_LEAD)
      }
      // 72.0 秒ちょうど（音の時計）から、名前のループ曲へ受け渡す
      loopVoice = startLoop(ctx, zero + OPENING_BOOKPLATE_AT, fromA, position > OPENING_BOOKPLATE_AT ? Math.max(entryFade, 0.8) : 0)
    } else if (stage === 'name') {
      loopVoice = startLoop(ctx, zero + OPENING_BOOKPLATE_AT, fromA, Math.max(entryFade, 0.8))
    } else {
      const welcome = buffers.get('welcome')
      const into = position - welcomeAt
      if (welcome && into < welcome.duration - 0.1) {
        const voice = makeVoice(ctx)
        fadeIn(voice)
        playSource(ctx, voice, welcome, fromA, Math.max(0, into))
      }
    }
  }

  const neededTrack = (t: number): OpeningAudioTrack => {
    if (stage === 'welcome') return 'welcome'
    if (stage === 'name' || t >= OPENING_BOOKPLATE_AT - 0.5) return 'loop'
    return 'movie'
  }

  // 猶予のあいだに音が動かなければ、音なしにする。画面が隠れているあいだは決めず、戻ったときに猶予をやりなおす
  const goSilentLater = (ms: number) => {
    const token = ++silentGen
    later(() => {
      if (token !== silentGen || disposed || status === 'playing' || document.hidden) return
      status = 'silent'
      notify()
    }, ms)
  }

  // 代わりの時計で進んでいるところへ、音の時計で合流する（時刻は飛ばさない）
  const tryJoin = () => {
    // 画面が隠れているあいだは合流しない（裏で曲を鳴らさない）。戻ったときに、もう一度ためす
    if (disposed || ending || !started || status === 'playing' || document.hidden) return
    const ctx = context ?? ensureContext()
    if (!ctx) {
      status = 'silent'
      notify()
      return
    }
    listen(ctx)
    if (ctx.state !== 'running') {
      // 動き出したら statechange で、もう一度ためす（猶予のあいだだけ）
      void ctx.resume().catch(() => {})
      return
    }
    const t = time()
    const track = neededTrack(t)
    if (!buffers.has(track)) {
      void decodeTrack(track).then((buffer) => { if (buffer) tryJoin() })
      return
    }
    stopAllVoices()
    zero = audioNow(ctx) - t
    clock = 'audio'
    status = 'playing'
    scheduleFrom(ctx, t + START_LEAD, 0.5)
    notify()
  }

  // 最初の再生：ムービーの曲を ctx.currentTime + 0.08 - offset に置く
  const joinFresh = (ctx: AudioContext, offset: number, entryFade = 0) => {
    stopAllVoices()
    zero = ctx.currentTime + START_LEAD - offset
    lastTime = Number.NEGATIVE_INFINITY
    clock = 'audio'
    status = 'playing'
    scheduleFrom(ctx, offset, entryFade)
    notify()
  }

  const onState = () => {
    const ctx = context
    if (!ctx || disposed || !started) return
    if (ctx.state === 'running') {
      // 画面が隠れているあいだに音が動き出したら（戻りかけてまた隠れたときなど）、止めなおす
      if (document.hidden && clock === 'audio' && !ending) {
        pausedByVisibility = true
        void ctx.suspend().catch(() => {})
        return
      }
      pausedByVisibility = false
      if (status !== 'playing' && !ending && performance.now() < joinUntil) tryJoin()
      return
    }
    // 電話の着信などで音の時計が止まったら、代わりの時計で続ける（すぐに戻れば、また合流する）
    if (status === 'playing' && clock === 'audio' && !pausedByVisibility && !ending) {
      const t = time()
      stopAllVoices()
      switchToFallback(t)
      status = 'starting'
      joinUntil = performance.now() + SUSPEND_GRACE_MS
      void ctx.resume().catch(() => {})
      goSilentLater(SUSPEND_GRACE_MS)
      notify()
    }
  }

  const listen = (ctx: AudioContext) => {
    if (listenedContext === ctx) return
    listenedContext?.removeEventListener('statechange', onState)
    listenedContext = ctx
    ctx.addEventListener('statechange', onState)
  }

  // 画面が隠れているあいだは止めておき、戻ったら同じ時刻から続ける
  const onVisibility = () => {
    if (!started || disposed || ending) return
    const ctx = context
    if (document.hidden) {
      // 戻ったときの確認は、また隠れたら取り消す（隠れているあいだに「戻れなかった」と決めない）
      if (returnCheck) {
        cancelLater(returnCheck)
        returnCheck = 0
      }
      if (clock === 'audio' && ctx) {
        // 戻りかけ（resume の途中）でも止める。止めたあとで動き出したら onState が止めなおす
        pausedByVisibility = true
        void ctx.suspend().catch(() => {})
      } else if (clock === 'fallback' && frozenAt === null) {
        frozenAt = performance.now()
      }
      return
    }
    if (frozenAt !== null) {
      zeroMs += performance.now() - frozenAt
      frozenAt = null
    }
    if (clock === 'audio' && ctx && (pausedByVisibility || ctx.state !== 'running')) {
      void ctx.resume().catch(() => {})
      if (returnCheck) cancelLater(returnCheck)
      returnCheck = later(() => {
        returnCheck = 0
        // 戻れなかった（iPhone などで操作が必要な）ときは、止まった時刻から音なしで続ける
        if (document.hidden || disposed || !context || context.state === 'running' || clock !== 'audio') return
        pausedByVisibility = false
        const t = time()
        stopAllVoices()
        switchToFallback(t)
        status = 'silent'
        notify()
      }, SUSPEND_GRACE_MS)
    } else if (clock === 'fallback' && status === 'starting') {
      // 隠れているあいだは合流も「音なし」の判断も止めていたので、ここで猶予をやりなおす
      joinUntil = performance.now() + SUSPEND_GRACE_MS
      goSilentLater(SUSPEND_GRACE_MS)
      tryJoin()
    }
  }

  const applyMute = () => {
    const ctx = context
    if (!ctx || !nodes) return
    rampParam(nodes.mute.gain, muted ? 0 : 1, ctx.currentTime, 0.25)
  }

  const session: OpeningAudioSession = {
    start(offset = 0) {
      if (disposed || started) return
      started = true
      // 曲のファイルより前からは始めない（物語の −3.0 秒まで）
      const from = Math.max(-MOVIE_LEAD, offset)
      stage = from >= OPENING_BOOKPLATE_AT ? 'name' : 'movie'
      lastTime = Number.NEGATIVE_INFINITY
      switchToFallback(from)
      status = 'starting'
      joinUntil = performance.now() + SUSPEND_GRACE_MS
      document.addEventListener('visibilitychange', onVisibility)
      const ctx = context ?? ensureContext()
      if (ctx) listen(ctx)
      if (ctx && ctx.state === 'running' && buffers.has(neededTrack(from))) {
        // 本が降りはじめる前（物語の −2.5 秒より前）から始めるときは、曲の頭の無音から。それより後は曲の途中なのでそっと入る
        joinFresh(ctx, from, from > OPENING_CLOCK_START + 0.3 ? LATE_START_FADE : 0)
      } else {
        tryJoin()
        goSilentLater(SUSPEND_GRACE_MS)
        notify()
      }
      // 暗転のあいだにタブを離れていたら、始めた時刻で止めておく（裏でムービーを進めない）
      if (document.hidden) onVisibility()
    },
    skipToName() {
      if (disposed || !started || stage !== 'movie') return
      // 絵本をゆっくり読んで、ムービーの曲がもう名前のループ曲へ渡っているときは、そのまま流しつづける。
      // 渡す直前（1.5 秒以内：ループ曲の頭はもう 72 秒ちょうどに並べてある）も、並べたとおりに受け渡す（つなぎ目で音を落とさない）
      const nearHandover = clock === 'audio' && status === 'playing' && loopVoice !== null && time() >= OPENING_BOOKPLATE_AT - PUMP_AHEAD
      // 鳴っている効果音（表紙・ページ・資産・光る音）は、0.25 秒で消す
      stopEffects(0.25)
      if (time() >= OPENING_BOOKPLATE_AT || nearHandover) {
        stage = 'name'
        return
      }
      stage = 'name'
      const ctx = context
      if (clock === 'audio' && ctx && ctx.state === 'running' && status === 'playing') {
        stopVoice(movieVoice, 0.8)
        movieVoice = null
        stopVoice(loopVoice, 0)
        const anchor = ctx.currentTime + 0.03
        zero = anchor - OPENING_BOOKPLATE_AT
        loopVoice = startLoop(ctx, anchor, anchor, 1.0)
        return
      }
      stopAllVoices()
      switchToFallback(OPENING_BOOKPLATE_AT)
      // 音の時計が止まっていたとき（戻ったばかりで動いていない など）：猶予を始めなおし、
      // このタップの中の resume で動き出したら statechange で合流する。動かなければ「音なし」へ
      if (status !== 'silent') {
        status = 'starting'
        joinUntil = performance.now() + SUSPEND_GRACE_MS
        goSilentLater(SUSPEND_GRACE_MS)
      }
      notify()
      tryJoin()
    },
    playEffect(effect, into = 0) {
      if (disposed || ending || !started || stage !== 'movie' || status !== 'playing' || clock !== 'audio' || document.hidden) return
      const ctx = context
      if (!ctx || ctx.state !== 'running') return
      const buffer = buffers.get('sfx')
      // まだ読めていなければ、今回は鳴らさない（遅れて鳴ると絵とずれる）。次のきっかけまでに読んでおく
      if (!buffer) {
        void decodeTrack('sfx')
        return
      }
      const [head, length] = OPENING_EFFECTS[effect]
      if (into > EFFECT_LATE_LIMIT) return
      const skip = into > EFFECT_ON_TIME ? into : 0
      if (skip >= length - 0.05) return
      // ページをめくるときは、前のページの効果音（光る音・資産の音など）の残りをそっと消す
      if (effect.startsWith('turn')) {
        Array.from(effectVoices).forEach((other) => {
          if (!other.effect?.startsWith('turn')) stopVoice(other, PAGE_TURN_FADE)
        })
      }
      const voice = makeVoice(ctx, 'effects')
      voice.effect = effect
      effectVoices.add(voice)
      const level = EFFECT_LEVELS[effect] ?? 1
      voice.gain.gain.value = level
      // 途中から鳴らすときは、0.03 秒で入る（「ぷつっ」とならないように）
      if (skip > 0) {
        voice.gain.gain.setValueAtTime(0, ctx.currentTime)
        voice.gain.gain.linearRampToValueAtTime(level, ctx.currentTime + 0.03)
      }
      playSource(ctx, voice, buffer, ctx.currentTime, head + skip, undefined, undefined, length - skip, () => {
        if (voice.sources.size === 0) stopVoice(voice, 0)
      })
    },
    playLine(line, into = 0) {
      const canPlay = () => !disposed && !ending && started && (stage === 'movie' || stage === 'welcome')
        && status === 'playing' && clock === 'audio' && !document.hidden && context !== null && context.state === 'running'
      if (!canPlay() || into > LINE_LATE_LIMIT) return false
      const token = ++lineGen
      const asked = performance.now()
      const play = (buffer: AudioBuffer) => {
        const ctx = context
        if (token === linePendingGen) linePendingUntil = 0
        // 待っているあいだに次のセリフが来た・スキップした・遅れすぎたときは鳴らさない
        if (token !== lineGen || !canPlay() || !ctx || performance.now() - asked > LINE_DECODE_WAIT_MS) return
        const [head, length] = OPENING_LINES[line]
        stopVoice(lineVoice, LINE_HANDOFF)
        const voice = makeVoice(ctx, 'lines')
        lineVoice = voice
        // セリフは途中から鳴らさず、いつも頭から（頭の 0.04 秒は無音）
        playSource(ctx, voice, buffer, ctx.currentTime, head, undefined, undefined, length, () => {
          if (voice.sources.size > 0) return
          stopVoice(voice, 0)
          if (lineVoice === voice) lineVoice = null
        })
        lineEndAt = ctx.currentTime + length - LINE_SPEECH_TAIL
      }
      const buffer = buffers.get('voice')
      if (buffer) play(buffer)
      else {
        linePendingGen = token
        linePendingUntil = asked + LINE_DECODE_WAIT_MS
        void decodeTrack('voice').then((loaded) => {
          if (loaded) play(loaded)
          else if (token === linePendingGen) linePendingUntil = 0
        })
      }
      return !failed.has('voice')
    },
    lineBusy() {
      if (disposed || ending || muted) return false
      if (linePendingGen === lineGen && performance.now() < linePendingUntil) return true
      const ctx = context
      if (!lineVoice || lineVoice.stopped || !ctx) return false
      // 画面に戻って、止めておいた音が動きだすのを待っているあいだは、声は止まった時刻から続くので、まだ読んでいるとみなす
      // （動きださなければ、1.5 秒で音なしに切りかえて声を止めるので、待ちつづけることはない）
      if (ctx.state !== 'running') return pausedByVisibility && clock === 'audio' && ctx.currentTime < lineEndAt
      // 耳に届いている時刻で比べる（Bluetooth のイヤホンなどで遅れて聞こえるぶんも、読みおえるまで待つ）
      return audioNow(ctx) < lineEndAt
    },
    stopLine(seconds) {
      if (disposed) return
      stopLine(seconds)
    },
    effectLead() {
      const ctx = context
      if (disposed || clock !== 'audio' || status !== 'playing' || !ctx || ctx.state !== 'running') return 0
      // 耳に届いている時刻（audioNow）と、いま鳴らしはじめられる時刻（currentTime）の差。測れないブラウザでは、ブラウザが示す遅れ
      let lag = ctx.currentTime - audioNow(ctx)
      if (!(lag > 0.001)) lag = (ctx.outputLatency || 0) + (ctx.baseLatency || 0)
      return Math.min(EFFECT_LEAD_MAX, Math.max(0, lag))
    },
    air(speed) {
      const ctx = sounding()
      if (air && (!ctx || air.voice.stopped || speed === null)) {
        stopVoice(air.voice, 0.1)
        air = null
      }
      if (!ctx || speed === null) return
      const k = Math.min(1, Math.max(0, speed - AIR.quiet) / (AIR.full - AIR.quiet))
      const heard = AIR.level * k ** 1.3 * (session.lineBusy() ? 0.5 : 1)
      if (!air) {
        if (heard < 0.0005) return
        air = { ...playNoise(ctx, 'bandpass', AIR.low), heard: 0, at: 0 }
      }
      // 回っていないまま 1.5 秒たったら、止めておく
      if (heard >= 0.0005) air.at = ctx.currentTime
      else if (ctx.currentTime - air.at > 1.5) {
        stopVoice(air.voice, 0.05)
        air = null
        return
      }
      if (Math.abs(heard - air.heard) < 0.0004) return
      air.heard = heard
      air.level.gain.setTargetAtTime(heard, ctx.currentTime, AIR.smooth)
      air.filter.frequency.setTargetAtTime(Math.min(AIR.high, AIR.low + AIR.perDegree * speed), ctx.currentTime, AIR.smooth)
    },
    rustle(kind) {
      const ctx = sounding()
      if (!ctx) return
      const now = ctx.currentTime
      RUSTLES[kind].forEach(([type, from, to, seconds, rise, loud]) => {
        const { filter, level } = playNoise(ctx, type, from, seconds + 0.05)
        filter.frequency.setValueAtTime(from, now)
        filter.frequency.exponentialRampToValueAtTime(to, now + seconds)
        level.gain.setValueAtTime(0, now)
        level.gain.linearRampToValueAtTime(loud * (session.lineBusy() ? 0.5 : 1), now + rise)
        level.gain.setTargetAtTime(0, now + rise, (seconds - rise) / 4)
      })
    },
    playWelcome() {
      if (disposed || !started || stage === 'welcome') return
      stage = 'welcome'
      welcomeAt = time()
      const ctx = context
      if (clock !== 'audio' || !ctx || ctx.state !== 'running') return
      stopVoice(loopVoice, 1.2)
      loopVoice = null
      stopVoice(movieVoice, 0.8)
      movieVoice = null
      const play = (buffer: AudioBuffer) => {
        if (disposed || ending || stage !== 'welcome' || !context || clock !== 'audio') return
        const into = time() - welcomeAt
        // 読み込みが遅れたときは、名前を決めた瞬間から大きく遅れてまでは鳴らさない
        if (into > 1.2) return
        playSource(context, makeVoice(context), buffer, context.currentTime + 0.02, Math.max(0, into))
      }
      const buffer = buffers.get('welcome')
      if (buffer) play(buffer)
      else void decodeTrack('welcome').then((loaded) => { if (loaded) play(loaded) })
    },
    fadeOutAll(seconds) {
      if (disposed) return
      ending = true
      const ctx = context
      if (!ctx || !nodes) {
        stopAllVoices()
        return
      }
      rampParam(nodes.fade.gain, 0, ctx.currentTime, seconds)
      later(stopAllVoices, seconds * 1000 + 100)
    },
    setMuted(next) {
      if (disposed) return
      muted = next
      applyMute()
      notify()
    },
    toggleSound() {
      if (disposed) return
      // ボタンの表示どおりに動く：「音を消す」と出ているとき（鳴っている・始める前・音が出る設定のまま合流を待っている）は、
      // 消す・出すを切りかえるだけ（待っているあいだに消したら、あとで合流しても消えたまま）
      if (!started || status === 'playing' || (status === 'starting' && !muted)) {
        session.setMuted(!muted)
        return
      }
      // 「音を出す」と出ているとき（鳴らせていない・消したまま待っている）：このタップの中で音を動かし、
      // 読めなかった曲は取りなおして、いまの時刻から合流する
      const ctx = ensureContext()
      if (!ctx) return
      unlock(ctx)
      listen(ctx)
      muted = false
      applyMute()
      retryFailedTracks()
      status = 'starting'
      joinUntil = performance.now() + RETRY_GRACE_MS
      notify()
      tryJoin()
      goSilentLater(RETRY_GRACE_MS)
    },
    dispose() {
      if (disposed) return
      disposed = true
      timers.forEach((id) => window.clearTimeout(id))
      timers.clear()
      voices.forEach((voice) => window.clearInterval(voice.timer))
      sources.forEach((source) => {
        try { source.stop() } catch { /* 停止済み */ }
        try { source.disconnect() } catch { /* 切りはなし済み */ }
      })
      sources.clear()
      voices.forEach((voice) => {
        try { voice.gain.disconnect() } catch { /* 切りはなし済み */ }
      })
      voices.clear()
      effectVoices.clear()
      if (nodes) {
        try {
          nodes.fade.disconnect()
          nodes.mute.disconnect()
          nodes.volume.disconnect()
          nodes.effects.disconnect()
          nodes.lines.disconnect()
        } catch {
          // 切りはなし済み
        }
        nodes = null
      }
      listenedContext?.removeEventListener('statechange', onState)
      listenedContext = null
      document.removeEventListener('visibilitychange', onVisibility)
      // 画面を隠したときに止めた AudioContext は、次に使えるよう戻しておく
      if (pausedByVisibility && context) void context.resume().catch(() => {})
    },
    time,
    isStarted: () => started,
    clockSource: () => clock,
    activeSources: () => sources.size,
    snapshot: () => ({ status, muted }),
  }
  return session
}
