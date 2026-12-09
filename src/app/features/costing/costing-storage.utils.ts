import {
  FixedExpenseItem,
  PackagingCostItem,
  RawMaterialCostItem,
  SampleCostItem,
  WorkerPayrollItem,
} from '../../core/models/erp.models';
import {
  basketsFromKg,
  formatMaterialPresentationUnit,
  kgPerBasketFromTotals,
} from '../../core/utils/basket-quantity.utils';

/** Snapshot local de la estructura editable; no interactúa con APIs ni asientos. */
export const COSTING_STORAGE_KEY = 'mermelada-costing-structure-v1';

/** Costo de compra persistido por insumo, independiente del lote/preset cargado. */
export type PurchaseCostMap = Record<string, number>;

export interface CostingSnapshot {
  productionKilosBase: number;
  workDaysPerMonth: number;
  customMarginPercent: number;
  packaging20k: PackagingCostItem[];
  packagingCaja20k: PackagingCostItem[];
  packagingGalon: PackagingCostItem[];
  packagingBalde15k: PackagingCostItem[];
  samples: SampleCostItem[];
  rawMaterials: RawMaterialCostItem[];
  purchaseCostByMaterialId: PurchaseCostMap;
  workers: WorkerPayrollItem[];
  fixedExpenses: Omit<FixedExpenseItem, 'dailyAmount' | 'costPerKg'>[];
  savedAt: string | null;
}

export type CostingEditableValues = Omit<CostingSnapshot, 'savedAt'>;

/** Campos que el operador puede editar en la tabla de materia prima. */
export type RawMaterialEditableField =
  | 'costBcv'
  | 'presentation'
  | 'cantProduction'
  | 'baskets';

function nonNegative(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

/** Costo de compra de cada insumo tal como quedó en el último guardado. */
export function purchaseCostsFromRawMaterials(
  items: readonly RawMaterialCostItem[]
): PurchaseCostMap {
  const costs: PurchaseCostMap = {};
  for (const item of items) {
    const cost = nonNegative(item.costBcv);
    if (cost !== null) costs[item.id] = cost;
  }
  return costs;
}

/** Normaliza un mapa persistido; devuelve null si no tiene forma válida. */
export function normalizePurchaseCostMap(value: unknown): PurchaseCostMap | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const costs: PurchaseCostMap = {};
  for (const [id, rawCost] of Object.entries(value)) {
    const cost = nonNegative(rawCost);
    if (cost !== null) costs[id] = cost;
  }
  return costs;
}

/** Cestas capturadas, o derivadas de kg ÷ presentación cuando no hay captura. */
function basketsForRawMaterial(item: RawMaterialCostItem): number {
  if (item.id !== 'rm-1') return 0;
  const captured = nonNegative(item.capturedBaskets) ?? 0;
  return captured > 0
    ? Math.round(captured)
    : basketsFromKg(item.cantProduction, item.presentation);
}

/** Recalcula las columnas derivadas de un insumo tras editar captura o presentación. */
export function recalculateRawMaterialCosts(item: RawMaterialCostItem): RawMaterialCostItem {
  const costBcv = nonNegative(item.costBcv) ?? 0;
  const presentation = nonNegative(item.presentation) ?? 0;
  const weight = presentation > 0 ? presentation : 1;
  const quantity = nonNegative(item.cantProduction) ?? 0;
  const unitCost = Number((costBcv / weight).toFixed(5));
  const costPerGram = Number((unitCost / 1000).toFixed(6));
  const valuedByPresentation =
    item.id === 'rm-1' || item.id === 'rm-2' || item.id === 'rm-3';
  const costPerProduction =
    item.id === 'rm-1'
      ? Number((basketsForRawMaterial(item) * costBcv).toFixed(2))
      : Number(
          (valuedByPresentation
            ? (quantity / weight) * costBcv
            : quantity * unitCost
          ).toFixed(2)
        );

  return {
    ...item,
    costBcv,
    presentation,
    presentationUnit: formatMaterialPresentationUnit(item.id, presentation),
    cantProduction: quantity,
    unitCost,
    costPerGram,
    costPerProduction,
  };
}

/**
 * Valor mostrado en la columna «Costo Unitario». Solo Guayaba (cesta) usa
 * `costo compra ÷ presentación` (5 decimales). El resto conserva `unitCost`.
 * Solo presentación: no altera `costPerGram` ni `costPerProduction`.
 */
export function displayUnitCostForMaterial(item: RawMaterialCostItem): number {
  if (item.id !== 'rm-1') return item.unitCost;
  const costBcv = nonNegative(item.costBcv) ?? 0;
  const presentation = nonNegative(item.presentation) ?? 1;
  if (presentation <= 0) return 0;
  return Number((costBcv / presentation).toFixed(5));
}

/**
 * Aplica una edición del usuario. Solo Guayaba permite capturar cestas; con
 * cestas + kilos se deriva el peso por cesta. Editar la presentación rompe la
 * captura de cestas para que la columna vuelva a ser derivada.
 */
