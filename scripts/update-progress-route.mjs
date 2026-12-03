#!/usr/bin/env node
/**
 * Rebuild road-following geometry between consecutive checkpoints in progress.json.
 *
 * Usage (from repo root):
 *   node scripts/update-progress-route.mjs
 *
 * Edit checkpoints in progress.json, then re-run this script before committing.
 * Uses public OSRM (HTTPS). Falls back to a straight line if a segment fails.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DATA_PATH = join(ROOT, "progress.json");
const OSRM = "https://router.project-osrm.org/route/v1/driving";
const UA = "two-cats-winter-vacation/1.0 (github.com/blrtromax/two-cats-winter-vacation; update-progress-route)";

function haversineKm(a, b) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function lineDistanceKm(coords) {
  let sum = 0;
  for (let i = 1; i < coords.length; i++) {
    sum += haversineKm(coords[i - 1], coords[i]);
  }
  return sum;
}

async function routeSegment(from, to) {
  const url = `${OSRM}/${from.lon},${from.lat};${to.lon},${to.lat}?overview=full&geometries=geojson`;
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (data.code !== "Ok" || !data.routes?.[0]?.geometry?.coordinates?.length) {
    throw new Error(data.code || "empty geometry");
  }
  const coords = data.routes[0].geometry.coordinates;
  const distanceKm = data.routes[0].distance / 1000;
  return { coords, distanceKm, source: "osrm" };
}

async function main() {
  const data = JSON.parse(readFileSync(DATA_PATH, "utf8"));
  const points = data.checkpoints;
  if (!Array.isArray(points) || points.length < 1) {
    throw new Error("progress.json needs a non-empty checkpoints array");
  }

  const segments = [];
  let kmTravelled = 0;

  for (let i = 0; i < points.length - 1; i++) {
    const from = points[i];
    const to = points[i + 1];
    let segment;
    try {
      const routed = await routeSegment(from, to);
      segment = {
        from: i,
        to: i + 1,
        source: routed.source,
        distanceKm: Math.round(routed.distanceKm * 100) / 100,
        coordinates: routed.coords,
      };
      console.log(`segment ${i}→${i + 1}: OSRM ${segment.distanceKm} km (${routed.coords.length} pts)`);
    } catch (err) {
      const coords = [
        [from.lon, from.lat],
        [to.lon, to.lat],
      ];
      const distanceKm = Math.round(lineDistanceKm(coords) * 100) / 100;
      segment = {
        from: i,
        to: i + 1,
        source: "straight",
        distanceKm,
        coordinates: coords,
      };
      console.warn(`segment ${i}→${i + 1}: FALLBACK straight ${distanceKm} km (${err.message})`);
    }
    segments.push(segment);
    kmTravelled += segment.distanceKm;
  }

  data.segments = segments;
  data.kmTravelled = Math.round(kmTravelled * 100) / 100;
  if (points.length) {
    data.updatedAt = points[points.length - 1].time;
  }

  writeFileSync(DATA_PATH, `${JSON.stringify(data, null, 2)}\n`);
  console.log(`wrote ${DATA_PATH}`);
  console.log(`kmTravelled=${data.kmTravelled}, segments=${segments.length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
