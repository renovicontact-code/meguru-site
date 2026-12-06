(() => {
  "use strict";

  const app = document.getElementById("app");
  const actions = app?.querySelector(".topbar-actions");
  if (!app || !actions || app.querySelector(".orientation-switch")) return;

  const STORAGE_KEY = "meguru-story-layout-v1";
  const coarsePointer = window.matchMedia("(pointer: coarse)");
  let preference = "auto";
  let noticeTimer = 0;

  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "portrait" || saved === "landscape") preference = saved;
  } catch (_) {
    // 表示設定を保存できないブラウザでも、その場の切替は使える。
  }

  const group = document.createElement("div");
  group.className = "orientation-switch";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", "物語の表示方向");

  const portraitButton = document.createElement("button");
  portraitButton.type = "button";
  portraitButton.className = "orientation-button";
  portraitButton.dataset.layout = "portrait";
  portraitButton.textContent = "縦";
  portraitButton.setAttribute("aria-label", "縦構成で表示");
  portraitButton.title = "縦構成：画面下部に物語を表示";

  const landscapeButton = document.createElement("button");
  landscapeButton.type = "button";
  landscapeButton.className = "orientation-button";
  landscapeButton.dataset.layout = "landscape";
  landscapeButton.textContent = "横";
  landscapeButton.setAttribute("aria-label", "横構成で表示");
  landscapeButton.title = "横構成：画面側面に物語を表示";

  group.append(portraitButton, landscapeButton);
  actions.insertBefore(group, actions.firstChild);

  const notice = document.createElement("div");
  notice.className = "orientation-notice";
  notice.setAttribute("role", "status");
  notice.setAttribute("aria-live", "polite");
  notice.hidden = true;
  app.appendChild(notice);

  function viewportSupportsLandscape() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const minimumWidth = coarsePointer.matches ? 568 : 760;
    return width >= minimumWidth && height >= 300 && width / height >= 1.25;
  }

  function automaticLayout() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    if (!viewportSupportsLandscape()) return "portrait";
    if (coarsePointer.matches) return width > height ? "landscape" : "portrait";
    return width >= 900 ? "landscape" : "portrait";
  }

  function effectiveLayout() {
    if (preference === "portrait") return "portrait";
    if (preference === "landscape") return viewportSupportsLandscape() ? "landscape" : "portrait";
    return automaticLayout();
  }

  function syncLayout() {
    const layout = effectiveLayout();
    const awaitingLandscape = preference === "landscape" && !viewportSupportsLandscape();
    app.dataset.storyLayout = layout;
    app.dataset.viewPreference = preference;
    portraitButton.setAttribute("aria-pressed", String(layout === "portrait"));
    landscapeButton.setAttribute("aria-pressed", String(layout === "landscape"));
    landscapeButton.dataset.awaiting = String(awaitingLandscape);
    landscapeButton.setAttribute("aria-label", awaitingLandscape
      ? "横構成を選択済み。端末を横向きにするか、ウィンドウを広げてください"
      : "横構成で表示");
    if (!awaitingLandscape) {
      window.clearTimeout(noticeTimer);
      notice.hidden = true;
    }
    app.dispatchEvent(new CustomEvent("storylayoutchange", { detail: { layout, preference } }));
  }

  function showNotice(message) {
    window.clearTimeout(noticeTimer);
    notice.textContent = message;
    notice.hidden = false;
    noticeTimer = window.setTimeout(() => { notice.hidden = true; }, 3600);
  }

  function chooseLayout(next) {
    preference = next;
    try { window.localStorage.setItem(STORAGE_KEY, next); } catch (_) {}
    syncLayout();
    if (next === "landscape" && !viewportSupportsLandscape()) {
      showNotice(coarsePointer.matches
        ? "端末を横向きにすると、横構成で楽しめます。"
        : "このウィンドウ幅では縦構成を保ちます。広げると横構成に切り替わります。");
    }
  }

  portraitButton.addEventListener("click", () => chooseLayout("portrait"));
  landscapeButton.addEventListener("click", () => chooseLayout("landscape"));
  window.addEventListener("resize", syncLayout, { passive: true });
  window.addEventListener("orientationchange", syncLayout, { passive: true });
  if (typeof coarsePointer.addEventListener === "function") coarsePointer.addEventListener("change", syncLayout);

  syncLayout();
})();
