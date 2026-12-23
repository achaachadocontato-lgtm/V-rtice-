import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { z } from 'zod';
import {
  cancelCoraInvoice,
  createCoraInvoice,
  getCoraInvoice,
  getCoraStatus,
  verifyWebhookSecretHeader,
} from './server/cora.ts';
import { getCardGatewayStatus } from './server/cardGateway.ts';
import {
  SUPPORTED_CURRENCIES,
  SupportedCurrency,
  createStripeCheckoutSession,
  getInternationalGatewayStatus,
  retrieveStripeCheckoutSession,
  verifyStripeWebhookSignature,
} from './server/internationalGateway.ts';
import { getLiveFxRates } from './server/fxRates.ts';
import {
  appendServerLog,
  findTransactionByInvoiceId,
  getLedgerSnapshot,
  getTransactionByOrderCode,
  hasProcessedEvent,
  recordProcessedEvent,
  upsertTransaction,
} from './server/paymentLedger.ts';
import { requireAdmin, requireAuth } from './server/authMiddleware.ts';

declare global {
  namespace Express {
    interface Request {
      rawBody?: Buffer;
    }
  }
}

const app = express();
app.set('trust proxy', 1);
app.use(
  express.json({
    limit: '512kb',
    verify: (req, _res, buf) => {
      if ((req as express.Request).originalUrl?.startsWith('/api/webhooks/stripe')) {
        (req as express.Request).rawBody = Buffer.from(buf);
      }
    },
  })
);

// Security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const createCoraChargeSchema = z.object({
  orderCode: z.string().regex(/^[A-Z0-9\-]{6,40}$/),
  customerName: z.string().min(2).max(120),
  customerEmail: z.string().email().max(180),
  customerDocument: z.string().min(11).max(18),
  address: z.object({
    street: z.string().min(2).max(180),
    number: z.string().min(1).max(20),
    district: z.string().min(1).max(100),
    city: z.string().min(2).max(100),
    state: z.string().length(2),
    complement: z.string().max(120).optional(),
    zipCode: z.string().min(8).max(10),
  }),
  items: z
    .array(
      z.object({
        name: z.string().min(1).max(120),
        description: z.string().min(1).max(200),
        amountCents: z.number().int().positive().max(50000000),
      })
    )
    .min(1)
    .max(50),
  paymentForms: z.array(z.enum(['PIX', 'BANK_SLIP'])).min(1).max(2),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

// 1. Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

// 2. Public payment capabilities (never exposes secrets!)
app.get('/api/payments/config', (_req, res) => {
  const cora = getCoraStatus();
  const card = getCardGatewayStatus();
  const international = getInternationalGatewayStatus();
  res.json({
    cora: {
      configured: cora.configured,
      environment: cora.environment,
      supportedPaymentForms: cora.supportedPaymentForms,
      supportsCreditCardDirectly: cora.supportsCreditCardDirectly,
      docsUrl: cora.docsUrl,
    },
    cardGateway: {
      configured: card.configured,
      provider: card.provider,
      settlementNote: card.settlementNote,
    },
    international: {
      configured: international.configured,
      provider: international.provider,
      environment: international.environment,
      settlementCurrency: international.settlementCurrency,
      supportedCurrencies: international.supportedCurrencies,
      allowedCountries: international.allowedCountries,
      settlementNote: international.settlementNote,
    },
  });
});

// 2b. Live FX exchange rates (BRL -> USD/EUR/GBP/CAD/AUD via Frankfurter ECB)
app.get('/api/fx/rates', async (_req, res) => {
  const fx = await getLiveFxRates();
  res.json(fx);
});

// 3. Detailed admin integration status checklist (PROTECTED: admin only, no secret values exposed)
app.get('/api/payments/admin-status', requireAdmin, (_req, res) => {
  res.json({
    cora: getCoraStatus(),
    cardGateway: getCardGatewayStatus(),
    international: getInternationalGatewayStatus(),
    requiredAdminEnv: {
      storeAdminEmailConfigured: Boolean(process.env.STORE_ADMIN_EMAIL?.trim()),
    },
  });
});

