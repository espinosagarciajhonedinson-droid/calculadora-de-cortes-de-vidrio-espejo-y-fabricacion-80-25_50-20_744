export function optimizeCuts1D({ piecesMm, stockLengthMm, kerfMm }) {
  const kerf = Math.max(0, Math.floor(kerfMm ?? 0));
  const stock = Math.max(1, Math.floor(stockLengthMm));
  const pieces = (piecesMm || [])
    .map((x) => Math.floor(x))
    .filter((x) => Number.isFinite(x) && x > 0 && x <= stock)
    .sort((a, b) => b - a);

  /** @type {{cuts:number[], usedMm:number, wasteMm:number}[]} */
  const bars = [];

  for (const piece of pieces) {
    let placed = false;
    for (const bar of bars) {
      const usedWithKerf = bar.usedMm + kerf + piece; // kerf entre piezas
      if (usedWithKerf <= stock) {
        bar.cuts.push(piece);
        bar.usedMm = usedWithKerf;
        placed = true;
        break;
      }
    }
    if (!placed) {
      bars.push({ cuts: [piece], usedMm: piece, wasteMm: 0 });
    }
  }

  for (const bar of bars) {
    bar.wasteMm = Math.max(0, stock - bar.usedMm);
  }

  return {
    bars,
    totalPieces: pieces.length,
    stockLengthMm: stock,
    kerfMm: kerf,
    totalWasteMm: bars.reduce((sum, b) => sum + b.wasteMm, 0)
  };
}
