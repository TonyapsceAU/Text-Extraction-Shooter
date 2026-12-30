# UI Spec
- HIDEOUT : loadout / shops / missons / deploy
    - loadout : left-character（Operator、Skills）+ middle-inventory（Carried Gear）+ right-storage
        ✅ character（切換檢視：Loadout 或 Health + Stats）
            ✅ stats：總生命值（Total HP）、總重量（Total Weight）、水分（Hydration）、能量（Energy）
            ✅ loadout：耳機（Earpiece）、頭盔（Helmet）、面罩（Face Cover）、護目鏡（Eyewear）、防彈背心（Armor Vest）、主武器（Sling / Back）、手槍（Holster）、近戰（Melee）
            ✅ health：Head、Thorax、Stomach、Left Arm、Right Arm、Left Leg、Right Leg
        ✅ inventory：Tactical Rig、Pocket、Backpack、Safe Container（安全箱）
        - storage：
            ✅ 倉庫（Stash）
            - 轉移、
            - 堆疊、
            - 篩選、
            - 快速裝備／卸下
    - shops : left-venders shop + middle-trade + right-stogae
        ✅ vendors：
            ✅ 買入（Buy）、
            ✅ 出售（Sell）、
            ✅ 以物易物（Trade／Barter）、
            - 商人委託（Tasks）
        ✅ storage-bridge：僅供賣出或將戰利品轉入 Stash（實際整理仍以 `loadout/storage` 為單一來源）
    ✅ missions : task / story-quests
        ✅ tasks：
            ✅ 進行中委託、
            ✅ 進度追蹤、
            ✅ 獎勵預覽、
            ✅ 交付按鈕
        ✅ story-quests：
            ✅ NPC 對話節點、
            ✅ 主線／支線狀態、
            ✅ 解鎖條件
        ✅ buttons：分頁切換 (task / story-quests)
    - deploy : map / preflight
        - map：
            - 地圖選擇、
            ✅ 風險階級、
            ✅ 撤離點條件、
            ✅ 出生點預覽
        - preflight：
            - 建議裝備、
            ✅ 保險箱規則、
            ✅ 預計噪音基線、
            ✅ 部署確認按鈕
        ✅ buttons：分頁切換 (map / preflight)
    - gun-mod（改裝工作台／檢視）：cover`character` with `gun-mod`when click mod button on gun item（與 `middle-inventory`、`right-storage` 並排，直接拖入或點選配件裝卸）
        - weapon-header：當前選中武器、口徑、耐久度、整體功能狀態（`Operable` / `Missing Vital Part`）
        - attachment-slots：槍管／槍口（Muzzle）、護木／導軌（Handguard / Rail）、光學瞄具（Optic）、戰術配件（Tactical：雷射/手電）、彈匣（Magazine）、槍托（Stock）、握把（Grip）、機匣／內部（Receiver / Core）
        - stats-preview：對比改裝前後數值（`Accuracy`、`Recoil`、`Ergonomics`、`Noise`、`Weight`、`Effective Range`）
        - buttons：`Back to Character`、一鍵卸下所有配件（Strip Parts）、儲存預設（Save Preset，解鎖工作台後開放）
    - buttons：分頁切換（Loadout / Shops / Missions / Deploy）、一鍵回補／治療、部署進場

- IN_RAID
    - shared-layout（固定骨架；戰鬥與搜刮動作可直接使用，不需切換模式）: left-map + middle-action log + right-character column
        - map：建築節點地圖、可選目標地點、路線距離、撤離點與條件標示
        ✅ action-log：戰鬥／搜刮／噪音／事件紀錄
        - character：共用 Operator 面板（Loadout / Health + Stats）
            - OPERATOR STATUS : HP、部位狀態、水分／能量、噪音值、快捷用藥／換彈／入箱
            - carried inventory：獨立面板，置於 Operator 下方
    - actions
        - combat：交火選項（快速射擊、瞄準點射、壓制、掩體切換、撤退）
        - looting：搜刮容器／屍體、檢視掉落、轉移至 Rig/Backpack/Safe Container
    - gun-mod（戰場快拆／Field Mod）：replace `map` with `gun-mod` when click mod button on gun item （保留 `middle-action log` 與 `right-character` 不動）
        - field-accessible slots：僅顯示徒手可拆裝槽位（槍口消音器、瞄具、彈匣、戰術手電/雷射），鎖定需要工具的內部零件（槍管、機匣、槍托等）
        - quick-actions：裝上／卸下消音器、切換瞄具倍率/紅點、更換彈匣類型（穿甲彈/普通彈）
        - warning-banner：戰場改裝會消耗 AP／回合 並產生輕微 Noise；交火中通常限制或高風險執行
        - buttons：`Back to Map`、`Strip Accessible Parts`
    - buttons：移動、搜刮、開火／掩體、使用消耗品、啟動撤離

