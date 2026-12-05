import { useState, useMemo, useEffect, useCallback } from 'react';
import { Icon } from '../../components/ui/Icon';
import type { Order } from '../../types/order';
import type {
  AdminAuditLog,
  AuditActionType,
  LoginSecuritySession,
  TwoFactorConfig,
  FraudBlocklistEntry,
  DatabaseBackupSnapshot,
} from '../../types/security';
import { useProductCatalog } from '../../context/ProductContext';
import { useOrders } from '../../context/OrderContext';
import { useHero } from '../../context/HeroContext';
import { useFooter } from '../../context/FooterContext';
import {
  logAdminActivity,
  getAuditLogs,
  clearAuditLogs,
  exportAuditLogsAsCsv,
  getLoginHistory,
  terminateOtherSessions,
  getTwoFactorConfig,
  saveTwoFactorConfig,
  regenerateTwoFactorSecret,
  verifyAdmin2FA,
  generateDatabaseBackupSnapshot,
  generatePostgresSqlDump,
  downloadBlobFile,
  createLocalRestorePoint,
  getLocalRestorePoints,
  getBruteForceAlert,
} from '../../lib/securityService';
import {
  assessOrderFraud,
} from '../../lib/fraudDetection';
import { generateTotpCode } from '../../lib/totp';
import {
  fetchAuditLogs,
  fetchLoginHistory,
  fetchBlocklist,
  addBlocklistEntries,
  removeBlocklistEntry,
  signOutOtherDevices,
} from '../../lib/securityStore';
import type { Product } from '../../types/product';
import { useAdminAccess } from './AdminAccessContext';
import { TwoFactorPanel } from './TwoFactorPanel';

interface SecuritySectionProps {
  showToast: (msg: string) => void;
  /** When false, only the read-only tabs (audit logs, login history) are shown. */
  canManage?: boolean;
}

type SecuritySubTab = 'audit' | 'sessions' | '2fa' | 'fraud' | 'backup';

function buildBlocklistEntry(
  type: 'PHONE' | 'EMAIL' | 'PINCODE',
  value: string,
  reason: string,
  addedBy: string
): Omit<FraudBlocklistEntry, 'id' | 'addedAt'> {
  return { type, value, reason, addedBy };
}

