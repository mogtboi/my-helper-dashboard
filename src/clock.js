const WEEKDAYS_TC = ["日", "一", "二", "三", "四", "五", "六"];

export function startClock({ timeEl, dateEl, locale, timeZone }) {
  const timeFmt = new Intl.DateTimeFormat(locale, {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const datePartsFmt = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    month: "numeric",
    day: "numeric",
    weekday: "short",
  });
  const wdMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

  const tick = () => {
    const now = new Date();
    timeEl.textContent = timeFmt.format(now);
    const parts = Object.fromEntries(datePartsFmt.formatToParts(now).map((p) => [p.type, p.value]));
    const wd = WEEKDAYS_TC[wdMap[parts.weekday] ?? now.getDay()] || "";
    dateEl.textContent = `${parts.month}/${parts.day} (${wd})`;
  };

  tick();
  const id = setInterval(tick, 10000);
  return () => clearInterval(id);
}
