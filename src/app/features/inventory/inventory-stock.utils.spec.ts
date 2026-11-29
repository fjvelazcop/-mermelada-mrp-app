import {describe, expect, it} from 'vitest';
import {InventoryMovement, RawMaterial} from '../../core/models/erp.models';
import {
  buildStockConsolidation,
  filterStockConsolidation,
  validateMovementReference,
} from './inventory-stock.utils';

describe('Validación de referencia de movimientos de inventario', () => {
  it('permite una nota sin factura en una entrada de contado', () => {
    expect(
      validateMovementReference({
        type: 'entrada',
        paymentCondition: 'contado',
        referenceDoc: 'NOTA-0001',
        supplierId: '',
      })
    ).toBe('ok');
  });

  it('exige proveedor y documento en una compra a crédito', () => {
    const base = {
      type: 'entrada' as const,
      paymentCondition: 'credito' as const,
      referenceDoc: 'F-310',
      supplierId: 'PROV-0001',
    };
    expect(validateMovementReference(base)).toBe('ok');
    expect(validateMovementReference({...base, supplierId: ''})).toBe(
      'missing-credit-reference'
    );
    expect(validateMovementReference({...base, referenceDoc: '  '})).toBe(
      'missing-credit-reference'
    );
  });

  it('no aplica la regla a salidas ni ajustes', () => {
    expect(
      validateMovementReference({
        type: 'ajuste_merma',
        paymentCondition: 'credito',
        referenceDoc: '',
        supplierId: '',
      })
    ).toBe('ok');
  });
});

function material(
  id: string,
  code: string,
  name: string,
  category: string,
  currentStock: number,
  unit: RawMaterial['unit'],
  costPerUnit = 1
): RawMaterial {
  return {
    id,
    code,
    name,
    category,
    currentStock,
    minStock: 0,
    unit,
    costPerUnit,
    lastRestockDate: '2026-11-01',
  };
}

function movement(
  id: string,
  materialId: string,
  date: string,
  type: InventoryMovement['type'] = 'entrada'
): InventoryMovement {
  return {
    id,
    materialId,
    materialName: materialId,
    type,
    quantity: 1,
    costPerUnit: 1,
    totalCost: 1,
    exchangeRateUsed: 48.35,
    date,
    performedBy: 'prueba',
  };
}

describe('Consolidado del Reporte Oficial', () => {
  const todayIso = '2026-11-23';
  const categoryLabel = (code: string) => `Etiqueta ${code}`;

  it('consolida el maestro completo aunque existan filtros activos en la tabla', () => {
    const result = buildStockConsolidation({
      materials: [
        material('m1', 'MP-001', 'Almidón', 'aditivo', 10, 'kg'),
        material('m2', 'MP-002', 'Pectina', 'quimico', 2, 'kg'),
        material('m3', 'MP-003', 'Frasco 300g', 'envases', 100, 'unidades', 0.5),
      ],
      movements: [],
      exchangeRate: 48,
      todayIso,
      categoryLabel,
    });

    expect(result.byMaterial).toHaveLength(3);
    expect(result.byGroup.map((group) => group.key)).toEqual(['aditivo', 'quimico', 'envases']);
    expect(result.byGroup[0].label).toBe('Etiqueta aditivo');
  });

  it('convierte gramos a kilos y valora todas las unidades con la tasa vigente', () => {
    const result = buildStockConsolidation({
      materials: [
        material('m1', 'MP-001', 'Azúcar', 'aditivo', 1500, 'g', 2),
        material('m2', 'MP-002', 'Caja 6kg', 'cajas', 20, 'unidades', 5),
      ],
      movements: [],
      exchangeRate: 50,
      todayIso,
      categoryLabel,
    });

    expect(result.byMaterial[0].stockKg).toBe(1.5);
    expect(result.byMaterial[1].stockKg).toBe(0);
    expect(result.byMaterial[0].valueUsd).toBe(3000);
    expect(result.byMaterial[0].valueBs).toBe(150000);
    expect(result.totalKg).toBe(1.5);
    expect(result.totalUsd).toBe(3100);
  });

  it('mantiene la agrupación especial de Guayaba y el último movimiento', () => {
    const result = buildStockConsolidation({
      materials: [
        material('m1', 'MP-FRU-01', 'Guayaba Roja', 'fruta', 8, 'kg', 2),
        material('m2', 'MP-002', 'Otra fruta', 'fruta', 3, 'kg', 1),
      ],
      movements: [
        movement('mv1', 'm1', '2026-11-20'),
        movement('mv2', 'm1', '2026-11-22', 'ajuste_merma'),
      ],
      exchangeRate: 48.35,
      todayIso,
      categoryLabel,
    });

    expect(result.byGroup.map((group) => group.key)).toEqual(['guayaba', 'fruta']);
    expect(result.byGroup[0].label).toBe('Guayaba');
    expect(result.byMaterial[0].lastMovement?.id).toBe('mv2');
    expect(result.byMaterial[0].movementCount).toBe(2);
    expect(result.byMaterial[0].recent).toBe(true);
    expect(result.byMaterial[1].recent).toBe(false);
  });
});

