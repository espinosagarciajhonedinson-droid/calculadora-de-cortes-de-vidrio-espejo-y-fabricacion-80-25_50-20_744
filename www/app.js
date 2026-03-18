import { loadConfig, saveConfig, loadQuotes, saveQuotes, loadDraft, saveDraft, clearDraft } from "./lib/store.js";
import { moneyCOP, num, todayISO, uid } from "./lib/format.js";
import { toMm, areaM2 } from "./lib/units.js";
import { buildAluminumRequest, TEMPLATES } from "./lib/aluminum.js";
import { computeGlassAuto, computeGlassByArea, computeGlassBySheets, sheetAreaM2, sheetPricePerM2 } from "./lib/glass.js";
import { attachPinchZoom } from "./lib/pinchZoom.js";
import { buildSimplePdf } from "./lib/pdf.js";

const viewEl = document.querySelector("#view");
const tabs = [...document.querySelectorAll(".tab")];

let config = loadConfig();
let quotes = loadQuotes();

let draft = loadDraft() || makeEmptyDraft();
/** @type {{destroy:Function}[]} */
let activeZoomers = [];

registerSW();
render();
window.addEventListener("hashchange", render);

function registerSW() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

function makeEmptyDraft() {
  return {
    id: uid(),
    fechaISO: todayISO(),
    cliente: { nombre: "", telefono: "", correo: "", direccion: "" },
    trabajo: {
      tipo: "Ventana",
      unidad: "cm",
      ancho: 120,
      alto: 100,
      sistemaId: "8025_negro",
      plantillaId: "marco_fijo"
    },
    vidrio: {
      sheetId: config.glass.sheets[0]?.id,
      modo: "auto",
      allowRotate: true,
      piezas: [{ id: uid(), nombre: "Paño 1", unidad: "cm", ancho: 120, alto: 100, cantidad: 1 }]
    },
    extras: {
      transporte: config.extras.transporte.valor,
      siliconaUnidades: config.extras.silicona.unidades,
      accesorios: [],
      otros: []
    },
    manoObra: structuredClone(config.manoObra),
    notas: ""
  };
}

