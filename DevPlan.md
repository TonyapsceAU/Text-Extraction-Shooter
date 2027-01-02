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
            - 轉移
            - 堆疊
            - 篩選
            - 快速裝備／卸下
    - shops : left-venders shop + middle-trade + right-stogae
        ✅ vendors：
            ✅ 買入（Buy）
            ✅ 出售（Sell）
            ✅ 以物易物（Trade／Barter）
            - 商人委託（Tasks）
        ✅ storage-bridge：僅供賣出或將戰利品轉入 Stash（實際整理仍以 `loadout/storage` 為單一來源）
    ✅ missions : task / story-quests
        ✅ tasks：
            ✅ 進行中委託
            ✅ 進度追蹤
            ✅ 獎勵預覽
            ✅ 交付按鈕
        ✅ story-quests：
            ✅ NPC 對話節點
            ✅ 主線／支線狀態
            ✅ 解鎖條件
        ✅ buttons：分頁切換 (task / story-quests)
    - deploy : map / preflight
        - map：
            - 地圖選擇
            ✅ 風險階級
            ✅ 撤離點條件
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
    ✅ buttons： 
        ✅ 分頁切換（Loadout / Shops / Missions / Deploy）
        ✅ 一鍵回補／治療
        ✅ 部署進場

- IN_RAID
    - shared-layout（固定骨架；戰鬥與搜刮動作可直接使用，不需切換模式）: ✅ left-map + ✅ middle-action log + ✅right-character column
        - map：
            ✅ 建築節點地圖
            ✅ 可選目標地點
            - 路線距離
            ✅ 撤離點與條件標示
        ✅ action-log：戰鬥／搜刮／噪音／事件紀錄
        - character：✅共用 Operator 面板（Loadout / Health + Stats）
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

✅ RAID_RESULT
    ✅ result：✅ 撤離／KIA 判定、✅ 角色傷勢與狀態摘要、✅ 保留／遺失物品清單、收益與經驗結算
    ✅ buttons：✅ Back to Hideout
    ✅ allow to deply with low healtt, 可以在任何血量狀態下進入戰局——就算每個部位都只剩 1% 血量也能開打。
        ✅ 低血量警告： 若 PMC 處於受傷狀態，部署畫面會跳出紅字警告提示血量極低，但你仍可直接按下去開始戰局。
        ✅ 戰死後血量： 正常死亡後 PMC 會回到 30% 血量；若是自殺、體力耗盡、被隊友擊殺、斷線、踩雷或未帶槍進場，則各部位會掉到 1% 血量。
        ✅ 歸零部位（Blacked Limbs）： 帶著 0 HP 的部位撤離後，回到倉庫會自動恢復為 1 HP，之後可照常治療。
- gun mod : left side(HIDEOUT replace character and IN_RAID replace map )

