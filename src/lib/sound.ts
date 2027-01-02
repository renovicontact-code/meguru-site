import { siteUrl } from '@/lib/site-root'
import { followBgm, tune } from '@/lib/sound-key'
import bookTakeUrl from '../assets/audio/book-take.mp3'
import bookPageTurnUrl from '../assets/audio/book-page-turn.mp3'

export const DEFAULT_BGM_VOLUME = 57

export function normalizeBgmVolume(value: unknown) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_BGM_VOLUME
  return Math.round(Math.min(100, Math.max(0, value)))
}

// 保存されている BGM 音量を読む。
// 以前の「前からの音量を1.5倍にする」処理は、端末やブラウザごとに1回ずつ働き、57 → 86 → 100 と勝手に上がっていたので、2026年12月になくした。
// 上がってしまった音量は、一度だけ初期値の 57 に戻す（印：bgmVolumeSettled。App.tsx が保存する）。
// 設定のつまみは 5 きざみなので、5 の倍数の値は本人が選んだものとしてそのまま使う（100 は、勝手に上がった値と見分けられないので戻す）。
// 同じ決まり：public/meguru/story-audio.js・public/video-learning/background-bgm.js・public/ceremony/ceremony-audio.js
export function savedBgmVolume(saved: { bgmVolume?: unknown; bgmVolumeSettled?: unknown } | null | undefined) {
  const volume = normalizeBgmVolume(saved?.bgmVolume)
  if (saved?.bgmVolumeSettled === true) return volume
  return volume === 100 || volume % 5 !== 0 ? DEFAULT_BGM_VOLUME : volume
}

// サイト全体のBGMの出力倍率。音量設定のスライダーの値はそのままで、実際の音だけを変える。
// 2026年12月：BGM全体を30%下げた（0.7）あと、全体を倍にした（1.4）。
const BGM_OUTPUT_LEVEL = 1.4

// BGM の基準音量（曲ごとのラウドネス補正）と、プレイヤーの音量設定から、実際のゲインを決める。
// オープニングなど、このファイルの外で鳴らす BGM も同じ式を使う。
export function bgmOutputGain(volume: number, base: number) {
  return Math.max(0.0001, base * BGM_OUTPUT_LEVEL * normalizeBgmVolume(volume) / 100)
}

let sharedContext: AudioContext | null = null
// トップページ（すみか）のBGMの一覧。2曲以上あるときだけ、設定画面の「トップページのBGM」に、この順で並ぶ。
// 曲を増やすときは、public/audio/sanctuary/ にファイルを置き、ここに1行足すだけでよい（id は保存に使うので、あとから変えない）。
// base：曲ごとの基準音量。旧すみかBGM（-17.0 LUFS・基準0.273）と同じ聴こえ方になるよう、曲のラウドネスから補正する
// （-17 LUFS の曲なら 0.273。base = 0.273 × 10^((-17 − 曲のLUFS) / 20)）。
// 2026年12月：提供のジャズ（約29分・1曲を通しでくり返す）に差し替え、それまでの2曲は削除した。
// 元の MP3（256kbps・56MB）は静的ファイルの上限（1ファイル25MiB）を超えるので、112kbps に変換し、-1dB 下げて -16.6 LUFS → 0.261。
export const SANCTUARY_BGM_TRACKS = [
  { id: 'sanctuary-jazz', title: 'エコーのすみか（ジャズ）', file: 'echo-sumika-jazz.mp3', base: 0.261 },
] as const satisfies ReadonlyArray<{ id: string; title: string; file: string; base: number }>

// 「おまかせ」は、全部の曲をかわるがわる流す（最初の一曲はランダム、以降は直前と違う曲。2曲なら交互）。
// 曲を選ぶと、その曲だけをくり返す。
export type SanctuaryBgmChoice = 'auto' | (typeof SANCTUARY_BGM_TRACKS)[number]['id']
export const DEFAULT_SANCTUARY_BGM_CHOICE: SanctuaryBgmChoice = 'auto'

// 保存された値を確かめる。一覧にない曲（あとで外した曲など）は「おまかせ」に戻す。
export function normalizeSanctuaryBgmChoice(value: unknown): SanctuaryBgmChoice {
  return SANCTUARY_BGM_TRACKS.find((track) => track.id === value)?.id ?? DEFAULT_SANCTUARY_BGM_CHOICE
}

const SANCTUARY_TRACK_URLS = SANCTUARY_BGM_TRACKS.map((track) => siteUrl(`audio/sanctuary/${track.file}`))
const SANCTUARY_BGM_BASE_VOLUMES = SANCTUARY_BGM_TRACKS.map((track) => track.base)
// 各曲のラウドネス差を補正し、デフォルト音量ではすみかのBGMと同程度の出力にそろえる。
const LEARNING_BOOK_BGM_BASE_VOLUMES = [0.281, 0.211, 0.187]
const LEARNING_BOOK_TRACK_URLS = [
  'learning-book-01.mp3',
  'learning-book-02.mp3',
  'learning-book-03.mp3',
].map((filename) => siteUrl(`audio/learning-book/${filename}`))
const SCORE_BGM_BASE_VOLUME = 0.78
const SCENE_JOURNEY_SOUND_URL = siteUrl('audio/scene-journey.mp3')
let sceneJourneyAudio: HTMLAudioElement | null = null
const activeScoreGains = new Set<{ context: AudioContext; gain: GainNode; base: number }>()

function trackScoreGain(context: AudioContext, gain: GainNode, base: number) {
  const entry = { context, gain, base }
  activeScoreGains.add(entry)
  return () => activeScoreGains.delete(entry)
}

function context() {
  if (!sharedContext) sharedContext = new AudioContext()
  if (sharedContext.state === 'suspended') void sharedContext.resume()
  return sharedContext
}

// 小さな鈴。高さは、流れている BGM に合わせる。detune：合わせたあとに、わざと少しだけずらす割合
function bell(ctx: AudioContext, destination: AudioNode, note: number, at: number, duration: number, volume: number, detune = 1) {
  const frequency = tune(note) * detune
  const gain = ctx.createGain()
  const fundamental = ctx.createOscillator()
  const overtone = ctx.createOscillator()
  const overtoneGain = ctx.createGain()
  fundamental.type = 'sine'
  overtone.type = 'triangle'
  fundamental.frequency.setValueAtTime(frequency, at)
  overtone.frequency.setValueAtTime(frequency * 2.01, at)
  overtoneGain.gain.value = 0.12
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), at + 0.025)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + duration)
  fundamental.connect(gain)
  overtone.connect(overtoneGain)
  overtoneGain.connect(gain)
  gain.connect(destination)
  fundamental.start(at)
  overtone.start(at)
  fundamental.stop(at + duration + 0.05)
  overtone.stop(at + duration + 0.05)
}

// 画面遷移でBGMが重なったり途切れたりしないよう、「いま鳴っている音をフェードで止めきってから、次の音を始める」順序をここで一元管理する。
const BGM_TRANSITION_GAP_MS = 500
let lastBgmFadeOutAt = Number.NEGATIVE_INFINITY

function noteBgmFadeOut() {
  lastBgmFadeOutAt = performance.now()
}

function bgmStartDelaySec() {
  return Math.max(0, lastBgmFadeOutAt + BGM_TRANSITION_GAP_MS - performance.now()) / 1000
}

// 鳴っている（または鳴ろうとしている）BGMの占有状況。
// ほかのBGMが占有している間は次のBGMを始めないことで、どんな遷移順でも「停止→間→開始」を保証する。
const htmlBgmEngagedChecks: Array<() => boolean> = []
const engagedScoreTokens = new Set<object>()

function anyHtmlBgmEngaged(except?: () => boolean) {
  return htmlBgmEngagedChecks.some((check) => check !== except && check())
}

function anyOtherBgmEngaged(except?: () => boolean) {
  return anyHtmlBgmEngaged(except) || engagedScoreTokens.size > 0
}

