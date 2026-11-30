/// <reference types="vite/client" />

/**
 * Shiprocket API Service for Desi-Kicks
 * Handles authentication, automated order dispatch, and live courier tracking.
 */

export interface ShiprocketOrderItem {
  name: string;
  sku: string;
  units: number;
  selling_price: number;
  discount?: number | undefined;
}

export interface CustomerAddress {
  name: string;
  email: string;
  phone: string;
  street: string;
  city: string;
  state: string;
  pincode: string;
  country?: string | undefined;
}

export interface CreateOrderParams {
  orderNumber: string;
  items: ShiprocketOrderItem[];
  customer: CustomerAddress;
  paymentMethod: 'UPI' | 'Card' | 'NetBanking' | 'COD';
  totalAmount: number;
  pickupLocation?: string | undefined;
}

export interface ShiprocketOrderResponse {
  success: boolean;
  orderId?: number | string | undefined;
  shipmentId?: number | string | undefined;
  awbCode?: string | undefined;
  courierName?: string | undefined;
  trackingUrl?: string | undefined;
  message?: string | undefined;
  isMock?: boolean | undefined;
}

export interface ShiprocketTrackingResponse {
  success?: boolean;
  trackingUrl?: string;
  currentStatus?: string;
  courier?: string;
  [key: string]: unknown;
}

interface ShiprocketEnv {
  VITE_SHIPROCKET_EMAIL?: string;
  VITE_SHIPROCKET_PASSWORD?: string;
  VITE_SHIPROCKET_PICKUP_LOCATION?: string;
  [key: string]: string | undefined;
}

/**
 * Safe accessor for environment variables that works across all
 * bundler, standalone, and IDE TypeScript language server contexts.
 */
function getEnv(): ShiprocketEnv {
  try {
    return ((import.meta as unknown as { env?: ShiprocketEnv }).env || {}) as ShiprocketEnv;
  } catch {
    return {};
  }
}

const TOKEN_STORAGE_KEY = 'desi_kicks_shiprocket_token';
const TOKEN_EXPIRY_KEY = 'desi_kicks_shiprocket_token_exp';

// Base API URL (uses Vite dev proxy to prevent CORS)
const API_BASE = '/api/shiprocket';

/**
 * Retrieve cached or fresh Shiprocket JWT Token
 */
export async function getShiprocketToken(): Promise<string | null> {
  const env = getEnv();
  const rawEmail = env.VITE_SHIPROCKET_EMAIL || 'care@craftyoursole.in';
  const rawPassword = env.VITE_SHIPROCKET_PASSWORD || '2@7g3sx5PWeMEdlSWjolc5sa&1XwY%zk';
  const email = (rawEmail || '').replace(/^["']|["']$/g, '').trim();
  const password = (rawPassword || '').replace(/^["']|["']$/g, '').trim();

  if (!email || !password) {
    console.warn('[Shiprocket] Missing credentials. Running in simulation mode.');
    return null;
  }

  // Check cached token
  const cachedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
  const expiry = localStorage.getItem(TOKEN_EXPIRY_KEY);
  if (cachedToken && expiry && Date.now() < Number(expiry)) {
    return cachedToken;
  }

  try {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password }),
    });

    if (!res.ok) {
      const errText = await res.text();
      console.error('[Shiprocket Auth Error]', res.status, errText);
      return null;
    }

    const data = await res.json();
    if (data.token) {
      // Tokens are valid for 10 days; cache for 9 days
      const expireAt = Date.now() + 9 * 24 * 60 * 60 * 1000;
      localStorage.setItem(TOKEN_STORAGE_KEY, data.token);
      localStorage.setItem(TOKEN_EXPIRY_KEY, String(expireAt));
      return data.token;
    }
    return null;
  } catch (err) {
    console.error('[Shiprocket Auth Network Error]', err);
    return null;
  }
}

/**
 * Create Order in Shiprocket
 */
