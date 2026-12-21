import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Ban,
  Banknote,
  Check,
  PackagePlus,
  ReceiptText,
  Smartphone,
  Trash2,
  UserMinus,
  Wallet,
  X,
} from 'lucide-react';
import { usePos } from '../context/PosContext';
import {
  AppPage,
  PaymentChannel,
  PaymentMethodItem,
  SaleLineItem,
  TransactionRecord,
  TransferDirection,
} from '../types';
import {
  formatKeypadDisplay,
  formatMoney,
  formatQuantityFr,
  formatSaleItemUnit,
  formatUnitPriceFr,
  getTodayStr,
} from '../utils/finance';

interface PaymentSheetModalProps {
  open: boolean;
  amount: number;
  expression: string;
  items?: SaleLineItem[];
  subtotal?: number;
  discount?: number;
  costTotal?: number;
  hasRealCost?: boolean;
  defaultDescription?: string;
  onClose: () => void;
  onSuccess: (methodName: string, amount: number) => void;
}

export const PaymentSheetModal: React.FC<PaymentSheetModalProps> = ({
  open,
  amount,
  expression,
  items,
  subtotal,
  discount,
  costTotal,
  hasRealCost,
  defaultDescription,
  onClose,
  onSuccess,
}) => {
  const { paymentMethods, settings, addTransaction } = usePos();
  const [description, setDescription] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDescription(defaultDescription || '');
      setSavingId(null);
      setErrorMsg(null);
    }
  }, [open, defaultDescription]);

  if (!open) return null;

  const activeMethods = paymentMethods.filter((m) => m.active);
  const hasItems = Array.isArray(items) && items.length > 0;

  const handleSelectMethod = async (method: PaymentMethodItem) => {
    if (savingId) return;
    setSavingId(method.id);
    setErrorMsg(null);
    try {
      const autoDesc = hasItems
        ? items!
            .slice(0, 3)
            .map((it) => `${formatQuantityFr(it.quantity)}× ${it.name}`)
            .join(', ') + (items!.length > 3 ? ` (+${items!.length - 3})` : '')
        : 'Vente mercerie';

      await addTransaction({
        type: 'sale',
        amount,
        paymentMethodId: method.id,
        paymentMethodName: method.name,
        paymentChannel: method.channel,
        transferDirection: 'none',
        description: description.trim() || autoDesc,
        expression,
        items: hasItems ? items : [],
        subtotal: subtotal ?? amount,
        discount: discount ?? 0,
        costTotal: hasItems ? costTotal ?? 0 : 0,
        hasRealCost: Boolean(hasRealCost || hasItems),
        status: 'completed',
        dateStr: getTodayStr(),
        occurredAt: Date.now(),
      });
      onSuccess(method.name, amount);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Impossible d'enregistrer la vente.");
      setSavingId(null);
    }
  };

  const getMethodIcon = (m: PaymentMethodItem) => {
    if (m.channel === 'cash') return <Banknote className="w-5 h-5" />;
    if (m.id === 'orange_money' || m.id === 'wave') return <Smartphone className="w-5 h-5" />;
    return <Wallet className="w-5 h-5" />;
  };

  const getMethodBadgeStyle = (m: PaymentMethodItem) => {
    if (m.id === 'cash') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (m.id === 'orange_money') return 'bg-orange-50 text-orange-700 border-orange-200';
    if (m.id === 'wave') return 'bg-sky-50 text-sky-700 border-sky-200';
    return 'bg-teal-50 text-[#006B68] border-teal-200';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-md bg-white rounded-t-[28px] sm:rounded-3xl p-5 sm:p-6 shadow-xl max-h-[92vh] overflow-y-auto">
        <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">Montant à encaisser</p>
            <p className="text-3xl font-bold text-[#0E2B2E] tabular-nums mt-0.5">
              {formatMoney(amount, settings.currency)}
            </p>
            {discount && discount > 0 ? (
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                Sous-total {formatMoney(subtotal ?? amount + discount, settings.currency, true)} · Remise −
                {formatMoney(discount, settings.currency, true)}
              </p>
            ) : (
              expression &&
              (expression.includes('+') || expression.includes('×')) && (
                <p className="text-xs text-slate-500 mt-1 tabular-nums">
                  Détail : {formatKeypadDisplay(expression)}
                </p>
              )
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-10 h-10 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center hover:bg-slate-200 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {hasItems && (
          <div className="mt-3 rounded-xl bg-[#F4F7FA] p-3 max-h-28 overflow-y-auto space-y-1">
            {items!.map((it) => (
              <div
                key={it.variantId ? `${it.productId}__${it.variantId}` : it.productId}
                className="flex items-start justify-between text-xs text-[#0E2B2E] gap-2"
              >
                <span className="break-words leading-snug min-w-0 flex-1">
                  {formatQuantityFr(it.quantity)} {formatSaleItemUnit(it, it.quantity)} · {it.name}
                </span>
                <span className="font-semibold tabular-nums shrink-0">
                  {formatMoney(it.lineTotal, settings.currency, true)}
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="mt-4">
          <label htmlFor="sale-desc" className="block text-xs font-medium text-slate-600 mb-1.5">
            Description de la vente (facultatif)
          </label>
          <input
            id="sale-desc"
            type="text"
            maxLength={250}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ex : Fil, boutons, fermeture éclair..."
            className="w-full rounded-xl border border-slate-200 bg-[#F7F9FA] px-3.5 py-2.5 text-sm text-[#0E2B2E] placeholder:text-slate-400 focus:outline-none focus:border-[#006B68] focus:bg-white transition-colors"
          />
        </div>

        {errorMsg && (
          <p className="mt-3 text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
            {errorMsg}
          </p>
        )}

        <div className="mt-5">
          <p className="text-xs font-semibold text-slate-500 mb-2.5">
            Choisir le mode de paiement
          </p>
          <div className="grid grid-cols-1 gap-2.5">
            {activeMethods.map((method) => (
              <button
                key={method.id}
                type="button"
                disabled={!!savingId}
                onClick={() => void handleSelectMethod(method)}
                className="flex items-center justify-between w-full rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-left hover:border-[#006B68] hover:bg-[#F3F8F8] active:scale-[0.99] transition-all min-h-[56px]"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${getMethodBadgeStyle(method)}`}
                  >
                    {getMethodIcon(method)}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[#0E2B2E]">{method.name}</p>
                    <p className="text-xs text-slate-500">
                      {method.channel === 'cash' ? 'Caisse espèces' : 'Portefeuille numérique'}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-[#006B68]">
                  {savingId === method.id ? 'Enregistrement...' : 'Valider'}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

interface RetraitTransferModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const RetraitTransferModal: React.FC<RetraitTransferModalProps> = ({
  open,
  onClose,
  onSuccess,
}) => {
  const { paymentMethods, settings, balances, addTransaction } = usePos();
  const [direction, setDirection] = useState<TransferDirection>('digital_to_cash');
  const [amountStr, setAmountStr] = useState('');
  const [methodId, setMethodId] = useState('wave');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDirection('digital_to_cash');
      setAmountStr('');
      setDescription('');
      setErrorMsg(null);
      setSaving(false);
    }
  }, [open]);

  if (!open) return null;

  const digitalMethods = paymentMethods.filter((m) => m.channel === 'digital' && m.active);
  const selectedMethod =
    digitalMethods.find((m) => m.id === methodId) || digitalMethods[0] || paymentMethods[1];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Math.round(Number(amountStr));
    if (!amount || amount <= 0) {
      setErrorMsg('Saisissez un montant valide.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      await addTransaction({
        type: 'transfer',
        amount,
        paymentMethodId: selectedMethod?.id || 'wave',
        paymentMethodName: selectedMethod?.name || 'Wave',
        paymentChannel: 'digital',
        transferDirection: direction,
        description:
          description.trim() ||
          (direction === 'digital_to_cash'
            ? `Transfert ${selectedMethod?.name || 'Digital'} → Espèces`
            : `Dépôt Espèces → ${selectedMethod?.name || 'Digital'}`),
        dateStr: getTodayStr(),
        occurredAt: Date.now(),
      });
      onSuccess();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors du transfert.');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-md bg-white rounded-t-[28px] sm:rounded-3xl p-5 sm:p-6 shadow-xl">
        <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[#D1EAE7] text-[#006B68] flex items-center justify-center">
              <ArrowLeftRight className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[#0E2B2E]">Transfert interne de caisse</h2>
              <p className="text-xs text-slate-500">Jamais compté comme vente ni dépense</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setDirection('digital_to_cash')}
              className={`py-2 px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                direction === 'digital_to_cash'
                  ? 'bg-white text-[#006B68] shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              Mobile → Espèces
            </button>
            <button
              type="button"
              onClick={() => setDirection('cash_to_digital')}
              className={`py-2 px-2.5 rounded-lg text-xs font-semibold transition-colors ${
                direction === 'cash_to_digital'
                  ? 'bg-white text-[#006B68] shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              Espèces → Mobile
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 text-[11px] text-slate-600 bg-[#F4F7FA] rounded-xl p-2.5 text-center">
            <div>
              <p className="text-slate-500">Espèces</p>
              <p className="font-bold text-[#0E2B2E] tabular-nums mt-0.5">
                {formatMoney(balances.cashBalance, settings.currency, true)}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Wave</p>
              <p className="font-bold text-sky-700 tabular-nums mt-0.5">
                {formatMoney(balances.waveBalance, settings.currency, true)}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Orange</p>
              <p className="font-bold text-orange-700 tabular-nums mt-0.5">
                {formatMoney(balances.orangeBalance, settings.currency, true)}
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Montant ({settings.currency})
            </label>
            <input
              type="number"
              inputMode="numeric"
              min="1"
              required
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              placeholder="Ex : 25 000"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-3 text-lg font-bold text-[#0E2B2E] tabular-nums focus:outline-none focus:border-[#006B68]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Compte mobile concerné
            </label>
            <select
              value={selectedMethod?.id || ''}
              onChange={(e) => setMethodId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0E2B2E] focus:outline-none focus:border-[#006B68]"
            >
              {digitalMethods.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Note (facultatif)
            </label>
            <input
              type="text"
              maxLength={250}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex : Retrait agent Wave pour fond de caisse"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-[#0E2B2E] focus:outline-none focus:border-[#006B68]"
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
            className="w-full py-3.5 rounded-full cta-orange-active text-white font-bold text-sm transition-colors disabled:opacity-60"
          >
            {saving ? 'Enregistrement...' : 'Enregistrer le transfert'}
          </button>
        </form>
      </div>
    </div>
  );
};

interface PaiementChoiceModalProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (page: AppPage) => void;
}

export const PaiementChoiceModal: React.FC<PaiementChoiceModalProps> = ({
  open,
  onClose,
  onNavigate,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-md bg-white rounded-t-[28px] sm:rounded-3xl p-5 sm:p-6 shadow-xl">
        <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-4 sm:hidden" />
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-bold text-[#0E2B2E]">Sortie / Paiement</h2>
            <p className="text-xs text-slate-500">Choisissez le type d’opération à enregistrer</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigate('depenses');
            }}
            className="w-full flex items-center gap-3.5 p-4 rounded-2xl border border-slate-200 hover:border-[#006B68] hover:bg-[#F3F8F8] text-left transition-colors"
          >
            <span className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <ReceiptText className="w-5 h-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-[#0E2B2E]">Dépenses professionnelles</p>
              <p className="text-xs text-slate-500">Transport, loyer, électricité, magasin...</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigate('depenses');
            }}
            className="w-full flex items-center gap-3.5 p-4 rounded-2xl border border-slate-200 hover:border-purple-500 hover:bg-purple-50/40 text-left transition-colors"
          >
            <span className="w-11 h-11 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center shrink-0">
              <UserMinus className="w-5 h-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-[#0E2B2E]">Retrait personnel propriétaire</p>
              <p className="text-xs text-slate-500">Séparé des charges (ne baisse pas le bénéfice)</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigate('achats');
            }}
            className="w-full flex items-center gap-3.5 p-4 rounded-2xl border border-slate-200 hover:border-[#006B68] hover:bg-[#F3F8F8] text-left transition-colors"
          >
            <span className="w-11 h-11 rounded-xl bg-[#D1EAE7] text-[#006B68] flex items-center justify-center shrink-0">
              <PackagePlus className="w-5 h-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-[#0E2B2E]">Achats de marchandises</p>
              <p className="text-xs text-slate-500">Approvisionne automatiquement votre stock</p>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};

interface TransactionEditModalProps {
  transaction: TransactionRecord | null;
  onClose: () => void;
}

export const TransactionEditModal: React.FC<TransactionEditModalProps> = ({
  transaction,
  onClose,
}) => {
  const {
    paymentMethods,
    categories,
    settings,
    updateTransaction,
    cancelTransaction,
    deleteTransaction,
  } = usePos();
  const [amountStr, setAmountStr] = useState('');
  const [description, setDescription] = useState('');
  const [dateStr, setDateStr] = useState('');
  const [paymentMethodId, setPaymentMethodId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [productName, setProductName] = useState('');
  const [quantityStr, setQuantityStr] = useState('');
  const [unitPriceStr, setUnitPriceStr] = useState('');
  const [manualTotalStr, setManualTotalStr] = useState('');
  const [supplier, setSupplier] = useState('');
  const [transferDirection, setTransferDirection] = useState<TransferDirection>('digital_to_cash');
  const [cancelMode, setCancelMode] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (transaction) {
      setAmountStr(String(transaction.amount));
      setDescription(transaction.description);
      setDateStr(transaction.dateStr);
      setPaymentMethodId(transaction.paymentMethodId);
      setCategoryId(transaction.categoryId);
      setProductName(transaction.productName);
      setQuantityStr(String(transaction.quantity || 1));
      setUnitPriceStr(String(transaction.unitPrice || transaction.amount));
      setManualTotalStr(transaction.type === 'purchase' ? String(transaction.amount) : '');
      setSupplier(transaction.supplier);
      setTransferDirection(transaction.transferDirection);
      setCancelMode(false);
      setCancelReason('');
      setConfirmDelete(false);
      setSaving(false);
      setErrorMsg(null);
    }
  }, [transaction]);

  if (!transaction) return null;

  const expenseCategories = categories.filter((c) => c.kind === 'expense');
  const isCancelled = transaction.status === 'cancelled';

  const purchaseQty = Math.max(0.01, Number(quantityStr.replace(',', '.')) || 1);
  const purchaseUnitInput = Math.max(0, Number(unitPriceStr.replace(',', '.')) || 0);
  const hasManualPurchaseTotal = manualTotalStr.trim() !== '';
  const computedPurchaseTotal = hasManualPurchaseTotal
    ? Math.max(0, Math.round(Number(manualTotalStr.replace(',', '.')) || 0))
    : Math.round(purchaseQty * purchaseUnitInput);
  const exactPurchaseUnitCost =
    purchaseQty > 0
      ? hasManualPurchaseTotal
        ? Math.round((computedPurchaseTotal / purchaseQty) * 10000) / 10000
        : Math.round(purchaseUnitInput * 10000) / 10000
      : 0;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const pm =
      paymentMethods.find((m) => m.id === paymentMethodId) ||
      ({
        id: transaction.paymentMethodId,
        name: transaction.paymentMethodName,
        channel: transaction.paymentChannel,
      } as { id: string; name: string; channel: PaymentChannel });

    let finalAmount = Math.round(Number(amountStr));
    const qty = purchaseQty;
    const unitP = exactPurchaseUnitCost;

    if (transaction.type === 'purchase') {
      finalAmount = computedPurchaseTotal;
    }

    if (!finalAmount || finalAmount <= 0) {
      setErrorMsg('Le montant doit être supérieur à 0.');
      return;
    }

    const cat = expenseCategories.find((c) => c.id === categoryId);
    setSaving(true);
    setErrorMsg(null);
    try {
      await updateTransaction(transaction.id, {
        type: transaction.type,
        amount: finalAmount,
        paymentMethodId: pm.id,
        paymentMethodName: pm.name,
        paymentChannel: transaction.type === 'transfer' ? 'digital' : pm.channel,
        transferDirection: transaction.type === 'transfer' ? transferDirection : 'none',
        description: description.trim(),
        expression: transaction.expression,
        categoryId: transaction.type === 'expense' ? cat?.id || transaction.categoryId : '',
        categoryName:
          transaction.type === 'expense' ? cat?.name || transaction.categoryName : '',
        productId: transaction.productId,
        productName: transaction.type === 'purchase' ? productName.trim() || 'Article' : '',
        variantId: transaction.variantId,
        variantName: transaction.variantName,
        quantity: transaction.type === 'purchase' ? qty : 0,
        unitPrice: transaction.type === 'purchase' ? unitP : 0,
        supplier: transaction.type === 'purchase' ? supplier.trim() : '',
        dateStr,
        occurredAt: transaction.occurredAt,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Impossible de modifier.');
      setSaving(false);
    }
  };

  const handleCancelSale = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      await cancelTransaction(transaction.id, cancelReason.trim() || 'Erreur de saisie');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Impossible d'annuler la vente.");
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setSaving(true);
    try {
      await deleteTransaction(transaction.id);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Impossible de supprimer.');
      setSaving(false);
    }
  };

  const titleByType: Record<TransactionRecord['type'], string> = {
    sale: isCancelled ? 'Vente annulée (historique)' : 'Modifier ou annuler la vente',
    expense: 'Modifier la dépense',
    purchase: 'Modifier l’achat de marchandise',
    transfer: 'Modifier le transfert interne',
    withdrawal: 'Modifier le retrait personnel',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-md bg-white rounded-t-[28px] sm:rounded-3xl p-5 sm:p-6 shadow-xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-[#0E2B2E]">{titleByType[transaction.type]}</h2>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cancelled audit notice */}
        {isCancelled && (
          <div className="mb-4 rounded-xl bg-slate-100 border border-slate-200 p-3 text-xs text-slate-700 space-y-1">
            <p className="font-bold flex items-center gap-1.5 text-slate-800">
              <Ban className="w-4 h-4 text-rose-500" />
              Cette vente a été annulée
            </p>
            {transaction.cancelReason && <p>Motif : {transaction.cancelReason}</p>}
            <p className="text-slate-500">
              Exclue des soldes et rapports. Le stock produit a été restauré automatiquement.
            </p>
          </div>
        )}

        {/* Sale line items summary */}
        {transaction.type === 'sale' &&
          Array.isArray(transaction.items) &&
          transaction.items.length > 0 && (
            <div className="mb-4 rounded-xl bg-[#F4F7FA] p-3 space-y-1">
              <p className="text-[11px] font-bold text-slate-500 mb-1">Articles vendus</p>
              {transaction.items.map((it) => (
                <div
                  key={it.variantId ? `${it.productId}__${it.variantId}` : it.productId}
                  className="flex items-start justify-between gap-2 text-xs text-[#0E2B2E]"
                >
                  <span className="break-words leading-snug min-w-0 flex-1">
                    {formatQuantityFr(it.quantity)} {formatSaleItemUnit(it, it.quantity)} · {it.name}
                  </span>
                  <span className="font-semibold tabular-nums shrink-0">
                    {formatMoney(it.lineTotal, settings.currency, true)}
                  </span>
                </div>
              ))}
              {transaction.discount && transaction.discount > 0 ? (
                <div className="pt-1 border-t border-slate-200 flex justify-between text-xs text-rose-600 font-semibold">
                  <span>Remise</span>
                  <span className="tabular-nums">
                    −{formatMoney(transaction.discount, settings.currency, true)}
                  </span>
                </div>
              ) : null}
            </div>
          )}

        {/* Cancel Sale Flow */}
        {cancelMode ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900">
              L’annulation garde la vente dans l’historique avec la mention « Annulée », retire le
              montant des soldes et rapports, et remet les articles en stock.
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Motif de l’annulation
              </label>
              <input
                type="text"
                maxLength={200}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Ex : Erreur de montant, retour client..."
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
              />
            </div>
            {errorMsg && (
              <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {errorMsg}
              </p>
            )}
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setCancelMode(false)}
                className="flex-1 py-3 rounded-full bg-slate-100 text-slate-700 font-semibold text-sm"
              >
                Retour
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleCancelSale()}
                className="flex-1 py-3 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm disabled:opacity-60"
              >
                {saving ? 'Annulation...' : 'Confirmer l’annulation'}
              </button>
            </div>
          </div>
        ) : confirmDelete ? (
          <div className="space-y-4">
            <div className="rounded-2xl bg-red-50 border border-red-200 p-4 space-y-2 text-xs text-red-950">
              <p className="text-sm font-bold text-red-700 flex items-center gap-2">
                <Trash2 className="w-4 h-4 shrink-0" />
                Supprimer définitivement cette opération ?
              </p>
              <p className="text-red-900/90 leading-relaxed">
                <strong>
                  {transaction.productName ||
                    transaction.description ||
                    (transaction.type === 'sale' ? 'Vente' : 'Opération')}
                </strong>{' '}
                ·{' '}
                <span className="font-bold tabular-nums">
                  {formatMoney(transaction.amount, settings.currency)}
                </span>
              </p>
              <p className="text-red-800/80 leading-relaxed">
                Cette action est irréversible : la ligne sera effacée définitivement de l’historique.
                {transaction.type === 'sale' && !isCancelled && (
                  <>
                    {' '}
                    Pour garder une trace tout en restaurant le stock, préférez{' '}
                    <strong>« Annuler cette vente »</strong>.
                  </>
                )}
              </p>
            </div>
            {errorMsg && (
              <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {errorMsg}
              </p>
            )}
            <div className="flex flex-col gap-2">
              {transaction.type === 'sale' && !isCancelled && (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDelete(false);
                    setCancelMode(true);
                  }}
                  className="w-full py-3 rounded-full bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <Ban className="w-4 h-4" />
                  Plutôt annuler (garde l’historique)
                </button>
              )}
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="flex-1 py-3 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-sm"
                >
                  Garder
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleDelete()}
                  className="flex-1 py-3 rounded-full bg-red-600 hover:bg-red-700 text-white font-bold text-sm disabled:opacity-60"
                >
                  {saving ? 'Suppression...' : 'Oui, supprimer'}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSave(e)} className="space-y-3.5">
            {transaction.type === 'purchase' ? (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Produit</label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Quantité
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0.01"
                      required
                      value={quantityStr}
                      onChange={(e) => setQuantityStr(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Prix unitaire ({settings.currency})
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0.01"
                      required={!hasManualPurchaseTotal}
                      value={unitPriceStr}
                      onChange={(e) => {
                        setUnitPriceStr(e.target.value);
                        setManualTotalStr('');
                      }}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Prix d’achat total ({settings.currency})
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="1"
                    value={
                      manualTotalStr !== ''
                        ? manualTotalStr
                        : computedPurchaseTotal > 0
                          ? String(computedPurchaseTotal)
                          : ''
                    }
                    onChange={(e) => setManualTotalStr(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-[#F7F9FA] px-3.5 py-2.5 text-sm font-bold text-[#006B68] tabular-nums"
                  />
                  {exactPurchaseUnitCost > 0 && (
                    <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                      Coût unitaire exact conservé :{' '}
                      <strong className="text-[#0E2B2E]">
                        {formatUnitPriceFr(exactPurchaseUnitCost, settings.currency, true)}
                      </strong>
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Fournisseur (facultatif)
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={supplier}
                    onChange={(e) => setSupplier(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Montant ({settings.currency})
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  disabled={isCancelled}
                  value={amountStr}
                  onChange={(e) => setAmountStr(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-lg font-bold tabular-nums disabled:bg-slate-50"
                />
              </div>
            )}

            {transaction.type === 'expense' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Catégorie</label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm"
                >
                  {expenseCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {transaction.type === 'transfer' ? (
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Sens du transfert
                </label>
                <select
                  value={transferDirection}
                  onChange={(e) => setTransferDirection(e.target.value as TransferDirection)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm"
                >
                  <option value="digital_to_cash">Mobile → Espèces (Retrait)</option>
                  <option value="cash_to_digital">Espèces → Mobile (Dépôt)</option>
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Mode de paiement
                </label>
                <select
                  disabled={isCancelled}
                  value={paymentMethodId}
                  onChange={(e) => setPaymentMethodId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm disabled:bg-slate-50"
                >
                  {paymentMethods.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.channel === 'cash' ? 'Espèces' : 'Digital'})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Date</label>
              <input
                type="date"
                required
                disabled={isCancelled}
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Description</label>
              <textarea
                rows={description.length > 36 ? 2 : 1}
                maxLength={250}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm resize-none leading-snug"
              />
            </div>

            {errorMsg && (
              <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                {errorMsg}
              </p>
            )}

            {/* Prominent Cancel Sale Action Button */}
            {transaction.type === 'sale' && !isCancelled && (
              <button
                type="button"
                onClick={() => setCancelMode(true)}
                className="w-full py-3 px-4 rounded-2xl border-2 border-amber-400 bg-amber-50 hover:bg-amber-100 text-amber-950 text-left flex items-center gap-3 transition-colors min-h-[54px]"
              >
                <span className="w-9 h-9 rounded-xl bg-amber-400/30 text-amber-800 flex items-center justify-center shrink-0">
                  <Ban className="w-5 h-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold leading-snug">
                    Annuler cette vente (garde l’historique & restaure le stock)
                  </span>
                  <span className="block text-[11px] text-amber-900/80 leading-snug mt-0.5">
                    Action recommandée pour corriger une erreur sans tout effacer
                  </span>
                </span>
              </button>
            )}

            <div className="pt-1 flex items-center gap-2.5">
              {!isCancelled && (
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 flex items-center justify-center gap-2 py-3 rounded-full bg-[#006B68] hover:bg-[#005855] text-white font-semibold text-sm transition-colors"
                >
                  <Check className="w-4 h-4" />
                  {saving ? 'Sauvegarde...' : 'Enregistrer'}
                </button>
              )}

              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className={`${
                  isCancelled ? 'flex-1 gap-2 px-4 text-xs font-semibold' : 'w-12'
                } h-12 rounded-full bg-red-50 text-red-600 hover:bg-red-100 border border-red-200/70 flex items-center justify-center shrink-0 transition-colors`}
                aria-label="Supprimer définitivement cette opération"
                title="Supprimer définitivement"
              >
                <Trash2 className="w-5 h-5" />
                {isCancelled && <span>Supprimer définitivement</span>}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
