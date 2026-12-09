/**
 * Pure helpers for the manual production sheet (physical Lote 72 format).
 *
 * The sheet is captured by weight (kilos totales) and valued by packaging
 * presentation, so the number of units must be derived instead of typed twice.
 * Keeping the formulas here makes the UI and their tests agree on rounding.
 */

/** Round to two decimals, the precision used by the sheet inputs. */
export function roundSheetValue(value: number): number {
  return Number.isFinite(value) ? Number(value.toFixed(2)) : 0;
}

/**
 * Default yield inferred from the master BOMs (finished kilos / ingredient
 * kilos). It is configurable in the sheet and only used as a starting value.
 */
export const DEFAULT_SHEET_YIELD_PERCENT = 88.6;

function nonNegative(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/** Every captured value is normalised to the sheet's two-decimal precision. */
function sheetNumber(value: unknown): number {
  return roundSheetValue(nonNegative(value));
}

/** Ingredient mass that becomes product, in kilos. Water/gasoil is excluded. */
export interface IngredientMassInput {
  guavaKg: number;
  sugarKg: number;
  starchKg: number;
  chemicalG: number;
  acidG: number;
}

/**
 * Ingredient mass in kilos: guava + sugar + starch + chemical g + acid g.
 * "Agua/gasoil" is process consumption (utility), not product mass.
 */
export function calculateIngredientMassKg(input: IngredientMassInput): number {
  return roundSheetValue(
    nonNegative(input.guavaKg) +
      nonNegative(input.sugarKg) +
      nonNegative(input.starchKg) +
      nonNegative(input.chemicalG) / 1000 +
      nonNegative(input.acidG) / 1000
  );
}

/**
 * Merma = ingredient mass − captured kilos. Water/gasoil is a process utility
 * and is never part of the mass balance, so it cannot inflate the merma.
 * Negative balances (manual kilos above ingredient mass) show zero merma.
 */
export function calculateMermaKg(ingredientMassKg: number, totalKg: number): number {
  return roundSheetValue(
    Math.max(0, nonNegative(ingredientMassKg) - nonNegative(totalKg))
  );
}

/** Merma of one marmita from its captured ingredient inputs and total kilos. */
export function calculateSheetMerma(
  input: IngredientMassInput & { totalKg: number }
): number {
  return calculateMermaKg(calculateIngredientMassKg(input), input.totalKg);
}

/** Clamp the configured yield to a usable percentage. */
export function normalizeYieldPercent(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_SHEET_YIELD_PERCENT;
  }
  return Math.min(100, parsed);
}

/**
 * Kilos totales estimated from the captured ingredients and the configured
 * yield. The result is editable by the operator.
 */
export function calculateTotalKgFromIngredients(
  input: IngredientMassInput,
  yieldPercent: number
): number {
  const massKg = calculateIngredientMassKg(input);
  return roundSheetValue(massKg * (normalizeYieldPercent(yieldPercent) / 100));
}

/** One line of the auditable "Kilos totales" breakdown shown in the sheet. */
export interface TotalKgBreakdownLine {
  label: string;
  detail: string;
  kg: number;
}

/** Complete, auditable explanation of the kilos captured for one marmita. */
export interface TotalKgBreakdown {
  lines: TotalKgBreakdownLine[];
  ingredientKg: number;
  yieldPercent: number;
  estimatedKg: number;
  capturedKg: number;
  isManual: boolean;
  /** Kilos represented by the units captured in the presentation matrix. */
  unitsKg: number;
  /** True when `capturedKg` was derived from units because there are no ingredients. */
  isFromUnits: boolean;
  mermaKg: number;
}

/**
 * Desglose exacto de "Kilos totales": suma de insumos (gramos convertidos a
 * kilos), estimación por rendimiento y, si el operador capturó el peso,
 * cuándo y por qué difiere de la estimación. El agua/gasoil nunca entra.
 * Cuando no hay insumos y el peso se derivó de las unidades envasadas, el
 * desglose lo marca como «desde envases» en lugar de «manual».
 * `manuallyOverridden` toma la señal real del formulario para que el texto
 * concuerde con el badge «manual» aunque el peso capturado iguale al estimado.
 */
