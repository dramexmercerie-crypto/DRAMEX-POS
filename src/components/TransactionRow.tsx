import React from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Ban,
  Package,
  UserMinus,
} from 'lucide-react';
import { TransactionRecord, TransactionType } from '../types';
import {
  formatDateTimeFr,
  formatMoney,
  formatQuantityFr,
  formatUnitPriceFr,
  getTodayStr,
} from '../utils/finance';

export const TRANSACTION_TYPE_LABEL: Record<TransactionType, string> = {
  sale: 'Vente',
  expense: 'Dépense',
  purchase: 'Achat stock',
  transfer: 'Transfert',
  withdrawal: 'Retrait perso',
};

interface TransactionRowProps {
  transaction: TransactionRecord;
  currency: string;
  compactTimeOnly?: boolean;
  onSelect: (tx: TransactionRecord) => void;
}

export const TransactionRow: React.FC<TransactionRowProps> = ({
  transaction: tx,
  currency,
  compactTimeOnly = false,
  onSelect,
}) => {
  const isSale = tx.type === 'sale';
  const isTransfer = tx.type === 'transfer';
  const isPurchase = tx.type === 'purchase';
  const isWithdrawal = tx.type === 'withdrawal';
  const isCancelled = tx.status === 'cancelled';
  const isToday = tx.dateStr === getTodayStr();

  const itemsSummary =
    isSale && Array.isArray(tx.items) && tx.items.length > 0
      ? tx.items
          .slice(0, 3)
          .map((it) => `${formatQuantityFr(it.quantity)}× ${it.name}`)
          .join(', ') + (tx.items.length > 3 ? ` +${tx.items.length - 3}` : '')
      : '';

  const primaryTitle = isPurchase
    ? `${tx.productName} (${formatQuantityFr(tx.quantity)} × ${formatUnitPriceFr(tx.unitPrice, currency, true)})`
    : tx.type === 'expense'
      ? `${tx.categoryName || 'Dépense'}${
          tx.description && tx.description !== tx.categoryName ? ` · ${tx.description}` : ''
        }`
      : isWithdrawal
        ? tx.description || 'Retrait personnel'
        : tx.description || itemsSummary || TRANSACTION_TYPE_LABEL[tx.type];

  const timeText =
    compactTimeOnly && isToday
      ? new Date(tx.occurredAt).toLocaleTimeString('fr-FR', {
          hour: '2-digit',
          minute: '2-digit',
        })
      : formatDateTimeFr(tx.occurredAt);

  const methodText = isTransfer
    ? tx.transferDirection === 'digital_to_cash'
      ? `${tx.paymentMethodName} → Espèces`
      : `Espèces → ${tx.paymentMethodName}`
    : tx.paymentMethodName;

  const iconContainerClass = isCancelled
    ? 'bg-slate-100 text-slate-400 border-slate-200'
    : isSale
      ? 'bg-emerald-50 text-emerald-700 border-emerald-100'
      : isTransfer
        ? 'bg-teal-50 text-[#006B68] border-teal-100'
        : isWithdrawal
          ? 'bg-purple-50 text-purple-700 border-purple-100'
          : isPurchase
            ? 'bg-slate-100 text-slate-700 border-slate-200'
            : 'bg-rose-50 text-rose-600 border-rose-100';

  const amountClass = isCancelled
    ? 'text-slate-400 line-through'
    : isSale
      ? 'text-emerald-700'
      : isTransfer
        ? 'text-[#006B68]'
        : isWithdrawal
          ? 'text-purple-700'
          : 'text-rose-600';

  return (
    <button
      type="button"
      onClick={() => onSelect(tx)}
      className="w-full flex items-center justify-between gap-3 py-3 px-2 -mx-2 text-left hover:bg-[#F5F8FA] active:bg-[#EDF2F6] rounded-2xl transition-colors min-h-[58px]"
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <span
          className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${iconContainerClass}`}
        >
          {isCancelled ? (
            <Ban className="w-[18px] h-[18px]" />
          ) : (
            <>
              {isSale && <ArrowDownLeft className="w-[18px] h-[18px]" />}
              {tx.type === 'expense' && <ArrowUpRight className="w-[18px] h-[18px]" />}
              {isWithdrawal && <UserMinus className="w-[18px] h-[18px]" />}
              {isPurchase && <Package className="w-[18px] h-[18px]" />}
              {isTransfer && <ArrowLeftRight className="w-[18px] h-[18px]" />}
            </>
          )}
        </span>

        <div className="min-w-0 flex-1">
          <p
            className={`text-sm font-semibold break-words leading-snug ${
              isCancelled ? 'text-slate-500 line-through' : 'text-[#0E2B2E]'
            }`}
          >
            {primaryTitle}
          </p>
          <p className="text-xs text-slate-500 mt-0.5 leading-snug break-words">
            {timeText} · {isCancelled ? 'Annulée' : TRANSACTION_TYPE_LABEL[tx.type]} · {methodText}
            {!isCancelled && tx.discount && tx.discount > 0
              ? ` · Rem. −${formatMoney(tx.discount, currency, true)}`
              : ''}
          </p>
        </div>
      </div>

      <span className={`text-sm font-bold tabular-nums shrink-0 pl-1 ${amountClass}`}>
        {isSale ? '+' : isTransfer ? '⇄ ' : '−'}
        {formatMoney(tx.amount, currency, true)}
      </span>
    </button>
  );
};
