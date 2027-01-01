import { tune } from '@/lib/sound-key'
import learningBookOpenUrl from '@/assets/audio/learning-book-open.mp3'

let audioContext: AudioContext | null = null
let masterGain: GainNode | null = null
let soundVolume = 1
const MASTER_BOOST = 2

const normalizedVolume = (value: number) => Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1

// 途中で消せるように、続きの音をまとめて通す口（playEchoToBook が、音を置くあいだだけ使う）
let bundle: GainNode | null = null

const getMaster = (context: AudioContext) => {
  if (bundle) return bundle
  if (!masterGain) {
    masterGain = context.createGain()
    masterGain.gain.value = soundVolume * MASTER_BOOST
    masterGain.connect(context.destination)
  }
  return masterGain
}

export function setSoundVolume(value: number) {
  soundVolume = normalizedVolume(value)
  if (!audioContext || !masterGain) return
  const now = audioContext.currentTime
  masterGain.gain.cancelScheduledValues(now)
  masterGain.gain.value = soundVolume * MASTER_BOOST
}

const getContext = () => {
  if (!audioContext) audioContext = new AudioContext()
  if (audioContext.state === 'suspended') void audioContext.resume()
  return audioContext
}

// 高さは、流れている BGM に合わせる
function tone(context: AudioContext, frequency: number, start: number, duration: number, volume = 0.04, wave: OscillatorType = 'sine', attack = 0.025) {
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  oscillator.type = wave
  oscillator.frequency.setValueAtTime(tune(frequency), start)
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(volume, start + attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
  oscillator.connect(gain)
  gain.connect(getMaster(context))
  oscillator.start(start)
  oscillator.stop(start + duration + 0.05)
}

// 学びのページを操作するときの効果音に使う、高さが動く短い音（行き着く高さを BGM に合わせる）
function glide(context: AudioContext, from: number, to: number, start: number, duration: number, volume = 0.04, wave: OscillatorType = 'sine') {
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  oscillator.type = wave
  const fit = tune(to) / to
  oscillator.frequency.setValueAtTime(from * fit, start)
  oscillator.frequency.exponentialRampToValueAtTime(to * fit, start + duration * 0.7)
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.006)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
  oscillator.connect(gain)
  gain.connect(getMaster(context))
  oscillator.start(start)
  oscillator.stop(start + duration + 0.03)
}

// 紙がこすれる・めくれる音（帯域を動かした雑音）
let noiseBuffer: AudioBuffer | null = null
function hiss(context: AudioContext, start: number, duration: number, from: number, to: number, volume = 0.03, q = 0.9, filterType: BiquadFilterType = 'bandpass', attack = Math.min(0.03, duration * 0.3)) {
  if (!noiseBuffer || noiseBuffer.sampleRate !== context.sampleRate) {
    noiseBuffer = context.createBuffer(1, Math.floor(context.sampleRate * 0.8), context.sampleRate)
    const data = noiseBuffer.getChannelData(0)
    for (let index = 0; index < data.length; index += 1) data[index] = Math.random() * 2 - 1
  }
  const source = context.createBufferSource()
  const filter = context.createBiquadFilter()
  const gain = context.createGain()
  source.buffer = noiseBuffer
  filter.type = filterType
  filter.Q.value = q
  filter.frequency.setValueAtTime(from, start)
  filter.frequency.exponentialRampToValueAtTime(to, start + duration * 0.85)
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(volume, start + attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
  source.connect(filter)
  filter.connect(gain)
  gain.connect(getMaster(context))
  source.start(start)
  source.stop(start + Math.min(0.79, duration + 0.02))
}

function bell(context: AudioContext, frequency: number, start: number, duration: number, volume = 0.025) {
  tone(context, frequency, start, duration, volume, 'sine', 0.008)
  tone(context, frequency * 2, start, duration * 0.58, volume * 0.2, 'sine', 0.006)
}

function openingSweep(context: AudioContext, start: number) {
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  oscillator.type = 'triangle'
  oscillator.frequency.setValueAtTime(105, start)
  oscillator.frequency.exponentialRampToValueAtTime(48, start + 0.8)
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(0.022, start + 0.16)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.9)
  oscillator.connect(gain)
  gain.connect(getMaster(context))
  oscillator.start(start)
  oscillator.stop(start + 0.95)

  const length = Math.floor(context.sampleRate * 1.15)
  const buffer = context.createBuffer(1, length, context.sampleRate)
  const channel = buffer.getChannelData(0)
  for (let index = 0; index < length; index += 1) channel[index] = Math.random() * 2 - 1
  const noise = context.createBufferSource()
  const filter = context.createBiquadFilter()
  const noiseGain = context.createGain()
  noise.buffer = buffer
  filter.type = 'bandpass'
  filter.frequency.setValueAtTime(420, start)
  filter.frequency.exponentialRampToValueAtTime(1850, start + 1.05)
  filter.Q.value = 0.75
  noiseGain.gain.setValueAtTime(0.0001, start)
  noiseGain.gain.linearRampToValueAtTime(0.012, start + 0.48)
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, start + 1.12)
  noise.connect(filter)
  filter.connect(noiseGain)
  noiseGain.connect(getMaster(context))
  noise.start(start)
  noise.stop(start + 1.15)
}

