// Gallery carousels take their id from their images, and include_cached can
// repeat the same HTML, so two on one page may share an id. Give each repeat
// a free id and point its own controls at it before Bootstrap reads them.
for (const carousel of document.querySelectorAll(".chulapa-carousel[id]")) {
  if (document.getElementById(carousel.id) === carousel) continue;
  const previous = `#${carousel.id}`;
  let number = 2;
  while (document.getElementById(`${carousel.id}-${number}`)) number += 1;
  carousel.id = `${carousel.id}-${number}`;
  for (const control of carousel.querySelectorAll("[data-bs-target]")) {
    if (control.getAttribute("data-bs-target") === previous) control.setAttribute("data-bs-target", `#${carousel.id}`);
  }
}

// Bootstrap creates a carousel on its first use, or on load when it plays
// automatically. Create the ones that stop at their ends now, so their
// previous and next buttons start disabled where there is nothing to show.
const bundle = document.querySelector("script[data-bootstrap-bundle]");
const carousels = document.querySelectorAll('.carousel[data-bs-ends="stop"]');
if (bundle && carousels.length > 0) {
  const { Carousel } = await import(bundle.src);
  for (const carousel of carousels) Carousel.getOrCreateInstance(carousel);
}

// Gallery carousels center the active image. Pad each end so the first and
// last images can reach the center too, as images load or the column
// changes width.
for (const carousel of document.querySelectorAll(".chulapa-carousel")) {
  const inner = carousel.querySelector(".carousel-inner");
  const items = carousel.querySelectorAll(".carousel-item");
  if (!inner || items.length === 0) continue;
  const [first, last] = [items[0], items[items.length - 1]];
  const pad = (item) => `${Math.max((inner.clientWidth - item.offsetWidth) / 2, 0)}px`;
  const ends = new ResizeObserver(() => {
    carousel.style.setProperty("--chulapa-carousel-start", pad(first));
    carousel.style.setProperty("--chulapa-carousel-end", pad(last));
  });
  for (const element of [inner, first, last]) ends.observe(element, { box: "border-box" });
}

// Related and random documents mark when some card does not fit, so the CSS
// shows their buttons only then. It updates as the column changes width.
const overflow = new ResizeObserver((records) => {
  for (const { target: inner } of records) {
    inner.closest(".chulapa-recommendations")
      .toggleAttribute("data-chulapa-overflow", inner.scrollWidth > inner.clientWidth + 1);
  }
});
for (const inner of document.querySelectorAll(".chulapa-recommendations .carousel-inner")) overflow.observe(inner);
