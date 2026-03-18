export const DEFAULT_CONFIG_V1 = {
  version: 1,
  currency: "COP",
  aluminum: {
    barLengthM: 6,
    kerfMm: 3,
    systems: {
      "8025_negro": {
        id: "8025_negro",
        nombre: "Sistema 8025 negro",
        perfiles: {
          sillar: 93000,
          cabezal: 84800,
          jamba: 98000,
          traslape_curvo: 90000,
          enganche_curvo: 112000,
          horizontal_superior_L90: 70000,
          horizontal_inferior_L90: 97000
        }
      },
      "744_blanco": {
        id: "744_blanco",
        nombre: "Sistema 744 blanco",
        perfiles: {
          sillar: 64000,
          cabezal: 58000,
          jamba: 62000,
          enganche: 65000,
          traslape: 65000,
          horizontal_superior: 44000,
          horizontal_inferior: 69000
        }
      },
      "5020_natural": {
        id: "5020_natural",
        nombre: "Sistema 5020 natural",
        perfiles: {
          enganche: 47400,
          cabezal: 52000,
          sillar: 59000,
          jamba: 54600,
          traslape: 34800,
          horizontal: 54000
        }
      }
    }
  },
  glass: {
    kerfMm: 3,
    sheets: [
      {
        id: "vidrio_claro_5mm_330x220",
        nombre: "Vidrio claro 5 mm",
        anchoCm: 330,
        altoCm: 220,
        precioM2: 40000
      },
      {
        id: "vidrio_claro_4mm_330x220",
        nombre: "Vidrio claro 4 mm",
        anchoCm: 330,
        altoCm: 220,
        precioM2: 30000
      },
      {
        id: "vidrio_claro_3mm_183x244",
        nombre: "Vidrio claro 3 mm",
        anchoCm: 183,
        altoCm: 244,
        precioM2: 26000
      },
      {
        id: "vidrio_bronce_4mm_330x214",
        nombre: "Vidrio bronce 4 mm",
        anchoCm: 330,
        altoCm: 214,
        precioM2: 38000
      },
      {
        id: "espejo_4mm_330x214",
        nombre: "Espejo 4 mm",
        anchoCm: 330,
        altoCm: 214,
        precioM2: 75000
      },
      {
        id: "espejo_3mm_183x244",
        nombre: "Espejo 3 mm",
        anchoCm: 183,
        altoCm: 244,
        precioM2: 40000
      }
    ]
  },
  extras: {
    transporte: { nombre: "Transporte", tipo: "fijo", valor: 40000 },
    silicona: { nombre: "Silicona", tipo: "unidad", valor: 25000, unidades: 1 }
  },
  manoObra: {
    modo: "porcentaje",
    porcentaje: 30,
    valorFijo: 0
  },
  empresa: {
    nombre: "Vidriería",
    telefono: "",
    direccion: "",
    nit: ""
  }
};

export function cloneDefaultConfig() {
  return structuredClone(DEFAULT_CONFIG_V1);
}
