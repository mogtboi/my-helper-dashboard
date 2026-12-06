/**
 * Local cash-rate calculator + AA bill splitter. No auto network.
 * Live reference rates fetch only on explicit tap (open.er-api.com/v6/latest/HKD).
 * Cash rates are HKD per 1 unit of foreign currency.
 */

const FX_KEY = "my-helper.fx-rates.v1";
export const FX_CODES = ["JPY", "TWD", "USD", "GBP", "EUR", "KRW", "CNY"];
const FX_LABELS = {
  JPY: "日圓",
  TWD: "新台幣",
  USD: "美元",
  GBP: "英鎊",
  EUR: "歐元",
  KRW: "韓圓",
  CNY: "人民幣",
};

const DEFAULT_FX_RATES = Object.freeze({
  JPY: 0.052,
  TWD: 0.24,
  USD: 7.8,
  GBP: 10.2,
  EUR: 8.5,
  KRW: 0.0056,
  CNY: 1.08,
});

/** Empty is 0. A number or a plus-sum such as 85+15. Anything else is null. */
export function parseAmount(raw) {
  const s = String(raw ?? "").replace(/\s+/g, "");
  if (s === "") return 0;
  if (!/^(?:\d+(?:\.\d+)?)(?:\+(?:\d+(?:\.\d+)?))*$/.test(s)) return null;
  let sum = 0;
  for (const part of s.split("+")) sum += Number(part);
  return Number.isFinite(sum) ? sum : null;
}

/**
 * Foreign amount after the chosen tax mode.
 * jp: 税込 ÷ 1.1, nearest whole unit.
 * dept: that figure, then minus 1.55%, nearest whole unit.
 * off: straight percent off the sticker. none: sticker unchanged.
 */
export function fxAfterForeign(sticker, mode, customPct = 0) {
  const price = Number(sticker);
  if (!Number.isFinite(price)) return null;
  if (mode === "jp") return Math.round(price / 1.1);
  if (mode === "dept") return Math.round(Math.round(price / 1.1) * (1 - 0.0155));
  if (mode === "off") return price * (1 - Number(customPct) / 100);
  return price;
}

/** Card vs cash on the same after-refund foreign amount. rate is HKD per 1 foreign unit. */
export function fxQuote({ sticker, refundPct, rate, cashbackPct, fccPct = 1.95 }) {
  const afterForeign = sticker * (1 - refundPct / 100);
  const cashHkd = afterForeign * rate;
  const cardBefore = afterForeign * rate * (1 + fccPct / 100);
  const rebateHkd = cardBefore * (cashbackPct / 100);
  const cardNetHkd = cardBefore * (1 - cashbackPct / 100);
  return { afterForeign, cashHkd, cardBefore, rebateHkd, cardNetHkd };
}

/** Convert HKD-base API map (foreign per 1 HKD) to HKD per 1 unit of foreign currency. */
export function convertErApiRates(apiRates) {
  const next = {};
  if (!apiRates || typeof apiRates !== "object") return next;
  for (const code of FX_CODES) {
    const perHkd = Number(apiRates[code]);
    if (Number.isFinite(perHkd) && perHkd > 0) {
      next[code] = Number((1 / perHkd).toPrecision(5));
    }
  }
  return next;
}

