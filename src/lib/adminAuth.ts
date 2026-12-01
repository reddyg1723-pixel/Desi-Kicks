/**
 * Admin authentication & team management on top of Supabase Auth.
 *
 * Each admin signs in with their own e-mail + password (Supabase Auth). Access to
 * /admin is granted only when that verified e-mail has an active row in
 * public.admin_members (see supabase/migrations/20261202_01_admin_rbac.sql).
 *
 * Until that migration is run, `getRbacStatus()` returns 'not_installed' and the
 * admin panel falls back to the legacy single shared login (treated as Super Admin).
 */
import { supabase, isSupabaseConfigured } from './supabase';
import {
  mapAdminMemberRow,
  type AdminMember,
  type AdminPermission,
  type AdminRole,
} from './rbac';

export type RbacStatus = 'ready' | 'not_installed' | 'offline';

let cachedStatus: RbacStatus | null = null;

/** True once the RBAC tables were detected (per-person logins are in use). */
export function isRbacActive(): boolean {
  return cachedStatus === 'ready';
}

/** Detects whether the RBAC tables exist in the connected Supabase project. */
export async function getRbacStatus(force = false): Promise<RbacStatus> {
  if (cachedStatus && !force) return cachedStatus;
  if (!isSupabaseConfigured || !supabase) {
    cachedStatus = 'offline';
    return cachedStatus;
  }
  try {
    // Plain GET (not HEAD) so a missing table returns a readable error body.
    const { error, status } = await supabase.from('admin_members').select('email').limit(1);
    if (!error) {
      cachedStatus = 'ready';
    } else if (
      status === 404 ||
      error.code === 'PGRST205' ||
      error.code === '42P01' ||
      /not find the table|does not exist/i.test(error.message)
    ) {
      cachedStatus = 'not_installed';
    } else {
      // RLS errors etc. still mean the table exists.
      cachedStatus = 'ready';
    }
  } catch {
    cachedStatus = 'offline';
  }
  return cachedStatus;
}

function friendlyAuthError(message: string | undefined): string {
  const m = (message || '').toLowerCase();
  if (m.includes('invalid login credentials')) return 'Incorrect e-mail or password.';
  if (m.includes('email not confirmed')) return 'Please confirm your e-mail first. Check your inbox for the verification link.';
  if (m.includes('user already registered')) return 'An account already exists for this e-mail. Sign in instead, or reset your password.';
  if (m.includes('password should be')) return 'Password must be at least 8 characters.';
  if (m.includes('rate limit')) return 'Too many attempts. Please wait a minute and try again.';
  return message || 'Something went wrong. Please try again.';
}

export interface AdminSignInResult {
  member?: AdminMember;
  error?: string;
}

/** Signs in with Supabase Auth and loads the caller's admin membership. */
export async function signInAdmin(email: string, password: string): Promise<AdminSignInResult> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error) return { error: friendlyAuthError(error.message) };

  const { data, error: rpcError } = await supabase.rpc('admin_sign_in');
  const row = Array.isArray(data) ? data[0] : data;
  if (rpcError || !row) {
    await supabase.auth.signOut();
    return {
      error: rpcError
        ? `Could not load your admin access: ${rpcError.message}`
        : 'This account does not have admin access. Ask a Super Admin to invite you.',
    };
  }
  return { member: mapAdminMemberRow(row) };
}

/** Creates the Supabase Auth account for an invited admin. A confirmation e-mail is sent. */
export async function signUpAdmin(email: string, password: string): Promise<{ error?: string; needsConfirmation?: boolean }> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  if (password.length < 8) return { error: 'Password must be at least 8 characters.' };
  const { data, error } = await supabase.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: { emailRedirectTo: `${window.location.origin}/admin` },
  });
  if (error) return { error: friendlyAuthError(error.message) };
  // Supabase returns a user with no identities when the e-mail is already registered.
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return { error: friendlyAuthError('user already registered') };
  }
  return { needsConfirmation: !data.session };
}

export async function sendAdminPasswordReset(email: string): Promise<{ error?: string }> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo: `${window.location.origin}/admin`,
  });
  return error ? { error: friendlyAuthError(error.message) } : {};
}

export async function updateAdminPassword(password: string): Promise<{ error?: string }> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  if (password.length < 8) return { error: 'Password must be at least 8 characters.' };
  const { error } = await supabase.auth.updateUser({ password });
  return error ? { error: friendlyAuthError(error.message) } : {};
}

/** Returns the signed-in admin's membership, or null if there is no valid admin session. */
export async function getCurrentAdminMember(): Promise<AdminMember | null> {
  if (!supabase) return null;
  const { data: sessionData } = await supabase.auth.getSession();
  const email = sessionData.session?.user?.email?.toLowerCase();
  if (!email) return null;
  const { data, error } = await supabase
    .from('admin_members')
    .select('*')
    .eq('email', email)
    .eq('is_active', true)
    .maybeSingle();
  if (error || !data) return null;
  return mapAdminMemberRow(data);
}

export async function signOutAdmin(): Promise<void> {
  try {
    await supabase?.auth.signOut();
  } catch {
    // ignore
  }
}

// ─── Team management (Super Admin only; enforced by RLS) ─────────────────────────

export async function listAdminMembers(): Promise<{ members: AdminMember[]; error?: string }> {
  if (!supabase) return { members: [], error: 'Supabase is not configured.' };
  const { data, error } = await supabase
    .from('admin_members')
    .select('*')
    .order('created_at', { ascending: true });
  if (error) return { members: [], error: error.message };
  return { members: (data || []).map(mapAdminMemberRow) };
}

export interface AdminMemberInput {
  email: string;
  displayName?: string;
  role: AdminRole;
  permissions: AdminPermission[];
  isActive?: boolean;
}

export async function inviteAdminMember(input: AdminMemberInput, invitedBy: string): Promise<{ error?: string }> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Enter a valid e-mail address.' };
  const { error } = await supabase.from('admin_members').insert({
    email,
    display_name: input.displayName?.trim() || null,
    role: input.role,
    permissions: input.role === 'super_admin' ? [] : input.permissions,
    is_active: input.isActive ?? true,
    invited_by: invitedBy,
  });
  if (error) {
    if (error.code === '23505') return { error: 'This e-mail is already on the team.' };
    return { error: error.message };
  }
  return {};
}

export async function updateAdminMember(
  email: string,
  patch: Partial<Omit<AdminMemberInput, 'email'>>
): Promise<{ error?: string }> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  const row: Record<string, unknown> = {};
  if (patch.displayName !== undefined) row.display_name = patch.displayName.trim() || null;
  if (patch.role !== undefined) row.role = patch.role;
  if (patch.permissions !== undefined) row.permissions = patch.role === 'super_admin' ? [] : patch.permissions;
  if (patch.isActive !== undefined) row.is_active = patch.isActive;
  const { error } = await supabase.from('admin_members').update(row).eq('email', email.toLowerCase());
  return error ? { error: error.message } : {};
}

export async function removeAdminMember(email: string): Promise<{ error?: string }> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  const { error } = await supabase.from('admin_members').delete().eq('email', email.toLowerCase());
  return error ? { error: error.message } : {};
}
