import { FIELD_LIMITS, ProductItem, ShopSettings, TransactionRecord } from '../types';

export type WalletKey = 'cash' | 'wave' | 'orange_money' | 'other_digital';

export function formatNumberFr(value: number): string {
  const rounded = Math.round(value);
  return rounded.toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ');
}

export function formatQuantityFr(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 100) / 100;
  return rounded.toLocaleString('fr-FR', { maximumFractionDigits: 2 }).replace(/\u202f|\u00a0/g, ' ');
}

export function formatMoney(amount: number, currency = 'FCFA', compact = false): string {
  const formatted = formatNumberFr(amount);
  const unit = compact ? 'F' : currency;
  return `${formatted} ${unit}`;
}

export function formatUnitPriceFr(value: number, currency = 'FCFA', compact = true): string {
  if (!Number.isFinite(value)) return `0 ${compact ? 'F' : currency}`;
  const rounded = Math.round(value * 10000) / 10000;
  const hasDecimals = Math.abs(rounded - Math.round(rounded)) > 1e-6;
  const formatted = hasDecimals
    ? rounded.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 4 }).replace(/\u202f|\u00a0/g, ' ')
    : formatNumberFr(rounded);
  return `${formatted} ${compact ? 'F' : currency}`;
}

export function formatSaleItemUnit(
  item: { unit?: string; variantId?: string; variantName?: string; isVariant?: boolean },
  quantity: number
): string {
  const hasVariant = Boolean(item.isVariant || item.variantId || item.variantName);
  if (hasVariant) {
    const rawUnit = (item.unit || '').trim().toLowerCase();
    if (
      rawUnit === 'paquet' ||
      rawUnit === 'rouleau' ||
      rawUnit === 'boîte' ||
      rawUnit === 'sachet'
    ) {
      return quantity > 1 && !rawUnit.endsWith('s') ? `${rawUnit}s` : rawUnit;
    }
    return quantity > 1 ? 'lots' : 'lot';
  }
  return (item.unit || 'pièce').trim() || 'pièce';
}

export function toLocalDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayStr(): string {
  return toLocalDateStr(new Date());
}

export function getWeekRange(refDate = new Date()): { start: string; end: string } {
  const d = new Date(refDate);
  const day = d.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const start = new Date(d);
  start.setDate(d.getDate() + diffToMonday);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return { start: toLocalDateStr(start), end: toLocalDateStr(end) };
}

export function getMonthRange(refDate = new Date()): { start: string; end: string } {
  const start = new Date(refDate.getFullYear(), refDate.getMonth(), 1);
  const end = new Date(refDate.getFullYear(), refDate.getMonth() + 1, 0);
  return { start: toLocalDateStr(start), end: toLocalDateStr(end) };
}