export function describeTotalKgCalculation(
  input: IngredientMassInput,
  yieldPercent: number,
  capturedTotalKg: number,
  manuallyOverridden?: boolean,
  unitsKg = 0
): TotalKgBreakdown {
  const lines: TotalKgBreakdownLine[] = [
    {label: 'Guayaba', detail: `${roundSheetValue(input.guavaKg)} kg`, kg: roundSheetValue(nonNegative(input.guavaKg))},
    {label: 'Azúcar', detail: `${roundSheetValue(input.sugarKg)} kg`, kg: roundSheetValue(nonNegative(input.sugarKg))},
    {label: 'Almidón', detail: `${roundSheetValue(input.starchKg)} kg`, kg: roundSheetValue(nonNegative(input.starchKg))},
    {
      label: 'Químico',
      detail: `${roundSheetValue(input.chemicalG)} g ÷ 1000`,
      kg: roundSheetValue(nonNegative(input.chemicalG) / 1000),
    },
    {
      label: 'Ácido',
      detail: `${roundSheetValue(input.acidG)} g ÷ 1000`,
      kg: roundSheetValue(nonNegative(input.acidG) / 1000),
    },
  ];
  const ingredientKg = calculateIngredientMassKg(input);
  const normalizedYield = normalizeYieldPercent(yieldPercent);
  const estimatedKg = calculateTotalKgFromIngredients(input, normalizedYield);
  const capturedKg = roundSheetValue(nonNegative(capturedTotalKg));
  const roundedUnitsKg = roundSheetValue(nonNegative(unitsKg));
  const derivedFromUnits =
    estimatedKg <= 0 &&
    roundedUnitsKg > 0 &&
    Math.abs(capturedKg - roundedUnitsKg) <= 0.01;
  const manual =
    manuallyOverridden ?? (capturedKg !== estimatedKg && !derivedFromUnits);

  return {
    lines,
    ingredientKg,
    yieldPercent: normalizedYield,
    estimatedKg,
    capturedKg,
    isManual: manual,
    unitsKg: roundedUnitsKg,
    isFromUnits: !manual && derivedFromUnits,
    mermaKg: calculateMermaKg(ingredientKg, capturedKg),
  };
}

/**
 * Units obtained from a marmita: kilos totales ÷ peso por envase.
 * Returns 0 when either input is missing or the presentation is invalid.
 */
export function calculateObtainedUnits(
  totalKg: number,
  presentationKg: number
): number {
  const weight = Number(totalKg);
  const presentation = Number(presentationKg);
  if (
    !Number.isFinite(weight) ||
    weight <= 0 ||
    !Number.isFinite(presentation) ||
    presentation <= 0
  ) {
    return 0;
  }
  return roundSheetValue(weight / presentation);
}

/** Units obtained directly from the ingredients, yield and presentation. */
export function calculateObtainedUnitsFromIngredients(
  input: IngredientMassInput,
  yieldPercent: number,
  presentationKg: number
): number {
  return calculateObtainedUnits(
    calculateTotalKgFromIngredients(input, yieldPercent),
    presentationKg
  );
}

export interface PackagingEstimate {
  presentationKg: number;
  estimatedUnits: number;
  assignedUnits: number;
  difference: number;
  missingUnits: number;
  excessUnits: number;
  cunetesKg: number;
  cajasKg: number;
}

/**
 * Compares the units that the captured kilos represent against the units
 * assigned to the available products (cuñetes and cajas). Each product keeps
 * its own weight and assignment, so the sheet works with one or both.
 */