function playOpeningScore(context: AudioContext, now: number) {
  // An original two-part miniature: an unresolved murmur, then a luminous answer.
  tone(context, 73.42, now, 2.25, 0.018, 'sine', 0.3)
  tone(context, 146.83, now + 0.06, 2.05, 0.009, 'triangle', 0.35)
  const murmur = [293.66, 349.23, 440, 415.3, 523.25]
  murmur.forEach((note, index) => bell(context, note, now + 0.16 + index * 0.29, 0.72, 0.017 + index * 0.001))
  openingSweep(context, now + 1.45)
  tone(context, 82.41, now + 2.5, 1.65, 0.022, 'sine', 0.008)

  const reveal = [
    { note: 440, at: 2.55, length: 0.72 },
    { note: 587.33, at: 2.79, length: 0.74 },
    { note: 739.99, at: 3.04, length: 0.85 },
    { note: 659.25, at: 3.34, length: 0.7 },
    { note: 880, at: 3.68, length: 1.3 },
  ]
  reveal.forEach(({ note, at, length }, index) => {
    bell(context, note, now + at, length, index === reveal.length - 1 ? 0.029 : 0.024)
    tone(context, note / 2, now + at, length * 0.9, 0.007, 'triangle', 0.018)
  })
  ;[146.83, 220, 293.66, 369.99, 587.33].forEach((note, index) => {
    tone(context, note, now + 4.48 + index * 0.025, 1.85, index < 2 ? 0.012 : 0.016, index < 2 ? 'triangle' : 'sine', 0.035)
  })
  ;[1174.66, 1479.98, 1760].forEach((note, index) => bell(context, note, now + 5.12 + index * 0.36, 1.15, 0.012))
}

// 学びのページを操作するときの効果音の種類
//  tap：ふつうのボタン（木を軽くたたく「とっ」）  select：一覧からページを選ぶ（紙がすべる音と小さな鈴）
//  filter：絞り込みの切り替え（小さな「かちっ」）  card：段階のページをひらく（紙がめくれて、鈴が上がる）
//  flip：読む段階を切り替える（ページをめくる）  reveal / hide：重要な言葉の付箋をはがす（紙がぺりっとはがれる音）・もう一度貼る（ぺたっ）
//  locked：まだ獲得していない段階（こもった「ことっ」）  back：一覧や前の画面へもどる（下がる音）
//  success：回答や気づきを保存した（明るい和音）  toggle：設定の切り替え
export type ArchiveSoundKind = 'open' | 'paper' | 'share' | 'tap' | 'type' | 'select' | 'filter' | 'card' | 'flip' | 'reveal' | 'hide' | 'locked' | 'back' | 'success' | 'toggle'
const ARCHIVE_SOUND_KINDS = new Set<string>(['open', 'paper', 'share', 'tap', 'type', 'select', 'filter', 'card', 'flip', 'reveal', 'hide', 'locked', 'back', 'success', 'toggle'])
export const isArchiveSoundKind = (value: string): value is ArchiveSoundKind => ARCHIVE_SOUND_KINDS.has(value)

