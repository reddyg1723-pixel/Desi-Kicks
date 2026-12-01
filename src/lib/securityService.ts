import type {
  AdminAuditLog,
  LoginSecuritySession,
  TwoFactorConfig,
  DatabaseBackupSnapshot,
} from '../types/security';
import { supabase, isSupabaseConfigured } from './supabase';
import { isRbacActive } from './adminAuth';
import { generateBase32Secret, getOtpAuthUrl, generateEmergencyBackupCodes, verifyTotpCode } from './totp';

// ─── Default Seeded Audit Logs ────────────────────────────────────────────────
const DEFAULT_AUDIT_LOGS: AdminAuditLog[] = [
  {
    id: 'log-101',
    timestamp: new Date(Date.now() - 1000 * 60 * 18).toISOString(),
    actorEmail: 'admin@craftyoursole.in',
    actionType: 'ORDER_ACTION',
    entityType: 'order',
    entityId: 'CY-89410',
    actionSummary: 'Order #CY-89410 Accepted: Shifted to SHIPPED and generated Delhivery AWB label #DLHV-783921-IN',
    details: { orderNumber: 'CY-89410', courier: 'Delhivery Surface Express', awb: 'DLHV-783921-IN' },
    ipAddress: '49.36.128.45',
    deviceAgent: 'Chrome 130.0 / macOS Sonoma',
    status: 'SUCCESS',
  },
  {
    id: 'log-102',
    timestamp: new Date(Date.now() - 1000 * 60 * 45).toISOString(),
    actorEmail: 'admin@craftyoursole.in',
    actionType: 'CATALOG_MUTATION',
    entityType: 'product',
    entityId: 'handcrafted-heritage-penny-loafer',
    actionSummary: 'Updated product inventory stocks for "Handcrafted Heritage Penny Loafer" (+20 units UK 9)',
    details: { slug: 'handcrafted-heritage-penny-loafer', updatedVariant: 'UK 9', newStock: 24 },
    ipAddress: '49.36.128.45',
    deviceAgent: 'Chrome 130.0 / macOS Sonoma',
    status: 'SUCCESS',
  },
  {
    id: 'log-103',
    timestamp: new Date(Date.now() - 1000 * 60 * 120).toISOString(),
    actorEmail: 'admin@craftyoursole.in',
    actionType: 'COUPON_MUTATION',
    entityType: 'coupon',
    entityId: 'FESTIVE20',
    actionSummary: 'Created promotional discount code "FESTIVE20" (20% OFF, Min ₹2000)',
    details: { code: 'FESTIVE20', discount: '20%', minOrder: 2000 },
    ipAddress: '49.36.128.45',
    deviceAgent: 'Chrome 130.0 / macOS Sonoma',
    status: 'SUCCESS',
  },
  {
    id: 'log-104',
    timestamp: new Date(Date.now() - 1000 * 60 * 240).toISOString(),
    actorEmail: 'admin@craftyoursole.in',
    actionType: 'FOOTER_UPDATE',
    entityType: 'footer',
    actionSummary: 'Updated Footer CMS: Synchronized 36-Hour Size Exchange Policy & Pan-India Dispatch Badges',
    details: { section: 'footer_content', exchangePolicy: '36-Hour Exchange Only' },
    ipAddress: '49.36.128.45',
    deviceAgent: 'Chrome 130.0 / macOS Sonoma',
    status: 'SUCCESS',
  },
  {
    id: 'log-105',
    timestamp: new Date(Date.now() - 1000 * 60 * 360).toISOString(),
    actorEmail: 'admin@craftyoursole.in',
    actionType: 'AUTH_EVENT',
    entityType: 'auth',
    actionSummary: 'Admin Portal Login: Successfully authenticated with 2-Factor Device verification',
    details: { loginUser: 'admin@craftyoursole.in', sessionType: 'Browser' },
    ipAddress: '49.36.128.45',
    deviceAgent: 'Chrome 130.0 / macOS Sonoma',
    status: 'SUCCESS',
  },
];

