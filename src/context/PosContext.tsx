import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from '../firebase';
import {
  CategoryItem,
  CategoryKind,
  DEFAULT_CATEGORIES,
  DEFAULT_PAYMENT_METHODS,
  FIELD_LIMITS,
  PaymentChannel,
  PaymentMethodItem,
  ProductItem,
  ProductVariant,
  SaleLineItem,
  ShopSettings,
  TransactionRecord,
  TransactionStatus,
  TransactionType,
  TransferDirection,
} from '../types';
import { hashPin } from '../utils/crypto';
import { Balances, computeBalances, getTodayStr } from '../utils/finance';

const LOCAL_STORAGE_KEY = 'mercerie_pos_local_v1';
const HIDE_BALANCES_KEY = 'mercerie_pos_hide_balances';
const MODE_KEY = 'mercerie_pos_mode';

interface LocalStorePayload {
  settings: ShopSettings;
  transactions: TransactionRecord[];
  products: ProductItem[];
  categories: CategoryItem[];
  paymentMethods: PaymentMethodItem[];
}

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function clampStr(value: string | undefined, max: number): string {
  return (value ?? '').trim().slice(0, max);
}

function clampSafeId(value: string | undefined): string {
  return clampStr(value, 64).replace(/[^a-zA-Z0-9_-]/g, '_');
}

function clampAmount(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(Math.round(value), FIELD_LIMITS.maxAmount);
}

function clampNonNegativeAmount(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(Math.round(value), FIELD_LIMITS.maxAmount);
}

/**
 * Preserves up to 4 decimal places for internal unit costs (e.g. 6500 / 200 = 32.5 FCFA)
 * so COGS calculations stay exact without rounding drift.
 */
function clampUnitCost(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(Math.round(value * 10000) / 10000, FIELD_LIMITS.maxAmount);
}

function clampQuantity(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(Math.round(value * 100) / 100, FIELD_LIMITS.maxQuantity);
}

function createDefaultLocalStore(): LocalStorePayload {
  return {
    settings: {
      ownerId: 'local',
      shopName: 'Dramex Mercerie',
      currency: 'FCFA',
      estimatedMarginPercent: 30,
      openingCashBalance: 0,
      openingDigitalBalance: 0,
      openingWaveBalance: 0,
      openingOrangeBalance: 0,
      pinHash: '',
      pinEnabled: false,
    },
    transactions: [],
    products: [],
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c, ownerId: 'local' })),
    paymentMethods: DEFAULT_PAYMENT_METHODS.map((m) => ({ ...m, ownerId: 'local' })),
  };
}

function loadLocalStore(): LocalStorePayload {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return createDefaultLocalStore();
    const parsed = JSON.parse(raw) as Partial<LocalStorePayload>;
    const defaults = createDefaultLocalStore();
    return {
      settings: { ...defaults.settings, ...(parsed.settings || {}) },
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      products: Array.isArray(parsed.products) ? parsed.products : [],
      categories:
        Array.isArray(parsed.categories) && parsed.categories.length > 0
          ? parsed.categories
          : defaults.categories,
      paymentMethods:
        Array.isArray(parsed.paymentMethods) && parsed.paymentMethods.length > 0
          ? parsed.paymentMethods
          : defaults.paymentMethods,
    };
  } catch {
    return createDefaultLocalStore();
  }
}

export interface NewProductInput {
  name: string;
  category: string;
  photoDataUrl?: string;
  stockQuantity: number;
  unit: string;
  purchasePrice: number;
  salePrice: number;
  lowStockThreshold: number;
  active?: boolean;
  variants?: ProductVariant[];
}

export interface NewTransactionInput {
  type: TransactionType;
  amount: number;
  paymentMethodId: string;
  paymentMethodName: string;
  paymentChannel: PaymentChannel;
  transferDirection?: TransferDirection;
  description?: string;
  expression?: string;
  categoryId?: string;
  categoryName?: string;
  productId?: string;
  productName?: string;
  variantId?: string;
  variantName?: string;
  quantity?: number;
  unitPrice?: number;
  supplier?: string;
  subtotal?: number;
  discount?: number;
  costTotal?: number;
  hasRealCost?: boolean;
  items?: SaleLineItem[];
  status?: TransactionStatus;
  cancelReason?: string;
  cancelledAt?: number;
  dateStr?: string;
  occurredAt?: number;
}

interface PosContextValue {
  authReady: boolean;
  user: User | null;
  storageMode: 'unselected' | 'cloud' | 'local';
  isLoadingData: boolean;
  hasPendingSync: boolean;
  settings: ShopSettings;
  transactions: TransactionRecord[];
  products: ProductItem[];
  categories: CategoryItem[];
  paymentMethods: PaymentMethodItem[];
  balances: Balances;
  hideBalances: boolean;
  localBackupCount: number;
  isPinLocked: boolean;
  unlockWithPin: (pin: string) => Promise<boolean>;
  setPin: (pin: string) => Promise<void>;
  disablePin: () => Promise<void>;
  lockApp: () => void;
  toggleHideBalances: () => void;
  chooseLocalMode: () => void;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  syncLocalToCloud: () => Promise<number>;
  addProduct: (input: NewProductInput) => Promise<ProductItem>;
  updateProduct: (id: string, input: Partial<NewProductInput>) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  addTransaction: (input: NewTransactionInput) => Promise<void>;
  updateTransaction: (id: string, input: NewTransactionInput) => Promise<void>;
  cancelTransaction: (id: string, reason: string) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  updateShopSettings: (patch: Partial<Omit<ShopSettings, 'ownerId'>>) => Promise<void>;
  addCategory: (name: string, kind: CategoryKind) => Promise<void>;
  updateCategory: (id: string, name: string) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  addPaymentMethod: (name: string, channel: PaymentChannel) => Promise<void>;
  togglePaymentMethod: (id: string, active: boolean) => Promise<void>;
  deletePaymentMethod: (id: string) => Promise<void>;
  exportBackupJson: () => string;
  importBackupJson: (jsonText: string) => Promise<number>;
}

const PosContext = createContext<PosContextValue | null>(null);

function sanitizeProductVariants(variants: ProductVariant[] | undefined): ProductVariant[] {
  if (!Array.isArray(variants)) return [];
  return variants
    .filter((v) => clampStr(v.name, FIELD_LIMITS.variantNameMax).length > 0)
    .slice(0, FIELD_LIMITS.maxVariantsPerProduct)
    .map((v) => ({
      id: clampSafeId(v.id) || makeSafeId('var'),
      name: clampStr(v.name, FIELD_LIMITS.variantNameMax),
      purchasePrice: clampUnitCost(v.purchasePrice),
      salePrice: clampNonNegativeAmount(v.salePrice),
      stockQuantity: Math.max(0, clampQuantity(v.stockQuantity)),
      parentQtyFactor:
        v.parentQtyFactor && Number.isFinite(v.parentQtyFactor) && v.parentQtyFactor > 0
          ? Math.min(Math.round(v.parentQtyFactor * 1000) / 1000, FIELD_LIMITS.maxQuantity)
          : 0,
    }));
}

