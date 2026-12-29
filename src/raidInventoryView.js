export function renderRaidInventoryView({ inventory, inventoryHelp, state, capacity, safeContainerCapacity, equippedItem, totalBodyHealth, totalBodyHp, inventoryGroup, equipFromRaidInventory, useItem, moveToSafeBox, lootDeadEnemy, raidInventoryCount, totalRaidCapacity }) {
  inventory.replaceChildren();
  const loadoutSelected = state.raidCharacterTab === "loadout";
  inventoryHelp.hidden = !loadoutSelected;
  inventoryHelp.textContent = loadoutSelected ? "可裝備目前攜帶的物品；替換下來的裝備會放回容器。" : "";
  const rigName = equippedItem("tacticalRig")?.name ?? "未裝備";
  const backpackName = equippedItem("backpack")?.name ?? "未裝備";
  [
    [`Tactical Rig · ${rigName}`, "raidRig", capacity.tacticalRig],
    ["Pocket", "raidPocket", capacity.pocket],
    [`Backpack · ${backpackName}`, "raidBag", capacity.backpack]
  ].forEach(([title, key, slotCapacity]) => {
    const list = state[key];
    const group = inventoryGroup(title, list, `${list.length}/${slotCapacity}`, (item, index) => {
      const actions = [];
      if (loadoutSelected && item.equipmentSlot) actions.push({ label: "裝備", handler: () => equipFromRaidInventory(key, index) });
      if (item.heal || item.hydrationRestore || item.energyRestore) actions.push({ label: "使用", handler: () => useItem({ container: key, index }), disabled: item.heal && totalBodyHealth() >= totalBodyHp && !state.conditions.includes("Bleeding") });
      actions.push({ label: "入安全箱", handler: () => moveToSafeBox({ container: key, index }), disabled: state.safeBox.length >= safeContainerCapacity });
      return actions;
    }, loadoutSelected ? (item, index) => ({ kind: "raidContainer", container: key, index }) : null);
    inventory.append(group);
  });
  inventory.append(inventoryGroup("Safe Container", state.safeBox, `${state.safeBox.length}/${safeContainerCapacity} slot`));
  if (state.deadEnemyInventory.length) {
    inventory.append(inventoryGroup("Enemy Remains", state.deadEnemyInventory, `${state.deadEnemyInventory.length} items`, (item, index) => [
      { label: "搜刮", handler: () => lootDeadEnemy(index), disabled: raidInventoryCount() >= totalRaidCapacity() }
    ]));
  }
}
