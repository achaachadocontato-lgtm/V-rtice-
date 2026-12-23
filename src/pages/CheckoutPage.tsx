import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Copy, Globe, Lock } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { useCurrency } from '../contexts/CurrencyContext';
import {
  addDaysToDate,
  computeOrderShipping,
  computeTrackingLookupKey,
  formatBRL,
  formatCEP,
  formatCPF,
  generateOrderCode,
  isValidCPF,
} from '../lib/calculations';
import { formatDateUK } from '../lib/i18n';
import { createOrderAtomic } from '../lib/storeService';
import { PaymentMethod, SUPPORTED_CURRENCIES, StoreSettings, SupportedCurrency } from '../types/store';

interface CheckoutPageProps {
  settings: StoreSettings;
  onOrderCreated: (orderCode: string) => void;
  onBackToCatalog: () => void;
}

interface PaymentCapabilities {
  cora: {
    configured: boolean;
    environment: 'stage' | 'production';
    supportedPaymentForms: string[];
    supportsCreditCardDirectly: boolean;
  };
  cardGateway: {
    configured: boolean;
    provider: string | null;
    settlementNote: string;
  };
  international?: {
    configured: boolean;
    provider: string;
    environment: 'test' | 'live' | 'unconfigured';
    settlementCurrency: string;
    supportedCurrencies: SupportedCurrency[];
    allowedCountries: string[];
    settlementNote: string;
  };
}

interface CreatedOrderResult {
  orderCode: string;
  total: number;
  estimatedMinDate: string;
  estimatedMaxDate: string;
  paymentMethod: PaymentMethod;
  coraConfigured: boolean;
  pixEmv?: string;
  bankSlipDigitable?: string;
  bankSlipUrl?: string;
  providerNotice?: string;
  currency?: SupportedCurrency;
  foreignAmount?: number;
}

