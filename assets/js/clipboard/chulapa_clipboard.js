// chulapa's copy button on code blocks: a button at the top end of every
// <pre> whose first child is <code>, inside the page's main content. After a
// copy, a Bootstrap tooltip shows the result for two seconds and a live
// region announces it.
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

  const tooltip = Tooltip ? new Tooltip(button, { trigger: "manual", placement: "left", title: "" }) : null;
  let hide;
  button.addEventListener("click", async () => {
    // Rouge's line numbers sit in their own cells; copy only the code.
    const source = code.querySelector(".rouge-code, td.code") ?? code;
    let result = "done";
    try {
      await navigator.clipboard.writeText(source.textContent);
    } catch {
      result = "failed";
    }
    status.textContent = messages[result].spoken;
    clearTimeout(hide);
    if (tooltip) {
      tooltip.setContent({ ".tooltip-inner": messages[result].tip });
      tooltip.show();
    }
    hide = setTimeout(() => {
      tooltip?.hide();
      status.textContent = "";
    }, 2000);
  });
}
