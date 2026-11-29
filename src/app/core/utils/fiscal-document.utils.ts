import { FiscalSettings } from '../models/erp.models';

/**
 * Textos neutros usados cuando el emisor aún no tiene datos fiscales
 * configurados. No inventan razón social, RIF ni dirección.
 */
export const FISCAL_IDENTITY_FALLBACKS = {
  companyName: 'Razón social pendiente',
  companyTaxId: 'RIF pendiente',
  fiscalAddress: 'Dirección fiscal pendiente',
} as const;

export interface FiscalIdentity {
  companyName: string;
  companyTaxId: string;
  fiscalAddress: string;
  printNotes: string;
}

function normalized(value: string | null | undefined, fallback = ''): string {
  const trimmed = value?.trim();
  return trimmed || fallback;
}

/**
 * Resuelve la identidad fiscal a partir de la configuración actual.
 * Los valores vacíos caen a textos pendientes, nunca a datos fijos antiguos.
 */
export function resolveFiscalIdentity(fiscal?: FiscalSettings | null): FiscalIdentity {
  return {
    companyName: normalized(fiscal?.companyName, FISCAL_IDENTITY_FALLBACKS.companyName),
    companyTaxId: normalized(fiscal?.companyTaxId, FISCAL_IDENTITY_FALLBACKS.companyTaxId),
    fiscalAddress: normalized(fiscal?.fiscalAddress, FISCAL_IDENTITY_FALLBACKS.fiscalAddress),
    printNotes: normalized(fiscal?.printNotes),
  };
}

/**
 * La leyenda de una factura ya emitida es la del snapshot; solo se usa la
 * configuración actual cuando el documento no conserva esa leyenda.
 */
export function resolveFiscalPrintNotes(
  snapshotNotes?: string | null,
  settingsNotes?: string | null
): string {
  return normalized(snapshotNotes) || normalized(settingsNotes);
}
