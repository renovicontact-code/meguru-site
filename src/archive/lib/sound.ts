let audioContext: AudioContext | null = null
let masterGain: GainNode | null = null
let soundVolume = 1
const MASTER_BOOST = 2

const normalizedVolume = (value: number) => Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1

const getMaster = (context: AudioContext) => {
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

function tone(context: AudioContext, frequency: number, start: number, duration: number, volume = 0.04, wave: OscillatorType = 'sine', attack = 0.025) {
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  oscillator.type = wave
  oscillator.frequency.setValueAtTime(frequency, start)
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(volume, start + attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
  oscillator.connect(gain)
  gain.connect(getMaster(context))
  oscillator.start(start)
  oscillator.stop(start + duration + 0.05)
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

export function playSound(kind: 'open' | 'paper' | 'share' | 'tap' | 'type', volume = soundVolume) {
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
      tone(context, 440, now, 0.12, 0.018)
    }
  } catch {
    // Audio is optional; all visual states remain complete without it.
  }
}
