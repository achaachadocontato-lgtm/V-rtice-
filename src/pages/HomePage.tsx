import { ArrowRight, ShieldCheck, Clock, RotateCcw, Lock } from 'lucide-react';
import {
  BRAND_IMAGES,
  PRODUCT_CATEGORIES,
  Product,
  Review,
  StoreSettings,
} from '../types/store';
import { getCategoryLabelEN } from '../lib/i18n';
import { SafeImage } from '../components/SafeImage';
import { ProductCard } from '../components/ProductCard';
import { AppRoute } from '../components/Header';
import { LegalDocKey } from '../components/Footer';
import { FIRST_REAL_PRODUCT_BEANIE } from '../data/demoProducts';

interface HomePageProps {
  products: Product[];
  reviews: Review[];
  settings: StoreSettings;
  loading: boolean;
  onNavigate: (route: AppRoute, params?: { category?: string; productId?: string }) => void;
  onOpenLegal: (doc: LegalDocKey) => void;
}

const EDITORIAL_GROUPS = [
  {
    title: 'Tailoring & Shirting',
    subtitle: 'Formal Shirts · Tailored Trousers · Casual Shirts',
    image: BRAND_IMAGES.tailoring,
    targetCategory: 'Camisas sociais',
  },
  {
    title: 'Essentials & Denim',
    subtitle: 'T-Shirts · Jeans · Cargo · Shorts',
    image: BRAND_IMAGES.casual,
    targetCategory: 'Camisetas masculinas',
  },
  {
    title: 'Outerwear & Layers',
    subtitle: 'Structured Jackets & Sweatshirts',
    image: BRAND_IMAGES.outerwear,
    targetCategory: 'Jaquetas e moletons',
  },
  {
    title: 'Footwear & Leather',
    subtitle: 'Minimalist Trainers · Dress Shoes',
    image: BRAND_IMAGES.footwear,
    targetCategory: 'Tênis masculinos',
  },
  {
    title: 'Accessories & Watches',
    subtitle: 'Watches · Sunglasses · Wallets · Belts',
    image: BRAND_IMAGES.accessories,
    targetCategory: 'Relógios',
  },
];

const FOR_EVERY_MOMENT_ITEMS: Array<{
  title: string;
  subtitle: string;
  image: string;
  route: AppRoute;
  category?: string;
  productId?: string;
}> = [
  {
    title: 'Everyday Comfort',
    subtitle: 'Soft heavyweight staples made for relaxed daily wear.',
    image: BRAND_IMAGES.casual,
    route: 'catalog',
    category: 'Camisetas masculinas',
  },
  {
    title: 'Outdoor Protection',
    subtitle: 'Thermal and reflective cold-weather gear for running and cycling.',
    image: FIRST_REAL_PRODUCT_BEANIE.images[0],
    route: 'catalog',
    category: 'Acessórios masculinos',
  },
  {
    title: 'City & Travel',
    subtitle: 'Weather-ready outerwear designed for unpredictable UK days.',
    image: BRAND_IMAGES.outerwear,
    route: 'catalog',
    category: 'Jaquetas e moletons',
  },
  {
    title: 'Work & Evening',
    subtitle: 'Clean tailoring and crisp shirting with understated style.',
    image: BRAND_IMAGES.tailoring,
    route: 'catalog',
    category: 'Camisas sociais',
  },
];