- base（全域頂列）
    - menu（`...`）：
        - 設定（Settings）
        ✅ 匯出存檔（Export）
        ✅ 匯入存檔（Import）
        language
        - should close when user click somewhere else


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
- other
    ✅ starter gear
        ✅ 醫療用品：止痛藥（Analgin painkillers）x3、固定夾板（Immobilizing splint）x4（依版本不同還會附帶急救包與繃帶）。
        ✅ 食物與水：軍用口糧（MRE / Iskra）與飲用水。
        ✅ 藏身處材料：遠征燃料桶（Expeditionary fuel tank）x1、防撕裂布料（Ripstop fabric）x1、抓絨布料（Fleece fabric）x1。
        - 突擊步槍	✅Colt M4A1 (5.56x45) x2	or Kalashnikov AK-74M (5.45x39) x2
        - 衝鋒槍	✅HK MP5 (9x19) x2	or  PP-19-01 "Vityaz-SN" (9x19) x2
        - 手槍	✅Beretta M9A3 (9x19) x2	or Yarygin MP-443 "Grach" (9x19) x2
        - 主要彈藥	✅5.56x45mm M855、9x19mm FMJ M882	or 5.45x39mm PS / BP、9x19mm Pst gzh
        - 戰術耳機	✅Walker's Razor Digital 耳機 x2	or GSSh-01 主動降噪耳機 x2
        - 胸掛與服飾	✅BlackHawk! Commando 胸掛、USEC 棒球帽	or Triton M43-A 胸掛、BEAR 棒球帽
        - 投擲物與飲品	✅M67 手榴彈 x2、威士忌 x1	or F-1 手榴彈 x2（或震撼彈）、伏特加 x1
    - 3 page mission summary. leave the info slot empty or "--" if they were not yet implement
        - 第一頁：擊殺名單（Kills）
            ✅ no.(由先到後列出所有確認擊殺)
            ✅ map
            - time
            ✅ name
            - level
            - 陣營（USEC、BEAR、Scav、Boss）
            - status:
                ✅ 使用武器
                - 致命部位（例如 Head, eyes 頭眼或 Thorax 胸腔）
        - 第二頁：戰局數據（Statistics / Data）
            - health
                - body part least damage taken 
                ✅ totle amount of healing 治療量
                ✅ totle amount of rehydration
                ✅ totle amount of energy intake
            - search
                - travel distence 移動距離
                - found rubles
                ✅ search bodys
                ✅ found attcaments
                ✅ found projectiles
                ✅ found foods
                ✅ found keys
                ✅ found barter items
                ✅ found equipment
            - combat
                - 將總傷害分為對肉體造成傷害（Damage dealt to body）
                - 被護甲吸收傷害（Damage absorbed by armor）
                ✅ 記錄消耗彈藥數
                ✅ 命中數
                ✅ 整體命中率
                - 最遠擊殺距離與爆頭數
                - pmc kill count
                - bear kill count
                - usec kill count
                - scave kill count
        - 第三頁：經驗值結算（Experience / EXP）
            - 各項經驗來源
                ✅ 擊殺經驗（擊殺時 +100）
                - 爆頭加成（目前固定 "--"）
                - 連殺加成（目前固定 "--"）
                ✅ 搜刮經驗（搜刮點 +25、搜屍 +15）
                ✅ 探索經驗（移動節點 +20）
                ✅ 治療經驗（治療 +15）
            - 撤離狀態倍率
                ✅ Survived 1.5×、KIA/MIA 0.75×、Left the Action 0×（⚠️ main_2.js 的 KIA 分支漏傳 missionSummary 與 statusKey）
                - Run-Through 0.5×（倍率表有定義，但目前沒有判定／觸發條件）
        - go to loadout tab when return from raid summary
    - controls
        - 背包與搜刮捷徑 : 操作	預設按鍵	備註
            ✅ Left-Click (Single): Selects the item and allows you to drag and drop it to another slot, container, or onto your character.
            • Left-Click (Double): 
                Opens the item (if it is a backpack, rig, or storage case, unless its equpted)
                opens the Inspect window : moveable flowting popup, with a cross on top right to close
                    1. 檢視視窗的區塊組成
                        1. 頂部標題列（Header / Title Bar）
                            • 顯示視窗功能（EXAMINE / 檢視）、物品全名、所屬分類路徑（如 Assault Rifle）、右上角重量（如 3.503Kg）與關閉按鈕。
                        2. 3D 預覽窗（3D Preview）(skip this)
                            • 可用滑鼠拖曳旋轉、滾輪縮放模型，左下角則會顯示武器精通等級（Weapon Mastering 徽章）或物品狀態圖示。
                        3. 快捷操作按鈕區（Action Buttons / Context Actions）
                            • 把滑鼠右鍵選單中的常用指令直接做成按鈕（如裝填 RELOAD、卸彈 UNLOAD、維修 REPAIR、投保 INSURE、拆解 DISASSEMBLE、關聯搜尋 LINKED SEARCH、丟棄 DISCARD 等），在戰局內或裝備中不可用的功能會呈反灰。
                        4. 數值條區（Stat Bars）
                            • 以「橫向進度條」呈現核心屬性，例如武器的耐久度（DURABILITY）、武器精通度（WEAPON MASTERING）、人機工效（ERGONOMICS）、垂直／水平後座力（VERTICAL / HORIZONTAL RECOIL）等；護甲與頭盔則會顯示護甲耐久、人機／移速懲罰等。
                        5. 文字規格表（Detailed Specs / Text Attributes）
                            • 以「純文字雙欄」列出固定參數，例如射擊模式（TYPES OF FIRE）、射速（FIRE RATE）、口徑（CALIBER）、有效射程（EFFECTIVE DISTANCE）；食物／醫療品則會顯示使用次數、扣除水分／能量或治療效果。
                        6. 配件與插槽樹狀區（Mod Slots / Attachments / Containers）
                            • 武器會顯示各零件槽位（槍管、護木、瞄具、彈匣、槍托、膛室子彈等）；現代插板護甲／戰術胸掛會顯示防彈插板槽位；背包或彈藥箱則不會顯示配件欄。
                        7. 底部物品說明（Description / Lore）
                            • 介紹物品的現實背景、用途或特殊機制提示（例如某些針劑或鑰匙的說明）。
                    2. 所有物品的檢視視窗都一樣嗎？大架構相同（都是「標題 → 3D 預覽 → 操作按鈕 → 數值／規格 → 說明」），但會依物品類別自動增減區塊：
                        • 武器（Guns）： 區塊最完整，7 個區塊全部都有。
                        • 防彈衣／頭盔（Armor & Helmets）： 有數值條（耐久、人機／轉向懲罰）、文字規格（防護部位、材質）、插板槽位（若支援插板），但沒有開火模式與射速。
                        • 醫療品／食物／針劑（Meds & Provisions）： 沒有「數值條區（Status 1）」與「配件欄」，只會保留標題、3D 圖、使用／丟棄按鈕、恢復／消耗數值（Status 2）與說明文字。
                        • 純雜物／鑰匙／材料（Barter Items / Keys）： 最精簡，通常只有標題、3D 圖、搜尋／丟棄按鈕，以及底部的說明文字（鑰匙會多一行使用次數）。
            • Right-Click: 
                ✅ Opens the context menu with options like 
                    - Inspect window：合理，開物品檢視面板／彈窗。
                    - Examine (skip)：合理，若你打算略過檢查動畫就直接顯示屬性，實務上就是直接開 Inspector 或標記 examined = true。
                    - Use（food & meds）：合理，但需限定只對有 heal、hydrationRestore、energyRestore（或 category === "medical" || category === "food"）的物品啟用；另外 useBandage() 在血量已滿且無流血時會直接 return，UI 上最好同步 disable 或提示。
                    - Install：描述寫反了。目前你的 main_3.js 裡 quickEquip() / equipFromStash() / equipFromRaidInventory() 都是「嘗試裝上裝備槽（equipmentSlot / modSlot），裝不上或槽位滿才留在原處／提示失敗」，不是「裝不上就塞進背包」。另外，若要支援槍枝配件（modSlot），要分清楚是裝備到角色槽位還是安裝到武器模組槽。
                    - Disassemble（guns or gears）：概念合理，但要注意容器防呆——如果拆的是 tacticalRig 或 backpack，裡面還有東西時要先擋掉（跟 discardOrDeleteItem() 一樣的邏輯），且拆下來的配件/零件需要有容量放回容器或 Stash。
                    - Discard（delete or drop on floor）：方向對，但差一層保護。
                        - 在戰局內是「丟棄在原地（drop）」；在藏身處是「刪除（delete）」。
                        ✅ 建議加上 safeBox 保護（或至少二次確認／明確區分刪除），避免誤刪高價值物品；另外胸掛／背包有內容物時同樣要先擋掉。
                - 建議的精簡規則表
                    Inspect：永遠可用（顯示數值、重量、槽位、模組資訊）。
                    Use：僅限醫療／食物／消耗品。
                    Install / Equip：僅限有 equipmentSlot 或 modSlot；成功裝上，失敗則維持原位並記 tag-warn。
                    Disassemble：僅限武器、可拆配件或空容器；拆出零件回填容器/倉庫，空間不足則取消。
                    Discard：戰局內丟棄、藏身處刪除；非空容器禁止直接丟棄/刪除。
            ❌ 開關背包／物品欄	Tab	開啟角色裝備、健康狀態與倉庫／搜刮介面。
            ✅ 快速轉移	Left Ctrl + 左鍵	在容器、背包、胸掛與倉庫之間直接搬移物品。
            ✅ 快速裝備	Left Alt + 左鍵	把武器、護甲、頭盔、胸掛或背包直接裝上角色對應欄位。
            ✅ 丟棄／刪除物品	Delete（游標懸停）	戰局內丟到地上；倉庫內則會刪除物品。
            - 旋轉物品	R（拖曳時）	按住左鍵拖曳時翻轉物品方向。
            - 拆分堆疊	Left Ctrl + 拖曳	將子彈、金錢或可堆疊物品拖進空格時拆分數量。
            - 檢視／摺疊／估彈匣	滑鼠中鍵	介面中可鑑定未辨識物品、摺疊槍托或估算彈匣剩餘子彈。
            - 釘選／鎖定物品（倉庫）	P / L	切換釘選或鎖定狀態，避免自動整理或誤賣／誤用。
            - 關閉上一層視窗	Esc	逐一關閉展開的背包、容器或檢視視窗。