// 3b. Cryptographic admin session check (used by /admin before displaying workspace)
app.get('/api/admin/session', requireAdmin, (req, res) => {
  res.json({
    ok: true,
    role: 'admin',
    uid: req.authUser?.uid,
    email: req.authUser?.email,
  });
});

// 4. Server-side ViaCEP lookup (strict 8-digit regex, hardcoded host to prevent SSRF)
app.get('/api/cep/:cep', async (req, res) => {
  const cleanCep = String(req.params.cep || '').replace(/\D/g, '');
  if (!/^\d{8}$/.test(cleanCep)) {
    res.status(400).json({ error: 'CEP inválido. Informe 8 dígitos.' });
    return;
  }

  try {
    const response = await fetch(`https://viacep.com.br/ws/${cleanCep}/json/`, {
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      res.status(502).json({ error: 'Serviço ViaCEP indisponível no momento.' });
      return;
    }
    const data = (await response.json()) as Record<string, unknown>;
    if (data.erro) {
      res.status(404).json({ error: 'CEP não encontrado.' });
      return;
    }
    res.json({
      cep: cleanCep,
      street: String(data.logradouro ?? ''),
      neighborhood: String(data.bairro ?? ''),
      city: String(data.localidade ?? ''),
      state: String(data.uf ?? ''),
    });
  } catch (err) {
    appendServerLog('error', 'viacep', err instanceof Error ? err.message : 'Erro ao consultar CEP');
    res.status(502).json({ error: 'Falha ao consultar CEP.' });
  }
});

// 5. Create real Cora API v2 invoice (PIX / BANK_SLIP) — requires authenticated buyer
app.post('/api/payments/cora/create-charge', requireAuth, async (req, res) => {
  const coraStatus = getCoraStatus();
  if (!coraStatus.configured) {
    appendServerLog(
      'warning',
      'cora_create_charge',
      `Tentativa de cobrança Cora sem credenciais configuradas (${coraStatus.missingVars.join(', ')})`
    );
    res.status(503).json({
      error: 'cora_not_configured',
      message:
        'A integração direta com a Cora ainda não possui as credenciais mTLS configuradas neste servidor. Nenhum pagamento foi simulado ou aprovado.',
      missingVars: coraStatus.missingVars,
      environment: coraStatus.environment,
    });
    return;
  }

  const parsed = createCoraChargeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'invalid_payload',
      message: 'Dados de cobrança inválidos.',
      issues: parsed.error.issues,
    });
    return;
  }

  const existing = getTransactionByOrderCode(parsed.data.orderCode);
  if (existing) {
    res.json({ transaction: existing, idempotentReuse: true });
    return;
  }

  try {
    const invoice = await createCoraInvoice(parsed.data);
    const totalCents = parsed.data.items.reduce((acc, i) => acc + i.amountCents, 0);
    const tx = {
      orderCode: parsed.data.orderCode,
      provider: parsed.data.paymentForms.includes('PIX')
        ? ('cora_pix' as const)
        : ('cora_boleto' as const),
      providerInvoiceId: invoice.id,
      amountCents: invoice.totalAmountCents ?? totalCents,
      verifiedStatus:
        invoice.status === 'paid'
          ? ('paid' as const)
          : invoice.status === 'cancelled'
            ? ('cancelled' as const)
            : invoice.status === 'refused'
              ? ('refused' as const)
              : ('pending' as const),
      rawProviderStatus: invoice.rawStatus,
      lastVerifiedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      pixEmv: invoice.paymentOptions?.pix?.emv,
      bankSlipDigitable: invoice.paymentOptions?.bankSlip?.digitable,
      bankSlipUrl: invoice.paymentOptions?.bankSlip?.url,
    };
    upsertTransaction(tx);
    appendServerLog(
      'info',
      'cora_create_charge',
      `Cobrança Cora criada (${coraStatus.environment}) para pedido ${parsed.data.orderCode} -> invoice ${invoice.id}`
    );
    res.status(201).json({ transaction: tx });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro desconhecido ao criar cobrança Cora';
    appendServerLog('error', 'cora_create_charge', message);
    res.status(502).json({ error: 'cora_api_error', message });
  }
});

