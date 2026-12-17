import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  PackageMinus,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getAllergenLabel, getDishName, getInventoryName, t, tf } from '../i18n/translations';
import { playKitchenChime } from '../lib/soundAlert';
import { Order } from '../types/models';
import { OrderStatusBadge } from '../components/StatusBadge';

interface KitchenDisplayProps {
  activeTab: string;
}

export const KitchenDisplay: React.FC<KitchenDisplayProps> = ({ activeTab }) => {
  const {
    language,
    orders,
    inventory,
    soundEnabled,
    setSoundEnabled,
    updateOrderStatus,
    recordInventoryMovement,
    showToast,
  } = useApp();

  const [statusFilter, setStatusFilter] = useState<string>('active');
  const [etaDrafts, setEtaDrafts] = useState<Record<string, number>>({});
  const [nowTick, setNowTick] = useState<number>(Date.now());
  const prevNewCountRef = useRef<number>(0);

  // Live 15s clock tick for accurate kitchen elapsed timers
  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);

  const kdsOrders = useMemo(() => {
    const active = orders.filter((o) =>
      ['new', 'accepted', 'preparing', 'ready'].includes(o.status)
    );
    const sorted = [...active].sort((a, b) => a.occurredAtMs - b.occurredAtMs);
    if (statusFilter === 'active') return sorted;
    return sorted.filter((o) => o.status === statusFilter);
  }, [orders, statusFilter]);

  const newOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'new').length,
    [orders]
  );

  // Sound alert when new orders arrive
  useEffect(() => {
    if (newOrdersCount > prevNewCountRef.current && soundEnabled) {
      playKitchenChime();
    }
    prevNewCountRef.current = newOrdersCount;
  }, [newOrdersCount, soundEnabled]);

  const getEtaForOrder = (order: Order): number => {
    if (etaDrafts[order.id] !== undefined) return etaDrafts[order.id];
    if (order.estimatedPrepMinutes > 0) return order.estimatedPrepMinutes;
    return 15;
  };

  const handleAcceptOrder = async (order: Order) => {
    const eta = Math.max(1, getEtaForOrder(order));
    await updateOrderStatus(
      order.id,
      'accepted',
      eta,
      tf(language, 'historyAcceptedEta', { eta })
    );
    showToast(tf(language, 'toastOrderAcceptedEta', { code: order.orderCode, eta }));
  };

  const handleStartPrep = async (order: Order) => {
    const eta = Math.max(1, getEtaForOrder(order));
    await updateOrderStatus(
      order.id,
      'preparing',
      eta,
      tf(language, 'historyMovedTo', { status: t(language, 'status_preparing') })
    );
    showToast(tf(language, 'toastOrderPreparing', { code: order.orderCode }));
  };

  const handleMarkReady = async (order: Order) => {
    await updateOrderStatus(
      order.id,
      'ready',
      order.estimatedPrepMinutes,
      tf(language, 'historyMovedTo', { status: t(language, 'status_ready') })
    );
    showToast(tf(language, 'toastOrderReadyWaiter', { code: order.orderCode }));
  };

  // Quick stock consumption in KDS Stock tab
  const [consumeId, setConsumeId] = useState<string>('');
  const [consumeQty, setConsumeQty] = useState<number>(1);
  const [consumeReason, setConsumeReason] = useState<string>('');
  const activeConsumeId = consumeId || inventory[0]?.id || '';

  const handleKitchenConsume = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConsumeId || consumeQty <= 0) return;
    await recordInventoryMovement(
      activeConsumeId,
      'consumed',
      consumeQty,
      consumeReason.trim() || t(language, 'kitchenPrepBatchPlaceholder')
    );
    setConsumeQty(1);
    setConsumeReason('');
    showToast(t(language, 'toastStockUpdated'));
  };

  return (
    <div className="space-y-6">
      {activeTab === 'kds' && (
        <>
          {/* KDS Control Strip */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white shrink-0">
                  <ChefHat className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 truncate">
                    {t(language, 'kdsTitle')}
                  </h2>
                  <p className="text-xs text-slate-500 font-mono tabular-nums truncate">
                    {kdsOrders.length} {t(language, 'kdsActiveCount')} · {newOrdersCount}{' '}
                    {t(language, 'kdsAwaitingCount')}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSoundEnabled(!soundEnabled)}
                aria-label={t(language, 'soundAlerts')}
                className={`md:hidden inline-flex items-center justify-center rounded-xl border h-11 w-11 shrink-0 cursor-pointer ${
                  soundEnabled
                    ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
              {(
                [
                  { id: 'active', label: t(language, 'kdsAllActive') },
                  { id: 'new', label: t(language, 'status_new') },
                  { id: 'accepted', label: t(language, 'status_accepted') },
                  { id: 'preparing', label: t(language, 'status_preparing') },
                  { id: 'ready', label: t(language, 'status_ready') },
                ] as { id: string; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold min-h-[42px] cursor-pointer whitespace-nowrap shrink-0 ${
                    statusFilter === tab.id
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {tab.label}
                </button>
              ))}

              <button
                type="button"
                onClick={() => setSoundEnabled(!soundEnabled)}
                className={`hidden md:inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold min-h-[42px] cursor-pointer whitespace-nowrap shrink-0 ${
                  soundEnabled
                    ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                {soundEnabled ? (
                  <Volume2 className="h-4 w-4" />
                ) : (
                  <VolumeX className="h-4 w-4" />
                )}
                <span>{t(language, 'soundAlerts')}</span>
              </button>
            </div>
          </div>

          {/* KDS Ticket Cards Grid (Landscape Tablet & Wide Monitor Optimized) */}
          {kdsOrders.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
              <p className="mt-3 font-display text-base font-semibold text-slate-900">
                {t(language, 'kdsAllCleared')}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {t(language, 'kdsEmptySub')}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {kdsOrders.map((order) => {
                const elapsedMin = Math.max(
                  0,
                  Math.floor((nowTick - order.occurredAtMs) / 60000)
                );
                const urgent = elapsedMin >= 18;
                const etaVal = getEtaForOrder(order);

                return (
                  <article
                    key={order.id}
                    className={`rounded-2xl border bg-white flex flex-col justify-between overflow-hidden ${
                      order.status === 'new'
                        ? 'border-sky-400 ring-1 ring-sky-200'
                        : order.status === 'preparing'
                        ? 'border-amber-300'
                        : order.status === 'ready'
                        ? 'border-emerald-400'
                        : 'border-slate-200'
                    }`}
                  >
                    <div>
                      {/* Ticket Header */}
                      <div className="border-b border-slate-100 bg-slate-50 px-4 py-3 flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-base sm:text-lg font-bold text-slate-900 tabular-nums">
                              {order.orderCode}
                            </span>
                            <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-semibold text-white whitespace-nowrap">
                              {order.orderType === 'dine_in'
                                ? `${t(language, 'tableLabel')} ${order.tableNumber}`
                                : t(language, 'takeaway')}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                            {new Date(order.occurredAtMs).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}{' '}
                            · {order.customerName}
                          </p>
                        </div>

                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <OrderStatusBadge status={order.status} lang={language} />
                          <span
                            className={`font-mono text-xs font-bold tabular-nums flex items-center gap-1 whitespace-nowrap ${
                              urgent ? 'text-rose-700' : 'text-slate-600'
                            }`}
                          >
                            <Clock className="h-3 w-3" />
                            {elapsedMin} {t(language, 'minutes')} {t(language, 'elapsedLabel')}
                          </span>
                        </div>
                      </div>

                      {/* Ticket Body */}
                      <div className="p-4 space-y-3">
                        {/* Prominent Allergy Warning */}
                        {(order.allergiesSummary ||
                          order.items.some((i) => i.allergies.length > 0)) && (
                          <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 flex items-start gap-2 text-xs font-bold text-rose-900">
                            <AlertTriangle className="h-4 w-4 text-rose-700 shrink-0 mt-0.5" />
                            <div>
                              <p>{t(language, 'allergyAlert')}</p>
                              <p className="font-medium mt-0.5">
                                {order.allergiesSummary ||
                                  order.items.flatMap((i) => i.allergies).join(', ')}
                              </p>
                            </div>
                          </div>
                        )}

                        {/* Ordered Items */}
                        <ul className="divide-y divide-slate-100">
                          {order.items.map((it, idx) => (
                            <li key={idx} className="py-2">
                              <div className="flex items-start gap-2.5">
                                <span className="font-mono text-base font-bold text-emerald-800 tabular-nums shrink-0">
                                  {it.quantity}×
                                </span>
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-slate-900">
                                    {getDishName(it, language)}
                                  </p>
                                  {it.notes && (
                                    <p className="text-xs font-medium text-amber-800 mt-0.5">
                                      {t(language, 'modPrefix')} {it.notes}
                                    </p>
                                  )}
                                  {it.allergies.length > 0 && (
                                    <p className="text-xs font-semibold text-rose-700 mt-0.5">
                                      {t(language, 'allergyColon')}{' '}
                                      {it.allergies
                                        .map((a) => getAllergenLabel(a, language))
                                        .join(', ')}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </li>
                          ))}
                        </ul>

                        {order.specialInstructions && (
                          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-950">
                            {t(language, 'kitchenNotePrefix')} {order.specialInstructions}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Ticket Footer Actions */}
                    <div className="border-t border-slate-100 p-4 bg-slate-50/70 space-y-3">
                      {order.status === 'new' && (
                        <>
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-700">
                              {t(language, 'prepTimeInput')}:
                            </span>
                            <div className="grid grid-cols-5 gap-1.5 w-full sm:w-auto">
                              {[10, 15, 20, 30].map((preset) => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() =>
                                    setEtaDrafts((prev) => ({
                                      ...prev,
                                      [order.id]: preset,
                                    }))
                                  }
                                  className={`rounded-lg px-2 py-2 font-mono text-xs font-semibold min-h-[42px] cursor-pointer ${
                                    etaVal === preset
                                      ? 'bg-slate-900 text-white'
                                      : 'border border-slate-200 bg-white text-slate-700'
                                  }`}
                                >
                                  {preset}m
                                </button>
                              ))}
                              <input
                                type="number"
                                min={1}
                                max={180}
                                value={etaVal}
                                onChange={(e) =>
                                  setEtaDrafts((prev) => ({
                                    ...prev,
                                    [order.id]: Math.max(1, Number(e.target.value) || 1),
                                  }))
                                }
                                className="w-full min-w-0 rounded-lg border border-slate-200 bg-white px-1.5 py-2 text-center font-mono text-xs font-bold tabular-nums min-h-[42px]"
                              />
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAcceptOrder(order)}
                            className="w-full rounded-xl bg-sky-700 py-3 text-sm font-semibold text-white hover:bg-sky-800 min-h-[48px] cursor-pointer"
                          >
                            {t(language, 'acceptOrder')} ({etaVal} min)
                          </button>
                        </>
                      )}

                      {order.status === 'accepted' && (
                        <button
                          type="button"
                          onClick={() => handleStartPrep(order)}
                          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 py-3 text-sm font-semibold text-white hover:bg-amber-700 min-h-[48px] cursor-pointer"
                        >
                          <Flame className="h-4 w-4" />
                          <span>{t(language, 'startPrep')}</span>
                        </button>
                      )}

                      {order.status === 'preparing' && (
                        <button
                          type="button"
                          onClick={() => handleMarkReady(order)}
                          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 py-3 text-sm font-semibold text-white hover:bg-emerald-900 min-h-[48px] cursor-pointer"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>{t(language, 'markReady')}</span>
                        </button>
                      )}

                      {order.status === 'ready' && (
                        <div className="text-center text-xs font-semibold text-emerald-800 py-2">
                          {tf(language, 'waitingWaiterPickup', { eta: order.estimatedPrepMinutes })}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* KITCHEN STOCK QUICK UPDATE TAB (HTA Step 4) */}
      {activeTab === 'stock' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleKitchenConsume}
            className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-5 space-y-4 h-fit"
          >
            <div className="flex items-center gap-2">
              <PackageMinus className="h-5 w-5 text-emerald-800" />
              <h3 className="font-display text-lg font-bold text-slate-900">
                {t(language, 'consumeStock')}
              </h3>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t(language, 'ingredientLabel')}
              </label>
              <select
                value={activeConsumeId}
                onChange={(e) => setConsumeId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm min-h-[44px]"
              >
                {inventory.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {getInventoryName(inv, language)} ({inv.currentStock} {inv.unit})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t(language, 'consumedQuantityLabel')}
              </label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                required
                value={consumeQty}
                onChange={(e) => setConsumeQty(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums min-h-[44px]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t(language, 'reasonLabel')}
              </label>
              <input
                type="text"
                value={consumeReason}
                onChange={(e) => setConsumeReason(e.target.value)}
                placeholder={t(language, 'kitchenPrepBatchPlaceholder')}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm min-h-[44px]"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white hover:bg-slate-800 min-h-[44px] cursor-pointer"
            >
              {t(language, 'recordUsageBtn')}
            </button>
          </form>

          <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {t(language, 'kitchenInventoryLevels')}
              </h3>
            </div>
            {/* Mobile Stock Cards */}
            <div className="sm:hidden divide-y divide-slate-100">
              {inventory.map((inv) => {
                const isLow = inv.currentStock <= inv.minThreshold;
                return (
                  <div key={inv.id} className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {getInventoryName(inv, language)}
                      </p>
                      <p className="font-mono text-xs text-slate-500 tabular-nums mt-0.5">
                        {t(language, 'minPrefix')} {inv.minThreshold} {inv.unit}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                        {inv.currentStock} {inv.unit}
                      </p>
                      {isLow ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700">
                          <AlertTriangle className="h-3 w-3" /> {t(language, 'lowBadge')}
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-emerald-800">
                          {t(language, 'healthyBadge')}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">{t(language, 'ingredientLabel')}</th>
                    <th className="px-4 py-3 text-right">{t(language, 'colStock')}</th>
                    <th className="px-4 py-3 text-right">{t(language, 'colThreshold')}</th>
                    <th className="px-4 py-3">{t(language, 'colStatus')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {inventory.map((inv) => {
                    const isLow = inv.currentStock <= inv.minThreshold;
                    return (
                      <tr key={inv.id}>
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {getInventoryName(inv, language)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-bold tabular-nums">
                          {inv.currentStock} {inv.unit}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-slate-500 tabular-nums">
                          {inv.minThreshold} {inv.unit}
                        </td>
                        <td className="px-4 py-3">
                          {isLow ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-800">
                              <AlertTriangle className="h-3 w-3" /> {t(language, 'lowStockBadge')}
                            </span>
                          ) : (
                            <span className="text-xs font-medium text-emerald-800">
                              {t(language, 'healthyBadge')}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
