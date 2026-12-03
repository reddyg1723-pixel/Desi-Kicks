/**
 * Cashfree Payment Gateway v3 Service for CraftYourSole
 * Creates orders via /pg/orders, launches Cashfree Web JS SDK v3 modal checkout,
 * and verifies final payment status via GET /pg/orders/{order_id}.
 */

export type CashfreeMode = 'sandbox' | 'production';
export type VerifiedOnlineMethod = 'UPI' | 'Card' | 'NetBanking';

export interface CashfreeCustomer {
  name: string;
  email: string;
  phone: string;
}

export interface CreateCashfreeOrderParams {
  orderNumber: string;
  amount: number;
  customer: CashfreeCustomer;
}

export interface CashfreeCheckoutResult {
  success: boolean;
  paid: boolean;
  notConfigured?: boolean;
  cancelled?: boolean;
  orderId: string;
  paymentSessionId?: string;
  paymentMethod?: VerifiedOnlineMethod;
  cfOrderId?: string | number;
  message?: string;
}

export interface CashfreeVerifyResult {
  success: boolean;
  isPaid: boolean;
  orderStatus: string;
  paymentMethod: VerifiedOnlineMethod;
  cfOrderId?: string | number;
  message?: string;
}

interface CashfreeEnv {
  VITE_CASHFREE_APP_ID?: string;
  VITE_CASHFREE_SECRET_KEY?: string;
  VITE_CASHFREE_ENV?: string;
  [key: string]: string | undefined;
}

interface CashfreeCheckoutOptions {
  paymentSessionId: string;
  redirectTarget?: '_self' | '_blank' | '_top' | '_modal';
}

interface CashfreeCheckoutSDKResponse {
  error?: { message?: string; code?: string; type?: string };
  redirect?: boolean;
  paymentDetails?: { paymentMessage?: string };
}

interface CashfreeSDKInstance {
  checkout: (options: CashfreeCheckoutOptions) => Promise<CashfreeCheckoutSDKResponse>;
}

declare global {
  interface Window {
    Cashfree?: (config: { mode: CashfreeMode }) => CashfreeSDKInstance;
  }
}

const CASHFREE_SDK_URL = 'https://sdk.cashfree.com/js/v3/cashfree.js';
const CASHFREE_API_VERSION = '2025-01-01';

let sdkLoadPromise: Promise<void> | null = null;

function getEnv(): CashfreeEnv {
  try {
    return ((import.meta as unknown as { env?: CashfreeEnv }).env || {}) as CashfreeEnv;
  } catch {
    return {};
  }
}

function cleanEnvValue(value?: string): string {
  return (value || '').replace(/^["']|["']$/g, '').trim();
}

export function getCashfreeConfig(): {
  appId: string;
  secretKey: string;
  mode: CashfreeMode;
  apiBase: string;
} | null {
  const env = getEnv();
  const appId = cleanEnvValue(env.VITE_CASHFREE_APP_ID);
  const secretKey = cleanEnvValue(env.VITE_CASHFREE_SECRET_KEY);

  if (!appId || !secretKey) {
    return null;
  }

  const rawMode = cleanEnvValue(env.VITE_CASHFREE_ENV).toLowerCase();
  const isProdKey = secretKey.includes('_prod_');
  const isTestKey = secretKey.includes('_test_') || appId.toUpperCase().startsWith('TEST');

  const mode: CashfreeMode = isProdKey
    ? 'production'
    : isTestKey
    ? 'sandbox'
    : rawMode === 'sandbox' || rawMode === 'test'
    ? 'sandbox'
    : 'production';

  const apiBase = mode === 'sandbox' ? '/api/cashfree-sandbox' : '/api/cashfree';
  return { appId, secretKey, mode, apiBase };
}

export function isCashfreeConfigured(): boolean {
  return Boolean(getCashfreeConfig());
}

function buildHeaders(config: { appId: string; secretKey: string }): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'x-api-version': CASHFREE_API_VERSION,
    'x-client-id': config.appId,
    'x-client-secret': config.secretKey,
  };
}

/**
 * Dynamically load Cashfree Web JS SDK v3 only when online checkout is needed
 */
export function loadCashfreeSdk(): Promise<void> {
  if (typeof window !== 'undefined' && typeof window.Cashfree === 'function') {
    return Promise.resolve();
  }
  if (sdkLoadPromise) {
    return sdkLoadPromise;
  }

  sdkLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${CASHFREE_SDK_URL}"]`
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          sdkLoadPromise = null;
          reject(new Error('Failed to load Cashfree Checkout SDK'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = CASHFREE_SDK_URL;
    script.async = true;
    script.onload = () => {
      if (typeof window.Cashfree === 'function') {
        resolve();
      } else {
        sdkLoadPromise = null;
        reject(new Error('Cashfree SDK loaded without global initializer'));
      }
    };
    script.onerror = () => {
      sdkLoadPromise = null;
      reject(new Error('Could not load Cashfree Checkout SDK. Check your connection.'));
    };
    document.head.appendChild(script);
  });

  return sdkLoadPromise;
}

function mapPaymentMethod(rawGroup?: string): VerifiedOnlineMethod {
  const g = (rawGroup || '').toLowerCase();
  if (g.includes('card')) return 'Card';
  if (g.includes('net') || g.includes('bank')) return 'NetBanking';
  return 'UPI';
}

/**
 * Verify final payment status directly from Cashfree PG Orders API
 */
