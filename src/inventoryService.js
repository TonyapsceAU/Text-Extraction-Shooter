const WEAPON_SLOTS = ["primary", "secondary"];

export function calculateGearCapacity(slot, equipment, items, facilities = {}) {
  const gear = items.find((item) => item.id === equipment[slot]);
  if (!gear) return 0;
  return (gear.slots ?? 0) + (slot === "backpack" ? (facilities.storage ?? 0) * 2 : 0);
}

export function canEquipItemInSlot(item, slot) {
  if (!item || !slot) return false;
  if (item.equipmentSlot === slot) return true;
  return item.category === "weapon"
    && WEAPON_SLOTS.includes(item.equipmentSlot)
    && WEAPON_SLOTS.includes(slot);
}

export function getItemWeight(item) {
  return item.weight ?? (item.category === "medical" ? 0.2 : 0.5);
}

export function calculateWeight(items = []) {
  return items.reduce((total, item) => total + getItemWeight(item), 0);
}

export function calculateLoadoutWeight({ containers = [], equipment = {}, items = [] }) {
  const byId = new Map(items.map((item) => [item.id, item]));
  const gear = Object.values(equipment).map((id) => byId.get(id)).filter(Boolean);
  return calculateWeight([...containers.flat(), ...gear]);
}

export function isOverweight(weight, enduranceLevel = 0) {
  return weight > 18 + enduranceLevel * 1.5;
}

export function calculateEffectiveNoise(baseNoise = 0, loadoutWeight = 0) {
  return Math.max(0, Math.round(baseNoise + Math.max(0, loadoutWeight - 12) * 1.8));
}

export function getContainerCapacityKey(container) {
  if (["tacticalRig", "raidRig"].includes(container)) return "tacticalRig";
  if (["pocket", "raidPocket"].includes(container)) return "pocket";
  if (["backpack", "raidBag"].includes(container)) return "backpack";
  if (["safeBox", "safeContainer"].includes(container)) return "safeBox";
  return null;
}

export function moveItemBetweenContainers(containers, sourceKey, sourceIndex, destinationKey, capacities) {
  if (!containers[sourceKey] || !containers[destinationKey] || sourceKey === destinationKey) {
    return { ok: false, reason: "invalid-container" };
  }
  if (!Number.isInteger(sourceIndex) || sourceIndex < 0 || sourceIndex >= containers[sourceKey].length) {
    return { ok: false, reason: "invalid-item" };
  }
  const capacity = capacities[destinationKey];
  if ((!Number.isFinite(capacity) && capacity !== Infinity) || containers[destinationKey].length >= capacity) {
    return { ok: false, reason: "full" };
  }
  const source = [...containers[sourceKey]];
  const destination = [...containers[destinationKey]];
  const [item] = source.splice(sourceIndex, 1);
  destination.push(item);
  return {
    ok: true,
    item,
    containers: { ...containers, [sourceKey]: source, [destinationKey]: destination }
  };
}

export function placeItemInContainers(item, containers, capacities, order = ["backpack", "pocket", "tacticalRig"]) {
  const destination = order.find((key) => containers[key]?.length < capacities[key]);
  if (!destination) return { ok: false, containers };
  return {
    ok: true,
    destination,
    containers: { ...containers, [destination]: [...containers[destination], item] }
  };
}

export function returnRaidContainers({ raidContainers, hideoutContainers, capacities }) {
  const restored = Object.fromEntries(Object.entries(hideoutContainers).map(([key, value]) => [key, [...value]]));
  const remainingRaid = Object.fromEntries(Object.entries(raidContainers).map(([key, value]) => [key, [...value]]));
  const stash = [];
  const pairs = [
    ["raidRig", "tacticalRig", "tacticalRig"],
    ["raidPocket", "pocket", "pocket"],
    ["raidBag", "backpack", "backpack"]
  ];
  for (const [raidKey, hideoutKey, capacityKey] of pairs) {
    const carried = remainingRaid[raidKey] ?? [];
    const available = Math.max(0, (capacities[capacityKey] ?? 0) - (restored[hideoutKey]?.length ?? 0));
    restored[hideoutKey] ??= [];
    restored[hideoutKey].push(...carried.slice(0, available));
    stash.push(...carried.slice(available));
    remainingRaid[raidKey] = [];
  }
  return { hideoutContainers: restored, raidContainers: remainingRaid, stash };
}

export function canReplaceContainerEquipment({ slot, candidate, itemCount, sourceContainer, totalItemCount, currentItem, currentCapacity, totalCapacity, facilityBonus = 0 }) {
  const newCapacity = slot === "tacticalRig" || slot === "backpack"
    ? (candidate.slots ?? 0) + (slot === "backpack" ? facilityBonus : 0)
    : null;
  const reducedContents = itemCount - (sourceContainer === (slot === "tacticalRig" ? "raidRig" : "raidBag") ? 1 : 0);
  if (newCapacity !== null && reducedContents > newCapacity) {
    return { ok: false, reason: slot === "tacticalRig" ? "rig-overflow" : "backpack-overflow" };
  }
  const projectedCapacity = newCapacity === null
    ? totalCapacity
    : totalCapacity - currentCapacity + newCapacity;
  const projectedCount = totalItemCount - (sourceContainer === "safeBox" ? 0 : 1) + (currentItem ? 1 : 0);
  if (projectedCount > projectedCapacity) return { ok: false, reason: "no-room-for-replaced-gear" };
  return { ok: true, newCapacity, projectedCapacity, projectedCount };
}

export function planEquipmentSwap(equipment, fromSlot, toSlot, itemById) {
  if (!WEAPON_SLOTS.includes(fromSlot) || !WEAPON_SLOTS.includes(toSlot) || fromSlot === toSlot) {
    return { ok: false, reason: "invalid-slots" };
  }
  const fromItem = itemById.get(equipment[fromSlot]);
  const toItem = itemById.get(equipment[toSlot]);
  if (fromItem && !canEquipItemInSlot(fromItem, toSlot)) return { ok: false, reason: "incompatible-source" };
  if (toItem && !canEquipItemInSlot(toItem, fromSlot)) return { ok: false, reason: "incompatible-target" };
  return {
    ok: true,
    equipment: { ...equipment, [fromSlot]: toItem?.id ?? null, [toSlot]: fromItem?.id ?? null }
  };
}
