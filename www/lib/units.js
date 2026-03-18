export function toMm(value, unit) {
  const v = Number(value);
  if (!Number.isFinite(v) || v <= 0) return 0;
  if (unit === "m") return Math.round(v * 1000);
  return Math.round(v * 10); // cm -> mm
}

export function mmToM(mm) {
  return mm / 1000;
}

export function areaM2(widthMm, heightMm) {
  return (widthMm / 1000) * (heightMm / 1000);
}

