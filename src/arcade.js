/**
 * Arcade hub. Loaded on the first visit via dynamic import from main.js.
 * Does not autoplay BGM. playBgm is returned for a later 3v3 phase only.
 */
import { isMuted, playBgm, playSfx, setMuted, stopBgm } from "./audioEngine.js";
import { mountJpQuiz, getJpSummary } from "./jpQuiz.js";
import { mountGame2048, load2048Best } from "./game2048.js";

const SOON_GAMES = [
  { id: "duel", title: "3v3", kicker: "對線卡牌", blurb: "對線直擊與戰術換位" },
  { id: "pet", title: "口袋像素夥伴", kicker: "點陣育成", blurb: "口袋裡的像素夥伴" },
];

function bindMute(btn) {
  const paint = () => {
    const muted = isMuted();
    btn.setAttribute("aria-pressed", muted ? "false" : "true");
    btn.classList.toggle("is-on", !muted);
    btn.textContent = muted ? "音效關" : "音效開";
    btn.setAttribute("aria-label", muted ? "音效，而家靜音" : "音效，而家開咗");
  };
  paint();
  btn.addEventListener("click", () => {
    setMuted(!isMuted());
    paint();
  });
}

export function createArcade(root) {
  let started = false;
  let pulseTimer = 0;

  const showHub = () => {
    stopBgm();
    root.replaceChildren();
    const page = document.createElement("div");
    page.className = "arcade-page";

    const head = document.createElement("div");
    head.className = "arcade-head";
    const title = document.createElement("h2");
    title.id = "arcade-title";
    title.textContent = "Arcade";
    const sfx = document.createElement("button");
    sfx.type = "button";
    sfx.className = "arcade-sfx";
    bindMute(sfx);
    head.append(title, sfx);

    const status = document.createElement("p");
    status.className = "arcade-status";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");

    const liveGrid = document.createElement("div");
    liveGrid.className = "arcade-live-grid";

    const summary = getJpSummary();
    const jpCard = document.createElement("button");
    jpCard.type = "button";
    jpCard.className = "arcade-card arcade-hero";
    jpCard.dataset.game = "jp";

    const jpTop = document.createElement("span");
    jpTop.className = "arcade-card-top";
    const jpBadge = document.createElement("span");
    jpBadge.className = "arcade-soon is-live";
    jpBadge.textContent = "開放中 · Lv.1–9";
    const jpKicker = document.createElement("span");
    jpKicker.className = "arcade-kicker";
    jpKicker.textContent = "假名・聽力・助詞・N5–N3";
    jpTop.append(jpBadge, jpKicker);

    const jpTitle = document.createElement("span");
    jpTitle.className = "arcade-card-title arcade-hero-title";
    jpTitle.textContent = "JP 日文特訓";
    const jpBlurb = document.createElement("span");
    jpBlurb.className = "arcade-card-blurb";
    jpBlurb.textContent = `今日 ${summary.todayCount} 題 · 連續 ${summary.streakDays} 日 · 錯題 ${summary.wrongCount} 項`;
    const jpCta = document.createElement("span");
    jpCta.className = "arcade-hero-cta";
    jpCta.textContent = "開始特訓 →";
    jpCard.append(jpTop, jpTitle, jpBlurb, jpCta);
    jpCard.addEventListener("click", () => {
      if (!isMuted()) playSfx("tap");
      mountJpQuiz(root, { onBack: showHub, bindMute });
    });

    const best2048 = load2048Best();
    const gCard = document.createElement("button");
    gCard.type = "button";
    gCard.className = "arcade-card arcade-hero";
    gCard.dataset.game = "2048";

    const gTop = document.createElement("span");
    gTop.className = "arcade-card-top";
    const gBadge = document.createElement("span");
    gBadge.className = "arcade-soon is-live";
    gBadge.textContent = "開放中 · 單手滑動";
    const gKicker = document.createElement("span");
    gKicker.className = "arcade-kicker";
    gKicker.textContent = "經典益智・復原一步";
    gTop.append(gBadge, gKicker);

    const gTitle = document.createElement("span");
    gTitle.className = "arcade-card-title arcade-hero-title";
    gTitle.textContent = "2048";
    const gBlurb = document.createElement("span");
    gBlurb.className = "arcade-card-blurb";
    gBlurb.textContent = best2048 > 0 ? `最高分 ${best2048}（只存呢部機）` : "離線單手滑動合併方塊";
    const gCta = document.createElement("span");
    gCta.className = "arcade-hero-cta";
    gCta.textContent = "開始玩 →";
    gCard.append(gTop, gTitle, gBlurb, gCta);
    gCard.addEventListener("click", () => {
      if (!isMuted()) playSfx("tap");
      mountGame2048(root, { onBack: showHub, bindMute });
    });

    liveGrid.append(jpCard, gCard);

    const soonHeading = document.createElement("h3");
    soonHeading.className = "arcade-section-h";
    soonHeading.textContent = "即將推出";

    const grid = document.createElement("div");
    grid.className = "arcade-grid";
    grid.setAttribute("role", "list");

    for (const game of SOON_GAMES) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "arcade-card is-soon";
      card.dataset.game = game.id;
      card.style.setProperty("--arcade-card-bg", "none");
      card.setAttribute("role", "listitem");

      const badge = document.createElement("span");
      badge.className = "arcade-soon";
      badge.textContent = "Soon";

      const kicker = document.createElement("span");
      kicker.className = "arcade-kicker";
      kicker.textContent = game.kicker;

      const top = document.createElement("span");
      top.className = "arcade-card-top";
      top.append(badge, kicker);

      const name = document.createElement("span");
      name.className = "arcade-card-title";
      name.textContent = game.title;

      const blurb = document.createElement("span");
      blurb.className = "arcade-card-blurb";
      blurb.textContent = game.blurb;

      card.append(top, name, blurb);
      card.addEventListener("click", () => {
        if (!isMuted()) playSfx("tap");
        grid.querySelectorAll(".arcade-card").forEach((el) => el.classList.remove("is-pulsing"));
        card.classList.add("is-pulsing");
        status.textContent = `${game.title} 即將推出`;
        window.clearTimeout(pulseTimer);
        pulseTimer = window.setTimeout(() => card.classList.remove("is-pulsing"), 900);
      });
      grid.append(card);
    }

    const foot = document.createElement("p");
    foot.className = "arcade-foot";
    foot.textContent = "進度／分數／錯題只存本機，唔會上雲。";

    page.append(head, status, liveGrid, soonHeading, grid, foot);
    root.append(page);
  };

  return {
    start() {
      if (started) return;
      started = true;
      showHub();
    },
    playBgm,
  };
}
