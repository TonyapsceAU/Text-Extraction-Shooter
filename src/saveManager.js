export const SAVE_KEY = "dead_drop_save";
export const SAVE_VERSION = 5;
const BODY_PART_MAX_HP = Object.freeze({
  head: 35,
  thorax: 85,
  stomach: 70,
  leftArm: 60,
  rightArm: 60,
  leftLeg: 65,
  rightLeg: 65
});

function normalizeBodyHealth(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const normalized = {};
  for (const [partId, maxHp] of Object.entries(BODY_PART_MAX_HP)) {
    const value = raw[partId];
    if (!Number.isFinite(value)) {
      normalized[partId] = maxHp;
    } else {
      normalized[partId] = Math.max(0, Math.min(maxHp, Math.round(value)));
    }
  }
  return normalized;
}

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
    market: {},
    stash: [],
    vendorReputation: {},
    missions: {},
    facilities: { medical: 0, armory: 0, storage: 0, intel: 0 },
    skills: {
      marksmanship: { level: 0, xp: 0 },
      scavenging: { level: 0, xp: 0 },
      endurance: { level: 0, xp: 0 }
    },
    storyQuests: {},
    npcReputation: {},
    audioEnabled: false,
    seed: 1
  };
}

export class SaveManager {
  constructor(storage = localStorage) {
    this.storage = storage;
  }
  
  hasSave() {
    return Boolean(
      this.storage.getItem(SAVE_KEY) || this.storage.getItem("dead_drop_save_v1")
    );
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
      bodyHealth: normalizeBodyHealth(save.bodyHealth),
      hydration: Number.isFinite(save.hydration) ? Math.max(0, Math.min(100, save.hydration)) : 100,
      energy: Number.isFinite(save.energy) ? Math.max(0, Math.min(100, save.energy)) : 100,
      conditions: Array.isArray(save.conditions) ? save.conditions : [],
      market: save.market && typeof save.market === "object" && !Array.isArray(save.market) ? save.market : {},
      vendorReputation: save.vendorReputation && typeof save.vendorReputation === "object" ? save.vendorReputation : {},
      missions: save.missions && typeof save.missions === "object" ? save.missions : {},
      facilities: { ...defaults.facilities, ...(save.facilities ?? {}) },
      skills: {
        ...defaults.skills,
        ...(save.skills ?? {}),
        marksmanship: { ...defaults.skills.marksmanship, ...(save.skills?.marksmanship ?? {}) },
        scavenging: { ...defaults.skills.scavenging, ...(save.skills?.scavenging ?? {}) },
        endurance: { ...defaults.skills.endurance, ...(save.skills?.endurance ?? {}) }
      },
      storyQuests: save.storyQuests && typeof save.storyQuests === "object" ? save.storyQuests : {},
      npcReputation: save.npcReputation && typeof save.npcReputation === "object" ? save.npcReputation : {},
      audioEnabled: Boolean(save.audioEnabled),
      seed: Number.isFinite(save.seed) ? (Math.trunc(save.seed) >>> 0) || 1 : 1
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