function parseFirestoreVariants(raw: unknown): ProductVariant[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((v): v is Record<string, unknown> => typeof v === 'object' && v !== null)
    .map((v) => ({
      id: String(v.id || makeSafeId('var')),
      name: String(v.name || ''),
      purchasePrice: Number(v.purchasePrice ?? 0),
      salePrice: Number(v.salePrice ?? 0),
      stockQuantity: Number(v.stockQuantity ?? 0),
      parentQtyFactor: Number(v.parentQtyFactor ?? 0),
    }))
    .filter((v) => v.name.length > 0);
}

interface StockChangePlan {
  parentQtyDelta: number;
  newParentPurchasePrice?: number;
  variantChanges: Map<string, { qtyDelta: number; newPurchasePrice?: number }>;
}

function getOrCreateStockPlan(
  map: Map<string, StockChangePlan>,
  productId: string
): StockChangePlan {
  let plan = map.get(productId);
  if (!plan) {
    plan = { parentQtyDelta: 0, variantChanges: new Map() };
    map.set(productId, plan);
  }
  return plan;
}

function applyStockPlanToProduct(
  prod: ProductItem,
  plan: StockChangePlan
): { stockQuantity: number; purchasePrice: number; variants: ProductVariant[] } {
  const nextStock = Math.max(
    0,
    Math.round((prod.stockQuantity + plan.parentQtyDelta) * 1000) / 1000
  );
  const nextPurchasePrice =
    plan.newParentPurchasePrice !== undefined ? plan.newParentPurchasePrice : prod.purchasePrice;
  const nextVariants = (prod.variants || []).map((v) => {
    const vc = plan.variantChanges.get(v.id);
    if (!vc) return v;
    return {
      ...v,
      stockQuantity: Math.max(0, Math.round((v.stockQuantity + vc.qtyDelta) * 1000) / 1000),
      purchasePrice: vc.newPurchasePrice !== undefined ? vc.newPurchasePrice : v.purchasePrice,
    };
  });
  return { stockQuantity: nextStock, purchasePrice: nextPurchasePrice, variants: nextVariants };
}

function addSaleItemToStockMap(
  map: Map<string, StockChangePlan>,
  item: SaleLineItem,
  sign: -1 | 1
) {
  if (!item.productId) return;
  const plan = getOrCreateStockPlan(map, item.productId);
  const factor = item.parentQtyFactor && item.parentQtyFactor > 0 ? item.parentQtyFactor : 0;
  if (item.variantId && factor === 0) {
    const prev = plan.variantChanges.get(item.variantId)?.qtyDelta || 0;
    plan.variantChanges.set(item.variantId, { qtyDelta: prev + sign * item.quantity });
  } else {
    const unitsToMove = factor > 0 ? item.quantity * factor : item.quantity;
    plan.parentQtyDelta += sign * unitsToMove;
  }
}

function sanitizeSaleItems(items: SaleLineItem[] | undefined): SaleLineItem[] {
  if (!Array.isArray(items)) return [];
  return items.slice(0, FIELD_LIMITS.maxItemsPerSale).map((it) => {
    const qty = clampQuantity(it.quantity);
    const unitPrice = clampNonNegativeAmount(it.unitPrice);
    const unitCost = clampUnitCost(it.unitCost);
    const factor =
      it.parentQtyFactor && Number.isFinite(it.parentQtyFactor) && it.parentQtyFactor > 0
        ? Math.min(Math.round(it.parentQtyFactor * 1000) / 1000, FIELD_LIMITS.maxQuantity)
        : 0;
    return {
      productId: clampSafeId(it.productId),
      variantId: clampSafeId(it.variantId),
      variantName: clampStr(it.variantName, FIELD_LIMITS.variantNameMax),
      parentQtyFactor: factor,
      name: clampStr(it.name, FIELD_LIMITS.productNameMax) || 'Article',
      unit: clampStr(it.unit, FIELD_LIMITS.unitMax) || 'pièce',
      quantity: qty,
      unitPrice,
      unitCost,
      lineTotal: Math.round(qty * unitPrice),
      lineCost: Math.round(qty * unitCost * 100) / 100,
    };
  });
}

function buildSanitizedTx(
  input: NewTransactionInput,
  ownerId: string
): Omit<TransactionRecord, 'id'> {
  const amount = clampAmount(input.amount);
  if (amount <= 0) {
    throw new Error('Le montant doit être supérieur à 0 FCFA.');
  }
  const isPurchase = input.type === 'purchase';
  const isTransfer = input.type === 'transfer';
  const isSale = input.type === 'sale';

  const quantity = isPurchase ? Math.max(0.01, clampQuantity(input.quantity || 1)) : 0;
  const unitPrice = isPurchase ? Math.max(0.0001, clampUnitCost(input.unitPrice || amount / quantity)) : 0;
  const productId = isPurchase ? clampSafeId(input.productId) : '';
  const productName = isPurchase
    ? clampStr(input.productName || 'Article', FIELD_LIMITS.productNameMax) || 'Article'
    : '';
  const variantId = isPurchase ? clampSafeId(input.variantId) : '';
  const variantName = isPurchase
    ? clampStr(input.variantName, FIELD_LIMITS.variantNameMax)
    : '';
  const transferDirection: TransferDirection = isTransfer
    ? input.transferDirection === 'cash_to_digital'
      ? 'cash_to_digital'
      : 'digital_to_cash'
    : 'none';

  const dateStr =
    input.dateStr && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(input.dateStr)
      ? input.dateStr
      : getTodayStr();

  const items = isSale ? sanitizeSaleItems(input.items) : [];
  const hasRealCost = isSale ? Boolean(input.hasRealCost || items.length > 0) : false;
  const computedCost =
    isSale && items.length > 0
      ? Math.round(items.reduce((acc, it) => acc + it.lineCost, 0))
      : clampNonNegativeAmount(input.costTotal || 0);
  const discount = isSale ? clampNonNegativeAmount(input.discount || 0) : 0;
  const subtotal = isSale
    ? clampNonNegativeAmount(input.subtotal ?? amount + discount)
    : 0;
  const status: TransactionStatus = input.status === 'cancelled' ? 'cancelled' : 'completed';

  return {
    ownerId,
    type: input.type,
    amount,
    paymentMethodId: clampSafeId(input.paymentMethodId) || 'cash',
    paymentMethodName:
      clampStr(input.paymentMethodName, FIELD_LIMITS.paymentMethodNameMax) || 'Espèces',
    paymentChannel: input.paymentChannel === 'digital' ? 'digital' : 'cash',
    transferDirection,
    description: clampStr(input.description, FIELD_LIMITS.descriptionMax),
    expression: clampStr(input.expression, FIELD_LIMITS.expressionMax),
    categoryId: clampSafeId(input.categoryId),
    categoryName: clampStr(input.categoryName, FIELD_LIMITS.categoryNameMax),
    productId,
    productName,
    variantId,
    variantName,
    quantity,
    unitPrice,
    supplier: isPurchase ? clampStr(input.supplier, FIELD_LIMITS.supplierMax) : '',
    subtotal,
    discount,
    costTotal: computedCost,
    hasRealCost,
    items,
    status,
    cancelReason: clampStr(input.cancelReason, FIELD_LIMITS.cancelReasonMax),
    cancelledAt: Math.max(0, Math.round(input.cancelledAt || 0)),
    dateStr,
    occurredAt: input.occurredAt && input.occurredAt > 0 ? input.occurredAt : Date.now(),
  };
}

