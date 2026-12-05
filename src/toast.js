let hideTimer = 0;

function ensureToastRoot() {
  let root = document.querySelector("#toast-root");
  if (!root) {
    root = document.createElement("div");
    root.id = "toast-root";
    root.className = "toast-root";
    root.setAttribute("role", "status");
    root.setAttribute("aria-live", "polite");
    document.body.append(root);
  }
  return root;
}

export function hideToast() {
  if (typeof document === "undefined") return;
  window.clearTimeout(hideTimer);
  hideTimer = 0;
  const root = document.querySelector("#toast-root");
  if (root) root.replaceChildren();
}

export function showToast(
  message,
  { actionLabel = "復原", onAction = null, durationMs = 5000 } = {}
) {
  if (typeof document === "undefined") return;
  const root = ensureToastRoot();
  window.clearTimeout(hideTimer);
  root.replaceChildren();

  const bar = document.createElement("div");
  bar.className = "toast-bar";

  const text = document.createElement("span");
  text.className = "toast-msg";
  text.textContent = String(message || "");
  bar.append(text);

  if (typeof onAction === "function") {
    const actionBtn = document.createElement("button");
    actionBtn.type = "button";
    actionBtn.className = "toast-btn";
    actionBtn.textContent = actionLabel;
    actionBtn.addEventListener("click", () => {
      hideToast();
      onAction();
    });
    bar.append(actionBtn);
  }

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "toast-close";
  closeBtn.setAttribute("aria-label", "關閉提示");
  closeBtn.textContent = "✕";
  closeBtn.addEventListener("click", hideToast);
  bar.append(closeBtn);

  root.append(bar);
  if (durationMs > 0) {
    hideTimer = window.setTimeout(hideToast, durationMs);
  }
}
