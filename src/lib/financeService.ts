/**
 * Finance helpers: expense log (Supabase `expenses` table) and revenue / GST / P&L
 * calculations over orders.
 *
 * GST figures are ESTIMATES for bookkeeping. Store prices are treated as
 * GST-inclusive and the tax is backed out per item using the configured slabs.
 */
import { supabase } from './supabase';
import type { Order } from '../types/order';

export const EXPENSE_CATEGORIES = [
  'Inventory / stock purchase',
  'Shipping & courier',
  'Packaging',
  'Marketing & ads',
  'Payment gateway fees',
  'Salaries & wages',
  'Rent & utilities',
  'Software & subscriptions',
  'Returns & refunds',
  'Other',
] as const;

export interface ExpenseEntry {
  id: string;
  expenseDate: string; // YYYY-MM-DD
  category: string;
  description?: string | null;
  amount: number; // total paid, including GST
  gstAmount: number; // input GST inside `amount`
  paymentMode?: string | null;
  reference?: string | null;
  createdBy?: string | null;
  createdAt?: string;
}

export type ExpenseInput = Omit<ExpenseEntry, 'id' | 'createdAt'>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapExpense(row: any): ExpenseEntry {
  return {
    id: row.id,
    expenseDate: row.expense_date,
    category: row.category,
    description: row.description,
    amount: Number(row.amount) || 0,
    gstAmount: Number(row.gst_amount) || 0,
    paymentMode: row.payment_mode,
    reference: row.reference,
    createdBy: row.created_by,
    createdAt: row.created_at,
  };
}

export async function listExpenses(): Promise<{ expenses: ExpenseEntry[]; error?: string; notInstalled?: boolean }> {
  if (!supabase) return { expenses: [], error: 'Supabase is not configured.' };
  const { data, error } = await supabase
    .from('expenses')
    .select('*')
    .order('expense_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(2000);
  if (error) {
    const notInstalled = error.code === 'PGRST205' || /not find the table|does not exist/i.test(error.message);
    return { expenses: [], error: error.message, notInstalled };
  }
  return { expenses: (data || []).map(mapExpense) };
}

export async function addExpense(input: ExpenseInput): Promise<{ error?: string }> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  const { error } = await supabase.from('expenses').insert({
    expense_date: input.expenseDate,
    category: input.category,
    description: input.description || null,
    amount: input.amount,
    gst_amount: input.gstAmount,
    payment_mode: input.paymentMode || null,
    reference: input.reference || null,
    created_by: input.createdBy || null,
  });
  return error ? { error: error.message } : {};
}

export async function deleteExpense(id: string): Promise<{ error?: string }> {
  if (!supabase) return { error: 'Supabase is not configured.' };
  const { error } = await supabase.from('expenses').delete().eq('id', id);
  return error ? { error: error.message } : {};
}

// ─── GST settings ────────────────────────────────────────────────────────────────

export interface GstSettings {
  /** Item price (per pair, ₹) up to which the lower rate applies. */
  slabThreshold: number;
  lowerRatePct: number;
  higherRatePct: number;
}

// Footwear GST slabs effective 22 Sep 2025: 5% up to ₹2,500 per pair, 18% above.
export const DEFAULT_GST_SETTINGS: GstSettings = { slabThreshold: 2500, lowerRatePct: 5, higherRatePct: 18 };

const GST_KEY = 'craftyoursole_finance_gst_settings';

export function loadGstSettings(): GstSettings {
  try {
    const raw = localStorage.getItem(GST_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        slabThreshold: Number(parsed.slabThreshold) || DEFAULT_GST_SETTINGS.slabThreshold,
        lowerRatePct: Number(parsed.lowerRatePct) || 0,
        higherRatePct: Number(parsed.higherRatePct) || 0,
      };
    }
  } catch {
    // ignore
  }
  return DEFAULT_GST_SETTINGS;
}

export function saveGstSettings(s: GstSettings): void {
  try {
    localStorage.setItem(GST_KEY, JSON.stringify(s));
  } catch {
    // ignore
  }
}

// ─── Order classification ────────────────────────────────────────────────────────

export const isCod = (o: Order) => o.paymentMethod === 'COD';
export const isCancelled = (o: Order) => o.orderStatus === 'CANCELLED';
export const isRefunded = (o: Order) => o.paymentStatus === 'REFUNDED';
/** Money actually received for the order. */
export const isCollected = (o: Order) =>
  !isCancelled(o) && !isRefunded(o) && (isCod(o) ? o.orderStatus === 'DELIVERED' : o.paymentStatus === 'PAID');

/** Output GST included in an order's item prices (estimate). */
export function orderOutputGst(o: Order, gst: GstSettings): number {
  const itemsTotal = o.items.reduce((s, i) => s + i.price * i.quantity, 0);
  if (itemsTotal <= 0) return 0;
  // Spread the order discount proportionally across items.
  const discountFactor = Math.max(0, (itemsTotal - (o.discount || 0)) / itemsTotal);
  return o.items.reduce((sum, item) => {
    const rate = (item.price <= gst.slabThreshold ? gst.lowerRatePct : gst.higherRatePct) / 100;
    const taxable = item.price * item.quantity * discountFactor;
    return sum + (taxable * rate) / (1 + rate);
  }, 0);
}

