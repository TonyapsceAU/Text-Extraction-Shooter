import "./styles.css";
import items from "../data/items.json";
import maps from "../data/maps.json";
import lootTables from "../data/lootTables.json";
import enemyTemplates from "../data/enemies.json";
import { SaveManager } from "./saveManager.js";
import { GamePhase, GameStateMachine } from "./stateMachine.js";

const saveManager = new SaveManager();
const persisted = saveManager.load();
const machine = new GameStateMachine();
const map = maps[0];
const scavenger = enemyTemplates.find((enemy) => enemy.id === "scavenger") ?? enemyTemplates[0];
const bandage = items.find((item) => item.id === "bandage");
const BACKPACK_CAPACITY = 5;
const SAFE_CONTAINER_CAPACITY = 1;
const equipment = [
  ["Earpiece", "空"], ["Helmet", "空"], ["Face Cover", "空"], ["Eyewear", "空"],
  ["Armor Vest", "空"], ["Primary / Sling", "制式步槍"], ["Pistol / Holster", "空"], ["Melee", "空"]
];

const state = {
  ...persisted,
  backpack: Array.isArray(persisted.backpack) ? persisted.backpack : [],
  safeBox: Array.isArray(persisted.safeBox) ? persisted.safeBox.slice(0, SAFE_CONTAINER_CAPACITY) : [],
  stash: Array.isArray(persisted.stash) ? persisted.stash : [],
  phase: machine.phase,
  hideoutTab: "loadout",
  deployTab: "map",
  buildingIndex: 0,
  noise: 0,
  extractTurnsLeft: 0,
  enemy: null,
  raidBag: [],
  raidResult: null,
  searchedLootPoints: []
};

function log(message, cls = "") {
  const el = document.querySelector("#log");
  const row = document.createElement("div");
  if (cls) row.className = cls;
  row.textContent = message;
  el.appendChild(row);
  el.scrollTop = el.scrollHeight;
}

function weightedLoot(tableId) {
  const table = lootTables.tables.find((entry) => entry.id === tableId);
  if (!table?.entries?.length) return null;
  const totalWeight = table.entries.reduce((sum, entry) => sum + entry.weight, 0);
  if (totalWeight <= 0) return null;
  const roll = Math.random() * totalWeight;
  let cursor = 0;
  for (const entry of table.entries) {
    cursor += entry.weight;
    if (roll < cursor) {
      const item = items.find((candidate) => candidate.id === entry.itemId);
      return item ? structuredClone(item) : null;
    }
  }
  return null;
}

function spawnEnemy() {
  return { ...scavenger, hp: scavenger.maxHp };
}

function persistHideout() {
  saveManager.save({
    credits: state.credits,
    hp: state.hp,
    maxHp: state.maxHp,
    backpack: state.backpack,
    safeBox: state.safeBox,
    stash: state.stash
  });
}

function setPhase(phase) {
  machine.transition(phase);
  state.phase = machine.phase;
}

function setHideoutTab(tab) {
  state.hideoutTab = tab;
  document.querySelectorAll("[data-hideout-tab]").forEach((button) => {
    button.classList.toggle("active", button.dataset.hideoutTab === tab);
    button.setAttribute("aria-selected", String(button.dataset.hideoutTab === tab));
  });
  document.querySelector("#loadoutTab").hidden = tab !== "loadout";
  document.querySelector("#deployTab").hidden = tab !== "deploy";
  renderHideout();
}

function setDeployTab(tab) {
  state.deployTab = tab;
  document.querySelectorAll("[data-deploy-tab]").forEach((button) => {
    button.classList.toggle("active", button.dataset.deployTab === tab);
    button.setAttribute("aria-selected", String(button.dataset.deployTab === tab));
  });
  document.querySelector("#mapPreview").hidden = tab !== "map";
  document.querySelector("#preflightPreview").hidden = tab !== "preflight";
}

