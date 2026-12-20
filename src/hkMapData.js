import { haversineMeters } from "./kmbApi.js";

export const HKMAP_PREFS_KEY = "my-helper.hkmap.prefs.v1";
export const HKMAP_FAVS_KEY = "my-helper.hkmap.favs.v1";
export const HK_CENTER = [114.172, 22.312];

export const DEFAULT_MAP_PREFS = {
  styleMode: "auto", // "day" | "night" | "auto" | "aerial"
  buildings3d: false,
  powerSave: false,
  handSide: "right", // "right" | "left"
  layers: {
    temps: true,
    aed: false,
    cameras: false,
  },
};

/**
 * Accurate WGS84 [lng, lat] coordinates for MTR heavy-rail stations
 * covered in src/mtrLines.js (10 lines).
 */
export const MTR_STATION_COORDS = {
  // EAL
  ADM: [114.1653, 22.279],
  EXC: [114.1753, 22.2821],
  HUH: [114.1816, 22.3029],
  MKK: [114.1723, 22.3222],
  KOT: [114.1761, 22.3369],
  TAW: [114.1786, 22.373],
  SHT: [114.1879, 22.3826],
  FOT: [114.1983, 22.3953],
  RAC: [114.203, 22.4002],
  UNI: [114.2102, 22.4134],
  TAP: [114.1704, 22.4446],
  TWO: [114.1612, 22.451],
  FAN: [114.1387, 22.492],
  SHS: [114.128, 22.5012],
  LOW: [114.1133, 22.5283],
  LMC: [114.0659, 22.5146],
  // TWL
  CEN: [114.1578, 22.2819],
  TST: [114.1722, 22.2975],
  JOR: [114.1717, 22.3049],
  YMT: [114.1707, 22.3132],
  MOK: [114.1694, 22.3193],
  PRE: [114.1683, 22.3245],
  SSP: [114.1622, 22.3307],
  CSW: [114.1563, 22.3354],
  LCK: [114.1483, 22.3372],
  MEF: [114.1376, 22.3379],
  LAK: [114.1261, 22.3484],
  KWF: [114.1279, 22.357],
  KWH: [114.1312, 22.3632],
  TWH: [114.125, 22.3708],
  TSW: [114.1176, 22.3737],
  // ISL
  KET: [114.1286, 22.2812],
  HKU: [114.1355, 22.2842],
  SYP: [114.1427, 22.2858],
  SHW: [114.1515, 22.2865],
  WAC: [114.1731, 22.2776],
  CAB: [114.185, 22.2802],
  TIH: [114.1918, 22.2827],
  FOH: [114.1942, 22.2879],
  NOP: [114.2007, 22.2912],
  QUB: [114.2096, 22.2879],
  TAK: [114.2165, 22.2846],
  SWH: [114.222, 22.2816],
  SKW: [114.2286, 22.2791],
  HFC: [114.2397, 22.2768],
  CHW: [114.2372, 22.2643],
  // KTL
  WHA: [114.1896, 22.3051],
  HOM: [114.1828, 22.3092],
  SKM: [114.1684, 22.3319],
  LOF: [114.1871, 22.3381],
  WTS: [114.1939, 22.3417],
  DIH: [114.2016, 22.3401],
  CHH: [114.2089, 22.3349],
  KOB: [114.2141, 22.3234],
  NTK: [114.2191, 22.3155],
  KWT: [114.2265, 22.3122],
  LAT: [114.2331, 22.3068],
  YAT: [114.2374, 22.2977],
  TIK: [114.2525, 22.3042],
  // TML
  WKS: [114.2439, 22.429],
  MOS: [114.2317, 22.4247],
  HEO: [114.2259, 22.4176],
  TSH: [114.2231, 22.4089],
  SHM: [114.2085, 22.388],
  CIO: [114.2036, 22.3827],
  STW: [114.195, 22.3772],
  CKT: [114.1862, 22.3749],
  HIK: [114.1711, 22.3642],
  KAT: [114.1999, 22.3304],
  SUW: [114.1912, 22.3257],
  TKW: [114.1874, 22.3173],
  ETS: [114.1753, 22.2956],
  AUS: [114.1665, 22.3046],
  NAC: [114.1534, 22.3266],
  TWW: [114.1095, 22.3686],
  KSR: [114.0634, 22.4348],
  YUL: [114.0353, 22.4461],
  LOP: [114.0253, 22.4478],
  TIS: [114.005, 22.4481],
  SIH: [113.9787, 22.4119],
  TUM: [113.9731, 22.3953],
  // TCL / AEL / DRL
  HOK: [114.1583, 22.2849],
  KOW: [114.1615, 22.3049],
  OLY: [114.1603, 22.3178],
  TSY: [114.107, 22.3584],
  SUN: [114.0289, 22.3318],
  TUC: [113.9415, 22.2892],
  AIR: [113.9369, 22.3159],
  AWE: [113.9414, 22.3218],
  DIS: [114.045, 22.3156],
  // TKL
  TKO: [114.26, 22.3075],
  HAH: [114.2644, 22.3156],
  POA: [114.2582, 22.3227],
  LHP: [114.2692, 22.2958],
  // SIL
  OCP: [114.1742, 22.2486],
  WCE: [114.1682, 22.2482],
  LET: [114.1559, 22.2423],
  SOH: [114.149, 22.2426],
};

