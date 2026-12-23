import { useState } from 'react';
import { ExternalLink, CheckSquare } from 'lucide-react';
import { formatBRL, formatDateBR, isValidSafeUrl } from '../../lib/calculations';
import { updateOrderAdmin } from '../../lib/storeService';
import { Order, ProductCost, ORDER_STATUS_LABELS } from '../../types/store';

interface AdminPendingPurchaseTabProps {
  orders: Order[];
  productCosts: Record<string, ProductCost>;
  adminUid: string;
  onRefresh: () => Promise<void>;
}

export function AdminPendingPurchaseTab({
  orders,
  productCosts,
  adminUid,
  onRefresh,
}: AdminPendingPurchaseTabProps) {
  const [supplierOrderNum, setSupplierOrderNum] = useState<Record<string, string>>({});
  const [trackingMap, setTrackingMap] = useState<Record<string, string>>({});
  const [carrierMap, setCarrierMap] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');

  const pendingOrders = orders.filter(
    (o) =>
      o.paymentStatus === 'paid' &&
      (!o.supplierPurchaseConfirmed ||
        ['pagamento_aprovado', 'aguardando_compra_fornecedor'].includes(o.status))
  );

  const handleMarkPurchased = async (order: Order) => {
    const supOrder = (supplierOrderNum[order.id] ?? '').trim();
    if (!supOrder) {
      setFeedback('Informe o número do pedido no fornecedor antes de confirmar a compra.');
      return;
    }
    setBusyId(order.id);
    setFeedback('');
    try {
      const tracking = (trackingMap[order.id] ?? '').trim();
      const carrier = (carrierMap[order.id] ?? '').trim();
      const estimatedProfit = order.items.reduce((sum, it) => {
        const c = productCosts[it.productId];
        return sum + (c ? c.estimatedProfit * it.quantity : 0);
      }, 0);

      await updateOrderAdmin(
        order,
        {
          supplierPurchaseConfirmed: true,
          supplierOrderNumber: supOrder,
          status: tracking ? 'enviado' : 'produto_comprado',
          ...(tracking ? { trackingCode: tracking } : {}),
          ...(carrier ? { shippingCarrier: carrier } : {}),
          estimatedProfit: Math.round((estimatedProfit - order.discount) * 100) / 100,
        },
        tracking
          ? `Produto comprado no fornecedor (pedido ${supOrder}) e enviado com rastreio ${tracking}.`
          : `Produto comprado manualmente no fornecedor. Número do pedido: ${supOrder}.`,
        adminUid,
        false
      );
      setFeedback(`Pedido ${order.orderCode} atualizado com sucesso.`);
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-[#E4E4E0]">
        <p className="text-xs tracking-[0.16em] uppercase text-[#9A7B3C] mb-1">
          Operação dropshipping manual
        </p>
        <h1 className="font-serif text-3xl text-[#111111]">
          Pedidos pendentes de compra ({pendingOrders.length})
        </h1>
        <p className="text-xs text-zinc-600 mt-1">
          Apenas pedidos com pagamento confirmado no servidor aparecem aqui. Nenhuma compra é
          realizada automaticamente sem sua ação.
        </p>
      </div>

      {feedback && (
        <p className="text-xs border border-[#E4E4E0] bg-white p-3 text-[#111111]">{feedback}</p>
      )}

      {pendingOrders.length === 0 ? (
        <div className="bg-white border border-[#E4E4E0] p-14 text-center">
          <p className="font-serif text-2xl text-[#111111] mb-2">
            Fila de compras vazia
          </p>
          <p className="text-sm text-zinc-500 max-w-md mx-auto">
            Assim que um pagamento for confirmado pelo servidor (Cora / Gateway), o pedido aparecerá
            automaticamente aqui para você comprar no fornecedor.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {pendingOrders.map((order) => (
            <div key={order.id} className="bg-white border border-[#E4E4E0] p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#F2F2EF]">
                <div>
                  <p className="text-xs font-medium text-amber-800 uppercase tracking-wider mb-1">
                    Pagamento aprovado — Aguardando compra do fornecedor
                  </p>
                  <h2 className="font-mono text-lg font-semibold text-[#111111]">
                    {order.orderCode}
                  </h2>
                  <p className="text-xs text-zinc-500 mt-1">
                    Status: {ORDER_STATUS_LABELS[order.status]} · Prazo máximo cliente:{' '}
                    <span className="font-mono">{formatDateBR(order.estimatedMaxDate)}</span>
                  </p>
                </div>
                <div className="text-right text-sm">
                  <p className="font-mono tabular-nums font-semibold text-[#111111]">
                    {formatBRL(order.total)}
                  </p>
                  <p className="text-xs text-zinc-500 mt-1">
                    {order.customer.fullName} · {order.shippingAddress.city}/{order.shippingAddress.state}
                  </p>
                </div>
              </div>

              {/* Shipping destination copy box */}
              <div className="bg-[#FAFAFA] border border-[#E4E4E0] p-4 text-xs text-zinc-700 space-y-1">
                <p className="font-semibold text-[#111111]">Endereço para enviar ao fornecedor:</p>
                <p>
                  {order.customer.fullName} · CPF {order.customer.cpf} · Tel {order.customer.phone}
                </p>
                <p>
                  {order.shippingAddress.street}, {order.shippingAddress.number}{' '}
                  {order.shippingAddress.complement ? `· ${order.shippingAddress.complement}` : ''} —{' '}
                  {order.shippingAddress.neighborhood}, {order.shippingAddress.city}/{order.shippingAddress.state} · CEP {order.shippingAddress.cep}
                </p>
              </div>

              {/* Items with direct COMPRAR NO FORNECEDOR button */}
              <div className="divide-y divide-[#F2F2EF]">
                {order.items.map((item, idx) => {
                  const costInfo = productCosts[item.productId];
                  const safeUrl =
                    costInfo?.supplierUrl && isValidSafeUrl(costInfo.supplierUrl)
                      ? costInfo.supplierUrl
                      : null;
                  return (
                    <div key={idx} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-sm">
                        <p className="font-medium text-[#111111]">
                          {item.quantity}x {item.productName}
                        </p>
                        <p className="text-xs text-zinc-500">
                          Tamanho: {item.size} · Cor: {item.color}
                          {costInfo ? ` · Fornecedor: ${costInfo.supplierName} · Custo unit.: ${formatBRL(costInfo.purchaseCost)}` : ''}
                        </p>
                      </div>
                      {safeUrl ? (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#111111] text-white text-xs font-semibold uppercase tracking-wider hover:bg-zinc-800 transition-colors whitespace-nowrap"
                        >
                          <span>Comprar no fornecedor</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      ) : (
                        <span className="text-xs text-red-700">Link do fornecedor não cadastrado</span>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Confirm manual purchase form */}
              <div className="pt-4 border-t border-[#E4E4E0] grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
                <div>
                  <label className="block text-xs text-zinc-600 mb-1">Nº pedido fornecedor *</label>
                  <input
                    type="text"
                    placeholder="Ex.: ALI-81239910"
                    value={supplierOrderNum[order.id] ?? ''}
                    onChange={(e) =>
                      setSupplierOrderNum((prev) => ({ ...prev, [order.id]: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-[#E4E4E0] text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-600 mb-1">Rastreamento (opcional agora)</label>
                  <input
                    type="text"
                    placeholder="Ex.: NM123456789BR"
                    value={trackingMap[order.id] ?? ''}
                    onChange={(e) =>
                      setTrackingMap((prev) => ({ ...prev, [order.id]: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-[#E4E4E0] text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-600 mb-1">Transportadora</label>
                  <input
                    type="text"
                    placeholder="Ex.: Correios / Cainiao"
                    value={carrierMap[order.id] ?? ''}
                    onChange={(e) =>
                      setCarrierMap((prev) => ({ ...prev, [order.id]: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-[#E4E4E0] text-xs"
                  />
                </div>
                <button
                  type="button"
                  disabled={busyId === order.id}
                  onClick={() => void handleMarkPurchased(order)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#9A7B3C] text-white text-xs font-semibold uppercase tracking-wider hover:bg-[#82662f] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <CheckSquare className="w-3.5 h-3.5" />
                  <span>{busyId === order.id ? 'Salvando...' : 'Marcar como comprado'}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
