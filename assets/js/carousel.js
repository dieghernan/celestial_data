// Bootstrap creates a carousel on its first use, or on load when it plays
// automatically. Create the ones that stop at their ends now, so their
// previous and next buttons start disabled where there is nothing to show.
const bundle = document.querySelector("script[data-bootstrap-bundle]");
const carousels = document.querySelectorAll('.carousel[data-bs-ends="stop"]');
if (bundle && carousels.length > 0) {
  const { Carousel } = await import(bundle.src);
  for (const carousel of carousels) Carousel.getOrCreateInstance(carousel);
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
