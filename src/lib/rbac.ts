/**
 * Admin role-based access control.
 *
 * Roles:
 *  - super_admin: everything, including Team & Roles. Permissions list is ignored.
 *  - manager:     only the permissions a Super Admin ticks for them.
 *  - finance:     finance permissions by default (editable by a Super Admin).
 *
 * The database enforces the same permission strings through
 * public.admin_has_permission() (see supabase/migrations).
 */

export type AdminRole = 'super_admin' | 'manager' | 'finance';

export type AdminPermission =
  | 'dashboard.view'
  | 'catalog.manage'
  | 'catalog.delete'
  | 'orders.view'
  | 'orders.manage'
  | 'returns.manage'
  | 'coupons.manage'
  | 'banners.manage'
  | 'footer.manage'
  | 'faqs.manage'
  | 'finance.view'
  | 'finance.expenses'
  | 'security.view'
  | 'security.manage'
  | 'system.maintenance';

export interface AdminPermissionInfo {
  id: AdminPermission;
  label: string;
  description: string;
  group: 'Store' | 'Orders' | 'Content' | 'Finance' | 'Security';
}

export const ADMIN_PERMISSIONS: AdminPermissionInfo[] = [
  { id: 'dashboard.view', group: 'Store', label: 'Dashboard', description: 'See the overview dashboard.' },
  { id: 'catalog.manage', group: 'Store', label: 'Products: add & edit', description: 'Add products, edit details, stock and visibility.' },
  { id: 'catalog.delete', group: 'Store', label: 'Products: delete', description: 'Permanently remove products and reset the catalog.' },
  { id: 'orders.view', group: 'Orders', label: 'Orders: view', description: 'See orders and customer details.' },
  { id: 'orders.manage', group: 'Orders', label: 'Orders: process', description: 'Change order status, ship, decline and generate labels.' },
  { id: 'returns.manage', group: 'Orders', label: 'Size exchanges', description: 'Handle size exchange requests.' },
  { id: 'coupons.manage', group: 'Content', label: 'Coupons', description: 'Create and edit discount coupons.' },
  { id: 'banners.manage', group: 'Content', label: 'Hero banners', description: 'Manage the hero banners on Home, All collections, Men, Women, Kids and Login.' },
  { id: 'footer.manage', group: 'Content', label: 'Footer CMS', description: 'Edit footer links and content.' },
  { id: 'faqs.manage', group: 'Content', label: 'FAQs', description: 'Add, edit and reorder storefront FAQ questions and answers.' },
  { id: 'finance.view', group: 'Finance', label: 'Finance: view reports', description: 'Revenue, profit & loss, COD/prepaid and GST reports.' },
  { id: 'finance.expenses', group: 'Finance', label: 'Finance: record expenses', description: 'Add, edit and delete expense entries.' },
  { id: 'security.view', group: 'Security', label: 'Security: view logs', description: 'See audit logs, login history and fraud alerts.' },
  { id: 'security.manage', group: 'Security', label: 'Security: manage', description: '2FA, fraud blocklist, backups and restore.' },
  { id: 'system.maintenance', group: 'Security', label: 'Maintenance mode', description: 'Take the storefront offline / back online.' },
];

export const ALL_PERMISSION_IDS = ADMIN_PERMISSIONS.map((p) => p.id);

export const ROLE_LABELS: Record<AdminRole, string> = {
  super_admin: 'Super Admin',
  manager: 'Manager',
  finance: 'Finance',
};

export const ROLE_DESCRIPTIONS: Record<AdminRole, string> = {
  super_admin: 'Full access to every module, setting and team permission.',
  manager: 'Only the sections you tick below.',
  finance: 'Revenue, profit & loss, COD/prepaid tracking, GST and expense logs.',
};

/** Starting permissions when a role is picked in the invite form. */
export const ROLE_DEFAULT_PERMISSIONS: Record<AdminRole, AdminPermission[]> = {
  super_admin: [],
  manager: ['dashboard.view', 'catalog.manage', 'orders.view', 'orders.manage', 'returns.manage'],
  finance: ['dashboard.view', 'finance.view', 'finance.expenses', 'orders.view'],
};

export interface AdminMember {
  email: string;
  userId?: string | null;
  displayName?: string | null;
  role: AdminRole;
  permissions: AdminPermission[];
  isActive: boolean;
  invitedBy?: string | null;
  lastLoginAt?: string | null;
  createdAt?: string;
}

export function hasPermission(
  member: Pick<AdminMember, 'role' | 'permissions' | 'isActive'> | null | undefined,
  permission: AdminPermission
): boolean {
  if (!member || !member.isActive) return false;
  if (member.role === 'super_admin') return true;
  return member.permissions.includes(permission);
}

export function isSuperAdmin(member: Pick<AdminMember, 'role' | 'isActive'> | null | undefined): boolean {
  return Boolean(member && member.isActive && member.role === 'super_admin');
}

export function sanitizePermissions(list: unknown): AdminPermission[] {
  if (!Array.isArray(list)) return [];
  return list.filter((p): p is AdminPermission =>
    typeof p === 'string' && (ALL_PERMISSION_IDS as string[]).includes(p)
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapAdminMemberRow(row: any): AdminMember {
  const role: AdminRole =
    row.role === 'super_admin' || row.role === 'finance' ? row.role : 'manager';
  return {
    email: String(row.email || '').toLowerCase(),
    userId: row.user_id ?? null,
    displayName: row.display_name ?? null,
    role,
    permissions: sanitizePermissions(row.permissions),
    isActive: row.is_active !== false,
    invitedBy: row.invited_by ?? null,
    lastLoginAt: row.last_login_at ?? null,
    createdAt: row.created_at,
  };
}