// 6. Card Gateway endpoint (never accepts raw card PAN/CVV, never fakes approval)
app.post('/api/payments/card/create-charge', requireAuth, (req, res) => {
  // Explicitly reject any attempt to send raw card data to this server
  const body = (req.body ?? {}) as Record<string, unknown>;
  if ('cardNumber' in body || 'cvv' in body || 'pan' in body || 'securityCode' in body) {
    res.status(400).json({
      error: 'raw_card_rejected',
      message: 'Por segurança, dados completos de cartão nunca são trafegados ou armazenados neste servidor.',
    });
    return;
  }

  const cardStatus = getCardGatewayStatus();
  if (!cardStatus.configured) {
    res.status(503).json({
      error: 'card_gateway_not_configured',
      message:
        'O gateway de cartão de crédito com liquidação na conta Cora ainda não foi configurado/aprovado neste servidor.',
      missingVars: cardStatus.missingVars,
      settlementNote: cardStatus.settlementNote,
    });
    return;
  }

  res.status(501).json({
    error: 'card_provider_adapter_pending',
    message: `Provedor "${cardStatus.provider}" detectado. Configure o endpoint tokenizado específico do contrato aprovado antes de ativar cobranças reais.`,
  });
});

// 7. Server-side payment verification (PROTECTED: admin only; never trusts client return URL!)
app.get('/api/payments/verify/:orderCode', requireAdmin, async (req, res) => {
  const orderCode = String(req.params.orderCode || '').toUpperCase();
  if (!/^[A-Z0-9\-]{6,40}$/.test(orderCode)) {
    res.status(400).json({ error: 'Código de pedido inválido.' });
    return;
  }

  const tx = getTransactionByOrderCode(orderCode);
  if (!tx) {
    res.json({
      found: false,
      verifiedStatus: 'pending',
      message: 'Nenhuma cobrança confirmada registrada para este pedido até o momento.',
    });
    return;
  }

  if (
    (tx.provider === 'cora_pix' || tx.provider === 'cora_boleto') &&
    tx.providerInvoiceId &&
    getCoraStatus().configured
  ) {
    try {
      const liveInvoice = await getCoraInvoice(tx.providerInvoiceId);
      const updated = {
        ...tx,
        verifiedStatus:
          liveInvoice.status === 'paid'
            ? ('paid' as const)
            : liveInvoice.status === 'cancelled'
              ? ('cancelled' as const)
              : liveInvoice.status === 'refused'
                ? ('refused' as const)
                : ('pending' as const),
        rawProviderStatus: liveInvoice.rawStatus,
        lastVerifiedAt: new Date().toISOString(),
      };
      upsertTransaction(updated);
      res.json({ found: true, transaction: updated, checkedLive: true });
      return;
    } catch (err) {
      appendServerLog(
        'error',
        'cora_verify',
        `Erro ao consultar invoice ${tx.providerInvoiceId}: ${err instanceof Error ? err.message : 'erro'}`
      );
    }
  }

  res.json({ found: true, transaction: tx, checkedLive: false });
});