// ─── Default Seeded Login History ─────────────────────────────────────────────
const DEFAULT_LOGIN_HISTORY: LoginSecuritySession[] = [
  {
    id: 'sess-current',
    userEmail: 'admin@craftyoursole.in',
    timestamp: new Date().toISOString(),
    ipAddress: '49.36.128.45',
    deviceInfo: 'MacBook Pro · Chrome 130.0',
    browser: 'Chrome 130.0',
    os: 'macOS Sonoma',
    locationCity: 'Bengaluru, KA, India',
    status: 'SUCCESS',
    isCurrentSession: true,
  },
  {
    id: 'sess-prev-1',
    userEmail: 'admin@craftyoursole.in',
    timestamp: new Date(Date.now() - 1000 * 60 * 60 * 22).toISOString(),
    ipAddress: '49.36.128.45',
    deviceInfo: 'MacBook Pro · Chrome 130.0',
    browser: 'Chrome 130.0',
    os: 'macOS Sonoma',
    locationCity: 'Bengaluru, KA, India',
    status: 'SUCCESS',
  },
  {
    id: 'sess-prev-2',
    userEmail: 'admin@craftyoursole.in',
    timestamp: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
    ipAddress: '103.21.144.12',
    deviceInfo: 'iPhone 15 Pro · Mobile Safari 18.0',
    browser: 'Safari Mobile',
    os: 'iOS 18.0',
    locationCity: 'Mumbai, MH, India',
    status: 'SUCCESS',
  },
  {
    id: 'sess-prev-3',
    userEmail: 'admin@craftyoursole.in',
    timestamp: new Date(Date.now() - 1000 * 60 * 60 * 72).toISOString(),
    ipAddress: '182.74.88.19',
    deviceInfo: 'Windows PC · Edge 128.0',
    browser: 'Edge',
    os: 'Windows 11',
    locationCity: 'Delhi NCR, India',
    status: 'FAILED',
  },
];

// ─── Helper: Parse User-Agent ────────────────────────────────────────────────
export function parseClientEnvironment(): { browser: string; os: string; full: string } {
  if (typeof navigator === 'undefined') {
    return { browser: 'Node Client', os: 'Server', full: 'Server Node' };
  }
  const ua = navigator.userAgent;
  let browser = 'Unknown Browser';
  let os = 'Unknown OS';

  if (ua.includes('Chrome')) browser = 'Chrome';
  else if (ua.includes('Safari')) browser = 'Safari';
  else if (ua.includes('Firefox')) browser = 'Firefox';
  else if (ua.includes('Edg')) browser = 'Edge';

  if (ua.includes('Mac OS')) os = 'macOS';
  else if (ua.includes('Windows')) os = 'Windows';
  else if (ua.includes('Android')) os = 'Android';
  else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';
  else if (ua.includes('Linux')) os = 'Linux';

  return {
    browser,
    os,
    full: `${browser} on ${os}`,
  };
}

// ─── 1. AUDIT LOGS MANAGER ────────────────────────────────────────────────────
export function getAuditLogs(): AdminAuditLog[] {
  try {
    const raw = localStorage.getItem('craftyoursole_audit_logs');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // fallback
  }
  return DEFAULT_AUDIT_LOGS;
}

