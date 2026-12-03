(function () {
  const PROGRESS_VERSION = "20261203d";
  const HERE_COLOR = "#8d3a2c";
  const PATH_COLOR = "#1e4638";
  const PAST_COLOR = "#a68448";

  const map = L.map("progress-map", { scrollWheelZoom: false });
  map.setView([52.1, 22.4], 7);

  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);

  map.on("click", () => map.scrollWheelZoom.enable());

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[char]));
  }

  function formatRuTime(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    return new Intl.DateTimeFormat("ru-RU", {
      timeZone: "Europe/Warsaw",
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  }

  function formatTableTime(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    return new Intl.DateTimeFormat("ru-RU", {
      timeZone: "Europe/Warsaw",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  }

  function formatKm(km) {
    const n = Number(km) || 0;
    return new Intl.NumberFormat("ru-RU", {
      maximumFractionDigits: n >= 100 ? 0 : 1,
    }).format(n);
  }

  function setStats(data) {
    const kmEl = document.getElementById("progress-km");
    const updatedEl = document.getElementById("progress-updated");
    if (kmEl) {
      kmEl.textContent = `${formatKm(data.kmTravelled)} км`;
    }
    if (updatedEl) {
      const stamp = data.updatedAt || data.checkpoints?.at?.(-1)?.time;
      updatedEl.textContent = stamp ? formatRuTime(stamp) : "—";
    }
  }

  function setSectionNote(data) {
    const noteEl = document.getElementById("progress-section-note");
    if (!noteEl) return;
    const note = typeof data.sectionNote === "string" ? data.sectionNote.trim() : "";
    if (note) noteEl.textContent = note;
  }

  function segmentDistanceKm(segments, index) {
    if (index < 1) return null;
    const match = segments.find(
      (segment) => segment.from === index - 1 && segment.to === index,
    );
    if (!match || !Number.isFinite(Number(match.distanceKm))) return null;
    return Number(match.distanceKm);
  }

  function renderCheckpointTable(checkpoints, segments, totalKm) {
    const body = document.getElementById("progress-checkpoints-body");
    if (!body) return;

    if (!checkpoints.length) {
      body.innerHTML = `<tr><td colspan="6">Пока нет чекпоинтов</td></tr>`;
      return;
    }

    const rows = checkpoints.map((point, index) => {
      const km = segmentDistanceKm(segments, index);
      const segmentLabel =
        index === 0
          ? "—"
          : `${checkpoints[index - 1].name || "?"} → ${point.name || "?"}`;
      const kmLabel = index === 0 ? "—" : km == null ? "—" : formatKm(km);

      return (
        `<tr>` +
        `<td data-label="№">${index + 1}</td>` +
        `<td data-label="Время">${escapeHtml(formatTableTime(point.time))}</td>` +
        `<td data-label="Точка">${escapeHtml(point.name || "—")}</td>` +
        `<td data-label="Заметка">${escapeHtml(point.note || "—")}</td>` +
        `<td data-label="Отрезок">${escapeHtml(segmentLabel)}</td>` +
        `<td data-label="км">${escapeHtml(kmLabel)}</td>` +
        `</tr>`
      );
    });

    rows.push(
      `<tr class="progress-total">` +
        `<td data-label="№"></td>` +
        `<td data-label="Время"></td>` +
        `<td data-label="Точка"><strong>Итого</strong></td>` +
        `<td data-label="Заметка"></td>` +
        `<td data-label="Отрезок"></td>` +
        `<td data-label="км"><strong>${escapeHtml(formatKm(totalKm))} км</strong></td>` +
      `</tr>`,
    );

    body.innerHTML = rows.join("");
  }

  function toLatLngs(coordinates) {
    return coordinates.map(([lon, lat]) => [lat, lon]);
  }

  fetch(`progress.json?v=${PROGRESS_VERSION}`, { cache: "no-cache" })
    .then((response) => {
      if (!response.ok) throw new Error(`progress.json HTTP ${response.status}`);
      return response.json();
    })
    .then((data) => {
      const checkpoints = Array.isArray(data.checkpoints) ? data.checkpoints : [];
      const segments = Array.isArray(data.segments) ? data.segments : [];
      const bounds = [];

      setSectionNote(data);
      setStats(data);
      renderCheckpointTable(checkpoints, segments, data.kmTravelled);

      for (const segment of segments) {
        const coords = segment.coordinates;
        if (!Array.isArray(coords) || coords.length < 2) continue;
        const latlngs = toLatLngs(coords);
        L.polyline(latlngs, {
          color: PATH_COLOR,
          weight: 4,
          opacity: 0.9,
          lineJoin: "round",
          lineCap: "round",
        }).addTo(map);
        for (const point of latlngs) bounds.push(point);
      }

      checkpoints.forEach((point, index) => {
        if (!Number.isFinite(point.lat) || !Number.isFinite(point.lon)) return;
        const isLatest = index === checkpoints.length - 1;
        const latlng = [point.lat, point.lon];
        bounds.push(latlng);

        const marker = L.circleMarker(latlng, {
          radius: isLatest ? 10 : 7,
          color: "#fffdf8",
          weight: 2,
          fillColor: isLatest ? HERE_COLOR : PAST_COLOR,
          fillOpacity: 1,
        });

        const hereBadge = isLatest
          ? `<p class="progress-here">Мы здесь</p>`
          : "";
        marker.bindPopup(
          `${hereBadge}<strong>${escapeHtml(point.name)}</strong><br>` +
            `<span class="progress-time">${escapeHtml(formatRuTime(point.time))}</span>` +
            (point.note ? `<br>${escapeHtml(point.note)}` : ""),
        );
        marker.addTo(map);

        if (isLatest) {
          marker.bindTooltip("Мы здесь", {
            permanent: true,
            direction: "top",
            offset: [0, -10],
            className: "progress-here-tip",
          });
          marker.openPopup();
        }
      });

      if (bounds.length) {
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 10 });
      }
    })
    .catch((err) => {
      console.error(err);
      const kmEl = document.getElementById("progress-km");
      const updatedEl = document.getElementById("progress-updated");
      const body = document.getElementById("progress-checkpoints-body");
      if (kmEl) kmEl.textContent = "—";
      if (updatedEl) updatedEl.textContent = "не удалось загрузить";
      if (body) {
        body.innerHTML = `<tr><td colspan="6">Не удалось загрузить чекпоинты</td></tr>`;
      }
    });
})();
