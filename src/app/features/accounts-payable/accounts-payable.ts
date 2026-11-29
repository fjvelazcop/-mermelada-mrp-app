import {ChangeDetectionStrategy, Component, computed, inject, signal} from '@angular/core';
import {DatePipe} from '@angular/common';
import {FormControl, FormGroup, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import {ModuleHelpComponent} from '../../shared/components/module-help/module-help';
import {Expense, Payable, PayablePayment} from '../../core/models/erp.models';
import {ErpApiService} from '../../core/services/erp-api.service';
import {formatVeNumber, VeCurrencyPipe, VeNumberPipe} from '../../core/pipes/ve-currency.pipe';
import {
  VENEZUELAN_BANKS,
  bankLabel,
  findBank,
} from '../../core/data/venezuelan-banks';
import {exportToCsv, exportToExcel, exportToPdf} from '../../core/utils/export.utils';
import {defaultDocumentRate} from '../../core/utils/exchange-rate.utils';
import {
  buildPayableRows,
  computePayableTotals,
  filterPayables,
  payableOutstanding,
  paymentTermsToDays,
  PayableSort,
  sortPayables,
  summarizeBySupplier,
} from './payables.calculations';
import {
  PayableAgingBucket,
  PayableFilters,
  PayableOrigin,
  PayableOriginFilter,
  PayableRow,
  PayableStatusFilter,
} from './payables.model';

const BUCKET_LABELS: Record<PayableAgingBucket, string> = {
  corriente: 'Corriente',
  '1-30': '1 – 30 días',
  '31-60': '31 – 60 días',
  '61-90': '61 – 90 días',
  '>90': 'Más de 90 días',
};

const STATUS_LABELS: Record<PayableRow['status'], string> = {
  pendiente: 'Pendiente',
  parcial: 'Pago parcial',
  vencida: 'Vencida',
  pagada: 'Pagada',
  anulada: 'Anulada',
};

const ORIGIN_LABELS: Record<PayableOrigin, string> = {
  compra_inventario: 'Compra Inventario',
  manual: 'Gasto / CxP Manual',
};

@Component({
  selector: 'app-accounts-payable',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, MatIconModule, ReactiveFormsModule, VeCurrencyPipe, VeNumberPipe, ModuleHelpComponent],
  templateUrl: './accounts-payable.html',
})
export class AccountsPayableComponent {
  public api = inject(ErpApiService);

  public readonly bucketLabels = BUCKET_LABELS;
  public readonly statusLabels = STATUS_LABELS;
  public readonly agingBuckets: PayableAgingBucket[] = [
    'corriente',
    '1-30',
    '31-60',
    '61-90',
    '>90',
  ];
  public readonly bucketOptions: (PayableAgingBucket | 'todos')[] = [
    'todos',
    ...this.agingBuckets,
  ];
  public readonly sortOptions: {value: PayableSort; label: string}[] = [
    {value: 'dueDate', label: 'Vencimiento'},
    {value: 'balance', label: 'Saldo'},
    {value: 'supplier', label: 'Proveedor'},
  ];
  public readonly originOptions: PayableOriginFilter[] = [
    'todos',
    'compra_inventario',
    'manual',
  ];
  public readonly banks = VENEZUELAN_BANKS;
  public readonly bankLabel = bankLabel;
  public readonly findBank = findBank;
  public readonly bankPaymentMethods = [
    {value: 'transferencia_bancaria', label: 'Transferencia bancaria'},
    {value: 'pago_movil', label: 'Pago móvil'},
    {value: 'tarjeta', label: 'Tarjeta'},
    {value: 'zelle', label: 'Zelle'},
  ];

  public searchTerm = signal<string>('');
  public statusFilter = signal<PayableStatusFilter>('todos');
  public bucketFilter = signal<PayableAgingBucket | 'todos'>('todos');
  public originFilter = signal<PayableOriginFilter>('todos');
  public supplierFilter = signal<string>('');
  public groupBySupplier = signal<boolean>(false);
  public currencyMode = signal<'USD' | 'Bs'>('USD');
  public sortBy = signal<PayableSort>('dueDate');

  public isCreateModalOpen = signal<boolean>(false);
  public isPayModalOpen = signal<boolean>(false);
  public isHistoryOpen = signal<boolean>(false);
  public payingPayable = signal<Payable | null>(null);
  public historyPayable = signal<Payable | null>(null);
  public paymentHistory = signal<PayablePayment[]>([]);
  public generatedExpense = signal<Expense | null>(null);
  public saving = signal<boolean>(false);

  private readonly today = new Date();

  public canCreate = computed(() => this.api.hasPermission('expenses', 'canCreate'));
  public canEdit = computed(() => this.api.hasPermission('expenses', 'canEdit'));
  public canExport = computed(() => this.api.hasPermission('expenses', 'canExport'));
  public currency = computed(() => (this.currencyMode() === 'Bs' ? 'Bs.' : '$'));