export async function verifyCashfreeOrder(orderId: string): Promise<CashfreeVerifyResult> {
  const config = getCashfreeConfig();
  if (!config) {
    return {
      success: false,
      isPaid: false,
      orderStatus: 'UNKNOWN',
      paymentMethod: 'UPI',
      message: 'Cashfree credentials are not configured.',
    };
  }

  try {
    const res = await fetch(`${config.apiBase}/orders/${encodeURIComponent(orderId)}`, {
      method: 'GET',
      headers: buildHeaders(config),
    });

    const data = await res.json();
    if (!res.ok) {
      return {
        success: false,
        isPaid: false,
        orderStatus: 'ERROR',
        paymentMethod: 'UPI',
        message: data?.message || 'Unable to verify payment status with Cashfree.',
      };
    }

    const orderStatus = String(data?.order_status || '').toUpperCase();
    const isPaid = orderStatus === 'PAID';
    let paymentMethod: VerifiedOnlineMethod = 'UPI';

    if (isPaid) {
      try {
        const payRes = await fetch(
          `${config.apiBase}/orders/${encodeURIComponent(orderId)}/payments`,
          {
            method: 'GET',
            headers: buildHeaders(config),
          }
        );
        if (payRes.ok) {
          const payments = await payRes.json();
          if (Array.isArray(payments)) {
            const successTx =
              payments.find((p) => String(p?.payment_status || '').toUpperCase() === 'SUCCESS') ||
              payments[0];
            if (successTx?.payment_group) {
              paymentMethod = mapPaymentMethod(successTx.payment_group);
            }
          }
        }
      } catch {
        // Non-fatal: default to UPI if payment breakdown fetch fails
      }
    }

    return {
      success: true,
      isPaid,
      orderStatus,
      paymentMethod,
      cfOrderId: data?.cf_order_id,
      message: isPaid
        ? 'Payment verified with Cashfree.'
        : `Payment status is ${orderStatus || 'ACTIVE'}.`,
    };
  } catch (err) {
    console.error('[Cashfree Verify Error]', err);
    return {
      success: false,
      isPaid: false,
      orderStatus: 'NETWORK_ERROR',
      paymentMethod: 'UPI',
      message: 'Network error verifying payment with Cashfree.',
    };
  }
}

/**
 * Create a Cashfree Order and open the v3 Checkout modal
 */
export async function initiateCashfreeCheckout(
  params: CreateCashfreeOrderParams
): Promise<CashfreeCheckoutResult> {
  const config = getCashfreeConfig();
  if (!config) {
    return {
      success: false,
      paid: false,
      notConfigured: true,
      orderId: params.orderNumber,
      message:
        'Cashfree Payment Gateway is not configured yet. Add VITE_CASHFREE_APP_ID and VITE_CASHFREE_SECRET_KEY in .env.',
    };
  }

  const sanitizedCustomerId =
    params.customer.email
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 48) || `cust_${Date.now()}`;
  const cleanPhone = params.customer.phone.replace(/\D/g, '').slice(-10) || '9999999999';

  const payload = {
    order_id: params.orderNumber,
    order_amount: Number(params.amount.toFixed(2)),
    order_currency: 'INR',
    customer_details: {
      customer_id: sanitizedCustomerId,
      customer_name: params.customer.name.trim() || 'CraftYourSole Customer',
      customer_email: params.customer.email.trim(),
      customer_phone: cleanPhone,
    },
    order_meta: {
      return_url: `${window.location.origin}/cart?cf_order_id={order_id}`,
    },
    order_note: `CraftYourSole Order #${params.orderNumber}`,
  };

  try {
    const [orderRes] = await Promise.all([
      fetch(`${config.apiBase}/orders`, {
        method: 'POST',
        headers: buildHeaders(config),
        body: JSON.stringify(payload),
      }),
      loadCashfreeSdk(),
    ]);

    const orderData = await orderRes.json();
    if (!orderRes.ok || !orderData?.payment_session_id) {
      console.error('[Cashfree Create Order Error]', orderRes.status, orderData);
      return {
        success: false,
        paid: false,
        orderId: params.orderNumber,
        message:
          orderData?.message ||
          'Could not initiate Cashfree payment session. Please verify your Cashfree keys.',
      };
    }

    if (typeof window.Cashfree !== 'function') {
      return {
        success: false,
        paid: false,
        orderId: params.orderNumber,
        message: 'Cashfree Checkout SDK failed to initialize.',
      };
    }

    const cashfree = window.Cashfree({ mode: config.mode });
    const checkoutResult = await cashfree.checkout({
      paymentSessionId: orderData.payment_session_id,
      redirectTarget: '_modal',
    });

    // Always verify final order status via Cashfree API before fulfilling
    const verification = await verifyCashfreeOrder(params.orderNumber);
    if (verification.isPaid) {
      return {
        success: true,
        paid: true,
        orderId: params.orderNumber,
        paymentSessionId: orderData.payment_session_id,
        paymentMethod: verification.paymentMethod,
        cfOrderId: verification.cfOrderId || orderData.cf_order_id,
        message: 'Payment successful!',
      };
    }

    return {
      success: false,
      paid: false,
      cancelled: Boolean(checkoutResult?.error),
      orderId: params.orderNumber,
      paymentSessionId: orderData.payment_session_id,
      message:
        checkoutResult?.error?.message ||
        'Payment was not completed. Please try again or choose Cash on Delivery.',
    };
  } catch (err) {
    console.error('[Cashfree Checkout Error]', err);
    return {
      success: false,
      paid: false,
      orderId: params.orderNumber,
      message:
        err instanceof Error
          ? err.message
          : 'Network error communicating with Cashfree Payment Gateway.',
    };
  }
}
