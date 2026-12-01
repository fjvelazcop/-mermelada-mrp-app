import {
  DEFAULT_BASKET_KG_TOLERANCE,
  basketsFromKg,
  formatMaterialPresentationUnit,
  kgFromBaskets,
  kgPerBasketFromTotals,
  reconcileBasketKg,
} from './basket-quantity.utils';

describe('basket quantity utilities', () => {
  it('deriva cestas y kilos con el peso de la cesta', () => {
    expect(basketsFromKg(1806.6, 29.62)).toBe(61);
    expect(kgFromBaskets(61, 29.62)).toBe(1806.82);
    expect(basketsFromKg(905.3, 28.29)).toBe(32);
  });

  it('deriva el peso por cesta desde kilos y cestas capturadas', () => {
    expect(kgPerBasketFromTotals(1806.6, 61)).toBe(29.62);
    expect(kgPerBasketFromTotals(1806.6, 0)).toBe(0);
    expect(kgPerBasketFromTotals(-10, 61)).toBe(0);
  });

  it('devuelve cero cuando falta el peso o la cantidad', () => {
    expect(basketsFromKg(100, 0)).toBe(0);
    expect(basketsFromKg(-100, 20)).toBe(0);
    expect(kgFromBaskets(0, 29.62)).toBe(0);
    expect(kgFromBaskets(-3, 29.62)).toBe(0);
  });

  it('acepta la diferencia de redondeo del ejemplo de 61 cestas', () => {
    const result = reconcileBasketKg(61, 29.62, 1806.6);

    expect(result.evaluated).toBe(true);
    expect(result.expectedKg).toBe(1806.82);
    expect(result.actualKg).toBe(1806.6);
    expect(result.differenceKg).toBe(0.22);
    expect(result.ok).toBe(true);
    expect(result.toleranceKg).toBe(DEFAULT_BASKET_KG_TOLERANCE);
  });

  it('avisa cuando la diferencia supera la tolerancia', () => {
    const result = reconcileBasketKg(61, 29.62, 1700, 0.5);

    expect(result.ok).toBe(false);
    expect(result.differenceKg).toBe(106.82);
  });

  it('no evalúa cuando falta captura y respeta una tolerancia explícita', () => {
    expect(reconcileBasketKg(0, 29.62, 1806.6).evaluated).toBe(false);
    expect(reconcileBasketKg(61, 29.62, 1806.6, 0).ok).toBe(false);
    expect(reconcileBasketKg(61, 29.62, 1806.82, 0).ok).toBe(true);
  });

  it('deriva la etiqueta de presentación al cambiar el peso', () => {
    expect(formatMaterialPresentationUnit('rm-1', 29.62)).toBe('cesta (~29.62 kg)');
    expect(formatMaterialPresentationUnit('rm-2', 50)).toBe('saco (50 kg)');
    expect(formatMaterialPresentationUnit('rm-6', 1)).toBe('litro');
  });
});
