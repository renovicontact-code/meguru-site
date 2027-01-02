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
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  const SCENES = [
    {
      cut: 1,
      image: "01-current-recovered.webp",
      focus: "50% 50%",
      mobileFocus: "50% 50%",
      place: "lake",
      lines: [
        "事故と出会いの記憶をたどったあとの、現在の湖畔。",
        "龍は、穏やかな呼吸のまま、こちらを見ている。"
      ],
      choices: [
        { id: "listen-opening", label: "話を聞く", next: 1 },
        {
          id: "watch-chest-opening",
          label: "胸の光を見る",
          next: 1,
          secondary: true,
          lines: [
            "龍の胸の内側で、小さな光が脈打っている。",
            "龍は、その光をそっと守るように前足を添えている。"
          ]
        }
      ]
    },
    {
      cut: 2,
      image: "01b-chest-glow.webp",
      focus: "42% 50%",
      mobileFocus: "50% 52%",
      place: "lake",
      lines: [
        "龍は、そっと自分の胸に前足を添えた。",
        "鱗の内側に、小さな光が灯り始める。"
      ],
      choices: [
        { id: "watch-chest-light", label: "光を見つめる", next: 2 }
      ]
    },
    {
      cut: 3,
      image: "01c-egg-emerge.webp",
      focus: "42% 50%",
      mobileFocus: "50% 52%",
      place: "lake",
      lines: [
        "胸の光が、ゆっくりと外へ満ちていく。",
        "その中心から、虹色の卵が姿を現した。"
      ],
      choices: [
        { id: "listen-egg-emergence", label: "龍の言葉を聞く", next: 3 }
      ]
    },
    {
      cut: 4,
      image: "02-egg-offer.webp",
      focus: "50% 51%",
      mobileFocus: "48% 53%",
      place: "lake",
      lines: [
        "龍は、光から現れた卵を、大切そうに前足の内側へ移した。",
        "龍：「この卵を、あなたに託します。」"
      ],
      choices: [
        { id: "listen-after-offer", label: "続きを聞く", next: 4 },
        {
          id: "observe-offered-egg",
          label: "卵を見る",
          secondary: true,
          observation: "虹色に輝く殻を、淡い金の筋が静かに巡っている。龍の爪は、その光を守るように閉ざされている。"
        }
      ]
    },
    {
      cut: 5,
      image: "02-egg-offer.webp",
      focus: "52% 53%",
      mobileFocus: "49% 53%",
      place: "lake",
      lines: [
        "龍：「なぜ私が、この卵を届けに来たのか。」",
        "龍：「その理由は、あなたがこの子を育てていけば、きっと分かるはずです。」"
      ],
      choices: [
        { id: "listen-after-reason", label: "続きを聞く", next: 5 }
      ]
    },
    {
      cut: 6,
      image: "02-egg-offer.webp",
      focus: "50% 54%",
      mobileFocus: "48% 54%",
      place: "lake",
      lines: [
        "龍：「私にしてくれたように、」",
        "龍：「この子にも学びを巡らせてあげてください。」"
      ],
      choices: [
        { id: "receive-egg", label: "受け取る", action: "receiveEgg" }
      ]
    },
    {
      cut: 7,
      image: "03-receive.webp",
      focus: "50% 51%",
      mobileFocus: "50% 56%",
      place: "lake",
      lines: [
        "大きな前足が、ゆっくりと離れていく。",
        "両手のひらに、虹色の卵と、ほのかな温かさが残る。"
      ],
      choices: [
        { id: "see-dragon-off", label: "見送る", action: "departure" }
      ]
    },
    {
      cut: 8,
      image: "04-farewell.webp",
      focus: "53% 50%",
      mobileFocus: "58% 53%",
      place: "lake",
      effect: "departure",
      lines: [
        "龍は、静かに翼を広げる。風が草を揺らし、湖面に細かな波が走る。",
        "龍：「どうか、この子をよろしくお願いします。」"
      ],
      choices: [
        { id: "look-at-egg-after-farewell", label: "卵を見る", next: 8 }
      ]
    },
    {
      cut: 9,
      image: "05-new-day.webp",
      focus: "50% 50%",
      mobileFocus: "48% 53%",
      place: "lake",
      lines: [
        "翼の影は、朝の光の向こうへ遠ざかった。",
        "静かな湖畔に、両手の卵の光が残っている。"
      ],
      choices: [
        { id: "hold-egg-close", label: "卵をそっと抱き寄せる", final: true }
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

  function handoffEggToSanctuary() {
    const current = readSaved();
    if (current.eggReceived === true) return;
    current.eggReceived = true;
    try {
      localStorage.setItem("meguru-echo-prototype-v1", JSON.stringify(current));
    } catch (_) {}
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
    transitionTarget: null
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
      this.started = false;
      this.sharedNoise = null;
      this.sceneIndex = 0;
      this.bgm = null;
      this.bgmGain = null;
      this.score = typeof window.MeguruStoryScore === "function"
        ? new window.MeguruStoryScore({
            act: 4,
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
        if (this.bgm?.paused && !state.muted && !document.hidden) this.bgm.play().catch(() => {});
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
        this.startBgm();
      } catch (_) {}
    }

    startBgm() {
      if (this.bgm || !this.ctx || !this.master) return;
      const audio = new Audio("./assets/audio/act4-bgm.mp3");
      audio.loop = true;
      audio.preload = "auto";
      const source = this.ctx.createMediaElementSource(audio);
      const gain = this.ctx.createGain();
      // 添付音源のラウドネスに合わせ、ほかの指定BGMと同程度の出力に調整する。
      gain.gain.value = 0.143 * 1.4; // 2026年12月：30%下げたあと、BGM全体を倍にした
      source.connect(gain).connect(this.master);
      this.bgm = audio;
      this.bgmGain = gain;
      if (!state.muted && !document.hidden) audio.play().catch(() => {});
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
      this.score?.attach(this.ctx, this.master);
    }

    setScene(index) {
      this.sceneIndex = index;
      app.dataset.score = `act4-${index + 1}`;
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

    receive() {
      if (!this.started) return;
      const now = this.ctx.currentTime;
      [261.63, 329.63, 392, 523.25].forEach((frequency, index) => {
        const start = now + index * 0.2;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.075, start + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 2.7);
        osc.connect(gain).connect(this.master);
        osc.start(start);
        osc.stop(start + 2.9);
      });
    }

    wing() {
      if (!this.started) return;
      const now = this.ctx.currentTime;
      const source = this.ctx.createBufferSource();
      source.buffer = this.noiseBuffer();
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(180, now);
      filter.frequency.exponentialRampToValueAtTime(1100, now + 0.5);
      filter.frequency.exponentialRampToValueAtTime(160, now + 1.7);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.16, now + 0.45);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.75);
      source.connect(filter).connect(gain).connect(this.master);
      source.start(now);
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
      clearTimers();
      completeEggHandoff(target);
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
      lockInput(choice.final ? 650 : choice.action === "receiveEgg" ? 1700 : 420);
      choicesNode.querySelectorAll("button").forEach((item) => { item.disabled = true; });
      if (choice.final) {
        finishAct();
      } else if (choice.observation) {
        state.observed.add(choice.id);
        sound.cue("observe");
        playLines([choice.observation], showChoices);
      } else if (choice.action === "receiveEgg") {
        beginEggHandoff();
      } else if (choice.action === "departure") {
        sound.wing();
        goToScene(choice.next ?? 7);
      } else {
        goToScene(choice.next, choice.lines || null);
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

  function goToScene(index, overrideLines = null) {
    if (!Number.isInteger(index) || !SCENES[index]) return;
    const scene = SCENES[index];
    state.view = "story";
    state.transitionTarget = null;
    state.sceneIndex = index;
    app.dataset.view = "story";
    app.dataset.scene = String(index + 1);
    app.dataset.memory = scene.memory || "none";
    app.dataset.place = scene.place || "lake";
    app.dataset.effect = scene.effect || "none";
    sceneNumber.textContent = String(scene.cut).padStart(2, "0");
    memoryLabel.hidden = !scene.memory;
    if (scene.memoryText) memoryLabel.querySelector("span").textContent = scene.memoryText;
    sound.setScene(index);
    if (index === 1) sound.cue("heartbeat");
    if (index === 2) sound.cue("egg");
    if (index === 5) sound.cue("heartbeat");
    if (index === 7) sound.cue("farewell");
    if (index === 8) sound.cue("new-day");
    showSceneImage(index);
    playLines(overrideLines || scene.lines, showChoices);
  }

  function completeEggHandoff(target) {
    if (target === 6) handoffEggToSanctuary();
    goToScene(target);
  }

  function beginEggHandoff() {
    if (state.view !== "story") return;
    clearTyping();
    clearTimers();
    state.view = "transition";
    state.transitionTarget = 6;
    app.dataset.view = "story";
    app.dataset.effect = "receive";
    storyPanel.hidden = true;
    hideChoices();
    memoryLabel.hidden = true;
    lockInput(1700);
    sound.setScene(6);
    sound.receive();
    sound.cue("egg");
    later(() => completeEggHandoff(6), state.reducedMotion ? 60 : 1350);
  }

  function beginStory() {
    sound.ensure();
    clearTimers();
    clearTyping();
    state.view = "story";
    state.sceneIndex = 0;
    state.observed.clear();
    state.transitionTarget = null;
    app.dataset.view = "story";
    app.dataset.scene = "1";
    app.dataset.reveal = "open";
    app.dataset.memory = "none";
    app.dataset.place = "lake";
    app.dataset.effect = "none";
    sceneNumber.textContent = "01";
    ending.hidden = true;
    memoryLabel.hidden = true;
    storyPanel.hidden = true;
    hideChoices();
    showSceneImage(0, true);
    sound.water();
    playLines(SCENES[0].lines, showChoices);
  }

  function finishAct() {
    clearTyping();
    clearTimers();
    state.view = "ending";
    app.dataset.view = "ending";
    app.dataset.memory = "none";
    app.dataset.place = "lake";
    app.dataset.effect = "none";
    sceneNumber.textContent = "09";
    storyPanel.hidden = true;
    hideChoices();
    memoryLabel.hidden = true;
    sound.setScene(9);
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
    app.dataset.view = "title";
    app.dataset.scene = "1";
    app.dataset.reveal = "open";
    app.dataset.memory = "none";
    app.dataset.place = "lake";
    app.dataset.effect = "none";
    sceneNumber.textContent = "01";
    ending.hidden = true;
    memoryLabel.hidden = true;
    storyPanel.hidden = true;
    hideChoices();
    sound.setScene(0);
    showSceneImage(0, true);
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
      sound.bgm?.pause();
      sound.ctx.suspend().catch(() => {});
    } else if (!state.muted) {
      sound.ctx.resume().catch(() => {});
      if (sound.bgm?.paused) sound.bgm.play().catch(() => {});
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