// 8. Cancel unpaid Cora invoice (PROTECTED: admin only)
app.post('/api/payments/cora/cancel/:invoiceId', requireAdmin, async (req, res) => {
  const invoiceId = String(req.params.invoiceId || '').trim();
  if (!invoiceId || !/^[a-zA-Z0-9_\-]+$/.test(invoiceId)) {
    res.status(400).json({ error: 'ID de cobrança inválido.' });
    return;
  }

  if (!getCoraStatus().configured) {
    res.status(503).json({
      error: 'cora_not_configured',
      message: 'Integração Cora não configurada.',
    });
    return;
  }

  try {
    const result = await cancelCoraInvoice(invoiceId);
    const tx = findTransactionByInvoiceId(invoiceId);
    if (tx) {
      upsertTransaction({
        ...tx,
        verifiedStatus: 'cancelled',
        rawProviderStatus: 'CANCELLED',
        lastVerifiedAt: new Date().toISOString(),
      });
    }
    appendServerLog('info', 'cora_cancel', `Invoice ${invoiceId} cancelada na Cora.`);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao cancelar cobrança Cora';
    appendServerLog('error', 'cora_cancel', message);
    res.status(502).json({ error: 'cora_cancel_failed', message });
  }
});

// 9. Official Cora Webhook Handler (reads headers webhook-event-type and webhook-resource-id, re-verifies via GET /v2/invoices/:id)
app.post('/api/webhooks/cora', async (req, res) => {
  const secretHeader = req.header('x-webhook-secret') ?? req.header('webhook-secret');
  if (!verifyWebhookSecretHeader(secretHeader)) {
    appendServerLog('warning', 'webhook_cora', 'Assinatura/segredo do webhook Cora inválido.');
    res.status(401).json({ error: 'Webhook não autorizado.' });
    return;
  }

  const eventType = String(
    req.header('webhook-event-type') ?? (req.body as Record<string, unknown>)?.event_type ?? ''
  ).trim();
  const resourceId = String(
    req.header('webhook-resource-id') ?? (req.body as Record<string, unknown>)?.resource_id ?? ''
  ).trim();

  if (!eventType || !resourceId || !/^[a-zA-Z0-9_\-]+$/.test(resourceId)) {
    res.status(400).json({ error: 'Cabeçalhos webhook-event-type / webhook-resource-id ausentes ou inválidos.' });
    return;
  }

  const eventKey = `cora:${eventType}:${resourceId}`;
  if (hasProcessedEvent(eventKey)) {
    res.status(200).json({ ok: true, duplicate: true });
    return;
  }

  if (!getCoraStatus().configured) {
    appendServerLog(
      'warning',
      'webhook_cora',
      `Evento ${eventKey} recebido, mas credenciais mTLS não configuradas para validação server-to-server.`
    );
    res.status(503).json({ error: 'cora_not_configured' });
    return;
  }

  try {
    // CRITICAL: Always verify state directly from Cora's API via mTLS — never trust webhook payload blindly!
    const liveInvoice = await getCoraInvoice(resourceId);
    const tx = findTransactionByInvoiceId(resourceId);
    if (tx) {
      upsertTransaction({
        ...tx,
        verifiedStatus:
          liveInvoice.status === 'paid'
            ? 'paid'
            : liveInvoice.status === 'cancelled'
              ? 'cancelled'
              : liveInvoice.status === 'refused'
                ? 'refused'
                : 'pending',
        rawProviderStatus: liveInvoice.rawStatus,
        lastVerifiedAt: new Date().toISOString(),
      });
    }

    recordProcessedEvent({
      eventKey,
      provider: 'cora',
      eventType,
      resourceId,
      processedAt: new Date().toISOString(),
      outcome: `verified:${liveInvoice.rawStatus ?? liveInvoice.status}`,
    });
    appendServerLog(
      'info',
      'webhook_cora',
      `Evento ${eventType} verificado na Cora para ${resourceId} -> status real: ${liveInvoice.rawStatus}`
    );
    res.status(200).json({ ok: true, verifiedStatus: liveInvoice.status });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao verificar webhook Cora';
    appendServerLog('error', 'webhook_cora', message);
    res.status(502).json({ error: 'verification_failed', message });
  }
});

// 10. Card Gateway Webhook stub (requires configured secret)
app.post('/api/webhooks/card', (req, res) => {
  const cardStatus = getCardGatewayStatus();
  if (!cardStatus.configured) {
    res.status(503).json({ error: 'card_gateway_not_configured' });
    return;
  }
  const eventId = String((req.body as Record<string, unknown>)?.id ?? '').trim();
  appendServerLog('info', 'webhook_card', `Webhook recebido (evento ${eventId || 'sem-id'}) — validação específica pendente do provedor ${cardStatus.provider}.`);
  res.status(200).json({ ok: true });
});

