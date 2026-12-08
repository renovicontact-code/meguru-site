const DURATION = 60;
const params = new URLSearchParams(window.location.search);
const captureMode = params.has('capture') || params.has('t');
const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (selector) => document.querySelector(selector);
const movie = $('#movie');
const stage = $('#stage');
const playButton = $('#play-button');
const skipButton = $('#skip-button');
const startGate = $('#start-gate');
const bgm = $('#bgm');
const awakening = $('#awakening');
const awakeningImage = awakening.querySelector('img');
const fadeNode = $('#fade');
const flashNode = $('#flash');
const stormNode = $('#storm-wash');
const speedNode = $('#speed-wash');
const eyelidNodes = [...document.querySelectorAll('.eyelids span')];

if (captureMode) document.documentElement.dataset.capture = 'true';

function mulberry32(seed) {
  return function random() {
    let value = seed += 0x6D2B79F5;
    value = Math.imul(value ^ value >>> 15, value | 1);
    value ^= value + Math.imul(value ^ value >>> 7, value | 61);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}
const random = mulberry32(41027);
const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const lerp = (a, b, amount) => a + (b - a) * amount;
const smoothstep = (from, to, value) => {
  const amount = clamp((value - from) / (to - from));
  return amount * amount * (3 - 2 * amount);
};
const pulse = (time, center, width) => clamp(1 - Math.abs(time - center) / width);

const canvas = document.createElement('canvas');
canvas.setAttribute('aria-hidden', 'true');
stage.appendChild(canvas);
const context = canvas.getContext('2d', { alpha: false, desynchronized: true });
let viewWidth = window.innerWidth;
let viewHeight = window.innerHeight;
let layersDrawn = 0;
let activePose = 'side-up';

function resizeCanvas() {
  viewWidth = window.innerWidth;
  viewHeight = window.innerHeight;
  const ratio = Math.min(window.devicePixelRatio || 1, coarsePointer ? 1.35 : 1.6);
  canvas.width = Math.round(viewWidth * ratio);
  canvas.height = Math.round(viewHeight * ratio);
  canvas.style.width = `${viewWidth}px`;
  canvas.style.height = `${viewHeight}px`;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
}
resizeCanvas();

const rainDrops = Array.from({ length: 86 }, () => ({
  x: random(),
  y: random(),
  length: lerp(12, 42, random()),
  speed: lerp(240, 520, random()),
  drift: lerp(-90, -30, random()),
  alpha: lerp(0.08, 0.26, random()),
}));
const dustMotes = Array.from({ length: 42 }, () => ({
  x: random(),
  y: random(),
  radius: lerp(0.6, 2.1, random()),
  phase: random() * Math.PI * 2,
  drift: lerp(4, 18, random()),
}));
const speedStreaks = Array.from({ length: 44 }, () => ({
  angle: random() * Math.PI * 2,
  start: lerp(0.16, 0.5, random()),
  length: lerp(0.08, 0.28, random()),
  alpha: lerp(0.06, 0.22, random()),
}));

let images = {};

function drawCover(image, options = {}) {
  if (!image) return;
  const {
    zoom = 1,
    alpha = 1,
    rotation = 0,
    panX = 0,
    panY = 0,
    focusX = 0.5,
    focusY = 0.5,
  } = options;
  const scale = Math.max(viewWidth / image.width, viewHeight / image.height) * zoom;
  const width = image.width * scale;
  const height = image.height * scale;
  const x = (viewWidth - width) * focusX + panX;
  const y = (viewHeight - height) * focusY + panY;
  context.save();
  context.globalAlpha = alpha;
  context.translate(viewWidth / 2, viewHeight / 2);
  context.rotate(rotation);
  context.translate(-viewWidth / 2, -viewHeight / 2);
  context.drawImage(image, x, y, width, height);
  context.restore();
  layersDrawn += 1;
}

function drawDragon(image, options = {}) {
  if (!image) return;
  const {
    widthRatio = 0.65,
    centerX = 0.5,
    centerY = 0.5,
    rotation = 0,
    alpha = 1,
  } = options;
  const width = viewWidth * widthRatio;
  const height = width * image.height / image.width;
  context.save();
  context.globalAlpha = alpha;
  context.translate(viewWidth * centerX, viewHeight * centerY);
  context.rotate(rotation);
  context.drawImage(image, -width / 2, -height / 2, width, height);
  context.restore();
  layersDrawn += 1;
}

function drawDust(time, alpha = 1) {
  context.save();
  context.fillStyle = '#fff4ce';
  dustMotes.forEach((mote) => {
    const x = mote.x * viewWidth + Math.sin(time * 0.23 + mote.phase) * mote.drift;
    const y = mote.y * viewHeight + Math.cos(time * 0.17 + mote.phase) * mote.drift;
    context.globalAlpha = (0.16 + Math.sin(time * 0.7 + mote.phase) * 0.08) * alpha;
    context.beginPath();
    context.arc(x, y, mote.radius, 0, Math.PI * 2);
    context.fill();
  });
  context.restore();
  layersDrawn += 1;
}

function drawRain(time, intensity) {
  if (intensity <= 0.005) return;
  context.save();
  context.lineWidth = 0.8;
  context.lineCap = 'round';
  rainDrops.forEach((drop) => {
    const travel = time * drop.speed;
    const x = ((drop.x * viewWidth + time * drop.drift) % (viewWidth + 100) + viewWidth + 100) % (viewWidth + 100) - 50;
    const y = ((drop.y * viewHeight + travel) % (viewHeight + 100) + viewHeight + 100) % (viewHeight + 100) - 50;
    context.strokeStyle = `rgba(231, 238, 232, ${drop.alpha * intensity})`;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x - drop.length * 0.22, y + drop.length);
    context.stroke();
  });
  context.restore();
  layersDrawn += 1;
}

