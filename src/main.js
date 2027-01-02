import "./styles.css";
import items from "../data/items.json";
import maps from "../data/maps.json";
import lootTables from "../data/lootTables.json";
import enemyTemplates from "../data/enemies.json";
import vendors from "../data/vendors.json";
import tasks from "../data/tasks.json";
import raidEvents from "../data/events.json";
import npcs from "../data/npcs.json";
import storyQuests from "../data/storyQuests.json";
import { SaveManager } from "./saveManager.js";
import { GamePhase, GameStateMachine } from "./stateMachine.js";
import { createSeededRandom, normalizeSeed } from "./random.js";
import { BODY_PARTS, BARTER_OFFERS, EQUIPMENT_SLOTS, FACILITY_DEFS } from "./gameDefinitions.js";
import {
  calculateEffectiveNoise, calculateGearCapacity, calculateLoadoutWeight,
  canEquipItemInSlot, canReplaceContainerEquipment, getContainerCapacityKey, isOverweight as checkOverweight,
  moveItemBetweenContainers, placeItemInContainers, planEquipmentSwap, returnRaidContainers
} from "./inventoryService.js";
import {
  calculateActionEffects, calculateEnemyHitChance, calculateIncomingDamage,
  calculatePlayerHitChance, calculatePlayerShotDamage
} from "./combatEngine.js";
import { appendSectionLabel, configureUi, inventoryGroup, itemRow, makeButton, metricGrid, setDragSource, setDropTarget, statusMetric, textLine } from "./ui.js";
import { renderResultView } from "./resultView.js";
import { renderRaidMapView } from "./raidMapView.js";
import { renderOperatorStatus as renderCharacterStatus } from "./characterView.js";
import { renderMissionView } from "./missionView.js";
import { renderFacilityView } from "./facilityView.js";
import { renderRaidInventoryView } from "./raidInventoryView.js";
import { bindAppControls } from "./appControls.js";
import { getHoveredPayload, itemPayloadMap } from "./ui.js";

const saveManager = new SaveManager();
const persisted = saveManager.load();
const isNewSave = !saveManager.hasSave();
const machine = new GameStateMachine();
const map = maps[0];
const scavenger = enemyTemplates.find((enemy) => enemy.id === "scavenger") ?? enemyTemplates[0];
const bandage = items.find((item) => item.id === "bandage");
const SAFE_CONTAINER_CAPACITY = 1;
const TOTAL_BODY_HP = BODY_PARTS.reduce((sum, [, , hp]) => sum + hp, 0);
const STARTER_EQUIPMENT = {
  primary: "colt-m4a1",
  secondary: "hk-mp5",
  pistol: "beretta-m9a3",
  earpiece: "walkers-razor-digital",
  tacticalRig: "blackhawk-commando-rig",
  helmet: "usec-cap",
  armorVest: null,
  faceCover: null,
  eyewear: null,
  melee: null,
  backpack: "field-backpack"
};

const STARTER_STASH_IDS = [
  "colt-m4a1",
  "hk-mp5",
  "beretta-m9a3",
  "walkers-razor-digital",
  "ammo-556-m855",
  "ammo-9x19-m882",
  "analgin-painkiller", "analgin-painkiller", "analgin-painkiller",
  "immobilizing-splint", "immobilizing-splint", "immobilizing-splint", "immobilizing-splint",
  "mre-ration",
  "water-bottle",
  "expeditionary-fuel-tank",
  "ripstop-fabric",
  "fleece-fabric",
  "m67-grenade", "m67-grenade",
  "whiskey"
];

function buildStarterStash() {
  return STARTER_STASH_IDS
    .map((id) => items.find((item) => item.id === id))
    .filter(Boolean)
    .map((item) => structuredClone(item));
}

const initialEquipment = { ...STARTER_EQUIPMENT, ...(persisted.equipment ?? {}) };
const initialFacilities = { medical: 0, armory: 0, storage: 0, intel: 0, ...(persisted.facilities ?? {}) };
function gearCapacity(slot, equipment = initialEquipment, facilities = initialFacilities) {
  return calculateGearCapacity(slot, equipment, items, facilities);
}
const CONTAINER_CAPACITY = {
  tacticalRig: gearCapacity("tacticalRig"),
  pocket: 4,
  backpack: gearCapacity("backpack"),
  safeBox: SAFE_CONTAINER_CAPACITY
};
const INITIAL_BODY_HEALTH = Object.fromEntries(BODY_PARTS.map(([id, , max]) => [id, max]));

const state = {
  ...persisted,
  backpack: Array.isArray(persisted.backpack) ? persisted.backpack : [],
  tacticalRig: Array.isArray(persisted.tacticalRig) ? persisted.tacticalRig : [],
  pocket: Array.isArray(persisted.pocket) ? persisted.pocket.slice(0, CONTAINER_CAPACITY.pocket) : [],
  safeBox: Array.isArray(persisted.safeBox) ? persisted.safeBox.slice(0, SAFE_CONTAINER_CAPACITY) : [],
  stash: isNewSave ? buildStarterStash() : Array.isArray(persisted.stash) ? persisted.stash : [],
  equipment: initialEquipment,
  bodyHealth: persisted.bodyHealth ?? { ...INITIAL_BODY_HEALTH },
  hydration: persisted.hydration ?? 100,
  energy: persisted.energy ?? 100,
  conditions: Array.isArray(persisted.conditions) ? persisted.conditions : [],
  vendorReputation: persisted.vendorReputation ?? {},
  missions: persisted.missions ?? {},
  storyQuests: persisted.storyQuests ?? {},
  npcReputation: persisted.npcReputation ?? {},
  facilities: initialFacilities,
  skills: persisted.skills ?? {
    marksmanship: { level: 0, xp: 0 }, scavenging: { level: 0, xp: 0 }, endurance: { level: 0, xp: 0 }
  },
  market: persisted.market ?? {},
  selectedVendor: vendors[0]?.id ?? "quartermaster",
  audioEnabled: persisted.audioEnabled ?? false,
  seed: persisted.seed ?? 1,
  deployedUnarmed: false,
  currentExit: null,
  generatorActive: false,
  eventStates: [],
  weather: null,
  phase: machine.phase,
  hideoutTab: "loadout",
  selectedStoryTab: "tasks",
  deployTab: "map",
  characterTab: "loadout",
  raidCharacterTab: "status",
  buildingIndex: 0,
  noise: 0,
  extractTurnsLeft: 0,
  enemy: null,
  raidRig: [],
  raidPocket: [],
  raidMode: "combat",
  inCover: false,
  deadEnemyInventory: [],
  raidLootPoints: [],
  raidBag: [],
  raidResult: null,
  resultPage: "kills",
  raidStats: null,
  searchedLootPoints: []
};

let raidRandom = createSeededRandom(state.seed);
let audioContext = null;
const DEATH_RECOVERY_RATIO = {
  normal: 0.3,
  suicide: 0.01,
  exhaustion: 0.01,
  teamkill: 0.01,
  disconnect: 0.01,
  mine: 0.01,
  unarmed: 0.01
};

function quickTransfer(source) {
  if (!source) return;

  // 戰局內：容器間快速轉移
  if ([GamePhase.IN_RAID, GamePhase.EXTRACTING].includes(state.phase)) {
    if (source.kind === "equipment") {
      // 裝備 -> 依序找有空位的戰局容器
      const order = ["raidBag", "raidPocket", "raidRig"];
      for (const dest of order) {
        if ((dest === "raidRig" && source.slot === "tacticalRig") || (dest === "raidBag" && source.slot === "backpack")) continue;
        moveDraggedItem(source, { kind: "raidContainer", container: dest });
        return;
      }
      return;
    }
    if (source.kind === "raidContainer") {
      const targetOrder = source.container === "raidRig"
        ? ["raidBag", "raidPocket"]
        : source.container === "raidPocket"
          ? ["raidBag", "raidRig"]
          : source.container === "raidBag"
            ? ["raidRig", "raidPocket"]
            : ["raidBag", "raidPocket", "raidRig"];
      const dest = targetOrder.find((key) => {
        const cap = CONTAINER_CAPACITY[getContainerCapacityKey(key)];
        return getRaidContainer(key).length < cap;
      });
      if (dest) moveDraggedItem(source, { kind: "raidContainer", container: dest });
      else log("其他戰術容器皆已滿。", "tag-warn");
    }
    return;
  }

  // 藏身處：倉庫 <-> 容器／裝備
  if (state.phase !== GamePhase.HIDEOUT) return;

  if (source.kind === "stash") {
    const dest = ["tacticalRig", "pocket", "backpack"].find(
      (key) => state[key].length < CONTAINER_CAPACITY[key]
    );
    if (dest) moveDraggedItem(source, { kind: "container", container: dest });
    else log("戰術容器已滿，無法快速取出。", "tag-warn");
  } else if (source.kind === "container" || source.kind === "equipment") {
    moveDraggedItem(source, { kind: "stash" });
  }
}

function quickEquip(source) {
  if (!source) return;

  // 戰局內
  if ([GamePhase.IN_RAID, GamePhase.EXTRACTING].includes(state.phase)) {
    if (source.kind !== "raidContainer") return;
    const item = getRaidContainer(source.container)?.[source.index];
    if (!item?.equipmentSlot) return;
    equipFromRaidInventory(source.container, source.index, item.equipmentSlot);
    return;
  }

  // 藏身處
  if (state.phase !== GamePhase.HIDEOUT) return;
  if (source.kind === "stash") {
    const item = state.stash[source.index];
    if (!item?.equipmentSlot) return;
    equipFromStash(source.index, item.equipmentSlot);
  } else if (source.kind === "container") {
    const item = state[source.container]?.[source.index];
    if (!item?.equipmentSlot) return;
    equipInventoryItem(source.container, source.index, item.equipmentSlot);
  }
}

function discardOrDeleteItem(source) {
  if (!source) return;

  // 戰局內：丟棄到地上（移除）
  if ([GamePhase.IN_RAID, GamePhase.EXTRACTING].includes(state.phase)) {
    if (source.kind === "raidContainer") {
      const list = getRaidContainer(source.container);
      const [removed] = list.splice(source.index, 1);
      if (removed) log(`已丟棄：${removed.name}（留在原地）。`, "tag-warn");
    } else if (source.kind === "equipment") {
      if ((source.slot === "tacticalRig" && state.raidRig.length) || (source.slot === "backpack" && state.raidBag.length)) {
        log("請先清空容器內的物品，再丟棄戰術胸掛或背包。", "tag-warn");
        return;
      }
      const item = equippedItem(source.slot);
      if (!item) return;
      state.equipment[source.slot] = null;
      updateContainerCapacities();
      log(`已丟棄裝備：${item.name}。`, "tag-warn");
    }
    persistHideout();
    render();
    return;
  }

  // 藏身處／倉庫：永久刪除
  if (state.phase !== GamePhase.HIDEOUT) return;
  if (source.kind === "stash") {
    const [removed] = state.stash.splice(source.index, 1);
    if (removed) log(`已刪除物品：${removed.name}。`, "tag-danger");
  } else if (source.kind === "container") {
    const [removed] = state[source.container].splice(source.index, 1);
    if (removed) log(`已刪除物品：${removed.name}。`, "tag-danger");
  } else if (source.kind === "equipment") {
    if ((source.slot === "tacticalRig" || source.slot === "backpack") && state[source.slot].length) {
      log("請先清空容器內的物品，再刪除裝備。", "tag-warn");
      return;
    }
    const item = equippedItem(source.slot);
    if (!item) return;
    state.equipment[source.slot] = null;
    updateContainerCapacities();
    log(`已刪除裝備：${item.name}。`, "tag-danger");
  }
  persistHideout();
  render();
}

function createEmptyRaidStats() {
  return {
    kills: [],
    health: {
      leastDamagedPart: "--",
      totalHealing: 0,
      totalRehydration: 0,
      totalEnergyIntake: 0
    },
    search: {
      travelDistance: "--",
      foundRubles: 0,
      searchedBodies: 0,
      foundAttachments: 0,
      foundProjectiles: 0,
      foundFoods: 0,
      foundKeys: 0,
      foundBarterItems: 0,
      foundEquipment: 0
    },
    combat: {
      shotsFired: 0,
      shotsHit: 0,
      longestKillDistance: "--",
      headshots: 0,
      damageToBody: 0,
      damageAbsorbedByArmor: "--"
    },
    exp: {
      kills: 0,
      headshotBonus: "--",
      streakBonus: "--",
      loot: 0,
      explore: 0,
      heal: 0
    }
  };
}