export function HomePage({
  products,
  reviews,
  settings,
  loading,
  onNavigate,
  onOpenLegal,
}: HomePageProps) {
  const newArrivals = products.filter((p) => p.isNew).slice(0, 6);
  const featured = products.filter((p) => p.featured).slice(0, 6);
  const bestSellers = products.filter((p) => p.isBestSeller).slice(0, 6);
  const offers = products
    .filter((p) => p.compareAtPrice && p.compareAtPrice > p.salePrice)
    .slice(0, 6);
  const showcase = featured.length > 0 ? featured : products.slice(0, 6);
  const isDemoMode = products.length > 0 && products.every((p) => p.isDemo);

  return (
    <div>
      {/* 1. Editorial Hero */}
      <section className="relative h-[78vh] min-h-[540px] max-h-[760px] w-full overflow-hidden bg-[#111111]">
        <SafeImage
          src={BRAND_IMAGES.hero}
          alt="VÉRTICE UK contemporary menswear editorial"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/15" />

        <div className="relative z-10 h-full max-w-7xl mx-auto px-6 flex flex-col justify-end pb-14 md:pb-20">
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-[0.22em] uppercase text-[#C9A96E] mb-4">
              United Kingdom · Menswear
            </p>
            <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-medium text-white leading-[1.06] tracking-tight mb-5">
              Clean tailoring, essential fabrics, and complete transparency.
            </h1>
            <p className="text-sm sm:text-base text-zinc-200 max-w-lg leading-relaxed mb-8">
              Contemporary menswear delivered across the UK with clear GBP (£) pricing,
              realistic delivery estimates, and dedicated customer protection.
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('catalog')}
                className="inline-flex items-center gap-2.5 px-7 py-3.5 bg-white text-[#111111] text-xs font-semibold tracking-[0.16em] uppercase hover:bg-zinc-200 transition-colors cursor-pointer"
              >
                <span>Shop Collection</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('tracking')}
                className="inline-flex items-center gap-2 px-6 py-3.5 border border-white/40 text-white text-xs font-medium tracking-[0.16em] uppercase hover:bg-white/10 transition-colors cursor-pointer"
              >
                <span>Track Order</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Store Guarantees Strip */}
      <section className="border-b border-[#E4E4E0] bg-white">
        <div className="max-w-7xl mx-auto px-6 py-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="flex items-start gap-3">
            <Clock className="w-5 h-5 text-[#9A7B3C] shrink-0 mt-0.5 stroke-[1.5]" />
            <div>
              <h2 className="text-sm font-medium text-[#111111]">Honest UK Delivery</h2>
              <p className="text-xs text-zinc-500 mt-1">
                Includes a {settings.safetyMarginDays}-day safety buffer for customs and transit.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Lock className="w-5 h-5 text-[#9A7B3C] shrink-0 mt-0.5 stroke-[1.5]" />
            <div>
              <h2 className="text-sm font-medium text-[#111111]">Verified GBP Payments</h2>
              <p className="text-xs text-zinc-500 mt-1">
                Pay securely in Pounds Sterling (£) via card, Apple Pay, or Google Pay.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <RotateCcw className="w-5 h-5 text-[#9A7B3C] shrink-0 mt-0.5 stroke-[1.5]" />
            <div>
              <h2 className="text-sm font-medium text-[#111111]">14-Day UK Returns</h2>
              <p className="text-xs text-zinc-500 mt-1">
                Cancel eligible online orders within 14 calendar days of delivery.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[#9A7B3C] shrink-0 mt-0.5 stroke-[1.5]" />
            <div>
              <h2 className="text-sm font-medium text-[#111111]">Dedicated Support</h2>
              <p className="text-xs text-zinc-500 mt-1">
                Full order tracking, exchange assistance, and straightforward refunds.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 2.5. For Every Moment — Interactive Situation Selector */}
      <section id="for-every-moment" className="max-w-7xl mx-auto px-6 pt-16 pb-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10 pb-5 border-b border-[#E4E4E0]">
          <div className="max-w-xl">
            <p className="text-xs tracking-[0.18em] uppercase text-[#9A7B3C] mb-2">
              Shop by Situation
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl text-[#111111] leading-tight">
              For Every Moment.
            </h2>
            <p className="text-sm sm:text-base text-zinc-600 mt-2">
              Comfort, protection, and style for every situation.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('catalog')}
            className="text-xs font-medium tracking-[0.14em] uppercase text-[#111111] border-b border-[#111111] pb-0.5 self-start md:self-auto hover:text-[#9A7B3C] hover:border-[#9A7B3C] transition-colors cursor-pointer whitespace-nowrap"
          >
            Explore All
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {FOR_EVERY_MOMENT_ITEMS.map((item) => (
            <button
              key={item.title}
              type="button"
              onClick={() =>
                onNavigate(item.route, {
                  category: item.category,
                  productId: item.productId,
                })
              }
              className="group text-left flex flex-col cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A7B3C]"
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F2F2EF] mb-3.5">
                <SafeImage
                  src={item.image}
                  alt={item.title}
                  className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                />
              </div>
              <h3 className="font-serif text-xl text-[#111111] group-hover:text-[#9A7B3C] transition-colors">
                {item.title}
              </h3>
              <p className="text-xs text-zinc-600 leading-relaxed mt-1.5 flex-1">
                {item.subtitle}
              </p>
              <span className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-[#111111] group-hover:text-[#9A7B3C] transition-colors">
                <span>Shop now</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* 3. Curated Categories Editorial Grid */}
      <section className="max-w-7xl mx-auto px-6 py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs tracking-[0.18em] uppercase text-[#9A7B3C] mb-2">Categories</p>
            <h2 className="font-serif text-3xl sm:text-4xl text-[#111111]">
              The Complete Wardrobe
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('catalog')}
            className="text-xs font-medium tracking-[0.14em] uppercase text-[#111111] border-b border-[#111111] pb-0.5 self-start sm:self-auto hover:text-[#9A7B3C] hover:border-[#9A7B3C] transition-colors cursor-pointer"
          >
            View all 15 categories
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {EDITORIAL_GROUPS.map((group, idx) => (
            <button
              key={group.title}
              type="button"
              onClick={() => onNavigate('catalog', { category: group.targetCategory })}
              className={`group text-left cursor-pointer ${idx === 0 ? 'lg:col-span-2' : ''}`}
            >
              <div
                className={`relative overflow-hidden bg-[#F2F2EF] ${
                  idx === 0 ? 'aspect-[16/9] lg:aspect-[21/9]' : 'aspect-[4/3]'
                }`}
              >
                <SafeImage
                  src={group.image}
                  alt={group.title}
                  className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 text-white">
                  <p className="text-[11px] text-zinc-200 mb-1">{group.subtitle}</p>
                  <h3 className="font-serif text-2xl">{group.title}</h3>
                </div>
              </div>
            </button>
          ))}
        </div>

        {/* All 15 category links */}
        <div className="mt-10 pt-8 border-t border-[#E4E4E0] flex flex-wrap gap-x-6 gap-y-3">
          {PRODUCT_CATEGORIES.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => onNavigate('catalog', { category })}
              className="text-sm text-zinc-600 hover:text-[#111111] transition-colors cursor-pointer whitespace-nowrap"
            >
              {getCategoryLabelEN(category)}
            </button>
          ))}
        </div>
      </section>

      {/* 4. Published Catalogue Showcase */}
      <section className="max-w-7xl mx-auto px-6 py-10">
        <div className="flex items-end justify-between gap-4 mb-8 pb-4 border-b border-[#E4E4E0]">
          <div>
            <p className="text-xs tracking-[0.18em] uppercase text-[#9A7B3C] mb-2">
              {isDemoMode
                ? 'Showcase Preview'
                : newArrivals.length > 0
                  ? 'New Arrivals'
                  : 'Collection'}
            </p>
            <h2 className="font-serif text-3xl text-[#111111]">
              {isDemoMode
                ? 'Collection Preview'
                : showcase.length > 0
                  ? 'Curated Pieces'
                  : 'Catalogue in Curation'}
            </h2>
            {isDemoMode && (
              <p className="text-xs text-zinc-500 mt-1.5 max-w-xl">
                Showcase items for visual preview (checkout disabled). Automatically replaced
                once live products are published.
              </p>
            )}
          </div>
          {showcase.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('catalog')}
              className="text-xs font-medium tracking-[0.14em] uppercase text-[#111111] border-b border-[#111111] pb-0.5 hover:text-[#9A7B3C] hover:border-[#9A7B3C] transition-colors cursor-pointer whitespace-nowrap"
            >
              View All
            </button>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
            {[1, 2, 3].map((n) => (
              <div key={n} className="animate-pulse">
                <div className="aspect-[4/3] bg-[#F2F2EF] mb-3" />
                <div className="h-3 w-24 bg-[#F2F2EF] mb-2" />
                <div className="h-4 w-48 bg-[#F2F2EF] mb-2" />
                <div className="h-4 w-20 bg-[#F2F2EF]" />
              </div>
            ))}
          </div>
        ) : showcase.length === 0 ? (
          <div className="border border-[#E4E4E0] bg-white px-8 py-14 text-center">
            <p className="font-serif text-2xl text-[#111111] mb-3">
              No pieces published yet
            </p>
            <p className="text-sm text-zinc-600 max-w-lg mx-auto mb-6 leading-relaxed">
              This store lists verified menswear items with transparent GBP pricing and conservative
              UK delivery estimates.
            </p>
            <div className="flex flex-wrap justify-center gap-4">
              <button
                type="button"
                onClick={() => onOpenLegal('prazos')}
                className="px-6 py-3 border border-[#E4E4E0] text-[#111111] text-xs font-medium tracking-[0.14em] uppercase hover:border-[#111111] transition-colors cursor-pointer"
              >
                Read UK Delivery Policy
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-16">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-10">
              {showcase.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onSelect={(id) => onNavigate('product', { productId: id })}
                />
              ))}
            </div>

            {bestSellers.length > 0 && (
              <div>
                <h3 className="font-serif text-2xl text-[#111111] mb-6 pb-3 border-b border-[#E4E4E0]">
                  Most Popular
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-10">
                  {bestSellers.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onSelect={(id) => onNavigate('product', { productId: id })}
                    />
                  ))}
                </div>
              </div>
            )}

            {offers.length > 0 && (
              <div>
                <h3 className="font-serif text-2xl text-[#111111] mb-6 pb-3 border-b border-[#E4E4E0]">
                  Seasonal Offers
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-10">
                  {offers.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onSelect={(id) => onNavigate('product', { productId: id })}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 5. Verified Reviews */}
      {reviews.length > 0 && (
        <section className="max-w-7xl mx-auto px-6 py-14 border-t border-[#E4E4E0] mt-10">
          <p className="text-xs tracking-[0.18em] uppercase text-[#9A7B3C] mb-2">
            Verified Reviews
          </p>
          <h2 className="font-serif text-3xl text-[#111111] mb-8">
            What our customers say
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {reviews.slice(0, 3).map((review) => (
              <blockquote key={review.id} className="border-t border-[#111111] pt-5">
                <p className="text-sm text-zinc-700 leading-relaxed mb-4">“{review.comment}”</p>
                <footer className="text-xs text-zinc-500">
                  <span className="font-medium text-[#111111]">{review.customerName}</span> ·{' '}
                  <span className="font-mono tabular-nums">{review.rating}/5</span> · Verified Buyer
                </footer>
              </blockquote>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