// 同じタイミングで鳴っているBGMのフェードアウトが記録されるのを待ってから、残りの空白時間を評価して開始する。
// （Reactでは子→親の順にeffectが走るため、開始側が先に実行されても必ず「停止→間→開始」の順になる）
function startAfterTransitionGap(begin: () => () => void): () => void {
  const token: object = {}
  let stop: (() => void) | null = null
  let startTimer = 0
  let cancelled = false
  let stopped = false
  const attempt = () => {
    startTimer = 0
    if (cancelled) return
    const remaining = bgmStartDelaySec()
    if (remaining > 0 || anyHtmlBgmEngaged()) {
      startTimer = window.setTimeout(attempt, Math.max(50, remaining * 1000))
      return
    }
    engagedScoreTokens.add(token)
    stop = begin()
  }
  startTimer = window.setTimeout(attempt, Math.max(60, bgmStartDelaySec() * 1000))
  return () => {
    cancelled = true
    if (startTimer) window.clearTimeout(startTimer)
    if (stopped) return
    stopped = true
    if (stop) {
      stop()
      // フェードアウトしきるまで占有を保持し、次のBGMが重ならないようにする
      window.setTimeout(() => engagedScoreTokens.delete(token), 420)
    } else {
      engagedScoreTokens.delete(token)
    }
  }
}

export function playUiPhrase(enabled: boolean, kind: 'create' | 'teach' | 'saved') {
  if (!enabled) return
  const ctx = context()
  const now = ctx.currentTime + 0.02
  const master = ctx.createGain()
  master.gain.value = 0.34
  master.connect(ctx.destination)
  const phrases = {
    create: [261.63, 329.63, 392, 523.25],
    teach: [293.66, 369.99, 440],
    saved: [392, 493.88, 587.33],
  }
  phrases[kind].forEach((frequency, index) => bell(ctx, master, frequency, now + index * 0.12, 1.1, 0.12))
  window.setTimeout(() => master.disconnect(), 2200)
}

export function startEvolutionScore(enabled: boolean, offset = 0, bgmVolume = DEFAULT_BGM_VOLUME) {
  if (!enabled) return () => undefined
  return startAfterTransitionGap(() => {
      const ctx = context()
      const now = ctx.currentTime + 0.04
    const master = ctx.createGain()
    const untrackGain = trackScoreGain(ctx, master, SCORE_BGM_BASE_VOLUME)
    master.gain.setValueAtTime(0.0001, now)
    master.gain.exponentialRampToValueAtTime(bgmOutputGain(bgmVolume, SCORE_BGM_BASE_VOLUME), now + 1.5)
    master.connect(ctx.destination)

    const pad = (frequencies: number[], padOffset: number, duration: number, volume: number) => {
      frequencies.forEach((frequency) => {
        ;[-2.5, 2.5].forEach((detune) => {
          const oscillator = ctx.createOscillator()
          const gain = ctx.createGain()
          const start = now + Math.max(0, padOffset - offset)
          oscillator.type = 'sine'
          oscillator.frequency.value = frequency
          oscillator.detune.value = detune
          gain.gain.setValueAtTime(0.0001, start)
          gain.gain.linearRampToValueAtTime(volume, start + 3)
          gain.gain.setValueAtTime(volume, start + Math.max(3.1, duration - 4))
          gain.gain.linearRampToValueAtTime(0.0001, start + duration)
          oscillator.connect(gain).connect(master)
          oscillator.start(start)
          oscillator.stop(start + duration + 0.1)
        })
      })
    }

    pad([130.81, 196, 293.66, 329.63], 0, 23.2, 0.035)
    pad([130.81, 196, 261.63, 329.63], 18.2, 11, 0.04)

    const notes: Array<[number, number, number, number]> = [
      [220, 0, 3.6, 0.08],
      [440, 0.7, 2.8, 0.07],
      [261.63, 2.1, 3.4, 0.075],
      [329.63, 2.8, 3.2, 0.065],
      [392, 3.5, 3.2, 0.07],
      [293.66, 5.0, 4.0, 0.085],
      [369.99, 5.35, 3.8, 0.065],
      [440, 5.75, 3.8, 0.065],
      [587.33, 6.3, 3.6, 0.06],
      [220, 8.0, 5.8, 0.09],
      [329.63, 8.15, 5.5, 0.07],
      [440, 8.35, 5.4, 0.065],
      [659.25, 9.1, 4.8, 0.055],
      [261.63, 11.0, 4.0, 0.1],
      [329.63, 11.1, 4.0, 0.08],
      [392, 11.2, 4.0, 0.08],
      [523.25, 11.35, 4.0, 0.09],
      [783.99, 12.1, 3.0, 0.055],
      [1567.98, 11.8, 5.0, 0.075],
      [1760, 12.02, 5.0, 0.07],
      [2093, 12.24, 5.0, 0.065],
      [2637, 12.46, 5.0, 0.055],
      [783.99, 18.2, 4.5, 0.1],
      [1318.51, 19.1, 4.5, 0.09],
      [1174.66, 20.1, 4.5, 0.085],
      [1046.5, 21.3, 4.5, 0.09],
      [880, 22.8, 4.5, 0.08],
      [1046.5, 23.8, 4.5, 0.075],
      [783.99, 25.4, 4.5, 0.07],
      [659.25, 26.8, 4.5, 0.065],
      [523.25, 28.6, 5.0, 0.07],
    ]
    notes.forEach(([frequency, noteOffset, duration, volume]) => {
      if (noteOffset + duration > offset) {
        bell(ctx, master, frequency, now + Math.max(0, noteOffset - offset), duration, volume)
      }
    })

    return () => {
      noteBgmFadeOut()
      untrackGain()
      const stopAt = ctx.currentTime
      master.gain.cancelScheduledValues(stopAt)
      master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), stopAt)
      master.gain.exponentialRampToValueAtTime(0.0001, stopAt + 0.35)
      window.setTimeout(() => master.disconnect(), 500)
    }
  })
}

