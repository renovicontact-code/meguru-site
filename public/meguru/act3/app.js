(() => {
  "use strict";

  const $ = (selector) => document.querySelector(selector);
  const app = $("#app");
  const layers = [$("#scene-layer-a"), $("#scene-layer-b")];
  const storyPanel = $("#story-panel");
  const narration = $("#narration");
  const narrationLive = $("#narration-live");
  const advanceButton = $("#advance-button");
  const choiceArea = $("#choice-area");
  const choicesNode = $("#choices");
  const sceneNumber = $("#scene-number");
  const titleScreen = $("#title-screen");
  const startButton = $("#start-button");
  const ending = $("#ending");
  const replayButton = $("#replay-button");
  const soundButton = $("#sound-button");
  const toastNode = $("#toast");
  const memoryLabel = $("#memory-label");
  const memoryCount = $("#memory-count");
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  const SCENES = [
    {
      cut: 1,
      image: "01-current-recovered.webp",
      focus: "50% 50%",
      mobileFocus: "50% 50%",
      place: "lake",
      lines: [
        "学びを伝えたあとの朝靄が、湖畔に残っている。",
        "龍：「……思い出してきました。」"
      ],
      choices: [
        { id: "touch-memory", label: "龍の記憶をたどる", action: "touchMemory" },
        {
          id: "watch-now",
          label: "今は見守る",
          secondary: true,
          observation: "龍は、こちらを見たまま、穏やかな呼吸を続けている。"
        }
      ]
    },
    {
      cut: 2,
      image: "02-egg-takeoff.webp",
      focus: "50% 50%",
      mobileFocus: "50% 48%",
      place: "lake",
      memory: "old",
      memoryText: "龍の記憶",
      lines: [
        "銀灰の龍は、胸元でひとつの卵をそっと抱えていた。",
        "卵を託せる人を探すため、大きな翼を広げて飛び立とうとしている。"
      ],
      choices: [
        { id: "open-sky-memory", label: "飛び立った空をたどる", next: 2 },
        { id: "return-from-opening", label: "現在へ戻る", action: "returnPresent", secondary: true }
      ]
    },
    {
      cut: 3,
      image: "03-sky-search-village.webp",
      focus: "50% 50%",
      mobileFocus: "50% 45%",
      place: "sky",
      memory: "old",
      memoryText: "龍の記憶",
      lines: [
        "雲の下に見える山村へ目を向け、卵を託せる人を探す。",
        "翼の風に気づいた人々が、小さく空を見上げていた。"
      ],
      choices: [
        { id: "track-dragon", label: "別の土地も探す", next: 3 },
        {
          id: "view-distant-sky",
          label: "村の人々を見つめる",
          secondary: true,
          observation: "龍は速度を落とし、卵を壊さないよう抱え直しながら、村の人々を見下ろしている。"
        },
        { id: "return-from-sky", label: "現在へ戻る", action: "returnPresent", secondary: true }
      ]
    },
    {
      cut: 3,
      image: "03-sky-search-regions.webp",
      focus: "50% 50%",
      mobileFocus: "50% 45%",
      place: "sky",
      memory: "old",
      memoryText: "龍の記憶",
      lines: [
        "森と湖、海岸と遠くの町まで、いくつもの土地を見渡していく。",
        "誰なら卵を安心して託せるのか、龍は地上の人々を探し続けた。"
      ],
      choices: [
        { id: "track-from-distant", label: "さらに遠くへ進む", next: 4 },
        { id: "return-main-sky", label: "山村の上空へ戻る", next: 2, secondary: true },
        { id: "return-from-distant", label: "現在へ戻る", action: "returnPresent", secondary: true }
      ]
    },
    {
      cut: 4,
      image: "04-lightning-egg.webp",
      focus: "50% 50%",
      mobileFocus: "50% 45%",
      place: "sky",
      memory: "old",
      memoryText: "龍の記憶",
      effect: "incident",
      lines: [
        "雷雲を抜けようとした瞬間、雷が龍の翼を直撃した。",
        "体勢を崩す中で、龍は卵を壊さないよう、両腕でしっかりと抱きしめた。"
      ],
      choices: [
        { id: "follow-descent", label: "墜落のあとをたどる", next: 5 },
        { id: "return-from-incident", label: "現在へ戻る", action: "returnPresent", secondary: true }
      ]
    },
    {
      cut: 5,
      image: "05-crash-egg.webp",
      focus: "50% 50%",
      mobileFocus: "50% 52%",
      place: "lake",
      memory: "old",
      memoryText: "龍の記憶",
      lines: [
        "木々の枝を折りながら、龍は湖のほとりへ墜ちた。",
        "気を失った腕の中で、卵は無事に守られていた。"
      ],
      choices: [
        { id: "follow-awakening", label: "意識が戻るまでを見る", next: 6 },
        { id: "return-from-unconscious", label: "現在へ戻る", action: "returnPresent", secondary: true }
      ]
    },
    {
      cut: 6,
      image: "05-lakeside-landing.webp",
      focus: "51% 50%",
      mobileFocus: "50% 50%",
      place: "lake",
      memory: "old",
      memoryText: "龍の記憶",
      lines: [
        "薄れていた意識が、水の気配に導かれて戻る。",
        "湖のほとりで、龍はゆっくりとまぶたを開いた。"
      ],
      choices: [
        { id: "return-after-landing", label: "現在へ戻る", next: 8 },
        { id: "overlook-lakeside", label: "この場所を見渡す", next: 7, secondary: true }
      ]
    },
    {
      cut: 6,
      image: "05-lakeside-overlook.webp",
      focus: "50% 50%",
      mobileFocus: "42% 50%",
      place: "lake",
      memory: "old",
      memoryText: "龍の記憶",
      lines: [
        "木立と岩、湖岸のかたちは、はじめに龍と出会った場所と同じだった。"
      ],
      choices: [
        { id: "return-landing", label: "龍のそばへ戻る", next: 6 },
        { id: "return-from-overlook", label: "現在へ戻る", next: 8, secondary: true }
      ]
    },
    {
      cut: 7,
      image: "01-current-recovered.webp",
      focus: "50% 50%",
      mobileFocus: "50% 50%",
      place: "lake",
      lines: [
        "龍：「卵を託せる人を探して、空を飛んでいたのです。」",
        "龍：「その途中で雷に打たれ、目覚めたあと、あなたに出会いました。」"
      ],
      choices: [
        { id: "stay-after-truth", label: "龍のそばにとどまる", next: 9 }
      ]
    },
    {
      cut: 8,
      image: "01-current-recovered.webp",
      focus: "50% 50%",
      mobileFocus: "50% 50%",
      place: "lake",
      lines: [
        "龍は、回復したまま、静かにこちらを見ている。"
      ],
      choices: [
        { id: "review-memory", label: "もう一度、記憶を見る", action: "touchMemory", secondary: true },
        { id: "listen-beside-dragon", label: "龍のそばで、話の続きを聞く", final: true }
      ]
    }
  ];

  function readSaved() {
    try {
      const parsed = JSON.parse(localStorage.getItem("meguru-echo-prototype-v1") || "{}");
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  const saved = readSaved();
  const state = {
    view: "title",
    sceneIndex: 0,
    lines: [],
    lineIndex: 0,
    onLinesDone: null,
    typing: false,
    typeTimer: null,
    lineToken: 0,
    inputLockedUntil: 0,
    reducedMotion: window.MeguruStoryMotion?.isReduced(saved.motionPreference) ?? (saved.motionPreference === "reduced" || motionQuery.matches),
    muted: saved.soundOn === false,
    observed: new Set(),
    timers: [],
    transitionTarget: null,
    transitionLines: null
  };


  function later(callback, delay) {
    const timer = window.setTimeout(callback, delay);
    state.timers.push(timer);
    return timer;
  }

  function clearTimers() {
    state.timers.forEach((timer) => window.clearTimeout(timer));
    state.timers = [];
  }

  function lockInput(milliseconds = 240) {
    state.inputLockedUntil = performance.now() + milliseconds;
  }

  function canInput() {
    return performance.now() >= state.inputLockedUntil;
  }

  function toast(message) {
    toastNode.textContent = message;
    toastNode.classList.add("show");
    window.clearTimeout(toast.timer);
    toast.timer = window.setTimeout(() => toastNode.classList.remove("show"), 1600);
  }

  class Soundscape {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.presentBus = null;
      this.recallBus = null;
      this.presentBuffer = null;
      this.presentSource = null;
      this.presentBgmGain = null;
      this.presentBgmBaseGain = 0.081 * 1.4; // 2026年12月：30%下げたあと、BGM全体を倍にした
      this.recallAudio = null;
      this.recallBgmGain = null;
      this.memoryMode = false;
      this.started = false;
      this.sharedNoise = null;
      this.sceneIndex = 0;
      this.score = typeof window.MeguruStoryScore === "function"
        ? new window.MeguruStoryScore({
            act: 3,
            backgroundMusic: false,
            reducedMotion: () => state.reducedMotion,
            muted: () => state.muted,
            noiseBuffer: () => this.noiseBuffer(),
          })
        : null;
    }

    ensure() {
      if (this.started) {
        if (this.ctx?.state === "suspended") this.ctx.resume().catch(() => {});
        if (this.memoryMode) {
          if (this.recallAudio?.paused && !state.muted && !document.hidden) this.recallAudio.play().catch(() => {});
        } else if (!this.presentSource) {
          this.restartPresentScore();
        }
        return;
      }
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      try {
        this.ctx = new AudioContext();
        this.master = this.ctx.createGain();
        this.master.gain.value = state.muted ? 0 : 1.16;
        this.master.connect(this.ctx.destination);
        this.started = true;
        this.startAmbience();
      } catch (_) {}
    }

    noiseBuffer() {
      if (this.sharedNoise) return this.sharedNoise;
      const length = Math.floor(this.ctx.sampleRate * 4);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let seed = 41723;
      let last = 0;
      for (let index = 0; index < length; index += 1) {
        seed = (seed * 16807) % 2147483647;
        const white = (seed / 2147483647) * 2 - 1;
        last = last * 0.985 + white * 0.015;
        data[index] = last * 3.2;
      }
      this.sharedNoise = buffer;
      return buffer;
    }

    startAmbience() {
      this.presentBus = this.ctx.createGain();
      this.presentBus.gain.value = 0.82;
      this.presentBus.connect(this.master);
      this.recallBus = this.ctx.createGain();
      this.recallBus.gain.value = 0;
      this.recallBus.connect(this.master);
      this.startPresentScore();
      this.startRecallScore();
      this.score?.attach(this.ctx, this.master);
      if (this.memoryMode) this.setMemoryMode(true);
    }

    startPresentScore() {
      this.presentBgmGain = this.ctx.createGain();
      // 添付音源のラウドネスに合わせ、ほかの指定BGMと同程度の出力に調整する。
      this.presentBgmGain.gain.value = this.memoryMode ? 0 : this.presentBgmBaseGain;
      this.presentBgmGain.connect(this.master);
      // 初回だけデコードし、以降は同じバッファから0秒のループ音源を作り直す。
      fetch("./assets/audio/act3-bgm.mp3")
        .then((response) => {
          if (!response.ok) throw new Error("present score load failed");
          return response.arrayBuffer();
        })
        .then((data) => this.ctx.decodeAudioData(data))
        .then((buffer) => {
          this.presentBuffer = buffer;
          this.restartPresentScore();
        })
        .catch(() => {});
    }

    restartPresentScore() {
      const previousSource = this.presentSource;
      this.presentSource = null;
      if (previousSource) {
        try { previousSource.stop(); } catch (_) {}
        previousSource.disconnect();
      }
      if (!this.presentBuffer || this.memoryMode || state.muted || document.hidden) return;

      // HTMLAudioのseekずれを避け、回想からの復帰ごとにバッファの0秒から再生する。
      this.presentSource = this.ctx.createBufferSource();
      this.presentSource.buffer = this.presentBuffer;
      this.presentSource.loop = true;
      this.presentSource.connect(this.presentBgmGain);
      this.presentSource.start(0, 0);
    }

    startRecallScore() {
      this.recallAudio = new Audio("../shared/audio/past-memory.mp3");
      this.recallAudio.loop = true;
      this.recallAudio.preload = "auto";
      const recallSource = this.ctx.createMediaElementSource(this.recallAudio);
      this.recallBgmGain = this.ctx.createGain();
      // 添付音源のラウドネスに合わせ、ほかの指定BGMと同程度の出力に調整する。
      this.recallBgmGain.gain.value = 0.153 * 1.4; // 2026年12月：30%下げたあと、BGM全体を倍にした
      recallSource.connect(this.recallBgmGain).connect(this.recallBus);
    }

    setMemoryMode(active) {
      const next = Boolean(active);
      const changed = this.memoryMode !== next;
      this.memoryMode = next;
      app.dataset.sound = this.memoryMode ? "recall" : "present";
      if (!this.started || !this.ctx) return;
      const now = this.ctx.currentTime;
      this.recallBus.gain.cancelScheduledValues(now);
      this.presentBus.gain.cancelScheduledValues(now);
      this.recallBus.gain.setTargetAtTime(this.memoryMode ? 0.72 : 0, now, this.memoryMode ? 0.55 : 0.22);
      this.presentBus.gain.setTargetAtTime(this.memoryMode ? 0.2 : 0.82, now, 0.45);
      if (this.presentBgmGain) {
        this.presentBgmGain.gain.cancelScheduledValues(now);
        this.presentBgmGain.gain.setTargetAtTime(
          this.memoryMode ? 0 : this.presentBgmBaseGain,
          now,
          this.memoryMode ? 0.18 : 0.35
        );
      }
      if (this.recallAudio) {
        if (this.memoryMode) {
          if (changed) {
            try { this.recallAudio.currentTime = 0; } catch (_) {}
          }
          if (!state.muted && !document.hidden) this.recallAudio.play().catch(() => {});
        } else {
          this.recallAudio.pause();
        }
      }
      if (!this.memoryMode && (changed || !this.presentSource)) this.restartPresentScore();
    }

    setScene(index) {
      this.sceneIndex = index;
      app.dataset.score = `act3-${index + 1}`;
      this.score?.setScene(index);
    }

    cue(name) {
      this.score?.cue(name);
    }

    setMuted(muted) {
      if (!this.master || !this.ctx) return;
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.setTargetAtTime(muted ? 0 : 1.16, this.ctx.currentTime, 0.04);
    }

    staticBurst(duration = 0.85, strength = 1) {
      if (!this.started) return;
      const now = this.ctx.currentTime;
      const source = this.ctx.createBufferSource();
      source.buffer = this.noiseBuffer();
      const highpass = this.ctx.createBiquadFilter();
      highpass.type = "highpass";
      highpass.frequency.value = 720;
      const lowpass = this.ctx.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.setValueAtTime(4800, now);
      lowpass.frequency.exponentialRampToValueAtTime(1350, now + duration);
      const gain = this.ctx.createGain();
      const level = (state.reducedMotion ? 0.035 : 0.075) * strength;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(level, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      source.connect(highpass).connect(lowpass).connect(gain).connect(this.master);
      source.start(now);
      source.stop(now + duration + 0.05);
    }

    sandstormWhoosh() {
      if (!this.started || state.muted) return;
      const now = this.ctx.currentTime;
      const duration = state.reducedMotion ? 0.9 : 2.35;
      const source = this.ctx.createBufferSource();
      source.buffer = this.noiseBuffer();
      source.playbackRate.value = 1.18;

      const highpass = this.ctx.createBiquadFilter();
      highpass.type = "highpass";
      highpass.frequency.value = 240;
      const windFilter = this.ctx.createBiquadFilter();
      windFilter.type = "bandpass";
      windFilter.Q.value = 0.36;
      windFilter.frequency.setValueAtTime(420, now);
      windFilter.frequency.exponentialRampToValueAtTime(1680, now + duration * 0.42);
      windFilter.frequency.exponentialRampToValueAtTime(760, now + duration);

      const gain = this.ctx.createGain();
      const level = state.reducedMotion ? 0.035 : 0.16;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(level * 0.62, now + duration * 0.08);
      gain.gain.exponentialRampToValueAtTime(level, now + duration * 0.43);
      gain.gain.exponentialRampToValueAtTime(level * 0.72, now + duration * 0.58);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      source.connect(highpass).connect(windFilter).connect(gain);
      if (typeof this.ctx.createStereoPanner === "function" && !state.reducedMotion) {
        const pan = this.ctx.createStereoPanner();
        pan.pan.setValueAtTime(-0.38, now);
        pan.pan.linearRampToValueAtTime(0.32, now + duration * 0.82);
        gain.connect(pan).connect(this.master);
      } else {
        gain.connect(this.master);
      }
      source.start(now);
      source.stop(now + duration + 0.05);
    }

    water() {
      if (!this.started) return;
      const now = this.ctx.currentTime;
      const source = this.ctx.createBufferSource();
      source.buffer = this.noiseBuffer();
      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(850, now);
      filter.frequency.linearRampToValueAtTime(1380, now + 0.9);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.11, now + 0.2);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);
      source.connect(filter).connect(gain).connect(this.master);
      source.start(now);
    }

    contact() {
      if (!this.started) return;
      const now = this.ctx.currentTime;
      [196, 293.66].forEach((frequency, index) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, now + index * 0.35);
        gain.gain.exponentialRampToValueAtTime(0.045, now + 0.6 + index * 0.35);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.8 + index * 0.35);
        osc.connect(gain).connect(this.master);
        osc.start(now + index * 0.35);
        osc.stop(now + 4.1 + index * 0.35);
      });
    }
  }

  const sound = new Soundscape();

  function syncSoundButton() {
    soundButton.setAttribute("aria-pressed", String(!state.muted));
    soundButton.setAttribute("aria-label", state.muted ? "音をつける" : "音を消す");
  }

  function toggleSound() {
    state.muted = !state.muted;
    if (!state.muted) sound.ensure();
    sound.setMuted(state.muted);
    syncSoundButton();
    try {
      const current = readSaved();
      current.soundOn = !state.muted;
      localStorage.setItem("meguru-echo-prototype-v1", JSON.stringify(current));
    } catch (_) {}
    toast(state.muted ? "音を消しました" : "音をつけました");
  }

  function applyMotionPreference() {
    const current = readSaved();
    state.reducedMotion = window.MeguruStoryMotion?.isReduced(current.motionPreference) ?? (current.motionPreference === "reduced" || motionQuery.matches);
    app.classList.toggle("reduce-motion", state.reducedMotion);
    window.MeguruStoryMotion?.sync();
    if (state.reducedMotion && state.typing) finishTyping();
    if (state.reducedMotion && state.view === "transition" && Number.isInteger(state.transitionTarget)) {
      const target = state.transitionTarget;
      const lines = state.transitionLines;
      clearTimers();
      app.dataset.effect = "none";
      app.removeAttribute("data-contact");
      goToScene(target, lines, true);
    } else {
      sound.setMemoryMode(app.dataset.memory === "old");
    }
  }

  function createParticles() {
    const container = $("#particles");
    const fragment = document.createDocumentFragment();
    let seed = 7919;
    for (let index = 0; index < 24; index += 1) {
      seed = (seed * 48271) % 2147483647;
      const x = 6 + (seed % 880) / 10;
      seed = (seed * 48271) % 2147483647;
      const y = 18 + (seed % 650) / 10;
      seed = (seed * 48271) % 2147483647;
      const particle = document.createElement("span");
      particle.className = "particle";
      particle.style.setProperty("--x", `${x}%`);
      particle.style.setProperty("--y", `${y}%`);
      particle.style.setProperty("--s", `${1 + (seed % 19) / 10}px`);
      particle.style.setProperty("--d", `${9 + (seed % 80) / 10}s`);
      particle.style.setProperty("--delay", `${-1 * (seed % 110) / 10}s`);
      particle.style.setProperty("--dx", `${-28 + (seed % 56)}px`);
      fragment.appendChild(particle);
    }
    container.replaceChildren(fragment);
  }

  function setLayerImage(layer, scene) {
    const image = layer.querySelector("img");
    const portraitSource = layer.querySelector(".portrait-source");
    image.dataset.fallback = "";
    if (portraitSource) {
      portraitSource.srcset = `./assets/illustrations/portrait/${scene.image}`;
    }
    image.src = `./assets/illustrations/${scene.image}`;
    image.style.setProperty("--focus", scene.focus);
    image.style.setProperty("--mobile-focus", scene.mobileFocus);
    image.onerror = () => {
      if (image.dataset.fallback === "true") return;
      image.dataset.fallback = "true";
      if (portraitSource) {
        portraitSource.srcset = "./assets/illustrations/portrait/01-current-recovered.webp";
      }
      image.src = "./assets/illustrations/01-current-recovered.webp";
    };
  }

  const sceneFader = window.MeguruSceneFade.create({
    layers,
    setImage: setLayerImage,
    getReducedMotion: () => state.reducedMotion,
  });

  function showSceneImage(index, immediate = false) {
    return sceneFader.show(SCENES[index], { immediate });
  }

  function clearTyping() {
    window.clearInterval(state.typeTimer);
    state.typeTimer = null;
    state.typing = false;
    narration.classList.remove("typing");
  }

  function finishTyping() {
    if (!state.typing) return;
    clearTyping();
    narration.textContent = state.lines[state.lineIndex];
  }

  function hideChoices() {
    choiceArea.hidden = true;
    choicesNode.replaceChildren();
  }

  function renderLine() {
    clearTyping();
    hideChoices();
    storyPanel.hidden = false;
    advanceButton.hidden = false;
    const line = state.lines[state.lineIndex];
    narrationLive.textContent = line;

    if (state.reducedMotion) {
      narration.textContent = line;
      return;
    }

    narration.textContent = "";
    narration.classList.add("typing");
    state.typing = true;
    const token = ++state.lineToken;
    const characters = Array.from(line);
    let index = 0;
    state.typeTimer = window.setInterval(() => {
      if (token !== state.lineToken) {
        clearTyping();
        return;
      }
      index += 1;
      narration.textContent = characters.slice(0, index).join("");
      if (index >= characters.length) finishTyping();
    }, 39);
  }

  function playLines(lines, onDone) {
    state.lines = lines;
    state.lineIndex = 0;
    state.onLinesDone = onDone;
    state.lineToken += 1;
    renderLine();
    lockInput(160);
  }

  function makeChoice(choice) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `choice-button${choice.secondary ? " secondary" : ""}${choice.final ? " final-choice" : ""}`;
    button.dataset.choiceId = choice.id;
    const label = document.createElement("span");
    label.textContent = choice.label;
    button.append(label);
    button.addEventListener("click", () => {
      if (!canInput()) return;
      sound.ensure();
      lockInput(choice.final ? 650 : 320);
      choicesNode.querySelectorAll("button").forEach((item) => { item.disabled = true; });
      if (choice.final) {
        finishAct();
      } else if (choice.observation) {
        state.observed.add(choice.id);
        sound.cue("observe");
        playLines([choice.observation], showChoices);
      } else if (choice.action === "touchMemory") {
        beginMemoryTransition(1);
      } else if (choice.action === "returnPresent") {
        returnToPresent();
      } else {
        navigateToScene(choice.next);
      }
    });
    choicesNode.appendChild(button);
  }

  function showChoices() {
    clearTyping();
    storyPanel.hidden = false;
    advanceButton.hidden = true;
    choiceArea.hidden = false;
    choicesNode.replaceChildren();
    const scene = SCENES[state.sceneIndex];
    scene.choices.filter((choice) => !choice.observation || !state.observed.has(choice.id)).forEach(makeChoice);
  }

  function advance() {
    if (!canInput() || storyPanel.hidden || advanceButton.hidden || state.view !== "story") return;
    sound.ensure();
    lockInput(200);
    if (state.typing) {
      finishTyping();
      return;
    }
    if (state.lineIndex < state.lines.length - 1) {
      state.lineIndex += 1;
      renderLine();
      return;
    }
    const callback = state.onLinesDone;
    state.onLinesDone = null;
    if (callback) callback();
  }

  function goToScene(index, overrideLines = null, immediate = false) {
    if (!Number.isInteger(index) || !SCENES[index]) return;
    const scene = SCENES[index];
    state.view = "story";
    state.transitionTarget = null;
    state.transitionLines = null;
    state.sceneIndex = index;
    app.dataset.view = "story";
    app.dataset.scene = String(index + 1);
    app.dataset.memory = scene.memory || "none";
    app.dataset.place = scene.place || "lake";
    app.dataset.effect = scene.effect || "none";
    app.removeAttribute("data-contact");
    sceneNumber.textContent = String(scene.cut).padStart(2, "0");
    memoryLabel.hidden = !scene.memory;
    memoryCount.hidden = !scene.memory;
    if (scene.memory) {
      memoryLabel.querySelector("span").textContent = "過去の残響";
      memoryCount.textContent = `${String(index).padStart(2, "0")} / 07`;
    }
    sound.setMemoryMode(Boolean(scene.memory));
    sound.setScene(index);
    if (index === 2 || index === 3) sound.cue("sky");
    if (index === 4) sound.cue("incident");
    if (index === 5) sound.cue("landing");
    if (index === 8) sound.cue("recover");
    showSceneImage(index, immediate);
    playLines(overrideLines || scene.lines, showChoices);
  }

  function navigateToScene(index, overrideLines = null) {
    if (!Number.isInteger(index) || !SCENES[index]) return;
    const entersMemory = Boolean(SCENES[index].memory);
    const inMemory = app.dataset.memory === "old";
    if (entersMemory && !inMemory) beginMemoryTransition(index, overrideLines);
    else if (entersMemory && inMemory) shiftMemoryScene(index, overrideLines);
    else if (!entersMemory && inMemory) leaveMemoryTransition(index, overrideLines);
    else goToScene(index, overrideLines);
  }

  function beginMemoryTransition(target, overrideLines = null) {
    clearTyping();
    clearTimers();
    state.view = "transition";
    state.transitionTarget = target;
    state.transitionLines = overrideLines;
    app.dataset.view = "story";
    app.dataset.memory = "none";
    app.dataset.effect = state.reducedMotion ? "recall-enter" : "sandstorm-only";
    app.removeAttribute("data-contact");
    storyPanel.hidden = true;
    hideChoices();
    memoryLabel.hidden = true;
    memoryCount.hidden = true;
    sound.ensure();
    sound.setScene(9);

    // 接触演出は使わず、残響の砂嵐から直接、卵を抱えた過去の場面へ入る。
    const enterDelay = state.reducedMotion ? 60 : 850;
    lockInput(state.reducedMotion ? 120 : 2250);
    if (!state.reducedMotion) sound.sandstormWhoosh();
    later(() => {
      goToScene(target, overrideLines, true);
      app.dataset.effect = state.reducedMotion ? (SCENES[target].effect || "none") : "sandstorm-reveal";
      if (!state.reducedMotion) {
        later(() => { app.dataset.effect = SCENES[target].effect || "none"; }, 1350);
      }
    }, enterDelay);
  }

  function shiftMemoryScene(target, overrideLines = null) {
    clearTyping();
    clearTimers();
    state.view = "transition";
    state.transitionTarget = target;
    state.transitionLines = overrideLines;
    app.dataset.effect = "recall-shift";
    storyPanel.hidden = true;
    hideChoices();
    sound.staticBurst(0.5, 0.45);
    lockInput(state.reducedMotion ? 120 : 620);
    later(() => goToScene(target, overrideLines, state.reducedMotion), state.reducedMotion ? 60 : 420);
  }

  function leaveMemoryTransition(target, overrideLines = null) {
    clearTyping();
    clearTimers();
    state.view = "transition";
    state.transitionTarget = target;
    state.transitionLines = overrideLines;
    app.dataset.effect = "recall-exit";
    storyPanel.hidden = true;
    hideChoices();
    memoryLabel.hidden = true;
    memoryCount.hidden = true;
    sound.staticBurst(0.95, 0.8);
    sound.setScene(9);
    lockInput(state.reducedMotion ? 120 : 1100);
    later(() => goToScene(target, overrideLines, state.reducedMotion), state.reducedMotion ? 60 : 950);
  }

  function returnToPresent() {
    navigateToScene(0, [
      "現在の湖畔。龍は、回復した状態のまま、こちらを見ている。",
      "「なんだったんだ、あれは……。誰かの記憶？　いったい、誰の記憶なんだろう？」",
      "答えは出ない。それでも、卵をそっと抱えていた龍の姿は、はっきりと心に残っている。",
    ]);
  }

  function beginStory() {
    sound.ensure();
    clearTimers();
    clearTyping();
    state.view = "story";
    state.sceneIndex = 0;
    state.observed.clear();
    state.transitionTarget = null;
    state.transitionLines = null;
    app.dataset.view = "story";
    app.dataset.scene = "1";
    app.dataset.reveal = "open";
    app.dataset.memory = "none";
    app.dataset.place = "lake";
    app.dataset.effect = "none";
    app.removeAttribute("data-contact");
    sceneNumber.textContent = "01";
    ending.hidden = true;
    memoryLabel.hidden = true;
    memoryCount.hidden = true;
    storyPanel.hidden = true;
    hideChoices();
    showSceneImage(0, true);
    sound.setMemoryMode(false);
    sound.water();
    playLines(SCENES[0].lines, showChoices);
  }

  function finishAct() {
    clearTyping();
    clearTimers();
    state.view = "ending";
    state.transitionTarget = null;
    state.transitionLines = null;
    app.dataset.view = "ending";
    app.dataset.memory = "none";
    app.dataset.place = "lake";
    app.dataset.effect = "none";
    app.removeAttribute("data-contact");
    sceneNumber.textContent = "08";
    storyPanel.hidden = true;
    hideChoices();
    memoryLabel.hidden = true;
    memoryCount.hidden = true;
    sound.setMemoryMode(false);
    sound.setScene(10);
    sound.cue("resolve");
    ending.hidden = false;
    const heading = $("#ending-title");
    heading.setAttribute("tabindex", "-1");
    heading.focus({ preventScroll: true });
  }

  function returnToTitle() {
    clearTimers();
    clearTyping();
    state.view = "title";
    state.sceneIndex = 0;
    state.observed.clear();
    state.transitionTarget = null;
    state.transitionLines = null;
    app.dataset.view = "title";
    app.dataset.scene = "1";
    app.dataset.reveal = "open";
    app.dataset.memory = "none";
    app.dataset.place = "lake";
    app.dataset.effect = "none";
    app.removeAttribute("data-contact");
    sceneNumber.textContent = "01";
    ending.hidden = true;
    memoryLabel.hidden = true;
    memoryCount.hidden = true;
    storyPanel.hidden = true;
    hideChoices();
    showSceneImage(0, true);
    sound.setMemoryMode(false);
    sound.setScene(0);
    titleScreen.hidden = false;
    startButton.focus({ preventScroll: true });
  }

  function preloadImages() {
    const directory = window.matchMedia("(pointer: coarse)").matches
      ? "./assets/illustrations/portrait/"
      : "./assets/illustrations/";
    [...new Set(SCENES.map((scene) => scene.image))].forEach((filename) => {
      window.MeguruSceneFade.warm(`${directory}${filename}`);
    });
  }

  startButton.addEventListener("click", () => {
    if (!canInput()) return;
    lockInput(700);
    beginStory();
  });
  replayButton.addEventListener("click", returnToTitle);
  advanceButton.addEventListener("click", advance);
  soundButton.addEventListener("click", toggleSound);
  app.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest("button, a, input, textarea, select, [role='button']")) return;
    if (storyPanel.hidden || advanceButton.hidden || !choiceArea.hidden) return;
    advance();
  });

  document.addEventListener("click", () => sound.ensure(), { once: true, passive: true }); // iPhone が音を許すのは、指を離したとき
  document.addEventListener("keydown", (event) => {
    const activeTag = document.activeElement?.tagName;
    const focusIsControl = ["BUTTON", "A", "TEXTAREA", "INPUT", "SELECT"].includes(activeTag || "");
    if ((event.key === "Enter" || event.key === " ") && !focusIsControl && !advanceButton.hidden && !storyPanel.hidden) {
      event.preventDefault();
      if (!event.repeat) advance();
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (!sound.ctx) return;
    if (document.hidden) {
      sound.recallAudio?.pause();
      sound.ctx.suspend().catch(() => {});
    } else if (!state.muted) {
      sound.ctx.resume().catch(() => {});
      if (sound.memoryMode) {
        if (sound.recallAudio?.paused) sound.recallAudio.play().catch(() => {});
      } else if (!sound.presentSource) {
        sound.restartPresentScore();
      }
    }
  });
  if (typeof motionQuery.addEventListener === "function") motionQuery.addEventListener("change", applyMotionPreference);

  window.MeguruStoryMotion?.bind({
    getPreference: () => readSaved().motionPreference,
    onChange: applyMotionPreference,
  });
  createParticles();
  syncSoundButton();
  applyMotionPreference();
  sound.setScene(0);
  showSceneImage(0, true);
  window.setTimeout(preloadImages, 100);
})();