export function calculatePackagingEstimate(
  totalKg: number,
  presentationKg: number,
  cunetes: number,
  cajas: number
): PackagingEstimate {
  const weight = Number.isFinite(Number(totalKg)) ? Number(totalKg) : 0;
  const presentation =
    Number.isFinite(Number(presentationKg)) && Number(presentationKg) > 0
      ? Number(presentationKg)
      : 0;
  const cunetesValue =
    Number.isFinite(Number(cunetes)) && Number(cunetes) > 0
      ? Number(cunetes)
      : 0;
  const cajasValue =
    Number.isFinite(Number(cajas)) && Number(cajas) > 0 ? Number(cajas) : 0;

  const estimatedUnits =
    presentation > 0 ? roundSheetValue(weight / presentation) : 0;
  const assignedUnits = roundSheetValue(cunetesValue + cajasValue);
  const difference = roundSheetValue(assignedUnits - estimatedUnits);

  return {
    presentationKg: presentation,
    estimatedUnits,
    assignedUnits,
    difference,
    missingUnits: difference < 0 ? roundSheetValue(-difference) : 0,
    excessUnits: difference > 0 ? difference : 0,
    cunetesKg: roundSheetValue(cunetesValue * presentation),
    cajasKg: roundSheetValue(cajasValue * presentation),
  };
}

/** Minimal presentation shape needed by the unit helpers. */
export interface PresentationWeight {
  id: string;
  presentationKg: number;
}

/** Units of one presentation produced by a marmita. */
export interface PresentationUnitAssignment {
  presentationId: string;
  units: number;
}

/** True when the operator must capture units per presentation manually. */
export function requiresManualPresentationUnits(
  presentations: PresentationWeight[]
): boolean {
  return presentations.length > 1;
}

/** Total units across all presentation lines of a marmita. */
export function sumPresentationUnits(
  units: PresentationUnitAssignment[]
): number {
  return roundSheetValue(
    (units || []).reduce((sum, item) => sum + sheetNumber(item.units), 0)
  );
}

/**
 * A cero en todas las celdas significa «sin captura», no una captura deliberada
 * de cero unidades. Así una estructura heredada puede sugerir unidades desde
 * sus kilos sin sobrescribir una captura real del operario.
 */
export function hasCapturedPresentationUnits(
  obtainedUnits: number,
  cells: PresentationUnitAssignment[] | undefined
): boolean {
  return (
    sheetNumber(obtainedUnits) > 0 ||
    (cells || []).some((cell) => sheetNumber(cell.units) > 0)
  );
}

/** Kilos de una marmita todavía no asignados a ninguna presentación. */
export function kgRemainingForPresentation(totalKg: number, assignedKg: number): number {
  const remaining = roundSheetValue(sheetNumber(totalKg) - sheetNumber(assignedKg));
  return remaining > 0 ? remaining : 0;
}

/**
 * Unidades que caben en los kilos restantes de una marmita para una presentación.
 * Devuelve cero cuando ya no queda masa por asignar.
 */
export function calculateRemainingKgUnits(
  totalKg: number,
  assignedKg: number,
  presentationKg: number
): number {
  return calculateObtainedUnits(
    kgRemainingForPresentation(totalKg, assignedKg),
    presentationKg
  );
}

/**
 * Normalise the manual distribution of one marmita so every presentation is
 * present exactly once and invalid values become zero.
 */
export function normalizePresentationUnits(
  units: PresentationUnitAssignment[] | undefined,
  presentations: PresentationWeight[]
): PresentationUnitAssignment[] {
  const byId = new Map<string, number>();
  for (const item of units || []) {
    if (!item?.presentationId) continue;
    byId.set(item.presentationId, sheetNumber(item.units));
  }
  return presentations.map((line) => ({
    presentationId: line.id,
    units: byId.get(line.id) ?? 0,
  }));
}

/**
 * Units produced by a marmita for the configured presentations.
 *
 * - One presentation: automatic (kilos totales ÷ peso por envase).
 * - Several presentations: the operator-provided manual distribution wins.
 */