export function startLearningScore(enabled: boolean, offset = 0, bgmVolume = DEFAULT_BGM_VOLUME) {
  if (!enabled) return () => undefined
  return startAfterTransitionGap(() => {
      const ctx = context()
      const now = ctx.currentTime + 0.03
    const master = ctx.createGain()
    const untrackGain = trackScoreGain(ctx, master, SCORE_BGM_BASE_VOLUME)
    master.gain.setValueAtTime(0.0001, now)
    master.gain.exponentialRampToValueAtTime(bgmOutputGain(bgmVolume, SCORE_BGM_BASE_VOLUME * 0.72), now + 1.1)
    master.connect(ctx.destination)

    ;[130.81, 196, 261.63, 329.63].forEach((frequency, index) => {
      const duration = 74
      if (duration <= offset) return
      const oscillator = ctx.createOscillator()
      const gain = ctx.createGain()
      const start = now
      oscillator.type = 'sine'
      oscillator.frequency.value = frequency
      oscillator.detune.value = index % 2 === 0 ? -2.5 : 2.5
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.linearRampToValueAtTime(0.021, start + 2.8)
      gain.gain.setValueAtTime(0.021, start + duration - 4)
      gain.gain.linearRampToValueAtTime(0.0001, start + duration)
      oscillator.connect(gain).connect(master)
      oscillator.start(start)
      oscillator.stop(start + duration + 0.1)
    })

    const notes: Array<[number, number, number, number]> = [
      [220, 0.15, 3.0, 0.045],
      [261.63, 1.4, 3.0, 0.045],
      [329.63, 3.1, 3.2, 0.04],
      [293.66, 5.4, 3.4, 0.04],
      [261.63, 9.4, 3.0, 0.045],
      [329.63, 11.2, 3.2, 0.042],
      [392, 13.4, 3.4, 0.045],
      [349.23, 16.2, 3.4, 0.04],
      [440, 18.2, 3.0, 0.045],
      [392, 22.0, 3.4, 0.06],
      [523.25, 22.5, 3.5, 0.065],
      [659.25, 23.1, 3.6, 0.065],
      [783.99, 23.8, 3.8, 0.07],
      [1046.5, 24.7, 4.0, 0.065],
      [659.25, 31.4, 3.4, 0.05],
      [783.99, 33.1, 3.6, 0.05],
      [880, 35.2, 3.6, 0.045],
      [220, 39.5, 3.6, 0.04],
      [246.94, 42.1, 3.8, 0.035],
      [196, 45.3, 3.8, 0.035],
      [220, 47.4, 3.0, 0.04],
      [392, 51.0, 3.4, 0.06],
      [523.25, 51.5, 3.5, 0.065],
      [659.25, 52.1, 3.6, 0.065],
      [783.99, 52.8, 3.8, 0.07],
      [1046.5, 53.7, 4.0, 0.065],
      [783.99, 56.3, 3.6, 0.05],
      [659.25, 58.2, 3.4, 0.045],
      [523.25, 61.4, 3.6, 0.05],
      [659.25, 63.1, 3.8, 0.05],
      [783.99, 65.0, 4.0, 0.055],
      [1046.5, 67.0, 4.2, 0.055],
      [880, 69.0, 4.4, 0.05],
      [1046.5, 70.2, 3.4, 0.055],
      [1318.51, 70.8, 3.2, 0.05],
      [1567.98, 71.4, 2.8, 0.045],
    ]
    notes.forEach(([frequency, noteOffset, duration, volume]) => {
      if (noteOffset + duration <= offset) return
      bell(ctx, master, frequency, now + Math.max(0, noteOffset - offset), duration, volume)
    })

    return () => {
      noteBgmFadeOut()
      untrackGain()
      const stopAt = ctx.currentTime
      master.gain.cancelScheduledValues(stopAt)
      master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), stopAt)
      master.gain.exponentialRampToValueAtTime(0.0001, stopAt + 0.3)
      window.setTimeout(() => master.disconnect(), 450)
    }
  })
}

export function startBirthScore(enabled: boolean, offset = 0, bgmVolume = DEFAULT_BGM_VOLUME) {
  if (!enabled) return () => undefined
  return startAfterTransitionGap(() => {
      const ctx = context()
      const now = ctx.currentTime + 0.03
    const master = ctx.createGain()
    const untrackGain = trackScoreGain(ctx, master, SCORE_BGM_BASE_VOLUME)
    master.gain.setValueAtTime(0.0001, now)
    master.gain.exponentialRampToValueAtTime(bgmOutputGain(bgmVolume, SCORE_BGM_BASE_VOLUME), now + 0.8)
    master.connect(ctx.destination)

    const heartbeat = (at: number, volume: number) => {
      if (at + 0.32 < offset) return
      const start = now + Math.max(0, at - offset)
      const oscillator = ctx.createOscillator()
      const gain = ctx.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.setValueAtTime(96, start)
      oscillator.frequency.exponentialRampToValueAtTime(46, start + 0.2)
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(volume, start + 0.018)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.28)
      oscillator.connect(gain).connect(master)
      oscillator.start(start)
      oscillator.stop(start + 0.3)
    }

    ;[0.12, 0.92, 1.72, 2.52, 3.32].forEach((at, index) => {
      heartbeat(at, 0.38 + index * 0.024)
      heartbeat(at + 0.19, 0.24 + index * 0.016)
    })

    const padFrequencies = [130.81, 196, 261.63, 329.63]
    padFrequencies.forEach((frequency, index) => {
      const padOffset = 3.7 + index * 0.08
      const duration = 7.2
      if (padOffset + duration <= offset) return
      const start = now + Math.max(0, padOffset - offset)
      const oscillator = ctx.createOscillator()
      const gain = ctx.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.value = frequency
      oscillator.detune.value = index % 2 === 0 ? -2 : 2
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.linearRampToValueAtTime(0.026, start + 1.5)
      gain.gain.setValueAtTime(0.026, start + 4.6)
      gain.gain.linearRampToValueAtTime(0.0001, start + duration)
      oscillator.connect(gain).connect(master)
      oscillator.start(start)
      oscillator.stop(start + duration + 0.1)
    })

    const notes: Array<[number, number, number, number]> = [
      [392, 3.9, 2.8, 0.07],
      [523.25, 4.45, 3.0, 0.08],
      [659.25, 5.05, 3.2, 0.075],
      [783.99, 5.65, 3.5, 0.085],
      [1046.5, 6.35, 4.1, 0.09],
      [1318.51, 7.1, 4.2, 0.07],
      [880, 8.0, 4.5, 0.065],
    ]
    notes.forEach(([frequency, noteOffset, duration, volume]) => {
      if (noteOffset + duration > offset) {
        bell(ctx, master, frequency, now + Math.max(0, noteOffset - offset), duration, volume)
      }
    })

    return () => {
      noteBgmFadeOut()
      untrackGain()
      const stopAt = ctx.currentTime
      master.gain.cancelScheduledValues(stopAt)
      master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), stopAt)
      master.gain.exponentialRampToValueAtTime(0.0001, stopAt + 0.3)
      window.setTimeout(() => master.disconnect(), 450)
    }
  })
}

function createBgmGain(audio: HTMLAudioElement) {
  try {
    const ctx = context()
    const source = ctx.createMediaElementSource(audio)
    const gain = ctx.createGain()
    gain.gain.value = 0
    source.connect(gain).connect(ctx.destination)
    audio.volume = 1
    return gain
  } catch {
    return null
  }
}

// 単一曲のループ、または複数曲のランダム再生を管理するコントローラ。
// 止めるときは必ずフェードアウトしてからpauseし、鳴らすときは直前のフェードアウトが終わってからフェードインする。
type HtmlBgmController = {
  // glide：音量が変わるときの、なめらかさ（秒）
  sync: (active: boolean, enabled: boolean, volume?: number, glide?: number) => void
  applyVolume: (volume: number) => void
  playIfWanted: () => void
  // 曲を1つに決めてくり返す（null：複数曲をかわるがわる流す）。鳴っている曲が変わるときは、フェードアウトしてから切り替える。
  choose: (index: number | null) => void
}

function reportAudioPlayback(audio: HTMLAudioElement) {
  void audio.play().then(() => {
    window.dispatchEvent(new Event('meguru:audio-ready'))
  }).catch(() => {
    // 自動再生が制限された場合だけ、有効化操作を表示する。
    window.dispatchEvent(new Event('meguru:audio-autoplay-blocked'))
  })
}