# Roadmap
- missing gun modifications
- missing item detail
- should allow user to plan route or secet next spot to go, the limitaion should be time and each action takes time
    - need to design map
- some missing translation
- sort inventory
- enemies should have same health mechanic as player
- more items : Grizzly 醫療包（1105/1800）、Surv12 手術包（15/15）以及一串鑰匙圈（含鑰匙）。
- better storage ui, may be use grids, each grid size as 
- click item movingbale flowting popup that show details e.g. price, type, dicriptions, and content(e.g. attachment or armor plate or items)
- should hang in item to level up hideout eqipment
- add back the action log's colors and UIB
- items should take up different amoutn of space/slot
- split css 
- if cant put in the hight light turn fron green to red
- inventory not refesh(didnt show its content) after back to hideout from raid summery, need to change tab(switch heath<->loadout) to update render, store all from backpack have the same issue.
- allow manually change item locations in storage
- if found items or enemy body , a new pannel under actionlog pannel , allow player to select/drag and drop to inventory.(maybe make new pannel , inventory and storage all use same program module same method of display , same method of interact)
- layoit need a mobile version or auto rotate.
- test new control ctrl + left,alt + left and delete
- next i want to work on storge, make it a grid, add sorting ,allow manual orginizing and filters. but first i need to move the current prise labe and the buttons to context menu and inspection windo. however there are not context menu and inspection window and both of them have multipul feater not yet excist. and both are base on items which dont have all the info and value and paramiters.first need to reaserch all item catagoy info.
    - Left-Click (Double): 
        - Opens the item (if it is a backpack, rig, or storage case, unless its equpted)
        - else opens the Inspect window : moveable flowting popup, with a cross on top right to close
            - let could be empty for now

