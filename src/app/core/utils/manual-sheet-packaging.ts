/**
 * Empaque de la planilla manual de marmitas.
 *
 * Mapea cada presentación a los materiales (envase, tapa, etiqueta) que deben
 * consumirse y costearse. Tanto el cliente como el servidor deben usar esta
 * utilidad compartida para evitar duplicidad y asegurar consistencia.
 *
 * Nota: `rm-13`, `rm-15`, `rm-17`, `rm-18`, `rm-22` y `rm-23` ya incluyen su
 * tapa/cierre/bolsa interna en el nombre del insumo; no se duplica tapa.
 */
export interface PackagingMaterialSpec {
  /** Tipo de material: envase, tapa o etiqueta */
  kind: 'envase' | 'tapa' | 'etiqueta';
  /** IDs posibles para buscar el material en el catálogo */
  ids: string[];
  /** Códigos posibles para buscar el material en el catálogo */
  codes: string[];
  /** Patrón regex sobre el nombre del material */
  pattern: RegExp;
}

/** Presentación → lista de especificaciones de materiales a consumir. */
export const MANUAL_SHEET_PACKAGING_SPECS: Record<
  string,
  PackagingMaterialSpec[]
> = {
  // pequeña_250g: frasco 250 g + tapa 58 mm + etiqueta 250 g
  pequena_250g: [
    {
      kind: 'envase',
      ids: ['rm-6'],
      codes: ['MP-EMP-01'],
      pattern: /frasco.*250|envase.*250/i,
    },
    {
      kind: 'tapa',
      ids: ['rm-7'],
      codes: ['MP-EMP-02'],
      pattern: /tapa.*58|twist.*58/i,
    },
    {
      kind: 'etiqueta',
      ids: ['rm-10'],
      codes: ['MP-EMP-05'],
      pattern: /etiqueta.*250|label.*250/i,
    },
  ],
  // pequeña_300g: frasco 300 g con tapa + etiqueta 300 g (nueva)
  pequena_300g: [
    {
      kind: 'envase',
      ids: ['rm-22'],
      codes: ['MP-EMP-15'],
      pattern: /frasco.*300|envase.*300/i,
    },
    {
      kind: 'etiqueta',
      ids: ['rm-24'],
      codes: ['MP-EMP-17'],
      pattern: /etiqueta.*300|label.*300/i,
    },
  ],
  // grande_1000g: frasco 1000 g + tapa 82 mm + etiqueta 1000 g
  grande_1000g: [
    {
      kind: 'envase',
      ids: ['rm-8'],
      codes: ['MP-EMP-03'],
      pattern: /frasco.*1000|frasco.*1\s*kg|envase.*1000/i,
    },
    {
      kind: 'tapa',
      ids: ['rm-9'],
      codes: ['MP-EMP-04'],
      pattern: /tapa.*82|twist.*82/i,
    },
    {
      kind: 'etiqueta',
      ids: ['rm-11'],
      codes: ['MP-EMP-06'],
      pattern: /etiqueta.*1000|label.*1000/i,
    },
  ],
  // galon_5kg: galón 5 kg con tapa + etiqueta 5 kg
  galon_5kg: [
    {
      kind: 'envase',
      ids: ['rm-13'],
      codes: ['MP-EMP-08'],
      pattern: /gal[oó]n.*5/i,
    },
    {
      kind: 'etiqueta',
      ids: ['rm-14'],
      codes: ['MP-EMP-09'],
      pattern: /etiqueta.*5kg|label.*5kg/i,
    },
  ],
  // balde_15kg: balde 15 kg con tapa + etiqueta 15 kg
  balde_15kg: [
    {
      kind: 'envase',
      ids: ['rm-15'],
      codes: ['MP-EMP-10'],
      pattern: /balde.*15/i,
    },
    {
      kind: 'etiqueta',
      ids: ['rm-16'],
      codes: ['MP-EMP-11'],
      pattern: /etiqueta.*15kg|label.*15kg/i,
    },
  ],
  // pote_20kg: pote 20 kg con aro + etiqueta 20 kg
  pote_20kg: [
    {
      kind: 'envase',
      ids: ['rm-17'],
      codes: ['MP-EMP-12'],
      pattern: /pote.*20kg|pote robusto/i,
    },
    {
      kind: 'etiqueta',
      ids: ['rm-19'],
      codes: ['MP-EMP-14'],
      pattern: /etiqueta.*20k|label.*20k|etiqueta.*20 kg|label.*20 kg/i,
    },
  ],
  // caja_20kg: caja 20 kg con bolsa liner + etiqueta 20 kg (compartida con pote)
  caja_20kg: [
    {
      kind: 'envase',
      ids: ['rm-18'],
      codes: ['MP-EMP-13'],
      pattern: /caja.*20kg|caja master|caja reforzado/i,
    },
    {
      kind: 'etiqueta',
      ids: ['rm-19'],
      codes: ['MP-EMP-14'],
      pattern: /etiqueta.*20k|label.*20k|etiqueta.*20 kg|label.*20 kg/i,
    },
  ],
  // caja_6kg: caja 6 kg con bolsa + etiqueta 6 kg (nueva)
  caja_6kg: [
    {
      kind: 'envase',
      ids: ['rm-23'],
      codes: ['MP-EMP-16'],
      pattern: /caja.*6\s*kg/i,
    },
    {
      kind: 'etiqueta',
      ids: ['rm-25'],
      codes: ['MP-EMP-18'],
      pattern: /etiqueta.*6kg|label.*6kg|etiqueta.*6 kg|label.*6 kg/i,
    },
  ],
  // otra: sin empaque conocido. No consume ni costea empaque automático.
  otra: [],
};

