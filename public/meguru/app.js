(() => {
  "use strict";

  const $ = (selector) => document.querySelector(selector);
  const app = $("#app");
  const storybookStage = $("#storybook-stage");
  const storyPages = Array.from(document.querySelectorAll(".story-page"));
  const eggCloseup = $("#egg-closeup");
  const panel = $("#dialogue-panel");
  const speaker = $("#speaker");
  const text = $("#dialogue-text");
  const liveText = $("#dialogue-live");
  const advanceButton = $("#advance-button");
  const choiceArea = $("#choice-area");
  const choicesNode = $("#choices");
  const titleChoices = $("#title-choices");
  const completionMark = $("#completion-mark");
  const toastNode = $("#toast");

  const state = {
    scene: "P00",
    view: "title",
    dragon: "hidden",
    hands: "hidden",
    egg: "hidden",
    received: false,
    reveal: "open",
    askedHow: false,
    lines: [],
    lineIndex: 0,
    onLinesDone: null,
    typing: false,
    typeTimer: null,
    lineToken: 0,
    inputLockedUntil: 0,
    reducedMotion: false,
    muted: false,
    complete: false
  };

  // Only the one-time ownership handoff is shared with the sanctuary.
  // Scene position, choices, and all other story progress remain session-only.
  function handoffEggToSanctuary() {
    const key = "meguru-echo-prototype-v1";
    let saved = {};
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || "{}");
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) saved = parsed;
    } catch (_) {}
    try {
      if (saved.eggReceived !== true) {
        saved.eggReceived = true;
        localStorage.setItem(key, JSON.stringify(saved));
      }
    } catch (_) {}
  }

  function readEchoDisplayName() {
    try {
      const saved = JSON.parse(localStorage.getItem("meguru-echo-prototype-v1") || "{}");
      if (typeof saved.echoCustomName === "string") {
        const name = saved.echoCustomName.trim().slice(0, 12);
        if (name) return name;
      }
    } catch (_) {}
    return "エコー";
  }

  const receiptImageSources = [
    "./assets/illustrations/01-awakening.webp",
    "./assets/illustrations/02-wing-shadow.webp",
    "./assets/illustrations/03-encounter.webp",
    "./assets/illustrations/04-egg-offer.webp",
    "./assets/illustrations/05-receive.webp",
    "./assets/illustrations/06-farewell.webp",
    "./assets/illustrations/07-new-day.webp",
    "./assets/echo-egg-v2.webp"
  ];
  let receiptImagePromise = null;

  function preloadReceiptImages() {
    if (!receiptImagePromise) {
      const loads = receiptImageSources.map((src) => new Promise((resolve) => {
        const image = new Image();
        let settled = false;
        const timer = window.setTimeout(() => {
          if (settled) return;
          settled = true;
          resolve();
        }, 2600);
        const finish = () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          resolve();
        };
        image.onload = () => {
          if (typeof image.decode !== "function") {
            finish();
            return;
          }
          image.decode().catch(() => {}).finally(finish);
        };
        image.onerror = finish;
        image.src = src;
      }));
      receiptImagePromise = Promise.all(loads).then(() => undefined);
    }
    return receiptImagePromise;
  }

  class Soundscape {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.started = false;
      this.birdTimer = null;
      this.birdStep = 0;
      this.sharedNoise = null;
    }

    ensure() {
      if (this.started) {
        if (this.ctx?.state === "suspended") this.ctx.resume().catch(() => {});
        return;
      }
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      try {
        this.ctx = new AudioContext();
        this.master = this.ctx.createGain();
        this.master.gain.value = state.muted ? 0 : 0.75;
        this.master.connect(this.ctx.destination);
        this.started = true;
        this.startAmbience();
        this.birdTimer = window.setInterval(() => this.bird(), 7200);
      } catch (_) {}
    }

    noiseBuffer() {
      if (this.sharedNoise) return this.sharedNoise;
      const length = Math.floor(this.ctx.sampleRate * 4);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let seed = 41723;
      let last = 0;
      for (let i = 0; i < length; i += 1) {
        seed = (seed * 16807) % 2147483647;
        const white = (seed / 2147483647) * 2 - 1;
        last = last * 0.985 + white * 0.015;
        data[i] = last * 3.2;
      }
      this.sharedNoise = buffer;
      return buffer;
    }

    startAmbience() {
      const now = this.ctx.currentTime;
      const wind = this.ctx.createBufferSource();
      wind.buffer = this.noiseBuffer();
      wind.loop = true;
      const windFilter = this.ctx.createBiquadFilter();
      windFilter.type = "bandpass";
      windFilter.frequency.value = 420;
      windFilter.Q.value = 0.45;
      const windGain = this.ctx.createGain();
      windGain.gain.value = 0.17;
      wind.connect(windFilter).connect(windGain).connect(this.master);
      wind.start(now);

      const water = this.ctx.createBufferSource();
      water.buffer = this.noiseBuffer();
      water.loop = true;
      water.playbackRate.value = 1.37;
      const waterFilter = this.ctx.createBiquadFilter();
      waterFilter.type = "highpass";
      waterFilter.frequency.value = 720;
      const waterGain = this.ctx.createGain();
      waterGain.gain.value = 0.055;
      water.connect(waterFilter).connect(waterGain).connect(this.master);
      water.start(now);

      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.frequency.value = 0.09;
      lfoGain.gain.value = 0.04;
      lfo.connect(lfoGain).connect(windGain.gain);
      lfo.start(now);
    }

    setMuted(muted) {
      if (!this.master || !this.ctx) return;
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.setTargetAtTime(muted ? 0 : 0.75, this.ctx.currentTime, 0.035);
    }

    bird() {
      if (!this.started || state.muted || this.ctx.state !== "running") return;
      const patterns = [[1760, 2093], [1568, 1960, 2349], [2093, 1760]];
      const pattern = patterns[this.birdStep % patterns.length];
      this.birdStep += 1;
      const now = this.ctx.currentTime;
      pattern.forEach((frequency, index) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const start = now + index * 0.19;
        osc.type = "sine";
        osc.frequency.setValueAtTime(frequency * 0.88, start);
        osc.frequency.exponentialRampToValueAtTime(frequency, start + 0.08);
        osc.frequency.exponentialRampToValueAtTime(frequency * 0.94, start + 0.17);
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(0.035, start + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);
        osc.connect(gain).connect(this.master);
        osc.start(start);
        osc.stop(start + 0.24);
      });
    }

    dragon() {
      if (!this.started) return;
      const now = this.ctx.currentTime;
      [55, 82.41].forEach((frequency, index) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();
        osc.type = index ? "sine" : "triangle";
        osc.frequency.value = frequency;
        filter.type = "lowpass";
        filter.frequency.value = 240;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(index ? 0.055 : 0.09, now + 0.5);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.8);
        osc.connect(filter).connect(gain).connect(this.master);
        osc.start(now);
        osc.stop(now + 4);
      });
    }

    water() {
      if (!this.started) return;
      const now = this.ctx.currentTime;
      const source = this.ctx.createBufferSource();
      source.buffer = this.noiseBuffer();
      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(900, now);
      filter.frequency.linearRampToValueAtTime(1450, now + 0.8);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.16, now + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
      source.connect(filter).connect(gain).connect(this.master);
      source.start(now);
    }

    receive() {
      if (!this.started) return;
      const now = this.ctx.currentTime;
      const notes = [261.63, 329.63, 392, 523.25];
      notes.forEach((frequency, index) => {
        const start = now + index * 0.22;
        const osc = this.ctx.createOscillator();
        const overtone = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        overtone.type = "triangle";
        osc.frequency.value = frequency;
        overtone.frequency.value = frequency * 2.005;
        const overtoneGain = this.ctx.createGain();
        overtoneGain.gain.value = 0.12;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.14, start + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 2.8);
        osc.connect(gain);
        overtone.connect(overtoneGain).connect(gain);
        gain.connect(this.master);
        osc.start(start); overtone.start(start);
        osc.stop(start + 3); overtone.stop(start + 3);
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
      gain.gain.exponentialRampToValueAtTime(0.2, now + 0.45);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.75);
      source.connect(filter).connect(gain).connect(this.master);
      source.start(now);
    }
  }

  const sound = new Soundscape();

  function toast(message) {
    toastNode.textContent = message;
    toastNode.classList.add("show");
    window.clearTimeout(toast.timer);
    toast.timer = window.setTimeout(() => toastNode.classList.remove("show"), 1700);
  }

  function lockInput(milliseconds = 240) {
    state.inputLockedUntil = performance.now() + milliseconds;
  }

  function canInput() {
    return performance.now() >= state.inputLockedUntil;
  }

  const artByView = {
    title: "awakening",
    wake: "awakening",
    water: "awakening",
    shadow: "wing-shadow",
    reveal: "encounter",
    "reveal-tree": "encounter",
    claw: "egg-offer",
    offer: "egg-offer",
    "egg-close": "egg-offer",
    received: "receive",
    farewell: "farewell",
    sky: "new-day",
    final: "new-day"
  };
  let activeStoryPage = null;
  let artTransitionTimer = 0;
  let artTransitionFrame = 0;
  const artFadeDuration = 1550;

  function crossfadeStoryPages(previousPage, nextPage) {
    const startedAt = performance.now();
    previousPage.style.opacity = "1";
    nextPage.style.opacity = "0";

    const draw = (now) => {
      const progress = Math.min(1, (now - startedAt) / artFadeDuration);
      const eased = progress * progress * (3 - 2 * progress);
      previousPage.style.opacity = String(1 - eased);
      nextPage.style.opacity = String(eased);
      if (progress < 1) {
        artTransitionFrame = window.requestAnimationFrame(draw);
      } else {
        previousPage.style.removeProperty("opacity");
        nextPage.style.removeProperty("opacity");
        artTransitionFrame = 0;
      }
    };
    artTransitionFrame = window.requestAnimationFrame(draw);
  }

  function resetStoryCrossfade() {
    window.cancelAnimationFrame(artTransitionFrame);
    artTransitionFrame = 0;
    storyPages.forEach((page) => page.style.removeProperty("opacity"));
  }

  function showStoryPage(view) {
    const artName = artByView[view] || "awakening";
    const nextPage = storyPages.find((page) => page.dataset.page === artName);
    if (!nextPage || nextPage === activeStoryPage) return;

    const previousPage = activeStoryPage;
    window.clearTimeout(artTransitionTimer);
    resetStoryCrossfade();
    storyPages.forEach((page) => {
      if (page !== previousPage && page !== nextPage) {
        page.classList.remove("is-active", "is-leaving", "is-entering");
      }
    });

    if (previousPage) {
      previousPage.classList.remove("is-active", "is-entering");
      previousPage.classList.add("is-leaving");
    }
    nextPage.classList.remove("is-leaving", "is-entering");
    nextPage.classList.add("is-active");
    if (!state.reducedMotion && previousPage) {
      nextPage.classList.add("is-entering");
      crossfadeStoryPages(previousPage, nextPage);
    }
    app.dataset.art = artName;
    activeStoryPage = nextPage;
    artTransitionTimer = window.setTimeout(() => {
      resetStoryCrossfade();
      storyPages.forEach((page) => {
        if (page !== activeStoryPage) page.classList.remove("is-active", "is-leaving", "is-entering");
      });
      activeStoryPage?.classList.remove("is-entering");
    }, state.reducedMotion ? 0 : 1700);
  }

  function setVisual(next) {
    Object.assign(state, next);
    app.dataset.scene = state.scene;
    app.dataset.view = state.view;
    app.dataset.dragon = state.dragon;
    app.dataset.hands = state.hands;
    app.dataset.egg = state.egg;
    app.dataset.reveal = state.reveal;
    app.dataset.received = String(state.received);
    showStoryPage(state.view);
    eggCloseup.hidden = state.view !== "egg-close";
  }

  function clearTyping() {
    window.clearInterval(state.typeTimer);
    state.typeTimer = null;
    state.typing = false;
    text.classList.remove("typing");
  }

  function showPanel() {
    panel.hidden = false;
  }

  function hideChoices() {
    choiceArea.hidden = true;
    choicesNode.replaceChildren();
  }

  function makeChoice(choice, container = choicesNode) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `choice-button ${choice.kind === "返答" ? "response" : "action"}${choice.emphasis ? " emphasis" : ""}${choice.quiet ? " quiet" : ""}`;
    const label = document.createElement("span");
    label.textContent = choice.label;
    button.append(label);
    button.addEventListener("click", () => {
      if (!canInput()) return;
      sound.ensure();
      lockInput(choice.lock || 300);
      container.querySelectorAll("button").forEach((item) => { item.disabled = true; });
      choice.action();
    });
    container.appendChild(button);
    return button;
  }

  function showChoices(choices, options = {}) {
    clearTyping();
    showPanel();
    panel.classList.add("is-choice-only");
    advanceButton.hidden = true;
    choiceArea.hidden = false;
    choicesNode.replaceChildren();
    choices.forEach((choice) => makeChoice(choice));
    if (options.focus) choicesNode.querySelector("button")?.focus({ preventScroll: true });
  }

  function renderDialogueText(line, visibleCount = Array.from(line.text).length) {
    const characters = Array.from(line.text);
    const emphasisStart = line.emphasis ? line.text.indexOf(line.emphasis) : -1;
    text.replaceChildren();
    if (emphasisStart < 0) {
      text.textContent = characters.slice(0, visibleCount).join("");
      return;
    }

    const start = Array.from(line.text.slice(0, emphasisStart)).length;
    const end = start + Array.from(line.emphasis).length;
    const appendText = (from, to) => {
      if (to <= from) return;
      text.append(document.createTextNode(characters.slice(from, Math.min(to, visibleCount)).join("")));
    };

    appendText(0, start);
    if (visibleCount > start) {
      const emphasis = document.createElement("span");
      emphasis.className = "dialogue-emphasis";
      emphasis.textContent = characters.slice(start, Math.min(end, visibleCount)).join("");
      text.append(emphasis);
    }
    if (visibleCount > end) appendText(end, characters.length);
  }

  function finishTyping() {
    if (!state.typing) return;
    clearTyping();
    const line = state.lines[state.lineIndex];
    renderDialogueText(line);
    advanceButton.querySelector("span").textContent = "続き";
  }

  function renderLine() {
    clearTyping();
    hideChoices();
    panel.classList.remove("is-choice-only");
    showPanel();
    advanceButton.hidden = false;
    const line = state.lines[state.lineIndex];
    speaker.hidden = line.speaker !== "謎の生物";
    speaker.textContent = line.speaker || "";
    text.classList.toggle("narration", !line.speaker);
    liveText.textContent = line.speaker ? `${line.speaker}。${line.text}` : line.text;
    advanceButton.querySelector("span").textContent = "続き";

    if (state.reducedMotion) {
      renderDialogueText(line);
      return;
    }

    text.replaceChildren();
    state.typing = true;
    text.classList.add("typing");
    const token = ++state.lineToken;
    const characters = Array.from(line.text);
    let index = 0;
    state.typeTimer = window.setInterval(() => {
      if (token !== state.lineToken) {
        clearTyping();
        return;
      }
      index += 1;
      renderDialogueText(line, index);
      if (index >= characters.length) finishTyping();
    }, 34);
  }

  function splitDialogueLine(line) {
    const segments = [];
    let start = 0;
    for (let index = 0; index < line.text.length; index += 1) {
      if (!"。！？".includes(line.text[index])) continue;
      let end = index + 1;
      while (end < line.text.length && "」』】）".includes(line.text[end])) end += 1;
      segments.push({ text: line.text.slice(start, end), start, end });
      start = end;
      index = end - 1;
    }
    if (start < line.text.length) segments.push({ text: line.text.slice(start), start, end: line.text.length });
    if (segments.length <= 1) return [line];

    const emphasisStart = line.emphasis ? line.text.indexOf(line.emphasis) : -1;
    const emphasisEnd = emphasisStart < 0 ? -1 : emphasisStart + line.emphasis.length;
    return segments.map((segment) => {
      const overlapStart = emphasisStart < 0 ? -1 : Math.max(emphasisStart, segment.start);
      const overlapEnd = emphasisStart < 0 ? -1 : Math.min(emphasisEnd, segment.end);
      return {
        ...line,
        text: segment.text,
        emphasis: overlapStart >= 0 && overlapEnd > overlapStart ? line.text.slice(overlapStart, overlapEnd) : ""
      };
    });
  }

  function playLines(lines, onDone) {
    state.lines = lines.flatMap(splitDialogueLine);
    state.lineIndex = 0;
    state.onLinesDone = onDone;
    state.lineToken += 1;
    renderLine();
    lockInput(180);
  }

  function advance() {
    if (!canInput() || panel.hidden || advanceButton.hidden) return;
    sound.ensure();
    lockInput(220);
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

  advanceButton.addEventListener("click", advance);
  app.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest("button, a, input, textarea, select, [role='button']")) return;
    if (panel.hidden || advanceButton.hidden || !choiceArea.hidden) return;
    advance();
  });

  function narrationLine(value) { return { speaker: null, text: value }; }
  function dragonLine(value, emphasis = "") { return { speaker: "謎の生物", text: value, emphasis }; }

  function title() {
    setVisual({ scene: "P00", view: "title", dragon: "hidden", hands: "hidden", egg: "hidden", received: false, reveal: "open" });
    state.askedHow = false;
    state.complete = false;
    completionMark.hidden = true;
    panel.hidden = true;
    panel.classList.remove("is-choice-only");
    titleChoices.replaceChildren();
    makeChoice({ label: "ここはどこ？", kind: "返答", emphasis: true, action: startP01 }, titleChoices);
  }

  function startP01() {
    setVisual({ scene: "P01", view: "wake", dragon: "hidden", hands: "hidden", egg: "hidden", reveal: "closed" });
    playLines([
      narrationLine("――意識が、ゆっくりと戻ってくる。"),
      narrationLine("ここは、見知らぬ場所だ。まぶたの裏に、やわらかな光の気配がする。")
    ], () => {
      setVisual({ reveal: state.reducedMotion ? "open" : "opening" });
      window.setTimeout(() => {
        setVisual({ reveal: "open" });
        playLines([
          narrationLine("葉の間から、朝の光が差し込んでいる。すぐ近くで、水の音がする。")
        ], showP01Choices);
      }, state.reducedMotion ? 120 : 1650);
    });
  }

  function showP01Choices() {
    showChoices([
      { label: "湖と山のほうを見る", kind: "動作", action: observeSurroundings },
      { label: "水の音に耳を傾ける", kind: "動作", action: listenToWater },
      { label: "「あの大きな翼の影は……？」", kind: "返答", emphasis: true, action: startP02 }
    ]);
  }

  function observeSurroundings() {
    playLines([
      narrationLine("木立の向こうに湖、右手には岩場が見える。遠くの山々が、朝霧の上に連なっている。")
    ], showP01Choices);
  }

  function listenToWater() {
    setVisual({ view: "water" });
    sound.water();
    playLines([
      narrationLine("小さな波が、岸の草を濡らしては引いていく。濡れた小石が、朝の光を淡く映している。")
    ], () => {
      setVisual({ view: "wake" });
      showP01Choices();
    });
  }

  function startP02() {
    setVisual({ scene: "P02", view: "shadow", dragon: "hidden" });
    playLines([
      narrationLine("草地と湖面を、大きな翼の影が横切る。")
    ], showP02ShadowChoices);
  }

  function showP02ShadowChoices() {
    showChoices([
      { label: "「あなたは……誰？」", kind: "返答", emphasis: true, action: () => revealDragon(false) },
      { label: "「……あなたは何者なの？」", kind: "返答", action: () => revealDragon(true) }
    ]);
  }

  function revealDragon(fromTree) {
    setVisual({ view: fromTree ? "reveal-tree" : "reveal", dragon: "visible" });
    sound.dragon();
    playLines([
      dragonLine("驚かせてしまったね。"),
      dragonLine("少し、頼みを聞いてくれないか。")
    ], showP02ListenChoices);
  }

  function showP02ListenChoices() {
    showChoices([
      { label: "「急に何？」", kind: "返答", emphasis: true, action: startP03 },
      { label: "「……もう少し、様子を見させて」", kind: "返答", quiet: true, action: waitWithDragon }
    ]);
  }

  function waitWithDragon() {
    playLines([
      narrationLine("謎の生き物は距離を保ったまま、静かに待っている。湖面では、さざ波が朝日を細かく揺らしている。")
    ], showP02ListenChoices);
  }

  function startP03() {
    setVisual({ scene: "P03", view: "claw", dragon: "visible", egg: "claw" });
    playLines([
      dragonLine("この卵から生まれる子は、人と一緒に学ぶことで育つ。"),
      dragonLine("この子と一緒に学び、育ててくれる人を探しているんだ。"),
      dragonLine("あなたが学んだことを、この子にも教えてあげてほしい。")
    ], showP03Choices);
  }

  function showP03Choices() {
    const choices = [
      { label: "「学びを教えるって、どういうこと？」", kind: "返答", action: askHowToTeach },
      ...(state.askedHow ? [
        { label: "「学んだ内容で、姿が変わるのはどうして？」", kind: "返答", action: askWhyFormChanges },
        { label: "「どんな学びを教えればいいの？」", kind: "返答", action: askWhatToTeach }
      ] : []),
      { label: "「その卵を、もっと近くで見せてくれる？」", kind: "返答", action: observeEgg },
      ...(state.askedHow ? [
        { label: "「この子の世話を、私に任せてほしいの？」", kind: "返答", emphasis: true, action: startP04 }
      ] : [])
    ];
    showChoices(choices);
  }

  function askHowToTeach() {
    state.askedHow = true;
    playLines([
      dragonLine("学びの書を開いて、一緒に読んだり、考えたりする。それを重ねることで、この子は育っていく。"),
      dragonLine("あなたが学んだ内容によって、この子の姿は変わっていくんだ。", "あなたが学んだ内容によって、この子の姿は変わっていく")
    ], showP03Choices);
  }

  function askWhyFormChanges() {
    playLines([
      dragonLine("この子は、あなたから受け取った学びを、心の内側の光に変えていく。"),
      dragonLine("お金や暮らしの知恵、人を思う心、誰かとのつながり、重ねた経験。いちばん多く育った光が、その子の姿に表れるんだよ。", "いちばん多く育った光が、その子の姿に表れる")
    ], showP03Choices);
  }

  function askWhatToTeach() {
    playLines([
      dragonLine(
        "たとえば、お金の使い方や、暮らしを守るために学んだこと。あなたが分かったことを、この子にも伝えてあげてほしい。",
        "あなたが分かったことを、この子にも伝えてあげてほしい"
      )
    ], showP03Choices);
  }

  function observeEgg() {
    setVisual({ view: "egg-close" });
    playLines([
      narrationLine("虹色に輝く殻に、淡い金の筋が走っている。小さな卵は、大きな爪の内側で守られている。")
    ], () => {
      setVisual({ view: "claw" });
      showP03Choices();
    });
  }

  function startP04() {
    setVisual({ scene: "P04", view: "claw", dragon: "visible", hands: "hidden", egg: "claw" });
    playLines([
      dragonLine("この子と、一緒に学んでくれないか。")
    ], showP04Choices);
  }

  function showP04Choices() {
    showChoices([
      { label: "「うん、この子と一緒に学ぶよ」", kind: "返答", emphasis: true, action: acceptRequest },
      { label: "「引き受ける前に、もう少し話を聞きたい」", kind: "返答", action: askForMore },
      { label: "「……少しだけ、考えさせて」", kind: "返答", quiet: true, action: waitForDecision }
    ]);
  }

  function acceptRequest() {
    playLines([
      dragonLine("ありがとう。この子を、頼んだよ。")
    ], startP05);
  }

  function askForMore() {
    playLines([
      dragonLine("もちろん。気になることを聞いてほしい。")
    ], () => {
      setVisual({ scene: "P03", view: "claw" });
      showP03Choices();
    });
  }

  function waitForDecision() {
    playLines([
      narrationLine("謎の生き物は卵を支えたまま、こちらの返事を待っている。")
    ], showP04Choices);
  }

  function startP05() {
    void preloadReceiptImages();
    setVisual({ scene: "P05", view: "offer", dragon: "visible", hands: "hidden", egg: "claw" });
    playLines([
      narrationLine("謎の生き物が前足を、地面に近い高さまで下げる。卵はまだ、大きな爪の内側に守られている。")
    ], () => {
      showChoices([
        { label: "卵を両手で受け取る", kind: "動作", emphasis: true, lock: 900, action: receiveEgg }
      ]);
    });
  }

  function receiveEgg() {
    if (state.received) return;
    state.received = true;
    handoffEggToSanctuary();
    state.reveal = "closed";
    app.dataset.reveal = "closed";
    lockInput(360);

    const openReceivedScene = () => {
      setVisual({ reveal: state.reducedMotion ? "open" : "opening" });
      sound.receive();
      window.setTimeout(() => {
        setVisual({ reveal: "open" });
        playLines([
          narrationLine("両手で卵を支える。謎の生き物の前足が、ゆっくりと離れていく。"),
          narrationLine("殻を通して、ほのかな温かさが伝わってくる。")
        ], () => {
          showChoices([
            { label: "「この子のことは、私が見ていくね」", kind: "返答", emphasis: true, action: startP06 }
          ]);
        });
      }, state.reducedMotion ? 120 : 1650);
    };

    const prepareReceivedScene = () => {
      setVisual({ view: "received", hands: "visible", egg: "hands", received: true, reveal: "closed" });
      storybookStage.getBoundingClientRect();
      requestAnimationFrame(() => requestAnimationFrame(openReceivedScene));
    };

    playLines([
      narrationLine("――目を閉じる。差し出した両手のひらへ、卵が静かに託されようとしている。")
    ], () => {
      panel.hidden = true;
      advanceButton.hidden = true;
      liveText.textContent = "目を開くと、卵が両手に収まっている。";
      void preloadReceiptImages().then(prepareReceivedScene);
    });
  }

  function startP06() {
    setVisual({ scene: "P06", view: "farewell", dragon: "visible", hands: "visible", egg: "hands" });
    playLines([
      narrationLine("謎の生き物が大きな翼を広げる。朝の光が、その縁を白く照らしている。")
    ], showP06Choices);
  }

  function showP06Choices() {
    showChoices([
      { label: "「ありがとう。気をつけて旅立ってね」", kind: "返答", emphasis: true, action: seeDragonOff },
      { label: "「……ごめんね。今は、この子を見ていたい」", kind: "返答", action: finishWithEgg }
    ]);
  }

  function seeDragonOff() {
    setVisual({ view: "sky", dragon: "distant" });
    sound.wing();
    playLines([
      narrationLine("大きな翼が風を受け、謎の生き物のシルエットが朝の光の中へ薄れていく。")
    ], () => {
      showChoices([
        { label: "卵と一緒に、新しい日々へ進む", kind: "動作", emphasis: true, action: finishWithEgg }
      ]);
    });
  }

  function finishWithEgg() {
    if (state.complete) return;
    setVisual({ view: "final", dragon: state.dragon === "distant" ? "distant" : "hidden", hands: "visible", egg: "hands" });
    playLines([
      narrationLine("卵を受け取った。"),
      narrationLine("この子との、新しい日々が始まる。")
    ], showCompletion);
  }

  function showCompletion() {
    state.complete = true;
    completionMark.hidden = false;
    showChoices([
      { label: `${readEchoDisplayName()}のすみかへ帰る`, kind: "動作", emphasis: true, action: () => window.location.assign("../") },
      { label: "もう一度、出会いから読み返す", kind: "動作", quiet: true, action: title }
    ]);
  }

  document.addEventListener("click", () => sound.ensure(), { once: true, passive: true }); // iPhone が音を許すのは、指を離したとき
  document.addEventListener("keydown", (event) => {
    sound.ensure();
    const activeTag = document.activeElement?.tagName;
    const focusIsButton = activeTag === "BUTTON";
    if ((event.key === "Enter" || event.key === " ") && !focusIsButton && !advanceButton.hidden && !panel.hidden) {
      event.preventDefault();
      if (!event.repeat) advance();
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (!sound.ctx) return;
    if (document.hidden) sound.ctx.suspend().catch(() => {});
    else if (!state.muted) sound.ctx.resume().catch(() => {});
  });

  function createParticles() {
    const container = $("#particles");
    const fragment = document.createDocumentFragment();
    let seed = 7919;
    for (let index = 0; index < 18; index += 1) {
      seed = (seed * 48271) % 2147483647;
      const x = 8 + (seed % 860) / 10;
      seed = (seed * 48271) % 2147483647;
      const y = 22 + (seed % 610) / 10;
      seed = (seed * 48271) % 2147483647;
      const particle = document.createElement("span");
      particle.className = "particle";
      particle.style.setProperty("--x", `${x}%`);
      particle.style.setProperty("--y", `${y}%`);
      particle.style.setProperty("--s", `${1 + (seed % 18) / 10}px`);
      particle.style.setProperty("--d", `${8 + (seed % 70) / 10}s`);
      particle.style.setProperty("--delay", `${-1 * (seed % 90) / 10}s`);
      particle.style.setProperty("--dx", `${-24 + (seed % 48)}px`);
      fragment.appendChild(particle);
    }
    container.replaceChildren(fragment);
  }

  createParticles();
  title();
  window.setTimeout(() => { void preloadReceiptImages(); }, 120);
})();
