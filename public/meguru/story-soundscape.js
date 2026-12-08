(() => {
  "use strict";

  // 背景の音楽（和音と旋律）の出力。0.82 から、2026年12月：30%下げたあと、全体を倍にした
  const MUSIC_BUS_LEVEL = 0.82 * 1.4;

  const lakeTexture = { type: "highpass", frequency: 980, gain: 0.012, rate: 1.35, q: 0.35 };
  const breathTexture = { type: "bandpass", frequency: 175, gain: 0.032, rate: 0.72, q: 0.55 };
  const recallTexture = { type: "bandpass", frequency: 1850, gain: 0.014, rate: 1.68, q: 0.42 };
  const skyTexture = { type: "bandpass", frequency: 720, gain: 0.042, rate: 1.16, q: 0.34 };
  const dawnTexture = { type: "highpass", frequency: 1320, gain: 0.013, rate: 1.52, q: 0.3 };

  const PRESETS = {
    1: [
      { name: "awakening", chord: [146.83, 220, 293.66, 369.99], melody: [587.33, null, 739.99, 659.25, null, 440, 493.88, null], tempo: 2350, cutoff: 1450, pad: 0.82, texture: lakeTexture },
      { name: "lakeside-archive", chord: [146.83, 220, 293.66, 369.99], melody: [587.33, null, 659.25, 739.99, null, 493.88, 440, null], tempo: 2450, cutoff: 1380, pad: 0.64, texture: lakeTexture },
      { name: "distant-presence", chord: [110, 164.81, 220, 261.63], melody: [220, null, null, 261.63, 246.94, null, 164.81, null], tempo: 2650, cutoff: 760, pad: 1.02, texture: breathTexture },
      { name: "approach", chord: [130.81, 196, 261.63, 329.63], melody: [392, 493.88, null, 523.25, 493.88, 392, null, 329.63], tempo: 2050, cutoff: 1280, pad: 0.9, texture: breathTexture },
      { name: "fragile-light", chord: [146.83, 220, 293.66, 349.23], melody: [698.46, null, 587.33, 523.25, null, 440, null, 349.23], tempo: 2450, cutoff: 1540, pad: 0.72, texture: lakeTexture },
      { name: "eye-contact", chord: [164.81, 246.94, 329.63, 415.3], melody: [659.25, 830.61, null, 987.77, 830.61, null, 659.25, 493.88], tempo: 1950, cutoff: 1820, pad: 0.88, texture: lakeTexture },
      { name: "before-touch", chord: [196, 293.66, 392, 493.88], melody: [587.33, 739.99, 880, null, 783.99, 659.25, null, 987.77], tempo: 1850, cutoff: 2050, pad: 0.92, texture: dawnTexture },
      { name: "companion", chord: [196, 246.94, 293.66, 392], melody: [783.99, 659.25, 587.33, null, 493.88, 587.33, 659.25, null], tempo: 2200, cutoff: 2200, pad: 0.86, texture: dawnTexture },
    ],
    2: [
      { name: "fragile-lake", chord: [130.81, 196, 261.63, 311.13], melody: [523.25, null, 392, null, 466.16, null, 311.13, null], tempo: 2550, cutoff: 1050, pad: 0.72, texture: breathTexture },
      { name: "memory-learning", chord: [146.83, 220, 293.66, 349.23], melody: [587.33, 698.46, null, 440, 523.25, null, 349.23, null], tempo: 2150, cutoff: 1250, pad: 0.58, texture: recallTexture },
      { name: "memory-bookshelf", chord: [146.83, 220, 293.66, 349.23], melody: [587.33, 698.46, null, 440, 523.25, null, 349.23, null], tempo: 2150, cutoff: 1250, pad: 0.58, texture: recallTexture },
      { name: "memory-writing", chord: [130.81, 196, 261.63, 329.63], melody: [659.25, null, 523.25, 392, null, 493.88, 440, null], tempo: 1900, cutoff: 1420, pad: 0.55, texture: recallTexture },
      { name: "memory-book", chord: [110, 164.81, 261.63, 329.63], melody: [440, 523.25, 659.25, null, 587.33, null, 329.63, null], tempo: 2300, cutoff: 1180, pad: 0.65, texture: recallTexture },
      { name: "memory-vitality", chord: [164.81, 246.94, 329.63, 392], melody: [659.25, 783.99, 987.77, null, 880, 783.99, null, 659.25], tempo: 1800, cutoff: 1760, pad: 0.7, texture: recallTexture },
      { name: "current-book", chord: [146.83, 220, 277.18, 349.23], melody: [554.37, null, 440, 349.23, null, 293.66, null, 277.18], tempo: 2350, cutoff: 1160, pad: 0.68, texture: lakeTexture },
      { name: "learning-sent", chord: [146.83, 220, 293.66, 440], melody: [587.33, 659.25, 739.99, 880, null, 1174.66, 880, null], tempo: 1400, cutoff: 2300, pad: 0.88, texture: dawnTexture },
      { name: "recovered", chord: [164.81, 246.94, 329.63, 415.3], melody: [659.25, null, 830.61, 987.77, null, 659.25, 493.88, null], tempo: 2050, cutoff: 1920, pad: 0.86, texture: dawnTexture },
      { name: "new-memory", chord: [174.61, 261.63, 349.23, 440], melody: [698.46, 880, 1046.5, null, 880, 698.46, 523.25, null], tempo: 2150, cutoff: 2100, pad: 0.78, texture: dawnTexture },
      { name: "open-book", chord: [130.81, 196, 293.66, 392], melody: [783.99, null, 659.25, 587.33, null, 493.88, 392, null], tempo: 2250, cutoff: 1550, pad: 0.54, texture: recallTexture },
      { name: "teaching", chord: [146.83, 220, 369.99, 440], melody: [587.33, 739.99, 880, 1108.73, 1174.66, null, 880, 739.99], tempo: 1250, cutoff: 2500, pad: 0.95, texture: dawnTexture },
      { name: "learning-complete", chord: [174.61, 220, 261.63, 349.23], melody: [698.46, 880, 1046.5, 880, null, 698.46, 523.25, null], tempo: 2200, cutoff: 2250, pad: 0.86, texture: dawnTexture },
      { name: "memory-threshold", chord: [103.83, 155.56, 207.65, 311.13], melody: [415.3, null, null, 311.13, 277.18, null, null, 207.65], tempo: 2500, cutoff: 720, pad: 0.88, texture: breathTexture },
    ],
    3: [
      { name: "quiet-return", chord: [164.81, 246.94, 329.63, 415.3], melody: [659.25, null, 493.88, 554.37, null, 415.3, null, 329.63], tempo: 2400, cutoff: 1580, pad: 0.78, texture: lakeTexture },
      { name: "touch-sky", chord: [146.83, 220, 329.63, 440], melody: [587.33, 739.99, 880, null, 659.25, null, 440, null], tempo: 2000, cutoff: 1680, pad: 0.62, texture: recallTexture },
      { name: "sky-flight", chord: [196, 293.66, 392, 587.33], melody: [783.99, 987.77, 1174.66, null, 880, 1174.66, 1567.98, null], tempo: 1550, cutoff: 2500, pad: 0.66, texture: skyTexture },
      { name: "distant-sky", chord: [174.61, 261.63, 349.23, 523.25], melody: [1046.5, null, 880, 698.46, 783.99, null, 1046.5, 1396.91], tempo: 1900, cutoff: 2350, pad: 0.58, texture: skyTexture },
      { name: "flight-incident", chord: [110, 155.56, 233.08, 277.18], melody: [466.16, 440, 415.3, 349.23, null, 311.13, 277.18, null], tempo: 1250, cutoff: 850, pad: 1.0, texture: { type: "bandpass", frequency: 260, gain: 0.07, rate: 0.82, q: 0.4 } },
      { name: "lakeside-landing", chord: [130.81, 196, 261.63, 311.13], melody: [523.25, null, 392, 311.13, null, 261.63, 196, null], tempo: 2350, cutoff: 1050, pad: 0.72, texture: lakeTexture },
      { name: "lakeside-overlook", chord: [146.83, 220, 293.66, 349.23], melody: [587.33, null, 440, 493.88, null, 349.23, 293.66, null], tempo: 2500, cutoff: 1200, pad: 0.62, texture: lakeTexture },
      { name: "truth-at-lake", chord: [146.83, 220, 293.66, 369.99], melody: [587.33, null, 554.37, 440, null, 369.99, 293.66, null], tempo: 2300, cutoff: 1320, pad: 0.78, texture: lakeTexture },
      { name: "beside-dragon", chord: [164.81, 246.94, 329.63, 392], melody: [659.25, 783.99, null, 659.25, 493.88, null, 392, null], tempo: 2350, cutoff: 1750, pad: 0.8, texture: dawnTexture },
      { name: "sky-threshold", chord: [110, 164.81, 246.94, 329.63], melody: [440, null, 554.37, null, 659.25, null, 329.63, null], tempo: 2200, cutoff: 920, pad: 0.82, texture: breathTexture },
      { name: "memory-understood", chord: [174.61, 261.63, 349.23, 440], melody: [698.46, 880, 1046.5, null, 783.99, 659.25, 523.25, null], tempo: 2250, cutoff: 2050, pad: 0.84, texture: dawnTexture },
    ],
    4: [
      { name: "calm-morning", chord: [174.61, 261.63, 349.23, 440], melody: [698.46, null, 523.25, 659.25, null, 440, 392, null], tempo: 2400, cutoff: 1720, pad: 0.74, texture: dawnTexture },
      { name: "egg-offer", chord: [196, 293.66, 392, 493.88], melody: [783.99, 987.77, null, 1174.66, 987.77, null, 659.25, null], tempo: 2050, cutoff: 2200, pad: 0.78, texture: dawnTexture },
      { name: "egg-reason", chord: [146.83, 220, 293.66, 369.99], melody: [587.33, null, 739.99, 659.25, null, 440, 493.88, null], tempo: 2300, cutoff: 1450, pad: 0.7, texture: lakeTexture },
      { name: "learning-wish", chord: [164.81, 246.94, 329.63, 415.3], melody: [659.25, 830.61, null, 987.77, null, 659.25, 493.88, null], tempo: 2000, cutoff: 1850, pad: 0.82, texture: dawnTexture },
      { name: "egg-received", chord: [196, 246.94, 293.66, 392], melody: [783.99, 659.25, 587.33, 493.88, 587.33, 659.25, 783.99, null], tempo: 1850, cutoff: 2250, pad: 0.92, texture: dawnTexture },
      { name: "farewell", chord: [130.81, 196, 261.63, 329.63], melody: [523.25, 659.25, 783.99, null, 659.25, 523.25, 392, null], tempo: 1900, cutoff: 1900, pad: 0.76, texture: skyTexture },
      { name: "new-day", chord: [174.61, 220, 261.63, 349.23], melody: [698.46, 880, 1046.5, 1318.51, null, 1046.5, 880, 698.46], tempo: 1900, cutoff: 2400, pad: 0.9, texture: dawnTexture },
      { name: "egg-embrace", chord: [196, 246.94, 293.66, 392], melody: [783.99, 987.77, 1174.66, null, 987.77, 783.99, 659.25, null], tempo: 2200, cutoff: 2350, pad: 0.88, texture: dawnTexture },
    ],
  };

  class MeguruStoryScore {
    constructor(options) {
      this.act = options.act;
      this.scenes = PRESETS[options.act] || [];
      this.reducedMotion = options.reducedMotion || (() => false);
      this.muted = options.muted || (() => false);
      this.noiseBuffer = options.noiseBuffer;
      this.backgroundMusic = options.backgroundMusic !== false;
      this.backgroundMusicActive = true;
      this.ctx = null;
      this.output = null;
      this.musicBus = null;
      this.padFilter = null;
      this.voices = [];
      this.currentIndex = 0;
      this.step = 0;
      this.timer = null;
      this.started = false;
    }

    attach(ctx, output) {
      if (this.started || !ctx || !output || !this.scenes.length) return;
      this.ctx = ctx;
      this.output = output;
      this.started = true;
      const now = ctx.currentTime;
      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = this.backgroundMusicActive ? MUSIC_BUS_LEVEL : 0;
      this.musicBus.connect(output);
      this.padFilter = ctx.createBiquadFilter();
      this.padFilter.type = "lowpass";
      this.padFilter.frequency.value = 1400;
      this.padFilter.Q.value = 0.28;
      this.padFilter.connect(this.musicBus);

      const chord = this.scenes[this.currentIndex]?.chord || [146.83, 220, 293.66, 369.99];
      if (this.backgroundMusic) {
        for (let index = 0; index < 4; index += 1) {
          const fundamental = ctx.createOscillator();
          const harmonic = ctx.createOscillator();
          const harmonicGain = ctx.createGain();
          const voiceGain = ctx.createGain();
          fundamental.type = index % 2 ? "sine" : "triangle";
          harmonic.type = "sine";
          fundamental.frequency.value = chord[index];
          harmonic.frequency.value = chord[index] * 2;
          fundamental.detune.value = [-5, 3, -2, 5][index];
          harmonic.detune.value = [4, -3, 6, -4][index];
          harmonicGain.gain.value = 0.17;
          voiceGain.gain.value = 0.0001;
          fundamental.connect(voiceGain);
          harmonic.connect(harmonicGain).connect(voiceGain);
          voiceGain.connect(this.padFilter);
          fundamental.start(now);
          harmonic.start(now);
          this.voices.push({ fundamental, harmonic, gain: voiceGain });
        }
      }

      this.setScene(this.currentIndex, true);
      document.dispatchEvent(new CustomEvent("meguru-score-ready", { detail: { act: this.act } }));
    }

    setBackgroundMusicActive(active) {
      const next = Boolean(active);
      const changed = this.backgroundMusicActive !== next;
      this.backgroundMusicActive = next;
      if (!this.backgroundMusic || !this.started || !this.ctx || !this.musicBus) return;
      const now = this.ctx.currentTime;
      this.musicBus.gain.cancelScheduledValues(now);
      this.musicBus.gain.setTargetAtTime(next ? MUSIC_BUS_LEVEL : 0, now, next ? 0.35 : 0.18);
      window.clearTimeout(this.timer);
      this.timer = null;
      if (next && changed) this.timer = window.setTimeout(() => this.schedule(), 180);
    }

    setScene(index, force = false) {
      if (!Number.isInteger(index) || !this.scenes[index]) return;
      const changed = force || this.currentIndex !== index;
      this.currentIndex = index;
      if (!this.started || !this.ctx) return;
      const profile = this.scenes[index];
      const now = this.ctx.currentTime;
      this.padFilter.frequency.setTargetAtTime(profile.cutoff, now, 0.65);
      this.voices.forEach((voice, voiceIndex) => {
        const frequency = profile.chord[voiceIndex];
        voice.fundamental.frequency.setTargetAtTime(frequency, now, 0.55);
        voice.harmonic.frequency.setTargetAtTime(frequency * 2, now, 0.55);
        voice.gain.gain.setTargetAtTime(0.0135 * profile.pad * (1 - voiceIndex * 0.1), now, 0.85);
      });
      if (changed) {
        this.step = 0;
        window.clearTimeout(this.timer);
        this.timer = null;
        if (this.backgroundMusic && this.backgroundMusicActive) this.timer = window.setTimeout(() => this.schedule(), 180);
        document.dispatchEvent(new CustomEvent("meguru-score-scene", {
          detail: { act: this.act, index, name: profile.name },
        }));
      }
    }

    schedule() {
      window.clearTimeout(this.timer);
      if (!this.started || !this.ctx || !this.backgroundMusic || !this.backgroundMusicActive) return;
      const profile = this.scenes[this.currentIndex];
      const note = profile.melody[this.step % profile.melody.length];
      if (note && !document.hidden && !this.muted() && this.ctx.state === "running") {
        const duration = this.reducedMotion() ? 2.2 : 3.1;
        this.melodyNote(note, this.ctx.currentTime, duration, 0.025, this.step);
      }
      this.step += 1;
      const interval = profile.tempo * (this.reducedMotion() ? 1.25 : 1);
      this.timer = window.setTimeout(() => this.schedule(), interval);
    }

    melodyNote(frequency, start, duration, peak, step) {
      const ctx = this.ctx;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 2600;
      let destination = this.musicBus;
      if (typeof ctx.createStereoPanner === "function" && !this.reducedMotion()) {
        const pan = ctx.createStereoPanner();
        pan.pan.value = step % 2 ? 0.18 : -0.18;
        filter.connect(pan).connect(this.musicBus);
      } else {
        filter.connect(destination);
      }
      [1, 2].forEach((harmonic) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = harmonic === 1 ? "sine" : "triangle";
        osc.frequency.value = frequency * harmonic;
        const level = harmonic === 1 ? peak : peak * 0.14;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(level, start + 0.09);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        osc.connect(gain).connect(filter);
        osc.start(start);
        osc.stop(start + duration + 0.05);
      });
    }

    tone(frequency, start, duration, peak, type = "sine", endFrequency = null) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, start);
      if (endFrequency) osc.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + Math.min(0.09, duration * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain).connect(this.output);
      osc.start(start);
      osc.stop(start + duration + 0.04);
    }

    noise(start, duration, peak, type, from, to, q = 0.45, rate = 1) {
      const source = this.ctx.createBufferSource();
      source.buffer = this.noiseBuffer();
      source.playbackRate.value = rate;
      const filter = this.ctx.createBiquadFilter();
      filter.type = type;
      filter.Q.value = q;
      filter.frequency.setValueAtTime(from, start);
      filter.frequency.exponentialRampToValueAtTime(to, start + duration);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + Math.min(0.12, duration * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      source.connect(filter).connect(gain).connect(this.output);
      source.start(start);
      source.stop(start + duration + 0.04);
    }

    cue(name) {
      if (!this.started || !this.ctx || this.ctx.state === "closed") return;
      const now = this.ctx.currentTime;
      const chord = (notes, spacing = 0.16, duration = 2.8, peak = 0.025) => {
        notes.forEach((frequency, index) => this.tone(frequency, now + index * spacing, duration, peak));
      };
      if (name === "awaken") chord([293.66, 440, 587.33], 0.22, 3.4, 0.023);
      else if (name === "approach") chord([220, 293.66, 369.99], 0.17, 2.5, 0.022);
      else if (name === "heartbeat") {
        this.tone(64, now, 0.22, 0.05, "sine", 46);
        this.tone(58, now + 0.25, 0.25, 0.038, "sine", 43);
      } else if (name === "eye") chord([392, 587.33, 783.99], 0.25, 3.2, 0.026);
      else if (name === "touch") chord([293.66, 440, 659.25, 880], 0.18, 3.6, 0.025);
      else if (name === "observe") chord([440, 659.25], 0.11, 1.4, 0.016);
      else if (name === "page") {
        this.noise(now, 0.46, 0.055, "bandpass", 850, 2600, 0.4, 1.6);
        this.noise(now + 0.2, 0.52, 0.038, "highpass", 1100, 3100, 0.35, 1.85);
        this.tone(196, now, 0.2, 0.016, "triangle", 164.81);
      } else if (name === "book") {
        this.tone(82.41, now, 0.5, 0.025, "triangle", 65.41);
        this.noise(now + 0.08, 0.62, 0.06, "bandpass", 720, 2450, 0.38, 1.45);
        this.noise(now + 0.38, 0.7, 0.042, "highpass", 950, 3000, 0.32, 1.8);
        chord([392, 587.33, 783.99], 0.26, 3.3, 0.022);
      } else if (name === "sparkle") chord([523.25, 659.25, 783.99, 1046.5, 1318.51], 0.12, 2.7, 0.021);
      else if (name === "recover") chord([196, 246.94, 293.66, 392], 0.24, 3.6, 0.027);
      else if (name === "sky") {
        this.noise(now, 1.25, 0.035, "highpass", 650, 1650, 0.32, 1.25);
        chord([587.33, 880, 1174.66], 0.22, 3.1, 0.019);
      } else if (name === "incident") {
        this.noise(now, 1.4, this.reducedMotion() ? 0.04 : 0.075, "bandpass", 1450, 180, 0.38, 1.1);
        this.tone(110, now + 0.12, 1.35, 0.04, "triangle", 48);
        chord([233.08, 220, 196], 0.25, 1.8, 0.019);
      } else if (name === "landing") {
        this.noise(now, 1.5, 0.045, "lowpass", 540, 150, 0.35, 0.8);
        this.tone(73.42, now + 0.15, 1.1, 0.026, "sine", 55);
      } else if (name === "egg") chord([659.25, 783.99, 987.77, 1318.51], 0.2, 3.5, 0.024);
      else if (name === "farewell") chord([293.66, 440, 659.25], 0.32, 3.8, 0.023);
      else if (name === "new-day") chord([261.63, 329.63, 392, 523.25], 0.22, 4, 0.025);
      else if (name === "resolve") chord([392, 493.88, 587.33, 783.99], 0.24, 4.4, 0.026);
      else return;
      document.dispatchEvent(new CustomEvent("meguru-sound-cue", { detail: { act: this.act, name } }));
    }
  }

  window.MeguruStoryScore = MeguruStoryScore;
})();
