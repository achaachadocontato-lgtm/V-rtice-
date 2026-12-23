import { useEffect, useState } from 'react';
import { ArrowLeft, Clock, Minus, Plus, RotateCcw, ShieldCheck } from 'lucide-react';
import { Product, Review } from '../types/store';
import { addDaysToDate } from '../lib/calculations';
import { formatDateUK, getCategoryLabelEN } from '../lib/i18n';
import { listApprovedReviews } from '../lib/storeService';
import { useCart } from '../contexts/CartContext';
import { useCurrency } from '../contexts/CurrencyContext';
import { SafeImage } from '../components/SafeImage';

interface ProductDetailPageProps {
  product: Product | undefined;
  onBack: () => void;
  onBuyNow: () => void;
}

export function ProductDetailPage({ product, onBack, onBuyNow }: ProductDetailPageProps) {
  const { addItem } = useCart();
  const { formatPrice } = useCurrency();
  const [selectedImage, setSelectedImage] = useState(0);
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!product) return;
    setSelectedImage(0);
    setSelectedSize(product.sizes[0] ?? 'One Size');
    setSelectedColor(product.colors[0] ?? 'Standard');
    setQuantity(1);
    setErrorMsg('');
    void listApprovedReviews(product.id).then(setReviews);
  }, [product]);

  if (!product) {
    return (
      <div className="max-w-4xl mx-auto px-6 py-20 text-center">
        <p className="font-serif text-2xl text-[#111111] mb-4">Item not found</p>
        <button
          type="button"
          onClick={onBack}
          className="px-6 py-2.5 bg-[#111111] text-white text-xs uppercase tracking-wider cursor-pointer"
        >
          Back to collection
        </button>
      </div>
    );
  }

  const canPurchase =
    !product.isDemo &&
    product.published &&
    product.available &&
    product.supplierAuthorized &&
    product.supplierStatus === 'ativo' &&
    product.deliveryCalc.reliableDeadline &&
    product.salePrice > 0;

  const isPricePending = Boolean(product.pricePending || product.salePrice <= 0);
  const isDeliveryPending = Boolean(product.deliveryPending || product.deliveryCalc.estimatedMaxDays <= 0);
  const minDate = isDeliveryPending ? '' : formatDateUK(addDaysToDate(product.deliveryCalc.estimatedMinDays).toISOString());
  const maxDate = isDeliveryPending ? '' : formatDateUK(addDaysToDate(product.deliveryCalc.estimatedMaxDays).toISOString());
  const hasDiscount = Boolean(!isPricePending && product.compareAtPrice && product.compareAtPrice > product.salePrice);

  const handleAdd = (goCheckout: boolean) => {
    if (!canPurchase) {
      setErrorMsg('This item is currently unavailable for purchase.');
      return;
    }
    setErrorMsg('');
    addItem({
      productId: product.id,
      productName: product.name,
      image: product.images[0] ?? '',
      size: selectedSize || 'One Size',
      color: selectedColor || 'Standard',
      quantity,
      unitPrice: product.salePrice,
      estimatedMinDays: product.deliveryCalc.estimatedMinDays,
      estimatedMaxDays: product.deliveryCalc.estimatedMaxDays,
    });
    if (goCheckout) onBuyNow();
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-10">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-xs text-zinc-600 hover:text-[#111111] mb-8 cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back to collection</span>
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
        {/* Gallery */}
        <div className="lg:col-span-7 space-y-4">
          <div className="aspect-square sm:aspect-[5/4] w-full bg-[#F2F2EF] overflow-hidden flex items-center justify-center">
            <SafeImage
              src={product.images[selectedImage]}
              alt={product.name}
              className="w-full h-full object-contain"
              fallbackLabel={product.name}
            />
          </div>
          {product.images.length > 1 && (
            <div className="grid grid-cols-4 sm:grid-cols-5 gap-3">
              {product.images.map((img, idx) => (
                <button
                  key={`${img}-${idx}`}
                  type="button"
                  onClick={() => setSelectedImage(idx)}
                  className={`aspect-square overflow-hidden border cursor-pointer ${
                    selectedImage === idx ? 'border-[#111111]' : 'border-[#E4E4E0] opacity-75 hover:opacity-100'
                  }`}
                >
                  <SafeImage src={img} alt={`${product.name} ${idx + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Sticky Purchase Module */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
          <div className="pb-5 border-b border-[#E4E4E0]">
            <p className="text-xs text-zinc-500 mb-2">
              {getCategoryLabelEN(product.category)} ·{' '}
              {canPurchase
                ? 'In stock'
                : isPricePending
                  ? 'Upcoming release'
                  : product.isDemo
                    ? 'Showcase preview'
                    : 'Unavailable'}
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl text-[#111111] leading-tight">
              {product.name}
            </h1>
            <div className="mt-4 flex flex-wrap items-baseline gap-3">
              {isPricePending ? (
                <span className="text-2xl font-mono tabular-nums font-medium text-zinc-700">
                  Price TBC
                </span>
              ) : (
                <>
                  <span className="text-2xl font-mono tabular-nums font-medium text-[#111111]">
                    {formatPrice(product.salePrice)}
                  </span>
                  {hasDiscount && (
                    <span className="text-sm font-mono tabular-nums text-zinc-400 line-through">
                      {formatPrice(product.compareAtPrice!)}
                    </span>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Size selection */}
          {product.sizes.length > 0 && (
            <div>
              <label className="block text-xs text-zinc-600 mb-2">
                Size: <span className="text-[#111111] font-medium">{selectedSize}</span>
              </label>
              <div className="flex flex-wrap gap-2">
                {product.sizes.map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setSelectedSize(size)}
                    className={`min-w-[44px] h-10 px-3 text-xs border transition-colors cursor-pointer ${
                      selectedSize === size
                        ? 'bg-[#111111] text-white border-[#111111]'
                        : 'bg-white text-[#111111] border-[#E4E4E0] hover:border-[#111111]'
                    }`}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Colour selection */}
          {product.colors.length > 0 && (
            <div>
              <label className="block text-xs text-zinc-600 mb-2">
                Colour: <span className="text-[#111111] font-medium">{selectedColor}</span>
              </label>
              <div className="flex flex-wrap gap-2">
                {product.colors.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => {
                      setSelectedColor(color);
                      const lower = color.toLowerCase();
                      if (product.images.length >= 3) {
                        if (lower === 'black' && product.images[0]?.includes('MA1F58_1_1cb3b63c')) {
                          setSelectedImage(0);
                        } else if (
                          (lower === 'grey' || lower === 'gray' || lower === 'cinza') &&
                          product.images[2]?.includes('MAINIM_2_44078b7a')
                        ) {
                          setSelectedImage(2);
                        }
                      }
                    }}
                    className={`h-10 px-4 text-xs border transition-colors cursor-pointer ${
                      selectedColor === color
                        ? 'bg-[#111111] text-white border-[#111111]'
                        : 'bg-white text-[#111111] border-[#E4E4E0] hover:border-[#111111]'
                    }`}
                  >
                    {color}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quantity */}
          <div>
            <label className="block text-xs text-zinc-600 mb-2">Quantity</label>
            <div className="inline-flex items-center border border-[#E4E4E0] bg-white">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="w-10 h-10 flex items-center justify-center hover:bg-[#F2F2EF] cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="w-12 text-center text-sm font-mono tabular-nums">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                aria-label="Increase quantity"
                className="w-10 h-10 flex items-center justify-center hover:bg-[#F2F2EF] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Transparent Conservative Delivery Estimate */}
          <div className="border border-[#E4E4E0] bg-white p-4 space-y-2 text-xs text-zinc-600">
            <div className="flex items-center gap-2 text-[#111111] font-medium">
              <Clock className="w-4 h-4 text-[#9A7B3C] shrink-0" />
              <span>Estimated UK Delivery</span>
            </div>
            {isDeliveryPending ? (
              <p className="leading-relaxed">
                UK delivery window will be calculated conservatively once the authorised supplier
                link and shipping method are confirmed.
              </p>
            ) : (
              <>
                <p className="font-mono tabular-nums text-[#111111]">
                  {product.deliveryCalc.estimatedMinDays} to {product.deliveryCalc.estimatedMaxDays} calendar days ({minDate} – {maxDate})
                </p>
                <p className="leading-relaxed">
                  Includes up to {product.deliveryCalc.internalDays} working days handling, supplier preparation, international shipping to the UK, customs clearance, and a {product.deliveryCalc.safetyMarginDays}-day buffer.
                </p>
              </>
            )}
          </div>

          {product.isDemo && (
            <div className="border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 leading-relaxed">
              {isPricePending || isDeliveryPending ? (
                <>
                  This upcoming product uses your <strong>uploaded real photography</strong>
                  {!isPricePending ? ' and confirmed price' : ''}. Purchasing remains paused until
                  {isPricePending ? ' the selling price,' : ''} the authorised supplier link, and
                  UK delivery estimate are confirmed in the admin console.
                </>
              ) : (
                <>
                  This is a <strong>showcase preview item</strong>. Purchasing remains disabled until
                  real product photos and an authorised supplier listing are published.
                </>
              )}
            </div>
          )}

          {errorMsg && <p className="text-xs text-red-700">{errorMsg}</p>}

          <div className="space-y-3 pt-1">
            <button
              type="button"
              disabled={!canPurchase}
              onClick={() => handleAdd(true)}
              className="w-full py-3.5 bg-[#111111] text-white text-xs font-semibold tracking-[0.16em] uppercase hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {isPricePending
                ? 'Awaiting Launch Price'
                : isDeliveryPending
                  ? 'Awaiting Supplier Link'
                  : product.isDemo
                    ? 'Showcase Preview'
                    : canPurchase
                      ? 'Buy Now'
                      : 'Currently Unavailable'}
            </button>
            <button
              type="button"
              disabled={!canPurchase}
              onClick={() => handleAdd(false)}
              className="w-full py-3.5 border border-[#111111] text-[#111111] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#F2F2EF] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Add to Bag
            </button>
          </div>

          {/* Description & returns */}
          <div className="pt-5 border-t border-[#E4E4E0] space-y-4">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#111111] mb-2">
                Description
              </h2>
              <p className="text-sm text-zinc-600 leading-relaxed whitespace-pre-line">
                {product.description}
              </p>
            </div>
            <div className="space-y-2 text-xs text-zinc-600 pt-3 border-t border-[#F2F2EF]">
              <p className="flex items-center gap-2">
                <RotateCcw className="w-3.5 h-3.5 text-[#9A7B3C]" />
                <span>14-day cancellation right for eligible UK online orders.</span>
              </p>
              <p className="flex items-center gap-2">
                <ShieldCheck className="w-3.5 h-3.5 text-[#9A7B3C]" />
                <span>{product.careAndReturns || 'Full support in case of shipping delay, damage, or faulty items.'}</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Real verified reviews */}
      {reviews.length > 0 && (
        <section className="mt-16 pt-10 border-t border-[#E4E4E0]">
          <h2 className="font-serif text-2xl text-[#111111] mb-6">Verified Reviews</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {reviews.map((r) => (
              <div key={r.id} className="border border-[#E4E4E0] bg-white p-5">
                <p className="text-sm text-zinc-700 leading-relaxed mb-3">“{r.comment}”</p>
                <p className="text-xs text-zinc-500">
                  <strong className="text-[#111111]">{r.customerName}</strong> ·{' '}
                  <span className="font-mono tabular-nums">{r.rating}/5</span>
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
