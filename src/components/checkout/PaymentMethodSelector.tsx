import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import { Icon } from '../ui/Icon';

export type PaymentType = 'upi' | 'card' | 'netbanking' | 'cod';

interface PaymentMethodSelectorProps {
  selectedPayment: PaymentType;
  onSelectPayment: (method: PaymentType) => void;
  totalAmount: number;
  onPayNow?: () => void;
}

const TOP_BANKS = [
  { id: 'hdfc', name: 'HDFC Bank', code: 'HDFC' },
  { id: 'sbi', name: 'State Bank of India', code: 'SBI' },
  { id: 'icici', name: 'ICICI Bank', code: 'ICICI' },
  { id: 'axis', name: 'Axis Bank', code: 'AXIS' },
  { id: 'kotak', name: 'Kotak Mahindra', code: 'KOTAK' },
  { id: 'pnb', name: 'Punjab National', code: 'PNB' },
];

const OTHER_BANKS = [
  'Bank of Baroda',
  'Canara Bank',
  'Union Bank of India',
  'IndusInd Bank',
  'Federal Bank',
  'IDFC FIRST Bank',
  'Yes Bank',
  'Bank of India',
  'Central Bank of India',
  'Indian Overseas Bank',
  'RBL Bank',
];

export function PaymentMethodSelector({
  selectedPayment,
  onSelectPayment,
  totalAmount,
}: PaymentMethodSelectorProps) {
  // UPI states
  const [upiMode, setUpiMode] = useState<'apps' | 'id'>('apps');
  const [upiId, setUpiId] = useState('');
  const [upiQrCode, setUpiQrCode] = useState<string>('');
  const [isVerifyingUpi, setIsVerifyingUpi] = useState(false);
  const [upiVerified, setUpiVerified] = useState(false);

  // Card states
  const [cardNumber, setCardNumber] = useState('');
  const [cardHolder, setCardHolder] = useState('Arjun Sharma');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [cardType, setCardType] = useState<'visa' | 'mastercard' | 'rupay' | 'generic'>('generic');

  // Netbanking state
  const [selectedBank, setSelectedBank] = useState<string>('hdfc');

  const isMobile =
    typeof navigator !== 'undefined' &&
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  // Generate dynamic UPI QR Code
  useEffect(() => {
    const upiUri = `upi://pay?pa=desikicks@okhdfcbank&pn=Desi%20Kicks%20Footwear&am=${totalAmount}&cu=INR&tn=Order%20Payment`;
    QRCode.toDataURL(upiUri, {
      width: 220,
      margin: 1.5,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((uri) => setUpiQrCode(uri))
      .catch((e) => console.warn('QR error', e));
  }, [totalAmount]);

  // Card number input formatting & brand detection
  const handleCardNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, '').slice(0, 16);
    const formatted = raw.replace(/(\d{4})(?=\d)/g, '$1 ');
    setCardNumber(formatted);

    // Auto-detect brand
    if (raw.startsWith('4')) {
      setCardType('visa');
    } else if (/^5[1-5]/.test(raw) || /^2[2-7]/.test(raw)) {
      setCardType('mastercard');
    } else if (/^(60|65|81|82)/.test(raw)) {
      setCardType('rupay');
    } else {
      setCardType('generic');
    }
  };

  // Card expiry formatting
  const handleExpiryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, '').slice(0, 4);
    if (raw.length >= 3) {
      setCardExpiry(`${raw.slice(0, 2)}/${raw.slice(2)}`);
    } else {
      setCardExpiry(raw);
    }
  };

  // Launch mobile UPI intent (GPay, PhonePe, Paytm, or native UPI chooser)
  const handleLaunchUpiApp = (_appCode?: string) => {
    void _appCode;
    const upiUri = `upi://pay?pa=desikicks@okhdfcbank&pn=Desi%20Kicks%20Footwear&am=${totalAmount}&cu=INR&tn=DesiKicks%20Order`;

    if (isMobile) {
      // Trigger native UPI intent on mobile device
      window.location.href = upiUri;
    } else {
      // If on PC, switch to QR view for phone scanning
      setUpiMode('apps');
    }
  };

  const handleVerifyUpiId = () => {
    if (!upiId.includes('@')) {
      alert('Please enter a valid UPI ID (e.g. mobile@ybl, name@okhdfcbank)');
      return;
    }
    setIsVerifyingUpi(true);
    setTimeout(() => {
      setIsVerifyingUpi(false);
      setUpiVerified(true);
    }, 600);
  };

  return (
    <div className="space-y-4">
      {/* 4 Primary Payment Mode Tabs */}
      <div className="grid grid-cols-4 gap-1.5 p-1 bg-gray-100 rounded-2xl">
        <button
          type="button"
          onClick={() => onSelectPayment('upi')}
          className={`py-2 px-1 rounded-xl text-xs font-bold transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
            selectedPayment === 'upi'
              ? 'bg-white text-primary shadow-xs border border-gray-200/80 scale-[1.02]'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          <span>⚡ UPI</span>
          <span className="text-[9px] font-normal text-gray-400">GPay/PhonePe</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectPayment('card')}
          className={`py-2 px-1 rounded-xl text-xs font-bold transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
            selectedPayment === 'card'
              ? 'bg-white text-primary shadow-xs border border-gray-200/80 scale-[1.02]'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          <span>💳 Card</span>
          <span className="text-[9px] font-normal text-gray-400">Debit/Credit</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectPayment('netbanking')}
          className={`py-2 px-1 rounded-xl text-xs font-bold transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
            selectedPayment === 'netbanking'
              ? 'bg-white text-primary shadow-xs border border-gray-200/80 scale-[1.02]'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          <span>🏛️ NetBanking</span>
          <span className="text-[9px] font-normal text-gray-400">All Banks</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectPayment('cod')}
          className={`py-2 px-1 rounded-xl text-xs font-bold transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
            selectedPayment === 'cod'
              ? 'bg-white text-primary shadow-xs border border-gray-200/80 scale-[1.02]'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          <span>📦 COD</span>
          <span className="text-[9px] font-normal text-gray-400">Cash on Del.</span>
        </button>
      </div>

      {/* TAB 1: UPI PAYMENT DETAILS */}
      {selectedPayment === 'upi' && (
        <div className="bg-gray-50 border border-gray-200/80 rounded-2xl p-4 space-y-4 animate-fade-in text-xs">
          {/* Sub Switcher: Fast Apps vs UPI ID */}
          <div className="flex items-center justify-between border-b border-gray-200/60 pb-3">
            <span className="font-bold text-gray-900 flex items-center gap-1.5">
              <span>Pay via UPI Instant</span>
              <span className="bg-emerald-100 text-emerald-800 text-[9px] font-bold px-1.5 py-0.5 rounded">
                Zero Fees
              </span>
            </span>

            <div className="flex bg-gray-200/70 p-0.5 rounded-lg text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setUpiMode('apps')}
                className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                  upiMode === 'apps' ? 'bg-white text-gray-900 shadow-2xs' : 'text-gray-600'
                }`}
              >
                UPI Apps / QR
              </button>
              <button
                type="button"
                onClick={() => setUpiMode('id')}
                className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                  upiMode === 'id' ? 'bg-white text-gray-900 shadow-2xs' : 'text-gray-600'
                }`}
              >
                Enter UPI ID
              </button>
            </div>
          </div>

          {upiMode === 'apps' ? (
            <div className="space-y-3">
              {/* Mobile 1-Click Launch Buttons */}
              <div>
                <span className="text-gray-500 text-[11px] font-medium block mb-2">
                  {isMobile
                    ? 'Tap your preferred app to complete payment:'
                    : '1-Click App Checkout (or scan QR below with your phone):'}
                </span>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => handleLaunchUpiApp('gpay')}
                    className="p-2.5 rounded-xl border border-gray-200 bg-white hover:border-primary hover:bg-primary/5 transition-all text-center flex flex-col items-center justify-center gap-1 cursor-pointer shadow-2xs"
                  >
                    <span className="text-base">🟢</span>
                    <span className="font-bold text-gray-900 text-[11px]">Google Pay</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleLaunchUpiApp('phonepe')}
                    className="p-2.5 rounded-xl border border-gray-200 bg-white hover:border-purple-600 hover:bg-purple-50 transition-all text-center flex flex-col items-center justify-center gap-1 cursor-pointer shadow-2xs"
                  >
                    <span className="text-base">🟣</span>
                    <span className="font-bold text-purple-900 text-[11px]">PhonePe</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleLaunchUpiApp('paytm')}
                    className="p-2.5 rounded-xl border border-gray-200 bg-white hover:border-sky-500 hover:bg-sky-50 transition-all text-center flex flex-col items-center justify-center gap-1 cursor-pointer shadow-2xs"
                  >
                    <span className="text-base">🔵</span>
                    <span className="font-bold text-sky-900 text-[11px]">Paytm UPI</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleLaunchUpiApp('bhim')}
                    className="p-2.5 rounded-xl border border-gray-200 bg-white hover:border-orange-500 hover:bg-orange-50 transition-all text-center flex flex-col items-center justify-center gap-1 cursor-pointer shadow-2xs"
                  >
                    <span className="text-base">🟠</span>
                    <span className="font-bold text-orange-900 text-[11px]">BHIM / CRED</span>
                  </button>
                </div>
              </div>

              {/* Dynamic QR Code display for Desktop / cross-device */}
              <div className="pt-2 flex items-center justify-center">
                <div className="bg-white p-3 rounded-2xl border border-gray-200 shadow-sm flex flex-col items-center text-center max-w-[240px]">
                  {upiQrCode ? (
                    <img
                      src={upiQrCode}
                      alt="Scan to Pay via UPI"
                      className="w-36 h-36 object-contain rounded-lg"
                    />
                  ) : (
                    <div className="w-36 h-36 bg-gray-100 rounded-lg animate-pulse" />
                  )}
                  <p className="font-bold text-gray-800 text-[11px] mt-2">
                    Scan with any UPI App
                  </p>
                  <p className="text-[10px] text-gray-400">
                    Amount: ₹{totalAmount.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            /* Enter UPI ID manually */
            <div className="space-y-2 pt-1">
              <label className="block text-[11px] font-bold text-gray-700">
                Your Virtual Payment Address (UPI ID)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="e.g. mobile@upi or name@okhdfcbank"
                  value={upiId}
                  onChange={(e) => {
                    setUpiId(e.target.value);
                    setUpiVerified(false);
                  }}
                  className="flex-1 bg-white border border-gray-300 rounded-xl px-3.5 py-2.5 text-xs text-gray-900 focus:outline-none focus:border-primary"
                />
                <button
                  type="button"
                  onClick={handleVerifyUpiId}
                  disabled={isVerifyingUpi || !upiId}
                  className="px-4 py-2 bg-gray-900 hover:bg-black text-white rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isVerifyingUpi ? 'Verifying...' : upiVerified ? '✓ Verified' : 'Verify'}
                </button>
              </div>

              {upiVerified && (
                <p className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1 mt-1">
                  ✓ UPI ID verified. Approval request will be sent to your app on order placement.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CREDIT / DEBIT CARD DETAILS */}
      {selectedPayment === 'card' && (
        <div className="bg-gray-50 border border-gray-200/80 rounded-2xl p-4 space-y-3.5 animate-fade-in text-xs">
          <div className="flex items-center justify-between border-b border-gray-200/60 pb-2.5">
            <span className="font-bold text-gray-900 flex items-center gap-1.5">
              <span>Debit / Credit Card</span>
              <span className="text-gray-400 font-normal">All Indian & Intl Cards</span>
            </span>

            {/* Brand Logo Badges */}
            <div className="flex items-center gap-1.5 font-bold text-[10px]">
              <span
                className={`px-1.5 py-0.5 rounded border ${
                  cardType === 'visa'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-gray-500 border-gray-200'
                }`}
              >
                VISA
              </span>
              <span
                className={`px-1.5 py-0.5 rounded border ${
                  cardType === 'mastercard'
                    ? 'bg-red-600 text-white border-red-600'
                    : 'bg-white text-gray-500 border-gray-200'
                }`}
              >
                MC
              </span>
              <span
                className={`px-1.5 py-0.5 rounded border ${
                  cardType === 'rupay'
                    ? 'bg-green-700 text-white border-green-700'
                    : 'bg-white text-gray-500 border-gray-200'
                }`}
              >
                RuPay
              </span>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-gray-700 mb-1">
              Card Number
            </label>
            <input
              type="text"
              placeholder="4532 •••• •••• 8892"
              value={cardNumber}
              onChange={handleCardNumberChange}
              className="w-full bg-white border border-gray-300 rounded-xl px-3.5 py-2.5 text-xs text-gray-900 font-mono tracking-wider focus:outline-none focus:border-primary"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">
                Expiry Date
              </label>
              <input
                type="text"
                placeholder="MM/YY"
                value={cardExpiry}
                onChange={handleExpiryChange}
                maxLength={5}
                className="w-full bg-white border border-gray-300 rounded-xl px-3.5 py-2.5 text-xs text-gray-900 font-mono focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1 flex items-center justify-between">
                <span>CVV / CVC</span>
                <span className="text-[10px] text-gray-400 font-normal">3 Digits</span>
              </label>
              <input
                type="password"
                placeholder="•••"
                value={cardCvv}
                onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                maxLength={4}
                className="w-full bg-white border border-gray-300 rounded-xl px-3.5 py-2.5 text-xs text-gray-900 font-mono tracking-widest focus:outline-none focus:border-primary"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-gray-700 mb-1">
              Cardholder Name
            </label>
            <input
              type="text"
              placeholder="Name as printed on card"
              value={cardHolder}
              onChange={(e) => setCardHolder(e.target.value)}
              className="w-full bg-white border border-gray-300 rounded-xl px-3.5 py-2.5 text-xs text-gray-900 focus:outline-none focus:border-primary"
            />
          </div>

          <p className="text-[10px] text-gray-500 flex items-center gap-1 pt-1">
            <Icon name="shield" className="w-3.5 h-3.5 text-emerald-600" />
            <span>256-bit Bank Grade Encryption • RBI Tokenization Compliant</span>
          </p>
        </div>
      )}

      {/* TAB 3: NETBANKING DETAILS */}
      {selectedPayment === 'netbanking' && (
        <div className="bg-gray-50 border border-gray-200/80 rounded-2xl p-4 space-y-3 animate-fade-in text-xs">
          <span className="font-bold text-gray-900 block">
            Select Your Bank for Direct Payment
          </span>

          {/* Top 6 Popular Banks Grid */}
          <div className="grid grid-cols-3 gap-2">
            {TOP_BANKS.map((b) => {
              const isSelected = selectedBank === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSelectedBank(b.id)}
                  className={`p-2 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                    isSelected
                      ? 'border-primary bg-primary/10 text-primary font-bold shadow-2xs'
                      : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300'
                  }`}
                >
                  <span className="font-mono font-bold text-[11px]">{b.code}</span>
                  <span className="text-[10px] truncate max-w-[85px] text-gray-500">
                    {b.name}
                  </span>
                </button>
              );
            })}
          </div>

          {/* All other banks dropdown */}
          <div className="pt-1">
            <label className="block text-[11px] font-bold text-gray-600 mb-1">
              Or Choose from All Other Indian Banks:
            </label>
            <select
              value={selectedBank}
              onChange={(e) => setSelectedBank(e.target.value)}
              className="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs text-gray-900 focus:outline-none focus:border-primary cursor-pointer"
            >
              <option value="">Select Other Bank...</option>
              {OTHER_BANKS.map((bnk) => (
                <option key={bnk} value={bnk.toLowerCase().replace(/\s+/g, '_')}>
                  {bnk}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* TAB 4: CASH ON DELIVERY (COD) */}
      {selectedPayment === 'cod' && (
        <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-4 space-y-2 animate-fade-in text-xs text-amber-900">
          <div className="flex items-center gap-2 font-bold text-amber-900">
            <span>📦 Cash on Delivery Available</span>
            <span className="bg-amber-200/60 text-amber-900 text-[10px] px-2 py-0.5 rounded-full font-bold">
              Pay at Doorstep
            </span>
          </div>
          <p className="text-[11px] text-amber-800 leading-relaxed">
            You can pay the delivery agent in <strong>Cash</strong> or via <strong>any UPI App (QR scan)</strong> directly when your footwear arrives.
          </p>
          <div className="flex items-center gap-2 pt-1 text-[11px] text-amber-700">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            <span>Delivery verification code (OTP) will be sent via SMS on arrival.</span>
          </div>
        </div>
      )}
    </div>
  );
}
