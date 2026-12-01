import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Icon } from '../../components/ui/Icon';
import {
  ADMIN_PERMISSIONS,
  ROLE_DEFAULT_PERMISSIONS,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  type AdminMember,
  type AdminPermission,
  type AdminRole,
} from '../../lib/rbac';
import {
  inviteAdminMember,
  listAdminMembers,
  removeAdminMember,
  updateAdminMember,
} from '../../lib/adminAuth';
import { logAdminActivity } from '../../lib/securityService';
import { useAdminAccess } from './AdminAccessContext';
import { inputCls } from './adminTypes';

interface TeamSectionProps {
  showToast: (msg: string) => void;
}

interface MemberFormState {
  email: string;
  displayName: string;
  role: AdminRole;
  permissions: AdminPermission[];
}

const ROLE_ORDER: AdminRole[] = ['super_admin', 'manager', 'finance'];

const ROLE_BADGE: Record<AdminRole, string> = {
  super_admin: 'bg-primary/10 text-primary border-primary/20',
  manager: 'bg-sky-50 text-sky-800 border-sky-200',
  finance: 'bg-emerald-50 text-emerald-800 border-emerald-200',
};

const PERMISSION_GROUPS = Array.from(new Set(ADMIN_PERMISSIONS.map((p) => p.group)));

function emptyForm(): MemberFormState {
  return { email: '', displayName: '', role: 'manager', permissions: [...ROLE_DEFAULT_PERMISSIONS.manager] };
}

function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return iso;
  }
}

