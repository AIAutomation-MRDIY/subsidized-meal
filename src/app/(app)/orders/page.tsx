import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';

import { prisma } from '@/lib/prisma';
import { requireCapability } from '@/lib/session';
import { can } from '@/lib/rbac';
import { formatSen } from '@/lib/money';
import { formatWeekRange, formatDateTime, todayInAppTz, toDateKey } from '@/lib/cycle';
import { PageHeader, Section, EmptyState, StatusBadge } from '@/components/ui';
import { Pagination, parsePage, parsePageSize } from '@/components/pagination';
import { dismissRefundBanner } from './actions';

export const dynamic = 'force-dynamic';

const DEFAULT_PAGE_SIZE = 25;

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; pageSize?: string; week?: string; status?: string; sort?: string; dir?: string }>;
}) {
  const user = await requireCapability('order:place');
  const params = await searchParams;
  const t = await getTranslations('orders');
  const locale = await getLocale();
  const page = parsePage(params.page);
  const pageSize = parsePageSize(params.pageSize, DEFAULT_PAGE_SIZE);
  const selectedWeek = params.week;
  const selectedStatus = params.status ?? '';
  const sort = params.sort ?? '';
  const dir: 'asc' | 'desc' = params.dir === 'desc' ? 'desc' : 'asc';

  const selectedWeekDate = selectedWeek ? new Date(selectedWeek + 'T00:00:00.000Z') : null;

  const where = {
    userId: user.id,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    status: (selectedStatus ? selectedStatus : { not: 'CART' }) as any,
    ...(selectedWeekDate
      ? { cycle: { serviceWeekStart: selectedWeekDate } }
      : {}),
  };

  const availableWeeks = await prisma.menuCycle.findMany({
    where: {
      orders: { some: { userId: user.id, status: { not: 'CART' as const } } },
    },
    select: { serviceWeekStart: true },
    orderBy: { serviceWeekStart: 'desc' },
  });

  const [total, orders, unseenRefunds] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      orderBy: (sort === 'week'   ? { cycle: { serviceWeekStart: dir } }
              : sort === 'meals'  ? { items: { _count: dir } }
              : sort === 'netSen' ? { netSen: dir }
              : sort === 'status' ? { status: dir }
              : sort === 'placed' ? { submittedAt: dir }
              : { createdAt: 'desc' }) as any,
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        cycle: { select: { serviceWeekStart: true } },
        _count: { select: { items: true } },
      },
    }),
    prisma.order.findMany({
      where: { userId: user.id, status: 'REFUNDED', refundSeenAt: null },
      select: { id: true, reference: true, netSen: true, cycle: { select: { serviceWeekStart: true } } },
      orderBy: { cancelledAt: 'desc' },
    }),
  ]);

  const showSubsidy = can(user.role, 'finance:view');
  const now = todayInAppTz();
  const currentMonth = now.toISOString().slice(0, 7);
  const monthOptions = Array.from({ length: 24 }, (_, i) => {
    const d = new Date(Date.UTC(now.getFullYear(), now.getMonth() - i, 1));
    const value = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
    return { value, label };
  });

  function colHref(col: string) {
    const p = new URLSearchParams();
    if (selectedWeek) p.set('week', selectedWeek);
    if (selectedStatus) p.set('status', selectedStatus);
    p.set('sort', col);
    p.set('dir', sort === col && dir === 'asc' ? 'desc' : 'asc');
    return `?${p.toString()}`;
  }
  function SortTh({ col, label, className }: { col: string; label: string; className?: string }) {
    const active = sort === col;
    return (
      <th className={className}>
        <a href={colHref(col)} className={`inline-flex items-center gap-0.5 hover:text-brand-600 transition-colors whitespace-nowrap ${active ? 'text-brand-600 font-semibold' : 'text-slate-500'}`}>
          {label}
          <span className={`text-xs ${active ? 'text-brand-500' : 'text-slate-300'}`}>
            {active ? (dir === 'asc' ? ' ↑' : ' ↓') : ' ↕'}
          </span>
        </a>
      </th>
    );
  }

  return (
    <>
      {unseenRefunds.map((o) => (
        <div key={o.id} className="mb-4 flex items-start justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-4">
          <div className="flex items-start gap-3">
            <svg className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div>
              <p className="text-sm font-semibold text-emerald-900">
                {t('refundProcessed', { amount: formatSen(o.netSen) })}
              </p>
              <p className="text-xs text-emerald-700">
                {t('refundBannerOrder', { reference: o.reference, week: formatWeekRange(o.cycle.serviceWeekStart, locale) })}
              </p>
            </div>
          </div>
          <form action={dismissRefundBanner}>
            <input type="hidden" name="orderId" value={o.id} />
            <button type="submit" className="shrink-0 text-xs text-emerald-600 underline decoration-dotted hover:text-emerald-800">
              {t('dismiss')}
            </button>
          </form>
        </div>
      ))}

      <PageHeader
        title={t('title')}
        subtitle={t('subtitle')}
        action={
          <Link href="/menu" className="btn-primary">
            {t('orderForNextWeek')}
          </Link>
        }
      />


      <Section
        title={t('history')}
        action={
          <div className="flex flex-wrap items-center gap-3">
            <form method="get" className="flex items-center gap-2">
              {availableWeeks.length > 0 && (
                <select name="week" defaultValue={selectedWeek ?? ''} className="input !py-1 text-xs">
                  <option value="">{t('allWeeks')}</option>
                  {availableWeeks.map((c) => {
                    const key = toDateKey(c.serviceWeekStart);
                    return (
                      <option key={key} value={key}>
                        {formatWeekRange(c.serviceWeekStart, locale)}
                      </option>
                    );
                  })}
                </select>
              )}
              <select name="status" defaultValue={selectedStatus} className="input !w-36 !py-1 text-xs">
                <option value="">{t('allStatuses')}</option>
                <option value="PAID">{t('status_PAID')}</option>
                <option value="AWAITING_PAYMENT">{t('status_AWAITING_PAYMENT')}</option>
                <option value="PENDING">{t('status_PENDING')}</option>
                <option value="CANCELLED">{t('status_CANCELLED')}</option>
                <option value="REFUNDED">{t('status_REFUNDED')}</option>
                <option value="REFUND_PENDING">{t('status_REFUND_PENDING')}</option>
                <option value="REFUND_FAILED">{t('status_REFUND_FAILED')}</option>
              </select>
              <button type="submit" className="btn-secondary btn-sm">{t('filter')}</button>
              {(selectedWeek || selectedStatus) && (
                <a href="/orders" className="text-xs text-slate-400 hover:text-slate-600 underline">{t('clear')}</a>
              )}
            </form>
            <form method="get" action="/api/exports/my-orders" className="flex items-center gap-2">
              <label htmlFor="export-month" className="text-xs text-slate-500">
                {t('exportMonthLabel')}
              </label>
              <select
                id="export-month"
                name="month"
                defaultValue={currentMonth}
                required
                className="input !w-44 !py-1 text-xs"
              >
                {monthOptions.map(({ value, label }) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
              <button type="submit" className="btn-secondary btn-sm">
                {t('exportMonth')}
              </button>
            </form>
          </div>
        }
      >
        {orders.length === 0 ? (
          <EmptyState
            title={t('noOrdersYet')}
            hint={selectedWeek || selectedStatus ? t('tryAdjustingFilters') : t('noOrdersHint')}
            action={
              <Link href="/menu" className="btn-primary">
                {t('browseMenu')}
              </Link>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>{t('reference')}</th>
                  <SortTh col="week" label={t('serviceWeek')} />
                  <SortTh col="meals" label={t('meals')} className="text-center" />
                  {showSubsidy ? <th className="num">{t('foodTotal')}</th> : null}
                  {showSubsidy ? <th className="num">{t('subsidy')}</th> : null}
                  <SortTh col="netSen" label={t('youPaid')} className="num" />
                  <SortTh col="status" label={t('status')} />
                  <SortTh col="placed" label={t('placed')} />
                  <th />
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className="font-mono text-xs text-slate-700">{o.reference}</td>
                    <td className="text-slate-900">{formatWeekRange(o.cycle.serviceWeekStart, locale)}</td>
                    <td className="text-center text-slate-600">{o._count.items}</td>
                    {showSubsidy ? (
                      <td className="num text-slate-600">{formatSen(o.grossSen)}</td>
                    ) : null}
                    {showSubsidy ? (
                      <td className="num text-emerald-700">−{formatSen(o.subsidySen)}</td>
                    ) : null}
                    <td className="num font-medium text-slate-900">{formatSen(o.netSen)}</td>
                    <td>
                      <StatusBadge status={o.status} />
                    </td>
                    <td className="text-xs text-slate-500">
                      {o.submittedAt ? formatDateTime(o.submittedAt, locale) : '—'}
                    </td>
                    <td>
                      <div className="flex justify-end">
                        <Link href={`/orders/${o.reference}`} className="btn-secondary btn-sm">
                          {t('view')}
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pagination basePath="/orders" page={page} pageSize={pageSize} total={total} searchParams={{ week: selectedWeek, status: params.status, sort: params.sort, dir: params.dir }} />
          </div>
        )}
      </Section>
    </>
  );
}
