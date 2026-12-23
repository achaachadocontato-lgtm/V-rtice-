import React, { useState } from 'react';
import { Trash2, ExternalLink } from 'lucide-react';
import { isValidSafeUrl, sanitizeId } from '../../lib/calculations';
import { deleteSupplierAdmin, saveSupplierAdmin } from '../../lib/storeService';
import { Supplier } from '../../types/store';

interface AdminSuppliersTabProps {
  suppliers: Supplier[];
  adminUid: string;
  onRefresh: () => Promise<void>;
}

export function AdminSuppliersTab({ suppliers, adminUid, onRefresh }: AdminSuppliersTabProps) {
  const [name, setName] = useState('');
  const [platform, setPlatform] = useState<Supplier['platform']>('AliExpress');
  const [storeUrl, setStoreUrl] = useState('');
  const [authorized, setAuthorized] = useState(true);
  const [status, setStatus] = useState<Supplier['status']>('ativo');
  const [processingDays, setProcessingDays] = useState(3);
  const [shipMin, setShipMin] = useState(12);
  const [shipMax, setShipMax] = useState(25);
  const [shippingMethod, setShippingMethod] = useState('AliExpress Standard Shipping');
  const [notes, setNotes] = useState('');
  const [feedback, setFeedback] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');
    if (shipMax < shipMin) {
      setFeedback('O prazo máximo de transporte deve ser maior ou igual ao mínimo.');
      return;
    }
    const id = `sup_${sanitizeId(name.toLowerCase())}_${Date.now().toString(36).slice(-4)}`;
    await saveSupplierAdmin(
      {
        id,
        name,
        platform,
        storeUrl,
        authorized,
        status,
        defaultProcessingDays: Number(processingDays),
        defaultShippingMinDays: Number(shipMin),
        defaultShippingMaxDays: Number(shipMax),
        shippingMethod,
        notes,
      },
      adminUid
    );
    setName('');
    setStoreUrl('');
    setNotes('');
    setFeedback('Fornecedor cadastrado com sucesso.');
    await onRefresh();
  };

  return (
    <div className="space-y-8">
      <div className="pb-5 border-b border-[#E4E4E0]">
        <p className="text-xs tracking-[0.16em] uppercase text-[#9A7B3C] mb-1">Dropshipping</p>
        <h1 className="font-serif text-3xl text-[#111111]">Fornecedores ({suppliers.length})</h1>
        <p className="text-xs text-zinc-600 mt-1">
          Apenas fornecedores com autorização comercial adequada (AliExpress, Temu autorizado ou
          nacionais) podem ter produtos publicados na loja.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <form onSubmit={handleSave} className="lg:col-span-5 bg-white border border-[#E4E4E0] p-6 space-y-4 h-fit">
          <h2 className="font-serif text-2xl text-[#111111]">Cadastrar fornecedor</h2>

          <div>
            <label className="block text-xs text-zinc-600 mb-1">Nome do fornecedor *</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-zinc-600 mb-1">Plataforma</label>
              <select value={platform} onChange={(e) => setPlatform(e.target.value as Supplier['platform'])} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm bg-white">
                <option value="AliExpress">AliExpress</option>
                <option value="Temu">Temu (somente c/ autorização)</option>
                <option value="Fornecedor Nacional">Fornecedor Nacional</option>
                <option value="Outro">Outro</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-zinc-600 mb-1">Situação</label>
              <select value={status} onChange={(e) => setStatus(e.target.value as Supplier['status'])} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm bg-white">
                <option value="ativo">Ativo</option>
                <option value="pausado">Pausado</option>
                <option value="bloqueado">Bloqueado</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-zinc-600 mb-1">URL da loja do fornecedor</label>
            <input type="url" value={storeUrl} onChange={(e) => setStoreUrl(e.target.value)} placeholder="https://..." className="w-full px-3 py-2 border border-[#E4E4E0] text-sm font-mono" />
          </div>

          <div>
            <label className="block text-xs text-zinc-600 mb-1">Modalidade de envio</label>
            <input value={shippingMethod} onChange={(e) => setShippingMethod(e.target.value)} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm" />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-zinc-600 mb-1">Processam. (d)</label>
              <input type="number" min={0} max={60} value={processingDays} onChange={(e) => setProcessingDays(Number(e.target.value))} className="w-full px-2 py-2 border border-[#E4E4E0] text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs text-zinc-600 mb-1">Frete mín. (d)</label>
              <input type="number" min={1} max={180} value={shipMin} onChange={(e) => setShipMin(Number(e.target.value))} className="w-full px-2 py-2 border border-[#E4E4E0] text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs text-zinc-600 mb-1">Frete máx. (d)</label>
              <input type="number" min={1} max={180} value={shipMax} onChange={(e) => setShipMax(Number(e.target.value))} className="w-full px-2 py-2 border border-[#E4E4E0] text-sm font-mono" />
            </div>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-zinc-700 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={authorized}
              onChange={(e) => setAuthorized(e.target.checked)}
              className="mt-0.5 accent-[#111111]"
            />
            <span>Confirmo que este fornecedor possui autorização comercial adequada para revenda e uso de imagens autorizadas.</span>
          </label>

          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Observações internas..." className="w-full px-3 py-2 border border-[#E4E4E0] text-xs" />

          {feedback && <p className="text-xs text-emerald-800">{feedback}</p>}

          <button type="submit" className="w-full py-2.5 bg-[#111111] text-white text-xs font-semibold uppercase tracking-wider cursor-pointer">
            Salvar fornecedor
          </button>
        </form>

        <div className="lg:col-span-7 space-y-3">
          {suppliers.length === 0 ? (
            <div className="bg-white border border-[#E4E4E0] p-12 text-center text-sm text-zinc-500">
              Nenhum fornecedor cadastrado ainda. Cadastre um fornecedor autorizado para começar a
              publicar produtos.
            </div>
          ) : (
            suppliers.map((sup) => (
              <div key={sup.id} className="bg-white border border-[#E4E4E0] p-5 flex justify-between gap-4">
                <div className="space-y-1 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-medium text-[#111111]">{sup.name}</h3>
                    <span className="text-xs text-zinc-500">
                      · {sup.platform} · {sup.status} · {sup.authorized ? 'Autorizado' : 'Sem autorização'}
                    </span>
                  </div>
                  <p className="text-xs font-mono tabular-nums text-zinc-600">
                    Processamento: {sup.defaultProcessingDays}d · Transporte: {sup.defaultShippingMinDays}–{sup.defaultShippingMaxDays}d
                    {sup.shippingMethod ? ` · ${sup.shippingMethod}` : ''}
                  </p>
                  {sup.storeUrl && isValidSafeUrl(sup.storeUrl) && (
                    <a
                      href={sup.storeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-[#9A7B3C] hover:underline pt-1"
                    >
                      <span>Abrir loja do fornecedor</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteSupplierAdmin(sup.id, adminUid);
                    await onRefresh();
                  }}
                  aria-label="Excluir fornecedor"
                  className="text-zinc-400 hover:text-red-700 self-start cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