function drawSpeedLines(time, intensity) {
  if (intensity <= 0.005) return;
  const radius = Math.hypot(viewWidth, viewHeight);
  const centerX = viewWidth * 0.5;
  const centerY = viewHeight * 0.54;
  context.save();
  context.lineWidth = 1;
  speedStreaks.forEach((streak, index) => {
    const offset = (time * (0.42 + index % 5 * 0.035) + streak.start) % 0.75;
    const start = 0.18 + offset;
    const end = start + streak.length * intensity;
    context.strokeStyle = `rgba(242, 239, 215, ${streak.alpha * intensity})`;
    context.beginPath();
    context.moveTo(centerX + Math.cos(streak.angle) * radius * start, centerY + Math.sin(streak.angle) * radius * start);
    context.lineTo(centerX + Math.cos(streak.angle) * radius * end, centerY + Math.sin(streak.angle) * radius * end);
    context.stroke();
  });
  context.restore();
  layersDrawn += 1;
}

function sideFlap(time) {
  const sequence = ['sideUp', 'sideMid', 'sideDown', 'sideMid'];
  const position = (time * 1.22) % sequence.length;
  const index = Math.floor(position);
  const next = (index + 1) % sequence.length;
  const blend = smoothstep(0.2, 0.8, position - index);
  return { current: sequence[index], next: sequence[next], blend };
}

function drawSideFlight(time, alpha) {
  drawCover(images.sky, {
    alpha,
    zoom: 1.08 + time * 0.002,
    panX: Math.sin(time * 0.15) * viewWidth * 0.016 - time * 0.7,
    panY: Math.cos(time * 0.12) * viewHeight * 0.012,
  });
  const flap = sideFlap(time);
  activePose = flap.current;
  const approach = smoothstep(0, 12, time);
  const widthRatio = coarsePointer ? lerp(0.94, 1.08, approach) : lerp(0.58, 0.72, approach);
  const options = {
    widthRatio,
    centerX: 0.49 + Math.sin(time * 0.32) * 0.1,
    centerY: 0.48 + Math.sin(time * 0.84) * 0.045,
    rotation: Math.sin(time * 0.42) * 0.055,
    alpha,
  };
  drawDragon(images[flap.current], { ...options, alpha: alpha * (1 - flap.blend) });
  drawDragon(images[flap.next], { ...options, alpha: alpha * flap.blend });
  drawDust(time, alpha);
}

