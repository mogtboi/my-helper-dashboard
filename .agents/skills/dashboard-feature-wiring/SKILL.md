---
name: dashboard-feature-wiring
description: Use when adding, modifying, or removing a home panel, standalone view/tab, localStorage key, or external Hong Kong Open API integration in my-helper-dashboard (touches main.js, drawer.js, prefsStore.js, backup.js, CSP headers, sw.js, and tests/core.test.js).
---

# Dashboard Feature & Open API Wiring

Use this checklist whenever adding or modifying a home panel, standalone page view, persistent store, or external API endpoint in `my-helper-dashboard`.

## 1. Separate Pure Logic from DOM
- Place parsing, filtering, calculations, and `localStorage` CRUD in Node-safe modules without `window`/`document` assumptions (follow `src/hkMapData.js`, `src/notes.js`, `src/commuteStore.js`, `src/tcoCalc.js`).
- Keep heavy dependencies (`maplibre-gl`, `hls.js`, `chart.js`) behind dynamic `import()` so `dist/assets/index-*.js` stays lean (~60 kB gzip).
- For `maplibre-gl` v6+ in Vite, always register the worker explicitly via `import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"` and `setWorkerUrl(workerUrl)`.

## 2. View / Home Panel Wiring Checklist
- **New Home Panel**:
  1. `src/prefsStore.js`: add entry to `MODULE_CATALOG`, `DEFAULT_ENABLED`, and (if configurable) `SETTINGS_CATEGORIES`.
  2. `src/panelOrder.js`: insert panel ID into `DEFAULT_PANEL_ORDER`.
  3. `src/drawer.js`: add category blurb (`CAT_BLURBS`) and settings view if applicable.
  4. `src/main.js`: render via `panelShell()`, instantiate module, add to `refreshEnabledHome()` and `onBackupRestored`.
- **New Standalone View** (e.g. `#map`, `#fx`, `#arcade`):
  1. `src/main.js`: add `<div id="view-<id>" class="app-view" hidden>`, register in `VIEW_SUB` (drives `VALID_VIEWS`), `showView()`, `activateView()`, and `SHORTCUT_META` if eligible for the 4th mobile bottom tab.
  2. `src/prefsStore.js`: add to `SHORTCUT_OPTIONS` if selectable as the 4th bottom shortcut.
  3. `src/drawer.js`: add to `DRAWER_GROUPS`, accept `onNavigate<View>`, handle click in `rootNav`.
  4. **Touch Swipe Guard**: if the view has interactive pan/drag/swipe surfaces (maps, game boards, sliders), add its selector to `isControlTarget` in `src/drawer.js` so gestures never accidentally open the side drawer.

## 3. Persistence & Backup Sync
- Namespace all `localStorage` keys as `my-helper.<feature>.v1`.
- Add user data/preference keys (NOT ephemeral API caches) to `BACKUP_KEYS` in `src/backup.js`.
- Reload the new state inside `onBackupRestored` in `src/main.js`.
- Recover gracefully (`try/catch`) from corrupt JSON or storage quota errors.

## 4. External Open API Checklist (Dual CSP + SW + Rate Limits)
1. **Dual CSP**: add new origins to BOTH `index.html` (`<meta http-equiv="Content-Security-Policy">`) AND `public/_headers` (`connect-src` for JSON/XML/CSV, `img-src` for images/tiles, `media-src` for streams). Never add `unsafe-eval`.
2. **Service Worker (`public/sw.js`)**:
   - Add live API / tile hostnames to the bypass `if (...) return;` block so live data is never cached by SW.
   - Bump `const CACHE = "my-helper-shell-vXX";` whenever shell files, CSP, or SW logic change.
3. **API Reliability**:
   - Apply request timeouts (`AbortController`) and concurrency caps (max `4` concurrent requests for slow endpoints like Citybus stop/ETA APIs).
   - Cache slow static catalogs (route lists 12h, stop metadata/camera directories 24h) in `localStorage` with TTL timestamps.
   - Escape all API strings rendered via `innerHTML` with `escapeHtml()`.

## 5. Verification
- Add unit tests in `tests/core.test.js` covering pure logic, corrupt JSON recovery, XSS escaping, and `BACKUP_KEYS` inclusion.
- Run `npm test && npm run build` and verify the main bundle size did not regress.
