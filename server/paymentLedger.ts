import fs from 'node:fs';
import path from 'node:path';

export interface LedgerTransaction {
  orderCode: string;
  provider: 'cora_pix' | 'cora_boleto' | 'card_gateway' | 'stripe_international';
  providerInvoiceId: string;
  amountCents: number;
  currency?: string;
  originalTotalBrl?: number;
  fxRateUsed?: number;
  verifiedStatus: 'pending' | 'paid' | 'refused' | 'cancelled' | 'refund_requested' | 'refunded';
  rawProviderStatus?: string;
  lastVerifiedAt: string;
  createdAt: string;
  pixEmv?: string;
  bankSlipDigitable?: string;
  bankSlipUrl?: string;
  checkoutUrl?: string;
}

export interface LedgerWebhookEvent {
  eventKey: string;
  provider: 'cora' | 'card_gateway' | 'stripe';
  eventType: string;
  resourceId: string;
  processedAt: string;
  outcome: string;
}

export interface LedgerLogEntry {
  id: string;
  level: 'info' | 'warning' | 'error';
  source: string;
  message: string;
  createdAt: string;
}

interface LedgerState {
  transactions: Record<string, LedgerTransaction>;
  processedEvents: Record<string, LedgerWebhookEvent>;
  logs: LedgerLogEntry[];
}

const RUNTIME_DIR = path.resolve(process.cwd(), '.runtime');
const LEDGER_FILE = path.join(RUNTIME_DIR, 'payment-ledger.json');

let state: LedgerState = {
  transactions: {},
  processedEvents: {},
  logs: [],
};

function loadState(): void {
  try {
    if (fs.existsSync(LEDGER_FILE)) {
      const content = fs.readFileSync(LEDGER_FILE, 'utf8');
      const parsed = JSON.parse(content) as Partial<LedgerState>;
      state = {
        transactions: parsed.transactions ?? {},
        processedEvents: parsed.processedEvents ?? {},
        logs: Array.isArray(parsed.logs) ? parsed.logs.slice(-200) : [],
      };
    }
  } catch {
    // Keep clean in-memory state if file is unreadable
  }
}

function saveState(): void {
  try {
    if (!fs.existsSync(RUNTIME_DIR)) {
      fs.mkdirSync(RUNTIME_DIR, { recursive: true });
    }
    const tmp = `${LEDGER_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmp, LEDGER_FILE);
  } catch {
    // Non-fatal in read-only runtimes
  }
}

loadState();

export function upsertTransaction(tx: LedgerTransaction): void {
  state.transactions[tx.orderCode] = tx;
  saveState();
}

export function getTransactionByOrderCode(orderCode: string): LedgerTransaction | null {
  return state.transactions[orderCode] ?? null;
}

export function findTransactionByInvoiceId(invoiceId: string): LedgerTransaction | null {
  for (const tx of Object.values(state.transactions)) {
    if (tx.providerInvoiceId === invoiceId) return tx;
  }
  return null;
}

export function hasProcessedEvent(eventKey: string): boolean {
  return Boolean(state.processedEvents[eventKey]);
}

export function recordProcessedEvent(event: LedgerWebhookEvent): void {
  state.processedEvents[event.eventKey] = event;
  saveState();
}

export function appendServerLog(level: 'info' | 'warning' | 'error', source: string, message: string): void {
  state.logs.push({
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    level,
    source,
    message: message.slice(0, 600),
    createdAt: new Date().toISOString(),
  });
  if (state.logs.length > 200) {
    state.logs = state.logs.slice(-200);
  }
  saveState();
}

export function getLedgerSnapshot() {
  return {
    transactions: Object.values(state.transactions)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((tx) => ({
        orderCode: tx.orderCode,
        provider: tx.provider,
        providerInvoiceId: tx.providerInvoiceId,
        amountCents: tx.amountCents,
        currency: tx.currency ?? 'BRL',
        originalTotalBrl: tx.originalTotalBrl,
        fxRateUsed: tx.fxRateUsed,
        verifiedStatus: tx.verifiedStatus,
        rawProviderStatus: tx.rawProviderStatus,
        lastVerifiedAt: tx.lastVerifiedAt,
        createdAt: tx.createdAt,
      })),
    recentEvents: Object.values(state.processedEvents)
      .sort((a, b) => b.processedAt.localeCompare(a.processedAt))
      .slice(0, 100),
    logs: [...state.logs].reverse().slice(0, 100),
  };
}
