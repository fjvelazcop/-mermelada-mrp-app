/**
 * OpenAPI 3.0 description of the ERP REST API.
 *
 * Served at `/api/openapi.json` and rendered with Swagger UI at `/api/docs`.
 * Both routes are public even when authentication is enabled.
 */

import {
  MAX_MANUAL_SHEET_MARMITAS,
  MIN_MANUAL_SHEET_MARMITAS,
} from '../app/core/models/erp.models.js';

type JsonObject = Record<string, unknown>;

const ref = (name: string): JsonObject => ({
  $ref: `#/components/schemas/${name}`,
});

const jsonResponse = (description: string, schema?: JsonObject): JsonObject => ({
  description,
  ...(schema
    ? { content: { 'application/json': { schema } } }
    : {}),
});

const errorResponses: JsonObject = {
  400: jsonResponse('Solicitud inválida', ref('Error')),
  401: jsonResponse('Token requerido o inválido (solo con AUTH_ENABLED=true)', ref('Error')),
  403: jsonResponse('El rol no tiene permisos sobre el módulo', ref('Error')),
  404: jsonResponse('Recurso no encontrado', ref('Error')),
  422: jsonResponse('Payload inválido', ref('ValidationError')),
  500: jsonResponse('Error interno', ref('Error')),
};

const requestBody = (schema: JsonObject, required = true): JsonObject => ({
  required,
  content: { 'application/json': { schema } },
});

const idParameter: JsonObject = {
  name: 'id',
  in: 'path',
  required: true,
  schema: { type: 'string' },
};

const periodKeyParameter: JsonObject = {
  name: 'key',
  in: 'path',
  required: true,
  schema: { type: 'string', example: '2026-11' },
};

const arrayOf = (name: string): JsonObject => ({
  type: 'array',
  items: ref(name),
});

