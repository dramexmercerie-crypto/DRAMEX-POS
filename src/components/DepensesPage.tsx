import React, { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, ReceiptText } from 'lucide-react';
import { usePos } from '../context/PosContext';
import { AppPage, TransactionRecord } from '../types';
import { formatDateFr, formatMoney, getMonthRange, getTodayStr } from '../utils/finance';
import { TransactionEditModal } from './Modals';
import { ShopHeaderPill } from './ShopHeaderPill';

interface DepensesPageProps {
  onNavigate: (page: AppPage) => void;
}

export const DepensesPage: React.FC<DepensesPageProps> = ({ onNavigate }) => {
  const { categories, paymentMethods, transactions, settings, addTransaction } = usePos();
  const expenseCategories = useMemo(
    () => categories.filter((c) => c.kind === 'expense'),
    [categories]
  );
  const activeMethods = useMemo(
    () => paymentMethods.filter((m) => m.active),
    [paymentMethods]
  );

  const [amountStr, setAmountStr] = useState('');
  const [categoryId, setCategoryId] = useState(() => expenseCategories[0]?.id || 'cat_transport');
  const [paymentMethodId, setPaymentMethodId] = useState('cash');
  const [description, setDescription] = useState('');
  const [dateStr, setDateStr] = useState(getTodayStr());
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [editingTx, setEditingTx] = useState<TransactionRecord | null>(null);

  const expensesList = useMemo(
    () => transactions.filter((t) => t.type === 'expense'),
    [transactions]
  );

  const monthTotal = useMemo(() => {
    const { start, end } = getMonthRange();
    return expensesList
      .filter((t) => t.dateStr >= start && t.dateStr <= end)
      .reduce((sum, t) => sum + t.amount, 0);
  }, [expensesList]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Math.round(Number(amountStr));
    if (!amount || amount <= 0) {
      setErrorMsg('Veuillez saisir un montant valide.');
      return;
    }
    const selectedCat =
      expenseCategories.find((c) => c.id === categoryId) || expenseCategories[0];
    const selectedPm =
      activeMethods.find((m) => m.id === paymentMethodId) || activeMethods[0];

    setSaving(true);
    setErrorMsg(null);
    try {
      await addTransaction({
        type: 'expense',
        amount,
        paymentMethodId: selectedPm?.id || 'cash',
        paymentMethodName: selectedPm?.name || 'Espèces',
        paymentChannel: selectedPm?.channel || 'cash',
        transferDirection: 'none',
        categoryId: selectedCat?.id || 'cat_autres',
        categoryName: selectedCat?.name || 'Autres charges',
        description: description.trim() || selectedCat?.name || 'Dépense',
        dateStr,
        occurredAt: Date.now(),
      });
      setAmountStr('');
      setDescription('');
      setDateStr(getTodayStr());
      setToast(`Dépense enregistrée (${formatMoney(amount, settings.currency)})`);
      setTimeout(() => setToast(null), 3000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erreur lors de l'enregistrement.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-full flex flex-col bg-[#006B68]">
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
                <h1 className="text-lg font-bold text-white">Dépenses de la mercerie</h1>
                <p className="text-xs text-white/80">
                  Ce mois : <span className="font-semibold tabular-nums">{formatMoney(monthTotal, settings.currency)}</span>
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
              <span className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                <ReceiptText className="w-5 h-5" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-[#0E2B2E]">Nouvelle dépense</h2>
                <p className="text-xs text-slate-500">Charges hors achats de stock</p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Montant ({settings.currency})
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                required
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                placeholder="Ex : 2 500"
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-xl font-bold text-[#0E2B2E] tabular-nums focus:outline-none focus:border-[#006B68]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Catégorie
              </label>
              <div className="flex flex-wrap gap-2">
                {expenseCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                      categoryId === cat.id
                        ? 'bg-[#006B68] text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Payé par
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
                <label className="block text-xs font-semibold text-slate-600 mb-1">Date</label>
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
                Description
              </label>
              <input
                type="text"
                maxLength={250}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ex : Taxi livraison marché, facture Senelec..."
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
              className="w-full h-12 rounded-full bg-[#FF9500] hover:bg-[#E88600] text-white font-semibold text-sm transition-colors disabled:opacity-60"
            >
              {saving ? 'Enregistrement...' : 'Enregistrer la dépense'}
            </button>
          </form>

          {/* Right List */}
          <div className="lg:col-span-7">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-bold text-[#0E2B2E]">
                Historique des dépenses ({expensesList.length})
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('achats')}
                className="text-xs font-semibold text-[#006B68] hover:underline"
              >
                Aller aux Achats de marchandises →
              </button>
            </div>

            {expensesList.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                Aucune dépense enregistrée pour le moment.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                {expensesList.map((tx) => (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => setEditingTx(tx)}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-[#F8FAFB] transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0E2B2E] truncate">
                        {tx.categoryName || 'Dépense'}
                        {tx.description && tx.description !== tx.categoryName
                          ? ` · ${tx.description}`
                          : ''}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {formatDateFr(tx.dateStr)} · {tx.paymentMethodName}
                      </p>
                    </div>
                    <span className="text-sm font-bold text-red-600 tabular-nums shrink-0">
                      −{formatMoney(tx.amount, settings.currency, true)}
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
