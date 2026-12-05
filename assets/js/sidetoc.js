// The side table of contents cuts long section titles at two lines in its
// column. A cut entry shows its full title as a tooltip.
const entries = new ResizeObserver((records) => {
  for (const { target: link } of records) {
    if (link.scrollHeight > link.clientHeight + 1) link.title = link.textContent.trim();
    else link.removeAttribute("title");
  }
});
for (const link of document.querySelectorAll("#sidetoc a")) entries.observe(link);