export async function logAdminActivity(
  entry: Omit<AdminAuditLog, 'id' | 'timestamp' | 'ipAddress' | 'deviceAgent'>
): Promise<AdminAuditLog> {
  const env = parseClientEnvironment();
  const newLog: AdminAuditLog = {
    id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: new Date().toISOString(),
    actorEmail: entry.actorEmail || 'admin@craftyoursole.in',
    actionType: entry.actionType,
    entityType: entry.entityType,
    entityId: entry.entityId,
    actionSummary: entry.actionSummary,
    details: entry.details || {},
    ipAddress: undefined, // stamped by the database (real client IP) when RBAC is active
    deviceAgent: env.full,
    status: entry.status || 'SUCCESS',
  };

  // Per-person mode: the database is the source of truth. Actor e-mail, role,
  // IP and time are stamped server-side and entries can't be edited or purged.
  if (isRbacActive() && supabase) {
    try {
      await supabase.from('audit_logs').insert([
        {
          actor_email: newLog.actorEmail,
          action_type: newLog.actionType,
          entity_type: newLog.entityType,
          entity_id: newLog.entityId,
          action_summary: newLog.actionSummary,
          details: newLog.details,
          status: newLog.status,
        },
      ]);
    } catch {
      // ignore
    }
    return newLog;
  }

  try {
    const current = getAuditLogs();
    const updated = [newLog, ...current].slice(0, 300); // keep max 300 logs
    localStorage.setItem('craftyoursole_audit_logs', JSON.stringify(updated));
  } catch {
    // ignore
  }

  // Also sync to Supabase if available
  if (isSupabaseConfigured && supabase) {
    try {
      await supabase.from('audit_logs').insert([
        {
          actor_email: newLog.actorEmail,
          action_type: newLog.actionType,
          entity_type: newLog.entityType,
          entity_id: newLog.entityId,
          action_summary: newLog.actionSummary,
          details: newLog.details,
          ip_address: newLog.ipAddress,
          user_agent: newLog.deviceAgent,
          status: newLog.status,
        },
      ]);
    } catch {
      // ignore
    }
  }

  return newLog;
}

export function clearAuditLogs(): void {
  try {
    localStorage.removeItem('craftyoursole_audit_logs');
    logAdminActivity({
      actorEmail: 'admin@craftyoursole.in',
      actionType: 'SYSTEM_CONFIG',
      entityType: 'system',
      actionSummary: 'Audit log trail was purged by Administrator.',
      status: 'WARNING',
    });
  } catch {
    // ignore
  }
}