function applyPostDeathHealth(reason = "normal") {
  const ratio = DEATH_RECOVERY_RATIO[reason] ?? DEATH_RECOVERY_RATIO.normal;
  const nextBodyHealth = {};
  for (const [id, , maxHp] of BODY_PARTS) {
    const floorHp = Math.max(1, Math.round(maxHp * ratio));
    const currentHp = Number.isFinite(state.bodyHealth[id]) ? state.bodyHealth[id] : 0;
    nextBodyHealth[id] = Math.max(currentHp, floorHp);
  }
  state.bodyHealth = nextBodyHealth;
  state.hp = totalBodyHealth();
  state.maxHp = TOTAL_BODY_HP;
}

function restoreBlackedLimbs() {
  const nextBodyHealth = {};
  for (const [id] of BODY_PARTS) {
    const currentHp = Number.isFinite(state.bodyHealth[id]) ? state.bodyHealth[id] : 0;
    nextBodyHealth[id] = currentHp <= 0 ? 1 : currentHp;
  }
  state.bodyHealth = nextBodyHealth;
  state.hp = totalBodyHealth();
  state.maxHp = TOTAL_BODY_HP;
}


function updateContainerCapacities() {
  CONTAINER_CAPACITY.tacticalRig = gearCapacity("tacticalRig", state.equipment, state.facilities);
  CONTAINER_CAPACITY.backpack = gearCapacity("backpack", state.equipment, state.facilities);
}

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
  const roll = random() * totalWeight;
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
  const heavy = enemyTemplates.find((enemy) => enemy.id === "heavy-sentry");
  const template = heavy && (state.noise > 35 || state.phase === GamePhase.EXTRACTING) && random() < 0.3 ? heavy : scavenger;
  return {
    ...template,
    hp: template.maxHp,
    state: "PATROL",
    inventory: (template.inventory ?? [])
      .map((id) => items.find((item) => item.id === id))
      .filter(Boolean)
      .map((item) => structuredClone(item))
  };
}

function updateEnemyState() {
  if (!state.enemy) return;
  const hpRatio = state.enemy.hp / state.enemy.maxHp;
  const next = hpRatio <= (state.enemy.retreatHpPercent ?? 0.15)
    ? "RETREATING"
    : state.noise >= (state.enemy.alertThreshold ?? 16)
      ? state.noise > 55 ? "FLANKING" : "ENGAGING"
      : state.noise > 0 ? "ALERT" : "PATROL";
  if (state.enemy.state !== next) {
    state.enemy.state = next;
    log(`${state.enemy.name} 狀態：${next}。`, "tag-warn");
  }
}

function persistHideout() {
  state.hp = totalBodyHealth();
  state.maxHp = TOTAL_BODY_HP;
  saveManager.save({
    credits: state.credits,
    hp: state.hp,
    maxHp: state.maxHp,
    backpack: state.backpack,
    tacticalRig: state.tacticalRig,
    pocket: state.pocket,
    safeBox: state.safeBox,
    stash: state.stash,
    equipment: state.equipment,
    bodyHealth: state.bodyHealth,
    hydration: state.hydration,
    energy: state.energy,
    conditions: state.conditions,
    vendorReputation: state.vendorReputation,
    missions: state.missions,
    facilities: state.facilities,
    skills: state.skills,
    market: state.market,
    storyQuests: state.storyQuests,
    npcReputation: state.npcReputation,
    audioEnabled: state.audioEnabled,
    seed: state.seed
  });
}

function random() {
  return raidRandom();
}

function playSound(kind = "click") {
  if (!state.audioEnabled) return;
  const AudioContextClass = window.AudioContext ?? window.webkitAudioContext;
  if (!AudioContextClass) return;
  audioContext ??= new AudioContextClass();
  if (audioContext.state === "suspended") audioContext.resume();
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  const now = audioContext.currentTime;
  const frequencies = { shot: 95, alarm: 720, extract: 480, click: 280, loot: 520 };
  oscillator.type = kind === "shot" ? "sawtooth" : "sine";
  oscillator.frequency.setValueAtTime(frequencies[kind] ?? 280, now);
  oscillator.frequency.exponentialRampToValueAtTime(kind === "shot" ? 42 : 180, now + 0.12);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.12, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + (kind === "alarm" ? 0.32 : 0.16));
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start(now);
  oscillator.stop(now + (kind === "alarm" ? 0.34 : 0.18));
}

const SKILL_LABELS = {
  marksmanship: "射擊／後座力控制",
  scavenging: "搜刮與匿蹤",
  endurance: "負重與耐力"
};

function gainSkillXp(skillId, amount) {
  const skill = state.skills[skillId];
  if (!skill || amount <= 0) return;
  const label = SKILL_LABELS[skillId] ?? skillId;
  skill.xp += amount;
  let leveledUp = false;
  while (skill.xp >= 100) {
    skill.xp -= 100;
    skill.level += 1;
    leveledUp = true;
    log(`${label}技能提升至 Lv.${skill.level}。`, "tag-ok");
  }
  if (!leveledUp) {
    log(`獲得 ${label} EXP +${amount}（Lv.${skill.level} · ${skill.xp}/100 XP）。`, "tag-ok");
  }
}

function reputation(vendorId) {
  return Math.max(0, state.vendorReputation[vendorId] ?? 0);
}

function marketIndex(itemId) {
  return Math.max(-3, Math.min(5, state.market[itemId] ?? 0));
}

function priceToBuy(vendor, item) {
  const premium = vendor.buyCategoryPremium?.[item.category] ?? 1;
  const repDiscount = Math.min(0.18, reputation(vendor.id) * 0.03);
  const facilityDiscount = (state.facilities.intel ?? 0) * 0.02;
  return Math.max(1, Math.round(item.value * premium * (1 - repDiscount - facilityDiscount) * (1 + marketIndex(item.id) * 0.04)));
}

function priceToSell(vendor, item) {
  const factor = vendor.sellCategoryFactor?.[item.category] ?? 0.6;
  const repBonus = Math.min(0.12, reputation(vendor.id) * 0.02);
  const facilityBonus = (state.facilities.intel ?? 0) * 0.025;
  return Math.max(1, Math.round(item.value * (factor + repBonus + facilityBonus) * (1 + marketIndex(item.id) * 0.04)));
}

function buyFromVendor(itemId) {
  const vendor = vendors.find((entry) => entry.id === state.selectedVendor);
  const item = items.find((entry) => entry.id === itemId);
  if (!vendor || !item) return;
  const cost = priceToBuy(vendor, item);
  if (state.credits < cost) {
    log("資金不足，無法購買。", "tag-warn");
    return;
  }
  state.credits -= cost;
  state.stash.push(structuredClone(item));
  state.market[item.id] = marketIndex(item.id) + 1;
  log(`向${vendor.name}購買 ${item.name}，花費 $${cost}；物品已送入倉庫。`, "tag-ok");
  persistHideout();
  render();
}

function sellToVendor(index, source = "stash") {
  const vendor = vendors.find((entry) => entry.id === state.selectedVendor);
  const list = source === "stash" ? state.stash : state[source];
  const item = list?.[index];
  if (!vendor || !item) return;
  const payout = priceToSell(vendor, item);
  list.splice(index, 1);
  state.credits += payout;
  state.market[item.id] = marketIndex(item.id) - 1;
  log(`向${vendor.name}出售 ${item.name}，獲得 $${payout}。`, "tag-ok");
  persistHideout();
  render();
}

function barter(offerId) {
  const offer = BARTER_OFFERS.find((entry) => entry.id === offerId);
  const reward = items.find((entry) => entry.id === offer?.reward);
  if (!offer || !reward) return;
  const available = (itemId) => state.stash.filter((item) => item.id === itemId).length;
  if (!offer.cost.every(({ itemId, count }) => available(itemId) >= count)) {
    log("倉庫缺少所需交換物品。", "tag-warn");
    return;
  }
  offer.cost.forEach(({ itemId, count }) => {
    for (let n = 0; n < count; n += 1) state.stash.splice(state.stash.findIndex((item) => item.id === itemId), 1);
  });
  state.stash.push(structuredClone(reward));
  log(`以物易物完成：取得 ${reward.name}。`, "tag-ok");
  persistHideout();
  render();
}

function deliverTask(taskId) {
  const task = tasks.find((entry) => entry.id === taskId);
  if (!task || state.missions[taskId]?.delivered) return;
  const count = state.stash.filter((item) => item.id === task.itemId).length;
  if (count < task.count) return;
  for (let n = 0; n < task.count; n += 1) state.stash.splice(state.stash.findIndex((item) => item.id === task.itemId), 1);
  state.missions[taskId] = { delivered: true, progress: task.count };
  state.credits += task.rewardCredits;
  state.vendorReputation[task.vendorId] = reputation(task.vendorId) + task.reputation;
  log(`委託完成：${task.title}。獲得 $${task.rewardCredits} 與商人聲望。`, "tag-ok");
  persistHideout();
  render();
}

function beginStoryQuest(questId) {
  const quest = storyQuests.find((entry) => entry.id === questId);
  if (!quest || state.storyQuests[questId]?.accepted || state.storyQuests[questId]?.completed) return;
  if (quest.requiresQuest && !state.storyQuests[quest.requiresQuest]?.completed) return;
  state.storyQuests[questId] = { accepted: true, stageIndex: 0, completed: false };
  const npc = npcs.find((entry) => entry.id === quest.npcId);
  state.npcReputation[quest.npcId] ??= 0;
  log(`${npc?.name ?? "NPC"}：「${npc?.greeting ?? ""}」`);
  persistHideout();
  render();
}

function completeStoryStage(questId) {
  const quest = storyQuests.find((entry) => entry.id === questId);
  const progress = state.storyQuests[questId];
  const stage = quest?.stages[progress?.stageIndex ?? -1];
  if (!quest || !progress?.accepted || progress.completed || !stage) return;
  const count = state.stash.filter((item) => item.id === stage.objective.itemId).length;
  if (count < stage.objective.count) return;
  for (let i = 0; i < stage.objective.count; i += 1) state.stash.splice(state.stash.findIndex((item) => item.id === stage.objective.itemId), 1);
  state.credits += stage.rewardCredits;
  state.npcReputation[quest.npcId] = (state.npcReputation[quest.npcId] ?? 0) + stage.reputation;
  progress.stageIndex += 1;
  progress.completed = progress.stageIndex >= quest.stages.length;
  const npc = npcs.find((entry) => entry.id === quest.npcId);
  log(`${npc?.name ?? "NPC"}：「${stage.dialogue}」`, "tag-ok");
  log(`劇情委託${progress.completed ? "完成" : "階段完成"}：${stage.title}。獲得 $${stage.rewardCredits}，${npc?.name ?? "NPC"} 好感度 +${stage.reputation}。`, "tag-ok");
  persistHideout();
  render();
}

function upgradeFacility(facilityId) {
  const facility = FACILITY_DEFS.find((entry) => entry.id === facilityId);
  const level = state.facilities[facilityId] ?? 0;
  const cost = facility?.costs[level];
  if (!facility || cost === undefined || state.credits < cost) return;
  state.credits -= cost;
  state.facilities[facilityId] = level + 1;
  if (facilityId === "storage") updateContainerCapacities();
  log(`${facility.name}升級至 Lv.${level + 1}。`, "tag-ok");
  persistHideout();
  render();
}

