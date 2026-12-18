export type TransactionType = 'sale' | 'expense' | 'purchase' | 'transfer';
export type PaymentChannel = 'cash' | 'digital';
export type TransferDirection = 'none' | 'digital_to_cash' | 'cash_to_digital';
export type CategoryKind = 'expense' | 'purchase';

export type AppPage =
  | 'caisse'
  | 'transactions'
  | 'depenses'
  | 'achats'
  | 'rapports'
  | 'parametres';

export interface ShopSettings {
  ownerId: string;
  shopName: string;
  currency: string;
  estimatedMarginPercent: number;
  openingCashBalance: number;
  openingDigitalBalance: number;
}

export interface TransactionRecord {
  id: string;
  ownerId: string;
  type: TransactionType;
  amount: number;
  paymentMethodId: string;
  paymentMethodName: string;
  paymentChannel: PaymentChannel;
  transferDirection: TransferDirection;
  description: string;
  expression: string;
  categoryId: string;
  categoryName: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  supplier: string;
  dateStr: string;
  occurredAt: number;
}

export interface CategoryItem {
  id: string;
  ownerId: string;
  name: string;
  kind: CategoryKind;
  isDefault: boolean;
}

export interface PaymentMethodItem {
  id: string;
  ownerId: string;
  name: string;
  channel: PaymentChannel;
  isBuiltIn: boolean;
  active: boolean;
}

export const FIELD_LIMITS = {
  shopNameMax: 80,
  currencyMax: 10,
  descriptionMax: 250,
  expressionMax: 250,
  categoryNameMax: 64,
  productNameMax: 100,
  supplierMax: 100,
  paymentMethodNameMax: 64,
  maxAmount: 1_000_000_000,
} as const;

export const DEFAULT_PAYMENT_METHODS: Omit<PaymentMethodItem, 'ownerId'>[] = [
  { id: 'cash', name: 'Espèces', channel: 'cash', isBuiltIn: true, active: true },
  { id: 'orange_money', name: 'Orange Money', channel: 'digital', isBuiltIn: true, active: true },
  { id: 'wave', name: 'Wave', channel: 'digital', isBuiltIn: true, active: true },
  { id: 'other_digital', name: 'Autre paiement numérique', channel: 'digital', isBuiltIn: true, active: true },
];

export const DEFAULT_CATEGORIES: Omit<CategoryItem, 'ownerId'>[] = [
  { id: 'cat_transport', name: 'Transport', kind: 'expense', isDefault: true },
  { id: 'cat_loyer', name: 'Loyer', kind: 'expense', isDefault: true },
  { id: 'cat_electricite', name: 'Électricité', kind: 'expense', isDefault: true },
  { id: 'cat_internet', name: 'Internet', kind: 'expense', isDefault: true },
  { id: 'cat_autres', name: 'Autres charges', kind: 'expense', isDefault: true },
  { id: 'cat_stock_mercerie', name: 'Fournitures mercerie', kind: 'purchase', isDefault: true },
];
