export type RewardTransactionType =
  | 'EARN'
  | 'REDEEM'
  | 'EARN_REVERSAL'
  | 'REDEEM_REFUND'
  | 'ADMIN_ADJUST';

export interface RewardTransaction {
  id: string;
  customerEmail?: string | null;
  customerPhone?: string | null;
  orderNumber?: string | null;
  type: RewardTransactionType;
  coins: number;
  description: string;
  createdBy?: string | null;
  createdAt: string;
}

export interface CustomerRewardsSummary {
  balance: number;
  pendingCoins: number;
  lifetimeEarned: number;
  lifetimeRedeemed: number;
  transactions: RewardTransaction[];
  tableReady: boolean;
}

export const DEFAULT_SOLECOIN_EARN_PERCENT = 5;
export const SOLECOIN_EARN_RATE = DEFAULT_SOLECOIN_EARN_PERCENT / 100; // Default 5% cashback in SoleCoins (1 coin = ₹1)
export const SOLECOIN_RATE_STORAGE_KEY = 'cys_solecoins_earn_percent';
export const SOLECOIN_RATE_EVENT = 'cys-solecoins-rate-updated';

/**
 * Clamp and round an admin-configured SoleCoins cashback percentage (0% – 100%).
 */
export function sanitizeSoleCoinRatePercent(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_SOLECOIN_EARN_PERCENT;
  const clamped = Math.min(100, Math.max(0, num));
  return Math.round(clamped * 100) / 100;
}

export function formatSoleCoinPercent(percent: number): string {
  const clean = sanitizeSoleCoinRatePercent(percent);
  return Number.isInteger(clean) ? String(clean) : String(clean);
}

export function readLocalSoleCoinRatePercent(): number {
  if (typeof window === 'undefined') return DEFAULT_SOLECOIN_EARN_PERCENT;
  try {
    const raw = localStorage.getItem(SOLECOIN_RATE_STORAGE_KEY);
    if (raw === null || raw === '') return DEFAULT_SOLECOIN_EARN_PERCENT;
    return sanitizeSoleCoinRatePercent(Number(raw));
  } catch {
    return DEFAULT_SOLECOIN_EARN_PERCENT;
  }
}

export function writeLocalSoleCoinRatePercent(percent: number): number {
  const clean = sanitizeSoleCoinRatePercent(percent);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(SOLECOIN_RATE_STORAGE_KEY, String(clean));
      window.dispatchEvent(new CustomEvent(SOLECOIN_RATE_EVENT, { detail: clean }));
    } catch {
      // ignore storage quota errors
    }
  }
  return clean;
}

/**
 * Computes eligible SoleCoins earned on product spend paid (excluding shipping).
 */
export function calculateEligibleEarnCoins(
  totalAmount: number,
  shippingFee = 0,
  ratePercent?: number
): number {
  const pct =
    ratePercent !== undefined
      ? sanitizeSoleCoinRatePercent(ratePercent)
      : readLocalSoleCoinRatePercent();
  const eligible = Math.max(0, (Number(totalAmount) || 0) - (Number(shippingFee) || 0));
  return Math.max(0, Math.round(eligible * (pct / 100)));
}
