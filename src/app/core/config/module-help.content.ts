import {AppModuleId} from '../models/erp.models';

/** Módulos de primer nivel y submódulos que pueden solicitar ayuda contextual. */
export type ModuleHelpKey =
  | AppModuleId
  | 'fiscal_invoices'
  | 'accounts_receivable'
  | 'accounts_payable'
  | 'fiscal_reference_values';

export interface ModuleHelpSection {
  title: string;
  bullets: string[];
}

export interface ModuleHelpContent {
  title: string;
  summary: string;
  sections: ModuleHelpSection[];
}

/** Nota vigente del cierre; se reutiliza en los módulos con impacto contable. */
const CLOSURE_13_NOTE =
  'El cierre #13 opera con los criterios confirmados y el plan VEN-NIF adoptado; quedan soportes puntuales por cargar en el histórico. No activar SENIAT, v17 fiscal, retenciones ni facturación digital.';

/** Contenido por defecto mientras se documenta un módulo nuevo. */
export const GENERIC_MODULE_HELP: ModuleHelpContent = {
  title: 'Ayuda del módulo',
  summary: 'Guía rápida de las acciones disponibles en esta pantalla.',
  sections: [
    {
      title: 'Qué puedes hacer',
      bullets: [
        'Consultar la información principal y usar los filtros de la barra superior.',
        'Registrar o editar datos según los permisos de tu rol.',
        'Exportar reportes cuando la acción de exportación esté habilitada.',
      ],
    },
    {
      title: 'Puntos de atención',
      bullets: [
        'Las acciones sensibles requieren permisos de administrador o master.',
        'Ante dudas sobre valores fiscales o contables, valida con el contador.',
      ],
    },
  ],
};