- RAID_RESULT
    - result：撤離／KIA 判定、角色傷勢與狀態摘要、保留／遺失物品清單、收益與經驗結算
    - buttons：Back to Hideout

- gun mod : left side(HIDEOUT replace character and IN_RAID replace map )

- base（全域頂列）
    - menu（`...`）：設定（Settings）、匯出存檔（Export）、匯入存檔（Import）、language

# Features

- character
    - inventory
        - 裝備槽位：耳機、頭盔、面罩、護目鏡、防彈背心、主武器（Sling / Back）、手槍、近戰、安全箱
        - 負重與容量限制：Tactical Rig、Pocket、Backpack 各自格數／重量上限，超重影響移動與噪音
        - 物品分類：武器、彈藥、醫療消耗品、戰術道具、鑰匙／門禁卡、純價值戰利品、材料
        - 戰局內快捷操作：使用繃帶／止血、裝填彈匣、高價值物品放入安全箱
    - stats
        - ingame：噪音值（Noise）、警戒暴露度
        - health：7 部位 HP、體力／行動點（Stamina / AP）、水分、能量、狀態異常（Bleeding、Fracture、Suppressed、Pain）
        - skill：射擊／後座力控制、搜刮與匿蹤、負重與耐力熟練度
- IN_RAID
    - buildings
        - 建築節點與室內外屬性（掩體減免、交火距離）
        - 門禁與上鎖區域（鑰匙卡／撬鎖器）
        - 噪音傳導係數（室內開槍／破門對鄰近節點的擴散）
    - loot-points
        - loot-map：各建築搜刮點分佈與類型（軍火箱、醫療櫃、保險箱、普通物資箱）
        - 權重掉落表（依區域危險度與容器類型決定稀有度）
        - 搜刮狀態追蹤（未開／已搜空／需解鎖或破壞）
    - enemies
        - ai：`PATROL` → `ALERT` → `ENGAGING` → `FLANKING/RETREAT` 狀態機與行為決策
        - inventory：敵人配置表、陣亡後可搜刮裝備與戰利品
    - maps
        - events：動態事件（空投、跳閘、增援、陷阱、天氣）與互動選項（NPC、終端機）
        - spawn-points：玩家出生點、巡邏隊與菁英生成點
        - exits：固定撤離點、條件型撤離點、撤離倒數與防禦／煙霧機制
- hideout
    - storage
        - 倉庫（Stash）存放、堆疊、分類篩選、快速裝備／卸下、出售
        - 本地存檔（`localStorage` 自動存檔 + JSON 匯出／匯入）
        - 資金（Funds）與交易紀錄
    - character
        - 戰局前配裝（Loadout）、傷勢治療與狀態重置、技能與經驗面板
    - buildings
        - 設施升級樹：醫療站、軍械庫／工作台、倉庫擴容、情報中心
    - shops
        - vendors：多類型商人、動態收購／溢價、委託任務與好感度解鎖
- story-lines
    - npc：陣營與角色檔案、好感度、戰局／藏身處互動
    - quests：任務鏈、前置條件、目標追蹤、獎勵發放
- gun-mod
    - slot-compatibility（槽位與相容性規則）
        - 依據武器口徑、導軌規格（Rail Type）與 `compatibleWith` 標籤限制可安裝配件
        - 必要零件判定（Missing Vital Part）：缺少槍管、機匣或槍托等核心件時，武器不可部署或不可開火
        - 槽位分級：`hideout-only`（需工具/工作台）vs. `field-swappable`（戰局內可快拆）
    - stat-aggregation（動態數值疊加）
        - 武器最終屬性 = `基礎白值 + 所有已裝配件加減值`
        - 影響核心戰鬥公式：
            - `Noise`：消音器大幅降低開火噪音，減少驚動鄰近建築節點的機率
            - `Recoil` & `Ergonomics`：影響連續射擊／快速射擊命中懲罰與瞄準（ADS）消耗
            - `Accuracy` & `Effective Range`：影響中遠距離建築交火的基礎命中率
            - `Weight`：總重計入角色負重上限
    - raid-field-modding（戰場改裝互動）
        - 支援直接從敵人屍體或軍火箱拆取高價值配件（如消音器、高倍鏡）放入背包或安全箱，不需整把槍扛走
        - 戰局內裝卸配件會消耗回合/AP並產生操作噪音，逼迫玩家在 `combat` 與 `looting` 空檔間做風險取捨
    - presets-and-workbench（藏身處整合）
        - 與 `hideout/buildings` 的軍械庫／工作台（Workbench）連動：低等級僅能拆裝基礎配件，升級後解鎖自訂配裝預設（Presets）與一鍵從倉庫/商人補齊零件


