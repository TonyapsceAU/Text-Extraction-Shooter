export function renderRaidMapView({ container, state, map, items, currentBuilding, hasRaidKey, moveToBuilding, activateGenerator, selectExit, canUseExit, resolveDynamicEvent, makeButton, textLine, phase }) {
  container.replaceChildren();
  const list = document.createElement("div");
  map.buildings.forEach((building, index) => {
    const node = document.createElement("div");
    node.className = `route-node${index < state.buildingIndex ? " done" : ""}${index === state.buildingIndex ? " current" : ""}`;
    const lootPoints = state.raidLootPoints.filter((point) => point.buildingId === building.id);
    const lootStatus = lootPoints.length ? ` · ${lootPoints.filter((point) => point.searched).length}/${lootPoints.length} 已搜` : "";
    node.innerHTML = `<span class="node-marker"></span><span><strong></strong>${building.type === "indoor" ? "室內" : "戶外"} · 掩體 ${Math.round((building.cover ?? 0) * 100)}%${lootStatus}</span>`;
    node.querySelector("strong").textContent = `${index + 1}. ${building.name}`;
    if (state.phase === phase.IN_RAID && currentBuilding().connections?.includes(building.id) && !state.enemy) {
      node.append(makeButton(building.locked && !hasRaidKey(building.keyRequired) ? "需鑰匙" : "移動", () => moveToBuilding(building.id), {
        disabled: building.locked && !hasRaidKey(building.keyRequired)
      }));
    }
    list.append(node);
  });
  const exit = document.createElement("div");
  exit.className = "exit-marker";
  exit.textContent = `撤離點：${state.currentExit?.name ?? map.exits.map((entry) => entry.name).join(" / ")} · ${state.phase === phase.EXTRACTING ? `倒數 ${state.extractTurnsLeft} 回合` : "滿足條件後可撤離"}`;
  container.append(list, exit);
  if (state.phase !== phase.IN_RAID) return;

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