function drawRearFlight(time, alpha) {
  drawCover(images.sky, {
    alpha,
    zoom: 1.12 + time * 0.002,
    panX: -viewWidth * 0.025 + Math.sin(time * 0.22) * viewWidth * 0.02,
    panY: Math.cos(time * 0.17) * viewHeight * 0.018,
  });
  activePose = 'rear';
  drawDragon(images.rear, {
    widthRatio: coarsePointer ? 1.06 : 0.74,
    centerX: 0.51 + Math.sin(time * 0.35) * 0.07,
    centerY: 0.49 + Math.sin(time * 0.9) * 0.04,
    rotation: -0.12 + Math.sin(time * 0.54) * 0.1,
    alpha,
  });
  drawDust(time, alpha);
}

function drawPovFlight(time, alpha) {
  activePose = 'pov';
  const bank = Math.sin(time * 0.48) * 0.045;
  drawCover(images.pov, {
    alpha,
    zoom: 1.075 + smoothstep(18, 36, time) * 0.07,
    rotation: bank,
    panX: Math.sin(time * 0.35) * viewWidth * 0.018,
    panY: -smoothstep(18, 36, time) * viewHeight * 0.025,
    focusY: 0.54,
  });
  drawDust(time, alpha * (1 - smoothstep(33, 39, time)));
}

function drawLightning(time, alpha) {
  activePose = 'lightning';
  const shake = reducedMotion ? 0 : pulse(time, 40.2, 0.65);
  drawCover(images.lightning, {
    alpha,
    zoom: 1.08 + smoothstep(40, 46, time) * 0.06,
    rotation: Math.sin(time * 19) * shake * 0.012,
    panX: Math.sin(time * 23) * shake * 5,
    panY: Math.cos(time * 17) * shake * 4,
  });
}

function drawFalling(time, alpha) {
  activePose = 'falling';
  const fall = smoothstep(46, 49, time);
  drawCover(images.falling, {
    alpha,
    zoom: 1.08 + fall * 0.14,
    rotation: -0.025 - fall * 0.055,
    panX: fall * viewWidth * 0.025,
    panY: -fall * viewHeight * 0.045,
    focusY: 0.54,
  });
}

function drawDive(time, alpha) {
  activePose = 'dive-pov';
  const dive = smoothstep(49, 51.2, time);
  drawCover(images.dive, {
    alpha,
    zoom: 1.08 + dive * 0.34,
    rotation: Math.sin(time * 4.2) * dive * 0.015,
    panY: -dive * viewHeight * 0.035,
    focusY: 0.58,
  });
  drawSpeedLines(time, dive * alpha);
}

const shots = [
  { start: 0, draw: drawSideFlight },
  { start: 12, draw: drawRearFlight },
  { start: 18, draw: drawPovFlight },
  { start: 40, draw: drawLightning },
  { start: 46, draw: drawFalling },
  { start: 49, draw: drawDive },
];

function drawMovieFrame(time) {
  let shotIndex = 0;
  for (let index = 0; index < shots.length; index += 1) {
    if (time >= shots[index].start) shotIndex = index;
  }
  const shot = shots[shotIndex];
  const blend = shotIndex === 0 ? 1 : smoothstep(shot.start, shot.start + 0.9, time);
  if (shotIndex > 0 && blend < 1) {
    shots[shotIndex - 1].draw(time, 1);
    shot.draw(time, blend);
  } else {
    shot.draw(time, 1);
  }
  const rainIntensity = smoothstep(33.5, 39, time) * (1 - smoothstep(51.2, 53, time));
  drawRain(time, rainIntensity);
}

