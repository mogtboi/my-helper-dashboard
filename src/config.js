/**
 * Plain config — no secrets.
 * Bus / weather / MTR selections live in localStorage on this device only.
 */
export const config = {
  locale: "zh-HK",
  timeZone: "Asia/Hong_Kong",

  weather: {
    /** HKO Open Data — CORS * */
    url: "https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=rhrread&lang=tc",
    refreshMs: 20 * 60 * 1000,
    iconBase: "https://www.hko.gov.hk/images/HKOWxIconOutline/pic",
  },
};