function deploy() {
  if (state.backpack.length > BACKPACK_CAPACITY) {
    log("部署取消：背包超過容量限制。", "tag-danger");
    return;
  }
  setPhase(GamePhase.IN_RAID);
  state.hp = state.maxHp;
  state.buildingIndex = 0;
  state.noise = map.baseNoise;
  state.raidBag = state.backpack.splice(0, BACKPACK_CAPACITY);
  if (bandage && state.raidBag.length < BACKPACK_CAPACITY && !state.raidBag.some((item) => item.id === bandage.id)) {
    state.raidBag.push(structuredClone(bandage));
  }
  state.searchedLootPoints = [];
  state.enemy = null;
  state.raidResult = null;
  state.extractTurnsLeft = 0;
  clearLog();
  const spawn = map.spawnPoints[Math.floor(Math.random() * map.spawnPoints.length)];
  log(`=== DEPLOY：${map.name} ===`, "tag-ok");
  log(`出生位置：${spawn}。裝備確認完成，制式步槍已就緒。`);
  persistHideout();
  render();
}

function clearLog() {
  document.querySelector("#log").replaceChildren();
}

function enemyTurn() {
  if (!state.enemy || state.enemy.hp <= 0) return;
  const hitChance = Math.min(0.85, state.enemy.accuracy + state.noise * 0.003);
  if (Math.random() < hitChance) {
    state.hp = Math.max(0, state.hp - state.enemy.damage);
    log(`${state.enemy.name} 命中你，造成 ${state.enemy.damage} 傷害。`, "tag-danger");
  } else {
    log(`${state.enemy.name} 開火偏出，你躲在掩體後。`);
  }
  if (state.hp <= 0) finishRaid(false);
}

function finishRaid(extracted) {
  if (state.phase === GamePhase.RAID_RESULT) return;
  const carried = [...state.raidBag];
  const protectedItems = [...state.safeBox];
  if (extracted) {
    const gained = carried.reduce((sum, item) => sum + (item.value ?? 0), 0);
    state.stash.push(...carried);
    state.raidResult = {
      extracted: true,
      gained,
      carried,
      lost: [],
      protected: protectedItems
    };
  } else {
    state.raidResult = {
      extracted: false,
      gained: 0,
      carried: [],
      lost: carried,
      protected: protectedItems
    };
  }
  state.raidBag = [];
  state.enemy = null;
  setPhase(GamePhase.RAID_RESULT);
  persistHideout();
  log(extracted ? "撤離成功。" : "你陣亡了（KIA）。背包物資遺失，安全箱物資保留。", extracted ? "tag-ok" : "tag-danger");
  render();
}

function fireShot(aimed) {
  if (!state.enemy) return;
  state.noise += aimed ? 20 : 32;
  if (Math.random() < (aimed ? 0.84 : 0.68)) {
    const damage = aimed ? 38 : 26;
    state.enemy.hp = Math.max(0, state.enemy.hp - damage);
    log(`你${aimed ? "瞄準點射" : "快速射擊"}命中 ${state.enemy.name}（-${damage} HP）。`, "tag-ok");
  } else {
    log(`射擊未命中 ${state.enemy.name}。`, "tag-warn");
  }
  if (state.enemy.hp <= 0) {
    const drop = weightedLoot(state.enemy.lootTable);
    if (drop && state.raidBag.length < BACKPACK_CAPACITY) state.raidBag.push(drop);
    const dropMessage = drop
      ? state.raidBag.includes(drop) ? ` 撿到：${drop.name}。` : ` 背包已滿，未能拾取 ${drop.name}。`
      : "";
    log(`${state.enemy.name} 已清除。${dropMessage}`, "tag-ok");
    state.enemy = null;
  } else {
    enemyTurn();
  }
  render();
}

function lootRoom() {
  const point = map.lootPoints.find((lootPoint) => lootPoint.buildingId === currentBuilding().id);
  if (!point || state.searchedLootPoints.includes(point.id)) return;
  if (state.raidBag.length >= BACKPACK_CAPACITY) {
    log("背包已滿，先將物品放入安全箱或前往下一個建築。", "tag-warn");
    return;
  }
  state.searchedLootPoints.push(point.id);
  state.noise += 18;
  const item = weightedLoot(point.lootTable);
  if (item) state.raidBag.push(item);
  log(`${point.name}搜刮完成：${item?.name ?? "沒有找到物資"}（噪音 +18）。`);
  if (Math.random() < Math.min(0.85, 0.3 + state.noise * 0.003)) {
    state.enemy = spawnEnemy();
    log(`翻找引來了 ${state.enemy.name}！`, "tag-warn");
  }
  render();
}

