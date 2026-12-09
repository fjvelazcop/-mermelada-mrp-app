import {describe, expect, it} from 'vitest';
import {
  getPackagingSpecs,
  resolvePackagingMaterials,
  calculatePackagingUnitCostPure,
  MANUAL_SHEET_PACKAGING_SPECS,
} from './manual-sheet-packaging';

const allMaterials = [
  {id: 'rm-6', code: 'MP-EMP-01', name: 'Frasco de Vidrio Hexagonal 250g', costPerUnit: 0.32},
  {id: 'rm-7', code: 'MP-EMP-02', name: 'Tapa Metálica Twist-Off 58mm', costPerUnit: 0.09},
  {id: 'rm-8', code: 'MP-EMP-03', name: 'Frasco de Vidrio Cilíndrico 1000g', costPerUnit: 0.68},
  {id: 'rm-9', code: 'MP-EMP-04', name: 'Tapa Metálica Twist-Off 82mm', costPerUnit: 0.16},
  {id: 'rm-10', code: 'MP-EMP-05', name: 'Etiqueta Adhesiva Laminada Mermelada Guayaba 250g', costPerUnit: 0.08},
  {id: 'rm-11', code: 'MP-EMP-06', name: 'Etiqueta Adhesiva Mermelada Guayaba 1000g', costPerUnit: 0.12},
  {id: 'rm-13', code: 'MP-EMP-08', name: 'Galón Plástico HDPE 5kg con Tapa', costPerUnit: 1.45},
  {id: 'rm-14', code: 'MP-EMP-09', name: 'Etiqueta Adhesiva Grado Industrial 5kg', costPerUnit: 0.18},
  {id: 'rm-15', code: 'MP-EMP-10', name: 'Balde Plástico Industrial 15kg con Tapa', costPerUnit: 3.8},
  {id: 'rm-16', code: 'MP-EMP-11', name: 'Etiqueta Adhesiva Franja Industrial 15kg', costPerUnit: 0.25},
  {id: 'rm-17', code: 'MP-EMP-12', name: 'Pote Plástico Industrial 20kg con Aro', costPerUnit: 5.28},
  {id: 'rm-18', code: 'MP-EMP-13', name: 'Caja Master Cartón Reforzado 20kg', costPerUnit: 3.37},
  {id: 'rm-19', code: 'MP-EMP-14', name: 'Etiqueta Adhesiva Industrial Formato 20k', costPerUnit: 0.28},
  {id: 'rm-22', code: 'MP-EMP-15', name: 'Frasco 300 g con Tapa para Mermelada', costPerUnit: 0.34},
  {id: 'rm-23', code: 'MP-EMP-16', name: 'Caja de Cartón 6 kg con Bolsa Interna', costPerUnit: 1.35},
  {id: 'rm-24', code: 'MP-EMP-17', name: 'Etiqueta Adhesiva Mermelada Guayaba 300g', costPerUnit: 0.09},
  {id: 'rm-25', code: 'MP-EMP-18', name: 'Etiqueta Adhesiva Mermelada Guayaba 6kg', costPerUnit: 0.14},
];