function renderVendorShop() {
  const vendorSelect = document.querySelector("#vendorSelect");
  vendorSelect.replaceChildren();
  vendors.forEach((vendor) => {
    const option = document.createElement("option");
    option.value = vendor.id;
    option.textContent = `${vendor.name} · 聲望 ${reputation(vendor.id)}`;
    option.selected = vendor.id === state.selectedVendor;
    vendorSelect.append(option);
  });
  const vendor = vendors.find((entry) => entry.id === state.selectedVendor) ?? vendors[0];
  const stock = document.querySelector("#vendorStock");
  stock.replaceChildren();
  const availableStock = (vendor.stock ?? []).map((id) => items.find((item) => item.id === id)).filter(Boolean);
  availableStock.forEach((item) => {
    const requiredRep = vendor.reputationRequired?.[item.id] ?? 0;
    const requiredArmory = vendor.armoryRequired?.[item.id] ?? 0;
    const locked = reputation(vendor.id) < requiredRep || state.facilities.armory < requiredArmory;
    const requirements = [
      requiredRep > reputation(vendor.id) ? `聲望 Lv.${requiredRep}` : null,
      requiredArmory > state.facilities.armory ? `軍械庫 Lv.${requiredArmory}` : null
    ].filter(Boolean).join(" / ");
    const price = priceToBuy(vendor, item);
    stock.append(itemRow(item, [{ label: locked ? `鎖定：${requirements}` : `買入 $${price}`, handler: () => buyFromVendor(item.id), disabled: locked || state.credits < price }]));
  });
  if (!availableStock.length) stock.textContent = "目前沒有可購買貨品。";

  const barterList = document.querySelector("#barterOffers");
  barterList.replaceChildren();
  BARTER_OFFERS.forEach((offer) => {
    const reward = items.find((item) => item.id === offer.reward);
    const costText = offer.cost.map(({ itemId, count }) => `${items.find((item) => item.id === itemId)?.name ?? itemId} ×${count}`).join(" + ");
    const section = document.createElement("div");
    section.className = "barter-offer";
    section.append(textLine(`${offer.title}：${costText} → ${reward?.name ?? "?"}`));
    section.append(makeButton("交換", () => barter(offer.id), { disabled: !offer.cost.every(({ itemId, count }) => state.stash.filter((item) => item.id === itemId).length >= count) }));
    barterList.append(section);
  });

  const bridge = document.querySelector("#shopStorage");
  bridge.replaceChildren();
  bridge.append(textLine(`可交易倉庫物品：${state.stash.length} 件`));
  if (!state.stash.length) bridge.append(textLine("戰利品先從 Loadout / Storage 整理至 Stash。"));
  state.stash.forEach((item, index) => bridge.append(itemRow(item, [{ label: `出售 $${priceToSell(vendor, item)}`, handler: () => sellToVendor(index) }])));
  ["tacticalRig", "pocket", "backpack", "safeBox"].forEach((container) => state[container].forEach((item, index) => bridge.append(itemRow(item, [
    { label: "轉入 Stash", handler: () => { state.stash.push(state[container].splice(index, 1)[0]); persistHideout(); render(); } },
    { label: `直接出售 $${priceToSell(vendor, item)}`, handler: () => sellToVendor(index, container) }
  ]))));
  document.querySelector("#vendorSelect").onchange = (event) => {
    state.selectedVendor = event.target.value;
    renderVendorShop();
  };
}

function renderMissions() {
  renderMissionView({
    board: document.querySelector("#missionBoard"), state, storyQuests, npcs, tasks, vendors, items,
    makeButton, textLine, beginStoryQuest, completeStoryStage, deliverTask,
    onStoryTabChange: (tab) => { state.selectedStoryTab = tab; renderMissions(); }
  });
}

function renderFacilities() {
  renderFacilityView({
    board: document.querySelector("#facilityBoard"), state, facilityDefinitions: FACILITY_DEFS,
    makeButton, textLine, upgradeFacility
  });
}

function totalBodyHealth() {
  return BODY_PARTS.reduce((sum, [id]) => sum + state.bodyHealth[id], 0);
}

function addCondition(condition) {
  if (!state.conditions.includes(condition)) state.conditions.push(condition);
}

function equippedItem(slot) {
  const itemId = state.equipment[slot];
  return items.find((item) => item.id === itemId) ?? null;
}

function allRaidItems() {
  return [...state.raidRig, ...state.raidPocket, ...state.raidBag];
}

function returnExtractedInventory() {
  const result = returnRaidContainers({
    raidContainers: { raidRig: state.raidRig, raidPocket: state.raidPocket, raidBag: state.raidBag },
    hideoutContainers: { tacticalRig: state.tacticalRig, pocket: state.pocket, backpack: state.backpack },
    capacities: CONTAINER_CAPACITY
  });
  state.raidRig = result.raidContainers.raidRig;
  state.raidPocket = result.raidContainers.raidPocket;
  state.raidBag = result.raidContainers.raidBag;
  state.tacticalRig = result.hideoutContainers.tacticalRig;
  state.pocket = result.hideoutContainers.pocket;
  state.backpack = result.hideoutContainers.backpack;
  state.stash.push(...result.stash);
}

function getRaidContainer(container) {
  if (["tacticalRig", "raidRig"].includes(container)) return state.raidRig;
  if (["pocket", "raidPocket"].includes(container)) return state.raidPocket;
  if (["safeBox", "safeContainer"].includes(container)) return state.safeBox;
  return state.raidBag;
}

function raidInventoryCount() {
  return allRaidItems().length;
}

function totalRaidCapacity() {
  return CONTAINER_CAPACITY.tacticalRig + CONTAINER_CAPACITY.pocket + CONTAINER_CAPACITY.backpack;
}

function totalLoadoutWeight() {
  const containers = state.phase === GamePhase.IN_RAID || state.phase === GamePhase.EXTRACTING
    ? [state.raidRig, state.raidPocket, state.raidBag, state.safeBox]
    : [state.tacticalRig, state.pocket, state.backpack, state.safeBox];
  return calculateLoadoutWeight({ containers, equipment: state.equipment, items });
}

function isOverweight() {
  return checkOverweight(totalLoadoutWeight(), state.skills.endurance.level ?? 0);
}

function effectiveNoise(baseNoise = 0) {
  return calculateEffectiveNoise(baseNoise, totalLoadoutWeight());
}

function placeRaidItem(item) {
  const result = placeItemInContainers(item, {
    raidBag: state.raidBag,
    raidPocket: state.raidPocket,
    raidRig: state.raidRig
  }, {
    raidBag: CONTAINER_CAPACITY.backpack,
    raidPocket: CONTAINER_CAPACITY.pocket,
    raidRig: CONTAINER_CAPACITY.tacticalRig
  }, ["raidBag", "raidPocket", "raidRig"]);
  if (!result.ok) return false;
  state.raidBag = result.containers.raidBag;
  state.raidPocket = result.containers.raidPocket;
  state.raidRig = result.containers.raidRig;
  return true;
}

function equipFromRaidInventory(container, index, targetSlot = null) {
  if (!["raidRig", "raidPocket", "raidBag", "safeBox"].includes(container)) return;
  const source = getRaidContainer(container);
  const candidate = source[index];
  if (!candidate?.equipmentSlot) return;
  const slot = targetSlot ?? candidate.equipmentSlot;
  if (!canEquipItemInSlot(candidate, slot)) {
    log("此物品與目標裝備槽不相符。", "tag-warn");
    return;
  }
  const currentItem = equippedItem(slot);
  const newCapacity = slot === "tacticalRig" || slot === "backpack"
    ? (candidate.slots ?? 0) + (slot === "backpack" ? (state.facilities.storage ?? 0) * 2 : 0)
    : null;
  const capacityCheck = canReplaceContainerEquipment({
    slot,
    candidate: { ...candidate, slots: newCapacity },
    itemCount: slot === "tacticalRig" ? state.raidRig.length : state.raidBag.length,
    sourceContainer: container,
    totalItemCount: raidInventoryCount(),
    currentItem,
    currentCapacity: CONTAINER_CAPACITY[slot] ?? 0,
    totalCapacity: totalRaidCapacity()
  });
  if (!capacityCheck.ok) {
    log(capacityCheck.reason === "rig-overflow"
      ? "先清空戰術胸掛內多出的物品，才能更換裝備。"
      : capacityCheck.reason === "backpack-overflow"
        ? "先清空背包內多出的物品，才能更換裝備。"
        : "沒有足夠的容器空間收納替換下來的裝備。", "tag-warn");
    return;
  }

  source.splice(index, 1);
  state.equipment[slot] = candidate.id;
  updateContainerCapacities();
  if (currentItem && !placeRaidItem(structuredClone(currentItem))) {
    state.equipment[slot] = currentItem.id;
    updateContainerCapacities();
    source.splice(index, 0, candidate);
    log("沒有可用空間收納替換下來的裝備。", "tag-warn");
    return;
  }
  persistHideout();
  render();
}

function removeRaidItem(container, index) {
  const list = container === "tacticalRig" ? state.raidRig : container === "pocket" ? state.raidPocket : state.raidBag;
  return list.splice(index, 1)[0];
}

function addActionCost({ noise = 0, energy = 4, hydration = 2 } = {}) {
  const effects = calculateActionEffects({
    energyCost: energy,
    hydrationCost: hydration,
    noise,
    energy: state.energy,
    hydration: state.hydration,
    enduranceLevel: state.skills.endurance.level ?? 0,
    noiseTransmission: currentBuilding()?.noiseTransmission ?? 1,
    loadoutWeight: totalLoadoutWeight()
  });
  state.energy = effects.energy;
  state.hydration = effects.hydration;
  state.noise += effects.noise;
  if (effects.isEncumbered) log("超重負荷：移動受限，行動噪音增加。", "tag-warn");
  if (state.conditions.includes("Bleeding")) {
    const part = BODY_PARTS.find(([id]) => state.bodyHealth[id] > 0);
    if (part) state.bodyHealth[part[0]] = Math.max(0, state.bodyHealth[part[0]] - 3);
    log("流血持續造成 3 點傷害。", "tag-danger");
  }
  if (state.hydration === 0 && random() < 0.12) addCondition("Pain");
  if (totalBodyHealth() <= 0 || state.bodyHealth.head <= 0 || state.bodyHealth.thorax <= 0) {
    finishRaid(false, { reason: "exhaustion" });
  }
}

function restoreAtHideout() {
  const { treatmentCost } = recoveryQuote();
  if (state.credits < treatmentCost) {
    log(`資金不足，治療與回補需要 $${treatmentCost}。`, "tag-warn");
    return;
  }
  state.credits -= treatmentCost;
  state.bodyHealth = { ...INITIAL_BODY_HEALTH };
  state.conditions = [];
  state.hydration = 100;
  state.energy = 100;
  state.hp = TOTAL_BODY_HP;
  state.maxHp = TOTAL_BODY_HP;
  log(`藏身處醫療服務完成，花費 $${treatmentCost}。`, "tag-ok");
  persistHideout();
  render();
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
  ["loadout", "shops", "missions", "facilities", "deploy"].forEach((view) => {
    document.querySelector(`#${view}Tab`).hidden = tab !== view;
  });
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
  // if (state.bodyHealth.head <= 0 || state.bodyHealth.thorax <= 0) {
  //   log("部署取消：Head 或 Thorax 為 0 HP，請先治療。", "tag-danger");
  //   setHideoutTab("loadout");
  //   setCharacterTab("health");
  //   return;
  // }
  state.resultPage = "kills";
  state.raidStats = createEmptyRaidStats();
  if (Object.values(CONTAINER_CAPACITY).some((capacity, index) => {
    const key = Object.keys(CONTAINER_CAPACITY)[index];
    return state[key].length > capacity;
  })) {
    log("部署取消：容器超過容量限制。", "tag-danger");
    return;
  }
  setPhase(GamePhase.IN_RAID);
  const requestedSeed = document.querySelector("#raidSeed").value.trim();
  state.seed = normalizeSeed(requestedSeed || window.crypto?.getRandomValues?.(new Uint32Array(1))[0] || Date.now());
  raidRandom = createSeededRandom(state.seed);
  document.querySelector("#raidSeed").value = String(state.seed);
  state.deployedUnarmed = !state.equipment.primary
    && !state.equipment.secondary
    && !state.equipment.pistol;
  state.currentExit = null;
  state.generatorActive = false;
  state.weather = null;
  state.eventStates = raidEvents.map((event) => ({ ...event, triggered: false, resolved: false }));
  state.buildingIndex = 0;
  state.raidRig = state.tacticalRig.splice(0, CONTAINER_CAPACITY.tacticalRig);
  state.raidPocket = state.pocket.splice(0, CONTAINER_CAPACITY.pocket);
  state.raidBag = state.backpack.splice(0, CONTAINER_CAPACITY.backpack);
  if (bandage && raidInventoryCount() < totalRaidCapacity() && !allRaidItems().some((item) => item.id === bandage.id)) placeRaidItem(structuredClone(bandage));
  state.noise = effectiveNoise(map.baseNoise);
  state.raidLootPoints = structuredClone(map.lootPoints).map((point) => ({ ...point, searched: false, opened: false }));
  state.searchedLootPoints = [];
  state.raidMode = "combat";
  state.raidCharacterTab = "status";
  state.inCover = false;
  state.deadEnemyInventory = [];
  state.enemy = null;
  state.raidResult = null;
  state.extractTurnsLeft = 0;
  clearLog();
  const spawn = map.spawnPoints[Math.floor(random() * map.spawnPoints.length)];
  state.buildingIndex = Math.max(0, map.buildings.findIndex((building) => building.id === spawn.buildingId));
  triggerEventsAtCurrentBuilding();
  log(`=== DEPLOY：${map.name} ===`, "tag-ok");
  log(`Raid Seed：${state.seed}（輸入相同種子可重現此局隨機流程）。`);
  log(`出生位置：${spawn.name}（${currentBuilding().name}）。裝備確認完成，負重 ${totalLoadoutWeight().toFixed(1)} kg。`);
  persistHideout();
  render();
}

