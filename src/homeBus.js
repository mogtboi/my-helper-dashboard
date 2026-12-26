import { escapeHtml } from "./escapeHtml.js";
import { loadBusSelection, saveBusSelection } from "./busStore.js";
import { loadPins, savePins, subscribePins } from "./transitStore.js";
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
import { fetchKmbPinEtas } from "./bus.js";
import { citybusPinKey, fetchCtbPinEtas } from "./citybus.js";
import { gmbPinId, fetchGmbPinEtas } from "./gmb.js";

const OP_META = {
  kmb: { label: "九巴", cls: "is-kmb" },
  ctb: { label: "城巴", cls: "is-ctb" },
  gmb: { label: "小巴", cls: "is-gmb" },
};

/**
 * Pure, Node-safe merger for KMB (`my-helper.bus.v1`), Citybus (`my-helper.citybus-pins.v1`),
 * and GMB (`my-helper.gmb-pins.v1`) without migrating or mutating any stored schema.
 * Preserves exact original commuteStore keys: `bus:*`, `citybus:*`, `gmb:*`.
 */
export function buildUnifiedBusList({ kmbItems = [], ctbPins = [], gmbPins = [] } = {}) {
  const out = [];

  for (const it of Array.isArray(kmbItems) ? kmbItems : []) {
    if (!it || !it.id || !it.route) continue;
    const dest = String(it.destName || "").replace(/^往\s*/, "").trim();
    out.push({
      uid: `kmb:${it.id}`,
      op: "kmb",
      opLabel: OP_META.kmb.label,
      opClass: OP_META.kmb.cls,
      commuteKey: `bus:${it.id}`,
      route: String(it.route),
      dest: dest || (it.bound === "inbound" ? "回程" : "去程"),
      stopName: String(it.stopName || it.stopId || ""),
      raw: it,
    });
  }

  for (const pin of Array.isArray(ctbPins) ? ctbPins : []) {
    if (!pin || !pin.stop || !pin.route) continue;
    const key = citybusPinKey(pin);
    out.push({
      uid: `ctb:${key}`,
      op: "ctb",
      opLabel: OP_META.ctb.label,
      opClass: OP_META.ctb.cls,
      commuteKey: `citybus:${key}`,
      route: String(pin.route),
      dest: String(pin.dest || (pin.dir === "I" ? "回程" : "去程")).replace(/^往\s*/, "").trim(),
      stopName: String(pin.name || pin.stop || ""),
      raw: pin,
    });
  }

  for (const pin of Array.isArray(gmbPins) ? gmbPins : []) {
    if (!pin || !pin.routeId) continue;
    const key = gmbPinId(pin);
    out.push({
      uid: `gmb:${key}`,
      op: "gmb",
      opLabel: OP_META.gmb.label,
      opClass: OP_META.gmb.cls,
      commuteKey: `gmb:${key}`,
      route: String(pin.routeCode || pin.routeId),
      dest: String(pin.dest || pin.orig || "").replace(/^往\s*/, "").trim(),
      stopName: String(pin.name || ""),
      raw: pin,
    });
  }

  return out;
}

export function filterUnifiedBusList(items, scene = "all", commuteState = null) {
  const list = Array.isArray(items) ? items : [];
  if (!scene || scene === "all") return list;
  const st = commuteState || loadCommute();
  return list.filter((it) => matchesScene(it.commuteKey, scene, st));
}

function minsFace(mins) {
  if (mins == null || !Number.isFinite(mins)) return "—";
  return mins <= 1 ? "即將" : `${mins}分`;
}

/**
 * Normalize KMB / Citybus / GMB ETA fetch outputs into a single compact display shape.
 */
export function formatUnifiedEta(pack) {
  if (!pack) return { loading: true, primary: "", sub: "", soon: false, err: "" };
  if (pack.err) return { loading: false, primary: "暫無", sub: pack.err, soon: false, err: pack.err };
  const minsList = Array.isArray(pack.mins) ? pack.mins : [];
  if (!minsList.length) {
    return {
      loading: false,
      primary: "暫無",
      sub: pack.note || "暫時冇班次",
      soon: false,
      err: "",
    };
  }
  const first = minsList[0];
  const rest = minsList.slice(1, 3).map((m) => minsFace(m)).join(" · ");
  const sub = [rest, pack.note].filter(Boolean).join(" · ");
  return {
    loading: false,
    primary: minsFace(first),
    sub,
    soon: first <= 2,
    err: "",
  };
}