export async function createShiprocketOrder(
  params: CreateOrderParams
): Promise<ShiprocketOrderResponse> {
  const token = await getShiprocketToken();

  // If no credentials or mock mode, generate realistic simulation
  // If no credentials or auth failed
  if (!token) {
    const env = getEnv();
    const rawEmail = env.VITE_SHIPROCKET_EMAIL || 'care@craftyoursole.in';
    const rawPassword = env.VITE_SHIPROCKET_PASSWORD || '2@7g3sx5PWeMEdlSWjolc5sa&1XwY%zk';
    const hasConfig = Boolean((rawEmail || '').trim() && (rawPassword || '').trim());

    if (hasConfig) {
      console.error('[Shiprocket] Credentials configured but failed to retrieve token.');
      return {
        success: false,
        isMock: false,
        orderId: `SR-ORD-${params.orderNumber}`,
        message: 'Could not authenticate with Shiprocket API. Please ensure dev server is running and credentials are valid.',
      };
    }

    return {
      success: true,
      isMock: true,
      orderId: `SR-ORD-${params.orderNumber}`,
      shipmentId: `SHIP-${Date.now().toString().slice(-6)}`,
      awbCode: undefined,
      courierName: 'Shiprocket Logistics',
      trackingUrl: '',
      message: 'Simulated Shiprocket order created successfully (Testing Mode)',
    };
  }

  // Format date: YYYY-MM-DD HH:mm
  const now = new Date();
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  const formattedDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}`;

  // Split Name
  const nameParts = params.customer.name.trim().split(' ');
  const firstName = nameParts[0] || 'Customer';
  const lastName = nameParts.slice(1).join(' ') || 'Shopper';

  const env = getEnv();
  const payload = {
    order_id: params.orderNumber,
    order_date: formattedDate,
    pickup_location: params.pickupLocation || env.VITE_SHIPROCKET_PICKUP_LOCATION || 'lohith kumar shoe mart',
    billing_customer_name: firstName,
    billing_last_name: lastName,
    billing_address: params.customer.street,
    billing_city: params.customer.city,
    billing_pincode: params.customer.pincode,
    billing_state: params.customer.state || 'Karnataka',
    billing_country: 'India',
    billing_email: params.customer.email,
    billing_phone: params.customer.phone.replace(/\D/g, '').slice(-10),
    shipping_is_billing: true,
    order_items: params.items.map((i) => ({
      name: i.name,
      sku: i.sku || 'DK-SHOE',
      units: i.units,
      selling_price: i.selling_price,
      discount: i.discount || 0,
      tax: 0,
      hsn: 6404, // Indian GST HSN for Footwear
    })),
    payment_method: (params.paymentMethod || '').toUpperCase() === 'COD' ? 'COD' : 'Prepaid',
    sub_total: params.totalAmount,
    length: 30, // Footwear standard packaging dimensions in cm
    breadth: 20,
    height: 12,
    weight: 0.9, // in kg
  };

  try {
    const res = await fetch(`${API_BASE}/orders/create/adhoc`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    if (res.ok && (data.order_id || data.shipment_id)) {
      let awb = data.awb_code || data.awb || '';
      let courierName = data.courier_name || 'Shiprocket Logistics';

      // Attempt automated courier & AWB assignment
      if (!awb && data.shipment_id) {
        try {
          const assignRes = await fetch(`${API_BASE}/courier/assign/awb`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ shipment_id: data.shipment_id }),
          });
          const assignData = await assignRes.json();
          if (assignData?.response?.data?.awb_code) {
            awb = assignData.response.data.awb_code;
            courierName = assignData.response.data.courier_name || courierName;
          }
        } catch (e) {
          console.warn('[Shiprocket AWB Assignment]', e);
        }
      }

      const trackingUrl = awb
        ? `https://shiprocket.co/tracking/${awb}`
        : `https://app.shiprocket.in/orders`;

      return {
        success: true,
        isMock: false,
        orderId: data.order_id,
        shipmentId: data.shipment_id,
        awbCode: awb || undefined,
        courierName,
        trackingUrl,
        message: awb
          ? 'Live Shiprocket order created & courier dispatched!'
          : 'Live Shiprocket order registered successfully in your dashboard!',
      };
    } else {
      console.warn('[Shiprocket Order Error]', data);
      return {
        success: false,
        message: data.message || 'Failed to create order on Shiprocket',
      };
    }
  } catch (err) {
    console.error('[Shiprocket Network Error]', err);
    return {
      success: false,
      message: 'Network error communicating with Shiprocket API',
    };
  }
}

/**
 * Fetch Live Tracking Details
 */
export async function trackShiprocketOrder(
  awbOrShipmentId: string
): Promise<ShiprocketTrackingResponse | null> {
  const token = await getShiprocketToken();
  if (!token) {
    return {
      success: true,
      trackingUrl: `https://shiprocket.co/tracking/${awbOrShipmentId}`,
      currentStatus: 'In Transit',
      courier: 'BlueDart / Delhivery (Simulated)',
    };
  }

  try {
    const res = await fetch(`${API_BASE}/courier/track/awb/${awbOrShipmentId}`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    return await res.json();
  } catch (err) {
    console.error('[Shiprocket Tracking Error]', err);
    return null;
  }
}