export function calculateMarmitaPresentationUnits(
  totalKg: number,
  presentations: PresentationWeight[],
  manualUnits?: PresentationUnitAssignment[]
): PresentationUnitAssignment[] {
  if (presentations.length === 0) return [];
  if (requiresManualPresentationUnits(presentations)) {
    return normalizePresentationUnits(manualUnits, presentations);
  }
  const line = presentations[0];
  return [
    {
      presentationId: line.id,
      units: calculateObtainedUnits(totalKg, line.presentationKg),
    },
  ];
}

export interface MarmitaUnitResolutionInput {
  totalKg: number;
  presentations: PresentationWeight[];
  presentationUnits?: PresentationUnitAssignment[];
  /** Manual capture wins over the kilos-derived estimate when enabled. */
  preferManualUnits?: boolean;
}

/**
 * Units of one marmita using the sheet's source-of-truth rules.
 *
 * - Several presentations: the manual distribution is always the source.
 * - One presentation: a manual capture is kept when `preferManualUnits` is on;
 *   otherwise the units are derived from kilos totales ÷ peso por envase.
 *
 * This keeps `calculateMarmitaPresentationUnits` untouched for existing
 * consumers while the UI can prioritise what the operator actually packed.
 */
export function resolveMarmitaUnits(input: MarmitaUnitResolutionInput): number {
  const {presentations, presentationUnits} = input;
  if (presentations.length === 0) return 0;
  if (requiresManualPresentationUnits(presentations)) {
    return sumPresentationUnits(presentationUnits || []);
  }

  const line = presentations[0];
  if (input.preferManualUnits) {
    const manual = (presentationUnits || []).find(
      (item) => item.presentationId === line.id
    );
    if (manual) return sheetNumber(manual.units);
  }
  return calculateObtainedUnits(input.totalKg, line.presentationKg);
}

/** Units represented by kilos totales for a given presentation. */
export interface PresentationKilosEstimate {
  id: string;
  presentationKg: number;
  units: number;
  estimatedUnits: number;
  difference: number;
  missingUnits: number;
  excessUnits: number;
  assignedKg: number;
}

/**
 * Compares each presentation's assigned units against the units represented
 * by the captured kilos. Used by the multi-presentation summary.
 */
export function calculatePresentationsEstimate(
  totalKg: number,
  presentations: { id: string; presentationKg: number; units: number }[]
): PresentationKilosEstimate[] {
  return presentations.map((line) => {
    const presentationKg = sheetNumber(line.presentationKg);
    const units = sheetNumber(line.units);
    const estimatedUnits =
      presentationKg > 0
        ? roundSheetValue(sheetNumber(totalKg) / presentationKg)
        : 0;
    const difference = roundSheetValue(units - estimatedUnits);
    return {
      id: line.id,
      presentationKg,
      units,
      estimatedUnits,
      difference,
      missingUnits: difference < 0 ? roundSheetValue(-difference) : 0,
      excessUnits: difference > 0 ? difference : 0,
      assignedKg: roundSheetValue(units * presentationKg),
    };
  });
}

/** One editable cell of the marmita × presentation matrix. */
export interface SheetMatrixCellTotals {
  presentationId: string;
  units: number;
  assignedKg: number;
}

/** Units and kilos of a marmita across every configured presentation. */
export interface SheetMarmitaTotals {
  number: number;
  units: number;
  assignedKg: number;
  estimatedKg: number;
  differenceKg: number;
  missingKg: number;
  excessKg: number;
  cells: SheetMatrixCellTotals[];
}

/** Totals of one presentation column across every marmita. */
export interface SheetPresentationTotals {
  id: string;
  units: number;
  assignedKg: number;
  unitsByMarmita: { number: number; units: number }[];
}

/** Totals of the whole marmita × presentation matrix. */
export interface SheetMatrixTotals {
  marmitas: SheetMarmitaTotals[];
  presentations: SheetPresentationTotals[];
  totalUnits: number;
  assignedKg: number;
}

/** Marmita row as captured by the manual sheet (subset used by the matrix). */
export interface SheetMatrixMarmitaInput {
  number: number;
  totalKg: number;
  obtainedUnits?: number;
  presentationUnits?: PresentationUnitAssignment[];
}

