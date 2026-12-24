// Lazy iframes, such as Spotify, videos and maps, stay blank while they load.
// Show Bootstrap's placeholder on them until then. The classes come from here,
// so nothing is left over without JavaScript.
const classes = ["placeholder", "placeholder-wave", "chulapa-embed-loading"];
// Firefox and Safari send no event when a page fails to load, for example
// behind a content blocker, so a visible iframe also drops them after a while.
const timeout = 10_000;
const reveal = (iframe) => iframe.classList.remove(...classes);
const seen = new IntersectionObserver((entries) => {
  for (const { isIntersecting, target } of entries) {
    if (!isIntersecting) continue;
    seen.unobserve(target);
    setTimeout(reveal, timeout, target);
  }
});
for (const iframe of document.querySelectorAll('iframe[src][loading="lazy"]')) {
  // Until its page arrives, an iframe holds a readable about:blank.
  if (iframe.contentDocument?.URL !== "about:blank") continue;
  iframe.classList.add(...classes);
  iframe.addEventListener("load", () => reveal(iframe), { once: true });
  seen.observe(iframe);
}
