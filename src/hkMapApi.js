import { fetchRouteCatalog, fetchRouteStops, fetchStopMap, fetchEta } from "./kmbApi.js";
import { fetchMtrSchedule, destLabel } from "./mtrApi.js";
import { MTR_LINES } from "./mtrLines.js";
import {
  MTR_STATION_COORDS,
  HKO_STATION_COORDS,
  FALLBACK_CAMERAS,
  parseAedResponse,
  parseTdCameraCsv,
} from "./hkMapData.js";

const CTB_BASE = "https://rt.data.gov.hk/v2/transport/citybus";
const HKO_BASE = "https://data.weather.gov.hk/weatherAPI/opendata/weather.php";
const HA_AED_URL = "https://www.ha.org.hk/opendata/aed/aedwtdata2-tc.json";
const TD_CAM_CSV = "https://static.data.gov.hk/td/traffic-snapshot-images/code/Traffic_Camera_Locations_Tc.csv";

const CACHE_KMB_ROUTES = "my-helper.cache.kmb-routes.v1";
const CACHE_CTB_ROUTES = "my-helper.cache.ctb-routes.v1";
const CACHE_CTB_STOPS = "my-helper.cache.ctb-stops.v1";
const CACHE_TD_CAMS = "my-helper.cache.td-cams.v1";

const TTL_12H = 12 * 3600 * 1000;
const TTL_24H = 24 * 3600 * 1000;
const CTB_CONCURRENCY = 4;

function readLsCache(key, ttlMs) {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    if (!raw) return null;
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== "object" || !Number.isFinite(obj.ts)) return null;
    if (Date.now() - obj.ts > ttlMs) return null;
    return obj.data ?? null;
  } catch {
    return null;
  }
}

function writeLsCache(key, data) {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify({ ts: Date.now(), data }));
  } catch {
    /* ignore storage quota errors */
  }
}

async function fetchWithTimeout(url, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { cache: "no-store", signal: ctrl.signal });
  } finally {
    clearTimeout(id);
  }
}

async function mapConcurrent(items, concurrency, fn) {
  const out = new Array(items.length);
  let i = 0;
  async function worker() {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx], idx);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()));
  return out;
}

/* ---------- Transit Catalogs (Cached 12h) ---------- */

let memKmbRoutes = null;
let memCtbRoutes = null;

export async function getKmbRoutesCached() {
  if (memKmbRoutes) return memKmbRoutes;
  const cached = readLsCache(CACHE_KMB_ROUTES, TTL_12H);
  if (Array.isArray(cached) && cached.length) {
    memKmbRoutes = cached;
    return cached;
  }
  const rows = await fetchRouteCatalog();
  const slim = (Array.isArray(rows) ? rows : []).map((r) => ({
    route: r.route,
    bound: r.bound,
    service_type: r.service_type,
    orig_tc: r.orig_tc,
    dest_tc: r.dest_tc,
  }));
  memKmbRoutes = slim;
  if (slim.length) writeLsCache(CACHE_KMB_ROUTES, slim);
  return slim;
}

export async function getCtbRoutesCached() {
  if (memCtbRoutes) return memCtbRoutes;
  const cached = readLsCache(CACHE_CTB_ROUTES, TTL_12H);
  if (Array.isArray(cached) && cached.length) {
    memCtbRoutes = cached;
    return cached;
  }
  const res = await fetchWithTimeout(`${CTB_BASE}/route/CTB`, 14000);
  if (!res.ok) throw new Error(`CTB HTTP ${res.status}`);
  const json = await res.json();
  const slim = (Array.isArray(json?.data) ? json.data : []).map((r) => ({
    route: r.route,
    orig_tc: r.orig_tc,
    dest_tc: r.dest_tc,
  }));
  memCtbRoutes = slim;
  if (slim.length) writeLsCache(CACHE_CTB_ROUTES, slim);
  return slim;
}

/* ---------- KMB Route Stops + ETA ---------- */

export async function loadKmbRouteDetail(route, bound = "O", serviceType = "1") {
  const [stopsRaw, stopMap] = await Promise.all([
    fetchRouteStops(route, bound, serviceType),
    fetchStopMap(),
  ]);
  const stops = (Array.isArray(stopsRaw) ? stopsRaw : [])
    .slice()
    .sort((a, b) => Number(a.seq) - Number(b.seq))
    .map((row) => {
      const meta = stopMap.get(row.stop);
      const lat = Number(meta?.lat);
      const lng = Number(meta?.long);
      return {
        seq: Number(row.seq),
        stopId: row.stop,
        nameTc: meta?.name_tc || row.stop,
        lat: Number.isFinite(lat) ? lat : null,
        lng: Number.isFinite(lng) ? lng : null,
      };
    })
    .filter((s) => s.lat != null && s.lng != null);
  return stops;
}

