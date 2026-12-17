import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  BellRing,
  CheckCircle2,
  Clock,
  Edit3,
  Minus,
  Plus,
  Send,
  Utensils,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  getAllergenLabel,
  getCategoryName,
  getDishName,
  getPaymentMethodLabel,
  getTableStatusLabel,
  getTableZoneLabel,
  t,
  tf,
} from '../i18n/translations';
import { formatBam, roundBam } from '../lib/validation';
import { Order, OrderItem, OrderType } from '../types/models';
import {
  OrderStatusBadge,
  PaymentStatusBadge,
  ReservationStatusBadge,
} from '../components/StatusBadge';

interface WaiterDashboardProps {
  activeTab: string;
  onSelectTab: (tab: string) => void;
}

export const WaiterDashboard: React.FC<WaiterDashboardProps> = ({
  activeTab,
  onSelectTab,
}) => {
  const {
    language,
    tables,
    categories,
    menuItems,
    orders,
    reservations,
    currentUser,
    placeOrder,
    updateOrderStatus,
    recordCashPayment,
    modifyOrderItems,
    updateReservationStatus,
    updateTableStatus,
    showToast,
  } = useApp();

  // POS builder state
  const [posOrderType, setPosOrderType] = useState<OrderType>('dine_in');
  const [posTableId, setPosTableId] = useState<string>(tables[0]?.id || 'tbl_1');
  const [posGuestName, setPosGuestName] = useState<string>('');
  const [posCategory, setPosCategory] = useState<string>('all');
  const [posStudentPricing, setPosStudentPricing] = useState<boolean>(false);
  const [posItems, setPosItems] = useState<OrderItem[]>([]);
  const [posAllergies, setPosAllergies] = useState<string>('');
  const [posInstructions, setPosInstructions] = useState<string>('');
  const [posSubmitting, setPosSubmitting] = useState<boolean>(false);

  // Order modification modal
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [editItems, setEditItems] = useState<OrderItem[]>([]);
  const [editAllergies, setEditAllergies] = useState<string>('');
  const [editInstructions, setEditInstructions] = useState<string>('');

  // History filter
  const [historySearch, setHistorySearch] = useState<string>('');
  // Mobile POS view switcher
  const [mobilePosPane, setMobilePosPane] = useState<'menu' | 'ticket'>('menu');

  const activeOrders = useMemo(
    () =>
      orders
        .filter((o) => !['completed', 'cancelled'].includes(o.status))
        .sort((a, b) => b.occurredAtMs - a.occurredAtMs),
    [orders]
  );

  const readyOrders = activeOrders.filter((o) => o.status === 'ready');

  const historyOrders = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return orders
      .filter((o) => ['completed', 'cancelled'].includes(o.status))
      .filter((o) => {
        if (!q) return true;
        return (
          o.orderCode.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          String(o.tableNumber).includes(q) ||
          `stol ${o.tableNumber}`.includes(q) ||
          `table ${o.tableNumber}`.includes(q)
        );
      })
      .sort((a, b) => b.occurredAtMs - a.occurredAtMs);
  }, [orders, historySearch]);

  const posTotal = useMemo(
    () =>
      roundBam(
        posItems.reduce((acc, it) => acc + it.unitPriceBam * it.quantity, 0)
      ),
    [posItems]
  );

  const addDishToPos = (dishId: string) => {
    const dish = menuItems.find((m) => m.id === dishId);
    if (!dish) return;
    const useStudent = posStudentPricing || dish.isStudentMenu;
    const unitPrice = useStudent ? dish.studentPriceBam : dish.priceBam;

    setPosItems((prev) => {
      const idx = prev.findIndex(
        (x) => x.menuItemId === dish.id && x.isStudentPrice === useStudent
      );
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [
        ...prev,
        {
          menuItemId: dish.id,
          nameBs: dish.nameBs,
          nameEn: dish.nameEn,
          nameDe: dish.nameDe,
          quantity: 1,
          unitPriceBam: unitPrice,
          originalPriceBam: dish.priceBam,
          isStudentPrice: useStudent,
          notes: '',
          allergies: [],
        },
      ];
    });
  };

  const updatePosQty = (idx: number, delta: number) => {
    setPosItems((prev) =>
      prev
        .map((it, i) => (i === idx ? { ...it, quantity: it.quantity + delta } : it))
        .filter((it) => it.quantity > 0)
    );
  };

  const handleDispatchToKitchen = async (e: React.FormEvent) => {
    e.preventDefault();
    if (posItems.length === 0 || posSubmitting) return;
    setPosSubmitting(true);
    try {
      const tbl = tables.find((x) => x.id === posTableId);
      const created = await placeOrder({
        customerName: posGuestName.trim() || t(language, 'walkInGuest'),
        orderType: posOrderType,
        tableId: posOrderType === 'dine_in' ? tbl?.id || 'tbl_1' : '',
        tableNumber: posOrderType === 'dine_in' ? tbl?.number || 1 : 0,
        items: posItems,
        allergiesSummary: posAllergies,
        specialInstructions: posInstructions,
        paymentMethod: 'cash',
        paymentStatus: 'pending',
        paymentProvider: 'cash_register',
        referenceCode: 'PENDING-CASH',
        waiterId: currentUser.uid,
      });
      setPosItems([]);
      setPosGuestName('');
      setPosAllergies('');
      setPosInstructions('');
      showToast(tf(language, 'toastDispatchedKitchen', { code: created.orderCode }));
      onSelectTab('orders');
    } finally {
      setPosSubmitting(false);
    }
  };

  const startEditOrder = (order: Order) => {
    setEditingOrder(order);
    setEditItems(order.items.map((x) => ({ ...x })));
    setEditAllergies(order.allergiesSummary);
    setEditInstructions(order.specialInstructions);
  };

  const saveEditOrder = async () => {
    if (!editingOrder || editItems.length === 0) return;
    await modifyOrderItems(
      editingOrder.id,
      editItems,
      editInstructions,
      editAllergies
    );
    showToast(tf(language, 'toastOrderUpdated', { code: editingOrder.orderCode }));
    setEditingOrder(null);
  };

  return (
    <div className="space-y-6">
      {/* Ready-for-Pickup Banner across all Waiter tabs */}
      {readyOrders.length > 0 && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BellRing className="h-5 w-5 text-emerald-800 shrink-0" />
            <div>
              <p className="text-sm font-bold text-emerald-950">
                {tf(language, 'readyPassBanner', { count: readyOrders.length })}
              </p>
              <p className="text-xs text-emerald-800">
                {readyOrders
                  .map(
                    (o) =>
                      `${o.orderCode} (${
                        o.orderType === 'dine_in'
                          ? `${t(language, 'tableLabel')} ${o.tableNumber}`
                          : t(language, 'takeaway')
                      })`
                  )
                  .join(' · ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSelectTab('orders')}
            className="rounded-xl bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 min-h-[44px] cursor-pointer shrink-0"
          >
            {t(language, 'serveNow')}
          </button>
        </div>
      )}

      {/* TAB 1: TABLES & RESERVATIONS OVERVIEW */}
      {activeTab === 'tables' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-slate-900">
              {t(language, 'floorTableOverview')}
            </h2>
            <button
              type="button"
              onClick={() => onSelectTab('pos')}
              className="rounded-xl bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 min-h-[44px] cursor-pointer"
            >
              + {t(language, 'nav_pos')}
            </button>
          </div>

          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {tables.map((tbl) => {
              const tableOrder = activeOrders.find(
                (o) => o.tableId === tbl.id || o.tableNumber === tbl.number
              );
              const isOccupied = tbl.status === 'occupied' || !!tableOrder;
              const isReserved = !isOccupied && tbl.status === 'reserved';

              return (
                <div
                  key={tbl.id}
                  className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 bg-white min-w-0 ${
                    isOccupied
                      ? 'border-amber-300'
                      : isReserved
                      ? 'border-indigo-300'
                      : 'border-slate-200'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-base sm:text-lg font-bold text-slate-900 truncate">
                        {tbl.label}
                      </span>
                      <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                        {tbl.capacity}p
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {getTableZoneLabel(tbl.zone, language)}
                    </p>

                    <div className="mt-3">
                      {tableOrder ? (
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-1">
                            <span className="font-mono text-xs font-bold text-slate-900">
                              {tableOrder.orderCode}
                            </span>
                            <OrderStatusBadge status={tableOrder.status} lang={language} />
                          </div>
                          <p className="font-mono text-xs text-slate-600 tabular-nums">
                            {formatBam(tableOrder.totalBam)}
                          </p>
                        </div>
                      ) : (
                        <span className="text-xs font-medium text-slate-600">
                          {getTableStatusLabel(tbl.status, language)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setPosOrderType('dine_in');
                        setPosTableId(tbl.id);
                        onSelectTab('pos');
                      }}
                      className="flex-1 rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 min-h-[44px] cursor-pointer"
                    >
                      {t(language, 'newOrderBtn')}
                    </button>
                    {tbl.status !== 'available' && !tableOrder && (
                      <button
                        type="button"
                        onClick={() => updateTableStatus(tbl.id, 'available', '')}
                        className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[44px] cursor-pointer"
                      >
                        {t(language, 'freeTableBtn')}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Upcoming Reservations for Waiter */}
          <section className="space-y-3">
            <h3 className="font-display text-lg font-bold text-slate-900">
              {t(language, 'tableReservations')}
            </h3>
            <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
              {reservations.map((r) => (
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
                      {r.date} · {r.timeSlot} · {r.partySize} {t(language, 'guestsLabel')} ·{' '}
                      {t(language, 'tableLabel')} {r.tableNumber}
                    </p>
                    {r.notes && <p className="mt-1 text-xs text-slate-600">{r.notes}</p>}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {r.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => updateReservationStatus(r.id, 'confirmed')}
                        className="rounded-xl border border-emerald-700 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 min-h-[44px] cursor-pointer"
                      >
                        {t(language, 'confirmBtn')}
                      </button>
                    )}
                    {(r.status === 'confirmed' || r.status === 'pending') && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            updateReservationStatus(r.id, 'seated');
                            if (r.tableId) updateTableStatus(r.tableId, 'occupied', '');
                          }}
                          className="rounded-xl bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-900 min-h-[44px] cursor-pointer"
                        >
                          {t(language, 'seatGuestsBtn')}
                        </button>
                        <button
                          type="button"
                          onClick={() => updateReservationStatus(r.id, 'cancelled')}
                          className="rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 min-h-[44px] cursor-pointer"
                        >
                          {t(language, 'cancel')}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: TABLET-OPTIMIZED POS ORDER ENTRY */}
      {activeTab === 'pos' && (
        <div className={`space-y-4 ${posItems.length > 0 && mobilePosPane === 'menu' ? 'pb-16 lg:pb-0' : ''}`}>
          {/* Mobile POS Menu / Ticket Toggle */}
          <div className="lg:hidden grid grid-cols-2 gap-1.5 rounded-xl bg-slate-200/70 p-1">
            <button
              type="button"
              onClick={() => setMobilePosPane('menu')}
              className={`rounded-lg py-2.5 text-xs font-semibold min-h-[42px] cursor-pointer ${
                mobilePosPane === 'menu'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              {t(language, 'nav_menu')}
            </button>
            <button
              type="button"
              onClick={() => setMobilePosPane('ticket')}
              className={`rounded-lg py-2.5 text-xs font-semibold min-h-[42px] cursor-pointer ${
                mobilePosPane === 'ticket'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              {t(language, 'ticketLabel')} ({posItems.reduce((a, b) => a + b.quantity, 0)} · {formatBam(posTotal)})
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Menu Selector */}
          <div className={`lg:col-span-7 space-y-4 min-w-0 ${mobilePosPane === 'ticket' ? 'hidden lg:block' : ''}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold text-slate-900">
                {t(language, 'nav_pos')}
              </h2>
              <button
                type="button"
                onClick={() => setPosStudentPricing((v) => !v)}
                className={`rounded-xl border px-3.5 py-2 text-xs font-semibold min-h-[44px] cursor-pointer ${
                  posStudentPricing
                    ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                {posStudentPricing ? t(language, 'studentPricingOn') : t(language, 'standardPricing')}
              </button>
            </div>

            <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0 pb-1">
              <button
                type="button"
                onClick={() => setPosCategory('all')}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold min-h-[44px] whitespace-nowrap shrink-0 cursor-pointer ${
                  posCategory === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700'
                }`}
              >
                {t(language, 'allCategories')}
              </button>
              {categories
                .filter((c) => c.isActive)
                .map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setPosCategory(cat.id)}
                    className={`rounded-lg px-3.5 py-2 text-xs font-semibold min-h-[44px] whitespace-nowrap shrink-0 cursor-pointer ${
                      posCategory === cat.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-white border border-slate-200 text-slate-700'
                    }`}
                  >
                    {getCategoryName(cat, language)}
                  </button>
                ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {menuItems
                .filter((m) => m.isAvailable && (posCategory === 'all' || m.categoryId === posCategory))
                .map((dish) => {
                  const unitPrice =
                    posStudentPricing || dish.isStudentMenu
                      ? dish.studentPriceBam
                      : dish.priceBam;
                  return (
                    <button
                      key={dish.id}
                      type="button"
                      onClick={() => addDishToPos(dish.id)}
                      className="text-left rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 hover:border-emerald-700 hover:bg-emerald-50/30 transition-colors min-h-[78px] flex flex-col justify-between cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-sm text-slate-900">
                          {getDishName(dish, language)}
                        </span>
                        <span className="font-mono text-sm font-bold text-emerald-800 tabular-nums shrink-0">
                          {formatBam(unitPrice)}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                        <span className="truncate">
                          {dish.allergens.length > 0
                            ? `${t(language, 'allergensLabel')}: ${dish.allergens
                                .map((a) => getAllergenLabel(a, language))
                                .join(', ')}`
                            : t(language, 'noMajorAllergens')}
                        </span>
                        <Plus className="h-4 w-4 text-emerald-800 shrink-0" />
                      </div>
                    </button>
                  );
                })}
            </div>
          </div>

          {/* Right Ticket Builder */}
          <form
            onSubmit={handleDispatchToKitchen}
            className={`lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4 h-fit lg:sticky lg:top-20 ${
              mobilePosPane === 'menu' ? 'hidden lg:block' : ''
            }`}
          >
            <h3 className="font-display text-lg font-bold text-slate-900">
              {t(language, 'currentTicket')}
            </h3>

            <div className="grid grid-cols-2 gap-2">
              {(['dine_in', 'takeaway'] as OrderType[]).map((ot) => (
                <button
                  key={ot}
                  type="button"
                  onClick={() => setPosOrderType(ot)}
                  className={`rounded-xl border py-2.5 text-xs font-semibold min-h-[44px] cursor-pointer ${
                    posOrderType === ot
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 text-slate-700'
                  }`}
                >
                  {ot === 'dine_in' ? t(language, 'dineIn') : t(language, 'takeaway')}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {posOrderType === 'dine_in' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    {t(language, 'tableLabel')}
                  </label>
                  <select
                    value={posTableId}
                    onChange={(e) => setPosTableId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm min-h-[44px]"
                  >
                    {tables.map((tbl) => (
                      <option key={tbl.id} value={tbl.id}>
                        {tbl.label} ({getTableZoneLabel(tbl.zone, language)})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className={posOrderType === 'takeaway' ? 'col-span-2' : ''}>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {t(language, 'guestName')}
                </label>
                <input
                  type="text"
                  value={posGuestName}
                  onChange={(e) => setPosGuestName(e.target.value)}
                  placeholder={t(language, 'walkInGuest')}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm min-h-[44px]"
                />
              </div>
            </div>

            {posItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                {t(language, 'tapDishesHint')}
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                {posItems.map((it, idx) => (
                  <li key={idx} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {getDishName(it, language)}
                      </p>
                      <p className="font-mono text-xs text-slate-500 tabular-nums">
                        {formatBam(it.unitPriceBam)} / {t(language, 'eachLabel')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => updatePosQty(idx, -1)}
                        className="h-10 w-10 rounded-lg border border-slate-200 flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="font-mono text-sm font-bold w-6 text-center tabular-nums">
                        {it.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updatePosQty(idx, 1)}
                        className="h-10 w-10 rounded-lg border border-slate-200 flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div>
              <label className="block text-xs font-semibold text-rose-800 mb-1">
                {t(language, 'allergyWarningsKitchen')}
              </label>
              <input
                type="text"
                value={posAllergies}
                onChange={(e) => setPosAllergies(e.target.value)}
                placeholder={t(language, 'allergyWarningsPlaceholder')}
                className="w-full rounded-xl border border-rose-200 bg-rose-50/40 px-3 py-2 text-sm min-h-[44px]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t(language, 'specialInstructions')}
              </label>
              <input
                type="text"
                value={posInstructions}
                onChange={(e) => setPosInstructions(e.target.value)}
                placeholder={t(language, 'posInstructionsPlaceholder')}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm min-h-[44px]"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-200">
              <span className="text-sm font-semibold text-slate-600">
                {t(language, 'total')}
              </span>
              <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                {formatBam(posTotal)}
              </span>
            </div>

            <button
              type="submit"
              disabled={posItems.length === 0 || posSubmitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 py-3.5 text-sm font-semibold text-white hover:bg-emerald-900 min-h-[48px] cursor-pointer disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span>{t(language, 'sendToKitchen')}</span>
            </button>
          </form>
          </div>

          {/* Mobile Sticky Ticket Shortcut Bar */}
          {posItems.length > 0 && mobilePosPane === 'menu' && (
            <div className="fixed bottom-[calc(4.35rem+env(safe-area-inset-bottom,0px))] inset-x-3 z-20 lg:hidden">
              <button
                type="button"
                onClick={() => setMobilePosPane('ticket')}
                className="w-full flex items-center justify-between rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white shadow-xl min-h-[48px] cursor-pointer"
              >
                <span>
                  {t(language, 'currentTicket')} ({posItems.reduce((a, b) => a + b.quantity, 0)})
                </span>
                <span className="font-mono font-bold text-emerald-300 tabular-nums">
                  {formatBam(posTotal)} →
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ACTIVE ORDERS & CASH COLLECTION */}
      {activeTab === 'orders' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-slate-900">
              {t(language, 'activeOrdersTitle')} ({activeOrders.length})
            </h2>
            <button
              type="button"
              onClick={() => onSelectTab('pos')}
              className="rounded-xl bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white min-h-[44px] cursor-pointer"
            >
              + {t(language, 'nav_pos')}
            </button>
          </div>

          {activeOrders.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              {t(language, 'noActiveOrders')}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeOrders.map((order) => (
                <div
                  key={order.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                            {order.orderCode}
                          </span>
                          <span className="text-xs font-semibold text-slate-700">
                            ·{' '}
                            {order.orderType === 'dine_in'
                              ? `${t(language, 'tableLabel')} ${order.tableNumber}`
                              : t(language, 'takeaway')}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {order.customerName} ·{' '}
                          {new Date(order.occurredAtMs).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <OrderStatusBadge status={order.status} lang={language} />
                        <PaymentStatusBadge status={order.paymentStatus} lang={language} />
                      </div>
                    </div>

                    {order.allergiesSummary && (
                      <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 flex items-center gap-2 text-xs font-bold text-rose-900">
                        <AlertTriangle className="h-4 w-4 text-rose-700 shrink-0" />
                        <span>
                          {t(language, 'allergyAlert')}: {order.allergiesSummary}
                        </span>
                      </div>
                    )}

                    <ul className="divide-y divide-slate-100 text-sm">
                      {order.items.map((it, idx) => (
                        <li key={idx} className="py-1.5 flex justify-between gap-2">
                          <span>
                            <span className="font-mono font-bold tabular-nums">
                              {it.quantity}×
                            </span>{' '}
                            {getDishName(it, language)}
                            {it.notes && (
                              <span className="text-xs text-slate-500"> · {it.notes}</span>
                            )}
                          </span>
                          <span className="font-mono text-xs tabular-nums text-slate-600">
                            {formatBam(it.unitPriceBam * it.quantity)}
                          </span>
                        </li>
                      ))}
                    </ul>

                    {order.specialInstructions && (
                      <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                        {t(language, 'notePrefix')} {order.specialInstructions}
                      </p>
                    )}

                    <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                      <span className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {order.estimatedPrepMinutes > 0
                          ? `${t(language, 'etaPrefix')} ${order.estimatedPrepMinutes} ${t(language, 'minutes')}`
                          : t(language, 'awaitingKitchenEta')}
                      </span>
                      <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                        {formatBam(order.totalBam)}
                      </span>
                    </div>
                  </div>

                  {/* Touch-friendly Waiter Action Buttons */}
                  <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-100">
                    {['new', 'accepted'].includes(order.status) && (
                      <button
                        type="button"
                        onClick={() => startEditOrder(order)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 min-h-[44px] cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>{t(language, 'modifyBtn')}</span>
                      </button>
                    )}

                    {order.status === 'ready' && (
                      <button
                        type="button"
                        onClick={() => updateOrderStatus(order.id, 'served')}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 min-h-[44px] cursor-pointer"
                      >
                        <Utensils className="h-4 w-4" />
                        <span>{t(language, 'markServed')}</span>
                      </button>
                    )}

                    {order.paymentStatus === 'pending' && (
                      <button
                        type="button"
                        onClick={() => recordCashPayment(order.id)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 min-h-[44px] cursor-pointer"
                      >
                        <Banknote className="h-4 w-4" />
                        <span>{t(language, 'recordCashPayment')}</span>
                      </button>
                    )}

                    {order.status === 'served' && order.paymentStatus === 'completed' && (
                      <button
                        type="button"
                        onClick={() => updateOrderStatus(order.id, 'completed')}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-700 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 min-h-[44px] cursor-pointer"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>{t(language, 'completeOrder')}</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: WAITER ORDER HISTORY */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-display text-xl font-bold text-slate-900">
              {t(language, 'orderHistory')}
            </h2>
            <input
              type="text"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder={t(language, 'searchOrderGuestTable')}
              className="w-full sm:w-72 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm min-h-[44px]"
            />
          </div>

          {/* Mobile Order History Cards */}
          <div className="md:hidden space-y-3">
            {historyOrders.map((o) => (
              <div
                key={o.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                    {o.orderCode}
                  </span>
                  <OrderStatusBadge status={o.status} lang={language} />
                </div>
                <p className="text-xs text-slate-600">
                  {o.orderType === 'dine_in'
                    ? `${t(language, 'tableLabel')} ${o.tableNumber}`
                    : t(language, 'takeaway')}{' '}
                  · {o.customerName}
                </p>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                  <span className="text-slate-500">
                    {getPaymentMethodLabel(o.paymentMethod, language)}
                  </span>
                  <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                    {formatBam(o.totalBam)}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">{t(language, 'colOrderId')}</th>
                  <th className="px-4 py-3">{t(language, 'colTableGuest')}</th>
                  <th className="px-4 py-3">{t(language, 'colPayment')}</th>
                  <th className="px-4 py-3">{t(language, 'colStatus')}</th>
                  <th className="px-4 py-3 text-right">{t(language, 'colTotal')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {historyOrders.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-slate-900 tabular-nums">
                      {o.orderCode}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {o.orderType === 'dine_in'
                        ? `${t(language, 'tableLabel')} ${o.tableNumber}`
                        : t(language, 'takeaway')}{' '}
                      · {o.customerName}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {getPaymentMethodLabel(o.paymentMethod, language)}
                    </td>
                    <td className="px-4 py-3">
                      <OrderStatusBadge status={o.status} lang={language} />
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-bold text-slate-900 tabular-nums">
                      {formatBam(o.totalBam)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODIFY ORDER MODAL */}
      {editingOrder && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 p-0 sm:p-4 backdrop-blur-xs">
          <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 pb-safe space-y-4 shadow-2xl max-h-[90dvh] overflow-y-auto">
            <div className="w-10 h-1 rounded-full bg-slate-200 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {t(language, 'modifyOrderTitle')} {editingOrder.orderCode}
              </h3>
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <ul className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
              {editItems.map((it, idx) => (
                <li key={idx} className="py-2 flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-slate-900">
                    {getDishName(it, language)}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setEditItems((prev) =>
                          prev
                            .map((x, i) =>
                              i === idx ? { ...x, quantity: x.quantity - 1 } : x
                            )
                            .filter((x) => x.quantity > 0)
                        )
                      }
                      className="h-9 w-9 rounded-lg border border-slate-200 flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="font-mono text-sm font-bold w-6 text-center tabular-nums">
                      {it.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditItems((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, quantity: x.quantity + 1 } : x
                          )
                        )
                      }
                      className="h-9 w-9 rounded-lg border border-slate-200 flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            <div>
              <label className="block text-xs font-semibold text-rose-800 mb-1">
                {t(language, 'allergyWarningsLabel')}
              </label>
              <input
                type="text"
                value={editAllergies}
                onChange={(e) => setEditAllergies(e.target.value)}
                className="w-full rounded-xl border border-rose-200 px-3 py-2 text-sm min-h-[44px]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t(language, 'specialInstructions')}
              </label>
              <input
                type="text"
                value={editInstructions}
                onChange={(e) => setEditInstructions(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm min-h-[44px]"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                className="flex-1 rounded-xl border border-slate-200 py-3 text-sm font-semibold text-slate-700 cursor-pointer"
              >
                {t(language, 'cancel')}
              </button>
              <button
                type="button"
                onClick={saveEditOrder}
                disabled={editItems.length === 0}
                className="flex-1 rounded-xl bg-emerald-800 py-3 text-sm font-semibold text-white hover:bg-emerald-900 cursor-pointer disabled:opacity-50"
              >
                {t(language, 'save')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
