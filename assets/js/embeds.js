// Lazy iframes, such as Spotify, videos and maps, stay blank while they load.
// Show Bootstrap's placeholder on them until then. The classes come from here,
// so nothing is left over without JavaScript.
const classes = ["placeholder", "placeholder-wave", "chulapa-embed-loading"];
for (const iframe of document.querySelectorAll('iframe[src][loading="lazy"]')) {
  // Until its page arrives, an iframe holds a readable about:blank.
  if (iframe.contentDocument?.URL !== "about:blank") continue;
  iframe.classList.add(...classes);
  // It also fires when the page fails to load.
  iframe.addEventListener("load", () => iframe.classList.remove(...classes), { once: true });
}
