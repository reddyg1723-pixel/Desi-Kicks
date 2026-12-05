/**
 * NimbusPost v2 API Service for CraftYourSole / Desi-Kicks
 * Connects to https://api-v2.nimbuspost.com/v2 via /api/nimbuspost proxy
 * using x-api-key and x-api-secret headers.
 */

export interface NimbusPostOrderItem {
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
  items: NimbusPostOrderItem[];
  customer: CustomerAddress;
  paymentMethod: 'UPI' | 'Card' | 'NetBanking' | 'COD';
  totalAmount: number;
  pickupLocation?: string | undefined;
}

export interface NimbusPostOrderResponse {
  success: boolean;
  orderId?: number | string | undefined;
  shipmentId?: number | string | undefined;
  awbCode?: string | undefined;
  courierName?: string | undefined;
  trackingUrl?: string | undefined;
  message?: string | undefined;
  isMock?: boolean | undefined;
}

export interface NimbusPostTrackingResponse {
  success?: boolean;
  trackingUrl?: string;
  currentStatus?: string;
  courier?: string;
  [key: string]: unknown;
}

interface NimbusPostEnv {
  VITE_NIMBUSPOST_API_KEY?: string;
  VITE_NIMBUSPOST_API_SECRET?: string;
  VITE_NIMBUSPOST_TOKEN?: string;
  VITE_NIMBUSPOST_EMAIL?: string;
  VITE_NIMBUSPOST_PASSWORD?: string;
  VITE_NIMBUSPOST_WAREHOUSE_NAME?: string;
  VITE_NIMBUSPOST_WAREHOUSE_ID?: string;
  [key: string]: string | undefined;
}

interface NimbusPostWarehouse {
  warehouse_id: string;
  warehouse_code?: string;
  name?: string;
  display_name?: string;
  status?: string;
  is_primary?: boolean;
}

function getEnv(): NimbusPostEnv {
  try {
    return ((import.meta as unknown as { env?: NimbusPostEnv }).env || {}) as NimbusPostEnv;
  } catch {
    return {};
  }
}

function cleanEnvValue(value?: string): string {
  return (value || '').replace(/^["']|["']$/g, '').trim();
}

// Base API URL (uses Vite dev proxy in dev and Nginx reverse proxy in prod -> https://api-v2.nimbuspost.com/v2)
const API_BASE = '/api/nimbuspost';

let cachedWarehouseId: string | null = null;
let cachedWarehouseKey = '';

function getNimbusPostCredentials(): { apiKey: string; apiSecret: string } | null {
  const env = getEnv();
  const apiKey = cleanEnvValue(env.VITE_NIMBUSPOST_API_KEY || env.VITE_NIMBUSPOST_TOKEN);
  const apiSecret = cleanEnvValue(env.VITE_NIMBUSPOST_API_SECRET || env.VITE_NIMBUSPOST_PASSWORD);

  if (!apiKey || !apiSecret) {
    return null;
  }
  return { apiKey, apiSecret };
}

function buildAuthHeaders(creds: { apiKey: string; apiSecret: string }): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'x-api-key': creds.apiKey,
    'x-api-secret': creds.apiSecret,
  };
}

/**
 * Resolve warehouse_id from NimbusPost v2 /warehouses endpoint
 */
