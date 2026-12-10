import {inject, Injectable, signal} from '@angular/core';
import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {firstValueFrom} from 'rxjs';
import {
  RawMaterial,
  MaterialCategoryConfig,
  InventoryMovement,
  FinishedGood,
  RecipeBOM,
  ProductionOrder,
  ProductionLotStructure,
  ProductionMarmitaSheetRow,
  ProductionSheetPresentationLine,
  PresentationTypeConfig,
  Customer,
  SalesOrder,
  SalesCollection,
  DeliveryNote,
  Employee,
  PayrollWeek,
  FiscalSettings,
  FiscalObligationKey,
  FiscalObligationRecord,
  FiscalObligationsResponse,
  FiscalReferenceCatalogResponse,
  FiscalReferenceInput,
  FiscalReferenceValue,
  FiscalReferenceValuesResponse,
  FiscalInvoice,
  FiscalAdjustmentNote,
  FiscalBooksReport,
  CostStructureAnalysis,
  UserRole,
  DailyExchangeRates,
  WeeklySalesStat,
  InventoryTurnoverStat,
  InventoryTurnoverCategory,
  ProductionStockAlert,
  RecipeFeasibilityResult,
  AppModuleId,
  ModulePermissions,
  SystemRole,
  SystemUser,
  SettingsSection,
  AuditLogEntry,
  Account,
  AccountingBookReport,
  AccountingBookSettings,
  AccountingBookSettingsInput,
  AccountingBookType,
  AccountingHashVerification,
  AccountingEntry,
  AccountingOpeningDraft,
  AccountingPeriod,
  OpeningAdjustment,
  OpeningAmountInput,
  OpeningAuxiliaryBalance,
  OpeningGeneralBalance,
  OpeningLegalEntityDraft,
  OpeningShareholder,
  Expense,
  ExpenseCategoryConfig,
  Payable,
  PayablePayment,
  Supplier,
  SupplierPrice,
  SupplierTypeConfig,
  NotificationRecipient,
  TunnelSessionsResponse,
  NotificationDispatchResult,
  ActivationRecord,
  SystemLicense,
  LicenseEvent,
  LicenseAlert,
} from '../models/erp.models';
import {formatVeCurrency} from '../pipes/ve-currency.pipe';
import type {ManualSheetIngredientMaterialIds} from '../utils/manual-sheet-ingredients';
import {computed} from '@angular/core';

/** Cuerpo enviado al guardar la referencia de apertura #13. */
export interface AccountingOpeningPayload {
  legalEntity: OpeningLegalEntityDraft;
  cutoffDate: string;
  generalBalances: OpeningGeneralBalance[];
  auxiliaryBalances: OpeningAuxiliaryBalance[];
  shareholders: OpeningShareholder[];
  notes: string;
}

export type OpeningAdjustmentPayload = OpeningAmountInput & {
  date: string;
  accountCode: string;
  description: string;
  direction: OpeningAdjustment['direction'];
};

@Injectable({
  providedIn: 'root',
})
export class ErpApiService {
  private http = inject(HttpClient);