/** HKO regional weather station coordinates keyed by rhrread `place` name. */
export const HKO_STATION_COORDS = {
  香港天文台: [114.1741, 22.3019],
  沙田: [114.21, 22.4025],
  大埔: [114.1789, 22.4426],
  打鼓嶺: [114.1567, 22.5286],
  上水: [114.1292, 22.5023],
  屯門: [113.9642, 22.3858],
  元朗公園: [114.0182, 22.4408],
  流浮山: [113.9836, 22.4689],
  石崗: [114.0847, 22.4361],
  荃灣可觀: [114.1078, 22.3836],
  荃灣城門谷: [114.1267, 22.3756],
  青衣: [114.107, 22.3442],
  西貢: [114.2744, 22.3756],
  將軍澳: [114.2556, 22.3158],
  九龍城: [114.1847, 22.335],
  黃大仙: [114.1945, 22.3394],
  觀塘: [114.2247, 22.3186],
  深水埗: [114.1625, 22.3358],
  香港公園: [114.162, 22.2783],
  黃竹坑: [114.1736, 22.2478],
  筲箕灣: [114.2361, 22.2817],
  跑馬地: [114.1836, 22.2706],
  赤柱: [114.2186, 22.2142],
  赤鱲角: [113.9219, 22.3094],
  長洲: [114.0267, 22.2011],
  坪洲: [114.0433, 22.285],
  啟德跑道公園: [114.2142, 22.3097],
};

/** 18 Hospital Authority public hospitals with 24-hour A&E departments. */
export const HA_HOSPITALS = [
  { name: "東區尤德夫人那打素醫院", short: "東區醫院", district: "柴灣", lng: 114.2364, lat: 22.2693 },
  { name: "律敦治醫院", short: "律敦治", district: "灣仔", lng: 114.1753, lat: 22.2757 },
  { name: "瑪麗醫院", short: "瑪麗醫院", district: "薄扶林", lng: 114.1312, lat: 22.2704 },
  { name: "伊利沙伯醫院", short: "伊院", district: "油麻地", lng: 114.1751, lat: 22.3092 },
  { name: "廣華醫院", short: "廣華醫院", district: "油麻地", lng: 114.1722, lat: 22.3149 },
  { name: "基督教聯合醫院", short: "聯合醫院", district: "觀塘", lng: 114.2279, lat: 22.323 },
  { name: "將軍澳醫院", short: "將軍澳醫院", district: "坑口", lng: 114.2704, lat: 22.3182 },
  { name: "明愛醫院", short: "明愛醫院", district: "長沙灣", lng: 114.1526, lat: 22.3407 },
  { name: "瑪嘉烈醫院", short: "瑪嘉烈", district: "葵涌", lng: 114.1346, lat: 22.3402 },
  { name: "仁濟醫院", short: "仁濟醫院", district: "荃灣", lng: 114.1194, lat: 22.3698 },
  { name: "北大嶼山醫院", short: "北大嶼山", district: "東涌", lng: 113.9392, lat: 22.2822 },
  { name: "威爾斯親王醫院", short: "威爾斯", district: "沙田", lng: 114.2016, lat: 22.3797 },
  { name: "雅麗氏何妙齡那打素醫院", short: "大埔那打素", district: "大埔", lng: 114.1748, lat: 22.4586 },
  { name: "北區醫院", short: "北區醫院", district: "上水", lng: 114.1246, lat: 22.4969 },
  { name: "屯門醫院", short: "屯門醫院", district: "屯門", lng: 113.9762, lat: 22.4071 },
  { name: "博愛醫院", short: "博愛醫院", district: "元朗", lng: 114.0416, lat: 22.4453 },
  { name: "天水圍醫院", short: "天水圍醫院", district: "天水圍", lng: 113.9958, lat: 22.4586 },
  { name: "長洲醫院", short: "長洲醫院", district: "長洲", lng: 114.0315, lat: 22.2079 },
];

