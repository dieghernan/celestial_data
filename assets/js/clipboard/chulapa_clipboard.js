// Copy code blocks and explicit values. A Bootstrap tooltip and live region report
// the result for two seconds.
const bundle = document.querySelector("script[data-bootstrap-bundle]");
// The page already loads Bootstrap's bundle, so importing it reuses that module.
// Without it, copying still works and only the tooltip is missing.
const { Tooltip } = bundle ? await import(bundle.src).catch(() => ({})) : {};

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
  const tooltip = Tooltip ? new Tooltip(button, { trigger: "manual", placement, title: "" }) : null;
  const isExplicit = button.hasAttribute("data-chulapa-copy");
  const icon = isExplicit ? button.querySelector(".bi-copy") : null;
  let hide;
  button.addEventListener("click", async () => {
    let result = "done";
    try {
      await navigator.clipboard.writeText(readText());
    } catch {
      result = "failed";
    }
    status.textContent = isExplicit ? messages[result].tip : messages[result].spoken;
    if (result === "done") icon?.classList.replace("bi-copy", "bi-check-lg");
    else icon?.classList.replace("bi-check-lg", "bi-copy");
    clearTimeout(hide);
    if (tooltip) {
      tooltip.setContent({ ".tooltip-inner": messages[result].tip });
      tooltip.show();
    }
    hide = setTimeout(() => {
      tooltip?.hide();
      icon?.classList.replace("bi-check-lg", "bi-copy");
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
