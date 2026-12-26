# SPEC.md — my-helper-dashboard 巴士優先與私隱收斂改版規格（審計精簡版）

## 1. 產品目標與優先級
打造一個 **390px 手機單手 3 秒睇巴士**、零預設假資料、嚴格控網的香港個人交通儀表板（PWA）：
1. **第一優先**：首頁統一「我的巴士」清單（合併九巴＋城巴＋小巴，支援返工／放工單手篩選與刷新）。
2. **第二優先**：港鐵下一班車（緊接巴士下方），以及「交通總覽／地圖／交通消息」按需分頁。
3. **第三優先**：固定於首頁最頂的**超緊湊單列「時鐘＋天氣」頂部條**（抽離 `#panel-stack`，不佔獨立卡片拖曳與摺疊高度）；其餘模組（假期、記事、停車場）**預設關閉**且啟動時 0 請求，可於「設定」按需開啟；`地圖`、`外幣／AA`、`Arcade` 保留於「更多」側欄懶載入。
4. **徹底移除**：**買車成本（TCO）**（含 `chart.js`）、**港台電台（Radio）**（含 `hls.js`）、首頁冗餘「早晨摘要（`morning-line`）」及整條 `onDigest`／`getDigest` 回呼鏈。
5. **暫緩（Out of Scope）**：Android `.apk` CI 自動打包——因本 GitHub repo 目前為 `PUBLIC`，Actions Artifact 會對公眾可見；現階段維持 Cache-First PWA，日後轉 Private 或改本地建置再加。

## 2. 網絡、私隱與防踩坑紅線
- **純本機儲存**：所有路線、偏好僅存 `localStorage`，絕無追蹤或未授權雲端同步。
- **零預設假資料**：首頁與地圖在收藏為空時不可注入示範路線，只顯示乾淨空狀態與單一「＋ 新增路線」操作。
- **嚴格連線白名單**（`index.html` 與 `public/_headers` CSP 雙檔同步，`public/sw.js` 跳過所有即時 API 快取）：
  - **香港政府／法定機構**：`data.etabus.gov.hk`、`rt.data.gov.hk`、`data.etagmb.gov.hk`、`data.weather.gov.hk`、`www.hko.gov.hk`、`www.td.gov.hk`、`resource.data.one.gov.hk`、`static.data.gov.hk`、`tdcctv.data.one.gov.hk`、`api.data.gov.hk`、`www.ha.org.hk`、`mapapi.hkmapservice.gov.hk`。
  - **安全唯讀參考匯率（僅手動觸發）**：`open.er-api.com`（ExchangeRate-API 官方 HTTPS 唯讀 JSON，無 Cookie／追蹤，僅用戶手動點「更新」才連線）。
  - **徹底移出白名單**：`tiles.openfreemap.org`、`*.akamaized.net`、`*.rthk.hk`。
- **條件啟動（真 0 偷連）**：`main.js` 的 `boot()` 必須依 `isModuleOn(moduleEnabled, id)` 條件呼叫 `.start()`（含 `holiday`、`notes`、`parking`、`traffic`），在「設定」重新開啟時才延遲啟動。
- **舊資料 100% 兼容 ＋ 舊版排位遷移**：
  - 統一「我的巴士」直接讀取既有的 `my-helper.bus.v1`、`my-helper.citybus-pins.v1`、`my-helper.gmb-pins.v1` 並沿用原 `commuteStore` 鍵名，**絕不清空用戶已存巴士路線與返工／放工標籤**。
  - 首頁模組預設值與排序升版（或執行一次性遷移），確保老用戶更新後立即見到「巴士第一屏」而不會被舊 `panel-order.v1`／`modules.v1` 鎖死。

## 3. 審計後精簡決策（砍除過度設計）
1. **地圖精簡為純地政總署 2 底圖**：`🗺️ 街道圖（basemap）` ↔ `🛰️ 實景航拍（imagery）`＋官方繁中標籤（`label/hk/tc`）。砍掉偽夜景反色、`auto` 模式、`buildings3d`、`reset-pitch` 及依賴 `glyphs` 的 `hkmap-stops-label` symbol layer（避免純柵格 style 報錯）；`minZoom` 設為 `10.2` 避免空白磚。
2. **薄聚合巴士層**：直接由 `citybus.js` 與 `gmb.js` 匯出薄 ETA 查詢函式給首頁統一巴士視圖復用；**刪除 `citybus.js` 與 `gmb.js` 的 `mode === "home"` 分支及各自獨立的「加到主頁」開關**（搜尋與管理保留在 `transitHub`）。
3. **固定緊湊頂部「時鐘＋天氣」條**：不再將 `clock` 放在 `#panel-stack` 作可拖曳卡片；保留點擊天氣切換地區／展開詳情，讓 390px 手機第一屏免滾動即見巴士。
4. **390px 高對比與防幽靈框**：所有可隱藏的 flex/grid 容器必配 `[hidden] { display: none !important; }`；深淺雙主題採顯式邊框與中灰實底（相容 Samsung Browser 強制深色）。

---

## 4. 零衝突分波實作工單（Wave 0 → Wave 3）

> **檔案所有權原則**：`main.js`、`style.css`、`index.html`、`public/_headers`、`public/sw.js`、`tests/core.test.js` 等匯流檔絕不平行寫入，統一在單線波次收口。

