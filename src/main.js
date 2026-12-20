import "./style.css";
import { config } from "./config.js";
import { startClock } from "./clock.js";
import { createWeather } from "./weather.js";
import { createBus } from "./bus.js";
import { createMtr } from "./mtr.js";
import { createHoliday } from "./holiday.js";
import { createRadio } from "./radio.js";
import { createTraffic, noticesForPins, homeNoticeHtml } from "./traffic.js";
import { createTransitHub } from "./transitHub.js";
import { createGmb } from "./gmb.js";
import { createCitybus } from "./citybus.js";
import { createParking } from "./parking.js";
import { loadBusSelection } from "./busStore.js";
import { loadWeatherPlace, districtById } from "./weatherStore.js";
import { loadMtrSelection } from "./mtrStore.js";
import { createAppSettings, openWeatherPlacePicker } from "./appSettings.js";
import {
  loadPanelOrder,
  savePanelOrder,
  loadCollapsedPanels,
  saveCollapsedPanels,
  enablePanelReorder,
} from "./panelOrder.js";
import { escapeHtml } from "./escapeHtml.js";
import {
  loadModuleEnabled,
  loadAppearance,
  applyAppearance,
} from "./prefsStore.js";
import { createDrawer } from "./drawer.js";
import { createFxPage } from "./fxPage.js";
import { createNotes } from "./notes.js";
import { loadPins, savePins } from "./transitStore.js";
import { showToast } from "./toast.js";
import {
  SCENES,
  loadCommute,
  setCommuteScene,
  subscribeCommute,
  notifyCommute,
} from "./commuteStore.js";
import { makeRefreshController } from "./transitUi.js";

const app = document.querySelector("#app");

const panelShell = (id, titleId, titleText, bodyId, extraClass = "", actionsId = "") => `
  <section class="panel ${extraClass}" data-panel-id="${id}" aria-labelledby="${titleId}">
    <div class="panel-head">
      <button type="button" class="drag-handle" data-drag-handle aria-label="拖曳調整${titleText}位置" title="上下拖曳排序">⋮⋮</button>
      <h2 id="${titleId}">${titleText}</h2>
      ${actionsId ? `<div class="panel-head-actions" id="${actionsId}"></div>` : ""}
      <button type="button" class="panel-collapse-btn" data-panel-collapse="${id}" aria-expanded="true" aria-label="摺疊或展開${titleText}" title="摺疊／展開">▾</button>
    </div>
    <div id="${bodyId}" class="panel-body"></div>
  </section>
`;

