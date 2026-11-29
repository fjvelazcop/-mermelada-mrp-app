import {
  FixedExpenseItem,
  PackagingCostItem,
  RawMaterialCostItem,
  SampleCostItem,
  WorkerPayrollItem,
} from '../../core/models/erp.models';

/** Snapshot local de la estructura editable; no interactúa con APIs ni asientos. */
export const COSTING_STORAGE_KEY = 'mermelada-costing-structure-v1';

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
  workers: WorkerPayrollItem[];
  fixedExpenses: Omit<FixedExpenseItem, 'dailyAmount' | 'costPerKg'>[];
  savedAt: string | null;
}

export type CostingEditableValues = Omit<CostingSnapshot, 'savedAt'>;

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

    return {
      productionKilosBase: parsed.productionKilosBase as number,
      workDaysPerMonth: parsed.workDaysPerMonth as number,
      customMarginPercent: parsed.customMarginPercent as number,
      packaging20k: parsed.packaging20k as PackagingCostItem[],
      packagingCaja20k: parsed.packagingCaja20k as PackagingCostItem[],
      packagingGalon: parsed.packagingGalon as PackagingCostItem[],
      packagingBalde15k: parsed.packagingBalde15k as PackagingCostItem[],
      samples: parsed.samples as SampleCostItem[],
      rawMaterials: parsed.rawMaterials as RawMaterialCostItem[],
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