export function CheckoutPage({ settings, onOrderCreated, onBackToCatalog }: CheckoutPageProps) {
  const { user, profile, signInWithGoogle, getIdToken } = useAuth();
  const { currency, setCurrency, fx, getRate, convertFromBRL, formatPrice, formatExactCurrency } =
    useCurrency();
  const {
    items,
    subtotal,
    discount,
    appliedCoupon,
    clearCart,
    estimatedMinDays,
    estimatedMaxDays,
  } = useCart();

  const [capabilities, setCapabilities] = useState<PaymentCapabilities | null>(null);
  const [fullName, setFullName] = useState('');
  const [cpf, setCpf] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [shippingCountry, setShippingCountry] = useState('GB');
  const [cep, setCep] = useState('');
  const [street, setStreet] = useState('');
  const [number, setNumber] = useState('');
  const [complement, setComplement] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [city, setCity] = useState('');
  const [stateUf, setStateUf] = useState('London');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('stripe_internacional');
  const [installments, setInstallments] = useState(1);
  const [cepLoading, setCepLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [createdOrder, setCreatedOrder] = useState<CreatedOrderResult | null>(null);
  const [copiedText, setCopiedText] = useState('');

  useEffect(() => {
    fetch('/api/payments/config')
      .then((r) => r.json())
      .then((data: PaymentCapabilities) => setCapabilities(data))
      .catch(() => setCapabilities(null));
  }, []);

  useEffect(() => {
    if (profile) {
      if (!fullName && profile.fullName) setFullName(profile.fullName);
      if (!email && profile.email) setEmail(profile.email);
      if (!phone && profile.phone) setPhone(profile.phone);
    } else if (user) {
      if (!fullName && user.displayName) setFullName(user.displayName);
      if (!email && user.email) setEmail(user.email);
    }
  }, [profile, user]);

  const shippingFee = computeOrderShipping(Math.max(0, subtotal - discount), settings);
  const total = Math.max(0, subtotal - discount + shippingFee);
  const minDateIso = addDaysToDate(estimatedMinDays || 1).toISOString();
  const maxDateIso = addDaysToDate(estimatedMaxDays || 1).toISOString();

  const handleCepBlur = async () => {
    if (shippingCountry !== 'BR') return;
    const digits = cep.replace(/\D/g, '');
    if (digits.length !== 8) return;
    setCepLoading(true);
    try {
      const res = await fetch(`/api/cep/${digits}`);
      const data = (await res.json()) as {
        street?: string;
        neighborhood?: string;
        city?: string;
        state?: string;
        error?: string;
      };
      if (res.ok && !data.error) {
        if (data.street) setStreet(data.street);
        if (data.neighborhood) setNeighborhood(data.neighborhood);
        if (data.city) setCity(data.city);
        if (data.state) setStateUf(data.state);
      }
    } catch {
      // Allow manual entry
    } finally {
      setCepLoading(false);
    }
  };

  const copyValue = async (val: string, label: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedText(label);
      setTimeout(() => setCopiedText(''), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!user) {
      setErrorMsg('Please sign in to place your order securely.');
      return;
    }
    if (items.length === 0) {
      setErrorMsg('Your bag is empty.');
      return;
    }
    if (estimatedMinDays <= 0 || estimatedMaxDays <= 0 || total <= 0) {
      setErrorMsg('Unable to complete checkout without valid pricing and delivery estimate.');
      return;
    }

    const isBrazilLocal = shippingCountry === 'BR' && paymentMethod !== 'stripe_internacional';

    if (isBrazilLocal && !isValidCPF(cpf)) {
      setErrorMsg('Please enter a valid 11-digit CPF for Brazilian billing.');
      return;
    }
    if (isBrazilLocal && (cep.replace(/\D/g, '').length !== 8 || stateUf.trim().length !== 2)) {
      setErrorMsg('Please enter a valid Brazilian CEP and 2-letter state code.');
      return;
    }
    if (!isBrazilLocal && (!cep.trim() || !city.trim())) {
      setErrorMsg('Please enter your postcode and town/city.');
      return;
    }

    setSubmitting(true);
    try {
      const orderCode = generateOrderCode();
      const orderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const lookupKey = await computeTrackingLookupKey(orderCode, email);

      let providerInvoiceId: string | undefined;
      let pixEmv: string | undefined;
      let bankSlipDigitable: string | undefined;
      let bankSlipUrl: string | undefined;
      let providerNotice: string | undefined;
      let stripeRedirectUrl: string | undefined;
      let orderCurrency: SupportedCurrency =
        paymentMethod === 'stripe_internacional' ? currency : 'BRL';
      let fxRateUsed = orderCurrency === 'BRL' ? 1 : getRate(orderCurrency) ?? 1;
      let foreignAmount =
        orderCurrency === 'BRL' ? total : convertFromBRL(total, orderCurrency) ?? undefined;

      const idToken = await getIdToken();
      const authJsonHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      };

      if (paymentMethod === 'stripe_internacional') {
        const stripeRes = await fetch('/api/payments/international/create-checkout', {
          method: 'POST',
          headers: authJsonHeaders,
          body: JSON.stringify({
            orderCode,
            currency: orderCurrency,
            customerEmail: email.trim(),
            customerName: fullName.trim(),
            items: items.map((item) => ({
              name: item.productName,
              description: `${item.quantity}x ${item.size} ${item.color}`,
              unitPriceBrl: item.unitPrice,
              quantity: item.quantity,
            })),
            shippingFeeBrl: shippingFee,
            discountBrl: discount,
          }),
        });

        const stripeData = (await stripeRes.json()) as {
          sessionId?: string;
          checkoutUrl?: string;
          currency?: SupportedCurrency;
          amountTotalCents?: number;
          fxRateUsed?: number;
          message?: string;
        };

        if (stripeRes.ok && stripeData.sessionId) {
          providerInvoiceId = stripeData.sessionId;
          orderCurrency = stripeData.currency ?? orderCurrency;
          fxRateUsed = stripeData.fxRateUsed ?? fxRateUsed;
          if (stripeData.amountTotalCents) {
            foreignAmount = stripeData.amountTotalCents / 100;
          }
          if (stripeData.checkoutUrl) {
            stripeRedirectUrl = stripeData.checkoutUrl;
          }
        } else {
          providerNotice =
            'Online card payments in GBP are currently awaiting Stripe activation on the server. Your order has been saved as Awaiting Payment with no charge taken.';
        }
      } else if (paymentMethod === 'pix_cora' || paymentMethod === 'boleto_cora') {
        const dueDate = addDaysToDate(3).toISOString().slice(0, 10);
        const chargeRes = await fetch('/api/payments/cora/create-charge', {
          method: 'POST',
          headers: authJsonHeaders,
          body: JSON.stringify({
            orderCode,
            customerName: fullName.trim(),
            customerEmail: email.trim(),
            customerDocument: cpf.replace(/\D/g, ''),
            address: {
              street: street.trim(),
              number: number.trim(),
              district: neighborhood.trim(),
              city: city.trim(),
              state: stateUf.trim().toUpperCase(),
              complement: complement.trim(),
              zipCode: cep.replace(/\D/g, ''),
            },
            items: [
              ...items.map((item) => ({
                name: item.productName,
                description: `${item.quantity}x ${item.size} ${item.color}`,
                amountCents: Math.round(item.unitPrice * item.quantity * 100),
              })),
              ...(shippingFee > 0
                ? [{ name: 'Shipping', description: 'Estimated delivery', amountCents: Math.round(shippingFee * 100) }]
                : []),
            ],
            paymentForms: paymentMethod === 'pix_cora' ? ['PIX'] : ['BANK_SLIP', 'PIX'],
            dueDate,
          }),
        });

        const chargeData = (await chargeRes.json()) as {
          transaction?: {
            providerInvoiceId: string;
            pixEmv?: string;
            bankSlipDigitable?: string;
            bankSlipUrl?: string;
          };
          message?: string;
        };

        if (chargeRes.ok && chargeData.transaction) {
          providerInvoiceId = chargeData.transaction.providerInvoiceId;
          pixEmv = chargeData.transaction.pixEmv;
          bankSlipDigitable = chargeData.transaction.bankSlipDigitable;
          bankSlipUrl = chargeData.transaction.bankSlipUrl;
        } else {
          providerNotice =
            chargeData.message ||
            'Cora credentials are not yet configured on this server. Order saved as Awaiting Payment.';
        }
      } else {
        providerNotice =
          'This payment method is awaiting gateway configuration. No card details were collected and your order has been saved as Awaiting Payment.';
      }

      await createOrderAtomic({
        id: orderId,
        orderCode,
        lookupKey,
        customerUid: user.uid,
        customer: {
          fullName: fullName.trim(),
          cpf: shippingCountry === 'BR' ? formatCPF(cpf) : 'UK-BUYER',
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
        },
        shippingAddress: {
          cep: shippingCountry === 'BR' ? formatCEP(cep) : cep.trim().toUpperCase(),
          street: street.trim(),
          number: number.trim(),
          complement: complement.trim(),
          neighborhood: neighborhood.trim() || shippingCountry,
          city: city.trim(),
          state: stateUf.trim().toUpperCase() || shippingCountry,
        },
        items: items.map((i) => ({
          productId: i.productId,
          productName: i.productName,
          image: i.image,
          size: i.size,
          color: i.color,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          estimatedMinDays: i.estimatedMinDays,
          estimatedMaxDays: i.estimatedMaxDays,
        })),
        subtotal,
        discount,
        couponCode: appliedCoupon?.code,
        shippingFee,
        total,
        paymentMethod,
        paymentStatus: 'pending',
        paymentProviderId: providerInvoiceId,
        installments: paymentMethod === 'cartao_gateway' ? installments : 1,
        currency: orderCurrency,
        foreignAmount: orderCurrency !== 'BRL' ? foreignAmount : undefined,
        fxRateUsed: orderCurrency !== 'BRL' ? fxRateUsed : undefined,
        shippingCountry,
        status: 'aguardando_pagamento',
        estimatedMinDays,
        estimatedMaxDays,
        estimatedMinDate: minDateIso,
        estimatedMaxDate: maxDateIso,
      });

      clearCart();

      if (stripeRedirectUrl && stripeRedirectUrl.startsWith('https://checkout.stripe.com/')) {
        window.location.href = stripeRedirectUrl;
        return;
      }

      setCreatedOrder({
        orderCode,
        total,
        estimatedMinDate: minDateIso,
        estimatedMaxDate: maxDateIso,
        paymentMethod,
        coraConfigured: Boolean(providerInvoiceId),
        pixEmv,
        bankSlipDigitable,
        bankSlipUrl,
        providerNotice,
        currency: orderCurrency,
        foreignAmount: orderCurrency !== 'BRL' ? foreignAmount : undefined,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to place order.');
    } finally {
      setSubmitting(false);
    }
  };

  if (createdOrder) {
    return (
      <div className="max-w-2xl mx-auto px-6 py-16">
        <div className="bg-white border border-[#E4E4E0] p-8 space-y-6">
          <div className="flex items-start gap-3 pb-5 border-b border-[#E4E4E0]">
            <CheckCircle2 className="w-6 h-6 text-[#9A7B3C] shrink-0 mt-0.5" />
            <div>
              <p className="text-xs uppercase tracking-[0.16em] text-[#9A7B3C] mb-1">
                Order Saved · Awaiting Payment
              </p>
              <h1 className="font-serif text-3xl text-[#111111]">
                Order <span className="font-mono">{createdOrder.orderCode}</span>
              </h1>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-xs text-zinc-500">Order Total</p>
              <p className="font-mono tabular-nums text-lg font-medium text-[#111111]">
                {createdOrder.currency && createdOrder.currency !== 'BRL' && createdOrder.foreignAmount
                  ? formatExactCurrency(createdOrder.foreignAmount, createdOrder.currency)
                  : formatBRL(createdOrder.total)}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Estimated UK Delivery</p>
              <p className="font-mono tabular-nums text-sm text-[#111111]">
                {formatDateUK(createdOrder.estimatedMinDate)} – {formatDateUK(createdOrder.estimatedMaxDate)}
              </p>
            </div>
          </div>

          {createdOrder.pixEmv && (
            <div className="border border-[#E4E4E0] bg-[#FAFAFA] p-4 space-y-2">
              <p className="text-xs font-semibold text-[#111111] uppercase tracking-wider">
                Pix Code — Cora
              </p>
              <p className="font-mono text-xs break-all text-zinc-700 bg-white border border-[#E4E4E0] p-3">
                {createdOrder.pixEmv}
              </p>
              <button
                type="button"
                onClick={() => copyValue(createdOrder.pixEmv!, 'pix')}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#111111] text-white text-xs cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedText === 'pix' ? 'Copied' : 'Copy Pix code'}</span>
              </button>
            </div>
          )}

          {createdOrder.providerNotice && (
            <div className="flex items-start gap-3 border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 leading-relaxed">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <p>{createdOrder.providerNotice}</p>
            </div>
          )}

          <p className="text-xs text-zinc-500 leading-relaxed">
            Orders are never marked as paid solely from a browser redirect. Dispatch begins only
            after verified payment confirmation is received server-side from Stripe or our payment
            provider.
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={() => onOrderCreated(createdOrder.orderCode)}
              className="px-6 py-3 bg-[#111111] text-white text-xs uppercase tracking-[0.14em] cursor-pointer"
            >
              View in My Account
            </button>
            <button
              type="button"
              onClick={onBackToCatalog}
              className="px-6 py-3 border border-[#E4E4E0] text-[#111111] text-xs uppercase tracking-[0.14em] cursor-pointer"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-6 py-20 text-center">
        <h1 className="font-serif text-3xl text-[#111111] mb-3">Your bag is empty</h1>
        <p className="text-sm text-zinc-500 mb-6">
          Add pieces from our collection before heading to checkout.
        </p>
        <button
          type="button"
          onClick={onBackToCatalog}
          className="px-6 py-3 bg-[#111111] text-white text-xs uppercase tracking-[0.14em] cursor-pointer"
        >
          Shop Collection
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-6 py-12">
      <div className="pb-6 border-b border-[#E4E4E0] mb-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs tracking-[0.18em] uppercase text-[#9A7B3C] mb-2">Secure Checkout</p>
          <h1 className="font-serif text-4xl text-[#111111]">Complete your order</h1>
        </div>
        <p className="inline-flex items-center gap-2 text-xs text-zinc-500">
          <Lock className="w-3.5 h-3.5 text-[#9A7B3C]" />
          <span>Card details are never stored on our servers</span>
        </p>
      </div>

      {!user && (
        <div className="mb-8 border border-[#E4E4E0] bg-white p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-medium text-[#111111]">
              Sign in to continue
            </h2>
            <p className="text-xs text-zinc-500 mt-1">
              Signing in secures your order history, saved UK addresses, and return requests.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="px-5 py-2.5 bg-[#111111] text-white text-xs uppercase tracking-wider whitespace-nowrap cursor-pointer"
          >
            Sign in with Google
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Form Columns */}
        <div className="lg:col-span-7 space-y-8">
          <section className="space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#111111] pb-2 border-b border-[#E4E4E0]">
              01. Contact Details
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs text-zinc-600 mb-1.5">Full name *</label>
                <input
                  required
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2.5 bg-white border border-[#E4E4E0] text-sm focus:outline-none focus:border-[#111111]"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-600 mb-1.5">Email address *</label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.co.uk"
                  className="w-full px-3 py-2.5 bg-white border border-[#E4E4E0] text-sm focus:outline-none focus:border-[#111111]"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-600 mb-1.5">Mobile / Telephone *</label>
                <input
                  required
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+44 7700 900000"
                  className="w-full px-3 py-2.5 bg-white border border-[#E4E4E0] text-sm font-mono focus:outline-none focus:border-[#111111]"
                />
              </div>
              {shippingCountry === 'BR' && paymentMethod !== 'stripe_internacional' && (
                <div className="sm:col-span-2">
                  <label className="block text-xs text-zinc-600 mb-1.5">CPF (Brazil only) *</label>
                  <input
                    required
                    type="text"
                    value={cpf}
                    onChange={(e) => setCpf(formatCPF(e.target.value))}
                    placeholder="000.000.000-00"
                    className="w-full px-3 py-2.5 bg-white border border-[#E4E4E0] text-sm font-mono focus:outline-none focus:border-[#111111]"
                  />
                </div>
              )}
            </div>
          </section>

          <section className="space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#111111] pb-2 border-b border-[#E4E4E0]">
              02. Delivery Address
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-6 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs text-zinc-600 mb-1.5">Country *</label>
                <select
                  value={shippingCountry}
                  onChange={(e) => {
                    const nextCountry = e.target.value;
                    setShippingCountry(nextCountry);
                    if (nextCountry === 'GB') {
                      setPaymentMethod('stripe_internacional');
                      setCurrency('GBP');
                      setStateUf('London');
                    } else if (nextCountry !== 'BR') {
                      setPaymentMethod('stripe_internacional');
                    }
                  }}
                  className="w-full px-3 py-2.5 bg-white border border-[#E4E4E0] text-sm focus:outline-none focus:border-[#111111]"
                >
                  <option value="GB">United Kingdom (GB)</option>
                  <option value="IE">Ireland (IE)</option>
                  <option value="US">United States (US)</option>
                  <option value="CA">Canada (CA)</option>
                  <option value="AU">Australia (AU)</option>
                  <option value="PT">Portugal (PT)</option>
                  <option value="ES">Spain (ES)</option>
                  <option value="FR">France (FR)</option>
                  <option value="DE">Germany (DE)</option>
                  <option value="BR">Brazil (BR)</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-zinc-600 mb-1.5">
                  {shippingCountry === 'BR' ? 'CEP *' : 'Postcode *'}{' '}
                  {cepLoading && <span className="text-[#9A7B3C]">looking up...</span>}
                </label>
                <input
                  required
                  type="text"
                  value={cep}
                  onChange={(e) =>
                    setCep(
                      shippingCountry === 'BR'
                        ? formatCEP(e.target.value)
                        : e.target.value.toUpperCase()
                    )
                  }
                  onBlur={handleCepBlur}
                  placeholder={shippingCountry === 'GB' ? 'SW1A 1AA' : shippingCountry === 'BR' ? '00000-000' : 'Postal code'}
                  className="w-full px-3 py-2.5 bg-white border border-[#E4E4E0] text-sm font-mono uppercase focus:outline-none focus:border-[#111111]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-zinc-600 mb-1.5">
                  {shippingCountry === 'BR' ? 'Número *' : 'House / Flat No. *'}
                </label>
                <input
                  required
                  type="text"
                  value={number}
                  onChange={(e) => setNumber(e.target.value)}
                  placeholder={shippingCountry === 'GB' ? '10' : ''}
                  className="w-full px-3 py-2.5 bg-white border border-[#E4E4E0] text-sm focus:outline-none focus:border-[#111111]"
                />
              </div>
              <div className="sm:col-span-6">
                <label className="block text-xs text-zinc-600 mb-1.5">Address line 1 *</label>
                <input
                  required
                  type="text"
                  value={street}
                  onChange={(e) => setStreet(e.target.value)}
                  placeholder={shippingCountry === 'GB' ? 'Downing Street' : 'Street address'}
                  className="w-full px-3 py-2.5 bg-white border border-[#E4E4E0] text-sm focus:outline-none focus:border-[#111111]"
                />
              </div>
              <div className="sm:col-span-6">
                <label className="block text-xs text-zinc-600 mb-1.5">
                  Address line 2 / Flat (optional)
                </label>
                <input
                  type="text"
                  value={complement}
                  onChange={(e) => setComplement(e.target.value)}
                  placeholder="Apartment, suite, building"
                  className="w-full px-3 py-2.5 bg-white border border-[#E4E4E0] text-sm focus:outline-none focus:border-[#111111]"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs text-zinc-600 mb-1.5">Town / City *</label>
                <input
                  required
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder={shippingCountry === 'GB' ? 'London' : ''}
                  className="w-full px-3 py-2.5 bg-white border border-[#E4E4E0] text-sm focus:outline-none focus:border-[#111111]"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs text-zinc-600 mb-1.5">
                  {shippingCountry === 'BR' ? 'UF *' : 'County / Region'}
                </label>
                <input
                  required={shippingCountry === 'BR'}
                  type="text"
                  maxLength={shippingCountry === 'BR' ? 2 : 40}
                  value={stateUf}
                  onChange={(e) => setStateUf(e.target.value)}
                  placeholder={shippingCountry === 'GB' ? 'Greater London' : shippingCountry === 'BR' ? 'SP' : ''}
                  className="w-full px-3 py-2.5 bg-white border border-[#E4E4E0] text-sm focus:outline-none focus:border-[#111111]"
                />
              </div>
            </div>
          </section>

          <section className="space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#111111] pb-2 border-b border-[#E4E4E0]">
              03. Payment Method
            </h2>

            <div className="space-y-3">
              {/* Primary UK / GBP Payment Option */}
              <label className="flex items-start gap-3 p-4 border bg-white cursor-pointer border-[#E4E4E0] has-[:checked]:border-[#111111]">
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === 'stripe_internacional'}
                  onChange={() => setPaymentMethod('stripe_internacional')}
                  className="mt-1 accent-[#111111]"
                />
                <div className="text-sm flex-1">
                  <p className="font-medium text-[#111111] flex flex-wrap items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-[#9A7B3C]" />
                    <span>Debit / Credit Card, Apple Pay & Google Pay (Stripe)</span>
                    <span className="text-xs font-normal text-zinc-500">
                      · {capabilities?.international?.configured
                        ? `Live (${capabilities.international.environment})`
                        : 'Awaiting activation'}
                    </span>
                  </p>
                  <p className="text-xs text-zinc-500 mt-1">
                    Pay securely in GBP (£) via Stripe hosted checkout. Your card is charged in Pounds Sterling with automatic FX settlement handled securely server-side.
                  </p>
                  {paymentMethod === 'stripe_internacional' && (
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <label className="text-xs text-zinc-600">Charge currency:</label>
                      <select
                        aria-label="Charge currency"
                        value={currency}
                        onChange={(e) => setCurrency(e.target.value as SupportedCurrency)}
                        className="px-3 py-1.5 border border-[#E4E4E0] text-xs font-mono bg-white"
                      >
                        {SUPPORTED_CURRENCIES.map((cur) => (
                          <option key={cur} value={cur}>
                            {cur}
                          </option>
                        ))}
                      </select>
                      {currency !== 'BRL' && fx.available && getRate(currency) && (
                        <span className="text-[11px] font-mono text-zinc-500">
                          Live ECB FX rate active
                        </span>
                      )}
                      {currency !== 'BRL' && !fx.available && (
                        <span className="text-[11px] text-amber-800">
                          Live FX quote temporarily unavailable.
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </label>

              {/* Show Brazilian domestic options only if customer explicitly selects Brazil */}
              {shippingCountry === 'BR' && (
                <>
                  <label className="flex items-start gap-3 p-4 border bg-white cursor-pointer border-[#E4E4E0] has-[:checked]:border-[#111111]">
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === 'pix_cora'}
                      onChange={() => {
                        setPaymentMethod('pix_cora');
                        setCurrency('BRL');
                      }}
                      className="mt-1 accent-[#111111]"
                    />
                    <div className="text-sm">
                      <p className="font-medium text-[#111111]">Pix (Brazil only — BRL)</p>
                      <p className="text-xs text-zinc-500 mt-1">
                        Instant Pix QR code issued via Cora API v2.
                      </p>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 p-4 border bg-white cursor-pointer border-[#E4E4E0] has-[:checked]:border-[#111111]">
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === 'boleto_cora'}
                      onChange={() => {
                        setPaymentMethod('boleto_cora');
                        setCurrency('BRL');
                      }}
                      className="mt-1 accent-[#111111]"
                    />
                    <div className="text-sm">
                      <p className="font-medium text-[#111111]">Boleto Bancário (Brazil only — BRL)</p>
                      <p className="text-xs text-zinc-500 mt-1">
                        Hybrid bank slip + Pix issued via Cora.
                      </p>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 p-4 border bg-white cursor-pointer border-[#E4E4E0] has-[:checked]:border-[#111111]">
                    <input
                      type="radio"
                      name="paymentMethod"
                      checked={paymentMethod === 'cartao_gateway'}
                      onChange={() => {
                        setPaymentMethod('cartao_gateway');
                        setCurrency('BRL');
                      }}
                      className="mt-1 accent-[#111111]"
                    />
                    <div className="text-sm flex-1">
                      <p className="font-medium text-[#111111]">Card Instalments (Brazil only — BRL)</p>
                      {paymentMethod === 'cartao_gateway' && (
                        <div className="mt-3">
                          <select
                            value={installments}
                            onChange={(e) => setInstallments(Number(e.target.value))}
                            className="px-3 py-1.5 border border-[#E4E4E0] text-xs bg-white"
                          >
                            {[1, 2, 3, 4, 5, 6].map((n) => (
                              <option key={n} value={n}>
                                {n}x of {formatBRL(total / n)}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  </label>
                </>
              )}
            </div>
          </section>
        </div>

        {/* Summary Column */}
        <aside className="lg:col-span-5">
          <div className="bg-white border border-[#E4E4E0] p-6 lg:sticky lg:top-24 space-y-5">
            <h2 className="font-serif text-2xl text-[#111111] pb-3 border-b border-[#E4E4E0]">
              Order Summary
            </h2>

            <div className="space-y-3 max-h-64 overflow-y-auto">
              {items.map((item) => (
                <div key={`${item.productId}-${item.size}-${item.color}`} className="flex justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="text-[#111111] truncate">{item.productName}</p>
                    <p className="text-xs text-zinc-500">
                      {item.quantity}x · {item.size} · {item.color}
                    </p>
                  </div>
                  <p className="font-mono tabular-nums text-[#111111] shrink-0">
                    {formatPrice(item.unitPrice * item.quantity, paymentMethod === 'stripe_internacional' ? currency : 'BRL')}
                  </p>
                </div>
              ))}
            </div>

            <div className="border-t border-[#E4E4E0] pt-4 space-y-2 text-sm">
              <div className="flex justify-between text-zinc-600">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">
                  {formatPrice(subtotal, paymentMethod === 'stripe_internacional' ? currency : 'BRL')}
                </span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-emerald-800">
                  <span>Discount ({appliedCoupon?.code})</span>
                  <span className="font-mono tabular-nums">
                    -{formatPrice(discount, paymentMethod === 'stripe_internacional' ? currency : 'BRL')}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-zinc-600">
                <span>Delivery</span>
                <span className="font-mono tabular-nums">
                  {shippingFee === 0
                    ? 'Free'
                    : formatPrice(shippingFee, paymentMethod === 'stripe_internacional' ? currency : 'BRL')}
                </span>
              </div>
              <div className="flex justify-between text-base font-semibold text-[#111111] pt-3 border-t border-[#E4E4E0]">
                <span>Total</span>
                <span className="font-mono tabular-nums">
                  {formatPrice(total, paymentMethod === 'stripe_internacional' ? currency : 'BRL')}
                </span>
              </div>
            </div>

            <div className="border border-[#E4E4E0] bg-[#FAFAFA] p-4 text-xs text-zinc-600 space-y-1.5">
              <p className="flex items-center gap-2 font-medium text-[#111111]">
                <Clock className="w-3.5 h-3.5 text-[#9A7B3C]" />
                <span>Estimated UK Delivery</span>
              </p>
              <p className="font-mono tabular-nums text-[#111111]">
                {estimatedMinDays}–{estimatedMaxDays} calendar days ({formatDateUK(minDateIso)} – {formatDateUK(maxDateIso)})
              </p>
              <p>
                Includes our conservative safety buffer for international transit and UK customs clearance.
              </p>
            </div>

            {errorMsg && (
              <p className="text-xs text-red-700 border border-red-200 bg-red-50 p-3">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || !user}
              className="w-full py-3.5 bg-[#111111] text-white text-xs font-semibold tracking-[0.16em] uppercase hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {submitting ? 'Processing order...' : `Place Order (${formatPrice(total, paymentMethod === 'stripe_internacional' ? currency : 'BRL')})`}
            </button>
          </div>
        </aside>
      </form>
    </div>
  );
}
