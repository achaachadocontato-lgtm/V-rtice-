import { useState } from 'react';
import { X, Minus, Plus, Trash2, Clock, ArrowRight } from 'lucide-react';
import { useCart } from '../contexts/CartContext';
import { useCurrency } from '../contexts/CurrencyContext';
import { computeOrderShipping } from '../lib/calculations';
import { getCouponByCode } from '../lib/storeService';
import { StoreSettings } from '../types/store';
import { SafeImage } from './SafeImage';

interface CartDrawerProps {
  settings: StoreSettings;
  onProceedToCheckout: () => void;
}

export function CartDrawer({ settings, onProceedToCheckout }: CartDrawerProps) {
  const {
    items,
    isOpen,
    setIsOpen,
    updateQuantity,
    removeItem,
    subtotal,
    discount,
    appliedCoupon,
    setAppliedCoupon,
    estimatedMinDays,
    estimatedMaxDays,
  } = useCart();
  const { formatPrice } = useCurrency();

  const [couponInput, setCouponInput] = useState('');
  const [couponFeedback, setCouponFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  if (!isOpen) return null;

  const shippingFee = computeOrderShipping(Math.max(0, subtotal - discount), settings);
  const total = Math.max(0, subtotal - discount + shippingFee);
  const missingForFree = Math.max(0, settings.freeShippingThreshold - Math.max(0, subtotal - discount));

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    setCheckingCoupon(true);
    setCouponFeedback(null);
    const coupon = await getCouponByCode(code);
    setCheckingCoupon(false);

    if (!coupon || !coupon.active) {
      setCouponFeedback({ type: 'err', text: 'Invalid or inactive promo code.' });
      return;
    }
    if (subtotal < coupon.minOrderValue) {
      setCouponFeedback({
        type: 'err',
        text: `Minimum spend for this code: ${formatPrice(coupon.minOrderValue)}.`,
      });
      return;
    }
    if (coupon.maxUses && coupon.usedCount >= coupon.maxUses) {
      setCouponFeedback({ type: 'err', text: 'This promo code has reached its usage limit.' });
      return;
    }

    setAppliedCoupon(coupon);
    setCouponFeedback({ type: 'ok', text: `Promo code ${coupon.code} applied.` });
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Shopping bag">
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
        onClick={() => setIsOpen(false)}
      />
      <aside className="relative z-10 w-full max-w-md bg-white h-full flex flex-col border-l border-[#E4E4E0]">
        <div className="px-6 h-16 flex items-center justify-between border-b border-[#E4E4E0]">
          <h2 className="font-serif text-xl text-[#111111]">
            Bag ({items.reduce((s, i) => s + i.quantity, 0)})
          </h2>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label="Close bag"
            className="p-2 text-zinc-600 hover:text-[#111111] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <p className="font-serif text-2xl text-[#111111] mb-2">Your bag is empty</p>
              <p className="text-sm text-zinc-500 max-w-xs">
                Explore our contemporary menswear collection and add your selected pieces.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {settings.freeShippingThreshold > 0 && (
                <div className="pb-4 border-b border-[#F2F2EF] text-xs text-zinc-600">
                  {missingForFree > 0 ? (
                    <p>
                      Spend <span className="font-mono tabular-nums font-medium text-[#111111]">{formatPrice(missingForFree)}</span> more for complimentary UK delivery.
                    </p>
                  ) : (
                    <p className="text-emerald-800 font-medium">Complimentary UK delivery applied.</p>
                  )}
                </div>
              )}

              {items.map((item, idx) => (
                <div key={`${item.productId}-${item.size}-${item.color}`} className="flex gap-4 pb-5 border-b border-[#F2F2EF]">
                  <SafeImage
                    src={item.image}
                    alt={item.productName}
                    className="w-20 h-24 object-cover shrink-0 bg-[#F2F2EF]"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-medium text-[#111111] truncate">{item.productName}</h3>
                      <button
                        type="button"
                        onClick={() => removeItem(idx)}
                        aria-label={`Remove ${item.productName}`}
                        className="text-zinc-400 hover:text-red-700 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-xs text-zinc-500 mt-1">
                      {item.size} · {item.color}
                    </p>
                    <p className="text-[11px] text-zinc-500 mt-1 font-mono tabular-nums">
                      Est. delivery: {item.estimatedMinDays}–{item.estimatedMaxDays} days
                    </p>
                    <div className="mt-3 flex items-center justify-between">
                      <div className="inline-flex items-center border border-[#E4E4E0]">
                        <button
                          type="button"
                          onClick={() => updateQuantity(idx, -1)}
                          aria-label="Decrease quantity"
                          className="w-7 h-7 flex items-center justify-center hover:bg-[#F2F2EF] cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-8 text-center text-xs font-mono tabular-nums">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(idx, 1)}
                          aria-label="Increase quantity"
                          className="w-7 h-7 flex items-center justify-center hover:bg-[#F2F2EF] cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <p className="text-sm font-mono tabular-nums font-medium text-[#111111]">
                        {formatPrice(item.unitPrice * item.quantity)}
                      </p>
                    </div>
                  </div>
                </div>
              ))}

              {/* Promo code box */}
              <div className="pt-2">
                <label className="block text-xs text-zinc-600 mb-2">Promo code</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="e.g. WELCOME10"
                    className="flex-1 px-3 py-2 border border-[#E4E4E0] text-xs font-mono uppercase focus:outline-none focus:border-[#111111]"
                  />
                  <button
                    type="button"
                    onClick={handleApplyCoupon}
                    disabled={checkingCoupon}
                    className="px-4 py-2 border border-[#111111] text-xs font-medium hover:bg-[#111111] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {checkingCoupon ? '...' : 'Apply'}
                  </button>
                </div>
                {couponFeedback && (
                  <p className={`text-xs mt-1.5 ${couponFeedback.type === 'ok' ? 'text-emerald-800' : 'text-red-700'}`}>
                    {couponFeedback.text}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t border-[#E4E4E0] px-6 py-5 bg-[#FAFAFA] space-y-3">
            <div className="flex items-center gap-2 text-xs text-zinc-600 pb-2 border-b border-[#E4E4E0]">
              <Clock className="w-3.5 h-3.5 text-[#9A7B3C] shrink-0" />
              <span>
                Estimated UK delivery: <strong className="text-[#111111] font-mono tabular-nums">{estimatedMinDays}–{estimatedMaxDays} calendar days</strong>.
              </span>
            </div>
            <div className="flex justify-between text-sm text-zinc-600">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatPrice(subtotal)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-sm text-emerald-800">
                <span>Discount ({appliedCoupon?.code})</span>
                <span className="font-mono tabular-nums">-{formatPrice(discount)}</span>
              </div>
            )}
            <div className="flex justify-between text-sm text-zinc-600">
              <span>Delivery</span>
              <span className="font-mono tabular-nums">{shippingFee === 0 ? 'Free' : formatPrice(shippingFee)}</span>
            </div>
            <div className="flex justify-between text-base font-semibold text-[#111111] pt-2 border-t border-[#E4E4E0]">
              <span>Total</span>
              <span className="font-mono tabular-nums">{formatPrice(total)}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                onProceedToCheckout();
              }}
              className="w-full py-3.5 bg-[#111111] text-white text-xs font-medium tracking-[0.16em] uppercase hover:bg-zinc-800 transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Proceed to checkout</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
