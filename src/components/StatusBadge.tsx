import React from 'react';
import {
  CheckCircle2,
  Clock,
  Flame,
  BellRing,
  Utensils,
  XCircle,
  AlertTriangle,
  CreditCard,
} from 'lucide-react';
import { OrderStatus, PaymentStatus, ReservationStatus } from '../types/models';
import { Language } from '../types/models';
import {
  getOrderStatusLabel,
  getPaymentStatusLabel,
  getReservationStatusLabel,
} from '../i18n/translations';

export const OrderStatusBadge: React.FC<{ status: OrderStatus; lang: Language }> = ({
  status,
  lang,
}) => {
  const styles: Record<OrderStatus, { cls: string; Icon: React.FC<{ className?: string }> }> = {
    new: {
      cls: 'border-sky-200 bg-sky-50 text-sky-900',
      Icon: BellRing,
    },
    accepted: {
      cls: 'border-indigo-200 bg-indigo-50 text-indigo-900',
      Icon: Clock,
    },
    preparing: {
      cls: 'border-amber-200 bg-amber-50 text-amber-900',
      Icon: Flame,
    },
    ready: {
      cls: 'border-emerald-200 bg-emerald-50 text-emerald-900',
      Icon: CheckCircle2,
    },
    served: {
      cls: 'border-teal-200 bg-teal-50 text-teal-900',
      Icon: Utensils,
    },
    completed: {
      cls: 'border-slate-200 bg-slate-100 text-slate-800',
      Icon: CheckCircle2,
    },
    cancelled: {
      cls: 'border-rose-200 bg-rose-50 text-rose-900',
      Icon: XCircle,
    },
  };

  const { cls, Icon } = styles[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap shrink-0 ${cls}`}
    >
      <Icon className="h-3.5 w-3.5" />
      <span>{getOrderStatusLabel(status, lang)}</span>
    </span>
  );
};

export const PaymentStatusBadge: React.FC<{ status: PaymentStatus; lang: Language }> = ({
  status,
  lang,
}) => {
  const styles: Record<PaymentStatus, string> = {
    pending: 'border-amber-200 bg-amber-50 text-amber-900',
    completed: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    failed: 'border-rose-200 bg-rose-50 text-rose-900',
    refunded: 'border-slate-200 bg-slate-100 text-slate-800',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap shrink-0 ${styles[status]}`}
    >
      {status === 'failed' ? (
        <AlertTriangle className="h-3 w-3" />
      ) : (
        <CreditCard className="h-3 w-3" />
      )}
      <span>{getPaymentStatusLabel(status, lang)}</span>
    </span>
  );
};

export const ReservationStatusBadge: React.FC<{
  status: ReservationStatus;
  lang: Language;
}> = ({ status, lang }) => {
  const styles: Record<ReservationStatus, string> = {
    pending: 'border-amber-200 bg-amber-50 text-amber-900',
    confirmed: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    seated: 'border-indigo-200 bg-indigo-50 text-indigo-900',
    completed: 'border-slate-200 bg-slate-100 text-slate-800',
    cancelled: 'border-rose-200 bg-rose-50 text-rose-900',
  };

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap shrink-0 ${styles[status]}`}
    >
      {getReservationStatusLabel(status, lang)}
    </span>
  );
};
