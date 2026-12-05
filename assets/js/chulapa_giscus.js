const comments = document.getElementById("chulapa-comments");
const root = document.documentElement;
const giscusOrigin = "https://giscus.app";
const getFrame = () => comments.querySelector("iframe.giscus-frame");
let readyFrame;

function syncTheme(frame = getFrame()) {
  if (!frame) return;
  const mode = root.dataset.bsTheme === "dark" ? "dark" : "light";
  const theme = new URL(`../css/giscus-theme-${mode}.css`, import.meta.url).href;
  frame.contentWindow?.postMessage({ giscus: { setConfig: { theme } } }, giscusOrigin);
}

comments.addEventListener("load", (event) => {
  if (event.target === getFrame()) syncTheme(event.target);
}, true);

// The first height message also covers a widget that hydrates after iframe load.
window.addEventListener("message", (event) => {
  if (event.origin !== giscusOrigin || !event.data?.giscus?.resizeHeight) return;
  const frame = getFrame();
  if (event.source !== frame?.contentWindow || frame === readyFrame) return;
  readyFrame = frame;
  syncTheme(frame);
});

new MutationObserver(() => syncTheme()).observe(root, { attributeFilter: ["data-bs-theme"] });
syncTheme();
