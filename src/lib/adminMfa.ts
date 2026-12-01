/**
 * Real per-admin 2FA using Supabase Auth MFA (TOTP authenticator apps), plus the
 * server-side login lockout and security settings from
 * supabase/migrations/20261202_02_admin_security.sql.
 *
 * After an admin with an authenticator signs in with their password, their
 * session is at assurance level "aal1". The database only honours their
 * permissions once they complete the code step and the session becomes "aal2".
 */
import { supabase } from './supabase';

export interface MfaFactor {
  id: string;
  friendlyName?: string;
  createdAt?: string;
}

export interface MfaState {
  currentLevel: string | null;
  nextLevel: string | null;
  factors: MfaFactor[];
}

export async function getMfaState(): Promise<MfaState> {
  if (!supabase) return { currentLevel: null, nextLevel: null, factors: [] };
  const [{ data: aal }, { data: list }] = await Promise.all([
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    supabase.auth.mfa.listFactors(),
  ]);
  const factors = (list?.totp || [])
    .filter((f) => f.status === 'verified')
    .map((f) => ({ id: f.id, friendlyName: f.friendly_name, createdAt: f.created_at }));
  return { currentLevel: aal?.currentLevel ?? null, nextLevel: aal?.nextLevel ?? null, factors };
}

/** True when the signed-in admin has an authenticator but hasn't entered a code yet. */
export function needsChallenge(state: MfaState): boolean {
  return state.nextLevel === 'aal2' && state.currentLevel !== 'aal2';
}

export async function verifyMfaCode(code: string): Promise<{ error?: string }> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  const clean = code.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean)) return { error: 'Enter the 6-digit code from your authenticator app.' };
  const state = await getMfaState();
  const factor = state.factors[0];
  if (!factor) return { error: 'No authenticator is set up on this account.' };
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: clean });
  return error ? { error: 'That code is incorrect or expired. Check your phone and try again.' } : {};
}

export interface EnrollmentStart {
  factorId: string;
  qrCode: string; // SVG data URL
  secret: string;
  error?: string;
}

export async function startTotpEnrollment(label: string): Promise<EnrollmentStart> {
  if (!supabase) return { factorId: '', qrCode: '', secret: '', error: 'Supabase is not configured.' };
  // Clear half-finished enrolments so a fresh QR can be issued.
  const { data: list } = await supabase.auth.mfa.listFactors();
  for (const f of list?.all || []) {
    if (f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: 'totp',
    friendlyName: `${label} ${new Date().toISOString().slice(0, 10)}`,
    issuer: 'CraftYourSole Admin',
  });
  if (error || !data) return { factorId: '', qrCode: '', secret: '', error: error?.message || 'Could not start 2FA setup.' };
  return { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
}

export async function confirmTotpEnrollment(factorId: string, code: string): Promise<{ error?: string }> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  const clean = code.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean)) return { error: 'Enter the 6-digit code shown in your authenticator app.' };
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: clean });
  return error ? { error: 'That code did not match. Make sure your phone clock is set automatically and try again.' } : {};
}

export async function removeTotpFactor(factorId: string): Promise<{ error?: string }> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  const { error } = await supabase.auth.mfa.unenroll({ factorId });
  return error ? { error: error.message } : {};
}

// ─── Security settings ──────────────────────────────────────────────────────────

export interface AdminSecuritySettings {
  require2fa: boolean;
  maxFailedLogins: number;
  lockoutMinutes: number;
  updatedBy?: string | null;
  updatedAt?: string | null;
}

export const DEFAULT_SECURITY_SETTINGS: AdminSecuritySettings = {
  require2fa: false,
  maxFailedLogins: 5,
  lockoutMinutes: 15,
};

export async function getSecuritySettings(): Promise<AdminSecuritySettings> {
  if (!supabase) return DEFAULT_SECURITY_SETTINGS;
  const { data } = await supabase.from('admin_security_settings').select('*').limit(1).maybeSingle();
  if (!data) return DEFAULT_SECURITY_SETTINGS;
  return {
    require2fa: Boolean(data.require_2fa),
    maxFailedLogins: Number(data.max_failed_logins) || 5,
    lockoutMinutes: Number(data.lockout_minutes) || 15,
    updatedBy: data.updated_by,
    updatedAt: data.updated_at,
  };
}

export async function updateSecuritySettings(
  patch: Partial<AdminSecuritySettings>,
  updatedBy: string
): Promise<{ error?: string }> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  const row: Record<string, unknown> = { updated_by: updatedBy, updated_at: new Date().toISOString() };
  if (patch.require2fa !== undefined) row.require_2fa = patch.require2fa;
  if (patch.maxFailedLogins !== undefined) row.max_failed_logins = patch.maxFailedLogins;
  if (patch.lockoutMinutes !== undefined) row.lockout_minutes = patch.lockoutMinutes;
  const { data, error } = await supabase.from('admin_security_settings').update(row).eq('id', true).select('id');
  if (error) return { error: error.message };
  if (!data || data.length === 0) return { error: 'Only a Super Admin who has completed 2FA can change this.' };
  return {};
}

// ─── Team 2FA (Super Admin) ─────────────────────────────────────────────────────

export async function getTeamMfaStatus(): Promise<Record<string, boolean>> {
  if (!supabase) return {};
  const { data, error } = await supabase.rpc('admin_team_mfa_status');
  if (error || !Array.isArray(data)) return {};
  const map: Record<string, boolean> = {};
  data.forEach((r: { email: string; has_2fa: boolean }) => {
    map[r.email] = Boolean(r.has_2fa);
  });
  return map;
}

export async function resetMember2fa(email: string): Promise<{ error?: string }> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  const { error } = await supabase.rpc('admin_reset_member_2fa', { p_email: email });
  return error ? { error: error.message } : {};
}

// ─── Lockout ────────────────────────────────────────────────────────────────────

export async function checkLoginLockout(
  email: string
): Promise<{ locked: boolean; failedCount: number; retryAfterMinutes: number }> {
  if (!supabase) return { locked: false, failedCount: 0, retryAfterMinutes: 0 };
  const { data, error } = await supabase.rpc('admin_login_lockout', { p_email: email.trim().toLowerCase() });
  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row) return { locked: false, failedCount: 0, retryAfterMinutes: 0 };
  return {
    locked: Boolean(row.locked),
    failedCount: Number(row.failed_count) || 0,
    retryAfterMinutes: Number(row.retry_after_minutes) || 0,
  };
}
