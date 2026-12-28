import fs from "node:fs";
import { createSeededRandom } from "../src/random.js";

const readJson = (path) => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), "utf8"));
const items = readJson("../data/items.json");
const lootTables = readJson("../data/lootTables.json");
const enemies = readJson("../data/enemies.json");
const vendors = readJson("../data/vendors.json");
const maps = readJson("../data/maps.json");
const storyQuests = readJson("../data/storyQuests.json");
const events = readJson("../data/events.json");
const npcs = readJson("../data/npcs.json");
const itemById = new Map(items.map((item) => [item.id, item]));

const first = createSeededRandom("balance-seed");
const second = createSeededRandom("balance-seed");
for (let index = 0; index < 1000; index += 1) {
  const a = first();
  const b = second();
  if (a !== b || a < 0 || a >= 1) throw new Error("Seeded RNG is not deterministic or out of range.");
}

for (const table of lootTables.tables) {
  if (!table.entries.length || table.entries.some((entry) => entry.weight <= 0 || !itemById.has(entry.itemId))) {
    throw new Error(`Invalid loot table: ${table.id}`);
  }
  const total = table.entries.reduce((sum, entry) => sum + entry.weight, 0);
  const rng = createSeededRandom(`loot-${table.id}`);
  const observed = new Map(table.entries.map((entry) => [entry.itemId, 0]));
  const rolls = 5000;
  for (let roll = 0; roll < rolls; roll += 1) {
    let cursor = rng() * total;
    const selected = table.entries.find((entry) => (cursor -= entry.weight) < 0) ?? table.entries.at(-1);
    observed.set(selected.itemId, observed.get(selected.itemId) + 1);
  }
  for (const entry of table.entries) {
    const expected = entry.weight / total;
    const actual = observed.get(entry.itemId) / rolls;
    if (Math.abs(expected - actual) > 0.045) throw new Error(`Loot distribution drift in ${table.id}/${entry.itemId}: ${actual} vs ${expected}`);
  }
}

const bodyParts = [35, 85, 70, 60, 60, 65, 65];
const totalHp = bodyParts.reduce((sum, hp) => sum + hp, 0);
if (bodyParts.length !== 7 || totalHp !== 440) throw new Error("Seven-part health totals changed unexpectedly.");
for (const enemy of enemies) {
  if (enemy.damage <= 0 || enemy.damage >= Math.min(...bodyParts)) throw new Error(`${enemy.id} damage can one-shot a fresh body part.`);
}
for (const vendor of vendors) {
  for (const itemId of vendor.stock ?? []) if (!itemById.has(itemId)) throw new Error(`Unknown vendor item: ${itemId}`);
  for (const [category, factor] of Object.entries(vendor.sellCategoryFactor ?? {})) {
    if (factor < 0 || factor > 1.5) throw new Error(`Sell factor out of balance: ${vendor.id}/${category}`);
  }
}
for (const map of maps) {
  const buildings = new Set(map.buildings.map((building) => building.id));
  for (const exit of map.exits) {
    if (!buildings.has(exit.buildingId)) throw new Error(`Unknown exit node ${exit.id}`);
    if (!exit.extractTurns || !["none", "key", "credits", "generator"].includes(exit.requirements.type)) throw new Error(`Invalid exit rule ${exit.id}`);
  }
}
for (const event of events) if (!maps.some((map) => map.buildings.some((building) => building.id === event.buildingId))) throw new Error(`Unknown event node ${event.id}`);
for (const quest of storyQuests) {
  if (!npcs.some((npc) => npc.id === quest.npcId)) throw new Error(`Unknown quest NPC ${quest.id}`);
  if (quest.requiresQuest && !storyQuests.some((parent) => parent.id === quest.requiresQuest)) throw new Error(`Unknown prerequisite quest ${quest.id}`);
  if (!itemById.has(quest.stages[0].objective.itemId)) throw new Error(`Unknown quest item ${quest.id}`);
  for (const stage of quest.stages) if (!itemById.has(stage.objective.itemId)) throw new Error(`Unknown quest stage item ${quest.id}/${stage.id}`);
}

console.log("Seed replay, loot distributions, seven-part damage, trader prices, exits, event nodes, and NPC story references passed.");
