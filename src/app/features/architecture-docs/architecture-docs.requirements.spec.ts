import { FISCAL_DECISION_STATUS, FUNCTIONAL_REQUIREMENTS } from './architecture-docs.requirements';

function allRequirementText(): string {
  return FUNCTIONAL_REQUIREMENTS.map(
    (rf) => `${rf.id} ${rf.module} ${rf.description} ${rf.acceptance}`
  ).join('\n');
}

describe('architecture functional requirements', () => {
  it('contiene RF-01 a RF-20 exactamente una vez y en orden', () => {
    const ids = FUNCTIONAL_REQUIREMENTS.map((rf) => rf.id);
    const expected = Array.from({length: 20}, (_, index) => `RF-${String(index + 1).padStart(2, '0')}`);

    expect(ids).toEqual(expected);
    expect(new Set(ids).size).toBe(20);
  });

  it('no reintroduce redacción operativa obsoleta', () => {
    const text = allRequirementText();

    expect(text).not.toContain('BORRADOR/PRUEBA');
    expect(text).not.toContain('BORRADOR #13');
    expect(text).not.toContain('datos de imprenta digital para homologación');
    expect(text).not.toContain('pendiente de validación con contador');
  });

  it('refleja identidad fiscal dinámica y preparación fiscal sin activación', () => {
    const byId = new Map(FUNCTIONAL_REQUIREMENTS.map((rf) => [rf.id, rf]));

    expect(byId.get('RF-08')?.description).toContain('dirección fiscal configurados');
    expect(byId.get('RF-09')?.module).toContain('Preparación Fiscal (sin activación)');
    expect(byId.get('RF-09')?.acceptance).toContain('permanecen desactivados');
    expect(byId.get('RF-10')?.acceptance).toContain('leyenda de pie provienen de Configuración');
  });

  it('exige aprobación explícita para todo asiento contable', () => {
    const byId = new Map(FUNCTIONAL_REQUIREMENTS.map((rf) => [rf.id, rf]));
    const acceptance = byId.get('RF-14')?.acceptance ?? '';

    expect(acceptance).toContain('nacen en `borrador` (preaprobación)');
    expect(acceptance).toContain('no suman a saldos, libros ni estados financieros');
    expect(acceptance).toContain('admin/master');
    expect(allRequirementText()).not.toContain('Los asientos automáticos quedan `confirmado`');
  });

  it('expresa el estado actual de libros, auditoría y paginación', () => {
    const byId = new Map(FUNCTIONAL_REQUIREMENTS.map((rf) => [rf.id, rf]));
    const acceptance = byId.get('RF-16')?.acceptance ?? '';

    expect(acceptance).toContain('VEN-NIF');
    expect(acceptance).toContain('`OPERATIVO`');
    expect(acceptance).toContain('cadena hash está activada');
    expect(acceptance).toContain('1 al 99');
  });

  it('publica las decisiones fiscales vigentes sin activar módulos', () => {
    const text = FISCAL_DECISION_STATUS.map(
      (item) => `${item.concept} ${item.state} ${item.rule}`
    ).join('\n');

    expect(FISCAL_DECISION_STATUS).toHaveLength(6);
    expect(text).toContain('Bs. 43,00');
    expect(text).toContain('16 %');
    expect(text).toContain('IGTF=false');
    expect(text).toContain('ordinario / no SPE');
    expect(text).toContain('Sin módulos fiscales activos');
  });
});
