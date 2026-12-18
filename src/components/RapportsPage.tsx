import React, { useMemo, useState } from 'react';
import { PackagePlus, ReceiptText, TrendingUp } from 'lucide-react';
import { usePos } from '../context/PosContext';
import { AppPage } from '../types';
import {
  computePeriodReport,
  formatMoney,
  formatNumberFr,
  getMonthRange,
  getTodayStr,
  getWeekRange,
} from '../utils/finance';
import { ShopHeaderPill } from './ShopHeaderPill';

interface RapportsPageProps {
  onNavigate: (page: AppPage) => void;
}

type PeriodMode = 'today' | 'week' | 'month' | 'custom';

export const RapportsPage: React.FC<RapportsPageProps> = ({ onNavigate }) => {
  const { transactions, settings, balances, hideBalances } = usePos();
  const [periodMode, setPeriodMode] = useState<PeriodMode>('month');
  const [customStart, setCustomStart] = useState(getMonthRange().start);
  const [customEnd, setCustomEnd] = useState(getTodayStr());

  const { startDate, endDate } = useMemo(() => {
    const today = getTodayStr();
    if (periodMode === 'today') return { startDate: today, endDate: today };
    if (periodMode === 'week') {
      const r = getWeekRange();
      return { startDate: r.start, endDate: r.end };
    }
    if (periodMode === 'month') {
      const r = getMonthRange();
      return { startDate: r.start, endDate: r.end };
    }
    return {
      startDate: customStart <= customEnd ? customStart : customEnd,
      endDate: customEnd >= customStart ? customEnd : customStart,
    };
  }, [periodMode, customStart, customEnd]);

  const todaySales = useMemo(() => {
    const t = getTodayStr();
    return computePeriodReport(transactions, settings, t, t).totalSales;
  }, [transactions, settings]);

  const weekSales = useMemo(() => {
    const r = getWeekRange();
    return computePeriodReport(transactions, settings, r.start, r.end).totalSales;
  }, [transactions, settings]);

  const monthSales = useMemo(() => {
    const r = getMonthRange();
    return computePeriodReport(transactions, settings, r.start, r.end).totalSales;
  }, [transactions, settings]);

  const report = useMemo(
    () => computePeriodReport(transactions, settings, startDate, endDate),
    [transactions, settings, startDate, endDate]
  );

  const maxDailyValue = useMemo(() => {
    let max = 0;
    for (const pt of report.dailySeries) {
      max = Math.max(max, pt.sales, pt.expenses);
    }
    return max > 0 ? max : 1;
  }, [report.dailySeries]);

  const moneyDisplay = (val: number, compact = false) =>
    hideBalances ? '•••• F' : formatMoney(val, settings.currency, compact);

  return (
    <div className="min-h-full flex flex-col pos-header-bg">
      {/* Header */}
      <div className="px-4 pt-safe pb-5 lg:px-8 lg:pt-6">
        <div className="max-w-6xl mx-auto">
          <div className="flex items-center justify-between gap-3">
            <ShopHeaderPill />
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

          <div className="mt-4">
            <h1 className="text-xl font-bold text-white">Rapports et Statistiques</h1>
            <p className="text-xs text-white/80 mt-0.5">
              Chiffre d’affaires, trésorerie et bénéfice estimé séparés clairement
            </p>
          </div>
        </div>
      </div>

      {/* White Sheet */}
      <div className="flex-1 bg-white rounded-t-[28px] lg:rounded-t-[32px] px-4 pt-5 pb-24 lg:px-8 lg:py-8">
        <div className="max-w-6xl mx-auto space-y-6">
          {/* Period Selector */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#F4F7FA] rounded-xl">
              {(
                [
                  ['today', "Aujourd'hui"],
                  ['week', 'Cette semaine'],
                  ['month', 'Ce mois'],
                  ['custom', 'Personnalisée'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setPeriodMode(mode)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    periodMode === mode
                      ? 'bg-[#006B68] text-white shadow-xs'
                      : 'text-slate-600 hover:text-[#0E2B2E]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {periodMode === 'custom' && (
              <div className="flex items-center gap-2 text-xs">
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <span className="text-slate-400">au</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            )}
          </div>

          {/* 1. Sales Benchmarks (Jour / Semaine / Mois) */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
            <div className="rounded-2xl border border-slate-200 bg-[#F8FAFB] p-3.5 sm:p-4">
              <p className="text-xs font-medium text-slate-500">Ventes du jour</p>
              <p className="text-base sm:text-xl font-bold text-[#0E2B2E] tabular-nums mt-1">
                {moneyDisplay(todaySales, true)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-[#F8FAFB] p-3.5 sm:p-4">
              <p className="text-xs font-medium text-slate-500">Cette semaine</p>
              <p className="text-base sm:text-xl font-bold text-[#0E2B2E] tabular-nums mt-1">
                {moneyDisplay(weekSales, true)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-[#F8FAFB] p-3.5 sm:p-4">
              <p className="text-xs font-medium text-slate-500">Ce mois</p>
              <p className="text-base sm:text-xl font-bold text-[#0E2B2E] tabular-nums mt-1">
                {moneyDisplay(monthSales, true)}
              </p>
            </div>
          </div>

          {/* 2. Three Financial Pillars (CA vs Trésorerie vs Bénéfice) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Profit & Loss Breakdown */}
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-xl bg-[#D1EAE7] text-[#006B68] flex items-center justify-center">
                    <TrendingUp className="w-4 h-4" />
                  </span>
                  <div>
                    <h2 className="text-sm font-bold text-[#0E2B2E]">
                      Résultat estimé sur la période
                    </h2>
                    <p className="text-xs text-slate-500">
                      Calculé selon le coût des marchandises vendues (CMV) et les charges
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('parametres')}
                  className="text-xs font-semibold text-[#006B68] hover:underline whitespace-nowrap"
                >
                  Marge : {settings.estimatedMarginPercent}%
                </button>
              </div>

              <div className="divide-y divide-slate-100 text-sm">
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-slate-600">
                    Chiffre d’affaires (Ventes · {report.salesCount})
                  </span>
                  <span className="font-bold text-[#0E2B2E] tabular-nums">
                    {moneyDisplay(report.totalSales)}
                  </span>
                </div>

                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-slate-600">
                    − Coût des marchandises vendues ({100 - settings.estimatedMarginPercent}%)
                  </span>
                  <span className="font-medium text-slate-700 tabular-nums">
                    −{moneyDisplay(report.estimatedCogs)}
                  </span>
                </div>

                <div className="py-2.5 flex items-center justify-between bg-[#F8FAFB] px-2 -mx-2 rounded-lg">
                  <span className="font-semibold text-[#0E2B2E]">
                    = Marge brute estimée ({settings.estimatedMarginPercent}%)
                  </span>
                  <span className="font-bold text-[#006B68] tabular-nums">
                    {moneyDisplay(report.grossMargin)}
                  </span>
                </div>

                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-slate-600">
                    − Dépenses / Charges ({report.expensesCount})
                  </span>
                  <span className="font-medium text-red-600 tabular-nums">
                    −{moneyDisplay(report.totalExpenses)}
                  </span>
                </div>

                <div className="pt-3 flex items-center justify-between">
                  <span className="text-base font-bold text-[#0E2B2E]">
                    = Bénéfice net estimé
                  </span>
                  <span
                    className={`text-lg font-bold tabular-nums ${
                      report.estimatedNetProfit >= 0 ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {moneyDisplay(report.estimatedNetProfit)}
                  </span>
                </div>
              </div>
            </div>

            {/* Cashflow & Stock Purchases */}
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-[#F8FAFB] p-5">
                <h2 className="text-sm font-bold text-[#0E2B2E] mb-3">
                  Trésorerie disponible (actuelle)
                </h2>
                <div className="space-y-2.5 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Solde Espèces</span>
                    <span className="font-bold text-[#006B68] tabular-nums">
                      {moneyDisplay(balances.cashBalance)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Solde Digital</span>
                    <span className="font-bold text-[#0E2B2E] tabular-nums">
                      {moneyDisplay(balances.digitalBalance)}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                    <span className="font-semibold text-[#0E2B2E]">Trésorerie totale</span>
                    <span className="text-base font-bold text-[#0E2B2E] tabular-nums">
                      {moneyDisplay(balances.totalBalance)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-slate-500">
                      Achats de marchandises (Stock)
                    </p>
                    <p className="text-xl font-bold text-[#0E2B2E] tabular-nums mt-1">
                      {moneyDisplay(report.totalPurchases)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('achats')}
                    className="px-3 py-2 rounded-xl bg-[#F4F7FA] hover:bg-[#E8EFF5] text-xs font-semibold text-[#006B68]"
                  >
                    {report.purchasesCount} achat(s)
                  </button>
                </div>
                <p className="text-xs text-slate-500 mt-2">
                  Comptabilisés en réapprovisionnement de stock (séparés des dépenses d’exploitation).
                </p>
              </div>
            </div>
          </div>

          {/* 3. Sales Evolution Chart */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h2 className="text-sm font-bold text-[#0E2B2E]">
                Évolution des ventes et dépenses
              </h2>
              <div className="flex items-center gap-4 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-xs bg-[#006B68]" /> Ventes
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-xs bg-[#FF9500]" /> Dépenses
                </span>
              </div>
            </div>

            {report.dailySeries.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                Aucune donnée sur cette période.
              </p>
            ) : (
              <div className="overflow-x-auto pb-2">
                <div
                  className="flex items-end gap-2 h-44 pt-4"
                  style={{ minWidth: Math.max(320, report.dailySeries.length * 36) }}
                >
                  {report.dailySeries.map((pt) => {
                    const salesH = Math.round((pt.sales / maxDailyValue) * 120);
                    const expH = Math.round((pt.expenses / maxDailyValue) * 120);
                    return (
                      <div
                        key={pt.dateStr}
                        className="flex-1 flex flex-col items-center justify-end gap-1.5 min-w-[28px]"
                        title={`${pt.label} · Ventes: ${formatNumberFr(pt.sales)} · Dépenses: ${formatNumberFr(pt.expenses)}`}
                      >
                        <div className="w-full flex items-end justify-center gap-1 h-[124px]">
                          <div
                            className="w-2.5 sm:w-3.5 rounded-t-md bg-[#006B68] transition-all"
                            style={{ height: `${pt.sales > 0 ? Math.max(4, salesH) : 0}px` }}
                          />
                          <div
                            className="w-2.5 sm:w-3.5 rounded-t-md bg-[#FF9500] transition-all"
                            style={{ height: `${pt.expenses > 0 ? Math.max(4, expH) : 0}px` }}
                          />
                        </div>
                        <span className="text-[10px] text-slate-500 tabular-nums whitespace-nowrap">
                          {pt.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 4. Payment Channels & Expense Categories Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-bold text-[#0E2B2E] mb-3">
                Ventes par mode de paiement
              </h2>
              {report.salesByPaymentMethod.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">Aucune vente sur cette période.</p>
              ) : (
                <div className="space-y-3">
                  {report.salesByPaymentMethod.map((item) => {
                    const pct = report.totalSales > 0 ? Math.round((item.amount / report.totalSales) * 100) : 0;
                    return (
                      <div key={item.name}>
                        <div className="flex justify-between text-xs font-semibold text-[#0E2B2E] mb-1">
                          <span>{item.name}</span>
                          <span className="tabular-nums">
                            {moneyDisplay(item.amount, true)} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              item.channel === 'cash' ? 'bg-[#006B68]' : 'bg-[#FF9500]'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-bold text-[#0E2B2E] mb-3">
                Dépenses par catégorie
              </h2>
              {report.expensesByCategory.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">Aucune dépense sur cette période.</p>
              ) : (
                <div className="space-y-3">
                  {report.expensesByCategory.map((item) => {
                    const pct =
                      report.totalExpenses > 0
                        ? Math.round((item.amount / report.totalExpenses) * 100)
                        : 0;
                    return (
                      <div key={item.name}>
                        <div className="flex justify-between text-xs font-semibold text-[#0E2B2E] mb-1">
                          <span>{item.name}</span>
                          <span className="tabular-nums">
                            {moneyDisplay(item.amount, true)} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-amber-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
