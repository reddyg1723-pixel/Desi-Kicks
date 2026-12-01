/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, type ReactNode } from 'react';
import { hasPermission, isSuperAdmin, type AdminMember, type AdminPermission } from '../../lib/rbac';

export interface AdminAccess {
  member: AdminMember;
  /** 'rbac' = per-person Supabase login; 'legacy' = old shared login (RBAC tables not installed yet). */
  mode: 'rbac' | 'legacy';
  isSuper: boolean;
  can: (permission: AdminPermission) => boolean;
}

const AdminAccessContext = createContext<AdminAccess | null>(null);

export function buildAdminAccess(member: AdminMember, mode: 'rbac' | 'legacy'): AdminAccess {
  return {
    member,
    mode,
    isSuper: isSuperAdmin(member),
    can: (permission) => hasPermission(member, permission),
  };
}

export const AdminAccessProvider = AdminAccessContext.Provider;

export function useAdminAccess(): AdminAccess {
  const ctx = useContext(AdminAccessContext);
  if (!ctx) {
    throw new Error('useAdminAccess must be used inside the admin panel.');
  }
  return ctx;
}

/** Renders children only when the current admin has the permission. */
export function RequirePermission({
  permission,
  children,
  fallback = null,
}: {
  permission: AdminPermission;
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const { can } = useAdminAccess();
  return <>{can(permission) ? children : fallback}</>;
}

export function NoAccessPanel({ what }: { what: string }) {
  return (
    <div className="max-w-md mx-auto mt-16 text-center bg-white border border-gray-200 rounded-2xl p-8 shadow-sm">
      <div className="w-12 h-12 rounded-2xl bg-gray-100 text-gray-500 flex items-center justify-center mx-auto mb-3 text-xl">
        🔒
      </div>
      <h2 className="text-base font-bold text-gray-900">No access to {what}</h2>
      <p className="text-sm text-gray-500 mt-1">
        Your role doesn't include this section. Ask a Super Admin to update your permissions.
      </p>
    </div>
  );
}
