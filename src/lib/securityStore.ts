/**
 * Data access for the Security page. Uses the database when per-person admin
 * logins (RBAC) are active, and the older browser-only storage otherwise.
 */
import { supabase } from './supabase';
import { isRbacActive } from './adminAuth';
import { getAuditLogs, getLoginHistory } from './securityService';
import { getStoredBlocklist, saveBlocklist } from './fraudDetection';
import type { AdminAuditLog, FraudBlocklistEntry, LoginSecuritySession } from '../types/security';

export async function fetchAuditLogs(limit = 500): Promise<{ logs: AdminAuditLog[]; error?: string }> {
  if (!isRbacActive() || !supabase) return { logs: getAuditLogs() };
  const { data, error } = await supabase
    .from('audit_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) return { logs: [], error: error.message };
  return {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    logs: (data || []).map((r: any) => ({
      id: r.id,
      timestamp: r.created_at,
      actorEmail: r.actor_email,
      actorRole: r.actor_role || undefined,
      actionType: r.action_type,
      entityType: r.entity_type,
      entityId: r.entity_id || undefined,
      actionSummary: r.action_summary,
      details: r.details || {},
      ipAddress: r.ip_address || undefined,
      deviceAgent: r.user_agent || undefined,
      status: r.status || 'SUCCESS',
    })),
  };
}

export async function fetchLoginHistory(limit = 300): Promise<{ sessions: LoginSecuritySession[]; error?: string }> {
  if (!isRbacActive() || !supabase) return { sessions: getLoginHistory() };
  const { data, error } = await supabase
    .from('login_history')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) return { sessions: [], error: error.message };
  return {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    sessions: (data || []).map((r: any) => ({
      id: r.id,
      userEmail: r.user_email,
      timestamp: r.created_at,
      ipAddress: r.ip_address || '—',
      deviceInfo: r.device_info,
      browser: r.browser || '',
      os: r.os || '',
      locationCity: r.location_city || '',
      status: r.status,
      reason: r.reason || undefined,
    })),
  };
}

/** Signs this admin out everywhere except the current browser. */
export async function signOutOtherDevices(): Promise<{ error?: string }> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  const { error } = await supabase.auth.signOut({ scope: 'others' });
  return error ? { error: error.message } : {};
}

// ─── Fraud blocklist ────────────────────────────────────────────────────────────

export async function fetchBlocklist(): Promise<{ entries: FraudBlocklistEntry[]; error?: string }> {
  if (!isRbacActive() || !supabase) return { entries: getStoredBlocklist() };
  const { data, error } = await supabase.from('fraud_blocklist').select('*').order('created_at', { ascending: false });
  if (error) return { entries: [], error: error.message };
  return {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    entries: (data || []).map((r: any) => ({
      id: r.id,
      type: r.type,
      value: r.value,
      reason: r.reason || '',
      addedAt: r.created_at,
      addedBy: r.added_by || '',
    })),
  };
}

export async function addBlocklistEntries(
  entries: Omit<FraudBlocklistEntry, 'id' | 'addedAt'>[],
  current: FraudBlocklistEntry[]
): Promise<{ error?: string }> {
  if (!isRbacActive() || !supabase) {
    const now = new Date().toISOString();
    const added = entries.map((e, i) => ({ ...e, id: `block-${Date.now()}-${i}`, addedAt: now }));
    saveBlocklist([...added, ...current]);
    return {};
  }
  const { error } = await supabase.from('fraud_blocklist').upsert(
    entries.map((e) => ({ type: e.type, value: e.value.trim(), reason: e.reason, added_by: e.addedBy })),
    { onConflict: 'type,value', ignoreDuplicates: true }
  );
  return error ? { error: error.message } : {};
}

export async function removeBlocklistEntry(id: string, current: FraudBlocklistEntry[]): Promise<{ error?: string }> {
  if (!isRbacActive() || !supabase) {
    saveBlocklist(current.filter((b) => b.id !== id));
    return {};
  }
  const { error } = await supabase.from('fraud_blocklist').delete().eq('id', id);
  return error ? { error: error.message } : {};
}
