import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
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
  ShopSettings,
  TransactionRecord,
  TransactionType,
  TransferDirection,
} from '../types';
import { Balances, computeBalances, getTodayStr } from '../utils/finance';

const LOCAL_STORAGE_KEY = 'mercerie_pos_local_v1';
const HIDE_BALANCES_KEY = 'mercerie_pos_hide_balances';
const MODE_KEY = 'mercerie_pos_mode';

interface LocalStorePayload {
  settings: ShopSettings;
  transactions: TransactionRecord[];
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

function clampAmount(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.min(Math.round(value), FIELD_LIMITS.maxAmount);
}

function createDefaultLocalStore(): LocalStorePayload {
  return {
    settings: {
      ownerId: 'local',
      shopName: 'Ma Mercerie',
      currency: 'FCFA',
      estimatedMarginPercent: 30,
      openingCashBalance: 0,
      openingDigitalBalance: 0,
    },
    transactions: [],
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
  productName?: string;
  quantity?: number;
  unitPrice?: number;
  supplier?: string;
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
  categories: CategoryItem[];
  paymentMethods: PaymentMethodItem[];
  balances: Balances;
  hideBalances: boolean;
  localBackupCount: number;
  toggleHideBalances: () => void;
  chooseLocalMode: () => void;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  syncLocalToCloud: () => Promise<number>;
  addTransaction: (input: NewTransactionInput) => Promise<void>;
  updateTransaction: (id: string, input: NewTransactionInput) => Promise<void>;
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
  const [cloudCategories, setCloudCategories] = useState<CategoryItem[]>([]);
  const [cloudPaymentMethods, setCloudPaymentMethods] = useState<PaymentMethodItem[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [hasPendingSync, setHasPendingSync] = useState(false);

  const [hideBalances, setHideBalances] = useState<boolean>(() => {
    return localStorage.getItem(HIDE_BALANCES_KEY) === 'true';
  });

  const toggleHideBalances = useCallback(() => {
    setHideBalances((prev) => {
      const next = !prev;
      localStorage.setItem(HIDE_BALANCES_KEY, String(next));
      return next;
    });
  }, []);

  const persistLocalStore = useCallback((updater: (prev: LocalStorePayload) => LocalStorePayload) => {
    setLocalStore((prev) => {
      const next = updater(prev);
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        setStorageMode('cloud');
        localStorage.setItem(MODE_KEY, 'cloud');
      } else {
        setCloudSettings(null);
        setCloudTransactions([]);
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
            shopName: 'Ma Mercerie',
            currency: 'FCFA',
            estimatedMarginPercent: 30,
            openingCashBalance: 0,
            openingDigitalBalance: 0,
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
                shopName: String(data.shopName || 'Ma Mercerie'),
                currency: String(data.currency || 'FCFA'),
                estimatedMarginPercent: Number(data.estimatedMarginPercent ?? 30),
                openingCashBalance: Number(data.openingCashBalance ?? 0),
                openingDigitalBalance: Number(data.openingDigitalBalance ?? 0),
              });
            }
            setIsLoadingData(false);
          },
          (error) => handleFirestoreError(error, OperationType.GET, `shops/${uid}`)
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
                productName: String(data.productName || ''),
                quantity: Number(data.quantity || 0),
                unitPrice: Number(data.unitPrice || 0),
                supplier: String(data.supplier || ''),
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

  const transactions = useMemo<TransactionRecord[]>(() => {
    if (storageMode === 'cloud') return cloudTransactions;
    return [...localStore.transactions].sort((a, b) => b.occurredAt - a.occurredAt);
  }, [storageMode, cloudTransactions, localStore.transactions]);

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
    await signOutUser();
    setStorageMode('unselected');
    localStorage.removeItem(MODE_KEY);
  }, []);

  const buildSanitizedTx = (
    input: NewTransactionInput,
    ownerId: string
  ): Omit<TransactionRecord, 'id'> => {
    const amount = clampAmount(input.amount);
    if (amount <= 0) {
      throw new Error('Le montant doit être supérieur à 0 FCFA.');
    }
    const isPurchase = input.type === 'purchase';
    const isTransfer = input.type === 'transfer';
    const quantity = isPurchase ? Math.max(1, Math.min(1_000_000, Math.round(input.quantity || 1))) : 0;
    const unitPrice = isPurchase ? Math.max(1, clampAmount(input.unitPrice || amount)) : 0;
    const productName = isPurchase
      ? clampStr(input.productName || 'Article', FIELD_LIMITS.productNameMax) || 'Article'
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

    return {
      ownerId,
      type: input.type,
      amount,
      paymentMethodId: clampStr(input.paymentMethodId, 64).replace(/[^a-zA-Z0-9_-]/g, '_') || 'cash',
      paymentMethodName: clampStr(input.paymentMethodName, FIELD_LIMITS.paymentMethodNameMax) || 'Espèces',
      paymentChannel: input.paymentChannel === 'digital' ? 'digital' : 'cash',
      transferDirection,
      description: clampStr(input.description, FIELD_LIMITS.descriptionMax),
      expression: clampStr(input.expression, FIELD_LIMITS.expressionMax),
      categoryId: clampStr(input.categoryId, 64).replace(/[^a-zA-Z0-9_-]/g, '_'),
      categoryName: clampStr(input.categoryName, FIELD_LIMITS.categoryNameMax),
      productName,
      quantity,
      unitPrice,
      supplier: isPurchase ? clampStr(input.supplier, FIELD_LIMITS.supplierMax) : '',
      dateStr,
      occurredAt: input.occurredAt && input.occurredAt > 0 ? input.occurredAt : Date.now(),
    };
  };

  const addTransaction = useCallback(
    async (input: NewTransactionInput) => {
      const id = makeSafeId('tx');
      if (storageMode === 'cloud' && user) {
        const path = `shops/${user.uid}/transactions/${id}`;
        const payload = buildSanitizedTx(input, user.uid);
        try {
          await setDoc(doc(db, 'shops', user.uid, 'transactions', id), {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      } else {
        const payload = buildSanitizedTx(input, 'local');
        persistLocalStore((prev) => ({
          ...prev,
          transactions: [{ id, ...payload }, ...prev.transactions],
        }));
      }
    },
    [storageMode, user, persistLocalStore]
  );

  const updateTransaction = useCallback(
    async (id: string, input: NewTransactionInput) => {
      if (storageMode === 'cloud' && user) {
        const path = `shops/${user.uid}/transactions/${id}`;
        const payload = buildSanitizedTx(input, user.uid);
        try {
          await updateDoc(doc(db, 'shops', user.uid, 'transactions', id), {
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
            productName: payload.productName,
            quantity: payload.quantity,
            unitPrice: payload.unitPrice,
            supplier: payload.supplier,
            dateStr: payload.dateStr,
            occurredAt: payload.occurredAt,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      } else {
        const payload = buildSanitizedTx(input, 'local');
        persistLocalStore((prev) => ({
          ...prev,
          transactions: prev.transactions.map((t) => (t.id === id ? { id, ...payload } : t)),
        }));
      }
    },
    [storageMode, user, persistLocalStore]
  );

  const deleteTransaction = useCallback(
    async (id: string) => {
      if (storageMode === 'cloud' && user) {
        const path = `shops/${user.uid}/transactions/${id}`;
        try {
          await deleteDoc(doc(db, 'shops', user.uid, 'transactions', id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
      } else {
        persistLocalStore((prev) => ({
          ...prev,
          transactions: prev.transactions.filter((t) => t.id !== id),
        }));
      }
    },
    [storageMode, user, persistLocalStore]
  );

  const updateShopSettings = useCallback(
    async (patch: Partial<Omit<ShopSettings, 'ownerId'>>) => {
      const nextShopName = clampStr(patch.shopName ?? settings.shopName, FIELD_LIMITS.shopNameMax) || 'Ma Mercerie';
      const nextCurrency = clampStr(patch.currency ?? settings.currency, FIELD_LIMITS.currencyMax) || 'FCFA';
      const nextMargin = Math.max(0, Math.min(95, Number(patch.estimatedMarginPercent ?? settings.estimatedMarginPercent)));
      const nextOpenCash = Math.max(0, Math.min(FIELD_LIMITS.maxAmount, Math.round(Number(patch.openingCashBalance ?? settings.openingCashBalance))));
      const nextOpenDigital = Math.max(0, Math.min(FIELD_LIMITS.maxAmount, Math.round(Number(patch.openingDigitalBalance ?? settings.openingDigitalBalance))));

      if (storageMode === 'cloud' && user) {
        const path = `shops/${user.uid}`;
        try {
          await updateDoc(doc(db, 'shops', user.uid), {
            shopName: nextShopName,
            currency: nextCurrency,
            estimatedMarginPercent: nextMargin,
            openingCashBalance: nextOpenCash,
            openingDigitalBalance: nextOpenDigital,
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
          },
        }));
      }
    },
    [storageMode, user, settings, persistLocalStore]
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
    if (localTxs.length === 0) return 0;
    let count = 0;
    try {
      const chunkSize = 400;
      for (let i = 0; i < localTxs.length; i += chunkSize) {
        const batch = writeBatch(db);
        const slice = localTxs.slice(i, i + chunkSize);
        for (const tx of slice) {
          const safeId = tx.id.replace(/[^a-zA-Z0-9_-]/g, '_');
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
      persistLocalStore((prev) => ({ ...prev, transactions: [] }));
      return count;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `shops/${user.uid}/transactions`);
    }
  }, [user, localStore.transactions, persistLocalStore]);

  const exportBackupJson = useCallback(() => {
    return JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        settings,
        transactions,
        categories,
        paymentMethods,
      },
      null,
      2
    );
  }, [settings, transactions, categories, paymentMethods]);

  const importBackupJson = useCallback(
    async (jsonText: string) => {
      const parsed = JSON.parse(jsonText) as Partial<LocalStorePayload>;
      const txs = Array.isArray(parsed.transactions) ? parsed.transactions : [];
      if (storageMode === 'cloud' && user) {
        let imported = 0;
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
          transactions: [
            ...txs.map((t) => ({ ...buildSanitizedTx(t, 'local'), id: makeSafeId('imp') })),
            ...prev.transactions,
          ],
        }));
        return txs.length;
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
    categories,
    paymentMethods,
    balances,
    hideBalances,
    localBackupCount: localStore.transactions.length,
    toggleHideBalances,
    chooseLocalMode,
    loginWithGoogle,
    logout,
    syncLocalToCloud,
    addTransaction,
    updateTransaction,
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
