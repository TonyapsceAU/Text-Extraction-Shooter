export function normalizeSeed(seed) {
  const parsed = Number(seed);
  if (Number.isFinite(parsed)) return (Math.trunc(parsed) >>> 0) || 1;
  let hash = 2166136261;
  for (const char of String(seed ?? "dead-drop")) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0 || 1;
}

export function createSeededRandom(seed) {
  let state = normalizeSeed(seed);
  return () => {
    state += 0x6D2B79F5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
