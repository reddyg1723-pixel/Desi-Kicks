import React, { useCallback, useEffect, useState } from 'react';
import { updateAdminPassword } from '../../lib/adminAuth';
import { fetchLoginHistory, signOutOtherDevices } from '../../lib/securityStore';
import { logAdminActivity } from '../../lib/securityService';
import { ROLE_LABELS, ADMIN_PERMISSIONS } from '../../lib/rbac';
import type { LoginSecuritySession } from '../../types/security';
import { useAdminAccess } from './AdminAccessContext';
import { TwoFactorPanel } from './TwoFactorPanel';
import { inputCls } from './adminTypes';

interface AccountSectionProps {
  showToast: (msg: string) => void;
}

const STATUS_LABEL: Record<string, { text: string; cls: string }> = {
  SUCCESS: { text: 'Signed in', cls: 'text-emerald-700' },
  FAILED: { text: 'Wrong password', cls: 'text-red-600' },
  FAILED_2FA: { text: 'Wrong 2FA code', cls: 'text-red-600' },
  LOCKED: { text: 'Blocked (locked out)', cls: 'text-red-700' },
  CHALLENGE_2FA: { text: 'Asked for 2FA code', cls: 'text-gray-600' },
  SIGNED_OUT: { text: 'Signed out', cls: 'text-gray-500' },
};

export function AccountSection({ showToast }: AccountSectionProps) {
  const { member } = useAdminAccess();
  const [history, setHistory] = useState<LoginSecuritySession[]>([]);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadHistory = useCallback(async () => {
    const res = await fetchLoginHistory(200);
    setHistory(res.sessions.filter((s) => s.userEmail === member.email).slice(0, 25));
  }, [member.email]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadHistory();
  }, [loadHistory]);

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw !== pw2) {
      setPwError('Passwords do not match.');
      return;
    }
    setSaving(true);
    const res = await updateAdminPassword(pw);
    setSaving(false);
    if (res.error) {
      setPwError(res.error);
      return;
    }
    setPw('');
    setPw2('');
    setPwError(null);
    logAdminActivity({ actorEmail: member.email, actionType: 'SECURITY_SETTINGS', entityType: 'auth', actionSummary: 'Changed own password' });
    showToast('Password changed.');
  };

  const signOutOthers = async () => {
    const res = await signOutOtherDevices();
    if (res.error) {
      showToast(`Couldn't sign out other devices: ${res.error}`);
      return;
    }
    logAdminActivity({
      actorEmail: member.email,
      actionType: 'SECURITY_SETTINGS',
      entityType: 'auth',
      actionSummary: 'Signed out of all other devices',
    });
    showToast('Signed out everywhere else. This browser stays signed in.');
  };

  const permissionLabels =
    member.role === 'super_admin'
      ? ['Everything']
      : member.permissions.map((p) => ADMIN_PERMISSIONS.find((x) => x.id === p)?.label || p);

  return (
    <div className="space-y-6 max-w-4xl pb-20">
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-5">
        <p className="text-sm font-bold text-gray-900">{member.displayName || member.email}</p>
        <p className="text-xs text-gray-500">
          {member.email} · {ROLE_LABELS[member.role]}
        </p>
        <div className="flex flex-wrap gap-1.5 mt-3">
          {permissionLabels.map((l) => (
            <span key={l} className="text-[11px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 font-semibold">
              {l}
            </span>
          ))}
        </div>
      </div>

      <TwoFactorPanel showToast={showToast} />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <form onSubmit={changePassword} className="bg-white rounded-2xl border border-gray-200 shadow-xs p-5 space-y-3">
          <h3 className="text-sm font-bold text-gray-900">Change password</h3>
          {pwError && <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">{pwError}</div>}
          <input
            type="password"
            required
            minLength={8}
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            placeholder="New password (8+ characters)"
            autoComplete="new-password"
            className={inputCls}
          />
          <input
            type="password"
            required
            minLength={8}
            value={pw2}
            onChange={(e) => setPw2(e.target.value)}
            placeholder="Repeat new password"
            autoComplete="new-password"
            className={inputCls}
          />
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-[#5E0018] disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Saving…' : 'Change password'}
          </button>
        </form>

        <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-5">
          <h3 className="text-sm font-bold text-gray-900">Other devices</h3>
          <p className="text-xs text-gray-500 mt-1">
            Left yourself signed in on a shared computer, or think someone has your password? Sign out everywhere except
            here, then change your password.
          </p>
          <button
            onClick={signOutOthers}
            className="mt-4 px-4 py-2 rounded-xl border border-red-200 text-red-600 text-xs font-bold hover:bg-red-50 cursor-pointer"
          >
            Sign out all other devices
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
        <div className="px-5 py-3 border-b border-gray-100">
          <h3 className="text-sm font-bold text-gray-900">Your recent sign-ins</h3>
          <p className="text-[11px] text-gray-500">If you don't recognise one, change your password and sign out other devices.</p>
        </div>
        <table className="w-full text-xs">
          <tbody className="divide-y divide-gray-100">
            {history.map((h) => {
              const st = STATUS_LABEL[h.status] || { text: h.status, cls: 'text-gray-600' };
              return (
                <tr key={h.id}>
                  <td className={`px-5 py-2.5 font-semibold ${st.cls}`}>{st.text}</td>
                  <td className="px-3 py-2.5 text-gray-700">{h.deviceInfo}</td>
                  <td className="px-3 py-2.5 font-mono text-gray-500">{h.ipAddress}</td>
                  <td className="px-5 py-2.5 text-right text-gray-500 whitespace-nowrap">
                    {new Date(h.timestamp).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                  </td>
                </tr>
              );
            })}
            {history.length === 0 && (
              <tr>
                <td colSpan={4} className="px-5 py-6 text-center text-gray-400">
                  No sign-ins recorded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
