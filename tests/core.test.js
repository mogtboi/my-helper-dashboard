import test from "node:test";
import assert from "node:assert/strict";

function createMemoryStorage() {
  const map = new Map();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    key(i) {
      return [...map.keys()][i] ?? null;
    },
    removeItem(k) {
      map.delete(k);
    },
    setItem(k, v) {
      map.set(String(k), String(v));
    },
  };
}

globalThis.localStorage = createMemoryStorage();

import { escapeHtml } from "../src/escapeHtml.js";
import {
  BUS_STORAGE_KEY,
  defaultBusItems,
  defaultBusSelection,
  loadBusSelection,
  saveBusSelection,
  togglePinned,
  isPinned,
  clearBusSelection,
} from "../src/busStore.js";
import {
  MTR_STORAGE_KEY,
  defaultMtrSelection,
  loadMtrSelection,
  saveMtrSelection,
  toggleMtrFavorite,
  isMtrFavorite,
  clearMtrSelection,
} from "../src/mtrStore.js";
import { MAX_PINS, loadPins, savePins } from "../src/transitStore.js";
import {
  THEME_OPTIONS,
  ACCENT_OPTIONS,
  loadAppearance,
  saveAppearance,
  applyAppearance,
  loadModuleEnabled,
  saveModuleEnabled,
} from "../src/prefsStore.js";
import { BACKUP_KEYS, exportBackupObject, importBackupText } from "../src/backup.js";
import { weatherTip, forecastHtml } from "../src/weather.js";
import {
  calcRemainingLoan,
  simulateCashflowOpportunity,
  simulateBuyVsTransport,
  simulateEvVsIce,
  PRESETS,
} from "../src/tcoCalc.js";
import {
  haversineMeters,
  normalizeStopName,
  rankStopsByDistance,
  pickOppositeStop,
} from "../src/kmbApi.js";
import { sharedNoticeTime, noticesForPins, homeNoticeHtml } from "../src/traffic.js";
import { vacancyStatus, regionOfPark } from "../src/parking.js";
import { loadCollapsedPanels, saveCollapsedPanels } from "../src/panelOrder.js";
import { loadJpStats, recordJpRound, getJpSummary, makeVocabRound } from "../src/jpQuiz.js";
import proxyWorker from "../workers/proxy.js";

test.beforeEach(() => {
  globalThis.localStorage.clear();
});

test("escapeHtml escapes HTML special characters safely", () => {
  assert.equal(escapeHtml(`<img src=x onerror="alert('xss')">&`), "&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt;&amp;");
  assert.equal(escapeHtml(null), "");
  assert.equal(escapeHtml(undefined), "");
  assert.equal(escapeHtml(42), "42");
});

test("busStore defaults are empty (no hardcoded private defaults) and CRUD roundtrips", () => {
  assert.equal(BUS_STORAGE_KEY, "my-helper.bus.v1");
  assert.deepEqual(defaultBusItems(), []);
  assert.deepEqual(defaultBusSelection().items, []);

  const initial = loadBusSelection();
  assert.deepEqual(initial.items, []);

  const item = {
    route: "1a",
    bound: "outbound",
    serviceType: "1",
    stopId: "ABC123",
    stopName: "尖沙咀碼頭",
    destTc: "中秀茂坪",
  };
  const next = togglePinned(initial, item);
  saveBusSelection(next);
  const loaded = loadBusSelection();
  assert.equal(loaded.items.length, 1);
  assert.equal(loaded.items[0].route, "1A");
  assert.equal(isPinned(loaded, item), true);

  const removed = togglePinned(loaded, loaded.items[0]);
  assert.equal(removed.items.length, 0);

  globalThis.localStorage.setItem(BUS_STORAGE_KEY, "{broken json");
  assert.deepEqual(loadBusSelection().items, []);

  clearBusSelection();
  assert.deepEqual(loadBusSelection().items, []);
});

