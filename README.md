# my-helper-dashboard

A privacy-first, mobile-friendly Hong Kong personal dashboard PWA built with vanilla ES modules and Vite.

**Live site:** https://mogtboi.github.io/my-helper-dashboard/

## Features

- **Bus-First Hong Kong Live Transit & Commute**
  - Unified **"我的巴士"** Home card merging pinned **KMB**, **Citybus**, and **Green Minibus (GMB)** routes with real-time ETAs, plus **MTR** next-train times, real-time **Parking** vacancy, and **Transport Department** special traffic notices.
  - Dedicated **Transit Hub** (`#transit`) for searching/pinning routes and stops, with **Commute Scene** (`全部 / 返工 / 放工`) switching on the home screen.
- **Weather & Daily Utilities**
  - Compact single-row **Clock + Weather** strip at the top of Home, plus full **Hong Kong Observatory (HKO)** district weather, warnings, UV index, AQHI, and sunrise/sunset.
  - Optional **Public Holiday** countdown (`public/data/hk-holidays.json`) and **Quick Notes** (disabled by default with zero background network calls).
  - Drag-to-reorder and collapsible home panels, responsive desktop 2-column grid, dark/light themes, adjustable font size, and accent colors.
- **HK Transit & Weather Map (`#map`)**
  - Lazy-loaded full-screen **MapLibre GL** map powered solely by **Hong Kong Lands Department** official raster basemap (`🗺️ 街道圖`) and aerial imagery (`🛰️ 航拍`) with Traditional Chinese labels.
  - Interactive overlays for MTR/KMB/Citybus routes & live ETAs, HKO regional temperatures, **Hospital Authority AED** wait times, and **Transport Department live traffic snapshots**.
- **Personal Tools**
  - **FX / Tax-Refund & AA Bill Splitter (`#fx`)**: Cash vs. card comparison, Japan tax-free / discount math, and AA bill splitting with optional on-demand rate refresh (`open.er-api.com`).
- **Offline Arcade (`#arcade`)**
  - Lazy-loaded offline mini-games with opt-in Web Audio SFX (muted by default): **JP 日文特訓 (Lv.1–9)** (kana primer, listening, particles, N5–N3 drills, wrong-answer review) and **2048**.

## Privacy, Security & PWA Architecture

- **Local-First & Zero Tracking**: All preferences, pinned stops/routes, notes, custom FX rates, and Arcade stats are stored exclusively in browser `localStorage`—no telemetry, no analytics, no cloud accounts, no preset fake routes, and no hardcoded secrets. Settings can be exported/imported as JSON via the `BACKUP_KEYS` whitelist in `src/backup.js`.
- **Strict Dual CSP**: Content Security Policy is maintained in sync across both `index.html` (meta fallback for GitHub Pages) and `public/_headers` (HTTP response headers for hosts like Cloudflare Pages), enforcing `script-src 'self'` (no `unsafe-eval`) and `Permissions-Policy: geolocation=(self), microphone=(), camera=()`. External/user strings rendered into HTML are sanitized with `escapeHtml()`.
- **Service Worker (`public/sw.js`)**:
  - **Cache-First** for content-hashed Vite `/assets/*` bundles and precached static shell assets for fast repeat loads and offline support.
  - **Network-First** with cache fallback for navigations and `public/data/hk-holidays.json`.
  - **Zero API Caching**: All live endpoints (HKO, KMB, Citybus, GMB, MTR, parking, traffic notices, AED, traffic cameras, LandsD map tiles, FX rates) bypass the Service Worker cache.
- **On-Demand Lazy Loading & Zero Background Fetch**: Heavy dependencies (`maplibre-gl`) and standalone views (`#map`, `#arcade`) are dynamically imported only when opened; disabled Home modules never fire background API requests.

## Development & Verification

Requires **Node.js 22+**.

```bash
npm install
npm run dev      # Local dev server (http://localhost:5173)
npm test         # Run Node native unit tests (node --test tests/*.test.js)
npm run build    # Production build into dist/
npm run preview  # Preview production build (http://localhost:4173)
```

### Deployment & CI Gate

Pushes to `main` trigger `.github/workflows/deploy-pages.yml`, which builds with `VITE_BASE_PATH=/my-helper-dashboard/` and enforces:

```bash
npm ci && npm test && npm run build
```

Deployment to GitHub Pages only proceeds after all unit tests and the Vite production build succeed.

## Project Structure

- `index.html` / `vite.config.js` — PWA entry, Meta CSP, and Vite config (`VITE_BASE_PATH`).
- `src/main.js` — App shell, view routing (`home`, `map`, `transit`, `traffic`, `fx`, `arcade`), and lazy-load mounts.
- `src/drawer.js`, `appSettings.js`, `panelOrder.js`, `prefsStore.js`, `backup.js` — Navigation drawer, settings, layout preferences, and local JSON backup/restore.
- `src/homeBus.js`, `bus.js`, `kmbApi.js`, `citybus.js`, `gmb.js`, `mtr.js`, `mtrApi.js`, `mtrLines.js`, `parking.js`, `traffic.js`, `transitHub.js`, `commuteStore.js` — Unified Home bus list, Hong Kong transit panels, APIs, and commute scenes.
- `src/hkMap.js`, `hkMapApi.js`, `hkMapData.js` — Full-screen MapLibre GL Hong Kong LandsD transit & weather map.
- `src/weather.js`, `holiday.js`, `clock.js`, `notes.js`, `fxPage.js` — Weather, life info, and utility tools.
- `src/arcade.js`, `jpQuiz.js`, `game2048.js`, `audioEngine.js` — Offline Arcade hub and games.
- `public/sw.js`, `public/_headers`, `public/data/hk-holidays.json` — Service Worker, HTTP security headers, and holiday data.
- `tests/core.test.js` — Unit tests for pure data/store/calculation modules.
- `workers/proxy.js` — Optional Cloudflare Worker CORS proxy.