function playUiSound(context: AudioContext, kind: ArchiveSoundKind, now: number) {
  if (kind === 'tap') {
    glide(context, 1180, 760, now, 0.07, 0.05)
    hiss(context, now, 0.035, 2600, 2200, 0.022, 2.4)
  } else if (kind === 'select') {
    hiss(context, now, 0.24, 900, 2800, 0.05, 0.8)
    glide(context, 520, 700, now + 0.02, 0.12, 0.035)
    bell(context, 659.25, now + 0.08, 0.55, 0.026)
    bell(context, 987.77, now + 0.15, 0.5, 0.018)
  } else if (kind === 'filter') {
    tone(context, 1320, now, 0.05, 0.034, 'triangle', 0.004)
    hiss(context, now, 0.03, 3800, 3400, 0.018, 3, 'highpass')
    tone(context, 1760, now + 0.035, 0.06, 0.016, 'sine', 0.004)
  } else if (kind === 'card') {
    hiss(context, now, 0.26, 2200, 700, 0.055, 0.7)
    ;[783.99, 1046.5, 1318.51].forEach((note, index) => bell(context, note, now + 0.06 + index * 0.06, 0.6, 0.024 - index * 0.003))
  } else if (kind === 'flip') {
    hiss(context, now, 0.15, 3200, 900, 0.05, 0.8)
    hiss(context, now + 0.09, 0.12, 1500, 600, 0.03, 0.8)
    tone(context, 523.25, now + 0.06, 0.22, 0.016, 'sine', 0.006)
  } else if (kind === 'reveal') {
    // 付箋がぺりっとはがれる：糊がはなれる細かい音（高い帯域へ上がる雑音）と、紙がはねる小さな音、軽いきらめき
    hiss(context, now, 0.13, 1800, 5600, 0.034, 1.6)
    hiss(context, now + 0.05, 0.1, 4200, 7800, 0.016, 0.8, 'highpass')
    tone(context, 1318.51, now + 0.1, 0.22, 0.012, 'sine', 0.006)
  } else if (kind === 'hide') {
    // 付箋をぺたっと貼りなおす：やわらかい紙のあたる音
    hiss(context, now, 0.07, 1400, 600, 0.03, 0.9, 'lowpass')
    tone(context, 392, now, 0.07, 0.03, 'triangle', 0.004)
  } else if (kind === 'locked') {
    glide(context, 190, 118, now, 0.16, 0.085)
    hiss(context, now, 0.035, 1500, 1300, 0.03, 2)
    hiss(context, now + 0.075, 0.03, 1350, 1200, 0.022, 2)
  } else if (kind === 'back') {
    hiss(context, now, 0.2, 2400, 700, 0.038, 0.8)
    glide(context, 784, 587, now + 0.02, 0.16, 0.032)
  } else if (kind === 'success') {
    ;[1046.5, 1318.51, 1567.98, 2093].forEach((note, index) => bell(context, note, now + index * 0.055, 0.9, 0.026 - index * 0.003))
    tone(context, 523.25, now, 1, 0.012, 'triangle', 0.03)
    hiss(context, now + 0.2, 0.4, 3000, 7000, 0.012, 0.7, 'highpass')
  } else if (kind === 'toggle') {
    tone(context, 980, now, 0.04, 0.03, 'triangle', 0.004)
    tone(context, 1470, now + 0.035, 0.05, 0.022, 'triangle', 0.004)
  }
}

export function playSound(kind: ArchiveSoundKind, volume = soundVolume) {
  try {
    setSoundVolume(volume)
    const context = getContext()
    if (kind === 'type') {
      // セリフの文字送りの音（物語のタイプライター音と同じ高さと長さ）。
      // まだ音が使えない（再開を待っている）ときは、音をためずに鳴らさない。
      if (context.state !== 'running') return
      tone(context, 980 + Math.random() * 180, context.currentTime, 0.024, 0.078, 'sine', 0.008)
      return
    }
    const now = context.currentTime + 0.02
    if (kind === 'open') {
      playOpeningScore(context, now)
    } else if (kind === 'paper') {
      tone(context, 523.25, now, 0.22, 0.018)
      tone(context, 659.25, now + 0.08, 0.35, 0.014)
    } else if (kind === 'share') {
      ;[261.63, 329.63, 392, 523.25].forEach((note, index) => tone(context, note, now + index * 0.34, 1.25, 0.026))
    } else {
      // 操作の音は、押したときに鳴らす（押した瞬間に音の再開が許されるので、そのまま鳴らせる）
      playUiSound(context, kind, now)
    }
  } catch {
    // Audio is optional; all visual states remain complete without it.
  }
}

