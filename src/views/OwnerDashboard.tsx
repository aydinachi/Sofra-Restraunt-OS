import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Plus,
  Printer,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  IMG_BUREK,
  IMG_CEVAPI,
  IMG_COFFEE,
  IMG_CORBA,
  IMG_DESSERT,
  IMG_GRILL,
  IMG_HADZIJSKI,
  IMG_LEMONADE,
  IMG_MEZE,
  IMG_TARHANA,
  IMG_ZELJANICA,
} from '../data/demoData';
import {
  getCategoryName,
  getComplaintCategoryLabel,
  getDishName,
  getRoleLabel,
  t,
} from '../i18n/translations';
import {
  buildBestSellingMeals,
  buildCategoryPerformance,
  buildInventoryConsumption,
  buildPeakHoursSeries,
  buildRevenueSeries,
  computeAvgServeMinutes,
  computeFinancialTotals,
  DatePeriod,
  getDateBounds,
} from '../lib/analytics';
import { formatBam, roundBam } from '../lib/validation';
import {
  AllergenCode,
  ComplaintStatus,
  InventoryItem,
  InventoryMovementType,
  InventoryUnit,
  MenuCategory,
  MenuItem,
  ReservationStatus,
  UserRole,
} from '../types/models';
import {
  OrderStatusBadge,
  PaymentStatusBadge,
  ReservationStatusBadge,
} from '../components/StatusBadge';

interface OwnerDashboardProps {
  activeTab: string;
  onSelectTab: (tab: string) => void;
}

const IMAGE_PRESETS = [
  { label: 'No photo (Typographic Card)', url: '' },
  { label: 'Ćevapi in Somun', url: IMG_CEVAPI },
  { label: 'Spiral Burek & Krompiruša', url: IMG_BUREK },
  { label: 'Spinach Zeljanica', url: IMG_ZELJANICA },
  { label: 'Begova Čorba', url: IMG_CORBA },
  { label: 'Tarhana Soup', url: IMG_TARHANA },
  { label: 'Bosnian Meze Platter', url: IMG_MEZE },
  { label: 'Mixed Grill Platter', url: IMG_GRILL },
  { label: 'Hadžijski Ćevap Clay Pot', url: IMG_HADZIJSKI },
  { label: 'Tufahija, Baklava & Hurmašica', url: IMG_DESSERT },
  { label: 'Bosnian Copper-Pot Coffee', url: IMG_COFFEE },
  { label: 'Mint Lemonade & Elderflower', url: IMG_LEMONADE },
];

const PIE_COLORS = ['#0D6E52', '#1E293B', '#D97706', '#2563EB'];

