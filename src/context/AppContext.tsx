import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  GoogleAuthProvider,
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  clampNum,
  clampStr,
  createEntityId,
  generateOrderCode,
  roundBam,
  sanitizeId,
} from '../lib/validation';
import {
  DEMO_CATEGORIES,
  DEMO_COMPLAINTS,
  DEMO_INVENTORY,
  DEMO_INVENTORY_MOVEMENTS,
  DEMO_MENU_ITEMS,
  DEMO_NOTIFICATIONS,
  DEMO_ORDERS,
  DEMO_RESERVATIONS,
  DEMO_RESTAURANT,
  DEMO_REVIEWS,
  DEMO_TABLES,
  DEMO_TRANSACTIONS,
  DEMO_USERS,
} from '../data/demoData';
import {
  AppNotification,
  CartItem,
  Complaint,
  ComplaintCategory,
  ComplaintStatus,
  DiningTable,
  FinancialReport,
  InventoryItem,
  InventoryMovement,
  InventoryMovementType,
  Language,
  MenuCategory,
  MenuItem,
  Order,
  OrderItem,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PaymentProvider,
  PaymentStatus,
  Reservation,
  ReservationStatus,
  Restaurant,
  Review,
  Transaction,
  UserProfile,
  UserRole,
} from '../types/models';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

import { getInventoryName, getOrderStatusLabel, t, tf } from '../i18n/translations';

const DEMO_STORAGE_KEY = 'sofra_rms_demo_state_v2';
const OFFLINE_QUEUE_KEY = 'sofra_rms_offline_queue_v1';
const LANG_STORAGE_KEY = 'sofra_rms_lang_v2';
const ROLE_STORAGE_KEY = 'sofra_rms_demo_role_v1';
const BOOTSTRAPPED_ADMIN_EMAIL = 'aydinachi@gmail.com';

interface DemoState {
  restaurant: Restaurant;
  tables: DiningTable[];
  categories: MenuCategory[];
  menuItems: MenuItem[];
  orders: Order[];
  transactions: Transaction[];
  reservations: Reservation[];
  inventory: InventoryItem[];
  inventoryMovements: InventoryMovement[];
  reviews: Review[];
  complaints: Complaint[];
  notifications: AppNotification[];
  reports: FinancialReport[];
  users: UserProfile[];
}

type QueuedOp =
  | {
      id: string;
      label: string;
      kind: 'place_order';
      order: Order;
      tx: Transaction | null;
      notif: AppNotification;
    }
  | {
      id: string;
      label: string;
      kind: 'update_order_status';
      orderId: string;
      nextStatus: OrderStatus;
      updatedEta?: number;
      nextHistory: Order['statusHistory'];
      waiterIdToSet?: string;
      readyNotif: AppNotification | null;
      stockDeductions: {
        inventoryId: string;
        itemName: string;
        nextStock: number;
        delta: number;
        orderCode: string;
        recordedByUid: string;
        occurredAtMs: number;
      }[];
      releaseTableId: string;
    }
  | {
      id: string;
      label: string;
      kind: 'record_cash_payment';
      orderId: string;
      tx: Transaction;
      nextStatus: OrderStatus;
      releaseTableId: string;
    }
  | {
      id: string;
      label: string;
      kind: 'complete_online_payment';
      orderId: string;
      tx: Transaction;
    };

interface PlaceOrderInput {
  customerName: string;
  orderType: OrderType;
  tableId: string;
  tableNumber: number;
  items: OrderItem[];
  allergiesSummary: string;
  specialInstructions: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentProvider: PaymentProvider;
  referenceCode: string;
  waiterId?: string;
}

interface AppContextValue {
  mode: 'demo' | 'cloud';
  authReady: boolean;
  firebaseUser: User | null;
  currentUser: UserProfile;
  activeRole: UserRole;
  actualRole: UserRole;
  language: Language;
  isStudentMode: boolean;
  isLoadingData: boolean;
  hasSeededCloud: boolean;
  soundEnabled: boolean;
  queuedOpsCount: number;
  toastMessage: string | null;

  restaurant: Restaurant;
  tables: DiningTable[];
  categories: MenuCategory[];
  menuItems: MenuItem[];
  orders: Order[];
  transactions: Transaction[];
  reservations: Reservation[];
  inventory: InventoryItem[];
  inventoryMovements: InventoryMovement[];
  reviews: Review[];
  complaints: Complaint[];
  notifications: AppNotification[];
  reports: FinancialReport[];
  users: UserProfile[];

  cart: CartItem[];
  addToCart: (item: MenuItem, quantity: number, useStudentPrice: boolean, notes: string, allergies: string[]) => void;
  updateCartQuantity: (index: number, quantity: number) => void;
  removeFromCart: (index: number) => void;
  clearCart: () => void;

  setLanguage: (lang: Language) => void;
  setIsStudentMode: (val: boolean) => void;
  setSoundEnabled: (val: boolean) => void;
  switchDemoRole: (role: UserRole) => void;
  previewRoleAsOwner: (role: UserRole) => void;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  resetDemoData: () => void;
  seedDemoToCloud: () => Promise<void>;
  showToast: (msg: string) => void;

  // Actions
  placeOrder: (input: PlaceOrderInput) => Promise<Order>;
  updateOrderStatus: (orderId: string, nextStatus: OrderStatus, etaMinutes?: number, note?: string) => Promise<void>;
  recordCashPayment: (orderId: string) => Promise<void>;
  completeOnlinePayment: (orderId: string, referenceCode: string, provider: PaymentProvider) => Promise<void>;
  modifyOrderItems: (orderId: string, items: OrderItem[], specialInstructions: string, allergiesSummary: string) => Promise<void>;

