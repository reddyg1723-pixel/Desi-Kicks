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

export const SOLECOIN_EARN_RATE = 0.05; // 5% cashback in SoleCoins (1 coin = ₹1)

/**
 * Computes eligible SoleCoins earned (5% rounded) on product spend paid (excluding shipping).
 */
export function calculateEligibleEarnCoins(totalAmount: number, shippingFee = 0): number {
  const eligible = Math.max(0, (Number(totalAmount) || 0) - (Number(shippingFee) || 0));
  return Math.max(0, Math.round(eligible * SOLECOIN_EARN_RATE));
}
