import { escapeHtml } from "./escapeHtml.js";
import { isModuleOn, saveModuleEnabled } from "./prefsStore.js";
import { createBus } from "./bus.js";
import { createMtr } from "./mtr.js";
import { createGmb } from "./gmb.js";
import { createCitybus } from "./citybus.js";
import { createParking } from "./parking.js";

const MODES = [
  { id: "bus", label: "🚌 九巴", homeToggle: true },
  { id: "citybus", label: "🚍 城巴", homeToggle: false },
  { id: "gmb", label: "🚐 專線小巴", homeToggle: false },
  { id: "mtr", label: "🚇 港鐵", homeToggle: true },
  { id: "parking", label: "🅿️ 停車場", homeToggle: true },
];

export function createTransitHub(root, options = {}) {
  const {
    getEnabled,
    setEnabled,
    onEnabledChange,
    onStatus,
    getBusSelection,
    getMtrSelection,
    onBusSelection,
    onMtrSelection,
    onOpenMtrSettings,
  } = options;
  let active = "bus";
  let bus;
  let mtr;
  let gmb;
  let citybus;
  let parking;
  const started = { bus: false, mtr: false, gmb: false, citybus: false, parking: false };

  const paintModes = () => {
    const enabled = getEnabled?.() || {};
    const box = root.querySelector("#transit-modes");
    if (!box) return;
    box.innerHTML = MODES.map((mode) => {
      const on = active === mode.id;
      return `<button type="button" class="transit-chip-tab${on ? " is-active" : ""}" data-pick-mode="${escapeHtml(mode.id)}" aria-pressed="${on ? "true" : "false"}">${escapeHtml(mode.label)}</button>`;
    }).join("");

    const bar = root.querySelector("#transit-mode-bar");
    if (!bar) return;
    const cur = MODES.find((m) => m.id === active) || MODES[0];
    if (cur.homeToggle) {
      const shown = isModuleOn(enabled, cur.id);
      bar.innerHTML = `
        <span class="transit-home-tag">${escapeHtml(cur.label)}主頁卡片</span>
        <button type="button" class="transit-home-btn" data-home-toggle="${escapeHtml(cur.id)}" aria-pressed="${shown ? "true" : "false"}">${shown ? "✓ 已在主頁" : "＋ 加到主頁"}</button>
      `;
    } else {
      bar.innerHTML = `<span class="transit-home-tag">釘選後會自動顯示喺主頁「我的巴士」</span>`;
    }
  };

  const showPanel = () => {
    for (const mode of MODES) {
      const panel = root.querySelector(`[data-hub-panel="${mode.id}"]`);
      if (panel) panel.hidden = mode.id !== active;
    }
    paintModes();
    if (started[active]) {
      if (active === "bus") bus?.refresh();
      if (active === "mtr") mtr?.refresh();
      if (active === "gmb") gmb?.start();
      if (active === "citybus") citybus?.start();
      if (active === "parking") parking?.start();
      return;
    }
    started[active] = true;
    if (active === "bus") bus?.start(getBusSelection?.() || { items: [], activeId: "" });
    if (active === "mtr") mtr?.start(getMtrSelection?.() || { stations: [], favorites: [], activeId: "" });
    if (active === "gmb") gmb?.start();
    if (active === "citybus") citybus?.start();
    if (active === "parking") parking?.start();
  };

  const shell = () => {
    root.innerHTML = `
      <div id="transit-modes" class="transit-modes-bar" role="tablist" aria-label="交通工具"></div>
      <div id="transit-mode-bar" class="transit-mode-bar"></div>
      <div data-hub-panel="bus" class="transit-panel"></div>
      <div data-hub-panel="citybus" class="transit-panel" hidden></div>
      <div data-hub-panel="gmb" class="transit-panel" hidden></div>
      <div data-hub-panel="mtr" class="transit-panel" hidden></div>
      <div data-hub-panel="parking" class="transit-panel" hidden></div>
    `;
    const busPanel = root.querySelector('[data-hub-panel="bus"]');
    const busActions = document.createElement("div");
    busActions.className = "transit-hub-actions";
    busPanel.append(busActions);
    const busBody = document.createElement("div");
    busPanel.append(busBody);
    bus = createBus(busBody, null, {
      onStatus,
      actionsEl: busActions,
      onSelectionPersist: (next) => onBusSelection?.(next),
      idPrefix: "hub-bus",
    });
    mtr = createMtr(root.querySelector('[data-hub-panel="mtr"]'), null, {
      onStatus,
      onOpenSettings: () => onOpenMtrSettings?.(),
      onSelectionChange: (next) => onMtrSelection?.(next),
      idPrefix: "hub-mtr",
    });
    gmb = createGmb(root.querySelector('[data-hub-panel="gmb"]'), { onStatus });
    citybus = createCitybus(root.querySelector('[data-hub-panel="citybus"]'), { onStatus });
    parking = createParking(root.querySelector('[data-hub-panel="parking"]'), { mode: "hub", onStatus });
    showPanel();
  };

  root.addEventListener("click", (e) => {
    const toggle = e.target.closest("[data-home-toggle]");
    if (toggle && root.contains(toggle)) {
      e.stopPropagation();
      const id = toggle.dataset.homeToggle;
      const enabled = { ...(getEnabled?.() || {}) };
      const currentlyOn = isModuleOn(enabled, id);
      enabled[id] = !currentlyOn;
      const next = saveModuleEnabled(enabled);
      setEnabled?.(next);
      onEnabledChange?.(next);
      paintModes();
      return;
    }
    const pick = e.target.closest("[data-pick-mode]");
    if (!pick || !root.contains(pick)) return;
    active = pick.dataset.pickMode || "bus";
    showPanel();
  });

  return {
    start() {
      if (!root.querySelector("#transit-modes")) shell();
      else showPanel();
    },
    openMode(modeId) {
      if (MODES.some((m) => m.id === modeId)) active = modeId;
      if (!root.querySelector("#transit-modes")) shell();
      else showPanel();
    },
    refreshToggles() {
      paintModes();
    },
    setBusSelection(next) {
      if (started.bus) bus?.setSelection(next);
    },
    setMtrSelection(next) {
      if (started.mtr) mtr?.setSelection(next);
    },
  };
}
