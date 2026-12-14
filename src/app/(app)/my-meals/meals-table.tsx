'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { formatDate, formatDateTime } from '@/lib/cycle';
import { StarPicker } from './star-picker';

export type MealRow = {
  id: string;
  dishName: string;
  restaurantName: string;
  serviceDate: string;       // ISO
  submittedAt: string | null;
  paidAt: string | null;
  receivedAt: string | null;
  receivedBySystem: boolean;
  hasNotReceived: boolean;
  serviceDateKey: string;    // YYYY-MM-DD, for status
  ratingValue: number | null;
};

type SortCol = 'date' | 'dish' | 'restaurant' | 'orderDate' | 'paymentDate' | 'status' | 'confirmedDate' | 'rating';

const STATUS_CLS: Record<number, string> = {
  1: 'bg-blue-100 text-blue-700',
  2: 'bg-emerald-100 text-emerald-700',
  3: 'bg-slate-100 text-slate-600',
  4: 'bg-amber-100 text-amber-700',
  5: 'bg-red-100 text-red-700',
};

function getStatusNum(row: MealRow, todayKey: string): number {
  if (row.hasNotReceived) return 5;
  if (row.receivedAt) return row.receivedBySystem ? 3 : 2;
  if (row.serviceDateKey < todayKey) return 4;
  return 1;
}

function nullsLast(a: string | null, b: string | null, m: number): number {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  return m * a.localeCompare(b);
}

function sortRows(rows: MealRow[], sort: SortCol, dir: 'asc' | 'desc', todayKey: string): MealRow[] {
  const m = dir === 'desc' ? -1 : 1;
  return [...rows].sort((a, b) => {
    switch (sort) {
      case 'dish':          return m * a.dishName.localeCompare(b.dishName);
      case 'restaurant':    return m * a.restaurantName.localeCompare(b.restaurantName);
      case 'status':        return m * (getStatusNum(a, todayKey) - getStatusNum(b, todayKey));
      case 'orderDate':     return nullsLast(a.submittedAt, b.submittedAt, m);
      case 'paymentDate':   return nullsLast(a.paidAt, b.paidAt, m);
      case 'confirmedDate': return nullsLast(a.receivedAt, b.receivedAt, m);
      case 'rating':        return m * ((a.ratingValue ?? 0) - (b.ratingValue ?? 0));
      default:              return m * a.serviceDate.localeCompare(b.serviceDate);
    }
  });
}

export function MealsTable({
  rows,
  todayKey,
  locale,
}: {
  rows: MealRow[];
  todayKey: string;
  locale: string;
}) {
  const t = useTranslations('myMeals');
  const [sort, setSort] = useState<SortCol>('date');
  const [dir, setDir] = useState<'asc' | 'desc'>('asc');

  const statusLabel = (sn: number) => ({
    1: t('statusUpcoming'),
    2: t('statusConfirmed'),
    3: t('statusAuto'),
    4: t('statusPending'),
    5: t('statusMissing'),
  }[sn] ?? '');

  function handleSort(col: SortCol) {
    if (sort === col) {
      setDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSort(col);
      setDir('asc');
    }
  }

  function Th({ col, label }: { col: SortCol; label: string }) {
    const active = sort === col;
    return (
      <th>
        <button
          onClick={() => handleSort(col)}
          className={`inline-flex items-center gap-0.5 transition-colors hover:text-brand-600 ${active ? 'font-semibold text-brand-600' : 'text-slate-500'}`}
        >
          {label}
          <span className={`text-xs ${active ? 'text-brand-500' : 'text-slate-300'}`}>
            {active ? (dir === 'asc' ? ' ↑' : ' ↓') : ' ↕'}
          </span>
        </button>
      </th>
    );
  }

  const sorted = sortRows(rows, sort, dir, todayKey);

  return (
    <div>
      <div className="overflow-x-auto">
      <table className="table">
        <thead>
          <tr>
            <Th col="date" label={t('colMealDate')} />
            <Th col="dish" label={t('colDish')} />
            <Th col="restaurant" label={t('colRestaurant')} />
            <Th col="orderDate" label={t('colOrderDate')} />
            <Th col="paymentDate" label={t('colPaymentDate')} />
            <Th col="status" label={t('colStatus')} />
            <Th col="confirmedDate" label={t('colConfirmedDate')} />
            <Th col="rating" label={t('colRating')} />
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => {
            const sn = getStatusNum(row, todayKey);
            const cls = STATUS_CLS[sn];
            return (
              <tr key={row.id}>
                <td className="whitespace-nowrap text-slate-700">
                  {formatDate(new Date(row.serviceDate), 'long', locale)}
                </td>
                <td className="font-medium text-slate-900">{row.dishName}</td>
                <td className="text-slate-600">{row.restaurantName}</td>
                <td className="whitespace-nowrap text-xs text-slate-500">
                  {row.submittedAt ? formatDateTime(new Date(row.submittedAt), locale) : '—'}
                </td>
                <td className="whitespace-nowrap text-xs text-slate-500">
                  {row.paidAt ? formatDateTime(new Date(row.paidAt), locale) : '—'}
                </td>
                <td>
                  <span className={`badge ${cls}`}>{statusLabel(sn)}</span>
                </td>
                <td className="whitespace-nowrap text-xs text-slate-500">
                  {row.receivedAt ? formatDateTime(new Date(row.receivedAt), locale) : '—'}
                </td>
                <td>
                  {(sn === 2 || sn === 3) ? (
                    <StarPicker orderItemId={row.id} initialValue={row.ratingValue} />
                  ) : (
                    <span className="text-slate-300 text-xs">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
    </div>
  );
}
