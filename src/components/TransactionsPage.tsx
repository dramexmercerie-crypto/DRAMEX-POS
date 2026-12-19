import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Coins,
  FileText,
  History,
  PackagePlus,
  Plus,
  ReceiptText,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { usePos } from '../context/PosContext';
import { AppPage, TransactionRecord, TransactionType } from '../types';
import {
  formatMoney,
  getMonthRange,
  getTodayStr,
  getWeekRange,
} from '../utils/finance';
import {
  PaiementChoiceModal,
  RetraitTransferModal,
  TransactionEditModal,
} from './Modals';
import { ShopHeaderPill } from './ShopHeaderPill';
import { TRANSACTION_TYPE_LABEL, TransactionRow } from './TransactionRow';

interface TransactionsPageProps {
  onNavigate: (page: AppPage) => void;
}

type DateFilterPreset = 'all' | 'today' | 'week' | 'month' | 'custom';
type TypeFilterOption = 'all' | TransactionType | 'cancelled';

export const TransactionsPage: React.FC<TransactionsPageProps> = ({ onNavigate }) => {
  const { transactions, balances, settings, hideBalances } = usePos();
  const [searchOpen, setSearchOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilterOption>('all');
  const [datePreset, setDatePreset] = useState<DateFilterPreset>('all');
  const [customDate, setCustomDate] = useState(getTodayStr());

  const [retraitOpen, setRetraitOpen] = useState(false);
  const [paiementOpen, setPaiementOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<TransactionRecord | null>(null);
  const [infoToast, setInfoToast] = useState<string | null>(null);

  const filteredTransactions = useMemo(() => {
    const today = getTodayStr();
    const week = getWeekRange();
    const month = getMonthRange();
    const q = searchQuery.trim().toLowerCase();

    return transactions.filter((tx) => {
      if (typeFilter === 'cancelled') {
        if (tx.status !== 'cancelled') return false;
      } else if (typeFilter !== 'all' && tx.type !== typeFilter) {
        return false;
      }

      if (datePreset === 'today' && tx.dateStr !== today) return false;
      if (datePreset === 'week' && (tx.dateStr < week.start || tx.dateStr > week.end)) return false;
      if (datePreset === 'month' && (tx.dateStr < month.start || tx.dateStr > month.end))
        return false;
      if (datePreset === 'custom' && customDate && tx.dateStr !== customDate) return false;

      if (q) {
        const haystack = [
          tx.description,
          tx.paymentMethodName,
          tx.categoryName,
          tx.productName,
          tx.supplier,
          tx.cancelReason || '',
          TRANSACTION_TYPE_LABEL[tx.type],
          String(tx.amount),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, searchQuery, typeFilter, datePreset, customDate]);

  const resetFilters = () => {
    setTypeFilter('all');
    setDatePreset('all');
    setSearchQuery('');
  };

  const moneyShort = (val: number) =>
    hideBalances ? '•••• F' : formatMoney(val, settings.currency, true);

  return (
    <div className="min-h-full flex flex-col pos-header-bg">
      {infoToast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 rounded-full bg-[#0E2B2E] text-white px-4 py-2 text-xs font-semibold shadow-lg">
          {infoToast}
        </div>
      )}

      {/* Teal Header */}
      <div className="px-4 pt-safe pb-5 lg:px-8 lg:pt-6">
        <div className="max-w-6xl mx-auto">
          <div className="flex items-center justify-between gap-3">
            <ShopHeaderPill />
            <button
              type="button"
              onClick={() => onNavigate('caisse')}
              aria-label="Nouvelle vente en caisse"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/12 hover:bg-white/22 text-white px-3.5 py-2 text-xs font-semibold transition-all min-h-[44px]"
            >
              <Plus className="w-4 h-4" />
              <span>Encaisser</span>
            </button>
          </div>

          {/* Separate Treasury Balances: Espèces / Wave / Orange Money */}
          <div className="mt-5 grid grid-cols-3 divide-x divide-white/20">
            <div className="pr-3">
              <p className="text-[11px] text-white/80 font-medium">Espèces</p>
              <p className="text-base sm:text-xl font-bold text-white tabular-nums mt-0.5 truncate">
                {moneyShort(balances.cashBalance)}
              </p>
            </div>
            <div className="px-3">
              <p className="text-[11px] text-white/80 font-medium">Wave</p>
              <p className="text-base sm:text-xl font-bold text-white tabular-nums mt-0.5 truncate">
                {moneyShort(balances.waveBalance)}
              </p>
            </div>
            <div className="pl-3">
              <p className="text-[11px] text-white/80 font-medium">Orange Money</p>
              <p className="text-base sm:text-xl font-bold text-white tabular-nums mt-0.5 truncate">
                {moneyShort(balances.orangeBalance)}
              </p>
            </div>
          </div>

          {balances.otherDigitalBalance !== 0 && (
            <p className="mt-2 text-[11px] text-white/75 tabular-nums">
              Autre digital : {moneyShort(balances.otherDigitalBalance)} · Total disponible :{' '}
              <strong className="text-white">{moneyShort(balances.totalBalance)}</strong>
            </p>
          )}
        </div>
      </div>

      {/* Rounded White Sheet */}
      <div className="flex-1 bg-white rounded-t-[28px] lg:rounded-t-[32px] px-4 pt-5 pb-24 lg:px-8 lg:py-8 shadow-[0_-8px_30px_rgba(0,40,40,0.14)]">
        <div className="max-w-6xl mx-auto">
          {/* 4 Shortcut Buttons */}
          <div className="grid grid-cols-4 gap-2.5 sm:gap-4 max-w-2xl">
            <button
              type="button"
              onClick={resetFilters}
              className="flex flex-col items-center justify-center rounded-2xl bg-[#D1EAE6] border border-[#BBDCD7] py-3.5 px-2 text-[#005B58] hover:bg-[#C1E2DD] active:scale-[0.98] transition-all min-h-[82px]"
            >
              <History className="w-6 h-6 mb-1.5" />
              <span className="text-xs font-semibold whitespace-nowrap">Historique</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('rapports')}
              className="flex flex-col items-center justify-center rounded-2xl bg-[#F4F7FA] border border-[#E5ECF2] py-3.5 px-2 text-[#006B68] hover:bg-[#E9F0F5] active:scale-[0.98] transition-all min-h-[82px]"
            >
              <BarChart3 className="w-6 h-6 mb-1.5" />
              <span className="text-xs font-semibold whitespace-nowrap">Rapports</span>
            </button>

            <button
              type="button"
              onClick={() => setRetraitOpen(true)}
              className="flex flex-col items-center justify-center rounded-2xl bg-[#F4F7FA] border border-[#E5ECF2] py-3.5 px-2 text-[#006B68] hover:bg-[#E9F0F5] active:scale-[0.98] transition-all min-h-[82px]"
            >
              <ArrowLeftRight className="w-6 h-6 mb-1.5" />
              <span className="text-xs font-semibold whitespace-nowrap">Transfert</span>
            </button>

            <button
              type="button"
              onClick={() => setPaiementOpen(true)}
              className="flex flex-col items-center justify-center rounded-2xl bg-[#F4F7FA] border border-[#E5ECF2] py-3.5 px-2 text-[#006B68] hover:bg-[#E9F0F5] active:scale-[0.98] transition-all min-h-[82px]"
            >
              <Coins className="w-6 h-6 mb-1.5" />
              <span className="text-xs font-semibold whitespace-nowrap">Sortie</span>
            </button>
          </div>

          {/* Direct access to Dépenses & Achats */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('depenses')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0E2B2E] hover:border-[#006B68] hover:text-[#006B68] transition-colors"
            >
              <ReceiptText className="w-4 h-4 text-amber-600" />
              Dépenses & Retraits perso
            </button>
            <button
              type="button"
              onClick={() => onNavigate('achats')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0E2B2E] hover:border-[#006B68] hover:text-[#006B68] transition-colors"
            >
              <PackagePlus className="w-4 h-4 text-[#006B68]" />
              Achats de Marchandises
            </button>
          </div>

          {/* Section Title + Search / Filter Triggers */}
          <div className="mt-6 flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-[#0E2B2E]">Transactions récentes</h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSearchOpen((v) => !v)}
                aria-label="Rechercher"
                className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                  searchOpen || searchQuery
                    ? 'bg-[#006B68] text-white'
                    : 'bg-[#F4F7FA] text-[#0E2B2E] hover:bg-[#E8EFF5]'
                }`}
              >
                <Search className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setFilterOpen((v) => !v)}
                aria-label="Filtrer"
                className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                  filterOpen || typeFilter !== 'all' || datePreset !== 'all'
                    ? 'bg-[#006B68] text-white'
                    : 'bg-[#F4F7FA] text-[#0E2B2E] hover:bg-[#E8EFF5]'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Search Bar */}
          {searchOpen && (
            <div className="mt-3 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher par montant, produit, note, Wave, Orange..."
                className="w-full rounded-xl border border-slate-200 bg-[#F7F9FA] pl-10 pr-10 py-2.5 text-sm text-[#0E2B2E] focus:outline-none focus:border-[#006B68] focus:bg-white"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          )}

          {/* Filter Panel */}
          {filterOpen && (
            <div className="mt-3 rounded-2xl border border-slate-200 bg-[#F8FAFB] p-3.5 space-y-3">
              <div>
                <p className="text-xs font-semibold text-slate-500 mb-1.5">Type d’opération</p>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['all', 'Tout'],
                      ['sale', 'Ventes'],
                      ['expense', 'Dépenses pro'],
                      ['withdrawal', 'Retraits perso'],
                      ['purchase', 'Achats stock'],
                      ['transfer', 'Transferts'],
                      ['cancelled', 'Annulées'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setTypeFilter(val)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        typeFilter === val
                          ? 'bg-[#006B68] text-white'
                          : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-500 mb-1.5">Période</p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ['all', 'Toutes dates'],
                      ['today', "Aujourd'hui"],
                      ['week', 'Cette semaine'],
                      ['month', 'Ce mois'],
                      ['custom', 'Date précise'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setDatePreset(val)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        datePreset === val
                          ? 'bg-[#006B68] text-white'
                          : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                  {datePreset === 'custom' && (
                    <input
                      type="date"
                      value={customDate}
                      onChange={(e) => setCustomDate(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs"
                    />
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Transactions List or Empty State */}
          {filteredTransactions.length === 0 ? (
            <div className="py-16 text-center">
              <div className="w-16 h-16 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-4">
                <FileText className="w-8 h-8" />
              </div>
              <p className="text-base font-semibold text-slate-700">
                {transactions.length === 0
                  ? "Vous n'avez aucune transaction récente"
                  : 'Aucune transaction trouvée'}
              </p>
              <p className="text-sm text-slate-500 mt-1">
                {transactions.length === 0
                  ? 'Encaissez votre première vente depuis la page Caisse.'
                  : 'Essayez de modifier vos filtres ou votre recherche.'}
              </p>
            </div>
          ) : (
            <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
              {filteredTransactions.map((tx) => (
                <TransactionRow
                  key={tx.id}
                  transaction={tx}
                  currency={settings.currency}
                  onSelect={setEditingTx}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <RetraitTransferModal
        open={retraitOpen}
        onClose={() => setRetraitOpen(false)}
        onSuccess={() => {
          setInfoToast('Transfert interne enregistré');
          setTimeout(() => setInfoToast(null), 2800);
        }}
      />

      <PaiementChoiceModal
        open={paiementOpen}
        onClose={() => setPaiementOpen(false)}
        onNavigate={onNavigate}
      />

      <TransactionEditModal transaction={editingTx} onClose={() => setEditingTx(null)} />
    </div>
  );
};
