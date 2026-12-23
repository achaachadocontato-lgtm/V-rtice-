import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { PRODUCT_CATEGORIES, Product } from '../types/store';
import { getCategoryLabelEN } from '../lib/i18n';
import { ProductCard } from '../components/ProductCard';

interface CatalogPageProps {
  products: Product[];
  initialCategory?: string;
  loading: boolean;
  onSelectProduct: (productId: string) => void;
}

export function CatalogPage({
  products,
  initialCategory,
  loading,
  onSelectProduct,
}: CatalogPageProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory || 'Todas');
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'price_asc' | 'price_desc' | 'fastest'>('recent');

  const filtered = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const list = products.filter((p) => {
      if (selectedCategory !== 'Todas' && p.category !== selectedCategory) return false;
      if (term) {
        const hay = `${p.name} ${getCategoryLabelEN(p.category)} ${p.category} ${p.description}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });

    if (sortBy === 'price_asc') {
      return [...list].sort((a, b) => {
        if (Boolean(a.pricePending) !== Boolean(b.pricePending)) return a.pricePending ? 1 : -1;
        return a.salePrice - b.salePrice;
      });
    }
    if (sortBy === 'price_desc') {
      return [...list].sort((a, b) => {
        if (Boolean(a.pricePending) !== Boolean(b.pricePending)) return a.pricePending ? 1 : -1;
        return b.salePrice - a.salePrice;
      });
    }
    if (sortBy === 'fastest') {
      return [...list].sort((a, b) => {
        if (Boolean(a.deliveryPending) !== Boolean(b.deliveryPending)) return a.deliveryPending ? 1 : -1;
        return a.deliveryCalc.estimatedMaxDays - b.deliveryCalc.estimatedMaxDays;
      });
    }
    return list;
  }, [products, selectedCategory, searchTerm, sortBy]);

  const isDemoMode = products.length > 0 && products.every((p) => p.isDemo);

  return (
    <div className="max-w-7xl mx-auto px-6 py-12">
      <div className="pb-8 border-b border-[#E4E4E0] mb-8">
        <p className="text-xs tracking-[0.18em] uppercase text-[#9A7B3C] mb-2">
          {isDemoMode ? 'Catalogue · Showcase Preview' : 'Catalogue'}
        </p>
        <h1 className="font-serif text-4xl text-[#111111]">
          {selectedCategory === 'Todas'
            ? 'Menswear Collection'
            : getCategoryLabelEN(selectedCategory)}
        </h1>
        {isDemoMode && (
          <p className="text-xs text-zinc-500 mt-2">
            Showcase items displayed for visual preview only. They will be replaced automatically
            when live products are published.
          </p>
        )}
      </div>

      {/* Filters toolbar */}
      <div className="flex flex-col md:flex-row gap-4 md:items-center justify-between mb-8">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search pieces, fabric or category..."
            className="w-full pl-9 pr-4 py-2.5 bg-white border border-[#E4E4E0] text-sm focus:outline-none focus:border-[#111111]"
          />
        </div>

        <div className="flex items-center gap-4">
          <select
            aria-label="Filter by category"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-2.5 bg-white border border-[#E4E4E0] text-sm focus:outline-none focus:border-[#111111]"
          >
            <option value="Todas">All Categories (15)</option>
            {PRODUCT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {getCategoryLabelEN(cat)}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort products"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="px-3 py-2.5 bg-white border border-[#E4E4E0] text-sm focus:outline-none focus:border-[#111111]"
          >
            <option value="recent">Sort: Featured</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="fastest">Fastest Delivery</option>
          </select>
        </div>
      </div>

      {/* Category quick buttons */}
      <div className="flex flex-wrap gap-2 mb-10">
        {['Todas', ...PRODUCT_CATEGORIES].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`px-3 py-1.5 text-xs transition-colors cursor-pointer whitespace-nowrap border ${
              selectedCategory === cat
                ? 'bg-[#111111] text-white border-[#111111]'
                : 'bg-white text-zinc-600 border-[#E4E4E0] hover:border-[#111111] hover:text-[#111111]'
            }`}
          >
            {getCategoryLabelEN(cat)}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
          {[1, 2, 3].map((i) => (
            <div key={i} className="animate-pulse">
              <div className="aspect-[4/3] bg-[#F2F2EF] mb-3" />
              <div className="h-4 w-40 bg-[#F2F2EF]" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="border border-[#E4E4E0] bg-white py-16 px-6 text-center">
          <p className="font-serif text-2xl text-[#111111] mb-2">
            No items found
          </p>
          <p className="text-sm text-zinc-500 max-w-md mx-auto">
            {products.length === 0
              ? 'No live products have been published yet.'
              : 'Try clearing your filters or searching for another term.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-10">
          {filtered.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              onSelect={onSelectProduct}
            />
          ))}
        </div>
      )}
    </div>
  );
}
