import React from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Package,
} from 'lucide-react';
import { TransactionRecord, TransactionType } from '../types';
import { formatDateTimeFr, formatMoney, getTodayStr } from '../utils/finance';

export const TRANSACTION_TYPE_LABEL: Record<TransactionType, string> = {
  sale: 'Vente',
  expense: 'Dépense',
  purchase: 'Achat stock',
  transfer: 'Transfert',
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
  const isToday = tx.dateStr === getTodayStr();

  const primaryTitle = isPurchase
    ? `${tx.productName} (${tx.quantity} × ${formatMoney(tx.unitPrice, currency, true)})`
    : tx.type === 'expense'
      ? `${tx.categoryName || 'Dépense'}${
          tx.description && tx.description !== tx.categoryName ? ` · ${tx.description}` : ''
        }`
      : tx.description || TRANSACTION_TYPE_LABEL[tx.type];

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

  const iconContainerClass = isSale
    ? 'bg-emerald-50 text-emerald-700 border-emerald-100'
    : isTransfer
      ? 'bg-teal-50 text-[#006B68] border-teal-100'
      : isPurchase
        ? 'bg-slate-100 text-slate-700 border-slate-200'
        : 'bg-rose-50 text-rose-600 border-rose-100';

  const amountClass = isSale
    ? 'text-emerald-700'
    : isTransfer
      ? 'text-[#006B68]'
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
          {isSale && <ArrowDownLeft className="w-[18px] h-[18px]" />}
          {tx.type === 'expense' && <ArrowUpRight className="w-[18px] h-[18px]" />}
          {isPurchase && <Package className="w-[18px] h-[18px]" />}
          {isTransfer && <ArrowLeftRight className="w-[18px] h-[18px]" />}
        </span>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[#0E2B2E] truncate leading-snug">
            {primaryTitle}
          </p>
          <p className="text-xs text-slate-500 mt-0.5 truncate">
            {timeText} · {TRANSACTION_TYPE_LABEL[tx.type]} · {methodText}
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
