import { SupportedCurrency } from './internationalGateway.ts';

export interface FxRatesResponse {
  available: boolean;
  base: 'BRL';
  rates: Partial<Record<SupportedCurrency, number>>;
  source: string;
  updatedAt: string | null;
  isStale: boolean;
}

const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
let cachedRates: {
  rates: Partial<Record<SupportedCurrency, number>>;
  updatedAt: string;
  expiresAt: number;
} | null = null;

/**
 * Fetches live official ECB-based exchange rates from Frankfurter (BRL -> USD/EUR/GBP/CAD/AUD).
 * Never invents fake quotes: returns available=false if never successfully retrieved.
 */
export async function getLiveFxRates(): Promise<FxRatesResponse> {
  const now = Date.now();
  if (cachedRates && cachedRates.expiresAt > now) {
    return {
      available: true,
      base: 'BRL',
      rates: cachedRates.rates,
      source: 'Frankfurter (ECB)',
      updatedAt: cachedRates.updatedAt,
      isStale: false,
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(
      'https://api.frankfurter.app/latest?from=BRL&to=USD,EUR,GBP,CAD,AUD',
      {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      }
    );
    clearTimeout(timer);

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const data = (await res.json()) as {
      date?: string;
      rates?: Record<string, number>;
    };

    const rawRates = data.rates ?? {};
    const normalized: Partial<Record<SupportedCurrency, number>> = {
      BRL: 1,
    };
    (['USD', 'EUR', 'GBP', 'CAD', 'AUD'] as SupportedCurrency[]).forEach((cur) => {
      const val = Number(rawRates[cur]);
      if (Number.isFinite(val) && val > 0) {
        normalized[cur] = val;
      }
    });

    const updatedAt = new Date().toISOString();
    cachedRates = {
      rates: normalized,
      updatedAt,
      expiresAt: now + CACHE_TTL_MS,
    };

    return {
      available: true,
      base: 'BRL',
      rates: normalized,
      source: 'Frankfurter (ECB)',
      updatedAt,
      isStale: false,
    };
  } catch {
    if (cachedRates) {
      return {
        available: true,
        base: 'BRL',
        rates: cachedRates.rates,
        source: 'Frankfurter (ECB - cache anterior)',
        updatedAt: cachedRates.updatedAt,
        isStale: true,
      };
    }

    return {
      available: false,
      base: 'BRL',
      rates: { BRL: 1 },
      source: 'Cotação indisponível no momento',
      updatedAt: null,
      isStale: true,
    };
  }
}