/** Curated major HK tunnel & expressway snapshot cameras (used as fallback if CSV fetch fails). */
export const FALLBACK_CAMERAS = [
  { key: "H207F", region: "港島", desc: "海底隧道香港入口", lng: 114.1812, lat: 22.2818, url: "https://tdcctv.data.one.gov.hk/H207F.JPG" },
  { key: "K107F", region: "九龍", desc: "海底隧道九龍入口", lng: 114.1811, lat: 22.3037, url: "https://tdcctv.data.one.gov.hk/K107F.JPG" },
  { key: "H110F", region: "港島", desc: "干諾道中近信德中心", lng: 114.1519, lat: 22.2877, url: "https://tdcctv.data.one.gov.hk/H110F.JPG" },
  { key: "H215F", region: "港島", desc: "告士打道近灣仔交匯處", lng: 114.1786, lat: 22.2804, url: "https://tdcctv.data.one.gov.hk/H215F.JPG" },
  { key: "H802F", region: "港島", desc: "東區走廊近海裕街", lng: 114.2094, lat: 22.2909, url: "https://tdcctv.data.one.gov.hk/H802F.JPG" },
  { key: "H210F", region: "港島", desc: "香港仔隧道灣仔入口", lng: 114.1795, lat: 22.2725, url: "https://tdcctv.data.one.gov.hk/H210F.JPG" },
  { key: "K202F", region: "九龍", desc: "亞皆老街近染布房街", lng: 114.1715, lat: 22.3193, url: "https://tdcctv.data.one.gov.hk/K202F.JPG" },
  { key: "K325F", region: "九龍", desc: "葵涌道近美孚新邨", lng: 114.138, lat: 22.3372, url: "https://tdcctv.data.one.gov.hk/K325F.JPG" },
  { key: "K404F", region: "九龍", desc: "啟德隧道九龍城入口", lng: 114.194, lat: 22.3237, url: "https://tdcctv.data.one.gov.hk/K404F.JPG" },
  { key: "K802F", region: "九龍", desc: "呈祥道近明愛醫院", lng: 114.1525, lat: 22.3422, url: "https://tdcctv.data.one.gov.hk/K802F.JPG" },
  { key: "K814F", region: "九龍", desc: "觀塘繞道近啟祥道", lng: 114.209, lat: 22.3228, url: "https://tdcctv.data.one.gov.hk/K814F.JPG" },
  { key: "ST102F", region: "沙田", desc: "獅子山隧道公路近紅梅谷", lng: 114.1815, lat: 22.366, url: "https://tdcctv.data.one.gov.hk/ST102F.JPG" },
  { key: "ST922F", region: "沙田", desc: "吐露港公路近科學園", lng: 114.209, lat: 22.4265, url: "https://tdcctv.data.one.gov.hk/ST922F.JPG" },
  { key: "TW115F", region: "荃灣", desc: "屯門公路近深井", lng: 114.0604, lat: 22.3672, url: "https://tdcctv.data.one.gov.hk/TW115F.JPG" },
  { key: "TK110F", region: "將軍澳", desc: "翠嶺路近寶順路", lng: 114.2543, lat: 22.3075, url: "https://tdcctv.data.one.gov.hk/TK110F.JPG" },
];

export function resolveAutoMapTheme(styleMode = "auto", now = new Date()) {
  if (styleMode === "day" || styleMode === "night" || styleMode === "aerial") return styleMode;
  const h = now instanceof Date ? now.getHours() : Number(now) || 12;
  return h >= 18 || h < 6 ? "night" : "day";
}

export function isEveningCommute(now = new Date()) {
  const h = now instanceof Date ? now.getHours() : Number(now) || 12;
  return h >= 14 || h < 5;
}

/**
 * Resolve commute-aware direction for a pinned favorite.
 * Morning (05:00-13:59) uses morningDir; evening (14:00-04:59) flips to eveningDir when autoCommute is enabled.
 */