/**
 * Totals of the marmita × presentation matrix: one row per marmita, one column
 * per presentation and a grand total.
 *
 * Legacy single-presentation sheets may not persist `presentationUnits`; in
 * that case the derived units of the marmita row are used for the only column.
 */
export function calculateSheetMatrixTotals(
  marmitas: SheetMatrixMarmitaInput[],
  presentations: PresentationWeight[]
): SheetMatrixTotals {
  const columns = presentations.map((line) => ({
    id: line.id,
    presentationKg: sheetNumber(line.presentationKg),
  }));
  const presentationTotals: SheetPresentationTotals[] = columns.map((line) => ({
    id: line.id,
    units: 0,
    assignedKg: 0,
    unitsByMarmita: [],
  }));

  let totalUnits = 0;
  let assignedKg = 0;

  const marmitaTotals = marmitas.map((row) => {
    const stored = new Map<string, number>();
    for (const item of row.presentationUnits || []) {
      if (!item?.presentationId) continue;
      stored.set(item.presentationId, sheetNumber(item.units));
    }
    if (columns.length === 1 && !stored.has(columns[0].id)) {
      const fallback = sheetNumber(row.obtainedUnits);
      if (fallback > 0) stored.set(columns[0].id, fallback);
    }

    let units = 0;
    let rowKg = 0;
    const cells = columns.map((column, index) => {
      const cellUnits = stored.get(column.id) ?? 0;
      const cellKg = roundSheetValue(cellUnits * column.presentationKg);
      units = roundSheetValue(units + cellUnits);
      rowKg = roundSheetValue(rowKg + cellKg);
      presentationTotals[index].units = roundSheetValue(
        presentationTotals[index].units + cellUnits
      );
      presentationTotals[index].assignedKg = roundSheetValue(
        presentationTotals[index].assignedKg + cellKg
      );
      presentationTotals[index].unitsByMarmita.push({
        number: row.number,
        units: cellUnits,
      });
      return {
        presentationId: column.id,
        units: cellUnits,
        assignedKg: cellKg,
      };
    });

    const estimatedKg = sheetNumber(row.totalKg);
    const differenceKg = roundSheetValue(rowKg - estimatedKg);
    totalUnits = roundSheetValue(totalUnits + units);
    assignedKg = roundSheetValue(assignedKg + rowKg);

    return {
      number: row.number,
      units,
      assignedKg: rowKg,
      estimatedKg,
      differenceKg,
      missingKg: differenceKg < 0 ? roundSheetValue(-differenceKg) : 0,
      excessKg: differenceKg > 0 ? differenceKg : 0,
      cells,
    };
  });

  return {
    marmitas: marmitaTotals,
    presentations: presentationTotals,
    totalUnits,
    assignedKg,
  };
}

/** Grand totals shown in the main marmita table of the manual sheet. */
export interface SheetTotals {
  /** Cestas de guayaba capturadas; dato físico informativo, no fuente de costo. */
  basketsBase: number;
  guavaKg: number;
  sugarKg: number;
  starchKg: number;
  chemicalG: number;
  acidG: number;
  waterGasOil: number;
  obtainedUnits: number;
  totalKg: number;
  mermaKg: number;
}

/** Full marmita row needed by the shared aggregation. */
export interface SheetAggregateMarmitaInput extends SheetMatrixMarmitaInput {
  basketsBase?: unknown;
  guavaKg?: unknown;
  sugarKg?: unknown;
  starchKg?: unknown;
  chemicalG?: unknown;
  acidG?: unknown;
  waterGasOil?: unknown;
}

/** Single source for every total displayed in the Paso 2 modal. */
export interface SheetAggregates {
  totals: SheetTotals;
  mermaRows: number[];
  matrix: SheetMatrixTotals;
  presentationUnits: {id: string; units: number}[];
}

