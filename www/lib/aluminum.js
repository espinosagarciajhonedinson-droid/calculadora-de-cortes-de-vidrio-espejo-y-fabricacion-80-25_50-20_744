import { optimizeCuts1D } from "./cutting1d.js";
import { mmToM } from "./units.js";

const ROLE_ALIASES = {
  sillar: ["sillar"],
  cabezal: ["cabezal"],
  jamba: ["jamba"],
  traslape: ["traslape", "traslape_curvo"],
  enganche: ["enganche", "enganche_curvo"],
  horizontal_superior: ["horizontal_superior", "horizontal_superior_L90"],
  horizontal_inferior: ["horizontal_inferior", "horizontal_inferior_L90"],
  horizontal: ["horizontal"]
};

export const TEMPLATES = [
  {
    id: "marco_fijo",
    nombre: "Marco fijo (1 paño)",
    describe: "Sillar + cabezal + 2 jambas",
    roles: ({ widthMm, heightMm }) => [
      { role: "sillar", piezas: [widthMm] },
      { role: "cabezal", piezas: [widthMm] },
      { role: "jamba", piezas: [heightMm, heightMm] }
    ]
  },
  {
    id: "corrediza_2h",
    nombre: "Ventana corrediza (2 hojas)",
    describe: "Marco + 2 hojas (enganche/traslape) + horizontales",
    roles: ({ widthMm, heightMm }) => {
      const hojaAncho = Math.round(widthMm / 2);
      return [
        { role: "sillar", piezas: [widthMm] },
        { role: "cabezal", piezas: [widthMm] },
        { role: "jamba", piezas: [heightMm, heightMm] },
        { role: "enganche", piezas: [heightMm, heightMm] },
        { role: "traslape", piezas: [heightMm, heightMm] },
        { role: "horizontal_superior", piezas: [hojaAncho, hojaAncho] },
        { role: "horizontal_inferior", piezas: [hojaAncho, hojaAncho] }
      ];
    }
  },
  {
    id: "puerta_1h",
    nombre: "Puerta (1 hoja)",
    describe: "Marco + 1 hoja (2 jambas + 2 horizontales)",
    roles: ({ widthMm, heightMm }) => [
      { role: "sillar", piezas: [widthMm] },
      { role: "cabezal", piezas: [widthMm] },
      { role: "jamba", piezas: [heightMm, heightMm] },
      { role: "horizontal_superior", piezas: [widthMm] },
      { role: "horizontal_inferior", piezas: [widthMm] }
    ]
  }
];

export function resolveProfileKey(system, role) {
  const perfiles = system?.perfiles || {};
  const aliases = ROLE_ALIASES[role] || [role];
  for (const key of aliases) {
    if (Object.prototype.hasOwnProperty.call(perfiles, key)) return key;
  }
  return null;
}

export function buildAluminumRequest({ config, systemId, templateId, widthMm, heightMm, customItems }) {
  const system = config.aluminum.systems[systemId];
  const barLengthMm = Math.round((config.aluminum.barLengthM || 6) * 1000);
  const kerfMm = config.aluminum.kerfMm ?? 3;

  /** @type {{profileKey:string, role:string, priceBar:number, piecesMm:number[]}[]} */
  const groups = [];

  if (Array.isArray(customItems) && customItems.length) {
    for (const item of customItems) {
      const profileKey = String(item.profileKey || "");
      if (!profileKey || !(profileKey in (system?.perfiles || {}))) continue;
      const piecesMm = (item.piecesMm || []).map((x) => Math.floor(x)).filter((x) => x > 0);
      if (!piecesMm.length) continue;
      groups.push({
        profileKey,
        role: profileKey,
        priceBar: system.perfiles[profileKey],
        piecesMm
      });
    }
  } else {
    const tpl = TEMPLATES.find((t) => t.id === templateId) || TEMPLATES[0];
    for (const roleGroup of tpl.roles({ widthMm, heightMm })) {
      const profileKey = resolveProfileKey(system, roleGroup.role);
      if (!profileKey) continue;
      groups.push({
        profileKey,
        role: roleGroup.role,
        priceBar: system.perfiles[profileKey],
        piecesMm: roleGroup.piezas
      });
    }
  }

  /** @type {{profileKey:string, priceBar:number, bars:number, totalLengthM:number, totalWasteM:number, layout:any}[]} */
  const results = [];

  for (const g of groups) {
    const layout = optimizeCuts1D({ piecesMm: g.piecesMm, stockLengthMm: barLengthMm, kerfMm });
    const bars = layout.bars.length;
    const totalLengthM = g.piecesMm.reduce((s, x) => s + mmToM(x), 0);
    const totalWasteM = layout.totalWasteMm / 1000;
    results.push({
      profileKey: g.profileKey,
      role: g.role,
      priceBar: g.priceBar,
      bars,
      totalLengthM,
      totalWasteM,
      layout
    });
  }

  const cost = results.reduce((sum, r) => sum + r.bars * r.priceBar, 0);

  return { system, barLengthMm, kerfMm, groups, results, cost };
}

