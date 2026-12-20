import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { escapeHtml } from "./escapeHtml.js";

if (typeof maplibregl.setWorkerUrl === "function") {
  maplibregl.setWorkerUrl(workerUrl);
}
import { MTR_LINES } from "./mtrLines.js";
import { showToast } from "./toast.js";
import {
  HK_CENTER,
  resolveAutoMapTheme,
  isEveningCommute,
  resolveCommuteDirection,
  filterCamerasAlongCoords,
  searchTransitUnified,
  loadMapPrefs,
  saveMapPrefs,
  loadMapFavs,
  saveMapFavs,
  toggleMapFav,
} from "./hkMapData.js";
import {
  getKmbRoutesCached,
  getCtbRoutesCached,
  loadKmbRouteDetail,
  loadKmbStopEtas,
  loadCtbRouteDetail,
  loadCtbStopEtas,
  getMtrLineGeo,
  loadMtrStationEtas,
  loadMapWeather,
  loadAedWaitTimes,
  loadTdCameras,
} from "./hkMapApi.js";

const STYLE_URLS = {
  day: "https://tiles.openfreemap.org/styles/positron",
  night: "https://tiles.openfreemap.org/styles/dark",
};

const STYLE_CYCLE = [
  { id: "auto", label: "🔄 自動" },
  { id: "day", label: "☀️ 日間" },
  { id: "night", label: "🌙 夜間" },
  { id: "aerial", label: "🛰️ 實景" },
];

function aerialStyleSpec() {
  return {
    version: 8,
    sources: {
      "landsd-imagery": {
        type: "raster",
        tiles: ["https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/xyz/imagery/WGS84/{z}/{x}/{y}.png"],
        tileSize: 256,
        maxzoom: 20,
        attribution: "Aerial Photograph from Lands Department",
      },
      "landsd-labels": {
        type: "raster",
        tiles: ["https://mapapi.hkmapservice.gov.hk/gs/api/v1.0.0/xyz/label/hk/tc/WGS84/{z}/{x}/{y}.png"],
        tileSize: 256,
        maxzoom: 20,
      },
    },
    layers: [
      { id: "landsd-imagery-layer", type: "raster", source: "landsd-imagery" },
      { id: "landsd-labels-layer", type: "raster", source: "landsd-labels" },
    ],
  };
}

