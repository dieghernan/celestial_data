// The site search (issue #55): the navbar dialog and the search layout share
// one interface. Fuse.js and MiniSearch load the local index on first use.
// Algolia queries the site's existing index. Each engine
// adapter returns the documents and, when the engine reports them, where the
// query matched, which the results mark. Ctrl+K or Cmd+K opens the dialog.

const boxes = [...document.querySelectorAll("[data-chulapa-search]")];
const dialog = document.getElementById("chulapa-search");

const escapeHtml = (text) => text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

// Wraps the [start, end) ranges of text in <mark>, merging overlaps.
function mark(text, ranges = []) {
  const sorted = ranges.filter(([start, end]) => end > start).sort((a, b) => a[0] - b[0]);
  let html = "";
  let at = 0;
  for (const [start, end] of sorted) {
    if (end <= at) continue;
    const from = Math.max(start, at);
    html += `${escapeHtml(text.slice(at, from))}<mark>${escapeHtml(text.slice(from, end))}</mark>`;
    at = end;
  }
  return html + escapeHtml(text.slice(at));
}

// Render a slice using the original text offsets for highlights and inline tags.
function resultText(text, ranges = [], formats = [], start = 0, end = text.length) {
  const segment = (from, to) => mark(text.slice(from, to), ranges
    .filter(([left, right]) => right > from && left < to)
    .map(([left, right]) => [Math.max(left, from) - from, Math.min(right, to) - from]));
  let html = "";
  let cursor = start;
  for (const { from, to, tags } of formats) {
    if (to <= start || from >= end) continue;
    const first = Math.max(start, from);
    const last = Math.min(end, to);
    html += segment(cursor, first);
    html += tags.reduceRight((value, [open, close]) => open + value + close, segment(first, last));
    cursor = last;
  }
  return html + segment(cursor, end);
}

// A stretch of text around the first match, cut at word boundaries.
function snippet(text, ranges = [], formats = []) {
  const size = 180;
  if (text.length <= size) return resultText(text, ranges, formats);
  const first = ranges.length > 0 ? Math.min(...ranges.map(([start]) => start)) : 0;
  let start = Math.max(0, first - Math.round(size / 3));
  if (start > 0) start = text.indexOf(" ", start) + 1 || start;
  let end = Math.min(text.length, start + size);
  if (end < text.length) end = text.lastIndexOf(" ", end) > start ? text.lastIndexOf(" ", end) : end;
  return `${start > 0 ? "… " : ""}${resultText(text, ranges, formats, start, end)}${end < text.length ? " …" : ""}`;
}

// Both engines weigh the fields alike: the title first, then tags and
// categories, then the subtitle and excerpt, then the text.
const fields = [["title", 2], ["tags", 1.5], ["categories", 1.5], ["subtitle", 1.2], ["excerpt", 1.2], ["content", 1]];

// Fuse.js token search matches each word on its own, allowing typos, and
// requires every word. Rarer words weigh more. Fuse.js reports each match as
// inclusive [start, end] indices per field. Its typo-tolerant matches can
// cover stray pieces of other words, such as "als" in "also" for "stalls",
// so a mark needs three quarters of a query word that shares its first two
// letters with it, or the whole word when it has three letters or fewer.
function keepFuseRange(text, [start, end], words) {
  const fragment = fold(text.slice(start, end)).folded;
  return words.some((word) => end - start >= (word.length <= 3 ? word.length : Math.ceil(word.length * 0.75))
    && fragment.includes(word.slice(0, 2)));
}

// Fuse.js ships only as an ES module. A failed import() stays failed for the
// page, so the module is fetched with its integrity checked, then imported
// from a blob: each retry makes a new request.
async function importChecked(url, integrity) {
  const response = await fetch(url, { integrity });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const source = URL.createObjectURL(new Blob([await response.text()], { type: "text/javascript" }));
  try {
    return await import(source);
  } finally {
    URL.revokeObjectURL(source);
  }
}