function clearLog() {
  document.querySelector("#log").replaceChildren();
}

function enemyTurn() {
  if (!state.enemy || state.enemy.hp <= 0) return;
  updateEnemyState();
  if (state.enemy.state === "RETREATING") {
    log(`${state.enemy.name} 壓低身形撤離交火區。`, "tag-warn");
    state.enemy = null;
    return;
  }
  const cover = currentBuilding()?.cover ?? 0;
  const hitChance = calculateEnemyHitChance({
    accuracy: state.enemy.accuracy,
    noise: state.noise,
    cover,
    inCover: state.inCover
  });
  if (random() < hitChance) {
    const part = BODY_PARTS[Math.floor(random() * BODY_PARTS.length)];
    const armor = equippedItem("armorVest")?.armor ?? 0;
    const helmetArmor = equippedItem("helmet")?.armor ?? 0;
    const partArmor = part[0] === "head" ? helmetArmor : part[0] === "thorax" || part[0] === "stomach" ? armor : 0;
    const { damage, armorReduction } = calculateIncomingDamage({
      baseDamage: state.enemy.damage,
      armor: partArmor,
      inCover: state.inCover
    });
    state.bodyHealth[part[0]] = Math.max(0, state.bodyHealth[part[0]] - damage);
    if (random() < 0.18) addCondition("Bleeding");
    if (random() < 0.25) addCondition("Suppressed");
    if ((part[0].endsWith("Arm") || part[0].endsWith("Leg")) && random() < 0.12) addCondition("Fracture");
    if (random() < 0.3) addCondition("Pain");
    log(`${state.enemy.name} 命中 ${part[1]}，造成 ${damage} 傷害${armorReduction ? "（護甲吸收部分傷害）" : ""}。`, "tag-danger");
  } else {
    log(`${state.enemy.name} 開火偏出，你躲在掩體後。`);
  }
  if (totalBodyHealth() <= 0 || state.bodyHealth.head <= 0 || state.bodyHealth.thorax <= 0) {
    finishRaid(false, { reason: "normal" });
  }
}

function finishRaid(extracted, { reason = "normal" } = {}) {
  if (state.phase === GamePhase.RAID_RESULT) return;
  const carried = allRaidItems();
  const protectedItems = [...state.safeBox];
  if (extracted) {
    const extractionBonus = state.currentExit?.rewardBonus ?? 0;
    const gained = carried.reduce((sum, item) => sum + (item.value ?? 0), 0) + extractionBonus;
    state.credits += extractionBonus;
    returnExtractedInventory();
    restoreBlackedLimbs()
    state.raidResult = {
      extracted: true,
      gained,
      carried,
      lost: [],
      protected: protectedItems,
      bodyHealth: { ...state.bodyHealth },
      conditions: [...state.conditions],
      hydration: state.hydration,
      energy: state.energy,
      missionSummary: state.raidStats ?? createEmptyRaidStats(),
      statusKey: "survived"
    };
  } else {
    const droppedEquipment = [];
    for (const [slot] of EQUIPMENT_SLOTS) {
      if (slot === "melee") continue;
      const item = equippedItem(slot);
      if (item) {
        droppedEquipment.push(structuredClone(item));
        state.equipment[slot] = null;
      }
    }
    updateContainerCapacities();

    const effectiveReason = reason === "normal" && state.deployedUnarmed ? "unarmed" : reason;
    applyPostDeathHealth(effectiveReason);
    state.raidResult = {
      extracted: false,
      reason: effectiveReason,
      gained: 0,
      carried: [],
      lost: [...carried, ...droppedEquipment],
      protected: protectedItems,
      bodyHealth: { ...state.bodyHealth },
      conditions: [...state.conditions],
      hydration: state.hydration,
      energy: state.energy,
      missionSummary: state.raidStats ?? createEmptyRaidStats(),
      statusKey: effectiveReason === "disconnect" ? "left" : "kia"
    };
  }
  state.raidBag = [];
  state.raidRig = [];
  state.raidPocket = [];
  state.enemy = null;
  setPhase(GamePhase.RAID_RESULT);
  persistHideout();
  log(
    extracted
      ? "撤離成功。"
      : `你陣亡了（KIA · ${state.raidResult.reason}）。背包與除近戰外的裝備遺失，安全箱物資保留。`,
    extracted ? "tag-ok" : "tag-danger"
  );
  render();
}

function fireShot(aimed) {
  if (!state.enemy) return;
  addActionCost({ noise: (aimed ? 20 : 32) + (equippedItem("primary")?.noiseModifier ?? 0), energy: aimed ? 7 : 5, hydration: 2 });
  if (state.phase === GamePhase.RAID_RESULT || !state.enemy) return;
  const opticBonus = state.fieldMods?.optic ? 0.05 : 0;
  const conditionPenalty = (state.conditions.includes("Suppressed") ? 0.12 : 0) + (state.conditions.includes("Pain") ? 0.06 : 0) + (state.conditions.includes("Fracture") ? 0.1 : 0);
  const skillBonus = (state.skills.marksmanship.level ?? 0) * 0.015 + (state.facilities.armory ?? 0) * 0.02;
  const chance = calculatePlayerHitChance({
    aimed,
    skillBonus,
    weaponAccuracy: equippedItem("primary")?.accuracyModifier ?? 0,
    opticBonus,
    conditionPenalty,
    enemyFlanking: state.enemy.state === "FLANKING",
    energy: state.energy,
    hydration: state.hydration
  });
  playSound("shot");
  if (state.raidStats) state.raidStats.combat.shotsFired += 1;
  if (random() < chance) {
    const damage = calculatePlayerShotDamage({ aimed, weaponDamageBonus: equippedItem("primary")?.damageBonus ?? 0 });
    state.enemy.hp = Math.max(0, state.enemy.hp - damage);
    if (state.raidStats) {
      state.raidStats.combat.shotsHit += 1;
      state.raidStats.combat.damageToBody += damage;
    }
    log(`你${aimed ? "瞄準點射" : "快速射擊"}命中 ${state.enemy.name}（-${damage} HP）。`, "tag-ok");
  } else {
    log(`射擊未命中 ${state.enemy.name}。`, "tag-warn");
  }
  if (state.enemy.hp <= 0) {
    if (state.raidStats) {
      state.raidStats.kills.push({
        map: map.name,
        time: "--",
        name: state.enemy.name,
        level: state.enemy.level ?? "--",
        faction: state.enemy.faction ?? "Scav",
        weapon: equippedItem("primary")?.name ?? equippedItem("secondary")?.name ?? equippedItem("pistol")?.name ?? "--",
        fatalPart: "--"
      });
      state.raidStats.exp.kills += 100;
    }
    state.deadEnemyInventory = [...(state.enemy.inventory ?? []), weightedLoot(state.enemy.lootTable)].filter(Boolean);
    log(`${state.enemy.name} 已清除。屍體背包可在 Looting 模式搜尋。`, "tag-ok");
    state.enemy = null;
    state.raidMode = "looting";
  } else {
    updateEnemyState();
  }
  gainSkillXp("marksmanship", state.enemy ? 2 : 1);
  if (state.enemy) enemyTurn();
  render();
}

function lootRoom(pointId) {
  const point = state.raidLootPoints.find((lootPoint) => lootPoint.id === pointId && lootPoint.buildingId === currentBuilding().id && !lootPoint.searched);
  if (!point) return;
  if (raidInventoryCount() >= totalRaidCapacity()) {
    log("所有戰術容器皆已滿，請整理物品後再搜刮。", "tag-warn");
    return;
  }
  if (point.requiresKey && !hasRaidKey(point.requiresKey) && !state.stash.some((item) => item.id === point.requiresKey)) {
    log(`需要鑰匙才能開啟：${point.name}。`, "tag-warn");
    return;
  }
  point.searched = true;
  point.opened = true;
  state.searchedLootPoints.push(point.id);
  addActionCost({ noise: 18 * Math.max(0.65, 1 - (state.skills.scavenging.level ?? 0) * 0.05), energy: 7, hydration: 4 });
  if (state.phase === GamePhase.RAID_RESULT) return;
  const item = weightedLoot(point.lootTable);
  playSound("loot");
  gainSkillXp("scavenging", 4);
  const placed = item ? placeRaidItem(item) : false;
  log(`${point.name}搜刮完成：${item ? placed ? item.name : "容器已滿" : "沒有找到物資"}（噪音增加）。`);
  if (state.raidStats && item) {
    state.raidStats.exp.loot += 25;
    if (item.category === "attachment") state.raidStats.search.foundAttachments += 1;
    else if (item.category === "ammo") state.raidStats.search.foundProjectiles += 1;
    else if (item.category === "key") state.raidStats.search.foundKeys += 1;
    else if (item.category === "material" || item.category === "valuable") state.raidStats.search.foundBarterItems += 1;
    else if (["weapon", "armor", "gear", "equipment", "headset", "helmet", "armorVest", "sidearm", "melee", "rig", "backpack", "faceCover", "eyewear"].includes(item.category)) state.raidStats.search.foundEquipment += 1;
    else if (item.hydrationRestore || item.energyRestore) state.raidStats.search.foundFoods += 1;
  }     
  if (state.phase === GamePhase.RAID_RESULT) return;
  updateEnemyState();
  if (random() < Math.min(0.85, 0.2 + state.noise * 0.006)) {
    state.enemy = spawnEnemy();
    state.raidMode = "combat";
    updateEnemyState();
    log(`翻找引來了 ${state.enemy.name}！`, "tag-warn");
  }
  render();
}

function currentBuilding() {
  return map.buildings[state.buildingIndex];
}

function hasRaidKey(itemId) {
  return [...allRaidItems(), ...state.safeBox].some((item) => item.id === itemId);
}

function triggerEventsAtCurrentBuilding() {
  for (const event of state.eventStates.filter((entry) => entry.buildingId === currentBuilding().id && !entry.triggered)) {
    event.triggered = true;
    if (random() >= event.chance) {
      event.resolved = true;
      continue;
    }
    log(`動態事件：${event.title}。${event.description}`, "tag-warn");
    if (event.type === "airdrop") {
      state.raidLootPoints.push({ id: `event-${event.id}`, name: event.title, buildingId: event.buildingId, type: "supply-crate", lootTable: event.lootTable, searched: false, opened: false });
      event.resolved = true;
      playSound("alarm");
    } else if (event.type === "power") {
      state.generatorActive = false;
    } else if (event.type === "weather") {
      state.weather = "fog";
      event.resolved = true;
    } else if (event.type === "reinforcement") {
      if (!state.enemy) state.enemy = spawnEnemy();
      updateEnemyState();
      event.resolved = true;
      playSound("alarm");
    }
  }
}

function resolveDynamicEvent(eventId, choice) {
  const event = state.eventStates.find((entry) => entry.id === eventId && entry.triggered && !entry.resolved);
  if (!event) return;
  if (event.type === "power") {
    const cost = choice === "repair" ? 100 : 0;
    if (state.credits < cost) {
      log(`發電機維修需要 $${cost}。`, "tag-warn");
      return;
    }
    if (choice === "repair") {
      addActionCost({ noise: 8, energy: 8, hydration: 3 });
      if (state.phase === GamePhase.RAID_RESULT) return;
    }
    state.credits -= cost;
    state.generatorActive = true;
    log(choice === "repair" ? `支付 $${cost} 修復發電機；備用電力已恢復。` : "你決定放棄修復發電機。", choice === "repair" ? "tag-ok" : "tag-warn");
  } else if (event.type === "trap") {
    if (choice === "disarm") {
      addActionCost({ noise: 2, energy: 7, hydration: 2 });
      if (state.phase === GamePhase.RAID_RESULT) return;
      gainSkillXp("scavenging", 6);
      log("絆線已安全拆除。", "tag-ok");
    } else {
      const part = BODY_PARTS[5 + Math.floor(random() * 2)];
      const damage = 12 + Math.floor(random() * 9);
      state.bodyHealth[part[0]] = Math.max(0, state.bodyHealth[part[0]] - damage);
      log(`強行通過觸發陷阱，${part[1]}受到 ${damage} 點傷害。`, "tag-danger");
      playSound("alarm");
      if (state.bodyHealth.head <= 0 || state.bodyHealth.thorax <= 0) {
        finishRaid(false, { reason: "mine" });
        return;
      }
    }
  }
  event.resolved = true;
  render();
}