export function formatDateTimeFr(timestampMs: number): string {
  const d = new Date(timestampMs);
  const datePart = d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
  });
  const timePart = d.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${datePart} · ${timePart}`;
}

export function formatDateFr(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function resolveWalletKey(
  paymentMethodId?: string,
  paymentMethodName?: string,
  paymentChannel?: 'cash' | 'digital'
): WalletKey {
  const id = (paymentMethodId || '').toLowerCase();
  const name = (paymentMethodName || '').toLowerCase();
  if (id === 'cash' || (paymentChannel === 'cash' && id !== 'wave' && id !== 'orange_money')) {
    return 'cash';
  }
  if (id === 'wave' || name.includes('wave')) {
    return 'wave';
  }
  if (id === 'orange_money' || name.includes('orange')) {
    return 'orange_money';
  }
  return 'other_digital';
}

/**
 * Safely evaluates an expression containing + and × (e.g. "200×3+500") without using eval.
 */
export function evaluateKeypadExpression(expr: string): number {
  if (!expr) return 0;
  const normalized = expr.replace(/[*xX]/g, '×');
  const terms = normalized.split('+');
  let sum = 0;

  for (const term of terms) {
    const trimmedTerm = term.trim();
    if (!trimmedTerm) continue;

    const factors = trimmedTerm.split('×');
    let product = 1;
    let hasFactor = false;

    for (const factor of factors) {
      const trimmedFactor = factor.trim();
      if (!trimmedFactor) continue;
      const num = Number(trimmedFactor);
      if (Number.isFinite(num) && num >= 0) {
        product *= num;
        hasFactor = true;
      }
    }

    if (hasFactor) {
      sum += product;
    }
  }

  return Math.min(Math.round(sum), FIELD_LIMITS.maxAmount);
}

export function formatKeypadDisplay(expr: string): string {
  if (!expr) return '0';
  const normalized = expr.replace(/[*xX]/g, '×');
  return normalized
    .split('+')
    .map((term) => {
      if (term === '') return '';
      return term
        .split('×')
        .map((factor) => {
          if (factor === '') return '';
          const num = Number(factor);
          return Number.isFinite(num) ? formatNumberFr(num) : factor;
        })
        .join(' × ');
    })
    .join(' + ');
}

export interface Balances {
  cashBalance: number;
  waveBalance: number;
  orangeBalance: number;
  otherDigitalBalance: number;
  digitalBalance: number;
  totalBalance: number;
}

export function computeBalances(
  transactions: TransactionRecord[],
  settings: ShopSettings
): Balances {
  let cash = settings.openingCashBalance || 0;
  let wave = settings.openingWaveBalance || 0;
  let orange = settings.openingOrangeBalance || 0;
  let otherDigital = settings.openingDigitalBalance || 0;

  const addToWallet = (key: WalletKey, delta: number) => {
    if (key === 'cash') cash += delta;
    else if (key === 'wave') wave += delta;
    else if (key === 'orange_money') orange += delta;
    else otherDigital += delta;
  };

  for (const tx of transactions) {
    // Cancelled operations are kept for audit history but never affect treasury
    if (tx.status === 'cancelled') continue;

    if (tx.type === 'sale') {
      const wallet = resolveWalletKey(tx.paymentMethodId, tx.paymentMethodName, tx.paymentChannel);
      addToWallet(wallet, tx.amount);
    } else if (tx.type === 'expense' || tx.type === 'purchase' || tx.type === 'withdrawal') {
      const wallet = resolveWalletKey(tx.paymentMethodId, tx.paymentMethodName, tx.paymentChannel);
      addToWallet(wallet, -tx.amount);
    } else if (tx.type === 'transfer') {
      const digitalKey = resolveWalletKey(tx.paymentMethodId, tx.paymentMethodName, 'digital');
      const targetDigital: WalletKey = digitalKey === 'cash' ? 'other_digital' : digitalKey;
      if (tx.transferDirection === 'digital_to_cash') {
        addToWallet(targetDigital, -tx.amount);
        cash += tx.amount;
      } else if (tx.transferDirection === 'cash_to_digital') {
        cash -= tx.amount;
        addToWallet(targetDigital, tx.amount);
      }
    }
  }

  const roundedCash = Math.round(cash);
  const roundedWave = Math.round(wave);
  const roundedOrange = Math.round(orange);
  const roundedOther = Math.round(otherDigital);
  const digitalBalance = roundedWave + roundedOrange + roundedOther;

  return {
    cashBalance: roundedCash,
    waveBalance: roundedWave,
    orangeBalance: roundedOrange,
    otherDigitalBalance: roundedOther,
    digitalBalance,
    totalBalance: roundedCash + digitalBalance,
  };
}

export interface DailySeriesPoint {
  dateStr: string;
  label: string;
  sales: number;
  expenses: number;
  purchases: number;
  profit: number;
}

export interface ProductPerformanceRow {
  productId: string;
  name: string;
  unit: string;
  isVariant?: boolean;
  quantitySold: number;
  revenue: number;
  cost: number;
  profit: number;
}

export interface PeriodReport {
  startDate: string;
  endDate: string;
  totalSales: number;
  cashSales: number;
  waveSales: number;
  orangeSales: number;
  digitalSales: number;
  totalDiscounts: number;
  totalExpenses: number;
  totalWithdrawals: number;
  totalPurchases: number;
  totalTransfers: number;
  realCogs: number;
  manualEstimatedCogs: number;
  estimatedCogs: number;
  realCostSalesCount: number;
  manualSalesCount: number;
  grossMargin: number;
  estimatedNetProfit: number;
  salesCount: number;
  cancelledCount: number;
  expensesCount: number;
  withdrawalsCount: number;
  purchasesCount: number;
  dailySeries: DailySeriesPoint[];
  expensesByCategory: { name: string; amount: number }[];
  salesByPaymentMethod: { name: string; channel: 'cash' | 'digital'; amount: number }[];
  topSellingProducts: ProductPerformanceRow[];
  mostProfitableProducts: ProductPerformanceRow[];
  lowStockProducts: ProductItem[];
}

export function computePeriodReport(
  transactions: TransactionRecord[],
  settings: ShopSettings,
  startDate: string,
  endDate: string,
  products: ProductItem[] = []
): PeriodReport {
  const filtered = transactions.filter(
    (tx) => tx.dateStr >= startDate && tx.dateStr <= endDate
  );

  let totalSales = 0;
  let cashSales = 0;
  let waveSales = 0;
  let orangeSales = 0;
  let digitalSales = 0;
  let totalDiscounts = 0;
  let totalExpenses = 0;
  let totalWithdrawals = 0;
  let totalPurchases = 0;
  let totalTransfers = 0;
  let realCogs = 0;
  let manualEstimatedCogs = 0;
  let realCostSalesCount = 0;
  let manualSalesCount = 0;
  let salesCount = 0;
  let cancelledCount = 0;
  let expensesCount = 0;
  let withdrawalsCount = 0;
  let purchasesCount = 0;

  const fallbackMarginRatio =
    Math.max(0, Math.min(95, settings.estimatedMarginPercent ?? 30)) / 100;

  const expCatMap = new Map<string, number>();
  const payMethodMap = new Map<
    string,
    { name: string; channel: 'cash' | 'digital'; amount: number }
  >();
  const dailyMap = new Map<
    string,
    { sales: number; expenses: number; purchases: number; cogs: number }
  >();
  const prodStatsMap = new Map<string, ProductPerformanceRow>();

  for (const tx of filtered) {
    if (tx.status === 'cancelled') {
      if (tx.type === 'sale') cancelledCount += 1;
      continue;
    }

    const dayEntry = dailyMap.get(tx.dateStr) || {
      sales: 0,
      expenses: 0,
      purchases: 0,
      cogs: 0,
    };

    if (tx.type === 'sale') {
      totalSales += tx.amount;
      totalDiscounts += Math.max(0, tx.discount || 0);
      salesCount += 1;
      dayEntry.sales += tx.amount;

      const wallet = resolveWalletKey(
        tx.paymentMethodId,
        tx.paymentMethodName,
        tx.paymentChannel
      );
      if (wallet === 'cash') {
        cashSales += tx.amount;
      } else {
        digitalSales += tx.amount;
        if (wallet === 'wave') waveSales += tx.amount;
        else if (wallet === 'orange_money') orangeSales += tx.amount;
      }

      // Real Cost of Goods Sold (CMV) from product items when available
      const hasItems = Array.isArray(tx.items) && tx.items.length > 0;
      const isRealCost = Boolean(tx.hasRealCost || hasItems);
      let txCogs = 0;
      if (isRealCost) {
        if (typeof tx.costTotal === 'number' && Number.isFinite(tx.costTotal)) {
          txCogs = Math.max(0, Math.round(tx.costTotal));
        } else if (hasItems && tx.items) {
          txCogs = Math.max(
            0,
            Math.round(tx.items.reduce((acc, it) => acc + (it.lineCost ?? it.unitCost * it.quantity), 0))
          );
        }
        realCogs += txCogs;
        realCostSalesCount += 1;
      } else {
        // Fallback only for manual free-amount keypad sales without catalog products
        txCogs = Math.round(tx.amount * (1 - fallbackMarginRatio));
        manualEstimatedCogs += txCogs;
        manualSalesCount += 1;
      }
      dayEntry.cogs += txCogs;

      // Aggregate per-product performance for Top 10 & Profitability
      if (hasItems && tx.items) {
        const saleSubtotal =
          tx.subtotal && tx.subtotal > 0
            ? tx.subtotal
            : tx.items.reduce((sum, it) => sum + (it.lineTotal ?? it.unitPrice * it.quantity), 0);
        const discountRatio =
          saleSubtotal > 0 && tx.discount && tx.discount > 0
            ? Math.max(0, Math.min(1, (saleSubtotal - tx.discount) / saleSubtotal))
            : 1;

        for (const item of tx.items) {
          const key = item.variantId
            ? `${item.productId || item.name}__${item.variantId}`
            : item.productId || item.name.toLowerCase().trim();
          const lineRev = Math.round(
            (item.lineTotal ?? item.unitPrice * item.quantity) * discountRatio
          );
          const lineCost = Math.round(item.lineCost ?? item.unitCost * item.quantity);
          const isVariant = Boolean(item.variantId || item.variantName);
          const prev = prodStatsMap.get(key) || {
            productId: key,
            name: item.name,
            unit: item.unit || 'pièce',
            isVariant,
            quantitySold: 0,
            revenue: 0,
            cost: 0,
            profit: 0,
          };
          prev.isVariant = prev.isVariant || isVariant;
          prev.quantitySold = Math.round((prev.quantitySold + item.quantity) * 100) / 100;
          prev.revenue += lineRev;
          prev.cost += lineCost;
          prev.profit = prev.revenue - prev.cost;
          prodStatsMap.set(key, prev);
        }
      }

      const existingMethod = payMethodMap.get(tx.paymentMethodName) || {
        name: tx.paymentMethodName,
        channel: tx.paymentChannel,
        amount: 0,
      };
      existingMethod.amount += tx.amount;
      payMethodMap.set(tx.paymentMethodName, existingMethod);
    } else if (tx.type === 'expense') {
      totalExpenses += tx.amount;
      expensesCount += 1;
      dayEntry.expenses += tx.amount;
      const cat = tx.categoryName || 'Autres dépenses';
      expCatMap.set(cat, (expCatMap.get(cat) || 0) + tx.amount);
    } else if (tx.type === 'withdrawal') {
      // Owner personal withdrawals NEVER reduce business net profit
      totalWithdrawals += tx.amount;
      withdrawalsCount += 1;
    } else if (tx.type === 'purchase') {
      totalPurchases += tx.amount;
      purchasesCount += 1;
      dayEntry.purchases += tx.amount;
    } else if (tx.type === 'transfer') {
      totalTransfers += tx.amount;
    }

    dailyMap.set(tx.dateStr, dayEntry);
  }

  const estimatedCogs = Math.round(realCogs + manualEstimatedCogs);
  const grossMargin = Math.round(totalSales - estimatedCogs);
  const estimatedNetProfit = Math.round(grossMargin - totalExpenses);

  const dailySeries: DailySeriesPoint[] = [];
  const startDt = new Date(`${startDate}T00:00:00`);
  const endDt = new Date(`${endDate}T00:00:00`);
  const diffDays = Math.round((endDt.getTime() - startDt.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays >= 0 && diffDays <= 35) {
    for (let i = 0; i <= diffDays; i++) {
      const cur = new Date(startDt);
      cur.setDate(startDt.getDate() + i);
      const ds = toLocalDateStr(cur);
      const entry = dailyMap.get(ds) || { sales: 0, expenses: 0, purchases: 0, cogs: 0 };
      const label = cur.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
      dailySeries.push({
        dateStr: ds,
        label,
        sales: Math.round(entry.sales),
        expenses: Math.round(entry.expenses),
        purchases: Math.round(entry.purchases),
        profit: Math.round(entry.sales - entry.cogs - entry.expenses),
      });
    }
  } else {
    const sortedDates = Array.from(dailyMap.keys()).sort();
    for (const ds of sortedDates) {
      const entry = dailyMap.get(ds)!;
      const [, m, d] = ds.split('-');
      dailySeries.push({
        dateStr: ds,
        label: `${d}/${m}`,
        sales: Math.round(entry.sales),
        expenses: Math.round(entry.expenses),
        purchases: Math.round(entry.purchases),
        profit: Math.round(entry.sales - entry.cogs - entry.expenses),
      });
    }
  }

  const expensesByCategory = Array.from(expCatMap.entries())
    .map(([name, amount]) => ({ name, amount }))
    .sort((a, b) => b.amount - a.amount);

  const salesByPaymentMethod = Array.from(payMethodMap.values()).sort(
    (a, b) => b.amount - a.amount
  );

  const productPerf = Array.from(prodStatsMap.values());
  const topSellingProducts = [...productPerf]
    .sort((a, b) => b.revenue - a.revenue || b.quantitySold - a.quantitySold)
    .slice(0, 10);
  const mostProfitableProducts = [...productPerf]
    .sort((a, b) => b.profit - a.profit)
    .slice(0, 10);

  const lowStockProducts = products
    .filter((p) => p.active && p.stockQuantity <= p.lowStockThreshold)
    .sort((a, b) => a.stockQuantity - b.stockQuantity);

  return {
    startDate,
    endDate,
    totalSales: Math.round(totalSales),
    cashSales: Math.round(cashSales),
    waveSales: Math.round(waveSales),
    orangeSales: Math.round(orangeSales),
    digitalSales: Math.round(digitalSales),
    totalDiscounts: Math.round(totalDiscounts),
    totalExpenses: Math.round(totalExpenses),
    totalWithdrawals: Math.round(totalWithdrawals),
    totalPurchases: Math.round(totalPurchases),
    totalTransfers: Math.round(totalTransfers),
    realCogs: Math.round(realCogs),
    manualEstimatedCogs: Math.round(manualEstimatedCogs),
    estimatedCogs,
    realCostSalesCount,
    manualSalesCount,
    grossMargin,
    estimatedNetProfit,
    salesCount,
    cancelledCount,
    expensesCount,
    withdrawalsCount,
    purchasesCount,
    dailySeries,
    expensesByCategory,
    salesByPaymentMethod,
    topSellingProducts,
    mostProfitableProducts,
    lowStockProducts,
  };
}