# Roadmap

這份 Roadmap 依你現有的專案進度（`Vite` + `GitHub Pages` + `schemas/` + `SaveManager` + `GameStateMachine`）與新的三欄式 UI 規格重新編排，採「先跑通單一資料流，再疊加硬核深度」的原則。

---

### Phase 0：已完成／地基整理（Architecture & Stabilization）
* 目標：確認存檔、狀態機與 JSON 驗證完全穩定，不讓後續加 UI 時出錯。
* 實作項目：
  * 資料與驗證：清理重複的 `maps.json`，接上 `npm run validate` 驗證 `schemas/*.schema.json`（`items` / `enemies` / `maps` / `lootTables`）
  * 修正現有 Bug：
    * 修正 `downloadSave()` 匯出最新 `state` 而非舊的 `saveManager.load()`
    * 修正 `importSave()` 透過 `GameStateMachine` 安全重置為 `HIDEOUT`（避免殘留 `raidBag` 或 `enemy`）
    * 修正 `holdExtract()` 雙重 `render()` 與 `weightedLoot()` 缺表防呆
  * 全域頂列（`base`）：實作 `...` 選單（Settings、Export、Import），確認 GitHub Pages 路徑與 `.gitignore` 忽略 `dist/`

---

### Phase 1：三欄骨架與 MVP 閉環（Core Playable Loop）
* 目標：把你定義的 `HIDEOUT` / `IN_RAID` / `RAID_RESULT` 佈局搭起來，並用最小欄位跑通完整一局。
* 實作項目：
  * `HIDEOUT`（分頁：Loadout / Deploy）：
    * `loadout` 三欄版面：`left-character`（Operator、Skills）+ `middle-inventory`（Carried Gear）+ `right-storage`（Stash 清單、取出／存入、出售）
    * `deploy` 雙分頁：`map`（顯示 `maps.json` 的 `spawnPoints` / `exits` 預覽）+ `preflight`（部署確認按鈕）
  * `IN_RAID`（固定三欄骨架）：
    * `left-map`（扇區進度與撤離點標示）+ `middle-action log`（日誌與動態按鈕）+ `right-character`（共用 Operator 面板及其下方獨立 Carried Gear 面板）
    * 補齊繃帶回血（消耗 `items.json` 的 `bandage`）與背包容量上限
  * `RAID_RESULT`：顯示撤離／KIA 判定、收益／遺失清單、`Back to Hideout` 按鈕

---

### Phase 2：裝備、7 部位健康與建築節點（Tactical Core）
* 目標：補上硬核撤離射擊最核心的「配裝風險」與「搜刮決策」。
* 實作項目：
  * `character` 深化：
    * ✅ 完整 `loadout` 槽位（Earpiece、Helmet、Face Cover、Eyewear、Armor Vest、Sling/Back、Holster、Melee）
    * ✅ 完整容器分層（`Tactical Rig` / `Pocket` / `Backpack` / `Safe Container`）與超重移動／噪音懲罰
    * ✅ 7 部位 `health` 與 Bleeding、Fracture、Suppressed、Pain 狀態效果
    * ✅ `Hydration` / `Energy` 行動消耗，以及藏身處回補／治療
  * `IN_RAID` 建築與搜刮：
    * ✅ `maps.json` 建築節點圖（室內外掩體、噪音傳導、連線、上鎖區域與鑰匙卡）
    * ✅ 類型化 `loot-map` 與逐容器搜刮狀態追蹤
    * ✅ `combat` / `looting` 模式、快射、瞄準、壓制、掩體、撤退、搜屍與物品轉移
  * `enemies` 升級：
    * ✅ `PATROL` → `ALERT` → `ENGAGING` → `FLANKING/RETREAT` 狀態機（與噪音及生命值連動）
    * ✅ 敵人 `inventory` 與陣亡後搜刮裝備／戰利品

