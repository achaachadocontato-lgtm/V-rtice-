import { OrderStatus, PaymentMethod, PaymentStatus } from '../types/store';

/**
 * Display labels in British English (en-GB) for internal Firestore keys,
 * keeping the database schema and Portuguese admin console 100% compatible.
 */
export const CATEGORY_LABELS_EN: Record<string, string> = {
  Todas: 'All Categories',
  'Camisetas masculinas': 'T-Shirts',
  'Camisas sociais': 'Formal Shirts',
  'Camisas casuais': 'Casual Shirts',
  'Calças jeans': 'Jeans',
  'Calças sociais': 'Tailored Trousers',
  'Calças cargo': 'Cargo Trousers',
  Bermudas: 'Shorts',
  'Jaquetas e moletons': 'Jackets & Sweatshirts',
  'Tênis masculinos': 'Trainers',
  Sapatos: 'Dress Shoes',
  Relógios: 'Watches',
  Óculos: 'Sunglasses',
  Carteiras: 'Wallets',
  Cintos: 'Belts',
  'Acessórios masculinos': 'Accessories',
};

export function getCategoryLabelEN(category: string): string {
  return CATEGORY_LABELS_EN[category] || category;
}

export const ORDER_STATUS_LABELS_EN: Record<OrderStatus, string> = {
  aguardando_pagamento: 'Awaiting payment',
  pagamento_aprovado: 'Payment confirmed',
  aguardando_compra_fornecedor: 'Preparing supplier order',
  produto_comprado: 'Ordered from supplier',
  em_preparacao: 'Being prepared',
  enviado: 'Dispatched',
  em_transito: 'In transit',
  saiu_para_entrega: 'Out for delivery',
  entregue: 'Delivered',
  atrasado: 'Delayed',
  cancelado: 'Cancelled',
  reembolso_solicitado: 'Refund requested',
  reembolsado: 'Refunded',
};

export const PAYMENT_STATUS_LABELS_EN: Record<PaymentStatus, string> = {
  pending: 'Pending',
  paid: 'Confirmed',
  refused: 'Declined',
  cancelled: 'Cancelled',
  refund_requested: 'Refund requested',
  refunded: 'Refunded',
};

export const PAYMENT_METHOD_LABELS_EN: Record<PaymentMethod, string> = {
  stripe_internacional: 'Card / Digital Wallet (Stripe)',
  pix_cora: 'Pix (Brazil only)',
  boleto_cora: 'Bank Slip (Brazil only)',
  cartao_gateway: 'Card Instalments (Brazil only)',
};

export function formatDateUK(dateStr: string): string {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}
