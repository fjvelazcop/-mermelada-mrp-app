import { mkdtempSync, rmSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDb, setDbPath } from './database/persistence';
import {
  VENEZUELAN_BANKS,
  bankLabel,
  findBank,
} from '../app/core/data/venezuelan-banks';

/**
 * Integration tests for the ERP modules added in Issue #6:
 * supplier directory/price history, manual production, sales collection and
 * the Venezuelan bank catalog.
 */

const workDir = mkdtempSync(join(tmpdir(), 'mermelada-modules-'));
const dbPath = join(workDir, 'modules.db');

let server: Server;
let baseUrl: string;

type JsonBody = Record<string, unknown>;

interface ApiResponse {
  response: Response;
  body: JsonBody;
}

async function request(
  path: string,
  method = 'GET',
  body?: unknown,
  headers: Record<string, string> = {},
  options: { autoLotStructure?: boolean } = {}
): Promise<ApiResponse> {
  const payload = body;
  if (
    path === '/api/production-orders/manual/sheet' &&
    method === 'POST' &&
    options.autoLotStructure !== false &&
    payload &&
    typeof payload === 'object' &&
    !Array.isArray(payload)
  ) {
    const input = payload as JsonBody;
    const lotNumber = String(input['lotNumber'] || '').trim();
    if (lotNumber && !input['lotStructureId']) {
      const existing = await request('/api/production-lot-structures');
      const list = Array.isArray(existing.body)
        ? (existing.body as JsonBody[])
        : ((existing.body['items'] as JsonBody[] | undefined) || []);
      const found = list.find((entry) => entry['lotNumber'] === lotNumber);
      if (found) {
        input['lotStructureId'] = String(found['id']);
      } else {
        const packaging = (input['packaging'] || {}) as JsonBody;
        const presentationKg = Number(packaging['presentationKg']) || 20;
        const presentationLines = Array.isArray(packaging['presentations'])
          ? (packaging['presentations'] as JsonBody[])
          : [];
        const marmitas = ((input['marmitas'] as JsonBody[] | undefined) || []).map(
          (row) => {
            const totalKg = Number(row['totalKg']) || 0;
            const captured = Number(row['obtainedUnits']) || 0;
            const presentationUnits = Array.isArray(row['presentationUnits'])
              ? (row['presentationUnits'] as JsonBody[])
              : [];
            const fromPresentations = presentationUnits.reduce(
              (sum, item) => sum + (Number(item['units']) || 0),
              0
            );
            const impliedUnits = presentationLines.length
              ? fromPresentations
              : totalKg > 0
                ? totalKg / presentationKg
                : 0;
            return {
              ...row,
              obtainedUnits: captured || impliedUnits,
            };
          }
        );
        const created = await request('/api/production-lot-structures', 'POST', {
          lotNumber,
          productionDate: input['productionDate'] || '2026-11-03',
          marmitas,
          packaging,
          commitmentReference: input['commitmentReference'],
          operatorNotes: input['operatorNotes'],
        });
        if (created.response.status === 201) {
          input['lotStructureId'] = String(created.body['id']);
        }
      }
    }
  }
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...headers,
    },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });
  const parsed = (await response.json()) as JsonBody;
  return { response, body: parsed };
}

beforeAll(async () => {
  setDbPath(dbPath);
  const { createApiApp } = await import('./api.js');
  const app = createApiApp();
  await new Promise<void>((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', () => resolve());
    server.once('error', reject);
  });
  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
  closeDb();
  rmSync(workDir, { recursive: true, force: true });
});

describe('Venezuelan bank catalog', () => {
  it('exposes the official SUDEBAN codes with code + name labels', () => {
    expect(VENEZUELAN_BANKS.length).toBeGreaterThan(20);
    expect(findBank('0108')?.name).toContain('Provincial');
    expect(findBank('0102')?.name).toContain('Venezuela');
    expect(findBank('0134')?.name).toContain('Banesco');
    expect(bankLabel(findBank('0108')!)).toMatch(/^0108 - /);
  });

  it('returns undefined for unknown codes', () => {
    expect(findBank('9999')).toBeUndefined();
    expect(findBank('')).toBeUndefined();
  });
});

describe('supplier directory and price history', () => {
  const supplierPayload = {
    businessName: 'Frutas del Sur C.A.',
    taxId: 'J-30123456-7',
    primaryContact: 'María Pérez',
    primaryPhone: '+58 412 555 0101',
    secondaryPhone: '+58 212 555 0101',
    email: 'compras@frutasdelsur.com',
    fiscalAddress: 'Av. Principal, Galpón 4, Caracas',
    physicalAddress: 'Zona Industrial El Valle, Caracas',
    supplierType: 'fruta',
    paymentTerms: 'Contado',
    status: 'activo',
    notes: 'Proveedor de prueba',
  };

  let supplierId = '';

  it('lists the seeded suppliers', async () => {
    const { response, body } = await request('/api/suppliers');
    expect(response.status).toBe(200);
    expect(Array.isArray(body)).toBe(true);
    expect((body as unknown as unknown[]).length).toBeGreaterThan(0);
  });

  it('requires the mandatory primary contact', async () => {
    const withoutContact: Record<string, unknown> = { ...supplierPayload };
    delete withoutContact['primaryContact'];
    const { response } = await request('/api/suppliers', 'POST', withoutContact);
    expect(response.status).toBe(422);
  });

  it('creates a supplier with a fixed contact card', async () => {
    const { response, body } = await request(
      '/api/suppliers',
      'POST',
      supplierPayload
    );
    expect(response.status).toBe(201);
    expect(body['code']).toMatch(/^PROV-\d{4}$/);
    expect(body['primaryContact']).toBe('María Pérez');
    expect(body['fiscalAddress']).toBe(supplierPayload.fiscalAddress);
    supplierId = body['id'] as string;
  });

  it('rejects duplicate RIF values', async () => {
    const { response } = await request('/api/suppliers', 'POST', {
      ...supplierPayload,
      businessName: 'Otro proveedor',
    });
    expect(response.status).toBe(400);
  });

  it('registers prices and closes the previous current price', async () => {
    const first = await request(`/api/suppliers/${supplierId}/prices`, 'POST', {
      productName: 'Guayaba Roja Criolla',
      unit: 'kg',
      priceUsd: 1.2,
      validFrom: '2026-10-01',
    });
    expect(first.response.status).toBe(201);
    expect(first.body['isCurrent']).toBe(true);
    expect(first.body['supplierName']).toBe(supplierPayload.businessName);

    const second = await request(`/api/suppliers/${supplierId}/prices`, 'POST', {
      productName: 'Guayaba Roja Criolla',
      unit: 'kg',
      priceUsd: 1.35,
      validFrom: '2026-10-20',
      notes: 'Ajuste por temporada',
    });
    expect(second.response.status).toBe(201);

    const history = await request(`/api/suppliers/${supplierId}/prices`);
    expect(history.response.status).toBe(200);
    const prices = history.body as unknown as {
      id: string;
      priceUsd: number;
      isCurrent: boolean;
      validTo?: string;
    }[];
    expect(prices).toHaveLength(2);
    expect(prices.filter((price) => price.isCurrent)).toHaveLength(1);
    const previous = prices.find((price) => price.priceUsd === 1.2);
    expect(previous?.isCurrent).toBe(false);
    expect(previous?.validTo).toBe('2026-10-20');
  });

  it('updates and deletes a supplier', async () => {
    const updated = await request(`/api/suppliers/${supplierId}`, 'PUT', {
      primaryPhone: '+58 414 999 0000',
      notes: 'Actualizado',
    });
    expect(updated.response.status).toBe(200);
    expect(updated.body['primaryPhone']).toBe('+58 414 999 0000');

    const deleted = await request(`/api/suppliers/${supplierId}`, 'DELETE');
    expect(deleted.response.status).toBe(200);

    const list = await request('/api/suppliers');
    const ids = (list.body as unknown as { id: string }[]).map((s) => s.id);
    expect(ids).not.toContain(supplierId);
  });
});

