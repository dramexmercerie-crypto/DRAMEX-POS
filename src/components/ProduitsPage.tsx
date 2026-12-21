import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Package,
  PackagePlus,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { usePos } from '../context/PosContext';
import {
  AppPage,
  DEFAULT_PRODUCT_CATEGORIES,
  DEFAULT_PRODUCT_UNITS,
  FIELD_LIMITS,
  ProductItem,
  ProductVariant,
} from '../types';
import { resizeImageToDataUrl } from '../utils/crypto';
import { formatMoney, formatQuantityFr, formatUnitPriceFr } from '../utils/finance';
import { ShopHeaderPill } from './ShopHeaderPill';

interface ProduitsPageProps {
  onNavigate: (page: AppPage) => void;
}

interface VariantFormRow {
  id: string;
  name: string;
  purchasePrice: string;
  salePrice: string;
  stockMode: 'parent' | 'own';
  stockQuantity: string;
  parentQtyFactor: string;
}

interface ProductFormState {
  id: string | null;
  name: string;
  category: string;
  photoDataUrl: string;
  stockQuantity: string;
  unit: string;
  purchasePrice: string;
  salePrice: string;
  lowStockThreshold: string;
  variants: VariantFormRow[];
}

const EMPTY_FORM: ProductFormState = {
  id: null,
  name: '',
  category: DEFAULT_PRODUCT_CATEGORIES[0],
  photoDataUrl: '',
  stockQuantity: '0',
  unit: 'pièce',
  purchasePrice: '',
  salePrice: '',
  lowStockThreshold: '5',
  variants: [],
};

