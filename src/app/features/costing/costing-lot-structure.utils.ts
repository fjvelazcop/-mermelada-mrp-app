import {
  PackagingCostItem,
  PresentationType,
  ProductionLotStructure,
  RawMaterialCostItem,
} from '../../core/models/erp.models';
import {kgPerBasketFromTotals} from '../../core/utils/basket-quantity.utils';
import {
  calculateSheetAggregates,
  roundSheetValue,
  type PresentationWeight,
} from '../production/manual-sheet-calculations';
import {
  recalculateRawMaterialCosts,
  withPersistedPurchaseCosts,
  type PurchaseCostMap,
} from './costing-storage.utils';

/**
 * Datos editables de Costos & Precios que se pueden tomar de una estructura
 * guardada en el Paso 1. Los costos de compra NO vienen de aquí: se rehidratan
 * desde el snapshot local para que cambiar de lote no los altere.
 */
export interface CostingStructureSource {
  productionKilosBase: number;
  rawMaterials: RawMaterialCostItem[];
  packaging20k: PackagingCostItem[];
  packagingCaja20k: PackagingCostItem[];
  packagingGalon: PackagingCostItem[];
  packagingBalde15k: PackagingCostItem[];
}

export type CostingStructureValues = CostingStructureSource;

function positive(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function quantityForMaterial(
  materialId: string,
  totals: ReturnType<typeof calculateSheetAggregates>['totals'],
  current: number
): number {
  let captured = 0;
  switch (materialId) {
    case 'rm-1':
      captured = totals.guavaKg;
      break;
    case 'rm-2':
      captured = totals.sugarKg;
      break;
    case 'rm-3':
      captured = totals.starchKg;
      break;
    case 'rm-4':
      captured = roundSheetValue(totals.chemicalG / 1000);
      break;
    case 'rm-5':
      captured = roundSheetValue(totals.acidG / 1000);
      break;
    case 'rm-6':
      captured = totals.waterGasOil;
      break;
    default:
      return current;
  }
  return positive(captured) > 0 ? roundSheetValue(captured) : current;
}

function packagingUnitCostFor(
  structure: ProductionLotStructure,
  presentation: PresentationType
): number {
  const line = (structure.packaging?.presentations ?? []).find(
    (item) => item.presentation === presentation && positive(item.packagingUnitCost) > 0
  );
  return line ? positive(line.packagingUnitCost) : 0;
}

function applyFirstUnitCost(items: PackagingCostItem[], cost: number): PackagingCostItem[] {
  if (positive(cost) <= 0 || items.length === 0) return items;
  return items.map((item, index) =>
    index === 0 ? {...item, unitCost: roundSheetValue(cost)} : item
  );
}

/** Convierte la estructura más reciente del Paso 1 en valores de Costos & Precios. */
export function costingValuesFromLotStructure(
  structure: ProductionLotStructure,
  current: CostingStructureSource,
  purchaseCosts: PurchaseCostMap | null | undefined
): CostingStructureValues {
  const presentations: PresentationWeight[] = (structure.packaging?.presentations ?? [])
    .filter((line) => positive(line?.presentationKg) > 0)
    .map((line) => ({id: line.id, presentationKg: positive(line.presentationKg)}));
  const totals = calculateSheetAggregates(structure.marmitas ?? [], presentations).totals;
  const kgPerBasket = positive(structure.packaging?.kgPerBasket);

  const rawMaterials = withPersistedPurchaseCosts(
    current.rawMaterials.map((item) => {
      const cantProduction = quantityForMaterial(item.id, totals, item.cantProduction);
      if (item.id !== 'rm-1') {
        return recalculateRawMaterialCosts({...item, cantProduction});
      }

      const capturedBaskets =
        positive(totals.basketsBase) > 0 ? Math.round(totals.basketsBase) : undefined;
      const derivedPresentation =
        capturedBaskets !== undefined
          ? kgPerBasketFromTotals(cantProduction, capturedBaskets)
          : 0;
      const presentation =
        derivedPresentation > 0
          ? derivedPresentation
          : kgPerBasket > 0
            ? kgPerBasket
            : item.presentation;

      return recalculateRawMaterialCosts({
        ...item,
        capturedBaskets,
        presentation,
        cantProduction,
      });
    }),
    purchaseCosts
  );

  return {
    productionKilosBase:
      positive(totals.totalKg) > 0 ? roundSheetValue(totals.totalKg) : current.productionKilosBase,
    rawMaterials,
    packaging20k: applyFirstUnitCost(
      current.packaging20k,
      packagingUnitCostFor(structure, 'pote_20kg')
    ),
    packagingCaja20k: applyFirstUnitCost(
      current.packagingCaja20k,
      packagingUnitCostFor(structure, 'caja_20kg')
    ),
    packagingGalon: applyFirstUnitCost(
      current.packagingGalon,
      packagingUnitCostFor(structure, 'galon_5kg')
    ),
    packagingBalde15k: applyFirstUnitCost(
      current.packagingBalde15k,
      packagingUnitCostFor(structure, 'balde_15kg')
    ),
  };
}