---

### Phase 3：經濟系統、商人與設施（Hideout Loop）
* 目標：讓玩家有長期經營動機，形成「出局賺資源 → 回城升級與買裝」的循環。
* 實作項目：
  * `HIDEOUT / shops` 三欄佈局：
    * ✅ `left-vendors shop`（多類型商人、買賣與動態溢價）+ `middle-trade`（以物易物 Barter）+ `right-storage`（`storage-bridge`，僅供賣出或轉入 Stash）
  * `HIDEOUT / missions`（`task` 分頁）：
    * ✅ 商人委託 Tasks（Stash 物品進度、聲望解鎖高階商品、獎勵交付）
  * `hideout / buildings`：
    * ✅ 設施升級樹：醫療站、軍械庫、倉庫擴容、情報中心
  * `character / skill`：
    * ✅ 射擊／後座力控制、搜刮與匿蹤、負重與耐力熟練度成長

---

### Phase 4：動態事件、劇情線與打磨（Content & Polish）
* 目標：拉高重玩價值，並優化純文字介面的操作流暢度。
* 實作項目：
  * ✅ `maps / events` 與條件撤離：加入空投、跳閘、增援、陷阱、天氣，以及需要發電機／鑰匙／金錢的條件型撤離點
  * ✅ `missions / story-quests` 與 `story-lines`：加入 NPC 檔案、好感度互動、對話節點與主／支線任務鏈
  * UI/UX 與平衡：
    * ✅ 鍵盤快捷鍵（選取動作；戰鬥／搜刮不需切換模式）
    * ✅ Seeded RNG 數值驗證（掉落率、物價與 7 部位傷害平衡檢查）
    * ✅ 可選配 Web Audio API 輕量音效回饋


# bug
- missing gun modifications
- missing item detail
- should allow user to plan route or secet next spot to go, the limitaion should be time and each action takes time
    - need to design map
- some missing translation
- sort inventory
- enemies should have same health mechanic as player
- more items : Grizzly 醫療包（1105/1800）、Surv12 手術包（15/15）以及一串鑰匙圈（含鑰匙）。
- better storage ui, may be use grids
- click item movingbale flowting popup that show details e.g. price, type, dicriptions, and content(e.g. attachment or armor plate or items)
- should hang in item to level up hideout eqipment
- add back the action log's colors and UIB
- items should take up different amoutn of space/slot
- split css 
- if cant put in the hight light turn fron green to red
- inventory not refesh(didnt show its content) after back to hideout from raid summery, need to change tab(switch heath<->loadout) to update render, store all from backpack have the same issue.
- allow manually change item locations in storage
- 倉庫擴容 · Lv.1/3 : 每級增加背包 2 格容量。 should increese storage spaces not backpack spce
- if found items or enemy body , a new pannel under actionlog pannel , allow player to select/drag and drop to inventory.(maybe make new pannel , inventory and storage all use same program module same method of display , same method of interact)
- layoit need a mobile version or auto rotate.
- action log should show exp gain
- KIA shoudl drop all equipment besided melee and safe container content.
- add raid history
- allow weaon should be able to move between 2 weapon slot(sling and back)
    - equip and unequiping
        - 方式一：Alt+左键一键装备
        - 方式二：右键菜单
        - 方式三：拖拽
- currently in index.html are mulitpul part that are hardcode to work the same but with differnt class/id,could we extract part of code the use multipult times and make it modular, 
    e.g. 
        character.html , use it in both hidout-loadout and inraid
        inventory.html , use it in both hidout-loadout and inraid
        storage, use in both hidout-loadout and hidout-shop
