import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  PackagePlus,
  ReceiptText,
  TrendingUp,
  UserMinus,
} from 'lucide-react';
import { usePos } from '../context/PosContext';
import { AppPage } from '../types';
import {
  computePeriodReport,
  formatMoney,
  formatQuantityFr,
  formatSaleItemUnit,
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
  const { transactions, products, settings, balances, hideBalances } = usePos();
  const [periodMode, setPeriodMode] = useState<PeriodMode>('month');
  const [customStart, setCustomStart] = useState(getMonthRange().start);
  const [customEnd, setCustomEnd] = useState(getTodayStr());
  const [selectedDayStr, setSelectedDayStr] = useState<string | null>(null);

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
    () => computePeriodReport(transactions, settings, startDate, endDate, products),
    [transactions, settings, startDate, endDate, products]
  );

  const maxDailyValue = useMemo(() => {
    let max = 0;
    for (const pt of report.dailySeries) {
      max = Math.max(max, pt.sales, Math.max(0, pt.profit));
    }
    return max > 0 ? max : 1;
  }, [report.dailySeries]);

  const activeDayPoint = useMemo(() => {
    if (!selectedDayStr) return null;
    return report.dailySeries.find((pt) => pt.dateStr === selectedDayStr) || null;
  }, [report.dailySeries, selectedDayStr]);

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
            <h1 className="text-xl font-bold text-white">Rapports & Bénéfices</h1>
            <p className="text-xs text-white/80 mt-0.5">
              CMV réel par produit, dépenses pro et retraits personnels séparés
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

          {/* 2. Profit & Loss + Separate Treasury & Personal Withdrawals */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Profit & Loss Breakdown */}
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-start justify-between gap-2 mb-4">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-xl bg-[#D1EAE7] text-[#006B68] flex items-center justify-center shrink-0">
                    <TrendingUp className="w-4 h-4" />
                  </span>
                  <div>
                    <h2 className="text-sm font-bold text-[#0E2B2E]">
                      Résultat sur la période
                    </h2>
                    <p className="text-xs text-slate-500">
                      {report.realCostSalesCount > 0 && report.manualSalesCount > 0
                        ? `Coût réel pour ${report.realCostSalesCount} vente(s) produits · estimé (${settings.estimatedMarginPercent}%) pour ${report.manualSalesCount} vente(s) manuelles`
                        : report.realCostSalesCount > 0
                          ? `Calculé sur les coûts d’achat réels (${report.realCostSalesCount} vente(s))`
                          : `Estimation à ${settings.estimatedMarginPercent}% de marge (ventes manuelles clavier)`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('parametres')}
                  className="text-xs font-semibold text-[#006B68] hover:underline whitespace-nowrap shrink-0"
                >
                  Paramètres
                </button>
              </div>

              <div className="divide-y divide-slate-100 text-sm">
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-slate-600">
                    Chiffre d’affaires ({report.salesCount} vente{report.salesCount > 1 ? 's' : ''})
                  </span>
                  <span className="font-bold text-[#0E2B2E] tabular-nums">
                    {moneyDisplay(report.totalSales)}
                  </span>
                </div>

                {report.totalDiscounts > 0 && (
                  <div className="py-2 flex items-center justify-between text-xs text-slate-500">
                    <span>Remises accordées (déjà déduites du CA)</span>
                    <span className="tabular-nums">−{moneyDisplay(report.totalDiscounts)}</span>
                  </div>
                )}

                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-slate-600">− Coût des marchandises vendues (CMV)</span>
                  <span className="font-medium text-slate-700 tabular-nums">
                    −{moneyDisplay(report.estimatedCogs)}
                  </span>
                </div>

                <div className="py-2.5 flex items-center justify-between bg-[#F8FAFB] px-2 -mx-2 rounded-lg">
                  <span className="font-semibold text-[#0E2B2E]">= Marge brute</span>
                  <span className="font-bold text-[#006B68] tabular-nums">
                    {moneyDisplay(report.grossMargin)}
                  </span>
                </div>

                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-slate-600">
                    − Dépenses professionnelles ({report.expensesCount})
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

              {report.cancelledCount > 0 && (
                <p className="mt-3 text-[11px] text-slate-500">
                  {report.cancelledCount} vente(s) annulée(s) sur cette période (exclues des totaux).
                </p>
              )}
            </div>

            {/* Right Stack: Treasury + Separate Personal Withdrawals + Purchases */}
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-[#F8FAFB] p-5">
                <h2 className="text-sm font-bold text-[#0E2B2E] mb-3">
                  Trésorerie disponible (actuelle)
                </h2>
                <div className="space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Solde Espèces</span>
                    <span className="font-bold text-[#006B68] tabular-nums">
                      {moneyDisplay(balances.cashBalance)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Solde Wave</span>
                    <span className="font-bold text-sky-700 tabular-nums">
                      {moneyDisplay(balances.waveBalance)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600">Solde Orange Money</span>
                    <span className="font-bold text-orange-600 tabular-nums">
                      {moneyDisplay(balances.orangeBalance)}
                    </span>
                  </div>
                  {balances.otherDigitalBalance !== 0 && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600">Autre digital</span>
                      <span className="font-bold text-[#0E2B2E] tabular-nums">
                        {moneyDisplay(balances.otherDigitalBalance)}
                      </span>
                    </div>
                  )}
                  <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                    <span className="font-semibold text-[#0E2B2E]">Total disponible</span>
                    <span className="text-base font-bold text-[#0E2B2E] tabular-nums">
                      {moneyDisplay(balances.totalBalance)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Separate Owner Personal Withdrawals Card */}
              <div className="rounded-2xl border border-purple-200 bg-purple-50/45 p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                    <UserMinus className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-purple-900">
                      Retraits personnels ({report.withdrawalsCount})
                    </p>
                    <p className="text-[11px] text-purple-700/80">
                      Hors charges · ne réduit pas le bénéfice
                    </p>
                  </div>
                </div>
                <p className="text-base font-bold text-purple-800 tabular-nums shrink-0">
                  {moneyDisplay(report.totalWithdrawals, true)}
                </p>
              </div>

              {/* Stock Purchases Card */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-slate-500">
                    Achats marchandises ({report.purchasesCount})
                  </p>
                  <p className="text-lg font-bold text-[#0E2B2E] tabular-nums mt-0.5">
                    {moneyDisplay(report.totalPurchases)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('achats')}
                  className="px-3 py-2 rounded-xl bg-[#F4F7FA] hover:bg-[#E8EFF5] text-xs font-semibold text-[#006B68] shrink-0"
                >
                  Approvisionner
                </button>
              </div>
            </div>
          </div>

          {/* 3. Sales & Profit Evolution Chart */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-sm font-bold text-[#0E2B2E]">
                  Graphique des ventes et des bénéfices
                </h2>
                {report.dailySeries.length > 6 && (
                  <p className="text-[11px] text-slate-400 mt-0.5 sm:hidden">
                    Faites glisser horizontalement pour voir toutes les dates
                  </p>
                )}
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-xs bg-[#006B68]" /> Ventes
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-xs bg-[#FF9500]" /> Bénéfice
                </span>
              </div>
            </div>

            {/* Selected day quick readout (mobile tap-friendly) */}
            {activeDayPoint && (
              <div className="mb-3 rounded-xl bg-[#F4F7FA] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                <span className="font-bold text-[#0E2B2E]">{activeDayPoint.label}</span>
                <div className="flex items-center gap-3">
                  <span className="text-[#006B68] font-semibold">
                    Ventes : {moneyDisplay(activeDayPoint.sales, true)}
                  </span>
                  <span
                    className={`font-semibold ${
                      activeDayPoint.profit >= 0 ? 'text-amber-700' : 'text-rose-600'
                    }`}
                  >
                    Bénéfice : {moneyDisplay(activeDayPoint.profit, true)}
                  </span>
                </div>
              </div>
            )}

            {report.dailySeries.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                Aucune donnée sur cette période.
              </p>
            ) : (
              (() => {
                const isFewPoints = report.dailySeries.length <= 3;
                const chartHeightPx = 140;
                const hasAnyActivity = report.dailySeries.some(
                  (pt) => pt.sales > 0 || pt.profit !== 0
                );

                return (
                  <div className="flex items-stretch gap-2">
                    {/* Left Y-axis ticks */}
                    <div
                      className="shrink-0 flex flex-col justify-between text-right pr-1 pb-6 pt-5 text-[10px] text-slate-400 tabular-nums select-none"
                      aria-hidden="true"
                    >
                      <span>{hideBalances ? '•••' : hasAnyActivity ? moneyDisplay(maxDailyValue, true) : '0 F'}</span>
                      <span>
                        {hideBalances
                          ? '•••'
                          : hasAnyActivity
                            ? moneyDisplay(Math.round(maxDailyValue / 2), true)
                            : ''}
                      </span>
                      <span>{hideBalances ? '•••' : '0 F'}</span>
                    </div>

                    {/* Horizontally scrollable bars container */}
                    <div className="flex-1 min-w-0 overflow-x-auto pb-2">
                      <div
                        className={`relative flex items-end pt-6 pb-1 ${
                          isFewPoints ? 'justify-center gap-8 sm:gap-12 w-full' : 'gap-2.5'
                        }`}
                        style={
                          isFewPoints
                            ? { minWidth: 220 }
                            : { minWidth: Math.max(300, report.dailySeries.length * 54) }
                        }
                      >
                        {/* Baseline & horizontal reference lines */}
                        <div className="pointer-events-none absolute inset-x-0 top-6 h-[140px] flex flex-col justify-between">
                          <div className="border-t border-dashed border-slate-200/80 w-full" />
                          <div className="border-t border-dashed border-slate-200/80 w-full" />
                          <div className="border-t border-slate-300 w-full" />
                        </div>

                        {report.dailySeries.map((pt) => {
                          const salesH =
                            pt.sales > 0
                              ? Math.max(6, Math.round((pt.sales / maxDailyValue) * chartHeightPx))
                              : 0;
                          const profitPositive = Math.max(0, pt.profit);
                          const profitH =
                            profitPositive > 0
                              ? Math.max(
                                  6,
                                  Math.round((profitPositive / maxDailyValue) * chartHeightPx)
                                )
                              : 0;
                          const isSelected = selectedDayStr === pt.dateStr;

                          return (
                            <button
                              key={pt.dateStr}
                              type="button"
                              onClick={() =>
                                setSelectedDayStr((prev) => (prev === pt.dateStr ? null : pt.dateStr))
                              }
                              className={`relative z-10 flex flex-col items-center justify-end gap-1.5 rounded-xl px-1 transition-colors ${
                                isFewPoints ? 'min-w-[96px]' : 'flex-1 min-w-[44px]'
                              } ${isSelected ? 'bg-[#EAF5F3]/80' : 'hover:bg-slate-50/80'}`}
                              title={`${pt.label} · Ventes : ${moneyDisplay(pt.sales)} · Bénéfice : ${moneyDisplay(pt.profit)}`}
                            >
                              <div
                                className={`w-full flex items-end justify-center ${
                                  isFewPoints ? 'gap-2.5' : 'gap-1'
                                }`}
                                style={{ height: `${chartHeightPx}px` }}
                              >
                                <div className="flex flex-col items-center justify-end h-full">
                                  {isFewPoints && pt.sales > 0 && (
                                    <span className="text-[10px] font-bold text-[#006B68] tabular-nums whitespace-nowrap mb-1">
                                      {moneyDisplay(pt.sales, true)}
                                    </span>
                                  )}
                                  <div
                                    className={`${
                                      isFewPoints ? 'w-9 sm:w-11' : 'w-3 sm:w-3.5'
                                    } rounded-t-md bg-[#006B68] transition-all`}
                                    style={{ height: `${salesH}px` }}
                                  />
                                </div>
                                <div className="flex flex-col items-center justify-end h-full">
                                  {isFewPoints && pt.profit !== 0 && (
                                    <span
                                      className={`text-[10px] font-bold tabular-nums whitespace-nowrap mb-1 ${
                                        pt.profit >= 0 ? 'text-amber-700' : 'text-rose-600'
                                      }`}
                                    >
                                      {moneyDisplay(pt.profit, true)}
                                    </span>
                                  )}
                                  <div
                                    className={`${
                                      isFewPoints ? 'w-9 sm:w-11' : 'w-3 sm:w-3.5'
                                    } rounded-t-md bg-[#FF9500] transition-all`}
                                    style={{ height: `${profitH}px` }}
                                  />
                                </div>
                              </div>
                              <span
                                className={`text-[10px] tabular-nums whitespace-nowrap ${
                                  isSelected
                                    ? 'font-bold text-[#006B68]'
                                    : 'text-slate-500 font-medium'
                                }`}
                              >
                                {pt.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })()
            )}
          </div>

          {/* 4. Top 10 Best-Selling & Most Profitable Products */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center gap-2 mb-3">
                <Award className="w-4 h-4 text-[#006B68]" />
                <h2 className="text-sm font-bold text-[#0E2B2E]">
                  Top 10 produits les plus vendus
                </h2>
              </div>
              {report.topSellingProducts.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">
                  Vendez des articles depuis Caisse → Produits pour voir le classement.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {report.topSellingProducts.map((p, idx) => {
                    const unitLabel = formatSaleItemUnit(
                      { unit: p.unit, isVariant: p.isVariant },
                      p.quantitySold
                    );
                    return (
                      <div
                        key={p.productId}
                        className="py-2.5 flex items-start justify-between gap-2.5 text-xs"
                      >
                        <div className="flex items-start gap-2 min-w-0 flex-1">
                          <span className="w-5 h-5 mt-0.5 rounded-md bg-[#F4F7FA] text-[#005B58] font-bold flex items-center justify-center shrink-0 tabular-nums">
                            {idx + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-[#0E2B2E] break-words leading-snug">
                              {p.name}
                            </p>
                            <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                              {formatQuantityFr(p.quantitySold)} {unitLabel}
                            </p>
                          </div>
                        </div>
                        <span className="font-bold text-[#0E2B2E] tabular-nums shrink-0 mt-0.5">
                          {moneyDisplay(p.revenue, true)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center gap-2 mb-3">
                <TrendingUp className="w-4 h-4 text-emerald-700" />
                <h2 className="text-sm font-bold text-[#0E2B2E]">
                  Produits les plus rentables
                </h2>
              </div>
              {report.mostProfitableProducts.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">
                  Les marges réelles par produit apparaîtront après vos ventes produits.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {report.mostProfitableProducts.map((p, idx) => {
                    const unitLabel = formatSaleItemUnit(
                      { unit: p.unit, isVariant: p.isVariant },
                      p.quantitySold
                    );
                    return (
                      <div
                        key={p.productId}
                        className="py-2.5 flex items-start justify-between gap-2.5 text-xs"
                      >
                        <div className="flex items-start gap-2 min-w-0 flex-1">
                          <span className="w-5 h-5 mt-0.5 rounded-md bg-emerald-50 text-emerald-700 font-bold flex items-center justify-center shrink-0 tabular-nums">
                            {idx + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-[#0E2B2E] break-words leading-snug">
                              {p.name}
                            </p>
                            <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                              {formatQuantityFr(p.quantitySold)} {unitLabel} · CA :{' '}
                              {moneyDisplay(p.revenue, true)}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`font-bold tabular-nums shrink-0 mt-0.5 ${
                            p.profit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          {p.profit >= 0 ? '+' : ''}
                          {moneyDisplay(p.profit, true)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* 5. Low Stock / Out of Stock Alerts */}
          {report.lowStockProducts.length > 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-5">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <h2 className="text-sm font-bold text-amber-950">
                    Produits en rupture ou stock faible ({report.lowStockProducts.length})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('produits')}
                  className="text-xs font-bold text-amber-900 hover:underline"
                >
                  Gérer le stock →
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {report.lowStockProducts.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl bg-white border border-amber-200 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="font-semibold text-[#0E2B2E] truncate">{p.name}</span>
                    <span
                      className={`font-bold tabular-nums shrink-0 ${
                        p.stockQuantity <= 0 ? 'text-rose-600' : 'text-amber-700'
                      }`}
                    >
                      {p.stockQuantity <= 0
                        ? 'Rupture'
                        : `${formatQuantityFr(p.stockQuantity)} ${p.unit}`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 6. Payment Channels & Expense Categories Breakdown */}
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
                    const pct =
                      report.totalSales > 0 ? Math.round((item.amount / report.totalSales) * 100) : 0;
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
                Dépenses pro par catégorie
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