test("mtrStore defaults are empty and favorites toggle/recover from corrupt JSON", () => {
  assert.equal(MTR_STORAGE_KEY, "my-helper.mtr.v1");
  assert.deepEqual(defaultMtrSelection().stations, []);
  assert.deepEqual(defaultMtrSelection().favorites, []);

  const sta = { id: "TML-TAW", line: "TML", sta: "TAW", nameTc: "大圍", lineTc: "屯馬綫" };
  const afterAdd = toggleMtrFavorite(loadMtrSelection(), sta);
  assert.equal(afterAdd.favorites.length, 1);
  assert.equal(isMtrFavorite(afterAdd, sta), true);

  const loaded = loadMtrSelection();
  assert.equal(loaded.favorites[0].nameTc, "大圍");

  const afterRemove = toggleMtrFavorite(loaded, sta);
  assert.equal(afterRemove.favorites.length, 0);

  globalThis.localStorage.setItem(MTR_STORAGE_KEY, "not-json");
  assert.deepEqual(loadMtrSelection().stations, []);

  saveMtrSelection({ version: 1, stations: [sta], favorites: [] });
  assert.equal(loadMtrSelection().stations.length, 1);
  clearMtrSelection();
  assert.deepEqual(loadMtrSelection().stations, []);
});

test("transitStore pins save/load and cap MAX_PINS", () => {
  assert.equal(MAX_PINS, 8);
  assert.deepEqual(loadPins("gmb"), []);
  const samplePins = Array.from({ length: 10 }, (_, i) => ({ routeId: `${i}`, routeSeq: "1", stopSeq: `${i}` }));
  savePins("gmb", samplePins);
  const loaded = loadPins("gmb");
  assert.equal(loaded.length, MAX_PINS);
});

test("prefsStore appearance light/dark + accents + module toggles work and applyAppearance is Node-safe", () => {
  assert.deepEqual(THEME_OPTIONS.map((t) => t.id), ["dark", "light"]);
  for (const a of ACCENT_OPTIONS) {
    assert.ok(typeof a.lightValue === "string" && a.lightValue.startsWith("#"));
  }
  assert.deepEqual(loadAppearance(), { font: "md", accent: "mint", theme: "dark" });

  const saved = saveAppearance({ font: "lg", accent: "sky", theme: "light" });
  assert.deepEqual(saved, { font: "lg", accent: "sky", theme: "light" });
  assert.deepEqual(loadAppearance(), { font: "lg", accent: "sky", theme: "light" });
  assert.doesNotThrow(() => applyAppearance(saved));

  saveModuleEnabled({ gmb: true, weather: false });
  const mods = loadModuleEnabled();
  assert.equal(mods.gmb, true);
  assert.equal(mods.weather, false);
});

test("backup exports allowlist only and import rejects invalid/oversized payloads", () => {
  const mem = createMemoryStorage();
  mem.setItem("my-helper.appearance.v1", JSON.stringify({ font: "xl", accent: "rose", theme: "light" }));
  mem.setItem("my-helper.arcade-muted.v1", "0");
  mem.setItem("unrelated.secret", "should-not-export");

  const exported = exportBackupObject(mem);
  assert.equal(exported.app, "my-helper-dashboard");
  assert.equal(exported.version, 1);
  assert.deepEqual(exported.data["my-helper.appearance.v1"], { font: "xl", accent: "rose", theme: "light" });
  assert.equal(exported.data["my-helper.arcade-muted.v1"], "0");
  assert.equal("unrelated.secret" in exported.data, false);
  assert.ok(BACKUP_KEYS.includes("my-helper.gmb-pins.v1"));

  const target = createMemoryStorage();
  const payloadWithExtra = JSON.stringify({
    ...exported,
    data: { ...exported.data, injectedKey: "evil" },
  });
  const okRes = importBackupText(payloadWithExtra, target);
  assert.equal(okRes.ok, true);
  assert.equal(okRes.count, 2);
  assert.equal(target.getItem("my-helper.arcade-muted.v1"), "0");
  assert.equal(target.getItem("injectedKey"), null);

  assert.equal(importBackupText("not json", target).ok, false);
  assert.equal(importBackupText(JSON.stringify({ app: "other", data: {} }), target).ok, false);
  assert.equal(importBackupText(JSON.stringify({ app: "my-helper-dashboard", data: [] }), target).ok, false);
  assert.equal(importBackupText("x".repeat(262145), target).ok, false);
});