async function fuseEngine(url, integrity, documents) {
  const { default: Fuse } = await importChecked(url, integrity);
  const fuse = new Fuse(documents, {
    keys: fields.map(([name, weight]) => ({ name, weight })),
    useTokenSearch: true,
    tokenMatch: "all",
    includeMatches: true,
    ignoreLocation: true,
    ignoreDiacritics: true,
    minMatchCharLength: 2,
    threshold: 0.35,
  });
  return (query) => {
    const words = fold(query).folded.split(/\s+/).filter(Boolean);
    return fuse.search(query).map(({ item, matches = [] }) => {
      const ranges = {};
      for (const { key, value, indices } of matches) {
        const kept = indices.map(([start, end]) => [start, end + 1]).filter((range) => keepFuseRange(value, range, words));
        ranges[key] = (ranges[key] ?? []).concat(kept);
      }
      return { item, ranges };
    });
  };
}

// Folds case and diacritics, so "Lavapies" finds "Lavapiés". Each folded
// character keeps the position of its original, to mark the original text.
function fold(text) {
  let folded = "";
  const at = [];
  for (let index = 0; index < text.length; index += 1) {
    for (const character of text[index].normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()) {
      folded += character;
      at.push(index);
    }
  }
  at.push(text.length);
  return { folded, at };
}

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// MiniSearch requires every word and ranks with BM25+. The word being typed
// matches as a prefix, and words of five letters or more allow a typo. It
// reports which indexed words matched, which are marked wherever they appear
// as whole words. MiniSearch is a classic script, so it loads with a script
// element that checks its integrity.
async function miniSearchEngine(url, integrity, documents) {
  if (!window.MiniSearch) {
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      Object.assign(script, { src: url, integrity, crossOrigin: "anonymous", onload: resolve, onerror: reject });
      document.head.append(script);
    });
  }
  const { MiniSearch } = window;
  const byUrl = new Map(documents.map((item) => [item.url, item]));
  const index = new MiniSearch({
    idField: "url",
    fields: fields.map(([name]) => name),
    extractField: (item, name) => [].concat(item[name] ?? "").join(" "),
    processTerm: (term) => fold(term).folded,
    searchOptions: {
      boost: Object.fromEntries(fields),
      combineWith: "AND",
      fuzzy: (term) => (term.length >= 5 ? 0.2 : false),
    },
  });
  index.addAll(documents);
  return (query) => {
    const typing = !/\s$/.test(query);
    const results = index.search(query, { prefix: (term, position, terms) => typing && position === terms.length - 1 });
    return results.map(({ id, terms }) => {
      const item = byUrl.get(id);
      const words = terms.map((term) => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(term)}(?![\\p{L}\\p{N}])`, "gu"));
      const ranges = {};
      for (const [name] of fields) {
        if (typeof item[name] !== "string" || !item[name]) continue;
        const { folded, at } = fold(item[name]);
        ranges[name] = words.flatMap((word) => [...folded.matchAll(word)]
          .map((found) => [at[found.index], at[found.index + found[0].length - 1] + 1]));
      }
      return { item, ranges };
    });
  };
}

const resultInlineTags = new Set(["code", "em", "strong"]);

function readResultHtml(html) {
  // Read HTML in an inert template. The renderer emits only the allowed tags.
  const fragment = document.createElement("template");
  fragment.innerHTML = typeof html === "string" ? html : "";
  fragment.content.querySelectorAll("script, style").forEach((node) => node.remove());
  fragment.content.querySelectorAll("br, p, li, pre, div, h2, h3, h4").forEach((node) => {
    node.after(" ");
  });
  const textNodes = document.createTreeWalker(fragment.content, NodeFilter.SHOW_TEXT);
  let text = "";
  const ranges = [];
  const formats = [];
  for (let node = textNodes.nextNode(); node; node = textNodes.nextNode()) {
    const from = text.length;
    const to = from + node.length;
    if (node.parentElement?.closest("mark")) ranges.push([from, to]);
    const tags = [];
    for (let parent = node.parentElement; parent; parent = parent.parentElement) {
      const tag = parent.localName;
      if (resultInlineTags.has(tag)) tags.unshift([`<${tag}>`, `</${tag}>`]);
      else if (tag === "span" && parent.classList.contains("chulapa")) {
        tags.unshift(['<span class="chulapa">', "</span>"]);
      }
    }
    if (tags.length > 0) formats.push({ from, to, tags });
    text += node.data;
  }
  return { text, ranges, formats };
}

function localResultTitle(item, ranges = []) {
  const { title, title_html } = item;
  const { text, formats } = readResultHtml(title_html);
  const display = text.trim();
  const start = text.length - text.trimStart().length;
  const decoder = document.createElement("textarea");
  decoder.innerHTML = title;
  if (decoder.value !== display || formats.length === 0) return resultText(title, ranges);

  // The index can contain HTML entities. Map matches to their display offsets.
  const entities = title === display ? [] : [...title.matchAll(/&(?:#[xX][\da-fA-F]+|#\d+|[a-zA-Z][a-zA-Z\d]*);/g)];
  function displayOffset(index, end) {
    if (entities.length === 0) return start + index;
    const entity = entities.find((match) => index > match.index && index < match.index + match[0].length);
    if (entity) index = entity.index + (end ? entity[0].length : 0);
    decoder.innerHTML = title.slice(0, index);
    return start + decoder.value.length;
  }
  const visibleRanges = ranges.map(([left, right]) => [displayOffset(left, false), displayOffset(right, true)]);
  return resultText(text, visibleRanges, formats, start, start + display.length);
}

function algoliaUrl(value, root) {
  if (typeof value !== "string" || !value.trim()) return "";
  const path = value.trim();
  try {
    const alreadyBased = root.pathname !== "/" && path.startsWith(root.pathname);
    const reference = alreadyBased || /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(path)
      ? path
      : path.replace(/^\.?\/+/, "");
    const url = new URL(reference, root);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
}

async function searchAlgolia(box, query, limit) {
  const { app: algoliaApp, index: algoliaIndex, searchKey: algoliaKey, siteRoot } = box.dataset;
  if (!algoliaApp || !/^[a-z\d]+$/i.test(algoliaApp)) throw new Error("Invalid Algolia application ID");
  const response = await fetch(`https://${algoliaApp}-dsn.algolia.net/1/indexes/${encodeURIComponent(algoliaIndex)}/query`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Algolia-Application-Id": algoliaApp,
      "X-Algolia-API-Key": algoliaKey,
    },
    body: JSON.stringify({
      query,
      hitsPerPage: limit,
      analytics: false,
      clickAnalytics: false,
      highlightPreTag: "<mark>",
      highlightPostTag: "</mark>",
    }),
  });
  if (!response.ok) throw new Error(`Algolia search: ${response.status}`);
  const { hits, nbHits } = await response.json();
  const root = new URL(siteRoot, window.location.href);
  const results = hits.flatMap((hit) => {
    const url = algoliaUrl(hit.url, root);
    if (!url) return [];
    const image = hit.social_image || hit.og_image || hit.header_image || hit.header_img;
    // image_small is an optional lighter copy of that image.
    const item = { url, img: algoliaUrl((image && hit.image_small) || image, root) };
    const ranges = {};
    const formats = {};
    const highlights = hit._highlightResult;
    const htmlHighlight = highlights?.html;
    const contentHighlight = highlights?.content;
    // The index can make content searchable while keeping html for display.
    const useContentHighlight = contentHighlight?.value && contentHighlight.matchLevel !== "none"
      && (!htmlHighlight?.value || htmlHighlight.matchLevel === "none");
    for (const field of ["title", "subtitle", "excerpt", "content"]) {
      const source = field === "content" && hit.html && !useContentHighlight ? "html"
        : field === "excerpt" && !hit.excerpt ? (hit.excerpt_text ? "excerpt_text" : "excerpt_html")
        : field;
      const highlighted = highlights?.[source]?.value ?? hit[source];
      ({ text: item[field], ranges: ranges[field], formats: formats[field] } = readResultHtml(highlighted));
    }
    if (!item.title.trim()) item.title = url;
    return [{ item, ranges, formats }];
  });
  return { results, total: nbHits };
}