export function resolveCommuteDirection(fav, now = new Date()) {
  if (!fav) return "";
  if (!fav.autoCommute) return fav.dir || fav.morningDir || "";
  const evening = isEveningCommute(now);
  if (fav.type === "mtr") {
    const m = fav.morningDir || fav.dir || "DOWN";
    return evening ? (m === "UP" ? "DOWN" : "UP") : m;
  }
  const m = fav.morningDir || fav.dir || "O";
  if (m === "O" || m === "I") return evening ? (m === "O" ? "I" : "O") : m;
  if (m === "outbound" || m === "inbound") return evening ? (m === "outbound" ? "inbound" : "outbound") : m;
  return m;
}

/**
 * Parse Hospital Authority A&E waiting time JSON (supports 2025+ t45p50/t45p95/t3p50 and legacy topWait).
 */
export function parseAedResponse(json, hospitals = HA_HOSPITALS) {
  const list = Array.isArray(json?.waitTime) ? json.waitTime : [];
  const updateTime = String(json?.updateTime || "");
  const out = [];
  for (const row of list) {
    const rawName = String(row?.hospName || "").trim();
    if (!rawName) continue;
    const match = hospitals.find((h) => h.name === rawName || rawName.includes(h.short) || h.name.includes(rawName));
    const t45p50 = String(row?.t45p50 || "").trim();
    const t45p95 = String(row?.t45p95 || "").trim();
    const t3p50 = String(row?.t3p50 || "").trim();
    const topWait = String(row?.topWait || "").trim();

    let primaryWait = "暫無資料";
    if (t45p50) primaryWait = t45p50;
    else if (topWait) primaryWait = topWait;

    const hoursNum = (() => {
      const mHr = primaryWait.match(/(\d+(?:\.\d+)?)\s*小時/);
      if (mHr) return Number(mHr[1]);
      const mMin = primaryWait.match(/(\d+)\s*分鐘/);
      if (mMin) return Number(mMin[1]) / 60;
      return null;
    })();

    const severity =
      hoursNum == null ? "info" : hoursNum >= 4 ? "high" : hoursNum >= 2 ? "mid" : "low";

    out.push({
      name: rawName,
      short: match?.short || rawName,
      district: match?.district || "",
      lng: match?.lng ?? null,
      lat: match?.lat ?? null,
      primaryWait,
      t3p50,
      t45p50,
      t45p95,
      topWait,
      severity,
    });
  }
  return { updateTime, items: out };
}

function splitCsvLine(line) {
  const out = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQ = !inQ;
      }
    } else if (ch === "," && !inQ) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

/**
 * Parse HK Transport Department Traffic_Camera_Locations_Tc.csv.
 */
export function parseTdCameraCsv(csvText) {
  const lines = String(csvText || "")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const header = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idxKey = header.findIndex((h) => h === "key" || h.includes("key"));
  const idxRegion = header.findIndex((h) => h.includes("region") || h.includes("地區"));
  const idxDesc = header.findIndex((h) => h.includes("description") || h.includes("位置") || h.includes("說明"));
  const idxLat = header.findIndex((h) => h.includes("latitude") || h === "lat" || h.includes("緯度"));
  const idxLng = header.findIndex((h) => h.includes("longitude") || h === "lng" || h === "lon" || h.includes("經度"));
  const idxUrl = header.findIndex((h) => h.includes("url") || h.includes("網址"));
  if (idxKey < 0 || idxLat < 0 || idxLng < 0) return [];

  const out = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i]);
    const key = cols[idxKey];
    const lat = Number(cols[idxLat]);
    const lng = Number(cols[idxLng]);
    if (!key || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    if (lat < 22.1 || lat > 22.6 || lng < 113.8 || lng > 114.5) continue;
    const rawUrl = idxUrl >= 0 ? cols[idxUrl] : "";
    const url = /^https:\/\/tdcctv\.data\.one\.gov\.hk\//i.test(rawUrl)
      ? rawUrl
      : `https://tdcctv.data.one.gov.hk/${encodeURIComponent(key)}.JPG`;
    out.push({
      key,
      region: idxRegion >= 0 ? cols[idxRegion] || "" : "",
      desc: idxDesc >= 0 ? cols[idxDesc] || key : key,
      lat,
      lng,
      url,
    });
  }
  return out;
}

