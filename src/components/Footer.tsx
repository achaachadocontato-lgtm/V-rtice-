import { AppRoute } from './Header';
import { StoreSettings } from '../types/store';

export type LegalDocKey = 'cdc' | 'privacidade' | 'termos' | 'trocas' | 'prazos';

interface FooterProps {
  settings: StoreSettings;
  onNavigate: (route: AppRoute) => void;
  onOpenLegal: (doc: LegalDocKey) => void;
}

export function Footer({ settings, onNavigate, onOpenLegal }: FooterProps) {
  const year = new Date().getFullYear();

  return (
    <footer className="bg-[#111111] text-zinc-300 mt-20">
      <div className="max-w-7xl mx-auto px-6 py-14 grid grid-cols-1 md:grid-cols-4 gap-10 border-b border-zinc-800">
        <div className="md:col-span-2">
          <p className="font-serif text-2xl tracking-[0.22em] text-white mb-4">
            {settings.storeName || 'VÉRTICE'}
          </p>
          <p className="text-sm text-zinc-400 max-w-md leading-relaxed mb-5">
            Contemporary menswear curated for the United Kingdom. Clear GBP (£) pricing,
            conservative UK delivery estimates, and dedicated customer protection on every order.
          </p>
          <div className="text-xs text-zinc-400 space-y-1">
            {settings.legalName && <p>Registered Name: {settings.legalName}</p>}
            {settings.businessAddress && <p>{settings.businessAddress}</p>}
            <p>
              Customer Support:{' '}
              <span className="text-zinc-200">
                {settings.supportEmail || 'achaachadocontato@gmail.com'}
              </span>
              {settings.supportPhone ? ` · ${settings.supportPhone}` : ''}
            </p>
            <p className="text-zinc-500">United Kingdom · GBP (£)</p>
          </div>
        </div>

        <div>
          <h3 className="text-xs font-semibold tracking-[0.16em] uppercase text-[#C9A96E] mb-4">
            Navigation
          </h3>
          <ul className="space-y-2.5 text-sm">
            <li>
              <button
                type="button"
                onClick={() => onNavigate('catalog')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Full Collection
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onNavigate('tracking')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Track Your Order
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onNavigate('account')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                My Account
              </button>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-semibold tracking-[0.16em] uppercase text-[#C9A96E] mb-4">
            Customer Care & Legal
          </h3>
          <ul className="space-y-2.5 text-sm">
            <li>
              <button
                type="button"
                onClick={() => onOpenLegal('prazos')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                UK Delivery & Customs
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onOpenLegal('trocas')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Returns & Refunds
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onOpenLegal('cdc')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                14-Day Cancellation Right
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onOpenLegal('privacidade')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Privacy Policy (UK GDPR)
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => onOpenLegal('termos')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Terms & Conditions
              </button>
            </li>
          </ul>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-500">
        <p>© {year} {settings.storeName || 'VÉRTICE'}. All rights reserved.</p>
        <p>Server-verified payments · UK GDPR & Consumer Contracts compliant</p>
      </div>
    </footer>
  );
}