const suggestionLimit = 4;

// Reuse the initial Algolia results when reopening the dialog or clearing a query.
const suggestions = new Map();
function algoliaSuggestions(box) {
  const { app, index, searchKey, siteRoot } = box.dataset;
  const key = JSON.stringify([app, index, searchKey, siteRoot]);
  if (!suggestions.has(key)) {
    suggestions.set(key, searchAlgolia(box, "", suggestionLimit).catch((error) => {
      suggestions.delete(key);
      throw error;
    }));
  }
  return suggestions.get(key);
}

// Local suggestions only need the JSON. Load the search engine when the user types.
const searchDocuments = new Map();
function loadDocuments(index) {
  if (!searchDocuments.has(index)) {
    const loading = fetch(index).then((response) => {
      if (!response.ok) throw new Error(`Search index: ${response.status}`);
      return response.json();
    }).catch((error) => {
      searchDocuments.delete(index);
      throw error;
    });
    searchDocuments.set(index, loading);
  }
  return searchDocuments.get(index);
}

const engines = new Map();
function loadEngine(box) {
  const { chulapaSearch: provider, index, engine, integrity } = box.dataset;
  const key = JSON.stringify([provider, index]);
  if (engines.has(key)) return engines.get(key);

  const loading = (async () => {
    const documents = await loadDocuments(index);
    return provider === "minisearch"
      ? miniSearchEngine(engine, integrity, documents)
      : fuseEngine(engine, integrity, documents);
  })().catch((error) => {
    engines.delete(key);
    throw error;
  });
  engines.set(key, loading);
  return loading;
}

