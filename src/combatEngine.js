const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function calculateEnemyHitChance({ accuracy, noise, cover = 0, inCover = false }) {
  return clamp(accuracy + noise * 0.002 - cover * 0.35 - (inCover ? 0.28 : 0), 0.08, 0.85);
}

export function calculateIncomingDamage({ baseDamage, armor = 0, inCover = false }) {
  const armorReduction = Math.min(0.7, armor / 100);
  const damage = Math.max(1, Math.round(baseDamage * (1 - armorReduction) * (inCover ? 0.72 : 1)));
  return { damage, armorReduction };
}

export function calculatePlayerHitChance({
  aimed,
  skillBonus = 0,
  weaponAccuracy = 0,
  opticBonus = 0,
  conditionPenalty = 0,
  enemyFlanking = false,
  energy = 100,
  hydration = 100
}) {
  const survivalPenalty = (energy < 20 ? 0.08 : 0) + (hydration < 20 ? 0.08 : 0);
  const baseChance = aimed ? 0.84 : 0.68;
  return clamp(
    baseChance + skillBonus + weaponAccuracy + opticBonus - conditionPenalty
      - (enemyFlanking ? 0.1 : 0) - survivalPenalty,
    0.1,
    0.94
  );
}

export function calculatePlayerShotDamage({ aimed, weaponDamageBonus = 0 }) {
  return (aimed ? 38 : 26) + weaponDamageBonus;
}

export function calculateActionEffects({
  energyCost = 4,
  hydrationCost = 2,
  noise = 0,
  energy,
  hydration,
  enduranceLevel = 0,
  noiseTransmission = 1,
  loadoutWeight = 0,
  overweightThreshold = 18
}) {
  const isEncumbered = loadoutWeight > overweightThreshold + enduranceLevel * 1.5;
  const enduranceDiscount = Math.max(0.7, 1 - enduranceLevel * 0.03);
  const energyMultiplier = hydration < 15 ? 1.5 : 1;
  const noiseMultiplier = noiseTransmission * (isEncumbered ? 1.65 : 1);
  return {
    energy: Math.max(0, energy - energyCost * enduranceDiscount * energyMultiplier),
    hydration: Math.max(0, hydration - hydrationCost),
    noise: Math.round(noise * noiseMultiplier),
    isEncumbered
  };
}
