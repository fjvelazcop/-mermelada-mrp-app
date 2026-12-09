import {describe, expect, it} from 'vitest';
import type {RawMaterialCostItem} from '../../core/models/erp.models';
import {
  displayUnitCostForMaterial,
  parseCostingSnapshot,
  purchaseCostsFromRawMaterials,
  recalculateRawMaterialCosts,
  updateRawMaterialFieldValue,
  withPersistedPurchaseCosts,
  type CostingSnapshot,
} from './costing-storage.utils';

const guava: RawMaterialCostItem = {
  id: 'rm-1',
  description: 'Guayaba (cesta)',
  costBcv: 14,
  presentation: 29.62,
  presentationUnit: 'cesta (~29.62 kg)',
  unitCost: 0.47265,
  costPerGram: 0.000473,
  cantProduction: 1806.6,
  costPerProduction: 854,
};

const snapshot: CostingSnapshot = {
  productionKilosBase: 1320,
  workDaysPerMonth: 24,
  customMarginPercent: 35,
  packaging20k: [{id: 'pkg-1', presentation: 'Potes 20kg', unitCost: 5.28}],
  packagingCaja20k: [],
  packagingGalon: [],
  packagingBalde15k: [],
  samples: [],
  rawMaterials: [guava],
  purchaseCostByMaterialId: {'rm-1': 14},
  workers: [],
  fixedExpenses: [],
  savedAt: '2026-11-25T18:35:00.000Z',
};

describe('Snapshot local de estructura de costos', () => {
  it('conserva íntegramente un snapshot válido', () => {
    expect(parseCostingSnapshot(JSON.stringify(snapshot))).toEqual(snapshot);
  });

  it('acepta un snapshot sin fecha guardada', () => {
    const sinFecha = {...snapshot, savedAt: null};
    expect(parseCostingSnapshot(JSON.stringify(sinFecha))).toEqual(sinFecha);
  });

  it('migra snapshots antiguos derivando el costo de compra desde los insumos', () => {
    const legacy: Partial<CostingSnapshot> = {...snapshot};
    delete legacy.purchaseCostByMaterialId;

    expect(parseCostingSnapshot(JSON.stringify(legacy))?.purchaseCostByMaterialId).toEqual({
      'rm-1': 14,
    });
  });

  it('separa el galón combinado y alinea la etiqueta 20kg con el maestro', () => {
    const legacy: CostingSnapshot = {
      ...snapshot,
      packaging20k: [
        {id: 'pkg-1', presentation: 'Potes 20kg', unitCost: 5.28},
        {
          id: 'pkg-2',
          presentation: 'Etiquetas',
          quantity: 500,
          totalAmount: 247.5,
          unitCost: 0.62,
        },
      ],
      packagingGalon: [
        {id: 'gal-1', presentation: 'Envase Galón 5kg + Etiqueta', unitCost: 2.61},
      ],
    };

    const restored = parseCostingSnapshot(JSON.stringify(legacy));

    expect(restored?.packagingGalon.map((item) => item.presentation)).toEqual([
      'Envase Galón 5kg',
      'Etiqueta Galón 5kg',
    ]);
    expect(restored?.packagingGalon.reduce((sum, item) => sum + item.unitCost, 0)).toBe(1.63);
    expect(restored?.packaging20k[1].unitCost).toBe(0.28);
    expect(restored?.packaging20k[1].totalAmount).toBe(140);
  });

  it('ignora JSON inválido o vacío', () => {
    expect(parseCostingSnapshot('')).toBeNull();
    expect(parseCostingSnapshot('{no-es-json')).toBeNull();
  });

  it('ignora snapshots con colecciones incompletas', () => {
    const incompleto = {...snapshot, workers: undefined};
    expect(parseCostingSnapshot(JSON.stringify(incompleto))).toBeNull();
  });

  it('ignora snapshots con parámetros numéricos no finitos', () => {
    const invalido = {...snapshot, customMarginPercent: Number.NaN};
    expect(parseCostingSnapshot(JSON.stringify(invalido))).toBeNull();
  });
});

