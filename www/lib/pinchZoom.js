function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function distance(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

function midpoint(a, b) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

export function attachPinchZoom({ viewportEl, contentEl, minScale = 0.5, maxScale = 5 }) {
  const pointers = new Map();
  let scale = 1;
  let tx = 0;
  let ty = 0;

  let startScale = 1;
  let startTx = 0;
  let startTy = 0;
  let startDist = 0;
  let startMid = { x: 0, y: 0 };

  contentEl.style.touchAction = "none";

  function apply() {
    contentEl.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
  }

  function viewportPointToContent(pt) {
    const rect = viewportEl.getBoundingClientRect();
    const x = pt.x - rect.left;
    const y = pt.y - rect.top;
    return { x: (x - tx) / scale, y: (y - ty) / scale };
  }

  function onPointerDown(e) {
    viewportEl.setPointerCapture?.(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size === 1) {
      startTx = tx;
      startTy = ty;
      startScale = scale;
      startMid = { x: e.clientX, y: e.clientY };
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      startDist = distance(a, b);
      startScale = scale;
      startTx = tx;
      startTy = ty;
      startMid = midpoint(a, b);
    }
  }

  function onPointerMove(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size === 1) {
      const p = pointers.get(e.pointerId);
      const dx = p.x - startMid.x;
      const dy = p.y - startMid.y;
      tx = startTx + dx;
      ty = startTy + dy;
      apply();
      return;
    }

    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const dist = distance(a, b);
      if (!startDist) return;
      const nextScale = clamp((dist / startDist) * startScale, minScale, maxScale);

      // mantener el punto medio estable (zoom hacia el centro del gesto)
      const mid = midpoint(a, b);
      const before = viewportPointToContent(startMid);
      scale = nextScale;
      const after = viewportPointToContent(mid);
      tx = startTx + (mid.x - startMid.x) + (after.x - before.x) * scale;
      ty = startTy + (mid.y - startMid.y) + (after.y - before.y) * scale;
      apply();
    }
  }

  function onPointerUp(e) {
    pointers.delete(e.pointerId);
    if (pointers.size === 1) {
      const [p] = [...pointers.values()];
      startMid = { x: p.x, y: p.y };
      startTx = tx;
      startTy = ty;
      startScale = scale;
    }
  }

  function onWheel(e) {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const delta = -e.deltaY;
    const factor = delta > 0 ? 1.08 : 0.92;
    const nextScale = clamp(scale * factor, minScale, maxScale);

    const before = viewportPointToContent({ x: e.clientX, y: e.clientY });
    scale = nextScale;
    const rect = viewportEl.getBoundingClientRect();
    const vx = e.clientX - rect.left;
    const vy = e.clientY - rect.top;
    tx = vx - before.x * scale;
    ty = vy - before.y * scale;
    apply();
  }

  function reset() {
    scale = 1;
    tx = 0;
    ty = 0;
    apply();
  }

  viewportEl.addEventListener("pointerdown", onPointerDown, { passive: true });
  viewportEl.addEventListener("pointermove", onPointerMove, { passive: true });
  viewportEl.addEventListener("pointerup", onPointerUp, { passive: true });
  viewportEl.addEventListener("pointercancel", onPointerUp, { passive: true });
  viewportEl.addEventListener("wheel", onWheel, { passive: false });

  apply();

  return {
    reset,
    destroy() {
      viewportEl.removeEventListener("pointerdown", onPointerDown);
      viewportEl.removeEventListener("pointermove", onPointerMove);
      viewportEl.removeEventListener("pointerup", onPointerUp);
      viewportEl.removeEventListener("pointercancel", onPointerUp);
      viewportEl.removeEventListener("wheel", onWheel);
    }
  };
}