function currentBuilding() {
  return map.buildings[state.buildingIndex];
}

function advanceBuilding() {
  if (state.buildingIndex < map.buildings.length - 1) {
    state.buildingIndex += 1;
    state.noise = Math.max(0, state.noise - 10);
    log(`抵達：${currentBuilding().name}（區域 ${state.buildingIndex + 1}/${map.buildings.length}）。`);
    if (Math.random() < 0.45) {
      state.enemy = spawnEnemy();
      log(`前方出現 ${state.enemy.name}！`, "tag-warn");
    }
  } else {
    setPhase(GamePhase.EXTRACTING);
    state.extractTurnsLeft = map.extractTurns;
    const exit = map.exits[Math.floor(Math.random() * map.exits.length)];
    log(`抵達撤離點：${exit}！需撐過 ${state.extractTurnsLeft} 回合撤離倒數。`, "tag-ok");
    if (Math.random() < 0.55) {
      state.enemy = spawnEnemy();
      log(`撤離點遭到 ${state.enemy.name} 伏擊！`, "tag-danger");
    }
  }
  render();
}

function holdExtract() {
  if (state.enemy) enemyTurn();
  if (state.phase !== GamePhase.EXTRACTING) return;
  state.extractTurnsLeft -= 1;
  log(`撤離信標充能中… 剩餘 ${Math.max(0, state.extractTurnsLeft)} 回合。`);
  if (state.extractTurnsLeft <= 0) finishRaid(true);
  else render();
}

function moveToSafeBox(index) {
  if (state.safeBox.length >= SAFE_CONTAINER_CAPACITY || !state.raidBag[index]) return;
  const [item] = state.raidBag.splice(index, 1);
  state.safeBox.push(item);
  log(`${item.name} 已放入安全箱；陣亡時仍會保留。`, "tag-ok");
  render();
}

function useBandage(index) {
  const item = state.raidBag[index];
  if (!item?.heal || state.hp >= state.maxHp) return;
  const healed = Math.min(item.heal, state.maxHp - state.hp);
  state.hp += healed;
  state.raidBag.splice(index, 1);
  log(`使用${item.name}，恢復 ${healed} HP。`, "tag-ok");
  if (state.enemy) enemyTurn();
  if (state.phase !== GamePhase.RAID_RESULT) render();
}

function stashItem(index) {
  const [item] = state.stash.splice(index, 1);
  if (!item) return;
  state.credits += item.value ?? 0;
  log(`出售 ${item.name}，收入 $${item.value ?? 0}。`, "tag-ok");
  persistHideout();
  render();
}

function takeFromStash(index) {
  if (state.backpack.length >= BACKPACK_CAPACITY) {
    log("背包已滿，無法從倉庫取出物品。", "tag-warn");
    return;
  }
  const [item] = state.stash.splice(index, 1);
  if (!item) return;
  state.backpack.push(item);
  persistHideout();
  render();
}

function storeBackpackItem(index) {
  const [item] = state.backpack.splice(index, 1);
  if (!item) return;
  state.stash.push(item);
  persistHideout();
  render();
}

function storeAllBackpack() {
  if (!state.backpack.length) return;
  state.stash.push(...state.backpack.splice(0));
  persistHideout();
  render();
}

function moveSafeBoxToStash() {
  if (!state.safeBox.length) return;
  state.stash.push(state.safeBox.shift());
  persistHideout();
  render();
}

function sellSafeBoxItem() {
  const [item] = state.safeBox.splice(0, 1);
  if (!item) return;
  state.credits += item.value ?? 0;
  persistHideout();
  render();
}

function returnToHideout() {
  setPhase(GamePhase.HIDEOUT);
  state.buildingIndex = 0;
  state.noise = 0;
  state.extractTurnsLeft = 0;
  state.enemy = null;
  state.raidBag = [];
  state.hideoutTab = "loadout";
  persistHideout();
  render();
}

