for (const preview of document.querySelectorAll("[data-chulapa-youtube]")) {
  const link = preview.querySelector(".chulapa-youtube-activation");
  const hadFocus = document.activeElement === link;
  const button = document.createElement("button");
  button.type = "button";
  button.className = link.className;
  button.setAttribute("aria-label", preview.dataset.playLabel);
  button.append(...link.childNodes);

  button.addEventListener("click", () => {
    const player = document.createElement("iframe");
    const url = new URL(preview.dataset.chulapaYoutube);
    url.searchParams.set("autoplay", "1");
    player.src = url.href;
    player.title = preview.dataset.videoTitle;
    player.className = "d-block w-100 h-100 border-0";
    player.referrerPolicy = "strict-origin-when-cross-origin";
    player.allow = "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture; web-share";
    player.allowFullscreen = true;
    preview.replaceChildren(player);
    player.focus();
  }, { once: true });

  link.replaceWith(button);
  if (hadFocus) button.focus();
}
