import React, { useEffect, useState } from 'react';
import { Trash2, ShieldCheck, AlertTriangle } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { formatBRL } from '../../lib/calculations';
import {
  deleteCouponAdmin,
  saveCouponAdmin,
  saveStoreSettings,
  updateSupportRequestAdmin,
} from '../../lib/storeService';
import {
  AuditLog,
  Coupon,
  StoreSettings,
  SupportRequest,
  UserProfile,
} from '../../types/store';

interface AdminSettingsTabProps {
  settings: StoreSettings;
  coupons: Coupon[];
  customers: UserProfile[];
  supportRequests: SupportRequest[];
  auditLogs: AuditLog[];
  adminUid: string;
  onRefresh: () => Promise<void>;
}

interface IntegrationStatus {
  cora: {
    configured: boolean;
    environment: 'stage' | 'production';
    baseUrl: string;
    missingVars: string[];
    webhookEndpointPath: string;
    supportedPaymentForms: string[];
    supportsCreditCardDirectly: boolean;
    docsUrl: string;
  };
  cardGateway: {
    configured: boolean;
    provider: string | null;
    missingVars: string[];
    webhookEndpointPath: string;
    settlementNote: string;
  };
  international?: {
    configured: boolean;
    provider: string;
    environment: 'test' | 'live' | 'unconfigured';
    settlementCurrency: string;
    supportedCurrencies: string[];
    allowedCountries: string[];
    missingVars: string[];
    webhookEndpointPath: string;
    docsUrl: string;
    settlementNote: string;
  };
}

interface LedgerSnapshot {
  transactions: Array<{
    orderCode: string;
    provider: string;
    providerInvoiceId: string;
    verifiedStatus: string;
    amountCents: number;
    currency?: string;
    originalTotalBrl?: number;
    fxRateUsed?: number;
    lastVerifiedAt: string;
  }>;
  recentEvents: Array<{
    eventKey: string;
    eventType: string;
    resourceId: string;
    outcome: string;
    processedAt: string;
  }>;
  logs: Array<{
    id: string;
    level: string;
    source: string;
    message: string;
    createdAt: string;
  }>;
}

