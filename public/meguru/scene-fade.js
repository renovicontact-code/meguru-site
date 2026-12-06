(() => {
  "use strict";

  const FADE_DURATION = 1650;
  const MAX_FRAME_STEP = 120;
  const READY_TIMEOUT = 15000;

  function wait(milliseconds) {
    return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
  }

  function renderFrame(callback) {
    let called = false;
    const frameID = window.requestAnimationFrame((now) => {
      if (called) return;
      called = true;
      window.clearTimeout(timer);
      callback(now);
    });
    const timer = window.setTimeout(() => {
      if (called) return;
      called = true;
      window.cancelAnimationFrame(frameID);
      callback(performance.now());
    }, 40);
  }

  function nextFrame() {
    return new Promise((resolve) => renderFrame(resolve));
  }

  function selectedImageURL(layer) {
    const image = layer.querySelector("img");
    const source = layer.querySelector(".portrait-source");
    if (!image) return "";
    const usePortrait = source?.srcset &&
      window.matchMedia(source.media || "(pointer: coarse)").matches;
    return new URL(
      usePortrait ? source.srcset : image.getAttribute("src"),
      document.baseURI
    ).href;
  }

  // 新画像をデコードするまで旧画像を残し、無画像のまま透明度だけを進めない。
  async function prepareImage(layer) {
    const image = layer.querySelector("img");
    if (!image) return true;
    const startedAt = performance.now();

    while (performance.now() - startedAt < READY_TIMEOUT) {
      const expectedURL = selectedImageURL(layer);
      if (
        image.complete &&
        image.naturalWidth > 0 &&
        image.currentSrc === expectedURL
      ) {
        try {
          if (typeof image.decode === "function") await image.decode();
        } catch (_) {
          // decode未対応・中断時も、読み込み済みの画像で遷移を続ける。
        }
        return image.naturalWidth > 0;
      }
      await wait(40);
    }
    return false;
  }

  function create({ layers, setImage, getReducedMotion }) {
    let activeLayer = layers[0];
    let requestID = 0;
    let running = false;
    let queuedScene = null;

    // フェードのCSS時計とWebKitの描画負荷を切り離し、実フレームで補間する。
    layers[0].closest(".app")?.classList.add("scene-fade-managed");

    function showImmediately(scene) {
      requestID += 1;
      running = false;
      queuedScene = null;
      layers.forEach((layer) => {
        layer.classList.remove("is-active", "is-leaving");
        layer.style.removeProperty("opacity");
      });
      activeLayer = layers[0];
      setImage(activeLayer, scene);
      activeLayer.classList.add("is-active");
    }

    function settleLayers(previous, next) {
      previous.classList.remove("is-active", "is-leaving");
      previous.style.removeProperty("opacity");
      next.classList.remove("is-leaving");
      next.classList.add("is-active");
      next.style.removeProperty("opacity");
    }

    function animate(previous, next, token) {
      let previousFrame = null;
      let progress = 0;
      return new Promise((resolve) => {
        function frame(now) {
          if (token !== requestID) {
            resolve(false);
            return;
          }
          if (getReducedMotion()) {
            resolve(true);
            return;
          }
          if (previousFrame === null) previousFrame = now;
          const elapsed = Math.max(0, now - previousFrame);
          previousFrame = now;
          // 描画が滞っても終端へ飛ばず、表示されたフレームで補間を継続する。
          progress = Math.min(1, progress + Math.min(elapsed, MAX_FRAME_STEP) / FADE_DURATION);
          const eased = 1 - Math.pow(1 - progress, 3);
          previous.style.opacity = String(1 - eased);
          next.style.opacity = String(eased);
          if (progress < 1) renderFrame(frame);
          else resolve(true);
        }
        previous.style.opacity = "1";
        next.style.opacity = "0";
        renderFrame(frame);
      });
    }

    async function show(scene, { immediate = false } = {}) {
      if (immediate || getReducedMotion()) {
        showImmediately(scene);
        return;
      }
      // 連続操作時は最新の場面だけを引き継ぎ、退場中の画像を差し替えない。
      if (running) {
        queuedScene = scene;
        return;
      }

      const token = ++requestID;
      const previous = activeLayer;
      const next = layers.find((layer) => layer !== previous);
      setImage(next, scene);

      const ready = await prepareImage(next);
      if (token !== requestID) return;
      if (getReducedMotion()) {
        showImmediately(scene);
        return;
      }
      if (!ready) return;

      running = true;
      next.classList.remove("is-active", "is-leaving");
      previous.style.opacity = "1";
      next.style.opacity = "0";
      // Safariに開始前の状態を2フレーム描画させてからフェードを始める。
      await nextFrame();
      await nextFrame();
      if (token !== requestID) return;
      if (getReducedMotion()) {
        showImmediately(scene);
        return;
      }
      if (queuedScene) {
        const pending = queuedScene;
        queuedScene = null;
        running = false;
        layers.forEach((layer) => layer.style.removeProperty("opacity"));
        void show(pending);
        return;
      }

      previous.classList.remove("is-active");
      previous.classList.add("is-leaving");
      next.classList.add("is-active");
      activeLayer = next;
      const completed = await animate(previous, next, token);
      if (!completed || token !== requestID) return;
      running = false;
      settleLayers(previous, next);

      if (queuedScene) {
        const pending = queuedScene;
        queuedScene = null;
        void show(pending);
      }
    }

    return { show };
  }

  function warm(url) {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    if (typeof image.decode === "function") {
      image.decode().catch(() => {});
    }
  }

  window.MeguruSceneFade = { create, prepareImage, warm };
})();
