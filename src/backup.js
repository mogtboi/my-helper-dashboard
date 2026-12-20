export const BACKUP_KEYS = [
  "my-helper.weather.district.v2",
  "my-helper.bus.v1",
  "my-helper.bus.recent-search.v1",
  "my-helper.mtr.v1",
  "my-helper.gmb-pins.v1",
  "my-helper.citybus-pins.v1",
  "my-helper.parking-pins.v1",
  "my-helper.modules.v1",
  "my-helper.appearance.v1",
  "my-helper.panel-order.v1",
  "my-helper.panel-collapsed.v1",
  "my-helper.commute.v1",
  "my-helper.notes.v1",
  "my-helper.fx-rates.v1",
  "my-helper.arcade-muted.v1",
  "my-helper.arcade.jp-wrong.v1",
  "my-helper.arcade.jp-stats.v1",
  "my-helper.arcade.2048-best.v1",
  "my-helper.hkmap.prefs.v1",
  "my-helper.hkmap.favs.v1",
];

const MUTE_KEY = "my-helper.arcade-muted.v1";
const MAX_BACKUP_BYTES = 262144;

export function exportBackupObject(storage = globalThis.localStorage) {
  const data = {};
  if (storage) {
    for (const key of BACKUP_KEYS) {
      const raw = storage.getItem(key);
      if (raw == null) continue;
      if (key === MUTE_KEY) {
        data[key] = raw === "0" ? "0" : "1";
        continue;
      }
      try {
        data[key] = JSON.parse(raw);
      } catch {
        /* skip malformed entry */
      }
    }
  }
  return {
    app: "my-helper-dashboard",
    version: 1,
    exportedAt: new Date().toISOString(),
    data,
  };
}

export function importBackupText(jsonText, storage = globalThis.localStorage) {
  if (typeof jsonText !== "string" || jsonText.length > MAX_BACKUP_BYTES) {
    return { ok: false, error: "備份檔案過大或格式無效" };
  }
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: "JSON 格式無效" };
  }
  if (
    parsed?.app !== "my-helper-dashboard" ||
    !parsed?.data ||
    typeof parsed.data !== "object" ||
    Array.isArray(parsed.data)
  ) {
    return { ok: false, error: "唔係有效嘅 my helper 備份檔" };
  }
  if (!storage) {
    return { ok: false, error: "呢個環境暫時未能寫入本機儲存" };
  }
  let count = 0;
  for (const key of BACKUP_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(parsed.data, key)) continue;
    const val = parsed.data[key];
    if (val === undefined) continue;
    try {
      if (key === MUTE_KEY) {
        const nextMute = val === "0" || val === 0 || val === false ? "0" : "1";
        storage.setItem(key, nextMute);
      } else {
        storage.setItem(key, JSON.stringify(val));
      }
      count += 1;
    } catch {
      /* ignore quota error on individual key */
    }
  }
  return { ok: true, count };
}

export function downloadBackupJson() {
  if (typeof document === "undefined") return;
  const payload = JSON.stringify(exportBackupObject(), null, 2);
  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const today = new Date().toISOString().slice(0, 10);
  const a = document.createElement("a");
  a.href = url;
  a.download = `my-helper-backup-${today}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
