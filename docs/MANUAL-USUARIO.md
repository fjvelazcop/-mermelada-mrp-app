# Manual de Usuario — Mermelada ERP

**Versión:** 1.4 · **Última actualización:** 22/11/2026
**Aplicación:** PulpaCraft MRP / Mermelada ERP
**Alcance:** personal administrativo, supervisores, operadores de planta, almacén y costos.

> Este manual describe cómo usar el sistema. No sustituye la asesoría contable
> ni tributaria. La facturación disponible es preliminar y requiere validación;
> consulte la sección [Estado fiscal](#estado-fiscal-actual).

---

## 1. ¿Qué es el sistema?

Es un ERP/MRP para una microempresa de mermeladas que integra:

- Inventario de materia prima y producto terminado.
- Producción por lotes con recetas (BOM).
- Costeo dinámico y precios de venta.
- Ventas, notas de entrega y cobros.
- Nómina semanal.
- Gastos y egresos.
- Directorio de proveedores.
- Contabilidad básica: plan de cuentas, asientos de doble entrada y períodos.
- Auditoría de las operaciones y administración de usuarios.

Todos los módulos comparten la misma base de datos, por lo que una venta
descuenta inventario y deja rastro en la auditoría.

---

## 2. Cómo ingresar

### 2.1. Acceso a la interfaz

1. Abra la URL pública vigente del ERP. La URL cambia cuando se reinicia el
   túnel rápido; el administrador la recibe por correo y también puede
   consultarla en `GET /api/system/tunnel`.
2. Si el administrador activó la protección adicional de la interfaz
   (`UI_AUTH_ENABLED=true`), el navegador mostrará una ventana de
   **autenticación básica** antes de cargar la aplicación. En la configuración
   actual esa protección está desactivada, así que verá directamente el login.
3. A continuación aparece la pantalla de **inicio de sesión del ERP**. Use su
   usuario personal y su contraseña. Este login es siempre obligatorio.

### 2.2. Primer ingreso y cambio de contraseña

- Todo usuario nuevo creado **sin contraseña** recibe la clave temporal
  **`inicio123`**.
- Al ingresar por primera vez, cambie la contraseña desde el menú de su cuenta
  → **Cambiar contraseña**.
- Requisitos: mínimo 8 caracteres. Se recomienda combinar mayúsculas,
  minúsculas, números y símbolos.
- Si olvidó su contraseña, solicítela al administrador; él puede asignarle una
  nueva desde **Configuración → Usuarios**.

### 2.3. Cerrar sesión

Use **Cerrar sesión** en el menú de la cuenta, especialmente en equipos
compartidos. La sesión expira a las 8 horas; al vencer, el sistema vuelve
automáticamente a la pantalla de login. Cerrar sesión también regresa al login.

---

## 3. Roles y permisos

| Rol | Uso típico | Acceso general |
|---|---|---|
| **Administrador** | Dirección / sistemas | Todos los módulos, usuarios, roles, configuración y auditoría. |
| **Master** | Superusuario oculto | Todo lo del administrador más el módulo exclusivo de activación y control de pagos. |
| **Supervisor de planta** | Jefe de producción | Producción, inventario, costos, reportes y parte de la administración. |
| **Operador** | Personal de planta | Producción e inventario operativo. |
| **Analista de costos** | Costos y precios | Costeo, recetas, precios y reportes financieros. |
| **Almacenista** | Almacén | Inventario, entradas, salidas y ajustes. |

El rol **Master** es una cuenta raíz oculta: no aparece en la lista de usuarios,
solo un Master puede verlo o asignarlo, no puede restringirse ni eliminarse y es
el único con acceso al módulo **Activación & Control de Pagos**. El resto de los
roles, incluido el administrador, no ve ese módulo.

Los permisos son por módulo y por acción (**ver, crear, editar, eliminar,
exportar**). Si un módulo no aparece en el menú, su rol no tiene permiso de
lectura. Solicite el cambio al administrador.

En el flujo fiscal, el personal con permiso de ventas crea el pedido y la
factura se genera automáticamente si está habilitada. La configuración fiscal,
las anulaciones, las notas de crédito/débito y el cierre de libros corresponden
al administrador. Un contador externo valida criterios tributarios; no debe
usar una cuenta del ERP salvo que el administrador le asigne explícitamente un
rol y permisos.

---

## 4. Módulos del sistema

### 4.1. Tablero principal

Resumen de ventas, producción, inventario crítico, gastos y tasa de cambio.
Úselo al inicio del día para detectar alertas de stock y pedidos pendientes.

### 4.2. Costos y precios

- Calcula el costo unitario a partir de la receta, merma y costos indirectos.
- Permite simular escenarios y definir precios mayoristas/detallistas.
- Los precios pueden expresarse en USD y convertirse a bolívares con la tasa
  BCV registrada.

**Recomendación:** revise el costo cada vez que cambie el precio de un insumo o
la tasa de cambio.

### 4.3. Producción y BOM

1. Cree una **orden de producción** indicando receta, presentación y cantidad
   objetivo.
2. El sistema calcula los materiales requeridos y los descuenta del inventario
   al procesar la orden.
3. Registre el lote y las observaciones del operador.
4. Al finalizar, el producto terminado entra al inventario disponible.

Estados habituales: pendiente → en proceso → completada. Una orden puede
anularse; la anulación queda auditada y no borra el historial.

**Planilla manual de marmitas (formato físico Lote 72).** El Administrador, el
Master y el Supervisor de Planta pueden registrarla desde *Producción → Órdenes
Manuales de Producción*. Solo el Administrador y el Master pueden procesarla,
anularla o eliminarla. El flujo tiene tres pasos consecutivos:

1. **Paso 1 · Crear estructura de lote.** Pulse **Paso 1 · Definir el lote** e
   indique el número de lote, la fecha de producción, el producto/sabor y el
   vencimiento `EXP`. El lote sigue el formato de la etiqueta: `DM` + año de la
   fecha de producción + correlativo de seis dígitos; puede escribir solo `98`
   y el sistema lo convierte en `DM26000098` (para 2026). Al guardar, el sistema
   pasa automáticamente al Paso 2 con ese lote preseleccionado. Capture aquí la
   planilla completa: marmitas (entre 1 y 50), insumos, presentaciones, pesos, kilos,
   unidades y notas. Al crear una estructura nueva, la cantidad de marmitas y el
   **peso por cesta** se toman de la última estructura guardada; si aún no existe
   ninguna, se usan los valores por defecto. Este paso **no descuenta inventario,
   crea movimientos ni genera asientos**; solo deja definida la estructura del lote.
2. **Paso 2 · Cargar planilla desde estructura.** El desplegable *Estructura del
   lote a cargar* muestra todas las estructuras: las activas se pueden elegir y
   las vinculadas aparecen deshabilitadas con el número de orden. Al seleccionar
   una activa, la planilla se precarga con todos sus datos —incluidos lote,
   producto y `EXP`—; no vuelva a capturar marmitas, presentaciones ni insumos.
   La barra **Cantidad de marmitas** queda visible en el encabezado del Paso 2
   para ajustar el número de filas sin desplazarse. Para corregir la estructura,
   edítela en el Paso 1 y vuelva a cargarla.
3. En el Paso 1 se completan las marmitas con **cestas de guayaba**,
   guayaba, azúcar, almidón, químico (g), ácido (g), agua/gasoil, hora finalizada
   y marca de reproceso. La barra **Cantidad de marmitas** permite ajustar el
   número entre 1 y 50: al aumentar se agregan filas vacías al final y al reducir
   se eliminan las últimas, conservando los datos de las filas restantes.
   Justo encima de la tabla puede **discriminar el insumo concreto**
   para almidón, químico y ácido. Por defecto se usan los insumos históricos
   (`rm-20`, `rm-3`, `rm-4`); si elige otro del maestro, el costo y el descuento
   de stock se convierten automáticamente entre `g` y `kg`.
   **Kilos totales** se estima como *insumos (guayaba + azúcar + almidón +
   químico + ácido) × rendimiento*; el agua/gasoil es consumo de proceso y no
   suma masa. Si la marmita no tiene insumos capturados, los kilos se derivan de
   las **unidades envasadas × kg por envase** y el campo se marca **desde
   envases**, para que nunca quede en cero ni desconectado de la matriz.
   **Cant. obtenida** se calcula como *kilos totales ÷ peso por
   envase* cuando no hay una captura de unidades. Ambos valores pueden corregirse
   manualmente y se recalculan cuando cambia una base relevante. La captura manual
   manda: si escribe 77,5 unidades y 385 kg con un envase de 5 kg, el sistema
   conserva ambos valores y marca la diferencia de 2,5 kg en la matriz; no
   reescribe lo que el operario capturó.
   Las **cestas de guayaba** se suman en el pie de la tabla y se contrastan con
   los kilos de guayaba capturados mediante el peso editable **kg/cesta**. Ese
   contraste es informativo: tolerancia visible, equivalente inverso y botón
   **usar en guayaba kg**. El botón reemplaza la guayaba de cada marmita por
   *cestas × kg/cesta* y actualiza la estructura; no cambia unidades, merma,
   consumo de inventario ni la tarifa del producto terminado.
4. Registre cada presentación (peso por envase) y el rendimiento (%). El sistema
   descuenta y costea automáticamente el **empaque completo** de cada
   presentación: envase + tapa separada (cuando aplica) + etiqueta. Por ejemplo,
   la pequeña de 250 g usa frasco, tapa de 58 mm y etiqueta; la de 1000 g usa
   frasco, tapa de 82 mm y etiqueta; el galón, balde, pote y caja incluyen su
   cierre y su etiqueta. La presentación `otra` no descuenta empaque automático.
   La **matriz de unidades por marmita y presentación** permite capturar las
   unidades de cada presentación en cada marmita; una marmita puede tener varias
   presentaciones y una presentación puede producirse en varias marmitas. El
   icono de check al final de cada fila marca la **marmita activa** y resalta su
   fila en la tabla principal. La columna **Unidades** de cada presentación y la
   tabla principal quedan sincronizadas: editar en cualquiera actualiza la otra.
   El desplegable **Marmita activa para capturar unidades** define dónde escribe
   el campo *Unidades* de cada presentación; debajo de cada presentación se ven
   las unidades de M1 a M6. Para aplicar la sugerencia *kilos ÷ peso por envase*
   a todas las marmitas de una sola presentación, use **Usar kg en todas**; es
   una acción explícita que reemplaza capturas anteriores y actualiza la estructura.
   Al cargar una estructura, las marmitas con todas sus unidades en `0` reciben
   una sugerencia desde sus propios kilos: M2 a M6 dejan de quedar vacías y las
   unidades mayores que cero capturadas se conservan. Con varias presentaciones,
   la **presentación activa** es la que recibe los kilos aún no asignados: use
   **Completar M{activa} con kg restantes** para convertir
   `(kilos totales − kilos asignados) ÷ kg de la presentación activa`. Las celdas
   sugeridas se marcan con **sugerido** y las capturadas con **manual**.
5. El sistema calcula en tiempo real los totales por marmita, por presentación y
   el total general (unidades y kilos), el costo de insumos y el costo del
   empaque completo (envase + tapa + etiqueta), el valor de producción con las
   tarifas guardadas en la estructura y avisa si los kilos asignados a una
   marmita no cuadran con sus kilos estimados.
6. **Paso 3 · Guardar y procesar.** Guarde la planilla. Si la registra el
   Administrador o el Master, la orden se procesa en la misma operación y
   descuenta guayaba, azúcar, almidón, químicos, ácidos, agua/gasoil y el empaque
   completo de cada presentación (envase + tapa + etiqueta); las unidades
   producidas quedan en inventario comprometido. Si la registra el Supervisor de
   Planta, queda en borrador para revisión.
7. Use el icono de ojo junto al número de orden o **Ver detalle** para consultar
   por lote las marmitas capturadas, los totales, los costos, la regla de valoración
   aplicada, el producto, el `EXP` y la estructura de origen. En las órdenes automáticas, el mismo icono
   abre el detalle de ejecución con fórmulas, materiales consumidos y costos del
   lote.

Un mismo lote no puede registrarse dos veces mientras la orden no esté anulada,
lo que evita descuentos duplicados. Una estructura ya cargada queda marcada como
*vinculada*; al anular o eliminar la orden vuelve a estar *activa*. Si falta
stock o falla el guardado, no se crea la orden ni se altera el inventario.

La valoración usa los **costos guardados en la estructura del lote**: la tarifa
del producto terminado y el costo del empaque completo (envase + tapa + etiqueta)
se fijan al guardar la estructura y se heredan en el Paso 2, de modo que el panel
y la orden muestran la misma valoración. Si cambian los precios del maestro, la
estructura conserva sus costos hasta que se edite y se vuelva a guardar. Las
estructuras creadas antes de este criterio se recalculan una sola vez al iniciar
la aplicación para incorporar etiquetas y tapas; las órdenes históricas no se
recalculan. Los insumos se costean a su costo promedio vigente.

Las órdenes manuales cargadas por fórmulas BOM siguen disponibles con el botón
**Por fórmulas BOM**.

### 4.4. Inventario y almacén

- **Materia prima:** stock actual, mínimo, unidad, costo y proveedor. En el modal
  **Registrar Nuevo Insumo / Materia Prima**, el campo **Proveedor Habitual** es un
  autocomplete sobre el maestro de proveedores. Al elegirlo se deriva su condición
  de pago: si `paymentTerms` indica días, se muestra **Crédito** con días y fecha
  de pago precargados y ajustables; si no, solo se muestra **Contado**. Estos datos
  quedan guardados en el insumo.
- **Producto terminado:** unidades disponibles y reservadas por pedidos.
- **Movimientos:** entradas, salidas, ajustes y mermas. Cada movimiento guarda
  quién lo realizó. En el modal **Registrar Movimiento de Inventario**, el campo
  **Proveedor de la factura** busca en el maestro de proveedores por razón
  social, código (`PROV-0001`), RIF/Cédula o contacto. Al seleccionarlo se guardan
  el `supplierId` y una copia de la razón social y el RIF/Cédula vigentes, que
  aparecen en el listado, detalle y exportaciones. Si el proveedor no existe,
  puede crearlo desde **+ Registrar nuevo proveedor** sin salir del modal.
- **Entrada con nota y sin factura (ej. azúcar):** en el modal de movimientos
  capture el número en **Factura o nota (N.º / referencia)** —por ejemplo
  `NOTA-0001`, deje **Proveedor de la factura** vacío y seleccione **Contado**.
  El número queda en el movimiento y en la auditoría. No se genera CxP y, al
  alimentarse el Libro de Compras al pagar la CxP, esa entrada no se incorpora
  automáticamente a dicho libro mientras se mantiene el modo borrador/prueba
  (#13). Para compras a crédito sí son obligatorios el proveedor y el número de
  factura.
- **Fijar existencia (ej. químicos ya registrados):** en la tabla de materia
  prima, use el botón **Fijar** del insumo. Indique la nueva existencia, un
  **motivo obligatorio** y una referencia opcional (por ejemplo `CONTEO-1123`).
  La acción actualiza el stock sin crear movimiento, CxP ni asiento; deja en la
  bitácora la existencia anterior, la nueva, el motivo, la referencia y el
  usuario. No modifica `Último reabastecimiento`, porque no es una compra.
- **Condición / CxP:** el historial muestra `Contado` (con banco y referencia de
  pago cuando se capturaron) o `Crédito` (con número de CxP y vencimiento).
  Las entradas antiguas sin dato se muestran como `Contado (legacy)`. El
  buscador también encuentra movimientos por número de CxP, referencia o banco.
- **Alertas:** los insumos por debajo del mínimo se resaltan para reposición.
- **Varios aditivos o químicos:** cada componente se gestiona como un insumo
  independiente (una fila con su propio código, stock, costo y proveedor), aunque
  comparta categoría. Cree uno por cada aditivo/químico desde **Registrar Nuevo
  Insumo / Materia Prima**; si necesita más detalle, añada categorías en
  **Configuración → Catálogo de Categorías de Materia Prima**. El Consolidado
  agrupa por categoría, pero la tabla y el historial siempre muestran cada
  componente por separado.
- **Consolidado y trazabilidad — Reporte Oficial:** toma las cantidades del
  maestro completo de insumos, sin aplicar el buscador ni el filtro de categoría
  de la tabla. Muestra cuántos insumos consolidó y se sincroniza
  automáticamente cada 30 s mientras la pantalla esté abierta; también puede
  pulsar **Actualizar** para forzar la sincronización con la base de datos.
  Solo los insumos en `kg`/`g` aportan al **Total kilos**; las demás unidades
  (unidades, cajas, litros…) aportan a la valoración USD/Bs. Las exportaciones
  de la tabla sí respetan el filtro activo.
- **Catálogo de presentaciones:** en *Configuración → Presentaciones* el
  Administrador puede crear, editar y desactivar presentaciones. El catálogo
  alimenta la planilla de marmitas, el alta de recetas y el alta de productos
  terminados. Las presentaciones base no se pueden eliminar. Los códigos nuevos
  se documentan como `otra` en recetas y productos, conservando la **etiqueta**
  y el **peso en gramos** capturados; no se modifica el enum de libros ni el
  estado borrador/prueba #13. La etiqueta de una presentación `otra` debe ser
  única entre recetas y, por separado, entre productos terminados.
- **Producto terminado nuevo (ej. arequipe):** en *Inventario → Stock*, pulse
  **Nuevo producto terminado**. Se registra en `borrador` con stock inicial 0 y
  la nota `Borrador/prueba #13 – pendiente de validación con el contador.`
  No crea movimiento, CxP ni asiento. El panel **Preparar producto nuevo**
  resume la secuencia: registrar en borrador → validar etiqueta, peso y costo
  con el contador → activar solo cuando proceda. Para dar de baja un producto,
  use **Dar de baja**: es una baja lógica (`status = inactivo`), deja rastro en
  la bitácora y lo oculta de Ventas y de la valoración de la planilla. La
  casilla **Ver inactivos** permite consultarlos desde Inventario; **Activar**
  revierte la baja.
- **Receta BOM nueva:** en *Producción → Recetas*, el Administrador y el Master
  pueden usar **Nueva receta BOM**. Capture código, nombre, sabor, presentación
  del catálogo, unidades por lote, mano de obra, servicios e instrucciones. La
  tabla dinámica toma los insumos del maestro; al elegir uno se precargan su
  nombre, unidad y costo, que puede ajustarse por fila. El guardado usa el
  endpoint `POST /api/recipes` y queda auditado como `receta_bom_creada`.

Buenas prácticas:

- Registre la merma real, no la teórica.
- No ajuste stock para “cuadrar” sin documentar el motivo.
- Verifique la unidad de medida (kg, g, unidad) antes de guardar.

### 4.5. Ventas y despacho

1. Seleccione el cliente y confirme que su razón social y RIF estén correctos.
2. Agregue productos y revise la categoría y alícuota de IVA de cada línea.
   Si el tratamiento es **Exento** o **No sujeto**, la alícuota queda en 0; al
   volver a **Gravado** se restaura la alícuota vigente (16 % actualmente).
3. Indique condición de venta (contado/crédito), forma de pago y la tasa BCV
   vigente. Para ventas a crédito seleccione el **plazo en días** (7, 15, 30,
   45, 60, 90, 120 o 180); el plazo se guarda con el pedido para consultas y
   cobros posteriores. Los importes se expresan en USD y el sistema calcula su
   equivalente en Bs.; no introduzca conversiones manuales en los campos
   calculados.
4. Guarde el pedido. Si la facturación fiscal está habilitada, se emite la
   factura en ese momento; el pedido reserva inventario y registra quién lo
   creó.
5. Genere la **nota de entrega** cuando el pedido salga del almacén.
6. Registre el **cobro** indicando banco, método de pago y referencia.

Importante:

- Una nota de entrega **no es una factura fiscal**.
- La factura toma el nombre y RIF de la ficha vigente del cliente. El sistema
  bloquea la emisión si el RIF no tiene formato válido, la tasa de cambio no es
  positiva, la configuración fiscal está incompleta o los consecutivos ya se
  utilizaron.
- Si necesita anular un pedido, hágalo desde el flujo de anulación; no elimine
  registros manualmente.

### 4.6. Nómina semanal

- Registre empleados y sus datos. El campo **Cargo / Puesto Operativo** busca
  entre los cargos existentes (incluidos los usados en pagos históricos); si el
  puesto no existe, escríbalo y use **Usar «…» como cargo nuevo**. El cargo
  quedará disponible para futuros operarios y para el bono por cargo.
- Use el buscador de **Personal de Planta & Sueldos Base** para filtrar en vivo
  por nombre, cédula o cargo, y el filtro **Todos / Activos / Vacaciones /
  Inactivos**.
- El icono de historial de cada tarjeta muestra todos los pagos de ese
  operario, con semana, fechas, base, bono, deducciones y neto, en USD o Bs.
  El modal permite exportar ese historial a **CSV, Excel o PDF** en la moneda
  seleccionada.
- Para dar de baja a un operario use **Dar de baja** (`person_off`): pasa a
  **Inactivo**, conserva su historial y deja de incluirse en nuevas semanas.
- Para ausencias temporales use **Marcar de vacaciones** (`beach_access`): pasa
  a **Vacaciones**, también queda excluido de nuevas semanas y conserva su
  historial. Vuelve a incluirse con **Reactivar** (`person`).
- **Eliminar** (`delete`) solo aparece cuando el operario **no tiene pagos
  registrados**. Si ya se le pagó algo, el sistema bloquea la eliminación e
  indica que debe darse de baja para conservar la trazabilidad.
- Cargue la semana con días trabajados, bonos y deducciones.
- Cierre la semana para calcular el total a pagar.
- Los pagos quedan en el historial para auditoría.

### 4.7. Gastos y egresos

- Clasifique cada gasto por categoría (alquiler, servicios, transporte,
  honorarios, etc.).
- En **Registrar Nuevo Gasto / Egreso**, el campo **Proveedor o Beneficiario** es
  un autocompletable del maestro de proveedores. Busca por razón social, código,
  RIF/Cédula o contacto; al elegir una opción se llenan automáticamente el RIF y
  la razón social y se vincula el `supplierId`. El RIF queda de solo lectura hasta
  que se use **Limpiar selección**.
- Si el proveedor no existe, use **+ Registrar nuevo proveedor**. El alta rápida
  exige razón social, RIF/Cédula válido (`V-`, `J-`, `G-`, `E-` o `C-`), contacto,
  teléfono, dirección fiscal, tipo y condiciones de pago. Si el RIF ya está
  registrado, el sistema ofrece **Usar proveedor existente** para evitar duplicados.
- Para socios, viáticos o vales de caja use **Beneficiario eventual (sin
  proveedor maestro)**: se conserva el texto libre sin crear una ficha.
- Registre número de factura y datos fiscales cuando aplique. El IVA de gastos
  con factura válida puede registrarse como crédito fiscal.
- Cada gasto guarda el usuario que lo registró y, cuando aplica, el proveedor
  maestro vinculado.

### 4.8. Directorio de proveedores

- Datos de contacto, RIF y condiciones de pago.
- Historial de precios por insumo.
- Un proveedor con precios o compras registradas no debe eliminarse; desactívelo.

### 4.9. Configuración y permisología

Disponible para administradores y Master:

- **Usuarios:** crear, editar, desactivar y asignar roles.
- **Roles:** matriz de permisos por módulo y acción.
- **Datos fiscales:** razón social, RIF, dirección, serie y datos de contacto.
- **IVA / UT / ISLR e historial (#13):** solo admin/master. Histórico con
  vigencias e instrumentos; los rubros ISLR se cargan por concepto, persona,
  alícuota y sustraendo desde el catálogo (**Cargar en histórico**) o con un
  registro nuevo. En **Parámetros de libros** se guardan formatos aprobados,
  firmantes, firma al final de cada cierre, paginación, numeración y soporte de
  ratificación. No calcula impuestos ni activa retenciones, facturación digital
  o hash.
- **Auditoría:** consulta de eventos por módulo y usuario.

### 4.10. Documentación y guía

Referencia interna de arquitectura, módulos y flujos. Úsela para resolver dudas
sobre el funcionamiento del sistema.

### 4.11. Facturas, notas y libros fiscales

1. En **Facturación Fiscal**, consulte las facturas emitidas y abra una para
   revisar o imprimirla. La primera impresión es el original; las siguientes
   quedan identificadas como **DUPLICADO**.
2. La anulación de una factura requiere motivo y permisos de administrador. Los
   números emitidos no se reutilizan.
3. El administrador puede emitir una nota de crédito o débito desde una factura
   vigente. La nota conserva su propio consecutivo y referencia a la factura;
   una nota de crédito no puede exceder el saldo acreditable disponible.
4. En **Libros fiscales mensuales**, seleccione año y mes y consulte los libros
   de Ventas y Compras y sus diferencias de conciliación. **Exportar CSV**
   genera ambos archivos y registra en auditoría el usuario, período, totales y
   huella SHA-256 del reporte exportado.
5. Cierre el período solo después de revisar los datos y guardar los archivos.
   El cierre es definitivo: bloquea nuevas facturas, notas y cambios en los
   gastos de ese mes.

La creación de notas y la consulta, exportación y cierre de libros se reservan
al administrador. Revise las diferencias antes del cierre; los formatos y
criterios deben confirmarse con el contador.

El registro de obligaciones tributarias y sus decisiones es una función
administrativa exclusiva. Si necesita confirmar si aplica una retención, IGTF,
SPE u otra obligación, consulte al administrador; no cambie datos fiscales ni
interprete un estado registrado como habilitación para emitir o cobrar un
impuesto.

**Si una validación bloquea la factura:** no cambie la tasa, RIF, numeración ni
la configuración fiscal para eludirla. Informe al administrador para que revise
los datos maestros y, si corresponde, consulte al contador. No edite ni elimine
una factura emitida; solicite al administrador la corrección documentada.

### 4.12. Activación & control de pagos (solo Master)

Módulo exclusivo del rol **Master** para llevar el libro de activaciones y pagos
de clientes:

1. Abra **Activación & Pagos** en la navegación. Solo aparece con una sesión
   Master.
2. Use **Nueva Activación** para registrar cliente, cédula/RIF, concepto, monto,
   moneda (USD o Bs.), método de pago, referencia, fecha de pago, vigencia y
   estado.
3. Consulte los totales por estado y moneda, y filtre por texto o estado.
4. Edite con el icono de lápiz o elimine con el icono de papelera. Cada cambio
   pide confirmación cuando corresponde y queda reflejado en el libro.
5. El sistema no permite que otros roles vean, creen, editen o eliminen estos
   registros, ni desde la interfaz ni desde la API.

### 4.13. Contabilidad (plan de cuentas, asientos y períodos)

El módulo **Contabilidad** aparece en la navegación principal para los roles con
permiso. Cinco pestañas:

1. **Plan de cuentas:** lista el plan base provisional de 35 cuentas activas
   (activo, pasivo, patrimonio, ingreso, gasto y costo), con código, naturaleza
   y nivel. Ya incluye caja/bancos, CxC, CxP, materia prima, producto terminado
   e IVA; no incluye una cuenta dedicada a **retenciones recibidas** ni una
   cuenta específica para IVA 8%. Administradores pueden crear cuentas
   adicionales, pero en esta ronda no se han creado cuentas ni modificado
   asientos. El plan definitivo es **VEN-NIF de 167 cuentas** (respuesta 9) y lo
   usa el Libro de Inventario; las correlaciones de retenciones recibidas quedaron
   ratificadas (`1.1.05.03` IVA, `1.1.05.04` ISLR; respuesta 10) sin adopción
   operativa. El plan base de 35 cuentas sigue en pruebas/borradores.
2. **Asientos / Diario:** consulta los asientos propuestos desde ventas,
   cobros, egresos, pagos de CxP e inventario, y permite crear asientos
   manuales balanceados. Todo asiento nace en preaprobación (`borrador`) y no
   suma a saldos, libros ni estados financieros. Un asiento con débitos
   distintos de créditos no puede guardarse. Admin/Master pueden aprobar
   borradores o anular con motivo; la anulación conserva el historial.
3. **Libros:** genera versiones **BORRADOR / PRUEBA** de Diario, Mayor, Balance
   de comprobación, Balance General, Estado de resultados, Compras, Ventas,
   Retenciones, Caja/Banco y auxiliares CxC/CxP para el año y mes elegidos.
   **Inventario es definitivo**: usa el plan VEN-NIF de 167 cuentas
   (`1.1.04.02` y `1.1.04.04`, antes `1.03.01`/`1.03.02`). Cada libro incluye
   metadatos, saldo de control, hash y firma al final de cada cierre, ya
   confirmada; los libros en borrador llevan la leyenda «PENDIENTE DE
   VALIDACIÓN CONTABLE (#13)» y la paginación `1 al 99` sigue pendiente. Puede
   exportarlos a CSV, Excel o
   PDF. Retenciones se muestra «SIN OPERACIONES»: como ordinario no se practican retenciones; solo control de comprobantes recibidos de SPE, sin cálculo ni
   consecutivos.
4. **Períodos:** los meses se crean automáticamente al registrar el primer
   asiento. Admin/Master pueden cerrar o reabrir un período; un período cerrado
   bloquea nuevos asientos con fecha de ese mes.
5. **Retenciones:** aparece bloqueada para cálculo. Como contribuyente ordinario no se practican retenciones de IVA/ISLR al pagar; solo se contempla el control documental de comprobantes recibidos de clientes SPE. No hay cálculo ni
   consecutivos oficiales hasta que el contador valide las obligaciones en el
   [issue #13](https://github.com/fjvelazcop/-mermelada-mrp-app/issues/13).

En **Asientos / Diario** puede exportar el libro Diario a CSV o Excel. Los
asientos propuestos son idempotentes: un mismo origen (por ejemplo, una
entrada de inventario) genera un solo asiento aunque se sincronice varias veces.
El detalle de columnas y encabezados está en `docs/PLANTILLAS-LIBROS.md`.

---

## 5. Reglas importantes

### 5.1. Los usuarios con actividad no se eliminan

Si un usuario ya registró ventas, movimientos de inventario, producción,
gastos, precios de proveedores o eventos de auditoría, **el sistema impide
eliminarlo**. En su lugar, **desactívelo**:

1. Vaya a **Configuración → Usuarios**.
2. Edite el usuario y cambie su estado a **inactivo**.

Así los documentos históricos siguen apuntando a una persona real y la
auditoría se mantiene íntegra. Solo se pueden eliminar usuarios sin actividad.

### 5.2. Todo queda auditado

Las operaciones relevantes generan un evento con fecha, usuario y detalle:
creación de pedidos, cobros, movimientos de inventario, producción, gastos,
proveedores y cambios de usuarios. No es posible borrar la auditoría desde la
interfaz.

### 5.3. No comparta credenciales

Cada persona debe tener su propio usuario. Las acciones quedan asociadas al
usuario que las ejecuta; compartir cuentas rompe la trazabilidad.

---

## 6. Estado fiscal actual

El sistema emite facturas numeradas, notas de crédito/débito y reportes mensuales
de compras y ventas, con impresión, auditoría, exportación CSV y cierre
bloqueante. La representación y los reportes requieren validación de un
contador público y **no implican autorización del SENIAT**.

La Fase 1 del plan ampliado ya entrega un plan de cuentas base, asientos de
doble entrada (manuales y automáticos), períodos mensuales y exportación del
Diario. Es una base técnica **provisional**: no sustituye la validación del plan
de cuentas, libros formales ni estados financieros. Mayor, Balances e Inventario
ya se pueden generar como **borradores/prueba**, pero el cálculo de Retenciones
IVA/ISLR e IGTF sigue bloqueado hasta definir las obligaciones con un contador en el
[issue #13](https://github.com/fjvelazcop/-mermelada-mrp-app/issues/13).

Si cambia el régimen de **Ordinario** a **Especial / SPE**, el sistema marca
automáticamente «Sujeto Pasivo Especial», «Agente de Retención de IVA» y
«Agente de Retención de ISLR» como condición declarativa. No enciende los cálculos
de retención: `vatWithholdingEnabled` e `islrWithholdingEnabled` permanecen en
`false` hasta la validación contable. El usuario confirmó que hoy somos
contribuyentes **ordinarios** (fabricación de mermelada), condición **adoptada
(25/11/2026)** y documentada en `Configuración → Registro de decisiones
tributarias`; si el contador remite un instrumento, se agrega al historial con
fecha y auditoría. Ya están **validados (23/11/2026)**: IVA 16% general para
mermelada procesada/envasada, UT Bs. 43,00 desde 02/06/2025 e IGTF no aplica
según la condición actual. Siguen **por precisar si aplica**: exentos 0%, 8% y
las alícuotas/sustraendos ISLR, que se cargan por concepto y vigencia en
`IVA / UT / ISLR e historial (#13)`.

La tasa de cambio de cada documento toma por defecto la tasa actual o la de la
fecha de guardado, aparece visible y editable en los formularios y permite ajuste
manual; si no se modifica, se conserva ese valor con fallback a la tasa actual.

En **Configuración → Datos Fiscales** puede guardar, sin activar emisión real,
los datos de facturación digital: proveedor autorizado, RIF del proveedor, URL
del servicio, ambiente, certificado (solo etiqueta/serial), fecha prevista y
notas. La casilla «Configuración de facturación digital preparada / borrador» no
envía nada al SENIAT; solo exige que los datos estén completos. Tampoco se guardan
secretos ni claves privadas en la base de datos.
La adaptación a SNAT/2026/00093 debe planificarse antes del 19/04/2027.
**No use las notas de entrega como documento fiscal**.

---

## 7. Problemas frecuentes

| Síntoma | Causa probable | Qué hacer |
|---|---|---|
| El navegador pide usuario y contraseña antes del login | Basic Auth de la interfaz activada (`UI_AUTH_ENABLED=true`) | Use las credenciales de UI y luego ingrese con su usuario personal. Si no debe pedirlas, el administrador puede desactivar esa barrera. |
| No aparece el login y los módulos quedan bloqueados | El navegador no pudo verificar `/api/health` o el servidor no está disponible | Use **Reintentar conexión** en el login. Si continúa, solicite al administrador revisar el servicio y `/api/health`; el acceso se mantiene protegido mientras no se pueda verificar. |
| “Usuario o contraseña inválidos” | Credenciales incorrectas o usuario inactivo | Verifique mayúsculas; pida al administrador restablecer la clave. |
| “Demasiados intentos de inicio de sesión” | Límite de seguridad (429) | Espere unos minutos y reintente; no siga probando claves. |
| Un módulo no aparece | Su rol no tiene permiso de lectura | Solicite permisos al administrador. |
| No puede eliminar un usuario | Tiene actividad registrada | Desactívelo en lugar de eliminarlo. |
| No puede eliminar un proveedor | Tiene precios/compras asociadas | Desactívelo. |
| El stock no cuadra | Movimientos sin registrar o merma no documentada | Revise el historial de movimientos y registre el ajuste con motivo. |
| La página no carga | Túnel caído o URL antigua | Solicite la URL vigente al administrador. |

---

## 8. Glosario

- **BOM / receta:** lista de materiales y cantidades para producir un lote.
- **Merma:** pérdida de material durante el proceso.
- **Lote:** cantidad producida en una corrida, identificada con un número.
- **Nota de entrega:** documento de despacho; no es factura fiscal.
- **RIF:** Registro de Información Fiscal del cliente o proveedor.
- **Tasa BCV:** tipo de cambio oficial usado para expresar montos en Bs.
- **Crédito fiscal:** IVA soportado en compras que puede compensarse.
- **RBAC:** permisos asignados por rol.

---

## 9. Soporte

Para altas, bajas, cambios de rol, restablecimiento de contraseñas, backups o
incidencias técnicas, contacte al administrador del sistema. Conserve el
mensaje de error completo y la hora aproximada: facilita la revisión de la
auditoría.