class MovieAudio {
  constructor(element) {
    this.element = element;
    this.context = null;
    this.master = null;
    this.musicGain = null;
    this.windGain = null;
    this.audioBuffer = null;
    this.musicSource = null;
    this.musicStartedAt = null;
    this.thundered = false;
    this.crashed = false;
    this.state = 'idle';
  }

  noiseBuffer(seconds = 4) {
    const length = Math.floor(this.context.sampleRate * seconds);
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    const audioRandom = mulberry32(8701 + length);
    let previous = 0;
    for (let index = 0; index < length; index += 1) {
      const white = audioRandom() * 2 - 1;
      previous = previous * 0.975 + white * 0.025;
      data[index] = previous * 3.4;
    }
    return buffer;
  }

  async prepare(bytes) {
    if (this.context) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) throw new Error('Web Audio is unavailable');
    this.context = new AudioContextClass();
    this.audioBuffer = await this.context.decodeAudioData(bytes.slice(0));
    this.master = this.context.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(this.context.destination);
    this.musicGain = this.context.createGain();
    this.musicGain.gain.value = 0;
    this.musicGain.connect(this.master);
    const wind = this.context.createBufferSource();
    wind.buffer = this.noiseBuffer();
    wind.loop = true;
    const windFilter = this.context.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 620;
    windFilter.Q.value = 0.5;
    this.windGain = this.context.createGain();
    this.windGain.gain.value = 0;
    wind.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    wind.start();
    this.state = this.context.state;
  }

  async play() {
    if (!this.context || !this.audioBuffer) throw new Error('Audio is not prepared');
    await this.context.resume();
    this.musicSource = this.context.createBufferSource();
    this.musicSource.buffer = this.audioBuffer;
    this.musicSource.connect(this.musicGain);
    this.musicStartedAt = this.context.currentTime;
    this.musicSource.start(0, 0);
    this.state = 'playing';
  }

  mediaTime() {
    if (!this.context || this.musicStartedAt === null) return 0;
    return Math.max(0, this.context.currentTime - this.musicStartedAt);
  }

  rumble(strength, duration) {
    if (!this.context || !this.master) return;
    const now = this.context.currentTime;
    const source = this.context.createBufferSource();
    source.buffer = this.noiseBuffer(duration);
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(210, now);
    filter.frequency.exponentialRampToValueAtTime(48, now + duration);
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(strength, now + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(now);
    source.stop(now + duration + 0.05);
  }

  update(time) {
    if (!this.context || !this.musicGain || !this.windGain) return;
    const now = this.context.currentTime;
    const musicLevel = smoothstep(0, 2.4, time) * (1 - smoothstep(55, 60, time)) * 0.72 * 1.4; // 2026年12月：30%下げたあと、BGM全体を倍にした
    this.musicGain.gain.setTargetAtTime(musicLevel, now, 0.08);
    const windLevel = (0.018 + smoothstep(17, 31, time) * 0.055 + smoothstep(45, 51, time) * 0.16) * (1 - smoothstep(51.2, 53, time));
    this.windGain.gain.setTargetAtTime(windLevel, now, 0.12);
    if (time >= 40.18 && !this.thundered) {
      this.thundered = true;
      this.rumble(0.2, 2.8);
    }
    if (time >= 51.18 && !this.crashed) {
      this.crashed = true;
      this.rumble(0.5, 3.8);
    }
    this.state = this.context.state;
  }

  pause() {
    if (this.context?.state === 'running') this.context.suspend().catch(() => {});
    this.state = 'paused';
  }

  resume() {
    if (this.context?.state === 'suspended') this.context.resume().catch(() => {});
    this.state = 'playing';
  }

  stop() {
    if (this.musicGain && this.context) this.musicGain.gain.setTargetAtTime(0, this.context.currentTime, 0.04);
    if (this.windGain && this.context) this.windGain.gain.setTargetAtTime(0, this.context.currentTime, 0.04);
    if (this.musicSource) {
      try { this.musicSource.stop(); } catch (_) {}
    }
    this.state = 'ended';
  }
}
const soundtrack = new MovieAudio(bgm);