  public rows = computed(() =>
    buildPayableRows({
      payables: this.api.payables(),
      payments: this.api.payablePayments(),
      movements: this.api.inventoryMovements(),
      today: this.today,
    })
  );

  public filteredRows = computed(() =>
    filterPayables(this.rows(), {
      search: this.searchTerm(),
      status: this.statusFilter(),
      bucket: this.bucketFilter(),
      supplierId: this.supplierFilter() || undefined,
      origin: this.originFilter(),
    } as PayableFilters)
  );

  public originCounts = computed(() => {
    const rows = this.rows();
    return {
      compra_inventario: rows.filter((row) => row.origin === 'compra_inventario').length,
      manual: rows.filter((row) => row.origin === 'manual').length,
    };
  });

  public sortedRows = computed(() => sortPayables(this.filteredRows(), this.sortBy()));
  public totals = computed(() => computePayableTotals(this.filteredRows(), this.today));
  public supplierSummaries = computed(() => summarizeBySupplier(this.filteredRows()));
  public reportDate = this.today.toLocaleDateString('es-VE');

  public createForm = new FormGroup({
    supplierId: new FormControl<string>(''),
    supplierName: new FormControl<string>('', {nonNullable: true, validators: [Validators.required]}),
    taxId: new FormControl<string>(''),
    invoiceNumber: new FormControl<string>('', {nonNullable: true, validators: [Validators.required]}),
    controlNumber: new FormControl<string>(''),
    issueDate: new FormControl<string>(this.today.toISOString().slice(0, 10), {
      nonNullable: true,
      validators: [Validators.required],
    }),
    dueDate: new FormControl<string>('', {nonNullable: true, validators: [Validators.required]}),
    amountUsd: new FormControl<number>(0, {nonNullable: true, validators: [Validators.min(0.01), Validators.required]}),
    exchangeRateUsed: new FormControl<number>(defaultDocumentRate(this.api.exchangeRates()), {
      nonNullable: true,
      validators: [Validators.min(0.01)],
    }),
    taxAmountUsd: new FormControl<number>(0),
    category: new FormControl<string>('materia_prima', {nonNullable: true}),
    notes: new FormControl<string>(''),
  });