// 立体の学びの書（BookTurntable.tsx）を動かす音。学びのページが増えて本が重くなるほど、低く、ふくよかに、少し長く鳴る。
//  turn：裏返す（紙のぱらつき。重い本では、本が空気を押す音がつづく）  swing：いきおいよく回した（空気の音だけ）
//  take：表紙・裏表紙をひらきにいく  spread：裏表紙がひらいた  close：奥付をとじる  shut：裏表紙が、ぱたんと閉じた
//  puff：ひらくときに、残っていたほこりが、ふわりと飛ぶ（force＝残っていた量）
export type BookMove = 'turn' | 'swing' | 'take' | 'spread' | 'close' | 'shut' | 'puff'

/** 効果音の 5 音の音階（ド・レ・ミ・ソ・ラ）を、低いドから数えて n 番目の高さ */
const rung = (n: number) => 65.41 * 2 ** (Math.floor(n / 5) + [0, 2, 4, 7, 9][((n % 5) + 5) % 5] / 12)

/** weight：本の重さ（bookHeft.ts の bookWeight。0＝薄い冊子・1＝196 ページの本）。force：swing と puff の強さ（0〜1） */
export function playBookMove(move: BookMove, weight: number, force = 1, volume = soundVolume) {
  try {
    setSoundVolume(volume)
    const context = getContext()
    const now = context.currentTime + 0.02
    const w = Math.min(1.2, Math.max(0, weight))
    const down = Math.round(5 * w)          // 音階を何段さげるか（5 段で、ちょうど 1 オクターブ）
    const dull = 2 ** (-0.9 * w)            // 紙の音の、こもりぐあい
    const long = 1 + 0.8 * w
    if (move === 'turn') {
      hiss(context, now, 0.15 * long, 3300 * dull, 950 * dull, 0.048, 0.8)
      hiss(context, now + 0.09 * long, 0.12 * long, 1550 * dull, 620 * dull, 0.03, 0.8)
      tone(context, rung(15 - down), now + 0.06, 0.22 * long, 0.015 + 0.012 * w, 'sine', 0.006)
      if (w > 0.15) {
        hiss(context, now + 0.2, 0.6, 520 * dull, 300 * dull, 0.075 * w, 0.7, 'bandpass', 0.3)
        tone(context, rung(10 - down), now + 0.05, 0.3 * long, 0.022 * w, 'triangle', 0.05)
      }
    } else if (move === 'swing') {
      hiss(context, now, 0.26 * long, 1500 * dull * dull, 760 * dull * dull, (0.012 + 0.036 * w) * force, 0.6, 'bandpass', 0.09 * long)
    } else if (move === 'take') {
      tone(context, rung(15 - down), now, 0.22 * long, 0.018 + 0.008 * w)
      tone(context, rung(17 - down), now + 0.08, 0.35 * long, 0.014 + 0.006 * w)
      if (w > 0.15) tone(context, rung(10 - down), now, 0.32 * long, 0.02 * w, 'triangle', 0.03)
    } else if (move === 'puff') {
      // 息をふきかけたような、やわらかい空気の音だけ
      hiss(context, now, 0.42, 1500, 420, 0.016 + 0.05 * force, 0.5, 'bandpass', 0.05)
      hiss(context, now + 0.03, 0.3, 5200, 2600, 0.004 + 0.012 * force, 0.6, 'bandpass', 0.05)
    } else if (move === 'spread') {
      hiss(context, now, 0.26 * long, 2200 * dull, 700 * dull, 0.055, 0.7)
      ;[18, 20, 22].forEach((note, index) => bell(context, rung(note - down), now + 0.06 + index * 0.06, 0.6 * long, 0.024 - index * 0.003))
      if (w > 0.15) tone(context, rung(10 - down), now + 0.02, 0.34 * long, 0.026 * w, 'triangle', 0.012)
    } else if (move === 'close') {
      hiss(context, now, 0.2 * long, 2400 * dull, 700 * dull, 0.038, 0.8)
      glide(context, rung(18 - down), rung(16 - down), now + 0.02, 0.16 * long, 0.032)
    } else {
      // 板が紙の束にあたる、短くこもった音
      hiss(context, now, 0.09 * long, 900 * dull, 320 * dull, 0.05 + 0.03 * w, 0.7, 'lowpass', 0.006)
      tone(context, rung(10 - down), now, 0.16 * long, 0.026 + 0.034 * w, 'triangle', 0.006)
    }
  } catch {
    // 音は飾り。鳴らせなくても、本は動く
  }
}