let currentTime = 0;
let currentPhase = 'loading';
let playing = false;
let startedAt = 0;
let frameRequest = 0;
let handoffStarted = false;
let hiddenPauseStarted = 0;

function phaseFor(time) {
  if (time < 8) return 'soaring';
  if (time < 18) return 'orbit';
  if (time < 36) return 'dragon-pov';
  if (time < 40) return 'storm-pov';
  if (time < 46) return 'lightning';
  if (time < 49) return 'falling';
  if (time < 51.2) return 'dive-pov';
  if (time < 54) return 'impact';
  return 'awakening';
}

function updateEyelids(time) {
  let openness = 1;
  if (time >= 52.6) {
    openness = smoothstep(54.2, 57.8, time);
    openness *= 1 - pulse(time, 55.25, 0.18) * 0.72;
  }
  const height = `${(1 - openness) * 51.5}%`;
  eyelidNodes.forEach((node) => { node.style.height = height; });
}

function render(time) {
  currentTime = clamp(time, 0, DURATION);
  currentPhase = phaseFor(currentTime);
  movie.dataset.phase = currentPhase;
  movie.dataset.time = currentTime.toFixed(2);
  layersDrawn = 0;
  context.clearRect(0, 0, viewWidth, viewHeight);
  drawMovieFrame(currentTime);

  const storm = smoothstep(33, 39, currentTime) * (1 - smoothstep(52, 54, currentTime));
  stormNode.style.opacity = String(storm * 0.76);
  const speed = (smoothstep(20, 33, currentTime) * 0.12 + smoothstep(45, 51, currentTime) * 0.52) * (1 - smoothstep(51.2, 52, currentTime));
  speedNode.style.opacity = String(speed);
  speedNode.style.transform = `rotate(${4 + Math.sin(currentTime * 0.4) * 5}deg) scale(${1 + speed * 0.16})`;

  const startFade = 1 - smoothstep(0, 3.2, currentTime);
  const impactBlack = smoothstep(51.35, 52.65, currentTime) * (1 - smoothstep(53.2, 54.1, currentTime));
  fadeNode.style.opacity = String(Math.max(startFade, impactBlack));
  const flash = Math.max(
    pulse(currentTime, 39.25, 0.12) * 0.68,
    pulse(currentTime, 40.2, 0.22) * 0.96,
    pulse(currentTime, 51.2, 0.46),
  );
  flashNode.style.opacity = String(flash);
  awakening.style.opacity = String(smoothstep(52.7, 54.1, currentTime));
  awakeningImage.style.transform = `scale(${1.08 - smoothstep(54, 60, currentTime) * 0.045}) translate3d(0, ${1.4 - smoothstep(54, 60, currentTime) * 1.4}%, 0)`;
  updateEyelids(currentTime);
}

function tick(now) {
  if (!playing) return;
  const time = Math.min(DURATION, (now - startedAt) / 1000);
  render(time);
  soundtrack.update(time);
  if (time >= DURATION) {
    finishMovie();
    return;
  }
  frameRequest = requestAnimationFrame(tick);
}

function startMovie() {
  if (playing || !window.__SCENE_READY__) return;
  playButton.disabled = true;
  playing = true;
  handoffStarted = false;
  startedAt = performance.now();
  startGate.classList.add('is-leaving');
  skipButton.hidden = false;
  movie.dataset.playback = 'playing';
  movie.dataset.audio = 'starting';
  soundtrack.play()
    .then(() => { movie.dataset.audio = 'playing'; })
    .catch(() => { movie.dataset.audio = 'visual-only'; });
  frameRequest = requestAnimationFrame(tick);
}

function finishMovie() {
  if (handoffStarted) return;
  handoffStarted = true;
  playing = false;
  cancelAnimationFrame(frameRequest);
  render(DURATION);
  soundtrack.stop();
  movie.dataset.playback = 'handoff';
  window.location.assign('../act1/index.html?from=opening');
}

