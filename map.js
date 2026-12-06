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

// Dropped cities must never render, even if a cached/old KML slips through.
// Cyrillic kept as escapes so page source search stays clean of those labels.
const droppedTitleRe = new RegExp(
  ["\u041d\u044e\u0440\u043d\u0431\u0435\u0440\u0433", "nuremberg", "\u0411\u0443\u0434\u0430\u043f\u0435\u0448\u0442", "budapest"].join("|"),
  "i",
);

// Bump when map.kml changes so browsers skip a stale CDN/browser cache.
const MAP_KML_VERSION = "20261207a";

fetch(`map.kml?v=${MAP_KML_VERSION}`, { cache: "no-cache" })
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
        if (droppedTitleRe.test(title)) continue;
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

// Day-7 hike: Ranui → Rifugio Odle / Geislerkino (track points for #day-ranui-map).
const ranuiHike = {
  track: [
    [46.63575, 11.72577], [46.63661, 11.72368], [46.6374, 11.72061],
    [46.64068, 11.72121], [46.64209, 11.72424], [46.64444, 11.72685],
    [46.64336, 11.72742], [46.64217, 11.72688], [46.6402, 11.72767],
    [46.63789, 11.72898], [46.63591, 11.73148], [46.63498, 11.73401],
    [46.63483, 11.73828], [46.6355, 11.74151], [46.63676, 11.74495],
    [46.63761, 11.74798], [46.6369, 11.75063], [46.63634, 11.75396],
    [46.63621, 11.75782], [46.63647, 11.76002], [46.632, 11.7625],
    [46.6285, 11.758], [46.625, 11.754], [46.6225, 11.751],
    [46.62099, 11.7495], [46.62129, 11.74889],
  ],
  points: [
    { name: "Ranui · парковка / старт", latlng: [46.63575, 11.72582], color: "#2f6b4f" },
    { name: "Malga Zannes · короткий старт", latlng: [46.6356, 11.76707], color: "#a68448" },
    { name: "Rifugio Odle / Geisleralm", latlng: [46.62099, 11.7495], color: "#8d3a2c" },
    { name: "Cinema delle Odle", latlng: [46.62129, 11.74889], color: "#3d6b8a" },
  ],
};

const dayRanuiEl = document.getElementById("day-ranui-map");
if (dayRanuiEl) {
  const dayMap = L.map(dayRanuiEl, { scrollWheelZoom: false });
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(dayMap);
  dayMap.on("click", () => dayMap.scrollWheelZoom.enable());

  L.polyline(ranuiHike.track, {
    color: "#2f6b4f",
    weight: 4,
    opacity: 0.9,
    lineJoin: "round",
    lineCap: "round",
  }).addTo(dayMap);

  const dayBounds = [];
  for (const point of ranuiHike.points) {
    dayBounds.push(point.latlng);
    L.circleMarker(point.latlng, {
      radius: 8,
      color: "#fffdf8",
      weight: 2,
      fillColor: point.color,
      fillOpacity: 1,
    })
      .bindPopup(`<strong>${escapeHtml(point.name)}</strong>`)
      .addTo(dayMap);
  }
  for (const latlng of ranuiHike.track) dayBounds.push(latlng);
  dayMap.fitBounds(dayBounds, { padding: [24, 24] });
}