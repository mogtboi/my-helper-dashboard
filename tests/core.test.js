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
  SHORTCUT_OPTIONS,
  loadAppearance,
  saveAppearance,
  applyAppearance,
  loadModuleEnabled,
  saveModuleEnabled,
} from "../src/prefsStore.js";
import { BACKUP_KEYS, exportBackupObject, importBackupText } from "../src/backup.js";
import { weatherTip, forecastHtml } from "../src/weather.js";
import {
  haversineMeters,
  normalizeStopName,
  rankStopsByDistance,
  pickOppositeStop,
} from "../src/kmbApi.js";
import { sharedNoticeTime, noticesForPins, homeNoticeHtml } from "../src/traffic.js";
import { vacancyStatus, regionOfPark } from "../src/parking.js";
import {
  DEFAULT_PANEL_ORDER,
  loadPanelOrder,
  savePanelOrder,
  loadCollapsedPanels,
  saveCollapsedPanels,
} from "../src/panelOrder.js";
import {
  buildUnifiedBusList,
  filterUnifiedBusList,
  formatUnifiedEta,
} from "../src/homeBus.js";
import {
  loadCommute,
  setCommuteScene,
  getItemScene,
  cycleItemScene,
  matchesScene,
  sceneTagLabel,
} from "../src/commuteStore.js";
import {
  parseAmount,
  fxAfterForeign,
  fxQuote,
  convertErApiRates,
  calcSplitBill,
} from "../src/fxPage.js";
import {
  createEmptyGrid,
  slideLine,
  moveGrid,
  canMove,
  spawnTile,
  load2048Best,
  save2048Best,
} from "../src/game2048.js";
import {
  loadJpStats,
  recordJpRound,
  getJpSummary,
  makeVocabRound,
  makeListenRound,
  makeParticleRound,
  NUM_TIME_VOCAB,
  N4_VOCAB,
  PARTICLE_QUIZ,
  N3_VOCAB,
} from "../src/jpQuiz.js";
import {
  NOTES_KEY,
  MAX_NOTES,
  loadNotes,
  saveNotes,
  addNote,
  toggleNote,
  deleteNote,
  clearDoneNotes,
} from "../src/notes.js";
import { MTR_LINES } from "../src/mtrLines.js";
import {
  HKMAP_PREFS_KEY,
  HKMAP_FAVS_KEY,
  MTR_STATION_COORDS,
  resolveCommuteDirection,
  parseAedResponse,
  parseTdCameraCsv,
  filterCamerasAlongCoords,
  searchTransitUnified,
  loadMapPrefs,
  saveMapPrefs,
  loadMapFavs,
  toggleMapFav,
} from "../src/hkMapData.js";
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