/**
 * Aggregates both tables of the "Cargar producción desde estructura" modal
 * from the same normalised rows.
 *
 * - Several presentations: the captured cells are the source of truth for
 *   units; unknown presentation ids are ignored.
 * - One presentation: the captured "Cant. obtenida" wins over a stale cell,
 *   matching the operator-first rule used by the form.
 * - Every input is rounded to two decimals before summing, so the row totals,
 *   column totals and grand total cannot diverge by a centavo.
 */
export function calculateSheetAggregates(
  marmitas: SheetAggregateMarmitaInput[],
  presentations: PresentationWeight[]
): SheetAggregates {
  const multi = requiresManualPresentationUnits(presentations);
  const normalized = marmitas.map((row) => {
    const ingredient = {
      basketsBase: sheetNumber(row.basketsBase),
      guavaKg: sheetNumber(row.guavaKg),
      sugarKg: sheetNumber(row.sugarKg),
      starchKg: sheetNumber(row.starchKg),
      chemicalG: sheetNumber(row.chemicalG),
      acidG: sheetNumber(row.acidG),
    };
    const totalKg = sheetNumber(row.totalKg);
    const stored = new Map<string, number>();
    for (const item of row.presentationUnits || []) {
      if (!item?.presentationId) continue;
      stored.set(item.presentationId, sheetNumber(item.units));
    }

    let cells: {presentationId: string; units: number}[];
    let obtainedUnits: number;
    if (multi) {
      cells = presentations.map((line) => ({
        presentationId: line.id,
        units: stored.get(line.id) ?? 0,
      }));
      obtainedUnits = roundSheetValue(
        cells.reduce((sum, cell) => sum + cell.units, 0)
      );
    } else if (presentations.length === 1) {
      const line = presentations[0];
      const units =
        row.obtainedUnits === undefined
          ? stored.get(line.id) ?? 0
          : sheetNumber(row.obtainedUnits);
      cells = [{presentationId: line.id, units}];
      obtainedUnits = units;
    } else {
      cells = [];
      obtainedUnits = sheetNumber(row.obtainedUnits);
    }

    return {
      number: Number(row.number),
      ...ingredient,
      waterGasOil: sheetNumber(row.waterGasOil),
      totalKg,
      obtainedUnits,
      presentationUnits: cells,
      mermaKg: calculateMermaKg(calculateIngredientMassKg(ingredient), totalKg),
    };
  });

  const totals = normalized.reduce(
    (acc, row) => ({
      basketsBase: roundSheetValue(acc.basketsBase + row.basketsBase),
      guavaKg: roundSheetValue(acc.guavaKg + row.guavaKg),
      sugarKg: roundSheetValue(acc.sugarKg + row.sugarKg),
      starchKg: roundSheetValue(acc.starchKg + row.starchKg),
      chemicalG: roundSheetValue(acc.chemicalG + row.chemicalG),
      acidG: roundSheetValue(acc.acidG + row.acidG),
      waterGasOil: roundSheetValue(acc.waterGasOil + row.waterGasOil),
      obtainedUnits: roundSheetValue(acc.obtainedUnits + row.obtainedUnits),
      totalKg: roundSheetValue(acc.totalKg + row.totalKg),
      mermaKg: roundSheetValue(acc.mermaKg + row.mermaKg),
    }),
    {
      basketsBase: 0,
      guavaKg: 0,
      sugarKg: 0,
      starchKg: 0,
      chemicalG: 0,
      acidG: 0,
      waterGasOil: 0,
      obtainedUnits: 0,
      totalKg: 0,
      mermaKg: 0,
    }
  );

  const matrix = calculateSheetMatrixTotals(
    normalized.map((row) => ({
      number: row.number,
      totalKg: row.totalKg,
      obtainedUnits: row.obtainedUnits,
      presentationUnits: row.presentationUnits,
    })),
    presentations
  );

  const presentationUnits = presentations.map((line) => ({
    id: line.id,
    units: roundSheetValue(
      normalized.reduce(
        (sum, row) =>
          sum +
          (row.presentationUnits.find(
            (item) => item.presentationId === line.id
          )?.units ?? 0),
        0
      )
    ),
  }));

  return {
    totals,
    mermaRows: normalized.map((row) => row.mermaKg),
    matrix,
    presentationUnits,
  };
}

