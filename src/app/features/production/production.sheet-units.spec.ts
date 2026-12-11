import {TestBed} from '@angular/core/testing';
import {describe, expect, it, vi} from 'vitest';
import {ErpApiService} from '../../core/services/erp-api.service';
import {ProductionComponent} from './production';

/**
 * Regresión del Paso 1: el campo «Unidades por presentación» debe escribir
 * únicamente en la marmita activa y reflejarse en la matriz y en la columna
 * «Cant. obtenida / por presentación». Con varias presentaciones cada valor
 * cae en su propia celda y el total de la marmita es la suma.
 */
function createApiStub() {
  return {
    currentRole: () => 'admin',
    isMaster: () => false,
    isSupervisorPlanta: () => false,
    presentationTypes: () => [],
    rawMaterials: () => [],
    recipes: () => [],
    productionOrders: () => [],
    lotStructures: () => [],
    salesOrders: () => [],
    exchangeRates: () => ({ currentUsd: 0 }),
    hasPermission: () => true,
    showToast: vi.fn(),
    refreshLotStructures: vi.fn().mockResolvedValue([]),
  };
}

async function createStructureSheet() {
  const api = createApiStub();
  await TestBed.configureTestingModule({
    providers: [{ provide: ErpApiService, useValue: api }],
  });
  // Se instancia sin renderizar la plantilla: el objetivo es validar la lógica
  // de los FormArray/FormControl que alimentan ambos bloques de la vista.
  const component = TestBed.runInInjectionContext(
    () => new ProductionComponent()
  );
  await component.openNewLotStructure();
  component.setSheetMarmitaCount(2);
  return { component, api };
}

function cellUnits(
  component: ProductionComponent,
  marmitaIndex: number,
  presentationIndex: number
): number {
  return (
    component.sheetMarmitas
      .at(marmitaIndex)
      .controls.presentationUnits.at(presentationIndex)?.controls.units
      .value ?? 0
  );
}

describe('ProductionComponent — unidades por presentación en Paso 1', () => {
  it('escribe solo en la marmita activa y actualiza Cant. obtenida', async () => {
    const { component } = await createStructureSheet();
    expect(component.sheetPresentations.length).toBe(1);
    expect(component.hasMultiplePresentations()).toBe(false);

    component.setActiveSheetMarmita(2);
    component.setSheetCellUnitsForActiveMarmita(0, 12);

    expect(cellUnits(component, 0, 0)).toBe(0);
    expect(cellUnits(component, 1, 0)).toBe(12);
    expect(
      component.sheetMarmitas.at(1).controls.obtainedUnits.value
    ).toBe(12);

    const matrix = component.sheetMatrix();
    expect(matrix.marmitas[0].units).toBe(0);
    expect(matrix.marmitas[1].units).toBe(12);
    expect(component.sheetPresentationRows()[0].units).toBe(12);

    // Cambiar de marmita activa muestra el valor de esa marmita.
    component.setActiveSheetMarmita(1);
    expect(component.sheetCellUnits(1, 0)).toBe(0);
    component.setSheetCellUnitsForActiveMarmita(0, 5);
    expect(cellUnits(component, 0, 0)).toBe(5);
    expect(cellUnits(component, 1, 0)).toBe(12);
    expect(component.sheetCellUnits(2, 0)).toBe(12);
  });

  it('con varias presentaciones llena la celda correspondiente y suma el total de la marmita', async () => {
    const { component } = await createStructureSheet();
    component.addSheetPresentation();
    expect(component.sheetPresentations.length).toBe(2);
    expect(component.hasMultiplePresentations()).toBe(true);

    component.setActiveSheetMarmita(2);
    component.setSheetCellUnitsForActiveMarmita(0, 10);
    component.setSheetCellUnitsForActiveMarmita(1, 4);

    expect(cellUnits(component, 1, 0)).toBe(10);
    expect(cellUnits(component, 1, 1)).toBe(4);
    expect(
      component.sheetMarmitas.at(1).controls.obtainedUnits.value
    ).toBe(14);

    const matrix = component.sheetMatrix();
    expect(matrix.marmitas[0].units).toBe(0);
    expect(matrix.marmitas[0].cells.map((cell) => cell.units)).toEqual([0, 0]);
    expect(matrix.marmitas[1].units).toBe(14);
    expect(matrix.marmitas[1].cells.map((cell) => cell.units)).toEqual([
      10, 4,
    ]);
    expect(component.sheetPresentationRows().map((line) => line.units)).toEqual([
      10, 4,
    ]);
    expect(
      component.sheetPresentationUnitsByMarmita(0).map((entry) => entry.units)
    ).toEqual([0, 10]);

    // Una captura en otra marmita no altera la anterior.
    component.setActiveSheetMarmita(1);
    component.setSheetCellUnitsForActiveMarmita(0, 3);
    expect(cellUnits(component, 0, 0)).toBe(3);
    expect(cellUnits(component, 0, 1)).toBe(0);
    expect(cellUnits(component, 1, 0)).toBe(10);
    expect(cellUnits(component, 1, 1)).toBe(4);
    expect(
      component.sheetPresentationRows().map((line) => line.units)
    ).toEqual([13, 4]);
  });

  it('conserva las celdas enlazadas al editar presentaciones (matriz y Cant. obtenida)', async () => {
    const { component } = await createStructureSheet();
    component.addSheetPresentation();
    component.setActiveSheetMarmita(1);
    component.setSheetCellUnitsForActiveMarmita(0, 10);
    component.setSheetCellUnitsForActiveMarmita(1, 4);

    const row = component.sheetMarmitas.at(0);
    const firstCell = row.controls.presentationUnits.at(0);
    const secondCell = row.controls.presentationUnits.at(1);

    // Editar la presentación dispara syncPresentationUnits (presentations
    // valueChanges). Antes reconstruía los FormGroup y dejaba desconectados la
    // matriz y «Cant. obtenida / por presentación».
    component.sheetPresentations.at(1).controls.presentationKg.setValue(25);

    expect(row.controls.presentationUnits.at(0)).toBe(firstCell);
    expect(row.controls.presentationUnits.at(1)).toBe(secondCell);
    expect(cellUnits(component, 0, 0)).toBe(10);
    expect(cellUnits(component, 0, 1)).toBe(4);
    expect(row.controls.obtainedUnits.value).toBe(14);

    // Agregar una tercera presentación tampoco reemplaza las celdas previas y
    // la celda nueva se escribe en la marmita activa.
    component.addSheetPresentation();
    expect(row.controls.presentationUnits.at(0)).toBe(firstCell);
    expect(row.controls.presentationUnits.at(1)).toBe(secondCell);
    component.setSheetCellUnitsForActiveMarmita(2, 3);
    expect(cellUnits(component, 0, 2)).toBe(3);
    expect(row.controls.obtainedUnits.value).toBe(17);
    expect(component.sheetMatrix().marmitas[0].cells.map((cell) => cell.units)).toEqual([
      10, 4, 3,
    ]);
  });
});