export const MODULE_HELP: Record<ModuleHelpKey, ModuleHelpContent> = {
  dashboard: {
    title: 'Tablero principal',
    summary: 'Vista rápida del estado de la fábrica y de los indicadores que requieren atención.',
    sections: [
      {
        title: 'Qué puedes hacer',
        bullets: [
          'Revisar métricas de inventario, producción, ventas y cobros.',
          'Ver alertas de stock mínimo y lotes en curso.',
          'Consultar la cotización de USD y USDT vigente.',
        ],
      },
      {
        title: 'Según tu rol',
        bullets: [
          'El perfil operativo muestra solo órdenes en curso y tareas pendientes.',
          'Los roles con permiso de precios ven importes y cotizaciones.',
        ],
      },
      {
        title: 'Puntos de atención',
        bullets: [CLOSURE_13_NOTE],
      },
    ],
  },
  inventory: {
    title: 'Inventario y materia prima',
    summary: 'Control de insumos, movimientos, existencias y trazabilidad de producto terminado.',
    sections: [
      {
        title: 'Qué puedes hacer',
        bullets: [
          'Buscar insumos por código, nombre o proveedor y filtrar por categoría o alertas.',
          'Usar los iconos de la columna Acción: Editar ficha del insumo, Ver movimientos del insumo, Registrar entrada o ajuste y Fijar existencia física (solo bitácora). Pasa el cursor sobre cada icono para ver su tooltip.',
          'Registrar entradas, consumos de cocción y ajustes de merma indicando la fecha del movimiento; la fecha real de registro se guarda aparte para auditoría.',
          'Fijar la existencia con un motivo: queda en la bitácora sin generar movimiento, CxP ni asiento. Los cambios de ficha no alteran el stock.',
          'Distinguir compras de contado y de crédito, con su CxP y vencimiento.',
          'Actualizar los precios mayorista, detal y especial de cada producto terminado desde el icono «Actualizar precios» de su tarjeta; el costo base permanece intacto.',
          'Buscar el proveedor habitual de un insumo en el maestro y guardar su condición de pago y fecha de pago.',
        ],
      },
      {
        title: 'Flujo recomendado',
        bullets: [
          'Filtra por insumo u operación antes de revisar el historial; el rango de fechas usa la fecha del movimiento.',
          'Abre los movimientos de un insumo con el icono de historial y compara entradas, consumo y merma neta.',
          'Consulta el Consolidado y el Reporte Oficial: el buscador es solo visual y no modifica totales ni exportes.',
          'En «Por insumo / agrupación» cada etiqueta o envase muestra su presentación/tamaño y cantidad en unidades; esas unidades no suman kilos pero sí valoración.',
          'Exporta el listado si tu rol tiene permiso de exportación.',
        ],
      },
      {
        title: 'Puntos de atención',
        bullets: [
          'La CxP, los asientos propuestos y los libros usan la fecha de registro; la fecha elegida es la operativa y aparece junto a ella en el historial.',
          'Los movimientos conservan razón social y RIF del proveedor cuando se registran con factura.',
          'Los asientos de inventario quedan en preaprobación y no alimentan Diario ni Mayor hasta su aprobación; los libros se generan en modo operativo y el de Inventario usa VEN-NIF de 167 cuentas (#13).',
          'El Libro de Compras se alimenta al pagar la CxP (gasto fiscalmente elegible), no al registrar la entrada.',
          CLOSURE_13_NOTE,
        ],
      },
    ],
  },
  production: {
    title: 'Producción y recetas (BOM)',
    summary: 'Estructura de lote, planilla heredada, fórmulas maestras y descuento de insumos en cocción.',
    sections: [
      {
        title: 'Qué puedes hacer',
        bullets: [
          'Definir primero la estructura de un lote: lote canónico DM + año + 6 dígitos, fecha, EXP, producto/sabor, insumos, marmitas (1 a 50), kilos, unidades, presentaciones y notas.',
          'Cargar después la producción seleccionando ese mismo lote; la planilla se hereda completa sin reingresarla.',
          'Crear y ejecutar órdenes de producción con rendimiento configurable.',
          'Registrar planillas manuales sin procesar inventario cuando corresponda.',
        ],
      },
      {
        title: 'Flujo recomendado',
        bullets: [
          'Paso 1 · Crear estructura de lote: capture la planilla completa; al guardar se abre automáticamente el Paso 2 con ese lote preseleccionado.',
          'Paso 2 · Cargar planilla: seleccione el lote estructurado; el servidor toma esa estructura como fuente de verdad. La barra «Cantidad de marmitas» queda en el encabezado del Paso 2.',
          'El lote `DM26000098` se obtiene de `DM` + año de la fecha de producción + correlativo de 6 dígitos; puede digitar solo `98`.',
          'Paso 3 · Guardar: según su rol, la orden queda en preaprobación o procesa el descuento autorizado.',
          'El empaque se descuenta y costea completo por presentación: envase + tapa separada (cuando aplica) + etiqueta; la presentación `otra` no descuenta empaque automático.',
          'En el Paso 2 la valoración usa los costos guardados en la estructura (tarifa del producto terminado y empaque completo); si cambian los precios del maestro, la estructura conserva sus costos hasta editarla. Las órdenes históricas no se recalculan.',
          'Consulte el detalle de la orden para ver insumos consumidos y el lote de origen.',
        ],
      },
      {
        title: 'Puntos de atención',
        bullets: [
          'No se puede cargar producción sin una estructura activa previa; las estructuras vinculadas se muestran deshabilitadas y deben anularse para volver a usarse.',
          'EXP y producto/sabor se heredan a la orden; si falta EXP se muestra `pendiente`, nunca una fecha inventada.',
          'Los supervisores de planta tienen permisos reducidos sobre precios.',
          'Al crear una estructura nueva se heredan la cantidad de marmitas y el peso por cesta de la última estructura guardada.',
          'La cantidad capturada manda sobre la sugerencia por kilos; al cambiar presentación o peso se conservan kilos y unidades capturados.',
          'Si una marmita no tiene insumos capturados pero sí unidades envasadas, «Kilos totales» se deriva de `unidades × kg/envase` y se marca «desde envases» con su desglose auditable.',
          'El campo «Unidades» escribe solo en la marmita activa (desplegable o check M1…MN); «Usar kg en todas» aplica la sugerencia a todas las marmitas solo tras pulsarlo.',
          'Al heredar, las marmitas con unidades en 0 se sugieren desde sus kilos; las capturas > 0 se conservan. Con varias presentaciones, «Completar M… con kg restantes» convierte los kg libres en unidades de la presentación activa.',
          'Las cestas de guayaba son informativas: se totalizan y se contrastan con los kg capturados; solo el botón `usar en guayaba kg` aplica `cestas × kg/cesta`, sin tocar unidades ni tarifas.',
          CLOSURE_13_NOTE,
        ],
      },
    ],
  },
  costing: {
    title: 'Estructura de Costos & Precios',
    summary: 'Simulador de costos por lote con materia prima, empaques, nómina y márgenes.',
    sections: [
      {
        title: 'Qué puedes hacer',
        bullets: [
          'Calcular la estructura de costos para una presentación de 20 kg.',
          'Editar materia prima, empaques/envases, nómina de 10 trabajadores y gastos fijos.',
          'Alternar entre USD y Bolívares con la tasa vigente.',
          'Cargar el Presert o la estructura de lote guardada más reciente para partir de una planilla real.',
          'Comparar márgenes de 20%, 25%, 30% y el margen personalizado.',
        ],
      },
      {
        title: 'Flujo recomendado',
        bullets: [
          'Elige la moneda en la barra superior.',
          'Carga un preset o ajusta los insumos y gastos según tu lote real.',
          'Revisa el rendimiento y la nómina antes de leer el precio sugerido.',
          'Pulsa «Guardar cambios» para conservar la estructura en este navegador; «Descartar» vuelve al último guardado.',
          'Exporta el reporte detallado si tu rol tiene permiso de exportación.',
        ],
      },
      {
        title: 'Puntos de atención',
        bullets: [
          'La exportación está disponible solo con el permiso costing.canExport.',
          'Los valores sin permiso de precios pueden mostrarse ocultos para ciertos roles.',
          'Los resultados apoyan la cotización; no generan asientos contables ni obligaciones fiscales.',
          'El guardado es local al navegador: no modifica APIs, precios de producto terminado ni reglas contables/fiscales.',
          '`Cant. x Producción` se captura en kg; en Guayaba puede escribir las cestas y `Presentación` se calcula como `kg ÷ cestas`.',
          CLOSURE_13_NOTE,
        ],
      },
      {
        title: 'Atajos y exportación',
        bullets: [
          'Presert restaura los valores de referencia iniciales.',
          'El botón «Lote N» carga los insumos de la estructura más reciente y muestra el siguiente correlativo guardado.',
          'Puedes exportar a PDF, Excel, CSV, imprimir o enviar por correo según permisos.',
        ],
      },
    ],
  },
  sales: {
    title: 'Ventas, despacho y facturación',
    summary: 'Pedidos Make-to-Order, notas de entrega, cobros y facturas fiscales.',
    sections: [
      {
        title: 'Qué puedes hacer',
        bullets: [
          'Registrar pedidos y controlar saldos por cliente.',
          'Emitir notas de entrega y consultar el estado de la factura fiscal.',
          'Registrar cobros y revisar el historial de abonos de cada pedido.',
        ],
      },
      {
        title: 'Puntos de atención',
        bullets: [
          'Los consecutivos anulados no se reutilizan.',
          'La facturación digital sigue en modo preparación: no hay emisión real ni envío al SENIAT.',
          CLOSURE_13_NOTE,
        ],
      },
    ],
  },
  payroll: {
    title: 'Nómina semanal',
    summary: 'Pagos al personal de planta y control de semanas sin producción.',
    sections: [
      {
        title: 'Qué puedes hacer',
        bullets: [
          'Registrar la nómina semanal y sus pagos en USD o Bolívares.',
          'Buscar operarios por nombre, cédula o cargo y filtrar por estado.',
          'Ver y exportar el historial individual de pagos (CSV, Excel o PDF).',
          'Dar de baja o marcar de vacaciones: ambos se excluyen de nuevas semanas.',
          'Eliminar solo operarios sin pagos registrados.',
          'Usar cargos existentes o crear uno nuevo en el alta de operarios.',
          'Consultar semanas activas y justificar semanas inactivas.',
          'Exportar el detalle para el área contable.',
        ],
      },
      {
        title: 'Puntos de atención',
        bullets: [CLOSURE_13_NOTE],
      },
    ],
  },
  expenses: {
    title: 'Gastos y egresos operativos',
    summary: 'Clasificación de gastos, presupuesto por rubro y cuentas por pagar.',
    sections: [
      {
        title: 'Qué puedes hacer',
        bullets: [
          'Registrar gastos por categoría y controlar el presupuesto mensual.',
          'Vincular gastos y movimientos de inventario al maestro de proveedores.',
          'Consultar facturas por liquidar y su antigüedad en Cuentas por pagar.',
        ],
      },
      {
        title: 'Puntos de atención',
        bullets: [
          'Las retenciones de IVA e ISLR están desactivadas por ser contribuyente ordinario.',
          'Los asientos de gastos quedan en preaprobación y requieren aprobación explícita; los libros se generan en modo operativo y el de Inventario usa VEN-NIF de 167 cuentas (#13).',
          CLOSURE_13_NOTE,
        ],
      },
    ],
  },
  accounting: {
    title: 'Contabilidad',
    summary: 'Plan de cuentas base y VEN-NIF, asientos de doble entrada y períodos; libros operativos.',
    sections: [
      {
        title: 'Qué puedes hacer',
        bullets: [
          'Consultar el plan base de 35 cuentas y crear cuentas adicionales con permiso, incluidas cuentas bancarias con su banco y número de cuenta.',
          'Capturar y editar un saldo de referencia por cuenta como apoyo de conciliación (#13), sin generar asiento.',
          'Gestionar la Apertura (#13): reconversión, fecha de corte, accionistas, saldos generales y por auxiliar en USD/Bs con tasa por línea, con cuadre en tiempo real y asiento propuesto sin autorizar.',
          'Elegir la cuenta de efectivo/banco en cobros, pagos CxP, gastos y compras de inventario para los asientos propuestos.',
          'Revisar y aprobar asientos propuestos, crear asientos manuales y anular con motivo.',
          'Generar libros y reportes operativos: Inventario sobre VEN-NIF de 167 cuentas y los demás con el plan vigente.',
        ],
      },
      {
        title: 'Puntos de atención',
        bullets: [
          'El plan vigente y las cuentas de control están en uso; la adopción formal del plan VEN-NIF se documenta en el histórico (#13).',
          'Todo asiento se crea en preaprobación: no suma a saldos, libros ni estados financieros hasta que un rol admin/master lo aprueba desde esta vista.',
          'El saldo de referencia no es saldo contable: no alimenta libros ni estados financieros; las transacciones sin cuenta elegida siguen usando Caja (1.01.01) o Bancos (1.01.02).',
          'La apertura se guarda como referencia y su asiento no se puede confirmar sin autorización contable expresa; la cadena hash, retenciones y facturación digital permanecen apagadas.',
          'IVA 16 %, UT Bs. 43,00 e IGTF no aplica están validados; el régimen ordinario/no SPE quedó adoptado el 25/11/2026 y su instrumento se carga al histórico.',
          'La tasa de los documentos es visible y editable: por defecto usa la actual o la de la fecha de guardado, con fallback a `currentUsd` si no se modifica.',
          'No hay cuenta dedicada a retenciones recibidas de clientes SPE; tampoco se han creado cuentas nuevas.',
          CLOSURE_13_NOTE,
        ],
      },
    ],
  },
  suppliers: {
    title: 'Directorio de proveedores',
    summary: 'Maestro de proveedores, datos fiscales y catálogo histórico de precios.',
    sections: [
      {
        title: 'Qué puedes hacer',
        bullets: [
          'Registrar proveedores y mantener razón social, RIF y contactos.',
          'Clasificar proveedores por tipo y revisar su historial de precios.',
          'Seleccionar un proveedor desde gastos o movimientos de inventario.',
        ],
      },
      {
        title: 'Puntos de atención',
        bullets: [CLOSURE_13_NOTE],
      },
    ],
  },
  supplier_types: {
    title: 'Tipos de proveedor',
    summary: 'Catálogo que clasifica a los proveedores del maestro.',
    sections: [
      {
        title: 'Qué puedes hacer',
        bullets: [
          'Crear, editar, activar o desactivar tipos de proveedor con permiso.',
          'Asignar un color para identificar cada tipo en las listas.',
        ],
      },
      {
        title: 'Puntos de atención',
        bullets: ['Los cambios del catálogo se reflejan en el maestro de proveedores.'],
      },
    ],
  },
  material_categories: {
    title: 'Categorías de materia prima',
    summary: 'Catálogo usado por inventario y por el alta de insumos.',
    sections: [
      {
        title: 'Qué puedes hacer',
        bullets: [
          'Crear, editar o desactivar categorías de insumos.',
          'Ver los cambios reflejados en los filtros y formularios de Inventario.',
        ],
      },
      {
        title: 'Puntos de atención',
        bullets: [
          'Un insumo solo puede guardarse con una categoría activa; el backend muestra el motivo exacto si el código ya existe.',
        ],
      },
    ],
  },
  settings: {
    title: 'Configuración y permisología',
    summary: 'Usuarios, roles, parámetros fiscales y catálogos del sistema.',
    sections: [
      {
        title: 'Qué puedes hacer',
        bullets: [
          'Gestionar usuarios, matriz de permisos y simulador de accesos.',
          'Consultar datos fiscales y el histórico de IVA/UT/ISLR con permiso de administrador; IVA 16 %, UT Bs. 43,00 e IGTF no aplica están validados (#13).',
          'Administrar correos, tipos de proveedor, categorías, presentaciones y reset operativo.',
        ],
      },
      {
        title: 'Puntos de atención',
        bullets: [
          'Las opciones fiscales y catálogos se muestran solo a admin/master o a roles con permiso.',
          'El histórico es soporte documental: no modifica cálculos; el régimen ordinario/no SPE está adoptado y las decisiones #13 se cargan con instrumento y fecha cuando el contador las remita.',
          CLOSURE_13_NOTE,
        ],
      },
    ],
  },
  architecture: {
    title: 'Análisis técnico y arquitectura',
    summary: 'Documentación del sistema ERP/MRP y de sus decisiones técnicas.',
    sections: [
      {
        title: 'Qué puedes hacer',
        bullets: [
          'Consultar requerimientos, arquitectura, modelos de datos y decisiones de implementación.',
          'Usar esta documentación como referencia para soporte y mantenimiento.',
        ],
      },
      {
        title: 'Puntos de atención',
        bullets: [CLOSURE_13_NOTE],
      },
    ],
  },
  activation: {
    title: 'Activación y control de pagos',
    summary: 'Registro exclusivo del rol Master para activaciones, pagos y vigencias.',
    sections: [
      {
        title: 'Qué puedes hacer',
        bullets: [
          'Registrar activaciones y pagos con sus referencias.',
          'Revisar vigencias y el historial de movimientos de activación.',
        ],
      },
      {
        title: 'Puntos de atención',
        bullets: ['Esta pantalla está restringida al rol Master.', CLOSURE_13_NOTE],
      },
    ],
  },
  fiscal_invoices: {
    title: 'Facturación fiscal',
    summary: 'Facturas generadas al registrar pedidos, con control de consecutivos.',
    sections: [
      {
        title: 'Qué puedes hacer',
        bullets: [
          'Consultar facturas emitidas y su documento de origen.',
          'Revisar notas de crédito o anulaciones y su referencia.',
        ],
      },
      {
        title: 'Puntos de atención',
        bullets: [
          'Los consecutivos anulados no se reutilizan.',
          'No hay transmisión al SENIAT: la facturación digital está en preparación.',
          CLOSURE_13_NOTE,
        ],
      },
    ],
  },
  accounts_receivable: {
    title: 'Cuentas por cobrar',
    summary: 'Saldos pendientes por pedido o factura, vencimientos y antigüedad.',
    sections: [
      {
        title: 'Qué puedes hacer',
        bullets: [
          'Revisar saldos y filtrar por cliente o rango de fechas.',
          'Registrar cobros y abrir el historial de abonos de un pedido.',
        ],
      },
      {
        title: 'Puntos de atención',
        bullets: [CLOSURE_13_NOTE],
      },
    ],
  },
  accounts_payable: {
    title: 'Cuentas por pagar',
    summary: 'Facturas de proveedores por liquidar, vencimientos y antigüedad.',
    sections: [
      {
        title: 'Qué puedes hacer',
        bullets: [
          'Consultar obligaciones pendientes y su antigüedad.',
          'Registrar pagos y conservar la referencia del comprobante.',
        ],
      },
      {
        title: 'Puntos de atención',
        bullets: [
          'USD es la moneda canónica; los valores en Bs. se derivan de la tasa vigente.',
          CLOSURE_13_NOTE,
        ],
      },
    ],
  },
  fiscal_reference_values: {
    title: 'IVA / UT / ISLR e historial (#13)',
    summary: 'Valores con vigencia e instrumento: IVA/UT/IGTF validados, ISLR por concepto y política de tasa por documento.',
    sections: [
      {
        title: 'Qué puedes hacer',
        bullets: [
          'Consultar el IVA 16% desde 2020-01-01 y la UT Bs. 43,00 desde 2025-06-02, ambos validados, e IGTF no aplica según la condición actual.',
          'Cargar alícuotas, sustraendos y vigencias de ISLR por rubro y tipo de persona desde el catálogo de referencia o con un registro nuevo.',
          'Guardar formatos, firmantes, firma al final de cada cierre, paginación, numeración y soporte de ratificación de los libros (#13).',
          'Revisar la política de tasa validada: actual o histórica por fecha de guardado, visible y editable en los formularios, con fallback a currentUsd.',
          'Registrar cambios de vigencia, con cierre automático del registro anterior, y dar de baja valores con motivo sin borrado físico.',
        ],
      },
      {
        title: 'Puntos de atención',
        bullets: [
          'Solo admin/master puede consultar o modificar estos parámetros; cada cambio queda en auditoría.',
          'El régimen ordinario/no SPE está adoptado; si el contador remite un instrumento, se carga al historial. Exento 0%, 8% y alícuotas/sustraendos ISLR siguen esperando soporte.',
          'Paginación 1 al 99, numeración de libro/página y soporte formal de las respuestas 8, 9 y 10 siguen pendientes.',
          'El histórico es soporte documental: no modifica cálculos, asientos ni activa retenciones, facturación digital o cadena hash.',
          CLOSURE_13_NOTE,
        ],
      },
    ],
  },
};

/** Resuelve el contenido de ayuda de un módulo, con fallback genérico. */
export function getModuleHelp(module: ModuleHelpKey): ModuleHelpContent {
  return MODULE_HELP[module] ?? GENERIC_MODULE_HELP;
}
