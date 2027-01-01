import assert from "node:assert/strict";
import {
  calculateEffectiveNoise, calculateGearCapacity, calculateLoadoutWeight, calculateWeight,
  canEquipItemInSlot, canReplaceContainerEquipment, isOverweight,
  moveItemBetweenContainers, placeItemInContainers, planEquipmentSwap, returnRaidContainers
} from "../src/inventoryService.js";
import {
  calculateActionEffects, calculateEnemyHitChance, calculateIncomingDamage,
  calculatePlayerHitChance, calculatePlayerShotDamage
} from "../src/combatEngine.js";

const rifle = { id: "rifle", category: "weapon", equipmentSlot: "primary", weight: 3 };
const mp5 = { id: "mp5", category: "weapon", equipmentSlot: "secondary", weight: 2.5 };
const med = { id: "med", category: "medical" };

assert.equal(canEquipItemInSlot(rifle, "secondary"), true);
assert.equal(canEquipItemInSlot({ category: "armor", equipmentSlot: "helmet" }, "secondary"), false);
assert.equal(calculateGearCapacity("backpack", { backpack: "pack" }, [{ id: "pack", slots: 5 }], { storage: 2 }), 9);
assert.equal(calculateWeight([med]), 0.2);
assert.equal(calculateLoadoutWeight({ containers: [[med]], equipment: { primary: "rifle" }, items: [med, rifle] }), 3.2);
assert.equal(isOverweight(19, 0), true);
assert.equal(isOverweight(19, 1), false);
assert.equal(calculateEffectiveNoise(4, 14), 8);

const original = { rig: [{ id: "a" }], pack: [{ id: "b" }], safe: [] };
const moved = moveItemBetweenContainers(original, "rig", 0, "safe", { rig: 2, pack: 2, safe: 1 });
assert.equal(moved.ok, true);
assert.deepEqual(moved.containers.rig, []);
assert.deepEqual(moved.containers.safe, [{ id: "a" }]);
assert.equal(original.rig.length, 1, "transfer planner must not mutate input containers");
assert.equal(moveItemBetweenContainers(original, "rig", 0, "safe", { rig: 2, pack: 2, safe: 0 }).reason, "full");
const placed = placeItemInContainers({ id: "c" }, { pack: [], pocket: [], rig: [] }, { pack: 1, pocket: 1, rig: 1 }, ["pack", "pocket", "rig"]);
assert.equal(placed.destination, "pack");
assert.equal(placeItemInContainers({ id: "d" }, { pack: [1], pocket: [1], rig: [1] }, { pack: 1, pocket: 1, rig: 1 }, ["pack", "pocket", "rig"]).ok, false);

const returned = returnRaidContainers({
  raidContainers: { raidRig: [1, 2], raidPocket: [3], raidBag: [4, 5] },
  hideoutContainers: { tacticalRig: [0], pocket: [], backpack: [] },
  capacities: { tacticalRig: 2, pocket: 1, backpack: 1 }
});
assert.deepEqual(returned.hideoutContainers.tacticalRig, [0, 1]);
assert.deepEqual(returned.stash, [2, 5]);
assert.deepEqual(returned.raidContainers.raidBag, []);

assert.deepEqual(planEquipmentSwap({ primary: rifle.id, secondary: mp5.id }, "primary", "secondary", new Map([[rifle.id, rifle], [mp5.id, mp5]])).equipment, {
  primary: mp5.id,
  secondary: rifle.id
});
assert.equal(canReplaceContainerEquipment({
  slot: "backpack", candidate: { slots: 5 }, itemCount: 7, sourceContainer: "raidBag",
  totalItemCount: 8, currentItem: { id: "old-pack" }, currentCapacity: 5,
  totalCapacity: 14, facilityBonus: 0
}).reason, "backpack-overflow");

assert.equal(Math.round(calculateEnemyHitChance({ accuracy: 0.5, noise: 10, cover: 0.2, inCover: true }) * 100), 17);
assert.deepEqual(calculateIncomingDamage({ baseDamage: 30, armor: 20, inCover: true }), { damage: 17, armorReduction: 0.2 });
assert.equal(calculatePlayerHitChance({ aimed: true }), 0.84);
assert.equal(calculatePlayerHitChance({ aimed: false, energy: 10, hydration: 10 }), 0.52);
assert.equal(calculatePlayerShotDamage({ aimed: false, weaponDamageBonus: 4 }), 30);
assert.deepEqual(calculateActionEffects({
  energyCost: 10, hydrationCost: 4, noise: 10, energy: 50, hydration: 100,
  enduranceLevel: 1, noiseTransmission: 1.2, loadoutWeight: 20
}), { energy: 40.3, hydration: 96, noise: 20, isEncumbered: true });

console.log("Pure inventory and combat rule checks passed.");
