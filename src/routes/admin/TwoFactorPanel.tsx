import React, { useCallback, useEffect, useState } from 'react';
import {
  confirmTotpEnrollment,
  getMfaState,
  getSecuritySettings,
  getTeamMfaStatus,
  removeTotpFactor,
  resetMember2fa,
  startTotpEnrollment,
  updateSecuritySettings,
  type AdminSecuritySettings,
  type MfaFactor,
} from '../../lib/adminMfa';
import { listAdminMembers } from '../../lib/adminAuth';
import { logAdminActivity } from '../../lib/securityService';
import { ROLE_LABELS, type AdminMember } from '../../lib/rbac';
import { useAdminAccess } from './AdminAccessContext';
import { inputCls } from './adminTypes';

interface TwoFactorPanelProps {
  showToast: (msg: string) => void;
  /** Super Admin view: also show store-wide 2FA rules and every admin's 2FA status. */
  showTeam?: boolean;
}

const card = 'bg-white rounded-2xl border border-gray-200 shadow-xs p-5';
const btnPrimary =
  'px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-[#5E0018] disabled:opacity-60 cursor-pointer';
const btnSecondary =
  'px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer disabled:opacity-50';

export function TwoFactorPanel({ showToast, showTeam = false }: TwoFactorPanelProps) {
  const { member } = useAdminAccess();
  const [factors, setFactors] = useState<MfaFactor[]>([]);
  const [loading, setLoading] = useState(true);
  const [enrollment, setEnrollment] = useState<{ factorId: string; qrCode: string; secret: string } | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [settings, setSettings] = useState<AdminSecuritySettings | null>(null);
  const [team, setTeam] = useState<AdminMember[]>([]);
  const [teamMfa, setTeamMfa] = useState<Record<string, boolean>>({});
  const [confirmReset, setConfirmReset] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    const state = await getMfaState();
    setFactors(state.factors);
    if (showTeam) {
      const [s, t, m] = await Promise.all([getSecuritySettings(), listAdminMembers(), getTeamMfaStatus()]);
      setSettings(s);
      setTeam(t.members);
      setTeamMfa(m);
    }
    setLoading(false);
  }, [showTeam]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  const audit = (summary: string, status: 'SUCCESS' | 'WARNING' = 'SUCCESS') =>
    logAdminActivity({ actorEmail: member.email, actionType: 'SECURITY_SETTINGS', entityType: 'auth', actionSummary: summary, status });

  const startSetup = async () => {
    setBusy(true);
    setError(null);
    const res = await startTotpEnrollment(member.email);
    setBusy(false);
    if (res.error) setError(res.error);
    else setEnrollment(res);
  };

  const confirmSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollment) return;
    setBusy(true);
    setError(null);
    const res = await confirmTotpEnrollment(enrollment.factorId, code);
    setBusy(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    audit('Turned on 2FA (authenticator app)');
    setEnrollment(null);
    setCode('');
    showToast('2FA is on. You will be asked for a code each time you sign in.');
    void refresh();
  };

  const removeFactor = async (f: MfaFactor) => {
    if (settings?.require2fa) {
      showToast('2FA is required for every admin, so it can’t be turned off. Turn off the store-wide rule first.');
      return;
    }
    if (!confirm('Turn off 2FA for your account? Anyone with your password could then sign in.')) return;
    const res = await removeTotpFactor(f.id);
    if (res.error) {
      showToast(`Couldn't turn off 2FA: ${res.error}`);
      return;
    }
    audit('Turned off 2FA (authenticator app removed)', 'WARNING');
    showToast('2FA turned off for your account.');
    void refresh();
  };

  const saveSettings = async (patch: Partial<AdminSecuritySettings>) => {
    if (patch.require2fa && factors.length === 0) {
      showToast('Set up 2FA on your own account first, so you are not locked out.');
      return;
    }
    const res = await updateSecuritySettings(patch, member.email);
    if (res.error) {
      showToast(`Couldn't save: ${res.error}`);
      return;
    }
    audit(
      patch.require2fa !== undefined
        ? `${patch.require2fa ? 'Required' : 'Stopped requiring'} 2FA for all admins`
        : `Changed login lockout to ${patch.maxFailedLogins ?? settings?.maxFailedLogins} failed tries / ${
            patch.lockoutMinutes ?? settings?.lockoutMinutes
          } min`,
      patch.require2fa === false ? 'WARNING' : 'SUCCESS'
    );
    showToast('Security settings saved.');
    void refresh();
  };

  const doReset = async (email: string) => {
    setConfirmReset(null);
    const res = await resetMember2fa(email);
    if (res.error) {
      showToast(`Couldn't reset 2FA: ${res.error}`);
      return;
    }
    showToast(`2FA reset for ${email}. They can set it up again at their next sign-in.`);
    void refresh();
  };

  if (loading) return <div className={`${card} text-sm text-gray-500`}>Loading 2FA settings…</div>;

  const has2fa = factors.length > 0;

  return (
    <div className="space-y-6">
      {/* My 2FA */}
      <div className={card}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-xl">
            <h3 className="text-sm font-bold text-gray-900">Your two-factor sign-in</h3>
            <p className="text-xs text-gray-500 mt-1">
              After your password, you'll also enter a 6-digit code from an authenticator app on your phone (Google
              Authenticator, Microsoft Authenticator, Authy). Someone who steals your password still can't get in.
            </p>
          </div>
          <span
            className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${
              has2fa ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
          >
            {has2fa ? '2FA ON' : '2FA OFF'}
          </span>
        </div>

        {error && <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">{error}</div>}

        {has2fa ? (
          <div className="mt-4 space-y-2">
            {factors.map((f) => (
              <div key={f.id} className="flex items-center justify-between p-3 rounded-xl bg-gray-50 border border-gray-100">
                <div>
                  <p className="text-xs font-semibold text-gray-800">{f.friendlyName || 'Authenticator app'}</p>
                  <p className="text-[11px] text-gray-500">
                    Added {f.createdAt ? new Date(f.createdAt).toLocaleDateString('en-IN', { dateStyle: 'medium' }) : ''}
                  </p>
                </div>
                <button onClick={() => removeFactor(f)} className={`${btnSecondary} text-red-600 border-red-200 hover:bg-red-50`}>
                  Turn off
                </button>
              </div>
            ))}
            <p className="text-[11px] text-gray-500">Lost your phone? A Super Admin can reset your 2FA from this page.</p>
          </div>
        ) : !enrollment ? (
          <button onClick={startSetup} disabled={busy} className={`${btnPrimary} mt-4`}>
            {busy ? 'Preparing…' : 'Set up 2FA'}
          </button>
        ) : (
          <form onSubmit={confirmSetup} className="mt-4 grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-5 items-start">
            <img
              src={enrollment.qrCode}
              alt="2FA QR code"
              className="w-44 h-44 border border-gray-200 rounded-xl p-2 bg-white mx-auto"
            />
            <div className="space-y-3">
              <ol className="text-xs text-gray-600 space-y-1 list-decimal pl-4">
                <li>Open your authenticator app and scan the QR code.</li>
                <li>Type the 6-digit code it shows, then press Turn on.</li>
              </ol>
              <p className="text-[11px] text-gray-500 break-all">
                Can't scan? Enter this key: <span className="font-mono font-semibold text-gray-800">{enrollment.secret}</span>
              </p>
              <input
                type="text"
                inputMode="numeric"
                required
                maxLength={7}
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  setError(null);
                }}
                placeholder="000000"
                aria-label="6-digit code"
                className={`${inputCls} font-mono text-center tracking-widest max-w-[180px]`}
              />
              <div className="flex gap-2">
                <button type="submit" disabled={busy} className={btnPrimary}>
                  {busy ? 'Checking…' : 'Turn on 2FA'}
                </button>
                <button type="button" onClick={() => setEnrollment(null)} className={btnSecondary}>
                  Cancel
                </button>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* Store-wide rules (Super Admin) */}
      {showTeam && settings && (
        <div className={card}>
          <h3 className="text-sm font-bold text-gray-900">Store-wide sign-in rules</h3>
          <div className="mt-4 space-y-4">
            <label className="flex items-start justify-between gap-4 cursor-pointer">
              <span>
                <span className="block text-xs font-semibold text-gray-800">Require 2FA for every admin</span>
                <span className="block text-[11px] text-gray-500">
                  Admins without 2FA will have to set it up at their next sign-in before they can do anything.
                </span>
              </span>
              <input
                type="checkbox"
                checked={settings.require2fa}
                onChange={(e) => saveSettings({ require2fa: e.target.checked })}
                className="mt-1 w-5 h-5 accent-primary cursor-pointer"
              />
            </label>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveSettings({ maxFailedLogins: settings.maxFailedLogins, lockoutMinutes: settings.lockoutMinutes });
              }}
              className="flex flex-wrap items-end gap-3"
            >
              <label className="block">
                <span className="block text-[11px] font-semibold text-gray-600 mb-1">Lock after failed tries</span>
                <input
                  type="number"
                  min={3}
                  max={20}
                  value={settings.maxFailedLogins}
                  onChange={(e) => setSettings({ ...settings, maxFailedLogins: Number(e.target.value) })}
                  className={`${inputCls} w-28`}
                />
              </label>
              <label className="block">
                <span className="block text-[11px] font-semibold text-gray-600 mb-1">Lock for (minutes)</span>
                <input
                  type="number"
                  min={5}
                  max={1440}
                  value={settings.lockoutMinutes}
                  onChange={(e) => setSettings({ ...settings, lockoutMinutes: Number(e.target.value) })}
                  className={`${inputCls} w-28`}
                />
              </label>
              <button type="submit" className={btnSecondary}>
                Save lockout
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Team 2FA status (Super Admin) */}
      {showTeam && (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
          <div className="px-5 py-3 border-b border-gray-100">
            <h3 className="text-sm font-bold text-gray-900">Team 2FA status</h3>
          </div>
          <table className="w-full text-xs">
            <tbody className="divide-y divide-gray-100">
              {team.map((m) => {
                const on = teamMfa[m.email];
                return (
                  <tr key={m.email}>
                    <td className="px-5 py-2.5">
                      <p className="font-semibold text-gray-800">{m.displayName || m.email}</p>
                      <p className="text-[11px] text-gray-500">
                        {m.email} · {ROLE_LABELS[m.role]}
                      </p>
                    </td>
                    <td className={`px-3 py-2.5 font-bold ${on ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {on ? '2FA on' : '2FA off'}
                    </td>
                    <td className="px-5 py-2.5 text-right">
                      {on && m.email !== member.email && (
                        <button onClick={() => setConfirmReset(m.email)} className={btnSecondary}>
                          Reset 2FA
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {confirmReset && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setConfirmReset(null)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-6">
            <h3 className="text-base font-bold text-gray-900">Reset 2FA for {confirmReset}?</h3>
            <p className="text-sm text-gray-500 mt-1.5">
              Their authenticator app stops working. Only do this if they lost their phone and you've confirmed it's them.
            </p>
            <div className="flex justify-end gap-2 mt-5">
              <button onClick={() => setConfirmReset(null)} className={btnSecondary}>
                Cancel
              </button>
              <button
                onClick={() => doReset(confirmReset)}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 cursor-pointer"
              >
                Reset 2FA
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
