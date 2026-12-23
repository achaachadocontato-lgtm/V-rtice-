export const BRAND_IMAGES = {
  hero: '/src/assets/images/hero_menswear_editorial_1797816662670.jpg',
  tailoring: '/src/assets/images/category_tailoring_1797816662103.jpg',
  casual: '/src/assets/images/category_casual_essentials_1797816662521.jpg',
  outerwear: '/src/assets/images/category_outerwear_knit_1797816662866.jpg',
  footwear: '/src/assets/images/category_footwear_1797816662487.jpg',
  accessories: '/src/assets/images/category_accessories_1797816663846.jpg',
} as const;

export const ADMIN_EMAIL = 'achaachadocontato@gmail.com';

export const PRODUCT_CATEGORIES = [
  'Camisetas masculinas',
  'Camisas sociais',
  'Camisas casuais',
  'Calças jeans',
  'Calças sociais',
  'Calças cargo',
  'Bermudas',
  'Jaquetas e moletons',
  'Tênis masculinos',
  'Sapatos',
  'Relógios',
  'Óculos',
  'Carteiras',
  'Cintos',
  'Acessórios masculinos',
] as const;

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export const ORDER_STATUS_LIST = [
  'aguardando_pagamento',
  'pagamento_aprovado',
  'aguardando_compra_fornecedor',
  'produto_comprado',
  'em_preparacao',
  'enviado',
  'em_transito',
  'saiu_para_entrega',
  'entregue',
  'atrasado',
  'cancelado',
  'reembolso_solicitado',
  'reembolsado',
] as const;

export type OrderStatus = (typeof ORDER_STATUS_LIST)[number];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  aguardando_pagamento: 'Aguardando pagamento',
  pagamento_aprovado: 'Pagamento aprovado',
  aguardando_compra_fornecedor: 'Aguardando compra do fornecedor',
  produto_comprado: 'Produto comprado',
  em_preparacao: 'Em preparação',
  enviado: 'Enviado',
  em_transito: 'Em trânsito',
  saiu_para_entrega: 'Saiu para entrega',
  entregue: 'Entregue',
  atrasado: 'Atrasado',
  cancelado: 'Cancelado',
  reembolso_solicitado: 'Reembolso solicitado',
  reembolsado: 'Reembolsado',
};

export const ORDER_STATUS_TONES: Record<OrderStatus, string> = {
  aguardando_pagamento: 'text-amber-800',
  pagamento_aprovado: 'text-emerald-800',
  aguardando_compra_fornecedor: 'text-amber-900',
  produto_comprado: 'text-sky-900',
  em_preparacao: 'text-sky-800',
  enviado: 'text-indigo-900',
  em_transito: 'text-indigo-800',
  saiu_para_entrega: 'text-emerald-800',
  entregue: 'text-emerald-900',
  atrasado: 'text-red-800',
  cancelado: 'text-zinc-600',
  reembolso_solicitado: 'text-red-800',
  reembolsado: 'text-zinc-700',
};

export const SUPPORTED_CURRENCIES = ['GBP', 'EUR', 'USD', 'BRL', 'CAD', 'AUD'] as const;
export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

export const CURRENCY_LABELS: Record<SupportedCurrency, string> = {
  GBP: 'GBP (£)',
  EUR: 'EUR (€)',
  USD: 'USD ($)',
  BRL: 'BRL (R$)',
  CAD: 'CAD ($)',
  AUD: 'AUD ($)',
};

export type PaymentMethod = 'pix_cora' | 'boleto_cora' | 'cartao_gateway' | 'stripe_internacional';
export type PaymentStatus = 'pending' | 'paid' | 'refused' | 'cancelled' | 'refund_requested' | 'refunded';

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  pix_cora: 'Pix (Cora)',
  boleto_cora: 'Boleto bancário (Cora)',
  cartao_gateway: 'Cartão de crédito (Gateway)',
  stripe_internacional: 'Internacional (Stripe → BRL)',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: 'Pendente',
  paid: 'Confirmado',
  refused: 'Recusado',
  cancelled: 'Cancelado',
  refund_requested: 'Reembolso solicitado',
  refunded: 'Reembolsado',
};

export interface StoreSettings {
  storeName: string;
  legalName?: string;
  cnpj?: string;
  supportEmail?: string;
  supportPhone?: string;
  businessAddress?: string;
  internalHandlingBusinessDays: number;
  safetyMarginDays: number;
  maxAllowedDeliveryDays: number;
  flatShippingFee: number;
  freeShippingThreshold: number;
  defaultPaymentFeePercent?: number;
  defaultOperationalCost?: number;
  promoBannerEnabled?: boolean;
  promoBannerLabel?: string;
  promoBannerEndsAt?: string;
  updatedAt?: unknown;
}

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  storeName: 'VÉRTICE',
  legalName: '',
  cnpj: '',
  supportEmail: 'achaachadocontato@gmail.com',
  supportPhone: '',
  businessAddress: '',
  internalHandlingBusinessDays: 2,
  safetyMarginDays: 7,
  maxAllowedDeliveryDays: 45,
  flatShippingFee: 29.9,
  freeShippingThreshold: 399,
  defaultPaymentFeePercent: 2.5,
  defaultOperationalCost: 8,
  promoBannerEnabled: true,
  promoBannerLabel: 'WAREHOUSE CLEARANCE | UP TO 80% OFF ENDS IN:',
  promoBannerEndsAt: '',
};

