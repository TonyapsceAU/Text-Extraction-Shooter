export function renderRaidInventoryView({ inventory, inventoryHelp, state, capacity, safeContainerCapacity, equippedItem, inventoryGroup, lootDeadEnemy, raidInventoryCount, totalRaidCapacity }) {
  inventory.replaceChildren();
  const loadoutSelected = state.raidCharacterTab === "loadout";
  inventoryHelp.hidden = !loadoutSelected;
  const rigName = equippedItem("tacticalRig")?.name ?? "未裝備";
  const backpackName = equippedItem("backpack")?.name ?? "未裝備";
  [
    [`Tactical Rig · ${rigName}`, "raidRig", capacity.tacticalRig],
    ["Pocket", "raidPocket", capacity.pocket],
    [`Backpack · ${backpackName}`, "raidBag", capacity.backpack]
  ].forEach(([title, key, slotCapacity]) => {
    const list = state[key];
    const group = inventoryGroup(
      title,
      list,
      `${list.length}/${slotCapacity}`,
      () => [],
      (item, index) => ({ kind: "raidContainer", container: key, index }),
      { kind: "raidContainer", container: key }
    );
    inventory.append(group);
  });
  inventory.append(inventoryGroup(
    "Safe Container",
    state.safeBox,
    `${state.safeBox.length}/${safeContainerCapacity} slot`,
    () => [],
    (item, index) => ({ kind: "raidContainer", container: "safeBox", index }),
    { kind: "raidContainer", container: "safeBox" }
  ));
  if (state.deadEnemyInventory.length) {
    inventory.append(inventoryGroup("Enemy Remains", state.deadEnemyInventory, `${state.deadEnemyInventory.length} items`, (item, index) => [
      { label: "搜刮", handler: () => lootDeadEnemy(index), disabled: raidInventoryCount() >= totalRaidCapacity() }
    ]));
  }
}
