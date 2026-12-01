import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useOrders } from '../../context/OrderContext';
import { Icon } from '../../components/ui/Icon';
import { downloadBlobFile, logAdminActivity } from '../../lib/securityService';
import {
  EXPENSE_CATEGORIES,
  PERIOD_LABELS,
  addExpense,
  deleteExpense,
  formatInr,
  inRange,
  isCancelled,
  isCod,
  isCollected,
  isRefunded,
  listExpenses,
  loadGstSettings,
  monthKey,
  orderOutputGst,
  periodRange,
  saveGstSettings,
  summarize,
  toCsv,
  type ExpenseEntry,
  type FinancePeriod,
  type GstSettings,
} from '../../lib/financeService';
import type { Order } from '../../types/order';
import { useAdminAccess } from './AdminAccessContext';
import { inputCls } from './adminTypes';

interface FinanceSectionProps {
  showToast: (msg: string) => void;
}

type FinanceTab = 'overview' | 'payments' | 'gst' | 'expenses';

const today = () => new Date().toISOString().slice(0, 10);

function Stat({ label, value, hint, tone = 'default' }: { label: string; value: string; hint?: string; tone?: 'default' | 'good' | 'bad' | 'warn' }) {
  const toneCls =
    tone === 'good' ? 'text-emerald-700' : tone === 'bad' ? 'text-red-600' : tone === 'warn' ? 'text-amber-700' : 'text-gray-900';
  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-4 shadow-xs">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">{label}</p>
      <p className={`text-xl font-extrabold mt-1 ${toneCls}`}>{value}</p>
      {hint && <p className="text-[11px] text-gray-500 mt-1">{hint}</p>}
    </div>
  );
}

function Row({ label, value, strong, negative, indent }: { label: string; value: number; strong?: boolean; negative?: boolean; indent?: boolean }) {
  return (
    <div className={`flex items-center justify-between py-2 ${strong ? 'border-t border-gray-200 mt-1 pt-3' : ''}`}>
      <span className={`text-sm ${strong ? 'font-bold text-gray-900' : 'text-gray-600'} ${indent ? 'pl-4' : ''}`}>{label}</span>
      <span className={`text-sm tabular-nums ${strong ? 'font-extrabold' : 'font-semibold'} ${value < 0 && strong ? 'text-red-600' : 'text-gray-900'}`}>
        {negative ? `− ${formatInr(Math.abs(value))}` : formatInr(value)}
      </span>
    </div>
  );
}