// 10b. International multi-currency checkout (Stripe Brasil -> settles in BRL!)
const createInternationalCheckoutSchema = z.object({
  orderCode: z.string().regex(/^[A-Z0-9\-]{6,40}$/),
  currency: z.enum(['BRL', 'USD', 'EUR', 'GBP', 'CAD', 'AUD']),
  customerEmail: z.string().email().max(180),
  customerName: z.string().min(2).max(120).optional(),
  items: z
    .array(
      z.object({
        name: z.string().min(1).max(120),
        description: z.string().max(200).optional(),
        unitPriceBrl: z.number().positive().max(500000),
        quantity: z.number().int().min(1).max(50),
      })
    )
    .min(1)
    .max(50),
  shippingFeeBrl: z.number().min(0).max(10000).optional(),
  discountBrl: z.number().min(0).max(500000).optional(),
});

app.post('/api/payments/international/create-checkout', requireAuth, async (req, res) => {
  const intlStatus = getInternationalGatewayStatus();
  if (!intlStatus.configured) {
    appendServerLog(
      'warning',
      'stripe_checkout',
      `Tentativa de checkout internacional sem credenciais configuradas (${intlStatus.missingVars.join(', ')})`
    );
    res.status(503).json({
      error: 'international_gateway_not_configured',
      message:
        'O gateway internacional (Stripe Brasil) ainda não possui STRIPE_SECRET_KEY e STRIPE_WEBHOOK_SECRET configurados neste servidor. Nenhum pagamento foi simulado ou aprovado.',
      missingVars: intlStatus.missingVars,
      settlementNote: intlStatus.settlementNote,
    });
    return;
  }

  const parsed = createInternationalCheckoutSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'invalid_payload',
      message: 'Dados do checkout internacional inválidos.',
      issues: parsed.error.issues,
    });
    return;
  }

  const existing = getTransactionByOrderCode(parsed.data.orderCode);
  if (existing && existing.checkoutUrl) {
    res.json({
      sessionId: existing.providerInvoiceId,
      checkoutUrl: existing.checkoutUrl,
      currency: existing.currency ?? parsed.data.currency,
      amountTotalCents: existing.amountCents,
      fxRateUsed: existing.fxRateUsed ?? 1,
      idempotentReuse: true,
    });
    return;
  }

  const targetCurrency: SupportedCurrency = SUPPORTED_CURRENCIES.includes(parsed.data.currency)
    ? parsed.data.currency
    : 'USD';

  // Fetch live exchange rate on the server — NEVER trust client FX rates!
  let fxRate = 1;
  if (targetCurrency !== 'BRL') {
    const fx = await getLiveFxRates();
    const liveRate = fx.rates[targetCurrency];
    if (!fx.available || !liveRate || liveRate <= 0) {
      res.status(503).json({
        error: 'fx_rate_unavailable',
        message: `Não foi possível obter a cotação atual de BRL para ${targetCurrency}. Tente novamente em instantes ou pague em BRL.`,
      });
      return;
    }
    fxRate = liveRate;
  }

  const subtotalBrl = parsed.data.items.reduce(
    (sum, item) => sum + item.unitPriceBrl * item.quantity,
    0
  );
  const discountBrl = Math.min(subtotalBrl, parsed.data.discountBrl ?? 0);
  const discountRatio = subtotalBrl > 0 ? (subtotalBrl - discountBrl) / subtotalBrl : 1;
  const shippingFeeBrl = parsed.data.shippingFeeBrl ?? 0;
  const originalTotalBrl = Math.max(0.01, subtotalBrl - discountBrl + shippingFeeBrl);

  const lineItems = parsed.data.items.map((item) => {
    const discountedUnitBrl = item.unitPriceBrl * discountRatio;
    const unitAmountCents = Math.max(50, Math.round(discountedUnitBrl * fxRate * 100));
    return {
      name: item.name,
      description: item.description,
      unitAmountCents,
      quantity: item.quantity,
    };
  });

  const shippingFeeCents =
    shippingFeeBrl > 0 ? Math.max(50, Math.round(shippingFeeBrl * fxRate * 100)) : 0;

  // Derive safe redirect URL from configured APP_URL or current host
  const rawBaseUrl = (
    process.env.APP_URL ||
    `${req.protocol}://${req.get('host') || 'localhost:3000'}`
  ).replace(/\/+$/, '');
  const successUrl = `${rawBaseUrl}/conta?payment=return&order=${encodeURIComponent(parsed.data.orderCode)}`;
  const cancelUrl = `${rawBaseUrl}/checkout?payment=cancelled&order=${encodeURIComponent(parsed.data.orderCode)}`;

  try {
    const session = await createStripeCheckoutSession({
      orderCode: parsed.data.orderCode,
      currency: targetCurrency,
      customerEmail: parsed.data.customerEmail,
      customerName: parsed.data.customerName,
      items: lineItems,
      shippingFeeCents,
      successUrl,
      cancelUrl,
      fxRateUsed: fxRate,
      originalTotalBrl,
    });

    const totalCentsComputed =
      lineItems.reduce((sum, it) => sum + it.unitAmountCents * it.quantity, 0) + shippingFeeCents;

    upsertTransaction({
      orderCode: parsed.data.orderCode,
      provider: 'stripe_international',
      providerInvoiceId: session.id,
      amountCents: session.amountTotalCents || totalCentsComputed,
      currency: targetCurrency,
      originalTotalBrl,
      fxRateUsed: fxRate,
      verifiedStatus: session.paymentStatus === 'paid' ? 'paid' : 'pending',
      rawProviderStatus: `${session.status}:${session.paymentStatus}`,
      lastVerifiedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      checkoutUrl: session.url ?? undefined,
    });

    appendServerLog(
      'info',
      'stripe_checkout',
      `Sessão Stripe (${intlStatus.environment}) criada para ${parsed.data.orderCode} em ${targetCurrency} (taxa ${fxRate.toFixed(4)}) -> ${session.id}`
    );

    res.status(201).json({
      sessionId: session.id,
      checkoutUrl: session.url,
      currency: targetCurrency,
      amountTotalCents: session.amountTotalCents || totalCentsComputed,
      fxRateUsed: fxRate,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao criar sessão Stripe.';
    appendServerLog('error', 'stripe_checkout', message);
    res.status(502).json({ error: 'stripe_api_error', message });
  }
});

