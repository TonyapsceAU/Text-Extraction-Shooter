# DEAD DROP

文字撤離射擊遊戲原型。此版本聚焦在最小可玩循環：部署、搜刮、遭遇敵人、撤離或陣亡，以及保留局外戰利品。

## 目前包含

- 單張測試地圖，包含 5 個建築節點、出生點、搜刮點與撤離點
- 基礎生命值、5 格背包、止血繃帶、射擊與單一類型敵人遭遇
- 單格保險箱、2 回合撤離倒數、撤離／陣亡結算
- 藏身處倉庫清單、保險箱轉移與戰利品出售
- Loadout / Deploy 分頁、地圖與部署檢查、藏身處／戰局／結算三欄介面
- 裝備槽位、Tactical Rig / Pocket / Backpack 容量、負重噪音懲罰與敵人裝備搜刮
- 七部位生命值、流血／骨折／壓制／疼痛狀態、水分與能量管理
- 建築節點路線、掩體／噪音傳導、鑰匙卡門禁、醫療櫃／軍火箱／保險箱等搜刮點
- Combat / Looting 模式與 PATROL → ALERT → ENGAGING → FLANKING / RETREAT 敵人狀態
- 三名商人、依供需／聲望／設施變動的買賣價格、倉庫以物易物與商人委託
- 委託交付獎勵與聲望解鎖、醫療站／軍械庫／倉庫擴容／情報中心升級
- 射擊、搜刮匿蹤、負重耐力技能成長，藏身處醫療服務費用與升級折扣
- 空投、跳電、增援、陷阱與濃霧動態事件；含鑰匙、資金與發電機條件撤離
- NPC 人物檔案、好感度、主線／支線對話任務鏈與交付獎勵
- 可輸入並重播的 Raid Seed、鍵盤快捷操作、可選 Web Audio 音效
- `localStorage` 存檔、版本遷移、JSON 匯入／匯出
- JSON 遊戲資料與對應 JSON Schema

後續可擴充項目包括武器改裝工作台、更多地圖與事件、分支對話及音效素材。

## 開發

需要 Node.js LTS。

```sh
npm install
npm run dev
```

建立 GitHub Pages 部署用靜態檔案：

```sh
npm run build
```

## 專案結構

- `src/main.js`：遊戲狀態、規則與模組協調入口
- `src/inventoryService.js`：純函式背包容量、裝備相容、重量、噪音與物品轉移規則
- `src/combatEngine.js`：純函式命中率、傷害與行動消耗計算
- `src/gameDefinitions.js`：身體部位、裝備槽、設施與交換方案定義
- `src/ui.js`：共用 DOM 元件、狀態列、物品列與拖放工具
- `src/appControls.js`：DOM 事件綁定與鍵盤快捷鍵
- `src/missionView.js`：委託與劇情任務畫面
- `src/facilityView.js`：藏身處設施畫面
- `src/characterView.js`：角色健康狀態與紙娃娃畫面
- `src/raidMapView.js`：戰局地圖、撤離與事件控制畫面
- `src/raidInventoryView.js`：戰局攜帶物品畫面
- `src/resultView.js`：撤離／陣亡結算畫面
- `src/stateMachine.js`：遊戲階段轉換
- `src/saveManager.js`：存檔、遷移、匯入／匯出
- `src/styles.css`：介面樣式
- `data/`：物品、敵人、地圖、掉落表與商人等遊戲資料
- `schemas/`：`data/` 中 JSON 資料的格式定義（JSON Schema）
- `scripts/validateBalance.js`：Seeded RNG、掉落分布、七部位傷害與 Phase 4 資料參照檢查
- `scripts/validateRules.js`：無 DOM 的背包與戰鬥規則檢查（`npm run validate:rules`）
- `index.html`、`vite.config.js`、`package.json`：Vite 應用程式入口與建置設定
- `.github/workflows/deploy.yml`：GitHub Pages 自動部署
