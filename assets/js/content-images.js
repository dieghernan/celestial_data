// The layout defers the content's images until the page is parsed and styled
// (snippets/defer-images.html). Load them all now: without dimensions, images
// that load on scroll would move the target of in-page links.
for (const image of document.querySelectorAll("img[data-chulapa-deferred]")) {
  image.loading = "eager";
  image.removeAttribute("data-chulapa-deferred");
}