async function fetchOneEta(item) {
  try {
    if (item.op === "kmb") {
      const it = item.raw;
      const res = await fetchKmbPinEtas(it.stopId, it.route, it.serviceType || "1", it.bound);
      const mins = (res.items || []).map((r) => r.mins).filter((m) => Number.isFinite(m));
      const destLive = res.items?.[0]?.dest ? String(res.items[0].dest).trim() : "";
      const note = res.items?.[0]?.rmk ? String(res.items[0].rmk).trim() : res.reason || "";
      return { ok: true, mins, note, destLive, err: "" };
    }
    if (item.op === "ctb") {
      const p = item.raw;
      const res = await fetchCtbPinEtas(p.stop, p.route, p.dir);
      if (!res.ok) return { ok: false, mins: [], note: "", destLive: "", err: res.message || "到站資料暫無" };
      const now = Date.now();
      const mins = [];
      let note = "";
      for (const r of res.rows || []) {
        const ts = Date.parse(r?.eta || "");
        if (Number.isFinite(ts)) mins.push(Math.max(0, Math.round((ts - now) / 60000)));
        if (!note && r?.rmk_tc) note = String(r.rmk_tc).trim();
      }
      const destLive = res.rows?.[0]?.dest_tc ? String(res.rows[0].dest_tc).trim() : "";
      return { ok: true, mins, note, destLive, err: "" };
    }
    if (item.op === "gmb") {
      const p = item.raw;
      const res = await fetchGmbPinEtas(p.routeId, p.routeSeq, p.stopSeq);
      if (!res.ok) return { ok: false, mins: [], note: "", destLive: "", err: res.message || "到站資料暫無" };
      const mins = [];
      let note = "";
      for (const r of res.rows || []) {
        const d = Number(r?.diff);
        if (Number.isFinite(d)) mins.push(Math.max(0, Math.round(d)));
        if (!note && r?.remarks_tc) note = String(r.remarks_tc).trim();
      }
      return { ok: true, mins, note, destLive: "", err: "" };
    }
  } catch (err) {
    return { ok: false, mins: [], note: "", destLive: "", err: String(err?.message || "連線失敗") };
  }
  return { ok: false, mins: [], note: "", destLive: "", err: "暫無資料" };
}

/**
 * Unified Home "我的巴士" panel combining KMB + Citybus + GMB in one 390px single-handed list.
 * Zero preset/fake routes. Zero background network calls when hidden.
 */
