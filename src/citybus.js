import { escapeHtml } from "./escapeHtml.js";
import { loadPins, savePins, subscribePins, MAX_PINS } from "./transitStore.js";
import { freshnessBarHtml, freshnessLabel, makeRefreshController } from "./transitUi.js";
import { showToast } from "./toast.js";
import {
  loadCommute,
  getItemScene,
  cycleItemScene,
  matchesScene,
  sceneTagLabel,
  subscribeCommute,
  setCommuteScene,
} from "./commuteStore.js";

const CTB = "https://rt.data.gov.hk/v2/transport/citybus";
const DIRS = [
  { id: "outbound", dir: "O", label: "去程" },
  { id: "inbound", dir: "I", label: "回程" },
];

async function loadJson(url) {
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) {
      let message = `HTTP ${res.status}`;
      try {
        const body = await res.json();
        if (body && (body.message || body.msg)) message = String(body.message || body.msg);
      } catch {
        /* keep the status line */
      }
      return { ok: false, message, data: null };
    }
    return { ok: true, message: "", data: await res.json() };
  } catch (err) {
    return { ok: false, message: String(err?.message || "連線失敗"), data: null };
  }
}

let routeCache = null;
const stopNames = new Map();
const inFlightStops = new Map();

async function loadRoutes() {
  if (routeCache) return { ok: true, routes: routeCache, message: "" };
  const res = await loadJson(`${CTB}/route/CTB`);
  if (!res.ok) return { ok: false, routes: [], message: res.message };
  routeCache = Array.isArray(res.data?.data) ? res.data.data : [];
  return { ok: true, routes: routeCache, message: "" };
}

async function stopName(stopId) {
  if (stopNames.has(stopId)) return stopNames.get(stopId);
  if (inFlightStops.has(stopId)) return inFlightStops.get(stopId);
  const promise = loadJson(`${CTB}/stop/${encodeURIComponent(stopId)}`)
    .then((res) => {
      if (res.ok) {
        const name = String(res.data?.data?.name_tc || stopId);
        stopNames.set(stopId, name);
        return name;
      }
      return String(stopId);
    })
    .finally(() => {
      inFlightStops.delete(stopId);
    });
  inFlightStops.set(stopId, promise);
  return promise;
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
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => worker())
  );
  return out;
}

function etaLine(row) {
  const remark = String(row?.rmk_tc || "").trim();
  const stamp = Date.parse(row?.eta || "");
  if (!Number.isFinite(stamp)) return remark || "暫無班次";
  const mins = Math.max(0, Math.round((stamp - Date.now()) / 60000));
  return remark ? `${mins} 分鐘 · ${remark}` : `${mins} 分鐘`;
}

async function etasFor(stop, route, dir) {
  const url = `${CTB}/eta/CTB/${encodeURIComponent(stop)}/${encodeURIComponent(route)}`;
  const res = await loadJson(url);
  if (!res.ok) return { ok: false, rows: [], message: res.message };
  const now = Date.now();
  const rows = (Array.isArray(res.data?.data) ? res.data.data : [])
    .filter((row) => !dir || row.dir === dir)
    .filter((row) => {
      if (!row?.eta) return Boolean(String(row?.rmk_tc || "").trim());
      const stamp = Date.parse(row.eta);
      return Number.isFinite(stamp) && stamp >= now - 30000;
    })
    .sort((a, b) => {
      const ta = Date.parse(a.eta || "");
      const tb = Date.parse(b.eta || "");
      const aOk = Number.isFinite(ta);
      const bOk = Number.isFinite(tb);
      if (aOk && bOk) return ta - tb;
      if (aOk) return -1;
      if (bOk) return 1;
      return 0;
    })
    .slice(0, 3);
  return { ok: true, rows, message: "" };
}

function routeDestForDir(match, dirCode) {
  if (!match) return "";
  return dirCode === "I" ? String(match.orig_tc || "") : String(match.dest_tc || "");
}