export interface Supplier {
  id: string;
  name: string;
  platform: 'AliExpress' | 'Temu' | 'Fornecedor Nacional' | 'Outro';
  storeUrl?: string;
  authorized: boolean;
  status: 'ativo' | 'pausado' | 'bloqueado';
  defaultProcessingDays: number;
  defaultShippingMinDays: number;
  defaultShippingMaxDays: number;
  shippingMethod?: string;
  notes?: string;
  lastVerifiedAt?: unknown;
  updatedAt?: unknown;
}

export interface DeliveryCalculation {
  internalDays: number;
  supplierProcessingDays: number;
  supplierShippingMinDays: number;
  supplierShippingMaxDays: number;
  safetyMarginDays: number;
  estimatedMinDays: number;
  estimatedMaxDays: number;
  reliableDeadline: boolean;
  autoPausedReason?: string;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  images: string[];
  sizes: string[];
  colors: string[];
  salePrice: number;
  compareAtPrice?: number;
  available: boolean;
  published: boolean;
  featured?: boolean;
  isNew?: boolean;
  isBestSeller?: boolean;
  supplierAuthorized: boolean;
  supplierStatus: 'ativo' | 'pausado' | 'bloqueado';
  deliveryCalc: DeliveryCalculation;
  careAndReturns?: string;
  isDemo?: boolean;
  pricePending?: boolean;
  deliveryPending?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductCost {
  productId: string;
  supplierId: string;
  supplierName: string;
  supplierUrl: string;
  purchaseCost: number;
  supplierShippingCost: number;
  estimatedTaxes: number;
  paymentFeePercent: number;
  operationalCost: number;
  desiredMarginPercent: number;
  calculatedMinPrice: number;
  estimatedProfit: number;
  lastPriceUpdateAt?: unknown;
  notes?: string;
  updatedAt?: unknown;
}

export interface Coupon {
  code: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minOrderValue: number;
  maxUses?: number;
  usedCount: number;
  active: boolean;
  expiresAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  email: string;
  fullName: string;
  cpf?: string;
  phone?: string;
  role: 'customer';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CustomerAddress {
  id: string;
  label?: string;
  cep: string;
  street: string;
  number: string;
  complement?: string;
  neighborhood: string;
  city: string;
  state: string;
  isDefault?: boolean;
  updatedAt?: unknown;
}

export interface OrderItem {
  productId: string;
  productName: string;
  image?: string;
  size: string;
  color: string;
  quantity: number;
  unitPrice: number;
  estimatedMinDays: number;
  estimatedMaxDays: number;
}

export interface Order {
  id: string;
  orderCode: string;
  lookupKey: string;
  customerUid: string;
  customer: {
    fullName: string;
    cpf: string;
    email: string;
    phone: string;
  };
  shippingAddress: {
    cep: string;
    street: string;
    number: string;
    complement?: string;
    neighborhood: string;
    city: string;
    state: string;
  };
  items: OrderItem[];
  subtotal: number;
  discount: number;
  couponCode?: string;
  shippingFee: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentProviderId?: string;
  installments?: number;
  currency?: SupportedCurrency;
  foreignAmount?: number;
  fxRateUsed?: number;
  shippingCountry?: string;
  status: OrderStatus;
  trackingCode?: string;
  shippingCarrier?: string;
  supplierPurchaseConfirmed?: boolean;
  supplierOrderNumber?: string;
  estimatedMinDays: number;
  estimatedMaxDays: number;
  estimatedMinDate: string;
  estimatedMaxDate: string;
  estimatedProfit?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderHistoryEvent {
  id: string;
  status: string;
  note: string;
  actorUid: string;
  actorRole: 'customer' | 'admin' | 'system';
  isInternal: boolean;
  createdAt?: unknown;
}

export interface TrackingSummary {
  orderCode: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  trackingCode?: string;
  shippingCarrier?: string;
  estimatedMinDate: string;
  estimatedMaxDate: string;
  itemCount: number;
  updatedAt?: unknown;
}

export interface SupportRequest {
  id: string;
  orderId: string;
  orderCode: string;
  customerUid: string;
  type: 'troca' | 'devolucao' | 'reembolso' | 'cancelamento';
  reason: string;
  status: 'aberta' | 'em_analise' | 'aprovada' | 'recusada' | 'concluida';
  adminResponse?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Review {
  id: string;
  productId: string;
  orderId: string;
  customerUid: string;
  customerName: string;
  rating: number;
  comment: string;
  approved: boolean;
  createdAt?: unknown;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  level: 'info' | 'warning' | 'error';
  createdAt?: unknown;
}

export interface CartItem {
  productId: string;
  productName: string;
  image: string;
  size: string;
  color: string;
  quantity: number;
  unitPrice: number;
  estimatedMinDays: number;
  estimatedMaxDays: number;
}