### Wave 0｜唯讀盤點（快模型／平行唯讀子代理）
- **T0-A**：全倉掃描 `tco`、`radio`、`morning`、`onDigest`、`openfreemap`、`gmbHome`、`citybusHome` 引用位置。
- **T0-B**：盤點 `busStore`、`citybus.js`、`gmb.js` 的儲存結構與 `commuteStore` key 前綴對照表。
- **完成驗證標準**：產出零遺漏的引用清單與 key 對照表，不修改任何檔案。

### Wave 1｜互斥平行核心實作（1A 快模型搬磚 ∥ 1B 高思考核心邏輯）
- **T1-A（清理移除｜檔：`tco.js`, `tcoCalc.js`, `radio.js`, `package.json`, `weather.js`, `holiday.js`, `mtr.js`）**
  - 刪除 `src/tco.js`、`src/tcoCalc.js`、`src/radio.js` 及 `package.json` 的 `chart.js`、`hls.js`。
  - 清除 `weather.js`、`holiday.js`、`mtr.js` 中殘留的 `onDigest`／`getDigest` 死回呼。
  - **完成驗證標準**：被改動檔案無語法錯誤且不含 `tco`/`radio`/`onDigest` 殘留。
- **T1-B（核心邏輯｜檔：`hkMap.js`, `hkMapData.js`, `citybus.js`, `gmb.js`, 新增 `src/homeBus.js`）**
  - 改寫 `hkMap.js`／`hkMapData.js` 為純地政總署「街道／航拍」2 模式、移除 `openfreemap`／3D／`glyphs` symbol 層、`minZoom: 10.2`、清走空狀態預設假路線。
  - 從 `citybus.js`、`gmb.js` 匯出薄 ETA 查詢函式並移除兩者 `mode === "home"` 重複代碼；新增薄聚合模組 `src/homeBus.js`（純資料整合函式無 DOM 依賴，100% 兼容舊 `bus.v1`／`citybus-pins`／`gmb-pins` 與原 `commuteStore` key，支援九巴搜尋／附近站復用與返工／放工篩選）。
  - **完成驗證標準**：`rg -i "openfreemap" src/hkMap*.js` 為空；空收藏無任何預設路線；純合併／篩選邏輯可於 Node 直接匯入測試。

### Wave 2｜匯流檔單線收口（高思考主代理）
- **T2（全站接線與 390px UI｜檔：`main.js`, `drawer.js`, `prefsStore.js`, `panelOrder.js`, `transitHub.js`, `backup.js`, `style.css`, `index.html`, `public/_headers`, `public/sw.js`）**
  - `main.js`：`boot()` 依 `moduleEnabled` 條件啟動（關閉模組 0 請求）、移除 TCO／Radio／早晨摘要、頂部改精簡「時鐘＋天氣」單列條、接上統一「我的巴士」首頁主區與老用戶版面預設遷移（不影響已存路線）。
  - `drawer.js`、`prefsStore.js`、`panelOrder.js`、`transitHub.js`：移除 TCO／Radio 入口與 `gmb`/`citybus` 獨立主頁開關；預設僅開啟 `bus`、`mtr`、`clock`、`weather`。
  - `index.html`、`public/_headers`、`public/sw.js`：一次過雙檔移除 `akamaized.net`、`rthk.hk`、`openfreemap.org`，`sw.js` 升版一次（`my-helper-shell-v44`）。
  - `style.css`：清除舊 TCO／Radio／Morning CSS，落實 390px 單手巴士第一屏、高對比深淺主題與 `[hidden]` 規則。
- **完成驗證標準**：
  1. `rg -i "tco|radio|hls\.js|chart\.js|akamaized|rthk|openfreemap" src/ index.html public/ package.json` 零殘留。
  2. `npm run build` 成功，`dist/assets/` 不再產生 `tco-*`、`hls-*`，`index-*.js` 保持精簡。

### Wave 3｜測試補齊與盲測嚴格驗收（3A 單測 ∥ 3B 全新無記憶瀏覽器盲測）
- **T3-A（單元測試與文件｜檔：`tests/core.test.js`, `AGENTS.md`）**
  - 移除舊 TCO 測試，補齊統一巴士合併／舊 key 兼容／場景篩選／空狀態／XSS／地政總署地圖 2 模式單測；同步更新 `AGENTS.md`（維持 ≤ 55 行）。
  - **完成驗證標準**：`npm test && npm run build` 零失敗。
- **T3-B（全新盲測 Subagent 驗收｜真實 390×844 瀏覽器）**
  - 啟動本地預覽伺服器，派**從未看過實作過程的全新 `browser` subagent** 獨立驗收：
    1. **極端資料 & 390px 手機版**：空狀態（0 假路線）、40+ 字超長路線／站名、深淺雙主題、零水平溢位（`scrollWidth <= clientWidth`）、首屏免滾動見巴士。
    2. **去多餘卡片與 AI 模板味**：無冗餘摘要卡／介紹文／空 `[hidden]` 幽靈框；Network 面板稽核關閉模組 0 偷連、零未授權第三方網域。
  - **完成驗證標準**：盲測回報所有問題均已修正，重跑 `npm test && npm run build` 全過後才提交推送。