function currentRoute() {
  const h = location.hash || "#/cotizar";
  const match = h.match(/^#\/([a-z-]+)/i);
  return match ? match[1] : "cotizar";
}

function setActiveTab(route) {
  for (const a of tabs) {
    a.classList.toggle("is-active", a.getAttribute("href") === `#/${route}`);
  }
}

function render() {
  for (const z of activeZoomers) z.destroy?.();
  activeZoomers = [];

  const route = currentRoute();
  setActiveTab(route);

  if (route === "cotizar") return renderCotizar();
  if (route === "vidrio") return renderVidrio();
  if (route === "cotizaciones") return renderCotizaciones();
  if (route === "config") return renderConfig();
  return renderCotizar();
}

function computeDraft() {
  const wMm = toMm(draft.trabajo.ancho, draft.trabajo.unidad);
  const hMm = toMm(draft.trabajo.alto, draft.trabajo.unidad);
  const area = areaM2(wMm, hMm);

  const alu = buildAluminumRequest({
    config,
    systemId: draft.trabajo.sistemaId,
    templateId: draft.trabajo.plantillaId,
    widthMm: wMm,
    heightMm: hMm
  });

  const sheet = config.glass.sheets.find((s) => s.id === draft.vidrio.sheetId) || config.glass.sheets[0];
  const piecesExpanded = expandPiecesToMm(draft.vidrio.piezas);
  const glass =
    draft.vidrio.modo === "auto"
      ? computeGlassAuto({ config, sheet, piecesMm: piecesExpanded, allowRotate: draft.vidrio.allowRotate })
      : draft.vidrio.modo === "area"
        ? computeGlassByArea({ sheet, piecesMm: piecesExpanded })
        : computeGlassBySheets({ config, sheet, piecesMm: piecesExpanded, allowRotate: draft.vidrio.allowRotate });

  const extrasCost =
    Number(draft.extras.transporte || 0) +
    Number(draft.extras.siliconaUnidades || 0) * Number(config.extras.silicona.valor || 0) +
    sumNamedItems(draft.extras.accesorios) +
    sumNamedItems(draft.extras.otros);

  const vidrioCost = Number(glass?.cost || 0);
  const materiales = (alu.cost || 0) + vidrioCost + extrasCost;
  const manoObra =
    draft.manoObra.modo === "fijo"
      ? Number(draft.manoObra.valorFijo || 0)
      : materiales * (Number(draft.manoObra.porcentaje || 0) / 100);
  const total = materiales + manoObra;

  return {
    wMm,
    hMm,
    areaM2: area,
    alu,
    sheet,
    glass,
    extrasCost,
    materiales,
    manoObra,
    total,
    pricePerM2: area > 0 ? total / area : 0
  };
}

function sumNamedItems(items) {
  if (!Array.isArray(items)) return 0;
  return items.reduce((sum, it) => sum + Number(it.valor || 0), 0);
}

function expandPiecesToMm(piezas) {
  const res = [];
  for (const p of piezas || []) {
    const w = toMm(p.ancho, p.unidad || "cm");
    const h = toMm(p.alto, p.unidad || "cm");
    const qty = Math.max(1, Math.floor(Number(p.cantidad || 1)));
    for (let i = 0; i < qty; i++) {
      res.push({ id: `${p.id}-${i}`, label: p.nombre || `Pieza`, w, h });
    }
  }
  return res;
}

function htm(strings, ...values) {
  return strings.reduce((acc, s, i) => acc + s + (values[i] ?? ""), "");
}

function renderCotizar() {
  const c = computeDraft();
  const system = config.aluminum.systems[draft.trabajo.sistemaId];
  const sheet = c.sheet;
  const glassSummary = summarizeGlass(c.glass, sheet);

  viewEl.innerHTML = htm`
    <div class="grid">
      <section class="card">
        <div class="card__hd">
          <div>
            <div class="card__title">Trabajo</div>
            <div class="card__sub">Medidas, sistema y vidrio</div>
          </div>
          <div class="row">
            <button class="btn" id="btn-reset">Nuevo</button>
            <button class="btn primary" id="btn-save">Guardar</button>
          </div>
        </div>
        <div class="card__bd">
          <div class="row">
            <div class="col">
              <div class="field">
                <div class="label">Cliente</div>
                <input class="input" id="cli-nombre" placeholder="Nombre" value="${escapeAttr(draft.cliente.nombre)}" />
              </div>
            </div>
            <div class="col">
              <div class="field">
                <div class="label">Teléfono</div>
                <input class="input" id="cli-tel" placeholder="WhatsApp" value="${escapeAttr(draft.cliente.telefono)}" />
              </div>
            </div>
            <div class="col">
              <div class="field">
                <div class="label">Correo</div>
                <input class="input" id="cli-mail" placeholder="correo@..." value="${escapeAttr(draft.cliente.correo)}" />
              </div>
            </div>
            <div class="col">
              <div class="field">
                <div class="label">Fecha</div>
                <input class="input" id="fecha" type="date" value="${escapeAttr(draft.fechaISO)}" />
              </div>
            </div>
          </div>

          <div class="field">
            <div class="label">Dirección del cliente</div>
            <input class="input" id="cli-dir" placeholder="Barrio / dirección / obra" value="${escapeAttr(draft.cliente.direccion)}" />
          </div>

          <div class="row">
            <div class="col">
              <div class="field">
                <div class="label">Tipo de trabajo</div>
                <select id="tipo">
                  ${["Ventana", "División", "Puerta", "Espejo"].map((t) => `<option ${t === draft.trabajo.tipo ? "selected" : ""}>${t}</option>`).join("")}
                </select>
              </div>
            </div>
            <div class="col">
              <div class="field">
                <div class="label">Sistema de aluminio</div>
                <select id="sistema">
                  ${Object.values(config.aluminum.systems)
                    .map((s) => `<option value="${s.id}" ${s.id === draft.trabajo.sistemaId ? "selected" : ""}>${escapeHtml(s.nombre)}</option>`)
                    .join("")}
                </select>
              </div>
            </div>
            <div class="col">
              <div class="field">
                <div class="label">Plantilla de perfiles</div>
                <select id="plantilla">
                  ${TEMPLATES.map((t) => `<option value="${t.id}" ${t.id === draft.trabajo.plantillaId ? "selected" : ""}>${escapeHtml(t.nombre)}</option>`).join("")}
                </select>
                <div class="note">${escapeHtml(TEMPLATES.find((t) => t.id === draft.trabajo.plantillaId)?.describe || "")}</div>
              </div>
            </div>
          </div>

          <div class="row">
            <div class="col">
              <div class="field">
                <div class="label">Ancho</div>
                <input class="input" id="ancho" type="number" inputmode="decimal" value="${escapeAttr(draft.trabajo.ancho)}" />
              </div>
            </div>
            <div class="col">
              <div class="field">
                <div class="label">Alto</div>
                <input class="input" id="alto" type="number" inputmode="decimal" value="${escapeAttr(draft.trabajo.alto)}" />
              </div>
            </div>
            <div class="col">
              <div class="field">
                <div class="label">Unidad</div>
                <select id="unidad">
                  <option value="cm" ${draft.trabajo.unidad === "cm" ? "selected" : ""}>cm</option>
                  <option value="m" ${draft.trabajo.unidad === "m" ? "selected" : ""}>m</option>
                </select>
              </div>
            </div>
          </div>

          <div class="hr"></div>

          <div class="row">
            <div class="col">
              <div class="field">
                <div class="label">Vidrio / Espejo (lámina base)</div>
                <select id="sheet">
                  ${config.glass.sheets
                    .map((s) => {
                      const u = sheetPricePerM2(s);
                      const sp = sheetAreaM2(s) * u;
                      return `<option value="${s.id}" ${s.id === draft.vidrio.sheetId ? "selected" : ""}>${escapeHtml(s.nombre)} · ${s.anchoCm}×${s.altoCm} cm · ${moneyCOP(u)}/m² · Lámina: ${moneyCOP(sp)}</option>`;
                    })
                    .join("")}
                </select>
                <div class="note">Área lámina: ${num(sheetAreaM2(sheet), 2)} m² · Precio: ${moneyCOP(sheetPricePerM2(sheet))}/m²</div>
              </div>
            </div>
            <div class="col">
              <div class="field">
                <div class="label">Modo de costo</div>
                <select id="glass-mode">
                  <option value="auto" ${draft.vidrio.modo === "auto" ? "selected" : ""}>Auto (m² si no llena / lámina si conviene)</option>
                  <option value="sheets" ${draft.vidrio.modo === "sheets" ? "selected" : ""}>Cobrar por láminas</option>
                  <option value="area" ${draft.vidrio.modo === "area" ? "selected" : ""}>Cobrar por m² (área real)</option>
                </select>
                <label class="note"><input id="rotate" type="checkbox" ${draft.vidrio.allowRotate ? "checked" : ""} /> Permitir rotar piezas</label>
              </div>
            </div>
          </div>

          <div class="split">
            <div>
              <div class="card__title" style="font-size:14px">Piezas de vidrio</div>
              <div class="card__sub">Agrega paños para el optimizador de cortes</div>
            </div>
            <button class="btn" id="add-piece">+ Agregar pieza</button>
          </div>
          <div class="hr"></div>
          <div style="overflow:auto">
            <table class="table">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th class="right">Ancho</th>
                  <th class="right">Alto</th>
                  <th>Unidad</th>
                  <th class="right">Cant.</th>
                  <th class="right"></th>
                </tr>
              </thead>
              <tbody>
                ${draft.vidrio.piezas
                  .map(
                    (p) => `
                      <tr data-piece="${p.id}">
                        <td><input class="input" data-f="nombre" value="${escapeAttr(p.nombre)}"/></td>
                        <td class="right"><input class="input" data-f="ancho" type="number" inputmode="decimal" value="${escapeAttr(p.ancho)}"/></td>
                        <td class="right"><input class="input" data-f="alto" type="number" inputmode="decimal" value="${escapeAttr(p.alto)}"/></td>
                        <td>
                          <select data-f="unidad">
                            <option value="cm" ${p.unidad === "cm" ? "selected" : ""}>cm</option>
                            <option value="m" ${p.unidad === "m" ? "selected" : ""}>m</option>
                          </select>
                        </td>
                        <td class="right"><input class="input" data-f="cantidad" type="number" value="${escapeAttr(p.cantidad)}"/></td>
                        <td class="right"><button class="btn danger" data-del="${p.id}">Eliminar</button></td>
                      </tr>
                    `
                  )
                  .join("")}
              </tbody>
            </table>
          </div>

          <div class="hr"></div>

          <div class="split">
            <div>
              <div class="card__title" style="font-size:14px">Extras</div>
              <div class="card__sub">Transporte, silicona y otros</div>
            </div>
            <div class="row">
              <button class="btn" id="add-acc">+ Accesorio</button>
              <button class="btn" id="add-oth">+ Otro material</button>
            </div>
          </div>

          <div class="row">
            <div class="col">
              <div class="field">
                <div class="label">Transporte</div>
                <input class="input" id="transporte" type="number" value="${escapeAttr(draft.extras.transporte)}" />
              </div>
            </div>
            <div class="col">
              <div class="field">
                <div class="label">Silicona (unidades × ${moneyCOP(config.extras.silicona.valor)})</div>
                <input class="input" id="silicona" type="number" value="${escapeAttr(draft.extras.siliconaUnidades)}" />
              </div>
            </div>
          </div>

          ${renderNamedItems("Accesorios", "acc", draft.extras.accesorios)}
          ${renderNamedItems("Otros materiales", "oth", draft.extras.otros)}

          <div class="hr"></div>
          <div class="split">
            <div>
              <div class="card__title" style="font-size:14px">Mano de obra / ganancia</div>
              <div class="card__sub">Se agrega al costo total de materiales</div>
            </div>
          </div>
          <div class="row">
            <div class="col">
              <div class="field">
                <div class="label">Modo</div>
                <select id="mo-modo">
                  <option value="porcentaje" ${draft.manoObra.modo === "porcentaje" ? "selected" : ""}>Porcentaje</option>
                  <option value="fijo" ${draft.manoObra.modo === "fijo" ? "selected" : ""}>Valor fijo</option>
                </select>
              </div>
            </div>
            <div class="col">
              <div class="field">
                <div class="label">Porcentaje (%)</div>
                <input class="input" id="mo-pct" type="number" value="${escapeAttr(draft.manoObra.porcentaje)}" ${draft.manoObra.modo === "fijo" ? "disabled" : ""} />
              </div>
            </div>
            <div class="col">
              <div class="field">
                <div class="label">Valor fijo</div>
                <input class="input" id="mo-fijo" type="number" value="${escapeAttr(draft.manoObra.valorFijo)}" ${draft.manoObra.modo === "porcentaje" ? "disabled" : ""} />
              </div>
            </div>
          </div>

          <div class="field">
            <div class="label">Notas</div>
            <textarea id="notas" placeholder="Observaciones...">${escapeHtml(draft.notas || "")}</textarea>
          </div>
        </div>
      </section>

      <aside class="card">
        <div class="card__hd">
          <div>
            <div class="card__title">Resumen</div>
            <div class="card__sub">${escapeHtml(system?.nombre || "")} · ${escapeHtml(sheet?.nombre || "")}</div>
          </div>
          <div class="row">
            <button class="btn" id="btn-pdf">PDF</button>
            <button class="btn" id="btn-share">Compartir</button>
          </div>
        </div>
        <div class="card__bd">
          <div class="kpi">
            <div class="kpi__item">
              <div class="kpi__label">Área</div>
              <div class="kpi__value">${num(c.areaM2, 3)} m²</div>
              <div class="kpi__hint">${num(c.wMm / 10, 1)}×${num(c.hMm / 10, 1)} cm</div>
            </div>
            <div class="kpi__item">
              <div class="kpi__label">Precio / m²</div>
              <div class="kpi__value money">${moneyCOP(c.pricePerM2)}</div>
              <div class="kpi__hint">Según total / área</div>
            </div>
            <div class="kpi__item">
              <div class="kpi__label">Costo aluminio</div>
              <div class="kpi__value money">${moneyCOP(c.alu.cost)}</div>
              <div class="kpi__hint">Por barras (6 m)</div>
            </div>
            <div class="kpi__item">
              <div class="kpi__label">Costo vidrio</div>
              <div class="kpi__value money">${moneyCOP(glassSummary.cost)}</div>
              <div class="kpi__hint">${escapeHtml(glassSummary.hint)}</div>
            </div>
            <div class="kpi__item">
              <div class="kpi__label">Extras</div>
              <div class="kpi__value money">${moneyCOP(c.extrasCost)}</div>
              <div class="kpi__hint">Transporte + silicona + otros</div>
            </div>
            <div class="kpi__item">
              <div class="kpi__label">Mano de obra / ganancia</div>
              <div class="kpi__value money">${moneyCOP(c.manoObra)}</div>
              <div class="kpi__hint">${draft.manoObra.modo === "porcentaje" ? `${draft.manoObra.porcentaje}%` : "Valor fijo"}</div>
            </div>
          </div>

          <div class="hr"></div>
          <div class="kpi">
            <div class="kpi__item" style="grid-column:1/-1">
              <div class="kpi__label">Precio final de venta</div>
              <div class="kpi__value money" style="font-size:22px">${moneyCOP(c.total)}</div>
              <div class="kpi__hint">Materiales: ${moneyCOP(c.materiales)} · Total: ${moneyCOP(c.total)}</div>
            </div>
          </div>

          <div class="hr"></div>
          <div class="card__title" style="font-size:14px">Visual (medidas)</div>
          <div class="note">Toca/arrastra o haz zoom con gesto en el gráfico.</div>
          <div class="pinch-viewport" id="win-viewport">
            <div class="pinch-content" id="win-content"></div>
          </div>

          <div class="hr"></div>
          <div class="card__title" style="font-size:14px">Perfiles (aluminio)</div>
          <div class="note">Cálculo automático por plantilla + optimización de cortes por barra.</div>
          ${renderAluminumBreakdown(c.alu)}

          <div class="hr"></div>
          <div class="card__title" style="font-size:14px">Cortes (vidrio)</div>
          <div class="note">${escapeHtml(glassSummary.details)}</div>
          ${glassSummary.showPlan ? `<div class="pinch-viewport" id="glass-viewport"><div class="pinch-content canvas-wrap" id="glass-content"></div></div>` : ""}
        </div>
      </aside>
    </div>
  `;

  bindCotizar(c);
}

function escapeHtml(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
function escapeAttr(s) {
  return escapeHtml(s);
}

function extractSheetsRes(glass) {
  if (glass?.mode === "auto") return glass.sheets;
  return glass;
}

function summarizeGlass(glass, sheet) {
  const unit = sheetPricePerM2(sheet);
  const aSheet = sheetAreaM2(sheet);
  const sheetPrice = aSheet * unit;

  if (glass?.mode === "auto") {
    const area = glass.area;
    const sheets = glass.sheets;
    const chosen = glass.chosen === "sheets" ? "Lámina completa" : "m² (área real)";
    const masEconomico = area.cost <= sheets.cost ? `m² (${moneyCOP(area.cost)})` : `Láminas (${moneyCOP(sheets.cost)})`;
    const masRentable = area.cost >= sheets.cost ? `m² (${moneyCOP(area.cost)})` : `Láminas (${moneyCOP(sheets.cost)})`;
    const fill = Math.round((glass.fillRatio || 0) * 100);
    const hint = `Auto: ${chosen} · ${sheets.sheetsUsed} lámina(s) · Aprovechamiento ${fill}%`;
    const details =
      `m²: ${moneyCOP(area.cost)} · Láminas: ${moneyCOP(sheets.cost)} · ` +
      `Más económico: ${masEconomico} · Más rentable: ${masRentable} · ` +
      `Láminas: ${sheets.sheetsUsed} · Usado: ${num(sheets.usedAreaM2, 2)} m² · Desperdicio: ${num(sheets.wasteAreaM2, 2)} m² · ` +
      `Precio: ${moneyCOP(unit)}/m² (lámina: ${moneyCOP(sheetPrice)})`;
    return { cost: glass.cost, hint, details, showPlan: true };
  }

  if (glass?.mode === "sheets") {
    const hint = `Por láminas · ${glass.sheetsUsed} lámina(s)`;
    const details =
      `Láminas: ${glass.sheetsUsed} · Usado: ${num(glass.usedAreaM2, 2)} m² · Desperdicio: ${num(glass.wasteAreaM2, 2)} m² · ` +
      `Precio: ${moneyCOP(unit)}/m² (lámina: ${moneyCOP(sheetPrice)})`;
    return { cost: glass.cost, hint, details, showPlan: true };
  }

  const hint = "Por m² · Área real utilizada";
  const details = `Área piezas: ${num(glass.areaM2, 2)} m² · Precio: ${moneyCOP(unit)}/m² (lámina: ${moneyCOP(sheetPrice)})`;
  return { cost: glass.cost, hint, details, showPlan: false };
}

function renderNamedItems(title, key, items) {
  const rows = (items || [])
    .map(
      (it) => `
      <div class="row" data-${key}="${it.id}">
        <div class="col">
          <div class="field">
            <div class="label">${escapeHtml(title)} - nombre</div>
            <input class="input" data-${key}-f="nombre" value="${escapeAttr(it.nombre)}"/>
          </div>
        </div>
        <div class="col">
          <div class="field">
            <div class="label">${escapeHtml(title)} - valor</div>
            <input class="input" data-${key}-f="valor" type="number" value="${escapeAttr(it.valor)}"/>
          </div>
        </div>
        <div class="col" style="flex:0 0 auto; min-width: 130px">
          <div class="field">
            <div class="label">&nbsp;</div>
            <button class="btn danger" data-${key}-del="${it.id}">Eliminar</button>
          </div>
        </div>
      </div>
    `
    )
    .join("");
  return rows ? `<div class="hr"></div>${rows}` : "";
}

function renderAluminumBreakdown(alu) {
  if (!alu?.results?.length) return `<div class="note">No hay perfiles calculados para esta plantilla.</div>`;
  const sys = alu.system;
  return `
    <div style="overflow:auto">
      <table class="table">
        <thead>
          <tr>
            <th>Perfil</th>
            <th class="right">Barras</th>
            <th class="right">Costo</th>
            <th class="right">Long. piezas</th>
            <th class="right">Desperdicio</th>
          </tr>
        </thead>
        <tbody>
          ${alu.results
            .map((r) => {
              const name = r.profileKey.replaceAll("_", " ");
              const cost = r.bars * r.priceBar;
              const barsDetail = r.layout?.bars
                ?.map((b, i) => `Barra ${i + 1}: ${b.cuts.map((mm) => `${(mm / 10).toFixed(1)}cm`).join(" + ")} (desp: ${(b.wasteMm / 10).toFixed(1)}cm)`)
                .join("\n");
              return `
                <tr>
                  <td>${escapeHtml(sys?.nombre || "")}<div class="note">${escapeHtml(name)}</div></td>
                  <td class="right mono">${r.bars}</td>
                  <td class="right money">${moneyCOP(cost)}</td>
                  <td class="right mono">${num(r.totalLengthM, 2)} m</td>
                  <td class="right mono">${num(r.totalWasteM, 2)} m</td>
                </tr>
                <tr>
                  <td colspan="5" style="padding-top:0">
                    <details>
                      <summary class="note">Ver distribución de cortes por barra</summary>
                      <pre style="margin:10px 0 0; white-space:pre-wrap; color:rgba(238,242,255,.82); font-family:var(--mono); font-size:12px">${escapeHtml(barsDetail || "—")}</pre>
                    </details>
                  </td>
                </tr>
              `;
            })
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

function bindCotizar(computed) {
  const on = (id, fn) => document.querySelector(id)?.addEventListener("input", fn);
  const onC = (id, fn) => document.querySelector(id)?.addEventListener("change", fn);

  document.querySelector("#btn-reset").addEventListener("click", () => {
    draft = makeEmptyDraft();
    saveDraft(draft);
    render();
  });

  document.querySelector("#btn-save").addEventListener("click", () => {
    upsertQuoteFromDraft(computed);
    alert("Cotización guardada.");
  });

  on("#cli-nombre", (e) => {
    draft.cliente.nombre = e.target.value;
    saveDraft(draft);
  });
  on("#cli-tel", (e) => {
    draft.cliente.telefono = e.target.value;
    saveDraft(draft);
  });
  on("#cli-mail", (e) => {
    draft.cliente.correo = e.target.value;
    saveDraft(draft);
  });
  on("#cli-dir", (e) => {
    draft.cliente.direccion = e.target.value;
    saveDraft(draft);
  });
  on("#fecha", (e) => {
    draft.fechaISO = e.target.value;
    saveDraft(draft);
  });
  onC("#tipo", (e) => {
    draft.trabajo.tipo = e.target.value;
    saveDraft(draft);
  });
  onC("#sistema", (e) => {
    draft.trabajo.sistemaId = e.target.value;
    saveDraft(draft);
    render();
  });
  onC("#plantilla", (e) => {
    draft.trabajo.plantillaId = e.target.value;
    saveDraft(draft);
    render();
  });
  on("#ancho", (e) => {
    draft.trabajo.ancho = Number(e.target.value || 0);
    draft.vidrio.piezas[0].ancho = draft.trabajo.ancho;
    saveDraft(draft);
    render();
  });
  on("#alto", (e) => {
    draft.trabajo.alto = Number(e.target.value || 0);
    draft.vidrio.piezas[0].alto = draft.trabajo.alto;
    saveDraft(draft);
    render();
  });
  onC("#unidad", (e) => {
    draft.trabajo.unidad = e.target.value;
    draft.vidrio.piezas[0].unidad = e.target.value;
    saveDraft(draft);
    render();
  });
  onC("#sheet", (e) => {
    draft.vidrio.sheetId = e.target.value;
    saveDraft(draft);
    render();
  });
  onC("#glass-mode", (e) => {
    draft.vidrio.modo = e.target.value;
    saveDraft(draft);
    render();
  });
  onC("#rotate", (e) => {
    draft.vidrio.allowRotate = e.target.checked;
    saveDraft(draft);
    render();
  });

  document.querySelector("#add-piece").addEventListener("click", () => {
    draft.vidrio.piezas.push({ id: uid(), nombre: `Paño ${draft.vidrio.piezas.length + 1}`, unidad: draft.trabajo.unidad, ancho: draft.trabajo.ancho, alto: draft.trabajo.alto, cantidad: 1 });
    saveDraft(draft);
    render();
  });

  document.querySelectorAll("tr[data-piece]").forEach((tr) => {
    const pieceId = tr.getAttribute("data-piece");
    tr.querySelectorAll("[data-f]").forEach((inp) => {
      inp.addEventListener(inp.tagName === "SELECT" ? "change" : "input", (e) => {
        const field = e.target.getAttribute("data-f");
        const p = draft.vidrio.piezas.find((x) => x.id === pieceId);
        if (!p) return;
        if (field === "ancho" || field === "alto" || field === "cantidad") p[field] = Number(e.target.value || 0);
        else p[field] = e.target.value;
        saveDraft(draft);
        render();
      });
    });
    tr.querySelectorAll("[data-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        draft.vidrio.piezas = draft.vidrio.piezas.filter((x) => x.id !== pieceId);
        saveDraft(draft);
        render();
      });
    });
  });

  on("#transporte", (e) => {
    draft.extras.transporte = Number(e.target.value || 0);
    saveDraft(draft);
    render();
  });
  on("#silicona", (e) => {
    draft.extras.siliconaUnidades = Number(e.target.value || 0);
    saveDraft(draft);
    render();
  });

  document.querySelector("#add-acc").addEventListener("click", () => {
    draft.extras.accesorios.push({ id: uid(), nombre: "Accesorio", valor: 0 });
    saveDraft(draft);
    render();
  });
  document.querySelector("#add-oth").addEventListener("click", () => {
    draft.extras.otros.push({ id: uid(), nombre: "Material", valor: 0 });
    saveDraft(draft);
    render();
  });

  bindNamedItems("acc", draft.extras.accesorios);
  bindNamedItems("oth", draft.extras.otros);

  onC("#mo-modo", (e) => {
    draft.manoObra.modo = e.target.value;
    saveDraft(draft);
    render();
  });
  on("#mo-pct", (e) => {
    draft.manoObra.porcentaje = Number(e.target.value || 0);
    saveDraft(draft);
    render();
  });
  on("#mo-fijo", (e) => {
    draft.manoObra.valorFijo = Number(e.target.value || 0);
    saveDraft(draft);
    render();
  });
  on("#notas", (e) => {
    draft.notas = e.target.value;
    saveDraft(draft);
  });

  document.querySelector("#btn-pdf").addEventListener("click", async () => {
    const blob = buildQuotePdf({ draft, computed });
    downloadBlob(blob, `cotizacion-${draft.fechaISO}-${safeFile(draft.cliente.nombre || "cliente")}.pdf`);
  });

  document.querySelector("#btn-share").addEventListener("click", async () => {
    const blob = buildQuotePdf({ draft, computed });
    const file = new File([blob], `cotizacion-${draft.fechaISO}.pdf`, { type: "application/pdf" });
    const text = `Cotización ${draft.trabajo.tipo}: ${moneyCOP(computed.total)} · ${draft.fechaISO}`;
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ title: "Cotización", text, files: [file] }).catch(() => {});
      return;
    }
    await navigator.share?.({ title: "Cotización", text }).catch(() => {});
    downloadBlob(blob, `cotizacion-${draft.fechaISO}.pdf`);
  });

  drawWindowPreview(computed.wMm, computed.hMm);
  const gs = summarizeGlass(computed.glass, computed.sheet);
  if (gs.showPlan) drawGlassSheets(extractSheetsRes(computed.glass), computed.sheet);
}

function bindNamedItems(key, arr) {
  document.querySelectorAll(`[data-${key}]`).forEach((row) => {
    const id = row.getAttribute(`data-${key}`);
    row.querySelectorAll(`[data-${key}-f]`).forEach((inp) => {
      inp.addEventListener("input", (e) => {
        const field = e.target.getAttribute(`data-${key}-f`);
        const it = arr.find((x) => x.id === id);
        if (!it) return;
        if (field === "valor") it.valor = Number(e.target.value || 0);
        else it.nombre = e.target.value;
        saveDraft(draft);
        render();
      });
    });
    row.querySelectorAll(`[data-${key}-del]`).forEach((btn) => {
      btn.addEventListener("click", () => {
        if (key === "acc") draft.extras.accesorios = draft.extras.accesorios.filter((x) => x.id !== id);
        if (key === "oth") draft.extras.otros = draft.extras.otros.filter((x) => x.id !== id);
        saveDraft(draft);
        render();
      });
    });
  });
}

function drawWindowPreview(wMm, hMm) {
  const viewport = document.querySelector("#win-viewport");
  const content = document.querySelector("#win-content");
  if (!viewport || !content) return;

  const w = Math.max(200, Math.round(wMm / 2)); // escala aproximada
  const h = Math.max(200, Math.round(hMm / 2));
  const pad = 40;
  const svgW = w + pad * 2;
  const svgH = h + pad * 2;

  content.innerHTML = `
    <svg width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}">
      <rect x="0" y="0" width="${svgW}" height="${svgH}" rx="16" fill="rgba(255,255,255,.02)"/>
      <rect x="${pad}" y="${pad}" width="${w}" height="${h}" rx="10" fill="rgba(96,165,250,.10)" stroke="rgba(96,165,250,.75)" stroke-width="3"/>
      <text x="${pad + w / 2}" y="${pad - 12}" text-anchor="middle" fill="rgba(238,242,255,.75)" font-family="ui-monospace" font-size="12">${(wMm / 10).toFixed(1)} cm</text>
      <text x="${pad - 10}" y="${pad + h / 2}" text-anchor="middle" fill="rgba(238,242,255,.75)" font-family="ui-monospace" font-size="12" transform="rotate(-90 ${pad - 10} ${pad + h / 2})">${(hMm / 10).toFixed(1)} cm</text>
    </svg>
  `;
  activeZoomers.push(attachPinchZoom({ viewportEl: viewport, contentEl: content, minScale: 0.5, maxScale: 5 }));
}

function drawGlassSheets(glassComputed, sheet) {
  const viewport = document.querySelector("#glass-viewport");
  const content = document.querySelector("#glass-content");
  if (!viewport || !content) return;
  const sheets = glassComputed?.pack?.sheets || [];
  const W = Math.round(sheet.anchoCm * 10);
  const H = Math.round(sheet.altoCm * 10);
  const scale = 0.35; // mm -> px

  content.innerHTML = sheets
    .map((sh, idx) => {
      const canvasId = `sheet-canvas-${idx}`;
      return `
        <div style="padding:10px">
          <div class="split">
            <div class="pill">Lámina ${idx + 1}</div>
            <div class="pill">Usado: ${(sh.usedArea / 1e6).toFixed(2)} m²</div>
          </div>
          <canvas id="${canvasId}" width="${Math.round(W * scale)}" height="${Math.round(H * scale)}" style="display:block; border:1px solid var(--line); border-radius:12px; margin-top:10px; background:rgba(255,255,255,.02)"></canvas>
        </div>
      `;
    })
    .join("");

  sheets.forEach((sh, idx) => {
    const canvas = document.getElementById(`sheet-canvas-${idx}`);
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const dpr = window.devicePixelRatio || 1;
    const quality = 2; // mejora nitidez al hacer zoom dentro del visor
    const cssW = canvas.width;
    const cssH = canvas.height;
    canvas.width = Math.round(cssW * dpr * quality);
    canvas.height = Math.round(cssH * dpr * quality);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    ctx.scale(dpr * quality, dpr * quality);

    ctx.clearRect(0, 0, cssW, cssH);
    ctx.fillStyle = "rgba(96,165,250,.08)";
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.strokeStyle = "rgba(238,242,255,.18)";
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, cssW - 1, cssH - 1);

    for (const r of sh.placed) {
      const x = r.x * scale;
      const y = r.y * scale;
      const w = r.w * scale;
      const h = r.h * scale;
      ctx.fillStyle = "rgba(52,211,153,.18)";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = "rgba(52,211,153,.65)";
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      ctx.fillStyle = "rgba(238,242,255,.92)";
      ctx.font = "12px ui-monospace";
      const label = `${r.label}`;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.fillText(label, x + 6, y + 16);
      ctx.restore();
    }
  });

  activeZoomers.push(attachPinchZoom({ viewportEl: viewport, contentEl: content, minScale: 0.5, maxScale: 5 }));
}

function upsertQuoteFromDraft(computed) {
  const q = structuredClone(draft);
  q.resumen = {
    areaM2: computed.areaM2,
    sistema: config.aluminum.systems[q.trabajo.sistemaId]?.nombre || q.trabajo.sistemaId,
    vidrio: config.glass.sheets.find((s) => s.id === q.vidrio.sheetId)?.nombre || q.vidrio.sheetId,
    costos: {
      aluminio: computed.alu.cost,
      vidrio: computed.glass.cost,
      extras: computed.extrasCost,
      materiales: computed.materiales,
      manoObra: computed.manoObra,
      total: computed.total
    }
  };

  const idx = quotes.findIndex((x) => x.id === q.id);
  if (idx >= 0) quotes[idx] = q;
  else quotes.unshift(q);
  saveQuotes(quotes);
  saveDraft(draft);
}

function buildQuotePdf({ draft, computed }) {
  const lines = [];
  const emp = config.empresa || {};
  lines.push(`Empresa: ${emp.nombre || "—"}`);
  if (emp.telefono) lines.push(`Tel: ${emp.telefono}`);
  if (emp.direccion) lines.push(`Dir: ${emp.direccion}`);
  if (emp.nit) lines.push(`NIT: ${emp.nit}`);
  lines.push("");
  lines.push(`Fecha: ${draft.fechaISO}`);
  lines.push(`Cliente: ${draft.cliente.nombre || "—"}  Tel: ${draft.cliente.telefono || "—"}`);
  if (draft.cliente.correo) lines.push(`Correo: ${draft.cliente.correo}`);
  if (draft.cliente.direccion) lines.push(`Dirección: ${draft.cliente.direccion}`);
  lines.push("");
  lines.push(`Trabajo: ${draft.trabajo.tipo}`);
  lines.push(`Medidas: ${num(computed.wMm / 10, 1)}×${num(computed.hMm / 10, 1)} cm  (Área: ${num(computed.areaM2, 3)} m²)`);
  lines.push(`Sistema aluminio: ${config.aluminum.systems[draft.trabajo.sistemaId]?.nombre || draft.trabajo.sistemaId}`);
  lines.push(`Vidrio: ${config.glass.sheets.find((s) => s.id === draft.vidrio.sheetId)?.nombre || draft.vidrio.sheetId}`);
  lines.push("");
  lines.push(`Costo aluminio: ${moneyCOP(computed.alu.cost)}`);
  const gs = summarizeGlass(computed.glass, computed.sheet);
  lines.push(`Costo vidrio: ${moneyCOP(gs.cost)} (${gs.hint})`);
  if (computed.glass?.mode === "auto") {
    lines.push(` - Opción m²: ${moneyCOP(computed.glass.area.cost)}`);
    lines.push(` - Opción láminas: ${moneyCOP(computed.glass.sheets.cost)} (${computed.glass.sheets.sheetsUsed} lámina(s))`);
    lines.push(` - Desperdicio estimado: ${num(computed.glass.sheets.wasteAreaM2, 2)} m²`);
  } else if (computed.glass?.mode === "sheets") {
    lines.push(` - Láminas: ${computed.glass.sheetsUsed} · Desperdicio: ${num(computed.glass.wasteAreaM2, 2)} m²`);
  }
  lines.push(`Costo extras: ${moneyCOP(computed.extrasCost)}`);
  lines.push(`Materiales: ${moneyCOP(computed.materiales)}`);
  lines.push(`Mano de obra/ganancia: ${moneyCOP(computed.manoObra)}`);
  lines.push("----------------------------------------");
  lines.push(`TOTAL: ${moneyCOP(computed.total)}`);
  lines.push(`Precio por m²: ${moneyCOP(computed.pricePerM2)}`);
  if (draft.notas) {
    lines.push("");
    lines.push("Notas:");
    for (const line of String(draft.notas).split(/\r?\n/)) lines.push(line);
  }

  return buildSimplePdf({ title: "Cotización", lines });
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function safeFile(name) {
  return String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function renderVidrio() {
  const c = computeDraft();
  const glassSummary = summarizeGlass(c.glass, c.sheet);
  viewEl.innerHTML = `
    <section class="card">
      <div class="card__hd">
        <div>
          <div class="card__title">Optimizador de cortes de vidrio</div>
          <div class="card__sub">Distribución por lámina para minimizar desperdicio (pinch-to-zoom habilitado)</div>
        </div>
        <div class="row">
          <a class="btn" href="#/cotizar">Volver a cotizar</a>
        </div>
      </div>
      <div class="card__bd">
        <div class="row">
          <div class="col">
            <div class="field">
              <div class="label">Lámina base</div>
              <select id="sheet2">
                ${config.glass.sheets
                  .map((s) => {
                    const u = sheetPricePerM2(s);
                    const sp = sheetAreaM2(s) * u;
                    return `<option value="${s.id}" ${s.id === draft.vidrio.sheetId ? "selected" : ""}>${escapeHtml(s.nombre)} · ${s.anchoCm}×${s.altoCm} cm · ${moneyCOP(u)}/m² · Lámina: ${moneyCOP(sp)}</option>`;
                  })
                  .join("")}
              </select>
            </div>
          </div>
          <div class="col">
            <div class="field">
              <div class="label">Rotar piezas</div>
              <label class="note"><input id="rotate2" type="checkbox" ${draft.vidrio.allowRotate ? "checked" : ""} /> Permitir rotación</label>
              <div class="note">${escapeHtml(glassSummary.details)}</div>
            </div>
          </div>
        </div>

        <div class="pinch-viewport" id="glass-viewport2">
          <div class="pinch-content canvas-wrap" id="glass-content2"></div>
        </div>
      </div>
    </section>
  `;

  document.querySelector("#sheet2").addEventListener("change", (e) => {
    draft.vidrio.sheetId = e.target.value;
    draft.vidrio.modo = "auto";
    saveDraft(draft);
    render();
  });
  document.querySelector("#rotate2").addEventListener("change", (e) => {
    draft.vidrio.allowRotate = e.target.checked;
    draft.vidrio.modo = "auto";
    saveDraft(draft);
    render();
  });

  draft.vidrio.modo = "auto";
  drawGlassSheetsTo("glass-viewport2", "glass-content2", extractSheetsRes(c.glass), c.sheet);
}

function drawGlassSheetsTo(viewportId, contentId, glassComputed, sheet) {
  const viewport = document.getElementById(viewportId);
  const content = document.getElementById(contentId);
  if (!viewport || !content) return;
  const sheets = glassComputed?.pack?.sheets || [];
  const W = Math.round(sheet.anchoCm * 10);
  const H = Math.round(sheet.altoCm * 10);
  const scale = 0.35;

  content.innerHTML = sheets
    .map((sh, idx) => {
      const canvasId = `${contentId}-canvas-${idx}`;
      return `
        <div style="padding:10px">
          <div class="split">
            <div class="pill">Lámina ${idx + 1}</div>
            <div class="pill">Usado: ${(sh.usedArea / 1e6).toFixed(2)} m²</div>
          </div>
          <canvas id="${canvasId}" width="${Math.round(W * scale)}" height="${Math.round(H * scale)}" style="display:block; border:1px solid var(--line); border-radius:12px; margin-top:10px; background:rgba(255,255,255,.02)"></canvas>
        </div>
      `;
    })
    .join("");

  sheets.forEach((sh, idx) => {
    const canvas = document.getElementById(`${contentId}-canvas-${idx}`);
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const dpr = window.devicePixelRatio || 1;
    const quality = 2;
    const cssW = canvas.width;
    const cssH = canvas.height;
    canvas.width = Math.round(cssW * dpr * quality);
    canvas.height = Math.round(cssH * dpr * quality);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    ctx.scale(dpr * quality, dpr * quality);

    ctx.clearRect(0, 0, cssW, cssH);
    ctx.fillStyle = "rgba(96,165,250,.08)";
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.strokeStyle = "rgba(238,242,255,.18)";
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, cssW - 1, cssH - 1);

    for (const r of sh.placed) {
      const x = r.x * scale;
      const y = r.y * scale;
      const w = r.w * scale;
      const h = r.h * scale;
      ctx.fillStyle = "rgba(52,211,153,.18)";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = "rgba(52,211,153,.65)";
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      ctx.fillStyle = "rgba(238,242,255,.92)";
      ctx.font = "12px ui-monospace";
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.fillText(`${r.label}`, x + 6, y + 16);
      ctx.restore();
    }
  });

  activeZoomers.push(attachPinchZoom({ viewportEl: viewport, contentEl: content, minScale: 0.5, maxScale: 5 }));
}

function renderCotizaciones() {
  viewEl.innerHTML = `
    <section class="card">
      <div class="card__hd">
        <div>
          <div class="card__title">Cotizaciones guardadas</div>
          <div class="card__sub">${quotes.length} en este dispositivo</div>
        </div>
        <div class="row">
          <button class="btn danger" id="btn-clear">Borrar todas</button>
        </div>
      </div>
      <div class="card__bd">
        ${quotes.length ? renderQuotesTable() : `<div class="note">Aún no hay cotizaciones guardadas.</div>`}
      </div>
    </section>
  `;

  document.querySelector("#btn-clear")?.addEventListener("click", () => {
    if (!confirm("¿Borrar todas las cotizaciones guardadas?")) return;
    quotes = [];
    saveQuotes(quotes);
    render();
  });

  document.querySelectorAll("[data-open]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-open");
      const q = quotes.find((x) => x.id === id);
      if (!q) return;
      draft = structuredClone(q);
      saveDraft(draft);
      location.hash = "#/cotizar";
    });
  });

  document.querySelectorAll("[data-delq]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-delq");
      if (!confirm("¿Eliminar esta cotización?")) return;
      quotes = quotes.filter((x) => x.id !== id);
      saveQuotes(quotes);
      render();
    });
  });
}

function renderQuotesTable() {
  return `
    <div style="overflow:auto">
      <table class="table">
        <thead>
          <tr>
            <th>Fecha</th>
            <th>Cliente</th>
            <th>Trabajo</th>
            <th class="right">Total</th>
            <th class="right"></th>
          </tr>
        </thead>
        <tbody>
          ${quotes
            .map((q) => {
              const total = q?.resumen?.costos?.total ?? 0;
              return `
                <tr>
                  <td class="mono">${escapeHtml(q.fechaISO || "")}</td>
                  <td>${escapeHtml(q?.cliente?.nombre || "—")}<div class="note">${escapeHtml(q?.cliente?.telefono || "")}</div></td>
                  <td>${escapeHtml(q?.trabajo?.tipo || "")}<div class="note">${escapeHtml(q?.resumen?.sistema || "")}</div></td>
                  <td class="right money">${moneyCOP(total)}</td>
                  <td class="right">
                    <button class="btn" data-open="${q.id}">Abrir</button>
                    <button class="btn danger" data-delq="${q.id}">Eliminar</button>
                  </td>
                </tr>
              `;
            })
            .join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderConfig() {
  viewEl.innerHTML = `
    <section class="card">
      <div class="card__hd">
        <div>
          <div class="card__title">Precios y configuración</div>
          <div class="card__sub">Puedes editar perfiles, láminas y valores base</div>
        </div>
        <div class="row">
          <button class="btn danger" id="btn-reset-config">Restaurar</button>
          <button class="btn primary" id="btn-save-config">Guardar</button>
        </div>
      </div>
      <div class="card__bd">
        <div class="card__title" style="font-size:14px">Empresa (para el PDF)</div>
        <div class="row">
          <div class="col"><div class="field"><div class="label">Nombre</div><input class="input" id="emp-nombre" value="${escapeAttr(config.empresa.nombre || "")}"/></div></div>
          <div class="col"><div class="field"><div class="label">Teléfono</div><input class="input" id="emp-tel" value="${escapeAttr(config.empresa.telefono || "")}"/></div></div>
          <div class="col"><div class="field"><div class="label">NIT</div><input class="input" id="emp-nit" value="${escapeAttr(config.empresa.nit || "")}"/></div></div>
        </div>
        <div class="field"><div class="label">Dirección</div><input class="input" id="emp-dir" value="${escapeAttr(config.empresa.direccion || "")}"/></div>

        <div class="hr"></div>
        <div class="card__title" style="font-size:14px">Aluminio (precio por barra de 6 m)</div>
        ${Object.values(config.aluminum.systems)
          .map(
            (sys) => `
              <div class="hr"></div>
              <div class="split">
                <div>
                  <div class="pill">${escapeHtml(sys.nombre)}</div>
                  <div class="note">Edita los valores por perfil (COP por barra de 6 m)</div>
                </div>
              </div>
              <div style="overflow:auto">
                <table class="table">
                  <thead><tr><th>Perfil</th><th class="right">Precio</th></tr></thead>
                  <tbody>
                    ${Object.entries(sys.perfiles)
                      .map(
                        ([k, v]) => `
                          <tr>
                            <td class="mono">${escapeHtml(k)}</td>
                            <td class="right"><input class="input" data-al="${sys.id}:${k}" type="number" value="${escapeAttr(v)}"/></td>
                          </tr>
                        `
                      )
                      .join("")}
                  </tbody>
                </table>
              </div>
            `
          )
          .join("")}

        <div class="hr"></div>
        <div class="card__title" style="font-size:14px">Vidrio / espejo (láminas base)</div>
        <div style="overflow:auto">
          <table class="table">
            <thead>
              <tr>
                <th>Nombre</th>
                <th class="right">Ancho (cm)</th>
                <th class="right">Alto (cm)</th>
                <th class="right">Precio / m²</th>
                <th class="right">Lámina (calc.)</th>
              </tr>
            </thead>
            <tbody>
              ${config.glass.sheets
                .map(
                  (s) => `
                    <tr>
                      <td><input class="input" data-g="${s.id}:nombre" value="${escapeAttr(s.nombre)}"/></td>
                      <td class="right"><input class="input" data-g="${s.id}:anchoCm" type="number" value="${escapeAttr(s.anchoCm)}"/></td>
                      <td class="right"><input class="input" data-g="${s.id}:altoCm" type="number" value="${escapeAttr(s.altoCm)}"/></td>
                      <td class="right"><input class="input" data-g="${s.id}:precioM2" type="number" value="${escapeAttr(sheetPricePerM2(s))}"/></td>
                      <td class="right money">${moneyCOP(sheetAreaM2(s) * sheetPricePerM2(s))}</td>
                    </tr>
                  `
                )
                .join("")}
            </tbody>
          </table>
        </div>

        <div class="hr"></div>
        <div class="card__title" style="font-size:14px">Extras (valores base)</div>
        <div class="row">
          <div class="col"><div class="field"><div class="label">Transporte</div><input class="input" id="ex-trans" type="number" value="${escapeAttr(config.extras.transporte.valor)}"/></div></div>
          <div class="col"><div class="field"><div class="label">Silicona (por unidad)</div><input class="input" id="ex-sili" type="number" value="${escapeAttr(config.extras.silicona.valor)}"/></div></div>
        </div>

        <div class="hr"></div>
        <div class="card__title" style="font-size:14px">Mano de obra (por defecto)</div>
        <div class="row">
          <div class="col">
            <div class="field">
              <div class="label">Modo</div>
              <select id="cfg-mo-modo">
                <option value="porcentaje" ${config.manoObra.modo === "porcentaje" ? "selected" : ""}>Porcentaje</option>
                <option value="fijo" ${config.manoObra.modo === "fijo" ? "selected" : ""}>Valor fijo</option>
              </select>
            </div>
          </div>
          <div class="col"><div class="field"><div class="label">Porcentaje</div><input class="input" id="cfg-mo-pct" type="number" value="${escapeAttr(config.manoObra.porcentaje)}"/></div></div>
          <div class="col"><div class="field"><div class="label">Valor fijo</div><input class="input" id="cfg-mo-fijo" type="number" value="${escapeAttr(config.manoObra.valorFijo)}"/></div></div>
        </div>

        <div class="hr"></div>
        <div class="card__title" style="font-size:14px">Exportar / importar</div>
        <div class="row">
          <button class="btn" id="btn-export">Exportar JSON</button>
          <label class="btn">
            Importar JSON
            <input id="file-import" type="file" accept="application/json" hidden />
          </label>
        </div>
        <div class="note">Sugerencia: exporta tus precios antes de actualizar o cambiar de celular.</div>
      </div>
    </section>
  `;

  document.querySelector("#btn-save-config").addEventListener("click", () => {
    saveConfig(config);
    // sincronizar defaults del draft
    draft.manoObra = structuredClone(config.manoObra);
    saveDraft(draft);
    alert("Configuración guardada.");
  });

  document.querySelector("#btn-reset-config").addEventListener("click", () => {
    if (!confirm("¿Restaurar configuración por defecto?")) return;
    localStorage.removeItem("cotizador.config.v1");
    config = loadConfig();
    render();
  });

  document.querySelector("#emp-nombre").addEventListener("input", (e) => (config.empresa.nombre = e.target.value));
  document.querySelector("#emp-tel").addEventListener("input", (e) => (config.empresa.telefono = e.target.value));
  document.querySelector("#emp-dir").addEventListener("input", (e) => (config.empresa.direccion = e.target.value));
  document.querySelector("#emp-nit").addEventListener("input", (e) => (config.empresa.nit = e.target.value));

  document.querySelectorAll("[data-al]").forEach((inp) => {
    inp.addEventListener("input", (e) => {
      const [sysId, profileKey] = e.target.getAttribute("data-al").split(":");
      config.aluminum.systems[sysId].perfiles[profileKey] = Number(e.target.value || 0);
    });
  });

  document.querySelectorAll("[data-g]").forEach((inp) => {
    inp.addEventListener("input", (e) => {
      const [id, field] = e.target.getAttribute("data-g").split(":");
      const sheet = config.glass.sheets.find((s) => s.id === id);
      if (!sheet) return;
      if (field === "nombre") sheet.nombre = e.target.value;
      else sheet[field] = Number(e.target.value || 0);
    });
  });

  document.querySelector("#ex-trans").addEventListener("input", (e) => (config.extras.transporte.valor = Number(e.target.value || 0)));
  document.querySelector("#ex-sili").addEventListener("input", (e) => (config.extras.silicona.valor = Number(e.target.value || 0)));

  document.querySelector("#cfg-mo-modo").addEventListener("change", (e) => (config.manoObra.modo = e.target.value));
  document.querySelector("#cfg-mo-pct").addEventListener("input", (e) => (config.manoObra.porcentaje = Number(e.target.value || 0)));
  document.querySelector("#cfg-mo-fijo").addEventListener("input", (e) => (config.manoObra.valorFijo = Number(e.target.value || 0)));

  document.querySelector("#btn-export").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: "application/json" });
    downloadBlob(blob, `precios-cotizador-${todayISO()}.json`);
  });

  document.querySelector("#file-import").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || parsed.version !== 1) throw new Error("Versión inválida");
      config = parsed;
      saveConfig(config);
      alert("Configuración importada.");
      render();
    } catch {
      alert("No se pudo importar el JSON. Verifica el archivo.");
    }
  });
}