async function resolveWarehouseId(
  creds: { apiKey: string; apiSecret: string },
  preferredName?: string
): Promise<string | undefined> {
  const env = getEnv();
  const explicitId = cleanEnvValue(env.VITE_NIMBUSPOST_WAREHOUSE_ID);
  if (explicitId) return explicitId;

  const targetName = (
    preferredName ||
    cleanEnvValue(env.VITE_NIMBUSPOST_WAREHOUSE_NAME) ||
    ''
  ).toLowerCase();

  const cacheKey = `${creds.apiKey}:${targetName}`;
  if (cachedWarehouseId && cachedWarehouseKey === cacheKey) {
    return cachedWarehouseId;
  }

  try {
    const res = await fetch(`${API_BASE}/warehouses`, {
      method: 'GET',
      headers: buildAuthHeaders(creds),
    });
    if (!res.ok) return undefined;

    const json = await res.json();
    const list: NimbusPostWarehouse[] = Array.isArray(json?.data) ? json.data : [];
    if (list.length === 0) return undefined;

    const match =
      (targetName
        ? list.find(
            (w) =>
              (w.name || '').toLowerCase() === targetName ||
              (w.display_name || '').toLowerCase() === targetName ||
              (w.warehouse_code || '').toLowerCase() === targetName
          )
        : undefined) ||
      list.find((w) => w.is_primary && w.status === 'active') ||
      list.find((w) => w.status === 'active') ||
      list[0];

    if (match?.warehouse_id) {
      cachedWarehouseId = match.warehouse_id;
      cachedWarehouseKey = cacheKey;
      return match.warehouse_id;
    }
  } catch (err) {
    console.warn('[NimbusPost Warehouses Lookup]', err);
  }
  return undefined;
}

export interface NimbusPostConnectionStatus {
  configured: boolean;
  connected: boolean;
  warehouses: { id: string; name: string; status: string; isPrimary: boolean }[];
  message: string;
}

/**
 * Verify NimbusPost v2 credentials are active and return resolved warehouses.
 */
