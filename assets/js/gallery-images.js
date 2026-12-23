// The carousel images after the first, and the masonry images after the sixth,
// start lazy so they do not delay what the reader sees first. Request them all
// once the page has loaded, without waiting for scroll. Readers who save data
// keep them lazy.
const images = document.querySelectorAll(':is(.chulapa-carousel-img, .chulapa-masonry-img)[loading="lazy"]');
const load = () => {
  for (const image of images) image.loading = "eager";
};
if (!navigator.connection?.saveData) {
  if (document.readyState === "complete") load();
  else addEventListener("load", load, { once: true });
}