  createReservation: (input: Omit<Reservation, 'id' | 'customerId' | 'status' | 'isDemo' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateReservationStatus: (reservationId: string, status: ReservationStatus, tableId?: string, tableNumber?: number) => Promise<void>;

  submitReview: (orderId: string, orderCode: string, rating: number, comment: string) => Promise<void>;
  replyToReview: (reviewId: string, reply: string) => Promise<void>;
  submitComplaint: (orderId: string, orderCode: string, category: ComplaintCategory, subject: string, description: string) => Promise<void>;
  updateComplaintStatus: (complaintId: string, status: ComplaintStatus, ownerResponse: string) => Promise<void>;

  saveMenuItem: (item: MenuItem, isNew: boolean) => Promise<void>;
  deleteMenuItem: (itemId: string) => Promise<void>;
  saveCategory: (cat: MenuCategory, isNew: boolean) => Promise<void>;
  saveInventoryItem: (item: InventoryItem, isNew: boolean) => Promise<void>;
  recordInventoryMovement: (inventoryId: string, type: InventoryMovementType, quantityDelta: number, reason: string, orderId?: string) => Promise<void>;
  updateTableStatus: (tableId: string, status: DiningTable['status'], activeOrderId?: string) => Promise<void>;
  updateRestaurantSettings: (settings: Partial<Restaurant>) => Promise<void>;
  updateUserRole: (uid: string, role: UserRole, isStudentVerified: boolean) => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  saveReportSnapshot: (report: Omit<FinancialReport, 'id' | 'generatedByUid' | 'createdAt' | 'createdAtMs'>) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function createInitialDemoState(): DemoState {
  return {
    restaurant: { ...DEMO_RESTAURANT },
    tables: DEMO_TABLES.map((x) => ({ ...x })),
    categories: DEMO_CATEGORIES.map((x) => ({ ...x })),
    menuItems: DEMO_MENU_ITEMS.map((x) => ({ ...x })),
    orders: DEMO_ORDERS.map((x) => ({ ...x })),
    transactions: DEMO_TRANSACTIONS.map((x) => ({ ...x })),
    reservations: DEMO_RESERVATIONS.map((x) => ({ ...x })),
    inventory: DEMO_INVENTORY.map((x) => ({ ...x })),
    inventoryMovements: DEMO_INVENTORY_MOVEMENTS.map((x) => ({ ...x })),
    reviews: DEMO_REVIEWS.map((x) => ({ ...x })),
    complaints: DEMO_COMPLAINTS.map((x) => ({ ...x })),
    notifications: DEMO_NOTIFICATIONS.map((x) => ({ ...x })),
    reports: [],
    users: Object.values(DEMO_USERS),
  };
}

const DEMO_IMAGE_MIGRATION_KEY = 'sofra_rms_dish_images_v2';

function loadDemoState(): DemoState {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return createInitialDemoState();
    const parsed = JSON.parse(raw) as DemoState;
    if (!parsed.restaurant || !Array.isArray(parsed.menuItems)) {
      return createInitialDemoState();
    }
    if (!localStorage.getItem(DEMO_IMAGE_MIGRATION_KEY)) {
      const demoImageById = new Map(DEMO_MENU_ITEMS.map((item) => [item.id, item.imageUrl]));
      parsed.menuItems = parsed.menuItems.map((m) => {
        const latestImg = demoImageById.get(m.id);
        if (!latestImg) return m;
        if (!m.imageUrl || m.id === 'item_bosanska_kafa' || m.id === 'item_student_soup_pie') {
          return { ...m, imageUrl: latestImg };
        }
        return m;
      });
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(parsed));
      localStorage.setItem(DEMO_IMAGE_MIGRATION_KEY, '1');
    }
    return parsed;
  } catch {
    return createInitialDemoState();
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isOnline = useOnlineStatus();
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [cloudProfile, setCloudProfile] = useState<UserProfile | null>(null);

  const [demoRole, setDemoRole] = useState<UserRole>(() => {
    const saved = localStorage.getItem(ROLE_STORAGE_KEY) as UserRole | null;
    return saved && ['customer', 'waiter', 'chef', 'owner', 'accountant'].includes(saved)
      ? saved
      : 'customer';
  });
  const [ownerPreviewRole, setOwnerPreviewRole] = useState<UserRole>('owner');
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem(LANG_STORAGE_KEY) as Language | null;
    return saved && ['bs', 'en', 'de'].includes(saved) ? saved : 'bs';
  });
  const [isStudentMode, setIsStudentMode] = useState<boolean>(true);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [offlineQueue, setOfflineQueue] = useState<QueuedOp[]>(() => {
    try {
      const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as QueuedOp[];
      return Array.isArray(parsed) ? parsed.filter((item) => item && typeof item.kind === 'string') : [];
    } catch {
      return [];
    }
  });

  // Demo state (persisted in localStorage + BroadcastChannel for real-time cross-tab sync)
  const [demoState, setDemoState] = useState<DemoState>(loadDemoState);

  // Cloud state
  const [cloudRestaurant, setCloudRestaurant] = useState<Restaurant | null>(null);
  const [cloudTables, setCloudTables] = useState<DiningTable[]>([]);
  const [cloudCategories, setCloudCategories] = useState<MenuCategory[]>([]);
  const [cloudMenuItems, setCloudMenuItems] = useState<MenuItem[]>([]);
  const [cloudOrders, setCloudOrders] = useState<Order[]>([]);
  const [cloudTransactions, setCloudTransactions] = useState<Transaction[]>([]);
  const [cloudReservations, setCloudReservations] = useState<Reservation[]>([]);
  const [cloudInventory, setCloudInventory] = useState<InventoryItem[]>([]);
  const [cloudMovements, setCloudMovements] = useState<InventoryMovement[]>([]);
  const [cloudReviews, setCloudReviews] = useState<Review[]>([]);
  const [cloudComplaints, setCloudComplaints] = useState<Complaint[]>([]);
  const [cloudNotifications, setCloudNotifications] = useState<AppNotification[]>([]);
  const [cloudReports, setCloudReports] = useState<FinancialReport[]>([]);
  const [cloudUsers, setCloudUsers] = useState<UserProfile[]>([]);
  const [hasSeededCloud, setHasSeededCloud] = useState<boolean>(false);
  const [isLoadingData, setIsLoadingData] = useState<boolean>(false);

  const [cart, setCart] = useState<CartItem[]>([]);

  const mode: 'demo' | 'cloud' = firebaseUser ? 'cloud' : 'demo';
  const actualRole: UserRole =
    mode === 'cloud'
      ? cloudProfile?.role ??
        (firebaseUser?.email === BOOTSTRAPPED_ADMIN_EMAIL ? 'owner' : 'customer')
      : demoRole;
  const activeRole: UserRole =
    mode === 'cloud' && actualRole === 'owner' ? ownerPreviewRole : actualRole;

  const currentUser: UserProfile = useMemo(() => {
    if (mode === 'cloud' && firebaseUser) {
      return (
        cloudProfile ?? {
          uid: firebaseUser.uid,
          displayName: firebaseUser.displayName || t(language, 'guestFallback'),
          email: firebaseUser.email || '',
          role: actualRole,
          isStudentVerified: false,
          preferredLang: language,
        }
      );
    }
    return DEMO_USERS[demoRole];
  }, [mode, firebaseUser, cloudProfile, actualRole, language, demoRole]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const id = setTimeout(() => setToastMessage(null), 3500);
    return () => clearTimeout(id);
  }, [toastMessage]);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem(LANG_STORAGE_KEY, lang);
  }, []);

  const persistDemoState = useCallback((updater: (prev: DemoState) => DemoState) => {
    setDemoState((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(next));
        const ch = new BroadcastChannel('sofra_rms_sync');
        ch.postMessage({ type: 'SYNC_STATE', payload: next });
        ch.close();
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  // Cross-tab real-time sync in Demo Mode
  useEffect(() => {
    let ch: BroadcastChannel | null = null;
    try {
      ch = new BroadcastChannel('sofra_rms_sync');
      ch.onmessage = (event) => {
        if (event.data?.type === 'SYNC_STATE' && event.data.payload) {
          setDemoState(event.data.payload);
        }
      };
    } catch {
      // BroadcastChannel unsupported
    }
    return () => {
      ch?.close();
    };
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          const userRef = doc(db, 'users', sanitizeId(user.uid, 'usr'));
          const snap = await getDoc(userRef);
          const isBootstrappedOwner = user.email === BOOTSTRAPPED_ADMIN_EMAIL && user.emailVerified;
          if (snap.exists()) {
            const data = snap.data() as UserProfile;
            setCloudProfile(data);
            setOwnerPreviewRole(data.role);
          } else {
            const initialProfile: UserProfile = {
              uid: sanitizeId(user.uid, 'usr'),
              displayName: clampStr(user.displayName || user.email || t(language, 'guestFallback'), 120),
              email: clampStr(user.email || '', 160),
              role: isBootstrappedOwner ? 'owner' : 'customer',
              isStudentVerified: false,
              preferredLang: language,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            await setDoc(userRef, initialProfile);
            setCloudProfile(initialProfile);
            setOwnerPreviewRole(initialProfile.role);
          }
        } catch (err) {
          console.error('Profile sync error:', err);
        }
      } else {
        setCloudProfile(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [language]);

  // Firestore real-time listeners when authenticated
  useEffect(() => {
    if (!authReady || !firebaseUser) return;

    setIsLoadingData(true);
    const uid = sanitizeId(firebaseUser.uid, 'usr');
    const isStaff = ['owner', 'waiter', 'chef'].includes(actualRole);
    const isFinance = ['owner', 'accountant'].includes(actualRole);
    const unsubs: (() => void)[] = [];

    // 1. Restaurant
    unsubs.push(
      onSnapshot(
        query(collection(db, 'restaurants'), limit(5)),
        (snap) => {
          if (!snap.empty) {
            setCloudRestaurant(snap.docs[0].data() as Restaurant);
          }
          setIsLoadingData(false);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'restaurants')
      )
    );

    // 2. Tables
    unsubs.push(
      onSnapshot(
        query(collection(db, 'tables'), orderBy('number'), limit(50)),
        (snap) => setCloudTables(snap.docs.map((d) => d.data() as DiningTable)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'tables')
      )
    );

    // 3. Categories
    unsubs.push(
      onSnapshot(
        query(collection(db, 'menuCategories'), orderBy('sortOrder'), limit(30)),
        (snap) => setCloudCategories(snap.docs.map((d) => d.data() as MenuCategory)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'menuCategories')
      )
    );

    // 4. Menu Items
    unsubs.push(
      onSnapshot(
        query(collection(db, 'menuItems'), limit(100)),
        (snap) => setCloudMenuItems(snap.docs.map((d) => d.data() as MenuItem)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'menuItems')
      )
    );

    // 5. Orders (scoped by role)
    const ordersQ =
      isStaff || isFinance
        ? query(collection(db, 'orders'), orderBy('occurredAtMs', 'desc'), limit(100))
        : query(
            collection(db, 'orders'),
            where('customerId', '==', uid),
            limit(50)
          );
    unsubs.push(
      onSnapshot(
        ordersQ,
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as Order)
            .sort((a, b) => b.occurredAtMs - a.occurredAtMs);
          setCloudOrders(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
      )
    );

    // 6. Transactions
    const txQ =
      isFinance || actualRole === 'waiter'
        ? query(collection(db, 'transactions'), orderBy('occurredAtMs', 'desc'), limit(100))
        : query(collection(db, 'transactions'), where('customerId', '==', uid), limit(50));
    unsubs.push(
      onSnapshot(
        txQ,
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as Transaction)
            .sort((a, b) => b.occurredAtMs - a.occurredAtMs);
          setCloudTransactions(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'transactions')
      )
    );

    // 7. Reservations
    const resQ = isStaff
      ? query(collection(db, 'reservations'), limit(80))
      : query(collection(db, 'reservations'), where('customerId', '==', uid), limit(40));
    unsubs.push(
      onSnapshot(
        resQ,
        (snap) => setCloudReservations(snap.docs.map((d) => d.data() as Reservation)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'reservations')
      )
    );

    // 8. Reviews (public list)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'reviews'), limit(60)),
        (snap) => setCloudReviews(snap.docs.map((d) => d.data() as Review)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'reviews')
      )
    );

    // 9. Complaints
    const cmpQ =
      actualRole === 'owner'
        ? query(collection(db, 'complaints'), limit(60))
        : query(collection(db, 'complaints'), where('customerId', '==', uid), limit(30));
    unsubs.push(
      onSnapshot(
        cmpQ,
        (snap) => setCloudComplaints(snap.docs.map((d) => d.data() as Complaint)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'complaints')
      )
    );

    // 10. Notifications
    const notifQ = isStaff
      ? query(collection(db, 'notifications'), limit(50))
      : query(collection(db, 'notifications'), where('targetUserId', '==', uid), limit(30));
    unsubs.push(
      onSnapshot(
        notifQ,
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as AppNotification)
            .sort((a, b) => b.occurredAtMs - a.occurredAtMs);
          setCloudNotifications(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
      )
    );

    // 11. Staff-only inventory & movements
    if (isStaff) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'inventory'), limit(100)),
          (snap) => setCloudInventory(snap.docs.map((d) => d.data() as InventoryItem)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'inventory')
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'inventoryMovements'), limit(100)),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as InventoryMovement)
              .sort((a, b) => b.occurredAtMs - a.occurredAtMs);
            setCloudMovements(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'inventoryMovements')
        )
      );
    }

    // 12. Owner & Accountant reports + Owner users/seed check
    if (isFinance) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'reports'), limit(40)),
          (snap) => setCloudReports(snap.docs.map((d) => d.data() as FinancialReport)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'reports')
        )
      );
    }

    if (actualRole === 'owner') {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'users'), limit(50)),
          (snap) => setCloudUsers(snap.docs.map((d) => d.data() as UserProfile)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'users')
        )
      );
      getDoc(doc(db, 'meta', 'seed'))
        .then((s) => setHasSeededCloud(s.exists()))
        .catch(() => {});
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, firebaseUser, actualRole]);

  const executeQueuedOp = useCallback(async (op: QueuedOp) => {
    if (op.kind === 'place_order') {
      const batch = writeBatch(db);
      batch.set(doc(db, 'orders', op.order.id), {
        ...op.order,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (op.tx) {
        batch.set(doc(db, 'transactions', op.tx.id), {
          ...op.tx,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      batch.set(doc(db, 'notifications', op.notif.id), {
        ...op.notif,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      return;
    }

    if (op.kind === 'update_order_status') {
      const batch = writeBatch(db);
      const orderPatch: Record<string, unknown> = {
        status: op.nextStatus,
        statusHistory: op.nextHistory,
        updatedAt: serverTimestamp(),
      };
      if (typeof op.updatedEta === 'number') {
        orderPatch.estimatedPrepMinutes = op.updatedEta;
      }
      if (op.waiterIdToSet) {
        orderPatch.waiterId = op.waiterIdToSet;
      }
      batch.update(doc(db, 'orders', op.orderId), orderPatch);
      if (op.readyNotif) {
        batch.set(doc(db, 'notifications', op.readyNotif.id), {
          ...op.readyNotif,
          createdAt: serverTimestamp(),
        });
      }
      for (const d of op.stockDeductions) {
        batch.update(doc(db, 'inventory', d.inventoryId), {
          currentStock: d.nextStock,
          updatedAt: serverTimestamp(),
        });
        const movId = createEntityId('mov');
        batch.set(doc(db, 'inventoryMovements', movId), {
          id: movId,
          inventoryId: d.inventoryId,
          itemName: d.itemName,
          type: 'consumed',
          quantityDelta: -d.delta,
          reason: `Auto-deducted for ${d.orderCode}`,
          orderId: op.orderId,
          recordedByUid: d.recordedByUid,
          occurredAtMs: d.occurredAtMs,
          isDemo: false,
          createdAt: serverTimestamp(),
        });
      }
      if (op.releaseTableId) {
        batch.update(doc(db, 'tables', op.releaseTableId), {
          status: 'available',
          activeOrderId: '',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      return;
    }

    if (op.kind === 'record_cash_payment') {
      const batch = writeBatch(db);
      batch.update(doc(db, 'orders', op.orderId), {
        paymentStatus: 'completed',
        paymentMethod: 'cash',
        status: op.nextStatus,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'transactions', op.tx.id), {
        ...op.tx,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (op.releaseTableId) {
        batch.update(doc(db, 'tables', op.releaseTableId), {
          status: 'available',
          activeOrderId: '',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      return;
    }

    if (op.kind === 'complete_online_payment') {
      const batch = writeBatch(db);
      batch.update(doc(db, 'orders', op.orderId), {
        paymentStatus: 'completed',
        paymentMethod: 'online_card',
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'transactions', op.tx.id), {
        ...op.tx,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    }
  }, []);

  // Persist offline queue to localStorage
  useEffect(() => {
    try {
      if (offlineQueue.length === 0) {
        localStorage.removeItem(OFFLINE_QUEUE_KEY);
      } else {
        localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(offlineQueue));
      }
    } catch {
      // ignore storage quota errors
    }
  }, [offlineQueue]);

  // Flush offline queue when online in cloud mode
  useEffect(() => {
    if (!isOnline || mode !== 'cloud' || !firebaseUser || offlineQueue.length === 0) return;
    let active = true;
    (async () => {
      const remaining: QueuedOp[] = [];
      for (const item of offlineQueue) {
        try {
          await executeQueuedOp(item);
        } catch {
          remaining.push(item);
        }
      }
      if (active) {
        setOfflineQueue(remaining);
        if (remaining.length === 0) {
          showToast(t(language, 'toastOfflineSynced'));
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [isOnline, mode, firebaseUser, offlineQueue, executeQueuedOp, showToast, language]);

  const queueOrExecuteOp = useCallback(
    async (op: QueuedOp, errorPath: string) => {
      if (!isOnline && mode === 'cloud') {
        setOfflineQueue((prev) => [...prev, op]);
        showToast(t(language, 'toastOfflineQueued'));
        return;
      }
      try {
        await executeQueuedOp(op);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, errorPath);
      }
    },
    [isOnline, mode, executeQueuedOp, showToast, language]
  );

  // Auth & Role Switchers
  const switchDemoRole = useCallback((role: UserRole) => {
    setDemoRole(role);
    localStorage.setItem(ROLE_STORAGE_KEY, role);
  }, []);

  const previewRoleAsOwner = useCallback((role: UserRole) => {
    setOwnerPreviewRole(role);
  }, []);

  const loginWithGoogle = useCallback(async () => {
    const provider = new GoogleAuthProvider();
    await signInWithPopup(auth, provider);
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
    setCloudProfile(null);
    setOwnerPreviewRole('owner');
  }, []);

  const resetDemoData = useCallback(() => {
    const fresh = createInitialDemoState();
    setDemoState(fresh);
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(fresh));
    setCart([]);
    showToast(t(language, 'toastDemoReset'));
  }, [showToast, language]);

  const seedDemoToCloud = useCallback(async () => {
    if (!firebaseUser || actualRole !== 'owner') return;
    const seedRef = doc(db, 'meta', 'seed');
    const existingSeed = await getDoc(seedRef);
    if (existingSeed.exists()) {
      setHasSeededCloud(true);
      showToast(t(language, 'toastCloudAlreadySeeded'));
      return;
    }

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'restaurants', DEMO_RESTAURANT.id), {
        ...DEMO_RESTAURANT,
        updatedAt: serverTimestamp(),
      });
      DEMO_TABLES.forEach((tbl) => {
        batch.set(doc(db, 'tables', tbl.id), { ...tbl, updatedAt: serverTimestamp() });
      });
      DEMO_CATEGORIES.forEach((cat) => {
        batch.set(doc(db, 'menuCategories', cat.id), { ...cat, updatedAt: serverTimestamp() });
      });
      DEMO_MENU_ITEMS.forEach((item) => {
        batch.set(doc(db, 'menuItems', item.id), { ...item, updatedAt: serverTimestamp() });
      });
      DEMO_INVENTORY.forEach((inv) => {
        batch.set(doc(db, 'inventory', inv.id), { ...inv, updatedAt: serverTimestamp() });
      });
      DEMO_INVENTORY_MOVEMENTS.forEach((mov) => {
        batch.set(doc(db, 'inventoryMovements', mov.id), { ...mov, createdAt: serverTimestamp() });
      });
      DEMO_ORDERS.forEach((ord) => {
        batch.set(doc(db, 'orders', ord.id), {
          ...ord,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      DEMO_TRANSACTIONS.forEach((tx) => {
        batch.set(doc(db, 'transactions', tx.id), {
          ...tx,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      DEMO_RESERVATIONS.forEach((res) => {
        batch.set(doc(db, 'reservations', res.id), {
          ...res,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      DEMO_REVIEWS.forEach((rev) => {
        batch.set(doc(db, 'reviews', rev.id), {
          ...rev,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      DEMO_COMPLAINTS.forEach((cmp) => {
        batch.set(doc(db, 'complaints', cmp.id), {
          ...cmp,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      DEMO_NOTIFICATIONS.forEach((n) => {
        batch.set(doc(db, 'notifications', n.id), {
          ...n,
          createdByUid: firebaseUser.uid,
          createdAt: serverTimestamp(),
        });
      });
      batch.set(seedRef, { seededAt: serverTimestamp(), by: firebaseUser.uid });
      await batch.commit();
      setHasSeededCloud(true);
      showToast(t(language, 'toastCloudSeeded'));
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'meta/seed');
    }
  }, [firebaseUser, actualRole, showToast, language]);

  // Cart Actions
  const addToCart = useCallback(
    (item: MenuItem, quantity: number, useStudentPrice: boolean, notes: string, allergies: string[]) => {
      setCart((prev) => {
        const cleanNotes = clampStr(notes, 180);
        const existingIdx = prev.findIndex(
          (c) =>
            c.menuItem.id === item.id &&
            c.useStudentPrice === useStudentPrice &&
            c.notes === cleanNotes &&
            c.allergies.join(',') === allergies.join(',')
        );
        if (existingIdx >= 0) {
          const updated = [...prev];
          updated[existingIdx] = {
            ...updated[existingIdx],
            quantity: updated[existingIdx].quantity + quantity,
          };
          return updated;
        }
        return [...prev, { menuItem: item, quantity, useStudentPrice, notes: cleanNotes, allergies }];
      });
    },
    []
  );

  const updateCartQuantity = useCallback((index: number, quantity: number) => {
    setCart((prev) => {
      if (quantity <= 0) return prev.filter((_, i) => i !== index);
      const next = [...prev];
      if (next[index]) next[index] = { ...next[index], quantity };
      return next;
    });
  }, []);

  const removeFromCart = useCallback((index: number) => {
    setCart((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  // Core Order Lifecycle
  const placeOrder = useCallback(
    async (input: PlaceOrderInput): Promise<Order> => {
      const orderId = createEntityId('ord');
      const orderCode = generateOrderCode();
      const nowMs = Date.now();
      const subtotalBam = roundBam(
        input.items.reduce((acc, it) => acc + it.originalPriceBam * it.quantity, 0)
      );
      const totalBam = roundBam(
        input.items.reduce((acc, it) => acc + it.unitPriceBam * it.quantity, 0)
      );
      const discountBam = roundBam(Math.max(0, subtotalBam - totalBam));

      const order: Order = {
        id: orderId,
        orderCode,
        restaurantId: DEMO_RESTAURANT.id,
        customerId: currentUser.uid,
        customerName: clampStr(input.customerName || currentUser.displayName, 120),
        waiterId: input.waiterId ?? '',
        tableId: input.orderType === 'dine_in' ? sanitizeId(input.tableId || 'tbl_1', 'tbl') : '',
        tableNumber: input.orderType === 'dine_in' ? clampNum(input.tableNumber, 1, 200) : 0,
        orderType: input.orderType,
        items: input.items.slice(0, 40),
        allergiesSummary: clampStr(input.allergiesSummary, 300),
        specialInstructions: clampStr(input.specialInstructions, 500),
        subtotalBam,
        discountBam,
        totalBam,
        status: 'new',
        paymentStatus: input.paymentStatus,
        paymentMethod: input.paymentMethod,
        estimatedPrepMinutes: 0,
        statusHistory: [
          {
            status: 'new',
            atMs: nowMs,
            byUid: currentUser.uid,
            byName: currentUser.displayName,
            byRole: activeRole,
            note:
              input.orderType === 'dine_in'
                ? tf(language, 'historyOrderPlacedTable', { table: input.tableNumber })
                : t(language, 'historyOrderPlacedTakeaway'),
          },
        ],
        occurredAtMs: nowMs,
        isDemo: mode === 'demo',
      };

      const tx: Transaction | null =
        input.paymentStatus === 'completed'
          ? {
              id: createEntityId('tx'),
              orderId,
              orderCode,
              customerId: currentUser.uid,
              amountBam: totalBam,
              currency: 'BAM',
              paymentMethod: input.paymentMethod,
              status: 'completed',
              provider: input.paymentProvider,
              referenceCode: clampStr(input.referenceCode, 64),
              recordedByUid: currentUser.uid,
              occurredAtMs: nowMs,
              isDemo: mode === 'demo',
            }
          : null;

      const orderTargetLabel =
        order.orderType === 'dine_in'
          ? `${t(language, 'tableLabel')} ${order.tableNumber}`
          : t(language, 'takeaway');
      const notifForChef: AppNotification = {
        id: createEntityId('notif'),
        targetRole: 'chef',
        targetUserId: '',
        orderId,
        orderCode,
        title: tf(language, 'notifNewOrderTitle', { code: orderCode }),
        message: `${tf(language, 'notifNewOrderMsg', {
          target: orderTargetLabel,
          count: order.items.length,
        })}${
          order.allergiesSummary
            ? ` · ${tf(language, 'notifAllergyTag', { allergies: order.allergiesSummary })}`
            : ''
        }`,
        type: 'order_new',
        isRead: false,
        createdByUid: currentUser.uid,
        occurredAtMs: nowMs,
      };

      if (mode === 'demo') {
        persistDemoState((prev) => ({
          ...prev,
          orders: [order, ...prev.orders],
          transactions: tx ? [tx, ...prev.transactions] : prev.transactions,
          notifications: [notifForChef, ...prev.notifications],
          tables:
            order.orderType === 'dine_in' && order.tableId
              ? prev.tables.map((tbl) =>
                  tbl.id === order.tableId
                    ? { ...tbl, status: 'occupied', activeOrderId: order.id }
                    : tbl
                )
              : prev.tables,
        }));
        return order;
      }

      await queueOrExecuteOp(
        {
          id: createEntityId('q'),
          label: `Place Order ${orderCode}`,
          kind: 'place_order',
          order,
          tx,
          notif: notifForChef,
        },
        `orders/${orderId}`
      );

      return order;
    },
    [currentUser, activeRole, mode, language, persistDemoState, queueOrExecuteOp]
  );

  const activeOrders = mode === 'cloud' ? cloudOrders : demoState.orders;
  const activeMenuItems = mode === 'cloud' ? cloudMenuItems : demoState.menuItems;
  const activeInventory = mode === 'cloud' ? cloudInventory : demoState.inventory;

  const updateOrderStatus = useCallback(
    async (orderId: string, nextStatus: OrderStatus, etaMinutes?: number, note?: string) => {
      const target = activeOrders.find((o) => o.id === orderId);
      if (!target) return;

      const nowMs = Date.now();
      const updatedEta =
        typeof etaMinutes === 'number' && etaMinutes > 0
          ? clampNum(Math.round(etaMinutes), 1, 240)
          : target.estimatedPrepMinutes;

      const historyEvent = {
        status: nextStatus,
        atMs: nowMs,
        byUid: currentUser.uid,
        byName: currentUser.displayName,
        byRole: activeRole,
        note: clampStr(
          note ||
            (nextStatus === 'accepted' && updatedEta > 0
              ? tf(language, 'historyAcceptedEta', { eta: updatedEta })
              : tf(language, 'historyMovedTo', { status: getOrderStatusLabel(nextStatus, language) })),
          140
        ),
      };

      const nextHistory = [...target.statusHistory, historyEvent].slice(-15);

      // Compute automatic inventory deduction when kitchen starts preparing
      const shouldDeductStock =
        nextStatus === 'preparing' && target.status !== 'preparing';
      const stockDeductions: { inv: InventoryItem; delta: number }[] = [];
      if (shouldDeductStock) {
        for (const oi of target.items) {
          const dish = activeMenuItems.find((m) => m.id === oi.menuItemId);
          if (!dish) continue;
          for (const ing of dish.ingredients) {
            const invItem = activeInventory.find((iv) => iv.id === ing.inventoryId);
            if (!invItem) continue;
            const totalUsed = roundBam(ing.quantityNeeded * oi.quantity);
            const existing = stockDeductions.find((d) => d.inv.id === invItem.id);
            if (existing) {
              existing.delta = roundBam(existing.delta + totalUsed);
            } else {
              stockDeductions.push({ inv: invItem, delta: totalUsed });
            }
          }
        }
      }

      // Notification when food is ready
      const readyTargetLabel =
        target.orderType === 'dine_in'
          ? `${t(language, 'tableLabel')} ${target.tableNumber}`
          : t(language, 'takeaway');
      const readyNotif: AppNotification | null =
        nextStatus === 'ready'
          ? {
              id: createEntityId('notif'),
              targetRole: 'waiter',
              targetUserId: target.waiterId || '',
              orderId: target.id,
              orderCode: target.orderCode,
              title: tf(language, 'notifOrderReadyTitle', { code: target.orderCode }),
              message: tf(language, 'notifOrderReadyMsg', { target: readyTargetLabel }),
              type: 'order_ready',
              isRead: false,
              createdByUid: currentUser.uid,
              occurredAtMs: nowMs,
            }
          : null;

      if (mode === 'demo') {
        persistDemoState((prev) => {
          const nextInv = prev.inventory.map((iv) => {
            const dec = stockDeductions.find((d) => d.inv.id === iv.id);
            if (!dec) return iv;
            return { ...iv, currentStock: roundBam(Math.max(0, iv.currentStock - dec.delta)) };
          });
          const newMovs: InventoryMovement[] = stockDeductions.map((d) => ({
            id: createEntityId('mov'),
            inventoryId: d.inv.id,
            itemName: getInventoryName(d.inv, language),
            type: 'consumed',
            quantityDelta: -d.delta,
            reason: tf(language, 'autoDeductedReason', { code: target.orderCode }),
            orderId: target.id,
            recordedByUid: currentUser.uid,
            occurredAtMs: nowMs,
            isDemo: true,
          }));
          return {
            ...prev,
            orders: prev.orders.map((o) =>
              o.id === orderId
                ? {
                    ...o,
                    status: nextStatus,
                    estimatedPrepMinutes: updatedEta,
                    statusHistory: nextHistory,
                    waiterId: activeRole === 'waiter' && !o.waiterId ? currentUser.uid : o.waiterId,
                  }
                : o
            ),
            tables:
              (nextStatus === 'completed' || nextStatus === 'cancelled') && target.tableId
                ? prev.tables.map((t) =>
                    t.id === target.tableId && t.activeOrderId === target.id
                      ? { ...t, status: 'available', activeOrderId: '' }
                      : t
                  )
                : prev.tables,
            inventory: nextInv,
            inventoryMovements: [...newMovs, ...prev.inventoryMovements],
            notifications: readyNotif ? [readyNotif, ...prev.notifications] : prev.notifications,
          };
        });
        return;
      }

      const releaseTableId =
        (nextStatus === 'completed' || nextStatus === 'cancelled') && target.tableId
          ? target.tableId
          : '';
      const waiterIdToSet =
        activeRole === 'waiter' && !target.waiterId ? currentUser.uid : undefined;

      await queueOrExecuteOp(
        {
          id: createEntityId('q'),
          label: `Update Order ${target.orderCode}`,
          kind: 'update_order_status',
          orderId,
          nextStatus,
          updatedEta: typeof etaMinutes === 'number' && etaMinutes > 0 ? updatedEta : undefined,
          nextHistory,
          waiterIdToSet,
          readyNotif,
          stockDeductions: stockDeductions.map((d) => ({
            inventoryId: d.inv.id,
            itemName: getInventoryName(d.inv, language),
            nextStock: roundBam(Math.max(0, d.inv.currentStock - d.delta)),
            delta: d.delta,
            orderCode: target.orderCode,
            recordedByUid: currentUser.uid,
            occurredAtMs: nowMs,
          })),
          releaseTableId,
        },
        `orders/${orderId}`
      );
    },
    [activeOrders, activeMenuItems, activeInventory, currentUser, activeRole, mode, language, persistDemoState, queueOrExecuteOp]
  );

  const recordCashPayment = useCallback(
    async (orderId: string) => {
      const target = activeOrders.find((o) => o.id === orderId);
      if (!target || target.paymentStatus === 'completed') return;
      const nowMs = Date.now();
      const txId = createEntityId('tx');
      const tx: Transaction = {
        id: txId,
        orderId: target.id,
        orderCode: target.orderCode,
        customerId: target.customerId,
        amountBam: target.totalBam,
        currency: 'BAM',
        paymentMethod: 'cash',
        status: 'completed',
        provider: 'cash_register',
        referenceCode: `CASH-${target.orderCode}`,
        recordedByUid: currentUser.uid,
        occurredAtMs: nowMs,
        isDemo: mode === 'demo',
      };

      const nextStatus: OrderStatus =
        target.status === 'served' ? 'completed' : target.status;
      const releaseTableId =
        nextStatus === 'completed' && target.tableId ? target.tableId : '';

      if (mode === 'demo') {
        persistDemoState((prev) => ({
          ...prev,
          orders: prev.orders.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  paymentStatus: 'completed',
                  paymentMethod: 'cash',
                  status: nextStatus,
                }
              : o
          ),
          transactions: [tx, ...prev.transactions],
          tables: releaseTableId
            ? prev.tables.map((t) =>
                t.id === releaseTableId ? { ...t, status: 'available', activeOrderId: '' } : t
              )
            : prev.tables,
        }));
        return;
      }

      await queueOrExecuteOp(
        {
          id: createEntityId('q'),
          label: `Cash Payment ${target.orderCode}`,
          kind: 'record_cash_payment',
          orderId,
          tx,
          nextStatus,
          releaseTableId,
        },
        `transactions/${txId}`
      );
    },
    [activeOrders, currentUser.uid, mode, persistDemoState, queueOrExecuteOp]
  );

  const completeOnlinePayment = useCallback(
    async (orderId: string, referenceCode: string, provider: PaymentProvider) => {
      const target = activeOrders.find((o) => o.id === orderId);
      if (!target || target.paymentStatus === 'completed') return;
      const nowMs = Date.now();
      const txId = createEntityId('tx');
      const tx: Transaction = {
        id: txId,
        orderId: target.id,
        orderCode: target.orderCode,
        customerId: target.customerId,
        amountBam: target.totalBam,
        currency: 'BAM',
        paymentMethod: 'online_card',
        status: 'completed',
        provider,
        referenceCode: clampStr(referenceCode, 64),
        recordedByUid: currentUser.uid,
        occurredAtMs: nowMs,
        isDemo: mode === 'demo',
      };

      if (mode === 'demo') {
        persistDemoState((prev) => ({
          ...prev,
          orders: prev.orders.map((o) =>
            o.id === orderId
              ? { ...o, paymentStatus: 'completed', paymentMethod: 'online_card' }
              : o
          ),
          transactions: [tx, ...prev.transactions],
        }));
        return;
      }

      await queueOrExecuteOp(
        {
          id: createEntityId('q'),
          label: `Online Payment ${target.orderCode}`,
          kind: 'complete_online_payment',
          orderId,
          tx,
        },
        `transactions/${txId}`
      );
    },
    [activeOrders, currentUser.uid, mode, persistDemoState, queueOrExecuteOp]
  );

  const modifyOrderItems = useCallback(
    async (
      orderId: string,
      items: OrderItem[],
      specialInstructions: string,
      allergiesSummary: string
    ) => {
      const subtotalBam = roundBam(
        items.reduce((acc, it) => acc + it.originalPriceBam * it.quantity, 0)
      );
      const totalBam = roundBam(
        items.reduce((acc, it) => acc + it.unitPriceBam * it.quantity, 0)
      );
      const discountBam = roundBam(Math.max(0, subtotalBam - totalBam));

      if (mode === 'demo') {
        persistDemoState((prev) => ({
          ...prev,
          orders: prev.orders.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  items: items.slice(0, 40),
                  specialInstructions: clampStr(specialInstructions, 500),
                  allergiesSummary: clampStr(allergiesSummary, 300),
                  subtotalBam,
                  discountBam,
                  totalBam,
                }
              : o
          ),
        }));
        return;
      }

      try {
        await updateDoc(doc(db, 'orders', orderId), {
          items: items.slice(0, 40),
          specialInstructions: clampStr(specialInstructions, 500),
          allergiesSummary: clampStr(allergiesSummary, 300),
          subtotalBam,
          discountBam,
          totalBam,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
      }
    },
    [mode, persistDemoState]
  );

  const createReservation = useCallback(
    async (
      input: Omit<Reservation, 'id' | 'customerId' | 'status' | 'isDemo' | 'createdAt' | 'updatedAt'>
    ) => {
      const resId = createEntityId('res');
      const res: Reservation = {
        id: resId,
        customerId: currentUser.uid,
        customerName: clampStr(input.customerName, 120),
        customerPhone: clampStr(input.customerPhone, 40),
        partySize: clampNum(input.partySize, 1, 30),
        tableId: input.tableId || '',
        tableNumber: input.tableNumber || 0,
        date: clampStr(input.date, 20),
        timeSlot: clampStr(input.timeSlot, 16),
        status: ['waiter', 'owner'].includes(activeRole) ? 'confirmed' : 'pending',
        notes: clampStr(input.notes, 300),
        isDemo: mode === 'demo',
      };

      if (mode === 'demo') {
        persistDemoState((prev) => ({
          ...prev,
          reservations: [res, ...prev.reservations],
        }));
        return;
      }

      try {
        await setDoc(doc(db, 'reservations', resId), {
          ...res,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `reservations/${resId}`);
      }
    },
    [currentUser.uid, activeRole, mode, persistDemoState]
  );

  const updateReservationStatus = useCallback(
    async (
      reservationId: string,
      status: ReservationStatus,
      tableId?: string,
      tableNumber?: number
    ) => {
      if (mode === 'demo') {
        persistDemoState((prev) => ({
          ...prev,
          reservations: prev.reservations.map((r) =>
            r.id === reservationId
              ? {
                  ...r,
                  status,
                  tableId: tableId !== undefined ? tableId : r.tableId,
                  tableNumber: tableNumber !== undefined ? tableNumber : r.tableNumber,
                }
              : r
          ),
        }));
        return;
      }

      try {
        const payload: Record<string, unknown> = { status, updatedAt: serverTimestamp() };
        if (tableId !== undefined) payload.tableId = tableId;
        if (tableNumber !== undefined) payload.tableNumber = tableNumber;
        await updateDoc(doc(db, 'reservations', reservationId), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `reservations/${reservationId}`);
      }
    },
    [mode, persistDemoState]
  );

  const submitReview = useCallback(
    async (orderId: string, orderCode: string, rating: number, comment: string) => {
      const revId = createEntityId('rev');
      const rev: Review = {
        id: revId,
        orderId,
        orderCode,
        customerId: currentUser.uid,
        customerName: currentUser.displayName,
        rating: clampNum(Math.round(rating), 1, 5),
        comment: clampStr(comment, 500),
        ownerReply: '',
        occurredAtMs: Date.now(),
        isDemo: mode === 'demo',
      };

      if (mode === 'demo') {
        persistDemoState((prev) => ({ ...prev, reviews: [rev, ...prev.reviews] }));
        return;
      }

      try {
        await setDoc(doc(db, 'reviews', revId), {
          ...rev,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `reviews/${revId}`);
      }
    },
    [currentUser, mode, persistDemoState]
  );

  const replyToReview = useCallback(
    async (reviewId: string, reply: string) => {
      const cleanReply = clampStr(reply, 500);
      if (mode === 'demo') {
        persistDemoState((prev) => ({
          ...prev,
          reviews: prev.reviews.map((r) => (r.id === reviewId ? { ...r, ownerReply: cleanReply } : r)),
        }));
        return;
      }
      try {
        await updateDoc(doc(db, 'reviews', reviewId), {
          ownerReply: cleanReply,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `reviews/${reviewId}`);
      }
    },
    [mode, persistDemoState]
  );

  const submitComplaint = useCallback(
    async (
      orderId: string,
      orderCode: string,
      category: ComplaintCategory,
      subject: string,
      description: string
    ) => {
      const cmpId = createEntityId('cmp');
      const cmp: Complaint = {
        id: cmpId,
        orderId,
        orderCode,
        customerId: currentUser.uid,
        customerName: currentUser.displayName,
        category,
        subject: clampStr(subject, 140),
        description: clampStr(description, 800),
        status: 'open',
        ownerResponse: '',
        occurredAtMs: Date.now(),
        isDemo: mode === 'demo',
      };

      if (mode === 'demo') {
        persistDemoState((prev) => ({ ...prev, complaints: [cmp, ...prev.complaints] }));
        return;
      }

      try {
        await setDoc(doc(db, 'complaints', cmpId), {
          ...cmp,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `complaints/${cmpId}`);
      }
    },
    [currentUser, mode, persistDemoState]
  );

  const updateComplaintStatus = useCallback(
    async (complaintId: string, status: ComplaintStatus, ownerResponse: string) => {
      const cleanResp = clampStr(ownerResponse, 600);
      if (mode === 'demo') {
        persistDemoState((prev) => ({
          ...prev,
          complaints: prev.complaints.map((c) =>
            c.id === complaintId ? { ...c, status, ownerResponse: cleanResp } : c
          ),
        }));
        return;
      }
      try {
        await updateDoc(doc(db, 'complaints', complaintId), {
          status,
          ownerResponse: cleanResp,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `complaints/${complaintId}`);
      }
    },
    [mode, persistDemoState]
  );

  const saveMenuItem = useCallback(
    async (item: MenuItem, isNew: boolean) => {
      const clean: MenuItem = {
        ...item,
        id: isNew ? createEntityId('item') : sanitizeId(item.id, 'item'),
        nameBs: clampStr(item.nameBs, 120),
        nameEn: clampStr(item.nameEn, 120),
        nameDe: clampStr(item.nameDe, 120),
        descriptionBs: clampStr(item.descriptionBs, 500),
        descriptionEn: clampStr(item.descriptionEn, 500),
        descriptionDe: clampStr(item.descriptionDe, 500),
        priceBam: roundBam(clampNum(item.priceBam, 0, 10000)),
        discountPercent: clampNum(item.discountPercent, 0, 90),
        studentPriceBam: roundBam(clampNum(item.studentPriceBam, 0, 10000)),
        imageUrl: clampStr(item.imageUrl, 400),
        allergens: item.allergens.slice(0, 10),
        ingredients: item.ingredients.slice(0, 15),
        prepMinutesEstimate: Math.round(clampNum(item.prepMinutesEstimate, 1, 180)),
      };

      if (mode === 'demo') {
        persistDemoState((prev) => ({
          ...prev,
          menuItems: isNew
            ? [clean, ...prev.menuItems]
            : prev.menuItems.map((m) => (m.id === clean.id ? clean : m)),
        }));
        return;
      }

      try {
        await setDoc(doc(db, 'menuItems', clean.id), {
          ...clean,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `menuItems/${clean.id}`);
      }
    },
    [mode, persistDemoState]
  );

  const deleteMenuItem = useCallback(
    async (itemId: string) => {
      if (mode === 'demo') {
        persistDemoState((prev) => ({
          ...prev,
          menuItems: prev.menuItems.filter((m) => m.id !== itemId),
        }));
        return;
      }
      try {
        await deleteDoc(doc(db, 'menuItems', itemId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `menuItems/${itemId}`);
      }
    },
    [mode, persistDemoState]
  );

  const saveCategory = useCallback(
    async (cat: MenuCategory, isNew: boolean) => {
      const clean: MenuCategory = {
        ...cat,
        id: isNew ? createEntityId('cat') : sanitizeId(cat.id, 'cat'),
        nameBs: clampStr(cat.nameBs, 80),
        nameEn: clampStr(cat.nameEn, 80),
        nameDe: clampStr(cat.nameDe, 80),
        sortOrder: Math.round(clampNum(cat.sortOrder, 0, 500)),
      };
      if (mode === 'demo') {
        persistDemoState((prev) => ({
          ...prev,
          categories: isNew
            ? [...prev.categories, clean]
            : prev.categories.map((c) => (c.id === clean.id ? clean : c)),
        }));
        return;
      }
      try {
        await setDoc(doc(db, 'menuCategories', clean.id), {
          ...clean,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `menuCategories/${clean.id}`);
      }
    },
    [mode, persistDemoState]
  );

  const saveInventoryItem = useCallback(
    async (item: InventoryItem, isNew: boolean) => {
      const clean: InventoryItem = {
        ...item,
        id: isNew ? createEntityId('inv') : sanitizeId(item.id, 'inv'),
        nameBs: clampStr(item.nameBs, 100),
        nameEn: clampStr(item.nameEn, 100),
        nameDe: clampStr(item.nameDe, 100),
        currentStock: roundBam(clampNum(item.currentStock, 0, 1000000)),
        minThreshold: roundBam(clampNum(item.minThreshold, 0, 1000000)),
        costPerUnitBam: roundBam(clampNum(item.costPerUnitBam, 0, 100000)),
        supplier: clampStr(item.supplier, 120),
      };
      if (mode === 'demo') {
        persistDemoState((prev) => ({
          ...prev,
          inventory: isNew
            ? [...prev.inventory, clean]
            : prev.inventory.map((i) => (i.id === clean.id ? clean : i)),
        }));
        return;
      }
      try {
        await setDoc(doc(db, 'inventory', clean.id), {
          ...clean,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `inventory/${clean.id}`);
      }
    },
    [mode, persistDemoState]
  );

  const recordInventoryMovement = useCallback(
    async (
      inventoryId: string,
      type: InventoryMovementType,
      quantityDelta: number,
      reason: string,
      orderId = ''
    ) => {
      const item = activeInventory.find((i) => i.id === inventoryId);
      if (!item) return;

      const signedDelta =
        type === 'consumed' ? -Math.abs(quantityDelta) : type === 'incoming' ? Math.abs(quantityDelta) : quantityDelta;
      const nextStock = roundBam(Math.max(0, item.currentStock + signedDelta));
      const movId = createEntityId('mov');
      const mov: InventoryMovement = {
        id: movId,
        inventoryId,
        itemName: getInventoryName(item, language),
        type,
        quantityDelta: roundBam(signedDelta),
        reason: clampStr(reason, 200),
        orderId,
        recordedByUid: currentUser.uid,
        occurredAtMs: Date.now(),
        isDemo: mode === 'demo',
      };

      if (mode === 'demo') {
        persistDemoState((prev) => ({
          ...prev,
          inventory: prev.inventory.map((i) =>
            i.id === inventoryId ? { ...i, currentStock: nextStock } : i
          ),
          inventoryMovements: [mov, ...prev.inventoryMovements],
        }));
        return;
      }

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'inventory', inventoryId), {
          currentStock: nextStock,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'inventoryMovements', movId), {
          ...mov,
          createdAt: serverTimestamp(),
        });
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `inventoryMovements/${movId}`);
      }
    },
    [activeInventory, currentUser.uid, mode, language, persistDemoState]
  );

  const updateTableStatus = useCallback(
    async (tableId: string, status: DiningTable['status'], activeOrderId = '') => {
      if (mode === 'demo') {
        persistDemoState((prev) => ({
          ...prev,
          tables: prev.tables.map((t) =>
            t.id === tableId ? { ...t, status, activeOrderId } : t
          ),
        }));
        return;
      }
      try {
        await updateDoc(doc(db, 'tables', tableId), {
          status,
          activeOrderId,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `tables/${tableId}`);
      }
    },
    [mode, persistDemoState]
  );

  const updateRestaurantSettings = useCallback(
    async (settings: Partial<Restaurant>) => {
      if (mode === 'demo') {
        persistDemoState((prev) => ({
          ...prev,
          restaurant: { ...prev.restaurant, ...settings },
        }));
        return;
      }
      try {
        const current = cloudRestaurant ?? DEMO_RESTAURANT;
        await setDoc(doc(db, 'restaurants', current.id), {
          ...current,
          ...settings,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, 'restaurants');
      }
    },
    [mode, cloudRestaurant, persistDemoState]
  );

  const updateUserRole = useCallback(
    async (uid: string, role: UserRole, isStudentVerified: boolean) => {
      if (mode === 'demo') {
        persistDemoState((prev) => ({
          ...prev,
          users: prev.users.map((u) =>
            u.uid === uid ? { ...u, role, isStudentVerified } : u
          ),
        }));
        return;
      }
      try {
        await updateDoc(doc(db, 'users', uid), {
          role,
          isStudentVerified,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    },
    [mode, persistDemoState]
  );

  const markNotificationRead = useCallback(
    async (id: string) => {
      if (mode === 'demo') {
        persistDemoState((prev) => ({
          ...prev,
          notifications: prev.notifications.map((n) =>
            n.id === id ? { ...n, isRead: true } : n
          ),
        }));
        return;
      }
      try {
        await updateDoc(doc(db, 'notifications', id), { isRead: true });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
      }
    },
    [mode, persistDemoState]
  );

  const saveReportSnapshot = useCallback(
    async (
      report: Omit<FinancialReport, 'id' | 'generatedByUid' | 'createdAt' | 'createdAtMs'>
    ) => {
      const repId = createEntityId('rep');
      const full: FinancialReport = {
        ...report,
        id: repId,
        generatedByUid: currentUser.uid,
        createdAtMs: Date.now(),
      };
      if (mode === 'demo') {
        persistDemoState((prev) => ({ ...prev, reports: [full, ...prev.reports] }));
        return;
      }
      try {
        const { createdAtMs: _, ...firestorePayload } = full;
        await setDoc(doc(db, 'reports', repId), {
          ...firestorePayload,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `reports/${repId}`);
      }
    },
    [currentUser.uid, mode, persistDemoState]
  );

  const value: AppContextValue = {
    mode,
    authReady,
    firebaseUser,
    currentUser,
    activeRole,
    actualRole,
    language,
    isStudentMode,
    isLoadingData,
    hasSeededCloud,
    soundEnabled,
    queuedOpsCount: offlineQueue.length,
    toastMessage,

    restaurant: mode === 'cloud' ? cloudRestaurant ?? DEMO_RESTAURANT : demoState.restaurant,
    tables: mode === 'cloud' ? cloudTables : demoState.tables,
    categories: mode === 'cloud' ? cloudCategories : demoState.categories,
    menuItems: mode === 'cloud' ? cloudMenuItems : demoState.menuItems,
    orders: mode === 'cloud' ? cloudOrders : demoState.orders,
    transactions: mode === 'cloud' ? cloudTransactions : demoState.transactions,
    reservations: mode === 'cloud' ? cloudReservations : demoState.reservations,
    inventory: mode === 'cloud' ? cloudInventory : demoState.inventory,
    inventoryMovements: mode === 'cloud' ? cloudMovements : demoState.inventoryMovements,
    reviews: mode === 'cloud' ? cloudReviews : demoState.reviews,
    complaints: mode === 'cloud' ? cloudComplaints : demoState.complaints,
    notifications: mode === 'cloud' ? cloudNotifications : demoState.notifications,
    reports: mode === 'cloud' ? cloudReports : demoState.reports,
    users: mode === 'cloud' ? cloudUsers : demoState.users,

    cart,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    clearCart,

    setLanguage,
    setIsStudentMode,
    setSoundEnabled,
    switchDemoRole,
    previewRoleAsOwner,
    loginWithGoogle,
    logout,
    resetDemoData,
    seedDemoToCloud,
    showToast,

    placeOrder,
    updateOrderStatus,
    recordCashPayment,
    completeOnlinePayment,
    modifyOrderItems,
    createReservation,
    updateReservationStatus,
    submitReview,
    replyToReview,
    submitComplaint,
    updateComplaintStatus,
    saveMenuItem,
    deleteMenuItem,
    saveCategory,
    saveInventoryItem,
    recordInventoryMovement,
    updateTableStatus,
    updateRestaurantSettings,
    updateUserRole,
    markNotificationRead,
    saveReportSnapshot,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
