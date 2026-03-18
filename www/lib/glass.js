import { areaM2 } from "./units.js";
import { packIntoMultipleSheetsBest } from "./packing2d.js";

export function sheetAreaM2(sheet) {
  return (sheet.anchoCm / 100) * (sheet.altoCm / 100);
}

export function sheetPricePerM2(sheet) {
  if (Number.isFinite(sheet?.precioM2) && sheet.precioM2 > 0) return sheet.precioM2;
  const a = sheetAreaM2(sheet);
  const precio = Number(sheet?.precio || 0);
  return a > 0 ? precio / a : 0;
}

export function computeGlassByArea({ sheet, piecesMm }) {
  const area = piecesMm.reduce((s, p) => s + areaM2(p.w, p.h), 0);
  const unit = sheetPricePerM2(sheet);
  return { areaM2: area, unitPriceM2: unit, cost: area * unit, mode: "area" };
}

export function computeGlassBySheets({ config, sheet, piecesMm, allowRotate }) {
  const W = Math.round(sheet.anchoCm * 10);
  const H = Math.round(sheet.altoCm * 10);
  const kerf = config.glass.kerfMm ?? 3;
  const packBest = packIntoMultipleSheetsBest({
    sheetW: W,
    sheetH: H,
    kerf,
    allowRotate: !!allowRotate,
    pieces: piecesMm.map((p) => ({ id: p.id, w: p.w, h: p.h, label: p.label }))
  });
  const sheetsUsed = packBest.sheets.length;
  const unitM2 = sheetPricePerM2(sheet);
  const sheetPrice = sheetAreaM2(sheet) * unitM2;
  const cost = sheetsUsed * sheetPrice;
  const usedArea = packBest.sheets.reduce((s, sh) => s + sh.usedArea, 0);
  const totalArea = sheetsUsed * (W * H);
  return {
    mode: "sheets",
    kerfMm: kerf,
    sheetsUsed,
    cost,
    pack: packBest,
    usedAreaM2: usedArea / 1e6,
    wasteAreaM2: (totalArea - usedArea) / 1e6
  };
}

export function computeGlassAuto({ config, sheet, piecesMm, allowRotate }) {
  const areaRes = computeGlassByArea({ sheet, piecesMm });
  const sheetsRes = computeGlassBySheets({ config, sheet, piecesMm, allowRotate });

  // Regla automática:
  // - Si requiere más de 1 lámina: cobrar por láminas (protege contra nesting ineficiente).
  // - Si cabe en 1 lámina sin completarla: cobrar por m² (área real).
  // - Si prácticamente llena la lámina: por lámina (equivalente o más simple).
  const sheetArea = sheetAreaM2(sheet);
  const fillRatio = sheetArea > 0 ? areaRes.areaM2 / sheetArea : 0;
  let chosen = "area";
  if (sheetsRes.sheetsUsed > 1) chosen = "sheets";
  else if (fillRatio >= 0.98) chosen = "sheets";

  const chosenRes = chosen === "sheets" ? sheetsRes : areaRes;
  return {
    mode: "auto",
    chosen,
    fillRatio,
    area: areaRes,
    sheets: sheetsRes,
    cost: chosenRes.cost
  };
}
