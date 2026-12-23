export interface CardGatewayStatus {
  configured: boolean;
  provider: string | null;
  hasAccessToken: boolean;
  hasPublicKey: boolean;
  hasWebhookSecret: boolean;
  missingVars: string[];
  webhookEndpointPath: string;
  settlementNote: string;
}

export function getCardGatewayStatus(): CardGatewayStatus {
  const provider = process.env.CARD_GATEWAY_PROVIDER?.trim() || null;
  const hasAccessToken = Boolean(process.env.CARD_GATEWAY_ACCESS_TOKEN?.trim());
  const hasPublicKey = Boolean(process.env.CARD_GATEWAY_PUBLIC_KEY?.trim());
  const hasWebhookSecret = Boolean(process.env.CARD_GATEWAY_WEBHOOK_SECRET?.trim());

  const missingVars: string[] = [];
  if (!provider) missingVars.push('CARD_GATEWAY_PROVIDER');
  if (!hasAccessToken) missingVars.push('CARD_GATEWAY_ACCESS_TOKEN');
  if (!hasWebhookSecret) missingVars.push('CARD_GATEWAY_WEBHOOK_SECRET');

  return {
    configured: Boolean(provider && hasAccessToken && hasWebhookSecret),
    provider,
    hasAccessToken,
    hasPublicKey,
    hasWebhookSecret,
    missingVars,
    webhookEndpointPath: '/api/webhooks/card',
    settlementNote:
      'A API direta da Cora suporta Pix e Boleto (payment_forms: PIX e BANK_SLIP). Para cartão de crédito e parcelamento, conecte um gateway compatível aprovado (ex.: Mercado Pago, Asaas ou Pagar.me) com liquidação na sua conta PJ Cora.',
  };
}
