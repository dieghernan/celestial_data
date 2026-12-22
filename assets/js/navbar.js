const header = document.getElementById("site-header");
if (header) {
  new ResizeObserver(() => {
    document.documentElement.style.setProperty("--chulapa-navbar-height", `${header.offsetHeight}px`);
  }).observe(header);
}

// Browsers that tint their toolbar from theme-color, such as Chrome on
// Android, take the navbar background and follow the color mode. A
// theme-color tag written by the site wins. navbar.style: fab has no bar to
// take it from; dual takes it from its top navbar.
const navbar = header?.querySelector(".chulapa-navbar:not(.chulapa-navbar-fab)");
if (navbar && !document.querySelector('meta[name="theme-color" i]')) {
  const themeColor = document.createElement("meta");
  themeColor.name = "theme-color";
  // Painting the computed color turns any CSS color, such as oklch(), into sRGB.
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const pixel = canvas.getContext("2d", { willReadFrequently: true });
  const syncThemeColor = () => {
    pixel.clearRect(0, 0, 1, 1);
    pixel.fillStyle = getComputedStyle(navbar).backgroundColor;
    pixel.fillRect(0, 0, 1, 1);
    const [red, green, blue, alpha] = pixel.getImageData(0, 0, 1, 1).data;
    if (alpha < 255) {
      themeColor.remove();
      return;
    }
    themeColor.content = `#${[red, green, blue].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
    if (!themeColor.isConnected) document.head.append(themeColor);
  };
  syncThemeColor();
  // The navbar's styles may still be loading when the module first runs.
  window.addEventListener("load", syncThemeColor, { once: true });
  new MutationObserver(syncThemeColor).observe(document.documentElement, { attributeFilter: ["data-bs-theme"] });
  // A script that swaps the theme's stylesheets announces it with this event.
  document.addEventListener("chulapa:themechange", syncThemeColor);
}

// Close a drawer before following a link to a section of the same page, such
// as a menu item or a side table of contents entry.
// Responsive drawers, such as lg:drawer, count too, and so does the floating
// button's menu, a dialog.
for (const drawer of document.querySelectorAll('dialog.drawer, dialog[class*=":drawer"], dialog.chulapa-fab-menu')) {
  const kind = drawer.classList.contains("chulapa-fab-menu") ? "dialog" : "drawer";
  const closeButton = drawer.querySelector(`[data-bs-dismiss="${kind}"]`);
  if (!closeButton) continue;

  drawer.addEventListener("click", (event) => {
    if (!drawer.open || event.defaultPrevented || event.button !== 0 ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

    const link = event.target.closest("a[href]");
    if (!link) return;

    const destination = new URL(link.href);
    const current = window.location;
    if (!destination.hash || destination.origin !== current.origin ||
        destination.pathname !== current.pathname || destination.search !== current.search) return;

    event.preventDefault();
    drawer.addEventListener(`hidden.bs.${kind}`, () => {
      current.hash = destination.hash;
    }, { once: true });
    closeButton.click();
  });
}

// Bootstrap's nav overflow moves the trailing menu items into a "More" menu,
// shown as an ellipsis, when the expanded navbar runs out of room. It only
// measures a single row, so it runs while the menu is inline and stops inside
// the mobile drawer.
const bundle = document.querySelector("script[data-bootstrap-bundle]");
const drawer = document.getElementById("primary-menu");
const menu = drawer?.querySelector(".navbar-nav");
if (bundle && menu) {
  const { NavOverflow } = await import(bundle.src);
  // Until the overflow runs, the wrapper takes no part in the layout, so the
  // list keeps its own alignment classes.
  const wrapper = document.createElement("div");
  wrapper.className = "d-contents";
  menu.before(wrapper);
  wrapper.append(menu);

  menu.querySelector(".nav-link.active")?.closest(".nav-item")?.classList.add("nav-overflow-keep");

  // navbar-classic.html writes the label in the page's language.
  const moreLabel = drawer.dataset.moreLabel || "More";
  let toggleItem = null;
  const enable = () => {
    menu.classList.add("nav");
    toggleItem = document.createElement("li");
    toggleItem.className = "nav-item nav-overflow-item d-none";
    toggleItem.innerHTML =
      '<button class="nav-link nav-overflow-toggle" type="button" data-bs-toggle="menu" ' +
      'data-bs-placement="bottom-end" aria-expanded="false">' +
      '<svg class="nav-overflow-icon" width="16" height="16" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">' +
      '<path d="M3 9.5a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3m5 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3m5 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3"/>' +
      '</svg></button>' +
      '<div class="menu nav-overflow-menu"></div>';
    toggleItem.querySelector(".nav-overflow-toggle").setAttribute("aria-label", moreLabel);
    menu.append(toggleItem);
    wrapper.classList.remove("d-contents");
    NavOverflow.getOrCreateInstance(wrapper);
  };
  const disable = () => {
    NavOverflow.getInstance(wrapper)?.dispose();
    toggleItem?.remove();
    toggleItem = null;
    menu.classList.remove("nav");
    wrapper.classList.remove("nav-overflow", "nav-overflow-initialized");
    wrapper.classList.add("d-contents");
  };

  new ResizeObserver(() => {
    // The expanded navbar shows its drawer in place.
    const inline = getComputedStyle(drawer).position === "static";
    const instance = NavOverflow.getInstance(wrapper);
    if (inline && !instance) enable();
    else if (!inline && instance) disable();
    else instance?.update();
  }).observe(menu.closest("nav"));
  // Measure again once late content changes the room for the items: web fonts
  // and the color mode button next to the menu, which appears after the first
  // measurement.
  const update = () => NavOverflow.getInstance(wrapper)?.update();
  document.fonts.ready.then(update);
  const colorMode = document.getElementById("site-color-mode-control");
  if (colorMode) new ResizeObserver(update).observe(colorMode);
}