export function AdminSettingsTab({
  settings,
  coupons,
  customers,
  supportRequests,
  auditLogs,
  adminUid,
  onRefresh,
}: AdminSettingsTabProps) {
  const { getIdToken } = useAuth();
  const [subTab, setSubTab] = useState<'payments' | 'store' | 'coupons' | 'support' | 'customers' | 'logs'>('payments');
  const [form, setForm] = useState<StoreSettings>(settings);
  const [settingsMsg, setSettingsMsg] = useState('');

  // Integrations status
  const [status, setStatus] = useState<IntegrationStatus | null>(null);
  const [ledger, setLedger] = useState<LedgerSnapshot | null>(null);

  // Coupon form
  const [couponCode, setCouponCode] = useState('');
  const [discountType, setDiscountType] = useState<'percent' | 'fixed'>('percent');
  const [discountValue, setDiscountValue] = useState(10);
  const [minOrderValue, setMinOrderValue] = useState(150);

  // Support replies
  const [replyMap, setReplyMap] = useState<Record<string, string>>({});

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  useEffect(() => {
    let cancelled = false;
    const loadProtected = async () => {
      const token = await getIdToken();
      if (!token || cancelled) return;
      const headers = { Authorization: `Bearer ${token}` };
      fetch('/api/payments/admin-status', { headers })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: IntegrationStatus | null) => {
          if (!cancelled) setStatus(d);
        })
        .catch(() => {
          if (!cancelled) setStatus(null);
        });

      fetch('/api/payments/ledger', { headers })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: LedgerSnapshot | null) => {
          if (!cancelled) setLedger(d);
        })
        .catch(() => {
          if (!cancelled) setLedger(null);
        });
    };
    void loadProtected();
    return () => {
      cancelled = true;
    };
  }, [subTab, getIdToken]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveStoreSettings(form, adminUid);
    setSettingsMsg('Configurações salvas com sucesso.');
    await onRefresh();
    setTimeout(() => setSettingsMsg(''), 3000);
  };

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponCode.trim()) return;
    await saveCouponAdmin(
      {
        code: couponCode.toUpperCase(),
        discountType,
        discountValue: Number(discountValue),
        minOrderValue: Number(minOrderValue),
        usedCount: 0,
        active: true,
      },
      adminUid
    );
    setCouponCode('');
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-[#E4E4E0]">
        <p className="text-xs tracking-[0.16em] uppercase text-[#9A7B3C] mb-1">Administração</p>
        <h1 className="font-serif text-3xl text-[#111111]">
          Pagamentos, configurações e registros
        </h1>
      </div>

      <div className="flex flex-wrap gap-2 pb-4 border-b border-[#E4E4E0]">
        {[
          { key: 'payments', label: 'Pagamentos (Cora & Exterior)' },
          { key: 'store', label: 'Loja e prazos' },
          { key: 'coupons', label: `Cupons (${coupons.length})` },
          { key: 'support', label: `Trocas/Suporte (${supportRequests.length})` },
          { key: 'customers', label: `Clientes (${customers.length})` },
          { key: 'logs', label: 'Auditoria e logs' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setSubTab(t.key as typeof subTab)}
            className={`px-3.5 py-2 text-xs border cursor-pointer ${
              subTab === t.key
                ? 'bg-[#111111] text-white border-[#111111]'
                : 'bg-white text-zinc-600 border-[#E4E4E0] hover:border-[#111111]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Payments & Cora Status */}
      {subTab === 'payments' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E4E4E0] p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-serif text-2xl text-[#111111]">
                  Cora API v2 — Integração Direta (mTLS + OAuth2)
                </h2>
                <p className="text-xs text-zinc-600 mt-1">
                  Documentação oficial verificada: https://developers.cora.com.br/
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                {status?.cora.configured ? (
                  <>
                    <ShieldCheck className="w-4 h-4 text-emerald-700" />
                    <span className="text-emerald-800">Configurada ({status.cora.environment})</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4 text-amber-700" />
                    <span className="text-amber-800">Aguardando credenciais</span>
                  </>
                )}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="bg-[#FAFAFA] border border-[#E4E4E0] p-4 space-y-1.5">
                <p className="font-semibold text-[#111111]">Endpoints oficiais implementados</p>
                <p className="font-mono text-zinc-700">Base: {status?.cora.baseUrl || 'matls-clients.api.stage.cora.com.br'}</p>
                <p className="font-mono text-zinc-700">Auth: POST /token (mTLS + client_credentials)</p>
                <p className="font-mono text-zinc-700">Cobranças: POST /v2/invoices (PIX e BANK_SLIP)</p>
                <p className="font-mono text-zinc-700">Webhook: POST /api/webhooks/cora</p>
              </div>
              <div className="bg-[#FAFAFA] border border-[#E4E4E0] p-4 space-y-1.5">
                <p className="font-semibold text-[#111111]">Variáveis de ambiente (Settings → Secrets)</p>
                <p className="font-mono text-zinc-700">CORA_ENV = stage | production</p>
                <p className="font-mono text-zinc-700">CORA_CLIENT_ID</p>
                <p className="font-mono text-zinc-700">CORA_CERT_PEM (certificado .pem)</p>
                <p className="font-mono text-zinc-700">CORA_PRIVATE_KEY_PEM (chave privada .key)</p>
                <p className="font-mono text-zinc-700">CORA_WEBHOOK_SECRET (opcional)</p>
              </div>
            </div>

            {status && !status.cora.configured && (
              <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 p-3">
                Variáveis ausentes no backend: <strong className="font-mono">{status.cora.missingVars.join(', ')}</strong>. Nenhum pagamento é simulado ou aprovado automaticamente enquanto essas credenciais não forem configuradas e validadas em homologação (stage).
              </p>
            )}
          </div>

          {/* International Multi-Currency -> BRL Settlement */}
          <div className="bg-white border border-[#E4E4E0] p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-serif text-2xl text-[#111111]">
                  Recebimento Internacional — Stripe Brasil (Moeda Estrangeira → BRL)
                </h2>
                <p className="text-xs text-zinc-600 mt-1">
                  Documentação oficial: https://docs.stripe.com/api/checkout/sessions
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium shrink-0">
                {status?.international?.configured ? (
                  <>
                    <ShieldCheck className="w-4 h-4 text-emerald-700" />
                    <span className="text-emerald-800">
                      Ativa ({status.international.environment})
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4 text-amber-700" />
                    <span className="text-amber-800">Aguardando chaves Stripe</span>
                  </>
                )}
              </span>
            </div>

            <p className="text-xs text-zinc-700 leading-relaxed">
              {status?.international?.settlementNote ||
                'Na Stripe Brasil, clientes nos EUA, Europa, Reino Unido, Canadá e Austrália pagam na moeda deles (USD, EUR, GBP, CAD ou AUD) com cartão ou Apple Pay/Google Pay. A Stripe faz o câmbio e deposita automaticamente em Reais (BRL) na conta bancária brasileira da empresa (ex.: Cora PJ).'}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="bg-[#FAFAFA] border border-[#E4E4E0] p-4 space-y-1.5">
                <p className="font-semibold text-[#111111]">Endpoints oficiais implementados</p>
                <p className="font-mono text-zinc-700">Checkout: POST /api/payments/international/create-checkout</p>
                <p className="font-mono text-zinc-700">Câmbio ao vivo: GET /api/fx/rates (Frankfurter ECB)</p>
                <p className="font-mono text-zinc-700">Webhook: POST /api/webhooks/stripe (HMAC-SHA256)</p>
                <p className="font-mono text-zinc-700">Eventos: checkout.session.completed, expired</p>
              </div>
              <div className="bg-[#FAFAFA] border border-[#E4E4E0] p-4 space-y-1.5">
                <p className="font-semibold text-[#111111]">Variáveis de ambiente (Settings → Secrets)</p>
                <p className="font-mono text-zinc-700">STRIPE_SECRET_KEY (sk_test_... ou sk_live_...)</p>
                <p className="font-mono text-zinc-700">STRIPE_WEBHOOK_SECRET (whsec_...)</p>
                <p className="font-mono text-zinc-700">STRIPE_SETTLEMENT_CURRENCY = BRL</p>
                <p className="font-mono text-zinc-700">STRIPE_ALLOWED_COUNTRIES (opcional, ISO 2 letras)</p>
              </div>
            </div>

            {status?.international && !status.international.configured && (
              <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 p-3">
                Variáveis ausentes no backend:{' '}
                <strong className="font-mono">{status.international.missingVars.join(', ')}</strong>.
                Enquanto não forem adicionadas em <strong>Settings → Secrets</strong>, o checkout internacional registra o pedido como pendente sem simular cobrança.
              </p>
            )}

            <p className="text-[11px] text-zinc-500 leading-relaxed">
              <strong>Atenção aos custos e alternativas:</strong> contas brasileiras da Stripe não retêm saldo em dólar (liquidação obrigatória em BRL, sujeita a tarifa de cartão internacional + spread cambial). Se no futuro você quiser <em>manter</em> o saldo em USD/EUR e escolher quando trazer para o Brasil, será necessário uma estrutura jurídica no exterior (ex.: LLC nos EUA) ou conta internacional dedicada (Wise Business / Payoneer).
            </p>
          </div>

          <div className="bg-white border border-[#E4E4E0] p-6 space-y-3">
            <h2 className="font-serif text-2xl text-[#111111]">
              Cartão de crédito nacional & parcelamento (Gateway compatível)
            </h2>
            <p className="text-xs text-zinc-600 leading-relaxed">
              {status?.cardGateway.settlementNote}
            </p>
            <p className="text-xs font-mono text-zinc-700">
              Variáveis necessárias: CARD_GATEWAY_PROVIDER · CARD_GATEWAY_ACCESS_TOKEN · CARD_GATEWAY_WEBHOOK_SECRET · Webhook: /api/webhooks/card
            </p>
          </div>

          {/* Live Server Ledger */}
          <div className="bg-white border border-[#E4E4E0] p-6 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#111111]">
              Transações verificadas no servidor ({ledger?.transactions.length ?? 0})
            </h3>
            {!ledger || ledger.transactions.length === 0 ? (
              <p className="text-xs text-zinc-500">Nenhuma transação Cora ou Stripe registrada ainda.</p>
            ) : (
              <div className="divide-y divide-[#F2F2EF] text-xs font-mono">
                {ledger.transactions.map((tx) => (
                  <div key={tx.providerInvoiceId} className="py-2 flex flex-wrap justify-between gap-2">
                    <span>{tx.orderCode} · {tx.provider} · {tx.providerInvoiceId}</span>
                    <span>
                      {tx.verifiedStatus} ·{' '}
                      {tx.currency && tx.currency !== 'BRL'
                        ? `${(tx.amountCents / 100).toFixed(2)} ${tx.currency}${tx.originalTotalBrl ? ` (${formatBRL(tx.originalTotalBrl)})` : ''}`
                        : formatBRL(tx.amountCents / 100)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Store Settings */}
      {subTab === 'store' && (
        <form onSubmit={handleSaveSettings} className="bg-white border border-[#E4E4E0] p-6 space-y-5 max-w-3xl">
          <h2 className="font-serif text-2xl text-[#111111]">Identidade jurídica e parâmetros de prazo</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-zinc-600 mb-1">Nome da marca</label>
              <input value={form.storeName} onChange={(e) => setForm({ ...form, storeName: e.target.value })} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm" />
            </div>
            <div>
              <label className="block text-xs text-zinc-600 mb-1">Razão social (CDC)</label>
              <input value={form.legalName ?? ''} onChange={(e) => setForm({ ...form, legalName: e.target.value })} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm" />
            </div>
            <div>
              <label className="block text-xs text-zinc-600 mb-1">CNPJ</label>
              <input value={form.cnpj ?? ''} onChange={(e) => setForm({ ...form, cnpj: e.target.value })} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs text-zinc-600 mb-1">E-mail de suporte</label>
              <input type="email" value={form.supportEmail ?? ''} onChange={(e) => setForm({ ...form, supportEmail: e.target.value })} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm" />
            </div>
            <div>
              <label className="block text-xs text-zinc-600 mb-1">Telefone / WhatsApp</label>
              <input value={form.supportPhone ?? ''} onChange={(e) => setForm({ ...form, supportPhone: e.target.value })} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs text-zinc-600 mb-1">Endereço comercial</label>
              <input value={form.businessAddress ?? ''} onChange={(e) => setForm({ ...form, businessAddress: e.target.value })} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm" />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-3 border-t border-[#F2F2EF]">
            <div>
              <label className="block text-xs text-zinc-600 mb-1">Proc. interno (dias úteis)</label>
              <input type="number" min={0} max={30} value={form.internalHandlingBusinessDays} onChange={(e) => setForm({ ...form, internalHandlingBusinessDays: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs text-zinc-600 mb-1">Margem segurança (dias)</label>
              <input type="number" min={0} max={60} value={form.safetyMarginDays} onChange={(e) => setForm({ ...form, safetyMarginDays: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs text-zinc-600 mb-1">Limite máx. entrega (dias)</label>
              <input type="number" min={1} max={180} value={form.maxAllowedDeliveryDays} onChange={(e) => setForm({ ...form, maxAllowedDeliveryDays: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs text-zinc-600 mb-1">Frete padrão (R$)</label>
              <input type="number" step="0.01" min={0} value={form.flatShippingFee} onChange={(e) => setForm({ ...form, flatShippingFee: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs text-zinc-600 mb-1">Frete grátis acima de (R$)</label>
              <input type="number" step="0.01" min={0} value={form.freeShippingThreshold} onChange={(e) => setForm({ ...form, freeShippingThreshold: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs text-zinc-600 mb-1">Taxa pgto. padrão (%)</label>
              <input type="number" step="0.1" min={0} max={50} value={form.defaultPaymentFeePercent ?? 2.5} onChange={(e) => setForm({ ...form, defaultPaymentFeePercent: Number(e.target.value) })} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm font-mono" />
            </div>
          </div>

          <div className="pt-4 border-t border-[#F2F2EF] space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#111111]">
              Faixa promocional com cronômetro
            </h3>
            <label className="inline-flex items-center gap-2 text-xs text-zinc-700 cursor-pointer">
              <input
                type="checkbox"
                checked={form.promoBannerEnabled !== false}
                onChange={(e) => setForm({ ...form, promoBannerEnabled: e.target.checked })}
                className="accent-[#111111]"
              />
              <span>Exibir cronômetro promocional abaixo do cabeçalho da loja</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-zinc-600 mb-1">Texto da faixa (inglês UK)</label>
                <input
                  maxLength={160}
                  value={form.promoBannerLabel ?? ''}
                  onChange={(e) => setForm({ ...form, promoBannerLabel: e.target.value })}
                  placeholder="WAREHOUSE CLEARANCE | UP TO 80% OFF ENDS IN:"
                  className="w-full px-3 py-2 border border-[#E4E4E0] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-600 mb-1">Data/hora real de encerramento</label>
                <input
                  type="datetime-local"
                  value={(() => {
                    if (!form.promoBannerEndsAt) return '';
                    const d = new Date(form.promoBannerEndsAt);
                    if (Number.isNaN(d.getTime())) return '';
                    const pad = (n: number) => String(n).padStart(2, '0');
                    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
                  })()}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) {
                      setForm({ ...form, promoBannerEndsAt: '' });
                      return;
                    }
                    const d = new Date(val);
                    setForm({
                      ...form,
                      promoBannerEndsAt: Number.isNaN(d.getTime()) ? '' : d.toISOString(),
                    });
                  }}
                  className="w-full px-3 py-2 border border-[#E4E4E0] text-sm font-mono"
                />
              </div>
            </div>
            <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 p-3 leading-relaxed">
              Quando a data/hora configurada expira, a faixa é ocultada automaticamente (sem reiniciar).
              Antes de veicular anúncios no Reino Unido, defina um prazo real e aplique os descontos
              correspondentes no preço de venda/preço &ldquo;de&rdquo; dos produtos para evitar
              urgência ou desconto enganoso.
            </p>
          </div>

          {settingsMsg && <p className="text-xs text-emerald-800">{settingsMsg}</p>}
          <button type="submit" className="px-6 py-2.5 bg-[#111111] text-white text-xs uppercase tracking-wider cursor-pointer">
            Salvar configurações
          </button>
        </form>
      )}

      {/* Coupons */}
      {subTab === 'coupons' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleSaveCoupon} className="lg:col-span-5 bg-white border border-[#E4E4E0] p-6 space-y-3 h-fit">
            <h2 className="font-serif text-2xl text-[#111111]">Novo cupom</h2>
            <input required placeholder="Código (ex.: BEMVINDO10)" value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm font-mono uppercase" />
            <div className="grid grid-cols-2 gap-3">
              <select value={discountType} onChange={(e) => setDiscountType(e.target.value as 'percent' | 'fixed')} className="px-3 py-2 border border-[#E4E4E0] text-sm bg-white">
                <option value="percent">Percentual (%)</option>
                <option value="fixed">Valor fixo (R$)</option>
              </select>
              <input type="number" step="0.01" min={0.01} value={discountValue} onChange={(e) => setDiscountValue(Number(e.target.value))} className="px-3 py-2 border border-[#E4E4E0] text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs text-zinc-600 mb-1">Pedido mínimo (R$)</label>
              <input type="number" step="0.01" min={0} value={minOrderValue} onChange={(e) => setMinOrderValue(Number(e.target.value))} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm font-mono" />
            </div>
            <button type="submit" className="w-full py-2.5 bg-[#111111] text-white text-xs uppercase tracking-wider cursor-pointer">
              Criar cupom
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-[#E4E4E0] divide-y divide-[#F2F2EF]">
            {coupons.length === 0 ? (
              <p className="p-8 text-center text-xs text-zinc-500">Nenhum cupom cadastrado.</p>
            ) : (
              coupons.map((c) => (
                <div key={c.code} className="p-4 flex justify-between items-center text-sm">
                  <div>
                    <p className="font-mono font-semibold text-[#111111]">{c.code}</p>
                    <p className="text-xs text-zinc-500">
                      {c.discountType === 'percent' ? `${c.discountValue}%` : formatBRL(c.discountValue)} · Mínimo {formatBRL(c.minOrderValue)} · {c.active ? 'Ativo' : 'Inativo'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteCouponAdmin(c.code, adminUid);
                      await onRefresh();
                    }}
                    aria-label="Excluir cupom"
                    className="text-zinc-400 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Support requests */}
      {subTab === 'support' && (
        <div className="space-y-4">
          {supportRequests.length === 0 ? (
            <div className="bg-white border border-[#E4E4E0] p-10 text-center text-xs text-zinc-500">
              Nenhuma solicitação de troca, devolução ou reembolso registrada.
            </div>
          ) : (
            supportRequests.map((req) => (
              <div key={req.id} className="bg-white border border-[#E4E4E0] p-5 space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="font-mono text-xs font-semibold text-[#111111]">{req.orderCode}</span>
                  <span className="text-xs text-zinc-500 capitalize">{req.type} · {req.status}</span>
                </div>
                <p className="text-zinc-700">{req.reason}</p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    placeholder="Resposta para o cliente..."
                    value={replyMap[req.id] ?? req.adminResponse ?? ''}
                    onChange={(e) => setReplyMap((p) => ({ ...p, [req.id]: e.target.value }))}
                    className="flex-1 px-3 py-1.5 border border-[#E4E4E0] text-xs"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await updateSupportRequestAdmin(req.id, 'aprovada', replyMap[req.id] ?? 'Solicitação aprovada.', adminUid);
                      await onRefresh();
                    }}
                    className="px-3 py-1.5 bg-[#111111] text-white text-xs cursor-pointer"
                  >
                    Aprovar
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await updateSupportRequestAdmin(req.id, 'concluida', replyMap[req.id] ?? 'Atendimento concluído.', adminUid);
                      await onRefresh();
                    }}
                    className="px-3 py-1.5 border border-[#E4E4E0] text-xs cursor-pointer"
                  >
                    Concluir
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Customers */}
      {subTab === 'customers' && (
        <div className="bg-white border border-[#E4E4E0] overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E4E4E0] bg-[#FAFAFA] text-zinc-500 uppercase tracking-wider">
                <th className="py-3 px-4">Nome</th>
                <th className="py-3 px-4">E-mail</th>
                <th className="py-3 px-4">Telefone</th>
                <th className="py-3 px-4">CPF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F2EF]">
              {customers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-zinc-500">Nenhum cliente cadastrado ainda.</td>
                </tr>
              ) : (
                customers.map((c) => (
                  <tr key={c.uid}>
                    <td className="py-3 px-4 text-[#111111]">{c.fullName}</td>
                    <td className="py-3 px-4 text-zinc-600">{c.email}</td>
                    <td className="py-3 px-4 font-mono text-zinc-600">{c.phone || '—'}</td>
                    <td className="py-3 px-4 font-mono text-zinc-600">{c.cpf || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Logs */}
      {subTab === 'logs' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-[#E4E4E0] p-5 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#111111]">
              Auditoria administrativa (Firestore)
            </h3>
            <div className="divide-y divide-[#F2F2EF] max-h-96 overflow-y-auto text-xs">
              {auditLogs.length === 0 ? (
                <p className="text-zinc-500 py-4">Sem registros.</p>
              ) : (
                auditLogs.map((log) => (
                  <div key={log.id} className="py-2 space-y-0.5">
                    <p className="font-mono text-[#111111]">{log.action} · {log.entityType}/{log.entityId}</p>
                    <p className="text-zinc-600">{log.details}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white border border-[#E4E4E0] p-5 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#111111]">
              Logs de servidor / webhooks Cora
            </h3>
            <div className="divide-y divide-[#F2F2EF] max-h-96 overflow-y-auto text-xs">
              {!ledger || ledger.logs.length === 0 ? (
                <p className="text-zinc-500 py-4">Sem eventos de servidor registrados.</p>
              ) : (
                ledger.logs.map((l) => (
                  <div key={l.id} className="py-2 space-y-0.5">
                    <p className={`font-mono ${l.level === 'error' ? 'text-red-700' : l.level === 'warning' ? 'text-amber-800' : 'text-[#111111]'}`}>
                      [{l.level}] {l.source}
                    </p>
                    <p className="text-zinc-600">{l.message}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
