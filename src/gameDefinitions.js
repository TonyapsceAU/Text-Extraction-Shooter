export const BODY_PARTS = [
  ["head", "Head", 35], ["thorax", "Thorax", 85], ["stomach", "Stomach", 70],
  ["leftArm", "Left Arm", 60], ["rightArm", "Right Arm", 60],
  ["leftLeg", "Left Leg", 65], ["rightLeg", "Right Leg", 65]
];

export const EQUIPMENT_SLOTS = [
  ["earpiece", "Earpiece"], ["helmet", "Helmet"], ["faceCover", "Face Cover"], ["eyewear", "Eyewear"],
  ["armorVest", "Armor Vest"], ["primary", "Sling"], ["secondary", "Back"], ["pistol", "Holster"], ["melee", "Melee"],
  ["tacticalRig", "Tactical Rig"], ["backpack", "Backpack"]
];

export const BARTER_OFFERS = [
  { id: "field-medkit", title: "戰地急救包", reward: "bandage", cost: [{ itemId: "gunpowder", count: 1 }, { itemId: "suppressor-parts", count: 1 }] },
  { id: "ration-pack", title: "補給口糧組", reward: "field-ration", cost: [{ itemId: "gunpowder", count: 1 }] }
];

export const FACILITY_DEFS = [
  { id: "medical", name: "醫療站", description: "降低回補治療費用，每級 12%。", costs: [350, 600, 900] },
  { id: "armory", name: "軍械庫／工作台", description: "每級提升射擊命中率 2%，並解鎖部分高階貨品。", costs: [400, 650, 950] },
  { id: "storage", name: "倉庫擴容", description: "每級增加背包 2 格容量。", costs: [450, 700, 1050] },
  { id: "intel", name: "情報中心", description: "降低商人購買價格並提升出售估價。", costs: [500, 750, 1100] }
];