function parseFirestoreSaleItems(raw: unknown): SaleLineItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((it): it is Record<string, unknown> => typeof it === 'object' && it !== null)
    .map((it) => {
      const qty = Number(it.quantity || 0);
      const unitPrice = Number(it.unitPrice || 0);
      const unitCost = Number(it.unitCost || 0);
      return {
        productId: String(it.productId || ''),
        variantId: String(it.variantId || ''),
        variantName: String(it.variantName || ''),
        parentQtyFactor: Number(it.parentQtyFactor ?? 0),
        name: String(it.name || 'Article'),
        unit: String(it.unit || 'pièce'),
        quantity: qty,
        unitPrice,
        unitCost,
        lineTotal: Number(it.lineTotal ?? Math.round(qty * unitPrice)),
        lineCost: Number(it.lineCost ?? Math.round(qty * unitCost)),
      };
    });
}

export function PosProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [storageMode, setStorageMode] = useState<'unselected' | 'cloud' | 'local'>(() => {
    const saved = localStorage.getItem(MODE_KEY);
    return saved === 'local' ? 'local' : 'unselected';
  });

  const [localStore, setLocalStore] = useState<LocalStorePayload>(() => loadLocalStore());
  const [cloudSettings, setCloudSettings] = useState<ShopSettings | null>(null);
  const [cloudTransactions, setCloudTransactions] = useState<TransactionRecord[]>([]);
  const [cloudProducts, setCloudProducts] = useState<ProductItem[]>([]);
  const [cloudCategories, setCloudCategories] = useState<CategoryItem[]>([]);
  const [cloudPaymentMethods, setCloudPaymentMethods] = useState<PaymentMethodItem[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [hasPendingSync, setHasPendingSync] = useState(false);

  const [hideBalances, setHideBalances] = useState<boolean>(() => {
    return localStorage.getItem(HIDE_BALANCES_KEY) === 'true';
  });

  // PIN lock state: locks automatically once when a PIN-protected shop opens
  const [isPinLocked, setIsPinLocked] = useState(false);
  const pinCheckedRef = useRef(false);

  const toggleHideBalances = useCallback(() => {
    setHideBalances((prev) => {
      const next = !prev;
      localStorage.setItem(HIDE_BALANCES_KEY, String(next));
      return next;
    });
  }, []);

  const persistLocalStore = useCallback(
    (updater: (prev: LocalStorePayload) => LocalStorePayload) => {
      setLocalStore((prev) => {
        const next = updater(prev);
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
        return next;
      });
    },
    []
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        setStorageMode('cloud');
        localStorage.setItem(MODE_KEY, 'cloud');
      } else {
        setCloudSettings(null);
        setCloudTransactions([]);
        setCloudProducts([]);
        setCloudCategories([]);
        setCloudPaymentMethods([]);
        setStorageMode((prev) => (prev === 'local' ? 'local' : 'unselected'));
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Bootstrap and subscribe to Firestore when authenticated
  useEffect(() => {
    if (!authReady || !user || storageMode !== 'cloud') return;
    const uid = user.uid;
    let active = true;
    setIsLoadingData(true);

    const shopRef = doc(db, 'shops', uid);
    const unsubs: Array<() => void> = [];

    async function initCloudSync() {
      try {
        const snap = await getDoc(shopRef);
        if (!snap.exists() && active) {
          const batch = writeBatch(db);
          batch.set(shopRef, {
            ownerId: uid,
            shopName: 'Dramex Mercerie',
            currency: 'FCFA',
            estimatedMarginPercent: 30,
            openingCashBalance: 0,
            openingDigitalBalance: 0,
            openingWaveBalance: 0,
            openingOrangeBalance: 0,
            pinHash: '',
            pinEnabled: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          for (const cat of DEFAULT_CATEGORIES) {
            const catRef = doc(db, 'shops', uid, 'categories', cat.id);
            batch.set(catRef, {
              ownerId: uid,
              name: cat.name,
              kind: cat.kind,
              isDefault: cat.isDefault,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          for (const pm of DEFAULT_PAYMENT_METHODS) {
            const pmRef = doc(db, 'shops', uid, 'paymentMethods', pm.id);
            batch.set(pmRef, {
              ownerId: uid,
              name: pm.name,
              channel: pm.channel,
              isBuiltIn: pm.isBuiltIn,
              active: pm.active,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          await batch.commit();
        }
      } catch (err) {
        if (active) {
          handleFirestoreError(err, OperationType.WRITE, `shops/${uid}`);
        }
        return;
      }

      if (!active) return;

      unsubs.push(
        onSnapshot(
          shopRef,
          { includeMetadataChanges: true },
          (snap) => {
            if (snap.exists()) {
              const data = snap.data();
              setCloudSettings({
                ownerId: String(data.ownerId || uid),
                shopName: String(data.shopName || 'Dramex Mercerie'),
                currency: String(data.currency || 'FCFA'),
                estimatedMarginPercent: Number(data.estimatedMarginPercent ?? 30),
                openingCashBalance: Number(data.openingCashBalance ?? 0),
                openingDigitalBalance: Number(data.openingDigitalBalance ?? 0),
                openingWaveBalance: Number(data.openingWaveBalance ?? 0),
                openingOrangeBalance: Number(data.openingOrangeBalance ?? 0),
                pinHash: String(data.pinHash || ''),
                pinEnabled: Boolean(data.pinEnabled),
              });
            }
            setIsLoadingData(false);
          },
          (error) => handleFirestoreError(error, OperationType.GET, `shops/${uid}`)
        )
      );

      const prodPath = `shops/${uid}/products`;
      const prodQuery = query(
        collection(db, prodPath),
        where('ownerId', '==', uid),
        limit(500)
      );
      unsubs.push(
        onSnapshot(
          prodQuery,
          (snap) => {
            const list: ProductItem[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                ownerId: String(data.ownerId || uid),
                name: String(data.name || ''),
                category: String(data.category || ''),
                photoDataUrl: String(data.photoDataUrl || ''),
                stockQuantity: Number(data.stockQuantity ?? 0),
                unit: String(data.unit || 'pièce'),
                purchasePrice: Number(data.purchasePrice ?? 0),
                salePrice: Number(data.salePrice ?? 0),
                lowStockThreshold: Number(data.lowStockThreshold ?? 5),
                active: data.active !== false,
                variants: parseFirestoreVariants(data.variants),
              };
            });
            list.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
            setCloudProducts(list);
          },
          (error) => handleFirestoreError(error, OperationType.LIST, prodPath)
        )
      );

      const txPath = `shops/${uid}/transactions`;
      const txQuery = query(
        collection(db, txPath),
        where('ownerId', '==', uid),
        limit(500)
      );
      unsubs.push(
        onSnapshot(
          txQuery,
          { includeMetadataChanges: true },
          (snap) => {
            setHasPendingSync(snap.metadata.hasPendingWrites);
            const list: TransactionRecord[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                ownerId: String(data.ownerId || uid),
                type: data.type as TransactionType,
                amount: Number(data.amount || 0),
                paymentMethodId: String(data.paymentMethodId || 'cash'),
                paymentMethodName: String(data.paymentMethodName || 'Espèces'),
                paymentChannel: (data.paymentChannel as PaymentChannel) || 'cash',
                transferDirection: (data.transferDirection as TransferDirection) || 'none',
                description: String(data.description || ''),
                expression: String(data.expression || ''),
                categoryId: String(data.categoryId || ''),
                categoryName: String(data.categoryName || ''),
                productId: String(data.productId || ''),
                productName: String(data.productName || ''),
                variantId: String(data.variantId || ''),
                variantName: String(data.variantName || ''),
                quantity: Number(data.quantity || 0),
                unitPrice: Number(data.unitPrice || 0),
                supplier: String(data.supplier || ''),
                subtotal: Number(data.subtotal ?? 0),
                discount: Number(data.discount ?? 0),
                costTotal: Number(data.costTotal ?? 0),
                hasRealCost: Boolean(data.hasRealCost),
                items: parseFirestoreSaleItems(data.items),
                status: data.status === 'cancelled' ? 'cancelled' : 'completed',
                cancelReason: String(data.cancelReason || ''),
                cancelledAt: Number(data.cancelledAt || 0),
                dateStr: String(data.dateStr || getTodayStr()),
                occurredAt: Number(data.occurredAt || Date.now()),
              };
            });
            list.sort((a, b) => b.occurredAt - a.occurredAt);
            setCloudTransactions(list);
          },
          (error) => handleFirestoreError(error, OperationType.LIST, txPath)
        )
      );

      const catPath = `shops/${uid}/categories`;
      const catQuery = query(
        collection(db, catPath),
        where('ownerId', '==', uid),
        limit(100)
      );
      unsubs.push(
        onSnapshot(
          catQuery,
          (snap) => {
            const list: CategoryItem[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                ownerId: String(data.ownerId || uid),
                name: String(data.name || ''),
                kind: (data.kind as CategoryKind) || 'expense',
                isDefault: Boolean(data.isDefault),
              };
            });
            setCloudCategories(list);
          },
          (error) => handleFirestoreError(error, OperationType.LIST, catPath)
        )
      );

      const pmPath = `shops/${uid}/paymentMethods`;
      const pmQuery = query(
        collection(db, pmPath),
        where('ownerId', '==', uid),
        limit(50)
      );
      unsubs.push(
        onSnapshot(
          pmQuery,
          (snap) => {
            const list: PaymentMethodItem[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                ownerId: String(data.ownerId || uid),
                name: String(data.name || ''),
                channel: (data.channel as PaymentChannel) || 'cash',
                isBuiltIn: Boolean(data.isBuiltIn),
                active: data.active !== false,
              };
            });
            setCloudPaymentMethods(list);
          },
          (error) => handleFirestoreError(error, OperationType.LIST, pmPath)
        )
      );
    }

    void initCloudSync();

    return () => {
      active = false;
      for (const unsub of unsubs) {
        unsub();
      }
    };
  }, [authReady, user, storageMode]);

  const settings = useMemo<ShopSettings>(() => {
    if (storageMode === 'cloud' && cloudSettings) return cloudSettings;
    return localStore.settings;
  }, [storageMode, cloudSettings, localStore.settings]);

  // Trigger PIN lock once when settings are loaded with PIN enabled
  useEffect(() => {
    if (pinCheckedRef.current) return;
    if (storageMode === 'local') {
      pinCheckedRef.current = true;
      if (localStore.settings.pinEnabled && localStore.settings.pinHash) {
        setIsPinLocked(true);
      }
    } else if (storageMode === 'cloud' && cloudSettings) {
      pinCheckedRef.current = true;
      if (cloudSettings.pinEnabled && cloudSettings.pinHash) {
        setIsPinLocked(true);
      }
    }
  }, [storageMode, cloudSettings, localStore.settings.pinEnabled, localStore.settings.pinHash]);

  const transactions = useMemo<TransactionRecord[]>(() => {
    if (storageMode === 'cloud') return cloudTransactions;
    return [...localStore.transactions].sort((a, b) => b.occurredAt - a.occurredAt);
  }, [storageMode, cloudTransactions, localStore.transactions]);

  const products = useMemo<ProductItem[]>(() => {
    if (storageMode === 'cloud') return cloudProducts;
    return [...localStore.products].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  }, [storageMode, cloudProducts, localStore.products]);

  const categories = useMemo<CategoryItem[]>(() => {
    if (storageMode === 'cloud') {
      return cloudCategories.length > 0
        ? cloudCategories
        : DEFAULT_CATEGORIES.map((c) => ({ ...c, ownerId: user?.uid || '' }));
    }
    return localStore.categories;
  }, [storageMode, cloudCategories, localStore.categories, user]);

  const paymentMethods = useMemo<PaymentMethodItem[]>(() => {
    if (storageMode === 'cloud') {
      return cloudPaymentMethods.length > 0
        ? cloudPaymentMethods
        : DEFAULT_PAYMENT_METHODS.map((m) => ({ ...m, ownerId: user?.uid || '' }));
    }
    return localStore.paymentMethods;
  }, [storageMode, cloudPaymentMethods, localStore.paymentMethods, user]);

  const balances = useMemo(
    () => computeBalances(transactions, settings),
    [transactions, settings]
  );

  const chooseLocalMode = useCallback(() => {
    setStorageMode('local');
    localStorage.setItem(MODE_KEY, 'local');
  }, []);

  const loginWithGoogle = useCallback(async () => {
    await signInWithGoogle();
  }, []);

  const logout = useCallback(async () => {
    pinCheckedRef.current = false;
    setIsPinLocked(false);
    await signOutUser();
    setStorageMode('unselected');
    localStorage.removeItem(MODE_KEY);
  }, []);

  const updateShopSettings = useCallback(
    async (patch: Partial<Omit<ShopSettings, 'ownerId'>>) => {
      const nextShopName =
        clampStr(patch.shopName ?? settings.shopName, FIELD_LIMITS.shopNameMax) ||
        'Dramex Mercerie';
      const nextCurrency =
        clampStr(patch.currency ?? settings.currency, FIELD_LIMITS.currencyMax) || 'FCFA';
      const nextMargin = Math.max(
        0,
        Math.min(95, Number(patch.estimatedMarginPercent ?? settings.estimatedMarginPercent))
      );
      const nextOpenCash = Math.max(
        0,
        Math.min(
          FIELD_LIMITS.maxAmount,
          Math.round(Number(patch.openingCashBalance ?? settings.openingCashBalance))
        )
      );
      const nextOpenDigital = Math.max(
        0,
        Math.min(
          FIELD_LIMITS.maxAmount,
          Math.round(Number(patch.openingDigitalBalance ?? settings.openingDigitalBalance))
        )
      );
      const nextOpenWave = Math.max(
        0,
        Math.min(
          FIELD_LIMITS.maxAmount,
          Math.round(Number(patch.openingWaveBalance ?? settings.openingWaveBalance ?? 0))
        )
      );
      const nextOpenOrange = Math.max(
        0,
        Math.min(
          FIELD_LIMITS.maxAmount,
          Math.round(Number(patch.openingOrangeBalance ?? settings.openingOrangeBalance ?? 0))
        )
      );
      const nextPinHash = clampStr(patch.pinHash ?? settings.pinHash ?? '', 128);
      const nextPinEnabled = Boolean(patch.pinEnabled ?? settings.pinEnabled ?? false);

      if (storageMode === 'cloud' && user) {
        const path = `shops/${user.uid}`;
        try {
          await updateDoc(doc(db, 'shops', user.uid), {
            shopName: nextShopName,
            currency: nextCurrency,
            estimatedMarginPercent: nextMargin,
            openingCashBalance: nextOpenCash,
            openingDigitalBalance: nextOpenDigital,
            openingWaveBalance: nextOpenWave,
            openingOrangeBalance: nextOpenOrange,
            pinHash: nextPinHash,
            pinEnabled: nextPinEnabled,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      } else {
        persistLocalStore((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            shopName: nextShopName,
            currency: nextCurrency,
            estimatedMarginPercent: nextMargin,
            openingCashBalance: nextOpenCash,
            openingDigitalBalance: nextOpenDigital,
            openingWaveBalance: nextOpenWave,
            openingOrangeBalance: nextOpenOrange,
            pinHash: nextPinHash,
            pinEnabled: nextPinEnabled,
          },
        }));
      }
    },
    [storageMode, user, settings, persistLocalStore]
  );

  const unlockWithPin = useCallback(
    async (pin: string) => {
      if (!settings.pinHash) {
        setIsPinLocked(false);
        return true;
      }
      const hashed = await hashPin(pin);
      if (hashed === settings.pinHash) {
        setIsPinLocked(false);
        return true;
      }
      return false;
    },
    [settings.pinHash]
  );

  const setPin = useCallback(
    async (pin: string) => {
      const hashed = await hashPin(pin);
      await updateShopSettings({ pinHash: hashed, pinEnabled: true });
      setIsPinLocked(false);
    },
    [updateShopSettings]
  );

  const disablePin = useCallback(async () => {
    await updateShopSettings({ pinHash: '', pinEnabled: false });
    setIsPinLocked(false);
  }, [updateShopSettings]);

  const lockApp = useCallback(() => {
    if (settings.pinEnabled && settings.pinHash) {
      setIsPinLocked(true);
    }
  }, [settings.pinEnabled, settings.pinHash]);

  const addProduct = useCallback(
    async (input: NewProductInput): Promise<ProductItem> => {
      const id = makeSafeId('prod');
      const ownerId = storageMode === 'cloud' && user ? user.uid : 'local';
      const photo = (input.photoDataUrl || '').slice(0, FIELD_LIMITS.photoDataUrlMax);
      const item: ProductItem = {
        id,
        ownerId,
        name: clampStr(input.name, FIELD_LIMITS.productNameMax) || 'Produit',
        category: clampStr(input.category, FIELD_LIMITS.categoryNameMax),
        photoDataUrl: photo,
        stockQuantity: Math.max(0, clampQuantity(input.stockQuantity)),
        unit: clampStr(input.unit, FIELD_LIMITS.unitMax) || 'pièce',
        purchasePrice: clampUnitCost(input.purchasePrice),
        salePrice: clampNonNegativeAmount(input.salePrice),
        lowStockThreshold: Math.max(0, clampQuantity(input.lowStockThreshold)),
        active: input.active !== false,
        variants: sanitizeProductVariants(input.variants),
      };

      if (storageMode === 'cloud' && user) {
        const path = `shops/${user.uid}/products/${id}`;
        try {
          await setDoc(doc(db, 'shops', user.uid, 'products', id), {
            ownerId: item.ownerId,
            name: item.name,
            category: item.category,
            photoDataUrl: item.photoDataUrl,
            stockQuantity: item.stockQuantity,
            unit: item.unit,
            purchasePrice: item.purchasePrice,
            salePrice: item.salePrice,
            lowStockThreshold: item.lowStockThreshold,
            active: item.active,
            variants: item.variants,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      } else {
        persistLocalStore((prev) => ({
          ...prev,
          products: [...prev.products, item],
        }));
      }
      return item;
    },
    [storageMode, user, persistLocalStore]
  );

  const updateProduct = useCallback(
    async (id: string, input: Partial<NewProductInput>) => {
      const existing = products.find((p) => p.id === id);
      if (!existing) return;
      const patch = {
        name: clampStr(input.name ?? existing.name, FIELD_LIMITS.productNameMax) || existing.name,
        category: clampStr(input.category ?? existing.category, FIELD_LIMITS.categoryNameMax),
        photoDataUrl: (input.photoDataUrl ?? existing.photoDataUrl).slice(
          0,
          FIELD_LIMITS.photoDataUrlMax
        ),
        stockQuantity: Math.max(0, clampQuantity(input.stockQuantity ?? existing.stockQuantity)),
        unit: clampStr(input.unit ?? existing.unit, FIELD_LIMITS.unitMax) || 'pièce',
        purchasePrice: clampUnitCost(input.purchasePrice ?? existing.purchasePrice),
        salePrice: clampNonNegativeAmount(input.salePrice ?? existing.salePrice),
        lowStockThreshold: Math.max(
          0,
          clampQuantity(input.lowStockThreshold ?? existing.lowStockThreshold)
        ),
        active: input.active ?? existing.active,
        variants: sanitizeProductVariants(input.variants ?? existing.variants),
      };

      if (storageMode === 'cloud' && user) {
        const path = `shops/${user.uid}/products/${id}`;
        try {
          await updateDoc(doc(db, 'shops', user.uid, 'products', id), {
            ...patch,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      } else {
        persistLocalStore((prev) => ({
          ...prev,
          products: prev.products.map((p) => (p.id === id ? { ...p, ...patch } : p)),
        }));
      }
    },
    [storageMode, user, products, persistLocalStore]
  );

  const deleteProduct = useCallback(
    async (id: string) => {
      if (storageMode === 'cloud' && user) {
        const path = `shops/${user.uid}/products/${id}`;
        try {
          await deleteDoc(doc(db, 'shops', user.uid, 'products', id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
      } else {
        persistLocalStore((prev) => ({
          ...prev,
          products: prev.products.filter((p) => p.id !== id),
        }));
      }
    },
    [storageMode, user, persistLocalStore]
  );

  const addTransaction = useCallback(
    async (input: NewTransactionInput) => {
      const id = makeSafeId('tx');
      const ownerId = storageMode === 'cloud' && user ? user.uid : 'local';
      const payload = buildSanitizedTx(input, ownerId);

      // Compute atomic stock deltas for sales (base + variants) & linked purchases
      const stockMap = new Map<string, StockChangePlan>();
      if (payload.type === 'sale' && payload.status !== 'cancelled' && payload.items) {
        for (const it of payload.items) {
          addSaleItemToStockMap(stockMap, it, -1);
        }
      } else if (payload.type === 'purchase' && payload.productId) {
        const plan = getOrCreateStockPlan(stockMap, payload.productId);
        if (payload.variantId) {
          const prev = plan.variantChanges.get(payload.variantId)?.qtyDelta || 0;
          plan.variantChanges.set(payload.variantId, {
            qtyDelta: prev + payload.quantity,
            newPurchasePrice: payload.unitPrice > 0 ? payload.unitPrice : undefined,
          });
        } else {
          plan.parentQtyDelta += payload.quantity;
          if (payload.unitPrice > 0) plan.newParentPurchasePrice = payload.unitPrice;
        }
      }

      if (storageMode === 'cloud' && user) {
        const path = `shops/${user.uid}/transactions/${id}`;
        try {
          const batch = writeBatch(db);
          batch.set(doc(db, 'shops', user.uid, 'transactions', id), {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          for (const [prodId, plan] of stockMap.entries()) {
            const existingProd = products.find((p) => p.id === prodId);
            if (!existingProd) continue;
            const applied = applyStockPlanToProduct(existingProd, plan);
            batch.update(doc(db, 'shops', user.uid, 'products', prodId), {
              stockQuantity: applied.stockQuantity,
              purchasePrice: applied.purchasePrice,
              variants: applied.variants,
              updatedAt: serverTimestamp(),
            });
          }

          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      } else {
        persistLocalStore((prev) => ({
          ...prev,
          transactions: [{ id, ...payload }, ...prev.transactions],
          products: prev.products.map((p) => {
            const plan = stockMap.get(p.id);
            if (!plan) return p;
            const applied = applyStockPlanToProduct(p, plan);
            return { ...p, ...applied };
          }),
        }));
      }
    },
    [storageMode, user, products, persistLocalStore]
  );

  const updateTransaction = useCallback(
    async (id: string, input: NewTransactionInput) => {
      const existingTx = transactions.find((t) => t.id === id);
      const ownerId = storageMode === 'cloud' && user ? user.uid : 'local';
      const payload = buildSanitizedTx(
        {
          ...input,
          productId: input.productId ?? existingTx?.productId,
          variantId: input.variantId ?? existingTx?.variantId,
          variantName: input.variantName ?? existingTx?.variantName,
          subtotal: input.subtotal ?? existingTx?.subtotal,
          discount: input.discount ?? existingTx?.discount,
          costTotal: input.costTotal ?? existingTx?.costTotal,
          hasRealCost: input.hasRealCost ?? existingTx?.hasRealCost,
          items: input.items ?? existingTx?.items,
          status: input.status ?? existingTx?.status,
          cancelReason: input.cancelReason ?? existingTx?.cancelReason,
          cancelledAt: input.cancelledAt ?? existingTx?.cancelledAt,
        },
        ownerId
      );

      // Adjust stock if a linked purchase quantity/price was edited
      const stockMap = new Map<string, StockChangePlan>();
      if (existingTx && existingTx.type === 'purchase' && payload.type === 'purchase') {
        const sameTarget =
          existingTx.productId === payload.productId &&
          (existingTx.variantId || '') === (payload.variantId || '');
        if (sameTarget && payload.productId) {
          const delta = payload.quantity - existingTx.quantity;
          if (delta !== 0 || payload.unitPrice !== existingTx.unitPrice) {
            const plan = getOrCreateStockPlan(stockMap, payload.productId);
            if (payload.variantId) {
              plan.variantChanges.set(payload.variantId, {
                qtyDelta: delta,
                newPurchasePrice: payload.unitPrice > 0 ? payload.unitPrice : undefined,
              });
            } else {
              plan.parentQtyDelta += delta;
              if (payload.unitPrice > 0) plan.newParentPurchasePrice = payload.unitPrice;
            }
          }
        } else {
          if (existingTx.productId) {
            const oldPlan = getOrCreateStockPlan(stockMap, existingTx.productId);
            if (existingTx.variantId) {
              const prev = oldPlan.variantChanges.get(existingTx.variantId)?.qtyDelta || 0;
              oldPlan.variantChanges.set(existingTx.variantId, {
                qtyDelta: prev - existingTx.quantity,
              });
            } else {
              oldPlan.parentQtyDelta -= existingTx.quantity;
            }
          }
          if (payload.productId) {
            const newPlan = getOrCreateStockPlan(stockMap, payload.productId);
            if (payload.variantId) {
              const prev = newPlan.variantChanges.get(payload.variantId)?.qtyDelta || 0;
              newPlan.variantChanges.set(payload.variantId, {
                qtyDelta: prev + payload.quantity,
                newPurchasePrice: payload.unitPrice > 0 ? payload.unitPrice : undefined,
              });
            } else {
              newPlan.parentQtyDelta += payload.quantity;
              if (payload.unitPrice > 0) newPlan.newParentPurchasePrice = payload.unitPrice;
            }
          }
        }
      }

      if (storageMode === 'cloud' && user) {
        const path = `shops/${user.uid}/transactions/${id}`;
        try {
          const batch = writeBatch(db);
          batch.update(doc(db, 'shops', user.uid, 'transactions', id), {
            type: payload.type,
            amount: payload.amount,
            paymentMethodId: payload.paymentMethodId,
            paymentMethodName: payload.paymentMethodName,
            paymentChannel: payload.paymentChannel,
            transferDirection: payload.transferDirection,
            description: payload.description,
            expression: payload.expression,
            categoryId: payload.categoryId,
            categoryName: payload.categoryName,
            productId: payload.productId,
            productName: payload.productName,
            variantId: payload.variantId,
            variantName: payload.variantName,
            quantity: payload.quantity,
            unitPrice: payload.unitPrice,
            supplier: payload.supplier,
            subtotal: payload.subtotal,
            discount: payload.discount,
            costTotal: payload.costTotal,
            hasRealCost: payload.hasRealCost,
            items: payload.items,
            status: payload.status,
            cancelReason: payload.cancelReason,
            cancelledAt: payload.cancelledAt,
            dateStr: payload.dateStr,
            occurredAt: payload.occurredAt,
            updatedAt: serverTimestamp(),
          });

          for (const [prodId, plan] of stockMap.entries()) {
            const existingProd = products.find((p) => p.id === prodId);
            if (!existingProd) continue;
            const applied = applyStockPlanToProduct(existingProd, plan);
            batch.update(doc(db, 'shops', user.uid, 'products', prodId), {
              stockQuantity: applied.stockQuantity,
              purchasePrice: applied.purchasePrice,
              variants: applied.variants,
              updatedAt: serverTimestamp(),
            });
          }

          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      } else {
        persistLocalStore((prev) => ({
          ...prev,
          transactions: prev.transactions.map((t) => (t.id === id ? { id, ...payload } : t)),
          products: prev.products.map((p) => {
            const plan = stockMap.get(p.id);
            if (!plan) return p;
            const applied = applyStockPlanToProduct(p, plan);
            return { ...p, ...applied };
          }),
        }));
      }
    },
    [storageMode, user, transactions, products, persistLocalStore]
  );

  const cancelTransaction = useCallback(
    async (id: string, reason: string) => {
      const existingTx = transactions.find((t) => t.id === id);
      if (!existingTx || existingTx.status === 'cancelled') return;

      const cleanReason = clampStr(reason || 'Vente annulée', FIELD_LIMITS.cancelReasonMax);
      const cancelledAt = Date.now();

      // Restore stock atomically for cancelled product/variant sales
      const stockMap = new Map<string, StockChangePlan>();
      if (existingTx.type === 'sale' && Array.isArray(existingTx.items)) {
        for (const it of existingTx.items) {
          addSaleItemToStockMap(stockMap, it, 1);
        }
      }

      if (storageMode === 'cloud' && user) {
        const path = `shops/${user.uid}/transactions/${id}`;
        try {
          const batch = writeBatch(db);
          batch.update(doc(db, 'shops', user.uid, 'transactions', id), {
            status: 'cancelled',
            cancelReason: cleanReason,
            cancelledAt,
            updatedAt: serverTimestamp(),
          });

          for (const [prodId, plan] of stockMap.entries()) {
            const existingProd = products.find((p) => p.id === prodId);
            if (!existingProd) continue;
            const applied = applyStockPlanToProduct(existingProd, plan);
            batch.update(doc(db, 'shops', user.uid, 'products', prodId), {
              stockQuantity: applied.stockQuantity,
              variants: applied.variants,
              updatedAt: serverTimestamp(),
            });
          }

          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      } else {
        persistLocalStore((prev) => ({
          ...prev,
          transactions: prev.transactions.map((t) =>
            t.id === id
              ? { ...t, status: 'cancelled', cancelReason: cleanReason, cancelledAt }
              : t
          ),
          products: prev.products.map((p) => {
            const plan = stockMap.get(p.id);
            if (!plan) return p;
            const applied = applyStockPlanToProduct(p, plan);
            return { ...p, ...applied };
          }),
        }));
      }
    },
    [storageMode, user, transactions, products, persistLocalStore]
  );

  const deleteTransaction = useCallback(
    async (id: string) => {
      const existingTx = transactions.find((t) => t.id === id);
      const stockMap = new Map<string, StockChangePlan>();

      if (existingTx && existingTx.status !== 'cancelled') {
        if (existingTx.type === 'sale' && Array.isArray(existingTx.items)) {
          for (const it of existingTx.items) {
            addSaleItemToStockMap(stockMap, it, 1);
          }
        } else if (existingTx.type === 'purchase' && existingTx.productId) {
          const plan = getOrCreateStockPlan(stockMap, existingTx.productId);
          if (existingTx.variantId) {
            plan.variantChanges.set(existingTx.variantId, { qtyDelta: -existingTx.quantity });
          } else {
            plan.parentQtyDelta -= existingTx.quantity;
          }
        }
      }

      if (storageMode === 'cloud' && user) {
        const path = `shops/${user.uid}/transactions/${id}`;
        try {
          const batch = writeBatch(db);
          batch.delete(doc(db, 'shops', user.uid, 'transactions', id));
          for (const [prodId, plan] of stockMap.entries()) {
            const existingProd = products.find((p) => p.id === prodId);
            if (!existingProd) continue;
            const applied = applyStockPlanToProduct(existingProd, plan);
            batch.update(doc(db, 'shops', user.uid, 'products', prodId), {
              stockQuantity: applied.stockQuantity,
              variants: applied.variants,
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
      } else {
        persistLocalStore((prev) => ({
          ...prev,
          transactions: prev.transactions.filter((t) => t.id !== id),
          products: prev.products.map((p) => {
            const plan = stockMap.get(p.id);
            if (!plan) return p;
            const applied = applyStockPlanToProduct(p, plan);
            return { ...p, ...applied };
          }),
        }));
      }
    },
    [storageMode, user, transactions, products, persistLocalStore]
  );

  const addCategory = useCallback(
    async (name: string, kind: CategoryKind) => {
      const cleanName = clampStr(name, FIELD_LIMITS.categoryNameMax);
      if (!cleanName) return;
      const id = makeSafeId('cat');
      if (storageMode === 'cloud' && user) {
        const path = `shops/${user.uid}/categories/${id}`;
        try {
          await setDoc(doc(db, 'shops', user.uid, 'categories', id), {
            ownerId: user.uid,
            name: cleanName,
            kind,
            isDefault: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      } else {
        persistLocalStore((prev) => ({
          ...prev,
          categories: [
            ...prev.categories,
            { id, ownerId: 'local', name: cleanName, kind, isDefault: false },
          ],
        }));
      }
    },
    [storageMode, user, persistLocalStore]
  );

  const updateCategory = useCallback(
    async (id: string, name: string) => {
      const cleanName = clampStr(name, FIELD_LIMITS.categoryNameMax);
      if (!cleanName) return;
      if (storageMode === 'cloud' && user) {
        const path = `shops/${user.uid}/categories/${id}`;
        try {
          await updateDoc(doc(db, 'shops', user.uid, 'categories', id), {
            name: cleanName,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      } else {
        persistLocalStore((prev) => ({
          ...prev,
          categories: prev.categories.map((c) => (c.id === id ? { ...c, name: cleanName } : c)),
        }));
      }
    },
    [storageMode, user, persistLocalStore]
  );

  const deleteCategory = useCallback(
    async (id: string) => {
      if (storageMode === 'cloud' && user) {
        const path = `shops/${user.uid}/categories/${id}`;
        try {
          await deleteDoc(doc(db, 'shops', user.uid, 'categories', id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
      } else {
        persistLocalStore((prev) => ({
          ...prev,
          categories: prev.categories.filter((c) => c.id !== id),
        }));
      }
    },
    [storageMode, user, persistLocalStore]
  );

  const addPaymentMethod = useCallback(
    async (name: string, channel: PaymentChannel) => {
      const cleanName = clampStr(name, FIELD_LIMITS.paymentMethodNameMax);
      if (!cleanName) return;
      const id = makeSafeId('pm');
      if (storageMode === 'cloud' && user) {
        const path = `shops/${user.uid}/paymentMethods/${id}`;
        try {
          await setDoc(doc(db, 'shops', user.uid, 'paymentMethods', id), {
            ownerId: user.uid,
            name: cleanName,
            channel,
            isBuiltIn: false,
            active: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      } else {
        persistLocalStore((prev) => ({
          ...prev,
          paymentMethods: [
            ...prev.paymentMethods,
            { id, ownerId: 'local', name: cleanName, channel, isBuiltIn: false, active: true },
          ],
        }));
      }
    },
    [storageMode, user, persistLocalStore]
  );

  const togglePaymentMethod = useCallback(
    async (id: string, active: boolean) => {
      if (storageMode === 'cloud' && user) {
        const path = `shops/${user.uid}/paymentMethods/${id}`;
        try {
          await updateDoc(doc(db, 'shops', user.uid, 'paymentMethods', id), {
            active,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      } else {
        persistLocalStore((prev) => ({
          ...prev,
          paymentMethods: prev.paymentMethods.map((m) => (m.id === id ? { ...m, active } : m)),
        }));
      }
    },
    [storageMode, user, persistLocalStore]
  );

  const deletePaymentMethod = useCallback(
    async (id: string) => {
      if (storageMode === 'cloud' && user) {
        const path = `shops/${user.uid}/paymentMethods/${id}`;
        try {
          await deleteDoc(doc(db, 'shops', user.uid, 'paymentMethods', id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
      } else {
        persistLocalStore((prev) => ({
          ...prev,
          paymentMethods: prev.paymentMethods.filter((m) => m.id !== id),
        }));
      }
    },
    [storageMode, user, persistLocalStore]
  );

  const syncLocalToCloud = useCallback(async () => {
    if (!user) return 0;
    const localTxs = localStore.transactions;
    const localProds = localStore.products;
    if (localTxs.length === 0 && localProds.length === 0) return 0;
    let count = 0;
    try {
      if (localProds.length > 0) {
        const prodBatch = writeBatch(db);
        for (const p of localProds.slice(0, 400)) {
          const safeId = clampSafeId(p.id) || makeSafeId('prod');
          prodBatch.set(doc(db, 'shops', user.uid, 'products', safeId), {
            ownerId: user.uid,
            name: clampStr(p.name, FIELD_LIMITS.productNameMax) || 'Produit',
            category: clampStr(p.category, FIELD_LIMITS.categoryNameMax),
            photoDataUrl: (p.photoDataUrl || '').slice(0, FIELD_LIMITS.photoDataUrlMax),
            stockQuantity: Math.max(0, clampQuantity(p.stockQuantity)),
            unit: clampStr(p.unit, FIELD_LIMITS.unitMax) || 'pièce',
            purchasePrice: clampUnitCost(p.purchasePrice),
            salePrice: clampNonNegativeAmount(p.salePrice),
            lowStockThreshold: Math.max(0, clampQuantity(p.lowStockThreshold)),
            active: p.active !== false,
            variants: sanitizeProductVariants(p.variants),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          count += 1;
        }
        await prodBatch.commit();
      }

      const chunkSize = 400;
      for (let i = 0; i < localTxs.length; i += chunkSize) {
        const batch = writeBatch(db);
        const slice = localTxs.slice(i, i + chunkSize);
        for (const tx of slice) {
          const safeId = clampSafeId(tx.id) || makeSafeId('tx');
          const sanitized = buildSanitizedTx(tx, user.uid);
          batch.set(doc(db, 'shops', user.uid, 'transactions', safeId), {
            ...sanitized,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          count += 1;
        }
        await batch.commit();
      }
      persistLocalStore((prev) => ({ ...prev, transactions: [], products: [] }));
      return count;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `shops/${user.uid}/transactions`);
      return count;
    }
  }, [user, localStore.transactions, localStore.products, persistLocalStore]);

  const exportBackupJson = useCallback(() => {
    return JSON.stringify(
      {
        version: 2,
        exportedAt: new Date().toISOString(),
        settings,
        products,
        transactions,
        categories,
        paymentMethods,
      },
      null,
      2
    );
  }, [settings, products, transactions, categories, paymentMethods]);

  const importBackupJson = useCallback(
    async (jsonText: string) => {
      const parsed = JSON.parse(jsonText) as Partial<LocalStorePayload>;
      const txs = Array.isArray(parsed.transactions) ? parsed.transactions : [];
      const prods = Array.isArray(parsed.products) ? parsed.products : [];
      if (storageMode === 'cloud' && user) {
        let imported = 0;
        if (prods.length > 0) {
          const pBatch = writeBatch(db);
          for (const p of prods.slice(0, 400)) {
            const safeId = makeSafeId('imp_p');
            pBatch.set(doc(db, 'shops', user.uid, 'products', safeId), {
              ownerId: user.uid,
              name: clampStr(p.name, FIELD_LIMITS.productNameMax) || 'Produit',
              category: clampStr(p.category, FIELD_LIMITS.categoryNameMax),
              photoDataUrl: (p.photoDataUrl || '').slice(0, FIELD_LIMITS.photoDataUrlMax),
              stockQuantity: Math.max(0, clampQuantity(p.stockQuantity || 0)),
              unit: clampStr(p.unit, FIELD_LIMITS.unitMax) || 'pièce',
              purchasePrice: clampUnitCost(p.purchasePrice || 0),
              salePrice: clampNonNegativeAmount(p.salePrice || 0),
              lowStockThreshold: Math.max(0, clampQuantity(p.lowStockThreshold || 5)),
              active: p.active !== false,
              variants: sanitizeProductVariants(p.variants),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            imported += 1;
          }
          await pBatch.commit();
        }
        const batch = writeBatch(db);
        for (const tx of txs.slice(0, 400)) {
          const safeId = makeSafeId('imp');
          const sanitized = buildSanitizedTx(tx, user.uid);
          batch.set(doc(db, 'shops', user.uid, 'transactions', safeId), {
            ...sanitized,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          imported += 1;
        }
        await batch.commit();
        return imported;
      } else {
        persistLocalStore((prev) => ({
          ...prev,
          products: [
            ...prods.map((p) => ({
              ...p,
              id: makeSafeId('imp_p'),
              ownerId: 'local',
              name: clampStr(p.name, FIELD_LIMITS.productNameMax) || 'Produit',
              category: clampStr(p.category, FIELD_LIMITS.categoryNameMax),
              photoDataUrl: (p.photoDataUrl || '').slice(0, FIELD_LIMITS.photoDataUrlMax),
              stockQuantity: Math.max(0, clampQuantity(p.stockQuantity || 0)),
              unit: clampStr(p.unit, FIELD_LIMITS.unitMax) || 'pièce',
              purchasePrice: clampUnitCost(p.purchasePrice || 0),
              salePrice: clampNonNegativeAmount(p.salePrice || 0),
              lowStockThreshold: Math.max(0, clampQuantity(p.lowStockThreshold || 5)),
              active: p.active !== false,
              variants: sanitizeProductVariants(p.variants),
            })),
            ...prev.products,
          ],
          transactions: [
            ...txs.map((t) => ({ ...buildSanitizedTx(t, 'local'), id: makeSafeId('imp') })),
            ...prev.transactions,
          ],
        }));
        return txs.length + prods.length;
      }
    },
    [storageMode, user, persistLocalStore]
  );

  const value: PosContextValue = {
    authReady,
    user,
    storageMode,
    isLoadingData,
    hasPendingSync,
    settings,
    transactions,
    products,
    categories,
    paymentMethods,
    balances,
    hideBalances,
    localBackupCount: localStore.transactions.length + localStore.products.length,
    isPinLocked,
    unlockWithPin,
    setPin,
    disablePin,
    lockApp,
    toggleHideBalances,
    chooseLocalMode,
    loginWithGoogle,
    logout,
    syncLocalToCloud,
    addProduct,
    updateProduct,
    deleteProduct,
    addTransaction,
    updateTransaction,
    cancelTransaction,
    deleteTransaction,
    updateShopSettings,
    addCategory,
    updateCategory,
    deleteCategory,
    addPaymentMethod,
    togglePaymentMethod,
    deletePaymentMethod,
    exportBackupJson,
    importBackupJson,
  };

  return <PosContext.Provider value={value}>{children}</PosContext.Provider>;
}

export function usePos() {
  const ctx = useContext(PosContext);
  if (!ctx) throw new Error('usePos must be used inside PosProvider');
  return ctx;
}