export function updateRawMaterialFieldValue(
  item: RawMaterialCostItem,
  field: RawMaterialEditableField,
  rawVal: string | number
): RawMaterialCostItem {
  const val = nonNegative(rawVal) ?? 0;

  if (field === 'baskets') {
    if (item.id !== 'rm-1') return item;
    const capturedBaskets = val > 0 ? Math.round(val) : undefined;
    return recalculateRawMaterialCosts({
      ...item,
      capturedBaskets,
      presentation:
        capturedBaskets !== undefined
          ? kgPerBasketFromTotals(item.cantProduction, capturedBaskets)
          : item.presentation,
    });
  }

  const updated: RawMaterialCostItem = {
    ...item,
    costBcv: field === 'costBcv' ? val : item.costBcv,
    presentation: field === 'presentation' ? val : item.presentation,
    cantProduction: field === 'cantProduction' ? val : item.cantProduction,
  };

  if (item.id === 'rm-1') {
    if (field === 'presentation') {
      updated.capturedBaskets = undefined;
    } else if (field === 'cantProduction' && (item.capturedBaskets ?? 0) > 0) {
      updated.presentation = kgPerBasketFromTotals(val, item.capturedBaskets as number);
    }
  }

  return recalculateRawMaterialCosts(updated);
}

/**
 * Rehidrata el costo de compra guardado antes de recalcular el insumo.
 * Un insumo sin valor guardado conserva el que traía el preset/lote.
 */
export function withPersistedPurchaseCosts(
  items: readonly RawMaterialCostItem[],
  costs: PurchaseCostMap | null | undefined
): RawMaterialCostItem[] {
  return items.map((item) => {
    const saved = costs ? nonNegative(costs[item.id]) : null;
    return recalculateRawMaterialCosts(
      saved === null ? item : {...item, costBcv: saved}
    );
  });
}

/** Migra el empaque Galón 5kg del formato combinado al desglose envase + etiqueta. */
function migrateLegacyPackagingGalon(items: PackagingCostItem[]): PackagingCostItem[] {
  if (
    items.length === 1 &&
    items[0].presentation === 'Envase Galón 5kg + Etiqueta' &&
    Math.abs((Number(items[0].unitCost) || 0) - 2.61) <= 0.005
  ) {
    return [
      {id: 'gal-1', presentation: 'Envase Galón 5kg', unitCost: 1.45},
      {id: 'gal-2', presentation: 'Etiqueta Galón 5kg', unitCost: 0.18},
    ];
  }
  return items;
}

/** Alinea la etiqueta 20kg con el costo del maestro cuando conserva el preset viejo. */
function migrateLegacyPackaging20k(items: PackagingCostItem[]): PackagingCostItem[] {
  return items.map((item) => {
    const legacyLabel =
      item.id === 'pkg-2' &&
      item.presentation === 'Etiquetas' &&
      Math.abs((Number(item.unitCost) || 0) - 0.62) <= 0.005 &&
      Math.abs((Number(item.totalAmount) || 0) - 247.5) <= 0.005;
    return legacyLabel
      ? {...item, unitCost: 0.28, totalAmount: 140}
      : item;
  });
}

/**
 * Valida lo justo para no restaurar un snapshot corrupto. Si cualquier
 * colección editable falta, se ignora el guardado y se mantienen los valores
 * de referencia del componente.
 */
export function parseCostingSnapshot(raw: string | null | undefined): CostingSnapshot | null {
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as Partial<CostingSnapshot>;
    const numericValues = [
      parsed.productionKilosBase,
      parsed.workDaysPerMonth,
      parsed.customMarginPercent,
    ];
    const collections = [
      parsed.packaging20k,
      parsed.packagingCaja20k,
      parsed.packagingGalon,
      parsed.packagingBalde15k,
      parsed.samples,
      parsed.rawMaterials,
      parsed.workers,
      parsed.fixedExpenses,
    ];

    if (numericValues.some((value) => typeof value !== 'number' || !Number.isFinite(value))) {
      return null;
    }
    if (collections.some((value) => !Array.isArray(value))) return null;

    const rawMaterials = parsed.rawMaterials as RawMaterialCostItem[];
    const purchaseCostByMaterialId =
      normalizePurchaseCostMap(parsed.purchaseCostByMaterialId) ??
      purchaseCostsFromRawMaterials(rawMaterials);

    return {
      productionKilosBase: parsed.productionKilosBase as number,
      workDaysPerMonth: parsed.workDaysPerMonth as number,
      customMarginPercent: parsed.customMarginPercent as number,
      packaging20k: migrateLegacyPackaging20k(parsed.packaging20k as PackagingCostItem[]),
      packagingCaja20k: parsed.packagingCaja20k as PackagingCostItem[],
      packagingGalon: migrateLegacyPackagingGalon(
        parsed.packagingGalon as PackagingCostItem[]
      ),
      packagingBalde15k: parsed.packagingBalde15k as PackagingCostItem[],
      samples: parsed.samples as SampleCostItem[],
      rawMaterials,
      purchaseCostByMaterialId,
      workers: parsed.workers as WorkerPayrollItem[],
      fixedExpenses: parsed.fixedExpenses as Omit<
        FixedExpenseItem,
        'dailyAmount' | 'costPerKg'
      >[],
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : null,
    };
  } catch {
    return null;
  }
}
