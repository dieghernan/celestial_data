const thread = document.getElementById("disqus_thread");

if (thread && /^[a-z0-9-]+$/.test(thread.dataset.shortname)) {
  const { shortname, pageUrl, pageId } = thread.dataset;
  const canvas = Object.assign(document.createElement("canvas"), { width: 1, height: 1 });
  const context = canvas.getContext("2d");
  const linkProbe = Object.assign(document.createElement("a"), { href: "#", hidden: true });

  // The Disqus client parses RGB but rejects CSS color functions such as oklch().
  function toRgb(color) {
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
    return `rgba(${red}, ${green}, ${blue}, ${alpha / 255})`;
  }

  function updateColors() {
    thread.removeAttribute("data-disqus-colors");
    thread.append(linkProbe);
    const linkColor = getComputedStyle(linkProbe).color;
    const backgroundColor = getComputedStyle(document.body).backgroundColor;
    linkProbe.remove();
    thread.style.setProperty("--chulapa-disqus-link", toRgb(linkColor));
    thread.style.setProperty("--chulapa-disqus-background", toRgb(backgroundColor));
    thread.setAttribute("data-disqus-colors", "");
  }

  updateColors();
  new MutationObserver(updateColors).observe(document.documentElement, { attributeFilter: ["data-bs-theme"] });

  window.disqus_config = function () {
    this.page.url = pageUrl;
    if (pageId) this.page.identifier = pageId;
  };

  const client = document.createElement("script");
  client.src = `https://${shortname}.disqus.com/embed.js`;
  client.async = true;
  document.head.append(client);
}
