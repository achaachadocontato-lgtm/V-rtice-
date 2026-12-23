import { ShoppingBag, Menu, X, Globe } from 'lucide-react';
import { useState } from 'react';
import { useCart } from '../contexts/CartContext';
import { useCurrency } from '../contexts/CurrencyContext';
import { SUPPORTED_CURRENCIES, SupportedCurrency } from '../types/store';

export type AppRoute =
  | 'home'
  | 'catalog'
  | 'product'
  | 'checkout'
  | 'tracking'
  | 'account'
  | 'admin';

interface HeaderProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute, params?: { category?: string; productId?: string }) => void;
}

export function Header({ currentRoute, onNavigate }: HeaderProps) {
  const { itemCount, setIsOpen } = useCart();
  const { currency, setCurrency } = useCurrency();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: Array<{ label: string; route: AppRoute }> = [
    { label: 'Collection', route: 'catalog' },
    { label: 'Track Order', route: 'tracking' },
    { label: 'My Account', route: 'account' },
  ];

  const handleNav = (route: AppRoute) => {
    setMobileMenuOpen(false);
    onNavigate(route);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#FAFAFA]/95 backdrop-blur-sm border-b border-[#E4E4E0]">
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="font-serif text-2xl font-semibold tracking-[0.22em] text-[#111111] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A7B3C]"
        >
          VÉRTICE
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-600"
        >
          {navItems.map((item) => {
            const active = currentRoute === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleNav(item.route)}
                className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer border-b ${
                  active
                    ? 'text-[#111111] border-[#9A7B3C]'
                    : 'border-transparent hover:text-[#111111] hover:border-zinc-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: currency switcher + 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden sm:inline-flex items-center gap-1 border-b border-transparent hover:border-[#E4E4E0] pb-0.5 text-zinc-600">
            <Globe className="w-3.5 h-3.5 text-[#9A7B3C] shrink-0" />
            <select
              aria-label="Select currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as SupportedCurrency)}
              className="bg-transparent text-[11px] font-mono font-medium tracking-wider text-[#111111] focus:outline-none cursor-pointer pr-1"
            >
              {SUPPORTED_CURRENCIES.map((cur) => (
                <option key={cur} value={cur}>
                  {cur}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setIsOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#111111] text-white text-xs font-medium tracking-wider uppercase hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span className="tabular-nums">Bag ({itemCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Open menu"
            className="md:hidden p-2 text-[#111111] hover:bg-zinc-100 cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileMenuOpen && (
        <nav className="md:hidden border-t border-[#E4E4E0] bg-white px-6 py-4 flex flex-col gap-3">
          {navItems.map((item) => (
            <button
              key={item.route}
              type="button"
              onClick={() => handleNav(item.route)}
              className={`text-left py-2 text-sm font-medium border-b border-[#F2F2EF] ${
                currentRoute === item.route ? 'text-[#9A7B3C]' : 'text-[#111111]'
              }`}
            >
              {item.label}
            </button>
          ))}
          <div className="pt-2 flex items-center justify-between text-xs text-zinc-600">
            <span className="inline-flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-[#9A7B3C]" />
              <span>Currency</span>
            </span>
            <select
              aria-label="Select currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as SupportedCurrency)}
              className="border border-[#E4E4E0] px-2 py-1 text-xs font-mono bg-white text-[#111111]"
            >
              {SUPPORTED_CURRENCIES.map((cur) => (
                <option key={cur} value={cur}>
                  {cur}
                </option>
              ))}
            </select>
          </div>
        </nav>
      )}
    </header>
  );
}