const paths: Record<string, JsonObject> = {
  '/api/health': {
    get: {
      tags: ['Sistema'],
      summary: 'Estado del servicio y de la base de datos',
      security: [],
      responses: {
        200: jsonResponse('Servicio operativo', ref('Health')),
        500: jsonResponse('Base de datos no disponible', ref('Error')),
      },
    },
  },
  '/api/openapi.json': {
    get: {
      tags: ['Sistema'],
      summary: 'Documento OpenAPI en formato JSON',
      security: [],
      responses: { 200: jsonResponse('Documento OpenAPI') },
    },
  },
  '/api/docs': {
    get: {
      tags: ['Sistema'],
      summary: 'Documentación interactiva (Swagger UI)',
      security: [],
      responses: { 200: jsonResponse('Interfaz HTML de Swagger UI') },
    },
  },
  '/api/auth/login': {
    post: {
      tags: ['Autenticación'],
      summary: 'Iniciar sesión y obtener un token Bearer',
      security: [],
      requestBody: requestBody(ref('LoginRequest')),
      responses: {
        200: jsonResponse('Token emitido', ref('LoginResponse')),
        400: jsonResponse('Solicitud inválida', ref('Error')),
        401: jsonResponse('Credenciales incorrectas', ref('Error')),
        422: jsonResponse('Payload inválido', ref('ValidationError')),
      },
    },
  },
  '/api/auth/me': {
    get: {
      tags: ['Autenticación'],
      summary: 'Perfil del usuario autenticado',
      responses: {
        200: jsonResponse('Usuario autenticado', ref('AuthUser')),
        401: jsonResponse('Autenticación requerida', ref('Error')),
      },
    },
  },
  '/api/auth/logout': {
    post: {
      tags: ['Autenticación'],
      summary: 'Cerrar la sesión actual',
      responses: {
        200: jsonResponse('Sesión cerrada', {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            message: { type: 'string' },
            user: { type: 'string', nullable: true },
          },
        }),
        401: errorResponses[401],
      },
    },
  },
  '/api/auth/reset-password': {
    post: {
      tags: ['Autenticación'],
      summary: 'Solicitar recuperación de contraseña',
      description:
        'Responde siempre con el mismo mensaje para evitar enumeración de cuentas. En entornos distintos a producción devuelve `devToken`.',
      security: [],
      requestBody: requestBody(ref('PasswordResetRequest')),
      responses: {
        200: jsonResponse('Solicitud registrada', ref('PasswordResetRequestResponse')),
        422: errorResponses[422],
      },
    },
  },
  '/api/auth/reset-password/confirm': {
    post: {
      tags: ['Autenticación'],
      summary: 'Confirmar recuperación con token de un solo uso',
      security: [],
      requestBody: requestBody(ref('PasswordResetConfirm')),
      responses: {
        200: jsonResponse('Contraseña actualizada', {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            message: { type: 'string' },
            user: ref('AuthUser'),
          },
        }),
        400: jsonResponse('Token inválido o expirado', ref('Error')),
        422: errorResponses[422],
      },
    },
  },
  '/api/auth/change-password': {
    post: {
      tags: ['Autenticación'],
      summary: 'Cambiar la contraseña del usuario autenticado',
      description:
        'Verifica la contraseña actual y actualiza el hash. Los tokens emitidos antes del cambio dejan de ser válidos.',
      requestBody: requestBody(ref('ChangePasswordRequest')),
      responses: {
        200: jsonResponse('Contraseña actualizada', {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            message: { type: 'string' },
            requiresLogin: { type: 'boolean' },
          },
        }),
        400: jsonResponse('La contraseña actual no es correcta', ref('Error')),
        401: errorResponses[401],
        422: errorResponses[422],
      },
    },
  },
  '/api/auth/roles': {
    get: {
      tags: ['Seguridad'],
      summary: 'Listar roles y su matriz de permisos',
      responses: {
        200: jsonResponse('Roles del sistema', arrayOf('Role')),
        401: errorResponses[401],
      },
    },
    post: {
      tags: ['Seguridad'],
      summary: 'Crear un rol personalizado (solo administrador)',
      requestBody: requestBody(ref('RoleCreateRequest')),
      responses: {
        201: jsonResponse('Rol creado', ref('Role')),
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/auth/roles/{id}': {
    put: {
      tags: ['Seguridad'],
      summary: 'Actualizar metadatos de un rol (solo administrador)',
      parameters: [idParameter],
      requestBody: requestBody(ref('RoleUpdateRequest')),
      responses: {
        200: jsonResponse('Rol actualizado', ref('Role')),
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
        422: errorResponses[422],
      },
    },
    delete: {
      tags: ['Seguridad'],
      summary: 'Eliminar un rol personalizado sin usuarios asignados',
      parameters: [idParameter],
      responses: {
        200: jsonResponse('Rol eliminado'),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
      },
    },
  },
  '/api/auth/roles/{id}/permissions': {
    put: {
      tags: ['Seguridad'],
      summary: 'Actualizar los permisos de un rol en un módulo',
      parameters: [idParameter],
      requestBody: requestBody(ref('RolePermissionUpdateRequest')),
      responses: {
        200: jsonResponse('Permisos actualizados', ref('Role')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
        422: errorResponses[422],
      },
    },
  },
  '/api/auth/users': {
    get: {
      tags: ['Seguridad'],
      summary: 'Listar usuarios del sistema (solo administrador)',
      responses: {
        200: jsonResponse('Usuarios', arrayOf('AuthUser')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
    post: {
      tags: ['Seguridad'],
      summary: 'Crear un usuario y asignarle un rol (solo administrador)',
      requestBody: requestBody(ref('UserCreateRequest')),
      responses: {
        201: jsonResponse('Usuario creado', ref('AuthUser')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/auth/users/{id}': {
    put: {
      tags: ['Seguridad'],
      summary: 'Actualizar un usuario (solo administrador)',
      parameters: [idParameter],
      requestBody: requestBody(ref('UserUpdateRequest')),
      responses: {
        200: jsonResponse('Usuario actualizado', ref('AuthUser')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
        422: errorResponses[422],
      },
    },
    delete: {
      tags: ['Seguridad'],
      summary: 'Eliminar un usuario (solo administrador)',
      parameters: [idParameter],
      responses: {
        200: jsonResponse('Usuario eliminado'),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
      },
    },
  },
  '/api/banks': {
    get: {
      tags: ['Localización'],
      summary: 'Catálogo oficial de bancos venezolanos (SUDEBAN)',
      description:
        'Devuelve las instituciones con su código de cuatro dígitos. Filtra con `?q=` por código o nombre.',
      parameters: [
        {
          name: 'q',
          in: 'query',
          required: false,
          schema: { type: 'string' },
          description: 'Código o nombre a buscar (ej. 0108 o Provincial)',
        },
      ],
      responses: {
        200: jsonResponse('Bancos', arrayOf('Bank')),
      },
    },
  },
  '/api/inventory/raw-materials': {
    get: {
      tags: ['Inventario'],
      summary: 'Listar materias primas',
      responses: {
        200: jsonResponse('Listado de materias primas', arrayOf('RawMaterial')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
    post: {
      tags: ['Inventario'],
      summary: 'Registrar materia prima',
      requestBody: requestBody(ref('RawMaterialInput')),
      responses: {
        201: jsonResponse('Materia prima creada', ref('RawMaterial')),
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/inventory/raw-materials/{id}': {
    put: {
      tags: ['Inventario'],
      summary: 'Actualizar materia prima',
      parameters: [idParameter],
      requestBody: requestBody(ref('RawMaterialUpdate')),
      responses: {
        200: jsonResponse('Materia prima actualizada', ref('RawMaterial')),
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
        422: errorResponses[422],
      },
    },
  },
  '/api/inventory/movements': {
    get: {
      tags: ['Inventario'],
      summary: 'Listar movimientos de inventario',
      responses: {
        200: jsonResponse('Movimientos', arrayOf('InventoryMovement')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
    post: {
      tags: ['Inventario'],
      summary: 'Registrar entrada, salida o merma',
      requestBody: requestBody(ref('InventoryMovementInput')),
      responses: {
        201: jsonResponse('Movimiento registrado y CxP generada cuando aplica', {
          type: 'object',
          required: ['movement', 'payable', 'reused', 'updated'],
          properties: {
            movement: ref('InventoryMovement'),
            payable: {allOf: [ref('Payable')], nullable: true},
            reused: {type: 'boolean', description: 'La línea ya estaba vinculada; no se duplicó.'},
            updated: {type: 'boolean', description: 'Se agregó una línea a una CxP existente.'},
          },
        }),
        401: errorResponses[401],
        403: errorResponses[403],
        409: jsonResponse('CxP duplicada, cerrada o registrada manualmente', ref('Error')),
        422: errorResponses[422],
      },
    },
  },
  '/api/inventory/finished-goods': {
    get: {
      tags: ['Inventario'],
      summary: 'Listar producto terminado',
      responses: {
        200: jsonResponse('Producto terminado', arrayOf('FinishedGood')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
    post: {
      tags: ['Inventario'],
      summary: 'Registrar producto terminado (borrador, stock cero)',
      requestBody: requestBody(ref('FinishedGoodInput')),
      responses: {
        201: jsonResponse('Producto registrado', ref('FinishedGood')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/inventory/finished-goods/{id}': {
    put: {
      tags: ['Inventario'],
      summary: 'Actualizar producto terminado',
      parameters: [idParameter],
      requestBody: requestBody(ref('FinishedGoodUpdate')),
      responses: {
        200: jsonResponse('Producto actualizado', ref('FinishedGood')),
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
        422: errorResponses[422],
      },
    },
  },
  '/api/audit-logs': {
    get: {
      tags: ['Auditoría'],
      summary: 'Listar registros de auditoría',
      parameters: [
        {
          name: 'module',
          in: 'query',
          required: false,
          schema: {
            type: 'string',
            enum: ['inventario', 'produccion', 'costos', 'ventas', 'gastos', 'all'],
          },
        },
      ],
      responses: {
        200: jsonResponse('Registros de auditoría', arrayOf('AuditLog')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
    post: {
      tags: ['Auditoría'],
      summary: 'Registrar una entrada de auditoría',
      requestBody: requestBody(ref('AuditLogInput')),
      responses: {
        201: jsonResponse('Entrada registrada', ref('AuditLog')),
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/recipes': {
    get: {
      tags: ['Producción'],
      summary: 'Listar recetas / BOM',
      responses: {
        200: jsonResponse('Recetas', arrayOf('Recipe')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
    post: {
      tags: ['Producción'],
      summary: 'Crear receta / BOM',
      requestBody: requestBody(ref('RecipeInput')),
      responses: {
        201: jsonResponse('Receta creada', ref('Recipe')),
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/production-orders': {
    get: {
      tags: ['Producción'],
      summary: 'Listar órdenes de producción',
      responses: {
        200: jsonResponse('Órdenes', arrayOf('ProductionOrder')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
    post: {
      tags: ['Producción'],
      summary: 'Crear orden de producción',
      requestBody: requestBody(ref('ProductionOrderInput')),
      responses: {
        201: jsonResponse('Orden creada', ref('ProductionOrderResult')),
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/production-orders/{id}/process': {
    post: {
      tags: ['Producción'],
      summary: 'Procesar una orden (consumir insumos y liberar lote)',
      parameters: [idParameter],
      responses: {
        200: jsonResponse('Orden procesada', ref('ProductionOrderResult')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
  },
  '/api/production-lot-structures': {
    get: {
      tags: ['Producción'],
      summary: 'Listar estructuras de lote definidas en el Paso 1',
      responses: {
        200: jsonResponse('Estructuras de lote', arrayOf('ProductionLotStructure')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
    post: {
      tags: ['Producción'],
      summary: 'Crear la estructura base de un lote (Paso 1)',
      description:
        'Registra lote, fecha, insumos, presentaciones y las marmitas capturadas (1 a 50). No descuenta inventario, crea movimientos ni asientos. El servidor fija el snapshot de costos de cada presentación (`unitRate` y `packagingUnitCost` con envase + tapa + etiqueta) que luego hereda el Paso 2.',
      requestBody: requestBody(ref('ProductionLotStructureInput')),
      responses: {
        201: jsonResponse('Estructura creada', ref('ProductionLotStructure')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/production-lot-structures/{id}': {
    put: {
      tags: ['Producción'],
      summary: 'Editar una estructura de lote aún no vinculada',
      parameters: [idParameter],
      requestBody: requestBody(ref('ProductionLotStructureInput')),
      responses: {
        200: jsonResponse('Estructura actualizada', ref('ProductionLotStructure')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
        422: errorResponses[422],
      },
    },
  },
  '/api/production-orders/manual': {
    get: {
      tags: ['Producción'],
      summary: 'Listar órdenes manuales de producción',
      responses: {
        200: jsonResponse('Órdenes manuales', arrayOf('ProductionOrder')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
    post: {
      tags: ['Producción'],
      summary: 'Crear una orden manual multi-fórmula (solo Administrador)',
      description:
        'Las unidades producidas quedan en inventario comprometido (`reservedUnits`) al procesar la orden.',
      requestBody: requestBody(ref('ManualProductionOrderInput')),
      responses: {
        201: jsonResponse('Orden manual creada', ref('ProductionOrder')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/production-orders/manual/sheet': {
    post: {
      tags: ['Producción'],
      summary:
        'Registrar planilla manual de marmitas y descontar inventario (solo Administrador)',
      description:
        'Paso 2 y 3: exige `lotStructureId`, hereda la planilla completa de la estructura del Paso 1, valida stock, descuenta y costea el empaque completo por presentación (envase + tapa separada cuando aplica + etiqueta) y usa el snapshot de costos guardado en la estructura (`unitRate`/`packagingUnitCost`); si `processImmediately` es verdadero, procesa la orden en la misma operación. El consumo de empaque se acumula por `materialId` para no duplicar una etiqueta compartida entre pote y caja. Si falla, no se crea la orden ni se descuenta inventario. Un lote ya registrado (no anulado) o una estructura ya vinculada se rechazan para evitar doble descuento.',
      requestBody: requestBody(ref('ManualProductionSheetInput')),
      responses: {
        201: jsonResponse('Planilla registrada', ref('ProductionOrder')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/production-orders/manual/{id}': {
    put: {
      tags: ['Producción'],
      summary: 'Editar una orden manual en borrador (solo Administrador)',
      parameters: [idParameter],
      requestBody: requestBody(ref('ManualProductionOrderUpdate')),
      responses: {
        200: jsonResponse('Orden actualizada', ref('ProductionOrder')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
        422: errorResponses[422],
      },
    },
    delete: {
      tags: ['Producción'],
      summary: 'Eliminar una orden manual en borrador o anulada (solo Administrador)',
      parameters: [idParameter],
      responses: {
        200: jsonResponse('Orden eliminada'),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
      },
    },
  },
  '/api/production-orders/manual/{id}/process': {
    post: {
      tags: ['Producción'],
      summary: 'Procesar una orden manual (solo Administrador)',
      description:
        'Consume las materias primas y suma las unidades producidas a `stockUnits` y `reservedUnits`. Falla si no hay insumos suficientes.',
      parameters: [idParameter],
      responses: {
        200: jsonResponse('Orden procesada', ref('ProductionOrderResult')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
      },
    },
  },
  '/api/production-orders/manual/{id}/annul': {
    post: {
      tags: ['Producción'],
      summary: 'Anular una orden manual procesada (solo Administrador)',
      description:
        'Revierte el consumo de materias primas y las unidades comprometidas.',
      parameters: [idParameter],
      responses: {
        200: jsonResponse('Orden anulada', ref('ProductionOrderResult')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
      },
    },
  },
  '/api/supplier-types': {
    get: {
      tags: ['Proveedores', 'Configuración'],
      summary: 'Listar el catálogo de tipos de proveedor',
      responses: {
        200: jsonResponse('Tipos de proveedor', arrayOf('CatalogValue')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
    post: {
      tags: ['Proveedores', 'Configuración'],
      summary: 'Crear un tipo de proveedor',
      requestBody: requestBody(ref('CatalogValueInput')),
      responses: {
        201: jsonResponse('Tipo creado', ref('CatalogValue')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/supplier-types/{id}': {
    put: {
      tags: ['Proveedores', 'Configuración'],
      summary: 'Actualizar un tipo de proveedor',
      parameters: [idParameter],
      requestBody: requestBody(ref('CatalogValueInput'), false),
      responses: {
        200: jsonResponse('Tipo actualizado', ref('CatalogValue')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
      },
    },
    delete: {
      tags: ['Proveedores', 'Configuración'],
      summary: 'Eliminar un tipo de proveedor (bloqueado si está en uso)',
      parameters: [idParameter],
      responses: {
        200: jsonResponse('Tipo eliminado'),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
      },
    },
  },
  '/api/presentation-types': {
    get: {
      tags: ['Inventario', 'Configuración'],
      summary: 'Listar el catálogo editable de presentaciones',
      responses: {
        200: jsonResponse('Presentaciones', arrayOf('PresentationType')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
    post: {
      tags: ['Inventario', 'Configuración'],
      summary: 'Crear una presentación (código nuevo se documenta como otra)',
      requestBody: requestBody(ref('PresentationTypeInput')),
      responses: {
        201: jsonResponse('Presentación creada', ref('PresentationType')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/presentation-types/{id}': {
    put: {
      tags: ['Inventario', 'Configuración'],
      summary: 'Actualizar una presentación del catálogo',
      parameters: [idParameter],
      requestBody: requestBody(ref('PresentationTypeInput'), false),
      responses: {
        200: jsonResponse('Presentación actualizada', ref('PresentationType')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
        422: errorResponses[422],
      },
    },
    delete: {
      tags: ['Inventario', 'Configuración'],
      summary: 'Eliminar una presentación (bloqueada si está en uso)',
      parameters: [idParameter],
      responses: {
        200: jsonResponse('Presentación eliminada'),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
      },
    },
  },
  '/api/material-categories': {
    get: {
      tags: ['Inventario', 'Configuración'],
      summary: 'Listar el catálogo de categorías de materia prima',
      responses: {
        200: jsonResponse('Categorías', arrayOf('CatalogValue')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
    post: {
      tags: ['Inventario', 'Configuración'],
      summary: 'Crear una categoría de materia prima',
      requestBody: requestBody(ref('CatalogValueInput')),
      responses: {
        201: jsonResponse('Categoría creada', ref('CatalogValue')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/material-categories/{id}': {
    put: {
      tags: ['Inventario', 'Configuración'],
      summary: 'Actualizar una categoría de materia prima',
      parameters: [idParameter],
      requestBody: requestBody(ref('CatalogValueInput'), false),
      responses: {
        200: jsonResponse('Categoría actualizada', ref('CatalogValue')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
      },
    },
    delete: {
      tags: ['Inventario', 'Configuración'],
      summary: 'Eliminar una categoría (bloqueada si está en uso)',
      parameters: [idParameter],
      responses: {
        200: jsonResponse('Categoría eliminada'),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
      },
    },
  },
  '/api/suppliers': {
    get: {
      tags: ['Proveedores'],
      summary: 'Listar el directorio de proveedores',
      responses: {
        200: jsonResponse('Proveedores', arrayOf('Supplier')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
    post: {
      tags: ['Proveedores'],
      summary: 'Registrar un proveedor',
      description:
        'El contacto principal, el teléfono principal y la dirección fiscal son obligatorios.',
      requestBody: requestBody(ref('SupplierInput')),
      responses: {
        201: jsonResponse('Proveedor creado', ref('Supplier')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/suppliers/prices': {
    get: {
      tags: ['Proveedores'],
      summary: 'Listar el catálogo de precios de todos los proveedores',
      responses: {
        200: jsonResponse('Precios', arrayOf('SupplierPrice')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
  },
  '/api/suppliers/{id}': {
    put: {
      tags: ['Proveedores'],
      summary: 'Actualizar la ficha de un proveedor',
      parameters: [idParameter],
      requestBody: requestBody(ref('SupplierUpdate')),
      responses: {
        200: jsonResponse('Proveedor actualizado', ref('Supplier')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
        422: errorResponses[422],
      },
    },
    delete: {
      tags: ['Proveedores'],
      summary: 'Eliminar un proveedor',
      parameters: [idParameter],
      responses: {
        200: jsonResponse('Proveedor eliminado'),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
      },
    },
  },
  '/api/suppliers/{id}/prices': {
    get: {
      tags: ['Proveedores'],
      summary: 'Historial de precios de un proveedor',
      parameters: [idParameter],
      responses: {
        200: jsonResponse('Historial', arrayOf('SupplierPrice')),
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
      },
    },
    post: {
      tags: ['Proveedores'],
      summary: 'Registrar un precio y cerrar el anterior',
      description:
        'Al registrar un precio nuevo se marca el anterior como histórico (`validTo`), manteniendo la trazabilidad.',
      parameters: [idParameter],
      requestBody: requestBody(ref('SupplierPriceInput')),
      responses: {
        201: jsonResponse('Precio registrado', ref('SupplierPrice')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
        422: errorResponses[422],
      },
    },
  },
  '/api/sales/customers': {
    get: {
      tags: ['Ventas'],
      summary: 'Listar clientes',
      responses: {
        200: jsonResponse('Clientes', arrayOf('Customer')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
    post: {
      tags: ['Ventas'],
      summary: 'Registrar cliente',
      requestBody: requestBody(ref('CustomerInput')),
      responses: {
        201: jsonResponse('Cliente creado', ref('Customer')),
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/sales/orders': {
    get: {
      tags: ['Ventas'],
      summary: 'Listar pedidos de venta',
      responses: {
        200: jsonResponse('Pedidos', arrayOf('SalesOrder')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
    post: {
      tags: ['Ventas'],
      summary: 'Crear pedido de venta',
      requestBody: requestBody(ref('SalesOrderInput')),
      responses: {
        201: jsonResponse('Pedido creado', ref('SalesOrder')),
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/sales/orders/{id}/status': {
    put: {
      tags: ['Ventas'],
      summary: 'Actualizar estado de un pedido',
      parameters: [idParameter],
      requestBody: requestBody({
        type: 'object',
        required: ['status'],
        properties: {
          status: {
            type: 'string',
            enum: [
              'pendiente',
              'en_produccion',
              'listo_despacho',
              'despachado',
              'cobrado_parcial',
              'cobrado',
            ],
          },
        },
      }),
      responses: {
        200: jsonResponse('Pedido actualizado', ref('SalesOrder')),
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
        422: errorResponses[422],
      },
    },
  },
  '/api/sales/orders/{id}/collect': {
    post: {
      tags: ['Ventas'],
      summary: 'Registrar un abono bancario de un pedido',
      description:
        'El banco receptor es obligatorio y debe existir en el catálogo SUDEBAN. El monto no puede superar el saldo pendiente y la referencia debe ser única por pedido. El pedido pasa a `cobrado_parcial` mientras quede saldo y a `cobrado` al cancelarse por completo.',
      parameters: [idParameter],
      requestBody: requestBody(ref('SalesCollectionInput')),
      responses: {
        200: jsonResponse('Pedido con el abono registrado', ref('SalesOrder')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
        422: errorResponses[422],
      },
    },
  },
  '/api/sales/orders/{id}/collections': {
    get: {
      tags: ['Ventas'],
      summary: 'Historial de abonos de un pedido',
      description:
        'Devuelve los cobros registrados, ordenados cronológicamente. Incluye el cobro único de pedidos migrados desde la versión anterior.',
      parameters: [idParameter],
      responses: {
        200: jsonResponse('Abonos del pedido', arrayOf('SalesCollection')),
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
      },
    },
  },
  '/api/sales/orders/{id}/create-production-order': {
    post: {
      tags: ['Ventas'],
      summary: 'Generar orden de producción Make-to-Order',
      parameters: [idParameter],
      responses: {
        201: jsonResponse('Orden generada', ref('ProductionOrderResult')),
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
      },
    },
  },
  '/api/sales/orders/{id}/create-delivery-note': {
    post: {
      tags: ['Ventas'],
      summary: 'Emitir nota de entrega',
      parameters: [idParameter],
      requestBody: requestBody(ref('DeliveryNoteInput'), false),
      responses: {
        201: jsonResponse('Nota emitida', ref('DeliveryNote')),
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
        422: errorResponses[422],
      },
    },
  },
  '/api/sales/delivery-notes': {
    get: {
      tags: ['Ventas'],
      summary: 'Listar notas de entrega',
      responses: {
        200: jsonResponse('Notas de entrega', arrayOf('DeliveryNote')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
  },
  '/api/payroll/weeks': {
    get: {
      tags: ['Nómina'],
      summary: 'Listar semanas de nómina',
      responses: {
        200: jsonResponse('Semanas', arrayOf('PayrollWeek')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
    post: {
      tags: ['Nómina'],
      summary: 'Registrar semana de nómina',
      requestBody: requestBody(ref('PayrollWeekInput')),
      responses: {
        201: jsonResponse('Semana registrada', ref('PayrollWeek')),
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/payroll/employees': {
    get: {
      tags: ['Nómina'],
      summary: 'Listar empleados',
      responses: {
        200: jsonResponse('Empleados', arrayOf('Employee')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
    post: {
      tags: ['Nómina'],
      summary: 'Registrar empleado',
      requestBody: requestBody(ref('EmployeeInput')),
      responses: {
        201: jsonResponse('Empleado creado', ref('Employee')),
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/payroll/employees/{id}': {
    patch: {
      tags: ['Nómina'],
      summary: 'Cambiar el estado de un operario (activo, vacaciones o inactivo)',
      description:
        'Vacaciones e inactivo excluyen al operario de nuevas semanas de nómina y conservan su historial de pagos.',
      parameters: [idParameter],
      requestBody: requestBody({
        type: 'object',
        required: ['status'],
        properties: {
          status: {type: 'string', enum: ['activo', 'vacaciones', 'inactivo']},
        },
      }),
      responses: {
        200: jsonResponse('Operario actualizado', ref('Employee')),
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
        422: errorResponses[422],
      },
    },
    delete: {
      tags: ['Nómina'],
      summary: 'Eliminar operario (bloqueado si ya tiene pagos registrados)',
      description:
        'Si el operario tiene pagos con neto mayor que cero, use PATCH para darlo de baja y conservar la trazabilidad.',
      parameters: [idParameter],
      responses: {
        200: jsonResponse('Operario eliminado'),
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
        409: jsonResponse('Operario con pagos: debe inactivarse', ref('Error')),
      },
    },
  },
  '/api/costing/summary': {
    get: {
      tags: ['Costos'],
      summary: 'Estructura de costos y márgenes',
      responses: {
        200: jsonResponse('Estructura de costos'),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
  },
  '/api/costing/simulate': {
    post: {
      tags: ['Costos'],
      summary: 'Simular costo unitario y precios sugeridos',
      requestBody: requestBody(ref('CostingSimulationInput')),
      responses: {
        200: jsonResponse('Resultado de la simulación'),
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/expenses': {
    get: {
      tags: ['Gastos'],
      summary: 'Listar gastos operativos',
      responses: {
        200: jsonResponse('Gastos', arrayOf('Expense')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
    post: {
      tags: ['Gastos'],
      summary: 'Registrar gasto operativo',
      requestBody: requestBody(ref('ExpenseInput')),
      responses: {
        201: jsonResponse('Gasto registrado', ref('Expense')),
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/expenses/{id}/fiscal-eligibility': {
    patch: {
      tags: ['Gastos', 'Fiscal'],
      summary: 'Incluir o excluir un gasto del Libro de Compras (período abierto)',
      parameters: [idParameter],
      requestBody: requestBody({
        type: 'object',
        required: ['fiscalBookEligible'],
        properties: { fiscalBookEligible: { type: 'boolean' } },
      }),
      responses: {
        200: jsonResponse('Gasto actualizado', ref('Expense')),
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
        422: errorResponses[422],
      },
    },
  },
  '/api/expenses/{id}': {
    delete: {
      tags: ['Gastos'],
      summary: 'Eliminar gasto',
      parameters: [idParameter],
      responses: {
        200: jsonResponse('Gasto eliminado'),
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
      },
    },
  },
  '/api/expenses/categories': {
    get: {
      tags: ['Gastos'],
      summary: 'Listar categorías de gasto',
      responses: {
        200: jsonResponse('Categorías', arrayOf('ExpenseCategory')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
    post: {
      tags: ['Gastos'],
      summary: 'Crear categoría de gasto',
      requestBody: requestBody(ref('ExpenseCategoryInput')),
      responses: {
        201: jsonResponse('Categoría creada', ref('ExpenseCategory')),
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/expenses/categories/{id}': {
    put: {
      tags: ['Gastos'],
      summary: 'Actualizar categoría de gasto',
      parameters: [idParameter],
      requestBody: requestBody(ref('ExpenseCategoryUpdate')),
      responses: {
        200: jsonResponse('Categoría actualizada', ref('ExpenseCategory')),
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
        422: errorResponses[422],
      },
    },
    delete: {
      tags: ['Gastos'],
      summary: 'Eliminar categoría de gasto',
      parameters: [idParameter],
      responses: {
        200: jsonResponse('Categoría eliminada'),
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
      },
    },
  },
  '/api/accounting/books': {
    get: {
      tags: ['Contabilidad'],
      summary: 'Generar un libro contable operativo del período',
      description:
        'Libro derivado de asientos y movimientos existentes, en modo operativo. Inventario usa VEN-NIF de 167 cuentas y los demás libros usan el plan vigente. No calcula impuestos, no asigna consecutivos oficiales. Paginación, numeración y fecha de corte se cargan en el histórico (#13). Retenciones se devuelve vacío.',
      parameters: [
        {
          name: 'type',
          in: 'query',
          required: true,
          schema: {
            type: 'string',
            enum: [
              'diario',
              'mayor',
              'balance_comprobacion',
              'balance_general',
              'inventario',
              'estado_resultados',
              'compras',
              'ventas',
              'retenciones',
              'caja_banco',
              'auxiliar_cxc',
              'auxiliar_cxp',
            ],
          },
        },
        { name: 'year', in: 'query', required: true, schema: { type: 'integer', minimum: 2000, maximum: 9999 } },
        { name: 'month', in: 'query', required: true, schema: { type: 'integer', minimum: 1, maximum: 12 } },
      ],
      responses: {
        200: jsonResponse('Libro contable generado', ref('AccountingBookReport')),
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/accounting/accounts': {
    get: {
      tags: ['Contabilidad'],
      summary: 'Listar el plan de cuentas',
      responses: {
        200: jsonResponse('Plan de cuentas', arrayOf('Account')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
    post: {
      tags: ['Contabilidad'],
      summary: 'Crear cuenta contable',
      requestBody: requestBody(ref('AccountInput')),
      responses: {
        201: jsonResponse('Cuenta creada', ref('Account')),
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/accounting/accounts/{id}': {
    patch: {
      tags: ['Contabilidad'],
      summary: 'Actualizar cuenta contable (nombre, descripción o estado)',
      parameters: [idParameter],
      requestBody: requestBody(ref('AccountUpdate')),
      responses: {
        200: jsonResponse('Cuenta actualizada', ref('Account')),
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
        422: errorResponses[422],
      },
    },
  },
  '/api/accounting/entries': {
    get: {
      tags: ['Contabilidad'],
      summary: 'Listar asientos contables (Diario)',
      responses: {
        200: jsonResponse('Asientos', arrayOf('AccountingEntry')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
    post: {
      tags: ['Contabilidad'],
      summary: 'Crear asiento de doble entrada balanceado en borrador (preaprobación)',
      requestBody: requestBody(ref('AccountingEntryInput')),
      responses: {
        201: jsonResponse('Asiento creado', ref('AccountingEntry')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/accounting/entries/{id}/confirm': {
    post: {
      tags: ['Contabilidad'],
      summary: 'Aprobar asiento en borrador (admin/master)',
      parameters: [idParameter],
      responses: {
        200: jsonResponse('Asiento aprobado', ref('AccountingEntry')),
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
      },
    },
  },
  '/api/accounting/entries/{id}/annul': {
    post: {
      tags: ['Contabilidad'],
      summary: 'Anular asiento con motivo (admin/master)',
      parameters: [idParameter],
      requestBody: requestBody({
        type: 'object',
        required: ['reason'],
        properties: {reason: {type: 'string', minLength: 1, maxLength: 500}},
      }),
      responses: {
        200: jsonResponse('Asiento anulado', ref('AccountingEntry')),
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
        422: errorResponses[422],
      },
    },
  },
  '/api/accounting/hash/verify': {
    get: {
      tags: ['Contabilidad'],
      summary: 'Verificar la cadena hash autorizada de asientos',
      responses: {
        200: jsonResponse('Verificación', ref('AccountingHashVerification')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
  },
  '/api/accounting/hash/rebuild': {
    post: {
      tags: ['Contabilidad'],
      summary: 'Recalcular y reparar la cadena hash de asientos (#13)',
      responses: {
        200: jsonResponse('Verificación', ref('AccountingHashVerification')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
  },
  '/api/accounting/periods': {
    get: {
      tags: ['Contabilidad'],
      summary: 'Listar períodos contables mensuales',
      responses: {
        200: jsonResponse('Períodos', arrayOf('AccountingPeriod')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
  },
  '/api/accounting/periods/{key}/close': {
    post: {
      tags: ['Contabilidad'],
      summary: 'Cerrar período contable (admin/master)',
      parameters: [periodKeyParameter],
      responses: {
        200: jsonResponse('Período cerrado', ref('AccountingPeriod')),
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/accounting/periods/{key}/open': {
    post: {
      tags: ['Contabilidad'],
      summary: 'Reabrir período contable (admin/master)',
      parameters: [periodKeyParameter],
      responses: {
        200: jsonResponse('Período abierto', ref('AccountingPeriod')),
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/payables': {
    get: {
      tags: ['Gastos'],
      summary: 'Listar facturas por pagar',
      responses: {
        200: jsonResponse('Facturas por pagar', arrayOf('Payable')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
    post: {
      tags: ['Gastos'],
      summary: 'Registrar factura por pagar',
      requestBody: requestBody(ref('PayableInput')),
      responses: {
        201: jsonResponse('Factura registrada', ref('Payable')),
        401: errorResponses[401],
        403: errorResponses[403],
        409: jsonResponse('Ya existe una CxP para este proveedor y documento', ref('Error')),
        422: errorResponses[422],
      },
    },
  },
  '/api/payables/payments': {
    get: {
      tags: ['Gastos'],
      summary: 'Listar todos los pagos de facturas por pagar',
      responses: {
        200: jsonResponse('Pagos', arrayOf('PayablePayment')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
  },
  '/api/payables/{id}': {
    get: {
      tags: ['Gastos'],
      summary: 'Consultar factura por pagar',
      parameters: [idParameter],
      responses: {
        200: jsonResponse('Factura', ref('Payable')),
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
      },
    },
    patch: {
      tags: ['Gastos'],
      summary: 'Actualizar o anular factura por pagar',
      parameters: [idParameter],
      requestBody: requestBody(ref('PayableUpdate')),
      responses: {
        200: jsonResponse('Factura actualizada', ref('Payable')),
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
        422: errorResponses[422],
      },
    },
  },
  '/api/payables/{id}/payments': {
    get: {
      tags: ['Gastos'],
      summary: 'Historial de pagos de una factura',
      parameters: [idParameter],
      responses: {
        200: jsonResponse('Pagos de la factura', arrayOf('PayablePayment')),
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
      },
    },
    post: {
      tags: ['Gastos'],
      summary: 'Registrar pago (parcial o total) de una factura',
      description:
        'Al saldar la factura se genera un único gasto vinculado por payableId para el Libro de Compras.',
      parameters: [idParameter],
      requestBody: requestBody(ref('PayablePaymentInput')),
      responses: {
        201: jsonResponse('Pago registrado', ref('PayablePaymentResult')),
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
        422: errorResponses[422],
      },
    },
  },
  '/api/fiscal-settings': {
    get: {
      tags: ['Configuración'],
      summary: 'Consultar configuración fiscal',
      responses: {
        200: jsonResponse('Configuración fiscal', ref('FiscalSettings')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
    put: {
      tags: ['Configuración'],
      summary: 'Actualizar configuración fiscal',
      requestBody: requestBody(ref('FiscalSettingsUpdate')),
      responses: {
        200: jsonResponse('Configuración actualizada', ref('FiscalSettings')),
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/fiscal-obligations': {
    get: {
      tags: ['Configuración'],
      summary: 'Consultar obligaciones fiscales registradas e historial (solo administrador)',
      responses: {
        200: jsonResponse('Obligaciones e historial', ref('FiscalObligationsResponse')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
  },
  '/api/fiscal-obligations/{key}': {
    put: {
      tags: ['Configuración'],
      summary: 'Registrar decisión del contador para una obligación (solo administrador)',
      parameters: [
        {
          name: 'key',
          in: 'path',
          required: true,
          schema: {
            type: 'string',
            enum: [
              'tax_regime',
              'special_taxpayer',
              'vat_withholding',
              'islr_withholding',
              'igtf',
              'digital_invoicing',
              'snat_2026_00093',
              'fiscal_documents',
              'fiscal_books',
            ],
          },
        },
      ],
      requestBody: requestBody(ref('FiscalObligationUpdate')),
      responses: {
        200: jsonResponse('Obligación actualizada', ref('FiscalObligation')),
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/fiscal-reference-catalog': {
    get: {
      tags: ['Configuración'],
      summary: 'Consultar catálogo de referencia de IVA/ISLR (solo administrador o master)',
      description: 'Catálogo de solo lectura de la Fase 0 / issue #13. No calcula impuestos, no activa retenciones ni modifica facturas o libros.',
      responses: {
        200: jsonResponse('Catálogo de referencia', ref('FiscalReferenceCatalogResponse')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
  },
  '/api/fiscal-reference-values': {
    get: {
      tags: ['Configuración'],
      summary: 'Consultar histórico de IVA/UT y valores vigentes (solo administrador)',
      description: 'Solo referencia/consulta hasta cerrar la Fase 0 / issue #13. No modifica cálculos activos.',
      parameters: [
        { name: 'kind', in: 'query', schema: { type: 'string', enum: ['iva', 'ut'] } },
        { name: 'date', in: 'query', schema: { type: 'string', format: 'date' } },
        { name: 'includeAnnulled', in: 'query', schema: { type: 'string', enum: ['true', 'false'] } },
      ],
      responses: {
        200: jsonResponse('Histórico y vigentes', ref('FiscalReferenceValuesResponse')),
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
    post: {
      tags: ['Configuración'],
      summary: 'Crear valor histórico de IVA o UT (solo administrador)',
      description: 'Cierra automáticamente la vigencia anterior al día previo y deja auditoría.',
      requestBody: requestBody(ref('FiscalReferenceInput')),
      responses: {
        201: jsonResponse('Valor creado', ref('FiscalReferenceValue')),
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/fiscal-reference-values/active': {
    get: {
      tags: ['Configuración'],
      summary: 'Consultar el valor vigente por tipo y fecha (solo administrador)',
      parameters: [
        { name: 'kind', in: 'query', required: true, schema: { type: 'string', enum: ['iva', 'ut'] } },
        { name: 'date', in: 'query', schema: { type: 'string', format: 'date' } },
      ],
      responses: {
        200: jsonResponse('Valor vigente', ref('FiscalReferenceValue')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
      },
    },
  },
  '/api/fiscal-reference-values/{id}': {
    put: {
      tags: ['Configuración'],
      summary: 'Editar valor histórico de IVA o UT (solo administrador)',
      parameters: [idParameter],
      requestBody: requestBody(ref('FiscalReferenceInput')),
      responses: {
        200: jsonResponse('Valor actualizado', ref('FiscalReferenceValue')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
        422: errorResponses[422],
      },
    },
  },
  '/api/fiscal-reference-values/{id}/annul': {
    post: {
      tags: ['Configuración'],
      summary: 'Anular lógicamente un valor histórico, conservando el registro (solo administrador)',
      parameters: [idParameter],
      requestBody: requestBody(ref('FiscalReferenceAnnulment')),
      responses: {
        200: jsonResponse('Valor anulado', ref('FiscalReferenceValue')),
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
        422: errorResponses[422],
      },
    },
  },
  '/api/accounting-book-settings': {
    get: {
      tags: ['Contabilidad'],
      summary: 'Consultar parámetros pendientes de libros (solo administrador)',
      responses: {
        200: jsonResponse('Parámetros de libros', ref('AccountingBookSettings')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
    put: {
      tags: ['Contabilidad'],
      summary: 'Guardar paginación, firma y política de tasa de libros (solo administrador)',
      requestBody: requestBody(ref('AccountingBookSettingsInput')),
      responses: {
        200: jsonResponse('Parámetros actualizados', ref('AccountingBookSettings')),
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/fiscal-invoices': {
    get: {
      tags: ['Ventas'],
      summary: 'Listar facturas fiscales, opcionalmente filtradas por período',
      parameters: [
        { name: 'year', in: 'query', schema: { type: 'integer' } },
        { name: 'month', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 12 } },
      ],
      responses: {
        200: jsonResponse('Facturas fiscales', arrayOf('FiscalInvoice')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
  },
  '/api/fiscal-invoices/{id}': {
    get: {
      tags: ['Ventas'],
      summary: 'Consultar una factura fiscal',
      parameters: [idParameter],
      responses: {
        200: jsonResponse('Factura fiscal', ref('FiscalInvoice')),
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
      },
    },
  },
  '/api/fiscal-invoices/{id}/print': {
    post: {
      tags: ['Ventas'],
      summary: 'Registrar la impresión de una factura fiscal',
      description:
        'La primera impresión se registra como original; las siguientes deben identificarse como DUPLICADO. Requiere permiso de exportación de ventas.',
      parameters: [idParameter],
      responses: {
        200: jsonResponse('Impresión registrada', {
          type: 'object',
          required: ['invoice', 'isDuplicate'],
          properties: {
            invoice: { type: 'object' },
            isDuplicate: { type: 'boolean' },
          },
        }),
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
      },
    },
  },
  '/api/fiscal-invoices/{id}/annul': {
    post: {
      tags: ['Ventas'],
      summary: 'Anular una factura fiscal (solo administrador)',
      parameters: [idParameter],
      requestBody: requestBody(ref('FiscalInvoiceAnnulment')),
      responses: {
        200: jsonResponse('Factura anulada', ref('FiscalInvoice')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
        422: errorResponses[422],
      },
    },
  },
  '/api/fiscal-adjustment-notes': {
    get: {
      tags: ['Ventas'],
      summary: 'Listar notas de crédito y débito',
      parameters: [
        { name: 'year', in: 'query', schema: { type: 'integer' } },
        { name: 'month', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 12 } },
      ],
      responses: {
        200: jsonResponse('Notas fiscales', arrayOf('FiscalAdjustmentNote')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
    post: {
      tags: ['Ventas'],
      summary: 'Emitir una nota de crédito o débito (solo administrador)',
      requestBody: requestBody(ref('FiscalAdjustmentNoteInput')),
      responses: {
        201: jsonResponse('Nota emitida', ref('FiscalAdjustmentNote')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
        422: errorResponses[422],
      },
    },
  },
  '/api/fiscal-adjustment-notes/{id}/print': {
    post: {
      tags: ['Ventas'],
      summary: 'Registrar la impresión de una nota fiscal',
      parameters: [idParameter],
      responses: {
        200: jsonResponse('Impresión registrada', {
          type: 'object',
          required: ['note', 'isDuplicate'],
          properties: { note: ref('FiscalAdjustmentNote'), isDuplicate: { type: 'boolean' } },
        }),
        401: errorResponses[401],
        403: errorResponses[403],
        404: errorResponses[404],
      },
    },
  },
  '/api/fiscal-books/{year}/{month}': {
    get: {
      tags: ['Reportes'],
      summary: 'Consultar los libros fiscales y su conciliación mensual (solo administrador)',
      parameters: [
        { name: 'year', in: 'path', required: true, schema: { type: 'integer', minimum: 2000, maximum: 9999 } },
        { name: 'month', in: 'path', required: true, schema: { type: 'integer', minimum: 1, maximum: 12 } },
      ],
      responses: {
        200: jsonResponse('Libros fiscales del período', ref('FiscalBooksReport')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
  },
  '/api/fiscal-books/{year}/{month}/close': {
    post: {
      tags: ['Reportes'],
      summary: 'Cerrar el período fiscal y fijar su conciliación (solo administrador)',
      parameters: [
        { name: 'year', in: 'path', required: true, schema: { type: 'integer', minimum: 2000, maximum: 9999 } },
        { name: 'month', in: 'path', required: true, schema: { type: 'integer', minimum: 1, maximum: 12 } },
      ],
      responses: {
        201: jsonResponse('Período cerrado', ref('FiscalPeriodClosure')),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
  },
  '/api/fiscal-books/{year}/{month}/export': {
    post: {
      tags: ['Reportes'],
      summary: 'Registrar y exportar el snapshot de libros fiscales (solo administrador)',
      description:
        'Registra usuario, período, totales y hash SHA-256 del mismo reporte que devuelve para exportación CSV.',
      parameters: [
        { name: 'year', in: 'path', required: true, schema: { type: 'integer', minimum: 2000, maximum: 9999 } },
        { name: 'month', in: 'path', required: true, schema: { type: 'integer', minimum: 1, maximum: 12 } },
      ],
      responses: {
        200: jsonResponse('Snapshot registrado para exportación', {
          type: 'object',
          properties: {
            report: ref('FiscalBooksReport'),
            audit: { type: 'object', additionalProperties: true },
          },
        }),
        400: errorResponses[400],
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
  },
  '/api/exchange-rates': {
    get: {
      tags: ['Configuración'],
      summary: 'Consultar tasas USD/USDT del día',
      responses: {
        200: jsonResponse('Tasas', ref('ExchangeRates')),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
  },
  '/api/exchange-rates/update': {
    post: {
      tags: ['Configuración'],
      summary: 'Registrar una nueva tasa manual',
      requestBody: requestBody(ref('ExchangeRateInput')),
      responses: {
        200: jsonResponse('Tasas actualizadas', ref('ExchangeRates')),
        401: errorResponses[401],
        403: errorResponses[403],
        422: errorResponses[422],
      },
    },
  },
  '/api/exchange-rates/refresh': {
    post: {
      tags: ['Configuración'],
      summary: 'Sincronizar tasas desde la fuente externa',
      responses: {
        200: jsonResponse('Tasas sincronizadas', ref('ExchangeRates')),
        401: errorResponses[401],
        403: errorResponses[403],
        500: errorResponses[500],
      },
    },
  },
  '/api/reports/dashboard': {
    get: {
      tags: ['Reportes'],
      summary: 'Métricas del dashboard',
      responses: {
        200: jsonResponse('Métricas'),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
  },
  '/api/system/reset': {
    post: {
      tags: ['Sistema'],
      summary: 'Reiniciar los datos de demostración (solo admin)',
      responses: {
        200: jsonResponse('Datos reiniciados'),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
  },
  '/api/system/reset-operational': {
    post: {
      tags: ['Sistema'],
      summary: 'Borrar transacciones y dejar existencias en cero (solo admin/master)',
      description:
        'Elimina gastos, órdenes de producción y movimientos de inventario; pone en cero el stock de materias primas y productos terminados. Conserva los maestros.',
      responses: {
        200: jsonResponse('Reset operativo ejecutado'),
        401: errorResponses[401],
        403: errorResponses[403],
      },
    },
  },
};

const string: JsonObject = { type: 'string' };
const number: JsonObject = { type: 'number' };
const integer: JsonObject = { type: 'integer' };
const boolean: JsonObject = { type: 'boolean' };
const dateTime: JsonObject = { type: 'string', format: 'date-time' };
const date: JsonObject = { type: 'string', format: 'date' };

const presentationEnum = [
  'pequena_250g',
  'pequena_300g',
  'grande_1000g',
  'galon_5kg',
  'balde_15kg',
  'pote_20kg',
  'caja_20kg',
  'caja_6kg',
  'otra',
];
const unitEnum = ['kg', 'g', 'l', 'ml', 'unidades', 'cajas', 'paquetes'];

const schemas: Record<string, JsonObject> = {
  Error: {
    type: 'object',
    required: ['error', 'code'],
    properties: {
      error: string,
      code: string,
      details: { type: 'object', additionalProperties: true },
    },
  },
  ValidationError: {
    type: 'object',
    required: ['error', 'code', 'details'],
    properties: {
      error: string,
      code: { type: 'string', example: 'VALIDATION_ERROR' },
      details: {
        type: 'object',
        properties: {
          issues: {
            type: 'array',
            items: {
              type: 'object',
              properties: { path: string, message: string },
            },
          },
        },
      },
    },
  },
  Health: {
    type: 'object',
    properties: {
      status: { type: 'string', example: 'ok' },
      version: { type: 'string', example: '1.2.0' },
      environment: { type: 'string', example: 'production' },
      uptimeSeconds: { type: 'integer', example: 3600 },
      authEnabled: { type: 'boolean', example: true },
      database: {
        type: 'object',
        properties: { path: string, connected: boolean },
      },
      timestamp: dateTime,
    },
  },
  LoginRequest: {
    type: 'object',
    required: ['username', 'password'],
    properties: {
      username: { type: 'string', example: 'admin' },
      password: { type: 'string', example: 'mermelada123' },
    },
  },
  LoginResponse: {
    type: 'object',
    properties: {
      token: string,
      tokenType: { type: 'string', example: 'Bearer' },
      expiresIn: { type: 'integer', example: 28800 },
      user: ref('AuthUser'),
    },
  },
  AuthUser: {
    type: 'object',
    properties: {
      id: string,
      username: string,
      email: string,
      fullName: string,
      nationalId: string,
      roleId: {
        type: 'string',
        description: 'Identificador del rol asignado (puede ser un rol personalizado)',
        example: 'operator',
      },
      roleName: { type: 'string', example: 'Operador de Producción' },
      department: string,
      status: { type: 'string', example: 'activo' },
      createdAt: dateTime,
      avatarBg: { type: 'string', example: 'bg-blue-600' },
    },
  },
  PasswordResetRequest: {
    type: 'object',
    required: ['identifier'],
    properties: {
      identifier: {
        type: 'string',
        description: 'Usuario o correo electrónico de la cuenta',
        example: 'admin',
      },
    },
  },
  PasswordResetRequestResponse: {
    type: 'object',
    properties: {
      success: boolean,
      message: string,
      devToken: {
        type: 'string',
        description:
          'Solo fuera de producción: token de un solo uso para completar la recuperación.',
      },
      expiresInSeconds: integer,
    },
  },
  PasswordResetConfirm: {
    type: 'object',
    required: ['token', 'newPassword'],
    properties: {
      token: { type: 'string', example: 'reset_1a2b3c...' },
      newPassword: { type: 'string', minLength: 8, example: 'nuevaClave2026' },
    },
  },
  ChangePasswordRequest: {
    type: 'object',
    required: ['currentPassword', 'newPassword'],
    properties: {
      currentPassword: { type: 'string', example: 'mermelada123' },
      newPassword: { type: 'string', minLength: 8, example: 'nuevaClave2026' },
    },
  },
  RolePermissionFlags: {
    type: 'object',
    properties: {
      canView: boolean,
      canCreate: boolean,
      canEdit: boolean,
      canDelete: boolean,
      canExport: boolean,
    },
  },
  Role: {
    type: 'object',
    properties: {
      id: string,
      name: string,
      description: string,
      color: { type: 'string', example: 'amber' },
      isSystem: { type: 'boolean', example: false },
      permissions: {
        type: 'object',
        description: 'Matriz de permisos indexada por identificador de módulo',
        additionalProperties: ref('RolePermissionFlags'),
      },
    },
  },
  RoleCreateRequest: {
    type: 'object',
    required: ['name', 'description'],
    properties: {
      name: { type: 'string', example: 'Inspector de Calidad HACCP' },
      description: { type: 'string', example: 'Verifica BPM y trazabilidad de lotes' },
      color: { type: 'string', example: 'amber' },
      permissions: {
        type: 'object',
        additionalProperties: ref('RolePermissionFlags'),
      },
    },
  },
  RoleUpdateRequest: {
    type: 'object',
    properties: {
      name: string,
      description: string,
      color: string,
    },
  },
  RolePermissionUpdateRequest: {
    type: 'object',
    required: ['moduleId', 'permissions'],
    properties: {
      moduleId: {
        type: 'string',
        enum: [
          'dashboard',
          'inventory',
          'production',
          'costing',
          'sales',
          'payroll',
          'expenses',
          'suppliers',
          'supplier_types',
          'material_categories',
          'settings',
          'architecture',
        ],
      },
      permissions: ref('RolePermissionFlags'),
    },
  },
  UserCreateRequest: {
    type: 'object',
    required: ['fullName', 'username', 'email', 'roleId'],
    properties: {
      fullName: { type: 'string', example: 'Carlos Mendoza' },
      username: { type: 'string', example: 'cmendoza' },
      email: { type: 'string', example: 'cmendoza@pulpacraft.com' },
      nationalId: { type: 'string', example: 'V-19.876.543' },
      roleId: { type: 'string', example: 'operator' },
      department: { type: 'string', example: 'Planta de Elaboración' },
      status: { type: 'string', enum: ['activo', 'inactivo'] },
      avatarBg: { type: 'string', example: 'bg-blue-600' },
      password: {
        type: 'string',
        minLength: 8,
        description: 'Contraseña inicial. Si se omite se usa la de siembra.',
      },
    },
  },
  UserUpdateRequest: {
    type: 'object',
    description:
      'Cualquier subconjunto de UserCreateRequest. Un `password` nuevo invalida los tokens anteriores.',
  },
  Bank: {
    type: 'object',
    required: ['code', 'name'],
    properties: {
      code: { type: 'string', example: '0108' },
      name: { type: 'string', example: 'Banco Provincial (BBVA)' },
    },
  },
  RawMaterialInput: {
    type: 'object',
    required: [
      'code',
      'name',
      'category',
      'currentStock',
      'minStock',
      'unit',
      'costPerUnit',
      'lastRestockDate',
    ],
    properties: {
      code: string,
      name: string,
      category: {
        type: 'string',
        description: 'Clave de una categoría activa del catálogo /api/material-categories.',
      },
      currentStock: number,
      minStock: number,
      unit: { type: 'string', enum: unitEnum },
      costPerUnit: number,
      supplier: string,
      lastRestockDate: date,
      notes: string,
    },
  },
  RawMaterialUpdate: {
    type: 'object',
    description: 'Cualquier subconjunto de los campos de RawMaterialInput',
  },
  RawMaterial: {
    allOf: [
      ref('RawMaterialInput'),
      {
        type: 'object',
        required: ['id'],
        properties: { id: string },
      },
    ],
  },
  InventoryMovementInput: {
    type: 'object',
    required: [
      'materialId',
      'materialName',
      'type',
      'quantity',
      'costPerUnit',
      'totalCost',
      'date',
      'performedBy',
    ],
    properties: {
      materialId: string,
      materialName: string,
      type: {
        type: 'string',
        enum: ['entrada', 'salida_produccion', 'ajuste_merma'],
      },
      quantity: number,
      costPerUnit: number,
      totalCost: number,
      exchangeRateUsed: number,
      costPerUnitBs: number,
      totalCostBs: number,
      referenceDoc: string,
      supplierId: string,
      supplierNameSnapshot: string,
      supplierTaxIdSnapshot: string,
      paymentCondition: {
        type: 'string',
        enum: ['contado', 'credito'],
        default: 'contado',
      },
      paymentMethod: {
        type: 'string',
        enum: ['transferencia_bancaria', 'pago_movil', 'efectivo_usd', 'efectivo_bs', 'zelle', 'tarjeta'],
      },
      bankCode: string,
      paymentReference: string,
      creditDays: number,
      dueDate: date,
      date: date,
      performedBy: string,
      notes: string,
    },
  },
  InventoryMovement: {
    allOf: [
      ref('InventoryMovementInput'),
      { type: 'object', required: ['id'], properties: { id: string } },
    ],
  },
  FinishedGoodInput: {
    type: 'object',
    required: [
      'code',
      'flavor',
      'presentation',
      'presentationLabel',
      'weightGrams',
      'baseCost',
      'suggestedWholesalePrice',
      'suggestedRetailPrice',
      'suggestedSpecialPrice',
      'minStock',
    ],
    properties: {
      code: string,
      flavor: string,
      presentation: { type: 'string', enum: presentationEnum },
      presentationLabel: string,
      weightGrams: number,
      baseCost: number,
      suggestedWholesalePrice: number,
      suggestedRetailPrice: number,
      suggestedSpecialPrice: number,
      minStock: number,
      stockUnits: number,
      reservedUnits: number,
      availableUnits: number,
      status: { type: 'string', enum: ['borrador', 'activo', 'inactivo'] },
      notes: string,
    },
  },
  FinishedGood: {
    allOf: [
      ref('FinishedGoodInput'),
      {
        type: 'object',
        required: ['id'],
        properties: {
          id: string,
          createdAt: dateTime,
        },
      },
    ],
  },
  FinishedGoodUpdate: {
    type: 'object',
    description: 'Cualquier subconjunto de los campos de FinishedGood',
  },
  RecipeInput: {
    type: 'object',
    required: [
      'code',
      'name',
      'flavor',
      'presentation',
      'batchSizeUnits',
      'items',
      'directLaborMinutes',
      'estimatedUtilityCost',
    ],
    properties: {
      code: string,
      name: string,
      flavor: string,
      presentation: { type: 'string', enum: presentationEnum },
      presentationLabel: string,
      weightGrams: number,
      batchSizeUnits: integer,
      items: {
        type: 'array',
        items: {
          type: 'object',
          required: ['materialId', 'materialName', 'quantity', 'unit', 'estimatedCost'],
          properties: {
            materialId: string,
            materialName: string,
            quantity: number,
            unit: { type: 'string', enum: unitEnum },
            estimatedCost: number,
          },
        },
      },
      directLaborMinutes: number,
      estimatedUtilityCost: number,
      instructions: string,
    },
  },
  Recipe: {
    allOf: [
      ref('RecipeInput'),
      { type: 'object', required: ['id'], properties: { id: string } },
    ],
  },
  ProductionOrderInput: {
    type: 'object',
    required: ['recipeId', 'batchCount'],
    properties: {
      recipeId: string,
      batchCount: integer,
      salesOrderId: string,
      lotNumber: string,
      operatorNotes: string,
    },
  },
  ManualProductionFormulaInput: {
    type: 'object',
    required: ['recipeId', 'batchCount'],
    properties: {
      recipeId: string,
      batchCount: integer,
    },
  },
  ManualProductionOrderInput: {
    type: 'object',
    required: ['formulas'],
    properties: {
      formulas: {
        type: 'array',
        minItems: 1,
        maxItems: 50,
        items: ref('ManualProductionFormulaInput'),
      },
      lotNumber: string,
      commitmentReference: string,
      operatorNotes: string,
      processImmediately: {
        type: 'boolean',
        description:
          'Procesar la orden al crearla. Si faltan insumos, la creación falla y no se altera el inventario.',
      },
    },
  },
  ManualProductionOrderUpdate: {
    type: 'object',
    description:
      'Cualquier subconjunto de los campos de ManualProductionOrderInput (sin processImmediately).',
  },
  ManualProductionSheetMarmitaInput: {
    type: 'object',
    required: [
      'number',
      'basketsBase',
      'guavaKg',
      'sugarKg',
      'starchKg',
      'chemicalG',
      'acidG',
      'waterGasOil',
      'finishedAt',
      'obtainedUnits',
      'totalKg',
      'reprocess',
    ],
    properties: {
      number: { type: 'integer', minimum: 1, maximum: 6 },
      basketsBase: {
        type: 'number',
        description:
          'Cestas de guayaba capturadas. Dato físico informativo: no sustituye a los kilos ni modifica costos o stock.',
      },
      guavaKg: number,
      sugarKg: number,
      starchKg: number,
      chemicalG: number,
      acidG: number,
      waterGasOil: number,
      finishedAt: { type: 'string', description: 'Hora HH:mm o cadena vacía.' },
      obtainedUnits: {
        type: 'number',
        description:
          'Unidades obtenidas. Si se envía 0 y hay kilos totales, se derivan como totalKg ÷ presentación.',
      },
      totalKg: {
        type: 'number',
        description:
          'Kilos totales. Si se envía 0 y hay insumos, se estiman como insumos × rendimiento.',
      },
      reprocess: boolean,
    },
  },
  ProductionLotStructureInput: {
    type: 'object',
    required: ['lotNumber', 'productionDate', 'marmitas', 'packaging'],
    properties: {
      lotNumber: {
        type: 'string',
        description:
          'Código canónico `DM` + año de la fecha de producción + correlativo de 6 dígitos. Acepta solo el correlativo (por ejemplo `98`) o un código ya formateado.',
      },
      productionDate: date,
      productName: {
        type: 'string',
        description: 'Producto/sabor de la etiqueta, por ejemplo `GUAYABA`.',
      },
      expirationDate: {
        type: 'string',
        description: 'Fecha `EXP` de la etiqueta en formato AAAA-MM-DD.',
      },
      marmitas: {
        type: 'array',
        description:
          'Una fila por marmita, numeradas de forma consecutiva desde 1 hasta N.',
        minItems: MIN_MANUAL_SHEET_MARMITAS,
        maxItems: MAX_MANUAL_SHEET_MARMITAS,
        items: ref('ManualProductionSheetMarmitaInput'),
      },
      packaging: {
        type: 'object',
        required: ['presentationKg', 'cunetes', 'cajas'],
        properties: {
          presentationKg: { type: 'number', exclusiveMinimum: 0 },
          kgPerBasket: {
            type: 'number',
            exclusiveMinimum: 0,
            description:
              'Peso de la cesta de guayaba. Solo genera la sugerencia «cestas × kg/cesta»; no fija kilos capturados, costos ni inventario.',
          },
          cunetes: number,
          cajas: number,
          rendimiento: number,
          presentations: {
            type: 'array',
            description:
              'Líneas de presentación. El servidor fija `unitRate` y `packagingUnitCost` (envase + tapa + etiqueta) como snapshot de la estructura.',
            items: {
              type: 'object',
              required: ['id', 'presentation', 'presentationKg'],
              properties: {
                id: string,
                label: string,
                presentation: { type: 'string', enum: presentationEnum },
                presentationKg: { type: 'number', exclusiveMinimum: 0 },
                units: number,
                unitRate: number,
                packagingUnitCost: number,
              },
            },
          },
        },
      },
      commitmentReference: string,
      operatorNotes: string,
    },
  },
  ProductionLotStructure: {
    type: 'object',
    description:
      'Estructura base del lote. No contabiliza: solo alimenta la planilla del Paso 2.',
    properties: {
      id: string,
      lotNumber: string,
      productionDate: date,
      productName: string,
      expirationDate: date,
      status: { type: 'string', enum: ['activa', 'vinculada'] },
      linkedOrderId: string,
      linkedOrderNumber: string,
      costVersion: {
        type: 'integer',
        description:
          'Versión del snapshot de costos. Las estructuras viejas se recalculan una sola vez para incluir etiquetas y tapas.',
      },
      createdAt: string,
      createdBy: string,
      updatedAt: string,
      updatedBy: string,
    },
  },
  ManualProductionSheetInput: {
    type: 'object',
    required: [
      'lotNumber',
      'productionDate',
      'marmitas',
      'packaging',
      'lotStructureId',
    ],
    properties: {
      lotStructureId: {
        type: 'string',
        description: 'Identificador de la estructura creada en el Paso 1.',
      },
      lotNumber: string,
      productionDate: date,
      productName: string,
      expirationDate: date,
      marmitas: {
        type: 'array',
        description:
          'Marmitas capturadas, numeradas de forma consecutiva desde 1 hasta N.',
        minItems: MIN_MANUAL_SHEET_MARMITAS,
        maxItems: MAX_MANUAL_SHEET_MARMITAS,
        items: ref('ManualProductionSheetMarmitaInput'),
      },
      packaging: {
        type: 'object',
        required: ['presentationKg', 'cunetes', 'cajas'],
        properties: {
          presentationKg: { type: 'number', exclusiveMinimum: 0 },
          kgPerBasket: {
            type: 'number',
            exclusiveMinimum: 0,
            description:
              'Peso de la cesta de guayaba. Solo genera la sugerencia «cestas × kg/cesta»; no fija kilos capturados, costos ni inventario.',
          },
          cunetes: number,
          cajas: number,
          rendimiento: {
            type: 'number',
            exclusiveMinimum: 0,
            maximum: 100,
            description:
              'Rendimiento de insumos a producto terminado, en porcentaje. Si se omite, el servidor usa 88.6 %.',
          },
          presentations: {
            type: 'array',
            description:
              'Presentaciones heredadas de la estructura. El servidor usa su snapshot de costos (`unitRate`/`packagingUnitCost`) para valorar la orden.',
            items: {
              type: 'object',
              properties: {
                id: string,
                label: string,
                presentation: { type: 'string', enum: presentationEnum },
                presentationKg: { type: 'number', exclusiveMinimum: 0 },
                units: number,
                unitRate: number,
                packagingUnitCost: number,
              },
            },
          },
        },
      },
      commitmentReference: string,
      operatorNotes: string,
      processImmediately: {
        type: 'boolean',
        description:
          'Procesa la orden al crearla: descuenta insumos y empaques y deja las unidades en inventario comprometido.',
      },
    },
  },
  ProductionOrder: {
    type: 'object',
    properties: {
      id: string,
      orderNumber: string,
      recipeId: string,
      recipeName: string,
      flavor: string,
      presentation: { type: 'string', enum: presentationEnum },
      targetUnits: number,
      batchCount: integer,
      lotNumber: string,
      status: {
        type: 'string',
        enum: ['planificada', 'en_proceso', 'completada', 'cancelada', 'borrador', 'anulada'],
      },
      mode: {
        type: 'string',
        enum: ['automatico', 'manual'],
        description: 'manual = orden cargada por el Administrador.',
      },
      productionDate: {
        type: 'string',
        description: 'Fecha de producción de la planilla manual.',
      },
      manualSheet: {
        type: 'object',
        description:
          'Detalle y valoración de la planilla manual de marmitas (formato físico Lote 72).',
        properties: {
          productionDate: date,
          marmitas: {
            type: 'array',
            items: ref('ManualProductionSheetMarmitaInput'),
          },
          packaging: {
            type: 'object',
            properties: {
              presentationKg: number,
              cunetes: number,
              cajas: number,
              rendimiento: {
                type: 'number',
                description:
                  'Rendimiento usado al guardar la planilla, en porcentaje.',
              },
              cuneteUnitRate: number,
              cajaUnitRate: number,
              cunetePackagingUnitCost: number,
              cajaPackagingUnitCost: number,
              presentations: {
                type: 'array',
                description:
                  'Valoración por presentación con el snapshot de costos heredado de la estructura.',
                items: {
                  type: 'object',
                  properties: {
                    id: string,
                    label: string,
                    presentation: { type: 'string', enum: presentationEnum },
                    presentationKg: number,
                    units: number,
                    unitRate: number,
                    packagingUnitCost: number,
                    productionValue: number,
                    packagingCost: number,
                  },
                },
              },
            },
          },
          totals: {
            type: 'object',
            properties: {
              guavaKg: number,
              sugarKg: number,
              starchKg: number,
              chemicalG: number,
              acidG: number,
              waterGasOil: number,
              obtainedUnits: number,
              totalKg: number,
              estimatedUnits: {
                type: 'number',
                description:
                  'Unidades estimadas: totalKg ÷ presentación al momento de guardar.',
              },
            },
          },
          costs: {
            type: 'object',
            properties: {
              materialsCost: number,
              packagingCost: number,
              totalCost: number,
              cuneteValue: number,
              cajaValue: number,
              productionValue: number,
              valuationRule: string,
            },
          },
        },
      },
      formulas: {
        type: 'array',
        description: 'Solo en órdenes manuales multi-fórmula.',
        items: {
          type: 'object',
          properties: {
            recipeId: string,
            recipeName: string,
            flavor: string,
            presentation: { type: 'string', enum: presentationEnum },
            batchCount: integer,
            targetUnits: number,
            directMaterialCost: number,
            directLaborCost: number,
            indirectCost: number,
            totalProductionCost: number,
            unitCost: number,
          },
        },
      },
      commitmentReference: {
        type: 'string',
        description: 'Referencia del inventario comprometido (órdenes manuales).',
      },
      createdBy: string,
      updatedBy: string,
      processedBy: string,
      processedAt: dateTime,
      annulledBy: string,
      annulledAt: dateTime,
      salesOrderId: string,
      customerName: string,
      startDate: date,
      completionDate: date,
      totalProductionCost: number,
      unitCost: number,
      operatorNotes: string,
    },
  },
  ProductionOrderResult: {
    type: 'object',
    properties: {
      order: ref('ProductionOrder'),
      success: boolean,
      message: string,
      missingMaterials: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: string,
            required: number,
            available: number,
            unit: string,
          },
        },
      },
    },
  },
  CustomerInput: {
    type: 'object',
    required: [
      'businessName',
      'taxId',
      'contactPerson',
      'phone',
      'email',
      'address',
      'clientType',
      'creditLimit',
      'paymentTerms',
    ],
    properties: {
      businessName: string,
      taxId: string,
      contactPerson: string,
      phone: string,
      email: string,
      address: string,
      clientType: {
        type: 'string',
        enum: [
          'panaderia',
          'fabricante_bocadillos',
          'pasteleria',
          'distribuidor',
          'otro',
        ],
      },
      creditLimit: number,
      paymentTerms: string,
    },
  },
  Customer: {
    allOf: [
      ref('CustomerInput'),
      { type: 'object', required: ['id'], properties: { id: string } },
    ],
  },
  CatalogValueInput: {
    type: 'object',
    required: ['code', 'label'],
    properties: {
      code: string,
      label: string,
      description: string,
      color: string,
      active: boolean,
    },
  },
  CatalogValue: {
    allOf: [
      ref('CatalogValueInput'),
      {
        type: 'object',
        required: ['id', 'code', 'label', 'active', 'isSystem', 'createdAt', 'updatedAt'],
        properties: {
          id: string,
          code: string,
          label: string,
          active: boolean,
          isSystem: boolean,
          createdAt: dateTime,
          updatedAt: dateTime,
        },
      },
    ],
  },
  PresentationTypeInput: {
    type: 'object',
    required: ['code', 'label', 'weightGrams'],
    properties: {
      code: string,
      label: string,
      weightGrams: number,
      packagingMaterialId: string,
      active: boolean,
    },
  },
  PresentationType: {
    allOf: [
      ref('PresentationTypeInput'),
      {
        type: 'object',
        required: ['id', 'code', 'label', 'weightGrams', 'active', 'isSystem', 'createdAt', 'updatedAt'],
        properties: {
          id: string,
          isSystem: boolean,
          createdAt: dateTime,
          updatedAt: dateTime,
        },
      },
    ],
  },
  SupplierInput: {
    type: 'object',
    required: [
      'businessName',
      'taxId',
      'primaryContact',
      'primaryPhone',
      'fiscalAddress',
      'supplierType',
      'paymentTerms',
      'status',
    ],
    properties: {
      code: {
        type: 'string',
        description: 'Se genera automáticamente (PROV-0001) si se omite.',
      },
      businessName: string,
      taxId: string,
      primaryContact: {
        type: 'string',
        description: 'Contacto principal obligatorio de la ficha fija.',
      },
      primaryPhone: string,
      secondaryPhone: string,
      email: string,
      fiscalAddress: string,
      physicalAddress: string,
      supplierType: {
        type: 'string',
        description: 'Clave de un tipo activo del catálogo /api/supplier-types.',
      },
      paymentTerms: string,
      status: { type: 'string', enum: ['activo', 'inactivo'] },
      notes: string,
    },
  },
  SupplierUpdate: {
    type: 'object',
    description: 'Cualquier subconjunto de los campos de SupplierInput',
  },
  Supplier: {
    allOf: [
      ref('SupplierInput'),
      {
        type: 'object',
        required: ['id', 'code', 'createdAt'],
        properties: { id: string, code: string, createdAt: dateTime },
      },
    ],
  },
  SupplierPriceInput: {
    type: 'object',
    required: ['productName', 'unit', 'priceUsd', 'validFrom'],
    properties: {
      materialId: {
        type: 'string',
        description: 'Materia prima asociada (opcional).',
      },
      productName: string,
      unit: { type: 'string', enum: unitEnum },
      priceUsd: number,
      validFrom: date,
      notes: string,
    },
  },
  SupplierPrice: {
    type: 'object',
    properties: {
      id: string,
      supplierId: string,
      supplierName: string,
      materialId: string,
      productName: string,
      unit: { type: 'string', enum: unitEnum },
      priceUsd: number,
      validFrom: date,
      validTo: date,
      isCurrent: boolean,
      notes: string,
      createdAt: dateTime,
      createdBy: string,
    },
  },
  SalesOrderInput: {
    type: 'object',
    required: [
      'customerId',
      'customerName',
      'customerTaxId',
      'orderDate',
      'deliveryDate',
      'status',
      'items',
      'subtotal',
      'taxAmount',
      'total',
    ],
    properties: {
      customerId: string,
      customerName: string,
      customerTaxId: string,
      orderDate: date,
      deliveryDate: date,
      status: {
        type: 'string',
        enum: [
          'pendiente',
          'en_produccion',
          'listo_despacho',
          'despachado',
          'cobrado_parcial',
          'cobrado',
        ],
      },
      saleCondition: { type: 'string', enum: ['contado', 'credito'] },
      creditDays: {
        type: 'integer',
        minimum: 0,
        maximum: 365,
        description:
          'Plazo de crédito en días. Se guarda con el pedido y aplica solo cuando saleCondition es credito.',
      },
      paymentMethod: {
        type: 'string',
        enum: [
          'transferencia_bancaria',
          'pago_movil',
          'efectivo_usd',
          'efectivo_bs',
          'zelle',
          'tarjeta',
          'credito',
        ],
      },
      exchangeRateUsed: number,
      items: {
        type: 'array',
        items: {
          type: 'object',
          required: [
            'finishedGoodId',
            'flavor',
            'presentation',
            'presentationLabel',
            'quantity',
            'unitPrice',
            'subtotal',
          ],
          properties: {
            finishedGoodId: string,
            flavor: string,
            presentation: { type: 'string', enum: presentationEnum },
            presentationLabel: string,
            quantity: number,
            unitPrice: number,
            subtotal: number,
            unitPriceBs: number,
            subtotalBs: number,
            priceTier: {
              type: 'string',
              enum: ['mayorista', 'detal', 'especial', 'personalizado'],
            },
            profitMarginPercent: number,
            baseCost: number,
          },
        },
      },
      subtotal: number,
      taxAmount: number,
      total: number,
      subtotalBs: number,
      taxAmountBs: number,
      totalBs: number,
      notes: string,
    },
  },
  SalesCollectionInput: {
    type: 'object',
    required: ['bankCode', 'paymentMethod', 'reference'],
    properties: {
      bankCode: {
        type: 'string',
        description: 'Código SUDEBAN del banco receptor (ej. 0108).',
        example: '0108',
      },
      paymentMethod: {
        type: 'string',
        enum: ['transferencia_bancaria', 'pago_movil', 'tarjeta', 'zelle'],
      },
      reference: string,
      amountUsd: number,
      amountBs: number,
      exchangeRateUsed: number,
      paymentDate: {
        type: 'string',
        description: 'Fecha real del cobro (YYYY-MM-DD). Sin ella se usa la fecha del servidor.',
        example: '2026-11-15',
      },
    },
  },
  SalesCollection: {
    type: 'object',
    description: 'Abono bancario registrado contra un pedido de venta.',
    properties: {
      id: string,
      bankCode: { type: 'string', example: '0108' },
      bankName: { type: 'string', example: 'Banco Provincial (BBVA)' },
      paymentMethod: {
        type: 'string',
        enum: ['transferencia_bancaria', 'pago_movil', 'efectivo_bs', 'zelle', 'tarjeta'],
      },
      reference: string,
      amountUsd: number,
      amountBs: number,
      exchangeRateUsed: number,
      collectedAt: dateTime,
      collectedBy: string,
    },
  },
  SalesOrder: {
    type: 'object',
    properties: {
      id: string,
      orderNumber: string,
      customerId: string,
      customerName: string,
      customerTaxId: string,
      saleCondition: { type: 'string', enum: ['contado', 'credito'] },
      creditDays: {
        type: 'integer',
        minimum: 0,
        maximum: 365,
        description: 'Plazo de crédito pactado, en días (0 para contado).',
      },
      paymentMethod: {
        type: 'string',
        enum: [
          'transferencia_bancaria',
          'pago_movil',
          'efectivo_usd',
          'efectivo_bs',
          'zelle',
          'tarjeta',
          'credito',
        ],
      },
      orderDate: date,
      deliveryDate: date,
      status: {
        type: 'string',
        enum: [
          'pendiente',
          'en_produccion',
          'listo_despacho',
          'despachado',
          'cobrado_parcial',
          'cobrado',
        ],
      },
      exchangeRateUsed: number,
      items: { type: 'array', items: { type: 'object', additionalProperties: true } },
      subtotal: number,
      taxAmount: number,
      total: number,
      subtotalBs: number,
      taxAmountBs: number,
      totalBs: number,
      hasDeliveryNote: boolean,
      deliveryNoteNumber: string,
      productionOrderId: string,
      notes: string,
      collection: {
        type: 'object',
        description: 'Datos del cobro bancario registrado (banco receptor obligatorio).',
        properties: {
          bankCode: { type: 'string', example: '0108' },
          bankName: { type: 'string', example: 'Banco Provincial (BBVA)' },
          paymentMethod: {
            type: 'string',
            enum: [
              'transferencia_bancaria',
              'pago_movil',
              'efectivo_usd',
              'efectivo_bs',
              'zelle',
              'tarjeta',
            ],
          },
          reference: string,
          amountUsd: number,
          amountBs: number,
          exchangeRateUsed: number,
          collectedAt: dateTime,
          collectedBy: string,
        },
      },
      collections: {
        type: 'array',
        description: 'Historial completo de abonos; fuente de verdad del saldo.',
        items: ref('SalesCollection'),
      },
    },
  },
  DeliveryNoteInput: {
    type: 'object',
    properties: {
      transporter: string,
      receivedByName: string,
      receivedById: string,
      observations: string,
    },
  },
  DeliveryNote: {
    type: 'object',
    properties: {
      id: string,
      noteNumber: string,
      salesOrderId: string,
      salesOrderNumber: string,
      customerName: string,
      dispatchDate: string,
      exchangeRateUsed: number,
      total: number,
      totalBs: number,
      transporter: string,
      status: { type: 'string', enum: ['emitida', 'entregada', 'anulada'] },
    },
  },
  PayrollWeekInput: {
    type: 'object',
    required: [
      'weekNumber',
      'year',
      'startDate',
      'endDate',
      'isActiveProduction',
      'payments',
      'totalPayrollPaid',
      'fixedAbsorptionCost',
    ],
    properties: {
      weekNumber: integer,
      year: integer,
      startDate: date,
      endDate: date,
      isActiveProduction: boolean,
      inactivityReason: {
        type: 'string',
        enum: [
          'mantenimiento_preventivo',
          'escasez_fruta',
          'acumulacion_stock',
          'vacaciones_colectivas',
          'temporada_baja',
        ],
      },
      payments: {
        type: 'array',
        items: {
          type: 'object',
          required: [
            'employeeId',
            'employeeName',
            'roleTitle',
            'baseAmount',
            'productionBonus',
            'deductions',
            'netPaid',
          ],
          properties: {
            employeeId: string,
            employeeName: string,
            roleTitle: string,
            baseAmount: number,
            productionBonus: number,
            deductions: number,
            netPaid: number,
          },
        },
      },
      totalPayrollPaid: number,
      fixedAbsorptionCost: number,
      bonusByRole: {
        type: 'object',
        description:
          'Bono por rendimiento discriminado por cargo (`roleTitle`). El servidor recalcula los pagos y totales; en semanas inactivas se fuerza a cero.',
        additionalProperties: { type: 'number' },
        example: { 'Operario de Marmitas': 12, 'Supervisor de Planta': 18 },
      },
      notes: string,
    },
  },
  PayrollWeek: {
    allOf: [
      ref('PayrollWeekInput'),
      { type: 'object', required: ['id'], properties: { id: string } },
    ],
  },
  EmployeeInput: {
    type: 'object',
    required: [
      'fullName',
      'nationalId',
      'roleTitle',
      'weeklyBaseSalary',
      'hourlyRate',
      'status',
    ],
    properties: {
      fullName: string,
      nationalId: string,
      roleTitle: string,
      weeklyBaseSalary: number,
      hourlyRate: number,
      status: { type: 'string', enum: ['activo', 'vacaciones', 'inactivo'] },
    },
  },
  Employee: {
    allOf: [
      ref('EmployeeInput'),
      { type: 'object', required: ['id'], properties: { id: string } },
    ],
  },
  CostingSimulationInput: {
    type: 'object',
    required: ['directMaterial', 'directPackaging', 'directLabor', 'utilityCost'],
    properties: {
      directMaterial: number,
      directPackaging: number,
      directLabor: number,
      utilityCost: number,
      inactiveWeeksCount: number,
      targetMarginWholesale: number,
      targetMarginRetail: number,
    },
  },
  Account: {
    type: 'object',
    required: ['id', 'code', 'name', 'type', 'nature', 'level', 'active', 'isSystem'],
    properties: {
      id: string,
      code: string,
      name: string,
      type: {type: 'string', enum: ['activo', 'pasivo', 'patrimonio', 'ingreso', 'gasto', 'costo']},
      nature: {type: 'string', enum: ['debito', 'credito']},
      parentCode: string,
      level: integer,
      active: boolean,
      isSystem: boolean,
      description: string,
      createdAt: dateTime,
      updatedAt: dateTime,
    },
  },
  AccountInput: {
    type: 'object',
    required: ['code', 'name', 'type', 'nature'],
    properties: {
      code: string,
      name: string,
      type: {type: 'string', enum: ['activo', 'pasivo', 'patrimonio', 'ingreso', 'gasto', 'costo']},
      nature: {type: 'string', enum: ['debito', 'credito']},
      parentCode: string,
      description: string,
      active: boolean,
    },
  },
  AccountUpdate: {
    type: 'object',
    properties: {
      name: string,
      description: string,
      active: boolean,
    },
  },
  AccountingEntryLine: {
    type: 'object',
    required: ['accountCode'],
    properties: {
      accountCode: string,
      debit: number,
      credit: number,
      memo: string,
    },
  },
  AccountingEntry: {
    type: 'object',
    required: ['id', 'entryNumber', 'date', 'description', 'sourceType', 'status', 'totalDebit', 'totalCredit'],
    properties: {
      id: string,
      entryNumber: string,
      date: date,
      description: string,
      sourceType: string,
      sourceId: string,
      status: {type: 'string', enum: ['borrador', 'confirmado', 'anulado']},
      lines: arrayOf('AccountingEntryLine'),
      totalDebit: number,
      totalCredit: number,
      currency: string,
      exchangeRateUsed: number,
      periodKey: string,
      createdBy: string,
      createdAt: dateTime,
      updatedAt: dateTime,
      confirmedAt: dateTime,
      annulledAt: dateTime,
      annulmentReason: string,
      previousHash: string,
      entryHash: string,
      hashSequence: integer,
    },
  },
  AccountingHashVerification: {
    type: 'object',
    required: ['valid', 'checkedEntries', 'repairedEntries', 'lastHash', 'checkedAt'],
    properties: {
      valid: {type: 'boolean'},
      checkedEntries: integer,
      repairedEntries: integer,
      firstBrokenEntryId: string,
      lastHash: string,
      checkedAt: dateTime,
    },
  },
  AccountingEntryInput: {
    type: 'object',
    required: ['date', 'description', 'lines'],
    properties: {
      date: date,
      description: string,
      sourceType: string,
      sourceId: string,
      exchangeRateUsed: number,
      status: {type: 'string', enum: ['borrador']},
      lines: {type: 'array', minItems: 2, items: ref('AccountingEntryLine')},
    },
  },
  AccountingPeriod: {
    type: 'object',
    required: ['id', 'key', 'startDate', 'endDate', 'status'],
    properties: {
      id: string,
      key: string,
      startDate: date,
      endDate: date,
      status: {type: 'string', enum: ['abierto', 'cerrado']},
      closedAt: dateTime,
      closedBy: string,
    },
  },
  AccountingBookRow: {
    type: 'object',
    required: ['cells', 'rowType'],
    properties: {
      cells: {type: 'array', items: {}},
      rowType: {
        type: 'string',
        enum: ['detail', 'section', 'entryTotal', 'total', 'grandTotal', 'note', 'signature'],
      },
    },
  },
  AccountingBookMetadata: {
    type: 'object',
    required: [
      'companyName',
      'taxId',
      'fiscalAddress',
      'periodLabel',
      'startDate',
      'endDate',
      'currency',
      'currencyLabel',
      'secondaryCurrency',
      'secondaryCurrencyLabel',
      'exchangeRateUsed',
      'exchangeRatePolicy',
      'generatedAt',
      'generatedBy',
      'totalControl',
      'hash',
      'provisional',
      'signatureLabel',
    ],
    properties: {
      companyName: string,
      taxId: string,
      fiscalAddress: string,
      periodLabel: string,
      startDate: date,
      endDate: date,
      currency: {type: 'string', enum: ['USD']},
      currencyLabel: string,
      secondaryCurrency: {type: 'string', enum: ['BS']},
      secondaryCurrencyLabel: string,
      exchangeRateUsed: number,
      exchangeRatePolicy: {
        type: 'string',
        enum: ['documento_con_fallback'],
        description: 'Tasa guardada en el documento; si no existe, currentUsd como referencia.',
      },
      generatedAt: dateTime,
      generatedBy: string,
      totalControl: number,
      hash: string,
      provisional: {type: 'boolean', enum: [true]},
      signatureLabel: string,
    },
  },
  AccountingBookReport: {
    type: 'object',
    required: [
      'type',
      'title',
      'year',
      'month',
      'periodKey',
      'periodStatus',
      'headers',
      'rows',
      'totals',
      'notes',
      'metadata',
    ],
    properties: {
      type: {
        type: 'string',
        enum: [
          'diario',
          'mayor',
          'balance_comprobacion',
          'balance_general',
          'inventario',
          'estado_resultados',
          'compras',
          'ventas',
          'retenciones',
          'caja_banco',
          'auxiliar_cxc',
          'auxiliar_cxp',
        ],
      },
      title: string,
      year: integer,
      month: integer,
      periodKey: string,
      periodStatus: {type: 'string', enum: ['abierto', 'cerrado']},
      headers: {type: 'array', items: string},
      rows: arrayOf('AccountingBookRow'),
      totals: {
        type: 'array',
        items: {
          type: 'object',
          required: ['label', 'value'],
          properties: {label: string, value: number, valueBs: number},
        },
      },
      notes: {type: 'array', items: string},
      metadata: ref('AccountingBookMetadata'),
    },
  },
  ExpenseInput: {
    type: 'object',
    required: [
      'date',
      'concept',
      'category',
      'categoryLabel',
      'amountUsd',
      'supplierOrBeneficiary',
      'documentType',
      'paymentMethod',
      'registeredBy',
      'taxCategory',
      'fiscalBookEligible',
    ],
    properties: {
      date: date,
      concept: string,
      category: string,
      categoryLabel: string,
      amountUsd: number,
      exchangeRateUsed: number,
      amountBs: number,
      supplierOrBeneficiary: string,
      supplierId: string,
      taxId: string,
      documentType: {
        type: 'string',
        enum: [
          'factura_fiscal',
          'recibo_pago',
          'nota_debito',
          'vale_caja',
          'otro',
        ],
      },
      documentNumber: string,
      paymentMethod: {
        type: 'string',
        enum: [
          'transferencia_bancaria',
          'pago_movil',
          'efectivo_usd',
          'efectivo_bs',
          'zelle',
          'tarjeta',
        ],
      },
      paymentReference: string,
      issuingBankCode: {
        type: 'string',
        description:
          'Código SUDEBAN del banco emisor. Obligatorio para transferencia_bancaria, pago_movil, tarjeta y zelle.',
        example: '0108',
      },
      issuingBankName: {
        type: 'string',
        description: 'Nombre oficial resuelto a partir del código.',
        example: 'Banco Provincial (BBVA)',
      },
      notes: string,
      registeredBy: string,
      taxCategory: {
        type: 'string',
        enum: ['con_factura_iva', 'exento', 'no_sujeto', 'retencion_aplicada'],
      },
      taxRatePercent: number,
      taxAmountUsd: number,
      taxAmountBs: number,
      accountingAccountCode: string,
      accountingAccountName: string,
      fiscalBookEligible: boolean,
    },
  },
  Expense: {
    type: 'object',
    properties: {
      id: string,
      expenseNumber: string,
      date: date,
      concept: string,
      category: string,
      categoryLabel: string,
      amountUsd: number,
      exchangeRateUsed: number,
      amountBs: number,
      supplierOrBeneficiary: string,
      documentType: string,
      paymentMethod: string,
      paymentReference: string,
      issuingBankCode: string,
      issuingBankName: string,
      registeredBy: string,
      taxCategory: string,
      fiscalBookEligible: boolean,
      payableId: string,
    },
  },
  PayableInput: {
    type: 'object',
    required: ['supplierName', 'invoiceNumber', 'issueDate', 'dueDate', 'amountUsd', 'category'],
    properties: {
      supplierId: string,
      supplierName: string,
      taxId: string,
      invoiceNumber: string,
      controlNumber: string,
      issueDate: date,
      dueDate: date,
      amountUsd: number,
      exchangeRateUsed: number,
      amountBs: number,
      taxAmountUsd: number,
      category: string,
      status: {type: 'string', enum: ['pendiente', 'parcial', 'pagada', 'anulada']},
      notes: string,
    },
  },
  PayableUpdate: {
    type: 'object',
    description: 'Cualquier subconjunto de dueDate, category, notes, taxAmountUsd y status',
    properties: {
      status: {type: 'string', enum: ['pendiente', 'parcial', 'pagada', 'anulada']},
      dueDate: date,
      category: string,
      notes: string,
      taxAmountUsd: number,
    },
  },
  Payable: {
    allOf: [
      ref('PayableInput'),
      {
        type: 'object',
        required: ['id', 'payableNumber', 'amountBs', 'exchangeRateUsed', 'status'],
        properties: {
          id: string,
          payableNumber: string,
          exchangeRateUsed: number,
          amountBs: number,
          status: string,
          createdBy: string,
          createdAt: dateTime,
          updatedAt: dateTime,
          expenseId: string,
          origin: {
            type: 'string',
            enum: ['compra_inventario', 'manual'],
            description: 'Origen derivado de los movimientos vinculados (solo lectura).',
          },
          movementId: string,
          linkedMovementCount: number,
        },
      },
    ],
  },
  PayablePaymentInput: {
    type: 'object',
    required: ['bankCode', 'paymentMethod', 'reference'],
    properties: {
      bankCode: {
        type: 'string',
        description: 'Código SUDEBAN del banco pagador.',
        example: '0108',
      },
      bankName: string,
      paymentMethod: {
        type: 'string',
        enum: ['transferencia_bancaria', 'pago_movil', 'tarjeta', 'zelle'],
      },
      reference: string,
      amountUsd: number,
      exchangeRateUsed: number,
      paidAt: {
        type: 'string',
        format: 'date',
        description: 'Fecha real del pago (YYYY-MM-DD). Si se omite se usa la fecha del servidor.',
      },
    },
  },
  PayablePayment: {
    type: 'object',
    properties: {
      id: string,
      payableId: string,
      bankCode: string,
      bankName: string,
      paymentMethod: string,
      reference: string,
      amountUsd: number,
      amountBs: number,
      exchangeRateUsed: number,
      paidAt: dateTime,
      paidBy: string,
    },
  },
  PayablePaymentResult: {
    type: 'object',
    properties: {
      payable: ref('Payable'),
      payment: ref('PayablePayment'),
      expense: ref('Expense'),
    },
  },
  ExpenseCategoryInput: {
    type: 'object',
    required: ['name', 'icon', 'color', 'monthlyBudgetUsd'],
    properties: {
      name: string,
      icon: string,
      color: string,
      monthlyBudgetUsd: number,
      accountingAccountCode: string,
      accountingAccountName: string,
      defaultTaxCategory: {
        type: 'string',
        enum: ['con_factura_iva', 'exento', 'no_sujeto', 'retencion_aplicada'],
      },
      description: string,
    },
  },
  ExpenseCategoryUpdate: {
    type: 'object',
    description: 'Cualquier subconjunto de los campos de ExpenseCategoryInput',
  },
  ExpenseCategory: {
    allOf: [
      ref('ExpenseCategoryInput'),
      { type: 'object', required: ['id'], properties: { id: string } },
    ],
  },
  FiscalSettings: {
    type: 'object',
    properties: {
      enabled: boolean,
      companyName: string,
      companyTaxId: string,
      fiscalAddress: string,
      companyPhone: string,
      companyEmail: string,
      economicActivity: string,
      taxRegime: { type: 'string', enum: ['ordinario', 'especial'] },
      taxRatePercent: number,
      invoicePrefix: string,
      invoiceSerie: string,
      nextInvoiceNumber: integer,
      nextCreditNoteNumber: integer,
      nextDebitNoteNumber: integer,
      controlPrefix: string,
      nextControlNumber: integer,
      authorizationCode: string,
      authorizationValidUntil: string,
      branchName: string,
      branchAddress: string,
      vatWithholdingAgent: boolean,
      vatWithholdingPercent: number,
      islrWithholdingAgent: boolean,
      islrWithholdingPercent: number,
      specialTaxpayer: boolean,
      booksFormat: {
        type: 'string',
        enum: ['xlsx', 'csv', 'pdf', 'txt'],
      },
      historicalOrdersTreatment: {
        type: 'string',
        enum: ['no_emitir', 'emitir_actual', 'revisar'],
      },
      printNotes: string,
      digitalInvoicingEnabled: {
        type: 'boolean',
        description:
          'Solo preparación: guarda los datos para futura facturación digital; no emite ni envía al SENIAT.',
      },
      digitalInvoicingProvider: string,
      digitalInvoicingProviderTaxId: string,
      digitalInvoicingApiUrl: string,
      digitalInvoicingEnvironment: {
        type: 'string',
        enum: ['pruebas', 'produccion'],
      },
      digitalInvoicingCertificateLabel: string,
      digitalInvoicingCertificateExpiry: string,
      digitalInvoicingStartDate: string,
      digitalInvoicingNotes: string,
    },
  },
  FiscalSettingsUpdate: {
    type: 'object',
    description: 'Cualquier subconjunto de los campos de FiscalSettings',
  },
  FiscalObligationUpdate: {
    type: 'object',
    required: ['applicability', 'normativeReference', 'reviewedAt', 'notes'],
    properties: {
      applicability: { type: 'string', enum: ['pendiente', 'aplica', 'no_aplica'] },
      normativeReference: { type: 'string', maxLength: 500 },
      reviewedAt: { type: 'string', format: 'date' },
      notes: { type: 'string', maxLength: 4000 },
    },
  },
  FiscalObligation: {
    type: 'object',
    properties: {
      key: string,
      title: string,
      applicability: { type: 'string', enum: ['pendiente', 'aplica', 'no_aplica'] },
      normativeReference: string,
      reviewedAt: { type: 'string', format: 'date' },
      notes: string,
      updatedAt: dateTime,
      updatedBy: string,
      updatedByRole: string,
    },
  },
  FiscalObligationsResponse: {
    type: 'object',
    properties: {
      obligations: arrayOf('FiscalObligation'),
      history: {
        type: 'array',
        items: { type: 'object', additionalProperties: true },
      },
    },
  },
  FiscalReferenceValue: {
    type: 'object',
    properties: {
      id: string,
      kind: {type: 'string', enum: ['iva', 'ut', 'islr']},
      value: number,
      valueUnit: {type: 'string', enum: ['percent', 'bs']},
      conceptCode: string,
      conceptLabel: string,
      taxpayerType: {type: 'string', enum: ['', 'natural', 'juridica']},
      sustraendoUt: {type: 'number', nullable: true},
      effectiveFrom: date,
      effectiveTo: string,
      instrumentType: string,
      instrumentNumber: string,
      officialGazette: string,
      publicationDate: string,
      legalBasis: string,
      notes: string,
      status: {type: 'string', enum: ['referencia', 'confirmado', 'historico', 'anulado']},
      confirmedByAccountant: {type: 'boolean', enum: [true, false]},
      supportDocument: string,
      createdAt: dateTime,
      createdBy: string,
      updatedAt: dateTime,
      annulledAt: string,
      annulledReason: string,
      annulledBy: string,
    },
  },
  FiscalReferenceInput: {
    type: 'object',
    required: [
      'kind', 'value', 'valueUnit', 'conceptCode', 'conceptLabel', 'taxpayerType',
      'sustraendoUt', 'effectiveFrom', 'effectiveTo', 'instrumentType',
      'instrumentNumber', 'officialGazette', 'publicationDate', 'legalBasis', 'notes',
      'status', 'confirmedByAccountant', 'supportDocument',
    ],
    properties: {
      kind: {type: 'string', enum: ['iva', 'ut', 'islr']},
      value: {type: 'number', exclusiveMinimum: 0},
      valueUnit: {type: 'string', enum: ['percent', 'bs']},
      conceptCode: string,
      conceptLabel: string,
      taxpayerType: {type: 'string', enum: ['', 'natural', 'juridica']},
      sustraendoUt: {type: 'number', nullable: true},
      effectiveFrom: date,
      effectiveTo: string,
      instrumentType: string,
      instrumentNumber: string,
      officialGazette: string,
      publicationDate: string,
      legalBasis: string,
      notes: string,
      status: {type: 'string', enum: ['referencia', 'confirmado', 'historico', 'anulado']},
      confirmedByAccountant: {type: 'boolean'},
      supportDocument: string,
    },
  },
  FiscalReferenceAnnulment: {
    type: 'object',
    required: ['reason'],
    properties: {reason: string},
  },
  FiscalReferenceCatalogEntry: {
    type: 'object',
    required: [
      'id', 'group', 'code', 'label', 'applicability', 'ratePercent', 'taxpayerTypes',
      'utReference', 'sustraendo', 'legalBasis', 'notes', 'status',
      'confirmedByAccountant',
    ],
    properties: {
      id: string,
      group: {type: 'string', enum: ['iva', 'islr']},
      code: string,
      label: string,
      applicability: {type: 'string', enum: ['general', 'exento', 'reducido', 'rubro']},
      ratePercent: {type: 'number', nullable: true},
      taxpayerTypes: {
        type: 'array',
        items: {type: 'string', enum: ['natural', 'juridica']},
      },
      utReference: {type: 'number', nullable: true},
      sustraendo: {type: 'number', nullable: true},
      legalBasis: string,
      notes: string,
      status: {type: 'string', enum: ['referencia']},
      confirmedByAccountant: {type: 'boolean', enum: [false]},
    },
  },
  FiscalReferenceCatalogResponse: {
    type: 'object',
    properties: {
      entries: arrayOf('FiscalReferenceCatalogEntry'),
      utReference: {type: 'number', example: 43},
      generatedAt: dateTime,
      notes: {type: 'array', items: string},
    },
  },
  FiscalReferenceValuesResponse: {
    type: 'object',
    properties: {
      values: arrayOf('FiscalReferenceValue'),
      activeIva: ref('FiscalReferenceValue'),
      activeUt: ref('FiscalReferenceValue'),
      date: date,
    },
  },
  AccountingBookSettings: {
    type: 'object',
    properties: {
      id: {type: 'integer', enum: [1]},
      approvedFormats: string,
      auxiliaryFormat: string,
      pagination: string,
      signatureText: string,
      signatureRole: string,
      accountantSigner: string,
      partnerSigners: string,
      bookPageNumbering: string,
      ratificationInstrument: string,
      exchangeRatePolicy: {type: 'string', enum: ['documento_con_fallback']},
      notes: string,
      approvedAt: string,
      updatedAt: dateTime,
      updatedBy: string,
    },
  },
  AccountingBookSettingsInput: {
    type: 'object',
    required: [
      'approvedFormats', 'auxiliaryFormat', 'pagination', 'signatureText',
      'signatureRole', 'exchangeRatePolicy', 'notes', 'approvedAt',
    ],
    properties: {
      approvedFormats: string,
      auxiliaryFormat: string,
      pagination: string,
      signatureText: string,
      signatureRole: string,
      accountantSigner: string,
      partnerSigners: string,
      bookPageNumbering: string,
      ratificationInstrument: string,
      exchangeRatePolicy: {type: 'string', enum: ['documento_con_fallback']},
      notes: string,
      approvedAt: string,
    },
  },
  FiscalInvoice: {
    type: 'object',
    properties: {
      id: string,
      serie: string,
      invoiceNumber: integer,
      controlNumber: integer,
      saleCondition: { type: 'string', enum: ['contado', 'credito'] },
      paymentMethod: {
        type: 'string',
        enum: ['efectivo_bs', 'efectivo_usd', 'transferencia_bancaria', 'pago_movil', 'tarjeta', 'zelle', 'credito'],
      },
      creditDays: {
        type: 'integer',
        minimum: 0,
        maximum: 365,
        description:
          'Plazo de crédito congelado al emitir la factura (0 en ventas de contado).',
      },
      salesOrderId: string,
      salesOrderNumber: string,
      emitterSnapshot: { type: 'object', additionalProperties: true },
      customerSnapshot: { type: 'object', additionalProperties: true },
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            description: string,
            quantity: number,
            unitPrice: number,
            subtotal: number,
            taxCategory: { type: 'string', enum: ['gravado', 'exento', 'no_sujeto'] },
            taxRatePercent: number,
            taxAmount: number,
            total: number,
          },
        },
      },
      subtotal: number,
      taxAmount: number,
      total: number,
      exchangeRateUsed: number,
      status: { type: 'string', enum: ['emitida', 'anulada'] },
      issuedAt: dateTime,
      printCount: integer,
      annulledAt: dateTime,
      annulledBy: string,
      annulmentReason: string,
      periodYear: integer,
      periodMonth: integer,
    },
  },
  FiscalInvoiceAnnulment: {
    type: 'object',
    required: ['reason'],
    properties: { reason: { type: 'string', minLength: 3, maxLength: 500 } },
  },
  FiscalAdjustmentNoteInput: {
    type: 'object',
    required: ['type', 'fiscalInvoiceId', 'reason', 'items'],
    properties: {
      type: { type: 'string', enum: ['nota_credito', 'nota_debito'] },
      fiscalInvoiceId: string,
      reason: {
        type: 'string',
        enum: ['devolucion', 'descuento', 'bonificacion', 'error_precio', 'anulacion_parcial', 'otro'],
      },
      reasonDetails: string,
      items: {
        type: 'array',
        minItems: 1,
        items: {
          type: 'object',
          required: ['description', 'subtotal', 'taxCategory', 'taxRatePercent'],
          properties: {
            description: string,
            subtotal: { type: 'number', exclusiveMinimum: 0 },
            taxCategory: { type: 'string', enum: ['gravado', 'exento', 'no_sujeto'] },
            taxRatePercent: number,
          },
        },
      },
    },
  },
  FiscalAdjustmentNote: {
    type: 'object',
    properties: {
      id: string,
      type: { type: 'string', enum: ['nota_credito', 'nota_debito'] },
      serie: string,
      noteNumber: integer,
      controlNumber: integer,
      fiscalInvoiceId: string,
      invoiceNumber: string,
      invoiceControlNumber: integer,
      reason: string,
      reasonDetails: string,
      items: { type: 'array', items: { type: 'object', additionalProperties: true } },
      subtotal: number,
      taxAmount: number,
      total: number,
      issuedAt: dateTime,
      issuedBy: string,
      printCount: integer,
      periodYear: integer,
      periodMonth: integer,
    },
  },
  FiscalPeriodClosure: {
    type: 'object',
    properties: {
      year: integer,
      month: integer,
      closedAt: dateTime,
      closedBy: string,
      snapshotHash: string,
      salesTotal: number,
      purchaseTotal: number,
    },
  },
  FiscalBooksReport: {
    type: 'object',
    properties: {
      year: integer,
      month: integer,
      isClosed: boolean,
      closure: ref('FiscalPeriodClosure'),
      salesRows: { type: 'array', items: { type: 'object', additionalProperties: true } },
      purchaseRows: { type: 'array', items: { type: 'object', additionalProperties: true } },
      salesTotals: { type: 'object', additionalProperties: true },
      purchaseTotals: { type: 'object', additionalProperties: true },
      reconciliation: {
        type: 'object',
        properties: {
          salesDifference: number,
          purchaseDifference: number,
          taxDebit: number,
          taxCredit: number,
          netTaxPayable: number,
        },
      },
    },
  },
  ExchangeRateInput: {
    type: 'object',
    required: ['usdRate', 'usdtRate'],
    properties: {
      usdRate: number,
      usdtRate: number,
      source: string,
      notes: string,
    },
  },
  ExchangeRates: {
    type: 'object',
    properties: {
      currentUsd: number,
      currentUsdt: number,
      lastUpdated: string,
      isInActiveWindow: boolean,
      activeWindowName: string,
      nextScheduledCheck: string,
      history: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: string,
            date: date,
            time: string,
            usdRate: number,
            usdtRate: number,
            source: string,
            window: string,
            notes: string,
          },
        },
      },
    },
  },
  AuditLogInput: {
    type: 'object',
    required: [
      'module',
      'actionType',
      'title',
      'description',
      'userId',
      'userName',
      'userRole',
      'severity',
    ],
    properties: {
      module: {
        type: 'string',
        enum: ['inventario', 'produccion', 'costos', 'ventas', 'gastos'],
      },
      actionType: string,
      title: string,
      description: string,
      userId: string,
      userName: string,
      userRole: string,
      severity: { type: 'string', enum: ['info', 'success', 'warning', 'critical'] },
      timestamp: dateTime,
      details: { type: 'object', additionalProperties: true },
    },
  },
  AuditLog: {
    allOf: [
      ref('AuditLogInput'),
      { type: 'object', required: ['id'], properties: { id: string } },
    ],
  },
};

export const openApiDocument: JsonObject = {
  openapi: '3.0.3',
  info: {
    title: 'Pulpacraft ERP / MRP API',
    version: '1.0.0',
    description:
      'API REST del ERP de mermeladas artesanales: inventario, producción MTO, ventas, nómina, costos, gastos y auditoría. ' +
      'La autenticación Bearer es opcional en desarrollo (`AUTH_ENABLED=false`) y obligatoria en producción.',
    license: { name: 'Privado' },
  },
  servers: [{ url: '/', description: 'Servidor actual' }],
  tags: [
    { name: 'Sistema', description: 'Salud, documentación y reinicio de datos' },
    { name: 'Autenticación', description: 'Login y perfil del usuario' },
    { name: 'Inventario', description: 'Materias primas, movimientos y producto terminado' },
    { name: 'Producción', description: 'Recetas BOM y órdenes de fabricación' },
    { name: 'Ventas', description: 'Clientes, pedidos y notas de entrega' },
    { name: 'Nómina', description: 'Empleados y semanas de nómina' },
    { name: 'Costos', description: 'Estructura de costos y simulaciones' },
    { name: 'Gastos', description: 'Egresos operativos y presupuestos' },
    { name: 'Contabilidad', description: 'Plan de cuentas, asientos de doble entrada y períodos' },
    { name: 'Configuración', description: 'Datos fiscales y tasas de cambio' },
    { name: 'Reportes', description: 'Métricas agregadas' },
    { name: 'Auditoría', description: 'Trazabilidad de operaciones' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'HMAC-SHA256',
      },
    },
    schemas,
  },
  security: [{ bearerAuth: [] }],
  paths,
};

export default openApiDocument;
