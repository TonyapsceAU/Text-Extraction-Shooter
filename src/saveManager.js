export const SAVE_KEY = "dead_drop_save";
export const SAVE_VERSION = 3;

export function createDefaultSave() {
  return {
    version: SAVE_VERSION,
    credits: 500,
    hp: 100,
    maxHp: 100,
    backpack: [],
    tacticalRig: [],
    pocket: [],
    safeBox: [],
    equipment: {},
    bodyHealth: null,
    hydration: 100,
    energy: 100,
    conditions: [],
    stash: []
  };
}

export class SaveManager {
  constructor(storage = localStorage) {
    this.storage = storage;
  }

  load() {
    try {
      let raw = this.storage.getItem(SAVE_KEY);
      if (!raw) raw = this.storage.getItem("dead_drop_save_v1");
      if (!raw) return createDefaultSave();
      return this.migrate(JSON.parse(raw));
    } catch {
      return createDefaultSave();
    }
  }

  save(save) {
    const envelope = { ...save, version: SAVE_VERSION };
    this.storage.setItem(SAVE_KEY, JSON.stringify(envelope));
  }

  migrate(save) {
    if (!save || typeof save !== "object") return createDefaultSave();
    const defaults = createDefaultSave();
    const migrated = {
      ...defaults,
      ...save,
      version: SAVE_VERSION,
      backpack: Array.isArray(save.backpack) ? save.backpack : [],
      tacticalRig: Array.isArray(save.tacticalRig) ? save.tacticalRig : [],
      pocket: Array.isArray(save.pocket) ? save.pocket : [],
      safeBox: Array.isArray(save.safeBox) ? save.safeBox : [],
      stash: Array.isArray(save.stash) ? save.stash : [],
      equipment: save.equipment && typeof save.equipment === "object" ? save.equipment : {},
      bodyHealth: save.bodyHealth && typeof save.bodyHealth === "object" ? save.bodyHealth : null,
      hydration: Number.isFinite(save.hydration) ? Math.max(0, Math.min(100, save.hydration)) : 100,
      energy: Number.isFinite(save.energy) ? Math.max(0, Math.min(100, save.energy)) : 100,
      conditions: Array.isArray(save.conditions) ? save.conditions : []
    };

    // v1 used a keyless localStorage payload and no save version.
    if (save.credits === undefined) migrated.credits = defaults.credits;
    return migrated;
  }

  exportJson(save) {
    return JSON.stringify({ ...save, version: SAVE_VERSION }, null, 2);
  }

  importJson(text) {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object") throw new Error("存檔格式無效");
    return this.migrate(parsed);
  }
}