function nowClock() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(
    d.getSeconds()
  ).padStart(2, "0")}`;
}

function camSnapshotUrl(baseUrl) {
  const bucket = Math.floor(Date.now() / 120000);
  const sep = baseUrl.includes("?") ? "&" : "?";
  return `${baseUrl}${sep}t=${bucket}`;
}

export function createHkMap(root, { onStatus } = {}) {
  let prefs = loadMapPrefs();
  let favs = loadMapFavs();
  let map = null;
  let started = false;
  let visible = false;
  let currentStyleResolved = null;
  let sheetStage = "peek"; // "peek" | "half" | "full"
  let popoverOpen = false;

  // Data caches in view
  let kmbRoutes = [];
  let ctbRoutes = [];
  let catalogsLoaded = false;
  let catalogsLoading = false;
  let weatherData = null;
  let aedData = null;
  let allCameras = [];

  // Active selection: null | { type: "mtr"|"kmb"|"ctb"|"aed"|"camera", ... }
  let active = null;
  let activeStops = [];
  let activeStopId = null;
  let activeEtas = [];
  let activeEtaMeta = "";
  let activeEtaError = "";
  let activeRouteCameras = [];
  let etaTimer = 0;

  // DOM markers (kept small: ~20 temps, 18 hospitals, <=16 route cameras)
  let tempMarkers = [];
  let aedMarkers = [];
  let camMarkers = [];
  let userMarker = null;

  root.innerHTML = `
    <div class="hkmap-stage" data-hand="${prefs.handSide}" data-stage="peek">
      <div class="hkmap-canvas" id="hkmap-canvas" role="application" aria-label="香港交通天氣互動地圖"></div>

      <div class="hkmap-top-bar">
        <button type="button" class="hkmap-pill hkmap-weather-pill" id="hkmap-weather-pill" aria-label="即時天氣">
          <span>🌤️ 載入天氣…</span>
        </button>
        <button type="button" class="hkmap-pill hkmap-style-pill" id="hkmap-style-pill" aria-label="切換地圖外觀">
          ${STYLE_CYCLE.find((s) => s.id === prefs.styleMode)?.label || "🔄 自動"}
        </button>
      </div>

      <div class="hkmap-aerial-credit" id="hkmap-aerial-credit" hidden>
        實景航拍影像（非即時）· 地政總署 Lands Department
      </div>

      <div class="hkmap-fabs" id="hkmap-fabs">
        <button type="button" class="hkmap-fab" id="hkmap-layers-btn" aria-expanded="false" aria-label="圖層設定">
          <span aria-hidden="true">🗂️</span>
          <span class="hkmap-fab-lbl">圖層</span>
        </button>
        <button type="button" class="hkmap-fab" id="hkmap-gps-btn" aria-label="定位到目前位置">
          <span aria-hidden="true">◎</span>
          <span class="hkmap-fab-lbl">定位</span>
        </button>
      </div>

      <div class="hkmap-popover" id="hkmap-popover" hidden role="dialog" aria-label="地圖圖層與設定"></div>

      <section class="hkmap-sheet" id="hkmap-sheet" aria-label="路線搜尋與到站時間">
        <button type="button" class="hkmap-handle-btn" id="hkmap-handle" aria-label="切換面板高度">
          <span class="hkmap-handle-bar" aria-hidden="true"></span>
        </button>

        <div class="hkmap-search-row">
          <input
            type="search"
            id="hkmap-search"
            class="hkmap-search-input"
            placeholder="搜尋港鐵、九巴、城巴、「火炭 金鐘」…"
            autocomplete="off"
          />
          <button type="button" class="hkmap-clear-btn" id="hkmap-search-clear" hidden aria-label="清除搜尋">✕</button>
        </div>

        <div class="hkmap-search-results" id="hkmap-search-results" hidden></div>

        <div class="hkmap-chips" id="hkmap-chips"></div>

        <div class="hkmap-detail" id="hkmap-detail" hidden></div>
      </section>
    </div>
  `;

  const stageEl = root.querySelector(".hkmap-stage");
  const canvasEl = root.querySelector("#hkmap-canvas");
  const weatherPill = root.querySelector("#hkmap-weather-pill");
  const stylePill = root.querySelector("#hkmap-style-pill");
  const aerialCredit = root.querySelector("#hkmap-aerial-credit");
  const layersBtn = root.querySelector("#hkmap-layers-btn");
  const gpsBtn = root.querySelector("#hkmap-gps-btn");
  const popoverEl = root.querySelector("#hkmap-popover");
  const sheetEl = root.querySelector("#hkmap-sheet");
  const handleEl = root.querySelector("#hkmap-handle");
  const searchInput = root.querySelector("#hkmap-search");
  const searchClear = root.querySelector("#hkmap-search-clear");
  const searchResultsEl = root.querySelector("#hkmap-search-results");
  const chipsEl = root.querySelector("#hkmap-chips");
  const detailEl = root.querySelector("#hkmap-detail");

  const setSheetStage = (next) => {
    sheetStage = next;
    stageEl.dataset.stage = next;
  };

  const clearEtaTimer = () => {
    if (etaTimer) {
      window.clearInterval(etaTimer);
      etaTimer = 0;
    }
  };

  const scheduleEtaRefresh = () => {
    clearEtaTimer();
    if (!visible || !active || (active.type !== "mtr" && active.type !== "kmb" && active.type !== "ctb")) return;
    const ms = prefs.powerSave ? 45000 : 20000;
    etaTimer = window.setInterval(() => {
      if (visible && !document.hidden) refreshActiveEta({ silent: true });
    }, ms);
  };

  const cameraMove = (opts) => {
    if (!map) return;
    if (prefs.powerSave) map.jumpTo(opts);
    else map.easeTo({ duration: 550, ...opts });
  };

  /* ---------- 3D Buildings Layer ---------- */

  const sync3DBuildings = () => {
    if (!map || !map.isStyleLoaded()) return;
    const layerId = "hkmap-3d-buildings";
    const want3d = prefs.buildings3d && !prefs.powerSave && currentStyleResolved !== "aerial";
    const existing = map.getLayer(layerId);

    if (!want3d) {
      if (existing) map.removeLayer(layerId);
      if (map.getPitch() > 0) cameraMove({ pitch: 0 });
      return;
    }

    if (!existing) {
      const style = map.getStyle();
      const vecSrcEntry = Object.entries(style?.sources || {}).find(([, s]) => s.type === "vector");
      if (!vecSrcEntry) return;
      const [sourceId] = vecSrcEntry;
      const isNight = currentStyleResolved === "night";
      const labelLayerId = (style.layers || []).find((l) => l.type === "symbol" && l.layout?.["text-field"])?.id;
      try {
        map.addLayer(
          {
            id: layerId,
            source: sourceId,
            "source-layer": "building",
            type: "fill-extrusion",
            minzoom: 14.5,
            paint: {
              "fill-extrusion-color": isNight ? "#2a3946" : "#d8cfc2",
              "fill-extrusion-height": ["coalesce", ["get", "render_height"], 18],
              "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
              "fill-extrusion-opacity": isNight ? 0.72 : 0.78,
            },
          },
          labelLayerId
        );
      } catch {
        /* style may not expose building source-layer */
      }
    }

    if (map.getZoom() >= 14.5 && map.getPitch() < 25) {
      cameraMove({ pitch: 40 });
    }
  };

  /* ---------- Route GeoJSON Overlay (Line + Stops) ---------- */

  const ROUTE_SRC = "hkmap-route-src";
  const STOPS_SRC = "hkmap-stops-src";

  const paintRouteOnMap = () => {
    if (!map || !map.isStyleLoaded()) return;
    const coords = activeStops.map((s) => [s.lng, s.lat]);
    const color =
      active?.type === "mtr"
        ? active.color || "#53B7E8"
        : active?.type === "kmb"
          ? "#d83b68"
          : active?.type === "ctb"
            ? "#e29d18"
            : "#5fbf95";

    const lineGeo = {
      type: "FeatureCollection",
      features:
        coords.length >= 2
          ? [
              {
                type: "Feature",
                geometry: { type: "LineString", coordinates: coords },
                properties: { color },
              },
            ]
          : [],
    };

    const stopsGeo = {
      type: "FeatureCollection",
      features: activeStops.map((s) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [s.lng, s.lat] },
        properties: {
          stopId: s.stopId,
          seq: s.seq,
          nameTc: s.nameTc,
          selected: s.stopId === activeStopId ? 1 : 0,
        },
      })),
    };

    if (map.getSource(ROUTE_SRC)) {
      map.getSource(ROUTE_SRC).setData(lineGeo);
    } else {
      map.addSource(ROUTE_SRC, { type: "geojson", data: lineGeo });
      map.addLayer({
        id: "hkmap-route-casing",
        type: "line",
        source: ROUTE_SRC,
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#0b1218", "line-width": 8, "line-opacity": 0.65 },
      });
      map.addLayer({
        id: "hkmap-route-line",
        type: "line",
        source: ROUTE_SRC,
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": color, "line-width": 4.5 },
      });
    }
    if (map.getLayer("hkmap-route-line")) {
      map.setPaintProperty("hkmap-route-line", "line-color", color);
    }

    if (map.getSource(STOPS_SRC)) {
      map.getSource(STOPS_SRC).setData(stopsGeo);
    } else {
      map.addSource(STOPS_SRC, { type: "geojson", data: stopsGeo });
      map.addLayer({
        id: "hkmap-stops-circle",
        type: "circle",
        source: STOPS_SRC,
        paint: {
          "circle-radius": ["case", ["==", ["get", "selected"], 1], 9, 5.5],
          "circle-color": ["case", ["==", ["get", "selected"], 1], "#ffffff", color],
          "circle-stroke-color": ["case", ["==", ["get", "selected"], 1], color, "#ffffff"],
          "circle-stroke-width": ["case", ["==", ["get", "selected"], 1], 3.5, 2],
        },
      });
      map.addLayer({
        id: "hkmap-stops-label",
        type: "symbol",
        source: STOPS_SRC,
        minzoom: 13.2,
        layout: {
          "text-field": ["get", "nameTc"],
          "text-size": 11,
          "text-offset": [0, 1.35],
          "text-anchor": "top",
          "text-optional": true,
        },
        paint: {
          "text-color": currentStyleResolved === "day" ? "#10201a" : "#f2f7f4",
          "text-halo-color": currentStyleResolved === "day" ? "#ffffff" : "#0b1218",
          "text-halo-width": 1.6,
        },
      });
      map.on("click", "hkmap-stops-circle", (e) => {
        const feat = e.features?.[0];
        const stopId = feat?.properties?.stopId;
        if (stopId) selectStop(stopId, { center: false });
      });
      map.on("mouseenter", "hkmap-stops-circle", () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", "hkmap-stops-circle", () => {
        map.getCanvas().style.cursor = "";
      });
    }
  };

  const fitActiveRouteBounds = () => {
    if (!map || !activeStops.length) return;
    if (activeStopId) {
      const target = activeStops.find((s) => s.stopId === activeStopId);
      if (target) {
        cameraMove({
          center: [target.lng, target.lat],
          zoom: Math.max(map.getZoom(), 14.2),
          pitch: prefs.buildings3d && !prefs.powerSave && currentStyleResolved !== "aerial" ? 40 : 0,
        });
        return;
      }
    }
    const bounds = new maplibregl.LngLatBounds();
    for (const s of activeStops) bounds.extend([s.lng, s.lat]);
    map.fitBounds(bounds, {
      padding: { top: 76, left: 36, right: 36, bottom: Math.round(window.innerHeight * 0.42) },
      maxZoom: 15,
      duration: prefs.powerSave ? 0 : 600,
    });
  };

  /* ---------- Weather Markers ---------- */

  const clearMarkers = (list) => {
    for (const m of list) m.remove();
    list.length = 0;
  };

  const paintTempMarkers = () => {
    clearMarkers(tempMarkers);
    if (!map || !prefs.layers.temps || !weatherData?.temps?.length) return;
    for (const t of weatherData.temps) {
      const el = document.createElement("div");
      el.className = "hkmap-temp-pin";
      el.textContent = `${t.place.replace("香港天文台", "尖沙咀").replace("元朗公園", "元朗").replace("荃灣城門谷", "荃灣")} ${t.value}°`;
      const mk = new maplibregl.Marker({ element: el, anchor: "center" }).setLngLat([t.lng, t.lat]).addTo(map);
      tempMarkers.push(mk);
    }
  };

  const paintWeatherPill = () => {
    if (!weatherData) {
      weatherPill.innerHTML = `<span>🌤️ 天氣暫無資料</span>`;
      return;
    }
    const warn = weatherData.warnings?.[0] ? `<span class="hkmap-warn-tag">⚠️ ${escapeHtml(weatherData.warnings[0])}</span>` : "";
    const hum = weatherData.humidity != null ? ` · 濕度 ${weatherData.humidity}%` : "";
    weatherPill.innerHTML = `<span>🌡️ ${escapeHtml(weatherData.headline)}${escapeHtml(hum)}</span>${warn}`;
  };

  const refreshWeather = async ({ force = false } = {}) => {
    try {
      weatherData = await loadMapWeather({ force });
      paintWeatherPill();
      paintTempMarkers();
    } catch {
      weatherPill.innerHTML = `<span>🌤️ 天氣連線失敗</span>`;
    }
  };

  /* ---------- Hospital Authority A&E Layer ---------- */

  const paintAedMarkers = () => {
    clearMarkers(aedMarkers);
    if (!map || !prefs.layers.aed || !aedData?.items?.length) return;
    for (const h of aedData.items) {
      if (h.lng == null || h.lat == null) continue;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `hkmap-aed-pin is-${h.severity}`;
      btn.innerHTML = `<span class="hkmap-aed-badge">醫</span><span class="hkmap-aed-time">${escapeHtml(h.primaryWait)}</span>`;
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        openAedDetail(h);
      });
      const mk = new maplibregl.Marker({ element: btn, anchor: "bottom" }).setLngLat([h.lng, h.lat]).addTo(map);
      aedMarkers.push(mk);
    }
  };

  const ensureAedLoaded = async ({ force = false } = {}) => {
    try {
      aedData = await loadAedWaitTimes({ force });
      paintAedMarkers();
    } catch {
      showToast("醫管局急症室資料暫時未能載入");
    }
  };

  const openAedDetail = async (selectedHospital = null) => {
    clearEtaTimer();
    if (!prefs.layers.aed) {
      prefs = saveMapPrefs({ ...prefs, layers: { ...prefs.layers, aed: true } });
    }
    if (!aedData) await ensureAedLoaded();
    else paintAedMarkers();

    active = { type: "aed", hospitalName: selectedHospital?.name || null };
    activeStops = [];
    activeStopId = null;
    paintRouteOnMap();

    if (selectedHospital?.lng != null && selectedHospital?.lat != null) {
      cameraMove({ center: [selectedHospital.lng, selectedHospital.lat], zoom: Math.max(map?.getZoom() || 12, 13.5) });
    }

    setSheetStage("half");
    paintDetail();
    paintPopover();
  };

  /* ---------- Traffic Snapshot Cameras Layer (Opt-in Only) ---------- */

  const paintCameraMarkers = () => {
    clearMarkers(camMarkers);
    if (!map || !prefs.layers.cameras) return;
    const list =
      activeRouteCameras.length
        ? activeRouteCameras
        : allCameras.slice(0, 24);
    for (const cam of list) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "hkmap-cam-pin";
      btn.title = cam.desc;
      btn.textContent = "📷";
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        openCameraDetail(cam);
      });
      const mk = new maplibregl.Marker({ element: btn, anchor: "center" }).setLngLat([cam.lng, cam.lat]).addTo(map);
      camMarkers.push(mk);
    }
  };

  const syncRouteCameras = async () => {
    if (!prefs.layers.cameras) {
      activeRouteCameras = [];
      paintCameraMarkers();
      return;
    }
    if (!allCameras.length) allCameras = await loadTdCameras();
    if (activeStops.length && (active?.type === "kmb" || active?.type === "ctb")) {
      activeRouteCameras = filterCamerasAlongCoords(
        allCameras,
        activeStops.map((s) => [s.lng, s.lat]),
        500,
        14
      );
    } else {
      activeRouteCameras = [];
    }
    paintCameraMarkers();
  };

  const openCameraDetail = (cam) => {
    clearEtaTimer();
    active = { type: "camera", cam };
    cameraMove({ center: [cam.lng, cam.lat], zoom: Math.max(map?.getZoom() || 13, 14.5) });
    setSheetStage("half");
    paintDetail();
  };

  /* ---------- Active Route & Stop Selection ---------- */

  const selectStop = async (stopId, { center = true } = {}) => {
    activeStopId = stopId;
    paintRouteOnMap();
    if (center) {
      const target = activeStops.find((s) => s.stopId === stopId);
      if (target) cameraMove({ center: [target.lng, target.lat], zoom: Math.max(map?.getZoom() || 13, 14.6) });
    }
    await refreshActiveEta();
  };

  const refreshActiveEta = async ({ silent = false } = {}) => {
    if (!active) return;
    if (!silent) {
      activeEtaError = "";
      activeEtas = [];
      paintDetail();
    }
    try {
      if (active.type === "mtr") {
        const res = await loadMtrStationEtas(active.lineCode, activeStopId || active.sta, active.dir);
        activeEtas = res.rows;
        activeEtaMeta = `更新於 ${nowClock()} · ${res.delayed ? "⚠️ 列車延誤" : "港鐵即時"}`;
        activeEtaError = res.rows.length ? "" : res.reason || "暫無即將開出班次";
      } else if (active.type === "kmb" && activeStopId) {
        const rows = await loadKmbStopEtas(activeStopId, active.route, active.serviceType, active.dir);
        activeEtas = rows;
        activeEtaMeta = `更新於 ${nowClock()} · 九巴即時`;
        activeEtaError = rows.length ? "" : "暫無即將到站班次";
      } else if (active.type === "ctb" && activeStopId) {
        const rows = await loadCtbStopEtas(activeStopId, active.route, active.dir);
        activeEtas = rows;
        activeEtaMeta = `更新於 ${nowClock()} · 城巴即時`;
        activeEtaError = rows.length ? "" : "暫無即將到站班次";
      }
    } catch (err) {
      activeEtaError = `未能讀取到站時間（${err?.message || "連線逾時"}）`;
    }
    paintDetail();
  };

  const openTransitItem = async (item, { fromFav = false } = {}) => {
    searchResultsEl.hidden = true;
    searchInput.value = "";
    searchClear.hidden = true;
    clearEtaTimer();

    const dir = fromFav ? resolveCommuteDirection(item) : item.dir;
    active = { ...item, dir };
    activeStops = [];
    activeStopId = item.sta || item.stopId || null;
    activeEtas = [];
    activeEtaMeta = "載入路線站點中…";
    activeEtaError = "";
    setSheetStage("half");
    paintDetail();

    try {
      if (item.type === "mtr") {
        const geo = getMtrLineGeo(item.lineCode);
        if (!geo) throw new Error("找不到港鐵綫資料");
        active.lineName = geo.nameTc;
        active.color = geo.color;
        active.upLabel = geo.upLabel;
        active.downLabel = geo.downLabel;
        activeStops = dir === "UP" ? geo.stops : geo.stops.slice().reverse();
        activeStopId = activeStopId || activeStops[0]?.stopId || null;
      } else if (item.type === "kmb") {
        activeStops = await loadKmbRouteDetail(item.route, dir === "I" ? "I" : "O", item.serviceType || "1");
        if (!activeStops.length) throw new Error("呢個方向暫時冇站點資料");
        if (!activeStopId || !activeStops.some((s) => s.stopId === activeStopId)) {
          activeStopId = activeStops[0].stopId;
        }
      } else if (item.type === "ctb") {
        const ctbDir = dir === "inbound" || dir === "I" ? "inbound" : "outbound";
        active.dir = ctbDir;
        activeStops = await loadCtbRouteDetail(item.route, ctbDir);
        if (!activeStops.length) throw new Error("城巴呢個方向暫時冇站點資料");
        if (!activeStopId || !activeStops.some((s) => s.stopId === activeStopId)) {
          activeStopId = activeStops[0].stopId;
        }
      }

      paintRouteOnMap();
      fitActiveRouteBounds();
      await syncRouteCameras();
      await refreshActiveEta();
      scheduleEtaRefresh();
    } catch (err) {
      activeEtaMeta = "";
      activeEtaError = String(err?.message || "載入路線失敗");
      paintDetail();
    }
  };

  const swapActiveDirection = () => {
    if (!active) return;
    if (active.type === "mtr") {
      const nextDir = active.dir === "UP" ? "DOWN" : "UP";
      openTransitItem({ ...active, dir: nextDir, sta: activeStopId || active.sta });
    } else if (active.type === "kmb") {
      const nextDir = active.dir === "I" ? "O" : "I";
      openTransitItem({ ...active, dir: nextDir, stopId: null });
    } else if (active.type === "ctb") {
      const nextDir = active.dir === "inbound" ? "outbound" : "inbound";
      openTransitItem({ ...active, dir: nextDir, stopId: null });
    }
  };

  const closeActive = () => {
    clearEtaTimer();
    active = null;
    activeStops = [];
    activeStopId = null;
    activeEtas = [];
    activeRouteCameras = [];
    paintRouteOnMap();
    paintCameraMarkers();
    setSheetStage("peek");
    paintDetail();
  };

  /* ---------- Favorites & Quick Chips ---------- */

  const makeFavPayload = () => {
    if (!active) return null;
    if (active.type === "mtr") {
      const st = activeStops.find((s) => s.stopId === activeStopId);
      return {
        id: `mtr:${active.lineCode}:${activeStopId || active.sta}`,
        type: "mtr",
        lineCode: active.lineCode,
        lineName: active.lineName,
        color: active.color,
        sta: activeStopId || active.sta,
        staName: st?.nameTc || active.staName || active.sta,
        dir: active.dir,
        morningDir: active.dir,
        autoCommute: true,
        label: `${active.lineName} ${st?.nameTc || active.staName || active.sta}`,
      };
    }
    if (active.type === "kmb" || active.type === "ctb") {
      const st = activeStops.find((s) => s.stopId === activeStopId);
      const op = active.type === "kmb" ? "九巴" : "城巴";
      return {
        id: `${active.type}:${active.route}:${activeStopId || ""}`,
        type: active.type,
        route: active.route,
        serviceType: active.serviceType || "1",
        stopId: activeStopId || null,
        dir: active.dir,
        morningDir: active.dir,
        origTc: active.origTc || "",
        destTc: active.destTc || "",
        autoCommute: true,
        label: `${op} ${active.route}${st ? ` · ${st.nameTc}` : ""}`,
      };
    }
    return null;
  };

  const paintChips = () => {
    const evening = isEveningCommute();
    if (favs.length) {
      chipsEl.innerHTML = favs
        .map((f) => {
          const badge = f.autoCommute ? (evening ? "🌙" : "☀") : "★";
          const dotColor = f.type === "mtr" ? f.color || "#53B7E8" : f.type === "kmb" ? "#d83b68" : "#e29d18";
          return `<button type="button" class="hkmap-chip" data-fav-id="${escapeHtml(f.id)}"><span class="hkmap-chip-dot" style="background:${dotColor}"></span>${badge} ${escapeHtml(f.label)}</button>`;
        })
        .join("");
      return;
    }

    chipsEl.innerHTML = `
      <button type="button" class="hkmap-chip" data-quick="eal-adm"><span class="hkmap-chip-dot" style="background:#53B7E8"></span>東鐵綫 · 金鐘</button>
      <button type="button" class="hkmap-chip" data-quick="kmb-1"><span class="hkmap-chip-dot" style="background:#d83b68"></span>九巴 1</button>
      <button type="button" class="hkmap-chip" data-quick="ctb-969"><span class="hkmap-chip-dot" style="background:#e29d18"></span>城巴 969</button>
      <button type="button" class="hkmap-chip" data-quick="aed"><span class="hkmap-chip-dot" style="background:#e05a47"></span>🏥 急症室輪候</button>
    `;
  };

  /* ---------- Bottom Sheet Detail Renderer ---------- */

  const paintDetail = () => {
    if (!active) {
      detailEl.hidden = true;
      detailEl.innerHTML = "";
      return;
    }
    detailEl.hidden = false;

    if (active.type === "aed") {
      const items = aedData?.items || [];
      const selected = active.hospitalName ? items.find((h) => h.name === active.hospitalName) : null;
      const ordered = selected ? [selected, ...items.filter((h) => h.name !== selected.name)] : items;
      detailEl.innerHTML = `
        <div class="hkmap-det-head">
          <div class="hkmap-det-title-wrap">
            <span class="hkmap-op-badge is-aed">急症室</span>
            <strong class="hkmap-det-title">醫管局急症室輪候</strong>
          </div>
          <div class="hkmap-det-actions">
            <button type="button" class="hkmap-icon-btn" data-aed-refresh aria-label="更新急症室時間">↻</button>
            <button type="button" class="hkmap-icon-btn" data-det-close aria-label="關閉">✕</button>
          </div>
        </div>
        <p class="hkmap-det-meta">更新：${escapeHtml(aedData?.updateTime || "—")} · 次緊急／非緊急參考等候時間</p>
        <div class="hkmap-stop-list">
          ${ordered
            .map(
              (h) => `
            <button type="button" class="hkmap-stop-row ${h.name === active.hospitalName ? "is-selected" : ""}" data-aed-focus="${escapeHtml(h.name)}">
              <span class="hkmap-stop-name">${escapeHtml(h.name)}${h.district ? ` <small class="muted">(${escapeHtml(h.district)})</small>` : ""}</span>
              <span class="hkmap-aed-pill is-${h.severity}">${escapeHtml(h.primaryWait)}</span>
            </button>`
            )
            .join("")}
        </div>
      `;
      return;
    }

    if (active.type === "camera") {
      const cam = active.cam;
      const imgUrl = camSnapshotUrl(cam.url);
      detailEl.innerHTML = `
        <div class="hkmap-det-head">
          <div class="hkmap-det-title-wrap">
            <span class="hkmap-op-badge is-cam">快拍</span>
            <strong class="hkmap-det-title">${escapeHtml(cam.desc)}</strong>
          </div>
          <div class="hkmap-det-actions">
            <button type="button" class="hkmap-icon-btn" data-cam-refresh aria-label="重新整理快拍">↻</button>
            <button type="button" class="hkmap-icon-btn" data-det-close aria-label="關閉">✕</button>
          </div>
        </div>
        <p class="hkmap-det-meta">${escapeHtml(cam.region ? `${cam.region} · ` : "")}運輸署公開路況相（約每 2 分鐘更新）</p>
        <div class="hkmap-cam-box">
          <img class="hkmap-cam-img" src="${escapeHtml(imgUrl)}" alt="${escapeHtml(cam.desc)}" loading="lazy" />
        </div>
      `;
      return;
    }

    // Transit route (MTR / KMB / CTB)
    const favPayload = makeFavPayload();
    const savedFav = favPayload ? favs.find((f) => f.id === favPayload.id) : null;
    const isSaved = Boolean(savedFav);
    const curStop = activeStops.find((s) => s.stopId === activeStopId);

    const badgeText = active.type === "mtr" ? active.lineName : active.type === "kmb" ? `九巴 ${active.route}` : `城巴 ${active.route}`;
    const badgeBg = active.type === "mtr" ? active.color : active.type === "kmb" ? "#d83b68" : "#d99212";
    const dirDesc =
      active.type === "mtr"
        ? active.dir === "UP"
          ? active.upLabel
          : active.downLabel
        : active.type === "kmb"
          ? active.dir === "I"
            ? `往 ${active.origTc || "回程"}`
            : `往 ${active.destTc || "去程"}`
          : active.dir === "inbound"
            ? `往 ${active.origTc || "回程"}`
            : `往 ${active.destTc || "去程"}`;

    const etaHtml = activeEtas.length
      ? `<div class="hkmap-eta-row">${activeEtas
          .map(
            (e, idx) => `
          <div class="hkmap-eta-card ${idx === 0 ? "is-next" : ""}">
            <strong class="hkmap-eta-min">${escapeHtml(e.label)}</strong>
            <span class="hkmap-eta-sub">${escapeHtml(
              [e.plat, e.dest ? `往${e.dest}` : "", e.clock, e.remark].filter(Boolean).join(" · ") || "實時班次"
            )}</span>
          </div>`
          )
          .join("")}</div>`
      : `<p class="hkmap-eta-empty">${escapeHtml(activeEtaError || "載入班次中…")}</p>`;

    const camBar =
      active.type !== "mtr" && prefs.layers.cameras
        ? `<div class="hkmap-cam-strip">
            <span>📷 沿途快拍：${activeRouteCameras.length ? `搵到 ${activeRouteCameras.length} 個鏡頭（點地圖 📷 睇相）` : "此路線附近未有公開快拍鏡頭"}</span>
          </div>`
        : "";

    detailEl.innerHTML = `
      <div class="hkmap-det-head">
        <div class="hkmap-det-title-wrap">
          <span class="hkmap-op-badge" style="background:${badgeBg}">${escapeHtml(badgeText)}</span>
          <div>
            <strong class="hkmap-det-title">${escapeHtml(curStop?.nameTc || active.staName || badgeText)}</strong>
            <div class="hkmap-det-sub">${escapeHtml(dirDesc || "")}</div>
          </div>
        </div>
        <div class="hkmap-det-actions">
          <button type="button" class="hkmap-icon-btn" data-det-swap title="切換相反方向" aria-label="切換方向">⇄</button>
          <button type="button" class="hkmap-icon-btn ${isSaved ? "is-on" : ""}" data-det-fav title="收藏路線" aria-label="收藏">${isSaved ? "★" : "☆"}</button>
          <button type="button" class="hkmap-icon-btn" data-det-refresh title="重新整理班次" aria-label="更新">↻</button>
          <button type="button" class="hkmap-icon-btn" data-det-close aria-label="關閉">✕</button>
        </div>
      </div>
      <div class="hkmap-det-meta-row">
        <span class="hkmap-det-meta">${escapeHtml(activeEtaMeta || "")}</span>
        ${
          isSaved
            ? `<button type="button" class="hkmap-auto-dir-btn ${savedFav.autoCommute ? "is-on" : ""}" data-toggle-autodir>
                ${savedFav.autoCommute ? "☀/🌙 自動換方向：開" : "自動換方向：關"}
              </button>`
            : ""
        }
      </div>
      ${etaHtml}
      ${camBar}
      <div class="hkmap-stop-list">
        ${activeStops
          .map(
            (s) => `
          <button type="button" class="hkmap-stop-row ${s.stopId === activeStopId ? "is-selected" : ""}" data-stop-id="${escapeHtml(s.stopId)}">
            <span class="hkmap-stop-seq">${String(s.seq).padStart(2, "0")}</span>
            <span class="hkmap-stop-name">${escapeHtml(s.nameTc)}</span>
          </button>`
          )
          .join("")}
      </div>
    `;
  };

  /* ---------- Layer Control Popover ---------- */

  const paintPopover = () => {
    popoverEl.hidden = !popoverOpen;
    layersBtn.setAttribute("aria-expanded", popoverOpen ? "true" : "false");
    if (!popoverOpen) return;
    popoverEl.innerHTML = `
      <div class="hkmap-pop-head">
        <strong>圖層與效能設定</strong>
        <button type="button" class="hkmap-icon-btn" data-pop-close aria-label="關閉圖層">✕</button>
      </div>
      <div class="hkmap-pop-grid">
        <button type="button" class="hkmap-pop-pill ${prefs.layers.temps ? "is-on" : ""}" data-layer="temps">🌡️ 分區氣溫</button>
        <button type="button" class="hkmap-pop-pill ${prefs.layers.aed ? "is-on" : ""}" data-layer="aed">🏥 急症室輪候</button>
        <button type="button" class="hkmap-pop-pill ${prefs.layers.cameras ? "is-on" : ""}" data-layer="cameras">📷 沿途快拍</button>
        <button type="button" class="hkmap-pop-pill ${prefs.buildings3d && !prefs.powerSave ? "is-on" : ""}" data-pref="buildings3d">🏢 3D 建築物</button>
        <button type="button" class="hkmap-pop-pill ${prefs.powerSave ? "is-on" : ""}" data-pref="powerSave">🔋 省電模式</button>
        <button type="button" class="hkmap-pop-pill" data-action="reset-pitch">🧭 回復俯視</button>
      </div>
      <div class="hkmap-pop-foot">
        <span class="muted">單手按鈕位置</span>
        <div class="hkmap-hand-seg">
          <button type="button" class="hkmap-hand-btn ${prefs.handSide === "left" ? "is-on" : ""}" data-hand-side="left">靠左</button>
          <button type="button" class="hkmap-hand-btn ${prefs.handSide === "right" ? "is-on" : ""}" data-hand-side="right">靠右</button>
        </div>
      </div>
    `;
  };

  /* ---------- Map Initialization & Style Switching ---------- */

  const applyMapStyle = () => {
    const resolved = resolveAutoMapTheme(prefs.styleMode);
    aerialCredit.hidden = resolved !== "aerial";
    stylePill.textContent = STYLE_CYCLE.find((s) => s.id === prefs.styleMode)?.label || "🔄 自動";
    if (!map || resolved === currentStyleResolved) return;
    currentStyleResolved = resolved;
    const styleArg = resolved === "aerial" ? aerialStyleSpec() : STYLE_URLS[resolved];
    map.setStyle(styleArg);
  };

  const initMap = () => {
    if (map) return;
    currentStyleResolved = resolveAutoMapTheme(prefs.styleMode);
    aerialCredit.hidden = currentStyleResolved !== "aerial";
    const styleArg = currentStyleResolved === "aerial" ? aerialStyleSpec() : STYLE_URLS[currentStyleResolved];

    map = new maplibregl.Map({
      container: canvasEl,
      style: styleArg,
      center: HK_CENTER,
      zoom: 11.4,
      minZoom: 9.5,
      maxZoom: 19,
      attributionControl: { compact: true },
    });

    map.on("style.load", () => {
      sync3DBuildings();
      paintRouteOnMap();
      paintTempMarkers();
      paintAedMarkers();
      paintCameraMarkers();
    });

    map.on("zoomend", () => {
      if (prefs.buildings3d && !prefs.powerSave && currentStyleResolved !== "aerial") {
        if (map.getZoom() >= 15.2 && map.getPitch() < 20) cameraMove({ pitch: 40 });
      }
    });

    map.on("click", () => {
      if (popoverOpen) {
        popoverOpen = false;
        paintPopover();
      }
      if (!searchResultsEl.hidden) searchResultsEl.hidden = true;
    });
  };

  /* ---------- Unified Search ---------- */

  const ensureCatalogs = async () => {
    if (catalogsLoaded || catalogsLoading) return;
    catalogsLoading = true;
    try {
      const [kmb, ctb] = await Promise.allSettled([getKmbRoutesCached(), getCtbRoutesCached()]);
      if (kmb.status === "fulfilled") kmbRoutes = kmb.value;
      if (ctb.status === "fulfilled") ctbRoutes = ctb.value;
      catalogsLoaded = true;
    } finally {
      catalogsLoading = false;
    }
  };

  let searchTimer = 0;
  const runSearch = () => {
    const q = searchInput.value.trim();
    searchClear.hidden = !q;
    if (!q) {
      searchResultsEl.hidden = true;
      searchResultsEl.innerHTML = "";
      return;
    }
    const hits = searchTransitUnified(q, { kmbRoutes, ctbRoutes, mtrLines: MTR_LINES }, 16);
    searchResultsEl.hidden = false;
    if (!hits.length) {
      searchResultsEl.innerHTML = `<p class="hkmap-search-empty">${catalogsLoading ? "載入九巴／城巴路線表中…" : "搵唔到相關車站或巴士線"}</p>`;
      return;
    }
    searchResultsEl.innerHTML = hits
      .map((h, i) => {
        const tag = h.type === "mtr" ? "港鐵" : h.type === "kmb" ? "九巴" : "城巴";
        const bg = h.type === "mtr" ? h.color : h.type === "kmb" ? "#d83b68" : "#d99212";
        return `
          <button type="button" class="hkmap-search-item" data-hit-idx="${i}">
            <span class="hkmap-op-badge" style="background:${bg}">${tag}</span>
            <span class="hkmap-search-txt">
              <strong>${escapeHtml(h.title)}</strong>
              <small>${escapeHtml(h.subtitle)}</small>
            </span>
          </button>`;
      })
      .join("");
    searchResultsEl._hits = hits;
  };

  /* ---------- Event Wiring ---------- */

  weatherPill.addEventListener("click", () => {
    refreshWeather({ force: true });
    showToast("已重新整理天文台分區氣溫");
  });

  stylePill.addEventListener("click", () => {
    const idx = STYLE_CYCLE.findIndex((s) => s.id === prefs.styleMode);
    const next = STYLE_CYCLE[(idx + 1) % STYLE_CYCLE.length];
    prefs = saveMapPrefs({ ...prefs, styleMode: next.id });
    applyMapStyle();
    onStatus?.(`地圖外觀：${next.label}`);
  });

  layersBtn.addEventListener("click", () => {
    popoverOpen = !popoverOpen;
    paintPopover();
  });

  gpsBtn.addEventListener("click", () => {
    if (!navigator.geolocation) {
      showToast("此瀏覽器唔支援定位");
      return;
    }
    onStatus?.("定位中…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lng = pos.coords.longitude;
        const lat = pos.coords.latitude;
        if (userMarker) userMarker.remove();
        const dot = document.createElement("div");
        dot.className = "hkmap-user-dot";
        userMarker = new maplibregl.Marker({ element: dot, anchor: "center" }).setLngLat([lng, lat]).addTo(map);
        cameraMove({ center: [lng, lat], zoom: 15.2 });
        onStatus?.("已移至目前位置");
      },
      () => showToast("未能取得定位，請檢查瀏覽器位置權限"),
      { enableHighAccuracy: false, timeout: 8000 }
    );
  });

  popoverEl.addEventListener("click", async (e) => {
    if (e.target.closest("[data-pop-close]")) {
      popoverOpen = false;
      paintPopover();
      return;
    }
    const layerBtn = e.target.closest("[data-layer]");
    if (layerBtn) {
      const k = layerBtn.dataset.layer;
      const nextOn = !prefs.layers[k];
      prefs = saveMapPrefs({ ...prefs, layers: { ...prefs.layers, [k]: nextOn } });
      paintPopover();
      if (k === "temps") paintTempMarkers();
      if (k === "aed") {
        if (nextOn) await ensureAedLoaded();
        else paintAedMarkers();
      }
      if (k === "cameras") {
        await syncRouteCameras();
        if (active && active.type !== "mtr" && active.type !== "aed" && active.type !== "camera") paintDetail();
      }
      return;
    }
    const prefBtn = e.target.closest("[data-pref]");
    if (prefBtn) {
      const k = prefBtn.dataset.pref;
      if (k === "buildings3d") {
        const next3d = !prefs.buildings3d;
        prefs = saveMapPrefs({ ...prefs, buildings3d: next3d, powerSave: next3d ? false : prefs.powerSave });
        sync3DBuildings();
      } else if (k === "powerSave") {
        const nextPs = !prefs.powerSave;
        prefs = saveMapPrefs({ ...prefs, powerSave: nextPs, buildings3d: nextPs ? false : prefs.buildings3d });
        sync3DBuildings();
        scheduleEtaRefresh();
      }
      paintPopover();
      return;
    }
    if (e.target.closest('[data-action="reset-pitch"]')) {
      cameraMove({ pitch: 0, bearing: 0 });
      popoverOpen = false;
      paintPopover();
      return;
    }
    const handBtn = e.target.closest("[data-hand-side]");
    if (handBtn) {
      prefs = saveMapPrefs({ ...prefs, handSide: handBtn.dataset.handSide });
      stageEl.dataset.hand = prefs.handSide;
      paintPopover();
    }
  });

  // 3-stage bottom sheet tap + touch drag on handle
  handleEl.addEventListener("click", () => {
    const order = active ? ["peek", "half", "full"] : ["peek", "half"];
    const next = order[(order.indexOf(sheetStage) + 1) % order.length];
    setSheetStage(next);
  });

  let dragStartY = null;
  handleEl.addEventListener(
    "touchstart",
    (e) => {
      dragStartY = e.touches[0]?.clientY ?? null;
    },
    { passive: true }
  );
  handleEl.addEventListener(
    "touchend",
    (e) => {
      if (dragStartY == null) return;
      const dy = (e.changedTouches[0]?.clientY ?? dragStartY) - dragStartY;
      dragStartY = null;
      if (Math.abs(dy) < 28) return;
      if (dy < 0) setSheetStage(sheetStage === "peek" ? "half" : "full");
      else setSheetStage(sheetStage === "full" ? "half" : "peek");
    },
    { passive: true }
  );

  searchInput.addEventListener("focus", () => {
    ensureCatalogs().then(() => {
      if (searchInput.value.trim()) runSearch();
    });
    if (sheetStage === "peek") setSheetStage("half");
  });

  searchInput.addEventListener("input", () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(runSearch, 120);
  });

  searchClear.addEventListener("click", () => {
    searchInput.value = "";
    runSearch();
  });

  searchResultsEl.addEventListener("click", (e) => {
    const itemBtn = e.target.closest("[data-hit-idx]");
    if (!itemBtn) return;
    const hit = searchResultsEl._hits?.[Number(itemBtn.dataset.hitIdx)];
    if (hit) openTransitItem(hit);
  });

  chipsEl.addEventListener("click", (e) => {
    const favBtn = e.target.closest("[data-fav-id]");
    if (favBtn) {
      const fav = favs.find((f) => f.id === favBtn.dataset.favId);
      if (fav) openTransitItem(fav, { fromFav: true });
      return;
    }
    const quick = e.target.closest("[data-quick]")?.dataset.quick;
    if (!quick) return;
    if (quick === "eal-adm") openTransitItem({ type: "mtr", lineCode: "EAL", sta: "ADM", staName: "金鐘", dir: "UP" });
    else if (quick === "kmb-1") openTransitItem({ type: "kmb", route: "1", serviceType: "1", dir: "O", origTc: "竹園邨", destTc: "尖沙咀碼頭" });
    else if (quick === "ctb-969") openTransitItem({ type: "ctb", route: "969", dir: "outbound", origTc: "天水圍市中心", destTc: "銅鑼灣（摩頓台）" });
    else if (quick === "aed") openAedDetail();
  });

  detailEl.addEventListener("click", (e) => {
    if (e.target.closest("[data-det-close]")) {
      closeActive();
      return;
    }
    if (e.target.closest("[data-det-swap]")) {
      swapActiveDirection();
      return;
    }
    if (e.target.closest("[data-det-refresh]")) {
      refreshActiveEta();
      return;
    }
    if (e.target.closest("[data-aed-refresh]")) {
      ensureAedLoaded({ force: true }).then(() => paintDetail());
      return;
    }
    if (e.target.closest("[data-cam-refresh]")) {
      paintDetail();
      return;
    }
    const aedFocus = e.target.closest("[data-aed-focus]");
    if (aedFocus) {
      const h = aedData?.items?.find((x) => x.name === aedFocus.dataset.aedFocus);
      if (h) openAedDetail(h);
      return;
    }
    if (e.target.closest("[data-det-fav]")) {
      const payload = makeFavPayload();
      if (!payload) return;
      const res = toggleMapFav(payload);
      favs = res.favs;
      paintChips();
      paintDetail();
      showToast(res.saved ? "已收藏到地圖常用路線（預設支援早晚自動換方向）" : "已移除地圖收藏");
      return;
    }
    if (e.target.closest("[data-toggle-autodir]")) {
      const payload = makeFavPayload();
      if (!payload) return;
      favs = saveMapFavs(
        favs.map((f) => (f.id === payload.id ? { ...f, autoCommute: !f.autoCommute } : f))
      );
      paintChips();
      paintDetail();
      return;
    }
    const stopBtn = e.target.closest("[data-stop-id]");
    if (stopBtn) {
      selectStop(stopBtn.dataset.stopId, { center: true });
    }
  });

  /* ---------- Lifecycle API ---------- */

  const start = () => {
    if (started) return;
    started = true;
    visible = true;
    paintChips();
    initMap();
    refreshWeather();
    if (prefs.layers.aed) ensureAedLoaded();
    if (prefs.layers.cameras) syncRouteCameras();
    ensureCatalogs();
  };

  const onShow = () => {
    visible = true;
    if (!started) {
      start();
    } else if (map) {
      requestAnimationFrame(() => map.resize());
      scheduleEtaRefresh();
    }
  };

  const onHide = () => {
    visible = false;
    clearEtaTimer();
  };

  const reloadPrefs = () => {
    prefs = loadMapPrefs();
    favs = loadMapFavs();
    stageEl.dataset.hand = prefs.handSide;
    paintChips();
    applyMapStyle();
    sync3DBuildings();
    paintTempMarkers();
    if (prefs.layers.aed) ensureAedLoaded();
    else paintAedMarkers();
    syncRouteCameras();
    paintPopover();
  };

  return { start, onShow, onHide, reloadPrefs };
}
