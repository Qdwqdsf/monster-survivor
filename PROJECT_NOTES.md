# 怪獸倖存者 (Monster Survivor) — 項目筆記

## 項目目標
- 製作 100% 原創怪獸 Survivor 網頁遊戲（繁體中文介面、免費放 itch.io / GitHub Pages，絕無任何版權 IP）。
- 相容直接 `file://` 開啟與 HTTP / GitHub Pages 子路徑（`/monster-survivor/`）運行，全部使用相對路徑與普通 `<script>` 全域掛載（無 ES Module、無外部依賴）。

## 檔案與架構（v2.0 模組化拆檔）
- [index.html](file:///home/hatch/workspace/monster-survivor/index.html)：主入口與完整 UI DOM 結構（含 `v2.0` 版本標記、HUD、主頁選角、永久強化、扭蛋、圖鑑、進化全屏、升級/寶箱三選一、暫停與結算面板）。
- [css/style.css](file:///home/hatch/workspace/monster-survivor/css/style.css)：深色奇幻主題樣式、手機 390x844 無橫向溢出佈局、`100dvh`、`safe-area-inset` 與防觸控誤縮放。
- [js/theme.js](file:///home/hatch/workspace/monster-survivor/js/theme.js)（`window.MS_THEME`）：UI 基底色票、六大屬性（火/水/草/電/超能/岩石）配色與圖符、卡牌分類主題色。
- [js/data.js](file:///home/hatch/workspace/monster-survivor/js/data.js)（`window.MS_DATA`）：集中定義所有核心數值表：
  - 屬性相剋表（剋制 `1.5x`、被剋 `0.75x`）。
  - 6 隻原創可選怪獸與三段進化（`Lv.1 → Lv.8 → Lv.20`）。
  - 8 種主動技能（各 Lv.1–5 數值表）、8 種被動技能（各 Lv.1–5）、6 組覺醒奧義（滿級主動 + Lv.3 指定被動）與 2 個滿級後備加成。
  - 7 種常規怪獸（覆蓋 6 屬性）+ 4 隻定時屬性 Boss（3/6/9/12 分鐘登場，15 分後無盡強化）。
  - 10–15 分鐘波次時間軸、包圍圈事件、6 項局外永久升級（上限 10 級）及扭蛋保底設定。
- [js/sprites.js](file:///home/hatch/workspace/monster-survivor/js/sprites.js)（`window.MS_SPRITES`）：**佔位美術集中模組**，日後替換貼圖或精細美術只需改動此檔。包含：
  - v1 預烘焙 `GROUND_STAMPS` 明亮草原程序背景與 3 層合併草叢。
  - 6 隻角色三段形態 Canvas 繪製（階段 1→2→3 體型放大與角/翼/光環/尾巴/元素陣變化，支援未解鎖剪影模式）。
  - 7 種小怪、4 隻屬性 Boss（含衝鋒紅線、蓄力圈、精英光環與血條）、場地道具（經驗寶石、旋轉金幣、磁鐵、清場炸彈、補血、加速無敵、首領寶箱）與扭蛋開蛋動畫。
- [js/game.js](file:///home/hatch/workspace/monster-survivor/js/game.js)：主戰鬥迴圈、空間雜湊網格（`CELL_SIZE = 72`）、隊列式彈窗狀態機（進化→寶箱→升級）、Web Audio 16 種程式合成音效、雙端輸入（WASD/方向鍵 + 左半屏虛擬搖桿 + `1/2/3` 選卡 + `P/Esc` + `M`）、局外 Meta 系統與 `localStorage` (`monster_survivor_meta_v2` 並自動遷移 `monster_survivor_best_v1`)。

## v2.0 完整系統清單
1. **6 原創角色 & 三段進化**：
   - `火星幼角`（火，初始解鎖）→ `熾焰戰角`(Lv.8) → `焚天炎龍王`(Lv.20)
   - `嫩芽史萊姆`（草，初始解鎖）→ `荊棘芽騎士`(Lv.8) → `森羅聖樹王`(Lv.20)
   - `泡泡小企`（水，扭蛋）→ `激流企戰士`(Lv.8) → `滄溟海皇`(Lv.20)
   - `電花小狐`（電，扭蛋）→ `疾雷靈狐`(Lv.8) → `九霄雷神狐`(Lv.20)
   - `星塵幼貓`（超能，扭蛋）→ `幻星術貓`(Lv.8) → `宙宇星神貓`(Lv.20)
   - `礫石小甲`（岩石，扭蛋）→ `玄岩重甲獸`(Lv.8) → `泰坦山嶽王`(Lv.20)
   - 進化觸發全屏特效、音效、體型與招牌技能強化，並提供 2.6 秒無敵＋清彈＋震退。
2. **屬性相剋 & 技能奧義池**：
   - 8 主動：`秘法光彈`、`連鎖雷擊`、`旋風飛刃`、`熾焰新星`、`寒霜領域`、`星靈追蹤彈`、`裂地岩陣`、`破曉光束`。
   - 8 被動：`狂戰印記`、`迅捷詠唱`、`疾風之靴`、`生命之源`、`聚能磁場`、`賢者古卷`、`致命直覺`、`磐石護甲`。
   - 6 奧義：`焚天滅世炎`、`九霄天雷劫`、`萬刃森羅陣`、`永凍絕對零度`、`星穹黑洞彈幕`、`泰坦裂界震`。
3. **10–15 分鐘波次、Boss 與場地道具**：
   - 0-2m 小怪群 → 2-5m 新怪種+精英 → 5-9m 包圍圈事件 → 9-15m 高壓狂潮 → 15m+ 無盡強化。
   - 3/6/9/12m 屬性 Boss（火/水/電/岩）帶紅線衝鋒與 AoE 圓圈預警，擊敗掉寶箱（開箱三選一+金幣）。
4. **局外 Meta & 持久化**：
   - 局內金幣結算入帳；6 項永久升級（上限 Lv.10）；單抽/十連扭蛋（10 抽保底未解鎖，重複轉 +50 金幣）；圖鑑頁（6 角色 3 階段切換與剪影）。
5. **除錯鉤子（僅限 `?debug=1`）**：
   - `window.__MS_DEBUG__` 提供 `getState`、`gainXP`、`setLevel`、`triggerEvolution`、`grantSkill`、`grantPassive`、`forceUltimateOffer`、`spawnBoss`、`spawnChest`、`addCoins`、`setTime`、`killPlayer`。

## 驗證紀錄（2026-12-14）
- 靜態語法檢查：`node --check js/theme.js js/data.js js/sprites.js js/game.js` 全數通過。
- 路徑與規範檢查：無前導 `/` 絕對路徑、無 ES module、主頁含 `v2.0` 標記、全專案零任何版權 IP 字眼。
- Node `vm` + 模擬 DOM/Canvas2D 整合測試：驗證正常模式無 `__MS_DEBUG__`、`monster_survivor_best_v1` 自動遷移至 `monster_survivor_meta_v2`、屬性相剋倍率、永久升級、10 連抽保底、Lv.8/Lv.20 進化、奧義合成三選一、全 8 主動技能運作、定時 Boss 與包圍圈、寶箱拾取及結算金幣入帳全通。
- 待 Muse 於真實桌面／iPhone 390x844 瀏覽器進行最終視覺與觸控驗收及部署。
