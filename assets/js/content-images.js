// The content's images start lazy, so they do not compete with the text and
// the header (snippets/defer-images.html and the gallery snippets). Request
// them all once the page has loaded, without waiting for the reader to scroll.
// Readers who save data keep them lazy.
const deferred = [...document.querySelectorAll("img[data-chulapa-deferred]")];
const load = (images) => {
  for (const image of images) image.loading = "eager";
};

// An image without a known ratio moves the target of in-page links when it
// loads, so it does not wait. Gallery images do: they are too many.
const holdsSpace = (image) => image.offsetHeight > 0 && getComputedStyle(image).aspectRatio !== "auto";
const waiting = deferred.filter((image) => image.matches(".chulapa-masonry-img, .chulapa-carousel-img") || holdsSpace(image));
const waits = new Set(waiting);
load(deferred.filter((image) => !waits.has(image)));
for (const image of deferred) image.removeAttribute("data-chulapa-deferred");

if (!navigator.connection?.saveData) {
  if (document.readyState === "complete") load(waiting);
  else addEventListener("load", () => load(waiting), { once: true });
}