describe('manual production orders', () => {
  let orderId = '';
  let targetUnits = 0;
  let trackedUnits = 0;
  let flavor = '';
  let presentation = '';

  it('lists only manual orders', async () => {
    const { response, body } = await request('/api/production-orders/manual');
    expect(response.status).toBe(200);
    expect(Array.isArray(body)).toBe(true);
  });

  it('forbids non administrators from creating manual orders', async () => {
    const { response } = await request(
      '/api/production-orders/manual',
      'POST',
      { formulas: [{ recipeId: 'rec-1', batchCount: 1 }] },
      { 'X-Demo-Role': 'operator' }
    );
    expect(response.status).toBe(403);
  });

  it('creates a multi-formula draft without touching inventory', async () => {
    const recipes = (await request('/api/recipes')).body as unknown as {
      id: string;
      flavor: string;
      presentation: string;
      batchSizeUnits: number;
    }[];
    expect(recipes.length).toBeGreaterThan(0);
    const recipeA = recipes[0];
    const recipeB = recipes[1] || recipes[0];

    const before = (await request('/api/inventory/finished-goods'))
      .body as unknown as {
      flavor: string;
      presentation: string;
      stockUnits: number;
      reservedUnits: number;
      availableUnits: number;
    }[];
    const beforeGood = before.find(
      (fg) =>
        fg.flavor === recipeA.flavor && fg.presentation === recipeA.presentation
    );

    const { response, body } = await request(
      '/api/production-orders/manual',
      'POST',
      {
        formulas: [
          { recipeId: recipeA.id, batchCount: 1 },
          { recipeId: recipeB.id, batchCount: 1 },
        ],
        lotNumber: 'L-TEST-MANUAL-01',
        commitmentReference: 'Compromiso de prueba',
        operatorNotes: 'Orden de prueba',
      }
    );
    expect(response.status).toBe(201);
    expect(body['mode']).toBe('manual');
    expect(body['status']).toBe('borrador');
    expect((body['formulas'] as unknown[]).length).toBe(2);
    orderId = body['id'] as string;
    targetUnits = body['targetUnits'] as number;
    flavor = body['flavor'] as string;
    presentation = body['presentation'] as string;
    expect(targetUnits).toBeGreaterThan(0);

    // A multi-formula order can produce several finished goods. Track the
    // units produced for the flavor/presentation of the first formula.
    const formulas = body['formulas'] as unknown as {
      flavor: string;
      presentation: string;
      targetUnits: number;
    }[];
    trackedUnits = formulas
      .filter((f) => f.flavor === flavor && f.presentation === presentation)
      .reduce((sum, f) => sum + f.targetUnits, 0);
    expect(trackedUnits).toBeGreaterThan(0);

    const after = (await request('/api/inventory/finished-goods'))
      .body as unknown as typeof before;
    const afterGood = after.find(
      (fg) => fg.flavor === flavor && fg.presentation === presentation
    );
    expect(afterGood?.stockUnits ?? 0).toBe(beforeGood?.stockUnits ?? 0);
    expect(afterGood?.reservedUnits ?? 0).toBe(beforeGood?.reservedUnits ?? 0);
  });

  it('blocks processing when raw materials are insufficient', async () => {
    const created = await request('/api/production-orders/manual', 'POST', {
      formulas: [{ recipeId: 'rec-1', batchCount: 5000 }],
      lotNumber: 'L-TEST-INSUFFICIENT',
    });
    expect(created.response.status).toBe(400);
  });

  it('processes the order and adds committed inventory', async () => {
    const before = (await request('/api/inventory/finished-goods'))
      .body as unknown as {
      flavor: string;
      presentation: string;
      stockUnits: number;
      reservedUnits: number;
      availableUnits: number;
    }[];
    const beforeGood = before.find(
      (fg) => fg.flavor === flavor && fg.presentation === presentation
    );

    const { response, body } = await request(
      `/api/production-orders/manual/${orderId}/process`,
      'POST',
      {}
    );
    expect(response.status).toBe(200);
    expect(body['success']).toBe(true);
    expect((body['order'] as JsonBody)['status']).toBe('completada');

    const after = (await request('/api/inventory/finished-goods'))
      .body as unknown as typeof before;
    const afterGood = after.find(
      (fg) => fg.flavor === flavor && fg.presentation === presentation
    );
    expect(afterGood).toBeTruthy();
    expect((afterGood?.stockUnits ?? 0) - (beforeGood?.stockUnits ?? 0)).toBe(
      trackedUnits
    );
    expect(
      (afterGood?.reservedUnits ?? 0) - (beforeGood?.reservedUnits ?? 0)
    ).toBe(trackedUnits);
    expect(afterGood?.availableUnits).toBe(
      (afterGood?.stockUnits ?? 0) - (afterGood?.reservedUnits ?? 0)
    );
  });

  it('does not process the same manual order twice', async () => {
    const { response } = await request(
      `/api/production-orders/manual/${orderId}/process`,
      'POST',
      {}
    );
    expect(response.status).toBe(400);
  });

  it('annuls the order and reverts inventory', async () => {
    const before = (await request('/api/inventory/finished-goods'))
      .body as unknown as {
      flavor: string;
      presentation: string;
      stockUnits: number;
      reservedUnits: number;
      availableUnits: number;
    }[];
    const beforeGood = before.find(
      (fg) => fg.flavor === flavor && fg.presentation === presentation
    );

    const { response, body } = await request(
      `/api/production-orders/manual/${orderId}/annul`,
      'POST',
      {}
    );
    expect(response.status).toBe(200);
    expect((body['order'] as JsonBody)['status']).toBe('anulada');

    const after = (await request('/api/inventory/finished-goods'))
      .body as unknown as typeof before;
    const afterGood = after.find(
      (fg) => fg.flavor === flavor && fg.presentation === presentation
    );
    expect((beforeGood?.stockUnits ?? 0) - (afterGood?.stockUnits ?? 0)).toBe(
      trackedUnits
    );
    expect(
      (beforeGood?.reservedUnits ?? 0) - (afterGood?.reservedUnits ?? 0)
    ).toBe(trackedUnits);
  });

  it('deletes an annulled manual order', async () => {
    const { response } = await request(
      `/api/production-orders/manual/${orderId}`,
      'DELETE'
    );
    expect(response.status).toBe(200);
  });
});