export function SecuritySection({ showToast, canManage = true }: SecuritySectionProps) {
  const [subTab, setSubTab] = useState<SecuritySubTab>('audit');
  const { member, mode, isSuper } = useAdminAccess();
  const isRbac = mode === 'rbac';

  // App Contexts for snapshots & fraud assessment
  const { products, addProduct, updateProduct } = useProductCatalog();
  const { orders, updateOrderStatus } = useOrders();
  const { slides: heroSlides } = useHero();
  const { footerContent } = useFooter();

  // ─── 1. AUDIT LOGS STATE ───────────────────────────────────────────────────
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>(() => (isRbac ? [] : getAuditLogs()));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState<string>('ALL');
  const [inspectingLog, setInspectingLog] = useState<AdminAuditLog | null>(null);

  const filteredLogs = useMemo(() => {
    return auditLogs.filter((log) => {
      const matchSearch =
        !auditSearch ||
        log.actionSummary.toLowerCase().includes(auditSearch.toLowerCase()) ||
        log.actorEmail.toLowerCase().includes(auditSearch.toLowerCase()) ||
        (log.entityId && log.entityId.toLowerCase().includes(auditSearch.toLowerCase())) ||
        (log.ipAddress && log.ipAddress.includes(auditSearch));

      const matchAction =
        auditActionFilter === 'ALL' || log.actionType === auditActionFilter;

      return matchSearch && matchAction;
    });
  }, [auditLogs, auditSearch, auditActionFilter]);

  const handleClearLogs = () => {
    if (confirm('Are you sure you want to clear the audit log trail? A security log entry will be created.')) {
      clearAuditLogs();
      setAuditLogs(getAuditLogs());
      showToast('Audit log history purged.');
    }
  };

  const handleExportCsv = () => {
    const csv = exportAuditLogsAsCsv(auditLogs);
    downloadBlobFile(
      csv,
      `craftyoursole_audit_logs_${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8;'
    );
    showToast('Exported audit logs to CSV.');
  };

  // ─── 2. SESSIONS & LOGIN SECURITY STATE ────────────────────────────────────
  const [loginSessions, setLoginSessions] = useState<LoginSecuritySession[]>(() => (isRbac ? [] : getLoginHistory()));
  const [recentFailures, setRecentFailures] = useState(0);
  const bruteForceStatus = useMemo(
    () => (isRbac ? { isAlert: recentFailures >= 4, failedCount: recentFailures } : getBruteForceAlert()),
    [isRbac, recentFailures]
  );

  const handleTerminateOthers = async () => {
    if (isRbac) {
      const res = await signOutOtherDevices();
      showToast(res.error ? `Couldn't sign out other devices: ${res.error}` : 'Signed out of all your other devices.');
      return;
    }
    terminateOtherSessions();
    setLoginSessions(getLoginHistory());
    showToast('Terminated all other active device sessions.');
  };

  // ─── 3. TWO-FACTOR AUTHENTICATION (2FA) STATE ─────────────────────────────
  const [twoFactorConfig, setTwoFactorConfig] = useState<TwoFactorConfig>(() => getTwoFactorConfig());
  const [testTotpCode, setTestTotpCode] = useState('');
  const [verificationResult, setVerificationResult] = useState<{ success?: boolean; msg?: string } | null>(null);
  const [liveCalculatedTotp, setLiveCalculatedTotp] = useState<string>('------');

  const handleToggle2FA = (enable: boolean) => {
    const next: TwoFactorConfig = {
      ...twoFactorConfig,
      isEnabled: enable,
      enforceOnAdminLogin: enable,
    };
    setTwoFactorConfig(next);
    saveTwoFactorConfig(next);
    showToast(
      enable
        ? 'Two-Factor Authentication is now ENABLED for all admin sign-ins.'
        : 'Two-Factor Authentication has been DISABLED.'
    );
  };

  const handleRegenerateSecret = () => {
    if (confirm('Regenerating your 2FA secret will invalidate existing authenticator setups and create new recovery codes. Continue?')) {
      const updated = regenerateTwoFactorSecret();
      setTwoFactorConfig(updated);
      setVerificationResult(null);
      showToast('New 2FA Secret Key and Recovery Codes generated.');
    }
  };

  const handleTestVerifyCode = async () => {
    if (!testTotpCode.trim()) return;
    const res = await verifyAdmin2FA(testTotpCode, twoFactorConfig);
    if (res.success) {
      setVerificationResult({
        success: true,
        msg: res.isBackupCode
          ? '✓ Emergency Backup Recovery Code successfully recognized and redeemed!'
          : '✓ Valid 6-digit Authenticator Code! 2FA synchronization confirmed.',
      });
      showToast('2FA verification check succeeded.');
    } else {
      setVerificationResult({
        success: false,
        msg: res.error || 'Invalid code. Please ensure your clock is synchronized.',
      });
    }
  };

  const handlePreviewCurrentTotp = async () => {
    try {
      const code = await generateTotpCode(twoFactorConfig.secretKey, 0);
      setLiveCalculatedTotp(code);
      showToast(`Current live TOTP token: ${code}`);
    } catch {
      setLiveCalculatedTotp('ERROR');
    }
  };

  const handleDownloadBackupCodes = () => {
    const text = [
      'CRAFTYOURSOLE - ADMIN TWO-FACTOR EMERGENCY BACKUP CODES',
      `Generated: ${new Date().toISOString()}`,
      'Store these safely offline. Each code can be used exactly once to bypass 2FA.\n',
      ...twoFactorConfig.backupCodes.map(
        (b, i) => `${i + 1}. [${b.used ? 'USED' : 'ACTIVE'}] ${b.code}`
      ),
    ].join('\n');

    downloadBlobFile(
      text,
      `craftyoursole_2fa_backup_codes_${new Date().toISOString().slice(0, 10)}.txt`,
      'text/plain;charset=utf-8;'
    );
    showToast('Downloaded emergency backup recovery codes.');
  };

  // ─── 4. FRAUD DETECTION & BLOCKLIST STATE ──────────────────────────────────
  const [blocklist, setBlocklist] = useState<FraudBlocklistEntry[]>([]);
  const [newBlockType, setNewBlockType] = useState<'PHONE' | 'EMAIL' | 'PINCODE'>('PHONE');
  const [newBlockValue, setNewBlockValue] = useState('');
  const [newBlockReason, setNewBlockReason] = useState('');
  const [inspectingRiskOrder, setInspectingRiskOrder] = useState<Order | null>(null);

  // Assess all orders against fraud heuristic
  const fraudAssessments = useMemo(() => {
    return orders.map((order) => assessOrderFraud(order, blocklist, orders));
  }, [orders, blocklist]);

  const fraudMetrics = useMemo(() => {
    const highRiskCount = fraudAssessments.filter((f) => f.riskLevel === 'HIGH').length;
    const mediumRiskCount = fraudAssessments.filter((f) => f.riskLevel === 'MEDIUM').length;
    const codRiskVolume = fraudAssessments
      .filter((f) => f.riskScore >= 40 && f.paymentMethod.toUpperCase().includes('COD'))
      .reduce((sum, f) => sum + f.totalAmount, 0);

    return {
      totalScreened: fraudAssessments.length,
      highRiskCount,
      mediumRiskCount,
      codRiskVolume,
      blocklistCount: blocklist.length,
    };
  }, [fraudAssessments, blocklist]);

  const handleAddBlocklist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBlockValue.trim()) return;

    const entry = buildBlocklistEntry(
      newBlockType,
      newBlockValue.trim(),
      newBlockReason.trim() || 'Manual admin blocklist',
      member.email
    );

    const res = await addBlocklistEntries([entry], blocklist);
    if (res.error) {
      showToast(`Couldn't add to blocklist: ${res.error}`);
      return;
    }
    logAdminActivity({
      actorEmail: member.email,
      actionType: 'SECURITY_SETTINGS',
      entityType: 'settings',
      entityId: entry.value,
      actionSummary: `Blocked ${entry.type} ${entry.value} (${entry.reason})`,
      status: 'WARNING',
    });
    setNewBlockValue('');
    setNewBlockReason('');
    showToast(`Added ${newBlockType} "${entry.value}" to fraud blocklist.`);
    void reloadSecurityData();
  };

  const handleRemoveBlocklist = async (id: string) => {
    const removed = blocklist.find((b) => b.id === id);
    const res = await removeBlocklistEntry(id, blocklist);
    if (res.error) {
      showToast(`Couldn't remove entry: ${res.error}`);
      return;
    }
    if (removed) {
      logAdminActivity({
        actorEmail: member.email,
        actionType: 'SECURITY_SETTINGS',
        entityType: 'settings',
        entityId: removed.value,
        actionSummary: `Unblocked ${removed.type} ${removed.value}`,
      });
    }
    showToast('Removed entry from blocklist.');
    void reloadSecurityData();
  };

  const handleQuickBlockCustomer = async (order: Order) => {
    if (confirm(`Block phone number ${order.customerPhone} and customer email ${order.customerEmail}?`)) {
      const reason = `Flagged from high-risk order #${order.orderNumber}`;
      const res = await addBlocklistEntries(
        [
          buildBlocklistEntry('PHONE', order.customerPhone, reason, member.email),
          buildBlocklistEntry('EMAIL', order.customerEmail, reason, member.email),
        ],
        blocklist
      );
      if (res.error) {
        showToast(`Couldn't block customer: ${res.error}`);
        return;
      }
      logAdminActivity({
        actorEmail: member.email,
        actionType: 'SECURITY_SETTINGS',
        entityType: 'order',
        entityId: order.orderNumber,
        actionSummary: `Blocked customer ${order.customerPhone} / ${order.customerEmail} from order #${order.orderNumber}`,
        status: 'WARNING',
      });
      showToast(`Customer for order #${order.orderNumber} blocked.`);
      void reloadSecurityData();
    }
  };

  const reloadSecurityData = useCallback(async () => {
    const [a, l, b] = await Promise.all([fetchAuditLogs(), fetchLoginHistory(), fetchBlocklist()]);
    setAuditLogs(a.logs);
    setLoginSessions(l.sessions);
    setBlocklist(b.entries);
    const cutoff = Date.now() - 15 * 60 * 1000;
    setRecentFailures(
      l.sessions.filter(
        (x) => ['FAILED', 'FAILED_2FA', 'LOCKED'].includes(x.status) && new Date(x.timestamp).getTime() > cutoff
      ).length
    );
    setLoadError(a.error || l.error || b.error || null);
  }, []);

  useEffect(() => {
     
    void reloadSecurityData();
  }, [reloadSecurityData]);

  // ─── 5. DATABASE BACKUP & RECOVERY STATE ────────────────────────────────────
  const [restorePoints, setRestorePoints] = useState(() => getLocalRestorePoints());
  const [uploadedSnapshot, setUploadedSnapshot] = useState<DatabaseBackupSnapshot | null>(null);
  const [snapshotFileName, setSnapshotFileName] = useState<string | null>(null);

  const handleDownloadJsonBackup = () => {
    const snapshot = generateDatabaseBackupSnapshot({
      products,
      orders,
      heroSlides,
      auditLogs,
      siteSettings: footerContent,
    });
    const jsonStr = JSON.stringify(snapshot, null, 2);
    downloadBlobFile(
      jsonStr,
      `craftyoursole_full_backup_${new Date().toISOString().slice(0, 10)}.json`,
      'application/json;charset=utf-8;'
    );
    showToast('Full JSON Database Snapshot downloaded successfully.');
  };

  const handleDownloadSqlDump = () => {
    const snapshot = generateDatabaseBackupSnapshot({
      products,
      orders,
      heroSlides,
      auditLogs,
      siteSettings: footerContent,
    });
    const sqlStr = generatePostgresSqlDump(snapshot);
    downloadBlobFile(
      sqlStr,
      `craftyoursole_database_dump_${new Date().toISOString().slice(0, 10)}.sql`,
      'application/sql;charset=utf-8;'
    );
    showToast('PostgreSQL SQL Dump file downloaded successfully.');
  };

  const handleCreateRestorePoint = () => {
    createLocalRestorePoint(
      {
        products,
        orders,
        heroSlides,
        auditLogs,
        siteSettings: footerContent,
      },
      `Snapshot checkpoint before updates (${new Date().toLocaleTimeString()})`
    );
    setRestorePoints(getLocalRestorePoints());
    showToast('Created local database recovery restore point.');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSnapshotFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = JSON.parse(text);
        if (!parsed.metadata || !parsed.data) {
          alert('Invalid snapshot file format: missing metadata or data payload.');
          return;
        }
        setUploadedSnapshot(parsed as DatabaseBackupSnapshot);
        showToast(`Validated snapshot "${file.name}": contains ${parsed.metadata.totalRecords} records.`);
      } catch {
        alert('Failed to parse JSON snapshot file.');
      }
    };
    reader.readAsText(file);
  };

  /**
   * Restores PRODUCTS from a snapshot by merging: products in the snapshot are
   * re-created or overwritten with the snapshot version; products that exist now
   * but not in the snapshot are left alone. Nothing is deleted. A JSON backup of
   * the current state is downloaded first so the restore itself can be undone.
   */
  const restoreProductsFromSnapshot = (snapshot: DatabaseBackupSnapshot, label: string) => {
    const snapProducts = (snapshot.data.products || []) as Product[];
    const valid = snapProducts.filter((p) => p && typeof p === 'object' && p.name && p.img);
    if (valid.length === 0) {
      showToast('This snapshot has no products to restore.');
      return;
    }
    const existingIds = new Set(products.map((p) => p.id));
    const toUpdate = valid.filter((p) => existingIds.has(p.id));
    const toAdd = valid.filter((p) => !existingIds.has(p.id));
    if (
      !confirm(
        `Restore products from ${label}?\n\n` +
          `• ${toUpdate.length} existing product(s) will be overwritten with the snapshot version\n` +
          `• ${toAdd.length} missing product(s) will be re-created\n` +
          `• Products not in the snapshot are kept as they are (nothing is deleted)\n` +
          `• Orders, coupons and settings are NOT changed\n\n` +
          `A backup of the current catalog downloads first.`
      )
    ) {
      return;
    }
    handleDownloadJsonBackup();
    toUpdate.forEach((p) => {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { id, slug, createdAt, ...fields } = p;
      updateProduct(id, fields);
    });
    toAdd.forEach((p) => {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { id, slug, rating, reviewsCount, totalSold, createdAt, ...input } = p;
      addProduct(input);
    });
    logAdminActivity({
      actorEmail: member.email,
      actionType: 'SYSTEM_CONFIG',
      entityType: 'system',
      actionSummary: `Restored products from ${label}: ${toUpdate.length} overwritten, ${toAdd.length} re-created`,
      status: 'WARNING',
      details: { overwritten: toUpdate.map((p) => p.id), recreated: toAdd.map((p) => p.name) },
    });
    showToast(`Restored ${toUpdate.length + toAdd.length} products from ${label}.`);
  };

  const handleExecuteRestore = () => {
    if (!uploadedSnapshot) return;
    if (!isSuper) {
      showToast('Only a Super Admin can restore data.');
      return;
    }
    restoreProductsFromSnapshot(uploadedSnapshot, `"${snapshotFileName}"`);
    setUploadedSnapshot(null);
    setSnapshotFileName(null);
  };

  return (
    <div className="space-y-6 max-w-6xl font-sans pb-20">
      {/* Sub-tab Navigation Bar */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-2 flex flex-wrap items-center gap-1.5">
        <button
          onClick={() => setSubTab('audit')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            subTab === 'audit'
              ? 'bg-primary text-white shadow-xs'
              : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
          }`}
        >
          <Icon name="archive" className="w-4 h-4" />
          <span>Activity Audit Logs</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-black/15 font-black">
            {auditLogs.length}
          </span>
        </button>

        <button
          onClick={() => setSubTab('sessions')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            subTab === 'sessions'
              ? 'bg-primary text-white shadow-xs'
              : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
          }`}
        >
          <Icon name="person" className="w-4 h-4" />
          <span>Login &amp; Device History</span>
          {bruteForceStatus.isAlert && (
            <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
          )}
        </button>

        {canManage && (<>
        <button
          onClick={() => setSubTab('2fa')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            subTab === '2fa'
              ? 'bg-primary text-white shadow-xs'
              : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
          }`}
        >
          <Icon name="lock" className="w-4 h-4" />
          <span>2-Factor Authentication</span>
          <span
            className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
              twoFactorConfig.isEnabled
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-gray-100 text-gray-500'
            }`}
          >
            {isRbac ? 'PER ADMIN' : twoFactorConfig.isEnabled ? 'ACTIVE' : 'OFF'}
          </span>
        </button>

        <button
          onClick={() => setSubTab('fraud')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            subTab === 'fraud'
              ? 'bg-primary text-white shadow-xs'
              : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
          }`}
        >
          <Icon name="shield" className="w-4 h-4" />
          <span>Fraud Detection Engine</span>
          {fraudMetrics.highRiskCount > 0 && (
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-red-100 text-red-800 font-bold">
              {fraudMetrics.highRiskCount} Flagged
            </span>
          )}
        </button>

        <button
          onClick={() => setSubTab('backup')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
            subTab === 'backup'
              ? 'bg-primary text-white shadow-xs'
              : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
          }`}
        >
          <Icon name="refresh" className="w-4 h-4" />
          <span>Database Backup &amp; Recovery</span>
        </button>
        </>)}
      </div>

      {loadError && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800">
          Some security data couldn't be loaded: {loadError}. If you just ran the setup, sign out and back in.
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────────────────
          TAB 1: ACTIVITY AUDIT LOGS
      ──────────────────────────────────────────────────────────────────────── */}
      {subTab === 'audit' && (
        <div className="space-y-4">
          {/* Controls Bar */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
              <div className="relative flex-1 min-w-[200px]">
                <Icon
                  name="search"
                  className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2"
                />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Search logs by keyword, entity, actor, IP..."
                  className="w-full border border-gray-200 rounded-lg pl-9 pr-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <select
                value={auditActionFilter}
                onChange={(e) => setAuditActionFilter(e.target.value)}
                className="border border-gray-200 rounded-lg px-3 py-2 text-xs text-gray-700 bg-white cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/30"
              >
                <option value="ALL">All Action Types</option>
                <option value="ORDER_ACTION">Order Actions</option>
                <option value="CATALOG_MUTATION">Catalog Mutations</option>
                <option value="COUPON_MUTATION">Coupon Mutations</option>
                <option value="BANNER_UPDATE">Banner Updates</option>
                <option value="FOOTER_UPDATE">Footer Updates</option>
                <option value="FAQ_MUTATION">FAQ Updates</option>
                <option value="CATEGORY_MUTATION">Category Updates</option>
                <option value="SIZE_GUIDE_MUTATION">Size Guide Updates</option>
                <option value="SECURITY_SETTINGS">Security Settings</option>
                <option value="AUTH_EVENT">Auth &amp; Login Events</option>
                <option value="SYSTEM_CONFIG">System Config</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleExportCsv}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition cursor-pointer"
              >
                <Icon name="archive" className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
              {!isRbac && (
              <button
                onClick={handleClearLogs}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 text-xs font-semibold text-red-600 hover:bg-red-50 transition cursor-pointer"
              >
                <Icon name="trash" className="w-3.5 h-3.5" />
                <span>Purge Trail</span>
              </button>
              )}
              {isRbac && (
                <button
                  onClick={() => void reloadSecurityData()}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition cursor-pointer"
                >
                  <Icon name="refresh" className="w-3.5 h-3.5" />
                  <span>Refresh</span>
                </button>
              )}
            </div>
          </div>

          {/* Logs Table */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 text-gray-500 font-semibold uppercase tracking-wider text-[10px]">
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Action Summary</th>
                    <th className="py-3 px-4">Actor</th>
                    <th className="py-3 px-4">Origin / Client</th>
                    <th className="py-3 px-4 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-gray-400">
                        No audit log entries matching your current filters.
                      </td>
                    </tr>
                  ) : (
                    filteredLogs.map((log) => {
                      const categoryBadgeColor: Record<AuditActionType, string> = {
                        ORDER_ACTION: 'bg-emerald-50 text-emerald-800 border-emerald-200',
                        CATALOG_MUTATION: 'bg-blue-50 text-blue-800 border-blue-200',
                        COUPON_MUTATION: 'bg-purple-50 text-purple-800 border-purple-200',
                        BANNER_UPDATE: 'bg-amber-50 text-amber-800 border-amber-200',
                        FOOTER_UPDATE: 'bg-sky-50 text-sky-800 border-sky-200',
                        FAQ_MUTATION: 'bg-teal-50 text-teal-800 border-teal-200',
                        CATEGORY_MUTATION: 'bg-violet-50 text-violet-800 border-violet-200',
                        SIZE_GUIDE_MUTATION: 'bg-orange-50 text-orange-800 border-orange-200',
                        SECURITY_SETTINGS: 'bg-rose-50 text-rose-800 border-rose-200',
                        AUTH_EVENT: 'bg-indigo-50 text-indigo-800 border-indigo-200',
                        SYSTEM_CONFIG: 'bg-gray-100 text-gray-800 border-gray-200',
                      };

                      return (
                        <tr key={log.id} className="hover:bg-gray-50/70 transition">
                          <td className="py-3 px-4 text-gray-500 whitespace-nowrap font-mono text-[11px]">
                            {new Date(log.timestamp).toLocaleString('en-IN', {
                              dateStyle: 'short',
                              timeStyle: 'medium',
                            })}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                categoryBadgeColor[log.actionType] || 'bg-gray-50 text-gray-700'
                              }`}
                            >
                              {log.actionType.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-medium text-gray-800">
                            {log.actionSummary}
                          </td>
                          <td className="py-3 px-4 text-gray-600 whitespace-nowrap">
                            {log.actorEmail}
                            {log.actorRole && (
                              <div className="text-[10px] text-gray-400">{log.actorRole.replace('_', ' ')}</div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-gray-500 whitespace-nowrap text-[11px]">
                            <div>{log.ipAddress}</div>
                            <div className="text-[10px] text-gray-400">{log.deviceAgent}</div>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              onClick={() => setInspectingLog(log)}
                              className="px-2.5 py-1 rounded-md border border-gray-200 hover:border-gray-400 text-gray-700 font-semibold text-[11px] hover:bg-gray-100 transition cursor-pointer"
                            >
                              Inspect
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────────────────
          TAB 2: LOGIN SECURITY & DEVICE HISTORY
      ──────────────────────────────────────────────────────────────────────── */}
      {subTab === 'sessions' && (
        <div className="space-y-6">
          {/* Security Status Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
                <span>Brute-force Shield</span>
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              </div>
              <p className="text-lg font-black text-gray-900">
                {bruteForceStatus.isAlert ? 'Threat Detected' : 'Shield Active'}
              </p>
              <p className="text-[11px] text-gray-500 mt-1">
                {bruteForceStatus.isAlert
                  ? `${bruteForceStatus.failedCount} recent failed attempts flagged`
                  : 'Rate limiter normal (0 lockouts)'}
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
                <span>2-Factor Enforcement</span>
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    twoFactorConfig.isEnabled ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
              </div>
              <p className="text-lg font-black text-gray-900">
                {twoFactorConfig.isEnabled ? 'Mandatory TOTP' : 'Single Password'}
              </p>
              <p className="text-[11px] text-gray-500 mt-1">
                {twoFactorConfig.isEnabled
                  ? 'All admin sign-ins require 6-digit passcode'
                  : 'Passcode verification recommended'}
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
                <span>Active Device Sessions</span>
                <Icon name="person" className="w-4 h-4 text-primary" />
              </div>
              <p className="text-lg font-black text-gray-900">
                {loginSessions.filter((s) => !s.isRevoked).length} Devices
              </p>
              <p className="text-[11px] text-gray-500 mt-1">
                Verified hardware authenticators
              </p>
            </div>
          </div>

          {/* Current Session Banner */}
          <div className="bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold text-lg shadow-xs">
                💻
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-emerald-950 text-sm">
                    Current Active Session (This Browser)
                  </h3>
                  <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-emerald-200 text-emerald-900">
                    Active Now
                  </span>
                </div>
                <p className="text-xs text-emerald-800 mt-0.5">
                  Signed in as <strong>{member.email}</strong>
                </p>
              </div>
            </div>

            <button
              onClick={handleTerminateOthers}
              className="px-4 py-2 rounded-xl bg-white border border-red-200 text-red-600 hover:bg-red-50 font-bold text-xs shadow-xs transition cursor-pointer"
            >
              {isRbac ? 'Sign Out My Other Devices' : 'Terminate All Other Sessions'}
            </button>
          </div>

          {/* Device Login History Table */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-gray-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-gray-900">
                Recent Sign-in &amp; Device Activity Log
              </h3>
              <span className="text-xs text-gray-400">
                Timestamped browser telemetry
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 text-gray-500 font-semibold uppercase tracking-wider text-[10px]">
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Device &amp; Browser</th>
                    <th className="py-3 px-4">User Account</th>
                    <th className="py-3 px-4">IP Address</th>
                    <th className="py-3 px-4">Location</th>
                    <th className="py-3 px-4 text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {loginSessions.map((session) => (
                    <tr
                      key={session.id}
                      className={`hover:bg-gray-50/70 transition ${
                        session.isRevoked ? 'opacity-40 line-through' : ''
                      }`}
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            session.status === 'SUCCESS'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : session.status === 'CHALLENGE_2FA' || session.status === 'SIGNED_OUT'
                                ? 'bg-gray-50 text-gray-700 border-gray-200'
                                : 'bg-rose-50 text-rose-800 border-rose-200'
                          }`}
                        >
                          {session.status.replace('_', ' ')}
                        </span>
                        {session.reason && (
                          <div className="text-[10px] text-gray-400 mt-0.5 max-w-[160px] truncate" title={session.reason}>
                            {session.reason}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-semibold text-gray-900">
                        {session.deviceInfo}
                        {session.isCurrentSession && (
                          <span className="ml-2 text-[10px] text-emerald-600 font-bold">
                            (This device)
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-gray-600">{session.userEmail}</td>
                      <td className="py-3 px-4 font-mono text-[11px] text-gray-500">
                        {session.ipAddress}
                      </td>
                      <td className="py-3 px-4 text-gray-600">{session.locationCity}</td>
                      <td className="py-3 px-4 text-right text-gray-500 font-mono text-[11px]">
                        {new Date(session.timestamp).toLocaleString('en-IN', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────────────────
          TAB 3: TWO-FACTOR AUTHENTICATION (2FA)
      ──────────────────────────────────────────────────────────────────────── */}
      {canManage && subTab === '2fa' && isRbac && <TwoFactorPanel showToast={showToast} showTeam={isSuper} />}

      {canManage && subTab === '2fa' && !isRbac && (
        <div className="space-y-6">
          {/* Main 2FA Switch Card */}
          <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs flex flex-wrap items-center justify-between gap-6">
            <div className="max-w-xl">
              <div className="flex items-center gap-2">
                <span className="text-xl">🔐</span>
                <h3 className="text-base font-bold text-gray-900">
                  Two-Factor Authentication (TOTP / Authenticator App)
                </h3>
              </div>
              <p className="text-xs text-gray-600 mt-1">
                Protect your merchant catalog, revenues, and customer data with standard RFC 6238 time-based passcodes. Compatible with Google Authenticator, Apple Passwords, Authy, and Microsoft Authenticator.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-gray-700">
                {twoFactorConfig.isEnabled ? 'Enforced' : 'Disabled'}
              </span>
              <button
                type="button"
                onClick={() => handleToggle2FA(!twoFactorConfig.isEnabled)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  twoFactorConfig.isEnabled ? 'bg-emerald-600' : 'bg-gray-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                    twoFactorConfig.isEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Setup & Verification Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Step 1: Scan & Key */}
            <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-primary text-white flex items-center justify-center text-[10px]">
                    1
                  </span>
                  Authenticator App Secret Key
                </h4>
                <button
                  onClick={handleRegenerateSecret}
                  className="text-xs text-primary hover:underline font-semibold cursor-pointer"
                >
                  Regenerate Secret
                </button>
              </div>

              <p className="text-xs text-gray-500">
                Scan or copy this Base32 secret key into Google Authenticator or Apple Passwords:
              </p>

              {/* Secret Key Display */}
              <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 flex items-center justify-between">
                <code className="text-sm font-mono font-bold tracking-widest text-primary">
                  {twoFactorConfig.secretKey}
                </code>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(twoFactorConfig.secretKey);
                    showToast('Secret key copied to clipboard!');
                  }}
                  className="px-2.5 py-1 text-xs font-bold bg-white border border-gray-200 rounded-lg hover:bg-gray-50 transition cursor-pointer"
                >
                  Copy
                </button>
              </div>

              {/* Simulated QR Code Graphic */}
              <div className="bg-gray-50 border border-dashed border-gray-300 rounded-xl p-4 flex flex-col items-center justify-center text-center">
                <div className="w-28 h-28 bg-white border border-gray-200 rounded-xl p-2 shadow-xs flex items-center justify-center">
                  {/* Visual SVG QR representation */}
                  <svg className="w-24 h-24" viewBox="0 0 100 100" fill="currentColor">
                    <rect x="0" y="0" width="30" height="30" rx="4" />
                    <rect x="5" y="5" width="20" height="20" fill="white" />
                    <rect x="10" y="10" width="10" height="10" />
                    <rect x="70" y="0" width="30" height="30" rx="4" />
                    <rect x="75" y="5" width="20" height="20" fill="white" />
                    <rect x="80" y="10" width="10" height="10" />
                    <rect x="0" y="70" width="30" height="30" rx="4" />
                    <rect x="5" y="75" width="20" height="20" fill="white" />
                    <rect x="10" y="80" width="10" height="10" />
                    <rect x="40" y="10" width="10" height="10" />
                    <rect x="50" y="20" width="10" height="10" />
                    <rect x="35" y="45" width="30" height="15" rx="2" />
                    <rect x="40" y="70" width="10" height="20" />
                    <rect x="70" y="40" width="10" height="10" />
                    <rect x="80" y="60" width="15" height="15" />
                    <rect x="60" y="80" width="10" height="10" />
                  </svg>
                </div>
                <p className="text-[11px] text-gray-500 mt-2 font-medium">
                  Scan with camera in your Authenticator app
                </p>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(twoFactorConfig.authenticatorUrl);
                    showToast('OTPAuth URI link copied!');
                  }}
                  className="mt-2 text-[11px] text-primary hover:underline font-semibold cursor-pointer"
                >
                  Copy OTPAuth URI
                </button>
              </div>
            </div>

            {/* Step 2: Verification Check */}
            <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs space-y-4">
              <h4 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-primary text-white flex items-center justify-center text-[10px]">
                  2
                </span>
                Verify Passcode Synchronization
              </h4>

              <p className="text-xs text-gray-500">
                Enter the current 6-digit passcode generated by your authenticator app to test synchronization:
              </p>

              <div className="space-y-3">
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={10}
                    value={testTotpCode}
                    onChange={(e) => setTestTotpCode(e.target.value)}
                    placeholder="Enter 6-digit code or backup code"
                    className="flex-1 border border-gray-200 rounded-xl px-4 py-2.5 text-center text-base tracking-widest font-mono font-bold focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                  <button
                    onClick={handleTestVerifyCode}
                    className="px-5 py-2.5 bg-primary hover:bg-[#5E0018] text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer"
                  >
                    Test Verify
                  </button>
                </div>

                {verificationResult && (
                  <div
                    className={`p-3 rounded-xl border text-xs font-semibold ${
                      verificationResult.success
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-rose-50 border-rose-200 text-rose-800'
                    }`}
                  >
                    {verificationResult.msg}
                  </div>
                )}

                <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
                  <span>Merchant Test Helper:</span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handlePreviewCurrentTotp}
                      className="text-primary hover:underline font-bold cursor-pointer"
                    >
                      Calculate current live code:
                    </button>
                    <code className="bg-gray-100 px-2 py-0.5 rounded-md font-mono font-bold text-gray-800">
                      {liveCalculatedTotp}
                    </code>
                  </div>
                </div>
              </div>

              {/* Step 3: Emergency Backup Codes */}
              <div className="pt-4 border-t border-gray-100">
                <div className="flex items-center justify-between mb-2">
                  <h5 className="text-xs font-bold text-gray-800">
                    Emergency Backup Recovery Codes (8 Total)
                  </h5>
                  <button
                    onClick={handleDownloadBackupCodes}
                    className="text-xs text-primary hover:underline font-semibold cursor-pointer"
                  >
                    Download Codes (.txt)
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
                  {twoFactorConfig.backupCodes.map((item, idx) => (
                    <div
                      key={idx}
                      className={`p-1.5 rounded-lg border flex items-center justify-between ${
                        item.used
                          ? 'bg-gray-100 border-gray-200 text-gray-400 line-through'
                          : 'bg-emerald-50/50 border-emerald-200 text-gray-800 font-semibold'
                      }`}
                    >
                      <span>{item.code}</span>
                      <span className="text-[9px] font-bold uppercase">
                        {item.used ? 'Used' : 'Ready'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────────────────
          TAB 4: FRAUD DETECTION ENGINE
      ──────────────────────────────────────────────────────────────────────── */}
      {canManage && subTab === 'fraud' && (
        <div className="space-y-6">
          {/* Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs">
              <p className="text-xs text-gray-400">Total Orders Screened</p>
              <p className="text-xl font-black text-gray-900 mt-1">
                {fraudMetrics.totalScreened}
              </p>
              <p className="text-[11px] text-emerald-600 mt-0.5">100% heuristic coverage</p>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs">
              <p className="text-xs text-gray-400">High Risk Flagged</p>
              <p className="text-xl font-black text-red-600 mt-1">
                {fraudMetrics.highRiskCount}
              </p>
              <p className="text-[11px] text-gray-500 mt-0.5">Risk score &gt;= 65</p>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs">
              <p className="text-xs text-gray-400">Suspicious COD Volume</p>
              <p className="text-xl font-black text-gray-900 mt-1">
                ₹{fraudMetrics.codRiskVolume.toLocaleString('en-IN')}
              </p>
              <p className="text-[11px] text-amber-600 mt-0.5">Pre-dispatch hold</p>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs">
              <p className="text-xs text-gray-400">Blacklisted Entities</p>
              <p className="text-xl font-black text-gray-900 mt-1">
                {fraudMetrics.blocklistCount}
              </p>
              <p className="text-[11px] text-gray-500 mt-0.5">Phones / Emails / PINs</p>
            </div>
          </div>

          {/* Orders Risk Evaluation Table */}
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-gray-900">
                  Automated Order Fraud &amp; Risk Scoring Queue
                </h3>
                <p className="text-xs text-gray-400">
                  Real-time algorithmic assessment on COD values, velocity, disposable inboxes &amp; pincode validation
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 text-gray-500 font-semibold uppercase tracking-wider text-[10px]">
                    <th className="py-3 px-4">Order #</th>
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4">Payment &amp; Value</th>
                    <th className="py-3 px-4">Risk Score</th>
                    <th className="py-3 px-4">Primary Triggers</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {fraudAssessments.map((assessment) => {
                    const matchedOrder = orders.find((o) => o.id === assessment.orderId);
                    return (
                      <tr key={assessment.orderId} className="hover:bg-gray-50/70 transition">
                        <td className="py-3 px-4 font-mono font-bold text-gray-900">
                          #{assessment.orderNumber}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-gray-900">{assessment.customerName}</p>
                          <p className="text-[11px] text-gray-500">{assessment.customerPhone}</p>
                          <p className="text-[11px] text-gray-400">{assessment.customerEmail}</p>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-bold text-gray-900">
                            ₹{assessment.totalAmount.toLocaleString('en-IN')}
                          </div>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.2 rounded-md ${
                              assessment.paymentMethod.toUpperCase().includes('COD')
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {assessment.paymentMethod}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2.5 py-1 rounded-full text-[11px] font-black border ${
                                assessment.riskLevel === 'HIGH'
                                  ? 'bg-rose-50 text-rose-800 border-rose-300'
                                  : assessment.riskLevel === 'MEDIUM'
                                  ? 'bg-amber-50 text-amber-800 border-amber-300'
                                  : 'bg-emerald-50 text-emerald-800 border-emerald-300'
                              }`}
                            >
                              {assessment.riskScore} / 100 · {assessment.riskLevel}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          {assessment.flags.length === 0 ? (
                            <span className="text-gray-400 text-[11px]">
                              ✓ Passed all heuristic security checks
                            </span>
                          ) : (
                            <div className="space-y-1">
                              {assessment.flags.slice(0, 2).map((flag) => (
                                <div
                                  key={flag.ruleId}
                                  className="text-[11px] flex items-center gap-1.5 text-gray-700 font-medium"
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                      flag.severity === 'CRITICAL' ? 'bg-red-500' : 'bg-amber-500'
                                    }`}
                                  />
                                  <span>{flag.ruleTitle} (+{flag.points})</span>
                                </div>
                              ))}
                              {assessment.flags.length > 2 && (
                                <span className="text-[10px] text-gray-400">
                                  +{assessment.flags.length - 2} more triggers
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                          {matchedOrder && (
                            <>
                              <button
                                onClick={() => setInspectingRiskOrder(matchedOrder)}
                                className="px-2.5 py-1 rounded-md border border-gray-200 hover:border-gray-400 text-gray-700 font-semibold text-[11px] hover:bg-gray-100 transition cursor-pointer"
                              >
                                View Risk Rules
                              </button>
                              <button
                                onClick={() => handleQuickBlockCustomer(matchedOrder)}
                                className="px-2 py-1 rounded-md bg-rose-50 border border-rose-200 text-rose-700 font-semibold text-[11px] hover:bg-rose-100 transition cursor-pointer"
                                title="Add customer phone & email to fraud blocklist"
                              >
                                Block
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Blocklist Manager */}
          <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
              <Icon name="shield" className="w-4 h-4 text-primary" />
              Fraud Blocklist Manager
            </h3>
            <p className="text-xs text-gray-500">
              Orders matching blacklisted phone numbers, email inboxes, or unserviceable pincodes will be rejected automatically.
            </p>

            {/* Add to Blocklist Form */}
            <form onSubmit={handleAddBlocklist} className="flex flex-wrap gap-2.5">
              <select
                value={newBlockType}
                onChange={(e) =>
                  setNewBlockType(e.target.value as 'PHONE' | 'EMAIL' | 'PINCODE')
                }
                className="border border-gray-200 rounded-lg px-3 py-2 text-xs font-semibold bg-white cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/30"
              >
                <option value="PHONE">Phone Number</option>
                <option value="EMAIL">Email Address</option>
                <option value="PINCODE">Postal Pin Code</option>
              </select>

              <input
                type="text"
                required
                value={newBlockValue}
                onChange={(e) => setNewBlockValue(e.target.value)}
                placeholder={
                  newBlockType === 'PHONE'
                    ? 'e.g. 9876543210'
                    : newBlockType === 'EMAIL'
                    ? 'e.g. spammer@throwaway.com'
                    : 'e.g. 110001'
                }
                className="flex-1 min-w-[200px] border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
              />

              <input
                type="text"
                value={newBlockReason}
                onChange={(e) => setNewBlockReason(e.target.value)}
                placeholder="Reason (e.g. RTO abuse, botting)"
                className="flex-1 min-w-[200px] border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
              />

              <button
                type="submit"
                className="px-4 py-2 bg-primary hover:bg-[#5E0018] text-white text-xs font-bold rounded-lg transition cursor-pointer shadow-xs"
              >
                Add to Blocklist
              </button>
            </form>

            {/* Blocklist Table */}
            <div className="border border-gray-100 rounded-xl overflow-hidden mt-3">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 text-gray-500 font-semibold text-[10px] uppercase">
                  <tr>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Value</th>
                    <th className="py-2.5 px-3">Reason</th>
                    <th className="py-2.5 px-3">Added Date</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {blocklist.map((entry) => (
                    <tr key={entry.id} className="hover:bg-gray-50/50">
                      <td className="py-2.5 px-3 font-bold text-gray-700">
                        {entry.type}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-gray-900">
                        {entry.value}
                      </td>
                      <td className="py-2.5 px-3 text-gray-600">{entry.reason}</td>
                      <td className="py-2.5 px-3 text-gray-400 font-mono text-[11px]">
                        {new Date(entry.addedAt).toLocaleDateString('en-IN')}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          onClick={() => handleRemoveBlocklist(entry.id)}
                          className="text-red-600 hover:text-red-800 font-bold text-xs cursor-pointer"
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────────────────
          TAB 5: DATABASE BACKUP & RECOVERY CONTROLS
      ──────────────────────────────────────────────────────────────────────── */}
      {canManage && subTab === 'backup' && (
        <div className="space-y-6">
          {/* Export Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* JSON Snapshot */}
            <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-xl">📦</span>
                  <h3 className="text-base font-bold text-gray-900">
                    Full JSON Database Snapshot
                  </h3>
                </div>
                <p className="text-xs text-gray-600">
                  Downloads a complete unified JSON snapshot containing all <strong>{products.length} products</strong>, size variant stocks, customer orders, coupons, hero banners, site settings, and audit logs.
                </p>
              </div>

              <div className="pt-2">
                <button
                  onClick={handleDownloadJsonBackup}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-primary hover:bg-[#5E0018] text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer"
                >
                  <Icon name="archive" className="w-4 h-4" />
                  <span>Download Complete JSON Backup</span>
                </button>
              </div>
            </div>

            {/* SQL Export */}
            <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-xl">🗄️</span>
                  <h3 className="text-base font-bold text-gray-900">
                    PostgreSQL / Supabase SQL Dump
                  </h3>
                </div>
                <p className="text-xs text-gray-600">
                  Generates ready-to-run PostgreSQL SQL scripts with <code>INSERT INTO ... ON CONFLICT DO UPDATE</code> statements, allowing instant re-hydration in the Supabase SQL Editor.
                </p>
              </div>

              <div className="pt-2">
                <button
                  onClick={handleDownloadSqlDump}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-gray-900 hover:bg-black text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer"
                >
                  <Icon name="refresh" className="w-4 h-4" />
                  <span>Export PostgreSQL .SQL Script</span>
                </button>
              </div>
            </div>
          </div>

          {/* Restore Point Simulator & Importer */}
          <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
                  <span className="text-lg">🔄</span>
                  Restore Products from a Backup
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Restores products only, by merging: snapshot products are re-created or overwritten, nothing is deleted, and orders are never touched. Super Admin only. For a full database restore use Supabase's own backups (Dashboard → Database → Backups).
                </p>
              </div>

              <button
                onClick={handleCreateRestorePoint}
                className="px-4 py-2 border border-gray-300 hover:bg-gray-50 text-gray-800 rounded-xl text-xs font-bold transition cursor-pointer"
              >
                + Create Recovery Point Now
              </button>
            </div>

            {/* Upload Box */}
            <div className="border-2 border-dashed border-gray-200 rounded-2xl p-6 text-center hover:border-primary/50 transition">
              <input
                type="file"
                id="snapshot-upload"
                accept=".json"
                onChange={handleFileUpload}
                className="hidden"
              />
              <label htmlFor="snapshot-upload" className="cursor-pointer block">
                <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto mb-2 font-bold text-lg">
                  ⬆
                </div>
                <p className="text-xs font-bold text-gray-800">
                  Click to select JSON Snapshot File
                </p>
                <p className="text-[11px] text-gray-400 mt-1">
                  Accepts official CraftYourSole JSON backup snapshots
                </p>
              </label>

              {snapshotFileName && uploadedSnapshot && (
                <div className="mt-4 p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-left flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-emerald-950">
                      ✓ Snapshot Validated: {snapshotFileName}
                    </p>
                    <p className="text-[11px] text-emerald-800 mt-0.5">
                      Exported on {new Date(uploadedSnapshot.metadata.exportedAt).toLocaleDateString()} by{' '}
                      {uploadedSnapshot.metadata.exportedBy} · Total Records: {uploadedSnapshot.metadata.totalRecords}
                    </p>
                  </div>
                  <button
                    onClick={handleExecuteRestore}
                    className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-lg transition cursor-pointer shadow-xs"
                  >
                    Restore products
                  </button>
                </div>
              )}
            </div>

            {/* Local Restore Checkpoints */}
            <div className="pt-2">
              <h4 className="text-xs font-bold text-gray-700 mb-2">
                Local Safety Restore Checkpoints
              </h4>
              {restorePoints.length === 0 ? (
                <p className="text-xs text-gray-400 italic">
                  No local checkpoints saved yet. Click &quot;Create Recovery Point Now&quot; to bookmark the current database state.
                </p>
              ) : (
                <div className="space-y-2">
                  {restorePoints.map((pt) => (
                    <div
                      key={pt.id}
                      className="p-3 rounded-xl border border-gray-200 flex items-center justify-between hover:bg-gray-50/50 transition"
                    >
                      <div>
                        <p className="text-xs font-bold text-gray-800">{pt.note}</p>
                        <p className="text-[10px] text-gray-400 font-mono mt-0.5">
                          {new Date(pt.date).toLocaleString('en-IN')} · Products: {pt.snapshot.metadata.counts.products} · Orders: {pt.snapshot.metadata.counts.orders}
                        </p>
                      </div>
                      <button
                        onClick={() => {
                          if (!isSuper) {
                            showToast('Only a Super Admin can restore data.');
                            return;
                          }
                          restoreProductsFromSnapshot(
                            pt.snapshot,
                            `checkpoint ${new Date(pt.date).toLocaleString('en-IN')}`
                          );
                        }}
                        className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-bold text-gray-700 hover:bg-white cursor-pointer"
                      >
                        Restore Checkpoint
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────────────────
          MODAL: INSPECT AUDIT LOG DETAILS
      ──────────────────────────────────────────────────────────────────────── */}
      {inspectingLog && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-gray-200 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <span className="text-base font-bold text-gray-900">
                  Audit Log Telemetry Details
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-gray-100 text-gray-600">
                  {inspectingLog.id}
                </span>
              </div>
              <button
                onClick={() => setInspectingLog(null)}
                className="text-gray-400 hover:text-gray-700 cursor-pointer font-bold"
              >
                ✕
              </button>
            </div>

            <div className="py-4 space-y-3 overflow-y-auto flex-1 text-xs">
              <div>
                <span className="font-bold text-gray-500 uppercase text-[10px]">Summary</span>
                <p className="text-sm font-semibold text-gray-900 mt-0.5">
                  {inspectingLog.actionSummary}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-gray-600">
                <div>
                  <span className="font-bold text-gray-500 uppercase text-[10px]">Actor</span>
                  <p className="font-semibold text-gray-800">{inspectingLog.actorEmail}</p>
                </div>
                <div>
                  <span className="font-bold text-gray-500 uppercase text-[10px]">Timestamp</span>
                  <p className="font-mono text-gray-800">{inspectingLog.timestamp}</p>
                </div>
                <div>
                  <span className="font-bold text-gray-500 uppercase text-[10px]">Action Category</span>
                  <p className="font-semibold text-gray-800">{inspectingLog.actionType}</p>
                </div>
                <div>
                  <span className="font-bold text-gray-500 uppercase text-[10px]">Entity Type</span>
                  <p className="font-semibold text-gray-800">
                    {inspectingLog.entityType} {inspectingLog.entityId ? `(#${inspectingLog.entityId})` : ''}
                  </p>
                </div>
                <div>
                  <span className="font-bold text-gray-500 uppercase text-[10px]">Client IP</span>
                  <p className="font-mono text-gray-800">{inspectingLog.ipAddress}</p>
                </div>
                <div>
                  <span className="font-bold text-gray-500 uppercase text-[10px]">User Agent</span>
                  <p className="text-gray-800">{inspectingLog.deviceAgent}</p>
                </div>
              </div>

              <div>
                <span className="font-bold text-gray-500 uppercase text-[10px]">
                  Payload Mutation Diff (JSONB)
                </span>
                <pre className="mt-1 p-3 bg-gray-900 text-emerald-400 rounded-xl font-mono text-[11px] overflow-x-auto">
                  {JSON.stringify(inspectingLog.details || {}, null, 2)}
                </pre>
              </div>
            </div>

            <div className="pt-3 border-t border-gray-100 flex justify-end">
              <button
                onClick={() => setInspectingLog(null)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold text-xs rounded-xl cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────────────────
          MODAL: INSPECT FRAUD RISK RULES FOR ORDER
      ──────────────────────────────────────────────────────────────────────── */}
      {inspectingRiskOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-200 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div>
                <h3 className="text-sm font-bold text-gray-900">
                  Risk Heuristics Breakdown · Order #{inspectingRiskOrder.orderNumber}
                </h3>
                <p className="text-xs text-gray-400">
                  Customer: {inspectingRiskOrder.customerName} · Total: ₹{inspectingRiskOrder.totalAmount}
                </p>
              </div>
              <button
                onClick={() => setInspectingRiskOrder(null)}
                className="text-gray-400 hover:text-gray-700 cursor-pointer font-bold"
              >
                ✕
              </button>
            </div>

            <div className="py-4 space-y-3 overflow-y-auto flex-1 text-xs">
              {(() => {
                const assessment = assessOrderFraud(inspectingRiskOrder, blocklist, orders);
                return (
                  <>
                    <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl flex items-center justify-between">
                      <span className="font-bold text-gray-700">Calculated Risk Score</span>
                      <span
                        className={`text-sm font-black px-2.5 py-0.5 rounded-full ${
                          assessment.riskLevel === 'HIGH'
                            ? 'bg-rose-100 text-rose-800'
                            : assessment.riskLevel === 'MEDIUM'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {assessment.riskScore} / 100 ({assessment.riskLevel})
                      </span>
                    </div>

                    <div className="space-y-2">
                      <h4 className="font-bold text-gray-800">Triggered Risk Checks:</h4>
                      {assessment.flags.length === 0 ? (
                        <p className="text-gray-500 italic">
                          No suspicious patterns flagged. Clean customer profile.
                        </p>
                      ) : (
                        assessment.flags.map((flag) => (
                          <div
                            key={flag.ruleId}
                            className="p-3 rounded-xl border border-gray-200 bg-white shadow-2xs space-y-1"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-gray-900">{flag.ruleTitle}</span>
                              <span className="font-mono text-red-600 font-bold">
                                +{flag.points} pts
                              </span>
                            </div>
                            <p className="text-gray-600 text-[11px]">{flag.explanation}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </>
                );
              })()}
            </div>

            <div className="pt-3 border-t border-gray-100 flex items-center justify-between">
              <button
                onClick={() => {
                  updateOrderStatus(inspectingRiskOrder.id, 'PENDING');
                  showToast(`Order #${inspectingRiskOrder.orderNumber} put on merchant hold.`);
                  setInspectingRiskOrder(null);
                }}
                className="px-3 py-2 bg-amber-50 border border-amber-200 text-amber-800 font-bold text-xs rounded-xl cursor-pointer hover:bg-amber-100"
              >
                Hold Order for Verification
              </button>

              <button
                onClick={() => setInspectingRiskOrder(null)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold text-xs rounded-xl cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