describe('Costo de compra persistido por insumo', () => {
  it('extrae el último costo guardado de cada insumo', () => {
    expect(purchaseCostsFromRawMaterials([guava])).toEqual({'rm-1': 14});
  });

  it('no sobrescribe el costo guardado al cargar otro lote o preset', () => {
    const presetGuava = {...guava, costBcv: 99};
    const restored = withPersistedPurchaseCosts([presetGuava], {'rm-1': 14});

    expect(restored[0].costBcv).toBe(14);
    expect(restored[0].unitCost).toBe(0.47265);
    expect(restored[0].costPerProduction).toBe(854);
  });

  it('recalcula los derivados cuando el usuario edita captura o presentación', () => {
    const updated = recalculateRawMaterialCosts({
      ...guava,
      costBcv: 15,
      cantProduction: 1806.6,
    });

    expect(updated.costBcv).toBe(15);
    expect(updated.presentationUnit).toBe('cesta (~29.62 kg)');
    expect(updated.costPerProduction).toBe(915);
  });
});

describe('Captura de cestas de guayaba', () => {
  it('calcula la presentación con las cestas capturadas y los kilos', () => {
    const withBaskets = updateRawMaterialFieldValue(guava, 'baskets', 61);

    expect(withBaskets.capturedBaskets).toBe(61);
    expect(withBaskets.presentation).toBe(29.62);
    expect(withBaskets.presentationUnit).toBe('cesta (~29.62 kg)');
    expect(withBaskets.costBcv).toBe(14);
  });

  it('recalcula la presentación al cambiar los kilos si hay cestas capturadas', () => {
    const withBaskets = updateRawMaterialFieldValue(guava, 'baskets', 61);
    const withKg = updateRawMaterialFieldValue(withBaskets, 'cantProduction', 1806.6);

    expect(withKg.presentation).toBe(29.62);
    expect(withKg.capturedBaskets).toBe(61);
  });

  it('limpia la captura al editar la presentación manualmente', () => {
    const withBaskets = updateRawMaterialFieldValue(guava, 'baskets', 61);
    const manual = updateRawMaterialFieldValue(withBaskets, 'presentation', 30);

    expect(manual.capturedBaskets).toBeUndefined();
    expect(manual.presentation).toBe(30);
  });

  it('no permite capturar cestas en otros insumos', () => {
    const sugar: RawMaterialCostItem = {...guava, id: 'rm-2'};
    expect(updateRawMaterialFieldValue(sugar, 'baskets', 61)).toEqual(sugar);
  });
});

describe('Costo unitario mostrado', () => {
  it('muestra Costo Compra ÷ Presentación para Guayaba con 5 decimales', () => {
    const withBaskets = updateRawMaterialFieldValue(guava, 'baskets', 61);

    expect(displayUnitCostForMaterial(withBaskets)).toBe(0.47265);
    expect(withBaskets.costPerGram).toBe(0.000473);
    expect(withBaskets.costPerProduction).toBe(854);
  });

  it('usa Costo Compra ÷ Presentación cuando no hay captura', () => {
    expect(displayUnitCostForMaterial(guava)).toBe(0.47265);
  });

  it('conserva el costo unitario normal en los demás insumos', () => {
    const sugar: RawMaterialCostItem = {
      ...guava,
      id: 'rm-2',
      unitCost: 1.16,
      capturedBaskets: undefined,
    };

    expect(displayUnitCostForMaterial(sugar)).toBe(1.16);
  });
});

describe('Costo x Producción de Guayaba', () => {
  it('calcula 61 cestas × $12 = 732 con cestas capturadas', () => {
    const cheap = recalculateRawMaterialCosts({
      ...guava,
      costBcv: 12,
      capturedBaskets: 61,
    });

    expect(cheap.costPerProduction).toBe(732);
    expect(cheap.unitCost).toBe(0.40513);
  });

  it('calcula 732 usando las cestas derivadas cuando no hay captura', () => {
    const cheap = recalculateRawMaterialCosts({...guava, costBcv: 12});

    expect(cheap.costPerProduction).toBe(732);
  });

  it('mantiene 854 cuando el costo de compra es 14', () => {
    expect(recalculateRawMaterialCosts(guava).costPerProduction).toBe(854);
  });

  it('no cambia la fórmula de los demás insumos', () => {
    const sugar = recalculateRawMaterialCosts({
      ...guava,
      id: 'rm-2',
      costBcv: 58,
      presentation: 50,
      cantProduction: 1500,
    });

    expect(sugar.costPerProduction).toBe(1740);
  });
});