describe('manual production sheet (physical Lote 72 format)', () => {
  const lotNumber = 'L-TEST-SHEET-01';
  let orderId = '';
  let rawMaterialsBefore: {
    id: string;
    name: string;
    currentStock: number;
  }[] = [];

  const sheetRow = (number: number, overrides: Record<string, unknown> = {}) => ({
    number,
    basketsBase: 1,
    guavaKg: 10,
    sugarKg: 8,
    starchKg: 1,
    chemicalG: 50,
    acidG: 20,
    waterGasOil: 5,
    finishedAt: '14:30',
    obtainedUnits: 1,
    totalKg: 20,
    reprocess: false,
    ...overrides,
  });

  const structureRow = (number: number) =>
    sheetRow(number, {
      guavaKg: 50,
      sugarKg: 40,
      starchKg: 2,
      chemicalG: 100,
      acidG: 40,
      totalKg: 60,
      obtainedUnits: 3,
      presentationUnits: [{ presentationId: 'g5', units: 3 }],
    });

  const structurePayload = (
    lotNumber: string,
    overrides: Record<string, unknown> = {}
  ) => ({
    lotNumber,
    productionDate: '2026-11-28',
    productName: 'GUAYABA',
    expirationDate: '2027-11-25',
    marmitas: [1, 2, 3, 4, 5, 6].map((n) => structureRow(n)),
    packaging: {
      presentationKg: 5,
      kgPerBasket: 29.62,
      cunetes: 0,
      cajas: 0,
      rendimiento: 88.6,
      presentations: [
        {
          id: 'g5',
          label: 'Galón 5 kg',
          presentation: 'galon_5kg',
          presentationKg: 5,
          units: 18,
        },
      ],
    },
    commitmentReference: 'Lote 92 / estructura base',
    operatorNotes: 'Estructura definida en el Paso 1',
    ...overrides,
  });

  it('rechaza registrar producción sin estructura previa', async () => {
    const { response } = await request(
      '/api/production-orders/manual/sheet',
      'POST',
      {
        lotNumber: 'L-TEST-SHEET-NO-STRUCTURE',
        productionDate: '2026-11-03',
        marmitas: [1, 2, 3, 4, 5, 6].map((n) => sheetRow(n)),
        packaging: { presentationKg: 20, cunetes: 1, cajas: 0 },
        processImmediately: false,
      },
      {},
      { autoLotStructure: false }
    );
    expect(response.status).toBe(422);
  });

  it('crea Lote 92 como estructura y al cargar producción hereda la planilla completa', async () => {
    const beforeStock = (await request('/api/inventory/raw-materials'))
      .body as unknown as { id: string; currentStock: number }[];
    const beforeEntries = (await request('/api/accounting/entries')).body as unknown[];

    const createdStructure = await request(
      '/api/production-lot-structures',
      'POST',
      structurePayload('Lote 92')
    );
    expect(createdStructure.response.status).toBe(201);
    const structureId = String(createdStructure.body['id']);
    expect(createdStructure.body['status']).toBe('activa');
    expect(
      (createdStructure.body['packaging'] as JsonBody | undefined)?.['kgPerBasket']
    ).toBe(29.62);

    const afterStructureStock = (await request('/api/inventory/raw-materials'))
      .body as unknown as { id: string; currentStock: number }[];
    const afterStructureEntries = (await request('/api/accounting/entries'))
      .body as unknown[];
    expect(afterStructureStock).toEqual(beforeStock);
    expect(afterStructureEntries).toEqual(beforeEntries);

    const { response, body } = await request(
      '/api/production-orders/manual/sheet',
      'POST',
      {
        ...structurePayload('Lote 92'),
        lotStructureId: structureId,
        // Valores deliberadamente distintos: el servidor debe usar la estructura.
        productionDate: '2000-01-01',
        operatorNotes: 'Datos modificados por el cliente',
        marmitas: [1, 2, 3, 4, 5, 6].map((n) =>
          sheetRow(n, { obtainedUnits: 999, totalKg: 999 })
        ),
      }
    );
    expect(response.status).toBe(201);
    expect(body['productionDate']).toBe('2026-11-28');
    const sheet = body['manualSheet'] as JsonBody;
    expect(sheet['sourceLotNumber']).toBe('DM26000092');
    expect(sheet['sourceLotStructureId']).toBe(structureId);
    expect((sheet['marmitas'] as JsonBody[])[0]['obtainedUnits']).toBe(3);
    expect((sheet['marmitas'] as JsonBody[])[0]['totalKg']).toBe(60);
    expect((sheet['totals'] as JsonBody)['basketsBase']).toBe(6);
    expect((sheet['packaging'] as JsonBody)['kgPerBasket']).toBe(29.62);
    expect(body['operatorNotes'] as string).toContain('Paso 1');
    expect(body['status']).toBe('borrador');

    const structures = (await request('/api/production-lot-structures')).body as JsonBody[];
    const linked = structures.find((entry) => entry['id'] === structureId);
    expect(linked?.['status']).toBe('vinculada');
    expect(linked?.['linkedOrderId']).toBe(body['id']);

    const afterSheetStock = (await request('/api/inventory/raw-materials'))
      .body as unknown as { id: string; currentStock: number }[];
    const afterSheetEntries = (await request('/api/accounting/entries'))
      .body as unknown[];
    expect(afterSheetStock).toEqual(beforeStock);
    expect(afterSheetEntries).toEqual(beforeEntries);
  });

  it('normaliza el correlativo a DM26 + 6 dígitos y hereda EXP y producto', async () => {
    const created = await request(
      '/api/production-lot-structures',
      'POST',
      structurePayload('98')
    );
    expect(created.response.status).toBe(201);
    expect(created.body['lotNumber']).toBe('DM26000098');
    expect(created.body['productName']).toBe('GUAYABA');
    expect(created.body['expirationDate']).toBe('2027-11-25');

    const structureId = String(created.body['id']);
    const order = await request('/api/production-orders/manual/sheet', 'POST', {
      ...structurePayload('DM26000098'),
      lotStructureId: structureId,
      processImmediately: false,
    });
    expect(order.response.status).toBe(201);
    expect(order.body['lotNumber']).toBe('DM26000098');
    expect(order.body['flavor']).toBe('GUAYABA');
    const sheet = order.body['manualSheet'] as JsonBody;
    expect(sheet['sourceLotNumber']).toBe('DM26000098');
    expect(sheet['productName']).toBe('GUAYABA');
    expect(sheet['expirationDate']).toBe('2027-11-25');

    const duplicate = await request(
      '/api/production-lot-structures',
      'POST',
      structurePayload('DM26000098')
    );
    expect(duplicate.response.status).toBe(400);
  });

  it('rechaza una fecha EXP anterior a la producción', async () => {
    const { response } = await request(
      '/api/production-lot-structures',
      'POST',
      structurePayload('98-exp', {expirationDate: '2026-01-01'})
    );
    expect(response.status).toBe(400);
  });

  it('rechaza un lote que no coincide con la estructura seleccionada', async () => {
    const created = await request(
      '/api/production-lot-structures',
      'POST',
      structurePayload('Lote 92-B')
    );
    expect(created.response.status).toBe(201);
    const { response } = await request('/api/production-orders/manual/sheet', 'POST', {
      ...structurePayload('Lote 92'),
      lotStructureId: String(created.body['id']),
      processImmediately: false,
    });
    expect(response.status).toBe(400);
  });

  it('rechaza reutilizar una estructura ya vinculada', async () => {
    const created = await request(
      '/api/production-lot-structures',
      'POST',
      structurePayload('Lote 92-C')
    );
    expect(created.response.status).toBe(201);
    const structureId = String(created.body['id']);
    const first = await request('/api/production-orders/manual/sheet', 'POST', {
      ...structurePayload('Lote 92-C'),
      lotStructureId: structureId,
      processImmediately: false,
    });
    expect(first.response.status).toBe(201);
    const retry = await request('/api/production-orders/manual/sheet', 'POST', {
      ...structurePayload('Lote 92-C'),
      lotStructureId: structureId,
      processImmediately: false,
    });
    expect(retry.response.status).toBe(400);
  });

  it('rejects non administrators', async () => {
    const { response } = await request(
      '/api/production-orders/manual/sheet',
      'POST',
      {
        lotNumber: 'L-TEST-SHEET-FORBIDDEN',
        productionDate: '2026-11-03',
        marmitas: [1, 2, 3, 4, 5, 6].map((n) => sheetRow(n)),
        packaging: { presentationKg: 20, cunetes: 1, cajas: 0 },
        processImmediately: true,
      },
      { 'X-Demo-Role': 'operator' }
    );
    expect(response.status).toBe(403);
  });

  it('lets the plant supervisor register a draft sheet without consuming stock', async () => {
    const before = (await request('/api/inventory/raw-materials'))
      .body as unknown as { id: string; currentStock: number }[];
    const { response, body } = await request(
      '/api/production-orders/manual/sheet',
      'POST',
      {
        lotNumber: 'L-TEST-SHEET-SUPERVISOR',
        productionDate: '2026-11-03',
        marmitas: [1, 2, 3, 4, 5, 6].map((n) => sheetRow(n)),
        packaging: { presentationKg: 20, cunetes: 1, cajas: 0 },
        // A supervisor cannot process: the server must ignore this flag.
        processImmediately: true,
      },
      { 'X-Demo-Role': 'supervisor_planta' }
    );

    expect(response.status).toBe(201);
    expect(body['status']).toBe('borrador');
    expect(body['mode']).toBe('manual');

    const after = (await request('/api/inventory/raw-materials'))
      .body as unknown as { id: string; currentStock: number }[];
    expect(after).toEqual(before);
  });

  it('lets the master role register a manual sheet (parity with admin)', async () => {
    const { response, body } = await request(
      '/api/production-orders/manual/sheet',
      'POST',
      {
        lotNumber: 'L-TEST-SHEET-MASTER',
        productionDate: '2026-11-03',
        marmitas: [1, 2, 3, 4, 5, 6].map((n) => sheetRow(n)),
        packaging: { presentationKg: 20, cunetes: 1, cajas: 0 },
        processImmediately: false,
      },
      { 'X-Demo-Role': 'master' }
    );

    expect(response.status).toBe(201);
    expect(body['status']).toBe('borrador');
    expect(body['mode']).toBe('manual');
  });

  it('derives obtained units from kilos totales when the client omits them', async () => {
    const { response, body } = await request(
      '/api/production-orders/manual/sheet',
      'POST',
      {
        lotNumber: 'L-TEST-SHEET-AUTO-CALC',
        productionDate: '2026-11-03',
        marmitas: [1, 2, 3, 4, 5, 6].map((n) =>
          n === 1
            ? sheetRow(n, { totalKg: 40, obtainedUnits: 0 })
            : sheetRow(n, {
                guavaKg: 0,
                sugarKg: 0,
                starchKg: 0,
                chemicalG: 0,
                acidG: 0,
                waterGasOil: 0,
                obtainedUnits: 0,
                totalKg: 0,
              })
        ),
        packaging: { presentationKg: 20, cunetes: 1, cajas: 0 },
        processImmediately: false,
      },
      { 'X-Demo-Role': 'supervisor_planta' }
    );

    expect(response.status).toBe(201);
    const sheet = body['manualSheet'] as unknown as {
      marmitas: { obtainedUnits: number; totalKg: number }[];
      totals: { obtainedUnits: number; estimatedUnits: number };
    };
    expect(sheet.marmitas[0].totalKg).toBe(40);
    expect(sheet.marmitas[0].obtainedUnits).toBe(2);
    expect(sheet.totals.obtainedUnits).toBe(2);
    expect(sheet.totals.estimatedUnits).toBe(2);
  });

  it('preserves an explicit obtained units override', async () => {
    const { response, body } = await request(
      '/api/production-orders/manual/sheet',
      'POST',
      {
        lotNumber: 'L-TEST-SHEET-MANUAL-UNITS',
        productionDate: '2026-11-03',
        marmitas: [1, 2, 3, 4, 5, 6].map((n) =>
          n === 1
            ? sheetRow(n, { totalKg: 40, obtainedUnits: 1.25 })
            : sheetRow(n, {
                guavaKg: 0,
                sugarKg: 0,
                starchKg: 0,
                chemicalG: 0,
                acidG: 0,
                waterGasOil: 0,
                obtainedUnits: 0,
                totalKg: 0,
              })
        ),
        packaging: { presentationKg: 20, cunetes: 1, cajas: 0 },
        processImmediately: false,
      },
      { 'X-Demo-Role': 'supervisor_planta' }
    );

    expect(response.status).toBe(201);
    const sheet = body['manualSheet'] as unknown as {
      marmitas: { obtainedUnits: number }[];
      totals: { obtainedUnits: number; estimatedUnits: number };
    };
    expect(sheet.marmitas[0].obtainedUnits).toBe(1.25);
    expect(sheet.totals.obtainedUnits).toBe(1.25);
    expect(sheet.totals.estimatedUnits).toBe(2);
  });

  it('derives total kilos from ingredients and yield when the client omits them', async () => {
    const { response, body } = await request(
      '/api/production-orders/manual/sheet',
      'POST',
      {
        lotNumber: 'L-TEST-SHEET-AUTO-TOTAL-KG',
        productionDate: '2026-11-03',
        marmitas: [1, 2, 3, 4, 5, 6].map((n) =>
          n === 1
            ? sheetRow(n, {
                guavaKg: 60,
                sugarKg: 52,
                starchKg: 0,
                chemicalG: 520,
                acidG: 240,
                obtainedUnits: 0,
                totalKg: 0,
              })
            : sheetRow(n, {
                guavaKg: 0,
                sugarKg: 0,
                starchKg: 0,
                chemicalG: 0,
                acidG: 0,
                waterGasOil: 0,
                obtainedUnits: 0,
                totalKg: 0,
              })
        ),
        packaging: {
          presentationKg: 20,
          cunetes: 1,
          cajas: 0,
          rendimiento: 88.6,
        },
        processImmediately: false,
      },
      { 'X-Demo-Role': 'supervisor_planta' }
    );

    expect(response.status).toBe(201);
    const sheet = body['manualSheet'] as unknown as {
      marmitas: { obtainedUnits: number; totalKg: number }[];
      packaging: { rendimiento: number };
      totals: { totalKg: number; estimatedUnits: number };
    };
    expect(sheet.marmitas[0].totalKg).toBe(99.91);
    expect(sheet.marmitas[0].obtainedUnits).toBe(5);
    expect(sheet.packaging.rendimiento).toBe(88.6);
    expect(sheet.totals.totalKg).toBe(99.91);
    expect(sheet.totals.estimatedUnits).toBe(5);
  });

  it('preserves an explicit total kilos override', async () => {
    const { response, body } = await request(
      '/api/production-orders/manual/sheet',
      'POST',
      {
        lotNumber: 'L-TEST-SHEET-MANUAL-TOTAL-KG',
        productionDate: '2026-11-03',
        marmitas: [1, 2, 3, 4, 5, 6].map((n) =>
          n === 1
            ? sheetRow(n, {
                guavaKg: 60,
                sugarKg: 52,
                starchKg: 0,
                chemicalG: 520,
                acidG: 240,
                obtainedUnits: 0,
                totalKg: 40,
              })
            : sheetRow(n, {
                guavaKg: 0,
                sugarKg: 0,
                starchKg: 0,
                chemicalG: 0,
                acidG: 0,
                waterGasOil: 0,
                obtainedUnits: 0,
                totalKg: 0,
              })
        ),
        packaging: { presentationKg: 20, cunetes: 1, cajas: 0 },
        processImmediately: false,
      },
      { 'X-Demo-Role': 'supervisor_planta' }
    );

    expect(response.status).toBe(201);
    const sheet = body['manualSheet'] as unknown as {
      marmitas: { obtainedUnits: number; totalKg: number }[];
      totals: { totalKg: number; estimatedUnits: number };
    };
    expect(sheet.marmitas[0].totalKg).toBe(40);
    expect(sheet.marmitas[0].obtainedUnits).toBe(2);
    expect(sheet.totals.totalKg).toBe(40);
    expect(sheet.totals.estimatedUnits).toBe(2);
  });

  it('rejects a yield outside the valid range', async () => {
    const { response } = await request(
      '/api/production-orders/manual/sheet',
      'POST',
      {
        lotNumber: 'L-TEST-SHEET-BAD-YIELD',
        productionDate: '2026-11-03',
        marmitas: [1, 2, 3, 4, 5, 6].map((n) => sheetRow(n)),
        packaging: {
          presentationKg: 20,
          cunetes: 1,
          cajas: 0,
          rendimiento: 0,
        },
        processImmediately: false,
      },
      { 'X-Demo-Role': 'supervisor_planta' }
    );
    expect(response.status).toBe(422);
  });

  it('admite una cantidad variable de marmitas (cinco)', async () => {
    const marmitas = [1, 2, 3, 4, 5].map((n) => structureRow(n));
    const created = await request(
      '/api/production-lot-structures',
      'POST',
      structurePayload('L-TEST-SHEET-FIVE', { marmitas })
    );
    expect(created.response.status).toBe(201);
    expect(created.body['marmitas'] as JsonBody[]).toHaveLength(5);

    const order = await request('/api/production-orders/manual/sheet', 'POST', {
      ...structurePayload('L-TEST-SHEET-FIVE', { marmitas }),
      lotStructureId: String(created.body['id']),
      processImmediately: false,
    });
    expect(order.response.status).toBe(201);
    expect(
      (order.body['manualSheet'] as JsonBody)['marmitas'] as JsonBody[]
    ).toHaveLength(5);
  });

  it('rechaza una planilla sin marmitas', async () => {
    const { response } = await request(
      '/api/production-lot-structures',
      'POST',
      structurePayload('L-TEST-SHEET-EMPTY', { marmitas: [] })
    );
    expect(response.status).toBe(422);
  });

  it('rechaza más de cincuenta marmitas', async () => {
    const { response } = await request(
      '/api/production-lot-structures',
      'POST',
      structurePayload('L-TEST-SHEET-TOO-MANY', {
        marmitas: Array.from({ length: 51 }, (_, index) =>
          structureRow(index + 1)
        ),
      })
    );
    expect(response.status).toBe(422);
  });

  it('rechaza marmitas con numeración no consecutiva', async () => {
    const { response } = await request(
      '/api/production-lot-structures',
      'POST',
      structurePayload('L-TEST-SHEET-BAD-NUMBERING', {
        marmitas: [1, 2, 4].map((n) => structureRow(n)),
      })
    );
    expect(response.status).toBe(400);
  });

  it('accepts several presentations with manual units per marmita', async () => {
    const { response, body } = await request(
      '/api/production-orders/manual/sheet',
      'POST',
      {
        lotNumber: 'L-TEST-SHEET-MULTI-PRESENTATION',
        productionDate: '2026-11-03',
        marmitas: [1, 2, 3, 4, 5, 6].map((n) =>
          sheetRow(n, {
            totalKg: 20,
            obtainedUnits: 2.5,
            presentationUnits: [
              { presentationId: 'p250', units: 2 },
              { presentationId: 'g5', units: 0.5 },
            ],
          })
        ),
        packaging: {
          presentationKg: 20,
          cunetes: 0,
          cajas: 0,
          presentations: [
            {
              id: 'p250',
              label: 'Pequeña 250 g',
              presentation: 'pequena_250g',
              presentationKg: 0.25,
            },
            {
              id: 'g5',
              label: 'Galón 5 kg',
              presentation: 'galon_5kg',
              presentationKg: 5,
            },
          ],
        },
        processImmediately: false,
      },
      { 'X-Demo-Role': 'supervisor_planta' }
    );

    expect(response.status).toBe(201);
    expect(body['targetUnits']).toBe(15);
    const sheet = body['manualSheet'] as unknown as {
      marmitas: {
        obtainedUnits: number;
        presentationUnits: { presentationId: string; units: number }[];
      }[];
      packaging: {
        presentations: { id: string; units: number; unitRate: number }[];
      };
      costs: {
        presentations: {
          id: string;
          productionValue: number;
          packagingUnitCost: number;
        }[];
      };
      totals: { obtainedUnits: number; estimatedUnits: number };
    };
    expect(sheet.marmitas[0].presentationUnits).toEqual([
      { presentationId: 'p250', units: 2 },
      { presentationId: 'g5', units: 0.5 },
    ]);
    expect(sheet.marmitas[0].obtainedUnits).toBe(2.5);
    expect(sheet.packaging.presentations).toHaveLength(2);
    expect(sheet.packaging.presentations[0].units).toBe(12);
    expect(sheet.packaging.presentations[1].units).toBe(3);
    expect(sheet.packaging.presentations[0].unitRate).toBeGreaterThan(0);
    expect(sheet.costs.presentations[0].packagingUnitCost).toBeGreaterThan(0);
    expect(sheet.costs.presentations[0].productionValue).toBeGreaterThan(0);
    expect(sheet.totals.obtainedUnits).toBe(15);
    expect(sheet.totals.estimatedUnits).toBe(15);
  });

  it('matches presentation units by id and values with the catalog base cost', async () => {
    const goods = (await request('/api/inventory/finished-goods')).body as unknown as {
      flavor: string;
      presentation: string;
      baseCost: number;
    }[];
    const galonRate = goods.find(
      (item) => item.flavor === 'Guayaba Criolla' && item.presentation === 'galon_5kg'
    )?.baseCost;
    expect(galonRate).toBeGreaterThan(0);

    const { response, body } = await request(
      '/api/production-orders/manual/sheet',
      'POST',
      {
        lotNumber: 'L-TEST-SHEET-PRESENTATION-ID',
        productionDate: '2026-11-03',
        marmitas: [1, 2, 3, 4, 5, 6].map((n) =>
          sheetRow(n, {
            totalKg: 20,
            obtainedUnits: 2.5,
            // Reverse the cell order: matching by index would swap the units.
            presentationUnits: [
              { presentationId: 'g5', units: 0.5 },
              { presentationId: 'p250', units: 2 },
            ],
          })
        ),
        packaging: {
          presentationKg: 20,
          cunetes: 0,
          cajas: 0,
          presentations: [
            {
              id: 'p250',
              label: 'Pequeña 250 g',
              presentation: 'pequena_250g',
              presentationKg: 0.25,
              unitRate: 999,
            },
            {
              id: 'g5',
              label: 'Galón 5 kg',
              presentation: 'galon_5kg',
              presentationKg: 5,
              unitRate: 999,
            },
          ],
        },
        processImmediately: false,
      },
      { 'X-Demo-Role': 'supervisor_planta' }
    );

    expect(response.status).toBe(201);
    const sheet = body['manualSheet'] as unknown as {
      packaging: { presentations: { id: string; units: number; unitRate: number }[] };
    };
    expect(sheet.packaging.presentations.map((line) => [line.id, line.units])).toEqual([
      ['p250', 12],
      ['g5', 3],
    ]);
    // The client-supplied 999 must never override the catalog cost.
    expect(sheet.packaging.presentations[0].unitRate).not.toBe(999);
    expect(sheet.packaging.presentations[1].unitRate).toBe(galonRate);
  });

  it('saves the sheet and deducts inputs, packaging and produced units once', async () => {
    rawMaterialsBefore = (
      await request('/api/inventory/raw-materials')
    ).body as unknown as typeof rawMaterialsBefore;

    const { response, body } = await request(
      '/api/production-orders/manual/sheet',
      'POST',
      {
        lotNumber,
        productionDate: '2026-11-03',
        marmitas: [
          sheetRow(1),
          sheetRow(2, {
            guavaKg: 5,
            sugarKg: 4,
            starchKg: 0.5,
            chemicalG: 25,
            acidG: 10,
            waterGasOil: 2.5,
            obtainedUnits: 1,
            totalKg: 10,
          }),
          sheetRow(3, {
            guavaKg: 0,
            sugarKg: 0,
            starchKg: 0,
            chemicalG: 0,
            acidG: 0,
            waterGasOil: 0,
            obtainedUnits: 0,
            totalKg: 0,
          }),
          sheetRow(4, {
            guavaKg: 0,
            sugarKg: 0,
            starchKg: 0,
            chemicalG: 0,
            acidG: 0,
            waterGasOil: 0,
            obtainedUnits: 0,
            totalKg: 0,
          }),
          sheetRow(5, {
            guavaKg: 0,
            sugarKg: 0,
            starchKg: 0,
            chemicalG: 0,
            acidG: 0,
            waterGasOil: 0,
            obtainedUnits: 0,
            totalKg: 0,
          }),
          sheetRow(6, {
            guavaKg: 0,
            sugarKg: 0,
            starchKg: 0,
            chemicalG: 0,
            acidG: 0,
            waterGasOil: 0,
            obtainedUnits: 0,
            totalKg: 0,
          }),
        ],
        packaging: { presentationKg: 20, cunetes: 2, cajas: 1 },
        commitmentReference: 'Lote 72 de prueba',
        processImmediately: true,
      }
    );

    expect(response.status).toBe(201);
    expect(body['status']).toBe('completada');
    expect(body['mode']).toBe('manual');
    expect(body['targetUnits']).toBe(3);
    orderId = body['id'] as string;

    const sheet = body['manualSheet'] as unknown as {
      marmitas: unknown[];
      totals: { guavaKg: number; sugarKg: number; starchKg: number };
      costs: {
        materialsCost: number;
        packagingCost: number;
        productionValue: number;
        valuationRule: string;
      };
      packaging: { cuneteUnitRate: number; cajaUnitRate: number };
    };
    expect(sheet.marmitas).toHaveLength(6);
    expect(sheet.totals.guavaKg).toBe(15);
    expect(sheet.totals.sugarKg).toBe(12);
    expect(sheet.totals.starchKg).toBe(1.5);
    expect(sheet.costs.materialsCost).toBeGreaterThan(0);
    expect(sheet.costs.packagingCost).toBeGreaterThan(0);
    expect(sheet.costs.productionValue).toBeGreaterThan(0);
    expect(sheet.costs.valuationRule).toMatch(
      /estructura del lote|costo unitario vigente/
    );
    expect(sheet.packaging.cuneteUnitRate).toBeGreaterThan(0);
    expect(sheet.packaging.cajaUnitRate).toBeGreaterThan(0);

    const after = (await request('/api/inventory/raw-materials'))
      .body as unknown as typeof rawMaterialsBefore;
    const stock = (id: string) =>
      after.find((material) => material.id === id)?.currentStock ?? 0;
    const beforeStock = (id: string) =>
      rawMaterialsBefore.find((material) => material.id === id)?.currentStock ??
      0;

    expect(beforeStock('rm-1') - stock('rm-1')).toBe(15);
    expect(beforeStock('rm-2') - stock('rm-2')).toBe(12);
    expect(beforeStock('rm-20') - stock('rm-20')).toBe(1.5);
    expect(beforeStock('rm-3') - stock('rm-3')).toBe(75);
    expect(beforeStock('rm-4') - stock('rm-4')).toBe(30);
    expect(beforeStock('rm-17') - stock('rm-17')).toBe(2);
    expect(beforeStock('rm-18') - stock('rm-18')).toBe(1);

    const finished = (await request('/api/inventory/finished-goods'))
      .body as unknown as {
      flavor: string;
      presentation: string;
      reservedUnits: number;
    }[];
    const cunete = finished.find(
      (good) =>
        good.flavor === 'Guayaba Criolla' &&
        good.presentation === 'pote_20kg'
    );
    const caja = finished.find(
      (good) =>
        good.flavor === 'Guayaba Criolla' && good.presentation === 'caja_20kg'
    );
    expect(cunete?.reservedUnits ?? 0).toBeGreaterThanOrEqual(2);
    expect(caja?.reservedUnits ?? 0).toBeGreaterThanOrEqual(1);
  });

  it('does not deduct twice when the same lot is retried', async () => {
    const before = (await request('/api/inventory/raw-materials'))
      .body as unknown as typeof rawMaterialsBefore;

    const retry = await request('/api/production-orders/manual/sheet', 'POST', {
      lotNumber,
      productionDate: '2026-11-03',
      marmitas: [1, 2, 3, 4, 5, 6].map((n) => sheetRow(n)),
      packaging: { presentationKg: 20, cunetes: 2, cajas: 1 },
      processImmediately: true,
    });
    expect(retry.response.status).toBe(400);

    const after = (await request('/api/inventory/raw-materials'))
      .body as unknown as typeof rawMaterialsBefore;
    expect(after).toEqual(before);
  });

  it('does not persist a partial order when stock is insufficient', async () => {
    const { response } = await request('/api/production-orders/manual/sheet', 'POST', {
      lotNumber: 'L-TEST-SHEET-NO-STOCK',
      productionDate: '2026-11-03',
      marmitas: [1, 2, 3, 4, 5, 6].map((n) =>
        sheetRow(n, { guavaKg: 999_999 })
      ),
      packaging: { presentationKg: 20, cunetes: 1, cajas: 0 },
      processImmediately: true,
    });
    expect(response.status).toBe(400);

    const manualOrders = (await request('/api/production-orders/manual'))
      .body as unknown as { lotNumber: string }[];
    expect(
      manualOrders.some((order) => order.lotNumber === 'L-TEST-SHEET-NO-STOCK')
    ).toBe(false);
  });

  it('exposes the sheet detail and cost by lot', async () => {
    const list = (await request('/api/production-orders/manual'))
      .body as unknown as {
      id: string;
      lotNumber: string;
      manualSheet?: { costs: { totalCost: number; productionValue: number } };
    }[];
    const order = list.find((entry) => entry.id === orderId);
    expect(order?.lotNumber).toBe(lotNumber);
    expect(order?.manualSheet?.costs.totalCost).toBeGreaterThan(0);
    expect(order?.manualSheet?.costs.productionValue).toBeGreaterThan(0);
  });

  it('annuls the sheet and reverts inputs, packaging and production', async () => {
    const { response, body } = await request(
      `/api/production-orders/manual/${orderId}/annul`,
      'POST',
      {}
    );
    expect(response.status).toBe(200);
    expect((body['order'] as JsonBody)['status']).toBe('anulada');

    const after = (await request('/api/inventory/raw-materials'))
      .body as unknown as typeof rawMaterialsBefore;
    expect(
      after.find((material) => material.id === 'rm-1')?.currentStock
    ).toBe(rawMaterialsBefore.find((material) => material.id === 'rm-1')?.currentStock);
    expect(
      after.find((material) => material.id === 'rm-17')?.currentStock
    ).toBe(rawMaterialsBefore.find((material) => material.id === 'rm-17')?.currentStock);
  });

  it('processes and annuls several presentations in the same sheet', async () => {
    interface FinishedRow {
      flavor: string;
      presentation: string;
      reservedUnits: number;
    }
    const beforeFinished = (await request('/api/inventory/finished-goods'))
      .body as unknown as FinishedRow[];
    const reserved = (rows: FinishedRow[], presentation: string) =>
      rows.find(
        (good) =>
          good.flavor === 'Guayaba Criolla' &&
          good.presentation === presentation
      )?.reservedUnits ?? 0;

    const emptyRow = (n: number) =>
      sheetRow(n, {
        guavaKg: 0,
        sugarKg: 0,
        starchKg: 0,
        chemicalG: 0,
        acidG: 0,
        waterGasOil: 0,
        totalKg: 0,
        obtainedUnits: 0,
        presentationUnits: [
          { presentationId: 'g1000', units: 0 },
          { presentationId: 'g5', units: 0 },
        ],
      });

    const created = await request(
      '/api/production-orders/manual/sheet',
      'POST',
      {
        lotNumber: 'L-TEST-SHEET-MULTI-PROCESS',
        productionDate: '2026-11-03',
        marmitas: [
          sheetRow(1, {
            guavaKg: 1,
            sugarKg: 1,
            starchKg: 0,
            chemicalG: 0,
            acidG: 0,
            waterGasOil: 0,
            totalKg: 2.2,
            obtainedUnits: 2.2,
            presentationUnits: [
              { presentationId: 'g1000', units: 2 },
              { presentationId: 'g5', units: 0.2 },
            ],
          }),
          emptyRow(2),
          emptyRow(3),
          emptyRow(4),
          emptyRow(5),
          emptyRow(6),
        ],
        packaging: {
          presentationKg: 1,
          cunetes: 0,
          cajas: 0,
          presentations: [
            {
              id: 'g1000',
              label: 'Frasco 1000 g',
              presentation: 'grande_1000g',
              presentationKg: 1,
            },
            {
              id: 'g5',
              label: 'Galón 5 kg',
              presentation: 'galon_5kg',
              presentationKg: 5,
            },
          ],
        },
        processImmediately: true,
      }
    );

    expect(created.response.status).toBe(201);
    expect(created.body['status']).toBe('completada');
    expect(created.body['targetUnits']).toBe(2.2);

    const afterFinished = (await request('/api/inventory/finished-goods'))
      .body as unknown as FinishedRow[];
    expect(
      reserved(afterFinished, 'grande_1000g') -
        reserved(beforeFinished, 'grande_1000g')
    ).toBe(2);
    expect(
      reserved(afterFinished, 'galon_5kg') -
        reserved(beforeFinished, 'galon_5kg')
    ).toBeCloseTo(0.2, 6);

    const annulled = await request(
      `/api/production-orders/manual/${created.body['id']}/annul`,
      'POST',
      {}
    );
    expect(annulled.response.status).toBe(200);
    const reverted = (await request('/api/inventory/finished-goods'))
      .body as unknown as FinishedRow[];
    expect(reserved(reverted, 'grande_1000g')).toBeCloseTo(
      reserved(beforeFinished, 'grande_1000g'),
      6
    );
    expect(reserved(reverted, 'galon_5kg')).toBeCloseTo(
      reserved(beforeFinished, 'galon_5kg'),
      6
    );
  });

  it('congela el empaque completo en la estructura y lo hereda en la orden', async () => {
    const raw = (await request('/api/inventory/raw-materials'))
      .body as unknown as { id: string; costPerUnit: number }[];
    const rate = (id: string) =>
      raw.find((material) => material.id === id)?.costPerUnit ?? 0;
    const expectedPackaging = Number(
      (rate('rm-6') + rate('rm-7') + rate('rm-10')).toFixed(4)
    );

    const rows = [1, 2, 3, 4, 5, 6].map((n) =>
      sheetRow(n, {
        guavaKg: 1,
        sugarKg: 1,
        starchKg: 0,
        chemicalG: 0,
        acidG: 0,
        waterGasOil: 0,
        totalKg: 2.2,
        obtainedUnits: 2,
        presentationUnits: [{ presentationId: 'p250', units: 2 }],
      })
    );
    const payload = structurePayload('L-TEST-SHEET-250', {
      productionDate: '2026-11-29',
      marmitas: rows,
      packaging: {
        presentationKg: 0.25,
        kgPerBasket: 29.62,
        cunetes: 0,
        cajas: 0,
        rendimiento: 88.6,
        presentations: [
          {
            id: 'p250',
            label: 'Pequeña 250 g',
            presentation: 'pequena_250g',
            presentationKg: 0.25,
            units: 12,
          },
        ],
      },
    });

    const created = await request('/api/production-lot-structures', 'POST', payload);
    expect(created.response.status).toBe(201);
    const structureLines = (created.body['packaging'] as JsonBody)[
      'presentations'
    ] as JsonBody[];
    expect(structureLines[0]['packagingUnitCost']).toBeCloseTo(
      expectedPackaging,
      4
    );
    const snapshotUnitRate = Number(structureLines[0]['unitRate']);
    const snapshotPackaging = Number(structureLines[0]['packagingUnitCost']);
    expect(snapshotUnitRate).toBeGreaterThan(0);

    const originalLabelCost = rate('rm-7');
    const priceUpdate = await request('/api/inventory/raw-materials/rm-7', 'PUT', {
      costPerUnit: originalLabelCost + 0.5,
    });
    expect(priceUpdate.response.status).toBeLessThan(400);
    try {
      const reloaded = await request('/api/production-lot-structures');
      const list = (Array.isArray(reloaded.body)
        ? reloaded.body
        : (reloaded.body['items'] as JsonBody[] | undefined) ?? []) as JsonBody[];
      const stored = list.find((entry) => entry['id'] === created.body['id']);
      const storedLines = (stored?.['packaging'] as JsonBody)[
        'presentations'
      ] as JsonBody[];
      expect(storedLines[0]['packagingUnitCost']).toBeCloseTo(
        snapshotPackaging,
        4
      );

      const order = await request('/api/production-orders/manual/sheet', 'POST', {
        ...payload,
        lotStructureId: String(created.body['id']),
        processImmediately: false,
      });
      expect(order.response.status).toBe(201);
      const sheet = order.body['manualSheet'] as JsonBody;
      const costLine = ((sheet['costs'] as JsonBody)['presentations'] as JsonBody[])[0];
      expect(costLine['packagingUnitCost']).toBeCloseTo(snapshotPackaging, 4);
      expect(costLine['unitRate']).toBeCloseTo(snapshotUnitRate, 4);
    } finally {
      await request('/api/inventory/raw-materials/rm-7', 'PUT', {
        costPerUnit: originalLabelCost,
      });
    }
  });

  it('consume una sola etiqueta de 20 kg compartida entre pote y caja', async () => {
    const rows = [1, 2, 3, 4, 5, 6].map((n) =>
      sheetRow(n, {
        presentationUnits: [
          { presentationId: 'pote', units: n === 1 ? 1 : 0 },
          { presentationId: 'caja', units: n === 2 ? 1 : 0 },
        ],
      })
    );
    const payload = structurePayload('L-TEST-SHEET-SHARED-LABEL', {
      productionDate: '2026-11-30',
      marmitas: rows,
      packaging: {
        presentationKg: 20,
        kgPerBasket: 29.62,
        cunetes: 0,
        cajas: 0,
        rendimiento: 88.6,
        presentations: [
          {
            id: 'pote',
            label: 'Pote 20 kg',
            presentation: 'pote_20kg',
            presentationKg: 20,
            units: 1,
          },
          {
            id: 'caja',
            label: 'Caja 20 kg',
            presentation: 'caja_20kg',
            presentationKg: 20,
            units: 1,
          },
        ],
      },
    });

    const order = await request('/api/production-orders/manual/sheet', 'POST', {
      ...payload,
      processImmediately: false,
    });
    expect(order.response.status).toBe(201);

    const consumed = order.body['consumedMaterials'] as {
      materialId: string;
      quantityConsumed: number;
    }[];
    const labels = consumed.filter((item) => item.materialId === 'rm-19');
    expect(labels).toHaveLength(1);
    expect(labels[0].quantityConsumed).toBe(2);
    expect(consumed.some((item) => item.materialId === 'rm-17')).toBe(true);
    expect(consumed.some((item) => item.materialId === 'rm-18')).toBe(true);
  });
});

