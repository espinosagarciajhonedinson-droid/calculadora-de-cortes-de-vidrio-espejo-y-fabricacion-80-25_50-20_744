function canPlaceInRow({ rowY, rowHeight, rowUsedW, sheetW, sheetH, pieceW, pieceH, kerf }) {
  const x = rowUsedW === 0 ? 0 : rowUsedW + kerf;
  const y = rowY;
  if (y + pieceH > sheetH) return null;
  if (x + pieceW > sheetW) return null;
  if (pieceH > rowHeight) return null;
  return { x, y };
}

export function packShelves({ sheetW, sheetH, kerf, pieces, allowRotate, orderBy }) {
  const k = Math.max(0, Math.floor(kerf ?? 0));
  const W = Math.floor(sheetW);
  const H = Math.floor(sheetH);
  let items = (pieces || [])
    .map((p) => ({
      id: p.id,
      w: Math.floor(p.w),
      h: Math.floor(p.h),
      label: p.label || p.id
    }))
    .filter((p) => p.w > 0 && p.h > 0 && p.w <= W && p.h <= H)
    .slice();

  const key = orderBy || "maxSide";
  const sorters = {
    maxSide: (a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h),
    area: (a, b) => b.w * b.h - a.w * a.h,
    width: (a, b) => b.w - a.w,
    height: (a, b) => b.h - a.h,
    perimeter: (a, b) => (b.w + b.h) - (a.w + a.h)
  };
  const sorter = sorters[key] || sorters.maxSide;
  items.sort(sorter);

  /** @type {{id:string, label:string, x:number, y:number, w:number, h:number, rotated:boolean}[]} */
  const placed = [];

  /** @type {{y:number, height:number, usedW:number}[]} */
  const rows = [];

  function newRow(height) {
    const y = rows.length ? rows[rows.length - 1].y + rows[rows.length - 1].height + k : 0;
    rows.push({ y, height, usedW: 0 });
    return rows[rows.length - 1];
  }

  function tryPlaceInExistingRows(item, w, h) {
    for (const row of rows) {
      const pos = canPlaceInRow({
        rowY: row.y,
        rowHeight: row.height,
        rowUsedW: row.usedW,
        sheetW: W,
        sheetH: H,
        pieceW: w,
        pieceH: h,
        kerf: k
      });
      if (!pos) continue;
      const xStart = row.usedW === 0 ? 0 : row.usedW + k;
      row.usedW = xStart + w;
      placed.push({ id: item.id, label: item.label, x: pos.x, y: pos.y, w, h, rotated: w !== item.w });
      return true;
    }
    return false;
  }

  for (const item of items) {
    const o1 = { w: item.w, h: item.h };
    const o2 = { w: item.h, h: item.w };

    if (tryPlaceInExistingRows(item, o1.w, o1.h)) continue;
    if (allowRotate && tryPlaceInExistingRows(item, o2.w, o2.h)) continue;

    // nueva fila con altura del item
    const row = newRow(o1.h);
    if (row.y + row.height > H) return { placed, remaining: items.slice(items.indexOf(item)), rows, ok: false };

    if (o1.w <= W) {
      row.usedW = o1.w;
      placed.push({ id: item.id, label: item.label, x: 0, y: row.y, w: o1.w, h: o1.h, rotated: false });
      continue;
    }
    if (allowRotate && o2.w <= W && o2.h <= row.height) {
      row.usedW = o2.w;
      placed.push({ id: item.id, label: item.label, x: 0, y: row.y, w: o2.w, h: o2.h, rotated: true });
      continue;
    }

    return { placed, remaining: items.slice(items.indexOf(item)), rows, ok: false };
  }

  const usedArea = placed.reduce((s, r) => s + r.w * r.h, 0);
  const totalArea = W * H;
  return { placed, remaining: [], rows, ok: true, usedArea, totalArea };
}

export function packIntoMultipleSheets({ sheetW, sheetH, kerf, pieces, allowRotate }) {
  /** @type {{id:string,w:number,h:number,label?:string}[]} */
  const remaining = [...(pieces || [])];
  /** @type {{placed:any[], usedArea:number, totalArea:number}[]} */
  const sheets = [];

  let guard = 0;
  while (remaining.length && guard++ < 999) {
    const res = packShelves({ sheetW, sheetH, kerf, pieces: remaining, allowRotate });
    sheets.push({ placed: res.placed, usedArea: res.usedArea || 0, totalArea: res.totalArea || sheetW * sheetH });
    const placedIds = new Set(res.placed.map((p) => p.id));
    for (let i = remaining.length - 1; i >= 0; i--) {
      if (placedIds.has(remaining[i].id)) remaining.splice(i, 1);
    }
    if (!res.ok && res.placed.length === 0) break;
  }

  return { sheets, remaining };
}

export function packIntoMultipleSheetsBest({ sheetW, sheetH, kerf, pieces, allowRotate }) {
  const strategies = ["maxSide", "area", "perimeter", "width", "height"];
  /** @type {{sheets:any[], remaining:any[], score:{sheets:number,waste:number}}|null} */
  let best = null;

  for (const orderBy of strategies) {
    const remaining = [...(pieces || [])];
    /** @type {{placed:any[], usedArea:number, totalArea:number}[]} */
    const sheets = [];
    let guard = 0;
    while (remaining.length && guard++ < 999) {
      const res = packShelves({ sheetW, sheetH, kerf, pieces: remaining, allowRotate, orderBy });
      sheets.push({ placed: res.placed, usedArea: res.usedArea || 0, totalArea: res.totalArea || sheetW * sheetH });
      const placedIds = new Set(res.placed.map((p) => p.id));
      for (let i = remaining.length - 1; i >= 0; i--) {
        if (placedIds.has(remaining[i].id)) remaining.splice(i, 1);
      }
      if (!res.ok && res.placed.length === 0) break;
    }

    const usedArea = sheets.reduce((s, sh) => s + sh.usedArea, 0);
    const totalArea = sheets.length * (sheetW * sheetH);
    const waste = totalArea - usedArea;
    const score = { sheets: sheets.length, waste };

    if (!best) best = { sheets, remaining, score };
    else if (score.sheets < best.score.sheets) best = { sheets, remaining, score };
    else if (score.sheets === best.score.sheets && score.waste < best.score.waste) best = { sheets, remaining, score };
  }

  return best || { sheets: [], remaining: pieces || [], score: { sheets: 0, waste: 0 } };
}
