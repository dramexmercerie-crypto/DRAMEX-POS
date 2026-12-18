import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Banknote,
  Check,
  PackagePlus,
  ReceiptText,
  Smartphone,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { usePos } from '../context/PosContext';
import {
  AppPage,
  PaymentChannel,
  PaymentMethodItem,
  TransactionRecord,
  TransferDirection,
} from '../types';
import { formatMoney, formatNumberFr, getTodayStr } from '../utils/finance';

interface PaymentSheetModalProps {
  open: boolean;
  amount: number;
  expression: string;
  onClose: () => void;
  onSuccess: (methodName: string, amount: number) => void;
}

export const PaymentSheetModal: React.FC<PaymentSheetModalProps> = ({
  open,
  amount,
  expression,
  onClose,
  onSuccess,
}) => {
  const { paymentMethods, settings, addTransaction } = usePos();
  const [description, setDescription] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDescription('');
      setSavingId(null);
      setErrorMsg(null);
    }
  }, [open]);

  if (!open) return null;

  const activeMethods = paymentMethods.filter((m) => m.active);

  const handleSelectMethod = async (method: PaymentMethodItem) => {
    if (savingId) return;
    setSavingId(method.id);
    setErrorMsg(null);
    try {
      await addTransaction({
        type: 'sale',
        amount,
        paymentMethodId: method.id,
        paymentMethodName: method.name,
        paymentChannel: method.channel,
        transferDirection: 'none',
        description: description.trim() || 'Vente mercerie',
        expression,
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
      <div className="w-full sm:max-w-md bg-white rounded-t-[28px] sm:rounded-3xl p-5 sm:p-6 shadow-xl animate-in slide-in-from-bottom-4 duration-200">
        <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-4 sm:hidden" />

        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">Montant à encaisser</p>
            <p className="text-3xl font-bold text-[#0E2B2E] tabular-nums mt-0.5">
              {formatMoney(amount, settings.currency)}
            </p>
            {expression && expression.includes('+') && (
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                Détail : {expression.split('+').map((p) => formatNumberFr(Number(p) || 0)).join(' + ')}
              </p>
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
        paymentMethodName: selectedMethod?.name || 'Digital',
        paymentChannel: 'digital',
        transferDirection: direction,
        description:
          description.trim() ||
          (direction === 'digital_to_cash'
            ? `Retrait ${selectedMethod?.name || 'Digital'} vers Espèces`
            : `Dépôt Espèces vers ${selectedMethod?.name || 'Digital'}`),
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
              <h2 className="text-base font-bold text-[#0E2B2E]">Retrait / Transfert interne</h2>
              <p className="text-xs text-slate-500">N’est pas compté comme une dépense</p>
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
              Digital → Espèces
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
              Espèces → Digital
            </button>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-600 bg-[#F4F7FA] rounded-xl px-3.5 py-2.5">
            <span>Espèces : <strong className="tabular-nums">{formatMoney(balances.cashBalance, settings.currency, true)}</strong></span>
            <span>Digital : <strong className="tabular-nums">{formatMoney(balances.digitalBalance, settings.currency, true)}</strong></span>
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
              Compte numérique concerné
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
            className="w-full py-3.5 rounded-full bg-[#FF9500] hover:bg-[#E88600] text-white font-semibold text-sm transition-colors disabled:opacity-60"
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
              <p className="text-sm font-bold text-[#0E2B2E]">Dépenses / Charges</p>
              <p className="text-xs text-slate-500">Transport, loyer, électricité, internet...</p>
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
              <p className="text-xs text-slate-500">Fil, boutons, tissus, fermetures (Stock)</p>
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
  const { paymentMethods, categories, settings, updateTransaction, deleteTransaction } = usePos();
  const [amountStr, setAmountStr] = useState('');
  const [description, setDescription] = useState('');
  const [dateStr, setDateStr] = useState('');
  const [paymentMethodId, setPaymentMethodId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [productName, setProductName] = useState('');
  const [quantityStr, setQuantityStr] = useState('');
  const [unitPriceStr, setUnitPriceStr] = useState('');
  const [supplier, setSupplier] = useState('');
  const [transferDirection, setTransferDirection] = useState<TransferDirection>('digital_to_cash');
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
      setSupplier(transaction.supplier);
      setTransferDirection(transaction.transferDirection);
      setConfirmDelete(false);
      setSaving(false);
      setErrorMsg(null);
    }
  }, [transaction]);

  if (!transaction) return null;

  const expenseCategories = categories.filter((c) => c.kind === 'expense');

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
    const qty = Math.max(1, Math.round(Number(quantityStr) || 1));
    const unitP = Math.max(1, Math.round(Number(unitPriceStr) || 0));

    if (transaction.type === 'purchase' && unitP > 0 && qty > 0) {
      finalAmount = qty * unitP;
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
        categoryId: transaction.type === 'expense' ? (cat?.id || transaction.categoryId) : '',
        categoryName: transaction.type === 'expense' ? (cat?.name || transaction.categoryName) : '',
        productName: transaction.type === 'purchase' ? productName.trim() || 'Article' : '',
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
    sale: 'Modifier la vente',
    expense: 'Modifier la dépense',
    purchase: 'Modifier l’achat de marchandise',
    transfer: 'Modifier le transfert interne',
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
                  <label className="block text-xs font-medium text-slate-600 mb-1">Quantité</label>
                  <input
                    type="number"
                    min="1"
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
                    min="1"
                    required
                    value={unitPriceStr}
                    onChange={(e) => setUnitPriceStr(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm tabular-nums"
                  />
                </div>
              </div>
              <div className="rounded-xl bg-[#F4F7FA] px-3.5 py-2.5 flex justify-between text-xs font-semibold text-[#0E2B2E]">
                <span>Total calculé</span>
                <span className="tabular-nums">
                  {formatMoney(
                    (Math.max(1, Number(quantityStr) || 0)) * (Math.max(0, Number(unitPriceStr) || 0)),
                    settings.currency
                  )}
                </span>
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
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-lg font-bold tabular-nums"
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
              <label className="block text-xs font-medium text-slate-600 mb-1">Sens du transfert</label>
              <select
                value={transferDirection}
                onChange={(e) => setTransferDirection(e.target.value as TransferDirection)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm"
              >
                <option value="digital_to_cash">Digital → Espèces (Retrait)</option>
                <option value="cash_to_digital">Espèces → Digital (Dépôt)</option>
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Mode de paiement
              </label>
              <select
                value={paymentMethodId}
                onChange={(e) => setPaymentMethodId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm"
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
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Description</label>
            <input
              type="text"
              maxLength={250}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
            />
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
              className="flex-1 flex items-center justify-center gap-2 py-3 rounded-full bg-[#006B68] hover:bg-[#005855] text-white font-semibold text-sm transition-colors"
            >
              <Check className="w-4 h-4" />
              {saving ? 'Sauvegarde...' : 'Enregistrer'}
            </button>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="w-12 h-12 rounded-full bg-red-50 text-red-600 hover:bg-red-100 flex items-center justify-center shrink-0"
                aria-label="Supprimer cette opération"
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
                Confirmer suppression
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
