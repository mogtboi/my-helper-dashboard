---
name: mobile-ui-pwa-qa
description: Use when styling UI components, fixing mobile dark/light theme contrast (especially Samsung Internet OLED force-dark or hidden-element layout bugs), tuning touch ergonomics, or preparing a PWA release commit to GitHub Pages in my-helper-dashboard.
---

# Mobile UI, Dark/Light Contrast & PWA Release QA

Use this skill when editing `src/style.css`, fixing mobile visual/layout defects, or preparing a commit for GitHub Pages deployment.

## 1. Samsung Internet & OLED Dark-Mode Contrast Rules
Samsung Internet's optional "Dark mode for websites" aggressively crushes dark `<div>` fills below ~25% lightness toward `#000000` while brightening `<button>` elements and preserving explicit borders.
- Never rely on faint `rgba(255, 255, 255, 0.03–0.05)` fills without visible borders on interactive cards, game tiles, sheets, or controls.
- Use clear surface contrast (`#1a2329`–`#1f2a32`) paired with crisp borders (`1.5px`–`2px solid rgba(180, 210, 200, 0.26–0.36)`) for dark mode panels, inputs, pills, and board cells.
- For visual grids/games (e.g. 2048 tiles, map pins, badges), pair distinct saturated fills with high-contrast 2px borders so states remain unmistakable even under browser force-darkening.
- Always add matching `:root[data-theme="light"]` overrides in `src/style.css` and verify readable foreground/background contrast in both themes.

## 2. `[hidden]` Attribute & Layout Traps
- Any selector that sets `display: flex`, `display: grid`, or `display: inline-flex` will override the browser's default `[hidden] { display: none; }` rule and leave empty ghost boxes on screen.
- Whenever a flex/grid container is toggled with `.hidden = true`, explicitly define `.selector[hidden] { display: none !important; }` in `src/style.css`.

## 3. Mobile Touch & Viewport Hygiene
- Maintain >=36–44px touch targets for interactive pills, handles, and icon buttons.
- Account for mobile bottom tab bar (`62px + env(safe-area-inset-bottom, 0px)`) and topbar (`58px`) in full-viewport views (`100dvh`).
- Ensure any horizontal/2D swipe area (game boards, maps, sheets) is listed in `isControlTarget` in `src/drawer.js`.
- Check that no new UI leaks romaji/Latin characters into `src/jpQuiz.js` Lv.4–9 choice buttons.

## 4. PWA Cache & GitHub Pages Release Checklist
1. Check `public/sw.js`:
   - Confirm content-hashed `/assets/*` bundles stay Cache-First and HTML/holiday JSON stay Network-First.
   - Bump `const CACHE = "my-helper-shell-vXX";` so returning PWA users pick up the new CSS/JS shell cleanly.
2. Run full verification:
   ```bash
   npm test && npm run build
   ```
3. Inspect Vite build output:
   - Confirm `dist/assets/index-*.js` remains lean (heavy libs like `maplibre-gl`, `hls.js`, `tco`, `arcade` stay in separate lazy chunks).
   - Confirm zero test failures (`fail 0`) since `.github/workflows/deploy-pages.yml` enforces `npm test` before deploy.
4. Check `git status --short` to ensure `dist/`, temporary files, or secrets are not committed.
5. After pushing to `main`, remind the user that GitHub Pages deploys in ~1 minute and to refresh/reopen the PWA for the new `my-helper-shell-vXX` cache.