export function exportAuditLogsAsCsv(logs: AdminAuditLog[]): string {
  const headers = ['Timestamp', 'Action Type', 'Actor', 'Entity', 'Entity ID', 'Summary', 'Status', 'IP', 'Device'];
  const rows = logs.map((l) => [
    `"${l.timestamp}"`,
    `"${l.actionType}"`,
    `"${l.actorEmail}"`,
    `"${l.entityType}"`,
    `"${l.entityId || ''}"`,
    `"${l.actionSummary.replace(/"/g, '""')}"`,
    `"${l.status}"`,
    `"${l.ipAddress || ''}"`,
    `"${l.deviceAgent || ''}"`,
  ]);
  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

// ─── 2. LOGIN SECURITY & DEVICE HISTORY ─────────────────────────────────────────
export function getLoginHistory(): LoginSecuritySession[] {
  try {
    const raw = localStorage.getItem('craftyoursole_login_history');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // fallback
  }
  return DEFAULT_LOGIN_HISTORY;
}

export function recordLoginAttempt(
  userEmail: string,
  status: LoginSecuritySession['status'],
  reason?: string
): LoginSecuritySession {
  const env = parseClientEnvironment();
  if (isRbacActive() && supabase) {
    void supabase
      .rpc('admin_record_login', {
        p_email: userEmail,
        p_status: status,
        p_device: `${env.os} · ${env.browser}`,
        p_browser: env.browser,
        p_os: env.os,
        p_reason: reason ?? null,
      })
      .then(({ error }) => {
        if (error) console.warn('Could not record login attempt:', error.message);
      });
    if (status === 'SUCCESS') {
      void logAdminActivity({
        actorEmail: userEmail,
        actionType: 'AUTH_EVENT',
        entityType: 'auth',
        actionSummary: `Signed in from ${env.full}`,
        details: { os: env.os, browser: env.browser },
      });
    }
    return {
      id: `sess-${Date.now()}`,
      userEmail,
      timestamp: new Date().toISOString(),
      ipAddress: '',
      deviceInfo: `${env.os} · ${env.browser}`,
      browser: env.browser,
      os: env.os,
      locationCity: '',
      status,
    };
  }
  const session: LoginSecuritySession = {
    id: `sess-${Date.now()}`,
    userEmail,
    timestamp: new Date().toISOString(),
    ipAddress: '',
    deviceInfo: `${env.os} Device · ${env.browser}`,
    browser: env.browser,
    os: env.os,
    locationCity: '',
    status,
    isCurrentSession: status === 'SUCCESS',
  };

  try {
    const current = getLoginHistory();
    // mark older current sessions as not current
    const updated = [
      session,
      ...current.map((s) => ({ ...s, isCurrentSession: false })),
    ].slice(0, 100);
    localStorage.setItem('craftyoursole_login_history', JSON.stringify(updated));

    // Track failed attempts for brute-force protection
    if (status === 'FAILED') {
      const failedRaw = localStorage.getItem('craftyoursole_failed_attempts');
      const failures: number[] = failedRaw ? JSON.parse(failedRaw) : [];
      failures.push(Date.now());
      // retain failures within the last 15 minutes
      const recent = failures.filter((t) => Date.now() - t < 15 * 60 * 1000);
      localStorage.setItem('craftyoursole_failed_attempts', JSON.stringify(recent));
    }
  } catch {
    // ignore
  }

  // Also log to audit trail
  logAdminActivity({
    actorEmail: userEmail,
    actionType: 'AUTH_EVENT',
    entityType: 'auth',
    actionSummary:
      status === 'SUCCESS'
        ? `Successful admin sign-in from ${env.full}`
        : `Failed admin login attempt from ${env.full}`,
    status: status === 'SUCCESS' ? 'SUCCESS' : 'WARNING',
    details: { os: env.os, browser: env.browser },
  });

  return session;
}

export function getBruteForceAlert(): { isAlert: boolean; failedCount: number } {
  try {
    const failedRaw = localStorage.getItem('craftyoursole_failed_attempts');
    if (failedRaw) {
      const failures: number[] = JSON.parse(failedRaw);
      const recent = failures.filter((t) => Date.now() - t < 15 * 60 * 1000);
      return {
        isAlert: recent.length >= 4,
        failedCount: recent.length,
      };
    }
  } catch {
    // ignore
  }
  return { isAlert: false, failedCount: 0 };
}

export function terminateOtherSessions(): void {
  try {
    const current = getLoginHistory();
    const updated = current.map((s) => (s.isCurrentSession ? s : { ...s, isRevoked: true }));
    localStorage.setItem('craftyoursole_login_history', JSON.stringify(updated));
    logAdminActivity({
      actorEmail: 'admin@craftyoursole.in',
      actionType: 'SECURITY_SETTINGS',
      entityType: 'settings',
      actionSummary: 'Terminated all active secondary admin sessions across external devices.',
      status: 'SUCCESS',
    });
  } catch {
    // ignore
  }
}

// ─── 3. TWO-FACTOR AUTHENTICATION (2FA) ───────────────────────────────────────
const DEFAULT_2FA_SECRET = 'JBSWY3DPEHPK3PXP';

export function getTwoFactorConfig(): TwoFactorConfig {
  try {
    const raw = localStorage.getItem('craftyoursole_2fa_config');
    if (raw) return JSON.parse(raw);
  } catch {
    // fallback
  }

  const backupCodeStrings = generateEmergencyBackupCodes(8);
  return {
    isEnabled: false,
    secretKey: DEFAULT_2FA_SECRET,
    authenticatorUrl: getOtpAuthUrl(DEFAULT_2FA_SECRET, 'admin@craftyoursole.in'),
    backupCodes: backupCodeStrings.map((code) => ({ code, used: false })),
    enforceOnAdminLogin: false,
    trustedDevicesEnabled: true,
  };
}

export function saveTwoFactorConfig(cfg: TwoFactorConfig): void {
  try {
    localStorage.setItem('craftyoursole_2fa_config', JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

export function regenerateTwoFactorSecret(): TwoFactorConfig {
  const current = getTwoFactorConfig();
  const newSecret = generateBase32Secret(26);
  const backupCodeStrings = generateEmergencyBackupCodes(8);
  const updated: TwoFactorConfig = {
    ...current,
    secretKey: newSecret,
    authenticatorUrl: getOtpAuthUrl(newSecret, 'admin@craftyoursole.in'),
    backupCodes: backupCodeStrings.map((code) => ({ code, used: false })),
    lastVerifiedAt: undefined,
  };
  saveTwoFactorConfig(updated);
  return updated;
}

export async function verifyAdmin2FA(
  code: string,
  config = getTwoFactorConfig()
): Promise<{ success: boolean; isBackupCode?: boolean; error?: string }> {
  const clean = code.trim().toUpperCase().replace(/\s+/g, '');

  // 1. Check if it matches an unused backup recovery code
  const backupIndex = config.backupCodes.findIndex((b) => b.code.replace('-', '') === clean.replace('-', ''));
  if (backupIndex !== -1) {
    if (config.backupCodes[backupIndex].used) {
      return { success: false, error: 'This emergency backup code has already been used.' };
    }
    // Mark backup code as used
    config.backupCodes[backupIndex].used = true;
    config.backupCodes[backupIndex].usedAt = new Date().toISOString();
    saveTwoFactorConfig(config);
    return { success: true, isBackupCode: true };
  }

  // 2. Check standard 6-digit TOTP
  const isValidTotp = await verifyTotpCode(clean, config.secretKey);
  if (isValidTotp) {
    return { success: true };
  }

  return { success: false, error: 'Invalid 6-digit authenticator code or expired recovery key.' };
}

export function isDeviceTrusted(): boolean {
  try {
    const trustedUntil = localStorage.getItem('craftyoursole_2fa_trusted_until');
    if (trustedUntil && Number(trustedUntil) > Date.now()) {
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

export function trustCurrentDevice(days = 30): void {
  try {
    const expiry = Date.now() + days * 24 * 60 * 60 * 1000;
    localStorage.setItem('craftyoursole_2fa_trusted_until', String(expiry));
  } catch {
    // ignore
  }
}

// ─── 4. DATABASE BACKUP & RECOVERY CONTROLS ────────────────────────────────────
export interface SnapshotDataset {
  products: unknown[];
  orders: unknown[];
  coupons?: unknown[];
  heroSlides?: unknown[];
  auditLogs?: unknown[];
  siteSettings?: unknown;
  returns?: unknown[];
}

export function generateDatabaseBackupSnapshot(
  data: SnapshotDataset,
  userEmail = 'admin@craftyoursole.in'
): DatabaseBackupSnapshot {
  const totalRecords =
    (data.products?.length || 0) +
    (data.orders?.length || 0) +
    (data.coupons?.length || 0) +
    (data.heroSlides?.length || 0) +
    (data.auditLogs?.length || 0) +
    (data.returns?.length || 0);

  return {
    metadata: {
      version: '2.0-craftyoursole-production',
      exportedAt: new Date().toISOString(),
      exportedBy: userEmail,
      source: 'CraftYourSole E-Commerce Engine (Supabase + LocalState)',
      totalRecords,
      counts: {
        products: data.products?.length || 0,
        orders: data.orders?.length || 0,
        coupons: data.coupons?.length || 0,
        heroSlides: data.heroSlides?.length || 0,
        auditLogs: data.auditLogs?.length || 0,
        returns: data.returns?.length || 0,
      },
    },
    data: {
      products: data.products || [],
      orders: data.orders || [],
      coupons: data.coupons || [],
      heroSlides: data.heroSlides || [],
      auditLogs: data.auditLogs || [],
      siteSettings: data.siteSettings || null,
      returns: data.returns || [],
    },
  };
}

export function generatePostgresSqlDump(snapshot: DatabaseBackupSnapshot): string {
  const lines: string[] = [
    '-- ============================================================================== ',
    '-- CRAFTYOURSOLE DATABASE BACKUP RESTORE SCRIPT',
    `-- Exported At: ${snapshot.metadata.exportedAt}`,
    `-- Exported By: ${snapshot.metadata.exportedBy}`,
    `-- Total Records: ${snapshot.metadata.totalRecords}`,
    '-- ============================================================================== ',
    'BEGIN;',
    '',
  ];

  // Export Products
  if (Array.isArray(snapshot.data.products) && snapshot.data.products.length > 0) {
    lines.push('-- 1. RESTORE PRODUCTS');
    snapshot.data.products.forEach((rawProd: unknown) => {
      const p = (rawProd || {}) as Record<string, unknown>;
      const slug = (p.slug as string || '').replace(/'/g, "''");
      const name = (p.name as string || '').replace(/'/g, "''");
      const category = (p.category as string || '').replace(/'/g, "''");
      const price = Number(p.price) || 0;
      const img = (p.img as string || '').replace(/'/g, "''");
      const desc = ((p.description as string) || '').replace(/'/g, "''");
      lines.push(
        `INSERT INTO public.products (slug, name, category, price, img, description, is_active) ` +
        `VALUES ('${slug}', '${name}', '${category}', ${price}, '${img}', '${desc}', true) ` +
        `ON CONFLICT (slug) DO UPDATE SET price = EXCLUDED.price, name = EXCLUDED.name;`
      );
    });
    lines.push('');
  }

  // Export Coupons
  if (Array.isArray(snapshot.data.coupons) && snapshot.data.coupons.length > 0) {
    lines.push('-- 2. RESTORE COUPONS');
    snapshot.data.coupons.forEach((rawCoupon: unknown) => {
      const c = (rawCoupon || {}) as Record<string, unknown>;
      const code = (c.code as string || '').replace(/'/g, "''");
      const discountType = c.discountType === 'FLAT' ? 'FLAT' : 'PERCENT';
      const val = Number(c.value) || 0;
      const minVal = Number(c.minOrderValue) || 0;
      lines.push(
        `INSERT INTO public.coupons (code, discount_type, value, min_order_value, is_active) ` +
        `VALUES ('${code}', '${discountType}', ${val}, ${minVal}, true) ` +
        `ON CONFLICT (code) DO UPDATE SET value = EXCLUDED.value;`
      );
    });
    lines.push('');
  }

  lines.push('COMMIT;');
  return lines.join('\n');
}

export function downloadBlobFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function createLocalRestorePoint(
  data: SnapshotDataset,
  note = 'Manual snapshot backup'
): { id: string; date: string; note: string } {
  const snapshot = generateDatabaseBackupSnapshot(data);
  const point = {
    id: `point-${Date.now()}`,
    date: new Date().toISOString(),
    note,
    snapshot,
  };
  try {
    const raw = localStorage.getItem('craftyoursole_restore_points');
    const points = raw ? JSON.parse(raw) : [];
    const updated = [point, ...points].slice(0, 5); // store up to 5 points
    localStorage.setItem('craftyoursole_restore_points', JSON.stringify(updated));
  } catch {
    // ignore
  }
  return { id: point.id, date: point.date, note };
}

export function getLocalRestorePoints(): Array<{ id: string; date: string; note: string; snapshot: DatabaseBackupSnapshot }> {
  try {
    const raw = localStorage.getItem('craftyoursole_restore_points');
    if (raw) return JSON.parse(raw);
  } catch {
    // fallback
  }
  return [];
}
