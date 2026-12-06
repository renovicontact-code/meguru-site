(() => {
  "use strict";

  const app = document.querySelector("#app");
  if (!app) return;

  const coarsePointer = window.matchMedia("(pointer: coarse)");
  const compactWindow = window.matchMedia("(max-width: 899px)");

  function syncDeviceLayout() {
    const layout = coarsePointer.matches || compactWindow.matches ? "portrait" : "landscape";
    app.dataset.storyLayout = layout;
    app.dataset.viewPreference = "device";
    app.dispatchEvent(new CustomEvent("storylayoutchange", {
      detail: { layout, preference: "device" }
    }));
  }

  window.addEventListener("resize", syncDeviceLayout, { passive: true });
  window.addEventListener("orientationchange", syncDeviceLayout, { passive: true });
  if (typeof coarsePointer.addEventListener === "function") {
    coarsePointer.addEventListener("change", syncDeviceLayout);
    compactWindow.addEventListener("change", syncDeviceLayout);
  } else {
    coarsePointer.addListener(syncDeviceLayout);
    compactWindow.addListener(syncDeviceLayout);
  }

  syncDeviceLayout();
})();