// 表紙のほこりを、指でぬぐう音：かわいた、やわらかい雑音。指が速いほど、少し大きく、明るくなる。高さのない音なので、BGM には合わせない。
let wipeVoice: { source: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode } | null = null
let wipeBuffer: AudioBuffer | null = null

/** speed：指の速さ（0＝とまっている・1＝とても速い）。ぬぐっているあいだ、呼びつづける。null：指をはなした */
export function playDustWipe(speed: number | null, volume = soundVolume) {
  try {
    if (speed === null) {
      const voice = wipeVoice
      if (!voice || !audioContext) return
      wipeVoice = null
      const now = audioContext.currentTime
      voice.gain.gain.cancelScheduledValues(now)
      voice.gain.gain.setTargetAtTime(0, now, 0.035)
      voice.source.stop(now + 0.3)
      return
    }
    const context = getContext()
    if (!wipeVoice) {
      if (speed < 0.02) return
      setSoundVolume(volume)
      if (!wipeBuffer || wipeBuffer.sampleRate !== context.sampleRate) {
        // 指の下で粉がこすれる音：雑音に、細かいざらつき（強くなったり弱くなったり）をつける
        wipeBuffer = context.createBuffer(1, Math.floor(context.sampleRate * 2.6), context.sampleRate)
        const data = wipeBuffer.getChannelData(0)
        const grain = Math.floor(context.sampleRate / 62)
        let from = 0.6
        let to = 0.6
        for (let index = 0; index < data.length; index += 1) {
          const k = (index % grain) / grain
          if (!k) { from = to; to = 0.32 + 0.68 * Math.random() ** 1.6 }
          data[index] = (Math.random() * 2 - 1) * (from + (to - from) * k)
        }
        // くり返しのつなぎ目で、ざらつきの強さが飛ばないように
        for (let index = 0; index < grain; index += 1) data[data.length - 1 - index] *= index / grain + 0.35 * (1 - index / grain)
      }
      const source = context.createBufferSource()
      const filter = context.createBiquadFilter()
      const gain = context.createGain()
      source.buffer = wipeBuffer
      source.loop = true
      filter.type = 'bandpass'
      filter.Q.value = 0.55
      filter.frequency.value = 1500
      gain.gain.value = 0
      source.connect(filter)
      filter.connect(gain)
      gain.connect(getMaster(context))
      source.start(0, Math.random() * 2)
      wipeVoice = { source, filter, gain }
    }
    const now = context.currentTime
    const quick = Math.min(1, speed)
    wipeVoice.gain.gain.cancelScheduledValues(now)
    wipeVoice.gain.gain.setTargetAtTime(quick < 0.01 ? 0 : 0.012 + 0.05 * quick ** 0.8, now, 0.03)
    // ぬぐっているとちゅうで、ほかのタブに替わると、次の知らせが来ない。そのときは、ひとりでに消える
    wipeVoice.gain.gain.setTargetAtTime(0, now + 0.25, 0.06)
    wipeVoice.filter.frequency.setTargetAtTime(1300 + 2300 * quick, now, 0.05)
    wipeVoice.source.playbackRate.setTargetAtTime(0.7 + 0.55 * quick, now, 0.05)
  } catch {
    // 音は飾り。鳴らせなくても、ほこりは取れる
  }
}