function resize() {
  resizeCanvas();
  if (!playing) render(currentTime);
}
window.addEventListener('resize', resize, { passive: true });
playButton.addEventListener('click', startMovie);
skipButton.addEventListener('click', finishMovie);
document.addEventListener('visibilitychange', () => {
  if (!playing) return;
  if (document.hidden) {
    hiddenPauseStarted = performance.now();
    cancelAnimationFrame(frameRequest);
    soundtrack.pause();
  } else {
    startedAt += performance.now() - hiddenPauseStarted;
    soundtrack.resume();
    frameRequest = requestAnimationFrame(tick);
  }
});

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = url;
  });
}

async function loadAudio() {
  const response = await fetch(bgm.src);
  if (!response.ok) throw new Error(`Audio request failed: ${response.status}`);
  return response.arrayBuffer();
}

async function initialize() {
  try {
    const suffix = coarsePointer ? 'portrait' : 'landscape';
    const entries = {
      sky: `./assets/watercolor/sky-${suffix}.webp`,
      pov: `./assets/watercolor/pov-${suffix}.webp`,
      lightning: `./assets/watercolor/lightning-${suffix}.webp`,
      falling: `./assets/watercolor/falling-${suffix}.webp`,
      dive: `./assets/watercolor/dive-${suffix}.webp`,
      sideUp: './assets/watercolor/dragon-side-up.webp',
      sideMid: './assets/watercolor/dragon-side-mid.webp',
      sideDown: './assets/watercolor/dragon-side-down.webp',
      rear: './assets/watercolor/dragon-rear.webp',
    };
    const awakeningUrl = coarsePointer
      ? '../act1/assets/illustrations/portrait/01-awakening.webp'
      : '../act1/assets/illustrations/01-awakening.webp';
    const [loadedImages, , audioBytes] = await Promise.all([
      Promise.all(Object.entries(entries).map(async ([name, url]) => [name, await loadImage(url)])),
      loadImage(awakeningUrl),
      captureMode ? Promise.resolve(null) : loadAudio(),
    ]);
    images = Object.fromEntries(loadedImages);
    const initialTime = params.has('t')
      ? clamp(Number(params.get('t') || 0), 0, DURATION)
      : (captureMode ? 0 : 3.2);
    render(initialTime);
    if (audioBytes) await soundtrack.prepare(audioBytes);
    window.__SCENE_READY__ = true;
    movie.dataset.phase = phaseFor(initialTime);
    playButton.disabled = false;
    if (!captureMode) startGate.classList.remove('is-leaving');
  } catch (error) {
    window.__SCENE_ERROR__ = String(error?.message || error);
    movie.dataset.phase = 'error';
    const errorNode = $('#movie-error');
    errorNode.textContent = '映像を読み込めませんでした。ページを再読み込みしてください。';
    errorNode.hidden = false;
    throw error;
  }
}

window.__seek = (time) => {
  if (!window.__SCENE_READY__) return false;
  render(clamp(Number(time) || 0, 0, DURATION));
  return true;
};
window.__MOVIE_STATE__ = () => ({
  ready: Boolean(window.__SCENE_READY__),
  time: currentTime,
  duration: DURATION,
  phase: currentPhase,
  playing,
  captureMode,
  renderer: 'watercolor-canvas',
  activePose,
  sourceImages: Object.keys(images).length,
  layersDrawn,
  audioState: soundtrack.state,
  audioTime: soundtrack.mediaTime(),
  musicGain: soundtrack.musicGain?.gain.value ?? null,
  windGain: soundtrack.windGain?.gain.value ?? null,
  dragonVisible: currentTime < 18 || (currentTime >= 40 && currentTime < 49),
  povVisible: (currentTime >= 18 && currentTime < 40) || (currentTime >= 49 && currentTime < 51.2),
  awakeningOpacity: Number(awakening.style.opacity || 0),
  canvasWidth: canvas.width,
  canvasHeight: canvas.height,
});

initialize();
