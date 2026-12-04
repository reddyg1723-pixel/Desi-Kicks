export interface DeliverySettings {
  /** Standard flat delivery fee in INR (0 = Free delivery). */
  standardFee: number;
  /** Subtotal threshold in INR for free standard delivery (0 = no free threshold; standardFee always applies). */
  freeDeliveryThreshold: number;
  /** Optional extra handling charge in INR when Cash on Delivery (COD) is chosen (0 = no COD fee). */
  codFee: number;
  /** Default estimated delivery window shown at checkout and on new orders. */
  estimatedDelivery: string;
}

export const DEFAULT_DELIVERY_SETTINGS: DeliverySettings = {
  standardFee: 0,
  freeDeliveryThreshold: 0,
  codFee: 0,
  estimatedDelivery: '3-5 Business Days',
};

export interface DeliveryChargeBreakdown {
  baseShipping: number;
  codSurcharge: number;
  totalFee: number;
  amountForFreeDelivery: number;
  qualifiesForFreeDelivery: boolean;
}

export function sanitizeDeliverySettings(raw: Partial<DeliverySettings> | null | undefined): DeliverySettings {
  const num = (val: unknown, fallback: number) => {
    const parsed = typeof val === 'number' ? val : Number(val);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : fallback;
  };
  return {
    standardFee: num(raw?.standardFee, DEFAULT_DELIVERY_SETTINGS.standardFee),
    freeDeliveryThreshold: num(raw?.freeDeliveryThreshold, DEFAULT_DELIVERY_SETTINGS.freeDeliveryThreshold),
    codFee: num(raw?.codFee, DEFAULT_DELIVERY_SETTINGS.codFee),
    estimatedDelivery:
      typeof raw?.estimatedDelivery === 'string' && raw.estimatedDelivery.trim()
        ? raw.estimatedDelivery.trim()
        : DEFAULT_DELIVERY_SETTINGS.estimatedDelivery,
  };
}

export function calculateDeliveryCharge(
  settings: DeliverySettings,
  subtotal: number,
  paymentMethod: 'online' | 'cod' | 'UPI' | 'Card' | 'NetBanking' | 'COD' = 'online',
): DeliveryChargeBreakdown {
  const cleanSubtotal = Math.max(0, subtotal);
  const threshold = Math.max(0, settings.freeDeliveryThreshold);
  const standardFee = Math.max(0, settings.standardFee);
  const qualifiesForFreeDelivery =
    standardFee === 0 || (threshold > 0 && cleanSubtotal >= threshold);

  const baseShipping = qualifiesForFreeDelivery ? 0 : standardFee;
  const isCod = paymentMethod === 'cod' || paymentMethod === 'COD';
  const codSurcharge = isCod ? Math.max(0, settings.codFee) : 0;
  const totalFee = baseShipping + codSurcharge;
  const amountForFreeDelivery =
    !qualifiesForFreeDelivery && threshold > 0 ? Math.max(0, threshold - cleanSubtotal) : 0;

  return {
    baseShipping,
    codSurcharge,
    totalFee,
    amountForFreeDelivery,
    qualifiesForFreeDelivery,
  };
}

export function formatDeliveryHeadline(settings: DeliverySettings): string {
  if (settings.standardFee <= 0 && settings.codFee <= 0) {
    return 'Free express delivery across India';
  }
  if (settings.standardFee <= 0 && settings.codFee > 0) {
    return `Free prepaid delivery · COD handling ₹${settings.codFee.toLocaleString('en-IN')}`;
  }
  if (settings.freeDeliveryThreshold > 0) {
    return `Delivery ₹${settings.standardFee.toLocaleString('en-IN')} · Free above ₹${settings.freeDeliveryThreshold.toLocaleString('en-IN')}`;
  }
  return `Standard delivery ₹${settings.standardFee.toLocaleString('en-IN')} across India`;
}
