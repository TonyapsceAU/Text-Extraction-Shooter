export function renderFacilityView({ board, state, facilityDefinitions, makeButton, textLine, upgradeFacility }) {
  board.replaceChildren();
  const grid = document.createElement("div");
  grid.className = "facility-grid";
  facilityDefinitions.forEach((facility) => {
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