app.innerHTML = `
  <header class="brand-bar">
    <button type="button" class="menu-btn" id="menu-btn" aria-label="開啟選單">☰</button>
    <div class="brand">
      my helper
      <small id="brand-sub">個人儀表板</small>
    </div>
    <div class="status-pill" id="net-status" aria-live="polite">連線中</div>
  </header>

  <div id="view-home" class="app-view">
    <div class="home-top-bar">
      <div id="morning-line" class="morning-line" aria-live="polite"><span class="skel-line is-short"></span></div>
      <button type="button" class="transit-refresh-btn home-refresh-all" id="home-refresh-all" aria-label="全部重新整理" title="全部重新整理">
        <svg class="transit-refresh-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path fill="currentColor" d="M12 4V1L8 5l4 4V6c3.31 0 6 2.69 6 6a6 6 0 0 1-6 6c-2.62 0-4.83-1.69-5.65-4H4.26C5.13 16.98 8.28 20 12 20c4.42 0 8-3.58 8-8s-3.58-8-8-8z"/>
        </svg>
      </button>
    </div>
    <div class="commute-bar" id="commute-bar" role="group" aria-label="通勤場景切換"></div>
    <div id="home-traffic" class="home-traffic" hidden></div>

    <div id="panel-stack" class="panel-stack">
      <section class="panel panel-clock" data-panel-id="clock" aria-label="時鐘">
        <div class="panel-head">
          <button type="button" class="drag-handle" data-drag-handle aria-label="拖曳調整時鐘位置" title="上下拖曳排序">⋮⋮</button>
          <h2 class="panel-head-label">時鐘</h2>
          <button type="button" class="panel-collapse-btn" data-panel-collapse="clock" aria-expanded="true" aria-label="摺疊或展開時鐘" title="摺疊／展開">▾</button>
        </div>
        <div class="panel-body">
          <div class="hero-clock">
            <div class="clock-time" id="clock-time">--:--</div>
            <div class="clock-date" id="clock-date">—</div>
          </div>
        </div>
      </section>

      ${panelShell("weather", "weather-title", "天氣", "weather-root")}
      ${panelShell("holiday", "holiday-title", "公眾假期", "holiday-root")}
      ${panelShell("notes", "notes-title", "快速筆記", "notes-root", "panel-notes")}
      ${panelShell("bus", "bus-title", "巴士", "bus-root", "panel-bus", "bus-actions")}
      ${panelShell("mtr", "mtr-title", "港鐵", "mtr-root")}
      ${panelShell("gmb", "gmb-title", "專線小巴", "gmb-root", "panel-gmb", "gmb-actions")}
      ${panelShell("citybus", "citybus-title", "城巴", "citybus-root", "panel-citybus", "citybus-actions")}
      ${panelShell("parking", "parking-title", "停車場", "parking-root", "panel-parking", "parking-actions")}
      ${panelShell("radio", "radio-title", "電台", "radio-root")}
    </div>

    <p class="footer-note">公開資料：天文台 · AQHI · 九巴 · 專線小巴 · 城巴 · 港鐵 · 停車場 · 1823 假期 · 運輸署交通消息 · RTHK · 設定只存本機</p>
  </div>

  <div id="view-traffic" class="app-view" hidden>
    <section class="panel traffic-page-panel" data-panel-id="traffic" aria-labelledby="traffic-title">
      <div class="panel-head">
        <h2 id="traffic-title">交通消息</h2>
      </div>
      <p class="muted traffic-intro">運輸署特別交通消息：封路、改道、大型活動等（唔係巴士／港鐵 ETA）。</p>
      <div id="traffic-root"></div>
    </section>
  </div>

  <div id="view-tco" class="app-view" hidden>
    <section class="panel tco-page-panel" data-panel-id="tco" aria-label="買車成本">
      <div id="tco-root"></div>
    </section>
  </div>

  <div id="view-transit" class="app-view" hidden>
    <section class="panel transit-hub-panel" aria-labelledby="transit-title">
      <div class="panel-head">
        <h2 id="transit-title">交通總覽</h2>
      </div>
      <div id="transit-hub-root"></div>
    </section>
  </div>

  <div id="view-fx" class="app-view" hidden>
    <section class="panel split-page-panel" aria-labelledby="fx-title">
      <div class="panel-head">
        <h2 id="fx-title">外幣／退稅計數</h2>
      </div>
      <p class="muted split-intro">免稅回贈・簽卡同現金。匯率只存呢部機。</p>
      <div id="fx-root"></div>
    </section>
  </div>

  <div id="view-arcade" class="app-view" hidden>
    <section class="panel arcade-page-panel" aria-label="Arcade">
      <div id="arcade-root"></div>
    </section>
  </div>

  <div id="view-map" class="app-view map-app-view" hidden>
    <div id="map-root" class="hkmap-root"></div>
  </div>

  <div id="drawer-root"></div>
  <div id="settings-overlay" class="settings-overlay" hidden></div>

  <nav class="bottom-tab-bar" id="bottom-tabs" aria-label="主導覽">
    <button type="button" class="bottom-tab" data-tab="home" aria-current="page">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M12 3.2 3.5 10.2V21h6.2v-6.1h4.6V21h6.2V10.2L12 3.2z"/></svg>
      <span>主頁</span>
    </button>
    <button type="button" class="bottom-tab" data-tab="transit">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M4 16c0 .88.39 1.67 1 2.22V20c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h8v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1.78c.61-.55 1-1.34 1-2.22V6c0-3.5-3.58-4-8-4s-8 .5-8 4v10zm3.5 1c-.83 0-1.5-.67-1.5-1.5S6.67 14 7.5 14s1.5.67 1.5 1.5S8.33 17 7.5 17zm9 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm1.5-6H6V6h12v5z"/></svg>
      <span>交通</span>
    </button>
    <button type="button" class="bottom-tab" data-tab="more">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M4 7h16v2H4V7zm0 4h16v2H4v-2zm0 4h16v2H4v-2z"/></svg>
      <span>更多</span>
    </button>
  </nav>
`;

