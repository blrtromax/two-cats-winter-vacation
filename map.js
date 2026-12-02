const groupColors = {
  "Жильё": "#1e4638",
  "Забеги": "#8d3a2c",
  "Аутлеты": "#a68448",
  "Интересности": "#3d6b8a",
  "Ярмарки": "#7a4e78",
  "Старт маршрутов": "#2f6b4f",
};

const map = L.map("trip-map", { scrollWheelZoom: false });
map.setView([48.2, 14.2], 5);

L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
}).addTo(map);

map.on("click", () => map.scrollWheelZoom.enable());

const layers = {};
const seen = new Map();

function nudge(lat, lon) {
  const key = `${lat.toFixed(4)},${lon.toFixed(4)}`;
  const n = seen.get(key) || 0;
  seen.set(key, n + 1);
  const step = 0.0016;
  return [lat + n * step, lon + n * step];
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[char]));
}

function renderLegend() {
  const list = document.getElementById("map-legend");
  for (const [name, { layer, color }] of Object.entries(layers)) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-pressed", "true");
    const swatch = document.createElement("i");
    swatch.style.background = color;
    button.append(swatch, document.createTextNode(name));
    button.addEventListener("click", () => {
      const visible = button.getAttribute("aria-pressed") === "true";
      if (visible) {
        map.removeLayer(layer);
        button.setAttribute("aria-pressed", "false");
      } else {
        map.addLayer(layer);
        button.setAttribute("aria-pressed", "true");
      }
    });
    item.append(button);
    list.append(item);
  }
}

fetch("map.kml")
  .then((response) => response.text())
  .then((text) => {
    const xml = new DOMParser().parseFromString(text, "text/xml");
    const bounds = [];

    for (const folder of xml.getElementsByTagName("Folder")) {
      const name = folder.getElementsByTagName("name")[0]?.textContent.trim();
      const color = groupColors[name] || "#1c1915";
      const layer = L.layerGroup();

      for (const mark of folder.getElementsByTagName("Placemark")) {
        const title = mark.getElementsByTagName("name")[0]?.textContent.trim() || name;
        const raw = mark.getElementsByTagName("coordinates")[0]?.textContent.trim();
        if (!raw) continue;
        const [lon, lat] = raw.split(",").map(Number);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
        const point = nudge(lat, lon);
        bounds.push(point);
        L.circleMarker(point, {
          radius: 7,
          color: "#fffdf8",
          weight: 2,
          fillColor: color,
          fillOpacity: 1,
        })
          .bindPopup(`<strong>${escapeHtml(title)}</strong><br>${escapeHtml(name)}`)
          .addTo(layer);
      }

      layer.addTo(map);
      layers[name] = { layer, color };
    }

    if (bounds.length) map.fitBounds(bounds, { padding: [28, 28] });
    renderLegend();
  });