function createHtmlBgm(source: string | string[], base: number | number[]): HtmlBgmController {
  const urls = Array.isArray(source) ? source : [source]
  const playlist = urls.length > 1
  let trackIndex = playlist ? Math.floor(Math.random() * urls.length) : 0
  let audio: HTMLAudioElement | null = null
  let gain: GainNode | null = null
  let wanted = false
  let volume = DEFAULT_BGM_VOLUME
  let startTimer = 0
  let stopTimer = 0
  let fadeFrame = 0
  // 選ばれた曲（null：かわるがわる）。曲を選び直したとき、鳴っている曲を止めきってから差し替えるための印。
  let fixedIndex: number | null = null
  let switchPending = false

  const looping = () => !playlist || fixedIndex !== null

  const baseForTrack = () => Array.isArray(base) ? base[trackIndex] : base
  const target = () => baseForTrack() * BGM_OUTPUT_LEVEL * normalizeBgmVolume(volume) / 100

  const ensure = () => {
    if (!audio) {
      audio = new Audio(urls[trackIndex])
      audio.loop = looping()
      audio.preload = 'auto'
      audio.volume = target()
      followBgm(audio)
      gain = createBgmGain(audio)
      if (playlist) {
        audio.addEventListener('ended', () => {
          if (!wanted || !audio || looping()) return
          // 直前と同じ曲だけは避け、それ以外の曲から次の一曲を選び直す（2曲なら必ず交互になる）。
          const previous = trackIndex
          const candidate = Math.floor(Math.random() * (urls.length - 1))
          trackIndex = candidate >= previous ? candidate + 1 : candidate
          audio.src = urls[trackIndex]
          audio.load()
          scheduleStart()
        })
      }
    }
    return audio
  }

  // 選び直した曲へ差し替える（止まっているときだけ呼ぶ）。差し替えたら true
  const applyPendingSwitch = () => {
    if (!switchPending || !audio) return false
    switchPending = false
    if (fixedIndex === null || fixedIndex === trackIndex) return false
    trackIndex = fixedIndex
    audio.loop = looping()
    audio.src = urls[trackIndex]
    audio.load()
    return true
  }

  const fadeIn = () => {
    const element = ensure()
    // 曲の差し替えを待っている途中で鳴らし直すときは、先に選んだ曲へ替える
    applyPendingSwitch()
    const wasPaused = element.paused
    window.cancelAnimationFrame(fadeFrame)
    fadeFrame = 0
    window.clearTimeout(stopTimer)
    stopTimer = 0
    if (sharedContext?.state === 'suspended') void sharedContext.resume().catch(() => {})
    if (sharedContext && gain) {
      const now = sharedContext.currentTime
      gain.gain.cancelScheduledValues(now)
      if (wasPaused) gain.gain.setValueAtTime(0, now)
      gain.gain.setTargetAtTime(target(), now, 0.3)
      element.volume = 1
    } else {
      if (wasPaused) element.volume = 0
      const initialVolume = element.volume
      const targetVolume = target()
      const startedAt = performance.now()
      const step = (now: number) => {
        const progress = Math.min(1, (now - startedAt) / 1100)
        const eased = progress * progress * (3 - 2 * progress)
        element.volume = initialVolume + (targetVolume - initialVolume) * eased
        if (progress < 1) fadeFrame = window.requestAnimationFrame(step)
        else fadeFrame = 0
      }
      fadeFrame = window.requestAnimationFrame(step)
    }
    if (wasPaused) reportAudioPlayback(element)
  }

  const fadeOut = () => {
    window.cancelAnimationFrame(fadeFrame)
    fadeFrame = 0
    window.clearTimeout(startTimer)
    startTimer = 0
    if (!audio || audio.paused) return
    noteBgmFadeOut()
    if (sharedContext && gain) {
      const now = sharedContext.currentTime
      gain.gain.cancelScheduledValues(now)
      gain.gain.setTargetAtTime(0, now, 0.11)
      window.clearTimeout(stopTimer)
      stopTimer = window.setTimeout(() => {
        audio?.pause()
        stopTimer = 0
        // 曲を選び直して止めたとき：選んだ曲に差し替えて鳴らし直す。
        // まだ流すべき状態（wanted）なら、差し替えがなくても必ず鳴らし直し、無音のまま残さない。
        applyPendingSwitch()
        if (wanted) scheduleStart()
      }, 420)
    } else {
      audio.pause()
      applyPendingSwitch()
      if (wanted) scheduleStart()
    }
  }

  // 同じタイミングで別のBGMがフェードアウトを始める場合があるため、
  // 発火のたびに残りの空白時間とほかのBGMの占有を評価し直す（必ず「停止→間→開始」の順になる）
  const scheduleStart = () => {
    window.clearTimeout(startTimer)
    startTimer = window.setTimeout(() => {
      startTimer = 0
      if (!wanted) return
      if (bgmStartDelaySec() > 0 || anyOtherBgmEngaged(engaged)) {
        scheduleStart()
        return
      }
      fadeIn()
    }, Math.max(60, bgmStartDelaySec() * 1000))
  }

  // 再生中・開始待ち・フェードアウト中のいずれかなら占有中とみなす
  const engaged = () => Boolean(audio && (!audio.paused || startTimer !== 0))
  htmlBgmEngagedChecks.push(engaged)

  return {
    sync(active, enabled, nextVolume = DEFAULT_BGM_VOLUME, glide = 0.045) {
      volume = normalizeBgmVolume(nextVolume)
      const nextWanted = active && enabled
      if (nextWanted === wanted) {
        if (wanted && audio) {
          if (sharedContext && gain) {
            if (stopTimer === 0) {
              const now = sharedContext.currentTime
              gain.gain.cancelScheduledValues(now)
              gain.gain.setTargetAtTime(target(), now, glide)
            }
          } else {
            audio.volume = target()
          }
          if (audio.paused && startTimer === 0 && bgmStartDelaySec() === 0 && !anyOtherBgmEngaged(engaged)) fadeIn()
        }
        return
      }
      wanted = nextWanted
      if (wanted) {
        scheduleStart()
      } else {
        fadeOut()
      }
    },
    applyVolume(nextVolume) {
      volume = normalizeBgmVolume(nextVolume)
      // 曲の切り替えでフェードアウトしている途中は、止めていく曲の音量を戻さない（次の曲がこの音量で始まる）
      if (!audio || !wanted || stopTimer !== 0) return
      if (sharedContext && gain) {
        const now = sharedContext.currentTime
        gain.gain.cancelScheduledValues(now)
        gain.gain.setTargetAtTime(target(), now, 0.045)
      } else {
        audio.volume = target()
      }
    },
    playIfWanted() {
      if (!wanted || !audio || !audio.paused) return
      if (bgmStartDelaySec() > 0 || anyOtherBgmEngaged(engaged)) return
      fadeIn()
    },
    choose(index) {
      const next = index !== null && Number.isInteger(index) && index >= 0 && index < urls.length ? index : null
      if (next === fixedIndex) return
      fixedIndex = next
      if (audio) audio.loop = looping()
      // 「おまかせ」に戻したとき・鳴っている曲を選んだときは、そのまま流し続ける
      if (fixedIndex === null || fixedIndex === trackIndex) {
        const cancelled = switchPending
        switchPending = false
        // 切り替えのフェードアウトの途中で選び直したときは、止めずに音量を戻す
        if (cancelled && stopTimer !== 0 && wanted) fadeIn()
        return
      }
      if (!audio) {
        // まだ鳴らしていない：最初からこの曲で始める
        trackIndex = fixedIndex
        return
      }
      switchPending = true
      if (stopTimer !== 0) return // フェードアウトの途中：止まったところで差し替える
      if (!audio.paused) {
        fadeOut()
        return
      }
      applyPendingSwitch()
      if (wanted) scheduleStart()
    },
  }
}

const sanctuaryTrack = createHtmlBgm(SANCTUARY_TRACK_URLS, SANCTUARY_BGM_BASE_VOLUMES)
const learningBookTrack = createHtmlBgm(LEARNING_BOOK_TRACK_URLS, LEARNING_BOOK_BGM_BASE_VOLUMES)

export function syncSanctuaryBgm(active: boolean, enabled: boolean, bgmVolume = DEFAULT_BGM_VOLUME, choice?: SanctuaryBgmChoice, glide?: number) {
  // 曲の選択を先に反映し、鳴らし始める曲を選んだ曲にする
  if (choice !== undefined) {
    const index = SANCTUARY_BGM_TRACKS.findIndex((track) => track.id === choice)
    sanctuaryTrack.choose(index >= 0 ? index : null)
  }
  sanctuaryTrack.sync(active, enabled, bgmVolume, glide)
}

export function syncLearningBookBgm(active: boolean, enabled: boolean, bgmVolume = DEFAULT_BGM_VOLUME) {
  learningBookTrack.sync(active, enabled, bgmVolume)
}

export function updateBgmVolume(bgmVolume: number) {
  const normalized = normalizeBgmVolume(bgmVolume)
  sanctuaryTrack.applyVolume(normalized)
  learningBookTrack.applyVolume(normalized)
  activeScoreGains.forEach(({ context: scoreContext, gain, base }) => {
    const now = scoreContext.currentTime
    gain.gain.cancelScheduledValues(now)
    gain.gain.setTargetAtTime(bgmOutputGain(normalized, base), now, 0.08)
  })
}

