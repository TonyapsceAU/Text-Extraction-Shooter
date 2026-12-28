import "./styles.css";
import items from "../data/items.json";
import enemies from "../data/enemies.json";
import maps from "../data/maps.json";
import lootTables from "../data/lootTables.json";
import { SaveManager } from "./saveManager.js";
import { GamePhase, GameStateMachine } from "./stateMachine.js";

const saveManager = new SaveManager();
const persisted = saveManager.load();
const machine = new GameStateMachine();

const state = {
  ...persisted,
  phase: machine.phase,
  sector: 0,
  noise: 0,
  extractTurnsLeft: 0,
  enemy: null,
  raidBag: [],
  raidResult: null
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
  const roll = Math.random() * table.entries.reduce((sum, entry) => sum + entry.weight, 0);
  let cursor = 0;
  for (const entry of table.entries) {
    cursor += entry.weight;
    if (roll < cursor) return structuredClone(items.find((item) => item.id === entry.itemId));
  }
  return null;
}

function spawnEnemy() {
  const template = enemies[Math.floor(Math.random() * enemies.length)];
  return { ...template, hp: template.maxHp };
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
  state.sector = 1;
  state.noise = maps[0].baseNoise;
  state.raidBag = [];
  state.enemy = Math.random() < 0.45 ? spawnEnemy() : null;
  state.raidResult = null;
  log(`=== 部署進入：${maps[0].name}（扇區 1/3）===`, "tag-ok");
  if (state.enemy) log(`遭遇 ${state.enemy.name}（HP ${state.enemy.hp}）！`, "tag-warn");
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
    state.credits += gained;
    state.stash.push(...state.raidBag);
    state.raidResult = { extracted: true, gained, lost: 0 };
  } else {
    state.raidResult = { extracted: false, gained: 0, lost: state.raidBag.length };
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
    if (drop) state.raidBag.push(drop);
    log(`${state.enemy.name} 已清除。${drop ? ` 撿到：${drop.name}。` : ""}`, "tag-ok");
    state.enemy = null;
  } else {
    enemyTurn();
  }
  render();
}

function lootRoom() {
  state.noise += 18;
  const item = weightedLoot("container_common");
  if (item) state.raidBag.push(item);
  log(`搜刮箱子獲得：${item?.name ?? "無"}（噪音 +18）。`);
  if (Math.random() < 0.25 + state.noise * 0.004) {
    state.enemy = spawnEnemy();
    log(`翻找引來了 ${state.enemy.name}！`, "tag-warn");
  }
  render();
}

function advanceSector() {
  if (state.sector < maps[0].sectors) {
    state.sector += 1;
    state.noise = Math.max(0, state.noise - 10);
    log(`推進至扇區 ${state.sector}/${maps[0].sectors}。`);
    if (Math.random() < 0.55) {
      state.enemy = spawnEnemy();
      log(`前方出現 ${state.enemy.name}！`, "tag-warn");
    }
  } else {
    setPhase(GamePhase.EXTRACTING);
    state.extractTurnsLeft = maps[0].extractTurns;
    log(`抵達撤離信標！需撐過 ${state.extractTurnsLeft} 回合撤離倒數。`, "tag-ok");
    if (Math.random() < 0.65) {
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

function moveFirstToSafe() {
  if (!state.raidBag.length || state.safeBox.length >= 1) return;
  state.safeBox.push(state.raidBag.shift());
  log("已將 1 件戰利品存入保險箱。", "tag-ok");
  render();
}

function returnToHideout() {
  setPhase(GamePhase.HIDEOUT);
  state.sector = 0;
  state.noise = 0;
  state.extractTurnsLeft = 0;
  persistHideout();
  render();
}

function downloadSave() {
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
    Object.assign(state, imported);
    log("存檔匯入成功。", "tag-ok");
  } catch (error) {
    log(`存檔匯入失敗：${error.message}`, "tag-danger");
  }
  render();
}

function render() {
  document.querySelector("#hud").innerHTML = `
    <span>階段：<strong>${state.phase}</strong></span>
    <span>HP：<strong>${state.hp}/${state.maxHp}</strong></span>
    <span>扇區：<strong>${state.sector}/${maps[0].sectors}</strong></span>
    <span>噪音：<strong>${state.noise}</strong></span>
    <span>資金：<strong>$${state.credits}</strong></span>
  `;
  document.querySelector("#stashView").innerHTML = `
    <div>保險箱（上限 1）：${state.safeBox.map((item) => item.name).join(", ") || "空"}</div>
    <div style="margin-top:6px;">戰局背包：${state.raidBag.map((item) => item.name).join(", ") || "空"}</div>
    <div style="margin-top:6px;">藏身處累計：${state.stash.length} 件</div>
  `;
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
      addButton("搜刮區域", lootRoom);
      addButton(state.sector < maps[0].sectors ? "前往下一扇區" : "前往撤離點", advanceSector);
    }
    addButton("1件入保險箱", moveFirstToSafe, !state.raidBag.length || state.safeBox.length >= 1);
  } else if (state.phase === GamePhase.EXTRACTING) {
    if (state.enemy) addButton("壓制敵人", () => fireShot(true));
    addButton("固守撤離倒數", holdExtract);
  } else if (state.phase === GamePhase.RAID_RESULT) {
    addButton("返回藏身處", returnToHideout);
  }
}

document.querySelector("#exportSave").onclick = downloadSave;
document.querySelector("#importSave").onclick = () => document.querySelector("#importFile").click();
document.querySelector("#importFile").onchange = (event) => importSave(event.target.files[0]);
render();