  public payForm = new FormGroup({
    bankCode: new FormControl<string>('', {nonNullable: true, validators: [Validators.required]}),
    accountCode: new FormControl<string>('1.01.02', {nonNullable: true}),
    paymentMethod: new FormControl<string>('transferencia_bancaria', {nonNullable: true}),
    reference: new FormControl<string>('', {nonNullable: true, validators: [Validators.required]}),
    amountUsd: new FormControl<number>(0, {nonNullable: true, validators: [Validators.min(0.01)]}),
    exchangeRateUsed: new FormControl<number>(defaultDocumentRate(this.api.exchangeRates()), {
      nonNullable: true,
      validators: [Validators.min(0.01)],
    }),
    paidAt: new FormControl<string>(new Date().toISOString().slice(0, 10), {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^\d{4}-\d{2}-\d{2}$/)],
    }),
  });

  public bucketLabel(bucket: PayableAgingBucket): string {
    return BUCKET_LABELS[bucket];
  }

  public filterBucketLabel(option: PayableAgingBucket | 'todos'): string {
    return option === 'todos' ? 'Todas' : BUCKET_LABELS[option];
  }

  public originLabel(option: PayableOriginFilter): string {
    return option === 'todos' ? 'Todos los orígenes' : ORIGIN_LABELS[option];
  }

  public bucketTotals(bucket: PayableAgingBucket): {count: number; usd: number} {
    return computePayableTotals(this.rows(), this.today).buckets[bucket];
  }

  public statusLabel(row: PayableRow): string {
    return STATUS_LABELS[row.status];
  }

  public displayAmount(valueUsd: number, exchangeRateUsed: number): number {
    return this.currencyMode() === 'Bs'
      ? Number((valueUsd * exchangeRateUsed).toFixed(2))
      : valueUsd;
  }

  public resetFilters(): void {
    this.searchTerm.set('');
    this.statusFilter.set('todos');
    this.bucketFilter.set('todos');
    this.originFilter.set('todos');
    this.supplierFilter.set('');
    this.groupBySupplier.set(false);
    this.sortBy.set('dueDate');
  }

  public onSupplierChange(id: string): void {
    this.createForm.patchValue({supplierId: id});
    if (!id) return;
    const supplier = this.api.suppliers().find((candidate) => candidate.id === id);
    if (!supplier) return;
    const days = paymentTermsToDays(supplier.paymentTerms);
    const issue = this.createForm.controls.issueDate.value;
    const base = issue ? new Date(`${issue}T00:00:00`) : new Date();
    if (days > 0 && !this.createForm.controls.dueDate.value) {
      base.setDate(base.getDate() + days);
      this.createForm.patchValue({
        supplierName: supplier.businessName,
        taxId: supplier.taxId,
        dueDate: base.toISOString().slice(0, 10),
      });
    } else {
      this.createForm.patchValue({supplierName: supplier.businessName, taxId: supplier.taxId});
    }
  }

  public openCreateModal(): void {
    if (!this.canCreate()) return;
    const issueDate = new Date().toISOString().slice(0, 10);
    const rate = defaultDocumentRate(this.api.exchangeRates(), issueDate);
    this.createForm.reset({
      supplierId: '',
      supplierName: '',
      taxId: '',
      invoiceNumber: '',
      controlNumber: '',
      issueDate,
      dueDate: '',
      amountUsd: 0,
      exchangeRateUsed: rate,
      taxAmountUsd: 0,
      category: 'materia_prima',
      notes: '',
    });
    this.isCreateModalOpen.set(true);
  }

  public closeCreateModal(): void {
    this.isCreateModalOpen.set(false);
  }

  public async submitPayable(): Promise<void> {
    if (this.createForm.invalid || this.saving()) return;
    const value = this.createForm.getRawValue();
    this.saving.set(true);
    try {
      await this.api.addPayable({
        supplierId: value.supplierId || undefined,
        supplierName: value.supplierName.trim(),
        taxId: value.taxId?.trim() || undefined,
        invoiceNumber: value.invoiceNumber.trim(),
        controlNumber: value.controlNumber?.trim() || undefined,
        issueDate: value.issueDate,
        dueDate: value.dueDate,
        amountUsd: Number(value.amountUsd),
        exchangeRateUsed: Number(value.exchangeRateUsed),
        amountBs: Number((Number(value.amountUsd) * Number(value.exchangeRateUsed)).toFixed(2)),
        taxAmountUsd: Number(value.taxAmountUsd) || undefined,
        category: value.category,
        status: 'pendiente',
        notes: value.notes?.trim() || undefined,
      });
      this.closeCreateModal();
    } finally {
      this.saving.set(false);
    }
  }

  public outstandingFor(payable: Payable): number {
    return payableOutstanding(
      payable,
      this.api.payablePayments().filter((payment) => payment.payableId === payable.id)
    );
  }

  /** Abonos ya registrados de una factura, ordenados por fecha de pago. */
  public paymentsFor(payable: Payable): PayablePayment[] {
    return this.api
      .payablePayments()
      .filter((payment) => payment.payableId === payable.id)
      .sort((a, b) => b.paidAt.localeCompare(a.paidAt));
  }

  /** Equivalente en Bs. del pago que se está capturando, con la tasa elegida. */
  public paymentAmountBs(): number {
    const value = this.payForm.getRawValue();
    return Number((Number(value.amountUsd) * Number(value.exchangeRateUsed)).toFixed(2));
  }

  /** Saldo que quedaría después de aplicar el pago capturado. */
  public balanceAfterPayment(payable: Payable): number {
    const amount = Number(this.payForm.controls.amountUsd.value) || 0;
    return Number(Math.max(0, this.outstandingFor(payable) - amount).toFixed(2));
  }

  public openPayModal(payable: Payable): void {
    if (!this.canEdit() || this.outstandingFor(payable) <= 0) return;
    this.payingPayable.set(payable);
    this.generatedExpense.set(null);
    const rate = payable.exchangeRateUsed || this.api.exchangeRates()?.currentUsd || 48.35;
    this.payForm.reset({
      bankCode: '',
      accountCode: '1.01.02',
      paymentMethod: 'transferencia_bancaria',
      reference: '',
      amountUsd: this.outstandingFor(payable),
      exchangeRateUsed: rate,
      paidAt: new Date().toISOString().slice(0, 10),
    });
    this.isPayModalOpen.set(true);
  }

  public closePayModal(): void {
    this.isPayModalOpen.set(false);
    this.payingPayable.set(null);
    this.generatedExpense.set(null);
  }

  public async submitPayment(): Promise<void> {
    const payable = this.payingPayable();
    if (!payable || this.payForm.invalid || this.saving()) return;
    const value = this.payForm.getRawValue();
    const bank = findBank(value.bankCode);
    if (!bank) {
      this.api.showToast('Selecciona un banco receptor del catálogo oficial SUDEBAN.', 'error');
      return;
    }
    if (Number(value.amountUsd) > this.outstandingFor(payable) + 0.01) {
      this.api.showToast(
        `El monto supera el saldo pendiente ($${formatVeNumber(this.outstandingFor(payable), 2)}).`,
        'error'
      );
      return;
    }
    const reference = value.reference.trim().toLowerCase();
    const payments = this.api.payablePayments().filter((entry) => entry.payableId === payable.id);
    if (payments.some((entry) => entry.reference.trim().toLowerCase() === reference)) {
      this.api.showToast('Esa referencia ya fue registrada para esta factura.', 'error');
      return;
    }

    this.saving.set(true);
    try {
      const result = await this.api.payPayable(payable.id, {
        bankCode: bank.code,
        bankName: bank.name,
        accountCode: value.accountCode || undefined,
        paymentMethod: value.paymentMethod as PayablePayment['paymentMethod'],
        reference: value.reference.trim(),
        amountUsd: Number(value.amountUsd),
        exchangeRateUsed: Number(value.exchangeRateUsed),
        paidAt: value.paidAt,
      });
      this.generatedExpense.set(result.expense ?? null);
      this.closePayModal();
      this.api.showToast(
        result.expense
          ? 'Factura saldada. Se generó el comprobante de egreso para el Libro de Compras.'
          : 'Pago registrado correctamente.',
        'success'
      );
    } finally {
      this.saving.set(false);
    }
  }

  public openHistory(payable: Payable): void {
    this.historyPayable.set(payable);
    this.paymentHistory.set(
      this.api
        .payablePayments()
        .filter((payment) => payment.payableId === payable.id)
        .sort((a, b) => b.paidAt.localeCompare(a.paidAt))
    );
    this.isHistoryOpen.set(true);
  }

  public closeHistory(): void {
    this.isHistoryOpen.set(false);
    this.historyPayable.set(null);
    this.paymentHistory.set([]);
  }

  public async annulPayable(payable: Payable): Promise<void> {
    if (!this.canEdit() || payable.status === 'anulada') return;
    if (!window.confirm(`¿Anular la factura por pagar ${payable.payableNumber}?`)) return;
    await this.api.updatePayable(payable.id, {status: 'anulada'});
  }

  public export(format: 'csv' | 'excel' | 'pdf'): void {
    if (!this.canExport()) return;
    const rows = this.sortedRows();
    if (!rows.length) {
      this.api.showToast('No hay datos para exportar con los filtros actuales.', 'error');
      return;
    }
    const headers = [
      'Factura por pagar',
      'Proveedor',
      'RIF',
      'Nro. factura',
      'Nro. control',
      'Origen',
      'Emisión',
      'Vencimiento',
      'Días vencido',
      'Estado',
      'Total USD',
      'Pagado USD',
      'Saldo USD',
      'Saldo Bs.',
      'Tasa Bs./USD',
    ];
    const dataRows = rows.map((row) => [
      row.payableNumber,
      row.supplierName,
      row.taxId,
      row.invoiceNumber,
      row.controlNumber ?? '',
      `${this.originLabel(row.origin)}${row.linkedMovementCount ? ` (${row.linkedMovementCount} líneas)` : ''}`,
      row.issueDate,
      row.dueDate,
      row.daysOverdue,
      this.statusLabel(row),
      row.totalUsd,
      row.paidUsd,
      row.balanceUsd,
      row.balanceBs,
      row.exchangeRateUsed,
    ]);
    const filename = `cuentas-por-pagar-${this.today.toISOString().slice(0, 10)}`;
    const settings = this.api.fiscalSettings();
    const metadata = {
      fiscal: settings,
      empresa: settings?.companyName,
      rif: settings?.companyTaxId,
      direccionFiscal: settings?.fiscalAddress,
      fecha: this.reportDate,
      tasaCambio: formatVeNumber(this.api.exchangeRates()?.currentUsd || 48.35),
      moneda: 'USD / Bs.',
    };
    const totals = this.totals();
    if (format === 'csv') {
      exportToCsv(filename, headers, dataRows);
      return;
    }
    if (format === 'excel') {
      exportToExcel(filename, 'Cuentas por pagar', headers, dataRows, metadata);
      return;
    }
    void exportToPdf({
      title: 'Cuentas por pagar',
      subtitle: `Saldo pendiente por proveedor al ${this.reportDate}`,
      empresa: metadata.empresa,
      rif: metadata.rif,
      fiscal: settings,
      fiscalAddress: metadata.direccionFiscal,
      exchangeRateUsed: this.api.exchangeRates()?.currentUsd || 48.35,
      currencyLabel: 'USD',
      headers,
      rows: dataRows,
      totals: [
        {label: 'Total por pagar USD', value: formatVeNumber(totals.balanceUsd)},
        {label: 'Total vencido USD', value: formatVeNumber(totals.overdueUsd)},
        {label: 'Proveedores con saldo', value: formatVeNumber(totals.supplierCount, 0)},
      ],
      notes:
        'Reporte generado desde el ERP. El origen se deriva de los movimientos de inventario vinculados; las compras a crédito se generan solas y no deben registrarse dos veces. Al saldar se genera el gasto para el Libro de Compras.',
    });
  }
}