- allow user to get bigger safe container, by buying/mission/crafting
- more
    - health
        ‌- 头部（35血）/ 胸部（80血）‌：归零立即死亡，无法用手术包修复。
        ‌- 胃部（70血）‌：归零后能量和水分流失极快，伴随咳嗽呻吟暴露位置，需手术包修复。
        ‌- 手臂（左右各60血）‌：归零后使用物品、搜索、装弹和瞄准速度大幅变慢，枪械抖动明显。
        ‌- 腿部（左右各65血）‌：归零后无法奔跑，走路瘸腿，跳跃翻越扣血；止痛药可暂时恢复跑动，但仍持续扣血。‌‌
        ‌- 战后恢复‌：死亡后回主菜单，健康自动恢复到30%，随时间被动回复；特殊死亡（如自杀、雷区、断线等）所有部位只回1%。
        - ‌被动回复速率‌：脱战状态下基础回复约456.6生命值/小时，能量和水分各1点/分钟；升级藏身处医疗站、休息区、营养单元等可加快。‌‌
    - status
        ‌- 能量与水分‌：任一耗尽都会持续扣血，体力回复极慢并伴随震颤，需靠食物和饮水补充。
        ‌- 流血状态‌：分轻度和重度，不止血会一直掉血直至淘汰；绷带、止血带或对应急救包可处理。
        ‌- 骨折与疼痛‌：骨折后无法奔跑，疼痛让视野模糊；夹板治骨折，止痛药压疼痛（止痛药有副作用，如掉水分或能量）。
        ‌- 重伤（部位变黑）‌：该部位无法直接回血，必须用CMS或Surv12手术包修复，术后该部位血量上限降低（CMS剩25%–45%，Surv12剩60%–72%）。‌‌
    - skill : 每个技能上限51级（精英级） 
        - 🏃 体能类（每局都生效，价值最高）
            ‌- 耐力‌：降低跑跳耐力消耗，提升屏息时长与呼吸恢复。
            ‌-‌ 力量‌：提升跳跃高度、冲刺速度、近战伤害、投掷距离与负重。
            ‌‌- 活力‌：降低出血概率与肢体被毁致死率，加快战斗中回血。
            ‌‌- 健康‌：加速伤口恢复，降低骨折概率与能量水分消耗。
            ‌- ‌抗压‌：减少疼痛休克概率，减轻手抖颤栗。
            ‌- ‌代谢‌：减缓能量水分流失，延长药物效果，精英级脱水疲惫不掉血。
            ‌- ‌免疫‌：降低中毒概率与药物副作用，加快治愈速度。
        ‌- 🎯 战斗类
            ‌- ‌各武器熟练度‌：手枪、冲锋枪、突击步枪、霰弹枪、精确射手步枪、狙击步枪、轻机枪、重机枪、下挂榴弹发射器、近战、投掷物，分系成长。
            ‌- ‌后坐力控制‌：降低弹道水平散布，精英级约减后坐。
            ‌- ‌弹匣训练‌：加快装填卸载与检视弹匣，精英级移入背包即自动检视。
            ‌- ‌武器切换 / 瞄准训练 / 故障排除‌：加快切枪、瞄准与排障速度。
            ‌- ‌隐蔽行动‌：降低脚步与装备噪音，精英级所有地面统一-60%。
        ‌- 🧰 行动类与实用类
            ‌- ‌搜索‌：提升搜身与容器速度，精英级同时搜两个容器。
            ‌- ‌手术 / 急救 / 医疗‌：分级治疗技能，加快治疗与手术速度。
            ‌- ‌轻型护甲 / 重型护甲‌：精英级轻甲覆盖部位免疫流血。
            ‌- ‌武器改造（基础 / 先进 / 全部）‌：提升改装与维修质量，降低故障率。
            ‌- ‌工艺‌：缩短制作时间，精英级同区域可同时做两件。
            ‌- ‌藏身处管理 / 开锁 / 夜间行动 / 静谧行动 / 清除行动‌：分别对应燃料效率、撬锁、夜视、潜行、破门。
        ‌- 🧠 意志类（精神类）
            ‌- ‌感知‌：扩大听力范围与战利品探测半径。
            ‌‌- 智力‌：加快检视物品、提升武器维修质量（当前版本仍为残缺技能）。
            ‌- ‌专注（注意力）‌：加快搜索速度，精英级双倍搜索经验。
            ‌‌- 魅力‌：降低商人价格、提升声望获取（当前版本效果未实装，多作任务门槛）。
            ‌‌- 记忆‌：减缓技能遗忘与退化，精英级不再遗忘。
    - med
        ‌- 优先止血‌：中弹后先看有没有流血，不然搜东西时容易流血流死。
        ‌- 手术要挑部位‌：胃部黑了优先手术，不然能量水分掉太快；手臂黑了可先吃止痛药顶着。
        ‌- 止痛药是保命符‌：腿黑了、骨折了，吃止痛药能让你跑起来撤离，但注意扣水分和能量的副作用。‌‌


    - hideout
- inserince