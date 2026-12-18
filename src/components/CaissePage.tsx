import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  CheckCircle2,
  ChevronRight,
  Clock,
  Delete,
  PackagePlus,
  ReceiptText,
} from 'lucide-react';
import { usePos } from '../context/PosContext';
import { AppPage, TransactionRecord } from '../types';
import {
  evaluateKeypadExpression,
  formatKeypadDisplay,
  formatMoney,
  getTodayStr,
} from '../utils/finance';
import { PaymentSheetModal, TransactionEditModal } from './Modals';
import { ShopHeaderPill } from './ShopHeaderPill';
import { TransactionRow } from './TransactionRow';

interface CaissePageProps {
  onNavigate: (page: AppPage) => void;
}

const QUICK_AMOUNTS = [200, 500, 1000, 2000, 5000] as const;

export const CaissePage: React.FC<CaissePageProps> = ({ onNavigate }) => {
  const { transactions, settings, balances, hideBalances } = usePos();
  const [expression, setExpression] = useState('');
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<TransactionRecord | null>(null);
  const [historyScope, setHistoryScope] = useState<'today' | 'all'>('today');
  const [toast, setToast] = useState<string | null>(null);

  const totalAmount = useMemo(() => evaluateKeypadExpression(expression), [expression]);
  const hasFormula = expression.includes('+');

  const todayStats = useMemo(() => {
    const today = getTodayStr();
    const todayOps = transactions.filter((t) => t.dateStr === today);
    let salesTotal = 0;
    let salesCount = 0;
    let outflowsTotal = 0;

    for (const t of todayOps) {
      if (t.type === 'sale') {
        salesTotal += t.amount;
        salesCount += 1;
      } else if (t.type === 'expense' || t.type === 'purchase') {
        outflowsTotal += t.amount;
      }
    }

    return {
      salesTotal,
      salesCount,
      outflowsTotal,
      ops: todayOps,
    };
  }, [transactions]);

  const visibleHistory = useMemo(() => {
    if (historyScope === 'today') {
      return todayStats.ops.slice(0, 12);
    }
    return transactions.slice(0, 15);
  }, [historyScope, todayStats.ops, transactions]);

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

  const appendQuickAmount = useCallback((val: number) => {
    setExpression((prev) => {
      if (!prev) return String(val);
      if (prev.endsWith('+')) return `${prev}${val}`;
      return `${prev}+${val}`;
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
      if (paymentOpen || editingTx) return;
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
  }, [
    paymentOpen,
    editingTx,
    appendDigit,
    appendPlus,
    handleBackspace,
    handleClear,
    openCheckout,
    totalAmount,
  ]);

  const handleSaleSuccess = (methodName: string, amount: number) => {
    setPaymentOpen(false);
    setExpression('');
    setToast(`Encaissé ${formatMoney(amount, settings.currency)} · ${methodName}`);
    setTimeout(() => setToast(null), 3200);
  };

  const displayStr = formatKeypadDisplay(expression);
  const formattedTotal = formatMoney(totalAmount, settings.currency, true);

  const renderHistoryBlock = () => (
    <section aria-label="Historique des opérations" className="w-full">
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-[15px] font-bold text-[#0E2B2E] whitespace-nowrap">
            Historique
          </h2>
          <div className="inline-flex items-center p-0.5 rounded-lg bg-[#F1F5F8] border border-[#E3EAF0]">
            <button
              type="button"
              onClick={() => setHistoryScope('today')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                historyScope === 'today'
                  ? 'bg-white text-[#006B68] shadow-xs'
                  : 'text-slate-500 hover:text-[#0E2B2E]'
              }`}
            >
              Jour ({todayStats.ops.length})
            </button>
            <button
              type="button"
              onClick={() => setHistoryScope('all')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                historyScope === 'all'
                  ? 'bg-white text-[#006B68] shadow-xs'
                  : 'text-slate-500 hover:text-[#0E2B2E]'
              }`}
            >
              Tout
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('transactions')}
          className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#006B68] hover:underline whitespace-nowrap shrink-0"
        >
          <span>Voir tout</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Quiet unboxed daily flow summary */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mb-2">
        <span>
          Ventes :{' '}
          <strong className="font-semibold text-emerald-700 tabular-nums">
            {hideBalances ? '••••' : `+${formatMoney(todayStats.salesTotal, settings.currency, true)}`}
          </strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Sorties :{' '}
          <strong className="font-semibold text-rose-600 tabular-nums">
            {hideBalances ? '••••' : `−${formatMoney(todayStats.outflowsTotal, settings.currency, true)}`}
          </strong>
        </span>
      </div>

      {visibleHistory.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-[#F8FAFB] py-7 px-4 text-center">
          <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-slate-400 flex items-center justify-center mx-auto mb-2.5">
            <Clock className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-slate-700">
            {historyScope === 'today'
              ? 'Aucune opération aujourd’hui'
              : 'Aucune opération enregistrée'}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            Vos ventes, dépenses et achats apparaîtront ici automatiquement.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 border-t border-slate-100">
          {visibleHistory.map((tx) => (
            <TransactionRow
              key={tx.id}
              transaction={tx}
              currency={settings.currency}
              compactTimeOnly
              onSelect={setEditingTx}
            />
          ))}
        </div>
      )}
    </section>
  );

  return (
    <div className="min-h-full flex flex-col pos-header-bg">
      {/* Toast confirmation */}
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-full bg-[#0E2B2E] text-white px-4 py-2.5 text-xs font-semibold shadow-xl border border-white/10">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="whitespace-nowrap">{toast}</span>
        </div>
      )}

      {/* Teal Header Zone */}
      <div className="px-4 pt-safe pb-3.5 lg:px-8 lg:pt-6 lg:pb-5">
        <div className="max-w-6xl mx-auto">
          <div className="flex items-center justify-between gap-2.5">
            <ShopHeaderPill />

            {/* Quick shortcuts to Expenses & Merchandise Purchases */}
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => onNavigate('depenses')}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/12 hover:bg-white/22 active:scale-[0.97] text-white px-3 py-2 text-xs font-semibold transition-all min-h-[40px] whitespace-nowrap"
              >
                <ReceiptText className="w-4 h-4 shrink-0" />
                <span>Dépenses</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('achats')}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/12 hover:bg-white/22 active:scale-[0.97] text-white px-3 py-2 text-xs font-semibold transition-all min-h-[40px] whitespace-nowrap"
              >
                <PackagePlus className="w-4 h-4 shrink-0" />
                <span>Achats</span>
              </button>
            </div>
          </div>

          {/* Big Keypad Readout (Mobile & Tablet) */}
          <div className="mt-4 lg:hidden flex items-end justify-between gap-3 px-0.5 min-h-[54px]">
            {expression ? (
              <button
                type="button"
                onClick={handleBackspace}
                aria-label="Effacer le dernier chiffre"
                className="w-11 h-11 rounded-2xl border border-white/20 bg-white/12 text-white flex items-center justify-center hover:bg-white/22 active:scale-95 transition-all shrink-0 mb-0.5"
              >
                <Delete className="w-5 h-5" />
              </button>
            ) : (
              <div className="pb-1 min-w-0">
                <p className="text-[11px] font-medium text-white/75 truncate">
                  {settings.shopName}
                </p>
                <p className="text-xs text-white/90 font-medium tabular-nums mt-0.5">
                  Ventes du jour :{' '}
                  <strong className="font-bold text-white">
                    {hideBalances ? '•••• F' : formatMoney(todayStats.salesTotal, settings.currency, true)}
                  </strong>
                </p>
              </div>
            )}

            <div className="text-right min-w-0 flex-1">
              {hasFormula && (
                <p className="text-xs font-medium text-white/75 tabular-nums truncate mb-0.5">
                  {displayStr}
                </p>
              )}
              <p
                className={`text-white font-bold tracking-tight tabular-nums leading-none ${
                  (hasFormula ? formattedTotal : displayStr).length > 11
                    ? 'text-3xl'
                    : 'text-[44px]'
                }`}
              >
                {hasFormula ? formatMoney(totalAmount, settings.currency, true) : displayStr}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Main White Sheet */}
      <div className="flex-1 bg-white rounded-t-[28px] lg:rounded-t-[32px] px-4 pt-4 pb-24 lg:px-8 lg:py-8 shadow-[0_-8px_30px_rgba(0,40,40,0.14)]">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-8 items-start">
          {/* Left Column: POS Keypad */}
          <div className="lg:col-span-6 xl:col-span-5">
            {/* Desktop Display Banner inside card */}
            <div className="hidden lg:flex items-center justify-between gap-4 rounded-2xl pos-header-bg text-white p-5 mb-4 shadow-sm">
              <div className="min-w-0">
                <p className="text-xs text-white/80 font-medium">
                  Saisie caisse · {settings.shopName}
                </p>
                <p className="text-xs text-white/70 mt-1">
                  Utilisez + ou les raccourcis pour additionner
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {expression && (
                  <button
                    type="button"
                    onClick={handleBackspace}
                    aria-label="Effacer le dernier chiffre"
                    className="w-10 h-10 rounded-xl border border-white/20 bg-white/12 hover:bg-white/22 flex items-center justify-center transition-colors"
                  >
                    <Delete className="w-4 h-4" />
                  </button>
                )}
                <div className="text-right">
                  {hasFormula && (
                    <p className="text-[11px] text-white/75 tabular-nums mb-0.5">{displayStr}</p>
                  )}
                  <span className="text-3xl font-bold tabular-nums tracking-tight leading-none">
                    {hasFormula ? formatMoney(totalAmount, settings.currency, true) : displayStr}
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Mercerie Amount Shortcuts */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-2.5 -mx-0.5 px-0.5">
              {QUICK_AMOUNTS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => appendQuickAmount(val)}
                  className="shrink-0 h-8 px-3 rounded-xl bg-[#F3F7F9] hover:bg-[#E6EFF3] active:scale-[0.97] border border-[#E2EAEF] text-[12px] font-semibold text-[#0E3A40] tabular-nums transition-all whitespace-nowrap"
                >
                  +{formatMoney(val, settings.currency, true)}
                </button>
              ))}
            </div>

            {/* 4x3 Tactile Keypad Grid */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => appendDigit(digit)}
                  className="keypad-key h-[54px] sm:h-[64px] rounded-2xl text-[#0E2B2E] text-[22px] font-semibold tabular-nums flex items-center justify-center select-none"
                >
                  {digit}
                </button>
              ))}

              <button
                type="button"
                onClick={handleClear}
                className="keypad-key-accent h-[54px] sm:h-[64px] rounded-2xl text-[#005B58] text-lg font-bold tracking-tight flex items-center justify-center select-none"
              >
                AC
              </button>

              <button
                type="button"
                onClick={() => appendDigit('0')}
                className="keypad-key h-[54px] sm:h-[64px] rounded-2xl text-[#0E2B2E] text-[22px] font-semibold tabular-nums flex items-center justify-center select-none"
              >
                0
              </button>

              <button
                type="button"
                onClick={appendPlus}
                aria-label="Ajouter un montant"
                className="keypad-key-accent h-[54px] sm:h-[64px] rounded-2xl text-[#005B58] text-3xl font-medium flex items-center justify-center select-none"
              >
                +
              </button>
            </div>

            {/* Total Row */}
            <div className="mt-4 flex items-center justify-between px-1">
              <span className="text-base font-semibold text-slate-600">Total à encaisser</span>
              <span className="text-2xl font-bold text-[#0E2B2E] tabular-nums tracking-tight">
                {formattedTotal}
              </span>
            </div>

            {/* Primary Orange ENCAISSER CTA */}
            <button
              type="button"
              onClick={openCheckout}
              disabled={totalAmount <= 0}
              className={`mt-3 w-full h-[54px] rounded-full font-bold text-[15px] flex items-center justify-center gap-2 transition-all ${
                totalAmount > 0
                  ? 'cta-orange-active text-white cursor-pointer'
                  : 'bg-[#FDEBD0] border border-[#F5D3A0] text-[#9A5B00] cursor-not-allowed'
              }`}
            >
              <span>Encaisser</span>
              <ArrowDown className="w-4 h-4" />
            </button>

            {/* Mobile History directly beneath Encaisser */}
            <div className="mt-6 pt-5 border-t border-slate-100 lg:hidden">
              {renderHistoryBlock()}
            </div>
          </div>

          {/* Right Column (Desktop Dashboard Context + History) */}
          <div className="hidden lg:block lg:col-span-6 xl:col-span-7 space-y-5">
            <div className="grid grid-cols-3 gap-4">
              <div className="rounded-2xl border border-slate-200 bg-[#F8FAFB] p-4">
                <p className="text-xs font-medium text-slate-500">Ventes du jour</p>
                <p className="text-xl font-bold text-[#0E2B2E] tabular-nums mt-1">
                  {hideBalances ? '••••' : formatMoney(todayStats.salesTotal, settings.currency)}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {todayStats.salesCount} encaissement(s)
                </p>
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

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              {renderHistoryBlock()}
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

      <TransactionEditModal transaction={editingTx} onClose={() => setEditingTx(null)} />
    </div>
  );
};
