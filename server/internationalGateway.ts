import crypto from 'node:crypto';

export type SupportedCurrency = 'BRL' | 'USD' | 'EUR' | 'GBP' | 'CAD' | 'AUD';

export const SUPPORTED_CURRENCIES: SupportedCurrency[] = ['GBP', 'EUR', 'USD', 'BRL', 'CAD', 'AUD'];

const DEFAULT_ALLOWED_COUNTRIES = [
  'GB', 'IE', 'US', 'CA', 'PT', 'ES', 'FR', 'DE', 'IT', 'NL', 'BE',
  'CH', 'AT', 'SE', 'NO', 'DK', 'FI', 'AU', 'NZ', 'BR',
];

export interface InternationalGatewayStatus {
  configured: boolean;
  provider: 'stripe';
  environment: 'test' | 'live' | 'unconfigured';
  hasSecretKey: boolean;
  hasWebhookSecret: boolean;
  settlementCurrency: string;
  supportedCurrencies: SupportedCurrency[];
  allowedCountries: string[];
  missingVars: string[];
  webhookEndpointPath: string;
  docsUrl: string;
  settlementNote: string;
}

export function getInternationalGatewayStatus(): InternationalGatewayStatus {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim() || '';
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() || '';
  const settlementCurrency = (process.env.STRIPE_SETTLEMENT_CURRENCY?.trim() || 'BRL').toUpperCase();

  const rawCountries = process.env.STRIPE_ALLOWED_COUNTRIES?.trim();
  const allowedCountries = rawCountries
    ? rawCountries
        .split(',')
        .map((c) => c.trim().toUpperCase())
        .filter((c) => /^[A-Z]{2}$/.test(c))
    : DEFAULT_ALLOWED_COUNTRIES;

  const missingVars: string[] = [];
  if (!secretKey) missingVars.push('STRIPE_SECRET_KEY');
  if (!webhookSecret) missingVars.push('STRIPE_WEBHOOK_SECRET');

  let environment: 'test' | 'live' | 'unconfigured' = 'unconfigured';
  if (secretKey.startsWith('sk_live_') || secretKey.startsWith('rk_live_')) {
    environment = 'live';
  } else if (secretKey.startsWith('sk_test_') || secretKey.startsWith('rk_test_')) {
    environment = 'test';
  }

  return {
    configured: Boolean(secretKey && webhookSecret),
    provider: 'stripe',
    environment,
    hasSecretKey: Boolean(secretKey),
    hasWebhookSecret: Boolean(webhookSecret),
    settlementCurrency,
    supportedCurrencies: SUPPORTED_CURRENCIES,
    allowedCountries: allowedCountries.length > 0 ? allowedCountries : DEFAULT_ALLOWED_COUNTRIES,
    missingVars,
    webhookEndpointPath: '/api/webhooks/stripe',
    docsUrl: 'https://docs.stripe.com/api/checkout/sessions',
    settlementNote:
      'Na Stripe Brasil, o cliente internacional paga na moeda dele (USD, EUR, GBP, CAD ou AUD) com cartão ou carteira digital (Apple Pay / Google Pay). A Stripe realiza a conversão cambial e deposita automaticamente em Reais (BRL) na conta bancária brasileira vinculada (ex.: Cora PJ).',
  };
}

export interface CreateStripeSessionInput {
  orderCode: string;
  currency: SupportedCurrency;
  customerEmail: string;
  customerName?: string;
  items: Array<{
    name: string;
    description?: string;
    unitAmountCents: number;
    quantity: number;
  }>;
  shippingFeeCents?: number;
  successUrl: string;
  cancelUrl: string;
  fxRateUsed: number;
  originalTotalBrl: number;
}

export interface StripeSessionResult {
  id: string;
  url: string | null;
  status: string;
  paymentStatus: 'paid' | 'unpaid' | 'no_payment_required';
  currency: string;
  amountTotalCents: number;
  paymentIntentId?: string;
}

function getStripeKeyOrThrow(): string {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) {
    throw new Error('STRIPE_SECRET_KEY não configurada no servidor.');
  }
  return key;
}

