(() => {
  const root = document.documentElement;
  const storageKey = "chulapa2-color-mode";
  // chulapa stored the visitor's choice under this key.
  const legacyStorageKey = "chulapa-theme";
  const prefersDark = matchMedia("(prefers-color-scheme: dark)");
  let mode = root.dataset.bsTheme || "light";

  // System mode still sets data-bs-theme so Bootstrap's mode rules apply.
  function applyMode() {
    const system = prefersDark.matches ? "dark" : "light";
    root.dataset.bsTheme = mode === "system" ? system : mode;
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
    if (stored === "light" || stored === "dark") mode = stored;
    if (stored === "system" || stored === "auto") mode = "system";
  } catch {
    // Keep the site's primary mode when storage is unavailable.
  }
  applyMode();

  document.addEventListener("DOMContentLoaded", () => {
    // navbar.style: dual repeats the control in the floating button's menu.
    const controls = [...document.querySelectorAll("[data-color-mode-control]")].map((control) => ({
      control,
      trigger: control.querySelector('[data-bs-toggle="menu"]'),
      icon: control.querySelector("[data-color-mode-icon]"),
      choices: control.querySelectorAll("[data-color-mode]"),
    }));

    function updateMenus() {
      for (const { trigger, icon, choices } of controls) {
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

    for (const { control, trigger, choices } of controls) {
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
      control.hidden = false;
    }

    updateMenus();
  }, { once: true });
})();