test("weatherTip differentiates rain/heat/UV and forecastHtml escapes XSS", () => {
  assert.match(weatherTip({ iconCode: 62 }), /帶遮/);
  const hotTip = weatherTip({ temp: 34, uvValue: 3 });
  assert.match(hotTip, /酷熱|補水/);
  assert.doesNotMatch(hotTip, /紫外線高/);
  assert.match(weatherTip({ temp: 24, uvValue: 10 }), /UV 偏高|防曬/);

  const html = forecastHtml({
    weatherForecast: [
      {
        week: "<script>evil()</script>",
        forecastWeather: `晴 & "熱"`,
        forecastMintemp: { value: 25 },
        forecastMaxtemp: { value: 31 },
        PSR: "Low",
      },
    ],
  });
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;evil\(\)&lt;\/script&gt;/);
  assert.match(html, /晴 &amp; &quot;熱&quot;/);
});

test("tcoCalc loan payoff, compounding cashflow, $0 parking/tunnel simulations", () => {
  assert.equal(calcRemainingLoan(200000, 3, 5, "APR", 0), 200000);
  assert.equal(calcRemainingLoan(200000, 3, 5, "APR", 60), 0);
  const aprMid = calcRemainingLoan(200000, 4, 5, "APR", 24);
  const flatMid = calcRemainingLoan(200000, 2.5, 5, "FLAT", 24);
  assert.ok(aprMid > 100000 && aprMid < 200000);
  assert.ok(flatMid > 100000 && flatMid < 200000);

  const opp = simulateCashflowOpportunity({
    down: 60000,
    loanMonthlyPayment: 4000,
    loanMonths: 60,
    annualOps: 24000,
    yearlyTaxSaves: [0, 0, 0, 0, 0],
    altTransportMonthly: 2000,
    horizonYears: 5,
    annualReturnPct: 6,
  });
  assert.equal(opp.yearEnds.length, 5);
  assert.ok(opp.final > 60000);

  const zeroPark = simulateBuyVsTransport({
    ...PRESETS.evFamily,
    horizon: 5,
    monthlyParking: 0,
    monthlyHourlyTunnel: 0,
    corpTaxEnabled: false,
    corpTaxRatePct: 16.5,
  });
  assert.equal(zeroPark.mode, "buyVsTransport");
  assert.equal(zeroPark.years.length, 5);
  assert.ok(Number.isFinite(zeroPark.buyNetTco));

  const evIce = simulateEvVsIce({
    ...PRESETS.evFamily,
    horizon: 5,
    monthlyParking: 0,
    monthlyHourlyTunnel: 0,
    corpTaxEnabled: true,
    corpTaxRatePct: 16.5,
  });
  assert.equal(evIce.mode, "evVsIce");
  assert.equal(evIce.years.length, 5);
  assert.ok(evIce.corpTaxTotal > 0);
});

test("kmbApi distance, normalization, and opposite stop selection work deterministically", () => {
  assert.equal(haversineMeters(22.3, 114.17, 22.3, 114.17), 0);
  const dist = haversineMeters(22.3027, 114.1772, 22.3193, 114.1694);
  assert.ok(dist > 1500 && dist < 2500);

  assert.equal(normalizeStopName("大埔墟鐵路站 (TP801)"), "大埔墟鐵路站");
  const ranked = rankStopsByDistance(
    [
      { stopId: "far", lat: "22.35", lng: "114.2" },
      { stopId: "near", lat: "22.303", lng: "114.177" },
    ],
    22.3027,
    114.1772
  );
  assert.equal(ranked[0].stopId, "near");

  const opp = pickOppositeStop(
    [
      { stopId: "A", nameTc: "旺角站 (MK101)", lat: 22.319, lng: 114.169 },
      { stopId: "B", nameTc: "太子站 (PE201)", lat: 22.324, lng: 114.168 },
    ],
    { nameTc: "旺角站 (MK999)", lat: 22.3192, lng: 114.1691 }
  );
  assert.equal(opp.stopId, "A");
});

