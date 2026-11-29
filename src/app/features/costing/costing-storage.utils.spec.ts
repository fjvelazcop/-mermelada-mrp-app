import {describe, expect, it} from 'vitest';
import {parseCostingSnapshot, type CostingSnapshot} from './costing-storage.utils';

const snapshot: CostingSnapshot = {
  productionKilosBase: 1320,
  workDaysPerMonth: 24,
  customMarginPercent: 35,
  packaging20k: [{id: 'pkg-1', presentation: 'Potes 20kg', unitCost: 5.28}],
  packagingCaja20k: [],
  packagingGalon: [],
  packagingBalde15k: [],
  samples: [],
  rawMaterials: [],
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