function createVariantId(): string {
  return `var_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export const ProduitsPage: React.FC<ProduitsPageProps> = ({ onNavigate }) => {
  const { products, settings, addProduct, updateProduct, deleteProduct } = usePos();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [showOnlyLow, setShowOnlyLow] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const categoriesList = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      if (p.category) set.add(p.category);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [products]);

  const lowStockCount = useMemo(
    () => products.filter((p) => p.active && p.stockQuantity <= p.lowStockThreshold).length,
    [products]
  );

  const outOfStockCount = useMemo(
    () => products.filter((p) => p.active && p.stockQuantity <= 0).length,
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (!p.active) return false;
      if (showOnlyLow && p.stockQuantity > p.lowStockThreshold) return false;
      if (selectedCategory !== 'ALL' && p.category !== selectedCategory) return false;
      if (q) {
        const variantsText = (p.variants || []).map((v) => v.name).join(' ');
        const hay = `${p.name} ${p.category} ${p.unit} ${variantsText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, searchQuery, selectedCategory, showOnlyLow]);

  const openCreateModal = () => {
    setForm(EMPTY_FORM);
    setConfirmDelete(false);
    setErrorMsg(null);
    setModalOpen(true);
  };

  const openEditModal = (p: ProductItem) => {
    setForm({
      id: p.id,
      name: p.name,
      category: p.category || DEFAULT_PRODUCT_CATEGORIES[0],
      photoDataUrl: p.photoDataUrl || '',
      stockQuantity: String(p.stockQuantity),
      unit: p.unit || 'pièce',
      purchasePrice: String(p.purchasePrice),
      salePrice: String(p.salePrice),
      lowStockThreshold: String(p.lowStockThreshold),
      variants: (p.variants || []).map((v) => ({
        id: v.id,
        name: v.name,
        purchasePrice: v.purchasePrice > 0 ? String(v.purchasePrice) : '',
        salePrice: v.salePrice > 0 ? String(v.salePrice) : '',
        stockMode: v.parentQtyFactor && v.parentQtyFactor > 0 ? 'parent' : 'own',
        stockQuantity: String(v.stockQuantity ?? 0),
        parentQtyFactor:
          v.parentQtyFactor && v.parentQtyFactor > 0 ? String(v.parentQtyFactor) : '0.5',
      })),
    });
    setConfirmDelete(false);
    setErrorMsg(null);
    setModalOpen(true);
  };

  const handleAddVariantRow = () => {
    setForm((prev) => {
      if (prev.variants.length >= FIELD_LIMITS.maxVariantsPerProduct) return prev;
      const isLengthUnit = prev.unit === 'mètre' || prev.unit === 'yard';
      return {
        ...prev,
        variants: [
          ...prev.variants,
          {
            id: createVariantId(),
            name: '',
            purchasePrice: '',
            salePrice: '',
            stockMode: isLengthUnit ? 'parent' : 'own',
            stockQuantity: '0',
            parentQtyFactor: isLengthUnit ? '0.5' : '1',
          },
        ],
      };
    });
  };

  const updateVariantRow = (id: string, patch: Partial<VariantFormRow>) => {
    setForm((prev) => ({
      ...prev,
      variants: prev.variants.map((v) => (v.id === id ? { ...v, ...patch } : v)),
    }));
  };

  const removeVariantRow = (id: string) => {
    setForm((prev) => ({
      ...prev,
      variants: prev.variants.filter((v) => v.id !== id),
    }));
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      setForm((prev) => ({ ...prev, photoDataUrl: dataUrl }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur de photo.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setErrorMsg('Saisissez le nom du produit.');
      return;
    }
    const parsedPurchaseRaw = Number(form.purchasePrice.replace(',', '.')) || 0;
    const purchasePrice = Math.max(0, Math.round(parsedPurchaseRaw * 10000) / 10000);
    const salePrice = Math.max(0, Math.round(Number(form.salePrice) || 0));
    const stockQuantity = Math.max(0, Number(form.stockQuantity.replace(',', '.')) || 0);
    const lowStockThreshold = Math.max(0, Number(form.lowStockThreshold.replace(',', '.')) || 0);

    if (salePrice <= 0) {
      setErrorMsg('Le prix de vente doit être supérieur à 0 FCFA.');
      return;
    }

    const parsedVariants: ProductVariant[] = [];
    for (const row of form.variants) {
      const vName = row.name.trim();
      if (!vName) {
        setErrorMsg('Chaque variante doit avoir un nom (ex : 50 cm extra).');
        return;
      }
      const vSale = Math.max(0, Math.round(Number(row.salePrice) || 0));
      if (vSale <= 0) {
        setErrorMsg(`Saisissez un prix de vente valide pour « ${vName} ».`);
        return;
      }
      const vPurchaseRaw = Number(row.purchasePrice.replace(',', '.')) || 0;
      const vPurchase = Math.max(0, Math.round(vPurchaseRaw * 10000) / 10000);
      if (row.stockMode === 'parent') {
        const factor = Math.max(0, Number(row.parentQtyFactor.replace(',', '.')) || 0);
        if (factor <= 0) {
          setErrorMsg(`Indiquez la quantité déduite du stock pour « ${vName} » (ex : 0.5).`);
          return;
        }
        parsedVariants.push({
          id: row.id || createVariantId(),
          name: vName.slice(0, FIELD_LIMITS.variantNameMax),
          purchasePrice: vPurchase,
          salePrice: vSale,
          stockQuantity: 0,
          parentQtyFactor: Math.round(factor * 100) / 100,
        });
      } else {
        const vStock = Math.max(0, Number(row.stockQuantity.replace(',', '.')) || 0);
        parsedVariants.push({
          id: row.id || createVariantId(),
          name: vName.slice(0, FIELD_LIMITS.variantNameMax),
          purchasePrice: vPurchase,
          salePrice: vSale,
          stockQuantity: Math.round(vStock * 100) / 100,
          parentQtyFactor: 0,
        });
      }
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      if (form.id) {
        await updateProduct(form.id, {
          name: form.name.trim(),
          category: form.category.trim() || 'Autres articles',
          photoDataUrl: form.photoDataUrl,
          stockQuantity,
          unit: form.unit.trim() || 'pièce',
          purchasePrice,
          salePrice,
          lowStockThreshold,
          active: true,
          variants: parsedVariants,
        });
        showToast('Produit mis à jour');
      } else {
        await addProduct({
          name: form.name.trim(),
          category: form.category.trim() || 'Autres articles',
          photoDataUrl: form.photoDataUrl,
          stockQuantity,
          unit: form.unit.trim() || 'pièce',
          purchasePrice,
          salePrice,
          lowStockThreshold,
          active: true,
          variants: parsedVariants,
        });
        showToast('Produit ajouté au catalogue');
      }
      setModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Impossible d’enregistrer le produit.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!form.id) return;
    setSaving(true);
    try {
      await deleteProduct(form.id);
      setModalOpen(false);
      showToast('Produit supprimé');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Impossible de supprimer.');
    } finally {
      setSaving(false);
    }
  };

  const formPurchase = Math.max(0, Number(form.purchasePrice.replace(',', '.')) || 0);
  const formSale = Math.max(0, Math.round(Number(form.salePrice) || 0));
  const formUnitProfit = formSale - formPurchase;
  const formMarginPct = formSale > 0 ? Math.round((formUnitProfit / formSale) * 100) : 0;

  return (
    <div className="min-h-full flex flex-col pos-header-bg">
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-full bg-[#0E2B2E] text-white px-4 py-2.5 text-xs font-semibold shadow-lg">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Header */}
      <div className="px-4 pt-safe pb-5 lg:px-8 lg:pt-6">
        <div className="max-w-6xl mx-auto">
          <div className="flex items-center justify-between gap-2.5">
            <ShopHeaderPill />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('achats')}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/12 hover:bg-white/22 text-white px-3 py-2 text-xs font-semibold transition-all min-h-[40px]"
              >
                <PackagePlus className="w-4 h-4" />
                <span className="hidden sm:inline">Approvisionner</span>
              </button>
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 rounded-full cta-orange-active text-white px-4 py-2 text-xs font-bold transition-all min-h-[40px]"
              >
                <Plus className="w-4 h-4" />
                <span>Ajouter</span>
              </button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold text-white">Catalogue & Stock</h1>
              <p className="text-xs text-white/80 mt-0.5 tabular-nums">
                {products.length} produit(s) · Stock mis à jour automatiquement
              </p>
            </div>

            {lowStockCount > 0 && (
              <button
                type="button"
                onClick={() => setShowOnlyLow((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                  showOnlyLow
                    ? 'bg-amber-400 text-[#0E2B2E]'
                    : 'bg-amber-500/25 border border-amber-300/40 text-amber-100 hover:bg-amber-500/35'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>
                  {lowStockCount} alerte{lowStockCount > 1 ? 's' : ''} stock
                  {outOfStockCount > 0 ? ` (${outOfStockCount} épuisé${outOfStockCount > 1 ? 's' : ''})` : ''}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* White Sheet */}
      <div className="flex-1 bg-white rounded-t-[28px] lg:rounded-t-[32px] px-4 pt-5 pb-24 lg:px-8 lg:py-8 shadow-[0_-8px_30px_rgba(0,40,40,0.14)]">
        <div className="max-w-6xl mx-auto space-y-4">
          {/* Search Bar */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un produit (fil, bouton, fermeture, tissu...)"
              className="w-full rounded-xl border border-slate-200 bg-[#F7F9FA] pl-10 pr-10 py-3 text-sm text-[#0E2B2E] focus:outline-none focus:border-[#006B68] focus:bg-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Effacer la recherche"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Category Filters */}
          {categoriesList.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('ALL');
                  setShowOnlyLow(false);
                }}
                className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                  selectedCategory === 'ALL' && !showOnlyLow
                    ? 'bg-[#006B68] text-white'
                    : 'bg-[#F4F7FA] text-slate-700 hover:bg-[#E8EFF5]'
                }`}
              >
                Tout ({products.length})
              </button>
              {categoriesList.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat);
                    setShowOnlyLow(false);
                  }}
                  className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                    selectedCategory === cat
                      ? 'bg-[#006B68] text-white'
                      : 'bg-[#F4F7FA] text-slate-700 hover:bg-[#E8EFF5]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          {/* Product Grid */}
          {filteredProducts.length === 0 ? (
            <div className="py-14 text-center rounded-2xl border border-dashed border-slate-200 bg-[#F8FAFB]">
              <div className="w-16 h-16 rounded-2xl bg-[#D1EAE7] text-[#006B68] flex items-center justify-center mx-auto mb-4">
                <Package className="w-8 h-8" />
              </div>
              <p className="text-base font-bold text-[#0E2B2E]">
                {products.length === 0
                  ? 'Aucun produit dans votre catalogue'
                  : 'Aucun produit ne correspond à votre recherche'}
              </p>
              <p className="text-sm text-slate-500 mt-1 max-w-sm mx-auto px-4">
                {products.length === 0
                  ? 'Ajoutez vos fils, boutons, tissus et accessoires pour suivre votre stock et votre bénéfice réel.'
                  : 'Modifiez vos filtres ou ajoutez un nouveau produit.'}
              </p>
              {products.length === 0 && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="mt-5 inline-flex items-center gap-2 rounded-full cta-orange-active text-white px-6 py-3 text-sm font-bold"
                >
                  <Plus className="w-4 h-4" />
                  Ajouter mon premier produit
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filteredProducts.map((p) => {
                const isOut = p.stockQuantity <= 0;
                const isLow = !isOut && p.stockQuantity <= p.lowStockThreshold;
                const unitProfit = p.salePrice - p.purchasePrice;

                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => openEditModal(p)}
                    className={`w-full text-left rounded-2xl border p-3.5 transition-all hover:shadow-md active:scale-[0.99] flex gap-3.5 items-start ${
                      isOut
                        ? 'border-rose-200 bg-rose-50/40'
                        : isLow
                          ? 'border-amber-200 bg-amber-50/35'
                          : 'border-slate-200 bg-white hover:border-[#006B68]/40'
                    }`}
                  >
                    {/* Thumbnail */}
                    <div className="w-16 h-16 rounded-xl bg-[#F4F7FA] border border-slate-100 overflow-hidden flex items-center justify-center shrink-0">
                      {p.photoDataUrl ? (
                        <img
                          src={p.photoDataUrl}
                          alt={p.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Package className="w-7 h-7 text-[#006B68]/45" />
                      )}
                    </div>

                    {/* Info */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-bold text-[#0E2B2E] leading-snug truncate">
                          {p.name}
                        </p>
                        <Pencil className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      </div>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {p.category || 'Mercerie'} · par {p.unit}
                      </p>

                      <div className="mt-2 flex items-baseline justify-between gap-2">
                        <span className="text-base font-bold text-[#006B68] tabular-nums">
                          {formatMoney(p.salePrice, settings.currency, true)}
                        </span>
                        <span
                          className={`text-xs font-bold tabular-nums ${
                            isOut
                              ? 'text-rose-600'
                              : isLow
                                ? 'text-amber-700'
                                : 'text-slate-600'
                          }`}
                        >
                          {isOut
                            ? 'Rupture'
                            : `${formatQuantityFr(p.stockQuantity)} ${p.unit}`}
                        </span>
                      </div>

                      <div className="mt-1 pt-1.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                        <span>Achat : {formatUnitPriceFr(p.purchasePrice, settings.currency, true)}</span>
                        <span
                          className={
                            unitProfit >= 0 ? 'font-semibold text-emerald-700' : 'font-semibold text-rose-600'
                          }
                        >
                          Gain : {unitProfit >= 0 ? '+' : ''}
                          {formatMoney(unitProfit, settings.currency, true)}
                        </span>
                      </div>

                      {p.variants && p.variants.length > 0 && (
                        <p className="mt-1.5 text-[11px] font-semibold text-[#006B68] truncate tabular-nums">
                          {p.variants.length} variante{p.variants.length > 1 ? 's' : ''} · dès{' '}
                          {formatMoney(
                            Math.min(p.salePrice, ...p.variants.map((v) => v.salePrice)),
                            settings.currency,
                            true
                          )}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Product Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4">
          <div className="w-full sm:max-w-lg bg-white rounded-t-[28px] sm:rounded-3xl p-5 sm:p-6 shadow-xl max-h-[92vh] overflow-y-auto">
            <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-4 sm:hidden" />

            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-[#0E2B2E]">
                {form.id ? 'Modifier le produit' : 'Nouveau produit'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-10 h-10 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
              {/* Optional Photo Upload */}
              <div className="flex items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="w-20 h-20 rounded-2xl border-2 border-dashed border-slate-200 bg-[#F7F9FA] hover:border-[#006B68] overflow-hidden flex flex-col items-center justify-center text-slate-500 shrink-0 transition-colors"
                >
                  {form.photoDataUrl ? (
                    <img
                      src={form.photoDataUrl}
                      alt="Aperçu produit"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <>
                      <Camera className="w-5 h-5 mb-1 text-[#006B68]" />
                      <span className="text-[10px] font-semibold">Photo</span>
                    </>
                  )}
                </button>
                <div className="text-xs text-slate-500 space-y-1">
                  <p className="font-semibold text-[#0E2B2E]">Photo du produit (facultative)</p>
                  <p>Permet d’identifier rapidement l’article en caisse.</p>
                  {form.photoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, photoDataUrl: '' }))}
                      className="text-rose-600 font-semibold hover:underline"
                    >
                      Retirer la photo
                    </button>
                  )}
                </div>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handlePhotoChange(e)}
                  className="hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nom du produit *
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={form.name}
                  onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="Ex : Bobine fil noir, Fermeture 20cm, Dentelle blanche..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-[#0E2B2E] focus:outline-none focus:border-[#006B68]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Catégorie
                  </label>
                  <input
                    list="product-categories-list"
                    maxLength={64}
                    value={form.category}
                    onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-[#0E2B2E] focus:outline-none focus:border-[#006B68]"
                  />
                  <datalist id="product-categories-list">
                    {DEFAULT_PRODUCT_CATEGORIES.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Unité de vente
                  </label>
                  <select
                    value={form.unit}
                    onChange={(e) => setForm((prev) => ({ ...prev, unit: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0E2B2E] focus:outline-none focus:border-[#006B68]"
                  >
                    {DEFAULT_PRODUCT_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Prix d’achat ({settings.currency})
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    value={form.purchasePrice}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, purchasePrice: e.target.value }))
                    }
                    placeholder="Ex : 300"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold tabular-nums focus:outline-none focus:border-[#006B68]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Prix de vente ({settings.currency}) *
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="1"
                    required
                    value={form.salePrice}
                    onChange={(e) => setForm((prev) => ({ ...prev, salePrice: e.target.value }))}
                    placeholder="Ex : 500"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-bold text-[#006B68] tabular-nums focus:outline-none focus:border-[#006B68]"
                  />
                </div>
              </div>

              {/* Unit Profit Live Preview */}
              {formSale > 0 && (
                <div className="rounded-xl bg-[#F4F7FA] px-3.5 py-2.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-600">Bénéfice unitaire estimé</span>
                  <span
                    className={`font-bold tabular-nums ${
                      formUnitProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    {formUnitProfit >= 0 ? '+' : ''}
                    {formatMoney(formUnitProfit, settings.currency)} ({formMarginPct}%)
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Quantité en stock
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    value={form.stockQuantity}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, stockQuantity: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold tabular-nums focus:outline-none focus:border-[#006B68]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Alerte stock faible (≤)
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    value={form.lowStockThreshold}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, lowStockThreshold: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm tabular-nums focus:outline-none focus:border-[#006B68]"
                  />
                </div>
              </div>

              {/* Variants Section */}
              <div className="pt-2 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[#0E2B2E]">Variantes (facultatif)</p>
                    <p className="text-[11px] text-slate-500">
                      Ex : 50 cm extra, couleur ou taille différente
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddVariantRow}
                    disabled={form.variants.length >= FIELD_LIMITS.maxVariantsPerProduct}
                    className="inline-flex items-center gap-1 rounded-full bg-[#EAF5F3] hover:bg-[#D1EAE7] text-[#005B58] px-3 py-1.5 text-xs font-bold transition-colors shrink-0 disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Ajouter
                  </button>
                </div>

                {form.variants.length > 0 && (
                  <div className="space-y-2.5">
                    {form.variants.map((v) => {
                      const vSale = Math.max(0, Math.round(Number(v.salePrice) || 0));
                      const vPurchase = Math.max(0, Number(v.purchasePrice.replace(',', '.')) || 0);
                      const vProfit = vSale - vPurchase;
                      const factorNum = Math.max(
                        0,
                        Number(v.parentQtyFactor.replace(',', '.')) || 0
                      );

                      return (
                        <div
                          key={v.id}
                          className="rounded-2xl border border-slate-200 bg-[#F8FAFB] p-3 space-y-2.5"
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              maxLength={FIELD_LIMITS.variantNameMax}
                              value={v.name}
                              onChange={(e) => updateVariantRow(v.id, { name: e.target.value })}
                              placeholder="Ex : 50 cm extra, Blanc, Noir..."
                              className="flex-1 min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#0E2B2E] focus:outline-none focus:border-[#006B68]"
                            />
                            <button
                              type="button"
                              onClick={() => removeVariantRow(v.id)}
                              aria-label="Retirer cette variante"
                              className="w-9 h-9 rounded-xl bg-white border border-slate-200 text-rose-500 hover:bg-rose-50 flex items-center justify-center shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                                Prix d’achat ({settings.currency})
                              </label>
                              <input
                                type="number"
                                inputMode="decimal"
                                step="any"
                                min="0"
                                value={v.purchasePrice}
                                onChange={(e) =>
                                  updateVariantRow(v.id, { purchasePrice: e.target.value })
                                }
                                placeholder={
                                  v.stockMode === 'parent' && formPurchase > 0 && factorNum > 0
                                    ? String(Math.round(formPurchase * factorNum * 10000) / 10000)
                                    : '0'
                                }
                                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold tabular-nums focus:outline-none focus:border-[#006B68]"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                                Prix de vente ({settings.currency}) *
                              </label>
                              <input
                                type="number"
                                inputMode="numeric"
                                min="1"
                                value={v.salePrice}
                                onChange={(e) =>
                                  updateVariantRow(v.id, { salePrice: e.target.value })
                                }
                                placeholder={
                                  v.stockMode === 'parent' && formSale > 0 && factorNum > 0
                                    ? String(Math.round(formSale * factorNum))
                                    : 'Ex : 250'
                                }
                                className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-[#006B68] tabular-nums focus:outline-none focus:border-[#006B68]"
                              />
                            </div>
                          </div>

                          {vSale > 0 && (
                            <p className="text-[10px] text-slate-500 tabular-nums text-right">
                              Gain :{' '}
                              <span
                                className={`font-bold ${
                                  vProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                                }`}
                              >
                                {vProfit >= 0 ? '+' : ''}
                                {formatMoney(vProfit, settings.currency)}
                              </span>
                            </p>
                          )}

                          {/* Stock Mode Selector */}
                          <div className="space-y-1.5">
                            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-200/70">
                              <button
                                type="button"
                                onClick={() => updateVariantRow(v.id, { stockMode: 'parent' })}
                                className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-colors ${
                                  v.stockMode === 'parent'
                                    ? 'bg-white text-[#005B58] shadow-xs'
                                    : 'text-slate-600'
                                }`}
                              >
                                Du stock produit
                              </button>
                              <button
                                type="button"
                                onClick={() => updateVariantRow(v.id, { stockMode: 'own' })}
                                className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-colors ${
                                  v.stockMode === 'own'
                                    ? 'bg-white text-[#005B58] shadow-xs'
                                    : 'text-slate-600'
                                }`}
                              >
                                Stock propre
                              </button>
                            </div>

                            {v.stockMode === 'parent' ? (
                              <div className="flex items-center gap-2">
                                <div className="flex-1 min-w-0">
                                  <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                                    Qté déduite ({form.unit})
                                  </label>
                                  <input
                                    type="number"
                                    inputMode="decimal"
                                    step="any"
                                    min="0.01"
                                    value={v.parentQtyFactor}
                                    onChange={(e) =>
                                      updateVariantRow(v.id, { parentQtyFactor: e.target.value })
                                    }
                                    placeholder="0.5"
                                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold tabular-nums focus:outline-none focus:border-[#006B68]"
                                  />
                                </div>
                                <p className="flex-1 text-[10px] text-slate-500 leading-snug pt-3">
                                  Ex : <strong className="text-[#0E2B2E]">0.5</strong> pour 50 cm
                                  extra sur un produit en {form.unit}.
                                </p>
                              </div>
                            ) : (
                              <div>
                                <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                                  Quantité en stock (cette variante)
                                </label>
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  step="any"
                                  min="0"
                                  value={v.stockQuantity}
                                  onChange={(e) =>
                                    updateVariantRow(v.id, { stockQuantity: e.target.value })
                                  }
                                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold tabular-nums focus:outline-none focus:border-[#006B68]"
                                />
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {errorMsg && (
                <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                  {errorMsg}
                </p>
              )}

              <div className="pt-2 flex items-center gap-2.5">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 h-12 rounded-full cta-orange-active text-white font-bold text-sm transition-all disabled:opacity-60"
                >
                  {saving
                    ? 'Enregistrement...'
                    : form.id
                      ? 'Enregistrer les modifications'
                      : 'Ajouter au catalogue'}
                </button>

                {form.id &&
                  (!confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      aria-label="Supprimer ce produit"
                      className="w-12 h-12 rounded-full bg-red-50 text-red-600 hover:bg-red-100 flex items-center justify-center shrink-0"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleDelete()}
                      className="px-4 h-12 rounded-full bg-red-600 text-white font-semibold text-xs hover:bg-red-700 shrink-0"
                    >
                      Confirmer
                    </button>
                  ))}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
