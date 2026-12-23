import https from 'node:https';
import crypto from 'node:crypto';

export type CoraEnvironment = 'stage' | 'production';

export interface CoraConfigStatus {
  configured: boolean;
  environment: CoraEnvironment;
  baseUrl: string;
  hasClientId: boolean;
  hasCertPem: boolean;
  hasPrivateKeyPem: boolean;
  hasWebhookSecret: boolean;
  missingVars: string[];
  webhookEndpointPath: string;
  supportedPaymentForms: string[];
  supportsCreditCardDirectly: boolean;
  docsUrl: string;
}

export interface CoraInvoiceInput {
  orderCode: string;
  customerName: string;
  customerEmail: string;
  customerDocument: string; // CPF/CNPJ digits only
  address: {
    street: string;
    number: string;
    district: string;
    city: string;
    state: string;
    complement?: string;
    zipCode: string; // digits only
  };
  items: Array<{
    name: string;
    description: string;
    amountCents: number;
  }>;
  dueDate: string; // YYYY-MM-DD
  paymentForms: Array<'PIX' | 'BANK_SLIP'>;
}

export interface CoraInvoiceResponse {
  id: string;
  status: string;
  code?: string;
  totalAmountCents?: number;
  paymentOptions?: {
    pix?: { emv?: string; qrcode?: string };
    bankSlip?: { digitable?: string; barcode?: string; url?: string };
  };
  rawStatus?: string;
}

let cachedToken: { token: string; expiresAt: number; env: CoraEnvironment } | null = null;

function decodePem(value: string | undefined): string {
  if (!value) return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.includes('BEGIN ')) {
    return trimmed.replace(/\\n/g, '\n');
  }
  try {
    const decoded = Buffer.from(trimmed, 'base64').toString('utf8');
    if (decoded.includes('BEGIN ')) {
      return decoded.replace(/\\n/g, '\n');
    }
  } catch {
    // Fallback to raw escaped string
  }
  return trimmed.replace(/\\n/g, '\n');
}

export function getCoraEnvironment(): CoraEnvironment {
  return process.env.CORA_ENV === 'production' ? 'production' : 'stage';
}

export function getCoraBaseUrl(env: CoraEnvironment = getCoraEnvironment()): string {
  return env === 'production'
    ? 'https://matls-clients.api.cora.com.br'
    : 'https://matls-clients.api.stage.cora.com.br';
}

export function getCoraStatus(): CoraConfigStatus {
  const environment = getCoraEnvironment();
  const hasClientId = Boolean(process.env.CORA_CLIENT_ID?.trim());
  const hasCertPem = Boolean(decodePem(process.env.CORA_CERT_PEM));
  const hasPrivateKeyPem = Boolean(decodePem(process.env.CORA_PRIVATE_KEY_PEM));
  const hasWebhookSecret = Boolean(process.env.CORA_WEBHOOK_SECRET?.trim());

  const missingVars: string[] = [];
  if (!hasClientId) missingVars.push('CORA_CLIENT_ID');
  if (!hasCertPem) missingVars.push('CORA_CERT_PEM');
  if (!hasPrivateKeyPem) missingVars.push('CORA_PRIVATE_KEY_PEM');

  return {
    configured: hasClientId && hasCertPem && hasPrivateKeyPem,
    environment,
    baseUrl: getCoraBaseUrl(environment),
    hasClientId,
    hasCertPem,
    hasPrivateKeyPem,
    hasWebhookSecret,
    missingVars,
    webhookEndpointPath: '/api/webhooks/cora',
    supportedPaymentForms: ['PIX', 'BANK_SLIP'],
    supportsCreditCardDirectly: false,
    docsUrl: 'https://developers.cora.com.br/',
  };
}

function createMtlsAgent(): https.Agent {
  const cert = decodePem(process.env.CORA_CERT_PEM);
  const key = decodePem(process.env.CORA_PRIVATE_KEY_PEM);
  if (!cert || !key) {
    throw new Error('Certificado mTLS ou chave privada da Cora não configurados.');
  }
  return new https.Agent({
    cert,
    key,
    minVersion: 'TLSv1.2',
    rejectUnauthorized: true,
  });
}

function mtlsRequest(
  urlStr: string,
  method: 'GET' | 'POST' | 'DELETE',
  headers: Record<string, string>,
  body?: string
): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(urlStr);
    const agent = createMtlsAgent();
    const req = https.request(
      {
        hostname: parsed.hostname,
        port: parsed.port || 443,
        path: `${parsed.pathname}${parsed.search}`,
        method,
        agent,
        headers: body
          ? { ...headers, 'Content-Length': String(Buffer.byteLength(body, 'utf8')) }
          : headers,
        timeout: 15000,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
        res.on('end', () => {
          resolve({
            status: res.statusCode ?? 500,
            text: Buffer.concat(chunks).toString('utf8'),
          });
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Tempo limite excedido ao comunicar com a API da Cora.'));
    });
    req.on('error', (err) => reject(err));
    if (body) req.write(body);
    req.end();
  });
}

