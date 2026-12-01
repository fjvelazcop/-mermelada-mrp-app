import {describe, expect, it} from 'vitest';
import {
  isCanonicalLotNumber,
  lotCorrelative,
  lotNumberEquals,
  normalizeLotNumber,
  suggestNextLotNumber,
} from './lot-number.utils';

const NOW = new Date('2026-11-28T00:00:00.000Z');
const DATE = '2026-11-28';

describe('lot-number.utils', () => {
  it('convierte el correlativo en el formato de la etiqueta DM26 + 6 dígitos', () => {
    expect(normalizeLotNumber('98', DATE, NOW)).toBe('DM26000098');
    expect(normalizeLotNumber('L-98', DATE, NOW)).toBe('DM26000098');
    expect(normalizeLotNumber('Lote: 98', DATE, NOW)).toBe('DM26000098');
    expect(normalizeLotNumber('26000098', DATE, NOW)).toBe('DM26000098');
  });

  it('es idempotente con códigos completos o parcialmente formateados', () => {
    expect(normalizeLotNumber('DM26000098', DATE, NOW)).toBe('DM26000098');
    expect(normalizeLotNumber('dm2698', DATE, NOW)).toBe('DM26000098');
    expect(normalizeLotNumber('DM26 98', DATE, NOW)).toBe('DM26000098');
    expect(normalizeLotNumber('DM26-000098', DATE, NOW)).toBe('DM26000098');
    expect(isCanonicalLotNumber('98', DATE, NOW)).toBe(true);
  });

  it('deriva el año de la fecha de producción y respeta un prefijo explícito', () => {
    expect(normalizeLotNumber('98', '2025-11-25', NOW)).toBe('DM25000098');
    expect(normalizeLotNumber('DM25000098', '2026-11-28', NOW)).toBe('DM25000098');
    expect(normalizeLotNumber('98', '', NOW)).toBe('DM26000098');
  });

  it('conserva códigos legacy no numéricos', () => {
    expect(normalizeLotNumber('L-GUAY-2610-A', DATE, NOW)).toBe('L-GUAY-2610-A');
    expect(normalizeLotNumber('L-TEST-SHEET-01', DATE, NOW)).toBe('L-TEST-SHEET-01');
  });

  it('extrae el correlativo para etiquetas como «Lote 99»', () => {
    expect(lotCorrelative('DM26000099', DATE, NOW)).toBe(99);
    expect(lotCorrelative('98', DATE, NOW)).toBe(98);
    expect(lotCorrelative('L-GUAY-2610-A', DATE, NOW)).toBe(0);
  });

  it('compara lotes después de normalizarlos', () => {
    expect(lotNumberEquals('98', 'DM26000098', DATE, NOW)).toBe(true);
    expect(lotNumberEquals('98', '99', DATE, NOW)).toBe(false);
  });

  it('sugiere el siguiente correlativo del año sin repetir el más alto', () => {
    const existing = [
      {lotNumber: 'DM26000098', productionDate: DATE},
      {lotNumber: 'DM26000100', productionDate: DATE},
      {lotNumber: 'DM25000999', productionDate: '2025-11-25'},
      {lotNumber: 'L-TEST-SHEET-01', productionDate: DATE},
    ];
    expect(suggestNextLotNumber(existing, DATE, NOW)).toBe('DM26000101');
    expect(suggestNextLotNumber([], DATE, NOW)).toBe('DM26000001');
  });
});