test("prefsStore appearance light/dark + accents + shortcut + module toggles work and applyAppearance is Node-safe", () => {
  assert.deepEqual(THEME_OPTIONS.map((t) => t.id), ["dark", "light"]);
  assert.ok(SHORTCUT_OPTIONS.some((s) => s.id === "fx"));
  for (const a of ACCENT_OPTIONS) {
    assert.ok(typeof a.lightValue === "string" && a.lightValue.startsWith("#"));
  }
  assert.deepEqual(loadAppearance(), { font: "md", accent: "mint", theme: "dark", shortcut: "none" });

  const saved = saveAppearance({ font: "lg", accent: "sky", theme: "light", shortcut: "fx" });
  assert.deepEqual(saved, { font: "lg", accent: "sky", theme: "light", shortcut: "fx" });
  assert.deepEqual(loadAppearance(), { font: "lg", accent: "sky", theme: "light", shortcut: "fx" });
  assert.equal(saveAppearance({ shortcut: "invalid" }).shortcut, "none");
  assert.doesNotThrow(() => applyAppearance(saved));

  const defaults = loadModuleEnabled();
  assert.equal(defaults.bus, true);
  assert.equal(defaults.mtr, true);
  assert.equal(defaults.clock, true);
  assert.equal(defaults.weather, true);
  assert.equal(defaults.holiday, false);
  assert.equal(defaults.notes, false);
  assert.equal(defaults.parking, false);

  saveModuleEnabled({ parking: true, weather: false });
  const mods = loadModuleEnabled();
  assert.equal(mods.parking, true);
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

test("homeBus merges KMB, Citybus, and GMB pins with preserved commute keys and formats ETAs cleanly", () => {
  assert.deepEqual(buildUnifiedBusList({ kmbItems: [], ctbPins: [], gmbPins: [] }), []);

  const merged = buildUnifiedBusList({
    kmbItems: [
      { id: "1A::ABC123::outbound", route: "1A", bound: "outbound", serviceType: "1", stopId: "ABC123", stopName: "旺角奶路臣街", destName: "尖沙咀碼頭" },
    ],
    ctbPins: [
      { stop: "001234", route: "969", dir: "O", name: "天水圍市中心總站", dest: "銅鑼灣（摩頓台）" },
    ],
    gmbPins: [
      { routeId: "2001", routeSeq: "1", stopSeq: "3", stopId: "99", routeCode: "808", region: "NT", name: "威爾斯親王醫院", orig: "錦英苑", dest: "威爾斯親王醫院" },
    ],
  });
  assert.equal(merged.length, 3);
  assert.equal(merged[0].commuteKey, "bus:1A::ABC123::outbound");
  assert.equal(merged[1].commuteKey, "citybus:001234-969-O");
  assert.equal(merged[2].commuteKey, "gmb:2001-1-3");

  cycleItemScene("bus:1A::ABC123::outbound"); // -> work
  cycleItemScene("citybus:001234-969-O");
  cycleItemScene("citybus:001234-969-O"); // -> home
  const workOnly = filterUnifiedBusList(merged, "work", loadCommute());
  assert.equal(workOnly.length, 1);
  assert.equal(workOnly[0].op, "kmb");

  const homeOnly = filterUnifiedBusList(merged, "home", loadCommute());
  assert.equal(homeOnly.length, 1);
  assert.equal(homeOnly[0].op, "ctb");

  assert.equal(formatUnifiedEta(null).loading, true);
  assert.equal(formatUnifiedEta({ mins: [0, 7, 15], note: "" }).primary, "即將");
  assert.equal(formatUnifiedEta({ mins: [0, 7, 15], note: "" }).soon, true);
  assert.equal(formatUnifiedEta({ mins: [4, 12], note: "原定班次" }).sub, "12分 · 原定班次");
  assert.equal(formatUnifiedEta({ mins: [], err: "逾時" }).primary, "暫無");

  // Extreme 40+ char names & XSS payloads remain plain text when escaped
  const extreme = buildUnifiedBusList({
    kmbItems: [{
      id: "968X::S1::outbound",
      route: "968X",
      bound: "outbound",
      stopId: "S1",
      stopName: "元朗西鐵站公共運輸交匯處超級極長車站名稱測試超過四十個字元點點點點點點測試測試測試",
      destName: "往 銅鑼灣<img src=x onerror=alert(1)>",
    }],
  });
  assert.equal(extreme.length, 1);
  assert.ok(extreme[0].stopName.length > 40);
  assert.equal(extreme[0].dest, "銅鑼灣<img src=x onerror=alert(1)>");
  assert.equal(escapeHtml(extreme[0].dest).includes("<img"), false);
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

test("panelOrder collapse store persists only valid panel ids and migrates legacy default order", () => {
  assert.deepEqual(loadCollapsedPanels(), {});
  saveCollapsedPanels({ weather: true, mtr: true, radio: true, unknown: true, bus: false });
  assert.deepEqual(loadCollapsedPanels(), { weather: true, mtr: true });

  // Untouched legacy default order auto-migrates to new bus-first order
  globalThis.localStorage.setItem(
    "my-helper.panel-order.v1",
    JSON.stringify(["clock", "weather", "holiday", "notes", "bus", "mtr", "gmb", "citybus", "parking", "radio"])
  );
  assert.deepEqual(loadPanelOrder(), DEFAULT_PANEL_ORDER);
  assert.equal(loadPanelOrder()[0], "bus");

  // User-customized order is preserved (filtering removed panels)
  savePanelOrder(["mtr", "bus", "weather", "notes", "holiday", "parking"]);
  assert.equal(loadPanelOrder()[0], "mtr");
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

  assert.ok(NUM_TIME_VOCAB.length >= 30);
  assert.ok(N4_VOCAB.length >= 35);
  const listenVocab = makeListenRound(N4_VOCAB, true, 10);
  assert.equal(listenVocab.length, 10);
  for (const q of listenVocab) {
    assert.equal(q.listen, true);
    assert.equal(q.choices.length, 4);
    for (const c of q.choices) assert.equal(/[A-Za-z]/.test(c), false);
  }
  const listenKana = makeListenRound([["あ", "a"], ["い", "i"], ["う", "u"], ["え", "e"], ["お", "o"]], false, 5);
  for (const q of listenKana) {
    assert.equal(q.listen, true);
    assert.equal(/[A-Za-z]/.test(q.answer), false);
  }
});

test("commuteStore cycles tags and filters scenes cleanly", () => {
  assert.equal(loadCommute().scene, "all");
  assert.equal(getItemScene("bus:1A"), "all");
  assert.equal(cycleItemScene("bus:1A"), "work");
  assert.equal(sceneTagLabel(getItemScene("bus:1A")), "☀ 返工");
  setCommuteScene("work");
  assert.equal(matchesScene("bus:1A"), true);
  assert.equal(matchesScene("bus:2A"), false);
  setCommuteScene("home");
  assert.equal(matchesScene("bus:1A"), false);
  assert.equal(cycleItemScene("bus:1A"), "home");
  assert.equal(matchesScene("bus:1A"), true);
  assert.equal(cycleItemScene("bus:1A"), "all");
  setCommuteScene("all");
  assert.equal(matchesScene("bus:2A"), true);
});

test("fxPage calculations, open.er-api conversion, and AA bill splitting work accurately", () => {
  assert.equal(parseAmount("85+15.5"), 100.5);
  assert.equal(parseAmount("abc"), null);
  assert.equal(fxAfterForeign(11000, "jp"), 10000);
  const q = fxQuote({ sticker: 10000, refundPct: 0, rate: 0.052, cashbackPct: 4 });
  assert.equal(q.cashHkd, 520);
  assert.ok(q.cardNetHkd < q.cardBefore);

  const conv = convertErApiRates({ JPY: 19.23, USD: 0.1282, BAD: -1 });
  assert.ok(conv.JPY > 0.05 && conv.JPY < 0.055);
  assert.ok(conv.USD > 7.7 && conv.USD < 7.9);
  assert.equal("BAD" in conv, false);

  const split = calcSplitBill({ total: 500, people: 4, servicePct: 10, rateToHkd: 1 });
  assert.equal(split.serviceAmt, 50);
  assert.equal(split.grandTotal, 550);
  assert.equal(split.perPerson, 137.5);
  assert.equal(split.perPersonCeil, 138);
});

test("game2048 merges single pairs per swipe, moves all directions, and saves best score", () => {
  assert.deepEqual(slideLine([2, 2, 2, 2]), { line: [4, 4, 0, 0], gained: 8 });
  assert.deepEqual(slideLine([2, 0, 2, 4]), { line: [4, 4, 0, 0], gained: 4 });

  const start = [
    2, 2, 0, 0,
    4, 0, 4, 0,
    0, 0, 0, 2,
    0, 0, 0, 0,
  ];
  const left = moveGrid(start, "left");
  assert.equal(left.moved, true);
  assert.equal(left.gained, 12);
  assert.deepEqual(left.grid.slice(0, 12), [
    4, 0, 0, 0,
    8, 0, 0, 0,
    2, 0, 0, 0,
  ]);

  const right = moveGrid([0, 0, 2, 2, ...new Array(12).fill(0)], "right");
  assert.equal(right.grid[3], 4);
  assert.equal(right.moved, true);

  const up = moveGrid([0, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0], "up");
  assert.equal(up.grid[0], 4);
  assert.equal(up.gained, 4);

  const blocked = [
    2, 4, 2, 4,
    4, 2, 4, 2,
    2, 4, 2, 4,
    4, 2, 4, 2,
  ];
  assert.equal(canMove(blocked), false);
  assert.equal(moveGrid(blocked, "left").moved, false);

  const spawned = spawnTile(createEmptyGrid(), () => 0.5);
  assert.equal(spawned.filter((v) => v === 2).length, 1);

  assert.equal(load2048Best(), 0);
  save2048Best(2048);
  assert.equal(load2048Best(), 2048);
  assert.ok(BACKUP_KEYS.includes("my-helper.commute.v1"));
  assert.ok(BACKUP_KEYS.includes("my-helper.arcade.2048-best.v1"));
  assert.ok(BACKUP_KEYS.includes("my-helper.notes.v1"));
});

test("notes store handles CRUD, 120-char trim, 50-item cap, and corrupt JSON recovery", () => {
  assert.deepEqual(loadNotes(), []);

  globalThis.localStorage.setItem(NOTES_KEY, "{bad-json");
  assert.deepEqual(loadNotes(), []);

  const longText = `  ${"買".repeat(140)}  `;
  let list = addNote([], longText);
  assert.equal(list.length, 1);
  assert.equal(list[0].text.length, 120);
  assert.equal(list[0].done, false);

  assert.equal(addNote(list, "   ").length, 1);

  const id = list[0].id;
  list = toggleNote(list, id);
  assert.equal(list[0].done, true);

  list = addNote(list, "帶遮同八達通");
  assert.equal(list.length, 2);
  assert.equal(list[0].text, "帶遮同八達通");

  list = clearDoneNotes(list);
  assert.equal(list.length, 1);
  assert.equal(list[0].text, "帶遮同八達通");

  list = deleteNote(list, list[0].id);
  assert.deepEqual(list, []);

  let full = [];
  for (let i = 0; i < MAX_NOTES + 5; i += 1) {
    full = addNote(full, `item-${i}`);
  }
  assert.equal(full.length, MAX_NOTES);
  saveNotes(full);
  assert.equal(loadNotes().length, MAX_NOTES);
});

test("jpQuiz Lv.8 particles and Lv.9 N3 vocab keep 4 choices and zero Latin choices", () => {
  assert.ok(PARTICLE_QUIZ.length >= 16);
  assert.ok(N3_VOCAB.length >= 20);

  const particleRound = makeParticleRound(PARTICLE_QUIZ, false, 10);
  assert.equal(particleRound.length, 10);
  for (const q of particleRound) {
    assert.equal(q.particle, true);
    assert.equal(q.listen, false);
    assert.equal(q.choices.length, 4);
    assert.ok(q.choices.includes(q.answer));
    assert.ok(q.prompt.includes("＿＿"));
    for (const c of q.choices) assert.equal(/[A-Za-z]/.test(c), false);
  }

  const particleListen = makeParticleRound(PARTICLE_QUIZ, true, 10);
  assert.equal(particleListen.length, 10);
  assert.equal(particleListen[0].listen, true);
  assert.ok(particleListen[0].speak && !particleListen[0].speak.includes("＿"));

  for (const mode of ["std", "kana", "reading"]) {
    const n3 = makeVocabRound(N3_VOCAB, mode, 10);
    assert.equal(n3.length, 10);
    for (const q of n3) {
      assert.equal(q.choices.length, 4);
      assert.ok(q.choices.includes(q.answer));
      for (const c of q.choices) assert.equal(/[A-Za-z]/.test(c), false);
    }
  }
});

test("hkMapData covers all MTR stations, unified search, AED/TD parsers, commute direction, and prefs", () => {
  // Every station in MTR_LINES must have valid HK WGS84 coordinates
  for (const line of MTR_LINES) {
    for (const st of line.stations) {
      const c = MTR_STATION_COORDS[st.sta];
      assert.ok(Array.isArray(c) && c.length === 2, `Missing coords for ${line.code}-${st.sta}`);
      assert.ok(c[0] > 113.8 && c[0] < 114.5);
      assert.ok(c[1] > 22.1 && c[1] < 22.6);
    }
  }

  // Unified search: 2-station MTR pair "火炭 金鐘" -> EAL DOWN
  const pairHits = searchTransitUnified("火炭 金鐘", { mtrLines: MTR_LINES });
  assert.ok(pairHits.length >= 1);
  assert.equal(pairHits[0].type, "mtr");
  assert.equal(pairHits[0].lineCode, "EAL");
  assert.equal(pairHits[0].sta, "FOT");
  assert.equal(pairHits[0].dir, "DOWN");

  // Unified search: interleaves KMB & Citybus route "1"
  const busHits = searchTransitUnified("1", {
    kmbRoutes: [{ route: "1", bound: "O", service_type: "1", orig_tc: "竹園邨", dest_tc: "尖沙咀碼頭" }],
    ctbRoutes: [{ route: "1", orig_tc: "中環", dest_tc: "跑馬地" }],
    mtrLines: MTR_LINES,
  });
  assert.ok(busHits.some((h) => h.type === "kmb" && h.route === "1"));
  assert.ok(busHits.some((h) => h.type === "ctb" && h.route === "1"));

  // AED parser handles both 2025+ t45p50 and legacy topWait
  const aed = parseAedResponse({
    updateTime: "2026-12-20 10:00",
    waitTime: [
      { hospName: "威爾斯親王醫院", t45p50: "約 1.5 小時" },
      { hospName: "伊利沙伯醫院", topWait: "超過 5 小時" },
    ],
  });
  assert.equal(aed.items.length, 2);
  assert.equal(aed.items[0].severity, "low");
  assert.ok(aed.items[0].lng != null && aed.items[0].lat != null);
  assert.equal(aed.items[1].severity, "high");

  // TD camera CSV parser + route proximity filter
  const csv = [
    "key,region,description,latitude,longitude,url",
    'H207F,港島,"海底隧道, 香港入口",22.2818,114.1812,https://tdcctv.data.one.gov.hk/H207F.JPG',
    "BAD1,外地,無效座標,40.0,116.0,https://tdcctv.data.one.gov.hk/BAD1.JPG",
  ].join("\n");
  const cams = parseTdCameraCsv(csv);
  assert.equal(cams.length, 1);
  assert.equal(cams[0].desc, "海底隧道, 香港入口");
  const near = filterCamerasAlongCoords(cams, [[114.181, 22.282]], 400);
  assert.equal(near.length, 1);
  assert.equal(filterCamerasAlongCoords(cams, [[113.97, 22.4]], 400).length, 0);

  // Commute direction
  const fav = { id: "kmb:1", type: "kmb", morningDir: "O", dir: "O", autoCommute: true };
  assert.equal(resolveCommuteDirection(fav, 8), "O");
  assert.equal(resolveCommuteDirection(fav, 18), "I");

  // Prefs normalize legacy styleMode (e.g. "night") -> "street", preserve "aerial"
  saveMapPrefs({ styleMode: "night", powerSave: false, handSide: "left", layers: { temps: true, aed: true, cameras: false } });
  const normalizedPrefs = loadMapPrefs();
  assert.equal(normalizedPrefs.styleMode, "street");
  assert.equal(normalizedPrefs.handSide, "left");
  assert.equal(normalizedPrefs.layers.aed, true);

  saveMapPrefs({ styleMode: "aerial", powerSave: true, handSide: "right", layers: { temps: false, aed: false, cameras: true } });
  assert.equal(loadMapPrefs().styleMode, "aerial");

  assert.equal(toggleMapFav(fav).saved, true);
  assert.equal(loadMapFavs().length, 1);
  assert.equal(toggleMapFav(fav).saved, false);
  assert.equal(loadMapFavs().length, 0);
  assert.ok(BACKUP_KEYS.includes(HKMAP_PREFS_KEY));
  assert.ok(BACKUP_KEYS.includes(HKMAP_FAVS_KEY));
});