/**
 * Filter traffic cameras within `radiusMeters` of any coordinate `[lng, lat]` along a route.
 */
export function filterCamerasAlongCoords(cameras, coords, radiusMeters = 500, limit = 16) {
  if (!Array.isArray(cameras) || !Array.isArray(coords) || !coords.length) return [];
  // Sample coordinates to keep distance checks fast on long bus routes
  const step = Math.max(1, Math.floor(coords.length / 24));
  const sampled = coords.filter((_, idx) => idx % step === 0 || idx === coords.length - 1);
  const scored = [];
  for (const cam of cameras) {
    let best = Infinity;
    for (const [lng, lat] of sampled) {
      const d = haversineMeters(cam.lat, cam.lng, lat, lng);
      if (d < best) best = d;
      if (best <= 120) break;
    }
    if (best <= radiusMeters) {
      scored.push({ ...cam, distMeters: Math.round(best) });
    }
  }
  return scored.sort((a, b) => a.distMeters - b.distMeters).slice(0, limit);
}

/**
 * Unified transit search across MTR stations/pairs, KMB routes, and Citybus routes.
 * Supports two-word MTR station queries like "火炭 金鐘" -> auto-picks line + direction.
 */
export function searchTransitUnified(rawQuery, { kmbRoutes = [], ctbRoutes = [], mtrLines = [] } = {}, limit = 18) {
  const q = String(rawQuery || "").trim();
  if (!q) return [];
  const qLower = q.toLowerCase();
  const qUpper = q.toUpperCase();
  const results = [];

  // 1. Check 2-token MTR origin -> destination query (e.g. "火炭 金鐘" or "沙田 紅磡")
  const tokens = q.split(/[\s→到去往-]+/).filter(Boolean);
  if (tokens.length === 2 && mtrLines.length) {
    const [tA, tB] = tokens.map((t) => t.toLowerCase());
    for (const line of mtrLines) {
      const idxA = line.stations.findIndex(
        (s) => s.nameTc.toLowerCase().includes(tA) || s.sta.toLowerCase() === tA
      );
      const idxB = line.stations.findIndex(
        (s) => s.nameTc.toLowerCase().includes(tB) || s.sta.toLowerCase() === tB
      );
      if (idxA >= 0 && idxB >= 0 && idxA !== idxB) {
        const sA = line.stations[idxA];
        const sB = line.stations[idxB];
        const dir = idxB > idxA ? "UP" : "DOWN";
        results.push({
          type: "mtr",
          id: `mtr:${line.code}:${sA.sta}:${dir}`,
          lineCode: line.code,
          lineName: line.nameTc,
          color: line.color,
          sta: sA.sta,
          staName: sA.nameTc,
          destSta: sB.sta,
          destName: sB.nameTc,
          dir,
          title: `${line.nameTc} · ${sA.nameTc} → ${sB.nameTc}`,
          subtitle: dir === "UP" ? line.upLabel : line.downLabel,
          score: 120,
        });
      }
    }
  }

  // 2. MTR single station or line name match
  for (const line of mtrLines) {
    const lineHit = line.nameTc.toLowerCase().includes(qLower) || line.code.toLowerCase() === qLower;
    for (const s of line.stations) {
      const staExact = s.nameTc === q || s.sta.toUpperCase() === qUpper;
      const staHit = s.nameTc.toLowerCase().includes(qLower);
      if (staExact || staHit || (lineHit && s === line.stations[0])) {
        results.push({
          type: "mtr",
          id: `mtr:${line.code}:${s.sta}:DOWN`,
          lineCode: line.code,
          lineName: line.nameTc,
          color: line.color,
          sta: s.sta,
          staName: s.nameTc,
          dir: "DOWN",
          title: `${s.nameTc}站（${line.nameTc}）`,
          subtitle: `${line.downLabel} ／ ${line.upLabel}`,
          score: staExact ? 105 : staHit ? 82 : 70,
        });
      }
    }
  }

  // 3. KMB routes (dedup outbound + inbound by route + service_type)
  const seenKmb = new Set();
  for (const r of kmbRoutes) {
    const route = String(r?.route || "");
    if (!route) continue;
    const svc = String(r?.service_type || "1");
    const dedup = `${route}-${svc}`;
    if (seenKmb.has(dedup)) continue;
    const orig = String(r?.orig_tc || "");
    const dest = String(r?.dest_tc || "");
    const routeUpper = route.toUpperCase();
    let score = 0;
    if (routeUpper === qUpper) score = 110;
    else if (routeUpper.startsWith(qUpper)) score = 90;
    else if (orig.includes(q) || dest.includes(q)) score = 65;
    if (score > 0) {
      seenKmb.add(dedup);
      results.push({
        type: "kmb",
        id: `kmb:${route}:${svc}:${r.bound || "O"}`,
        route,
        serviceType: svc,
        dir: r.bound === "I" ? "I" : "O",
        origTc: orig,
        destTc: dest,
        title: `九巴 ${route}`,
        subtitle: `${orig} ↔ ${dest}`,
        score: svc === "1" ? score : score - 4,
      });
    }
  }

  // 4. Citybus routes
  const seenCtb = new Set();
  for (const r of ctbRoutes) {
    const route = String(r?.route || "");
    if (!route || seenCtb.has(route)) continue;
    const orig = String(r?.orig_tc || "");
    const dest = String(r?.dest_tc || "");
    const routeUpper = route.toUpperCase();
    let score = 0;
    if (routeUpper === qUpper) score = 109;
    else if (routeUpper.startsWith(qUpper)) score = 88;
    else if (orig.includes(q) || dest.includes(q)) score = 64;
    if (score > 0) {
      seenCtb.add(route);
      results.push({
        type: "ctb",
        id: `ctb:${route}:outbound`,
        route,
        dir: "outbound",
        origTc: orig,
        destTc: dest,
        title: `城巴 ${route}`,
        subtitle: `${orig} ↔ ${dest}`,
        score,
      });
    }
  }

  return results.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, "zh-Hant")).slice(0, limit);
}

