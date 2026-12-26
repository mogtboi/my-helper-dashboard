# AGENTS.md — my-helper-dashboard

## 1. 目錄地圖
- `index.html` / `vite.config.js`：PWA 入口、Meta CSP、Vite 建置（GitHub Pages `VITE_BASE_PATH`）。
- `src/main.js`：App 外殼、條件式啟動（停用模組 0 請求）、視圖路由（`home` / `map` / `transit` / `traffic` / `fx` / `arcade`）。
- `src/homeBus.js` / `src/bus.js`, `kmbApi.js`, `citybus.js`, `gmb.js`, `mtr.js`, `mtrApi.js`, `mtrLines.js`, `parking.js`, `traffic.js`, `transitHub.js`：首頁統一「我的巴士」（九巴＋城巴＋小巴）與香港交通實時面板。
- `src/hkMap.js`, `hkMapApi.js`, `hkMapData.js`：按需載入的 MapLibre GL 全螢幕香港交通天氣地圖（100% 地政總署街道／航拍底圖、急症室、沿途快拍）。
- `src/drawer.js` / `src/appSettings.js` / `src/panelOrder.js` / `src/prefsStore.js`：側欄選單、設定、巴士優先面板排序與外觀偏好。
- `src/backup.js` / `src/commuteStore.js` / `src/*Store.js`：本機 `localStorage` 存取與備份白名單（`BACKUP_KEYS`）。
- `src/weather.js`, `holiday.js`, `clock.js`, `notes.js`, `fxPage.js`：天氣、假期、時鐘、快速筆記與外幣／AA 計數。
- `src/arcade.js`, `jpQuiz.js`, `game2048.js`, `audioEngine.js`：離線 Arcade 小遊戲與日文特訓（Lv.1–9）。
- `src/style.css` / `src/escapeHtml.js` / `src/toast.js`：全站深淺色樣式、全局 `[hidden]` 防護、XSS 跳脫與通知工具。
- `public/sw.js` / `public/_headers` / `public/data/hk-holidays.json`：Service Worker（`/assets/*` Cache-First、API 零快取）、HTTP 安全標頭與假期資料。
- `workers/proxy.js`：可選 Cloudflare Worker 代理；`tests/core.test.js`：Node 原生單元測試；`.github/workflows/deploy-pages.yml`：CI 測試與 Pages 部署。

## 2. 驗證與測試指令
- 單元測試：`npm test`（`node --test tests/*.test.js`，CI 部署前強制通過）。
- 生產建置：`npm run build`（`vite build`，確認無錯誤且 `index-*.js` 未被重型依賴撐大）。
- 本地開發／預覽：`npm run dev`（port 5173）／`npm run preview`（port 4173）。
- 改動提交前最低驗證：`npm test && npm run build`。

## 3. 模型與子任務分工原則
- 輕量查詢／檔案掃描／靜態核對：交給快速唯讀子代理（如 `research` / `flash`）。
- 真實頁面視覺與互動驗收：交給 `browser` 子代理，不用 `curl` 替代 UI 檢查。
- 跨多檔功能實作、複雜狀態除錯、架構或安全修改：主代理直接處理；純資料解析與邏輯抽離至無 DOM 依賴模組（如 `*Data.js`、`*Store.js`、`homeBus.js`）方便 Node 單測。
- 按需載入 `.agents/skills/` 中的專案技能，僅在對應任務觸發，避免常駐佔用 context。

## 4. 不可違反的安全紅線
- **零私隱外洩與零預設假資料**：所有偏好、路線、筆記、成績僅存本機 `localStorage`，禁止追蹤或未授權雲端同步，且不可注入預設假路線；新用戶 key 須同步至 `src/backup.js` 的 `BACKUP_KEYS`。
- **嚴防 XSS**：任何寫入 `innerHTML` 的外部 API 或使用者字串必須經 `escapeHtml()`，或改用 `textContent`／DOM API。
- **CSP 雙檔一致**：僅允許香港政府／法定機構公開 API 與唯讀手動參考匯率（`open.er-api.com`），增刪網域必同步更新 `index.html` 與 `public/_headers`，禁止 `unsafe-eval`。
- **禁止硬編碼密鑰／個人預設**：不可把 API Key、Token 或私人地址寫進程式碼；`Permissions-Policy` 保持禁用 `camera=()`、`microphone=()`。
- **靜態與動態快取分離**：`public/sw.js` 嚴禁快取任何即時交通／天氣／匯率／急症室／快拍 API；`maplibre-gl` 維持動態 `import()` 懶載入，停用模組啟動時 0 請求。
- **日文測驗規則**：`src/jpQuiz.js` Lv.4–9 選項不可出現羅馬字或拉丁字母；修改純邏輯與核心模組後必跑 `npm test && npm run build`。
