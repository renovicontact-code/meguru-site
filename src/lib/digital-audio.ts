import { tune } from './sound-key'

let digitalContext: AudioContext | null = null

function context() {
  if (!digitalContext) digitalContext = new AudioContext()
  if (digitalContext.state === 'suspended') void digitalContext.resume()
  return digitalContext
}

function tone(frequency: number, duration: number, volume: number, type: OscillatorType = 'sine') {
  const ctx = context()
  const now = ctx.currentTime
  const oscillator = ctx.createOscillator()
  const gain = ctx.createGain()
  oscillator.type = type
  oscillator.frequency.setValueAtTime(tune(frequency), now)
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.006)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
  oscillator.connect(gain)
  gain.connect(ctx.destination)
  oscillator.start(now)
  oscillator.stop(now + duration + 0.02)
}

export function playDigitalTick() {
  tone(920 + Math.random() * 160, 0.028, 0.028, 'square')
}

export function playDigitalConfirm() {
  tone(523.25, 0.12, 0.045, 'sine')
  window.setTimeout(() => tone(783.99, 0.18, 0.038, 'triangle'), 90)
}

export function playDigitalAcquire() {
  // 歓迎表示に合わせた、短い上昇フレーズと余韻のある獲得音。
  const phrase = [523.25, 659.25, 783.99, 1046.5]
  phrase.forEach((frequency, index) => {
    window.setTimeout(() => tone(frequency, 0.24, 0.05, index === phrase.length - 1 ? 'sine' : 'triangle'), index * 95)
  })
  window.setTimeout(() => {
    tone(1318.51, 0.34, 0.026, 'sine')
    tone(1567.98, 0.38, 0.02, 'sine')
  }, 380)
}

export function playDigitalPop() {
  const ctx = context()
  const now = ctx.currentTime
  const oscillator = ctx.createOscillator()
  const gain = ctx.createGain()
  oscillator.type = 'sine'
  const top = tune(760)
  oscillator.frequency.setValueAtTime(top * 0.55, now)
  oscillator.frequency.exponentialRampToValueAtTime(top, now + 0.1)
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(0.055, now + 0.008)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16)
  oscillator.connect(gain)
  gain.connect(ctx.destination)
  oscillator.start(now)
  oscillator.stop(now + 0.18)
  // 丸く短いポロン音に、小さな倍音を重ねる。
  tone(840, 0.09, 0.018, 'sine')
}