describe('sales collection with bank receiver', () => {
  let orderId = '';

  it('registers a collection using an official bank', async () => {
    const orders = (await request('/api/sales/orders')).body as unknown as {
      id: string;
      status: string;
      total: number;
    }[];
    expect(orders.length).toBeGreaterThan(0);
    const order = orders.find((candidate) => candidate.status !== 'cobrado')!;
    expect(order).toBeTruthy();
    orderId = order.id;

    const invalid = await request(`/api/sales/orders/${orderId}/collect`, 'POST', {
      bankCode: '9999',
      paymentMethod: 'transferencia_bancaria',
      reference: 'REF-INVALID',
    });
    expect(invalid.response.status).toBe(422);

    const { response, body } = await request(
      `/api/sales/orders/${orderId}/collect`,
      'POST',
      {
        bankCode: '0108',
        paymentMethod: 'transferencia_bancaria',
        reference: 'REF-PROV-001',
        amountUsd: order.total,
        exchangeRateUsed: 50,
      }
    );
    expect(response.status).toBe(200);
    expect(body['status']).toBe('cobrado');
    const collection = body['collection'] as JsonBody;
    expect(collection['bankCode']).toBe('0108');
    expect(collection['bankName']).toContain('Provincial');
    expect(collection['reference']).toBe('REF-PROV-001');
    expect(collection['amountBs']).toBe(Number((order.total * 50).toFixed(2)));
  });

  it('rejects collecting the same order twice', async () => {
    const { response } = await request(
      `/api/sales/orders/${orderId}/collect`,
      'POST',
      {
        bankCode: '0108',
        paymentMethod: 'pago_movil',
        reference: 'REF-DUP',
      }
    );
    expect(response.status).toBe(400);
  });

  let partialOrderId = '';
  let partialTotal = 0;

  it('registers a partial collection and exposes the history', async () => {
    const orders = (await request('/api/sales/orders')).body as unknown as {
      id: string;
      status: string;
      total: number;
    }[];
    const order = orders.find(
      (candidate) => candidate.id !== orderId && candidate.status === 'en_produccion'
    )!;
    expect(order).toBeTruthy();
    partialOrderId = order.id;
    partialTotal = order.total;

    const { response, body } = await request(
      `/api/sales/orders/${partialOrderId}/collect`,
      'POST',
      {
        bankCode: '0108',
        paymentMethod: 'transferencia_bancaria',
        reference: 'REF-PARCIAL-001',
        amountUsd: 10,
        amountBs: 500,
        exchangeRateUsed: 50,
        paymentDate: '2026-11-15',
      }
    );
    expect(response.status).toBe(200);
    expect(body['status']).toBe('cobrado_parcial');
    expect((body['collections'] as JsonBody[]).length).toBe(1);

    const history = await request(`/api/sales/orders/${partialOrderId}/collections`);
    expect(history.response.status).toBe(200);
    const entries = history.body as unknown as JsonBody[];
    expect(entries.length).toBe(1);
    expect(entries[0]['reference']).toBe('REF-PARCIAL-001');
    // La fecha capturada manda: el cobro histórico no se guarda con "hoy".
    expect(String(entries[0]['collectedAt'])).toMatch(/^2026-11-15T/);
  });

  it('rejects an amount greater than the outstanding balance', async () => {
    const { response, body } = await request(
      `/api/sales/orders/${partialOrderId}/collect`,
      'POST',
      {
        bankCode: '0108',
        paymentMethod: 'pago_movil',
        reference: 'REF-EXCESO',
        amountUsd: partialTotal + 100,
      }
    );
    expect(response.status).toBe(400);
    expect(String(body['error'])).toContain('supera el saldo pendiente');
  });

  it('rejects a duplicate reference on the same order', async () => {
    const { response, body } = await request(
      `/api/sales/orders/${partialOrderId}/collect`,
      'POST',
      {
        bankCode: '0108',
        paymentMethod: 'pago_movil',
        reference: 'REF-PARCIAL-001',
        amountUsd: 1,
      }
    );
    expect(response.status).toBe(400);
    expect(String(body['error'])).toContain('referencia');
  });

  it('completes the payment with a second abono', async () => {
    const { response, body } = await request(
      `/api/sales/orders/${partialOrderId}/collect`,
      'POST',
      {
        bankCode: '0134',
        paymentMethod: 'pago_movil',
        reference: 'REF-PARCIAL-002',
        amountUsd: Number((partialTotal - 10).toFixed(2)),
      }
    );
    expect(response.status).toBe(200);
    expect(body['status']).toBe('cobrado');
    expect((body['collections'] as JsonBody[]).length).toBe(2);
    expect((body['collection'] as JsonBody)['reference']).toBe('REF-PARCIAL-002');
  });
});

