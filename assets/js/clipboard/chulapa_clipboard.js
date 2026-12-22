// Copy code blocks and explicit values. For two seconds the icon turns into a
// check or a cross, a live region reports the result and, on devices that can
// hover, a Bootstrap tooltip shows it.
const bundle = document.querySelector("script[data-bootstrap-bundle]");
// The page already loads Bootstrap's bundle, so importing it reuses that module.
// The buttons do not wait for it: until it loads, or without it, copying still
// works and only the tooltip is missing.
const tooltipReady = bundle ? import(bundle.src).then((module) => module.Tooltip, () => null) : Promise.resolve(null);

// Touch screens show only the icon, as GitHub does: a tooltip there covers
// the code, and no pointer moves away to dismiss it.
const canHover = matchMedia("(hover: hover)");
const icons = ["bi-copy", "bi-check-lg", "bi-x-lg"];
const showIcon = (icon, name) => {
  icon?.classList.remove(...icons);
  icon?.classList.add(name);
};

const status = document.createElement("div");
status.className = "visually-hidden";
status.setAttribute("aria-live", "polite");
document.body.append(status);

// The script tag carries the messages in the page's language.
const text = document.querySelector("script[data-chulapa-clipboard]")?.dataset ?? {};
const messages = {
  done: { tip: text.copied || "Copied!", spoken: text.copiedSpoken || "Code copied to clipboard" },
  failed: { tip: text.failed || "Unable to copy", spoken: text.failedSpoken || "Unable to copy code" },
};

function bindCopy(button, readText, placement) {
  let tooltip = null;
  tooltipReady.then((Tooltip) => {
    if (Tooltip) tooltip = new Tooltip(button, { trigger: "manual", placement, title: "" });
  });
  const isExplicit = button.hasAttribute("data-chulapa-copy");
  const icon = button.querySelector(".bi-copy");
  let hide;
  button.addEventListener("click", async () => {
    let result = "done";
    try {
      await navigator.clipboard.writeText(readText());
    } catch {
      result = "failed";
    }
    status.textContent = isExplicit ? messages[result].tip : messages[result].spoken;
    showIcon(icon, result === "done" ? "bi-check-lg" : "bi-x-lg");
    clearTimeout(hide);
    if (tooltip && canHover.matches) {
      tooltip.setContent({ ".tooltip-inner": messages[result].tip });
      tooltip.show();
    }
    hide = setTimeout(() => {
      tooltip?.hide();
      showIcon(icon, "bi-copy");
      status.textContent = "";
    }, 2000);
  });
}

for (const pre of document.querySelectorAll("main pre")) {
  const code = pre.querySelector(":scope > code");
  if (!code || pre.querySelector(":scope > .chulapa-copy-code")) continue;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "chulapa-copy-code";
  button.setAttribute("aria-label", text.label || "Copy code to clipboard");
  const icon = document.createElement("i");
  icon.className = "bi bi-copy";
  icon.setAttribute("aria-hidden", "true");
  button.append(icon);
  pre.classList.add("chulapa-copy-pre");
  pre.prepend(button);
  // A line wider than the block scrolls inside the code, so keyboard users
  // can reach it while it overflows.
  new ResizeObserver(() => {
    if (code.scrollWidth > code.clientWidth) code.tabIndex = 0;
    else code.removeAttribute("tabindex");
  }).observe(code);

  // Rouge's line numbers sit in their own cells. Copy only the code.
  bindCopy(button, () => (code.querySelector(".rouge-code, td.code") ?? code).textContent, "left");
}

for (const button of document.querySelectorAll("main button[data-chulapa-copy]")) {
  bindCopy(button, () => button.dataset.chulapaCopy, "top");
  button.hidden = false;
}
