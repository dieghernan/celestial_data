const html = document.documentElement;
const blocks = document.querySelectorAll(
  "main pre.mermaid, main .language-mermaid pre, main pre:has(> code.language-mermaid)",
);

if (blocks.length) {
  try {
    const { default: mermaid } = await import(
      "https://cdn.jsdelivr.net/npm/mermaid@12.4.1/dist/mermaid.esm.min.mjs"
    );
    await document.fonts.ready;

    function updateScrollFocus(diagram) {
      if (diagram.scrollWidth > diagram.clientWidth) diagram.tabIndex = 0;
      else diagram.removeAttribute("tabindex");
    }

    const resizeObserver = new ResizeObserver((entries) => {
      for (const { target } of entries) updateScrollFocus(target);
    });

    const diagrams = Array.from(blocks, (pre) => {
      const code = pre.querySelector("code") ?? pre;
      const source = (code.querySelector(".rouge-code, td.code") ?? code).textContent;
      const fallback = pre.closest(".language-mermaid.highlighter-rouge") ?? pre;
      const diagram = document.createElement("div");
      diagram.className = "chulapa-mermaid my-3 overflow-x-auto";
      return { diagram, fallback, source };
    });

    let renderedMode;
    let rendering = false;
    let nextId = 0;
    const currentMode = () => html.dataset.bsTheme === "dark" ? "dark" : "light";

    async function refresh() {
      if (rendering) return;
      rendering = true;
      // Mermaid shares configuration. Finish one pass before changing its palette.
      while (renderedMode !== currentMode()) {
        renderedMode = currentMode();
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          suppressErrorRendering: true,
          theme: renderedMode === "dark" ? "dark" : "default",
          look: "classic",
        });

        for (const { diagram, fallback, source } of diagrams) {
          try {
            const { svg } = await mermaid.render(`chulapa-mermaid-${++nextId}`, source);
            diagram.innerHTML = svg;
            const graphic = diagram.querySelector("svg");
            if (graphic.viewBox.baseVal.width > 0) {
              graphic.style.maxWidth = "none";
              graphic.setAttribute("width", graphic.viewBox.baseVal.width);
            }
            if (fallback.isConnected) {
              fallback.replaceWith(diagram);
              resizeObserver.observe(diagram);
            }
            updateScrollFocus(diagram);
          } catch (error) {
            if (diagram.isConnected) {
              resizeObserver.unobserve(diagram);
              diagram.replaceWith(fallback);
            }
            console.warn("Unable to render Mermaid diagram", error);
          }
        }
      }
      rendering = false;
    }

    const observer = new MutationObserver(refresh);
    observer.observe(html, { attributeFilter: ["data-bs-theme"] });
    await refresh();
  } catch (error) {
    console.warn("Unable to load Mermaid", error);
  }
}