export function createHomeBus(
  root,
  { actionsEl = null, onStatus, onOpenHub, onBusSelectionChange } = {}
) {
  let kmbSelection = loadBusSelection();
  let ctbPins = loadPins("citybus");
  let gmbPins = loadPins("gmb");
  let etaByUid = new Map();
  let fetchSeq = 0;
  let lastFetchAt = 0;
  let timer = null;
  let freshTimer = null;
  let freshLabelEl = null;

  let addHeaderBtn = null;
  let refreshHeaderBtn = null;

  const paintFresh = () => {
    if (!freshLabelEl) return;
    freshLabelEl.hidden = !lastFetchAt;
    freshLabelEl.textContent = lastFetchAt ? freshnessLabel(lastFetchAt) : "";
  };

  if (actionsEl) {
    actionsEl.innerHTML = `
      ${freshnessBarHtml("home-bus")}
      <button type="button" class="ubus-add-btn" data-ubus-add aria-label="新增巴士路線">＋ 新增</button>
    `;
    freshLabelEl = actionsEl.querySelector("#home-bus-fresh");
    refreshHeaderBtn = actionsEl.querySelector("#home-bus-refresh");
    addHeaderBtn = actionsEl.querySelector("[data-ubus-add]");
    if (freshLabelEl) freshLabelEl.hidden = true;
    makeRefreshController({
      button: refreshHeaderBtn,
      onRefresh: () => refresh({ force: true }),
    });
    addHeaderBtn?.addEventListener("click", () => onOpenHub?.("bus"));
  }

  const allItems = () =>
    buildUnifiedBusList({
      kmbItems: kmbSelection?.items || [],
      ctbPins,
      gmbPins,
    });

  const paint = () => {
    const items = allItems();
    if (addHeaderBtn) addHeaderBtn.hidden = !items.length;
    if (refreshHeaderBtn) refreshHeaderBtn.hidden = !items.length;
    if (!items.length) {
      if (freshLabelEl) freshLabelEl.hidden = true;
      root.innerHTML = `<div class="home-empty">
        <p class="muted">未有收藏巴士路線（支援九巴、城巴、專線小巴）。</p>
        <button type="button" class="home-empty-btn" data-ubus-add>＋ 新增我的巴士路線</button>
      </div>`;
      return;
    }
    const commute = loadCommute();
    const shown = filterUnifiedBusList(items, commute.scene, commute);
    if (!shown.length) {
      root.innerHTML = `<div class="home-empty">
        <p class="muted">呢個通勤場景未標記任何巴士路線。</p>
        <button type="button" class="home-empty-btn" data-ubus-reset-scene>顯示全部路線</button>
      </div>`;
      return;
    }

    root.innerHTML = `<div class="ubus-list">${shown
      .map((item) => {
        const pack = etaByUid.get(item.uid);
        const fmt = formatUnifiedEta(pack);
        const dest = pack?.destLive || item.dest;
        const tag = getItemScene(item.commuteKey, commute);
        const etaHtml = fmt.loading
          ? `<div class="ubus-eta"><span class="skel-line is-short"></span></div>`
          : `<div class="ubus-eta${fmt.soon ? " is-soon" : ""}">
              <strong class="ubus-eta-main">${escapeHtml(fmt.primary)}</strong>
              ${fmt.sub ? `<span class="ubus-eta-sub">${escapeHtml(fmt.sub)}</span>` : ""}
            </div>`;
        return `<article class="ubus-row" data-ubus-uid="${escapeHtml(item.uid)}">
          <div class="ubus-main">
            <div class="ubus-head">
              <span class="ubus-op ${item.opClass}">${escapeHtml(item.opLabel)}</span>
              <strong class="ubus-route">${escapeHtml(item.route)}</strong>
              <span class="ubus-dest">往 ${escapeHtml(dest)}</span>
            </div>
            <div class="ubus-meta">
              <span class="ubus-stop">${escapeHtml(item.stopName)}</span>
              <div class="ubus-row-tools">
                <button type="button" class="scene-tag-btn${tag !== "all" ? " is-tagged" : ""}" data-ubus-scene="${escapeHtml(item.commuteKey)}" title="切換返工／放工標籤">${escapeHtml(sceneTagLabel(tag))}</button>
                <button type="button" class="ubus-del-btn" data-ubus-del="${escapeHtml(item.uid)}" aria-label="移除 ${escapeHtml(item.opLabel)} ${escapeHtml(item.route)}">✕</button>
              </div>
            </div>
          </div>
          ${etaHtml}
        </article>`;
      })
      .join("")}</div>`;
  };

  const refresh = async ({ force = false } = {}) => {
    if (!root.isConnected || root.closest("[hidden]")) return;
    const items = allItems();
    paint();
    if (!items.length) return;
    if (force) {
      for (const it of items) etaByUid.delete(it.uid);
      paint();
    }
    const seq = ++fetchSeq;
    let cursor = 0;
    let anyOk = false;
    const concurrency = Math.min(4, items.length);
    const worker = async () => {
      while (cursor < items.length) {
        const it = items[cursor++];
        const res = await fetchOneEta(it);
        if (seq !== fetchSeq) return;
        if (res.ok) anyOk = true;
        etaByUid.set(it.uid, res);
      }
    };
    await Promise.all(Array.from({ length: concurrency }, () => worker()));
    if (seq !== fetchSeq) return;
    if (anyOk) {
      lastFetchAt = Date.now();
      paintFresh();
      onStatus?.("巴士已更新");
    }
    paint();
  };

  const removeItem = (uid) => {
    const item = allItems().find((x) => x.uid === uid);
    if (!item) return;

    if (item.op === "kmb") {
      const prev = { ...kmbSelection, items: [...(kmbSelection?.items || [])] };
      const nextItems = prev.items.filter((x) => x.id !== item.raw.id);
      kmbSelection = saveBusSelection({
        items: nextItems,
        activeId: prev.activeId === item.raw.id ? nextItems[0]?.id || null : prev.activeId,
      });
      onBusSelectionChange?.(kmbSelection);
      paint();
      showToast(`已移除九巴 ${item.route}`, {
        onAction: () => {
          kmbSelection = saveBusSelection(prev);
          onBusSelectionChange?.(kmbSelection);
          refresh();
        },
      });
      return;
    }

    if (item.op === "ctb") {
      const prev = ctbPins.slice();
      const targetKey = citybusPinKey(item.raw);
      ctbPins = prev.filter((p) => citybusPinKey(p) !== targetKey);
      savePins("citybus", ctbPins);
      paint();
      showToast(`已移除城巴 ${item.route}`, {
        onAction: () => {
          ctbPins = prev;
          savePins("citybus", prev);
        },
      });
      return;
    }

    if (item.op === "gmb") {
      const prev = gmbPins.slice();
      const targetKey = gmbPinId(item.raw);
      gmbPins = prev.filter((p) => gmbPinId(p) !== targetKey);
      savePins("gmb", gmbPins);
      paint();
      showToast(`已移除小巴 ${item.route}`, {
        onAction: () => {
          gmbPins = prev;
          savePins("gmb", prev);
        },
      });
    }
  };

  root.addEventListener("click", (e) => {
    if (e.target.closest("[data-ubus-add]")) {
      onOpenHub?.("bus");
      return;
    }
    if (e.target.closest("[data-ubus-reset-scene]")) {
      setCommuteScene("all");
      return;
    }
    const sceneBtn = e.target.closest("[data-ubus-scene]");
    if (sceneBtn) {
      const nextTag = cycleItemScene(sceneBtn.dataset.ubusScene);
      onStatus?.(`場景標籤：${sceneTagLabel(nextTag)}`);
      return;
    }
    const delBtn = e.target.closest("[data-ubus-del]");
    if (delBtn) {
      removeItem(delBtn.dataset.ubusDel);
    }
  });

  const unsubCtb = subscribePins("citybus", (next) => {
    ctbPins = next;
    refresh();
  });
  const unsubGmb = subscribePins("gmb", (next) => {
    gmbPins = next;
    refresh();
  });
  const unsubCommute = subscribeCommute(() => {
    paint();
  });

  const onVis = () => {
    if (!document.hidden && root.isConnected && !root.closest("[hidden]")) refresh();
  };
  document.addEventListener("visibilitychange", onVis);

  const start = (initialKmbSelection) => {
    if (initialKmbSelection) kmbSelection = initialKmbSelection;
    ctbPins = loadPins("citybus");
    gmbPins = loadPins("gmb");
    refresh();
    if (!timer) {
      timer = setInterval(() => {
        if (document.hidden || !root.isConnected || root.closest("[hidden]")) return;
        refresh();
      }, 60000);
    }
    if (actionsEl && !freshTimer) {
      paintFresh();
      freshTimer = setInterval(paintFresh, 1000);
    }
  };

  const setKmbSelection = (next) => {
    kmbSelection = next || { items: [], activeId: null };
    refresh();
  };

  const destroy = () => {
    if (timer) clearInterval(timer);
    if (freshTimer) clearInterval(freshTimer);
    timer = null;
    freshTimer = null;
    unsubCtb();
    unsubGmb();
    unsubCommute();
    document.removeEventListener("visibilitychange", onVis);
  };

  return { start, refresh, setKmbSelection, destroy };
}
