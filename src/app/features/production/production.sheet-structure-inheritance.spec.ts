import {TestBed} from '@angular/core/testing';
import {describe, expect, it, vi} from 'vitest';
import type {ProductionLotStructure} from '../../core/models/erp.models';
import {ErpApiService} from '../../core/services/erp-api.service';
import {ProductionComponent} from './production';

/**
 * Regresión del flujo Paso 1 → Paso 2: los kilos totales capturados (por
 * ejemplo 375 kg) no se recalculan al escribir insumos, y la estructura
 * guardada se hereda exactamente como quedó registrada.
 */
const savedStructure: ProductionLotStructure = {
  id: 'struct-375',
  lotNumber: 'DM26000101',
  productionDate: '2026-01-10',
  productName: 'GUAYABA',
  expirationDate: '2027-01-10',
  commitmentReference: 'Compromiso 101',
  operatorNotes: 'Notas de cocción',
  ingredientMaterialIds: {starchKg: 'rm-2', chemicalG: 'rm-5', acidG: 'rm-6'},
  marmitas: [
    {
      number: 1,
      basketsBase: 10,
      guavaKg: 200,
      sugarKg: 50,
      starchKg: 3,
      chemicalG: 2,
      acidG: 1,
      waterGasOil: 4,
      finishedAt: '08:30',
      obtainedUnits: 18,
      totalKg: 375,
      reprocess: false,
      presentationUnits: [{presentationId: 'pres-1', units: 18}],
    },
    {
      number: 2,
      basketsBase: 11,
      guavaKg: 210,
      sugarKg: 55,
      starchKg: 4,
      chemicalG: 3,
      acidG: 2,
      waterGasOil: 5,
      finishedAt: '09:45',
      obtainedUnits: 17,
      totalKg: 375,
      reprocess: true,
      presentationUnits: [{presentationId: 'pres-1', units: 17}],
    },
  ],
  packaging: {
    presentationKg: 20,
    kgPerBasket: 20,
    cunetes: 35,
    cajas: 0,
    cuneteUnitRate: 0,
    cajaUnitRate: 0,
    cunetePackagingUnitCost: 0,
    cajaPackagingUnitCost: 0,
    rendimiento: 88.6,
    presentations: [
      {
        id: 'pres-1',
        label: 'Cuñete 20 kg',
        presentation: 'pote_20kg',
        presentationCode: 'pote_20kg',
        presentationKg: 20,
        units: 35,
      },
    ],
  },
  status: 'activa',
  createdAt: '2026-01-10T08:00:00.000Z',
};

function createApiStub(structures: ProductionLotStructure[] = []) {
  return {
    currentRole: () => 'admin',
    isMaster: () => false,
    isSupervisorPlanta: () => false,
    presentationTypes: () => [],
    rawMaterials: () => [],
    recipes: () => [],
    productionOrders: () => [],
    lotStructures: () => structures,
    salesOrders: () => [],
    exchangeRates: () => ({currentUsd: 0}),
    hasPermission: () => true,
    showToast: vi.fn(),
    refreshLotStructures: vi.fn().mockResolvedValue(structures),
  };
}

async function createComponent(structures: ProductionLotStructure[] = []) {
  const api = createApiStub(structures);
  await TestBed.configureTestingModule({
    providers: [{provide: ErpApiService, useValue: api}],
  });
  return TestBed.runInInjectionContext(() => new ProductionComponent());
}

describe('Producción — kilos totales y herencia de estructura', () => {
  it('no sobrescribe Kilos totales al capturar insumos en ninguna marmita (Paso 1)', async () => {
    const component = await createComponent();
    await component.openNewLotStructure();
    component.setSheetMarmitaCount(2);

    for (const marmita of [1, 2]) {
      const row = component.sheetMarmitas.at(marmita - 1);
      expect(row).toBeTruthy();
      row!.controls.totalKg.setValue(375, {emitEvent: false});
      row!.controls.guavaKg.setValue(200 + marmita);
      row!.controls.sugarKg.setValue(50 + marmita);
      row!.controls.starchKg.setValue(3);
      row!.controls.chemicalG.setValue(2);
      row!.controls.acidG.setValue(1);
      expect(row!.controls.totalKg.value).toBe(375);
    }

    expect(
      component.sheetMarmitas.controls.map((row) => row.controls.totalKg.value)
    ).toEqual([375, 375]);
    expect(component.sheetTotals().totalKg).toBe(750);
  });

  it('hereda la estructura guardada exactamente y mantiene solo lectura en Paso 2', async () => {
    const component = await createComponent([savedStructure]);
    component.onLotStructureSelected(savedStructure.id);

    const rows = component.sheetMarmitas.controls;
    expect(rows.length).toBe(savedStructure.marmitas.length);
    savedStructure.marmitas.forEach((saved, index) => {
      const row = rows[index];
      expect(row.getRawValue()).toMatchObject({
        ...saved,
        presentationUnits: saved.presentationUnits,
      });
      expect(row.controls.totalKg.value).toBe(375);
    });

    const form = component.manualSheetForm.getRawValue();
    expect(form.lotNumber).toBe(savedStructure.lotNumber);
    expect(form.productionDate).toBe(savedStructure.productionDate);
    expect(form.productName).toBe(savedStructure.productName);
    expect(form.expirationDate).toBe(savedStructure.expirationDate);
    expect(form.commitmentReference).toBe(savedStructure.commitmentReference);
    expect(form.operatorNotes).toBe(savedStructure.operatorNotes);
    expect(form.ingredientMaterialIds).toEqual(savedStructure.ingredientMaterialIds);
    expect(form.packaging.rendimiento).toBe(savedStructure.packaging.rendimiento);
    expect(form.packaging.presentationKg).toBe(savedStructure.packaging.presentationKg);
    expect(form.packaging.kgPerBasket).toBe(savedStructure.packaging.kgPerBasket);

    expect(component.isSheetStructureLocked()).toBe(true);
    expect(component.manualSheetForm.controls.marmitas.disabled).toBe(true);
    expect(component.manualSheetForm.controls.packaging.disabled).toBe(true);
    expect(component.manualSheetForm.controls.productionDate.enabled).toBe(true);
    expect(component.manualSheetForm.controls.operatorNotes.enabled).toBe(true);

    component.onSheetProductionDateChange('2026-02-05');
    expect(component.manualSheetForm.controls.expirationDate.value).toBe('2027-02-05');
    expect(
      component.sheetMarmitas.controls.map((row) => row.controls.totalKg.value)
    ).toEqual([375, 375]);
  });
});
