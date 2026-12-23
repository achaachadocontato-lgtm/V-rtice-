import React, { createContext, useContext, useEffect, useState } from 'react';
import { SUPPORTED_CURRENCIES, SupportedCurrency } from '../types/store';

export interface FxRatesState {
  available: boolean;
  rates: Partial<Record<SupportedCurrency, number>>;
  source: string;
  updatedAt: string | null;
  isStale: boolean;
  loading: boolean;
}

interface CurrencyContextValue {
  currency: SupportedCurrency;
  setCurrency: (next: SupportedCurrency) => void;
  fx: FxRatesState;
  getRate: (target?: SupportedCurrency) => number | null;
  convertFromBRL: (amountBrl: number, target?: SupportedCurrency) => number | null;
  formatPrice: (amountBrl: number, target?: SupportedCurrency) => string;
  formatExactCurrency: (amount: number, target: SupportedCurrency) => string;
}

const STORAGE_KEY = 'vertice_currency_v2';

const LOCALE_BY_CURRENCY: Record<SupportedCurrency, string> = {
  BRL: 'pt-BR',
  USD: 'en-US',
  EUR: 'de-DE',
  GBP: 'en-GB',
  CAD: 'en-CA',
  AUD: 'en-AU',
};

const CurrencyContext = createContext<CurrencyContextValue | null>(null);

export function formatExactCurrency(amount: number, target: SupportedCurrency): string {
  return new Intl.NumberFormat(LOCALE_BY_CURRENCY[target] || 'en-US', {
    style: 'currency',
    currency: target,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const [currency, setCurrencyState] = useState<SupportedCurrency>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) as SupportedCurrency | null;
      if (saved && (SUPPORTED_CURRENCIES as readonly string[]).includes(saved)) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'GBP';
  });

  const [fx, setFx] = useState<FxRatesState>({
    available: false,
    rates: { BRL: 1 },
    source: '',
    updatedAt: null,
    isStale: false,
    loading: true,
  });

  useEffect(() => {
    let cancelled = false;
    fetch('/api/fx/rates')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            available?: boolean;
            rates?: Partial<Record<SupportedCurrency, number>>;
            source?: string;
            updatedAt?: string | null;
            isStale?: boolean;
          } | null
        ) => {
          if (cancelled) return;
          if (data && data.rates) {
            setFx({
              available: Boolean(data.available),
              rates: { BRL: 1, ...data.rates },
              source: data.source ?? '',
              updatedAt: data.updatedAt ?? null,
              isStale: Boolean(data.isStale),
              loading: false,
            });
          } else {
            setFx((prev) => ({ ...prev, loading: false, available: false }));
          }
        }
      )
      .catch(() => {
        if (!cancelled) setFx((prev) => ({ ...prev, loading: false, available: false }));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const setCurrency = (next: SupportedCurrency) => {
    setCurrencyState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore
    }
  };

  const getRate = (target: SupportedCurrency = currency): number | null => {
    if (target === 'BRL') return 1;
    const rate = fx.rates[target];
    return typeof rate === 'number' && Number.isFinite(rate) && rate > 0 ? rate : null;
  };

  const convertFromBRL = (amountBrl: number, target: SupportedCurrency = currency): number | null => {
    if (target === 'BRL') return amountBrl;
    const rate = getRate(target);
    if (!rate) return null;
    return Math.round(amountBrl * rate * 100) / 100;
  };

  const formatPrice = (amountBrl: number, target: SupportedCurrency = currency): string => {
    if (target === 'BRL') return formatExactCurrency(amountBrl, 'BRL');
    const converted = convertFromBRL(amountBrl, target);
    if (converted === null) {
      return formatExactCurrency(amountBrl, 'BRL');
    }
    return formatExactCurrency(converted, target);
  };

  return (
    <CurrencyContext.Provider
      value={{
        currency,
        setCurrency,
        fx,
        getRate,
        convertFromBRL,
        formatPrice,
        formatExactCurrency,
      }}
    >
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency(): CurrencyContextValue {
  const ctx = useContext(CurrencyContext);
  if (!ctx) throw new Error('useCurrency deve ser utilizado dentro de CurrencyProvider.');
  return ctx;
}
