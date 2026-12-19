export type TransactionType = 'sale' | 'expense' | 'purchase' | 'transfer' | 'withdrawal';
export type PaymentChannel = 'cash' | 'digital';
export type TransferDirection = 'none' | 'digital_to_cash' | 'cash_to_digital';
export type CategoryKind = 'expense' | 'purchase';
export type TransactionStatus = 'completed' | 'cancelled';

export type AppPage =
  | 'caisse'
  | 'produits'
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
  openingWaveBalance?: number;
  openingOrangeBalance?: number;
  pinHash?: string;
  pinEnabled?: boolean;
}

export interface ProductVariant {
  id: string;
  name: string;
  purchasePrice: number;
  salePrice: number;
  stockQuantity: number;
  /**
   * 0 = variant tracks its own stockQuantity.
   * > 0 = variant deducts (quantity * parentQtyFactor) from parent product stock (e.g. 0.5 for "50 cm extra" on a fabric sold per meter).
   */
  parentQtyFactor?: number;
}

export interface ProductItem {
  id: string;
  ownerId: string;
  name: string;
  category: string;
  photoDataUrl: string;
  stockQuantity: number;
  unit: string;
  purchasePrice: number;
  salePrice: number;
  lowStockThreshold: number;
  active: boolean;
  variants?: ProductVariant[];
}

export interface SaleLineItem {
  productId: string;
  variantId?: string;
  variantName?: string;
  parentQtyFactor?: number;
  name: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  lineTotal: number;
  lineCost: number;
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
  productId?: string;
  productName: string;
  variantId?: string;
  variantName?: string;
  quantity: number;
  unitPrice: number;
  supplier: string;
  subtotal?: number;
  discount?: number;
  costTotal?: number;
  hasRealCost?: boolean;
  items?: SaleLineItem[];
  status?: TransactionStatus;
  cancelReason?: string;
  cancelledAt?: number;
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
  variantNameMax: 64,
  maxVariantsPerProduct: 30,
  unitMax: 24,
  supplierMax: 100,
  paymentMethodNameMax: 64,
  cancelReasonMax: 200,
  photoDataUrlMax: 150_000,
  maxItemsPerSale: 40,
  maxAmount: 1_000_000_000,
  maxQuantity: 1_000_000,
} as const;

export const DEFAULT_PRODUCT_UNITS = [
  'pièce',
  'mètre',
  'rouleau',
  'paquet',
  'bobine',
  'boîte',
  'lot',
  'douzaine',
  'sachet',
  'kg',
] as const;

export const DEFAULT_PRODUCT_CATEGORIES = [
  'Fils & Bobines',
  'Boutons',
  'Fermetures éclair',
  'Tissus & Dentelles',
  'Rubans & Galons',
  'Élastiques',
  'Aiguilles & Épingles',
  'Perles & Broderie',
  'Accessoires couture',
  'Autres articles',
] as const;

export const DEFAULT_PAYMENT_METHODS: Omit<PaymentMethodItem, 'ownerId'>[] = [
  { id: 'cash', name: 'Espèces', channel: 'cash', isBuiltIn: true, active: true },
  { id: 'wave', name: 'Wave', channel: 'digital', isBuiltIn: true, active: true },
  { id: 'orange_money', name: 'Orange Money', channel: 'digital', isBuiltIn: true, active: true },
  { id: 'other_digital', name: 'Autre paiement numérique', channel: 'digital', isBuiltIn: true, active: true },
];

export const DEFAULT_CATEGORIES: Omit<CategoryItem, 'ownerId'>[] = [
  { id: 'cat_transport', name: 'Transport', kind: 'expense', isDefault: true },
  { id: 'cat_magasin', name: 'Dépenses du magasin', kind: 'expense', isDefault: true },
  { id: 'cat_repas', name: 'Repas et besoins personnels', kind: 'expense', isDefault: true },
  { id: 'cat_loyer', name: 'Loyer', kind: 'expense', isDefault: true },
  { id: 'cat_internet', name: 'Internet', kind: 'expense', isDefault: true },
  { id: 'cat_electricite', name: 'Électricité', kind: 'expense', isDefault: true },
  { id: 'cat_autres', name: 'Autres dépenses', kind: 'expense', isDefault: true },
  { id: 'cat_stock_mercerie', name: 'Fournitures mercerie', kind: 'purchase', isDefault: true },
];
