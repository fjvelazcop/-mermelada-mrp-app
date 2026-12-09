import {describe, expect, it} from 'vitest';
import {
  PackagingCostItem,
  ProductionLotStructure,
  RawMaterialCostItem,
} from '../../core/models/erp.models';
import {basketsFromKg} from '../../core/utils/basket-quantity.utils';
import {costingValuesFromLotStructure, type CostingStructureSource} from './costing-lot-structure.utils';

function material(id: string, costBcv: number): RawMaterialCostItem {
  return {
    id,
    description: id,
    costBcv,
    presentation: id === 'rm-1' ? 28.29 : 50,
    presentationUnit: '',
    unitCost: 0,
    costPerGram: 0,
    cantProduction: 1,
    costPerProduction: 0,
  };
}

const packaging: PackagingCostItem[] = [{id: 'pkg-1', presentation: 'Potes 20kg', unitCost: 5.28}];

const structure = {
  id: 'lot-1',
  lotNumber: 'DM26000098',
  productionDate: '2026-11-28',
  status: 'activa',
  createdAt: '2026-11-28T10:00:00.000Z',
  updatedAt: '2026-11-28T10:00:00.000Z',
  marmitas: [
    {
      number: 1,
      basketsBase: 0,
      guavaKg: 900,
      sugarKg: 750,
      starchKg: 75,
      chemicalG: 1500,
      acidG: 1500,
      waterGasOil: 90,
      finishedAt: '',
      obtainedUnits: 45,
      totalKg: 1000,
      reprocess: false,
    },
    {
      number: 2,
      basketsBase: 0,
      guavaKg: 906.6,
      sugarKg: 750,
      starchKg: 75,
      chemicalG: 1500,
      acidG: 1500,
      waterGasOil: 90,
      finishedAt: '',
      obtainedUnits: 40,
      totalKg: 806.6,
      reprocess: false,
    },
  ],
  packaging: {
    presentationKg: 20,
    kgPerBasket: 29.62,
    cunetes: 85,
    cajas: 0,
    rendimiento: 88.6,
    cuneteUnitRate: 0,
    cajaUnitRate: 0,
    cunetePackagingUnitCost: 0,
    cajaPackagingUnitCost: 0,
    presentations: [
      {
        id: 'pt-cunete20',
        label: 'Cuñete 20 kg',
        presentation: 'pote_20kg',
        presentationKg: 20,
        units: 85,
        packagingUnitCost: 5.5,
      },
    ],
  },
} as ProductionLotStructure;

const current: CostingStructureSource = {
  productionKilosBase: 1320,
  rawMaterials: [
    material('rm-1', 99),
    material('rm-2', 58),
    material('rm-3', 38),
    material('rm-4', 105),
    material('rm-5', 59.6),
    material('rm-6', 1),
  ],
  packaging20k: packaging,
  packagingCaja20k: [],
  packagingGalon: [],
  packagingBalde15k: [],
};

