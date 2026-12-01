import {describe, expect, it} from 'vitest';
import {
  GENERIC_MODULE_HELP,
  MODULE_HELP,
  ModuleHelpKey,
  getModuleHelp,
} from './module-help.content';

describe('Contenido de ayuda por módulo', () => {
  it('declara título, resumen y secciones no vacías para cada módulo', () => {
    const keys = Object.keys(MODULE_HELP) as ModuleHelpKey[];
    expect(keys.length).toBeGreaterThan(10);

    for (const key of keys) {
      const content = MODULE_HELP[key];
      expect(content.title, key).not.toBe('');
      expect(content.summary, key).not.toBe('');
      expect(content.sections.length, key).toBeGreaterThan(0);
      for (const section of content.sections) {
        expect(section.title, key).not.toBe('');
        expect(section.bullets.length, key).toBeGreaterThan(0);
        expect(section.bullets.every((bullet) => bullet.trim().length > 0), key).toBe(true);
      }
    }
  });

  it('documenta el simulador de costos sin usar el texto eliminado del encabezado', () => {
    const costing = MODULE_HELP.costing;
    const text = JSON.stringify(costing);
    expect(text).not.toContain('Hoja de Excel');
    expect(text).not.toContain('Hoja Excel');
    expect(text).toContain('Presert');
    expect(text).toContain('estructura de lote guardada más reciente');
    expect(text).toContain('siguiente correlativo guardado');
    expect(text).toContain('costing.canExport');
  });

  it('documenta el formato DM del lote, EXP/producto y la disponibilidad del Paso 2', () => {
    const text = JSON.stringify(MODULE_HELP.production);
    expect(text).toContain('DM26000098');
    expect(text).toContain('correlativo de 6 dígitos');
    expect(text).toContain('EXP');
    expect(text).toContain('producto/sabor');
    expect(text).toContain('se abre automáticamente el Paso 2');
    expect(text).toContain('deshabilitadas');
  });

  it('documenta la carga de histórico ISLR y los soportes #13 sin activar módulos', () => {
    const text = JSON.stringify(MODULE_HELP.fiscal_reference_values);
    expect(text).toContain('ISLR');
    expect(text).toContain('sustraendos');
    expect(text).toContain('Paginación 1 al 99');
    expect(text).toContain('no modifica cálculos');
    expect(text).toContain('régimen ordinario/no SPE está adoptado');
  });

  it('documenta los iconos, la doble fecha y los precios en la ayuda de inventario', () => {
    const text = JSON.stringify(MODULE_HELP.inventory);
    expect(text).toContain('Editar ficha del insumo');
    expect(text).toContain('Ver movimientos del insumo');
    expect(text).toContain('Registrar entrada o ajuste');
    expect(text).toContain('Fijar existencia física (solo bitácora)');
    expect(text).toContain('tooltip');
    expect(text).toContain('fecha del movimiento');
    expect(text).toContain('fecha real de registro');
    expect(text).toContain('Actualizar precios');
    expect(text).toContain('costo base permanece intacto');
    expect(text).toContain('no modifica totales ni exportes');
    expect(text).not.toContain('Preparar producto nuevo');
  });

  it('mantiene la nota operativa del cierre #13 de forma uniforme en todos los módulos que la mencionan', () => {
    const note =
      'El cierre #13 opera con los criterios confirmados y el plan VEN-NIF adoptado; quedan soportes puntuales por cargar en el histórico. No activar SENIAT, v17 fiscal, retenciones ni facturación digital.';
    for (const content of Object.values(MODULE_HELP)) {
      const text = JSON.stringify(content);
      if (text.includes('cierre #13')) expect(text).toContain(note);
    }
  });

  it('usa lenguaje operativo en la ayuda sin la antigua leyenda de borrador o provisional', () => {
    const text = JSON.stringify(MODULE_HELP);
    expect(text).not.toContain('BORRADOR/PRUEBA');
    expect(text).not.toContain('BORRADOR / PRUEBA');
    expect(text).not.toContain('borrador/provisional');
    expect(text).not.toContain('borrador/prueba');
    expect(text).not.toContain('PENDIENTE DE VALIDACIÓN CONTABLE');
    expect(text).toContain('plan VEN-NIF adoptado');
    expect(text).toContain('libros se generan en modo operativo');
  });

  it('no afirma que los asientos operativos se aprueban automáticamente', () => {
    const text = JSON.stringify(MODULE_HELP);

    expect(text).not.toContain('se confirman solos');
    expect(text).not.toContain('asientos automáticos quedan confirmado');
    expect(text).toContain('preaprobación');
    expect(text).toContain('requieren aprobación explícita');
    expect(text).toContain('no suma a saldos, libros ni estados financieros');
  });

  it('devuelve el contenido genérico para claves no registradas', () => {
    expect(getModuleHelp('modulo_inexistente' as ModuleHelpKey)).toBe(GENERIC_MODULE_HELP);
  });
});