// 10c. Official Stripe Webhook Handler (HMAC-SHA256 verified against raw bytes + API re-fetch)
app.post('/api/webhooks/stripe', async (req, res) => {
  const sigHeader = req.header('stripe-signature');
  const rawBody = req.rawBody;

  if (!rawBody || !verifyStripeWebhookSignature(rawBody, sigHeader)) {
    appendServerLog('warning', 'webhook_stripe', 'Assinatura Stripe-Signature inválida ou ausente.');
    res.status(400).json({ error: 'Assinatura de webhook Stripe inválida.' });
    return;
  }

  let event: {
    id?: string;
    type?: string;
    data?: { object?: { id?: string; metadata?: { orderCode?: string } } };
  };
  try {
    event = JSON.parse(rawBody.toString('utf8'));
  } catch {
    res.status(400).json({ error: 'JSON inválido.' });
    return;
  }

  const eventId = String(event.id ?? '').trim();
  const eventType = String(event.type ?? '').trim();
  const resourceId = String(event.data?.object?.id ?? '').trim();

  if (!eventId || !eventType || !resourceId) {
    res.status(400).json({ error: 'Evento Stripe incompleto.' });
    return;
  }

  const eventKey = `stripe:${eventId}`;
  if (hasProcessedEvent(eventKey)) {
    res.status(200).json({ ok: true, duplicate: true });
    return;
  }

  try {
    let outcome = `ignored:${eventType}`;

    if (
      eventType === 'checkout.session.completed' ||
      eventType === 'checkout.session.async_payment_succeeded' ||
      eventType === 'checkout.session.expired'
    ) {
      // CRITICAL: Re-fetch real state directly from Stripe API rather than trusting payload blindly!
      const liveSession = await retrieveStripeCheckoutSession(resourceId);
      const tx = findTransactionByInvoiceId(resourceId);
      const nextStatus =
        liveSession.paymentStatus === 'paid'
          ? ('paid' as const)
          : liveSession.status === 'expired'
            ? ('cancelled' as const)
            : ('pending' as const);

      if (tx) {
        upsertTransaction({
          ...tx,
          verifiedStatus: nextStatus,
          rawProviderStatus: `${liveSession.status}:${liveSession.paymentStatus}`,
          lastVerifiedAt: new Date().toISOString(),
        });
      }
      outcome = `verified:${liveSession.status}:${liveSession.paymentStatus}`;
    } else if (eventType === 'charge.refunded') {
      outcome = 'noted:charge.refunded';
    }

    recordProcessedEvent({
      eventKey,
      provider: 'stripe',
      eventType,
      resourceId,
      processedAt: new Date().toISOString(),
      outcome,
    });

    appendServerLog(
      'info',
      'webhook_stripe',
      `Evento Stripe ${eventType} (${resourceId}) processado -> ${outcome}`
    );
    res.status(200).json({ ok: true, outcome });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao processar webhook Stripe.';
    appendServerLog('error', 'webhook_stripe', message);
    res.status(502).json({ error: 'webhook_verification_failed', message });
  }
});

