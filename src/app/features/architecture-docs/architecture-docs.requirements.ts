export interface FunctionalRequirement {
  id: string;
  module: string;
  description: string;
  acceptance: string;
}

export interface FiscalDecisionStatus {
  concept: string;
  state: string;
  rule: string;
  highlight?: boolean;
}

/** RF vigentes y requerimientos incorporados en la versión 2 (issue #13). */
export const FUNCTIONAL_REQUIREMENTS: FunctionalRequirement[] = [
  {
    id: 'RF-01',
    module: 'Inventario Materia Prima',
    description:
      'Registro de materias primas categorizadas: Fruta fresca, Químicos/Aditivos (Pectina cítrica HM, Ácido cítrico, Benzoato de sodio) y Empaques (Frascos 250 g, Frascos 1000 g, Tapas twist-off, Etiquetas).',
    acceptance:
      'Stock actualizado en tiempo real con alertas si cae por debajo del mínimo de seguridad.',
  },
  {
    id: 'RF-02',
    module: 'Inventario Producto Terminado',
    description:
      'Control de existencias de mermelada terminada según presentación: Frasco 250 g, Frasco 300 g, Frasco 1000 g, Galón 5 kg, Caja 6 kg, Cuñete 20 kg y Caja 20 kg. Discriminación entre stock físico, reservado para pedidos y libre despacho.',
    acceptance: 'Trazabilidad por número de lote único asignado al envasar.',
  },
  {
    id: 'RF-03',
    module: 'Recetas & BOM',
    description:
      'Definición de fórmulas maestras (Bill of Materials) indicando cantidades exactas de insumos requeridas por lote (ej. lote de 50 frascos de 250 g o lote de 20 frascos de 1 kg), minutos de cocción y costo de servicios.',
    acceptance:
      'Comprobación automática de viabilidad de insumos antes de autorizar cocción.',
  },
  {
    id: 'RF-04',
    module: 'Descuento Atómico en Cocción',
    description:
      'Al procesar una Orden de Producción, descontar automáticamente las cantidades exactas de materia prima del almacén e ingresar el producto terminado correspondiente.',
    acceptance:
      'Operación transaccional ACID: no descuenta materias primas si falla el registro del lote.',
  },
  {
    id: 'RF-05',
    module: 'Estructura de Costeo Dinámico',
    description:
      'Cálculo de costo unitario por presentación segregando: Materiales directos + Empaques directos + Mano de obra en paila + Costos Indirectos (CIF) + Prorrateo de semanas inactivas.',
    acceptance:
      'Sugerencia de precios con márgenes configurables (30 %, 25 %, 20 % y personalizado) y cálculo en USD/Bs. con la tasa guardada en el documento.',
  },
  {
    id: 'RF-06',
    module: 'Gestión de Semanas Inactivas',
    description:
      'Registro de periodos sin producción (causas: mantenimiento preventivo, veda/escasez de fruta, acumulación de inventario) contabilizando la nómina pagada como costo fijo no absorbido.',
    acceptance:
      'Visualización del impacto directo en el margen bruto anual acumulado.',
  },
  {
    id: 'RF-07',
    module: 'Ventas & Despacho MTO',
    description:
      'Registro de pedidos de clientes comerciales. Si no hay suficiente stock libre en almacén, generar con un clic la Orden de Producción correspondiente ligada al pedido.',
    acceptance: 'Trazabilidad desde el pedido comercial hasta la orden de cocción.',
  },
  {
    id: 'RF-08',
    module: 'Emisión de Notas de Entrega',
    description:
      'Generación e impresión formal de Notas de Entrega con razón social, RIF y dirección fiscal configurados, número consecutivo, desglose de ítems, lotes despachados y espacios de firma de recibido.',
    acceptance:
      'Descuenta el producto terminado del almacén al emitir la nota física. El membrete y la leyenda fiscal se toman de Configuración, sin datos fijos.',
  },
  {
    id: 'RF-09',
    module: 'Preparación Fiscal (sin activación)',
    description:
      'Estructura base para facturación fiscal: número de control, prefijo, alícuota de IVA, talonario/licencia y leyenda de impresión registrados en los campos existentes de Configuración.',
    acceptance:
      'Diseño modular preparado para futura conexión con proveedores fiscales. SENIAT, facturación digital, retenciones, IGTF y consecutivos fiscales permanecen desactivados.',
  },
  {
    id: 'RF-10',
    module: 'Reportes & Dashboard',
    description:
      'Comparativo mensual de ventas, rotación de inventario por presentación (Pequeña 250 g vs Grande 1000 g) y reporte de rentabilidad por lote. Las exportaciones PDF/Excel usan la identidad fiscal configurada.',
    acceptance:
      'Cálculo de margen neto y ratios de rentabilidad en tiempo real. Razón social, RIF, dirección fiscal y leyenda de pie provienen de Configuración.',
  },
  {
    id: 'RF-11',
    module: 'Monitoreo Cambiario Venezuela (USD / USDT)',
    description:
      'Registro diario y visible en dashboard de cotizaciones USD (BCV oficial) y USDT (Binance P2P / mercado). Sincronización continua y búsqueda activa durante las dos ventanas de actualización financiera en Venezuela: 8:00 AM a 10:00 AM y 12:30 PM a 3:00 PM.',
    acceptance:
      'Almacenamiento de histórico diario, cálculo de variaciones porcentuales y calculadora rápida de conversión a Bolívares.',
  },
  {
    id: 'RF-12',
    module: 'Contabilidad · Plan de cuentas',
    description:
      'Alta de cuentas contables genéricas con clasificación `banco`, `caja` u `otra`, datos de banco opcionales (código SUDEBAN, nombre del banco, número de cuenta y moneda `USD`/`Bs`/`AMBAS`), conservando las 35 cuentas base y la correlación con el plan VEN-NIF de 167 cuentas.',
    acceptance:
      'La cuenta queda disponible en los selectores de asientos y se persiste de forma aditiva, sin crear campos fiscales nuevos ni cambiar el régimen activo.',
  },
  {
    id: 'RF-13',
    module: 'Contabilidad · Saldo de referencia',
    description:
      'Captura y edición de un saldo de referencia de apertura en USD por cuenta, con fecha de actualización y nota de conciliación, identificando su origen como información pendiente de cierre contable.',
    acceptance:
      'No genera asiento ni modifica libros o estados financieros; el saldo contable continúa calculándose solo con asientos confirmados. La fecha de corte y los saldos definitivos quedan por definir.',
  },
  {
    id: 'RF-14',
    module: 'Contabilidad · Asientos automáticos',
    description:
      'Los asientos automáticos de inventario (compras de contado), gastos, cobros de ventas y pagos de CxP utilizan la cuenta contable elegida en cada transacción.',
    acceptance:
      'Los registros legacy sin cuenta usan `1.01.01` (Caja) o `1.01.02` (Bancos); una cuenta inexistente, inactiva o que no sea de activo se rechaza con `422 ACCOUNT_NOT_AVAILABLE`. Todos los asientos, automáticos o manuales, nacen en `borrador` (preaprobación) y no suman a saldos, libros ni estados financieros; solo un rol admin/master los aprueba de forma explícita desde Contabilidad.',
  },
  {
    id: 'RF-15',
    module: 'Inventario · CxP',
    description:
      'La condición de pago distingue `contado` (sin deuda) de `crédito` (genera o actualiza la CxP de forma idempotente con proveedor y factura). El origen se distingue entre *Compra Inventario* y *Gasto / CxP Manual*.',
    acceptance:
      'Se devuelve `409 DUPLICATE_PAYABLE` al repetir un documento y `422 MISSING_CREDIT_REFERENCE` si falta proveedor o factura. La relación sobrevive al reinicio mediante `inventoryMovements[].payableId`.',
  },
  {
    id: 'RF-16',
    module: 'Ayuda contextual y auditoría',
    description:
      'Panel de ayuda `help_outline` en todos los módulos, con explicación de la diferencia entre saldo de referencia y saldo contable, y registro de eventos de auditoría.',
    acceptance:
      'El Libro de Inventario usa el plan VEN-NIF de 167 cuentas; los demás libros se rotulan `OPERATIVO`. La cadena hash está activada con backfill histórico; altas, confirmaciones y anulaciones quedan registradas. La firma al final de cada cierre está confirmada; la paginación `1 al 99` sigue pendiente.',
  },
  {
    id: 'RF-17',
    module: 'Contabilidad · Libro de Inventario VEN-NIF',
    description:
      'Valoración de materias primas y producto terminado con cuentas definitivas VEN-NIF (`1.1.04.02` y `1.1.04.04`), conservando la correlación de los códigos `1.03.01`/`1.03.02`.',
    acceptance:
      'El libro se genera como definitivo, con firmantes **Contador y socios**. Firma al final de cada cierre confirmada; paginación `1 al 99` pendiente de definir.',
  },
  {
    id: 'RF-18',
    module: 'Contabilidad · Cadena hash',
    description:
      'Cada asiento almacena `previousHash`, `entryHash` y `hashSequence` calculados con SHA-256 sobre número, fecha, descripción, estado, montos, tasa y líneas.',
    acceptance:
      'El backfill cubre asientos históricos; altas, confirmaciones y anulaciones re-encadenan la cadena. Los endpoints `GET /api/accounting/hash/verify` y `POST /api/accounting/hash/rebuild` permiten verificar y reparar; el evento queda en la bitácora.',
  },
  {
    id: 'RF-19',
    module: 'Inventario · Proveedor habitual del insumo',
    description:
      'Alta de insumo con autocomplete de proveedor, condición de pago derivada de `paymentTerms`, días y fecha de pago ajustables, y persistencia en el maestro.',
    acceptance:
      'Si el proveedor tiene días de crédito se muestra **Crédito** con vencimiento; si no, solo **Contado**. El modal usa `max-w-4xl` y scroll interno sin reducir zoom ni escala.',
  },
  {
    id: 'RF-20',
    module: 'Producción · Estructura de lote y planilla heredada',
    description:
      'El lote se crea primero como entidad independiente con `lotNumber` único en formato `DM` + año de la fecha de producción + correlativo de 6 dígitos, fecha, `EXP`, producto/sabor, insumos, marmitas (1 a 50), presentaciones, kilos, unidades y notas. Al registrar la producción se selecciona esa estructura y la planilla se alimenta desde ella sin reingreso. El empaque se descuenta y costea completo por presentación (envase + tapa separada cuando aplica + etiqueta) y los costos de la estructura (tarifa del producto terminado y empaque) quedan congelados como snapshot autoritativo del servidor.',
    acceptance:
      '`POST /api/production-lot-structures` normaliza `98` a `DM26000098`, valida `EXP` no anterior a la fecha y crea la estructura sin descontar inventario, crear movimientos ni asientos; al guardar, la UI pasa al Paso 2 con esa estructura preseleccionada y la barra de cantidad de marmitas visible en el encabezado. `POST /api/production-orders/manual/sheet` exige `lotStructureId`, rechaza lotes distintos o estructuras ya vinculadas, guarda `sourceLotStructureId`/`sourceLotNumber`, hereda producto y `EXP`, y marca la estructura como `vinculada`. El snapshot de costos (`unitRate`/`packagingUnitCost` por presentación) se calcula en el servidor al crear o editar la estructura, se hereda en el panel y en la orden, y una migración por `costVersion` recalcula las estructuras viejas para incluir etiquetas y tapas; las órdenes históricas no se recalculan. El consumo de empaque se acumula por `materialId` para no duplicar la etiqueta de 20 kg compartida entre pote y caja. Anular o eliminar la orden devuelve la estructura a `activa`.',
  },
];

