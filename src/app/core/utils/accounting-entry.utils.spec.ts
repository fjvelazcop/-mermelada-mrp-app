import { AccountingEntryStatus } from '../models/erp.models';
import {
  isPostedAccountingEntry,
  postedAccountingEntries,
} from './accounting-entry.utils';

describe('utilidades de asientos contables', () => {
  it('solo considera aprobado el estado confirmado', () => {
    expect(isPostedAccountingEntry({status: 'borrador'})).toBe(false);
    expect(isPostedAccountingEntry({status: 'anulado'})).toBe(false);
    expect(isPostedAccountingEntry({status: 'confirmado'})).toBe(true);
  });

  it('excluye borradores y anulados del total contable', () => {
    const entries = [
      {id: 'a', status: 'borrador' as AccountingEntryStatus, totalDebit: 10},
      {id: 'b', status: 'confirmado' as AccountingEntryStatus, totalDebit: 20},
      {id: 'c', status: 'anulado' as AccountingEntryStatus, totalDebit: 30},
    ];

    expect(postedAccountingEntries(entries).map((entry) => entry.id)).toEqual(['b']);
    expect(
      postedAccountingEntries(entries).reduce((sum, entry) => sum + entry.totalDebit, 0)
    ).toBe(20);
  });
});
