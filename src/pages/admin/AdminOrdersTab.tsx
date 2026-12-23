import { useState } from 'react';
import { RefreshCw, History } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { formatBRL, formatDateBR, getDeadlineRisk } from '../../lib/calculations';
import { listOrderHistory, updateOrderAdmin } from '../../lib/storeService';
import {
  ORDER_STATUS_LABELS,
  ORDER_STATUS_LIST,
  Order,
  OrderHistoryEvent,
  OrderStatus,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../../types/store';

interface AdminOrdersTabProps {
  orders: Order[];
  adminUid: string;
  onRefresh: () => Promise<void>;
}

export function AdminOrdersTab({ orders, adminUid, onRefresh }: AdminOrdersTabProps) {
  const { getIdToken } = useAuth();
  const [filterStatus, setFilterStatus] = useState<string>('todos');
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [nextStatus, setNextStatus] = useState<OrderStatus>('aguardando_pagamento');
  const [trackingCode, setTrackingCode] = useState('');
  const [carrier, setCarrier] = useState('');
  const [supplierOrderNumber, setSupplierOrderNumber] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [historyEvents, setHistoryEvents] = useState<OrderHistoryEvent[]>([]);
  const [feedback, setFeedback] = useState('');
  const [verifyingCode, setVerifyingCode] = useState<string | null>(null);

  const visibleOrders = orders.filter((o) =>
    filterStatus === 'todos' ? true : o.status === filterStatus
  );

  const openEditor = async (order: Order) => {
    setEditingOrder(order);
    setNextStatus(order.status);
    setTrackingCode(order.trackingCode ?? '');
    setCarrier(order.shippingCarrier ?? '');
    setSupplierOrderNumber(order.supplierOrderNumber ?? '');
    setStatusNote('');
    setFeedback('');
    const hist = await listOrderHistory(order.id, true);
    setHistoryEvents(hist);
  };

  const handleSaveOrderUpdate = async () => {
    if (!editingOrder) return;
    // Enforce Rule #9: Never mark shipped without tracking code!
    if (
      ['enviado', 'em_transito', 'saiu_para_entrega'].includes(nextStatus) &&
      !trackingCode.trim()
    ) {
      setFeedback('Não é permitido marcar pedido como Enviado sem informar um código de rastreamento válido.');
      return;
    }

    await updateOrderAdmin(
      editingOrder,
      {
        status: nextStatus,
        trackingCode: trackingCode.trim() || undefined,
        shippingCarrier: carrier.trim() || undefined,
        supplierOrderNumber: supplierOrderNumber.trim() || undefined,
        supplierPurchaseConfirmed: Boolean(
          editingOrder.supplierPurchaseConfirmed || supplierOrderNumber.trim()
        ),
      },
      statusNote.trim() || `Status atualizado para ${ORDER_STATUS_LABELS[nextStatus]}.`,
      adminUid,
      false
    );
    setFeedback('Pedido atualizado e registrado no histórico.');
    await onRefresh();
    const hist = await listOrderHistory(editingOrder.id, true);
    setHistoryEvents(hist);
  };

  const handleVerifyPaymentOnServer = async (order: Order) => {
    setVerifyingCode(order.orderCode);
    setFeedback('');
    try {
      const token = await getIdToken();
      const authHeaders: Record<string, string> = token
        ? { Authorization: `Bearer ${token}` }
        : {};

      if (order.paymentMethod === 'stripe_internacional' && order.paymentProviderId) {
        const res = await fetch(
          `/api/payments/verify-international/${encodeURIComponent(order.paymentProviderId)}`,
          { headers: authHeaders }
        );
        const data = (await res.json()) as {
          verifiedStatus?: string;
          session?: { id: string; status: string; paymentStatus: string; currency: string };
          message?: string;
        };
        if (!res.ok) {
          setFeedback(data.message || 'Não foi possível verificar a sessão Stripe.');
          return;
        }
        if (data.verifiedStatus === 'paid' && data.session) {
          await updateOrderAdmin(
            order,
            {
              paymentStatus: 'paid',
              paymentProviderId: data.session.id,
              status: 'aguardando_compra_fornecedor',
            },
            `Pagamento internacional confirmado na Stripe (${data.session.currency}). Pedido enviado para compra do fornecedor.`,
            adminUid,
            false
          );
          setFeedback(`Pagamento internacional confirmado na Stripe para ${order.orderCode}!`);
          await onRefresh();
        } else {
          setFeedback(
            `Status atual na Stripe: ${data.session?.status || 'open'} / ${data.session?.paymentStatus || 'unpaid'}.`
          );
        }
        return;
      }

      const res = await fetch(`/api/payments/verify/${encodeURIComponent(order.orderCode)}`, {
        headers: authHeaders,
      });
      const data = (await res.json()) as {
        found?: boolean;
        transaction?: { verifiedStatus: string; providerInvoiceId: string; rawProviderStatus?: string };
        message?: string;
      };
      if (!res.ok) {
        setFeedback(data.message || 'Não foi possível verificar o pagamento no servidor.');
        return;
      }
      if (data.found && data.transaction?.verifiedStatus === 'paid') {
        await updateOrderAdmin(
          order,
          {
            paymentStatus: 'paid',
            paymentProviderId: data.transaction.providerInvoiceId,
            status: 'aguardando_compra_fornecedor',
          },
          `Pagamento confirmado pelo servidor (${data.transaction.rawProviderStatus || 'PAID'}). Pedido enviado para fila de compra do fornecedor.`,
          adminUid,
          false
        );
        setFeedback(`Pagamento confirmado na Cora para ${order.orderCode}!`);
        await onRefresh();
      } else {
        setFeedback(
          data.message ||
            `Status atual verificado no servidor: ${data.transaction?.rawProviderStatus || 'pendente'}.`
        );
      }
    } finally {
      setVerifyingCode(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E4E4E0]">
        <div>
          <p className="text-xs tracking-[0.16em] uppercase text-[#9A7B3C] mb-1">Gestão</p>
          <h1 className="font-serif text-3xl text-[#111111]">Todos os pedidos ({orders.length})</h1>
        </div>
        <select
          aria-label="Filtrar pedidos por status"
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="px-3 py-2 bg-white border border-[#E4E4E0] text-xs"
        >
          <option value="todos">Todos os status</option>
          {ORDER_STATUS_LIST.map((s) => (
            <option key={s} value={s}>
              {ORDER_STATUS_LABELS[s]}
            </option>
          ))}
        </select>
      </div>

      {feedback && (
        <p className="text-xs border border-[#E4E4E0] bg-white p-3 text-[#111111]">{feedback}</p>
      )}

      <div className="bg-white border border-[#E4E4E0] overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#E4E4E0] bg-[#FAFAFA] text-zinc-500 uppercase tracking-wider">
              <th className="py-3 px-4">Pedido</th>
              <th className="py-3 px-4">Cliente</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4">Pagamento</th>
              <th className="py-3 px-4">Prazo máx.</th>
              <th className="py-3 px-4 text-right">Total</th>
              <th className="py-3 px-4 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F2F2EF]">
            {visibleOrders.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-zinc-500">
                  Nenhum pedido encontrado neste filtro.
                </td>
              </tr>
            ) : (
              visibleOrders.map((order) => {
                const risk = getDeadlineRisk(order.estimatedMaxDate, order.status);
                return (
                  <tr key={order.id} className="hover:bg-[#FAFAFA]">
                    <td className="py-3 px-4 font-mono font-medium text-[#111111]">
                      {order.orderCode}
                    </td>
                    <td className="py-3 px-4 text-zinc-700">
                      {order.customer.fullName}
                    </td>
                    <td className="py-3 px-4">
                      {ORDER_STATUS_LABELS[order.status]}
                    </td>
                    <td className="py-3 px-4 text-zinc-600">
                      {PAYMENT_STATUS_LABELS[order.paymentStatus]} · {PAYMENT_METHOD_LABELS[order.paymentMethod]}
                    </td>
                    <td
                      className={`py-3 px-4 font-mono tabular-nums ${
                        risk === 'overdue'
                          ? 'text-red-700 font-semibold'
                          : risk === 'warning'
                            ? 'text-amber-800'
                            : 'text-zinc-600'
                      }`}
                    >
                      {formatDateBR(order.estimatedMaxDate)}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-[#111111]">
                      <div>{formatBRL(order.total)}</div>
                      {order.currency && order.currency !== 'BRL' && order.foreignAmount && (
                        <div className="text-[10px] text-zinc-500">
                          {order.foreignAmount.toFixed(2)} {order.currency}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      {order.paymentStatus === 'pending' && (
                        <button
                          type="button"
                          onClick={() => void handleVerifyPaymentOnServer(order)}
                          disabled={verifyingCode === order.orderCode}
                          className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#E4E4E0] hover:border-[#111111] cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Verificar</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void openEditor(order)}
                        className="px-2.5 py-1 bg-[#111111] text-white cursor-pointer"
                      >
                        Gerenciar
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Order detail editor */}
      {editingOrder && (
        <div className="bg-white border border-[#111111] p-6 space-y-5">
          <div className="flex justify-between items-start pb-3 border-b border-[#E4E4E0]">
            <div>
              <h2 className="font-mono text-lg font-semibold text-[#111111]">
                {editingOrder.orderCode}
              </h2>
              <p className="text-xs text-zinc-600 mt-0.5">
                {editingOrder.customer.fullName} · CPF <span className="font-mono">{editingOrder.customer.cpf}</span> · {editingOrder.customer.email} · {editingOrder.customer.phone}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditingOrder(null)}
              className="text-xs text-zinc-500 hover:text-[#111111] cursor-pointer"
            >
              Fechar
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-[#FAFAFA] border border-[#E4E4E0] p-4 text-xs text-zinc-700">
            <div className="space-y-1">
              <p className="font-semibold text-[#111111]">Endereço completo de entrega</p>
              <p>
                {editingOrder.shippingAddress.street}, {editingOrder.shippingAddress.number}
                {editingOrder.shippingAddress.complement ? ` · ${editingOrder.shippingAddress.complement}` : ''}
              </p>
              <p>
                {editingOrder.shippingAddress.neighborhood} — {editingOrder.shippingAddress.city}/{editingOrder.shippingAddress.state}
              </p>
              <p className="font-mono">
                {editingOrder.shippingCountry && editingOrder.shippingCountry !== 'BR'
                  ? `Postal ${editingOrder.shippingAddress.cep} · ${editingOrder.shippingCountry}`
                  : `CEP ${editingOrder.shippingAddress.cep}`}
              </p>
              {editingOrder.currency && editingOrder.currency !== 'BRL' && (
                <p className="font-mono text-[#9A7B3C]">
                  Cobrança: {editingOrder.foreignAmount?.toFixed(2)} {editingOrder.currency} (taxa {editingOrder.fxRateUsed?.toFixed(4)}) → liquidação em BRL
                </p>
              )}
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-[#111111]">Itens do pedido ({editingOrder.items.length})</p>
              {editingOrder.items.map((it, idx) => (
                <p key={idx}>
                  {it.quantity}x {it.productName} ({it.size} · {it.color}) —{' '}
                  <span className="font-mono">{formatBRL(it.unitPrice * it.quantity)}</span>
                </p>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs text-zinc-600 mb-1">Status do pedido</label>
              <select
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value as OrderStatus)}
                className="w-full px-3 py-2 border border-[#E4E4E0] text-xs bg-white"
              >
                {ORDER_STATUS_LIST.map((s) => (
                  <option key={s} value={s}>
                    {ORDER_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-zinc-600 mb-1">Nº pedido fornecedor</label>
              <input
                value={supplierOrderNumber}
                onChange={(e) => setSupplierOrderNumber(e.target.value)}
                className="w-full px-3 py-2 border border-[#E4E4E0] text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-600 mb-1">Código de rastreamento</label>
              <input
                value={trackingCode}
                onChange={(e) => setTrackingCode(e.target.value)}
                className="w-full px-3 py-2 border border-[#E4E4E0] text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-600 mb-1">Transportadora</label>
              <input
                value={carrier}
                onChange={(e) => setCarrier(e.target.value)}
                className="w-full px-3 py-2 border border-[#E4E4E0] text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-zinc-600 mb-1">Observação para o histórico / cliente</label>
            <input
              value={statusNote}
              onChange={(e) => setStatusNote(e.target.value)}
              placeholder="Ex.: Pedido postado na unidade internacional com código atualizado."
              className="w-full px-3 py-2 border border-[#E4E4E0] text-xs"
            />
          </div>

          <button
            type="button"
            onClick={() => void handleSaveOrderUpdate()}
            className="px-5 py-2.5 bg-[#111111] text-white text-xs font-medium uppercase tracking-wider cursor-pointer"
          >
            Salvar atualização
          </button>

          {/* Timeline */}
          <div className="pt-4 border-t border-[#E4E4E0] space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#111111] inline-flex items-center gap-1.5">
              <History className="w-3.5 h-3.5 text-[#9A7B3C]" />
              <span>Registro de alterações</span>
            </h3>
            {historyEvents.length === 0 ? (
              <p className="text-xs text-zinc-500">Sem eventos registrados.</p>
            ) : (
              historyEvents.map((ev) => (
                <p key={ev.id} className="text-xs text-zinc-600">
                  <strong className="text-[#111111]">
                    {ORDER_STATUS_LABELS[ev.status as OrderStatus] || ev.status}
                  </strong>{' '}
                  — {ev.note}
                </p>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
