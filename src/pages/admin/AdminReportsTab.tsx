import { Download } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatBRL, formatDateBR } from '../../lib/calculations';
import {
  ORDER_STATUS_LABELS,
  Order,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  ProductCost,
} from '../../types/store';

interface AdminReportsTabProps {
  orders: Order[];
  productCosts: Record<string, ProductCost>;
}

export function AdminReportsTab({ orders, productCosts }: AdminReportsTabProps) {
  const paidOrders = orders.filter((o) => o.paymentStatus === 'paid');
  const refundedOrders = orders.filter((o) =>
    ['refunded', 'refund_requested'].includes(o.paymentStatus)
  );
  const cancelledOrders = orders.filter((o) => o.paymentStatus === 'cancelled');

  const grossRevenue = paidOrders.reduce((s, o) => s + o.total, 0);
  const totalDiscounts = paidOrders.reduce((s, o) => s + o.discount, 0);
  const totalShippingCollected = paidOrders.reduce((s, o) => s + o.shippingFee, 0);
  const totalRefunded = refundedOrders.reduce((s, o) => s + o.total, 0);
  const avgTicket = paidOrders.length > 0 ? grossRevenue / paidOrders.length : 0;

  let estimatedSupplierCost = 0;
  let estimatedTaxesAndOps = 0;
  let estimatedPaymentFees = 0;

  for (const order of paidOrders) {
    for (const item of order.items) {
      const c = productCosts[item.productId];
      if (c) {
        estimatedSupplierCost += (c.purchaseCost + c.supplierShippingCost) * item.quantity;
        estimatedTaxesAndOps += (c.estimatedTaxes + c.operationalCost) * item.quantity;
        estimatedPaymentFees += item.unitPrice * item.quantity * (c.paymentFeePercent / 100);
      }
    }
  }

  const estimatedNetProfit =
    grossRevenue -
    totalShippingCollected -
    estimatedSupplierCost -
    estimatedTaxesAndOps -
    estimatedPaymentFees;

  const avgMargin =
    grossRevenue > 0 ? (estimatedNetProfit / grossRevenue) * 100 : 0;

  // Payment method distribution
  const byMethod = [
    {
      metodo: 'Pix Cora',
      valor: paidOrders
        .filter((o) => o.paymentMethod === 'pix_cora')
        .reduce((s, o) => s + o.total, 0),
    },
    {
      metodo: 'Boleto Cora',
      valor: paidOrders
        .filter((o) => o.paymentMethod === 'boleto_cora')
        .reduce((s, o) => s + o.total, 0),
    },
    {
      metodo: 'Cartão',
      valor: paidOrders
        .filter((o) => o.paymentMethod === 'cartao_gateway')
        .reduce((s, o) => s + o.total, 0),
    },
  ];

  const handleExportCsv = () => {
    const headers = [
      'Codigo',
      'Status',
      'Pagamento',
      'Metodo',
      'Cliente',
      'CPF',
      'Email',
      'Cidade',
      'UF',
      'Subtotal',
      'Desconto',
      'Frete',
      'Total',
      'PrazoMaximo',
      'Rastreamento',
      'PedidoFornecedor',
    ];
    const escape = (val: string | number | undefined) => {
      const s = String(val ?? '');
      if (s.includes(';') || s.includes('"') || s.includes('\n')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };
    const rows = orders.map((o) =>
      [
        o.orderCode,
        ORDER_STATUS_LABELS[o.status] || o.status,
        PAYMENT_STATUS_LABELS[o.paymentStatus] || o.paymentStatus,
        PAYMENT_METHOD_LABELS[o.paymentMethod] || o.paymentMethod,
        o.customer.fullName,
        o.customer.cpf,
        o.customer.email,
        o.shippingAddress.city,
        o.shippingAddress.state,
        o.subtotal.toFixed(2).replace('.', ','),
        o.discount.toFixed(2).replace('.', ','),
        o.shippingFee.toFixed(2).replace('.', ','),
        o.total.toFixed(2).replace('.', ','),
        formatDateBR(o.estimatedMaxDate),
        o.trackingCode || '',
        o.supplierOrderNumber || '',
      ]
        .map(escape)
        .join(';')
    );

    const csvContent = `\uFEFF${[headers.join(';'), ...rows].join('\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `relatorio-vertice-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E4E4E0]">
        <div>
          <p className="text-xs tracking-[0.16em] uppercase text-[#9A7B3C] mb-1">
            Financeiro real
          </p>
          <h1 className="font-serif text-3xl text-[#111111]">Relatórios financeiros</h1>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={orders.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#111111] text-white text-xs font-medium uppercase tracking-wider cursor-pointer disabled:opacity-40"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Exportar CSV</span>
        </button>
      </div>

      {/* Summary Ledger */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#E4E4E0] border border-[#E4E4E0]">
        <div className="bg-white p-5">
          <p className="text-xs text-zinc-500 mb-1.5">Faturamento bruto (pagos)</p>
          <p className="font-mono tabular-nums text-xl font-medium text-[#111111]">
            {formatBRL(grossRevenue)}
          </p>
        </div>
        <div className="bg-white p-5">
          <p className="text-xs text-zinc-500 mb-1.5">Custo fornecedor + frete est.</p>
          <p className="font-mono tabular-nums text-xl font-medium text-[#111111]">
            {formatBRL(estimatedSupplierCost)}
          </p>
        </div>
        <div className="bg-white p-5">
          <p className="text-xs text-zinc-500 mb-1.5">Lucro líquido estimado</p>
          <p
            className={`font-mono tabular-nums text-xl font-semibold ${
              estimatedNetProfit >= 0 ? 'text-emerald-800' : 'text-red-700'
            }`}
          >
            {formatBRL(estimatedNetProfit)}
          </p>
        </div>
        <div className="bg-white p-5">
          <p className="text-xs text-zinc-500 mb-1.5">Margem líquida média</p>
          <p className="font-mono tabular-nums text-xl font-medium text-[#111111]">
            {avgMargin.toFixed(1)}%
          </p>
        </div>
      </div>

      {/* Secondary metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-[#E4E4E0] p-6 space-y-3 text-sm">
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#111111] pb-2 border-b border-[#F2F2EF]">
            Demonstrativo consolidado
          </h2>
          <div className="flex justify-between">
            <span className="text-zinc-600">Ticket médio (pedidos pagos)</span>
            <span className="font-mono tabular-nums text-[#111111]">{formatBRL(avgTicket)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-600">Descontos concedidos (cupons)</span>
            <span className="font-mono tabular-nums text-[#111111]">-{formatBRL(totalDiscounts)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-600">Frete cobrado dos clientes</span>
            <span className="font-mono tabular-nums text-[#111111]">{formatBRL(totalShippingCollected)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-600">Impostos e custos operacionais est.</span>
            <span className="font-mono tabular-nums text-[#111111]">-{formatBRL(estimatedTaxesAndOps)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-600">Taxas de pagamento est.</span>
            <span className="font-mono tabular-nums text-[#111111]">-{formatBRL(estimatedPaymentFees)}</span>
          </div>
          <div className="flex justify-between pt-2 border-t border-[#F2F2EF]">
            <span className="text-zinc-600">Reembolsos / solicitações ({refundedOrders.length})</span>
            <span className="font-mono tabular-nums text-red-700">{formatBRL(totalRefunded)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-600">Pedidos cancelados</span>
            <span className="font-mono tabular-nums text-zinc-700">{cancelledOrders.length}</span>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white border border-[#E4E4E0] p-6">
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#111111] mb-4">
            Faturamento por meio de pagamento
          </h2>
          {paidOrders.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-zinc-500">
              Aguardando pedidos com pagamento confirmado.
            </div>
          ) : (
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byMethod}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4E4E0" vertical={false} />
                  <XAxis dataKey="metodo" tick={{ fontSize: 11, fill: '#52525B' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#52525B' }} />
                  <Tooltip formatter={(val) => formatBRL(Number(val ?? 0))} />
                  <Bar dataKey="valor" fill="#9A7B3C" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Full Financial Orders Ledger */}
      <div className="bg-white border border-[#E4E4E0] overflow-x-auto">
        <div className="px-5 py-4 border-b border-[#E4E4E0]">
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#111111]">
            Histórico detalhado de transações ({orders.length})
          </h2>
        </div>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#E4E4E0] bg-[#FAFAFA] text-zinc-500 uppercase tracking-wider">
              <th className="py-3 px-4">Pedido</th>
              <th className="py-3 px-4">Cliente</th>
              <th className="py-3 px-4">Meio</th>
              <th className="py-3 px-4">Pagamento</th>
              <th className="py-3 px-4 text-right">Desconto</th>
              <th className="py-3 px-4 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F2F2EF]">
            {orders.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-zinc-500">
                  Nenhum registro financeiro disponível ainda.
                </td>
              </tr>
            ) : (
              orders.map((o) => (
                <tr key={o.id} className="hover:bg-[#FAFAFA]">
                  <td className="py-3 px-4 font-mono text-[#111111]">{o.orderCode}</td>
                  <td className="py-3 px-4 text-zinc-700">
                    {o.customer.fullName} · {o.shippingAddress.city}/{o.shippingAddress.state}
                  </td>
                  <td className="py-3 px-4 text-zinc-600">{PAYMENT_METHOD_LABELS[o.paymentMethod]}</td>
                  <td className="py-3 px-4">{PAYMENT_STATUS_LABELS[o.paymentStatus]}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-zinc-600">
                    {o.discount > 0 ? `-${formatBRL(o.discount)}` : '—'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-[#111111]">
                    {formatBRL(o.total)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
