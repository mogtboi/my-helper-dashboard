/**
 * 2048 game for Arcade. Zero external deps, device-local high score only.
 */
import { isMuted, playSfx, stopBgm } from "./audioEngine.js";

export const BEST_2048_KEY = "my-helper.arcade.2048-best.v1";

export function load2048Best() {
  try {
    const raw = Number(localStorage.getItem(BEST_2048_KEY) || "0");
    return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
  } catch {
    return 0;
  }
}

export function save2048Best(score) {
  const n = Math.max(0, Math.floor(Number(score) || 0));
  try {
    localStorage.setItem(BEST_2048_KEY, String(n));
  } catch {
    /* private mode / quota */
  }
  return n;
}

export function createEmptyGrid() {
  return new Array(16).fill(0);
}

/** Slide a 4-cell line toward index 0, merging adjacent equal tiles at most once per move. */
export function slideLine(line) {
  const nums = (line || []).filter((n) => n > 0);
  const out = [];
  let gained = 0;
  for (let i = 0; i < nums.length; i += 1) {
    if (i + 1 < nums.length && nums[i] === nums[i + 1]) {
      const merged = nums[i] * 2;
      out.push(merged);
      gained += merged;
      i += 1;
    } else {
      out.push(nums[i]);
    }
  }
  while (out.length < 4) out.push(0);
  return { line: out, gained };
}

export function moveGrid(grid, dir) {
  const next = new Array(16).fill(0);
  let gained = 0;

  for (let i = 0; i < 4; i += 1) {
    let slice;
    if (dir === "left") {
      slice = [grid[i * 4], grid[i * 4 + 1], grid[i * 4 + 2], grid[i * 4 + 3]];
    } else if (dir === "right") {
      slice = [grid[i * 4 + 3], grid[i * 4 + 2], grid[i * 4 + 1], grid[i * 4]];
    } else if (dir === "up") {
      slice = [grid[i], grid[4 + i], grid[8 + i], grid[12 + i]];
    } else if (dir === "down") {
      slice = [grid[12 + i], grid[8 + i], grid[4 + i], grid[i]];
    } else {
      return { grid: grid.slice(), gained: 0, moved: false };
    }

    const res = slideLine(slice);
    gained += res.gained;
    const line = dir === "right" || dir === "down" ? res.line.slice().reverse() : res.line;

    if (dir === "left" || dir === "right") {
      for (let c = 0; c < 4; c += 1) next[i * 4 + c] = line[c];
    } else {
      for (let r = 0; r < 4; r += 1) next[r * 4 + i] = line[r];
    }
  }

  let moved = false;
  for (let idx = 0; idx < 16; idx += 1) {
    if (next[idx] !== grid[idx]) {
      moved = true;
      break;
    }
  }
  return { grid: next, gained, moved };
}

export function canMove(grid) {
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 4; c += 1) {
      const val = grid[r * 4 + c];
      if (val === 0) return true;
      if (c < 3 && val === grid[r * 4 + c + 1]) return true;
      if (r < 3 && val === grid[(r + 1) * 4 + c]) return true;
    }
  }
  return false;
}