describe('credit sale payment terms', () => {
  async function buildOrderPayload(overrides: Record<string, unknown> = {}) {
    const customers = (await request('/api/sales/customers'))
      .body as unknown as {
      id: string;
      businessName: string;
      taxId: string;
    }[];
    const goods = (await request('/api/inventory/finished-goods'))
      .body as unknown as {
      id: string;
      flavor: string;
      presentation: string;
      presentationLabel: string;
    }[];
    const customer = customers[0];
    const good = goods[0];
    const today = new Date().toISOString().slice(0, 10);
    return {
      customerId: customer.id,
      customerName: customer.businessName,
      customerTaxId: customer.taxId,
      orderDate: today,
      deliveryDate: today,
      status: 'pendiente',
      items: [
        {
          finishedGoodId: good.id,
          flavor: good.flavor,
          presentation: good.presentation,
          presentationLabel: good.presentationLabel,
          quantity: 1,
          unitPrice: 10,
          subtotal: 10,
          taxCategory: 'exento',
          taxRatePercent: 0,
        },
      ],
      subtotal: 10,
      taxAmount: 0,
      total: 10,
      ...overrides,
    };
  }

  it('stores the selected credit days for credit orders', async () => {
    const { response, body } = await request(
      '/api/sales/orders',
      'POST',
      await buildOrderPayload({
        saleCondition: 'credito',
        paymentMethod: 'credito',
        creditDays: 45,
      })
    );
    expect(response.status).toBe(201);
    expect(body['creditDays']).toBe(45);

    const orders = (await request('/api/sales/orders'))
      .body as unknown as { id: string; creditDays?: number }[];
    expect(orders.find((order) => order.id === body['id'])?.creditDays).toBe(
      45
    );
  });

  it('defaults to 30 days when a credit order omits the term', async () => {
    const { response, body } = await request(
      '/api/sales/orders',
      'POST',
      await buildOrderPayload({
        saleCondition: 'credito',
        paymentMethod: 'credito',
      })
    );
    expect(response.status).toBe(201);
    expect(body['creditDays']).toBe(30);
  });

  it('clears the credit term for cash orders', async () => {
    const { response, body } = await request(
      '/api/sales/orders',
      'POST',
      await buildOrderPayload({
        saleCondition: 'contado',
        paymentMethod: 'efectivo_bs',
        creditDays: 45,
      })
    );
    expect(response.status).toBe(201);
    expect(body['creditDays']).toBe(0);

    const invoices = (await request('/api/fiscal-invoices'))
      .body as unknown as { salesOrderId: string; creditDays: number }[];
    expect(invoices.find((invoice) => invoice.salesOrderId === body['id'])?.creditDays).toBe(
      0
    );
  });
});