// search/local.html writes the status messages in the page's language.
const statusDefaults = {
  statusSuggested: "Suggested results",
  statusNone: "No results for “%query%”",
  statusOne: "1 result",
  statusOther: "%count% results",
  statusUnavailable: "Search is not available right now.",
};
const message = (box, key) => box.dataset[key] || statusDefaults[key];
// Numbers follow the page language; a lang the browser rejects uses its default.
const formatCount = (count) => {
  try {
    return count.toLocaleString(document.documentElement.lang || undefined);
  } catch {
    return count.toLocaleString();
  }
};

const resultLimit = (box) => box.dataset.mode === "page" ? 50 : 8;

function render(box, query, results, total = results.length) {
  const list = box.querySelector(".chulapa-search-results");
  const status = box.querySelector("[role=status]");
  const all = box.querySelector(".chulapa-search-all");
  // The dialog and inline boxes show the first results; the search page shows them all.
  const limit = resultLimit(box);
  list.replaceChildren(...results.slice(0, limit).map(({ item, ranges, formats = {} }) => {
    const entry = document.createElement("li");
    // The text where the query matched, or the subtitle or excerpt.
    const field = ["content", "subtitle", "excerpt"].find((name) => ranges[name]?.length && item[name])
      ?? ["subtitle", "excerpt", "content"].find((name) => item[name]);
    const text = field ? snippet(item[field], ranges[field], formats[field]) : "";
    const heading = item.title_html
      ? localResultTitle(item, ranges.title)
      : resultText(item.title, ranges.title, formats.title);
    const title = `<a class="chulapa-search-title fw-bold" href="${escapeHtml(item.url)}">${heading}</a>`;
    if (box.dataset.mode !== "page") {
      entry.innerHTML = title + (text ? `<p class="small fg-2 mb-0 mt-1">${text}</p>` : "");
      return entry;
    }
    const excerpt = text ? `<p class="flex-grow-1 small border-start ps-3 mb-0">${text}</p>` : "";
    const image = item.img
      ? `<img class="chulapa-search-img" src="${escapeHtml(item.img)}" alt="" width="120" height="80" loading="lazy" decoding="async">`
      : "";
    const details = excerpt || image ? `<div class="d-flex gap-5 md:gap-6 align-items-start mt-5">${excerpt}${image}</div>` : "";
    entry.innerHTML = `<article><h2 class="fs-lg mb-2">${title}</h2>${details}</article>`;
    return entry;
  }));
  if (!query) status.textContent = results.length ? message(box, "statusSuggested") : "";
  else if (results.length === 0) status.textContent = message(box, "statusNone").replace("%query%", () => query);
  else if (total === 1) status.textContent = message(box, "statusOne");
  else status.textContent = message(box, "statusOther").replace("%count%", formatCount(total));
  if (all) {
    const link = all.querySelector("a");
    const target = new URL(link.href);
    target.search = new URLSearchParams({ q: query }).toString();
    link.href = target.href;
    all.hidden = !query || total <= limit;
  }
}