let moduleEnabled = loadModuleEnabled();
let appearance = loadAppearance();
applyAppearance(appearance);

const netStatus = document.querySelector("#net-status");
const brandSub = document.querySelector("#brand-sub");
let netFadeTimer = 0;
const setNet = (text) => {
  const msg = String(text || "");
  netStatus.textContent = msg;
  const urgent = /離線|失敗|暫未|錯誤/.test(msg);
  netStatus.classList.toggle("is-warn", urgent);
  netStatus.classList.remove("is-quiet");
  window.clearTimeout(netFadeTimer);
  if (!urgent && msg) {
    netFadeTimer = window.setTimeout(() => {
      netStatus.classList.add("is-quiet");
    }, 3500);
  }
};

const viewHome = document.querySelector("#view-home");
const viewTraffic = document.querySelector("#view-traffic");
const viewTco = document.querySelector("#view-tco");
const viewTransit = document.querySelector("#view-transit");
const viewFx = document.querySelector("#view-fx");
const viewArcade = document.querySelector("#view-arcade");
const viewMap = document.querySelector("#view-map");
const stack = document.querySelector("#panel-stack");

const VIEW_SUB = {
  home: "個人儀表板",
  map: "香港交通天氣地圖",
  traffic: "特別交通消息",
  tco: "買車成本模擬",
  transit: "交通總覽",
  fx: "外幣／退稅計數",
  arcade: "Arcade",
};

const VALID_VIEWS = new Set(Object.keys(VIEW_SUB));

