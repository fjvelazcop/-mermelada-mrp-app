import {ChangeDetectionStrategy, Component, inject, signal, computed} from '@angular/core';
import {ReactiveFormsModule, FormGroup, FormControl, FormArray, AbstractControl, Validators} from '@angular/forms';
import {DecimalPipe} from '@angular/common';
import {MatIconModule} from '@angular/material/icon';
import {ModuleHelpComponent} from '../../shared/components/module-help/module-help';
import {ErpApiService} from '../../core/services/erp-api.service';
import {
  RecipeBOM,
  ProductionMarmitaSheetRow,
  ProductionLotStructure,
  ProductionOrder,
  ProductionSheetPresentationLine,
  PresentationType,
  UnitOfMeasure,
  presentationTypeForCode,
  DEFAULT_PRESENTATION_TYPES,
  MIN_MANUAL_SHEET_MARMITAS,
  MAX_MANUAL_SHEET_MARMITAS,
} from '../../core/models/erp.models';
import {
  resolveManualSheetIngredientMaterial,
  normalizeManualSheetIngredientQuantity,
  type ManualSheetIngredientKey,
  type ManualSheetIngredientMaterialIds,
} from '../../core/utils/manual-sheet-ingredients';
import {
  calculatePackagingUnitCostPure,
} from '../../core/utils/manual-sheet-packaging';
import {
  isCanonicalLotNumber,
  normalizeLotNumber,
  suggestNextLotNumber,
} from '../../core/utils/lot-number.utils';
import {VeCurrencyPipe, formatVeNumber} from '../../core/pipes/ve-currency.pipe';
import {
  COSTING_STORAGE_KEY,
  parseCostingSnapshot,
} from '../costing/costing-storage.utils';
import {
  DEFAULT_BASKET_KG_TOLERANCE,
  basketsFromKg,
  kgFromBaskets,
  kgPerBasketFromTotals,
  reconcileBasketKg,
} from '../../core/utils/basket-quantity.utils';
import {exportToCsv, exportToExcel, exportToPdf} from '../../core/utils/export.utils';
import {
  DEFAULT_SHEET_YIELD_PERCENT,
  PresentationWeight,
  calculateObtainedUnits,
  calculatePackagingEstimate,
  calculateRemainingKgUnits,
  hasCapturedPresentationUnits,
  kgRemainingForPresentation,
  calculatePresentationsEstimate,
  calculateSheetAggregates,
  calculateSheetMerma,
  calculateTotalKgFromIngredients,
  describeTotalKgCalculation,
  reconcileSheet,
  requiresManualPresentationUnits,
  resolveMarmitaUnits,
  sumPresentationUnits,
} from './manual-sheet-calculations';

import {AuditLog} from '../../shared/components/audit-log/audit-log';

/** Peso histórico de la cesta de guayaba; el operario puede ajustarlo. */
// Fallback only: la planilla nueva hereda el peso por cesta de la última
// estructura guardada (en BD es 28,62). Este valor cubre una instalación sin
// estructuras previas.
const DEFAULT_BASKET_KG = 28.62;

@Component({
  selector: 'app-production',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, MatIconModule, ReactiveFormsModule, VeCurrencyPipe, AuditLog, ModuleHelpComponent],
  templateUrl: './production.html',
})
export class ProductionComponent {
  public api = inject(ErpApiService);

  public activeProductionTab = signal<'orders' | 'recipes' | 'audit'>('orders');
  public currencyMode = signal<'USD' | 'Bs'>('USD');
  public isCreateOrderModalOpen = signal<boolean>(false);
  public isManualOrderModalOpen = signal<boolean>(false);
  public isManualSheetModalOpen = signal<boolean>(false);
  public manualSheetMode = signal<'estructura' | 'produccion'>('produccion');
  public editingLotStructureId = signal<string | null>(null);
  public isManualSheetDetailModalOpen = signal<boolean>(false);
  public selectedManualSheetOrder = signal<ProductionOrder | null>(null);
  public isSavingManualSheet = signal<boolean>(false);
  public sheetRevision = signal<number>(0);
  /** Estructuras del Paso 1 que aún no fueron consumidas por una orden. */
  public availableLotStructures = computed(() =>
    this.api
      .lotStructures()
      .filter((structure) => structure.status === 'activa')
      .sort((a, b) => a.lotNumber.localeCompare(b.lotNumber, 'es', {numeric: true}))
  );
  public selectedLotStructureId = signal<string>('');
  /** Todas las estructuras, incluidas las vinculadas, para el desplegable del Paso 2. */
  public visibleLotStructures = computed(() =>
    [...this.api.lotStructures()].sort((a, b) =>
      a.lotNumber.localeCompare(b.lotNumber, 'es', {numeric: true})
    )
  );
  public lotSuggestion = signal<string>('');
  public selectedLotStructure = computed<ProductionLotStructure | null>(() => {
    const id = this.selectedLotStructureId();
    return this.api.lotStructures().find((entry) => entry.id === id) || null;
  });
  /**
   * Estructura de referencia para una planilla nueva: la última guardada.
   * De ella se heredan la cantidad de marmitas y el peso por cesta cuando el
   * operario aún no eligió una estructura concreta.
   */
  public referenceLotStructure = computed<ProductionLotStructure | null>(() => {
    const structures = this.api.lotStructures();
    if (!structures.length) return null;
    const timestamp = (structure: ProductionLotStructure): number => {
      const parsed = Date.parse(
        structure.updatedAt || structure.createdAt || structure.productionDate || ''
      );
      return Number.isFinite(parsed) ? parsed : 0;
    };
    return [...structures].sort((a, b) => timestamp(b) - timestamp(a))[0] ?? null;
  });
  /** Marmita highlighted in the sheet matrix (1..N). */
  public activeSheetMarmita = signal<number>(1);
  /** Límites de la cantidad de marmitas de la planilla manual. */
  public readonly minSheetMarmitas = MIN_MANUAL_SHEET_MARMITAS;
  public readonly maxSheetMarmitas = MAX_MANUAL_SHEET_MARMITAS;
  /** Presentación que recibe los kilos restantes al completar una marmita. */
  public activeSheetPresentation = signal<number>(0);
  public editingManualOrderId = signal<string | null>(null);
  public isRecipeDetailModalOpen = signal<boolean>(false);
  public isRecipeModalOpen = signal<boolean>(false);
  public isSavingRecipe = signal<boolean>(false);
  public selectedRecipe = signal<RecipeBOM | null>(null);
  public isOrderDetailsModalOpen = signal<boolean>(false);
  public selectedOrderForDetails = signal<ProductionOrder | null>(null);

  /** Marmitas whose "Cant. obtenida" was edited by hand since the last base change. */
  private manualUnitsOverrides = new Set<number>();
  /** Marmitas whose "Kilos totales" was edited by hand since the last base change. */
  private manualTotalKgOverrides = new Set<number>();
  /** Celdas derivadas de kilos (`marmita:presentación`), no capturadas a mano. */
  private suggestedUnitCells = new Set<string>();

  public productionAuditCount = computed(() =>
    this.api.auditLogs().filter(l => l.module === 'produccion').length
  );

  public newOrderForm = new FormGroup({
    recipeId: new FormControl<string>('', {nonNullable: true, validators: [Validators.required]}),
    batchCount: new FormControl<number>(1, {nonNullable: true, validators: [Validators.required, Validators.min(1)]}),
    salesOrderId: new FormControl<string>('', {nonNullable: true}),
    lotNumber: new FormControl<string>('', {nonNullable: true}),
    operatorNotes: new FormControl<string>('', {nonNullable: true}),
  });

  /** Multi-formula manual production order (Administrator only). */
  public manualOrderForm = new FormGroup({
    lotNumber: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    commitmentReference: new FormControl<string>('', {nonNullable: true}),
    operatorNotes: new FormControl<string>('', {nonNullable: true}),
    processImmediately: new FormControl<boolean>(false, {nonNullable: true}),
    formulas: new FormArray<
      FormGroup<{
        recipeId: FormControl<string>;
        batchCount: FormControl<number>;
      }>
    >([]),
  });

  /** Manual production sheet based on the physical Lote 72 format. */
  public manualSheetForm = new FormGroup({
    lotNumber: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    lotStructureId: new FormControl<string>('', { nonNullable: true }),
    productionDate: new FormControl<string>(
      new Date().toISOString().slice(0, 10),
      { nonNullable: true, validators: [Validators.required] }
    ),
    productName: new FormControl<string>('', { nonNullable: true }),
    expirationDate: new FormControl<string>('', { nonNullable: true }),
    commitmentReference: new FormControl<string>('', { nonNullable: true }),
    ingredientMaterialIds: new FormGroup({
      starchKg: new FormControl<string>('', { nonNullable: true }),
      chemicalG: new FormControl<string>('rm-5', { nonNullable: true }), // Benzoato por defecto
      acidG: new FormControl<string>('', { nonNullable: true }),
    }),
    operatorNotes: new FormControl<string>('', { nonNullable: true }),
    marmitas: new FormArray<
      FormGroup<{
        number: FormControl<number>;
        basketsBase: FormControl<number>;
        guavaKg: FormControl<number>;
        sugarKg: FormControl<number>;
        starchKg: FormControl<number>;
        chemicalG: FormControl<number>;
        acidG: FormControl<number>;
        waterGasOil: FormControl<number>;
        finishedAt: FormControl<string>;
        obtainedUnits: FormControl<number>;
        totalKg: FormControl<number>;
        reprocess: FormControl<boolean>;
        presentationUnits: FormArray<
          FormGroup<{
            presentationId: FormControl<string>;
            units: FormControl<number>;
          }>
        >;
      }>
    >([]),
    packaging: new FormGroup({
      presentations: new FormArray<
        FormGroup<{
          id: FormControl<string>;
          label: FormControl<string>;
          presentation: FormControl<string>;
          presentationKg: FormControl<number>;
          unitRate: FormControl<number>;
          packagingUnitCost: FormControl<number>;
        }>
      >([]),
      // Legacy fields kept in sync for older consumers and server schemas.
      presentationKg: new FormControl<number>(20, {
        nonNullable: true,
        validators: [Validators.required, Validators.min(0.01)],
      }),
      kgPerBasket: new FormControl<number>(DEFAULT_BASKET_KG, {
        nonNullable: true,
        validators: [Validators.required, Validators.min(0.01)],
      }),
      cunetes: new FormControl<number>(0, {
        nonNullable: true,
        validators: [Validators.min(0)],
      }),
      cajas: new FormControl<number>(0, {
        nonNullable: true,
        validators: [Validators.min(0)],
      }),
      rendimiento: new FormControl<number>(DEFAULT_SHEET_YIELD_PERCENT, {
        nonNullable: true,
        validators: [
          Validators.required,
          Validators.min(0.01),
          Validators.max(100),
        ],
      }),
    }),
  });

