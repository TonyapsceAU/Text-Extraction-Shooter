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
const BACKPACK_CAPACITY = 5;

const state = {
  ...persisted,
  phase: machine.phase,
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
  const roll = Math.random() * table.entries.reduce((sum, entry) => sum + entry.weight, 0);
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
    safeBox: state.safeBox,
    stash: state.stash
  });
}

function setPhase(phase) {
  machine.transition(phase);
  state.phase = machine.phase;
}

function deploy() {
  setPhase(GamePhase.IN_RAID);
  state.hp = state.maxHp;
  state.buildingIndex = 0;
  state.noise = map.baseNoise;
  state.raidBag = [structuredClone(items.find((item) => item.id === "bandage"))].filter(Boolean);
  state.searchedLootPoints = [];
  state.enemy = null;
  state.raidResult = null;
  const spawn = map.spawnPoints[Math.floor(Math.random() * map.spawnPoints.length)];
  log(`=== 部署進入：${map.name} ===`, "tag-ok");
  log(`出生位置：${spawn}。配裝：制式步槍、止血繃帶 1 個（背包 ${BACKPACK_CAPACITY} 格）。`);
  render();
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
  if (extracted) {
    const gained = state.raidBag.reduce((sum, item) => sum + item.value, 0);
    state.stash.push(...state.raidBag);
    state.raidResult = { extracted: true, gained, lost: 0, items: state.raidBag.map((item) => item.name) };
  } else {
    state.raidResult = { extracted: false, gained: 0, lost: state.raidBag.length, items: state.raidBag.map((item) => item.name) };
  }
  state.raidBag = [];
  state.enemy = null;
  setPhase(GamePhase.RAID_RESULT);
  persistHideout();
  log(extracted ? "撤離成功。" : "你陣亡了（KIA）。戰利品遺失，保險箱物資保留。", extracted ? "tag-ok" : "tag-danger");
  render();
}

