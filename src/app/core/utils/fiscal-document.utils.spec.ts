import { FiscalSettings } from '../models/erp.models';
import {
  FISCAL_IDENTITY_FALLBACKS,
  resolveFiscalIdentity,
  resolveFiscalPrintNotes,
} from './fiscal-document.utils';

function fiscalWith(values: Partial<FiscalSettings>): FiscalSettings {
  return values as FiscalSettings;
}

describe('resolveFiscalIdentity', () => {
  it('usa razón social, RIF, dirección y leyenda configurados', () => {
    const identity = resolveFiscalIdentity(
      fiscalWith({
        companyName: 'Comercial Prueba C.A.',
        companyTaxId: 'J-12345678-9',
        fiscalAddress: 'Av. Principal, Edificio 2',
        printNotes: 'Pago según tasa del día.',
      })
    );

    expect(identity.companyName).toBe('Comercial Prueba C.A.');
    expect(identity.companyTaxId).toBe('J-12345678-9');
    expect(identity.fiscalAddress).toBe('Av. Principal, Edificio 2');
    expect(identity.printNotes).toBe('Pago según tasa del día.');
  });

  it('cae a textos pendientes sin inventar datos fiscales', () => {
    const identity = resolveFiscalIdentity(
      fiscalWith({ companyName: '  ', companyTaxId: '', fiscalAddress: undefined })
    );

    expect(identity.companyName).toBe(FISCAL_IDENTITY_FALLBACKS.companyName);
    expect(identity.companyTaxId).toBe(FISCAL_IDENTITY_FALLBACKS.companyTaxId);
    expect(identity.fiscalAddress).toBe(FISCAL_IDENTITY_FALLBACKS.fiscalAddress);
    expect(identity.printNotes).toBe('');
  });

  it('tolera ausencia total de configuración', () => {
    expect(resolveFiscalIdentity().companyName).toBe(FISCAL_IDENTITY_FALLBACKS.companyName);
    expect(resolveFiscalIdentity(null).companyTaxId).toBe(FISCAL_IDENTITY_FALLBACKS.companyTaxId);
  });
});

describe('resolveFiscalPrintNotes', () => {
  it('prioriza la leyenda del snapshot de la factura emitida', () => {
    expect(resolveFiscalPrintNotes('Leyenda histórica', 'Leyenda actual')).toBe('Leyenda histórica');
  });

  it('usa la configuración actual solo si el snapshot no tiene leyenda', () => {
    expect(resolveFiscalPrintNotes('  ', 'Leyenda actual')).toBe('Leyenda actual');
    expect(resolveFiscalPrintNotes(undefined, 'Leyenda actual')).toBe('Leyenda actual');
  });

  it('devuelve cadena vacía si no hay leyenda', () => {
    expect(resolveFiscalPrintNotes(undefined, undefined)).toBe('');
    expect(resolveFiscalPrintNotes('', '   ')).toBe('');
  });
});