function activateGenerator() {
  if (state.phase !== GamePhase.IN_RAID || currentBuilding().id !== "depot" || state.generatorActive) return;
  if (state.credits < 100) {
    log("啟動備用發電機需要 $100。", "tag-warn");
    return;
  }
  addActionCost({ noise: 8, energy: 8, hydration: 3 });
  if (state.phase === GamePhase.RAID_RESULT) return;
  state.credits -= 100;
  state.generatorActive = true;
  state.eventStates.filter((event) => event.type === "power" && event.triggered).forEach((event) => { event.resolved = true; });
  log("備用發電機啟動，倉庫升降台撤離點已供電。", "tag-ok");
  playSound("alarm");
  if (state.enemy) enemyTurn();
  if (state.phase !== GamePhase.RAID_RESULT) render();
}

function canUseExit(exit) {
  const requirement = exit.requirements ?? { type: "none" };
  if (requirement.type === "key") return hasRaidKey(requirement.itemId);
  if (requirement.type === "credits") return state.credits >= requirement.amount;
  if (requirement.type === "generator") return state.generatorActive;
  return true;
}

function selectExit(exitId) {
  const exit = map.exits.find((entry) => entry.id === exitId && entry.buildingId === currentBuilding().id);
  if (!exit || !canUseExit(exit) || state.enemy || state.phase !== GamePhase.IN_RAID) return;
  const requirement = exit.requirements ?? { type: "none" };
  if (requirement.type === "credits") state.credits -= requirement.amount;
  state.currentExit = exit;
  beginExtraction();
}

function advanceBuilding() {
  const next = currentBuilding().connections
    ?.map((id) => map.buildings.find((building) => building.id === id))
    .find((building) => building && (!building.locked || hasRaidKey(building.keyRequired)));
  if (next) moveToBuilding(next.id);
  else log("沒有可通行的相鄰節點；查看地圖上的條件出口或門禁。", "tag-warn");
}

function moveToBuilding(buildingId) {
  if (state.enemy || state.phase !== GamePhase.IN_RAID) return;
  const target = map.buildings.find((building) => building.id === buildingId);
  if (!target || !currentBuilding().connections?.includes(target.id)) return;
  if (target.locked && !hasRaidKey(target.keyRequired)) {
    log(`${target.name}門禁上鎖，需要鑰匙卡：${target.keyRequired}。`, "tag-warn");
    return;
  }
  addActionCost({ noise: isOverweight() ? 9 : 5, energy: 12, hydration: 5 });
  if (state.phase === GamePhase.RAID_RESULT) return;
  state.buildingIndex = map.buildings.indexOf(target);
  gainSkillXp("endurance", 2);
  state.inCover = false;
  log(`移動至 ${target.name}（節點 ${state.buildingIndex + 1}/${map.buildings.length}）。`);
  if (state.raidStats) state.raidStats.exp.explore += 20;
  if (random() < Math.min(0.75, 0.18 + state.noise * 0.006)) {
    state.enemy = spawnEnemy();
    updateEnemyState();
    log(`${state.enemy.name} 注意到你的動靜！`, "tag-warn");
  }
  render();
}

function beginExtraction() {
  setPhase(GamePhase.EXTRACTING);
  const exit = state.currentExit ?? map.exits.find((entry) => entry.requirements.type === "none") ?? map.exits[0];
  state.currentExit = exit;
  state.extractTurnsLeft = exit.extractTurns;
  log(`抵達撤離點：${exit.name}！需撐過 ${state.extractTurnsLeft} 回合撤離倒數。`, "tag-ok");
  playSound("extract");
  if (random() < 0.55) {
    state.enemy = spawnEnemy();
    updateEnemyState();
    log(`撤離點遭到 ${state.enemy.name} 伏擊！`, "tag-danger");
  }
  render();
}

function takeCover() {
  addActionCost({ noise: 1, energy: 5, hydration: 2 });
  if (state.phase === GamePhase.RAID_RESULT) return;
  state.inCover = true;
  state.raidMode = "combat";
  log(`已進入掩體（掩體係數 ${Math.round((currentBuilding().cover ?? 0) * 100)}%），敵方命中率降低。`, "tag-ok");
  if (state.enemy) enemyTurn();
  if (state.phase !== GamePhase.RAID_RESULT) render();
}

function suppressEnemy() {
  if (!state.enemy) return;
  addActionCost({ noise: 28, energy: 14, hydration: 4 });
  if (state.phase === GamePhase.RAID_RESULT || !state.enemy) return;
  state.enemy.suppressedTurns = 1;
  state.enemy.accuracy = Math.max(0.1, state.enemy.accuracy - 0.18);
  log(`壓制火力迫使 ${state.enemy.name} 暫避，命中率下降。`, "tag-warn");
  updateEnemyState();
  enemyTurn();
  if (state.phase !== GamePhase.RAID_RESULT) render();
}

function tacticalRetreat() {
  if (![GamePhase.IN_RAID, GamePhase.EXTRACTING].includes(state.phase) || !state.enemy) return;
  const wasExtracting = state.phase === GamePhase.EXTRACTING;
  const previous = currentBuilding().connections
    ?.map((id) => map.buildings.find((building) => building.id === id))
    .filter((building) => building && (!building.locked || hasRaidKey(building.keyRequired)))
    .sort((a, b) => map.buildings.indexOf(a) - map.buildings.indexOf(b))[0];
  if (!previous) {
    log("沒有可撤離的相鄰路線。", "tag-warn");
    return;
  }
  addActionCost({ noise: 10, energy: 16, hydration: 6 });
  if (state.phase === GamePhase.RAID_RESULT) return;
  state.enemy = null;
  if (wasExtracting) {
    if (state.currentExit?.requirements?.type === "credits") state.credits += state.currentExit.requirements.amount;
    state.currentExit = null;
    state.extractTurnsLeft = 0;
    setPhase(GamePhase.IN_RAID);
  }
  state.buildingIndex = map.buildings.indexOf(previous);
  state.inCover = false;
  log(`你脫離交火並離開 ${wasExtracting ? state.currentExit?.name ?? "撤離區" : "交火地點"}，撤至 ${previous.name}。`, "tag-warn");
  playSound("alarm");
  if (state.phase !== GamePhase.RAID_RESULT) render();
}

function lootDeadEnemy(index) {
  const item = state.deadEnemyInventory[index];
  if (!item || raidInventoryCount() >= totalRaidCapacity()) {
    log("戰術容器已滿，無法搜刮敵人物品。", "tag-warn");
    return;
  }
  addActionCost({ noise: 7, energy: 6, hydration: 3 });
  if (state.phase === GamePhase.RAID_RESULT) return;
  state.deadEnemyInventory.splice(index, 1);
  placeRaidItem(item);
  gainSkillXp("scavenging", 2);
  log(`從敵人背包取得：${item.name}。`, "tag-ok");
  if (state.raidStats) {
    state.raidStats.search.searchedBodies += 1;
    state.raidStats.exp.loot += 15;
  }
  if (state.enemy) enemyTurn();
  if (state.phase !== GamePhase.RAID_RESULT) render();
}

function holdExtract() {
  addActionCost({ noise: 2, energy: 8, hydration: 5 });
  if (state.phase !== GamePhase.EXTRACTING || state.phase === GamePhase.RAID_RESULT) return;
  if (state.enemy) enemyTurn();
  if (state.phase !== GamePhase.EXTRACTING) return;
  state.extractTurnsLeft -= 1;
  log(`撤離信標充能中… 剩餘 ${Math.max(0, state.extractTurnsLeft)} 回合。`);
  if (state.extractTurnsLeft <= 0) finishRaid(true);
  else render();
}

function moveToSafeBox(index) {
  const location = typeof index === "object" ? index : { container: "raidBag", index };
  const source = getRaidContainer(location.container);
  const itemIndex = Number.isInteger(location.index) ? location.index : 0;
  if (state.safeBox.length >= SAFE_CONTAINER_CAPACITY) return;
  const [item] = source.splice(itemIndex, 1);
  if (!item) return;
  state.safeBox.push(item);
  addActionCost({ noise: 1, energy: 2, hydration: 1 });
  persistHideout();
  if (state.phase === GamePhase.RAID_RESULT) return;
  log(`${item.name} 已放入安全箱；陣亡時仍會保留。`, "tag-ok");
  if (state.enemy) enemyTurn();
  if (state.phase !== GamePhase.RAID_RESULT) render();
}

function useBandage(index) {
  const location = typeof index === "object" ? index : { container: "raidBag", index };
  const bag = getRaidContainer(location.container);
  const itemIndex = Number.isInteger(location.index) ? location.index : 0;
  const item = bag[itemIndex];
  if (!item || (!item.heal && !item.hydrationRestore && !item.energyRestore)) return;
  if (item.heal && totalBodyHealth() >= TOTAL_BODY_HP && !state.conditions.includes("Bleeding")) return;
  const [used] = bag.splice(itemIndex, 1);
  playSound("loot");
  if (used.heal) {
    const injured = BODY_PARTS.filter(([id]) => state.bodyHealth[id] < BODY_PARTS.find((part) => part[0] === id)[2]);
    let remaining = used.heal;
    injured.sort((a, b) => {
      const maxA = a[2];
      const maxB = b[2];
      return state.bodyHealth[a[0]] / maxA - state.bodyHealth[b[0]] / maxB;
    });
    for (const [id, , max] of injured) {
      const restored = Math.min(remaining, max - state.bodyHealth[id]);
      state.bodyHealth[id] += restored;
      remaining -= restored;
      if (!remaining) break;
    }
    state.conditions = state.conditions.filter((condition) => condition !== "Bleeding");
    log(`使用${used.name}，治療傷勢並止血。`, "tag-ok");
    if (state.raidStats) { state.raidStats.health.totalHealing += used.heal; state.raidStats.exp.heal += 15; }
  }
  if (used.hydrationRestore) {
    state.hydration = Math.min(100, state.hydration + used.hydrationRestore);
    if (state.raidStats) state.raidStats.health.totalRehydration += used.hydrationRestore;
  }
  if (used.energyRestore) {
    state.energy = Math.min(100, state.energy + used.energyRestore);
    if (state.raidStats) state.raidStats.health.totalEnergyIntake += used.energyRestore;
  }
  if (used.hydrationRestore || used.energyRestore) {
    log(`使用${used.name}，補充生存狀態。`, "tag-ok");
  }
  addActionCost({ noise: 0, energy: 2, hydration: 1 });
  persistHideout();
  if (state.phase === GamePhase.RAID_RESULT) return;
  if (state.enemy) enemyTurn();
  if (state.phase !== GamePhase.RAID_RESULT) render();
}

