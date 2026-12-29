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

const saveManager = new SaveManager();
const persisted = saveManager.load();
const machine = new GameStateMachine();
const map = maps[0];
const scavenger = enemyTemplates.find((enemy) => enemy.id === "scavenger") ?? enemyTemplates[0];
const bandage = items.find((item) => item.id === "bandage");
const SAFE_CONTAINER_CAPACITY = 1;
const BODY_PARTS = [
  ["head", "Head", 35], ["thorax", "Thorax", 85], ["stomach", "Stomach", 70],
  ["leftArm", "Left Arm", 60], ["rightArm", "Right Arm", 60],
  ["leftLeg", "Left Leg", 65], ["rightLeg", "Right Leg", 65]
];
const TOTAL_BODY_HP = BODY_PARTS.reduce((sum, [, , hp]) => sum + hp, 0);
const EQUIPMENT_SLOTS = [
  ["earpiece", "Earpiece"], ["helmet", "Helmet"], ["faceCover", "Face Cover"], ["eyewear", "Eyewear"],
  ["armorVest", "Armor Vest"], ["primary", "Sling"], ["secondary", "Back"], ["pistol", "Holster"], ["melee", "Melee"],
  ["tacticalRig", "Tactical Rig"], ["backpack", "Backpack"]
];
const DEFAULT_EQUIPMENT = {
  primary: "starter-rifle", secondary: null, helmet: "field-helmet", armorVest: "armor-vest", earpiece: "earpiece-basic",
  faceCover: null, eyewear: null, pistol: null, melee: null, tacticalRig: "starter-rig", backpack: "field-backpack"
};
const initialEquipment = { ...DEFAULT_EQUIPMENT, ...(persisted.equipment ?? {}) };
const initialFacilities = { medical: 0, armory: 0, storage: 0, intel: 0, ...(persisted.facilities ?? {}) };
function gearCapacity(slot, equipment = initialEquipment, facilities = initialFacilities) {
  const gear = items.find((item) => item.id === equipment[slot]);
  if (!gear) return 0;
  return (gear.slots ?? 0) + (slot === "backpack" ? (facilities.storage ?? 0) * 2 : 0);
}
const CONTAINER_CAPACITY = {
  tacticalRig: gearCapacity("tacticalRig"),
  pocket: 2,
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
  stash: Array.isArray(persisted.stash) ? persisted.stash : [],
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
  searchedLootPoints: []
};

let raidRandom = createSeededRandom(state.seed);
let audioContext = null;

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