test("traffic notices match pins cleanly without substring false positives and escape XSS", () => {
  const notices = [
    { id: "1", title: "路線 101 改道", detail: "101 暫停", regions: ["KLN"] },
    { id: "2", title: "<img src=x onerror=evil()>", detail: "途經 1A 近尖沙咀", regions: ["KLN"] },
  ];
  const onlyRoute1 = noticesForPins(notices, { routes: ["1"], names: [] }, 5);
  assert.equal(onlyRoute1.length, 0);

  const hit1A = noticesForPins(notices, { routes: ["1A"], names: [] }, 5);
  assert.equal(hit1A.length, 1);
  assert.equal(hit1A[0].id, "2");

  const html = homeNoticeHtml(hit1A);
  assert.doesNotMatch(html, /<img/);
  assert.match(html, /&lt;img src=x onerror=evil\(\)&gt;/);

  assert.equal(sharedNoticeTime([{ time: "10:00" }, { time: "10:00" }]), "10:00");
  assert.equal(sharedNoticeTime([{ time: "10:00" }, { time: "10:05" }]), "");
});

test("parking vacancyStatus and regionOfPark handle types A/B/C and regions", () => {
  assert.deepEqual(vacancyStatus({ vacancy_type: "C", vacancy: 5 }), { live: false, spaces: -1, text: "⚪ 關閉", tone: "closed" });
  assert.deepEqual(vacancyStatus({ vacancy_type: "A", vacancy: 0 }), { live: true, spaces: 0, text: "🔴 已滿", tone: "full" });
  assert.deepEqual(vacancyStatus({ vacancy_type: "A", vacancy: 12 }), { live: true, spaces: 12, text: "🟢 剩 12 位", tone: "ok" });
  assert.deepEqual(vacancyStatus({ vacancy_type: "B", vacancy: 1 }), { live: true, spaces: 1, text: "🟢 有車位", tone: "ok" });
  assert.equal(vacancyStatus({ vacancy_type: "A", vacancy: -1 }).tone, "none");

  assert.equal(regionOfPark({ address: { region: "香港九龍" } }), "kln");
  assert.equal(regionOfPark({ address: { region: "港島中區" } }), "hki");
  assert.equal(regionOfPark({ address: { region: "NT" } }), "nt");
});

test("worker proxy validates query parameters (400) and rejects unknown paths (404)", async () => {
  const res404 = await proxyWorker.fetch(new Request("https://proxy.example/unknown"));
  assert.equal(res404.status, 404);

  const missingBus = await proxyWorker.fetch(new Request("https://proxy.example/api/bus/eta"));
  assert.equal(missingBus.status, 400);

  const badBus = await proxyWorker.fetch(new Request("https://proxy.example/api/bus/eta?stopId=../bad&route=1A"));
  assert.equal(badBus.status, 400);

  const badSvc = await proxyWorker.fetch(
    new Request("https://proxy.example/api/bus/eta?stopId=0123456789ABCDEF&route=1A&serviceType=abc")
  );
  assert.equal(badSvc.status, 400);
});

test("panelOrder collapse store persists only valid panel ids", () => {
  assert.deepEqual(loadCollapsedPanels(), {});
  saveCollapsedPanels({ weather: true, radio: true, unknown: true, bus: false });
  assert.deepEqual(loadCollapsedPanels(), { weather: true, radio: true });
});

test("jpQuiz stats track streak/best and vocab modes never leak romaji into choices", () => {
  const day1 = new Date("2026-12-05T10:00:00Z");
  const day2 = new Date("2026-12-06T10:00:00Z");

  assert.equal(loadJpStats(day1).todayCount, 0);
  const r1 = recordJpRound({ levelKey: "lv1-kata", correct: 8, total: 10 }, day1);
  assert.equal(r1.isNewBest, true);
  assert.equal(r1.stats.todayCount, 10);
  assert.equal(r1.stats.streakDays, 1);

  const r2 = recordJpRound({ levelKey: "lv1-kata", correct: 9, total: 10 }, day2);
  assert.equal(r2.isNewBest, true);
  assert.equal(r2.stats.streakDays, 2);
  assert.equal(r2.stats.bestByLevel["lv1-kata"], 9);
  assert.equal(getJpSummary(day2).todayCount, 10);

  for (const mode of ["std", "kana", "reading"]) {
    const qs = makeVocabRound(undefined, mode, 10);
    assert.equal(qs.length, 10);
    for (const q of qs) {
      assert.equal(q.choices.length, 4);
      for (const c of q.choices) {
        assert.equal(/[A-Za-z]/.test(c), false);
      }
      if (mode === "reading") {
        assert.equal(/（/.test(q.prompt), false);
        assert.equal(/（/.test(q.answer), false);
      }
    }
  }
});