function takeFromStash(index) {
  const destination = ["tacticalRig", "pocket", "backpack"].find((container) => state[container].length < CONTAINER_CAPACITY[container]);
  if (!destination) {
    log("戰術容器已滿，無法從倉庫取出物品。", "tag-warn");
    return;
  }
  const [item] = state.stash.splice(index, 1);
  if (!item) return;
  state[destination].push(item);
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

function storeContainerItem(container, index) {
  const item = state[container].splice(index, 1)[0];
  if (!item) return;
  state.stash.push(item);
  persistHideout();
  render();
}

function equipInventoryItem(container, index, targetSlot = null) {
  const candidate = state[container]?.[index];
  if (!candidate?.equipmentSlot) return;
  const slot = targetSlot ?? candidate.equipmentSlot;
  if (!canEquipItemInSlot(candidate, slot)) {
    log("此物品與目標裝備槽不相符。", "tag-warn");
    return;
  }
  if (slot === "tacticalRig" || slot === "backpack") {
    const capacity = (candidate.slots ?? 0) + (slot === "backpack" ? (state.facilities.storage ?? 0) * 2 : 0);
    const removedFromContainer = container === slot ? 1 : 0;
    if (state[slot].length - removedFromContainer > capacity) {
      log(`先收起 ${slot === "tacticalRig" ? "戰術胸掛" : "背包"}內多出的物品，才能更換裝備。`, "tag-warn");
      return;
    }
  }
  const previousId = state.equipment[slot];
  const [item] = state[container].splice(index, 1);
  if (previousId) {
    const previous = items.find((entry) => entry.id === previousId);
    if (previous) state.stash.push(structuredClone(previous));
  }
  state.equipment[slot] = item.id;
  updateContainerCapacities();
  persistHideout();
  render();
}

function equipFromStash(index, targetSlot = null) {
  equipInventoryItem("stash", index, targetSlot);
}

function unequipEquipment(slot) {
  if ((slot === "tacticalRig" || slot === "backpack") && state[slot].length) {
    log("請先清空容器，再卸下裝備。", "tag-warn");
    return;
  }
  const item = equippedItem(slot);
  if (!item) return;
  state.equipment[slot] = null;
  state.stash.push(structuredClone(item));
  updateContainerCapacities();
  persistHideout();
  render();
}

const WEAPON_SLOTS = ["primary", "secondary"];

function isWeaponSlotSwap(source, destination) {
  return source?.kind === "equipment"
    && destination?.kind === "equipment"
    && WEAPON_SLOTS.includes(source.slot)
    && WEAPON_SLOTS.includes(destination.slot)
    && source.slot !== destination.slot;
}

function swapWeaponSlots(fromSlot, toSlot) {
  const result = planEquipmentSwap(state.equipment, fromSlot, toSlot, new Map(items.map((item) => [item.id, item])));
  if (!result.ok) {
    if (result.reason !== "invalid-slots") log("此物品與目標裝備槽不相符。", "tag-warn");
    return;
  }
  state.equipment = result.equipment;
  persistHideout();
  render();
}

function moveDraggedItem(source, destination) {
  if (!source || !destination) return;
  const hideoutContainers = ["tacticalRig", "pocket", "backpack", "safeBox"];

  if (destination.kind === "equipment") {
    if (isWeaponSlotSwap(source, destination)) {
      if (state.phase === GamePhase.HIDEOUT
        || ([GamePhase.IN_RAID, GamePhase.EXTRACTING].includes(state.phase) && state.raidCharacterTab === "loadout")) {
        swapWeaponSlots(source.slot, destination.slot);
      }
      return;
    }
    if (source.kind === "raidContainer") {
      if (!["raidRig", "raidPocket", "raidBag", "safeBox"].includes(source.container)) return;
      const container = getRaidContainer(source.container);
      const item = container?.[source.index];
      if ([GamePhase.IN_RAID, GamePhase.EXTRACTING].includes(state.phase) && state.raidCharacterTab === "loadout" && item) {
        if (canEquipItemInSlot(item, destination.slot)) equipFromRaidInventory(source.container, source.index, destination.slot);
        else log("此物品與目標裝備槽不相符。", "tag-warn");
      }
      return;
    }
    if (state.phase !== GamePhase.HIDEOUT
      || !["stash", "container"].includes(source.kind)
      || (source.kind === "container" && !hideoutContainers.includes(source.container))) return;
    const sourceContainer = source.kind === "stash" ? "stash" : source.container;
    const item = state[sourceContainer]?.[source.index];
    if (item) {
      if (canEquipItemInSlot(item, destination.slot)) equipInventoryItem(sourceContainer, source.index, destination.slot);
      else log("此物品與目標裝備槽不相符。", "tag-warn");
    }
    return;
  }

  if ([GamePhase.IN_RAID, GamePhase.EXTRACTING].includes(state.phase)) {
    const raidContainers = ["raidRig", "raidPocket", "raidBag", "safeBox"];
    const raidSource = source.kind === "raidContainer" && raidContainers.includes(source.container);
    const equipmentSource = source.kind === "equipment" && EQUIPMENT_SLOTS.some(([slot]) => slot === source.slot);
    if (!raidSource && !equipmentSource) return;

    if (destination.kind === "raidContainer" && raidContainers.includes(destination.container)) {
      const target = getRaidContainer(destination.container);
      if (source.kind === "equipment") {
        if (destination.container === "safeBox") {
          log("裝備不能直接放入安全箱。", "tag-warn");
          return;
        }
        if ((source.slot === "tacticalRig" && state.raidRig.length)
          || (source.slot === "backpack" && state.raidBag.length)) {
          log("先清空裝備內的物品，才能卸下戰術胸掛或背包。", "tag-warn");
          return;
        }
        const item = equippedItem(source.slot);
        if (!item) return;
        if (target.length >= CONTAINER_CAPACITY[destination.container === "raidRig" ? "tacticalRig" : destination.container === "raidPocket" ? "pocket" : "backpack"]) {
          log("此容器已滿，無法卸下裝備至此。", "tag-warn");
          return;
        }
        if ((source.slot === "tacticalRig" && destination.container === "raidRig")
          || (source.slot === "backpack" && destination.container === "raidBag")) {
          log("無法將容器裝備放入自身容器。", "tag-warn");
          return;
        }
        state.equipment[source.slot] = null;
        target.push(structuredClone(item));
        updateContainerCapacities();
        persistHideout();
        render();
        return;
      }

      if (!Number.isInteger(source.index)) return;
      if (source.container === destination.container) return;
      const raidContainersState = {
        raidRig: state.raidRig,
        raidPocket: state.raidPocket,
        raidBag: state.raidBag,
        safeBox: state.safeBox
      };
      const capacities = {
        raidRig: CONTAINER_CAPACITY[getContainerCapacityKey("raidRig")],
        raidPocket: CONTAINER_CAPACITY[getContainerCapacityKey("raidPocket")],
        raidBag: CONTAINER_CAPACITY[getContainerCapacityKey("raidBag")],
        safeBox: SAFE_CONTAINER_CAPACITY
      };
      const result = moveItemBetweenContainers(raidContainersState, source.container, source.index, destination.container, capacities);
      if (!result.ok) {
        if (result.reason === "full") log("此容器已滿，無法放入物品。", "tag-warn");
        return;
      }
      state.raidRig = result.containers.raidRig;
      state.raidPocket = result.containers.raidPocket;
      state.raidBag = result.containers.raidBag;
      state.safeBox = result.containers.safeBox;
      persistHideout();
      render();
      return;
    }

    return;
  }

  if (state.phase !== GamePhase.HIDEOUT) return;
  const sourceEquipment = source.kind === "equipment" && EQUIPMENT_SLOTS.some(([slot]) => slot === source.slot);
  const sourceContainer = source.kind === "stash" ? "stash"
    : source.kind === "container" && hideoutContainers.includes(source.container) ? source.container : null;
  if (!sourceEquipment && (!sourceContainer || !Number.isInteger(source.index))) return;

  if (destination.kind === "stash") {
    if (sourceContainer === "stash") return;
    if (sourceEquipment) {
      if ((source.slot === "tacticalRig" || source.slot === "backpack") && state[source.slot].length) {
        log("請先清空容器，再卸下裝備。", "tag-warn");
        return;
      }
      const item = equippedItem(source.slot);
      if (!item) return;
      state.equipment[source.slot] = null;
      state.stash.push(structuredClone(item));
      updateContainerCapacities();
    } else {
      const containers = {
        stash: state.stash,
        tacticalRig: state.tacticalRig,
        pocket: state.pocket,
        backpack: state.backpack,
        safeBox: state.safeBox
      };
      const result = moveItemBetweenContainers(containers, sourceContainer, source.index, "stash", { stash: Infinity });
      if (!result.ok) return;
      state.stash = result.containers.stash;
      state.tacticalRig = result.containers.tacticalRig;
      state.pocket = result.containers.pocket;
      state.backpack = result.containers.backpack;
      state.safeBox = result.containers.safeBox;
    }
  } else if (destination.kind === "container" && hideoutContainers.includes(destination.container)) {
    if (sourceContainer === destination.container) return;
    if (sourceEquipment && source.slot === destination.container) return;
    const target = state[destination.container];
    const targetCapacity = CONTAINER_CAPACITY[getContainerCapacityKey(destination.container)];
    if (target.length >= targetCapacity) {
      log("此容器已滿，無法放入物品。", "tag-warn");
      return;
    }
    if (sourceEquipment) {
      if ((source.slot === "tacticalRig" || source.slot === "backpack") && state[source.slot].length) {
        log("請先清空容器，再卸下裝備。", "tag-warn");
        return;
      }
      const item = equippedItem(source.slot);
      if (!item) return;
      state.equipment[source.slot] = null;
      target.push(structuredClone(item));
      updateContainerCapacities();
    } else {
      const containers = {
        stash: state.stash,
        tacticalRig: state.tacticalRig,
        pocket: state.pocket,
        backpack: state.backpack,
        safeBox: state.safeBox
      };
      const capacities = {
        stash: Infinity,
        tacticalRig: CONTAINER_CAPACITY.tacticalRig,
        pocket: CONTAINER_CAPACITY.pocket,
        backpack: CONTAINER_CAPACITY.backpack,
        safeBox: SAFE_CONTAINER_CAPACITY
      };
      const result = moveItemBetweenContainers(containers, sourceContainer, source.index, destination.container, capacities);
      if (!result.ok) return;
      state.stash = result.containers.stash;
      state.tacticalRig = result.containers.tacticalRig;
      state.pocket = result.containers.pocket;
      state.backpack = result.containers.backpack;
      state.safeBox = result.containers.safeBox;
    }
  } else {
    return;
  }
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

function returnToHideout() {
  setPhase(GamePhase.HIDEOUT);
  restoreBlackedLimbs();
  state.buildingIndex = 0;
  state.noise = 0;
  state.extractTurnsLeft = 0;
  state.enemy = null;
  state.raidBag = [];
  persistHideout();
  setHideoutTab("loadout");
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
    state.facilities = { medical: 0, armory: 0, storage: 0, intel: 0, ...imported.facilities };
    state.equipment = { ...STARTER_EQUIPMENT, ...imported.equipment };
    updateContainerCapacities();
    state.backpack = imported.backpack;
    state.tacticalRig = imported.tacticalRig;
    state.pocket = imported.pocket.slice(0, CONTAINER_CAPACITY.pocket);
    state.safeBox = imported.safeBox.slice(0, SAFE_CONTAINER_CAPACITY);
    state.stash = imported.stash;
    state.bodyHealth = { ...INITIAL_BODY_HEALTH, ...(imported.bodyHealth ?? {}) };
    state.hp = totalBodyHealth();
    state.maxHp = TOTAL_BODY_HP;
    state.hydration = imported.hydration;
    state.energy = imported.energy;
    state.conditions = imported.conditions;
    state.vendorReputation = imported.vendorReputation;
    state.missions = imported.missions;
    state.skills = imported.skills;
    state.market = imported.market ?? {};
    state.storyQuests = imported.storyQuests;
    state.npcReputation = imported.npcReputation;
    state.audioEnabled = imported.audioEnabled;
    state.seed = normalizeSeed(imported.seed);
    raidRandom = createSeededRandom(state.seed);
    state.selectedVendor = vendors[0]?.id ?? state.selectedVendor;
    machine.reset(GamePhase.HIDEOUT);
    state.phase = machine.phase;
    state.buildingIndex = 0;
    state.noise = 0;
    state.extractTurnsLeft = 0;
    state.raidBag = [];
    state.raidRig = [];
    state.raidPocket = [];
    state.raidLootPoints = [];
    state.searchedLootPoints = [];
    state.deadEnemyInventory = [];
    state.raidMode = "combat";
    state.inCover = false;
    state.fieldMods = {};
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

function renderLoadout() {
  const character = document.querySelector("#loadoutCharacter");
  character.hidden = state.characterTab !== "loadout";
  document.querySelector("#healthStats").hidden = state.characterTab !== "health";
  const weight = totalLoadoutWeight();
  character.replaceChildren();
  if (state.characterTab === "health") {
    renderHealthStats();
    return;
  }
  renderSkills();
  renderRecoveryInfo();
  renderOperatorLoadout(character, weight);

  const inventory = document.querySelector("#loadoutInventory");
  inventory.replaceChildren();
  const rigName = equippedItem("tacticalRig")?.name ?? "未裝備";
  const backpackName = equippedItem("backpack")?.name ?? "未裝備";
  inventory.append(inventoryGroup(`Tactical Rig · ${rigName}`, state.tacticalRig, `${state.tacticalRig.length}/${CONTAINER_CAPACITY.tacticalRig} slots`, () => [], (item, index) => ({ kind: "container", container: "tacticalRig", index }), { kind: "container", container: "tacticalRig" }));
  inventory.append(inventoryGroup("Pocket", state.pocket, `${state.pocket.length}/${CONTAINER_CAPACITY.pocket} slots`, () => [], (item, index) => ({ kind: "container", container: "pocket", index }), { kind: "container", container: "pocket" }));
  inventory.append(inventoryGroup(`Backpack · ${backpackName}`, state.backpack, `${state.backpack.length}/${CONTAINER_CAPACITY.backpack} slots`, () => [], (item, index) => ({ kind: "container", container: "backpack", index }), { kind: "container", container: "backpack" }));
  inventory.append(inventoryGroup("Safe Container", state.safeBox, `${state.safeBox.length}/${SAFE_CONTAINER_CAPACITY} slot`, () => [], (item, index) => ({ kind: "container", container: "safeBox", index }), { kind: "container", container: "safeBox" }));
}

function renderOperatorLoadout(container, weight = totalLoadoutWeight()) {
  container.replaceChildren(metricGrid([
    ["TOTAL HP", `${totalBodyHealth()} / ${TOTAL_BODY_HP}`],
    ["TOTAL WEIGHT", `${weight.toFixed(1)} kg`]
  ]));
  appendSectionLabel(container, "EQUIPMENT");
  const equipmentList = document.createElement("div");
  equipmentList.className = "equipment-grid";
  EQUIPMENT_SLOTS.forEach(([slot, label]) => {
    const row = document.createElement("div");
    row.className = `equipment-slot equipment-slot-${slot}`;
    const slotLabel = document.createElement("span");
    const slotValue = document.createElement("strong");
    slotLabel.textContent = label;
    const item = equippedItem(slot);
    const capacity = slot === "tacticalRig" || slot === "backpack" ? CONTAINER_CAPACITY[slot] : null;
    slotValue.textContent = capacity === null ? item?.name ?? "空" : `${item?.name ?? "空"} · ${capacity} 格`;
    row.append(slotLabel, slotValue);
    const canManageEquipment = state.phase === GamePhase.HIDEOUT
      || ([GamePhase.IN_RAID, GamePhase.EXTRACTING].includes(state.phase) && state.raidCharacterTab === "loadout");
    if (canManageEquipment) {
      setDropTarget(row, { kind: "equipment", slot });
    }
    if (canManageEquipment && item) {
      setDragSource(row, { kind: "equipment", slot });
    }
    if (state.phase === GamePhase.HIDEOUT && item) {
      row.append(makeButton("卸下", () => unequipEquipment(slot), {
        disabled: true
      }));
    }
    equipmentList.append(row);
  });
  container.append(equipmentList);
}

function renderHealthStats() {
  const health = document.querySelector("#healthStats");
  document.querySelector("#loadoutCharacter").hidden = true;
  health.hidden = false;
  renderOperatorStatus(health);
}

function renderOperatorStatus(container) {
  renderCharacterStatus(container, { state, bodyParts: BODY_PARTS, totalBodyHealth, totalBodyHp: TOTAL_BODY_HP, statusMetric });
}

function renderSkills() {
  const skillStats = document.querySelector("#skillStats");
  skillStats.replaceChildren();
  const skillLabels = [["marksmanship", "射擊／後座力控制"], ["scavenging", "搜刮與匿蹤"], ["endurance", "負重與耐力"]];
  skillLabels.forEach(([id, label]) => {
    const skill = state.skills[id];
    const row = document.createElement("div");
    row.className = "skill-row";
    const title = document.createElement("span");
    title.textContent = `${label} · Lv.${skill.level}`;
    row.append(title, statusMetric("XP", skill.xp, 100));
    skillStats.append(row);
  });
}

function recoveryQuote() {
  const missingHealth = TOTAL_BODY_HP - totalBodyHealth();
  const missingHydration = 100 - state.hydration;
  const missingEnergy = 100 - state.energy;
  const treatmentCost = Math.ceil(
    (missingHealth * 0.45 + missingHydration * 0.7 + missingEnergy * 0.4)
    * (1 - (state.facilities.medical ?? 0) * 0.12)
  );
  return { missingHealth, missingHydration, missingEnergy, treatmentCost };
}

function renderRecoveryInfo() {
  const { missingHealth, missingHydration, missingEnergy, treatmentCost } = recoveryQuote();
  const needs = [];
  if (missingHealth) needs.push(`傷勢 ${missingHealth} HP`);
  if (missingHydration) needs.push(`水分 ${missingHydration}%`);
  if (missingEnergy) needs.push(`能量 ${missingEnergy}%`);
  if (state.conditions.length) needs.push(`異常狀態 ${state.conditions.join("、")}`);

  const hint = document.querySelector("#recoveryHint");
  hint.textContent = `治療所有部位、補滿水分與能量並清除異常狀態。${needs.length ? `目前待處理：${needs.join(" · ")}` : "目前無需治療或回補。"}`;
  hint.classList.toggle("tag-warn", state.credits < treatmentCost);
  if (state.credits < treatmentCost) {
    hint.textContent += ` 資金不足，尚缺 $${treatmentCost - state.credits}。`;
  }
  document.querySelector("#recoveryPrice").textContent = `$${treatmentCost}`;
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
  setDropTarget(group, { kind: "stash" });
  state.stash.forEach((item, index) => list.append(itemRow(item, [], { kind: "stash", index })));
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
    row.querySelector("strong").textContent = spawn.name;
    routeList.append(row);
  });
  map.exits.forEach((exit) => {
    const row = document.createElement("div");
    row.className = "route-row exit-row";
    row.innerHTML = "<span>⚑ 條件撤離</span><strong></strong>";
    const requirement = exit.requirements?.type === "key" ? `鑰匙 ${items.find((item) => item.id === exit.requirements.itemId)?.name ?? exit.requirements.itemId}`
      : exit.requirements?.type === "credits" ? `$${exit.requirements.amount}`
        : exit.requirements?.type === "generator" ? "需修復發電機" : "無條件";
    row.querySelector("strong").textContent = `${exit.name} · ${requirement}`;
    routeList.append(row);
  });
  route.append(routeTitle, routeInfo, routeList);
  const summary = document.createElement("section");
  summary.className = "map-card";
  summary.innerHTML = `<h3>Mission Intel</h3><p class="map-caption">沿連線自由選擇路線，注意鑰匙門禁。撤離點分散在不同建築，完成條件後可就地呼叫撤離。</p><div class="exit-marker">出口倒數：${Math.min(...map.exits.map((exit) => exit.extractTurns))}–${Math.max(...map.exits.map((exit) => exit.extractTurns))} 回合</div>`;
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
    ["武器", equippedItem("primary")?.name ?? "未裝備"],
    ["負重", `${totalLoadoutWeight().toFixed(1)} kg${isOverweight() ? " · 超重" : ""}`],
    ["Total HP", `${totalBodyHealth()}/${TOTAL_BODY_HP}${state.bodyHealth.head <= 0 || state.bodyHealth.thorax <= 0 ? " · 無法部署" : ""}`],
    ["Tactical Rig / Pocket", `${state.tacticalRig.length}/${CONTAINER_CAPACITY.tacticalRig} · ${state.pocket.length}/${CONTAINER_CAPACITY.pocket} 格`],
    ["背包", `${state.backpack.length}/${CONTAINER_CAPACITY.backpack} 格`],
    ["安全箱", `${state.safeBox.length}/${SAFE_CONTAINER_CAPACITY} 格（陣亡保留）`],
    ["預計噪音基線", `${map.baseNoise}`],
    ["Raid Seed", document.querySelector("#raidSeed").value || "部署時自動產生"]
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
  const currentHp = totalBodyHealth();
  const isCriticalBody = state.bodyHealth.head <= 0 || state.bodyHealth.thorax <= 0;
  const isLowHp = currentHp < TOTAL_BODY_HP;
  if (isLowHp || isCriticalBody) {
    const warning = document.createElement("p");
    warning.className = "preflight-warning tag-danger";
    warning.textContent = isCriticalBody
      ? `警告：PMC 血量極低（${currentHp}/${TOTAL_BODY_HP}，關鍵部位已受重創），仍可強行部署但風險極高。`
      : `警告：PMC 處於受傷狀態（${currentHp}/${TOTAL_BODY_HP}），建議先回補；仍可直接開始戰局。`;
    card.append(warning);
  }
  preflight.append(card);
}

function renderHideout() {
  renderLoadout();
  renderStorage();
  renderVendorShop();
  renderMissions();
  renderFacilities();
  renderDeploy();
}

function renderRaidMap() {
  renderRaidMapView({
    container: document.querySelector("#raidMap"), state, map, items, currentBuilding,
    hasRaidKey, moveToBuilding, activateGenerator, selectExit, canUseExit,
    resolveDynamicEvent, makeButton, textLine, phase: GamePhase
  });
}

function renderRaidInventory() {
  renderRaidInventoryView({
    inventory: document.querySelector("#raidInventory"),
    inventoryHelp: document.querySelector("#raidInventoryHelp"),
    state, capacity: CONTAINER_CAPACITY, safeContainerCapacity: SAFE_CONTAINER_CAPACITY,
    equippedItem, totalBodyHealth, totalBodyHp: TOTAL_BODY_HP, inventoryGroup,
    equipFromRaidInventory, useItem: useBandage, moveToSafeBox, lootDeadEnemy,
    raidInventoryCount, totalRaidCapacity
  });
}

function renderRaid() {
  const currentLocation = state.phase === GamePhase.EXTRACTING ? "撤離點" : currentBuilding().name;
  document.querySelector("#locationView").textContent = currentLocation;
  state.hp = totalBodyHealth();
  state.maxHp = TOTAL_BODY_HP;
  document.querySelector("#raidStatus").innerHTML = `<span>HP <strong>${state.hp}/${state.maxHp}</strong></span><span>NOISE <strong>${state.noise}</strong></span><span>AREA <strong>${Math.min(state.buildingIndex + 1, map.buildings.length)}/${map.buildings.length}</strong></span>`;
  syncRaidCharacterTabs();
  renderRaidCharacter();
  renderRaidMap();
  renderRaidInventory();
  renderRaidActions();
}

function renderRaidCharacter() {
  const character = document.querySelector("#raidCharacter");
  character.replaceChildren();
  if (state.raidCharacterTab === "status") {
    renderOperatorStatus(character);
    return;
  }

  renderOperatorLoadout(character);
}

function renderRaidActions() {
  const actions = document.querySelector("#actions");
  actions.replaceChildren();
  if (state.phase === GamePhase.IN_RAID) {
    if (state.enemy) {
      actions.append(makeButton("快速射擊 [1]", () => fireShot(false), { className: "primary-button" }));
      actions.append(makeButton("瞄準點射 [2]", () => fireShot(true)));
      actions.append(makeButton("壓制射擊 [3]", suppressEnemy));
      actions.append(makeButton(state.inCover ? "已在掩體" : "尋找掩體 [4]", takeCover, { disabled: state.inCover }));
      actions.append(makeButton("戰術撤退 [R]", tacticalRetreat));
    }
    const points = state.raidLootPoints.filter((point) => point.buildingId === currentBuilding().id && !point.searched);
    points.forEach((point) => actions.append(makeButton(`搜刮：${point.name} [L]`, () => lootRoom(point.id), {
      disabled: Boolean(state.enemy) || raidInventoryCount() >= totalRaidCapacity() || (point.requiresKey && !hasRaidKey(point.requiresKey)),
      className: "primary-button"
    })));
    if (state.deadEnemyInventory.length) state.deadEnemyInventory.forEach((item, index) => actions.append(makeButton(`搜屍：${item.name}`, () => lootDeadEnemy(index), { disabled: Boolean(state.enemy) || raidInventoryCount() >= totalRaidCapacity() })));
    if (!state.enemy) actions.append(makeButton("移動至相鄰節點 [M]", advanceBuilding));
  } else if (state.phase === GamePhase.EXTRACTING) {
    if (state.enemy) {
      actions.append(makeButton("瞄準點射 [2]", () => fireShot(true), { className: "primary-button" }));
      actions.append(makeButton("壓制射擊 [3]", suppressEnemy));
      actions.append(makeButton("戰術撤退 [R]", tacticalRetreat));
    }
    actions.append(makeButton(`固守撤離倒數 [E] · ${state.extractTurnsLeft}`, holdExtract, { className: "primary-button" }));
  }
}

function setCharacterTab(tab) {
  state.characterTab = tab;
  document.querySelectorAll("[data-character-tab]").forEach((button) => {
    button.classList.toggle("active", button.dataset.characterTab === tab);
    button.setAttribute("aria-selected", String(button.dataset.characterTab === tab));
  });
  renderLoadout();
}

function setRaidCharacterTab(tab) {
  state.raidCharacterTab = tab;
  syncRaidCharacterTabs();
  renderRaidCharacter();
  renderRaidInventory();
}

function syncRaidCharacterTabs() {
  document.querySelectorAll("[data-raid-character-tab]").forEach((button) => {
    const selected = button.dataset.raidCharacterTab === state.raidCharacterTab;
    button.classList.toggle("active", selected);
    button.setAttribute("aria-selected", String(selected));
  });
}

function renderResult() {
  renderResultView({
    result: state.raidResult,
    mapName: map.name,
    locationName: currentBuilding().name,
    activePage: state.resultPage,
    onPageChange: (page) => {
      state.resultPage = page;
      renderResult();
    }
  });
}

function render() {
  closeAllInspectWindows();
  closeItemContextMenu();
  document.querySelector("#hud").innerHTML = `<span>階段 <strong>${state.phase}</strong></span><span>Funds <strong>$${state.credits}</strong></span>`;
  document.querySelector("#toggleAudio").textContent = `音效：${state.audioEnabled ? "開啟" : "關閉"}`;
  document.querySelector("#toggleAudio").setAttribute("aria-pressed", String(state.audioEnabled));
  document.querySelector("#hideoutView").hidden = state.phase !== GamePhase.HIDEOUT;
  document.querySelector("#raidView").hidden = state.phase !== GamePhase.IN_RAID && state.phase !== GamePhase.EXTRACTING;
  document.querySelector("#resultView").hidden = state.phase !== GamePhase.RAID_RESULT;
  if (state.phase === GamePhase.HIDEOUT) renderHideout();
  if (state.phase === GamePhase.IN_RAID || state.phase === GamePhase.EXTRACTING) renderRaid();
  if (state.phase === GamePhase.RAID_RESULT) renderResult();
}

let contextMenuEl = null;

function closeItemContextMenu() {
  if (contextMenuEl) {
    contextMenuEl.remove();
    contextMenuEl = null;
  }
}

function canUseItem(item) {
  return Boolean(item?.heal || item?.hydrationRestore || item?.energyRestore || item?.category === "medical" || item?.category === "food");
}

function canInstallItem(item) {
  return Boolean(item?.equipmentSlot || item?.modSlot);
}

function openItemContextMenu(clientX, clientY, source) {
  closeItemContextMenu();
  if (!source) return;

  const list = source.kind === "stash"
    ? state.stash
    : source.kind === "container"
      ? state[source.container]
      : source.kind === "raidContainer"
        ? getRaidContainer(source.container)
        : null;
  const item = source.kind === "equipment" ? equippedItem(source.slot) : list?.[source.index];
  if (!item) return;

  const menu = document.createElement("div");
  menu.className = "item-context-menu";
  menu.setAttribute("role", "menu");

  const actions = [
    {
      label: "Inspect window",
      disabled: false,
      handler: () => {
        openInspectWindow(item, source);
      }
    },
    {
      label: "Examine (skip)",
      disabled: false,
      handler: () => {
        // TODO: examine animation / skip
      }
    },
    {
      label: "Use",
      disabled: !canUseItem(item),
      handler: () => {
        if (source.kind === "raidContainer") {
          useBandage({ container: source.container, index: source.index });
        } else if (source.kind === "container" || source.kind === "stash") {
          const [used] = list.splice(source.index, 1);
          if (!used) return;
          if (used.heal) {
            state.bodyHealth = { ...INITIAL_BODY_HEALTH };
            state.conditions = state.conditions.filter((c) => c !== "Bleeding");
          }
          if (used.hydrationRestore) state.hydration = Math.min(100, state.hydration + used.hydrationRestore);
          if (used.energyRestore) state.energy = Math.min(100, state.energy + used.energyRestore);
          log(`已使用 ${used.name}。`, "tag-ok");
          persistHideout();
          render();
        }
      }
    },
    {
      label: "Install",
      disabled: !canInstallItem(item),
      handler: () => {
        if (!item.equipmentSlot) {
          // TODO: modSlot weapon install
          return;
        }
        quickEquip(source);
      }
    },
    {
      label: "Disassemble",
      disabled: false,
      handler: () => {
        // TODO: disassemble guns or gears
      }
    },
    {
      label: "Discard",
      disabled: source.kind === "container" && source.container === "safeBox",
      handler: () => {
        discardOrDeleteItem(source);
      }
    }
  ];

  actions.forEach(({ label, disabled, handler }) => {
    const btn = makeButton(label, () => {
      closeItemContextMenu();
      handler();
    }, { disabled });
    btn.type = "button";
    btn.setAttribute("role", "menuitem");
    menu.append(btn);
  });

  document.body.append(menu);
  contextMenuEl = menu;

  // 避免超出視窗邊緣
  const rect = menu.getBoundingClientRect();
  const left = Math.min(clientX, window.innerWidth - rect.width - 8);
  const top = Math.min(clientY, window.innerHeight - rect.height - 8);
  menu.style.left = `${Math.max(8, left)}px`;
  menu.style.top = `${Math.max(8, top)}px`;
}

const MAX_INSPECT_WINDOWS = 5;
const INSPECT_BASE_Z = 60;
const inspectWindows = new Map();
let inspectZCounter = INSPECT_BASE_Z;
let activeInspectKey = null;

function getInspectKey(item, source) {
  if (item?.uid) return `uid:${item.uid}`;
  if (source?.kind === "equipment") return `eq:${source.slot}`;
  if (source?.kind === "stash") return `stash:${source.index}:${item?.id ?? ""}`;
  if (source?.kind === "container" || source?.kind === "raidContainer") {
    return `${source.kind}:${source.container}:${source.index}:${item?.id ?? ""}`;
  }
  return `item:${item?.id ?? item?.name ?? Math.random()}`;
}

function bringInspectToFront(key) {
  const modal = inspectWindows.get(key);
  if (!modal) return;
  inspectZCounter += 1;
  modal.style.zIndex = String(inspectZCounter);
  activeInspectKey = key;
}

function closeInspectWindow(key) {
  const modal = inspectWindows.get(key);
  if (!modal) return;
  modal.remove();
  inspectWindows.delete(key);
  if (activeInspectKey === key) {
    // 退回剩下視窗中最上層的那一個
    let topKey = null;
    let topZ = -1;
    for (const [k, el] of inspectWindows.entries()) {
      const z = Number(el.style.zIndex) || INSPECT_BASE_Z;
      if (z >= topZ) {
        topZ = z;
        topKey = k;
      }
    }
    activeInspectKey = topKey;
  }
}

function closeTopInspectWindow() {
  if (activeInspectKey && inspectWindows.has(activeInspectKey)) {
    closeInspectWindow(activeInspectKey);
    return true;
  }
  const lastKey = [...inspectWindows.keys()].pop();
  if (lastKey) {
    closeInspectWindow(lastKey);
    return true;
  }
  return false;
}

function closeAllInspectWindows() {
  for (const modal of inspectWindows.values()) modal.remove();
  inspectWindows.clear();
  activeInspectKey = null;
}

function resolveItemFromSource(source) {
  if (!source) return null;
  if (source.kind === "equipment") return equippedItem(source.slot);
  const list = source.kind === "stash"
    ? state.stash
    : source.kind === "container"
      ? state[source.container]
      : source.kind === "raidContainer"
        ? getRaidContainer(source.container)
        : null;
  return list?.[source.index] ?? null;
}

function isUnEquippedContainerItem(item, source) {
  if (!item || source?.kind === "equipment") return false;
  const category = String(item.category ?? "").toLowerCase();
  return ["backpack", "rig", "case", "storagecase", "container"].includes(category)
    || item.equipmentSlot === "backpack"
    || item.equipmentSlot === "tacticalRig";
}

function openInspectWindow(item, source = null) {
  const key = getInspectKey(item, source);

  // 同物品不重複開，直接置頂
  if (inspectWindows.has(key)) {
    bringInspectToFront(key);
    return;
  }

  // 超過上限時關掉最舊的那一個
  if (inspectWindows.size >= MAX_INSPECT_WINDOWS) {
    const oldestKey = inspectWindows.keys().next().value;
    if (oldestKey) closeInspectWindow(oldestKey);
  }

  const modal = document.createElement("div");
  modal.className = "item-inspector-modal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-label", item?.name ?? "Inspect");

  // 依目前視窗數量錯開位置
  const step = inspectWindows.size * 26;
  const maxLeft = Math.max(8, window.innerWidth - 428);
  const maxTop = Math.max(8, window.innerHeight - 260);
  const left = Math.min(maxLeft, Math.max(8, Math.round(window.innerWidth / 2 - 210) + step));
  const top = Math.min(maxTop, Math.max(8, 96 + step));
  modal.style.transform = "none";
  modal.style.left = `${left}px`;
  modal.style.top = `${top}px`;

  const header = document.createElement("div");
  header.className = "item-inspector-header";

  const title = document.createElement("span");
  title.textContent = item?.name ? `Inspect · ${item.name}` : "Inspect";

  const closeBtn = makeButton("×", () => closeInspectWindow(key), { className: "item-inspector-close" });
  closeBtn.type = "button";
  closeBtn.setAttribute("aria-label", "Close");

  header.append(title, closeBtn);

  const body = document.createElement("div");
  body.className = "item-inspector-body";

  modal.append(header, body);
  document.body.append(modal);
  inspectWindows.set(key, modal);
  bringInspectToFront(key);

  // 點擊視窗任何地方即置頂
  modal.addEventListener("pointerdown", () => bringInspectToFront(key));

  // 拖曳標題列移動浮動視窗
  let dragging = false;
  let offsetX = 0;
  let offsetY = 0;

  header.addEventListener("pointerdown", (event) => {
    if (event.target.closest("button")) return;
    const rect = modal.getBoundingClientRect();
    dragging = true;
    offsetX = event.clientX - rect.left;
    offsetY = event.clientY - rect.top;
    modal.style.left = `${rect.left}px`;
    modal.style.top = `${rect.top}px`;
    header.setPointerCapture(event.pointerId);
  });

  header.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    const limitLeft = Math.max(8, window.innerWidth - modal.offsetWidth - 8);
    const limitTop = Math.max(8, window.innerHeight - modal.offsetHeight - 8);
    const nextLeft = Math.min(limitLeft, Math.max(8, event.clientX - offsetX));
    const nextTop = Math.min(limitTop, Math.max(8, event.clientY - offsetY));
    modal.style.left = `${nextLeft}px`;
    modal.style.top = `${nextTop}px`;
  });

  const stopDrag = () => { dragging = false; };
  header.addEventListener("pointerup", stopDrag);
  header.addEventListener("pointercancel", stopDrag);
}