function downloadSave() {
  persistHideout();
  const blob = new Blob([saveManager.exportJson(saveManager.load())], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "dead-drop-save.json";
  link.click();
  URL.revokeObjectURL(url);
  document.querySelector(".menu-wrap").open = false;
}

async function importSave(file) {
  if (!file) return;
  try {
    const imported = saveManager.importJson(await file.text());
    state.credits = imported.credits;
    state.hp = imported.maxHp;
    state.maxHp = imported.maxHp;
    state.backpack = imported.backpack.slice(0, BACKPACK_CAPACITY);
    state.safeBox = imported.safeBox.slice(0, SAFE_CONTAINER_CAPACITY);
    state.stash = imported.stash;
    machine.reset(GamePhase.HIDEOUT);
    state.phase = machine.phase;
    state.buildingIndex = 0;
    state.noise = 0;
    state.extractTurnsLeft = 0;
    state.raidBag = [];
    state.enemy = null;
    state.raidResult = null;
    state.hideoutTab = "loadout";
    persistHideout();
    log("存檔匯入成功。", "tag-ok");
  } catch (error) {
    log(`存檔匯入失敗：${error.message}`, "tag-danger");
  }
  document.querySelector(".menu-wrap").open = false;
  render();
}

function makeButton(label, handler, { disabled = false, className = "small-button" } = {}) {
  const button = document.createElement("button");
  button.className = className;
  button.textContent = label;
  button.disabled = disabled;
  button.onclick = handler;
  return button;
}

function itemRow(item, actions = []) {
  const row = document.createElement("div");
  row.className = "item-row";
  const name = document.createElement("span");
  name.className = "item-name";
  name.textContent = item.name;
  const meta = document.createElement("span");
  meta.className = "item-meta";
  meta.textContent = `$${item.value ?? 0}`;
  row.append(name, meta);
  if (actions.length) {
    const buttons = document.createElement("span");
    buttons.className = "item-actions";
    actions.forEach(({ label, handler, disabled }) => buttons.append(makeButton(label, handler, { disabled })));
    row.append(buttons);
  }
  return row;
}

function renderLoadout() {
  const character = document.querySelector("#loadoutCharacter");
  const weight = calculateWeight(state.backpack) + calculateWeight(state.safeBox) + 3.2;
  character.replaceChildren();
  character.append(metricGrid([["TOTAL HP", `${state.maxHp} / ${state.maxHp}`], ["TOTAL WEIGHT", `${weight.toFixed(1)} kg`]]));
  appendSectionLabel(character, "BASIC EQUIPMENT");
  const equipmentList = document.createElement("div");
  equipmentList.className = "equipment-list";
  equipment.forEach(([slot, value]) => {
    const row = document.createElement("div");
    row.className = "equipment-row";
    const slotLabel = document.createElement("span");
    const slotValue = document.createElement("strong");
    slotLabel.textContent = slot;
    slotValue.textContent = value;
    row.append(slotLabel, slotValue);
    equipmentList.append(row);
  });
  character.append(equipmentList);

  const inventory = document.querySelector("#loadoutInventory");
  inventory.replaceChildren();
  inventory.append(inventoryGroup("Backpack", state.backpack, `${state.backpack.length}/${BACKPACK_CAPACITY} slots`, (item, index) => [
    { label: "存入倉庫", handler: () => storeBackpackItem(index) }
  ]));
  inventory.append(inventoryGroup("Safe Container", state.safeBox, `${state.safeBox.length}/${SAFE_CONTAINER_CAPACITY} slot`, (item) => [
    { label: "轉入倉庫", handler: moveSafeBoxToStash },
    { label: "出售", handler: sellSafeBoxItem }
  ]));
}

function renderStorage() {
  const container = document.querySelector("#hideoutStorage");
  container.replaceChildren();
  const group = document.createElement("div");
  group.className = "inventory-group";
  const heading = document.createElement("div");
  heading.className = "inventory-group-heading";
  const title = document.createElement("span");
  const count = document.createElement("small");
  title.textContent = "Stash";
  count.textContent = `${state.stash.length} 件`;
  heading.append(title, count);
  group.append(heading);
  const list = document.createElement("div");
  list.className = "item-list";
  if (!state.stash.length) list.textContent = "倉庫尚無戰利品";
  state.stash.forEach((item, index) => list.append(itemRow(item, [
    { label: "取出", handler: () => takeFromStash(index), disabled: state.backpack.length >= BACKPACK_CAPACITY },
    { label: "出售", handler: () => stashItem(index) }
  ])));
  group.append(list);
  container.append(group);
  container.append(makeButton("存入全部背包物品", storeAllBackpack, {
    disabled: state.backpack.length === 0
  }));
  const footer = document.createElement("div");
  footer.className = "storage-footer";
  footer.innerHTML = `<span>Funds</span><strong>$${state.credits}</strong>`;
  container.append(footer);
}

function renderDeploy() {
  const mapPreview = document.querySelector("#mapPreview");
  mapPreview.replaceChildren();
  const content = document.createElement("div");
  content.className = "deploy-content";
  const route = document.createElement("section");
  route.className = "map-card";
  const routeTitle = document.createElement("h3");
  routeTitle.textContent = map.name;
  const routeInfo = document.createElement("p");
  routeInfo.className = "map-caption";
  routeInfo.textContent = `${map.risk.toUpperCase()} RISK · ${map.buildings.length} 個建築節點`;
  const routeList = document.createElement("div");
  routeList.className = "route-list";
  map.spawnPoints.forEach((spawn, index) => {
    const row = document.createElement("div");
    row.className = `route-row${index === 0 ? " active" : ""}`;
    row.innerHTML = `<span>${index === 0 ? "◉" : "○"} 出生點</span><strong></strong>`;
    row.querySelector("strong").textContent = spawn;
    routeList.append(row);
  });
  map.exits.forEach((exit) => {
    const row = document.createElement("div");
    row.className = "route-row exit-row";
    row.innerHTML = "<span>⚑ 撤離點</span><strong></strong>";
    row.querySelector("strong").textContent = exit;
    routeList.append(row);
  });
  route.append(routeTitle, routeInfo, routeList);
  const summary = document.createElement("section");
  summary.className = "map-card";
  summary.innerHTML = `<h3>Mission Intel</h3><p class="map-caption">依序穿越 ${map.buildings.length} 個建築節點。最後抵達撤離點後，守住倒數即可帶回未上鎖物品。</p><div class="exit-marker">撤離倒數：${map.extractTurns} 回合</div>`;
  content.append(route, summary);
  mapPreview.append(content);

  const preflight = document.querySelector("#preflightPreview");
  preflight.replaceChildren();
  const card = document.createElement("section");
  card.className = "map-card preflight-card";
  card.innerHTML = "<h3>部署檢查</h3>";
  const checklist = document.createElement("ul");
  checklist.className = "preflight-list";
  const lines = [
    ["武器", "制式步槍"],
    ["背包", `${state.backpack.length}/${BACKPACK_CAPACITY} 格`],
    ["安全箱", `${state.safeBox.length}/${SAFE_CONTAINER_CAPACITY} 格（陣亡保留）`],
    ["預計噪音基線", `${map.baseNoise}`],
    ["撤離倒數", `${map.extractTurns} 回合`]
  ];
  lines.forEach(([label, value]) => {
    const row = document.createElement("li");
    const name = document.createElement("span");
    const data = document.createElement("strong");
    name.textContent = label;
    data.textContent = value;
    row.append(name, data);
    checklist.append(row);
  });
  card.append(checklist, makeButton("確認配裝並部署", deploy, { className: "primary-button" }));
  preflight.append(card);
}

function renderHideout() {
  renderLoadout();
  renderStorage();
  renderDeploy();
}

function renderRaidMap() {
  const container = document.querySelector("#raidMap");
  container.replaceChildren();
  const list = document.createElement("div");
  map.buildings.forEach((building, index) => {
    const node = document.createElement("div");
    node.className = `route-node${index < state.buildingIndex ? " done" : ""}${index === state.buildingIndex ? " current" : ""}`;
    node.innerHTML = `<span class="node-marker"></span><span><strong></strong>${building.type === "indoor" ? "室內" : "戶外"}${map.lootPoints.some((point) => point.buildingId === building.id) ? " · 搜刮點" : ""}</span>`;
    node.querySelector("strong").textContent = `${index + 1}. ${building.name}`;
    list.append(node);
  });
  const exit = document.createElement("div");
  exit.className = "exit-marker";
  exit.textContent = `撤離點：${map.exits.join(" / ")} · ${state.phase === GamePhase.EXTRACTING ? `倒數 ${state.extractTurnsLeft} 回合` : "路線終點"}`;
  container.append(list, exit);
}

function renderRaidInventory() {
  const inventory = document.querySelector("#raidInventory");
  inventory.replaceChildren();
  const heading = document.createElement("div");
  heading.className = "inventory-group-heading";
  heading.innerHTML = `<span>Backpack</span><small>${state.raidBag.length}/${BACKPACK_CAPACITY}</small>`;
  inventory.append(heading);
  const bag = document.createElement("div");
  bag.className = "item-list";
  if (!state.raidBag.length) bag.textContent = "空";
  state.raidBag.forEach((item, index) => {
    const actions = [];
    if (item.heal) actions.push({ label: "使用", handler: () => useBandage(index), disabled: state.hp >= state.maxHp });
    actions.push({ label: "入箱", handler: () => moveToSafeBox(index), disabled: state.safeBox.length >= SAFE_CONTAINER_CAPACITY });
    bag.append(itemRow(item, actions));
  });
  inventory.append(bag);
  inventory.append(inventoryGroup("Safe Container", state.safeBox, `${state.safeBox.length}/${SAFE_CONTAINER_CAPACITY} slot`));
}

function renderRaid() {
  const currentLocation = state.phase === GamePhase.EXTRACTING ? "撤離點" : currentBuilding().name;
  document.querySelector("#locationView").textContent = currentLocation;
  document.querySelector("#raidStatus").innerHTML = `<span>HP <strong>${state.hp}/${state.maxHp}</strong></span><span>NOISE <strong>${state.noise}</strong></span><span>AREA <strong>${Math.min(state.buildingIndex + 1, map.buildings.length)}/${map.buildings.length}</strong></span>`;
  document.querySelector("#raidCharacter").replaceChildren(
    statusMetric("Total HP", state.hp, state.maxHp),
    statusMetric("Noise", state.noise, 100)
  );
  renderRaidMap();
  renderRaidInventory();
  renderRaidActions();
}

function renderRaidActions() {
  const actions = document.querySelector("#actions");
  actions.replaceChildren();
  if (state.phase === GamePhase.IN_RAID) {
    if (state.enemy) {
      actions.append(makeButton("快速射擊", () => fireShot(false), { className: "primary-button" }));
      actions.append(makeButton("瞄準點射", () => fireShot(true)));
    } else {
      const point = map.lootPoints.find((entry) => entry.buildingId === currentBuilding().id);
      const searched = point && state.searchedLootPoints.includes(point.id);
      actions.append(makeButton(searched ? "已搜刮" : "搜刮建築", lootRoom, { disabled: searched || !point || state.raidBag.length >= BACKPACK_CAPACITY, className: "primary-button" }));
      actions.append(makeButton(state.buildingIndex < map.buildings.length - 1 ? "前往下一建築" : "前往撤離點", advanceBuilding));
    }
  } else if (state.phase === GamePhase.EXTRACTING) {
    if (state.enemy) actions.append(makeButton("瞄準點射", () => fireShot(true), { className: "primary-button" }));
    actions.append(makeButton("固守撤離倒數", holdExtract, { className: "primary-button" }));
  }
}

function renderResult() {
  const result = state.raidResult;
  if (!result) return;
  const shell = document.querySelector(".result-shell");
  shell.classList.toggle("kia", !result.extracted);
  document.querySelector("#resultEmblem").textContent = result.extracted ? "✓" : "×";
  document.querySelector("#resultTitle").textContent = result.extracted ? "EXTRACTION SUCCESS" : "KILLED IN ACTION";
  document.querySelector("#resultSummary").textContent = result.extracted
    ? `成功自 ${map.name} 撤離，帶回物資估值 $${result.gained}。`
    : `你在 ${currentBuilding().name} 陣亡。安全箱內物資已保留。`;
  const gains = document.querySelector("#resultGains");
  gains.replaceChildren();
  if (result.extracted && result.carried.length) result.carried.forEach((item) => gains.append(textLine(`${item.name} · $${item.value ?? 0}`)));
  else gains.append(textLine(result.extracted ? "未帶回戰利品" : `安全箱保留：${result.protected.map((item) => item.name).join("、") || "無"}`));
  const losses = document.querySelector("#resultLosses");
  losses.replaceChildren();
  if (result.lost.length) result.lost.forEach((item) => losses.append(textLine(`${item.name} · $${item.value ?? 0}`)));
  else losses.append(textLine(result.extracted ? "無物品遺失" : "背包為空，沒有額外損失"));
}

function render() {
  document.querySelector("#hud").innerHTML = `<span>階段 <strong>${state.phase}</strong></span><span>Funds <strong>$${state.credits}</strong></span>`;
  document.querySelector("#hideoutView").hidden = state.phase !== GamePhase.HIDEOUT;
  document.querySelector("#raidView").hidden = state.phase !== GamePhase.IN_RAID && state.phase !== GamePhase.EXTRACTING;
  document.querySelector("#resultView").hidden = state.phase !== GamePhase.RAID_RESULT;
  if (state.phase === GamePhase.HIDEOUT) renderHideout();
  if (state.phase === GamePhase.IN_RAID || state.phase === GamePhase.EXTRACTING) renderRaid();
  if (state.phase === GamePhase.RAID_RESULT) renderResult();
}

function calculateWeight(itemsInBag) {
  return itemsInBag.reduce((sum, item) => sum + (item.weight ?? (item.category === "medical" ? 0.2 : 0.5)), 0);
}

function metricGrid(metrics) {
  const grid = document.createElement("div");
  grid.className = "metric-grid";
  metrics.forEach(([label, value]) => {
    const card = document.createElement("div");
    card.className = "metric-card";
    card.innerHTML = "<small></small><strong></strong>";
    card.querySelector("small").textContent = label;
    card.querySelector("strong").textContent = value;
    grid.append(card);
  });
  return grid;
}

function statusMetric(label, current, max) {
  const wrapper = document.createElement("div");
  wrapper.className = "status-metric";
  const copy = document.createElement("div");
  copy.className = "status-copy";
  copy.innerHTML = "<span></span><strong></strong>";
  copy.querySelector("span").textContent = label;
  copy.querySelector("strong").textContent = label === "Total HP" ? `${current}/${max}` : current;
  const bar = document.createElement("div");
  bar.className = "status-bar";
  const fill = document.createElement("span");
  fill.style.width = `${Math.max(0, Math.min(100, max ? current / max * 100 : current))}%`;
  bar.append(fill);
  wrapper.append(copy, bar);
  return wrapper;
}

function inventoryGroup(title, entries, count, actionsForItem = null) {
  const group = document.createElement("section");
  group.className = "inventory-group";
  const heading = document.createElement("div");
  heading.className = "inventory-group-heading";
  heading.innerHTML = "<span></span><small></small>";
  heading.querySelector("span").textContent = title;
  heading.querySelector("small").textContent = count;
  const list = document.createElement("div");
  list.className = "item-list";
  if (!entries.length) list.textContent = "空";
  entries.forEach((item, index) => list.append(itemRow(item, actionsForItem?.(item, index) ?? [])));
  group.append(heading, list);
  return group;
}

function appendSectionLabel(parent, text) {
  const label = document.createElement("div");
  label.className = "section-label";
  label.textContent = text;
  parent.append(label);
}

function textLine(text) {
  const line = document.createElement("div");
  line.textContent = text;
  return line;
}

document.querySelectorAll("[data-hideout-tab]").forEach((button) => {
  button.addEventListener("click", () => setHideoutTab(button.dataset.hideoutTab));
});
document.querySelectorAll("[data-deploy-tab]").forEach((button) => {
  button.addEventListener("click", () => setDeployTab(button.dataset.deployTab));
});
document.querySelector("#backToHideout").addEventListener("click", returnToHideout);
document.querySelector("#exportSave").addEventListener("click", downloadSave);
document.querySelector("#importSave").addEventListener("click", () => document.querySelector("#importFile").click());
document.querySelector("#importFile").addEventListener("change", (event) => importSave(event.target.files[0]));

render();