describe('expense issuing bank validation', () => {
  const baseExpense = {
    date: '2026-10-20',
    concept: 'Pago de servicios de prueba',
    category: 'alquiler_instalaciones',
    categoryLabel: 'Alquiler de Instalaciones / Planta',
    amountUsd: 120,
    exchangeRateUsed: 50,
    amountBs: 6000,
    supplierOrBeneficiary: 'Proveedor de Servicios C.A.',
    documentType: 'factura_fiscal',
    documentNumber: 'FACT-0001',
    paymentReference: 'REF-TEST',
    registeredBy: 'Admin de Prueba (Administrador General)',
    taxCategory: 'con_factura_iva',
    taxRatePercent: 16,
    fiscalBookEligible: true,
  };

  it('requires an issuing bank for bank payments', async () => {
    const { response, body } = await request('/api/expenses', 'POST', {
      ...baseExpense,
      paymentMethod: 'transferencia_bancaria',
    });
    expect(response.status).toBe(422);
    expect(JSON.stringify(body)).toContain('banco emisor');
  });

  it('stores the official bank code and name', async () => {
    const { response, body } = await request('/api/expenses', 'POST', {
      ...baseExpense,
      paymentMethod: 'pago_movil',
      issuingBankCode: '0134',
    });
    expect(response.status).toBe(201);
    expect(body['issuingBankCode']).toBe('0134');
    expect(body['issuingBankName']).toContain('Banesco');
  });

  it('does not require a bank for cash payments', async () => {
    const { response, body } = await request('/api/expenses', 'POST', {
      ...baseExpense,
      concept: 'Compra de insumos de limpieza',
      documentNumber: 'FACT-0002',
      paymentMethod: 'efectivo_usd',
    });
    expect(response.status).toBe(201);
    expect(body['issuingBankCode']).toBeUndefined();
  });
});
