import { useState, useEffect } from 'react';
import { Icon } from './ui/Icon';
import {
  trackNimbusPostOrder,
  type NimbusPostTrackingResponse,
} from '../services/nimbuspost';
import type { Order } from '../types/order';

interface OrderTrackingModalProps {
  order: Order | null;
  isOpen: boolean;
  onClose: () => void;
}

export function OrderTrackingModal({ order, isOpen, onClose }: OrderTrackingModalProps) {
  const [copied, setCopied] = useState(false);
  const [liveTracking, setLiveTracking] = useState<NimbusPostTrackingResponse | null>(null);

  const trackingRef = isOpen && order ? order.awbCode || order.orderNumber : '';

  useEffect(() => {
    if (!trackingRef) return;
    let mounted = true;
    trackNimbusPostOrder(trackingRef)
      .then((res) => {
        if (mounted && res) setLiveTracking(res);
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, [trackingRef]);

  if (!isOpen || !order) return null;

  const hasAwb = Boolean(order.awbCode && order.awbCode.trim() !== '' && !order.awbCode.startsWith('SR-') && !order.awbCode.startsWith('NP-'));
  const awb = order.awbCode || '';
  const courier = liveTracking?.courier || order.courierName || 'NimbusPost Logistics (BlueDart / Delhivery)';
  const trackingUrl =
    order.trackingUrl ||
    liveTracking?.trackingUrl ||
    (hasAwb
      ? `https://app.nimbuspost.com/track/${awb}`
      : 'https://app.nimbuspost.com/orders');

  const handleCopyAwb = () => {
    if (navigator.clipboard && awb) {
      navigator.clipboard.writeText(awb);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // Determine stage in delivery timeline based on status
  const getTimelineSteps = () => {
    const isDelivered = order.orderStatus === 'DELIVERED';
    const isShipped = order.orderStatus === 'SHIPPED' || isDelivered;
    const isPacking = order.orderStatus === 'PACKING' || isShipped;

    return [
      {
        title: 'Order Confirmed',
        desc: 'Payment verified & order registered in NimbusPost system',
        date: new Date(order.createdAt).toLocaleDateString('en-IN', {
          day: 'numeric',
          month: 'short',
        }),
        isCompleted: true,
        isActive: order.orderStatus === 'PENDING',
      },
      {
        title: 'Packed & Quality Checked',
        desc: 'Footwear inspected, boxed in shock-resistant packaging',
        date: isPacking ? 'Completed' : 'Pending',
        isCompleted: isPacking,
        isActive: order.orderStatus === 'PACKING',
      },
      {
        title: `Handed to Courier (${courier})`,
        desc: hasAwb
          ? `AWB #${awb} generated & package picked up from warehouse`
          : 'Shipment registered with NimbusPost. AWB waybill assigned upon courier pickup',
        date: isShipped ? 'In Transit' : 'Pending',
        isCompleted: isShipped,
        isActive: order.orderStatus === 'SHIPPED',
      },
      {
        title: 'Out for Delivery',
        desc: 'Courier executive assigned with delivery OTP',
        date: isDelivered ? 'Delivered' : order.estimatedDelivery || 'In 2 Days',
        isCompleted: isDelivered,
        isActive: false,
      },
      {
        title: 'Delivered',
        desc: 'Package handed over to customer',
        date: isDelivered ? 'Delivered' : 'Pending',
        isCompleted: isDelivered,
        isActive: false,
      },
    ];
  };

  const steps = getTimelineSteps();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto animate-fade-in">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/75 backdrop-blur-xs transition-opacity"
      />

      {/* Main Modal Box */}
      <div className="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-gray-200 overflow-hidden z-10 animate-scale-up max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gray-50/80 sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center border border-primary/20">
              <Icon name="truck" className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg sm:text-xl font-bold text-gray-900 tracking-tight">
                  Live Order Tracking
                </h3>
                <span className="bg-primary/10 text-primary text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider">
                  #{order.orderNumber}
                </span>
              </div>
              <p className="text-[11px] text-gray-500">
                Powered by NimbusPost Logistics Real-Time Telemetry
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-full transition-colors cursor-pointer"
            aria-label="Close Tracking Modal"
          >
            <Icon name="close" className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
          {/* Top Courier Card */}
          <div className="bg-gradient-to-br from-gray-900 to-gray-950 text-white p-5 rounded-2xl shadow-md border border-gray-800 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-800 pb-3">
              <div>
                <span className="text-[10px] uppercase tracking-widest text-primary font-bold block">
                  Logistics Partner
                </span>
                <span className="font-bold text-sm sm:text-base text-white">
                  {courier}
                </span>
              </div>

              <span className="inline-flex items-center gap-1.5 bg-emerald-500/20 text-emerald-400 text-xs font-bold px-3 py-1 rounded-full border border-emerald-500/30">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>
                  {order.orderStatus === 'DELIVERED'
                    ? 'Delivered'
                    : liveTracking?.currentStatus || 'In Transit'}
                </span>
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <span className="text-gray-400 text-[11px] block">Air Waybill (AWB):</span>
                {hasAwb ? (
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="font-mono font-bold text-white tracking-wider text-sm">
                      {awb}
                    </span>
                    <button
                      onClick={handleCopyAwb}
                      className="text-[10px] bg-gray-800 hover:bg-gray-700 text-gray-300 px-2 py-0.5 rounded transition-colors cursor-pointer border border-gray-700"
                    >
                      {copied ? '✓ Copied' : 'Copy'}
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-amber-400 font-semibold text-xs flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                      Pending Courier Waybill
                    </span>
                    <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-full border border-emerald-500/30">
                      Synced to NimbusPost ✓
                    </span>
                  </div>
                )}
              </div>

              <div>
                <span className="text-gray-400 text-[11px] block">Estimated Delivery:</span>
                <span className="font-bold text-emerald-400 block mt-0.5">
                  {order.estimatedDelivery || '2-3 Business Days'}
                </span>
              </div>
            </div>

            {/* NimbusPost status advisory if AWB is pending */}
            {!hasAwb && (
              <div className="bg-white/5 border border-white/10 rounded-xl p-3 text-[11px] text-gray-300 leading-relaxed flex items-start gap-2">
                <Icon name="package" className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-white">Order Registered in NimbusPost:</span>{' '}
                  This order is logged on your NimbusPost dashboard. Once courier pickup is initiated, the public waybill tracking link goes live immediately.
                </div>
              </div>
            )}

            {/* External Tracking Link */}
            <div className="pt-2">
              <a
                href={trackingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full bg-primary hover:bg-[#5E0018] text-white py-2.5 px-4 rounded-xl text-xs font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-2 shadow-md cursor-pointer"
              >
                <Icon name="truck" className="w-4 h-4" />
                <span>
                  {hasAwb
                    ? 'Track AWB on NimbusPost Live Portal ↗'
                    : 'View Order in NimbusPost Seller Dashboard ↗'}
                </span>
              </a>
            </div>
          </div>

          {/* Visual Step Timeline */}
          <div className="space-y-4">
            <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center gap-1.5">
              <Icon name="package" className="w-4 h-4 text-primary" />
              <span>Shipment Milestones</span>
            </h4>

            <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-gray-200">
              {steps.map((st, i) => (
                <div key={i} className="relative flex items-start gap-3 text-xs">
                  {/* Step Dot */}
                  <div
                    className={`absolute -left-6 top-0.5 w-5 h-5 rounded-full flex items-center justify-center border-2 transition-all ${
                      st.isCompleted
                        ? 'bg-primary border-primary text-white shadow-xs'
                        : st.isActive
                        ? 'bg-white border-primary text-primary animate-pulse'
                        : 'bg-white border-gray-300 text-gray-300'
                    }`}
                  >
                    {st.isCompleted ? (
                      <Icon name="check" className="w-3 h-3 stroke-[3]" />
                    ) : (
                      <span className="w-1.5 h-1.5 rounded-full bg-current" />
                    )}
                  </div>

                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <span
                        className={`font-bold ${
                          st.isCompleted || st.isActive ? 'text-gray-900' : 'text-gray-400'
                        }`}
                      >
                        {st.title}
                      </span>
                      <span className="text-[10px] text-gray-400 font-semibold">{st.date}</span>
                    </div>
                    <p className="text-[11px] text-gray-500 mt-0.5 leading-relaxed">{st.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Destination Address */}
          <div className="bg-gray-50 p-4 rounded-2xl border border-gray-200/80 text-xs space-y-1">
            <span className="font-bold text-gray-700 flex items-center gap-1">
              <Icon name="map_pin" className="w-3.5 h-3.5 text-primary" />
              <span>Delivery Address:</span>
            </span>
            <p className="text-gray-600 pl-4 leading-relaxed">
              {order.customerName} • {order.customerPhone}
              <br />
              {order.shippingAddress.street}, {order.shippingAddress.city},{' '}
              {order.shippingAddress.state} - {order.shippingAddress.pincode}
            </p>
          </div>

          {/* Ordered Footwear Items Summary */}
          <div className="space-y-2">
            <span className="text-xs font-bold text-gray-700 block">Package Items:</span>
            <div className="space-y-2">
              {order.items.map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-3 p-2.5 rounded-xl border border-gray-100 bg-gray-50/50 text-xs"
                >
                  <img
                    src={item.img}
                    alt={item.productName}
                    className="w-12 h-12 object-contain bg-neutral-100 rounded-lg border border-gray-200"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-gray-900 truncate">{item.productName}</p>
                    <p className="text-gray-500 text-[11px]">
                      Size: {item.size} • Qty: {item.quantity}
                    </p>
                  </div>
                  <span className="font-bold text-gray-900">
                    ₹{item.price.toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer Bar */}
        <div className="p-4 border-t border-gray-100 bg-gray-50 flex items-center justify-between text-xs sticky bottom-0">
          <span className="text-gray-400 text-[11px]">
            Support: support@desikicks.in
          </span>
          <button
            onClick={onClose}
            className="px-5 py-2 bg-gray-900 hover:bg-black text-white font-bold rounded-xl transition-colors cursor-pointer text-xs uppercase tracking-wider"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
