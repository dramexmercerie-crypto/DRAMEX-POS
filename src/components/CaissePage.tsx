import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  Calculator,
  CheckCircle2,
  Delete,
  Minus,
  Package,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { usePos } from '../context/PosContext';
import { AppPage, ProductItem, SaleLineItem } from '../types';
import {
  evaluateKeypadExpression,
  formatKeypadDisplay,
  formatMoney,
  formatQuantityFr,
  getTodayStr,
} from '../utils/finance';
import { PaymentSheetModal } from './Modals';
import { ShopHeaderPill } from './ShopHeaderPill';

interface CaissePageProps {
  onNavigate: (page: AppPage) => void;
}

const QUICK_AMOUNTS = [200, 500, 1000, 2000, 5000] as const;

function isOperator(ch: string): boolean {
  return ch === '+' || ch === '×';
}

type CaisseMode = 'keypad' | 'products';

interface CartEntry {
  product: ProductItem;
  quantity: number;
}

export const CaissePage: React.FC<CaissePageProps> = ({ onNavigate }) => {
  const { transactions, products, settings, balances, hideBalances } = usePos();
  const [mode, setMode] = useState<CaisseMode>('keypad');

  // Keypad mode state
  const [expression, setExpression] = useState('');

  // Product cart mode state
  const [productSearch, setProductSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState('ALL');
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [discountStr, setDiscountStr] = useState('');

  const [paymentOpen, setPaymentOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const keypadTotal = useMemo(() => evaluateKeypadExpression(expression), [expression]);
  const hasFormula = expression.includes('+') || expression.includes('×');

  const todaySalesTotal = useMemo(() => {
    const today = getTodayStr();
    return transactions
      .filter((t) => t.type === 'sale' && t.status !== 'cancelled' && t.dateStr === today)
      .reduce((acc, t) => acc + t.amount, 0);
  }, [transactions]);

  // Cart derived totals
  const cartItemsCount = useMemo(
    () => cart.reduce((sum, entry) => sum + entry.quantity, 0),
    [cart]
  );

  const cartSubtotal = useMemo(
    () =>
      Math.round(
        cart.reduce((sum, entry) => sum + entry.product.salePrice * entry.quantity, 0)
      ),
    [cart]
  );

  const cartCostTotal = useMemo(
    () =>
      Math.round(
        cart.reduce((sum, entry) => sum + entry.product.purchasePrice * entry.quantity, 0)
      ),
    [cart]
  );

  const discountAmount = useMemo(() => {
    const raw = Math.max(0, Math.round(Number(discountStr) || 0));
    return Math.min(raw, Math.max(0, cartSubtotal - 1));
  }, [discountStr, cartSubtotal]);

  const cartTotal = useMemo(
    () => Math.max(0, cartSubtotal - discountAmount),
    [cartSubtotal, discountAmount]
  );

  const saleLineItems = useMemo<SaleLineItem[]>(() => {
    return cart.map((entry) => ({
      productId: entry.product.id,
      name: entry.product.name,
      unit: entry.product.unit || 'pièce',
      quantity: Math.round(entry.quantity * 100) / 100,
      unitPrice: entry.product.salePrice,
      unitCost: entry.product.purchasePrice,
      lineTotal: Math.round(entry.product.salePrice * entry.quantity),
      lineCost: Math.round(entry.product.purchasePrice * entry.quantity),
    }));
  }, [cart]);

  const activeProducts = useMemo(() => products.filter((p) => p.active), [products]);

  const productCategories = useMemo(() => {
    const set = new Set<string>();
    for (const p of activeProducts) {
      if (p.category) set.add(p.category);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [activeProducts]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return activeProducts.filter((p) => {
      if (selectedCat !== 'ALL' && p.category !== selectedCat) return false;
      if (q) {
        const hay = `${p.name} ${p.category} ${p.unit}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeProducts, productSearch, selectedCat]);

  const getCartQty = (productId: string) =>
    cart.find((c) => c.product.id === productId)?.quantity || 0;

  const addToCart = (product: ProductItem) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.product.id === product.id);
      if (idx === -1) {
        return [...prev, { product, quantity: 1 }];
      }
      return prev.map((c, i) =>
        i === idx ? { ...c, quantity: Math.round((c.quantity + 1) * 100) / 100 } : c
      );
    });
  };

  const changeCartQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) =>
          c.product.id === productId
            ? { ...c, quantity: Math.round((c.quantity + delta) * 100) / 100 }
            : c
        )
        .filter((c) => c.quantity > 0)
    );
  };

  const clearCart = () => {
    setCart([]);
    setDiscountStr('');
  };

  // Keypad handlers
  const appendDigit = useCallback((digit: string) => {
    setExpression((prev) => {
      const segments = prev.split(/[+×]/);
      const currentSegment = segments[segments.length - 1] || '';
      if (currentSegment.length >= 9) return prev;
      if (currentSegment === '0') {
        if (digit === '0' || digit === '00') return prev;
        return prev.slice(0, -1) + digit;
      }
      if (digit === '00' && currentSegment === '') {
        return prev + '0';
      }
      if (digit === '00' && currentSegment.length >= 8) {
        return prev + '0';
      }
      return prev + digit;
    });
  }, []);

  const appendOperator = useCallback((op: '+' | '×') => {
    setExpression((prev) => {
      if (!prev) return prev;
      const last = prev[prev.length - 1];
      if (isOperator(last)) {
        return prev.slice(0, -1) + op;
      }
      return prev + op;
    });
  }, []);

  const appendQuickAmount = useCallback((val: number) => {
    setExpression((prev) => {
      if (!prev) return String(val);
      const last = prev[prev.length - 1];
      if (isOperator(last)) return `${prev}${val}`;
      return `${prev}+${val}`;
    });
  }, []);

  const handleClear = useCallback(() => {
    setExpression('');
  }, []);

  const handleBackspace = useCallback(() => {
    setExpression((prev) => prev.slice(0, -1));
  }, []);

  const checkoutAmount = mode === 'products' ? cartTotal : keypadTotal;

  const openCheckout = useCallback(() => {
    if (checkoutAmount <= 0) return;
    setPaymentOpen(true);
  }, [checkoutAmount]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (paymentOpen || mode !== 'keypad') return;
      if (
        document.activeElement &&
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)
      ) {
        return;
      }
      if (/^[0-9]$/.test(e.key)) {
        appendDigit(e.key);
      } else if (e.key === '+') {
        e.preventDefault();
        appendOperator('+');
      } else if (e.key === '*' || e.key === 'x' || e.key === 'X') {
        e.preventDefault();
        appendOperator('×');
      } else if (e.key === 'Backspace') {
        handleBackspace();
      } else if (e.key === 'Escape') {
        handleClear();
      } else if (e.key === 'Enter' && keypadTotal > 0) {
        e.preventDefault();
        openCheckout();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    paymentOpen,
    mode,
    appendDigit,
    appendOperator,
    handleBackspace,
    handleClear,
    openCheckout,
    keypadTotal,
  ]);

  const handleSaleSuccess = (methodName: string, amount: number) => {
    setPaymentOpen(false);
    if (mode === 'products') {
      clearCart();
    } else {
      setExpression('');
    }
    setToast(`Encaissé ${formatMoney(amount, settings.currency)} · ${methodName}`);
    setTimeout(() => setToast(null), 3200);
  };

  const displayStr = formatKeypadDisplay(expression);
  const formattedTotal = formatMoney(checkoutAmount, settings.currency, true);
  const mainReadout = hasFormula ? formatMoney(keypadTotal, settings.currency, true) : displayStr;

  return (
    <div className="h-[100dvh] flex flex-col overflow-hidden pos-header-bg pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">
      {/* Toast confirmation */}
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-full bg-[#0E2B2E] text-white px-4 py-2.5 text-xs font-semibold shadow-xl border border-white/10">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="whitespace-nowrap">{toast}</span>
        </div>
      )}

      {/* Teal Header Zone */}
      <div className="shrink-0 px-4 pt-safe pb-3.5 lg:px-8 lg:pt-5 lg:pb-4">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center justify-between gap-2">
            <ShopHeaderPill />

            {/* Mode Switcher: Clavier | Produits */}
            <div className="inline-flex items-center p-1 rounded-full bg-white/15 border border-white/20">
              <button
                type="button"
                onClick={() => setMode('keypad')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-all min-h-[34px] ${
                  mode === 'keypad'
                    ? 'bg-white text-[#005B58] shadow-xs'
                    : 'text-white/90 hover:text-white'
                }`}
              >
                <Calculator className="w-3.5 h-3.5" />
                <span>Clavier</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('products')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-all min-h-[34px] ${
                  mode === 'products'
                    ? 'bg-white text-[#005B58] shadow-xs'
                    : 'text-white/90 hover:text-white'
                }`}
              >
                <Package className="w-3.5 h-3.5" />
                <span>Produits</span>
                {cartItemsCount > 0 && (
                  <span className="ml-0.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF9500] text-white text-[10px] font-bold tabular-nums">
                    {formatQuantityFr(cartItemsCount)}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Readout Strip */}
          {mode === 'keypad' ? (
            <div className="mt-3.5 lg:mt-4 flex items-end justify-between gap-4 px-0.5 min-h-[60px]">
              <div className="pb-1 min-w-0 shrink-0">
                <p className="text-[11px] font-medium text-white/75 truncate">
                  {settings.shopName}
                </p>
                <p className="text-xs text-white/90 font-medium tabular-nums mt-0.5 whitespace-nowrap">
                  Jour :{' '}
                  <strong className="font-bold text-white">
                    {hideBalances ? '•••• F' : formatMoney(todaySalesTotal, settings.currency, true)}
                  </strong>
                </p>
                <p className="hidden lg:block text-[11px] text-white/70 tabular-nums mt-0.5">
                  Espèces :{' '}
                  {hideBalances ? '••••' : formatMoney(balances.cashBalance, settings.currency, true)} · Wave :{' '}
                  {hideBalances ? '••••' : formatMoney(balances.waveBalance, settings.currency, true)} · Orange :{' '}
                  {hideBalances ? '••••' : formatMoney(balances.orangeBalance, settings.currency, true)}
                </p>
              </div>

              <div className="text-right min-w-0 flex-1">
                <p
                  className={`text-xs sm:text-sm font-medium tabular-nums truncate mb-1 min-h-[18px] ${
                    hasFormula ? 'text-white/85' : 'text-transparent select-none'
                  }`}
                >
                  {hasFormula ? displayStr : '0'}
                </p>
                <p
                  className={`text-white font-bold tracking-tight tabular-nums leading-none whitespace-nowrap overflow-hidden text-ellipsis ${
                    mainReadout.length > 12
                      ? 'text-3xl sm:text-4xl'
                      : mainReadout.length > 9
                        ? 'text-4xl sm:text-5xl'
                        : 'text-[46px] sm:text-[54px]'
                  }`}
                >
                  {mainReadout}
                </p>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-medium text-white/75">
                  Vente par articles · Stock déduit automatiquement
                </p>
                <p className="text-sm font-bold text-white tabular-nums mt-0.5">
                  Jour :{' '}
                  {hideBalances ? '•••• F' : formatMoney(todaySalesTotal, settings.currency, true)}
                </p>
              </div>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={clearCart}
                  className="inline-flex items-center gap-1 rounded-full bg-white/15 hover:bg-white/25 text-white px-3 py-1.5 text-xs font-semibold"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Vider
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Main White Sheet */}
      <div className="flex-1 min-h-0 flex flex-col bg-white rounded-t-[28px] lg:rounded-t-[32px] px-3.5 pt-3.5 pb-3.5 sm:px-5 sm:pt-4 sm:pb-5 lg:px-8 lg:py-5 shadow-[0_-8px_30px_rgba(0,40,40,0.16)]">
        {mode === 'keypad' ? (
          /* FULL-SCREEN COMFORTABLE 4×4 KEYPAD (Preserved exactly as requested) */
          <div className="flex-1 min-h-0 w-full max-w-2xl mx-auto flex flex-col">
            <div className="shrink-0 flex items-center gap-2 overflow-x-auto no-scrollbar pb-3 -mx-0.5 px-0.5">
              {QUICK_AMOUNTS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => appendQuickAmount(val)}
                  className="shrink-0 flex-1 min-w-[72px] h-10 px-3 rounded-xl bg-[#F3F7F9] hover:bg-[#E6EFF3] active:scale-[0.97] border border-[#E2EAEF] text-[13px] font-semibold text-[#0E3A40] tabular-nums transition-all whitespace-nowrap"
                >
                  +{formatMoney(val, settings.currency, true)}
                </button>
              ))}
            </div>

            <div className="flex-1 min-h-0 grid grid-cols-4 grid-rows-4 gap-2.5 sm:gap-3.5">
              <button
                type="button"
                onClick={() => appendDigit('1')}
                className="keypad-key rounded-2xl sm:rounded-3xl text-[#0E2B2E] text-[28px] sm:text-[32px] font-semibold tabular-nums flex items-center justify-center select-none min-h-[54px]"
              >
                1
              </button>
              <button
                type="button"
                onClick={() => appendDigit('2')}
                className="keypad-key rounded-2xl sm:rounded-3xl text-[#0E2B2E] text-[28px] sm:text-[32px] font-semibold tabular-nums flex items-center justify-center select-none min-h-[54px]"
              >
                2
              </button>
              <button
                type="button"
                onClick={() => appendDigit('3')}
                className="keypad-key rounded-2xl sm:rounded-3xl text-[#0E2B2E] text-[28px] sm:text-[32px] font-semibold tabular-nums flex items-center justify-center select-none min-h-[54px]"
              >
                3
              </button>
              <button
                type="button"
                onClick={handleBackspace}
                aria-label="Effacer le dernier chiffre"
                className="keypad-key rounded-2xl sm:rounded-3xl text-rose-600 flex items-center justify-center select-none min-h-[54px]"
              >
                <Delete className="w-7 h-7 sm:w-8 sm:h-8" />
              </button>

              <button
                type="button"
                onClick={() => appendDigit('4')}
                className="keypad-key rounded-2xl sm:rounded-3xl text-[#0E2B2E] text-[28px] sm:text-[32px] font-semibold tabular-nums flex items-center justify-center select-none min-h-[54px]"
              >
                4
              </button>
              <button
                type="button"
                onClick={() => appendDigit('5')}
                className="keypad-key rounded-2xl sm:rounded-3xl text-[#0E2B2E] text-[28px] sm:text-[32px] font-semibold tabular-nums flex items-center justify-center select-none min-h-[54px]"
              >
                5
              </button>
              <button
                type="button"
                onClick={() => appendDigit('6')}
                className="keypad-key rounded-2xl sm:rounded-3xl text-[#0E2B2E] text-[28px] sm:text-[32px] font-semibold tabular-nums flex items-center justify-center select-none min-h-[54px]"
              >
                6
              </button>
              <button
                type="button"
                onClick={() => appendOperator('×')}
                aria-label="Multiplier"
                className="keypad-key-accent rounded-2xl sm:rounded-3xl text-[#005B58] text-[34px] sm:text-[38px] font-medium flex items-center justify-center select-none min-h-[54px]"
              >
                ×
              </button>

              <button
                type="button"
                onClick={() => appendDigit('7')}
                className="keypad-key rounded-2xl sm:rounded-3xl text-[#0E2B2E] text-[28px] sm:text-[32px] font-semibold tabular-nums flex items-center justify-center select-none min-h-[54px]"
              >
                7
              </button>
              <button
                type="button"
                onClick={() => appendDigit('8')}
                className="keypad-key rounded-2xl sm:rounded-3xl text-[#0E2B2E] text-[28px] sm:text-[32px] font-semibold tabular-nums flex items-center justify-center select-none min-h-[54px]"
              >
                8
              </button>
              <button
                type="button"
                onClick={() => appendDigit('9')}
                className="keypad-key rounded-2xl sm:rounded-3xl text-[#0E2B2E] text-[28px] sm:text-[32px] font-semibold tabular-nums flex items-center justify-center select-none min-h-[54px]"
              >
                9
              </button>

              <button
                type="button"
                onClick={() => appendOperator('+')}
                aria-label="Ajouter un montant"
                className="keypad-key-accent row-span-2 rounded-2xl sm:rounded-3xl text-[#005B58] text-[40px] sm:text-[44px] font-medium flex items-center justify-center select-none"
              >
                +
              </button>

              <button
                type="button"
                onClick={handleClear}
                className="keypad-key-accent rounded-2xl sm:rounded-3xl text-[#005B58] text-xl sm:text-2xl font-bold tracking-tight flex items-center justify-center select-none min-h-[54px]"
              >
                AC
              </button>
              <button
                type="button"
                onClick={() => appendDigit('0')}
                className="keypad-key rounded-2xl sm:rounded-3xl text-[#0E2B2E] text-[28px] sm:text-[32px] font-semibold tabular-nums flex items-center justify-center select-none min-h-[54px]"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => appendDigit('00')}
                className="keypad-key rounded-2xl sm:rounded-3xl text-[#0E2B2E] text-[24px] sm:text-[26px] font-semibold tabular-nums flex items-center justify-center select-none min-h-[54px]"
              >
                00
              </button>
            </div>

            <button
              type="button"
              onClick={openCheckout}
              disabled={keypadTotal <= 0}
              className={`shrink-0 mt-3.5 sm:mt-4 w-full h-[60px] sm:h-[64px] rounded-full font-bold text-base sm:text-lg flex items-center justify-center gap-2.5 transition-all ${
                keypadTotal > 0
                  ? 'cta-orange-active text-white cursor-pointer'
                  : 'bg-[#FDEBD0] border border-[#F5D3A0] text-[#9A5B00] cursor-not-allowed'
              }`}
            >
              <span>{keypadTotal > 0 ? `Encaisser · ${formattedTotal}` : 'Encaisser'}</span>
              <ArrowDown className="w-5 h-5" />
            </button>
          </div>
        ) : (
          /* MULTI-PRODUCT QUICK CART MODE */
          <div className="flex-1 min-h-0 w-full max-w-3xl mx-auto flex flex-col">
            {/* Search & Category Row */}
            <div className="shrink-0 space-y-2 pb-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Rechercher un article (fil, bouton, fermeture...)"
                  className="w-full rounded-xl border border-slate-200 bg-[#F7F9FA] pl-10 pr-9 py-2.5 text-sm text-[#0E2B2E] focus:outline-none focus:border-[#006B68] focus:bg-white"
                />
                {productSearch && (
                  <button
                    type="button"
                    onClick={() => setProductSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {productCategories.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  <button
                    type="button"
                    onClick={() => setSelectedCat('ALL')}
                    className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                      selectedCat === 'ALL'
                        ? 'bg-[#006B68] text-white'
                        : 'bg-[#F4F7FA] text-slate-700'
                    }`}
                  >
                    Tout
                  </button>
                  {productCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCat(cat)}
                      className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                        selectedCat === cat
                          ? 'bg-[#006B68] text-white'
                          : 'bg-[#F4F7FA] text-slate-700'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Scrollable Product Grid */}
            <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 pb-2">
              {activeProducts.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-6 py-8">
                  <div className="w-14 h-14 rounded-2xl bg-[#D1EAE7] text-[#006B68] flex items-center justify-center mb-3">
                    <Package className="w-7 h-7" />
                  </div>
                  <p className="text-sm font-bold text-[#0E2B2E]">Catalogue vide</p>
                  <p className="text-xs text-slate-500 mt-1 max-w-xs">
                    Ajoutez vos produits dans l’onglet Produits pour vendre avec déduction de stock et calcul du bénéfice réel.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('produits')}
                    className="mt-4 rounded-full bg-[#006B68] text-white px-5 py-2.5 text-xs font-bold"
                  >
                    Aller à Produits
                  </button>
                </div>
              ) : filteredProducts.length === 0 ? (
                <p className="text-center text-xs text-slate-500 py-10">
                  Aucun article trouvé pour « {productSearch} ».
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {filteredProducts.map((p) => {
                    const qtyInCart = getCartQty(p.id);
                    const isOut = p.stockQuantity <= 0;
                    return (
                      <div
                        key={p.id}
                        className={`rounded-2xl border p-2.5 flex flex-col justify-between transition-all ${
                          qtyInCart > 0
                            ? 'border-[#006B68] bg-[#F1F9F8] shadow-xs'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => addToCart(p)}
                          className="text-left w-full"
                        >
                          <div className="flex items-center gap-2">
                            <div className="w-11 h-11 rounded-xl bg-[#F4F7FA] overflow-hidden flex items-center justify-center shrink-0">
                              {p.photoDataUrl ? (
                                <img
                                  src={p.photoDataUrl}
                                  alt={p.name}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Package className="w-5 h-5 text-[#006B68]/45" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-[#0E2B2E] leading-tight line-clamp-2">
                                {p.name}
                              </p>
                              <p
                                className={`text-[10px] font-semibold mt-0.5 tabular-nums ${
                                  isOut ? 'text-rose-600' : 'text-slate-500'
                                }`}
                              >
                                {isOut
                                  ? 'Rupture'
                                  : `Stock : ${formatQuantityFr(p.stockQuantity)} ${p.unit}`}
                              </p>
                            </div>
                          </div>
                          <p className="mt-2 text-sm font-bold text-[#006B68] tabular-nums">
                            {formatMoney(p.salePrice, settings.currency, true)}
                            <span className="text-[10px] font-medium text-slate-500">
                              {' '}
                              / {p.unit}
                            </span>
                          </p>
                        </button>

                        {qtyInCart > 0 ? (
                          <div className="mt-2 flex items-center justify-between gap-1 bg-white rounded-xl border border-[#006B68]/30 p-1">
                            <button
                              type="button"
                              onClick={() => changeCartQty(p.id, -1)}
                              aria-label="Retirer 1"
                              className="w-8 h-8 rounded-lg bg-[#F4F7FA] hover:bg-slate-200 text-[#0E2B2E] flex items-center justify-center"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-xs font-bold text-[#0E2B2E] tabular-nums">
                              {formatQuantityFr(qtyInCart)}
                            </span>
                            <button
                              type="button"
                              onClick={() => changeCartQty(p.id, 1)}
                              aria-label="Ajouter 1"
                              className="w-8 h-8 rounded-lg bg-[#006B68] text-white flex items-center justify-center"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => addToCart(p)}
                            className="mt-2 w-full h-9 rounded-xl bg-[#F4F7FA] hover:bg-[#E2ECEB] text-[#005B58] text-xs font-bold flex items-center justify-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Ajouter
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Cart Summary + Optional Discount + Checkout Button */}
            <div className="shrink-0 pt-2.5 border-t border-slate-200 space-y-2.5">
              {cart.length > 0 && (
                <div className="flex items-center justify-between gap-3">
                  <div className="text-xs text-slate-600 tabular-nums">
                    Sous-total :{' '}
                    <strong className="text-[#0E2B2E]">
                      {formatMoney(cartSubtotal, settings.currency, true)}
                    </strong>
                    {discountAmount > 0 && (
                      <span className="ml-2 text-rose-600 font-semibold">
                        −{formatMoney(discountAmount, settings.currency, true)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label
                      htmlFor="cart-discount"
                      className="text-[11px] font-semibold text-slate-500 whitespace-nowrap"
                    >
                      Remise
                    </label>
                    <input
                      id="cart-discount"
                      type="number"
                      inputMode="numeric"
                      min="0"
                      value={discountStr}
                      onChange={(e) => setDiscountStr(e.target.value)}
                      placeholder="0"
                      className="w-24 rounded-lg border border-slate-200 bg-[#F7F9FA] px-2.5 py-1.5 text-xs font-bold text-[#0E2B2E] text-right tabular-nums focus:outline-none focus:border-[#006B68]"
                    />
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={openCheckout}
                disabled={cartTotal <= 0}
                className={`w-full h-[58px] rounded-full font-bold text-base flex items-center justify-center gap-2 transition-all ${
                  cartTotal > 0
                    ? 'cta-orange-active text-white cursor-pointer'
                    : 'bg-[#FDEBD0] border border-[#F5D3A0] text-[#9A5B00] cursor-not-allowed'
                }`}
              >
                <span>
                  {cartTotal > 0
                    ? `Encaisser (${formatQuantityFr(cartItemsCount)}) · ${formattedTotal}`
                    : 'Sélectionner des produits'}
                </span>
                <ArrowDown className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}
      </div>

      <PaymentSheetModal
        open={paymentOpen}
        amount={checkoutAmount}
        expression={mode === 'keypad' ? expression : ''}
        items={mode === 'products' ? saleLineItems : undefined}
        subtotal={mode === 'products' ? cartSubtotal : checkoutAmount}
        discount={mode === 'products' ? discountAmount : 0}
        costTotal={mode === 'products' ? cartCostTotal : 0}
        hasRealCost={mode === 'products' && saleLineItems.length > 0}
        onClose={() => setPaymentOpen(false)}
        onSuccess={handleSaleSuccess}
      />
    </div>
  );
};
