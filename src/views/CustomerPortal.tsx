import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  CreditCard,
  GraduationCap,
  MapPin,
  MessageSquarePlus,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Star,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { HERO_IMAGE } from '../data/demoData';
import {
  getAllergenLabel,
  getCategoryName,
  getComplaintCategoryLabel,
  getComplaintStatusLabel,
  getDishDescription,
  getDishName,
  getTableZoneLabel,
  t,
  tf,
} from '../i18n/translations';
import { formatBam, roundBam } from '../lib/validation';
import { processPaymentAbstraction } from '../services/paymentService';
import {
  AllergenCode,
  ComplaintCategory,
  MenuItem,
  Order,
  OrderItem,
  OrderType,
  PaymentMethod,
} from '../types/models';
import { DishMedia } from '../components/DishMedia';
import {
  OrderStatusBadge,
  PaymentStatusBadge,
  ReservationStatusBadge,
} from '../components/StatusBadge';

interface CustomerPortalProps {
  activeTab: string;
  onSelectTab: (tab: string) => void;
}

const ALLERGEN_OPTIONS: AllergenCode[] = [
  'gluten',
  'dairy',
  'nuts',
  'eggs',
  'soy',
  'sesame',
  'celery',
];

export const CustomerPortal: React.FC<CustomerPortalProps> = ({ activeTab, onSelectTab }) => {
  const {
    language,
    restaurant,
    tables,
    categories,
    menuItems,
    orders,
    reservations,
    reviews,
    complaints,
    currentUser,
    isStudentMode,
    setIsStudentMode,
    cart,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    placeOrder,
    completeOnlinePayment,
    createReservation,
    updateReservationStatus,
    submitReview,
    submitComplaint,
    showToast,
  } = useApp();

  // Menu filter state
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [studentOnlyFilter, setStudentOnlyFilter] = useState<boolean>(false);

  // Dish customization modal
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [customQty, setCustomQty] = useState<number>(1);
  const [customNotes, setCustomNotes] = useState<string>('');
  const [customAllergies, setCustomAllergies] = useState<string[]>([]);

  // Cart drawer & checkout state
  const [cartOpen, setCartOpen] = useState<boolean>(false);
  const [orderType, setOrderType] = useState<OrderType>('dine_in');
  const [selectedTableId, setSelectedTableId] = useState<string>(tables[0]?.id || 'tbl_1');
  const [guestName, setGuestName] = useState<string>(currentUser.displayName);
  const [orderAllergies, setOrderAllergies] = useState<string>('');
  const [orderInstructions, setOrderInstructions] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('online_card');
  const [isSubmittingOrder, setIsSubmittingOrder] = useState<boolean>(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // Reservation form state
  const [resName, setResName] = useState<string>(currentUser.displayName);
  const [resPhone, setResPhone] = useState<string>('');
  const [resPartySize, setResPartySize] = useState<number>(2);
  const [resDate, setResDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [resTime, setResTime] = useState<string>('19:00');
  const [resTableId, setResTableId] = useState<string>(tables[3]?.id || tables[0]?.id || '');
  const [resNotes, setResNotes] = useState<string>('');
  const [resSubmitting, setResSubmitting] = useState<boolean>(false);

  // Review & Complaint modal state
  const [reviewOrderTarget, setReviewOrderTarget] = useState<Order | null>(null);
  const [ratingValue, setRatingValue] = useState<number>(5);
  const [ratingComment, setRatingComment] = useState<string>('');

  const [complaintOrderTarget, setComplaintOrderTarget] = useState<Order | null>(null);
  const [cmpCategory, setCmpCategory] = useState<ComplaintCategory>('food_quality');
  const [cmpSubject, setCmpSubject] = useState<string>('');
  const [cmpDesc, setCmpDesc] = useState<string>('');

  const filteredMenu = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      if (!item.isAvailable) return false;
      if (studentOnlyFilter && !item.isStudentMenu) return false;
      if (selectedCategory !== 'all' && item.categoryId !== selectedCategory) return false;
      if (!q) return true;
      const haystack = `${item.nameBs} ${item.nameEn} ${item.nameDe} ${item.descriptionBs} ${item.descriptionEn} ${item.descriptionDe} ${item.allergens.join(' ')}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [menuItems, selectedCategory, searchQuery, studentOnlyFilter]);

  const cartTotals = useMemo(() => {
    let subtotal = 0;
    let total = 0;
    let count = 0;
    for (const c of cart) {
      const unit = c.useStudentPrice ? c.menuItem.studentPriceBam : c.menuItem.priceBam;
      subtotal += c.menuItem.priceBam * c.quantity;
      total += unit * c.quantity;
      count += c.quantity;
    }
    return {
      subtotal: roundBam(subtotal),
      total: roundBam(total),
      savings: roundBam(Math.max(0, subtotal - total)),
      count,
    };
  }, [cart]);

  const myOrders = useMemo(
    () =>
      orders
        .filter((o) => o.customerId === currentUser.uid)
        .sort((a, b) => b.occurredAtMs - a.occurredAtMs),
    [orders, currentUser.uid]
  );

  const activeTrackingOrders = myOrders.filter(
    (o) => !['completed', 'cancelled'].includes(o.status)
  );
  const pastOrders = myOrders.filter((o) =>
    ['completed', 'cancelled'].includes(o.status)
  );

  const myReservations = useMemo(
    () => reservations.filter((r) => r.customerId === currentUser.uid),
    [reservations, currentUser.uid]
  );

  const myComplaints = useMemo(
    () => complaints.filter((c) => c.customerId === currentUser.uid),
    [complaints, currentUser.uid]
  );

  const selectedResTable = tables.find((tbl) => tbl.id === resTableId);

  const openCustomize = (item: MenuItem) => {
    setCustomizingItem(item);
    setCustomQty(1);
    setCustomNotes('');
    setCustomAllergies([]);
  };

  const handleConfirmCustomize = () => {
    if (!customizingItem) return;
    addToCart(
      customizingItem,
      customQty,
      isStudentMode || customizingItem.isStudentMenu,
      customNotes,
      customAllergies
    );
    showToast(`${getDishName(customizingItem, language)} ${t(language, 'toastAddedToCart')}`);
    setCustomizingItem(null);
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0 || isSubmittingOrder) return;
    setCheckoutError(null);
    setIsSubmittingOrder(true);

    try {
      const selectedTable = tables.find((tbl) => tbl.id === selectedTableId);
      const orderItems: OrderItem[] = cart.map((c) => ({
        menuItemId: c.menuItem.id,
        nameBs: c.menuItem.nameBs,
        nameEn: c.menuItem.nameEn,
        nameDe: c.menuItem.nameDe,
        quantity: c.quantity,
        unitPriceBam: c.useStudentPrice ? c.menuItem.studentPriceBam : c.menuItem.priceBam,
        originalPriceBam: c.menuItem.priceBam,
        isStudentPrice: c.useStudentPrice,
        notes: c.notes,
        allergies: c.allergies,
      }));

      const mergedAllergies = Array.from(
        new Set([
          ...cart.flatMap((c) => c.allergies),
          ...(orderAllergies ? [orderAllergies] : []),
        ])
      ).join(', ');

      const tempOrderCode = `ORD-${Math.floor(1000 + Math.random() * 8999)}`;
      const paymentRes = await processPaymentAbstraction({
        orderId: 'pending',
        orderCode: tempOrderCode,
        amountBam: cartTotals.total,
        paymentMethod,
        providerMode: restaurant.paymentProviderMode,
      });

      if (paymentRes.status === 'failed') {
        setCheckoutError(paymentRes.message);
        setIsSubmittingOrder(false);
        return;
      }

      const created = await placeOrder({
        customerName: guestName || currentUser.displayName,
        orderType,
        tableId: orderType === 'dine_in' ? selectedTable?.id || 'tbl_1' : '',
        tableNumber: orderType === 'dine_in' ? selectedTable?.number || 1 : 0,
        items: orderItems,
        allergiesSummary: mergedAllergies,
        specialInstructions: orderInstructions,
        paymentMethod,
        paymentStatus: paymentRes.status,
        paymentProvider: paymentRes.provider,
        referenceCode: paymentRes.referenceCode,
      });

      clearCart();
      setCartOpen(false);
      setOrderAllergies('');
      setOrderInstructions('');
      showToast(tf(language, 'toastOrderSentKitchen', { code: created.orderCode }));
      onSelectTab('orders');
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : t(language, 'toastUnablePlaceOrder'));
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  const handlePayPendingOnline = async (order: Order) => {
    const res = await processPaymentAbstraction({
      orderId: order.id,
      orderCode: order.orderCode,
      amountBam: order.totalBam,
      paymentMethod: 'online_card',
      providerMode: restaurant.paymentProviderMode,
    });
    if (res.status === 'completed') {
      await completeOnlinePayment(order.id, res.referenceCode, res.provider);
      showToast(
        tf(language, 'toastPaidVia', { code: order.orderCode, provider: res.provider })
      );
    }
  };

  const handleSubmitReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    setResSubmitting(true);
    try {
      const tbl = tables.find((x) => x.id === resTableId);
      await createReservation({
        customerName: resName,
        customerPhone: resPhone,
        partySize: resPartySize,
        tableId: tbl?.id || '',
        tableNumber: tbl?.number || 0,
        date: resDate,
        timeSlot: resTime,
        notes: resNotes,
      });
      setResNotes('');
      showToast(t(language, 'toastReservationSubmitted'));
    } finally {
      setResSubmitting(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewOrderTarget) return;
    await submitReview(
      reviewOrderTarget.id,
      reviewOrderTarget.orderCode,
      ratingValue,
      ratingComment
    );
    setReviewOrderTarget(null);
    setRatingComment('');
    showToast(t(language, 'toastReviewSubmitted'));
  };

  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complaintOrderTarget) return;
    await submitComplaint(
      complaintOrderTarget.id,
      complaintOrderTarget.orderCode,
      cmpCategory,
      cmpSubject,
      cmpDesc
    );
    setComplaintOrderTarget(null);
    setCmpSubject('');
    setCmpDesc('');
    showToast(t(language, 'toastComplaintSubmitted'));
  };

  return (
    <div className="space-y-6">
      {/* MENU VIEW */}
      {activeTab === 'menu' && (
        <div className={cartTotals.count > 0 ? 'space-y-5 pb-16 sm:pb-0' : 'space-y-5'}>
          {/* Hero Split / Showcase */}
          <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 text-white min-h-[168px] sm:min-h-[240px] flex flex-col justify-end">
            <img
              src={HERO_IMAGE}
              alt={restaurant.name}
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-950/55 to-slate-950/20" />
            <div className="relative z-10 p-4 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
              <div className="max-w-xl min-w-0">
                <p className="text-xs font-medium text-emerald-300 flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{restaurant.address}</span>
                </p>
                <h1 className="mt-1 font-display text-xl sm:text-3xl font-bold tracking-tight text-balance">
                  {restaurant.name}
                </h1>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsStudentMode(!isStudentMode)}
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors min-h-[44px] cursor-pointer max-w-full ${
                    isStudentMode
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-white/15 text-white hover:bg-white/25 backdrop-blur-sm'
                  }`}
                >
                  <GraduationCap className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    {isStudentMode
                      ? t(language, 'studentModeActive')
                      : t(language, 'studentToggleHint')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setCartOpen(true)}
                  className="hidden sm:inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold text-slate-900 hover:bg-slate-100 transition-colors min-h-[44px] cursor-pointer whitespace-nowrap"
                >
                  <ShoppingBag className="h-4 w-4 text-emerald-800" />
                  <span>
                    {t(language, 'cart')} ({cartTotals.count})
                  </span>
                  {cartTotals.count > 0 && (
                    <span className="font-mono tabular-nums text-emerald-800">
                      · {formatBam(cartTotals.total)}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </section>

          {/* Search & Category Filter Controls */}
          <section className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3">
              <div className="relative flex-1 min-w-0">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t(language, 'searchMenuPlaceholder')}
                  className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none min-h-[44px]"
                />
              </div>
              <button
                type="button"
                onClick={() => setStudentOnlyFilter((v) => !v)}
                className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors min-h-[44px] cursor-pointer whitespace-nowrap shrink-0 ${
                  studentOnlyFilter
                    ? 'border-emerald-700 bg-emerald-800 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <GraduationCap className="h-4 w-4" />
                <span>{t(language, 'studentMenuOnly')}</span>
              </button>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0 pb-1">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[42px] cursor-pointer ${
                  selectedCategory === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                }`}
              >
                {t(language, 'allCategories')}
              </button>
              {categories
                .filter((c) => c.isActive)
                .sort((a, b) => a.sortOrder - b.sortOrder)
                .map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[42px] cursor-pointer ${
                      selectedCategory === cat.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {getCategoryName(cat, language)}
                  </button>
                ))}
            </div>
          </section>

          {/* Menu Grid */}
          {filteredMenu.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
              <Utensils className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-3 text-sm font-medium text-slate-700">
                {t(language, 'noDishesMatch')}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('all');
                  setSearchQuery('');
                  setStudentOnlyFilter(false);
                }}
                className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                {t(language, 'clearFilters')}
              </button>
            </div>
          ) : (
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              {filteredMenu.map((item) => {
                const name = getDishName(item, language);
                const desc = getDishDescription(item, language);
                const showDiscount =
                  (isStudentMode && item.studentPriceBam < item.priceBam) ||
                  (item.isStudentMenu && item.discountPercent > 0);
                const effectivePrice = showDiscount ? item.studentPriceBam : item.priceBam;
                const savingsPct = Math.round(
                  ((item.priceBam - effectivePrice) / Math.max(0.01, item.priceBam)) * 100
                );

                return (
                  <article
                    key={item.id}
                    className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white transition-shadow hover:shadow-sm"
                  >
                    <div className="flex flex-row sm:flex-col gap-3 sm:gap-0 p-3 sm:p-0">
                      <DishMedia
                        item={item}
                        title={name}
                        className="h-24 w-24 sm:h-44 sm:w-full shrink-0 rounded-xl sm:rounded-none"
                      />
                      <div className="flex-1 min-w-0 sm:p-4">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-display text-sm sm:text-base font-semibold text-slate-900 leading-snug">
                            {name}
                          </h3>
                          <span className="font-mono text-[11px] sm:text-xs text-slate-500 tabular-nums shrink-0">
                            {item.prepMinutesEstimate} {t(language, 'minutes')}
                          </span>
                        </div>

                        <p className="mt-1 text-xs text-slate-600 leading-relaxed line-clamp-2">
                          {desc}
                        </p>

                        {/* Clean unboxed metadata for allergens & student savings */}
                        <div className="mt-2 sm:mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
                          {item.isStudentMenu && (
                            <span className="font-semibold text-emerald-800">
                              {t(language, 'studentMenuOnly')} (-{savingsPct}%)
                            </span>
                          )}
                          {item.isStudentMenu && item.allergens.length > 0 && (
                            <span aria-hidden="true">·</span>
                          )}
                          {item.allergens.length > 0 && (
                            <span className="truncate max-w-full">
                              {t(language, 'allergensLabel')}:{' '}
                              {item.allergens.map((a) => getAllergenLabel(a, language)).join(', ')}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 sm:px-4 py-2.5 sm:py-3">
                      <div className="flex items-baseline gap-1.5 min-w-0">
                        <span className="font-mono text-sm sm:text-base font-bold text-slate-900 tabular-nums">
                          {formatBam(effectivePrice)}
                        </span>
                        {showDiscount && (
                          <span className="font-mono text-xs text-slate-400 line-through tabular-nums">
                            {formatBam(item.priceBam)}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openCustomize(item)}
                          className="rounded-xl border border-slate-200 bg-white px-2.5 sm:px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[42px] cursor-pointer whitespace-nowrap"
                        >
                          {t(language, 'customizeDish')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            addToCart(item, 1, showDiscount, '', []);
                            showToast(`${name} ${t(language, 'toastAddedToCart')}`);
                          }}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-800 px-3 sm:px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-900 min-h-[42px] cursor-pointer whitespace-nowrap"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>{t(language, 'addToCart')}</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>
          )}

          {/* Sticky Mobile Floating Cart Bar */}
          {cartTotals.count > 0 && (
            <div className="fixed bottom-[calc(4.35rem+env(safe-area-inset-bottom,0px))] inset-x-3 z-20 sm:hidden">
              <button
                type="button"
                onClick={() => setCartOpen(true)}
                className="w-full flex items-center justify-between rounded-2xl bg-emerald-800 px-4 py-3 text-sm font-semibold text-white shadow-xl min-h-[48px] cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <ShoppingBag className="h-4 w-4" />
                  <span>
                    {t(language, 'cart')} ({cartTotals.count})
                  </span>
                </span>
                <span className="font-mono font-bold tabular-nums">
                  {formatBam(cartTotals.total)}
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* LIVE ORDER TRACKING & HISTORY VIEW */}
      {activeTab === 'orders' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-slate-900">
              {t(language, 'trackOrder')}
            </h2>
            <button
              type="button"
              onClick={() => onSelectTab('menu')}
              className="rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 cursor-pointer"
            >
              + {t(language, 'nav_menu')}
            </button>
          </div>

          {activeTrackingOrders.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
              <Clock className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-2 text-sm text-slate-600">{t(language, 'noActiveOrders')}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {activeTrackingOrders.map((order) => {
                const steps: { key: Order['status']; label: string }[] = [
                  { key: 'new', label: t(language, 'status_new') },
                  { key: 'accepted', label: t(language, 'status_accepted') },
                  { key: 'preparing', label: t(language, 'status_preparing') },
                  { key: 'ready', label: t(language, 'status_ready') },
                  { key: 'served', label: t(language, 'status_served') },
                ];
                const currentIdx = Math.max(
                  0,
                  steps.findIndex((s) => s.key === order.status)
                );

                return (
                  <div
                    key={order.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                            {order.orderCode}
                          </span>
                          <span className="text-xs text-slate-500">
                            ·{' '}
                            {order.orderType === 'dine_in'
                              ? `${t(language, 'tableLabel')} ${order.tableNumber}`
                              : t(language, 'takeaway')}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {new Date(order.occurredAtMs).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <OrderStatusBadge status={order.status} lang={language} />
                        <PaymentStatusBadge status={order.paymentStatus} lang={language} />
                      </div>
                    </div>

                    {/* Kitchen ETA Banner */}
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-600">
                        {t(language, 'estimatedTime')}
                      </span>
                      <span className="font-mono text-sm font-bold text-emerald-800 tabular-nums">
                        {order.estimatedPrepMinutes > 0
                          ? `~${order.estimatedPrepMinutes} ${t(language, 'minutes')}`
                          : t(language, 'awaitingKitchenEta')}
                      </span>
                    </div>

                    {/* 5-Stage Progress Stepper */}
                    <div className="grid grid-cols-5 gap-1">
                      {steps.map((st, idx) => {
                        const reached = idx <= currentIdx;
                        return (
                          <div key={st.key} className="flex flex-col gap-1.5 min-w-0">
                            <div
                              className={`h-1.5 rounded-full ${
                                reached ? 'bg-emerald-700' : 'bg-slate-200'
                              }`}
                            />
                            <span
                              className={`text-[10px] font-medium truncate ${
                                reached ? 'text-slate-900' : 'text-slate-400'
                              }`}
                            >
                              {st.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Items */}
                    <ul className="divide-y divide-slate-100 text-xs">
                      {order.items.map((it, idx) => (
                        <li key={idx} className="py-1.5 flex justify-between gap-2">
                          <span className="text-slate-800">
                            <span className="font-mono font-semibold tabular-nums">
                              {it.quantity}×
                            </span>{' '}
                            {getDishName(it, language)}
                            {it.notes && (
                              <span className="text-slate-500"> ({it.notes})</span>
                            )}
                          </span>
                          <span className="font-mono tabular-nums text-slate-700 shrink-0">
                            {formatBam(it.unitPriceBam * it.quantity)}
                          </span>
                        </li>
                      ))}
                    </ul>

                    {order.allergiesSummary && (
                      <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span>{order.allergiesSummary}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                      <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                        {t(language, 'total')}: {formatBam(order.totalBam)}
                      </span>
                      {order.paymentStatus === 'pending' && (
                        <button
                          type="button"
                          onClick={() => handlePayPendingOnline(order)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                        >
                          <CreditCard className="h-3.5 w-3.5" />
                          <span>{t(language, 'confirmAndPay')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Previous Orders */}
          <section className="space-y-3">
            <h3 className="font-display text-lg font-bold text-slate-900">
              {t(language, 'orderHistory')}
            </h3>
            {pastOrders.length === 0 ? (
              <p className="text-sm text-slate-500">{t(language, 'noCompletedOrders')}</p>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
                {pastOrders.map((order) => (
                  <div
                    key={order.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                          {order.orderCode}
                        </span>
                        <OrderStatusBadge status={order.status} lang={language} />
                        <PaymentStatusBadge status={order.paymentStatus} lang={language} />
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {new Date(order.occurredAtMs).toLocaleDateString()} ·{' '}
                        {order.items
                          .map((i) => `${i.quantity}× ${getDishName(i, language)}`)
                          .join(', ')}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <span className="font-mono text-sm font-bold text-slate-900 tabular-nums mr-1">
                        {formatBam(order.totalBam)}
                      </span>
                      {reviews.some((rev) => rev.orderId === order.id) ? (
                        <span className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 min-h-[40px]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>{t(language, 'ratedBadge')}</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setReviewOrderTarget(order);
                            setRatingValue(5);
                            setRatingComment('');
                          }}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[40px] cursor-pointer"
                        >
                          <Star className="h-3.5 w-3.5 text-amber-500" />
                          <span>{t(language, 'rateOrder')}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setComplaintOrderTarget(order);
                          setCmpSubject('');
                          setCmpDesc('');
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[40px] cursor-pointer"
                      >
                        <MessageSquarePlus className="h-3.5 w-3.5 text-rose-600" />
                        <span>{t(language, 'fileComplaint')}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* RESERVATIONS VIEW */}
      {activeTab === 'reservations' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSubmitReservation}
            className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 space-y-4 h-fit"
          >
            <div className="flex items-center gap-2">
              <CalendarClock className="h-5 w-5 text-emerald-800" />
              <h2 className="font-display text-lg font-bold text-slate-900">
                {t(language, 'reserveTable')}
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {t(language, 'guestName')}
                </label>
                <input
                  type="text"
                  required
                  value={resName}
                  onChange={(e) => setResName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm min-h-[44px]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {t(language, 'phone')}
                </label>
                <input
                  type="tel"
                  required
                  value={resPhone}
                  onChange={(e) => setResPhone(e.target.value)}
                  placeholder="+387 61 234 567"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm min-h-[44px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="min-w-0">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {t(language, 'partySize')}
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  required
                  value={resPartySize}
                  onChange={(e) => {
                    const nextSize = Number(e.target.value);
                    setResPartySize(nextSize);
                    const fit = tables.find((tbl) => tbl.capacity >= nextSize);
                    if (fit && (!selectedResTable || selectedResTable.capacity < nextSize)) {
                      setResTableId(fit.id);
                    }
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums min-h-[44px]"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {t(language, 'time')}
                </label>
                <input
                  type="time"
                  required
                  value={resTime}
                  onChange={(e) => setResTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-sm min-h-[44px]"
                />
              </div>
              <div className="col-span-2 sm:col-span-1 min-w-0">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {t(language, 'date')}
                </label>
                <input
                  type="date"
                  required
                  value={resDate}
                  onChange={(e) => setResDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-sm min-h-[44px]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t(language, 'selectTable')}
              </label>
              <select
                value={resTableId}
                onChange={(e) => setResTableId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm min-h-[44px]"
              >
                {tables.map((tbl) => (
                  <option key={tbl.id} value={tbl.id}>
                    {tbl.label} ({getTableZoneLabel(tbl.zone, language)} · {tbl.capacity}{' '}
                    {t(language, 'seatsLabel')})
                  </option>
                ))}
              </select>
              {selectedResTable && selectedResTable.capacity < resPartySize && (
                <p className="mt-1.5 text-xs font-medium text-amber-700">
                  {tf(language, 'tableCapacityWarning', {
                    seats: selectedResTable.capacity,
                    party: resPartySize,
                  })}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t(language, 'notes')}
              </label>
              <textarea
                rows={2}
                value={resNotes}
                onChange={(e) => setResNotes(e.target.value)}
                placeholder={t(language, 'resNotesPlaceholder')}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={resSubmitting}
              className="w-full rounded-xl bg-emerald-800 py-3 text-sm font-semibold text-white hover:bg-emerald-900 transition-colors min-h-[44px] cursor-pointer disabled:opacity-50"
            >
              {t(language, 'submitReservation')}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            <h3 className="font-display text-lg font-bold text-slate-900">
              {t(language, 'myReservationsTitle')}
            </h3>
            {myReservations.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                {t(language, 'noReservationsFound')}
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
                {myReservations.map((r) => (
                  <div
                    key={r.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-slate-900">
                          {r.customerName}
                        </span>
                        <ReservationStatusBadge status={r.status} lang={language} />
                      </div>
                      <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                        {r.date} · {r.timeSlot} · {r.partySize} {t(language, 'guestsLabel')}
                        {r.tableNumber > 0 ? ` · ${t(language, 'tableLabel')} ${r.tableNumber}` : ''}
                      </p>
                      {r.notes && (
                        <p className="mt-1 text-xs text-slate-600">{r.notes}</p>
                      )}
                    </div>
                    {(r.status === 'pending' || r.status === 'confirmed') && (
                      <button
                        type="button"
                        onClick={() => updateReservationStatus(r.id, 'cancelled')}
                        className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer self-start sm:self-center"
                      >
                        {t(language, 'cancel')}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* REVIEWS & COMPLAINTS VIEW */}
      {activeTab === 'feedback' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="space-y-3">
            <h2 className="font-display text-lg font-bold text-slate-900">
              {t(language, 'customerReviewsCount')} ({reviews.length})
            </h2>
            <div className="space-y-3">
              {reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">
                      {rev.customerName}
                    </span>
                    <span className="font-mono text-xs text-amber-600 font-bold tabular-nums">
                      {'★'.repeat(rev.rating)}
                      {'☆'.repeat(5 - rev.rating)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 font-mono">{rev.orderCode}</p>
                  <p className="text-sm text-slate-700">{rev.comment}</p>
                  {rev.ownerReply && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700">
                      <span className="font-semibold text-emerald-800">
                        {t(language, 'ownerReplyLabel')}{' '}
                      </span>
                      {rev.ownerReply}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg font-bold text-slate-900">
              {t(language, 'supportTicketsTitle')}
            </h2>
            {myComplaints.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
                {t(language, 'noComplaintsYet')}
              </div>
            ) : (
              <div className="space-y-3">
                {myComplaints.map((cmp) => (
                  <div
                    key={cmp.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        {cmp.subject}
                      </span>
                      <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700">
                        {getComplaintStatusLabel(cmp.status, language)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      {cmp.orderCode} · {getComplaintCategoryLabel(cmp.category, language)}
                    </p>
                    <p className="text-sm text-slate-700">{cmp.description}</p>
                    {cmp.ownerResponse && (
                      <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-950">
                        <span className="font-semibold">
                          {t(language, 'managementResponseLabel')}{' '}
                        </span>
                        {cmp.ownerResponse}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* CUSTOMIZE DISH MODAL */}
      {customizingItem && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 p-0 sm:p-4 backdrop-blur-xs">
          <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 pb-safe shadow-2xl max-h-[90dvh] overflow-y-auto">
            <div className="w-10 h-1 rounded-full bg-slate-200 mx-auto mb-3 sm:hidden" />
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <DishMedia
                  item={customizingItem}
                  title={getDishName(customizingItem, language)}
                  className="h-14 w-14 rounded-xl shrink-0"
                />
                <div className="min-w-0">
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    {getDishName(customizingItem, language)}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {getDishDescription(customizingItem, language)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCustomizingItem(null)}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  {t(language, 'myAllergiesLabel')}
                </label>
                <div className="flex flex-wrap gap-2">
                  {ALLERGEN_OPTIONS.map((alg) => {
                    const active = customAllergies.includes(alg);
                    return (
                      <button
                        key={alg}
                        type="button"
                        onClick={() =>
                          setCustomAllergies((prev) =>
                            active ? prev.filter((x) => x !== alg) : [...prev, alg]
                          )
                        }
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors min-h-[38px] cursor-pointer ${
                          active
                            ? 'border-rose-600 bg-rose-50 text-rose-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {getAllergenLabel(alg, language)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {t(language, 'specialInstructions')}
                </label>
                <textarea
                  rows={2}
                  value={customNotes}
                  onChange={(e) => setCustomNotes(e.target.value)}
                  placeholder={t(language, 'specialInstructionsPlaceholder')}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCustomQty((q) => Math.max(1, q - 1))}
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-8 text-center font-mono text-base font-bold tabular-nums">
                    {customQty}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCustomQty((q) => Math.min(20, q + 1))}
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleConfirmCustomize}
                  className="rounded-xl bg-emerald-800 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-900 min-h-[44px] cursor-pointer"
                >
                  {t(language, 'addToCart')} ·{' '}
                  <span className="font-mono tabular-nums">
                    {formatBam(
                      (isStudentMode || customizingItem.isStudentMenu
                        ? customizingItem.studentPriceBam
                        : customizingItem.priceBam) * customQty
                    )}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CART & CHECKOUT DRAWER */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {t(language, 'cart')} ({cartTotals.count})
              </h3>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {cart.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                <ShoppingBag className="h-10 w-10 text-slate-300" />
                <p className="mt-3 text-sm font-semibold text-slate-900">
                  {t(language, 'cartEmpty')}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {t(language, 'cartEmptySub')}
                </p>
              </div>
            ) : (
              <form onSubmit={handleCheckout} className="flex-1 flex flex-col overflow-hidden">
                <div className="flex-1 overflow-y-auto p-5 space-y-5">
                  <ul className="divide-y divide-slate-100">
                    {cart.map((c, idx) => {
                      const unit = c.useStudentPrice
                        ? c.menuItem.studentPriceBam
                        : c.menuItem.priceBam;
                      return (
                        <li key={idx} className="py-3 flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900">
                              {getDishName(c.menuItem, language)}
                            </p>
                            {c.allergies.length > 0 && (
                              <p className="text-xs text-rose-700 font-medium">
                                {t(language, 'allergyColon')}{' '}
                                {c.allergies.map((a) => getAllergenLabel(a, language)).join(', ')}
                              </p>
                            )}
                            {c.notes && (
                              <p className="text-xs text-slate-500">{c.notes}</p>
                            )}
                            <div className="mt-2 flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => updateCartQuantity(idx, c.quantity - 1)}
                                className="h-8 w-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-700 cursor-pointer"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="font-mono text-xs font-bold w-5 text-center tabular-nums">
                                {c.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateCartQuantity(idx, c.quantity + 1)}
                                className="h-8 w-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-700 cursor-pointer"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeFromCart(idx)}
                                className="ml-2 text-slate-400 hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                          <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums shrink-0">
                            {formatBam(unit * c.quantity)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>

                  {/* Order Type & Table */}
                  <div className="space-y-3 border-t border-slate-200 pt-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        {t(language, 'orderType')}
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {(['dine_in', 'takeaway'] as OrderType[]).map((ot) => (
                          <button
                            key={ot}
                            type="button"
                            onClick={() => setOrderType(ot)}
                            className={`rounded-xl border py-2.5 text-xs font-semibold cursor-pointer min-h-[44px] ${
                              orderType === ot
                                ? 'border-emerald-800 bg-emerald-50 text-emerald-900'
                                : 'border-slate-200 text-slate-600'
                            }`}
                          >
                            {ot === 'dine_in' ? t(language, 'dineIn') : t(language, 'takeaway')}
                          </button>
                        ))}
                      </div>
                    </div>

                    {orderType === 'dine_in' && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          {t(language, 'selectTable')}
                        </label>
                        <select
                          value={selectedTableId}
                          onChange={(e) => setSelectedTableId(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm min-h-[44px]"
                        >
                          {tables.map((tbl) => (
                            <option key={tbl.id} value={tbl.id}>
                              {tbl.label} ({getTableZoneLabel(tbl.zone, language)} · {tbl.capacity}{' '}
                              {t(language, 'seatsLabel')})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {t(language, 'guestName')}
                      </label>
                      <input
                        type="text"
                        required
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm min-h-[44px]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {t(language, 'myAllergiesLabel')}
                      </label>
                      <input
                        type="text"
                        value={orderAllergies}
                        onChange={(e) => setOrderAllergies(e.target.value)}
                        placeholder={t(language, 'allergyPlaceholder')}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm min-h-[44px]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {t(language, 'specialInstructions')}
                      </label>
                      <input
                        type="text"
                        value={orderInstructions}
                        onChange={(e) => setOrderInstructions(e.target.value)}
                        placeholder={t(language, 'specialInstructionsPlaceholder')}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm min-h-[44px]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        {t(language, 'paymentMethod')}
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {(['online_card', 'cash'] as PaymentMethod[]).map((pm) => (
                          <button
                            key={pm}
                            type="button"
                            onClick={() => setPaymentMethod(pm)}
                            className={`rounded-xl border py-2.5 text-xs font-semibold cursor-pointer min-h-[44px] ${
                              paymentMethod === pm
                                ? 'border-slate-900 bg-slate-900 text-white'
                                : 'border-slate-200 text-slate-700'
                            }`}
                          >
                            {pm === 'online_card'
                              ? t(language, 'payOnlineCard')
                              : t(language, 'payCash')}
                          </button>
                        ))}
                      </div>

                      {paymentMethod === 'online_card' && (
                        <p className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900">
                          {t(language, 'onlineCardCheckoutNote')}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="border-t border-slate-200 p-5 pb-safe bg-slate-50 space-y-3">
                  {checkoutError && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-900">
                      {checkoutError}
                    </div>
                  )}
                  <div className="space-y-1 text-xs">
                    <div className="flex justify-between text-slate-600">
                      <span>{t(language, 'subtotal')}</span>
                      <span className="font-mono tabular-nums">
                        {formatBam(cartTotals.subtotal)}
                      </span>
                    </div>
                    {cartTotals.savings > 0 && (
                      <div className="flex justify-between text-emerald-800 font-medium">
                        <span>{t(language, 'studentSavings')}</span>
                        <span className="font-mono tabular-nums">
                          -{formatBam(cartTotals.savings)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between text-sm font-bold text-slate-900 pt-1">
                      <span>{t(language, 'total')}</span>
                      <span className="font-mono tabular-nums">
                        {formatBam(cartTotals.total)}
                      </span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmittingOrder}
                    className="w-full rounded-xl bg-emerald-800 py-3.5 text-sm font-semibold text-white hover:bg-emerald-900 transition-colors min-h-[48px] cursor-pointer disabled:opacity-50"
                  >
                    {isSubmittingOrder
                      ? t(language, 'processingPayment')
                      : paymentMethod === 'online_card'
                      ? t(language, 'confirmAndPay')
                      : t(language, 'confirmOrder')}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* REVIEW MODAL */}
      {reviewOrderTarget && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 p-0 sm:p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSubmitReview}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 pb-safe space-y-4 shadow-2xl max-h-[90dvh] overflow-y-auto"
          >
            <div className="w-10 h-1 rounded-full bg-slate-200 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {t(language, 'rateOrder')} · {reviewOrderTarget.orderCode}
              </h3>
              <button
                type="button"
                onClick={() => setReviewOrderTarget(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-2">
                {t(language, 'yourRating')}
              </label>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRatingValue(star)}
                    className={`h-11 w-11 rounded-xl border text-lg cursor-pointer ${
                      star <= ratingValue
                        ? 'border-amber-400 bg-amber-50 text-amber-500'
                        : 'border-slate-200 text-slate-300'
                    }`}
                  >
                    ★
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t(language, 'reviewComment')}
              </label>
              <textarea
                rows={3}
                required
                value={ratingComment}
                onChange={(e) => setRatingComment(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-emerald-800 py-3 text-sm font-semibold text-white hover:bg-emerald-900 cursor-pointer"
            >
              {t(language, 'submitReview')}
            </button>
          </form>
        </div>
      )}

      {/* COMPLAINT MODAL */}
      {complaintOrderTarget && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 p-0 sm:p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSubmitComplaint}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 pb-safe space-y-4 shadow-2xl max-h-[90dvh] overflow-y-auto"
          >
            <div className="w-10 h-1 rounded-full bg-slate-200 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {t(language, 'fileComplaint')} · {complaintOrderTarget.orderCode}
              </h3>
              <button
                type="button"
                onClick={() => setComplaintOrderTarget(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t(language, 'complaintCategoryLabel')}
              </label>
              <select
                value={cmpCategory}
                onChange={(e) => setCmpCategory(e.target.value as ComplaintCategory)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm min-h-[44px]"
              >
                {(
                  [
                    'food_quality',
                    'wait_time',
                    'wrong_order',
                    'service',
                    'billing',
                    'other',
                  ] as ComplaintCategory[]
                ).map((c) => (
                  <option key={c} value={c}>
                    {getComplaintCategoryLabel(c, language)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t(language, 'complaintSubject')}
              </label>
              <input
                type="text"
                required
                value={cmpSubject}
                onChange={(e) => setCmpSubject(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm min-h-[44px]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t(language, 'complaintDesc')}
              </label>
              <textarea
                rows={3}
                required
                value={cmpDesc}
                onChange={(e) => setCmpDesc(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-rose-700 py-3 text-sm font-semibold text-white hover:bg-rose-800 cursor-pointer"
            >
              {t(language, 'submitComplaint')}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