async function getAccessToken(): Promise<string> {
  const status = getCoraStatus();
  if (!status.configured) {
    throw new Error(`Integração Cora incompleta. Variáveis ausentes: ${status.missingVars.join(', ')}`);
  }

  const now = Date.now();
  if (cachedToken && cachedToken.env === status.environment && cachedToken.expiresAt > now) {
    return cachedToken.token;
  }

  const clientId = process.env.CORA_CLIENT_ID!.trim();
  const payload = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: clientId,
  }).toString();

  const res = await mtlsRequest(
    `${status.baseUrl}/token`,
    'POST',
    { 'Content-Type': 'application/x-www-form-urlencoded' },
    payload
  );

  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Falha na autenticação OAuth2/mTLS da Cora (HTTP ${res.status}).`);
  }

  const data = JSON.parse(res.text) as { access_token?: string; expires_in?: number };
  if (!data.access_token) {
    throw new Error('Resposta de token da Cora não retornou access_token.');
  }

  const expiresInMs = Math.max((data.expires_in ?? 300) - 60, 30) * 1000;
  cachedToken = {
    token: data.access_token,
    expiresAt: now + expiresInMs,
    env: status.environment,
  };

  return data.access_token;
}

export async function createCoraInvoice(input: CoraInvoiceInput): Promise<CoraInvoiceResponse> {
  const status = getCoraStatus();
  const accessToken = await getAccessToken();
  const idempotencyKey = crypto.randomUUID();
  const docDigits = input.customerDocument.replace(/\D/g, '');
  const docType = docDigits.length > 11 ? 'CNPJ' : 'CPF';

  const payload = JSON.stringify({
    code: input.orderCode,
    customer: {
      name: input.customerName.slice(0, 100),
      email: input.customerEmail,
      document: {
        identity: docDigits,
        type: docType,
      },
      address: {
        street: input.address.street,
        number: input.address.number,
        district: input.address.district,
        city: input.address.city,
        state: input.address.state.toUpperCase(),
        complement: input.address.complement ?? '',
        zip_code: input.address.zipCode.replace(/\D/g, ''),
      },
    },
    services: input.items.map((item) => ({
      name: item.name.slice(0, 100),
      description: item.description.slice(0, 200),
      amount: Math.round(item.amountCents),
    })),
    payment_terms: {
      due_date: input.dueDate,
    },
    payment_forms: input.paymentForms,
  });

  const res = await mtlsRequest(
    `${status.baseUrl}/v2/invoices`,
    'POST',
    {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
      'Idempotency-Key': idempotencyKey,
    },
    payload
  );

  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Erro ao emitir cobrança na Cora (HTTP ${res.status}): ${res.text.slice(0, 300)}`);
  }

  const parsed = JSON.parse(res.text) as Record<string, unknown>;
  return normalizeCoraInvoice(parsed);
}

export async function getCoraInvoice(invoiceId: string): Promise<CoraInvoiceResponse> {
  const status = getCoraStatus();
  const accessToken = await getAccessToken();
  const safeId = encodeURIComponent(invoiceId);

  const res = await mtlsRequest(`${status.baseUrl}/v2/invoices/${safeId}`, 'GET', {
    Authorization: `Bearer ${accessToken}`,
  });

  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Erro ao consultar cobrança na Cora (HTTP ${res.status}).`);
  }

  const parsed = JSON.parse(res.text) as Record<string, unknown>;
  return normalizeCoraInvoice(parsed);
}

export async function cancelCoraInvoice(invoiceId: string): Promise<{ cancelled: boolean; status: number }> {
  const status = getCoraStatus();
  const accessToken = await getAccessToken();
  const safeId = encodeURIComponent(invoiceId);

  const res = await mtlsRequest(`${status.baseUrl}/v2/invoices/${safeId}`, 'DELETE', {
    Authorization: `Bearer ${accessToken}`,
  });

  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Não foi possível cancelar a cobrança na Cora (HTTP ${res.status}).`);
  }

  return { cancelled: true, status: res.status };
}

function normalizeCoraInvoice(raw: Record<string, unknown>): CoraInvoiceResponse {
  const paymentOptions = (raw.payment_options ?? {}) as Record<string, unknown>;
  const pix = (paymentOptions.pix ?? undefined) as { emv?: string; qrcode?: string } | undefined;
  const bankSlip = (paymentOptions.bank_slip ?? undefined) as
    | { digitable?: string; barcode?: string; url?: string }
    | undefined;
  const rawStatus = typeof raw.status === 'string' ? raw.status.toUpperCase() : 'UNKNOWN';

  return {
    id: String(raw.id ?? ''),
    status: mapCoraStatusToInternal(rawStatus),
    rawStatus,
    code: typeof raw.code === 'string' ? raw.code : undefined,
    totalAmountCents: typeof raw.total_amount === 'number' ? raw.total_amount : undefined,
    paymentOptions: {
      pix: pix ? { emv: pix.emv, qrcode: pix.qrcode } : undefined,
      bankSlip: bankSlip
        ? { digitable: bankSlip.digitable, barcode: bankSlip.barcode, url: bankSlip.url }
        : undefined,
    },
  };
}

export function mapCoraStatusToInternal(
  coraStatus: string
): 'pending' | 'paid' | 'cancelled' | 'refused' {
  switch (coraStatus.toUpperCase()) {
    case 'PAID':
      return 'paid';
    case 'CANCELLED':
    case 'LATE':
      return coraStatus.toUpperCase() === 'CANCELLED' ? 'cancelled' : 'pending';
    case 'REFUSED':
      return 'refused';
    case 'OPEN':
    case 'DRAFT':
    case 'IN_PAYMENT':
    default:
      return 'pending';
  }
}

export function verifyWebhookSecretHeader(providedSecret: string | undefined): boolean {
  const expected = process.env.CORA_WEBHOOK_SECRET?.trim();
  if (!expected) return true; // Optional extra header; authenticity is ALWAYS double-checked via GET /v2/invoices/:id
  if (!providedSecret) return false;
  const a = Buffer.from(providedSecret.trim(), 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
