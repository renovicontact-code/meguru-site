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
  const memoryLabel = $("#memory-label");
  const memoryCount = $("#memory-count");
  const memoryControls = $("#memory-controls");
  const memoryAdvanceButton = $("#memory-advance-button");
  const memoryAdvanceLabel = $("#memory-advance-label");
  const memoryRecord = $("#memory-record");
  const touchSequence = $("#touch-sequence");
  const touchCaptionKicker = $("#touch-caption-kicker");
  const touchCaptionText = $("#touch-caption-text");
  const touchLive = $("#touch-live");
  const bookHint = $("#book-hint");
  const bookScene = $("#book-scene");
  const bookOpeningCover = $("#book-opening-cover");
  const bookCloseButton = $("#book-close-button");
  const teachButton = $("#teach-button");
  const blankBookHome = $("#blank-book-home");
  const bookSceneKicker = $("#book-scene-kicker");
  const bookSceneTitle = $("#book-scene-title");
  const bookHintLabel = $("#book-hint-label");
  const reflectionInput = $("#reflection-input");
  const reflectionCount = $("#reflection-count");
  const reflectionError = $("#reflection-error");
  const toastNode = $("#toast");
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  const BLANK_BOOK = {
    id: null,
    title: "空白の学びの書",
    body: "ここには、まだ何も書かれていない。\n\n自分で学んだ内容を、自分の言葉で書き記せるようだ。",
    source: "",
    origin: "木陰の書庫で開いた空白の書",
  };

  const SCENES = [
    {
      image: "01-before-touch.webp",
      focus: "50% 49%",
      mobileFocus: "48% 51%",
      lines: [
        "湖畔の龍は、かすかな胸元の光を揺らしている。",
        "近づくほど、浅い呼吸と水の音だけが聞こえてくる。",
      ],
      choices: [
        { id: "touch", label: "心配な龍に、そっと触れてみる", action: "firstTouch" },
        {
          id: "breath",
          label: "そばで呼吸に耳を傾ける",
          secondary: true,
          observation: "翼の揺れと重なって、水の表面が細かく震えている。",
        },
      ],
    },
    {
      image: "02-memory-learning.webp",
      focus: "50% 48%",
      mobileFocus: "50% 48%",
      memory: "past",
      silent: true,
    },
    {
      image: "02b-memory-bookshelf.webp",
      focus: "50% 48%",
      mobileFocus: "50% 48%",
      memory: "past",
      silent: true,
    },
    {
      image: "03-memory-writing.webp",
      focus: "50% 48%",
      mobileFocus: "50% 48%",
      memory: "past",
      silent: true,
    },
    {
      image: "02-memory-book.webp",
      focus: "50% 48%",
      mobileFocus: "50% 48%",
      memory: "past",
      silent: true,
    },
    {
      image: "03-memory-vitality.webp",
      focus: "50% 48%",
      mobileFocus: "48% 48%",
      memory: "past",
      silent: true,
    },
    {
      image: "04-current-book.webp",
      focus: "49% 47%",
      mobileFocus: "51% 48%",
      lines: [
        "冷たい湖畔の空気が戻る。目の前には、さっきと同じ龍が横たわっている。",
        "「なんだったんだ、あれは……。誰かの記憶？　いったい、誰の記憶なんだろう？」",
        "答えは出ない。それでも、人が学んだことを自分の言葉にして、龍へ伝えていた光景は、はっきりと胸に残っている。",
        "龍の胸元の紋様を見ていると、木陰の書庫にあった円い印を思い出す。",
        "あの棚にも、記憶の中の本と同じ、開いた本の紋章が刻まれていた。",
      ],
      choices: [
        { id: "library", label: "木陰の書庫へ向かう", action: "openLibrary" },
        { id: "return", label: "記憶をもう一度見る", secondary: true, action: "secondTouch" },
        {
          id: "observe",
          label: "書庫の紋章を思い出す",
          secondary: true,
          observation: "書庫の柱と背表紙にあったのは、円の中に開いた本を描いた印。記憶の中で龍へ渡された本にも、同じ紋章があった。",
        },
      ],
    },
    {
      image: "05-learning-sent.webp",
      focus: "50% 49%",
      mobileFocus: "51% 49%",
      lines: ["開いた学びの書から、光の粒が龍の胸元へ流れていく。"],
      choices: [],
    },
    {
      image: "06-recovered.webp",
      focus: "50% 48%",
      mobileFocus: "50% 47%",
      lines: [
        "龍の重いまぶたが、わずかに持ち上がる。瞳の奥に、かすかな湖畔の光が戻っていた。",
        "けれど、記憶の中のように完全に元気になったわけではない。弱った姿から、ほんの少し良くなっただけだ。",
      ],
      choices: [{ id: "realize", label: "龍の変化を見つめる", next: 9 }],
    },
    {
      image: "06-recovered.webp",
      focus: "50% 47%",
      mobileFocus: "50% 46%",
      memory: "new",
      lines: [
        "本の頁には、さきほどの学びと、あなたの言葉が刻まれている。",
        "どうやら、学んだ内容を書いてこの龍に与えると、少しずつ成長するようだ。",
      ],
      choices: [{ id: "end", label: "すみかで学びを続ける", final: true }],
    },
  ];

  function readSaved() {
    try {
      const parsed = JSON.parse(localStorage.getItem("meguru-echo-prototype-v1") || "{}");
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function savedBook(bookId, saved = readSaved()) {
    const books = Array.isArray(saved.books) ? saved.books : [];
    const book = books.find((item) => item?.id === bookId);
    if (!book?.title || !book?.body) return null;
    return {
      id: String(book.id),
      title: String(book.title),
      body: String(book.body),
      source: book.source ? String(book.source) : "",
      origin: book.origin ? String(book.origin) : "あなたの学びの書",
    };
  }

  const saved = readSaved();
  const pendingId = typeof saved.dragonPendingBookId === "string" ? saved.dragonPendingBookId : "";
  const pendingBook = pendingId ? savedBook(pendingId, saved) : null;
  const givenBookIds = Array.isArray(saved.dragonGivenBookIds)
    ? saved.dragonGivenBookIds.filter((id) => typeof id === "string")
    : [];
  const latestGivenBookId = givenBookIds[givenBookIds.length - 1] || "";
  const recoveryBook = latestGivenBookId ? savedBook(latestGivenBookId, saved) : null;
  const resumeMode = new URLSearchParams(window.location.search).get("resume");
  const resumeLearning = resumeMode === "learning" && Boolean(pendingBook);
  const resumeRecovery = resumeMode === "recovery" && saved.dragonAct2Stage === "complete" && Boolean(recoveryBook);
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
    transitionTarget: null,
    transitionKind: null,
    bookReturnScene: 6,
    taught: null,
    resumeLearning,
    resumeRecovery,
    blankBook: !resumeLearning && !resumeRecovery,
    book: pendingBook || (resumeRecovery ? recoveryBook : null) || BLANK_BOOK,
    timers: [],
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
      this.recallAudio = null;
      this.recallBgmGain = null;
      this.started = false;
      this.sharedNoise = null;
      this.memoryMode = false;
      this.sceneIndex = 0;
      this.score = typeof window.MeguruStoryScore === "function"
        ? new window.MeguruStoryScore({
            act: 2,
            reducedMotion: () => state.reducedMotion,
            muted: () => state.muted,
            noiseBuffer: () => this.noiseBuffer(),
          })
        : null;
    }

    ensure() {
      if (this.started) {
        if (this.ctx?.state === "suspended") this.ctx.resume().catch(() => {});
        if (this.memoryMode && this.recallAudio?.paused && !state.muted && !document.hidden) this.recallAudio.play().catch(() => {});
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
      this.startRecallScore();
      this.score?.attach(this.ctx, this.master);
      if (this.memoryMode) this.setMemoryMode(true);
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
      this.score?.setBackgroundMusicActive(!this.memoryMode);
      if (!this.started || !this.ctx) return;
      const now = this.ctx.currentTime;
      this.recallBus.gain.cancelScheduledValues(now);
      this.presentBus.gain.cancelScheduledValues(now);
      this.recallBus.gain.setTargetAtTime(this.memoryMode ? 0.72 : 0, now, this.memoryMode ? 0.55 : 0.22);
      this.presentBus.gain.setTargetAtTime(this.memoryMode ? 0.2 : 0.82, now, 0.45);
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
    }

    setScene(index) {
      this.sceneIndex = index;
      app.dataset.score = `act2-${index + 1}`;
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

    teach() {
      if (!this.started) return;
      const now = this.ctx.currentTime;
      [261.63, 329.63, 392].forEach((frequency, index) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, now + index * 0.22);
        gain.gain.exponentialRampToValueAtTime(0.036, now + 0.7 + index * 0.22);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 4.4 + index * 0.22);
        osc.connect(gain).connect(this.master);
        osc.start(now + index * 0.22);
        osc.stop(now + 4.7 + index * 0.22);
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
    if (state.reducedMotion && state.view === "teaching") {
      clearTimers();
      goToScene(8);
    } else if (state.reducedMotion && state.view === "transition" && Number.isInteger(state.transitionTarget)) {
      const target = state.transitionTarget;
      const kind = state.transitionKind;
      clearTimers();
      if (kind === "enter") goToMemory(target);
      else goToScene(target);
    } else if (state.view === "memory") {
      app.dataset.effect = "none";
      sound.setMemoryMode(true);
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
      if (image.dataset.fallback) return;
      image.dataset.fallback = "true";
      if (portraitSource) {
        portraitSource.srcset = "./assets/illustrations/portrait/01-before-touch.webp";
      }
      image.src = "./assets/illustrations/01-before-touch.webp";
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

  function clearNarration() {
    clearTyping();
    state.lines = [];
    state.lineIndex = 0;
    state.onLinesDone = null;
    state.lineToken += 1;
    narration.textContent = "";
    narrationLive.textContent = "";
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

  function hideMemoryUI() {
    memoryControls.hidden = true;
    memoryLabel.hidden = true;
    memoryCount.hidden = true;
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

  function syncMemoryRecord() {
    if (!state.taught) return;
    $("#remembered-book-title").textContent = state.taught.title;
    $("#remembered-book-body").textContent = state.taught.body;
    $("#remembered-own-words").textContent = state.taught.words;
    $(".remembered-words").hidden = !state.taught.words;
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
      if (choice.final) finishAct();
      else if (choice.observation) {
        state.observed.add(choice.id);
        sound.cue("observe");
        playLines([choice.observation], showChoices);
      } else if (choice.action === "firstTouch" || choice.action === "secondTouch") enterMemory(1);
      else if (choice.action === "openBook") openBook();
      else if (choice.action === "openLibrary") goToLearningLibrary();
      else goToScene(choice.next);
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
    const choices = state.sceneIndex === 6 && state.resumeLearning
      ? [
          { id: "give", label: "書いた学びの書を開く", action: "openBook" },
          { id: "return", label: "記憶をもう一度見る", secondary: true, action: "secondTouch" },
        ]
      : scene.choices;
    bookHint.hidden = state.sceneIndex !== 6 || (!state.resumeLearning && !state.resumeRecovery);
    bookHintLabel.textContent = state.resumeRecovery ? "学びの書をもう一度開く" : "学びの書を開く";
    bookHint.setAttribute("aria-label", state.resumeRecovery ? "与えた学びの書をもう一度開く" : "完成した学びの書を開き、龍に与える");
    choices.filter((choice) => !choice.observation || !state.observed.has(choice.id)).forEach(makeChoice);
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

  function showTouchSequence(stage) {
    const contact = stage === "contact";
    touchSequence.dataset.stage = contact ? "contact" : "reach";
    touchSequence.hidden = false;
    touchCaptionKicker.textContent = contact ? "触れた瞬間" : "手を差し出す";
    touchCaptionText.textContent = contact
      ? "手のひらが、銀灰の鱗に触れた。"
      : "息を止めて、龍の頬へ手を伸ばす。";
    touchLive.textContent = contact
      ? "あなたの手のひらが、龍の頬の銀灰の鱗に触れました。指先と鱗の間に隙間はありません。"
      : "あなたが龍の頬へ手を差し出しています。指先は、まだ鱗には触れていません。";
  }

  function hideTouchSequence() {
    touchSequence.hidden = true;
    touchLive.textContent = "";
  }

  function goToScene(index, immediate = false) {
    if (!Number.isInteger(index) || !SCENES[index]) return;
    hideTouchSequence();
    if (SCENES[index].silent) {
      goToMemory(index, immediate);
      return;
    }
    if (index >= 7 && !state.taught) return;
    state.view = "story";
    state.transitionTarget = null;
    state.transitionKind = null;
    state.sceneIndex = index;
    app.dataset.view = "story";
    app.dataset.scene = String(index + 1);
    app.dataset.memory = SCENES[index].memory || "none";
    app.dataset.effect = "none";
    sceneNumber.textContent = String(index + 1).padStart(2, "0");
    titleScreen.hidden = true;
    ending.hidden = true;
    bookScene.hidden = true;
    bookOpeningCover.hidden = true;
    bookHint.hidden = true;
    memoryRecord.hidden = index !== 9;
    hideMemoryUI();
    if (index === 9) {
      memoryLabel.hidden = false;
      memoryLabel.querySelector("span").textContent = "いま、刻まれた記憶";
      syncMemoryRecord();
    } else {
      memoryLabel.querySelector("span").textContent = "過去の残響";
    }
    sound.setMemoryMode(false);
    sound.setScene(index);
    if (index === 8) sound.cue("recover");
    showSceneImage(index, immediate);
    const lines = index === 6 && state.resumeLearning
      ? [
          "書き終えた学びの書を持って、湖畔へ戻ってきた。",
          "龍の胸元で、同じ紋様が静かに瞬いている。この本を与えればいいのかもしれない。",
        ]
      : SCENES[index].lines;
    playLines(lines, showChoices);
  }

  function goToMemory(index, immediate = false) {
    if (!Number.isInteger(index) || index < 1 || index > 5) return;
    hideTouchSequence();
    clearNarration();
    state.view = "memory";
    state.sceneIndex = index;
    state.transitionTarget = null;
    state.transitionKind = null;
    app.dataset.view = "memory";
    app.dataset.scene = String(index + 1);
    app.dataset.memory = "past";
    app.dataset.effect = immediate || state.reducedMotion ? "none" : "recall-shift";
    sceneNumber.textContent = `R${index}`;
    titleScreen.hidden = true;
    ending.hidden = true;
    storyPanel.hidden = true;
    hideChoices();
    bookScene.hidden = true;
    bookOpeningCover.hidden = true;
    bookHint.hidden = true;
    memoryRecord.hidden = true;
    memoryLabel.hidden = false;
    memoryLabel.querySelector("span").textContent = "過去の残響";
    memoryCount.hidden = false;
    memoryCount.textContent = `0${index} / 05`;
    memoryControls.hidden = false;
    memoryAdvanceLabel.textContent = index === 5 ? "現在へ戻る" : "記憶をたどる";
    memoryAdvanceButton.setAttribute("aria-label", index === 5 ? "回想を終えて現在の湖畔へ戻る" : `回想の次の光景へ進む。${index}枚目`);
    sound.setMemoryMode(true);
    sound.setScene(index);
    if (index === 2 || index === 3) sound.cue("page");
    if (index === 5) sound.cue("sparkle");
    showSceneImage(index, immediate);
    lockInput(state.reducedMotion ? 120 : 520);
    if (!immediate && !state.reducedMotion) later(() => { app.dataset.effect = "none"; }, 520);
  }

  function enterMemory(target) {
    clearNarration();
    clearTimers();
    state.view = "transition";
    state.transitionTarget = target;
    state.transitionKind = "enter";
    app.dataset.view = "story";
    app.dataset.memory = "none";
    app.dataset.effect = "none";
    storyPanel.hidden = true;
    hideChoices();
    hideMemoryUI();
    bookHint.hidden = true;
    memoryRecord.hidden = true;
    sound.ensure();
    sound.setScene(13);

    if (state.reducedMotion) {
      // 動きを抑える場合も、接触した静止画だけは十分に読み取れる時間表示する。
      showTouchSequence("contact");
      sound.contact();
      lockInput(1100);
      later(() => goToMemory(target, true), 1100);
      return;
    }

    showTouchSequence("reach");
    lockInput(5650);
    later(() => {
      showTouchSequence("contact");
      sound.contact();
    }, 1500);
    later(() => {
      // 接触を1800ms見せたあと、1000msは砂嵐だけを全画面に置く。
      app.dataset.effect = "sandstorm-only";
      sound.sandstormWhoosh();
    }, 3300);
    later(() => {
      goToMemory(target, true);
      app.dataset.effect = "sandstorm-reveal";
      lockInput(1350);
      later(() => { app.dataset.effect = "none"; }, 1350);
    }, 4300);
  }

  function leaveMemory() {
    if (state.view !== "memory" || state.sceneIndex !== 5) return;
    clearNarration();
    clearTimers();
    state.view = "transition";
    state.transitionTarget = 6;
    state.transitionKind = "exit";
    app.dataset.view = "memory";
    app.dataset.effect = "recall-exit";
    memoryControls.hidden = true;
    sound.staticBurst(0.95, 0.8);
    lockInput(state.reducedMotion ? 120 : 1100);
    later(() => goToScene(6), state.reducedMotion ? 60 : 950);
  }

  function advanceMemory() {
    if (!canInput() || state.view !== "memory") return;
    sound.ensure();
    if (state.sceneIndex < 5) {
      sound.staticBurst(0.5, 0.45);
      goToMemory(state.sceneIndex + 1);
    } else {
      leaveMemory();
    }
  }

  function syncBook() {
    $("#book-title").textContent = state.book.title;
    $("#book-body").textContent = state.book.body;
    $("#book-source").textContent = state.book.source ? `出典・きっかけ：${state.book.source}` : state.book.origin;
    $("#hint-book-title").textContent = state.book.title;
    $("#opening-book-title").textContent = state.book.title;
    bookScene.classList.toggle("is-blank-book", state.blankBook);
    bookSceneKicker.textContent = state.blankBook ? "現在　—　木陰の書庫の空白の書" : "現在　—　あなたが綴じた学びの書";
    bookSceneTitle.textContent = state.blankBook
      ? "この頁に、学んだ内容を書き記せるようだ"
      : state.resumeRecovery
        ? "すみかで綴った学びの書を開く"
        : "学びを読み、あなたの言葉を添える";
    reflectionInput.readOnly = state.resumeRecovery;
    teachButton.hidden = state.blankBook || state.resumeRecovery;
    blankBookHome.hidden = !state.blankBook;
    bookCloseButton.hidden = state.resumeRecovery;
    bookCloseButton.textContent = state.blankBook ? "書を閉じて、龍を見守る" : "書を閉じて、まだ与えない";
  }

  function syncReflection() {
    const length = Array.from(reflectionInput.value).length;
    reflectionCount.textContent = `${length} / 120`;
    teachButton.disabled = !reflectionInput.value.trim();
    if (reflectionInput.value.trim()) reflectionError.textContent = "";
  }

  function resetBookExperience() {
    state.taught = null;
    reflectionInput.value = "";
    reflectionError.textContent = "";
    syncReflection();
  }

  function saveAwaitingLearning() {
    try {
      const current = readSaved();
      if (current.dragonAct2Stage !== "complete" && current.dragonAct2Stage !== "ready-to-resume") {
        current.dragonAct2Stage = "awaiting-learning";
        current.dragonPendingBookId = null;
        localStorage.setItem("meguru-echo-prototype-v1", JSON.stringify(current));
      }
    } catch (_) {}
  }

  function goToLearningLibrary() {
    saveAwaitingLearning();
    window.location.assign("../../?learning=library");
  }

  function openBook() {
    if (state.sceneIndex !== 6) return;
    clearNarration();
    clearTimers();
    state.bookReturnScene = state.sceneIndex;
    state.blankBook = !(state.resumeLearning || state.resumeRecovery);
    state.view = "book";
    app.dataset.view = "book";
    app.dataset.memory = "none";
    app.dataset.effect = "none";
    storyPanel.hidden = true;
    hideChoices();
    hideMemoryUI();
    bookHint.hidden = true;
    memoryRecord.hidden = true;
    bookScene.hidden = false;
    sound.setMemoryMode(false);
    sound.setScene(10);
    sound.cue("book");
    syncBook();
    syncReflection();
    reflectionError.textContent = "";
    bookOpeningCover.hidden = state.reducedMotion;
    lockInput(500);
    later(() => { bookOpeningCover.hidden = true; }, state.reducedMotion ? 0 : 1100);
    if (!state.blankBook && !state.resumeRecovery) later(() => reflectionInput.focus({ preventScroll: true }), state.reducedMotion ? 0 : 1160);
  }

  function closeBook() {
    if (state.view !== "book") return;
    clearTimers();
    bookScene.hidden = true;
    bookOpeningCover.hidden = true;
    goToScene(state.bookReturnScene);
  }

  function completeDragonGift() {
    try {
      const current = readSaved();
      const bookId = state.book.id;
      if (!bookId || current.dragonPendingBookId !== bookId) return;
      const given = Array.isArray(current.dragonGivenBookIds)
        ? current.dragonGivenBookIds.filter((id) => typeof id === "string")
        : [];
      const previous = Number.isFinite(current.dragonVitality) ? Math.max(0, Math.min(100, current.dragonVitality)) : 0;
      if (!given.includes(bookId)) {
        current.dragonVitality = Math.min(100, previous + 20);
        current.dragonGivenBookIds = [...given, bookId];
      }
      current.dragonAct2Stage = "complete";
      current.dragonPendingBookId = null;
      localStorage.setItem("meguru-echo-prototype-v1", JSON.stringify(current));
    } catch (_) {}
  }

  function playLearningDelivery() {
    clearNarration();
    clearTimers();
    syncMemoryRecord();
    state.view = "teaching";
    state.sceneIndex = 7;
    app.dataset.view = "story";
    app.dataset.scene = "8";
    app.dataset.memory = "none";
    app.dataset.effect = "teaching";
    sceneNumber.textContent = "08";
    bookScene.hidden = true;
    bookOpeningCover.hidden = true;
    bookHint.hidden = true;
    hideMemoryUI();
    memoryRecord.hidden = true;
    hideChoices();
    sound.setMemoryMode(false);
    sound.setScene(11);
    showSceneImage(7);
    sound.teach();
    sound.cue("sparkle");
    playLines([
      state.resumeRecovery
        ? "開いた学びの書から、光の粒が龍の胸元へ流れていく。"
        : "学びと、あなたの言葉が、龍へ届く。",
    ], null);
    advanceButton.hidden = true;
    lockInput(state.reducedMotion ? 150 : 3600);
    const delay = state.resumeRecovery
      ? (state.reducedMotion ? 1400 : 3200)
      : (state.reducedMotion ? 80 : 3200);
    later(() => goToScene(8), delay);
  }

  function teachLearning() {
    if (state.view !== "book" || state.blankBook || !state.resumeLearning || !state.book.id) return;
    const words = reflectionInput.value.trim();
    if (!words) {
      reflectionError.textContent = "龍へ伝える言葉を、一文だけでも書いてください。";
      reflectionInput.focus();
      return;
    }
    sound.ensure();
    state.taught = {
      title: state.book.title,
      body: state.book.body,
      words,
      source: state.book.source || "",
    };
    completeDragonGift();
    playLearningDelivery();
  }

  function beginRecoveryPlayback() {
    state.sceneIndex = 6;
    app.dataset.scene = "7";
    sceneNumber.textContent = "07";
    showSceneImage(6, true);
    reflectionInput.value = state.taught?.words || "この学びを、そっと龍へ届ける。";
    openBook();
    later(playLearningDelivery, state.reducedMotion ? 1200 : 1800);
  }

  function beginStory() {
    sound.ensure();
    clearTimers();
    clearNarration();
    state.observed.clear();
    resetBookExperience();
    if (state.resumeRecovery && state.book.id) {
      state.taught = {
        title: state.book.title,
        body: state.book.body,
        words: state.book.source || "",
        source: state.book.source || "",
      };
      syncMemoryRecord();
    }
    titleScreen.hidden = true;
    ending.hidden = true;
    app.dataset.reveal = "open";
    if (state.resumeRecovery) {
      beginRecoveryPlayback();
    } else {
      goToScene(state.resumeLearning ? 6 : 0, true);
    }
    sound.water();
  }

  function finishAct() {
    clearNarration();
    clearTimers();
    hideTouchSequence();
    state.view = "ending";
    app.dataset.view = "ending";
    app.dataset.memory = "none";
    app.dataset.effect = "none";
    storyPanel.hidden = true;
    hideChoices();
    hideMemoryUI();
    bookHint.hidden = true;
    memoryRecord.hidden = true;
    sound.setMemoryMode(false);
    sound.setScene(12);
    sound.cue("resolve");
    ending.hidden = false;
    $("#ending-book-title").textContent = state.taught ? `与えた学び　『${state.taught.title}』` : "";
    const vitality = readSaved().dragonVitality;
    $("#ending-vitality").textContent = `龍の回復　${Number.isFinite(vitality) ? vitality : 20}％　—　まだ完全に元気になったわけではありません`;
    const heading = $("#ending-title");
    heading.setAttribute("tabindex", "-1");
    heading.focus({ preventScroll: true });
  }

  function returnToTitle() {
    clearTimers();
    clearNarration();
    hideTouchSequence();
    state.view = "title";
    state.sceneIndex = 0;
    state.observed.clear();
    state.transitionTarget = null;
    state.transitionKind = null;
    state.resumeLearning = false;
    state.resumeRecovery = false;
    state.blankBook = true;
    state.book = BLANK_BOOK;
    resetBookExperience();
    syncBook();
    app.dataset.view = "title";
    app.dataset.scene = "1";
    app.dataset.reveal = "open";
    app.dataset.memory = "none";
    app.dataset.effect = "none";
    sceneNumber.textContent = "01";
    ending.hidden = true;
    bookScene.hidden = true;
    bookOpeningCover.hidden = true;
    bookHint.hidden = true;
    memoryRecord.hidden = true;
    storyPanel.hidden = true;
    hideChoices();
    hideMemoryUI();
    sound.setMemoryMode(false);
    sound.setScene(0);
    showSceneImage(0, true);
    titleScreen.hidden = false;
    startButton.querySelector("span").textContent = "龍に近づく";
    $(".title-note").textContent = "砂嵐の向こうで、言葉のない記憶にふれる。";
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
  memoryAdvanceButton.addEventListener("click", advanceMemory);
  soundButton.addEventListener("click", toggleSound);
  bookHint.addEventListener("click", () => {
    if (state.view === "story" && state.sceneIndex === 6) openBook();
  });
  blankBookHome.addEventListener("click", saveAwaitingLearning);
  bookCloseButton.addEventListener("click", closeBook);
  teachButton.addEventListener("click", teachLearning);
  reflectionInput.addEventListener("input", syncReflection);
  reflectionInput.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && !teachButton.disabled) {
      event.preventDefault();
      teachLearning();
    }
  });
  app.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest("button, a, input, textarea, select, [role='button']")) return;
    if (state.view === "memory") {
      advanceMemory();
      return;
    }
    if (storyPanel.hidden || advanceButton.hidden || !choiceArea.hidden) return;
    advance();
  });

  document.addEventListener("click", () => sound.ensure(), { once: true, passive: true }); // iPhone が音を許すのは、指を離したとき
  document.addEventListener("keydown", (event) => {
    const activeTag = document.activeElement?.tagName;
    const focusIsControl = ["BUTTON", "A", "TEXTAREA", "INPUT", "SELECT"].includes(activeTag || "");
    if (event.key === "Escape" && state.view === "book") {
      event.preventDefault();
      closeBook();
      return;
    }
    if ((event.key === "Enter" || event.key === " ") && !focusIsControl) {
      if (state.view === "memory") {
        event.preventDefault();
        if (!event.repeat) advanceMemory();
      } else if (!advanceButton.hidden && !storyPanel.hidden) {
        event.preventDefault();
        if (!event.repeat) advance();
      }
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (!sound.ctx) return;
    if (document.hidden) {
      sound.recallAudio?.pause();
      sound.ctx.suspend().catch(() => {});
    } else if (!state.muted) {
      sound.ctx.resume().catch(() => {});
      if (sound.memoryMode && sound.recallAudio?.paused) sound.recallAudio.play().catch(() => {});
    }
  });
  if (typeof motionQuery.addEventListener === "function") motionQuery.addEventListener("change", applyMotionPreference);

  window.MeguruStoryMotion?.bind({
    getPreference: () => readSaved().motionPreference,
    onChange: applyMotionPreference,
  });
  createParticles();
  syncSoundButton();
  startButton.querySelector("span").textContent = state.resumeRecovery ? "学びの書をもう一度開く" : state.resumeLearning ? "学びの書を持って、龍のもとへ" : "龍に近づく";
  $(".title-note").textContent = state.resumeRecovery ? "すみかで贈った学びが、開いた頁から龍へ届く。" : state.resumeLearning ? "綴じ終えた学びを、湖畔の龍へ届ける。" : "砂嵐の向こうで、言葉のない記憶にふれる。";
  syncBook();
  syncReflection();
  applyMotionPreference();
  sound.setScene(0);
  showSceneImage(0, true);
  app.dataset.sound = "present";
  window.setTimeout(preloadImages, 100);
})();
