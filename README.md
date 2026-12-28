# DEAD DROP

文字撤離射擊遊戲原型。此版本聚焦在最小可玩循環：部署、搜刮、遭遇敵人、撤離或陣亡，以及保留局外戰利品。

## 目前包含

- 單張地圖與三個扇區
- 基礎生命值、噪音、射擊與簡單敵人遭遇
- 搜刮物品、單格保險箱、撤離倒數與陣亡結算
- `localStorage` 存檔、版本遷移、JSON 匯入／匯出
- JSON 遊戲資料與對應 JSON Schema

尚未實作裝備配裝、治療、商人、設施升級、技能或進階敵人 AI。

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

- `src/main.js`：遊戲循環與畫面
- `src/stateMachine.js`：遊戲階段轉換
- `src/saveManager.js`：存檔、遷移、匯入／匯出
- `src/styles.css`：介面樣式
- `data/`：物品、敵人、地圖、掉落表與商人等遊戲資料
- `schemas/`：`data/` 中 JSON 資料的格式定義（JSON Schema）
- `index.html`、`vite.config.js`、`package.json`：Vite 應用程式入口與建置設定
- `.github/workflows/deploy.yml`：GitHub Pages 自動部署
