(() => {
  const root = document.documentElement;
  const storageKey = "chulapa2-color-mode";
  // chulapa stored the visitor's choice under this key.
  const legacyStorageKey = "chulapa-theme";
  const prefersDark = matchMedia("(prefers-color-scheme: dark)");
  // chulapa-skin.initial-mode: system starts first visits in the device's mode.
  let mode = root.dataset.chulapaInitialMode || root.dataset.bsTheme || "light";

  // System mode still sets data-bs-theme so Bootstrap's mode rules apply.
  function applyMode() {
    const system = prefersDark.matches ? "dark" : "light";
    root.dataset.bsTheme = mode === "system" ? system : mode;
  }

  // Ignore unknown values. "auto" is chulapa's name for the system mode.
  function readMode(stored) {
    if (stored === "light" || stored === "dark") mode = stored;
    if (stored === "system" || stored === "auto") mode = "system";
  }

  prefersDark.addEventListener("change", () => {
    if (mode === "system") applyMode();
  });

  try {
    let stored = localStorage.getItem(storageKey);
    if (stored === null) {
      stored = localStorage.getItem(legacyStorageKey);
      if (stored !== null) {
        localStorage.setItem(storageKey, stored);
        localStorage.removeItem(legacyStorageKey);
      }
    }
    readMode(stored);
  } catch {
    // Keep the site's primary mode when storage is unavailable.
  }
  applyMode();

  const controls = new Map();

  function updateMenus() {
    for (const { trigger, icon, choices } of controls.values()) {
      for (const choice of choices) {
        const selected = choice.dataset.colorMode === mode;
        choice.classList.toggle("active", selected);
        choice.setAttribute("aria-pressed", selected);
        if (selected) {
          icon.className = choice.querySelector(".bi").className;
          // theme-selector.html writes the label in the page's language.
          const state = trigger.dataset.stateLabel || "Color mode: %mode%";
          trigger.setAttribute("aria-label", state.replace("%mode%", () => choice.textContent.trim()));
        }
      }
    }
  }

  // navbar.style: dual repeats the control in the floating button's menu.
  function showControls() {
    for (const control of document.querySelectorAll("[data-color-mode-control][hidden]")) {
      // Content after the control means the browser has read all of it.
      if (document.readyState === "loading" && !control.nextSibling) continue;
      const trigger = control.querySelector('[data-bs-toggle="menu"]');
      const choices = control.querySelectorAll("[data-color-mode]");
      controls.set(control, { trigger, choices, icon: control.querySelector("[data-color-mode-icon]") });
      for (const choice of choices) {
        choice.addEventListener("click", () => {
          mode = choice.dataset.colorMode;
          applyMode();
          updateMenus();
          try {
            localStorage.setItem(storageKey, mode);
          } catch {
            // The selected mode still applies to the current page.
          }
          trigger.focus();
        });
      }
      updateMenus();
      control.hidden = false;
    }
  }

  // Show each control as the browser reads it. Waiting for the whole page
  // would add the button after the navbar is visible and move its neighbors.
  const reading = new MutationObserver(showControls);
  reading.observe(root, { childList: true, subtree: true });
  document.addEventListener("DOMContentLoaded", () => {
    reading.disconnect();
    showControls();
  }, { once: true });

  // The browser reports choices made in the site's other tabs.
  addEventListener("storage", ({ key, newValue }) => {
    if (key !== storageKey) return;
    readMode(newValue);
    applyMode();
    updateMenus();
  });
})();
