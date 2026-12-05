// chulapa's helpful 404 page, after Ben Balter's
// https://ben.balter.com/2022/06/30/helpful-404s-for-jekyll-and-github-pages/
// On a page with #four-oh-four-suggestion, links the sitemap address closest
// to the requested one, or the home page when there is no sitemap.
(() => {
  const suggestion = document.getElementById("four-oh-four-suggestion");
  if (!suggestion) return;
  const home = new URL("https://dieghernan.github.io/celestial_data/");

  // Edit distance between two strings, one row at a time.
  const distance = (a, b) => {
    let previous = Array.from({ length: a.length + 1 }, (_, index) => index);
    for (let i = 1; i <= b.length; i++) {
      const current = [i];
      for (let j = 1; j <= a.length; j++) {
        current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[j - 1] === b[i - 1] ? 0 : 1));
      }
      previous = current;
    }
    return previous[a.length];
  };

  const parse = (text) => {
    try { return new URL(text); } catch { return null; }
  };

  const show = (url) => {
    const link = document.createElement("a");
    link.className = "alert-link";
    link.href = url.href;
    link.textContent = url.pathname.slice(home.pathname.length - 1) || "/";
    suggestion.replaceChildren(link);
  };

  fetch("https://dieghernan.github.io/celestial_data/sitemap.xml")
    .then((response) => (response.ok ? response.text() : ""))
    .then((text) => {
      const sitemap = new DOMParser().parseFromString(text, "application/xml");
      const urls = [...sitemap.querySelectorAll("url > loc")]
        .map((loc) => parse(loc.textContent.trim()))
        .filter((url) => url && url.origin === home.origin && url.pathname.startsWith(home.pathname));
      let best = home;
      let bestDistance = Infinity;
      for (const url of urls) {
        const candidate = distance(location.pathname, url.pathname);
        if (candidate < bestDistance) [best, bestDistance] = [url, candidate];
      }
      show(best);
    })
    .catch(() => show(home));
})();
