import {ChangeDetectionStrategy, Component, inject, signal, computed} from '@angular/core';
import {DatePipe} from '@angular/common';
import {ReactiveFormsModule, FormGroup, FormControl, Validators} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import {ModuleHelpComponent} from '../../shared/components/module-help/module-help';
import {ErpApiService} from '../../core/services/erp-api.service';
import {DeliveryNote, FiscalPaymentMethod, FiscalSaleCondition, FinishedGood, PresentationType, PriceTierType, SalesCollection, SalesOrder, SalesTaxCategory} from '../../core/models/erp.models';
import {VeCurrencyPipe, VeNumberPipe, formatVeNumber} from '../../core/pipes/ve-currency.pipe';
import {VENEZUELAN_BANKS, bankLabel, findBank} from '../../core/data/venezuelan-banks';
import {exportToCsv, exportToExcel, exportToPdf, downloadDeliveryNotePdf} from '../../core/utils/export.utils';
import {resolveFiscalIdentity} from '../../core/utils/fiscal-document.utils';
import {defaultDocumentRate} from '../../core/utils/exchange-rate.utils';
import {FiscalInvoicesComponent} from '../fiscal-invoices/fiscal-invoices';
import {AccountsReceivableComponent} from '../accounts-receivable/accounts-receivable';
import {outstandingForOrder} from './sales-collections';

/** Fecha local en formato YYYY-MM-DD para los inputs type="date". */
function toDateInputValue(date: Date): string {
  const offsetMs = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 10);
}

export interface PriceTierOption {
  tier: PriceTierType;
  label: string;
  shortLabel: string;
  description: string;
  price: number;
  marginPercent: number;
  profitPerUnit: number;
  priceBs: number;
}

/** Línea del carrito de borrador para un pedido con varios productos. */
export interface DraftOrderItem {
  uid: string;
  finishedGoodId: string;
  flavor: string;
  presentation: PresentationType;
  presentationLabel: string;
  quantity: number;
  unitPrice: number;
  priceTier: PriceTierType;
  baseCost: number;
  marginPercent: number;
  availableUnits: number;
}

@Component({
  selector: 'app-sales',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatIconModule,
    ModuleHelpComponent,
    ReactiveFormsModule,
    DatePipe,
    VeCurrencyPipe,
    VeNumberPipe,
    FiscalInvoicesComponent,
    AccountsReceivableComponent,
  ],
  templateUrl: './sales.html',
})
export class SalesComponent {
  public api = inject(ErpApiService);

  /** Main module tabs: delivery notes, accounts receivable and fiscal invoicing. */
  public activeSalesTab = signal<'notas' | 'cxc' | 'fiscal'>('notas');
  public canViewFiscalTab = computed(() => !this.api.isSupervisorPlanta());
  public canViewCxcTab = computed(() => !this.api.isSupervisorPlanta());

  public isNewOrderModalOpen = signal<boolean>(false);
  public isNewCustomerModalOpen = signal<boolean>(false);
  public isDeliveryNoteModalOpen = signal<boolean>(false);
  public exportCurrencyMode = signal<'USD' | 'Bs'>('USD');
  public isCollectModalOpen = signal<boolean>(false);
  /** Pedido cuya nota de entrega se está emitiendo (evita doble clic). */
  public generatingDeliveryNote = signal<string | null>(null);
  /** Moneda de captura del modal de cobro: el USD sigue siendo el valor canónico. */
  public collectCurrency = signal<'USD' | 'Bs'>('USD');
  public collectingOrder = signal<SalesOrder | null>(null);
  public collectingBankQuery = signal<string>('');
  /** Saldo pendiente del pedido en cobro; precarga el modal de abonos. */
  public collectingBalance = signal<number>(0);
  public isCollectionsDrawerOpen = signal<boolean>(false);
  public collectionsHistoryOrder = signal<SalesOrder | null>(null);
  public collectionsHistory = signal<SalesCollection[]>([]);
  public loadingCollections = signal<boolean>(false);
  public isOrderDetailModalOpen = signal<boolean>(false);
  public selectedOrderDetail = signal<SalesOrder | null>(null);
  public banks = VENEZUELAN_BANKS;
  public bankLabel = bankLabel;

  public selectedDeliveryNote = signal<DeliveryNote | null>(null);

  // Currency View Mode: 'USD' ($) or 'Bs' (Bolívares)
  public currencyMode = signal<'USD' | 'Bs'>('USD');

  // Product Autocomplete & 3-Tier Price Selection in New Order Modal
  public selectedProductId = signal<string>('');
  public productSearchQuery = signal<string>('');
  public isProductDropdownOpen = signal<boolean>(false);
  public selectedPriceTier = signal<PriceTierType>('mayorista');
  public currentUnitPrice = signal<number>(1.65);
  public currentExchangeRate = signal<number>(defaultDocumentRate(this.api.exchangeRates()));

  // Carrito de borrador: un pedido puede contener varios productos
  public draftOrderItems = signal<DraftOrderItem[]>([]);
  public draftSubtotal = computed<number>(() =>
    Number(this.draftOrderItems().reduce((acc, item) => acc + item.quantity * item.unitPrice, 0).toFixed(2))
  );
  public draftTotalCost = computed<number>(() =>
    Number(this.draftOrderItems().reduce((acc, item) => acc + item.quantity * item.baseCost, 0).toFixed(2))
  );
  public draftProfit = computed<number>(() => Number((this.draftSubtotal() - this.draftTotalCost()).toFixed(2)));

  // Forms
  public newCustomerForm = new FormGroup({
    businessName: new FormControl<string>('', {nonNullable: true, validators: [Validators.required]}),
    taxId: new FormControl<string>('', {nonNullable: true, validators: [Validators.required]}),
    nit: new FormControl<string>('', {nonNullable: true}),
    contactPerson: new FormControl<string>('', {nonNullable: true}),
    phone: new FormControl<string>('', {nonNullable: true}),
    email: new FormControl<string>('', {nonNullable: true}),
    address: new FormControl<string>('', {nonNullable: true, validators: [Validators.required]}),
    clientType: new FormControl<'panaderia' | 'fabricante_bocadillos' | 'pasteleria' | 'distribuidor' | 'otro'>('panaderia', {nonNullable: true}),
    creditLimit: new FormControl<number>(500, {nonNullable: true}),
    paymentTerms: new FormControl<string>('Contado contra entrega', {nonNullable: true}),
  });