  /** Alta de fórmulas maestras BOM desde la pestaña Recetas. */
  public recipeForm = new FormGroup({
    code: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(60)],
    }),
    name: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(3), Validators.maxLength(200)],
    }),
    flavor: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(120)],
    }),
    presentationCode: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    presentationLabel: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(120)],
    }),
    weightGrams: new FormControl<number>(0, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(1), Validators.max(1_000_000)],
    }),
    batchSizeUnits: new FormControl<number>(1, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(1)],
    }),
    directLaborMinutes: new FormControl<number>(0, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0)],
    }),
    estimatedUtilityCost: new FormControl<number>(0, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0)],
    }),
    instructions: new FormControl<string>('', {nonNullable: true}),
    items: new FormArray<
      FormGroup<{
        materialId: FormControl<string>;
        materialName: FormControl<string>;
        quantity: FormControl<number>;
        unit: FormControl<UnitOfMeasure>;
        estimatedCost: FormControl<number>;
      }>
    >([]),
  });

  constructor() {
    this.manualSheetForm.valueChanges.subscribe(() => {
      this.sheetRevision.update((value) => value + 1);
    });
    this.manualSheetForm.controls.packaging.controls.presentations.valueChanges.subscribe(
      () => {
        this.syncPresentationUnits();
        this.syncLegacyPackaging();
        this.recalculateAllObtainedUnits();
      }
    );
    this.manualSheetForm.controls.packaging.controls.rendimiento.valueChanges.subscribe(
      () => this.recalculateAllTotalKg()
    );
  }

  public recipes = computed(() => this.api.recipes());
  public productionOrders = computed(() => this.api.productionOrders());
  public manualOrders = computed(() =>
    this.productionOrders().filter((order) => order.mode === 'manual')
  );
  public automaticOrders = computed(() =>
    this.productionOrders().filter((order) => order.mode !== 'manual')
  );
  public isAdmin = computed(() => this.api.currentRole() === 'admin');
  /** Master inherits every administrative production action. */
  public isAdminOrMaster = computed(
    () => this.isAdmin() || this.api.isMaster()
  );
  /** Admin, master and plant supervisor may register LOTE 72 manual sheets. */
  public canCreateManualSheet = computed(
    () => this.isAdminOrMaster() || this.api.isSupervisorPlanta()
  );
  /**
   * En el Paso 2 la estructura heredada es de solo lectura: solo la fecha de
   * producción y las notas pueden ajustarse antes de registrar la producción.
   */
  public isSheetStructureLocked = computed(
    () => this.manualSheetMode() === 'produccion'
  );
  public pendingSalesOrders = computed(() => {
    return this.api.salesOrders().filter(s => s.status === 'pendiente' || s.status === 'en_produccion');
  });

  public get manualFormulas() {
    return this.manualOrderForm.controls.formulas;
  }

  /** Presentation types available to the manual sheet, from the editable catalog. */
  public readonly presentationOptions = computed<
    { value: PresentationType; label: string; kg: number; code: string }[]
  >(() => {
    const catalog = this.api
      .presentationTypes()
      .filter((item) => item.active && item.code !== 'otra');
    const source = catalog.length
      ? catalog.map((item) => ({
          value: presentationTypeForCode(item.code),
          label: item.label,
          kg: item.weightGrams / 1000,
          code: item.code,
        }))
      : DEFAULT_PRESENTATION_TYPES.map((item) => ({
          value: presentationTypeForCode(item.code),
          label: item.label,
          kg: item.weightGrams / 1000,
          code: item.code,
        }));
    return [
      ...source,
      { value: 'otra' as PresentationType, label: 'Otra presentación', kg: 1, code: 'otra' },
    ];
  });

  /** Aditivos y químicos del maestro para discriminar la planilla. */
  public readonly sheetIngredientOptions = computed(() =>
    this.api
      .rawMaterials()
      .filter((item) => item.category === 'aditivo' || item.category === 'quimico')
  );

  public get sheetMarmitas() {
    return this.manualSheetForm.controls.marmitas;
  }

  public get sheetPresentations() {
    return this.manualSheetForm.controls.packaging.controls.presentations;
  }

  /** Presentation lines currently configured in the sheet. */
  public sheetPresentationLines = computed<PresentationWeight[]>(() => {
    this.sheetRevision();
    return this.sheetPresentations.getRawValue().map((line) => ({
      id: line.id,
      presentationKg: this.positive(line.presentationKg),
    }));
  });

  /** True when the operator must capture units per presentation manually. */
  public hasMultiplePresentations = computed(() =>
    requiresManualPresentationUnits(this.sheetPresentationLines())
  );

  public presentationLabel(line: { label?: string; presentation?: string }): string {
    return (
      line.label ||
      this.presentationOptions().find((option) => option.code === line.presentation)
        ?.label ||
      'Presentación'
    );
  }

  /** Row of the presentation summary for a configured line. */
  public presentationRowFor(id: string) {
    return this.sheetPresentationRows().find((line) => line.id === id);
  }

  /** Display label of a persisted presentation line. */
  public sheetPresentationName(
    presentations: ProductionSheetPresentationLine[] | undefined,
    id: string
  ): string {
    const line = presentations?.find((item) => item.id === id);
    return line ? this.presentationLabel(line) : id;
  }

  private newPresentationId(): string {
    return `pres-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 6)}`;
  }

  private buildPresentationGroup(data: {
    id: string;
    label: string;
    presentation: string;
    presentationKg: number;
    unitRate?: number;
    packagingUnitCost?: number;
  }) {
    const group = new FormGroup({
      id: new FormControl<string>(data.id, { nonNullable: true }),
      label: new FormControl<string>(data.label, { nonNullable: true }),
      presentation: new FormControl<string>(data.presentation, {
        nonNullable: true,
        validators: [Validators.required],
      }),
      presentationKg: new FormControl<number>(data.presentationKg, {
        nonNullable: true,
        validators: [Validators.required, Validators.min(0.01)],
      }),
      // Costos heredados de la estructura (Paso 2). En 0 significa «recalcular
      // desde el catálogo vigente»; al guardar la estructura se fijan.
      unitRate: new FormControl<number>(this.positive(data.unitRate ?? 0), {
        nonNullable: true,
      }),
      packagingUnitCost: new FormControl<number>(
        this.positive(data.packagingUnitCost ?? 0),
        { nonNullable: true }
      ),
    });
    group.controls.presentation.valueChanges.subscribe((value) => {
      const option = this.presentationOptions().find((item) => item.code === value);
      if (!option) return;
      // Cambiar la presentación sólo actualiza etiqueta, peso y valoración. Las
      // unidades y los kilos ya capturados son fuente de verdad: se conservan
      // aunque el nuevo peso ya no cuadre con el cálculo sugerido desde kilos.
      group.controls.label.setValue(option.label, { emitEvent: false });
      group.controls.presentationKg.setValue(option.kg, { emitEvent: false });
      // El empaque/valoración depende de la presentación elegida: se descarta
      // el snapshot anterior para recalcularlo con el catálogo vigente.
      group.controls.unitRate.setValue(0, { emitEvent: false });
      group.controls.packagingUnitCost.setValue(0, { emitEvent: false });
      this.syncLegacyPackaging();
      // Recalcula kilos desde envases y alinea «Cant. obtenida» con las celdas
      // capturadas, manteniendo los tres lados sincronizados.
      this.syncObtainedUnitsFromCells();
    });
    group.controls.presentationKg.valueChanges.subscribe(() => {
      // Igual que el tipo de envase: el peso es una etiqueta de valoración, no
      // un disparador para reescribir la captura del operario.
      this.syncLegacyPackaging();
      this.syncAllTotalKgFromUnits();
      this.sheetRevision.update((revision) => revision + 1);
    });
    return group;
  }

  /** Adds another presentation to the sheet. */
  public addSheetPresentation(): void {
    if (this.isSheetStructureLocked()) return;
    if (this.sheetPresentations.length >= 20) {
      this.api.showToast(
        'La planilla admite como máximo 20 presentaciones.',
        'error'
      );
      return;
    }
    const used = new Set(
      this.sheetPresentations.getRawValue().map((line) => line.presentation)
    );
    const option =
      this.presentationOptions().find((item) => !used.has(item.code)) ??
      this.presentationOptions()[0];
    this.sheetPresentations.push(
      this.buildPresentationGroup({
        id: this.newPresentationId(),
        label: option.label,
        presentation: option.code,
        presentationKg: option.kg,
      })
    );
    this.syncPresentationUnits();
    this.syncLegacyPackaging();
    this.sheetRevision.update((value) => value + 1);
  }

  /** Removes a presentation, keeping at least one line on the sheet. */
  public removeSheetPresentation(index: number): void {
    if (this.isSheetStructureLocked()) return;
    if (this.sheetPresentations.length <= 1) {
      this.api.showToast(
        'La planilla debe conservar al menos una presentación.',
        'error'
      );
      return;
    }
    this.sheetPresentations.removeAt(index);
    if (this.activeSheetPresentation() >= this.sheetPresentations.length) {
      this.activeSheetPresentation.set(this.sheetPresentations.length - 1);
    }
    this.syncPresentationUnits();
    this.syncLegacyPackaging();
    this.sheetRevision.update((value) => value + 1);
  }

  /**
   * Ajusta la cantidad de marmitas de la planilla. La fuente de verdad es el
   * FormArray: este método agrega filas al final o elimina las últimas para no
   * renumerar las filas que ya tienen datos capturados.
   */
  public setSheetMarmitaCount(value: unknown, input?: HTMLInputElement): void {
    if (this.isSheetStructureLocked()) {
      if (input) input.value = String(this.sheetMarmitas.length);
      return;
    }
    const parsed = Math.trunc(Number(value));
    if (!Number.isFinite(parsed)) {
      this.api.showToast(
        `Indique una cantidad entre ${MIN_MANUAL_SHEET_MARMITAS} y ${MAX_MANUAL_SHEET_MARMITAS} marmitas.`,
        'error'
      );
      if (input) input.value = String(this.sheetMarmitas.length);
      return;
    }

    const target = Math.min(
      Math.max(parsed, MIN_MANUAL_SHEET_MARMITAS),
      MAX_MANUAL_SHEET_MARMITAS
    );
    if (target !== parsed) {
      this.api.showToast(
        `La cantidad de marmitas debe estar entre ${MIN_MANUAL_SHEET_MARMITAS} y ${MAX_MANUAL_SHEET_MARMITAS}.`,
        'error'
      );
    }
    if (input) input.value = String(target);
    if (target === this.sheetMarmitas.length) return;

    if (target < this.sheetMarmitas.length) {
      for (
        let number = target + 1;
        number <= this.sheetMarmitas.length;
        number += 1
      ) {
        this.manualUnitsOverrides.delete(number);
        this.manualTotalKgOverrides.delete(number);
        this.clearSuggestedUnits(number);
      }
      while (this.sheetMarmitas.length > target) {
        this.sheetMarmitas.removeAt(this.sheetMarmitas.length - 1);
      }
      if (this.activeSheetMarmita() > target) {
        this.activeSheetMarmita.set(target);
      }
    } else {
      for (
        let number = this.sheetMarmitas.length + 1;
        number <= target;
        number += 1
      ) {
        this.sheetMarmitas.push(this.buildMarmitaGroup(number));
      }
    }

    this.syncPresentationUnits();
    this.syncLegacyPackaging();
    this.sheetRevision.update((value) => value + 1);
  }

  /** Keeps every marmita's manual unit distribution aligned with the lines. */
  private syncPresentationUnits(
    options: { syncTotalKg?: boolean; preserveObtainedUnits?: boolean } = {}
  ): void {
    const lines = this.sheetPresentations.getRawValue();
    for (const row of this.sheetMarmitas.controls) {
      const array = row.controls.presentationUnits;
      const current = new Map(
        array.getRawValue().map((item) => [item.presentationId, item.units])
      );
      array.clear({ emitEvent: false });
      for (const line of lines) {
        array.push(
          new FormGroup({
            presentationId: new FormControl<string>(line.id, {
              nonNullable: true,
            }),
            units: new FormControl<number>(this.positive(current.get(line.id)), {
              nonNullable: true,
              validators: [Validators.min(0)],
            }),
          }),
          { emitEvent: false }
        );
      }
    }
    // Rebuilding the FormArray with emitEvent:false would otherwise leave
    // "Cant. obtenida" with a total from the previous presentation set. Sum the
    // captured cells (by presentation id) without deriving units from kilos.
    this.syncObtainedUnitsFromCells(options);
  }

  /** Keeps "Cant. obtenida" equal to the units actually captured in the matrix. */
  private syncObtainedUnitsFromCells(
    options: { syncTotalKg?: boolean; preserveObtainedUnits?: boolean } = {}
  ): void {
    for (const row of this.sheetMarmitas.controls) {
      const cells = row.controls.presentationUnits.getRawValue();
      if (cells.length === 0) continue;
      const units = this.round(sumPresentationUnits(cells));
      // Al cargar una estructura guardada se conserva «Cant. obtenida» tal
      // como se registró, aunque una estructura vieja no traiga la matriz.
      if (
        !options.preserveObtainedUnits &&
        row.controls.obtainedUnits.value !== units
      ) {
        row.controls.obtainedUnits.setValue(units, { emitEvent: false });
      }
      // La matriz también puede cambiar al agregar/quitar presentaciones o al
      // aplicar una sugerencia: mantiene los kilos derivados de envases al día.
      // Al cargar una estructura guardada se conservan sus kilos capturados.
      if (options.syncTotalKg !== false) {
        this.syncTotalKgFromUnits(row.controls.number.value);
      }
    }
    this.sheetRevision.update((value) => value + 1);
  }

  /** Keeps the legacy single-presentation fields coherent with the lines. */
  private syncLegacyPackaging(): void {
    const lines = this.sheetPresentations.getRawValue();
    const rows = this.sheetMarmitas.getRawValue();
    const unitsFor = (presentation: string) => {
      const ids = lines
        .filter((line) => line.presentation === presentation)
        .map((line) => line.id);
      return rows.reduce(
        (sum, row) =>
          sum +
          ids.reduce(
            (lineSum, id) =>
              lineSum +
              this.positive(
                row.presentationUnits?.find(
                  (item) => item.presentationId === id
                )?.units
              ),
            0
          ),
        0
      );
    };
    const first = lines[0];
    this.manualSheetForm.controls.packaging.patchValue(
      {
        presentationKg: first ? this.positive(first.presentationKg) : 20,
        cunetes: this.round(unitsFor('pote_20kg'), 2),
        cajas: this.round(unitsFor('caja_20kg'), 2),
      },
      { emitEvent: false }
    );
  }

  private positive(value: unknown): number {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }

  /**
   * Peso por cesta de guayaba guardado en Costos & Precios
   * (Materia Prima 20kg → Detalle de Insumos & Fórmulas, insumo rm-1).
   * Es la fuente prioritaria para planillas nuevas; las estructuras ya
   * guardadas conservan su propio valor para no recalcular lotes históricos.
   */
  private getKgPerBasketFromCosting(): number {
    try {
      if (typeof localStorage === 'undefined') return 0;
      const snapshot = parseCostingSnapshot(localStorage.getItem(COSTING_STORAGE_KEY));
      const guava = snapshot?.rawMaterials?.find((item) => item.id === 'rm-1');
      return this.positive(guava?.presentation);
    } catch {
      return 0;
    }
  }

  /** Insumo químico predeterminado para planillas nuevas (Benzoato de sodio). */
  private defaultChemicalMaterialId(): string {
    const material = this.api
      .rawMaterials()
      .find(
        (item) =>
          item.id === 'rm-5' ||
          item.code === 'MP-QUI-03' ||
          /benzoato/i.test(item.name)
      );
    return material?.id || 'rm-5';
  }

  /**
   * Suma meses a una fecha ISO (YYYY-MM-DD) sin desfase de zona horaria.
   * Devuelve '' si la fecha no tiene el formato esperado.
   */
  private addMonthsToIsoDate(iso: string, months: number): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '').trim());
    if (!match) return '';
    const result = new Date(
      Number(match[1]),
      Number(match[2]) - 1 + months,
      Number(match[3])
    );
    if (Number.isNaN(result.getTime())) return '';
    const year = result.getFullYear();
    const month = String(result.getMonth() + 1).padStart(2, '0');
    const day = String(result.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private materialRate(ids: string[], patterns: RegExp[]): number {
    const material = this.api
      .rawMaterials()
      .find(
        (item) =>
          ids.includes(item.id) ||
          patterns.some((pattern) => pattern.test(item.name))
      );
    return material?.costPerUnit ?? 0;
  }

  /** Both Paso 2 tables share one aggregation to avoid divergent totals. */
  public sheetAggregates = computed(() => {
    this.sheetRevision();
    return calculateSheetAggregates(
      this.sheetMarmitas.getRawValue(),
      this.sheetPresentationLines()
    );
  });

  public sheetTotals = computed(() => this.sheetAggregates().totals);

  /** Peso editable de la cesta de guayaba (no confundir con peso por envase). */
  public basketKgPerBasket = computed(() => {
    this.sheetRevision();
    return (
      this.positive(this.manualSheetForm.controls.packaging.controls.kgPerBasket.value) ||
      DEFAULT_BASKET_KG
    );
  });

  /** Cestas que caben en los kilos de guayaba capturados; solo referencia. */
  public basketsFromCapturedKg = computed(() =>
    basketsFromKg(this.sheetTotals().guavaKg, this.basketKgPerBasket())
  );

  /**
   * Cestas × kg/cesta versus kilos de guayaba capturados. Nunca reemplaza la
   * captura: solo avisa y ofrece el botón explícito «usar».
   */
  public basketReconciliation = computed(() => {
    const totals = this.sheetTotals();
    return reconcileBasketKg(
      totals.basketsBase,
      this.basketKgPerBasket(),
      totals.guavaKg,
      DEFAULT_BASKET_KG_TOLERANCE
    );
  });

  /** Merma of each editable marmita, excluding water/gasoil. */
  public sheetMermaRows = computed<number[]>(() => this.sheetAggregates().mermaRows);

  /** Merma of a saved marmita, derived from the same mass balance. */
  public savedSheetMerma(row: ProductionMarmitaSheetRow): number {
    return calculateSheetMerma({
      guavaKg: this.positive(row.guavaKg),
      sugarKg: this.positive(row.sugarKg),
      starchKg: this.positive(row.starchKg),
      chemicalG: this.positive(row.chemicalG),
      acidG: this.positive(row.acidG),
      totalKg: this.positive(row.totalKg),
    });
  }

  private round(value: number, decimals = 2): number {
    return Number.isFinite(value) ? Number(value.toFixed(decimals)) : 0;
  }

  /** Unit valuation rate (USD) of a finished good for the given presentation. */
  public sheetUnitRateFor(presentation: string): number {
    const type = presentationTypeForCode(presentation);
    const label = this.presentationOptions().find((item) => item.code === presentation)?.label;
    const guava = this.api
      .finishedGoods()
      .filter(
        (item) =>
          item.flavor === 'Guayaba Criolla' &&
          (!item.status || item.status === 'activo')
      );
    return (
      guava.find(
        (item) =>
          item.presentation === type &&
          (type !== 'otra' || item.presentationLabel === label)
      )?.baseCost ?? 0
    );
  }

  /**
   * Packaging material cost (USD per unit) for the given presentation.
   * Suma envase + tapa separada (cuando aplica) + etiqueta usando el mapeo
   * compartido con el servidor.
   */
  public sheetPackagingUnitCostFor(presentation: string): number {
    const materials = this.api.rawMaterials().map((material) => ({
      id: material.id,
      code: material.code,
      name: material.name,
      costPerUnit: material.costPerUnit,
    }));
    return this.round(
      calculatePackagingUnitCostPure(
        materials,
        presentationTypeForCode(presentation)
      ),
      2
    );
  }

  public sheetUnitRates = computed(() => ({
    cunete: this.sheetUnitRateFor('pote_20kg'),
    caja: this.sheetUnitRateFor('caja_20kg'),
  }));

  /** Costo de un insumo discriminado, convertido a la unidad del maestro. */
  private sheetIngredientCost(key: ManualSheetIngredientKey, quantity: number): number {
    const ids = this.manualSheetForm.controls.ingredientMaterialIds.controls;
    const selectedId = ids[key].value || undefined;
    const material = resolveManualSheetIngredientMaterial(
      this.api.rawMaterials(),
      key,
      selectedId
    );
    if (!material) return 0;
    const normalized = normalizeManualSheetIngredientQuantity(
      key,
      quantity,
      material.unit
    );
    return normalized * material.costPerUnit;
  }

  /** Materials cost of the captured ingredients (USD). */
  public sheetMaterialsCost = computed(() => {
    this.sheetRevision();
    const totals = this.sheetTotals();
    return Number(
      (
        totals.guavaKg * this.materialRate(['rm-1'], [/guayaba/i]) +
        totals.sugarKg * this.materialRate(['rm-2'], [/az[uú]car/i]) +
        this.sheetIngredientCost('starchKg', totals.starchKg) +
        this.sheetIngredientCost('chemicalG', totals.chemicalG) +
        this.sheetIngredientCost('acidG', totals.acidG) +
        totals.waterGasOil *
          this.materialRate(['rm-21'], [/gasoil|agua de proceso/i])
      ).toFixed(2)
    );
  });

  /** Presentation lines with the units captured across every marmita. */
  public sheetPresentationRows = computed(() => {
    this.sheetRevision();
    const lines = this.sheetPresentations.getRawValue();
    const unitsById = new Map(
      this.sheetAggregates().presentationUnits.map((line) => [line.id, line.units])
    );
    return lines.map((line) => ({
      id: line.id,
      label: this.presentationLabel(line),
      presentation: line.presentation,
      presentationKg: this.positive(line.presentationKg),
      units: unitsById.get(line.id) ?? 0,
      unitRate: this.positive(line.unitRate),
      packagingUnitCost: this.positive(line.packagingUnitCost),
    }));
  });

  /**
   * Matrix totals: one row per marmita, one column per presentation, plus the
   * per-marmita kilos balance and the grand total.
   */
  public sheetMatrix = computed(() => this.sheetAggregates().matrix);

  /** Marks one marmita as active in both the matrix and the main table. */
  public setActiveSheetMarmita(number: number): void {
    this.activeSheetMarmita.set(number);
  }

  /** Presentation that receives the remaining kilos of the active marmita. */
  public setActiveSheetPresentation(index: number): void {
    if (index >= 0 && index < this.sheetPresentations.length) {
      this.activeSheetPresentation.set(index);
    }
  }

  private unitCellKey(marmitaNumber: number, presentationId: string): string {
    return `${marmitaNumber}:${presentationId}`;
  }

  private markSuggestedUnits(marmitaNumber: number, presentationIndex: number): void {
    const line = this.sheetPresentationLines()[presentationIndex];
    if (line) this.suggestedUnitCells.add(this.unitCellKey(marmitaNumber, line.id));
  }

  private clearSuggestedUnits(marmitaNumber: number): void {
    const prefix = `${marmitaNumber}:`;
    for (const key of Array.from(this.suggestedUnitCells)) {
      if (key.startsWith(prefix)) this.suggestedUnitCells.delete(key);
    }
  }

  /** True when this cell came from a kilos-derived suggestion, not a manual capture. */
  public isUnitSuggested(marmitaNumber: number, presentationIndex: number): boolean {
    this.sheetRevision();
    const line = this.sheetPresentationLines()[presentationIndex];
    return !!line && this.suggestedUnitCells.has(this.unitCellKey(marmitaNumber, line.id));
  }

  /** True when any cell of the marmita is a derived suggestion. */
  public isRowUnitsSuggested(marmitaNumber: number): boolean {
    this.sheetRevision();
    return this.sheetPresentationLines().some((_, index) =>
      this.isUnitSuggested(marmitaNumber, index)
    );
  }

  /** Kilos still unassigned in the active marmita. */
  public remainingKgForActiveMarmita(): number {
    const row = this.sheetMatrix().marmitas[this.activeSheetMarmita() - 1];
    return row ? kgRemainingForPresentation(row.estimatedKg, row.assignedKg) : 0;
  }

  /** Writes a kilos-derived value without flagging it as a manual capture. */
  private setSuggestedSheetCellUnits(
    marmitaNumber: number,
    presentationIndex: number,
    units: number
  ): void {
    const row = this.sheetMarmitas.controls.find(
      (control) => control.controls.number.value === marmitaNumber
    );
    const control = row?.controls.presentationUnits.at(presentationIndex)?.controls.units;
    if (!control) return;
    control.setValue(this.round(units, 2), {emitEvent: false});
    this.markSuggestedUnits(marmitaNumber, presentationIndex);
    this.syncObtainedUnitsFromCells();
    this.syncLegacyPackaging();
    this.sheetRevision.update((value) => value + 1);
  }

  /**
   * Convierte los kilos aún no asignados de la marmita activa en unidades de la
   * presentación activa. No toca capturas ya registradas en otras celdas.
   */
  public async completeUnitsForActiveMarmita(): Promise<void> {
    if (this.isSheetStructureLocked()) return;
    const marmitaNumber = this.activeSheetMarmita();
    const presentationIndex = this.activeSheetPresentation();
    const line = this.sheetPresentationLines()[presentationIndex];
    if (!line || line.presentationKg <= 0) {
      this.api.showToast('Seleccione una presentación con peso mayor que cero.', 'error');
      return;
    }
    const row = this.sheetMatrix().marmitas[marmitaNumber - 1];
    if (!row) return;
    const remainingKg = kgRemainingForPresentation(row.estimatedKg, row.assignedKg);
    if (remainingKg <= 0) {
      const excess = this.round(row.assignedKg - row.estimatedKg, 2);
      this.api.showToast(
        excess > 0
          ? `La Marmita ${marmitaNumber} ya tiene ${this.round(excess, 2)} kg de más asignados; revise la captura.`
          : `La Marmita ${marmitaNumber} ya tiene todos sus kilos asignados.`,
        'error'
      );
      return;
    }
    const units = calculateRemainingKgUnits(row.estimatedKg, row.assignedKg, line.presentationKg);
    if (units <= 0) {
      this.api.showToast('No se pudieron derivar unidades de los kilos restantes.', 'error');
      return;
    }
    this.setSuggestedSheetCellUnits(marmitaNumber, presentationIndex, units);

    const structure = this.selectedLotStructure();
    if (
      this.manualSheetMode() === 'produccion' &&
      structure &&
      structure.status === 'activa'
    ) {
      await this.api.updateLotStructure(structure.id, this.buildSheetPayload());
    }
    const presentation = this.sheetPresentationRows()[presentationIndex];
    this.api.showToast(
      `Marmita ${marmitaNumber} completada con ${this.round(units, 2)} ud de ${
        presentation?.label || 'la presentación activa'
      } desde ${this.round(remainingKg, 2)} kg restantes.`
    );
  }

  /**
   * Aplica la sugerencia `Kilos totales ÷ peso por envase` a todas las marmitas
   * con una sola presentación. Sustituye capturas anteriores solo tras una
   * acción explícita y deja constancia en la estructura activa.
   */
  public async applyUnitsFromKilosToAll(): Promise<void> {
    if (this.isSheetStructureLocked()) return;
    if (this.hasMultiplePresentations()) {
      this.api.showToast(
        'Con varias presentaciones capture las unidades de cada envase en la matriz.',
        'error'
      );
      return;
    }
    if (this.sheetTotals().totalKg <= 0) {
      this.api.showToast('No hay kilos totales capturados para sugerir unidades.', 'error');
      return;
    }

    let changed = 0;
    for (const row of this.sheetMarmitas.controls) {
      const before = row.controls.obtainedUnits.value;
      // force=true retira la marca de captura manual: es un reemplazo opt-in.
      this.recalculateObtainedUnits(row.controls.number.value, true);
      if (row.controls.obtainedUnits.value !== before) changed += 1;
    }
    this.sheetRevision.update((value) => value + 1);
    if (changed === 0) {
      this.api.showToast('Las unidades ya coinciden con los kilos totales capturados.');
      return;
    }

    const structure = this.selectedLotStructure();
    if (
      this.manualSheetMode() === 'produccion' &&
      structure &&
      structure.status === 'activa'
    ) {
      await this.api.updateLotStructure(structure.id, this.buildSheetPayload());
    }
    this.api.showToast(
      `Unidades sugeridas aplicadas a ${changed} marmita(s) desde los kilos totales.`
    );
  }

  /** Unidades capturadas de una presentación en cada marmita, para la vista resumida. */
  public sheetPresentationUnitsByMarmita(
    presentationIndex: number
  ): { number: number; units: number }[] {
    this.sheetRevision();
    return this.sheetMarmitas.controls.map((row) => ({
      number: row.controls.number.value,
      units: this.sheetCellUnits(
        row.controls.number.value,
        presentationIndex
      ),
    }));
  }

  /** Units of one presentation for a marmita, used by the editable summary. */
  public sheetCellUnits(marmitaNumber: number, presentationIndex: number): number {
    this.sheetRevision();
    const row = this.sheetMarmitas.controls.find(
      (control) => control.controls.number.value === marmitaNumber
    );
    return this.positive(
      row?.controls.presentationUnits.at(presentationIndex)?.controls.units.value
    );
  }

  /**
   * Valor común de una presentación entre todas las marmitas. Devuelve `null`
   * cuando hay cantidades distintas para que el campo superior muestre
   * «valores distintos» sin falsear un total.
   */
  public sheetPresentationSharedUnits(
    presentationIndex: number
  ): number | null {
    this.sheetRevision();
    if (this.sheetMarmitas.length === 0) return 0;
    const values = this.sheetMarmitas.controls.map((row) =>
      this.positive(
        row.controls.presentationUnits.at(presentationIndex)?.controls.units
          .value
      )
    );
    const first = values[0];
    return values.every((value) => Math.abs(value - first) <= 0.0001)
      ? first
      : null;
  }

  /**
   * «Unidades por presentación (todas las marmitas)»: aplica la misma cantidad
   * a cada marmita de la planilla para la presentación indicada, manteniendo
   * sincronizadas la matriz y «Cant. obtenida / por presentación».
   */
  public setSheetPresentationUnitsForAllMarmitas(
    presentationIndex: number,
    value: unknown
  ): void {
    this.setSheetCellUnitsForAllMarmitas(presentationIndex, value);
  }

  /**
   * Aplica las unidades capturadas en "Presentaciones y empaques" a todas las
   * marmitas de la planilla para la presentación indicada (misma captura por
   * marmita), manteniendo sincronizadas matriz y "Cant. obtenida / por presentación".
   */
  public setSheetCellUnitsForAllMarmitas(
    presentationIndex: number,
    value: unknown
  ): void {
    if (this.isSheetStructureLocked()) return;
    const next = this.positive(value);
    // 1. Actualiza la celda de unidades en cada marmita y dispara la sincronización.
    for (const row of this.sheetMarmitas.controls) {
      const control = row.controls.presentationUnits.at(presentationIndex)?.controls.units;
      if (!control) continue;
      if (control.value !== next) {
        control.setValue(next, {emitEvent: false});
        control.markAsDirty();
      }
      this.syncPresentationUnitsChange(row.controls.number.value);
    }
    // 2. Garantiza que «Cant. obtenida / por presentación» tome el valor exacto
    //    ingresado, independientemente de la ruta (múltiples vs sola presentación)
    //    y fuerce la re-evaluación de la señal para actualizar la vista.
    this.sheetRevision.update((value) => value + 1);
    for (const row of this.sheetMarmitas.controls) {
      const obtained = row.controls.obtainedUnits;
      if (!obtained) continue;
      const target = this.round(next);
      if (obtained.value !== target) {
        obtained.setValue(target, { emitEvent: false });
      }
    }
    this.sheetRevision.update((value) => value + 1);
  }

  /**
   * Ruta única de sincronización cuando cambia cualquier celda de unidades
   * (bloque superior, matriz o columna Cant. obtenida). Evita recalcular dos
   * veces y mantiene matriz, totales y kilos derivados alineados.
   */
  private syncPresentationUnitsChange(marmitaNumber: number): void {
    this.clearSuggestedUnits(marmitaNumber);
    this.manualUnitsOverrides.add(marmitaNumber);
    if (this.hasMultiplePresentations()) {
      this.recalculateObtainedUnits(marmitaNumber, false);
    } else {
      // Con una sola presentación la celda y "Cant. obtenida" son el mismo dato.
      const row = this.sheetRowFor(marmitaNumber);
      const units = this.positive(
        row?.controls.presentationUnits.at(0)?.controls.units.value
      );
      if (row && row.controls.obtainedUnits.value !== units) {
        row.controls.obtainedUnits.setValue(units, {emitEvent: false});
      }
    }
    this.syncLegacyPackaging();
    // Sin insumos, "Kilos totales" se deriva de las unidades recién capturadas.
    this.syncTotalKgFromUnits(marmitaNumber);
    this.sheetRevision.update((value) => value + 1);
  }

  public sheetCosts = computed(() => {
    this.sheetRevision();
    const totals = this.sheetTotals();
    const materialsCost = this.sheetMaterialsCost();
    const inputCostPerKg =
      totals.totalKg > 0 ? materialsCost / totals.totalKg : 0;

    const presentations = this.sheetPresentationRows().map((line) => {
      // Los costos guardados en la estructura (Paso 2) mandan; si la línea es
      // nueva o no tiene snapshot, se costea con el catálogo vigente.
      const packagingUnitCost =
        line.packagingUnitCost > 0
          ? line.packagingUnitCost
          : this.sheetPackagingUnitCostFor(line.presentation);
      let unitRate =
        line.unitRate > 0
          ? line.unitRate
          : this.sheetUnitRateFor(line.presentation);
      if (unitRate <= 0) {
        unitRate = this.round(
          inputCostPerKg * line.presentationKg + packagingUnitCost,
          2
        );
      }
      return {
        ...line,
        unitRate: this.round(unitRate, 2),
        packagingUnitCost: this.round(packagingUnitCost, 2),
        productionValue: this.round(line.units * unitRate, 2),
        packagingCost: this.round(line.units * packagingUnitCost, 2),
      };
    });

    const packagingCost = this.round(
      presentations.reduce((sum, line) => sum + line.packagingCost, 0),
      2
    );
    const productionValue = this.round(
      presentations.reduce((sum, line) => sum + line.productionValue, 0),
      2
    );
    const cuneteLine = presentations.find(
      (line) => line.presentation === 'pote_20kg'
    );
    const cajaLine = presentations.find(
      (line) => line.presentation === 'caja_20kg'
    );

    return {
      materialsCost,
      packagingCost,
      totalCost: this.round(materialsCost + packagingCost, 2),
      cuneteValue: cuneteLine?.productionValue ?? 0,
      cajaValue: cajaLine?.productionValue ?? 0,
      productionValue,
      cunetePackagingUnitCost: cuneteLine?.packagingUnitCost ?? 0,
      cajaPackagingUnitCost: cajaLine?.packagingUnitCost ?? 0,
      cuneteRate: cuneteLine?.unitRate ?? 0,
      cajaRate: cajaLine?.unitRate ?? 0,
      cunetes: cuneteLine?.units ?? 0,
      cajas: cajaLine?.units ?? 0,
      units: this.round(
        presentations.reduce((sum, line) => sum + line.units, 0),
        2
      ),
      presentations,
    };
  });

  /** Verificación independiente de unidades, kilos y empaques de la planilla. */
  public sheetReconciliation = computed(() => {
    const matrix = this.sheetMatrix();
    const costs = this.sheetCosts();
    const estimatedKg = this.round(this.sheetTotals().totalKg, 2);
    return reconcileSheet({
      matrix,
      obtainedUnits: this.round(this.sheetTotals().obtainedUnits, 2),
      estimatedKg,
      presentationPackagingCosts: costs.presentations.map((line) => ({
        id: line.id,
        packagingCost: line.packagingCost,
      })),
      packagingCost: costs.packagingCost,
    });
  });

  /** Units represented by the captured kilos versus the units assigned to packaging. */
  public sheetPackagingEstimate = computed(() => {
    this.sheetRevision();
    const totals = this.sheetTotals();
    const lines = this.sheetPresentationRows();

    if (lines.length > 1) {
      const presentations = calculatePresentationsEstimate(
        totals.totalKg,
        lines
      );
      const assignedUnits = this.round(
        presentations.reduce((sum, line) => sum + line.units, 0),
        2
      );
      const assignedKg = this.round(
        presentations.reduce((sum, line) => sum + line.assignedKg, 0),
        2
      );
      // With several presentations the kilos are shared, so the meaningful
      // comparison is captured kilos versus kilos represented by the units.
      const differenceKg = this.round(assignedKg - totals.totalKg, 2);
      return {
        presentationKg: lines[0]?.presentationKg ?? 0,
        estimatedUnits: assignedUnits,
        assignedUnits,
        difference: differenceKg,
        missingUnits: differenceKg < 0 ? this.round(-differenceKg, 2) : 0,
        excessUnits: differenceKg > 0 ? differenceKg : 0,
        assignedKg,
        totalKg: this.round(totals.totalKg, 2),
        cunetesKg: this.round(
          presentations
            .filter((_, index) => lines[index]?.presentation === 'pote_20kg')
            .reduce((sum, line) => sum + line.assignedKg, 0),
          2
        ),
        cajasKg: this.round(
          presentations
            .filter((_, index) => lines[index]?.presentation === 'caja_20kg')
            .reduce((sum, line) => sum + line.assignedKg, 0),
          2
        ),
        presentations,
      };
    }

    const line = lines[0];
    const legacy = calculatePackagingEstimate(
      totals.totalKg,
      line?.presentationKg ?? 0,
      line?.units ?? 0,
      0
    );
    return {
      ...legacy,
      presentations: calculatePresentationsEstimate(totals.totalKg, lines),
    };
  });

  public canSubmitManualSheet(): boolean {
    const structureReady =
      this.manualSheetMode() === 'estructura' || Boolean(this.selectedLotStructure());
    return (
      this.manualSheetForm.valid &&
      structureReady &&
      this.sheetCosts().units > 0 &&
      !this.isSavingManualSheet()
    );
  }

  // Calculate requirement preview for the selected recipe and batch count
  public orderPreview = computed(() => {
    const recipeId = this.newOrderForm.controls.recipeId.value;
    const batchCount = this.newOrderForm.controls.batchCount.value || 1;
    const recipe = this.recipes().find(r => r.id === recipeId);
    if (!recipe) return null;

    const materials = this.api.rawMaterials();
    const requirements = recipe.items.map(item => {
      const needed = item.quantity * batchCount;
      const mat = materials.find(m => m.id === item.materialId);
      const stock = mat ? mat.currentStock : 0;
      const isShort = stock < needed;
      return {
        ...item,
        needed,
        stock,
        isShort,
        unit: item.unit,
      };
    });

    const anyShortage = requirements.some(r => r.isShort);
    const targetUnits = recipe.batchSizeUnits * batchCount;
    return {
      recipe,
      batchCount,
      targetUnits,
      requirements,
      anyShortage,
    };
  });

  public openCreateOrderModal(presetRecipeId?: string, presetSalesOrderId?: string) {
    const firstRec = this.recipes()[0]?.id || '';
    const autoLot = this.autoManualLot();
    this.newOrderForm.patchValue({
      recipeId: presetRecipeId || firstRec,
      batchCount: 1,
      salesOrderId: presetSalesOrderId || '',
      lotNumber: autoLot,
      operatorNotes: '',
    });
    this.isCreateOrderModalOpen.set(true);
  }

  public closeCreateOrderModal() {
    this.isCreateOrderModalOpen.set(false);
  }

  public openRecipeDetails(recipe: RecipeBOM) {
    this.selectedRecipe.set(recipe);
    this.isRecipeDetailModalOpen.set(true);
  }

  public closeRecipeDetails() {
    this.isRecipeDetailModalOpen.set(false);
    this.selectedRecipe.set(null);
  }

  public get recipeItems() {
    return this.recipeForm.controls.items;
  }

  /** Insumos disponibles para armar la tabla del BOM. */
  public recipeMaterialOptions = computed(() => this.api.rawMaterials());

  private buildRecipeItem() {
    return new FormGroup({
      materialId: new FormControl<string>('', {
        nonNullable: true,
        validators: [Validators.required],
      }),
      materialName: new FormControl<string>('', {
        nonNullable: true,
        validators: [Validators.required],
      }),
      quantity: new FormControl<number>(1, {
        nonNullable: true,
        validators: [Validators.required, Validators.min(0.01)],
      }),
      unit: new FormControl<UnitOfMeasure>('kg', {
        nonNullable: true,
        validators: [Validators.required],
      }),
      estimatedCost: new FormControl<number>(0, {
        nonNullable: true,
        validators: [Validators.required, Validators.min(0)],
      }),
    });
  }

  public openRecipeModal() {
    const first = this.presentationOptions()[0];
    this.recipeForm.reset({
      code: `REC-${Date.now().toString(36).toUpperCase()}`,
      name: '',
      flavor: '',
      presentationCode: first?.code || '',
      presentationLabel: first?.label || '',
      weightGrams: first?.kg ? Math.round(first.kg * 1000) : 1000,
      batchSizeUnits: 50,
      directLaborMinutes: 0,
      estimatedUtilityCost: 0,
      instructions: '',
      items: [],
    });
    this.recipeItems.clear();
    this.addRecipeItem();
    this.isRecipeModalOpen.set(true);
  }

  public closeRecipeModal() {
    this.isRecipeModalOpen.set(false);
    this.isSavingRecipe.set(false);
  }

  public addRecipeItem() {
    this.recipeItems.push(this.buildRecipeItem());
  }

  public removeRecipeItem(index: number) {
    if (this.recipeItems.length <= 1) return;
    this.recipeItems.removeAt(index);
  }

  public onRecipePresentationChange(code: string) {
    const option = this.presentationOptions().find((item) => item.code === code);
    if (!option) return;
    this.recipeForm.patchValue({
      presentationLabel: option.label,
      weightGrams: Math.round(option.kg * 1000),
    });
  }

  public onRecipeMaterialChange(index: number, materialId: string) {
    const material = this.api.rawMaterials().find((item) => item.id === materialId);
    const row = this.recipeItems.at(index);
    if (!row) return;
    row.patchValue({
      materialName: material?.name || '',
      unit: material?.unit || 'kg',
      estimatedCost: material ? Number((material.costPerUnit * (material.unit === 'g' ? 1000 : 1)).toFixed(4)) : 0,
    });
  }

  public async saveRecipe() {
    if (this.recipeForm.invalid) {
      this.recipeForm.markAllAsTouched();
      return;
    }
    const v = this.recipeForm.getRawValue();
    const items = v.items.filter((item) => item.materialId);
    if (!items.length) {
      this.api.showToast('Agregue al menos un insumo a la receta.', 'error');
      return;
    }
    this.isSavingRecipe.set(true);
    try {
      await this.api.addRecipe({
        code: v.code.trim(),
        name: v.name.trim(),
        flavor: v.flavor.trim(),
        presentation: presentationTypeForCode(v.presentationCode),
        presentationLabel: v.presentationLabel.trim(),
        weightGrams: Number(v.weightGrams),
        batchSizeUnits: Math.trunc(Number(v.batchSizeUnits)),
        items: items.map((item) => ({
          materialId: item.materialId,
          materialName: item.materialName.trim(),
          quantity: Number(item.quantity),
          unit: item.unit,
          estimatedCost: Number(item.estimatedCost),
        })),
        directLaborMinutes: Number(v.directLaborMinutes),
        estimatedUtilityCost: Number(v.estimatedUtilityCost),
        instructions: v.instructions.trim() || undefined,
      });
      this.closeRecipeModal();
      this.activeProductionTab.set('recipes');
    } catch {
      // Toast handled by the API service.
    } finally {
      this.isSavingRecipe.set(false);
    }
  }

  public async submitProductionOrder() {
    if (this.newOrderForm.invalid) return;
    const v = this.newOrderForm.getRawValue();
    await this.api.createProductionOrder({
      recipeId: v.recipeId,
      batchCount: Number(v.batchCount),
      salesOrderId: v.salesOrderId || undefined,
      lotNumber: v.lotNumber,
      operatorNotes: v.operatorNotes,
    });
    this.closeCreateOrderModal();
  }

  public async processOrder(orderId: string) {
    await this.api.processProductionOrder(orderId);
  }

  // --- MANUAL PRODUCTION SHEET (PHYSICAL LOTE 72 FORMAT) ---

  private sheetRowFor(number: number) {
    return this.sheetMarmitas.controls.find(
      (control) => control.controls.number.value === number
    );
  }

  /**
   * Kilos representados por las unidades capturadas en la matriz
   * (unidades × kg/envase de cada presentación).
   */
  private unitsAssignedKg(number: number): number {
    const row = this.sheetRowFor(number);
    if (!row) return 0;
    const lines = this.sheetPresentationLines();
    return this.round(
      row.controls.presentationUnits.getRawValue().reduce((sum, cell) => {
        const line = lines.find((item) => item.id === cell.presentationId);
        return (
          sum +
          this.round(
            this.positive(cell.units) * (line?.presentationKg ?? 0)
          )
        );
      }, 0)
    );
  }

  /**
   * Si no hay insumos ni kilos capturados manualmente, «Kilos totales» se
   * deriva de las unidades envasadas para que nunca quede en cero ni
   * desconectado de la matriz. No marca la fila como captura manual.
   */
  private syncTotalKgFromUnits(number: number): void {
    if (this.manualTotalKgOverrides.has(number)) return;
    const row = this.sheetRowFor(number);
    if (!row) return;
    const ingredientKg = calculateTotalKgFromIngredients(
      {
        guavaKg: this.positive(row.controls.guavaKg.value),
        sugarKg: this.positive(row.controls.sugarKg.value),
        starchKg: this.positive(row.controls.starchKg.value),
        chemicalG: this.positive(row.controls.chemicalG.value),
        acidG: this.positive(row.controls.acidG.value),
      },
      this.manualSheetForm.controls.packaging.controls.rendimiento.value
    );
    if (ingredientKg > 0) return;
    const unitsKg = this.unitsAssignedKg(number);
    if (unitsKg <= 0) return;
    if (Math.abs(this.positive(row.controls.totalKg.value) - unitsKg) <= 0.01) {
      return;
    }
    row.controls.totalKg.setValue(unitsKg, {emitEvent: false});
    this.sheetRevision.update((value) => value + 1);
  }

  private syncAllTotalKgFromUnits(): void {
    for (const row of this.sheetMarmitas.controls) {
      this.syncTotalKgFromUnits(row.controls.number.value);
    }
  }

  /**
   * Trazabilidad legible de los kilos derivados de envases, por ejemplo
   * «22 × 5 kg = 110 kg» o «4 × 5 kg + 18 × 20 kg = 380 kg».
   */
  public totalKgUnitsTrace(number: number): string {
    this.sheetRevision();
    const row = this.sheetRowFor(number);
    if (!row) return '';
    const lines = this.sheetPresentationLines();
    const parts = row.controls.presentationUnits
      .getRawValue()
      .map((cell) => {
        const line = lines.find((item) => item.id === cell.presentationId);
        return {
          units: this.positive(cell.units),
          kg: this.positive(line?.presentationKg),
        };
      })
      .filter((part) => part.units > 0 && part.kg > 0)
      .map(
        (part) =>
          `${formatVeNumber(
            part.units,
            Number.isInteger(part.units) ? 0 : 2
          )} × ${formatVeNumber(part.kg, 2)} kg`
      );
    if (parts.length === 0) return '';
    return `${parts.join(' + ')} = ${formatVeNumber(
      this.unitsAssignedKg(number),
      2
    )} kg`;
  }

  private recalculateTotalKg(number: number, force = false): void {
    const row = this.sheetRowFor(number);
    if (!row) return;
    if (!force && this.manualTotalKgOverrides.has(number)) return;

    if (force && this.manualTotalKgOverrides.delete(number)) {
      this.sheetRevision.update((value) => value + 1);
    }
    const packaging = this.manualSheetForm.controls.packaging.getRawValue();
    const ingredientKg = calculateTotalKgFromIngredients(
      {
        guavaKg: row.controls.guavaKg.value,
        sugarKg: row.controls.sugarKg.value,
        starchKg: row.controls.starchKg.value,
        chemicalG: row.controls.chemicalG.value,
        acidG: row.controls.acidG.value,
      },
      packaging.rendimiento
    );
    // Sin insumos, los kilos se derivan de las unidades envasadas para que
    // «Kilos totales» y la matriz hablen del mismo lote.
    const totalKg = ingredientKg > 0 ? ingredientKg : this.unitsAssignedKg(number);
    if (row.controls.totalKg.value !== totalKg) {
      row.controls.totalKg.setValue(totalKg, { emitEvent: false });
      this.sheetRevision.update((value) => value + 1);
    }
    // A new kilos capture only suggests units; a manual packing capture wins.
    // Si la marmita ya tiene captura manual o celdas alimentadas, no sobrescribir sus unidades.
    const hasManualUnits =
      this.manualUnitsOverrides.has(number) ||
      hasCapturedPresentationUnits(
        this.positive(row.controls.obtainedUnits.value),
        row.controls.presentationUnits.getRawValue()
      );
    if (!hasManualUnits) {
      this.recalculateObtainedUnits(number, false);
    }
  }

  private recalculateAllTotalKg(): void {
    for (const row of this.sheetMarmitas.controls) {
      this.recalculateTotalKg(row.controls.number.value, true);
    }
  }

  private recalculateObtainedUnits(number: number, force = false): void {
    const row = this.sheetMarmitas.controls.find(
      (control) => control.controls.number.value === number
    );
    if (!row) return;
    const lines = this.sheetPresentationLines();
    if (lines.length === 0) return;

    if (force && this.manualUnitsOverrides.delete(number)) {
      this.sheetRevision.update((value) => value + 1);
    }
    const units = resolveMarmitaUnits({
      totalKg: this.positive(row.controls.totalKg.value),
      presentations: lines,
      presentationUnits: row.controls.presentationUnits.getRawValue(),
      preferManualUnits: !force && this.manualUnitsOverrides.has(number),
    });
    if (row.controls.obtainedUnits.value !== units) {
      row.controls.obtainedUnits.setValue(units, { emitEvent: false });
      this.sheetRevision.update((value) => value + 1);
    }
    // Keep the single presentation cell aligned with the chosen source.
    const array = row.controls.presentationUnits;
    if (lines.length === 1 && array.length === 1) {
      if (array.at(0).controls.units.value !== units) {
        array.at(0).controls.units.setValue(units, { emitEvent: false });
        this.syncLegacyPackaging();
      }
      if (!this.manualUnitsOverrides.has(number)) {
        this.markSuggestedUnits(number, 0);
      }
    }
  }

  private recalculateAllObtainedUnits(): void {
    for (const row of this.sheetMarmitas.controls) {
      this.recalculateObtainedUnits(row.controls.number.value, false);
    }
  }

  /** Units suggested by kilos totales and the current presentation weight. */
  public unitsFromKilos(number: number): number {
    this.sheetRevision();
    const row = this.sheetMarmitas.controls.find(
      (control) => control.controls.number.value === number
    );
    if (!row || this.hasMultiplePresentations()) return 0;
    const line = this.sheetPresentationLines()[0];
    return line
      ? calculateObtainedUnits(this.positive(row.controls.totalKg.value), line.presentationKg)
      : 0;
  }

  /** Explicit opt-in to replace a manual capture with the kilos-derived units. */
  public recalculateUnitsFromKilos(number: number): void {
    if (this.isSheetStructureLocked()) return;
    this.recalculateObtainedUnits(number, true);
    this.api.showToast(`Unidades de la Marmita ${number} calculadas desde kilos totales.`);
  }

  /** True when the operator corrected "Cant. obtenida" after the last base change. */
  public isObtainedUnitsManual(number: number): boolean {
    return this.manualUnitsOverrides.has(number);
  }

  /** True when the operator corrected "Kilos totales" after the last base change. */
  public isTotalKgManual(number: number): boolean {
    return this.manualTotalKgOverrides.has(number);
  }

  /** True when "Kilos totales" was derived from the captured units. */
  public isTotalKgFromUnits(number: number): boolean {
    this.sheetRevision();
    return Boolean(this.totalKgBreakdown(number)?.isFromUnits);
  }

  /** Desglose auditable del peso capturado en una marmita. */
  public totalKgBreakdown(number: number) {
    this.sheetRevision();
    const row = this.sheetRowFor(number);
    if (!row) return null;
    return describeTotalKgCalculation(
      {
        guavaKg: this.positive(row.controls.guavaKg.value),
        sugarKg: this.positive(row.controls.sugarKg.value),
        starchKg: this.positive(row.controls.starchKg.value),
        chemicalG: this.positive(row.controls.chemicalG.value),
        acidG: this.positive(row.controls.acidG.value),
      },
      this.manualSheetForm.controls.packaging.controls.rendimiento.value,
      this.positive(row.controls.totalKg.value),
      this.manualTotalKgOverrides.has(number),
      this.unitsAssignedKg(number)
    );
  }

  private buildMarmitaGroup(number: number) {
    const nonNegative = [Validators.min(0)];
    const group = new FormGroup({
      number: new FormControl<number>(number, { nonNullable: true }),
      basketsBase: new FormControl<number>(0, {
        nonNullable: true,
        validators: nonNegative,
      }),
      guavaKg: new FormControl<number>(0, {
        nonNullable: true,
        validators: nonNegative,
      }),
      sugarKg: new FormControl<number>(0, {
        nonNullable: true,
        validators: nonNegative,
      }),
      starchKg: new FormControl<number>(0, {
        nonNullable: true,
        validators: nonNegative,
      }),
      chemicalG: new FormControl<number>(0, {
        nonNullable: true,
        validators: nonNegative,
      }),
      acidG: new FormControl<number>(0, {
        nonNullable: true,
        validators: nonNegative,
      }),
      waterGasOil: new FormControl<number>(0, {
        nonNullable: true,
        validators: nonNegative,
      }),
      finishedAt: new FormControl<string>('', { nonNullable: true }),
      obtainedUnits: new FormControl<number>(0, {
        nonNullable: true,
        validators: nonNegative,
      }),
      totalKg: new FormControl<number>(0, {
        nonNullable: true,
        validators: nonNegative,
      }),
      reprocess: new FormControl<boolean>(false, { nonNullable: true }),
      presentationUnits: new FormArray<
        FormGroup<{
          presentationId: FormControl<string>;
          units: FormControl<number>;
        }>
      >([]),
    });

    group.controls.totalKg.valueChanges.subscribe(() => {
      // This only fires for user edits: automatic estimate writes use
      // emitEvent: false. A manual weight suggests units but never overwrites
      // a manual packing capture.
      this.manualTotalKgOverrides.add(group.controls.number.value);
      const hasManualUnits =
        this.manualUnitsOverrides.has(group.controls.number.value) ||
        hasCapturedPresentationUnits(
          this.positive(group.controls.obtainedUnits.value),
          group.controls.presentationUnits.getRawValue()
        );
      if (!hasManualUnits) {
        this.recalculateObtainedUnits(group.controls.number.value, false);
      }
    });
    group.controls.obtainedUnits.valueChanges.subscribe(() => {
      // This only fires for user edits: automatic writes use emitEvent: false.
      this.clearSuggestedUnits(group.controls.number.value);
      this.manualUnitsOverrides.add(group.controls.number.value);
      if (!this.hasMultiplePresentations()) {
        const array = group.controls.presentationUnits;
        if (array.length === 1) {
          array
            .at(0)
            .controls.units.setValue(group.controls.obtainedUnits.value, {
              emitEvent: false,
            });
        }
        this.syncLegacyPackaging();
      }
      // El bloque superior de unidades también alimenta «Kilos totales»
      // cuando la marmita no tiene insumos capturados.
      this.syncTotalKgFromUnits(group.controls.number.value);
    });
    group.controls.presentationUnits.valueChanges.subscribe(() => {
      // Ruta única: matriz / columna "Cant. obtenida" comparten la misma celda.
      this.syncPresentationUnitsChange(group.controls.number.value);
    });

    const ingredientKeys = [
      'guavaKg',
      'sugarKg',
      'starchKg',
      'chemicalG',
      'acidG',
    ] as const;
    for (const key of ingredientKeys) {
      group.controls[key].valueChanges.subscribe(() => {
        // A change in the ingredients is a relevant base change: estimate the
        // total kilos again and clear a previous manual adjustment.
        this.recalculateTotalKg(group.controls.number.value, true);
      });
    }

    return group;
  }

  /**
   * Tras heredar una estructura, sugiere unidades solo en las marmitas que
   * llegaron sin captura. Con varias presentaciones se usa la presentación
   * activa, tal como en el botón «completar con kg restantes».
   */
  private suggestUnitsForUncapturedMarmitas(): void {
    const lines = this.sheetPresentationLines();
    if (lines.length === 0) return;
    const targetIndex = Math.min(this.activeSheetPresentation(), lines.length - 1);
    const target = lines[targetIndex];
    for (const group of this.sheetMarmitas.controls) {
      const number = group.controls.number.value;
      if (this.manualUnitsOverrides.has(number)) continue;
      const totalKg = this.positive(group.controls.totalKg.value);
      if (totalKg <= 0) continue;
      if (lines.length === 1 || !target || target.presentationKg <= 0) {
        this.recalculateObtainedUnits(number, false);
        continue;
      }
      const assignedKg = this.round(
        group.controls.presentationUnits.getRawValue().reduce(
          (sum, cell) =>
            sum +
            this.positive(cell.units) *
              (lines.find((line) => line.id === cell.presentationId)?.presentationKg ?? 0),
          0
        ),
        2
      );
      const units = calculateRemainingKgUnits(totalKg, assignedKg, target.presentationKg);
      if (units > 0) this.setSuggestedSheetCellUnits(number, targetIndex, units);
    }
  }

  /**
   * Código de catálogo que debe mostrarse en el selector al heredar una
   * estructura. Conserva el código original y, para estructuras viejas que
   * solo guardaron el enum, intenta emparejarlo por etiqueta y peso.
   */
  private resolveSheetPresentationCode(line: {
    presentation?: string;
    presentationCode?: string;
    label?: string;
    presentationKg?: number;
  }): string {
    const options = this.presentationOptions();
    const stored = String(line.presentationCode || line.presentation || '').trim();
    if (stored && options.some((option) => option.code === stored)) return stored;
    const label = String(line.label || '').trim().toLowerCase();
    const kg = Number(line.presentationKg) || 0;
    const match = options.find(
      (option) =>
        Boolean(label) &&
        option.label.trim().toLowerCase() === label &&
        (kg <= 0 || Math.abs(option.kg - kg) <= 0.001)
    );
    if (match) return match.code;
    return stored && stored !== 'otra' ? stored : 'otra';
  }

  /**
   * El Paso 2 hereda la estructura guardada: lote, producto, EXP, insumos,
   * empaques, presentaciones, marmitas y sus unidades quedan de solo lectura.
   * Solo la fecha de producción y las notas del operador pueden ajustarse.
   */
  private applySheetStructureLock(): void {
    const locked = this.isSheetStructureLocked();
    const controls = this.manualSheetForm.controls;
    const toggle = (control: AbstractControl, disable: boolean) => {
      // Al bloquear se desciende siempre: al reconstruir los FormArray sus
      // hijos nuevos pueden quedar habilitados aunque el array esté deshabilitado.
      if (disable) control.disable({ emitEvent: false });
      if (!disable && control.disabled) control.enable({ emitEvent: false });
    };
    const lockedControls: AbstractControl[] = [
      controls.lotNumber,
      controls.productName,
      controls.expirationDate,
      controls.commitmentReference,
      controls.ingredientMaterialIds,
      controls.marmitas,
      controls.packaging,
    ];
    for (const control of lockedControls) toggle(control, locked);
  }

  private resetManualSheetForm(structure?: ProductionLotStructure | null) {
    this.manualUnitsOverrides.clear();
    this.manualTotalKgOverrides.clear();
    this.suggestedUnitCells.clear();
    this.activeSheetMarmita.set(1);
    this.activeSheetPresentation.set(0);
    this.sheetMarmitas.clear();
    this.sheetPresentations.clear();

    const defaultPresentation = this.presentationOptions()[0];
    const loadingSavedStructure = Boolean(structure);
    const structureLines = structure?.packaging.presentations?.length
      ? structure.packaging.presentations.map((line) => {
          const presentation = this.resolveSheetPresentationCode(line);
          return {
            id: String(line.id),
            label:
              line.label ||
              this.presentationLabel({ ...line, presentation }),
            presentation,
            presentationCode: presentation,
            presentationKg: Number(line.presentationKg) || defaultPresentation.kg,
            // Costos congelados en la estructura (Paso 1). Se conservan para que
            // «Costos y valoración» muestre exactamente la misma valoración.
            unitRate: line.unitRate,
            packagingUnitCost: line.packagingUnitCost,
          };
        })
      : [
          {
            id: `legacy-${structure?.id || this.newPresentationId()}`,
            label:
              this.presentationOptions().find(
                (option) => option.kg === structure?.packaging.presentationKg
              )?.label || defaultPresentation.label,
            presentation:
              this.presentationOptions().find(
                (option) => option.kg === structure?.packaging.presentationKg
              )?.code || defaultPresentation.code,
            presentationKg:
              structure?.packaging.presentationKg || defaultPresentation.kg,
          },
        ];
    for (const line of structureLines) {
      this.sheetPresentations.push(this.buildPresentationGroup(line));
    }

    const sourceMarmitas = [...(structure?.marmitas ?? [])].sort(
      (a, b) => Number(a.number) - Number(b.number)
    );
    // Sin estructura elegida, la planilla nueva se apoya en la última guardada:
    // misma cantidad de marmitas y mismo peso por cesta.
    const reference = structure ?? this.referenceLotStructure();
    const referenceMarmitas = [...(reference?.marmitas ?? [])];
    const referenceGuavaKg = referenceMarmitas.reduce(
      (sum, row) => sum + this.positive(row.guavaKg),
      0
    );
    const referenceBaskets = referenceMarmitas.reduce(
      (sum, row) => sum + this.positive(row.basketsBase),
      0
    );
    const referenceKgPerBasket =
      this.positive(reference?.packaging.kgPerBasket) ||
      kgPerBasketFromTotals(referenceGuavaKg, referenceBaskets) ||
      DEFAULT_BASKET_KG;
    const marmitaCount = Math.min(
      Math.max(
        sourceMarmitas.length || referenceMarmitas.length || 6,
        MIN_MANUAL_SHEET_MARMITAS
      ),
      MAX_MANUAL_SHEET_MARMITAS
    );
    for (let index = 1; index <= marmitaCount; index += 1) {
      const group = this.buildMarmitaGroup(index);
      const row = sourceMarmitas[index - 1];
      if (row) {
        const cells = structureLines.map((line) => ({
          presentationId: line.id,
          units: row.presentationUnits?.length
            ? this.positive(
                row.presentationUnits.find(
                  (item) => item.presentationId === line.id
                )?.units
              )
            : structureLines.length === 1
              ? this.positive(row.obtainedUnits)
              : 0,
        }));
        group.patchValue(
          {
            basketsBase: this.positive(row.basketsBase),
            guavaKg: this.positive(row.guavaKg),
            sugarKg: this.positive(row.sugarKg),
            starchKg: this.positive(row.starchKg),
            chemicalG: this.positive(row.chemicalG),
            acidG: this.positive(row.acidG),
            waterGasOil: this.positive(row.waterGasOil),
            finishedAt: row.finishedAt || '',
            obtainedUnits: this.positive(row.obtainedUnits),
            totalKg: this.positive(row.totalKg),
            reprocess: Boolean(row.reprocess),
          },
          { emitEvent: false }
        );
        group.controls.presentationUnits.clear({ emitEvent: false });
        for (const cell of cells) {
          group.controls.presentationUnits.push(
            new FormGroup({
              presentationId: new FormControl<string>(cell.presentationId, {
                nonNullable: true,
              }),
              units: new FormControl<number>(cell.units, {
                nonNullable: true,
                validators: [Validators.min(0)],
              }),
            }),
            { emitEvent: false }
          );
        }
        // Un cero en todas las celdas significa «sin captura»: esas marmitas
        // reciben una sugerencia desde sus kilos. Las unidades > 0 capturadas
        // se conservan aunque el peso de la presentación haya cambiado.
        if (hasCapturedPresentationUnits(this.positive(row.obtainedUnits), cells)) {
          this.manualUnitsOverrides.add(index);
        }
        // Los kilos capturados en la estructura son la captura de origen y no
        // se recalculan al heredar. Si llegaron en cero pero hay unidades, se
        // derivan de los envases (ver syncAllTotalKgFromUnits).
        if (this.positive(row.totalKg) > 0) {
          this.manualTotalKgOverrides.add(index);
        }
      }
      this.sheetMarmitas.push(group);
    }

    const productionDate =
      structure?.productionDate || new Date().toISOString().slice(0, 10);
    const suggestedLot = this.autoManualLot(productionDate);
    // Fuente prioritaria para planillas nuevas: valor guardado en Costos & Precios.
    const costingKgPerBasket = this.getKgPerBasketFromCosting();
    this.manualSheetForm.patchValue(
      {
        lotNumber: structure?.lotNumber || suggestedLot,
        lotStructureId: structure?.id || '',
        productionDate,
        productName: structure?.productName || this.defaultProductName(),
        expirationDate:
          structure?.expirationDate || this.addMonthsToIsoDate(productionDate, 12),
        commitmentReference: structure?.commitmentReference || '',
        ingredientMaterialIds: {
          starchKg: structure?.ingredientMaterialIds?.starchKg || '',
          // Planilla nueva: Benzoato por defecto. Estructura existente: se
          // conserva su selección (incluido vacío = insumo histórico).
          chemicalG: structure
            ? structure.ingredientMaterialIds?.chemicalG || ''
            : this.defaultChemicalMaterialId(),
          acidG: structure?.ingredientMaterialIds?.acidG || '',
        },
        operatorNotes: structure?.operatorNotes || '',
        packaging: {
          presentationKg:
            structure?.packaging.presentationKg || defaultPresentation.kg,
          kgPerBasket:
            structure?.packaging.kgPerBasket ||
            costingKgPerBasket ||
            referenceKgPerBasket,
          cunetes: structure?.packaging.cunetes || 0,
          cajas: structure?.packaging.cajas || 0,
          rendimiento:
            structure?.packaging.rendimiento ?? DEFAULT_SHEET_YIELD_PERCENT,
        },
      },
      { emitEvent: false }
    );
    this.lotSuggestion.set(suggestedLot);
    this.selectedLotStructureId.set(structure?.id || '');
    // Al cargar una estructura guardada no se derivan kilos ni se recalcula
    // «Cant. obtenida»: la matriz y los totales deben quedar exactamente como
    // se capturaron en el Paso 1.
    this.syncPresentationUnits({
      syncTotalKg: !loadingSavedStructure,
      preserveObtainedUnits: loadingSavedStructure,
    });
    if (loadingSavedStructure) {
      // Compatibilidad con estructuras viejas: si no guardaron las unidades
      // por marmita pero sí el total por presentación, se recupera ese total
      // sin inventar una distribución distinta a la almacenada.
      const firstRow = this.sheetMarmitas.at(0);
      if (firstRow) {
        let recovered = false;
        structureLines.forEach((line, index) => {
          const captured = this.sheetMarmitas.controls.reduce(
            (sum, row) =>
              sum +
              this.positive(
                row.controls.presentationUnits.at(index)?.controls.units.value
              ),
            0
          );
          const stored = this.positive(
            structure?.packaging.presentations?.find(
              (item) => String(item.id) === line.id
            )?.units ?? structure?.packaging.presentations?.[index]?.units
          );
          if (captured <= 0 && stored > 0) {
            firstRow.controls.presentationUnits
              .at(index)
              ?.controls.units.setValue(stored, { emitEvent: false });
            recovered = true;
          }
        });
        if (recovered) {
          const rowUnits = this.round(
            sumPresentationUnits(
              firstRow.controls.presentationUnits.getRawValue()
            )
          );
          if (rowUnits > this.positive(firstRow.controls.obtainedUnits.value)) {
            firstRow.controls.obtainedUnits.setValue(rowUnits, {
              emitEvent: false,
            });
          }
          this.manualUnitsOverrides.add(firstRow.controls.number.value);
        }
      }
    } else {
      this.syncLegacyPackaging();
      this.suggestUnitsForUncapturedMarmitas();
      // Planillas nuevas: si no hay insumos, los kilos se derivan de envases.
      this.syncAllTotalKgFromUnits();
    }
    this.applySheetStructureLock();
    this.sheetRevision.update((value) => value + 1);
  }

  public async openNewManualSheetOrder() {
    if (!this.canCreateManualSheet()) {
      this.api.showToast(
        'Solo el Administrador, el Master o el Supervisor de Planta puede crear planillas manuales.',
        'error'
      );
      return;
    }
    await this.api.refreshLotStructures();
    this.manualSheetMode.set('produccion');
    this.editingLotStructureId.set(null);
    this.resetManualSheetForm();
    this.isManualSheetModalOpen.set(true);
  }

  /** Paso 1: crear o editar la estructura base de un lote. */
  public async openNewLotStructure() {
    if (!this.canCreateManualSheet()) {
      this.api.showToast(
        'Solo el Administrador, el Master o el Supervisor de Planta puede definir estructuras de lote.',
        'error'
      );
      return;
    }
    await this.api.refreshLotStructures();
    this.manualSheetMode.set('estructura');
    this.editingLotStructureId.set(null);
    this.resetManualSheetForm();
    this.isManualSheetModalOpen.set(true);
  }

  public async openEditLotStructure(structure: ProductionLotStructure) {
    if (!this.canCreateManualSheet()) {
      this.api.showToast(
        'Solo se pueden editar estructuras activas con permiso de carga de planillas.',
        'error'
      );
      return;
    }
    await this.api.refreshLotStructures();
    const current =
      this.api.lotStructures().find((entry) => entry.id === structure.id) || structure;
    if (current.status === 'vinculada') {
      this.api.showToast(
        'Esa estructura ya está vinculada a una producción; anule la orden antes de editarla.',
        'error'
      );
      return;
    }
    this.manualSheetMode.set('estructura');
    this.editingLotStructureId.set(current.id);
    this.resetManualSheetForm(current);
    this.isManualSheetModalOpen.set(true);
  }

  /** Paso 2: seleccionar el lote ya estructurado y heredar su planilla. */
  public onLotStructureSelected(structureId: string) {
    const structure = this.api
      .lotStructures()
      .find((entry) => entry.id === structureId && entry.status === 'activa');
    if (!structure) {
      this.selectedLotStructureId.set('');
      this.manualSheetForm.controls.lotStructureId.setValue('', { emitEvent: false });
      return;
    }
    this.manualSheetForm.controls.lotStructureId.setValue(structure.id, {
      emitEvent: false,
    });
    this.resetManualSheetForm(structure);
    this.api.showToast(`Datos heredados de la estructura del lote ${structure.lotNumber}.`);
  }

  /**
   * Si existe una estructura guardada para el lote normalizado, precarga
   * `kgPerBasket`, presentaciones, marmitas y el resto desde esa fuente.
   */
  private tryAutoLoadStructureByLotNumber(normalizedLot: string): boolean {
    if (!normalizedLot) return false;
    const structure = this.api
      .lotStructures()
      .find((entry) => normalizeLotNumber(entry.lotNumber) === normalizedLot);
    if (!structure) {
      this.selectedLotStructureId.set('');
      this.manualSheetForm.controls.lotStructureId.setValue('', { emitEvent: false });
      return false;
    }
    this.selectedLotStructureId.set(structure.id);
    this.manualSheetForm.controls.lotStructureId.setValue(structure.id, { emitEvent: false });
    this.resetManualSheetForm(structure);
    this.api.showToast(
      structure.status === 'vinculada'
        ? `Estructura ${structure.lotNumber} cargada (ya vinculada).`
        : `Estructura ${structure.lotNumber} cargada automáticamente.`
    );
    return true;
  }

  /** Normaliza el lote capturado y, si existe, carga la estructura guardada (kg/cesta, presentaciones, etc.). */
  public normalizeSheetLotNumber() {
    const control = this.manualSheetForm.controls.lotNumber;
    const normalized = normalizeLotNumber(
      control.value,
      this.manualSheetForm.controls.productionDate.value
    );
    control.setValue(normalized, {emitEvent: false});
    this.tryAutoLoadStructureByLotNumber(normalized);
  }

  /** Recalcula la sugerencia cuando cambia la fecha base del lote. */
  public onSheetProductionDateChange(date: string) {
    const normalizedDate = String(date || '').trim();
    this.manualSheetForm.controls.productionDate.setValue(normalizedDate, {
      emitEvent: false,
    });
    // EXP = fecha de producción + 12 meses exactos, sin desfase de zona.
    const expiration = this.addMonthsToIsoDate(normalizedDate, 12);
    this.manualSheetForm.controls.expirationDate.setValue(expiration, {
      emitEvent: false,
    });

    // Paso 2: la estructura cargada es la fuente de verdad. Cambiar la fecha
    // solo ajusta fecha/EXP; no debe renumerar el lote ni cargar otra
    // estructura (eso haría que la planilla dejara de coincidir con el lote).
    if (this.manualSheetMode() === 'produccion') {
      this.sheetRevision.update((value) => value + 1);
      return;
    }

    const control = this.manualSheetForm.controls.lotNumber;
    const previous = this.lotSuggestion();
    const current = String(control.value || '').trim();
    const suggestion = this.autoManualLot(normalizedDate);
    this.lotSuggestion.set(suggestion);
    if (!current || current === previous || /^\d{1,6}$/.test(current)) {
      control.setValue(suggestion, {emitEvent: false});
      this.tryAutoLoadStructureByLotNumber(suggestion);
    } else {
      const normalized = normalizeLotNumber(current, normalizedDate);
      control.setValue(normalized, {emitEvent: false});
      this.tryAutoLoadStructureByLotNumber(normalized);
    }
    this.sheetRevision.update((value) => value + 1);
  }

  public closeManualSheetModal() {
    this.isManualSheetModalOpen.set(false);
  }

  /** Construye el payload de la estructura/Paso 2 desde el formulario actual. */
  private buildSheetPayload(): Parameters<ErpApiService['createLotStructure']>[0] {
    const value = this.manualSheetForm.getRawValue();
    const presentationRows = this.sheetPresentationRows();
    const costLines = this.sheetCosts().presentations;
    const presentations = presentationRows.map((line) => {
      const cost = costLines.find((entry) => entry.id === line.id);
      return {
        id: line.id,
        label: line.label,
        presentation: presentationTypeForCode(line.presentation),
        // Código del catálogo: conserva presentaciones personalizadas al
        // recargar la estructura (el enum cerrado las reduce a «otra»).
        presentationCode: line.presentation,
        presentationKg: line.presentationKg,
        units: line.units,
        unitRate: cost?.unitRate ?? 0,
        packagingUnitCost: cost?.packagingUnitCost ?? 0,
      };
    });
    const selectedIngredients: ManualSheetIngredientMaterialIds = {
      starchKg: value.ingredientMaterialIds.starchKg || undefined,
      chemicalG: value.ingredientMaterialIds.chemicalG || undefined,
      acidG: value.ingredientMaterialIds.acidG || undefined,
    };
    return {
      lotNumber: normalizeLotNumber(value.lotNumber, value.productionDate),
      productionDate: value.productionDate,
      productName: value.productName.trim() || undefined,
      expirationDate: value.expirationDate.trim() || undefined,
      ingredientMaterialIds: selectedIngredients,
      marmitas: value.marmitas.map((row) => ({
        ...row,
        number: Number(row.number),
        basketsBase: this.positive(row.basketsBase),
        guavaKg: this.positive(row.guavaKg),
        sugarKg: this.positive(row.sugarKg),
        starchKg: this.positive(row.starchKg),
        chemicalG: this.positive(row.chemicalG),
        acidG: this.positive(row.acidG),
        waterGasOil: this.positive(row.waterGasOil),
        obtainedUnits: this.positive(row.obtainedUnits),
        totalKg: this.positive(row.totalKg),
        presentationUnits: row.presentationUnits.map((item) => ({
          presentationId: item.presentationId,
          units: this.positive(item.units),
        })),
      })),
      packaging: {
        presentationKg: this.positive(value.packaging.presentationKg),
        kgPerBasket: this.basketKgPerBasket(),
        cunetes: this.positive(value.packaging.cunetes),
        cajas: this.positive(value.packaging.cajas),
        rendimiento: this.positive(value.packaging.rendimiento),
        presentations,
      },
      commitmentReference: value.commitmentReference || undefined,
      operatorNotes: value.operatorNotes || undefined,
    };
  }

  /**
   * Aplica «cestas × kg/cesta» a la guayaba capturada. Es una acción explícita:
   * el botón no se dispara al cambiar el peso de la cesta ni al abrir la planilla.
   */
  public async applyBasketKgToGuava(): Promise<void> {
    if (this.isSheetStructureLocked()) return;
    const kgPerBasket = this.basketKgPerBasket();
    if (kgPerBasket <= 0) {
      this.api.showToast('Capture un peso por cesta mayor que cero.', 'error');
      return;
    }
    let changed = 0;
    for (const row of this.sheetMarmitas.controls) {
      const suggested = kgFromBaskets(row.controls.basketsBase.value, kgPerBasket);
      const current = this.positive(row.controls.guavaKg.value);
      if (suggested > 0 && this.round(suggested, 2) !== this.round(current, 2)) {
        row.controls.guavaKg.setValue(suggested);
        row.controls.guavaKg.markAsDirty();
        changed += 1;
      }
    }
    this.sheetRevision.update((value) => value + 1);
    if (changed === 0) {
      this.api.showToast('Los kilos de guayaba ya coinciden con las cestas capturadas.');
      return;
    }

    // Paso 2 usa la estructura como fuente de verdad: persistir el ajuste evita
    // que la orden se cree con los kilos anteriores a este botón.
    const structure = this.selectedLotStructure();
    if (
      this.manualSheetMode() === 'produccion' &&
      structure &&
      structure.status === 'activa'
    ) {
      await this.api.updateLotStructure(structure.id, this.buildSheetPayload());
    }
    this.api.showToast(
      `Guayaba actualizada en ${changed} marmita(s) desde ${this.round(
        this.sheetTotals().basketsBase,
        2
      )} cestas × ${kgPerBasket} kg/cesta.`
    );
  }

  public async submitManualSheetOrder() {
    if (!this.canCreateManualSheet()) {
      this.api.showToast(
        'No tiene permiso para guardar planillas manuales.',
        'error'
      );
      return;
    }
    if (this.manualSheetForm.invalid) {
      this.manualSheetForm.markAllAsTouched();
      this.api.showToast(
        'Complete los campos obligatorios de la planilla antes de guardar.',
        'error'
      );
      return;
    }
    const presentationRows = this.sheetPresentationRows();
    const totalUnits = presentationRows.reduce(
      (sum, line) => sum + this.positive(line.units),
      0
    );
    if (totalUnits <= 0) {
      this.api.showToast(
        'Registre al menos una unidad producida en las presentaciones.',
        'error'
      );
      return;
    }
    const sheetPayload = this.buildSheetPayload();

    if (this.manualSheetMode() === 'estructura') {
      const editing = Boolean(this.editingLotStructureId());
      const confirmed = window.confirm(
        [
          `¿${editing ? 'Actualizar' : 'Guardar'} la estructura del lote ${sheetPayload.lotNumber}?`,
          '',
          `Fecha de producción: ${sheetPayload.productionDate}`,
          `EXP: ${sheetPayload.expirationDate || 'sin definir'}`,
          `Marmitas: ${sheetPayload.marmitas.length}`,
          `Presentaciones: ${presentationRows.length}`,
          `Unidades: ${this.round(totalUnits, 2)}`,
          '',
          'Al pasar al Paso 2 se cargarán exactamente estos datos. Verifique que todo esté correcto.',
        ].join('\n')
      );
      if (!confirmed) return;
    }

    this.isSavingManualSheet.set(true);
    try {
      if (this.manualSheetMode() === 'estructura') {
        const editingId = this.editingLotStructureId();
        const saved = editingId
          ? await this.api.updateLotStructure(editingId, sheetPayload)
          : await this.api.createLotStructure(sheetPayload);
        // Paso 1 → Paso 2 sin cerrar: la estructura recién guardada queda
        // preseleccionada y la planilla se hereda automáticamente.
        this.manualSheetMode.set('produccion');
        this.editingLotStructureId.set(null);
        this.onLotStructureSelected(saved.id);
        this.api.showToast(
          `Estructura ${saved.lotNumber} lista. La planilla quedó cargada desde esa estructura.`
        );
        return;
      }

      const structure = this.selectedLotStructure();
      if (!structure) {
        this.api.showToast(
          'Seleccione la estructura del lote creada en el Paso 1 antes de registrar la producción.',
          'error'
        );
        return;
      }
      if (structure.status !== 'activa') {
        this.api.showToast(
          `La estructura ${structure.lotNumber} ya está vinculada a la orden ${structure.linkedOrderNumber || 'correspondiente'}. Anule esa orden para volver a usarla.`,
          'error'
        );
        return;
      }
      if (
        !isCanonicalLotNumber(structure.lotNumber) ||
        normalizeLotNumber(structure.lotNumber) !== sheetPayload.lotNumber
      ) {
        this.api.showToast(
          `El lote indicado (${sheetPayload.lotNumber}) no coincide con la estructura seleccionada (${structure.lotNumber}).`,
          'error'
        );
        return;
      }
      const confirmed = window.confirm(
        [
          `¿Registrar la producción del lote ${structure.lotNumber}?`,
          '',
          `Fecha de producción: ${sheetPayload.productionDate}`,
          `EXP: ${sheetPayload.expirationDate || 'sin definir'}`,
          `Marmitas: ${sheetPayload.marmitas.length}`,
          `Presentaciones: ${presentationRows.length}`,
          `Unidades: ${this.round(totalUnits, 2)}`,
          '',
          'Se guardarán la fecha y la EXP en la estructura y se descontará inventario cuando corresponda. Esta acción no se puede deshacer.',
        ].join('\n')
      );
      if (!confirmed) return;

      // El servidor usa la estructura como fuente de verdad de las marmitas.
      // Persistimos la planilla actual (incluida la cantidad de filas) antes de
      // crear la orden para que la producción refleje lo capturado en pantalla.
      await this.api.updateLotStructure(structure.id, sheetPayload, {
        silent: true,
      });
      await this.api.createManualSheetProductionOrder({
        ...sheetPayload,
        lotStructureId: structure.id,
        // Only admin/master may consume stock. Supervisors register the sheet
        // and leave it in draft for later processing.
        processImmediately: this.isAdminOrMaster(),
      });
      this.closeManualSheetModal();
    } catch {
      // The API service already reports the error; keep the modal open so the
      // operator can correct the sheet without losing the captured data.
    } finally {
      this.isSavingManualSheet.set(false);
    }
  }

  public openManualSheetDetails(order: ProductionOrder) {
    this.selectedManualSheetOrder.set(order);
    this.isManualSheetDetailModalOpen.set(true);
  }

  public closeManualSheetDetails() {
    this.isManualSheetDetailModalOpen.set(false);
    this.selectedManualSheetOrder.set(null);
  }

  /** Abre la planilla manual cuando existe; si no, el detalle de ejecución de la orden. */
  public openProductionOrderDetails(order: ProductionOrder) {
    if (order.manualSheet) {
      this.openManualSheetDetails(order);
      return;
    }
    this.selectedOrderForDetails.set(order);
    this.isOrderDetailsModalOpen.set(true);
  }

  public closeProductionOrderDetails() {
    this.isOrderDetailsModalOpen.set(false);
    this.selectedOrderForDetails.set(null);
  }

  // --- MANUAL PRODUCTION ORDERS (ADMIN ONLY) ---

  private buildFormulaGroup(recipeId = '', batchCount = 1) {
    return new FormGroup({
      recipeId: new FormControl<string>(recipeId, {
        nonNullable: true,
        validators: [Validators.required],
      }),
      batchCount: new FormControl<number>(batchCount, {
        nonNullable: true,
        validators: [Validators.required, Validators.min(1)],
      }),
    });
  }

  public addManualFormula(recipeId = '') {
    this.manualFormulas.push(
      this.buildFormulaGroup(recipeId || this.recipes()[0]?.id || '', 1)
    );
  }

  public removeManualFormula(index: number) {
    if (this.manualFormulas.length <= 1) {
      this.api.showToast('La orden debe contener al menos una fórmula.', 'error');
      return;
    }
    this.manualFormulas.removeAt(index);
  }

  private autoManualLot(productionDate = new Date().toISOString().slice(0, 10)): string {
    return suggestNextLotNumber(
      [...this.api.lotStructures(), ...this.api.productionOrders()],
      productionDate
    );
  }

  private defaultProductName(): string {
    return this.recipes()[0]?.flavor?.trim() || 'Guayaba Criolla';
  }

  public openNewManualOrder() {
    if (!this.api.hasPermission('production', 'canEdit')) {
      this.api.showToast('No tiene permiso para crear órdenes manuales.', 'error');
      return;
    }
    this.editingManualOrderId.set(null);
    this.manualOrderForm.patchValue({
      lotNumber: this.autoManualLot(),
      commitmentReference: '',
      operatorNotes: '',
      processImmediately: false,
    });
    this.manualFormulas.clear();
    this.addManualFormula();
    this.isManualOrderModalOpen.set(true);
  }

  public openEditManualOrder(order: ProductionOrder) {
    if (!this.isAdminOrMaster()) {
      this.api.showToast('Solo el Administrador o el Master puede editar órdenes manuales.', 'error');
      return;
    }
    if (order.status !== 'borrador') {
      this.api.showToast('Solo se pueden editar órdenes manuales en borrador.', 'error');
      return;
    }
    this.editingManualOrderId.set(order.id);
    this.manualOrderForm.patchValue({
      lotNumber: order.lotNumber,
      commitmentReference: order.commitmentReference || '',
      operatorNotes: order.operatorNotes || '',
      processImmediately: false,
    });
    this.manualFormulas.clear();
    const formulas =
      order.formulas && order.formulas.length > 0
        ? order.formulas
        : [{recipeId: order.recipeId, batchCount: order.batchCount}];
    for (const formula of formulas) {
      this.manualFormulas.push(
        this.buildFormulaGroup(formula.recipeId, formula.batchCount)
      );
    }
    this.isManualOrderModalOpen.set(true);
  }

  public closeManualOrderModal() {
    this.isManualOrderModalOpen.set(false);
    this.editingManualOrderId.set(null);
  }

  public formulaPreview(index: number) {
    const group = this.manualFormulas.at(index);
    const recipe = this.recipes().find(
      (r) => r.id === group?.controls.recipeId.value
    );
    if (!recipe) return null;
    const batchCount = Number(group?.controls.batchCount.value) || 1;
    return {
      name: recipe.name,
      units: recipe.batchSizeUnits * batchCount,
    };
  }

  public manualTotalUnits(order: ProductionOrder): number {
    if (order.formulas && order.formulas.length > 0) {
      return order.formulas.reduce((sum, formula) => sum + formula.targetUnits, 0);
    }
    return order.targetUnits;
  }

  public manualStatusLabel(order: ProductionOrder): string {
    switch (order.status) {
      case 'borrador':
        return 'Borrador';
      case 'anulada':
        return 'Anulada';
      case 'completada':
        return 'Procesada · Inventario comprometido';
      case 'en_proceso':
        return 'En proceso';
      default:
        return order.status;
    }
  }

  public async submitManualOrder() {
    if (!this.isAdminOrMaster()) {
      this.api.showToast('Solo el Administrador o el Master puede gestionar órdenes manuales.', 'error');
      return;
    }
    if (this.manualFormulas.length === 0) {
      this.api.showToast('Agrega al menos una fórmula a la orden.', 'error');
      return;
    }
    if (this.manualOrderForm.invalid) {
      this.manualOrderForm.markAllAsTouched();
      return;
    }

    const v = this.manualOrderForm.getRawValue();
    const formulas = v.formulas.map((formula) => ({
      recipeId: formula.recipeId,
      batchCount: Number(formula.batchCount),
    }));
    const editingId = this.editingManualOrderId();

    if (editingId) {
      await this.api.updateManualProductionOrder(editingId, {
        formulas,
        lotNumber: v.lotNumber,
        commitmentReference: v.commitmentReference || undefined,
        operatorNotes: v.operatorNotes || undefined,
      });
    } else {
      await this.api.createManualProductionOrder({
        formulas,
        lotNumber: v.lotNumber,
        commitmentReference: v.commitmentReference || undefined,
        operatorNotes: v.operatorNotes || undefined,
        processImmediately: v.processImmediately,
      });
    }
    this.closeManualOrderModal();
  }

  public async deleteManualOrder(order: ProductionOrder) {
    if (!this.isAdminOrMaster()) {
      this.api.showToast('Solo el Administrador o el Master puede eliminar órdenes manuales.', 'error');
      return;
    }
    if (
      confirm(
        `¿Eliminar la orden manual ${order.orderNumber}? Esta acción queda auditada.`
      )
    ) {
      await this.api.deleteManualProductionOrder(order.id);
    }
  }

  public async processManualOrder(order: ProductionOrder) {
    if (!this.isAdminOrMaster()) {
      this.api.showToast('Solo el Administrador o el Master puede procesar órdenes manuales.', 'error');
      return;
    }
    if (
      confirm(
        `¿Procesar la orden ${order.orderNumber}? Se consumirán las materias primas y las unidades producidas quedarán en inventario comprometido.`
      )
    ) {
      await this.api.processManualProductionOrder(order.id);
    }
  }

  public async annulManualOrder(order: ProductionOrder) {
    if (!this.isAdminOrMaster()) {
      this.api.showToast('Solo el Administrador o el Master puede anular órdenes manuales.', 'error');
      return;
    }
    if (
      confirm(
        `¿Anular la orden ${order.orderNumber}? Se revertirán las materias primas y el inventario comprometido.`
      )
    ) {
      await this.api.annulManualProductionOrder(order.id);
    }
  }

  // --- EXPORT FUNCTIONALITY: PRODUCTION ORDERS ---

  public exportProductionCsv() {
    const isBs = this.currencyMode() === 'Bs';
    const rate = this.api.exchangeRates()?.currentUsd || 48.35;
    const headers = [
      'Nro. Orden',
      'Lote',
      'Receta / Sabor',
      'Unidades Meta',
      'Fecha Creación',
      'Estado',
      'Cliente MTO',
      'Tasa Usada (Bs./USD)',
      `Costo Directo MP (${isBs ? 'Bs.' : 'USD'})`,
      `Costo Total (${isBs ? 'Bs.' : 'USD'})`,
      `Costo Unitario (${isBs ? 'Bs.' : 'USD'})`,
    ];

    const rows = this.productionOrders().map(o => {
      const orderRate = rate;
      const directMat = isBs ? o.directMaterialCost * orderRate : o.directMaterialCost;
      const totalCost = isBs ? (o.totalCost ?? o.totalProductionCost) * orderRate : (o.totalCost ?? o.totalProductionCost);
      const unitCost = isBs ? o.unitCost * orderRate : o.unitCost;

      return [
        o.orderNumber,
        o.lotNumber,
        o.recipeName,
        o.targetUnits,
        o.createdAt || o.startDate,
        o.status,
        o.customerName || 'Stock General',
        formatVeNumber(orderRate, 2),
        formatVeNumber(directMat, 2),
        formatVeNumber(totalCost, 2),
        formatVeNumber(unitCost, 2),
      ];
    });

    exportToCsv(`ordenes_produccion_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  }

  public exportProductionExcel() {
    const isBs = this.currencyMode() === 'Bs';
    const rate = this.api.exchangeRates()?.currentUsd || 48.35;
    const headers = [
      'Nro. Orden',
      'Lote',
      'Receta / Sabor',
      'Unidades Meta',
      'Fecha Creación',
      'Estado',
      'Cliente MTO',
      'Tasa Usada (Bs./USD)',
      `Costo Directo MP (${isBs ? 'Bs.' : 'USD'})`,
      `Costo Total (${isBs ? 'Bs.' : 'USD'})`,
      `Costo Unitario (${isBs ? 'Bs.' : 'USD'})`,
    ];

    const rows = this.productionOrders().map(o => {
      const orderRate = rate;
      const directMat = isBs ? o.directMaterialCost * orderRate : o.directMaterialCost;
      const totalCost = isBs ? (o.totalCost ?? o.totalProductionCost) * orderRate : (o.totalCost ?? o.totalProductionCost);
      const unitCost = isBs ? o.unitCost * orderRate : o.unitCost;

      return [
        o.orderNumber,
        o.lotNumber,
        o.recipeName,
        o.targetUnits,
        o.createdAt || o.startDate,
        o.status,
        o.customerName || 'Stock General',
        orderRate,
        directMat,
        totalCost,
        unitCost,
      ];
    });

    exportToExcel(`ordenes_produccion_${new Date().toISOString().slice(0, 10)}.xls`, 'Órdenes Producción', headers, rows, {
      fiscal: this.api.fiscalSettings(),
    });
  }

  public exportProductionPdf() {
    const isBs = this.currencyMode() === 'Bs';
    const rate = this.api.exchangeRates()?.currentUsd || 48.35;
    const headers = [
      'Orden',
      'Lote',
      'Receta',
      'Uds',
      'Estado',
      'Cliente MTO',
      'Tasa',
      `Costo MP (${isBs ? 'Bs.' : '$'})`,
      `Costo Total (${isBs ? 'Bs.' : '$'})`,
    ];

    const rows = this.productionOrders().map(o => {
      const orderRate = rate;
      const directMat = isBs ? o.directMaterialCost * orderRate : o.directMaterialCost;
      const totalCost = isBs ? (o.totalCost ?? o.totalProductionCost) * orderRate : (o.totalCost ?? o.totalProductionCost);

      return [
        o.orderNumber,
        o.lotNumber,
        o.recipeName,
        o.targetUnits,
        o.status,
        o.customerName || 'Stock General',
        `Bs. ${formatVeNumber(orderRate, 2)}`,
        formatVeNumber(directMat, 2),
        formatVeNumber(totalCost, 2),
      ];
    });

    void exportToPdf({
      title: 'Reporte de Órdenes de Producción y Cocción de Mermeladas (MTO)',
      subtitle: `Moneda de reporte: ${isBs ? 'Bolívares (Bs.)' : 'Dólares (USD)'} | Tasa de referencia: Bs. ${formatVeNumber(rate, 2)}`,
      fiscal: this.api.fiscalSettings(),
      headers,
      rows,
    });
  }
}