describe('costingValuesFromLotStructure', () => {
  it('carga kilos e insumos de la estructura sin alterar el costo de compra guardado', () => {
    const values = costingValuesFromLotStructure(structure, current, {'rm-1': 14});
    const guava = values.rawMaterials.find((item) => item.id === 'rm-1')!;
    const sugar = values.rawMaterials.find((item) => item.id === 'rm-2')!;
    const chemical = values.rawMaterials.find((item) => item.id === 'rm-4')!;

    expect(values.productionKilosBase).toBe(1806.6);
    expect(guava.cantProduction).toBe(1806.6);
    expect(guava.capturedBaskets).toBeUndefined();
    expect(guava.presentation).toBe(29.62);
    expect(guava.costBcv).toBe(14);
    expect(guava.presentationUnit).toBe('cesta (~29.62 kg)');
    expect(basketsFromKg(guava.cantProduction, guava.presentation)).toBe(61);
    expect(sugar.cantProduction).toBe(1500);
    expect(sugar.costBcv).toBe(58);
    expect(chemical.cantProduction).toBe(3);
    expect(values.packaging20k[0].unitCost).toBe(5.5);
  });

  it('deriva la presentación desde las cestas capturadas de la estructura', () => {
    const withBaskets = {
      ...structure,
      marmitas: structure.marmitas.map((row) => ({
        ...row,
        basketsBase: row.number === 1 ? 61 : 0,
      })),
      packaging: {...structure.packaging, kgPerBasket: 0},
    } as ProductionLotStructure;

    const values = costingValuesFromLotStructure(withBaskets, current, {'rm-1': 14});
    const guava = values.rawMaterials.find((item) => item.id === 'rm-1')!;

    expect(guava.capturedBaskets).toBe(61);
    expect(guava.cantProduction).toBe(1806.6);
    expect(guava.presentation).toBe(29.62);
  });

  it('prioriza el kg/cesta guardado sobre la división guayaba ÷ cestas', () => {
    const withSavedWeight = {
      ...structure,
      marmitas: structure.marmitas.map((row, index) => ({
        ...row,
        basketsBase: index === 0 ? 61 : 0,
      })),
      packaging: {...structure.packaging, kgPerBasket: 28.62},
    } as ProductionLotStructure;

    const values = costingValuesFromLotStructure(withSavedWeight, current, {'rm-1': 14});
    const guava = values.rawMaterials.find((item) => item.id === 'rm-1')!;

    expect(guava.capturedBaskets).toBe(61);
    expect(guava.presentation).toBe(28.62);
  });

  it('conserva el peso de cesta actual cuando la estructura no capturó kg/cesta', () => {
    const withoutKgPerBasket = {
      ...structure,
      packaging: {...structure.packaging, kgPerBasket: undefined},
    } as ProductionLotStructure;
    const values = costingValuesFromLotStructure(withoutKgPerBasket, current, {'rm-1': 14});

    expect(values.rawMaterials[0].presentation).toBe(28.29);
  });

  it('reparte el empaque proporcionalmente para conservar envase y etiqueta reales', () => {
    const galon = [
      {id: 'gal-1', presentation: 'Envase Galón 5kg', unitCost: 1.45},
      {id: 'gal-2', presentation: 'Etiqueta Galón 5kg', unitCost: 0.18},
    ];
    const galonStructure = {
      ...structure,
      packaging: {
        ...structure.packaging,
        presentations: [
          {
            id: 'pt-gal',
            label: 'Galón 5 kg',
            presentation: 'galon_5kg',
            presentationKg: 5,
            units: 85,
            packagingUnitCost: 1.63,
          },
        ],
      },
    } as ProductionLotStructure;

    const values = costingValuesFromLotStructure(
      galonStructure,
      {...current, packagingGalon: galon},
      null
    );

    expect(values.packagingGalon.map((item) => item.unitCost)).toEqual([1.45, 0.18]);
    expect(
      values.packagingGalon.reduce((sum, item) => sum + item.unitCost, 0)
    ).toBeCloseTo(1.63, 2);
  });

  it('reparte el cuñete 20kg entre envase y etiqueta sin perder la suma', () => {
    const cunete = [
      {id: 'pkg-1', presentation: 'Potes 20kg', unitCost: 5.28},
      {
        id: 'pkg-2',
        presentation: 'Etiquetas',
        quantity: 500,
        totalAmount: 140,
        unitCost: 0.28,
      },
    ];
    const cuneteStructure = {
      ...structure,
      packaging: {
        ...structure.packaging,
        presentations: [
          {
            ...structure.packaging.presentations![0],
            packagingUnitCost: 5.56,
          },
        ],
      },
    } as ProductionLotStructure;

    const values = costingValuesFromLotStructure(
      cuneteStructure,
      {...current, packaging20k: cunete},
      null
    );

    expect(values.packaging20k.map((item) => item.unitCost)).toEqual([5.28, 0.28]);
    expect(values.packaging20k[1].totalAmount).toBe(140);
  });
});