export async function loadKmbStopEtas(stopId, route, serviceType = "1", bound = "O") {
  const rows = await fetchEta(stopId, route, serviceType);
  const now = Date.now();
  return (Array.isArray(rows) ? rows : [])
    .filter((r) => !bound || r.dir === bound)
    .filter((r) => {
      if (!r?.eta) return Boolean(String(r?.rmk_tc || "").trim());
      const t = Date.parse(r.eta);
      return Number.isFinite(t) && t >= now - 30000;
    })
    .sort((a, b) => (Date.parse(a.eta || "") || Infinity) - (Date.parse(b.eta || "") || Infinity))
    .slice(0, 3)
    .map((r) => formatBusEta(r));
}

/* ---------- Citybus Route Stops (24h cached, max 4 concurrent) + ETA ---------- */

const memCtbRouteStops = new Map();
let memCtbStopInfo = null;

function getCtbStopDict() {
  if (memCtbStopInfo) return memCtbStopInfo;
  const cached = readLsCache(CACHE_CTB_STOPS, TTL_24H);
  memCtbStopInfo = cached && typeof cached === "object" ? cached : {};
  return memCtbStopInfo;
}

function persistCtbStopDict() {
  if (!memCtbStopInfo) return;
  // Cap localStorage footprint to latest 600 stops
  const entries = Object.entries(memCtbStopInfo);
  if (entries.length > 600) {
    memCtbStopInfo = Object.fromEntries(entries.slice(entries.length - 600));
  }
  writeLsCache(CACHE_CTB_STOPS, memCtbStopInfo);
}

async function fetchCtbStopMeta(stopId) {
  const dict = getCtbStopDict();
  if (dict[stopId]) return dict[stopId];
  try {
    const res = await fetchWithTimeout(`${CTB_BASE}/stop/${encodeURIComponent(stopId)}`, 10000);
    if (!res.ok) return null;
    const d = (await res.json())?.data;
    const lat = Number(d?.lat);
    const lng = Number(d?.long);
    const info = {
      nameTc: String(d?.name_tc || stopId),
      lat: Number.isFinite(lat) ? lat : null,
      lng: Number.isFinite(lng) ? lng : null,
    };
    dict[stopId] = info;
    return info;
  } catch {
    return null;
  }
}

export async function loadCtbRouteDetail(route, dir = "outbound") {
  const cacheKey = `${route}:${dir}`;
  if (memCtbRouteStops.has(cacheKey)) return memCtbRouteStops.get(cacheKey);
  const res = await fetchWithTimeout(
    `${CTB_BASE}/route-stop/CTB/${encodeURIComponent(route)}/${encodeURIComponent(dir)}`,
    14000
  );
  if (!res.ok) throw new Error(`CTB 站點 HTTP ${res.status}`);
  const json = await res.json();
  const rows = (Array.isArray(json?.data) ? json.data : []).slice().sort((a, b) => Number(a.seq) - Number(b.seq));
  const resolved = await mapConcurrent(rows, CTB_CONCURRENCY, async (row) => {
    const meta = await fetchCtbStopMeta(row.stop);
    return {
      seq: Number(row.seq),
      stopId: row.stop,
      nameTc: meta?.nameTc || row.stop,
      lat: meta?.lat ?? null,
      lng: meta?.lng ?? null,
    };
  });
  persistCtbStopDict();
  const stops = resolved.filter((s) => s.lat != null && s.lng != null);
  if (stops.length) memCtbRouteStops.set(cacheKey, stops);
  return stops;
}

export async function loadCtbStopEtas(stopId, route, dir = "outbound") {
  const dirCode = dir === "inbound" ? "I" : "O";
  const res = await fetchWithTimeout(
    `${CTB_BASE}/eta/CTB/${encodeURIComponent(stopId)}/${encodeURIComponent(route)}`,
    12000
  );
  if (!res.ok) throw new Error(`CTB ETA HTTP ${res.status}`);
  const json = await res.json();
  const now = Date.now();
  return (Array.isArray(json?.data) ? json.data : [])
    .filter((r) => !dirCode || r.dir === dirCode)
    .filter((r) => {
      if (!r?.eta) return Boolean(String(r?.rmk_tc || "").trim());
      const t = Date.parse(r.eta);
      return Number.isFinite(t) && t >= now - 30000;
    })
    .sort((a, b) => (Date.parse(a.eta || "") || Infinity) - (Date.parse(b.eta || "") || Infinity))
    .slice(0, 3)
    .map((r) => formatBusEta(r));
}

function formatBusEta(row) {
  const remark = String(row?.rmk_tc || "").trim();
  const ts = Date.parse(row?.eta || "");
  if (!Number.isFinite(ts)) {
    return { mins: null, label: remark || "暫無班次", clock: "", remark };
  }
  const mins = Math.max(0, Math.round((ts - Date.now()) / 60000));
  const d = new Date(ts);
  const clock = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  return {
    mins,
    label: mins === 0 ? "即將到達" : `${mins} 分鐘`,
    clock,
    remark,
  };
}

