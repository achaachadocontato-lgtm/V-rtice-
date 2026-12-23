import React, { useState } from 'react';
import { PackageSearch, Truck } from 'lucide-react';
import { computeTrackingLookupKey } from '../lib/calculations';
import { formatDateUK, ORDER_STATUS_LABELS_EN, PAYMENT_STATUS_LABELS_EN } from '../lib/i18n';
import { lookupTrackingByKey } from '../lib/storeService';
import { TrackingSummary } from '../types/store';

export function TrackingPage() {
  const [orderCode, setOrderCode] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<TrackingSummary | null>(null);
  const [notFound, setNotFound] = useState(false);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotFound(false);
    setResult(null);
    setLoading(true);
    try {
      const key = await computeTrackingLookupKey(orderCode, email);
      const data = await lookupTrackingByKey(key);
      if (data) setResult(data);
      else setNotFound(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-6 py-16">
      <div className="mb-10">
        <p className="text-xs tracking-[0.18em] uppercase text-[#9A7B3C] mb-2">
          Order Tracking
        </p>
        <h1 className="font-serif text-4xl text-[#111111] mb-3">Track Your Order</h1>
        <p className="text-sm text-zinc-600 leading-relaxed">
          To protect your personal data under UK GDPR, please enter your order number and the email
          address used at checkout.
        </p>
      </div>

      <form onSubmit={handleLookup} className="bg-white border border-[#E4E4E0] p-6 space-y-4">
        <div>
          <label className="block text-xs text-zinc-600 mb-1.5">Order number</label>
          <input
            required
            type="text"
            value={orderCode}
            onChange={(e) => setOrderCode(e.target.value.toUpperCase())}
            placeholder="e.g. VRT-2612-AB12CD"
            className="w-full px-3 py-2.5 border border-[#E4E4E0] text-sm font-mono uppercase focus:outline-none focus:border-[#111111]"
          />
        </div>
        <div>
          <label className="block text-xs text-zinc-600 mb-1.5">Email address</label>
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.co.uk"
            className="w-full px-3 py-2.5 border border-[#E4E4E0] text-sm focus:outline-none focus:border-[#111111]"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full py-3 bg-[#111111] text-white text-xs font-semibold tracking-[0.16em] uppercase hover:bg-zinc-800 transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <PackageSearch className="w-4 h-4" />
          <span>{loading ? 'Checking...' : 'Track Order'}</span>
        </button>
      </form>

      {notFound && (
        <div className="mt-6 border border-[#E4E4E0] bg-white p-5 text-sm text-zinc-600">
          No order matched that order number and email address. Please check your details and try
          again.
        </div>
      )}

      {result && (
        <div className="mt-8 bg-white border border-[#E4E4E0] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E4E4E0]">
            <div>
              <p className="text-xs text-zinc-500">Order</p>
              <p className="font-mono text-lg font-medium text-[#111111]">{result.orderCode}</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-zinc-500">Current Status</p>
              <p className="text-sm font-semibold text-[#111111]">
                {ORDER_STATUS_LABELS_EN[result.status] || result.status}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-xs text-zinc-500">Payment</p>
              <p className="text-[#111111]">
                {PAYMENT_STATUS_LABELS_EN[result.paymentStatus] || result.paymentStatus}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Estimated UK Delivery</p>
              <p className="font-mono tabular-nums text-[#111111]">
                {formatDateUK(result.estimatedMinDate)} – {formatDateUK(result.estimatedMaxDate)}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Items</p>
              <p className="font-mono tabular-nums text-[#111111]">{result.itemCount}</p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Tracking Number</p>
              <p className="font-mono text-[#111111]">
                {result.trackingCode || 'Awaiting dispatch'}
              </p>
            </div>
          </div>

          {result.trackingCode && (
            <div className="flex items-center gap-2 text-xs text-zinc-600 pt-3 border-t border-[#F2F2EF]">
              <Truck className="w-4 h-4 text-[#9A7B3C]" />
              <span>
                Courier: {result.shippingCarrier || 'Provided on dispatch'} · Tracking:{' '}
                <strong className="font-mono text-[#111111]">{result.trackingCode}</strong>
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
