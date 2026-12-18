import React from 'react';
import { Eye, EyeOff, Store } from 'lucide-react';
import { usePos } from '../context/PosContext';
import { formatMoney } from '../utils/finance';

export const ShopHeaderPill: React.FC = () => {
  const { balances, settings, hideBalances, toggleHideBalances } = usePos();

  return (
    <button
      type="button"
      onClick={toggleHideBalances}
      aria-label={hideBalances ? 'Afficher les soldes' : 'Masquer les soldes'}
      className="inline-flex items-center gap-2.5 rounded-full border border-white/30 bg-white/10 pl-1.5 pr-3.5 py-1.5 text-white hover:bg-white/15 active:scale-[0.98] transition-all min-h-[44px]"
    >
      <span className="w-8 h-8 rounded-full bg-[#FF9500] flex items-center justify-center text-white shrink-0 shadow-sm">
        <Store className="w-4 h-4" />
      </span>
      <span className="font-semibold text-base tracking-tight tabular-nums whitespace-nowrap">
        {hideBalances ? '•••• F' : formatMoney(balances.totalBalance, settings.currency, true)}
      </span>
      {hideBalances ? (
        <Eye className="w-4 h-4 text-white/80 shrink-0" />
      ) : (
        <EyeOff className="w-4 h-4 text-white/80 shrink-0" />
      )}
    </button>
  );
};
