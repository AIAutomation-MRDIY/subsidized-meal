import { redirect } from 'next/navigation';
import Link from 'next/link';

import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/session';
import { can } from '@/lib/rbac';
import { formatSen } from '@/lib/money';
import { formatWeekRange } from '@/lib/cycle';
import { getLocale, getTranslations } from 'next-intl/server';
import { PageHeader, Section, EmptyState, StatusBadge } from '@/components/ui';
import { Pagination, parsePage } from '@/components/pagination';
import { InvoiceUploadDialog } from './invoice-dialogs';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 25;

const STATUS_BADGE_CLASS: Record<string, string> = {
  PENDING:  'bg-amber-100 text-amber-800',
  APPROVED: 'bg-emerald-100 text-emerald-800',
  PAID:     'bg-blue-100 text-blue-800',
  DISPUTED: 'bg-red-100 text-red-800',
};

type SearchParams = {
  page?: string;
  year?: string;
  cycle?: string;
  restaurant?: string;
  status?: string;
  sort?: string;
  dir?: string;
};

export default async function AdminInvoicesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await requireUser();
  const canUpload = user.superAdmin || can(user.role, 'catalogue:manage');
  const canView   = user.superAdmin || can(user.role, 'invoice:manage') || can(user.role, 'invoice:pay');
  if (!canView) redirect('/forbidden');

  const params = await searchParams;
  const locale = await getLocale();
  const t = await getTranslations('invoicesAdmin');
  const page = parsePage(params.page);

  const STATUS_LABEL: Record<string, string> = {
    PENDING: t('statusPending'),
    APPROVED: t('statusApproved'),
    PAID: t('statusPaid'),
    DISPUTED: t('statusDisputed'),
  };

  const selectedYear = params.year ?? '';
  const selectedCycleId = params.cycle ?? '';
  const selectedRestaurantId = params.restaurant ?? '';
  const selectedStatus = params.status ?? '';
  const sort = params.sort ?? '';
  const dir: 'asc' | 'desc' = params.dir === 'desc' ? 'desc' : 'asc';

  // Distinct years from cycles for the year filter
  const allCycleYears = await prisma.menuCycle.findMany({
    where: { status: { in: ['PUBLISHED', 'CLOSED', 'FULFILLED'] } },
    select: { serviceWeekStart: true },
    orderBy: { serviceWeekStart: 'desc' },
  });
  const years = [...new Set(allCycleYears.map((c) => c.serviceWeekStart.getFullYear()))];

  // Cycles for filter dropdown — filtered by selected year if set
  const yearFilter = selectedYear
    ? {
        serviceWeekStart: {
          gte: new Date(`${selectedYear}-01-01T00:00:00.000Z`),
          lt: new Date(`${parseInt(selectedYear, 10) + 1}-01-01T00:00:00.000Z`),
        },
      }
    : {};

  const cycles = await prisma.menuCycle.findMany({
    where: { status: { in: ['PUBLISHED', 'CLOSED', 'FULFILLED'] }, ...yearFilter },
    orderBy: { serviceWeekStart: 'desc' },
    select: { id: true, serviceWeekStart: true, status: true },
  });

  // Restaurants for filter dropdown
  const restaurants = await prisma.restaurant.findMany({
    where: { active: true },
    orderBy: { name: 'asc' },
    select: { id: true, name: true },
  });

  // Companies for entity dropdown on upload
  const companies = await prisma.companyInfo.findMany({
    orderBy: { name: 'asc' },
    select: { id: true, name: true, code: true },
  });

  const where = {
    ...(selectedYear ? { cycle: { serviceWeekStart: { gte: new Date(`${selectedYear}-01-01T00:00:00.000Z`), lt: new Date(`${parseInt(selectedYear, 10) + 1}-01-01T00:00:00.000Z`) } } } : {}),
    ...(selectedCycleId ? { cycleId: selectedCycleId } : {}),
    ...(selectedRestaurantId ? { restaurantId: selectedRestaurantId } : {}),
    ...(selectedStatus ? { status: selectedStatus as 'PENDING' | 'APPROVED' | 'PAID' | 'DISPUTED' } : {}),
  };

  const [total, invoices, summary] = await Promise.all([
    prisma.vendorInvoice.count({ where }),
    prisma.vendorInvoice.findMany({
      where,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      orderBy: (sort === 'restaurant' ? { restaurant: { name: dir } }
              : sort === 'week'       ? { cycle: { serviceWeekStart: dir } }
              : sort === 'invoiceNo'  ? { invoiceNumber: dir }
              : sort === 'amount'     ? { amountSen: dir }
              : sort === 'status'     ? { status: dir }
              : sort === 'uploadedBy' ? { uploadedBy: { name: dir } }
              : [{ cycle: { serviceWeekStart: 'desc' } }, { restaurant: { name: 'asc' } }]) as any,
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        restaurant: { select: { id: true, name: true } },
        cycle: { select: { id: true, serviceWeekStart: true } },
        company: { select: { name: true, code: true } },
        uploadedBy: { select: { name: true } },
        reviewedBy: { select: { name: true } },
      },
    }),
    // Summary counts by status for the current filter
    prisma.vendorInvoice.groupBy({
      by: ['status'],
      where,
      _count: { _all: true },
      _sum: { amountSen: true },
    }),
  ]);

  const totalAmount = summary.reduce((s, g) => s + (g._sum.amountSen ?? 0), 0);
  const pendingCount = summary.find((g) => g.status === 'PENDING')?._count._all ?? 0;
  const pendingAmount = summary.find((g) => g.status === 'PENDING')?._sum.amountSen ?? 0;

  const filterParams = {
    ...(selectedYear ? { year: selectedYear } : {}),
    ...(selectedCycleId ? { cycle: selectedCycleId } : {}),
    ...(selectedRestaurantId ? { restaurant: selectedRestaurantId } : {}),
    ...(selectedStatus ? { status: selectedStatus } : {}),
    ...(params.sort ? { sort: params.sort } : {}),
    ...(params.dir ? { dir: params.dir } : {}),
  };

  function colHref(col: string) {
    const p = new URLSearchParams();
    if (selectedYear) p.set('year', selectedYear);
    if (selectedCycleId) p.set('cycle', selectedCycleId);
    if (selectedRestaurantId) p.set('restaurant', selectedRestaurantId);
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
      <PageHeader
        title={t('title')}
        subtitle={t('subtitle')}
        action={canUpload ? (
          <InvoiceUploadDialog cycles={cycles} restaurants={restaurants} companies={companies} locale={locale} />
        ) : undefined}
      />

      {/* ── Summary cards ─────────────────────────────────────────────── */}
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
          <p className="text-xs text-slate-500">{t('totalInvoiced')}</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">{formatSen(totalAmount)}</p>
          <p className="text-xs text-slate-400">{t('invoiceCount', { count: total })}</p>
        </div>
        <div className={`rounded-xl border px-5 py-4 ${pendingCount > 0 ? 'border-amber-200 bg-amber-50' : 'border-slate-200 bg-white'}`}>
          <p className="text-xs text-slate-500">{t('awaitingReview')}</p>
          <p className={`mt-1 text-2xl font-semibold ${pendingCount > 0 ? 'text-amber-700' : 'text-slate-900'}`}>
            {formatSen(pendingAmount)}
          </p>
          <p className="text-xs text-slate-400">{t('pendingCount', { count: pendingCount })}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
          <p className="text-xs text-slate-500">{t('statusBreakdown')}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {summary.map((g) => (
              <span
                key={g.status}
                className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASS[g.status] ?? 'bg-slate-100 text-slate-600'}`}
              >
                {STATUS_LABEL[g.status] ?? g.status}: {g._count._all}
              </span>
            ))}
            {summary.length === 0 && <span className="text-xs text-slate-400">{t('noInvoices')}</span>}
          </div>
        </div>
      </div>

      <Section
        title={t('sectionTitle', { count: total })}
        description={t('sectionDescription')}
        action={
          <form method="get" className="flex flex-wrap items-center gap-2">
            <select name="year" defaultValue={selectedYear} className="input !w-24 !py-1 text-xs">
              <option value="">{t('allYears')}</option>
              {years.map((y) => (
                <option key={y} value={String(y)}>{y}</option>
              ))}
            </select>
            <select name="cycle" defaultValue={selectedCycleId} className="input !w-44 !py-1 text-xs">
              <option value="">{t('allWeeks')}</option>
              {cycles.map((c) => (
                <option key={c.id} value={c.id}>
                  {formatWeekRange(c.serviceWeekStart, locale)}
                </option>
              ))}
            </select>
            <select name="restaurant" defaultValue={selectedRestaurantId} className="input !w-40 !py-1 text-xs">
              <option value="">{t('allRestaurants')}</option>
              {restaurants.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
            <select name="status" defaultValue={selectedStatus} className="input !w-32 !py-1 text-xs">
              <option value="">{t('allStatuses')}</option>
              {Object.entries(STATUS_LABEL).map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
            <button type="submit" className="btn-secondary btn-sm">{t('filter')}</button>
            {Object.keys(filterParams).length > 0 && (
              <a href="/admin/invoices" className="text-xs text-slate-400 hover:text-slate-600">{t('clear')}</a>
            )}
          </form>
        }
      >
        {invoices.length === 0 ? (
          <EmptyState
            title={t('noInvoicesFound')}
            hint={t('noInvoicesHint')}
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <SortTh col="restaurant" label={t('colRestaurant')} />
                    <SortTh col="week" label={t('colServiceWeek')} />
                    <th>{t('colEntity')}</th>
                    <SortTh col="invoiceNo" label={t('colInvoiceNo')} />
                    <SortTh col="amount" label={t('colAmount')} className="num" />
                    <SortTh col="status" label={t('colStatus')} />
                    <SortTh col="uploadedBy" label={t('colUploadedBy')} />
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="font-medium text-slate-900">{inv.restaurant.name}</td>
                      <td className="whitespace-nowrap text-sm text-slate-600">
                        {formatWeekRange(inv.cycle.serviceWeekStart, locale)}
                      </td>
                      <td className="text-xs text-slate-600">
                        {inv.company ? `${inv.company.name}` : '—'}
                      </td>
                      <td className="font-mono text-xs text-slate-700">
                        {inv.invoiceNumber ?? '—'}
                      </td>
                      <td className="num font-semibold text-slate-900">{formatSen(inv.amountSen)}</td>
                      <td>
                        <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_BADGE_CLASS[inv.status] ?? ''}`}>
                          {STATUS_LABEL[inv.status] ?? inv.status}
                        </span>
                      </td>
                      <td className="text-xs text-slate-600">
                        {inv.uploadedBy?.name ?? '—'}
                      </td>
                      <td>
                        <Link
                          href={`/admin/invoices/${inv.id}`}
                          className="text-xs text-brand-700 hover:underline"
                        >
                          {t('viewLink')}
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination
              basePath="/admin/invoices"
              page={page}
              pageSize={PAGE_SIZE}
              total={total}
              searchParams={filterParams}
            />
          </>
        )}
      </Section>
    </>
  );
}
