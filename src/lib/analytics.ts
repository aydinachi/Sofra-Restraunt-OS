import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  InventoryItem,
  InventoryMovement,
  Language,
  MenuCategory,
  MenuItem,
  Order,
  Transaction,
} from '../types/models';
import {
  getCategoryName,
  getDishName,
  getInventoryName,
  getPaymentMethodLabel,
  getPaymentStatusLabel,
  t,
} from '../i18n/translations';
import { formatBam, roundBam } from './validation';

export type DatePeriod = 'today' | '7d' | '30d' | 'month' | 'custom';

export function getDateBounds(
  period: DatePeriod,
  customStart?: string,
  customEnd?: string
): { startMs: number; endMs: number; startLabel: string; endLabel: string } {
  const now = new Date();
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);

  if (period === 'today') {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    return {
      startMs: start.getTime(),
      endMs: endOfToday.getTime(),
      startLabel: start.toISOString().slice(0, 10),
      endLabel: endOfToday.toISOString().slice(0, 10),
    };
  }
  if (period === '7d') {
    const start = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
    start.setHours(0, 0, 0, 0);
    return {
      startMs: start.getTime(),
      endMs: endOfToday.getTime(),
      startLabel: start.toISOString().slice(0, 10),
      endLabel: endOfToday.toISOString().slice(0, 10),
    };
  }
  if (period === '30d') {
    const start = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000);
    start.setHours(0, 0, 0, 0);
    return {
      startMs: start.getTime(),
      endMs: endOfToday.getTime(),
      startLabel: start.toISOString().slice(0, 10),
      endLabel: endOfToday.toISOString().slice(0, 10),
    };
  }
  if (period === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    return {
      startMs: start.getTime(),
      endMs: endOfToday.getTime(),
      startLabel: start.toISOString().slice(0, 10),
      endLabel: endOfToday.toISOString().slice(0, 10),
    };
  }

  const s = customStart ? new Date(`${customStart}T00:00:00`) : new Date(now.getTime() - 7 * 86400000);
  const e = customEnd ? new Date(`${customEnd}T23:59:59.999`) : endOfToday;
  return {
    startMs: s.getTime(),
    endMs: e.getTime(),
    startLabel: s.toISOString().slice(0, 10),
    endLabel: e.toISOString().slice(0, 10),
  };
}

/**
 * Financial totals strictly computed from completed Transaction records
 * (never double-counted across orders and transactions).
 */
export function computeFinancialTotals(transactions: Transaction[]) {
  const completed = transactions.filter((t) => t.status === 'completed');
  const totalRevenueBam = roundBam(
    completed.reduce((acc, t) => acc + t.amountBam, 0)
  );
  const cashRevenueBam = roundBam(
    completed
      .filter((t) => t.paymentMethod === 'cash')
      .reduce((acc, t) => acc + t.amountBam, 0)
  );
  const cardRevenueBam = roundBam(
    completed
      .filter((t) => t.paymentMethod === 'online_card')
      .reduce((acc, t) => acc + t.amountBam, 0)
  );
  const refundedBam = roundBam(
    transactions
      .filter((t) => t.status === 'refunded')
      .reduce((acc, t) => acc + t.amountBam, 0)
  );
  return {
    totalRevenueBam,
    cashRevenueBam,
    cardRevenueBam,
    refundedBam,
    completedCount: completed.length,
  };
}

