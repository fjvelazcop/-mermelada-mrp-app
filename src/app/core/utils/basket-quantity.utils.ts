/**
 * Cestas de guayaba: utilidades auxiliares para captura y verificación.
 *
 * Las cestas son un dato físico fácil de contar, pero NO sustituyen a los
 * kilos como fuente de verdad para inventario, costos ni asientos. Sirven para
 * sugerir un peso y avisar cuando la captura manual no cuadra.
 */

/** Tolerancia por defecto al contrastar `cestas × kg/cesta` contra kg capturados. */
export const DEFAULT_BASKET_KG_TOLERANCE = 0.5;

function nonNegative(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function positive(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function round(value: number, decimals = 2): number {
  return Number.isFinite(value) ? Number(value.toFixed(decimals)) : 0;
}

/**
 * Cestas enteras inferidas de los kilos capturados y el peso por cesta.
 * Las cestas se cuentan en unidades físicas, así que el resultado se redondea
 * al entero más cercano; los kilos capturados siguen siendo la fuente de verdad.
 */
export function basketsFromKg(totalKg: unknown, kgPerBasket: unknown): number {
  const weight = positive(kgPerBasket);
  return weight > 0 ? Math.round(nonNegative(totalKg) / weight) : 0;
}

/** Kilos sugeridos por la cantidad de cestas capturadas. */
export function kgFromBaskets(baskets: unknown, kgPerBasket: unknown): number {
  return round(nonNegative(baskets) * positive(kgPerBasket));
}

/** Peso por cesta derivado de los kilos capturados y el número de cestas. */
export function kgPerBasketFromTotals(totalKg: unknown, baskets: unknown): number {
  const count = positive(baskets);
  return count > 0 ? round(nonNegative(totalKg) / count) : 0;
}

/**
 * Etiqueta derivada de la presentación de materia prima. Se recalcula al
 * editar el peso para que la columna no quede con un valor histórico fijo.
 */
export function formatMaterialPresentationUnit(
  materialId: string,
  presentationKg: unknown
): string {
  const weight = round(positive(presentationKg));
  if (materialId === 'rm-1') {
    return weight > 0 ? `cesta (~${weight} kg)` : 'cesta';
  }
  if (materialId === 'rm-6') return 'litro';
  return weight > 0 ? `saco (${weight} kg)` : 'saco';
}

export interface BasketReconciliation {
  evaluated: boolean;
  baskets: number;
  kgPerBasket: number;
  expectedKg: number;
  actualKg: number;
  differenceKg: number;
  toleranceKg: number;
  ok: boolean;
}

/**
 * Compara el peso esperado por las cestas contra los kilos capturados.
 * Sin datos suficientes no emite una alerta: solo marca `evaluated: false`.
 */
export function reconcileBasketKg(
  baskets: unknown,
  kgPerBasket: unknown,
  actualKg: unknown,
  toleranceKg: number = DEFAULT_BASKET_KG_TOLERANCE
): BasketReconciliation {
  const basketCount = nonNegative(baskets);
  const weight = positive(kgPerBasket);
  const kg = nonNegative(actualKg);
  const expectedKg = kgFromBaskets(basketCount, weight);
  const evaluated = basketCount > 0 && weight > 0 && kg > 0;
  const differenceKg = round(expectedKg - kg);
  const tolerance = Number.isFinite(toleranceKg) && toleranceKg >= 0
    ? toleranceKg
    : DEFAULT_BASKET_KG_TOLERANCE;
  return {
    evaluated,
    baskets: round(basketCount),
    kgPerBasket: weight,
    expectedKg,
    actualKg: kg,
    differenceKg,
    toleranceKg: tolerance,
    ok: !evaluated || Math.abs(differenceKg) <= tolerance,
  };
}