// 相棒が光って、学びの書に変わるときの音（EchoToBook.tsx）。
//  gather：光が集まる … 低い和音がふくらみ、鈴がだんだん間をつめて上がっていく（光が集まって形がうつる 2 秒のあいだ）
//  become：本になる … 明るい和音がひらき、鈴の粒が散って、紙がぱらりと鳴る
// 弱っているとき（weak）は、ひとまわり低く、少ない音で。高さは、ほかの音と同じく BGM に合わせる（tone・bell の中で tune を通る）
let echoVoices: GainNode[] = []
export function playEchoToBook(part: 'gather' | 'become', weak: boolean, volume = soundVolume) {
  try {
    setSoundVolume(volume)
    const context = getContext()
    const asked = performance.now()
    const place = () => {
      const now = context.currentTime + 0.02
      const low = weak ? 0.5 : 1
      if (part === 'gather') {
        ;[130.81, 196, 261.63, 329.63].forEach((note, index) => tone(context, note * (weak && index > 1 ? 0.5 : 1), now, 2.3, 0.017 - index * 0.002, index === 0 ? 'triangle' : 'sine', 1.35))
        const climb = weak ? [392, 523.25, 587.33, 783.99, 880] : [523.25, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98]
        climb.forEach((note, index) => bell(context, note, now + 0.12 + 1.72 * (1 - (1 - index / climb.length) ** 1.55), 0.7, 0.009 + index * 0.0012))
        hiss(context, now + 0.75, 0.62, 1400, 4600, 0.007, 0.7)
        hiss(context, now + 1.3, 0.74, 2200, 7200, 0.011, 0.7)
      } else {
        ;[261.63, 392, 523.25, 659.25, 783.99].forEach((note, index) => tone(context, note * low, now + index * 0.018, 1.9, index < 2 ? 0.026 : 0.018, index < 2 ? 'triangle' : 'sine', 0.012))
        ;(weak ? [1046.5, 1318.51] : [1046.5, 1318.51, 1567.98, 2093]).forEach((note, index) => bell(context, note * low, now + 0.03 + index * 0.085, 1.3, 0.02 - index * 0.003))
        tone(context, 130.81, now, 1.2, 0.03, 'sine', 0.01)
        hiss(context, now, 0.5, 5200, 1400, 0.013, 0.7)
        hiss(context, now + 0.42, 0.16, 3000, 900, 0.03, 0.8)
        hiss(context, now + 0.53, 0.13, 1700, 700, 0.02, 0.8)
      }
    }
    const play = () => {
      const voice = context.createGain()
      voice.connect(getMaster(context))
      echoVoices.push(voice)
      bundle = voice
      try { place() } finally { bundle = null }
    }
    if (context.state === 'running') { play(); return }
    // まだ音が使えないとき：すぐに使えるようになれば鳴らし、ならなければ、ためずに鳴らさない（あとで絵とずれて鳴らないように）
    void context.resume().then(() => { if (performance.now() - asked < 160) play() }, () => undefined)
  } catch {
    // 音は飾り。鳴らせなくても、本はそのままあらわれる
  }
}

// 飛ばしたとき：相棒が本に変わる音の、残りを seconds 秒で消す
export function stopEchoToBook(seconds = 0.2) {
  const voices = echoVoices
  echoVoices = []
  if (!audioContext) return
  const now = audioContext.currentTime
  for (const { gain } of voices) {
    gain.setValueAtTime(1, now)
    gain.linearRampToValueAtTime(0, now + seconds)
  }
}

// 学びの書のページをめくる音（reader/BookReader.tsx）。紙と空気の音だけなので、高さはない（BGM にも合わせない）。
//  lift：紙を起こす  sweep：紙が空気を切って寝ていく  land：となりの紙に重なる  riffle：何枚も、ぱらぱらとめくれる  end：本のはじめとおわりで、紙が少したわむ
// strength（0〜1）と ms（その動きの長さ）は、めくる速さで変わる（reader/turnEngine.ts）。
export type PageMove = 'lift' | 'sweep' | 'land' | 'riffle' | 'end'

// 紙のざらつき：細かい粒のある雑音。一度だけ作り、毎回ちがうところから、少しちがう速さで鳴らす（同じ音が二度つづかないように）
const PAPER_LENGTH = 2.4
let paperBuffer: AudioBuffer | null = null
function paperNoise(context: AudioContext) {
  if (paperBuffer?.sampleRate === context.sampleRate) return paperBuffer
  paperBuffer = context.createBuffer(1, Math.floor(context.sampleRate * PAPER_LENGTH), context.sampleRate)
  const data = paperBuffer.getChannelData(0)
  let level = 0.3
  let aim = 0.3
  let next = 0
  for (let index = 0; index < data.length; index += 1) {
    if (index >= next) {
      aim = 0.24 + 0.76 * Math.random() ** 2
      next = index + context.sampleRate * (0.002 + Math.random() * 0.009)
    }
    level += (aim - level) * (aim > level ? 0.02 : 0.004)
    data[index] = (Math.random() * 2 - 1) * level
  }
  return paperBuffer
}