describe('Buscador visual del consolidado', () => {
  const todayIso = '2026-11-23';
  const categories: Record<string, string> = {
    fruta: 'Fruta / Pulpa Natural',
    quimico_2: 'Químico 2',
  };
  const categoryLabel = (code: string) => categories[code] || code;
  const consolidation = buildStockConsolidation({
    materials: [
      material('m1', 'MP-QUI-02', 'Pectina cítrica', 'quimico_2', 2, 'kg'),
      material('m2', 'MP-FRU-01', 'Guayaba roja', 'fruta', 10, 'kg'),
    ],
    movements: [movement('mv1', 'm1', '2026-11-22')],
    exchangeRate: 48,
    todayIso,
    categoryLabel,
  });

  it('encuentra insumos por nombre sin tildes y por código', () => {
    const byName = filterStockConsolidation(consolidation, {
      search: 'pectina citrica',
      categoryLabel,
    });
    expect(byName.byMaterial.map((row) => row.material.code)).toEqual([
      'MP-QUI-02',
    ]);
    expect(byName.byGroup.map((group) => group.key)).toEqual(['quimico_2']);

    const byCode = filterStockConsolidation(consolidation, {
      search: 'mp-fru-01',
      categoryLabel,
    });
    expect(byCode.byMaterial.map((row) => row.material.id)).toEqual(['m2']);
  });

  it('busca por código y por etiqueta de categoría', () => {
    const byCode = filterStockConsolidation(consolidation, {
      search: 'quimico_2',
      categoryLabel,
    });
    const byLabel = filterStockConsolidation(consolidation, {
      search: 'quimico 2',
      categoryLabel,
    });
    expect(byCode.byMaterial).toHaveLength(1);
    expect(byLabel.byMaterial).toHaveLength(1);
    expect(byLabel.byMaterial[0].lastMovement?.id).toBe('mv1');
  });

  it('conserva los totales globales y no altera el consolidado original', () => {
    const filtered = filterStockConsolidation(consolidation, {
      search: 'pectina',
      categoryLabel,
    });
    expect(filtered.totalKg).toBe(consolidation.totalKg);
    expect(filtered.totalUsd).toBe(consolidation.totalUsd);
    expect(filtered.totalBs).toBe(consolidation.totalBs);
    expect(consolidation.byMaterial).toHaveLength(2);
    expect(consolidation.byGroup).toHaveLength(2);

    expect(
      filterStockConsolidation(consolidation, {search: '', categoryLabel})
    ).toBe(consolidation);
  });
});

describe('Presentación y cantidad de insumos no medidos por peso', () => {
  const todayIso = '2026-11-25';
  const categoryLabel = (code: string) => `Etiqueta ${code}`;
  const packaging = [
    material('m1', 'MP-EMP-14', 'Etiqueta Adhesiva Industrial Formato 20kg Guayaba', 'empaque', 921, 'unidades', 0.28),
    material('m2', 'MP-EMP-09', 'Etiqueta Adhesiva Grado Industrial 5kg Guayaba', 'empaque', 0, 'unidades', 0.18),
    {
      ...material('m3', 'MP-EMP-15', 'Frasco 300 g con Tapa para Mermelada', 'envases', 40, 'unidades', 0.5),
      notes: 'Envase para la presentación de 300 gramos',
    },
    material('m4', 'MP-EMP-01', 'Frasco Hexagonal 250g', 'empaque', 380, 'unidades', 0.32),
    material('m5', 'MP-EMP-06', 'Tapa Metálica 82mm Dorada', 'empaque', 150, 'unidades', 0.16),
    material('m6', 'MP-FRU-01', 'Guayaba Roja Criolla', 'fruta', 10, 'kg', 1.25),
  ];
  const consolidation = buildStockConsolidation({
    materials: packaging,
    movements: [],
    exchangeRate: 48,
    todayIso,
    categoryLabel,
  });

  it('infiere la presentación/tamaño desde el nombre del insumo', () => {
    expect(consolidation.byMaterial.map((row) => row.presentationLabel)).toEqual([
      '20 kg',
      '5 kg',
      '300 g',
      '250 g',
      '82 mm',
      'Sin presentación',
    ]);
  });

  it('muestra la cantidad en unidades y deja null la cantidad de los insumos por peso', () => {
    expect(consolidation.byMaterial.map((row) => row.unitQuantity)).toEqual([
      921, 0, 40, 380, 150, null,
    ]);
    expect(consolidation.byMaterial[5].stockKg).toBe(10);
    expect(consolidation.byMaterial[3].stockKg).toBe(0);
  });

  it('conserva el detalle por insumo dentro de cada grupo sin alterar los totales', () => {
    const guayaba = consolidation.byGroup.find((group) => group.key === 'guayaba');
    expect(guayaba?.rows.map((row) => row.material.code)).toEqual([
      'MP-EMP-14',
      'MP-EMP-09',
      'MP-FRU-01',
    ]);
    const empaque = consolidation.byGroup.find((group) => group.key === 'empaque');
    expect(empaque?.rows.map((row) => row.material.code)).toEqual([
      'MP-EMP-01',
      'MP-EMP-06',
    ]);
    expect(consolidation.totalKg).toBe(10);
    expect(consolidation.totalUsd).toBeCloseTo(
      921 * 0.28 + 40 * 0.5 + 380 * 0.32 + 150 * 0.16 + 10 * 1.25,
      2
    );
  });

  it('busca por presentación con y sin espacio sin cambiar los totales globales', () => {
    const withSpace = filterStockConsolidation(consolidation, {
      search: '5 kg',
      categoryLabel,
    });
    const compact = filterStockConsolidation(consolidation, {
      search: '300g',
      categoryLabel,
    });
    expect(withSpace.byMaterial.map((row) => row.material.code)).toEqual(['MP-EMP-09']);
    expect(compact.byMaterial.map((row) => row.material.code)).toEqual(['MP-EMP-15']);
    expect(withSpace.totalKg).toBe(consolidation.totalKg);
    expect(compact.totalUsd).toBe(consolidation.totalUsd);
  });
});