export function unlockBackgroundAudio() {
  sanctuaryTrack.playIfWanted()
  learningBookTrack.playIfWanted()
}

export function resumeBackgroundAudio() {
  // iPhone では、着信などで 'interrupted'（中断）になっていることもある
  if (sharedContext && sharedContext.state !== 'running' && sharedContext.state !== 'closed') void sharedContext.resume().catch(() => {})
  unlockBackgroundAudio()
}

export function playBookSound(enabled: boolean, kind: 'take' | 'turn') {
  if (!enabled) return
  const audio = new Audio(kind === 'take' ? bookTakeUrl : bookPageTurnUrl)
  audio.preload = 'auto'
  audio.volume = kind === 'take' ? 0.72 : 0.6
  void audio.play().catch(() => {})
}

// すみかの「＋」メニューの効果音。ファイルを使わずに合成する。
// 開く：風が回り上がる音に合わせて、行き先が一つずつ「ぽん」と飛び出す（画面の出現間隔60msに合わせる）。
// 閉じる：風が吸い込まれるように下がり、音も下がって「＋」に収まる。
export function playPlaceMenuSound(enabled: boolean, kind: 'open' | 'close', count = 3) {
  if (!enabled) return
  const ctx = context()
  const now = ctx.currentTime + 0.01
  const open = kind === 'open'
  const master = ctx.createGain()
  // 開く音・閉じる音とも、さらに約7割に下げた（1.5 / 1.6 → 1.05 / 1.12 → 0.74 / 0.78）
  master.gain.value = open ? 0.74 : 0.78
  master.connect(ctx.destination)

  // 風切り音（帯域を絞ったノイズを掃引し、左右にも少し流して回転感を出す）
  const length = open ? 0.46 : 0.32
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let index = 0; index < samples.length; index += 1) samples[index] = Math.random() * 2 - 1
  const noise = ctx.createBufferSource()
  noise.buffer = buffer
  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.Q.value = 1.8
  band.frequency.setValueAtTime(open ? 520 : 2900, now)
  band.frequency.exponentialRampToValueAtTime(open ? 3400 : 420, now + length * 0.9)
  const airGain = ctx.createGain()
  airGain.gain.setValueAtTime(0.0001, now)
  airGain.gain.exponentialRampToValueAtTime(open ? 0.2 : 0.16, now + (open ? 0.07 : 0.04))
  airGain.gain.exponentialRampToValueAtTime(0.0001, now + length)
  const pan = ctx.createStereoPanner()
  pan.pan.setValueAtTime(open ? -0.45 : 0.45, now)
  pan.pan.linearRampToValueAtTime(open ? 0.45 : -0.35, now + length)
  noise.connect(band)
  band.connect(airGain)
  airGain.connect(pan)
  pan.connect(master)
  noise.start(now)
  noise.stop(now + length + 0.02)

  // 行き先の「ぽん」。開くときは上がる音階、閉じるときは下がる音階
  const scale = [659.25, 783.99, 987.77, 1174.66, 1318.51, 1567.98]
  const pops = open ? Math.max(1, Math.min(count, scale.length)) : 3
  for (let index = 0; index < pops; index += 1) {
    const note = open ? scale[index] : [1174.66, 880, 587.33][index]
    const frequency = tune(note)
    const at = now + (open ? 0.1 + index * 0.06 : index * 0.05)
    const tone = ctx.createOscillator()
    const toneGain = ctx.createGain()
    tone.type = 'sine'
    tone.frequency.setValueAtTime(frequency * (open ? 0.72 : 1.18), at)
    tone.frequency.exponentialRampToValueAtTime(frequency, at + 0.045)
    toneGain.gain.setValueAtTime(0.0001, at)
    toneGain.gain.exponentialRampToValueAtTime(open ? 0.14 : 0.09, at + 0.012)
    toneGain.gain.exponentialRampToValueAtTime(0.0001, at + (open ? 0.3 : 0.18))
    tone.connect(toneGain)
    toneGain.connect(master)
    tone.start(at)
    tone.stop(at + 0.34)
    if (open) bell(ctx, master, note * 2, at + 0.02, 0.5, 0.035)
  }
  // 閉じたあと、「＋」に収まる小さな低い音
  if (!open) {
    const at = now + 0.2
    const thud = ctx.createOscillator()
    const thudGain = ctx.createGain()
    thud.type = 'sine'
    const low = tune(246.94)
    thud.frequency.setValueAtTime(low * 1.6, at)
    thud.frequency.exponentialRampToValueAtTime(low, at + 0.1)
    thudGain.gain.setValueAtTime(0.0001, at)
    thudGain.gain.exponentialRampToValueAtTime(0.12, at + 0.01)
    thudGain.gain.exponentialRampToValueAtTime(0.0001, at + 0.16)
    thud.connect(thudGain)
    thudGain.connect(master)
    thud.start(at)
    thud.stop(at + 0.2)
  }
  window.setTimeout(() => master.disconnect(), 1400)
}

// ズーム専用の効果音。BGMのAudio要素・GainNodeとは独立させ、BGMを止めずに重ねる。
export function playSceneJourneySound(enabled: boolean) {
  if (!enabled) return
  if (!sceneJourneyAudio) {
    sceneJourneyAudio = new Audio(SCENE_JOURNEY_SOUND_URL)
    sceneJourneyAudio.preload = 'auto'
    // -24.9 LUFSの素材を、デフォルトのすみかBGMと同程度の聴こえ方にそろえる。
    sceneJourneyAudio.volume = 0.55
  }
  const audio = sceneJourneyAudio
  if (!audio.paused) audio.pause()
  try {
    audio.currentTime = 0
  } catch {
    // メタデータの到着前でもplayから再生を開始できる。
  }
  void audio.play().catch(() => {})
}

// すみかでエコー（卵・エコー・銀灰のドラゴン）にふれたときの効果音。ファイルを使わずに合成する。
// 光がにじむ演出に合わせて、やわらかい鈴の音と、ふわっとした空気の音を重ねる。
// 続けてふれても同じ音にならないよう、音の高さを少しずつ変える。
export type CompanionTouchSound = 'echo' | 'egg' | 'dragon' | 'sleepy'
let companionTouchStep = 0

function softAir(ctx: AudioContext, destination: AudioNode, at: number, length: number, from: number, to: number, volume: number) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let index = 0; index < samples.length; index += 1) samples[index] = Math.random() * 2 - 1
  const noise = ctx.createBufferSource()
  noise.buffer = buffer
  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.Q.value = 1.1
  band.frequency.setValueAtTime(from, at)
  band.frequency.exponentialRampToValueAtTime(to, at + length * 0.85)
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(volume, at + length * 0.25)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
  noise.connect(band)
  band.connect(gain)
  gain.connect(destination)
  noise.start(at)
  noise.stop(at + length + 0.02)
}

// from から to へすべる、丸い音。耳に残る to の高さを、流れている BGM に合わせる
function softPop(ctx: AudioContext, destination: AudioNode, at: number, from: number, to: number, length: number, volume: number) {
  const fit = tune(to) / to
  const tone = ctx.createOscillator()
  const gain = ctx.createGain()
  tone.type = 'sine'
  tone.frequency.setValueAtTime(from * fit, at)
  tone.frequency.exponentialRampToValueAtTime(to * fit, at + length * 0.6)
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.008)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
  tone.connect(gain)
  gain.connect(destination)
  tone.start(at)
  tone.stop(at + length + 0.03)
}

// 生命力に応じた音の明るさ。元気なほど高く明るい長調の響き、弱るほど低くこもった短調の響きにする。
// 3：76〜100（元気いっぱい） 2：51〜75（元気） 1：26〜50（少し元気がない） 0：0〜25（元気がない）
function companionMood(vitality?: number) {
  if (vitality === undefined || !Number.isFinite(vitality)) return 2
  if (vitality >= 76) return 3
  if (vitality >= 51) return 2
  if (vitality >= 26) return 1
  return 0
}

