export type AuditActionType =
  | 'CATALOG_MUTATION'
  | 'ORDER_ACTION'
  | 'BANNER_UPDATE'
  | 'COUPON_MUTATION'
  | 'FOOTER_UPDATE'
  | 'FAQ_MUTATION'
  | 'CATEGORY_MUTATION'
  | 'SIZE_GUIDE_MUTATION'
  | 'SECURITY_SETTINGS'
  | 'SYSTEM_CONFIG'
  | 'AUTH_EVENT';

export type AuditEntityType =
  | 'product'
  | 'order'
  | 'coupon'
  | 'banner'
  | 'footer'
  | 'faq'
  | 'category'
  | 'size_guide'
  | 'settings'
  | 'auth'
  | 'system';

export interface AdminAuditLog {
  id: string;
  timestamp: string;
  actorEmail: string;
  actionType: AuditActionType;
  entityType: AuditEntityType;
  entityId?: string;
  actionSummary: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
  deviceAgent?: string;
  actorRole?: string;
  status?: 'SUCCESS' | 'WARNING' | 'FAILED';
}

export interface LoginSecuritySession {
  id: string;
  userEmail: string;
  timestamp: string;
  ipAddress: string;
  deviceInfo: string;
  browser: string;
  os: string;
  locationCity: string;
  status: 'SUCCESS' | 'FAILED' | 'LOCKED' | 'CHALLENGE_2FA' | 'FAILED_2FA' | 'SIGNED_OUT';
  reason?: string;
  isCurrentSession?: boolean;
  isRevoked?: boolean;
}

export interface BackupCodeItem {
  code: string;
  used: boolean;
  usedAt?: string;
}

export interface TwoFactorConfig {
  isEnabled: boolean;
  secretKey: string;
  authenticatorUrl: string;
  backupCodes: BackupCodeItem[];
  enforceOnAdminLogin: boolean;
  trustedDevicesEnabled: boolean;
  lastVerifiedAt?: string;
}

export interface FraudRuleFlag {
  ruleId: string;
  ruleTitle: string;
  points: number;
  explanation: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
}

export interface FraudRiskAssessment {
  orderId: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  totalAmount: number;
  paymentMethod: string;
  riskScore: number; // 0 to 100
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  flags: FraudRuleFlag[];
  recommendation: 'APPROVE' | 'MANUAL_VERIFY' | 'REJECT_COD';
  isWhitelisted?: boolean;
  isBlocked?: boolean;
  reviewedAt?: string;
  reviewedBy?: string;
}

export interface FraudBlocklistEntry {
  id: string;
  type: 'PHONE' | 'EMAIL' | 'IP' | 'PINCODE';
  value: string;
  reason: string;
  addedAt: string;
  addedBy: string;
}

export interface DatabaseBackupSnapshot {
  metadata: {
    version: string;
    exportedAt: string;
    exportedBy: string;
    source: string;
    totalRecords: number;
    counts: {
      products: number;
      orders: number;
      coupons: number;
      heroSlides: number;
      auditLogs: number;
      returns: number;
    };
  };
  data: {
    products: unknown[];
    orders: unknown[];
    coupons: unknown[];
    heroSlides: unknown[];
    auditLogs: unknown[];
    siteSettings?: unknown;
    returns?: unknown[];
  };
}