export async function checkNimbusPostStatus(): Promise<NimbusPostConnectionStatus> {
  const creds = getNimbusPostCredentials();
  if (!creds) {
    return {
      configured: false,
      connected: false,
      warehouses: [],
      message: 'Missing VITE_NIMBUSPOST_API_KEY or VITE_NIMBUSPOST_API_SECRET in environment.',
    };
  }

  try {
    const res = await fetch(`${API_BASE}/warehouses`, {
      method: 'GET',
      headers: buildAuthHeaders(creds),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json?.success === false) {
      return {
        configured: true,
        connected: false,
        warehouses: [],
        message: json?.message || json?.error?.detail || `NimbusPost returned HTTP ${res.status}`,
      };
    }

    const list: NimbusPostWarehouse[] = Array.isArray(json?.data) ? json.data : [];
    const warehouses = list.map((w) => ({
      id: String(w.warehouse_id || ''),
      name: String(w.name || w.display_name || w.warehouse_code || 'Unnamed Warehouse'),
      status: String(w.status || 'unknown'),
      isPrimary: Boolean(w.is_primary),
    }));

    return {
      configured: true,
      connected: true,
      warehouses,
      message:
        warehouses.length > 0
          ? `Connected (${warehouses.length} warehouse${warehouses.length === 1 ? '' : 's'})`
          : 'Connected (no warehouses configured in NimbusPost)',
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      warehouses: [],
      message: err instanceof Error ? err.message : 'Network error reaching /api/nimbuspost',
    };
  }
}

/**
 * Verify NimbusPost v2 credentials are active
 */
export async function verifyNimbusPostConnection(): Promise<boolean> {
  const status = await checkNimbusPostStatus();
  return status.connected;
}

/**
 * Create B2C Order in NimbusPost v2 (POST /v2/orders)
 */
export async function createNimbusPostOrder(
  params: CreateOrderParams
): Promise<NimbusPostOrderResponse> {
  const creds = getNimbusPostCredentials();

  if (!creds) {
    console.warn('[NimbusPost] Missing API key/secret in .env. Running in simulation mode.');
    return {
      success: true,
      isMock: true,
      orderId: `NP-ORD-${params.orderNumber}`,
      shipmentId: `SHIP-${Date.now().toString().slice(-6)}`,
      awbCode: undefined,
      courierName: 'NimbusPost Logistics',
      trackingUrl: '',
      message: 'Simulated NimbusPost order created (Add VITE_NIMBUSPOST_API_KEY & VITE_NIMBUSPOST_API_SECRET in .env for live dispatch)',
    };
  }

  const isCod = (params.paymentMethod || '').toUpperCase() === 'COD';
  const totalUnits = params.items.reduce((sum, item) => sum + (item.units || 1), 0) || 1;
  const numericPincode = Number(params.customer.pincode.replace(/\D/g, '').slice(0, 6));
  const numericPhone = Number(params.customer.phone.replace(/\D/g, '').slice(-10));

  const warehouseId = await resolveWarehouseId(creds, params.pickupLocation);

  const payload = {
    order_type: 'b2c',
    payment_mode: isCod ? 'cod' : 'prepaid',
    order_number: params.orderNumber,
    order_date: new Date().toISOString(),
    order_amount: params.totalAmount,
    ...(isCod ? { order_collectable_amount: params.totalAmount } : {}),
    ...(warehouseId ? { warehouse_id: warehouseId } : {}),
    package: {
      weight: Number((totalUnits * 0.9).toFixed(2)), // weight in kg (~0.9 kg per pair)
      length: 30,
      breadth: 20,
      height: 12 * totalUnits,
    },
    shipping_address: {
      name: params.customer.name.trim() || 'Customer',
      address: params.customer.street.trim(),
      city: params.customer.city.trim(),
      state: params.customer.state || 'Karnataka',
      pincode: numericPincode,
      phone: numericPhone,
      email: params.customer.email.trim(),
      country: params.customer.country || 'India',
    },
    items: params.items.map((i) => ({
      name: i.name,
      sku: i.sku || 'CYS-SHOE',
      qty: i.units || 1,
      price: i.selling_price,
      discount: i.discount || 0,
    })),
  };

  try {
    const res = await fetch(`${API_BASE}/orders`, {
      method: 'POST',
      headers: buildAuthHeaders(creds),
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    const record = data?.data && typeof data.data === 'object' ? data.data : data;

    if (res.ok && data?.success !== false) {
      const awb = record?.awb_number || record?.awb || '';
      const courierName = record?.courier_name || 'NimbusPost Logistics';
      const trackingUrl = awb
        ? `https://app.nimbuspost.com/track/${awb}`
        : `https://app.nimbuspost.com/orders`;

      return {
        success: true,
        isMock: false,
        orderId: record?.order_id || record?.id || params.orderNumber,
        shipmentId: record?.shipment_id,
        awbCode: awb || undefined,
        courierName,
        trackingUrl,
        message: awb
          ? 'Live NimbusPost order created & AWB assigned!'
          : 'Live NimbusPost order registered successfully in your dashboard!',
      };
    }

    const errMsg =
      data?.error?.detail ||
      data?.message ||
      'Failed to create order on NimbusPost';
    console.error('[NimbusPost Order Error]', res.status, data);
    return {
      success: false,
      message: errMsg,
    };
  } catch (err) {
    console.error('[NimbusPost Network Error]', err);
    return {
      success: false,
      message: 'Network error communicating with NimbusPost API',
    };
  }
}

/**
 * Fetch Live Order / Tracking Details from NimbusPost v2
 */
export async function trackNimbusPostOrder(
  orderIdOrAwb: string
): Promise<NimbusPostTrackingResponse | null> {
  const creds = getNimbusPostCredentials();
  if (!creds) {
    return {
      success: true,
      trackingUrl: `https://app.nimbuspost.com/track/${orderIdOrAwb}`,
      currentStatus: 'In Transit',
      courier: 'NimbusPost Logistics (Simulated)',
    };
  }

  try {
    const res = await fetch(`${API_BASE}/orders/${encodeURIComponent(orderIdOrAwb)}`, {
      method: 'GET',
      headers: buildAuthHeaders(creds),
    });
    return await res.json();
  } catch (err) {
    console.error('[NimbusPost Tracking Error]', err);
    return null;
  }
}