function gainSkillXp(skillId, amount) {
  const skill = state.skills[skillId];
  if (!skill) return;
  skill.xp += amount;
  while (skill.xp >= 100) {
    skill.xp -= 100;
    skill.level += 1;
    log(`${skillId === "marksmanship" ? "射擊" : skillId === "scavenging" ? "搜刮與匿蹤" : "負重與耐力"}技能提升至 Lv.${skill.level}。`, "tag-ok");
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

const BARTER_OFFERS = [
  { id: "field-medkit", title: "戰地急救包", reward: "bandage", cost: [{ itemId: "gunpowder", count: 1 }, { itemId: "suppressor-parts", count: 1 }] },
  { id: "ration-pack", title: "補給口糧組", reward: "field-ration", cost: [{ itemId: "gunpowder", count: 1 }] }
];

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

const FACILITY_DEFS = [
  { id: "medical", name: "醫療站", description: "降低回補治療費用，每級 12%。", costs: [350, 600, 900] },
  { id: "armory", name: "軍械庫／工作台", description: "每級提升射擊命中率 2%，並解鎖部分高階貨品。", costs: [400, 650, 950] },
  { id: "storage", name: "倉庫擴容", description: "每級增加背包 2 格容量。", costs: [450, 700, 1050] },
  { id: "intel", name: "情報中心", description: "降低商人購買價格並提升出售估價。", costs: [500, 750, 1100] }
];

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
  const board = document.querySelector("#missionBoard");
  board.replaceChildren();
  const tabs = document.createElement("div");
  tabs.className = "tabs sub-tabs";
  [["tasks", "Tasks"], ["story", "Story Quests"]].forEach(([id, label]) => {
    const tab = makeButton(label, () => { state.selectedStoryTab = id; renderMissions(); }, { className: `tab-button${state.selectedStoryTab === id ? " active" : ""}` });
    tab.setAttribute("role", "tab");
    tabs.append(tab);
  });
  board.append(tabs);
  if (state.selectedStoryTab === "story") {
    storyQuests.forEach((quest) => {
      const npc = npcs.find((entry) => entry.id === quest.npcId);
      const progress = state.storyQuests[quest.id];
      const locked = Boolean(quest.requiresQuest && !state.storyQuests[quest.requiresQuest]?.completed);
      const stage = quest.stages[progress?.stageIndex ?? 0];
      const count = stage ? state.stash.filter((item) => item.id === stage.objective.itemId).length : 0;
      const card = document.createElement("article");
      card.className = `task-card npc-card story-quest-card story-${quest.branch === "main" ? "main" : "side"}`;

      const identity = document.createElement("div");
      identity.className = "story-npc-identity";
      identity.innerHTML = "<strong></strong><span></span>";
      identity.querySelector("strong").textContent = npc?.name ?? "NPC";
      identity.querySelector("span").textContent = `${npc?.role ?? "人物"} · ${quest.branch === "main" ? "主線" : "支線"}`;
      card.append(identity);

      const profile = document.createElement("div");
      profile.className = "story-npc-profile";
      profile.innerHTML = "<b></b><span></span>";
      profile.querySelector("b").textContent = npc?.faction ?? "中立";
      profile.querySelector("span").textContent = npc?.profile ?? "";
      card.append(profile);

      const reputation = document.createElement("div");
      reputation.className = "story-reputation";
      const reputationValue = document.createElement("strong");
      reputationValue.textContent = `好感度 ${state.npcReputation[quest.npcId] ?? 0}`;
      reputation.append(reputationValue, document.createTextNode(` · ${npc?.greeting ?? ""}`));
      card.append(reputation);

      const title = document.createElement("div");
      title.className = "story-quest-title";
      const status = progress?.completed ? "已完成" : progress?.accepted ? (stage?.title ?? "完成") : locked ? "尚未解鎖" : "可承接";
      title.innerHTML = "<strong></strong><em></em>";
      title.querySelector("strong").textContent = quest.title;
      title.querySelector("em").textContent = status;
      card.append(title);

      if (progress?.accepted && !progress.completed && stage) {
        const objectiveName = items.find((item) => item.id === stage.objective.itemId)?.name ?? stage.objective.itemId;
        const dialogue = document.createElement("blockquote");
        dialogue.className = "story-dialogue";
        dialogue.textContent = `「${stage.dialogue}」`;
        card.append(dialogue);

        const objective = document.createElement("div");
        objective.className = "story-objective";
        objective.innerHTML = "<span>目標</span><u></u><strong></strong>";
        objective.querySelector("u").textContent = `${objectiveName} ×${stage.objective.count}`;
        objective.querySelector("strong").textContent = `Stash ${Math.min(count, stage.objective.count)}/${stage.objective.count}`;
        card.append(objective);

        card.append(makeButton(count >= stage.objective.count ? "交付並繼續" : "等待戰利品", () => completeStoryStage(quest.id), { disabled: count < stage.objective.count, className: "primary-button story-action" }));
      } else if (progress?.completed) {
        const completed = document.createElement("div");
        completed.className = "story-completed";
        completed.textContent = "任務鏈已完成。";
        card.append(completed);
      } else {
        card.append(makeButton(locked ? "完成前置主線以解鎖" : "與 NPC 對話／承接", () => beginStoryQuest(quest.id), { disabled: locked, className: "primary-button story-action" }));
      }
      board.append(card);
    });
    return;
  }
  tasks.forEach((task) => {
    const delivered = state.missions[task.id]?.delivered;
    const currentCount = state.stash.filter((item) => item.id === task.itemId).length;
    const vendor = vendors.find((entry) => entry.id === task.vendorId);
    const card = document.createElement("article");
    card.className = "task-card";
    const description = document.createElement("p");
    description.textContent = task.description;
    const progress = document.createElement("div");
    progress.className = "task-progress";
    progress.textContent = `${items.find((item) => item.id === task.itemId)?.name}：${Math.min(currentCount, task.count)} / ${task.count} · 獎勵 $${task.rewardCredits} + 聲望 ${task.reputation}`;
    card.append(textLine(`${vendor?.name ?? "商人"} · ${task.title}`), description, progress, makeButton(delivered ? "已交付" : "交付委託", () => deliverTask(task.id), { disabled: delivered || currentCount < task.count, className: "primary-button" }));
    board.append(card);
  });
}

function renderFacilities() {
  const board = document.querySelector("#facilityBoard");
  board.replaceChildren();
  const grid = document.createElement("div");
  grid.className = "facility-grid";
  FACILITY_DEFS.forEach((facility) => {
    const level = state.facilities[facility.id] ?? 0;
    const card = document.createElement("article");
    card.className = "task-card facility-card";
    card.append(textLine(`${facility.name} · Lv.${level}/3`), textLine(facility.description));
    const cost = facility.costs[level];
    card.append(makeButton(cost === undefined ? "已達最高級" : `升級 $${cost}`, () => upgradeFacility(facility.id), { disabled: cost === undefined || state.credits < cost, className: "primary-button" }));
    grid.append(card);
  });
  board.append(grid);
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

function calculateWeight(itemsInBag) {
  return itemsInBag.reduce((sum, item) => sum + (item.weight ?? (item.category === "medical" ? 0.2 : 0.5)), 0);
}

function totalLoadoutWeight() {
  const carried = state.phase === GamePhase.IN_RAID || state.phase === GamePhase.EXTRACTING
    ? [...state.raidRig, ...state.raidPocket, ...state.raidBag, ...state.safeBox]
    : [...state.tacticalRig, ...state.pocket, ...state.backpack, ...state.safeBox];
  const gear = Object.values(state.equipment).map((id) => items.find((item) => item.id === id)).filter(Boolean);
  return calculateWeight([...carried, ...gear]);
}

function isOverweight() {
  return totalLoadoutWeight() > 18 + (state.skills.endurance.level ?? 0) * 1.5;
}

function effectiveNoise(baseNoise = 0) {
  return Math.max(0, Math.round(baseNoise + Math.max(0, totalLoadoutWeight() - 12) * 1.8));
}

function placeRaidItem(item) {
  if (state.raidBag.length < CONTAINER_CAPACITY.backpack) state.raidBag.push(item);
  else if (state.raidPocket.length < CONTAINER_CAPACITY.pocket) state.raidPocket.push(item);
  else if (state.raidRig.length < CONTAINER_CAPACITY.tacticalRig) state.raidRig.push(item);
  else return false;
  return true;
}

function equipFromRaidInventory(container, index) {
  if (!["raidRig", "raidPocket", "raidBag"].includes(container)) return;
  const source = getRaidContainer(container);
  const candidate = source[index];
  if (!candidate?.equipmentSlot) return;
  const slot = candidate.equipmentSlot;
  const currentItem = equippedItem(slot);
  const removesFromRig = source === state.raidRig ? 1 : 0;
  const removesFromBag = source === state.raidBag ? 1 : 0;
  const newCapacity = slot === "tacticalRig" || slot === "backpack"
    ? (candidate.slots ?? 0) + (slot === "backpack" ? (state.facilities.storage ?? 0) * 2 : 0)
    : null;

  if (slot === "tacticalRig" && state.raidRig.length - removesFromRig > newCapacity) {
    log("先清空戰術胸掛內多出的物品，才能更換裝備。", "tag-warn");
    return;
  }
  if (slot === "backpack" && state.raidBag.length - removesFromBag > newCapacity) {
    log("先清空背包內多出的物品，才能更換裝備。", "tag-warn");
    return;
  }
  const projectedCount = raidInventoryCount() - 1 + (currentItem ? 1 : 0);
  const projectedCapacity = newCapacity === null
    ? totalRaidCapacity()
    : totalRaidCapacity() - CONTAINER_CAPACITY[slot] + newCapacity;
  if (projectedCount > projectedCapacity) {
    log("沒有足夠的容器空間收納替換下來的裝備。", "tag-warn");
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
  const enduranceDiscount = Math.max(0.7, 1 - (state.skills.endurance.level ?? 0) * 0.03);
  state.energy = Math.max(0, state.energy - energy * enduranceDiscount * (state.hydration < 15 ? 1.5 : 1));
  state.hydration = Math.max(0, state.hydration - hydration);
  const indoorMultiplier = currentBuilding()?.noiseTransmission ?? 1;
  const weightMultiplier = isOverweight() ? 1.65 : 1;
  state.noise += Math.round(noise * indoorMultiplier * weightMultiplier);
  if (isOverweight()) log("超重負荷：移動受限，行動噪音增加。", "tag-warn");
  if (state.conditions.includes("Bleeding")) {
    const part = BODY_PARTS.find(([id]) => state.bodyHealth[id] > 0);
    if (part) state.bodyHealth[part[0]] = Math.max(0, state.bodyHealth[part[0]] - 3);
    log("流血持續造成 3 點傷害。", "tag-danger");
  }
  if (state.hydration === 0 && random() < 0.12) addCondition("Pain");
  if (totalBodyHealth() <= 0 || state.bodyHealth.head <= 0 || state.bodyHealth.thorax <= 0) finishRaid(false);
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
  if (state.bodyHealth.head <= 0 || state.bodyHealth.thorax <= 0) {
    log("部署取消：Head 或 Thorax 為 0 HP，請先治療。", "tag-danger");
    setHideoutTab("loadout");
    setCharacterTab("health");
    return;
  }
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
  const hitChance = Math.max(0.08, Math.min(0.85, state.enemy.accuracy + state.noise * 0.002 - cover * 0.35 - (state.inCover ? 0.28 : 0)));
  if (random() < hitChance) {
    const part = BODY_PARTS[Math.floor(random() * BODY_PARTS.length)];
    const armor = equippedItem("armorVest")?.armor ?? 0;
    const helmetArmor = equippedItem("helmet")?.armor ?? 0;
    const partArmor = part[0] === "head" ? helmetArmor : part[0] === "thorax" || part[0] === "stomach" ? armor : 0;
    const armorReduction = Math.min(0.7, partArmor / 100);
    const damage = Math.max(1, Math.round(state.enemy.damage * (1 - armorReduction) * (state.inCover ? 0.72 : 1)));
    state.bodyHealth[part[0]] = Math.max(0, state.bodyHealth[part[0]] - damage);
    if (random() < 0.18) addCondition("Bleeding");
    if (random() < 0.25) addCondition("Suppressed");
    if ((part[0].endsWith("Arm") || part[0].endsWith("Leg")) && random() < 0.12) addCondition("Fracture");
    if (random() < 0.3) addCondition("Pain");
    log(`${state.enemy.name} 命中 ${part[1]}，造成 ${damage} 傷害${armorReduction ? "（護甲吸收部分傷害）" : ""}。`, "tag-danger");
  } else {
    log(`${state.enemy.name} 開火偏出，你躲在掩體後。`);
  }
  if (totalBodyHealth() <= 0 || state.bodyHealth.head <= 0 || state.bodyHealth.thorax <= 0) finishRaid(false);
}

function finishRaid(extracted) {
  if (state.phase === GamePhase.RAID_RESULT) return;
  const carried = allRaidItems();
  const protectedItems = [...state.safeBox];
  if (extracted) {
    const extractionBonus = state.currentExit?.rewardBonus ?? 0;
    const gained = carried.reduce((sum, item) => sum + (item.value ?? 0), 0) + extractionBonus;
    state.credits += extractionBonus;
    state.stash.push(...carried);
    state.raidResult = {
      extracted: true,
      gained,
      carried,
      lost: [],
      protected: protectedItems,
      bodyHealth: { ...state.bodyHealth },
      conditions: [...state.conditions],
      hydration: state.hydration,
      energy: state.energy
    };
  } else {
    state.raidResult = {
      extracted: false,
      gained: 0,
      carried: [],
      lost: carried,
      protected: protectedItems,
      bodyHealth: { ...state.bodyHealth },
      conditions: [...state.conditions],
      hydration: state.hydration,
      energy: state.energy
    };
  }
  state.raidBag = [];
  state.raidRig = [];
  state.raidPocket = [];
  state.enemy = null;
  setPhase(GamePhase.RAID_RESULT);
  persistHideout();
  log(extracted ? "撤離成功。" : "你陣亡了（KIA）。背包物資遺失，安全箱物資保留。", extracted ? "tag-ok" : "tag-danger");
  render();
}

function fireShot(aimed) {
  if (!state.enemy) return;
  addActionCost({ noise: (aimed ? 20 : 32) + (equippedItem("primary")?.noiseModifier ?? 0), energy: aimed ? 7 : 5, hydration: 2 });
  if (state.phase === GamePhase.RAID_RESULT || !state.enemy) return;
  const opticBonus = state.fieldMods?.optic ? 0.05 : 0;
  const survivalPenalty = (state.energy < 20 ? 0.08 : 0) + (state.hydration < 20 ? 0.08 : 0);
  const conditionPenalty = (state.conditions.includes("Suppressed") ? 0.12 : 0) + (state.conditions.includes("Pain") ? 0.06 : 0) + (state.conditions.includes("Fracture") ? 0.1 : 0);
  const skillBonus = (state.skills.marksmanship.level ?? 0) * 0.015 + (state.facilities.armory ?? 0) * 0.02;
  const chance = Math.max(0.1, Math.min(0.94, (aimed ? 0.84 : 0.68) + skillBonus + (equippedItem("primary")?.accuracyModifier ?? 0) + opticBonus - conditionPenalty - (state.enemy.state === "FLANKING" ? 0.1 : 0) - survivalPenalty));
  playSound("shot");
  if (random() < chance) {
    const damage = (aimed ? 38 : 26) + (equippedItem("primary")?.damageBonus ?? 0);
    state.enemy.hp = Math.max(0, state.enemy.hp - damage);
    log(`你${aimed ? "瞄準點射" : "快速射擊"}命中 ${state.enemy.name}（-${damage} HP）。`, "tag-ok");
  } else {
    log(`射擊未命中 ${state.enemy.name}。`, "tag-warn");
  }
  if (state.enemy.hp <= 0) {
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
        finishRaid(false);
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
  persistHideout();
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
  }
  if (used.hydrationRestore) state.hydration = Math.min(100, state.hydration + used.hydrationRestore);
  if (used.energyRestore) state.energy = Math.min(100, state.energy + used.energyRestore);
  if (used.hydrationRestore || used.energyRestore) log(`使用${used.name}，補充生存狀態。`, "tag-ok");
  addActionCost({ noise: 0, energy: 2, hydration: 1 });
  persistHideout();
  if (state.phase === GamePhase.RAID_RESULT) return;
  if (state.enemy) enemyTurn();
  persistHideout();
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

function equipInventoryItem(container, index) {
  const candidate = state[container]?.[index];
  if (!candidate?.equipmentSlot) return;
  const slot = candidate.equipmentSlot;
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

function equipFromStash(index) {
  equipInventoryItem("stash", index);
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

function moveDraggedItem(source, destination) {
  if (!source || !destination) return;
  const hideoutContainers = ["tacticalRig", "pocket", "backpack", "safeBox"];

  if (destination.kind === "equipment") {
    if (source.kind === "raidContainer") {
      if (!["raidRig", "raidPocket", "raidBag"].includes(source.container)) return;
      const container = getRaidContainer(source.container);
      const item = container?.[source.index];
      if (state.phase === GamePhase.IN_RAID && state.raidCharacterTab === "loadout" && item) {
        if (item.equipmentSlot === destination.slot) equipFromRaidInventory(source.container, source.index);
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
      if (item.equipmentSlot === destination.slot) equipInventoryItem(sourceContainer, source.index);
      else log("此物品與目標裝備槽不相符。", "tag-warn");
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
      const [item] = state[sourceContainer].splice(source.index, 1);
      if (!item) return;
      state.stash.push(item);
    }
  } else if (destination.kind === "container" && hideoutContainers.includes(destination.container)) {
    if (sourceContainer === destination.container) return;
    if (sourceEquipment && source.slot === destination.container) return;
    const target = state[destination.container];
    if (target.length >= CONTAINER_CAPACITY[destination.container]) {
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
      const [item] = state[sourceContainer].splice(source.index, 1);
      if (!item) return;
      target.push(item);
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
    state.facilities = { medical: 0, armory: 0, storage: 0, intel: 0, ...imported.facilities };
    state.equipment = { ...DEFAULT_EQUIPMENT, ...imported.equipment };
    updateContainerCapacities();
    state.backpack = imported.backpack;
    state.tacticalRig = imported.tacticalRig;
    state.pocket = imported.pocket.slice(0, CONTAINER_CAPACITY.pocket);
    state.safeBox = imported.safeBox.slice(0, SAFE_CONTAINER_CAPACITY);
    state.stash = imported.stash;
    state.bodyHealth = { ...INITIAL_BODY_HEALTH, ...(imported.bodyHealth ?? {}) };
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
  document.querySelector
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

function setDragSource(element, source) {
  element.draggable = true;
  element.classList.add("drag-source");
  element.addEventListener("dragstart", (event) => {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", JSON.stringify(source));
  });
  element.addEventListener("dragend", () => {
    document.querySelectorAll(".drop-target-active").forEach((target) => target.classList.remove("drop-target-active"));
  });
}

function setDropTarget(element, destination) {
  element.classList.add("drop-target");
  element.addEventListener("dragover", (event) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    element.classList.add("drop-target-active");
  });
  element.addEventListener("dragleave", (event) => {
    if (!element.contains(event.relatedTarget)) element.classList.remove("drop-target-active");
  });
  element.addEventListener("drop", (event) => {
    event.preventDefault();
    element.classList.remove("drop-target-active");
    let source;
    try {
      source = JSON.parse(event.dataTransfer.getData("text/plain"));
    } catch (error) {
      log(`無法移動物品：${error.message}`, "tag-warn");
      return;
    }
    moveDraggedItem(source, destination);
  });
}

function itemRow(item, actions = [], dragSource = null) {
  const row = document.createElement("div");
  row.className = "item-row";
  if (dragSource) setDragSource(row, dragSource);
  row.title = [
    item.category,
    item.weight !== undefined ? `${item.weight} kg` : null,
    item.armor ? `Armor ${item.armor}` : null,
    item.heal ? `Heal ${item.heal}` : null,
    item.hydrationRestore ? `Hydration +${item.hydrationRestore}` : null,
    item.energyRestore ? `Energy +${item.energyRestore}` : null
  ].filter(Boolean).join(" · ");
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
  character.hidden = state.characterTab !== "loadout";
  document.querySelector("#healthStats").hidden = state.characterTab !== "health";
  const weight = totalLoadoutWeight();
  character.replaceChildren();
  renderSkills();
  renderRecoveryInfo();
  if (state.characterTab === "health") {
    renderHealthStats();
    return;
  }
  renderOperatorLoadout(character, weight);

  const inventory = document.querySelector("#loadoutInventory");
  inventory.replaceChildren();
  const rigName = equippedItem("tacticalRig")?.name ?? "未裝備";
  const backpackName = equippedItem("backpack")?.name ?? "未裝備";
  inventory.append(inventoryGroup(`Tactical Rig · ${rigName}`, state.tacticalRig, `${state.tacticalRig.length}/${CONTAINER_CAPACITY.tacticalRig} slots`, (item, index) => [
    { label: "存倉", handler: () => storeContainerItem("tacticalRig", index) }
  ], (item, index) => ({ kind: "container", container: "tacticalRig", index }), { kind: "container", container: "tacticalRig" }));
  inventory.append(inventoryGroup("Pocket", state.pocket, `${state.pocket.length}/${CONTAINER_CAPACITY.pocket} slots`, (item, index) => [
    { label: "存倉", handler: () => storeContainerItem("pocket", index) }
  ], (item, index) => ({ kind: "container", container: "pocket", index }), { kind: "container", container: "pocket" }));
  inventory.append(inventoryGroup(`Backpack · ${backpackName}`, state.backpack, `${state.backpack.length}/${CONTAINER_CAPACITY.backpack} slots`, (item, index) => [
    { label: "存入倉庫", handler: () => storeBackpackItem(index) }
  ], (item, index) => ({ kind: "container", container: "backpack", index }), { kind: "container", container: "backpack" }));
  inventory.append(inventoryGroup("Safe Container", state.safeBox, `${state.safeBox.length}/${SAFE_CONTAINER_CAPACITY} slot`, (item) => [
    { label: "轉入倉庫", handler: moveSafeBoxToStash }
  ], (item, index) => ({ kind: "container", container: "safeBox", index }), { kind: "container", container: "safeBox" }));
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
      || (state.phase === GamePhase.IN_RAID && state.raidCharacterTab === "loadout");
    if (canManageEquipment) {
      setDropTarget(row, { kind: "equipment", slot });
    }
    if (state.phase === GamePhase.HIDEOUT && item) {
      setDragSource(row, { kind: "equipment", slot });
      row.append(makeButton("卸下", () => unequipEquipment(slot), {
        disabled: (slot === "tacticalRig" || slot === "backpack") && state[slot].length > 0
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
  container.replaceChildren();
  const total = document.createElement("div");
  total.className = "health-total-row";
  const totalLabel = document.createElement("span");
  totalLabel.textContent = "Total HP";
  const totalValue = document.createElement("strong");
  totalValue.textContent = `${totalBodyHealth()}/${TOTAL_BODY_HP}`;
  total.append(totalLabel, totalValue);
  container.append(total, paperDollHealth());
  container.append(
    statusMetric("Hydration", state.hydration, 100),
    statusMetric("Energy", state.energy, 100),
    statusMetric("Noise", state.noise, Math.max(100, state.noise))
  );
  const conditions = document.createElement("div");
  conditions.className = "condition-list";
  conditions.textContent = state.conditions.length ? state.conditions.join(" · ") : "No active conditions";
  container.append(conditions);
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
  state.stash.forEach((item, index) => list.append(itemRow(item, [
    ...(item.equipmentSlot ? [{ label: "裝備", handler: () => equipFromStash(index) }] : []),
    { label: "取出", handler: () => takeFromStash(index), disabled: !["tacticalRig", "pocket", "backpack"].some((key) => state[key].length < CONTAINER_CAPACITY[key]) }
  ], { kind: "stash", index })));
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
  const container = document.querySelector("#raidMap");
  container.replaceChildren();
  const list = document.createElement("div");
  map.buildings.forEach((building, index) => {
    const node = document.createElement("div");
    node.className = `route-node${index < state.buildingIndex ? " done" : ""}${index === state.buildingIndex ? " current" : ""}`;
    const lootPoints = state.raidLootPoints.filter((point) => point.buildingId === building.id);
    const lootStatus = lootPoints.length ? ` · ${lootPoints.filter((point) => point.searched).length}/${lootPoints.length} 已搜` : "";
    node.innerHTML = `<span class="node-marker"></span><span><strong></strong>${building.type === "indoor" ? "室內" : "戶外"} · 掩體 ${Math.round((building.cover ?? 0) * 100)}%${lootStatus}</span>`;
    node.querySelector("strong").textContent = `${index + 1}. ${building.name}`;
    if (state.phase === GamePhase.IN_RAID && currentBuilding().connections?.includes(building.id) && !state.enemy) {
      node.append(makeButton(building.locked && !hasRaidKey(building.keyRequired) ? "需鑰匙" : "移動", () => moveToBuilding(building.id), {
        disabled: building.locked && !hasRaidKey(building.keyRequired)
      }));
    }
    list.append(node);
  });
  const exit = document.createElement("div");
  exit.className = "exit-marker";
  exit.textContent = `撤離點：${state.currentExit?.name ?? map.exits.map((entry) => entry.name).join(" / ")} · ${state.phase === GamePhase.EXTRACTING ? `倒數 ${state.extractTurnsLeft} 回合` : "滿足條件後可撤離"}`;
  container.append(list, exit);
  if (state.phase === GamePhase.IN_RAID) {
    if (currentBuilding().id === "depot") {
      container.append(makeButton(state.generatorActive ? "備用發電機已啟動" : "啟動備用發電機 $100", activateGenerator, { disabled: state.generatorActive || Boolean(state.enemy) || state.credits < 100 }));
    }
    map.exits.filter((entry) => entry.buildingId === currentBuilding().id).forEach((entry) => {
      const requirement = entry.requirements?.type === "key" ? `需要 ${items.find((item) => item.id === entry.requirements.itemId)?.name ?? "鑰匙"}`
        : entry.requirements?.type === "credits" ? `支付 $${entry.requirements.amount}`
          : entry.requirements?.type === "generator" ? (state.generatorActive ? "發電機已啟動" : "需要啟動發電機") : "無額外條件";
      container.append(makeButton(`撤離：${entry.name} · ${requirement}`, () => selectExit(entry.id), { disabled: Boolean(state.enemy) || !canUseExit(entry), className: "primary-button" }));
    });
    state.eventStates.filter((event) => event.buildingId === currentBuilding().id && event.triggered && !event.resolved).forEach((event) => {
      const card = document.createElement("div");
      card.className = "dynamic-event-card";
      card.append(textLine(`${event.title}：${event.description}`));
      if (event.type === "power") card.append(makeButton("支付 $100 修復發電機", () => resolveDynamicEvent(event.id, "repair"), { disabled: state.credits < 100 }));
      if (event.type === "trap") {
        card.append(makeButton("拆除陷阱", () => resolveDynamicEvent(event.id, "disarm")));
        card.append(makeButton("冒險強行通過", () => resolveDynamicEvent(event.id, "force")));
      }
      card.querySelectorAll("button").forEach((button) => { button.disabled = Boolean(state.enemy); });
      container.append(card);
    });
  }
}

function renderRaidInventory() {
  const inventory = document.querySelector("#raidInventory");
  inventory.replaceChildren();
  const loadoutSelected = state.raidCharacterTab === "loadout";
  const inventoryHelp = document.querySelector("#raidInventoryHelp");
  inventoryHelp.hidden = !loadoutSelected;
  inventoryHelp.textContent = loadoutSelected ? "可裝備目前攜帶的物品；替換下來的裝備會放回容器。" : "";
  const rigName = equippedItem("tacticalRig")?.name ?? "未裝備";
  const backpackName = equippedItem("backpack")?.name ?? "未裝備";
  [
    [`Tactical Rig · ${rigName}`, "raidRig", CONTAINER_CAPACITY.tacticalRig],
    ["Pocket", "raidPocket", CONTAINER_CAPACITY.pocket],
    [`Backpack · ${backpackName}`, "raidBag", CONTAINER_CAPACITY.backpack]
  ].forEach(([title, key, capacity]) => {
    const list = state[key];
    const group = inventoryGroup(title, list, `${list.length}/${capacity}`, (item, index) => {
      const actions = [];
      if (loadoutSelected && item.equipmentSlot) {
        actions.push({ label: "裝備", handler: () => equipFromRaidInventory(key, index) });
      }
      if (item.heal || item.hydrationRestore || item.energyRestore) actions.push({ label: "使用", handler: () => useBandage({ container: key, index }), disabled: item.heal && totalBodyHealth() >= TOTAL_BODY_HP && !state.conditions.includes("Bleeding") });
      actions.push({ label: "入安全箱", handler: () => moveToSafeBox({ container: key, index }), disabled: state.safeBox.length >= SAFE_CONTAINER_CAPACITY });
      return actions;
    }, loadoutSelected ? (item, index) => ({ kind: "raidContainer", container: key, index }) : null);
    inventory.append(group);
  });
  inventory.append(inventoryGroup("Safe Container", state.safeBox, `${state.safeBox.length}/${SAFE_CONTAINER_CAPACITY} slot`));
  if (state.deadEnemyInventory.length) {
    inventory.append(inventoryGroup("Enemy Remains", state.deadEnemyInventory, `${state.deadEnemyInventory.length} items`, (item, index) => [
      { label: "搜刮", handler: () => lootDeadEnemy(index), disabled: raidInventoryCount() >= totalRaidCapacity() }
    ]));
  }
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

function paperDollHealth() {
  const namespace = "http://www.w3.org/2000/svg";
  const shapes = {
    head: ["rect", { x: 69, y: 8, width: 42, height: 42, rx: 14 }],
    thorax: ["rect", { x: 51, y: 57, width: 78, height: 55, rx: 5 }],
    stomach: ["rect", { x: 51, y: 119, width: 78, height: 48, rx: 5 }],
    leftArm: ["rect", { x: 12, y: 59, width: 31, height: 106, rx: 6 }],
    rightArm: ["rect", { x: 137, y: 59, width: 31, height: 106, rx: 6 }],
    leftLeg: ["rect", { x: 54, y: 174, width: 34, height: 112, rx: 5 }],
    rightLeg: ["rect", { x: 92, y: 174, width: 34, height: 112, rx: 5 }]
  };
  const container = document.createElement("div");
  container.className = "paper-doll-health";
  const figure = document.createElementNS(namespace, "svg");
  figure.setAttribute("class", "paper-doll-figure");
  figure.setAttribute("viewBox", "0 0 180 294");
  figure.setAttribute("role", "img");
  figure.setAttribute("aria-label", "Paper doll body health");
  const list = document.createElement("div");
  list.className = "paper-doll-health-list";
  list.setAttribute("role", "list");

  BODY_PARTS.forEach(([id, label, max]) => {
    const current = state.bodyHealth[id];
    const ratio = max > 0 ? current / max : 0;
    const healthClass = ratio > 0.66 ? "health-good" : ratio > 0.33 ? "health-warn" : "health-critical";
    const [shapeName, attributes] = shapes[id];
    const shape = document.createElementNS(namespace, shapeName);
    shape.classList.add("paper-doll-segment", healthClass);
    shape.setAttribute("aria-label", `${label}: ${current}/${max}`);
    Object.entries(attributes).forEach(([name, value]) => shape.setAttribute(name, String(value)));
    figure.append(shape);

    const row = document.createElement("div");
    row.className = "paper-doll-part";
    row.setAttribute("role", "listitem");
    const swatch = document.createElement("span");
    swatch.className = `paper-doll-swatch ${healthClass}`;
    const partLabel = document.createElement("span");
    partLabel.textContent = label;
    const value = document.createElement("strong");
    value.textContent = `${current}/${max}`;
    row.append(swatch, partLabel, value);
    list.append(row);
  });

  container.append(figure, list);
  return container;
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
  if (result.extracted && result.carried.length) {
    result.carried.forEach((item) => {
      const row = document.createElement("div");
      row.className = "result-item";
      row.innerHTML = "<span></span><strong></strong>";
      row.querySelector("span").textContent = item.name;
      row.querySelector("strong").textContent = `$${item.value ?? 0}`;
      gains.append(row);
    });
  } else {
    const empty = document.createElement("div");
    empty.className = "result-empty";
    empty.textContent = result.extracted ? "未帶回戰利品" : `安全箱保留：${result.protected.map((item) => item.name).join("、") || "無"}`;
    gains.append(empty);
  }
  const losses = document.querySelector("#resultLosses");
  losses.replaceChildren();
  if (result.lost.length) {
    result.lost.forEach((item) => {
      const row = document.createElement("div");
      row.className = "result-item result-loss";
      row.innerHTML = "<span></span><strong></strong>";
      row.querySelector("span").textContent = item.name;
      row.querySelector("strong").textContent = `$${item.value ?? 0}`;
      losses.append(row);
    });
  } else {
    const empty = document.createElement("div");
    empty.className = "result-empty";
    empty.textContent = result.extracted ? "無物品遺失" : "背包為空，沒有額外損失";
    losses.append(empty);
  }
}

function render() {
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
  const metricType = label.toLowerCase().includes("hp") || label === "Head" || label === "Thorax" || label.includes("Arm") || label.includes("Leg") || label === "Stomach"
    ? "health"
    : label.toLowerCase().includes("hydration") ? "hydration"
      : label.toLowerCase().includes("energy") || label === "XP" ? "energy"
        : label.toLowerCase().includes("noise") ? "noise" : "default";
  wrapper.className = `status-metric status-${metricType}`;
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

function inventoryGroup(title, entries, count, actionsForItem = null, dragSourceForItem = null, dropDestination = null) {
  const group = document.createElement("section");
  group.className = "inventory-group";
  if (dropDestination) setDropTarget(group, dropDestination);
  const heading = document.createElement("div");
  heading.className = "inventory-group-heading";
  heading.innerHTML = "<span></span><small></small>";
  heading.querySelector("span").textContent = title;
  heading.querySelector("small").textContent = count;
  const list = document.createElement("div");
  list.className = "item-list";
  if (!entries.length) list.textContent = "空";
  entries.forEach((item, index) => list.append(itemRow(
    item,
    actionsForItem?.(item, index) ?? [],
    dragSourceForItem?.(item, index) ?? null
  )));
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
document.querySelectorAll("[data-character-tab]").forEach((button) => {
  button.addEventListener("click", () => setCharacterTab(button.dataset.characterTab));
});
document.querySelectorAll("[data-raid-character-tab]").forEach((button) => {
  button.addEventListener("click", () => setRaidCharacterTab(button.dataset.raidCharacterTab));
});
document.querySelector("#restoreCharacter").addEventListener("click", restoreAtHideout);
document.querySelector("#toggleAudio").addEventListener("click", () => {
  state.audioEnabled = !state.audioEnabled;
  persistHideout();
  if (state.audioEnabled) playSound("click");
  render();
});
document.querySelector("#backToHideout").addEventListener("click", returnToHideout);
document.querySelector("#exportSave").addEventListener("click", downloadSave);
document.querySelector("#importSave").addEventListener("click", () => document.querySelector("#importFile").click());
document.querySelector("#importFile").addEventListener("change", (event) => importSave(event.target.files[0]));

window.addEventListener("keydown", (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat || ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
  const key = event.key.toLowerCase();
  if (state.phase === GamePhase.HIDEOUT) {
    const tabs = { "1": "loadout", "2": "shops", "3": "missions", "4": "facilities", "5": "deploy" };
    if (tabs[key]) setHideoutTab(tabs[key]);
    return;
  }
  if (![GamePhase.IN_RAID, GamePhase.EXTRACTING].includes(state.phase)) return;
  const currentPoint = state.raidLootPoints.find((point) => point.buildingId === currentBuilding().id && !point.searched);
  if (key === "1" && state.enemy) fireShot(false);
  else if (key === "2" && state.enemy) fireShot(true);
  else if (key === "3" && state.enemy) suppressEnemy();
  else if (key === "4" && state.enemy && !state.inCover) takeCover();
  else if (key === "r" && state.enemy) tacticalRetreat();
  else if (key === "l" && !state.enemy && currentPoint) lootRoom(currentPoint.id);
  else if (key === "l" && !state.enemy && state.deadEnemyInventory.length) lootDeadEnemy(0);
  else if (key === "m" && state.phase === GamePhase.IN_RAID && !state.enemy) advanceBuilding();
  else if (key === "e" && state.phase === GamePhase.EXTRACTING) holdExtract();
});
setHideoutTab("loadout");
setCharacterTab("loadout");
setDeployTab("map");
render();
