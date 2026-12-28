
# ui
    - HIDEOUT : loadout / shops / missons / deploy
        - loadout : character + inventory + storage
            - character : load out or heath + stats
                - stats : totle 生命值、總重、水分、能量。
                - load out : 耳機、頭盔、面罩、防彈背心、主武器（Sling / Back）手槍、近戰、eyewaare
                - heath : head , thorax,stmack,left arm,right arm,left leg and rightleg
            - inventory : techtical rig、pocket、backpack 與 安全箱
        - shops : venders shop + trade + stogae
        - missons : task + ?
        - deploy : map + ?
        - buttons : 
    - IN_RAID : combat / looting
        - combat : map + action log + character
        - looting : map + action log + character
            - map : allow select location and show extractions
        - buttons : 
    - RAID_RESULT : result
        - result : character + inventory + summery
        - buttons : back to hideout
    - base : "..."
        - "..." : setting, export and import

# featers
- character
    - inventory
        - 裝備槽位（主武器、副武器、護甲、頭盔、背包、保險箱）
        - 背包容量限制（負重或網格數量限制）
        - 物品分類（武器、彈藥、醫療消耗品、戰術道具、純價值戰利品）
        - 戰局內快捷操作（使用繃帶、裝填彈匣、將高價值物品塞入保險箱）
    - stats
        - ingame
            - noise
        - health
            - 基礎血量（HP）與體力／行動點（Stamina / AP）
            - 部位或狀態異常（流血 Bleeding、骨折 Fracture、壓制 Suppressed、疼痛）
        - skill
            - 戰鬥／射擊熟練度（降低後座力懲罰、提升瞄準命中率）
            - 搜刮與匿蹤（降低搜刮噪音、縮短搜刮時間）
            - 負重與耐力（提升最大負重、降低移動噪音）
- IN_RAID
    - buildings
        - 建築節點與室內外屬性（影響掩體減免與交火距離）
        - 門禁與上鎖區域（需特定鑰匙卡／撬鎖器才能進入高價值房間）
        - 噪音傳導係數（室內開槍或破門更容易驚動鄰近節點）
    - loot points
        - loot map
            - 各建築的搜刮點分佈與類型（軍火箱、醫療櫃、保險箱、普通物資箱）
            - 權重掉落表（Loot Table：依區域危險度與箱子類型決定稀有度）
            - 搜刮狀態追蹤（已開啟／已搜空／需破壞或解鎖）
    - enemies
        - ai
            - 警戒狀態機（`PATROL` 巡邏 → `ALERT` 懷疑/聽見噪音 → `ENGAGING` 交火 → `FLANKING/RETREAT` 包抄/撤退）
            - 行為決策（依噪音值、玩家距離與自身血量決定推進、找掩體或開槍）
        - inventory
            - 敵人配置表（武器、彈藥量、護甲、掉落物）
            - 陣亡掉落機制（玩家擊殺後可從敵人背包搜刮裝備與戰利品）
    - maps
        - events
            - 動態環境與突發事件（空投物資、電源跳閘、敵方增援小隊、陷阱／地雷、天氣變化影響視野與命中）
            - 互動選項事件（例如：救治／脅迫 NPC、駭入終端機換取撤離座標）
        - spawn points
            - 玩家隨機出生點（與撤離點保持合理距離）
            - 敵人巡邏隊與菁英怪生成點（依危險區階級配置）
        - exits
            - 固定撤離點（常駐但可能觸發伏擊倒數）
            - 條件型撤離點（需要開啟發電機、攜帶特定鑰匙、繳交金錢或僅限特定時段開放）
            - 撤離倒數機制（守點數回合，可搭配煙霧彈或壓制射擊提高生存率）
- hideout
    - storage
        - 倉庫（Stash）：存放跨局保留的戰利品、裝備與材料
        - 整理功能（堆疊、分類篩選、快速裝備／卸下、出售垃圾）
        - 本地存檔（`localStorage` 自動存檔 + JSON 匯出／匯入備份）
        - funds
    - character
        - 戰局前配裝介面（Loadout：選擇帶入的武器、彈藥、醫療包與鑰匙）
        - 傷勢恢復與狀態重置（局外治療、補充體力）
        - 技能與經驗值面板（檢視成長進度與解鎖被動）
    - buildings
        - 設施升級樹（消耗材料與金錢解鎖功能）：
            - 醫療站（加速回血／便宜買藥）
            - 軍械庫／工作台（解鎖武器改裝、子彈製造）
            - 倉庫擴容（增加 Stash 格子數）
            - 情報中心（進入地圖前預覽撤離點與高價值區域機率）
    - shops
        - venders
            - 多類型商人（軍火商、醫療商、黑市收購商、情報販子）
            - 買賣系統（動態收購價或依物品類型給不同溢價）
            - 任務／委託（Tasks：例如「帶回 2 個加密磁碟」或「在特定建築擊殺 3 名敵人」以提升商人好感度並解鎖高階裝備）
- story lines
    - npc
    - quests

---

# roadmap
- character on the right the body and the stase
- inventory at the bottom
- "..." on the top right
    - inpot 
    - export
    - setting