export interface SheetReconciliationCheck {
  key: string;
  label: string;
  actual: number;
  expected: number;
  difference: number;
  ok: boolean;
}

export interface SheetReconciliation {
  ok: boolean;
  checks: SheetReconciliationCheck[];
  totalUnits: number;
  totalAssignedKg: number;
  totalEstimatedKg: number;
  packagingCost: number;
}

export interface SheetReconciliationInput {
  matrix: SheetMatrixTotals;
  /** `sheetTotals.obtainedUnits`: units derived from the editable kilos. */
  obtainedUnits: number;
  /** Sum of every `totalKg` control, independent of the matrix. */
  estimatedKg: number;
  /** Per-presentation packaging cost as valued by `sheetCosts`. */
  presentationPackagingCosts: {id: string; packagingCost: number}[];
  /** Grand packaging cost as valued by `sheetCosts`. */
  packagingCost: number;
}

const RECONCILIATION_TOLERANCE = 0.01;

/**
 * Cross-checks the manual sheet using three independent paths: the marmita
 * rows, the presentation columns and the grand total. All comparisons are in
 * canonical USD/kilos/units and share the sheet's two-decimal precision.
 */
export function reconcileSheet(input: SheetReconciliationInput): SheetReconciliation {
  const {matrix} = input;
  const checks: SheetReconciliationCheck[] = [];
  const addCheck = (
    key: string,
    label: string,
    actual: number,
    expected: number
  ): void => {
    const left = roundSheetValue(actual);
    const right = roundSheetValue(expected);
    const difference = roundSheetValue(left - right);
    checks.push({
      key,
      label,
      actual: left,
      expected: right,
      difference,
      ok: Math.abs(difference) <= RECONCILIATION_TOLERANCE,
    });
  };

  const columnUnits = roundSheetValue(
    matrix.presentations.reduce((sum, line) => sum + line.units, 0)
  );
  const rowUnits = roundSheetValue(
    matrix.marmitas.reduce((sum, row) => sum + row.units, 0)
  );
  addCheck('columnUnits', 'Suma de presentaciones = total de unidades', columnUnits, matrix.totalUnits);
  addCheck('rowUnits', 'Suma de marmitas = total de unidades', rowUnits, matrix.totalUnits);

  const columnKg = roundSheetValue(
    matrix.presentations.reduce((sum, line) => sum + line.assignedKg, 0)
  );
  const rowKg = roundSheetValue(
    matrix.marmitas.reduce((sum, row) => sum + row.assignedKg, 0)
  );
  addCheck('columnKg', 'Kilos por presentación = kilos asignados', columnKg, matrix.assignedKg);
  addCheck('rowKg', 'Kilos por marmita = kilos asignados', rowKg, matrix.assignedKg);

  addCheck(
    'obtainedUnits',
    'Cant. obtenida = unidades de la matriz',
    input.obtainedUnits,
    matrix.totalUnits
  );

  const matrixEstimatedKg = roundSheetValue(
    matrix.marmitas.reduce((sum, row) => sum + row.estimatedKg, 0)
  );
  addCheck('estimatedKg', 'Kilos estimados = kilos totales', matrixEstimatedKg, input.estimatedKg);

  const presentationPackagingCost = roundSheetValue(
    input.presentationPackagingCosts.reduce((sum, line) => sum + line.packagingCost, 0)
  );
  addCheck(
    'packagingCost',
    'Empaques por presentación = costo de empaques',
    presentationPackagingCost,
    input.packagingCost
  );

  return {
    ok: checks.every((check) => check.ok),
    checks,
    totalUnits: matrix.totalUnits,
    totalAssignedKg: matrix.assignedKg,
    totalEstimatedKg: matrixEstimatedKg,
    packagingCost: roundSheetValue(input.packagingCost),
  };
}