export const FISCAL_DECISION_STATUS: FiscalDecisionStatus[] = [
  {
    concept: 'Unidad Tributaria',
    state: 'Validado',
    rule: 'Bs. 43,00 desde 02/06/2025 (Providencia SNAT/2025/000048, G.O. 43.140).',
  },
  {
    concept: 'IVA',
    state: 'Validado',
    rule: '16 % desde 2020-01-01 (Decreto 4.079, G.O. 41.788). Exento 0 % / 8 % por precisar; conceptos ISLR preventivos.',
  },
  {
    concept: 'IGTF',
    state: 'Validado',
    rule: 'No aplica según la condición actual (sin pagos en divisa, contribuyente ordinario); `IGTF=false`.',
  },
  {
    concept: 'Régimen ordinario / no SPE',
    state: 'Adoptado (25/11/2026)',
    rule: 'Registrado en `Registro de decisiones tributarias`. El instrumento que remita se agrega al historial sin activar retenciones.',
  },
  {
    concept: 'Política de tasa de cambio',
    state: 'Validada',
    rule: 'Tasa del documento = actual (`currentUsd`) o histórica por fecha de guardado; visible y editable, con fallback a la tasa actual.',
  },
  {
    concept: 'Cierre #13',
    state: 'Parcial · soportes externos pendientes',
    rule: 'Libro de Inventario definitivo sobre VEN-NIF; demás libros `OPERATIVO`. Sin módulos fiscales activos.',
    highlight: true,
  },
];