### Phase 0：資料架構與狀態機地基（Core Architecture）
- 目標：把資料與邏輯完全分離，為後續擴充留好接口。
- 實作項目：
  ✅ 建立 Vite + TypeScript/JavaScript + GitHub Pages 自動部署流程
  ✅ 定義 JSON Schema：`data/items.json`、`data/enemies.json`、`data/maps.json`、`data/lootTables.json`、`data/vendors.json`，並整理 `data/`、`schemas/`、`src/` 專案結構
  ✅ 實作 `SaveManager`（`localStorage` 存檔、版本號遷移、匯出/匯入 JSON）
  ✅ 實作全域遊戲狀態機：`HIDEOUT` ↔ `IN_RAID` ↔ `EXTRACTING` ↔ `RAID_RESULT`

### Phase 1：最小可玩撤離迴圈（Core MVP Loop）
- 目標：在單一張地圖跑通「配裝進場 → 搜刮 → 交火 → 撤離/陣亡結算」。
- 實作項目：
    - ✅ character：基礎 HP、5 格背包上限、1 格保險箱、基本射擊/繃帶治療動作
    - ✅ maps：1 張測試地圖（5 個 `buildings` 節點）、基礎 `spawn points`、`loot points`、`exits`（2 回合倒數）
    - ✅ enemies：單一類型敵人、遭遇後開火、固定掉落表
    - ✅ hideout：基礎 `storage`（查看/出售戰利品）、簡單的進入戰局按鈕

### Phase 2：戰術深度與地圖系統（Tactical Extraction）
- 目標：讓每一次行動都有「風險 vs. 報酬」的決策張力。
- 實作項目：
  - character：導入裝備槽位（主武器、護甲、彈匣/換彈）、負重影響行動與噪音、狀態異常（流血/繃帶止血）
  - maps：實作完整 `loot map`（不同建築對應不同掉落權重）、上鎖房間與鑰匙道具、條件型撤離點
  - enemies：升級 AI 狀態機（噪音警戒 `PATROL` → `ALERT` → `ENGAGING`）與敵人 `inventory`（可搜刮敵人身上的裝備）
  - events：加入 5–8 個可觸發的動態事件（增援、陷阱、特殊戰利品事件）

### Phase 3：局外循環與長期進度（Hideout & Progression）
- 目標：讓玩家有動機一直「再打一局」。
- 實作項目：
  - hideout / shops：實作多個 `venders`、買賣交易、基礎委託任務與好感度解鎖
  - hideout / buildings：實作 3–4 個可升級設施（倉庫擴容、醫療站、工作台/改裝、情報中心）
  - character / stats：加入 `skill` 熟練度成長（開槍/搜刮/負重累積經驗並提供小幅被動加成）

### Phase 4：內容擴充與平衡打磨（Polish & Content）
- 目標：提升文字體驗的節奏感與視覺清晰度，適合長期放在 GitHub Pages。
- 實作項目：
  - 新增 2–3 張不同風險階級的地圖與對應的菁英敵人
  - 優化 UI/UX：節點連線文字圖、鍵盤快捷鍵（`1-4` 選動作）、清晰的戰利品稀有度配色、音效回饋（Web Audio API 槍聲、換彈、警報）
  - 數值平衡測試（使用 Seeded RNG 驗證掉落率、經濟通膨與撤離成功率）



# bug
1. 必修的邏輯與存檔 Bug
存檔匯入與狀態機不同步：importSave() 用 Object.assign(state, imported) 會把局外存檔蓋進執行期狀態，卻沒有透過 GameStateMachine 確保 phase 合法，也容易殘留 raidBag 或 enemy 狀態。
匯出存檔可能漏掉最新狀態：downloadSave() 直接呼叫 saveManager.load()，若玩家剛完成撤離或修改狀態尚未重讀，匯出的 JSON 可能不是當下畫面看到的資料。
缺少防呆與邊界檢查：weightedLoot() 找不到對應 tableId 或 itemId 時會直接拋錯；lootRoom() 在背包滿時也沒有上限阻擋。
建置產物控管：截圖中 dist/ 出現在工作區，若你的 GitHub Actions 是負責建置並上傳 artifact，通常建議確認 .gitignore 是否已忽略 dist/，避免每次改碼都把打包檔塞進 commit。

2. MVP 體驗缺口（最影響「能不能玩完一局」）
消耗品沒有作用：items.json 已有 bandage（heal: 35），但戰局內還沒有使用繃帶回血的按鈕。
保險箱與倉庫單向卡死：戰局內能把 1 件物品塞進 safeBox，但回到 HIDEOUT 後無法取出、轉移或出售；stash 也只顯示數量，沒有清單與變現操作。
地圖欄位閒置：maps.json 的 spawnPoints 與 exits 目前都沒進流程，至少挑 1 個出生點名稱與撤離點名稱印在戰局 log，會立刻有「進場／撤離路線」感。

3. 最小資料與驗證補強
接上 Schema 檢查：你已經有 schemas/*.schema.json，建議加一個輕量的 npm run validate 腳本（或在測試裡跑），避免手改 JSON 欄位時靜默失效。
敵人與風險連動：目前 spawnEnemy() 等機率抽怪，可先依 sector 調整重裝哨兵權重，讓第 3 扇區與撤離點比第 1 扇區更有壓力。