  public newOrderForm = new FormGroup({
    customerId: new FormControl<string>('', {nonNullable: true, validators: [Validators.required]}),
    finishedGoodId: new FormControl<string>('', {nonNullable: true, validators: [Validators.required]}),
    quantity: new FormControl<number>(24, {nonNullable: true, validators: [Validators.required, Validators.min(1)]}),
    unitPrice: new FormControl<number>(1.65, {nonNullable: true, validators: [Validators.required, Validators.min(0.01)]}),
    taxCategory: new FormControl<SalesTaxCategory>('gravado', {nonNullable: true}),
    taxRatePercent: new FormControl<number>(16, {nonNullable: true, validators: [Validators.min(0), Validators.max(100)]}),
    saleCondition: new FormControl<FiscalSaleCondition>('contado', {nonNullable: true}),
    creditDays: new FormControl<number>(0, {nonNullable: true, validators: [Validators.min(0), Validators.max(365)]}),
    paymentMethod: new FormControl<FiscalPaymentMethod>('transferencia_bancaria', {nonNullable: true}),
    exchangeRateUsed: new FormControl<number>(defaultDocumentRate(this.api.exchangeRates()), {nonNullable: true, validators: [Validators.required, Validators.min(1)]}),
    orderDate: new FormControl<string>(toDateInputValue(new Date()), {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^\d{4}-\d{2}-\d{2}$/)],
    }),
    deliveryDate: new FormControl<string>(toDateInputValue(new Date(Date.now() + 86400000 * 3)), {nonNullable: true}),
    notes: new FormControl<string>('', {nonNullable: true}),
  });

  /** Plazos de crédito ofrecidos por la empresa, en días. */
  public creditDayOptions = [7, 15, 30, 45, 60, 90, 120, 180];

  constructor() {
    this.newOrderForm.controls.taxCategory.valueChanges.subscribe((category) => {
      // Exento y no sujeto no causan IVA: la alícuota debe quedar en 0. Al
      // volver a gravado se restaura la alícuota vigente (16 % por ahora).
      this.newOrderForm.controls.taxRatePercent.setValue(
        this.taxRateForCategory(category),
        {emitEvent: false}
      );
    });
  }

  private taxRateForCategory(category: SalesTaxCategory): number {
    return category === 'gravado'
      ? Number(this.fiscalSettings()?.taxRatePercent ?? 16)
      : 0;
  }

  /** Deriva el plazo de crédito desde las condiciones del cliente. */
  private creditDaysForCustomer(paymentTerms?: string): number {
    if (!paymentTerms) return 30;
    const normalized = paymentTerms.toLowerCase();
    const match = normalized.match(/(\d+)\s*d[ií]as?/);
    if (match) {
      const days = Number(match[1]);
      if (Number.isFinite(days) && days > 0) return days;
    }
    return 30;
  }

  /** Cobro bancario de un pedido (banco receptor obligatorio). */
  public collectForm = new FormGroup({
    bankCode: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    accountCode: new FormControl<string>('1.01.02', {nonNullable: true}),
    paymentMethod: new FormControl<
      'transferencia_bancaria' | 'pago_movil' | 'tarjeta' | 'zelle'
    >('transferencia_bancaria', {nonNullable: true}),
    reference: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    amountUsd: new FormControl<number>(0, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0.01)],
    }),
    /** Monto capturado cuando el modal opera en bolívares; se sincroniza con amountUsd. */
    amountBs: new FormControl<number>(0, {nonNullable: true}),
    exchangeRateUsed: new FormControl<number>(defaultDocumentRate(this.api.exchangeRates()), {
      nonNullable: true,
      validators: [Validators.required, Validators.min(1)],
    }),
    paymentDate: new FormControl<string>(toDateInputValue(new Date()), {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^\d{4}-\d{2}-\d{2}$/)],
    }),
  });

  public customers = computed(() => this.api.customers());
  public salesOrders = computed(() => this.api.salesOrders());
  public deliveryNotes = computed(() => this.api.deliveryNotes());
  /** Solo productos activos (o legados sin estado) pueden venderse. */
  public finishedGoods = computed(() =>
    this.api.finishedGoods().filter((item) => !item.status || item.status === 'activo')
  );
  public fiscalSettings = computed(() => this.api.fiscalSettings());

  // Filtered finished goods for autocomplete dropdown
  public filteredProducts = computed<FinishedGood[]>(() => {
    const query = this.productSearchQuery().trim().toLowerCase();
    const all = this.finishedGoods();
    if (!query) return all;
    return all.filter(p =>
      p.flavor.toLowerCase().includes(query) ||
      p.code.toLowerCase().includes(query) ||
      p.presentationLabel.toLowerCase().includes(query)
    );
  });

  // Selected finished good in the modal
  public selectedFinishedGood = computed<FinishedGood | null>(() => {
    const id = this.selectedProductId();
    const all = this.finishedGoods();
    return all.find(p => p.id === id) || all[0] || null;
  });

  // Available 3 price tiers for the currently selected product with profit margins
  public availablePriceTiers = computed<PriceTierOption[]>(() => {
    const fg = this.selectedFinishedGood();
    if (!fg) return [];
    const rate = this.currentExchangeRate();
    const baseCost = fg.baseCost;

    const wholesalePrice = fg.suggestedWholesalePrice;
    const retailPrice = fg.suggestedRetailPrice;
    const specialPrice = fg.suggestedSpecialPrice || Number((baseCost * 1.35).toFixed(2));

    const calcMargin = (price: number) => {
      if (price <= 0) return 0;
      return Number((((price - baseCost) / price) * 100).toFixed(1));
    };

    return [
      {
        tier: 'mayorista',
        label: 'Mayorista / Distribuidor',
        shortLabel: 'Mayorista',
        description: 'Panaderías, distribuidores y compras recurrentes',
        price: wholesalePrice,
        marginPercent: calcMargin(wholesalePrice),
        profitPerUnit: Number((wholesalePrice - baseCost).toFixed(2)),
        priceBs: Number((wholesalePrice * rate).toFixed(2)),
      },
      {
        tier: 'detal',
        label: 'Detal / Minorista',
        shortLabel: 'Detal',
        description: 'Venta por menor, tiendas directas o consumidor final',
        price: retailPrice,
        marginPercent: calcMargin(retailPrice),
        profitPerUnit: Number((retailPrice - baseCost).toFixed(2)),
        priceBs: Number((retailPrice * rate).toFixed(2)),
      },
      {
        tier: 'especial',
        label: 'Especial / Institucional',
        shortLabel: 'Especial',
        description: 'Convenios por alto volumen, franquicias y corporativo',
        price: specialPrice,
        marginPercent: calcMargin(specialPrice),
        profitPerUnit: Number((specialPrice - baseCost).toFixed(2)),
        priceBs: Number((specialPrice * rate).toFixed(2)),
      },
    ];
  });

  // Live profit margin calculation for currently entered price
  public currentPricingAnalysis = computed(() => {
    const fg = this.selectedFinishedGood();
    const unitPrice = this.currentUnitPrice();
    const baseCost = fg ? fg.baseCost : 0;
    const rate = this.currentExchangeRate();

    const profitPerUnit = Number((unitPrice - baseCost).toFixed(2));
    const marginPercent = unitPrice > 0 ? Number((((unitPrice - baseCost) / unitPrice) * 100).toFixed(1)) : 0;
    const unitPriceBs = Number((unitPrice * rate).toFixed(2));

    let status: 'excellent' | 'good' | 'tight' | 'negative' = 'good';
    let statusLabel = 'Margen Saludable';
    let statusClass = 'text-emerald-700 bg-emerald-50 border-emerald-200';

    if (unitPrice <= baseCost) {
      status = 'negative';
      statusLabel = '¡Alerta de Pérdida! Por debajo o igual al costo base';
      statusClass = 'text-rose-700 bg-rose-50 border-rose-200';
    } else if (marginPercent < 20) {
      status = 'tight';
      statusLabel = 'Margen Ajustado (<20%)';
      statusClass = 'text-amber-700 bg-amber-50 border-amber-200';
    } else if (marginPercent >= 45) {
      status = 'excellent';
      statusLabel = 'Margen Óptimo (≥45%)';
      statusClass = 'text-teal-700 bg-teal-50 border-teal-200';
    }

    return {
      baseCost,
      unitPrice,
      unitPriceBs,
      profitPerUnit,
      marginPercent,
      status,
      statusLabel,
      statusClass,
    };
  });

  public openNewOrderModal() {
    const custs = this.customers();
    const fgs = this.finishedGoods();
    const rate = defaultDocumentRate(this.api.exchangeRates());
    const initialFg = fgs[0];
    const initialPrice = initialFg ? initialFg.suggestedWholesalePrice : 1.65;

    this.selectedProductId.set(initialFg?.id || '');
    this.productSearchQuery.set(initialFg ? `${initialFg.flavor} - ${initialFg.presentationLabel}` : '');
    this.isProductDropdownOpen.set(false);
    this.selectedPriceTier.set('mayorista');
    this.currentUnitPrice.set(initialPrice);
    this.currentExchangeRate.set(rate);
    this.draftOrderItems.set([]);

    const initialCustomer = custs[0];
    const initialSaleCondition: FiscalSaleCondition =
      initialCustomer?.paymentTerms.toLowerCase().includes('contado') ? 'contado' : 'credito';
    const initialCreditDays =
      initialSaleCondition === 'credito'
        ? this.creditDaysForCustomer(initialCustomer?.paymentTerms)
        : 0;
    this.newOrderForm.patchValue({
      customerId: custs[0]?.id || '',
      finishedGoodId: initialFg?.id || '',
      quantity: 24,
      unitPrice: initialPrice,
      exchangeRateUsed: rate,
      taxCategory: 'gravado',
      taxRatePercent: this.fiscalSettings()?.taxRatePercent ?? 16,
      saleCondition: initialSaleCondition,
      creditDays: initialCreditDays,
      paymentMethod: initialSaleCondition === 'credito' ? 'credito' : 'transferencia_bancaria',
      orderDate: toDateInputValue(new Date()),
      deliveryDate: toDateInputValue(new Date(Date.now() + 86400000 * 3)),
      notes: '',
    });
    this.isNewOrderModalOpen.set(true);
  }

  public onCustomerSelectionChange(customerId: string): void {
    const customer = this.customers().find((entry) => entry.id === customerId);
    const saleCondition: FiscalSaleCondition =
      customer?.paymentTerms.toLowerCase().includes('contado') ? 'contado' : 'credito';
    this.newOrderForm.patchValue({
      saleCondition,
      creditDays:
        saleCondition === 'credito'
          ? this.creditDaysForCustomer(customer?.paymentTerms)
          : 0,
      paymentMethod: saleCondition === 'credito' ? 'credito' : 'transferencia_bancaria',
    });
  }

  public onSaleConditionChange(): void {
    const saleCondition = this.newOrderForm.controls.saleCondition.value;
    const currentMethod = this.newOrderForm.controls.paymentMethod.value;
    const customer = this.customers().find(
      (entry) => entry.id === this.newOrderForm.controls.customerId.value
    );
    this.newOrderForm.patchValue({
      creditDays:
        saleCondition === 'credito'
          ? this.creditDaysForCustomer(customer?.paymentTerms)
          : 0,
      paymentMethod:
        saleCondition === 'credito'
          ? 'credito'
          : currentMethod === 'credito'
            ? 'transferencia_bancaria'
            : currentMethod,
    });
  }

  public selectProduct(fg: FinishedGood) {
    this.selectedProductId.set(fg.id);
    this.newOrderForm.patchValue({ finishedGoodId: fg.id });
    this.productSearchQuery.set(`${fg.flavor} - ${fg.presentationLabel}`);
    this.isProductDropdownOpen.set(false);

    // Apply currently chosen tier for this newly selected product
    const currentTier = this.selectedPriceTier();
    if (currentTier === 'detal') {
      this.applyPriceTier('detal', fg);
    } else if (currentTier === 'especial') {
      this.applyPriceTier('especial', fg);
    } else {
      this.applyPriceTier('mayorista', fg);
    }
  }

  public onProductSearchInput(event: Event) {
    const input = event.target as HTMLInputElement;
    this.productSearchQuery.set(input.value);
    this.isProductDropdownOpen.set(true);
  }

  public toggleProductDropdown() {
    this.isProductDropdownOpen.update(v => !v);
  }

  public closeProductDropdown() {
    this.isProductDropdownOpen.set(false);
  }

  public applyPriceTier(tier: PriceTierType, fgOverride?: FinishedGood) {
    if (tier === 'personalizado') return;
    const fg = fgOverride || this.selectedFinishedGood();
    if (!fg) return;

    let targetPrice = fg.suggestedWholesalePrice;
    if (tier === 'detal') targetPrice = fg.suggestedRetailPrice;
    if (tier === 'especial') targetPrice = fg.suggestedSpecialPrice || Number((fg.baseCost * 1.35).toFixed(2));

    this.selectedPriceTier.set(tier);
    this.currentUnitPrice.set(targetPrice);
    this.newOrderForm.patchValue({ unitPrice: targetPrice });
  }

  public onUnitPriceInput(event: Event) {
    const input = event.target as HTMLInputElement;
    const price = parseFloat(input.value) || 0;
    this.currentUnitPrice.set(price);
    this.newOrderForm.patchValue({ unitPrice: price }, { emitEvent: false });

    // Check if manually typed price corresponds to any tier
    const fg = this.selectedFinishedGood();
    if (fg) {
      const specialPrice = fg.suggestedSpecialPrice || Number((fg.baseCost * 1.35).toFixed(2));
      if (Math.abs(price - fg.suggestedWholesalePrice) < 0.005) {
        this.selectedPriceTier.set('mayorista');
      } else if (Math.abs(price - fg.suggestedRetailPrice) < 0.005) {
        this.selectedPriceTier.set('detal');
      } else if (Math.abs(price - specialPrice) < 0.005) {
        this.selectedPriceTier.set('especial');
      } else {
        this.selectedPriceTier.set('personalizado');
      }
    }
  }

  public onExchangeRateInput(event: Event) {
    const input = event.target as HTMLInputElement;
    const rate = parseFloat(input.value) || defaultDocumentRate(this.api.exchangeRates());
    this.currentExchangeRate.set(rate);
    this.newOrderForm.patchValue({ exchangeRateUsed: rate }, { emitEvent: false });
  }

  public onProductSelectChange(event: Event) {
    const select = event.target as HTMLSelectElement;
    const fg = this.finishedGoods().find(f => f.id === select.value);
    if (fg) {
      this.selectProduct(fg);
    }
  }

  public closeNewOrderModal() {
    this.isNewOrderModalOpen.set(false);
    this.isProductDropdownOpen.set(false);
  }

  /** Agrega la configuración actual del constructor (producto, cantidad y precio) al carrito. */
  public addDraftItem() {
    const fg = this.selectedFinishedGood();
    if (!fg) return;

    const quantity = Number(this.newOrderForm.controls.quantity.value) || 0;
    const unitPrice = Number(this.currentUnitPrice()) || 0;
    if (quantity <= 0 || unitPrice <= 0) {
      this.api.showToast('Ingresa una cantidad y un precio válidos.', 'error');
      return;
    }

    const analysis = this.currentPricingAnalysis();
    const item: DraftOrderItem = {
      uid: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      finishedGoodId: fg.id,
      flavor: fg.flavor,
      presentation: fg.presentation,
      presentationLabel: fg.presentationLabel,
      quantity,
      unitPrice,
      priceTier: this.selectedPriceTier(),
      baseCost: fg.baseCost,
      marginPercent: analysis.marginPercent,
      availableUnits: fg.availableUnits,
    };

    this.draftOrderItems.update((items) => [...items, item]);
    this.api.showToast(`${quantity} × ${fg.flavor} (${fg.presentationLabel}) agregado al pedido.`);
  }

  public removeDraftItem(uid: string) {
    this.draftOrderItems.update((items) => items.filter((item) => item.uid !== uid));
  }

  public async submitSalesOrder() {
    if (this.newOrderForm.invalid) return;
    const v = this.newOrderForm.getRawValue();
    const cust = this.customers().find(c => c.id === v.customerId);
    if (!cust) return;

    const drafts = this.draftOrderItems();
    if (drafts.length === 0) {
      this.api.showToast('Agrega al menos un producto al pedido.', 'error');
      return;
    }

    const rate = Number(v.exchangeRateUsed) || this.api.exchangeRates()?.currentUsd || 48.35;
    const taxCategory = v.taxCategory;
    const taxRate = taxCategory === 'gravado'
      ? Number(v.taxRatePercent ?? this.fiscalSettings()?.taxRatePercent ?? 16)
      : 0;

    let subtotal = 0;
    let taxAmount = 0;
    const items = drafts.map((draft) => {
      const lineSubtotal = Number((draft.quantity * draft.unitPrice).toFixed(2));
      const lineTax = Number(((lineSubtotal * taxRate) / 100).toFixed(2));
      subtotal = Number((subtotal + lineSubtotal).toFixed(2));
      taxAmount = Number((taxAmount + lineTax).toFixed(2));

      return {
        finishedGoodId: draft.finishedGoodId,
        flavor: draft.flavor,
        presentation: draft.presentation,
        presentationLabel: draft.presentationLabel,
        quantity: draft.quantity,
        unitPrice: draft.unitPrice,
        subtotal: lineSubtotal,
        taxCategory,
        taxRatePercent: taxRate,
        taxAmount: lineTax,
        unitPriceBs: Number((draft.unitPrice * rate).toFixed(2)),
        subtotalBs: Number((lineSubtotal * rate).toFixed(2)),
        priceTier: draft.priceTier,
        profitMarginPercent: draft.marginPercent,
        baseCost: draft.baseCost,
      };
    });

    const total = Number((subtotal + taxAmount).toFixed(2));
    const subtotalBs = Number((subtotal * rate).toFixed(2));
    const taxAmountBs = Number((taxAmount * rate).toFixed(2));
    const totalBs = Number((total * rate).toFixed(2));

    // Agrupa las cantidades por producto para validar el stock disponible real.
    const requestedByProduct = new Map<string, number>();
    drafts.forEach((draft) => {
      requestedByProduct.set(draft.finishedGoodId, (requestedByProduct.get(draft.finishedGoodId) ?? 0) + draft.quantity);
    });
    const allAvailable = [...requestedByProduct.entries()].every(([id, requested]) => {
      const fg = this.finishedGoods().find((entry) => entry.id === id);
      return fg ? fg.availableUnits >= requested : false;
    });

    await this.api.addSalesOrder({
      customerId: cust.id,
      customerName: cust.businessName,
      customerTaxId: cust.taxId,
      customerNit: cust.nit,
      saleCondition: v.saleCondition,
      creditDays: v.saleCondition === 'credito' ? Number(v.creditDays) || 30 : 0,
      paymentMethod: v.paymentMethod,
      orderDate: v.orderDate || toDateInputValue(new Date()),
      deliveryDate: v.deliveryDate,
      status: allAvailable ? 'listo_despacho' : 'pendiente',
      exchangeRateUsed: rate,
      items,
      subtotal,
      taxAmount,
      total,
      subtotalBs,
      taxAmountBs,
      totalBs,
      notes: v.notes,
    });

    this.draftOrderItems.set([]);
    this.closeNewOrderModal();
  }

  public currentTaxRate(): number {
    return this.newOrderForm.controls.taxCategory.value === 'gravado'
      ? Number(this.newOrderForm.controls.taxRatePercent.value || 0)
      : 0;
  }

  public currentTaxAmount(subtotal: number): number {
    return Number(((subtotal * this.currentTaxRate()) / 100).toFixed(2));
  }

  public currentOrderSubtotal(quantity: number): number {
    return Number((this.currentUnitPrice() * quantity).toFixed(2));
  }

  // --- ORDER DETAIL (READ ONLY) ---

  public openOrderDetail(order: SalesOrder) {
    this.selectedOrderDetail.set(order);
    this.isOrderDetailModalOpen.set(true);
  }

  public closeOrderDetail() {
    this.isOrderDetailModalOpen.set(false);
    this.selectedOrderDetail.set(null);
  }

  /** Total de unidades del pedido, para el resumen de detalle. */
  public orderUnitsTotal(order: SalesOrder): number {
    return order.items.reduce((total, item) => total + item.quantity, 0);
  }

  // --- SALES COLLECTION (BANK RECEIVER MANDATORY) ---

  /** Misma regla de saldo que Cuentas por Cobrar. */
  public orderOutstanding(order: SalesOrder) {
    return outstandingForOrder(
      order,
      this.api.fiscalInvoices(),
      this.api.fiscalAdjustmentNotes()
    );
  }

  public canCollectOrder(order: SalesOrder): boolean {
    return (
      !this.api.isSupervisorPlanta() && this.orderOutstanding(order).balanceUsd > 0.01
    );
  }

  public orderStatusLabel(order: SalesOrder): string {
    if (order.status === 'cobrado_parcial') return 'Cobrado parcial';
    switch (order.status) {
      case 'cobrado':
        return 'Cobrado';
      case 'despachado':
        return 'Despachado';
      case 'listo_despacho':
        return 'Listo en Bodega';
      case 'en_produccion':
        return 'En Marmita (MTO)';
      default:
        return 'Pendiente Stock';
    }
  }

  /** Abre el drawer con el historial de abonos del pedido. */
  public async viewCollections(order: SalesOrder): Promise<void> {
    this.collectionsHistoryOrder.set(order);
    this.collectionsHistory.set([]);
    this.loadingCollections.set(true);
    this.isCollectionsDrawerOpen.set(true);
    try {
      this.collectionsHistory.set(await this.api.getSalesOrderCollections(order.id));
    } finally {
      this.loadingCollections.set(false);
    }
  }

  public closeCollectionsDrawer(): void {
    this.isCollectionsDrawerOpen.set(false);
    this.collectionsHistoryOrder.set(null);
    this.collectionsHistory.set([]);
  }

  public openCollectModal(order: SalesOrder) {
    const rate =
      order.exchangeRateUsed || this.api.exchangeRates()?.currentUsd || 48.35;
    const balance = this.orderOutstanding(order).balanceUsd;
    if (balance <= 0) {
      this.api.showToast('Este pedido ya tiene el saldo cancelado.', 'error');
      return;
    }
    this.collectingOrder.set(order);
    this.collectingBalance.set(balance);
    this.collectCurrency.set('USD');
    this.collectForm.reset({
      bankCode: '',
      accountCode: '1.01.02',
      paymentMethod: 'transferencia_bancaria',
      reference: '',
      amountUsd: balance,
      amountBs: Number((balance * rate).toFixed(2)),
      exchangeRateUsed: rate,
      paymentDate: toDateInputValue(new Date()),
    });
    this.collectingBankQuery.set('');
    this.isCollectModalOpen.set(true);
  }

  public closeCollectModal() {
    this.isCollectModalOpen.set(false);
    this.collectingOrder.set(null);
    this.collectingBankQuery.set('');
    this.collectingBalance.set(0);
    this.collectCurrency.set('USD');
  }

  /** Cambia la moneda de captura manteniendo el equivalente con la tasa actual. */
  public setCollectCurrency(currency: 'USD' | 'Bs'): void {
    this.collectCurrency.set(currency);
    if (currency === 'Bs') {
      const rate =
        Number(this.collectForm.controls.exchangeRateUsed.value) ||
        defaultDocumentRate(this.api.exchangeRates());
      this.collectForm.controls.amountBs.setValue(
        Number((this.collectForm.controls.amountUsd.value * rate).toFixed(2)),
        {emitEvent: false}
      );
    }
  }

  /** Captura en Bs.: recalcula el monto USD canónico con la tasa aplicada. */
  public onCollectBsAmountInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const amountBs = parseFloat(input.value) || 0;
    this.collectForm.controls.amountBs.setValue(amountBs, {emitEvent: false});
    const rate =
      Number(this.collectForm.controls.exchangeRateUsed.value) ||
      defaultDocumentRate(this.api.exchangeRates());
    this.collectForm.controls.amountUsd.setValue(
      Number((amountBs / rate).toFixed(2)),
      {emitEvent: false}
    );
  }

  /** Al cambiar la tasa en modo Bs. se conserva el monto en bolívares capturado. */
  public onCollectRateInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const rate = parseFloat(input.value) || defaultDocumentRate(this.api.exchangeRates());
    this.collectForm.controls.exchangeRateUsed.setValue(rate, {emitEvent: false});
    if (this.collectCurrency() === 'Bs') {
      this.collectForm.controls.amountUsd.setValue(
        Number((this.collectForm.controls.amountBs.value / rate).toFixed(2)),
        {emitEvent: false}
      );
    }
  }

  public onCollectBankChange(value: string) {
    this.collectingBankQuery.set(value);
    const bank = findBank(value);
    this.collectForm.controls.bankCode.setValue(bank?.code || '');
  }

  public async submitCollection() {
    const order = this.collectingOrder();
    if (!order) return;
    if (this.collectForm.invalid) {
      this.collectForm.markAllAsTouched();
      return;
    }
    const v = this.collectForm.getRawValue();
    const outstanding = this.orderOutstanding(order);
    const rate = Number(v.exchangeRateUsed) || defaultDocumentRate(this.api.exchangeRates());
    const amountBs = this.collectCurrency() === 'Bs'
      ? Number(Number(v.amountBs).toFixed(2))
      : Number((Number(v.amountUsd) * rate).toFixed(2));
    const amountUsd = this.collectCurrency() === 'Bs'
      ? Number((amountBs / rate).toFixed(2))
      : Number(v.amountUsd);
    if (!Number.isFinite(amountUsd) || amountUsd <= 0) {
      this.api.showToast('Ingresa un monto de cobro mayor a cero.', 'error');
      return;
    }
    if (amountUsd > outstanding.balanceUsd + 0.01) {
      this.api.showToast(
        `El monto supera el saldo pendiente ($${formatVeNumber(outstanding.balanceUsd, 2)}).`,
        'error'
      );
      return;
    }
    const reference = v.reference.trim().toLowerCase();
    if (outstanding.collections.some((entry) => entry.reference.trim().toLowerCase() === reference)) {
      this.api.showToast('Esa referencia ya fue registrada para este pedido.', 'error');
      return;
    }
    const bank = findBank(v.bankCode);
    if (!bank) {
      this.api.showToast(
        'Selecciona un banco receptor del catálogo oficial SUDEBAN.',
        'error'
      );
      return;
    }

    await this.api.collectSalesOrder(order.id, {
      bankCode: bank.code,
      accountCode: v.accountCode || undefined,
      paymentMethod: v.paymentMethod,
      reference: v.reference,
      amountUsd,
      amountBs,
      exchangeRateUsed: rate,
      paymentDate: v.paymentDate,
    });
    this.closeCollectModal();
  }

  public openNewCustomerModal() {
    this.newCustomerForm.reset({
      businessName: '',
      taxId: 'J-',
      nit: '',
      contactPerson: '',
      phone: '',
      email: '',
      address: '',
      clientType: 'panaderia',
      creditLimit: 500,
      paymentTerms: 'Contado contra entrega',
    });
    this.isNewCustomerModalOpen.set(true);
  }

  public closeNewCustomerModal() {
    this.isNewCustomerModalOpen.set(false);
  }

  public async submitNewCustomer() {
    if (this.newCustomerForm.invalid) return;
    const v = this.newCustomerForm.getRawValue();
    await this.api.addCustomer({
      businessName: v.businessName,
      taxId: v.taxId,
      nit: v.nit.trim() || undefined,
      contactPerson: v.contactPerson,
      phone: v.phone,
      email: v.email,
      address: v.address,
      clientType: v.clientType,
      creditLimit: Number(v.creditLimit),
      paymentTerms: v.paymentTerms,
    });
    this.closeNewCustomerModal();
  }

  public async triggerMTO(salesOrderId: string) {
    await this.api.triggerMTOProduction(salesOrderId);
  }

  public async generateDeliveryNote(salesOrderId: string) {
    if (this.generatingDeliveryNote()) return;
    this.generatingDeliveryNote.set(salesOrderId);
    try {
      const note = await this.api.generateDeliveryNote(salesOrderId);
      this.viewDeliveryNote(note);
    } finally {
      this.generatingDeliveryNote.set(null);
    }
  }

  /** Nota vigente del pedido (nunca la primera nota global de la lista). */
  public deliveryNoteForOrder(order: SalesOrder): DeliveryNote | null {
    return (
      this.deliveryNotes().find((note) => note.salesOrderId === order.id) ??
      this.deliveryNotes().find((note) => note.noteNumber === order.deliveryNoteNumber) ??
      null
    );
  }

  public viewOrderDeliveryNote(order: SalesOrder): void {
    const note = this.deliveryNoteForOrder(order);
    if (!note) {
      this.api.showToast('No se encontró la nota de entrega emitida para este pedido.', 'error');
      return;
    }
    this.viewDeliveryNote(note);
  }

  public viewDeliveryNote(note: DeliveryNote) {
    this.selectedDeliveryNote.set(note);
    this.isDeliveryNoteModalOpen.set(true);
  }

  public closeDeliveryNoteModal() {
    this.isDeliveryNoteModalOpen.set(false);
    this.selectedDeliveryNote.set(null);
  }

  public printDeliveryNote() {
    if (!this.selectedDeliveryNote()) return;
    window.print();
  }

  /** Abre la nota registrada y lanza la impresión cuando Angular ya la renderizó. */
  public printDeliveryNoteRecord(note: DeliveryNote): void {
    this.viewDeliveryNote(note);
    setTimeout(() => window.print(), 80);
  }

  public async exportCurrentDeliveryNotePdf() {
    const note = this.selectedDeliveryNote();
    if (!note) return;
    const rate = this.api.exchangeRates()?.currentUsd || 48.35;
    await downloadDeliveryNotePdf(note, this.fiscalSettings(), rate, this.currencyMode());
    this.api.showToast(`Nota de Entrega ${note.noteNumber} descargada en PDF.`);
  }

  public async exportSingleDeliveryNotePdf(note: DeliveryNote) {
    const rate = this.api.exchangeRates()?.currentUsd || 48.35;
    await downloadDeliveryNotePdf(note, this.fiscalSettings(), rate, this.currencyMode());
    this.api.showToast(`Nota de Entrega ${note.noteNumber} descargada en PDF.`);
  }

  public async emailDeliveryNoteToClient(note: DeliveryNote) {
    const rate = this.api.exchangeRates()?.currentUsd || 48.35;
    // Download official PDF first
    await downloadDeliveryNotePdf(note, this.fiscalSettings(), rate, this.currencyMode());

    const cust = this.customers().find(c => c.taxId === note.customerTaxId || c.businessName === note.customerName);
    const toEmail = cust?.email || '';
    const totalBs = note.totalBs || (note.total * rate);
    const issuer = resolveFiscalIdentity(this.fiscalSettings());

    const itemsSummary = note.items.map(i => `• ${i.description} (${i.presentationLabel}): ${i.quantity} uds - $${i.subtotal.toFixed(2)}`).join('\n');

    const subject = encodeURIComponent(`Nota de Entrega N° ${note.noteNumber} - PulpaCraft MRP`);
    const body = encodeURIComponent(
`Estimado(a) ${note.customerName},

Le notificamos que su pedido (${note.salesOrderNumber}) ha sido despachado exitosamente bajo la Nota de Entrega oficial N° ${note.noteNumber}.

DETALLE DE PRODUCTOS DESPACHADOS:
${itemsSummary}

INFORMACIÓN DE PAGO & FISCAL:
- Total a Pagar: $ ${note.total.toFixed(2)} USD
- Total en Bolívares (Tasa Oficial BCV ${rate.toFixed(2)} Bs./USD): Bs. ${totalBs.toFixed(2)}
- Transportista asignado: ${note.transporter || 'Transporte Propio de Planta'}
- Fecha de Despacho: ${note.dispatchDate}

Adjuntamos el documento PDF formal con firma y sello de planta para su recepción y control contable.

Agradecemos su confianza comercial.

Atentamente,
Departamento de Logística & Facturación
${issuer.companyName}
RIF: ${issuer.companyTaxId}`
    );

    if (typeof window !== 'undefined') {
      window.location.href = `mailto:${toEmail}?subject=${subject}&body=${body}`;
    }

    this.api.showToast(`Nota de Entrega ${note.noteNumber} preparada para envío por correo.`);
  }

  public openFiscalConfigModal() {
    this.api.navigateToSettings('fiscal');
  }

  // --- EXPORT FUNCTIONALITY: SALES ORDERS ---

  public exportOrdersCsv() {
    const isBs = this.currencyMode() === 'Bs';
    const headers = [
      'Nro. Pedido',
      'Cliente',
      'RIF Cliente',
      'Fecha Pedido',
      'Fecha Entrega',
      'Estado',
      'Tasa del Día (Bs./USD)',
      `Subtotal (${isBs ? 'Bs.' : 'USD'})`,
      `IVA (${isBs ? 'Bs.' : 'USD'})`,
      `Total a Pagar (${isBs ? 'Bs.' : 'USD'})`,
    ];

    const rows = this.salesOrders().map(o => {
      const rate = o.exchangeRateUsed || this.api.exchangeRates()?.currentUsd || 48.35;
      const subtotal = isBs ? (o.subtotalBs || o.subtotal * rate) : o.subtotal;
      const tax = isBs ? (o.taxAmountBs || o.taxAmount * rate) : o.taxAmount;
      const total = isBs ? (o.totalBs || o.total * rate) : o.total;

      return [
        o.orderNumber,
        o.customerName,
        o.customerTaxId,
        o.orderDate,
        o.deliveryDate,
        o.status,
        formatVeNumber(rate, 2),
        formatVeNumber(subtotal, 2),
        formatVeNumber(tax, 2),
        formatVeNumber(total, 2),
      ];
    });

    exportToCsv(`Pedidos_Ventas_${this.currencyMode()}_${new Date().toISOString().slice(0, 10)}`, headers, rows);
  }

  public exportOrdersExcel() {
    const isBs = this.currencyMode() === 'Bs';
    const headers = [
      'Nro. Pedido',
      'Cliente',
      'RIF / Identificación',
      'Fecha Pedido',
      'Fecha Entrega',
      'Estado',
      'Tasa del Día (Bs./USD)',
      `Subtotal (${isBs ? 'Bs.' : 'USD'})`,
      `IVA (${isBs ? 'Bs.' : 'USD'})`,
      `Total (${isBs ? 'Bs.' : 'USD'})`,
    ];

    const rows = this.salesOrders().map(o => {
      const rate = o.exchangeRateUsed || this.api.exchangeRates()?.currentUsd || 48.35;
      const subtotal = isBs ? (o.subtotalBs || o.subtotal * rate) : o.subtotal;
      const tax = isBs ? (o.taxAmountBs || o.taxAmount * rate) : o.taxAmount;
      const total = isBs ? (o.totalBs || o.total * rate) : o.total;

      return [
        o.orderNumber,
        o.customerName,
        o.customerTaxId,
        o.orderDate,
        o.deliveryDate,
        o.status,
        formatVeNumber(rate, 2),
        formatVeNumber(subtotal, 2),
        formatVeNumber(tax, 2),
        formatVeNumber(total, 2),
      ];
    });

    exportToExcel(
      `Pedidos_Ventas_${this.currencyMode()}_${new Date().toISOString().slice(0, 10)}`,
      'Pedidos Clientes',
      headers,
      rows,
      {
        fiscal: this.fiscalSettings(),
        moneda: isBs ? 'Bolívares (Bs.)' : 'Dólares Americanos (USD)',
        tasaCambio: `Tasa referencial: Bs. ${formatVeNumber(this.api.exchangeRates()?.currentUsd || 48.35, 2)}`,
      }
    );
  }

  public exportOrdersPdf() {
    const isBs = this.currencyMode() === 'Bs';
    const rate = this.api.exchangeRates()?.currentUsd || 48.35;
    const headers = [
      'Nro. Pedido',
      'Cliente',
      'Fecha',
      'Estado',
      'Tasa (Bs.)',
      `Subtotal (${isBs ? 'Bs.' : '$'})`,
      `Total (${isBs ? 'Bs.' : '$'})`,
    ];

    let grandTotal = 0;
    const rows = this.salesOrders().map(o => {
      const itemRate = o.exchangeRateUsed || rate;
      const subtotal = isBs ? (o.subtotalBs || o.subtotal * itemRate) : o.subtotal;
      const total = isBs ? (o.totalBs || o.total * itemRate) : o.total;
      grandTotal += total;

      return [
        o.orderNumber,
        o.customerName,
        o.orderDate,
        o.status,
        formatVeNumber(itemRate, 2),
        `${isBs ? 'Bs. ' : '$ '}${formatVeNumber(subtotal, 2)}`,
        `${isBs ? 'Bs. ' : '$ '}${formatVeNumber(total, 2)}`,
      ];
    });

    void exportToPdf({
      title: 'Reporte Oficial de Pedidos de Venta',
      subtitle: `Registro comercial expresado en ${isBs ? 'Bolívares (Bs.)' : 'Dólares (USD)'}`,
      fiscal: this.fiscalSettings(),
      exchangeRateUsed: rate,
      currencyLabel: isBs ? 'Bolívares (Bs.)' : 'Dólares Americanos (USD)',
      headers,
      rows,
      totals: [
        {
          label: `Facturación Total Acumulada (${isBs ? 'Bs.' : 'USD'})`,
          value: `${isBs ? 'Bs. ' : '$ '}${formatVeNumber(grandTotal, 2)}`,
        },
      ],
      notes: 'Cada pedido resguarda el valor de la tasa del día para fines de facturación legal y cobranza.',
    });
  }

  // --- EXPORT FUNCTIONALITY: DELIVERY NOTES ---

  public exportDeliveryNotesCsv() {
    const isBs = this.currencyMode() === 'Bs';
    const headers = [
      'Nro. Nota Entrega',
      'Nro. Pedido',
      'Cliente',
      'RIF Cliente',
      'Fecha Despacho',
      'Tasa del Despacho (Bs./USD)',
      `Subtotal (${isBs ? 'Bs.' : 'USD'})`,
      `IVA (${isBs ? 'Bs.' : 'USD'})`,
      `Total Facturado (${isBs ? 'Bs.' : 'USD'})`,
      'Transportista',
      'Estado',
    ];

    const rows = this.deliveryNotes().map(dn => {
      const rate = dn.exchangeRateUsed || this.api.exchangeRates()?.currentUsd || 48.35;
      const subtotal = isBs ? (dn.subtotalBs || dn.subtotal * rate) : dn.subtotal;
      const tax = isBs ? (dn.taxAmountBs || dn.taxAmount * rate) : dn.taxAmount;
      const total = isBs ? (dn.totalBs || dn.total * rate) : dn.total;

      return [
        dn.noteNumber,
        dn.salesOrderNumber,
        dn.customerName,
        dn.customerTaxId,
        dn.dispatchDate,
        formatVeNumber(rate, 2),
        formatVeNumber(subtotal, 2),
        formatVeNumber(tax, 2),
        formatVeNumber(total, 2),
        dn.transporter || 'Planta',
        dn.status,
      ];
    });

    exportToCsv(`Notas_Entrega_${this.currencyMode()}_${new Date().toISOString().slice(0, 10)}`, headers, rows);
  }

  public exportDeliveryNotesExcel() {
    const isBs = this.currencyMode() === 'Bs';
    const headers = [
      'Nro. Nota Entrega',
      'Nro. Pedido Origen',
      'Cliente',
      'RIF / Identificación',
      'Fecha Despacho',
      'Tasa de Despacho (Bs./USD)',
      `Subtotal (${isBs ? 'Bs.' : 'USD'})`,
      `IVA (${isBs ? 'Bs.' : 'USD'})`,
      `Total (${isBs ? 'Bs.' : 'USD'})`,
      'Transportista',
      'Estado',
    ];

    const rows = this.deliveryNotes().map(dn => {
      const rate = dn.exchangeRateUsed || this.api.exchangeRates()?.currentUsd || 48.35;
      const subtotal = isBs ? (dn.subtotalBs || dn.subtotal * rate) : dn.subtotal;
      const tax = isBs ? (dn.taxAmountBs || dn.taxAmount * rate) : dn.taxAmount;
      const total = isBs ? (dn.totalBs || dn.total * rate) : dn.total;

      return [
        dn.noteNumber,
        dn.salesOrderNumber,
        dn.customerName,
        dn.customerTaxId,
        dn.dispatchDate,
        formatVeNumber(rate, 2),
        formatVeNumber(subtotal, 2),
        formatVeNumber(tax, 2),
        formatVeNumber(total, 2),
        dn.transporter || 'Planta',
        dn.status,
      ];
    });

    exportToExcel(
      `Notas_Entrega_${this.currencyMode()}_${new Date().toISOString().slice(0, 10)}`,
      'Notas de Entrega Despacho',
      headers,
      rows,
      {
        fiscal: this.fiscalSettings(),
        moneda: isBs ? 'Bolívares (Bs.)' : 'Dólares (USD)',
        tasaCambio: `Tasa referencial: Bs. ${formatVeNumber(this.api.exchangeRates()?.currentUsd || 48.35, 2)}`,
      }
    );
  }

  public exportDeliveryNotesPdf() {
    const isBs = this.currencyMode() === 'Bs';
    const rate = this.api.exchangeRates()?.currentUsd || 48.35;
    const headers = [
      'Nro. Nota',
      'Pedido',
      'Cliente',
      'Fecha Despacho',
      'Tasa (Bs.)',
      `Subtotal (${isBs ? 'Bs.' : '$'})`,
      `Total (${isBs ? 'Bs.' : '$'})`,
      'Estado',
    ];

    let totalDespachado = 0;
    const rows = this.deliveryNotes().map(dn => {
      const itemRate = dn.exchangeRateUsed || rate;
      const subtotal = isBs ? (dn.subtotalBs || dn.subtotal * itemRate) : dn.subtotal;
      const total = isBs ? (dn.totalBs || dn.total * itemRate) : dn.total;
      totalDespachado += total;

      return [
        dn.noteNumber,
        dn.salesOrderNumber,
        dn.customerName,
        dn.dispatchDate,
        formatVeNumber(itemRate, 2),
        `${isBs ? 'Bs. ' : '$ '}${formatVeNumber(subtotal, 2)}`,
        `${isBs ? 'Bs. ' : '$ '}${formatVeNumber(total, 2)}`,
        dn.status,
      ];
    });

    void exportToPdf({
      title: 'Reporte de Despacho y Notas de Entrega Emitidas',
      subtitle: `Control de entregas físicas expresado en ${isBs ? 'Bolívares (Bs.)' : 'Dólares (USD)'}`,
      fiscal: this.fiscalSettings(),
      exchangeRateUsed: rate,
      currencyLabel: isBs ? 'Bolívares (Bs.)' : 'Dólares Americanos (USD)',
      headers,
      rows,
      totals: [
        {
          label: `Valor Total Despachado (${isBs ? 'Bs.' : 'USD'})`,
          value: `${isBs ? 'Bs. ' : '$ '}${formatVeNumber(totalDespachado, 2)}`,
        },
      ],
      notes: 'Todas las notas de entrega certifican la recepción física del lote y su tasa de liquidación cambiaria.',
    });
  }
}
