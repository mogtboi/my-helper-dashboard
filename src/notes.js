/** Device-local Quick Notes & checklist panel. Never synced. */
import { escapeHtml } from "./escapeHtml.js";
import { showToast } from "./toast.js";

export const NOTES_KEY = "my-helper.notes.v1";
export const MAX_NOTES = 50;

function sanitizeList(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const it of raw) {
    if (!it || typeof it !== "object") continue;
    const text = String(it.text ?? "").trim().slice(0, 120);
    if (!text) continue;
    const id = String(it.id || `${out.length}-${text.slice(0, 8)}`);
    out.push({ id, text, done: Boolean(it.done) });
    if (out.length >= MAX_NOTES) break;
  }
  return out;
}

export function loadNotes() {
  try {
    const raw = localStorage.getItem(NOTES_KEY);
    if (!raw) return [];
    return sanitizeList(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveNotes(items) {
  const clean = sanitizeList(items);
  try {
    localStorage.setItem(NOTES_KEY, JSON.stringify(clean));
  } catch {
    /* private mode / quota */
  }
  return clean;
}

export function addNote(items, rawText) {
  const text = String(rawText ?? "").trim().slice(0, 120);
  if (!text) return sanitizeList(items);
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return saveNotes([{ id, text, done: false }, ...(items || [])]);
}

export function toggleNote(items, id) {
  const target = String(id ?? "");
  return saveNotes(
    (items || []).map((it) => (it.id === target ? { ...it, done: !it.done } : it))
  );
}

export function deleteNote(items, id) {
  const target = String(id ?? "");
  return saveNotes((items || []).filter((it) => it.id !== target));
}

export function clearDoneNotes(items) {
  return saveNotes((items || []).filter((it) => !it.done));
}

export function createNotes(root, { onStatus } = {}) {
  let items = loadNotes();

  const render = () => {
    const remaining = items.filter((it) => !it.done).length;
    const doneCount = items.length - remaining;
    const listHtml = items.length
      ? items
          .map(
            (it) => `
          <li class="notes-item${it.done ? " is-done" : ""}">
            <button type="button" class="notes-check" data-note-toggle="${escapeHtml(it.id)}" aria-pressed="${it.done ? "true" : "false"}" aria-label="${it.done ? "標記未完成" : "標記已完成"}">${it.done ? "✓" : ""}</button>
            <span class="notes-text" data-note-toggle="${escapeHtml(it.id)}">${escapeHtml(it.text)}</span>
            <button type="button" class="notes-del" data-note-del="${escapeHtml(it.id)}" aria-label="刪除 ${escapeHtml(it.text)}">✕</button>
          </li>`
          )
          .join("")
      : `<li class="muted notes-empty">暫時冇筆記。記低出門要帶嘅嘢或待辦。</li>`;

    root.innerHTML = `
      <form class="notes-form" data-notes-form>
        <input type="text" class="notes-input" data-notes-input maxlength="120" autocomplete="off" placeholder="記低要帶嘅嘢／待辦，按 Enter 加入…" aria-label="新增快速筆記" />
        <button type="submit" class="notes-add-btn" aria-label="加入">＋</button>
      </form>
      <ul class="notes-list">${listHtml}</ul>
      <div class="notes-foot">
        <span class="muted">剩 ${remaining} 項</span>
        ${doneCount > 0 ? `<button type="button" class="ghost-btn notes-clear-btn" data-notes-clear-done>清除已完成 (${doneCount})</button>` : ""}
      </div>
    `;
  };

  root.addEventListener("submit", (e) => {
    const form = e.target.closest("[data-notes-form]");
    if (!form) return;
    e.preventDefault();
    const input = form.querySelector("[data-notes-input]");
    const text = String(input?.value || "").trim();
    if (!text) return;
    items = addNote(items, text);
    render();
    onStatus?.("已加入筆記（本機）");
    root.querySelector("[data-notes-input]")?.focus();
  });

  root.addEventListener("click", (e) => {
    const toggleEl = e.target.closest("[data-note-toggle]");
    if (toggleEl) {
      items = toggleNote(items, toggleEl.dataset.noteToggle);
      render();
      return;
    }

    const delBtn = e.target.closest("[data-note-del]");
    if (delBtn) {
      const snapshot = items.slice();
      items = deleteNote(items, delBtn.dataset.noteDel);
      render();
      onStatus?.("已刪除筆記");
      showToast("已刪除筆記", {
        onAction: () => {
          items = saveNotes(snapshot);
          render();
          onStatus?.("已復原筆記");
        },
      });
      return;
    }

    if (e.target.closest("[data-notes-clear-done]")) {
      const snapshot = items.slice();
      items = clearDoneNotes(items);
      render();
      onStatus?.("已清除已完成項目");
      showToast("已清除已完成項目", {
        onAction: () => {
          items = saveNotes(snapshot);
          render();
          onStatus?.("已復原筆記");
        },
      });
    }
  });

  return {
    start() {
      items = loadNotes();
      render();
    },
    reload() {
      items = loadNotes();
      render();
    },
  };
}
