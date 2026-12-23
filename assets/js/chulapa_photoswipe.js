const version = "5.4.4";
const cdn = `https://cdn.jsdelivr.net/npm/photoswipe@${version}/dist/`;

function loadStyles(root) {
  return new Promise((resolve, reject) => {
    const link = root.createElement("link");
    link.rel = "stylesheet";
    link.href = `${cdn}photoswipe.css`;
    const timer = setTimeout(() => {
      link.remove();
      reject(new Error("PhotoSwipe stylesheet timed out"));
    }, 15000);
    link.onload = () => {
      clearTimeout(timer);
      resolve();
    };
    link.onerror = () => {
      clearTimeout(timer);
      link.remove();
      reject(new Error("PhotoSwipe stylesheet unavailable"));
    };
    root.head.append(link);
  });
}

function measure(image, view) {
  if (image.naturalWidth && image.naturalHeight) {
    return Promise.resolve({ width: image.naturalWidth, height: image.naturalHeight });
  }

  return new Promise((resolve, reject) => {
    const probe = new view.Image();
    const timer = setTimeout(() => reject(new Error("Image dimensions timed out")), 15000);
    probe.onload = () => {
      clearTimeout(timer);
      if (!probe.naturalWidth || !probe.naturalHeight) {
        reject(new Error("Image has no dimensions"));
        return;
      }
      resolve({ width: probe.naturalWidth, height: probe.naturalHeight });
    };
    probe.onerror = () => {
      clearTimeout(timer);
      reject(new Error("Image unavailable"));
    };
    probe.src = image.currentSrc || image.src;
  });
}

// A lightweight preview has other dimensions than the image its link opens.
function opensAnotherImage(link, image) {
  return link.href !== (image.currentSrc || image.src);
}

// The module's script tag carries the viewer's labels in the page's language.
function viewerText(root) {
  const labels = root.querySelector("script[data-chulapa-photoswipe]")?.dataset ?? {};
  return {
    label: labels.viewerLabel || "Image gallery",
    image: labels.viewerImage || "Image viewer",
    openNumber: labels.viewerOpenNumber || "Open image %number%",
    options: {
      closeTitle: labels.viewerClose || "Close",
      zoomTitle: labels.viewerZoom || "Zoom",
      arrowPrevTitle: labels.viewerPrevious || "Previous",
      arrowNextTitle: labels.viewerNext || "Next",
      errorMsg: labels.viewerError || "The image cannot be loaded.",
    },
  };
}

// A gallery opens its linked images together. A linked image marked with
// data-photoswipe="image" outside a gallery opens on its own.
function photoSwipeGroups(root, text) {
  const groups = Array.from(root.querySelectorAll("[data-photoswipe-gallery]"), (gallery) => ({
    gallery,
    links: Array.from(gallery.querySelectorAll("a.chulapa-photoswipe-item")),
    label: text.label,
  }));
  const singles = Array.from(root.querySelectorAll('a[data-photoswipe="image"]'))
    .filter((link) => !link.closest("[data-photoswipe-gallery]") && link.querySelector("img"));
  singles.forEach((link, index) => {
    // Name a link whose image has no alternative text, as the galleries do.
    const named = link.getAttribute("aria-label") || link.textContent.trim() || link.querySelector("img[alt]:not([alt=''])");
    if (!named) link.setAttribute("aria-label", text.openNumber.replace("%number%", index + 1));
    groups.push({ gallery: link, links: [link], label: text.image });
  });
  return groups;
}