/* ---------- MTR Line & Schedule ---------- */

export function getMtrLineGeo(lineCode) {
  const line = MTR_LINES.find((l) => l.code === lineCode);
  if (!line) return null;
  const stops = line.stations
    .map((s, idx) => {
      const c = MTR_STATION_COORDS[s.sta];
      return c ? { seq: idx + 1, stopId: s.sta, nameTc: s.nameTc, lng: c[0], lat: c[1] } : null;
    })
    .filter(Boolean);
  return { ...line, stops };
}

export async function loadMtrStationEtas(lineCode, sta, dir = "DOWN") {
  const sched = await fetchMtrSchedule(lineCode, sta);
  const raw = dir === "UP" ? sched.up : sched.down;
  const rows = (Array.isArray(raw) ? raw : []).slice(0, 4).map((t) => {
    const ttnt = Number(t?.ttnt);
    const label = !Number.isFinite(ttnt) ? "—" : ttnt <= 0 ? "即將到達" : `${ttnt} 分鐘`;
    const dest = destLabel(t?.dest);
    const plat = t?.plat ? `${t.plat}號月台` : "";
    const clock = String(t?.time || "").slice(11, 16);
    return { mins: Number.isFinite(ttnt) ? ttnt : null, label, dest, plat, clock };
  });
  return {
    rows,
    currTime: sched.currTime,
    delayed: sched.delayed,
    reason: sched.reason,
  };
}

/* ---------- HKO Weather Overlay (3m memory cache) ---------- */

let memWeather = null;
let memWeatherTs = 0;

export async function loadMapWeather({ force = false } = {}) {
  if (!force && memWeather && Date.now() - memWeatherTs < 3 * 60 * 1000) {
    return memWeather;
  }
  const [rhrRes, warnRes] = await Promise.all([
    fetchWithTimeout(`${HKO_BASE}?dataType=rhrread&lang=tc`, 10000),
    fetchWithTimeout(`${HKO_BASE}?dataType=warnsum&lang=tc`, 10000).catch(() => null),
  ]);
  if (!rhrRes.ok) throw new Error(`HKO HTTP ${rhrRes.status}`);
  const rhr = await rhrRes.json();
  const warnJson = warnRes && warnRes.ok ? await warnRes.json().catch(() => ({})) : {};

  const temps = (Array.isArray(rhr?.temperature?.data) ? rhr.temperature.data : [])
    .map((item) => {
      const coords = HKO_STATION_COORDS[item.place];
      if (!coords || !Number.isFinite(Number(item.value))) return null;
      return {
        place: item.place,
        value: Number(item.value),
        lng: coords[0],
        lat: coords[1],
      };
    })
    .filter(Boolean);

  const humidity = rhr?.humidity?.data?.[0]?.value ?? null;
  const warnings = Object.values(warnJson || {})
    .filter((w) => w && typeof w === "object" && w.name)
    .map((w) => w.name);

  const hkoMain =
    temps.find((t) => t.place === "香港天文台") ||
    temps.find((t) => t.place === "沙田") ||
    temps[0] ||
    null;

  memWeather = {
    temps,
    humidity,
    warnings,
    headline: hkoMain ? `${hkoMain.value}° ${hkoMain.place}` : "香港天氣",
    updateTime: String(rhr?.updateTime || ""),
  };
  memWeatherTs = Date.now();
  return memWeather;
}

/* ---------- Hospital Authority A&E Waiting Times (5m memory cache) ---------- */

let memAed = null;
let memAedTs = 0;

export async function loadAedWaitTimes({ force = false } = {}) {
  if (!force && memAed && Date.now() - memAedTs < 5 * 60 * 1000) return memAed;
  const res = await fetchWithTimeout(HA_AED_URL, 10000);
  if (!res.ok) throw new Error(`HA AED HTTP ${res.status}`);
  const json = await res.json();
  memAed = parseAedResponse(json);
  memAedTs = Date.now();
  return memAed;
}

/* ---------- Transport Department Traffic Snapshot Cameras (24h cached + fallback) ---------- */

let memCameras = null;

export async function loadTdCameras() {
  if (memCameras) return memCameras;
  const cached = readLsCache(CACHE_TD_CAMS, TTL_24H);
  if (Array.isArray(cached) && cached.length) {
    memCameras = cached;
    return cached;
  }
  try {
    const res = await fetchWithTimeout(TD_CAM_CSV, 10000);
    if (!res.ok) throw new Error(`TD CSV HTTP ${res.status}`);
    const text = await res.text();
    const parsed = parseTdCameraCsv(text);
    if (parsed.length) {
      memCameras = parsed;
      writeLsCache(CACHE_TD_CAMS, parsed);
      return parsed;
    }
  } catch {
    /* fall through to curated fallback cameras */
  }
  memCameras = FALLBACK_CAMERAS;
  return FALLBACK_CAMERAS;
}
