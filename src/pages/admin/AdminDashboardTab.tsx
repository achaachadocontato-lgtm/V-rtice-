import { AlertTriangle } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatBRL, formatDateBR, getDeadlineRisk } from '../../lib/calculations';
import { Order, Product, ProductCost, ORDER_STATUS_LABELS } from '../../types/store';

interface AdminDashboardTabProps {
  orders: Order[];
  products: Product[];
  productCosts: Record<string, ProductCost>;
  onGoToPendingPurchase: () => void;
}

export function AdminDashboardTab({
  orders,
  products,
  productCosts,
  onGoToPendingPurchase,
}: AdminDashboardTabProps) {
  const awaitingPayment = orders.filter((o) => o.status === 'aguardando_pagamento');
  const paidOrders = orders.filter((o) => o.paymentStatus === 'paid');
  const awaitingSupplierPurchase = orders.filter(
    (o) =>
      o.paymentStatus === 'paid' &&
      !o.supplierPurchaseConfirmed &&
      ['pagamento_aprovado', 'aguardando_compra_fornecedor'].includes(o.status)
  );
  const shippedOrders = orders.filter((o) =>
    ['enviado', 'em_transito', 'saiu_para_entrega'].includes(o.status)
  );
  const deliveredOrders = orders.filter((o) => o.status === 'entregue');
  const delayedOrders = orders.filter(
    (o) => getDeadlineRisk(o.estimatedMaxDate, o.status) === 'overdue'
  );
  const warningOrders = orders.filter(
    (o) => getDeadlineRisk(o.estimatedMaxDate, o.status) === 'warning'
  );

  // Separate Revenue (Faturamento) from Profit (Lucro estimado)
  const revenue = paidOrders.reduce((sum, o) => sum + o.total, 0);
  const estimatedProfit = paidOrders.reduce((sum, o) => {
    if (typeof o.estimatedProfit === 'number') return sum + o.estimatedProfit;
    const itemProfit = o.items.reduce((acc, it) => {
      const c = productCosts[it.productId];
      return acc + (c ? c.estimatedProfit * it.quantity : 0);
    }, 0);
    return sum + Math.max(0, itemProfit - o.discount);
  }, 0);

  // Top selling products computed strictly from REAL paid orders
  const productSalesMap = new Map<string, { name: string; qty: number; revenue: number }>();
  for (const order of paidOrders) {
    for (const item of order.items) {
      const curr = productSalesMap.get(item.productId) ?? {
        name: item.productName,
        qty: 0,
        revenue: 0,
      };
      curr.qty += item.quantity;
      curr.revenue += item.unitPrice * item.quantity;
      productSalesMap.set(item.productId, curr);
    }
  }
  const topSelling = [...productSalesMap.values()].sort((a, b) => b.qty - a.qty).slice(0, 5);

  // Highest margin products from real catalog costs
  const topMargin = products
    .map((p) => {
      const c = productCosts[p.id];
      const marginPct = p.salePrice > 0 && c ? (c.estimatedProfit / p.salePrice) * 100 : 0;
      return {
        id: p.id,
        name: p.name,
        salePrice: p.salePrice,
        profit: c?.estimatedProfit ?? 0,
        marginPct,
      };
    })
    .filter((x) => x.profit > 0)
    .sort((a, b) => b.marginPct - a.marginPct)
    .slice(0, 5);

  const chartData = [
    { stage: 'Ag. Pgto', qtd: awaitingPayment.length },
    { stage: 'Ag. Compra', qtd: awaitingSupplierPurchase.length },
    { stage: 'Enviados', qtd: shippedOrders.length },
    { stage: 'Entregues', qtd: deliveredOrders.length },
    { stage: 'Atrasados', qtd: delayedOrders.length },
  ];

  const kpis = [
    { label: 'Total de vendas (pagas)', value: String(paidOrders.length) },
    { label: 'Faturamento bruto', value: formatBRL(revenue) },
    { label: 'Lucro estimado', value: formatBRL(estimatedProfit) },
    { label: 'Aguardando pagamento', value: String(awaitingPayment.length) },
    { label: 'Aguardando compra', value: String(awaitingSupplierPurchase.length), highlight: awaitingSupplierPurchase.length > 0 },
    { label: 'Pedidos enviados', value: String(shippedOrders.length) },
    { label: 'Pedidos atrasados', value: String(delayedOrders.length), danger: delayedOrders.length > 0 },
    { label: 'Pedidos entregues', value: String(deliveredOrders.length) },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E4E4E0]">
        <div>
          <p className="text-xs tracking-[0.16em] uppercase text-[#9A7B3C] mb-1">Visão geral</p>
          <h1 className="font-serif text-3xl text-[#111111]">Painel executivo</h1>
        </div>
        <p className="text-xs text-zinc-500">
          Exibindo exclusivamente dados reais registrados no banco de dados.
        </p>
      </div>

      {/* Urgent Supplier Purchase Banner */}
      {awaitingSupplierPurchase.length > 0 && (
        <div className="border border-amber-300 bg-amber-50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-amber-950">
                {awaitingSupplierPurchase.length} pedido(s) pago(s) aguardando compra no fornecedor
              </h2>
              <p className="text-xs text-amber-900 mt-0.5">
                Abra o link cadastrado do fornecedor, efetue a compra manualmente e registre o número do pedido.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onGoToPendingPurchase}
            className="px-4 py-2 bg-[#111111] text-white text-xs font-medium uppercase tracking-wider whitespace-nowrap cursor-pointer"
          >
            Ver fila de compras
          </button>
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#E4E4E0] border border-[#E4E4E0]">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="bg-white p-5">
            <p className="text-xs text-zinc-500 mb-2">{kpi.label}</p>
            <p
              className={`font-mono tabular-nums text-2xl font-medium ${
                kpi.danger ? 'text-red-700' : kpi.highlight ? 'text-amber-800' : 'text-[#111111]'
              }`}
            >
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Deadline Alerts */}
      {(delayedOrders.length > 0 || warningOrders.length > 0) && (
        <div className="bg-white border border-[#E4E4E0] p-6 space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#111111]">
            Alertas de prazo máximo
          </h2>
          <div className="divide-y divide-[#F2F2EF] text-sm">
            {[...delayedOrders, ...warningOrders].slice(0, 8).map((o) => {
              const risk = getDeadlineRisk(o.estimatedMaxDate, o.status);
              return (
                <div key={o.id} className="py-2.5 flex flex-wrap justify-between gap-2">
                  <div>
                    <span className="font-mono font-medium text-[#111111]">{o.orderCode}</span> ·{' '}
                    <span className="text-zinc-600">{ORDER_STATUS_LABELS[o.status]}</span>
                  </div>
                  <div className={`text-xs font-mono tabular-nums ${risk === 'overdue' ? 'text-red-700 font-semibold' : 'text-amber-800'}`}>
                    {risk === 'overdue' ? 'Prazo excedido' : 'Próximo do limite'} · Máx {formatDateBR(o.estimatedMaxDate)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Chart + Rankings */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-[#E4E4E0] p-6">
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#111111] mb-4">
            Distribuição real de pedidos
          </h2>
          {orders.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-zinc-500">
              Nenhum pedido registrado ainda.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E4E4E0" vertical={false} />
                  <XAxis dataKey="stage" tick={{ fontSize: 11, fill: '#52525B' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#52525B' }} />
                  <Tooltip />
                  <Bar dataKey="qtd" fill="#111111" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-6 grid grid-cols-1 gap-6">
          <div className="bg-white border border-[#E4E4E0] p-6">
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#111111] mb-3">
              Produtos mais vendidos
            </h2>
            {topSelling.length === 0 ? (
              <p className="text-xs text-zinc-500">Aguardando primeira venda confirmada.</p>
            ) : (
              <div className="divide-y divide-[#F2F2EF] text-sm">
                {topSelling.map((item) => (
                  <div key={item.name} className="py-2 flex justify-between gap-3">
                    <span className="truncate text-[#111111]">{item.name}</span>
                    <span className="font-mono tabular-nums text-xs text-zinc-600 shrink-0">
                      {item.qty} un · {formatBRL(item.revenue)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-[#E4E4E0] p-6">
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#111111] mb-3">
              Produtos com maior margem
            </h2>
            {topMargin.length === 0 ? (
              <p className="text-xs text-zinc-500">Cadastre produtos com custos para calcular margens.</p>
            ) : (
              <div className="divide-y divide-[#F2F2EF] text-sm">
                {topMargin.map((item) => (
                  <div key={item.id} className="py-2 flex justify-between gap-3">
                    <span className="truncate text-[#111111]">{item.name}</span>
                    <span className="font-mono tabular-nums text-xs text-emerald-800 shrink-0">
                      {item.marginPct.toFixed(1)}% · {formatBRL(item.profit)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
