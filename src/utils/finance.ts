import { FIELD_LIMITS, ShopSettings, TransactionRecord } from '../types';

export function formatNumberFr(value: number): string {
  const rounded = Math.round(value);
  return rounded.toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ');
}

export function formatMoney(amount: number, currency = 'FCFA', compact = false): string {
  const formatted = formatNumberFr(amount);
  const unit = compact ? 'F' : currency;
  return `${formatted} ${unit}`;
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
  digitalBalance: number;
  totalBalance: number;
}

export function computeBalances(
  transactions: TransactionRecord[],
  settings: ShopSettings
): Balances {
  let cash = settings.openingCashBalance || 0;
  let digital = settings.openingDigitalBalance || 0;

  for (const tx of transactions) {
    if (tx.type === 'sale') {
      if (tx.paymentChannel === 'cash') {
        cash += tx.amount;
      } else {
        digital += tx.amount;
      }
    } else if (tx.type === 'expense' || tx.type === 'purchase') {
      if (tx.paymentChannel === 'cash') {
        cash -= tx.amount;
      } else {
        digital -= tx.amount;
      }
    } else if (tx.type === 'transfer') {
      if (tx.transferDirection === 'digital_to_cash') {
        digital -= tx.amount;
        cash += tx.amount;
      } else if (tx.transferDirection === 'cash_to_digital') {
        cash -= tx.amount;
        digital += tx.amount;
      }
    }
  }

  return {
    cashBalance: Math.round(cash),
    digitalBalance: Math.round(digital),
    totalBalance: Math.round(cash + digital),
  };
}

export interface DailySeriesPoint {
  dateStr: string;
  label: string;
  sales: number;
  expenses: number;
  purchases: number;
}

export interface PeriodReport {
  startDate: string;
  endDate: string;
  totalSales: number;
  cashSales: number;
  digitalSales: number;
  totalExpenses: number;
  totalPurchases: number;
  totalTransfers: number;
  estimatedCogs: number;
  grossMargin: number;
  estimatedNetProfit: number;
  salesCount: number;
  expensesCount: number;
  purchasesCount: number;
  dailySeries: DailySeriesPoint[];
  expensesByCategory: { name: string; amount: number }[];
  salesByPaymentMethod: { name: string; channel: 'cash' | 'digital'; amount: number }[];
}

export function computePeriodReport(
  transactions: TransactionRecord[],
  settings: ShopSettings,
  startDate: string,
  endDate: string
): PeriodReport {
  const filtered = transactions.filter(
    (tx) => tx.dateStr >= startDate && tx.dateStr <= endDate
  );

  let totalSales = 0;
  let cashSales = 0;
  let digitalSales = 0;
  let totalExpenses = 0;
  let totalPurchases = 0;
  let totalTransfers = 0;
  let salesCount = 0;
  let expensesCount = 0;
  let purchasesCount = 0;

  const expCatMap = new Map<string, number>();
  const payMethodMap = new Map<string, { name: string; channel: 'cash' | 'digital'; amount: number }>();
  const dailyMap = new Map<string, { sales: number; expenses: number; purchases: number }>();

  for (const tx of filtered) {
    const dayEntry = dailyMap.get(tx.dateStr) || { sales: 0, expenses: 0, purchases: 0 };

    if (tx.type === 'sale') {
      totalSales += tx.amount;
      salesCount += 1;
      dayEntry.sales += tx.amount;
      if (tx.paymentChannel === 'cash') {
        cashSales += tx.amount;
      } else {
        digitalSales += tx.amount;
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
      const cat = tx.categoryName || 'Autres charges';
      expCatMap.set(cat, (expCatMap.get(cat) || 0) + tx.amount);
    } else if (tx.type === 'purchase') {
      totalPurchases += tx.amount;
      purchasesCount += 1;
      dayEntry.purchases += tx.amount;
    } else if (tx.type === 'transfer') {
      totalTransfers += tx.amount;
    }

    dailyMap.set(tx.dateStr, dayEntry);
  }

  // Cost of Goods Sold (CMV) = Sales * (1 - estimatedMarginPercent / 100)
  // Profit = Gross Margin (Sales - COGS) - Operating Expenses (never subtracting raw stock purchases)
  const marginRatio = Math.max(0, Math.min(95, settings.estimatedMarginPercent ?? 30)) / 100;
  const grossMargin = Math.round(totalSales * marginRatio);
  const estimatedCogs = Math.round(totalSales - grossMargin);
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
      const entry = dailyMap.get(ds) || { sales: 0, expenses: 0, purchases: 0 };
      const label = cur.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
      dailySeries.push({ dateStr: ds, label, ...entry });
    }
  } else {
    const sortedDates = Array.from(dailyMap.keys()).sort();
    for (const ds of sortedDates) {
      const entry = dailyMap.get(ds)!;
      const [, m, d] = ds.split('-');
      dailySeries.push({ dateStr: ds, label: `${d}/${m}`, ...entry });
    }
  }

  const expensesByCategory = Array.from(expCatMap.entries())
    .map(([name, amount]) => ({ name, amount }))
    .sort((a, b) => b.amount - a.amount);

  const salesByPaymentMethod = Array.from(payMethodMap.values()).sort(
    (a, b) => b.amount - a.amount
  );

  return {
    startDate,
    endDate,
    totalSales: Math.round(totalSales),
    cashSales: Math.round(cashSales),
    digitalSales: Math.round(digitalSales),
    totalExpenses: Math.round(totalExpenses),
    totalPurchases: Math.round(totalPurchases),
    totalTransfers: Math.round(totalTransfers),
    estimatedCogs,
    grossMargin,
    estimatedNetProfit,
    salesCount,
    expensesCount,
    purchasesCount,
    dailySeries,
    expensesByCategory,
    salesByPaymentMethod,
  };
}