const viewFromHash = (hash = window.location.hash) => {
  const clean = String(hash || "").replace(/^#/, "");
  return VALID_VIEWS.has(clean) ? clean : "home";
};

let arcadeReady = false;
let mapInst = null;
let mapLoading = false;

const bottomTabs = document.querySelector("#bottom-tabs");

const SHORTCUT_META = {
  map: {
    label: "地圖",
    icon: `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="m20.5 3-.16.03L15 5.1 9 3 3.36 4.9c-.21.07-.36.25-.36.48V20.5c0 .28.22.5.5.5l.16-.03L9 18.9l6 2.1 5.64-1.9c.21-.07.36-.25.36-.48V3.5c0-.28-.22-.5-.5-.5zM15 19l-6-2.11V5l6 2.11V19z"/></svg>`,
  },
  fx: {
    label: "外幣",
    icon: `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm1 15v1.5h-2V17a3.2 3.2 0 0 1-2.5-1.5l1.3-.8A1.8 1.8 0 0 0 12 15.6c.8 0 1.4-.4 1.4-1s-.4-.9-1.6-1.2c-1.8-.4-2.9-1.1-2.9-2.6a2.6 2.6 0 0 1 2.1-2.5V6.5h2v1.7a3 3 0 0 1 2.1 1.3l-1.3.8a1.6 1.6 0 0 0-1.4-.7c-.8 0-1.3.4-1.3.9s.4.8 1.6 1.1c1.8.5 2.9 1.1 2.9 2.7a2.6 2.6 0 0 1-2 2.7z"/></svg>`,
  },
  tco: {
    label: "買車",
    icon: `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M18.9 6c-.2-.6-.8-1-1.4-1H6.5c-.7 0-1.2.4-1.4 1L3 12v8c0 .6.4 1 1 1h1c.6 0 1-.4 1-1v-1h12v1c0 .6.4 1 1 1h1c.6 0 1-.4 1-1v-8l-2.1-6zM6.8 7h10.3l1.1 3.5H5.8L6.8 7zM19 16H5v-3.5h14V16zM7.5 14a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4zm9 0a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4z"/></svg>`,
  },
  traffic: {
    label: "路況",
    icon: `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z"/></svg>`,
  },
  arcade: {
    label: "Arcade",
    icon: `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M21 6H3c-1.1 0-2 .9-2 2v8c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-10 7H8v3H6v-3H3v-2h3V8h2v3h3v2zm4.5 2a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm4-3a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z"/></svg>`,
  },
};

const activeShortcut = () => {
  const id = appearance?.shortcut;
  return id && SHORTCUT_META[id] ? id : null;
};

const syncBottomTabs = (name) => {
  const sc = activeShortcut();
  const tab =
    name === "home"
      ? "home"
      : name === "transit"
        ? "transit"
        : sc && name === sc
          ? sc
          : "more";
  bottomTabs?.querySelectorAll(".bottom-tab").forEach((btn) => {
    const on = btn.dataset.tab === tab;
    btn.setAttribute("aria-current", on ? "page" : "false");
    btn.classList.toggle("is-active", on);
  });
};

const renderBottomTabs = () => {
  if (!bottomTabs) return;
  const sc = activeShortcut();
  const scHtml = sc
    ? `<button type="button" class="bottom-tab" data-tab="${sc}">${SHORTCUT_META[sc].icon}<span>${SHORTCUT_META[sc].label}</span></button>`
    : "";
  bottomTabs.dataset.cols = sc ? "4" : "3";
  bottomTabs.innerHTML = `
    <button type="button" class="bottom-tab" data-tab="home" aria-current="page">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M12 3.2 3.5 10.2V21h6.2v-6.1h4.6V21h6.2V10.2L12 3.2z"/></svg>
      <span>主頁</span>
    </button>
    <button type="button" class="bottom-tab" data-tab="transit">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M4 16c0 .88.39 1.67 1 2.22V20c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h8v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1.78c.61-.55 1-1.34 1-2.22V6c0-3.5-3.58-4-8-4s-8 .5-8 4v10zm3.5 1c-.83 0-1.5-.67-1.5-1.5S6.67 14 7.5 14s1.5.67 1.5 1.5S8.33 17 7.5 17zm9 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm1.5-6H6V6h12v5z"/></svg>
      <span>交通</span>
    </button>
    ${scHtml}
    <button type="button" class="bottom-tab" data-tab="more">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M4 7h16v2H4V7zm0 4h16v2H4v-2zm0 4h16v2H4v-2z"/></svg>
      <span>更多</span>
    </button>
  `;
  syncBottomTabs(document.body.dataset.view || "home");
};

renderBottomTabs();

const showView = (name, { syncHash = true, push = false } = {}) => {
  const next = VALID_VIEWS.has(name) ? name : "home";
  viewHome.hidden = next !== "home";
  viewTraffic.hidden = next !== "traffic";
  viewTco.hidden = next !== "tco";
  viewTransit.hidden = next !== "transit";
  viewFx.hidden = next !== "fx";
  viewArcade.hidden = next !== "arcade";
  viewMap.hidden = next !== "map";
  if (next !== "map") mapInst?.onHide?.();
  brandSub.textContent = VIEW_SUB[next] || "個人儀表板";
  document.body.dataset.view = next;
  syncBottomTabs(next);
  window.scrollTo(0, 0);
  if (syncHash) {
    const targetHash = next === "home" ? "" : `#${next}`;
    if (window.location.hash !== targetHash) {
      const url = `${window.location.pathname}${window.location.search}${targetHash}`;
      if (push) history.pushState({ view: next }, "", url);
      else history.replaceState({ view: next }, "", url);
    }
  }
};

let collapsedPanels = loadCollapsedPanels();

const applyCollapsed = () => {
  stack.querySelectorAll("[data-panel-id]").forEach((el) => {
    const id = el.dataset.panelId;
    const isCollapsed = collapsedPanels[id] === true;
    el.classList.toggle("is-collapsed", isCollapsed);
    const btn = el.querySelector("[data-panel-collapse]");
    if (btn) {
      btn.setAttribute("aria-expanded", isCollapsed ? "false" : "true");
      btn.textContent = isCollapsed ? "▸" : "▾";
    }
  });
};

stack.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-panel-collapse]");
  if (!btn || !stack.contains(btn)) return;
  const id = btn.dataset.panelCollapse;
  if (!id) return;
  collapsedPanels = saveCollapsedPanels({
    ...collapsedPanels,
    [id]: !collapsedPanels[id],
  });
  applyCollapsed();
});

