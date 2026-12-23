import React, { useMemo, useState } from 'react';
import { ExternalLink, Trash2, AlertTriangle } from 'lucide-react';
import {
  calculateConservativeDelivery,
  calculateProfitAndPrice,
  formatBRL,
  isValidSafeUrl,
  sanitizeId,
  slugify,
} from '../../lib/calculations';
import { deleteProductAdmin, saveProductWithCost } from '../../lib/storeService';
import {
  BRAND_IMAGES,
  PRODUCT_CATEGORIES,
  Product,
  ProductCost,
  StoreSettings,
  Supplier,
} from '../../types/store';
import { FIRST_REAL_PRODUCT_BEANIE } from '../../data/demoProducts';

interface AdminProductsTabProps {
  products: Product[];
  productCosts: Record<string, ProductCost>;
  suppliers: Supplier[];
  settings: StoreSettings;
  adminUid: string;
  onRefresh: () => Promise<void>;
}

const STUDIO_PRESETS = [
  { label: 'Alfaiataria', url: BRAND_IMAGES.tailoring },
  { label: 'Essenciais', url: BRAND_IMAGES.casual },
  { label: 'Jaquetas', url: BRAND_IMAGES.outerwear },
  { label: 'Calçados', url: BRAND_IMAGES.footwear },
  { label: 'Acessórios', url: BRAND_IMAGES.accessories },
];

