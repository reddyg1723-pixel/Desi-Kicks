import type { Order } from '../types/order';
import type { FraudRiskAssessment, FraudRuleFlag, FraudBlocklistEntry } from '../types/security';

const DISPOSABLE_EMAIL_DOMAINS = new Set([
  'tempmail.com',
  'mailinator.com',
  '10minutemail.com',
  'guerrillamail.com',
  'throwaway.com',
  'yopmail.com',
  'fakeinbox.com',
  'dispostable.com',
  'sharklasers.com',
  'trashmail.com',
]);

const DEFAULT_BLOCKLIST: FraudBlocklistEntry[] = [
  {
    id: 'block-1',
    type: 'PHONE',
    value: '9999999999',
    reason: 'Repeated COD delivery refusals & fake order botting',
    addedAt: '2026-11-15T10:00:00Z',
    addedBy: 'admin@craftyoursole.in',
  },
  {
    id: 'block-2',
    type: 'EMAIL',
    value: 'fraud-test@trashmail.com',
    reason: 'Chargeback fraud pattern reported by payment gateway',
    addedAt: '2026-11-16T14:30:00Z',
    addedBy: 'admin@craftyoursole.in',
  },
  {
    id: 'block-3',
    type: 'PINCODE',
    value: '000000',
    reason: 'Invalid non-existent pin code blacklisted for courier dispatch',
    addedAt: '2026-11-17T09:15:00Z',
    addedBy: 'admin@craftyoursole.in',
  },
];

export function getStoredBlocklist(): FraudBlocklistEntry[] {
  try {
    const raw = localStorage.getItem('craftyoursole_fraud_blocklist');
    if (raw) return JSON.parse(raw);
  } catch {
    // fallback
  }
  return DEFAULT_BLOCKLIST;
}

export function saveBlocklist(list: FraudBlocklistEntry[]): void {
  try {
    localStorage.setItem('craftyoursole_fraud_blocklist', JSON.stringify(list));
  } catch {
    // ignore
  }
}

/**
 * Assesses an incoming or existing order against heuristic fraud prevention rules
 */
