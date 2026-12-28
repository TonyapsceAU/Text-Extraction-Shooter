export const SAVE_KEY = "dead_drop_save";
export const SAVE_VERSION = 2;

export function createDefaultSave() {
  return {
    version: SAVE_VERSION,
    credits: 500,
    hp: 100,
    maxHp: 100,
    backpack: [],
    safeBox: [],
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
      safeBox: Array.isArray(save.safeBox) ? save.safeBox : [],
      stash: Array.isArray(save.stash) ? save.stash : []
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
