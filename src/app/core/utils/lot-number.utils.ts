/**
 * Canonical production lot numbers used on the container label.
 *
 * The physical label uses `LOTE: DM26000098`: `DM` + two-digit year from the
 * production date + a six-digit correlative. Operators may type only the
 * correlative (`98`) or an already formatted code; both normalize to the same
 * value so structures, production orders and labels stay consistent.
 */
const LOT_PREFIX = 'DM';
const CORRELATIVE_DIGITS = 6;

/** Two-digit year derived from the production date, with a safe fallback. */
export function lotYearFromDate(productionDate?: string, now = new Date()): string {
  const fromProductionDate = /^(\d{4})-\d{2}-\d{2}/.exec(productionDate || '');
  const year = fromProductionDate ? fromProductionDate[1] : String(now.getFullYear());
  return year.slice(-2).padStart(2, '0');
}

/**
 * Normalize an operator-entered lot number.
 *
 * - `98`, `L-98`, `Lote 98` -> `DM26` + `000098`
 * - `DM2698`, `dm26 98`, `DM26-000098` -> `DM26000098`
 * - Legacy non-numeric codes (`L-GUAY-2610-A`) are preserved unchanged.
 */
export function normalizeLotNumber(
  value: string | null | undefined,
  productionDate?: string,
  now = new Date()
): string {
  const cleaned = String(value ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/^LOTE:?/, '');
  if (!cleaned) return '';

  const compact = cleaned.replace(/[-_]/g, '');
  const canonical = /^DM(\d{2})(\d{1,6})$/.exec(compact);
  if (canonical) {
    return `${LOT_PREFIX}${canonical[1]}${canonical[2].padStart(CORRELATIVE_DIGITS, '0')}`;
  }

  // Eight digits already carry year + correlative (e.g. `26000098`).
  const yearAndCorrelative = /^(\d{8})$/.exec(compact);
  if (yearAndCorrelative) {
    const digits = yearAndCorrelative[1];
    return `${LOT_PREFIX}${digits.slice(0, 2)}${digits
      .slice(2)
      .padStart(CORRELATIVE_DIGITS, '0')}`;
  }

  const correlative = /^(?:L-?)?(\d{1,6})$/.exec(compact);
  if (correlative) {
    const year = lotYearFromDate(productionDate, now);
    return `${LOT_PREFIX}${year}${correlative[1].padStart(CORRELATIVE_DIGITS, '0')}`;
  }

  // Keep legacy alphanumeric codes exactly as typed (uppercase, trimmed).
  return cleaned;
}

/** True when the value already follows the physical-label format. */
export function isCanonicalLotNumber(
  value: string | null | undefined,
  productionDate?: string,
  now = new Date()
): boolean {
  return /^DM\d{2}\d{6}$/.test(normalizeLotNumber(value, productionDate, now));
}

/** Correlative of a canonical lot, e.g. `DM26000099` -> `99`. */
export function lotCorrelative(
  value: string | null | undefined,
  productionDate?: string,
  now = new Date()
): number {
  const normalized = normalizeLotNumber(value, productionDate, now);
  const match = new RegExp(`^DM\\d{2}(\\d{${CORRELATIVE_DIGITS}})$`).exec(normalized);
  return match ? Number(match[1]) : 0;
}

/** Compare two operator values after canonical normalization. */
export function lotNumberEquals(
  left: string | null | undefined,
  right: string | null | undefined,
  productionDate?: string,
  now = new Date()
): boolean {
  return (
    normalizeLotNumber(left, productionDate, now) ===
    normalizeLotNumber(right, productionDate, now)
  );
}

/**
 * Suggest the next correlative for the production-date year, avoiding random
 * suffixes and reusing the highest number already present in structures/orders.
 */
export function suggestNextLotNumber(
  existing: { lotNumber: string; productionDate?: string }[],
  productionDate: string,
  now = new Date()
): string {
  const year = lotYearFromDate(productionDate, now);
  let highest = 0;
  for (const entry of existing) {
    const normalized = normalizeLotNumber(
      entry.lotNumber,
      entry.productionDate || productionDate,
      now
    );
    const match = new RegExp(`^DM${year}(\\d{${CORRELATIVE_DIGITS}})$`).exec(normalized);
    if (match) highest = Math.max(highest, Number(match[1]));
  }
  return `${LOT_PREFIX}${year}${String(highest + 1).padStart(CORRELATIVE_DIGITS, '0')}`;
}