export function AdminProductsTab({
  products,
  productCosts,
  suppliers,
  settings,
  adminUid,
  onRefresh,
}: AdminProductsTabProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>(PRODUCT_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [imagesText, setImagesText] = useState('');
  const [sizesText, setSizesText] = useState('P, M, G, GG');
  const [colorsText, setColorsText] = useState('Preto, Branco, Cinza');
  const [supplierId, setSupplierId] = useState('');
  const [supplierUrl, setSupplierUrl] = useState('');

  // Profit calculator inputs
  const [purchaseCost, setPurchaseCost] = useState(0);
  const [supplierShippingCost, setSupplierShippingCost] = useState(0);
  const [estimatedTaxes, setEstimatedTaxes] = useState(0);
  const [paymentFeePercent, setPaymentFeePercent] = useState(settings.defaultPaymentFeePercent ?? 2.5);
  const [operationalCost, setOperationalCost] = useState(settings.defaultOperationalCost ?? 8);
  const [desiredMarginPercent, setDesiredMarginPercent] = useState(30);
  const [salePrice, setSalePrice] = useState(0);
  const [compareAtPrice, setCompareAtPrice] = useState(0);

  // Delivery parameters
  const [supplierProcessingDays, setSupplierProcessingDays] = useState(3);
  const [supplierShippingMinDays, setSupplierShippingMinDays] = useState(12);
  const [supplierShippingMaxDays, setSupplierShippingMaxDays] = useState(25);

  // Merchandising flags
  const [available, setAvailable] = useState(true);
  const [published, setPublished] = useState(true);
  const [featured, setFeatured] = useState(false);
  const [isNew, setIsNew] = useState(true);
  const [isBestSeller, setIsBestSeller] = useState(false);
  const [careAndReturns, setCareAndReturns] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const selectedSupplier = suppliers.find((s) => s.id === supplierId);

  const profitCalc = useMemo(
    () =>
      calculateProfitAndPrice({
        purchaseCost,
        supplierShippingCost,
        estimatedTaxes,
        paymentFeePercent,
        operationalCost,
        desiredMarginPercent,
        salePrice: salePrice > 0 ? salePrice : undefined,
      }),
    [
      purchaseCost,
      supplierShippingCost,
      estimatedTaxes,
      paymentFeePercent,
      operationalCost,
      desiredMarginPercent,
      salePrice,
    ]
  );

  const deliveryCalc = useMemo(
    () =>
      calculateConservativeDelivery({
        internalBusinessDays: settings.internalHandlingBusinessDays,
        supplierProcessingDays,
        supplierShippingMinDays,
        supplierShippingMaxDays,
        safetyMarginDays: settings.safetyMarginDays,
        maxAllowedDeliveryDays: settings.maxAllowedDeliveryDays,
      }),
    [
      settings.internalHandlingBusinessDays,
      settings.safetyMarginDays,
      settings.maxAllowedDeliveryDays,
      supplierProcessingDays,
      supplierShippingMinDays,
      supplierShippingMaxDays,
    ]
  );

  const handleSelectSupplier = (id: string) => {
    setSupplierId(id);
    const sup = suppliers.find((s) => s.id === id);
    if (sup && !editingId) {
      setSupplierProcessingDays(sup.defaultProcessingDays);
      setSupplierShippingMinDays(sup.defaultShippingMinDays);
      setSupplierShippingMaxDays(sup.defaultShippingMaxDays);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setDescription('');
    setImagesText('');
    setSizesText('P, M, G, GG');
    setColorsText('Preto, Branco, Cinza');
    setSupplierId('');
    setSupplierUrl('');
    setPurchaseCost(0);
    setSupplierShippingCost(0);
    setEstimatedTaxes(0);
    setSalePrice(0);
    setCompareAtPrice(0);
    setAvailable(true);
    setPublished(true);
    setFeatured(false);
    setIsNew(true);
    setIsBestSeller(false);
    setCareAndReturns('');
    setFeedback(null);
  };

  const loadBeanieDraft = () => {
    setEditingId(null);
    setName(FIRST_REAL_PRODUCT_BEANIE.name);
    setCategory(FIRST_REAL_PRODUCT_BEANIE.category);
    setDescription(FIRST_REAL_PRODUCT_BEANIE.description);
    setImagesText(FIRST_REAL_PRODUCT_BEANIE.images.join('\n'));
    setSizesText(FIRST_REAL_PRODUCT_BEANIE.sizes.join(', '));
    setColorsText(FIRST_REAL_PRODUCT_BEANIE.colors.join(', '));
    setSupplierId('');
    setSupplierUrl('');
    setPurchaseCost(46.43);
    setSupplierShippingCost(0);
    setEstimatedTaxes(0);
    setSalePrice(FIRST_REAL_PRODUCT_BEANIE.salePrice);
    setCompareAtPrice(0);
    setAvailable(true);
    setPublished(false);
    setFeatured(true);
    setIsNew(true);
    setIsBestSeller(false);
    setCareAndReturns('14-day UK online cancellation right for eligible orders.');
    setFeedback({
      type: 'ok',
      text: 'Rascunho carregado: Gorro Térmico Preto/Cinza (5 fotos, 54–56 cm), custo R$ 46,43 e preço sugerido R$ 109,90. Confirme frete do fornecedor, impostos, link autorizado e prazo antes de publicar.',
    });
  };

  const startEdit = (p: Product) => {
    const c = productCosts[p.id];
    setEditingId(p.id);
    setName(p.name);
    setCategory(p.category);
    setDescription(p.description);
    setImagesText(p.images.join('\n'));
    setSizesText(p.sizes.join(', '));
    setColorsText(p.colors.join(', '));
    setSupplierId(c?.supplierId ?? '');
    setSupplierUrl(c?.supplierUrl ?? '');
    setPurchaseCost(c?.purchaseCost ?? 0);
    setSupplierShippingCost(c?.supplierShippingCost ?? 0);
    setEstimatedTaxes(c?.estimatedTaxes ?? 0);
    setPaymentFeePercent(c?.paymentFeePercent ?? settings.defaultPaymentFeePercent ?? 2.5);
    setOperationalCost(c?.operationalCost ?? settings.defaultOperationalCost ?? 8);
    setDesiredMarginPercent(c?.desiredMarginPercent ?? 30);
    setSalePrice(p.salePrice);
    setCompareAtPrice(p.compareAtPrice ?? 0);
    setSupplierProcessingDays(p.deliveryCalc.supplierProcessingDays);
    setSupplierShippingMinDays(p.deliveryCalc.supplierShippingMinDays);
    setSupplierShippingMaxDays(p.deliveryCalc.supplierShippingMaxDays);
    setAvailable(p.available);
    setPublished(p.published);
    setFeatured(Boolean(p.featured));
    setIsNew(Boolean(p.isNew));
    setIsBestSeller(Boolean(p.isBestSeller));
    setCareAndReturns(p.careAndReturns ?? '');
    setFeedback(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!selectedSupplier) {
      setFeedback({ type: 'err', text: 'Selecione um fornecedor cadastrado antes de salvar o produto.' });
      return;
    }
    if (!isValidSafeUrl(supplierUrl)) {
      setFeedback({ type: 'err', text: 'Informe um link HTTP/HTTPS válido do produto no fornecedor.' });
      return;
    }
    const finalSalePrice = salePrice > 0 ? salePrice : profitCalc.calculatedMinPrice;
    if (finalSalePrice <= 0) {
      setFeedback({ type: 'err', text: 'Informe um preço de venda ou custos válidos para cálculo automático.' });
      return;
    }

    // Enforce mandatory protection rules:
    let effectivePublished = published;
    let notice = 'Produto salvo com sucesso.';

    if (published && !selectedSupplier.authorized) {
      effectivePublished = false;
      notice = 'Publicação bloqueada: fornecedor não possui autorização comercial confirmada. Salvo como rascunho.';
    } else if (published && !deliveryCalc.reliableDeadline) {
      effectivePublished = false;
      notice = `Publicação pausada automaticamente: ${deliveryCalc.autoPausedReason}`;
    } else if (published && selectedSupplier.status !== 'ativo') {
      effectivePublished = false;
      notice = `Publicação pausada: fornecedor está com status "${selectedSupplier.status}".`;
    }

    const id = editingId || `prd_${sanitizeId(slugify(name))}_${Date.now().toString(36).slice(-4)}`;
    const images = imagesText
      .split('\n')
      .map((s) => s.trim())
      .filter((s) => isValidSafeUrl(s));
    const sizes = sizesText.split(',').map((s) => s.trim()).filter(Boolean);
    const colors = colorsText.split(',').map((s) => s.trim()).filter(Boolean);

    await saveProductWithCost(
      {
        id,
        slug: slugify(name) || id,
        name,
        category,
        description,
        images,
        sizes: sizes.length > 0 ? sizes : ['Único'],
        colors: colors.length > 0 ? colors : ['Padrão'],
        salePrice: finalSalePrice,
        compareAtPrice: compareAtPrice > finalSalePrice ? compareAtPrice : undefined,
        available,
        published: effectivePublished,
        featured,
        isNew,
        isBestSeller,
        supplierAuthorized: selectedSupplier.authorized,
        supplierStatus: selectedSupplier.status,
        deliveryCalc,
        careAndReturns,
      },
      {
        productId: id,
        supplierId: selectedSupplier.id,
        supplierName: selectedSupplier.name,
        supplierUrl: supplierUrl.trim(),
        purchaseCost: Number(purchaseCost),
        supplierShippingCost: Number(supplierShippingCost),
        estimatedTaxes: Number(estimatedTaxes),
        paymentFeePercent: Number(paymentFeePercent),
        operationalCost: Number(operationalCost),
        desiredMarginPercent: Number(desiredMarginPercent),
        calculatedMinPrice: profitCalc.calculatedMinPrice,
        estimatedProfit: profitCalc.estimatedProfit,
      },
      !editingId,
      adminUid
    );

    setFeedback({ type: 'ok', text: notice });
    resetForm();
    await onRefresh();
  };

  return (
    <div className="space-y-8">
      <div className="pb-5 border-b border-[#E4E4E0]">
        <p className="text-xs tracking-[0.16em] uppercase text-[#9A7B3C] mb-1">
          Catálogo & Calculadora de Lucro
        </p>
        <h1 className="font-serif text-3xl text-[#111111]">
          Produtos ({products.length})
        </h1>
      </div>

      {suppliers.length === 0 && (
        <div className="border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>Cadastre pelo menos um fornecedor autorizado na aba Fornecedores antes de publicar produtos.</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white border border-[#E4E4E0] p-6 space-y-6">
        <div className="flex flex-wrap justify-between items-center gap-3 pb-3 border-b border-[#F2F2EF]">
          <h2 className="font-serif text-2xl text-[#111111]">
            {editingId ? 'Editar produto' : 'Cadastrar novo produto'}
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            {!editingId && (
              <button
                type="button"
                onClick={loadBeanieDraft}
                className="text-xs px-3 py-1.5 border border-[#9A7B3C] text-[#9A7B3C] hover:bg-[#9A7B3C] hover:text-white transition-colors cursor-pointer"
              >
                Carregar rascunho: Gorro Térmico Preto/Cinza (5 fotos)
              </button>
            )}
            {editingId && (
              <button type="button" onClick={resetForm} className="text-xs text-zinc-500 hover:text-[#111111] cursor-pointer">
                Cancelar edição
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2">
            <label className="block text-xs text-zinc-600 mb-1">Nome do produto *</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm" />
          </div>
          <div>
            <label className="block text-xs text-zinc-600 mb-1">Categoria *</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm bg-white">
              {PRODUCT_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-3">
            <label className="block text-xs text-zinc-600 mb-1">Descrição detalhada *</label>
            <textarea required rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm" />
          </div>

          <div>
            <label className="block text-xs text-zinc-600 mb-1">Fornecedor autorizado *</label>
            <select required value={supplierId} onChange={(e) => handleSelectSupplier(e.target.value)} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm bg-white">
              <option value="">Selecione...</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.platform}{s.authorized ? '' : ' · Não autorizado'})
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-2">
            <label className="block text-xs text-zinc-600 mb-1">Link original do produto no fornecedor * (privado)</label>
            <input required type="url" value={supplierUrl} onChange={(e) => setSupplierUrl(e.target.value)} placeholder="https://pt.aliexpress.com/item/..." className="w-full px-3 py-2 border border-[#E4E4E0] text-sm font-mono" />
          </div>

          <div>
            <label className="block text-xs text-zinc-600 mb-1">Tamanhos (separados por vírgula)</label>
            <input value={sizesText} onChange={(e) => setSizesText(e.target.value)} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm" />
          </div>
          <div>
            <label className="block text-xs text-zinc-600 mb-1">Cores (separadas por vírgula)</label>
            <input value={colorsText} onChange={(e) => setColorsText(e.target.value)} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm" />
          </div>
          <div>
            <label className="block text-xs text-zinc-600 mb-1">Fotos autorizadas (1 URL por linha)</label>
            <textarea rows={2} value={imagesText} onChange={(e) => setImagesText(e.target.value)} placeholder="https://..." className="w-full px-3 py-1.5 border border-[#E4E4E0] text-xs font-mono" />
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {STUDIO_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    setImagesText((prev) => (prev ? `${prev}\n${preset.url}` : preset.url))
                  }
                  className="text-[10px] px-2 py-0.5 border border-[#E4E4E0] text-zinc-600 hover:border-[#111111] cursor-pointer"
                >
                  + {preset.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Automatic Profit Calculator */}
        <div className="border-t border-[#E4E4E0] pt-5 space-y-4">
          <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#111111]">
            Calculadora automática de preço e lucro (privado)
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            <div>
              <label className="block text-[11px] text-zinc-600 mb-1">Custo prod. (R$)</label>
              <input type="number" step="0.01" min={0} value={purchaseCost} onChange={(e) => setPurchaseCost(Number(e.target.value))} className="w-full px-2 py-1.5 border border-[#E4E4E0] text-xs font-mono" />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-600 mb-1">Frete forn. (R$)</label>
              <input type="number" step="0.01" min={0} value={supplierShippingCost} onChange={(e) => setSupplierShippingCost(Number(e.target.value))} className="w-full px-2 py-1.5 border border-[#E4E4E0] text-xs font-mono" />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-600 mb-1">Impostos (R$)</label>
              <input type="number" step="0.01" min={0} value={estimatedTaxes} onChange={(e) => setEstimatedTaxes(Number(e.target.value))} className="w-full px-2 py-1.5 border border-[#E4E4E0] text-xs font-mono" />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-600 mb-1">Taxa pgto. (%)</label>
              <input type="number" step="0.1" min={0} max={49} value={paymentFeePercent} onChange={(e) => setPaymentFeePercent(Number(e.target.value))} className="w-full px-2 py-1.5 border border-[#E4E4E0] text-xs font-mono" />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-600 mb-1">Operac. (R$)</label>
              <input type="number" step="0.01" min={0} value={operationalCost} onChange={(e) => setOperationalCost(Number(e.target.value))} className="w-full px-2 py-1.5 border border-[#E4E4E0] text-xs font-mono" />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-600 mb-1">Margem desej. (%)</label>
              <input type="number" step="0.5" min={0} max={85} value={desiredMarginPercent} onChange={(e) => setDesiredMarginPercent(Number(e.target.value))} className="w-full px-2 py-1.5 border border-[#E4E4E0] text-xs font-mono" />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-600 mb-1">Preço venda (R$)</label>
              <input type="number" step="0.01" min={0} value={salePrice} onChange={(e) => setSalePrice(Number(e.target.value))} placeholder={String(profitCalc.calculatedMinPrice)} className="w-full px-2 py-1.5 border border-[#111111] text-xs font-mono" />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-600 mb-1">Preço "de" (R$)</label>
              <input type="number" step="0.01" min={0} value={compareAtPrice} onChange={(e) => setCompareAtPrice(Number(e.target.value))} className="w-full px-2 py-1.5 border border-[#E4E4E0] text-xs font-mono" />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-[#FAFAFA] border border-[#E4E4E0] p-4 text-xs">
            <div>
              <p className="text-zinc-500">Custo base total</p>
              <p className="font-mono tabular-nums text-sm font-medium text-[#111111]">{formatBRL(profitCalc.baseCost)}</p>
            </div>
            <div>
              <p className="text-zinc-500">Preço mínimo sugerido</p>
              <p className="font-mono tabular-nums text-sm font-medium text-[#111111]">{formatBRL(profitCalc.calculatedMinPrice)}</p>
            </div>
            <div>
              <p className="text-zinc-500">Lucro estimado líquido</p>
              <p className={`font-mono tabular-nums text-sm font-semibold ${profitCalc.estimatedProfit >= 0 ? 'text-emerald-800' : 'text-red-700'}`}>
                {formatBRL(profitCalc.estimatedProfit)}
              </p>
            </div>
            <div>
              <p className="text-zinc-500">Margem real sobre venda</p>
              <p className={`font-mono tabular-nums text-sm font-semibold ${profitCalc.belowMinimum ? 'text-amber-800' : 'text-[#111111]'}`}>
                {profitCalc.actualMarginPercent.toFixed(1)}%
              </p>
            </div>
          </div>
        </div>

        {/* Conservative Delivery Calculator */}
        <div className="border-t border-[#E4E4E0] pt-5 space-y-4">
          <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#111111]">
            Cálculo conservador de prazos (proteção contra atrasos)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-zinc-600 mb-1">Processamento fornecedor (dias)</label>
              <input type="number" min={0} max={60} value={supplierProcessingDays} onChange={(e) => setSupplierProcessingDays(Number(e.target.value))} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs text-zinc-600 mb-1">Transporte mín. fornecedor (dias)</label>
              <input type="number" min={1} max={180} value={supplierShippingMinDays} onChange={(e) => setSupplierShippingMinDays(Number(e.target.value))} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs text-zinc-600 mb-1">Transporte máx. fornecedor (dias)</label>
              <input type="number" min={1} max={180} value={supplierShippingMaxDays} onChange={(e) => setSupplierShippingMaxDays(Number(e.target.value))} className="w-full px-3 py-2 border border-[#E4E4E0] text-sm font-mono" />
            </div>
          </div>
          <div className={`p-4 border text-xs ${deliveryCalc.reliableDeadline ? 'bg-[#FAFAFA] border-[#E4E4E0] text-zinc-700' : 'bg-red-50 border-red-200 text-red-900'}`}>
            <p className="font-mono tabular-nums font-semibold">
              Prazo exibido ao cliente: {deliveryCalc.estimatedMinDays} a {deliveryCalc.estimatedMaxDays} dias corridos
            </p>
            <p className="mt-1">
              Inclui {settings.internalHandlingBusinessDays} dias úteis internos + {supplierProcessingDays}d preparo fornecedor + {supplierShippingMinDays}–{supplierShippingMaxDays}d transporte + margem de segurança de {settings.safetyMarginDays}d (limite global: {settings.maxAllowedDeliveryDays}d).
            </p>
            {deliveryCalc.autoPausedReason && (
              <p className="mt-1 font-semibold">{deliveryCalc.autoPausedReason}</p>
            )}
          </div>
        </div>

        {/* Flags */}
        <div className="flex flex-wrap gap-6 text-xs text-zinc-700 pt-2">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={available} onChange={(e) => setAvailable(e.target.checked)} className="accent-[#111111]" />
            <span>Disponível no fornecedor</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} className="accent-[#111111]" />
            <span>Publicar na loja</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} className="accent-[#111111]" />
            <span>Destaque</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={isNew} onChange={(e) => setIsNew(e.target.checked)} className="accent-[#111111]" />
            <span>Novidade</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={isBestSeller} onChange={(e) => setIsBestSeller(e.target.checked)} className="accent-[#111111]" />
            <span>Mais procurado</span>
          </label>
        </div>

        {feedback && (
          <p className={`text-xs p-3 border ${feedback.type === 'ok' ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-red-200 bg-red-50 text-red-900'}`}>
            {feedback.text}
          </p>
        )}

        <button type="submit" className="px-6 py-3 bg-[#111111] text-white text-xs font-semibold uppercase tracking-[0.16em] cursor-pointer">
          {editingId ? 'Salvar alterações' : 'Salvar produto'}
        </button>
      </form>

      {/* Product List */}
      <div className="bg-white border border-[#E4E4E0] overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#E4E4E0] bg-[#FAFAFA] text-zinc-500 uppercase tracking-wider">
              <th className="py-3 px-4">Produto</th>
              <th className="py-3 px-4">Categoria</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4">Prazo</th>
              <th className="py-3 px-4 text-right">Venda</th>
              <th className="py-3 px-4 text-right">Lucro est.</th>
              <th className="py-3 px-4 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F2F2EF]">
            {products.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-zinc-500">
                  Nenhum produto cadastrado ainda.
                </td>
              </tr>
            ) : (
              products.map((p) => {
                const c = productCosts[p.id];
                return (
                  <tr key={p.id} className="hover:bg-[#FAFAFA]">
                    <td className="py-3 px-4 font-medium text-[#111111]">{p.name}</td>
                    <td className="py-3 px-4 text-zinc-600">{p.category}</td>
                    <td className="py-3 px-4">
                      {p.published ? 'Publicado' : 'Pausado'} · {p.available ? 'Em estoque forn.' : 'Indisponível'}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-zinc-600">
                      {p.deliveryCalc.estimatedMinDays}–{p.deliveryCalc.estimatedMaxDays}d
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-[#111111]">
                      {formatBRL(p.salePrice)}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-right text-emerald-800">
                      {c ? formatBRL(c.estimatedProfit) : '—'}
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      {c?.supplierUrl && isValidSafeUrl(c.supplierUrl) && (
                        <a
                          href={c.supplierUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-1 border border-[#E4E4E0] hover:border-[#111111]"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Fornecedor</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => startEdit(p)}
                        className="px-2.5 py-1 bg-[#111111] text-white cursor-pointer"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteProductAdmin(p.id, adminUid);
                          await onRefresh();
                        }}
                        aria-label="Excluir produto"
                        className="p-1 text-zinc-400 hover:text-red-700 cursor-pointer align-middle"
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