function initializePhotoSwipe(root = document) {
  const view = root.defaultView;
  let assets;
  let styles;
  let bootstrap;
  let busy = false;

  const loadAssets = () => {
    if (!assets) {
      styles = styles || loadStyles(root).catch((error) => {
        styles = null;
        throw error;
      });
      assets = Promise.all([import(`${cdn}photoswipe.esm.min.js`), styles])
        .then(([module]) => module.default)
        .catch((error) => {
          assets = null;
          throw error;
        });
    }
    return assets;
  };

  const loadBootstrap = () => {
    const bundle = root.querySelector("script[data-bootstrap-bundle]");
    if (!bundle) return Promise.reject(new Error("Bootstrap bundle unavailable"));
    bootstrap = bootstrap || import(bundle.src).catch((error) => {
      bootstrap = null;
      throw error;
    });
    return bootstrap;
  };

  const text = viewerText(root);
  const groups = photoSwipeGroups(root, text);

  for (const { gallery, links, label } of groups) {
    if (!links.length) continue;

    gallery.addEventListener("click", async (event) => {
      const target = event.target instanceof view.Element ? event.target.closest("a") : null;
      const index = links.indexOf(target);
      if (index < 0 || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      if (busy) return;
      busy = true;

      const carousel = gallery.dataset.photoswipeGallery === "carousel" ? gallery : null;
      const stopSlide = (slideEvent) => slideEvent.preventDefault();
      const toggle = carousel?.querySelector(".carousel-control-play-pause");
      const resumeCarousel = toggle && toggle.getAttribute("aria-label") === toggle.dataset.bsPauseLabel;
      let carouselInstance;
      if (carousel) carousel.addEventListener("slide.bs.carousel", stopSlide);

      const release = () => {
        if (carousel) carousel.removeEventListener("slide.bs.carousel", stopSlide);
        busy = false;
      };

      try {
        const image = target.querySelector("img");
        const [PhotoSwipe, dimensions, bootstrapModule] = await Promise.all([
          loadAssets(),
          measure(image, view),
          carousel ? loadBootstrap() : Promise.resolve(null),
        ]);

        if (carousel) {
          const { Carousel } = bootstrapModule;
          carouselInstance = Carousel.getOrCreateInstance(carousel);
          carouselInstance.pause();
        }

        const dataSource = links.map((link) => {
          const img = link.querySelector("img");
          return {
            src: link.href,
            msrc: img.currentSrc || img.src,
            alt: img.alt,
            element: link,
            width: img.naturalWidth || dimensions.width,
            height: img.naturalHeight || dimensions.height,
            pendingDimensions: !img.naturalWidth || !img.naturalHeight || opensAnotherImage(link, img),
          };
        });
        Object.assign(dataSource[index], dimensions, { pendingDimensions: opensAnotherImage(target, image) });

        const reduced = view.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        const description = (item) => item?.alt?.trim() ?? "";
        const viewer = new PhotoSwipe({
          ...text.options,
          dataSource,
          index,
          // Keep room below an image with a description for its caption.
          paddingFn: (viewportSize, item) => ({
            top: 0,
            bottom: description(item) ? Math.min(96, viewportSize.y * 0.2) : 0,
            left: 0,
            right: 0,
          }),
          returnFocus: false,
          showHideAnimationType: reduced ? "none" : "zoom",
          zoomAnimationDuration: reduced ? 0 : 333,
        });

        // The caption repeats the image's alternative text for sighted
        // visitors. Screen readers already read it from the image.
        viewer.on("uiRegister", () => {
          viewer.ui.registerElement({
            name: "caption",
            order: 9,
            isButton: false,
            appendTo: "root",
            onInit: (element) => {
              element.setAttribute("aria-hidden", "true");
              element.dir = "auto";
              const update = () => {
                const caption = description(viewer.currSlide?.data);
                element.textContent = caption;
                element.hidden = !caption;
              };
              viewer.on("change", update);
              update();
            },
          });
        });

        viewer.on("loadComplete", ({ content }) => {
          const item = dataSource[content.index];
          if (!item?.pendingDimensions || !content.element?.naturalWidth) return;
          const { naturalWidth: width, naturalHeight: height } = content.element;
          const changed = width !== item.width || height !== item.height;
          Object.assign(item, { width, height, pendingDimensions: false });
          if (!changed) return;
          const refresh = () => {
            if (!viewer.isDestroying) viewer.refreshSlideContent(content.index);
          };
          // Refreshing the slide would cut its opening animation short.
          if (viewer.opener.isOpen) view.requestAnimationFrame(refresh);
          else viewer.on("openingAnimationEnd", refresh);
        });

        viewer.on("destroy", () => {
          if (carousel) carousel.removeEventListener("slide.bs.carousel", stopSlide);
          // Bring the opened image's slide back into view. Bootstrap 6
          // scrolls the carousel and does not report a slide when it is
          // already on that slide or looping, so nothing waits for it.
          const slide = target.closest(".carousel-item");
          if (carouselInstance && slide && !slide.classList.contains("active")) carouselInstance.to(index);
          if (resumeCarousel) carouselInstance?.cycle();
          view.requestAnimationFrame(() => {
            target.focus({ preventScroll: true });
            busy = false;
          });
        });

        viewer.init();
        viewer.element.setAttribute("aria-modal", "true");
        viewer.element.setAttribute("aria-label", label);
      } catch (error) {
        release();
        console.warn("Unable to open PhotoSwipe; opening the original image", error);
        view.location.assign(target.href);
      }
    });
  }
}

if (typeof document !== "undefined") initializePhotoSwipe();