export function createCitybus(root, { mode = "hub", actionsEl = null, onStatus, onOpenHub = null } = {}) {
  const state = {
    query: "",
    matches: [],
    route: "",
    direction: "outbound",
    stops: [],
    stop: "",
    etas: [],
    error: "",
    loading: false,
  };
  let pins = loadPins("citybus");
  let homeEtas = {};
  let timer = null;
  let lastHomeFetchAt = 0;
  let freshTimer = null;
  let freshLabelEl = null;
  let stopsSeq = 0;
  let etaSeq = 0;

  const paintFreshness = () => {
    if (freshLabelEl) freshLabelEl.textContent = freshnessLabel(lastHomeFetchAt);
  };

  if (mode === "home" && actionsEl) {
    actionsEl.innerHTML = freshnessBarHtml("citybus");
    freshLabelEl = actionsEl.querySelector("#citybus-fresh");
    makeRefreshController({
      button: actionsEl.querySelector("#citybus-refresh"),
      onRefresh: () => refreshHome(),
    });
  }

  const unsub = subscribePins("citybus", (next) => {
    pins = next;
    if (mode === "home") refreshHome();
    else paint();
  });
  const unsubCommute = subscribeCommute(() => {
    if (mode === "home") paintHome();
  });

  const pinKey = (pin) => `${pin.stop}-${pin.route}-${pin.dir}`;

  const paintHome = () => {
    if (!pins.length) {
      root.innerHTML = `<div class="home-empty">
        <p class="muted">未有釘選城巴路線。</p>
        ${onOpenHub ? `<button type="button" class="home-empty-btn" data-open-hub>去交通總覽新增 →</button>` : ""}
      </div>`;
      return;
    }
    const activeScene = loadCommute().scene;
    const shown = pins.filter((pin) => matchesScene(`citybus:${pinKey(pin)}`, activeScene));
    if (!shown.length) {
      root.innerHTML = `<div class="home-empty">
        <p class="muted">呢個場景未標記城巴路線。</p>
        <button type="button" class="home-empty-btn" data-reset-scene>顯示全部</button>
      </div>`;
      return;
    }
    root.innerHTML = shown
      .map((pin) => {
        const pack = homeEtas[pinKey(pin)];
        const dest = String(pack?.rows?.[0]?.dest_tc || pin.dest || "").trim();
        const body = !pack
          ? `<li class="skel-row"><span class="skel-line"></span><span class="skel-line is-short"></span></li>`
          : pack.message
            ? `<li>${escapeHtml(pack.message)}</li>`
            : pack.rows.length
              ? pack.rows.map((row) => `<li>${escapeHtml(etaLine(row))}</li>`).join("")
              : `<li>暫時冇班次</li>`;
        const id = pinKey(pin);
        const tag = getItemScene(`citybus:${id}`);
        return `<article class="transit-pin">
          <div class="transit-pin-head">
            <h3>${escapeHtml(pin.route)} → ${escapeHtml(dest)}</h3>
            <button type="button" class="scene-tag-btn${tag !== "all" ? " is-tagged" : ""}" data-home-scene="${escapeHtml(id)}" title="切換返工／放工標籤">${escapeHtml(sceneTagLabel(tag))}</button>
            <button type="button" class="transit-unpin-btn" data-home-unpin="${escapeHtml(id)}" aria-label="取消釘選 ${escapeHtml(pin.route || "")}">✕</button>
          </div>
          <p>${escapeHtml(pin.name || pin.stop || "")}</p>
          <ul class="transit-etas">${body}</ul>
        </article>`;
      })
      .join("");
  };

  const refreshHome = async () => {
    if (mode === "home" && (!root.isConnected || root.closest("[hidden]"))) return;
    paintHome();
    if (!pins.length) return;
    const next = {};
    let anyOk = false;
    await Promise.all(
      pins.map(async (pin) => {
        const res = await etasFor(pin.stop, pin.route, pin.dir);
        if (res.ok) anyOk = true;
        next[pinKey(pin)] = res.ok ? { rows: res.rows, message: "" } : { rows: [], message: res.message || "到站資料暫無" };
      })
    );
    homeEtas = next;
    if (anyOk) {
      lastHomeFetchAt = Date.now();
      paintFreshness();
    }
    paintHome();
    onStatus?.("城巴已更新");
  };

  const paint = () => {
    const matches = state.matches
      .map(
        (row) =>
          `<button type="button" class="transit-stop" data-ctb-route="${escapeHtml(row.route)}">${escapeHtml(row.route)} ${escapeHtml(row.orig_tc || "")} → ${escapeHtml(row.dest_tc || "")}</button>`
      )
      .join("");
    const activeMatch = state.matches.find((row) => row.route === state.route);
    const dirs = DIRS.map((dir) => {
      const destHint = routeDestForDir(activeMatch, dir.dir);
      const label = destHint ? `${dir.label} 往${destHint}` : dir.label;
      return `<button type="button" class="transit-chip" data-ctb-dir="${dir.id}" aria-pressed="${state.direction === dir.id ? "true" : "false"}">${escapeHtml(label)}</button>`;
    }).join("");
    const stops = state.stops
      .map((stop) => {
        const on = stop.stop === state.stop;
        return `<button type="button" class="transit-stop" data-ctb-stop="${escapeHtml(stop.stop)}" aria-pressed="${on ? "true" : "false"}">${escapeHtml(stop.seq)}. ${escapeHtml(stop.name || stop.stop)}</button>`;
      })
      .join("");
    const selected = state.stops.find((stop) => stop.stop === state.stop);
    const dirCode = DIRS.find((dir) => dir.id === state.direction)?.dir || "O";
    const pinned = selected && pins.some((pin) => pinKey(pin) === `${selected.stop}-${state.route}-${dirCode}`);
    const etaBlock = selected
      ? `<div class="transit-block">
          <p>${escapeHtml(selected.name || selected.stop)}</p>
          <ul class="transit-etas">${
            state.etas.length
              ? state.etas.map((row) => `<li>${escapeHtml(etaLine(row))}</li>`).join("")
              : `<li>暫時冇班次</li>`
          }</ul>
          <button type="button" class="transit-pin-btn" data-ctb-pin>${pinned ? "已釘選" : "釘選呢個站"}</button>
        </div>`
      : "";
    root.innerHTML = `
      <div class="transit-search">
        <form class="transit-form" data-ctb-form>
          <input class="transit-input" data-ctb-q name="q" inputmode="text" placeholder="城巴路線，例如 5B" value="${escapeHtml(state.query)}" autocomplete="off" />
          <button type="submit" class="tab">搜尋</button>
        </form>
        ${state.error ? `<p class="error">${escapeHtml(state.error)}</p>` : ""}
        ${state.loading ? `<p class="muted">載入中…</p>` : ""}
        ${matches ? `<div class="transit-stops">${matches}</div>` : ""}
        ${state.route ? `<div class="transit-chips" role="group" aria-label="方向">${dirs}</div>` : ""}
        ${stops ? `<div class="transit-stops">${stops}</div>` : ""}
        ${etaBlock}
      </div>
    `;
  };

  const search = async () => {
    const q = state.query.trim().toUpperCase();
    state.error = "";
    state.matches = [];
    state.stops = [];
    state.etas = [];
    state.route = "";
    state.stop = "";
    if (!q) {
      state.error = "請輸入路線號碼";
      paint();
      return;
    }
    state.loading = true;
    paint();
    const res = await loadRoutes();
    state.loading = false;
    if (!res.ok) {
      state.error = res.message || "城巴路線暫無";
      paint();
      return;
    }
    state.matches = res.routes.filter((row) => String(row.route || "").toUpperCase().includes(q)).slice(0, 30);
    if (!state.matches.length) state.error = "冇呢條城巴線";
    paint();
  };

  const loadStops = async () => {
    const seq = ++stopsSeq;
    state.stops = [];
    state.etas = [];
    state.stop = "";
    state.error = "";
    if (!state.route) return;
    state.loading = true;
    paint();
    const url = `${CTB}/route-stop/CTB/${encodeURIComponent(state.route)}/${state.direction}`;
    const res = await loadJson(url);
    if (seq !== stopsSeq) return;
    if (!res.ok) {
      state.loading = false;
      state.error = res.message || "站名暫無";
      paint();
      return;
    }
    const rows = Array.isArray(res.data?.data) ? res.data.data : [];
    const named = await mapConcurrent(rows, 8, async (row) => ({
      stop: row.stop,
      seq: row.seq,
      name: await stopName(row.stop),
    }));
    if (seq !== stopsSeq) return;
    state.loading = false;
    state.stops = named;
    if (!named.length) state.error = "呢個方向冇站";
    paint();
  };

  const loadEta = async (stopId) => {
    const seq = ++etaSeq;
    state.stop = stopId;
    state.etas = [];
    state.error = "";
    const dir = DIRS.find((row) => row.id === state.direction)?.dir || "O";
    const res = await etasFor(stopId, state.route, dir);
    if (seq !== etaSeq) return;
    if (!res.ok) {
      state.error = res.message || "到站資料暫無";
      paint();
      return;
    }
    state.etas = res.rows;
    paint();
  };

  const togglePin = () => {
    const stop = state.stops.find((row) => row.stop === state.stop);
    const match = state.matches.find((row) => row.route === state.route) || { orig_tc: "", dest_tc: "" };
    if (!stop) return;
    const dir = DIRS.find((row) => row.id === state.direction)?.dir || "O";
    const liveDest = String(state.etas?.[0]?.dest_tc || "").trim();
    const dest = liveDest || routeDestForDir(match, dir);
    const pin = { stop: stop.stop, route: state.route, dir, name: stop.name || stop.stop, dest };
    const id = pinKey(pin);
    const exists = pins.some((row) => pinKey(row) === id);
    if (!exists && pins.length >= MAX_PINS) {
      onStatus?.(`最多釘選 ${MAX_PINS} 個，請先取消舊釘選`);
      return;
    }
    pins = exists ? pins.filter((row) => pinKey(row) !== id) : [...pins, pin];
    savePins("citybus", pins);
    paint();
  };

  root.addEventListener("click", (e) => {
    if (e.target.closest("[data-reset-scene]")) {
      setCommuteScene("all");
      return;
    }
    const sceneBtn = e.target.closest("[data-home-scene]");
    if (sceneBtn) {
      const nextTag = cycleItemScene(`citybus:${sceneBtn.dataset.homeScene}`);
      onStatus?.(`場景標籤：${sceneTagLabel(nextTag)}`);
      return;
    }
    if (e.target.closest("[data-open-hub]")) {
      onOpenHub?.();
      return;
    }
    const unpinBtn = e.target.closest("[data-home-unpin]");
    if (unpinBtn) {
      const id = unpinBtn.dataset.homeUnpin || "";
      const removed = pins.find((row) => pinKey(row) === id);
      if (!removed) return;
      const prevPins = pins.slice();
      pins = pins.filter((row) => pinKey(row) !== id);
      savePins("citybus", pins);
      if (mode === "home") paintHome();
      onStatus?.("已取消釘選");
      const label = `${removed.route || ""} ${removed.name || ""}`.trim();
      showToast(label ? `已取消釘選 ${label}` : "已取消釘選", {
        onAction: () => {
          pins = prevPins;
          savePins("citybus", pins);
          onStatus?.("已復原釘選");
        },
      });
      return;
    }
    const routeBtn = e.target.closest("[data-ctb-route]");
    if (routeBtn) {
      state.route = routeBtn.dataset.ctbRoute || "";
      state.matches = state.matches.filter((row) => row.route === state.route);
      loadStops();
      return;
    }
    const dirBtn = e.target.closest("[data-ctb-dir]");
    if (dirBtn) {
      state.direction = dirBtn.dataset.ctbDir || "outbound";
      loadStops();
      return;
    }
    const stopBtn = e.target.closest("[data-ctb-stop]");
    if (stopBtn) {
      loadEta(stopBtn.dataset.ctbStop || "");
      return;
    }
    if (e.target.closest("[data-ctb-pin]")) togglePin();
  });
  root.addEventListener("submit", (e) => {
    const form = e.target.closest("[data-ctb-form]");
    if (!form) return;
    e.preventDefault();
    state.query = form.querySelector("[data-ctb-q]")?.value || "";
    search();
  });
  root.addEventListener("input", (e) => {
    if (e.target?.matches?.("[data-ctb-q]")) state.query = e.target.value;
  });

  return {
    start() {
      if (mode === "home") {
        refreshHome();
        if (!timer) timer = setInterval(refreshHome, 60000);
        if (actionsEl && !freshTimer) {
          paintFreshness();
          freshTimer = setInterval(paintFreshness, 1000);
        }
        return;
      }
      paint();
    },
    refresh() {
      if (mode === "home") refreshHome();
    },
    destroy() {
      if (timer) clearInterval(timer);
      if (freshTimer) clearInterval(freshTimer);
      timer = null;
      freshTimer = null;
      unsub();
      unsubCommute();
    },
  };
}
