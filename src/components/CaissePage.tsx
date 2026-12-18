import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  CheckCircle2,
  Delete,
  PackagePlus,
  ReceiptText,
} from 'lucide-react';
import { usePos } from '../context/PosContext';
import { AppPage } from '../types';
import {
  evaluateKeypadExpression,
  formatDateTimeFr,
  formatKeypadDisplay,
  formatMoney,
  getTodayStr,
} from '../utils/finance';
import { PaymentSheetModal } from './Modals';
import { ShopHeaderPill } from './ShopHeaderPill';

interface CaissePageProps {
  onNavigate: (page: AppPage) => void;
}

export const CaissePage: React.FC<CaissePageProps> = ({ onNavigate }) => {
  const { transactions, settings, balances, hideBalances } = usePos();
  const [expression, setExpression] = useState('');
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const totalAmount = useMemo(() => evaluateKeypadExpression(expression), [expression]);

  const todayStats = useMemo(() => {
    const today = getTodayStr();
    const todaySales = transactions.filter((t) => t.type === 'sale' && t.dateStr === today);
    const total = todaySales.reduce((acc, t) => acc + t.amount, 0);
    return {
      total,
      count: todaySales.length,
      recent: todaySales.slice(0, 6),
    };
  }, [transactions]);

  const appendDigit = useCallback((digit: string) => {
    setExpression((prev) => {
      const parts = prev.split('+');
      const currentSegment = parts[parts.length - 1] || '';
      if (currentSegment.length >= 9) return prev;
      if (currentSegment === '0') {
        parts[parts.length - 1] = digit;
        return parts.join('+');
      }
      return prev + digit;
    });
  }, []);

  const appendPlus = useCallback(() => {
    setExpression((prev) => {
      if (!prev || prev.endsWith('+')) return prev;
      return prev + '+';
    });
  }, []);

  const handleClear = useCallback(() => {
    setExpression('');
  }, []);

  const handleBackspace = useCallback(() => {
    setExpression((prev) => prev.slice(0, -1));
  }, []);

  const openCheckout = useCallback(() => {
    if (totalAmount <= 0) return;
    setPaymentOpen(true);
  }, [totalAmount]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (paymentOpen) return;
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
        appendPlus();
      } else if (e.key === 'Backspace') {
        handleBackspace();
      } else if (e.key === 'Escape') {
        handleClear();
      } else if (e.key === 'Enter' && totalAmount > 0) {
        e.preventDefault();
        openCheckout();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paymentOpen, appendDigit, appendPlus, handleBackspace, handleClear, openCheckout, totalAmount]);

  const handleSaleSuccess = (methodName: string, amount: number) => {
    setPaymentOpen(false);
    setExpression('');
    setToast(`Encaissé ${formatMoney(amount, settings.currency)} · ${methodName}`);
    setTimeout(() => setToast(null), 3200);
  };

  const displayStr = formatKeypadDisplay(expression);

  return (
    <div className="min-h-full flex flex-col bg-[#006B68]">
      {/* Toast confirmation */}
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-full bg-[#0E2B2E] text-white px-4 py-2.5 text-xs font-semibold shadow-lg">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="whitespace-nowrap">{toast}</span>
        </div>
      )}

      {/* Teal Header Zone */}
      <div className="px-4 pt-safe pb-4 lg:px-8 lg:pt-6">
        <div className="max-w-6xl mx-auto">
          <div className="flex items-center justify-between gap-3">
            <ShopHeaderPill />

            {/* Quick shortcuts to Expenses & Merchandise Purchases */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('depenses')}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white px-3 py-2 text-xs font-semibold transition-colors min-h-[40px]"
              >
                <ReceiptText className="w-4 h-4" />
                <span>Dépenses</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('achats')}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white px-3 py-2 text-xs font-semibold transition-colors min-h-[40px]"
              >
                <PackagePlus className="w-4 h-4" />
                <span>Achats</span>
              </button>
            </div>
          </div>

          {/* Big Keypad Readout (Mobile & Tablet view integrated in header) */}
          <div className="mt-5 lg:hidden flex items-end justify-between gap-3 px-1">
            {expression ? (
              <button
                type="button"
                onClick={handleBackspace}
                aria-label="Effacer le dernier chiffre"
                className="w-11 h-11 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25 active:scale-95 transition-all shrink-0 mb-1"
              >
                <Delete className="w-5 h-5" />
              </button>
            ) : (
              <div className="text-white/75 text-xs font-medium pb-1.5">
                {settings.shopName} · Ventes du jour :{' '}
                <span className="font-semibold text-white tabular-nums">
                  {hideBalances ? '•••• F' : formatMoney(todayStats.total, settings.currency, true)}
                </span>
              </div>
            )}

            <div className="text-right min-w-0 flex-1">
              <p
                className={`text-white font-semibold tracking-tight tabular-nums break-all leading-tight ${
                  displayStr.length > 14 ? 'text-2xl' : 'text-5xl'
                }`}
              >
                {displayStr}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Main White Sheet */}
      <div className="flex-1 bg-white rounded-t-[28px] lg:rounded-t-[32px] px-4 pt-5 pb-24 lg:px-8 lg:py-8 shadow-[0_-4px_24px_rgba(0,0,0,0.06)]">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: POS Keypad */}
          <div className="lg:col-span-6 xl:col-span-5">
            {/* Desktop Display Banner inside card */}
            <div className="hidden lg:flex items-center justify-between gap-4 rounded-2xl bg-[#006B68] text-white p-5 mb-4">
              <div>
                <p className="text-xs text-white/75 font-medium">Saisie caisse ({settings.shopName})</p>
                <p className="text-xs text-white/75 mt-1">Tapez les montants et utilisez + pour additionner</p>
              </div>
              <div className="flex items-center gap-3">
                {expression && (
                  <button
                    type="button"
                    onClick={handleBackspace}
                    aria-label="Effacer le dernier chiffre"
                    className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
                  >
                    <Delete className="w-4 h-4" />
                  </button>
                )}
                <span className="text-3xl font-bold tabular-nums tracking-tight">{displayStr}</span>
              </div>
            </div>

            {/* 4x3 Keypad Grid matching Screenshot 3 */}
            <div className="grid grid-cols-3 gap-3 sm:gap-3.5">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => appendDigit(digit)}
                  className="h-16 sm:h-[72px] rounded-2xl bg-[#F4F7FA] border border-[#E5ECF2] text-[#0E3A40] text-2xl font-medium hover:bg-[#EAF1F6] active:scale-[0.97] transition-all flex items-center justify-center select-none"
                >
                  {digit}
                </button>
              ))}

              <button
                type="button"
                onClick={handleClear}
                className="h-16 sm:h-[72px] rounded-2xl bg-[#CBE7E3] border border-[#B8DCD7] text-[#006B68] text-xl font-bold hover:bg-[#BCE0DB] active:scale-[0.97] transition-all flex items-center justify-center select-none"
              >
                AC
              </button>

              <button
                type="button"
                onClick={() => appendDigit('0')}
                className="h-16 sm:h-[72px] rounded-2xl bg-[#F4F7FA] border border-[#E5ECF2] text-[#0E3A40] text-2xl font-medium hover:bg-[#EAF1F6] active:scale-[0.97] transition-all flex items-center justify-center select-none"
              >
                0
              </button>

              <button
                type="button"
                onClick={appendPlus}
                aria-label="Ajouter un montant"
                className="h-16 sm:h-[72px] rounded-2xl bg-[#CBE7E3] border border-[#B8DCD7] text-[#006B68] text-3xl font-medium hover:bg-[#BCE0DB] active:scale-[0.97] transition-all flex items-center justify-center select-none"
              >
                +
              </button>
            </div>

            {/* Total Row */}
            <div className="mt-5 flex items-center justify-between px-1">
              <span className="text-xl font-medium text-[#0E2B2E]">Total :</span>
              <span className="text-2xl font-bold text-[#0E2B2E] tabular-nums">
                {formatMoney(totalAmount, settings.currency, true)}
              </span>
            </div>

            {/* Primary Orange ENCAISSER CTA */}
            <button
              type="button"
              onClick={openCheckout}
              disabled={totalAmount <= 0}
              className={`mt-4 w-full h-14 rounded-full font-semibold text-base flex items-center justify-center gap-2 transition-all shadow-sm ${
                totalAmount > 0
                  ? 'bg-[#FF9500] hover:bg-[#E88600] text-white active:scale-[0.98] shadow-orange-500/20'
                  : 'bg-[#FF9500]/55 text-white/90 cursor-not-allowed'
              }`}
            >
              <span>Encaisser</span>
              <ArrowDown className="w-4 h-4" />
            </button>
          </div>

          {/* Right Column (Desktop Dashboard Context + Mobile compact link) */}
          <div className="hidden lg:block lg:col-span-6 xl:col-span-7 space-y-6">
            <div className="grid grid-cols-3 gap-4">
              <div className="rounded-2xl border border-slate-200 bg-[#F8FAFB] p-4">
                <p className="text-xs font-medium text-slate-500">Ventes du jour</p>
                <p className="text-xl font-bold text-[#0E2B2E] tabular-nums mt-1">
                  {hideBalances ? '••••' : formatMoney(todayStats.total, settings.currency)}
                </p>
                <p className="text-xs text-slate-500 mt-1">{todayStats.count} encaissement(s)</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-[#F8FAFB] p-4">
                <p className="text-xs font-medium text-slate-500">Solde Espèces</p>
                <p className="text-xl font-bold text-[#006B68] tabular-nums mt-1">
                  {hideBalances ? '••••' : formatMoney(balances.cashBalance, settings.currency)}
                </p>
                <p className="text-xs text-slate-500 mt-1">Tiroir-caisse</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-[#F8FAFB] p-4">
                <p className="text-xs font-medium text-slate-500">Solde Digital</p>
                <p className="text-xl font-bold text-[#0E2B2E] tabular-nums mt-1">
                  {hideBalances ? '••••' : formatMoney(balances.digitalBalance, settings.currency)}
                </p>
                <p className="text-xs text-slate-500 mt-1">Wave · Orange Money</p>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100">
                <h2 className="text-sm font-bold text-[#0E2B2E]">Dernières ventes d’aujourd’hui</h2>
                <button
                  type="button"
                  onClick={() => onNavigate('transactions')}
                  className="text-xs font-semibold text-[#006B68] hover:underline"
                >
                  Voir tout l’historique
                </button>
              </div>
              {todayStats.recent.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Aucune vente enregistrée aujourd’hui. Saisissez un montant sur le pavé numérique pour encaisser.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {todayStats.recent.map((tx) => (
                    <div key={tx.id} className="flex items-center justify-between px-5 py-3">
                      <div>
                        <p className="text-sm font-semibold text-[#0E2B2E]">
                          {tx.description || 'Vente mercerie'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatDateTimeFr(tx.occurredAt)} · {tx.paymentMethodName}
                        </p>
                      </div>
                      <span className="text-sm font-bold text-emerald-700 tabular-nums">
                        +{formatMoney(tx.amount, settings.currency, true)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <PaymentSheetModal
        open={paymentOpen}
        amount={totalAmount}
        expression={expression}
        onClose={() => setPaymentOpen(false)}
        onSuccess={handleSaleSuccess}
      />
    </div>
  );
};