// 10d. Admin verification endpoint for Stripe Checkout sessions (PROTECTED: admin only)
app.get('/api/payments/verify-international/:sessionId', requireAdmin, async (req, res) => {
  const sessionId = String(req.params.sessionId || '').trim();
  if (!/^cs_(test|live)_[a-zA-Z0-9_]+$/.test(sessionId)) {
    res.status(400).json({ error: 'ID de sessão Stripe inválido.' });
    return;
  }

  if (!getInternationalGatewayStatus().configured) {
    res.status(503).json({
      error: 'international_gateway_not_configured',
      message: 'Integração Stripe não configurada neste servidor.',
    });
    return;
  }

  try {
    const liveSession = await retrieveStripeCheckoutSession(sessionId);
    const tx = findTransactionByInvoiceId(sessionId);
    const verifiedStatus =
      liveSession.paymentStatus === 'paid'
        ? ('paid' as const)
        : liveSession.status === 'expired'
          ? ('cancelled' as const)
          : ('pending' as const);

    if (tx) {
      upsertTransaction({
        ...tx,
        verifiedStatus,
        rawProviderStatus: `${liveSession.status}:${liveSession.paymentStatus}`,
        lastVerifiedAt: new Date().toISOString(),
      });
    }

    res.json({
      found: true,
      checkedLive: true,
      session: liveSession,
      verifiedStatus,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao verificar sessão Stripe.';
    res.status(502).json({ error: 'stripe_verify_failed', message });
  }
});

// 11. Transaction & webhook ledger for admin reconciliation (PROTECTED: admin only)
app.get('/api/payments/ledger', requireAdmin, (_req, res) => {
  res.json(getLedgerSnapshot());
});

// Vite dev middleware OR static production serving
async function start() {
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT || 3000);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (req, res) => {
        if (req.path.startsWith('/api/')) {
          res.status(404).json({ error: 'Rota API não encontrada.' });
          return;
        }
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`[VÉRTICE] Servidor rodando na porta ${port} (${isProd ? 'production' : 'development'})`);
  });
}

start().catch((err) => {
  console.error('Falha ao iniciar servidor:', err);
  process.exit(1);
});
