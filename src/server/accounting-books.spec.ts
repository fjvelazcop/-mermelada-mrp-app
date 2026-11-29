import {describe, expect, it} from 'vitest';
import {buildAccountingBook, type AccountingBookInput} from './accounting-books.js';

type BookInput = AccountingBookInput;
type SalesOrder = BookInput['salesOrders'][number];
type Payable = BookInput['payables'][number];
type PayablePayment = BookInput['payablePayments'][number];
type Expense = BookInput['expenses'][number];

/**
 * These books are built from already-recorded operational movements. The
 * fixtures deliberately exercise the fallback branches (dates outside the
 * period, missing bank names, unknown payment methods and missing payables)
 * that are otherwise invisible in the seeded test database.
 */
function baseInput(
  type: BookInput['type'],
  overrides: Partial<BookInput> = {}
): BookInput {
  return {
    type,
    year: 2026,
    month: 11,
    accounts: [],
    entries: [],
    periods: [],
    fiscalSettings: {} as unknown as BookInput['fiscalSettings'],
    fiscalBooks: {} as unknown as BookInput['fiscalBooks'],
    salesOrders: [],
    payables: [],
    payablePayments: [],
    expenses: [],
    rawMaterials: [],
    finishedGoods: [],
    inventoryMovements: [],
    exchangeRateUsed: 50,
    ...overrides,
  };
}

function salesOrder(overrides: Partial<SalesOrder> = {}): SalesOrder {
  return {
    orderNumber: 'SO-TEST',
    customerName: 'Cliente Prueba',
    customerTaxId: 'J-123',
    orderDate: '2026-11-09',
    deliveryDate: '2026-11-10',
    total: 100,
    saleCondition: 'contado',
    creditDays: 0,
    collections: [],
    ...overrides,
  } as unknown as SalesOrder;
}

function collection(overrides: Record<string, unknown> = {}) {
  return {
    collectedAt: '2026-11-12',
    amountUsd: 40,
    paymentMethod: 'transferencia_bancaria',
    bankName: 'Banco de Venezuela',
    bankCode: 'BV',
    reference: 'TRANSF-1',
    ...overrides,
  };
}

function payable(overrides: Partial<Payable> = {}): Payable {
  return {
    id: 'pay-1',
    payableNumber: 'FAP-2026-001',
    supplierName: 'Proveedor Prueba',
    taxId: 'J-456',
    invoiceNumber: 'FAC-001',
    issueDate: '2026-11-05',
    dueDate: '2026-12-05',
    amountUsd: 200,
    ...overrides,
  } as unknown as Payable;
}

function payablePayment(overrides: Record<string, unknown> = {}): PayablePayment {
  return {
    payableId: 'pay-1',
    paidAt: '2026-11-15',
    amountUsd: 60,
    paymentMethod: 'pago_movil',
    bankName: 'Banco BNC',
    bankCode: 'BNC',
    reference: 'PM-1',
    ...overrides,
  } as unknown as PayablePayment;
}

function expense(overrides: Record<string, unknown> = {}): Expense {
  return {
    date: '2026-11-18',
    concept: 'Gasto sin CxP',
    amountUsd: 25,
    paymentMethod: 'efectivo_usd',
    issuingBankName: '',
    issuingBankCode: 'EFE',
    paymentReference: '',
    documentNumber: 'GAS-1',
    ...overrides,
  } as unknown as Expense;
}

function buildReport(type: BookInput['type'], overrides: Partial<BookInput> = {}) {
  return buildAccountingBook(baseInput(type, overrides));
}

function expectTotals(
  report: ReturnType<typeof buildReport>,
  expected: Record<string, number>
): void {
  for (const [label, value] of Object.entries(expected)) {
    expect(report.totals.find((total) => total.label === label)?.value, label).toBe(value);
  }
}