export function TeamSection({ showToast }: TeamSectionProps) {
  const { member: me } = useAdminAccess();
  const [members, setMembers] = useState<AdminMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingEmail, setEditingEmail] = useState<string | null>(null);
  const [form, setForm] = useState<MemberFormState>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState<AdminMember | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    const res = await listAdminMembers();
    setMembers(res.members);
    setLoadError(res.error || null);
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  const counts = useMemo(() => {
    const c: Record<AdminRole, number> = { super_admin: 0, manager: 0, finance: 0 };
    members.forEach((m) => {
      if (m.isActive) c[m.role] += 1;
    });
    return c;
  }, [members]);

  const openInvite = () => {
    setEditingEmail(null);
    setForm(emptyForm());
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (m: AdminMember) => {
    setEditingEmail(m.email);
    setForm({
      email: m.email,
      displayName: m.displayName || '',
      role: m.role,
      permissions: [...m.permissions],
    });
    setFormError(null);
    setFormOpen(true);
  };

  const pickRole = (role: AdminRole) => {
    setForm((f) => ({
      ...f,
      role,
      // Switching role resets to that role's starting set; Super Admin needs none.
      permissions: role === f.role ? f.permissions : [...ROLE_DEFAULT_PERMISSIONS[role]],
    }));
  };

  const togglePermission = (p: AdminPermission) => {
    setForm((f) => ({
      ...f,
      permissions: f.permissions.includes(p) ? f.permissions.filter((x) => x !== p) : [...f.permissions, p],
    }));
  };

  const isSelf = editingEmail !== null && editingEmail === me.email;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.role !== 'super_admin' && form.permissions.length === 0) {
      setFormError('Tick at least one permission, or this person will see an empty panel.');
      return;
    }
    setSaving(true);
    setFormError(null);
    const res = editingEmail
      ? await updateAdminMember(editingEmail, {
          displayName: form.displayName,
          role: form.role,
          permissions: form.permissions,
        })
      : await inviteAdminMember(
          { email: form.email, displayName: form.displayName, role: form.role, permissions: form.permissions },
          me.email
        );
    setSaving(false);
    if (res.error) {
      setFormError(res.error);
      return;
    }
    const target = (editingEmail || form.email).trim().toLowerCase();
    logAdminActivity({
      actorEmail: me.email,
      actionType: 'SECURITY_SETTINGS',
      entityType: 'auth',
      entityId: target,
      actionSummary: editingEmail
        ? `Updated access for ${target} (${ROLE_LABELS[form.role]})`
        : `Invited ${target} as ${ROLE_LABELS[form.role]}`,
      details: { role: form.role, permissions: form.role === 'super_admin' ? 'ALL' : form.permissions },
    });
    showToast(editingEmail ? `Access updated for ${target}.` : `${target} invited as ${ROLE_LABELS[form.role]}.`);
    setFormOpen(false);
    void refresh();
  };

  const handleToggleActive = async (m: AdminMember) => {
    const res = await updateAdminMember(m.email, { isActive: !m.isActive });
    if (res.error) {
      showToast(`Couldn't update ${m.email}: ${res.error}`);
      return;
    }
    logAdminActivity({
      actorEmail: me.email,
      actionType: 'SECURITY_SETTINGS',
      entityType: 'auth',
      entityId: m.email,
      actionSummary: `${m.isActive ? 'Disabled' : 'Re-enabled'} admin access for ${m.email}`,
      status: m.isActive ? 'WARNING' : 'SUCCESS',
    });
    showToast(`${m.email} ${m.isActive ? 'disabled' : 're-enabled'}.`);
    void refresh();
  };

  const handleRemove = async (m: AdminMember) => {
    const res = await removeAdminMember(m.email);
    setConfirmRemove(null);
    if (res.error) {
      showToast(`Couldn't remove ${m.email}: ${res.error}`);
      return;
    }
    logAdminActivity({
      actorEmail: me.email,
      actionType: 'SECURITY_SETTINGS',
      entityType: 'auth',
      entityId: m.email,
      actionSummary: `Removed ${m.email} (${ROLE_LABELS[m.role]}) from the admin team`,
      status: 'WARNING',
    });
    showToast(`${m.email} removed from the team.`);
    void refresh();
  };

  const permissionSummary = (m: AdminMember) => {
    if (m.role === 'super_admin') return 'Full access';
    if (m.permissions.length === 0) return 'No permissions';
    const labels = m.permissions
      .map((p) => ADMIN_PERMISSIONS.find((x) => x.id === p)?.label)
      .filter(Boolean) as string[];
    return labels.length > 3 ? `${labels.slice(0, 3).join(', ')} +${labels.length - 3} more` : labels.join(', ');
  };

  return (
    <div className="space-y-6 max-w-6xl pb-20">
      {/* Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {ROLE_ORDER.map((role) => (
          <div key={role} className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${ROLE_BADGE[role]}`}>
                {ROLE_LABELS[role]}
              </span>
              <span className="text-xl font-extrabold text-gray-900">{counts[role]}</span>
            </div>
            <p className="text-xs text-gray-500 mt-2">{ROLE_DESCRIPTIONS[role]}</p>
          </div>
        ))}
      </div>

      {/* Members */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-gray-100">
          <div>
            <h2 className="text-sm font-bold text-gray-900">Admin team</h2>
            <p className="text-xs text-gray-500">
              Invited people open <span className="font-mono">/admin</span>, choose “Set up your account” and use the
              same e-mail.
            </p>
          </div>
          <button
            onClick={openInvite}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-[#5E0018] transition cursor-pointer shadow-sm"
          >
            <Icon name="plus" className="w-4 h-4" />
            Invite admin
          </button>
        </div>

        {loadError && (
          <div className="m-5 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
            Couldn't load the team: {loadError}
          </div>
        )}

        {loading ? (
          <div className="p-8 text-center text-sm text-gray-500">Loading team…</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-[11px] uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="text-left font-semibold px-5 py-2.5">Person</th>
                  <th className="text-left font-semibold px-3 py-2.5">Role</th>
                  <th className="text-left font-semibold px-3 py-2.5">Access</th>
                  <th className="text-left font-semibold px-3 py-2.5">Status</th>
                  <th className="text-left font-semibold px-3 py-2.5">Last sign-in</th>
                  <th className="px-5 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {members.map((m) => {
                  const self = m.email === me.email;
                  const status = !m.isActive ? 'Disabled' : m.userId || m.lastLoginAt ? 'Active' : 'Invited';
                  return (
                    <tr key={m.email} className={m.isActive ? '' : 'opacity-60'}>
                      <td className="px-5 py-3">
                        <p className="font-semibold text-gray-900">
                          {m.displayName || m.email.split('@')[0]}
                          {self && <span className="ml-1.5 text-[10px] font-bold text-gray-400">(you)</span>}
                        </p>
                        <p className="text-xs text-gray-500">{m.email}</p>
                      </td>
                      <td className="px-3 py-3">
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${ROLE_BADGE[m.role]}`}>
                          {ROLE_LABELS[m.role]}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-xs text-gray-600 max-w-[260px]">{permissionSummary(m)}</td>
                      <td className="px-3 py-3">
                        <span
                          className={`text-[11px] font-semibold ${
                            status === 'Active'
                              ? 'text-emerald-700'
                              : status === 'Invited'
                                ? 'text-amber-700'
                                : 'text-gray-500'
                          }`}
                        >
                          {status}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-xs text-gray-500 whitespace-nowrap">{formatDate(m.lastLoginAt)}</td>
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => openEdit(m)}
                            className="px-2.5 py-1 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                          >
                            Edit
                          </button>
                          {!self && (
                            <>
                              <button
                                onClick={() => handleToggleActive(m)}
                                className="px-2.5 py-1 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                              >
                                {m.isActive ? 'Disable' : 'Enable'}
                              </button>
                              <button
                                onClick={() => setConfirmRemove(m)}
                                className="px-2.5 py-1 rounded-lg border border-red-200 text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                                aria-label={`Remove ${m.email}`}
                              >
                                <Icon name="trash" className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {members.length === 0 && !loadError && (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-sm text-gray-500">
                      No team members yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Invite / edit modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setFormOpen(false)}>
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between sticky top-0 bg-white">
              <h3 className="text-base font-bold text-gray-900">
                {editingEmail ? `Edit access · ${editingEmail}` : 'Invite an admin'}
              </h3>
              <button type="button" onClick={() => setFormOpen(false)} className="text-gray-400 hover:text-gray-700 cursor-pointer" aria-label="Close">
                <Icon name="close" className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{formError}</div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">E-mail</label>
                  <input
                    type="email"
                    required
                    disabled={!!editingEmail}
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="name@example.com"
                    className={`${inputCls} disabled:bg-gray-50 disabled:text-gray-500`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">Name (optional)</label>
                  <input
                    type="text"
                    value={form.displayName}
                    onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                    placeholder="e.g. Priya (Store manager)"
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-gray-700 mb-2">Role</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {ROLE_ORDER.map((role) => {
                    const selected = form.role === role;
                    const locked = isSelf && role !== 'super_admin';
                    return (
                      <button
                        type="button"
                        key={role}
                        disabled={locked}
                        onClick={() => pickRole(role)}
                        className={`text-left p-3 rounded-xl border-2 transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${
                          selected ? 'border-primary bg-primary/5' : 'border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        <p className="text-sm font-bold text-gray-900">{ROLE_LABELS[role]}</p>
                        <p className="text-[11px] text-gray-500 mt-0.5 leading-snug">{ROLE_DESCRIPTIONS[role]}</p>
                      </button>
                    );
                  })}
                </div>
                {isSelf && (
                  <p className="text-[11px] text-gray-500 mt-1.5">You can't change your own role. Another Super Admin can.</p>
                )}
              </div>

              {form.role === 'super_admin' ? (
                <div className="p-3 rounded-xl bg-primary/5 border border-primary/20 text-xs text-gray-700">
                  Super Admins can use every section, change settings and manage the team. Give this role only to
                  people you fully trust.
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-xs font-semibold text-gray-700">Permissions</p>
                    <div className="flex gap-3 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, permissions: [...ROLE_DEFAULT_PERMISSIONS[form.role]] })}
                        className="text-primary font-semibold hover:underline cursor-pointer"
                      >
                        Reset to {ROLE_LABELS[form.role]} defaults
                      </button>
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, permissions: [] })}
                        className="text-gray-500 hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                  <div className="space-y-3">
                    {PERMISSION_GROUPS.map((group) => (
                      <div key={group} className="border border-gray-100 rounded-xl p-3">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-gray-400 mb-2">{group}</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {ADMIN_PERMISSIONS.filter((p) => p.group === group).map((p) => (
                            <label key={p.id} className="flex items-start gap-2 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={form.permissions.includes(p.id)}
                                onChange={() => togglePermission(p.id)}
                                className="mt-0.5 w-4 h-4 rounded accent-primary cursor-pointer"
                              />
                              <span>
                                <span className="block text-xs font-semibold text-gray-800">{p.label}</span>
                                <span className="block text-[11px] text-gray-500 leading-snug">{p.description}</span>
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-gray-100 flex justify-end gap-2 sticky bottom-0 bg-white">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-primary text-white text-sm font-bold hover:bg-[#5E0018] disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Saving…' : editingEmail ? 'Save access' : 'Send invite'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Remove confirmation */}
      {confirmRemove && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setConfirmRemove(null)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-6">
            <h3 className="text-base font-bold text-gray-900">Remove {confirmRemove.email}?</h3>
            <p className="text-sm text-gray-500 mt-1.5">
              They lose admin access immediately. Their sign-in account stays, so you can invite them again later. To pause
              access instead, use Disable.
            </p>
            <div className="flex justify-end gap-2 mt-5">
              <button
                onClick={() => setConfirmRemove(null)}
                className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => handleRemove(confirmRemove)}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700 cursor-pointer"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