const applyVisibility = () => {
  stack.querySelectorAll("[data-panel-id]").forEach((el) => {
    const id = el.dataset.panelId;
    el.hidden = moduleEnabled[id] === false;
  });
};

const reorder = enablePanelReorder(stack, {
  onReorder: () => setNet("版面順序已更新（本機）"),
});
reorder.applyOrder(loadPanelOrder());
savePanelOrder(loadPanelOrder());
applyVisibility();
applyCollapsed();

startClock({
  timeEl: document.querySelector("#clock-time"),
  dateEl: document.querySelector("#clock-date"),
  locale: config.locale,
  timeZone: config.timeZone,
});

const overlay = document.querySelector("#settings-overlay");

let weatherPlace = loadWeatherPlace();
let busSelection = loadBusSelection();
let mtrSelection = loadMtrSelection();

const weatherTitle = document.querySelector("#weather-title");
const updateWeatherTitle = (place) => {
  const label = districtById(place)?.nameTc || place;
  weatherTitle.textContent = label ? `天氣 · ${label}` : "天氣";
};

const morningLineEl = document.querySelector("#morning-line");
morningLineEl?.addEventListener("click", (e) => {
  const chip = e.target.closest("[data-jump-panel]");
  if (!chip) return;
  const id = chip.dataset.jumpPanel;
  const panel = stack.querySelector(`[data-panel-id="${id}"]`);
  if (!panel || panel.hidden) return;
  if (collapsedPanels[id]) {
    collapsedPanels = saveCollapsedPanels({ ...collapsedPanels, [id]: false });
    applyCollapsed();
  }
  panel.scrollIntoView({ behavior: "smooth", block: "start" });
});

const paintMorning = () => {
  if (!morningLineEl) return;
  const w = weather.getDigest();
  const h = holiday.getDigest();
  const busSoon = bus.getSoonest();
  const mtrSoon = mtr.getSoonest();
  const etas = [
    busSoon && Number.isFinite(busSoon.mins) ? { ...busSoon, target: "bus" } : null,
    mtrSoon && Number.isFinite(mtrSoon.mins) ? { ...mtrSoon, target: "mtr" } : null,
  ].filter(Boolean);
  etas.sort((a, b) => a.mins - b.mins);
  const chips = [];
  if (w && (w.temp != null || w.warning)) {
    const text = [w.temp != null ? `${w.temp}°` : "", w.warning || ""].filter(Boolean).join(" ");
    if (text) chips.push({ target: "weather", text });
  }
  if (h?.text) chips.push({ target: "holiday", text: h.text });
  if (etas[0]?.text) chips.push({ target: etas[0].target, text: etas[0].text });
  if (!chips.length) {
    morningLineEl.innerHTML = `<span class="skel-line is-short"></span>`;
    return;
  }
  morningLineEl.innerHTML = chips
    .map(
      (c) =>
        `<button type="button" class="morning-chip" data-jump-panel="${escapeHtml(c.target)}">${escapeHtml(c.text)}</button>`
    )
    .join("");
};

const weather = createWeather(document.querySelector("#weather-root"), config.weather, {
  onStatus: setNet,
  onChangePlace: () => settings.open("weather"),
  onDigest: () => paintMorning(),
});

const holiday = createHoliday(document.querySelector("#holiday-root"), {
  onStatus: setNet,
  onDigest: () => paintMorning(),
});

const bus = createBus(
  document.querySelector("#bus-root"),
  document.querySelector("#bus-title"),
  {
    onStatus: setNet,
    actionsEl: document.querySelector("#bus-actions"),
    onSelectionPersist: (next) => {
      busSelection = next;
      transitHub.setBusSelection(next);
      paintHomeTraffic();
    },
    onDigest: () => paintMorning(),
  }
);