export function loadMapPrefs(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem?.(HKMAP_PREFS_KEY);
    if (!raw) return { ...DEFAULT_MAP_PREFS, layers: { ...DEFAULT_MAP_PREFS.layers } };
    const parsed = JSON.parse(raw);
    const styleMode = ["day", "night", "auto", "aerial"].includes(parsed?.styleMode)
      ? parsed.styleMode
      : DEFAULT_MAP_PREFS.styleMode;
    const handSide = parsed?.handSide === "left" ? "left" : "right";
    return {
      styleMode,
      buildings3d: Boolean(parsed?.buildings3d),
      powerSave: Boolean(parsed?.powerSave),
      handSide,
      layers: {
        temps: parsed?.layers?.temps !== false,
        aed: Boolean(parsed?.layers?.aed),
        cameras: Boolean(parsed?.layers?.cameras),
      },
    };
  } catch {
    return { ...DEFAULT_MAP_PREFS, layers: { ...DEFAULT_MAP_PREFS.layers } };
  }
}

export function saveMapPrefs(prefs, storage = globalThis.localStorage) {
  const clean = {
    styleMode: ["day", "night", "auto", "aerial"].includes(prefs?.styleMode) ? prefs.styleMode : "auto",
    buildings3d: Boolean(prefs?.buildings3d),
    powerSave: Boolean(prefs?.powerSave),
    handSide: prefs?.handSide === "left" ? "left" : "right",
    layers: {
      temps: prefs?.layers?.temps !== false,
      aed: Boolean(prefs?.layers?.aed),
      cameras: Boolean(prefs?.layers?.cameras),
    },
  };
  try {
    storage?.setItem?.(HKMAP_PREFS_KEY, JSON.stringify(clean));
  } catch {
    /* ignore storage quota errors */
  }
  return clean;
}

export function loadMapFavs(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem?.(HKMAP_FAVS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x) => x && typeof x === "object" && typeof x.id === "string" && typeof x.type === "string")
      .slice(0, 12);
  } catch {
    return [];
  }
}

export function saveMapFavs(favs, storage = globalThis.localStorage) {
  const list = Array.isArray(favs) ? favs.slice(0, 12) : [];
  try {
    storage?.setItem?.(HKMAP_FAVS_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
  return list;
}

export function toggleMapFav(favItem, storage = globalThis.localStorage) {
  const list = loadMapFavs(storage);
  const exists = list.some((x) => x.id === favItem.id);
  const next = exists ? list.filter((x) => x.id !== favItem.id) : [favItem, ...list].slice(0, 12);
  saveMapFavs(next, storage);
  return { saved: !exists, favs: next };
}
