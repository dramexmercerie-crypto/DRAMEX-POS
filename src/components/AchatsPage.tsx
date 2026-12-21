import React, { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, PackagePlus } from 'lucide-react';
import { usePos } from '../context/PosContext';
import { AppPage, TransactionRecord } from '../types';
import {
  formatDateFr,
  formatMoney,
  formatQuantityFr,
  formatUnitPriceFr,
  getMonthRange,
  getTodayStr,
} from '../utils/finance';
import { TransactionEditModal } from './Modals';
import { ShopHeaderPill } from './ShopHeaderPill';

interface AchatsPageProps {
  onNavigate: (page: AppPage) => void;
}

export const AchatsPage: React.FC<AchatsPageProps> = ({ onNavigate }) => {
  const { paymentMethods, products, transactions, settings, addTransaction, addProduct } = usePos();
  const activeMethods = useMemo(() => paymentMethods.filter((m) => m.active), [paymentMethods]);
  const activeProducts = useMemo(() => products.filter((p) => p.active), [products]);

  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [productName, setProductName] = useState('');
  const [createInCatalog, setCreateInCatalog] = useState(false);
  const [newSalePriceStr, setNewSalePriceStr] = useState('');
  const [quantityStr, setQuantityStr] = useState('1');
  const [unitPriceStr, setUnitPriceStr] = useState('');
  const [manualTotalStr, setManualTotalStr] = useState('');
  const [supplier, setSupplier] = useState('');
  const [paymentMethodId, setPaymentMethodId] = useState('cash');
  const [dateStr, setDateStr] = useState(getTodayStr());
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [editingTx, setEditingTx] = useState<TransactionRecord | null>(null);

  const selectedProduct = useMemo(
    () => activeProducts.find((p) => p.id === selectedProductId) || null,
    [activeProducts, selectedProductId]
  );

  const ownStockVariants = useMemo(
    () =>
      (selectedProduct?.variants || []).filter(
        (v) => !v.parentQtyFactor || v.parentQtyFactor <= 0
      ),
    [selectedProduct]
  );

  const selectedVariant = useMemo(
    () => ownStockVariants.find((v) => v.id === selectedVariantId) || null,
    [ownStockVariants, selectedVariantId]
  );

  const qty = Math.max(0.01, Number(quantityStr.replace(',', '.')) || 0);
  const parsedUnitInput = Math.max(0, Number(unitPriceStr.replace(',', '.')) || 0);
  const hasManualTotal = manualTotalStr.trim() !== '';
  const computedTotal = hasManualTotal
    ? Math.max(0, Math.round(Number(manualTotalStr.replace(',', '.')) || 0))
    : Math.round(qty * parsedUnitInput);
  const exactUnitCost =
    qty > 0
      ? hasManualTotal
        ? Math.round((computedTotal / qty) * 10000) / 10000
        : Math.round(parsedUnitInput * 10000) / 10000
      : 0;

  const purchasesList = useMemo(
    () => transactions.filter((t) => t.type === 'purchase' && t.status !== 'cancelled'),
    [transactions]
  );

  const monthTotal = useMemo(() => {
    const { start, end } = getMonthRange();
    return purchasesList
      .filter((t) => t.dateStr >= start && t.dateStr <= end)
      .reduce((sum, t) => sum + t.amount, 0);
  }, [purchasesList]);

  const handleSelectCatalogProduct = (prodId: string) => {
    setSelectedProductId(prodId);
    setSelectedVariantId('');
    setManualTotalStr('');
    if (!prodId) return;
    const prod = activeProducts.find((p) => p.id === prodId);
    if (prod) {
      setProductName(prod.name);
      if (prod.purchasePrice > 0) {
        setUnitPriceStr(String(prod.purchasePrice));
      }
      setCreateInCatalog(false);
    }
  };

  const handleSelectVariant = (varId: string) => {
    setSelectedVariantId(varId);
    setManualTotalStr('');
    if (!selectedProduct) return;
    if (!varId) {
      setUnitPriceStr(selectedProduct.purchasePrice > 0 ? String(selectedProduct.purchasePrice) : '');
      return;
    }
    const v = ownStockVariants.find((item) => item.id === varId);
    if (v && v.purchasePrice > 0) {
      setUnitPriceStr(String(v.purchasePrice));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const baseName = selectedProduct ? selectedProduct.name : productName.trim();
    const cleanName = selectedVariant ? `${baseName} (${selectedVariant.name})` : baseName;
    if (!cleanName) {
      setErrorMsg('Sélectionnez ou saisissez le nom du produit.');
      return;
    }
    if (computedTotal <= 0) {
      setErrorMsg('Le prix d’achat total doit être supérieur à 0 FCFA.');
      return;
    }
    const effectiveUnit =
      exactUnitCost > 0
        ? exactUnitCost
        : Math.max(0.0001, Math.round((computedTotal / Math.max(0.01, qty)) * 10000) / 10000);

    const selectedPm =
      activeMethods.find((m) => m.id === paymentMethodId) || activeMethods[0];

    setSaving(true);
    setErrorMsg(null);
    try {
      let linkedProductId = selectedProduct?.id || '';
      if (!linkedProductId && createInCatalog) {
        const salePrice = Math.max(
          effectiveUnit,
          Math.round(Number(newSalePriceStr) || Math.round(effectiveUnit * 1.3))
        );
        const created = await addProduct({
          name: cleanName,
          category: 'Autres articles',
          photoDataUrl: '',
          stockQuantity: 0, // Will be incremented immediately by addTransaction below
          unit: 'pièce',
          purchasePrice: effectiveUnit,
          salePrice,
          lowStockThreshold: 5,
          active: true,
        });
        linkedProductId = created.id;
      }

      await addTransaction({
        type: 'purchase',
        amount: computedTotal,
        paymentMethodId: selectedPm?.id || 'cash',
        paymentMethodName: selectedPm?.name || 'Espèces',
        paymentChannel: selectedPm?.channel || 'cash',
        transferDirection: 'none',
        productId: linkedProductId,
        productName: cleanName,
        ...(selectedVariant
          ? {
              variantId: selectedVariant.id,
              variantName: selectedVariant.name,
            }
          : {}),
        quantity: qty,
        unitPrice: effectiveUnit,
        supplier: supplier.trim(),
        description: `${cleanName} (${formatQuantityFr(qty)} × ${formatUnitPriceFr(effectiveUnit, settings.currency, true)})`,
        dateStr,
        occurredAt: Date.now(),
      });

      setSelectedProductId('');
      setSelectedVariantId('');
      setProductName('');
      setCreateInCatalog(false);
      setNewSalePriceStr('');
      setQuantityStr('1');
      setUnitPriceStr('');
      setManualTotalStr('');
      setSupplier('');
      setDateStr(getTodayStr());
      setToast(
        linkedProductId
          ? `Achat enregistré & stock mis à jour (+${formatQuantityFr(qty)})`
          : `Achat enregistré : ${formatMoney(computedTotal, settings.currency)}`
      );
      setTimeout(() => setToast(null), 3200);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erreur lors de l'enregistrement.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-full flex flex-col pos-header-bg">
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-full bg-[#0E2B2E] text-white px-4 py-2.5 text-xs font-semibold shadow-lg">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      {/* Header */}
      <div className="px-4 pt-safe pb-5 lg:px-8 lg:pt-6">
        <div className="max-w-6xl mx-auto">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('caisse')}
                aria-label="Retour à la caisse"
                className="w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25 transition-colors"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <h1 className="text-lg font-bold text-white">Achats de marchandises</h1>
                <p className="text-xs text-white/80 tabular-nums">
                  Stock acheté ce mois :{' '}
                  <span className="font-semibold">
                    {formatMoney(monthTotal, settings.currency)}
                  </span>
                </p>
              </div>
            </div>
            <ShopHeaderPill />
          </div>
        </div>
      </div>

      {/* White Sheet */}
      <div className="flex-1 bg-white rounded-t-[28px] lg:rounded-t-[32px] px-4 pt-6 pb-24 lg:px-8 lg:py-8">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Form */}
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="lg:col-span-5 rounded-2xl border border-slate-200 bg-[#F8FAFB] p-5 space-y-4"
          >
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-[#D1EAE7] text-[#006B68] flex items-center justify-center">
                <PackagePlus className="w-5 h-5" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-[#0E2B2E]">Nouvel achat de stock</h2>
                <p className="text-xs text-slate-500">
                  Met automatiquement le stock & le coût d’achat à jour
                </p>
              </div>
            </div>

            {activeProducts.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Choisir dans le catalogue (recommandé)
                </label>
                <select
                  value={selectedProductId}
                  onChange={(e) => handleSelectCatalogProduct(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0E2B2E] focus:outline-none focus:border-[#006B68]"
                >
                  <option value="">— Saisir un autre produit —</option>
                  {activeProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (stock : {formatQuantityFr(p.stockQuantity)} {p.unit})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {selectedProduct && ownStockVariants.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Variante (facultatif)
                </label>
                <select
                  value={selectedVariantId}
                  onChange={(e) => handleSelectVariant(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0E2B2E] focus:outline-none focus:border-[#006B68]"
                >
                  <option value="">
                    Standard (stock : {formatQuantityFr(selectedProduct.stockQuantity)}{' '}
                    {selectedProduct.unit})
                  </option>
                  {ownStockVariants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} (stock : {formatQuantityFr(v.stockQuantity)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {!selectedProduct && (
              <div className="space-y-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nom du produit
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    placeholder="Ex : Fil noir, Boutons dorés, Fermeture..."
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0E2B2E] focus:outline-none focus:border-[#006B68]"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createInCatalog}
                    onChange={(e) => setCreateInCatalog(e.target.checked)}
                    className="rounded border-slate-300 text-[#006B68] focus:ring-[#006B68]"
                  />
                  <span>Ajouter aussi ce produit au catalogue avec stock automatique</span>
                </label>
                {createInCatalog && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Prix de vente unitaire ({settings.currency})
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min="1"
                      value={newSalePriceStr}
                      onChange={(e) => setNewSalePriceStr(e.target.value)}
                      placeholder="Ex : 500"
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm tabular-nums"
                    />
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Quantité achetée{selectedProduct ? ` (${selectedProduct.unit})` : ''}
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0.01"
                  required
                  value={quantityStr}
                  onChange={(e) => {
                    setQuantityStr(e.target.value);
                    setManualTotalStr('');
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold tabular-nums focus:outline-none focus:border-[#006B68]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Prix unitaire ({settings.currency})
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0.01"
                  required={!hasManualTotal}
                  value={unitPriceStr}
                  onChange={(e) => {
                    setUnitPriceStr(e.target.value);
                    setManualTotalStr('');
                  }}
                  placeholder={exactUnitCost > 0 ? formatUnitPriceFr(exactUnitCost, settings.currency, true) : 'Ex : 32,5'}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold tabular-nums focus:outline-none focus:border-[#006B68]"
                />
              </div>
            </div>

            {selectedProduct && qty > 0 && (
              <div className="rounded-xl bg-[#EAF5F3] border border-[#C3DFDB] px-3.5 py-2 text-xs text-[#005B58] tabular-nums">
                Stock après achat :{' '}
                <strong>
                  {formatQuantityFr(
                    (selectedVariant ? selectedVariant.stockQuantity : selectedProduct.stockQuantity) +
                      qty
                  )}{' '}
                  {selectedProduct.unit}
                  {selectedVariant ? ` (${selectedVariant.name})` : ''}
                </strong>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Prix d’achat total ({settings.currency})
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                value={
                  manualTotalStr !== ''
                    ? manualTotalStr
                    : computedTotal > 0
                      ? String(computedTotal)
                      : ''
                }
                onChange={(e) => setManualTotalStr(e.target.value)}
                placeholder="Ex : 6 500 (calculé automatiquement ou saisi)"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-lg font-bold text-[#006B68] tabular-nums focus:outline-none focus:border-[#006B68]"
              />
              {qty > 0 && exactUnitCost > 0 && (
                <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                  Coût unitaire exact conservé pour le CMV :{' '}
                  <strong className="text-[#0E2B2E]">
                    {formatUnitPriceFr(exactUnitCost, settings.currency, true)}
                  </strong>
                  {Math.abs(exactUnitCost - Math.round(exactUnitCost)) > 1e-6 && (
                    <span> · calculé sur {formatQuantityFr(qty)} unités</span>
                  )}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Mode de paiement
                </label>
                <select
                  value={paymentMethodId}
                  onChange={(e) => setPaymentMethodId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-[#0E2B2E] focus:outline-none focus:border-[#006B68]"
                >
                  {activeMethods.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Date d’achat
                </label>
                <input
                  type="date"
                  required
                  value={dateStr}
                  onChange={(e) => setDateStr(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-[#0E2B2E] focus:outline-none focus:border-[#006B68]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Fournisseur (facultatif)
              </label>
              <input
                type="text"
                maxLength={100}
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
                placeholder="Ex : Grossiste Sandaga, Établissements Diallo..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0E2B2E] focus:outline-none focus:border-[#006B68]"
              />
            </div>

            {errorMsg && (
              <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full h-12 rounded-full cta-orange-active text-white font-bold text-sm transition-all disabled:opacity-60"
            >
              {saving ? 'Enregistrement...' : 'Enregistrer l’achat'}
            </button>
          </form>

          {/* Right List */}
          <div className="lg:col-span-7">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-bold text-[#0E2B2E]">
                Historique des achats de stock ({purchasesList.length})
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('produits')}
                className="text-xs font-semibold text-[#006B68] hover:underline"
              >
                Voir le catalogue →
              </button>
            </div>

            {purchasesList.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                Aucun achat de marchandise enregistré.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                {purchasesList.map((tx) => (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => setEditingTx(tx)}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-[#F8FAFB] transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0E2B2E] break-words leading-snug">
                        {tx.productName} ·{' '}
                        <span className="font-normal text-slate-600">
                          {formatQuantityFr(tx.quantity)} ×{' '}
                          {formatUnitPriceFr(tx.unitPrice, settings.currency, true)}
                        </span>
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 break-words">
                        {formatDateFr(tx.dateStr)} · {tx.paymentMethodName}
                        {tx.supplier ? ` · ${tx.supplier}` : ''}
                      </p>
                    </div>
                    <span className="text-sm font-bold text-[#0E2B2E] tabular-nums shrink-0">
                      {formatMoney(tx.amount, settings.currency, true)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <TransactionEditModal transaction={editingTx} onClose={() => setEditingTx(null)} />
    </div>
  );
};
