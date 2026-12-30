export function renderRaidInventoryView({ inventory, inventoryHelp, state, capacity, safeContainerCapacity, equippedItem, totalBodyHealth, totalBodyHp, inventoryGroup, equipFromRaidInventory, useItem, moveToSafeBox, lootDeadEnemy, raidInventoryCount, totalRaidCapacity }) {
  inventory.replaceChildren();
  const loadoutSelected = state.raidCharacterTab === "loadout";
  inventoryHelp.hidden = !loadoutSelected;
  inventoryHelp.textContent = loadoutSelected
    ? "拖曳物品至裝備欄可裝備，拖曳裝備回容器可卸下；拖曳物品至其他容器可移動。"
    : "拖曳物品至其他容器即可移動；切換至 Loadout 可拖曳裝備。";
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
      if (loadoutSelected && item.equipmentSlot) actions.push({ label: "裝備", handler: () => equipFromRaidInventory(key, index), disabled: true });
      if (loadoutSelected && item.category === "weapon") actions.push({ label: "裝備至 Back", handler: () => equipFromRaidInventory(key, index, "secondary"), disabled: true });
      if (item.heal || item.hydrationRestore || item.energyRestore) actions.push({ label: "使用", handler: () => useItem({ container: key, index }), disabled: item.heal && totalBodyHealth() >= totalBodyHp && !state.conditions.includes("Bleeding") });
      actions.push({ label: "入安全箱", handler: () => moveToSafeBox({ container: key, index }), disabled: state.safeBox.length >= safeContainerCapacity });
      return actions;
    }, (item, index) => ({ kind: "raidContainer", container: key, index }), { kind: "raidContainer", container: key });
    inventory.append(group);
  });
  inventory.append(inventoryGroup(
    "Safe Container", state.safeBox, `${state.safeBox.length}/${safeContainerCapacity} slot`, null,
    (item, index) => ({ kind: "raidContainer", container: "safeBox", index }),
    { kind: "raidContainer", container: "safeBox" }
  ));
  if (state.deadEnemyInventory.length) {
    inventory.append(inventoryGroup("Enemy Remains", state.deadEnemyInventory, `${state.deadEnemyInventory.length} items`, (item, index) => [
      { label: "搜刮", handler: () => lootDeadEnemy(index), disabled: raidInventoryCount() >= totalRaidCapacity() }
    ]));
  }
}