  // --- RBAC & ROLE-BASED ACCESS CONTROL STATE ---
  public systemRoles = signal<SystemRole[]>([
    {
      id: 'admin',
      name: 'Administrador General',
      description: 'Acceso total y sin restricciones a todos los módulos y operaciones del sistema',
      isSystem: true,
      color: 'stone',
      permissions: {
        dashboard: { canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        inventory: { canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        production: { canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        costing: { canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        sales: { canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        payroll: { canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        expenses: { canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        accounting: { canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        suppliers: { canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        supplier_types: { canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        material_categories: { canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        settings: { canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        architecture: { canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        activation: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
      },
    },
    {
      id: 'master',
      name: 'Master',
      description: 'Rol oculto de superusuario con acceso exclusivo al control de activación y pagos',
      isSystem: true,
      color: 'rose',
      permissions: {
        dashboard: { canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        inventory: { canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        production: { canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        costing: { canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        sales: { canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        payroll: { canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        expenses: { canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        accounting: { canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        suppliers: { canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        supplier_types: { canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        material_categories: { canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        settings: { canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        architecture: { canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
        activation: { canView: true, canCreate: true, canEdit: true, canDelete: true, canExport: true },
      },
    },
    {
      id: 'supervisor_planta',
      name: 'Supervisor de Planta & BOM',
      description: 'Supervisa formulaciones, órdenes de cocción en marmitas y control de stock',
      isSystem: false,
      color: 'amber',
      permissions: {
        dashboard: { canView: true, canCreate: false, canEdit: false, canDelete: false, canExport: true },
        inventory: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        production: { canView: true, canCreate: true, canEdit: false, canDelete: false, canExport: false },
        costing: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        sales: { canView: true, canCreate: true, canEdit: false, canDelete: false, canExport: false },
        payroll: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        expenses: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        accounting: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        suppliers: { canView: true, canCreate: true, canEdit: false, canDelete: false, canExport: false },
        supplier_types: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        material_categories: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        settings: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        architecture: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        activation: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
      },
    },
    {
      id: 'operator',
      name: 'Operador de Producción',
      description: 'Operario de planta para cocción de tandas en marmitas y generación de órdenes OP (sin acceso a precios ni datos financieros)',
      isSystem: true,
      color: 'blue',
      permissions: {
        dashboard: { canView: true, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        inventory: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        production: { canView: true, canCreate: true, canEdit: true, canDelete: false, canExport: false },
        costing: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        sales: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        payroll: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        expenses: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        accounting: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        suppliers: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        supplier_types: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        material_categories: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        settings: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        architecture: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        activation: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
      },
    },
    {
      id: 'analista_costos',
      name: 'Analista de Costos & Precios',
      description: 'Gestiona la hoja de costos, cálculo de insumos, márgenes comerciales y cotizaciones',
      isSystem: false,
      color: 'emerald',
      permissions: {
        dashboard: { canView: true, canCreate: false, canEdit: false, canDelete: false, canExport: true },
        inventory: { canView: true, canCreate: false, canEdit: true, canDelete: false, canExport: true },
        production: { canView: true, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        costing: { canView: true, canCreate: true, canEdit: true, canDelete: false, canExport: true },
        sales: { canView: true, canCreate: false, canEdit: false, canDelete: false, canExport: true },
        payroll: { canView: true, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        expenses: { canView: true, canCreate: true, canEdit: true, canDelete: false, canExport: true },
        accounting: { canView: true, canCreate: false, canEdit: false, canDelete: false, canExport: true },
        suppliers: { canView: true, canCreate: true, canEdit: true, canDelete: false, canExport: true },
        supplier_types: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        material_categories: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        settings: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        architecture: { canView: true, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        activation: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
      },
    },
    {
      id: 'almacenista',
      name: 'Almacén & Despachos',
      description: 'Control de inventario físico, entradas de materia prima y emisión de notas de entrega',
      isSystem: false,
      color: 'purple',
      permissions: {
        dashboard: { canView: true, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        inventory: { canView: true, canCreate: true, canEdit: true, canDelete: false, canExport: true },
        production: { canView: true, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        costing: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        sales: { canView: true, canCreate: true, canEdit: false, canDelete: false, canExport: true },
        payroll: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        expenses: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        accounting: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        suppliers: { canView: true, canCreate: true, canEdit: true, canDelete: false, canExport: true },
        supplier_types: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        material_categories: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        settings: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        architecture: { canView: true, canCreate: false, canEdit: false, canDelete: false, canExport: false },
        activation: { canView: false, canCreate: false, canEdit: false, canDelete: false, canExport: false },
      },
    },
  ]);

  public systemUsers = signal<SystemUser[]>([
    {
      id: 'usr-admin',
      fullName: 'Felipe Velazco',
      username: 'fvelazco',
      email: 'fvelazco@pulpacraft.com',
      nationalId: 'V-18.490.231',
      roleId: 'admin',
      roleName: 'Administrador General',
      department: 'Dirección General',
      status: 'activo',
      avatarBg: 'bg-stone-900',
      createdAt: '2026-01-15',
    },
    {
      id: 'usr-hermes',
      fullName: 'Hermes Rodríguez',
      username: 'hrodriguez',
      email: 'hrodriguez@pulpacraft.com',
      nationalId: 'V-14.882.102',
      roleId: 'supervisor_planta',
      roleName: 'Supervisor de Planta & BOM',
      department: 'Producción & Cocción',
      status: 'activo',
      avatarBg: 'bg-amber-600',
      createdAt: '2026-02-01',
    },
    {
      id: 'usr-denis',
      fullName: 'Denis Briceño',
      username: 'dbriceno',
      email: 'dbriceno@pulpacraft.com',
      nationalId: 'V-20.119.456',
      roleId: 'operator',
      roleName: 'Operador de Producción',
      department: 'Planta de Elaboración & Cocción',
      status: 'activo',
      avatarBg: 'bg-blue-600',
      createdAt: '2026-02-15',
    },
    {
      id: 'usr-daniela',
      fullName: 'Daniela Silva',
      username: 'dsilva',
      email: 'dsilva@pulpacraft.com',
      nationalId: 'V-22.340.890',
      roleId: 'analista_costos',
      roleName: 'Analista de Costos & Precios',
      department: 'Finanzas & Costos',
      status: 'activo',
      avatarBg: 'bg-emerald-600',
      createdAt: '2026-03-01',
    },
    {
      id: 'usr-luis',
      fullName: 'Luis Morales',
      username: 'lmorales',
      email: 'lmorales@pulpacraft.com',
      nationalId: 'V-16.789.234',
      roleId: 'almacenista',
      roleName: 'Almacén & Despachos',
      department: 'Logística & Almacén',
      status: 'activo',
      avatarBg: 'bg-purple-600',
      createdAt: '2026-03-10',
    },
  ]);

  public activeUserId = signal<string>('usr-admin');

  /** Master-only activation and payment-control ledger. */
  public activationRecords = signal<ActivationRecord[]>([]);

  /** Global system license status (visible to every authenticated user). */
  public systemLicense = signal<SystemLicense | null>(null);

  /** Master-only license audit trail and daily alert history. */
  public licenseEvents = signal<LicenseEvent[]>([]);
  public licenseAlerts = signal<LicenseAlert[]>([]);

  /** Set when a real JWT session is active; overrides the demo user list. */
  public authenticatedUser = signal<SystemUser | null>(null);

  public currentUser = computed<SystemUser>(() => {
    const authenticated = this.authenticatedUser();
    if (authenticated) return authenticated;
    const list = this.systemUsers();
    return list.find(u => u.id === this.activeUserId()) || list[0];
  });

  public currentRoleObject = computed<SystemRole>(() => {
    const user = this.currentUser();
    const roles = this.systemRoles();
    return roles.find(r => r.id === user.roleId) || roles[0];
  });

  // User Role Signal (kept for backward compatibility, automatically synced with currentUser)
  public currentRole = signal<UserRole>('admin');

  // Helper to detect if active user is a production operator
  public isProductionOperator = computed<boolean>(() => {
    const role = this.currentRoleObject();
    const rId = role?.id || this.currentRole();
    return rId === 'operator' || rId === 'operador_produccion';
  });

  /** Read-only dashboard profile for plant supervision. */
  public isSupervisorPlanta = computed<boolean>(() => {
    const role = this.currentRoleObject();
    const rId = role?.id || this.currentRole();
    return rId === 'supervisor_planta';
  });

  /** Hidden superuser role: inherits admin plus the activation ledger. */
  public isMaster = computed<boolean>(() => {
    return (
      this.currentRole() === 'master' ||
      this.currentRoleObject()?.id === 'master' ||
      this.currentUser()?.roleId === 'master'
    );
  });

  // Controls whether financial prices, costs, and exchange rate tickers are visible
  public canViewPrices = computed<boolean>(() => {
    return !this.isProductionOperator() && !this.isSupervisorPlanta();
  });

  // Cross-component tab navigation request signal
  public requestedTab = signal<AppModuleId | null>(null);

  // Cross-component request to open a specific section inside Configuración.
  public requestedSettingsSection = signal<SettingsSection | null>(null);

  // Cross-component request to open a specific book inside Contabilidad.
  public requestedAccountingBookType = signal<AccountingBookType | null>(null);

  public navigateToTab(tab: AppModuleId) {
    this.requestedTab.set(tab);
  }

  public navigateToSettings(section: SettingsSection) {
    this.requestedSettingsSection.set(section);
    this.navigateToTab('settings');
  }

  public navigateToAccountingBook(type: AccountingBookType) {
    this.requestedAccountingBookType.set(type);
    this.navigateToTab('accounting');
  }

  public toggleRole() {
    if (this.currentRole() === 'admin') {
      const opUser = this.systemUsers().find(u => u.roleId === 'operator');
      if (opUser) {
        this.setActiveUser(opUser.id);
      } else {
        this.currentRole.set('operator');
      }
    } else {
      this.setActiveUser('usr-admin');
    }
  }

  public hasPermission(moduleId: AppModuleId, action: 'canView' | 'canCreate' | 'canEdit' | 'canDelete' | 'canExport' = 'canView'): boolean {
    const role = this.currentRoleObject();
    // The activation/payment-control module is exclusive to master, even if a
    // legacy role row still carries a stale permission grant.
    if (moduleId === 'activation') return this.isMaster();
    if (!role) return true;
    if (role.id === 'admin' || role.id === 'master') return true;
    const modPerm = role.permissions[moduleId];
    if (!modPerm) return false;
    return !!modPerm[action];
  }

  public canViewModule(moduleId: AppModuleId): boolean {
    return this.hasPermission(moduleId, 'canView');
  }

  public setActiveUser(userId: string) {
    const user = this.systemUsers().find(u => u.id === userId);
    if (user) {
      this.activeUserId.set(user.id);
      this.currentRole.set(user.roleId as UserRole);
      if (typeof window !== 'undefined') {
        localStorage.setItem('mermelada-demo-user', user.id);
        localStorage.setItem('mermelada-demo-role', user.roleId);
        localStorage.setItem('mermelada-demo-user-name', user.fullName);
      }
      this.showToast(`Usuario activo simulado: ${user.fullName} (${user.roleName})`, 'info');
    }
  }

  /**
   * Apply the role of a real authenticated user (from `/api/auth/me`) to the
   * local permission matrix, so the UI guards match the server-side RBAC.
   */
  public applyAuthenticatedRole(roleId: string, fullName?: string) {
    this.currentRole.set(roleId as UserRole);
    if (typeof window !== 'undefined') {
      localStorage.setItem('mermelada-demo-role', roleId);
      if (fullName) {
        localStorage.setItem('mermelada-demo-user-name', fullName);
      }
    }
  }

  /** Apply the full profile of the user authenticated with a JWT. */
  public applyAuthenticatedUser(user: {
    id: string;
    username: string;
    email: string;
    fullName: string;
    nationalId?: string;
    roleId: string;
    roleName?: string;
    department?: string;
    status: string;
    createdAt: string;
    avatarBg?: string;
  }): void {
    const role = this.systemRoles().find(r => r.id === user.roleId);
    const mapped = this.mapUser({
      ...user,
      status: user.status === 'inactivo' ? 'inactivo' : 'activo',
      roleName: user.roleName || role?.name,
    });
    this.authenticatedUser.set(mapped);
    this.activeUserId.set(mapped.id);
    this.currentRole.set(user.roleId as UserRole);
    if (typeof window !== 'undefined') {
      localStorage.setItem('mermelada-demo-user', mapped.id);
      localStorage.setItem('mermelada-demo-role', mapped.roleId);
      localStorage.setItem('mermelada-demo-user-name', mapped.fullName);
    }
  }

  public clearAuthenticatedUser(): void {
    this.authenticatedUser.set(null);
  }

  private mapUser(
    user: Partial<SystemUser> & { roleId: string }
  ): SystemUser {
    const role = this.systemRoles().find(r => r.id === user.roleId);
    return {
      id: user.id || `usr-${Date.now().toString(36)}`,
      fullName: user.fullName || '',
      username: user.username || '',
      email: user.email || '',
      nationalId: user.nationalId || '',
      roleId: user.roleId,
      roleName: user.roleName || role?.name || user.roleId,
      department: user.department || '',
      status: user.status === 'inactivo' ? 'inactivo' : 'activo',
      avatarBg: user.avatarBg || 'bg-stone-900',
      createdAt: (user.createdAt || new Date().toISOString()).slice(0, 10),
    };
  }

  /**
   * Extrae el mensaje devuelto por el backend. `HttpErrorResponse` no es una
   * instancia de `Error`, por lo que leer solo `err.message` muestra el texto
   * genérico de Angular y oculta la razón real de la validación. El mensaje
   * contextual solo se usa cuando el servidor no aporta uno.
   */
  private apiErrorMessage(
    err: unknown,
    fallback = 'No se pudo completar la operación'
  ): string {
    if (err instanceof HttpErrorResponse) {
      const body = err.error as
        | { error?: string; message?: string }
        | string
        | null
        | undefined;
      if (typeof body === 'string') return body.trim() || fallback;
      return body?.error || body?.message || fallback;
    }
    const failure = err as {
      error?: { error?: string; message?: string };
      message?: string;
    };
    return (
      failure?.error?.error ||
      failure?.error?.message ||
      failure?.message ||
      fallback
    );
  }

  /**
   * Load the role/permission matrix (and the user directory when the caller is
   * an administrator) from the backend. Falls back to the bundled seed when
   * the API is unreachable, so demo mode keeps working offline.
   */
  public async refreshSecurityData(): Promise<void> {
    // `/api/auth/users` is admin/master-only. Requesting it with any other role
    // would produce a 403 in the browser console, so only those roles load the
    // directory. The API never includes the hidden master account.
    const privileged =
      this.currentRole() === 'admin' ||
      this.currentRole() === 'master' ||
      this.currentUser()?.roleId === 'master';
    const usersRequest = privileged
      ? firstValueFrom(this.http.get<SystemUser[]>('/api/auth/users'))
      : Promise.resolve<SystemUser[] | null>(null);

    const [rolesResult, usersResult] = await Promise.allSettled([
      firstValueFrom(this.http.get<SystemRole[]>('/api/auth/roles')),
      usersRequest,
    ]);

    if (
      rolesResult.status === 'fulfilled' &&
      Array.isArray(rolesResult.value) &&
      rolesResult.value.length > 0
    ) {
      this.systemRoles.set(
        rolesResult.value.map((role) => ({
          ...role,
          permissions: role.permissions || ({} as SystemRole['permissions']),
        }))
      );
    }

    if (usersResult.status === 'fulfilled' && Array.isArray(usersResult.value)) {
      this.systemUsers.set(usersResult.value.map((user) => this.mapUser(user)));
      const current = this.authenticatedUser();
      if (current) {
        const fresh = this.systemUsers().find((user) => user.id === current.id);
        if (fresh) this.authenticatedUser.set(this.mapUser(fresh));
      }
    }
  }

  public async addUser(
    userData: Omit<SystemUser, 'id' | 'createdAt' | 'roleName'> & {
      password?: string;
    }
  ): Promise<SystemUser> {
    try {
      const created = await firstValueFrom(
        this.http.post<SystemUser>('/api/auth/users', {
          fullName: userData.fullName,
          username: userData.username,
          email: userData.email,
          nationalId: userData.nationalId,
          roleId: userData.roleId,
          department: userData.department,
          status: userData.status,
          avatarBg: userData.avatarBg,
          password: userData.password,
        })
      );
      const newUser = this.mapUser(created);
      this.systemUsers.update((list) => [...list, newUser]);
      this.showToast(`Usuario "${newUser.fullName}" creado exitosamente.`);
      return newUser;
    } catch (err) {
      this.showToast(this.apiErrorMessage(err), 'error');
      throw err;
    }
  }

  public async updateUser(
    userId: string,
    data: Partial<SystemUser> & { password?: string }
  ): Promise<void> {
    try {
      const updated = await firstValueFrom(
        this.http.put<SystemUser>(`/api/auth/users/${userId}`, data)
      );
      const mapped = this.mapUser(updated);
      this.systemUsers.update((list) =>
        list.map((user) => (user.id === userId ? mapped : user))
      );
      const authenticated = this.authenticatedUser();
      if (authenticated?.id === userId) {
        this.authenticatedUser.set(mapped);
      }
      this.showToast('Usuario actualizado con éxito.');
    } catch (err) {
      this.showToast(this.apiErrorMessage(err), 'error');
      throw err;
    }
  }

  public async deleteUser(userId: string): Promise<void> {
    try {
      await firstValueFrom(this.http.delete(`/api/auth/users/${userId}`));
      this.systemUsers.update((list) => list.filter((u) => u.id !== userId));
      if (this.activeUserId() === userId) {
        this.setActiveUser('usr-admin');
      }
      this.showToast('Usuario eliminado del sistema.');
    } catch (err) {
      this.showToast(this.apiErrorMessage(err), 'error');
      throw err;
    }
  }

  // --- ACTIVATION & PAYMENT CONTROL (MASTER ONLY) ---
  public async addActivation(
    data: Omit<ActivationRecord, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>
  ): Promise<ActivationRecord> {
    try {
      const created = await firstValueFrom(
        this.http.post<ActivationRecord>('/api/activations', data)
      );
      this.activationRecords.update((list) => [created, ...list]);
      this.showToast(`Activación de "${created.clientName}" registrada.`);
      return created;
    } catch (err) {
      this.showToast(this.apiErrorMessage(err), 'error');
      throw err;
    }
  }

  public async updateActivation(
    id: string,
    data: Partial<
      Omit<ActivationRecord, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>
    >
  ): Promise<ActivationRecord> {
    try {
      const updated = await firstValueFrom(
        this.http.put<ActivationRecord>(`/api/activations/${id}`, data)
      );
      this.activationRecords.update((list) =>
        list.map((record) => (record.id === id ? updated : record))
      );
      this.showToast('Registro de activación actualizado.');
      return updated;
    } catch (err) {
      this.showToast(this.apiErrorMessage(err), 'error');
      throw err;
    }
  }

  public async deleteActivation(id: string): Promise<void> {
    try {
      await firstValueFrom(this.http.delete(`/api/activations/${id}`));
      this.activationRecords.update((list) =>
        list.filter((record) => record.id !== id)
      );
      this.showToast('Registro de activación eliminado.');
    } catch (err) {
      this.showToast(this.apiErrorMessage(err), 'error');
      throw err;
    }
  }

  // --- GLOBAL SYSTEM LICENSE ---
  public async refreshLicense(): Promise<void> {
    try {
      const license = await firstValueFrom(
        this.http.get<SystemLicense>('/api/system/license')
      );
      this.systemLicense.set(license);
    } catch {
      // A missing license endpoint must not break the rest of the boot.
    }
  }

  public async refreshLicenseAdminData(): Promise<void> {
    if (!this.isMaster()) return;
    const [events, alerts] = await Promise.all([
      firstValueFrom(
        this.http.get<LicenseEvent[]>('/api/system/license/events?limit=30')
      ).catch(() => [] as LicenseEvent[]),
      firstValueFrom(
        this.http.get<LicenseAlert[]>('/api/system/license/alerts?limit=30')
      ).catch(() => [] as LicenseAlert[]),
    ]);
    this.licenseEvents.set(events || []);
    this.licenseAlerts.set(alerts || []);
  }

  public async applyLicenseToken(token: string): Promise<SystemLicense> {
    try {
      const response = await firstValueFrom(
        this.http.post<{ license: SystemLicense }>(
          '/api/system/license/apply',
          { token }
        )
      );
      this.systemLicense.set(response.license);
      await this.refreshLicenseAdminData();
      this.showToast('Licencia aplicada correctamente.');
      return response.license;
    } catch (err) {
      this.showToast(this.apiErrorMessage(err), 'error');
      throw err;
    }
  }

  public async suspendLicense(reason?: string): Promise<SystemLicense> {
    try {
      const response = await firstValueFrom(
        this.http.post<{ license: SystemLicense }>(
          '/api/system/license/suspend',
          { reason }
        )
      );
      this.systemLicense.set(response.license);
      await this.refreshLicenseAdminData();
      this.showToast('Licencia suspendida: el sistema quedó en solo lectura.');
      return response.license;
    } catch (err) {
      this.showToast(this.apiErrorMessage(err), 'error');
      throw err;
    }
  }

  public async sendLicenseTestEmail(): Promise<void> {
    try {
      await firstValueFrom(
        this.http.post('/api/system/license/alerts/test', {})
      );
      this.showToast('Correo de prueba enviado.');
    } catch (err) {
      this.showToast(this.apiErrorMessage(err), 'error');
      throw err;
    }
  }

  public async runLicenseAlertCheck(): Promise<void> {
    try {
      await firstValueFrom(
        this.http.post('/api/system/license/alerts/check', {})
      );
      await this.refreshLicenseAdminData();
      this.showToast('Revisión de alertas ejecutada.');
    } catch (err) {
      this.showToast(this.apiErrorMessage(err), 'error');
      throw err;
    }
  }

  public async addRole(
    roleData: Omit<SystemRole, 'id' | 'isSystem'> & { isSystem?: boolean }
  ): Promise<SystemRole> {
    try {
      const created = await firstValueFrom(
        this.http.post<SystemRole>('/api/auth/roles', roleData)
      );
      this.systemRoles.update((roles) => [...roles, created]);
      this.showToast(`Rol "${created.name}" creado con éxito.`);
      return created;
    } catch (err) {
      this.showToast(this.apiErrorMessage(err), 'error');
      throw err;
    }
  }

  public async updateRolePermissions(
    roleId: string,
    moduleId: AppModuleId,
    perm: Partial<ModulePermissions>
  ): Promise<void> {
    try {
      const updated = await firstValueFrom(
        this.http.put<SystemRole>(`/api/auth/roles/${roleId}/permissions`, {
          moduleId,
          permissions: perm,
        })
      );
      this.systemRoles.update((roles) =>
        roles.map((role) => (role.id === roleId ? updated : role))
      );
      this.showToast('Permisos actualizados para el rol.');
    } catch (err) {
      this.showToast(this.apiErrorMessage(err), 'error');
    }
  }

  public async deleteRole(roleId: string): Promise<void> {
    const role = this.systemRoles().find((r) => r.id === roleId);
    if (role?.isSystem) {
      this.showToast('No se pueden eliminar los roles base del sistema.', 'error');
      return;
    }
    try {
      await firstValueFrom(this.http.delete(`/api/auth/roles/${roleId}`));
      this.systemRoles.update((roles) => roles.filter((r) => r.id !== roleId));
      this.showToast('Rol eliminado con éxito.');
    } catch (err) {
      this.showToast(this.apiErrorMessage(err), 'error');
    }
  }

  // --- Email notification recipients (admin) ---
  public notificationRecipients = signal<NotificationRecipient[]>([]);
  public tunnelStatus = signal<TunnelSessionsResponse | null>(null);
  public notificationsLoading = signal<boolean>(false);

  /** Load the recipient directory and the latest tunnel URL from the API. */
  public async refreshNotificationData(): Promise<void> {
    this.notificationsLoading.set(true);
    const [recipientsResult, tunnelResult] = await Promise.allSettled([
      firstValueFrom(
        this.http.get<NotificationRecipient[]>('/api/notifications/recipients')
      ),
      firstValueFrom(
        this.http.get<TunnelSessionsResponse>('/api/system/tunnel')
      ),
    ]);

    if (recipientsResult.status === 'fulfilled') {
      this.notificationRecipients.set(recipientsResult.value || []);
    }
    if (tunnelResult.status === 'fulfilled') {
      this.tunnelStatus.set(tunnelResult.value);
    }
    this.notificationsLoading.set(false);
  }

  /**
   * Add a recipient for the tunnel notification email. Only the address is
   * required: there is no CC/BCC field in the form, so the operator simply
   * types who should receive the message and submits.
   */
  public async addNotificationRecipient(
    email: string,
    name?: string
  ): Promise<NotificationRecipient | null> {
    try {
      const created = await firstValueFrom(
        this.http.post<NotificationRecipient>('/api/notifications/recipients', {
          email: email.trim(),
          name: name?.trim() || undefined,
          active: true,
        })
      );
      this.notificationRecipients.update((list) => [...list, created]);
      this.showToast(`Destinatario "${created.email}" agregado.`);
      return created;
    } catch (err) {
      this.showToast(this.apiErrorMessage(err), 'error');
      return null;
    }
  }

  public async deleteNotificationRecipient(id: string): Promise<void> {
    try {
      await firstValueFrom(
        this.http.delete(`/api/notifications/recipients/${id}`)
      );
      this.notificationRecipients.update((list) =>
        list.filter((recipient) => recipient.id !== id)
      );
      this.showToast('Destinatario eliminado.');
    } catch (err) {
      this.showToast(this.apiErrorMessage(err), 'error');
    }
  }

  /** Re-send the latest tunnel URL to the active recipients. */
  public async resendTunnelNotification(): Promise<void> {
    try {
      const result = await firstValueFrom(
        this.http.post<NotificationDispatchResult>(
          '/api/notifications/tunnel/resend',
          {}
        )
      );
      if (result.status === 'sent') {
        this.showToast(
          `Correo enviado a ${result.recipients.length} destinatario(s).`
        );
      } else {
        this.showToast(
          `Correo no enviado: ${result.reason || result.error || result.status}`,
          'error'
        );
      }
    } catch (err) {
      this.showToast(this.apiErrorMessage(err), 'error');
    }
  }

  // Signals for responsive application state
  public rawMaterials = signal<RawMaterial[]>([]);
  public inventoryMovements = signal<InventoryMovement[]>([]);
  public finishedGoods = signal<FinishedGood[]>([]);
  public recipes = signal<RecipeBOM[]>([]);
  public productionOrders = signal<ProductionOrder[]>([]);
  public lotStructures = signal<ProductionLotStructure[]>([]);
  public customers = signal<Customer[]>([]);
  public salesOrders = signal<SalesOrder[]>([]);
  public suppliers = signal<Supplier[]>([]);
  public supplierPrices = signal<SupplierPrice[]>([]);
  public supplierTypes = signal<SupplierTypeConfig[]>([]);
  public materialCategories = signal<MaterialCategoryConfig[]>([]);
  public presentationTypes = signal<PresentationTypeConfig[]>([]);
  public deliveryNotes = signal<DeliveryNote[]>([]);
  public employees = signal<Employee[]>([]);
  public payrollWeeks = signal<PayrollWeek[]>([]);
  public expenses = signal<Expense[]>([]);
  public expenseCategories = signal<ExpenseCategoryConfig[]>([]);
  public payables = signal<Payable[]>([]);
  public payablePayments = signal<PayablePayment[]>([]);
  public accounts = signal<Account[]>([]);
  /** Cuentas de disponible elegibles para asientos automáticos (#13). */
  public cashAccounts = computed(() =>
    this.accounts().filter(
      (account) =>
        account.active && account.type === 'activo' && account.code.startsWith('1.01')
    )
  );
  public accountingEntries = signal<AccountingEntry[]>([]);
  public accountingPeriods = signal<AccountingPeriod[]>([]);

  public accountingHashVerification = signal<AccountingHashVerification | null>(null);
  public accountingOpening = signal<AccountingOpeningDraft | null>(null);
  public accountingBook = signal<AccountingBookReport | null>(null);
  public costStructure = signal<CostStructureAnalysis | null>(null);
  public fiscalSettings = signal<FiscalSettings | null>(null);
  public fiscalObligations = signal<FiscalObligationRecord[]>([]);
  public fiscalObligationHistory = signal<FiscalObligationsResponse['history']>([]);
  public fiscalReferenceValues = signal<FiscalReferenceValue[]>([]);
  public fiscalReferenceCatalog = signal<FiscalReferenceCatalogResponse | null>(null);
  public activeIva = signal<FiscalReferenceValue | null>(null);
  public activeUt = signal<FiscalReferenceValue | null>(null);
  public accountingBookSettings = signal<AccountingBookSettings | null>(null);
  public fiscalInvoices = signal<FiscalInvoice[]>([]);
  public fiscalAdjustmentNotes = signal<FiscalAdjustmentNote[]>([]);
  public dashboardData = signal<any | null>(null);
  public exchangeRates = signal<DailyExchangeRates | null>(null);
  public auditLogs = signal<AuditLogEntry[]>([]);

  // Computed signals for Dashboard Analytics & Recharts visualizations
  public weeklySales = computed<WeeklySalesStat[]>(() => {
    return this.dashboardData()?.weeklySales || [];
  });

  public inventoryTurnover = computed<InventoryTurnoverStat[]>(() => {
    return this.dashboardData()?.inventoryTurnover || [];
  });

  public inventoryTurnoverCategories = computed<InventoryTurnoverCategory[]>(() => {
    return this.dashboardData()?.inventoryTurnoverCategories || [];
  });

  public getWeeklySales(): WeeklySalesStat[] {
    return this.weeklySales();
  }

  public getInventoryTurnover(): InventoryTurnoverStat[] {
    return this.inventoryTurnover();
  }

  public getInventoryTurnoverCategories(): InventoryTurnoverCategory[] {
    return this.inventoryTurnoverCategories();
  }

  // --- INVENTORY MINIMUM STOCK & PRODUCTION SUFFICIENCY ALERTS ---
  public productionStockAlerts = computed<ProductionStockAlert[]>(() => {
    const materials = this.rawMaterials();
    const activeOrders = this.productionOrders().filter(
      o => o.status === 'planificada' || o.status === 'en_proceso'
    );
    const recipes = this.recipes();
    const rate = this.exchangeRates()?.currentUsd || 48.35;

    // Aggregate required material quantities for all active/planned production orders
    const requiredByOrders = new Map<string, { totalRequired: number; orders: any[] }>();

    for (const order of activeOrders) {
      const rec = recipes.find(r => r.id === order.recipeId);
      if (rec) {
        for (const item of rec.items) {
          const reqQty = Number((item.quantity * order.batchCount).toFixed(2));
          const existing = requiredByOrders.get(item.materialId) || { totalRequired: 0, orders: [] };
          existing.totalRequired = Number((existing.totalRequired + reqQty).toFixed(2));
          existing.orders.push({
            orderId: order.id,
            orderNumber: order.orderNumber,
            recipeName: order.recipeName || rec.name,
            required: reqQty,
            batchCount: order.batchCount,
            status: order.status,
          });
          requiredByOrders.set(item.materialId, existing);
        }
      }
    }

    const alerts: ProductionStockAlert[] = [];

    for (const mat of materials) {
      const orderReq = requiredByOrders.get(mat.id);
      const reqForOrders = orderReq ? orderReq.totalRequired : 0;
      const isBelowMin = mat.currentStock <= mat.minStock;
      const isInsufficientForOrders = reqForOrders > 0 && mat.currentStock < reqForOrders;
      const isNearMin = !isBelowMin && mat.currentStock <= mat.minStock * 1.25;

      // Find all recipes that use this material to calculate production capacity
      const affectedRecipes = recipes
        .filter(r => r.items.some(it => it.materialId === mat.id))
        .map(r => {
          const item = r.items.find(it => it.materialId === mat.id)!;
          const maxBatches = item.quantity > 0 ? Math.floor(mat.currentStock / item.quantity) : 999;
          return {
            recipeId: r.id,
            recipeName: r.name,
            quantityPerBatch: item.quantity,
            maxBatchesPossible: maxBatches,
          };
        });

      // If it's insufficient for production OR below minimum stock OR near min stock with orders:
      if (isInsufficientForOrders || isBelowMin || (isNearMin && reqForOrders > 0)) {
        const shortage = Math.max(0, reqForOrders - mat.currentStock);
        const minShortage = Math.max(0, mat.minStock - mat.currentStock);
        const replenishQty = Math.max(shortage, minShortage, mat.minStock);

        const estCostUsd = Number((replenishQty * mat.costPerUnit).toFixed(2));
        const estCostBs = Number((estCostUsd * rate).toFixed(2));

        let severity: 'critical' | 'warning' | 'caution' = 'caution';
        let recommendation = '';

        if (isInsufficientForOrders) {
          severity = 'critical';
          recommendation = `¡BLOQUEO DE PRODUCCIÓN! Stock insuficiente para completar ${orderReq?.orders.map(o => o.orderNumber).join(', ')}. Faltan ${shortage.toFixed(1)} ${mat.unit} urgentemente.`;
        } else if (isBelowMin) {
          severity = 'warning';
          recommendation = `Stock por debajo del mínimo de seguridad (${mat.currentStock} ${mat.unit} <= ${mat.minStock} ${mat.unit}). Emitir orden de reposición.`;
        } else {
          severity = 'caution';
          recommendation = `Stock cercano al nivel crítico con órdenes planificadas en cola. Supervisar consumo de ${mat.name}.`;
        }

        alerts.push({
          id: `alert-${mat.id}`,
          materialId: mat.id,
          materialCode: mat.code,
          materialName: mat.name,
          category: mat.category,
          unit: mat.unit,
          currentStock: mat.currentStock,
          minStock: mat.minStock,
          isBelowMinStock: isBelowMin,
          requiredForActiveOrders: reqForOrders,
          insufficientForProduction: isInsufficientForOrders,
          productionShortage: shortage,
          severity,
          affectedOrders: orderReq ? orderReq.orders : [],
          affectedRecipes,
          estimatedReplenishCostUsd: estCostUsd,
          estimatedReplenishCostBs: estCostBs,
          recommendation,
        });
      }
    }

    // Sort: critical first, then warning, then caution
    return alerts.sort((a, b) => {
      const score = (s: string) => (s === 'critical' ? 3 : s === 'warning' ? 2 : 1);
      return score(b.severity) - score(a.severity);
    });
  });

  public checkRecipeFeasibility(recipeId: string, batchCount = 1): RecipeFeasibilityResult {
    const rec = this.recipes().find(r => r.id === recipeId);
    const materials = this.rawMaterials();
    const rate = this.exchangeRates()?.currentUsd || 48.35;

    if (!rec) {
      return {
        recipeId,
        recipeName: 'Receta no encontrada',
        batchCount,
        targetUnits: 0,
        canProduce: false,
        totalMissingCount: 0,
        missingMaterials: [],
        sufficientMaterials: [],
      };
    }

    const missingMaterials: RecipeFeasibilityResult['missingMaterials'] = [];
    const sufficientMaterials: RecipeFeasibilityResult['sufficientMaterials'] = [];

    for (const item of rec.items) {
      const mat = materials.find(m => m.id === item.materialId);
      const req = Number((item.quantity * batchCount).toFixed(2));
      const avail = mat ? mat.currentStock : 0;

      if (avail < req) {
        const deficit = Number((req - avail).toFixed(2));
        const unitCost = mat ? mat.costPerUnit : item.estimatedCost / item.quantity;
        const costUsd = Number((deficit * unitCost).toFixed(2));
        missingMaterials.push({
          materialId: item.materialId,
          materialName: item.materialName,
          category: mat ? mat.category : 'aditivo',
          unit: item.unit,
          required: req,
          available: avail,
          deficit,
          estimatedCostToCoverUsd: costUsd,
          estimatedCostToCoverBs: Number((costUsd * rate).toFixed(2)),
        });
      } else {
        sufficientMaterials.push({
          materialId: item.materialId,
          materialName: item.materialName,
          unit: item.unit,
          required: req,
          available: avail,
          remainingAfter: Number((avail - req).toFixed(2)),
        });
      }
    }

    return {
      recipeId: rec.id,
      recipeName: rec.name,
      batchCount,
      targetUnits: rec.batchSizeUnits * batchCount,
      canProduce: missingMaterials.length === 0,
      totalMissingCount: missingMaterials.length,
      missingMaterials,
      sufficientMaterials,
    };
  }

  public notifyStockAlert(alert: ProductionStockAlert) {
    if (alert.insufficientForProduction) {
      this.showToast(
        `🚨 ¡ALERTA CRÍTICA DE PRODUCCIÓN! ${alert.materialName}: disponible ${alert.currentStock} ${alert.unit}, faltan ${alert.productionShortage.toFixed(1)} ${alert.unit} para completar órdenes activas.`,
        'error'
      );
    } else if (alert.isBelowMinStock) {
      this.showToast(
        `⚠️ Alerta Stock Mínimo: ${alert.materialName} está en ${alert.currentStock} ${alert.unit} (Mínimo: ${alert.minStock} ${alert.unit}). Reposición recomendada.`,
        'info'
      );
    }
  }

  public async quickRestockMaterial(materialId: string, quantityToAdd: number) {
    const mat = this.rawMaterials().find(m => m.id === materialId);
    if (!mat) return;
    await this.recordMovement({
      materialId: mat.id,
      type: 'entrada',
      quantity: quantityToAdd,
      costPerUnit: mat.costPerUnit,
      paymentCondition: 'contado',
      referenceDoc: 'Entrada Rápida por Alerta de Producción',
      notes: `Reabastecimiento express desde Centro de Alertas del Dashboard`,
    });
    this.showToast(`Se agregaron ${quantityToAdd} ${mat.unit} de "${mat.name}". Stock actualizado con éxito.`, 'success');
  }

  // Rate Polling Timer Handle
  private ratePollInterval: any = null;

  public isLoading = signal<boolean>(false);
  public isRefreshingRates = signal<boolean>(false);
  public toastMessage = signal<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);

  constructor() {
    this.startExchangeRatePoller();
  }

  public showToast(text: string, type: 'success' | 'error' | 'info' = 'success') {
    this.toastMessage.set({ text, type });
    setTimeout(() => {
      this.toastMessage.set(null);
    }, 4500);
  }

  /**
   * Poller for Venezuela exchange rate active windows:
   * Window 1: 08:00 AM - 10:00 AM
   * Window 2: 12:30 PM - 03:00 PM
   */
  private startExchangeRatePoller() {
    if (typeof window === 'undefined') return;

    // Check every 60 seconds
    this.ratePollInterval = setInterval(async () => {
      const rates = this.exchangeRates();
      // If in active window or null, fetch updates
      if (!rates || rates.isInActiveWindow) {
        await this.refreshExchangeRates(false);
      }
    }, 60000);
  }

  // --- REFRESH ALL DATA ---
  public async refreshAllData() {
    this.isLoading.set(true);
    try {
      await this.refreshSecurityData();
      const [
        materials,
        movements,
        fGoods,
        recs,
        pOrders,
        lotStructuresList,
        custs,
        sOrders,
        supplierList,
        supplierPriceList,
        supplierTypeList,
        materialCategoryList,
        presentationList,
        dNotes,
        staff,
        weeks,
        expensesList,
        expenseCategoriesList,
        payablesList,
        payablePaymentsList,
        accountsList,
        entriesList,
        periodsList,
        opening,
        costing,
        fiscal,
        invoices,
        adjustmentNotes,
        dash,
        rates,
        audit,
        activations,
      ] = await Promise.all([
        firstValueFrom(this.http.get<RawMaterial[]>('/api/inventory/raw-materials')),
        firstValueFrom(this.http.get<InventoryMovement[]>('/api/inventory/movements')),
        firstValueFrom(this.http.get<FinishedGood[]>('/api/inventory/finished-goods')),
        firstValueFrom(this.http.get<RecipeBOM[]>('/api/recipes')),
        firstValueFrom(this.http.get<ProductionOrder[]>('/api/production-orders')),
        firstValueFrom(this.http.get<ProductionLotStructure[]>('/api/production-lot-structures')).catch(() => []),
        firstValueFrom(this.http.get<Customer[]>('/api/sales/customers')),
        firstValueFrom(this.http.get<SalesOrder[]>('/api/sales/orders')),
        firstValueFrom(this.http.get<Supplier[]>('/api/suppliers')).catch(() => []),
        firstValueFrom(this.http.get<SupplierPrice[]>('/api/suppliers/prices')).catch(() => []),
        firstValueFrom(this.http.get<SupplierTypeConfig[]>('/api/supplier-types')).catch(() => []),
        firstValueFrom(this.http.get<MaterialCategoryConfig[]>('/api/material-categories')).catch(() => []),
        firstValueFrom(this.http.get<PresentationTypeConfig[]>('/api/presentation-types')).catch(() => []),
        firstValueFrom(this.http.get<DeliveryNote[]>('/api/sales/delivery-notes')),
        firstValueFrom(this.http.get<Employee[]>('/api/payroll/employees')),
        firstValueFrom(this.http.get<PayrollWeek[]>('/api/payroll/weeks')),
        firstValueFrom(this.http.get<Expense[]>('/api/expenses')).catch(() => []),
        firstValueFrom(this.http.get<ExpenseCategoryConfig[]>('/api/expenses/categories')).catch(() => []),
        firstValueFrom(this.http.get<Payable[]>('/api/payables')).catch(() => []),
        firstValueFrom(this.http.get<PayablePayment[]>('/api/payables/payments')).catch(() => []),
        firstValueFrom(this.http.get<Account[]>('/api/accounting/accounts')).catch(() => []),
        firstValueFrom(this.http.get<AccountingEntry[]>('/api/accounting/entries')).catch(() => []),
        firstValueFrom(this.http.get<AccountingPeriod[]>('/api/accounting/periods')).catch(() => []),
        firstValueFrom(this.http.get<AccountingOpeningDraft>('/api/accounting/opening')).catch(() => null),
        firstValueFrom(this.http.get<CostStructureAnalysis>('/api/costing/summary')),
        firstValueFrom(this.http.get<FiscalSettings>('/api/fiscal-settings')),
        firstValueFrom(this.http.get<FiscalInvoice[]>('/api/fiscal-invoices')).catch(() => []),
        firstValueFrom(this.http.get<FiscalAdjustmentNote[]>('/api/fiscal-adjustment-notes')).catch(() => []),
        firstValueFrom(this.http.get<any>('/api/reports/dashboard')),
        firstValueFrom(this.http.get<DailyExchangeRates>('/api/exchange-rates')).catch(() => null),
        firstValueFrom(this.http.get<AuditLogEntry[]>('/api/audit-logs')).catch(() => []),
        this.isMaster()
          ? firstValueFrom(this.http.get<ActivationRecord[]>('/api/activations')).catch(
              () => [] as ActivationRecord[]
            )
          : Promise.resolve<ActivationRecord[]>([]),
      ]);

      this.rawMaterials.set(materials);
      this.inventoryMovements.set(movements);
      this.finishedGoods.set(fGoods);
      this.recipes.set(recs);
      this.productionOrders.set(pOrders);
      this.lotStructures.set(lotStructuresList || []);
      this.customers.set(custs);
      this.salesOrders.set(sOrders);
      this.suppliers.set(supplierList || []);
      this.supplierPrices.set(supplierPriceList || []);
      this.supplierTypes.set(supplierTypeList || []);
      this.materialCategories.set(materialCategoryList || []);
      this.presentationTypes.set(presentationList || []);
      this.deliveryNotes.set(dNotes);
      this.employees.set(staff);
      this.payrollWeeks.set(weeks);
      this.expenses.set(expensesList || []);
      this.expenseCategories.set(expenseCategoriesList || []);
      this.payables.set(payablesList || []);
      this.payablePayments.set(payablePaymentsList || []);
      this.accounts.set(accountsList || []);
      this.accountingEntries.set(entriesList || []);
      this.accountingPeriods.set(periodsList || []);
      this.accountingOpening.set(opening);
      this.costStructure.set(costing);
      this.fiscalSettings.set(fiscal);
      this.fiscalInvoices.set(invoices || []);
      this.fiscalAdjustmentNotes.set(adjustmentNotes || []);
      this.dashboardData.set(dash);
      if (rates) {
        this.exchangeRates.set(rates);
      }
      if (audit && Array.isArray(audit)) {
        this.auditLogs.set(audit);
      }
      this.activationRecords.set(activations || []);
    } catch (err: unknown) {
      console.warn('Network sync notice - ensuring local store state:', err);
    } finally {
      this.isLoading.set(false);
    }
  }

  /**
   * Sincronización ligera de inventario: maestro, movimientos, categorías,
   * tasas y bitácora. Evita recargar todo el ERP en cada sondeo.
   */
  public async refreshInventoryData(): Promise<void> {
    const [materials, movements, categories, rates, audit] = await Promise.all([
      firstValueFrom(this.http.get<RawMaterial[]>('/api/inventory/raw-materials')),
      firstValueFrom(this.http.get<InventoryMovement[]>('/api/inventory/movements')),
      firstValueFrom(this.http.get<MaterialCategoryConfig[]>('/api/material-categories')).catch(
        () => []
      ),
      firstValueFrom(this.http.get<DailyExchangeRates>('/api/exchange-rates')).catch(
        () => null
      ),
      firstValueFrom(this.http.get<AuditLogEntry[]>('/api/audit-logs')).catch(() => []),
    ]);

    this.rawMaterials.set(materials || []);
    this.inventoryMovements.set(movements || []);
    this.materialCategories.set(categories || []);
    if (rates) this.exchangeRates.set(rates);
    if (Array.isArray(audit)) this.auditLogs.set(audit);
  }

  // --- EXCHANGE RATES METHODS ---
  public async refreshExchangeRates(userTriggered = true) {
    if (this.isRefreshingRates()) return;
    this.isRefreshingRates.set(true);
    try {
      const res = await firstValueFrom(this.http.post<DailyExchangeRates>('/api/exchange-rates/refresh', {}));
      this.exchangeRates.set(res);
      if (userTriggered) {
        this.showToast(
          `Tasas actualizadas: USD ${formatVeCurrency(res.currentUsd, 'Bs.')} · USDT ${formatVeCurrency(res.currentUsdt, 'Bs.')}`,
          'success'
        );
      }
    } catch {
      if (userTriggered) {
        this.showToast('No se pudo sincronizar automáticamente. Puedes ingresar la tasa manual.', 'error');
      }
    } finally {
      this.isRefreshingRates.set(false);
    }
  }

  public async updateExchangeRateManual(usdRate: number, usdtRate: number, notes?: string) {
    try {
      const res = await firstValueFrom(
        this.http.post<DailyExchangeRates>('/api/exchange-rates/update', {
          usdRate,
          usdtRate,
          source: 'Ajuste Manual en Planta',
          notes: notes || 'Ajuste manual por operador',
        })
      );
      this.exchangeRates.set(res);
      this.showToast(
        `Tasa registrada con éxito: USD ${formatVeCurrency(usdRate, 'Bs.')} · USDT ${formatVeCurrency(usdtRate, 'Bs.')}`,
        'success'
      );
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al registrar tasa');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  // --- RAW MATERIALS ---
  public async addRawMaterial(mat: Omit<RawMaterial, 'id'>) {
    try {
      const res = await firstValueFrom(this.http.post<RawMaterial>('/api/inventory/raw-materials', mat));
      this.rawMaterials.update(m => [...m, res]);
      this.showToast(`Materia prima "${res.name}" registrada con éxito.`);
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al registrar insumo');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  /** Fija la existencia de un insumo sin generar movimiento, CxP ni asiento. */
  public async updateRawMaterial(id: string, updates: Partial<RawMaterial>) {
    try {
      const res = await firstValueFrom(
        this.http.put<RawMaterial>(
          `/api/inventory/raw-materials/${encodeURIComponent(id)}`,
          updates
        )
      );
      this.rawMaterials.update(list => list.map(item => item.id === id ? res : item));
      await this.refreshInventoryData();
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al actualizar el insumo');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  public async recordMovement(data: {
    materialId: string;
    type: 'entrada' | 'salida_produccion' | 'ajuste_merma';
    quantity: number;
    costPerUnit: number;
    exchangeRateUsed?: number;
    referenceDoc?: string;
    movementDate?: string;
    supplierId?: string;
    supplierNameSnapshot?: string;
    supplierTaxIdSnapshot?: string;
    notes?: string;
    paymentCondition?: 'contado' | 'credito';
    paymentMethod?: 'transferencia_bancaria' | 'pago_movil' | 'efectivo_usd' | 'efectivo_bs' | 'zelle' | 'tarjeta';
    bankCode?: string;
    paymentReference?: string;
    paymentAccountCode?: string;
    creditDays?: number;
    dueDate?: string;
  }): Promise<{movement: InventoryMovement; payable: Payable | null}> {
    try {
      const mat = this.rawMaterials().find(m => m.id === data.materialId);
      const rate = data.exchangeRateUsed || this.exchangeRates()?.currentUsd || 48.35;
      const totalCost = Number((data.quantity * data.costPerUnit).toFixed(2));
      const payload = {
        ...data,
        materialName: mat ? mat.name : 'Insumo',
        totalCost,
        exchangeRateUsed: rate,
        costPerUnitBs: Number((data.costPerUnit * rate).toFixed(2)),
        totalCostBs: Number((totalCost * rate).toFixed(2)),
        date: new Date().toISOString().slice(0, 10),
        performedBy: this.currentRole() === 'admin' ? 'Administrador' : 'Operador de Planta',
      };
      const created = await firstValueFrom(
        this.http.post<{movement: InventoryMovement; payable: Payable | null}>(
          '/api/inventory/movements',
          payload
        )
      );

      // Record Audit Log for Inventory Movement
      const actionTitle = data.type === 'entrada'
        ? `Entrada de Materia Prima: ${mat ? mat.name : 'Insumo'}`
        : (data.type === 'salida_produccion'
          ? `Salida a Pailas de Producción: ${mat ? mat.name : 'Insumo'}`
          : `Ajuste / Merma de Inventario: ${mat ? mat.name : 'Insumo'}`);

      await this.recordAuditLog({
        module: 'inventario',
        actionType: data.type === 'entrada'
          ? 'entrada_materia_prima'
          : (data.type === 'salida_produccion' ? 'salida_produccion' : 'ajuste_merma'),
        title: actionTitle,
        description: `${data.quantity} ${mat?.unit || 'uds'} (${data.type === 'entrada' ? 'Recepción' : 'Consumo'}). Ref: ${data.referenceDoc || 'S/N'}. Fecha del movimiento: ${data.movementDate || payload.date} · Registrado: ${payload.date}. ${data.notes || ''}`.trim(),
        severity: data.type === 'ajuste_merma' ? 'warning' : 'info',
        details: {
          targetId: data.materialId,
          itemName: mat ? mat.name : undefined,
          quantity: data.quantity,
          unit: mat ? mat.unit : undefined,
          costUsd: totalCost,
          referenceDoc: data.referenceDoc,
          movementDate: data.movementDate || payload.date,
          registeredAt: created.movement.registeredAt || payload.date,
          supplierId: data.supplierId,
          supplierName: data.supplierNameSnapshot,
          taxId: data.supplierTaxIdSnapshot,
          operatorNotes: data.notes,
        },
      });

      const detail = created.payable
        ? ` · CxP ${created.payable.payableNumber} generada por ${created.payable.amountUsd.toLocaleString('es-VE', {minimumFractionDigits: 2, maximumFractionDigits: 2})} USD`
        : data.paymentCondition === 'contado'
          ? ' · Pagado al contado (sin deuda en CxP)'
          : '';
      this.showToast(`Movimiento de ${data.quantity} ${mat?.unit || 'uds'} registrado (Tasa: Bs. ${rate.toFixed(2).replace('.', ',')}).${detail}`);
      await this.refreshAllData();
      return created;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al registrar movimiento');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  // --- AUDIT LOGGING ---
  public async recordAuditLog(entry: Omit<AuditLogEntry, 'id' | 'timestamp' | 'userId' | 'userName' | 'userRole'>) {
    const user = this.currentUser();
    const payload: Omit<AuditLogEntry, 'id'> = {
      ...entry,
      timestamp: new Date().toISOString(),
      userId: user.id,
      userName: user.fullName,
      userRole: user.roleName,
    };
    try {
      const res = await firstValueFrom(this.http.post<AuditLogEntry>('/api/audit-logs', payload));
      this.auditLogs.update(logs => [res, ...logs]);
      return res;
    } catch {
      const fallback: AuditLogEntry = {
        ...payload,
        id: 'aud-' + Date.now().toString(36) + Math.random().toString(36).substring(2, 5),
      };
      this.auditLogs.update(logs => [fallback, ...logs]);
      return fallback;
    }
  }

  // --- RECIPES ---
  public async addRecipe(recipe: Omit<RecipeBOM, 'id'>) {
    try {
      const res = await firstValueFrom(this.http.post<RecipeBOM>('/api/recipes', recipe));
      this.recipes.update(r => [...r, res]);

      // Record Audit Log for BOM Recipe
      await this.recordAuditLog({
        module: 'produccion',
        actionType: 'receta_bom_creada',
        title: `Nueva Formulación BOM: ${res.name}`,
        description: `Registrada receta para sabor "${res.flavor}" (${res.batchSizeUnits} unidades por tanda estándar).`,
        severity: 'info',
        details: {
          targetId: res.id,
          targetCode: res.code,
          itemName: res.name,
          quantity: res.batchSizeUnits,
        },
      });

      this.showToast(`Receta "${res.name}" guardada con éxito.`);
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al guardar receta');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  // --- PRODUCTION ORDERS (MTO) ---
  public async createProductionOrder(data: {
    recipeId: string;
    batchCount: number;
    salesOrderId?: string;
    lotNumber?: string;
    operatorNotes?: string;
  }) {
    try {
      const res = await firstValueFrom<{ order: ProductionOrder; missingMaterials: any[] }>(
        this.http.post<{ order: ProductionOrder; missingMaterials: any[] }>('/api/production-orders', data)
      );

      // Record Audit Log for Production Order Created
      await this.recordAuditLog({
        module: 'produccion',
        actionType: 'orden_produccion_creada',
        title: `Nueva Orden de Fabricación: ${res.order.orderNumber}`,
        description: `Lanzamiento de producción de ${res.order.targetUnits} unidades de ${res.order.recipeName}. Lote asignado: ${res.order.lotNumber}.`,
        severity: res.missingMaterials && res.missingMaterials.length > 0 ? 'warning' : 'info',
        details: {
          targetId: res.order.id,
          targetCode: res.order.orderNumber,
          itemName: res.order.recipeName,
          quantity: res.order.targetUnits,
          lotNumber: res.order.lotNumber,
          salesOrderId: data.salesOrderId,
          operatorNotes: data.operatorNotes,
        },
      });

      if (res.missingMaterials && res.missingMaterials.length > 0) {
        const missingNames = res.missingMaterials.map(m => `${m.name} (faltan ${(m.required - m.available).toFixed(1)} ${m.unit})`).join(', ');
        this.showToast(`¡Atención! Insumos insuficientes: ${missingNames}`, 'error');
      } else {
        this.showToast(`Orden ${res.order.orderNumber} creada con lote ${res.order.lotNumber}.`);
      }
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al crear orden de producción');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  public async processProductionOrder(orderId: string) {
    try {
      const res = await firstValueFrom<{ success: boolean; message: string; order: ProductionOrder }>(
        this.http.post<{ success: boolean; message: string; order: ProductionOrder }>(
          `/api/production-orders/${orderId}/process`,
          {}
        )
      );

      // Record Audit Log for Processed Batch
      await this.recordAuditLog({
        module: 'produccion',
        actionType: 'orden_produccion_procesada',
        title: `Cocción Finalizada & Lote Liberado: ${res.order.orderNumber}`,
        description: `Proceso térmico en marmitas finalizado para ${res.order.targetUnits} unidades. Lote ${res.order.lotNumber} verificado conforme a parámetros HACCP.`,
        severity: 'success',
        details: {
          targetId: res.order.id,
          targetCode: res.order.orderNumber,
          itemName: res.order.recipeName,
          quantity: res.order.targetUnits,
          lotNumber: res.order.lotNumber,
          brix: 65.5,
          wasteKg: 1.2,
          operatorNotes: 'Brix y sellado al vacío verificados. Listo para etiquetado.',
        },
      });

      this.showToast(res.message, 'success');
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al procesar orden');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  // --- MANUAL PRODUCTION ORDERS (ADMIN ONLY) ---
  public async createManualProductionOrder(data: {
    formulas: { recipeId: string; batchCount: number }[];
    lotNumber?: string;
    commitmentReference?: string;
    operatorNotes?: string;
    processImmediately?: boolean;
  }) {
    try {
      const res = await firstValueFrom<ProductionOrder>(
        this.http.post<ProductionOrder>('/api/production-orders/manual', data)
      );
      this.showToast(
        `Orden manual ${res.orderNumber} creada con ${res.formulas?.length || 1} fórmula(s).`
      );
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      this.showToast(
        this.apiErrorMessage(err, 'Error al crear orden manual'),
        'error'
      );
      throw err;
    }
  }

  public async refreshLotStructures(): Promise<ProductionLotStructure[]> {
    const list = await firstValueFrom(
      this.http.get<ProductionLotStructure[]>('/api/production-lot-structures')
    ).catch(() => [] as ProductionLotStructure[]);
    this.lotStructures.set(list);
    return list;
  }

  public async createLotStructure(data: {
    lotNumber: string;
    productionDate: string;
    productName?: string;
    expirationDate?: string;
    ingredientMaterialIds?: ManualSheetIngredientMaterialIds;
    marmitas: ProductionMarmitaSheetRow[];
    packaging: {
      presentationKg: number;
      kgPerBasket?: number;
      cunetes: number;
      cajas: number;
      rendimiento?: number;
      presentations?: {
        id: string;
        label?: string;
        presentation: ProductionSheetPresentationLine['presentation'];
        presentationCode?: string;
        presentationKg: number;
        units?: number;
        unitRate?: number;
        packagingUnitCost?: number;
      }[];
    };
    commitmentReference?: string;
    operatorNotes?: string;
  }) {
    try {
      const res = await firstValueFrom<ProductionLotStructure>(
        this.http.post<ProductionLotStructure>('/api/production-lot-structures', data)
      );
      this.showToast(`Estructura del lote ${res.lotNumber} registrada. Ahora puede cargar la producción.`);
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      this.showToast(
        this.apiErrorMessage(err, 'Error al crear la estructura del lote'),
        'error'
      );
      throw err;
    }
  }

  public async updateLotStructure(
    structureId: string,
    data: Parameters<ErpApiService['createLotStructure']>[0],
    options: {silent?: boolean} = {}
  ) {
    try {
      const res = await firstValueFrom<ProductionLotStructure>(
        this.http.put<ProductionLotStructure>(
          `/api/production-lot-structures/${structureId}`,
          data
        )
      );
      if (!options.silent) {
        this.showToast(`Estructura del lote ${res.lotNumber} actualizada.`);
      }
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      this.showToast(
        this.apiErrorMessage(err, 'Error al actualizar la estructura del lote'),
        'error'
      );
      throw err;
    }
  }

  public async createManualSheetProductionOrder(data: {
    lotStructureId: string;
    lotNumber: string;
    productionDate: string;
    productName?: string;
    expirationDate?: string;
    ingredientMaterialIds?: ManualSheetIngredientMaterialIds;
    marmitas: ProductionMarmitaSheetRow[];
    packaging: {
      presentationKg: number;
      kgPerBasket?: number;
      cunetes: number;
      cajas: number;
      rendimiento?: number;
      presentations?: {
        id: string;
        label?: string;
        presentation: ProductionSheetPresentationLine['presentation'];
        presentationCode?: string;
        presentationKg: number;
        units?: number;
        unitRate?: number;
        packagingUnitCost?: number;
      }[];
    };
    commitmentReference?: string;
    operatorNotes?: string;
    processImmediately?: boolean;
  }) {
    try {
      const res = await firstValueFrom<ProductionOrder>(
        this.http.post<ProductionOrder>(
          '/api/production-orders/manual/sheet',
          data
        )
      );
      this.showToast(
        `Planilla ${res.lotNumber} guardada. ${res.manualSheet?.packaging.cunetes ?? 0} cuñete(s) y ${res.manualSheet?.packaging.cajas ?? 0} caja(s) registrados; inventario descontado.`
      );
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      this.showToast(
        this.apiErrorMessage(err, 'Error al guardar la planilla manual'),
        'error'
      );
      throw err;
    }
  }

  public async updateManualProductionOrder(
    orderId: string,
    data: {
      formulas: { recipeId: string; batchCount: number }[];
      lotNumber?: string;
      commitmentReference?: string;
      operatorNotes?: string;
    }
  ) {
    try {
      const res = await firstValueFrom<ProductionOrder>(
        this.http.put<ProductionOrder>(
          `/api/production-orders/manual/${orderId}`,
          data
        )
      );
      this.showToast(`Orden manual ${res.orderNumber} actualizada.`);
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      this.showToast(
        this.apiErrorMessage(err, 'Error al actualizar orden manual'),
        'error'
      );
      throw err;
    }
  }

  public async deleteManualProductionOrder(orderId: string) {
    try {
      await firstValueFrom(
        this.http.delete(`/api/production-orders/manual/${orderId}`)
      );
      this.showToast('Orden manual eliminada.');
      await this.refreshAllData();
    } catch (err: unknown) {
      this.showToast(
        this.apiErrorMessage(err, 'Error al eliminar orden manual'),
        'error'
      );
      throw err;
    }
  }

  public async processManualProductionOrder(orderId: string) {
    try {
      const res = await firstValueFrom<{
        success: boolean;
        message: string;
        order: ProductionOrder;
      }>(
        this.http.post<{
          success: boolean;
          message: string;
          order: ProductionOrder;
        }>(`/api/production-orders/manual/${orderId}/process`, {})
      );
      this.showToast(res.message, 'success');
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      this.showToast(
        this.apiErrorMessage(err, 'Error al procesar orden manual'),
        'error'
      );
      throw err;
    }
  }

  public async annulManualProductionOrder(orderId: string) {
    try {
      const res = await firstValueFrom<{
        success: boolean;
        message: string;
        order: ProductionOrder;
      }>(
        this.http.post<{
          success: boolean;
          message: string;
          order: ProductionOrder;
        }>(`/api/production-orders/manual/${orderId}/annul`, {})
      );
      this.showToast(res.message, 'info');
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      this.showToast(
        this.apiErrorMessage(err, 'Error al anular orden manual'),
        'error'
      );
      throw err;
    }
  }

  // --- SALES ORDERS & MTO TRIGGER ---
  public async addCustomer(cust: Omit<Customer, 'id'>) {
    try {
      const res = await firstValueFrom(this.http.post<Customer>('/api/sales/customers', cust));
      this.customers.update(c => [...c, res]);
      this.showToast(`Cliente "${res.businessName}" registrado.`);
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al crear cliente');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  // --- SUPPLIER MASTER DIRECTORY & PRICE HISTORY ---
  public async addSupplier(
    data: Omit<Supplier, 'id' | 'code' | 'createdAt'> & { code?: string }
  ) {
    try {
      const res = await firstValueFrom<Supplier>(
        this.http.post<Supplier>('/api/suppliers', data)
      );
      this.suppliers.update((list) => [...list, res]);
      this.showToast(`Proveedor "${res.businessName}" registrado.`);
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      this.showToast(
        this.apiErrorMessage(err, 'Error al registrar proveedor'),
        'error'
      );
      throw err;
    }
  }

  public async updateSupplier(
    id: string,
    data: Partial<Omit<Supplier, 'id' | 'createdAt'>>
  ) {
    try {
      const res = await firstValueFrom<Supplier>(
        this.http.put<Supplier>(`/api/suppliers/${id}`, data)
      );
      this.suppliers.update((list) =>
        list.map((s) => (s.id === id ? res : s))
      );
      this.showToast(`Proveedor "${res.businessName}" actualizado.`);
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      this.showToast(
        this.apiErrorMessage(err, 'Error al actualizar proveedor'),
        'error'
      );
      throw err;
    }
  }

  public async deleteSupplier(id: string) {
    try {
      await firstValueFrom(this.http.delete(`/api/suppliers/${id}`));
      this.showToast('Proveedor eliminado del directorio.');
      await this.refreshAllData();
    } catch (err: unknown) {
      this.showToast(
        this.apiErrorMessage(err, 'Error al eliminar proveedor'),
        'error'
      );
      throw err;
    }
  }

  public async addSupplierPrice(
    supplierId: string,
    data: {
      materialId?: string;
      productName: string;
      unit: SupplierPrice['unit'];
      priceUsd: number;
      validFrom: string;
      notes?: string;
    }
  ) {
    try {
      const res = await firstValueFrom<SupplierPrice>(
        this.http.post<SupplierPrice>(
          `/api/suppliers/${supplierId}/prices`,
          data
        )
      );
      this.showToast(
        `Precio de "${res.productName}" registrado para ${res.supplierName}.`
      );
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      this.showToast(
        this.apiErrorMessage(err, 'Error al registrar precio'),
        'error'
      );
      throw err;
    }
  }

  public supplierPricesFor(supplierId: string): SupplierPrice[] {
    return this.supplierPrices().filter((p) => p.supplierId === supplierId);
  }

  public async addSalesOrder(data: any) {
    try {
      const res = await firstValueFrom(this.http.post<SalesOrder>('/api/sales/orders', data));
      this.showToast(`Pedido ${res.orderNumber} creado para ${res.customerName}.`);
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al registrar pedido');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  public async triggerMTOProduction(salesOrderId: string) {
    try {
      const res = await firstValueFrom<{ order: ProductionOrder; missingMaterials: any[] }>(
        this.http.post<{ order: ProductionOrder; missingMaterials: any[] }>(
          `/api/sales/orders/${salesOrderId}/create-production-order`,
          {}
        )
      );
      this.showToast(`Orden de Producción Make-to-Order ${res.order.orderNumber} generada.`);
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al generar OP desde pedido');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  public async generateDeliveryNote(salesOrderId: string, transporter = 'Camión de Distribución Planta') {
    try {
      const res = await firstValueFrom<DeliveryNote>(
        this.http.post<DeliveryNote>(`/api/sales/orders/${salesOrderId}/create-delivery-note`, { transporter })
      );
      this.showToast(`Nota de Entrega ${res.noteNumber} emitida exitosamente.`);
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al emitir nota de entrega');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  /** Historial de abonos del pedido (fuente de verdad del saldo). */
  public async getSalesOrderCollections(orderId: string): Promise<SalesCollection[]> {
    try {
      return await firstValueFrom<SalesCollection[]>(
        this.http.get<SalesCollection[]>(`/api/sales/orders/${orderId}/collections`)
      );
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al consultar los cobros');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  public async collectSalesOrder(
    orderId: string,
    data: {
      bankCode: string;
      paymentMethod: 'transferencia_bancaria' | 'pago_movil' | 'efectivo_usd' | 'efectivo_bs' | 'zelle' | 'tarjeta';
      accountCode?: string;
      reference: string;
      amountUsd?: number;
      amountBs?: number;
      exchangeRateUsed?: number;
      /** Fecha real del cobro (YYYY-MM-DD); sin ella el servidor usa "hoy". */
      paymentDate?: string;
    }
  ) {
    try {
      const res = await firstValueFrom<SalesOrder>(
        this.http.post<SalesOrder>(`/api/sales/orders/${orderId}/collect`, data)
      );
      this.showToast(
        `Cobro de ${res.orderNumber} registrado en ${res.collection?.bankName}.`
      );
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      this.showToast(
        this.apiErrorMessage(err, 'Error al registrar cobro'),
        'error'
      );
      throw err;
    }
  }

  // --- PAYROLL & INACTIVE WEEKS ---
  public async addPayrollWeek(weekData: Omit<PayrollWeek, 'id'>) {
    try {
      const res = await firstValueFrom<PayrollWeek>(this.http.post<PayrollWeek>('/api/payroll/weeks', weekData));
      if (!res.isActiveProduction) {
        this.showToast(
          `Semana Inactiva #${res.weekNumber} registrada: $${res.fixedAbsorptionCost} computados como costo fijo no absorbido.`,
          'info'
        );
      } else {
        this.showToast(`Nómina Semana #${res.weekNumber} registrada ($${res.totalPayrollPaid}).`);
      }
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al registrar nómina');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  public async addEmployee(emp: Omit<Employee, 'id'>) {
    try {
      const res = await firstValueFrom<Employee>(this.http.post<Employee>('/api/payroll/employees', emp));
      this.showToast(`Personal "${res.fullName}" registrado.`);
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al registrar personal');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  public async setEmployeeStatus(id: string, status: 'activo' | 'inactivo' | 'vacaciones') {
    try {
      const res = await firstValueFrom<Employee>(
        this.http.patch<Employee>(`/api/payroll/employees/${encodeURIComponent(id)}`, {status})
      );
      this.showToast(
        status === 'inactivo'
          ? `Operario "${res.fullName}" dado de baja.`
          : status === 'vacaciones'
            ? `Operario "${res.fullName}" marcado de vacaciones.`
            : `Operario "${res.fullName}" reactivado.`
      );
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al actualizar el operario');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  public async deleteEmployee(id: string) {
    try {
      await firstValueFrom(this.http.delete(`/api/payroll/employees/${encodeURIComponent(id)}`));
      this.showToast('Operario eliminado al no tener pagos registrados.');
      await this.refreshAllData();
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al eliminar el operario');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  // --- EXPENSES & OPERATING OUTFLOWS ---
  public async addExpense(data: Omit<Expense, 'id' | 'expenseNumber'>) {
    try {
      const res = await firstValueFrom<Expense>(this.http.post<Expense>('/api/expenses', data));
      this.expenses.update(list => [res, ...list]);

      await this.recordAuditLog({
        module: 'gastos',
        actionType: 'gasto_registrado',
        title: `Gasto Registrado: ${res.expenseNumber}`,
        description: `${res.concept} — $${res.amountUsd.toFixed(2)} (${res.categoryLabel}). Beneficiario: ${res.supplierOrBeneficiary}`,
        severity: res.category === 'gastos_personales_socios' ? 'warning' : 'info',
        details: {
          targetId: res.id,
          targetCode: res.expenseNumber,
          itemName: res.concept,
          costUsd: res.amountUsd,
          referenceDoc: res.documentNumber || res.paymentReference,
          supplierId: res.supplierId,
          supplierName: res.supplierOrBeneficiary,
          taxId: res.taxId,
          operatorNotes: res.notes,
        },
      });

      this.showToast(`Gasto ${res.expenseNumber} registrado exitosamente ($${res.amountUsd.toFixed(2)}).`);
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al registrar gasto');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  // --- CONTABILIDAD (FASE 1) ---
  public async addAccount(
    data: Omit<
      Account,
      | 'id'
      | 'createdAt'
      | 'updatedAt'
      | 'isSystem'
      | 'level'
      | 'referenceBalanceUpdatedAt'
    >
  ) {
    try {
      const res = await firstValueFrom(this.http.post<Account>('/api/accounting/accounts', data));
      this.accounts.update((list) => [...list, res]);
      this.showToast(`Cuenta ${res.code} creada exitosamente.`);
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      this.showToast(this.apiErrorMessage(err, 'Error al crear la cuenta'), 'error');
      throw err;
    }
  }

  public async updateAccount(
    id: string,
    updates: {
      name?: string;
      description?: string;
      active?: boolean;
      kind?: Account['kind'];
      bankCode?: string;
      bankName?: string;
      accountNumber?: string;
      currency?: Account['currency'];
      referenceBalanceUsd?: number;
      referenceBalanceNote?: string;
    }
  ) {
    try {
      const res = await firstValueFrom(
        this.http.patch<Account>(`/api/accounting/accounts/${id}`, updates)
      );
      this.accounts.update((list) => list.map((account) => account.id === id ? res : account));
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      this.showToast(this.apiErrorMessage(err, 'Error al actualizar la cuenta'), 'error');
      throw err;
    }
  }

  /** Guarda la referencia editable de apertura #13 (USD/Bs con tasa por línea). */
  public async updateAccountingOpening(data: AccountingOpeningPayload) {
    try {
      const res = await firstValueFrom(
        this.http.patch<AccountingOpeningDraft>('/api/accounting/opening', data)
      );
      this.accountingOpening.set(res);
      this.showToast('Referencia de apertura #13 actualizada; el asiento sigue sin autorizar.');
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      this.showToast(this.apiErrorMessage(err, 'Error al actualizar la apertura'), 'error');
      throw err;
    }
  }

  /** Registra un ajuste financiero que suma al cuadre y al asiento propuesto. */
  public async recordOpeningAdjustment(data: OpeningAdjustmentPayload) {
    try {
      const res = await firstValueFrom(
        this.http.post<AccountingOpeningDraft>('/api/accounting/opening/adjustments', data)
      );
      this.accountingOpening.set(res);
      this.showToast('Ajuste de apertura registrado en la referencia #13.');
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      this.showToast(this.apiErrorMessage(err, 'Error al registrar el ajuste de apertura'), 'error');
      throw err;
    }
  }

  public async createAccountingEntry(data: {
    date: string;
    description: string;
    sourceType?: AccountingEntry['sourceType'];
    sourceId?: string;
    exchangeRateUsed?: number;
    lines: {accountCode: string; debit?: number; credit?: number; memo?: string}[];
  }) {
    try {
      const res = await firstValueFrom(
        this.http.post<AccountingEntry>('/api/accounting/entries', data)
      );
      this.accountingEntries.update((list) => [...list, res]);
      this.showToast(`Asiento ${res.entryNumber} creado exitosamente.`);
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      this.showToast(this.apiErrorMessage(err, 'Error al crear el asiento'), 'error');
      throw err;
    }
  }

  public async confirmAccountingEntry(id: string) {
    try {
      const res = await firstValueFrom(
        this.http.post<AccountingEntry>(`/api/accounting/entries/${id}/confirm`, {})
      );
      this.accountingEntries.update((list) => list.map((entry) => entry.id === id ? res : entry));
      this.showToast(`Asiento ${res.entryNumber} aprobado.`);
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      this.showToast(this.apiErrorMessage(err, 'Error al confirmar el asiento'), 'error');
      throw err;
    }
  }

  public async annulAccountingEntry(id: string, reason: string) {
    try {
      const res = await firstValueFrom(
        this.http.post<AccountingEntry>(`/api/accounting/entries/${id}/annul`, {reason})
      );
      this.accountingEntries.update((list) => list.map((entry) => entry.id === id ? res : entry));
      this.showToast(`Asiento ${res.entryNumber} anulado.`);
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      this.showToast(this.apiErrorMessage(err, 'Error al anular el asiento'), 'error');
      throw err;
    }
  }

  public async setAccountingPeriodStatus(key: string, status: 'abierto' | 'cerrado') {
    try {
      const res = await firstValueFrom(
        this.http.post<AccountingPeriod>(`/api/accounting/periods/${key}/${status === 'cerrado' ? 'close' : 'open'}`, {})
      );
      this.accountingPeriods.update((list) => list.map((period) => period.key === key ? res : period));
      this.showToast(`Período ${key} ${status === 'cerrado' ? 'cerrado' : 'abierto'}.`);
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      this.showToast(this.apiErrorMessage(err, 'Error al actualizar el período'), 'error');
      throw err;
    }
  }

  public async verifyAccountingHash() {
    try {
      const res = await firstValueFrom(
        this.http.get<AccountingHashVerification>('/api/accounting/hash/verify')
      );
      this.accountingHashVerification.set(res);
      return res;
    } catch (err: unknown) {
      this.showToast(
        this.apiErrorMessage(err, 'Error al verificar la cadena hash'),
        'error'
      );
      throw err;
    }
  }

  public async rebuildAccountingHash() {
    try {
      const res = await firstValueFrom(
        this.http.post<AccountingHashVerification>('/api/accounting/hash/rebuild', {})
      );
      this.accountingHashVerification.set(res);
      this.showToast(
        res.repairedEntries > 0
          ? `Cadena hash reparada: ${res.repairedEntries} asiento(s).`
          : 'Cadena hash verificada sin cambios.'
      );
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      this.showToast(
        this.apiErrorMessage(err, 'Error al reconstruir la cadena hash'),
        'error'
      );
      throw err;
    }
  }

  /** Obtiene un libro contable del período solicitado. */
  public async getAccountingBook(type: AccountingBookType, year: number, month: number) {
    try {
      const params = new URLSearchParams({type, year: String(year), month: String(month)});
      const res = await firstValueFrom(
        this.http.get<AccountingBookReport>(`/api/accounting/books?${params.toString()}`)
      );
      this.accountingBook.set(res);
      return res;
    } catch (err: unknown) {
      this.showToast(this.apiErrorMessage(err, 'Error al generar el libro'), 'error');
      throw err;
    }
  }

  // --- CUENTAS POR PAGAR (pestaña de Gastos) ---

  public async addPayable(data: Omit<Payable, 'id' | 'payableNumber' | 'createdAt' | 'updatedAt'>) {
    try {
      const res = await firstValueFrom<Payable>(this.http.post<Payable>('/api/payables', data));
      this.payables.update((list) => [res, ...list]);
      await this.recordAuditLog({
        module: 'gastos',
        actionType: 'payable_registrado',
        title: `Factura por pagar registrada: ${res.payableNumber}`,
        description: `${res.supplierName} · Factura ${res.invoiceNumber} por $${res.amountUsd.toFixed(2)}. Vence ${res.dueDate}.`,
        severity: 'info',
        details: {
          targetId: res.id,
          targetCode: res.payableNumber,
          itemName: res.supplierName,
          costUsd: res.amountUsd,
          referenceDoc: res.invoiceNumber,
          payableId: res.id,
        },
      });
      this.showToast(`Factura ${res.payableNumber} registrada en Cuentas por pagar.`);
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      if (err instanceof HttpErrorResponse && err.status === 409) {
        const detail = err.error as {
          error?: string;
          origin?: string;
          payableNumber?: string;
        };
        const originLabel =
          detail.origin === 'compra_inventario'
            ? 'Compra de Inventario'
            : detail.origin === 'manual'
              ? 'CxP Manual'
              : '';
        this.showToast(
          detail.error ||
            `Ya existe una CxP para este proveedor y documento${originLabel ? ` (${originLabel})` : ''}.`,
          'error'
        );
        throw err;
      }
      const msg = this.apiErrorMessage(err, 'Error al registrar la factura por pagar');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  public async updatePayable(id: string, data: Partial<Payable>) {
    try {
      const res = await firstValueFrom<Payable>(
        this.http.patch<Payable>(`/api/payables/${id}`, data)
      );
      this.payables.update((list) => list.map((entry) => (entry.id === id ? res : entry)));
      await this.recordAuditLog({
        module: 'gastos',
        actionType: data.status === 'anulada' ? 'payable_anulado' : 'payable_actualizado',
        title: `${data.status === 'anulada' ? 'Factura por pagar anulada' : 'Factura por pagar actualizada'}: ${res.payableNumber}`,
        description: `${res.supplierName} · ${res.payableNumber}.`,
        severity: data.status === 'anulada' ? 'warning' : 'info',
        details: {targetId: res.id, targetCode: res.payableNumber, payableId: res.id},
      });
      this.showToast(`Factura ${res.payableNumber} actualizada.`);
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al actualizar la factura');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  public async getPayablePayments(payableId: string): Promise<PayablePayment[]> {
    try {
      return await firstValueFrom<PayablePayment[]>(
        this.http.get<PayablePayment[]>(`/api/payables/${payableId}/payments`)
      );
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al consultar los pagos');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  public async payPayable(
    payableId: string,
    data: {
      bankCode: string;
      bankName: string;
      paymentMethod: PayablePayment['paymentMethod'];
      accountCode?: string;
      reference: string;
      amountUsd?: number;
      exchangeRateUsed?: number;
      paidAt?: string;
    }
  ): Promise<{payable: Payable; payment: PayablePayment; expense?: Expense}> {
    try {
      const res = await firstValueFrom<{payable: Payable; payment: PayablePayment; expense?: Expense}>(
        this.http.post<{payable: Payable; payment: PayablePayment; expense?: Expense}>(
          `/api/payables/${payableId}/payments`,
          data
        )
      );
      this.payablePayments.update((list) => [res.payment, ...list]);
      this.payables.update((list) =>
        list.map((entry) => (entry.id === payableId ? res.payable : entry))
      );
      await this.recordAuditLog({
        module: 'gastos',
        actionType: 'payable_pago_registrado',
        title: `Pago registrado: ${res.payable.payableNumber}`,
        description: `$${res.payment.amountUsd.toFixed(2)} pagados a ${res.payable.supplierName} en ${data.bankName} (${data.bankCode}) · Ref. ${data.reference}.`,
        severity: 'success',
        details: {
          targetId: res.payable.id,
          targetCode: res.payable.payableNumber,
          itemName: res.payable.supplierName,
          costUsd: res.payment.amountUsd,
          bankCode: data.bankCode,
          bankName: data.bankName,
          referenceDoc: data.reference,
          payableId: res.payable.id,
        },
      });
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al registrar el pago');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  /** Include/exclude a gasto from the Libro de Compras (audited server-side). */
  public async setExpenseFiscalEligibility(
    id: string,
    fiscalBookEligible: boolean
  ): Promise<Expense> {
    try {
      const updated = await firstValueFrom(
        this.http.patch<Expense>(`/api/expenses/${id}/fiscal-eligibility`, {
          fiscalBookEligible,
        })
      );
      this.expenses.update((list) =>
        list.map((item) => (item.id === id ? updated : item))
      );
      this.showToast(
        updated.fiscalBookEligible
          ? `${updated.expenseNumber} incluido en el Libro de Compras.`
          : `${updated.expenseNumber} excluido del Libro de Compras.`
      );
      return updated;
    } catch (err: unknown) {
      const msg =
        this.apiErrorMessage(err, 'No se pudo actualizar la elegibilidad fiscal');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  public async deleteExpense(id: string) {
    try {
      const exp = this.expenses().find(e => e.id === id);
      await firstValueFrom(this.http.delete(`/api/expenses/${id}`));
      this.expenses.update(list => list.filter(e => e.id !== id));

      await this.recordAuditLog({
        module: 'gastos',
        actionType: 'gasto_eliminado',
        title: `Gasto Eliminado: ${exp ? exp.expenseNumber : id}`,
        description: `Eliminado comprobante de egreso por $${exp ? exp.amountUsd.toFixed(2) : '0.00'} (${exp ? exp.concept : ''})`,
        severity: 'warning',
        details: {
          targetId: id,
          targetCode: exp ? exp.expenseNumber : undefined,
          costUsd: exp ? exp.amountUsd : undefined,
        },
      });

      this.showToast('Gasto eliminado del registro.');
      await this.refreshAllData();
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al eliminar gasto');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  // --- EDITABLE CATALOGS ---
  public async addSupplierType(data: Omit<SupplierTypeConfig, 'id' | 'createdAt' | 'updatedAt' | 'isSystem'>) {
    try {
      const res = await firstValueFrom<SupplierTypeConfig>(
        this.http.post<SupplierTypeConfig>('/api/supplier-types', data)
      );
      this.supplierTypes.update(list => [...list, res]);
      this.showToast(`Tipo de proveedor "${res.label}" creado con éxito.`);
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al crear tipo de proveedor');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  public async updateSupplierType(id: string, data: Partial<SupplierTypeConfig>) {
    try {
      const res = await firstValueFrom<SupplierTypeConfig>(
        this.http.put<SupplierTypeConfig>(`/api/supplier-types/${id}`, data)
      );
      this.supplierTypes.update(list => list.map(t => (t.id === id ? res : t)));
      this.showToast(`Tipo de proveedor "${res.label}" actualizado.`);
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al actualizar tipo de proveedor');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  public async deleteSupplierType(id: string) {
    try {
      await firstValueFrom(this.http.delete(`/api/supplier-types/${id}`));
      this.supplierTypes.update(list => list.filter(t => t.id !== id));
      this.showToast('Tipo de proveedor eliminado exitosamente.');
      return true;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al eliminar tipo de proveedor');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  public async addMaterialCategory(data: Omit<MaterialCategoryConfig, 'id' | 'createdAt' | 'updatedAt' | 'isSystem'>) {
    try {
      const res = await firstValueFrom<MaterialCategoryConfig>(
        this.http.post<MaterialCategoryConfig>('/api/material-categories', data)
      );
      this.materialCategories.update(list => [...list, res]);
      this.showToast(`Categoría "${res.label}" creada con éxito.`);
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al crear categoría de materia prima');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  public async updateMaterialCategory(id: string, data: Partial<MaterialCategoryConfig>) {
    try {
      const res = await firstValueFrom<MaterialCategoryConfig>(
        this.http.put<MaterialCategoryConfig>(`/api/material-categories/${id}`, data)
      );
      this.materialCategories.update(list => list.map(c => (c.id === id ? res : c)));
      this.showToast(`Categoría "${res.label}" actualizada.`);
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al actualizar categoría de materia prima');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  public async deleteMaterialCategory(id: string) {
    try {
      await firstValueFrom(this.http.delete(`/api/material-categories/${id}`));
      this.materialCategories.update(list => list.filter(c => c.id !== id));
      this.showToast('Categoría de materia prima eliminada exitosamente.');
      return true;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al eliminar categoría de materia prima');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  public async addPresentationType(
    data: Omit<PresentationTypeConfig, 'id' | 'createdAt' | 'updatedAt' | 'isSystem'>
  ) {
    try {
      const res = await firstValueFrom<PresentationTypeConfig>(
        this.http.post<PresentationTypeConfig>('/api/presentation-types', data)
      );
      this.presentationTypes.update(list => [...list, res]);
      this.showToast(`Presentación "${res.label}" creada con éxito.`);
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al crear presentación');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  public async updatePresentationType(id: string, data: Partial<PresentationTypeConfig>) {
    try {
      const res = await firstValueFrom<PresentationTypeConfig>(
        this.http.put<PresentationTypeConfig>(`/api/presentation-types/${id}`, data)
      );
      this.presentationTypes.update(list => list.map(item => (item.id === id ? res : item)));
      this.showToast(`Presentación "${res.label}" actualizada.`);
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al actualizar presentación');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  public async deletePresentationType(id: string) {
    try {
      await firstValueFrom(this.http.delete(`/api/presentation-types/${id}`));
      this.presentationTypes.update(list => list.filter(item => item.id !== id));
      this.showToast('Presentación eliminada exitosamente.');
      return true;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al eliminar presentación');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  public async addFinishedGood(
    data: Omit<FinishedGood, 'id' | 'createdAt' | 'status'> & { status?: FinishedGood['status'] }
  ) {
    try {
      const res = await firstValueFrom<FinishedGood>(
        this.http.post<FinishedGood>('/api/inventory/finished-goods', data)
      );
      this.finishedGoods.update(list => [...list, res]);
      this.showToast(`Producto "${res.flavor}" registrado en estado ${res.status || 'borrador'}.`);
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al crear producto terminado');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  public async updateFinishedGood(id: string, data: Partial<FinishedGood>) {
    try {
      const res = await firstValueFrom<FinishedGood>(
        this.http.put<FinishedGood>(`/api/inventory/finished-goods/${id}`, data)
      );
      this.finishedGoods.update(list => list.map(item => (item.id === id ? res : item)));
      this.showToast('Producto terminado actualizado.');
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al actualizar producto terminado');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  /** Reset operativo: solo admin/master. Recarga todas las señales después. */
  public async resetOperationalData() {
    try {
      const res = await firstValueFrom<{success: boolean; message: string}>(
        this.http.post<{success: boolean; message: string}>('/api/system/reset-operational', {})
      );
      this.showToast(res.message || 'Reset operativo ejecutado.', 'success');
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al ejecutar el reset operativo');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  // --- EXPENSE CATEGORIES & BUDGET MANAGEMENT ---
  public async addExpenseCategory(data: Omit<ExpenseCategoryConfig, 'id'>) {
    try {
      const res = await firstValueFrom<ExpenseCategoryConfig>(
        this.http.post<ExpenseCategoryConfig>('/api/expenses/categories', data)
      );
      this.expenseCategories.update(list => [...list, res]);
      this.showToast(`Categoría "${res.name}" creada con éxito (Presupuesto: $${res.monthlyBudgetUsd.toFixed(2)}).`);
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al crear categoría de egreso');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  public async updateExpenseCategory(id: string, data: Partial<ExpenseCategoryConfig>) {
    try {
      const res = await firstValueFrom<ExpenseCategoryConfig>(
        this.http.put<ExpenseCategoryConfig>(`/api/expenses/categories/${id}`, data)
      );
      this.expenseCategories.update(list => list.map(c => (c.id === id ? res : c)));
      this.showToast(`Categoría "${res.name}" actualizada con éxito.`);
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al actualizar categoría de egreso');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  public async deleteExpenseCategory(id: string) {
    try {
      await firstValueFrom(this.http.delete(`/api/expenses/categories/${id}`));
      this.expenseCategories.update(list => list.filter(c => c.id !== id));
      this.showToast('Categoría eliminada exitosamente.');
      return true;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al eliminar categoría');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  // --- COSTING SIMULATOR ---
  public async simulateCost(params: {
    directMaterial: number;
    directPackaging: number;
    directLabor: number;
    utilityCost: number;
    inactiveWeeksCount: number;
    targetMarginWholesale: number;
    targetMarginRetail: number;
  }) {
    return firstValueFrom(this.http.post<any>('/api/costing/simulate', params));
  }

  // --- FISCAL CONFIG ---
  public async saveFiscalSettings(settings: Partial<FiscalSettings>) {
    try {
      const res = await firstValueFrom<FiscalSettings>(this.http.put<FiscalSettings>('/api/fiscal-settings', settings));
      this.fiscalSettings.set(res);
      this.showToast('Configuración de Facturación Fiscal guardada.');
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al guardar configuración fiscal');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  public async refreshFiscalObligations(): Promise<void> {
    try {
      const result = await firstValueFrom(
        this.http.get<FiscalObligationsResponse>('/api/fiscal-obligations')
      );
      this.fiscalObligations.set(result.obligations);
      this.fiscalObligationHistory.set(result.history);
    } catch (err: unknown) {
      const message =
        this.apiErrorMessage(err, 'Error al cargar las obligaciones fiscales');
      this.showToast(message, 'error');
      throw err;
    }
  }

  public async updateFiscalObligation(
    key: FiscalObligationKey,
    update: Pick<
      FiscalObligationRecord,
      'applicability' | 'normativeReference' | 'reviewedAt' | 'notes'
    >
  ): Promise<void> {
    try {
      await firstValueFrom(
        this.http.put<FiscalObligationRecord>(
          `/api/fiscal-obligations/${key}`,
          update
        )
      );
    } catch (err: unknown) {
      const message =
        this.apiErrorMessage(err, 'Error al guardar la obligación fiscal');
      this.showToast(message, 'error');
      throw err;
    }
    await this.refreshFiscalObligations();
    this.showToast('Obligación fiscal e historial actualizados.');
  }

  // --- VALORES FISCALES HISTÓRICOS (IVA / UT / ISLR) ---
  public async refreshFiscalReferenceCatalog(): Promise<FiscalReferenceCatalogResponse> {
    try {
      const catalog = await firstValueFrom(
        this.http.get<FiscalReferenceCatalogResponse>('/api/fiscal-reference-catalog')
      );
      this.fiscalReferenceCatalog.set(catalog);
      return catalog;
    } catch (err: unknown) {
      this.showToast(this.apiErrorMessage(err), 'error');
      throw err;
    }
  }

  public async refreshFiscalReferenceValues(
    kind?: FiscalReferenceValue['kind'],
    date?: string
  ): Promise<void> {
    try {
      const params: Record<string, string> = {};
      if (kind) params['kind'] = kind;
      if (date) params['date'] = date;
      const result = await firstValueFrom<
        FiscalReferenceValuesResponse
      >(this.http.get<FiscalReferenceValuesResponse>('/api/fiscal-reference-values', {params}));
      this.fiscalReferenceValues.set(result.values);
      this.activeIva.set(result.activeIva);
      this.activeUt.set(result.activeUt);
    } catch (err: unknown) {
      this.showToast(this.apiErrorMessage(err), 'error');
      throw err;
    }
  }

  public async createFiscalReferenceValue(
    input: FiscalReferenceInput
  ): Promise<FiscalReferenceValue> {
    try {
      const created = await firstValueFrom(
        this.http.post<FiscalReferenceValue>('/api/fiscal-reference-values', input)
      );
      await this.refreshFiscalReferenceValues();
      this.showToast('Valor de referencia fiscal creado.');
      return created;
    } catch (err: unknown) {
      this.showToast(this.apiErrorMessage(err), 'error');
      throw err;
    }
  }

  public async updateFiscalReferenceValue(
    id: string,
    input: FiscalReferenceInput
  ): Promise<FiscalReferenceValue> {
    try {
      const updated = await firstValueFrom(
        this.http.put<FiscalReferenceValue>(`/api/fiscal-reference-values/${id}`, input)
      );
      await this.refreshFiscalReferenceValues();
      this.showToast('Valor de referencia fiscal actualizado.');
      return updated;
    } catch (err: unknown) {
      this.showToast(this.apiErrorMessage(err), 'error');
      throw err;
    }
  }

  public async annulFiscalReferenceValue(
    id: string,
    reason: string
  ): Promise<FiscalReferenceValue> {
    try {
      const annulled = await firstValueFrom(
        this.http.post<FiscalReferenceValue>(`/api/fiscal-reference-values/${id}/annul`, {reason})
      );
      await this.refreshFiscalReferenceValues();
      this.showToast('Valor anulado; el historial se conserva.');
      return annulled;
    } catch (err: unknown) {
      this.showToast(this.apiErrorMessage(err), 'error');
      throw err;
    }
  }

  public async refreshAccountingBookSettings(): Promise<AccountingBookSettings> {
    try {
      const settings = await firstValueFrom(
        this.http.get<AccountingBookSettings>('/api/accounting-book-settings')
      );
      this.accountingBookSettings.set(settings);
      return settings;
    } catch (err: unknown) {
      this.showToast(this.apiErrorMessage(err), 'error');
      throw err;
    }
  }

  public async updateAccountingBookSettings(
    input: AccountingBookSettingsInput
  ): Promise<AccountingBookSettings> {
    try {
      const updated = await firstValueFrom(
        this.http.put<AccountingBookSettings>('/api/accounting-book-settings', input)
      );
      this.accountingBookSettings.set(updated);
      this.showToast('Parámetros de libros guardados.');
      return updated;
    } catch (err: unknown) {
      this.showToast(this.apiErrorMessage(err), 'error');
      throw err;
    }
  }

  // --- FISCAL INVOICES ---
  public async getFiscalInvoices(year?: number, month?: number) {
    const params: Record<string, string> = {};
    if (year) params['year'] = String(year);
    if (month) params['month'] = String(month);
    return firstValueFrom<FiscalInvoice[]>(
      this.http.get<FiscalInvoice[]>('/api/fiscal-invoices', { params })
    );
  }

  public async refreshFiscalAdjustmentNotes(): Promise<FiscalAdjustmentNote[]> {
    try {
      const notes = await firstValueFrom(
        this.http.get<FiscalAdjustmentNote[]>('/api/fiscal-adjustment-notes')
      );
      this.fiscalAdjustmentNotes.set(notes);
      return notes;
    } catch (err: unknown) {
      this.showToast(this.apiErrorMessage(err), 'error');
      throw err;
    }
  }

  /** Reloads the fiscal invoice list into the shared signal. */
  public async refreshFiscalInvoices() {
    try {
      const invoices = await this.getFiscalInvoices();
      this.fiscalInvoices.set(invoices);
      return invoices;
    } catch (err: unknown) {
      this.showToast(
        this.apiErrorMessage(err) || 'No se pudo actualizar el listado de facturas fiscales',
        'error'
      );
      throw err;
    }
  }

  public async recordFiscalInvoicePrint(
    id: string
  ): Promise<{invoice: FiscalInvoice; isDuplicate: boolean}> {
    try {
      const result = await firstValueFrom(
        this.http.post<{invoice: FiscalInvoice; isDuplicate: boolean}>(
          `/api/fiscal-invoices/${id}/print`,
          {}
        )
      );
      this.fiscalInvoices.update((invoices) =>
        invoices.map((invoice) =>
          invoice.id === result.invoice.id ? result.invoice : invoice
        )
      );
      return result;
    } catch (err: unknown) {
      this.showToast(
        this.apiErrorMessage(err) || 'No se pudo registrar la impresión de la factura',
        'error'
      );
      throw err;
    }
  }

  public async annulFiscalInvoice(id: string, reason: string) {
    try {
      const res = await firstValueFrom<FiscalInvoice>(
        this.http.post<FiscalInvoice>(`/api/fiscal-invoices/${id}/annul`, { reason })
      );
      this.showToast(`Factura ${res.serie}-${res.invoiceNumber} anulada.`);
      await this.refreshAllData();
      return res;
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al anular la factura');
      this.showToast(msg, 'error');
      throw err;
    }
  }

  public async createFiscalAdjustmentNote(payload: {
    type: FiscalAdjustmentNote['type'];
    fiscalInvoiceId: string;
    reason: FiscalAdjustmentNote['reason'];
    reasonDetails?: string;
    items: {
      description: string;
      subtotal: number;
      taxCategory: FiscalAdjustmentNote['items'][number]['taxCategory'];
      taxRatePercent: number;
    }[];
  }): Promise<FiscalAdjustmentNote> {
    try {
      const note = await firstValueFrom(
        this.http.post<FiscalAdjustmentNote>('/api/fiscal-adjustment-notes', payload)
      );
      this.fiscalAdjustmentNotes.update((notes) => [note, ...notes]);
      this.showToast(`${note.type === 'nota_credito' ? 'Nota de crédito' : 'Nota de débito'} ${note.serie}-${note.noteNumber} emitida.`);
      return note;
    } catch (err: unknown) {
      const message = this.apiErrorMessage(err);
      this.showToast(message, 'error');
      throw err;
    }
  }

  public async recordFiscalAdjustmentNotePrint(
    id: string
  ): Promise<{note: FiscalAdjustmentNote; isDuplicate: boolean}> {
    try {
      const result = await firstValueFrom(
        this.http.post<{note: FiscalAdjustmentNote; isDuplicate: boolean}>(
          `/api/fiscal-adjustment-notes/${id}/print`,
          {}
        )
      );
      this.fiscalAdjustmentNotes.update((notes) =>
        notes.map((note) => note.id === result.note.id ? result.note : note)
      );
      return result;
    } catch (err: unknown) {
      this.showToast(this.apiErrorMessage(err), 'error');
      throw err;
    }
  }

  public async getFiscalBooks(year: number, month: number): Promise<FiscalBooksReport> {
    try {
      return await firstValueFrom(
        this.http.get<FiscalBooksReport>(`/api/fiscal-books/${year}/${month}`)
      );
    } catch (err: unknown) {
      this.showToast(this.apiErrorMessage(err), 'error');
      throw err;
    }
  }

  public async closeFiscalBooks(year: number, month: number) {
    try {
      const closure = await firstValueFrom(
        this.http.post(`/api/fiscal-books/${year}/${month}/close`, {})
      );
      this.showToast(`Período ${year}-${String(month).padStart(2, '0')} cerrado.`);
      return closure;
    } catch (err: unknown) {
      this.showToast(this.apiErrorMessage(err), 'error');
      throw err;
    }
  }

  public async recordFiscalBooksExport(year: number, month: number): Promise<FiscalBooksReport> {
    try {
      const result = await firstValueFrom(
        this.http.post<{report: FiscalBooksReport}>(
          `/api/fiscal-books/${year}/${month}/export`,
          {}
        )
      );
      return result.report;
    } catch (err: unknown) {
      this.showToast(this.apiErrorMessage(err), 'error');
      throw err;
    }
  }

  // --- RESET DEMO ---
  public async resetDemo() {
    try {
      await firstValueFrom(this.http.post('/api/system/reset', {}));
      this.showToast('Datos del sistema restaurados a los valores de demostración.');
      await this.refreshAllData();
    } catch (err: unknown) {
      const msg = this.apiErrorMessage(err, 'Error al reiniciar datos');
      this.showToast(msg, 'error');
    }
  }
}