- css
    - facilities card differnt size
    - use universial "margin" , remove hardcode "gap"

- use native DOM Manipulation to write modular html creations.currently in index.html are mulitpul part that are hardcode to work the same but with differnt class/id,could we extract part of code the use multipult times and make it modular, 
    e.g. 
        character.html , use it in both hidout-loadout and inraid
        inventory.html , use it in both hidout-loadout and inraid
        storage, use in both hidout-loadout and hidout-shop
    不是完全共用同一份 code
        - Loadout（各自重寫，未抽成共用函式）：main.js 裡的 renderLoadout() 與 renderRaidCharacter() 都各自組裝 metricGrid、EQUIPMENT_SLOTS 格位與拖放綁定，只是呼叫到同一個 renderOperatorLoadout() 輔助函式。   
        - 版面與 CSS（各自獨立）：index.html 分別有 #left-character（藏身處）與 #right-character（戰局），兩邊的 tab 控制也拆成 data-character-tab 與 data-raid-character-tab。   


# more details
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
    - item
        - 🎽 装备槽位（角色身上直接穿戴）
            ‌- 耳机（Earpiece）‌：拾音降噪，提升听声辨位。
                - Type(Headsets,In-ear headsets,Helmet headsets),Slot:Earpiece,wieght,size,properties(Blocks Eyewear,Blocks Face cover,Blocks Headwear),funtionality(range,suppression)
            ‌- 头盔（Helmet）‌：头部防护，可挂配件。
            ‌- 面罩（Face Cover）‌：护脸，常与头盔配套。
            ‌- 护目镜（Eyewear）‌：眼部防护，部分带防闪光。
            ‌- 防弹背心（Armor Vest）‌：躯干防护，可插板。
            ‌- 主武器（Sling / Back）‌：主武器槽，背在身后。
            ‌- 手枪（Holster）‌：手枪槽，挂在腰侧。
            ‌- 近战（Melee）‌：近战武器槽，死亡不掉。
        - 🎒 携带与收纳
            ‌- Rigs（胸挂）‌：提供格子，战斗中快速取用。
            ‌- Bags（背包）‌：大容量收纳，死亡掉落。
            ‌- Container（容器）‌：安全容器、钥匙包、钱箱等，部分死亡不掉。allow user to get bigger safe container, by mission unlock
                ‌- Alpha（2×2，4格）‌：标准版/遗落版自带，或Peacekeeper LL2获取。
                ‌- Beta（3×2，6格）‌：准备逃离版自带，或Peacekeeper LL2交易。
                ‌- Epsilon（4×2，8格）‌：完成Prapor任务“The Punisher - Part 6”。
                ‌- Gamma（3×3，9格）‌：拥有“The Unheard”或“Edge of Darkness”版本。
                ‌- Theta（10格）‌：完成“Between Two Fires”等任务链，需竞技场。
                ‌- Kappa（3×4，12格）‌：完成Fence的“Collector”任务，当前最大。
        - 🔫 消耗与杂项
            ‌- Ammo（弹药）‌：按口径分，与武器配套。
            ‌- Attachments（配件）‌：瞄具、消音器、枪口、握把等。
            ‌- Other Items（其他）‌：任务物品、贵重品、情报类。
                - dogtag : death time, name, weapon,levle
            ‌- Cash（现金）‌：卢布、美元、欧元，占格小。
            ‌- Cards（钥匙卡）‌：实验室门卡等，高价值小件。
            ‌- Med（医疗）‌：急救包、绷带、止痛药、注射器。
                ‌- 优先止血‌：中弹后先看有没有流血，不然搜东西时容易流血流死。
                ‌- 手术要挑部位‌：胃部黑了优先手术，不然能量水分掉太快；手臂黑了可先吃止痛药顶着。
                ‌- 止痛药是保命符‌：腿黑了、骨折了，吃止痛药能让你跑起来撤离，但注意扣水分和能量的副作用。‌‌
    - shop
        - venders
            🛒 常规八商人与主营品类
                ‌Prapor（俄商）‌：俄制武器、弹药、手榴弹、初级护甲，兼办保险服务。
                ‌Therapist（大妈）‌：医疗用品、食物饮料、地图、容器，收医疗类最划算，兼办保险服务。
                ‌Fence（黑商）‌：收购玩家卖给 NPC 的所有物品，转手高价卖出，不建议卖给他。
                ‌Skier（配件商）‌：武器、弹药、夜视仪、消音器，结算含欧元。
                ‌Peacekeeper（美商）‌：西方制式武器、弹药、配件，以美元结算。
                ‌Mechanic（机械师）‌：武器配件、整枪、改装件，接“枪匠”系列任务。
                ‌Ragman（服装商）‌：护甲、胸挂、耳机、背包、服装。
                ‌Jaeger（猎人）‌：猎枪、狙击枪、瞄准镜、热成像、燃料，需先完成 Mechanic 任务解锁。
            🔒 特殊解锁商人
                ‌Lightkeeper（灯塔商人）‌：位于灯塔，出售独特物品，需完成一长串任务链才能解锁。
                ‌Ref（裁判）‌：竞技场相关商人，需通过 Arena 模式关联解锁。
            📈 信任度等级机制
                ‌四级制‌：除 Fence 外，商人分 1–4 级（皇冠为最高级），每级解锁不同商品。
                ‌升级三要素‌：玩家等级、商人好感度、交易流水额共同决定能否升级。
                ‌皇冠门槛举例‌：Prapor 需 36 级+0.50 好感，Mechanic 需 40 级+0.60 好感。(代表该商人所有商品对你开放。)
                ‌以物易物‌：除 Fence 外，商人均提供物物交换，可用低价物品换高价值装备。
            💡 卖货省钱要点
                ‌东欧武器卖 Prapor，西方武器卖 Peacekeeper‌，差价明显。
                ‌杂项、医疗卖 Therapist‌，武器零件卖 Mechanic，护甲服装卖 Ragman。
                ‌别卖给 Fence‌：他收购价最低，只适合清仓处理没人要的破烂。
            missions : combine the current "task" and "stoy quest", use "story quest" way of display for mission, ie : character -> mission name & story -> character progress & mission requirment -> story -> target -> button
    - hideout : 設施名稱	建造條件 / 前置要求	核心功能與注意事項
        安保 (Security)	無前置｜2 萬盧布 + 捲尺×1	無獨立屬性加成；是發電機、儀式圈等設施的關鍵前置。
        通風 (Vents)	無前置｜2.5 萬盧布（無材料）	無獨立屬性加成；是倉庫、情報中心、休息區的前置。
        照明 (Illumination)	無前置｜1 萬盧布 + 打火機×1	無屬性加成，僅讓室內變亮；是安保 Lv2、靶場的前置。
        發電機 (Generator)	需 安保 Lv1｜10 萬盧布 + 火花塞×1	為其他設施供電（斷電會導致製作極慢或擱置）；滿級燃料槽 +6。
        太陽能 (Solar Power)	需 發電機 Lv3 + 工作台 Lv3｜耗時 3 天	大幅降低發電機的燃料消耗速度。
        易碎牆 (Defective Wall)	需 醫療站 Lv1 + 集水器 Lv1｜共 6 級	未拆完時會施加負面狀態懲罰；升滿 6 級清除懲罰並解鎖健身區等設施。
        供暖 (Heating)	無前置｜2.5 萬盧布 + 經典火柴×2	能量回復 +14/小時，負面效果消除時間 -50%。
        醫療站 (Medstation)	無前置｜5 萬盧布 + 注射器、藥品、繃帶、維生素	生命回復 +174/小時，並可製作各類醫療物資（帶勾）。
        集水器 (Water Collector)	無前置｜波紋軟管×4、螺栓×5、螺母×5、膠帶×3	水分回復 +36/小時，高階可過濾出純淨水（帶勾）。
        營養部 (Nutrition Unit)	需 發電機 Lv1｜2.5 萬盧布 + 相位繼電器×2 等	每小時能量 +36、生命 +32、水分 +12，可烹飪食物。
        休息區 (Rest Space)	需 通風 Lv1	能量回復 +3/小時、生命回復 +69/小時、最大能量上限 +10。
        健身區 (Gym)	需 易碎牆 Lv6 + 照明 Lv2 + 通風 Lv2	可通過 QTE 小遊戲訓練力量與耐力技能（配合空氣過濾器效果更佳）。
        空氣過濾單元	需 發電機 Lv3 + 通風 Lv3｜耗時 48 小時	消耗 FP-100 濾芯，提供 Physical（體能類）技能經驗 +40%。
        圖書館 (Library)	需 休息區 Lv3	提升角色所有技能的學習與升級速度。
        工作台 (Workbench)	無前置｜螺母×2、螺栓×2、Leatherman 多功能鉗×1	解鎖「改槍」系統；可製作高階子彈、武器與配件。
        衛生間 (Lavatory)	無前置｜2000 盧布 + 衛生紙、牙膏、肥皂、錐子各 1	無需電力即可運作；製作布料、低級裝甲背包，主要產出彈匣箱。
        情報中心 (Intelligence)	需 安保 + 通風 + 發電機 + 工作台各 Lv1	減免跳蚤市場手續費、加速任務冷卻、保險歸還時間縮短 20%。
        比特幣礦場	需 情報中心 Lv2｜耗時 1.4 天	放入顯示卡自動產出實體比特幣（最大存量 3 枚）。
        釀酒處 (Booze Gen)	需 集水器 Lv3 + 營養部 Lv3｜耗時 2 天	消耗 2 糖 + 純淨水釀造私酒（Moonshine），供賣錢或抽獎。
        Scav 寶箱	需 情報中心 Lv2｜耗時 3.3 天	投入盧布或私酒進行「抽獎」，有機會開出高價值鑰匙與任務物品。
        儀式圈 (Cultist Circle)	需 安保 Lv1｜耗時 1 小時	獻祭物品進行神秘儀式，機率換取任務所需物品或稀有裝備。
        聖誕樹 (Christmas Tree)	活動限時設施（無常駐前置）	收集活動裝飾球製作沙拉、威士忌、煙花等特殊物資。
        倉庫 (Stash)	無前置（隨版本與等級逐步擴建）	儲存空間從最基礎的 10×30 擴充至 10×68（共 4 級）。
        靶場 (Shooting Range)	需 照明 Lv1｜耗時 1 小時	免費試槍不消耗子彈與耐久（也不會增加後坐力技能經驗）。
        武器架 (Weapon Rack)	需 照明 Lv3 + 倉庫 Lv2｜耗時 12 小時	額外儲存與展示槍械，節省主倉庫空間。
        裝備架 (Gear Rack)	需 易碎牆 Lv6 + 照明 Lv2｜耗時 6 小時	額外儲存與展示整套護甲、胸掛與頭盔。
        榮耀展櫃 (Hall of Fame)	需 易碎牆 Lv6 + 照明 Lv2	擺放戰利品與狗牌，根據狗牌等級提供戰鬥類技能經驗加成。

        - maps
            🗺️ 全部地图清单
                ‌海关（Customs）‌：10–12 人，35 分钟，4 个 Boss。
                ‌工厂（Factory）‌：7–8 人，20 分钟，1 个 Boss。
                ‌夜工厂（Night Factory）‌：5–6 人，25 分钟，2 个 Boss。
                ‌立交桥（Interchange）‌：11–15 人，40 分钟，2 个 Boss。
                ‌灯塔（Lighthouse）‌：10–12 人，40 分钟，4 个 Boss。
                ‌森林（Woods）‌：常规地图，Boss 为 Shturman。
                ‌储备站（Reserve）‌：常规地图，Boss 为 Glukhar。
                ‌海岸线（Shoreline）‌：常规地图，Boss 为 Sanitar。
                ‌实验室（The Lab）‌：需门禁卡进入，保险无效。
                ‌街区（Streets of Tarkov）‌：城市巷战图，Boss 为 Kaban。
                ‌归零地（Ground Zero）‌：9–10 人，30 分钟，0 个 Boss。
                ‌归零地 21+（Ground Zero 21）‌：9–12 人，30 分钟，1 个 Boss。
                ‌破冰船（Icebreaker）‌：1–3 人，50 分钟，5 个 Boss。
                ‌迷宫（The Labyrinth）‌：保险无效，不返还装备。
                ‌终点站（Terminal）‌：较新地图，含独立撤离点与任务。
                ‌藏身处物品图（Hideout items to keep）‌：非战局地图，是交互式收集参考图。
            - spaw
            - extraction
            - buildins
        - ai
            🎯 常规 AI 与玩家
                ‌Scav‌：本地武装暴徒，AI 操控，‌部分有 500+ 血和四级甲‌，开局 15 分钟后玩家 Scav 分批入场。
                ‌PMC（PMCbot）‌：PvE 模式专属，装备与等级阵营匹配，‌优先攻击 Scav 目标‌。
            ⚔️ 精英 AI 单位
                ‌Raider（掠夺者）‌：出没实验室、储备站，‌制式军用装备、会绕侧、反应快‌，击杀不扣声望。
                ‌Rogue（叛变者）‌：灯塔专属，美式装备‌外形最像 PMC‌，驻守山间别墅区，会用固定火力。
                ‌邪教徒（Sectant）‌：夜间出现，‌静默接近、偏好冷兵器‌，祭司带队，击杀不扣声望。
                ‌叛徒 Scav（Traitor）‌：外观与普通 Scav 无差别，‌行为异常‌，需靠动作识别。
            👑 Boss 与护卫
                ‌Boss 护卫‌：与 Boss 同套装备配色、成组出现，‌紧贴 Boss 交替掩护‌，击杀扣大量 Scav 声望。
                ‌神教牧师（Priest）‌：夜间工厂 2%、海关 20%、树林 20%、海岸线 15%，‌带 2–4 名神教战士‌。
                ‌大烟袋（Big Pipe）‌：海关、树林、海岸线、灯塔各 40%，随从为骑士与鹰眼，‌持 40mm 榴弹发射器‌。
                ‌鸟眼（Birdseye）‌：与大烟袋同图同概率，随从为骑士和大烟袋。
                ‌Zyryachi、Knight 等‌：视野更宽、反应更快，‌维持强敌定位‌。
            🧠 AI 行为机制
                ‌三状态循环‌：待机 → 警戒 → 锁定，‌待机时只打视野内目标‌，可绕侧偷袭。
                ‌命中率累积‌：发现玩家后持续警戒，‌时间越久命中率越高‌，躲掩体也会被预瞄。
                ‌难度差异‌：困难以上 AI 换 AK 系与 7.62×39 弹，‌200 米爆头、三人以上包抄‌。
                ‌9 月削弱‌：超 15 秒未发现玩家不再瞄头，‌首次发现瞄准时间延长‌。
        
- insurence