describe('MANUAL_SHEET_PACKAGING_SPECS', () => {
  it('debe tener definiciones para todas las presentaciones conocidas', () => {
    const presentations = [
      'pequena_250g',
      'pequena_300g',
      'grande_1000g',
      'galon_5kg',
      'balde_15kg',
      'pote_20kg',
      'caja_20kg',
      'caja_6kg',
    ];
    for (const pres of presentations) {
      expect(MANUAL_SHEET_PACKAGING_SPECS[pres]).toBeDefined();
    }
  });

  it('pequeña_250g debe devolver envase, tapa y etiqueta', () => {
    const specs = MANUAL_SHEET_PACKAGING_SPECS['pequena_250g'];
    expect(specs).toHaveLength(3);
    expect(specs.some(s => s.kind === 'envase')).toBe(true);
    expect(specs.some(s => s.kind === 'tapa')).toBe(true);
    expect(specs.some(s => s.kind === 'etiqueta')).toBe(true);
  });

  it('pequeña_300g debe devolver envase y etiqueta (sin tapa duplicada)', () => {
    const specs = MANUAL_SHEET_PACKAGING_SPECS['pequena_300g'];
    expect(specs).toHaveLength(2);
    expect(specs.some(s => s.kind === 'envase')).toBe(true);
    expect(specs.some(s => s.kind === 'etiqueta')).toBe(true);
    expect(specs.some(s => s.kind === 'tapa')).toBe(false);
  });

  it('grande_1000g debe devolver envase, tapa y etiqueta', () => {
    const specs = MANUAL_SHEET_PACKAGING_SPECS['grande_1000g'];
    expect(specs).toHaveLength(3);
    expect(specs.some(s => s.kind === 'envase')).toBe(true);
    expect(specs.some(s => s.kind === 'tapa')).toBe(true);
    expect(specs.some(s => s.kind === 'etiqueta')).toBe(true);
  });

  it('galon_5kg debe devolver envase y etiqueta', () => {
    const specs = MANUAL_SHEET_PACKAGING_SPECS['galon_5kg'];
    expect(specs).toHaveLength(2);
    expect(specs.some(s => s.kind === 'envase')).toBe(true);
    expect(specs.some(s => s.kind === 'etiqueta')).toBe(true);
    expect(specs.some(s => s.kind === 'tapa')).toBe(false);
  });

  it('balde_15kg debe devolver envase y etiqueta', () => {
    const specs = MANUAL_SHEET_PACKAGING_SPECS['balde_15kg'];
    expect(specs).toHaveLength(2);
    expect(specs.some(s => s.kind === 'envase')).toBe(true);
    expect(specs.some(s => s.kind === 'etiqueta')).toBe(true);
    expect(specs.some(s => s.kind === 'tapa')).toBe(false);
  });

  it('pote_20kg debe devolver envase y etiqueta', () => {
    const specs = MANUAL_SHEET_PACKAGING_SPECS['pote_20kg'];
    expect(specs).toHaveLength(2);
    expect(specs.some(s => s.kind === 'envase')).toBe(true);
    expect(specs.some(s => s.kind === 'etiqueta')).toBe(true);
    expect(specs.some(s => s.kind === 'tapa')).toBe(false);
  });

  it('caja_20kg debe devolver envase y etiqueta (compartida con pote)', () => {
    const specs = MANUAL_SHEET_PACKAGING_SPECS['caja_20kg'];
    expect(specs).toHaveLength(2);
    expect(specs.some(s => s.kind === 'envase')).toBe(true);
    expect(specs.some(s => s.kind === 'etiqueta')).toBe(true);
    // rm-19 es la etiqueta compartida entre pote y caja
    expect(specs.some(s => s.ids.includes('rm-19'))).toBe(true);
  });

  it('caja_6kg debe devolver envase y etiqueta nueva', () => {
    const specs = MANUAL_SHEET_PACKAGING_SPECS['caja_6kg'];
    expect(specs).toHaveLength(2);
    expect(specs.some(s => s.kind === 'envase')).toBe(true);
    expect(specs.some(s => s.kind === 'etiqueta')).toBe(true);
    expect(specs.some(s => s.ids.includes('rm-25'))).toBe(true);
  });

  it('otra debe devolver lista vacía', () => {
    const specs = MANUAL_SHEET_PACKAGING_SPECS['otra'];
    expect(specs).toEqual([]);
  });
});

describe('getPackagingSpecs', () => {
  it('devuelve specs para presentación conocida', () => {
    const specs = getPackagingSpecs('pequena_250g');
    expect(specs).toHaveLength(3);
  });

  it('devuelve array vacío para presentación desconocida', () => {
    const specs = getPackagingSpecs('inexistente');
    expect(specs).toEqual([]);
  });

  it('devuelve array vacío para otra', () => {
    const specs = getPackagingSpecs('otra');
    expect(specs).toEqual([]);
  });
});

