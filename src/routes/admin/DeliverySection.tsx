import { useState } from 'react';
import { Icon } from '../../components/ui/Icon';
import { useDelivery } from '../../context/DeliveryContext';
import {
  DEFAULT_DELIVERY_SETTINGS,
  calculateDeliveryCharge,
  formatDeliveryHeadline,
  type DeliverySettings,
} from '../../types/delivery';
import { inputCls } from './adminTypes';
import { logAdminActivity } from '../../lib/securityService';
import { useAdminAccess } from './AdminAccessContext';

interface DeliverySectionProps {
  showToast: (msg: string) => void;
  compact?: boolean;
}

export function DeliverySection({ showToast, compact = false }: DeliverySectionProps) {
  const { deliverySettings, updateDeliverySettings, resetDeliverySettings, isSaving } = useDelivery();
  const access = useAdminAccess();

  const [draft, setDraft] = useState<Partial<Record<keyof DeliverySettings, string>>>({});

  const standardFee = draft.standardFee ?? String(deliverySettings.standardFee);
  const freeThreshold = draft.freeDeliveryThreshold ?? String(deliverySettings.freeDeliveryThreshold);
  const codFee = draft.codFee ?? String(deliverySettings.codFee);
  const estimatedDelivery = draft.estimatedDelivery ?? deliverySettings.estimatedDelivery;

  const setField = (key: keyof DeliverySettings, value: string) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const toNum = (val: string) => {
    const parsed = Number(val);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : 0;
  };

  const draftSettings: DeliverySettings = {
    standardFee: toNum(standardFee),
    freeDeliveryThreshold: toNum(freeThreshold),
    codFee: toNum(codFee),
    estimatedDelivery: estimatedDelivery.trim() || DEFAULT_DELIVERY_SETTINGS.estimatedDelivery,
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await updateDeliverySettings(draftSettings);
    setDraft({});
    logAdminActivity({
      actorEmail: access.member.email,
      actionType: 'SYSTEM_CONFIG',
      entityType: 'settings',
      entityId: 'delivery_settings',
      actionSummary: `Updated storefront delivery charges (Standard: ₹${draftSettings.standardFee}, Free above: ₹${draftSettings.freeDeliveryThreshold}, COD fee: ₹${draftSettings.codFee})`,
      details: { ...draftSettings },
    });
    if (ok) {
      showToast('Delivery charges updated and live on checkout.');
    } else {
      showToast('Delivery charges saved locally (database sync offline or restricted).');
    }
  };

  const handleReset = async () => {
    await resetDeliverySettings();
    setDraft({});
    logAdminActivity({
      actorEmail: access.member.email,
      actionType: 'SYSTEM_CONFIG',
      entityType: 'settings',
      entityId: 'delivery_settings',
      actionSummary: 'Reset storefront delivery charges to Free delivery',
    });
    showToast('Delivery charges reset to Free delivery.');
  };

  const sampleLowPrepaid = calculateDeliveryCharge(draftSettings, 999, 'online');
  const sampleLowCod = calculateDeliveryCharge(draftSettings, 999, 'cod');
  const sampleHighPrepaid = calculateDeliveryCharge(draftSettings, 2499, 'online');

  return (
    <div className={compact ? 'space-y-4' : 'space-y-5 max-w-4xl font-sans pb-16'}>
      <form
        onSubmit={handleSave}
        className="bg-white rounded-2xl border border-gray-200 shadow-xs p-5 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Icon name="truck" className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-gray-900">Storefront Delivery Charges</h2>
              <p className="text-xs text-gray-500">
                Changes apply immediately to Cart, Checkout, Cashfree totals, and Product pages.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-700 w-fit">
            {formatDeliveryHeadline(draftSettings)}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="delivery-standard-fee" className="block text-xs font-semibold text-gray-700 mb-1.5">
              Standard Delivery Fee (₹)
            </label>
            <input
              id="delivery-standard-fee"
              type="number"
              min={0}
              step={1}
              value={standardFee}
              onChange={(e) => setField('standardFee', e.target.value)}
              placeholder="0 for Free"
              className={inputCls}
            />
            <p className="text-[11px] text-gray-400 mt-1">Set 0 for free standard delivery</p>
          </div>

          <div>
            <label htmlFor="delivery-free-threshold" className="block text-xs font-semibold text-gray-700 mb-1.5">
              Free Delivery Above (₹)
            </label>
            <input
              id="delivery-free-threshold"
              type="number"
              min={0}
              step={1}
              value={freeThreshold}
              onChange={(e) => setField('freeDeliveryThreshold', e.target.value)}
              placeholder="0 = always apply fee"
              className={inputCls}
            />
            <p className="text-[11px] text-gray-400 mt-1">0 = flat fee on all orders</p>
          </div>

          <div>
            <label htmlFor="delivery-cod-fee" className="block text-xs font-semibold text-gray-700 mb-1.5">
              COD Handling Fee (₹)
            </label>
            <input
              id="delivery-cod-fee"
              type="number"
              min={0}
              step={1}
              value={codFee}
              onChange={(e) => setField('codFee', e.target.value)}
              placeholder="0"
              className={inputCls}
            />
            <p className="text-[11px] text-gray-400 mt-1">Optional extra charge for COD</p>
          </div>

          <div>
            <label htmlFor="delivery-eta" className="block text-xs font-semibold text-gray-700 mb-1.5">
              Delivery ETA Text
            </label>
            <input
              id="delivery-eta"
              type="text"
              value={estimatedDelivery}
              onChange={(e) => setField('estimatedDelivery', e.target.value)}
              placeholder="3-5 Business Days"
              className={inputCls}
            />
            <p className="text-[11px] text-gray-400 mt-1">Shown on new orders &amp; tracking</p>
          </div>
        </div>

        {/* Live checkout preview */}
        <div className="rounded-xl bg-gray-50 border border-gray-200/80 p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <span className="text-gray-500 block">₹999 Order (Prepaid)</span>
            <strong className="text-gray-900">
              {sampleLowPrepaid.totalFee === 0 ? 'Free delivery' : `₹${sampleLowPrepaid.totalFee} delivery`}
            </strong>
          </div>
          <div>
            <span className="text-gray-500 block">₹999 Order (COD)</span>
            <strong className="text-gray-900">
              {sampleLowCod.totalFee === 0 ? 'Free delivery' : `₹${sampleLowCod.totalFee} delivery`}
            </strong>
          </div>
          <div>
            <span className="text-gray-500 block">₹2,499 Order (Prepaid)</span>
            <strong className="text-gray-900">
              {sampleHighPrepaid.totalFee === 0 ? 'Free delivery' : `₹${sampleHighPrepaid.totalFee} delivery`}
            </strong>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={handleReset}
            disabled={isSaving}
            className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50 cursor-pointer disabled:opacity-50"
          >
            Reset to Free Delivery
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="px-5 py-2.5 rounded-xl bg-primary hover:bg-[#5E0018] text-white text-xs font-bold uppercase tracking-wider shadow-xs cursor-pointer disabled:opacity-50"
          >
            {isSaving ? 'Saving...' : 'Save Delivery Charges'}
          </button>
        </div>
      </form>
    </div>
  );
}