describe('Libros auxiliares derivados de movimientos operativos', () => {
  it('caja_banco cubre cobros, pagos CxP y gastos con todas las variantes de banco y método', () => {
    const report = buildReport('caja_banco', {
      salesOrders: [
        salesOrder({
          orderNumber: 'SO-IN',
          collections: [
            collection(),
            collection({
              collectedAt: '2026-11-13',
              amountUsd: 30,
              bankName: '',
              bankCode: 'CODIGO',
              paymentMethod: 'metodo_no_catalogado',
            }),
            collection({
              collectedAt: '2026-11-14',
              amountUsd: 20,
              bankName: '',
              bankCode: '',
              paymentMethod: '',
              reference: '',
            }),
            collection({
              collectedAt: '2026-10-31',
              amountUsd: 999,
            }),
          ],
        }),
      ],
      payables: [payable({taxId: ''})],
      payablePayments: [
        payablePayment(),
        payablePayment({
          payableId: 'pay-inexistente',
          paidAt: '2026-11-20',
          amountUsd: 15,
          paymentMethod: 'zelle',
          bankName: '',
          bankCode: 'ZE',
          reference: '',
        }),
        payablePayment({paidAt: '', amountUsd: 700, bankCode: ''}),
        payablePayment({paidAt: '2026-11-29', bankName: '', bankCode: ''}),
      ],
      expenses: [
        expense(),
        expense({
          concept: 'Gasto con CxP excluido',
          payableId: 'pay-1',
          amountUsd: 500,
        }),
        expense({
          concept: 'Gasto fuera de periodo',
          date: '2026-12-01',
          amountUsd: 600,
          paymentMethod: 'tarjeta',
          issuingBankName: 'Banco Provincial',
          issuingBankCode: '',
          paymentReference: 'TARJ-1',
          documentNumber: '',
        }),
        expense({
          concept: 'Gasto con banco nominado',
          date: '2026-11-21',
          amountUsd: 10,
          paymentMethod: 'tarjeta',
          issuingBankName: 'Banco Provincial',
          issuingBankCode: '',
          paymentReference: 'TARJ-2',
          documentNumber: '',
        }),
        expense({
          concept: 'Gasto sin datos de banco ni referencia',
          date: '2026-11-22',
          amountUsd: 5,
          issuingBankName: '',
          issuingBankCode: '',
          paymentReference: '',
          documentNumber: '',
        }),
      ],
    });
    const text = report.rows.map((item) => item.cells.join(' | ')).join('\n');

    expect(text).toContain('Cobro pedido SO-IN');
    expect(text).toContain('Transferencia bancaria');
    expect(text).toContain('CODIGO');
    expect(text).toContain('metodo_no_catalogado');
    expect(text).toContain('— | —');
    expect(text).toContain('Pago CxP FAP-2026-001');
    expect(text).toContain('Pago CxP pay-inexistente');
    expect(text).toContain('Pago móvil');
    expect(text).toContain('Zelle');
    expect(text).toContain('Gasto sin CxP');
    expect(text).toContain('Gasto con banco nominado');
    expect(text).toContain('Gasto sin datos de banco ni referencia');
    expect(text).toContain('Efectivo USD');
    expect(text).toContain('Tarjeta');
    expect(text).not.toContain('Gasto con CxP excluido');
    expect(text).not.toContain('Gasto fuera de periodo');
    expectTotals(report, {
      Ingresos: 90,
      Egresos: 175,
      'Saldo final': -85,
    });
  });

  it('auxiliar_cxc incluye facturas, abonos, crédito y vencimientos fuera de periodo', () => {
    const report = buildReport('auxiliar_cxc', {
      salesOrders: [
        salesOrder({
          orderNumber: 'SO-CREDITO',
          total: 300,
          saleCondition: 'credito',
          creditDays: 15,
          collections: [collection({collectedAt: '2026-11-25', amountUsd: 100})],
        }),
        salesOrder({
          orderNumber: 'SO-CONTADO',
          total: 50,
          saleCondition: 'contado',
          creditDays: 0,
          collections: [collection({collectedAt: '2026-12-02', amountUsd: 20})],
        }),
        salesOrder({
          orderNumber: 'SO-SOLO-COBRO',
          deliveryDate: '2026-10-01',
          total: 80,
          collections: [collection({collectedAt: '2026-11-28', amountUsd: 30})],
        }),
        salesOrder({
          orderNumber: 'SO-FUERA',
          deliveryDate: '2026-10-02',
          collections: [collection({collectedAt: '2026-12-03'})],
        }),
        salesOrder({
          orderNumber: 'SO-SIN-COBROS',
          deliveryDate: '2026-12-04',
          collections: [],
        }),
      ],
    });
    const text = report.rows.map((item) => item.cells.join(' | ')).join('\n');

    expect(text).toContain('Factura / cargo');
    expect(text).toContain('Abono / cobro');
    expect(text).toContain('2026-11-25');
    expect(text).toContain('J-123');
    expect(text).not.toContain('SO-FUERA');
    expect(text).not.toContain('SO-SIN-COBROS');
    expectTotals(report, {
      Cargos: 350,
      Abonos: 130,
      'Saldo final': 220,
    });
  });

  it('auxiliar_cxp incluye emisiones, pagos y omite asientos fuera de periodo', () => {
    const report = buildReport('auxiliar_cxp', {
      payables: [
        payable(),
        payable({
          id: 'pay-2',
          payableNumber: 'FAP-2026-002',
          taxId: undefined,
          invoiceNumber: 'FAC-002',
          issueDate: '2026-10-01',
          amountUsd: 75,
        }),
        payable({
          id: 'pay-3',
          payableNumber: 'FAP-2026-003',
          invoiceNumber: 'FAC-003',
          issueDate: '2026-12-01',
          amountUsd: 500,
        }),
        payable({
          id: 'pay-4',
          payableNumber: 'FAP-2026-004',
          invoiceNumber: 'FAC-004',
          issueDate: '2026-10-05',
          amountUsd: 300,
        }),
      ],
      payablePayments: [
        payablePayment(),
        payablePayment({
          payableId: 'pay-2',
          paidAt: '2026-11-16',
          amountUsd: 25,
          bankName: 'Banco de Venezuela',
          bankCode: '',
        }),
        payablePayment({payableId: 'pay-3', paidAt: '2026-11-17', amountUsd: 10}),
        payablePayment({payableId: 'pay-1', paidAt: '2026-12-05', amountUsd: 999}),
      ],
    });
    const text = report.rows.map((item) => item.cells.join(' | ')).join('\n');

    expect(text).toContain('Factura / cargo');
    expect(text).toContain('Pago / abono');
    expect(text).toContain('FAC-001');
    expect(text).toContain('FAC-002');
    expect(text).toContain('FAC-003');
    expect(text).not.toContain('FAC-004');
    expect(text).not.toContain('999');
    expectTotals(report, {
      Cargos: 200,
      Abonos: 95,
      'Saldo final': 105,
    });
  });
});