const vary = (value: number, by: number) => value * (1 + (Math.random() * 2 - 1) * by)

/** 紙がこすれる音。band：はじめ・いちばん強いところ・おわりの、音の明るさ（Hz） */
function rustle(context: AudioContext, start: number, duration: number, volume: number, band: [number, number, number], { peak = 0.4, q = 0.6, kind = 'bandpass' }: { peak?: number; q?: number; kind?: BiquadFilterType } = {}) {
  const source = context.createBufferSource()
  const filter = context.createBiquadFilter()
  const gain = context.createGain()
  const crest = start + duration * vary(peak, 0.15)
  const end = start + duration
  source.buffer = paperNoise(context)
  source.playbackRate.value = vary(1, 0.12)
  filter.type = kind
  filter.Q.value = q
  filter.frequency.setValueAtTime(vary(band[0], 0.1), start)
  filter.frequency.exponentialRampToValueAtTime(vary(band[1], 0.12), crest)
  filter.frequency.exponentialRampToValueAtTime(vary(band[2], 0.1), end)
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(vary(volume, 0.14), crest)
  gain.gain.exponentialRampToValueAtTime(0.0001, end)
  source.connect(filter)
  filter.connect(gain)
  gain.connect(getMaster(context))
  source.start(start, Math.random() * (PAPER_LENGTH - duration * 1.2 - 0.05))
  source.stop(end + 0.02)
}

/** はじめの一枚が遅れて鳴らないように、手のすいているときに用意しておく */
export function preloadPageTurn() {
  try { if (audioContext) paperNoise(audioContext) } catch { /* めくるときに、もう一度ためす */ }
}

export function playPageTurn(move: PageMove, strength: number, ms: number, volume = soundVolume) {
  try {
    setSoundVolume(volume)
    const context = getContext()
    // まだ音が使えない（再開を待っている）ときは、ためずに鳴らさない（あとで、紙の動きとずれて鳴らないように）
    if (context.state !== 'running') return
    const now = context.currentTime + 0.004
    const force = Math.min(1, Math.max(0, strength))
    if (move === 'lift') {
      rustle(context, now, vary(0.09, 0.2), 0.012 + 0.03 * force, [2600, 4200, 3000], { peak: 0.3 })
    } else if (move === 'sweep') {
      const long = Math.min(0.75, Math.max(0.13, ms / 1000))
      rustle(context, now, long, 0.03 + 0.085 * force, [850, 1400 + 1100 * force, 760], { peak: 0.46 })
      rustle(context, now + long * 0.12, long * 0.7, 0.006 + 0.014 * force, [4000, 5800, 4600], { peak: 0.4, q: 0.4 })
    } else if (move === 'land') {
      rustle(context, now, vary(0.12, 0.15), 0.09 + 0.13 * force, [700, 560, 300], { peak: 0.12, kind: 'lowpass' })
      rustle(context, now, 0.06, 0.016 + 0.03 * force, [2400, 1900, 1300], { peak: 0.2 })
    } else if (move === 'end') {
      rustle(context, now, Math.min(0.4, Math.max(0.12, ms / 1300)), 0.026 + 0.04 * force, [1300, 1000, 620], { peak: 0.3 })
    } else {
      // 一枚ずつの、軽い音をかさねる。まんなかがいちばん大きく、全体は一枚めくるときよりも静かに
      const long = Math.min(1.2, Math.max(0.2, ms / 1000))
      const leaves = Math.max(3, Math.round(long / 0.075))
      for (let leaf = 0; leaf < leaves; leaf += 1) {
        const along = leaf / (leaves - 1)
        rustle(context, now + long * 0.86 * along + Math.random() * 0.012, vary(0.085, 0.2), (0.016 + 0.024 * force) * (0.55 + 0.45 * Math.sin(Math.PI * along)), [1500, 2500 + 500 * along, 1500], { peak: 0.3 })
      }
      rustle(context, now, long, 0.012 + 0.016 * force, [700, 1100, 640], { peak: 0.55, q: 0.5 })
    }
  } catch {
    // 音は飾り。鳴らせなくても、ページはめくれる
  }
}

