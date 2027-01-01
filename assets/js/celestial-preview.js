(() => {
  "use strict";

  const container = document.getElementById("mapid");
  if (!container) return;

  // The preview page offers a dataset selector and a download link.
  // Dataset pages show a single dataset named by data-dataset.
  const select = document.getElementById("geojson_file");
  const status = document.getElementById("preview-status");
  const error = document.getElementById("preview-error");
  const errorText = document.getElementById("preview-error-text");
  const download = document.getElementById("preview-download");
  const reset = document.getElementById("preview-reset");

  const selectedId = () => (select ? select.value : container.dataset.dataset);
  const selectedLabel = () => (select ? select.selectedOptions[0].textContent : container.dataset.label);
  const selectedUrl = () => `${container.dataset.url}${selectedId()}.min.geojson`;

  if (select) select.disabled = false;

  if (!window.L) {
    container.hidden = true;
    reset.disabled = true;
    status.textContent = select
      ? "The interactive map could not be initialized. Download the selected GeoJSON instead."
      : "The interactive map could not be initialized. Download the GeoJSON instead.";
    if (select) {
      select.addEventListener("change", () => {
        download.href = selectedUrl();
      });
    }
    return;
  }

  let map;
  let activeLayer;
  let controller;
  let requestNumber = 0;
  const resetView = () => map.fitBounds([[-85, -180], [85, 180]], { animate: false });

  function initMap() {
    map = L.map(container, {
      minZoom: 0,
      maxZoom: 18,
      preferCanvas: true,
      maxBounds: [[-90, -180], [90, 180]],
    });
    resetView();
    reset.addEventListener("click", resetView);
    reset.disabled = false;

    if (L.tileLayer.provider) {
      const background = L.tileLayer.provider("CartoDB.DarkMatterNoLabels", {
        apikey: "cb1_5619_1_b2e6946e6183e8692f337d2e",
        noWrap: true,
        // Without bounds, Leaflet requests tiles beyond the world's edges.
        bounds: [[-90, -180], [90, 180]],
      }).addTo(map);
      L.control.layers({}, { "Geographic background": background }).addTo(map);
    }
  }

  async function loadSelected() {
    const request = ++requestNumber;
    if (controller) controller.abort();
    controller = new AbortController();
    const label = selectedLabel();
    const url = selectedUrl();
    if (download) download.href = url;
    error.hidden = true;
    container.setAttribute("aria-busy", "true");
    status.textContent = `Loading ${label}…`;

    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (request !== requestNumber) return;
      if (data.type !== "FeatureCollection" || !Array.isArray(data.features)) {
        throw new Error("Invalid GeoJSON feature collection");
      }
      const layer = L.geoJSON(data, {
        pointToLayer: (_feature, position) => L.circleMarker(position, {
          radius: 3,
          color: "#8ecfff",
          weight: 1,
          fillOpacity: 0.8,
        }),
        style: { color: "#8ecfff", weight: 1.5, fillOpacity: 0.2 },
      });
      layer.addTo(map);
      if (activeLayer) map.removeLayer(activeLayer);
      activeLayer = layer;
      const count = data.features.length;
      status.textContent = `${label} loaded: ${count.toLocaleString()} ${count === 1 ? "feature" : "features"}.`;
    } catch (failure) {
      if (request !== requestNumber || failure.name === "AbortError") return;
      status.textContent = "Dataset loading failed.";
      const fallback = select ? "Retry or download the selected GeoJSON." : "Retry or download the GeoJSON.";
      errorText.textContent = `Could not load ${label}. ${activeLayer ? "The previous dataset remains visible. " : ""}${fallback}`;
      error.hidden = false;
    } finally {
      if (request === requestNumber) container.setAttribute("aria-busy", "false");
    }
  }

  function start() {
    initMap();
    if (select) select.addEventListener("change", loadSelected);
    document.getElementById("preview-retry").addEventListener("click", loadSelected);
    loadSelected();
  }

  // On dataset pages, wait until the map is near the viewport so readers who
  // only want the downloads do not fetch tiles and GeoJSON.
  if (!select && window.IntersectionObserver) {
    status.textContent = "The preview loads when the map scrolls into view.";
    const observer = new window.IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      start();
    }, { rootMargin: "200px" });
    observer.observe(container);
  } else {
    start();
  }
})();