export function FinanceSection({ showToast }: FinanceSectionProps) {
  const { member, can, mode } = useAdminAccess();
  const { orders } = useOrders();
  const canEditExpenses = can('finance.expenses');

  const [tab, setTab] = useState<FinanceTab>('overview');
  const [period, setPeriod] = useState<FinancePeriod>('this_month');
  const [gst, setGst] = useState<GstSettings>(() => loadGstSettings());

  const [expenses, setExpenses] = useState<ExpenseEntry[]>([]);
  const [expenseError, setExpenseError] = useState<string | null>(null);
  const [expensesLoading, setExpensesLoading] = useState(true);

  const refreshExpenses = useCallback(async () => {
    setExpensesLoading(true);
    const res = await listExpenses();
    setExpenses(res.expenses);
    setExpenseError(
      res.notInstalled
        ? 'The expense log is not set up yet. Run the Phase 1 setup script in Supabase to turn it on.'
        : res.error
          ? mode === 'legacy'
            ? 'Expense logging needs per-person admin logins. Run the Phase 1 setup script in Supabase.'
            : `Couldn't load expenses: ${res.error}`
          : null
    );
    setExpensesLoading(false);
  }, [mode]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refreshExpenses();
  }, [refreshExpenses]);

  const range = useMemo(() => periodRange(period), [period]);
  const periodOrders = useMemo(() => orders.filter((o) => inRange(o.createdAt, range)), [orders, range]);
  const periodExpenses = useMemo(() => expenses.filter((e) => inRange(e.expenseDate, range)), [expenses, range]);
  const summary = useMemo(() => summarize(periodOrders, periodExpenses, gst), [periodOrders, periodExpenses, gst]);

  const monthly = useMemo(() => {
    const keys = new Set<string>();
    orders.forEach((o) => keys.add(monthKey(o.createdAt)));
    expenses.forEach((e) => keys.add(monthKey(e.expenseDate)));
    return Array.from(keys)
      .sort()
      .reverse()
      .slice(0, 12)
      .map((key) => {
        const s = summarize(
          orders.filter((o) => monthKey(o.createdAt) === key),
          expenses.filter((e) => monthKey(e.expenseDate) === key),
          gst
        );
        const [y, m] = key.split('-').map(Number);
        return { key, label: new Date(y, m - 1, 1).toLocaleString('en-IN', { month: 'short', year: 'numeric' }), s };
      });
  }, [orders, expenses, gst]);

  // ─── Payment tracking table ──────────────────────────────────────────────────
  const [payFilter, setPayFilter] = useState<'all' | 'cod' | 'prepaid'>('all');
  const [payStatusFilter, setPayStatusFilter] = useState<'all' | 'collected' | 'pending' | 'refunded' | 'cancelled'>('all');
  const paymentRows = useMemo(() => {
    return periodOrders
      .filter((o) => (payFilter === 'all' ? true : payFilter === 'cod' ? isCod(o) : !isCod(o)))
      .filter((o) => {
        switch (payStatusFilter) {
          case 'collected':
            return isCollected(o);
          case 'pending':
            return !isCollected(o) && !isCancelled(o) && !isRefunded(o);
          case 'refunded':
            return isRefunded(o);
          case 'cancelled':
            return isCancelled(o);
          default:
            return true;
        }
      })
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }, [periodOrders, payFilter, payStatusFilter]);

  const collectionLabel = (o: Order) => {
    if (isCancelled(o)) return { text: 'Cancelled', cls: 'text-gray-500' };
    if (isRefunded(o)) return { text: 'Refunded', cls: 'text-red-600' };
    if (isCollected(o)) return { text: 'Collected', cls: 'text-emerald-700' };
    return { text: isCod(o) ? 'COD due on delivery' : 'Payment pending', cls: 'text-amber-700' };
  };

  // ─── Expense form ───────────────────────────────────────────────────────────
  const [expenseForm, setExpenseForm] = useState({
    expenseDate: today(),
    category: EXPENSE_CATEGORIES[0] as string,
    description: '',
    amount: '',
    gstAmount: '',
    paymentMode: 'UPI',
    reference: '',
  });
  const [savingExpense, setSavingExpense] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<ExpenseEntry | null>(null);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(expenseForm.amount);
    const gstAmount = Number(expenseForm.gstAmount || 0);
    if (!(amount > 0)) {
      showToast('Enter an amount greater than 0.');
      return;
    }
    if (gstAmount < 0 || gstAmount > amount) {
      showToast('GST must be between 0 and the total amount.');
      return;
    }
    setSavingExpense(true);
    const res = await addExpense({
      expenseDate: expenseForm.expenseDate,
      category: expenseForm.category,
      description: expenseForm.description.trim(),
      amount,
      gstAmount,
      paymentMode: expenseForm.paymentMode,
      reference: expenseForm.reference.trim(),
      createdBy: member.email,
    });
    setSavingExpense(false);
    if (res.error) {
      showToast(`Couldn't save expense: ${res.error}`);
      return;
    }
    logAdminActivity({
      actorEmail: member.email,
      actionType: 'SYSTEM_CONFIG',
      entityType: 'settings',
      actionSummary: `Recorded expense ${formatInr(amount)} · ${expenseForm.category}`,
      details: { amount, gstAmount, date: expenseForm.expenseDate },
    });
    showToast('Expense recorded.');
    setExpenseForm((f) => ({ ...f, description: '', amount: '', gstAmount: '', reference: '' }));
    void refreshExpenses();
  };

  const handleDeleteExpense = async (entry: ExpenseEntry) => {
    setConfirmDelete(null);
    const res = await deleteExpense(entry.id);
    if (res.error) {
      showToast(`Couldn't delete expense: ${res.error}`);
      return;
    }
    logAdminActivity({
      actorEmail: member.email,
      actionType: 'SYSTEM_CONFIG',
      entityType: 'settings',
      entityId: entry.id,
      actionSummary: `Deleted expense ${formatInr(entry.amount)} · ${entry.category} (${entry.expenseDate})`,
      status: 'WARNING',
    });
    showToast('Expense deleted.');
    void refreshExpenses();
  };

  // ─── Exports ────────────────────────────────────────────────────────────────
  const stamp = `${period}-${today()}`;
  const exportPayments = () => {
    const csv = toCsv(
      ['Order', 'Date', 'Customer', 'Method', 'Payment status', 'Order status', 'Collection', 'Amount', 'Est. GST'],
      paymentRows.map((o) => [
        o.orderNumber,
        o.createdAt.slice(0, 10),
        o.customerName,
        o.paymentMethod,
        o.paymentStatus,
        o.orderStatus,
        collectionLabel(o).text,
        o.totalAmount,
        orderOutputGst(o, gst).toFixed(2),
      ])
    );
    downloadBlobFile(csv, `payments-${stamp}.csv`, 'text/csv');
  };
  const exportExpenses = () => {
    const csv = toCsv(
      ['Date', 'Category', 'Description', 'Amount', 'GST', 'Payment mode', 'Reference', 'Recorded by'],
      periodExpenses.map((e) => [e.expenseDate, e.category, e.description, e.amount, e.gstAmount, e.paymentMode, e.reference, e.createdBy])
    );
    downloadBlobFile(csv, `expenses-${stamp}.csv`, 'text/csv');
  };
  const exportPnl = () => {
    const csv = toCsv(
      ['Month', 'Orders', 'Net sales', 'Output GST', 'Revenue ex-GST', 'Expenses ex-GST', 'Input GST', 'GST payable', 'Profit'],
      monthly.map(({ label, s }) => [
        label,
        s.orderCount,
        s.netSales.toFixed(2),
        s.outputGst.toFixed(2),
        s.revenueExGst.toFixed(2),
        s.expensesExGst.toFixed(2),
        s.inputGst.toFixed(2),
        s.gstPayable.toFixed(2),
        s.profit.toFixed(2),
      ])
    );
    downloadBlobFile(csv, `profit-and-loss-${today()}.csv`, 'text/csv');
  };

  const tabBtn = (id: FinanceTab, label: string) => (
    <button
      key={id}
      onClick={() => setTab(id)}
      className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
        tab === id ? 'bg-primary text-white shadow-xs' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
      }`}
    >
      {label}
    </button>
  );

  const exportBtnCls =
    'flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer';

  return (
    <div className="space-y-6 max-w-6xl pb-20">
      {/* Tabs + period */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {tabBtn('overview', 'Profit & Loss')}
          {tabBtn('payments', 'COD & Prepaid')}
          {tabBtn('gst', 'GST')}
          {tabBtn('expenses', 'Expenses')}
        </div>
        <select
          value={period}
          onChange={(e) => setPeriod(e.target.value as FinancePeriod)}
          className="border border-gray-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-gray-700 bg-white cursor-pointer"
          aria-label="Report period"
        >
          {(Object.keys(PERIOD_LABELS) as FinancePeriod[]).map((p) => (
            <option key={p} value={p}>
              {PERIOD_LABELS[p]}
            </option>
          ))}
        </select>
      </div>

      {expenseError && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800">{expenseError}</div>
      )}

      {/* ─── PROFIT & LOSS ─── */}
      {tab === 'overview' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Stat label="Net sales" value={formatInr(summary.netSales)} hint={`${summary.orderCount} orders · incl. GST`} />
            <Stat label="Expenses" value={formatInr(summary.expenses)} hint={`${periodExpenses.length} entries · incl. GST`} />
            <Stat label="GST payable (est.)" value={formatInr(summary.gstPayable)} tone="warn" />
            <Stat
              label="Profit (est.)"
              value={formatInr(summary.profit)}
              tone={summary.profit >= 0 ? 'good' : 'bad'}
              hint="Revenue minus expenses, both ex-GST"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-5">
              <h3 className="text-sm font-bold text-gray-900 mb-2">Statement · {PERIOD_LABELS[period]}</h3>
              <Row label="Gross sales (items)" value={summary.grossSales} />
              <Row label="Discounts" value={summary.discounts} negative indent />
              <Row label="Shipping charged" value={summary.shippingCollected} indent />
              <Row label="Refunds" value={summary.refunds} negative indent />
              <Row label="Net sales" value={summary.netSales} strong />
              <Row label="Output GST (in prices)" value={summary.outputGst} negative indent />
              <Row label="Revenue ex-GST" value={summary.revenueExGst} strong />
              <Row label="Expenses ex-GST" value={summary.expensesExGst} negative indent />
              <Row label="Profit before tax" value={summary.profit} strong />
              <p className="text-[11px] text-gray-400 mt-3">
                Cancelled orders ({formatInr(summary.cancelledValue)}) are excluded. Record stock purchases as expenses so
                profit reflects cost of goods.
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-5">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-bold text-gray-900">Monthly (last 12)</h3>
                <button onClick={exportPnl} className={exportBtnCls}>
                  <Icon name="archive" className="w-3.5 h-3.5" /> CSV
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="text-gray-400 uppercase tracking-wide">
                    <tr>
                      <th className="text-left font-semibold py-2">Month</th>
                      <th className="text-right font-semibold py-2">Orders</th>
                      <th className="text-right font-semibold py-2">Net sales</th>
                      <th className="text-right font-semibold py-2">Expenses</th>
                      <th className="text-right font-semibold py-2">Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {monthly.map(({ key, label, s }) => (
                      <tr key={key}>
                        <td className="py-2 font-semibold text-gray-800">{label}</td>
                        <td className="py-2 text-right tabular-nums">{s.orderCount}</td>
                        <td className="py-2 text-right tabular-nums">{formatInr(s.netSales)}</td>
                        <td className="py-2 text-right tabular-nums">{formatInr(s.expenses)}</td>
                        <td className={`py-2 text-right tabular-nums font-bold ${s.profit < 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                          {formatInr(s.profit)}
                        </td>
                      </tr>
                    ))}
                    {monthly.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-gray-400">
                          No orders or expenses yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ─── COD & PREPAID ─── */}
      {tab === 'payments' && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-5">
              <h3 className="text-sm font-bold text-gray-900">Cash on delivery</h3>
              <p className="text-xs text-gray-500 mb-3">{summary.cod.count} orders</p>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <p className="text-[11px] text-gray-400">Collected</p>
                  <p className="text-base font-extrabold text-emerald-700">{formatInr(summary.cod.collected)}</p>
                </div>
                <div>
                  <p className="text-[11px] text-gray-400">Due on delivery</p>
                  <p className="text-base font-extrabold text-amber-700">{formatInr(summary.cod.pending)}</p>
                </div>
                <div>
                  <p className="text-[11px] text-gray-400">Cancelled / RTO</p>
                  <p className="text-base font-extrabold text-gray-500">{formatInr(summary.cod.cancelled)}</p>
                </div>
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-5">
              <h3 className="text-sm font-bold text-gray-900">Prepaid (UPI, card, net banking)</h3>
              <p className="text-xs text-gray-500 mb-3">{summary.prepaid.count} orders</p>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <p className="text-[11px] text-gray-400">Received</p>
                  <p className="text-base font-extrabold text-emerald-700">{formatInr(summary.prepaid.collected)}</p>
                </div>
                <div>
                  <p className="text-[11px] text-gray-400">Payment pending</p>
                  <p className="text-base font-extrabold text-amber-700">{formatInr(summary.prepaid.pending)}</p>
                </div>
                <div>
                  <p className="text-[11px] text-gray-400">Refunded</p>
                  <p className="text-base font-extrabold text-red-600">{formatInr(summary.prepaid.refunded)}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b border-gray-100">
              <div className="flex flex-wrap gap-2">
                <select
                  value={payFilter}
                  onChange={(e) => setPayFilter(e.target.value as typeof payFilter)}
                  className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs bg-white cursor-pointer"
                  aria-label="Payment type"
                >
                  <option value="all">All payment types</option>
                  <option value="cod">COD only</option>
                  <option value="prepaid">Prepaid only</option>
                </select>
                <select
                  value={payStatusFilter}
                  onChange={(e) => setPayStatusFilter(e.target.value as typeof payStatusFilter)}
                  className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs bg-white cursor-pointer"
                  aria-label="Collection status"
                >
                  <option value="all">Any status</option>
                  <option value="collected">Collected</option>
                  <option value="pending">Pending</option>
                  <option value="refunded">Refunded</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
              <button onClick={exportPayments} className={exportBtnCls}>
                <Icon name="archive" className="w-3.5 h-3.5" /> Export CSV
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-gray-50 text-gray-500 uppercase tracking-wide">
                  <tr>
                    <th className="text-left font-semibold px-5 py-2.5">Order</th>
                    <th className="text-left font-semibold px-3 py-2.5">Date</th>
                    <th className="text-left font-semibold px-3 py-2.5">Customer</th>
                    <th className="text-left font-semibold px-3 py-2.5">Method</th>
                    <th className="text-left font-semibold px-3 py-2.5">Order status</th>
                    <th className="text-left font-semibold px-3 py-2.5">Collection</th>
                    <th className="text-right font-semibold px-5 py-2.5">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {paymentRows.slice(0, 200).map((o) => {
                    const c = collectionLabel(o);
                    return (
                      <tr key={o.id}>
                        <td className="px-5 py-2.5 font-mono font-semibold text-gray-800">{o.orderNumber}</td>
                        <td className="px-3 py-2.5 text-gray-500 whitespace-nowrap">{o.createdAt.slice(0, 10)}</td>
                        <td className="px-3 py-2.5 text-gray-700">{o.customerName}</td>
                        <td className="px-3 py-2.5">
                          <span className={`font-bold ${isCod(o) ? 'text-amber-700' : 'text-sky-700'}`}>{o.paymentMethod}</span>
                        </td>
                        <td className="px-3 py-2.5 text-gray-600">{o.orderStatus}</td>
                        <td className={`px-3 py-2.5 font-semibold ${c.cls}`}>{c.text}</td>
                        <td className="px-5 py-2.5 text-right font-bold tabular-nums">{formatInr(o.totalAmount)}</td>
                      </tr>
                    );
                  })}
                  {paymentRows.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-5 py-8 text-center text-gray-400">
                        No orders match these filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              {paymentRows.length > 200 && (
                <p className="px-5 py-2 text-[11px] text-gray-400">Showing 200 of {paymentRows.length}. Export CSV for all.</p>
              )}
            </div>
          </div>
        </>
      )}

      {/* ─── GST ─── */}
      {tab === 'gst' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-5">
            <h3 className="text-sm font-bold text-gray-900 mb-2">GST summary · {PERIOD_LABELS[period]}</h3>
            <Row label="Output GST on sales" value={summary.outputGst} />
            <Row label="Input GST on expenses" value={summary.inputGst} negative />
            <Row label="Net GST payable (est.)" value={summary.gstPayable} strong />
            <p className="text-[11px] text-gray-400 mt-3">
              Estimate only. Prices are treated as GST-inclusive and tax is backed out per pair using the slabs on the right,
              after spreading order discounts across items. Confirm figures with your accountant before filing.
            </p>
          </div>
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-5">
            <h3 className="text-sm font-bold text-gray-900 mb-1">Footwear GST slabs</h3>
            <p className="text-xs text-gray-500 mb-4">Saved on this device. Defaults: 5% up to ₹2,500 per pair, 18% above.</p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveGstSettings(gst);
                showToast('GST slabs saved.');
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-3 gap-3">
                <label className="block">
                  <span className="block text-[11px] font-semibold text-gray-600 mb-1">Up to ₹ / pair</span>
                  <input
                    type="number"
                    min={0}
                    value={gst.slabThreshold}
                    onChange={(e) => setGst({ ...gst, slabThreshold: Number(e.target.value) })}
                    className={inputCls}
                  />
                </label>
                <label className="block">
                  <span className="block text-[11px] font-semibold text-gray-600 mb-1">Lower rate %</span>
                  <input
                    type="number"
                    min={0}
                    max={28}
                    step="0.1"
                    value={gst.lowerRatePct}
                    onChange={(e) => setGst({ ...gst, lowerRatePct: Number(e.target.value) })}
                    className={inputCls}
                  />
                </label>
                <label className="block">
                  <span className="block text-[11px] font-semibold text-gray-600 mb-1">Higher rate %</span>
                  <input
                    type="number"
                    min={0}
                    max={28}
                    step="0.1"
                    value={gst.higherRatePct}
                    onChange={(e) => setGst({ ...gst, higherRatePct: Number(e.target.value) })}
                    className={inputCls}
                  />
                </label>
              </div>
              <button type="submit" className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-[#5E0018] cursor-pointer">
                Save slabs
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ─── EXPENSES ─── */}
      {tab === 'expenses' && (
        <>
          {canEditExpenses && !expenseError && (
            <form onSubmit={handleAddExpense} className="bg-white rounded-2xl border border-gray-200 shadow-xs p-5 space-y-3">
              <h3 className="text-sm font-bold text-gray-900">Record an expense</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <label className="block">
                  <span className="block text-[11px] font-semibold text-gray-600 mb-1">Date</span>
                  <input
                    type="date"
                    required
                    value={expenseForm.expenseDate}
                    onChange={(e) => setExpenseForm({ ...expenseForm, expenseDate: e.target.value })}
                    className={inputCls}
                  />
                </label>
                <label className="block">
                  <span className="block text-[11px] font-semibold text-gray-600 mb-1">Category</span>
                  <select
                    value={expenseForm.category}
                    onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
                    className={`${inputCls} cursor-pointer`}
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="block text-[11px] font-semibold text-gray-600 mb-1">Total paid (₹, incl. GST)</span>
                  <input
                    type="number"
                    required
                    min={0}
                    step="0.01"
                    value={expenseForm.amount}
                    onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                    className={inputCls}
                  />
                </label>
                <label className="block">
                  <span className="block text-[11px] font-semibold text-gray-600 mb-1">GST on bill (₹)</span>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={expenseForm.gstAmount}
                    onChange={(e) => setExpenseForm({ ...expenseForm, gstAmount: e.target.value })}
                    placeholder="0"
                    className={inputCls}
                  />
                </label>
                <label className="block sm:col-span-2">
                  <span className="block text-[11px] font-semibold text-gray-600 mb-1">Description</span>
                  <input
                    type="text"
                    value={expenseForm.description}
                    onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })}
                    placeholder="e.g. 40 pairs from Agra supplier"
                    className={inputCls}
                  />
                </label>
                <label className="block">
                  <span className="block text-[11px] font-semibold text-gray-600 mb-1">Paid via</span>
                  <select
                    value={expenseForm.paymentMode}
                    onChange={(e) => setExpenseForm({ ...expenseForm, paymentMode: e.target.value })}
                    className={`${inputCls} cursor-pointer`}
                  >
                    {['UPI', 'Bank transfer', 'Card', 'Cash', 'Cheque', 'Other'].map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="block text-[11px] font-semibold text-gray-600 mb-1">Invoice / ref no.</span>
                  <input
                    type="text"
                    value={expenseForm.reference}
                    onChange={(e) => setExpenseForm({ ...expenseForm, reference: e.target.value })}
                    className={inputCls}
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={savingExpense}
                className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-[#5E0018] disabled:opacity-60 cursor-pointer"
              >
                {savingExpense ? 'Saving…' : 'Add expense'}
              </button>
            </form>
          )}

          <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
              <h3 className="text-sm font-bold text-gray-900">
                Expense log · {PERIOD_LABELS[period]}{' '}
                <span className="text-gray-400 font-semibold">({formatInr(summary.expenses)})</span>
              </h3>
              <button onClick={exportExpenses} className={exportBtnCls}>
                <Icon name="archive" className="w-3.5 h-3.5" /> Export CSV
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-gray-50 text-gray-500 uppercase tracking-wide">
                  <tr>
                    <th className="text-left font-semibold px-5 py-2.5">Date</th>
                    <th className="text-left font-semibold px-3 py-2.5">Category</th>
                    <th className="text-left font-semibold px-3 py-2.5">Description</th>
                    <th className="text-left font-semibold px-3 py-2.5">Paid via</th>
                    <th className="text-right font-semibold px-3 py-2.5">GST</th>
                    <th className="text-right font-semibold px-3 py-2.5">Amount</th>
                    <th className="px-5 py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {expensesLoading ? (
                    <tr>
                      <td colSpan={7} className="px-5 py-8 text-center text-gray-400">
                        Loading…
                      </td>
                    </tr>
                  ) : (
                    periodExpenses.map((e) => (
                      <tr key={e.id}>
                        <td className="px-5 py-2.5 whitespace-nowrap text-gray-600">{e.expenseDate}</td>
                        <td className="px-3 py-2.5 font-semibold text-gray-800">{e.category}</td>
                        <td className="px-3 py-2.5 text-gray-600">
                          {e.description || '—'}
                          {e.reference && <span className="text-gray-400"> · {e.reference}</span>}
                        </td>
                        <td className="px-3 py-2.5 text-gray-600">{e.paymentMode || '—'}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{formatInr(e.gstAmount)}</td>
                        <td className="px-3 py-2.5 text-right font-bold tabular-nums">{formatInr(e.amount)}</td>
                        <td className="px-5 py-2.5 text-right">
                          {canEditExpenses && (
                            <button
                              onClick={() => setConfirmDelete(e)}
                              className="text-red-500 hover:text-red-700 cursor-pointer"
                              aria-label="Delete expense"
                            >
                              <Icon name="trash" className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                  {!expensesLoading && periodExpenses.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-5 py-8 text-center text-gray-400">
                        No expenses in this period.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setConfirmDelete(null)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-6">
            <h3 className="text-base font-bold text-gray-900">Delete this expense?</h3>
            <p className="text-sm text-gray-500 mt-1.5">
              {formatInr(confirmDelete.amount)} · {confirmDelete.category} on {confirmDelete.expenseDate}. This can't be undone.
            </p>
            <div className="flex justify-end gap-2 mt-5">
              <button
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDeleteExpense(confirmDelete)}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700 cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
