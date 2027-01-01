export function bindAppControls({ state, GamePhase, setHideoutTab, setDeployTab, setCharacterTab, setRaidCharacterTab, restoreAtHideout, toggleAudio, returnToHideout, downloadSave, importSave, fireShot, suppressEnemy, takeCover, tacticalRetreat, lootRoom, lootDeadEnemy, advanceBuilding, holdExtract, currentBuilding,quickTransfer, quickEquip, discardOrDeleteItem, getHoveredPayload, itemPayloadMap }) {
  document.querySelectorAll("[data-hideout-tab]").forEach((button) => button.addEventListener("click", () => setHideoutTab(button.dataset.hideoutTab)));
  document.querySelectorAll("[data-deploy-tab]").forEach((button) => button.addEventListener("click", () => setDeployTab(button.dataset.deployTab)));
  document.querySelectorAll("[data-character-tab]").forEach((button) => button.addEventListener("click", () => setCharacterTab(button.dataset.characterTab)));
  document.querySelectorAll("[data-raid-character-tab]").forEach((button) => button.addEventListener("click", () => setRaidCharacterTab(button.dataset.raidCharacterTab)));
  document.querySelector("#restoreCharacter").addEventListener("click", restoreAtHideout);
  document.querySelector("#toggleAudio").addEventListener("click", toggleAudio);
  document.querySelector("#backToHideout").addEventListener("click", returnToHideout);
  document.querySelector("#exportSave").addEventListener("click", downloadSave);
  document.querySelector("#importSave").addEventListener("click", () => document.querySelector("#importFile").click());
  document.querySelector("#importFile").addEventListener("change", (event) => importSave(event.target.files[0]));
  // Left Ctrl + 左鍵（快速轉移） / Left Alt + 左鍵（快速裝備）
  document.addEventListener("click", (event) => {
    if (!event.ctrlKey && !event.altKey) return;
    const target = event.target.closest("[data-item-source='true']");
    if (!target) return;
    const payload = itemPayloadMap.get(target);
    if (!payload) return;

    event.preventDefault();
    event.stopPropagation();

    if (event.ctrlKey) quickTransfer(payload);
    else if (event.altKey) quickEquip(payload);
  }, true);

  // Delete（游標懸停丟棄／刪除）
  window.addEventListener("keydown", (event) => {
    if (event.key !== "Delete" || event.repeat) return;
    if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
    const payload = getHoveredPayload();
    if (!payload) return;
    event.preventDefault();
    discardOrDeleteItem(payload);
  });
  const menuWrap = document.querySelector(".menu-wrap");
  if (menuWrap) {
    document.addEventListener("click", (event) => {
      if (menuWrap.open && !menuWrap.contains(event.target)) {
        menuWrap.open = false;
      }
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && menuWrap.open) {
        menuWrap.open = false;
      }
    });
  }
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
}