const mtr = createMtr(
  document.querySelector("#mtr-root"),
  document.querySelector("#mtr-title"),
  {
    onStatus: setNet,
    onOpenSettings: () => settings.open("mtr"),
    setSelectionExternal: (next) => {
      mtrSelection = next;
    },
    onSelectionChange: (next) => {
      mtrSelection = next;
      transitHub.setMtrSelection(next);
      paintHomeTraffic();
    },
    onDigest: () => paintMorning(),
  }
);

const pinNeedles = () => {
  const routes = [];
  const names = [];
  for (const it of busSelection?.items || []) {
    if (it.route) routes.push(it.route);
    const stop = String(it.stopName || "")
      .replace(/\s*[（(][A-Za-z]{1,5}\d+[A-Za-z]?[）)]\s*$/u, "")
      .trim();
    if (stop.length >= 2) names.push(stop);
  }
  for (const station of mtrSelection?.stations || []) {
    if (station.nameTc) names.push(station.nameTc);
  }
  return { routes, names };
};

const paintHomeTraffic = () => {
  const host = document.querySelector("#home-traffic");
  if (!host) return;
  const html = homeNoticeHtml(noticesForPins(traffic.getItems(), pinNeedles(), 2));
  host.hidden = !html;
  host.innerHTML = html;
};

const traffic = createTraffic(document.querySelector("#traffic-root"), {
  onStatus: setNet,
  onItems: () => paintHomeTraffic(),
});
let tco = null;
let tcoLoading = false;
const openTco = () => {
  setNet("買車成本模擬");
  if (tco) {
    tco.start();
    return;
  }
  if (tcoLoading) return;
  tcoLoading = true;
  const tcoRoot = document.querySelector("#tco-root");
  if (tcoRoot) tcoRoot.innerHTML = `<p class="muted">載入模擬器…</p>`;
  import("./tco.js")
    .then(({ createTco }) => {
      tcoLoading = false;
      tco = createTco(tcoRoot);
      tco.start();
    })
    .catch(() => {
      tcoLoading = false;
      if (tcoRoot) tcoRoot.innerHTML = `<p class="error">模擬器暫未載入，請稍後再試。</p>`;
      setNet("模擬器暫未載入");
    });
};

const refreshEnabledHome = (next = moduleEnabled, { force = false } = {}) => {
  if (next.weather !== false) weather.refresh();
  if (next.holiday !== false) holiday.refresh();
  if (next.bus !== false) bus.refresh();
  if (next.mtr !== false) mtr.refresh({ force });
  if (next.gmb !== false) gmbHome.refresh();
  if (next.citybus !== false) citybusHome.refresh();
  if (next.parking !== false) parkingHome.refresh();
};

makeRefreshController({
  button: document.querySelector("#home-refresh-all"),
  cooldownMs: 2000,
  onRefresh: () => {
    refreshEnabledHome(moduleEnabled, { force: true });
    traffic.refresh();
    setNet("全部資料已重新整理");
  },
});

const commuteBar = document.querySelector("#commute-bar");
const paintCommuteBar = (state = loadCommute()) => {
  if (!commuteBar) return;
  commuteBar.innerHTML = SCENES.map(
    (s) =>
      `<button type="button" class="commute-btn" data-commute-scene="${s.id}" aria-pressed="${state.scene === s.id ? "true" : "false"}">${escapeHtml(s.label)}</button>`
  ).join("");
};
paintCommuteBar();
subscribeCommute((next) => paintCommuteBar(next));
commuteBar?.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-commute-scene]");
  if (!btn) return;
  const next = setCommuteScene(btn.dataset.commuteScene);
  const lbl = SCENES.find((s) => s.id === next.scene)?.label || "全部";
  setNet(`通勤場景：${lbl}`);
});

const openTransitMode = (modeId) => {
  activateView("transit", { push: true });
  transitHub.openMode(modeId);
};

