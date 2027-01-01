export function buildItemInspection(item, { sellPrice = null } = {}) {
  if (!item) return null;
  const stats = [
    ["分類", item.category ?? "--"],
    ["估價", Number.isFinite(item.value) ? `$${item.value}` : "--"],
    ["商人收購", Number.isFinite(sellPrice) ? `$${sellPrice}` : "--"],
    ["重量", Number.isFinite(item.weight) ? `${item.weight} kg` : "--"],
    ["裝備槽位", item.equipmentSlot ?? "--"],
    ["容器容量", Number.isFinite(item.slots) ? `${item.slots} 格` : "--"],
    ["護甲", Number.isFinite(item.armor) ? `${item.armor}` : "--"],
    ["治療", Number.isFinite(item.heal) ? `+${item.heal}` : "--"],
    ["水分 / 能量", `${item.hydrationRestore ? `+${item.hydrationRestore}` : "--"} / ${item.energyRestore ? `+${item.energyRestore}` : "--"}`],
    ["口徑", item.caliber ?? "--"],
    ["傷害 / 準度 / 噪音修正", [
      Number.isFinite(item.damageBonus) ? `DMG ${item.damageBonus >= 0 ? "+" : ""}${item.damageBonus}` : "--",
      Number.isFinite(item.accuracyModifier) ? `ACC ${item.accuracyModifier >= 0 ? "+" : ""}${item.accuracyModifier}` : "--",
      Number.isFinite(item.noiseModifier) ? `NOISE ${item.noiseModifier >= 0 ? "+" : ""}${item.noiseModifier}` : "--"
    ].join(" · ")],
    ["耐久 / 彈藥 / FIR", "--"]
  ];
  return { title: item.name ?? "未命名物品", stats };
}