// エコーにふれたときの音。いちばん上の段階（生命力76以上）は、やわらかい「ぽわん」と、きらめく二つの鈴。
// 生命力が下がるにつれて、半音ずつ低く（0近くでは1オクターブあまり下まで）、こもって、響きが長く残るようになり、
// 鈴の重なりも明るい響きからさびしい響きへと変わる（高さは、いつも流れている BGM に合わせる）。さらに弱ると、揺らぐ鈴と、
// ゆっくり沈んでいく震える音が混ざって、不気味になっていく（生命力0は、寝息のような音：'sleepy'）。
function playEchoTouchSound(ctx: AudioContext, now: number, step: number, vitality?: number) {
  const value = vitality === undefined || !Number.isFinite(vitality) ? 100 : Math.min(100, Math.max(0, vitality))
  // 弱り具合：0（76以上）〜 1（生命力1）
  const weak = value >= 76 ? 0 : Math.min(1, (76 - value) / 75)
  const drop = 2 ** (-Math.round(14 * weak ** 1.1) / 12)
  const master = ctx.createGain()
  master.gain.value = 1.35 - 0.2 * weak
  const tone = ctx.createBiquadFilter()
  tone.type = 'lowpass'
  tone.frequency.value = 12000 * 2 ** (-3.2 * weak)
  tone.Q.value = 0.4 + 1.6 * weak * weak
  const echo = ctx.createDelay(0.6)
  echo.delayTime.value = 0.13 + 0.15 * weak
  const echoGain = ctx.createGain()
  echoGain.gain.value = 0.16 + 0.14 * weak
  // 弱っているほど、響きがうつろに何度も返ってくる
  const feedback = ctx.createGain()
  feedback.gain.value = 0.32 * weak
  master.connect(tone)
  tone.connect(ctx.destination)
  tone.connect(echo)
  echo.connect(echoGain)
  echoGain.connect(ctx.destination)
  echo.connect(feedback)
  feedback.connect(echo)

  // 元気なうちは長調のペンタトニック、弱ってくると短調のペンタトニックから、ふれるたびに少しずつ違う高さを選ぶ
  const major = [523.25, 587.33, 659.25, 783.99, 880]
  const minor = [440, 523.25, 587.33, 659.25, 783.99]
  const root = (weak < 0.33 ? major : minor)[step % 5] * drop
  const second = weak < 0.3 ? root * 3 : weak < 0.6 ? root * 2 * 1.1892 : root * 2 * 1.4142

  softAir(ctx, master, now, 0.36 + 0.3 * weak, 900 * 2 ** (-1.2 * weak), 900 * 2 ** (-1.2 * weak) * (2.9 - 2.3 * weak), 0.045 + 0.01 * weak)
  softPop(ctx, master, now, 420 * drop, 620 * drop * (1 - 0.45 * weak), 0.14 + 0.1 * weak, 0.09 - 0.02 * weak)
  bell(ctx, master, root * 2, now + 0.04 + 0.03 * weak, 0.6 + 0.7 * weak, 0.045 - 0.008 * weak)
  bell(ctx, master, second, now + 0.12 + 0.08 * weak, 0.5 + 0.6 * weak, 0.026 - 0.004 * weak, weak < 0.6 ? 1 : 1.004)
  if (weak > 0.33) {
    // 少しずれた高さの鈴を重ねて、響きを揺らがせる
    bell(ctx, master, root * 2, now + 0.05 + 0.03 * weak, 0.9 + 0.5 * weak, 0.012 + 0.012 * (weak - 0.33) / 0.67, 1.013)
  }
  if (weak > 0.55) {
    // ゆっくり沈んでいく、震える低い音
    const amount = (weak - 0.55) / 0.45
    const at = now + 0.1
    const length = 1.2 + 0.4 * amount
    const ghost = ctx.createOscillator()
    const ghostGain = ctx.createGain()
    const wobble = ctx.createOscillator()
    const wobbleDepth = ctx.createGain()
    ghost.type = 'sine'
    ghost.frequency.setValueAtTime(tune(root), at)
    ghost.frequency.exponentialRampToValueAtTime(tune(root) * 0.89, at + length)
    wobble.type = 'sine'
    wobble.frequency.value = 5.2
    wobbleDepth.gain.value = root * (0.006 + 0.014 * amount)
    wobble.connect(wobbleDepth)
    wobbleDepth.connect(ghost.frequency)
    ghostGain.gain.setValueAtTime(0.0001, at)
    ghostGain.gain.exponentialRampToValueAtTime(0.008 + 0.018 * amount, at + 0.28)
    ghostGain.gain.exponentialRampToValueAtTime(0.0001, at + length)
    ghost.connect(ghostGain)
    ghostGain.connect(master)
    ghost.start(at)
    wobble.start(at)
    ghost.stop(at + length + 0.05)
    wobble.stop(at + length + 0.05)
  }
  window.setTimeout(() => {
    master.disconnect()
    tone.disconnect()
    feedback.disconnect()
    echoGain.disconnect()
  }, 3600)
}

// 作業用画面から戻るときの、丸くやわらかい一音（木琴を毛糸のばちでたたいたような音）。
// 立ち上がりをゆるめ、倍音はうすく先に消えるようにして、耳に刺さる高い成分を出さない
function softMallet(ctx: AudioContext, destination: AudioNode, frequency: number, at: number, duration: number, volume: number) {
  for (const [ratio, level, length] of [[1, 1, duration], [2, 0.1, duration * 0.4]]) {
    const tone = ctx.createOscillator()
    const gain = ctx.createGain()
    tone.type = 'sine'
    tone.frequency.value = tune(frequency) * ratio
    gain.gain.setValueAtTime(0, at)
    gain.gain.linearRampToValueAtTime(volume * level, at + 0.03)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
    tone.connect(gain)
    gain.connect(destination)
    tone.start(at)
    tone.stop(at + length + 0.05)
  }
}

// 作業用画面から戻るとき：ドット絵のエコーが振り向いて笑顔になるのに合わせて、「ぽろろん…」とやさしく鳴る（smileAt 秒後）。
// 2026年12月：前の音（1046〜2093Hz の鈴）は高くて耳に痛いとのことで、1オクターブ以上低い音に作り直した
// level：スリープ画面で音量を下げているときは、そのぶん小さくする（0〜1）
export function playWorkScreenReturnSound(enabled: boolean, smileAt: number, level = 1) {
  if (!enabled) return
  let ctx: AudioContext
  try { ctx = context() } catch { return }
  const now = ctx.currentTime + 0.01
  const master = ctx.createGain()
  master.gain.value = 1.2 * level
  // 高い成分を削って丸くし、うすい響きを一つだけ重ねる
  const tone = ctx.createBiquadFilter()
  tone.type = 'lowpass'
  tone.frequency.value = 1500
  tone.Q.value = 0.3
  const echo = ctx.createDelay(0.5)
  echo.delayTime.value = 0.19
  const echoGain = ctx.createGain()
  echoGain.gain.value = 0.18
  master.connect(tone)
  tone.connect(ctx.destination)
  tone.connect(echo)
  echo.connect(echoGain)
  echoGain.connect(ctx.destination)
  // ソ・ド・ミ（スマホの小さなスピーカーでも聞こえる、いちばん低めの高さ）
  ;[392, 523.25, 659.25].forEach((frequency, index) => {
    softMallet(ctx, master, frequency, now + smileAt + index * 0.12, 0.9 + index * 0.25, 0.085 - index * 0.015)
  })
  window.setTimeout(() => {
    master.disconnect()
    tone.disconnect()
    echoGain.disconnect()
  }, 2600)
}