const gmbHome = createGmb(document.querySelector("#gmb-root"), {
  mode: "home",
  actionsEl: document.querySelector("#gmb-actions"),
  onStatus: setNet,
  onOpenHub: () => openTransitMode("gmb"),
});
const citybusHome = createCitybus(document.querySelector("#citybus-root"), {
  mode: "home",
  actionsEl: document.querySelector("#citybus-actions"),
  onStatus: setNet,
  onOpenHub: () => openTransitMode("citybus"),
});
const parkingHome = createParking(document.querySelector("#parking-root"), {
  mode: "home",
  actionsEl: document.querySelector("#parking-actions"),
  onStatus: setNet,
  onOpenHub: () => openTransitMode("parking"),
});
const fxPage = createFxPage(document.querySelector("#fx-root"));
const transitHub = createTransitHub(document.querySelector("#transit-hub-root"), {
  getEnabled: () => moduleEnabled,
  setEnabled: (next) => {
    moduleEnabled = next;
  },
  onEnabledChange: (next) => {
    moduleEnabled = next;
    applyVisibility();
    refreshEnabledHome(next);
    setNet("主頁模組已更新（本機）");
  },
  onStatus: setNet,
  getBusSelection: () => busSelection,
  getMtrSelection: () => mtrSelection,
  onBusSelection: (next) => {
    busSelection = next;
    bus.setSelection(next);
  },
  onMtrSelection: (next) => {
    mtrSelection = next;
    mtr.setSelection(next);
  },
  onOpenMtrSettings: () => settings.open("mtr"),
});

const settings = createAppSettings({
  overlayRoot: overlay,
  getWeatherPlace: () => weatherPlace,
  onWeatherPlaceChange: (place) => {
    weatherPlace = place;
    updateWeatherTitle(place);
    weather.setPlace(place);
    setNet("天氣地區已更新（本機）");
  },
  getMtrSelection: () => mtrSelection,
  setMtrSelection: (next) => {
    mtrSelection = next;
  },
  onMtrChange: (next) => {
    mtr.setSelection(next);
    setNet("港鐵設定已更新（本機）");
  },
});

const openArcade = () => {
  setNet("Arcade");
  if (arcadeReady) return;
  arcadeReady = true;
  const root = document.querySelector("#arcade-root");
  import("./arcade.js")
    .then(({ createArcade }) => {
      createArcade(root).start();
    })
    .catch(() => {
      arcadeReady = false;
      setNet("Arcade 暫未載入");
    });
};

const openMap = () => {
  setNet("香港交通天氣地圖");
  if (mapInst) {
    mapInst.onShow();
    return;
  }
  if (mapLoading) return;
  mapLoading = true;
  const root = document.querySelector("#map-root");
  if (root && !root.innerHTML.trim()) {
    root.innerHTML = `<div class="hkmap-loading">🗺️ 載入地圖引擎中…</div>`;
  }
  import("./hkMap.js")
    .then(({ createHkMap }) => {
      mapInst = createHkMap(root, { onStatus: setNet });
      mapInst.onShow();
    })
    .catch((err) => {
      setNet(`地圖暫未載入（${err?.message || "連線錯誤"}）`);
    })
    .finally(() => {
      mapLoading = false;
    });
};

const activateView = (name, { push = true, syncHash = true, refreshHome = false } = {}) => {
  const next = VALID_VIEWS.has(name) ? name : "home";
  showView(next, { syncHash, push });
  if (next === "home") {
    if (refreshHome) {
      if (moduleEnabled.bus !== false) bus.refresh();
      if (moduleEnabled.mtr !== false) mtr.refresh();
      if (moduleEnabled.gmb !== false) gmbHome.refresh();
      if (moduleEnabled.citybus !== false) citybusHome.refresh();
      if (moduleEnabled.parking !== false) parkingHome.refresh();
    }
    return;
  }
  if (next === "map") {
    openMap();
    return;
  }
  if (next === "traffic") {
    traffic.refresh();
    return;
  }
  if (next === "tco") {
    openTco();
    return;
  }
  if (next === "transit") {
    transitHub.start();
    setNet("交通總覽");
    return;
  }
  if (next === "fx") {
    fxPage.start();
    setNet("外幣／退稅計數（只計本機）");
    return;
  }
  if (next === "arcade") {
    openArcade();
  }
};

const notes = createNotes(document.querySelector("#notes-root"), {
  onStatus: setNet,
});

