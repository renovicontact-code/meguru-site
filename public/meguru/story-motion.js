(() => {
  "use strict";

  const STORAGE_KEY = "meguru-story-motion-v1";
  const systemQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let binding = null;
  let button = null;

  function readOverride() {
    try {
      const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      return value?.mode === "full" || value?.mode === "reduced" ? value.mode : null;
    } catch (_) {
      return null;
    }
  }

  function writeOverride(mode) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ mode }));
    } catch (_) {
      // 保存できない環境でも、現在開いている物語では切り替えを反映する。
    }
  }

  let sessionOverride = null;

  function currentOverride() {
    return readOverride() || sessionOverride;
  }

  function isReduced(preference) {
    const override = currentOverride();
    if (override) return override === "reduced";
    return preference === "reduced" || systemQuery.matches;
  }

  function sourceLabel(preference) {
    const override = currentOverride();
    if (override) return "この物語の設定";
    if (preference === "reduced") return "すみかの設定";
    if (systemQuery.matches) return "端末の設定";
    return "標準";
  }

  function sync() {
    const app = document.querySelector("#app");
    const preference = binding?.getPreference?.();
    const reduced = isReduced(preference);
    if (app) app.dataset.storyMotion = reduced ? "reduced" : "full";
    if (!button) return;

    const source = sourceLabel(preference);
    const value = button.querySelector(".motion-button-value");
    button.setAttribute("aria-pressed", String(!reduced));
    button.dataset.motion = reduced ? "reduced" : "full";
    button.dataset.source = currentOverride() ? "story" : "inherited";
    button.setAttribute(
      "aria-label",
      reduced
        ? `演出は低動作です（${source}）。通常演出に切り替える`
        : `演出は標準です（${source}）。低動作に切り替える`
    );
    button.title = reduced
      ? `低動作表示・${source}。タップすると通常演出に切り替わります`
      : `通常演出・${source}。タップすると低動作に切り替わります`;
    if (value) value.textContent = reduced ? "低動作" : "標準";
  }

  function showToast(message) {
    const toastNode = document.querySelector("#toast");
    if (!toastNode) return;
    toastNode.textContent = message;
    toastNode.classList.add("show");
    window.clearTimeout(toastNode.motionTimer);
    toastNode.motionTimer = window.setTimeout(() => toastNode.classList.remove("show"), 2200);
  }

  function createButton() {
    if (button) return button;
    const actions = document.querySelector(".topbar-actions");
    if (!actions) return null;
    button = document.createElement("button");
    button.id = "motion-button";
    button.className = "sound-button motion-button";
    button.type = "button";
    button.innerHTML = '<span class="motion-button-prefix">演出</span><span class="motion-button-value">標準</span>';
    button.addEventListener("click", () => {
      const preference = binding?.getPreference?.();
      const next = isReduced(preference) ? "full" : "reduced";
      sessionOverride = next;
      writeOverride(next);
      sync();
      binding?.onChange?.();
      showToast(next === "full" ? "通常演出に切り替えました" : "低動作表示に切り替えました");
    });
    const soundButton = actions.querySelector("#sound-button");
    actions.insertBefore(button, soundButton || actions.firstChild);
    return button;
  }

  function bind(nextBinding) {
    binding = nextBinding;
    createButton();
    sync();
  }

  if (typeof systemQuery.addEventListener === "function") {
    systemQuery.addEventListener("change", sync);
  }
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY && event.key !== "meguru-echo-prototype-v1") return;
    if (event.key === STORAGE_KEY) sessionOverride = null;
    sync();
    binding?.onChange?.();
  });

  window.MeguruStoryMotion = { isReduced, bind, sync };
})();
