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

    // Mermaid derives its palette from hex colors, so the skin's tokens are
    // resolved in the current mode and painted to read them as sRGB.
    const pixel = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
    const probe = document.createElement("span");
    probe.hidden = true;
    function token(name) {
      probe.style.color = `var(${name})`;
      pixel.clearRect(0, 0, 1, 1);
      pixel.fillStyle = getComputedStyle(probe).color;
      pixel.fillRect(0, 0, 1, 1);
      const [red, green, blue] = pixel.getImageData(0, 0, 1, 1).data;
      return `#${[red, green, blue].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
    }
    function luminance(hex) {
      const [red, green, blue] = [1, 3, 5].map((index) => {
        const channel = parseInt(hex.slice(index, index + 2), 16) / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    }
    function contrast(first, second) {
      const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
      return (light + 0.05) / (dark + 0.05);
    }
    // The first token that reaches the ratio on every surface, else the last,
    // so a skin keeps its primary where it is legible.
    function legible(names, surfaces, minimum) {
      const colors = names.map(token);
      return colors.find((color) => surfaces.every((surface) => contrast(color, surface) >= minimum)) ?? colors.at(-1);
    }
    // Nodes take the page surface with a primary border; notes, clusters and
    // labels take a muted surface.
    function palette(mode) {
      const container = blocks[0].closest("main") ?? document.body;
      container.append(probe);
      const background = token("--bs-bg-body");
      const muted = token("--bs-bg-1");
      const text = token("--bs-fg-body");
      const border = legible(["--bs-primary-base", "--bs-primary-fg", "--bs-primary-fg-emphasis"], [background, muted], 3);
      const mutedBorder = legible(["--bs-border-color", "--bs-fg-3", "--bs-fg-2", "--bs-fg-body"], [background, muted], 3);
      const colors = {
        darkMode: mode === "dark",
        fontFamily: getComputedStyle(container).fontFamily,
        background,
        textColor: text,
        lineColor: text,
        primaryColor: background,
        primaryTextColor: text,
        primaryBorderColor: border,
        secondaryColor: muted,
        tertiaryColor: background,
        tertiaryTextColor: text,
        tertiaryBorderColor: mutedBorder,
        edgeLabelBackground: background,
        clusterBkg: muted,
        clusterBorder: mutedBorder,
        noteBkgColor: muted,
        noteTextColor: text,
        noteBorderColor: mutedBorder,
        actorBkg: background,
        actorBorder: border,
        actorTextColor: text,
        actorLineColor: text,
        signalColor: text,
        signalTextColor: text,
        labelBoxBkgColor: muted,
        labelBoxBorderColor: mutedBorder,
        labelTextColor: text,
        loopTextColor: text,
      };
      probe.remove();
      return colors;
    }

    let renderedPalette;
    let rendering = false;
    let nextId = 0;
    const currentMode = () => html.dataset.bsTheme === "dark" ? "dark" : "light";

    async function refresh() {
      if (rendering) return;
      rendering = true;

      try {
        // Mermaid shares configuration. Finish one pass before changing its palette.
        while (true) {
          const colors = palette(currentMode());
          const signature = JSON.stringify(colors);

          if (renderedPalette === signature) break;
          renderedPalette = signature;

          mermaid.initialize({
            startOnLoad: false,
            securityLevel: "strict",
            suppressErrorRendering: true,
            theme: "base",
            themeVariables: colors,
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
      } finally {
        rendering = false;
      }
    }

    const observer = new MutationObserver(refresh);
    observer.observe(html, { attributeFilter: ["data-bs-theme"] });

    document.addEventListener("chulapa:themechange", refresh);

    await refresh();
  } catch (error) {
    console.warn("Unable to load Mermaid", error);
  }
}