export function spawnTile(grid, rng = Math.random) {
  const empty = [];
  for (let i = 0; i < 16; i += 1) {
    if (grid[i] === 0) empty.push(i);
  }
  if (!empty.length) return grid.slice();
  const next = grid.slice();
  const pick = empty[Math.floor(rng() * empty.length)];
  next[pick] = rng() < 0.9 ? 2 : 4;
  return next;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

export function mountGame2048(root, { onBack, bindMute }) {
  stopBgm();
  let grid = createEmptyGrid();
  let score = 0;
  let best = load2048Best();
  let prevState = null;
  let won = false;
  let winAck = false;
  let over = false;
  let touchStart = null;

  const newGame = () => {
    grid = spawnTile(spawnTile(createEmptyGrid()));
    score = 0;
    prevState = null;
    won = false;
    winAck = false;
    over = false;
    paint();
  };

  root.replaceChildren();
  const page = el("div", "arcade-page g2048-page");
  const head = el("div", "arcade-head");
  head.append(el("h2", "", "2048"));
  const mute = el("button", "arcade-sfx");
  mute.type = "button";
  bindMute(mute);
  head.append(mute);

  const back = el("button", "arcade-text-btn", "← 返回 Arcade");
  back.type = "button";

  const topBar = el("div", "g2048-top");
  const kpiWrap = el("div", "g2048-kpis");
  const scoreBox = el("div", "g2048-kpi");
  const scoreVal = el("strong", "g2048-kpi-val", "0");
  scoreBox.append(el("span", "g2048-kpi-lbl", "分數"), scoreVal);
  const bestBox = el("div", "g2048-kpi");
  const bestVal = el("strong", "g2048-kpi-val", String(best));
  bestBox.append(el("span", "g2048-kpi-lbl", "最高"), bestVal);
  kpiWrap.append(scoreBox, bestBox);

  const ctrlWrap = el("div", "g2048-ctrls");
  const undoBtn = el("button", "split-pill", "↶ 復原一步");
  undoBtn.type = "button";
  const restartBtn = el("button", "split-pill", "↻ 重來");
  restartBtn.type = "button";
  ctrlWrap.append(undoBtn, restartBtn);
  topBar.append(kpiWrap, ctrlWrap);

  const banner = el("div", "g2048-banner");
  banner.hidden = true;

  const board = el("div", "g2048-board");
  board.setAttribute("role", "grid");
  board.setAttribute("aria-label", "2048 棋盤，可上下左右滑動或用方向鍵");

  const cells = [];
  for (let i = 0; i < 16; i += 1) {
    const cell = el("div", "g2048-tile g2048-t-0", "");
    board.append(cell);
    cells.push(cell);
  }

  const hint = el("p", "muted arcade-intro", "單手上下左右滑動合併方塊（電腦可用方向鍵／WASD）。");

  const paint = () => {
    scoreVal.textContent = String(score);
    bestVal.textContent = String(best);
    undoBtn.disabled = !prevState;

    for (let i = 0; i < 16; i += 1) {
      const v = grid[i];
      const cell = cells[i];
      const cls = v === 0 ? "g2048-t-0" : v <= 2048 ? `g2048-t-${v}` : "g2048-t-big";
      cell.className = `g2048-tile ${cls}`;
      cell.textContent = v > 0 ? String(v) : "";
    }

    if (over) {
      banner.hidden = false;
      banner.replaceChildren(
        el("span", "", `遊戲結束 · 分數 ${score}`),
        (() => {
          const b = el("button", "split-pill", "再玩一局");
          b.type = "button";
          b.addEventListener("click", newGame);
          return b;
        })()
      );
    } else if (won && !winAck) {
      banner.hidden = false;
      banner.replaceChildren(
        el("span", "", "🎉 成功合成 2048！"),
        (() => {
          const cont = el("button", "split-pill", "繼續挑戰");
          cont.type = "button";
          cont.addEventListener("click", () => {
            winAck = true;
            paint();
          });
          return cont;
        })()
      );
    } else {
      banner.hidden = true;
      banner.replaceChildren();
    }
  };

  const step = (dir) => {
    if (over) return;
    const res = moveGrid(grid, dir);
    if (!res.moved) return;
    prevState = { grid: grid.slice(), score, won, winAck };
    grid = spawnTile(res.grid);
    score += res.gained;
    if (score > best) {
      best = save2048Best(score);
    }
    if (!won && grid.some((v) => v >= 2048)) won = true;
    over = !canMove(grid);
    if (!isMuted()) {
      if (over) playSfx("ng");
      else if (res.gained > 0) playSfx("ok");
      else playSfx("tap");
    }
    paint();
  };

  undoBtn.addEventListener("click", () => {
    if (!prevState) return;
    grid = prevState.grid;
    score = prevState.score;
    won = prevState.won;
    winAck = prevState.winAck;
    over = false;
    prevState = null;
    paint();
  });

  restartBtn.addEventListener("click", newGame);

  board.addEventListener(
    "touchstart",
    (e) => {
      const t = e.touches[0];
      if (!t) return;
      touchStart = { x: t.clientX, y: t.clientY };
    },
    { passive: true }
  );

  board.addEventListener(
    "touchend",
    (e) => {
      if (!touchStart) return;
      const t = e.changedTouches[0];
      const dx = t ? t.clientX - touchStart.x : 0;
      const dy = t ? t.clientY - touchStart.y : 0;
      touchStart = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      if (Math.abs(dx) > Math.abs(dy)) step(dx > 0 ? "right" : "left");
      else step(dy > 0 ? "down" : "up");
    },
    { passive: true }
  );

  const keyDirMap = {
    ArrowLeft: "left",
    ArrowRight: "right",
    ArrowUp: "up",
    ArrowDown: "down",
    a: "left",
    A: "left",
    d: "right",
    D: "right",
    w: "up",
    W: "up",
    s: "down",
    S: "down",
  };

  const onKey = (e) => {
    if (!root.isConnected || root.closest("[hidden]")) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const dir = keyDirMap[e.key];
    if (!dir) return;
    e.preventDefault();
    step(dir);
  };
  window.addEventListener("keydown", onKey);

  const cleanupAndBack = () => {
    window.removeEventListener("keydown", onKey);
    onBack();
  };
  back.addEventListener("click", cleanupAndBack);

  page.append(head, back, topBar, banner, board, hint);
  root.append(page);
  newGame();
}