// スリープモードの宝箱をもらったとき：作業のじゃまをしない、低めでやわらかい「ぽろろろん」（作業用画面から戻る音と同じ音色）
export function playWorkTreasureSound(enabled: boolean, level = 1) {
  if (!enabled) return
  let ctx: AudioContext
  try { ctx = context() } catch { return }
  const now = ctx.currentTime + 0.05
  const master = ctx.createGain()
  master.gain.value = 1.2 * level
  const tone = ctx.createBiquadFilter()
  tone.type = 'lowpass'
  tone.frequency.value = 1500
  tone.Q.value = 0.3
  master.connect(tone)
  tone.connect(ctx.destination)
  // ド・ミ・ソ・ド、少しおいて、ミとソを重ねる
  ;[[261.63, 0], [329.63, 0.13], [392, 0.26], [523.25, 0.39], [659.25, 0.78], [392, 0.78]].forEach(([frequency, at]) => {
    softMallet(ctx, master, frequency, now + at, at < 0.7 ? 0.8 : 1.6, 0.07)
  })
  window.setTimeout(() => {
    master.disconnect()
    tone.disconnect()
  }, 3400)
}

export function playCompanionTouchSound(enabled: boolean, kind: CompanionTouchSound, vitality?: number) {
  if (!enabled) return
  let ctx: AudioContext
  try { ctx = context() } catch { return }
  const now = ctx.currentTime + 0.01
  if (kind === 'echo') {
    playEchoTouchSound(ctx, now, companionTouchStep++, vitality)
    return
  }
  const mood = kind === 'egg' ? 2 : companionMood(vitality)
  const master = ctx.createGain()
  // 何度もふれる音なので、「＋」メニューの音のおよそ半分の大きさにする（弱っているときは少し小さく）
  master.gain.value = [1.15, 1.25, 1.35, 1.45][mood]
  // 弱っているほど高い音を削って、こもった響きにする
  const tone = ctx.createBiquadFilter()
  tone.type = 'lowpass'
  tone.frequency.value = [1500, 3000, 12000, 16000][mood]
  tone.Q.value = 0.4
  // 少し広がりのある響きにする（短い遅延を薄く重ねる）。元気なほど明るく広がる
  const echo = ctx.createDelay(0.5)
  echo.delayTime.value = mood === 0 ? 0.2 : 0.13
  const echoGain = ctx.createGain()
  echoGain.gain.value = [0.22, 0.17, 0.16, 0.2][mood]
  master.connect(tone)
  tone.connect(ctx.destination)
  tone.connect(echo)
  echo.connect(echoGain)
  echoGain.connect(ctx.destination)
  const step = companionTouchStep++
  // 元気なときは長調のペンタトニック（ど・れ・み・そ・ら）、弱っているときは短調のペンタトニック（ら・ど・れ・み・そ）から、
  // ふれるたびに少しずつ違う高さを選ぶ
  const major = [523.25, 587.33, 659.25, 783.99, 880]
  const minor = [440, 523.25, 587.33, 659.25, 783.99]
  const scale = mood >= 2 ? major : minor
  const root = scale[step % scale.length]
  const MAJOR_THIRD = 1.2599
  const MINOR_THIRD = 1.1892

  if (kind === 'egg') {
    // 卵の殻を指でたたく「コン」と、内側からの小さなきらめき
    softPop(ctx, master, now, 820, 540, 0.12, 0.16)
    softPop(ctx, master, now + 0.004, 2400, 1900, 0.04, 0.035)
    bell(ctx, master, root * 2, now + 0.09, 0.55, 0.028)
  } else if (kind === 'sleepy') {
    // 眠っているあいだは、寝息のような空気の音と、低く小さな鈴（短調）だけ
    softAir(ctx, master, now, 0.7, 340, 820, 0.05)
    bell(ctx, master, root / 2, now + 0.12, 1, 0.035)
    bell(ctx, master, root / 2 * MINOR_THIRD, now + 0.3, 0.9, 0.014)
  } else if (kind === 'dragon') {
    if (mood === 3) {
      // 元気いっぱい：大きく持ち上がる空気の音に、明るい長三和音の鈴と高いきらめき
      softAir(ctx, master, now, 0.46, 380, 2400, 0.075)
      softPop(ctx, master, now, 320, 560, 0.16, 0.1)
      bell(ctx, master, root, now + 0.05, 0.85, 0.05)
      bell(ctx, master, root * MAJOR_THIRD, now + 0.11, 0.8, 0.036)
      bell(ctx, master, root * 1.5, now + 0.17, 0.8, 0.034)
      bell(ctx, master, root * 2, now + 0.26, 0.6, 0.018)
    } else if (mood === 2) {
      // 元気：ふわっと持ち上がる空気の音に、あたたかい和音の鈴
      softAir(ctx, master, now, 0.42, 300, 1500, 0.07)
      softPop(ctx, master, now, 300, 430, 0.16, 0.09)
      bell(ctx, master, root, now + 0.05, 0.8, 0.05)
      bell(ctx, master, root * 1.5, now + 0.13, 0.75, 0.035)
    } else {
      // 少し元気がない：持ち上がりきらない空気の音と、低めの短調の鈴
      softAir(ctx, master, now, 0.5, 260, 900, 0.06)
      softPop(ctx, master, now, 280, 250, 0.18, 0.08)
      bell(ctx, master, root / 2, now + 0.06, 1, 0.048)
      bell(ctx, master, root / 2 * MINOR_THIRD, now + 0.2, 0.9, 0.026)
    }
  }
  window.setTimeout(() => {
    master.disconnect()
    tone.disconnect()
    echoGain.disconnect()
  }, 2400)
}

// 芝生の学びの書にふれたときの音。持ち上がる小さな「ぽふ」と、パタンと落ちる革の音、舞い上がるホコリの「ふわぁ」。
// きれいになった本のときは、ホコリの音の代わりに小さな鈴を鳴らす。
// 本が落ちる時刻は、Sanctuary.tsx の動き（920ms の 55％）に合わせる。演出が「静止」のときは、すぐに落ちる音だけ鳴らす。
// 返す関数を呼ぶと、まだ鳴っていない着地の音（パタンとホコリ）を止める（跳ねている途中でもう一度ふれたとき用）。
export function playStoryBookTouchSound(enabled: boolean, reduced = false, clean = false): (() => void) | null {
  if (!enabled) return null
  let ctx: AudioContext
  try { ctx = context() } catch { return null }
  const now = ctx.currentTime + 0.01
  const master = ctx.createGain()
  master.gain.value = 1.2
  master.connect(ctx.destination)
  const landingBus = ctx.createGain()
  landingBus.connect(master)
  const land = now + (reduced ? 0 : 0.49)
  if (!reduced) {
    // 持ち上がる：小さく軽い「ぽふ」と、表紙をなでる紙のこすれ
    softPop(ctx, master, now, 300, 210, 0.11, 0.05)
    softAir(ctx, master, now, 0.16, 2600, 3600, 0.012)
  }
  // 落ちる：低く鈍い革の「パタン」
  softPop(ctx, landingBus, land, 170, 72, 0.22, 0.17)
  softPop(ctx, landingBus, land + 0.003, 520, 260, 0.06, 0.03)
  if (clean) {
    bell(ctx, landingBus, 1046.5, land + 0.06, 0.7, 0.022)
    bell(ctx, landingBus, 1318.51, land + 0.14, 0.6, 0.014)
  } else {
    // 舞い上がるホコリ：こもった空気の音が、ふわっと広がって消える
    softAir(ctx, landingBus, land + 0.01, 0.62, 950, 360, 0.055)
    softAir(ctx, landingBus, land + 0.05, 0.42, 2300, 1300, 0.016)
  }
  window.setTimeout(() => master.disconnect(), 2200)
  return () => {
    const at = ctx.currentTime
    landingBus.gain.cancelScheduledValues(at)
    landingBus.gain.setValueAtTime(landingBus.gain.value, at)
    landingBus.gain.linearRampToValueAtTime(0, at + 0.02)
  }
}

