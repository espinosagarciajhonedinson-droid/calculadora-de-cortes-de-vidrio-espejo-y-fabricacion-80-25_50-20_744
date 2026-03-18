import { areaM2 } from "./units.js";
import { packIntoMultipleSheets } from "./packing2d.js";

export function sheetAreaM2(sheet) {
  return (sheet.anchoCm / 100) * (sheet.altoCm / 100);
}

export function sheetPricePerM2(sheet) {
  const a = sheetAreaM2(sheet);
  return a > 0 ? sheet.precio / a : 0;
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
  const pack = packIntoMultipleSheets({
    sheetW: W,
    sheetH: H,
    kerf,
    allowRotate: !!allowRotate,
    pieces: piecesMm.map((p) => ({ id: p.id, w: p.w, h: p.h, label: p.label }))
  });
  const sheetsUsed = pack.sheets.length;
  const cost = sheetsUsed * sheet.precio;
  const usedArea = pack.sheets.reduce((s, sh) => s + sh.usedArea, 0);
  const totalArea = sheetsUsed * (W * H);
  return {
    mode: "sheets",
    kerfMm: kerf,
    sheetsUsed,
    cost,
    pack,
    usedAreaM2: usedArea / 1e6,
    wasteAreaM2: (totalArea - usedArea) / 1e6
  };
}

