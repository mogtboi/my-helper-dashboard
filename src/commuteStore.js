/** Device-local commute scene & route/station/pin scene tags. Never synced. */
export const COMMUTE_KEY = "my-helper.commute.v1";

export const SCENES = [
  { id: "all", label: "全部" },
  { id: "work", label: "☀ 返工" },
  { id: "home", label: "🌙 放工" },
];

const listeners = new Set();

function validScene(s) {
  return s === "work" || s === "home" ? s : "all";
}

function saveState(state) {
  const clean = {
    scene: validScene(state?.scene),
    tags: {},
  };
  if (state?.tags && typeof state.tags === "object" && !Array.isArray(state.tags)) {
    for (const [k, v] of Object.entries(state.tags)) {
      if (v === "work" || v === "home") clean.tags[String(k)] = v;
    }
  }
  try {
    localStorage.setItem(COMMUTE_KEY, JSON.stringify(clean));
  } catch {
    /* private mode / quota */
  }
  return clean;
}

export function loadCommute() {
  try {
    const raw = localStorage.getItem(COMMUTE_KEY);
    if (!raw) return { scene: "all", tags: {} };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { scene: "all", tags: {} };
    }
    const tags = {};
    if (parsed.tags && typeof parsed.tags === "object" && !Array.isArray(parsed.tags)) {
      for (const [k, v] of Object.entries(parsed.tags)) {
        if (v === "work" || v === "home") tags[String(k)] = v;
      }
    }
    return { scene: validScene(parsed.scene), tags };
  } catch {
    return { scene: "all", tags: {} };
  }
}

function broadcast(state) {
  for (const fn of listeners) fn(state);
}

export function setCommuteScene(scene) {
  const cur = loadCommute();
  const next = saveState({ ...cur, scene: validScene(scene) });
  broadcast(next);
  return next;
}

export function getItemScene(key, state = loadCommute()) {
  const tag = state?.tags?.[String(key)];
  return tag === "work" || tag === "home" ? tag : "all";
}

export function cycleItemScene(key) {
  const cur = loadCommute();
  const k = String(key);
  const prev = getItemScene(k, cur);
  const nextTag = prev === "all" ? "work" : prev === "work" ? "home" : "all";
  const nextTags = { ...cur.tags };
  if (nextTag === "all") delete nextTags[k];
  else nextTags[k] = nextTag;
  const next = saveState({ ...cur, tags: nextTags });
  broadcast(next);
  return nextTag;
}

export function matchesScene(key, scene = loadCommute().scene, state = loadCommute()) {
  const active = validScene(scene);
  if (active === "all") return true;
  return getItemScene(key, state) === active;
}

export function sceneTagLabel(tag) {
  if (tag === "work") return "☀ 返工";
  if (tag === "home") return "🌙 放工";
  return "全部";
}

export function subscribeCommute(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notifyCommute() {
  broadcast(loadCommute());
}