export const OwnerDashboard: React.FC<OwnerDashboardProps> = ({
  activeTab,
  onSelectTab,
}) => {
  const {
    language,
    restaurant,
    tables,
    categories,
    menuItems,
    orders,
    transactions,
    reservations,
    inventory,
    inventoryMovements,
    reviews,
    complaints,
    users,
    updateOrderStatus,
    saveMenuItem,
    deleteMenuItem,
    saveCategory,
    saveInventoryItem,
    recordInventoryMovement,
    createReservation,
    updateReservationStatus,
    updateTableStatus,
    replyToReview,
    updateComplaintStatus,
    updateRestaurantSettings,
    updateUserRole,
    showToast,
  } = useApp();

  // Period filter for Overview & Analytics
  const [period, setPeriod] = useState<DatePeriod>('30d');
  const [customStart, setCustomStart] = useState<string>(
    new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10)
  );
  const [customEnd, setCustomEnd] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );

  // Orders search & filter
  const [orderSearch, setOrderSearch] = useState<string>('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all');

  // Menu Item & Category Modals
  const [editingDish, setEditingDish] = useState<MenuItem | null>(null);
  const [isNewDish, setIsNewDish] = useState<boolean>(false);
  const [editingCat, setEditingCat] = useState<MenuCategory | null>(null);
  const [isNewCat, setIsNewCat] = useState<boolean>(false);

  // Inventory Modal & Movement Form
  const [editingInv, setEditingInv] = useState<InventoryItem | null>(null);
  const [isNewInv, setIsNewInv] = useState<boolean>(false);
  const [movInvId, setMovInvId] = useState<string>('');
  const [movType, setMovType] = useState<InventoryMovementType>('incoming');
  const [movQty, setMovQty] = useState<number>(5);
  const [movReason, setMovReason] = useState<string>('Supplier restock');

  // Reservation quick-create form
  const [resGuest, setResGuest] = useState<string>('');
  const [resPhone, setResPhone] = useState<string>('+387 61 ');
  const [resParty, setResParty] = useState<number>(4);
  const [resDate, setResDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [resTime, setResTime] = useState<string>('19:00');
  const [resTableId, setResTableId] = useState<string>('');

  const activeMovInvId = movInvId || inventory[0]?.id || '';
  const activeResTableId = resTableId || tables[0]?.id || '';

  // Review/Complaint reply drafts
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [cmpDrafts, setCmpDrafts] = useState<Record<string, string>>({});

  // Today KPIs (always live from real DB/Demo state)
  const todayBounds = useMemo(() => getDateBounds('today'), []);
  const todayTransactions = useMemo(
    () =>
      transactions.filter(
        (tx) => tx.occurredAtMs >= todayBounds.startMs && tx.occurredAtMs <= todayBounds.endMs
      ),
    [transactions, todayBounds]
  );
  const todayOrders = useMemo(
    () =>
      orders.filter(
        (o) => o.occurredAtMs >= todayBounds.startMs && o.occurredAtMs <= todayBounds.endMs
      ),
    [orders, todayBounds]
  );
  const todayFin = useMemo(
    () => computeFinancialTotals(todayTransactions),
    [todayTransactions]
  );
  const activeOrders = useMemo(
    () => orders.filter((o) => !['completed', 'cancelled'].includes(o.status)),
    [orders]
  );
  const lowStockItems = useMemo(
    () => inventory.filter((i) => i.currentStock <= i.minThreshold),
    [inventory]
  );

  // Period-filtered Analytics
  const periodBounds = useMemo(
    () => getDateBounds(period, customStart, customEnd),
    [period, customStart, customEnd]
  );
  const filteredTransactions = useMemo(
    () =>
      transactions.filter(
        (tx) => tx.occurredAtMs >= periodBounds.startMs && tx.occurredAtMs <= periodBounds.endMs
      ),
    [transactions, periodBounds]
  );
  const filteredOrders = useMemo(
    () =>
      orders.filter(
        (o) => o.occurredAtMs >= periodBounds.startMs && o.occurredAtMs <= periodBounds.endMs
      ),
    [orders, periodBounds]
  );
  const periodFin = useMemo(
    () => computeFinancialTotals(filteredTransactions),
    [filteredTransactions]
  );
  const revenueSeries = useMemo(
    () => buildRevenueSeries(filteredTransactions),
    [filteredTransactions]
  );
  const bestSellers = useMemo(
    () => buildBestSellingMeals(filteredOrders),
    [filteredOrders]
  );
  const categoryPerf = useMemo(
    () => buildCategoryPerformance(filteredOrders, menuItems, categories),
    [filteredOrders, menuItems, categories]
  );
  const peakHours = useMemo(() => buildPeakHoursSeries(filteredOrders), [filteredOrders]);
  const invConsumption = useMemo(
    () => buildInventoryConsumption(inventoryMovements),
    [inventoryMovements]
  );
  const avgServeMin = useMemo(() => computeAvgServeMinutes(orders), [orders]);

  const paymentSplitData = useMemo(
    () => [
      { name: 'Cash', value: periodFin.cashRevenueBam },
      { name: 'Online Card', value: periodFin.cardRevenueBam },
    ],
    [periodFin]
  );

  const openNewDishModal = () => {
    setIsNewDish(true);
    setEditingDish({
      id: '',
      categoryId: categories[0]?.id || 'cat_grill',
      nameBs: '',
      nameEn: '',
      nameDe: '',
      descriptionBs: '',
      descriptionEn: '',
      descriptionDe: '',
      priceBam: 12,
      discountPercent: 0,
      isStudentMenu: false,
      studentPriceBam: 10.2,
      imageUrl: '',
      allergens: [],
      ingredients: [],
      prepMinutesEstimate: 15,
      isAvailable: true,
      isDemo: false,
    });
  };

  const handleSaveDish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDish) return;
    await saveMenuItem(editingDish, isNewDish);
    showToast(`${editingDish.nameEn} saved to menu.`);
    setEditingDish(null);
  };

  const openNewInvModal = () => {
    setIsNewInv(true);
    setEditingInv({
      id: '',
      nameBs: '',
      nameEn: '',
      nameDe: '',
      unit: 'kg',
      currentStock: 10,
      minThreshold: 3,
      costPerUnitBam: 10,
      supplier: '',
      isDemo: false,
    });
  };

  const handleSaveInv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInv) return;
    await saveInventoryItem(editingInv, isNewInv);
    showToast(`${editingInv.nameEn} saved.`);
    setEditingInv(null);
  };

  const handleSaveCat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCat) return;
    await saveCategory(editingCat, isNewCat);
    showToast(`${editingCat.nameEn} category saved.`);
    setEditingCat(null);
  };

  const handleRecordMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeMovInvId || movQty <= 0) return;
    await recordInventoryMovement(activeMovInvId, movType, movQty, movReason);
    showToast('Inventory movement recorded.');
  };

  const handleCreateOwnerReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resGuest.trim()) return;
    const tbl = tables.find((x) => x.id === activeResTableId);
    await createReservation({
      customerName: resGuest,
      customerPhone: resPhone,
      partySize: resParty,
      tableId: tbl?.id || '',
      tableNumber: tbl?.number || 0,
      date: resDate,
      timeSlot: resTime,
      notes: 'Booked by manager',
    });
    setResGuest('');
    showToast('Reservation created.');
  };

  const searchedOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders
      .filter((o) => (orderStatusFilter === 'all' ? true : o.status === orderStatusFilter))
      .filter((o) => {
        if (!q) return true;
        return (
          o.orderCode.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.occurredAtMs - a.occurredAtMs);
  }, [orders, orderSearch, orderStatusFilter]);

  return (
    <div className="space-y-6">
      {/* 1. OWNER OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-900">
                Executive Overview
              </h1>
              <p className="text-xs text-slate-500">
                {restaurant.name} · Live operational &amp; financial snapshot
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onSelectTab('analytics')}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 min-h-[40px] text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Full Analytics
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 min-h-[40px] text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{t(language, 'printReport')}</span>
              </button>
            </div>
          </div>

          {/* 4-Column KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-5 min-w-0">
              <p className="text-xs font-medium text-slate-500 truncate">
                {t(language, 'todayRevenue')}
              </p>
              <p className="mt-1.5 sm:mt-2 font-mono text-lg sm:text-2xl font-bold text-slate-900 tabular-nums">
                {formatBam(todayFin.totalRevenueBam)}
              </p>
              <p className="mt-1 text-[11px] sm:text-xs text-slate-500 tabular-nums">
                {todayFin.completedCount} settled tx
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-5 min-w-0">
              <p className="text-xs font-medium text-slate-500 truncate">
                {t(language, 'totalOrders')} (Today)
              </p>
              <p className="mt-1.5 sm:mt-2 font-mono text-lg sm:text-2xl font-bold text-slate-900 tabular-nums">
                {todayOrders.length}
              </p>
              <p className="mt-1 text-[11px] sm:text-xs text-emerald-800 font-medium tabular-nums">
                {activeOrders.length} currently active
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-5 min-w-0">
              <p className="text-xs font-medium text-slate-500 truncate">
                {t(language, 'avgOrderValue')}
              </p>
              <p className="mt-1.5 sm:mt-2 font-mono text-lg sm:text-2xl font-bold text-slate-900 tabular-nums">
                {formatBam(
                  todayFin.completedCount > 0
                    ? todayFin.totalRevenueBam / todayFin.completedCount
                    : periodFin.completedCount > 0
                    ? periodFin.totalRevenueBam / periodFin.completedCount
                    : 0
                )}
              </p>
              <p className="mt-1 text-[11px] sm:text-xs text-slate-500 tabular-nums">
                Avg serve time: {avgServeMin} min
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-5 min-w-0">
              <p className="text-xs font-medium text-slate-500 truncate">
                {t(language, 'lowStockAlerts')}
              </p>
              <p
                className={`mt-1.5 sm:mt-2 font-mono text-lg sm:text-2xl font-bold tabular-nums ${
                  lowStockItems.length > 0 ? 'text-rose-700' : 'text-emerald-800'
                }`}
              >
                {lowStockItems.length}
              </p>
              <p className="mt-1 text-[11px] sm:text-xs text-slate-500">
                {reservations.filter((r) => r.status === 'confirmed').length} confirmed bookings
              </p>
            </div>
          </div>

          {/* Revenue Chart + Top Meals */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
            <div className="lg:col-span-8 min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <h2 className="font-display text-base font-bold text-slate-900 mb-4">
                Revenue Over Time (BAM)
              </h2>
              <div className="h-60 sm:h-64 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={revenueSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} width={42} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      stroke="#0D6E52"
                      fill="#0D6E52"
                      fillOpacity={0.14}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-4 min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
              <h2 className="font-display text-base font-bold text-slate-900">
                Most Popular Meals
              </h2>
              <ul className="divide-y divide-slate-100">
                {bestSellers.slice(0, 5).map((m, i) => (
                  <li key={i} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-800 truncate">
                      {i + 1}. {m.name}
                    </span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums shrink-0">
                      {m.quantity} sold · {formatBam(m.revenue)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Low Stock Alerts + Recent Feedback + Recent Transactions */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-slate-900">
                  Inventory Alerts
                </h3>
                <button
                  type="button"
                  onClick={() => onSelectTab('stock')}
                  className="text-xs font-semibold text-emerald-800 cursor-pointer"
                >
                  Manage
                </button>
              </div>
              {lowStockItems.length === 0 ? (
                <p className="text-xs text-emerald-800">All ingredients above threshold.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {lowStockItems.map((iv) => (
                    <li key={iv.id} className="py-2 flex items-center justify-between text-xs">
                      <span className="font-medium text-rose-900 flex items-center gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
                        {iv.nameEn}
                      </span>
                      <span className="font-mono font-bold text-rose-700 tabular-nums">
                        {iv.currentStock} / {iv.minThreshold} {iv.unit}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-slate-900">
                  Recent Feedback
                </h3>
                <button
                  type="button"
                  onClick={() => onSelectTab('feedback')}
                  className="text-xs font-semibold text-emerald-800 cursor-pointer"
                >
                  View All
                </button>
              </div>
              <ul className="divide-y divide-slate-100">
                {reviews.slice(0, 3).map((r) => (
                  <li key={r.id} className="py-2 text-xs">
                    <div className="flex justify-between">
                      <span className="font-semibold text-slate-900">{r.customerName}</span>
                      <span className="font-mono text-amber-600 font-bold">
                        {'★'.repeat(r.rating)}
                      </span>
                    </div>
                    <p className="text-slate-600 line-clamp-1 mt-0.5">{r.comment}</p>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <h3 className="font-display text-base font-bold text-slate-900">
                Recent Transactions
              </h3>
              <ul className="divide-y divide-slate-100">
                {transactions.slice(0, 4).map((tx) => (
                  <li key={tx.id} className="py-2 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-mono font-bold text-slate-900">{tx.orderCode}</span>
                      <span className="text-slate-500"> · {tx.paymentMethod}</span>
                    </div>
                    <span className="font-mono font-bold text-emerald-800 tabular-nums">
                      {formatBam(tx.amountBam)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* 2. ORDER MANAGEMENT */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-display text-xl font-bold text-slate-900">
              All Orders ({searchedOrders.length})
            </h2>
            <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
              <input
                type="text"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search ORD-ID or guest..."
                className="w-full sm:w-56 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm min-h-[44px]"
              />
              <select
                value={orderStatusFilter}
                onChange={(e) => setOrderStatusFilter(e.target.value)}
                className="w-full sm:w-auto rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm min-h-[44px]"
              >
                <option value="all">All Statuses</option>
                {['new', 'accepted', 'preparing', 'ready', 'served', 'completed', 'cancelled'].map(
                  (st) => (
                    <option key={st} value={st}>
                      {st.toUpperCase()}
                    </option>
                  )
                )}
              </select>
            </div>
          </div>

          {/* Mobile Order Cards */}
          <div className="md:hidden space-y-2.5">
            {searchedOrders.map((o) => (
              <div
                key={o.id}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                        {o.orderCode}
                      </span>
                      <OrderStatusBadge status={o.status} lang={language} />
                      <PaymentStatusBadge status={o.paymentStatus} lang={language} />
                    </div>
                    <p className="mt-1 text-xs font-semibold text-slate-800 truncate">
                      {o.customerName} ·{' '}
                      <span className="font-normal text-slate-500">
                        {o.orderType === 'dine_in' ? `Table ${o.tableNumber}` : 'Takeaway'}
                      </span>
                    </p>
                  </div>
                  <span className="font-mono text-sm font-bold text-slate-900 tabular-nums shrink-0">
                    {formatBam(o.totalBam)}
                  </span>
                </div>
                <p className="text-xs text-slate-600 line-clamp-2">
                  {o.items.map((i) => `${i.quantity}× ${i.nameEn}`).join(', ')}
                </p>
                {!['completed', 'cancelled'].includes(o.status) && (
                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        updateOrderStatus(o.id, 'cancelled', undefined, 'Cancelled by manager')
                      }
                      className="rounded-xl border border-rose-200 px-3 min-h-[38px] text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Desktop Orders Table */}
          <div className="hidden md:block overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Order ID</th>
                  <th className="px-4 py-3">Guest &amp; Table</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {searchedOrders.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-slate-900 tabular-nums">
                      {o.orderCode}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      <p className="font-semibold text-slate-900">{o.customerName}</p>
                      <p className="text-slate-500">
                        {o.orderType === 'dine_in' ? `Table ${o.tableNumber}` : 'Takeaway'}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 max-w-xs truncate">
                      {o.items.map((i) => `${i.quantity}× ${i.nameEn}`).join(', ')}
                    </td>
                    <td className="px-4 py-3">
                      <OrderStatusBadge status={o.status} lang={language} />
                    </td>
                    <td className="px-4 py-3">
                      <PaymentStatusBadge status={o.paymentStatus} lang={language} />
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-bold tabular-nums">
                      {formatBam(o.totalBam)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {!['completed', 'cancelled'].includes(o.status) && (
                        <button
                          type="button"
                          onClick={() => updateOrderStatus(o.id, 'cancelled', undefined, 'Cancelled by manager')}
                          className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. MENU MANAGEMENT */}
      {activeTab === 'menuMgmt' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-xl font-bold text-slate-900">
              Menu &amp; Student Discount Manager ({menuItems.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => {
                  setIsNewCat(true);
                  setEditingCat({
                    id: '',
                    nameBs: '',
                    nameEn: '',
                    nameDe: '',
                    sortOrder: categories.length + 1,
                    isActive: true,
                  });
                }}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 min-h-[42px] text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Add Category</span>
              </button>
              <button
                type="button"
                onClick={openNewDishModal}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-800 px-4 min-h-[42px] text-xs font-semibold text-white hover:bg-emerald-900 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Add Dish</span>
              </button>
            </div>
          </div>

          {/* Categories Strip */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
              Menu Categories ({categories.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {[...categories]
                .sort((a, b) => a.sortOrder - b.sortOrder)
                .map((cat) => (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">
                        {cat.sortOrder}. {getCategoryName(cat, language)}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        BS: {cat.nameBs} · DE: {cat.nameDe}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`font-semibold ${
                          cat.isActive ? 'text-emerald-800' : 'text-slate-400'
                        }`}
                      >
                        {cat.isActive ? 'Active' : 'Hidden'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setIsNewCat(false);
                          setEditingCat({ ...cat });
                        }}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 min-h-[34px] text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </div>

          {/* Mobile Menu Cards */}
          <div className="md:hidden space-y-2.5">
            {menuItems.map((m) => {
              const cat = categories.find((c) => c.id === m.categoryId);
              return (
                <div
                  key={m.id}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-2.5"
                >
                  <div className="flex items-start gap-3">
                    {m.imageUrl ? (
                      <img
                        src={m.imageUrl}
                        alt={getDishName(m, language)}
                        referrerPolicy="no-referrer"
                        className="h-14 w-14 rounded-xl object-cover bg-slate-100 shrink-0"
                      />
                    ) : (
                      <div className="h-14 w-14 rounded-xl bg-slate-100 flex items-center justify-center font-display text-sm font-bold text-slate-500 shrink-0">
                        {m.nameBs.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-bold text-slate-900 leading-tight truncate">
                          {m.nameBs}
                        </p>
                        {m.isAvailable ? (
                          <span className="shrink-0 text-[11px] font-semibold text-emerald-800">
                            Available
                          </span>
                        ) : (
                          <span className="shrink-0 text-[11px] font-semibold text-rose-700">
                            Paused
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 truncate">{m.nameEn}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                        {cat ? getCategoryName(cat, language) : m.categoryId}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                    <div className="flex items-baseline gap-2.5 font-mono text-xs tabular-nums">
                      <span className="font-bold text-slate-900">{formatBam(m.priceBam)}</span>
                      <span className="font-semibold text-emerald-800">
                        Student {formatBam(m.studentPriceBam)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setIsNewDish(false);
                          setEditingDish({ ...m });
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 min-h-[38px] text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteMenuItem(m.id)}
                        aria-label={`Delete ${m.nameEn}`}
                        className="inline-flex items-center justify-center rounded-xl border border-rose-200 w-[38px] min-h-[38px] text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Menu Table */}
          <div className="hidden md:block overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Dish (BS / EN)</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Price</th>
                  <th className="px-4 py-3 text-right">Student Price</th>
                  <th className="px-4 py-3">Available</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {menuItems.map((m) => {
                  const cat = categories.find((c) => c.id === m.categoryId);
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {m.imageUrl && (
                            <img
                              src={m.imageUrl}
                              alt={getDishName(m, language)}
                              referrerPolicy="no-referrer"
                              className="h-9 w-9 rounded-lg object-cover bg-slate-100 shrink-0"
                            />
                          )}
                          <div>
                            <p className="text-xs font-bold text-slate-900">{m.nameBs}</p>
                            <p className="text-xs text-slate-500">{m.nameEn}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {cat ? getCategoryName(cat, language) : m.categoryId}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-bold tabular-nums">
                        {formatBam(m.priceBam)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-emerald-800 font-semibold tabular-nums">
                        {formatBam(m.studentPriceBam)}
                        {m.isStudentMenu && ' (Student)'}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {m.isAvailable ? (
                          <span className="text-emerald-800 font-semibold">Yes</span>
                        ) : (
                          <span className="text-rose-700 font-semibold">Paused</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setIsNewDish(false);
                            setEditingDish({ ...m });
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteMenuItem(m.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. INVENTORY MANAGEMENT */}
      {activeTab === 'stock' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-xl font-bold text-slate-900">
              Inventory &amp; Stock Ledger
            </h2>
            <button
              type="button"
              onClick={openNewInvModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 px-4 min-h-[42px] text-xs font-semibold text-white cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Add Ingredient</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Record Movement Form */}
            <form
              onSubmit={handleRecordMovement}
              className="lg:col-span-4 min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4 h-fit"
            >
              <h3 className="font-display text-base font-bold text-slate-900">
                Record Stock Movement
              </h3>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Ingredient
                </label>
                <select
                  value={activeMovInvId}
                  onChange={(e) => setMovInvId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm min-h-[44px]"
                >
                  {inventory.map((iv) => (
                    <option key={iv.id} value={iv.id}>
                      {iv.nameEn} ({iv.currentStock} {iv.unit})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Type
                  </label>
                  <select
                    value={movType}
                    onChange={(e) => setMovType(e.target.value as InventoryMovementType)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm min-h-[44px]"
                  >
                    <option value="incoming">Incoming (+)</option>
                    <option value="consumed">Consumed (-)</option>
                    <option value="adjustment">Adjustment</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Quantity
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={movQty}
                    onChange={(e) => setMovQty(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums min-h-[44px]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Reason / Supplier Note
                </label>
                <input
                  type="text"
                  required
                  value={movReason}
                  onChange={(e) => setMovReason(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm min-h-[44px]"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-slate-900 min-h-[44px] text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                Apply Movement
              </button>
            </form>

            {/* Stock Cards (Mobile) & Table (Desktop) */}
            <div className="lg:col-span-8 min-w-0 rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <div className="md:hidden divide-y divide-slate-100">
                {inventory.map((iv) => {
                  const low = iv.currentStock <= iv.minThreshold;
                  return (
                    <div key={iv.id} className="p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900 truncate">
                            {iv.nameEn}
                          </span>
                          {low ? (
                            <span className="rounded-md border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[11px] font-semibold text-rose-800 shrink-0">
                              Low
                            </span>
                          ) : (
                            <span className="text-[11px] font-semibold text-emerald-800 shrink-0">
                              OK
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 truncate">{iv.supplier}</p>
                        <p className="text-xs font-mono text-slate-700 mt-0.5 tabular-nums">
                          {iv.currentStock} {iv.unit}{' '}
                          <span className="text-slate-400">(Min {iv.minThreshold} {iv.unit})</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setIsNewInv(false);
                          setEditingInv({ ...iv });
                        }}
                        className="rounded-xl border border-slate-200 px-3 min-h-[38px] text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0 cursor-pointer"
                      >
                        Edit
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Ingredient</th>
                      <th className="px-4 py-3">Supplier</th>
                      <th className="px-4 py-3 text-right">Stock</th>
                      <th className="px-4 py-3 text-right">Min</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Edit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {inventory.map((iv) => {
                      const low = iv.currentStock <= iv.minThreshold;
                      return (
                        <tr key={iv.id}>
                          <td className="px-4 py-3 text-xs font-semibold text-slate-900">
                            {iv.nameEn}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-500">{iv.supplier}</td>
                          <td className="px-4 py-3 text-right font-mono text-xs font-bold tabular-nums">
                            {iv.currentStock} {iv.unit}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs text-slate-500 tabular-nums">
                            {iv.minThreshold} {iv.unit}
                          </td>
                          <td className="px-4 py-3">
                            {low ? (
                              <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-800">
                                Low
                              </span>
                            ) : (
                              <span className="text-xs font-medium text-emerald-800">OK</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setIsNewInv(false);
                                setEditingInv({ ...iv });
                              }}
                              className="text-xs font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
                            >
                              Edit
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Movement History */}
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-4 sm:px-5 py-3.5">
              <h3 className="font-display text-base font-bold text-slate-900">
                Inventory Movement History
              </h3>
            </div>
            <div className="md:hidden divide-y divide-slate-100">
              {inventoryMovements.slice(0, 15).map((m) => (
                <div key={m.id} className="p-3.5 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">{m.itemName}</p>
                    <p className="text-slate-600 truncate mt-0.5">
                      <span className="capitalize font-medium">{m.type}</span> · {m.reason}
                    </p>
                    <p className="font-mono text-[11px] text-slate-400 mt-0.5 tabular-nums">
                      {new Date(m.occurredAtMs).toLocaleString()}
                    </p>
                  </div>
                  <span
                    className={`font-mono font-bold tabular-nums shrink-0 ${
                      m.quantityDelta >= 0 ? 'text-emerald-800' : 'text-rose-700'
                    }`}
                  >
                    {m.quantityDelta >= 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                  </span>
                </div>
              ))}
            </div>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Timestamp</th>
                    <th className="px-4 py-2.5">Ingredient</th>
                    <th className="px-4 py-2.5">Type</th>
                    <th className="px-4 py-2.5 text-right">Delta</th>
                    <th className="px-4 py-2.5">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {inventoryMovements.slice(0, 15).map((m) => (
                    <tr key={m.id}>
                      <td className="px-4 py-2.5 font-mono text-slate-500 tabular-nums">
                        {new Date(m.occurredAtMs).toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{m.itemName}</td>
                      <td className="px-4 py-2.5 capitalize">{m.type}</td>
                      <td
                        className={`px-4 py-2.5 text-right font-mono font-bold tabular-nums ${
                          m.quantityDelta >= 0 ? 'text-emerald-800' : 'text-rose-700'
                        }`}
                      >
                        {m.quantityDelta >= 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{m.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 5. RESERVATIONS & TABLES */}
      {activeTab === 'reservations' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleCreateOwnerReservation}
            className="lg:col-span-4 min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3 h-fit"
          >
            <h3 className="font-display text-base font-bold text-slate-900">
              Create Reservation
            </h3>
            <input
              type="text"
              required
              value={resGuest}
              onChange={(e) => setResGuest(e.target.value)}
              placeholder="Guest full name"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm min-h-[44px]"
            />
            <input
              type="text"
              required
              value={resPhone}
              onChange={(e) => setResPhone(e.target.value)}
              placeholder="Phone number"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm min-h-[44px]"
            />
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <input
                type="number"
                min={1}
                max={20}
                value={resParty}
                onChange={(e) => setResParty(Number(e.target.value))}
                className="w-full min-w-0 rounded-xl border border-slate-200 px-2.5 py-2 text-sm font-mono min-h-[44px]"
              />
              <input
                type="time"
                value={resTime}
                onChange={(e) => setResTime(e.target.value)}
                className="w-full min-w-0 rounded-xl border border-slate-200 px-2 py-2 text-xs min-h-[44px]"
              />
              <input
                type="date"
                value={resDate}
                onChange={(e) => setResDate(e.target.value)}
                className="col-span-2 sm:col-span-1 w-full min-w-0 rounded-xl border border-slate-200 px-2 py-2 text-xs min-h-[44px]"
              />
            </div>
            <select
              value={activeResTableId}
              onChange={(e) => setResTableId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm min-h-[44px]"
            >
              {tables.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label} ({t.capacity} seats)
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="w-full rounded-xl bg-emerald-800 min-h-[44px] text-xs font-semibold text-white cursor-pointer"
            >
              Add Confirmed Reservation
            </button>
          </form>

          <div className="lg:col-span-8 min-w-0 space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
              {reservations.map((r) => (
                <div
                  key={r.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-slate-900">
                        {r.customerName}
                      </span>
                      <ReservationStatusBadge status={r.status} lang={language} />
                    </div>
                    <p className="text-xs text-slate-500 font-mono mt-0.5 tabular-nums break-words">
                      {r.date} {r.timeSlot} · {r.partySize} guests · Table {r.tableNumber} ·{' '}
                      {r.customerPhone}
                    </p>
                  </div>
                  <select
                    value={r.status}
                    onChange={(e) =>
                      updateReservationStatus(r.id, e.target.value as ReservationStatus)
                    }
                    className="w-full sm:w-auto rounded-xl border border-slate-200 px-3 min-h-[42px] text-xs font-medium shrink-0"
                  >
                    {['pending', 'confirmed', 'seated', 'completed', 'cancelled'].map((s) => (
                      <option key={s} value={s}>
                        {s.toUpperCase()}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <h4 className="font-display text-sm font-bold text-slate-900 mb-3">
                Table Floor Availability
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {tables.map((tbl) => (
                  <div
                    key={tbl.id}
                    className="rounded-xl border border-slate-200 p-3 text-xs space-y-2"
                  >
                    <div className="flex justify-between font-semibold">
                      <span>{tbl.label}</span>
                      <span className="font-mono text-slate-500">{tbl.capacity}p</span>
                    </div>
                    <select
                      value={tbl.status}
                      onChange={(e) =>
                        updateTableStatus(
                          tbl.id,
                          e.target.value as 'available' | 'occupied' | 'reserved',
                          tbl.activeOrderId
                        )
                      }
                      className="w-full rounded-lg border border-slate-200 px-2 py-1 text-xs"
                    >
                      <option value="available">Available</option>
                      <option value="reserved">Reserved</option>
                      <option value="occupied">Occupied</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 6. REVIEWS & COMPLAINTS */}
      {activeTab === 'feedback' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="space-y-3">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Customer Ratings ({reviews.length})
            </h2>
            {reviews.map((rev) => (
              <div
                key={rev.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5"
              >
                <div className="flex justify-between">
                  <span className="text-sm font-semibold text-slate-900">
                    {rev.customerName} ·{' '}
                    <span className="font-mono text-xs text-slate-500">{rev.orderCode}</span>
                  </span>
                  <span className="font-mono text-xs text-amber-600 font-bold">
                    {'★'.repeat(rev.rating)}
                  </span>
                </div>
                <p className="text-sm text-slate-700">{rev.comment}</p>
                {rev.ownerReply ? (
                  <p className="text-xs bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-700">
                    <strong>Replied:</strong> {rev.ownerReply}
                  </p>
                ) : (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={replyDrafts[rev.id] || ''}
                      onChange={(e) =>
                        setReplyDrafts((p) => ({ ...p, [rev.id]: e.target.value }))
                      }
                      placeholder="Write public reply..."
                      className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (replyDrafts[rev.id]) {
                          replyToReview(rev.id, replyDrafts[rev.id]);
                          showToast('Reply published.');
                        }
                      }}
                      className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      Reply
                    </button>
                  </div>
                )}
              </div>
            ))}
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Complaints &amp; Issue Resolution ({complaints.length})
            </h2>
            {complaints.map((cmp) => (
              <div
                key={cmp.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900">{cmp.subject}</span>
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold capitalize">
                    {cmp.status.replace('_', ' ')}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  {cmp.customerName} · {cmp.orderCode} ·{' '}
                  {getComplaintCategoryLabel(cmp.category, language)}
                </p>
                <p className="text-sm text-slate-700">{cmp.description}</p>
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <input
                    type="text"
                    value={cmpDrafts[cmp.id] ?? cmp.ownerResponse}
                    onChange={(e) =>
                      setCmpDrafts((p) => ({ ...p, [cmp.id]: e.target.value }))
                    }
                    placeholder="Resolution note..."
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                  />
                  <select
                    value={cmp.status}
                    onChange={(e) =>
                      updateComplaintStatus(
                        cmp.id,
                        e.target.value as ComplaintStatus,
                        cmpDrafts[cmp.id] ?? cmp.ownerResponse
                      )
                    }
                    className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium"
                  >
                    <option value="open">Open</option>
                    <option value="in_review">In Review</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>
              </div>
            ))}
          </section>
        </div>
      )}

      {/* 7. BUSINESS ANALYTICS */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-emerald-800" />
              <h2 className="font-display text-xl font-bold text-slate-900">
                Business Analytics &amp; PMF Metrics
              </h2>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full lg:w-auto">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {(
                  [
                    { id: 'today', label: t(language, 'periodToday') },
                    { id: '7d', label: t(language, 'period7d') },
                    { id: '30d', label: t(language, 'period30d') },
                    { id: 'month', label: t(language, 'periodMonth') },
                    { id: 'custom', label: t(language, 'periodCustom') },
                  ] as { id: DatePeriod; label: string }[]
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPeriod(p.id)}
                    className={`shrink-0 rounded-lg px-3 min-h-[38px] text-xs font-semibold cursor-pointer ${
                      period === p.id
                        ? 'bg-slate-900 text-white'
                        : 'border border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              {period === 'custom' && (
                <div className="grid grid-cols-2 gap-2 w-full sm:w-auto">
                  <input
                    type="date"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                    className="w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2 min-h-[38px] text-xs"
                  />
                  <input
                    type="date"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    className="w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2 min-h-[38px] text-xs"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Summary KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 min-w-0">
              <p className="text-xs text-slate-500 truncate">Period Revenue</p>
              <p className="mt-1 font-mono text-lg sm:text-xl font-bold text-slate-900 tabular-nums">
                {formatBam(periodFin.totalRevenueBam)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 min-w-0">
              <p className="text-xs text-slate-500 truncate">Avg Serve Time</p>
              <p className="mt-1 font-mono text-lg sm:text-xl font-bold text-emerald-800 tabular-nums">
                {avgServeMin} min
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 min-w-0">
              <p className="text-xs text-slate-500 truncate">Online Card Share</p>
              <p className="mt-1 font-mono text-lg sm:text-xl font-bold text-slate-900 tabular-nums">
                {periodFin.totalRevenueBam > 0
                  ? Math.round((periodFin.cardRevenueBam / periodFin.totalRevenueBam) * 100)
                  : 0}
                %
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 min-w-0">
              <p className="text-xs text-slate-500 truncate">Orders in Period</p>
              <p className="mt-1 font-mono text-lg sm:text-xl font-bold text-slate-900 tabular-nums">
                {filteredOrders.length}
              </p>
            </div>
          </div>

          {/* 4 Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
            <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <h3 className="font-display text-sm font-bold text-slate-900 mb-3">
                Revenue &amp; Payment Split Over Time
              </h3>
              <div className="h-56 sm:h-64 min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={revenueSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} width={40} />
                    <Tooltip />
                    <Bar dataKey="card" name="Online Card" fill="#0D6E52" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="cash" name="Cash" fill="#1E293B" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <h3 className="font-display text-sm font-bold text-slate-900 mb-3">
                Best-Selling Dishes (Units Sold)
              </h3>
              <div className="h-56 sm:h-64 min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={bestSellers} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="name" width={105} tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Bar dataKey="quantity" fill="#0D6E52" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <h3 className="font-display text-sm font-bold text-slate-900 mb-3">
                Peak Business Hours &amp; Payment Methods
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="h-52 sm:h-60 min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={peakHours}>
                      <XAxis dataKey="hour" tick={{ fontSize: 9 }} />
                      <YAxis tick={{ fontSize: 10 }} width={28} />
                      <Tooltip />
                      <Bar dataKey="orders" fill="#D97706" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="h-52 sm:h-60 min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={paymentSplitData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={66}
                        label
                      >
                        {paymentSplitData.map((_, idx) => (
                          <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <h3 className="font-display text-sm font-bold text-slate-900 mb-3">
                Category Revenue &amp; Inventory Consumption
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ul className="divide-y divide-slate-100 text-xs">
                  {categoryPerf.map((c, idx) => (
                    <li key={idx} className="py-2 flex justify-between">
                      <span className="font-medium text-slate-800">{c.category}</span>
                      <span className="font-mono font-bold tabular-nums">
                        {formatBam(c.revenue)}
                      </span>
                    </li>
                  ))}
                </ul>
                <ul className="divide-y divide-slate-100 text-xs">
                  {invConsumption.map((iv, idx) => (
                    <li key={idx} className="py-2 flex justify-between">
                      <span className="font-medium text-slate-800 truncate">{iv.item}</span>
                      <span className="font-mono text-rose-700 font-semibold tabular-nums">
                        -{iv.consumed}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 8. TEAM & RESTAURANT SETTINGS */}
      {activeTab === 'team' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            <h3 className="font-display text-lg font-bold text-slate-900">
              Restaurant &amp; Payment Configuration
            </h3>
            <div className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Restaurant Name
                </label>
                <input
                  type="text"
                  value={restaurant.name}
                  onChange={(e) => updateRestaurantSettings({ name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm min-h-[42px]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Student Discount (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={restaurant.studentDiscountPercent}
                    onChange={(e) =>
                      updateRestaurantSettings({
                        studentDiscountPercent: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    PDV Tax Rate (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={restaurant.taxRatePercent}
                    onChange={(e) =>
                      updateRestaurantSettings({
                        taxRatePercent: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono min-h-[42px]"
                  />
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                <p className="font-semibold text-slate-900">Stripe Online Payment Readiness</p>
                <p className="mt-1 break-words">
                  Mode: <strong className="uppercase">{restaurant.paymentProviderMode}</strong>.
                  To enable live card processing, configure{' '}
                  <code className="font-mono break-all">VITE_STRIPE_PUBLISHABLE_KEY</code> and a backend{' '}
                  <code className="font-mono break-all">/api/create-checkout-session</code> endpoint.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 min-w-0 rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-4 sm:px-5 py-4 flex items-center gap-2">
              <Users className="h-4 w-4 text-emerald-800" />
              <h3 className="font-display text-base font-bold text-slate-900">
                Staff &amp; User Role Assignments
              </h3>
            </div>
            {/* Mobile Staff Cards */}
            <div className="md:hidden divide-y divide-slate-100">
              {users.map((u) => (
                <div key={u.uid} className="p-3.5 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {u.displayName}
                      </p>
                      <p className="text-slate-500 truncate">{u.email}</p>
                    </div>
                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 min-h-[34px] font-medium text-slate-700 shrink-0 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={u.isStudentVerified}
                        onChange={(e) =>
                          updateUserRole(u.uid, u.role, e.target.checked)
                        }
                      />
                      <span>Student</span>
                    </label>
                  </div>
                  <select
                    value={u.role}
                    onChange={(e) =>
                      updateUserRole(
                        u.uid,
                        e.target.value as UserRole,
                        u.isStudentVerified
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 min-h-[42px] text-xs font-medium"
                  >
                    {(['customer', 'waiter', 'chef', 'owner', 'accountant'] as UserRole[]).map(
                      (r) => (
                        <option key={r} value={r}>
                          {getRoleLabel(r, language)}
                        </option>
                      )
                    )}
                  </select>
                </div>
              ))}
            </div>
            {/* Desktop Staff Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.uid}>
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {u.displayName}
                      </td>
                      <td className="px-4 py-3 text-slate-500">{u.email}</td>
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={u.isStudentVerified}
                          onChange={(e) =>
                            updateUserRole(u.uid, u.role, e.target.checked)
                          }
                        />
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={u.role}
                          onChange={(e) =>
                            updateUserRole(
                              u.uid,
                              e.target.value as UserRole,
                              u.isStudentVerified
                            )
                          }
                          className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium"
                        >
                          {(['customer', 'waiter', 'chef', 'owner', 'accountant'] as UserRole[]).map(
                            (r) => (
                              <option key={r} value={r}>
                                {getRoleLabel(r, language)}
                              </option>
                            )
                          )}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MENU ITEM EDIT / CREATE MODAL */}
      {editingDish && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 p-0 sm:p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSaveDish}
            className="w-full max-w-2xl rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 pb-safe space-y-4 shadow-2xl max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {isNewDish ? 'Add Menu Item' : `Edit ${editingDish.nameEn}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingDish(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Name (Bosnian)
                </label>
                <input
                  type="text"
                  required
                  value={editingDish.nameBs}
                  onChange={(e) =>
                    setEditingDish({ ...editingDish, nameBs: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Name (English)
                </label>
                <input
                  type="text"
                  required
                  value={editingDish.nameEn}
                  onChange={(e) =>
                    setEditingDish({ ...editingDish, nameEn: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Name (German)
                </label>
                <input
                  type="text"
                  required
                  value={editingDish.nameDe}
                  onChange={(e) =>
                    setEditingDish({ ...editingDish, nameDe: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Description (BS)
                </label>
                <input
                  type="text"
                  value={editingDish.descriptionBs}
                  onChange={(e) =>
                    setEditingDish({ ...editingDish, descriptionBs: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Description (EN)
                </label>
                <input
                  type="text"
                  value={editingDish.descriptionEn}
                  onChange={(e) =>
                    setEditingDish({ ...editingDish, descriptionEn: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Description (DE)
                </label>
                <input
                  type="text"
                  value={editingDish.descriptionDe}
                  onChange={(e) =>
                    setEditingDish({ ...editingDish, descriptionDe: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Category
                </label>
                <select
                  value={editingDish.categoryId}
                  onChange={(e) =>
                    setEditingDish({ ...editingDish, categoryId: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nameEn}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Price (BAM)
                </label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={editingDish.priceBam}
                  onChange={(e) => {
                    const p = Number(e.target.value);
                    setEditingDish({
                      ...editingDish,
                      priceBam: p,
                      studentPriceBam: roundBam(p * (1 - editingDish.discountPercent / 100)),
                    });
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Student Price (BAM)
                </label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={editingDish.studentPriceBam}
                  onChange={(e) =>
                    setEditingDish({
                      ...editingDish,
                      studentPriceBam: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Prep Min
                </label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={editingDish.prepMinutesEstimate}
                  onChange={(e) =>
                    setEditingDish({
                      ...editingDish,
                      prepMinutesEstimate: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Dish Photography Preset or Image URL
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={editingDish.imageUrl}
                  onChange={(e) =>
                    setEditingDish({ ...editingDish, imageUrl: e.target.value })
                  }
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                >
                  {IMAGE_PRESETS.map((p) => (
                    <option key={p.label} value={p.url}>
                      {p.label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={editingDish.imageUrl}
                  onChange={(e) =>
                    setEditingDish({ ...editingDish, imageUrl: e.target.value })
                  }
                  placeholder="/src/assets/images/... or https://..."
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="flex items-center gap-2 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingDish.isStudentMenu}
                  onChange={(e) =>
                    setEditingDish({ ...editingDish, isStudentMenu: e.target.checked })
                  }
                />
                <span>Featured on Student Menu</span>
              </label>
              <label className="flex items-center gap-2 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingDish.isAvailable}
                  onChange={(e) =>
                    setEditingDish({ ...editingDish, isAvailable: e.target.checked })
                  }
                />
                <span>Available for Ordering</span>
              </label>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Allergens
              </label>
              <div className="flex flex-wrap gap-2">
                {(['gluten', 'dairy', 'nuts', 'eggs', 'soy', 'sesame', 'celery'] as AllergenCode[]).map(
                  (alg) => {
                    const active = editingDish.allergens.includes(alg);
                    return (
                      <button
                        key={alg}
                        type="button"
                        onClick={() =>
                          setEditingDish({
                            ...editingDish,
                            allergens: active
                              ? editingDish.allergens.filter((x) => x !== alg)
                              : [...editingDish.allergens, alg],
                          })
                        }
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                          active
                            ? 'border-rose-600 bg-rose-50 text-rose-900'
                            : 'border-slate-200 text-slate-700'
                        }`}
                      >
                        {alg}
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingDish(null)}
                className="flex-1 rounded-xl border border-slate-200 py-3 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 rounded-xl bg-emerald-800 py-3 text-xs font-semibold text-white hover:bg-emerald-900 cursor-pointer"
              >
                Save Dish
              </button>
            </div>
          </form>
        </div>
      )}

      {/* INVENTORY ITEM MODAL */}
      {editingInv && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 p-0 sm:p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSaveInv}
            className="w-full max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 pb-safe space-y-4 shadow-2xl max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {isNewInv ? 'Add Ingredient' : `Edit ${editingInv.nameEn}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingInv(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <input
              type="text"
              required
              placeholder="Name (English)"
              value={editingInv.nameEn}
              onChange={(e) =>
                setEditingInv({
                  ...editingInv,
                  nameEn: e.target.value,
                  nameBs: editingInv.nameBs || e.target.value,
                  nameDe: editingInv.nameDe || e.target.value,
                })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Supplier"
              value={editingInv.supplier}
              onChange={(e) => setEditingInv({ ...editingInv, supplier: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs text-slate-600 mb-1">Unit</label>
                <select
                  value={editingInv.unit}
                  onChange={(e) =>
                    setEditingInv({ ...editingInv, unit: e.target.value as InventoryUnit })
                  }
                  className="w-full rounded-xl border border-slate-200 px-2 py-2 text-sm"
                >
                  <option value="kg">kg</option>
                  <option value="g">g</option>
                  <option value="l">l</option>
                  <option value="ml">ml</option>
                  <option value="pcs">pcs</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">Stock</label>
                <input
                  type="number"
                  step="0.1"
                  value={editingInv.currentStock}
                  onChange={(e) =>
                    setEditingInv({ ...editingInv, currentStock: Number(e.target.value) })
                  }
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">Min Alert</label>
                <input
                  type="number"
                  step="0.1"
                  value={editingInv.minThreshold}
                  onChange={(e) =>
                    setEditingInv({ ...editingInv, minThreshold: Number(e.target.value) })
                  }
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-sm font-mono"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-emerald-800 py-3 text-xs font-semibold text-white cursor-pointer"
            >
              <CheckCircle2 className="inline h-4 w-4 mr-1" />
              Save Ingredient
            </button>
          </form>
        </div>
      )}
      {/* CATEGORY EDIT / CREATE MODAL */}
      {editingCat && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 p-0 sm:p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSaveCat}
            className="w-full max-w-md rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 pb-safe space-y-4 shadow-2xl max-h-[90dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {isNewCat ? 'Add Category' : `Edit ${editingCat.nameEn}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingCat(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-3">
              <input
                type="text"
                required
                placeholder="Name (Bosnian)"
                value={editingCat.nameBs}
                onChange={(e) => setEditingCat({ ...editingCat, nameBs: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Name (English)"
                value={editingCat.nameEn}
                onChange={(e) => setEditingCat({ ...editingCat, nameEn: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Name (German)"
                value={editingCat.nameDe}
                onChange={(e) => setEditingCat({ ...editingCat, nameDe: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Sort Order</label>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    value={editingCat.sortOrder}
                    onChange={(e) =>
                      setEditingCat({ ...editingCat, sortOrder: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer pt-4">
                  <input
                    type="checkbox"
                    checked={editingCat.isActive}
                    onChange={(e) =>
                      setEditingCat({ ...editingCat, isActive: e.target.checked })
                    }
                  />
                  <span>Active on Menu</span>
                </label>
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCat(null)}
                className="flex-1 rounded-xl border border-slate-200 py-3 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 rounded-xl bg-emerald-800 py-3 text-xs font-semibold text-white hover:bg-emerald-900 cursor-pointer"
              >
                Save Category
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