export async function createStripeCheckoutSession(
  input: CreateStripeSessionInput
): Promise<StripeSessionResult> {
  const secretKey = getStripeKeyOrThrow();
  const status = getInternationalGatewayStatus();

  const params = new URLSearchParams();
  params.append('mode', 'payment');
  params.append('success_url', input.successUrl);
  params.append('cancel_url', input.cancelUrl);
  params.append('client_reference_id', input.orderCode);
  params.append('customer_email', input.customerEmail);
  params.append('metadata[orderCode]', input.orderCode);
  params.append('metadata[originalCurrency]', 'BRL');
  params.append('metadata[originalTotalBrl]', input.originalTotalBrl.toFixed(2));
  params.append('metadata[fxRateUsed]', input.fxRateUsed.toFixed(6));
  params.append('payment_intent_data[metadata][orderCode]', input.orderCode);

  const currencyLower = input.currency.toLowerCase();

  input.items.forEach((item, index) => {
    params.append(`line_items[${index}][quantity]`, String(item.quantity));
    params.append(`line_items[${index}][price_data][currency]`, currencyLower);
    params.append(`line_items[${index}][price_data][unit_amount]`, String(item.unitAmountCents));
    params.append(`line_items[${index}][price_data][product_data][name]`, item.name.slice(0, 120));
    if (item.description) {
      params.append(
        `line_items[${index}][price_data][product_data][description]`,
        item.description.slice(0, 200)
      );
    }
  });

  if (input.shippingFeeCents && input.shippingFeeCents > 0) {
    const idx = input.items.length;
    params.append(`line_items[${idx}][quantity]`, '1');
    params.append(`line_items[${idx}][price_data][currency]`, currencyLower);
    params.append(`line_items[${idx}][price_data][unit_amount]`, String(input.shippingFeeCents));
    params.append(`line_items[${idx}][price_data][product_data][name]`, 'International Shipping');
  }

  status.allowedCountries.forEach((country, idx) => {
    params.append(`shipping_address_collection[allowed_countries][${idx}]`, country);
  });

  const idempotencyKey = `vertice-stripe-${input.orderCode}-${input.currency}`;

  const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'Idempotency-Key': idempotencyKey,
    },
    body: params.toString(),
  });

  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    const errObj = data.error as { message?: string } | undefined;
    throw new Error(errObj?.message || `Erro da API Stripe (HTTP ${res.status}).`);
  }

  return {
    id: String(data.id ?? ''),
    url: data.url ? String(data.url) : null,
    status: String(data.status ?? 'open'),
    paymentStatus: (data.payment_status as StripeSessionResult['paymentStatus']) ?? 'unpaid',
    currency: String(data.currency ?? currencyLower).toUpperCase(),
    amountTotalCents: Number(data.amount_total ?? 0),
    paymentIntentId: data.payment_intent ? String(data.payment_intent) : undefined,
  };
}

export async function retrieveStripeCheckoutSession(sessionId: string): Promise<StripeSessionResult> {
  const secretKey = getStripeKeyOrThrow();
  if (!/^cs_(test|live)_[a-zA-Z0-9_]+$/.test(sessionId)) {
    throw new Error('ID de sessão Stripe inválido.');
  }

  const res = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${secretKey}`,
    },
  });

  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    const errObj = data.error as { message?: string } | undefined;
    throw new Error(errObj?.message || `Erro ao consultar sessão Stripe (HTTP ${res.status}).`);
  }

  return {
    id: String(data.id ?? sessionId),
    url: data.url ? String(data.url) : null,
    status: String(data.status ?? 'open'),
    paymentStatus: (data.payment_status as StripeSessionResult['paymentStatus']) ?? 'unpaid',
    currency: String(data.currency ?? 'brl').toUpperCase(),
    amountTotalCents: Number(data.amount_total ?? 0),
    paymentIntentId: data.payment_intent ? String(data.payment_intent) : undefined,
  };
}

/**
 * Verifies official Stripe-Signature header (`t=<ts>,v1=<hex_sig>`) using HMAC-SHA256
 * against the exact raw request body bytes. Prevents replay attacks (5 min tolerance).
 */
export function verifyStripeWebhookSignature(
  rawBody: Buffer | string,
  signatureHeader: string | undefined,
  toleranceSec = 300
): boolean {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!webhookSecret || !signatureHeader) return false;

  const elements = signatureHeader.split(',');
  let timestamp = '';
  const signatures: string[] = [];

  for (const el of elements) {
    const [k, v] = el.split('=', 2);
    if (k === 't' && v) timestamp = v.trim();
    if (k === 'v1' && v) signatures.push(v.trim());
  }

  if (!timestamp || signatures.length === 0) return false;

  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum)) return false;

  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - tsNum) > toleranceSec) return false;

  const payloadString = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : rawBody;
  const signedPayload = `${timestamp}.${payloadString}`;
  const expectedSig = crypto
    .createHmac('sha256', webhookSecret)
    .update(signedPayload, 'utf8')
    .digest('hex');

  const expectedBuf = Buffer.from(expectedSig, 'hex');

  return signatures.some((sig) => {
    try {
      const sigBuf = Buffer.from(sig, 'hex');
      if (sigBuf.length !== expectedBuf.length) return false;
      return crypto.timingSafeEqual(sigBuf, expectedBuf);
    } catch {
      return false;
    }
  });
}
