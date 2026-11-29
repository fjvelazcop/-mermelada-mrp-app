import { AccountingEntry } from '../models/erp.models';

/**
 * Solo un asiento aprobado explícitamente suma a saldos, libros y estados
 * financieros. Borradores (preaprobación) y anulados quedan fuera.
 */
export function isPostedAccountingEntry(
  entry: Pick<AccountingEntry, 'status'>
): boolean {
  return entry.status === 'confirmado';
}

/** Filtra la lista de asientos devuelta por la API a los que están aprobados. */
export function postedAccountingEntries<T extends Pick<AccountingEntry, 'status'>>(
  entries: readonly T[]
): T[] {
  return entries.filter(isPostedAccountingEntry);
}