for (const box of boxes) {
  const input = box.querySelector("input[type=search]");
  const status = box.querySelector("[role=status]");
  const isAlgolia = box.dataset.chulapaSearch === "algolia";
  let timer = 0;
  let latestRun = 0;
  const run = async () => {
    const runId = ++latestRun;
    const typed = input.value;
    const query = typed.trim();
    const isCurrent = () => runId === latestRun && typed === input.value;
    if (box.dataset.mode === "page") {
      const address = new URL(window.location.href);
      if (query) address.searchParams.set("q", query);
      else address.searchParams.delete("q");
      window.history.replaceState(null, "", address);
    }
    // A single letter would match most of the site.
    if (query.length === 1) {
      render(box, "", []);
      return;
    }
    try {
      if (!query) {
        const results = isAlgolia ? (await algoliaSuggestions(box)).results
          : (await loadDocuments(box.dataset.index)).slice(0, suggestionLimit).map((item) => ({ item, ranges: {} }));
        if (isCurrent()) render(box, "", results);
      } else if (isAlgolia) {
        const { results, total } = await searchAlgolia(box, query, resultLimit(box));
        if (isCurrent()) render(box, query, results, total);
      } else {
        const search = await loadEngine(box);
        // A trailing space ends the last word for local search.
        if (isCurrent()) render(box, query, search(typed));
      }
    } catch (error) {
      if (isCurrent()) {
        if (!query) render(box, "", []);
        else status.textContent = message(box, "statusUnavailable");
      }
      console.error(error);
    }
  };
  input.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(run, 150);
  });
  // The page shows its results as you type; Enter in the dialog or an inline box opens the search page.
  if (box.dataset.mode === "page") {
    box.querySelector("form").addEventListener("submit", (event) => {
      event.preventDefault();
      run();
    });
    const query = new URLSearchParams(window.location.search).get("q");
    if (query) input.value = query;
    run();
  } else if (box.dataset.mode === "dialog") {
    box.closest("dialog")?.addEventListener("show.bs.dialog", () => {
      if (!input.value.trim()) run();
    });
  } else {
    run();
  }
}

// Ctrl+K or Cmd+K opens the dialog, or focuses the search page's box.
const bundle = document.querySelector("script[data-bootstrap-bundle]");
document.addEventListener("keydown", async (event) => {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== "k") return;
  event.preventDefault();
  if (dialog && bundle) {
    const { Dialog } = await import(bundle.src);
    if (!dialog.open) Dialog.getOrCreateInstance(dialog).show(document.querySelector(".chulapa-search-toggle"));
  } else {
    document.querySelector("[data-chulapa-search] input[type=search]")?.focus();
  }
});