document.addEventListener("contextmenu", (event) => {
  const target = event.target.closest("[data-item-source='true']");
  if (!target) {
    closeItemContextMenu();
    return;
  }
  const payload = itemPayloadMap.get(target);
  event.preventDefault();
  if (!payload) {
    closeItemContextMenu();
    return;
  }
  openItemContextMenu(event.clientX, event.clientY, payload);
});

document.addEventListener("click", (event) => {
  if (contextMenuEl && !contextMenuEl.contains(event.target)) {
    closeItemContextMenu();
  }
});

document.addEventListener("dblclick", (event) => {
  if (event.ctrlKey || event.altKey || event.metaKey) return;
  const target = event.target.closest("[data-item-source='true']");
  if (!target) return;
  const source = itemPayloadMap.get(target);
  const item = resolveItemFromSource(source);
  if (!item) return;

  event.preventDefault();
  closeItemContextMenu();

  if (isUnEquippedContainerItem(item, source)) {
    // TODO: open backpack / rig / storage case container view
    return;
  }
  openInspectWindow(item, source);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (contextMenuEl) {
      closeItemContextMenu();
      return;
    }
    closeTopInspectWindow();
  }
});

configureUi({
  onDrop: moveDraggedItem,
  onError: (error) => log(`無法移動物品：${error.message}`, "tag-warn")
});
function toggleAudio() {
  state.audioEnabled = !state.audioEnabled;
  persistHideout();
  if (state.audioEnabled) playSound("click");
  render();
}
bindAppControls({
  state, GamePhase, setHideoutTab, setDeployTab, setCharacterTab, setRaidCharacterTab,
  restoreAtHideout, toggleAudio, returnToHideout, downloadSave, importSave,
  fireShot, suppressEnemy, takeCover, tacticalRetreat, lootRoom, lootDeadEnemy,
  advanceBuilding, holdExtract, currentBuilding,
  quickTransfer, quickEquip, discardOrDeleteItem, getHoveredPayload, itemPayloadMap
});
setHideoutTab("loadout");
setCharacterTab("loadout");
setDeployTab("map");
render();
