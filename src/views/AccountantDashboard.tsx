import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BookmarkCheck,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  getPaymentMethodLabel,
  getPaymentStatusLabel,
  getReportPeriodLabel,
  t,
} from '../i18n/translations';
import {
  buildRevenueSeries,
  computeFinancialTotals,
  DatePeriod,
  exportFinancialPdf,
  exportTransactionsCsv,
  getDateBounds,
} from '../lib/analytics';
import { formatBam, roundBam } from '../lib/validation';
import { PaymentStatusBadge } from '../components/StatusBadge';

interface AccountantDashboardProps {
  activeTab: string;
}

export const AccountantDashboard: React.FC<AccountantDashboardProps> = ({ activeTab }) => {
  const {
    language,
    restaurant,
    orders,
    transactions,
    reports,
    saveReportSnapshot,
    showToast,
  } = useApp();

  const [period, setPeriod] = useState<DatePeriod>('30d');
  const [customStart, setCustomStart] = useState<string>(
    new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10)
  );
  const [customEnd, setCustomEnd] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [methodFilter, setMethodFilter] = useState<'all' | 'cash' | 'online_card'>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Fixed comparative windows (Daily / Weekly / Monthly)
  const dailyFin = useMemo(() => {
    const b = getDateBounds('today');
    return computeFinancialTotals(
      transactions.filter((tx) => tx.occurredAtMs >= b.startMs && tx.occurredAtMs <= b.endMs)
    );
  }, [transactions]);

  const weeklyFin = useMemo(() => {
    const b = getDateBounds('7d');
    return computeFinancialTotals(
      transactions.filter((tx) => tx.occurredAtMs >= b.startMs && tx.occurredAtMs <= b.endMs)
    );
  }, [transactions]);

  const monthlyFin = useMemo(() => {
    const b = getDateBounds('month');
    return computeFinancialTotals(
      transactions.filter((tx) => tx.occurredAtMs >= b.startMs && tx.occurredAtMs <= b.endMs)
    );
  }, [transactions]);

  // Active filtered ledger
  const bounds = useMemo(
    () => getDateBounds(period, customStart, customEnd),
    [period, customStart, customEnd]
  );

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions
      .filter((tx) => tx.occurredAtMs >= bounds.startMs && tx.occurredAtMs <= bounds.endMs)
      .filter((tx) => (methodFilter === 'all' ? true : tx.paymentMethod === methodFilter))
      .filter((tx) => (statusFilter === 'all' ? true : tx.status === statusFilter))
      .filter((tx) => {
        if (!q) return true;
        return (
          tx.orderCode.toLowerCase().includes(q) ||
          tx.id.toLowerCase().includes(q) ||
          tx.referenceCode.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.occurredAtMs - a.occurredAtMs);
  }, [transactions, bounds, methodFilter, statusFilter, searchQuery]);

  const periodTotals = useMemo(
    () => computeFinancialTotals(filteredTransactions),
    [filteredTransactions]
  );

  const filteredOrdersCount = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.occurredAtMs >= bounds.startMs &&
          o.occurredAtMs <= bounds.endMs &&
          o.status !== 'cancelled'
      ).length,
    [orders, bounds]
  );

  // Order-to-Transaction reconciliation check (avoids double counting)
  const unsettledOrders = useMemo(
    () =>
      orders.filter(
        (o) => o.status !== 'cancelled' && o.paymentStatus === 'pending'
      ),
    [orders]
  );

  const chartSeries = useMemo(
    () => buildRevenueSeries(filteredTransactions),
    [filteredTransactions]
  );

  const estimatedPdv = useMemo(() => {
    const rate = restaurant.taxRatePercent / 100;
    const net = roundBam(periodTotals.totalRevenueBam / (1 + rate));
    const vat = roundBam(periodTotals.totalRevenueBam - net);
    return { net, vat };
  }, [periodTotals.totalRevenueBam, restaurant.taxRatePercent]);

  const handleSaveSnapshot = async () => {
    const periodMap: Record<DatePeriod, 'daily' | 'weekly' | 'monthly' | 'custom'> = {
      today: 'daily',
      '7d': 'weekly',
      '30d': 'monthly',
      month: 'monthly',
      custom: 'custom',
    };
    await saveReportSnapshot({
      periodType: periodMap[period],
      startDate: bounds.startLabel,
      endDate: bounds.endLabel,
      totalRevenueBam: periodTotals.totalRevenueBam,
      cashRevenueBam: periodTotals.cashRevenueBam,
      cardRevenueBam: periodTotals.cardRevenueBam,
      transactionCount: periodTotals.completedCount,
      orderCount: filteredOrdersCount,
    });
    showToast(t(language, 'toastReportArchived'));
  };

  return (
    <div className="space-y-6">
      {/* Header & Read-Only Compliance Notice */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
              {t(language, 'financialAccountingTitle')}
            </h1>
            <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs font-medium text-slate-600 shrink-0">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-800" />
              {t(language, 'readOnlyLedgerBadge')}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {restaurant.name} · {t(language, 'accountantSubtitlePrefix')} {restaurant.taxRatePercent}%)
          </p>
        </div>

        <div className="no-print grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto">
          <button
            type="button"
            onClick={() =>
              exportTransactionsCsv(
                filteredTransactions,
                `sofra_ledger_${bounds.startLabel}_to_${bounds.endLabel}.csv`
              )
            }
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 min-h-[42px] text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-800" />
            <span>{t(language, 'exportCsv')}</span>
          </button>
          <button
            type="button"
            onClick={() =>
              exportFinancialPdf(
                restaurant.name,
                `${bounds.startLabel} ${t(language, 'toSeparator')} ${bounds.endLabel}`,
                filteredTransactions,
                periodTotals,
                language
              )
            }
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 min-h-[42px] text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <FileText className="h-4 w-4 text-rose-700" />
            <span>{t(language, 'exportPdf')}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 min-h-[42px] text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            <span>{t(language, 'printReport')}</span>
          </button>
        </div>
      </div>

      {/* Daily / Weekly / Monthly Revenue Comparison */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">{t(language, 'dailyRevenueToday')}</p>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
            {formatBam(dailyFin.totalRevenueBam)}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {t(language, 'payCashShort')}: {formatBam(dailyFin.cashRevenueBam)} ·{' '}
            {t(language, 'payCardShort')}: {formatBam(dailyFin.cardRevenueBam)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">{t(language, 'weeklyRevenue7d')}</p>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-slate-900 tabular-nums">
            {formatBam(weeklyFin.totalRevenueBam)}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {weeklyFin.completedCount} {t(language, 'settledTx')}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">{t(language, 'monthlyRevenueMonth')}</p>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-bold text-emerald-800 tabular-nums">
            {formatBam(monthlyFin.totalRevenueBam)}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {monthlyFin.completedCount} {t(language, 'settledTx')}
          </p>
        </div>
      </div>

      {/* Period & Method Filter Bar */}
      <div className="no-print rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 min-w-0">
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
                    ? 'bg-emerald-800 text-white'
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
                className="w-full min-w-0 rounded-lg border border-slate-200 px-2 min-h-[38px] text-xs"
              />
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="w-full min-w-0 rounded-lg border border-slate-200 px-2 min-h-[38px] text-xs"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t(language, 'orderIdOrRefPlaceholder')}
            className="col-span-2 sm:w-44 rounded-xl border border-slate-200 px-3 py-1.5 text-xs min-h-[42px]"
          />
          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value as 'all' | 'cash' | 'online_card')}
            className="w-full sm:w-auto rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs min-h-[42px]"
          >
            <option value="all">{t(language, 'allMethods')}</option>
            <option value="cash">{t(language, 'payCashShort')}</option>
            <option value="online_card">{t(language, 'payOnlineCard')}</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full sm:w-auto rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs min-h-[42px]"
          >
            <option value="all">{t(language, 'allStatuses')}</option>
            <option value="completed">{getPaymentStatusLabel('completed', language)}</option>
            <option value="pending">{getPaymentStatusLabel('pending', language)}</option>
            <option value="failed">{getPaymentStatusLabel('failed', language)}</option>
            <option value="refunded">{getPaymentStatusLabel('refunded', language)}</option>
          </select>
        </div>
      </div>

      {/* LEDGER VIEW */}
      {activeTab === 'ledger' && (
        <div className="space-y-6">
          {/* Reconciliation Summary Strip */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4 text-xs">
            <div className="min-w-0">
              <p className="text-slate-500">{t(language, 'selectedPeriodTotal')}</p>
              <p className="mt-1 font-mono text-base sm:text-lg font-bold text-slate-900 tabular-nums">
                {formatBam(periodTotals.totalRevenueBam)}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-slate-500">{t(language, 'netRevenueExclPdv')}</p>
              <p className="mt-1 font-mono text-base sm:text-lg font-bold text-slate-900 tabular-nums">
                {formatBam(estimatedPdv.net)}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-slate-500">
                {t(language, 'pdvTaxLabel')} ({restaurant.taxRatePercent}%)
              </p>
              <p className="mt-1 font-mono text-base sm:text-lg font-bold text-slate-700 tabular-nums">
                {formatBam(estimatedPdv.vat)}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-slate-500">{t(language, 'cashVsCard')}</p>
              <p className="mt-1 font-mono text-xs sm:text-sm font-bold text-slate-900 tabular-nums">
                {formatBam(periodTotals.cashRevenueBam)} / {formatBam(periodTotals.cardRevenueBam)}
              </p>
            </div>
            <div className="col-span-2 lg:col-span-1 min-w-0">
              <p className="text-slate-500">{t(language, 'unsettledActiveBills')}</p>
              <p className="mt-1 font-mono text-base sm:text-lg font-bold text-amber-700 tabular-nums">
                {unsettledOrders.length}
              </p>
            </div>
          </div>

          {/* Mobile Transaction Cards */}
          <div className="md:hidden space-y-2.5">
            {filteredTransactions.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                {t(language, 'noTransactionsMatch')}
              </div>
            ) : (
              filteredTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-1.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        {tx.orderCode}
                      </span>
                      <PaymentStatusBadge status={tx.status} lang={language} />
                    </div>
                    <span className="font-mono text-sm font-bold text-slate-900 tabular-nums shrink-0">
                      {formatBam(tx.amountBam)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1 text-slate-600">
                    <span>{getPaymentMethodLabel(tx.paymentMethod, language)}</span>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {new Date(tx.occurredAtMs).toLocaleString()}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1 font-mono text-[11px] text-slate-400">
                    <span className="truncate">{tx.id}</span>
                    <span className="truncate">{tx.referenceCode}</span>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop Transactions Table */}
          <div className="hidden md:block overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">{t(language, 'colTransactionId')}</th>
                  <th className="px-4 py-3">{t(language, 'colOrderId')}</th>
                  <th className="px-4 py-3">{t(language, 'colTimestamp')}</th>
                  <th className="px-4 py-3">{t(language, 'colMethod')}</th>
                  <th className="px-4 py-3">{t(language, 'colGatewayRef')}</th>
                  <th className="px-4 py-3">{t(language, 'colStatus')}</th>
                  <th className="px-4 py-3 text-right">{t(language, 'colAmount')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-xs text-slate-500">
                      {t(language, 'noTransactionsMatch')}
                    </td>
                  </tr>
                ) : (
                  filteredTransactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {tx.id}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs font-bold text-slate-900 tabular-nums">
                        {tx.orderCode}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                        {new Date(tx.occurredAtMs).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-800">
                        {getPaymentMethodLabel(tx.paymentMethod, language)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500">
                        {tx.referenceCode}
                      </td>
                      <td className="px-4 py-3">
                        <PaymentStatusBadge status={tx.status} lang={language} />
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-bold text-slate-900 tabular-nums">
                        {formatBam(tx.amountBam)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* REPORTS & EXPORTS VIEW */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                <h2 className="font-display text-base font-bold text-slate-900">
                  {t(language, 'revenueReconciliationChart')} ({bounds.startLabel}{' '}
                  {t(language, 'toSeparator')} {bounds.endLabel})
                </h2>
                <button
                  type="button"
                  onClick={handleSaveSnapshot}
                  className="no-print inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-800 px-3.5 min-h-[40px] text-xs font-semibold text-white hover:bg-emerald-900 cursor-pointer shrink-0"
                >
                  <BookmarkCheck className="h-4 w-4" />
                  <span>{t(language, 'saveSnapshot')}</span>
                </button>
              </div>
              <div className="h-56 sm:h-64 min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} width={40} />
                    <Tooltip />
                    <Bar dataKey="card" name={t(language, 'payOnlineCard')} stackId="a" fill="#0D6E52" />
                    <Bar dataKey="cash" name={t(language, 'payCashShort')} stackId="a" fill="#1E293B" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-4 min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
              <h3 className="font-display text-base font-bold text-slate-900">
                {t(language, 'downloadPrintActions')}
              </h3>
              <div className="space-y-2.5 text-xs text-slate-600">
                <p>
                  {t(language, 'periodLabel')}{' '}
                  <strong className="font-mono text-slate-900">{bounds.startLabel}</strong>{' '}
                  {t(language, 'toSeparator')}{' '}
                  <strong className="font-mono text-slate-900">{bounds.endLabel}</strong>
                </p>
                <p>
                  {t(language, 'settledRevenueLabel')}{' '}
                  <strong className="font-mono text-slate-900">
                    {formatBam(periodTotals.totalRevenueBam)}
                  </strong>
                </p>
                <p>
                  {t(language, 'transactionsCountLabel')}{' '}
                  <strong className="font-mono">{periodTotals.completedCount}</strong>
                </p>
              </div>
              <div className="space-y-2 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    exportFinancialPdf(
                      restaurant.name,
                      `${bounds.startLabel} ${t(language, 'toSeparator')} ${bounds.endLabel}`,
                      filteredTransactions,
                      periodTotals,
                      language
                    )
                  }
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-800 py-2.5 text-xs font-semibold text-white hover:bg-emerald-900 cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  <span>{t(language, 'exportPdf')}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportTransactionsCsv(
                      filteredTransactions,
                      `sofra_report_${bounds.startLabel}_${bounds.endLabel}.csv`
                    )
                  }
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>{t(language, 'exportCsv')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <Printer className="h-4 w-4" />
                  <span>{t(language, 'printReport')}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Saved Report Snapshots */}
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-4 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-800" />
              <h3 className="font-display text-base font-bold text-slate-900">
                {t(language, 'savedReportSnapshotsTitle')} ({reports.length})
              </h3>
            </div>
            {reports.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">
                {t(language, 'noArchivedSnapshots')} &ldquo;{t(language, 'saveSnapshot')}&rdquo;{' '}
                {t(language, 'noArchivedSnapshotsSuffix')}
              </p>
            ) : (
              <>
                <div className="sm:hidden divide-y divide-slate-100">
                  {reports.map((rep) => (
                    <div key={rep.id} className="p-3.5 space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          {getReportPeriodLabel(rep.periodType, language)}
                        </span>
                        <span className="font-mono font-bold text-emerald-800 tabular-nums">
                          {formatBam(rep.totalRevenueBam)}
                        </span>
                      </div>
                      <p className="font-mono text-[11px] text-slate-500">
                        {rep.startDate} {t(language, 'toSeparator')} {rep.endDate}
                      </p>
                      <p className="font-mono text-[11px] text-slate-600 tabular-nums">
                        {t(language, 'payCashShort')} {formatBam(rep.cashRevenueBam)} ·{' '}
                        {t(language, 'payCardShort')} {formatBam(rep.cardRevenueBam)}
                      </p>
                    </div>
                  ))}
                </div>
                <div className="hidden sm:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                      <tr>
                        <th className="px-4 py-3">{t(language, 'periodLabel').replace(':', '')}</th>
                        <th className="px-4 py-3">{t(language, 'colDateRange')}</th>
                        <th className="px-4 py-3 text-right">{t(language, 'payCashShort')}</th>
                        <th className="px-4 py-3 text-right">{t(language, 'payCardShort')}</th>
                        <th className="px-4 py-3 text-right">{t(language, 'colTotalRevenue')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {reports.map((rep) => (
                        <tr key={rep.id}>
                          <td className="px-4 py-3 font-semibold">
                            {getReportPeriodLabel(rep.periodType, language)}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-600">
                            {rep.startDate} {t(language, 'toSeparator')} {rep.endDate}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            {formatBam(rep.cashRevenueBam)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            {formatBam(rep.cardRevenueBam)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-bold text-emerald-800 tabular-nums">
                            {formatBam(rep.totalRevenueBam)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
