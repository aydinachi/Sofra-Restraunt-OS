export type Language = 'bs' | 'en' | 'de';

export type UserRole = 'customer' | 'waiter' | 'chef' | 'owner' | 'accountant';

export type OrderStatus =
  | 'new'
  | 'accepted'
  | 'preparing'
  | 'ready'
  | 'served'
  | 'completed'
  | 'cancelled';

export type PaymentStatus = 'pending' | 'completed' | 'failed' | 'refunded';

export type PaymentMethod = 'cash' | 'online_card';

export type PaymentProvider = 'cash_register' | 'demo_card_gateway' | 'stripe';

export type OrderType = 'dine_in' | 'takeaway';

export type TableStatus = 'available' | 'occupied' | 'reserved';

export type ReservationStatus = 'pending' | 'confirmed' | 'seated' | 'completed' | 'cancelled';

export type InventoryUnit = 'kg' | 'g' | 'l' | 'ml' | 'pcs';

export type InventoryMovementType = 'incoming' | 'consumed' | 'adjustment';

export type ComplaintCategory =
  | 'food_quality'
  | 'wait_time'
  | 'wrong_order'
  | 'service'
  | 'billing'
  | 'other';

export type ComplaintStatus = 'open' | 'in_review' | 'resolved';

export type NotificationType =
  | 'order_new'
  | 'order_ready'
  | 'low_stock'
  | 'complaint'
  | 'reservation';

export type AllergenCode =
  | 'gluten'
  | 'dairy'
  | 'nuts'
  | 'eggs'
  | 'soy'
  | 'sesame'
  | 'celery';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  isStudentVerified: boolean;
  preferredLang: Language;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Restaurant {
  id: string;
  name: string;
  address: string;
  phone: string;
  currency: 'BAM';
  studentDiscountPercent: number;
  taxRatePercent: number;
  paymentProviderMode: 'demo' | 'stripe_configured';
  updatedAt?: unknown;
}

export interface DiningTable {
  id: string;
  number: number;
  label: string;
  capacity: number;
  zone: string;
  status: TableStatus;
  activeOrderId: string;
  updatedAt?: unknown;
}

export interface MenuCategory {
  id: string;
  nameBs: string;
  nameEn: string;
  nameDe: string;
  sortOrder: number;
  isActive: boolean;
  updatedAt?: unknown;
}

export interface MenuIngredientRef {
  inventoryId: string;
  name: string;
  quantityNeeded: number;
}

export interface MenuItem {
  id: string;
  categoryId: string;
  nameBs: string;
  nameEn: string;
  nameDe: string;
  descriptionBs: string;
  descriptionEn: string;
  descriptionDe: string;
  priceBam: number;
  discountPercent: number;
  isStudentMenu: boolean;
  studentPriceBam: number;
  imageUrl: string;
  allergens: AllergenCode[];
  ingredients: MenuIngredientRef[];
  prepMinutesEstimate: number;
  isAvailable: boolean;
  isDemo: boolean;
  updatedAt?: unknown;
}

export interface OrderItem {
  menuItemId: string;
  nameBs: string;
  nameEn: string;
  nameDe: string;
  quantity: number;
  unitPriceBam: number;
  originalPriceBam: number;
  isStudentPrice: boolean;
  notes: string;
  allergies: string[];
}

export interface OrderStatusEvent {
  status: OrderStatus;
  atMs: number;
  byUid: string;
  byName: string;
  byRole: UserRole;
  note: string;
}

export interface Order {
  id: string;
  orderCode: string;
  restaurantId: string;
  customerId: string;
  customerName: string;
  waiterId: string;
  tableId: string;
  tableNumber: number;
  orderType: OrderType;
  items: OrderItem[];
  allergiesSummary: string;
  specialInstructions: string;
  subtotalBam: number;
  discountBam: number;
  totalBam: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  estimatedPrepMinutes: number;
  statusHistory: OrderStatusEvent[];
  occurredAtMs: number;
  isDemo: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Transaction {
  id: string;
  orderId: string;
  orderCode: string;
  customerId: string;
  amountBam: number;
  currency: 'BAM';
  paymentMethod: PaymentMethod;
  status: PaymentStatus;
  provider: PaymentProvider;
  referenceCode: string;
  recordedByUid: string;
  occurredAtMs: number;
  isDemo: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Reservation {
  id: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  partySize: number;
  tableId: string;
  tableNumber: number;
  date: string; // YYYY-MM-DD
  timeSlot: string; // HH:mm
  status: ReservationStatus;
  notes: string;
  isDemo: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InventoryItem {
  id: string;
  nameBs: string;
  nameEn: string;
  nameDe: string;
  unit: InventoryUnit;
  currentStock: number;
  minThreshold: number;
  costPerUnitBam: number;
  supplier: string;
  isDemo: boolean;
  updatedAt?: unknown;
}

export interface InventoryMovement {
  id: string;
  inventoryId: string;
  itemName: string;
  type: InventoryMovementType;
  quantityDelta: number;
  reason: string;
  orderId: string;
  recordedByUid: string;
  occurredAtMs: number;
  isDemo: boolean;
  createdAt?: unknown;
}

export interface Review {
  id: string;
  orderId: string;
  orderCode: string;
  customerId: string;
  customerName: string;
  rating: number;
  comment: string;
  ownerReply: string;
  occurredAtMs: number;
  isDemo: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Complaint {
  id: string;
  orderId: string;
  orderCode: string;
  customerId: string;
  customerName: string;
  category: ComplaintCategory;
  subject: string;
  description: string;
  status: ComplaintStatus;
  ownerResponse: string;
  occurredAtMs: number;
  isDemo: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AppNotification {
  id: string;
  targetRole: UserRole;
  targetUserId: string;
  orderId: string;
  orderCode: string;
  title: string;
  message: string;
  type: NotificationType;
  isRead: boolean;
  createdByUid: string;
  occurredAtMs: number;
  createdAt?: unknown;
}

export interface FinancialReport {
  id: string;
  periodType: 'daily' | 'weekly' | 'monthly' | 'custom';
  startDate: string;
  endDate: string;
  totalRevenueBam: number;
  cashRevenueBam: number;
  cardRevenueBam: number;
  transactionCount: number;
  orderCount: number;
  generatedByUid: string;
  createdAtMs?: number;
  createdAt?: unknown;
}

export interface CartItem {
  menuItem: MenuItem;
  quantity: number;
  useStudentPrice: boolean;
  notes: string;
  allergies: string[];
}