/** Split bill calculation with optional service charge and HKD conversion. */
export function calcSplitBill({ total, people = 2, servicePct = 0, rateToHkd = 1 }) {
  const sub = Math.max(0, Number(total) || 0);
  const nPeople = Math.max(1, Math.min(30, Math.round(Number(people) || 1)));
  const pct = Math.max(0, Math.min(100, Number(servicePct) || 0));
  const rate = Number(rateToHkd) > 0 ? Number(rateToHkd) : 1;
  const serviceAmt = sub * (pct / 100);
  const grandTotal = sub + serviceAmt;
  const perPerson = grandTotal / nPeople;
  const grandTotalHkd = grandTotal * rate;
  const perPersonHkd = perPerson * rate;
  const perPersonCeil = Math.ceil(perPerson);
  return {
    subtotal: sub,
    serviceAmt,
    grandTotal,
    perPerson,
    grandTotalHkd,
    perPersonHkd,
    perPersonCeil,
  };
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function term(n) {
  if (!Number.isFinite(n)) return "?";
  const s = n.toFixed(4).replace(/\.?0+$/, "");
  return s === "-0" ? "0" : s;
}

function loadRates() {
  const rates = { ...DEFAULT_FX_RATES };
  try {
    const raw = localStorage.getItem(FX_KEY);
    if (!raw) return rates;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return rates;
    for (const code of FX_CODES) {
      const n = Number(parsed[code]);
      if (Number.isFinite(n) && n > 0 && n < 100000) rates[code] = n;
    }
  } catch {
    /* keep defaults */
  }
  return rates;
}

function saveRates(rates) {
  const slim = {};
  for (const code of FX_CODES) slim[code] = rates[code];
  try {
    localStorage.setItem(FX_KEY, JSON.stringify(slim));
  } catch {
    /* private mode */
  }
}

export function createFxPage(root) {
  const state = {
    tab: "fx",
    fxCode: "JPY",
    stickerRaw: "",
    taxMode: "none",
    taxCustom: "10",
    cashback: "4",
    cashbackCustom: "",
    rates: loadRates(),
    rateStatus: "",
    fetchingRates: false,
    splitCurrency: "HKD",
    splitTotalRaw: "",
    splitPeople: 2,
    splitService: "10",
    splitServiceCustom: "10",
  };

  root.replaceChildren();
  const page = el("div", "split-page");
  root.append(page);

  const renderPage = () => {
    page.replaceChildren();
    const modeRow = el("div", "split-tabs fx-mode-tabs");
    for (const [id, label] of [
      ["fx", "💴 外幣／退稅"],
      ["split", "🧾 AA 分帳／加一"],
    ]) {
      const btn = el("button", "split-pill", label);
      btn.type = "button";
      btn.setAttribute("aria-pressed", state.tab === id ? "true" : "false");
      btn.addEventListener("click", () => {
        state.tab = id;
        renderPage();
      });
      modeRow.append(btn);
    }
    page.append(modeRow);
    const body = el("div", "fx-body");
    page.append(body);
    if (state.tab === "split") paintSplit(body);
    else paintFx(body);
  };

  function fieldInput(label, value, placeholder = "") {
    const wrap = el("label", "split-field");
    wrap.append(el("span", "split-label", label));
    const input = document.createElement("input");
    input.className = "split-input";
    input.type = "text";
    input.inputMode = "decimal";
    input.autocomplete = "off";
    input.placeholder = placeholder;
    input.value = value;
    wrap.append(input);
    return { wrap, input };
  }

  function makeKpiCard(label, value, sub = "", tone = "") {
    const card = el("div", `fx-kpi-card${tone ? ` is-${tone}` : ""}`);
    card.append(el("span", "fx-kpi-label", label), el("strong", "fx-kpi-val", value));
    if (sub) card.append(el("span", "fx-kpi-sub", sub));
    return card;
  }

  function paintFx(host) {
    host.replaceChildren();
    host.append(el("p", "split-note", "預設係參考匯率，可手改找換店價或撳制拉最新參考價；匯率只存本機。"));
    const chips = el("div", "split-tabs");
    const rateWrap = el("div", "split-field");
    const rateHead = el("div", "fx-rate-head");
    const rateLabel = el("label", "split-label", "現金匯率（1 外幣 = 幾多港幣）");
    rateLabel.htmlFor = "fx-rate-input";
    const fetchBtn = el("button", "split-pill fx-fetch-btn", state.fetchingRates ? "更新中…" : "↻ 拉最新參考匯率");
    fetchBtn.type = "button";
    fetchBtn.disabled = state.fetchingRates;
    rateHead.append(rateLabel, fetchBtn);
    const rateInput = document.createElement("input");
    rateInput.id = "fx-rate-input";
    rateInput.className = "split-input";
    rateInput.type = "text";
    rateInput.inputMode = "decimal";
    rateInput.autocomplete = "off";
    rateInput.value = String(state.rates[state.fxCode]);
    const rateStatusEl = el("p", "split-note fx-rate-status", state.rateStatus);
    rateWrap.append(rateHead, rateInput, rateStatusEl);

    fetchBtn.addEventListener("click", async () => {
      if (state.fetchingRates) return;
      state.fetchingRates = true;
      fetchBtn.disabled = true;
      fetchBtn.textContent = "更新中…";
      const ac = new AbortController();
      const tid = window.setTimeout(() => ac.abort(), 8000);
      try {
        const res = await fetch("https://open.er-api.com/v6/latest/HKD", { signal: ac.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        const converted = convertErApiRates(json?.rates);
        if (!Object.keys(converted).length) throw new Error("empty");
        state.rates = { ...state.rates, ...converted };
        saveRates(state.rates);
        rateInput.value = String(state.rates[state.fxCode]);
        const stamp = new Date().toLocaleTimeString("zh-HK", { hour: "2-digit", minute: "2-digit" });
        state.rateStatus = `已更新全部參考匯率（${stamp} · 僅供參考）`;
      } catch {
        state.rateStatus = "未能拉取網上匯率，保留現有設定";
      } finally {
        window.clearTimeout(tid);
        state.fetchingRates = false;
        fetchBtn.disabled = false;
        fetchBtn.textContent = "↻ 拉最新參考匯率";
        rateStatusEl.textContent = state.rateStatus;
        paintFxResults();
      }
    });

    const chipButtons = FX_CODES.map((code) => {
      const btn = el("button", "split-pill", `${code} ${FX_LABELS[code]}`);
      btn.type = "button";
      btn.addEventListener("click", () => {
        state.fxCode = code;
        chipButtons.forEach((item, index) => item.setAttribute("aria-pressed", FX_CODES[index] === code ? "true" : "false"));
        rateInput.value = String(state.rates[code]);
        paintFxResults();
      });
      btn.setAttribute("aria-pressed", state.fxCode === code ? "true" : "false");
      return btn;
    });
    chips.append(...chipButtons);
    rateInput.addEventListener("input", () => {
      const n = Number(String(rateInput.value).trim());
      if (Number.isFinite(n) && n > 0 && n < 100000) {
        state.rates[state.fxCode] = n;
        saveRates(state.rates);
      }
      paintFxResults();
    });

    const sticker = fieldInput("外幣標價", state.stickerRaw, "例如 15800 或 8500+4200");
    sticker.input.id = "fx-sticker-input";
    sticker.input.addEventListener("input", () => {
      state.stickerRaw = sticker.input.value;
      paintFxResults();
    });
    const stickerWrap = el("div", "split-field");
    const stickerLabel = el("label", "split-label", "外幣標價");
    stickerLabel.htmlFor = "fx-sticker-input";
    const stickerRow = el("div", "split-input-row");
    const plusBtn = el("button", "split-pill split-plus-btn", "＋ 加多件");
    plusBtn.type = "button";
    plusBtn.addEventListener("click", () => {
      const cur = sticker.input.value.trim();
      if (cur && !cur.endsWith("+") && /\d$/.test(cur)) {
        sticker.input.value = `${cur}+`;
        state.stickerRaw = sticker.input.value;
        paintFxResults();
      }
      sticker.input.focus();
    });
    stickerRow.append(sticker.input, plusBtn);
    stickerWrap.append(stickerLabel, stickerRow);

    const taxRow = el("div", "split-tabs");
    const taxModes = [
      ["none", "不退稅"],
      ["jp", "日本退稅 税込÷1.1"],
      ["dept", "百貨 ÷1.1 再減 1.55%"],
      ["off", "直接折扣"],
    ];
    const taxCustom = fieldInput("直接折扣 %", state.taxCustom, "10");
    const taxButtons = taxModes.map(([id, label]) => {
      const btn = el("button", "split-pill", label);
      btn.type = "button";
      btn.addEventListener("click", () => {
        state.taxMode = id;
        if (id === "off" && String(state.taxCustom).trim() === "") state.taxCustom = "10";
        taxButtons.forEach((item, index) => item.setAttribute("aria-pressed", taxModes[index][0] === id ? "true" : "false"));
        taxCustom.wrap.hidden = id !== "off";
        paintFxResults();
      });
      btn.setAttribute("aria-pressed", state.taxMode === id ? "true" : "false");
      return btn;
    });
    taxRow.append(...taxButtons);
    taxCustom.wrap.hidden = state.taxMode !== "off";
    taxCustom.input.addEventListener("input", () => {
      state.taxCustom = taxCustom.input.value;
      paintFxResults();
    });

    const cbRow = el("div", "split-tabs");
    const cbModes = [
      ["4", "回贈 4%"],
      ["5", "回贈 5%"],
      ["6", "回贈 6%"],
      ["custom", "自訂回贈"],
    ];
    const cbCustom = fieldInput("自訂回贈 %", state.cashbackCustom, "例如 3");
    const cbButtons = cbModes.map(([id, label]) => {
      const btn = el("button", "split-pill", label);
      btn.type = "button";
      btn.addEventListener("click", () => {
        state.cashback = id;
        cbButtons.forEach((item, index) => item.setAttribute("aria-pressed", cbModes[index][0] === id ? "true" : "false"));
        cbCustom.wrap.hidden = id !== "custom";
        paintFxResults();
      });
      btn.setAttribute("aria-pressed", state.cashback === id ? "true" : "false");
      return btn;
    });
    cbRow.append(...cbButtons);
    cbCustom.wrap.hidden = state.cashback !== "custom";
    cbCustom.input.addEventListener("input", () => {
      state.cashbackCustom = cbCustom.input.value;
      paintFxResults();
    });

    const results = el("div", "split-results");
    host.append(chips, rateWrap, stickerWrap, taxRow, taxCustom.wrap, el("p", "split-note", "簽卡會先加 1.95% FCC，再減信用卡回贈。"), cbRow, cbCustom.wrap, results);

    function paintFxResults() {
      results.replaceChildren();
      const stickerN = parseAmount(state.stickerRaw);
      if (String(state.stickerRaw).trim() === "") {
        results.append(el("p", "split-line muted", "輸入外幣標價即自動比較簽卡同現金。"));
        return;
      }
      if (stickerN == null) {
        results.append(el("p", "error", "標價只接受數字或 + 號連加。"));
        return;
      }
      const rate = Number(String(rateInput.value).trim());
      if (!Number.isFinite(rate) || rate <= 0) {
        results.append(el("p", "error", "請輸入正數現金匯率。"));
        return;
      }
      let custom = 10;
      if (state.taxMode === "off") {
        const parsed = parseAmount(state.taxCustom);
        if (parsed == null || parsed < 0 || parsed > 100) {
          results.append(el("p", "error", "折扣百分比請填 0 至 100。"));
          return;
        }
        custom = parsed;
      }
      let cashback = Number(state.cashback);
      if (state.cashback === "custom") {
        const parsed = parseAmount(state.cashbackCustom);
        if (parsed == null || parsed < 0 || parsed > 100) {
          results.append(el("p", "error", "回贈百分比請填 0 至 100。"));
          return;
        }
        cashback = parsed;
      }
      const after = fxAfterForeign(stickerN, state.taxMode, custom);
      const quote = fxQuote({ sticker: after, refundPct: 0, rate, cashbackPct: cashback });
      const cardShown = quote.cardNetHkd.toFixed(2);
      const cashShown = quote.cashHkd.toFixed(2);
      const diff = Number(cashShown) - Number(cardShown);

      const grid = el("div", "fx-kpi-grid");
      grid.append(
        makeKpiCard("簽卡淨額 (HKD)", `$${cardShown}`, `未扣回贈 $${quote.cardBefore.toFixed(2)} · 賺 $${quote.rebateHkd.toFixed(2)}`, diff > 0 ? "win" : ""),
        makeKpiCard("現金 (HKD)", `$${cashShown}`, `${term(after)} ${state.fxCode}`, diff < 0 ? "win" : "")
      );
      const verdict = el("div", "fx-verdict-banner");
      if (diff > 0) verdict.textContent = `💳 簽卡抵啲，平 $${diff.toFixed(2)}`;
      else if (diff < 0) verdict.textContent = `💵 用現金抵啲，平 $${Math.abs(diff).toFixed(2)}`;
      else verdict.textContent = "⚖ 簽卡同現金價錢一樣";
      results.append(verdict, grid);
    }

    paintFxResults();
  }

  function paintSplit(host) {
    host.replaceChildren();
    host.append(el("p", "split-note", "食飯夾錢、加一服務費、支援 + 號逐碟相加；用外幣會同步折算港紙。"));

    const curRow = el("div", "split-tabs");
    const currencies = ["HKD", ...FX_CODES];
    const curButtons = currencies.map((code) => {
      const label = code === "HKD" ? "HKD 港幣" : `${code}`;
      const btn = el("button", "split-pill", label);
      btn.type = "button";
      btn.setAttribute("aria-pressed", state.splitCurrency === code ? "true" : "false");
      btn.addEventListener("click", () => {
        state.splitCurrency = code;
        curButtons.forEach((b, i) => b.setAttribute("aria-pressed", currencies[i] === code ? "true" : "false"));
        paintSplitResults();
      });
      return btn;
    });
    curRow.append(...curButtons);

    const billWrap = el("div", "split-field");
    const billLabel = el("label", "split-label", "帳單總額");
    billLabel.htmlFor = "split-total-input";
    const billRow = el("div", "split-input-row");
    const billInput = document.createElement("input");
    billInput.id = "split-total-input";
    billInput.className = "split-input";
    billInput.type = "text";
    billInput.inputMode = "decimal";
    billInput.autocomplete = "off";
    billInput.placeholder = "例如 480 或 240+180";
    billInput.value = state.splitTotalRaw;
    const addBtn = el("button", "split-pill split-plus-btn", "＋ 加多項");
    addBtn.type = "button";
    addBtn.addEventListener("click", () => {
      const cur = billInput.value.trim();
      if (cur && !cur.endsWith("+") && /\d$/.test(cur)) {
        billInput.value = `${cur}+`;
        state.splitTotalRaw = billInput.value;
        paintSplitResults();
      }
      billInput.focus();
    });
    billInput.addEventListener("input", () => {
      state.splitTotalRaw = billInput.value;
      paintSplitResults();
    });
    billRow.append(billInput, addBtn);
    billWrap.append(billLabel, billRow);

    const svcRow = el("div", "split-tabs");
    const svcModes = [
      ["0", "免服務費 0%"],
      ["10", "加一 +10%"],
      ["custom", "自訂服務費 %"],
    ];
    const svcCustom = fieldInput("自訂服務費 %", state.splitServiceCustom, "例如 15");
    const svcButtons = svcModes.map(([id, label]) => {
      const btn = el("button", "split-pill", label);
      btn.type = "button";
      btn.setAttribute("aria-pressed", state.splitService === id ? "true" : "false");
      btn.addEventListener("click", () => {
        state.splitService = id;
        svcButtons.forEach((b, i) => b.setAttribute("aria-pressed", svcModes[i][0] === id ? "true" : "false"));
        svcCustom.wrap.hidden = id !== "custom";
        paintSplitResults();
      });
      return btn;
    });
    svcRow.append(...svcButtons);
    svcCustom.wrap.hidden = state.splitService !== "custom";
    svcCustom.input.addEventListener("input", () => {
      state.splitServiceCustom = svcCustom.input.value;
      paintSplitResults();
    });

    const peopleWrap = el("div", "split-field");
    peopleWrap.append(el("span", "split-label", "人數"));
    const stepper = el("div", "fx-stepper");
    const minus = el("button", "split-pill fx-step-btn", "－");
    minus.type = "button";
    minus.setAttribute("aria-label", "減少人數");
    const countEl = el("span", "fx-step-val", `${state.splitPeople} 人`);
    const plus = el("button", "split-pill fx-step-btn", "＋");
    plus.type = "button";
    plus.setAttribute("aria-label", "增加人數");
    minus.addEventListener("click", () => {
      if (state.splitPeople > 1) {
        state.splitPeople -= 1;
        countEl.textContent = `${state.splitPeople} 人`;
        paintSplitResults();
      }
    });
    plus.addEventListener("click", () => {
      if (state.splitPeople < 30) {
        state.splitPeople += 1;
        countEl.textContent = `${state.splitPeople} 人`;
        paintSplitResults();
      }
    });
    stepper.append(minus, countEl, plus);
    peopleWrap.append(stepper);

    const results = el("div", "split-results");
    host.append(curRow, billWrap, svcRow, svcCustom.wrap, peopleWrap, results);

    function paintSplitResults() {
      results.replaceChildren();
      const total = parseAmount(state.splitTotalRaw);
      if (String(state.splitTotalRaw).trim() === "") {
        results.append(el("p", "split-line muted", "輸入銀碼就會自動計出每人應付金額。"));
        return;
      }
      if (total == null) {
        results.append(el("p", "error", "帳單總額只接受數字或 + 號連加。"));
        return;
      }
      let servicePct = Number(state.splitService);
      if (state.splitService === "custom") {
        const parsed = parseAmount(state.splitServiceCustom);
        if (parsed == null || parsed < 0 || parsed > 100) {
          results.append(el("p", "error", "服務費請填 0 至 100。"));
          return;
        }
        servicePct = parsed;
      }
      const isHkd = state.splitCurrency === "HKD";
      const rateToHkd = isHkd ? 1 : state.rates[state.splitCurrency] || 1;
      const split = calcSplitBill({
        total,
        people: state.splitPeople,
        servicePct,
        rateToHkd,
      });

      const cur = state.splitCurrency;
      const grid = el("div", "fx-kpi-grid");
      grid.append(
        makeKpiCard(
          `每人應付 (${cur})`,
          `${cur === "HKD" ? "$" : ""}${split.perPerson.toFixed(isHkd ? 1 : 2)}`,
          isHkd ? `齊頭夾約 $${split.perPersonCeil}` : `折合港幣約 $${split.perPersonHkd.toFixed(1)}`,
          "win"
        ),
        makeKpiCard(
          `總數連服務費 (${cur})`,
          `${cur === "HKD" ? "$" : ""}${split.grandTotal.toFixed(isHkd ? 1 : 2)}`,
          `小計 ${split.subtotal.toFixed(1)} + 服務費 ${split.serviceAmt.toFixed(1)} (${servicePct}%)`
        )
      );
      results.append(grid);
    }

    paintSplitResults();
  }

  renderPage();

  return {
    start() {
      state.rates = loadRates();
      renderPage();
    },
  };
}
