import { Product } from '../types/store';
import { useCurrency } from '../contexts/CurrencyContext';
import { getCategoryLabelEN } from '../lib/i18n';
import { SafeImage } from './SafeImage';

interface ProductCardProps {
  product: Product;
  onSelect: (productId: string) => void;
}

export function ProductCard({ product, onSelect }: ProductCardProps) {
  const { formatPrice } = useCurrency();
  const hasDiscount = Boolean(product.compareAtPrice && product.compareAtPrice > product.salePrice);

  return (
    <article
      className="group cursor-pointer flex flex-col"
      onClick={() => onSelect(product.id)}
    >
      <div className="relative aspect-[4/3] w-full bg-[#F2F2EF] overflow-hidden mb-3.5">
        <SafeImage
          src={product.images[0]}
          alt={product.name}
          className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          fallbackLabel={product.name}
        />
      </div>

      <div className="flex flex-col flex-1">
        <p className="text-[11px] text-zinc-500 tracking-wide">
          {getCategoryLabelEN(product.category)}
          {product.pricePending || product.deliveryPending
            ? ' · Upcoming Release'
            : product.isDemo
              ? ' · Showcase'
              : ''}
          {!product.isDemo && product.isNew ? ' · New In' : ''}
          {!product.isDemo && hasDiscount ? ' · Sale' : ''}
        </p>

        <h3 className="text-[15px] font-medium text-[#111111] mt-1 line-clamp-1 group-hover:text-[#9A7B3C] transition-colors">
          {product.name}
        </h3>

        <div className="mt-1.5 flex items-baseline gap-2.5">
          {product.pricePending || product.salePrice <= 0 ? (
            <span className="text-sm font-mono tabular-nums font-medium text-zinc-600">
              Price TBC
            </span>
          ) : (
            <>
              <span className="text-sm font-mono tabular-nums font-medium text-[#111111]">
                {formatPrice(product.salePrice)}
              </span>
              {hasDiscount && (
                <span className="text-xs font-mono tabular-nums text-zinc-400 line-through">
                  {formatPrice(product.compareAtPrice!)}
                </span>
              )}
            </>
          )}
        </div>

        <p className="text-[11px] text-zinc-500 mt-1.5 font-mono tabular-nums">
          {product.deliveryPending || product.deliveryCalc.estimatedMaxDays <= 0
            ? 'UK delivery estimate pending supplier link'
            : `Est. UK delivery: ${product.deliveryCalc.estimatedMinDays}–${product.deliveryCalc.estimatedMaxDays} days`}
        </p>
      </div>
    </article>
  );
}