const drawer = createDrawer({
  root: document.querySelector("#drawer-root"),
  getEnabled: () => moduleEnabled,
  setEnabled: (next) => {
    moduleEnabled = next;
  },
  onEnabledChange: (next) => {
    moduleEnabled = next;
    applyVisibility();
    refreshEnabledHome(next);
    transitHub.refreshToggles();
    setNet("主頁模組已更新（本機）");
  },
  getAppearance: () => appearance,
  setAppearance: (next) => {
    appearance = next;
  },
  onAppearanceChange: () => {
    renderBottomTabs();
    setNet("外觀已更新（本機）");
  },
  onOpenSettings: (focus = "bus") => settings.open(focus),
  onNavigateHome: () => activateView("home", { push: true, refreshHome: true }),
  onNavigateMap: () => activateView("map", { push: true }),
  onNavigateTraffic: () => activateView("traffic", { push: true }),
  onNavigateTco: () => activateView("tco", { push: true }),
  onNavigateTransit: () => activateView("transit", { push: true }),
  onNavigateFx: () => activateView("fx", { push: true }),
  onNavigateArcade: () => activateView("arcade", { push: true }),
  onVisibility: (isOpen) => {
    if (isOpen) syncBottomTabs("more");
    else syncBottomTabs(document.body.dataset.view || "home");
  },
  onBackupRestored: () => {
    moduleEnabled = loadModuleEnabled();
    appearance = loadAppearance();
    applyAppearance(appearance);
    renderBottomTabs();
    reorder.applyOrder(loadPanelOrder());
    collapsedPanels = loadCollapsedPanels();
    applyVisibility();
    applyCollapsed();
    transitHub.refreshToggles();
    notifyCommute();
    notes.reload();
    mapInst?.reloadPrefs?.();

    const nextPlace = loadWeatherPlace();
    if (nextPlace) {
      weatherPlace = nextPlace;
      updateWeatherTitle(weatherPlace);
      weather.setPlace(weatherPlace);
    }

    busSelection = loadBusSelection();
    bus.setSelection(busSelection);
    transitHub.setBusSelection(busSelection);

    mtrSelection = loadMtrSelection();
    mtr.setSelection(mtrSelection);
    transitHub.setMtrSelection(mtrSelection);

    savePins("gmb", loadPins("gmb"));
    savePins("citybus", loadPins("citybus"));
    savePins("parking", loadPins("parking"));

    paintHomeTraffic();
    paintMorning();
    refreshEnabledHome(moduleEnabled);
    setNet("已還原本機備份");
    showToast("已還原本機備份", { durationMs: 3500 });
  },
});

document.querySelector("#menu-btn").addEventListener("click", () => drawer.toggle());

bottomTabs?.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-tab]");
  if (!btn) return;
  const tab = btn.dataset.tab;
  if (tab === "home") {
    drawer.close();
    activateView("home", { push: true, refreshHome: true });
  } else if (tab === "transit") {
    drawer.close();
    activateView("transit", { push: true });
  } else if (tab === "more") {
    drawer.open();
  } else if (VALID_VIEWS.has(tab)) {
    drawer.close();
    activateView(tab, { push: true });
  }
});

window.addEventListener("popstate", () => {
  drawer.close();
  activateView(viewFromHash(), { push: false, syncHash: false });
});

const boot = () => {
  const initial = viewFromHash();
  showView(initial, { push: false, syncHash: true });
  updateWeatherTitle(weatherPlace);
  weather.start(weatherPlace);
  holiday.start();
  notes.start();
  bus.start(busSelection);
  mtr.start(mtrSelection);
  gmbHome.start();
  citybusHome.start();
  parkingHome.start();
  createRadio(document.querySelector("#radio-root"), config.radio);
  traffic.start();
  if (initial !== "home") activateView(initial, { push: false, syncHash: false });
};

if (!weatherPlace) {
  openWeatherPlacePicker(overlay, {
    currentPlace: null,
    onPick: (place) => {
      weatherPlace = place;
      updateWeatherTitle(place);
      setNet(`天氣地區：${place}`);
      boot();
    },
  });
} else {
  boot();
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

window.addEventListener("online", () => setNet("已連線"));
window.addEventListener("offline", () => setNet("離線（顯示上次資料）"));