export function assessOrderFraud(
  order: Order,
  blocklist: FraudBlocklistEntry[] = getStoredBlocklist(),
  allOrders: Order[] = []
): FraudRiskAssessment {
  const flags: FraudRuleFlag[] = [];
  let score = 0;

  const phone = (order.customerPhone || '').replace(/\D/g, '');
  const email = (order.customerEmail || '').toLowerCase().trim();
  const emailDomain = email.split('@')[1] || '';
  const pincode = (order.shippingAddress?.pincode || '').trim();
  const isCod = (order.paymentMethod || '').toUpperCase().includes('COD');

  // Rule 1: Explicit Blocklist Checks (Critical +80)
  const isPhoneBlocked = blocklist.some(
    (b) => b.type === 'PHONE' && b.value.replace(/\D/g, '') === phone
  );
  const isEmailBlocked = blocklist.some(
    (b) => b.type === 'EMAIL' && b.value.toLowerCase().trim() === email
  );
  const isPincodeBlocked = blocklist.some(
    (b) => b.type === 'PINCODE' && b.value.trim() === pincode
  );

  if (isPhoneBlocked) {
    score += 80;
    flags.push({
      ruleId: 'BLOCKED_PHONE',
      ruleTitle: 'Blacklisted Phone Number',
      points: 80,
      explanation: `Customer phone (${phone}) matches an entry in the fraud blocklist.`,
      severity: 'CRITICAL',
    });
  }

  if (isEmailBlocked) {
    score += 80;
    flags.push({
      ruleId: 'BLOCKED_EMAIL',
      ruleTitle: 'Blacklisted Email Address',
      points: 80,
      explanation: `Customer email (${email}) is explicitly blacklisted.`,
      severity: 'CRITICAL',
    });
  }

  if (isPincodeBlocked) {
    score += 50;
    flags.push({
      ruleId: 'BLOCKED_PINCODE',
      ruleTitle: 'Blacklisted Postal Pincode',
      points: 50,
      explanation: `Shipping destination pincode (${pincode}) is blacklisted for unserviceability/fraud.`,
      severity: 'CRITICAL',
    });
  }

  // Rule 2: High Value Cash-on-Delivery (COD Risk)
  if (isCod) {
    if (order.totalAmount >= 7500) {
      score += 45;
      flags.push({
        ruleId: 'VERY_HIGH_COD',
        ruleTitle: 'Very High Value COD Order',
        points: 45,
        explanation: `Cash on Delivery total of ₹${order.totalAmount.toLocaleString(
          'en-IN'
        )} exceeds standard threshold (₹7,500), posing high RTO (Return to Origin) cost risk.`,
        severity: 'CRITICAL',
      });
    } else if (order.totalAmount >= 4000) {
      score += 25;
      flags.push({
        ruleId: 'HIGH_COD',
        ruleTitle: 'High Value COD Order',
        points: 25,
        explanation: `COD order total of ₹${order.totalAmount.toLocaleString(
          'en-IN'
        )} exceeds ₹4,000. Recommend pre-dispatch phone verification.`,
        severity: 'WARNING',
      });
    }
  }

  // Rule 3: Disposable or Burner Email Domains
  if (DISPOSABLE_EMAIL_DOMAINS.has(emailDomain)) {
    score += 35;
    flags.push({
      ruleId: 'DISPOSABLE_EMAIL',
      ruleTitle: 'Disposable Email Service',
      points: 35,
      explanation: `Domain "@${emailDomain}" is a recognized temporary/disposable burner inbox provider.`,
      severity: 'WARNING',
    });
  }

  // Rule 4: Pincode Structure Validity (India requires 6 numeric digits)
  if (!/^\d{6}$/.test(pincode)) {
    score += 30;
    flags.push({
      ruleId: 'INVALID_PINCODE_FORMAT',
      ruleTitle: 'Malformed Pin Code',
      points: 30,
      explanation: `Destination pincode "${pincode}" is not a valid 6-digit Indian Postal Code.`,
      severity: 'WARNING',
    });
  }

  // Rule 5: Phone Number Heuristics (Repeated or Dummy Digits)
  if (phone.length !== 10 || /^(\d)\1{9}$/.test(phone) || phone === '1234567890') {
    score += 40;
    flags.push({
      ruleId: 'SUSPICIOUS_PHONE',
      ruleTitle: 'Suspicious Phone Pattern',
      points: 40,
      explanation: `Customer phone number "${order.customerPhone}" appears fake or sequence-generated.`,
      severity: 'CRITICAL',
    });
  }

  // Rule 6: Address Completeness Check
  const addr = (order.shippingAddress?.street || '').trim();
  if (addr.length < 10) {
    score += 15;
    flags.push({
      ruleId: 'INCOMPLETE_ADDRESS',
      ruleTitle: 'Truncated Address Details',
      points: 15,
      explanation: 'Shipping address text is unusually short (< 10 chars), which may cause carrier RTO delivery failure.',
      severity: 'INFO',
    });
  }

  // Rule 7: Rapid Velocity / Multiple Pending Orders
  if (allOrders.length > 0) {
    const matchingPhoneOrders = allOrders.filter(
      (o) =>
        o.id !== order.id &&
        (o.customerPhone || '').replace(/\D/g, '') === phone &&
        (o.orderStatus === 'PENDING' || o.orderStatus === 'PACKING')
    );
    if (matchingPhoneOrders.length >= 2) {
      score += 25;
      flags.push({
        ruleId: 'ORDER_VELOCITY_BURST',
        ruleTitle: 'Multiple Pending Orders Burst',
        points: 25,
        explanation: `Customer has ${matchingPhoneOrders.length} other pending orders awaiting fulfillment from the same phone number.`,
        severity: 'WARNING',
      });
    }
  }

  // Clamp score to 0 - 100
  const finalScore = Math.min(100, Math.max(0, score));

  let riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';
  let recommendation: 'APPROVE' | 'MANUAL_VERIFY' | 'REJECT_COD' = 'APPROVE';

  if (finalScore >= 65) {
    riskLevel = 'HIGH';
    recommendation = isCod ? 'REJECT_COD' : 'MANUAL_VERIFY';
  } else if (finalScore >= 30) {
    riskLevel = 'MEDIUM';
    recommendation = 'MANUAL_VERIFY';
  }

  return {
    orderId: order.id,
    orderNumber: order.orderNumber,
    customerName: order.customerName,
    customerEmail: order.customerEmail,
    customerPhone: order.customerPhone,
    totalAmount: order.totalAmount,
    paymentMethod: order.paymentMethod,
    riskScore: finalScore,
    riskLevel,
    flags,
    recommendation,
    isBlocked: isPhoneBlocked || isEmailBlocked || isPincodeBlocked,
  };
}
