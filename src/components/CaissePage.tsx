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
  formatKeypadDisplay,
  formatMoney,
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

export const CaissePage: React.FC<CaissePageProps> = ({ onNavigate }) => {
  const { transactions, settings, balances, hideBalances } = usePos();
  const [expression, setExpression] = useState('');
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const totalAmount = useMemo(() => evaluateKeypadExpression(expression), [expression]);
  const hasFormula = expression.includes('+') || expression.includes('×');

  const todaySalesTotal = useMemo(() => {
    const today = getTodayStr();
    return transactions
      .filter((t) => t.type === 'sale' && t.dateStr === today)
      .reduce((acc, t) => acc + t.amount, 0);
  }, [transactions]);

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
        appendOperator('+');
      } else if (e.key === '*' || e.key === 'x' || e.key === 'X') {
        e.preventDefault();
        appendOperator('×');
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
    appendDigit,
    appendOperator,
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
  const mainReadout = hasFormula ? formattedTotal : displayStr;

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
      <div className="shrink-0 px-4 pt-safe pb-4 lg:px-8 lg:pt-5 lg:pb-5">
        <div className="max-w-2xl mx-auto">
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

          {/* Big Full-Width Keypad Readout */}
          <div className="mt-4 lg:mt-5 flex items-end justify-between gap-4 px-0.5 min-h-[64px]">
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
                Espèces : {hideBalances ? '••••' : formatMoney(balances.cashBalance, settings.currency, true)} · Digital :{' '}
                {hideBalances ? '••••' : formatMoney(balances.digitalBalance, settings.currency, true)}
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
        </div>
      </div>

      {/* Full-Screen Keypad Sheet */}
      <div className="flex-1 min-h-0 flex flex-col bg-white rounded-t-[28px] lg:rounded-t-[32px] px-3.5 pt-3.5 pb-4 sm:px-5 sm:pt-4 sm:pb-5 lg:px-8 lg:py-6 shadow-[0_-8px_30px_rgba(0,40,40,0.16)]">
        <div className="flex-1 min-h-0 w-full max-w-2xl mx-auto flex flex-col">
          {/* Quick Mercerie Amount Shortcuts */}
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

          {/* Comfortable Full-Height 4×4 Keypad Grid */}
          <div className="flex-1 min-h-0 grid grid-cols-4 grid-rows-4 gap-2.5 sm:gap-3.5">
            {/* Row 1 */}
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

            {/* Row 2 */}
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

            {/* Row 3 */}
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

            {/* Tall + button spanning rows 3 & 4 for effortless thumb reach */}
            <button
              type="button"
              onClick={() => appendOperator('+')}
              aria-label="Ajouter un montant"
              className="keypad-key-accent row-span-2 rounded-2xl sm:rounded-3xl text-[#005B58] text-[40px] sm:text-[44px] font-medium flex items-center justify-center select-none"
            >
              +
            </button>

            {/* Row 4 */}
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

          {/* Primary Orange ENCAISSER CTA with Total inline */}
          <button
            type="button"
            onClick={openCheckout}
            disabled={totalAmount <= 0}
            className={`shrink-0 mt-3.5 sm:mt-4 w-full h-[60px] sm:h-[64px] rounded-full font-bold text-base sm:text-lg flex items-center justify-center gap-2.5 transition-all ${
              totalAmount > 0
                ? 'cta-orange-active text-white cursor-pointer'
                : 'bg-[#FDEBD0] border border-[#F5D3A0] text-[#9A5B00] cursor-not-allowed'
            }`}
          >
            <span>
              {totalAmount > 0 ? `Encaisser · ${formattedTotal}` : 'Encaisser'}
            </span>
            <ArrowDown className="w-5 h-5" />
          </button>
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