// 効果音をいま鳴らせるか。ページを開いてからまだ一度もふれていないと、iPhone などでは鳴らせない（タップのあとなら鳴らせる）
export async function soundUnlocked(timeoutMs = 350): Promise<boolean> {
  let ctx: AudioContext
  try { ctx = context() } catch { return false }
  if (ctx.state === 'running') return true
  await Promise.race([ctx.resume().catch(() => {}), new Promise((resolve) => window.setTimeout(resolve, timeoutMs))])
  return (ctx.state as AudioContextState) === 'running'
}

// 竜の影（DragonShadow.tsx）が庭をわたるときの音。遠くの風と、大きな翼が空気を押す「ふわっ」だけ。
// 高さのない空気の音なので、BGM の音階とはぶつからない。まだ音を出せない画面（一度もふれていない）では、鳴らさずに終わる。
// 翼を打ちおろす時刻は、src/lib/dragon-shadow.ts の flap に合わせる
export function playDragonShadowSound(enabled: boolean) {
  if (!enabled) return
  const asked = performance.now()
  void soundUnlocked().then((ready) => {
    if (!ready) return
    const ctx = context()
    const start = ctx.currentTime + 0.02
    const late = (performance.now() - asked) / 1000
    const at = (seconds: number) => Math.max(start, start + seconds - late)
    const master = ctx.createGain()
    master.gain.value = 1.1
    master.connect(ctx.destination)
    softAir(ctx, master, at(0.5), 3.9, 240, 430, 0.022)
    softAir(ctx, master, at(2.02), 0.62, 380, 130, 0.075)
    softAir(ctx, master, at(2.06), 0.40, 1500, 700, 0.010)
    softAir(ctx, master, at(3.0), 1.3, 620, 210, 0.050)
    softAir(ctx, master, at(3.92), 0.60, 330, 120, 0.040)
    window.setTimeout(() => master.disconnect(), 6000)
  })
}

// ゆっくり立ち上がって消える、あたたかい和音の下支え
function warmPad(ctx: AudioContext, destination: AudioNode, frequency: number, at: number, length: number, volume: number) {
  const tone = ctx.createOscillator()
  const filter = ctx.createBiquadFilter()
  const gain = ctx.createGain()
  tone.type = 'triangle'
  tone.frequency.setValueAtTime(tune(frequency), at)
  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(1800, at)
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.06)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
  tone.connect(filter)
  filter.connect(gain)
  gain.connect(destination)
  tone.start(at)
  tone.stop(at + length + 0.05)
}

// 学びのページを与えて、エコーの生命力が上がるときの「獲得」の効果音。
// 数値が上がっていくあいだは、きらめきが音階を駆けのぼり、上がりきったところで明るい長三和音を鳴らして、
// きらきらした余韻で締める。countMs は数値が上がりきるまでの時間（生命力カードの数字の動きに合わせる）。
export function playVitalityRiseSound(enabled: boolean, countMs = 1500) {
  if (!enabled) return
  let ctx: AudioContext
  try { ctx = context() } catch { return }
  const now = ctx.currentTime + 0.02
  const count = Math.max(0, countMs) / 1000
  const master = ctx.createGain()
  master.gain.value = 1.5
  const echo = ctx.createDelay(0.5)
  echo.delayTime.value = 0.16
  const echoGain = ctx.createGain()
  echoGain.gain.value = 0.2
  master.connect(ctx.destination)
  master.connect(echo)
  echo.connect(echoGain)
  echoGain.connect(ctx.destination)

  // ① 光が満ちていく空気の音と、だんだん速く駆けのぼるきらめき（ペンタトニック）
  if (count >= 0.3) {
    softAir(ctx, master, now, count + 0.25, 350, 3600, 0.04)
    const climb = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98]
    climb.forEach((frequency, index) => {
      const progress = Math.pow(index / climb.length, 0.8)
      bell(ctx, master, frequency, now + 0.04 + progress * count * 0.92, 0.42, 0.018 + index * 0.0022)
    })
  }

  // ①' エコーの体が「ぷわん」とふくらむのに合わせて、だんだん高く・強くなるふくらみの音（演出の4回のふくらみと同じ間合い）
  if (count >= 0.3) {
    ;[[0.12, 196, 294], [0.38, 220, 330], [0.64, 247, 370], [0.88, 262, 415]].forEach(([at, from, to], index) => {
      const start = now + count * at - 0.07
      softPop(ctx, master, start, from, to, 0.34, 0.05 + index * 0.012)
      softAir(ctx, master, start, 0.3, 500 + index * 180, 1800 + index * 420, 0.022 + index * 0.004)
    })
  }

  // ② 上がりきったところで、短い上昇の装飾音から、明るい「獲得」の和音へ
  const hit = now + count
  ;[783.99, 1046.5, 1318.51].forEach((frequency, index) => bell(ctx, master, frequency, hit - 0.12 + index * 0.04, 0.35, 0.03))
  ;[523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => bell(ctx, master, frequency, hit + 0.02 + index * 0.012, 1.7, [0.052, 0.042, 0.04, 0.046][index]))
  warmPad(ctx, master, 261.63, hit, 1.9, 0.035)
  warmPad(ctx, master, 392, hit + 0.01, 1.7, 0.024)
  softAir(ctx, master, hit, 0.6, 1800, 6400, 0.03)

  // ③ 和音のあとに、高いきらめきを少しずつ散らす
  ;[2093, 2637.02, 3135.96, 2349.32, 3520, 2793.83].forEach((frequency, index) => {
    bell(ctx, master, frequency, hit + 0.16 + index * 0.11 + Math.random() * 0.04, 0.55, 0.016 - index * 0.0015)
  })

  window.setTimeout(() => {
    master.disconnect()
    echoGain.disconnect()
  }, (count + 3.2) * 1000)
}

// チャットルームの効果音。ファイルを使わずに合成する。
// open：ルームを開く・別のルームへ移る
//（open と back は、右下のチャットのボタンでも使う。public/meguru/floating-chat.js の playSound に同じ音があるので、変えるときは両方をそろえる）
// back：ルーム一覧へ戻る・すみかへ戻る（空気が下がって、小さく収まる）
// send：メッセージや投票を送る（ふわっと飛んでいく音）
// react：絵文字リアクション（ごく小さなきらめき）
export type SalonRoomSound = 'open' | 'back' | 'send' | 'react'

export function playSalonRoomSound(enabled: boolean, kind: SalonRoomSound) {
  if (!enabled) return
  let ctx: AudioContext
  try { ctx = context() } catch { return }
  const now = ctx.currentTime + 0.01
  const master = ctx.createGain()
  // 何度も押す音なので、エコーにふれたときの音と同じくらいの大きさにする
  master.gain.value = 1.7
  master.connect(ctx.destination)

  if (kind === 'open') {
    // ルームをえらんだとき：扉がすっと開くような空気の音と、やわらかく低い「とっ」だけ。
    // 明るい鈴の「ポロん」は鳴らさない（どのルームでも同じ、控えめな音）
    softAir(ctx, master, now, 0.3, 700, 2600, 0.05)
    softPop(ctx, master, now + 0.02, 300, 400, 0.1, 0.07)
  } else if (kind === 'back') {
    softAir(ctx, master, now, 0.26, 2200, 600, 0.045)
    softPop(ctx, master, now + 0.03, 660, 440, 0.13, 0.08)
    bell(ctx, master, 587.33, now + 0.1, 0.45, 0.026)
  } else if (kind === 'send') {
    softAir(ctx, master, now, 0.18, 1200, 4200, 0.04)
    softPop(ctx, master, now, 600, 1100, 0.09, 0.08)
    bell(ctx, master, 1318.51, now + 0.08, 0.4, 0.028)
  } else {
    softPop(ctx, master, now, 1400, 1800, 0.06, 0.045)
    bell(ctx, master, 1760, now + 0.02, 0.3, 0.018)
  }
  window.setTimeout(() => master.disconnect(), 1500)
}
