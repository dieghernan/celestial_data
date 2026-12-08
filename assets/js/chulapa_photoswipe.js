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

  // The gallery carries the viewer's labels in the page's language.
  const viewerText = ({ dataset }) => ({
    label: dataset.viewerLabel || "Image gallery",
    options: {
      closeTitle: dataset.viewerClose || "Close",
      zoomTitle: dataset.viewerZoom || "Zoom",
      arrowPrevTitle: dataset.viewerPrevious || "Previous",
      arrowNextTitle: dataset.viewerNext || "Next",
      errorMsg: dataset.viewerError || "The image cannot be loaded.",
    },
  });

  for (const gallery of root.querySelectorAll("[data-photoswipe-gallery]")) {
    const text = viewerText(gallery);
    const links = Array.from(gallery.querySelectorAll("a.chulapa-photoswipe-item"));
    if (!links.length) continue;

    gallery.addEventListener("click", async (event) => {
      const target = event.target instanceof view.Element ? event.target.closest("a.chulapa-photoswipe-item") : null;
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
          if (carousel.querySelector(".carousel-item-next, .carousel-item-prev")) {
            await new Promise((resolve) => carousel.addEventListener("slid.bs.carousel", resolve, { once: true }));
          }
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
            pendingDimensions: !img.naturalWidth || !img.naturalHeight,
          };
        });
        Object.assign(dataSource[index], dimensions, { pendingDimensions: false });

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
          Object.assign(item, {
            width: content.element.naturalWidth,
            height: content.element.naturalHeight,
            pendingDimensions: false,
          });
          view.requestAnimationFrame(() => {
            if (!viewer.isDestroying) viewer.refreshSlideContent(content.index);
          });
        });

        viewer.on("destroy", () => {
          if (carousel) carousel.removeEventListener("slide.bs.carousel", stopSlide);
          const restoreFocus = () => view.requestAnimationFrame(() => {
            target.focus({ preventScroll: true });
            busy = false;
          });
          const slide = target.closest(".carousel-item");

          if (carousel && carouselInstance && slide && !slide.classList.contains("active")) {
            carousel.addEventListener("slid.bs.carousel", () => {
              if (resumeCarousel) carouselInstance.cycle();
              restoreFocus();
            }, { once: true });
            carouselInstance.to(index);
          } else {
            if (resumeCarousel) carouselInstance?.cycle();
            restoreFocus();
          }
        });

        viewer.init();
        viewer.element.setAttribute("aria-modal", "true");
        viewer.element.setAttribute("aria-label", text.label);
      } catch (error) {
        release();
        console.warn("Unable to open PhotoSwipe; opening the original image", error);
        view.location.assign(target.href);
      }
    });
  }
}

if (typeof document !== "undefined") initializePhotoSwipe();