describe('resolvePackagingMaterials', () => {
  it('resuelve todos los materiales para 250g', () => {
    const resolved = resolvePackagingMaterials(allMaterials, 'pequena_250g');
    expect(resolved.envase?.id).toBe('rm-6');
    expect(resolved.tapa?.id).toBe('rm-7');
    expect(resolved.etiqueta?.id).toBe('rm-10');
  });

  it('resuelve envase y etiqueta para 300g (sin tapa)', () => {
    const resolved = resolvePackagingMaterials(allMaterials, 'pequena_300g');
    expect(resolved.envase?.id).toBe('rm-22');
    expect(resolved.etiqueta?.id).toBe('rm-24');
    expect(resolved.tapa).toBeUndefined();
  });

  it('resuelve todos los materiales para 1000g', () => {
    const resolved = resolvePackagingMaterials(allMaterials, 'grande_1000g');
    expect(resolved.envase?.id).toBe('rm-8');
    expect(resolved.tapa?.id).toBe('rm-9');
    expect(resolved.etiqueta?.id).toBe('rm-11');
  });

  it('resuelve galón con etiqueta', () => {
    const resolved = resolvePackagingMaterials(allMaterials, 'galon_5kg');
    expect(resolved.envase?.id).toBe('rm-13');
    expect(resolved.etiqueta?.id).toBe('rm-14');
    expect(resolved.tapa).toBeUndefined();
  });

  it('resuelve balde con etiqueta', () => {
    const resolved = resolvePackagingMaterials(allMaterials, 'balde_15kg');
    expect(resolved.envase?.id).toBe('rm-15');
    expect(resolved.etiqueta?.id).toBe('rm-16');
    expect(resolved.tapa).toBeUndefined();
  });

  it('resuelve pote con etiqueta', () => {
    const resolved = resolvePackagingMaterials(allMaterials, 'pote_20kg');
    expect(resolved.envase?.id).toBe('rm-17');
    expect(resolved.etiqueta?.id).toBe('rm-19');
    expect(resolved.tapa).toBeUndefined();
  });

  it('resuelve caja 20kg con etiqueta compartida rm-19', () => {
    const resolved = resolvePackagingMaterials(allMaterials, 'caja_20kg');
    expect(resolved.envase?.id).toBe('rm-18');
    expect(resolved.etiqueta?.id).toBe('rm-19');
    // Tanto pote como caja deben encontrar rm-19
    expect(resolved.etiqueta).toBeDefined();
  });

  it('resuelve caja 6kg con etiqueta rm-25', () => {
    const resolved = resolvePackagingMaterials(allMaterials, 'caja_6kg');
    expect(resolved.envase?.id).toBe('rm-23');
    expect(resolved.etiqueta?.id).toBe('rm-25');
    expect(resolved.tapa).toBeUndefined();
  });

  it('devuelve undefined para presentación otra', () => {
    const resolved = resolvePackagingMaterials(allMaterials, 'otra');
    expect(resolved.envase).toBeUndefined();
    expect(resolved.tapa).toBeUndefined();
    expect(resolved.etiqueta).toBeUndefined();
  });
});

describe('calculatePackagingUnitCostPure', () => {
  it('calcula costo total para 250g (rm-6 0.32 + rm-7 0.09 + rm-10 0.08 = 0.49)', () => {
    const cost = calculatePackagingUnitCostPure(allMaterials, 'pequena_250g');
    expect(cost).toBeCloseTo(0.49);
  });

  it('calcula costo total para 300g (rm-22 0.34 + rm-24 0.09 = 0.43)', () => {
    const cost = calculatePackagingUnitCostPure(allMaterials, 'pequena_300g');
    expect(cost).toBeCloseTo(0.43);
  });

  it('calcula costo total para 1000g (rm-8 0.68 + rm-9 0.16 + rm-11 0.12 = 0.96)', () => {
    const cost = calculatePackagingUnitCostPure(allMaterials, 'grande_1000g');
    expect(cost).toBeCloseTo(0.96);
  });

  it('calcula costo total para galón (rm-13 1.45 + rm-14 0.18 = 1.63)', () => {
    const cost = calculatePackagingUnitCostPure(allMaterials, 'galon_5kg');
    expect(cost).toBeCloseTo(1.63);
  });

  it('calcula costo total para balde (rm-15 3.8 + rm-16 0.25 = 4.05)', () => {
    const cost = calculatePackagingUnitCostPure(allMaterials, 'balde_15kg');
    expect(cost).toBeCloseTo(4.05);
  });

  it('calcula costo total para pote (rm-17 5.28 + rm-19 0.28 = 5.56)', () => {
    const cost = calculatePackagingUnitCostPure(allMaterials, 'pote_20kg');
    expect(cost).toBeCloseTo(5.56);
  });

  it('calcula costo total para caja 20kg (rm-18 3.37 + rm-19 0.28 = 3.65)', () => {
    const cost = calculatePackagingUnitCostPure(allMaterials, 'caja_20kg');
    expect(cost).toBeCloseTo(3.65);
  });

  it('calcula costo total para caja 6kg (rm-23 1.35 + rm-25 0.14 = 1.49)', () => {
    const cost = calculatePackagingUnitCostPure(allMaterials, 'caja_6kg');
    expect(cost).toBeCloseTo(1.49);
  });

  it('devuelve 0 para presentación otra', () => {
    const cost = calculatePackagingUnitCostPure(allMaterials, 'otra');
    expect(cost).toBe(0);
  });
});