// 学びの書がひらくときの音：オープニングの絵本で、封がとけて表紙がひらくときの音と同じもの
// （opening-sfx.mp3 の open〔0.4 秒から 4.0 秒〕と、動きを減らすときの open-reduced〔4.8 秒から 2.3 秒〕を切りだして並べたファイル）。
// 大きさもオープニングと同じ（効果音の 0.56）。学びのページの音の大きさ（×MASTER_BOOST と音量の設定）を通すので、そのぶん割り戻す
const BOOK_OPEN_SPRITES = { open: [0, 4.0], 'open-reduced': [4.5, 2.3] } as const
const BOOK_OPEN_GAIN = 0.56 / MASTER_BOOST
let bookOpenBuffer: Promise<AudioBuffer | null> | null = null
let bookOpenVoice: { source: AudioBufferSourceNode; gain: GainNode } | null = null

// 閉じた本を見せているあいだに読みこんでおく（タップしてから読むと、絵より遅れて鳴る）
export function preloadBookOpenSound() {
  if (bookOpenBuffer) return
  try {
    if (!audioContext) audioContext = new AudioContext()
    const context = audioContext
    bookOpenBuffer = fetch(learningBookOpenUrl)
      .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(String(response.status)))))
      .then((data) => context.decodeAudioData(data))
      .catch(() => {
        bookOpenBuffer = null
        return null
      })
  } catch {
    bookOpenBuffer = null
  }
}

// 本がひらきはじめたとき（タップ・スライドをはなしたとき）に鳴らす。delay：封がとける瞬間まであと何秒か
// （指で表紙を持ちあげてからはなしたときは、もう過ぎているので負。そのぶん途中から鳴らす）
export function playBookOpenSound(reduced: boolean, delay: number, volume = soundVolume) {
  try {
    setSoundVolume(volume)
    const context = getContext()
    preloadBookOpenSound()
    const pending = bookOpenBuffer
    if (!pending) return
    const asked = context.currentTime
    void pending.then((buffer) => {
      if (!buffer || context.state === 'closed') return
      stopBookOpenSound(0.05)
      const [head, length] = BOOK_OPEN_SPRITES[reduced ? 'open-reduced' : 'open']
      // 封がとける時刻（target）を過ぎていたら、そのぶん途中から鳴らす（読みこみを待った秒も、遅れとして数える）
      const target = asked + delay
      const now = context.currentTime
      const late = Math.max(0, now - target)
      if (late > length - 0.3) return
      const start = Math.max(now, target)
      const source = context.createBufferSource()
      const gain = context.createGain()
      source.buffer = buffer
      gain.gain.setValueAtTime(late > 0.02 ? 0 : BOOK_OPEN_GAIN, start)
      // 途中から鳴らすときは、0.03 秒で入る（「ぷつっ」とならないように）
      if (late > 0.02) gain.gain.linearRampToValueAtTime(BOOK_OPEN_GAIN, start + 0.03)
      source.connect(gain)
      gain.connect(getMaster(context))
      source.start(start, head + late, length - late)
      const voice = { source, gain }
      bookOpenVoice = voice
      source.onended = () => { if (bookOpenVoice === voice) bookOpenVoice = null }
    })
  } catch {
    // 音は飾り。鳴らせなくても、本はそのままひらく
  }
}

// 飛ばしたときなど：鳴っているひらく音を seconds 秒で消す
export function stopBookOpenSound(seconds = 0.2) {
  const voice = bookOpenVoice
  if (!voice || !audioContext) return
  bookOpenVoice = null
  try {
    const now = audioContext.currentTime
    voice.gain.gain.cancelScheduledValues(now)
    voice.gain.gain.setValueAtTime(voice.gain.gain.value, now)
    voice.gain.gain.linearRampToValueAtTime(0, now + seconds)
    voice.source.stop(now + seconds + 0.02)
  } catch { /* もう止まっている */ }
}
