import { DeliveryCalculation, StoreSettings } from '../types/store';

export function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatDateBR(dateStr: string): string {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat('pt-BR').format(d);
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

export function sanitizeId(text: string): string {
  return text
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .replace(/_{2,}/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120);
}

export function formatCPF(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  return digits
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
}

export function isValidCPF(cpf: string): boolean {
  const digits = cpf.replace(/\D/g, '');
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(digits[i]) * (10 - i);
  let rev = 11 - (sum % 11);
  if (rev >= 10) rev = 0;
  if (rev !== Number(digits[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) sum += Number(digits[i]) * (11 - i);
  rev = 11 - (sum % 11);
  if (rev >= 10) rev = 0;
  return rev === Number(digits[10]);
}

export function formatCEP(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  return digits.replace(/(\d{5})(\d)/, '$1-$2');
}

export function addDaysToDate(days: number, from = new Date()): Date {
  const result = new Date(from.getTime());
  result.setDate(result.getDate() + Math.ceil(days));
  return result;
}

/**
 * Converte dias úteis de processamento interno em dias corridos conservadores
 * (ex.: 2 dias úteis -> 3 dias corridos para cobrir fins de semana).
 */
export function businessDaysToConservativeCalendarDays(businessDays: number): number {
  if (businessDays <= 0) return 0;
  const fullWeeks = Math.floor(businessDays / 5);
  const rem = businessDays % 5;
  return fullWeeks * 7 + rem + (rem >= 3 ? 2 : 1);
}

export function calculateConservativeDelivery(params: {
  internalBusinessDays: number;
  supplierProcessingDays: number;
  supplierShippingMinDays: number;
  supplierShippingMaxDays: number;
  safetyMarginDays: number;
  maxAllowedDeliveryDays: number;
}): DeliveryCalculation {
  const internalCalendarDays = businessDaysToConservativeCalendarDays(params.internalBusinessDays);
  const hasValidRange =
    params.supplierShippingMinDays >= 1 &&
    params.supplierShippingMaxDays >= params.supplierShippingMinDays &&
    params.supplierProcessingDays >= 0;

  // Never promise the raw supplier minimum — add internal handling, processing, and a conservative cushion
  const minMargin = Math.max(2, Math.floor(params.safetyMarginDays * 0.5));
  const estimatedMinDays = Math.max(
    1,
    internalCalendarDays + params.supplierProcessingDays + params.supplierShippingMinDays + minMargin
  );
  const estimatedMaxDays = Math.max(
    estimatedMinDays,
    internalCalendarDays +
      params.supplierProcessingDays +
      params.supplierShippingMaxDays +
      params.safetyMarginDays
  );

  const exceedsLimit = estimatedMaxDays > params.maxAllowedDeliveryDays;
  const reliableDeadline = hasValidRange && !exceedsLimit;

  let autoPausedReason: string | undefined;
  if (!hasValidRange) {
    autoPausedReason = 'Fornecedor sem previsão de prazo confiável configurada.';
  } else if (exceedsLimit) {
    autoPausedReason = `Prazo máximo estimado (${estimatedMaxDays} dias) ultrapassa o limite permitido (${params.maxAllowedDeliveryDays} dias).`;
  }

  return {
    internalDays: params.internalBusinessDays,
    supplierProcessingDays: params.supplierProcessingDays,
    supplierShippingMinDays: params.supplierShippingMinDays,
    supplierShippingMaxDays: params.supplierShippingMaxDays,
    safetyMarginDays: params.safetyMarginDays,
    estimatedMinDays,
    estimatedMaxDays,
    reliableDeadline,
    ...(autoPausedReason ? { autoPausedReason } : {}),
  };
}

export interface ProfitBreakdown {
  baseCost: number;
  calculatedMinPrice: number;
  salePrice: number;
  paymentFeeAmount: number;
  estimatedProfit: number;
  actualMarginPercent: number;
  belowMinimum: boolean;
}

export function calculateProfitAndPrice(params: {
  purchaseCost: number;
  supplierShippingCost: number;
  estimatedTaxes: number;
  paymentFeePercent: number;
  operationalCost: number;
  desiredMarginPercent: number;
  salePrice?: number;
}): ProfitBreakdown {
  const baseCost =
    Number(params.purchaseCost || 0) +
    Number(params.supplierShippingCost || 0) +
    Number(params.estimatedTaxes || 0) +
    Number(params.operationalCost || 0);

  const feeRatio = Math.min(Math.max(Number(params.paymentFeePercent || 0), 0), 49) / 100;
  const marginRatio = Math.min(Math.max(Number(params.desiredMarginPercent || 0), 0), 85) / 100;

  // Formula: SalePrice * (1 - feeRatio - marginRatio) = baseCost
  const denominator = Math.max(0.05, 1 - feeRatio - marginRatio);
  const calculatedMinPrice = Math.ceil((baseCost / denominator) * 100) / 100;

  const effectivePrice =
    params.salePrice && params.salePrice > 0 ? Number(params.salePrice) : calculatedMinPrice;
  const paymentFeeAmount = Math.round(effectivePrice * feeRatio * 100) / 100;
  const estimatedProfit = Math.round((effectivePrice - baseCost - paymentFeeAmount) * 100) / 100;
  const actualMarginPercent =
    effectivePrice > 0 ? Math.round((estimatedProfit / effectivePrice) * 1000) / 10 : 0;

  return {
    baseCost: Math.round(baseCost * 100) / 100,
    calculatedMinPrice,
    salePrice: effectivePrice,
    paymentFeeAmount,
    estimatedProfit,
    actualMarginPercent,
    belowMinimum: effectivePrice < calculatedMinPrice,
  };
}

export function getDeadlineRisk(estimatedMaxDate: string, status: string): 'ok' | 'warning' | 'overdue' {
  if (['entregue', 'cancelado', 'reembolsado'].includes(status)) return 'ok';
  const max = new Date(estimatedMaxDate).getTime();
  if (Number.isNaN(max)) return 'ok';
  const diffDays = (max - Date.now()) / (1000 * 60 * 60 * 24);
  if (diffDays < 0 || status === 'atrasado') return 'overdue';
  if (diffDays <= 5) return 'warning';
  return 'ok';
}

export function generateOrderCode(): string {
  const now = new Date();
  const ym = `${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const rand = Math.random().toString(36).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  return `VRT-${ym}-${rand.padEnd(6, 'X')}`;
}

export async function computeTrackingLookupKey(orderCode: string, email: string): Promise<string> {
  const normalized = `${orderCode.trim().toUpperCase()}:${email.trim().toLowerCase()}`;
  const encoded = new TextEncoder().encode(normalized);
  const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function computeOrderShipping(subtotal: number, settings: StoreSettings): number {
  if (subtotal <= 0) return 0;
  if (settings.freeShippingThreshold > 0 && subtotal >= settings.freeShippingThreshold) return 0;
  return settings.flatShippingFee;
}

export function isValidSafeUrl(url: string): boolean {
  if (!url || url.includes('..')) return false;
  if (url.startsWith('/src/assets/') || url.startsWith('/assets/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