export function buildRevenueSeries(transactions: Transaction[]) {
  const completed = transactions.filter((t) => t.status === 'completed');
  const byDay = new Map<string, { date: string; revenue: number; cash: number; card: number; count: number }>();

  completed.forEach((tx) => {
    const dayKey = new Date(tx.occurredAtMs).toISOString().slice(0, 10);
    const cur = byDay.get(dayKey) ?? { date: dayKey, revenue: 0, cash: 0, card: 0, count: 0 };
    cur.revenue = roundBam(cur.revenue + tx.amountBam);
    if (tx.paymentMethod === 'cash') cur.cash = roundBam(cur.cash + tx.amountBam);
    else cur.card = roundBam(cur.card + tx.amountBam);
    cur.count += 1;
    byDay.set(dayKey, cur);
  });

  return Array.from(byDay.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export function buildBestSellingMeals(orders: Order[], lang: Language = 'bs') {
  const map = new Map<string, { name: string; quantity: number; revenue: number }>();
  orders
    .filter((o) => o.status !== 'cancelled')
    .forEach((o) => {
      o.items.forEach((it) => {
        const cur = map.get(it.menuItemId) ?? {
          name: getDishName(it, lang),
          quantity: 0,
          revenue: 0,
        };
        cur.quantity += it.quantity;
        cur.revenue = roundBam(cur.revenue + it.unitPriceBam * it.quantity);
        map.set(it.menuItemId, cur);
      });
    });
  return Array.from(map.values())
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 8);
}

export function buildCategoryPerformance(
  orders: Order[],
  menuItems: MenuItem[],
  categories: MenuCategory[],
  lang: Language = 'bs'
) {
  const itemToCat = new Map<string, string>();
  menuItems.forEach((m) => itemToCat.set(m.id, m.categoryId));

  const catNames = new Map<string, string>();
  categories.forEach((c) => catNames.set(c.id, getCategoryName(c, lang)));

  const map = new Map<string, { category: string; revenue: number; itemsSold: number }>();
  orders
    .filter((o) => o.status !== 'cancelled')
    .forEach((o) => {
      o.items.forEach((it) => {
        const catId = itemToCat.get(it.menuItemId) ?? 'other';
        const catName = catNames.get(catId) ?? 'Ostalo';
        const cur = map.get(catId) ?? { category: catName, revenue: 0, itemsSold: 0 };
        cur.revenue = roundBam(cur.revenue + it.unitPriceBam * it.quantity);
        cur.itemsSold += it.quantity;
        map.set(catId, cur);
      });
    });

  return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
}

export function buildPeakHoursSeries(orders: Order[]) {
  const hours = Array.from({ length: 14 }, (_, idx) => {
    const h = idx + 9; // 09:00 to 22:00
    return { hour: `${String(h).padStart(2, '0')}:00`, orders: 0 };
  });
  orders.forEach((o) => {
    const h = new Date(o.occurredAtMs).getHours();
    const slot = hours.find((x) => x.hour === `${String(h).padStart(2, '0')}:00`);
    if (slot) slot.orders += 1;
  });
  return hours;
}

export function buildInventoryConsumption(
  movements: InventoryMovement[],
  inventory: InventoryItem[] = [],
  lang: Language = 'bs'
) {
  const map = new Map<string, { item: string; consumed: number; restocked: number }>();
  movements.forEach((m) => {
    const inv = inventory.find((iv) => iv.id === m.inventoryId);
    const itemName = inv ? getInventoryName(inv, lang) : m.itemName;
    const key = m.inventoryId || itemName;
    const cur = map.get(key) ?? { item: itemName, consumed: 0, restocked: 0 };
    if (m.type === 'consumed') {
      cur.consumed = roundBam(cur.consumed + Math.abs(m.quantityDelta));
    } else if (m.type === 'incoming') {
      cur.restocked = roundBam(cur.restocked + Math.abs(m.quantityDelta));
    }
    map.set(key, cur);
  });
  return Array.from(map.values()).slice(0, 8);
}

export function computeAvgServeMinutes(orders: Order[]): number {
  const durations: number[] = [];
  orders.forEach((o) => {
    const created = o.statusHistory.find((s) => s.status === 'new')?.atMs ?? o.occurredAtMs;
    const served = o.statusHistory.find((s) => s.status === 'served' || s.status === 'completed')?.atMs;
    if (served && served > created) {
      durations.push((served - created) / 60000);
    } else if (o.estimatedPrepMinutes > 0) {
      durations.push(o.estimatedPrepMinutes);
    }
  });
  if (durations.length === 0) return 0;
  return Math.round(durations.reduce((a, b) => a + b, 0) / durations.length);
}

export function exportTransactionsCsv(
  transactions: Transaction[],
  filename = 'sofra_financial_ledger.csv'
) {
  const headers = [
    'Transaction ID',
    'Order Code',
    'Timestamp',
    'Payment Method',
    'Provider',
    'Reference Code',
    'Status',
    'Amount (BAM)',
  ];
  const rows = transactions.map((tx) => [
    tx.id,
    tx.orderCode,
    new Date(tx.occurredAtMs).toISOString(),
    tx.paymentMethod,
    tx.provider,
    tx.referenceCode,
    tx.status,
    tx.amountBam.toFixed(2),
  ]);
  const csv = [headers, ...rows]
    .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportFinancialPdf(
  restaurantName: string,
  periodLabel: string,
  transactions: Transaction[],
  totals: ReturnType<typeof computeFinancialTotals>,
  lang: Language = 'bs'
) {
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text(`${restaurantName} — ${t(lang, 'pdfReportTitle')}`, 14, 18);
  doc.setFontSize(10);
  doc.text(
    `${t(lang, 'pdfPeriod')}: ${periodLabel} | ${t(lang, 'pdfGenerated')}: ${new Date().toLocaleString()}`,
    14,
    25
  );

  doc.setFontSize(11);
  doc.text(`${t(lang, 'pdfTotalRevenue')}: ${formatBam(totals.totalRevenueBam)}`, 14, 34);
  doc.text(`${t(lang, 'pdfCashRevenue')}: ${formatBam(totals.cashRevenueBam)}`, 14, 40);
  doc.text(`${t(lang, 'pdfCardRevenue')}: ${formatBam(totals.cardRevenueBam)}`, 14, 46);
  doc.text(`${t(lang, 'pdfCompletedTx')}: ${totals.completedCount}`, 14, 52);

  autoTable(doc, {
    startY: 58,
    head: [
      [
        t(lang, 'colOrderId'),
        t(lang, 'pdfColDate'),
        t(lang, 'colMethod'),
        t(lang, 'pdfColProvider'),
        t(lang, 'colStatus'),
        t(lang, 'colAmount'),
      ],
    ],
    body: transactions.map((tx) => [
      tx.orderCode,
      new Date(tx.occurredAtMs).toLocaleString(),
      getPaymentMethodLabel(tx.paymentMethod, lang),
      tx.provider,
      getPaymentStatusLabel(tx.status, lang),
      formatBam(tx.amountBam),
    ]),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [13, 110, 82] },
  });

  doc.save(`sofra_report_${periodLabel.replace(/\s+/g, '_')}.pdf`);
}