function fireShot(aimed) {
  if (!state.enemy) return;
  state.noise += aimed ? 20 : 32;
  if (Math.random() < (aimed ? 0.84 : 0.68)) {
    const damage = aimed ? 38 : 26;
    state.enemy.hp = Math.max(0, state.enemy.hp - damage);
    log(`你${aimed ? "精準點射" : "快速射擊"}命中 ${state.enemy.name}（-${damage} HP）。`, "tag-ok");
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
    log("背包已滿，先整理物資或前往下一個建築。", "tag-warn");
    return;
  }
  state.searchedLootPoints.push(point.id);
  state.noise += 18;
  const item = weightedLoot(point.lootTable);
  if (item) state.raidBag.push(item);
  log(`${point.name}搜刮完成：${item?.name ?? "沒有找到物資"}（噪音 +18）。`);
  if (Math.random() < 0.3 + state.noise * 0.003) {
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
  if (state.phase !== GamePhase.EXTRACTING) return render();
  state.extractTurnsLeft -= 1;
  log(`撤離信標充能中… 剩餘 ${Math.max(0, state.extractTurnsLeft)} 回合。`);
  if (state.extractTurnsLeft <= 0) finishRaid(true);
  render();
}

function moveToSafeBox(index) {
  if (state.safeBox.length >= 1 || !state.raidBag[index]) return;
  state.safeBox.push(state.raidBag.splice(index, 1)[0]);
  log("已將 1 件物品放入保險箱；陣亡時仍會保留。", "tag-ok");
  render();
}

function useBandage(index) {
  const bandage = state.raidBag[index];
  if (!bandage?.heal || state.hp >= state.maxHp) return;
  const healed = Math.min(bandage.heal, state.maxHp - state.hp);
  state.hp += healed;
  state.raidBag.splice(index, 1);
  log(`使用止血繃帶，恢復 ${healed} HP。`, "tag-ok");
  if (state.enemy) enemyTurn();
  render();
}

function sellStashItem(index) {
  const [item] = state.stash.splice(index, 1);
  if (!item) return;
  state.credits += item.value;
  log(`出售 ${item.name}，收入 $${item.value}。`, "tag-ok");
  persistHideout();
  render();
}

function moveSafeBoxToStash() {
  if (!state.safeBox.length) return;
  const item = state.safeBox.shift();
  state.stash.push(item);
  log(`${item.name} 已從保險箱轉入倉庫。`, "tag-ok");
  persistHideout();
  render();
}

function sellSafeBoxItem() {
  const [item] = state.safeBox.splice(0, 1);
  if (!item) return;
  state.credits += item.value;
  log(`出售保險箱物品 ${item.name}，收入 $${item.value}。`, "tag-ok");
  persistHideout();
  render();
}

function returnToHideout() {
  setPhase(GamePhase.HIDEOUT);
  state.buildingIndex = 0;
  state.noise = 0;
  state.extractTurnsLeft = 0;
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
}

async function importSave(file) {
  if (!file) return;
  try {
    const imported = saveManager.importJson(await file.text());
    saveManager.save(imported);
    state.credits = imported.credits;
    state.hp = imported.maxHp;
    state.maxHp = imported.maxHp;
    state.safeBox = imported.safeBox.slice(0, 1);
    state.stash = imported.stash;
    machine.reset(GamePhase.HIDEOUT);
    state.phase = machine.phase;
    state.buildingIndex = 0;
    state.noise = 0;
    state.extractTurnsLeft = 0;
    state.raidBag = [];
    state.enemy = null;
    state.raidResult = null;
    persistHideout();
    log("存檔匯入成功。", "tag-ok");
  } catch (error) {
    log(`存檔匯入失敗：${error.message}`, "tag-danger");
  }
  render();
}

function render() {
  const location = state.phase === GamePhase.IN_RAID ? currentBuilding().name : "—";
  const canManageStorage = state.phase === GamePhase.HIDEOUT || state.phase === GamePhase.RAID_RESULT;
  document.querySelector("#hud").innerHTML = `
    <span>階段：<strong>${state.phase}</strong></span>
    <span>HP：<strong>${state.hp}/${state.maxHp}</strong></span>
    <span>區域：<strong>${state.phase === GamePhase.IN_RAID ? `${state.buildingIndex + 1}/${map.buildings.length}` : "—"}</strong></span>
    <span>噪音：<strong>${state.noise}</strong></span>
    <span>資金：<strong>$${state.credits}</strong></span>
  `;
  const locationView = document.querySelector("#locationView");
  locationView.textContent = state.phase === GamePhase.IN_RAID
    ? `${location} · ${state.searchedLootPoints.length} / ${map.lootPoints.length} 搜刮點已搜索`
    : state.phase === GamePhase.EXTRACTING
      ? `撤離倒數：${state.extractTurnsLeft} 回合`
      : `地圖：${map.name} · ${map.buildings.length} 個建築節點`;

  const stashView = document.querySelector("#stashView");
  stashView.replaceChildren();
  const safeBoxSection = document.createElement("section");
  safeBoxSection.className = "inventory-section";
  safeBoxSection.innerHTML = "<strong>保險箱 <small>1 格</small></strong>";
  const safeBoxItems = document.createElement("div");
  safeBoxItems.className = "item-list";
  if (!state.safeBox.length) safeBoxItems.textContent = "空";
  state.safeBox.forEach((item) => {
    const row = document.createElement("div");
    row.className = "item-row";
    const label = document.createElement("span");
    label.textContent = `${item.name} · $${item.value}`;
    row.append(label);
    if (canManageStorage) row.append(makeSmallButton("轉入倉庫", moveSafeBoxToStash), makeSmallButton("出售", sellSafeBoxItem));
    safeBoxItems.append(row);
  });
  safeBoxSection.append(safeBoxItems);

  const raidSection = document.createElement("section");
  raidSection.className = "inventory-section";
  raidSection.innerHTML = `<strong>戰局背包 <small>${state.raidBag.length}/${BACKPACK_CAPACITY}</small></strong>`;
  const raidItems = document.createElement("div");
  raidItems.className = "item-list";
  if (!state.raidBag.length) raidItems.textContent = "空";
  state.raidBag.forEach((item, index) => {
    const row = document.createElement("div");
    row.className = "item-row";
    const label = document.createElement("span");
    label.textContent = `${item.name} · $${item.value}`;
    row.append(label);
    if (item.heal) row.append(makeSmallButton("使用", () => useBandage(index), state.hp >= state.maxHp));
    if (state.phase === GamePhase.IN_RAID || state.phase === GamePhase.EXTRACTING) {
      row.append(makeSmallButton("放保險箱", () => moveToSafeBox(index), state.safeBox.length >= 1));
    }
    raidItems.append(row);
  });
  raidSection.append(raidItems);

  const stashSection = document.createElement("section");
  stashSection.className = "inventory-section";
  stashSection.innerHTML = `<strong>倉庫 <small>${state.stash.length} 件 · $${state.credits}</small></strong>`;
  const stashItems = document.createElement("div");
  stashItems.className = "item-list";
  if (!state.stash.length) stashItems.textContent = "尚無戰利品";
  state.stash.forEach((item, index) => {
    const row = document.createElement("div");
    row.className = "item-row";
    const label = document.createElement("span");
    label.textContent = `${item.name} · $${item.value}`;
    row.append(label);
    if (canManageStorage) row.append(makeSmallButton("出售", () => sellStashItem(index)));
    stashItems.append(row);
  });
  stashSection.append(stashItems);
  stashView.append(safeBoxSection, raidSection, stashSection);

  const actions = document.querySelector("#actions");
  actions.innerHTML = "";
  const addButton = (label, handler, disabled = false) => {
    const button = document.createElement("button");
    button.textContent = label;
    button.onclick = handler;
    button.disabled = disabled;
    actions.appendChild(button);
  };

  if (state.phase === GamePhase.HIDEOUT) {
    addButton("部署進場", deploy);
  } else if (state.phase === GamePhase.IN_RAID) {
    if (state.enemy) {
      addButton("快速射擊", () => fireShot(false));
      addButton("瞄準點射", () => fireShot(true));
    } else {
      const lootPoint = map.lootPoints.find((point) => point.buildingId === currentBuilding().id);
      const alreadySearched = lootPoint && state.searchedLootPoints.includes(lootPoint.id);
      addButton(alreadySearched ? "此處已搜刮" : "搜刮建築", lootRoom, alreadySearched || state.raidBag.length >= BACKPACK_CAPACITY);
      addButton(state.buildingIndex < map.buildings.length - 1 ? "前往下一建築" : "前往撤離點", advanceBuilding);
    }
  } else if (state.phase === GamePhase.EXTRACTING) {
    if (state.enemy) addButton("壓制敵人", () => fireShot(true));
    addButton("固守撤離倒數", holdExtract);
  } else if (state.phase === GamePhase.RAID_RESULT) {
    addButton("返回藏身處", returnToHideout);
  }
  document.querySelector("#resultView").textContent = state.raidResult
    ? state.raidResult.extracted
      ? `撤離成功 · 帶回估值 $${state.raidResult.gained} · 戰利品：${state.raidResult.items.join("、") || "無"}`
      : `行動失敗 · 遺失 ${state.raidResult.lost} 件背包物品 · 保險箱物品已保留`
    : "";
  document.querySelector("#hideoutTools").hidden = state.phase !== GamePhase.HIDEOUT && state.phase !== GamePhase.RAID_RESULT;
}

function makeSmallButton(label, handler, disabled = false) {
  const button = document.createElement("button");
  button.className = "small-button";
  button.textContent = label;
  button.onclick = handler;
  button.disabled = disabled;
  return button;
}

document.querySelector("#exportSave").onclick = downloadSave;
document.querySelector("#importSave").onclick = () => document.querySelector("#importFile").click();
document.querySelector("#importFile").onchange = (event) => importSave(event.target.files[0]);
render();