export interface FinanceSummary {
  orderCount: number;
  grossSales: number; // item subtotal before discount
  discounts: number;
  shippingCollected: number;
  netSales: number; // what customers were charged, excl. cancelled & refunded
  refunds: number;
  cancelledValue: number;
  outputGst: number;
  inputGst: number;
  gstPayable: number;
  expenses: number; // incl. GST
  expensesExGst: number;
  revenueExGst: number;
  profit: number;
  cod: { count: number; value: number; collected: number; pending: number; cancelled: number };
  prepaid: { count: number; value: number; collected: number; pending: number; refunded: number };
}

export function summarize(orders: Order[], expenses: ExpenseEntry[], gst: GstSettings): FinanceSummary {
  const live = orders.filter((o) => !isCancelled(o));
  const billed = live.filter((o) => !isRefunded(o));
  const grossSales = live.reduce((s, o) => s + o.subtotal, 0);
  const discounts = live.reduce((s, o) => s + (o.discount || 0), 0);
  const shippingCollected = billed.reduce((s, o) => s + (o.shippingFee || 0), 0);
  const netSales = billed.reduce((s, o) => s + o.totalAmount, 0);
  const refunds = live.filter(isRefunded).reduce((s, o) => s + o.totalAmount, 0);
  const cancelledValue = orders.filter(isCancelled).reduce((s, o) => s + o.totalAmount, 0);
  const outputGst = billed.reduce((s, o) => s + orderOutputGst(o, gst), 0);
  const inputGst = expenses.reduce((s, e) => s + e.gstAmount, 0);
  const expenseTotal = expenses.reduce((s, e) => s + e.amount, 0);
  const expensesExGst = expenseTotal - inputGst;
  const revenueExGst = netSales - outputGst;

  const codOrders = orders.filter(isCod);
  const prepaidOrders = orders.filter((o) => !isCod(o));
  const sum = (list: Order[]) => list.reduce((s, o) => s + o.totalAmount, 0);

  return {
    orderCount: live.length,
    grossSales,
    discounts,
    shippingCollected,
    netSales,
    refunds,
    cancelledValue,
    outputGst,
    inputGst,
    gstPayable: outputGst - inputGst,
    expenses: expenseTotal,
    expensesExGst,
    revenueExGst,
    profit: revenueExGst - expensesExGst,
    cod: {
      count: codOrders.length,
      value: sum(codOrders.filter((o) => !isCancelled(o))),
      collected: sum(codOrders.filter(isCollected)),
      pending: sum(codOrders.filter((o) => !isCancelled(o) && o.orderStatus !== 'DELIVERED')),
      cancelled: sum(codOrders.filter(isCancelled)),
    },
    prepaid: {
      count: prepaidOrders.length,
      value: sum(prepaidOrders.filter((o) => !isCancelled(o))),
      collected: sum(prepaidOrders.filter(isCollected)),
      pending: sum(prepaidOrders.filter((o) => !isCancelled(o) && o.paymentStatus === 'PENDING')),
      refunded: sum(prepaidOrders.filter(isRefunded)),
    },
  };
}

// ─── Periods ──────────────────────────────────────────────────────────────────────

export type FinancePeriod = 'this_month' | 'last_month' | 'last_90' | 'this_fy' | 'all';

export const PERIOD_LABELS: Record<FinancePeriod, string> = {
  this_month: 'This month',
  last_month: 'Last month',
  last_90: 'Last 90 days',
  this_fy: 'This financial year',
  all: 'All time',
};

/** [start, end) in local time; null start = unbounded. */
export function periodRange(period: FinancePeriod, now = new Date()): [Date | null, Date | null] {
  const y = now.getFullYear();
  const m = now.getMonth();
  switch (period) {
    case 'this_month':
      return [new Date(y, m, 1), new Date(y, m + 1, 1)];
    case 'last_month':
      return [new Date(y, m - 1, 1), new Date(y, m, 1)];
    case 'last_90':
      return [new Date(now.getTime() - 90 * 86400000), null];
    case 'this_fy': {
      // Indian FY: 1 April – 31 March
      const fyStartYear = m >= 3 ? y : y - 1;
      return [new Date(fyStartYear, 3, 1), new Date(fyStartYear + 1, 3, 1)];
    }
    default:
      return [null, null];
  }
}

export function inRange(dateStr: string, [start, end]: [Date | null, Date | null]): boolean {
  const d = new Date(dateStr.length === 10 ? `${dateStr}T00:00:00` : dateStr);
  if (Number.isNaN(d.getTime())) return false;
  if (start && d < start) return false;
  if (end && d >= end) return false;
  return true;
}

export function monthKey(dateStr: string): string {
  const d = new Date(dateStr.length === 10 ? `${dateStr}T00:00:00` : dateStr);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatInr(n: number): string {
  const sign = n < 0 ? '-' : '';
  return `${sign}₹${Math.abs(Math.round(n)).toLocaleString('en-IN')}`;
}

export function toCsv(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const esc = (v: string | number | null | undefined) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
}