/**
 * Obtiene las especificaciones de empaque para una presentación dada.
 * Devuelve `[]` para presentaciones no reconocidas (incluida `otra`).
 */
export function getPackagingSpecs(
  presentation: string
): PackagingMaterialSpec[] {
  const specs = MANUAL_SHEET_PACKAGING_SPECS[presentation];
  return specs ?? [];
}

/**
 * Resuelve los materiales de empaque para una presentación dados los materiales
 * crudos del catálogo. Devuelve un mapa: kind → material encontrado (o undefined).
 */
export function resolvePackagingMaterials(
  materials: {
    id: string;
    code: string;
    name: string;
    costPerUnit: number;
  }[],
  presentation: string
): Record<'envase' | 'tapa' | 'etiqueta', {
    id: string;
    code: string;
    name: string;
    costPerUnit: number;
  } | undefined> {
  const specs = getPackagingSpecs(presentation);
  const result: Record<'envase' | 'tapa' | 'etiqueta', {
    id: string;
    code: string;
    name: string;
    costPerUnit: number;
  } | undefined> = {
    envase: undefined,
    tapa: undefined,
    etiqueta: undefined,
  };

  for (const spec of specs) {
    const material = findRawMaterial(materials, spec.ids, spec.codes, spec.pattern);
    if (material) {
      result[spec.kind] = material;
    }
  }

  return result;
}

/**
 * Encuentra un material crudo en la lista usando ids, codes o pattern.
 * Retorna el primer material que coincida con cualquiera de los criterios.
 */
function findRawMaterial(
  materials: {
    id: string;
    code: string;
    name: string;
    costPerUnit: number;
  }[],
  ids: string[],
  codes: string[],
  pattern: RegExp
): {
    id: string;
    code: string;
    name: string;
    costPerUnit: number;
  } | undefined {
  // Primero intentar por IDs exactos
  for (const material of materials) {
    if (ids.includes(material.id)) return material;
  }
  // Luego por codes exactos
  for (const material of materials) {
    if (codes.includes(material.code)) return material;
  }
  // Finalmente por pattern sobre el nombre
  for (const material of materials) {
    if (pattern.test(material.name)) return material;
  }
  return undefined;
}

/**
 * Calcula el costo unitario total de empaque para una presentación,
 * sumando los costos de todos los materiales (envase + tapa + etiqueta).
 * Esta versión es pura y no depende de `this`; úsela en código sin contexto de clase.
 */
export function calculatePackagingUnitCostPure(
  materials: {
    id: string;
    code: string;
    name: string;
    costPerUnit: number;
  }[],
  presentation: string
): number {
  const resolved = resolvePackagingMaterials(materials, presentation);
  let total = 0;
  for (const kind of ['envase', 'tapa', 'etiqueta'] as const) {
    const material = resolved[kind];
    if (material && typeof material.costPerUnit === 'number') {
      total += material.costPerUnit;
    }
  }
  return total;
}